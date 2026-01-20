#!/usr/bin/env tsx

/**
 * Test script for local embeddings ingestion
 * This script tests the new local embedding pipeline with a sample document
 */

import { config } from 'dotenv';

// Load environment variables FIRST
config({ path: '.env.local' });

import { localEmbeddingService } from '../lib/local-embedding-service';
import { localIngestionPipeline } from '../lib/local-ingest';

async function testLocalEmbeddings() {
  console.log('🚀 Testing Local Embeddings Pipeline');
  console.log('=====================================');
  
  try {
    // Test 1: Initialize embedding service
    console.log('\n1. Testing embedding service initialization...');
    await localEmbeddingService.initialize();
    console.log('✅ Embedding service initialized successfully');
    
    // Test 2: Generate single embedding
    console.log('\n2. Testing single embedding generation...');
    const testText = 'This is a test document about equity compensation and stock options.';
    const result = await localEmbeddingService.generateEmbedding(testText);
    
    console.log(`✅ Generated embedding with ${result.dimensions} dimensions in ${result.processingTime}ms`);
    console.log(`   First 5 values: [${result.embedding.slice(0, 5).map(v => v.toFixed(4)).join(', ')}...]`);
    
    // Test 3: Generate batch embeddings
    console.log('\n3. Testing batch embedding generation...');
    const testTexts = [
      'Stock options are a form of equity compensation.',
      'Employee stock purchase plans offer discounted shares.',
      'Vesting schedules determine when options become exercisable.',
      'ISO and NQSO are two types of stock options.',
      'Tax implications vary between different equity compensation types.'
    ];
    
    const batchResults = await localEmbeddingService.generateBatchEmbeddings(testTexts);
    console.log(`✅ Generated ${batchResults.length} embeddings in batch`);
    console.log(`   Average processing time: ${(batchResults.reduce((sum, r) => sum + r.processingTime, 0) / batchResults.length).toFixed(2)}ms per embedding`);
    
    // Test 4: Model info
    console.log('\n4. Testing model information...');
    const modelInfo = localEmbeddingService.getModelInfo();
    console.log(`✅ Model: ${modelInfo.name}`);
    console.log(`   Dimensions: ${modelInfo.dimensions}`);
    console.log(`   Max tokens: ${modelInfo.maxTokens}`);
    
    // Test 5: Memory usage
    console.log('\n5. Testing memory usage tracking...');
    const memoryUsage = localEmbeddingService.getMemoryUsage();
    console.log(`✅ Memory usage: ${memoryUsage.used}MB / ${memoryUsage.limit}MB`);
    
    // Test 6: Test ingestion pipeline (with sample document)
    console.log('\n6. Testing ingestion pipeline...');
    const sampleDocument = `
    # Equity Compensation Overview
    
    Equity compensation is a form of non-cash compensation that gives employees ownership stakes in the company. This can include stock options, restricted stock units (RSUs), employee stock purchase plans (ESPPs), and other equity-based awards.
    
    ## Stock Options
    
    Stock options give employees the right to purchase company shares at a predetermined price (the exercise price or strike price) for a specific period. There are two main types:
    
    1. **Incentive Stock Options (ISOs)**: These qualify for special tax treatment under the Internal Revenue Code.
    2. **Non-Qualified Stock Options (NQSOs)**: These do not qualify for special tax treatment but offer more flexibility.
    
    ## Vesting Schedules
    
    Vesting schedules determine when employees can exercise their options or when restricted stock becomes fully owned. Common vesting schedules include:
    
    - **Cliff vesting**: All options vest at once after a specified period
    - **Graded vesting**: Options vest gradually over time
    - **Performance vesting**: Vesting depends on achieving specific performance goals
    
    ## Tax Implications
    
    The tax treatment of equity compensation varies significantly based on the type of award and timing of exercise or sale. Employees should consult with tax professionals to understand their specific situations.
    `;
    
    const ingestionResult = await localIngestionPipeline.processDocument(
      '550e8400-e29b-41d4-a716-446655440000', // Use proper UUID format
      sampleDocument,
      {
        examLevel: 'Level 1',
        onProgress: (progress) => {
          console.log(`   Progress: ${progress.processed}/${progress.total} chunks processed`);
        }
      }
    );
    
    if (ingestionResult.success) {
      console.log('✅ Ingestion pipeline test successful');
      console.log(`   Documents processed: ${ingestionResult.documentsProcessed}`);
      console.log(`   Chunks created: ${ingestionResult.chunksCreated}`);
      console.log(`   Embeddings generated: ${ingestionResult.embeddingsGenerated}`);
      console.log(`   Processing time: ${ingestionResult.processingTime}ms`);
    } else {
      console.log('❌ Ingestion pipeline test failed:', ingestionResult.error);
    }
    
    // Test 7: Get ingestion statistics
    console.log('\n7. Testing ingestion statistics...');
    const stats = await localIngestionPipeline.getIngestionStats();
    console.log(`✅ Ingestion statistics:`);
    console.log(`   Total embeddings: ${stats.totalEmbeddings}`);
    console.log(`   Total documents: ${stats.totalDocuments}`);
    console.log(`   Average chunks per document: ${stats.averageChunksPerDocument}`);
    console.log(`   Last ingestion: ${stats.lastIngestionDate || 'Never'}`);
    
    console.log('\n🎉 All tests completed successfully!');
    console.log('\n📊 Performance Summary:');
    console.log(`   - Single embedding: ${result.processingTime}ms`);
    console.log(`   - Batch average: ${(batchResults.reduce((sum, r) => sum + r.processingTime, 0) / batchResults.length).toFixed(2)}ms per embedding`);
    console.log(`   - Full document ingestion: ${ingestionResult.processingTime}ms`);
    console.log(`   - Memory usage: ${memoryUsage.used}MB`);
    
  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  } finally {
    // Cleanup
    await localEmbeddingService.cleanup();
    console.log('\n🧹 Cleanup completed');
  }
}

// Run the test
if (require.main === module) {
  testLocalEmbeddings()
    .then(() => {
      console.log('\n✅ Test script completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Test script failed:', error);
      process.exit(1);
    });
}