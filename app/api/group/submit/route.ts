// POST /api/group/submit: 지금 열린 단계의 장면을 저장한다. 같은 단계를 다시 제출하면 덮어쓴다.
import { db } from "@/lib/db";
import { jsonError, requireStudent } from "@/lib/serverAuth";
import { mapSize } from "@/lib/map";
import type { TerrainId } from "@/data/terrains";
import { canWriteStage } from "@/lib/sync";
import { canSubmitSurvey, surveyStepOf } from "@/lib/survey";

export async function POST(request: Request) {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group } = ctx;

  let body: { stage?: unknown; state?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  if (group.read_only) return jsonError(403, "이 모둠은 읽기만 할 수 있어요.");
  if (typeof body.stage !== "number" || !canWriteStage(group.open_stage, body.stage)) {
    return jsonError(403, "선생님이 아직 열지 않은 단계예요.", { openStage: group.open_stage });
  }
  if (!body.state || typeof body.state !== "object" || Array.isArray(body.state)) {
    return jsonError(400, "저장할 내용이 없어요.");
  }
  if (body.stage === 1) {
    const sent = (body.state as Record<string, unknown>).centralProblem;
    const survey = canSubmitSurvey(surveyStepOf(group), sent ?? group.state?.centralProblem, mapSize(group.terrain_id as TerrainId));
    if (!survey.ok) return jsonError(422, survey.message);
  }
  const { error } = await db()
    .from("snapshots")
    .upsert({ group_id: group.id, stage: body.stage, state: body.state }, { onConflict: "group_id,stage" });
  if (error) return jsonError(500, "저장하지 못했어요.");
  return Response.json({ ok: true });
}
