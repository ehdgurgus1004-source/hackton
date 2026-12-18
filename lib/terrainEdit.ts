// DESIGN.md 7장 '땅 바꾸기'. 원래 지도는 바꾸지 않고, 바꾼 칸(terrainEdits)만 덮어쓴 지도를 만든다.
import type { CellKind } from "@/lib/map";
import type { Landuse, PlacedFacility, ResidentHome } from "@/lib/rules";

export type ClearableKind = "F" | "M";
export type TerrainEdit = { from: ClearableKind; reason: string };
export type TerrainEdits = Record<string, TerrainEdit>; // 키는 "x,y"

export const MAX_CLEARED_CELLS = 8;
export const CLEAR_BLOCKED = {
  conserve: "여러분이 지키기로 한 땅이에요. 토지이용 지도를 먼저 고쳐 주세요.",
  limit: "땅은 8칸까지만 바꿀 수 있어요.",
  home: "여기는 주민 집이에요.",
  facility: "이미 시설이 있는 칸이에요.",
  kind: "숲과 산만 바꿀 수 있어요.",
  already: "이미 바꾼 땅이에요.",
  outside: "지도 밖이에요.",
} as const;

export type ClearCheck =
  | { ok: true }
  | { ok: false; reason: keyof typeof CLEAR_BLOCKED; message: string };

export function isClearable(kind: CellKind | undefined): kind is ClearableKind {
  return kind === "F" || kind === "M";
}

// 칸이 지도 안인지는 grid를 읽는 쪽이 본다(지도 크기는 지형마다 다르다).
function parseKey(key: string): [number, number] | null {
  const m = /^(\d{1,2}),(\d{1,2})$/.exec(key);
  if (!m) return null;
  return [Number(m[1]), Number(m[2])];
}

// 고른 땅은 규칙 검사에서 평지(P)다. 원본 grid는 바꾸지 않고 새 배열을 돌려준다.
export function applyTerrainEdits(grid: CellKind[][], edits: TerrainEdits | undefined | null): CellKind[][] {
  const next = grid.map((row) => row.slice());
  if (!edits) return next;
  for (const key of Object.keys(edits)) {
    const pos = parseKey(key);
    if (!pos) continue;
    const [x, y] = pos;
    if (isClearable(next[y]?.[x])) next[y][x] = "P";
  }
  return next;
}

// input.grid는 원래 지도(바뀌기 전)다.
export function canClear(
  input: {
    grid: CellKind[][];
    landuse: Landuse;
    facilities: PlacedFacility[];
    residents: ResidentHome[];
    terrainEdits?: TerrainEdits | null;
  },
  x: number,
  y: number,
): ClearCheck {
  const no = (reason: keyof typeof CLEAR_BLOCKED): ClearCheck => ({ ok: false, reason, message: CLEAR_BLOCKED[reason] });
  const kind = input.grid[y]?.[x];
  if (kind === undefined) return no("outside");
  const edits = input.terrainEdits ?? {};
  const key = `${x},${y}`;
  if (Object.hasOwn(edits, key)) return no("already");
  if (!isClearable(kind)) return no("kind");
  if (input.residents.some((r) => r.home.x === x && r.home.y === y)) return no("home");
  if (input.facilities.some((f) => f.x === x && f.y === y)) return no("facility");
  if (input.landuse[key] === "cons") return no("conserve");
  if (Object.keys(edits).length >= MAX_CLEARED_CELLS) return no("limit");
  return { ok: true };
}

export const CLEARED_NAME: Record<ClearableKind, string> = { F: "숲", M: "산" };
export const MAX_REASON_LENGTH = 60;

export type TerrainEditRow = { x: number; y: number; from: ClearableKind; fromName: string; reason: string };

