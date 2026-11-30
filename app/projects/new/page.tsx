import { createProjectAction } from "@/app/actions";
import { PRIORITIES, TYPES } from "@/lib/constants";
import Flash from "@/components/Flash";
export const dynamic = "force-dynamic";

export default async function NewProject({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-bold">مشروع جديد</h1>
      <Flash err={err} />
      <form action={createProjectAction} className="card grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2"><label className="label" htmlFor="name">اسم المشروع</label><input id="name" name="name" required className="input" placeholder="مثال: موقع لمتجر قهوة" /></div>
        <div className="md:col-span-2"><label className="label" htmlFor="brief">الـBrief</label><textarea id="brief" name="brief" rows={6} className="input" placeholder="اشرح المطلوب: الهدف، الجمهور، المتطلبات..." /></div>
        <div><label className="label" htmlFor="type">نوع المشروع</label><select id="type" name="type" className="input" defaultValue="mixed">{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label" htmlFor="priority">الأولوية</label><select id="priority" name="priority" className="input" defaultValue="medium">{Object.entries(PRIORITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label" htmlFor="dueDate">موعد التسليم</label><input id="dueDate" name="dueDate" type="date" className="input" /></div>
        <div><label className="label" htmlFor="deliverable">المخرج النهائي المطلوب</label><input id="deliverable" name="deliverable" className="input" placeholder="مثال: موقع يعمل + عرض تقديمي" /></div>
        <div className="md:col-span-2"><label className="label" htmlFor="files">ملفات محلية (اختياري، تبقى على جهازك داخل قاعدة البيانات المحلية)</label><input id="files" name="files" type="file" multiple className="input" /></div>
        <div className="md:col-span-2"><label className="flex items-start gap-2 text-sm"><input type="checkbox" name="autoFailover" className="mt-1" /><span><b>تقسيم المهام لخطوات صغيرة + تحويل تلقائي عند وصول الليميت لـ 90%</b><br /><span className="muted">بعد كل خطوة تكتب نسبة استهلاك الوكيل، ولو وصلت للحد يكمل باقي الشغل أفضل وكيل متاح تاني بكل المخرجات السابقة. (الحد قابل للتعديل من صفحة المشروع)</span></span></label></div>
        <div className="md:col-span-2"><button className="btn-primary" type="submit">إنشاء المشروع وتوليد الـWorkflow</button></div>
      </form>
    </>
  );
}
