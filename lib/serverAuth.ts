// 서버 라우트 공용: 쿠키에서 누구인지 확인하고, 모둠 자료를 읽는다.
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE, SESSION_SECONDS, signSession, verifySession, type Session } from "@/lib/session";

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return Response.json({ error, ...extra }, { status });
}

export function supabaseUrlLooksValid(): boolean {
  const url = process.env.SUPABASE_URL ?? "";
  return url.startsWith("https://") && url.endsWith(".supabase.co");
}

export function sessionSecret(): string {
  return process.env.SESSION_SECRET ?? "";
}

export async function readSession(): Promise<Session | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value, sessionSecret());
}

export async function setSession(session: Omit<Session, "exp"> & Record<string, unknown>): Promise<void> {
  const full = { ...session, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS } as Session;
  const store = await cookies();
  store.set(SESSION_COOKIE, signSession(full, sessionSecret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

export type GroupRow = {
  id: string;
  class_id: string;
  number: number;
  terrain_id: string;
  open_stage: number;
  read_only: boolean;
  survey_step?: number;
  state: Record<string, unknown>;
  updated_at: string;
};

export type StudentContext = { session: Extract<Session, { role: "student" }>; group: GroupRow };

// 학생 쿠키로 자기 모둠을 읽는다. 단계는 쿠키가 아니라 DB의 지금 값을 쓴다.
export async function requireStudent(): Promise<StudentContext | Response> {
  const session = await readSession();
  if (!session || session.role !== "student") return jsonError(401, "다시 들어가 주세요.");
  const { data, error } = await db().from("groups").select("*").eq("id", session.groupId).maybeSingle();
  if (error) {
    console.error("[auth] group read failed", {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint,
      supabaseUrlLooksValid: supabaseUrlLooksValid(),
    });
    return jsonError(500, "저장소를 읽지 못했어요.");
  }
  if (!data) return jsonError(401, "다시 들어가 주세요.");
  return { session, group: data as GroupRow };
}

export async function requireTeacher(): Promise<Response | null> {
  const session = await readSession();
  return session?.role === "teacher" ? null : jsonError(401, "교사 코드로 들어가 주세요.");
}