// 바꾼 땅 목록(칸, 원래 땅, 이유). 포트폴리오, 교사 화면, 화면 목록이 함께 쓴다. 읽을 수 없는 항목은 건너뛴다.
export function terrainEditRows(edits: unknown): TerrainEditRow[] {
  if (!edits || typeof edits !== "object" || Array.isArray(edits)) return [];
  const rows: TerrainEditRow[] = [];
  for (const [key, value] of Object.entries(edits)) {
    const pos = parseKey(key);
    const v = value as Partial<TerrainEdit> | null;
    if (!pos || !v || (v.from !== "F" && v.from !== "M")) continue;
    rows.push({ x: pos[0], y: pos[1], from: v.from, fromName: CLEARED_NAME[v.from], reason: typeof v.reason === "string" ? v.reason : "" });
  }
  return rows.sort((a, b) => a.y - b.y || a.x - b.x);
}

export function remainingCells(edits: TerrainEdits | undefined | null): number {
  return Math.max(0, MAX_CLEARED_CELLS - Object.keys(edits ?? {}).length);
}

export type TerrainTap =
  | { kind: "ask"; x: number; y: number; from: ClearableKind }
  | { kind: "undo"; x: number; y: number }
  | { kind: "blocked"; message: string };

type TapInput = Parameters<typeof canClear>[0];

// '땅 고르기' 도구로 칸을 눌렀을 때 무엇을 할지. 이미 바꾼 칸은 시설이 없을 때만 되돌린다.
export function decideTerrainTap(input: TapInput, x: number, y: number): TerrainTap {
  const key = `${x},${y}`;
  if (input.terrainEdits && Object.hasOwn(input.terrainEdits, key)) {
    return input.facilities.some((f) => f.x === x && f.y === y)
      ? { kind: "blocked", message: CLEAR_BLOCKED.facility }
      : { kind: "undo", x, y };
  }
  const check = canClear(input, x, y);
  if (!check.ok) return { kind: "blocked", message: check.message };
  return { kind: "ask", x, y, from: input.grid[y][x] as ClearableKind };
}

// 이유가 비면 바꾸지 않는다(null). 새 객체를 돌려주고 원래 것은 고치지 않는다.
export function withTerrainEdit(edits: TerrainEdits, x: number, y: number, from: ClearableKind, reason: string): TerrainEdits | null {
  const text = reason.trim().slice(0, MAX_REASON_LENGTH);
  return text ? { ...edits, [`${x},${y}`]: { from, reason: text } } : null;
}

export function withoutTerrainEdit(edits: TerrainEdits, x: number, y: number): TerrainEdits {
  const next = { ...edits };
  delete next[`${x},${y}`];
  return next;
}

export function validateTerrainEdits(
  grid: CellKind[][],
  residents: ResidentHome[],
  value: unknown,
): { ok: true } | { ok: false; message: string } {
  const bad = (message: string) => ({ ok: false as const, message });
  if (!value || typeof value !== "object" || Array.isArray(value)) return bad("바꾼 땅 기록이 올바르지 않아요.");
  const entries = Object.entries(value);
  if (entries.length > MAX_CLEARED_CELLS) return bad(CLEAR_BLOCKED.limit);
  for (const [key, edit] of entries) {
    const pos = parseKey(key);
    if (!pos) return bad(CLEAR_BLOCKED.outside);
    const kind = grid[pos[1]]?.[pos[0]];
    if (kind === undefined) return bad(CLEAR_BLOCKED.outside);
    if (!isClearable(kind)) return bad(CLEAR_BLOCKED.kind);
    const e = edit as Partial<TerrainEdit> | null;
    if (!e || typeof e !== "object" || e.from !== kind) return bad("바꾼 땅 기록이 올바르지 않아요.");
    if (typeof e.reason !== "string" || !e.reason.trim() || e.reason.length > MAX_REASON_LENGTH) return bad("바꾼 이유를 한 줄 써 주세요.");
    if (residents.some((r) => r.home.x === pos[0] && r.home.y === pos[1])) return bad(CLEAR_BLOCKED.home);
  }
  return { ok: true };
}
