// GET /api/group: 내 모둠의 지금 열린 단계, state, 배치.
import { db } from "@/lib/db";
import { jsonError, requireStudent } from "@/lib/serverAuth";

export async function GET() {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group } = ctx;
  const { data, error } = await db().from("placements").select("id, facility_id, x, y").eq("group_id", group.id);
  if (error) return jsonError(500, "배치를 읽지 못했어요.");
  return Response.json({
    openStage: group.open_stage,
    readOnly: group.read_only,
    terrainId: group.terrain_id,
    state: group.state,
    facilities: (data ?? []).map((p) => ({ id: p.id, type: p.facility_id, x: p.x, y: p.y })),
  });
}
