// DESIGN.md 14장 1-0. 사회 1차시 주민 조사의 순수 함수. 서버 라우트가 부르고 화면도 같은 규칙을 읽는다.
import type { ProblemType } from "@/data/seeds";
import type { TerrainId } from "@/data/terrains";
import { MAX_MAP_HEIGHT, MAX_MAP_WIDTH, getTerrainGrid, gridSize, inSize, type MapSize } from "@/lib/map";
import { MAX_PROBLEMS, PROBLEM_TYPES, type Problem } from "@/lib/social";
import { getResidents, RESIDENT_BY_ID, type Resident } from "@/data/residents";
import { getSurveyResidents, SURVEY_LIMITS, SURVEY_MEMO_CHOICES } from "@/data/survey";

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

// 시연용(4분 시연): 1모둠 학생만 교과(단계) 안의 survey_step을 이전/다음으로 넘긴다. 교과 자체는 교사만 넘긴다.
// 0에서 다음은 조사 시작(1)이다. 범위 밖이면 거절한다.
export const DEMO_GROUP_NUMBER = 1;
export type DemoStepAction = "next" | "prev";
export type DemoStepCheck = { ok: true; step: number } | { ok: false; status: 400 | 403 | 409; message: string };

// 시연 순서: 주민 조사(1) → 중심 문제 정하기(5) → 구역 나누기(6). 주민을 한 명씩 넘기지 않는다(2~4번은 건너뛴다).
export function demoNextStep(step: number, action: DemoStepAction): number {
  if (action === "next") return step === 0 ? 1 : step >= 1 && step <= 4 ? 5 : step === 5 ? 6 : step;
  return step === 6 ? 5 : step >= 2 && step <= 5 ? 1 : step;
}

export function demoSurveyStep(input: { groupNumber: number; openStage: number; step: number; action: unknown }): DemoStepCheck {
  if (input.groupNumber !== DEMO_GROUP_NUMBER) return { ok: false, status: 403, message: "이 단추는 1모둠만 쓸 수 있어요." };
  if (input.action !== "next" && input.action !== "prev") return { ok: false, status: 400, message: "누른 단추를 확인해 주세요." };
  if (input.openStage !== 1) return { ok: false, status: 409, message: "지금은 이 교과에서 넘길 단계가 없어요." };
  const next = demoNextStep(input.step, input.action);
  if (next === input.step) return { ok: false, status: 409, message: "더 넘길 수 없어요." };
  return { ok: true, step: next };
}

// 시연용: 가정(2단계)·기술(3단계)이 열렸을 때 1모둠은 그 교과의 장면을 이전/다음으로 오간다.
// 장면 번호는 추정하지 않고 모둠 state의 demoScene에 따로 저장한다(없으면 1번). 읽기 전용 학급(예시 학급)에서도 시연 장면은 바꿀 수 있다.
export const DEMO_SCENE_NAMES: Record<2 | 3, string[]> = {
  2: ["3D 마을", "부탁 수첩", "건물 완성"],
  3: ["집 지은 마을", "지형 조건 수첩", "도시 완성", "세 기준 평가"],
};

export function isDemoSceneStage(openStage: number): openStage is 2 | 3 {
  return openStage === 2 || openStage === 3;
}

// 저장된 장면 번호를 읽는다. 없거나 범위 밖이면 1번.
export function demoSceneOf(openStage: number, state: unknown): number {
  if (!isDemoSceneStage(openStage)) return 1;
  const value = (state as { demoScene?: unknown } | null)?.demoScene;
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= DEMO_SCENE_NAMES[openStage].length ? value : 1;
}

export type DemoSceneCheck = { ok: true; scene: number } | { ok: false; status: 400 | 403 | 409; message: string };

