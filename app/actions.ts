"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, now } from "@/lib/db";
import * as q from "@/lib/queries";
import { approveFinal, generateDelivery } from "@/lib/delivery";
import { SKILL_LABEL } from "@/lib/agents";
import { STATUSES, TYPES, PRIORITIES, type Status } from "@/lib/constants";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const back = (url: string, err?: string, ok?: string): never => {
  const u = new URL(url, "http://x"); if (err) u.searchParams.set("err", err); if (ok) u.searchParams.set("ok", ok);
  redirect(u.pathname + u.search);
};

export async function createProjectAction(f: FormData) {
  const name = s(f, "name"); let brief = s(f, "brief");
  if (!name) back("/projects/new", "اسم المشروع مطلوب");
  const type = s(f, "type") in TYPES ? s(f, "type") : "mixed";
  const priority = s(f, "priority") in PRIORITIES ? s(f, "priority") : "medium";
  const files = f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
  const snippets: string[] = [];
  const saved: { name: string; size: number; text: string | null }[] = [];
  for (const file of files) {
    let text: string | null = null;
    if (file.size < 200_000 && (file.type.startsWith("text/") || /\.(md|txt|csv|json)$/i.test(file.name))) text = await file.text();
    saved.push({ name: file.name, size: file.size, text });
    if (text) snippets.push(`--- ${file.name} ---\n${text.slice(0, 1500)}`);
  }
  if (snippets.length) brief += `\n\nمحتوى الملفات المرفقة:\n${snippets.join("\n")}`;
  const pid = q.createProject({ name, brief, type, priority, dueDate: s(f, "dueDate") || null, deliverable: s(f, "deliverable"), autoFailover: f.get("autoFailover") === "on" });
  for (const x of saved) db().prepare("INSERT INTO files (project_id,name,size,text_content,created_at) VALUES (?,?,?,?,?)").run(pid, x.name, x.size, x.text, now());
  if (saved.length) {
    db().prepare("UPDATE tasks SET inputs=? WHERE project_id=?").run("ملفات: " + saved.map((x) => x.name).join("، "), pid);
    q.log(`أُرفقت ${saved.length} ملفات محلية بالمشروع.`, { projectId: pid });
  }
  revalidatePath("/");
  redirect(`/projects/${pid}?ok=` + encodeURIComponent("تم إنشاء المشروع وتوليد الـWorkflow"));
}

export async function projectStatusAction(f: FormData) {
  const id = Number(f.get("id")); q.setProjectStatus(id, s(f, "status")); revalidatePath("/");
  redirect(`/projects/${id}?ok=` + encodeURIComponent("تم تحديث حالة المشروع"));
}

export async function taskStatusAction(f: FormData) {
  const id = Number(f.get("id")); const status = s(f, "status") as Status; const t = q.getTask(id)!;
  const ret = s(f, "ret") || `/tasks/${id}`;
  if (!STATUSES.includes(status)) back(ret, "حالة غير صالحة");
  if (status === "in_progress") {
    const a = q.listAgents().find((x) => x.id === t.agent_id)!;
    if (a.session_status !== "ready") {
      q.setTaskStatus(id, "waiting"); q.notify("waiting_user", `«${t.title}» بانتظارك: جلسة ${a.name} غير جاهزة (سجّل دخولك).`, { projectId: t.project_id, taskId: id });
      q.log(`بانتظار المستخدم: جلسة ${a.name} غير جاهزة.`, { projectId: t.project_id, taskId: id, agentId: a.id });
      back(ret, `بانتظار المستخدم: سجّل دخولك إلى ${a.name} بنفسك ثم علّم الجلسة كجاهزة.`);
    }
  }
  const prog = s(f, "progress");
  const r = q.setTaskStatus(id, status, { reason: s(f, "reason"), progress: prog ? Math.max(0, Math.min(100, Number(prog))) : undefined });
  revalidatePath("/");
  back(ret, r.error, r.ok ? "تم تحديث المهمة" : undefined);
}

export async function saveOutputAction(f: FormData) {
  const id = Number(f.get("id")); const out = s(f, "output"); const ret = s(f, "ret") || `/tasks/${id}`;
  if (!out) back(ret, "الصق مخرجات الوكيل الفعلية أولًا");
  q.saveOutput(id, out); revalidatePath("/"); back(ret, undefined, "حُفظت المخرجات والمهمة الآن تحت المراجعة");
}

export async function reviewNotesAction(f: FormData) {
  const id = Number(f.get("id")); const t = q.getTask(id)!;
  db().prepare("UPDATE tasks SET review_notes=? WHERE id=?").run(s(f, "notes"), id);
  q.log("أُضيفت ملاحظات مراجعة.", { projectId: t.project_id, taskId: id });
  back(`/tasks/${id}`, undefined, "حُفظت الملاحظات");
}

export async function reassignAction(f: FormData) {
  const id = Number(f.get("id")); q.reassign(id, s(f, "agent")); revalidatePath("/"); back(`/tasks/${id}`, undefined, "تم تغيير الوكيل");
}

export async function sessionAction(f: FormData) {
  const id = s(f, "agent"); const status = s(f, "status"); const ret = s(f, "ret") || "/agents";
  if (id === "instinct") back(ret, "Instinct داخلي ولا يحتاج جلسة");
  db().prepare("UPDATE agents SET session_status=? WHERE id=?").run(status, id);
  q.log(`حالة جلسة ${id}: ${status === "ready" ? "جاهزة (أكّدها المستخدم)" : "بانتظار تدخل المستخدم"}.`, { agentId: id });
  revalidatePath("/"); back(ret, undefined, "تم تحديث حالة الجلسة");
}

