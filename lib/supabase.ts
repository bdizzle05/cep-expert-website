import { createClient, SupabaseClient } from '@supabase/supabase-js'

// Lazy initialization to allow environment variables to be loaded first
let supabaseClient: SupabaseClient | null = null

export function getSupabaseClient(): SupabaseClient {
  if (!supabaseClient) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Missing Supabase environment variables. Make sure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.')
    }

    supabaseClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })
  }
  return supabaseClient
}

// Export the lazy client with proper typing
export const supabase = new Proxy({} as SupabaseClient, {
  get(target, prop) {
    return getSupabaseClient()[prop as keyof SupabaseClient]
  }
})

// Types for our database schema
export interface CEPDocument {
  id: string
  title: string
  content: string
  metadata: {
    source_url?: string
    page_number?: number
    section_header?: string
    document_type?: string
    publication_date?: string
  }
  created_at: string
}

export interface CEPEmbedding {
  id: string
  document_id: string
  chunk_content: string
  embedding: number[]
  chunk_index: number
  metadata: {
    page_number?: number
    section_header?: string
  }
  created_at: string
}

