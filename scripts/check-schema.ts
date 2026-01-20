#!/usr/bin/env tsx

/**
 * Check current database schema
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function checkSchema() {
  console.log('🔍 Checking Current Database Schema');
  console.log('==================================');
  
  try {
    // Check if cep_embeddings table exists
    console.log('📋 Checking cep_embeddings table...');
    const { data: embeddings, error: embeddingsError } = await supabase
      .from('cep_embeddings')
      .select('*')
      .limit(1);
    
    if (embeddingsError) {
      console.log('❌ cep_embeddings table does not exist or is not accessible');
      console.log('   Error:', embeddingsError.message);
    } else {
      console.log('✅ cep_embeddings table exists');
      console.log(`   Sample record count: ${embeddings?.length || 0}`);
    }
    
    // Check cep_documents table
    console.log('\n📋 Checking cep_documents table...');
    const { data: documents, error: documentsError } = await supabase
      .from('cep_documents')
      .select('id, title')
      .limit(5);
    
    if (documentsError) {
      console.log('❌ cep_documents table does not exist or is not accessible');
      console.log('   Error:', documentsError.message);
    } else {
      console.log('✅ cep_documents table exists');
      console.log(`   Document count: ${documents?.length || 0}`);
      if (documents && documents.length > 0) {
        console.log('   Sample documents:');
        documents.forEach(doc => {
          console.log(`   - ${doc.id}: ${doc.title || 'No title'}`);
        });
      }
    }
    
    // Try to get table structure information
    console.log('\n📋 Checking table structures...');
    
    // This might not work due to RLS, but let's try
    const { data: tableInfo, error: tableError } = await supabase
      .from('information_schema.tables')
      .select('table_name, table_type')
      .eq('table_schema', 'public')
      .in('table_name', ['cep_embeddings', 'cep_documents']);
    
    if (tableError) {
      console.log('⚠️  Could not access table structure info:', tableError.message);
    } else {
      console.log('📊 Table information:');
      tableInfo?.forEach(table => {
        console.log(`   - ${table.table_name}: ${table.table_type}`);
      });
    }
    
  } catch (error) {
    console.error('❌ Schema check failed:', error);
  }
}

// Run the check
if (require.main === module) {
  checkSchema()
    .then(() => {
      console.log('\n✅ Schema check completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Schema check failed:', error);
      process.exit(1);
    });
}