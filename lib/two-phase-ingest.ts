import { createClient } from '@supabase/supabase-js'
import OpenAI from 'openai'
import { processPDF } from './pdf-processor'
import { config } from 'dotenv'

// Load environment variables
config({ path: '.env.local' })

// CONSTANTS
const MAX_CHUNK_SIZE = 600;      // Smaller chunks to avoid token issues
const CHUNK_OVERLAP = 100;       // Reasonable overlap
const EMBEDDING_BATCH_SIZE = 20; // Conservative batch size for embeddings
const MAX_TOKENS_PER_BATCH = 5000; // Safe token limit

// Initialize Clients
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY! 
})

interface ChunkRecord {
  id: string
  chunk_content: string
  chunk_index: number
}

/**
 * Two-phase ingestion: 
 * Phase 1: Chunk and store in DB (fast)
 * Phase 2: Generate embeddings from stored chunks (controlled)
 */
export async function twoPhaseIngestDocument(
  filePath: string,
  title: string,
  metadata: Record<string, any> = {},
  examLevel: string | null = null,
  options: {
    chunkSize?: number
    chunkOverlap?: number
    useProgressBar?: boolean
  } = {}
): Promise<void> {
  const {
    chunkSize = MAX_CHUNK_SIZE,
    chunkOverlap = CHUNK_OVERLAP,
    useProgressBar = true
  } = options

  console.log(`\n🚀 Starting Two-Phase Ingestion for: "${title}"`)
  console.log(`📋 Phase 1: Chunking and storing`)
  console.log(`⚡ Phase 2: Bulk embedding generation`)

  // PHASE 1: Process PDF and create chunks
  console.log('📄 Processing PDF with LlamaParse...')
  const fullContent = await processPDF(filePath)
  const contentLength = fullContent.length
  console.log(`📝 Document processed: ${contentLength} characters`)

  // Create parent document record
  const { data: doc, error } = await supabase
    .from('cep_documents')
    .insert({
      title,
      content: contentLength > 10000 ? fullContent.substring(0, 10000) + '...[truncated for storage]' : fullContent,
      exam_level: examLevel,
      metadata: { 
        ...metadata, 
        content_length: contentLength,
        ingestion_method: 'two_phase_bulk',
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap
      }
    })
    .select()
    .single()

  if (error) throw new Error(`DB Error: ${error.message}`)
  const documentId = doc.id
  console.log(`   ✅ Created Document ID: ${documentId}`)

  // PHASE 1: Create and store chunks (without embeddings)
  console.log(`   📦 Phase 1: Creating chunks...`)
  const chunks = createSmartChunks(fullContent, chunkSize, chunkOverlap)
  console.log(`   🔪 Created ${chunks.length} chunks`)

  // Store chunks in batches (fast operation)
  const chunkBatchSize = 100 // Large batches for DB inserts
  let storedChunks = 0
  
  for (let i = 0; i < chunks.length; i += chunkBatchSize) {
    const chunkBatch = chunks.slice(i, i + chunkBatchSize)
    
    const chunksToInsert = chunkBatch.map((content, idx) => ({
      document_id: documentId,
      chunk_content: content,
      chunk_index: i + idx,
      embedding: null, // No embedding yet
      exam_level: examLevel,
      metadata: { 
        chunk_length: content.length,
        phase: 'chunked_only'
      }
    }))

    const { error: insertError } = await supabase
      .from('cep_embeddings')
      .insert(chunksToInsert)

    if (insertError) {
      console.error(`❌ Failed to store chunk batch: ${insertError.message}`)
      continue
    }

    storedChunks += chunkBatch.length
    
    if (useProgressBar) {
      const progress = Math.round((storedChunks / chunks.length) * 100)
      process.stdout.write(`\r📦 Phase 1: ${progress}% [${storedChunks}/${chunks.length} chunks stored]`)
    }
  }

  console.log(`\n   ✅ Phase 1 Complete: ${storedChunks} chunks stored`)

  // PHASE 2: Generate embeddings for stored chunks
  console.log(`\n   ⚡ Phase 2: Generating embeddings...`)
  
  // Fetch chunks that need embeddings
  const { data: chunksToEmbed, error: fetchError } = await supabase
    .from('cep_embeddings')
    .select('id, chunk_content, chunk_index')
    .eq('document_id', documentId)
    .is('embedding', null)
    .order('chunk_index')

  if (fetchError) {
    throw new Error(`Failed to fetch chunks: ${fetchError.message}`)
  }

  if (!chunksToEmbed || chunksToEmbed.length === 0) {
    console.log(`   ✅ No chunks need embeddings`)
    return
  }

  console.log(`   🎯 Processing ${chunksToEmbed.length} chunks for embeddings`)

  // Process embeddings in smart batches
  let embeddedChunks = 0
  let failedChunks = 0
  const startTime = Date.now()

  for (let i = 0; i < chunksToEmbed.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = chunksToEmbed.slice(i, i + EMBEDDING_BATCH_SIZE)
    
    // Check token limit for this batch
    const batchTexts = batch.map(chunk => chunk.chunk_content.replace(/\n/g, ' '))
    const estimatedTokens = batchTexts.reduce((sum, text) => sum + Math.ceil(text.length / 4), 0)
    
    if (estimatedTokens > MAX_TOKENS_PER_BATCH) {
      // Process individually if batch is too large
      console.log(`\n   ⚠️  Large batch (${estimatedTokens} tokens), processing individually...`)
      
      for (const chunk of batch) {
        try {
          const embedding = await openai.embeddings.create({
            model: 'text-embedding-3-small',
            input: [chunk.chunk_content.replace(/\n/g, ' ')]
          })

          await supabase
            .from('cep_embeddings')
            .update({ 
              embedding: embedding.data[0].embedding,
              metadata: { 
                chunk_length: chunk.chunk_content.length,
                phase: 'embedded',
                processing_method: 'individual'
              }
            })
            .eq('id', chunk.id)

          embeddedChunks++
        } catch (error: any) {
          console.error(`\n   ❌ Failed individual embedding: ${error.message}`)
          failedChunks++
        }
        
        // Small delay between individual requests
        await new Promise(resolve => setTimeout(resolve, 100))
      }
    } else {
      // Process as batch
      try {
        const embeddings = await openai.embeddings.create({
          model: 'text-embedding-3-small',
          input: batchTexts
        })

        // Update all chunks in this batch
        for (let j = 0; j < batch.length; j++) {
          await supabase
            .from('cep_embeddings')
            .update({ 
              embedding: embeddings.data[j].embedding,
              metadata: { 
                chunk_length: batch[j].chunk_content.length,
                phase: 'embedded',
                processing_method: 'batch',
                batch_size: batch.length,
                estimated_tokens: estimatedTokens
              }
            })
            .eq('id', batch[j].id)
        }

        embeddedChunks += batch.length
      } catch (error: any) {
        console.error(`\n   ❌ Failed batch embedding: ${error.message}`)
        failedChunks += batch.length
      }
    }

    // Progress update
    if (useProgressBar) {
      const progress = Math.round(((embeddedChunks + failedChunks) / chunksToEmbed.length) * 100)
      const elapsed = Math.round((Date.now() - startTime) / 1000)
      const rate = elapsed > 0 ? Math.round(embeddedChunks / elapsed) : 0
      
      process.stdout.write(
        `\r⚡ Phase 2: ${progress}% [${embeddedChunks}/${chunksToEmbed.length} embedded] [${rate} chunks/s] [${elapsed}s]`
      )
    }

    // Delay between batches
    await new Promise(resolve => setTimeout(resolve, 300))
  }

  const totalTime = Math.round((Date.now() - startTime) / 1000)
  const avgRate = totalTime > 0 ? Math.round(embeddedChunks / totalTime) : 0

  console.log(`\n\n🎉 Two-Phase Ingestion Complete!`)
  console.log(`📊 Final Stats:`)
  console.log(`   - Total chunks: ${chunks.length}`)
  console.log(`   - Chunks stored: ${storedChunks}`)
  console.log(`   - Chunks embedded: ${embeddedChunks}`)
  console.log(`   - Failed embeddings: ${failedChunks}`)
  console.log(`   - Success rate: ${Math.round((embeddedChunks / chunksToEmbed.length) * 100)}%`)
  console.log(`   - Embedding time: ${totalTime}s`)
  console.log(`   - Average rate: ${avgRate} embeddings/second`)
  
  if (failedChunks > 0) {
    console.log(`⚠️  ${failedChunks} chunks failed embedding - can be retried later`)
  }
}

