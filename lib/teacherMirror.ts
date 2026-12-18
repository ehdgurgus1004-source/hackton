// 교사 화면 전용: 시연에서 1모둠만 진행하므로, 2~4모둠을 1모둠의 교과·단계·활동 전후에 맞춰
// 각자 땅의 예시 장면(lib/seedState.ts)으로 "그려서만" 보여 준다. DB와 학생 화면은 바꾸지 않는다.
import { DEMO_GROUP_NUMBER, demoSceneOf, isDemoSceneStage } from "@/lib/survey";
import { seedGroup, seedStageScene, type DemoLevel } from "@/lib/seedState";
import type { TerrainId } from "@/data/terrains";

export type MirrorGroupRow = {
  id: string;
  number: number;
  terrain_id: string;
  open_stage: number;
  survey_step?: number;
  read_only: boolean;
  state: Record<string, unknown> | null;
  updated_at: string;
};

// 1모둠의 교과에 맞는 단계 수준. 가정·기술은 장면 번호(demoScene)로 따로 맞춘다.
export function mirrorLevel(lead: MirrorGroupRow): DemoLevel {
  switch (lead.open_stage) {
    case 1:
      return typeof lead.state?.socialSubmittedAt === "string" ? "social" : "empty";
    case 2:
      return "social";
    case 3:
      return "home";
    default:
      return "empty";
  }
}
export function canMirror(group: MirrorGroupRow, lead: MirrorGroupRow | undefined): lead is MirrorGroupRow {
  return !!lead && lead.number === DEMO_GROUP_NUMBER && !lead.read_only && group.number !== DEMO_GROUP_NUMBER && !group.read_only;
}

export type MirroredGroup = {
  row: MirrorGroupRow;
  placements: { id: string; facility_id: string; x: number; y: number }[];
  snapshots: { stage: number; state: Record<string, unknown> }[];
};

// 사회 1단계는 1모둠이 제출하기 전까지 빈 상태로 두고 조사 단계(survey_step)만 따른다.
// 가정·기술은 1모둠의 장면 번호(state.demoScene)를 그대로 따라 각자 땅의 같은 장면을 그린다.
export function mirrorGroup(group: MirrorGroupRow, lead: MirrorGroupRow): MirroredGroup {
  const terrainId = group.terrain_id as TerrainId;
  const seed = isDemoSceneStage(lead.open_stage)
    ? seedStageScene(terrainId, lead.open_stage, demoSceneOf(lead.open_stage, lead.state))
    : { ...seedGroup(terrainId, mirrorLevel(lead)), openStage: lead.open_stage };
  return {
    row: {
      ...group,
      open_stage: lead.open_stage,
      survey_step: lead.survey_step ?? 0,
      state: seed.state,
      updated_at: lead.updated_at,
    },
    placements: seed.facilities.map((f) => ({ id: f.id, facility_id: f.type, x: f.x, y: f.y })),
    snapshots: seed.snapshots.map((s) => ({ stage: s.stage, state: s.state as Record<string, unknown> })),
  };
}