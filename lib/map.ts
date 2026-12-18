import type { LanduseKind } from "@/data/seeds";
import { TERRAINS, type TerrainId } from "@/data/terrains";

// DESIGN.md 5장. 왼쪽 위가 (0,0), 가로 16칸, 세로 12칸.
export const MAP_WIDTH = 16;
export const MAP_HEIGHT = 12;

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
  com: { name: "상업", color: "rgba(239, 68, 68, 0.38)", mark: "상" },
  green: { name: "녹지", color: "rgba(34, 197, 94, 0.42)", mark: "녹" },
  cons: { name: "보전", color: "rgba(30, 64, 175, 0.38)", mark: "보" },
};

export const LANDUSE_ORDER: LanduseKind[] = ["res", "com", "green", "cons"];

function isCellKind(c: string): c is CellKind {
  return c in CELL_KINDS;
}

export function parseMap(rows: string[]): CellKind[][] {
  if (rows.length !== MAP_HEIGHT) {
    throw new Error(`지도는 ${MAP_HEIGHT}줄이어야 합니다: ${rows.length}줄`);
  }
  return rows.map((row, y) => {
    if (row.length !== MAP_WIDTH) {
      throw new Error(`지도 ${y}번째 줄은 ${MAP_WIDTH}글자여야 합니다: ${row.length}글자`);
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
