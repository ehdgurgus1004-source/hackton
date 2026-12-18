// 1단계 사회(DESIGN.md 14장, 9장 kind 0)의 순수 함수. 서버 라우트와 학생 화면이 함께 쓴다.
import type { LanduseKind, ProblemType } from "@/data/seeds";
import { CELL_KINDS, LANDUSE_KINDS, LANDUSE_ORDER, MAX_MAP_HEIGHT, MAX_MAP_WIDTH, gridSize, inSize, type CellKind, type MapSize } from "@/lib/map";

const ANY_MAP: MapSize = { width: MAX_MAP_WIDTH, height: MAX_MAP_HEIGHT };
import { cellKey, type Landuse } from "@/lib/rules";

export type Problem = { id: string; x: number; y: number; type: ProblemType; evidence: string };

export const PROBLEM_TYPES: ProblemType[] = ["인구", "환경", "교통", "자원 부족", "주택", "지역 격차·갈등", "재해"];

export const EMPTY_EVIDENCE_MESSAGE = "카드의 어떤 자료를 보고 골랐나요?";
export const WATER_PAINT_MESSAGE = "하천·석호·바다 칸에는 보전만 칠할 수 있어요.";
export const MAX_TEXT_LENGTH = 300;
export const MAX_PROBLEMS = 20;

// ── 마을 기록원의 되묻기 ─────────────────────────────────────
export type RecorderStep = "evidence" | "map";

export const RECORDER_NAME = "마을 기록원";
export const RECORDER_ID = "guide";
export const RECORDER_MAX_SENTENCES = 2;

// 실패하거나 8초를 넘기면 쓰는 고정 질문(9장 0-1, 0-2).
export const RECORDER_FIXED_QUESTIONS: Record<RecorderStep, string> = {
  evidence: "이 문제가 이 땅에서 가장 중요하다고 본 까닭은 카드의 어떤 자료에서 나왔나요?",
  map: "이 지도만 본 사람도 문제가 어디에서 왜 생기는지 알 수 있을까요?",
};

export const USED_BUTTON_LABEL = "선생님께 물어보세요";

export type RecorderTurn = {
  question: string;
  fallback: boolean;
  answer: string;
  decision: "fix" | "keep" | null;
  askedAt: string;
};

export function isWater(kind: CellKind): boolean {
  return kind === "R" || kind === "L" || kind === "W";
}

// 붓으로 한 칸을 칠한다. 물 칸에 보전이 아닌 색이면 그대로 두고 ok: false.
export function paintCell(
  grid: CellKind[][],
  landuse: Landuse,
  x: number,
  y: number,
  brush: LanduseKind | "erase",
): { landuse: Landuse; ok: boolean } {
  const key = cellKey(x, y);
  if (brush === "erase") {
    if (!(key in landuse)) return { landuse, ok: true };
    const next = { ...landuse };
    delete next[key];
    return { landuse: next, ok: true };
  }
  if (isWater(grid[y][x]) && brush !== "cons") return { landuse, ok: false };
  if (landuse[key] === brush) return { landuse, ok: true };
  return { landuse: { ...landuse, [key]: brush }, ok: true };
}

// 0-1에 보내는 것: 문제 유형과 근거 글(좌표 없이).
export function evidenceText(problems: Pick<Problem, "type" | "evidence">[]): string {
  if (problems.length === 0) return "아직 찍은 문제가 없다.";
  return problems.map((p, i) => `${i + 1}. 문제 유형: ${p.type} / 근거: ${p.evidence}`).join("\n");
}

// 0-2에 보내는 것: 지도를 글로 바꾼다. 좌표는 넣지 않는다.
export function mapText(
  grid: CellKind[][],
  problems: Pick<Problem, "x" | "y" | "type">[],
  landuse: Landuse,
  landuseReason: string,
): string {
  const lines: string[] = [];

  const typeCounts = countBy(problems.map((p) => p.type));
  lines.push(
    problems.length === 0
      ? "문제 표시: 없음"
      : `문제 표시 ${problems.length}개: ${[...typeCounts].map(([t, n]) => `${t} ${n}개`).join(", ")}`,
  );
  problems.forEach((p, i) => {
    lines.push(`- ${i + 1}번 표시(${p.type})가 놓인 칸의 지형: ${CELL_KINDS[grid[p.y][p.x]].name}`);
  });

  const zoneCounts = new Map<LanduseKind, number>();
  const overlap = new Map<string, number>();
  for (const [key, kind] of Object.entries(landuse)) {
    const [x, y] = key.split(",").map(Number);
    zoneCounts.set(kind, (zoneCounts.get(kind) ?? 0) + 1);
    const pair = `${withRo(LANDUSE_KINDS[kind].name)} 칠한 ${CELL_KINDS[grid[y][x]].name}`;
    overlap.set(pair, (overlap.get(pair) ?? 0) + 1);
  }
  const zones = LANDUSE_ORDER.filter((k) => zoneCounts.has(k)).map((k) => `${LANDUSE_KINDS[k].name} ${zoneCounts.get(k)}칸`);
  lines.push(`토지이용 구역별 칸 수: ${zones.length ? zones.join(", ") : "칠한 칸 없음"}`);
  if (overlap.size > 0) {
    lines.push(`구역과 지형이 겹치는 칸: ${[...overlap].map(([pair, n]) => `${pair} ${n}칸`).join(", ")}`);
  }
  lines.push(`토지이용 이유: ${landuseReason.trim() || "(쓰지 않음)"}`);
  return lines.join("\n");
}

