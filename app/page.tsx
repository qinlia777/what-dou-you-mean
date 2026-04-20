"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PERSONAS, type Persona } from "@/app/lib/personas";
import type { AnalysisResult } from "@/app/lib/types";
import ScreenshotFlow from "@/app/components/ScreenshotFlow";
import ResultView from "@/app/components/ResultView";

const EXAMPLE_SENTENCES = [
  "随便吧,你开心就好",
  "我没生气,真的",
  "以后再说吧",
];

/* ---- Persistent state hooks ---- */

function useSessionState<T>(key: string, fallback: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(fallback);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(key);
      if (stored !== null) setValue(JSON.parse(stored));
    } catch {}
    setHydrated(true);
  }, [key]);

  const set = useCallback(
    (v: T) => {
      setValue(v);
      try { sessionStorage.setItem(key, JSON.stringify(v)); } catch {}
    },
    [key],
  );

  return [hydrated ? value : fallback, set];
}

function useLocalState<T>(key: string, fallback: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(fallback);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null) setValue(JSON.parse(stored));
    } catch {}
    setHydrated(true);
  }, [key]);

  const set = useCallback(
    (v: T) => {
      setValue(v);
      try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
    },
    [key],
  );

  return [hydrated ? value : fallback, set];
}

/* ---- Custom persona helpers ---- */

function loadCustomPersonas(): Persona[] {
  try {
    const stored = localStorage.getItem("custom-personas");
    if (stored) return JSON.parse(stored);
  } catch {}
  return [];
}

function saveCustomPersonas(personas: Persona[]) {
  try { localStorage.setItem("custom-personas", JSON.stringify(personas)); } catch {}
}

function findPersonaById(id: string, customPersonas: Persona[]): Persona | undefined {
  return PERSONAS.find((p) => p.id === id) || customPersonas.find((p) => p.id === id);
}

/* ---- Main ---- */

type Mode = "idle" | "screenshot" | "text";

export default function Home() {
  return (
    <Suspense>
      <HomeContent />
    </Suspense>
  );
}

