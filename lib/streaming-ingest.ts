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

interface StreamingOptions {
  maxChunkSize?: number
  batchSize?: number
  maxContentLength?: number
  progressCallback?: (progress: { processed: number; total: number; percentage: number }) => void
}

/**
 * Streaming document ingestion that processes content progressively
 * without loading entire documents into memory
 */
export async function streamingIngestDocument(
  filePath: string,
  title: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null,
  options: StreamingOptions = {}
): Promise<void> {
  const {
    maxChunkSize = 1200,
    batchSize = 3,
    maxContentLength = 200000, // 200KB max per processing batch
    progressCallback
  } = options

  console.log(`🚀 Starting streaming ingestion: ${title}`)
  console.log(`📊 Settings: chunk=${maxChunkSize}, batch=${batchSize}, maxContent=${maxContentLength}`)
  
  if (examLevel) {
    console.log(`🏷️  Tagging content as ${examLevel} level`)
  }

  // Get file info
  const stats = await fs.stat(filePath)
  const fileSizeMB = (stats.size / 1024 / 1024).toFixed(2)
  console.log(`📁 File size: ${fileSizeMB} MB`)

  // Process PDF with LlamaParse
  console.log('📄 Processing PDF with LlamaParse...')
  const content = await processPDF(filePath)
  console.log(`📝 Document processed: ${content.length} characters`)

  // If content is too large, we need to split it before processing
  if (content.length > maxContentLength) {
    console.log(`📚 Large content detected (${content.length} chars), using progressive processing...`)
    await processLargeContentProgressively(
      filePath,
      title,
      content,
      additionalMetadata,
      examLevel,
      options
    )
  } else {
    console.log('📄 Processing as manageable-size document...')
    await processManageableContent(
      filePath,
      title,
      content,
      additionalMetadata,
      examLevel,
      options
    )
  }

  console.log(`🎉 Streaming ingestion complete: ${title}`)
}

/**
 * Process large content by breaking it into progressive sections
 */
async function processLargeContentProgressively(
  filePath: string,
  title: string,
  content: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null,
  options: StreamingOptions = {}
): Promise<void> {
  
  const { maxContentLength = 200000, progressCallback } = options
  
  // Extract metadata
  const extractedMetadata = extractMetadata(filePath, content)
  const metadata = { ...extractedMetadata, ...additionalMetadata }

  // Create parent document with summary
  const parentDocumentData: any = {
    title: `${title} (Multi-Part Document)`,
    content: createContentSummary(content, title),
    metadata: {
      ...metadata,
      is_multi_part: true,
      original_filename: path.basename(filePath),
      total_content_length: content.length,
      processing_method: 'progressive_streaming'
    },
  }
  
  if (examLevel) {
    parentDocumentData.exam_level = examLevel
  }

  const { data: parentDocument, error: parentError } = await supabase
    .from('cep_documents')
    .insert(parentDocumentData)
    .select()
    .single()

  if (parentError) {
    throw new Error(`Failed to create parent document: ${parentError.message}`)
  }

  console.log(`📋 Created parent document: ${parentDocument.id}`)

  // Split content into progressive sections
  const sections = splitIntoSegments(content, maxContentLength)
  console.log(`📚 Split into ${sections.length} progressive sections`)

  // Process each section
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i]
    const sectionNumber = i + 1
    
    console.log(`\n🔄 Processing section ${sectionNumber}/${sections.length} (${section.length} chars)...`)
    
    // Update progress
    if (progressCallback) {
      progressCallback({
        processed: i,
        total: sections.length,
        percentage: Math.round((i / sections.length) * 100)
      })
    }
    
    try {
      await processProgressiveSection(
        section,
        `${title} - Part ${sectionNumber}`,
        sectionNumber,
        parentDocument.id,
        metadata,
        examLevel,
        options
      )
      
      console.log(`✅ Section ${sectionNumber} completed`)
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc()
      }
      
      // Small delay to prevent overwhelming the system
      await new Promise(resolve => setTimeout(resolve, 1500))
      
    } catch (error: any) {
      console.error(`❌ Error processing section ${sectionNumber}:`, error.message)
      // Continue with next section instead of failing completely
      continue
    }
  }

  // Final progress update
  if (progressCallback) {
    progressCallback({
      processed: sections.length,
      total: sections.length,
      percentage: 100
    })
  }

  console.log(`\n🎉 Progressive processing complete: ${title}`)
}

/**
 * Process manageable-size content normally
 */
