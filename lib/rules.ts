// DESIGN.md 7장. 규칙 검사는 이 파일의 순수 함수만 한다. 화면과 서버가 같은 함수를 쓴다.
// LLM에게 지도가 옳은지 판정하게 하지 않는다.
import { CARE, NATURE_FRIENDLY, NUISANCE, RESIDENTIAL, type FacilityId } from "@/data/facilities";
import ruleQuestions from "@/data/prepared/rule-questions.json";
import type { LanduseKind } from "@/data/seeds";
import { gridSize, inSize, type CellKind } from "@/lib/map";
import type { ClearableKind, TerrainEdits } from "@/lib/terrainEdit";

export {
  CLEAR_BLOCKED,
  MAX_CLEARED_CELLS,
  applyTerrainEdits,
  canClear,
  type ClearCheck,
  type TerrainEdit,
  type TerrainEdits,
} from "@/lib/terrainEdit";

export type Cell = { x: number; y: number };
export type PlacedFacility = { id: string; type: FacilityId; x: number; y: number };
export type Landuse = Record<string, LanduseKind>; // 키는 "x,y"
export type RequestRelation = "within" | "beyond";
export type NotebookRequest = {
  id: string;
  residentId: string;
  facilityId: FacilityId;
  relation: RequestRelation;
  distance: number;
  reason: string;
  // 이 부탁을 받은 주민 답(InterviewMessage.id). 최종 점검에서 그 답을 다시 본다.
  sourceMessageId?: string;
};
export type ResidentHome = { id: string; home: Cell };

export type RuleInput = {
  grid: CellKind[][];
  landuse: Landuse;
  facilities: PlacedFacility[];
  requests: NotebookRequest[];
  residents: ResidentHome[];
  // grid는 applyTerrainEdits를 거친 지도. T8은 어느 칸을 바꿨는지 알아야 해서 따로 받는다.
  terrainEdits?: TerrainEdits;
};

export type RuleId = "T1" | "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8";

// 고정 질문과 순서는 data/prepared/rule-questions.json(DESIGN.md 7장)에서 읽는다.
export const FIXED_QUESTIONS = {
  ...(Object.fromEntries(ruleQuestions.rules.map((r) => [r.id, r.fixedQuestion])) as Record<RuleId, string>),
  request: ruleQuestions.requestBroken,
} satisfies Record<RuleId | "request", string>;

// T8은 원래 땅(숲/산)에 따라 질문이 다르다. FIXED_QUESTIONS.T8은 숲 문장이다.
export const T8_QUESTIONS: Record<ClearableKind, string> = {
  F: ruleQuestions.rules.find((r) => r.id === "T8")?.fixedQuestion ?? "",
  M: ruleQuestions.rules.find((r) => r.id === "T8")?.fixedQuestionMountain ?? "",
};

// 한 번 놓을 때 여러 개가 새로 걸려도 이 순서로 하나만 묻는다.
export const QUESTION_ORDER: (RuleId | "request")[] = ruleQuestions.order.map((id) =>
  id === "request_broken" ? "request" : (id as RuleId),
);

export type Issue =
  // T8은 시설이 아니라 고른 땅에 걸린다. 이때 facility는 그 칸 위치만 담은 자리 표시이고
  // (id가 "terrain:x,y"), from에 원래 땅(F 또는 M)이 들어 있다. 다른 규칙에서는 from이 없다.
  | {
      kind: "rule";
      key: string;
      ruleId: RuleId;
      facility: PlacedFacility;
      residentId: string | null;
      from?: ClearableKind;
    }
  | { kind: "request"; key: string; request: NotebookRequest; residentId: string };

export type RequestStatus = "met" | "pending" | "broken";

// 칸 거리 = 가로 칸 수 + 세로 칸 수 (맨해튼 거리)
export function cellDistance(a: Cell, b: Cell): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function inMap(grid: CellKind[][], x: number, y: number): boolean {
  return inSize(gridSize(grid), x, y);
}

function cellsWithin(grid: CellKind[][], center: Cell, radius: number): Cell[] {
  const cells: Cell[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = center.x + dx;
      const y = center.y + dy;
      if (Math.abs(dx) + Math.abs(dy) <= radius && inMap(grid, x, y)) cells.push({ x, y });
    }
  }
  return cells;
}

