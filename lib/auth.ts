// حماية بكلمة مرور واحدة بسيطة (اختيارية): تُفعَّل فقط عند ضبط متغير البيئة AWS_PASSWORD.
// الجلسة كوكي HttpOnly تحمل بصمة SHA-256 لكلمة المرور مع بادئة ثابتة، فلا تُحفظ كلمة المرور نفسها في المتصفح.
export const AUTH_COOKIE = "aws_auth";

export async function expectedToken(password: string): Promise<string> {
  const data = new TextEncoder().encode("aws-auth-v1:" + password);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function authEnabled(): boolean {
  return Boolean(process.env.AWS_PASSWORD);
}
