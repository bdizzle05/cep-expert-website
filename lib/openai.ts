import OpenAI from 'openai'

// Lazy initialization - only create client when actually needed (at runtime)
// This prevents build-time errors when env vars aren't available during Next.js build
let openaiClient: OpenAI | null = null

function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is not set')
    }
    openaiClient = new OpenAI({ apiKey })
  }
  return openaiClient
}

// Export a getter object that lazily initializes the client only when accessed
// This allows Next.js build to complete even if env vars aren't available
export const openai = {
  get embeddings() {
    return getOpenAIClient().embeddings
  },
  get chat() {
    return getOpenAIClient().chat
  },
} as OpenAI

export const EMBEDDING_MODEL = process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small'
export const CHAT_MODEL = process.env.OPENAI_CHAT_MODEL || 'gpt-4-turbo-preview'

// Generate embedding for a text
export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: text,
  })

  return response.data[0].embedding
}

