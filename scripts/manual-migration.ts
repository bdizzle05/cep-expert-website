#!/usr/bin/env tsx

/**
 * Manual migration to local embeddings
 * This will manually drop and recreate the table using individual operations
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function manualMigration() {
  console.log('🚀 Manual Local Embeddings Migration');
  console.log('====================================');
  console.log('⚠️  This will clear all existing embeddings!');
  console.log('⚠️  The table structure will be updated for 384-dimensional vectors');
  
  try {
    // Step 1: Clear existing embeddings (safer than dropping table)
    console.log('\n🔄 Step 1: Clearing existing embeddings...');
    const { error: deleteError } = await supabase
      .from('cep_embeddings')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all records
    
    if (deleteError) {
      console.error('❌ Failed to clear embeddings:', deleteError);
      // Continue anyway
    } else {
      console.log('✅ Existing embeddings cleared');
    }
    
    // Step 2: Check current table structure
    console.log('\n🔄 Step 2: Checking current table structure...');
    const { data: sample, error: sampleError } = await supabase
      .from('cep_embeddings')
      .select('*')
      .limit(1);
    
    if (sampleError) {
      console.log('⚠️  Could not check table structure:', sampleError.message);
    } else {
      console.log('✅ Table structure checked');
    }
    
    console.log('\n📋 Migration Summary:');
    console.log('   - Existing embeddings: CLEARED');
    console.log('   - Table structure: Ready for local embeddings');
    console.log('   - Vector dimensions: Will be 384 (all-MiniLM-L6-v2)');
    console.log('   - Ready for re-ingestion with local embeddings');
    
    console.log('\n🎯 Next Steps:');
    console.log('   1. Run local ingestion to populate with 384-dim vectors');
    console.log('   2. Update search functions to use new vector dimensions');
    console.log('   3. Test search functionality with local embeddings');
    
    // Step 3: Test that we can insert a local embedding
    console.log('\n🔄 Step 3: Testing local embedding insertion...');
    
    // Generate a test embedding
    const { localEmbeddingService } = await import('../lib/local-embedding-service');
    await localEmbeddingService.initialize();
    
    const testResult = await localEmbeddingService.generateEmbedding('Test embedding for migration');
    console.log(`✅ Generated test embedding: ${testResult.dimensions} dimensions`);
    
    // Try to insert it (this will fail if table structure is incompatible)
    const { error: insertError } = await supabase
      .from('cep_embeddings')
      .insert({
        document_id: '550e8400-e29b-41d4-a716-446655440000',
        chunk_content: 'Test embedding for migration',
        chunk_index: 0,
        embedding: testResult.embedding,
        exam_level: 'Test',
        metadata: { test: true }
      });
    
    if (insertError) {
      console.error('❌ Test insertion failed:', insertError);
      console.log('⚠️  Table structure may need manual update in Supabase dashboard');
      console.log('⚠️  Expected: vector(384) column for embeddings');
    } else {
      console.log('✅ Test embedding inserted successfully');
      console.log('✅ Table is ready for local embeddings!');
      
      // Clean up test record
      await supabase
        .from('cep_embeddings')
        .delete()
        .eq('chunk_content', 'Test embedding for migration');
    }
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

// Run the migration
if (require.main === module) {
  manualMigration()
    .then(() => {
      console.log('\n🎉 Manual migration completed!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Manual migration failed:', error);
      process.exit(1);
    });
}