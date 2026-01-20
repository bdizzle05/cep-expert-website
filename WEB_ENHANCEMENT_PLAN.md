# Web Search & Document Gathering Enhancement Plan

## Overview

Enhance the CEP Expert chatbot with:
1. **Web search capabilities** - Always combine web results with knowledge base results
2. **Automated document gathering** - Scrape/download from CEP authority sources

## Important Note on OpenAI Browsing

OpenAI's web browsing tool is **not available via their API** for most models (it's a ChatGPT Plus feature). We'll use **Tavily API** instead, which is:
- AI-optimized for research
- Provides structured search results with content
- Better for factual/technical queries than generic search
- Cost-effective

## Implementation Plan

### Phase 1: Add Web Search Integration

**New Files:**
- `lib/web-search.ts` - Tavily API integration for web search
- `lib/enhanced-rag.ts` - Combines KB + web search results

**Updates:**
- `app/api/chat/route.ts` - Use enhanced search that includes web results
- `lib/rag.ts` - Extend to support web search combination

**Key Features:**
- Search web using Tavily API for CEP-related queries
- Combine web results with knowledge base results (weighted: 70% KB, 30% web)
- Extract and summarize web content for context
- Include web URLs as citations

### Phase 2: Automated Document Gathering

**New Files:**
- `lib/document-gatherer.ts` - Automated scraping/downloading from CEP sources
- `scripts/gather-documents.ts` - CLI script for running document gathering
- `lib/sources-config.ts` - Configuration of CEP authority sources

**CEP Sources to Target:**
- IRS.gov - Tax guidance, publications
- SEC.gov - Equity compensation regulations
- CEP Institute - Study materials, guides
- Treasury.gov - Tax regulations
- Professional CEP blogs/websites (with permission)

**Implementation Approach:**
- Use web scraping (Cheerio/Puppeteer) for HTML content
- Download PDFs directly where available
- Process with LlamaParse (already integrated)
- Auto-ingest into knowledge base
- Schedule periodic updates (cron job or Vercel Cron)

### Phase 3: Enhanced Context Building

**Updates:**
- `lib/rag.ts` - `buildContext()` to handle both KB and web sources
- Citation formatting to distinguish KB vs web sources
- Source reliability weighting (KB sources weighted higher for legal/financial info)

## Technical Details

### Tavily API Integration

```typescript
// lib/web-search.ts structure
- searchWeb(query: string, maxResults: number)
- Filter results for CEP-relevance
- Extract content snippets
- Return structured results with URLs, titles, content
```

### Document Gathering Strategy

1. **Initial Seed**: Gather core documents from:
   - IRS Publications (Section 83(b), stock option guidance)
   - SEC regulations
   - CEP certification materials

2. **Periodic Updates**:
   - Check for new publications monthly
   - Monitor RSS feeds if available
   - Re-scrape updated pages

3. **Processing Pipeline**:
   - Download → LlamaParse → Chunk → Embed → Store in Supabase

## Dependencies to Add

```json
{
  "tavily": "^1.0.0",  // Web search API
  "cheerio": "^1.0.0",  // HTML parsing for scraping
  "puppeteer": "^21.0.0"  // Optional: For JS-heavy sites
}
```

## Environment Variables

```env
TAVILY_API_KEY=your_tavily_api_key
```

## What You'll Need

1. **Tavily API Key**
   - Sign up at https://tavily.com
   - Get API key from dashboard
   - Free tier available for testing

2. **CEP Source URLs**
   - List of authoritative CEP websites
   - IRS publication URLs
   - SEC guidance URLs
   - Any RSS feed URLs

## Benefits

- **Always up-to-date**: Web search provides latest information
- **Comprehensive**: Combines curated KB with real-time web data
- **Self-improving**: Automated gathering expands knowledge base over time
- **Reliable citations**: Both KB and web sources properly cited

## Next Steps

1. Get Tavily API key
2. Implement web search integration
3. Update chat API to use enhanced search
4. Set up initial document gathering script
5. Test and refine source selection

