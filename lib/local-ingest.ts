import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';
import { localEmbeddingService } from './local-embedding-service';
import { chunkDocument } from './chunker';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export interface LocalIngestionOptions {
  batchSize?: number;
  examLevel?: string;
  onProgress?: (progress: { processed: number; total: number; currentChunk: string }) => void;
}

export interface IngestionResult {
  success: boolean;
  documentsProcessed: number;
  chunksCreated: number;
  embeddingsGenerated: number;
  processingTime: number;
  error?: string;
}

export class LocalIngestionPipeline {
  private batchSize: number;

  constructor(batchSize: number = 25) { // Reduced from 50 to 25 for better memory management
    this.batchSize = batchSize;
  }

  /**
   * Process a single document with local embeddings
   */
  async processDocument(
    documentId: string,
    content: string,
    options: LocalIngestionOptions = {}
  ): Promise<IngestionResult> {
    const startTime = Date.now();
    
    try {
      console.log(`Starting local ingestion for document: ${documentId}`);
      
      // Initialize the embedding service
      await localEmbeddingService.initialize();
      
      // Chunk the document
      console.log('Chunking document...');
      const chunks = await chunkDocument(content);
      console.log(`Created ${chunks.length} chunks`);
      
      if (chunks.length === 0) {
        return {
          success: false,
          documentsProcessed: 0,
          chunksCreated: 0,
          embeddingsGenerated: 0,
          processingTime: Date.now() - startTime,
          error: 'No chunks created from document'
        };
      }
      
      // Process chunks in batches
      const batchSize = options.batchSize || this.batchSize;
      const batches = this.createBatches(chunks, batchSize);
      let totalProcessed = 0;
      
      console.log(`Processing ${chunks.length} chunks in ${batches.length} batches`);
      
      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        console.log(`Processing batch ${batchIndex + 1}/${batches.length}`);
        
        // Generate embeddings for the batch
        const batchTexts = batch.map(chunk => chunk.content);
        const embeddings = await localEmbeddingService.generateBatchEmbeddings(batchTexts);
        
        // Prepare data for database insertion
        const embeddingData = batch.map((chunk, index) => ({
          document_id: documentId,
          chunk_content: chunk.content,
          chunk_index: chunk.startIndex || index, // Use startIndex from chunker, fallback to array index
          embedding: embeddings[index].embedding,
          exam_level: options.examLevel || null,
          metadata: {
            ...chunk.metadata,
            embedding_model: 'all-MiniLM-L6-v2',
            embedding_dimensions: embeddings[index].dimensions,
            processing_time_ms: embeddings[index].processingTime,
            start_index: chunk.startIndex,
            end_index: chunk.endIndex
          }
        }));
        
        // Insert into database
        const { error: insertError } = await supabase
          .from('cep_embeddings')
          .insert(embeddingData);
        
        if (insertError) {
          throw new Error(`Database insertion failed: ${insertError.message}`);
        }
        
        totalProcessed += batch.length;
        
        // Report progress
        if (options.onProgress) {
          options.onProgress({
            processed: totalProcessed,
            total: chunks.length,
            currentChunk: batch[0].content.substring(0, 100) + '...'
          });
        }
        
        console.log(`Batch ${batchIndex + 1} completed. Progress: ${totalProcessed}/${chunks.length}`);
        
        // Memory management: force garbage collection between batches
        if (global.gc) {
          global.gc();
        }
        
        // Add a small delay for very large documents to prevent memory buildup
        if (batch.length > 20) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        // Memory management
        if (global.gc) {
          global.gc();
        }
      }
      
      const processingTime = Date.now() - startTime;
      console.log(`Local ingestion completed in ${processingTime}ms`);
      
      return {
        success: true,
        documentsProcessed: 1,
        chunksCreated: chunks.length,
        embeddingsGenerated: chunks.length,
        processingTime
      };
      
    } catch (error) {
      console.error('Local ingestion failed:', error);
      return {
        success: false,
        documentsProcessed: 0,
        chunksCreated: 0,
        embeddingsGenerated: 0,
        processingTime: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Process multiple documents
   */
  async processDocuments(
    documents: Array<{ id: string; content: string }>,
    options: LocalIngestionOptions = {}
  ): Promise<IngestionResult> {
    const startTime = Date.now();
    let totalChunks = 0;
    let totalEmbeddings = 0;
    let successfulDocs = 0;
    
    console.log(`Starting batch ingestion of ${documents.length} documents`);
    
    for (let i = 0; i < documents.length; i++) {
      const doc = documents[i];
      console.log(`Processing document ${i + 1}/${documents.length}: ${doc.id}`);
      
      try {
        const result = await this.processDocument(doc.id, doc.content, {
          ...options,
          onProgress: (progress) => {
            if (options.onProgress) {
              options.onProgress({
                processed: progress.processed + totalChunks,
                total: progress.total + totalChunks,
                currentChunk: `Doc ${i + 1}/${documents.length}: ${progress.currentChunk}`
              });
            }
          }
        });
        
        if (result.success) {
          successfulDocs++;
          totalChunks += result.chunksCreated;
          totalEmbeddings += result.embeddingsGenerated;
        } else {
          console.error(`Failed to process document ${doc.id}: ${result.error}`);
        }
        
      } catch (error) {
        console.error(`Error processing document ${doc.id}:`, error);
      }
    }
    
    const processingTime = Date.now() - startTime;
    
    return {
      success: successfulDocs > 0,
      documentsProcessed: successfulDocs,
      chunksCreated: totalChunks,
      embeddingsGenerated: totalEmbeddings,
      processingTime
    };
  }

  /**
   * Re-ingest all documents from cep_documents table
   */
  async reingestAllDocuments(options: LocalIngestionOptions = {}): Promise<IngestionResult> {
    console.log('Starting complete re-ingestion with local embeddings');
    
    try {
      // Clear existing embeddings
      console.log('Clearing existing embeddings...');
      const { error: clearError } = await supabase
        .from('cep_embeddings')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all
      
      if (clearError) {
        throw new Error(`Failed to clear existing embeddings: ${clearError.message}`);
      }
      
      // Get all documents from cep_documents
      console.log('Fetching documents to re-ingest...');
      const { data: documents, error: fetchError } = await supabase
        .from('cep_documents')
        .select('id, content, exam_level');
      
      if (fetchError) {
        throw new Error(`Failed to fetch documents: ${fetchError.message}`);
      }
      
      if (!documents || documents.length === 0) {
        return {
          success: false,
          documentsProcessed: 0,
          chunksCreated: 0,
          embeddingsGenerated: 0,
          processingTime: 0,
          error: 'No documents found to re-ingest'
        };
      }
      
      console.log(`Found ${documents.length} documents to re-ingest`);
      
      // Process all documents
      const docsToProcess = documents.map(doc => ({
        id: doc.id,
        content: doc.content
      }));
      
      return await this.processDocuments(docsToProcess, {
        ...options,
        examLevel: undefined // Use exam_level from document record
      });
      
    } catch (error) {
      console.error('Re-ingestion failed:', error);
      return {
        success: false,
        documentsProcessed: 0,
        chunksCreated: 0,
        embeddingsGenerated: 0,
        processingTime: 0,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Create batches from array
   */
  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }

  /**
   * Get ingestion statistics
   */
  async getIngestionStats(): Promise<{
    totalEmbeddings: number;
    totalDocuments: number;
    averageChunksPerDocument: number;
    lastIngestionDate: string | null;
  }> {
    const { data: embeddings, error: embeddingsError } = await supabase
      .from('cep_embeddings')
      .select('document_id, created_at');
    
    if (embeddingsError) {
      throw new Error(`Failed to fetch embeddings stats: ${embeddingsError.message}`);
    }
    
    const { data: documents, error: documentsError } = await supabase
      .from('cep_documents')
      .select('id');
    
    if (documentsError) {
      throw new Error(`Failed to fetch documents stats: ${documentsError.message}`);
    }
    
    const totalEmbeddings = embeddings?.length || 0;
    const totalDocuments = documents?.length || 0;
    const averageChunksPerDocument = totalDocuments > 0 ? totalEmbeddings / totalDocuments : 0;
    
    const lastIngestionDate = embeddings && embeddings.length > 0
      ? embeddings.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0].created_at
      : null;
    
    return {
      totalEmbeddings,
      totalDocuments,
      averageChunksPerDocument: Math.round(averageChunksPerDocument * 100) / 100,
      lastIngestionDate
    };
  }
}

// Export singleton instance
export const localIngestionPipeline = new LocalIngestionPipeline();