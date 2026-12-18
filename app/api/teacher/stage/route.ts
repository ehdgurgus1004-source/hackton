// POST /api/teacher/stage: 교사가 단계를 연다. groupId가 없으면 학급 전체 모둠에 적용한다.
// 학생이 단계를 바꾸는 라우트는 없다.
import { db } from "@/lib/db";
import { jsonError, requireTeacher } from "@/lib/serverAuth";
import { isStage } from "@/lib/sync";

export async function POST(request: Request) {
  const denied = await requireTeacher();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  const { classId, groupId, stage } = body;
  if (typeof classId !== "string" || !isStage(stage) || (groupId !== undefined && typeof groupId !== "string")) {
    return jsonError(400, "열 단계와 학급을 확인해 주세요.");
  }

  let query = db().from("groups").update({ open_stage: stage, updated_at: new Date().toISOString() }).eq("class_id", classId);
  if (groupId) query = query.eq("id", groupId);
  const { data, error } = await query.select("id");
  if (error) return jsonError(500, "단계를 열지 못했어요.");
  if (!data || data.length === 0) return jsonError(404, "해당 모둠을 찾지 못했어요.");

  if (!groupId) await db().from("classes").update({ open_stage: stage }).eq("id", classId);
  return Response.json({ ok: true, updated: data.length });
}
