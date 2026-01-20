#!/usr/bin/env tsx

/**
 * Script to run the local embeddings migration
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function runMigration() {
  console.log('🚀 Running Local Embeddings Migration');
  console.log('====================================');
  
  try {
    // Read the migration file
    const migrationSQL = readFileSync('supabase/migrations/004_local_embeddings_migration.sql', 'utf8');
    
    console.log('📄 Migration SQL loaded');
    console.log('⚠️  WARNING: This will DROP the existing cep_embeddings table!');
    console.log('⚠️  All existing embeddings will be lost!');
    
    // Execute the migration
    console.log('🔄 Executing migration...');
    const { error } = await supabase.rpc('exec', { sql: migrationSQL });
    
    if (error) {
      console.error('❌ Migration failed:', error);
      process.exit(1);
    }
    
    console.log('✅ Migration completed successfully!');
    console.log('📊 New schema:');
    console.log('   - Table: cep_embeddings (384 dimensions)');
    console.log('   - Index: HNSW for fast similarity search');
    console.log('   - Policies: RLS enabled');
    
    // Verify the new table structure
    const { data: tableInfo, error: tableError } = await supabase
      .from('information_schema.columns')
      .select('column_name, data_type')
      .eq('table_name', 'cep_embeddings')
      .eq('table_schema', 'public');
    
    if (tableError) {
      console.warn('⚠️  Could not verify table structure:', tableError);
    } else {
      console.log('🔍 Table structure verified:');
      tableInfo?.forEach(col => {
        console.log(`   - ${col.column_name}: ${col.data_type}`);
      });
    }
    
  } catch (error) {
    console.error('❌ Migration script failed:', error);
    process.exit(1);
  }
}

// Run the migration
if (require.main === module) {
  runMigration()
    .then(() => {
      console.log('\n🎉 Migration script completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Migration script failed:', error);
      process.exit(1);
    });
}