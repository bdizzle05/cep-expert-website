import { supabase, CEPEmbedding } from './supabase'
import { searchWeb, filterCEPResults } from './web-search'

// Dynamic import for server-side only
let localEmbeddingService: any = null

async function getLocalEmbeddingService() {
  if (!localEmbeddingService && typeof window === 'undefined') {
    // Only import on server side
    const module = await import('./local-embedding-service')
    localEmbeddingService = module.localEmbeddingService
  }
  return localEmbeddingService
}

const HYBRID_SEARCH_ALPHA = parseFloat(process.env.HYBRID_SEARCH_ALPHA || '0.7')
const WEB_SEARCH_WEIGHT = parseFloat(process.env.WEB_SEARCH_WEIGHT || '0.3') // 30% web, 70% KB

interface SearchResult extends CEPEmbedding {
  similarity?: number
  rank?: number
  combined_score?: number
  source_type?: 'kb' | 'web' // Track source type for citations
}

interface WebSearchResult {
  title: string
  url: string
  content: string
  published_date?: string
  score?: number
}

/**
 * Enhanced search combining KB (semantic + keyword) and web search
 */
export async function enhancedSearch(
  query: string,
  limit: number = 5,
  includeWeb: boolean = true
): Promise<{ kbResults: SearchResult[], webResults: WebSearchResult[] }> {
  // Perform KB search (existing hybrid search)
  const kbResults = await hybridSearch(query, limit)

  // Perform web search if enabled
  let webResults: WebSearchResult[] = []
  if (includeWeb) {
    const rawWebResults = await searchWeb(query, { maxResults: 5 })
    webResults = filterCEPResults(rawWebResults)
  }

  return { kbResults, webResults }
}

/**
 * Hybrid search combining semantic (vector) and keyword (full text) search
 */
export async function hybridSearch(
  query: string,
  limit: number = 5
): Promise<SearchResult[]> {
  // Get local embedding service (server-side only)
  const embeddingService = await getLocalEmbeddingService()
  
  if (!embeddingService) {
    console.warn('Local embedding service not available, using keyword search only')
    // Fallback to keyword search only
    const { data: keywordResults, error: keywordError } = await supabase
      .from('cep_embeddings')
      .select('*, document:cep_documents(*)')
      .textSearch('chunk_tsvector', query, {
        type: 'plain',
        config: 'english',
      })
      .limit(limit)

    if (keywordError) {
      console.error('Keyword search error:', keywordError)
      return []
    }

    return (keywordResults || []).map(result => ({
      ...result,
      rank: result.rank || 0,
      combined_score: result.rank || 0,
    }))
  }

  // Generate embedding for the query using local embeddings
  console.log('Generating local embedding for query:', query);
  const embeddingResult = await embeddingService.generateEmbedding(query);
  const queryEmbedding = embeddingResult.embedding;
  console.log(`Generated ${embeddingResult.dimensions}D embedding in ${embeddingResult.processingTime}ms`);

  // Try RPC function first (preferred method)
  let vectorResults: any[] = []
  try {
    const { data: rpcResults, error: rpcError } = await supabase.rpc(
      'match_embeddings',
      {
        query_embedding: queryEmbedding,
        match_threshold: 0.3, // Lower threshold for local embeddings
        match_count: limit * 2,
      }
    )
    if (!rpcError && rpcResults) {
      vectorResults = rpcResults
      console.log(`Found ${vectorResults.length} vector results`);
    } else if (rpcError) {
      console.warn('RPC function error:', rpcError, '- using fallback')
    }
  } catch (e) {
    console.warn('RPC function not available, using keyword search only')
  }

  // Keyword search (full text search)
  const { data: keywordResults, error: keywordError } = await supabase
    .from('cep_embeddings')
    .select('*, document:cep_documents(*)')
    .textSearch('chunk_tsvector', query, {
      type: 'plain',
      config: 'english',
    })
    .limit(limit * 2)

  if (keywordError) {
    console.error('Keyword search error:', keywordError)
  } else {
    console.log(`Found ${keywordResults?.length || 0} keyword results`);
  }

  // If we have vector results, combine them. Otherwise just use keyword results
  if (vectorResults.length > 0) {
    const combined = combineSearchResults(
      vectorResults,
      keywordResults || [],
      HYBRID_SEARCH_ALPHA,
      limit
    )
    console.log(`Combined search returned ${combined.length} results`);
    return combined
  } else {
    // Fallback: return keyword results with similarity scores set to rank
    console.log(`Using keyword-only results: ${keywordResults?.length || 0} results`);
    return (keywordResults || []).slice(0, limit).map(result => ({
      ...result,
      rank: result.rank || 0,
      combined_score: result.rank || 0,
    }))
  }
}

