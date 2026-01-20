import { supabase } from './supabase'
import { generateEmbedding } from './openai'
import { processPDF, extractMetadata } from './pdf-processor'
import * as fs from 'fs/promises'
import * as path from 'path'

interface DocumentMetadata {
  source_url?: string
  page_number?: number
  section_header?: string
  document_type?: string
  publication_date?: string
}

interface StreamingChunk {
  content: string
  startIndex: number
  endIndex: number
  metadata?: any
}

/**
 * Memory-efficient streaming ingestion for large documents
 * Uses your suggested approach with concurrency control and intelligent chunking
 */
export async function batchIngestDocument(
  filePath: string,
  title: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null,
  options: {
    maxChunkSize?: number
    batchSize?: number
    maxMemoryMB?: number
  } = {}
): Promise<void> {
  const {
    maxChunkSize = 1000,   // Smaller chunks as you suggested
    batchSize = 3,         // Conservative concurrency to avoid rate limits
    maxMemoryMB = 300      // Lower memory limit
  } = options

  console.log(`🚀 Starting streaming ingestion: ${title}`)
  console.log(`📊 Settings: chunk=${maxChunkSize}, batch=${batchSize}, memory=${maxMemoryMB}MB`)
  
  if (examLevel) {
    console.log(`🏷️  Tagging content as ${examLevel} level`)
  }

  // Read and process file
  const fileExtension = path.extname(filePath).toLowerCase()
  let content: string

  console.log('📄 Processing PDF with LlamaParse...')
  if (fileExtension === '.pdf') {
    content = await processPDF(filePath)
  } else {
    content = await fs.readFile(filePath, 'utf-8')
  }

  console.log(`📝 Document processed: ${content.length} characters`)

  // Extract metadata
  const extractedMetadata = extractMetadata(filePath, content)
  const metadata = { ...extractedMetadata, ...additionalMetadata }

  // Insert document record first - store truncated version to save space
  const documentData: any = {
    title,
    content: content.substring(0, 10000) + (content.length > 10000 ? '...[truncated for storage]' : ''),
    metadata: {
      ...metadata,
      text_length: content.length,
      ingestion_method: 'streaming-optimized'
    },
  }
  
  if (examLevel) {
    documentData.exam_level = examLevel
  }

  const { data: document, error: docError } = await supabase
    .from('cep_documents')
    .insert(documentData)
    .select()
    .single()

  if (docError) {
    throw new Error(`Failed to insert document: ${docError.message}`)
  }

  console.log(`✅ Document record created: ${document.id}`)

  // Create streaming chunks using your intelligent approach
  const chunks = createStreamingChunks(content, maxChunkSize)
  console.log(`🔪 Created ${chunks.length} chunks`)

  // Process chunks in batches with concurrency control
  let processedChunks = 0
  let failedChunks = 0
  const totalChunks = chunks.length
  const startTime = Date.now()

  // Create a simple concurrency limiter
  const processingQueue: Promise<void>[] = []
  let activeProcesses = 0

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize)
    const batchNum = Math.floor(i / batchSize) + 1
    const totalBatches = Math.ceil(chunks.length / batchSize)
    
    console.log(`🔄 Processing batch ${batchNum}/${totalBatches} (chunks ${i + 1}-${Math.min(i + batchSize, chunks.length)})`)

    // Process batch with simple concurrency control
    const batchPromises = batch.map(async (chunk, batchIndex) => {
      const chunkIndex = i + batchIndex
      
      try {
        // Generate embedding with retry logic
        const embedding = await generateEmbeddingWithRetry(chunk.content)
        
        const embeddingData: any = {
          document_id: document.id,
          chunk_content: chunk.content,
          embedding: embedding,
          chunk_index: chunkIndex,
          metadata: {
            chunk_number: chunkIndex + 1,
            chunk_length: chunk.content.length,
            batch_number: batchNum,
            start_char: chunk.startIndex,
            end_char: chunk.endIndex,
            ...chunk.metadata
          },
        }
        
        if (examLevel) {
          embeddingData.exam_level = examLevel
        }
        
        const { error: embedError } = await supabase
          .from('cep_embeddings')
          .insert(embeddingData)

        if (embedError) {
          console.error(`❌ Failed to insert chunk ${chunkIndex + 1}:`, embedError.message)
          failedChunks++
        } else {
          processedChunks++
        }
      } catch (error: any) {
        console.error(`❌ Error processing chunk ${chunkIndex + 1}:`, error.message)
        failedChunks++
      }
    })

    // Wait for batch to complete
    await Promise.all(batchPromises)

    // Progress update with timing
    const progress = Math.round((Math.min(i + batchSize, chunks.length) / totalChunks) * 100)
    const elapsed = Math.round((Date.now() - startTime) / 1000)
    const rate = elapsed > 0 ? Math.round(processedChunks / elapsed) : 0
    const usedMemory = Math.round(process.memoryUsage().heapUsed / 1024 / 1024)
    
    process.stdout.write(
      `\r📈 Progress: ${progress}% [${elapsed}s] [${rate} chunks/s] [Mem: ${usedMemory}MB] [Success: ${processedChunks}/${totalChunks}]`
    )

    // Memory management: force garbage collection periodically
    if (i % (batchSize * 3) === 0) {
      if (global.gc) {
        global.gc()
        console.log('\n🧹 Forced garbage collection')
      }
      
      // Small delay to prevent overwhelming the API
      await new Promise(resolve => setTimeout(resolve, 500))
    }
  }

  const totalTime = Math.round((Date.now() - startTime) / 1000)
  const avgRate = totalTime > 0 ? Math.round(processedChunks / totalTime) : 0

  console.log(`\n\n🎉 Streaming ingestion complete!`)
  console.log(`📊 Final stats:`)
  console.log(`   - Total chunks processed: ${processedChunks}`)
  console.log(`   - Failed chunks: ${failedChunks}`)
  console.log(`   - Success rate: ${Math.round((processedChunks / (processedChunks + failedChunks)) * 100)}%`)
  console.log(`   - Processing time: ${totalTime}s`)
  console.log(`   - Average rate: ${avgRate} chunks/second`)
  
  if (failedChunks > 0) {
    console.log(`⚠️  ${failedChunks} chunks failed - document is partially ingested`)
  }
}

