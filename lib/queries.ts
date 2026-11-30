import { db, now } from "./db";
import type { AgentRow } from "./agents";
import { planWorkflow } from "./planner";
import { DEFAULT_PROGRESS, HOUR, STATUS_LABEL, type Status } from "./constants";

export type Project = { id: number; name: string; brief: string; type: string; priority: string; due_date: string | null; deliverable: string; status: string; created_at: string; final_approved: number; delivery_md: string | null; auto_failover: number; failover_threshold: number };
export type Task = {
  id: number; project_id: number; seq: number; title: string; description: string; skill: string; agent_id: string; support_agent_id: string | null; reason: string;
  est_hours: number; offset_hours: number; acceptance: string; prompt: string; inputs: string; status: Status; progress: number; output: string; review_notes: string;
  block_reason: string; handoffs: number; created_at: string; started_at: string | null; finished_at: string | null; deps: number[];
};

export function log(message: string, o: { projectId?: number; taskId?: number; agentId?: string } = {}) {
  db().prepare("INSERT INTO activity (project_id,task_id,agent_id,message,ts) VALUES (?,?,?,?,?)").run(o.projectId ?? null, o.taskId ?? null, o.agentId ?? null, message, now());
}

// ---------- الإشعارات (محلية بالكامل، تُخزَّن في قاعدة البيانات وتُعرض داخل البرنامج فقط) ----------
export type Notif = { id: number; kind: string; message: string; link: string | null; project_id: number | null; task_id: number | null; read: number; ts: string };
export function notify(kind: "task_done" | "task_review" | "blocked" | "waiting_user" | "project_done" | "failover", message: string, o: { projectId?: number; taskId?: number } = {}) {
  const link = o.taskId ? `/tasks/${o.taskId}` : o.projectId ? `/projects/${o.projectId}` : null;
  db().prepare("INSERT INTO notifications (kind,message,link,project_id,task_id,ts) VALUES (?,?,?,?,?,?)").run(kind, message, link, o.projectId ?? null, o.taskId ?? null, now());
}
export function listNotifications(limit = 30): Notif[] { return db().prepare("SELECT * FROM notifications ORDER BY id DESC LIMIT ?").all(limit); }
export function markNotificationsRead() { db().prepare("UPDATE notifications SET read=1 WHERE read=0").run(); }
export function clearNotifications() { db().prepare("DELETE FROM notifications").run(); }

export function listAgents(onlyEnabled = false): AgentRow[] {
  return db().prepare(`SELECT * FROM agents ${onlyEnabled ? "WHERE enabled=1" : ""} ORDER BY is_default DESC, rowid`).all().map((r: any) => ({ ...r, strengths: JSON.parse(r.strengths), weaknesses: JSON.parse(r.weaknesses), suitable: JSON.parse(r.suitable), skills: JSON.parse(r.skills) }));
}
export const agentName = (agents: AgentRow[], id: string | null) => agents.find((a) => a.id === id)?.name ?? "—";

export function listProjects(includeArchived = true): Project[] {
  return db().prepare(`SELECT * FROM projects ${includeArchived ? "" : "WHERE status != 'archived'"} ORDER BY id DESC`).all();
}
export function getProject(id: number): Project | undefined { return db().prepare("SELECT * FROM projects WHERE id=?").get(id); }

function attachDeps(rows: any[]): Task[] {
  const deps = db().prepare("SELECT task_id, dep_id FROM task_deps").all();
  return rows.map((r) => ({ ...r, deps: deps.filter((d: any) => d.task_id === r.id).map((d: any) => d.dep_id) }));
}
export function listTasks(projectId?: number): Task[] {
  const rows = projectId ? db().prepare("SELECT * FROM tasks WHERE project_id=? ORDER BY seq").all(projectId) : db().prepare("SELECT * FROM tasks ORDER BY project_id, seq").all();
  return attachDeps(rows);
}
export function getTask(id: number): Task | undefined { return attachDeps(db().prepare("SELECT * FROM tasks WHERE id=?").all(id))[0]; }

