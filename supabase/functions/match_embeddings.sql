-- SQL function for vector similarity search with exam level tagging and batch document support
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
AS $$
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
    -- Prioritize batch sections over parent documents for better search results
    AND (d.metadata->>'is_batch_parent' IS NULL OR d.metadata->>'is_batch_parent' = 'false')
  ORDER BY e.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;