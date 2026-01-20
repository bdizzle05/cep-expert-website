# Setup Checklist

Complete these steps to get your CEP Expert website up and running:

## 1. API Keys & Credentials

### ✅ OpenAI API Key
- [ ] Get API key from https://platform.openai.com/api-keys
- [ ] Add to `.env.local` as `OPENAI_API_KEY`
- [ ] Verify you have access to GPT-4 Turbo and text-embedding-3-small models

### ✅ Supabase Setup
- [ ] Create a new Supabase project at https://supabase.com
- [ ] Get your project URL from Settings → API → Project URL
- [ ] Add to `.env.local` as `NEXT_PUBLIC_SUPABASE_URL`
- [ ] Get your service role key from Settings → API → service_role key (keep this secret!)
- [ ] Add to `.env.local` as `SUPABASE_SERVICE_ROLE_KEY`

### ✅ LlamaCloud API Key
- [ ] Sign up at https://cloud.llamaindex.ai/
- [ ] Get your API key from the dashboard
- [ ] Add to `.env.local` as `LLAMA_CLOUD_API_KEY`

## 2. Database Setup (Supabase)

### ✅ Enable Extensions
- [ ] Go to Supabase Dashboard → SQL Editor
- [ ] Run this to enable pgvector:
  ```sql
  CREATE EXTENSION IF NOT EXISTS vector;
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
  ```

### ✅ Run Migrations
- [ ] Run `supabase/migrations/001_initial_schema.sql` in SQL Editor
  - This creates the `cep_documents` and `cep_embeddings` tables
  - Sets up vector indexes and full text search indexes
  - Configures Row Level Security policies

- [ ] Run `supabase/functions/match_embeddings.sql` in SQL Editor
  - This creates the `match_embeddings` function for vector similarity search

### ✅ Verify Tables Created
- [ ] Go to Table Editor in Supabase
- [ ] Verify you see `cep_documents` and `cep_embeddings` tables
- [ ] Verify the `cep_embeddings.embedding` column is type `vector(1536)`

## 3. Install Dependencies

- [ ] Run `npm install` in the project directory
- [ ] Verify all packages install successfully

## 4. Environment Configuration

- [ ] Copy `.env.example` to `.env.local`
- [ ] Fill in all required environment variables:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `OPENAI_API_KEY`
  - `LLAMA_CLOUD_API_KEY`
  - Optional: `OPENAI_EMBEDDING_MODEL` (defaults to text-embedding-3-small)
  - Optional: `OPENAI_CHAT_MODEL` (defaults to gpt-4-turbo-preview)
  - Optional: `HYBRID_SEARCH_ALPHA` (defaults to 0.7)

## 5. Test Local Development

- [ ] Run `npm run dev`
- [ ] Open http://localhost:3000
- [ ] Verify the chat interface loads (it won't work yet without documents)

## 6. Ingest Knowledge Base Documents

- [ ] Gather your CEP documents (PDFs, markdown files, etc.)
- [ ] Place them in a `documents/` folder (or any accessible location)
- [ ] Run ingestion script for each document:
  ```bash
  npm run ingest ./documents/your-document.pdf "Document Title" '{"source_url":"https://example.com","document_type":"IRS Publication"}'
  ```
- [ ] Verify documents are added to Supabase (check `cep_documents` table)
- [ ] Verify embeddings are generated (check `cep_embeddings` table)

### Recommended Documents to Ingest:
- [ ] IRS publications on equity compensation
- [ ] CEP study materials
- [ ] SEC guidance on stock options
- [ ] Company equity compensation guides
- [ ] Tax treatment documentation
- [ ] Vesting schedule examples

## 7. Test Chat Functionality

- [ ] Ask a test question in the chat interface
- [ ] Verify responses are generated
- [ ] Verify citations appear in responses
- [ ] Test hybrid search accuracy (try both conceptual questions and specific terms like "ISO" or "Section 83(b)")

## 8. Deploy to Vercel

- [ ] Push code to GitHub repository
- [ ] Go to https://vercel.com and import your repository
- [ ] Add all environment variables in Vercel dashboard (Settings → Environment Variables)
- [ ] Deploy the project
- [ ] Verify deployment succeeds

## 9. Configure Custom Domain

- [ ] In Vercel dashboard, go to Settings → Domains
- [ ] Add `www.iamcep.com` as a domain
- [ ] Configure DNS records as instructed by Vercel
- [ ] Wait for DNS propagation
- [ ] Verify site loads at www.iamcep.com

## 10. Production Verification

- [ ] Test chat functionality on production URL
- [ ] Verify all API endpoints work
- [ ] Check that citations display correctly
- [ ] Monitor OpenAI API usage and costs
- [ ] Monitor Supabase database usage

## Troubleshooting

### Vector search not working
- Verify the `match_embeddings` function was created in Supabase
- Check that embeddings are vector(1536) type
- Verify pgvector extension is enabled

### PDF processing errors
- Verify LlamaCloud API key is correct
- Check that PDF files are accessible
- Review LlamaParse API quota/limits

### No search results
- Verify documents have been ingested
- Check that embeddings were generated (query `cep_embeddings` table)
- Test with a simpler query to verify basic functionality

### Environment variable errors
- Ensure `.env.local` file exists and is in project root
- Verify all required variables are set
- Restart dev server after changing environment variables

