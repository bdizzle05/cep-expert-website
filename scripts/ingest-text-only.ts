#!/usr/bin/env tsx

import { ingestDocumentTextOnly } from '../lib/ingest-text-only'
import * as path from 'path'
import * as fs from 'fs/promises'

async function main() {
  const args = process.argv.slice(2)

  if (args.length < 2) {
    console.log('Usage: npm run ingest-text <file-path> <title> [metadata-json] [--level=LEVEL]')
    console.log('Example: npm run ingest-text ./documents/cep-guide.pdf "CEP Study Guide" \'{"source":"NCEO"}\' --level=CEP')
    console.log('Levels: ECA, Level_2, CEP (leave blank for content applicable to all levels)')
    console.log('')
    console.log('⚠️  This is text-only mode - embeddings will be NULL until OpenAI API key is added')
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
    await ingestDocumentTextOnly(filePath, title, metadata, examLevel)
    console.log(`🎉 Ingestion complete! ${examLevel ? `Tagged as ${examLevel} level content.` : 'No level tag applied (applicable to all levels).'}`)
    console.log('⚠️  Remember to generate embeddings later when OpenAI API key is available')
  } catch (error: any) {
    console.error('❌ Ingestion failed:', error.message)
    process.exit(1)
  }
}

main()