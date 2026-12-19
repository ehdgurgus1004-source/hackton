// 예시 자료를 DB에 심고, 시연 모둠을 되돌린다. 서버(라우트, scripts/seed.ts)에서만 부른다.
// 예시 학급은 classes.is_example = true, expires_at = null로 구분한다(스키마는 바꾸지 않는다).
// classes.code는 영문 대문자·숫자 6자리만 되므로 설계서의 EXAMPLE 대신 EXAMPL을 쓴다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_GROUP_TERRAIN, type TerrainId } from "@/data/terrains";
import { seedGroup, seedStageScene, seedSurveyMarks, seedSurveyScene, type DemoLevel, type GroupSeed } from "@/lib/seedState";

export const EXAMPLE_CLASS_CODE = "EXAMPL";
export const DEMO_TERRAIN: TerrainId = "gimpo";

const GROUP_TABLES = ["placements", "snapshots", "messages", "requests", "decisions", "comments", "proposals", "survey_marks"] as const;

function fail(step: string, error: { message: string }): never {
  throw new Error(`${step}: ${error.message}`);
}

export async function findExampleClass(client: SupabaseClient): Promise<{ id: string } | null> {
  const { data, error } = await client
    .from("classes")
    .select("id")
    .eq("code", EXAMPLE_CLASS_CODE)
    .eq("is_example", true)
    .maybeSingle();
  if (error) fail("예시 학급 읽기", error);
  return data;
}

export async function findDemoGroup(client: SupabaseClient): Promise<{ id: string; open_stage: number } | null> {
  const cls = await findExampleClass(client);
  if (!cls) return null;
  const { data, error } = await client
    .from("groups")
    .select("id, open_stage")
    .eq("class_id", cls.id)
    .eq("terrain_id", DEMO_TERRAIN)
    .maybeSingle();
  if (error) fail("시연 모둠 읽기", error);
  return data;
}

type RowsSeed = { facilities: GroupSeed["facilities"]; snapshots: GroupSeed["snapshots"] };

// 모둠의 시설, 장면, 대화, 코멘트를 지우고 seed의 장면과 시설을 넣는다.
async function replaceGroupRows(client: SupabaseClient, groupId: string, seed: RowsSeed): Promise<void> {
  // 표끼리는 서로 기대지 않으므로 한꺼번에 지우고, 다 지운 뒤 장면과 시설을 한꺼번에 넣는다.
  const deleted = await Promise.all(GROUP_TABLES.map((table) => client.from(table).delete().eq("group_id", groupId)));
  deleted.forEach(({ error }, i) => {
    if (error) fail(`${GROUP_TABLES[i]} 지우기`, error);
  });
  const [snapshots, placements] = await Promise.all([
    seed.snapshots.length > 0
      ? client.from("snapshots").insert(seed.snapshots.map((s) => ({ group_id: groupId, stage: s.stage, state: s.state })))
      : null,
    seed.facilities.length > 0
      ? client
          .from("placements")
          .insert(seed.facilities.map((f) => ({ id: f.id, group_id: groupId, facility_id: f.type, x: f.x, y: f.y, updated_by: "seed" })))
      : null,
  ]);
  if (snapshots?.error) fail("장면 넣기", snapshots.error);
  if (placements?.error) fail("시설 넣기", placements.error);
}

// 시연용 가정(2)·기술(3) 장면을 넣는다. 교과(open_stage)와 읽기 전용 여부는 그대로 두고, 장면 번호는 state.demoScene에 남긴다.
export async function applyDemoStageScene(client: SupabaseClient, groupId: string, terrainId: TerrainId, openStage: 2 | 3, scene: number): Promise<void> {
  const seed = seedStageScene(terrainId, openStage, scene);
  await replaceGroupRows(client, groupId, seed);
  const { error } = await client
    .from("groups")
    .update({ state: seed.state, survey_step: 0, updated_at: new Date().toISOString() })
    .eq("id", groupId);
  if (error) fail("장면 바꾸기", error);
}
// 모둠 하나를 그 상태로 만든다. 모둠의 시설, 장면, 대화, 코멘트는 먼저 지운다.
// keepOpenStage가 true면 교사가 연 교과(open_stage)는 그대로 둔다.
export async function applyGroupSeed(
  client: SupabaseClient,
  groupId: string,
  terrainId: TerrainId,
  level: DemoLevel,
  readOnly: boolean,
  keepOpenStage = false,
): Promise<void> {
  const seed = seedGroup(terrainId, level);
  await replaceGroupRows(client, groupId, seed);
  const { error } = await client
    .from("groups")
    .update({
      state: seed.state,
      ...(keepOpenStage ? {} : { open_stage: seed.openStage }),
      survey_step: 0,
      read_only: readOnly,
      updated_at: new Date().toISOString(),
    })
    .eq("id", groupId);
  if (error) fail("모둠 상태 바꾸기", error);
}

