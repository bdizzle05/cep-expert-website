import { checkUsageLimit, checkCostLimit, incrementUsage } from './usage-tracker'

/**
 * Configuration for usage limits
 */
export interface UsageLimitsConfig {
  tavilyCallsMonthly?: number
  openaiTokensMonthly?: number
  openaiCostMonthly?: number
  enableShutdown?: boolean
}

/**
 * Get usage limits from environment variables
 */
export function getUsageLimits(): UsageLimitsConfig {
  return {
    tavilyCallsMonthly: process.env.USAGE_LIMIT_TAVILY_CALLS_MONTHLY
      ? parseInt(process.env.USAGE_LIMIT_TAVILY_CALLS_MONTHLY, 10)
      : undefined,
    openaiTokensMonthly: process.env.USAGE_LIMIT_OPENAI_TOKENS_MONTHLY
      ? parseInt(process.env.USAGE_LIMIT_OPENAI_TOKENS_MONTHLY, 10)
      : undefined,
    openaiCostMonthly: process.env.USAGE_LIMIT_OPENAI_COST_MONTHLY
      ? parseFloat(process.env.USAGE_LIMIT_OPENAI_COST_MONTHLY)
      : undefined,
    enableShutdown: process.env.USAGE_ENABLE_SHUTDOWN === 'true',
  }
}

/**
 * Check if any usage limits are exceeded
 * Returns null if within limits, or error message if exceeded
 */
export async function checkAllLimits(): Promise<string | null> {
  const limits = getUsageLimits()

  if (!limits.enableShutdown) {
    return null // Shutdown protection disabled
  }

  // Check Tavily calls
  if (limits.tavilyCallsMonthly) {
    const tavilyCheck = await checkUsageLimit('tavily_calls', limits.tavilyCallsMonthly, 'monthly')
    if (tavilyCheck.exceeded) {
      return `Tavily API usage limit exceeded (${tavilyCheck.current}/${tavilyCheck.limit} calls). Service temporarily unavailable.`
    }
  }

  // Check OpenAI tokens
  if (limits.openaiTokensMonthly) {
    const tokensCheck = await checkUsageLimit('openai_tokens', limits.openaiTokensMonthly, 'monthly')
    if (tokensCheck.exceeded) {
      return `OpenAI token usage limit exceeded (${tokensCheck.current}/${tokensCheck.limit} tokens). Service temporarily unavailable.`
    }
  }

  // Check OpenAI cost
  if (limits.openaiCostMonthly) {
    const costCheck = await checkCostLimit(limits.openaiCostMonthly, 'monthly')
    if (costCheck.exceeded) {
      return `OpenAI cost limit exceeded ($${costCheck.current.toFixed(2)}/$${costCheck.limit.toFixed(2)}). Service temporarily unavailable.`
    }
  }

  return null // All checks passed
}

/**
 * Get maintenance message for when limits are exceeded
 */
export function getMaintenanceMessage(reason: string): string {
  return `Service Temporarily Unavailable

${reason}

The service will resume at the start of the next billing cycle. Thank you for your patience.`
}

