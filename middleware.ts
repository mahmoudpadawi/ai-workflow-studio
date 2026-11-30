import { NextRequest, NextResponse } from "next/server";
import { expectedToken, AUTH_COOKIE } from "./lib/auth";

export async function middleware(req: NextRequest) {
  const pw = process.env.AWS_PASSWORD;
  if (!pw) return NextResponse.next();
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  if (token && token === (await expectedToken(pw))) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|login|api/login).*)"],
};
