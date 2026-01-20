import { supabase } from './supabase'
import { generateEmbedding } from './openai'
import { chunkDocument } from './chunker'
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
 * Memory-efficient document ingestion that processes content in smaller batches
 */
export async function memoryEfficientIngest(
  filePath: string,
  title: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null
): Promise<void> {
  console.log(`🚀 Starting memory-efficient processing: ${title}`)
  if (examLevel) {
    console.log(`🏷️  Tagging content as ${examLevel} level`)
  }

  // Read and process file
  const fileExtension = path.extname(filePath).toLowerCase()
  let content: string

  if (fileExtension === '.pdf') {
    console.log('📄 Processing PDF with LlamaParse...')
    content = await processPDF(filePath)
    console.log(`📄 PDF processed, content length: ${content.length} characters`)
  } else {
    content = await fs.readFile(filePath, 'utf-8')
  }

  // If content is extremely large, split it into sections first
  if (content.length > 500000) { // 500KB threshold
    console.log('📚 Large document detected, splitting into sections...')
    await processSplitDocument(filePath, title, content, additionalMetadata, examLevel)
  } else {
    console.log('📄 Processing as single document...')
    await processSingleDocument(filePath, title, content, additionalMetadata, examLevel)
  }
}

/**
 * Process a large document by splitting it into logical sections
 */
async function processSplitDocument(
  filePath: string,
  title: string,
  content: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null
): Promise<void> {
  
  // Extract metadata
  const extractedMetadata = extractMetadata(filePath, content)
  const metadata = { ...extractedMetadata, ...additionalMetadata }

  // Create parent document
  const parentDocumentData: any = {
    title: `${title} (Complete Document)`,
    content: `Large document split into sections for efficient processing. Total length: ${content.length} characters.`,
    metadata: {
      ...metadata,
      is_split_parent: true,
      original_filename: path.basename(filePath),
      total_content_length: content.length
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

  // Split content into sections (approximately 100KB each)
  const sectionSize = 100000 // 100KB per section
  const sections = splitContentIntoSections(content, sectionSize)
  
  console.log(`📚 Split into ${sections.length} sections`)

  // Process each section
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i]
    const sectionNumber = i + 1
    
    console.log(`\n🔄 Processing section ${sectionNumber}/${sections.length}...`)
    
    try {
      await processSectionWithRetry(
        section,
        `${title} (Section ${sectionNumber})`,
        sectionNumber,
        parentDocument.id,
        metadata,
        examLevel
      )
      
      console.log(`✅ Section ${sectionNumber} completed`)
      
      // Small delay between sections to prevent rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000))
      
    } catch (error: any) {
      console.error(`❌ Error processing section ${sectionNumber}:`, error.message)
      // Continue with next section instead of failing completely
    }
  }

  console.log(`\n🎉 Document processing complete: ${title}`)
}

/**
 * Process a single document (smaller documents)
 */
async function processSingleDocument(
  filePath: string,
  title: string,
  content: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null
): Promise<void> {
  
  // Extract metadata
  const extractedMetadata = extractMetadata(filePath, content)
  const metadata = { ...extractedMetadata, ...additionalMetadata }

  // Insert document
  const documentData: any = {
    title,
    content,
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
  await processDocumentChunks(document.id, content, metadata, examLevel)
  
  console.log(`✅ Successfully ingested document: ${title}`)
}

/**
 * Process a section with retry logic
 */
async function processSectionWithRetry(
  content: string,
  sectionTitle: string,
  sectionNumber: number,
  parentDocumentId: string,
  metadata: any,
  examLevel?: string | null,
  maxRetries: number = 2
): Promise<void> {
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // Create section document
      const sectionDocumentData: any = {
        title: sectionTitle,
        content: content,
        metadata: {
          ...metadata,
          parent_document_id: parentDocumentId,
          section_number: sectionNumber,
          is_document_section: true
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
      await processDocumentChunks(sectionDocument.id, content, metadata, examLevel)
      
      return // Success, exit retry loop
      
    } catch (error: any) {
      console.error(`   ❌ Attempt ${attempt} failed:`, error.message)
      
      if (attempt === maxRetries) {
        throw error // Re-throw on final attempt
      }
      
      // Wait before retry
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  }
}

/**
 * Process document chunks with memory-efficient batching
 */
async function processDocumentChunks(
  documentId: string,
  content: string,
  metadata: any,
  examLevel?: string | null
): Promise<void> {
  
  // Chunk document
  const chunks = chunkDocument(content, {
    page_number: metadata.page_number,
    section_header: metadata.section_header,
  })

  console.log(`   🔪 Generated ${chunks.length} chunks`)

  if (chunks.length === 0) {
    return
  }

  // Process chunks in small batches to manage memory and API rate limits
  const chunkBatchSize = 3 // Very small batches to prevent memory issues
  let totalChunksProcessed = 0

  for (let i = 0; i < chunks.length; i += chunkBatchSize) {
    const chunkBatch = chunks.slice(i, i + chunkBatchSize)
    
    try {
      // Generate embeddings for chunk batch
      const embeddings = await Promise.all(
        chunkBatch.map(chunk => generateEmbedding(chunk.content))
      )

      // Insert embeddings
      const embeddingsToInsert = chunkBatch.map((chunk, index) => {
        const embeddingData: any = {
          document_id: documentId,
          chunk_content: chunk.content,
          embedding: embeddings[index],
          chunk_index: i + index,
          metadata: chunk.metadata || {},
        }
        
        if (examLevel) {
          embeddingData.exam_level = examLevel
        }
        
        return embeddingData
      })

      const { error: embedError } = await supabase
        .from('cep_embeddings')
        .insert(embeddingsToInsert)

      if (embedError) {
        throw new Error(`Failed to insert embeddings: ${embedError.message}`)
      }

      totalChunksProcessed += chunkBatch.length
      console.log(`   ✅ Processed chunks ${i + 1}-${Math.min(i + chunkBatchSize, chunks.length)}`)

      // Delay between chunk batches to prevent rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000))
      
    } catch (error: any) {
      console.error(`   ❌ Error processing chunk batch ${i + 1}-${Math.min(i + chunkBatchSize, chunks.length)}:`, error.message)
      // Continue with next batch
    }
  }

  console.log(`   📊 Total chunks processed: ${totalChunksProcessed}`)
}

/**
 * Split content into logical sections
 */
function splitContentIntoSections(content: string, maxSectionSize: number): string[] {
  const sections: string[] = []
  
  // Try to split by major headings first
  const majorSections = content.split(/\n\s*#{1,2}\s+/);
  
  if (majorSections.length > 1 && majorSections.every(section => section.length < maxSectionSize)) {
    return majorSections.filter(section => section.trim().length > 0)
  }
  
  // Fallback: split by size with paragraph boundaries
  let currentSection = ''
  const paragraphs = content.split(/\n\s*\n/)
  
  for (const paragraph of paragraphs) {
    if (currentSection.length + paragraph.length > maxSectionSize && currentSection.length > 0) {
      sections.push(currentSection.trim())
      currentSection = paragraph
    } else {
      currentSection += (currentSection ? '\n\n' : '') + paragraph
    }
  }
  
  if (currentSection.trim()) {
    sections.push(currentSection.trim())
  }
  
  return sections.filter(section => section.length > 0)
}