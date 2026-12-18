// 교사 화면 전용: 시연에서 1모둠만 진행하므로, 2~4모둠을 1모둠의 교과·단계·활동 전후에 맞춰
// 각자 땅의 예시 장면(lib/seedState.ts)으로 "그려서만" 보여 준다. DB와 학생 화면은 바꾸지 않는다.
import { DEMO_GROUP_NUMBER, isSceneAfter } from "@/lib/survey";
import { seedGroup, type DemoLevel } from "@/lib/seedState";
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

// 1모둠이 지금 활동 전 장면인지 후 장면인지까지 알아야 같은 모습을 만든다.
export function mirrorLevel(lead: MirrorGroupRow, leadFacilityCount: number): DemoLevel {
  const requests = lead.state?.requests;
  const after = isSceneAfter(lead.open_stage, {
    requests: Array.isArray(requests) ? requests.length : 0,
    facilities: leadFacilityCount,
  });
  switch (lead.open_stage) {
    case 1:
      return typeof lead.state?.socialSubmittedAt === "string" ? "social" : "empty";
    case 2:
      return after ? "home" : "social";
    case 3:
      return after ? "tech" : "home";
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
export function mirrorGroup(group: MirrorGroupRow, lead: MirrorGroupRow, leadFacilityCount: number): MirroredGroup {
  const seed = seedGroup(group.terrain_id as TerrainId, mirrorLevel(lead, leadFacilityCount));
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
