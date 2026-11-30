import Link from "next/link";
import { notFound } from "next/navigation";
import { agentName, ensureSubtasks, listSubtasks, stepPrompt, getProject, getTask, listActivity, listAgents, listTasks, taskTiming } from "@/lib/queries";
import { Alert, Progress, StatusBadge, TaskLink, fmtDate, fmtH } from "@/components/ui";
import { STATUSES, STATUS_LABEL } from "@/lib/constants";
import { failoverAction, stepDoneAction, reassignAction, reviewNotesAction, saveOutputAction, taskStatusAction } from "@/app/actions";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/Flash";
export const dynamic = "force-dynamic";

export default async function TaskPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; ok?: string }> }) {
  const { id } = await params; const { err, ok } = await searchParams;
  const t = getTask(Number(id)); if (!t) notFound();
  { const pp = getProject(t.project_id); if (pp?.auto_failover) ensureSubtasks(t.id); }
  const p = getProject(t.project_id)!; const agents = listAgents(); const all = listTasks(p.id); const m = taskTiming(t, p);
  const a = agents.find((x) => x.id === t.agent_id)!; const steps = p.auto_failover ? listSubtasks(t.id) : []; const next = steps.find((x) => !x.done_at); const act = listActivity({ taskId: t.id, limit: 15 });
  return (
    <>
      <div className="muted"><Link href={`/projects/${p.id}`} className="underline">{p.name}</Link> / مهمة {t.seq}</div>
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-bold">{t.title}</h1><StatusBadge status={t.status} /></div>
      <Flash err={err} ok={ok} />
      {t.status === "blocked" && <Alert kind="error">متوقفة: {t.block_reason || "بدون سبب"}</Alert>}
      {a.id !== "instinct" && a.session_status !== "ready" && <Alert kind="warn">بانتظار المستخدم: جلسة {a.name} غير جاهزة. <Link className="underline" href={`/agents#${a.id}`}>إدارة الجلسة</Link></Alert>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <section className="card space-y-2"><p className="text-sm">{t.description}</p>
            <div className="text-sm"><b>الوكيل المسؤول:</b> {a.name}</div><div className="muted">سبب الاختيار: {t.reason}</div>
            <div className="text-sm"><b>المدخلات والملفات:</b> {t.inputs || (t.deps.length ? "مخرجات: " + t.deps.map((d) => all.find((x) => x.id === d)?.title).join("، ") : "الـBrief فقط")}</div>
            <div className="text-sm"><b>معايير القبول:</b><ul className="list-disc ps-5">{t.acceptance.split("\n").map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            {t.deps.length > 0 && <div className="text-sm"><b>تعتمد على:</b> {t.deps.map((d) => { const x = all.find((y) => y.id === d)!; return <span key={d} className="me-2"><TaskLink id={d}>{x.seq}. {x.title}</TaskLink> <StatusBadge status={x.status} /></span>; })}</div>}
          </section>
          <section className="card space-y-2"><div className="flex items-center justify-between"><h2 className="font-semibold">Prompt جاهز للإرسال إلى {a.name}</h2><div className="flex gap-2"><CopyButton text={t.prompt} />{a.url && <a className="btn-ghost" href={a.url} target="_blank" rel="noopener noreferrer">فتح ↗</a>}</div></div>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-950">{t.prompt}</pre></section>
          {t.handoffs > 0 && <Alert kind="warn">حُوّلت هذه المهمة {t.handoffs} مرة بسبب انتهاء الليميت. الـPrompt أعلاه يحمل ما أُنجز حتى الآن.</Alert>}
          {steps.length > 0 && (
            <section className="card space-y-3"><h2 className="font-semibold">الخطوات الصغيرة ({steps.filter((x) => x.done_at).length}/{steps.length}) · الحد {p.failover_threshold}%</h2>
              <ul className="space-y-1 text-sm">{steps.map((x) => <li key={x.id}>{x.done_at ? "✅" : x === next ? "▶️" : "⬜"} {x.seq}. {x.title}{x.done_at && x.usage_after != null ? <span className="muted"> · استهلاك بعدها {x.usage_after}%</span> : null}</li>)}</ul>
              {next && a.id !== "instinct" && (<div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between"><b className="text-sm">Prompt الخطوة {next.seq} لـ {a.name}</b><CopyButton text={stepPrompt(t, next)} /></div>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-950">{stepPrompt(t, next)}</pre>
                <form action={stepDoneAction} className="space-y-2"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="step" value={next.id} />
                  <textarea name="output" rows={3} className="input" placeholder="الصق ناتج الخطوة من واجهة الوكيل" />
                  <input name="usage" className="input" placeholder={`استهلاك ${a.name} دلوقتي: رقم أو نص (مثال: 80 أو 80% أو 20% left)`} />
                  <p className="muted">البرنامج مش بيقدر يقرأ صفحة الاستهلاك بنفسه (من غير API)، فبتكتبه أنت بعد كل خطوة.</p>
                  <button className="btn-primary">تمت الخطوة، افحص الليميت</button></form></div>)}
            </section>)}
          {p.auto_failover === 1 && a.id !== "instinct" && t.status !== "done" && (
            <section className="card space-y-2"><h2 className="font-semibold">الليميت خلص؟ حوّل لوكيل تاني</h2>
              <p className="muted">لو {a.name} وقف في نص المهمة، الصق رسالة الليميت (اختياري) وأي ناتج جزئي، وهيتحول الشغل لأفضل وكيل متاح.</p>
              <form action={failoverAction} className="space-y-2"><input type="hidden" name="id" value={t.id} />
                <input name="limitMessage" className="input" placeholder="رسالة الليميت (اختياري)" />
                <textarea name="partial" rows={3} className="input" placeholder="الناتج الجزئي اللي طلع قبل ما الليميت يخلص (اختياري)" />
                <button className="btn-danger">الليميت خلص، حوّل المهمة</button></form></section>)}
          {p.auto_failover === 0 && a.id !== "instinct" && <p className="muted">التحويل التلقائي عند انتهاء الليميت غير مفعّل لهذا المشروع، فعّله من صفحة المشروع.</p>}
          <section className="card space-y-2"><h2 className="font-semibold">مخرجات الوكيل</h2>
            {t.output ? <pre className="whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-sm dark:bg-slate-950">{t.output}</pre> : <p className="muted">لا توجد مخرجات فعلية بعد. لا تُعتمد المهمة قبل لصق ناتج حقيقي.</p>}
            {a.id !== "instinct" && <form action={saveOutputAction} className="space-y-2"><input type="hidden" name="id" value={t.id} /><textarea name="output" rows={4} className="input" placeholder="الصق الناتج من واجهة الوكيل" defaultValue={t.output} /><button className="btn-primary">حفظ المخرجات</button></form>}</section>
          <section className="card space-y-2"><h2 className="font-semibold">ملاحظات المراجعة</h2>
            <form action={reviewNotesAction} className="space-y-2"><input type="hidden" name="id" value={t.id} /><textarea name="notes" rows={3} className="input" defaultValue={t.review_notes} /><button className="btn-ghost">حفظ الملاحظات</button></form></section>
        </div>
        <aside className="min-w-0 space-y-4">
          <section className="card space-y-2"><h2 className="font-semibold">التقدم والوقت</h2><Progress value={t.progress} status={t.status} />
            <dl className="grid grid-cols-2 gap-2 text-sm"><dt className="muted">متوقع</dt><dd>{fmtH(t.est_hours)}</dd><dt className="muted">منقضي</dt><dd>{fmtH(m.elapsedH)}</dd><dt className="muted">متبقي</dt><dd>{fmtH(m.remainingH)}</dd><dt className="muted">بدأت</dt><dd>{fmtDate(t.started_at)}</dd>{m.late && <><dt className="muted">تأخير</dt><dd className="text-rose-500">{fmtH(m.lateH)}</dd></>}</dl></section>
          <section className="card space-y-3"><h2 className="font-semibold">الإجراءات</h2>
            <form action={taskStatusAction} className="space-y-2"><input type="hidden" name="id" value={t.id} />
              <label className="label">الحالة</label><select name="status" defaultValue={t.status} className="input">{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
              <label className="label">نسبة الإنجاز (اختياري)</label><input name="progress" type="number" min={0} max={100} className="input" placeholder={String(t.progress)} />
              <label className="label">سبب التوقف (إن وُجد)</label><input name="reason" className="input" />
              <button className="btn-primary w-full">تحديث</button></form>
            <div className="flex gap-2"><form action={taskStatusAction} className="flex-1"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="blocked" /><input type="hidden" name="reason" value="أوقفها المستخدم" /><button className="btn-danger w-full">إيقاف</button></form>
              <form action={taskStatusAction} className="flex-1"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="done" /><button className="btn-ghost w-full">اعتماد ✔</button></form></div>
            <form action={reassignAction} className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800"><input type="hidden" name="id" value={t.id} /><label className="label">إعادة التعيين / تغيير الوكيل</label>
              <select name="agent" defaultValue={t.agent_id} className="input">{agents.filter((x) => x.enabled).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><button className="btn-ghost w-full">تغيير الوكيل</button></form>
          </section>
          <section className="card"><h2 className="mb-2 font-semibold">سجل النشاط</h2><ul className="space-y-2 text-sm">{act.map((x) => <li key={x.id}><div>{x.message}</div><div className="muted">{fmtDate(x.ts)}</div></li>)}{act.length === 0 && <li className="muted">لا نشاط.</li>}</ul></section>
        </aside>
      </div>
      <p className="muted">الوكيل الحالي: {agentName(agents, t.agent_id)}</p>
    </>
  );
}
