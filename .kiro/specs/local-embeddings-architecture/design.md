# Local Embeddings Architecture - Design Document

## Architecture Overview

This design implements a complete pivot from OpenAI embeddings to local embeddings using Transformers.js with the all-MiniLM-L6-v2 model. The architecture eliminates external API dependencies while achieving 100x performance improvement.

## System Architecture

### High-Level Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Document      │    │   Local          │    │   Supabase      │
│   Ingestion     │───▶│   Embedding      │───▶│   Vector DB     │
│   Pipeline      │    │   Engine         │    │   (384-dim)     │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                       │                       │
         │              ┌──────────────────┐             │
         │              │  Transformers.js │             │
         │              │  + ONNX Runtime  │             │
         │              │  + all-MiniLM    │             │
         │              └──────────────────┘             │
         │                                               │
         └───────────────────────────────────────────────┘
                        Search & Retrieval
```

### Component Architecture

#### 1. Local Embedding Engine
- **Technology**: Transformers.js with ONNX Runtime
- **Model**: all-MiniLM-L6-v2 (384 dimensions)
- **Runtime**: Node.js server-side processing
- **Performance**: Batch processing with memory management

#### 2. Database Schema Changes
- **Vector Dimensions**: 384 (down from 1536)
- **Index Type**: HNSW for cosine similarity
- **Migration Strategy**: Drop and recreate with data preservation
- **Compatibility**: Maintain existing API contracts

#### 3. Ingestion Pipeline Redesign
- **Chunking**: Maintain existing text chunking logic
- **Embedding**: Replace OpenAI calls with local generation
- **Batching**: Process multiple chunks simultaneously
- **Error Handling**: Robust local processing error management

## Technical Implementation

### 1. Local Embedding Service

```typescript
interface LocalEmbeddingService {
  initialize(): Promise<void>;
  generateEmbedding(text: string): Promise<number[]>;
  generateBatchEmbeddings(texts: string[]): Promise<number[][]>;
  cleanup(): Promise<void>;
}
```

**Key Features:**
- Lazy model loading for faster startup
- Batch processing for optimal performance
- Memory management for large document sets
- Error recovery and retry logic

### 2. Database Schema Migration

```sql
-- New schema for 384-dimensional vectors
CREATE TABLE cep_embeddings_new (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid REFERENCES cep_documents(id) ON DELETE CASCADE,
  chunk_content text,
  chunk_index integer,
  embedding vector(384), -- Changed from 1536
  exam_level text,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

-- HNSW index for fast similarity search
CREATE INDEX ON cep_embeddings_new 
USING hnsw (embedding vector_cosine_ops);
```

### 3. Ingestion Pipeline Architecture

```typescript
class LocalIngestionPipeline {
  private embeddingService: LocalEmbeddingService;
  private batchSize: number = 50;
  
  async processDocument(document: Document): Promise<void> {
    const chunks = await this.chunkDocument(document);
    const batches = this.createBatches(chunks, this.batchSize);
    
    for (const batch of batches) {
      const embeddings = await this.embeddingService
        .generateBatchEmbeddings(batch.map(c => c.content));
      await this.storeBatchEmbeddings(batch, embeddings);
    }
  }
}
```

## Performance Optimizations

### 1. Batch Processing Strategy
- **Batch Size**: 50 chunks per batch for optimal memory usage
- **Parallel Processing**: Multiple batches in parallel where memory allows
- **Memory Management**: Garbage collection between batches
- **Progress Tracking**: Real-time progress reporting

### 2. Model Loading Optimization
- **Lazy Loading**: Load model only when first needed
- **Model Caching**: Keep model in memory between requests
- **Warm-up Strategy**: Pre-load model during application startup
- **Resource Monitoring**: Track memory and CPU usage

### 3. Database Optimization
- **Bulk Inserts**: Use batch inserts for multiple embeddings
- **Index Strategy**: Optimize HNSW index parameters
- **Connection Pooling**: Efficient database connection management
- **Query Optimization**: Optimized similarity search queries

## Migration Strategy

### Phase 1: Infrastructure Setup
1. Install Transformers.js and dependencies
2. Create new database schema
3. Implement local embedding service
4. Add configuration management

### Phase 2: Pipeline Integration
1. Update ingestion pipeline to use local embeddings
2. Implement batch processing logic
3. Add error handling and monitoring
4. Create migration utilities

### Phase 3: Data Migration
1. Create backup of existing embeddings
2. Re-process all documents with local embeddings
3. Update search functionality
4. Validate search quality

### Phase 4: Cleanup and Optimization
1. Remove OpenAI dependencies
2. Optimize performance based on real usage
3. Clean up old database schema
4. Update documentation

## API Design

### Embedding Service API

```typescript
// Core embedding generation
interface EmbeddingAPI {
  embed(text: string): Promise<EmbeddingResult>;
  embedBatch(texts: string[]): Promise<EmbeddingResult[]>;
  getModelInfo(): ModelInfo;
}

interface EmbeddingResult {
  embedding: number[];
  dimensions: number;
  processingTime: number;
}

interface ModelInfo {
  name: string;
  dimensions: number;
  maxTokens: number;
  version: string;
}
```

### Migration API

```typescript
interface MigrationAPI {
  migrateSchema(): Promise<MigrationResult>;
  reprocessDocuments(documentIds?: string[]): Promise<void>;
  validateMigration(): Promise<ValidationResult>;
  rollback(): Promise<void>;
}
```

## Configuration Management

### Environment Variables
```typescript
interface LocalEmbeddingConfig {
  MODEL_NAME: string; // 'sentence-transformers/all-MiniLM-L6-v2'
  MODEL_CACHE_DIR: string; // './models'
  BATCH_SIZE: number; // 50
  MAX_MEMORY_MB: number; // 2048
  ENABLE_GPU: boolean; // false (CPU-only for now)
}
```

### Runtime Configuration
- Model download and caching strategy
- Memory usage limits and monitoring
- Batch processing parameters
- Error handling and retry policies

## Error Handling Strategy

### Model Loading Errors
- Automatic model download on first use
- Fallback to cached model if download fails
- Clear error messages for missing dependencies
- Graceful degradation options

### Processing Errors
- Retry logic for transient failures
- Batch splitting for memory errors
- Progress preservation during failures
- Detailed error logging and monitoring

### Migration Errors
- Rollback capabilities at each migration step
- Data integrity validation
- Backup and restore procedures
- Safe failure modes

## Monitoring and Observability

### Performance Metrics
- Embedding generation time per batch
- Memory usage during processing
- CPU utilization patterns
- Database operation performance

### Quality Metrics
- Search relevance comparison (before/after)
- Embedding similarity distributions
- Query response times
- User satisfaction metrics

### Operational Metrics
- System uptime and availability
- Error rates and types
- Resource utilization trends
- Migration progress tracking

## Security Considerations

### Data Privacy
- All processing happens locally (no external API calls)
- No data leaves the application server
- Model files stored securely
- Embedding data encrypted at rest

### Access Control
- Maintain existing authentication/authorization
- Secure model file access
- Protected migration endpoints
- Audit logging for sensitive operations

## Testing Strategy

### Unit Testing
- Embedding service functionality
- Batch processing logic
- Error handling scenarios
- Configuration management

### Integration Testing
- End-to-end ingestion pipeline
- Database migration procedures
- Search quality validation
- Performance benchmarking

### Load Testing
- Large document processing
- Concurrent user scenarios
- Memory usage under load
- System stability over time

## Deployment Strategy

### Development Environment
- Local model caching
- Development-specific configurations
- Testing utilities and mocks
- Performance profiling tools

### Production Environment
- Optimized model loading
- Production monitoring
- Backup and recovery procedures
- Rollback capabilities

## Success Criteria

### Performance Targets
- 95% reduction in ingestion time
- Sub-200ms search response times
- 99.9% system availability
- Zero external API dependencies

### Quality Targets
- 90% search relevance compared to OpenAI
- No degradation in user experience
- Successful migration of all existing data
- Stable memory usage patterns

## Risk Mitigation

### Technical Risks
- **Model Quality**: Comprehensive testing with real data
- **Performance**: Benchmarking and optimization
- **Migration**: Staged rollout with rollback options
- **Compatibility**: Thorough integration testing

### Operational Risks
- **Downtime**: Blue-green deployment strategy
- **Data Loss**: Multiple backup strategies
- **Resource Usage**: Monitoring and alerting
- **User Impact**: Gradual rollout and feedback collection