// POST /api/group/survey-marks: 주민 조사의 점 더하기(add), 고치기(update), 지우기(remove). AI는 부르지 않는다.
// 모둠의 열린 단계가 1이고 survey_step이 점의 resident_no와 같을 때만 받는다. 이름은 받지 않고 자리 번호(seat)만 남긴다.
import { TERRAINS, type TerrainId } from "@/data/terrains";
import { db } from "@/lib/db";
import { jsonError, requireStudent } from "@/lib/serverAuth";
import { canMarkSurvey, surveyStepOf, type SurveyMarkOp } from "@/lib/survey";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const UNIQUE_VIOLATION = "23505";
const STATUS = { readonly: 403, stage: 403, turn: 403, water: 403, range: 400, memo: 400, limit: 409 } as const;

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
  const op = body.op as SurveyMarkOp;
  if (op !== "add" && op !== "update" && op !== "remove") return jsonError(400, "점 정보가 올바르지 않아요.");
  if (typeof body.id !== "string" || !ID_PATTERN.test(body.id)) return jsonError(400, "점 정보가 올바르지 않아요.");
  if (!(group.terrain_id in TERRAINS)) return jsonError(500, "지형 정보가 올바르지 않아요.");
  const id = body.id;
  const residentNo = Number(body.residentNo);
  const seat = Number(body.seat);
  const x = Number(body.x);
  const y = Number(body.y);
  const memo = body.memo === undefined || body.memo === null ? "" : body.memo;
  if (typeof memo !== "string") return jsonError(400, "점 정보가 올바르지 않아요.");
  if (!Number.isInteger(residentNo)) return jsonError(400, "점 정보가 올바르지 않아요.");
  if (op !== "remove" && (!Number.isInteger(seat) || seat < 1 || seat > 4)) return jsonError(400, "자리 번호를 확인해 주세요.");

  const { data: rows, error: readError } = await db()
    .from("survey_marks")
    .select("id, resident_no")
    .eq("group_id", group.id)
    .eq("resident_no", residentNo);
  if (readError) return jsonError(500, "점을 읽지 못했어요.");
  const mine = rows ?? [];
  const existing = mine.find((m) => m.id === id);

  const check = canMarkSurvey({
    openStage: group.open_stage,
    readOnly: group.read_only,
    step: surveyStepOf(group),
    residentNo,
    terrainId: group.terrain_id as TerrainId,
    x,
    y,
    memo,
    countForResident: mine.filter((m) => m.id !== id).length,
    op,
  });
  if (!check.ok) return jsonError(STATUS[check.reason], check.message, { reason: check.reason });

  if (op === "add") {
    const { error } = await db().from("survey_marks").insert({ id, group_id: group.id, resident_no: residentNo, seat, x, y, memo });
    if (error) {
      if (error.code === UNIQUE_VIOLATION) return jsonError(409, "이미 있는 점이에요.", { reason: "exists" });
      return jsonError(500, "저장하지 못했어요.");
    }
  } else {
    if (!existing) return jsonError(404, "그 점을 찾지 못했어요.");
    const { error } =
      op === "update"
        ? await db()
            .from("survey_marks")
            .update({ x, y, memo, updated_at: new Date().toISOString() })
            .eq("group_id", group.id)
            .eq("id", id)
            .eq("resident_no", residentNo)
        : await db().from("survey_marks").delete().eq("group_id", group.id).eq("id", id).eq("resident_no", residentNo);
    if (error) return jsonError(500, "저장하지 못했어요.");
  }
  await db().from("groups").update({ updated_at: new Date().toISOString() }).eq("id", group.id);
  return Response.json({ ok: true });
}