/**
 * Create smart chunks with proper size limits
 */
function createSmartChunks(text: string, maxChunkSize: number, overlap: number): string[] {
  const chunks: string[] = []
  
  // Clean up text
  const cleanText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  
  // Split by paragraphs first
  const paragraphs = cleanText.split(/\n\s*\n/).filter(p => p.trim())
  
  let currentChunk = ''
  
  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim()
    if (!trimmedParagraph) continue
    
    // If this single paragraph is too large, force split it
    if (trimmedParagraph.length > maxChunkSize) {
      // Save current chunk if it exists
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim())
        currentChunk = ''
      }
      
      // Force split the large paragraph
      const forceSplit = forceSplitText(trimmedParagraph, maxChunkSize, overlap)
      chunks.push(...forceSplit)
      continue
    }
    
    const potentialLength = currentChunk.length + (currentChunk ? 2 : 0) + trimmedParagraph.length
    
    if (potentialLength > maxChunkSize && currentChunk.trim()) {
      // Save current chunk
      chunks.push(currentChunk.trim())
      
      // Start new chunk with overlap
      const overlapText = getSmartOverlap(currentChunk, overlap)
      currentChunk = overlapText + (overlapText ? '\n\n' : '') + trimmedParagraph
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph
    }
  }
  
  // Add final chunk
  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim())
  }
  
  return chunks.filter(chunk => chunk.trim().length > 0)
}

/**
 * Force split text that's too large
 */
function forceSplitText(text: string, maxSize: number, overlap: number): string[] {
  const chunks: string[] = []
  let start = 0
  
  while (start < text.length) {
    const end = Math.min(start + maxSize, text.length)
    const chunk = text.slice(start, end).trim()
    
    if (chunk.length > 0) {
      chunks.push(chunk)
    }
    
    start = end - overlap
    if (start >= text.length) break
  }
  
  return chunks
}

/**
 * Get smart overlap text
 */
function getSmartOverlap(text: string, overlapSize: number): string {
  if (text.length <= overlapSize) return text
  
  const candidate = text.slice(-overlapSize)
  
  // Try to find a sentence boundary
  const sentenceEnd = candidate.lastIndexOf('.')
  if (sentenceEnd > overlapSize / 2) {
    return text.slice(-(overlapSize - sentenceEnd + candidate.length))
  }
  
  return candidate
}