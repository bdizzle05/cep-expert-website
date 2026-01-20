-- Updated match_embeddings function for 384-dimensional local embeddings
-- This replaces the OpenAI version to work with all-MiniLM-L6-v2 embeddings

-- First, drop the existing function to avoid conflicts
DROP FUNCTION IF EXISTS match_embeddings(vector, float, int);

-- Create the new function for 384-dimensional vectors
CREATE OR REPLACE FUNCTION match_embeddings(
  query_embedding vector(384),
  match_threshold float DEFAULT 0.78,
  match_count int DEFAULT 10,
  filter_exam_level text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  chunk_content text,
  chunk_index int,
  exam_level text,
  metadata jsonb,
  similarity float,
  document jsonb
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    e.id,
    e.document_id,
    e.chunk_content,
    e.chunk_index,
    e.exam_level,
    e.metadata,
    1 - (e.embedding <=> query_embedding) AS similarity,
    to_jsonb(d) AS document
  FROM cep_embeddings e
  JOIN cep_documents d ON e.document_id = d.id
  WHERE 
    (filter_exam_level IS NULL OR e.exam_level = filter_exam_level)
    AND 1 - (e.embedding <=> query_embedding) > match_threshold
    -- Prioritize batch sections over parent documents for better search results
    AND (d.metadata->>'is_batch_parent' IS NULL OR d.metadata->>'is_batch_parent' = 'false')
  ORDER BY e.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Create a helper function for backward compatibility (if needed)
CREATE OR REPLACE FUNCTION match_embeddings_local(
  query_embedding vector(384),
  match_threshold float DEFAULT 0.78,
  match_count int DEFAULT 10,
  filter_exam_level text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  chunk_content text,
  chunk_index int,
  exam_level text,
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    cep_embeddings.id,
    cep_embeddings.document_id,
    cep_embeddings.chunk_content,
    cep_embeddings.chunk_index,
    cep_embeddings.exam_level,
    cep_embeddings.metadata,
    1 - (cep_embeddings.embedding <=> query_embedding) AS similarity
  FROM cep_embeddings
  WHERE 
    (filter_exam_level IS NULL OR cep_embeddings.exam_level = filter_exam_level)
    AND 1 - (cep_embeddings.embedding <=> query_embedding) > match_threshold
  ORDER BY cep_embeddings.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Add comments
COMMENT ON FUNCTION match_embeddings IS 'Find similar embeddings using 384-dimensional local embeddings from all-MiniLM-L6-v2';
COMMENT ON FUNCTION match_embeddings_local IS 'Helper function for local embeddings similarity search';