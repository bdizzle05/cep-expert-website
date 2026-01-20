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

