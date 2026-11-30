"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

type N = { id: number; kind: string; message: string; link: string | null; read: number; ts: string };
const ICON: Record<string, string> = { task_done: "✅", task_review: "🔍", blocked: "⛔", waiting_user: "⏳", project_done: "🎉", failover: "🔀" };

export default function Notifications() {
  const [items, setItems] = useState<N[]>([]);
  const [open, setOpen] = useState(false);
  const [toasts, setToasts] = useState<N[]>([]);
  const [sound, setSound] = useState(false);
  const [perm, setPerm] = useState<string>("default");
  const seen = useRef<number | null>(null);
  const soundRef = useRef(false);

  const beep = () => {
    try {
      const C = window.AudioContext || (window as any).webkitAudioContext; const c = new C(); const o = c.createOscillator(); const g = c.createGain();
      o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.08; o.start(); o.stop(c.currentTime + 0.18);
    } catch { /* الصوت غير مدعوم */ }
  };
  const poll = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" }); const list: N[] = await r.json(); setItems(list);
      const top = list[0]?.id ?? 0;
      if (seen.current === null) { seen.current = top; return; }
      const fresh = list.filter((n) => n.id > (seen.current as number)).reverse(); seen.current = Math.max(seen.current, top);
      if (fresh.length) {
        setToasts((t) => [...t, ...fresh].slice(-4));
        fresh.forEach((n) => setTimeout(() => setToasts((t) => t.filter((x) => x.id !== n.id)), 7000));
        if (soundRef.current) beep();
        if ("Notification" in window && Notification.permission === "granted") fresh.forEach((n) => { try { new Notification("AI Workflow Studio", { body: n.message }); } catch { /* ignore */ } });
      }
    } catch { /* السيرفر مش متاح مؤقتًا */ }
  }, []);
  useEffect(() => {
    const s = localStorage.getItem("aws-sound") === "1"; setSound(s); soundRef.current = s;
    if ("Notification" in window) setPerm(Notification.permission);
    poll(); const id = setInterval(poll, 4000); return () => clearInterval(id);
  }, [poll]);

  const unread = items.filter((n) => !n.read).length;
  const post = async (action: string) => { await fetch("/api/notifications", { method: "POST", body: JSON.stringify({ action }) }); poll(); };
  return (
    <div className="relative">
      <button className="btn-ghost relative" aria-label="الإشعارات" onClick={() => { setOpen((o) => !o); if (!open && unread) post("read"); }}>
        🔔{unread > 0 && <span className="absolute -end-1 -top-1 rounded-full bg-rose-500 px-1.5 text-xs text-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute end-0 z-30 mt-2 w-80 max-w-[90vw] space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900" role="dialog" aria-label="مركز الإشعارات">
          <div className="flex items-center justify-between"><b>الإشعارات</b><button className="text-xs underline" onClick={() => post("clear")}>مسح الكل</button></div>
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 text-xs dark:border-slate-700">
            <label className="flex items-center gap-1"><input type="checkbox" checked={sound} onChange={(e) => { setSound(e.target.checked); soundRef.current = e.target.checked; localStorage.setItem("aws-sound", e.target.checked ? "1" : "0"); if (e.target.checked) beep(); }} /> صوت</label>
            {"Notification" in (typeof window === "undefined" ? {} : window) && perm !== "granted" && perm !== "denied" && <button className="underline" onClick={async () => setPerm(await Notification.requestPermission())}>تفعيل إشعارات المتصفح</button>}
            {perm === "granted" && <span className="muted">إشعارات المتصفح مفعّلة</span>}
            {perm === "denied" && <span className="muted">إشعارات المتصفح مرفوضة من إعدادات المتصفح</span>}
          </div>
          <ul className="max-h-80 space-y-2 overflow-auto text-sm">
            {items.map((n) => <li key={n.id} className={n.read ? "opacity-70" : ""}>{ICON[n.kind] ?? "•"} {n.link ? <Link className="underline" href={n.link} onClick={() => setOpen(false)}>{n.message}</Link> : n.message}<div className="muted">{new Date(n.ts).toLocaleString("ar-EG")}</div></li>)}
            {items.length === 0 && <li className="muted">لا إشعارات بعد.</li>}
          </ul>
        </div>)}
      <div className="fixed bottom-4 start-4 z-40 flex w-80 max-w-[90vw] flex-col gap-2" aria-live="polite">
        {toasts.map((n) => <div key={n.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900">{ICON[n.kind] ?? "•"} {n.message}</div>)}
      </div>
    </div>
  );
}
