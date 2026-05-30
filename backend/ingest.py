"""
ingest.py — transcript + metadata pipeline for YouTube and Instagram
"""
import os
import re
import json
import tempfile
import subprocess
from typing import Optional
from models import VideoMetadata

try:
    from youtube_transcript_api import YouTubeTranscriptApi
except ImportError:
    YouTubeTranscriptApi = None

try:
    from apify_client import ApifyClient
except ImportError:
    ApifyClient = None


def _compute_engagement(likes: Optional[int], comments: Optional[int], views: Optional[int]) -> Optional[float]:
    if views and views > 0 and (likes is not None or comments is not None):
        l = likes or 0
        c = comments or 0
        return round((l + c) / views * 100, 4)
    return None


def _extract_youtube_id(url: str) -> Optional[str]:
    patterns = [
        r"(?:v=|/shorts/|youtu\.be/)([A-Za-z0-9_-]{11})",
    ]
    for p in patterns:
        m = re.search(p, url)
        if m:
            return m.group(1)
    return None


def _is_instagram(url: str) -> bool:
    return "instagram.com" in url


def fetch_youtube(url: str, video_id: str) -> tuple[str, VideoMetadata]:
    """Returns (transcript_text, VideoMetadata)"""
    yt_id = _extract_youtube_id(url)
    if not yt_id:
        raise ValueError(f"Cannot extract YouTube ID from URL: {url}")

    # --- Transcript ---
    transcript_text = ""
    if YouTubeTranscriptApi:
        try:
            api = YouTubeTranscriptApi()
            fetched = api.fetch(yt_id)
            transcript_text = " ".join(s.text for s in fetched.snippets)
        except Exception as e:
            print(f"[WARN] youtube-transcript-api failed: {e}, falling back to yt-dlp")

    if not transcript_text:
        transcript_text = _ytdlp_transcript(url)

    # --- Metadata via yt-dlp ---
    meta = _ytdlp_metadata(url)
    title = meta.get("title", "Untitled")
    creator = meta.get("uploader") or meta.get("channel") or "Unknown"
    views = meta.get("view_count")
    likes = meta.get("like_count")
    comments = meta.get("comment_count")
    hashtags = meta.get("tags", [])[:10]
    upload_date = meta.get("upload_date")
    duration = meta.get("duration")
    thumbnail_url = meta.get("thumbnail")
    follower_count = meta.get("channel_follower_count")

    engagement_rate = _compute_engagement(likes, comments, views)

    return transcript_text, VideoMetadata(
        video_id=video_id,
        url=url,
        title=title,
        platform="youtube",
        creator=creator,
        follower_count=follower_count,
        views=views,
        likes=likes,
        comments=comments,
        hashtags=hashtags,
        upload_date=upload_date,
        duration=duration,
        engagement_rate=engagement_rate,
        thumbnail_url=thumbnail_url,
    )


def _ytdlp_metadata(url: str) -> dict:
    try:
        result = subprocess.run(
            ["yt-dlp", "--dump-json", "--no-download", url],
            capture_output=True, text=True, timeout=60
        )
        if result.returncode == 0 and result.stdout.strip():
            return json.loads(result.stdout.strip().splitlines()[0])
    except Exception as e:
        print(f"[WARN] yt-dlp metadata failed: {e}")
    return {}


def _ytdlp_transcript(url: str) -> str:
    """Download audio and transcribe with Whisper as fallback."""
    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            audio_path = os.path.join(tmpdir, "audio.mp3")
            result = subprocess.run(
                ["yt-dlp", "-x", "--audio-format", "mp3", "-o", audio_path, url],
                capture_output=True, timeout=120
            )
            if result.returncode != 0:
                return ""
            import whisper
            model = whisper.load_model("base")
            res = model.transcribe(audio_path)
            return res.get("text", "")
    except Exception as e:
        print(f"[WARN] Whisper fallback failed: {e}")
    return ""


def fetch_instagram(url: str, video_id: str) -> tuple[str, VideoMetadata]:
    """Returns (transcript_text, VideoMetadata)"""
    meta = {}
    apify_token = os.getenv("APIFY_API_TOKEN", "")
    if apify_token and ApifyClient:
        meta = _apify_instagram_meta(url, apify_token)

    if not meta:
        meta = _ytdlp_metadata(url)

    title = meta.get("title") or meta.get("caption", "")[:80] or "Instagram Reel"
    creator = meta.get("owner", {}).get("username") if isinstance(meta.get("owner"), dict) else (
        meta.get("uploader") or meta.get("channel") or "Unknown"
    )
    views = meta.get("videoViewCount") or meta.get("view_count")
    likes = meta.get("likesCount") or meta.get("like_count")
    comments = meta.get("commentsCount") or meta.get("comment_count")
    hashtags = _extract_hashtags(meta.get("caption", "") or meta.get("description", ""))
    upload_date = meta.get("timestamp") or meta.get("upload_date")
    duration = meta.get("videoDuration") or meta.get("duration")
    follower_count = meta.get("ownerFollowersCount") or meta.get("channel_follower_count")
    thumbnail_url = meta.get("displayUrl") or meta.get("thumbnail")

    engagement_rate = _compute_engagement(likes, comments, views)

    transcript_text = _ytdlp_transcript(url)

    if not transcript_text:
        transcript_text = "[No transcript available — video may have no speech or Whisper model not installed]"

    return transcript_text, VideoMetadata(
        video_id=video_id,
        url=url,
        title=title,
        platform="instagram",
        creator=creator,
        follower_count=follower_count,
        views=views,
        likes=likes,
        comments=comments,
        hashtags=hashtags,
        upload_date=str(upload_date) if upload_date else None,
        duration=int(duration) if duration else None,
        engagement_rate=engagement_rate,
        thumbnail_url=thumbnail_url,
    )


def _apify_instagram_meta(url: str, token: str) -> dict:
    try:
        client = ApifyClient(token)
        run = client.actor("apify/instagram-scraper").call(run_input={
            "directUrls": [url],
            "resultsType": "posts",
            "resultsLimit": 1,
        })
        items = list(client.dataset(run["defaultDatasetId"]).iterate_items())
        return items[0] if items else {}
    except Exception as e:
        print(f"[WARN] Apify scrape failed: {e}")
    return {}


def _extract_hashtags(text: str) -> list:
    return re.findall(r"#\w+", text)[:15]


def fetch_video(url: str, video_id: str) -> tuple[str, VideoMetadata]:
    """Detect platform and route accordingly."""
    if _is_instagram(url):
        return fetch_instagram(url, video_id)
    else:
        return fetch_youtube(url, video_id)