export type PlaceCheck =
  | { ok: true }
  | { ok: false; reason: "outside" | "water" | "home" | "occupied"; message: string };

// 막는 것: 물 위(R은 다리만, W는 다리와 선착장만, L은 아무것도), 주민 집 칸, 이미 시설이 있는 칸.
// ignoreId는 옮기는 중인 시설의 id. 그 시설이 있던 칸은 빈 칸으로 본다.
export function canPlace(
  input: Pick<RuleInput, "grid" | "facilities" | "residents">,
  type: FacilityId,
  x: number,
  y: number,
  ignoreId?: string,
): PlaceCheck {
  if (!inMap(input.grid, x, y)) return { ok: false, reason: "outside", message: "지도 밖이에요" };
  const kind = input.grid[y][x];
  if (kind === "L" || (kind === "R" && type !== "bridge") || (kind === "W" && type !== "bridge" && type !== "dock")) {
    return { ok: false, reason: "water", message: "여기는 물이에요" };
  }
  if (input.residents.some((r) => r.home.x === x && r.home.y === y)) {
    return { ok: false, reason: "home", message: "여기는 주민의 집이에요" };
  }
  if (input.facilities.some((f) => f.x === x && f.y === y && f.id !== ignoreId)) {
    return { ok: false, reason: "occupied", message: "이미 시설이 있어요" };
  }
  return { ok: true };
}

export function nearestResident(residents: ResidentHome[], at: Cell): string | null {
  let best: ResidentHome | null = null;
  for (const r of residents) {
    if (!best || cellDistance(r.home, at) < cellDistance(best.home, at)) best = r;
  }
  return best?.id ?? null;
}

const isNatureFriendly = (t: FacilityId) => NATURE_FRIENDLY.includes(t);

// 지형 규칙 T1~T7. 막지 않고, 걸린 시설마다 한 항목을 낸다.
export function checkTerrainRules(input: RuleInput): Issue[] {
  const { grid, landuse, facilities, residents } = input;
  const issues: Issue[] = [];
  const add = (ruleId: RuleId, facility: PlacedFacility) =>
    issues.push({
      kind: "rule",
      // 옮기면 새로 걸린 것으로 보도록 칸 위치를 키에 넣는다.
      key: `${ruleId}:${facility.id}:${facility.x},${facility.y}`,
      ruleId,
      facility,
      residentId: nearestResident(residents, facility),
    });
  const kindAt = (c: Cell) => grid[c.y][c.x];
  const facilitiesWithin = (center: Cell, radius: number) =>
    facilities.filter((f) => cellDistance(f, center) <= radius);

  for (const f of facilities) {
    // T1: 돌봄 시설이 하천과 상하좌우로 맞닿고, 1칸 안에 제방이 없다.
    if (CARE.includes(f.type)) {
      const touchesRiver = cellsWithin(grid, f, 1).some((c) => cellDistance(c, f) === 1 && kindAt(c) === "R");
      const hasLevee = facilitiesWithin(f, 1).some((o) => o.type === "levee");
      if (touchesRiver && !hasLevee) add("T1", f);
    }
    // T2: 꺼리는 시설에서 2칸 안에 돌봄 시설이나 주민 집이 있다.
    if (NUISANCE.includes(f.type)) {
      const nearCare = facilitiesWithin(f, 2).some((o) => o.id !== f.id && CARE.includes(o.type));
      const nearHome = residents.some((r) => cellDistance(r.home, f) <= 2);
      if (nearCare || nearHome) add("T2", f);
    }
    // T7: 꺼리는 시설에서 2칸 안에 하천이나 석호가 있다.
    if (NUISANCE.includes(f.type)) {
      if (cellsWithin(grid, f, 2).some((c) => kindAt(c) === "R" || kindAt(c) === "L")) add("T7", f);
    }
    const here = kindAt(f);
    // T3: 갯벌·모래사장에 자연과 어울리는 시설과 선착장 말고 다른 것.
    if ((here === "T" || here === "S") && !isNatureFriendly(f.type) && f.type !== "dock") add("T3", f);
    // T4: 숲·산에 자연과 어울리는 시설 말고 다른 것.
    if ((here === "F" || here === "M") && !isNatureFriendly(f.type)) add("T4", f);
    // T5: 주거 시설에서 2칸 안에 도로나 다리가 없다.
    if (RESIDENTIAL.includes(f.type)) {
      if (!facilitiesWithin(f, 2).some((o) => o.type === "road" || o.type === "bridge")) add("T5", f);
    }
    // T6: '보전'으로 칠한 칸에 자연과 어울리는 시설 말고 다른 것.
    if (landuse[cellKey(f.x, f.y)] === "cons" && !isNatureFriendly(f.type)) add("T6", f);
  }
  // T8: 고른 땅에서 2칸 안에 자연과 어울리는 시설, 저류지, 저수지가 하나도 없다.
  for (const [key, edit] of Object.entries(input.terrainEdits ?? {})) {
    const m = /^(\d+),(\d+)$/.exec(key);
    if (!m) continue;
    const cell = { x: Number(m[1]), y: Number(m[2]) };
    if (!inMap(grid, cell.x, cell.y)) continue;
    const covered = facilitiesWithin(cell, 2).some(
      (o) => isNatureFriendly(o.type) || o.type === "retention_pond" || o.type === "reservoir",
    );
    if (covered) continue;
    issues.push({
      kind: "rule",
      key: `T8:${key}`,
      ruleId: "T8",
      facility: { id: `terrain:${key}`, type: "road", ...cell },
      residentId: nearestResident(residents, cell),
      from: edit.from,
    });
  }
  return issues;
}

