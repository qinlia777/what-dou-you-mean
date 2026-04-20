"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PERSONAS, type Persona } from "@/app/lib/personas";
import type { AnalysisResult } from "@/app/lib/types";
import ScreenshotFlow from "@/app/components/ScreenshotFlow";
import ResultView from "@/app/components/ResultView";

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

  // Text mode state
  const [message, setMessage] = useSessionState("msg", "");
  const [context, setContext] = useSessionState("ctx", "");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<AnalysisResult | null>(null);

  // Track if text flow has in-progress work
  const textHasWork = message.trim().length > 0 || result !== null;
  // Track if we need switch confirmation
  const [pendingMode, setPendingMode] = useState<Mode | null>(null);

  // Pre-fill from URL search params
  useEffect(() => {
    const msg = searchParams.get("msg");
    const ctx = searchParams.get("ctx");
    if (msg) { setMessage(msg); setMode("text"); }
    if (ctx) setContext(ctx);
  }, [searchParams, setMessage, setContext]);

  const persona = PERSONAS.find((p) => p.id === personaId) || PERSONAS[0];
  const canSubmit = message.trim().length > 0 && status !== "loading";

  function handlePickPersona(p: Persona) {
    setPersonaId(p.id);
    setShowPersonaPicker(false);
    setResult(null);
    setStatus("idle");
  }

  function handlePersonaChange(p: Persona) {
    setPersonaId(p.id);
  }

  function switchMode(target: Mode) {
    if (target === mode) return;
    // If switching away from text mode with in-progress work, confirm
    if (mode === "text" && textHasWork) {
      setPendingMode(target);
      return;
    }
    setMode(target);
  }

  function confirmSwitch() {
    if (!pendingMode) return;
    // Clear text mode state
    setMessage("");
    setContext("");
    setResult(null);
    setStatus("idle");
    setMode(pendingMode);
    setPendingMode(null);
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setStatus("loading");
    setResult(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message.trim(),
          context: context.trim() || undefined,
          persona: persona.id,
        }),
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
        <h1 className="font-serif text-4xl font-bold sm:text-5xl">
          这句话什么意思
        </h1>
        <p className="mt-4 text-base text-coffee-light">
          {persona.name}替你听这句话
        </p>
        <p className="mt-1 text-xs text-coffee-light/50">
          {persona.tagline}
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
        <div className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PERSONAS.map((p) => (
            <button
              key={p.id}
              onClick={() => handlePickPersona(p)}
              className={`rounded-2xl p-4 text-left transition-all ${
                persona.id === p.id ? "bg-white shadow-sm" : "bg-white/60 hover:bg-white hover:shadow-sm"
              }`}
              style={persona.id === p.id ? { boxShadow: `0 0 0 2px ${p.color}` } : undefined}
            >
              <span className="text-sm font-semibold" style={{ color: p.color }}>{p.name}</span>
              <p className="mt-1 text-[11px] leading-snug text-coffee-light/60">{p.tagline}</p>
            </button>
          ))}
        </div>
      )}

      {/* ===== Entry cards (idle or as nav) ===== */}
      <div className="mb-8 space-y-3">
        {/* Screenshot entry - primary */}
        <button
          onClick={() => switchMode("screenshot")}
          className={`flex w-full items-center gap-4 rounded-2xl border-2 px-5 py-5 text-left transition-all ${
            mode === "screenshot"
              ? "border-coffee bg-white shadow-sm"
              : "border-warm-border bg-white/60 hover:border-coffee-light/40 hover:bg-white"
          }`}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE0B2] to-[#FFCC80] text-2xl">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#8D6E63" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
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

        {/* Text entry - secondary */}
        <button
          onClick={() => switchMode("text")}
          className={`flex w-full items-center gap-4 rounded-2xl border-2 px-5 py-4 text-left transition-all ${
            mode === "text"
              ? "border-coffee bg-white shadow-sm"
              : "border-warm-border bg-white/60 hover:border-coffee-light/40 hover:bg-white"
          }`}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E0D4C8] to-[#D7C9BB]">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6D5C4E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
            </svg>
          </div>
          <div className="flex-1">
            <span className="text-sm font-medium">手动输入一句话</span>
            <p className="mt-0.5 text-[11px] text-coffee-light/50">直接输入 TA 说的话和背景</p>
          </div>
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            className={`shrink-0 transition-transform ${mode === "text" ? "rotate-90 text-coffee" : "text-coffee-light/30"}`}
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* ===== Switch confirmation dialog ===== */}
      {pendingMode && (
        <div className="mb-6 rounded-2xl border border-[#F0C36D] bg-[#FFF8EE] px-5 py-4">
          <p className="text-sm text-coffee">切换会丢失当前输入的内容，确定？</p>
          <div className="mt-3 flex gap-3">
            <button onClick={() => setPendingMode(null)} className="flex-1 rounded-xl border border-warm-border py-2 text-xs font-medium text-coffee-light hover:bg-white">取消</button>
            <button onClick={confirmSwitch} className="flex-1 rounded-xl bg-coffee py-2 text-xs font-medium text-white hover:bg-coffee/80">确定切换</button>
          </div>
        </div>
      )}

      {/* ===== Screenshot flow ===== */}
      {mode === "screenshot" && (
        <ScreenshotFlow persona={persona} onPersonaChange={handlePersonaChange} />
      )}

      {/* ===== Text flow ===== */}
      {mode === "text" && (
        <div>
          {/* Input area */}
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium">TA 说了什么</label>
              <textarea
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

          {/* Submit button */}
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

          {/* Error */}
          {status === "error" && (
            <div
              className="mt-8 rounded-2xl px-5 py-4 text-center text-sm"
              style={{ backgroundColor: persona.lightColor, color: persona.color }}
            >
              {persona.name}今天有点累，再试一次？
            </div>
          )}

          {/* Result */}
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
