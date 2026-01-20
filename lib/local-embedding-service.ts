import { pipeline, env } from '@xenova/transformers';

// Configure Transformers.js to use local cache
env.cacheDir = process.env.LOCAL_EMBEDDING_CACHE_DIR || './models/cache';

export interface EmbeddingResult {
  embedding: number[];
  dimensions: number;
  processingTime: number;
}

export interface ModelInfo {
  name: string;
  dimensions: number;
  maxTokens: number;
  version: string;
}

export class LocalEmbeddingService {
  private model: any = null;
  private modelName: string;
  private batchSize: number;
  private maxMemoryMB: number;
  private isInitialized: boolean = false;

  constructor() {
    this.modelName = process.env.LOCAL_EMBEDDING_MODEL || 'Xenova/all-MiniLM-L6-v2';
    this.batchSize = parseInt(process.env.LOCAL_EMBEDDING_BATCH_SIZE || '50');
    this.maxMemoryMB = parseInt(process.env.LOCAL_EMBEDDING_MAX_MEMORY_MB || '2048');
  }

  /**
   * Initialize the embedding model (lazy loading)
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      console.log(`Loading local embedding model: ${this.modelName}`);
      const startTime = Date.now();
      
      this.model = await pipeline('feature-extraction', this.modelName, {
        quantized: true, // Use quantized model for better performance
      });
      
      const loadTime = Date.now() - startTime;
      console.log(`Model loaded successfully in ${loadTime}ms`);
      
      this.isInitialized = true;
    } catch (error) {
      console.error('Failed to initialize embedding model:', error);
      throw new Error(`Failed to load embedding model: ${error}`);
    }
  }

  /**
   * Generate embedding for a single text
   */
  async generateEmbedding(text: string): Promise<EmbeddingResult> {
    await this.initialize();
    
    const startTime = Date.now();
    
    try {
      // Generate embedding
      const output = await this.model(text, { pooling: 'mean', normalize: true });
      const embedding = Array.from(output.data);
      
      const processingTime = Date.now() - startTime;
      
      return {
        embedding,
        dimensions: embedding.length,
        processingTime
      };
    } catch (error) {
      console.error('Failed to generate embedding:', error);
      throw new Error(`Embedding generation failed: ${error}`);
    }
  }

  /**
   * Generate embeddings for multiple texts (batch processing)
   */
  async generateBatchEmbeddings(texts: string[]): Promise<EmbeddingResult[]> {
    await this.initialize();
    
    const results: EmbeddingResult[] = [];
    const batches = this.createBatches(texts, this.batchSize);
    
    console.log(`Processing ${texts.length} texts in ${batches.length} batches`);
    
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      console.log(`Processing batch ${i + 1}/${batches.length} (${batch.length} texts)`);
      
      const batchStartTime = Date.now();
      
      try {
        // Process batch
        const batchResults = await Promise.all(
          batch.map(async (text) => {
            const output = await this.model(text, { pooling: 'mean', normalize: true });
            const embedding = Array.from(output.data);
            return {
              embedding,
              dimensions: embedding.length,
              processingTime: 0 // Individual timing not tracked in batch mode
            };
          })
        );
        
        const batchProcessingTime = Date.now() - batchStartTime;
        console.log(`Batch ${i + 1} completed in ${batchProcessingTime}ms`);
        
        // Update processing times
        batchResults.forEach(result => {
          result.processingTime = batchProcessingTime / batch.length;
        });
        
        results.push(...batchResults);
        
        // Memory management: force garbage collection between batches
        if (global.gc) {
          global.gc();
        }
        
      } catch (error) {
        console.error(`Failed to process batch ${i + 1}:`, error);
        throw new Error(`Batch processing failed: ${error}`);
      }
    }
    
    return results;
  }

  /**
   * Get model information
   */
  getModelInfo(): ModelInfo {
    return {
      name: this.modelName,
      dimensions: 384, // all-MiniLM-L6-v2 produces 384-dimensional embeddings
      maxTokens: 512,  // Model's maximum token limit
      version: '1.0.0'
    };
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    if (this.model) {
      // Transformers.js doesn't require explicit cleanup
      this.model = null;
      this.isInitialized = false;
      console.log('Local embedding service cleaned up');
    }
  }

  /**
   * Create batches from array of texts
   */
  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }

  /**
   * Check if service is initialized
   */
  isReady(): boolean {
    return this.isInitialized;
  }

  /**
   * Get current memory usage estimate
   */
  getMemoryUsage(): { used: number; limit: number } {
    const used = process.memoryUsage();
    return {
      used: Math.round(used.heapUsed / 1024 / 1024), // MB
      limit: this.maxMemoryMB
    };
  }
}

// Export singleton instance
export const localEmbeddingService = new LocalEmbeddingService();