// 시연용 사회 장면(survey_step 1, 5, 6)을 예시 자료로 채운다. 주민 조사 점과 모둠 state만 바꾼다.
export async function applyDemoSurveyScene(client: SupabaseClient, groupId: string, terrainId: TerrainId, step: number): Promise<void> {
  const scene = seedSurveyScene(terrainId, step);
  const { error: clearError } = await client.from("survey_marks").delete().eq("group_id", groupId);
  if (clearError) fail("survey_marks 지우기", clearError);
  if (scene.marks) {
    const rows = seedSurveyMarks(terrainId, `ex-${groupId}`).map((m) => ({
      id: m.id,
      group_id: groupId,
      resident_no: m.residentNo,
      seat: m.seat,
      x: m.x,
      y: m.y,
      memo: m.memo,
    }));
    const { error } = await client.from("survey_marks").insert(rows);
    if (error) fail("주민 조사 점 넣기", error);
  }
  const { error } = await client
    .from("groups")
    .update({ state: scene.state, survey_step: step, updated_at: new Date().toISOString() })
    .eq("id", groupId);
  if (error) fail("사회 장면 바꾸기", error);
}

export type SeedResult = { code: string; classId: string; groups: { number: number; terrainId: TerrainId }[] };

// 예시 학급과 모둠 4개를 만들거나 고쳐 둔다. 몇 번을 눌러도 같은 결과다.
// 읽기 전용 3개는 늘 기술 끝으로 다시 쓰고, 시연 모둠은 처음 만들 때만 빈 땅으로 둔다.
export async function seedExamples(client: SupabaseClient): Promise<SeedResult> {
  let cls = await findExampleClass(client);
  if (cls) {
    const { error } = await client.from("classes").update({ expires_at: null }).eq("id", cls.id);
    if (error) fail("예시 학급 고치기", error);
  } else {
    const { data, error } = await client
      .from("classes")
      .insert({ code: EXAMPLE_CLASS_CODE, is_example: true, expires_at: null })
      .select("id")
      .single();
    if (error) fail("예시 학급 만들기", error);
    cls = data;
  }
  const classId = cls!.id;

  const { data: existing, error: readError } = await client.from("groups").select("id, number").eq("class_id", classId);
  if (readError) fail("모둠 읽기", readError);

  const groups: SeedResult["groups"] = [];
  for (const number of [1, 2, 3, 4]) {
    const terrainId = DEFAULT_GROUP_TERRAIN[number];
    let row = existing?.find((g) => g.number === number);
    const created = !row;
    if (!row) {
      const { data, error } = await client
        .from("groups")
        .insert({ class_id: classId, number, terrain_id: terrainId })
        .select("id, number")
        .single();
      if (error) fail("모둠 만들기", error);
      row = data;
    } else {
      const { error } = await client.from("groups").update({ terrain_id: terrainId }).eq("id", row.id);
      if (error) fail("모둠 고치기", error);
    }
    if (terrainId === DEMO_TERRAIN) {
      if (created) await applyGroupSeed(client, row!.id, terrainId, "empty", false);
    } else {
      await applyGroupSeed(client, row!.id, terrainId, "tech", true);
    }
    groups.push({ number, terrainId });
  }
  return { code: EXAMPLE_CLASS_CODE, classId, groups };
}

export async function resetDemoGroup(client: SupabaseClient, level: DemoLevel): Promise<{ groupId: string } | null> {
  const group = await findDemoGroup(client);
  if (!group) return null;
  await applyGroupSeed(client, group.id, DEMO_TERRAIN, level, false);
  return { groupId: group.id };
}
