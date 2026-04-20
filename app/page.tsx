"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PERSONAS, type Persona } from "@/app/lib/personas";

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

/* ---- 持久化 hooks ---- */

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

/* ---- 主组件 ---- */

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
  const [message, setMessage] = useSessionState("msg", "");
  const [context, setContext] = useSessionState("ctx", "");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<AnalysisResult | null>(null);

  // Pre-fill from URL search params (e.g. from screenshot recognition)
  useEffect(() => {
    const msg = searchParams.get("msg");
    const ctx = searchParams.get("ctx");
    if (msg) setMessage(msg);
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
      {/* 顶部 */}
      <header className="mb-14 text-center">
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
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-transform ${showPersonaPicker ? "rotate-180" : ""}`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </header>

      {/* 人格选择面板 */}
      {showPersonaPicker && (
        <div className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PERSONAS.map((p) => (
            <button
              key={p.id}
              onClick={() => handlePickPersona(p)}
              className={`rounded-2xl p-4 text-left transition-all ${
                persona.id === p.id
                  ? "bg-white shadow-sm"
                  : "bg-white/60 hover:bg-white hover:shadow-sm"
              }`}
              style={
                persona.id === p.id
                  ? { boxShadow: `0 0 0 2px ${p.color}` }
                  : undefined
              }
            >
              <span
                className="text-sm font-semibold"
                style={{ color: p.color }}
              >
                {p.name}
              </span>
              <p className="mt-1 text-[11px] leading-snug text-coffee-light/60">
                {p.tagline}
              </p>
            </button>
          ))}
        </div>
      )}

      {/* 输入区 */}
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

      {/* 按钮 */}
      <button
        onClick={handleSubmit}
        disabled={!canSubmit}
        className="mt-7 w-full rounded-2xl py-4 text-base font-semibold text-white shadow-sm transition-all hover:shadow-md active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-30 disabled:shadow-none"
        style={{ backgroundColor: canSubmit ? persona.color : undefined }}
      >
        {status === "loading"
          ? `${persona.name}正在听…`
          : `让${persona.name}听听这句话`}
      </button>

      {/* 截图入口 */}
      <Link
        href="/screenshot"
        className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-dashed border-warm-border bg-white/60 px-5 py-4 transition-colors hover:border-coffee-light/40 hover:bg-white"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0 text-coffee-light/50"
        >
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
        <div>
          <span className="text-sm font-medium">上传微信截图</span>
          <p className="mt-0.5 text-xs text-coffee-light/50">
            拍一张聊天截图，AI 帮你识别对话内容
          </p>
        </div>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="ml-auto shrink-0 text-coffee-light/30"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </Link>

      {/* 错误提示 */}
      {status === "error" && (
        <div
          className="mt-8 rounded-2xl px-5 py-4 text-center text-sm"
          style={{ backgroundColor: persona.lightColor, color: persona.color }}
        >
          {persona.name}今天有点累，再试一次？
        </div>
      )}

      {/* 结果区 */}
      {result && status === "success" && (
        <div className="mt-12">
          {/* 分割线 */}
          <div className="mb-10 flex items-center gap-3">
            <div className="h-px flex-1 bg-warm-border" />
            <span className="font-serif text-xs text-coffee-light/50">
              {persona.name}的话
            </span>
            <div className="h-px flex-1 bg-warm-border" />
          </div>

          <div className="space-y-8">
            {/* 真意 — 核心卡片 */}
            <div className="overflow-hidden rounded-2xl bg-white">
              <div className="flex">
                <div
                  className="w-1.5 shrink-0"
                  style={{ backgroundColor: persona.color }}
                />
                <div className="px-7 py-7">
                  <span
                    className="inline-block rounded-full px-3 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: persona.lightColor,
                      color: persona.color,
                    }}
                  >
                    {persona.name}看透的真意
                  </span>
                  <p className="mt-4 font-serif text-xl font-bold leading-relaxed sm:text-2xl">
                    {result.true_meaning}
                  </p>
                </div>
              </div>
            </div>

            {/* signature_block — 人格招牌 */}
            {result.signature_block && (
              <div
                className="rounded-2xl px-6 py-5"
                style={{
                  borderLeft: `3px solid ${persona.color}`,
                  backgroundColor: `${persona.color}0D`,
                }}
              >
                <h3
                  className="text-sm font-semibold tracking-wide"
                  style={{ color: persona.color }}
                >
                  {result.signature_block.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-coffee">
                  {result.signature_block.content}
                </p>
              </div>
            )}

            {/* 情绪 + 警告 */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-white/80 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-sm font-medium text-coffee-light">情绪感知</span>
                  <span
                    className="rounded-full px-3 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: persona.lightColor,
                      color: persona.color,
                    }}
                  >
                    {result.emotion}
                  </span>
                </div>
                <TemperatureBar
                  ratio={result.emotion_intensity}
                  color={persona.color}
                />
              </div>

              {result.warnings.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  {result.warnings.map((w, i) => (
                    <div
                      key={i}
                      className="flex flex-1 overflow-hidden rounded-2xl bg-[#FFF8EE]"
                    >
                      <div className="w-1 shrink-0 bg-[#F0C36D]" />
                      <div className="px-4 py-3 text-sm leading-relaxed">
                        <span className="mr-1.5">⚠️</span>
                        {w}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 不需要回复 */}
            {!result.need_reply && result.no_reply_guidance && (
              <div className="overflow-hidden rounded-2xl bg-white/80">
                <div className="flex">
                  <div
                    className="w-1.5 shrink-0 opacity-60"
                    style={{ backgroundColor: persona.color }}
                  />
                  <div className="px-6 py-5">
                    <span
                      className="inline-block rounded-full px-3 py-0.5 text-xs font-medium"
                      style={{
                        backgroundColor: persona.lightColor,
                        color: persona.color,
                      }}
                    >
                      {persona.name}觉得不必回
                    </span>
                    <p className="mt-3 text-base leading-relaxed italic text-coffee-light">
                      &ldquo;{result.no_reply_guidance}&rdquo;
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 建议回复 */}
            {result.replies.length > 0 && (
              <div>
                <h3 className="mb-3 text-sm font-medium text-coffee-light">
                  {persona.name}教你这样回
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  {result.replies.map((reply, i) => (
                    <ReplyCard
                      key={i}
                      style={reply.style}
                      text={reply.text}
                      color={persona.color}
                      lightColor={persona.lightColor}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

/* ---------- 子组件 ---------- */

function TemperatureBar({ ratio, color }: { ratio: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, ratio));
  return (
    <div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-gradient-to-r from-[#5B8DEF] via-[#E8DDD4] to-[#E87A5D]">
        <div
          className="absolute top-1/2 h-4.5 w-4.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
          style={{ left: `${clamped}%`, backgroundColor: color }}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-coffee-light/40">
        <span>消极</span>
        <span>积极</span>
      </div>
    </div>
  );
}

function ReplyCard({
  style,
  text,
  color,
  lightColor,
}: {
  style: string;
  text: string;
  color: string;
  lightColor: string;
}) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="group relative rounded-2xl bg-white/80 p-4 transition-shadow hover:shadow-sm">
      <span
        className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium"
        style={{ backgroundColor: lightColor, color }}
      >
        {style}
      </span>
      <p className="mt-2 pr-6 text-sm leading-relaxed">{text}</p>
      <button
        onClick={handleCopy}
        className="absolute right-3 top-3 rounded-md p-1 text-coffee-light/30 transition-colors hover:text-coffee-light"
        style={copied ? { color } : undefined}
        aria-label="复制"
      >
        {copied ? (
          <span className="text-xs font-medium">✓</span>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        )}
      </button>
    </div>
  );
}