/**
 * Create streaming chunks with intelligent splitting
 * Based on your approach but without external dependencies
 */
function createStreamingChunks(text: string, maxChunkSize: number): StreamingChunk[] {
  const chunks: StreamingChunk[] = []
  const overlap = Math.floor(maxChunkSize * 0.2) // 20% overlap as you suggested
  
  // Clean up text
  const cleanText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  
  // Split by paragraphs first (double newlines)
  const paragraphs = cleanText.split(/\n\s*\n/).filter(p => p.trim())
  
  let currentChunk = ''
  let currentStart = 0
  let textPosition = 0

  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim()
    if (!trimmedParagraph) continue

    const potentialLength = currentChunk.length + (currentChunk ? 2 : 0) + trimmedParagraph.length
    
    if (potentialLength > maxChunkSize && currentChunk.trim()) {
      // Save current chunk
      chunks.push({
        content: currentChunk.trim(),
        startIndex: currentStart,
        endIndex: currentStart + currentChunk.length,
        metadata: { chunk_number: chunks.length + 1 }
      })

      // Start new chunk with overlap
      const overlapText = getSmartOverlap(currentChunk, overlap)
      currentChunk = overlapText + (overlapText ? '\n\n' : '') + trimmedParagraph
      currentStart = textPosition - overlapText.length
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph
      if (!currentChunk.trim()) {
        currentStart = textPosition
      }
    }
    
    textPosition += trimmedParagraph.length + 2 // +2 for the paragraph separator
  }

  // Add final chunk
  if (currentChunk.trim()) {
    chunks.push({
      content: currentChunk.trim(),
      startIndex: currentStart,
      endIndex: currentStart + currentChunk.length,
      metadata: { chunk_number: chunks.length + 1 }
    })
  }

  // Force split any chunks that are still too large
  const finalChunks: StreamingChunk[] = []
  for (const chunk of chunks) {
    if (chunk.content.length <= maxChunkSize) {
      finalChunks.push(chunk)
    } else {
      const forceSplit = forceSplitLargeChunk(chunk.content, maxChunkSize, overlap)
      forceSplit.forEach((content, index) => {
        finalChunks.push({
          content,
          startIndex: chunk.startIndex + (index * (maxChunkSize - overlap)),
          endIndex: chunk.startIndex + (index * (maxChunkSize - overlap)) + content.length,
          metadata: { 
            chunk_number: finalChunks.length + index + 1,
            force_split: true 
          }
        })
      })
    }
  }

  return finalChunks
}

function getSmartOverlap(text: string, overlapSize: number): string {
  if (text.length <= overlapSize) return text
  
  const candidate = text.slice(-overlapSize)
  
  // Try to find a good break point
  const sentenceEnd = candidate.lastIndexOf('.')
  const paragraphEnd = candidate.lastIndexOf('\n')
  
  if (sentenceEnd > overlapSize / 2) {
    return text.slice(-(overlapSize - sentenceEnd + candidate.length))
  } else if (paragraphEnd > overlapSize / 2) {
    return text.slice(-(overlapSize - paragraphEnd + candidate.length))
  }
  
  return candidate
}

function forceSplitLargeChunk(text: string, chunkSize: number, overlap: number): string[] {
  const chunks: string[] = []
  let start = 0
  
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length)
    chunks.push(text.slice(start, end))
    start = end - overlap
    if (start >= text.length) break
  }
  
  return chunks
}

/**
 * Rate-limited embedding generator with exponential backoff
 * Prevents 429 errors from OpenAI
 */
async function generateEmbeddingWithRetry(text: string, maxRetries = 3): Promise<number[]> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // Replace newlines to improve embedding quality
      const cleanText = text.replace(/\n/g, ' ')
      return await generateEmbedding(cleanText)
    } catch (error: any) {
      if (error.status === 429 && attempt < maxRetries) {
        // Exponential backoff for rate limiting
        const delay = Math.pow(2, attempt) * 1000
        console.log(`\n   ⏳ Rate limited, waiting ${delay}ms before retry ${attempt}/${maxRetries}`)
        await new Promise(resolve => setTimeout(resolve, delay))
        continue
      }
      throw error
    }
  }
  throw new Error('Max retries exceeded for embedding generation')
}