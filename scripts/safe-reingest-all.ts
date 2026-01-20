#!/usr/bin/env tsx

import { safeIngestMultipleDocuments } from '../lib/safe-local-ingest'
import { createClient } from '@supabase/supabase-js'
import path from 'path'
import fs from 'fs'
import { config } from 'dotenv'

// Load environment variables
config({ path: '.env.local' })

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

async function safeReingestAll() {
  console.log('🚀 Starting SAFE Complete Re-ingestion')
  console.log('   This uses the Stack Overflow-proof iterative chunker')
  
  try {
    // 1. Clear existing embeddings
    console.log('\n🧹 Clearing existing embeddings...')
    const { error: clearError } = await supabase
      .from('cep_embeddings')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000') // Delete all
    
    if (clearError) {
      throw new Error(`Failed to clear embeddings: ${clearError.message}`)
    }
    console.log('✅ Existing embeddings cleared')

    // 2. Clear existing documents
    console.log('\n🧹 Clearing existing documents...')
    const { error: clearDocsError } = await supabase
      .from('cep_documents')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000') // Delete all
    
    if (clearDocsError) {
      throw new Error(`Failed to clear documents: ${clearDocsError.message}`)
    }
    console.log('✅ Existing documents cleared')

    // 3. Find all PDF files
    const documentsDir = path.join(process.cwd(), 'documents', 'CEP Documents')
    
    if (!fs.existsSync(documentsDir)) {
      throw new Error(`Documents directory not found: ${documentsDir}`)
    }
    
    const files = fs.readdirSync(documentsDir)
      .filter(file => file.toLowerCase().endsWith('.pdf'))
      .map(file => ({
        filePath: path.join(documentsDir, file),
        title: file.replace('.pdf', ''),
        examLevel: 'CEP'
      }))
    
    console.log(`\n📄 Found ${files.length} PDF files to process:`)
    files.forEach((file, index) => {
      console.log(`   ${index + 1}. ${file.title}`)
    })

    // 4. Process all documents with safe ingestion
    const startTime = Date.now()
    const result = await safeIngestMultipleDocuments(files)
    const totalTime = Math.round((Date.now() - startTime) / 1000)

    // 5. Report final results
    console.log(`\n🎉 SAFE RE-INGESTION COMPLETE!`)
    console.log(`⏱️  Total time: ${totalTime}s`)
    console.log(`📊 Final Results:`)
    console.log(`   - Documents processed: ${result.successCount}/${result.totalDocuments}`)
    console.log(`   - Total chunks created: ${result.totalChunks}`)
    console.log(`   - Success rate: ${Math.round((result.successCount / result.totalDocuments) * 100)}%`)
    console.log(`   - Average chunks per document: ${Math.round(result.totalChunks / result.successCount)}`)
    console.log(`   - Processing rate: ${Math.round(result.totalChunks / totalTime)} chunks/second`)

    // 6. Show any failures
    const failures = result.results.filter(r => !r.success)
    if (failures.length > 0) {
      console.log(`\n⚠️  Failed documents:`)
      failures.forEach((failure: any) => {
        console.log(`   - ${failure.title}: ${failure.error}`)
      })
    }

    console.log(`\n✅ Safe ingestion completed successfully!`)
    console.log(`🔍 You can now test search functionality`)

  } catch (error) {
    console.error('❌ Safe re-ingestion failed:', error)
    process.exit(1)
  }
}

// Run with proper error handling
safeReingestAll().catch((error) => {
  console.error('💥 Unexpected error:', error)
  process.exit(1)
})