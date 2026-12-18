// GET /api/group: 내 모둠의 지금 열린 단계, state, 배치, 읽지 않은 교사 코멘트.
import { db } from "@/lib/db";
import { jsonError, requireStudent } from "@/lib/serverAuth";
import { markView, surveyStepOf } from "@/lib/survey";

export async function GET() {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group } = ctx;
  const [{ data, error }, comments, marks] = await Promise.all([
    db().from("placements").select("id, facility_id, x, y").eq("group_id", group.id),
    db().from("comments").select("id, x, y, text, created_at").eq("group_id", group.id).is("read_at", null).order("created_at"),
    db().from("survey_marks").select("id, resident_no, seat, x, y, memo").eq("group_id", group.id).order("created_at"),
  ]);
  if (error) return jsonError(500, "배치를 읽지 못했어요.");
  return Response.json({
    // 아직 읽지 않은 교사 코멘트(말풍선). 못 읽어도 나머지는 돌려준다.
    comments: (comments.data ?? []).map((c) => ({ id: c.id, x: c.x, y: c.y, text: c.text })),
    openStage: group.open_stage,
    surveyStep: surveyStepOf(group),
    surveyMarks: (marks.data ?? []).map(markView),
    readOnly: group.read_only,
    terrainId: group.terrain_id,
    state: group.state,
    facilities: (data ?? []).map((p) => ({ id: p.id, type: p.facility_id, x: p.x, y: p.y })),
  });
}
