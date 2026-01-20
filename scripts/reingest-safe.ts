#!/usr/bin/env tsx

/**
 * Safe re-ingestion script that handles large documents carefully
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

const MAX_DOCUMENT_SIZE = 100000; // 100KB limit for now

async function safeReingest() {
  console.log('🚀 Safe Re-ingestion with Local Embeddings');
  console.log('==========================================');
  
  try {
    // Initialize embedding service
    console.log('\n1. Initializing local embedding service...');
    await localEmbeddingService.initialize();
    console.log('✅ Local embedding service ready');
    
    // Get all documents
    console.log('\n2. Fetching documents...');
    const { data: documents, error: fetchError } = await supabase
      .from('cep_documents')
      .select('id, title, content, exam_level')
      .order('created_at', { ascending: true });
    
    if (fetchError || !documents) {
      throw new Error(`Failed to fetch documents: ${fetchError?.message}`);
    }
    
    console.log(`✅ Found ${documents.length} documents`);
    
    // Filter documents by size
    const smallDocs = documents.filter(doc => 
      doc.content && doc.content.length <= MAX_DOCUMENT_SIZE
    );
    const largeDocs = documents.filter(doc => 
      doc.content && doc.content.length > MAX_DOCUMENT_SIZE
    );
    const emptyDocs = documents.filter(doc => !doc.content || doc.content.trim().length === 0);
    
    console.log(`   Small documents (≤${MAX_DOCUMENT_SIZE} chars): ${smallDocs.length}`);
    console.log(`   Large documents (>${MAX_DOCUMENT_SIZE} chars): ${largeDocs.length}`);
    console.log(`   Empty documents: ${emptyDocs.length}`);
    
    // Clear existing embeddings
    console.log('\n3. Clearing existing embeddings...');
    const { error: clearError } = await supabase
      .from('cep_embeddings')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    
    if (clearError) {
      console.warn('⚠️  Failed to clear embeddings:', clearError.message);
    } else {
      console.log('✅ Existing embeddings cleared');
    }
    
    // Process small documents first
    console.log(`\n4. Processing ${smallDocs.length} small documents...`);
    let processed = 0;
    let totalEmbeddings = 0;
    
    for (let i = 0; i < smallDocs.length; i++) {
      const doc = smallDocs[i];
      console.log(`\n📄 ${i + 1}/${smallDocs.length}: ${doc.title}`);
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
      
      // Force garbage collection every 5 documents
      if (i % 5 === 0 && global.gc) {
        global.gc();
      }
    }
    
    console.log(`\n📊 Small Documents Summary:`);
    console.log(`   Processed: ${processed}/${smallDocs.length}`);
    console.log(`   Total embeddings: ${totalEmbeddings}`);
    
    // List large documents that were skipped
    if (largeDocs.length > 0) {
      console.log(`\n⚠️  Skipped ${largeDocs.length} large documents:`);
      largeDocs.forEach((doc, index) => {
        console.log(`   ${index + 1}. ${doc.title} (${doc.content.length} chars)`);
      });
      console.log('\n💡 To process large documents:');
      console.log('   1. Increase Node.js memory: --max-old-space-size=16384');
      console.log('   2. Process them individually');
      console.log('   3. Consider splitting them into smaller parts');
    }
    
    // Final verification
    console.log('\n5. Verifying results...');
    const stats = await localIngestionPipeline.getIngestionStats();
    console.log(`✅ Final database state:`);
    console.log(`   Total embeddings: ${stats.totalEmbeddings}`);
    console.log(`   Total documents: ${stats.totalDocuments}`);
    console.log(`   Average chunks per document: ${stats.averageChunksPerDocument}`);
    
    console.log('\n🎉 Safe re-ingestion completed!');
    
  } catch (error) {
    console.error('❌ Safe re-ingestion failed:', error);
    throw error;
  } finally {
    await localEmbeddingService.cleanup();
  }
}

// Run the safe re-ingestion
if (require.main === module) {
  safeReingest()
    .then(() => {
      console.log('\n✅ Safe re-ingestion completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Safe re-ingestion failed:', error);
      process.exit(1);
    });
}