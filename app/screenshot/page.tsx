"use client";

import { useState, useEffect } from "react";
import { PERSONAS, type Persona } from "@/app/lib/personas";
import ScreenshotFlow from "@/app/components/ScreenshotFlow";

export default function ScreenshotPage() {
  const [persona, setPersona] = useState<Persona>(PERSONAS[0]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("persona");
      if (stored) {
        const id = JSON.parse(stored);
        const found = PERSONAS.find((p) => p.id === id);
        if (found) setPersona(found);
      }
    } catch {}
  }, []);

  function handlePersonaChange(p: Persona) {
    setPersona(p);
    try { localStorage.setItem("persona", JSON.stringify(p.id)); } catch {}
  }

  return (
    <main className="mx-auto max-w-[600px] px-5 py-16 pb-28">
      <header className="mb-10 text-center">
        <h1 className="font-serif text-3xl font-bold sm:text-4xl">上传微信截图</h1>
        <p className="mt-3 text-sm text-coffee-light">拍一张聊天截图，AI 帮你识别对话内容</p>
      </header>
      <ScreenshotFlow persona={persona} onPersonaChange={handlePersonaChange} />
    </main>
  );
}