export function listActivity(opts: { projectId?: number; taskId?: number; limit?: number } = {}) {
  const w: string[] = []; const p: unknown[] = [];
  if (opts.projectId) { w.push("project_id=?"); p.push(opts.projectId); }
  if (opts.taskId) { w.push("task_id=?"); p.push(opts.taskId); }
  return db().prepare(`SELECT * FROM activity ${w.length ? "WHERE " + w.join(" AND ") : ""} ORDER BY id DESC LIMIT ${opts.limit ?? 30}`).all(...p) as { id: number; project_id: number | null; task_id: number | null; agent_id: string | null; message: string; ts: string }[];
}

export function createProject(input: { name: string; brief: string; type: string; priority: string; dueDate: string | null; deliverable: string; createdAt?: string; autoFailover?: boolean }) {
  const d = db();
  const created = input.createdAt ?? now();
  const r = d.prepare("INSERT INTO projects (name,brief,type,priority,due_date,deliverable,created_at,auto_failover) VALUES (?,?,?,?,?,?,?,?)").run(input.name, input.brief, input.type, input.priority, input.dueDate, input.deliverable, created, input.autoFailover ? 1 : 0);
  const pid = Number(r.lastInsertRowid);
  const plan = planWorkflow({ project: input.name, brief: input.brief, type: input.type, deliverable: input.deliverable, priority: input.priority }, listAgents(true));
  const idByKey: Record<string, number> = {};
  plan.forEach((t, i) => {
    const tr = d.prepare("INSERT INTO tasks (project_id,seq,title,description,skill,agent_id,support_agent_id,reason,est_hours,offset_hours,acceptance,prompt,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(pid, i + 1, t.title, t.description, t.skill, t.agentId, t.supportAgentId, t.reason, t.estHours, t.offsetHours, t.acceptance.join("\n"), t.prompt, created);
    idByKey[t.key] = Number(tr.lastInsertRowid);
  });
  plan.forEach((t) => t.deps.forEach((k) => { if (idByKey[k]) d.prepare("INSERT OR IGNORE INTO task_deps (task_id,dep_id) VALUES (?,?)").run(idByKey[t.key], idByKey[k]); }));
  // المهام التي لها اعتماديات غير مكتملة تبدأ بحالة "في الانتظار"
  plan.forEach((t) => { if (t.deps.length) d.prepare("UPDATE tasks SET status='waiting' WHERE id=?").run(idByKey[t.key]); });
  if (input.autoFailover) for (const id of Object.values(idByKey)) ensureSubtasks(id);
  log(`أنشأ Instinct المشروع «${input.name}» وولّد ${plan.length} مهمة بتوزيع تلقائي.`, { projectId: pid, agentId: "instinct" });
  return pid;
}

/** يحدّث المهام المنتظرة: إذا اكتملت كل اعتمادياتها تصبح "لم تبدأ" (جاهزة)، وإذا عاد اعتماد لغير مكتمل تعود "في الانتظار". */
export function refreshWaiting(projectId: number) {
  const d = db(); const tasks = listTasks(projectId); const byId = new Map(tasks.map((t) => [t.id, t]));
  for (const t of tasks) {
    if (t.status !== "todo" && t.status !== "waiting") continue;
    const ready = t.deps.every((id) => byId.get(id)?.status === "done");
    const next = ready ? "todo" : "waiting";
    if (next !== t.status) d.prepare("UPDATE tasks SET status=? WHERE id=?").run(next, t.id);
  }
}

export function setTaskStatus(taskId: number, status: Status, opts: { reason?: string; progress?: number } = {}): { ok: boolean; error?: string } {
  const d = db(); const t = getTask(taskId); if (!t) return { ok: false, error: "المهمة غير موجودة" };
  if (status === "done" && !t.output.trim()) return { ok: false, error: "لا يمكن اعتماد المهمة قبل وجود مخرجات فعلية من الوكيل." };
  if (status === "in_progress") {
    const pending = t.deps.filter((id) => getTask(id)?.status !== "done");
    if (pending.length) return { ok: false, error: "هذه المهمة تعتمد على مهام لم تكتمل بعد." };
  }
  const prog = opts.progress ?? DEFAULT_PROGRESS[status] ?? t.progress;
  const ts = now();
  d.prepare("UPDATE tasks SET status=?, progress=?, block_reason=?, started_at=COALESCE(started_at, CASE WHEN ?='in_progress' THEN ? ELSE NULL END), finished_at=CASE WHEN ?='done' THEN ? ELSE NULL END WHERE id=?")
    .run(status, prog, status === "blocked" ? opts.reason ?? "" : "", status, ts, status, ts, taskId);
  log(`تغيرت حالة «${t.title}» إلى «${STATUS_LABEL[status]}»${opts.reason ? ` (${opts.reason})` : ""}.`, { projectId: t.project_id, taskId, agentId: t.agent_id });
  refreshWaiting(t.project_id);
  if (status !== t.status) {
    if (status === "done") {
      notify("task_done", `اكتملت المهمة «${t.title}» (${agentName(listAgents(), t.agent_id)}).`, { projectId: t.project_id, taskId });
      const rest = listTasks(t.project_id);
      if (rest.every((x) => x.status === "done")) notify("project_done", `كل مهام المشروع «${getProject(t.project_id)!.name}» اكتملت، جاهز للتسليم النهائي.`, { projectId: t.project_id });
    } else if (status === "review") notify("task_review", `«${t.title}» جاهزة للمراجعة.`, { projectId: t.project_id, taskId });
    else if (status === "blocked") notify("blocked", `المهمة «${t.title}» متوقفة${opts.reason ? `: ${opts.reason}` : ""}.`, { projectId: t.project_id, taskId });
    else if (status === "waiting" && !t.deps.length) notify("waiting_user", `«${t.title}» بانتظار تدخلك.`, { projectId: t.project_id, taskId });
  }
  return { ok: true };
}

export function saveOutput(taskId: number, output: string) {
  const t = getTask(taskId); if (!t || !output.trim()) return;
  db().prepare("UPDATE tasks SET output=?, progress=MAX(progress,85) WHERE id=?").run(output.trim(), taskId);
  log(`سُجّلت مخرجات فعلية من ${agentName(listAgents(), t.agent_id)} للمهمة «${t.title}».`, { projectId: t.project_id, taskId, agentId: t.agent_id });
  if (["todo", "waiting", "in_progress", "blocked"].includes(t.status)) setTaskStatus(taskId, "review");
}

export function reassign(taskId: number, agentId: string) {
  const t = getTask(taskId); if (!t) return;
  const agents = listAgents(); const a = agents.find((x) => x.id === agentId); if (!a || !a.enabled) return;
  const proj = getProject(t.project_id)!;
  const prompt = t.prompt.replace(/^أنت [^.]*\./, `أنت ${a.name}.`);
  const sk = a.skills[t.skill] ?? 0;
  const reason = `أعاد المستخدم التعيين إلى ${a.name} يدويًا. درجته في «${t.skill}» هي ${sk}/10${sk < 6 ? " (أقل من المعتاد لهذه المهمة، يُنصح بمراجعة Claude)" : ""}.`;
  db().prepare("UPDATE tasks SET agent_id=?, reason=?, prompt=? WHERE id=?").run(agentId, reason, prompt, taskId);
  log(`أُعيد تعيين «${t.title}» من ${agentName(agents, t.agent_id)} إلى ${a.name}.`, { projectId: proj.id, taskId, agentId });
}

/** أفضل وكيل بديل لمهمة: مفعّل، ليس الوكيل الحالي، ليس ممن انتهى ليميته، وليس Instinct (إلا لمهام التنسيق). الأفضل بحسب المهارة ثم الجودة، مع تفضيل الجلسة الجاهزة. */
export function pickFailoverAgent(taskId: number): AgentRow | null {
  const t = getTask(taskId); if (!t) return null;
  const th = getProject(t.project_id)?.failover_threshold ?? 90;
  const cands = listAgents(true).filter((a) => a.id !== t.agent_id && !a.limit_hit && (a.usage_pct ?? 0) < th && (a.id !== "instinct" || t.skill === "coordination") && (a.skills[t.skill] ?? 0) > 0);
  if (!cands.length) return null;
  const score = (a: AgentRow) => (a.skills[t.skill] ?? 0) * 10 + a.quality + (a.session_status === "ready" ? 3 : 0);
  return cands.sort((x, y) => score(y) - score(x))[0];
}

/** التحويل التلقائي: يسجّل أن ليميت الوكيل الحالي خلص، ويحوّل المهمة لأفضل وكيل آخر مع Prompt يحمل ما أُنجز حتى الآن. */
export function failoverTask(taskId: number, opts: { limitMessage?: string; partial?: string } = {}): { ok: boolean; error?: string; to?: string } {
  const t = getTask(taskId); if (!t) return { ok: false, error: "المهمة غير موجودة" };
  const p = getProject(t.project_id)!;
  if (!p.auto_failover) return { ok: false, error: "التحويل التلقائي غير مفعّل في هذا المشروع." };
  if (t.status === "done") return { ok: false, error: "المهمة مكتملة بالفعل." };
  if (t.agent_id === "instinct") return { ok: false, error: "Instinct داخلي وليس له ليميت." };
  const agents = listAgents(); const from = agents.find((a) => a.id === t.agent_id)!;
  const partial = (opts.partial ?? "").trim() || t.output.trim();
  const d = db();
  d.prepare("UPDATE agents SET limit_hit=1 WHERE id=?").run(from.id);
  const to = pickFailoverAgent(taskId);
  if (!to) { log(`ليميت ${from.name} خلص ولا يوجد وكيل بديل متاح للمهمة «${t.title}».`, { projectId: p.id, taskId, agentId: from.id }); return { ok: false, error: `ليميت ${from.name} سُجّل، لكن لا يوجد وكيل بديل متاح لهذه المهمة. فعّل وكيلًا آخر أو انتظر تجدد الليميت.` }; }
  const base = t.prompt.split("\n\n[تحويل من ")[0].replace(/^أنت [^.]*\./, `أنت ${to.name}.`);
  const note = [`[تحويل من ${from.name}]`, `${from.name} وصل لحد الاستخدام في منتصف هذه المهمة، وأنت تكمل مكانه.`,
    partial ? `ما أُنجز حتى الآن (كمّل منه ولا تعيد العمل من الصفر):\n${partial}` : "لم تُحفظ مخرجات جزئية، ابدأ المهمة من أولها.",
    `أكمل المتبقي فقط ثم اكتب الناتج النهائي الكامل للمهمة.`].join("\n");
  const reason = `حُوّلت تلقائيًا من ${from.name} (ليميته خلص) إلى ${to.name}: الأعلى درجة في «${t.skill}» (${to.skills[t.skill] ?? 0}/10) بين الوكلاء المتاحين.`;
  d.prepare("UPDATE tasks SET agent_id=?, reason=?, prompt=?, output=?, handoffs=handoffs+1, status=CASE WHEN status IN ('in_progress','blocked','review') THEN 'todo' ELSE status END WHERE id=?")
    .run(to.id, reason, base + "\n\n" + note, partial, taskId);
  log(`ليميت ${from.name} خلص${opts.limitMessage ? ` («${opts.limitMessage.slice(0, 80)}»)` : ""}. حُوّلت «${t.title}» إلى ${to.name}${partial ? " مع المخرجات الجزئية" : ""}.`, { projectId: p.id, taskId, agentId: to.id });
  refreshWaiting(p.id);
  notify("failover", `ليميت ${from.name} خلص، «${t.title}» اتحولت إلى ${to.name}.`, { projectId: p.id, taskId });
  return { ok: true, to: to.name };
}
export function setAgentLimit(id: string, hit: boolean) {
  db().prepare("UPDATE agents SET limit_hit=?, usage_pct=CASE WHEN ?=0 THEN NULL ELSE usage_pct END WHERE id=?").run(hit ? 1 : 0, hit ? 1 : 0, id);
  log(hit ? `سُجّل أن ليميت ${id} خلص.` : `ليميت ${id} تجدد، عاد متاحًا للتحويل.`, { agentId: id });
}
export function setProjectFailover(id: number, on: boolean) {
  db().prepare("UPDATE projects SET auto_failover=? WHERE id=?").run(on ? 1 : 0, id);
  log(`التحويل التلقائي عند انتهاء الليميت: ${on ? "مفعّل" : "متوقف"}.`, { projectId: id, agentId: "instinct" });
  if (on) for (const t of listTasks(id)) ensureSubtasks(t.id);
}
export function setFailoverThreshold(id: number, pct: number) {
  const v = Math.round(Math.min(100, Math.max(50, pct || 90)));
  db().prepare("UPDATE projects SET failover_threshold=? WHERE id=?").run(v, id);
  log(`حد التحويل التلقائي أصبح ${v}% من الليميت.`, { projectId: id, agentId: "instinct" });
}

// ---------- تقسيم المهمة لخطوات صغيرة ومتابعة الليميت بعد كل خطوة ----------
export type Subtask = { id: number; task_id: number; seq: number; title: string; output: string; agent_id: string | null; usage_after: number | null; done_at: string | null };
export function listSubtasks(taskId: number): Subtask[] { return db().prepare("SELECT * FROM subtasks WHERE task_id=? ORDER BY seq").all(taskId); }
/** يقسّم المهمة لخطوات صغيرة: كل معيار قبول خطوة، ثم خطوة دمج وتسليم الناتج الكامل. */
export function ensureSubtasks(taskId: number) {
  const t = getTask(taskId); if (!t || t.agent_id === "instinct" || listSubtasks(taskId).length) return;
  const steps = t.acceptance.split("\n").map((x) => x.trim()).filter(Boolean).map((x) => `نفّذ وأنجز: ${x}`);
  steps.push("اجمع كل ما سبق في الناتج النهائي الكامل للمهمة");
  steps.forEach((title, i) => db().prepare("INSERT INTO subtasks (task_id,seq,title) VALUES (?,?,?)").run(taskId, i + 1, title));
}
/** يفهم نص الاستهلاك الملصوق أو الرقم: "73%", "27% left", "باقي 40%", "45/50". النتيجة نسبة المستهلك 0-100، أو null لو لم يُفهم. */
export function parseUsage(text: string): number | null {
  const t = String(text ?? "").trim().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))); if (!t) return null;
  const frac = t.match(/(\d+(?:\.\d+)?)\s*(?:\/|من|of|out of)\s*(\d+(?:\.\d+)?)/i);
  const pct = t.match(/(\d+(?:\.\d+)?)\s*%/); const bare = t.match(/^\d+(?:\.\d+)?$/);
  const remaining = /left|remain|متبقي|باقي|المتبقي/i.test(t);
  let v: number | null = null;
  if (pct) v = Number(pct[1]); else if (bare) v = Number(bare[0]);
  else if (frac && Number(frac[2]) > 0) { v = (Number(frac[1]) / Number(frac[2])) * 100; if (remaining) v = 100 - v; return Math.min(100, Math.max(0, Math.round(v * 10) / 10)); }
  if (v === null) return null;
  if (remaining) v = 100 - v;
  return Math.min(100, Math.max(0, v));
}
export function stepPrompt(t: Task, st: Subtask): string {
  const done = listSubtasks(t.id).filter((x) => x.done_at && x.output);
  const base = t.prompt.split("\n\n[خطوات المهمة]")[0].split("\n\n[تحويل من ")[0];
  return [base, "", "[خطوات المهمة]", `الخطوة ${st.seq}: ${st.title}`,
    done.length ? `ما أُنجز في الخطوات السابقة (كمّل عليه ولا تكرره):\n${done.map((x) => `# خطوة ${x.seq}\n${x.output}`).join("\n\n")}` : "هذه أول خطوة.",
    "نفّذ هذه الخطوة فقط واكتب ناتجها."].join("\n");
}
/** يسجّل ناتج خطوة، يقرأ الاستهلاك، ولو وصل للحد يحوّل باقي الخطوات لأفضل وكيل آخر. */
export function completeStep(taskId: number, stepId: number, output: string, usageInput: string): { ok: boolean; error?: string; switchedTo?: string; finished?: boolean; usage?: number | null; warn?: string } {
  const t = getTask(taskId); if (!t) return { ok: false, error: "المهمة غير موجودة" };
  const p = getProject(t.project_id)!; const d = db();
  const st = listSubtasks(taskId).find((x) => x.id === stepId); if (!st) return { ok: false, error: "الخطوة غير موجودة" };
  if (st.done_at) return { ok: false, error: "الخطوة منتهية بالفعل" };
  if (!output.trim()) return { ok: false, error: "الصق ناتج الخطوة الفعلي أولًا" };
  const usage = parseUsage(usageInput);
  d.prepare("UPDATE subtasks SET output=?, agent_id=?, usage_after=?, done_at=? WHERE id=?").run(output.trim(), t.agent_id, usage, now(), stepId);
  if (t.status === "todo") setTaskStatus(taskId, "in_progress");
  d.prepare("UPDATE tasks SET progress=MAX(progress, ?) WHERE id=?").run(Math.min(80, Math.round((listSubtasks(taskId).filter((x) => x.done_at).length / listSubtasks(taskId).length) * 80)), taskId);
  const agents = listAgents(); const from = agents.find((a) => a.id === t.agent_id)!;
  if (usage !== null) d.prepare("UPDATE agents SET usage_pct=? WHERE id=?").run(usage, from.id);
  log(`اكتملت الخطوة ${st.seq} من «${t.title}» على ${from.name}${usage !== null ? ` (الاستهلاك ${usage}%)` : " (لم يُسجَّل الاستهلاك)"}.`, { projectId: p.id, taskId, agentId: from.id });
  const all = listSubtasks(taskId); const remaining = all.filter((x) => !x.done_at);
  if (!remaining.length) {
    saveOutput(taskId, all.map((x) => `# ${x.title}\n${x.output}`).join("\n\n"));
    return { ok: true, finished: true, usage };
  }
  const res: { ok: boolean; switchedTo?: string; usage: number | null; warn?: string } = { ok: true, usage };
  if (usage === null) { res.warn = "لم أفهم رقم الاستهلاك، فلم يتم فحص الحد. اكتب مثلًا 80 أو 80% أو 20% left."; return res; }
  if (usage >= p.failover_threshold) {
    d.prepare("UPDATE agents SET limit_hit=1 WHERE id=?").run(from.id);
    const to = pickFailoverAgent(taskId);
    if (!to) { res.warn = `استهلاك ${from.name} وصل ${usage}% ولا يوجد وكيل بديل متاح، المهمة باقية عليه.`; return res; }
    const base = t.prompt.split("\n\n[تحويل من ")[0].replace(/^أنت [^.]*\./, `أنت ${to.name}.`);
    const reason = `حُوّلت تلقائيًا من ${from.name} بعد الخطوة ${st.seq} لأن استهلاكه وصل ${usage}% (الحد ${p.failover_threshold}%). ${to.name} هو الأعلى في «${t.skill}» (${to.skills[t.skill] ?? 0}/10) بين المتاحين.`;
    d.prepare("UPDATE tasks SET agent_id=?, reason=?, prompt=?, handoffs=handoffs+1 WHERE id=?").run(to.id, reason, base, taskId);
    log(`استهلاك ${from.name} وصل ${usage}%. باقي ${remaining.length} خطوات من «${t.title}» انتقلت إلى ${to.name} مع كل المخرجات السابقة.`, { projectId: p.id, taskId, agentId: to.id });
    res.switchedTo = to.name;
    notify("failover", `استهلاك ${from.name} وصل ${usage}%، باقي «${t.title}» اتحول إلى ${to.name}.`, { projectId: p.id, taskId });
  }
  return res;
}