// 부탁 한 줄의 상태. 기준점은 그 주민의 집이다.
export function requestStatus(
  request: NotebookRequest,
  residents: ResidentHome[],
  facilities: PlacedFacility[],
): RequestStatus {
  const resident = residents.find((r) => r.id === request.residentId);
  if (!resident) return "pending";
  const distances = facilities
    .filter((f) => f.type === request.facilityId)
    .map((f) => cellDistance(f, resident.home));
  const nearest = distances.length ? Math.min(...distances) : null;
  if (request.relation === "within") {
    return nearest !== null && nearest <= request.distance ? "met" : "pending";
  }
  return nearest === null || nearest > request.distance ? "met" : "broken";
}

export function checkRequests(input: RuleInput): Issue[] {
  return input.requests
    .filter((r) => requestStatus(r, input.residents, input.facilities) === "broken")
    .map((request) => ({
      kind: "request" as const,
      key: `request:${request.id}`,
      request,
      residentId: request.residentId,
    }));
}

export function checkAll(input: RuleInput): Issue[] {
  return [...checkRequests(input), ...checkTerrainRules(input)];
}

export function issueGroup(issue: Issue): RuleId | "request" {
  return issue.kind === "rule" ? issue.ruleId : "request";
}

// 같은 규칙이나 같은 부탁에 몇 번 걸렸는지 셀 때 쓰는 이름.
export function issueCountKey(issue: Issue): string {
  return issue.kind === "rule" ? issue.ruleId : issue.key;
}

// 바꾸기 전에는 없고 바꾼 뒤에 새로 생긴 것.
export function findNewIssues(before: Issue[], after: Issue[]): Issue[] {
  const old = new Set(before.map((i) => i.key));
  return after.filter((i) => !old.has(i.key));
}

// 새로 걸린 것 가운데 7장의 순서로 하나만 고른다. 없으면 null(아무 말도 하지 않는다).
export function pickQuestion(newIssues: Issue[]): Issue | null {
  for (const group of QUESTION_ORDER) {
    const found = newIssues.find((i) => issueGroup(i) === group);
    if (found) return found;
  }
  return null;
}

// 토지이용 범위를 칸으로 펼친다. 하천·석호·바다 칸에는 보전만 칠한다.
export function expandLanduse(
  grid: CellKind[][],
  ranges: { kind: LanduseKind; from: [number, number]; to: [number, number] }[],
): Landuse {
  const landuse: Landuse = {};
  for (const { kind, from, to } of ranges) {
    for (let y = Math.min(from[1], to[1]); y <= Math.max(from[1], to[1]); y++) {
      for (let x = Math.min(from[0], to[0]); x <= Math.max(from[0], to[0]); x++) {
        if (!inMap(grid, x, y)) continue;
        const water = grid[y][x] === "R" || grid[y][x] === "L" || grid[y][x] === "W";
        if (water && kind !== "cons") continue;
        landuse[cellKey(x, y)] = kind;
      }
    }
  }
  return landuse;
}
