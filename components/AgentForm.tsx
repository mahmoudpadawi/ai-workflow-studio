import { saveAgentAction } from "@/app/actions";
import { SKILL_LABEL, type AgentRow } from "@/lib/agents";

export default function AgentForm({ a }: { a?: AgentRow }) {
  return (
    <form action={saveAgentAction} className="grid gap-3 md:grid-cols-2">
      {a && <input type="hidden" name="id" value={a.id} />}
      <div><label className="label">اسم الوكيل</label><input name="name" required defaultValue={a?.name} className="input" /></div>
      <div><label className="label">الدور</label><input name="role" defaultValue={a?.role} className="input" /></div>
      <div className="md:col-span-2"><label className="label">رابط موقع الوكيل (https فقط، يُفتح في المتصفح بدون API)</label><input name="url" dir="ltr" defaultValue={a?.url} className="input" placeholder="https://..." /></div>
      <div><label className="label">نقاط القوة (سطر لكل نقطة)</label><textarea name="strengths" rows={3} defaultValue={a?.strengths.join("\n")} className="input" /></div>
      <div><label className="label">نقاط الضعف</label><textarea name="weaknesses" rows={3} defaultValue={a?.weaknesses.join("\n")} className="input" /></div>
      <div className="md:col-span-2"><label className="label">أنواع المهام المناسبة</label><textarea name="suitable" rows={2} defaultValue={a?.suitable.join("\n")} className="input" /></div>
      <div className="md:col-span-2">
        <div className="label">درجات المهارات (0 إلى 10) وهي التي يعتمد عليها التوزيع التلقائي</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {Object.entries(SKILL_LABEL).map(([k, l]) => (
            <label key={k} className="flex items-center justify-between gap-2 rounded border border-slate-200 px-2 py-1 text-xs dark:border-slate-800">{l}
              <input type="number" min={0} max={10} name={"skill_" + k} defaultValue={a?.skills[k] ?? 0} className="input !w-14 !px-1 !py-0.5" /></label>))}
        </div>
      </div>
      <div><label className="label">جودة المخرجات السابقة (1 إلى 10)</label><input type="number" step="0.1" min={1} max={10} name="quality" defaultValue={a?.quality ?? 7} className="input" /></div>
      <div><label className="label">السرعة النسبية (1 = عادي، 2 = أسرع مرتين)</label><input type="number" step="0.1" min={0.3} max={3} name="speed" defaultValue={a?.speed ?? 1} className="input" /></div>
      <div className="md:col-span-2"><button className="btn-primary" type="submit">{a ? "حفظ التعديلات" : "إضافة الوكيل"}</button></div>
    </form>
  );
}
