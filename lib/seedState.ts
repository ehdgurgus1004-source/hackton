// 11장 예시 자료를 모둠 state와 세 장면(snapshots)으로 바꾼다. 순수 함수라서 테스트할 수 있다.
// 좌표와 문장은 data/seeds.ts(= data/prepared/seeds.json)에서 그대로 읽는다.
// 장면 1(사회 끝) = 문제 + 토지이용, 장면 2(가정 끝) = + 부탁, 장면 3(기술 끝) = + 시설.
import { FACILITY_BY_ID, HOME_STAGE_FACILITIES } from "@/data/facilities";
import { getResidents } from "@/data/residents";
import { SEEDS } from "@/data/seeds";
import type { TerrainId } from "@/data/terrains";
import { getTerrainGrid } from "@/lib/map";
import { cellDistance, expandLanduse, type Landuse, type NotebookRequest, type PlacedFacility } from "@/lib/rules";
import { normalizeEvaluation } from "@/lib/evaluation";
import { RECORDER_FIXED_QUESTIONS, type Problem } from "@/lib/social";
import type { CentralProblem } from "@/lib/survey";
import type { GroupState, InterviewMessage } from "@/lib/store";

export type DemoLevel = "empty" | "social" | "home" | "tech";
export const DEMO_LEVELS: { level: DemoLevel; label: string }[] = [
  { level: "empty", label: "빈 땅" },
  { level: "social", label: "사회 끝" },
  { level: "home", label: "가정 끝" },
  { level: "tech", label: "기술 끝" },
];

export function isDemoLevel(value: unknown): value is DemoLevel {
  return value === "empty" || value === "social" || value === "home" || value === "tech";
}

// 그 상태에서 열려 있는 단계. 끝낸 단계가 그대로 열려 있고, 다음 단계는 교사가 연다.
export const LEVEL_OPEN_STAGE: Record<DemoLevel, 0 | 1 | 2 | 3> = { empty: 0, social: 1, home: 2, tech: 3 };

const SEED_TIME = "2026-01-01T00:00:00.000Z";

export type SceneState = Partial<GroupState> & { facilities: PlacedFacility[] };

// 시연용 예시: 주민 조사(1단계 1~4번)의 점과 중심 문제. 새 좌표를 만들지 않고 11장의 집 칸과 문제 칸을 다시 쓴다.
export type SeedSurveyMark = { id: string; residentNo: number; seat: number; x: number; y: number; memo: string };

const SURVEY_EXAMPLE_MEMOS: Record<number, [string, string]> = {
  1: ["걷기 힘들다", "너무 멀다"],
  2: ["오래 기다린다", "너무 멀다"],
  3: ["모일 곳이 없다", "위험하다"],
  4: ["위험하다", "모일 곳이 없다"],
};

// idPrefix는 survey_marks의 id가 모둠마다 겹치지 않게 앞에 붙인다.
// survey_marks 표는 16x12 안의 칸만 받으므로, 평창에서도 집 칸과 문제 칸(모두 그 안)만 쓴다.
export function seedSurveyMarks(terrainId: TerrainId, idPrefix: string): SeedSurveyMark[] {
  const problems = SEEDS[terrainId].problems;
  const homes = getResidents(terrainId).map((r) => r.home);
  const out: SeedSurveyMark[] = [];
  for (const seat of [1, 2, 3, 4]) {
    const first = homes[seat - 1] ?? problems[(seat + 1) % problems.length];
    const second = problems[seat % problems.length];
    const cells = [first, second].filter((c, i, all) => all.findIndex((d) => d.x === c.x && d.y === c.y) === i);
    cells.forEach((c, i) => out.push({ id: `${idPrefix}-${seat}-${i + 1}`, residentNo: seat, seat, x: c.x, y: c.y, memo: SURVEY_EXAMPLE_MEMOS[seat][i] }));
  }
  return out;
}

export function seedCentralProblem(terrainId: TerrainId): CentralProblem {
  const first = SEEDS[terrainId].problems[0];
  const cells = SEEDS[terrainId].problems.filter((p) => p.type === first.type).map((p) => `${p.x},${p.y}`);
  return { type: first.type, reason: first.evidence, cells };
}

// 시연 1모둠의 사회 장면(survey_step): 1 = 주민 조사, 5 = 중심 문제, 6 = 구역 나누기. 예시 자료로 채워 둔다.
export function seedSurveyScene(terrainId: TerrainId, step: number): { state: Record<string, unknown>; marks: boolean } {
  if (step === 6) {
    const { facilities: _f, socialSubmittedAt: _s, ...state } = seedScenes(terrainId)[1];
    void _f;
    void _s;
    return { state, marks: true };
  }
  if (step === 5) return { state: { centralProblem: seedCentralProblem(terrainId) }, marks: true };
  return { state: {}, marks: step >= 1 };
}

