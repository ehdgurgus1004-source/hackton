// GET /api/teacher/overview?classId=: 최근 학급 목록과, 고른 학급(없으면 가장 최근) 모둠 4칸의 관찰판 자료.
import { db } from "@/lib/db";
import { jsonError, requireTeacher } from "@/lib/serverAuth";
import { groupView, mirrorForDisplay, readPlacements, readSurveyMarks, readUnreadCounts, type TeacherGroupRow } from "@/lib/teacherServer";

export async function GET(request: Request) {
  const denied = await requireTeacher();
  if (denied) return denied;

  const { data: classes, error } = await db()
    .from("classes")
    .select("id, code, created_at")
    .eq("is_example", false)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) return jsonError(500, "학급을 읽지 못했어요.");
  if (!classes || classes.length === 0) return Response.json({ classes: [], current: null });

  const wanted = new URL(request.url).searchParams.get("classId");
  const current = classes.find((c) => c.id === wanted) ?? classes[0];

  const { data: groups, error: groupError } = await db()
    .from("groups")
    .select("id, class_id, number, terrain_id, open_stage, survey_step, read_only, state, updated_at")
    .eq("class_id", current.id)
    .order("number");
  if (groupError) return jsonError(500, "모둠을 읽지 못했어요.");
  const rows = (groups ?? []) as TeacherGroupRow[];
  const ids = rows.map((g) => g.id);
  const placements = await readPlacements(ids);
  if (!placements) return jsonError(500, "배치를 읽지 못했어요.");
  const surveyMarks = await readSurveyMarks(ids);
  if (!surveyMarks) return jsonError(500, "조사 점을 읽지 못했어요.");
  const unread = await readUnreadCounts(ids);
  const shown = mirrorForDisplay(rows, placements, surveyMarks);

  return Response.json({
    classes: classes.map((c) => ({ id: c.id, code: c.code })),
    current: {
      id: current.id,
      code: current.code,
      groups: shown.rows.map((g) =>
        groupView(g, shown.placements, unread.get(g.id) ?? 0, shown.surveyMarks, shown.mirroredIds.has(g.id)),
      ),
    },
  });
}
