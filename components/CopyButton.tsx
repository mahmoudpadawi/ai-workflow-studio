"use client";
import { useState } from "react";
export default function CopyButton({ text, label = "نسخ الـPrompt" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="btn-ghost" onClick={async () => {
    try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    setOk(true); setTimeout(() => setOk(false), 1500);
  }}>{ok ? "تم النسخ ✓" : label}</button>;
}
