import { supabase } from './supabase'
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
 * Ingest a document into the knowledge base (text-only, no embeddings)
 * Use this when OpenAI API key is not available
 */
export async function ingestDocumentTextOnly(
  filePath: string,
  title: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null
): Promise<void> {
  console.log(`Processing document: ${title}`)
  if (examLevel) {
    console.log(`Tagging content as ${examLevel} level`)
  }
  console.log('⚠️  Text-only mode: Skipping embeddings (OpenAI API key not available)')

  // Read and process file
  const fileExtension = path.extname(filePath).toLowerCase()
  let content: string

  if (fileExtension === '.pdf') {
    content = await processPDF(filePath)
  } else {
    content = await fs.readFile(filePath, 'utf-8')
  }

  // Extract metadata
  const extractedMetadata = extractMetadata(filePath, content)
  const metadata = { ...extractedMetadata, ...additionalMetadata }

  // Insert document with exam level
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

  console.log(`Document inserted: ${document.id}`)

  // Chunk document
  const chunks = chunkDocument(content, {
    page_number: metadata.page_number,
    section_header: metadata.section_header,
  })

  console.log(`Generated ${chunks.length} chunks`)

  // Insert chunks WITHOUT embeddings (will be null)
  const chunksToInsert = chunks.map((chunk, index) => {
    const chunkData: any = {
      document_id: document.id,
      chunk_content: chunk.content,
      embedding: null, // Will be filled later when OpenAI key is available
      chunk_index: index,
      metadata: chunk.metadata || {},
    }
    
    if (examLevel) {
      chunkData.exam_level = examLevel
    }
    
    return chunkData
  })

  // Insert in batches
  const batchSize = 50
  for (let i = 0; i < chunksToInsert.length; i += batchSize) {
    const batch = chunksToInsert.slice(i, i + batchSize)

    const { error: embedError } = await supabase
      .from('cep_embeddings')
      .insert(batch)

    if (embedError) {
      throw new Error(`Failed to insert chunks: ${embedError.message}`)
    }

    console.log(`Inserted chunks ${i + 1}-${Math.min(i + batchSize, chunksToInsert.length)}`)
  }

  console.log(`✅ Successfully ingested document: ${title}`)
  console.log(`⚠️  Note: Embeddings are NULL - add OpenAI API key and run embedding generation later`)
}