# API Keys Needed

## Required Keys

### ✅ Already Configured (from previous setup)
- **OpenAI API Key** - `OPENAI_API_KEY`
- **Supabase URL & Service Role Key** - `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- **LlamaCloud API Key** - `LLAMA_CLOUD_API_KEY`
- **Stripe Donation Link** - `NEXT_PUBLIC_STRIPE_DONATION_LINK`

### 🆕 New Keys Needed

#### 1. Tavily API Key (Required for Web Search)
- **What it is**: Tavily API for web search functionality
- **Where to get it**:
  - Sign up at https://app.tavily.com/
  - Go to your dashboard
  - Create an API key (free tier available: 1000 requests/month)
- **Add to `.env.local`**:
  ```env
  TAVILY_API_KEY=tvly-your-api-key-here
  ```
- **Cost**: Free tier includes 1000 requests/month

#### 2. Optional: Usage Limit Configuration
If you want to enable automatic shutdown protection (recommended), add these to `.env.local`:

```env
# Usage Limits (Optional - for shutdown protection)
USAGE_LIMIT_TAVILY_CALLS_MONTHLY=1000  # Free tier limit
USAGE_LIMIT_OPENAI_TOKENS_MONTHLY=10000000  # Optional: 10M tokens
USAGE_LIMIT_OPENAI_COST_MONTHLY=50.00  # Optional: $50 USD
USAGE_ENABLE_SHUTDOWN=true  # Enable automatic shutdown when limits reached
```

## Complete `.env.local` Template

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# OpenAI
OPENAI_API_KEY=sk-proj-your-key-here

# LlamaCloud (for PDF processing)
LLAMA_CLOUD_API_KEY=llx-your-key-here

# Tavily (NEW - for web search)
TAVILY_API_KEY=tvly-your-key-here

# Stripe (donation link)
NEXT_PUBLIC_STRIPE_DONATION_LINK=https://buy.stripe.com/your-link

# Usage Limits (Optional - for shutdown protection)
USAGE_LIMIT_TAVILY_CALLS_MONTHLY=1000
USAGE_LIMIT_OPENAI_TOKENS_MONTHLY=10000000
USAGE_LIMIT_OPENAI_COST_MONTHLY=50.00
USAGE_ENABLE_SHUTDOWN=true

# File Upload Limits (Optional)
MAX_UPLOAD_SIZE_MB=10
```

## Database Migration Needed

You'll need to run the new usage tracking migration in Supabase:

1. Go to Supabase Dashboard → SQL Editor
2. Run the file: `supabase/migrations/002_usage_tracking.sql`

This creates the `usage_tracking` table and helper functions for monitoring API usage.

## Next Steps

1. **Get Tavily API Key** - Sign up at https://app.tavily.com/
2. **Add to `.env.local`** - Add `TAVILY_API_KEY=your-key`
3. **Run Migration** - Execute `002_usage_tracking.sql` in Supabase SQL Editor
4. **Optional**: Configure usage limits in `.env.local` for shutdown protection
5. **Test** - Run `npm run dev` and test the new features!

## Feature Summary

All the planned features have been implemented:

✅ **Web Search Integration** - Combines KB + Tavily web search for comprehensive answers
✅ **Document Upload UI** - Admin page at `/admin/upload` for manual document ingestion
✅ **Responsive Design** - Mobile/tablet/desktop optimized UI
✅ **Usage Tracking** - Monitors API usage (Tavily calls, OpenAI tokens/cost)
✅ **Automatic Shutdown Protection** - Prevents cost overruns (optional, configurable)

