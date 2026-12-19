// POST /api/teacher/survey: 교사가 주민 조사(14장 1-0)를 넘긴다. 학생 쿠키로는 부를 수 없다.
// 본문 { scope: "class" | "group", groupId?, classId?, action: "start" | "next" | "prev" }.
// 반 전체(class)는 열린 단계가 1인 모둠만 바꾼다. classId를 안 보내면 가장 최근 학급이다.
import { db } from "@/lib/db";
import { jsonError, requireTeacher } from "@/lib/serverAuth";
import { nextSurveyStep, surveyStepOf, type SurveyAction } from "@/lib/survey";

const ACTIONS: SurveyAction[] = ["start", "next", "prev"];

export async function POST(request: Request) {
  const denied = await requireTeacher();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  const { scope, groupId, classId, action } = body;
  if (scope !== "class" && scope !== "group") return jsonError(400, "반 전체인지 모둠인지 알려 주세요.");
  if (!ACTIONS.includes(action as SurveyAction)) return jsonError(400, "누른 단추를 확인해 주세요.");
  if (scope === "group" && typeof groupId !== "string") return jsonError(400, "모둠을 골라 주세요.");
  if (classId !== undefined && typeof classId !== "string") return jsonError(400, "학급을 확인해 주세요.");

  let query = db().from("groups").select("id, class_id, number, open_stage, survey_step").eq("open_stage", 1);
  if (scope === "group") {
    query = query.eq("id", groupId as string);
  } else if (typeof classId === "string") {
    query = query.eq("class_id", classId);
  } else {
    const { data: latest, error } = await db()
      .from("classes")
      .select("id")
      .eq("is_example", false)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return jsonError(500, "학급을 읽지 못했어요.");
    if (!latest) return jsonError(404, "학급을 찾지 못했어요.");
    query = query.eq("class_id", latest.id);
  }
  const { data: groups, error: readError } = await query;
  if (readError) return jsonError(500, "모둠을 읽지 못했어요.");
  if (!groups || groups.length === 0) return jsonError(409, "1단계가 열린 모둠이 없어요.");

  const now = new Date().toISOString();
  // 모둠마다 다음 자리를 먼저 정하고, 바꿀 모둠은 한꺼번에 고친다.
  const targets = groups
    .map((g) => ({ g, next: nextSurveyStep(surveyStepOf(g), action as SurveyAction) }))
    .filter(({ g, next }) => next !== surveyStepOf(g));
  const results = await Promise.all(
    targets.map(({ g, next }) => db().from("groups").update({ survey_step: next, updated_at: now }).eq("id", g.id)),
  );
  if (results.some((r) => r.error)) return jsonError(500, "주민 조사를 넘기지 못했어요.");
  const changed: { id: string; number: number; surveyStep: number }[] = targets.map(({ g, next }) => ({ id: g.id, number: g.number, surveyStep: next }));

  if (scope === "class" && changed.length > 0) {
    const last = changed[changed.length - 1].surveyStep;
    await db().from("classes").update({ survey_step: last }).eq("id", groups[0].class_id);
  }
  return Response.json({ ok: true, changed });
}
