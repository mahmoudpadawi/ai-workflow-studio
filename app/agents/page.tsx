import { agentState, listAgents, listTasks } from "@/lib/queries";
import { SKILL_LABEL } from "@/lib/agents";
import { SESSION_LABEL } from "@/lib/constants";
import { agentLimitAction, sessionAction } from "@/app/actions";
import { TaskLink } from "@/components/ui";
import AgentForm from "@/components/AgentForm";
import { toggleAgentAction, deleteAgentAction } from "@/app/actions";
import Flash from "@/components/Flash";
export const dynamic = "force-dynamic";

export default async function Agents({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const { err, ok } = await searchParams; const agents = listAgents(); const tasks = listTasks();
  const label = { busy: "مشغول", available: "متاح", awaiting_user: "بانتظار المستخدم" } as const;
  return (
    <>
      <h1 className="text-2xl font-bold">الوكلاء</h1>
      <Flash err={err} ok={ok} />
      <p className="muted">Claude وAnthropic مسار واحد داخل النظام. لا يستخدم البرنامج أي API: يتم التواصل مع الوكلاء عبر مواقعهم في المتصفح بعد تسجيل دخولك أنت. لا تُحفظ كلمات مرور أو رموز تحقق.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {agents.map((a) => { const s = agentState(a, tasks);
          return (
            <section key={a.id} className={`card space-y-3 ${a.enabled ? "" : "opacity-60"}`} id={a.id}>
              <div className="flex items-start justify-between gap-2"><div><h2 className="text-lg font-bold">{a.name}</h2><div className="muted">{a.role}</div></div>
                <span className="rounded-full border px-2 py-0.5 text-xs">{a.enabled ? label[s.state] : "معطّل"}</span></div>
              <dl className="grid gap-2 text-sm">
                <div><dt className="label">نقاط القوة</dt><dd>{a.strengths.join("، ")}</dd></div>
                <div><dt className="label">نقاط الضعف</dt><dd>{a.weaknesses.join("، ")}</dd></div>
                <div><dt className="label">المهام المناسبة</dt><dd>{a.suitable.join("، ")}</dd></div>
                <div><dt className="label">أعلى المهارات</dt><dd className="flex flex-wrap gap-1">{Object.entries(a.skills).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => <span key={k} className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{SKILL_LABEL[k as keyof typeof SKILL_LABEL]} {v}</span>)}</dd></div>
                <div><dt className="label">جودة المخرجات السابقة</dt><dd>{a.quality}/10 · سرعة نسبية ×{a.speed}</dd></div>
                <div><dt className="label">المهام الحالية</dt><dd>{s.current.length ? s.current.map((t) => <div key={t.id}><TaskLink id={t.id}>{t.title}</TaskLink></div>) : "لا شيء"}</dd></div>
              </dl>
              {a.id !== "instinct" ? (
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="mb-2 text-sm">الجلسة: <b>{SESSION_LABEL[a.session_status]}</b></div>
                  <div className="flex flex-wrap gap-2">
                    {a.url && <a className="btn-ghost" href={a.url} target="_blank" rel="noopener noreferrer">فتح {a.name} في المتصفح ↗</a>}
                    <form action={sessionAction}><input type="hidden" name="agent" value={a.id} /><input type="hidden" name="status" value="ready" /><button className="btn-ghost">سجّلت دخولي، الجلسة جاهزة</button></form>
                    <form action={sessionAction}><input type="hidden" name="agent" value={a.id} /><input type="hidden" name="status" value="login_required" /><button className="btn-danger">ظهر Login / OTP / CAPTCHA</button></form>
                    <form action={agentLimitAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="hit" value={a.limit_hit ? "0" : "1"} /><button className="btn-ghost">{a.limit_hit ? "الليميت تجدد، رجّعه متاح" : "الليميت خلص"}</button></form>
                  </div>
                  {a.limit_hit ? <div className="mt-2 text-sm text-rose-500">الليميت خلص: لن يُختار كبديل في التحويل التلقائي حتى تضغط "الليميت تجدد".</div> : null}
                </div>) : <div className="muted border-t border-slate-200 pt-3 dark:border-slate-800">Instinct جزء من البرنامج نفسه: يوزع ويدمج ويتابع.</div>}
              <details className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <summary className="cursor-pointer text-sm font-semibold text-brand">تعديل الوكيل</summary>
                <div className="mt-3 space-y-3">
                  <AgentForm a={a} />
                  {a.id !== "instinct" && (
                    <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                      <form action={toggleAgentAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="enabled" value={a.enabled ? "0" : "1"} /><button className="btn-ghost">{a.enabled ? "تعطيل" : "تفعيل"}</button></form>
                      <form action={deleteAgentAction}><input type="hidden" name="id" value={a.id} /><button className="btn-danger">حذف</button></form>
                    </div>)}
                </div>
              </details>
            </section>); })}
      </div>
      <section className="card" id="add-agent">
        <h2 className="mb-3 text-lg font-bold">+ إضافة وكيل جديد</h2>
        <p className="muted mb-3">أي موقع AI تستخدمه بنفسك من المتصفح. حدّد مهاراته ليدخل في التوزيع التلقائي.</p>
        <AgentForm />
      </section>
    </>
  );
}
