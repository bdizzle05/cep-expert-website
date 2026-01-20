#!/usr/bin/env tsx

/**
 * Simple test for local embeddings with existing documents
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { localEmbeddingService } from '../lib/local-embedding-service';
import { localIngestionPipeline } from '../lib/local-ingest';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function testWithExistingDocument() {
  console.log('🚀 Testing Local Embeddings with Existing Document');
  console.log('=================================================');
  
  try {
    // Initialize embedding service
    console.log('\n1. Initializing embedding service...');
    await localEmbeddingService.initialize();
    console.log('✅ Embedding service ready');
    
    // Get an existing document
    console.log('\n2. Finding existing document...');
    const { data: documents, error: docsError } = await supabase
      .from('cep_documents')
      .select('id, title, content')
      .limit(1);
    
    if (docsError || !documents || documents.length === 0) {
      console.log('❌ No existing documents found');
      return;
    }
    
    const testDoc = documents[0];
    console.log(`✅ Using document: ${testDoc.title}`);
    console.log(`   Document ID: ${testDoc.id}`);
    console.log(`   Content length: ${testDoc.content?.length || 0} characters`);
    
    if (!testDoc.content) {
      console.log('❌ Document has no content');
      return;
    }
    
    // Test ingestion with existing document
    console.log('\n3. Testing ingestion with existing document...');
    const ingestionResult = await localIngestionPipeline.processDocument(
      testDoc.id,
      testDoc.content,
      {
        examLevel: 'Level 1',
        onProgress: (progress) => {
          console.log(`   Progress: ${progress.processed}/${progress.total} chunks`);
        }
      }
    );
    
    if (ingestionResult.success) {
      console.log('✅ Ingestion successful!');
      console.log(`   Chunks created: ${ingestionResult.chunksCreated}`);
      console.log(`   Embeddings generated: ${ingestionResult.embeddingsGenerated}`);
      console.log(`   Processing time: ${ingestionResult.processingTime}ms`);
      console.log(`   Speed: ${(ingestionResult.embeddingsGenerated / (ingestionResult.processingTime / 1000)).toFixed(1)} embeddings/second`);
      
      // Test search with the new embeddings
      console.log('\n4. Testing search with local embeddings...');
      const searchQuery = 'stock options and equity compensation';
      const queryEmbedding = await localEmbeddingService.generateEmbedding(searchQuery);
      
      const { data: searchResults, error: searchError } = await supabase.rpc('match_embeddings', {
        query_embedding: queryEmbedding.embedding,
        match_count: 3,
        match_threshold: 0.5
      });
      
      if (searchError) {
        console.log('⚠️  Search test failed:', searchError.message);
      } else {
        console.log(`✅ Search test successful! Found ${searchResults?.length || 0} results`);
        searchResults?.forEach((result, index) => {
          console.log(`   ${index + 1}. Similarity: ${result.similarity.toFixed(3)} - ${result.chunk_content.substring(0, 100)}...`);
        });
      }
      
    } else {
      console.log('❌ Ingestion failed:', ingestionResult.error);
    }
    
    // Get final statistics
    console.log('\n5. Final statistics...');
    const stats = await localIngestionPipeline.getIngestionStats();
    console.log(`✅ Total embeddings in database: ${stats.totalEmbeddings}`);
    console.log(`   Total documents: ${stats.totalDocuments}`);
    console.log(`   Average chunks per document: ${stats.averageChunksPerDocument}`);
    
  } catch (error) {
    console.error('❌ Test failed:', error);
  } finally {
    await localEmbeddingService.cleanup();
  }
}

// Run the test
if (require.main === module) {
  testWithExistingDocument()
    .then(() => {
      console.log('\n🎉 Test completed!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Test failed:', error);
      process.exit(1);
    });
}