export function seedRequests(terrainId: TerrainId): NotebookRequest[] {
  return SEEDS[terrainId].requests.map((r, i) => ({ id: `ex-${terrainId}-${i + 1}`, ...r }));
}

// 시연 기술 장면 4: 부탁으로 받은 주민 답(질문 + 답)과, 그 답에 이어진 부탁(sourceMessageId).
export function seedInterview(terrainId: TerrainId, requests: NotebookRequest[]): { interview: InterviewMessage[]; requests: NotebookRequest[] } {
  const interview: InterviewMessage[] = [];
  const source = new Map<number, string>();
  SEEDS[terrainId].interview.forEach((t, i) => {
    const answerId = `ex-${terrainId}-a${i + 1}`;
    interview.push(
      { id: `ex-${terrainId}-q${i + 1}`, residentId: t.residentId, role: "student", text: t.question, fallback: false, createdAt: SEED_TIME },
      { id: answerId, residentId: t.residentId, role: "resident", text: t.answer, fallback: true, createdAt: SEED_TIME, ...(t.verdict ? { verdict: t.verdict } : {}) },
    );
    t.requests.forEach((n) => source.set(n, answerId));
  });
  return { interview, requests: requests.map((r, i) => (source.has(i) ? { ...r, sourceMessageId: source.get(i) } : r)) };
}

// 시설 id는 placements 표 전체에서 유일해야 하므로 지형 이름을 앞에 붙인다.
export function seedFacilities(terrainId: TerrainId): PlacedFacility[] {
  return SEEDS[terrainId].facilities.flatMap(({ type, cells }) =>
    cells.map(([x, y]) => ({ id: `ex-${terrainId}-${type}-${x}-${y}`, type, x, y })),
  );
}

function selfCheckText(terrainId: TerrainId, r: NotebookRequest, facilities: PlacedFacility[]): string {
  const home = getResidents(terrainId).find((p) => p.id === r.residentId)?.home;
  const name = FACILITY_BY_ID[r.facilityId].name;
  const distances = home ? facilities.filter((f) => f.type === r.facilityId).map((f) => cellDistance(f, home)) : [];
  const nearest = distances.length ? Math.min(...distances) : null;
  if (nearest === null) return `${name}이 지도에 없다`;
  return r.relation === "within"
    ? `집에서 가장 가까운 ${name}까지 ${nearest}칸 (${r.distance}칸 안)`
    : `집에서 가장 가까운 ${name}까지 ${nearest}칸 (${r.distance}칸보다 멀리)`;
}

// 예시 구역 배정에 '문제 구역'을 더한다: 주민 조사로 찾은 문제 칸(11장 문제 좌표)을 문제 구역으로 칠한다. 보전 구역과 물 칸은 건드리지 않는다.
export function withProblemZones(terrainId: TerrainId, landuse: Landuse): Landuse {
  const grid = getTerrainGrid(terrainId);
  const out: Landuse = { ...landuse };
  for (const p of SEEDS[terrainId].problems) {
    const key = `${p.x},${p.y}`;
    const kind = grid[p.y]?.[p.x];
    if (!kind || kind === "W" || kind === "L" || out[key] === "cons") continue;
    out[key] = "prob";
  }
  return out;
}

export function seedScenes(terrainId: TerrainId): Record<1 | 2 | 3, SceneState> {
  const seed = SEEDS[terrainId];
  const residents = getResidents(terrainId);
  const problems: Problem[] = seed.problems.map((p, i) => ({ id: `p${i + 1}`, ...p }));

  const scene1: SceneState = {
    problems,
    problemList: seed.problemList,
    centralProblem: seedCentralProblem(terrainId),
    landuse: withProblemZones(terrainId, expandLanduse(getTerrainGrid(terrainId), seed.landuse)),
    landuseReason: seed.landuseReason,
    recorder: {
      evidence: {
        question: RECORDER_FIXED_QUESTIONS.evidence,
        fallback: true,
        answer: problems.map((p, i) => `${i + 1}. ${p.evidence}`).join(" "),
        decision: "keep",
        askedAt: SEED_TIME,
      },
      map: {
        question: RECORDER_FIXED_QUESTIONS.map,
        fallback: true,
        answer: seed.landuseReason,
        decision: "keep",
        askedAt: SEED_TIME,
      },
    },
    socialSubmittedAt: SEED_TIME,
    facilities: [],
  };

  const requests = seedRequests(terrainId);
  const scene2: SceneState = {
    ...scene1,
    requests,
    exampleNotebook: false,
    interview: [],
    interviewSubmittedAt: SEED_TIME,
  };

  const facilities = seedFacilities(terrainId);
  const scene3: SceneState = {
    ...scene2,
    facilities,
    terrainEdits: {},
    decisions: [],
    hitCounts: {},
    pending: [],
    selfCheck: Object.fromEntries(requests.map((r) => [r.id, selfCheckText(terrainId, r, facilities)])),
    reflection: `이 땅 주민: ${residents.map((r) => r.name).join(", ")}. 풀려는 문제: ${seed.problemList}. 주민의 부탁 ${requests.length}개가 모두 지켜지게 시설을 놓았다.`,
    submittedAt: SEED_TIME,
  };

  return { 1: scene1, 2: scene2, 3: scene3 };
}