function HomeContent() {
  const searchParams = useSearchParams();
  const [personaId, setPersonaId] = useLocalState("persona", "daiyu");
  const [showPersonaPicker, setShowPersonaPicker] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [customPersonas, setCustomPersonas] = useState<Persona[]>([]);

  // Custom persona generation
  const [showGenerate, setShowGenerate] = useState(false);
  const [generateName, setGenerateName] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState("");

  // Text mode state
  const [message, setMessage] = useSessionState("msg", "");
  const [context, setContext] = useSessionState("ctx", "");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const textHasWork = message.trim().length > 0 || result !== null;
  const [pendingMode, setPendingMode] = useState<Mode | null>(null);

  // Load custom personas on mount
  useEffect(() => { setCustomPersonas(loadCustomPersonas()); }, []);

  // Pre-fill from URL search params
  useEffect(() => {
    const msg = searchParams.get("msg");
    const ctx = searchParams.get("ctx");
    if (msg) { setMessage(msg); setMode("text"); }
    if (ctx) setContext(ctx);
  }, [searchParams, setMessage, setContext]);

  const allPersonas = [...PERSONAS, ...customPersonas];
  const persona = findPersonaById(personaId, customPersonas) || PERSONAS[0];
  const canSubmit = message.trim().length > 0 && status !== "loading";
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function pickExample(sentence: string) {
    if (mode === "screenshot") {
      setPendingMode("text");
      return;
    }
    setMessage(sentence);
    setMode("text");
    setResult(null);
    setStatus("idle");
    setTimeout(() => {
      textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      textareaRef.current?.focus();
    }, 50);
  }

  function handlePickPersona(p: Persona) {
    setPersonaId(p.id);
    setShowPersonaPicker(false);
    setResult(null);
    setStatus("idle");
  }

  function handlePersonaChange(p: Persona) {
    setPersonaId(p.id);
    // Sync custom personas in case ScreenshotFlow added one
    setCustomPersonas(loadCustomPersonas());
  }

  function deleteCustomPersona(id: string) {
    const updated = customPersonas.filter((p) => p.id !== id);
    setCustomPersonas(updated);
    saveCustomPersonas(updated);
    if (personaId === id) setPersonaId(PERSONAS[0].id);
  }

  async function handleGenerate() {
    if (!generateName.trim() || generating) return;
    setGenerating(true);
    setGenerateError("");
    try {
      const res = await fetch("/api/generate-persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: generateName.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setGenerateError(data.error || "生成失败");
        return;
      }
      const newPersona: Persona = {
        id: `custom-${Date.now()}`,
        name: data.persona.name,
        tagline: data.persona.tagline,
        color: data.persona.color,
        lightColor: data.persona.lightColor,
        prompt: data.persona.prompt,
        emoji: data.persona.emoji,
        isCustom: true,
      };
      const updated = [...customPersonas, newPersona];
      setCustomPersonas(updated);
      saveCustomPersonas(updated);
      setPersonaId(newPersona.id);
      setGenerateName("");
      setShowGenerate(false);
      setShowPersonaPicker(false);
      setResult(null);
      setStatus("idle");
    } catch {
      setGenerateError("网络错误，请稍后再试");
    } finally {
      setGenerating(false);
    }
  }

  function switchMode(target: Mode) {
    if (target === mode) return;
    if (mode === "text" && textHasWork) {
      setPendingMode(target);
      return;
    }
    setMode(target);
  }

  function confirmSwitch() {
    if (!pendingMode) return;
    setMessage(""); setContext(""); setResult(null); setStatus("idle");
    setMode(pendingMode);
    setPendingMode(null);
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setStatus("loading");
    setResult(null);
    try {
      const body: Record<string, unknown> = {
        message: message.trim(),
        context: context.trim() || undefined,
        persona: persona.id,
      };
      if (persona.isCustom) {
        body.customPrompt = persona.prompt;
      }
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error();
      const data: AnalysisResult = await res.json();
      setResult(data);
      setStatus("success");
    } catch {
      setStatus("error");
    }
  }

  return (
    <main className="mx-auto max-w-[600px] px-5 py-16 pb-28">
      {/* Header */}
      <header className="mb-10 text-center">
        <p className="text-xs font-medium tracking-[0.2em] text-coffee-light/50">
          这句话什么意思
        </p>
        <h1 className="mt-4 font-serif text-[28px] font-bold leading-[1.35] sm:text-[34px]">
          「随便」「还好」「没事」<br />
          <span style={{ color: persona.color }}>TA 真的是这个意思吗?</span>
        </h1>
        <p className="mt-5 text-sm text-coffee-light">
          {persona.emoji && <span className="mr-1">{persona.emoji}</span>}
          让<span className="font-semibold" style={{ color: persona.color }}>{persona.name}</span>替你听一遍。
          <span className="ml-1 text-coffee-light/50">{persona.tagline}。</span>
        </p>
        <button
          onClick={() => setShowPersonaPicker(!showPersonaPicker)}
          className="mt-4 inline-flex items-center gap-1 rounded-full border border-warm-border px-4 py-1.5 text-xs text-coffee-light transition-colors hover:border-coffee-light/40 hover:text-coffee"
        >
          换一个人陪你
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            className={`transition-transform ${showPersonaPicker ? "rotate-180" : ""}`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </header>

      {/* Persona picker */}
      {showPersonaPicker && (
        <div className="mb-10">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {allPersonas.map((p) => (
              <div key={p.id} className="relative">
                <button
                  onClick={() => handlePickPersona(p)}
                  className={`w-full rounded-2xl p-4 text-left transition-all ${
                    persona.id === p.id ? "bg-white shadow-sm" : "bg-white/60 hover:bg-white hover:shadow-sm"
                  }`}
                  style={persona.id === p.id ? { boxShadow: `0 0 0 2px ${p.color}` } : undefined}
                >
                  <span className="text-sm font-semibold" style={{ color: p.color }}>
                    {p.emoji && <span className="mr-1">{p.emoji}</span>}
                    {p.name}
                  </span>
                  <p className="mt-1 text-[11px] leading-snug text-coffee-light/60">{p.tagline}</p>
                </button>
                {p.isCustom && (
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteCustomPersona(p.id); }}
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-coffee-light/40 shadow-sm transition-colors hover:text-red-400"
                    aria-label="删除"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Generate custom persona */}
          <div className="mt-4">
            {showGenerate ? (
              <div className="rounded-2xl border border-warm-border bg-white p-4">
                <p className="mb-3 text-sm font-medium text-coffee">输入名人名字，AI 帮你生成人格</p>
                <div className="flex gap-2">
                  <input
                    value={generateName}
                    onChange={(e) => setGenerateName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleGenerate(); }}
                    placeholder="比如：李白、村上春树、Taylor Swift…"
                    className="flex-1 rounded-xl border border-warm-border bg-cream px-3 py-2 text-sm placeholder:text-coffee-light/30 focus:outline-none"
                    autoFocus
                    disabled={generating}
                  />
                  <button
                    onClick={handleGenerate}
                    disabled={!generateName.trim() || generating}
                    className="shrink-0 rounded-xl bg-coffee px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-coffee/80 disabled:opacity-40"
                  >
                    {generating ? "生成中…" : "生成"}
                  </button>
                </div>
                {generating && (
                  <p className="mt-2 text-xs text-coffee-light/50">
                    正在召唤 {generateName}……
                  </p>
                )}
                {generateError && (
                  <p className="mt-2 text-xs text-red-500">{generateError}</p>
                )}
                <button
                  onClick={() => { setShowGenerate(false); setGenerateName(""); setGenerateError(""); }}
                  className="mt-2 text-xs text-coffee-light/40 hover:text-coffee-light"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowGenerate(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-warm-border py-3 text-xs text-coffee-light/50 transition-colors hover:border-coffee-light/40 hover:text-coffee-light"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                输入名人名字，AI 帮你生成
              </button>
            )}
          </div>
        </div>
      )}

      {/* Entry cards */}
      <div className="mb-8 space-y-3">
        <button
          onClick={() => switchMode("screenshot")}
          className={`flex w-full items-center gap-4 rounded-2xl border-2 px-5 py-5 text-left transition-all ${
            mode === "screenshot" ? "border-coffee bg-white shadow-sm" : "border-warm-border bg-white/60 hover:border-coffee-light/40 hover:bg-white"
          }`}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE0B2] to-[#FFCC80]">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#8D6E63" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
            </svg>
          </div>
          <div className="flex-1">
            <span className="text-base font-semibold">上传微信截图</span>
            <p className="mt-0.5 text-xs text-coffee-light/50">拍一张聊天截图，AI 帮你识别对话内容</p>
          </div>
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            className={`shrink-0 transition-transform ${mode === "screenshot" ? "rotate-90 text-coffee" : "text-coffee-light/30"}`}
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>

        <button
          onClick={() => switchMode("text")}
          className={`flex w-full items-center gap-4 rounded-2xl border-2 px-5 py-5 text-left transition-all ${
            mode === "text" ? "border-coffee bg-white shadow-sm" : "border-warm-border bg-white/60 hover:border-coffee-light/40 hover:bg-white"
          }`}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E0D4C8] to-[#D7C9BB]">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6D5C4E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
            </svg>
          </div>
          <div className="flex-1">
            <span className="text-base font-semibold">手动输入一句话</span>
            <p className="mt-0.5 text-xs text-coffee-light/50">直接输入 TA 说的话和背景</p>
          </div>
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            className={`shrink-0 transition-transform ${mode === "text" ? "rotate-90 text-coffee" : "text-coffee-light/30"}`}
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* Example sentences — only show in idle mode */}
      {mode === "idle" && (
        <div className="mb-8">
          <p className="mb-3 text-center text-xs text-coffee-light/50">
            或从这几句常见的开始 ↓
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {EXAMPLE_SENTENCES.map((sentence) => (
              <button
                key={sentence}
                onClick={() => pickExample(sentence)}
                className="rounded-full border border-warm-border bg-white/60 px-4 py-2 text-xs text-coffee-light transition-all hover:border-coffee-light/40 hover:bg-white hover:text-coffee hover:shadow-sm"
              >
                「{sentence}」
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Output preview bar — only show in idle mode */}
      {mode === "idle" && (
        <div className="mb-6 flex items-center justify-around rounded-2xl bg-white/50 px-3 py-4">
          <div className="flex flex-col items-center gap-1.5 text-coffee-light">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" />
            </svg>
            <span className="text-[11px]">听懂真意</span>
          </div>
          <div className="h-8 w-px bg-warm-border" />
          <div className="flex flex-col items-center gap-1.5 text-coffee-light">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span className="text-[11px]">教你怎么回</span>
          </div>
          <div className="h-8 w-px bg-warm-border" />
          <div className="flex flex-col items-center gap-1.5 text-coffee-light">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <span className="text-[11px]">提醒有没有坑</span>
          </div>
        </div>
      )}

      {/* Switch confirmation */}
      {pendingMode && (
        <div className="mb-6 rounded-2xl border border-[#F0C36D] bg-[#FFF8EE] px-5 py-4">
          <p className="text-sm text-coffee">切换会丢失当前输入的内容，确定？</p>
          <div className="mt-3 flex gap-3">
            <button onClick={() => setPendingMode(null)} className="flex-1 rounded-xl border border-warm-border py-2 text-xs font-medium text-coffee-light hover:bg-white">取消</button>
            <button onClick={confirmSwitch} className="flex-1 rounded-xl bg-coffee py-2 text-xs font-medium text-white hover:bg-coffee/80">确定切换</button>
          </div>
        </div>
      )}

      {/* Screenshot flow */}
      {mode === "screenshot" && (
        <ScreenshotFlow persona={persona} onPersonaChange={handlePersonaChange} />
      )}

      {/* Text flow */}
      {mode === "text" && (
        <div>
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium">TA 说了什么</label>
              <textarea
                ref={textareaRef}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="比如：随便吧，你开心就好"
                rows={4}
                className="w-full resize-none rounded-2xl border border-warm-border bg-white px-4 py-3.5 text-base leading-relaxed placeholder:text-coffee-light/40 focus:outline-none transition-colors"
                onFocus={(e) => (e.target.style.borderColor = persona.color)}
                onBlur={(e) => (e.target.style.borderColor = "")}
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium">
                背景补充<span className="ml-1 font-normal text-coffee-light/60">（可选，越详细越准）</span>
              </label>
              <textarea
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="你们的关系、最近发生的事、TA 当时的状态…"
                rows={3}
                className="w-full resize-none rounded-2xl border border-warm-border bg-white px-4 py-3.5 text-base leading-relaxed placeholder:text-coffee-light/40 focus:outline-none transition-colors"
                onFocus={(e) => (e.target.style.borderColor = persona.color)}
                onBlur={(e) => (e.target.style.borderColor = "")}
              />
            </div>
          </div>

          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="mt-7 w-full rounded-2xl py-4 text-base font-semibold text-white shadow-sm transition-all hover:shadow-md active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
            style={{ backgroundColor: persona.color }}
          >
            {status === "loading"
              ? `${persona.name}正在听…`
              : `让${persona.name}听听这句话`}
          </button>

          {status === "error" && (
            <div className="mt-8 rounded-2xl px-5 py-4 text-center text-sm"
              style={{ backgroundColor: persona.lightColor, color: persona.color }}
            >
              {persona.name}今天有点累，再试一次？
            </div>
          )}

          {result && status === "success" && (
            <div className="mt-12">
              <ResultView result={result} persona={persona} />
            </div>
          )}
        </div>
      )}
    </main>
  );
}
