// GET /api/teacher/overview: 최근 학급들과 모둠별 현재 단계(관찰판 최소판).
import { db } from "@/lib/db";
import { jsonError, requireTeacher } from "@/lib/serverAuth";
import { terrainEditRows } from "@/lib/terrainEdit";

export async function GET() {
  const denied = await requireTeacher();
  if (denied) return denied;

  const { data: classes, error } = await db()
    .from("classes")
    .select("id, code, created_at")
    .eq("is_example", false)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) return jsonError(500, "학급을 읽지 못했어요.");
  if (!classes || classes.length === 0) return Response.json({ classes: [] });

  const { data: groups, error: groupError } = await db()
    .from("groups")
    .select("id, class_id, number, terrain_id, open_stage, updated_at, terrain_edits:state->terrainEdits")
    .in("class_id", classes.map((c) => c.id))
    .order("number");
  if (groupError) return jsonError(500, "모둠을 읽지 못했어요.");

  return Response.json({
    classes: classes.map((c) => ({
      id: c.id,
      code: c.code,
      groups: (groups ?? [])
        .filter((g) => g.class_id === c.id)
        .map((g) => ({
          id: g.id,
          number: g.number,
          terrainId: g.terrain_id,
          openStage: g.open_stage,
          updatedAt: g.updated_at,
          terrainEdits: terrainEditRows((g as { terrain_edits?: unknown }).terrain_edits),
        })),
    })),
  });
}
