// 포트폴리오(14장)와 /examples가 함께 쓰는 순수 함수. 서버 라우트에서 받은 모둠 자료를 화면에 보일 꼴로 바꾼다.
import { FACILITY_BY_ID, HOME_STAGE_FACILITIES } from "@/data/facilities";
import { RESIDENT_BY_ID, getResidents } from "@/data/residents";
import type { TerrainId } from "@/data/terrains";
import { evaluationFacts } from "@/lib/evaluation";
import { getTerrainGrid } from "@/lib/map";
import { requestStatus, type NotebookRequest, type PlacedFacility, type RequestStatus } from "@/lib/rules";
import type { Problem } from "@/lib/social";
import type { Decision, GroupState, InterviewMessage } from "@/lib/store";
import { parseCentralProblem, type CentralProblem, type SurveyMark } from "@/lib/survey";
import { applyTerrainEdits, terrainEditRows, type TerrainEditRow } from "@/lib/terrainEdit";

export type PortfolioState = Partial<GroupState>;

// 1모둠 시연에서 예시 자료로 채운 곳(lib/portfolioDemo.ts). 화면이 '예시 자료예요'를 작게 알리는 데 쓴다.
export type SampleFlags = { survey: boolean; scenes: Record<1 | 2 | 3, boolean>; evaluation: boolean };
export const NO_SAMPLE: SampleFlags = { survey: false, scenes: { 1: false, 2: false, 3: false }, evaluation: false };

export const VERDICT_LABEL = { correct: "맞음", wrong: "틀림", unsure: "확인 필요" } as const;
export const STATUS_LABEL: Record<RequestStatus, string> = { met: "지켜짐", pending: "아직", broken: "어긋남" };

// 인터뷰 대화 원문(text)은 포트폴리오에 넣지 않는다. 판정이 붙은 줄만 남기고 말은 비운다.
export function stripInterviewText(state: unknown): Record<string, unknown> {
  if (!state || typeof state !== "object" || Array.isArray(state)) return {};
  const copy = { ...(state as Record<string, unknown>) };
  if (Array.isArray(copy.interview)) {
    copy.interview = (copy.interview as Partial<InterviewMessage>[])
      .filter((m) => m && m.verdict)
      .map((m) => ({ id: m.id, residentId: m.residentId, role: m.role, verdict: m.verdict, text: "" }));
  }
  return copy;
}

export function problemCells(problems: Problem[] | undefined): { x: number; y: number; label: string }[] {
  return (problems ?? []).map((p, i) => ({ x: p.x, y: p.y, label: String(i + 1) }));
}

export type VerdictSummary = {
  counts: Record<"correct" | "wrong" | "unsure", number>;
  items: { kind: keyof typeof VERDICT_LABEL; label: string; who: string; basis: string }[];
};

export function verdictSummary(interview: InterviewMessage[] | undefined): VerdictSummary {
  const counts = { correct: 0, wrong: 0, unsure: 0 };
  const items: VerdictSummary["items"] = [];
  for (const m of interview ?? []) {
    const kind = m.verdict?.kind;
    if (kind !== "correct" && kind !== "wrong" && kind !== "unsure") continue;
    counts[kind]++;
    items.push({ kind, label: VERDICT_LABEL[kind], who: RESIDENT_BY_ID[m.residentId]?.name ?? "주민", basis: m.verdict?.basis ?? "" });
  }
  return { counts, items };
}

export type RequestRow = {
  id: string;
  who: string;
  text: string;
  reason: string;
  status: RequestStatus;
  statusLabel: string;
  evidence: string;
};

