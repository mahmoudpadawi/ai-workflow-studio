// بيانات تجريبية لتجربة الواجهة: npm run seed
import { db, now } from "../lib/db";
import * as q from "../lib/queries";

const d = db();
if ((d.prepare("SELECT COUNT(*) c FROM projects").get().c as number) > 0 && !process.argv.includes("--force")) {
  console.log("توجد بيانات بالفعل. استخدم --force لإضافة بيانات تجريبية مرة أخرى.");
  process.exit(0);
}
const H = 3600_000; const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
// الجلسات: Claude وCodex جاهزتان للتجربة فقط (المستخدم يؤكد جاهزيتها الحقيقية بنفسه)
d.prepare("UPDATE agents SET session_status='ready' WHERE id IN ('claude','codex')").run();

const p1 = q.createProject({ name: "موقع متجر قهوة", brief: "ابنِ موقعًا لمتجر قهوة محلي مع قائمة منتجات وصفحة تواصل، وابحث عن أسعار السوق، وصمم شعارًا بسيطًا.", type: "mixed", priority: "high", dueDate: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10), deliverable: "موقع يعمل + شعار + ملخص بحث السوق", createdAt: ago(30) });
const p2 = q.createProject({ name: "حملة محتوى عن الطاقة الشمسية", brief: "اكتب سكربت فيديو قصير عن مزايا الطاقة الشمسية في مصر مع التحقق من الأرقام وتصميم صور للمنشورات.", type: "content", priority: "medium", dueDate: new Date(Date.now() + 9 * 86400_000).toISOString().slice(0, 10), deliverable: "سكربت + 3 تصميمات", createdAt: ago(6) });
const p3 = q.createProject({ name: "دراسة سوق تطبيقات التوصيل", brief: "بحث عن أكبر تطبيقات التوصيل وتحليل نقاط القوة والضعف وتقرير مختصر.", type: "research", priority: "low", dueDate: null, deliverable: "تقرير PDF", createdAt: ago(1) });

function advance(pid: number, upTo: number, current?: number, blockedIdx?: number) {
  const tasks = q.listTasks(pid);
  tasks.forEach((t, i) => {
    if (i < upTo) {
      q.setTaskStatus(t.id, "in_progress"); q.saveOutput(t.id, `[بيانات تجريبية] مخرجات تجريبية لمهمة «${t.title}».`); q.setTaskStatus(t.id, "done");
      d.prepare("UPDATE tasks SET started_at=?, finished_at=? WHERE id=?").run(ago(28 - i), ago(27 - i), t.id);
    }
  });
  if (current !== undefined) { const t = tasks[current]; q.setTaskStatus(t.id, "in_progress", { progress: 45 }); d.prepare("UPDATE tasks SET started_at=? WHERE id=?").run(ago(3), t.id); }
  if (blockedIdx !== undefined) { const t = tasks[blockedIdx]; q.setTaskStatus(t.id, "blocked", { reason: "بانتظار تدخل المستخدم: تسجيل الدخول إلى Gemini" }); }
}
advance(p1, 4, 4);
advance(p2, 2, undefined, 2);
advance(p3, 0);
void p3; void now;
console.log("تمت إضافة بيانات تجريبية: 3 مشاريع.");
