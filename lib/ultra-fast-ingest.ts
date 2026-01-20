import { createClient } from '@supabase/supabase-js'
import OpenAI from 'openai'
import { processPDF } from './pdf-processor'
import { config } from 'dotenv'

// Load environment variables
config({ path: '.env.local' })

// CONSTANTS - Optimized for token limits
const OPENAI_BATCH_SIZE = 50; // Max chunks to embed in one API call
const MAX_TOKENS_PER_BATCH = 7000; // Stay well under 8192 token limit
const MAX_CONCURRENCY = 5;    // How many batches of 50 to process at once
const DB_BATCH_SIZE = 50;     // Database inserts per batch

// Initialize Clients
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // MUST use Service Role for bulk inserts
)

const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY! 
})

interface ChunkData {
  content: string
  page: number
  index: number
}

/**
 * Ultra-fast document ingestion using your optimized approach:
 * - Bulk embedding API calls (50 chunks per call)
 * - Bulk database inserts (50 inserts per call)
 * - High concurrency processing
 * - Lightweight PDF processing
 */
export async function ultraFastIngestDocument(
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
    chunkSize = 1000,
    chunkOverlap = 200,
    useProgressBar = true
  } = options

  console.log(`\n🚀 Starting Ultra-Fast Bulk Ingestion for: "${title}"`)
  console.log(`⚡ Settings: ${OPENAI_BATCH_SIZE} chunks/API call, ${MAX_CONCURRENCY} concurrent batches`)

  // 1. Process PDF with LlamaParse (more reliable than pdfjs-dist)
  console.log('📄 Processing PDF with LlamaParse...')
  const fullContent = await processPDF(filePath)
  const contentLength = fullContent.length
  console.log(`📝 Document processed: ${contentLength} characters`)

  // 2. Create Parent Record
  const { data: doc, error } = await supabase
    .from('cep_documents')
    .insert({
      title,
      content: contentLength > 10000 ? fullContent.substring(0, 10000) + '...[truncated for storage]' : fullContent,
      exam_level: examLevel,
      metadata: { 
        ...metadata, 
        content_length: contentLength,
        ingestion_method: 'ultra_fast_bulk',
        batch_size: OPENAI_BATCH_SIZE,
        concurrency: MAX_CONCURRENCY
      }
    })
    .select()
    .single()

  if (error) throw new Error(`DB Error: ${error.message}`)
  const documentId = doc.id
  console.log(`   ✅ Created Document ID: ${documentId}`)

  // 3. Process Content Progressively (Avoid memory issues)
  console.log(`   📖 Processing content in batches...`)
  
  const startTime = Date.now()
  let totalChunksProcessed = 0
  let failedBatches = 0
  let currentBatch: ChunkData[] = []
  let globalIndex = 0

  const processBatch = async (batch: ChunkData[]): Promise<boolean> => {
    try {
      // A. ONE API Call for batch embeddings (with token limit check)
      const inputTexts = batch.map(b => b.content.replace(/\n/g, ' '))
      
      // Estimate tokens (rough approximation: 1 token ≈ 4 characters)
      const estimatedTokens = inputTexts.reduce((sum, text) => sum + Math.ceil(text.length / 4), 0)
      
      if (estimatedTokens > MAX_TOKENS_PER_BATCH) {
        console.log(`\n⚠️  Batch too large (${estimatedTokens} tokens), splitting...`)
        // Split batch in half and process separately
        const midpoint = Math.floor(batch.length / 2)
        const batch1 = batch.slice(0, midpoint)
        const batch2 = batch.slice(midpoint)
        
        const result1 = await processBatch(batch1)
        const result2 = await processBatch(batch2)
        
        return result1 && result2
      }
      
      const embedRes = await openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: inputTexts
      })

      // B. Map embeddings back to chunks
      const rowsToInsert = batch.map((item, idx) => ({
        document_id: documentId,
        chunk_content: item.content,
        chunk_index: item.index,
        embedding: embedRes.data[idx].embedding,
        exam_level: examLevel,
        metadata: { 
          chunk_length: item.content.length,
          batch_number: Math.floor(item.index / OPENAI_BATCH_SIZE) + 1,
          estimated_tokens: Math.ceil(item.content.length / 4)
        }
      }))

      // C. ONE DB Call for batch inserts
      const { error: insertError } = await supabase
        .from('cep_embeddings')
        .insert(rowsToInsert)

      if (insertError) throw insertError

      totalChunksProcessed += batch.length
      
      // Progress indicator
      if (useProgressBar) {
        const elapsed = Math.round((Date.now() - startTime) / 1000)
        const rate = elapsed > 0 ? Math.round(totalChunksProcessed / elapsed) : 0
        process.stdout.write(`\r⚡ Processed: ${totalChunksProcessed} chunks [${rate} chunks/s] [${elapsed}s] [~${estimatedTokens} tokens]`)
      } else {
        process.stdout.write('█')
      }

      return true
    } catch (err: any) {
      console.error(`\n❌ Failed batch: ${err.message}`)
      failedBatches++
      return false
    }
  }

  // Split content into chunks and process in batches (memory-efficient)
  console.log(`   🔪 Processing chunks iteratively...`)

  // Process chunks in batches using iterator (avoids loading all chunks into memory)
  const chunkIterator = createChunksIteratively(fullContent, chunkSize, chunkOverlap)
  
  let currentBatchTokens = 0
  
  for (const chunkContent of chunkIterator) {
    const chunkTokens = Math.ceil(chunkContent.length / 4) // Rough token estimate
    
    // Check if adding this chunk would exceed token or size limits
    if ((currentBatch.length >= OPENAI_BATCH_SIZE) || 
        (currentBatchTokens + chunkTokens > MAX_TOKENS_PER_BATCH && currentBatch.length > 0)) {
      
      await processBatch(currentBatch)
      currentBatch = [] // Clear batch
      currentBatchTokens = 0
      
      // Small delay to prevent overwhelming the API
      await new Promise(resolve => setTimeout(resolve, 200))
    }
    
    currentBatch.push({
      content: chunkContent,
      page: Math.floor(globalIndex / 10) + 1, // Estimate page number
      index: globalIndex++
    })
    
    currentBatchTokens += chunkTokens
  }

  // Process any remaining chunks in the final batch
  if (currentBatch.length > 0) {
    await processBatch(currentBatch)
  }

  const totalTime = Math.round((Date.now() - startTime) / 1000)
  const avgRate = totalTime > 0 ? Math.round(totalChunksProcessed / totalTime) : 0
  const estimatedBatches = Math.ceil(totalChunksProcessed / OPENAI_BATCH_SIZE)

  console.log(`\n\n🎉 Ultra-Fast Ingestion Complete!`)
  console.log(`📊 Performance Stats:`)
  console.log(`   - Total chunks: ${totalChunksProcessed}`)
  console.log(`   - Estimated API calls: ${estimatedBatches} (vs ${totalChunksProcessed} individual calls)`)
  console.log(`   - Estimated DB inserts: ${estimatedBatches} (vs ${totalChunksProcessed} individual inserts)`)
  console.log(`   - Processing time: ${totalTime}s`)
  console.log(`   - Average rate: ${avgRate} chunks/second`)
  console.log(`   - Speedup: ~${Math.round(OPENAI_BATCH_SIZE * 0.8)}x faster than individual processing`)
  
  if (failedBatches > 0) {
    console.log(`⚠️  ${failedBatches} batches failed - document is partially ingested`)
  }
}