export function requestRows(
  terrainId: TerrainId,
  requests: NotebookRequest[] | undefined,
  facilities: PlacedFacility[],
  selfCheck: Record<string, string> | undefined,
): RequestRow[] {
  const residents = getResidents(terrainId);
  return (requests ?? []).map((r) => {
    const status = requestStatus(r, residents, facilities);
    const rel = r.relation === "within" ? `${r.distance}칸 안에` : `${r.distance}칸보다 멀리`;
    return {
      id: r.id,
      who: RESIDENT_BY_ID[r.residentId]?.name ?? r.residentId,
      text: `집에서 ${rel} ${FACILITY_BY_ID[r.facilityId]?.name ?? r.facilityId}`,
      reason: r.reason,
      status,
      statusLabel: STATUS_LABEL[status],
      evidence: selfCheck?.[r.id] ?? "",
    };
  });
}

export function facilityCounts(facilities: PlacedFacility[]): { type: string; name: string; emoji: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const f of facilities) counts.set(f.type, (counts.get(f.type) ?? 0) + 1);
  return [...counts].map(([type, count]) => ({
    type,
    name: FACILITY_BY_ID[type as keyof typeof FACILITY_BY_ID]?.name ?? type,
    emoji: FACILITY_BY_ID[type as keyof typeof FACILITY_BY_ID]?.emoji ?? "",
    count,
  }));
}

export function decisionRows(decisions: Decision[] | undefined): { action: string; facility: string; where: string; reason: string }[] {
  return (decisions ?? []).map((d) => ({
    action: d.action === "fix" ? "고침" : "둠",
    facility: FACILITY_BY_ID[d.facilityId]?.name ?? d.facilityId,
    where: d.x >= 0 ? `(${d.x}, ${d.y})` : "",
    reason: d.reason,
  }));
}

export type PortfolioSurvey = { surveyMarks: SurveyMark[]; centralProblem: CentralProblem | null };

// 장면 1에 넣을 조사 자료. 조사를 안 한 모둠(점도 중심 문제도 없음)은 null이라 그 칸이 없다.
export function surveyPortfolio(marks: SurveyMark[] | undefined, centralProblem: unknown): PortfolioSurvey | null {
  const central = parseCentralProblem(centralProblem);
  const list = marks ?? [];
  if (list.length === 0 && !central) return null;
  return { surveyMarks: list, centralProblem: central };
}

export function sceneTerrainEdits(state: PortfolioState | undefined): TerrainEditRow[] {
  return terrainEditRows(state?.terrainEdits);
}

// 땅의 조건(지형 규칙)에 걸린 시설을 쉬운 말 한 줄씩. 규칙 검사는 lib/rules.ts가 한다.
export function terrainConstraintRows(terrainId: TerrainId, state: PortfolioState | undefined, facilities: PlacedFacility[]): string[] {
  const edits = state?.terrainEdits ?? {};
  const facts = evaluationFacts({
    grid: applyTerrainEdits(getTerrainGrid(terrainId), edits),
    terrainEdits: edits,
    landuse: state?.landuse ?? {},
    facilities,
    requests: state?.requests ?? [],
    residents: getResidents(terrainId),
  });
  return facts.conditions.items.map((i) => i.text);
}

// 장면 하나를 고른다. 제출한 장면이 있으면 그것을, 없으면 지금 상태를 쓴다(fromNow = 아직 제출 전).
export function pickScene(
  stage: 1 | 2 | 3,
  scenes: Partial<Record<number, PortfolioState>>,
  now: PortfolioState,
  nowFacilities: PlacedFacility[],
): { state: PortfolioState; facilities: PlacedFacility[]; fromNow: boolean } {
  const saved = scenes[stage];
  if (saved) return { state: saved, facilities: saved.facilities ?? [], fromNow: false };
  // 가정 단계에서 놓은 집과 공유 공간은 3단계 시설 층에 이어지므로, 제출 전에는 그 묶음만 장면 2에 보인다.
  const nowFor = stage === 3 ? nowFacilities : stage === 2 ? nowFacilities.filter((f) => HOME_STAGE_FACILITIES.includes(f.type)) : [];
  return { state: now, facilities: nowFor, fromNow: true };
}
