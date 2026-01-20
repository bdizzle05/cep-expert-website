#!/usr/bin/env tsx

// Load environment variables from .env.local
import { config } from 'dotenv'
import { resolve } from 'path'

// Load .env.local file
config({ path: resolve(process.cwd(), '.env.local') })

// Now import and run the batch ingest function
import { batchIngestDocument } from '../lib/batch-ingest'
import * as path from 'path'
import * as fs from 'fs/promises'

async function main() {
  const args = process.argv.slice(2)

  if (args.length < 2) {
    console.log('Usage: npm run batch-ingest <file-path> <title> [metadata-json] [--level=LEVEL] [--chunk-size=SIZE] [--batch-size=SIZE]')
    console.log('')
    console.log('Examples:')
    console.log('  npm run batch-ingest "./documents/large-book.pdf" "Large Book Title"')
    console.log('  npm run batch-ingest "./documents/book.pdf" "Book Title" --level=CEP')
    console.log('  npm run batch-ingest "./documents/book.pdf" "Book Title" --chunk-size=1000 --batch-size=3')
    console.log('')
    console.log('Options:')
    console.log('  --level=LEVEL        Tag content by exam level (ECA, Level_2, CEP)')
    console.log('  --chunk-size=SIZE    Maximum characters per chunk (default: 1500)')
    console.log('  --batch-size=SIZE    Number of chunks to process at once (default: 5)')
    console.log('')
    console.log('This command processes large documents in memory-efficient batches.')
    process.exit(1)
  }

  const filePath = args[0]
  const title = args[1]
  let metadataJson = args[2]
  let examLevel: string | null = null
  let chunkSize = 1500
  let batchSize = 5

  // Parse command line arguments
  for (const arg of args) {
    if (arg.startsWith('--level=')) {
      examLevel = arg.split('=')[1]
      if (!['ECA', 'Level_2', 'CEP'].includes(examLevel)) {
        console.error('❌ Invalid exam level. Must be one of: ECA, Level_2, CEP')
        process.exit(1)
      }
    } else if (arg.startsWith('--chunk-size=')) {
      chunkSize = parseInt(arg.split('=')[1], 10)
      if (isNaN(chunkSize) || chunkSize < 100 || chunkSize > 5000) {
        console.error('❌ Invalid chunk size. Must be between 100 and 5000 characters')
        process.exit(1)
      }
    } else if (arg.startsWith('--batch-size=')) {
      batchSize = parseInt(arg.split('=')[1], 10)
      if (isNaN(batchSize) || batchSize < 1 || batchSize > 20) {
        console.error('❌ Invalid batch size. Must be between 1 and 20')
        process.exit(1)
      }
    }
  }

  // Remove flags from metadata parsing
  if (metadataJson && metadataJson.startsWith('--')) {
    metadataJson = undefined
  }

  // Check if file exists
  try {
    await fs.access(filePath)
  } catch {
    console.error(`❌ File not found: ${filePath}`)
    process.exit(1)
  }

  // Get file size for info
  const stats = await fs.stat(filePath)
  const fileSizeMB = (stats.size / 1024 / 1024).toFixed(2)
  console.log(`📁 File size: ${fileSizeMB} MB`)

  let metadata = {}
  if (metadataJson && !metadataJson.startsWith('--')) {
    try {
      metadata = JSON.parse(metadataJson)
    } catch (error) {
      console.error('❌ Invalid JSON metadata:', error)
      process.exit(1)
    }
  }

  try {
    console.log('🚀 Starting memory-efficient batch ingestion...')
    console.log(`📊 Configuration:`)
    console.log(`   - Chunk size: ${chunkSize} characters`)
    console.log(`   - Batch size: ${batchSize} chunks at a time`)
    console.log(`   - Exam level: ${examLevel || 'Universal (all levels)'}`)
    console.log('')

    await batchIngestDocument(filePath, title, metadata, examLevel, {
      maxChunkSize: chunkSize,
      batchSize: batchSize,
      maxMemoryMB: 500
    })

    console.log('')
    console.log('🎉 Batch ingestion completed successfully!')
    console.log(`✅ Document "${title}" has been processed and stored in the database.`)
    
    if (examLevel) {
      console.log(`🏷️  Content tagged as ${examLevel} level.`)
    }
    
  } catch (error: any) {
    console.error('')
    console.error('❌ Batch ingestion failed:', error.message)
    console.error('')
    console.error('💡 Troubleshooting tips:')
    console.error('   - Try reducing --chunk-size (e.g., --chunk-size=1000)')
    console.error('   - Try reducing --batch-size (e.g., --batch-size=3)')
    console.error('   - Check your internet connection for API calls')
    console.error('   - Verify your API keys are correct')
    process.exit(1)
  }
}

main()