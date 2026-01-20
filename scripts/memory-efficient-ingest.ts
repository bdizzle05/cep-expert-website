#!/usr/bin/env tsx

// Load environment variables from .env.local
import { config } from 'dotenv'
import { resolve } from 'path'

// Load .env.local file
config({ path: resolve(process.cwd(), '.env.local') })

// Now import and run the memory-efficient ingest function
import { memoryEfficientIngest } from '../lib/memory-efficient-ingest'
import * as fs from 'fs/promises'

async function main() {
  const args = process.argv.slice(2)

  if (args.length < 2) {
    console.log('Usage: npm run memory-ingest <file-path> <title> [metadata-json] [--level=LEVEL]')
    console.log('Example: npm run memory-ingest "./documents/book.pdf" "Book Title" \'{"source":"NCEO"}\' --level=CEP')
    console.log('Levels: ECA, Level_2, CEP (leave blank for content applicable to all levels)')
    console.log('')
    console.log('This script uses memory-efficient processing for large documents')
    process.exit(1)
  }

  const filePath = args[0]
  const title = args[1]
  let metadataJson = args[2]
  let examLevel: string | null = null

  // Parse arguments to find --level flag
  const levelArg = args.find(arg => arg.startsWith('--level='))
  if (levelArg) {
    examLevel = levelArg.split('=')[1]
    // Validate exam level
    if (!['ECA', 'Level_2', 'CEP'].includes(examLevel)) {
      console.error('Invalid exam level. Must be one of: ECA, Level_2, CEP')
      process.exit(1)
    }
    // Remove level arg from metadata parsing
    const levelArgIndex = args.indexOf(levelArg)
    if (levelArgIndex === 2) {
      metadataJson = args[3] // metadata is after level arg
    }
  }

  // Check if file exists
  try {
    await fs.access(filePath)
  } catch {
    console.error(`File not found: ${filePath}`)
    process.exit(1)
  }

  let metadata = {}
  if (metadataJson && !metadataJson.startsWith('--')) {
    try {
      metadata = JSON.parse(metadataJson)
    } catch (error) {
      console.error('Invalid JSON metadata:', error)
      process.exit(1)
    }
  }

  try {
    console.log('🚀 Starting memory-efficient ingestion...')
    
    await memoryEfficientIngest(filePath, title, metadata, examLevel)
    
    console.log(`\n🎉 Memory-efficient ingestion complete!`)
    console.log(`📋 Document: ${title}`)
    console.log(`🏷️  Level: ${examLevel || 'Universal (all levels)'}`)
    
  } catch (error: any) {
    console.error('❌ Memory-efficient ingestion failed:', error.message)
    console.error('Stack trace:', error.stack)
    process.exit(1)
  }
}

main()