export type GroupSeed = {
  openStage: 0 | 1 | 2 | 3;
  // groups.state에 들어갈 값. 시설은 placements 표에 따로 둔다.
  state: Record<string, unknown>;
  facilities: PlacedFacility[];
  snapshots: { stage: 1 | 2 | 3; state: SceneState }[];
};

const EXAMPLE_EVALUATION = {
  needs: "주민의 부탁이 지켜졌는지 수첩으로 확인했다.",
  conditions: "물가와 산 같은 땅 조건을 살펴 시설 자리를 골랐다.",
  sustainability: "보전 구역은 그대로 두고 오래 쓸 수 있게 놓았다.",
  improvement: "문제 구역 가까이에 필요한 시설을 더해 불편을 줄였다.",
};

export type StageSceneSeed = { state: Record<string, unknown>; facilities: PlacedFacility[]; snapshots: GroupSeed["snapshots"] };

// 시연 가정(2단계) 3장면: 1 3D 마을(부탁 없음) / 2 인터뷰 뒤 부탁 수첩 / 3 집과 건물이 지어진 마을.
// 시연 기술(3단계) 4장면: 1 집 지은 마을 / 2 지형 조건이 정리된 수첩 / 3 상업·산업·녹지·재개발까지 놓은 완성 도시 / 4 세 기준 평가.
// 장면 번호는 state.demoScene에 남겨, 부탁이나 시설이 있는지로 추정하지 않는다.
export function seedStageScene(terrainId: TerrainId, openStage: 2 | 3, scene: number): StageSceneSeed {
  const scenes = seedScenes(terrainId);
  const requests = scenes[2].requests ?? [];
  const homeFacilities = scenes[3].facilities.filter((f) => HOME_STAGE_FACILITIES.includes(f.type));
  const { facilities: _s1, ...base } = scenes[1];
  void _s1;
  const home = (extra: Partial<GroupState>): Record<string, unknown> => ({ ...base, ...extra, demoScene: scene });
  const selfCheck = (list: PlacedFacility[]) => Object.fromEntries(requests.map((r) => [r.id, selfCheckText(terrainId, r, list)]));
  const snaps = (stages: (1 | 2 | 3)[]) => stages.map((stage) => ({ stage, state: scenes[stage] }));

  if (openStage === 2) {
    if (scene === 1) return { state: home({ requests: [], exampleNotebook: false }), facilities: [], snapshots: snaps([1]) };
    if (scene === 2) return { state: home({ requests, exampleNotebook: false, interview: [] }), facilities: [], snapshots: snaps([1]) };
    return { state: home({ requests, exampleNotebook: false, interview: [], interviewSubmittedAt: SEED_TIME }), facilities: homeFacilities, snapshots: snaps([1]) };
  }
  const { facilities: full, ...city } = scenes[3];
  const tech = (extra: Record<string, unknown>) => ({ ...base, requests, exampleNotebook: false, interview: [], interviewSubmittedAt: SEED_TIME, ...extra, demoScene: scene });
  if (scene === 1) return { state: tech({}), facilities: homeFacilities, snapshots: snaps([1, 2]) };
  if (scene === 2) {
    const conditions = "물가와 숲·산 칸에는 시설을 놓기 어렵다. 보전 구역과 도로·다리 자리도 먼저 살핀다.";
    return { state: tech({ selfCheck: selfCheck(homeFacilities), evaluation: { ...normalizeEvaluation(null), conditions } }), facilities: homeFacilities, snapshots: snaps([1, 2]) };
  }
  const built = { ...city, submittedAt: null, reflection: "", selfCheck: selfCheck(full), demoScene: scene };
  if (scene === 3) return { state: built, facilities: full, snapshots: snaps([1, 2]) };
  return { state: { ...city, ...seedInterview(terrainId, requests), evaluation: EXAMPLE_EVALUATION, demoScene: scene }, facilities: full, snapshots: snaps([1, 2, 3]) };
}
export function seedGroup(terrainId: TerrainId, level: DemoLevel): GroupSeed {
  const openStage = LEVEL_OPEN_STAGE[level];
  if (openStage === 0) return { openStage, state: {}, facilities: [], snapshots: [] };
  const scenes = seedScenes(terrainId);
  const { facilities, ...state } = scenes[openStage];
  return {
    openStage,
    state,
    facilities: openStage === 3 ? facilities : [],
    snapshots: ([1, 2, 3] as const).filter((s) => s <= openStage).map((stage) => ({ stage, state: scenes[stage] })),
  };
}