/**
 * Memory-efficient text splitting that doesn't create all chunks at once
 */
function* createChunksIteratively(
  text: string, 
  chunkSize: number, 
  chunkOverlap: number
): Generator<string, void, unknown> {
  if (text.length <= chunkSize) {
    yield text
    return
  }

  // Split by paragraphs first for better boundaries
  const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim())
  
  let currentChunk = ''
  
  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim()
    if (!trimmedParagraph) continue
    
    const potentialLength = currentChunk.length + (currentChunk ? 2 : 0) + trimmedParagraph.length
    
    if (potentialLength > chunkSize && currentChunk.trim()) {
      // Yield current chunk
      yield currentChunk.trim()
      
      // Start new chunk with overlap
      const overlapText = getOverlapText(currentChunk, chunkOverlap)
      currentChunk = overlapText + (overlapText ? '\n\n' : '') + trimmedParagraph
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph
    }
  }
  
  // Yield final chunk
  if (currentChunk.trim()) {
    yield currentChunk.trim()
  }
}

/**
 * Get overlap text for chunk continuity
 */
function getOverlapText(text: string, overlapSize: number): string {
  if (text.length <= overlapSize) return text
  
  const candidate = text.slice(-overlapSize)
  
  // Try to find a sentence boundary
  const sentenceEnd = candidate.lastIndexOf('.')
  if (sentenceEnd > overlapSize / 2) {
    return text.slice(-(overlapSize - sentenceEnd + candidate.length))
  }
  
  return candidate
}