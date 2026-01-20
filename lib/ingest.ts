import { supabase, CEPDocument } from './supabase'
import { generateEmbedding } from './openai'
import { chunkDocument, Chunk } from './chunker'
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
 * Ingest a document into the knowledge base
 */
export async function ingestDocument(
  filePath: string,
  title: string,
  additionalMetadata?: DocumentMetadata,
  examLevel?: string | null
): Promise<void> {
  console.log(`Processing document: ${title}`)
  if (examLevel) {
    console.log(`Tagging content as ${examLevel} level`)
  }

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

  // Process chunks in batches to avoid rate limits
  const batchSize = 10
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize)

    // Generate embeddings for batch
    const embeddings = await Promise.all(
      batch.map(chunk => generateEmbedding(chunk.content))
    )

    // Insert embeddings with exam level
    const embeddingsToInsert = batch.map((chunk, index) => {
      const embeddingData: any = {
        document_id: document.id,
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

    console.log(`Inserted embeddings ${i + 1}-${Math.min(i + batchSize, chunks.length)}`)

    // Small delay to avoid rate limits
    await new Promise(resolve => setTimeout(resolve, 1000))
  }

  console.log(`Successfully ingested document: ${title}`)
}