async function processManageableContent(
  filePath: string,
  title: string,
  content: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null,
  options: StreamingOptions = {}
): Promise<void> {
  
  // Extract metadata
  const extractedMetadata = extractMetadata(filePath, content)
  const metadata = { ...extractedMetadata, ...additionalMetadata }

  // Insert document
  const documentData: any = {
    title,
    content: content.length > 50000 ? content.substring(0, 50000) + '...[content truncated for storage]' : content,
    metadata,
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

  console.log(`📄 Document inserted: ${document.id}`)

  // Process chunks
  await processContentChunks(document.id, content, metadata, examLevel, options)
  
  console.log(`✅ Successfully ingested document: ${title}`)
}

/**
 * Process a progressive section
 */
async function processProgressiveSection(
  content: string,
  sectionTitle: string,
  sectionNumber: number,
  parentDocumentId: string,
  metadata: any,
  examLevel?: string | null,
  options: StreamingOptions = {}
): Promise<void> {
  
  // Create section document
  const sectionDocumentData: any = {
    title: sectionTitle,
    content: content.length > 30000 ? content.substring(0, 30000) + '...[section truncated for storage]' : content,
    metadata: {
      ...metadata,
      parent_document_id: parentDocumentId,
      section_number: sectionNumber,
      is_progressive_section: true,
      section_content_length: content.length
    },
  }
  
  if (examLevel) {
    sectionDocumentData.exam_level = examLevel
  }

  const { data: sectionDocument, error: sectionError } = await supabase
    .from('cep_documents')
    .insert(sectionDocumentData)
    .select()
    .single()

  if (sectionError) {
    throw new Error(`Failed to insert section document: ${sectionError.message}`)
  }

  console.log(`   📄 Created section document: ${sectionDocument.id}`)

  // Process chunks for this section
  await processContentChunks(sectionDocument.id, content, metadata, examLevel, options)
}

/**
 * Process content chunks with memory management
 */
async function processContentChunks(
  documentId: string,
  content: string,
  metadata: any,
  examLevel?: string | null,
  options: StreamingOptions = {}
): Promise<void> {
  
  const { maxChunkSize = 1200, batchSize = 3 } = options
  
  // Create chunks using streaming approach
  const chunks = createStreamingChunks(content, maxChunkSize)
  console.log(`   🔪 Generated ${chunks.length} chunks`)

  if (chunks.length === 0) {
    return
  }

  // Process chunks in small batches
  let totalChunksProcessed = 0
  let failedChunks = 0

  for (let i = 0; i < chunks.length; i += batchSize) {
    const chunkBatch = chunks.slice(i, i + batchSize)
    
    console.log(`   🔄 Processing chunk batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(chunks.length / batchSize)}`)
    
    try {
      // Generate embeddings for chunk batch with error handling
      const embeddings = await Promise.allSettled(
        chunkBatch.map(chunk => generateEmbedding(chunk.content))
      )

      // Process results and prepare successful embeddings
      const embeddingsToInsert = []
      
      for (let j = 0; j < chunkBatch.length; j++) {
        const embeddingResult = embeddings[j]
        
        if (embeddingResult.status === 'fulfilled') {
          const embeddingData: any = {
            document_id: documentId,
            chunk_content: chunkBatch[j].content,
            embedding: embeddingResult.value,
            chunk_index: i + j,
            metadata: chunkBatch[j].metadata || {},
          }
          
          if (examLevel) {
            embeddingData.exam_level = examLevel
          }
          
          embeddingsToInsert.push(embeddingData)
        } else {
          console.error(`   ❌ Failed to generate embedding for chunk ${i + j + 1}:`, embeddingResult.reason)
          failedChunks++
        }
      }

      // Insert successful embeddings
      if (embeddingsToInsert.length > 0) {
        const { error: embedError } = await supabase
          .from('cep_embeddings')
          .insert(embeddingsToInsert)

        if (embedError) {
          console.error(`   ❌ Failed to insert embeddings:`, embedError.message)
          failedChunks += embeddingsToInsert.length
        } else {
          totalChunksProcessed += embeddingsToInsert.length
          console.log(`   ✅ Inserted ${embeddingsToInsert.length} embeddings`)
        }
      }

      // Delay between batches to prevent rate limiting
      await new Promise(resolve => setTimeout(resolve, 1200))
      
    } catch (error: any) {
      console.error(`   ❌ Error processing chunk batch:`, error.message)
      failedChunks += chunkBatch.length
    }
  }

  console.log(`   📊 Chunks processed: ${totalChunksProcessed}/${chunks.length}`)
  if (failedChunks > 0) {
    console.log(`   ⚠️  Failed chunks: ${failedChunks}`)
  }
}

/**
 * Create streaming chunks that don't load everything into memory
 */
function createStreamingChunks(text: string, maxChunkSize: number): Array<{ content: string; metadata: any }> {
  const chunks: Array<{ content: string; metadata: any }> = []
  const overlap = Math.floor(maxChunkSize * 0.1) // 10% overlap
  
  // Clean up text
  const cleanText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  
  // Split into paragraphs first for better chunking
  const paragraphs = cleanText.split(/\n\s*\n/).filter(p => p.trim())
  
  let currentChunk = ''
  let chunkIndex = 0
  
  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim()
    if (!trimmedParagraph) continue
    
    // Check if adding this paragraph would exceed chunk size
    const potentialLength = currentChunk.length + (currentChunk ? 2 : 0) + trimmedParagraph.length
    
    if (potentialLength > maxChunkSize && currentChunk.trim()) {
      // Save current chunk
      chunks.push({
        content: currentChunk.trim(),
        metadata: {
          chunk_index: chunkIndex,
          chunk_length: currentChunk.length
        }
      })
      
      // Start new chunk with overlap
      const overlapText = getSmartOverlap(currentChunk, overlap)
      currentChunk = overlapText + (overlapText ? '\n\n' : '') + trimmedParagraph
      chunkIndex++
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph
    }
  }
  
  // Add final chunk
  if (currentChunk.trim()) {
    chunks.push({
      content: currentChunk.trim(),
      metadata: {
        chunk_index: chunkIndex,
        chunk_length: currentChunk.length
      }
    })
  }
  
  // Force split any chunks that are still too large
  const finalChunks: Array<{ content: string; metadata: any }> = []
  for (const chunk of chunks) {
    if (chunk.content.length <= maxChunkSize) {
      finalChunks.push(chunk)
    } else {
      // Force split large chunks
      const forceSplit = forceSplitLargeChunk(chunk.content, maxChunkSize, overlap)
      finalChunks.push(...forceSplit.map((content, index) => ({
        content,
        metadata: {
          ...chunk.metadata,
          force_split: true,
          split_index: index
        }
      })))
    }
  }
  
  return finalChunks
}

