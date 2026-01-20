---
name: ""
overview: ""
todos: []
---

---

name: Web Search and Document Gathering Enhancement

overview: Enhance CEP Expert with web search (Tavily API) to always combine web results with knowledge base, automated document gathering from CEP authority sources (IRS, SEC, etc.), a web-based upload UI for manual document ingestion, responsive design improvements, and usage tracking with automatic shutdown protection.

todos:

  - id: tavily_setup

content: Get Tavily API key and add to environment variables

status: pending

  - id: web_search_lib

content: Create lib/web-search.ts with Tavily API integration, query enhancement, and result filtering

status: pending

  - id: enhanced_rag

content: Extend lib/rag.ts or create lib/enhanced-rag.ts to combine KB + web search results with weighted scoring (70% KB, 30% web)

status: pending

  - id: update_chat_api

content: Update app/api/chat/route.ts to use enhanced search that includes web results, update citation handling

status: pending

  - id: sources_config

content: Create lib/sources-config.ts with CEP authority source URLs (IRS, SEC, Treasury, etc.)

status: pending

  - id: document_gatherer

content: Create lib/document-gatherer.ts for automated scraping/downloading from CEP sources

status: pending

  - id: gather_script

content: Create scripts/gather-documents.ts CLI script for running document gathering

status: pending

  - id: install_deps

content: "Add dependencies: @tavily/search, cheerio to package.json"

status: pending

  - id: test_web_search

content: Test web search integration with sample CEP queries

status: pending

  - id: test_gathering

content: Test document gathering from initial sources

status: pending

  - id: usage_tracking_lib

content: Create lib/usage-tracker.ts to track Tavily calls, OpenAI tokens, and estimated costs (store in Supabase)

status: pending

  - id: usage_limits_lib

content: Create lib/usage-limits.ts with limit checking logic and hard shutdown when limits exceeded

status: pending

  - id: usage_tracking_table

content: Create Supabase migration for usage_tracking table to store daily/monthly usage metrics

status: pending

  - id: integrate_usage_checks

content: Integrate usage limit checks in app/api/chat/route.ts - check limits before processing, increment after, return maintenance message if exceeded

status: pending

  - id: track_openai_usage

content: Update lib/openai.ts to track token usage and calculate estimated costs from API responses

status: pending

  - id: responsive_header

content: Make header responsive: stack logo/title and donate button on mobile, adjust padding and text sizes for small screens

status: pending

  - id: responsive_chat

content: Optimize chat interface for mobile: adjust message bubbles max-width, improve touch targets, optimize spacing

status: pending

  - id: responsive_input

content: Make input area responsive: full-width on mobile, adjust button sizing, optimize for touch keyboards

status: pending

  - id: responsive_welcome

content: Make welcome screen responsive: adjust logo size, stack suggestion chips, optimize text sizes for mobile

status: pending

  - id: test_responsive

content: Test responsive design on various screen sizes (mobile, tablet, desktop) and fix any layout issues

status: pending

  - id: upload_api_implementation

content: Complete app/api/ingest/route.ts to handle file uploads: save temp files, process with ingestDocument, handle errors, cleanup temp files

status: pending

  - id: upload_ui_component

content: Create components/UploadDocument.tsx with drag-and-drop file upload, metadata form (title, source URL, document type), progress indicator, and error handling

status: pending

  - id: upload_page

content: Create app/admin/upload/page.tsx admin page with UploadDocument component, styled to match existing UI design

status: pending

  - id: ingest_buffer_support

content: Update lib/ingest.ts to support both file paths and Buffer inputs for API route compatibility

status: pending

  - id: file_validation

content: Add file validation in API route: check file type (PDF, TXT, MD), enforce size limits, sanitize filenames

status: pending

---

# Web Search & Document Gathering Enhancement

## Overview

Add two major capabilities:

1. **Web search integration** - Always combine web results with knowledge base results for comprehensive answers
2. **Automated document gathering** - Scrape/download from CEP authority sources to continuously expand knowledge base

## Architecture Changes

