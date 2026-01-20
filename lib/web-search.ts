/**
 * Tavily API integration for web search
 * Enhances knowledge base search with real-time web results
 */

interface TavilySearchResult {
  title: string
  url: string
  content: string
  published_date?: string
  score?: number
}

interface WebSearchOptions {
  maxResults?: number
  searchDepth?: 'basic' | 'advanced'
}

/**
 * Enhance query with CEP context to improve relevance
 */
function enhanceQuery(query: string): string {
  // Add CEP context to improve search relevance
  const cepContext = 'equity compensation Certified Equity Professional CEP'
  return `${query} ${cepContext}`
}

/**
 * Search the web using Tavily API
 */
export async function searchWeb(
  query: string,
  options: WebSearchOptions = {}
): Promise<TavilySearchResult[]> {
  const apiKey = process.env.TAVILY_API_KEY

  if (!apiKey) {
    console.warn('TAVILY_API_KEY not set, skipping web search')
    return []
  }

  const {
    maxResults = 5,
    searchDepth = 'advanced',
  } = options

  try {
    const enhancedQuery = enhanceQuery(query)

    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: apiKey,
        query: enhancedQuery,
        search_depth: searchDepth,
        max_results: maxResults,
        include_domains: [
          'irs.gov',
          'sec.gov',
          'treasury.gov',
          'equitycomp.com',
          'nceo.org',
        ],
        exclude_domains: [],
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Tavily API error: ${response.status} - ${errorText}`)
    }

    const data = await response.json()

    if (!data.results || !Array.isArray(data.results)) {
      console.warn('Tavily API returned unexpected format:', data)
      return []
    }

    return data.results.map((result: any) => ({
      title: result.title || 'Untitled',
      url: result.url || '',
      content: result.content || '',
      published_date: result.published_date,
      score: result.score || 0,
    }))
  } catch (error: any) {
    console.error('Web search error:', error.message)
    // Don't throw - return empty array to allow KB-only search to continue
    return []
  }
}

/**
 * Filter and rank web search results for CEP relevance
 */
export function filterCEPResults(
  results: TavilySearchResult[]
): TavilySearchResult[] {
  // CEP-relevant keywords
  const cepKeywords = [
    'equity compensation',
    'stock option',
    'RSU',
    'restricted stock',
    'ISO',
    'NSO',
    'incentive stock option',
    'vest',
    'exercise',
    'Section 83(b)',
    'tax treatment',
    'equity plan',
  ]

  // Score results based on keyword matches
  const scoredResults = results.map((result) => {
    const contentLower = (result.content + ' ' + result.title).toLowerCase()
    let relevanceScore = result.score || 0

    // Boost score for CEP keywords
    cepKeywords.forEach((keyword) => {
      if (contentLower.includes(keyword.toLowerCase())) {
        relevanceScore += 0.1
      }
    })

    // Prefer authoritative domains
    if (result.url.includes('irs.gov')) relevanceScore += 0.3
    if (result.url.includes('sec.gov')) relevanceScore += 0.2
    if (result.url.includes('treasury.gov')) relevanceScore += 0.2

    return {
      ...result,
      score: relevanceScore,
    }
  })

  // Sort by relevance score and return top results
  return scoredResults
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 5)
}

