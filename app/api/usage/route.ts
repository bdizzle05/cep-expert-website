import { NextRequest } from 'next/server'
import { getUsage } from '@/lib/usage-tracker'

export async function GET(req: NextRequest) {
  try {
    // Get limits from environment
    const limits = {
      tavily: process.env.USAGE_LIMIT_TAVILY_CALLS_MONTHLY
        ? parseInt(process.env.USAGE_LIMIT_TAVILY_CALLS_MONTHLY, 10)
        : undefined,
      tokens: process.env.USAGE_LIMIT_OPENAI_TOKENS_MONTHLY
        ? parseInt(process.env.USAGE_LIMIT_OPENAI_TOKENS_MONTHLY, 10)
        : undefined,
      cost: process.env.USAGE_LIMIT_OPENAI_COST_MONTHLY
        ? parseFloat(process.env.USAGE_LIMIT_OPENAI_COST_MONTHLY)
        : undefined,
    }

    // Get current usage
    const tavilyUsage = await getUsage('tavily_calls', 'monthly')
    const tokensUsage = await getUsage('openai_tokens', 'monthly')
    const costUsage = await getUsage('openai_cost', 'monthly')

    return Response.json({
      tavilyCalls: {
        current: tavilyUsage?.count_value || 0,
        limit: limits.tavily,
      },
      openaiTokens: {
        current: tokensUsage?.count_value || 0,
        limit: limits.tokens,
      },
      openaiCost: {
        current: costUsage?.cost_value || 0,
        limit: limits.cost,
      },
    })
  } catch (error: any) {
    console.error('Usage API error:', error)
    return Response.json(
      { error: error.message || 'Failed to fetch usage data' },
      { status: 500 }
    )
  }
}

