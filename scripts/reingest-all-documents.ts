#!/usr/bin/env tsx

/**
 * Re-ingest all documents with local embeddings
 * This replaces all OpenAI embeddings with local all-MiniLM-L6-v2 embeddings
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { localIngestionPipeline } from '../lib/local-ingest';
import { localEmbeddingService } from '../lib/local-embedding-service';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface ReingestionStats {
  totalDocuments: number;
  processedDocuments: number;
  totalChunks: number;
  totalEmbeddings: number;
  totalProcessingTime: number;
  averageTimePerDocument: number;
  averageTimePerEmbedding: number;
  errors: Array<{ documentId: string; title: string; error: string }>;
}

async function reingestAllDocuments() {
  console.log('🚀 Re-ingesting All Documents with Local Embeddings');
  console.log('===================================================');
  console.log('⚠️  This will replace ALL existing embeddings with local embeddings');
  console.log('⚠️  Processing time depends on document count and size');
  
  const startTime = Date.now();
  const stats: ReingestionStats = {
    totalDocuments: 0,
    processedDocuments: 0,
    totalChunks: 0,
    totalEmbeddings: 0,
    totalProcessingTime: 0,
    averageTimePerDocument: 0,
    averageTimePerEmbedding: 0,
    errors: []
  };
  
  try {
    // Step 1: Initialize embedding service
    console.log('\n1. Initializing local embedding service...');
    await localEmbeddingService.initialize();
    console.log('✅ Local embedding service ready');
    
    // Step 2: Get all documents
    console.log('\n2. Fetching all documents...');
    const { data: documents, error: fetchError } = await supabase
      .from('cep_documents')
      .select('id, title, content, exam_level, created_at')
      .order('created_at', { ascending: true });
    
    if (fetchError) {
      throw new Error(`Failed to fetch documents: ${fetchError.message}`);
    }
    
    if (!documents || documents.length === 0) {
      console.log('⚠️  No documents found to process');
      return;
    }
    
    stats.totalDocuments = documents.length;
    console.log(`✅ Found ${documents.length} documents to process`);
    
    // Step 3: Clear existing embeddings
    console.log('\n3. Clearing existing embeddings...');
    const { error: clearError } = await supabase
      .from('cep_embeddings')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all
    
    if (clearError) {
      console.warn('⚠️  Failed to clear existing embeddings:', clearError.message);
      console.log('   Continuing with re-ingestion...');
    } else {
      console.log('✅ Existing embeddings cleared');
    }
    
    // Step 4: Process each document
    console.log('\n4. Processing documents with local embeddings...');
    console.log('=' .repeat(60));
    
    for (let i = 0; i < documents.length; i++) {
      const doc = documents[i];
      const docStartTime = Date.now();
      
      console.log(`\n📄 Document ${i + 1}/${documents.length}: ${doc.title}`);
      console.log(`   ID: ${doc.id}`);
      console.log(`   Content length: ${doc.content?.length || 0} characters`);
      console.log(`   Exam level: ${doc.exam_level || 'Not specified'}`);
      
      if (!doc.content || doc.content.trim().length === 0) {
        console.log('   ⚠️  Skipping - no content');
        stats.errors.push({
          documentId: doc.id,
          title: doc.title,
          error: 'No content available'
        });
        continue;
      }
      
      try {
        // Process the document
        const result = await localIngestionPipeline.processDocument(
          doc.id,
          doc.content,
          {
            examLevel: doc.exam_level,
            onProgress: (progress) => {
              process.stdout.write(`\r   Progress: ${progress.processed}/${progress.total} chunks processed`);
            }
          }
        );
        
        const docProcessingTime = Date.now() - docStartTime;
        
        if (result.success) {
          stats.processedDocuments++;
          stats.totalChunks += result.chunksCreated;
          stats.totalEmbeddings += result.embeddingsGenerated;
          stats.totalProcessingTime += docProcessingTime;
          
          console.log(`\n   ✅ Success! ${result.chunksCreated} chunks, ${result.embeddingsGenerated} embeddings`);
          console.log(`   ⏱️  Processing time: ${docProcessingTime}ms (${(result.embeddingsGenerated / (docProcessingTime / 1000)).toFixed(1)} embeddings/sec)`);
        } else {
          console.log(`\n   ❌ Failed: ${result.error}`);
          stats.errors.push({
            documentId: doc.id,
            title: doc.title,
            error: result.error || 'Unknown error'
          });
        }
        
      } catch (error) {
        const docProcessingTime = Date.now() - docStartTime;
        console.log(`\n   ❌ Error processing document: ${error}`);
        stats.errors.push({
          documentId: doc.id,
          title: doc.title,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
      
      // Memory management
      if (global.gc && i % 5 === 0) {
        global.gc();
      }
      
      // Progress summary
      const progressPercent = ((i + 1) / documents.length * 100).toFixed(1);
      console.log(`   📊 Overall progress: ${i + 1}/${documents.length} (${progressPercent}%)`);
    }
    
    // Step 5: Final statistics and validation
    const totalTime = Date.now() - startTime;
    stats.averageTimePerDocument = stats.processedDocuments > 0 ? stats.totalProcessingTime / stats.processedDocuments : 0;
    stats.averageTimePerEmbedding = stats.totalEmbeddings > 0 ? stats.totalProcessingTime / stats.totalEmbeddings : 0;
    
    console.log('\n' + '='.repeat(60));
    console.log('🎉 RE-INGESTION COMPLETED!');
    console.log('='.repeat(60));
    
    console.log('\n📊 FINAL STATISTICS:');
    console.log(`   Total documents found: ${stats.totalDocuments}`);
    console.log(`   Successfully processed: ${stats.processedDocuments}`);
    console.log(`   Failed documents: ${stats.errors.length}`);
    console.log(`   Total chunks created: ${stats.totalChunks}`);
    console.log(`   Total embeddings generated: ${stats.totalEmbeddings}`);
    console.log(`   Total processing time: ${(totalTime / 1000).toFixed(1)}s`);
    console.log(`   Average time per document: ${(stats.averageTimePerDocument / 1000).toFixed(1)}s`);
    console.log(`   Average time per embedding: ${stats.averageTimePerEmbedding.toFixed(1)}ms`);
    console.log(`   Overall speed: ${(stats.totalEmbeddings / (totalTime / 1000)).toFixed(1)} embeddings/second`);
    
    // Performance comparison
    const openaiEstimatedTime = stats.totalEmbeddings * 200; // 200ms per embedding with OpenAI
    const speedupFactor = openaiEstimatedTime / stats.totalProcessingTime;
    console.log(`\n🚀 PERFORMANCE GAINS:`);
    console.log(`   Local embeddings time: ${(stats.totalProcessingTime / 1000).toFixed(1)}s`);
    console.log(`   OpenAI estimated time: ${(openaiEstimatedTime / 1000).toFixed(1)}s`);
    console.log(`   Speed improvement: ${speedupFactor.toFixed(1)}x faster`);
    console.log(`   Time saved: ${((openaiEstimatedTime - stats.totalProcessingTime) / 1000 / 60).toFixed(1)} minutes`);
    
    // Error summary
    if (stats.errors.length > 0) {
      console.log(`\n⚠️  ERRORS (${stats.errors.length} documents):`);
      stats.errors.forEach((error, index) => {
        console.log(`   ${index + 1}. ${error.title} (${error.documentId})`);
        console.log(`      Error: ${error.error}`);
      });
    }
    
    // Verify final database state
    console.log('\n5. Verifying final database state...');
    const finalStats = await localIngestionPipeline.getIngestionStats();
    console.log(`✅ Database verification:`);
    console.log(`   Total embeddings in database: ${finalStats.totalEmbeddings}`);
    console.log(`   Total documents in database: ${finalStats.totalDocuments}`);
    console.log(`   Average chunks per document: ${finalStats.averageChunksPerDocument}`);
    console.log(`   Last ingestion: ${finalStats.lastIngestionDate}`);
    
    if (finalStats.totalEmbeddings === stats.totalEmbeddings) {
      console.log('✅ Database state matches processing results');
    } else {
      console.log('⚠️  Database state mismatch - some embeddings may not have been saved');
    }
    
    console.log('\n🎯 NEXT STEPS:');
    console.log('   1. Test search functionality with local embeddings');
    console.log('   2. Update frontend to use new embedding system');
    console.log('   3. Remove OpenAI dependencies from codebase');
    console.log('   4. Deploy to production');
    
  } catch (error) {
    console.error('\n❌ Re-ingestion failed:', error);
    throw error;
  } finally {
    await localEmbeddingService.cleanup();
    console.log('\n🧹 Cleanup completed');
  }
}

// Run the re-ingestion
if (require.main === module) {
  reingestAllDocuments()
    .then(() => {
      console.log('\n🎉 Re-ingestion script completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Re-ingestion script failed:', error);
      process.exit(1);
    });
}