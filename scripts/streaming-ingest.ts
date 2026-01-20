#!/usr/bin/env tsx

// Load environment variables from .env.local
import { config } from 'dotenv'
import { resolve } from 'path'

// Load .env.local file
config({ path: resolve(process.cwd(), '.env.local') })

// Now import and run the streaming ingest function
import { streamingIngestDocument } from '../lib/streaming-ingest'
import * as fs from 'fs/promises'

async function main() {
  const args = process.argv.slice(2)

  if (args.length < 2) {
    console.log('Usage: npm run streaming-ingest <file-path> <title> [--level=LEVEL] [--chunk-size=SIZE] [--batch-size=SIZE]')
    console.log('')
    console.log('Examples:')
    console.log('  npm run streaming-ingest "./documents/CEP Documents/GPS 2024 Combined 4-in-1 Volume.pdf" "GPS 2024 Combined Volume"')
    console.log('  npm run streaming-ingest "./documents/CEP Documents/Stock Options Book 24th Edition.pdf" "Stock Options Book" --level=CEP')
    console.log('  npm run streaming-ingest "./documents/CEP Documents/large-book.pdf" "Large Book" --chunk-size=1000 --batch-size=2')
    console.log('')
    console.log('Options:')
    console.log('  --level=LEVEL        Tag content by exam level (ECA, Level_2, CEP)')
    console.log('  --chunk-size=SIZE    Maximum characters per chunk (default: 1200)')
    console.log('  --batch-size=SIZE    Number of chunks to process at once (default: 3)')
    console.log('  --max-content=SIZE   Maximum content length per section (default: 200000)')
    console.log('')
    console.log('This command uses streaming processing to handle very large documents efficiently.')
    process.exit(1)
  }

  const filePath = args[0]
  const title = args[1]
  let examLevel: string | null = null
  let chunkSize = 1200
  let batchSize = 3
  let maxContentLength = 200000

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
      if (isNaN(chunkSize) || chunkSize < 100 || chunkSize > 3000) {
        console.error('❌ Invalid chunk size. Must be between 100 and 3000 characters')
        process.exit(1)
      }
    } else if (arg.startsWith('--batch-size=')) {
      batchSize = parseInt(arg.split('=')[1], 10)
      if (isNaN(batchSize) || batchSize < 1 || batchSize > 10) {
        console.error('❌ Invalid batch size. Must be between 1 and 10')
        process.exit(1)
      }
    } else if (arg.startsWith('--max-content=')) {
      maxContentLength = parseInt(arg.split('=')[1], 10)
      if (isNaN(maxContentLength) || maxContentLength < 50000 || maxContentLength > 1000000) {
        console.error('❌ Invalid max content length. Must be between 50000 and 1000000 characters')
        process.exit(1)
      }
    }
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
  console.log(`📁 File: ${filePath}`)
  console.log(`📊 File size: ${fileSizeMB} MB`)

  try {
    console.log('')
    console.log('🚀 Starting streaming ingestion...')
    console.log(`📊 Configuration:`)
    console.log(`   - Chunk size: ${chunkSize} characters`)
    console.log(`   - Batch size: ${batchSize} chunks at a time`)
    console.log(`   - Max content per section: ${maxContentLength} characters`)
    console.log(`   - Exam level: ${examLevel || 'Universal (all levels)'}`)
    console.log('')

    // Progress tracking
    let lastProgress = 0
    const progressCallback = (progress: { processed: number; total: number; percentage: number }) => {
      if (progress.percentage >= lastProgress + 10 || progress.percentage === 100) {
        console.log(`📈 Progress: ${progress.percentage}% (${progress.processed}/${progress.total} sections)`)
        lastProgress = progress.percentage
      }
    }

    await streamingIngestDocument(filePath, title, {}, examLevel, {
      maxChunkSize: chunkSize,
      batchSize: batchSize,
      maxContentLength: maxContentLength,
      progressCallback
    })

    console.log('')
    console.log('🎉 Streaming ingestion completed successfully!')
    console.log(`✅ Document "${title}" has been processed and stored in the database.`)
    
    if (examLevel) {
      console.log(`🏷️  Content tagged as ${examLevel} level.`)
    }

    console.log('')
    console.log('💡 Next steps:')
    console.log('   - Test the chat interface to verify the content is searchable')
    console.log('   - Try asking questions about the ingested content')
    console.log('   - Check the database to see the document and embedding records')
    
  } catch (error: any) {
    console.error('')
    console.error('❌ Streaming ingestion failed:', error.message)
    console.error('')
    console.error('💡 Troubleshooting tips:')
    console.error('   - Try reducing --chunk-size (e.g., --chunk-size=800)')
    console.error('   - Try reducing --batch-size (e.g., --batch-size=2)')
    console.error('   - Try reducing --max-content (e.g., --max-content=100000)')
    console.error('   - Check your internet connection for API calls')
    console.error('   - Verify your API keys are correct')
    console.error('   - Check available memory with: node --max-old-space-size=8192')
    process.exit(1)
  }
}

main()