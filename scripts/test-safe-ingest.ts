#!/usr/bin/env tsx

import { safeIngestLocally } from '../lib/safe-local-ingest'
import path from 'path'

async function testSafeIngestion() {
  console.log('🧪 Testing Safe Local Ingestion (No Stack Overflow)')
  
  // Test with the XYZ Corporation Equity Incentive Plan (larger file)
  const documentsDir = path.join(process.cwd(), 'documents', 'CEP Documents')
  const testFile = path.join(documentsDir, 'XYZ Corporation- Equity Incentive Plan.pdf')
  
  try {
    console.log(`📄 Testing with: ${testFile}`)
    
    const result = await safeIngestLocally(
      testFile,
      'XYZ Corporation Equity Incentive Plan - Safe Test',
      'CEP'
    )
    
    console.log('\n🎉 Test completed successfully!')
    console.log('Result:', result)
    
  } catch (error) {
    console.error('❌ Test failed:', error)
    process.exit(1)
  }
}

// Run the test
testSafeIngestion().catch(console.error)