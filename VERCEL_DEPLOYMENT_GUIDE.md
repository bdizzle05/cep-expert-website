# 🚀 Vercel Deployment Guide

## Overview

Your CEP Expert website with local embeddings is ready for deployment to Vercel! This guide will walk you through the deployment process.

## ✅ Pre-Deployment Checklist

- [x] **Vercel Configuration**: `vercel.json` configured for Node.js runtime
- [x] **API Routes**: Chat API configured for Node.js runtime (not Edge)
- [x] **Webpack Config**: Client-side exclusions for @xenova/transformers
- [x] **Node.js Version**: Specified in package.json (>=18.0.0)
- [x] **Database**: 6,722 embeddings ready in Supabase
- [x] **Local Testing**: Chat API working locally

## 🔧 Environment Variables

Set these in your Vercel dashboard (Project Settings → Environment Variables):

```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# OpenAI Configuration  
OPENAI_API_KEY=your_openai_api_key

# Web Search (Optional)
TAVILY_API_KEY=your_tavily_api_key

# Transformers Cache (Optional - improves cold start)
TRANSFORMERS_CACHE=/tmp/.cache/transformers
```

## 📦 Deployment Steps

### 1. Push to GitHub

```bash
git add .
git commit -m "feat: add local embeddings with safe chunker"
git push origin main
```

### 2. Connect to Vercel

1. Go to [vercel.com](https://vercel.com)
2. Click "New Project"
3. Import your GitHub repository
4. Vercel will auto-detect Next.js

### 3. Configure Environment Variables

1. In Vercel dashboard → Project Settings → Environment Variables
2. Add all the environment variables listed above
3. Make sure to set them for **Production**, **Preview**, and **Development**

### 4. Deploy

1. Click "Deploy" in Vercel
2. Wait for build to complete (~2-3 minutes)
3. Test the deployment

## 🎯 Post-Deployment Testing

### Test the Chat API

```bash
curl -X POST https://your-app.vercel.app/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "How does an Employee Stock Purchase Plan work?"}'
```

### Expected Response

You should get a streaming response with:
- Detailed information about ESPPs
- Citations from your knowledge base
- No errors about missing modules

## ⚠️ Important Notes

### Cold Start Performance

- **First request** may take 10-15 seconds (model download)
- **Subsequent requests** will be much faster (2-3 seconds)
- Consider implementing a warming function for production

### Memory Considerations

- Vercel Functions have 1GB memory limit
- @xenova/transformers uses ~200-300MB
- Monitor memory usage in Vercel dashboard

### Caching Strategy

- Models are cached in `/tmp/.cache/transformers`
- Cache persists between requests in same container
- Cold starts will re-download models

## 🔧 Troubleshooting

### Build Errors

If you get webpack errors about binary files:

1. Check `next.config.js` has proper externals configuration
2. Ensure `ignore-loader` is installed
3. Verify API routes have `export const runtime = 'nodejs'`

### Runtime Errors

If you get "Module not found" errors:

1. Check environment variables are set correctly
2. Verify Supabase connection
3. Check Vercel function logs

### Performance Issues

If responses are slow:

1. Check Vercel function region (should match your users)
2. Monitor memory usage
3. Consider implementing response caching

## 🚀 Production Optimizations

### 1. Model Caching

Consider pre-warming the model cache:

```typescript
// In a separate API route or cron job
export async function GET() {
  const { localEmbeddingService } = await import('@/lib/local-embedding-service')
  await localEmbeddingService.initialize()
  return Response.json({ status: 'warmed' })
}
```

### 2. Response Caching

Cache responses for common queries:

```typescript
// Add to your chat API
const cacheKey = `chat:${hashQuery(message)}`
const cached = await redis.get(cacheKey)
if (cached) return cached
```

### 3. Database Optimization

- Use connection pooling
- Implement query result caching
- Monitor Supabase performance

## 📊 Monitoring

### Vercel Analytics

- Enable Vercel Analytics for performance monitoring
- Monitor function execution time
- Track error rates

### Custom Monitoring

```typescript
// Add to your API routes
console.log('Embedding generation time:', embeddingTime)
console.log('Search time:', searchTime)
console.log('Total response time:', totalTime)
```

## 🎉 Success Metrics

Your deployment is successful when:

- ✅ Chat API responds within 5 seconds (after warm-up)
- ✅ Local embeddings generate properly
- ✅ Search returns relevant results with high similarity scores
- ✅ No webpack or runtime errors
- ✅ Proper citations in responses

## 🆘 Support

If you encounter issues:

1. Check Vercel function logs
2. Test API endpoints individually
3. Verify environment variables
4. Check Supabase connection

Your "Speed Demon" architecture is now ready for production! 🚀