export type Skill =
  | "coordination" | "planning" | "analysis" | "review" | "security" | "coding" | "testing"
  | "creative" | "ux" | "content" | "research" | "verification" | "vision" | "design" | "visual";

export const SKILL_LABEL: Record<Skill, string> = {
  coordination: "تنسيق وإدارة", planning: "تخطيط", analysis: "تحليل عميق", review: "مراجعة الجودة",
  security: "مراجعة الأمان", coding: "برمجة", testing: "اختبارات وإصلاح أخطاء", creative: "أفكار إبداعية",
  ux: "تجربة المستخدم", content: "كتابة المحتوى", research: "بحث", verification: "التحقق من المعلومات",
  vision: "تحليل ملفات وصور", design: "تصميم", visual: "أصول بصرية وعروض",
};

// ملاحظة: Claude وAnthropic مسار واحد داخل النظام (معرّف واحد "claude").
export const AGENT_SEED = [
  {
    id: "instinct", name: "Instinct", role: "مدير المشروع", url: "", quality: 8.6, speed: 1.2,
    strengths: ["توزيع العمل", "متابعة التقدم", "دمج المخرجات في تسليم نهائي"],
    weaknesses: ["لا ينفذ عملًا إبداعيًا أو تقنيًا عميقًا بنفسه"],
    suitable: ["التنسيق", "الدمج", "المتابعة"],
    skills: { coordination: 10, planning: 7, review: 5, content: 4, analysis: 4 },
  },
  {
    id: "muse", name: "Muse", role: "الأفكار والمحتوى وتجربة المستخدم", url: "https://muse.ai", quality: 8.2, speed: 1.0,
    strengths: ["أفكار إبداعية", "كتابة سكربتات ومحتوى", "تجربة المستخدم"],
    weaknesses: ["أضعف في التحقق من الحقائق", "لا يُعتمد عليه في الكود"],
    suitable: ["السكربتات", "النصوص التسويقية", "تصور الواجهة"],
    skills: { creative: 10, ux: 9, content: 9, design: 6, planning: 5, analysis: 4, coding: 2, verification: 2 },
  },
  {
    id: "codex", name: "Codex", role: "البرمجة والاختبارات", url: "https://chatgpt.com/codex", quality: 8.8, speed: 1.1,
    strengths: ["كتابة الكود", "اختبارات آلية", "إصلاح الأخطاء"],
    weaknesses: ["أقل في الكتابة الإبداعية", "لا يصلح لمراجعة المحتوى الأدبي"],
    suitable: ["بناء المواقع والتطبيقات", "الاختبارات", "تصحيح الأخطاء"],
    skills: { coding: 10, testing: 10, security: 5, analysis: 5, planning: 4, creative: 2, content: 2 },
  },
  {
    id: "claude", name: "Claude (Anthropic)", role: "التحليل العميق والتخطيط ومراجعة الجودة والأمان", url: "https://claude.ai", quality: 9.2, speed: 0.8,
    strengths: ["تحليل عميق", "تخطيط", "مراجعة الجودة والمنطق", "مراجعة الأمان"],
    weaknesses: ["أبطأ في الأعمال الطويلة", "لا يولّد أصولًا بصرية"],
    suitable: ["التخطيط", "المراجعة", "تحليل المتطلبات"],
    skills: { analysis: 10, planning: 10, review: 10, security: 10, coding: 7, content: 8, creative: 6, verification: 6, testing: 5 },
  },
  {
    id: "gemini", name: "Gemini", role: "البحث والتحقق وتحليل الملفات والصور", url: "https://gemini.google.com", quality: 8.4, speed: 1.0,
    strengths: ["بحث", "التحقق من المعلومات", "تحليل الملفات والصور"],
    weaknesses: ["أقل دقة في الكود المعقد", "قد يحتاج مراجعة منطقية"],
    suitable: ["جمع المصادر", "التحقق من الحقائق", "قراءة الملفات والصور"],
    skills: { research: 10, verification: 10, vision: 10, analysis: 7, content: 5, coding: 4 },
  },
  {
    id: "canva", name: "Canva", role: "التصميمات والعروض والأصول البصرية", url: "https://www.canva.com", quality: 8.0, speed: 1.0,
    strengths: ["تصميمات", "عروض تقديمية", "صور وأصول بصرية"],
    weaknesses: ["لا يحلل ولا يكتب منطقًا", "لا يبرمج"],
    suitable: ["الشعارات", "العروض", "الصور"],
    skills: { visual: 10, design: 10, creative: 5, ux: 4 },
  },
] as const;

export type AgentRow = {
  id: string; name: string; role: string; strengths: string[]; weaknesses: string[]; suitable: string[];
  url: string; session_status: string; quality: number; speed: number; skills: Record<string, number>; enabled: number; is_default: number; limit_hit: number; hidden?: number; usage_pct: number | null;
};
