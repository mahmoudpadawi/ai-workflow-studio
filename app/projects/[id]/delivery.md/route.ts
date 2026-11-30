import { getProject } from "@/lib/queries";
import { generateDelivery } from "@/lib/delivery";
export const dynamic = "force-dynamic";
// تنزيل ملف التسليم محليًا (ملف Markdown فقط، بدون أي إرسال خارجي)
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const p = getProject(Number(id));
  if (!p) return new Response("غير موجود", { status: 404 });
  const md = p.delivery_md ?? generateDelivery(p.id);
  return new Response(md, { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="delivery-${p.id}.md"` } });
}
