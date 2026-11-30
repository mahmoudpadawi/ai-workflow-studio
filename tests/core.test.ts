import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aws-"));
process.env.AWS_DB_PATH = path.join(tmp, "t.db");

const q = await import("../lib/queries");
const dbm = await import("../lib/db");
const del = await import("../lib/delivery");
const { planWorkflow } = await import("../lib/planner");

test("قاعدة البيانات تُنشأ والوكلاء الستة موجودون (Claude وAnthropic مسار واحد)", () => {
  const agents = q.listAgents();
  assert.deepEqual(agents.map((a) => a.id).sort(), ["canva", "claude", "codex", "gemini", "instinct", "muse"]);
  assert.equal(agents.filter((a) => /claude|anthropic/i.test(a.name)).length, 1);
});

test("المولّد يختار الوكيل المناسب ويشرح السبب", () => {
  const plan = planWorkflow({ project: "موقع", brief: "ابنِ موقعًا مع بحث عن السوق وتصميم شعار", type: "mixed", deliverable: "موقع", priority: "high" }, q.listAgents());
  const by = (k: string) => plan.find((t) => t.key === k)!;
  assert.equal(by("build").agentId, "codex");
  assert.equal(by("research").agentId, "gemini");
  assert.equal(by("verify").agentId, "gemini");
  assert.equal(by("visual").agentId, "canva");
  assert.equal(by("deliver").agentId, "instinct");
  assert.ok(plan.every((t) => t.reason.length > 10 && t.acceptance.length > 0 && t.estHours > 0));
  assert.ok(by("test").deps.includes("build"));
});

test("مسار كامل: مشروع ← مهام ← مخرجات ← مراجعة ← تسليم، ويستمر بعد إعادة فتح القاعدة", () => {
  const pid = q.createProject({ name: "اختبار", brief: "بحث وكتابة محتوى عن الطاقة الشمسية", type: "content", priority: "medium", dueDate: null, deliverable: "مقال" });
  let tasks = q.listTasks(pid);
  assert.ok(tasks.length >= 5);
  assert.equal(tasks[0].status, "todo");
  assert.equal(tasks.at(-1)!.status, "waiting");
  // لا يمكن اعتماد مهمة بدون مخرجات
  assert.equal(q.setTaskStatus(tasks[0].id, "done").ok, false);
  // لا يمكن بدء مهمة قبل اعتمادياتها
  assert.equal(q.setTaskStatus(tasks[1].id, "in_progress").ok, false);
  for (const t of tasks) {
    const cur = q.getTask(t.id)!;
    assert.equal(q.setTaskStatus(cur.id, "in_progress").ok, true, cur.title);
    q.saveOutput(cur.id, "مخرجات فعلية لـ " + cur.title);
    assert.equal(q.getTask(cur.id)!.status, "review");
    assert.equal(q.setTaskStatus(cur.id, "done").ok, true);
  }
  assert.ok(q.listTasks(pid).every((t) => t.status === "done" && t.progress === 100));
  const checks = del.deliveryChecks(pid);
  assert.equal(checks.ready, true, JSON.stringify(checks.issues));
  const md = del.generateDelivery(pid);
  for (const h of ["الملخص التنفيذي", "النتيجة النهائية", "سجل القرارات", "الخطوات القادمة"]) assert.ok(md.includes(h), h);
  assert.equal(del.approveFinal(pid).ok, true);
  // إعادة التشغيل
  dbm.closeDb();
  const again = q.getProject(pid)!;
  assert.equal(again.final_approved, 1);
  assert.equal(q.listTasks(pid).length, tasks.length);
});

test("التسليم يُرفض مع وجود مهام ناقصة", () => {
  const pid = q.createProject({ name: "ناقص", brief: "تصميم شعار", type: "design", priority: "low", dueDate: null, deliverable: "شعار" });
  assert.equal(del.approveFinal(pid).ok, false);
});

