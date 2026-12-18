// GET /api/portfolio: 내 모둠의 포트폴리오 자료(지금 state, 시설, 제출한 세 장면). 학생 쿠키로만 읽는다.
// 주민 인터뷰의 대화 원문은 보내지 않고, 판정(맞음·틀림·확인 필요)과 근거만 남긴다.
import { db } from "@/lib/db";
import { jsonError, requireStudent } from "@/lib/serverAuth";
import { stripInterviewText, surveyPortfolio } from "@/lib/portfolio";
import { markView } from "@/lib/survey";

export async function GET() {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group } = ctx;

  const [placements, snapshots, cls, marks] = await Promise.all([
    db().from("placements").select("id, facility_id, x, y").eq("group_id", group.id),
    db().from("snapshots").select("stage, state").eq("group_id", group.id),
    db().from("classes").select("code").eq("id", group.class_id).maybeSingle(),
    db().from("survey_marks").select("id, resident_no, seat, x, y, memo").eq("group_id", group.id).order("created_at"),
  ]);
  if (placements.error || snapshots.error) return jsonError(500, "기록을 읽지 못했어요.");

  const scenes: Record<number, unknown> = {};
  for (const s of snapshots.data ?? []) scenes[s.stage] = stripInterviewText(s.state);
  const survey = surveyPortfolio((marks.data ?? []).map(markView), group.state?.centralProblem);

  return Response.json({
    classCode: cls.data?.code ?? "",
    groupNumber: group.number,
    terrainId: group.terrain_id,
    state: stripInterviewText(group.state),
    facilities: (placements.data ?? []).map((p) => ({ id: p.id, type: p.facility_id, x: p.x, y: p.y })),
    scenes,
    // 조사를 안 한 모둠은 null
    surveyMarks: survey?.surveyMarks ?? null,
    centralProblem: survey?.centralProblem ?? null,
  });
}
