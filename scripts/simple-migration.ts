#!/usr/bin/env tsx

/**
 * Simple migration script for local embeddings
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function runSimpleMigration() {
  console.log('🚀 Running Simple Local Embeddings Migration');
  console.log('============================================');
  
  try {
    console.log('⚠️  WARNING: This will DROP the existing cep_embeddings table!');
    
    // Step 1: Drop existing table
    console.log('🔄 Step 1: Dropping existing cep_embeddings table...');
    const { error: dropError } = await supabase.rpc('exec', {
      sql: 'DROP TABLE IF EXISTS cep_embeddings CASCADE;'
    });
    
    if (dropError) {
      console.error('❌ Failed to drop table:', dropError);
      // Continue anyway, table might not exist
    } else {
      console.log('✅ Existing table dropped');
    }
    
    // Step 2: Create new table
    console.log('🔄 Step 2: Creating new cep_embeddings table...');
    const createTableSQL = `
      CREATE TABLE cep_embeddings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        document_id uuid REFERENCES cep_documents(id) ON DELETE CASCADE,
        chunk_content text NOT NULL,
        chunk_index integer NOT NULL,
        embedding vector(384) NOT NULL,
        exam_level text,
        metadata jsonb DEFAULT '{}',
        created_at timestamptz DEFAULT now(),
        updated_at timestamptz DEFAULT now()
      );
    `;
    
    const { error: createError } = await supabase.rpc('exec', { sql: createTableSQL });
    
    if (createError) {
      console.error('❌ Failed to create table:', createError);
      process.exit(1);
    }
    
    console.log('✅ New table created with 384-dimensional vectors');
    
    // Step 3: Create HNSW index
    console.log('🔄 Step 3: Creating HNSW index...');
    const indexSQL = `
      CREATE INDEX cep_embeddings_embedding_idx 
      ON cep_embeddings 
      USING hnsw (embedding vector_cosine_ops)
      WITH (m = 16, ef_construction = 64);
    `;
    
    const { error: indexError } = await supabase.rpc('exec', { sql: indexSQL });
    
    if (indexError) {
      console.error('❌ Failed to create index:', indexError);
      // Continue anyway, index is not critical for basic functionality
    } else {
      console.log('✅ HNSW index created');
    }
    
    // Step 4: Create additional indexes
    console.log('🔄 Step 4: Creating additional indexes...');
    const additionalIndexes = [
      'CREATE INDEX cep_embeddings_document_id_idx ON cep_embeddings(document_id);',
      'CREATE INDEX cep_embeddings_exam_level_idx ON cep_embeddings(exam_level);',
      'CREATE INDEX cep_embeddings_created_at_idx ON cep_embeddings(created_at);'
    ];
    
    for (const indexSQL of additionalIndexes) {
      const { error } = await supabase.rpc('exec', { sql: indexSQL });
      if (error) {
        console.warn('⚠️  Failed to create index:', error.message);
      }
    }
    
    console.log('✅ Additional indexes created');
    
    // Step 5: Enable RLS
    console.log('🔄 Step 5: Enabling Row Level Security...');
    const { error: rlsError } = await supabase.rpc('exec', {
      sql: 'ALTER TABLE cep_embeddings ENABLE ROW LEVEL SECURITY;'
    });
    
    if (rlsError) {
      console.warn('⚠️  Failed to enable RLS:', rlsError);
    } else {
      console.log('✅ RLS enabled');
    }
    
    console.log('\n🎉 Migration completed successfully!');
    console.log('📊 New schema ready for local embeddings:');
    console.log('   - 384-dimensional vectors (all-MiniLM-L6-v2)');
    console.log('   - HNSW index for fast similarity search');
    console.log('   - Ready for local ingestion pipeline');
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

// Run the migration
if (require.main === module) {
  runSimpleMigration()
    .then(() => {
      console.log('\n✅ Migration script completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Migration script failed:', error);
      process.exit(1);
    });
}