export function setProjectStatus(id: number, status: string) {
  db().prepare("UPDATE projects SET status=? WHERE id=?").run(status, id);
  log(`تغيّرت حالة المشروع إلى ${({ active: "نشط", paused: "موقوف", archived: "مؤرشف", delivered: "تم التسليم" } as Record<string, string>)[status] ?? status}.`, { projectId: id, agentId: "instinct" });
}

// ---------- مؤشرات ----------
export function taskTiming(t: Task, p: Project, at = Date.now()) {
  const created = new Date(t.created_at).getTime();
  const plannedStart = created + t.offset_hours * HOUR;
  const plannedEnd = plannedStart + t.est_hours * HOUR;
  const started = t.started_at ? new Date(t.started_at).getTime() : null;
  const finished = t.finished_at ? new Date(t.finished_at).getTime() : null;
  const elapsedH = started ? ((finished ?? at) - started) / HOUR : 0;
  const remainingH = t.status === "done" ? 0 : Math.max(0, t.est_hours * (1 - t.progress / 100));
  const late = t.status !== "done" && at > plannedEnd;
  const lateH = late ? (at - plannedEnd) / HOUR : 0;
  void p;
  return { plannedStart, plannedEnd, started, finished, elapsedH, remainingH, late, lateH };
}

export function projectStats(p: Project, tasks: Task[]) {
  const total = tasks.length || 1;
  const progress = Math.round(tasks.reduce((s, t) => s + t.progress, 0) / total);
  const done = tasks.filter((t) => t.status === "done").length;
  const late = tasks.filter((t) => taskTiming(t, p).late).length;
  const blocked = tasks.filter((t) => t.status === "blocked");
  const remainingH = Math.round(tasks.reduce((s, t) => s + taskTiming(t, p).remainingH, 0) * 10) / 10;
  return { progress, done, late, blocked, remainingH, total: tasks.length };
}