test("حالة المهمة المتوقفة تحفظ السبب", () => {
  const pid = q.createProject({ name: "عائق", brief: "برمجة تطبيق", type: "code", priority: "low", dueDate: null, deliverable: "تطبيق" });
  const t = q.listTasks(pid)[0];
  q.setTaskStatus(t.id, "blocked", { reason: "بانتظار تدخل المستخدم" });
  assert.equal(q.getTask(t.id)!.block_reason, "بانتظار تدخل المستخدم");
});

test("إدارة الوكلاء: إضافة وتعديل وتعطيل وحذف وقاعدة Claude مسار واحد", () => {
  const base = { role: "r", url: "https://example.com", strengths: ["a"], weaknesses: ["b"], suitable: ["c"], quality: 7, speed: 1 };
  assert.equal(q.createAgent({ ...base, name: "Anthropic", skills: { coding: 5 } }).ok, false); // مسار Claude موجود
  assert.equal(q.createAgent({ ...base, name: "X", url: "http://bad", skills: {} }).ok, false);
  const r = q.createAgent({ ...base, name: "Sora Video", skills: { visual: 10, creative: 9, design: 3 } });
  assert.ok(r.ok);
  const id = r.id!;
  assert.equal(q.updateAgent(id, { ...base, name: "Sora Video", url: "https://sora.com", quality: 9.5, skills: { visual: 10 } }).ok, true);
  assert.equal(q.listAgents().find((a) => a.id === id)!.url, "https://sora.com");
  // الوكيل المفعّل ذو المهارة الأعلى يُختار تلقائيًا
  const plan = planWorkflow({ project: "p", brief: "تصميم", type: "design", deliverable: "", priority: "low" }, q.listAgents(true));
  assert.equal(plan.find((t) => t.key === "visual")!.agentId, id);
  // التعطيل يخرجه من التوزيع
  assert.equal(q.setAgentEnabled(id, false).ok, true);
  const plan2 = planWorkflow({ project: "p", brief: "تصميم", type: "design", deliverable: "", priority: "low" }, q.listAgents(true));
  assert.equal(plan2.find((t) => t.key === "visual")!.agentId, "canva");
  assert.equal(q.setAgentEnabled("instinct", false).ok, false);
  assert.equal(q.deleteAgent("instinct").ok, false);
  assert.equal(q.deleteAgent(id).ok, true);
  assert.equal(q.listAgents().some((a) => a.id === id), false);
  // لا يمكن حذف وكيل معيّن على مهام
  assert.equal(q.deleteAgent("canva").ok, false);
});

test("التحويل التلقائي: اختياري لكل مشروع، يختار أفضل بديل، ويحمل المخرجات الجزئية", () => {
  const off = q.createProject({ name: "بدون", brief: "برمجة تطبيق", type: "code", priority: "low", dueDate: null, deliverable: "x" });
  const offTask = q.listTasks(off).find((t) => t.agent_id === "codex")!;
  assert.equal(q.failoverTask(offTask.id).ok, false); // غير مفعّل
  assert.equal(q.getTask(offTask.id)!.agent_id, "codex");

  const pid = q.createProject({ name: "مع", brief: "برمجة تطبيق", type: "code", priority: "low", dueDate: null, deliverable: "x", autoFailover: true });
  assert.equal(q.getProject(pid)!.auto_failover, 1);
  const build = q.listTasks(pid).find((t) => t.skill === "coding")!;
  assert.equal(build.agent_id, "codex");
  const r = q.failoverTask(build.id, { limitMessage: "usage limit reached", partial: "كود جزئي: function a(){}" });
  assert.equal(r.ok, true);
  const after = q.getTask(build.id)!;
  assert.equal(after.agent_id, "claude"); // أعلى بديل في البرمجة
  assert.ok(after.prompt.includes("كود جزئي") && after.prompt.startsWith("أنت Claude"));
  assert.equal(after.handoffs, 1);
  assert.equal(q.listAgents().find((a) => a.id === "codex")!.limit_hit, 1);
  // وكيل ليميته خلص لا يُختار بديلًا
  q.setAgentLimit("claude", true);
  const r2 = q.failoverTask(build.id, {});
  assert.equal(r2.ok, true);
  assert.notEqual(q.getTask(build.id)!.agent_id, "codex");
  assert.notEqual(q.getTask(build.id)!.agent_id, "claude");
  assert.equal(q.getTask(build.id)!.prompt.split("[تحويل من").length, 2);
  q.setAgentLimit("claude", false); q.setAgentLimit("codex", false);
});

