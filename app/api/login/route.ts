import { NextRequest, NextResponse } from "next/server";
import { expectedToken, AUTH_COOKIE } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const pw = String(form.get("password") || "");
  const expected = process.env.AWS_PASSWORD || "";
  if (expected && pw === expected) {
    const res = NextResponse.redirect(new URL("/", req.url), 303);
    res.cookies.set(AUTH_COOKIE, await expectedToken(pw), {
      httpOnly: true,
      sameSite: "lax",
      secure: req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  }
  return NextResponse.redirect(new URL("/login?e=1", req.url), 303);
}
