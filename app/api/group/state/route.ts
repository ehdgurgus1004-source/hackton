// PUT /api/group/state: 바뀐 키만 받아서 합친다. 지금 열린 단계의 키만 저장한다.
import { db } from "@/lib/db";
import type { TerrainId } from "@/data/terrains";
import { mapSize } from "@/lib/map";
import { jsonError, requireStudent } from "@/lib/serverAuth";
import { checkStatePatchValues, checkSurveyStatePatch, splitStatePatch } from "@/lib/sync";
import { surveyStepOf } from "@/lib/survey";

const MAX_BYTES = 200_000;

export async function PUT(request: Request) {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group } = ctx;

  let patch: unknown;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return jsonError(413, "내용이 너무 길어요.");
    patch = (JSON.parse(raw) as { patch?: unknown }).patch;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return jsonError(400, "저장할 내용이 없어요.");
  if (group.read_only) return jsonError(403, "이 모둠은 읽기만 할 수 있어요.");

  const { allowed, rejected } = splitStatePatch(patch as Record<string, unknown>, group.open_stage, group.state);
  if (rejected.length > 0) {
    return jsonError(403, "선생님이 아직 열지 않은 단계예요.", { rejected, openStage: group.open_stage });
  }
  if (Object.keys(allowed).length === 0) return Response.json({ ok: true });
  const surveyCheck = checkSurveyStatePatch(surveyStepOf(group), allowed, mapSize(group.terrain_id as TerrainId));
  if (!surveyCheck.ok) return jsonError(403, surveyCheck.message, { surveyStep: surveyStepOf(group) });
  const valid = checkStatePatchValues(group.terrain_id as TerrainId, allowed);
  if (!valid.ok) return jsonError(422, valid.message);

  const { error } = await db().rpc("merge_group_state", { p_group: group.id, p_patch: allowed });
  if (error) return jsonError(500, "저장하지 못했어요.");
  return Response.json({ ok: true });
}
