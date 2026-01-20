#!/usr/bin/env tsx

/**
 * Minimal re-ingestion - process only the smallest documents first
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

async function minimalReingest() {
  console.log('🚀 Minimal Re-ingestion Test');
  console.log('============================');
  
  try {
    // Initialize embedding service
    await localEmbeddingService.initialize();
    console.log('✅ Local embedding service ready');
    
    // Get only the smallest documents (under 1000 characters)
    const { data: documents, error: fetchError } = await supabase
      .from('cep_documents')
      .select('id, title, content, exam_level')
      .order('created_at', { ascending: true });
    
    if (fetchError || !documents) {
      throw new Error(`Failed to fetch documents: ${fetchError?.message}`);
    }
    
    // Filter to only very small documents
    const tinyDocs = documents.filter(doc => 
      doc.content && doc.content.length > 0 && doc.content.length <= 1000
    );
    
    console.log(`Found ${tinyDocs.length} tiny documents (≤1000 chars)`);
    
    if (tinyDocs.length === 0) {
      console.log('No tiny documents found. Trying with slightly larger limit...');
      const smallDocs = documents.filter(doc => 
        doc.content && doc.content.length > 0 && doc.content.length <= 5000
      );
      console.log(`Found ${smallDocs.length} small documents (≤5000 chars)`);
      
      if (smallDocs.length === 0) {
        console.log('No small documents found either. Listing all document sizes:');
        documents.forEach(doc => {
          console.log(`  ${doc.title}: ${doc.content?.length || 0} chars`);
        });
        return;
      }
      
      // Use small docs instead
      tinyDocs.push(...smallDocs.slice(0, 5)); // Just first 5
    }
    
    // Clear existing embeddings
    console.log('\nClearing existing embeddings...');
    await supabase.from('cep_embeddings').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    console.log('✅ Embeddings cleared');
    
    // Process each tiny document
    let processed = 0;
    let totalEmbeddings = 0;
    
    for (let i = 0; i < tinyDocs.length; i++) {
      const doc = tinyDocs[i];
      console.log(`\n📄 ${i + 1}/${tinyDocs.length}: ${doc.title}`);
      console.log(`   Size: ${doc.content.length} characters`);
      
      try {
        const result = await localIngestionPipeline.processDocument(
          doc.id,
          doc.content,
          { examLevel: doc.exam_level }
        );
        
        if (result.success) {
          processed++;
          totalEmbeddings += result.embeddingsGenerated;
          console.log(`   ✅ Success: ${result.chunksCreated} chunks, ${result.embeddingsGenerated} embeddings`);
        } else {
          console.log(`   ❌ Failed: ${result.error}`);
        }
        
      } catch (error) {
        console.log(`   ❌ Error: ${error}`);
      }
      
      // Force GC after each document
      if (global.gc) {
        global.gc();
      }
    }
    
    console.log(`\n📊 Results:`);
    console.log(`   Processed: ${processed}/${tinyDocs.length}`);
    console.log(`   Total embeddings: ${totalEmbeddings}`);
    
    // Test search
    if (totalEmbeddings > 0) {
      console.log('\n🔍 Testing search...');
      const searchQuery = 'stock options';
      const queryEmbedding = await localEmbeddingService.generateEmbedding(searchQuery);
      
      const { data: searchResults, error: searchError } = await supabase.rpc('match_embeddings', {
        query_embedding: queryEmbedding.embedding,
        match_count: 3,
        match_threshold: 0.3
      });
      
      if (searchError) {
        console.log('⚠️  Search failed:', searchError.message);
      } else {
        console.log(`✅ Search successful! Found ${searchResults?.length || 0} results`);
        searchResults?.forEach((result, index) => {
          console.log(`   ${index + 1}. Similarity: ${result.similarity.toFixed(3)}`);
          console.log(`      Content: ${result.chunk_content.substring(0, 100)}...`);
        });
      }
    }
    
    console.log('\n🎉 Minimal re-ingestion completed!');
    
  } catch (error) {
    console.error('❌ Minimal re-ingestion failed:', error);
    throw error;
  } finally {
    await localEmbeddingService.cleanup();
  }
}

// Run the minimal re-ingestion
if (require.main === module) {
  minimalReingest()
    .then(() => {
      console.log('\n✅ Minimal re-ingestion completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Minimal re-ingestion failed:', error);
      process.exit(1);
    });
}