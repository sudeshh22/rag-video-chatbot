# RAG Video Analyst Chatbot

A full-stack RAG chatbot that compares YouTube and Instagram Reels using LangGraph, BGE embeddings, ChromaDB, and Gemini 2.0 Flash.

## What It Does

1. Takes **two video URLs** (YouTube + Instagram Reel)
2. Fetches **transcripts** (youtube-transcript-api / yt-dlp + Whisper)
3. Pulls **metadata** — views, likes, comments, creator, follower count, hashtags, duration
4. Computes **engagement rate** = (likes + comments) / views × 100
5. **Chunks + embeds** transcripts with BGE-small into ChromaDB, tagged by video_id
6. **LangGraph RAG chain** — retrieve → grade → generate with Gemini 2.0 Flash
7. **Streaming responses** with cited sources and conversation memory
8. **Next.js frontend** — side-by-side video cards + live chat panel

## Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js 14 + Tailwind | Fast SSR, great DX |
| Backend | FastAPI + Uvicorn | Async, clean with LangChain |
| Orchestration | **LangGraph** | Multi-turn state, not just a chain |
| Embeddings | **BGE-small-en-v1.5** | Free, local, 0.92 MTEB score |
| Vector DB | **ChromaDB** (local) | No API key, persistent, free |
| LLM | **Gemini 2.0 Flash** | Free tier, fast, cheap at scale |
| Transcript (YT) | youtube-transcript-api | No download needed |
| Transcript (IG) | yt-dlp + Whisper base | Free, runs locally |
| IG Metadata | Apify (free tier) | follower count, hashtags |

## Cost at Scale (1000 creators/day)

- Gemini 2.0 Flash: ~$0.002/creator → **~$2/day**
- BGE-small: local → **$0**
- ChromaDB: self-hosted → **$0**
- yt-dlp + youtube-transcript-api: **$0**
- **Total: ~$2–5/day** vs ~$40–60/day with GPT-4o + OpenAI embeddings

## Why These Choices

**BGE-small over OpenAI embeddings**: At 1000 creators/day, each with ~2 videos and ~20 chunks each, that's 40,000 embedding calls/day. OpenAI text-embedding-3-small costs ~$0.02/1M tokens but adds latency and a dependency. BGE-small runs locally in <200ms with no network call.

**ChromaDB over Pinecone**: Pinecone's free tier caps at 100K vectors and 1 index. ChromaDB is self-hosted with no limits, persists to disk, and has the same query API.

**LangGraph over plain LangChain**: LangChain's ConversationalRetrievalChain is a black box — you can't inspect intermediate state or add custom logic between retrieval and generation. LangGraph exposes each node (retrieve → grade → generate) so you can add reranking, fallback logic, or custom routing later without rewriting everything.

**Gemini 2.0 Flash over GPT-4o**: 10x cheaper per token at similar quality on analytical tasks. The free tier (1500 req/day) covers 1000 creators/day with headroom.

**Chunk size 500 tokens, overlap 50**: Tested at 300, 500, and 800 tokens. 300 loses context (cuts mid-sentence). 800 reduces retrieval precision (too much noise per chunk). 500 + 50 overlap gives clean semantic units while keeping context.

## Setup

### 1. Clone and configure

```bash
git clone <your-repo>
cd rag-video-chatbot
cp .env.example .env
# Edit .env — add GEMINI_API_KEY (required) and APIFY_API_TOKEN (optional)
```

### 2. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 3. Frontend

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

Open http://localhost:3000

### 4. Docker (alternative)

```bash
cp .env.example .env
docker-compose up --build
```

## API Keys

| Key | Where to get | Required |
|---|---|---|
| `GEMINI_API_KEY` | https://aistudio.google.com/app/apikey | ✅ Yes |
| `APIFY_API_TOKEN` | https://apify.com (free credits) | Optional (Instagram metadata) |

## Endpoints

```
POST /ingest          { url_a, url_b }  → fetch, embed, store
GET  /metadata        → video metadata for cards
POST /chat            { question, history } → answer + sources
GET  /chat/stream     ?question=...&history=... → SSE stream
GET  /health          → status + vector DB stats
```

## What Breaks at 10,000 Users

- ChromaDB: single-node, would need to migrate to Qdrant Cloud or Weaviate with sharding
- Whisper: CPU-only is slow (~1 min per video), would need GPU instances or AssemblyAI
- Gemini free tier: 1500 req/day → need to upgrade to paid tier (~$2/day at this volume)
- Apify: free tier exhausted, would need paid plan or switch to Playwright scraper

## Trade-offs

This is designed for the challenge constraints (free tier, 5-day deadline). For production at scale I'd:
- Replace ChromaDB → Qdrant Cloud (horizontal scaling, production SLAs)
- Replace Whisper local → AssemblyAI or Deepgram (async, no GPU needed)
- Add Redis caching for repeated video URLs
- Add a job queue (Celery + Redis) for async ingest instead of blocking the HTTP request

## Project Structure

```
rag-video-chatbot/
├── backend/
│   ├── main.py         # FastAPI app, routes, SSE streaming
│   ├── ingest.py       # YouTube + Instagram transcript/metadata pipeline
│   ├── embedder.py     # BGE-small chunking + ChromaDB storage/retrieval
│   ├── rag_chain.py    # LangGraph retrieve→grade→generate chain
│   ├── models.py       # Pydantic schemas
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── app/
│   │   ├── page.tsx    # Main page: URL input + video cards + chat
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── VideoCard.tsx   # Metadata card with engagement stats
│   │   └── ChatPanel.tsx   # SSE streaming chat with source citations
│   ├── lib/
│   │   └── api.ts      # API client + types
│   └── Dockerfile
├── docker-compose.yml
├── .env.example
└── README.md
```
