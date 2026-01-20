#!/usr/bin/env tsx

import { config } from 'dotenv'
import { ultraFastIngestDocument } from '../lib/ultra-fast-ingest'
import * as path from 'path'
import * as fs from 'fs'

// Load environment variables
config({ path: '.env.local' })

/**
 * Test ultra-fast ingestion with a single document
 */
async function main() {
  const documentsDir = path.join(process.cwd(), 'documents', 'CEP Documents')
  
  if (!fs.existsSync(documentsDir)) {
    console.error('❌ Documents directory not found:', documentsDir)
    process.exit(1)
  }

  const files = fs.readdirSync(documentsDir)
    .filter(file => file.toLowerCase().endsWith('.pdf'))
    .sort()

  if (files.length === 0) {
    console.log('📁 No PDF files found in documents directory')
    return
  }

  // Test with the smallest file first
  const testFile = files.find(f => f.includes('syllabus')) || files[0]
  const filePath = path.join(documentsDir, testFile)
  const title = path.basename(testFile, '.pdf')
  
  console.log(`🧪 Testing Ultra-Fast Ingestion with: ${title}`)
  console.log(`📁 File: ${testFile}`)
  
  const startTime = Date.now()
  
  try {
    await ultraFastIngestDocument(
      filePath,
      title,
      {
        source_file: testFile,
        document_type: 'CEP_STUDY_MATERIAL',
        processing_date: new Date().toISOString(),
        test_run: true
      },
      'CEP', // exam level
      {
        chunkSize: 800,         // Smaller chunks for testing
        chunkOverlap: 150,      // Smaller overlap
        useProgressBar: true
      }
    )
    
    const totalTime = Math.round((Date.now() - startTime) / 1000)
    console.log(`\n🎉 Test completed successfully in ${totalTime}s!`)
    console.log(`✅ Ultra-fast ingestion is working correctly`)
    
  } catch (error: any) {
    console.error(`❌ Test failed:`, error.message)
    console.error('Stack trace:', error.stack)
    process.exit(1)
  }
}

main().catch(error => {
  console.error('\n💥 Test failed:', error.message)
  process.exit(1)
})