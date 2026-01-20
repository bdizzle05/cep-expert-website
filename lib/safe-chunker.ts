/**
 * SAFE ITERATIVE SPLITTER
 * Splits text by hierarchy (Paragraph -> Sentence -> Word) without recursion.
 * Guaranteed to never Stack Overflow.
 */
export function recursiveSplit(text: string, chunkSize: number = 1000, chunkOverlap: number = 200): string[] {
  if (!text || text.length === 0) return [];
  if (text.length <= chunkSize) return [text];

  const chunks: string[] = [];
  let startIndex = 0;

  while (startIndex < text.length) {
    let endIndex = startIndex + chunkSize;

    // If we are at the end, just take the rest
    if (endIndex >= text.length) {
      chunks.push(text.slice(startIndex));
      break;
    }

    // --- SMART BREAK POINT SEARCH ---
    // Look for a break point within the last 20% of the chunk to avoid cutting words
    const searchWindowStart = Math.max(startIndex, endIndex - (chunkSize * 0.2));
    const sliceToSearch = text.slice(searchWindowStart, endIndex);

    // Priorities for breaking:
    // 1. Double Newline (Paragraph)
    // 2. Period + Space (Sentence)
    // 3. Newline (Line)
    // 4. Space (Word)
    let splitIndex = -1;
    const separators = ["\n\n", ". ", "\n", " "];

    for (const sep of separators) {
      const lastSepIndex = sliceToSearch.lastIndexOf(sep);
      if (lastSepIndex !== -1) {
        // Adjust relative index to absolute index
        // + sep.length to include the punctuation in the current chunk (mostly)
        splitIndex = searchWindowStart + lastSepIndex + sep.length;
        break;
      }
    }

    // If no separator found (e.g. giant block of base64), force split at limit
    if (splitIndex === -1) {
      splitIndex = endIndex;
    }

    // Add the chunk
    const chunk = text.slice(startIndex, splitIndex).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    // Move start pointer, respecting overlap
    // Ensure we always move forward at least 1 char to prevent infinite loops
    const nextStart = Math.max(startIndex + 1, splitIndex - chunkOverlap);
    startIndex = nextStart;
  }

  return chunks;
}

/**
 * Enhanced chunking interface that matches your existing chunker API
 */
export interface SafeChunk {
  content: string;
  startIndex: number;
  endIndex: number;
  metadata?: {
    page_number?: number;
    section_header?: string;
  };
}

export function safeChunkDocument(
  text: string,
  chunkSize: number = 1000,
  chunkOverlap: number = 200,
  metadata?: { page_number?: number; section_header?: string }
): SafeChunk[] {
  // Use the safe recursive splitter
  const textChunks = recursiveSplit(text, chunkSize, chunkOverlap);
  
  // Convert to the expected format with indices
  const chunks: SafeChunk[] = [];
  let currentIndex = 0;
  
  for (const chunk of textChunks) {
    const startIndex = currentIndex;
    const endIndex = startIndex + chunk.length;
    
    chunks.push({
      content: chunk,
      startIndex,
      endIndex,
      metadata
    });
    
    currentIndex = endIndex;
  }
  
  return chunks;
}