/**
 * Combine semantic and keyword search results with weighted scoring
 */
function combineSearchResults(
  semanticResults: any[],
  keywordResults: any[],
  alpha: number, // Weight for semantic search (0-1)
  limit: number
): SearchResult[] {
  const resultMap = new Map<string, SearchResult>()

  // Normalize semantic similarity scores (0-1 range)
  semanticResults.forEach((result) => {
    const similarity = typeof result.similarity === 'number' ? result.similarity : (1 - (result.similarity || 0))
    resultMap.set(result.id, {
      ...result,
      similarity: similarity,
      combined_score: alpha * similarity,
    })
  })

  // Normalize keyword rank scores and add/combine with semantic results
  const maxKeywordRank = Math.max(...keywordResults.map(r => r.rank || 0), 1)
  keywordResults.forEach((result) => {
    const existing = resultMap.get(result.id)
    const normalizedRank = (result.rank || 0) / maxKeywordRank

    if (existing) {
      // Combine scores
      existing.rank = normalizedRank
      existing.combined_score = (existing.combined_score || 0) + (1 - alpha) * normalizedRank
    } else {
      resultMap.set(result.id, {
        ...result,
        rank: normalizedRank,
        combined_score: (1 - alpha) * normalizedRank,
      })
    }
  })

  // Sort by combined score and return top results
  return Array.from(resultMap.values())
    .sort((a, b) => (b.combined_score || 0) - (a.combined_score || 0))
    .slice(0, limit)
}

/**
 * Build context from KB and web search results for the LLM
 */
export function buildEnhancedContext(
  kbResults: SearchResult[],
  webResults: WebSearchResult[]
): string {
  const kbContext = kbResults
    .map((result, index) => {
      const doc = (result as any).document || {}
      const metadata = result.metadata || {}
      const docMetadata = doc.metadata || {}
      const examLevel = (result as any).exam_level

      return `[Knowledge Base Source ${index + 1}]
Title: ${doc.title || 'N/A'}
Section: ${metadata.section_header || docMetadata.section_header || 'N/A'}
Page: ${metadata.page_number || docMetadata.page_number || 'N/A'}${examLevel ? `
Exam Level: ${examLevel}` : ''}
Content: ${result.chunk_content}`
    })
    .join('\n\n')

  const webContext = webResults
    .map((result, index) => {
      return `[Web Source ${index + 1}]
Title: ${result.title}
URL: ${result.url}
${result.published_date ? `Published: ${result.published_date}\n` : ''}Content: ${result.content}`
    })
    .join('\n\n')

  // Combine with KB results first (more authoritative), then web results
  if (kbContext && webContext) {
    return `${kbContext}\n\n---\n\n${webContext}`
  } else if (kbContext) {
    return kbContext
  } else if (webContext) {
    return webContext
  }
  return 'No relevant information found.'
}

/**
 * Build context from search results for the LLM (legacy function for backward compatibility)
 */
export function buildContext(searchResults: SearchResult[]): string {
  return searchResults
    .map((result, index) => {
      const doc = (result as any).document || {}
      const metadata = result.metadata || {}
      const docMetadata = doc.metadata || {}
      const examLevel = (result as any).exam_level

      return `[Source ${index + 1}]
Title: ${doc.title || 'N/A'}
Section: ${metadata.section_header || docMetadata.section_header || 'N/A'}
Page: ${metadata.page_number || docMetadata.page_number || 'N/A'}${examLevel ? `
Exam Level: ${examLevel}` : ''}
Content: ${result.chunk_content}`
    })
    .join('\n\n')
}

