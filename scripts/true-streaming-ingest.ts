#!/usr/bin/env tsx

// Load environment variables from .env.local
import { config } from 'dotenv'
import { resolve } from 'path'

// Load .env.local file
config({ path: resolve(process.cwd(), '.env.local') })

// Now import and run the streaming ingest function
import { trueStreamingIngest } from '../lib/true-streaming-ingest'
import * as fs from 'fs/promises'

async function main() {
  const args = process.argv.slice(2)

  if (args.length < 2) {
    console.log('Usage: npm run true-streaming <file-path> <title> [--level=LEVEL] [--chunk-size=SIZE] [--batch-size=SIZE]')
    console.log('')
    console.log('Examples:')
    console.log('  npm run true-streaming "./documents/large-book.pdf" "Large Book Title"')
    console.log('  npm run true-streaming "./documents/book.pdf" "Book Title" --level=CEP')
    console.log('  npm run true-streaming "./documents/book.pdf" "Book Title" --chunk-size=800 --batch-size=2')
    console.log('')
    console.log('Options:')
    console.log('  --level=LEVEL        Tag content by exam level (ECA, Level_2, CEP)')
    console.log('  --chunk-size=SIZE    Maximum characters per chunk (default: 800)')
    console.log('  --batch-size=SIZE    Number of chunks to process at once (default: 2)')
    console.log('')
    console.log('This command uses true streaming to process large documents without memory issues.')
    process.exit(1)
  }

  const filePath = args[0]
  const title = args[1]
  let examLevel: string | null = null
  let chunkSize = 1200
  let batchSize = 8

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
      if (isNaN(batchSize) || batchSize < 1 || batchSize > 15) {
        console.error('❌ Invalid batch size. Must be between 1 and 15')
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
  console.log(`📁 File size: ${fileSizeMB} MB`)

  try {
    console.log('🚀 Starting true streaming ingestion...')
    console.log(`📊 Configuration:`)
    console.log(`   - Chunk size: ${chunkSize} characters (default: 1200)`)
    console.log(`   - Batch size: ${batchSize} chunks at a time (default: 8)`)
    console.log(`   - Exam level: ${examLevel || 'Universal (all levels)'}`)
    console.log('')

    await trueStreamingIngest(filePath, title, {}, examLevel, {
      maxChunkSize: chunkSize,
      batchSize: batchSize,
      maxMemoryMB: 400
    })

    console.log('')
    console.log('🎉 True streaming ingestion completed successfully!')
    console.log(`✅ Document "${title}" has been processed and stored in the database.`)
    
    if (examLevel) {
      console.log(`🏷️  Content tagged as ${examLevel} level.`)
    }
    
  } catch (error: any) {
    console.error('')
    console.error('❌ True streaming ingestion failed:', error.message)
    console.error('')
    console.error('💡 Troubleshooting tips:')
    console.error('   - Try reducing --chunk-size (e.g., --chunk-size=600)')
    console.error('   - Try reducing --batch-size (e.g., --batch-size=1)')
    console.error('   - Check your internet connection for API calls')
    console.error('   - Verify your API keys are correct')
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

main()