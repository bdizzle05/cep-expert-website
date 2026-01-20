// Simplified chunking using character count (approx 4 chars per token)
// For more accurate token counting, you could add tiktoken package later
const CHUNK_SIZE = 2000 // characters (approx 500 tokens at 4 chars/token) - reduced for safety
const CHUNK_OVERLAP = 200 // characters (approx 50 tokens)

import { recursiveSplit } from './safe-chunker';

/**
 * Smart chunking that preserves table boundaries and section headers
 */
export interface Chunk {
  content: string
  startIndex: number
  endIndex: number
  metadata?: {
    page_number?: number
    section_header?: string
  }
}

export function chunkDocument(
  text: string,
  metadata?: { page_number?: number; section_header?: string }
): Chunk[] {
  try {
    return chunkDocumentInternal(text, metadata);
  } catch (error) {
    console.warn('⚠️  Standard chunker failed, falling back to safe iterative chunker:', error);
    // Fallback to safe chunker
    const safeChunks = recursiveSplit(text, CHUNK_SIZE, CHUNK_OVERLAP);
    return safeChunks.map((content, index) => ({
      content,
      startIndex: index * (CHUNK_SIZE - CHUNK_OVERLAP),
      endIndex: index * (CHUNK_SIZE - CHUNK_OVERLAP) + content.length,
      metadata
    }));
  }
}

function chunkDocumentInternal(
  text: string,
  metadata?: { page_number?: number; section_header?: string }
): Chunk[] {
  const chunks: Chunk[] = []
  
  // Clean up the text first
  const cleanText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  
  // Try multiple splitting strategies
  let paragraphs = cleanText.split(/\n\s*\n/).filter(p => p.trim())
  
  // If we don't get good paragraph splits, try other delimiters
  if (paragraphs.length < 3) {
    paragraphs = cleanText.split(/\n/).filter(p => p.trim())
  }
  
  // If still too few splits, force split by sentences
  if (paragraphs.length < 5) {
    paragraphs = cleanText.split(/[.!?]+\s+/).filter(p => p.trim())
  }

  let currentChunk = ''
  let currentStart = 0

  for (let i = 0; i < paragraphs.length; i++) {
    const paragraph = paragraphs[i].trim()
    if (!paragraph) continue

    // Check if this paragraph is a table (contains multiple | characters or tabs)
    const isTable = paragraph.includes('|') && paragraph.split('|').length > 4

    // Don't split tables, but if current chunk + table exceeds limit, save current chunk first
    if (isTable && currentChunk.length > 0 && (currentChunk.length + paragraph.length) > CHUNK_SIZE) {
      // Save current chunk before table
      chunks.push({
        content: currentChunk.trim(),
        startIndex: currentStart,
        endIndex: currentStart + currentChunk.length,
        metadata,
      })
      
      // Start new chunk with table
      currentChunk = paragraph
      currentStart = chunks.length > 0 ? chunks[chunks.length - 1].endIndex : 0
      continue
    }

    // Check if adding this paragraph would exceed chunk size
    const potentialLength = currentChunk.length + (currentChunk ? 2 : 0) + paragraph.length
    
    if (potentialLength > CHUNK_SIZE && currentChunk.trim()) {
      // Save current chunk
      chunks.push({
        content: currentChunk.trim(),
        startIndex: currentStart,
        endIndex: currentStart + currentChunk.length,
        metadata,
      })

      // Start new chunk with overlap
      const overlapText = getOverlapText(currentChunk, CHUNK_OVERLAP)
      currentChunk = overlapText + (overlapText ? '\n\n' : '') + paragraph
      currentStart = chunks.length > 0 ? chunks[chunks.length - 1].endIndex - overlapText.length : 0
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + paragraph
    }
  }

  // Add final chunk
  if (currentChunk.trim()) {
    chunks.push({
      content: currentChunk.trim(),
      startIndex: currentStart,
      endIndex: currentStart + currentChunk.length,
      metadata,
    })
  }

  // If we still have chunks that are too large, force split them
  const finalChunks: Chunk[] = []
  for (const chunk of chunks) {
    if (chunk.content.length <= CHUNK_SIZE) {
      finalChunks.push(chunk)
    } else {
      // Force split large chunks
      const forceSplit = forceSplitChunk(chunk.content, CHUNK_SIZE, CHUNK_OVERLAP, metadata)
      finalChunks.push(...forceSplit)
    }
  }

  return finalChunks.length > 0 ? finalChunks : [{ 
    content: text.slice(0, CHUNK_SIZE), 
    startIndex: 0, 
    endIndex: Math.min(CHUNK_SIZE, text.length),
    metadata 
  }]
}

function forceSplitChunk(text: string, chunkSize: number, overlap: number, metadata?: any): Chunk[] {
  const chunks: Chunk[] = []
  let start = 0
  
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length)
    const content = text.slice(start, end)
    
    chunks.push({
      content: content.trim(),
      startIndex: start,
      endIndex: end,
      metadata,
    })
    
    start = end - overlap
    if (start >= text.length) break
  }
  
  return chunks
}

function getOverlapText(text: string, overlapChars: number): string {
  if (text.length <= overlapChars) return text
  
  // Try to find a good break point (sentence or paragraph end)
  const candidate = text.slice(-overlapChars)
  const sentenceEnd = candidate.lastIndexOf('.')
  const paragraphEnd = candidate.lastIndexOf('\n')
  
  if (sentenceEnd > overlapChars / 2) {
    return text.slice(-(overlapChars - sentenceEnd + candidate.length))
  } else if (paragraphEnd > overlapChars / 2) {
    return text.slice(-(overlapChars - paragraphEnd + candidate.length))
  }
  
  return candidate
}

