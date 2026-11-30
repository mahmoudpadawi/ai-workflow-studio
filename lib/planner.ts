// مولّد Workflow: يحلل الـBrief، يقسمه إلى مهام، يحدد الاعتماديات، يختار الوكيل الأنسب ويشرح السبب.
import type { Skill } from "./agents";
import { SKILL_LABEL } from "./agents";
import type { AgentRow } from "./agents";

export type TaskTemplate = { key: string; title: string; description: string; skill: Skill; support?: Skill; hours: number; deps: string[]; acceptance: string[] };
export type PlannedTask = TaskTemplate & {
  agentId: string; supportAgentId: string | null; reason: string; estHours: number; offsetHours: number; prompt: string;
};
type Load = Record<string, number>;

const has = (s: string, words: string[]) => words.some((w) => s.toLowerCase().includes(w));
const KW = {
  research: ["بحث", "research", "مصادر", "إحصائ", "دراسة", "معلومات", "حقائق", "market", "سوق"],
  design: ["تصميم", "شعار", "design", "logo", "بوستر", "عرض", "presentation", "هوية", "صور", "صورة"],
  code: ["برمج", "موقع", "تطبيق", "code", "app", "api", "website", "كود", "سكربت برمجي"],
  security: ["أمان", "security", "دفع", "تسجيل دخول", "كلمة مرور", "بيانات"],
  files: ["ملف", "ملفات", "pdf", "صورة", "صور", "جدول", "excel"],
};

export function buildTemplates(type: string, brief: string): TaskTemplate[] {
  const t: TaskTemplate[] = [];
  const add = (x: TaskTemplate) => t.push(x);
  add({ key: "analyze", title: "تحليل الـBrief وتحديد النطاق", description: "قراءة الـBrief، استخراج المتطلبات والافتراضات والمخاطر.", skill: "analysis", support: "coordination", hours: 1, deps: [],
    acceptance: ["قائمة متطلبات واضحة", "المخاطر والافتراضات مذكورة", "النطاق محدد"] });
  const wantsResearch = type === "research" || type === "mixed" || has(brief, KW.research);
  const wantsFiles = has(brief, KW.files);
  const wantsDesign = type === "design" || type === "video" || type === "mixed" || has(brief, KW.design);
  const wantsCode = type === "code" || type === "mixed" || has(brief, KW.code);
  const last = (k: string) => [k];
  if (wantsResearch) add({ key: "research", title: "جمع المصادر والمعلومات", description: "بحث منظم وجمع مصادر موثوقة مع روابطها.", skill: "research", hours: 2, deps: last("analyze"),
    acceptance: ["كل معلومة لها مصدر", "المصادر حديثة وموثوقة"] });
  if (wantsFiles) add({ key: "files", title: "تحليل الملفات والصور المرفقة", description: "قراءة الملفات والصور وتلخيص ما فيها.", skill: "vision", hours: 1, deps: last("analyze"),
    acceptance: ["ملخص لكل ملف", "نقاط مهمة مستخرجة"] });
  const base = wantsResearch ? ["research"] : ["analyze"];
  const concept = type === "code" ? ["ux"] : [];
  if (wantsCode) {
    add({ key: "plan", title: "تخطيط البنية التقنية", description: "هيكل الملفات والبيانات وخطة التنفيذ.", skill: "planning", hours: 1.5, deps: ["analyze"],
      acceptance: ["هيكل ملفات", "مخطط بيانات", "ترتيب التنفيذ"] });
    add({ key: "ux", title: "تصور الواجهة وتجربة المستخدم", description: "شاشات رئيسية وتدفق المستخدم ونصوص الواجهة.", skill: "ux", hours: 1.5, deps: ["analyze"],
      acceptance: ["وصف الشاشات", "نصوص واضحة", "تدفق مبسط"] });
    add({ key: "build", title: "بناء النسخة الأولى (MVP)", description: "كتابة الكود وتشغيله محليًا.", skill: "coding", hours: 6, deps: ["plan", "ux"],
      acceptance: ["يعمل محليًا", "الوظائف الأساسية تعمل", "لا أسرار في الكود"] });
    add({ key: "test", title: "الاختبارات وإصلاح الأخطاء", description: "كتابة اختبارات وإصلاح ما يفشل.", skill: "testing", hours: 2.5, deps: ["build"],
      acceptance: ["الاختبارات تنجح", "الأخطاء المعروفة مصلحة"] });
  } else {
    add({ key: "concept", title: "الأفكار والمفهوم الإبداعي", description: "اقتراح أفكار واتجاه إبداعي واضح.", skill: "creative", support: "content", hours: 2, deps: base,
      acceptance: ["3 اتجاهات على الأقل", "اتجاه مفضل مع السبب"] });
    add({ key: "write", title: "كتابة المحتوى والنصوص", description: "كتابة النص النهائي بحسب المفهوم المعتمد.", skill: "content", support: "review", hours: 2.5, deps: ["concept"],
      acceptance: ["النص كامل", "النبرة مناسبة للجمهور"] });
  }
  if (wantsDesign) add({ key: "visual", title: "التصميمات والأصول البصرية", description: "تصميم الصور والعروض والأصول المطلوبة.", skill: "visual", support: "ux", hours: 3,
    deps: wantsCode ? ["ux"] : ["concept"], acceptance: ["الأصول بالمقاسات المطلوبة", "هوية بصرية متسقة"] });
  const mid = t.filter((x) => !["analyze", "research", "files"].includes(x.key) ).map((x) => x.key);
  const needsVerify = wantsResearch || type === "content" || type === "video" || type === "mixed";
  if (needsVerify) add({ key: "verify", title: "التحقق من الحقائق والمعلومات", description: "مراجعة كل الادعاءات والأرقام مقابل مصادرها.", skill: "verification", hours: 1.5,
    deps: wantsResearch ? ["research", ...mid.filter((k) => k === "write")] : mid.filter((k) => k === "write"), acceptance: ["كل ادعاء مؤكد أو معلَّم", "قائمة التصحيحات"] });
  void concept;
  const reviewDeps = t.filter((x) => !["analyze", "research", "files", "plan", "ux", "concept"].includes(x.key)).map((x) => x.key);
  add({ key: "review", title: wantsCode || has(brief, KW.security) ? "مراجعة الجودة والأمان والمنطق" : "مراجعة الجودة والمنطق", description: "مراجعة نهائية للمخرجات وتسجيل الملاحظات.", skill: has(brief, KW.security) || wantsCode ? "security" : "review", support: "review", hours: 1.5, deps: reviewDeps,
    acceptance: ["ملاحظات مكتوبة", "لا مشاكل حرجة مفتوحة"] });
  add({ key: "deliver", title: "دمج التسليم النهائي", description: "جمع المخرجات في ملف تسليم منظم للمستخدم.", skill: "coordination", hours: 1, deps: ["review"],
    acceptance: ["ملخص تنفيذي", "كل المخرجات مرفقة", "الخطوات التالية"] });
  return t;
}

