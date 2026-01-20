#!/usr/bin/env tsx

/**
 * Test search functionality with local embeddings
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { localEmbeddingService } from '../lib/local-embedding-service';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function testSearch() {
  console.log('🔍 Testing Local Embeddings Search');
  console.log('==================================');
  
  try {
    // Initialize embedding service
    await localEmbeddingService.initialize();
    console.log('✅ Local embedding service ready');
    
    // Check current embeddings count (without downloading data)
    const { count, error: countError } = await supabase
      .from('cep_embeddings')
      .select('*', { count: 'exact', head: true }); // 'head: true' means "don't send me the data, just the number"
    
    if (countError) {
      throw new Error(`Failed to get embeddings count: ${countError.message}`);
    }
    
    console.log(`\n📊 Current embeddings: ${count || 0}`);
    
    if (!count || count === 0) {
      console.log('⚠️  No embeddings found. Run safe-reingest-all.ts first.');
      return;
    }
    
    // Get just a few sample embeddings for display (not all of them!)
    const { data: sampleEmbeddings, error: sampleError } = await supabase
      .from('cep_embeddings')
      .select('id, chunk_content, document_id')
      .limit(3);
    
    if (sampleError) {
      throw new Error(`Failed to fetch sample embeddings: ${sampleError.message}`);
    }
    
    if (sampleEmbeddings && sampleEmbeddings.length > 0) {
      console.log('Sample embeddings:');
      sampleEmbeddings.forEach((emb, index) => {
        console.log(`   ${index + 1}. ${emb.chunk_content.substring(0, 80)}...`);
      });
    }
    
    // Test various search queries
    const testQueries = [
      'stock options',
      'equity compensation',
      'accounting',
      'journal entries',
      'employee benefits'
    ];
    
    for (const query of testQueries) {
      console.log(`\n🔍 Searching for: "${query}"`);
      
      // Generate query embedding
      const queryEmbedding = await localEmbeddingService.generateEmbedding(query);
      console.log(`   Query embedding: ${queryEmbedding.dimensions} dimensions`);
      
      // Search with different thresholds
      const thresholds = [0.1, 0.3, 0.5];
      
      for (const threshold of thresholds) {
        const { data: results, error: searchError } = await supabase.rpc('match_embeddings', {
          query_embedding: queryEmbedding.embedding,
          match_count: 5,
          match_threshold: threshold
        });
        
        if (searchError) {
          console.log(`   ❌ Search failed (threshold ${threshold}):`, searchError.message);
        } else {
          console.log(`   📊 Threshold ${threshold}: ${results?.length || 0} results`);
          results?.forEach((result, index) => {
            console.log(`      ${index + 1}. Similarity: ${result.similarity.toFixed(3)} - ${result.chunk_content.substring(0, 60)}...`);
          });
        }
      }
    }
    
    // Test direct similarity calculation
    console.log('\n🧮 Testing direct similarity calculation...');
    if (sampleEmbeddings && sampleEmbeddings.length >= 2) {
      const emb1 = await localEmbeddingService.generateEmbedding(sampleEmbeddings[0].chunk_content);
      const emb2 = await localEmbeddingService.generateEmbedding(sampleEmbeddings[1].chunk_content);
      
      // Calculate cosine similarity manually
      const dotProduct = emb1.embedding.reduce((sum, a, i) => sum + a * emb2.embedding[i], 0);
      const magnitude1 = Math.sqrt(emb1.embedding.reduce((sum, a) => sum + a * a, 0));
      const magnitude2 = Math.sqrt(emb2.embedding.reduce((sum, a) => sum + a * a, 0));
      const cosineSimilarity = dotProduct / (magnitude1 * magnitude2);
      
      console.log(`   Text 1: ${sampleEmbeddings[0].chunk_content.substring(0, 50)}...`);
      console.log(`   Text 2: ${sampleEmbeddings[1].chunk_content.substring(0, 50)}...`);
      console.log(`   Cosine similarity: ${cosineSimilarity.toFixed(4)}`);
    }
    
    console.log('\n🎉 Search testing completed!');
    
  } catch (error) {
    console.error('❌ Search testing failed:', error);
    throw error;
  } finally {
    await localEmbeddingService.cleanup();
  }
}

// Run the search test
if (require.main === module) {
  testSearch()
    .then(() => {
      console.log('\n✅ Search testing completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Search testing failed:', error);
      process.exit(1);
    });
}