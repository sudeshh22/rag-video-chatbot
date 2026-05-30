"use client";
import { useState } from "react";
import { ingestVideos, VideoMeta } from "../lib/api";
import VideoCard from "../components/VideoCard";
import ChatPanel from "../components/ChatPanel";
import { Youtube, Instagram, Loader2, Zap, AlertCircle, CheckCircle2 } from "lucide-react";
import clsx from "clsx";

export default function Home() {
  const [urlA, setUrlA] = useState("");
  const [urlB, setUrlB] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [videoA, setVideoA] = useState<VideoMeta | null>(null);
  const [videoB, setVideoB] = useState<VideoMeta | null>(null);

  const handleIngest = async () => {
    if (!urlA.trim() || !urlB.trim()) {
      setError("Please enter both video URLs.");
      return;
    }
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await ingestVideos(urlA.trim(), urlB.trim());
      if (res.video_a) setVideoA(res.video_a);
      if (res.video_b) setVideoB(res.video_b);
      setSuccess(res.message || "Videos loaded successfully!");
    } catch (e: any) {
      setError(e.message || "Failed to ingest videos.");
    } finally {
      setLoading(false);
    }
  };

  const videosLoaded = !!(videoA && videoB);

  return (
    <div className="min-h-screen bg-[#0a0e1a] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#1f2d45] bg-[#0a0e1a]/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center">
              <Zap size={16} className="text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">RAG Video Analyst</h1>
              <p className="text-[10px] text-slate-500">LangGraph · BGE · ChromaDB · Gemini</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={clsx(
              "text-xs px-3 py-1 rounded-full border",
              videosLoaded
                ? "bg-green-500/10 text-green-400 border-green-500/20"
                : "bg-slate-500/10 text-slate-500 border-slate-500/20"
            )}>
              {videosLoaded ? "● Videos loaded" : "○ No videos"}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-6 py-6 flex flex-col gap-6 flex-1">
        {/* URL Input Card */}
        <div className="bg-[#111827] border border-[#1f2d45] rounded-2xl p-6">
          <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-brand-500/20 text-brand-400 flex items-center justify-center text-xs">1</span>
            Enter two video URLs
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <UrlInput
              label="Video A"
              icon={<Youtube size={14} className="text-red-400" />}
              placeholder="YouTube URL (youtube.com/...)"
              value={urlA}
              onChange={setUrlA}
              color="blue"
            />
            <UrlInput
              label="Video B"
              icon={<Instagram size={14} className="text-pink-400" />}
              placeholder="Instagram Reels URL (instagram.com/reel/...)"
              value={urlB}
              onChange={setUrlB}
              color="purple"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 mb-4">
              <AlertCircle size={14} />
              {error}
            </div>
          )}
          {success && (
            <div className="flex items-center gap-2 text-sm text-green-400 bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 mb-4">
              <CheckCircle2 size={14} />
              {success}
            </div>
          )}

          <button
            onClick={handleIngest}
            disabled={loading}
            className={clsx(
              "w-full py-3 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2",
              loading
                ? "bg-brand-500/50 text-white cursor-not-allowed"
                : "bg-brand-500 hover:bg-brand-600 text-white shadow-lg shadow-brand-500/20 hover:shadow-brand-500/30"
            )}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Fetching transcripts & metadata...
              </>
            ) : (
              <>
                <Zap size={16} />
                Analyze Videos
              </>
            )}
          </button>
          {loading && (
            <p className="text-xs text-slate-500 text-center mt-3">
              This may take 1–2 minutes — fetching transcripts, computing embeddings...
            </p>
          )}
        </div>

        {/* Bottom: Video Cards + Chat */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1">
          {/* Video Cards */}
          <div className="lg:col-span-1 space-y-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-brand-500/20 text-brand-400 flex items-center justify-center text-xs">2</span>
              Video stats
            </h2>
            {videoA ? (
              <VideoCard meta={videoA} label="A" />
            ) : (
              <EmptyCard label="A" color="blue" />
            )}
            {videoB ? (
              <VideoCard meta={videoB} label="B" />
            ) : (
              <EmptyCard label="B" color="purple" />
            )}
          </div>

          {/* Chat Panel */}
          <div className="lg:col-span-2 flex flex-col min-h-[600px]">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
              <span className="w-5 h-5 rounded-md bg-brand-500/20 text-brand-400 flex items-center justify-center text-xs">3</span>
              Ask the AI
            </h2>
            <div className="flex-1">
              <ChatPanel videosLoaded={videosLoaded} />
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#1f2d45] py-4 text-center text-xs text-slate-600">
        Built with LangGraph · BGE-small · ChromaDB · Gemini 2.0 Flash · Next.js · FastAPI
      </footer>
    </div>
  );
}

function UrlInput({
  label, icon, placeholder, value, onChange, color
}: {
  label: string;
  icon: React.ReactNode;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  color: "blue" | "purple";
}) {
  const border = color === "blue" ? "focus-within:border-blue-500/50" : "focus-within:border-purple-500/50";
  const badge = color === "blue" ? "bg-blue-500" : "bg-purple-500";
  return (
    <div>
      <label className="flex items-center gap-2 text-xs text-slate-400 mb-2">
        <span className={`${badge} text-white text-[10px] font-bold px-1.5 py-0.5 rounded`}>{label}</span>
        {icon}
        <span>{label === "A" ? "YouTube" : "Instagram Reel"}</span>
      </label>
      <input
        type="url"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={clsx(
          "w-full bg-[#0d1520] border border-[#1f2d45] rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-colors",
          border
        )}
      />
    </div>
  );
}

function EmptyCard({ label, color }: { label: string; color: "blue" | "purple" }) {
  const gradient = color === "blue" ? "from-blue-500/5 to-cyan-500/5" : "from-purple-500/5 to-pink-500/5";
  const border = color === "blue" ? "border-blue-500/10" : "border-purple-500/10";
  return (
    <div className={`rounded-2xl border ${border} bg-gradient-to-br ${gradient} h-48 flex items-center justify-center`}>
      <p className="text-sm text-slate-600">Video {label} will appear here</p>
    </div>
  );
}
