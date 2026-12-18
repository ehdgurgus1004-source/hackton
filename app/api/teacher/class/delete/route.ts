// POST /api/teacher/class/delete: 교사가 자기 학급을 지운다. 학급 코드를 다시 쓴 것이 맞아야 한다.
// 모둠과 그 아래 자료(배치, 대화, 코멘트 등)는 DB의 on delete cascade로 함께 지워진다. 예시 학급은 지울 수 없다.
import { db } from "@/lib/db";
import { jsonError, requireTeacher } from "@/lib/serverAuth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const denied = await requireTeacher();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  const { classId, code } = body;
  if (typeof classId !== "string" || !UUID.test(classId) || typeof code !== "string") {
    return jsonError(400, "학급과 학급 코드를 확인해 주세요.");
  }

  const { data: cls, error } = await db().from("classes").select("id, code, is_example").eq("id", classId).maybeSingle();
  if (error) return jsonError(500, "학급을 읽지 못했어요.");
  if (!cls) return jsonError(404, "학급을 찾지 못했어요.");
  if (cls.is_example) return jsonError(403, "예시 학급은 지울 수 없어요.");
  if (code.trim().toUpperCase() !== cls.code) return jsonError(400, "학급 코드가 달라요. 다시 확인해 주세요.");

  const { error: deleteError } = await db().from("classes").delete().eq("id", cls.id).eq("is_example", false);
  if (deleteError) return jsonError(500, "학급을 지우지 못했어요.");
  return Response.json({ ok: true });
}