export function demoSceneStep(input: { groupNumber: number; openStage: number; scene: number; action: unknown }): DemoSceneCheck {
  if (input.groupNumber !== DEMO_GROUP_NUMBER) return { ok: false, status: 403, message: "이 단추는 1모둠만 쓸 수 있어요." };
  if (input.action !== "next" && input.action !== "prev") return { ok: false, status: 400, message: "누른 단추를 확인해 주세요." };
  if (!isDemoSceneStage(input.openStage)) return { ok: false, status: 409, message: "지금은 이 교과에서 넘길 단계가 없어요." };
  const scene = input.scene + (input.action === "next" ? 1 : -1);
  if (scene < 1 || scene > DEMO_SCENE_NAMES[input.openStage].length) return { ok: false, status: 409, message: "더 넘길 수 없어요." };
  return { ok: true, scene };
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

  const grid = getTerrainGrid(input.terrainId);
  if (!inSize(gridSize(grid), input.x, input.y)) {
    return { ok: false, reason: "range", message: "지도 안의 칸을 눌러 주세요." };
  }
  const kind = grid[input.y]?.[input.x];
  if (kind === "W" || kind === "L") return { ok: false, reason: "water", message: "물 위에는 점을 찍을 수 없어요." };
  if (typeof input.memo !== "string" || input.memo.length > SURVEY_LIMITS.memoMax) {
    return { ok: false, reason: "memo", message: `메모는 ${SURVEY_LIMITS.memoMax}자까지 쓸 수 있어요.` };
  }
  if (input.op === "add" && input.countForResident >= SURVEY_LIMITS.marksPerResident) {
    return { ok: false, reason: "limit", message: `한 주민에게 점은 ${SURVEY_LIMITS.marksPerResident}개까지 찍을 수 있어요.` };
  }
  return { ok: true };
}

// ---------- 불편 스티커 ----------

// 스티커는 메모 고르기 값(data/prepared/survey.json의 memoChoices)과 같은 글자로 저장한다. 저장 형식은 그대로다.
export type Sticker = { label: string; emoji: string; short: string };

const STICKER_LOOKS: Record<string, { emoji: string; short: string }> = {
  "걷기 힘들다": { emoji: "🦽", short: "걷기 힘들어요" },
  "위험하다": { emoji: "⚠️", short: "위험해요" },
  "너무 멀다": { emoji: "📏", short: "너무 멀어요" },
  "오래 기다린다": { emoji: "⏳", short: "오래 기다려요" },
  "물이 넘치거나 젖는다": { emoji: "🌊", short: "물이 넘쳐요" },
  "시끄럽거나 지저분하다": { emoji: "📢", short: "시끄러워요" },
  "모일 곳이 없다": { emoji: "🪑", short: "모일 곳이 없어요" },
};

export const SURVEY_STICKERS: Sticker[] = SURVEY_MEMO_CHOICES.map((label) => ({
  label,
  emoji: STICKER_LOOKS[label]?.emoji ?? "📌",
  short: STICKER_LOOKS[label]?.short ?? label,
}));

// 스티커 없이 직접 쓴 메모도 있을 수 있어서, 모르는 글자는 기본 핀으로 보여 준다.
export function stickerOf(memo: string): Sticker {
  return SURVEY_STICKERS.find((s) => s.label === memo) ?? { label: memo, emoji: "📌", short: memo || "표시" };
}

// ---------- 낙관적 갱신 ----------

export type PendingMark = { op: SurveyMarkOp; mark: SurveyMark };

// 서버에서 읽은 점 위에 아직 확인되지 않은 붙이기, 바꾸기, 떼기를 덧씌운다. 폴링이 방금 한 일을 지우지 않게 한다.
export function applyPending(server: SurveyMark[], pending: PendingMark[]): SurveyMark[] {
  let out = server;
  for (const { op, mark } of pending) {
    if (op === "remove") out = out.filter((m) => m.id !== mark.id);
    else if (out.some((m) => m.id === mark.id)) out = out.map((m) => (m.id === mark.id ? mark : m));
    else out = [...out, mark];
  }
  return out;
}

// 지금 차례 주민의 이야기를 한 줄도 듣기 전에는 그 주민 단계의 스티커 이름표를 미리 보여 주지 않는다.
export function shownStepMarks(marks: SurveyMark[], step: number, heard: number): SurveyMark[] {
  if (heard <= 0) return [];
  return marks.filter((m) => m.residentNo === step);
}

// ---------- 3D 마을 주민의 자리 ----------