```javascript
Current: User Query → KB Search → Context → LLM → Response
Enhanced: User Query → KB Search + Web Search → Combined Context → LLM → Response
                ↓
         Document Gatherer (background) → Auto-ingest to KB
```

## Phase 1: Web Search Integration

### New Components

**lib/web-search.ts**

- Tavily API client integration
- CEP-focused query enhancement (add "equity compensation", "CEP" context)
- Result filtering and ranking
- Content extraction

**lib/enhanced-rag.ts** (or extend lib/rag.ts)

- Combines KB search results with web search results
- Weighted combination: 70% KB (authoritative), 30% web (current info)
- Unified context building
- Citation management (distinguish KB vs web sources)

### Updates Required

**app/api/chat/route.ts**

- Call enhanced search that includes web results
- Update citation extraction to handle web sources
- Modify context building to include web content

**lib/rag.ts**

- Add `searchWithWeb()` function that combines KB + web
- Extend `buildContext()` to handle web results

### Note on OpenAI Browsing

OpenAI's web browsing tool is NOT available via API (ChatGPT Plus only). Using **Tavily API** instead:

- AI-optimized for research queries
- Provides structured results with content snippets
- Better for technical/factual queries
- Cost-effective with free tier

## Phase 2: Automated Document Gathering

### New Components

**lib/document-gatherer.ts**

