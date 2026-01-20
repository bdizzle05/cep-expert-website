#!/usr/bin/env tsx

import * as dotenv from 'dotenv'
import * as path from 'path'
import * as fs from 'fs'
import { streamingPDFIngest } from '../lib/streaming-pdf-ingest'

// Load environment variables
dotenv.config({ path: '.env.local' })

async function main() {
  const args = process.argv.slice(2)
  
  if (args.length < 1) {
    console.log('Usage: npm run streaming-pdf-ingest <pdf-file> [title] [exam-level]')
    console.log('Example: npm run streaming-pdf-ingest "documents/CEP Documents/Stock Options Book 24th Edition.pdf" "Stock Options Book" "CEP"')
    process.exit(1)
  }

  const filePath = args[0]
  const title = args[1] || path.basename(filePath, path.extname(filePath))
  const examLevel = args[2] || null

  // Validate file exists
  if (!fs.existsSync(filePath)) {
    console.error(`❌ File not found: ${filePath}`)
    process.exit(1)
  }

  // Validate it's a PDF
  if (!filePath.toLowerCase().endsWith('.pdf')) {
    console.error(`❌ File must be a PDF: ${filePath}`)
    process.exit(1)
  }

  console.log('🚀 Starting Streaming PDF Ingestion')
  console.log(`📁 File: ${filePath}`)
  console.log(`📝 Title: ${title}`)
  console.log(`🏷️  Exam Level: ${examLevel || 'None'}`)
  console.log('─'.repeat(50))

  const startTime = Date.now()

  try {
    await streamingPDFIngest(
      filePath,
      title,
      {
        source_file: filePath,
        document_type: 'pdf',
        ingested_by: 'streaming-script'
      },
      examLevel,
      {
        maxChunkSize: 1000,  // Smaller chunks for better context
        batchSize: 3,        // Conservative concurrency to avoid rate limits
        maxMemoryMB: 300     // Memory limit
      }
    )

    const duration = Math.round((Date.now() - startTime) / 1000)
    console.log(`\n🎉 Ingestion completed successfully in ${duration} seconds!`)

  } catch (error: any) {
    console.error(`\n❌ Ingestion failed:`, error.message)
    if (error.stack) {
      console.error('Stack trace:', error.stack)
    }
    process.exit(1)
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n⏹️  Ingestion interrupted by user')
  process.exit(0)
})

process.on('SIGTERM', () => {
  console.log('\n⏹️  Ingestion terminated')
  process.exit(0)
})

main().catch(console.error)