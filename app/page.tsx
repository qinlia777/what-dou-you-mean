"use client";

import { useState, useEffect, useCallback } from "react";

const RELATIONSHIPS = [
  { label: "亲密关系", value: "romantic" },
  { label: "职场", value: "work" },
  { label: "家庭", value: "family" },
  { label: "朋友", value: "friend" },
] as const;

type Relationship = (typeof RELATIONSHIPS)[number]["value"];

interface AnalysisResult {
  real_meaning: string;
  emotion: {
    label: string;
    positive_ratio: number;
    temperature: string;
  };
  warnings: string[];
  suggested_replies: { tone: string; text: string }[];
  character_take: string | null;
}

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
      try {
        sessionStorage.setItem(key, JSON.stringify(v));
      } catch {}
    },
    [key],
  );

  return [hydrated ? value : fallback, set];
}

export default function Home() {
  const [relationship, setRelationship] = useSessionState<Relationship>("rel", "romantic");
  const [message, setMessage] = useSessionState("msg", "");
  const [context, setContext] = useSessionState("ctx", "");
  const [character, setCharacter] = useSessionState("char", "");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const canSubmit = message.trim().length > 0 && status !== "loading";

  function handleTabSwitch(value: Relationship) {
    setRelationship(value);
    setMessage("");
    setContext("");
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
          relationship,
          character: character.trim() || undefined,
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
    <main className="mx-auto max-w-[600px] px-5 py-14 pb-28">
      {/* 顶部 */}
      <header className="mb-12 text-center">
        <h1 className="text-4xl font-bold tracking-wide sm:text-5xl">
          这句话什么意思
        </h1>
        <p className="mt-4 text-sm tracking-wide text-coffee-light">
          TA 说的话，背后可能是另一个意思
        </p>
      </header>

      {/* 关系选择 */}
      <div className="mb-8 flex flex-wrap justify-center gap-2.5">
        {RELATIONSHIPS.map((r) => (
          <button
            key={r.value}
            onClick={() => handleTabSwitch(r.value)}
            className={`rounded-full px-5 py-2 text-sm font-medium transition-all ${
              relationship === r.value
                ? "bg-accent text-white shadow-sm"
                : "border border-warm-border text-coffee-light hover:border-accent/40 hover:text-coffee"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* 输入区 */}
      <div className="space-y-5">
        <div>
          <label className="mb-2 block text-sm font-medium">TA 说了什么</label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="比如：随便吧，你开心就好"
            rows={4}
            className="w-full resize-none rounded-2xl border border-warm-border bg-white px-4 py-3.5 text-base leading-relaxed placeholder:text-coffee-light/40 focus:border-accent focus:ring-1 focus:ring-accent/20 focus:outline-none transition-colors"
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
            className="w-full resize-none rounded-2xl border border-warm-border bg-white px-4 py-3.5 text-base leading-relaxed placeholder:text-coffee-light/40 focus:border-accent focus:ring-1 focus:ring-accent/20 focus:outline-none transition-colors"
          />
        </div>
        {/* 人物视角 */}
        <div>
          <label className="mb-2 block text-sm font-medium">
            请 TA 来点评<span className="ml-1 font-normal text-coffee-light/60">（可选，输入一个角色名）</span>
          </label>
          <input
            value={character}
            onChange={(e) => setCharacter(e.target.value)}
            placeholder="比如：林黛玉、鲁迅、王熙凤…"
            className="w-full rounded-2xl border border-warm-border bg-white px-4 py-3 text-base placeholder:text-coffee-light/40 focus:border-accent focus:ring-1 focus:ring-accent/20 focus:outline-none transition-colors"
          />
        </div>
      </div>

      {/* 按钮 */}
      <button
        onClick={handleSubmit}
        disabled={!canSubmit}
        className="mt-7 w-full rounded-2xl bg-accent py-4 text-base font-semibold text-white shadow-sm transition-all hover:bg-accent-hover hover:shadow-md active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-coffee-light/20 disabled:text-coffee-light/40 disabled:shadow-none"
      >
        {status === "loading" ? "AI 正在读心…" : "翻译这句话"}
      </button>

      {/* 错误提示 */}
      {status === "error" && (
        <div className="mt-8 rounded-2xl bg-accent-light px-5 py-4 text-center text-sm text-accent">
          AI 有点累了，再试一次？
        </div>
      )}

      {/* 结果区 */}
      {result && status === "success" && (
        <div className="mt-10">
          {/* 分割线 */}
          <div className="mb-8 flex items-center gap-3">
            <div className="h-px flex-1 bg-warm-border" />
            <span className="text-xs text-coffee-light/50">分析报告</span>
            <div className="h-px flex-1 bg-warm-border" />
          </div>

          <div className="space-y-6">
            {/* 真实意思 — 核心卡片 */}
            <div className="overflow-hidden rounded-2xl bg-white shadow-md">
              <div className="flex">
                <div className="w-1.5 shrink-0 bg-accent" />
                <div className="px-6 py-5">
                  <span className="inline-block rounded-full bg-accent-light px-3 py-0.5 text-xs font-medium text-accent">
                    可能的真意
                  </span>
                  <p className="mt-3 text-lg font-bold leading-relaxed">
                    {result.real_meaning}
                  </p>
                </div>
              </div>
            </div>

            {/* 情绪 + 警告 横向排列 */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* 情绪 */}
              <div className="rounded-2xl bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-sm font-medium">情绪感知</span>
                  <span className="rounded-full bg-accent-light px-3 py-0.5 text-xs font-medium text-accent">
                    {result.emotion.label}
                  </span>
                </div>
                <TemperatureBar ratio={result.emotion.positive_ratio} />
              </div>

              {/* 警告 */}
              {result.warnings.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  {result.warnings.map((w, i) => (
                    <div
                      key={i}
                      className="flex flex-1 overflow-hidden rounded-2xl bg-[#FFF8EE] shadow-sm"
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

            {/* 人物点评 */}
            {result.character_take && (
              <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
                <div className="flex">
                  <div className="w-1.5 shrink-0 bg-[#8B5CF6]" />
                  <div className="px-6 py-5">
                    <span className="inline-block rounded-full bg-[#F3EEFF] px-3 py-0.5 text-xs font-medium text-[#8B5CF6]">
                      {character ? `${character}的看法` : "角色点评"}
                    </span>
                    <p className="mt-3 text-base leading-relaxed italic">
                      &ldquo;{result.character_take}&rdquo;
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 建议回复 */}
            {result.suggested_replies.length > 0 && (
              <div>
                <h3 className="mb-3 text-sm font-medium">可以这样回</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  {result.suggested_replies.map((reply, i) => (
                    <ReplyCard key={i} tone={reply.tone} text={reply.text} />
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

function TemperatureBar({ ratio }: { ratio: number }) {
  const clamped = Math.max(0, Math.min(100, ratio));
  return (
    <div>
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-gradient-to-r from-[#5B8DEF] via-[#E8DDD4] to-[#E87A5D]">
        <div
          className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent shadow-md"
          style={{ left: `${clamped}%` }}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-coffee-light/40">
        <span>消极</span>
        <span>积极</span>
      </div>
    </div>
  );
}

function ReplyCard({ tone, text }: { tone: string; text: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="group relative rounded-2xl bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <span className="inline-block rounded-full bg-accent-light px-2.5 py-0.5 text-xs font-medium text-accent">
        {tone}
      </span>
      <p className="mt-2 pr-6 text-sm leading-relaxed">{text}</p>
      <button
        onClick={handleCopy}
        className="absolute right-3 top-3 rounded-md p-1 text-coffee-light/30 transition-colors hover:bg-accent-light hover:text-accent"
        aria-label="复制"
      >
        {copied ? (
          <span className="text-xs font-medium text-accent">✓</span>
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
