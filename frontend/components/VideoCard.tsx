"use client";
import { VideoMeta, formatNumber, formatDuration } from "../lib/api";
import { Eye, Heart, MessageCircle, Clock, Calendar, Users, TrendingUp, Youtube, Instagram } from "lucide-react";

interface Props {
  meta: VideoMeta;
  label: "A" | "B";
}

export default function VideoCard({ meta, label }: Props) {
  const isYT = meta.platform === "youtube";
  const color = label === "A" ? "from-blue-600 to-cyan-500" : "from-purple-600 to-pink-500";
  const border = label === "A" ? "border-blue-500/30" : "border-purple-500/30";
  const badge = label === "A" ? "bg-blue-500" : "bg-purple-500";

  const engagementColor =
    (meta.engagement_rate ?? 0) >= 5
      ? "text-green-400"
      : (meta.engagement_rate ?? 0) >= 2
      ? "text-yellow-400"
      : "text-red-400";

  return (
    <div className={`rounded-2xl border ${border} bg-[#111827] overflow-hidden flex flex-col`}>
      {/* Thumbnail */}
      <div className="relative h-44 bg-[#1a2234] overflow-hidden">
        {meta.thumbnail_url ? (
          <img
            src={meta.thumbnail_url}
            alt={meta.title}
            className="w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        ) : (
          <div className={`w-full h-full bg-gradient-to-br ${color} opacity-20 flex items-center justify-center`}>
            <span className="text-5xl font-black text-white opacity-30">Video {label}</span>
          </div>
        )}
        {/* Label badge */}
        <div className={`absolute top-3 left-3 ${badge} text-white text-xs font-bold px-2 py-1 rounded-lg`}>
          Video {label}
        </div>
        {/* Platform badge */}
        <div className="absolute top-3 right-3 bg-black/60 backdrop-blur text-white text-xs px-2 py-1 rounded-lg flex items-center gap-1">
          {isYT ? <Youtube size={12} /> : <Instagram size={12} />}
          {isYT ? "YouTube" : "Instagram"}
        </div>
        {/* Duration */}
        {meta.duration && (
          <div className="absolute bottom-3 right-3 bg-black/70 text-white text-xs px-2 py-0.5 rounded">
            {formatDuration(meta.duration)}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4 flex flex-col gap-3 flex-1">
        <h3 className="font-semibold text-sm text-white leading-snug line-clamp-2">{meta.title || "Untitled"}</h3>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Users size={12} />
          <span className="font-medium text-slate-300">{meta.creator}</span>
          {meta.follower_count && (
            <span className="ml-auto text-slate-500">{formatNumber(meta.follower_count)} followers</span>
          )}
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-2">
          <Stat icon={<Eye size={12} />} label="Views" value={formatNumber(meta.views)} />
          <Stat icon={<Heart size={12} />} label="Likes" value={formatNumber(meta.likes)} />
          <Stat icon={<MessageCircle size={12} />} label="Comments" value={formatNumber(meta.comments)} />
          <Stat icon={<Clock size={12} />} label="Duration" value={formatDuration(meta.duration)} />
        </div>

        {/* Engagement rate */}
        <div className="flex items-center justify-between bg-[#1a2234] rounded-xl px-4 py-2.5">
          <div className="flex items-center gap-2 text-slate-400 text-xs">
            <TrendingUp size={14} />
            <span>Engagement Rate</span>
          </div>
          <span className={`text-base font-bold ${engagementColor}`}>
            {meta.engagement_rate != null ? meta.engagement_rate.toFixed(2) + "%" : "—"}
          </span>
        </div>

        {/* Hashtags */}
        {meta.hashtags && meta.hashtags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {meta.hashtags.slice(0, 6).map((tag) => (
              <span key={tag} className="text-[10px] bg-[#1a2234] text-slate-400 px-2 py-0.5 rounded-full">
                {tag}
              </span>
            ))}
          </div>
        )}

        {meta.upload_date && (
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-auto">
            <Calendar size={11} />
            {meta.upload_date}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-[#0d1520] rounded-lg px-3 py-2">
      <div className="flex items-center gap-1 text-[10px] text-slate-500 mb-0.5">
        {icon}
        {label}
      </div>
      <div className="text-sm font-semibold text-white">{value}</div>
    </div>
  );
}
