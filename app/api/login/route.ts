// POST /api/login: 학생(학급 코드 + 모둠 번호) 또는 교사(교사 코드). DELETE /api/login: 나가기.
import { randomUUID } from "node:crypto";
import { db, isDbConfigured } from "@/lib/db";
import { clearSession, jsonError, sessionSecret, setSession, supabaseUrlLooksValid } from "@/lib/serverAuth";
import { safeEqualText } from "@/lib/session";

function logReadError(label: string, error: { message: string; code?: string; details?: string; hint?: string }) {
  console.error(label, {
    message: error.message,
    code: error.code,
    details: error.details,
    hint: error.hint,
    supabaseUrlLooksValid: supabaseUrlLooksValid(),
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  if (!sessionSecret()) return jsonError(503, "서버 설정이 아직 끝나지 않았어요.");

  if (typeof body.teacherCode === "string") {
    const expected = process.env.TEACHER_CODE;
    if (!expected) return jsonError(503, "서버 설정이 아직 끝나지 않았어요.");
    if (!safeEqualText(body.teacherCode.trim(), expected)) return jsonError(401, "교사 코드가 맞지 않아요.");
    await setSession({ role: "teacher" });
    return Response.json({ role: "teacher" });
  }

  const code = typeof body.classCode === "string" ? body.classCode.trim().toUpperCase() : "";
  const number = body.groupNumber;
  if (!/^[A-Z0-9]{6}$/.test(code) || typeof number !== "number" || !Number.isInteger(number) || number < 1 || number > 4) {
    return jsonError(400, "학급 코드와 모둠 번호를 확인해 주세요.");
  }
  if (!isDbConfigured()) return jsonError(503, "서버 설정이 아직 끝나지 않았어요.");

  const { data: cls, error: clsError } = await db().from("classes").select("id").eq("code", code).maybeSingle();
  if (clsError) {
    logReadError("[login] classes read failed", clsError);
    return jsonError(500, "저장소를 읽지 못했어요.");
  }
  if (!cls) return jsonError(404, "그 학급 코드는 없어요. 칠판의 코드를 다시 확인해 보세요.");
  const { data: group, error: groupError } = await db()
    .from("groups")
    .select("id, terrain_id")
    .eq("class_id", cls.id)
    .eq("number", number)
    .maybeSingle();
  if (groupError) {
    logReadError("[login] groups read failed", groupError);
    return jsonError(500, "저장소를 읽지 못했어요.");
  }
  if (!group) return jsonError(404, "그 모둠은 없어요.");

  await setSession({ role: "student", classId: cls.id, groupId: group.id, clientId: randomUUID() });
  return Response.json({ role: "student", classCode: code, groupNumber: number, terrainId: group.terrain_id });
}

export async function DELETE() {
  await clearSession();
  return Response.json({ ok: true });
}
