"use client";
import { useEffect, useState } from "react";
export default function ThemeToggle() {
  const [dark, setDark] = useState(true);
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);
  return (
    <button className="btn-ghost" aria-label="تبديل الوضع" onClick={() => {
      const next = !dark; setDark(next);
      document.documentElement.classList.toggle("dark", next);
      localStorage.setItem("aws-theme", next ? "dark" : "light");
    }}>{dark ? "فاتح" : "داكن"}</button>
  );
}
