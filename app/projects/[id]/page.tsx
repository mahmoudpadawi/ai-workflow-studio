import Link from "next/link";
import { notFound } from "next/navigation";
import { agentName, getProject, listActivity, listAgents, listTasks, projectStats, taskTiming, type Task } from "@/lib/queries";
import { Alert, Progress, StatusBadge, TaskLink, fmtDate, fmtH } from "@/components/ui";
import { PRIORITIES, PROJECT_STATUS, SESSION_LABEL, STATUSES, STATUS_COLOR, STATUS_LABEL, TYPES } from "@/lib/constants";
import { approveAction, decisionAction, generateDeliveryAction, instinctRunAction, projectFailoverAction, thresholdAction, projectStatusAction, saveOutputAction, taskStatusAction } from "@/app/actions";
import { deliveryChecks } from "@/lib/delivery";
import { db } from "@/lib/db";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/Flash";
export const dynamic = "force-dynamic";

const TABS = [["overview", "نظرة عامة"], ["kanban", "Kanban"], ["timeline", "Timeline"], ["runner", "Agent Runner"], ["delivery", "Final Delivery"]];

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; err?: string; ok?: string }> }) {
  const { id } = await params; const { tab = "overview", err, ok } = await searchParams;
  const p = getProject(Number(id)); if (!p) notFound();
  const tasks = listTasks(p.id); const agents = listAgents(); const st = projectStats(p, tasks);
  const base = `/projects/${p.id}`;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-bold">{p.name}</h1>
          <div className="muted">{TYPES[p.type]} · أولوية {PRIORITIES[p.priority]} · {PROJECT_STATUS[p.status]}{p.due_date ? ` · التسليم ${p.due_date}` : ""}</div></div>
        <div className="flex flex-wrap gap-2">
          <form action={projectFailoverAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="on" value={p.auto_failover ? "0" : "1"} /><button className="btn-ghost" title="لو ليميت وكيل خلص في نص مهمة، تتحول لأفضل وكيل تاني">{p.auto_failover ? "✔ التحويل التلقائي مفعّل (إيقاف)" : "تفعيل التحويل التلقائي"}</button></form>
          {p.auto_failover === 1 && <form action={thresholdAction} className="flex items-center gap-1"><input type="hidden" name="id" value={p.id} /><label className="muted" htmlFor="th">الحد %</label><input id="th" name="threshold" type="number" min={50} max={100} defaultValue={p.failover_threshold} className="input w-20" /><button className="btn-ghost">حفظ</button></form>}
          {p.status === "active" && <form action={projectStatusAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="paused" /><button className="btn-ghost">إيقاف</button></form>}
          {p.status === "paused" && <form action={projectStatusAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="active" /><button className="btn-ghost">استكمال</button></form>}
          {p.status !== "archived" && <form action={projectStatusAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="archived" /><button className="btn-ghost">أرشفة</button></form>}
          {p.status === "archived" && <form action={projectStatusAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="active" /><button className="btn-ghost">استعادة</button></form>}
        </div>
      </div>
      <Flash err={err} ok={ok} />
      <div className="card"><Progress value={st.progress} /><div className="muted mt-2">{st.done}/{st.total} مهام · المتبقي ~{fmtH(st.remainingH)} · متأخرة {st.late} · متوقفة {st.blocked.length}</div></div>
      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800" aria-label="تبويبات المشروع">
        {TABS.map(([k, l]) => <Link key={k} href={`${base}?tab=${k}`} className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === k ? "border-brand font-semibold text-brand" : "border-transparent text-slate-500"}`}>{l}</Link>)}
      </nav>

      {tab === "overview" && <Overview p={p} tasks={tasks} agents={agents} />}
      {tab === "kanban" && <Kanban tasks={tasks} agents={agents} />}
      {tab === "timeline" && <Timeline p={p} tasks={tasks} agents={agents} />}
      {tab === "runner" && <Runner p={p} tasks={tasks} agents={agents} />}
      {tab === "delivery" && <Delivery pid={p.id} />}
    </>
  );
}

function Overview({ p, tasks, agents }: { p: ReturnType<typeof getProject> & {}; tasks: Task[]; agents: ReturnType<typeof listAgents> }) {
  const files = db().prepare("SELECT * FROM files WHERE project_id=?").all(p.id) as { name: string; size: number }[];
  const act = listActivity({ projectId: p.id, limit: 10 });
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className="card"><h2 className="mb-2 font-semibold">الـBrief</h2><p className="whitespace-pre-wrap text-sm">{p.brief || "—"}</p>
          <div className="muted mt-2">المخرج النهائي: {p.deliverable || "—"}</div>
          {files.length > 0 && <div className="muted mt-1">الملفات: {files.map((f) => `${f.name} (${Math.round(f.size / 1024)}KB)`).join("، ")}</div>}</div>
        <div className="card overflow-x-auto"><h2 className="mb-2 font-semibold">المهام</h2>
          <table className="w-full min-w-[560px] text-sm"><thead className="muted text-start"><tr><th className="text-start">#</th><th className="text-start">المهمة</th><th className="text-start">الوكيل</th><th className="text-start">الحالة</th><th className="text-start">التقدم</th><th className="text-start">الوقت</th></tr></thead>
            <tbody>{tasks.map((t) => <tr key={t.id} className="border-t border-slate-100 dark:border-slate-800"><td className="py-2">{t.seq}</td><td><TaskLink id={t.id}>{t.title}</TaskLink></td><td>{agentName(agents, t.agent_id)}</td><td><StatusBadge status={t.status} /></td><td className="w-32"><Progress value={t.progress} status={t.status} /></td><td>{fmtH(t.est_hours)}</td></tr>)}</tbody></table></div>
      </div>
      <div className="card"><h2 className="mb-2 font-semibold">آخر نشاط</h2>
        <ul className="space-y-2 text-sm">{act.map((a) => <li key={a.id}><div>{a.message}</div><div className="muted">{fmtDate(a.ts)}</div></li>)}</ul></div>
    </div>
  );
}

function Kanban({ tasks, agents }: { tasks: Task[]; agents: ReturnType<typeof listAgents> }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2" data-testid="kanban">
      <div className="grid min-w-[1080px] grid-cols-6 gap-3">
        {STATUSES.map((s) => { const col = tasks.filter((t) => t.status === s);
          return (
            <section key={s} className="rounded-xl bg-slate-100 p-2 dark:bg-slate-900/60" aria-label={STATUS_LABEL[s]}>
              <h3 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold"><span className="flex items-center gap-1"><i className={`h-2 w-2 rounded-full ${STATUS_COLOR[s]}`} />{STATUS_LABEL[s]}</span><span className="muted">{col.length}</span></h3>
              <div className="space-y-2">
                {col.map((t) => (
                  <article key={t.id} className="card !p-3 text-sm">
                    <TaskLink id={t.id}><b>{t.seq}. {t.title}</b></TaskLink>
                    <div className="muted mt-1">{agentName(agents, t.agent_id)} · {fmtH(t.est_hours)}</div>
                    <div className="mt-2"><Progress value={t.progress} status={t.status} /></div>
                    {t.block_reason && <div className="mt-1 text-xs text-rose-500">{t.block_reason}</div>}
                  </article>))}
                {col.length === 0 && <div className="muted px-1 py-4 text-center">لا مهام</div>}
              </div>
            </section>); })}
      </div>
    </div>
  );
}

function Timeline({ p, tasks, agents }: { p: NonNullable<ReturnType<typeof getProject>>; tasks: Task[]; agents: ReturnType<typeof listAgents> }) {
  const at = Date.now(); const start = new Date(p.created_at).getTime();
  const rows = tasks.map((t) => ({ t, m: taskTiming(t, p, at) }));
  const span = Math.max(1, ...rows.map((r) => (Math.max(r.m.plannedEnd, r.m.finished ?? 0, r.m.started ? at : 0) - start) / 3600_000));
  const pct = (ms: number) => Math.max(0, Math.min(100, ((ms - start) / 3600_000 / span) * 100));
  const nowPct = pct(at);
  return (
    <div className="card overflow-x-auto" data-testid="timeline">
      <div className="muted mb-3">المحور بالساعات منذ بدء المشروع (إجمالي ~{fmtH(span)}). الشريط الملون = الزمن المخطط، الشريط الأبيض الداخلي = الزمن المنقضي، الخط الأحمر = الآن.</div>
      <div className="space-y-3">
        {rows.map(({ t, m }) => (
          <div key={t.id} className="grid grid-cols-1 items-center gap-1 md:grid-cols-[200px_1fr] md:gap-3">
            <div className="text-xs"><TaskLink id={t.id}><b>{t.seq}. {t.title}</b></TaskLink><div className="muted">{agentName(agents, t.agent_id)}{t.deps.length ? ` · يعتمد على ${t.deps.map((d) => tasks.find((x) => x.id === d)?.seq).join(", ")}` : ""}</div></div>
            <div className="relative h-8 rounded bg-slate-100 dark:bg-slate-800/60">
              <div className="absolute inset-y-0 w-px bg-rose-500" style={{ insetInlineStart: `${nowPct}%` }} />
              <div className={`absolute top-1 h-6 rounded ${STATUS_COLOR[t.status]} ${m.late ? "ring-2 ring-rose-500" : ""} opacity-80`} style={{ insetInlineStart: `${pct(m.plannedStart)}%`, width: `${Math.max(1.5, pct(m.plannedEnd) - pct(m.plannedStart))}%` }} title={`${STATUS_LABEL[t.status]} · متوقع ${fmtH(t.est_hours)}`}>
                {m.started && <div className="absolute inset-y-1 rounded bg-white/70" style={{ insetInlineStart: 0, width: `${Math.min(100, (m.elapsedH / t.est_hours) * 100)}%` }} />}
              </div>
            </div>
            <div className="md:col-span-2 -mt-0.5 flex flex-wrap gap-x-4 md:ps-[212px] text-[11px] text-slate-500 dark:text-slate-400">
              <span>بداية: {fmtDate(new Date(m.plannedStart).toISOString())}</span><span>متوقع {fmtH(t.est_hours)}</span><span>منقضي {fmtH(m.elapsedH)}</span>
              {m.late && <span className="font-semibold text-rose-500">متأخرة {fmtH(m.lateH)}</span>}
            </div>
          </div>))}
      </div>
    </div>
  );
}

function Runner({ p, tasks, agents }: { p: NonNullable<ReturnType<typeof getProject>>; tasks: Task[]; agents: ReturnType<typeof listAgents> }) {
  const open = tasks.filter((t) => t.status !== "done");
  return (
    <div className="space-y-4">
      <Alert kind="info">Agent Runner لا يستخدم أي API. لكل مهمة: 1) افتح موقع الوكيل وسجّل دخولك بنفسك. 2) انسخ الـPrompt والصقه هناك. 3) انسخ الناتج الفعلي والصقه هنا. لا تُسجَّل مهمة كمنفذة بدون مخرجات حقيقية.</Alert>
      {open.length === 0 && <div className="card">كل المهام مكتملة. انتقل إلى Final Delivery.</div>}
      {open.map((t) => { const a = agents.find((x) => x.id === t.agent_id)!; const ready = a.id === "instinct" || a.session_status === "ready";
        const depsDone = t.deps.every((d) => tasks.find((x) => x.id === d)?.status === "done");
        return (
          <section key={t.id} className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><TaskLink id={t.id}><b>{t.seq}. {t.title}</b></TaskLink><div className="flex items-center gap-2"><span className="text-sm">{a.name}</span><StatusBadge status={t.status} /></div></div>
            {!a.enabled && <Alert kind="warn">هذا الوكيل معطّل. غيّر الوكيل من صفحة المهمة.</Alert>}
            {!ready && <Alert kind="warn">بانتظار المستخدم: {SESSION_LABEL[a.session_status]}. <Link className="underline" href={`/agents#${a.id}`}>إدارة الجلسة</Link></Alert>}
            {!depsDone && <Alert kind="info">تنتظر اكتمال المهام التي تعتمد عليها.</Alert>}
            <div className="flex flex-wrap gap-2">
              <CopyButton text={t.prompt} />
              {a.url && <a className="btn-ghost" href={a.url} target="_blank" rel="noopener noreferrer">فتح {a.name} ↗</a>}
              {a.id === "instinct" && depsDone && t.status !== "review" && <form action={instinctRunAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="ret" value={`/projects/${p.id}?tab=runner`} /><button className="btn-primary">تشغيل Instinct (دمج داخلي)</button></form>}
              {a.id !== "instinct" && t.status !== "in_progress" && t.status !== "review" && <form action={taskStatusAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="in_progress" /><input type="hidden" name="ret" value={`/projects/${p.id}?tab=runner`} /><button className="btn-ghost" disabled={!depsDone}>بدأت التنفيذ</button></form>}
            </div>
            <details><summary className="cursor-pointer text-sm text-brand">عرض الـPrompt الجاهز</summary><pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-950">{t.prompt}</pre></details>
            {a.id !== "instinct" && (
              <form action={saveOutputAction} className="space-y-2"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="ret" value={`/projects/${p.id}?tab=runner`} />
                <label className="label">الصق ناتج {a.name} الفعلي</label><textarea name="output" rows={3} className="input" defaultValue={t.output} /><button className="btn-primary">حفظ المخرجات وإرسالها للمراجعة</button></form>)}
          </section>); })}
    </div>
  );
}

function Delivery({ pid }: { pid: number }) {
  const p = getProject(pid)!; const c = deliveryChecks(pid);
  const decisions = db().prepare("SELECT * FROM decisions WHERE project_id=? ORDER BY id DESC").all(pid) as { text: string; ts: string }[];
  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <h2 className="font-semibold">فحص الجاهزية</h2>
        <div className="flex flex-wrap gap-2 text-sm"><span className={c.claudeReviewed ? "text-emerald-500" : "text-amber-500"}>{c.claudeReviewed ? "✔" : "✖"} مراجعة Claude للجودة والمنطق</span><span className={c.geminiVerified ? "text-emerald-500" : "text-amber-500"}>{c.geminiVerified ? "✔" : "✖"} تحقق Gemini من الحقائق</span></div>
        {c.issues.map((i, k) => <Alert key={k} kind={i.level}>{i.text}</Alert>)}
        {c.ready && <Alert kind="ok">كل المتطلبات مكتملة، يمكنك مراجعة النسخة النهائية واعتمادها.</Alert>}
        <div className="flex flex-wrap gap-2">
          <form action={generateDeliveryAction}><input type="hidden" name="id" value={pid} /><button className="btn-primary">إنشاء / تحديث ملف التسليم</button></form>
          {p.delivery_md && <a className="btn-ghost" href={`/projects/${pid}/delivery.md`}>تنزيل ملف التسليم (.md)</a>}
          {!p.final_approved && <form action={approveAction}><input type="hidden" name="id" value={pid} /><button className="btn-ghost" disabled={!c.ready}>✔ اعتماد النسخة النهائية</button></form>}
          {p.final_approved ? <span className="text-emerald-500">✔ معتمد من المستخدم. لا يُرسل شيء خارج البرنامج تلقائيًا.</span> : null}
        </div>
      </div>
      <div className="card"><h2 className="mb-2 font-semibold">سجل القرارات</h2>
        <form action={decisionAction} className="mb-3 flex gap-2"><input type="hidden" name="id" value={pid} /><input name="text" className="input" placeholder="سجّل قرارًا..." /><button className="btn-ghost">إضافة</button></form>
        <ul className="space-y-1 text-sm">{decisions.map((d, i) => <li key={i}>{fmtDate(d.ts)}: {d.text}</li>)}{decisions.length === 0 && <li className="muted">لا توجد قرارات.</li>}</ul></div>
      {p.delivery_md && <div className="card"><h2 className="mb-2 font-semibold">معاينة ملف التسليم</h2><pre className="max-h-[480px] overflow-auto whitespace-pre-wrap text-sm">{p.delivery_md}</pre></div>}
    </div>
  );
}
