import { NextRequest } from 'next/server'
import { ingestDocument } from '@/lib/ingest'
import * as fs from 'fs/promises'
import * as path from 'path'
import * as os from 'os'

const MAX_FILE_SIZE_MB = parseInt(process.env.MAX_UPLOAD_SIZE_MB || '10', 10)
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024
const ALLOWED_FILE_TYPES = ['.pdf', '.txt', '.md']
const ALLOWED_MIME_TYPES = ['application/pdf', 'text/plain', 'text/markdown']

/**
 * Sanitize filename to prevent directory traversal and other security issues
 */
function sanitizeFilename(filename: string): string {
  return path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_')
}

/**
 * Validate file type
 */
function isValidFileType(filename: string, mimeType?: string): boolean {
  const ext = path.extname(filename).toLowerCase()
  if (!ALLOWED_FILE_TYPES.includes(ext)) {
    return false
  }

  // Also check MIME type if provided
  if (mimeType && !ALLOWED_MIME_TYPES.includes(mimeType)) {
    return false
  }

  return true
}

export async function POST(req: NextRequest) {
  let tempFilePath: string | null = null

  try {
    const formData = await req.formData()
    const file = formData.get('file') as File
    const title = formData.get('title') as string | null
    const sourceUrl = formData.get('source_url') as string | null
    const documentType = formData.get('document_type') as string | null
    const publicationDate = formData.get('publication_date') as string | null
    const examLevel = formData.get('exam_level') as string | null

    // Validate required fields
    if (!file || !title) {
      return Response.json(
        { error: 'File and title are required' },
        { status: 400 }
      )
    }

    // Validate file type
    if (!isValidFileType(file.name, file.type)) {
      return Response.json(
        { error: `Invalid file type. Allowed types: ${ALLOWED_FILE_TYPES.join(', ')}` },
        { status: 400 }
      )
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return Response.json(
        { error: `File size exceeds maximum allowed size of ${MAX_FILE_SIZE_MB}MB` },
        { status: 400 }
      )
    }

    // Sanitize filename
    const sanitizedFilename = sanitizeFilename(file.name)

    // Create temporary file
    const tempDir = os.tmpdir()
    tempFilePath = path.join(tempDir, `upload_${Date.now()}_${sanitizedFilename}`)

    // Save file to temp location
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    await fs.writeFile(tempFilePath, buffer)

    // Prepare metadata
    const metadata: any = {}
    if (sourceUrl) metadata.source_url = sourceUrl
    if (documentType) metadata.document_type = documentType
    if (publicationDate) metadata.publication_date = publicationDate

    // Validate exam level if provided
    if (examLevel && !['ECA', 'Level_2', 'CEP'].includes(examLevel)) {
      return Response.json(
        { error: 'Invalid exam level. Must be one of: ECA, Level_2, CEP' },
        { status: 400 }
      )
    }

    // Process and ingest document
    await ingestDocument(tempFilePath, title, metadata, examLevel)

    return Response.json({
      success: true,
      message: 'Document uploaded and processed successfully',
      title,
    })
  } catch (error: any) {
    console.error('Ingest API error:', error)
    return Response.json(
      { error: error.message || 'An error occurred during document processing' },
      { status: 500 }
    )
  } finally {
    // Cleanup temp file
    if (tempFilePath) {
      try {
        await fs.unlink(tempFilePath)
      } catch (cleanupError) {
        console.error('Failed to cleanup temp file:', cleanupError)
      }
    }
  }
}

