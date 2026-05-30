"""
rag_chain.py — LangGraph RAG chain with conversation memory, streaming, source citations
"""
import os
from typing import List, TypedDict
from langchain_groq import ChatGroq
from langchain.schema import HumanMessage, AIMessage, SystemMessage
from langgraph.graph import StateGraph, END
from embedder import retrieve_chunks

SYSTEM_PROMPT = """You are an expert social media content analyst AI.
You have access to transcripts and metadata from two videos: Video A and Video B.
When answering questions:
- Always cite which video and which part of the transcript you're referencing
- Be specific with numbers (engagement rates, views, likes, comments)
- Compare both videos when relevant
- Suggest actionable improvements based on what worked
- Keep responses concise but insightful

Format citations like: [Video A - chunk 3] or [Video B - intro section]
"""


class RAGState(TypedDict):
    question: str
    history: List[dict]
    retrieved_chunks: List[dict]
    graded_chunks: List[dict]
    answer: str
    sources: List[dict]


def retrieve_node(state: RAGState) -> RAGState:
    question = state["question"]
    all_chunks = retrieve_chunks(question, n_results=8)
    state["retrieved_chunks"] = all_chunks
    return state


def grade_node(state: RAGState) -> RAGState:
    chunks = state["retrieved_chunks"]
    graded = [c for c in chunks if c.get("relevance_score", 0) >= 0.25]
    if len(graded) < 2 and chunks:
        graded = chunks[:4]
    state["graded_chunks"] = graded
    return state


def generate_node(state: RAGState) -> RAGState:
    question = state["question"]
    chunks = state["graded_chunks"]
    history = state["history"]

    context_parts = []
    for c in chunks:
        vid = c["video_id"]
        idx = c["chunk_index"]
        text = c["text"]
        meta = c.get("metadata", {})
        eng = meta.get("engagement_rate", 0)
        creator = meta.get("creator", "Unknown")
        context_parts.append(
            f"[Video {vid} | chunk {idx} | creator: {creator} | engagement: {eng:.2f}%]\n{text}"
        )
    context_str = "\n\n---\n\n".join(context_parts)

    messages = [SystemMessage(content=SYSTEM_PROMPT)]
    for turn in history[-6:]:
        if turn["role"] == "user":
            messages.append(HumanMessage(content=turn["content"]))
        else:
            messages.append(AIMessage(content=turn["content"]))

    user_message = f"""Context from video transcripts:
{context_str}

Question: {question}

Answer based on the context above. Cite sources."""

    messages.append(HumanMessage(content=user_message))

    llm = ChatGroq(
        model="llama-3.3-70b-versatile",
        api_key=os.getenv("GROQ_API_KEY", ""),
        temperature=0.3,
    )

    response = llm.invoke(messages)
    state["answer"] = response.content
    state["sources"] = [
        {
            "video_id": c["video_id"],
            "chunk_index": c["chunk_index"],
            "text_preview": c["text"][:120] + "...",
            "relevance_score": c.get("relevance_score", 0),
        }
        for c in chunks
    ]
    return state


def build_rag_graph():
    graph = StateGraph(RAGState)
    graph.add_node("retrieve", retrieve_node)
    graph.add_node("grade", grade_node)
    graph.add_node("generate", generate_node)

    graph.set_entry_point("retrieve")
    graph.add_edge("retrieve", "grade")
    graph.add_edge("grade", "generate")
    graph.add_edge("generate", END)

    return graph.compile()


_rag_graph = None


def get_rag_graph():
    global _rag_graph
    if _rag_graph is None:
        _rag_graph = build_rag_graph()
    return _rag_graph


def run_rag(question: str, history: List[dict]) -> dict:
    graph = get_rag_graph()
    result = graph.invoke({
        "question": question,
        "history": history,
        "retrieved_chunks": [],
        "graded_chunks": [],
        "answer": "",
        "sources": [],
    })
    return {
        "answer": result["answer"],
        "sources": result["sources"],
    }