// 받침이 있으면(ㄹ 받침 빼고) "으로", 없으면 "로".
function withRo(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const final = code >= 0 && code < 11172 ? code % 28 : 0;
  return `${word}${final === 0 || final === 8 ? "로" : "으로"}`;
}

function countBy<T>(items: T[]): Map<T, number> {
  const map = new Map<T, number>();
  for (const item of items) map.set(item, (map.get(item) ?? 0) + 1);
  return map;
}

// 서버가 받은 자료를 검사한다. 이상하면 null.
// size는 모둠 지도의 크기. 모르면 가장 큰 지도 안인지만 본다.
export function parseProblems(value: unknown, needCells: boolean, size: MapSize = ANY_MAP): Problem[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_PROBLEMS) return null;
  const out: Problem[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { x, y, type, evidence } = item as Record<string, unknown>;
    if (!PROBLEM_TYPES.includes(type as ProblemType)) return null;
    if (typeof evidence !== "string" || !evidence.trim() || evidence.length > MAX_TEXT_LENGTH) return null;
    const cx = needCells ? x : 0;
    const cy = needCells ? y : 0;
    if (!Number.isInteger(cx) || !Number.isInteger(cy)) return null;
    if (!inSize(size, cx as number, cy as number)) return null;
    out.push({ id: String(out.length), x: cx as number, y: cy as number, type: type as ProblemType, evidence: evidence.trim() });
  }
  return out;
}

export function parseLanduse(value: unknown, grid: CellKind[][]): Landuse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Landuse = {};
  for (const [key, kind] of Object.entries(value as Record<string, unknown>)) {
    const m = /^(\d{1,2}),(\d{1,2})$/.exec(key);
    if (!m || !LANDUSE_ORDER.includes(kind as LanduseKind)) return null;
    const x = Number(m[1]);
    const y = Number(m[2]);
    if (!inSize(gridSize(grid), x, y)) return null;
    if (isWater(grid[y][x]) && kind !== "cons") continue;
    out[cellKey(x, y)] = kind as LanduseKind;
  }
  return out;
}

// 기록원의 답은 질문 1개여야 한다. 물음표가 없거나 여러 개면 고정 질문을 쓴다.
export function isSingleQuestion(text: string): boolean {
  const marks = text.match(/[?？]/g)?.length ?? 0;
  return marks === 1;
}

// 1단계 제출 조건(14장, LESSON 1블록): 문제가 1개 이상, 토지이용을 한 칸 이상 칠함, 근거와 이유, 문제 목록 글.
// 마을 기록원의 질문을 받았다면 답을 쓰고 고칠지 둘지도 정해야 한다. 질문을 받지 않았으면 그 검사는 건너뛴다.
export function socialSubmitProblem(state: {
  problems: Problem[];
  landuse: Landuse;
  landuseReason: string;
  problemList: string;
  recorder?: Partial<Record<RecorderStep, RecorderTurn>>;
}): string | null {
  if (state.problems.length === 0) return "지도에 문제를 1개 이상 찍어 주세요.";
  if (state.problems.some((p) => !p.evidence.trim())) return EMPTY_EVIDENCE_MESSAGE;
  if (Object.keys(state.landuse).length === 0) return "토지이용을 한 칸 이상 칠해 주세요. 붓을 고르고 지도 칸을 눌러 보세요.";
  if (!state.landuseReason.trim()) return "구역을 이렇게 나눈 이유를 써 주세요.";
  for (const step of ["evidence", "map"] as const) {
    const turn = state.recorder?.[step];
    if (!turn) continue;
    const what = step === "evidence" ? "문제" : "지도";
    if (!turn.answer.trim()) return `마을 기록원의 ${what} 질문에 우리 모둠의 답을 써 주세요.`;
    if (!turn.decision) return `마을 기록원의 ${what} 질문에 답한 뒤, ${what}를 고칠지 이대로 둘지 눌러 정해 주세요.`;
  }
  if (!state.problemList.trim()) return "모둠이 정한 문제 목록을 써 주세요.";
  return null;
}
