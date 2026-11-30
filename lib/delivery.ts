import { db, now } from "./db";
import { getProject, listTasks, listAgents, agentName, log, type Task } from "./queries";
import { STATUS_LABEL } from "./constants";

export type Issue = { level: "error" | "warn"; text: string };

export function deliveryChecks(projectId: number): { issues: Issue[]; claudeReviewed: boolean; geminiVerified: boolean; ready: boolean } {
  const tasks = listTasks(projectId); const issues: Issue[] = [];
  for (const t of tasks) {
    if (t.status !== "done" && t.agent_id !== "instinct") issues.push({ level: "error", text: `المهمة «${t.title}» غير مكتملة (${STATUS_LABEL[t.status]}).` });
    if (t.status === "done" && !t.output.trim()) issues.push({ level: "error", text: `المهمة «${t.title}» معتمدة بدون مخرجات.` });
    if (t.status === "blocked") issues.push({ level: "error", text: `المهمة «${t.title}» متوقفة: ${t.block_reason || "بدون سبب مسجل"}.` });
    if (t.review_notes.match(/تناقض|خطأ|مشكلة/)) issues.push({ level: "warn", text: `ملاحظات مراجعة على «${t.title}» تذكر مشكلة محتملة، راجعها.` });
  }
  const claude = tasks.filter((t) => t.agent_id === "claude" && ["review", "security"].includes(t.skill));
  const gemini = tasks.filter((t) => t.agent_id === "gemini" && t.skill === "verification");
  const claudeReviewed = claude.length === 0 ? false : claude.every((t) => t.status === "done");
  const geminiVerified = gemini.length === 0 ? true : gemini.every((t) => t.status === "done");
  if (!claudeReviewed) issues.push({ level: "error", text: "لم تكتمل مراجعة Claude للجودة والمنطق." });
  if (!geminiVerified) issues.push({ level: "error", text: "لم يكتمل تحقق Gemini من الحقائق." });
  return { issues, claudeReviewed, geminiVerified, ready: !issues.some((i) => i.level === "error") };
}

export function buildDeliveryMarkdown(projectId: number): string {
  const p = getProject(projectId)!; const tasks = listTasks(projectId); const agents = listAgents();
  const done = tasks.filter((t) => t.status === "done"); const open = tasks.filter((t) => t.status !== "done");
  const decisions = db().prepare("SELECT * FROM decisions WHERE project_id=? ORDER BY id").all(projectId) as { text: string; ts: string }[];
  const checks = deliveryChecks(projectId);
  const final = [...done].reverse().find((t) => t.skill === "coordination" && t.output.trim()) ?? done[done.length - 1];
  const L: string[] = [];
  L.push(`# ملف التسليم: ${p.name}`, ``, `تاريخ الإنشاء: ${new Date().toLocaleString("ar-EG")}`, ``);
  L.push(`## الملخص التنفيذي`, `- النوع: ${p.type} | الأولوية: ${p.priority} | موعد التسليم: ${p.due_date ?? "غير محدد"}`, `- المخرج المطلوب: ${p.deliverable || "غير محدد"}`, `- المهام المنجزة: ${done.length} من ${tasks.length}`, `- مراجعة Claude: ${checks.claudeReviewed ? "تمت" : "لم تتم"} | تحقق Gemini: ${checks.geminiVerified ? "تم" : "لم يتم"}`, ``);
  L.push(`## النتيجة النهائية`, final?.output.trim() || "_لا توجد نتيجة نهائية مسجلة بعد._", ``);
  L.push(`## الملفات والمخرجات`);
  for (const t of done) L.push(`### ${t.seq}. ${t.title} (${agentName(agents, t.agent_id)})`, t.output.trim(), t.review_notes ? `\n> ملاحظات المراجعة: ${t.review_notes}` : "", ``);
  L.push(`## المهام المنجزة`, ...(done.length ? done.map((t) => `- [x] ${t.title}`) : ["- لا يوجد"]), ``);
  L.push(`## المهام غير المكتملة وسببها`, ...(open.length ? open.map((t) => `- [ ] ${t.title}: ${STATUS_LABEL[t.status]}${t.block_reason ? ` (${t.block_reason})` : ""}`) : ["- لا يوجد"]), ``);
  L.push(`## التناقضات والعناصر الناقصة`, ...(checks.issues.length ? checks.issues.map((i) => `- ${i.text}`) : ["- لا يوجد"]), ``);
  L.push(`## سجل القرارات`, ...(decisions.length ? decisions.map((d) => `- ${d.ts.slice(0, 16).replace("T", " ")}: ${d.text}`) : ["- لا توجد قرارات مسجلة"]), ``);
  L.push(`## الخطوات القادمة`, ...(open.length ? open.map((t) => `- إكمال: ${t.title} (${agentName(agents, t.agent_id)})`) : ["- المشروع جاهز، راجع النسخة النهائية ثم اعتمدها."]), ``);
  return L.join("\n");
}

export function generateDelivery(projectId: number) {
  const md = buildDeliveryMarkdown(projectId);
  db().prepare("UPDATE projects SET delivery_md=? WHERE id=?").run(md, projectId);
  log("أنشأ Instinct ملف التسليم النهائي للمراجعة.", { projectId, agentId: "instinct" });
  return md;
}

export function approveFinal(projectId: number) {
  const c = deliveryChecks(projectId);
  if (!c.ready) return { ok: false, error: "توجد عناصر ناقصة، لا يمكن اعتماد التسليم." };
  generateDelivery(projectId);
  db().prepare("UPDATE projects SET final_approved=1, status='delivered' WHERE id=?").run(projectId);
  db().prepare("INSERT INTO decisions (project_id,text,ts) VALUES (?,?,?)").run(projectId, "اعتمد المستخدم النسخة النهائية.", now());
  log("اعتمد المستخدم التسليم النهائي.", { projectId });
  return { ok: true };
}
export type { Task };
