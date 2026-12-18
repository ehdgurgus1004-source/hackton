// POST /api/group/demo-step: 시연용. 1모둠 학생만 열린 교과 안에서 이전/다음으로 넘긴다.
// 사회(1단계)는 주민 조사 → 중심 문제 → 구역 나누기 장면(lib/seedState.ts의 예시 자료)으로 바꾼다. 가정(2)·기술(3)은 활동 전/후 예시 장면이다.
// 본문 { action: "next" | "prev" }. 교과(open_stage)는 바꾸지 못한다. 다른 모둠과 범위 밖은 거절한다.
import type { TerrainId } from "@/data/terrains";
import { db } from "@/lib/db";
import { applyDemoSurveyScene, applyGroupSeed } from "@/lib/seedDb";
import { jsonError, requireStudent } from "@/lib/serverAuth";
import { demoSceneStep, demoSurveyStep, isSceneAfter, surveyStepOf } from "@/lib/survey";

export async function POST(request: Request) {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group } = ctx;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  if (group.open_stage === 2 || group.open_stage === 3) {
    const placements = await db().from("placements").select("id", { count: "exact", head: true }).eq("group_id", group.id);
    const requests = group.state?.requests;
    const after = isSceneAfter(group.open_stage, {
      requests: Array.isArray(requests) ? requests.length : 0,
      facilities: placements.count ?? 0,
    });
    const scene = demoSceneStep({
      groupNumber: group.number,
      openStage: group.open_stage,
      readOnly: group.read_only,
      after,
      action: body.action,
    });
    if (!scene.ok) return jsonError(scene.status, scene.message);
    try {
      await applyGroupSeed(db(), group.id, group.terrain_id as TerrainId, scene.level, false, true);
    } catch (error) {
      console.error("[demo-step] scene failed", error);
      return jsonError(500, "장면을 바꾸지 못했어요.");
    }
    return Response.json({ ok: true, after: scene.after });
  }
  const check = demoSurveyStep({
    groupNumber: group.number,
    openStage: group.open_stage,
    readOnly: group.read_only,
    step: surveyStepOf(group),
    action: body.action,
  });
  if (!check.ok) return jsonError(check.status, check.message);

  if (check.step === 1 || check.step === 5 || check.step === 6) {
    try {
      await applyDemoSurveyScene(db(), group.id, group.terrain_id as TerrainId, check.step);
    } catch (error) {
      console.error("[demo-step] survey scene failed", error);
      return jsonError(500, "단계를 넘기지 못했어요.");
    }
    return Response.json({ ok: true, surveyStep: check.step });
  }

  const { error } = await db()
    .from("groups")
    .update({ survey_step: check.step, updated_at: new Date().toISOString() })
    .eq("id", group.id);
  if (error) return jsonError(500, "단계를 넘기지 못했어요.");
  return Response.json({ ok: true, surveyStep: check.step });
}
