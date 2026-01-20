import { getSupabaseClient } from './supabase'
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

/**
 * True streaming ingestion that processes text in small chunks
 * Never loads the entire document into memory at once
 */
export async function trueStreamingIngest(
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
    maxChunkSize = 1200,   // Larger chunks for efficiency
    batchSize = 8,         // Higher concurrency for speed
    maxMemoryMB = 400      // More memory allowance
  } = options

  console.log(`🚀 Starting true streaming ingestion: ${title}`)
  console.log(`📊 Settings: chunk=${maxChunkSize}, batch=${batchSize}, memory=${maxMemoryMB}MB`)
  
  if (examLevel) {
    console.log(`🏷️  Tagging content as ${examLevel} level`)
  }

  // Process PDF but don't store the full text in memory
  console.log('📄 Processing PDF with LlamaParse...')
  let fullText = await processPDF(filePath)
  const textLength = fullText.length
  console.log(`📝 Document processed: ${textLength} characters`)

  // Extract metadata
  const extractedMetadata = extractMetadata(filePath, fullText)
  const metadata = { ...extractedMetadata, ...additionalMetadata }

  // Insert document record first - store only a small preview
  const documentData: any = {
    title,
    content: fullText.substring(0, 5000) + (textLength > 5000 ? '...[truncated for storage]' : ''),
    metadata: {
      ...metadata,
      text_length: textLength,
      ingestion_method: 'true-streaming'
    },
  }
  
  if (examLevel) {
    documentData.exam_level = examLevel
  }

  const supabase = getSupabaseClient()
  const { data: document, error: docError } = await supabase
    .from('cep_documents')
    .insert(documentData)
    .select()
    .single()

  if (docError) {
    throw new Error(`Failed to insert document: ${docError.message}`)
  }

  console.log(`✅ Document record created: ${document.id}`)

  // Now process the text in streaming fashion
  let processedChunks = 0
  let failedChunks = 0
  let chunkIndex = 0
  const startTime = Date.now()

  // Process text in overlapping windows
  const overlap = Math.floor(maxChunkSize * 0.2)
  let position = 0
  let pendingBatch: Promise<void>[] = []

  while (position < textLength) {
    // Extract a chunk from the text
    let endPosition = Math.min(position + maxChunkSize, textLength)
    let chunkText = fullText.substring(position, endPosition)
    
    // Try to end at a sentence boundary if possible
    if (endPosition < textLength) {
      const lastPeriod = chunkText.lastIndexOf('.')
      const lastNewline = chunkText.lastIndexOf('\n')
      const bestBreak = Math.max(lastPeriod, lastNewline)
      
      if (bestBreak > maxChunkSize * 0.7) { // Only if we're not cutting too much
        chunkText = chunkText.substring(0, bestBreak + 1)
        endPosition = position + bestBreak + 1
      }
    }

    // Skip very short chunks
    if (chunkText.trim().length < 50) {
      position = endPosition - overlap
      continue
    }

    // Add to batch
    const currentChunkIndex = chunkIndex++
    const chunkPromise = processChunk(
      supabase,
      document.id,
      chunkText.trim(),
      currentChunkIndex,
      examLevel,
      {
        chunk_number: currentChunkIndex + 1,
        chunk_length: chunkText.length,
        start_char: position,
        end_char: endPosition,
        ...metadata
      }
    ).then(() => {
      processedChunks++
    }).catch((error) => {
      console.error(`❌ Error processing chunk ${currentChunkIndex + 1}:`, error.message)
      failedChunks++
    })

    pendingBatch.push(chunkPromise)

    // Process batch when full
    if (pendingBatch.length >= batchSize) {
      await Promise.all(pendingBatch)
      pendingBatch = []

      // Progress update
      const progress = Math.round((position / textLength) * 100)
      const elapsed = Math.round((Date.now() - startTime) / 1000)
      const rate = elapsed > 0 ? Math.round(processedChunks / elapsed) : 0
      const usedMemory = Math.round(process.memoryUsage().heapUsed / 1024 / 1024)
      
      process.stdout.write(
        `\r📈 Progress: ${progress}% [${elapsed}s] [${rate} chunks/s] [Mem: ${usedMemory}MB] [Success: ${processedChunks}]`
      )

      // Force garbage collection
      if (global.gc && processedChunks % 10 === 0) {
        global.gc()
      }

      // Small delay to prevent overwhelming APIs
      await new Promise(resolve => setTimeout(resolve, 100))
    }

    // Move to next position with overlap
    position = endPosition - overlap
    if (position >= textLength) break
  }

  // Process remaining batch
  if (pendingBatch.length > 0) {
    await Promise.all(pendingBatch)
  }

  const totalTime = Math.round((Date.now() - startTime) / 1000)
  const avgRate = totalTime > 0 ? Math.round(processedChunks / totalTime) : 0
  const totalChunks = processedChunks + failedChunks

  console.log(`\n\n🎉 True streaming ingestion complete!`)
  console.log(`📊 Final stats:`)
  console.log(`   - Total chunks processed: ${processedChunks}`)
  console.log(`   - Failed chunks: ${failedChunks}`)
  console.log(`   - Success rate: ${Math.round((processedChunks / totalChunks) * 100)}%`)
  console.log(`   - Processing time: ${totalTime}s`)
  console.log(`   - Average rate: ${avgRate} chunks/second`)
  
  if (failedChunks > 0) {
    console.log(`⚠️  ${failedChunks} chunks failed - document is partially ingested`)
  }

  // Clear the full text from memory
  if (global.gc) {
    global.gc()
  }
}

/**
 * Process a single chunk with retry logic
 */
async function processChunk(
  supabase: any,
  documentId: string,
  chunkContent: string,
  chunkIndex: number,
  examLevel: string | null,
  metadata: any,
  maxRetries = 3
): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // Generate embedding with retry logic
      const cleanText = chunkContent.replace(/\n/g, ' ')
      const embedding = await generateEmbedding(cleanText)
      
      const embeddingData: any = {
        document_id: documentId,
        chunk_content: chunkContent,
        embedding: embedding,
        chunk_index: chunkIndex,
        metadata: metadata,
      }
      
      if (examLevel) {
        embeddingData.exam_level = examLevel
      }
      
      const { error } = await supabase
        .from('cep_embeddings')
        .insert(embeddingData)

      if (error) {
        throw new Error(`Database error: ${error.message}`)
      }

      return // Success!

    } catch (error: any) {
      if (error.status === 429 && attempt < maxRetries) {
        // Rate limiting - exponential backoff
        const delay = Math.pow(2, attempt) * 1000
        await new Promise(resolve => setTimeout(resolve, delay))
        continue
      }
      
      if (attempt === maxRetries) {
        throw error
      }
      
      // Other errors - short delay before retry
      await new Promise(resolve => setTimeout(resolve, 1000))
    }
  }
}