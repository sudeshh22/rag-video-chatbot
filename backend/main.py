"""
main.py — FastAPI backend
Endpoints:
  POST /ingest       — take 2 video URLs, run pipeline
  POST /chat         — ask a question, get answer + sources
  GET  /chat/stream  — SSE streaming chat
  GET  /metadata     — return stored video metadata
  GET  /health       — health check
"""
import os
import json
import asyncio
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv

load_dotenv()

from models import IngestRequest, IngestResponse, VideoMetadata, ChatRequest
from ingest import fetch_video
from embedder import embed_and_store, get_collection_stats
from rag_chain import run_rag

# ── In-memory store for video metadata ────────────────────────────
video_store: dict[str, VideoMetadata] = {}


# ── App ────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("[INFO] RAG Video Chatbot backend starting...")
    yield
    print("[INFO] Shutting down.")


app = FastAPI(title="RAG Video Chatbot API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        os.getenv("FRONTEND_URL", "http://localhost:3000"),
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Routes ─────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    stats = get_collection_stats()
    return {
        "status": "ok",
        "videos_loaded": list(video_store.keys()),
        "vector_db": stats,
    }


@app.post("/ingest", response_model=IngestResponse)
async def ingest(req: IngestRequest):
    """
    Accepts two video URLs, fetches transcripts + metadata,
    embeds and stores in ChromaDB.
    """
    results = {}
    errors = []

    for vid_id, url in [("A", req.url_a), ("B", req.url_b)]:
        try:
            print(f"[INFO] Fetching video {vid_id}: {url}")
            transcript, meta = fetch_video(url, vid_id)
            chunks_stored = embed_and_store(transcript, meta)
            video_store[vid_id] = meta
            results[vid_id] = meta
            print(f"[INFO] Video {vid_id} done — {chunks_stored} chunks stored")
        except Exception as e:
            err_msg = f"Video {vid_id} failed: {str(e)}"
            print(f"[ERROR] {err_msg}")
            errors.append(err_msg)

    if not results:
        raise HTTPException(status_code=500, detail="; ".join(errors))

    return IngestResponse(
        success=True,
        video_a=results.get("A"),
        video_b=results.get("B"),
        message=f"Ingested {len(results)} video(s). " + ("; ".join(errors) if errors else ""),
    )


@app.get("/metadata")
async def get_metadata():
    """Return stored video metadata for the frontend cards."""
    return {
        "video_a": video_store.get("A"),
        "video_b": video_store.get("B"),
    }


@app.post("/chat")
async def chat(req: ChatRequest):
    """Non-streaming chat endpoint."""
    if not video_store:
        raise HTTPException(status_code=400, detail="No videos ingested yet. Call /ingest first.")
    history = [m.dict() for m in req.history]
    result = run_rag(req.question, history)
    return result


@app.get("/chat/stream")
async def chat_stream(question: str, history: str = "[]"):
    """
    SSE streaming chat endpoint.
    Query params: question (str), history (JSON string of messages)
    """
    if not video_store:
        async def error_stream():
            yield "data: " + json.dumps({"error": "No videos ingested yet."}) + "\n\n"
        return StreamingResponse(error_stream(), media_type="text/event-stream")

    try:
        history_list = json.loads(history)
    except Exception:
        history_list = []

    async def event_stream():
        try:
            # Run RAG (synchronous — wrap in thread)
            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(None, run_rag, question, history_list)

            answer: str = result["answer"]
            sources: list = result["sources"]

            # Stream answer token by token (word-level simulation for smooth UX)
            words = answer.split(" ")
            for i, word in enumerate(words):
                chunk = word + (" " if i < len(words) - 1 else "")
                yield "data: " + json.dumps({"type": "token", "content": chunk}) + "\n\n"
                await asyncio.sleep(0.02)

            # Send sources at the end
            yield "data: " + json.dumps({"type": "sources", "sources": sources}) + "\n\n"
            yield "data: " + json.dumps({"type": "done"}) + "\n\n"

        except Exception as e:
            yield "data: " + json.dumps({"type": "error", "message": str(e)}) + "\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        }
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=int(os.getenv("PORT", 8000)),
        reload=True,
    )
