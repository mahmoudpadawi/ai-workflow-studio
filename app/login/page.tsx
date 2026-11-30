export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (!process.env.AWS_PASSWORD) redirect("/");
  const { e } = await searchParams;
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <form method="post" action="/api/login" className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-center text-xl font-bold">تسجيل الدخول</h1>
        <p className="text-center text-sm text-slate-500 dark:text-slate-400">هذه النسخة محمية بكلمة مرور. أدخلها للمتابعة.</p>
        {e ? <p className="rounded-lg bg-red-50 px-3 py-2 text-center text-sm text-red-600 dark:bg-red-950/40 dark:text-red-400">كلمة المرور غير صحيحة</p> : null}
        <input
          type="password"
          name="password"
          required
          autoFocus
          placeholder="كلمة المرور"
          className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-center dark:border-slate-700"
        />
        <button type="submit" className="w-full rounded-lg bg-brand px-3 py-2 font-semibold text-white">دخول</button>
      </form>
    </div>
  );
}
