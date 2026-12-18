// 로그인 쿠키 서명. 순수 함수(비밀값은 인자로 받는다)라서 테스트할 수 있다.
import { createHmac, timingSafeEqual } from "node:crypto";

export type Session =
  | { role: "student"; classId: string; groupId: string; clientId: string; exp: number }
  | { role: "teacher"; exp: number };

export const SESSION_COOKIE = "hackton_session";
export const SESSION_SECONDS = 60 * 60 * 12;

function mac(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signSession(session: Session, secret: string): string {
  const body = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${body}.${mac(body, secret)}`;
}

export function verifySession(token: string | undefined, secret: string, now = Date.now()): Session | null {
  if (!token || !secret) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(mac(body, secret));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as Session;
    if (typeof s.exp !== "number" || s.exp * 1000 < now) return null;
    if (s.role === "teacher") return s;
    if (s.role === "student" && s.classId && s.groupId && s.clientId) return s;
  } catch {
    return null;
  }
  return null;
}

export function safeEqualText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