test("تقسيم المهمة لخطوات ومتابعة الاستهلاك والتحويل عند 95%", () => {
  assert.equal(q.parseUsage("80"), 80); assert.equal(q.parseUsage("73%"), 73); assert.equal(q.parseUsage("27% left"), 73);
  assert.equal(q.parseUsage("45/50"), 90); assert.equal(q.parseUsage("باقي ٤٠%"), 60); assert.equal(q.parseUsage("xyz"), null);
  const pid = q.createProject({ name: "خطوات", brief: "برمجة تطبيق", type: "code", priority: "low", dueDate: null, deliverable: "x", autoFailover: true });
  assert.equal(q.getProject(pid)!.failover_threshold, 90);
  const build = q.listTasks(pid).find((t) => t.skill === "coding")!;
  const steps = q.listSubtasks(build.id); assert.ok(steps.length >= 3);
  // تحت الحد: لا تحويل
  let r = q.completeStep(build.id, steps[0].id, "ناتج 1", "60%"); assert.equal(r.switchedTo, undefined);
  assert.equal(q.getTask(build.id)!.agent_id, "codex");
  // وصل الحد: تحويل الباقي مع المخرجات السابقة
  r = q.completeStep(build.id, steps[1].id, "ناتج 2", "96"); assert.ok(r.switchedTo);
  const mid = q.getTask(build.id)!; assert.notEqual(mid.agent_id, "codex");
  const nextStep = q.listSubtasks(build.id).find((x) => !x.done_at)!;
  const pr = q.stepPrompt(mid, nextStep); assert.ok(pr.includes("ناتج 1") && pr.includes("ناتج 2") && pr.startsWith("أنت " + q.listAgents().find((a) => a.id === mid.agent_id)!.name));
  // إكمال الباقي يجمع الناتج ويرسل للمراجعة
  for (const st of q.listSubtasks(build.id).filter((x) => !x.done_at)) q.completeStep(build.id, st.id, "ناتج " + st.seq, "10");
  const fin = q.getTask(build.id)!; assert.equal(fin.status, "review"); assert.ok(fin.output.includes("ناتج 1"));
  // مشروع بدون الخيار: لا خطوات
  const off = q.createProject({ name: "بلا", brief: "برمجة", type: "code", priority: "low", dueDate: null, deliverable: "x" });
  assert.equal(q.listSubtasks(q.listTasks(off)[0].id).length, 0);
  // حد مخصص
  q.setFailoverThreshold(pid, 80); assert.equal(q.getProject(pid)!.failover_threshold, 80);
  q.setAgentLimit("codex", false);
});

test("الإشعارات: إنجاز مهمة، توقف، اكتمال المشروع، وتحويل", () => {
  q.clearNotifications();
  const pid = q.createProject({ name: "إشعارات", brief: "تصميم شعار", type: "design", priority: "low", dueDate: null, deliverable: "x" });
  const tasks = q.listTasks(pid);
  q.setTaskStatus(tasks[0].id, "blocked", { reason: "سبب" });
  assert.ok(q.listNotifications().some((n) => n.kind === "blocked" && n.message.includes("سبب")));
  for (const t of tasks) { const c = q.getTask(t.id)!; q.setTaskStatus(c.id, "in_progress"); q.saveOutput(c.id, "ناتج"); q.setTaskStatus(c.id, "done"); }
  const kinds = q.listNotifications(100).map((n) => n.kind);
  assert.equal(kinds.filter((k) => k === "task_done").length, tasks.length);
  assert.equal(kinds.filter((k) => k === "project_done").length, 1);
  assert.ok(kinds.includes("task_review"));
  assert.equal(q.listNotifications(100).filter((n) => !n.read).length > 0, true);
  q.markNotificationsRead(); assert.equal(q.listNotifications(100).every((n) => n.read === 1), true);
});
