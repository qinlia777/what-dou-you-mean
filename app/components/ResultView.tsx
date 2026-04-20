"use client";

import { useState } from "react";
import type { Persona } from "@/app/lib/personas";
import type { AnalysisResult } from "@/app/lib/types";

interface ResultViewProps {
  result: AnalysisResult;
  persona: Persona;
}

export default function ResultView({ result, persona }: ResultViewProps) {
  return (
    <div className="space-y-8">
      {/* 分割线 */}
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-warm-border" />
        <span className="font-serif text-xs text-coffee-light/50">
          {persona.name}的话
        </span>
        <div className="h-px flex-1 bg-warm-border" />
      </div>

      {/* 真意 */}
      <div className="overflow-hidden rounded-2xl bg-white">
        <div className="flex">
          <div className="w-1.5 shrink-0" style={{ backgroundColor: persona.color }} />
          <div className="px-7 py-7">
            <span
              className="inline-block rounded-full px-3 py-0.5 text-xs font-medium"
              style={{ backgroundColor: persona.lightColor, color: persona.color }}
            >
              {persona.name}看透的真意
            </span>
            <p className="mt-4 font-serif text-xl font-bold leading-relaxed sm:text-2xl">
              {result.true_meaning}
            </p>
          </div>
        </div>
      </div>

      {/* 招牌字段 */}
      {result.signature_block && (
        <div
          className="rounded-2xl px-6 py-5"
          style={{ borderLeft: `3px solid ${persona.color}`, backgroundColor: `${persona.color}0D` }}
        >
          <h3 className="text-sm font-semibold tracking-wide" style={{ color: persona.color }}>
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
              style={{ backgroundColor: persona.lightColor, color: persona.color }}
            >
              {result.emotion}
            </span>
          </div>
          <TemperatureBar ratio={result.emotion_intensity} color={persona.color} />
        </div>
        {result.warnings.length > 0 && (
          <div className="flex flex-col gap-2.5">
            {result.warnings.map((w, i) => (
              <div key={i} className="flex flex-1 overflow-hidden rounded-2xl bg-[#FFF8EE]">
                <div className="w-1 shrink-0 bg-[#F0C36D]" />
                <div className="px-4 py-3 text-sm leading-relaxed">
                  <span className="mr-1.5">⚠️</span>{w}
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
            <div className="w-1.5 shrink-0 opacity-60" style={{ backgroundColor: persona.color }} />
            <div className="px-6 py-5">
              <span
                className="inline-block rounded-full px-3 py-0.5 text-xs font-medium"
                style={{ backgroundColor: persona.lightColor, color: persona.color }}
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
              <ReplyCard key={i} style={reply.style} text={reply.text} color={persona.color} lightColor={persona.lightColor} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---- Private sub-components ---- */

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
