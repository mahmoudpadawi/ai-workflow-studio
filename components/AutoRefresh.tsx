"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

// تحديث تلقائي للصفحة كل كام ثانية بدون ما تفقد اللي بتكتبه.
const EVERY_MS = 5000;

export default function AutoRefresh() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (path === "/login") return;
    const typing = () => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && !["checkbox", "radio", "button", "submit"].includes((el as HTMLInputElement).type)) || el.isContentEditable;
    };
    const tick = () => {
      if (document.visibilityState !== "visible" || typing()) return; // التبويب مخفي أو بتكتب: استنى
      router.refresh();
    };
    const id = setInterval(tick, EVERY_MS);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVisible); };
  }, [router, path]);
  return null;
}
