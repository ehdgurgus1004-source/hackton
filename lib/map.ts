import type { LanduseKind } from "@/data/seeds";
import { TERRAINS, type TerrainId } from "@/data/terrains";

// DESIGN.md 5장. 왼쪽 위가 (0,0). 지도 크기는 지형마다 다르다(대부분 16x12, 평창은 32x24).
// 칸 수는 지도 배열의 길이로 읽는다. 지형을 모르는 자리의 입력 검사만 아래 최대 크기를 쓴다.
export const MAX_MAP_WIDTH = 32;
export const MAX_MAP_HEIGHT = 24;

export type MapSize = { width: number; height: number };

export function gridSize(grid: readonly (readonly unknown[])[]): MapSize {
  return { width: grid[0]?.length ?? 0, height: grid.length };
}

export function mapSize(terrainId: TerrainId): MapSize {
  const rows = TERRAINS[terrainId]?.map;
  if (!rows?.length) return { width: MAX_MAP_WIDTH, height: MAX_MAP_HEIGHT };
  return { width: rows[0].length, height: rows.length };
}

export function inSize(size: MapSize, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < size.width && y >= 0 && y < size.height;
}

export type CellKind = "P" | "F" | "M" | "T" | "S" | "R" | "L" | "W";

export type CellKindInfo = {
  name: string;
  color: string;
  emoji: string;
};

// 평면 보기에서 쓰는 칸 색과 emoji. 흑백 인쇄에서도 구별되게 emoji를 함께 둔다.
export const CELL_KINDS: Record<CellKind, CellKindInfo> = {
  P: { name: "평지", color: "#cfe6a6", emoji: "" },
  F: { name: "숲", color: "#5f9e57", emoji: "🌲" },
  M: { name: "산", color: "#9a8a76", emoji: "⛰️" },
  T: { name: "갯벌", color: "#a7977a", emoji: "🦪" },
  S: { name: "모래사장", color: "#ecd8a0", emoji: "🏖️" },
  R: { name: "하천", color: "#6db3ea", emoji: "〰️" },
  L: { name: "석호", color: "#57b8c2", emoji: "🪷" },
  W: { name: "바다", color: "#2f6fb3", emoji: "🌊" },
};

export const CELL_KIND_ORDER: CellKind[] = ["P", "F", "M", "T", "S", "R", "L", "W"];

// 토지이용 층(반투명으로 덧칠한다). 흑백 인쇄에서도 보이게 무늬 글자를 함께 둔다.
export const LANDUSE_KINDS: Record<LanduseKind, { name: string; color: string; mark: string }> = {
  res: { name: "주거", color: "rgba(250, 204, 21, 0.45)", mark: "주" },
  ind: { name: "산업", color: "rgba(168, 85, 247, 0.4)", mark: "산" },
  green: { name: "녹지", color: "rgba(34, 197, 94, 0.42)", mark: "녹" },
  com: { name: "상업", color: "rgba(239, 68, 68, 0.38)", mark: "상" },
  prob: { name: "문제", color: "rgba(249, 115, 22, 0.5)", mark: "문" },
  cons: { name: "보전", color: "rgba(30, 64, 175, 0.38)", mark: "보" },
};

export const LANDUSE_ORDER: LanduseKind[] = ["res", "ind", "green", "com", "prob", "cons"];

// 학생 화면의 구역 이름 옆에 붙이는 쉬운 설명
export const LANDUSE_HELP: Record<LanduseKind, string> = {
  res: "사람이 사는 집과 동네",
  ind: "공장, 일터, 농사 시설",
  green: "숲, 공원, 쉬는 땅",
  com: "가게, 시장, 식당",
  prob: "주민 조사로 찾은 문제가 있는 곳",
  cons: "그대로 지키는 땅(물가, 산)",
};

function isCellKind(c: string): c is CellKind {
  return c in CELL_KINDS;
}

export function parseMap(rows: string[]): CellKind[][] {
  if (rows.length === 0 || rows.length > MAX_MAP_HEIGHT) {
    throw new Error(`지도는 1~${MAX_MAP_HEIGHT}줄이어야 합니다: ${rows.length}줄`);
  }
  const width = rows[0].length;
  return rows.map((row, y) => {
    if (row.length !== width || width > MAX_MAP_WIDTH) {
      throw new Error(`지도 ${y}번째 줄은 첫 줄과 같은 ${width}글자(최대 ${MAX_MAP_WIDTH})여야 합니다: ${row.length}글자`);
    }
    return row.split("").map((c, x) => {
      if (!isCellKind(c)) throw new Error(`(${x}, ${y}) 칸의 글자 '${c}'를 알 수 없습니다`);
      return c;
    });
  });
}

export function getTerrainGrid(terrainId: TerrainId): CellKind[][] {
  return parseMap(TERRAINS[terrainId].map);
}