// 집이 있는 주민(평창은 4명 모두)은 그 집 칸에, 집이 없는 4번 주민은 지도 가운데에서 가장 가까운 풀밭 칸에 선다. 물, 산, 숲 칸은 피한다.
export function villagerSpot(terrainId: TerrainId, seat: number): { x: number; y: number } {
  const resident = getSurveyResidents(terrainId).find((r) => r.seat === seat);
  const home = resident ? RESIDENT_BY_ID[resident.residentId]?.home : undefined;
  if (home) return { x: home.x, y: home.y };
  const grid = getTerrainGrid(terrainId);
  const taken = new Set(getResidents(terrainId).map((r) => cellKey(r.home.x, r.home.y)));
  const size = gridSize(grid);
  let best = { x: Math.floor(size.width / 2), y: Math.floor(size.height / 2) };
  let bestScore = Infinity;
  for (let y = 0; y < size.height; y++) {
    for (let x = 0; x < size.width; x++) {
      const kind = grid[y][x];
      if (kind === "W" || kind === "L" || kind === "M" || kind === "F" || taken.has(cellKey(x, y))) continue;
      const score = Math.abs(x - (size.width - 1) / 2) + Math.abs(y - (size.height - 1) / 2) + (kind === "P" ? 0 : 3);
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

// 지도에 보이는 마을 사람: 집이 있는 주민에 조사에서 만난 4번 주민을 더한다(평창은 4번 주민도 집이 있어 더할 사람이 없다). 규칙 검사와 부탁에는 getResidents를 그대로 쓴다.
export function getMapResidents(terrainId: TerrainId): Resident[] {
  const own = getResidents(terrainId);
  const known = new Set(own.map((r) => r.id));
  const extra = getSurveyResidents(terrainId)
    .filter((s) => !known.has(s.residentId))
    .map((s) => ({ id: s.residentId, terrainId, name: s.name, intro: s.intro, home: villagerSpot(terrainId, s.seat) }));
  return [...own, ...extra];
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

function validCell(value: unknown, size: MapSize): value is string {
  if (typeof value !== "string") return false;
  const m = /^(\d{1,2}),(\d{1,2})$/.exec(value);
  return !!m && Number(m[1]) < size.width && Number(m[2]) < size.height;
}

const ANY_MAP: MapSize = { width: MAX_MAP_WIDTH, height: MAX_MAP_HEIGHT };

// 작성 중인 것도 받는다(유형만 있고 칸과 이유는 비어 있어도 된다). 다 채웠는지는 canSubmitSurvey가 본다.
// size는 모둠 지도의 크기. 모르면 가장 큰 지도 안인지만 본다.
export function parseCentralProblem(value: unknown, size: MapSize = ANY_MAP): CentralProblem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { type, reason, cells } = value as Record<string, unknown>;
  if (typeof type !== "string" || !PROBLEM_TYPES.includes(type as ProblemType)) return null;
  if (typeof reason !== "string" || reason.length > CENTRAL_REASON_MAX) return null;
  if (!Array.isArray(cells) || cells.length > size.width * size.height || !cells.every((c) => validCell(c, size))) return null;
  return { type: type as ProblemType, reason, cells: [...new Set(cells)] };
}

export type SubmitCheck = { ok: true } | { ok: false; message: string };

// 구역 나누기에서는 문제를 따로 찍지 않는다. 모둠이 정한 중심 문제의 칸마다 문제 하나로 저장해, 이후 단계의 자료 모양은 그대로 둔다.
export function problemsFromCentral(central: CentralProblem | null | undefined): Problem[] {
  if (!central) return [];
  return central.cells.slice(0, MAX_PROBLEMS).flatMap((cell, i) => {
    const [x, y] = cell.split(",").map(Number);
    return Number.isInteger(x) && Number.isInteger(y) ? [{ id: `c${i + 1}`, x, y, type: central.type, evidence: central.reason }] : [];
  });
}

export function canSubmitSurvey(step: number, centralProblem: unknown, size: MapSize = ANY_MAP): SubmitCheck {
  if (step !== 6) return { ok: true };
  const parsed = parseCentralProblem(centralProblem, size);
  if (!parsed || parsed.cells.length < 1 || !parsed.reason.trim()) return { ok: false, message: CENTRAL_REQUIRED_MESSAGE };
  return { ok: true };
}
