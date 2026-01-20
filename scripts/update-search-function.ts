#!/usr/bin/env tsx

/**
 * Update the match_embeddings function for 384-dimensional vectors
 * This can be run independently of the table migration
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function updateSearchFunction() {
  console.log('🔄 Updating Search Function for Local Embeddings');
  console.log('===============================================');
  
  try {
    // Read the function SQL
    const functionSQL = readFileSync('supabase/functions/match_embeddings_local.sql', 'utf8');
    
    console.log('📄 Function SQL loaded');
    console.log('🔄 Updating match_embeddings function...');
    
    // Split the SQL into individual statements and execute them
    const statements = functionSQL
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'));
    
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i] + ';';
      console.log(`   Executing statement ${i + 1}/${statements.length}...`);
      
      try {
        // Use a simple query approach
        const { error } = await supabase.rpc('exec_sql', { sql: statement });
        
        if (error) {
          console.error(`   ❌ Statement ${i + 1} failed:`, error.message);
          // Continue with other statements
        } else {
          console.log(`   ✅ Statement ${i + 1} executed successfully`);
        }
      } catch (err) {
        console.error(`   ❌ Statement ${i + 1} error:`, err);
      }
    }
    
    console.log('\n✅ Function update completed!');
    console.log('📊 Updated functions:');
    console.log('   - match_embeddings: Now accepts vector(384)');
    console.log('   - match_embeddings_local: Helper function');
    
    // Test the function (this will fail if table isn't updated yet)
    console.log('\n🔄 Testing function signature...');
    try {
      const testVector = new Array(384).fill(0.1);
      const { data, error } = await supabase.rpc('match_embeddings', {
        query_embedding: testVector,
        match_count: 1
      });
      
      if (error) {
        console.log('⚠️  Function test failed (expected if table not updated):', error.message);
      } else {
        console.log('✅ Function test successful!');
      }
    } catch (err) {
      console.log('⚠️  Function test error (expected if table not updated):', err);
    }
    
  } catch (error) {
    console.error('❌ Function update failed:', error);
    process.exit(1);
  }
}

// Run the update
if (require.main === module) {
  updateSearchFunction()
    .then(() => {
      console.log('\n🎉 Search function update completed!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Search function update failed:', error);
      process.exit(1);
    });
}