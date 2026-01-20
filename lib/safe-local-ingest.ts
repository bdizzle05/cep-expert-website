import { createClient } from '@supabase/supabase-js'
import { pipeline } from '@xenova/transformers'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { recursiveSplit } from './safe-chunker'
import { config } from 'dotenv'

// Load environment variables
config({ path: '.env.local' })

// 1. CONFIG
const MIN_TEXT_LENGTH = 10; // Skip headers/footers
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// 2. MODEL LOADER (Singleton)
let extractor: any = null;

async function getExtractor() {
  if (!extractor) {
    console.log('🤖 Loading embedding model...');
    extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
    console.log('✅ Model loaded successfully');
  }
  return extractor;
}

export async function safeIngestLocally(filePath: string, title: string, examLevel: string) {
  // Use manual Garbage Collection if available (Node --expose-gc)
  const runGC = () => { 
    if (global.gc) {
      global.gc();
    }
  }

  console.log(`\n🚀 Ingesting: "${title}" [Strategy: Safe Iterative/No Stack Overflow]`)
  
  const pipe = await getExtractor();
  const loadingTask = getDocument(filePath);
  const pdfDocument = await loadingTask.promise;
  const numPages = pdfDocument.numPages;

  // Create Document Record
  const { data: doc, error: docError } = await supabase
    .from('cep_documents')
    .insert({
      title,
      content: `Processed ${numPages} pages via Safe Local Embeddings.`,
      exam_level: examLevel,
      metadata: { 
        total_pages: numPages,
        ingestion_method: 'safe_local_iterative',
        chunk_size: CHUNK_SIZE,
        chunk_overlap: CHUNK_OVERLAP
      }
    })
    .select()
    .single();

  if (docError) {
    throw new Error(`Failed to create document record: ${docError.message}`);
  }

  const documentId = doc!.id;
  let totalChunks = 0;

  console.log(`📄 Processing ${numPages} pages...`);

  // Process Page by Page
  for (let i = 1; i <= numPages; i++) {
    let page = null;
    let pageText = "";
    
    try {
      page = await pdfDocument.getPage(i);
      const textContent = await page.getTextContent();
      
      // Fast join
      pageText = textContent.items.map((item: any) => item.str).join(' ');
      
      // 1. CLEAR PDF MEMORY IMMEDIATELY
      page.cleanup(); 
      page = null; // Detach reference
      
      if (pageText.length < MIN_TEXT_LENGTH) {
        console.log(`   Skipping page ${i} (too short: ${pageText.length} chars)`);
        continue;
      }

      // 2. SAFE CHUNKING (No Recursion)
      const chunks = recursiveSplit(pageText, CHUNK_SIZE, CHUNK_OVERLAP);
      
      if (chunks.length === 0) {
        console.log(`   No chunks created for page ${i}`);
        continue;
      }

      // 3. BATCH EMBEDDING (Promise.all)
      console.log(`   Generating embeddings for ${chunks.length} chunks...`);
      const embeddings = await Promise.all(
        chunks.map(text => pipe(text, { pooling: 'mean', normalize: true }))
      );

      // 4. PREPARE ROWS
      const rows = chunks.map((chunk, idx) => ({
        document_id: documentId,
        chunk_content: chunk,
        chunk_index: totalChunks + idx,
        embedding: Array.from(embeddings[idx].data),
        exam_level: examLevel,
        metadata: { 
          page: i,
          chunk_length: chunk.length,
          embedding_model: 'all-MiniLM-L6-v2',
          processing_method: 'safe_iterative'
        }
      }));

      // 5. INSERT
      const { error: insertError } = await supabase
        .from('cep_embeddings')
        .insert(rows);
        
      if (insertError) {
        throw new Error(`Database insertion failed for page ${i}: ${insertError.message}`);
      }

      totalChunks += chunks.length;
      process.stdout.write(`\r   PAGE ${i}/${numPages} | Chunks: ${chunks.length} | Total: ${totalChunks}`);

      // 6. FORCE MEMORY CLEANUP
      rows.length = 0; 
      chunks.length = 0;
      runGC(); // Hint to V8 to clear the heap
      
    } catch (err: any) {
      console.error(`\n   ❌ Error Page ${i}: ${err.message}`);
      // Continue processing other pages instead of failing completely
      continue;
    }
  }

  // Final cleanup
  await pdfDocument.destroy();
  runGC();

  console.log(`\n✅ SAFE INGESTION COMPLETE!`);
  console.log(`📊 Results:`);
  console.log(`   - Document: ${title}`);
  console.log(`   - Pages processed: ${numPages}`);
  console.log(`   - Total chunks: ${totalChunks}`);
  console.log(`   - Method: Safe Iterative (No Stack Overflow)`);
  
  return {
    success: true,
    documentId,
    totalChunks,
    pagesProcessed: numPages
  };
}

/**
 * Batch process multiple documents safely
 */
export async function safeIngestMultipleDocuments(
  documents: Array<{ filePath: string; title: string; examLevel: string }>
) {
  console.log(`\n🚀 Starting Safe Batch Ingestion of ${documents.length} documents`);
  
  const results = [];
  let totalChunks = 0;
  let successCount = 0;
  
  for (let i = 0; i < documents.length; i++) {
    const doc = documents[i];
    console.log(`\n📄 Processing ${i + 1}/${documents.length}: ${doc.title}`);
    
    try {
      const result = await safeIngestLocally(doc.filePath, doc.title, doc.examLevel);
      results.push(result);
      totalChunks += result.totalChunks;
      successCount++;
      
      console.log(`✅ Success: ${result.totalChunks} chunks created`);
      
      // Small delay between documents to prevent overwhelming the system
      if (i < documents.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
      
    } catch (error) {
      console.error(`❌ Failed to process ${doc.title}:`, error);
      results.push({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        title: doc.title
      });
    }
  }
  
  console.log(`\n🎉 BATCH INGESTION COMPLETE!`);
  console.log(`📊 Summary:`);
  console.log(`   - Documents processed: ${successCount}/${documents.length}`);
  console.log(`   - Total chunks created: ${totalChunks}`);
  console.log(`   - Success rate: ${Math.round((successCount / documents.length) * 100)}%`);
  
  return {
    results,
    totalDocuments: documents.length,
    successCount,
    totalChunks
  };
}