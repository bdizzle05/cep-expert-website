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

interface ProgressiveOptions {
  maxChunkSize?: number
  batchSize?: number
  maxSectionSize?: number
  progressCallback?: (progress: { processed: number; total: number; percentage: number }) => void
}

/**
 * Progressive document ingestion that processes content in very small sections
 * to avoid memory issues with large documents
 */
export async function progressiveIngestDocument(
  filePath: string,
  title: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null,
  options: ProgressiveOptions = {}
): Promise<void> {
  const {
    maxChunkSize = 800,
    batchSize = 2,
    maxSectionSize = 50000, // 50KB sections
    progressCallback
  } = options

  console.log(`🚀 Starting progressive ingestion: ${title}`)
  console.log(`📊 Settings: chunk=${maxChunkSize}, batch=${batchSize}, section=${maxSectionSize}`)
  
  if (examLevel) {
    console.log(`🏷️  Tagging content as ${examLevel} level`)
  }

  // Get file info
  const stats = await fs.stat(filePath)
  const fileSizeMB = (stats.size / 1024 / 1024).toFixed(2)
  console.log(`📁 File size: ${fileSizeMB} MB`)

  // Process PDF with LlamaParse
  console.log('📄 Processing PDF with LlamaParse...')
  const fullContent = await processPDF(filePath)
  console.log(`📝 Document processed: ${fullContent.length} characters`)

  // Extract metadata
  const extractedMetadata = extractMetadata(filePath, fullContent)
  const metadata = { ...extractedMetadata, ...additionalMetadata }

  // Create parent document with summary only
  const parentDocumentData: any = {
    title: `${title} (Progressive Document)`,
    content: createDocumentSummary(fullContent, title),
    metadata: {
      ...metadata,
      is_progressive_document: true,
      original_filename: path.basename(filePath),
      total_content_length: fullContent.length,
      processing_method: 'progressive_sections'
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

  // Process content in progressive sections
  await processContentProgressively(
    fullContent,
    title,
    parentDocument.id,
    metadata,
    examLevel,
    options
  )

  console.log(`🎉 Progressive ingestion complete: ${title}`)
}

/**
 * Process content progressively in small sections
 */
async function processContentProgressively(
  fullContent: string,
  title: string,
  parentDocumentId: string,
  metadata: any,
  examLevel?: string | null,
  options: ProgressiveOptions = {}
): Promise<void> {
  
  const { maxSectionSize = 50000, progressCallback } = options
  
  // Split content into small sections
  const sections = splitContentIntoSmallSections(fullContent, maxSectionSize)
  console.log(`📚 Split into ${sections.length} small sections`)

  let totalProcessed = 0
  let totalFailed = 0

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
      const processed = await processSmallSection(
        section,
        `${title} - Section ${sectionNumber}`,
        sectionNumber,
        parentDocumentId,
        metadata,
        examLevel,
        options
      )
      
      totalProcessed += processed
      console.log(`✅ Section ${sectionNumber} completed (${processed} chunks)`)
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc()
      }
      
      // Delay between sections to prevent overwhelming the system
      await new Promise(resolve => setTimeout(resolve, 2000))
      
    } catch (error: any) {
      console.error(`❌ Error processing section ${sectionNumber}:`, error.message)
      totalFailed++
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

  console.log(`\n📊 Final stats: ${totalProcessed} chunks processed, ${totalFailed} sections failed`)
}

/**
 * Process a small section of content
 */
async function processSmallSection(
  content: string,
  sectionTitle: string,
  sectionNumber: number,
  parentDocumentId: string,
  metadata: any,
  examLevel?: string | null,
  options: ProgressiveOptions = {}
): Promise<number> {
  
  // Create section document
  const sectionDocumentData: any = {
    title: sectionTitle,
    content: content.length > 20000 ? content.substring(0, 20000) + '...[truncated]' : content,
    metadata: {
      ...metadata,
      parent_document_id: parentDocumentId,
      section_number: sectionNumber,
      is_small_section: true,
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
  const chunksProcessed = await processSmallSectionChunks(
    sectionDocument.id,
    content,
    metadata,
    examLevel,
    options
  )
  
  return chunksProcessed
}

/**
 * Process chunks for a small section
 */
async function processSmallSectionChunks(
  documentId: string,
  content: string,
  metadata: any,
  examLevel?: string | null,
  options: ProgressiveOptions = {}
): Promise<number> {
  
  const { maxChunkSize = 800, batchSize = 2 } = options
  
  // Create small chunks
  const chunks = createSmallChunks(content, maxChunkSize)
  console.log(`   🔪 Generated ${chunks.length} chunks`)

  if (chunks.length === 0) {
    return 0
  }

  let totalChunksProcessed = 0
  let failedChunks = 0

  // Process chunks in very small batches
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
      await new Promise(resolve => setTimeout(resolve, 1500))
      
    } catch (error: any) {
      console.error(`   ❌ Error processing chunk batch:`, error.message)
      failedChunks += chunkBatch.length
    }
  }

  console.log(`   📊 Chunks processed: ${totalChunksProcessed}/${chunks.length}`)
  if (failedChunks > 0) {
    console.log(`   ⚠️  Failed chunks: ${failedChunks}`)
  }
  
  return totalChunksProcessed
}

/**
 * Split content into small sections to avoid memory issues
 */
function splitContentIntoSmallSections(content: string, maxSectionSize: number): string[] {
  const sections: string[] = []
  
  // Clean up text
  const cleanContent = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  
  // Try to split by major headings first
  const majorSections = cleanContent.split(/\n\s*#{1,3}\s+/)
  
  if (majorSections.length > 1) {
    // We have good section breaks
    for (const section of majorSections) {
      if (section.trim().length === 0) continue
      
      if (section.length <= maxSectionSize) {
        sections.push(section.trim())
      } else {
        // Section is too large, split it further
        const subSections = splitLargeSection(section, maxSectionSize)
        sections.push(...subSections)
      }
    }
  } else {
    // No good section breaks, split by paragraphs and size
    const subSections = splitLargeSection(cleanContent, maxSectionSize)
    sections.push(...subSections)
  }
  
  return sections.filter(section => section.trim().length > 0)
}

/**
 * Split a large section into smaller sections
 */
function splitLargeSection(text: string, maxSize: number): string[] {
  const sections: string[] = []
  
  // Split by paragraphs first
  const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim())
  
  let currentSection = ''
  
  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim()
    if (!trimmedParagraph) continue
    
    const potentialLength = currentSection.length + (currentSection ? 2 : 0) + trimmedParagraph.length
    
    if (potentialLength > maxSize && currentSection.length > 0) {
      sections.push(currentSection.trim())
      currentSection = trimmedParagraph
    } else {
      currentSection += (currentSection ? '\n\n' : '') + trimmedParagraph
    }
  }
  
  if (currentSection.trim()) {
    sections.push(currentSection.trim())
  }
  
  // If we still have sections that are too large, force split them
  const finalSections: string[] = []
  for (const section of sections) {
    if (section.length <= maxSize) {
      finalSections.push(section)
    } else {
      const forceSplit = forceSplitSection(section, maxSize)
      finalSections.push(...forceSplit)
    }
  }
  
  return finalSections
}

