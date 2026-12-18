// DESIGN.md 14장 1-0. 사회 1차시 주민 조사의 순수 함수. 서버 라우트가 부르고 화면도 같은 규칙을 읽는다.
import type { ProblemType } from "@/data/seeds";
import type { TerrainId } from "@/data/terrains";
import { MAP_HEIGHT, MAP_WIDTH, getTerrainGrid } from "@/lib/map";
import { PROBLEM_TYPES } from "@/lib/social";
import { SURVEY_LIMITS } from "@/data/survey";

export type SurveyMark = { id: string; residentNo: number; seat: number; x: number; y: number; memo: string };

// 0 조사 안 함 / 1~4 지금 주민 번호 / 5 종합 지도 / 6 조사 끝
export const SURVEY_STEPS = [0, 1, 2, 3, 4, 5, 6] as const;
export type SurveyStep = (typeof SURVEY_STEPS)[number];
export type SurveyAction = "start" | "next" | "prev";

export const SURVEY_RESIDENT_COUNT = 4;
export const CENTRAL_REASON_MAX = 200;
export const CENTRAL_REQUIRED_MESSAGE = "조사에서 정한 중심 문제를 적어 주세요.";

export function isSurveyStep(value: unknown): value is SurveyStep {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6;
}

// 범위 밖이면 그대로 둔다. start는 0 → 1, next는 1~5, prev는 2~6.
export function nextSurveyStep(step: number, action: SurveyAction): number {
  if (action === "start") return step === 0 ? 1 : step;
  if (action === "next") return step >= 1 && step <= 5 ? step + 1 : step;
  if (action === "prev") return step >= 2 && step <= 6 ? step - 1 : step;
  return step;
}

// DB 행에서 survey_step을 읽는다. 열이 없거나 이상한 값이면 0(조사 안 함).
export function surveyStepOf(row: unknown): number {
  const value = (row as { survey_step?: unknown } | null)?.survey_step;
  return isSurveyStep(value) ? value : 0;
}

export type SurveyMarkRow = { id: string; resident_no: number; seat: number; x: number; y: number; memo: string };

export function markView(row: SurveyMarkRow): SurveyMark {
  return { id: row.id, residentNo: row.resident_no, seat: row.seat, x: row.x, y: row.y, memo: row.memo ?? "" };
}

export type SurveyMarkOp = "add" | "update" | "remove";

export type MarkCheck =
  | { ok: true }
  | { ok: false; reason: "stage" | "turn" | "water" | "limit" | "memo" | "range" | "readonly"; message: string };

export type MarkInput = {
  openStage: number;
  readOnly: boolean;
  step: number;
  residentNo: number;
  terrainId: TerrainId;
  x: number;
  y: number;
  memo: string;
  // 이 주민에게 이미 찍힌 점 수(고치거나 지우는 점 자신은 뺀 수)
  countForResident: number;
  op: SurveyMarkOp;
};

// 막는 것은 열리지 않은 때, 지금 주민이 아닐 때, 물 칸, 한도뿐이다. 점이 어디에 있든 옳고 그름은 따지지 않는다.
export function canMarkSurvey(input: MarkInput): MarkCheck {
  if (input.readOnly) return { ok: false, reason: "readonly", message: "이 모둠은 읽기만 할 수 있어요." };
  if (input.openStage !== 1) return { ok: false, reason: "stage", message: "지금은 주민 조사를 할 수 없어요." };
  if (!Number.isInteger(input.residentNo) || input.residentNo < 1 || input.residentNo > SURVEY_RESIDENT_COUNT || input.step !== input.residentNo) {
    return { ok: false, reason: "turn", message: "지금 만나는 주민이 아니에요." };
  }
  if (input.op === "remove") return { ok: true };

  if (!Number.isInteger(input.x) || !Number.isInteger(input.y) || input.x < 0 || input.x >= MAP_WIDTH || input.y < 0 || input.y >= MAP_HEIGHT) {
    return { ok: false, reason: "range", message: "지도 안의 칸을 눌러 주세요." };
  }
  const kind = getTerrainGrid(input.terrainId)[input.y]?.[input.x];
  if (kind === "W" || kind === "L") return { ok: false, reason: "water", message: "물 위에는 점을 찍을 수 없어요." };
  if (typeof input.memo !== "string" || input.memo.length > SURVEY_LIMITS.memoMax) {
    return { ok: false, reason: "memo", message: `메모는 ${SURVEY_LIMITS.memoMax}자까지 쓸 수 있어요.` };
  }
  if (input.op === "add" && input.countForResident >= SURVEY_LIMITS.marksPerResident) {
    return { ok: false, reason: "limit", message: `한 주민에게 점은 ${SURVEY_LIMITS.marksPerResident}개까지 찍을 수 있어요.` };
  }
  return { ok: true };
}

export type CellTally = { count: number; residentNos: number[] };

export const cellKey = (x: number, y: number) => `${x},${y}`;

// 칸마다 점이 몇 개인지, 어느 주민의 점인지. 사실만 모으고 순위는 매기지 않는다.
export function tallyMarks(marks: Pick<SurveyMark, "residentNo" | "x" | "y">[]): Record<string, CellTally> {
  const out: Record<string, CellTally> = {};
  for (const m of marks) {
    const cell = (out[cellKey(m.x, m.y)] ??= { count: 0, residentNos: [] });
    cell.count++;
    if (!cell.residentNos.includes(m.residentNo)) cell.residentNos.push(m.residentNo);
  }
  for (const cell of Object.values(out)) cell.residentNos.sort((a, b) => a - b);
  return out;
}

export type CentralProblem = { type: ProblemType; reason: string; cells: string[] };

function validCell(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = /^(\d{1,2}),(\d{1,2})$/.exec(value);
  return !!m && Number(m[1]) < MAP_WIDTH && Number(m[2]) < MAP_HEIGHT;
}

// 작성 중인 것도 받는다(유형만 있고 칸과 이유는 비어 있어도 된다). 다 채웠는지는 canSubmitSurvey가 본다.
export function parseCentralProblem(value: unknown): CentralProblem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { type, reason, cells } = value as Record<string, unknown>;
  if (typeof type !== "string" || !PROBLEM_TYPES.includes(type as ProblemType)) return null;
  if (typeof reason !== "string" || reason.length > CENTRAL_REASON_MAX) return null;
  if (!Array.isArray(cells) || cells.length > MAP_WIDTH * MAP_HEIGHT || !cells.every(validCell)) return null;
  return { type: type as ProblemType, reason, cells: [...new Set(cells)] };
}

export type SubmitCheck = { ok: true } | { ok: false; message: string };

export function canSubmitSurvey(step: number, centralProblem: unknown): SubmitCheck {
  if (step !== 6) return { ok: true };
  const parsed = parseCentralProblem(centralProblem);
  if (!parsed || parsed.cells.length < 1 || !parsed.reason.trim()) return { ok: false, message: CENTRAL_REQUIRED_MESSAGE };
  return { ok: true };
}
