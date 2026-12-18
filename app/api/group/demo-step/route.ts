// POST /api/group/demo-step: 시연용. 1모둠 학생만 열린 교과 안에서 이전/다음으로 넘긴다.
// 사회(1단계)는 주민 조사 → 중심 문제 → 구역 나누기 장면(lib/seedState.ts의 예시 자료)으로 바꾼다. 가정(2)은 3장면, 기술(3)은 4장면이고 장면 번호는 state.demoScene에 저장한다. 읽기 전용 학급에서도 시연 장면은 바꿀 수 있다.
// 본문 { action: "next" | "prev" }. 교과(open_stage)는 바꾸지 못한다. 다른 모둠과 범위 밖은 거절한다.
import type { TerrainId } from "@/data/terrains";
import { db } from "@/lib/db";
import { applyDemoStageScene, applyDemoSurveyScene } from "@/lib/seedDb";
import { jsonError, requireStudent } from "@/lib/serverAuth";
import { demoSceneOf, demoSceneStep, demoSurveyStep, isDemoSceneStage, surveyStepOf } from "@/lib/survey";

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
  if (isDemoSceneStage(group.open_stage)) {
    const scene = demoSceneStep({
      groupNumber: group.number,
      openStage: group.open_stage,
      scene: demoSceneOf(group.open_stage, group.state),
      action: body.action,
    });
    if (!scene.ok) return jsonError(scene.status, scene.message);
    try {
      await applyDemoStageScene(db(), group.id, group.terrain_id as TerrainId, group.open_stage, scene.scene);
    } catch (error) {
      console.error("[demo-step] scene failed", error);
      return jsonError(500, "장면을 바꾸지 못했어요.");
    }
    return Response.json({ ok: true, scene: scene.scene });
  }
  const check = demoSurveyStep({
    groupNumber: group.number,
    openStage: group.open_stage,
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
