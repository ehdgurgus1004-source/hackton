// 교사 화면 서버 공용: 모둠 한 줄을 관찰판·모둠 화면에 보일 모양으로 바꾼다.
import { getResidents } from "@/data/residents";
import type { TerrainId } from "@/data/terrains";
import { db } from "@/lib/db";
import type { Landuse, PlacedFacility, TerrainEdits } from "@/lib/rules";
import { isFacilityId } from "@/lib/sync";
import { groupAlerts, groupStats, surveyBoard, type GroupStats, type SurveyBoard, type TeacherAlert } from "@/lib/teacher";
import { markView, surveyStepOf, type SurveyMark, type SurveyMarkRow } from "@/lib/survey";
import { terrainEditRows, type TerrainEditRow } from "@/lib/terrainEdit";
import { normalizeEvaluation, type Evaluation } from "@/lib/evaluation";

export type TeacherGroupRow = {
  id: string;
  class_id: string;
  number: number;
  terrain_id: string;
  open_stage: number;
  survey_step?: number;
  read_only: boolean;
  state: Record<string, unknown> | null;
  updated_at: string;
};

export type TeacherGroupView = {
  id: string;
  classId: string;
  number: number;
  terrainId: TerrainId;
  openStage: number;
  surveyStep: number;
  survey: SurveyBoard;
  readOnly: boolean;
  lastActivity: string;
  facilities: PlacedFacility[];
  landuse: Landuse;
  terrainEdits: TerrainEdits;
  terrainEditList: TerrainEditRow[];
  evaluation: Evaluation;
  stats: GroupStats;
  alerts: TeacherAlert[];
  unreadComments: number;
  recorderUsed: { evidence: boolean; map: boolean };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readTeacherGroup(id: string): Promise<{ group: TeacherGroupRow; isExample: boolean } | Response> {
  if (!UUID.test(id)) return Response.json({ error: "모둠을 찾지 못했어요." }, { status: 404 });
  const { data, error } = await db()
    .from("groups")
    .select("id, class_id, number, terrain_id, open_stage, survey_step, read_only, state, updated_at, classes(is_example)")
    .eq("id", id)
    .maybeSingle();
  if (error) return Response.json({ error: "모둠을 읽지 못했어요." }, { status: 500 });
  if (!data) return Response.json({ error: "모둠을 찾지 못했어요." }, { status: 404 });
  const cls = (data as { classes?: { is_example?: boolean } | { is_example?: boolean }[] | null }).classes;
  const isExample = Array.isArray(cls) ? !!cls[0]?.is_example : !!cls?.is_example;
  return { group: data as unknown as TeacherGroupRow, isExample };
}

type PlacementRow = { group_id: string; id: string; facility_id: string; x: number; y: number; updated_at: string };

export async function readPlacements(groupIds: string[]): Promise<PlacementRow[] | null> {
  if (groupIds.length === 0) return [];
  const { data, error } = await db()
    .from("placements")
    .select("group_id, id, facility_id, x, y, updated_at")
    .in("group_id", groupIds);
  return error ? null : ((data ?? []) as PlacementRow[]);
}

export type TeacherSurveyMark = SurveyMark & { groupId: string };

export async function readSurveyMarks(groupIds: string[]): Promise<TeacherSurveyMark[] | null> {
  if (groupIds.length === 0) return [];
  const { data, error } = await db()
    .from("survey_marks")
    .select("id, group_id, resident_no, seat, x, y, memo")
    .in("group_id", groupIds)
    .order("created_at");
  if (error) return null;
  return ((data ?? []) as (SurveyMarkRow & { group_id: string })[]).map((r) => ({ ...markView(r), groupId: r.group_id }));
}

export async function readUnreadCounts(groupIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (groupIds.length === 0) return counts;
  const { data } = await db().from("comments").select("group_id").in("group_id", groupIds).is("read_at", null);
  for (const c of data ?? []) counts.set(c.group_id as string, (counts.get(c.group_id as string) ?? 0) + 1);
  return counts;
}

export function groupView(g: TeacherGroupRow, placements: PlacementRow[], unread: number, surveyMarks: TeacherSurveyMark[] = []): TeacherGroupView {
  const terrainId = g.terrain_id as TerrainId;
  const state = g.state ?? {};
  const surveyStep = surveyStepOf(g);
  const mine = placements.filter((p) => p.group_id === g.id);
  const facilities = mine
    .filter((p) => isFacilityId(p.facility_id))
    .map((p) => ({ id: p.id, type: p.facility_id as PlacedFacility["type"], x: p.x, y: p.y }));
  const lastActivity = mine.reduce((last, p) => (p.updated_at > last ? p.updated_at : last), g.updated_at);
  const recorder = (state.recorder && typeof state.recorder === "object" ? state.recorder : {}) as Record<string, unknown>;
  return {
    id: g.id,
    classId: g.class_id,
    number: g.number,
    terrainId,
    openStage: g.open_stage,
    surveyStep,
    survey: surveyBoard(surveyStep, terrainId, surveyMarks.filter((m) => m.groupId === g.id)),
    readOnly: g.read_only,
    lastActivity,
    facilities,
    landuse: (state.landuse && typeof state.landuse === "object" ? state.landuse : {}) as Landuse,
    terrainEdits: (state.terrainEdits && typeof state.terrainEdits === "object" ? state.terrainEdits : {}) as TerrainEdits,
    terrainEditList: terrainEditRows(state.terrainEdits),
    evaluation: normalizeEvaluation(state.evaluation),
    stats: groupStats(state, terrainId, getResidents(terrainId), facilities),
    alerts: groupAlerts(state, terrainId),
    unreadComments: unread,
    recorderUsed: { evidence: !!recorder.evidence, map: !!recorder.map },
  };
}
