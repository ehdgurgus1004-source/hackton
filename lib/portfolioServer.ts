// 포트폴리오 자료를 읽어 학생 화면과 교사 화면에 보낼 꼴로 모은다(서버 전용).
// 1모둠은 내지 않은 장면도 평창 예시 자료로 채운다(lib/portfolioDemo.ts). 채운 곳은 sample로 알린다.
import { db } from "@/lib/db";
import { stripInterviewText, surveyPortfolio } from "@/lib/portfolio";
import { fillDemoPortfolio } from "@/lib/portfolioDemo";
import { markView } from "@/lib/survey";
import { conversationRows, surveyTalkRows } from "@/lib/teacher";
import type { TerrainId } from "@/data/terrains";

type GroupLike = { id: string; class_id: string; number: number; terrain_id: string; state: Record<string, unknown> | null };

// withPrompts: 교사용. 학생이 AI에게 쓴 글(저장된 것만)을 함께 보낸다.
export async function readPortfolio(group: GroupLike, withPrompts: boolean): Promise<Record<string, unknown> | null> {
  const [placements, snapshots, cls, marks] = await Promise.all([
    db().from("placements").select("id, facility_id, x, y").eq("group_id", group.id),
    db().from("snapshots").select("stage, state").eq("group_id", group.id),
    db().from("classes").select("code").eq("id", group.class_id).maybeSingle(),
    db().from("survey_marks").select("id, resident_no, seat, x, y, memo").eq("group_id", group.id).order("created_at"),
  ]);
  if (placements.error || snapshots.error) return null;

  const scenes: Record<number, Record<string, unknown>> = {};
  for (const s of snapshots.data ?? []) scenes[s.stage] = stripInterviewText(s.state);
  const survey = surveyPortfolio((marks.data ?? []).map(markView), group.state?.centralProblem);
  const terrainId = group.terrain_id as TerrainId;
  const filled = fillDemoPortfolio({
    groupNumber: group.number,
    terrainId,
    scenes,
    surveyMarks: survey?.surveyMarks ?? null,
    centralProblem: survey?.centralProblem ?? null,
  });
  const state = group.state ?? {};

  return {
    classCode: cls.data?.code ?? "",
    groupNumber: group.number,
    terrainId,
    state: stripInterviewText(state),
    facilities: (placements.data ?? []).map((p) => ({ id: p.id, type: p.facility_id, x: p.x, y: p.y })),
    scenes: filled.scenes,
    // 조사를 안 한 모둠은 null
    surveyMarks: filled.surveyMarks,
    centralProblem: filled.centralProblem,
    sample: filled.sample,
    ...(withPrompts ? { prompts: [...surveyTalkRows(state, terrainId), ...conversationRows(state)] } : {}),
  };
}
