// GET /api/examples: 읽기 전용 예시 모둠 3개(학급 코드 EXAMPL)의 세 장면. 로그인 없이 읽는다.
// DB에 심어 둔 장면을 읽고, DB가 없거나 아직 안 심었으면 같은 자료(data/seeds.ts)에서 바로 만든다.
import type { TerrainId } from "@/data/terrains";
import { db, isDbConfigured } from "@/lib/db";
import { EXAMPLE_CLASS_CODE } from "@/lib/seedDb";
import { seedScenes, type SceneState } from "@/lib/seedState";

type ExampleGroup = { number: number; terrainId: TerrainId; scenes: Record<number, SceneState> };

const READ_ONLY_ORDER: { number: number; terrainId: TerrainId }[] = [
  { number: 1, terrainId: "pyeongchang" },
  { number: 3, terrainId: "sinan" },
  { number: 4, terrainId: "gangneung" },
];

function fromSeeds(): ExampleGroup[] {
  return READ_ONLY_ORDER.map((g) => ({ ...g, scenes: seedScenes(g.terrainId) }));
}

async function fromDb(): Promise<ExampleGroup[] | null> {
  const { data: cls } = await db().from("classes").select("id").eq("code", EXAMPLE_CLASS_CODE).eq("is_example", true).maybeSingle();
  if (!cls) return null;
  const { data: groups } = await db()
    .from("groups")
    .select("id, number, terrain_id")
    .eq("class_id", cls.id)
    .eq("read_only", true)
    .order("number");
  if (!groups || groups.length === 0) return null;
  const { data: snaps } = await db().from("snapshots").select("group_id, stage, state").in("group_id", groups.map((g) => g.id));
  const result: ExampleGroup[] = groups.map((g) => ({
    number: g.number,
    terrainId: g.terrain_id as TerrainId,
    scenes: Object.fromEntries((snaps ?? []).filter((s) => s.group_id === g.id).map((s) => [s.stage, s.state as SceneState])),
  }));
  return result.every((g) => g.scenes[1] && g.scenes[2] && g.scenes[3]) ? result : null;
}

export async function GET() {
  let groups: ExampleGroup[] | null = null;
  if (isDbConfigured()) {
    try {
      groups = await fromDb();
    } catch (error) {
      console.error("[examples] read failed", error);
    }
  }
  return Response.json({ code: EXAMPLE_CLASS_CODE, source: groups ? "db" : "seed", groups: groups ?? fromSeeds() });
}
