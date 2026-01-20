# Complete Database Setup Guide

## 🚀 Setting Up Your Brand New Supabase Project

Since your Supabase project is brand new with only the profiles table, you need to run all migrations in order:

## Step 1: Enable Required Extensions

First, run this in your Supabase SQL Editor to enable the vector extension:

```sql
-- Enable required extensions for vector search
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
```

## Step 2: Run Migration 001 - Initial Schema

Copy and paste the entire contents of `supabase/migrations/001_initial_schema.sql` into your Supabase SQL Editor:

```sql
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create cep_documents table
CREATE TABLE IF NOT EXISTS cep_documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  content_tsvector tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create cep_embeddings table
CREATE TABLE IF NOT EXISTS cep_embeddings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES cep_documents(id) ON DELETE CASCADE,
  chunk_content TEXT NOT NULL,
  chunk_tsvector tsvector GENERATED ALWAYS AS (to_tsvector('english', chunk_content)) STORED,
  embedding vector(1536) NOT NULL,
  chunk_index INTEGER NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for full text search
CREATE INDEX IF NOT EXISTS cep_documents_content_tsvector_idx ON cep_documents USING GIN (content_tsvector);
CREATE INDEX IF NOT EXISTS cep_embeddings_chunk_tsvector_idx ON cep_embeddings USING GIN (chunk_tsvector);

-- Create index for vector similarity search (using HNSW for better performance)
CREATE INDEX IF NOT EXISTS cep_embeddings_embedding_idx ON cep_embeddings
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- Create index for metadata filtering
CREATE INDEX IF NOT EXISTS cep_documents_metadata_idx ON cep_documents USING GIN (metadata);
CREATE INDEX IF NOT EXISTS cep_embeddings_metadata_idx ON cep_embeddings USING GIN (metadata);

-- Create index for document_id lookups
CREATE INDEX IF NOT EXISTS cep_embeddings_document_id_idx ON cep_embeddings(document_id);

-- Row Level Security: Allow service role to do everything
ALTER TABLE cep_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE cep_embeddings ENABLE ROW LEVEL SECURITY;

-- Policy: Service role can do everything
CREATE POLICY "Service role full access on cep_documents" ON cep_documents
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on cep_embeddings" ON cep_embeddings
  FOR ALL USING (auth.role() = 'service_role');
```

## Step 3: Run Migration 002 - Usage Tracking

Copy and paste the entire contents of `supabase/migrations/002_usage_tracking.sql`:

```sql
-- Usage tracking table for monitoring API usage and implementing shutdown protection
CREATE TABLE IF NOT EXISTS usage_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  metric_type TEXT NOT NULL, -- 'tavily_calls', 'openai_tokens', 'openai_cost'
  period_type TEXT NOT NULL, -- 'daily' or 'monthly'
  period_date DATE NOT NULL, -- YYYY-MM-DD
  count_value NUMERIC NOT NULL DEFAULT 0, -- For counts (tokens, calls)
  cost_value NUMERIC DEFAULT 0, -- For costs (in USD)
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(metric_type, period_type, period_date)
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_usage_tracking_lookup
  ON usage_tracking(metric_type, period_type, period_date);

-- Function to get or create usage record
CREATE OR REPLACE FUNCTION get_or_create_usage(
  p_metric_type TEXT,
  p_period_type TEXT,
  p_period_date DATE
) RETURNS usage_tracking AS $
DECLARE
  v_record usage_tracking;
BEGIN
  -- Try to get existing record
  SELECT * INTO v_record
  FROM usage_tracking
  WHERE metric_type = p_metric_type
    AND period_type = p_period_type
    AND period_date = p_period_date;

  -- Create if doesn't exist
  IF NOT FOUND THEN
    INSERT INTO usage_tracking (metric_type, period_type, period_date, count_value, cost_value)
    VALUES (p_metric_type, p_period_type, p_period_date, 0, 0)
    RETURNING * INTO v_record;
  END IF;

  RETURN v_record;
END;
$ LANGUAGE plpgsql;

-- Function to increment usage
CREATE OR REPLACE FUNCTION increment_usage(
  p_metric_type TEXT,
  p_period_type TEXT,
  p_period_date DATE,
  p_count_delta NUMERIC DEFAULT 0,
  p_cost_delta NUMERIC DEFAULT 0
) RETURNS usage_tracking AS $
DECLARE
  v_record usage_tracking;
BEGIN
  -- Get or create record
  v_record := get_or_create_usage(p_metric_type, p_period_type, p_period_date);

  -- Update with new values
  UPDATE usage_tracking
  SET
    count_value = count_value + p_count_delta,
    cost_value = cost_value + p_cost_delta,
    updated_at = NOW()
  WHERE id = v_record.id
  RETURNING * INTO v_record;

  RETURN v_record;
END;
$ LANGUAGE plpgsql;
```

