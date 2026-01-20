import { supabase } from './supabase'

export type MetricType = 'tavily_calls' | 'openai_tokens' | 'openai_cost'
export type PeriodType = 'daily' | 'monthly'

interface UsageRecord {
  id: string
  metric_type: MetricType
  period_type: PeriodType
  period_date: string
  count_value: number
  cost_value: number
  updated_at: string
}

/**
 * Get current date for period tracking
 */
function getCurrentDate(periodType: PeriodType): string {
  const now = new Date()
  if (periodType === 'daily') {
    return now.toISOString().split('T')[0] // YYYY-MM-DD
  } else {
    // Monthly: YYYY-MM-01
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  }
}

/**
 * Get current usage for a metric
 */
export async function getUsage(
  metricType: MetricType,
  periodType: PeriodType = 'monthly'
): Promise<UsageRecord | null> {
  const periodDate = getCurrentDate(periodType)

  const { data, error } = await supabase
    .from('usage_tracking')
    .select('*')
    .eq('metric_type', metricType)
    .eq('period_type', periodType)
    .eq('period_date', periodDate)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      // No record found, return null (will be created on first increment)
      return null
    }
    console.error('Error getting usage:', error)
    return null
  }

  return data as UsageRecord
}

/**
 * Increment usage for a metric
 */
export async function incrementUsage(
  metricType: MetricType,
  periodType: PeriodType = 'monthly',
  countDelta: number = 0,
  costDelta: number = 0
): Promise<UsageRecord | null> {
  const periodDate = getCurrentDate(periodType)

  try {
    const { data, error } = await supabase.rpc('increment_usage', {
      p_metric_type: metricType,
      p_period_type: periodType,
      p_period_date: periodDate,
      p_count_delta: countDelta,
      p_cost_delta: costDelta,
    })

    if (error) {
      console.error('Error incrementing usage:', error)
      // Fallback to manual update if RPC fails
      return await incrementUsageFallback(metricType, periodType, periodDate, countDelta, costDelta)
    }

    return data as UsageRecord
  } catch (error: any) {
    console.error('Error in incrementUsage:', error)
    return await incrementUsageFallback(metricType, periodType, periodDate, countDelta, costDelta)
  }
}

/**
 * Fallback method if RPC function is not available
 */
async function incrementUsageFallback(
  metricType: MetricType,
  periodType: PeriodType,
  periodDate: string,
  countDelta: number,
  costDelta: number
): Promise<UsageRecord | null> {
  // Try to get existing record
  const existing = await getUsage(metricType, periodType)

  if (existing) {
    // Update existing
    const { data, error } = await supabase
      .from('usage_tracking')
      .update({
        count_value: existing.count_value + countDelta,
        cost_value: existing.cost_value + costDelta,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()

    if (error) {
      console.error('Error updating usage:', error)
      return null
    }

    return data as UsageRecord
  } else {
    // Create new record
    const { data, error } = await supabase
      .from('usage_tracking')
      .insert({
        metric_type: metricType,
        period_type: periodType,
        period_date: periodDate,
        count_value: countDelta,
        cost_value: costDelta,
      })
      .select()
      .single()

    if (error) {
      console.error('Error creating usage record:', error)
      return null
    }

    return data as UsageRecord
  }
}

/**
 * Check if usage limit is exceeded
 */
export async function checkUsageLimit(
  metricType: MetricType,
  limit: number,
  periodType: PeriodType = 'monthly'
): Promise<{ exceeded: boolean; current: number; limit: number }> {
  const usage = await getUsage(metricType, periodType)
  const current = usage?.count_value || 0

  return {
    exceeded: current >= limit,
    current,
    limit,
  }
}

/**
 * Check cost limit
 */
export async function checkCostLimit(
  limit: number,
  periodType: PeriodType = 'monthly'
): Promise<{ exceeded: boolean; current: number; limit: number }> {
  const usage = await getUsage('openai_cost', periodType)
  const current = usage?.cost_value || 0

  return {
    exceeded: current >= limit,
    current,
    limit,
  }
}

