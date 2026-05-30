"use client";
import { useState, useRef, useEffect } from "react";
import { streamChat, Source } from "../lib/api";
import { Send, Bot, User, BookOpen, ChevronDown, ChevronUp, Zap } from "lucide-react";
import clsx from "clsx";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  streaming?: boolean;
}

const QUICK_QUESTIONS = [
  "Why did Video A get more engagement than Video B?",
  "What's the engagement rate of each video?",
  "Compare the hooks in the first 5 seconds",
  "Who's the creator of Video B and their follower count?",
  "Suggest improvements for B based on what worked in A",
];

interface Props {
  videosLoaded: boolean;
}

export default function ChatPanel({ videosLoaded }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (question: string) => {
    if (!question.trim() || loading || !videosLoaded) return;

    const userMsg: Message = { role: "user", content: question };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    // Add empty assistant message for streaming
    const assistantIdx = messages.length + 1;
    setMessages((prev) => [
      ...prev,
      { role: "assistant", content: "", streaming: true },
    ]);

    const history = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    let accumulated = "";

    streamChat(
      question,
      history,
      // onToken
      (token) => {
        accumulated += token;
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: accumulated,
            streaming: true,
          };
          return updated;
        });
      },
      // onSources
      (sources) => {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            ...updated[updated.length - 1],
            sources,
          };
          return updated;
        });
      },
      // onDone
      () => {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            ...updated[updated.length - 1],
            streaming: false,
          };
          return updated;
        });
        setLoading(false);
      },
      // onError
      (err) => {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: `⚠️ Error: ${err}`,
            streaming: false,
          };
          return updated;
        });
        setLoading(false);
      }
    );
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#111827] rounded-2xl border border-[#1f2d45] overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#1f2d45] flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center">
          <Bot size={16} className="text-white" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-white">Video Analyst AI</h2>
          <p className="text-xs text-slate-500">
            {videosLoaded ? "Ready — ask anything about your videos" : "Load two videos to begin"}
          </p>
        </div>
        <div className={clsx(
          "ml-auto w-2 h-2 rounded-full",
          videosLoaded ? "bg-green-400 animate-pulse" : "bg-slate-600"
        )} />
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center gap-4 py-8">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-500/20 to-purple-600/20 border border-brand-500/20 flex items-center justify-center">
              <Zap size={24} className="text-brand-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-white mb-1">Ask anything about your videos</p>
              <p className="text-xs text-slate-500">Engagement, transcripts, hooks, creator stats</p>
            </div>
            {videosLoaded && (
              <div className="w-full space-y-2 mt-2">
                <p className="text-xs text-slate-500 font-medium">Quick questions:</p>
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => sendMessage(q)}
                    className="w-full text-left text-xs bg-[#1a2234] hover:bg-[#1f2d45] text-slate-300 px-3 py-2.5 rounded-xl transition-colors border border-[#1f2d45] hover:border-brand-500/30"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {messages.map((msg, i) => (
          <MessageBubble key={i} msg={msg} />
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-[#1f2d45]">
        <div className={clsx(
          "flex items-end gap-2 bg-[#0d1520] border rounded-xl px-4 py-3 transition-colors",
          videosLoaded ? "border-[#1f2d45] focus-within:border-brand-500/50" : "border-[#1f2d45] opacity-50"
        )}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder={videosLoaded ? "Ask about your videos..." : "Ingest two videos first"}
            disabled={!videosLoaded || loading}
            rows={1}
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 resize-none outline-none max-h-32 overflow-y-auto"
            style={{ lineHeight: "1.5" }}
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!videosLoaded || loading || !input.trim()}
            className={clsx(
              "w-8 h-8 rounded-lg flex items-center justify-center transition-all flex-shrink-0",
              input.trim() && videosLoaded && !loading
                ? "bg-brand-500 hover:bg-brand-600 text-white"
                : "bg-[#1a2234] text-slate-500 cursor-not-allowed"
            )}
          >
            <Send size={14} />
          </button>
        </div>
        <p className="text-[10px] text-slate-600 mt-2 text-center">
          Shift+Enter for new line · Enter to send
        </p>
      </div>
    </div>
  );
}

function MessageBubble({ msg }: { msg: Message }) {
  const [showSources, setShowSources] = useState(false);
  const isUser = msg.role === "user";

  return (
    <div className={clsx("flex gap-3 animate-fade-in", isUser && "flex-row-reverse")}>
      {/* Avatar */}
      <div className={clsx(
        "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
        isUser ? "bg-brand-500" : "bg-gradient-to-br from-slate-700 to-slate-600"
      )}>
        {isUser ? <User size={13} className="text-white" /> : <Bot size={13} className="text-white" />}
      </div>

      {/* Bubble */}
      <div className={clsx("max-w-[85%] space-y-2", isUser && "items-end")}>
        <div className={clsx(
          "rounded-2xl px-4 py-3 text-sm leading-relaxed",
          isUser
            ? "bg-brand-500 text-white rounded-tr-sm"
            : "bg-[#1a2234] text-slate-200 rounded-tl-sm"
        )}>
          {msg.content || (msg.streaming && <span className="typing-cursor text-slate-400" />)}
          {msg.streaming && msg.content && <span className="typing-cursor" />}
        </div>

        {/* Sources */}
        {!isUser && msg.sources && msg.sources.length > 0 && (
          <div className="space-y-1">
            <button
              onClick={() => setShowSources(!showSources)}
              className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition-colors"
            >
              <BookOpen size={11} />
              {msg.sources.length} source{msg.sources.length > 1 ? "s" : ""}
              {showSources ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
            {showSources && (
              <div className="space-y-1.5 animate-fade-in">
                {msg.sources.map((src, i) => (
                  <div
                    key={i}
                    className="bg-[#0d1520] border border-[#1f2d45] rounded-xl p-3 text-xs"
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className={clsx(
                        "source-badge",
                        src.video_id === "A"
                          ? "bg-blue-500/20 text-blue-400"
                          : "bg-purple-500/20 text-purple-400"
                      )}>
                        Video {src.video_id}
                      </span>
                      <span className="text-slate-600">chunk {src.chunk_index}</span>
                      <span className="ml-auto text-slate-600">
                        {(src.relevance_score * 100).toFixed(0)}% match
                      </span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">{src.text_preview}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
