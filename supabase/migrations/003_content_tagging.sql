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