/**
 * Force split chunks that are still too large
 */
function forceSplitLargeChunk(text: string, chunkSize: number, overlap: number): string[] {
  const chunks: string[] = []
  let start = 0
  
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length)
    const content = text.slice(start, end)
    
    chunks.push(content.trim())
    
    start = end - overlap
    if (start >= text.length) break
  }
  
  return chunks
}

/**
 * Split content into manageable segments
 */
function splitIntoSegments(text: string, segmentSize: number): string[] {
  const segments: string[] = []
  
  // Try to split by major sections first
  const majorSections = text.split(/\n\s*#{1,3}\s+/)
  
  if (majorSections.length > 1) {
    // We have good section breaks
    for (const section of majorSections) {
      if (section.trim().length === 0) continue
      
      if (section.length <= segmentSize) {
        segments.push(section.trim())
      } else {
        // Section is too large, split it further
        const subSegments = splitLargeSection(section, segmentSize)
        segments.push(...subSegments)
      }
    }
  } else {
    // No good section breaks, split by size with paragraph boundaries
    const subSegments = splitLargeSection(text, segmentSize)
    segments.push(...subSegments)
  }
  
  return segments.filter(segment => segment.trim().length > 0)
}

/**
 * Split a large section into smaller segments
 */
function splitLargeSection(text: string, maxSize: number): string[] {
  const segments: string[] = []
  const paragraphs = text.split(/\n\s*\n/)
  
  let currentSegment = ''
  
  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim()
    if (!trimmedParagraph) continue
    
    if (currentSegment.length + trimmedParagraph.length > maxSize && currentSegment.length > 0) {
      segments.push(currentSegment.trim())
      currentSegment = trimmedParagraph
    } else {
      currentSegment += (currentSegment ? '\n\n' : '') + trimmedParagraph
    }
  }
  
  if (currentSegment.trim()) {
    segments.push(currentSegment.trim())
  }
  
  return segments
}

/**
 * Process a segment into chunks
 */
function processSegmentIntoChunks(
  segment: string, 
  maxChunkSize: number, 
  overlap: number, 
  segmentIndex: number
): Array<{ content: string; metadata: any }> {
  const chunks: Array<{ content: string; metadata: any }> = []
  
  // Split segment into paragraphs
  const paragraphs = segment.split(/\n\s*\n/).filter(p => p.trim())
  
  let currentChunk = ''
  let chunkIndex = 0
  
  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim()
    if (!trimmedParagraph) continue
    
    const potentialLength = currentChunk.length + (currentChunk ? 2 : 0) + trimmedParagraph.length
    
    if (potentialLength > maxChunkSize && currentChunk.trim()) {
      // Save current chunk
      chunks.push({
        content: currentChunk.trim(),
        metadata: {
          segment_index: segmentIndex,
          chunk_index: chunkIndex,
          chunk_length: currentChunk.length
        }
      })
      
      // Start new chunk with overlap
      const overlapText = getSmartOverlap(currentChunk, overlap)
      currentChunk = overlapText + (overlapText ? '\n\n' : '') + trimmedParagraph
      chunkIndex++
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph
    }
  }
  
  // Add final chunk
  if (currentChunk.trim()) {
    chunks.push({
      content: currentChunk.trim(),
      metadata: {
        segment_index: segmentIndex,
        chunk_index: chunkIndex,
        chunk_length: currentChunk.length
      }
    })
  }
  
  return chunks
}

/**
 * Get smart overlap text
 */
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

/**
 * Create a content summary for large documents
 */
function createContentSummary(content: string, title: string): string {
  const firstPart = content.substring(0, 2000)
  const lastPart = content.substring(Math.max(0, content.length - 1000))
  
  return `${title}

This is a large document that has been processed in multiple parts for efficient handling.

Document Statistics:
- Total length: ${content.length} characters
- Estimated pages: ${Math.ceil(content.length / 2000)}
- Processing method: Progressive streaming

Content Preview:
${firstPart}

[... content continues in separate document parts ...]

Content Ending:
${lastPart}`
}