/**
 * Force split a section that's still too large
 */
function forceSplitSection(text: string, maxSize: number): string[] {
  const sections: string[] = []
  let start = 0
  
  while (start < text.length) {
    const end = Math.min(start + maxSize, text.length)
    const section = text.slice(start, end)
    
    sections.push(section.trim())
    start = end - Math.floor(maxSize * 0.1) // 10% overlap
    
    if (start >= text.length) break
  }
  
  return sections.filter(section => section.length > 0)
}

/**
 * Create small chunks from content
 */
function createSmallChunks(text: string, maxChunkSize: number): Array<{ content: string; metadata: any }> {
  const chunks: Array<{ content: string; metadata: any }> = []
  const overlap = Math.floor(maxChunkSize * 0.1) // 10% overlap
  
  // Clean up text
  const cleanText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  
  // Split into paragraphs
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
      const forceSplit = forceSplitChunk(chunk.content, maxChunkSize, overlap)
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
function forceSplitChunk(text: string, chunkSize: number, overlap: number): string[] {
  const chunks: string[] = []
  let start = 0
  
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length)
    const content = text.slice(start, end)
    
    chunks.push(content.trim())
    
    start = end - overlap
    if (start >= text.length) break
  }
  
  return chunks.filter(chunk => chunk.length > 0)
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
 * Create a document summary for the parent document
 */
function createDocumentSummary(content: string, title: string): string {
  const firstPart = content.substring(0, 1500)
  const lastPart = content.substring(Math.max(0, content.length - 500))
  
  return `${title}

This document has been processed using progressive ingestion to handle large content efficiently.

Document Statistics:
- Total length: ${content.length} characters
- Estimated pages: ${Math.ceil(content.length / 2000)}
- Processing method: Progressive sections

Content Preview:
${firstPart}

[... content continues in separate sections ...]

Content Ending:
${lastPart}`
}