## Step 4: Run Migration 003 - Content Tagging

Now you can run the content tagging migration. Copy and paste the contents of `supabase/migrations/003_content_tagging.sql`:

```sql
-- Add exam_level column to cep_documents table for content tagging
-- This allows tagging content by certification level without restricting access

-- Add exam_level column to cep_documents table
ALTER TABLE cep_documents 
ADD COLUMN exam_level certification_level;

-- Add exam_level column to cep_embeddings table (for chunk-level tagging)
ALTER TABLE cep_embeddings 
ADD COLUMN exam_level certification_level;

-- Create indexes for efficient filtering by exam level (optional, for future performance)
CREATE INDEX IF NOT EXISTS cep_documents_exam_level_idx ON cep_documents(exam_level);
CREATE INDEX IF NOT EXISTS cep_embeddings_exam_level_idx ON cep_embeddings(exam_level);

-- Add comments for documentation
COMMENT ON COLUMN cep_documents.exam_level IS 'Certification level this document content is targeted for (ECA, Level_2, CEP). NULL means applicable to all levels.';
COMMENT ON COLUMN cep_embeddings.exam_level IS 'Certification level this chunk content is targeted for (ECA, Level_2, CEP). NULL means applicable to all levels.';
```

## Step 5: Create the Search Function

Copy and paste the contents of `supabase/functions/match_embeddings.sql`:

```sql
-- SQL function for vector similarity search with exam level tagging
CREATE OR REPLACE FUNCTION match_embeddings(
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  chunk_content text,
  chunk_index integer,
  metadata jsonb,
  exam_level text,
  similarity float,
  document jsonb
)
LANGUAGE plpgsql
AS $
BEGIN
  RETURN QUERY
  SELECT
    e.id,
    e.document_id,
    e.chunk_content,
    e.chunk_index,
    e.metadata,
    e.exam_level::text,
    1 - (e.embedding <=> query_embedding) AS similarity,
    to_jsonb(d) AS document
  FROM cep_embeddings e
  JOIN cep_documents d ON e.document_id = d.id
  WHERE 1 - (e.embedding <=> query_embedding) > match_threshold
  ORDER BY e.embedding <=> query_embedding
  LIMIT match_count;
END;
$;
```

## ✅ Verification

After running all migrations, your database should have these tables:
- ✅ `profiles` (already exists)
- ✅ `cep_documents` (with `exam_level` column)
- ✅ `cep_embeddings` (with `exam_level` column)
- ✅ `usage_tracking`

And this function:
- ✅ `match_embeddings` (returns exam level information)

## 🚀 Ready to Use!

Once all migrations are complete, you can:

1. **Ingest content with level tagging**:
   ```bash
   npm run ingest ./docs/basic-guide.pdf "Basic Guide" --level=ECA
   npm run ingest ./docs/advanced-tax.pdf "Advanced Tax" --level=CEP
   ```

2. **Search will return level-tagged results** for the AI to use

3. **All users can access all content** (no blocking, just tagging)

Your CEP knowledge management system is now fully set up!