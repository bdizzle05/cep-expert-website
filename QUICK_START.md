# Quick Start Guide

## What You Need to Complete

### 1. API Keys (Required)

**OpenAI API Key**
- Visit: https://platform.openai.com/api-keys
- Create a new API key
- Add to `.env.local`: `OPENAI_API_KEY=sk-...`

**Supabase Credentials**
- Visit: https://supabase.com
- Create a new project
- Go to Settings → API
- Copy Project URL → `.env.local`: `NEXT_PUBLIC_SUPABASE_URL=https://...`
- Copy service_role key → `.env.local`: `SUPABASE_SERVICE_ROLE_KEY=eyJ...` (keep secret!)

**LlamaCloud API Key**
- Visit: https://cloud.llamaindex.ai/
- Sign up and get API key
- Add to `.env.local`: `LLAMA_CLOUD_API_KEY=llx-...`

### 2. Database Setup (Supabase SQL Editor)

Run these SQL scripts in order:

**Step 1: Enable Extensions**
```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
```

**Step 2: Create Tables**
- Copy and run: `supabase/migrations/001_initial_schema.sql`

**Step 3: Create Vector Search Function**
- Copy and run: `supabase/functions/match_embeddings.sql`

### 3. Install & Run

```bash
# Install dependencies
npm install

# Create .env.local file (copy from .env.example and fill in values)
cp .env.example .env.local
# Then edit .env.local with your keys

# Run development server
npm run dev
```

### 4. Ingest Your First Document

```bash
# Example: Ingest a PDF document
npm run ingest ./path/to/document.pdf "Document Title" '{"source_url":"https://example.com","document_type":"IRS Publication"}'
```

### 5. Test the Chat

1. Open http://localhost:3000
2. Ask a question about the content you ingested
3. Verify citations appear in responses

## Next Steps

- See `SETUP_CHECKLIST.md` for detailed setup instructions
- See `README.md` for full documentation
- Deploy to Vercel when ready (see README for deployment steps)

