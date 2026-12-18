// POST /api/group/placements: 배치 하나 단위로 더하기(add), 옮기기(move), 지우기(remove).
// 같은 칸 충돌은 DB의 (group_id, x, y) 유일 조건이 마지막으로 막는다. 3단계가 열렸을 때는 모두, 2단계가 열렸을 때는 가정 단계 시설의 더하기와 옮기기·지우기만 받는다.
import { TERRAINS, type TerrainId } from "@/data/terrains";
import { db } from "@/lib/db";
import { jsonError, requireStudent } from "@/lib/serverAuth";
import type { PlacedFacility, TerrainEdits } from "@/lib/rules";
import { canWritePlacement } from "@/lib/placementAccess";
import { checkPlacement } from "@/lib/sync";

const UNIQUE_VIOLATION = "23505";
const CONFLICT = "다른 친구가 방금 그 칸에 시설을 놓았어요.";

export async function POST(request: Request) {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group, session } = ctx;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  if (group.read_only) return jsonError(403, "이 모둠은 읽기만 할 수 있어요.");
  if (!(group.terrain_id in TERRAINS)) return jsonError(500, "지형 정보가 올바르지 않아요.");
  const terrainId = group.terrain_id as TerrainId;

  const id = body.id;
  if (typeof id !== "string") return jsonError(400, "배치 정보가 올바르지 않아요.");
  if (body.op !== "add" && body.op !== "move" && body.op !== "remove") {
    return jsonError(400, "배치 정보가 올바르지 않아요.");
  }
  if (!canWritePlacement(group.open_stage, body.op, typeof body.type === "string" ? body.type : undefined)) {
    return jsonError(403, "선생님이 아직 열지 않은 단계예요.", { openStage: group.open_stage });
  }

  if (body.op === "remove") {
    const { error } = await db().from("placements").delete().eq("group_id", group.id).eq("id", id);
    if (error) return jsonError(500, "지우지 못했어요.");
    return Response.json({ ok: true });
  }
  if (body.op !== "add" && body.op !== "move") return jsonError(400, "배치 정보가 올바르지 않아요.");
  const moving = body.op === "move";

  const { data: rows, error: readError } = await db()
    .from("placements")
    .select("id, facility_id, x, y")
    .eq("group_id", group.id);
  if (readError) return jsonError(500, "배치를 읽지 못했어요.");
  const existing = (rows ?? []).map((p) => ({ id: p.id, type: p.facility_id, x: p.x, y: p.y })) as PlacedFacility[];

  const input = { id, type: String(body.type), x: Number(body.x), y: Number(body.y) };
  const check = checkPlacement(terrainId, existing, input, moving, group.state?.terrainEdits as TerrainEdits | undefined);
  if (!check.ok) return jsonError(check.reason === "bad_input" ? 400 : 409, check.message, { reason: check.reason });

  const now = new Date().toISOString();
  // 배치 저장과 모둠 시각 갱신을 동시에 보내 기다리는 시간을 줄인다.
  const touch = db().from("groups").update({ updated_at: now }).eq("id", group.id);
  const write = moving
    ? db()
        .from("placements")
        .update({ x: input.x, y: input.y, updated_by: session.clientId, updated_at: now })
        .eq("group_id", group.id)
        .eq("id", id)
    : db()
        .from("placements")
        .insert({ id, group_id: group.id, facility_id: input.type, x: input.x, y: input.y, updated_by: session.clientId });
  const [{ error }] = await Promise.all([write, touch]);
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return jsonError(409, CONFLICT, { reason: "occupied" });
    return jsonError(500, "저장하지 못했어요.");
  }
  return Response.json({ ok: true });
}
