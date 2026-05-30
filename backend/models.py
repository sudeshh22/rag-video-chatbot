from pydantic import BaseModel
from typing import Optional, List


class VideoMetadata(BaseModel):
    video_id: str          # "A" or "B"
    url: str
    title: str
    platform: str          # "youtube" | "instagram"
    creator: str
    follower_count: Optional[int] = None
    views: Optional[int] = None
    likes: Optional[int] = None
    comments: Optional[int] = None
    hashtags: List[str] = []
    upload_date: Optional[str] = None
    duration: Optional[int] = None   # seconds
    engagement_rate: Optional[float] = None
    thumbnail_url: Optional[str] = None


class IngestRequest(BaseModel):
    url_a: str
    url_b: str


class IngestResponse(BaseModel):
    success: bool
    video_a: Optional[VideoMetadata] = None
    video_b: Optional[VideoMetadata] = None
    message: str


class ChatMessage(BaseModel):
    role: str   # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    question: str
    history: List[ChatMessage] = []


class SourceChunk(BaseModel):
    video_id: str
    chunk_index: int
    text: str
    start_char: Optional[int] = None