export async function instinctRunAction(f: FormData) {
  const id = Number(f.get("id")); const t = q.getTask(id)!; const ret = s(f, "ret") || `/tasks/${id}`;
  if (t.agent_id !== "instinct") back(ret, "هذه ليست مهمة Instinct");
  const pending = t.deps.map((d) => q.getTask(d)!).filter((d) => d.status !== "done");
  if (pending.length) back(ret, "اعتماديات المهمة لم تكتمل بعد");
  const deps = t.deps.map((d) => q.getTask(d)!);
  const body = deps.map((d) => `• ${d.title}: ${d.output.slice(0, 300)}`).join("\n");
  q.saveOutput(id, `دمج Instinct لمخرجات ${deps.length} مهام:\n${body}`);
  revalidatePath("/"); back(ret, undefined, "نفّذ Instinct الدمج داخليًا");
}

export async function generateDeliveryAction(f: FormData) {
  const id = Number(f.get("id")); generateDelivery(id); back(`/projects/${id}?tab=delivery`, undefined, "أُنشئ ملف التسليم");
}
export async function approveAction(f: FormData) {
  const id = Number(f.get("id")); const r = approveFinal(id); revalidatePath("/");
  back(`/projects/${id}?tab=delivery`, r.error, r.ok ? "تم اعتماد التسليم النهائي" : undefined);
}
export async function decisionAction(f: FormData) {
  const id = Number(f.get("id")); const text = s(f, "text");
  if (text) db().prepare("INSERT INTO decisions (project_id,text,ts) VALUES (?,?,?)").run(id, text, now());
  back(`/projects/${id}?tab=delivery`, undefined, "سُجّل القرار");
}

const lines = (f: FormData, k: string) => s(f, k).split(/\r?\n|،/).map((x) => x.trim()).filter(Boolean);
function agentInput(f: FormData): q.AgentInput {
  const skills: Record<string, number> = {};
  for (const k of Object.keys(SKILL_LABEL)) { const v = Number(f.get("skill_" + k)); if (v > 0) skills[k] = Math.min(10, Math.max(0, v)); }
  return { name: s(f, "name"), role: s(f, "role"), url: s(f, "url"), strengths: lines(f, "strengths"), weaknesses: lines(f, "weaknesses"), suitable: lines(f, "suitable"),
    skills, quality: Math.min(10, Math.max(1, Number(f.get("quality")) || 7)), speed: Math.min(3, Math.max(0.3, Number(f.get("speed")) || 1)) };
}
export async function saveAgentAction(f: FormData) {
  const id = s(f, "id"); const i = agentInput(f);
  const r = id ? q.updateAgent(id, i) : q.createAgent(i); revalidatePath("/");
  back("/agents" + (r.ok ? "" : id ? "" : "") , r.error, r.ok ? (id ? "حُفظت تعديلات الوكيل" : "أُضيف الوكيل") : undefined);
}
export async function toggleAgentAction(f: FormData) {
  const r = q.setAgentEnabled(s(f, "id"), s(f, "enabled") === "1"); revalidatePath("/"); back("/agents", r.error, r.ok ? "تم تحديث حالة الوكيل" : undefined);
}
export async function deleteAgentAction(f: FormData) {
  const r = q.deleteAgent(s(f, "id")); revalidatePath("/"); back("/agents", r.error, r.ok ? "حُذف الوكيل" : undefined);
}

export async function failoverAction(f: FormData) {
  const id = Number(f.get("id")); const r = q.failoverTask(id, { limitMessage: s(f, "limitMessage"), partial: s(f, "partial") }); revalidatePath("/");
  back(`/tasks/${id}`, r.error, r.ok ? `تم التحويل إلى ${r.to}. انسخ الـPrompt الجديد من الصفحة.` : undefined);
}
export async function stepDoneAction(f: FormData) {
  const id = Number(f.get("id")); const r = q.completeStep(id, Number(f.get("step")), s(f, "output"), s(f, "usage")); revalidatePath("/");
  const msg = r.error ? undefined : r.finished ? "اكتملت كل الخطوات وحُفظ الناتج الكامل، المهمة الآن تحت المراجعة" : r.switchedTo ? `الاستهلاك وصل ${r.usage}%. باقي الخطوات اتحولت تلقائيًا إلى ${r.switchedTo}.` : `حُفظت الخطوة${r.usage != null ? ` (الاستهلاك ${r.usage}%)` : ""}`;
  back(`/tasks/${id}`, r.error ?? r.warn, msg);
}
export async function thresholdAction(f: FormData) {
  const id = Number(f.get("id")); q.setFailoverThreshold(id, Number(f.get("threshold"))); revalidatePath("/"); back(`/projects/${id}`, undefined, "حُفظ حد التحويل");
}
export async function projectFailoverAction(f: FormData) {
  const id = Number(f.get("id")); q.setProjectFailover(id, s(f, "on") === "1"); revalidatePath("/");
  back(`/projects/${id}`, undefined, s(f, "on") === "1" ? "فُعّل التحويل التلقائي" : "أُوقف التحويل التلقائي");
}
export async function agentLimitAction(f: FormData) {
  q.setAgentLimit(s(f, "id"), s(f, "hit") === "1"); revalidatePath("/"); back("/agents", undefined, "تم تحديث حالة الليميت");
}
