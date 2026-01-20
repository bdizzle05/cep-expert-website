#!/usr/bin/env tsx

import { config } from 'dotenv'
import { ultraFastIngestDocument } from '../lib/ultra-fast-ingest'
import * as path from 'path'
import * as fs from 'fs'

// Load environment variables
config({ path: '.env.local' })

/**
 * Ultra-fast document ingestion script
 * Uses bulk API calls and database inserts for maximum speed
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

  console.log(`🚀 Ultra-Fast Bulk Ingestion Starting`)
  console.log(`📚 Found ${files.length} PDF files to process`)
  console.log(`⚡ Using optimized bulk processing (50 chunks per API call)`)
  console.log(`🔥 Expected speedup: ~40x faster than individual processing\n`)

  const startTime = Date.now()
  let totalDocuments = 0
  let failedDocuments = 0

  for (const [index, filename] of files.entries()) {
    const filePath = path.join(documentsDir, filename)
    const title = path.basename(filename, '.pdf')
    
    console.log(`\n📄 [${index + 1}/${files.length}] Processing: ${title}`)
    
    try {
      await ultraFastIngestDocument(
        filePath,
        title,
        {
          source_file: filename,
          document_type: 'CEP_STUDY_MATERIAL',
          processing_date: new Date().toISOString()
        },
        'CEP', // exam level
        {
          chunkSize: 1000,
          chunkOverlap: 200,
          useProgressBar: true
        }
      )
      
      totalDocuments++
      console.log(`✅ Successfully processed: ${title}`)
      
    } catch (error: any) {
      console.error(`❌ Failed to process ${title}:`, error.message)
      failedDocuments++
    }
    
    // Small delay between documents to prevent overwhelming the system
    if (index < files.length - 1) {
      console.log('   ⏳ Cooling down...')
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  }

  const totalTime = Math.round((Date.now() - startTime) / 1000)
  const avgTimePerDoc = totalTime > 0 ? Math.round(totalTime / totalDocuments) : 0

  console.log(`\n🎉 Ultra-Fast Bulk Ingestion Complete!`)
  console.log(`📊 Final Statistics:`)
  console.log(`   - Documents processed: ${totalDocuments}/${files.length}`)
  console.log(`   - Failed documents: ${failedDocuments}`)
  console.log(`   - Success rate: ${Math.round((totalDocuments / files.length) * 100)}%`)
  console.log(`   - Total time: ${Math.floor(totalTime / 60)}m ${totalTime % 60}s`)
  console.log(`   - Average per document: ${avgTimePerDoc}s`)
  console.log(`   - Performance: Ultra-Fast Bulk Processing`)
  
  if (failedDocuments > 0) {
    console.log(`\n⚠️  ${failedDocuments} documents failed processing`)
    console.log(`💡 Consider re-running failed documents individually`)
  }
}

// Handle errors gracefully
main().catch(error => {
  console.error('\n💥 Ultra-fast ingestion failed:', error.message)
  console.error('Stack trace:', error.stack)
  process.exit(1)
})