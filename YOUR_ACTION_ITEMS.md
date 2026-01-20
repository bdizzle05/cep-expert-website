# Your Action Items - Setup Checklist

The application has been built! Here's what you need to complete:

## ✅ What's Already Done

- ✅ Next.js project structure created
- ✅ Chat UI components built
- ✅ API routes implemented (chat & ingest)
- ✅ RAG/hybrid search logic implemented
- ✅ PDF processing integration (LlamaParse)
- ✅ Database schema and migrations created
- ✅ Document ingestion pipeline built
- ✅ All configuration files created

## 📋 What You Need to Do

### 1. **Get API Keys** (15 minutes)

#### OpenAI API Key
- [ ] Go to https://platform.openai.com/api-keys
- [ ] Create a new secret key
- [ ] Copy the key (starts with `sk-`)

#### Supabase Project Setup
- [ ] Go to https://supabase.com and create a new project
- [ ] Wait for project to initialize (1-2 minutes)
- [ ] Go to Settings → API
- [ ] Copy **Project URL** (looks like `https://xxxxx.supabase.co`)
- [ ] Copy **service_role** key (the `anon` key is NOT the right one - scroll down to find `service_role`)
- ⚠️ **Important**: The service_role key has full database access - keep it secret!

#### LlamaCloud API Key
- [ ] Go to https://cloud.llamaindex.ai/
- [ ] Sign up for an account
- [ ] Get your API key from the dashboard
- [ ] Copy the key (starts with `llx-`)

### 2. **Configure Environment Variables** (5 minutes)

- [ ] Copy `.env.example` to `.env.local`:
  ```bash
  cp .env.example .env.local
  ```
- [ ] Open `.env.local` and fill in all the values:
  ```env
  NEXT_PUBLIC_SUPABASE_URL=your_project_url_here
  SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
  OPENAI_API_KEY=your_openai_key_here
  LLAMA_CLOUD_API_KEY=your_llama_key_here
  ```

### 3. **Set Up Supabase Database** (10 minutes)

#### Step 1: Enable Extensions
- [ ] Go to Supabase Dashboard → SQL Editor
- [ ] Run this SQL:
  ```sql
  CREATE EXTENSION IF NOT EXISTS vector;
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
  ```
- [ ] Click "Run" (should see success message)

#### Step 2: Create Tables
- [ ] In SQL Editor, open the file: `supabase/migrations/001_initial_schema.sql`
- [ ] Copy the entire contents
- [ ] Paste into SQL Editor
- [ ] Click "Run"
- [ ] Verify you see success message

#### Step 3: Create Vector Search Function
- [ ] In SQL Editor, open the file: `supabase/functions/match_embeddings.sql`
- [ ] Copy the entire contents
- [ ] Paste into SQL Editor
- [ ] Click "Run"
- [ ] Verify you see success message

#### Step 4: Verify Tables Created
- [ ] Go to Supabase Dashboard → Table Editor
- [ ] Verify you see two tables: `cep_documents` and `cep_embeddings`
- [ ] Click on `cep_embeddings` table
- [ ] Verify the `embedding` column shows as type `vector(1536)`

### 4. **Install Dependencies & Test** (5 minutes)

- [ ] Run in terminal:
  ```bash
  npm install
  ```
- [ ] Wait for installation to complete
- [ ] Start development server:
  ```bash
  npm run dev
  ```
- [ ] Open http://localhost:3000
- [ ] You should see the chat interface (it won't work yet without documents)

### 5. **Ingest Your First Document** (10 minutes)

- [ ] Prepare a CEP-related document (PDF, markdown, or text file)
- [ ] Place it somewhere accessible (e.g., `./documents/test.pdf`)
- [ ] Run ingestion command:
  ```bash
  npm run ingest ./documents/test.pdf "Test Document Title" '{"source_url":"https://example.com","document_type":"Test Document"}'
  ```
- [ ] Wait for processing (may take 1-2 minutes per document)
- [ ] Verify in Supabase Dashboard → Table Editor → `cep_documents` that your document appears
- [ ] Verify in `cep_embeddings` table that embeddings were created

### 6. **Test the Chat** (5 minutes)

- [ ] In the chat interface, ask a question about your ingested document
- [ ] Verify you get a response
- [ ] Verify citations appear at the bottom of the response
- [ ] Try asking about specific terms (like "Section 83(b)" or "ISO") to test hybrid search

### 7. **Deploy to Production** (30 minutes)

#### Deploy to Vercel
- [ ] Push your code to GitHub
- [ ] Go to https://vercel.com
- [ ] Click "Add New Project"
- [ ] Import your GitHub repository
- [ ] In "Environment Variables", add all variables from your `.env.local`:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `OPENAI_API_KEY`
  - `LLAMA_CLOUD_API_KEY`
- [ ] Click "Deploy"
- [ ] Wait for deployment to complete

#### Configure Custom Domain
- [ ] In Vercel dashboard, go to your project → Settings → Domains
- [ ] Add domain: `www.iamcep.com`
- [ ] Follow Vercel's DNS configuration instructions
- [ ] Update your DNS records at your domain registrar
- [ ] Wait for DNS propagation (can take up to 48 hours, usually much faster)
- [ ] Verify site loads at www.iamcep.com

## 📚 Recommended Documents to Ingest

After basic setup, consider ingesting:

- [ ] IRS publications on equity compensation
- [ ] CEP certification study materials
- [ ] SEC guidance documents
- [ ] Company equity compensation policy guides
- [ ] Tax treatment documentation
- [ ] Vesting schedule examples and templates
- [ ] FAQ documents about stock options

## 🐛 Troubleshooting

**"Vector search not working"**
- Verify `match_embeddings` function was created (run it in SQL Editor to test)
- Check that `pgvector` extension is enabled
- Verify embeddings column is `vector(1536)` type

**"PDF processing errors"**
- Verify LlamaCloud API key is correct
- Check your LlamaCloud account has available quota
- Ensure PDF files are readable/not corrupted

**"No search results"**
- Verify documents were ingested (check `cep_documents` table)
- Verify embeddings were created (check `cep_embeddings` table has rows)
- Try a simpler query to test basic functionality

**"Environment variable errors"**
- Ensure `.env.local` exists in project root
- Verify all required variables are set (no empty values)
- Restart dev server after changing environment variables

## 📖 Additional Documentation

- **Quick Start**: See `QUICK_START.md` for condensed setup
- **Full Documentation**: See `README.md` for complete details
- **Detailed Checklist**: See `SETUP_CHECKLIST.md` for step-by-step guide

## ⏱️ Estimated Total Time

- API Keys: 15 minutes
- Database Setup: 10 minutes
- Installation & Testing: 10 minutes
- First Document Ingestion: 10 minutes
- Deployment: 30 minutes

**Total: ~75 minutes**

Good luck! 🚀

