"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import html2canvas from "html2canvas";
import { PERSONAS, type Persona } from "@/app/lib/personas";

/* ---- Types ---- */

interface RecognizedMessage {
  id: string;
  sender: "other" | "self";
  text: string;
  type: "text" | "image" | "voice" | "emoji";
  edited?: boolean;
}

interface RecognitionSuccess {
  success: true;
  messages: RecognizedMessage[];
  last_other_message_id: string;
  summary: string;
}

interface RecognitionFailure {
  success: false;
  reason: string;
}

type RecognitionResult = RecognitionSuccess | RecognitionFailure;

interface SignatureBlock {
  key: string;
  title: string;
  content: string;
}

interface AnalysisResult {
  true_meaning: string;
  emotion: string;
  emotion_intensity: number;
  signature_block: SignatureBlock;
  warnings: string[];
  need_reply: boolean;
  no_reply_guidance: string;
  replies: { style: string; text: string }[];
}

type Phase = "upload" | "preview" | "loading" | "chat" | "persona" | "analyzing" | "result" | "error";

/* ---- Main Component ---- */

export default function ScreenshotPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<Phase>("upload");
  const [preview, setPreview] = useState<string | null>(null);
  const [fileData, setFileData] = useState<{ base64: string; mediaType: string } | null>(null);
  const [messages, setMessages] = useState<RecognizedMessage[]>([]);
  const [summary, setSummary] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [addingMsg, setAddingMsg] = useState(false);
  const [newMsgSender, setNewMsgSender] = useState<"other" | "self">("other");
  const [newMsgText, setNewMsgText] = useState("");
  const [persona, setPersona] = useState<Persona | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedMsg = messages.find((m) => m.id === selectedId);

  // Load default persona from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("persona");
      if (stored) {
        const id = JSON.parse(stored);
        const found = PERSONAS.find((p) => p.id === id);
        if (found) setPersona(found);
      }
    } catch {}
    if (!persona) setPersona(PERSONAS[0]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---- File handling ---- */

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMsg("请上传图片文件");
      setPhase("error");
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setPreview(previewUrl);
    setErrorMsg("");
    setAnalysis(null);
    setPicking(false);
    setMessages([]);

    // Read file to base64 for later use
    const reader = new FileReader();
    reader.onload = () => {
      const arrayBuffer = reader.result as ArrayBuffer;
      const bytes = new Uint8Array(arrayBuffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      setFileData({ base64: btoa(binary), mediaType: file.type });
      setPhase("preview");
    };
    reader.readAsArrayBuffer(file);
  }, []);

  async function startRecognition() {
    if (!fileData) return;
    setPhase("loading");

    try {
      const res = await fetch("/api/recognize-screenshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: fileData.base64, mediaType: fileData.mediaType }),
      });
      const data: RecognitionResult = await res.json();
      if (!data.success) {
        setErrorMsg(data.reason);
        setPhase("error");
        return;
      }
      setMessages(data.messages);
      setSummary(data.summary);
      setSelectedId(data.last_other_message_id || null);
      setPicking(false);
      setPhase("chat");
    } catch {
      setErrorMsg("识别服务暂时不可用，请稍后再试");
      setPhase("error");
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  function handleReset() {
    setPhase("upload");
    setPreview(null);
    setFileData(null);
    setMessages([]);
    setSummary("");
    setErrorMsg("");
    setSelectedId(null);
    setPicking(false);
    setEditingId(null);
    setAddingMsg(false);
    setAnalysis(null);
    setShowMore(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  /* ---- Message editing ---- */

  function startEdit(msg: RecognizedMessage) {
    setEditingId(msg.id);
    setEditText(msg.text);
  }

  function saveEdit() {
    if (!editingId) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === editingId ? { ...m, text: editText, edited: true } : m,
      ),
    );
    setEditingId(null);
    setEditText("");
  }

  function deleteMessage(id: string) {
    setMessages((prev) => prev.filter((m) => m.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  function addMessage() {
    if (!newMsgText.trim()) return;
    const newMsg: RecognizedMessage = {
      id: `added-${Date.now()}`,
      sender: newMsgSender,
      text: newMsgText.trim(),
      type: "text",
      edited: true,
    };
    setMessages((prev) => [...prev, newMsg]);
    setNewMsgText("");
    setAddingMsg(false);
  }

  /* ---- Analysis ---- */

  async function triggerAnalysis(p: Persona) {
    const msg = messages.find((m) => m.id === selectedId);
    if (!msg) return;
    setPersona(p);
    setPhase("analyzing");
    setAnalysis(null);
    setShowMore(false);

    // Save persona choice
    try { localStorage.setItem("persona", JSON.stringify(p.id)); } catch {}

    const conversationHistory = messages.map((m) => ({
      sender: m.sender,
      text: m.text,
    }));

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg.text,
          context: summary || undefined,
          persona: p.id,
          conversationHistory,
        }),
      });
      if (!res.ok) throw new Error();
      const data: AnalysisResult = await res.json();
      setAnalysis(data);
      setPhase("result");
    } catch {
      setErrorMsg("解读服务暂时不可用，请稍后再试");
      setPhase("error");
    }
  }

  function handleAnalyzeWithDefault() {
    if (!selectedId || !persona) return;
    triggerAnalysis(persona);
  }

  /* ---- Save as image ---- */

  async function handleSaveImage() {
    if (!resultRef.current) return;
    setSaving(true);
    try {
      const canvas = await html2canvas(resultRef.current, {
        backgroundColor: "#FAF8F5",
        scale: 2,
        useCORS: true,
      });
      const link = document.createElement("a");
      link.download = `解读-${persona?.name || ""}-${Date.now()}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch {
      // Silently fail
    } finally {
      setSaving(false);
    }
  }

  /* ---- Render ---- */

  return (
    <main className="mx-auto max-w-[600px] px-5 py-16 pb-28">
      {/* Header */}
      {phase !== "result" && phase !== "analyzing" && (
        <header className="mb-10 text-center">
          <h1 className="font-serif text-3xl font-bold sm:text-4xl">
            上传微信截图
          </h1>
          <p className="mt-3 text-sm text-coffee-light">
            拍一张聊天截图，AI 帮你识别对话内容
          </p>
        </header>
      )}

      {/* ===== Phase: upload ===== */}
      {(phase === "upload" || phase === "error") && (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={(e) => { e.preventDefault(); setIsDragOver(false); }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 transition-colors ${
            isDragOver
              ? "border-accent bg-accent-light"
              : "border-warm-border bg-white/60 hover:border-coffee-light/40 hover:bg-white"
          }`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mb-4 text-coffee-light/30">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <p className="text-sm font-medium text-coffee-light">点击上传或拖拽图片到这里</p>
          <p className="mt-1.5 text-xs text-coffee-light/40">支持 JPG / PNG / WebP</p>
          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleFileChange} className="hidden" />
        </div>
      )}

      {/* Error */}
      {phase === "error" && errorMsg && (
        <div className="mt-4 rounded-2xl bg-accent-light px-5 py-4 text-center text-sm text-accent">
          {errorMsg}
        </div>
      )}

      {/* ===== Phase: preview (new) ===== */}
      {phase === "preview" && preview && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-2xl border border-warm-border">
            <img src={preview} alt="截图预览" className="w-full" />
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => { handleReset(); }}
              className="flex-1 rounded-2xl border border-warm-border py-3.5 text-sm font-medium text-coffee-light transition-colors hover:bg-white"
            >
              重新选择
            </button>
            <button
              onClick={startRecognition}
              className="flex-1 rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-accent-hover hover:shadow-md active:scale-[0.99]"
            >
              开始识别
            </button>
          </div>
        </div>
      )}

      {/* ===== Phase: loading ===== */}
      {phase === "loading" && preview && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-2xl border border-warm-border">
            <img src={preview} alt="截图预览" className="w-full" />
          </div>
          <div className="flex flex-col items-center gap-3 py-6">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-warm-border border-t-accent" />
            <p className="text-sm font-medium text-coffee-light">AI 正在看你的聊天……</p>
            <p className="text-xs text-coffee-light/40">正在识别截图中的对话消息</p>
          </div>
        </div>
      )}

      {/* ===== Phase: chat (editable message bubbles) ===== */}
      {phase === "chat" && messages.length > 0 && (
        <div className="space-y-6">
          {/* Summary */}
          <div className="rounded-2xl bg-white/80 px-5 py-3">
            <p className="text-xs text-coffee-light/50">对话摘要</p>
            <p className="mt-0.5 text-sm text-coffee">{summary}</p>
          </div>

          {/* Chat bubbles */}
          <div className="space-y-3 rounded-2xl bg-[#EDEDED] px-4 py-5">
            {messages.map((msg) => {
              const isOther = msg.sender === "other";
              const isSelected = selectedId === msg.id;
              const isEditing = editingId === msg.id;
              const canSelect = isOther && picking;

              return (
                <div
                  key={msg.id}
                  className={`flex ${isOther ? "justify-start" : "justify-end"}`}
                >
                  <div className="relative max-w-[80%]">
                    {isEditing ? (
                      /* Editing mode */
                      <div className={`rounded-xl p-1 ${isOther ? "bg-white" : "bg-[#95EC69]"}`}>
                        <textarea
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveEdit(); } }}
                          autoFocus
                          rows={2}
                          className="w-full resize-none rounded-lg bg-transparent px-2.5 py-1.5 text-sm leading-relaxed text-coffee focus:outline-none"
                        />
                        <div className="flex justify-end gap-1.5 px-1 pb-1">
                          <button onClick={() => setEditingId(null)} className="rounded px-2 py-0.5 text-[10px] text-coffee-light/50 hover:bg-black/5">取消</button>
                          <button onClick={saveEdit} className="rounded bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent hover:bg-accent/20">保存</button>
                        </div>
                      </div>
                    ) : (
                      /* Display mode */
                      <button
                        type="button"
                        onClick={() => {
                          if (canSelect) setSelectedId(msg.id);
                          else if (!picking) startEdit(msg);
                        }}
                        className={`rounded-xl px-3.5 py-2.5 text-left text-sm leading-relaxed transition-all ${
                          isOther ? "bg-white text-coffee" : "bg-[#95EC69] text-coffee"
                        } ${canSelect ? "cursor-pointer hover:opacity-80" : "cursor-pointer"}`}
                        style={isSelected ? { boxShadow: "0 0 0 2px #C45C6A" } : undefined}
                      >
                        {msg.text}
                        {msg.edited && (
                          <span className="ml-1.5 text-[10px] text-coffee-light/40">已编辑</span>
                        )}
                      </button>
                    )}

                    {/* Focus/Selected badge */}
                    {isSelected && !isEditing && (
                      <span className="absolute -right-1 -top-2.5 rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-white shadow-sm">
                        {picking ? "已选" : "聚焦"}
                      </span>
                    )}

                    {/* Delete button (visible on hover) */}
                    {!isEditing && (
                      <button
                        onClick={(e) => { e.stopPropagation(); deleteMessage(msg.id); }}
                        className={`absolute ${isOther ? "-right-6" : "-left-6"} top-1 rounded-full p-0.5 text-coffee-light/0 transition-colors hover:text-red-400 group-hover:text-coffee-light/30`}
                        style={{ color: "rgba(107,91,84,0.2)" }}
                        aria-label="删除"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Add message button */}
            {addingMsg ? (
              <div className="mt-2 rounded-xl bg-white p-3">
                <div className="mb-2 flex gap-2">
                  <button
                    onClick={() => setNewMsgSender("other")}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      newMsgSender === "other" ? "bg-white text-coffee shadow-sm" : "text-coffee-light/50"
                    }`}
                    style={newMsgSender === "other" ? { boxShadow: "0 0 0 1px #E8E0D8" } : undefined}
                  >
                    TA
                  </button>
                  <button
                    onClick={() => setNewMsgSender("self")}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      newMsgSender === "self" ? "bg-[#95EC69]/30 text-coffee shadow-sm" : "text-coffee-light/50"
                    }`}
                  >
                    我
                  </button>
                </div>
                <textarea
                  value={newMsgText}
                  onChange={(e) => setNewMsgText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addMessage(); } }}
                  placeholder="输入消息内容…"
                  rows={2}
                  autoFocus
                  className="w-full resize-none rounded-lg border border-warm-border bg-cream px-3 py-2 text-sm leading-relaxed placeholder:text-coffee-light/30 focus:outline-none"
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button onClick={() => { setAddingMsg(false); setNewMsgText(""); }} className="rounded px-3 py-1 text-xs text-coffee-light/50 hover:bg-black/5">取消</button>
                  <button onClick={addMessage} disabled={!newMsgText.trim()} className="rounded bg-accent/10 px-3 py-1 text-xs font-medium text-accent hover:bg-accent/20 disabled:opacity-30">添加</button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setAddingMsg(true)}
                className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-coffee-light/20 py-2.5 text-xs text-coffee-light/40 transition-colors hover:border-coffee-light/40 hover:text-coffee-light"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                补充一条消息
              </button>
            )}
          </div>

          {/* Edit hint */}
          <p className="text-center text-[11px] text-coffee-light/40">
            点击气泡可编辑内容，点 × 可删除
          </p>

          {/* Selected message callout */}
          {selectedMsg && !picking && (
            <div className="rounded-2xl bg-white px-5 py-4">
              <p className="text-xs text-coffee-light/50">TA 说的这句话</p>
              <p className="mt-1 font-serif text-lg font-semibold leading-relaxed">
                &ldquo;{selectedMsg.text}&rdquo;
              </p>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-3">
            {!picking ? (
              <>
                <button
                  onClick={() => setPicking(true)}
                  className="flex-1 rounded-2xl border border-warm-border py-3.5 text-sm font-medium text-coffee-light transition-colors hover:bg-white"
                >
                  我想换一句分析
                </button>
                <button
                  onClick={handleAnalyzeWithDefault}
                  disabled={!selectedId || !persona}
                  className="flex-1 rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-accent-hover hover:shadow-md active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {persona ? `让${persona.name}听 →` : "就分析这句 →"}
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setPicking(false)}
                  className="flex-1 rounded-2xl border border-warm-border py-3.5 text-sm font-medium text-coffee-light transition-colors hover:bg-white"
                >
                  取消
                </button>
                <button
                  onClick={() => { setPicking(false); handleAnalyzeWithDefault(); }}
                  disabled={!selectedId || !persona}
                  className="flex-1 rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-accent-hover hover:shadow-md active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {persona ? `让${persona.name}听 →` : "就分析这句 →"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===== Phase: persona picker (for "换个人听听") ===== */}
      {phase === "persona" && selectedMsg && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-2xl bg-white">
            <div className="flex">
              <div className="w-1.5 shrink-0 bg-accent" />
              <div className="px-5 py-4">
                <p className="text-xs text-coffee-light/50">TA 说的这句话</p>
                <p className="mt-1 font-serif text-lg font-semibold leading-relaxed">
                  &ldquo;{selectedMsg.text}&rdquo;
                </p>
              </div>
            </div>
          </div>

          <div>
            <p className="mb-4 text-center text-sm font-medium">选一个人来帮你听</p>
            <div className="grid grid-cols-2 gap-3">
              {PERSONAS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => triggerAnalysis(p)}
                  className={`rounded-2xl p-4 text-left transition-all hover:bg-white hover:shadow-sm active:scale-[0.98] ${
                    persona?.id === p.id ? "bg-white shadow-sm" : "bg-white/80"
                  }`}
                  style={persona?.id === p.id ? { boxShadow: `0 0 0 2px ${p.color}` } : undefined}
                >
                  <span className="text-sm font-semibold" style={{ color: p.color }}>
                    {p.name}
                  </span>
                  <p className="mt-1 text-[11px] leading-snug text-coffee-light/60">
                    {p.tagline}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => setPhase("chat")}
            className="flex w-full items-center justify-center gap-1.5 text-xs text-coffee-light/40 transition-colors hover:text-coffee-light"
          >
            <ChevronLeft />
            返回对话
          </button>
        </div>
      )}

      {/* ===== Phase: analyzing ===== */}
      {phase === "analyzing" && persona && selectedMsg && (
        <div className="space-y-6">
          <div className="flex items-center justify-center gap-2 pt-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: persona.color }} />
            <span className="text-sm font-medium" style={{ color: persona.color }}>
              {persona.name}
            </span>
          </div>
          <div className="rounded-2xl px-5 py-4" style={{ backgroundColor: persona.lightColor }}>
            <p className="text-center font-serif text-lg leading-relaxed" style={{ color: persona.color }}>
              &ldquo;{selectedMsg.text}&rdquo;
            </p>
          </div>
          <div className="flex flex-col items-center gap-3 py-8">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-warm-border" style={{ borderTopColor: persona.color }} />
            <p className="text-sm font-medium text-coffee-light">{persona.name}正在听……</p>
          </div>
        </div>
      )}

      {/* ===== Phase: result ===== */}
      {phase === "result" && persona && analysis && selectedMsg && (
        <div className="space-y-8">
          <div ref={resultRef} className="space-y-6 rounded-3xl bg-cream px-1 py-2">
            <div className="flex items-center justify-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: persona.color }} />
              <span className="text-sm font-medium" style={{ color: persona.color }}>{persona.name}的解读</span>
            </div>

            <div className="rounded-2xl px-5 py-4" style={{ backgroundColor: persona.lightColor }}>
              <p className="text-center text-xs text-coffee-light/50">聚焦这句话</p>
              <p className="mt-2 text-center font-serif text-lg font-semibold leading-relaxed">
                &ldquo;{selectedMsg.text}&rdquo;
              </p>
            </div>

            <div className="px-1">
              <p className="font-serif text-xl font-bold leading-relaxed sm:text-2xl">{analysis.true_meaning}</p>
            </div>

            {analysis.signature_block && (
              <div className="rounded-2xl px-6 py-5" style={{ borderLeft: `3px solid ${persona.color}`, backgroundColor: `${persona.color}0D` }}>
                <h3 className="text-sm font-semibold tracking-wide" style={{ color: persona.color }}>{analysis.signature_block.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-coffee">{analysis.signature_block.content}</p>
              </div>
            )}

            {analysis.replies.length > 0 && (
              <div>
                <h3 className="mb-3 text-sm font-medium text-coffee-light">{persona.name}教你这样回</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  {analysis.replies.map((reply, i) => (
                    <ReplyCard key={i} style={reply.style} text={reply.text} color={persona.color} lightColor={persona.lightColor} />
                  ))}
                </div>
              </div>
            )}

            {!analysis.need_reply && analysis.no_reply_guidance && (
              <div className="overflow-hidden rounded-2xl bg-white/80">
                <div className="flex">
                  <div className="w-1.5 shrink-0 opacity-60" style={{ backgroundColor: persona.color }} />
                  <div className="px-6 py-5">
                    <span className="inline-block rounded-full px-3 py-0.5 text-xs font-medium" style={{ backgroundColor: persona.lightColor, color: persona.color }}>
                      {persona.name}觉得不必回
                    </span>
                    <p className="mt-3 text-base leading-relaxed italic text-coffee-light">&ldquo;{analysis.no_reply_guidance}&rdquo;</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {showMore && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-white/80 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-sm font-medium text-coffee-light">情绪感知</span>
                  <span className="rounded-full px-3 py-0.5 text-xs font-medium" style={{ backgroundColor: persona.lightColor, color: persona.color }}>{analysis.emotion}</span>
                </div>
                <TemperatureBar ratio={analysis.emotion_intensity} color={persona.color} />
              </div>
              {analysis.warnings.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  {analysis.warnings.map((w, i) => (
                    <div key={i} className="flex flex-1 overflow-hidden rounded-2xl bg-[#FFF8EE]">
                      <div className="w-1 shrink-0 bg-[#F0C36D]" />
                      <div className="px-4 py-3 text-sm leading-relaxed"><span className="mr-1.5">⚠️</span>{w}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 pt-2">
            <button onClick={() => setShowMore(!showMore)} className="flex flex-col items-center gap-1.5 rounded-2xl border border-warm-border py-3.5 text-coffee-light transition-colors hover:bg-white">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                {showMore ? <polyline points="18 15 12 9 6 15" /> : <><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></>}
              </svg>
              <span className="text-xs font-medium">{showMore ? "收起" : "看更多"}</span>
            </button>
            <button onClick={() => triggerAnalysis(persona)} className="flex flex-col items-center gap-1.5 rounded-2xl border border-warm-border py-3.5 text-coffee-light transition-colors hover:bg-white">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
              <span className="text-xs font-medium">再听一次</span>
            </button>
            <button onClick={handleSaveImage} disabled={saving} className="flex flex-col items-center gap-1.5 rounded-2xl border border-warm-border py-3.5 text-coffee-light transition-colors hover:bg-white disabled:opacity-40">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span className="text-xs font-medium">{saving ? "生成中…" : "存为图"}</span>
            </button>
          </div>

          <div className="flex gap-3">
            <button onClick={() => setPhase("persona")} className="flex-1 rounded-2xl border border-warm-border py-3 text-xs font-medium text-coffee-light transition-colors hover:bg-white">换个人听听</button>
            <button onClick={() => { setAnalysis(null); setShowMore(false); setPhase("chat"); }} className="flex-1 rounded-2xl border border-warm-border py-3 text-xs font-medium text-coffee-light transition-colors hover:bg-white">换一句分析</button>
          </div>
        </div>
      )}

      {/* Back to home */}
      <button
        onClick={() => router.push("/")}
        className="mt-8 flex w-full items-center justify-center gap-1.5 text-xs text-coffee-light/40 transition-colors hover:text-coffee-light"
      >
        <ChevronLeft />
        返回手动输入
      </button>
    </main>
  );
}

/* ---- Sub-components ---- */

function ChevronLeft() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function TemperatureBar({ ratio, color }: { ratio: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, ratio));
  return (
    <div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-gradient-to-r from-[#5B8DEF] via-[#E8DDD4] to-[#E87A5D]">
        <div className="absolute top-1/2 h-4.5 w-4.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md" style={{ left: `${clamped}%`, backgroundColor: color }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-coffee-light/40">
        <span>消极</span><span>积极</span>
      </div>
    </div>
  );
}

function ReplyCard({ style, text, color, lightColor }: { style: string; text: string; color: string; lightColor: string }) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  }
  return (
    <div className="group relative rounded-2xl bg-white/80 p-4 transition-shadow hover:shadow-sm">
      <span className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ backgroundColor: lightColor, color }}>{style}</span>
      <p className="mt-2 pr-6 text-sm leading-relaxed">{text}</p>
      <button onClick={handleCopy} className="absolute right-3 top-3 rounded-md p-1 text-coffee-light/30 transition-colors hover:text-coffee-light" style={copied ? { color } : undefined} aria-label="复制">
        {copied ? <span className="text-xs font-medium">✓</span> : (
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        )}
      </button>
    </div>
  );
}
