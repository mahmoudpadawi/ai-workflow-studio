export const STATUSES = ["todo", "waiting", "in_progress", "review", "blocked", "done"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = {
  todo: "لم تبدأ", waiting: "في الانتظار", in_progress: "قيد التنفيذ", review: "تحت المراجعة", blocked: "متوقفة", done: "مكتملة",
};
export const STATUS_COLOR: Record<Status, string> = {
  todo: "bg-slate-500", waiting: "bg-amber-500", in_progress: "bg-sky-500", review: "bg-violet-500", blocked: "bg-rose-500", done: "bg-emerald-500",
};
export const STATUS_TEXT: Record<Status, string> = {
  todo: "text-slate-300 border-slate-500/50", waiting: "text-amber-300 border-amber-500/50", in_progress: "text-sky-300 border-sky-500/50",
  review: "text-violet-300 border-violet-500/50", blocked: "text-rose-300 border-rose-500/50", done: "text-emerald-300 border-emerald-500/50",
};
export const TYPES: Record<string, string> = {
  code: "برمجة", design: "تصميم", content: "محتوى", research: "بحث", video: "فيديو", mixed: "مشروع مختلط",
};
export const PRIORITIES: Record<string, string> = { low: "منخفضة", medium: "متوسطة", high: "عالية", urgent: "عاجلة" };
export const PROJECT_STATUS: Record<string, string> = { active: "نشط", paused: "موقوف", archived: "مؤرشف", delivered: "تم التسليم" };
export const SESSION_LABEL: Record<string, string> = {
  ready: "الجلسة جاهزة", awaiting_user: "بانتظار المستخدم", login_required: "بانتظار تدخل المستخدم (تسجيل دخول / OTP / CAPTCHA)",
};
// نسبة الإنجاز الافتراضية عند تغيير الحالة (يمكن للمستخدم تعديلها يدويًا).
export const DEFAULT_PROGRESS: Record<Status, number | null> = { todo: 0, waiting: 0, in_progress: 30, review: 85, blocked: null, done: 100 };
export const HOUR = 3600_000;
