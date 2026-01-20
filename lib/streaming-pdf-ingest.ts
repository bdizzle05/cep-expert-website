import { getSupabaseClient } from './supabase'
import { generateEmbedding } from './openai'
import { processPDF } from './pdf-processor'
import pLimit from 'p-limit'

// Types for our ingest options
interface IngestOptions {
  maxChunkSize: number
  batchSize: number // How many chunks to send to OpenAI at once
  maxMemoryMB?: number
}

/**
 * Memory-efficient streaming PDF ingestion using existing PDF processor
 * Processes PDFs with intelligent chunking and concurrency control
 */
export async function streamingPDFIngest(
  filePath: string,
  title: string,
  metadata: Record<string, any> = {},
  examLevel: string | null = null,
  options: IngestOptions = { maxChunkSize: 1000, batchSize: 5 }
): Promise<void> {
  const { maxChunkSize = 1000, batchSize = 5 } = options
  const supabase = getSupabaseClient()
  const limit = pLimit(batchSize) // Concurrency controller

  console.log(`\n📚 Starting streaming ingestion: ${title}`)
  console.log(`⚙️  Settings: chunk=${maxChunkSize}, batch=${batchSize}`)

  // 1. Extract text from PDF using existing processor
  console.log('   - Processing PDF with LlamaParse...')
  const fullText = await processPDF(filePath)

  if (!fullText || fullText.trim().length < 100) {
    throw new Error('PDF appears to be empty or text extraction failed')
  }

  console.log(`   - Extracted ${fullText.length} characters from PDF`)

  // 2. Create the Parent Document Record first
  const documentData: any = {
    title: title,
    // Store a truncated version to save space
    content: fullText.substring(0, 10000) + (fullText.length > 10000 ? '...[truncated for storage]' : ''),
    metadata: { 
      ...metadata, 
      text_length: fullText.length,
      ingested_at: new Date().toISOString(),
      ingestion_method: 'streaming-optimized'
    },
  }
  
  if (examLevel) {
    documentData.exam_level = examLevel
  }

  const { data: docData, error: docError } = await supabase
    .from('cep_documents')
    .insert(documentData)
    .select()
    .single()

  if (docError) {
    throw new Error(`Supabase DB Error: ${docError.message}`)
  }

  const documentId = docData.id
  console.log(`✅ Document record created: ${documentId}`)

  // 3. Split the text into intelligent chunks
  console.log('   - Creating intelligent chunks...')
  const chunks = createIntelligentChunks(fullText, maxChunkSize)
  console.log(`   🔪 Created ${chunks.length} chunks`)

  // 4. Process chunks in batches with rate limiting
  let totalChunksProcessed = 0
  let failedChunks = 0
  const startTime = Date.now()

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize)
    const batchNum = Math.floor(i / batchSize) + 1
    const totalBatches = Math.ceil(chunks.length / batchSize)
    
    console.log(`   🔄 Processing batch ${batchNum}/${totalBatches} (chunks ${i + 1}-${Math.min(i + batchSize, chunks.length)})`)

    // Process batch with concurrency control
    const batchPromises = batch.map((chunk, batchIndex) => {
      return limit(async () => {
        const chunkIndex = i + batchIndex
        try {
          // Generate embedding with retry logic
          const embedding = await generateEmbeddingWithRetry(chunk.content)
          
          const embeddingData: any = {
            document_id: documentId,
            chunk_content: chunk.content,
            chunk_index: chunkIndex,
            embedding: embedding,
            metadata: {
              chunk_number: chunkIndex + 1,
              chunk_length: chunk.content.length,
              batch_number: batchNum,
              start_char: chunk.startIndex,
              end_char: chunk.endIndex,
              ...metadata
            }
          }
          
          if (examLevel) {
            embeddingData.exam_level = examLevel
          }

          const { error } = await supabase
            .from('cep_embeddings')
            .insert(embeddingData)

          if (error) {
            console.error(`❌ Error saving chunk ${chunkIndex + 1}:`, error.message)
            failedChunks++
          } else {
            totalChunksProcessed++
          }
        } catch (error: any) {
          console.error(`❌ Error processing chunk ${chunkIndex + 1}:`, error.message)
          failedChunks++
        }
      })
    })

    // Wait for batch to complete
    await Promise.all(batchPromises)

    // Progress update with timing
    const progress = Math.round((Math.min(i + batchSize, chunks.length) / chunks.length) * 100)
    const usedMemory = Math.round(process.memoryUsage().heapUsed / 1024 / 1024)
    const elapsed = Math.round((Date.now() - startTime) / 1000)
    const rate = elapsed > 0 ? Math.round(totalChunksProcessed / elapsed) : 0
    
    process.stdout.write(
      `\r   ⏳ Progress: ${progress}% [${elapsed}s] [${rate} chunks/s] [Mem: ${usedMemory}MB] [Success: ${totalChunksProcessed}/${chunks.length}]`
    )

    // Memory management: force garbage collection every few batches
    if (i % (batchSize * 3) === 0 && global.gc) {
      global.gc()
    }

    // Rate limiting: small delay between batches to prevent overwhelming APIs
    await new Promise(resolve => setTimeout(resolve, 300))
  }

  const totalTime = Math.round((Date.now() - startTime) / 1000)
  const avgRate = totalTime > 0 ? Math.round(totalChunksProcessed / totalTime) : 0

  console.log(`\n\n✅ Streaming Ingestion Complete!`)
  console.log(`📊 Final stats:`)
  console.log(`   - Total chunks processed: ${totalChunksProcessed}`)
  console.log(`   - Failed chunks: ${failedChunks}`)
  console.log(`   - Success rate: ${Math.round((totalChunksProcessed / (totalChunksProcessed + failedChunks)) * 100)}%`)
  console.log(`   - Processing time: ${totalTime}s`)
  console.log(`   - Average rate: ${avgRate} chunks/second`)
  
  if (failedChunks > 0) {
    console.log(`⚠️  ${failedChunks} chunks failed - document is partially ingested`)
  }
}

/**
 * Create intelligent chunks with smart splitting
 * Similar to RecursiveCharacterTextSplitter but simpler
 */
function createIntelligentChunks(text: string, maxChunkSize: number): Array<{content: string, startIndex: number, endIndex: number}> {
  const chunks: Array<{content: string, startIndex: number, endIndex: number}> = []
  const overlap = Math.floor(maxChunkSize * 0.2) // 20% overlap for context
  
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
        endIndex: currentStart + currentChunk.length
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
      endIndex: currentStart + currentChunk.length
    })
  }

  // Force split any chunks that are still too large
  const finalChunks: Array<{content: string, startIndex: number, endIndex: number}> = []
  for (const chunk of chunks) {
    if (chunk.content.length <= maxChunkSize) {
      finalChunks.push(chunk)
    } else {
      const forceSplit = forceSplitLargeChunk(chunk.content, maxChunkSize, overlap)
      forceSplit.forEach((content, index) => {
        finalChunks.push({
          content,
          startIndex: chunk.startIndex + (index * (maxChunkSize - overlap)),
          endIndex: chunk.startIndex + (index * (maxChunkSize - overlap)) + content.length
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
 */
async function generateEmbeddingWithRetry(text: string, maxRetries = 3): Promise<number[]> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await generateEmbedding(text)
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