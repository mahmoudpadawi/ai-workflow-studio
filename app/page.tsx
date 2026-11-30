import Link from "next/link";
import { agentState, getProject, listActivity, listAgents, listProjects, listTasks, projectStats, taskTiming } from "@/lib/queries";
import { Alert, Progress, Stat, TaskLink, fmtDate, fmtH } from "@/components/ui";
import { PROJECT_STATUS, STATUS_LABEL } from "@/lib/constants";
import { SESSION_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default function Dashboard() {
  const projects = listProjects(); const active = projects.filter((p) => p.status === "active");
  const tasks = listTasks(); const agents = listAgents(); const pById = new Map(projects.map((p) => [p.id, p]));
  const activeIds = new Set(active.map((p) => p.id));
  const activeTasks = tasks.filter((t) => activeIds.has(t.project_id));
  const done = tasks.filter((t) => t.status === "done").length;
  const late = activeTasks.filter((t) => taskTiming(t, pById.get(t.project_id)!).late);
  const blocked = tasks.filter((t) => t.status === "blocked" && pById.get(t.project_id)?.status !== "archived");
  const waitingUser = agents.filter((a) => a.enabled && a.id !== "instinct" && a.session_status !== "ready");
  const activity = listActivity({ limit: 8 });
  const stateLabel = { busy: "مشغول", available: "متاح", awaiting_user: "بانتظار المستخدم" } as const;
  const stateColor = { busy: "bg-sky-500", available: "bg-emerald-500", awaiting_user: "bg-amber-500" } as const;
  return (
    <>
      <h1 className="text-2xl font-bold">لوحة التحكم</h1>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="المشاريع النشطة" value={active.length} />
        <Stat label="المهام المكتملة" value={done} tone="text-emerald-500" />
        <Stat label="المهام المتأخرة" value={late.length} tone={late.length ? "text-rose-500" : ""} />
        <Stat label="المهام المتوقفة" value={blocked.length} tone={blocked.length ? "text-amber-500" : ""} />
      </section>

      {(blocked.length > 0 || late.length > 0 || waitingUser.length > 0) && (
        <section className="space-y-2" aria-label="تنبيهات">
          {blocked.map((t) => <Alert key={t.id} kind="error">متوقفة: <TaskLink id={t.id}>{t.title}</TaskLink> ({pById.get(t.project_id)?.name}) {t.block_reason && `: ${t.block_reason}`}</Alert>)}
          {late.slice(0, 4).map((t) => <Alert key={t.id} kind="warn">متأخرة {fmtH(taskTiming(t, pById.get(t.project_id)!).lateH)}: <TaskLink id={t.id}>{t.title}</TaskLink> ({pById.get(t.project_id)?.name})</Alert>)}
          {waitingUser.length > 0 && <Alert kind="info">بانتظار تدخل المستخدم (تسجيل دخول / OTP / CAPTCHA): {waitingUser.map((a) => a.name).join("، ")}. <Link className="underline" href="/agents">إدارة الجلسات</Link></Alert>}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">المشاريع</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {projects.filter((p) => p.status !== "archived").map((p) => {
            const st = projectStats(p, tasks.filter((t) => t.project_id === p.id));
            return (
              <Link key={p.id} href={`/projects/${p.id}`} className="card block hover:border-brand">
                <div className="flex items-center justify-between gap-2"><b>{p.name}</b><span className="muted">{PROJECT_STATUS[p.status]}</span></div>
                <div className="my-3"><Progress value={st.progress} /></div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>مكتمل {st.done}/{st.total}</span><span>متبقي ~{fmtH(st.remainingH)}</span>
                  <span className={st.late ? "text-rose-500" : ""}>متأخرة {st.late}</span>
                  <span className={st.blocked.length ? "text-amber-500" : ""}>متوقفة {st.blocked.length}</span>
                </div>
              </Link>
            );
          })}
          {projects.length === 0 && <div className="card text-sm">لا توجد مشاريع بعد. <Link href="/projects/new" className="text-brand underline">أنشئ أول مشروع</Link> أو شغّل <code>npm run seed</code> لبيانات تجريبية.</div>}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">حالة الوكلاء</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {agents.filter((a) => a.enabled).map((a) => { const s = agentState(a, tasks.filter((t) => activeIds.has(t.project_id)));
            return (
              <Link href="/agents" key={a.id} className="card block hover:border-brand">
                <div className="flex items-center justify-between"><b>{a.name}</b><span className="flex items-center gap-1 text-xs"><i className={`h-2 w-2 rounded-full ${stateColor[s.state]}`} />{stateLabel[s.state]}</span></div>
                <div className="muted mt-1">{a.role}</div>
                <div className="mt-2 text-xs">قيد التنفيذ: {s.current.length} · بالانتظار/المراجعة: {s.queued.length}</div>
                {a.id !== "instinct" && <div className="muted mt-1">{SESSION_LABEL[a.session_status]}</div>}
              </Link>
            ); })}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-2 font-semibold">آخر نشاط</h2>
          <ul className="space-y-2 text-sm">
            {activity.map((a) => <li key={a.id} className="flex flex-col border-b border-slate-100 pb-2 last:border-0 dark:border-slate-800"><span>{a.message}</span><span className="muted">{fmtDate(a.ts)}{a.project_id ? ` · ${getProject(a.project_id)?.name ?? ""}` : ""}</span></li>)}
            {activity.length === 0 && <li className="muted">لا يوجد نشاط بعد.</li>}
          </ul>
        </div>
        <div className="card">
          <h2 className="mb-2 font-semibold">المهام القادمة / قيد التنفيذ</h2>
          <ul className="space-y-2 text-sm">
            {activeTasks.filter((t) => t.status === "in_progress" || t.status === "todo" || t.status === "review").slice(0, 8).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2"><TaskLink id={t.id}>{t.title}</TaskLink><span className="muted whitespace-nowrap">{STATUS_LABEL[t.status]}</span></li>))}
          </ul>
        </div>
      </section>
    </>
  );
}
