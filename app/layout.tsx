import "./globals.css";
import Link from "next/link";
import type { Metadata } from "next";
import ThemeToggle from "@/components/ThemeToggle";
import Notifications from "@/components/Notifications";
import AutoRefresh from "@/components/AutoRefresh";

export const metadata: Metadata = { title: "AI Workflow Studio", description: "إدارة مشاريع متعددة الوكلاء AI" };
const nav = [["/", "الرئيسية"], ["/projects", "المشاريع"], ["/projects/new", "مشروع جديد"], ["/agents", "الوكلاء"]];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem('aws-theme')==='light')document.documentElement.classList.remove('dark')}catch(e){}` }} /></head>
      <body>
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <Link href="/" className="me-auto whitespace-nowrap text-lg font-bold text-brand md:me-0">AI Workflow Studio</Link>
            <nav className="order-last flex w-full gap-1 overflow-x-auto md:order-none md:w-auto md:flex-1" aria-label="التنقل">
              {nav.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800">{l}</Link>)}
            </nav>
            <Notifications />
            <ThemeToggle />
          </div>
        </header>
        <AutoRefresh />
        <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
