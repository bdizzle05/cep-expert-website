// Note: LlamaIndex imports may vary based on version
// Adjust imports based on your installed version
// Alternative: Use @llamaindex/cloud if available
import { Document } from 'llamaindex'

// For LlamaParse, we'll use the API directly
// The exact import path may vary - check llamaindex documentation for your version

/**
 * Process PDF files using LlamaParse API
 * Preserves table structure for CEP documents
 */
export async function processPDF(filePath: string): Promise<string> {
  const apiKey = process.env.LLAMA_CLOUD_API_KEY

  if (!apiKey) {
    throw new Error('LLAMA_CLOUD_API_KEY is not set')
  }

  // Read file
  const fs = await import('fs/promises')
  const fileBuffer = await fs.readFile(filePath)
  
  // Create FormData for file upload
  const formData = new FormData()
  const fileName = filePath.split('/').pop() || 'document.pdf'
  
  // Create a File object from the buffer
  const file = new File([fileBuffer], fileName, { type: 'application/pdf' })
  formData.append('file', file)
  formData.append('parsing_instruction', 'Parse this document preserving table structure and formatting. Convert tables to markdown format.')

  try {
    // Call LlamaParse API with proper file upload
    const response = await fetch('https://api.cloud.llamaindex.ai/api/parsing/upload', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
      body: formData,
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('LlamaParse API error:', errorText)
      throw new Error(`LlamaParse API error: ${errorText}`)
    }

    const result = await response.json()
    console.log('LlamaParse response:', result)

    // Handle different response formats
    if (result.text) {
      return result.text
    } else if (result.id && result.status === 'PENDING') {
      // If it's a job-based response, we need to poll for completion
      console.log('LlamaParse job created:', result.id)
      return await pollForJobCompletion(result.id, apiKey)
    } else if (result.job_id) {
      // Alternative job ID format
      console.log('LlamaParse job created:', result.job_id)
      return await pollForJobCompletion(result.job_id, apiKey)
    } else {
      throw new Error('Unexpected LlamaParse response format')
    }
  } catch (error: any) {
    console.error('PDF processing error:', error)
    // Fallback: return a simple text extraction message
    throw new Error(`Failed to process PDF: ${error.message}`)
  }
}

/**
 * Poll for LlamaParse job completion
 */
async function pollForJobCompletion(jobId: string, apiKey: string): Promise<string> {
  const maxAttempts = 30 // 5 minutes max (10 second intervals)
  let attempts = 0

  console.log(`Polling for job completion: ${jobId}`)

  while (attempts < maxAttempts) {
    try {
      const response = await fetch(`https://api.cloud.llamaindex.ai/api/parsing/job/${jobId}`, {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
        },
      })

      if (!response.ok) {
        throw new Error(`Job status check failed: ${response.statusText}`)
      }

      const result = await response.json()
      console.log(`Job ${jobId} status:`, result.status)

      if (result.status === 'SUCCESS') {
        // Now fetch the actual result content
        const resultResponse = await fetch(`https://api.cloud.llamaindex.ai/api/parsing/job/${jobId}/result/markdown`, {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
          },
        })

        if (resultResponse.ok) {
          const content = await resultResponse.text()
          if (content && content.trim()) {
            return content
          }
        }

        // Fallback: try JSON result endpoint
        const jsonResponse = await fetch(`https://api.cloud.llamaindex.ai/api/parsing/job/${jobId}/result/json`, {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
          },
        })

        if (jsonResponse.ok) {
          const jsonResult = await jsonResponse.json()
          if (jsonResult.text) {
            return jsonResult.text
          } else if (jsonResult.markdown) {
            return jsonResult.markdown
          }
        }

        throw new Error('PDF processed successfully but no content could be retrieved')
      } else if (result.status === 'ERROR') {
        throw new Error(`LlamaParse job failed: ${result.error_message || result.error || 'Unknown error'}`)
      }

      // Wait 10 seconds before next poll
      console.log(`Waiting 10 seconds before next poll (attempt ${attempts + 1}/${maxAttempts})...`)
      await new Promise(resolve => setTimeout(resolve, 10000))
      attempts++
    } catch (error) {
      console.error('Error polling job status:', error)
      attempts++
      await new Promise(resolve => setTimeout(resolve, 10000))
    }
  }

  throw new Error('LlamaParse job timed out after 5 minutes')
}

/**
 * Extract metadata from file path or document
 */
export function extractMetadata(filePath: string, content: string): {
  source_url?: string
  document_type?: string
  publication_date?: string
} {
  const metadata: any = {}

  // Extract document type from filename
  if (filePath.toLowerCase().includes('irs')) {
    metadata.document_type = 'IRS Publication'
  } else if (filePath.toLowerCase().includes('sec')) {
    metadata.document_type = 'SEC Guidance'
  } else if (filePath.toLowerCase().includes('cep')) {
    metadata.document_type = 'CEP Study Material'
  }

  // Try to extract publication date from content
  const dateMatch = content.match(/\b(19|20)\d{2}[-\/]\d{1,2}[-\/]\d{1,2}\b/)
  if (dateMatch) {
    metadata.publication_date = dateMatch[0]
  }

  return metadata
}

