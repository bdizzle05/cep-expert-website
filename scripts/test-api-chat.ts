#!/usr/bin/env tsx

/**
 * Test the chat API to ensure local embeddings are working
 */

async function testChatAPI() {
  console.log('🧪 Testing Chat API with Local Embeddings')
  console.log('==========================================')
  
  const testMessage = "How does an Employee Stock Purchase Plan work?"
  
  try {
    console.log(`📤 Sending message: "${testMessage}"`)
    
    const response = await fetch('http://localhost:3003/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: testMessage
      })
    })
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }
    
    console.log('📥 Response received, streaming content...')
    console.log('---')
    
    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    
    if (reader) {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        
        const chunk = decoder.decode(value)
        process.stdout.write(chunk)
      }
    }
    
    console.log('\n---')
    console.log('✅ Chat API test completed successfully!')
    
  } catch (error) {
    console.error('❌ Chat API test failed:', error)
    process.exit(1)
  }
}

// Run the test
testChatAPI().catch(console.error)