export function scoreAgent(a: AgentRow, skill: Skill, load: Load) {
  const s = a.skills[skill] ?? 0;
  return s * 10 + a.quality - (load[a.id] ?? 0) * 0.8;
}

export function pickAgent(agents: AgentRow[], skill: Skill, load: Load, support?: Skill) {
  const ranked = [...agents].sort((x, y) => scoreAgent(y, skill, load) - scoreAgent(x, skill, load));
  const best = ranked[0];
  const bestSkill = best.skills[skill] ?? 0;
  const supp = support ? ranked.filter((a) => a.id !== best.id).sort((x, y) => (y.skills[support] ?? 0) - (x.skills[support] ?? 0))[0] : undefined;
  const suppOk = supp && (supp.skills[support as Skill] ?? 0) >= 6 ? supp : undefined;
  const parts = [`${best.name} الأنسب لمهارة «${SKILL_LABEL[skill]}» (درجته ${bestSkill}/10، جودة مخرجاته السابقة ${best.quality}/10).`];
  if (best.strengths.length) parts.push(`نقطة قوته: ${best.strengths[0]}.`);
  if ((load[best.id] ?? 0) > 0) parts.push(`لديه ${load[best.id]} مهام حالية فاحتُسب الحمل في الاختيار.`);
  if (suppOk) parts.push(`يدعمه ${suppOk.name} لمهارة «${SKILL_LABEL[support as Skill]}».`);
  return { agent: best, support: suppOk ?? null, reason: parts.join(" ") };
}

export function makePrompt(p: { project: string; brief: string; deliverable: string }, t: { title: string; description: string; acceptance: string[]; agent: string }) {
  return [
    `أنت ${t.agent}. أعمل على مشروع «${p.project}».`,
    ``, `ملخص المشروع (Brief):`, p.brief || "(لا يوجد)", ``,
    `المهمة المطلوبة منك: ${t.title}`, t.description, ``,
    `المخرج النهائي للمشروع: ${p.deliverable || "غير محدد"}`, ``,
    `معايير القبول:`, ...t.acceptance.map((a) => `- ${a}`), ``,
    `اكتب الناتج بشكل منظم ومباشر. إذا نقصتك معلومة فاذكرها صراحة بدل التخمين.`,
  ].join("\n");
}

export function planWorkflow(input: { project: string; brief: string; type: string; deliverable: string; priority: string }, agents: AgentRow[]): PlannedTask[] {
  const templates = buildTemplates(input.type, input.brief);
  const complexity = Math.min(1.8, 0.8 + input.brief.length / 1200) * (input.priority === "urgent" ? 0.85 : 1);
  const load: Load = {};
  const end: Record<string, number> = {};
  const out: PlannedTask[] = [];
  for (const tpl of templates) {
    const pick = pickAgent(agents, tpl.skill, load, tpl.support);
    load[pick.agent.id] = (load[pick.agent.id] ?? 0) + 1;
    const est = Math.round((tpl.hours * complexity / pick.agent.speed) * 10) / 10;
    const offset = Math.max(0, ...tpl.deps.map((d) => end[d] ?? 0));
    end[tpl.key] = offset + est;
    out.push({ ...tpl, agentId: pick.agent.id, supportAgentId: pick.support?.id ?? null, reason: pick.reason, estHours: est, offsetHours: offset,
      prompt: makePrompt({ project: input.project, brief: input.brief, deliverable: input.deliverable }, { title: tpl.title, description: tpl.description, acceptance: tpl.acceptance, agent: pick.agent.name }) });
  }
  return out;
}
