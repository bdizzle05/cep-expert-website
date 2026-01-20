import { NextRequest } from 'next/server'
import { openai, CHAT_MODEL } from '@/lib/openai'
import { enhancedSearch, buildEnhancedContext, buildContext } from '@/lib/rag'
import { supabase } from '@/lib/supabase'
import { checkAllLimits, getMaintenanceMessage } from '@/lib/usage-limits'
import { incrementUsage } from '@/lib/usage-tracker'

// Force Node.js runtime for @xenova/transformers compatibility
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SYSTEM_PROMPT = `You are a Certified Equity Professional (CEP) expert assistant. Your role is to provide accurate, detailed information about equity compensation, stock options, restricted stock units (RSUs), incentive stock options (ISOs), non-qualified stock options (NSOs), Section 83(b) elections, tax treatment, vesting schedules, and related topics.

Guidelines:
- Provide accurate, professional advice based on the provided context
- Cite specific sources when referencing documents (include page numbers, section headers)
- If the context doesn't contain enough information, say so rather than guessing
- Use clear, professional language appropriate for equity compensation professionals
- Focus on accuracy - this is legal and financial information that affects real decisions`

export async function POST(req: NextRequest) {
  try {
    // Check usage limits before processing
    const limitError = await checkAllLimits()
    if (limitError) {
      return Response.json(
        {
          error: 'Service Temporarily Unavailable',
          message: getMaintenanceMessage(limitError),
          status: 'maintenance',
        },
        { status: 503 }
      )
    }

    const { message } = await req.json()

    if (!message || typeof message !== 'string') {
      return Response.json({ error: 'Message is required' }, { status: 400 })
    }

    // Perform enhanced search (KB + web)
    const { kbResults, webResults } = await enhancedSearch(message, 5, true)

    // Track Tavily API call (if web search was performed)
    if (webResults.length > 0) {
      await incrementUsage('tavily_calls', 'monthly', 1, 0).catch(err =>
        console.error('Failed to track Tavily usage:', err)
      )
    }

    // Build context from both KB and web results
    const context = buildEnhancedContext(kbResults, webResults)

    // Extract citations from both KB and web results
    const kbCitations = kbResults.map((result: any) => {
      const doc = result.document || {}
      const metadata = result.metadata || {}
      const docMetadata = doc.metadata || {}

      return {
        title: doc.title,
        source_url: docMetadata.source_url,
        page_number: metadata.page_number || docMetadata.page_number,
        section_header: metadata.section_header || docMetadata.section_header,
      }
    })

    const webCitations = webResults.map((result) => ({
      title: result.title,
      source_url: result.url,
      published_date: result.published_date,
    }))

    const citations = [...kbCitations, ...webCitations]

    if (citations.length === 0) {
      return Response.json({
        message: "I couldn't find relevant information to answer your question. Please try rephrasing or ask about a different topic.",
        citations: [],
      })
    }

    // Call OpenAI
    const stream = await openai.chat.completions.create({
      model: CHAT_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Context:\n${context}\n\nQuestion: ${message}\n\nPlease provide a detailed answer based on the context above. Include citations when referencing specific information.` },
      ],
      stream: true,
      temperature: 0.3, // Lower temperature for more accurate responses
    })

    // Create a ReadableStream for streaming response
    const encoder = new TextEncoder()
    let tokenUsage: { prompt_tokens: number; completion_tokens: number } | null = null

    const readable = new ReadableStream({
      async start(controller) {
        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content || ''
          if (content) {
            controller.enqueue(encoder.encode(content))
          }

          // Usage info comes in the last chunk
          if (chunk.usage) {
            tokenUsage = {
              prompt_tokens: chunk.usage.prompt_tokens || 0,
              completion_tokens: chunk.usage.completion_tokens || 0,
            }
          }
        }

        // Track OpenAI usage after streaming completes
        if (tokenUsage) {
          const totalTokens = tokenUsage.prompt_tokens + tokenUsage.completion_tokens
          // Estimate cost: GPT-4 Turbo pricing (adjust based on your model)
          // Input: $10 per 1M tokens, Output: $30 per 1M tokens
          const estimatedCost = (tokenUsage.prompt_tokens / 1_000_000) * 10 + (tokenUsage.completion_tokens / 1_000_000) * 30

          await incrementUsage('openai_tokens', 'monthly', totalTokens, 0).catch(err =>
            console.error('Failed to track OpenAI tokens:', err)
          )
          await incrementUsage('openai_cost', 'monthly', 0, estimatedCost).catch(err =>
            console.error('Failed to track OpenAI cost:', err)
          )
        }

        // Send citations at the end
        controller.enqueue(encoder.encode(`\n\n**Sources:**\n${citations.map((c, i) => {
          const pageNum = 'page_number' in c ? c.page_number : undefined
          const sourceUrl = c.source_url || ''
          return `${i + 1}. ${c.title}${pageNum ? ` (Page ${pageNum})` : ''}${sourceUrl ? ` - ${sourceUrl}` : ''}`
        }).join('\n')}`))
        controller.close()
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    })
  } catch (error: any) {
    console.error('Chat API error:', error)
    return Response.json(
      { error: error.message || 'An error occurred' },
      { status: 500 }
    )
  }
}

