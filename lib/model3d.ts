// DESIGN.md 8장 '3D 둘러보기'. 모양 자료는 data/prepared/facilities-extra.json을 그대로 읽는다.
import extra from "@/data/prepared/facilities-extra.json";
import type { CellKind } from "@/lib/map";

export type RoofShape = "flat" | "gable" | "round";

export type FacilityDetail = { kind: "band" | "awning" | "frame"; color: string };

export type BuildingModel = {
  kind: "building";
  floors: number;
  wall: string;
  glass: boolean;
  roof: RoofShape;
  roofColor: string;
  detail: FacilityDetail | null;
};

export type FlatKind =
  | "road"
  | "light"
  | "bike"
  | "levee"
  | "pool"
  | "trees"
  | "dock"
  | "bus_stop"
  | "solar"
  | "wind";

export type FacilityModel = BuildingModel | { kind: "flat"; shape: FlatKind };

export const FLOOR_HEIGHT = 0.6;
export const WINDOW_COLOR = "#8ecbe0";

// 값이 없는 시설(새 시설 제안 포함)은 1층, 회색 벽, 평지붕.
export const DEFAULT_BUILDING: BuildingModel = {
  kind: "building",
  floors: 1,
  wall: "#cfc9b8",
  glass: false,
  roof: "flat",
  roofColor: "#d8d2c0",
  detail: null,
};

// json의 flat3d는 문서의 설명 문장이라 문장을 모양 이름으로 바꾼다.
const FLAT_BY_TEXT: Record<string, FlatKind> = {
  "짙은 회색 판": "road",
  "밝은 회색 판": "light",
  "밝은 회색 판, 가운데 초록 줄": "bike",
  "낮고 긴 붉은 둑": "levee",
  "회색 테두리 안의 파란 판": "pool",
  "풀밭 위 작은 나무 3~4그루": "trees",
  "물 위의 회색 판": "dock",
  "회색 판 위 작은 지붕": "bus_stop",
  "풀밭 위 비스듬한 남색 판 4장": "solar",
  "흰 가는 기둥과 날개 3개": "wind",
};

const DETAIL_BY_TEXT: Record<string, FacilityDetail> = {
  "위쪽에 빨간 띠": { kind: "band", color: "#b8443f" },
  "파란 차양": { kind: "awning", color: "#3f6fb8" },
  "초록 차양": { kind: "awning", color: "#4f9a55" },
  "주황 차양": { kind: "awning", color: "#d99a55" },
  "빨간 창틀": { kind: "frame", color: "#b8443f" },
};

type ExtraFacility = {
  id: string;
  model3d?: {
    floors: number;
    wall: string;
    glass: boolean;
    roof: string;
    roofColor: string;
    detail?: string;
  };
  flat3d?: string;
};

function isRoof(r: string): r is RoofShape {
  return r === "flat" || r === "gable" || r === "round";
}

function toModel(f: ExtraFacility): FacilityModel | null {
  if (f.model3d) {
    const m = f.model3d;
    return {
      kind: "building",
      floors: m.floors,
      wall: m.wall,
      glass: m.glass,
      roof: isRoof(m.roof) ? m.roof : "flat",
      roofColor: m.roofColor,
      detail: m.detail ? (DETAIL_BY_TEXT[m.detail] ?? null) : null,
    };
  }
  if (f.flat3d) {
    const shape = FLAT_BY_TEXT[f.flat3d];
    return shape ? { kind: "flat", shape } : null;
  }
  return null;
}

const MODEL_BY_ID: Record<string, FacilityModel> = Object.fromEntries(
  (extra.facilities as ExtraFacility[]).flatMap((f) => {
    const m = toModel(f);
    return m ? [[f.id, m]] : [];
  }),
);

export function facilityModel(type: string): FacilityModel {
  return MODEL_BY_ID[type] ?? DEFAULT_BUILDING;
}

export type TerrainShape = { height: number; color: string };

const TERRAIN_BY_CODE = Object.fromEntries(
  extra.terrains.map((t) => [t.code, { height: t.height3d, color: t.color3d }]),
) as Record<CellKind, TerrainShape>;

export function terrainShape(kind: CellKind): TerrainShape {
  return TERRAIN_BY_CODE[kind];
}

// 3단계에서 고른 땅: 나무와 산 덩어리 없이 낮은 흙빛 판.
export const CLEARED_SHAPE: TerrainShape = { height: 0.2, color: "#a67c52" };
export const CLEARED_COLOR = CLEARED_SHAPE.color;

export function terrainShapeAt(kind: CellKind, cleared: boolean): TerrainShape {
  return cleared ? CLEARED_SHAPE : terrainShape(kind);
}

// 주민 조사(1차시)의 3D 주민. 단순한 사람 모양이고 자리 번호마다 옷 색이 다르다. 높이는 칸 한 변이 1일 때의 값.
export type VillagerLook = { shirt: string; pants: string; hair: string; skin: string };

const VILLAGER_LOOKS: VillagerLook[] = [
  { shirt: "#3f6fb8", pants: "#4b4b5a", hair: "#e5e5e5", skin: "#f2c9a0" },
  { shirt: "#e0605c", pants: "#2f3b52", hair: "#2b2118", skin: "#f2c9a0" },
  { shirt: "#d99a55", pants: "#5a4632", hair: "#4a2f1d", skin: "#f5d0b0" },
  { shirt: "#4f9a55", pants: "#3a3a3a", hair: "#1f1f1f", skin: "#e8b88c" },
];

export function villagerLook(seat: number): VillagerLook {
  return VILLAGER_LOOKS[(Math.max(1, seat) - 1) % VILLAGER_LOOKS.length];
}

export const VILLAGER_HEIGHT = 0.95;
