"""
embedder.py — chunk transcripts, embed with BGE-small, store in ChromaDB
"""
import os
from typing import List
from models import VideoMetadata

import chromadb
from chromadb.config import Settings
from sentence_transformers import SentenceTransformer

CHROMA_DIR = os.getenv("CHROMA_PERSIST_DIR", "./chroma_db")
COLLECTION_NAME = "video_transcripts"
CHUNK_SIZE = 500       # tokens (approx chars / 4)
CHUNK_OVERLAP = 50

_model: SentenceTransformer = None
_client: chromadb.Client = None
_collection = None


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        print("[INFO] Loading BGE-small embedding model...")
        _model = SentenceTransformer("BAAI/bge-small-en-v1.5")
    return _model


def _get_collection():
    global _client, _collection
    if _collection is None:
        _client = chromadb.PersistentClient(
            path=CHROMA_DIR,
            settings=Settings(anonymized_telemetry=False)
        )
        _collection = _client.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"}
        )
    return _collection


def _char_chunks(text: str, chunk_size: int = CHUNK_SIZE * 4, overlap: int = CHUNK_OVERLAP * 4) -> List[str]:
    """Split text into overlapping character-based chunks."""
    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunk = text[start:end]
        if chunk.strip():
            chunks.append(chunk)
        start = end - overlap
        if start >= len(text):
            break
    return chunks


def embed_and_store(transcript: str, meta: VideoMetadata) -> int:
    """
    Chunk transcript, embed, store in ChromaDB with metadata tags.
    Returns number of chunks stored.
    """
    if not transcript or not transcript.strip():
        print(f"[WARN] Empty transcript for video {meta.video_id}, skipping embed.")
        return 0

    # Delete existing chunks for this video_id to allow re-ingestion
    collection = _get_collection()
    existing = collection.get(where={"video_id": meta.video_id})
    if existing["ids"]:
        collection.delete(ids=existing["ids"])
        print(f"[INFO] Deleted {len(existing['ids'])} old chunks for video {meta.video_id}")

    chunks = _char_chunks(transcript)
    if not chunks:
        return 0

    model = _get_model()
    # BGE-small works best with this instruction prefix for retrieval
    prefixed = [f"Represent this sentence for searching relevant passages: {c}" for c in chunks]
    embeddings = model.encode(prefixed, normalize_embeddings=True, show_progress_bar=False).tolist()

    ids = [f"{meta.video_id}_chunk_{i}" for i in range(len(chunks))]
    metadatas = [
        {
            "video_id": meta.video_id,
            "chunk_index": i,
            "url": meta.url,
            "title": meta.title,
            "platform": meta.platform,
            "creator": meta.creator,
            "views": meta.views or 0,
            "likes": meta.likes or 0,
            "comments": meta.comments or 0,
            "engagement_rate": meta.engagement_rate or 0.0,
            "duration": meta.duration or 0,
            "upload_date": meta.upload_date or "",
            "hashtags": ",".join(meta.hashtags),
        }
        for i in range(len(chunks))
    ]

    collection.upsert(
        ids=ids,
        embeddings=embeddings,
        documents=chunks,
        metadatas=metadatas,
    )
    print(f"[INFO] Stored {len(chunks)} chunks for video {meta.video_id} ({meta.platform})")
    return len(chunks)


def retrieve_chunks(query: str, n_results: int = 6, video_id: str = None) -> List[dict]:
    """
    Semantic search over stored chunks.
    Returns list of {text, video_id, chunk_index, metadata}.
    """
    collection = _get_collection()
    model = _get_model()

    query_embedding = model.encode(
        [f"Represent this sentence for searching relevant passages: {query}"],
        normalize_embeddings=True
    ).tolist()

    where_filter = {"video_id": video_id} if video_id else None
    results = collection.query(
        query_embeddings=query_embedding,
        n_results=min(n_results, collection.count() or 1),
        where=where_filter,
        include=["documents", "metadatas", "distances"]
    )

    chunks = []
    for i, doc in enumerate(results["documents"][0]):
        meta = results["metadatas"][0][i]
        distance = results["distances"][0][i]
        chunks.append({
            "text": doc,
            "video_id": meta.get("video_id", ""),
            "chunk_index": meta.get("chunk_index", i),
            "title": meta.get("title", ""),
            "platform": meta.get("platform", ""),
            "creator": meta.get("creator", ""),
            "relevance_score": round(1 - distance, 4),
            "metadata": meta,
        })
    return chunks


def get_collection_stats() -> dict:
    collection = _get_collection()
    total = collection.count()
    a_count = len(collection.get(where={"video_id": "A"})["ids"])
    b_count = len(collection.get(where={"video_id": "B"})["ids"])
    return {"total_chunks": total, "video_a_chunks": a_count, "video_b_chunks": b_count}
