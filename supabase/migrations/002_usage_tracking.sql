-- Usage tracking table for monitoring API usage and implementing shutdown protection
CREATE TABLE IF NOT EXISTS usage_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  metric_type TEXT NOT NULL, -- 'tavily_calls', 'openai_tokens', 'openai_cost'
  period_type TEXT NOT NULL, -- 'daily' or 'monthly'
  period_date DATE NOT NULL, -- YYYY-MM-DD
  count_value NUMERIC NOT NULL DEFAULT 0, -- For counts (tokens, calls)
  cost_value NUMERIC DEFAULT 0, -- For costs (in USD)
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(metric_type, period_type, period_date)
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_usage_tracking_lookup
  ON usage_tracking(metric_type, period_type, period_date);

-- Function to get or create usage record
CREATE OR REPLACE FUNCTION get_or_create_usage(
  p_metric_type TEXT,
  p_period_type TEXT,
  p_period_date DATE
) RETURNS usage_tracking AS $$
DECLARE
  v_record usage_tracking;
BEGIN
  -- Try to get existing record
  SELECT * INTO v_record
  FROM usage_tracking
  WHERE metric_type = p_metric_type
    AND period_type = p_period_type
    AND period_date = p_period_date;

  -- Create if doesn't exist
  IF NOT FOUND THEN
    INSERT INTO usage_tracking (metric_type, period_type, period_date, count_value, cost_value)
    VALUES (p_metric_type, p_period_type, p_period_date, 0, 0)
    RETURNING * INTO v_record;
  END IF;

  RETURN v_record;
END;
$$ LANGUAGE plpgsql;

-- Function to increment usage
CREATE OR REPLACE FUNCTION increment_usage(
  p_metric_type TEXT,
  p_period_type TEXT,
  p_period_date DATE,
  p_count_delta NUMERIC DEFAULT 0,
  p_cost_delta NUMERIC DEFAULT 0
) RETURNS usage_tracking AS $$
DECLARE
  v_record usage_tracking;
BEGIN
  -- Get or create record
  v_record := get_or_create_usage(p_metric_type, p_period_type, p_period_date);

  -- Update with new values
  UPDATE usage_tracking
  SET
    count_value = count_value + p_count_delta,
    cost_value = cost_value + p_cost_delta,
    updated_at = NOW()
  WHERE id = v_record.id
  RETURNING * INTO v_record;

  RETURN v_record;
END;
$$ LANGUAGE plpgsql;

