#!/usr/bin/env tsx

// Load environment variables from .env.local
import { config } from 'dotenv'
import { resolve } from 'path'

// Load .env.local file
config({ path: resolve(process.cwd(), '.env.local') })

// Now import and run the ingest function
import { ingestDocument } from '../lib/ingest'
import * as path from 'path'
import * as fs from 'fs/promises'

async function main() {
  const args = process.argv.slice(2)

  if (args.length < 2) {
    console.log('Usage: npm run ingest-env <file-path> <title> [metadata-json] [--level=LEVEL]')
    console.log('Example: npm run ingest-env "./documents/book.pdf" "Book Title" \'{"source":"NCEO"}\' --level=CEP')
    console.log('Levels: ECA, Level_2, CEP (leave blank for content applicable to all levels)')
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
    console.log('🚀 Starting ingestion with environment variables loaded...')
    await ingestDocument(filePath, title, metadata, examLevel)
    console.log(`🎉 Ingestion complete! ${examLevel ? `Tagged as ${examLevel} level content.` : 'No level tag applied (applicable to all levels).'}`)
  } catch (error: any) {
    console.error('❌ Ingestion failed:', error.message)
    process.exit(1)
  }
}

main()