export function agentState(a: AgentRow, tasks: Task[]) {
  const current = tasks.filter((t) => t.agent_id === a.id && t.status === "in_progress");
  const queued = tasks.filter((t) => t.agent_id === a.id && ["todo", "waiting", "review"].includes(t.status));
  const state: "busy" | "available" | "awaiting_user" = a.session_status !== "ready" ? "awaiting_user" : current.length ? "busy" : "available";
  return { current, queued, state };
}

// ---------- إدارة الوكلاء ----------
export type AgentInput = { name: string; role: string; url: string; strengths: string[]; weaknesses: string[]; suitable: string[]; skills: Record<string, number>; quality: number; speed: number };
const isClaudePath = (n: string) => /claude|anthropic|كلود|أنثروبيك/i.test(n);

export function validateAgent(i: AgentInput, selfId?: string): string | null {
  if (!i.name.trim()) return "اسم الوكيل مطلوب";
  if (i.url && !/^https:\/\//i.test(i.url)) return "رابط الموقع يجب أن يبدأ بـ https://";
  if (isClaudePath(i.name) && listAgents().some((a) => a.id !== selfId && isClaudePath(a.name))) return "Claude وAnthropic مسار واحد في النظام، عدّل الوكيل الحالي بدل إضافة نسخة مكررة.";
  if (listAgents().some((a) => a.id !== selfId && a.name.trim().toLowerCase() === i.name.trim().toLowerCase())) return "يوجد وكيل بنفس الاسم";
  return null;
}
export function createAgent(i: AgentInput): { ok: boolean; error?: string; id?: string } {
  const err = validateAgent(i); if (err) return { ok: false, error: err };
  let id = i.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent"; const ids = new Set(listAgents().map((a) => a.id));
  if (ids.has(id)) id += "-" + Math.random().toString(36).slice(2, 6);
  db().prepare("INSERT INTO agents (id,name,role,strengths,weaknesses,suitable,url,session_status,quality,speed,skills,enabled,is_default) VALUES (?,?,?,?,?,?,?,'awaiting_user',?,?,?,1,0)")
    .run(id, i.name.trim(), i.role, JSON.stringify(i.strengths), JSON.stringify(i.weaknesses), JSON.stringify(i.suitable), i.url, i.quality, i.speed, JSON.stringify(i.skills));
  log(`أُضيف الوكيل ${i.name}.`, { agentId: id }); return { ok: true, id };
}
export function updateAgent(id: string, i: AgentInput): { ok: boolean; error?: string } {
  const err = validateAgent(i, id); if (err) return { ok: false, error: err };
  db().prepare("UPDATE agents SET name=?,role=?,strengths=?,weaknesses=?,suitable=?,url=?,quality=?,speed=?,skills=? WHERE id=?")
    .run(i.name.trim(), i.role, JSON.stringify(i.strengths), JSON.stringify(i.weaknesses), JSON.stringify(i.suitable), i.url, i.quality, i.speed, JSON.stringify(i.skills), id);
  log(`عُدّل الوكيل ${i.name}. التوزيع الجديد يسري على المشاريع القادمة، والمهام الحالية تبقى كما هي حتى تغيّر الوكيل يدويًا.`, { agentId: id }); return { ok: true };
}
export function setAgentEnabled(id: string, enabled: boolean): { ok: boolean; error?: string } {
  if (id === "instinct") return { ok: false, error: "Instinct هو مدير المشروع ولا يمكن تعطيله." };
  const open = listTasks().filter((t) => t.agent_id === id && t.status !== "done" && db().prepare("SELECT status FROM projects WHERE id=?").get(t.project_id)?.status === "active");
  if (!enabled && open.length) return { ok: false, error: `لديه ${open.length} مهام مفتوحة في مشاريع نشطة. أعد تعيينها أولًا.` };
  db().prepare("UPDATE agents SET enabled=? WHERE id=?").run(enabled ? 1 : 0, id);
  log(`${enabled ? "فُعّل" : "عُطّل"} الوكيل ${id}.`, { agentId: id }); return { ok: true };
}
export function deleteAgent(id: string): { ok: boolean; error?: string } {
  if (id === "instinct") {
    // Instinct مرتبط بمهام قديمة: نخفيه ونعطّله بدل الحذف الفعلي للحفاظ على السجل.
    db().prepare("UPDATE agents SET enabled=0, hidden=1 WHERE id=?").run(id); log("أُزيل الوكيل Instinct من قائمة الوكلاء (مخفي ومعطّل، السجل محفوظ)."); return { ok: true };
  }
  const used = db().prepare("SELECT COUNT(*) c FROM tasks WHERE agent_id=?").get(id).c as number;
  if (used) return { ok: false, error: `الوكيل معيّن على ${used} مهام (حتى المكتملة). عطّله بدل حذفه للحفاظ على السجل.` };
  db().prepare("DELETE FROM agents WHERE id=?").run(id); log(`حُذف الوكيل ${id}.`); return { ok: true };
}
