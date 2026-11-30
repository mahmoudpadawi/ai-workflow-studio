import { NextResponse } from "next/server";
import { clearNotifications, listNotifications, markNotificationsRead } from "@/lib/queries";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json(listNotifications(30)); }
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})) as { action?: string };
  if (b.action === "clear") clearNotifications(); else markNotificationsRead();
  return NextResponse.json({ ok: true });
}