- Web scraping using Cheerio (HTML parsing)
- PDF downloading from source URLs
- Source-specific parsers (IRS, SEC, etc.)
- Duplicate detection (don't re-ingest existing docs)

**lib/sources-config.ts**

- Configuration of CEP authority sources:
- IRS.gov publications (Section 83(b), stock options, etc.)
- SEC.gov equity compensation regulations
- Treasury.gov tax guidance
- CEP Institute materials (if accessible)

**scripts/gather-documents.ts**

- CLI script to run document gathering
- Can be scheduled via cron or Vercel Cron
- Logs what was gathered/ingested

### Gathering Strategy

1. **Initial Seed** (one-time):

- Gather core CEP documents
- IRS publications on equity compensation
- SEC guidance documents
- Basic CEP study materials

2. **Periodic Updates**:

- Monthly checks for new publications
- Monitor RSS feeds if available
- Re-check updated pages

3. **Processing Pipeline**:
   ```javascript
      Source URL → Download/Scrape → LlamaParse → Chunk → Embed → Store in Supabase
   ```


## Implementation Details

### Web Search Integration

**Search Flow:**

1. User asks question
2. Simultaneously:

- Search knowledge base (existing hybrid search)
- Search web via Tavily (with CEP context)

3. Combine results (70% KB weight, 30% web weight)
4. Build unified context
5. Send to LLM with source indicators

**Tavily Integration:**

```typescript
// lib/web-search.ts
export async function searchWeb(query: string, maxResults: number = 5)
- Enhance query with CEP context
- Call Tavily API
- Filter/rank results
- Extract content
- Return structured results
```

### Document Gathering

**Scraping Approach:**

- Use Cheerio for HTML parsing (lightweight, fast)
- Puppeteer only if needed for JS-heavy sites
- Direct PDF downloads where available
- Respect robots.txt and rate limits

**Source Priority:**

1. IRS.gov - Highest priority (official tax guidance)
2. SEC.gov - Regulatory information
3. Treasury.gov - Tax regulations
4. Professional CEP sites - Lower priority, need permission

## Dependencies

```json
{
  "@tavily/search": "^1.0.0",  // Tavily search API
  "cheerio": "^1.0.0",  // HTML parsing
  "node-fetch": "^3.3.0"  // For downloads (or use native fetch)
}
```

## Environment Variables

```env
TAVILY_API_KEY=your_tavily_api_key

# Usage Limits & Shutdown Protection
USAGE_LIMIT_TAVILY_CALLS_MONTHLY=1000
USAGE_LIMIT_OPENAI_TOKENS_MONTHLY=10000000  # Optional
USAGE_LIMIT_OPENAI_COST_MONTHLY=50.00  # USD, optional
USAGE_ENABLE_SHUTDOWN=true
```

## Files to Create/Modify

**New Files:**

- `lib/web-search.ts` - Tavily API integration
- `lib/enhanced-rag.ts` - Combined KB + web search logic
- `lib/document-gatherer.ts` - Automated document gathering
- `lib/sources-config.ts` - Source URLs and configuration
- `lib/usage-tracker.ts` - Usage tracking (Tavily calls, OpenAI tokens/cost)
- `lib/usage-limits.ts` - Limit checking and shutdown logic
- `scripts/gather-documents.ts` - CLI script for gathering
- `supabase/migrations/002_usage_tracking.sql` - Usage tracking table

**Modified Files:**

- `app/api/chat/route.ts` - Use enhanced search, add usage checks and tracking
- `lib/rag.ts` - Add web search integration
- `lib/openai.ts` - Track token usage and cost
- `package.json` - Add new dependencies

## What You Need to Provide

1. **Tavily API Key**

- Sign up at https://tavily.com
- Get API key (free tier available)

2. **Source URLs List** (optional - we can start with common ones):

- IRS publication URLs
- SEC guidance URLs
- Any other CEP authority sources

## Benefits

- **Always Current**: Web search provides latest information
- **Comprehensive**: Combines curated KB with real-time web
- **Self-Improving**: Automated gathering expands KB over time
- **Accurate Citations**: Both KB and web sources properly cited
- **Balanced**: KB prioritized for authoritative info, web for current events

## Phase 3: Usage Tracking & Hard Shutdown Protection

### Usage Monitoring System

**lib/usage-tracker.ts**

- Track usage metrics in Supabase or in-memory cache:
  - Tavily API calls (count)
  - OpenAI token usage (input + output tokens)
  - OpenAI estimated cost (calculated from token usage)
  - Daily/monthly counters with automatic reset
- Store in Supabase `usage_tracking` table (simple key-value or time-series)
- Or use in-memory with periodic persistence (simpler for Vercel)

**Database Schema Addition:**

```sql
CREATE TABLE usage_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  metric_type TEXT NOT NULL, -- 'tavily_calls', 'openai_tokens', 'openai_cost'
  period_type TEXT NOT NULL, -- 'daily' or 'monthly'
  period_date DATE NOT NULL, -- YYYY-MM-DD
  count_value NUMERIC NOT NULL, -- For counts
  cost_value NUMERIC, -- For costs (in USD)
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(metric_type, period_type, period_date)
);
```

### Hard Shutdown Mechanism

**lib/usage-limits.ts**

- Configuration for limits:
  - Tavily API calls per month
  - OpenAI tokens per month (optional)
  - OpenAI cost per month (USD)
- Check limits before processing requests
- Return maintenance message when limits exceeded

**app/api/chat/route.ts**

- Check usage limits at start of request
- If limit exceeded, return 503 Service Unavailable with maintenance message
- Increment usage counters after successful API calls

**Usage Check Flow:**

1. User sends query
2. Check current usage vs limits
3. If exceeded → Return maintenance message immediately
4. If OK → Process request → Increment counters

### Configuration

**Environment Variables:**

```env
# Usage Limits
USAGE_LIMIT_TAVILY_CALLS_MONTHLY=1000  # Free tier: 1000
USAGE_LIMIT_OPENAI_TOKENS_MONTHLY=10000000  # Optional
USAGE_LIMIT_OPENAI_COST_MONTHLY=50.00  # USD, optional
USAGE_ENABLE_SHUTDOWN=true  # Toggle shutdown protection
```

### Shutdown Message

When limits exceeded, return:

```json
{
  "error": "Service Temporarily Unavailable",
  "message": "We've reached our usage limits for this period. The service will resume at the start of the next billing cycle. Thank you for your patience.",
  "status": "maintenance"
}
```

Or as a user-friendly message in the chat interface.

## Considerations

- **Rate Limits**: Respect API rate limits for both Tavily and source sites
- **Cost Management**: Monitor Tavily API usage with automatic shutdown
- **Source Quality**: Filter web results for CEP-relevance
- **Legal/Ethical**: Ensure scraping respects terms of service
- **Usage Tracking**: Track all metrics (Tavily calls, OpenAI tokens, OpenAI cost)
- **Hard Shutdown**: Complete service shutdown when limits reached (hard stop approach)
- **Responsive Design**: Ensure UI works well on mobile, tablet, and desktop devices

## Phase 4: Responsive Web Design Enhancement

### Current State Assessment

The UI uses Tailwind CSS with some responsive classes, but needs comprehensive mobile optimization:

- Header layout needs mobile stacking
- Message bubbles need better mobile sizing
- Input area needs touch optimization
- Welcome screen needs mobile-friendly layout

### Responsive Improvements

**components/ChatBox.tsx**

- Header: Stack vertically on mobile (`flex-col` on small screens)
- Adjust padding: `px-4 sm:px-6` for responsive spacing
- Welcome screen: Reduce logo size on mobile, stack suggestion chips
- Message container: Optimize max-widths for mobile (`max-w-full sm:max-w-4xl`)

**components/Message.tsx**

- Message bubbles: Full width on mobile, constrained on larger screens
- Avatar sizing: Smaller on mobile
- Text sizes: Responsive font sizes
- Citation formatting: Stack on mobile if needed

**components/ChatInput.tsx**

- Input field: Full width on mobile
- Send button: Proper touch target size (min 44x44px)
- Textarea: Adjust min/max heights for mobile keyboards
- Button text: Hide text on very small screens, show icon only

**components/DonateButton.tsx**

- Responsive sizing: Smaller on mobile
- Consider icon-only on very small screens

**app/globals.css**

- Ensure proper viewport meta tag handling
- Optimize font sizes for readability on small screens
- Test touch targets meet accessibility standards (min 44x44px)

### Breakpoints Strategy

Using Tailwind's default breakpoints:

- `sm`: 640px (small tablets, large phones)
- `md`: 768px (tablets)
- `lg`: 1024px (small desktops)
- `xl`: 1280px (large desktops)

### Key Responsive Patterns

1. **Header**:

   - Desktop: Logo + Title | Donate Button (horizontal)
   - Mobile: Logo + Title (stacked) | Donate Button below

2. **Messages**:

   - Desktop: Max-width 3xl with padding
   - Mobile: Full width with smaller padding

3. **Input**:

   - Desktop: Input + Button side-by-side
   - Mobile: Input full width, button below or sticky bottom

4. **Welcome Screen**:

   - Desktop: Large logo, horizontal chip layout
   - Mobile: Smaller logo, stacked chips, optimized text

### Testing Requirements

- Test on real devices (iOS Safari, Android Chrome)
- Test landscape and portrait orientations
- Test various screen sizes (320px to 1920px+)
- Verify touch targets are accessible
- Check text readability at all sizes

## Phase 5: Web Upload UI for Document Ingestion

### Overview

Add a web-based admin interface for manually uploading documents to the knowledge base, complementing the CLI script and automated gathering. This allows easy document ingestion without command-line access.

### New Components

**app/admin/upload/page.tsx**

- Admin upload page at `/admin/upload` route
- Container for the UploadDocument component
- Styled to match existing UI design (gradient backgrounds, consistent styling)
- Optional: Add navigation back to main chat interface

**components/UploadDocument.tsx**

- Drag-and-drop file upload interface
- File input with validation (file type, size limits)
- Metadata form fields:
  - Document title (required)
  - Source URL (optional)
  - Document type (dropdown: IRS Publication, SEC Guidance, CEP Study Material, Other)
  - Publication date (optional date picker)
- Upload progress indicator (for large files)
- Success/error message display
- Reset form after successful upload

**lib/ingest.ts Updates**

- Extend `ingestDocument()` to accept either:
  - File path (string) - for CLI usage
  - Buffer + filename - for API route usage
- Handle temporary file creation and cleanup for Buffer inputs
- Maintain backward compatibility with existing CLI script

**app/api/ingest/route.ts (Complete Implementation)**

- Accept multipart/form-data file uploads
- Validate file type (PDF, TXT, MD, DOCX if supported)
- Enforce file size limits (e.g., 10MB max)
- Sanitize filenames
- Save uploaded file to temporary location
- Extract metadata from form data
- Call `ingestDocument()` with temp file path
- Clean up temporary files after processing
- Return appropriate success/error responses
- Handle errors gracefully (file processing failures, API errors)

### Implementation Details

**File Upload Flow:**

```typescript
User uploads file → Validate (type, size) → Save to /tmp →
Process with ingestDocument() → Generate embeddings →
Store in Supabase → Cleanup temp file → Return success
```

**Upload Component Features:**

1. **Drag-and-Drop Zone**

   - Visual drop zone with hover states
   - Click to browse files
   - Preview selected file name and size
   - Clear selected file option

2. **Metadata Form**

   - Title input (required, validated)
   - Source URL input (optional, URL validation)
   - Document type dropdown (IRS, SEC, CEP, Other)
   - Publication date picker (optional)

3. **Upload Progress**

   - Progress bar during upload
   - Status messages ("Uploading...", "Processing...", "Generating embeddings...")
   - Disable form during upload

4. **Error Handling**

   - Client-side validation (file type, size)
   - Server error display
   - Retry option on failure

**API Route Implementation:**

```typescript
// app/api/ingest/route.ts
export async function POST(req: NextRequest) {
  const formData = await req.formData()
  const file = formData.get('file') as File
  const title = formData.get('title') as string
  const metadata = JSON.parse(formData.get('metadata') as string)

  // Validate file
  // Save to temp location
  // Process with ingestDocument()
  // Cleanup
  // Return response
}
```

### File Handling

**Temporary File Storage:**

- Use OS temp directory (`/tmp` on Vercel/serverless, or `os.tmpdir()`)
- Generate unique filenames to avoid conflicts
- Always cleanup temp files (success or error)
- Consider cleanup on timeout for long-running processes

**File Validation:**

- Allowed types: `.pdf`, `.txt`, `.md` (add `.docx` if needed)
- Max file size: 10MB (configurable via env var)
- Filename sanitization: Remove special characters, limit length

### Security Considerations

1. **File Type Validation**: Strictly validate file extensions and MIME types
2. **File Size Limits**: Prevent DoS via large file uploads
3. **Rate Limiting**: Consider rate limiting uploads per IP (optional, via Vercel or middleware)
4. **Authentication**: Consider adding simple auth (optional - password or API key) to protect admin route
5. **Input Sanitization**: Sanitize all user inputs (title, URLs, metadata)

### UI/UX Design

**Design Consistency:**

- Match existing gradient design (purple/indigo theme)
- Use same component patterns (rounded corners, shadows, backdrop blur)
- Responsive design (works on mobile/tablet/desktop)
- Loading states consistent with chat interface

**User Experience:**

- Clear instructions ("Drag and drop a PDF or text file")
- Immediate feedback on file selection
- Progress indication during processing (important for large PDFs)
- Success message with document details
- Error messages are clear and actionable

### Files to Create/Modify

**New Files:**

- `app/admin/upload/page.tsx` - Admin upload page
- `components/UploadDocument.tsx` - Upload component with drag-and-drop

**Modified Files:**

- `app/api/ingest/route.ts` - Complete implementation with file handling
- `lib/ingest.ts` - Add Buffer support (optional, or use temp files)
- `app/globals.css` - Add any upload-specific styles if needed

### Configuration

**Environment Variables:**

```env
# Optional: File upload limits
MAX_UPLOAD_SIZE_MB=10
ALLOWED_FILE_TYPES=.pdf,.txt,.md

# Optional: Admin authentication
ADMIN_UPLOAD_PASSWORD=your_password  # Simple password protection
```

### Integration with Existing Features

- Uploaded documents immediately available in chat (after ingestion completes)
- Citations work the same way (metadata from upload form)
- Works alongside automated gathering (manual uploads supplement automated gathering)
- CLI script still available for bulk uploads or automation

### Testing Requirements

- Test file upload with various file types (PDF, TXT, MD)
- Test large file handling (progress indication, timeout handling)
- Test error scenarios (invalid file type, file too large, network errors)
- Test metadata validation
- Test cleanup of temp files
- Test responsive design on mobile/tablet
- Verify uploaded documents appear in chat search results