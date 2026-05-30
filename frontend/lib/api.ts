const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface VideoMeta {
  video_id: string;
  url: string;
  title: string;
  platform: string;
  creator: string;
  follower_count?: number;
  views?: number;
  likes?: number;
  comments?: number;
  hashtags?: string[];
  upload_date?: string;
  duration?: number;
  engagement_rate?: number;
  thumbnail_url?: string;
}

export interface IngestResponse {
  success: boolean;
  video_a?: VideoMeta;
  video_b?: VideoMeta;
  message: string;
}

export interface Source {
  video_id: string;
  chunk_index: number;
  text_preview: string;
  relevance_score: number;
}

export async function ingestVideos(urlA: string, urlB: string): Promise<IngestResponse> {
  const res = await fetch(`${API}/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url_a: urlA, url_b: urlB }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Ingest failed");
  }
  return res.json();
}

export async function getMetadata(): Promise<{ video_a?: VideoMeta; video_b?: VideoMeta }> {
  const res = await fetch(`${API}/metadata`);
  return res.json();
}

export async function streamChat(
  question: string,
  history: { role: string; content: string }[],
  onToken: (token: string) => void,
  onSources: (sources: Source[]) => void,
  onDone: () => void,
  onError: (msg: string) => void
) {
  const params = new URLSearchParams({
    question,
    history: JSON.stringify(history),
  });
  const evtSource = new EventSource(`${API}/chat/stream?${params.toString()}`);

  evtSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      if (data.type === "token") onToken(data.content);
      else if (data.type === "sources") onSources(data.sources);
      else if (data.type === "done") { onDone(); evtSource.close(); }
      else if (data.type === "error") { onError(data.message); evtSource.close(); }
    } catch {}
  };

  evtSource.onerror = () => {
    onError("Connection error. Make sure the backend is running.");
    evtSource.close();
  };

  return () => evtSource.close();
}

export function formatNumber(n?: number): string {
  if (n == null) return "—";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return n.toString();
}

export function formatDuration(seconds?: number): string {
  if (!seconds) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
