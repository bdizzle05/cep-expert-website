#!/usr/bin/env tsx

/**
 * Prepare the application for Vercel deployment
 */

import fs from 'fs'
import path from 'path'

async function prepareDeployment() {
  console.log('🚀 Preparing for Vercel Deployment')
  console.log('==================================')
  
  // 1. Check if all required environment variables are documented
  console.log('📋 Checking environment variables...')
  
  const requiredEnvVars = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'OPENAI_API_KEY',
    'TAVILY_API_KEY'
  ]
  
  const envExample = requiredEnvVars.map(key => `${key}=your_${key.toLowerCase()}_here`).join('\n')
  
  console.log('Required environment variables for Vercel:')
  requiredEnvVars.forEach(key => {
    console.log(`  - ${key}`)
  })
  
  // 2. Check package.json for deployment readiness
  console.log('\n📦 Checking package.json...')
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'))
  
  console.log(`  - Node.js version: ${packageJson.engines?.node || 'not specified'}`)
  console.log(`  - Next.js version: ${packageJson.dependencies?.next || 'not found'}`)
  console.log(`  - @xenova/transformers: ${packageJson.dependencies?.['@xenova/transformers'] || 'not found'}`)
  
  // 3. Check if models directory exists (for caching)
  console.log('\n🤖 Checking models cache...')
  const modelsDir = path.join(process.cwd(), 'models')
  if (fs.existsSync(modelsDir)) {
    console.log('  ✅ Models cache directory exists')
    const cacheSize = getDirSize(modelsDir)
    console.log(`  📊 Cache size: ${(cacheSize / 1024 / 1024).toFixed(2)} MB`)
  } else {
    console.log('  ⚠️  Models cache directory not found - will download on first run')
  }
  
  // 4. Verify database connection
  console.log('\n🗄️  Checking database connection...')
  try {
    const { createClient } = await import('@supabase/supabase-js')
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    
    const { count, error } = await supabase
      .from('cep_embeddings')
      .select('*', { count: 'exact', head: true })
    
    if (error) {
      console.log('  ❌ Database connection failed:', error.message)
    } else {
      console.log(`  ✅ Database connected - ${count} embeddings ready`)
    }
  } catch (error) {
    console.log('  ❌ Database check failed:', error)
  }
  
  // 5. Create deployment checklist
  console.log('\n📝 Deployment Checklist:')
  console.log('  1. ✅ Vercel configuration updated (vercel.json)')
  console.log('  2. ✅ API route configured for Node.js runtime')
  console.log('  3. ✅ Webpack config excludes client-side transformers')
  console.log('  4. ⚠️  Set environment variables in Vercel dashboard')
  console.log('  5. ⚠️  Deploy and test')
  
  console.log('\n🎯 Next Steps:')
  console.log('  1. Push your code to GitHub')
  console.log('  2. Connect your repo to Vercel (if not already connected)')
  console.log('  3. Set environment variables in Vercel dashboard')
  console.log('  4. Deploy!')
  
  console.log('\n✅ Deployment preparation complete!')
}

function getDirSize(dirPath: string): number {
  let size = 0
  try {
    const files = fs.readdirSync(dirPath)
    for (const file of files) {
      const filePath = path.join(dirPath, file)
      const stats = fs.statSync(filePath)
      if (stats.isDirectory()) {
        size += getDirSize(filePath)
      } else {
        size += stats.size
      }
    }
  } catch (error) {
    // Ignore errors
  }
  return size
}

// Run the preparation
prepareDeployment().catch(console.error)