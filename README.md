# CEP Expert Website

AI-powered Certified Equity Professional expert assistant chat interface.

## Features

- **Hybrid Search**: Combines semantic (vector) and keyword (full text) search for accurate results
- **Table-Aware PDF Processing**: Preserves table structure from PDFs using LlamaParse
- **Citation Support**: Includes source references with page numbers and section headers
- **Streaming Responses**: Real-time response streaming for better UX
- **Accurate CEP Expertise**: Optimized for equity compensation, stock options, RSUs, tax treatment

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React, Tailwind CSS
- **Backend**: Next.js API Routes
- **Vector Database**: Supabase (PostgreSQL + pgvector)
- **AI**: OpenAI GPT-4 Turbo + text-embedding-3-small
- **PDF Processing**: LlamaParse (LlamaIndex)

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required environment variables:
- `NEXT_PUBLIC_SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key
- `OPENAI_API_KEY` - OpenAI API key
- `LLAMA_CLOUD_API_KEY` - LlamaCloud API key for PDF processing

### 3. Set Up Supabase Database

Run the migration SQL in your Supabase SQL editor:

1. Go to Supabase Dashboard → SQL Editor
2. Run `supabase/migrations/001_initial_schema.sql`
3. Run `supabase/functions/match_embeddings.sql` (creates the vector search function)

### 4. Ingest Documents

Use the ingestion script to add CEP documents to the knowledge base:

```bash
npm run ingest <file-path> <title> [metadata-json]

# Example:
npm run ingest ./documents/irs-83b.pdf "IRS Section 83(b) Guidance" '{"source_url":"https://irs.gov/83b","document_type":"IRS Publication"}'
```

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Deployment

### Vercel

1. Push your code to GitHub
2. Import project in Vercel
3. Add environment variables in Vercel dashboard
4. Deploy

### Custom Domain

Configure `www.iamcep.com` in Vercel's domain settings.

## Project Structure

```
├── app/
│   ├── api/
│   │   ├── chat/route.ts      # Chat API endpoint
│   │   └── ingest/route.ts    # Document ingestion endpoint
│   ├── layout.tsx             # Root layout
│   ├── page.tsx               # Main chat page
│   └── globals.css            # Global styles
├── components/
│   ├── ChatBox.tsx            # Main chat component
│   ├── Message.tsx            # Message display component
│   └── ChatInput.tsx          # Input component
├── lib/
│   ├── supabase.ts            # Supabase client
│   ├── openai.ts              # OpenAI client
│   ├── rag.ts                 # RAG/hybrid search logic
│   ├── pdf-processor.ts       # PDF processing (LlamaParse)
│   ├── chunker.ts             # Document chunking
│   └── ingest.ts              # Document ingestion
├── scripts/
│   └── ingest-documents.ts    # CLI ingestion script
└── supabase/
    ├── migrations/            # Database migrations
    └── functions/             # SQL functions
```

## Notes

- The vector database uses 1536 dimensions (text-embedding-3-small)
- Hybrid search uses 70% semantic + 30% keyword weighting
- PDF processing preserves table structure for accurate tax/vesting schedule information
- Citations include source URLs, page numbers, and section headers for trust
