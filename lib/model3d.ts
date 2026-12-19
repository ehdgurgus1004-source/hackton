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
export type HairStyle = "short" | "cap" | "long" | "bun";
export type VillagerLook = {
  shirt: string;
  pants: string;
  hair: string;
  skin: string;
  shoes: string;
  style: HairStyle;
  // 밀짚모자, 가방 같은 소품
  extra: "hat" | "bag" | "scarf" | "none";
  extraColor: string;
};

const VILLAGER_LOOKS: VillagerLook[] = [
  { shirt: "#5b8fd6", pants: "#5b5b6a", hair: "#e9e9e9", skin: "#f2c9a0", shoes: "#6b4a2f", style: "short", extra: "hat", extraColor: "#e2c275" },
  { shirt: "#f2b441", pants: "#34425e", hair: "#2b2118", skin: "#f5d0b0", shoes: "#d9534f", style: "cap", extra: "bag", extraColor: "#d9534f" },
  { shirt: "#e8736f", pants: "#6b5a46", hair: "#6a3b1f", skin: "#f5d0b0", shoes: "#4a3a2c", style: "long", extra: "scarf", extraColor: "#fff4d6" },
  { shirt: "#5fae68", pants: "#3f3f4a", hair: "#222222", skin: "#e8b88c", shoes: "#2f3b52", style: "bun", extra: "none", extraColor: "#ffffff" },
];

export function villagerLook(seat: number): VillagerLook {
  return VILLAGER_LOOKS[(Math.max(1, seat) - 1) % VILLAGER_LOOKS.length];
}

export const VILLAGER_HEIGHT = 0.95;

// ---------- 지도 크기: MAP_WIDTH/MAP_HEIGHT가 아니라 grid 배열에서 읽는다 ----------

type Grid = readonly (readonly CellKind[])[];

export function gridSize(grid: Grid): { w: number; h: number } {
  return { w: grid[0]?.length ?? 0, h: grid.length };
}

// 칸 (x, y)의 가운데 월드 좌표 [x, z]. 지도 전체가 원점 가운데에 놓인다.
export function cellCenterOf(x: number, y: number, w: number, h: number): [number, number] {
  return [x - w / 2 + 0.5, y - h / 2 + 0.5];
}

export function worldCellOf(wx: number, wz: number, w: number, h: number): { x: number; y: number } | null {
  const x = Math.floor(wx + w / 2);
  const y = Math.floor(wz + h / 2);
  return x >= 0 && x < w && y >= 0 && y < h ? { x, y } : null;
}

export type CameraView = "start" | "top" | "south";

// 16x12를 1로 보고 지도가 커진 만큼 카메라도 물러난다.
export function mapScale(w: number, h: number): number {
  return Math.max(1, w / 16, h / 12);
}

export function cameraPosition(view: CameraView, w: number, h: number): [number, number, number] {
  const s = mapScale(w, h);
  if (view === "top") return [0, 20 * s, 0.01];
  if (view === "south") return [0, 7 * s, 15 * s];
  return [9 * s, 11 * s, 13 * s];
}

export function distanceLimits(w: number, h: number): { min: number; max: number } {
  return { min: 4, max: 40 * mapScale(w, h) };
}

export function clampTargetTo(x: number, z: number, w: number, h: number): [number, number] {
  return [Math.min(w / 2, Math.max(-w / 2, x)), Math.min(h / 2, Math.max(-h / 2, z))];
}

// ---------- 부드러운 지형(높이맵) ----------

export function hash2(x: number, y: number, seed = 0): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1103515245);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smooth01(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

export function vnoise(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth01(x - ix);
  const fy = smooth01(y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export const WATER_LEVEL = 0.08;
const WATER_BED: Record<string, number> = { R: -0.1, L: -0.2, W: -0.3 };
const WATER_COLOR: Record<string, string> = { R: "#5cb6e6", L: "#52b5c4", W: "#2f78bd" };
const BED_COLOR: Record<string, string> = { R: "#d2c58f", L: "#b9b98a", W: "#9fae8e" };
const SAND = "#e3d49c";
const ROCK = "#a69c88";
const FIELD_SOIL = "#b48b55";

export const isWaterKind = (k: CellKind) => k === "R" || k === "L" || k === "W";

export type HeightField = {
  w: number;
  h: number;
  kinds: Grid;
  cleared: boolean[][];
  field: boolean[][];
  nodes: Float32Array;
  cellColors: Float32Array;
};

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function blur(src: Float32Array, nw: number, nh: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let j = 0; j < nh; j++) {
    for (let i = 0; i < nw; i++) {
      let sum = 0;
      let wt = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          const jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= nw || jj >= nh) continue;
          const k = (di === 0 ? 2 : 1) * (dj === 0 ? 2 : 1);
          sum += src[jj * nw + ii] * k;
          wt += k;
        }
      }
      out[j * nw + i] = sum / wt;
    }
  }
  return out;
}

function nearWater(kinds: Grid, x: number, y: number): boolean {
  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].some(([dx, dy]) => {
    const k = kinds[y + dy]?.[x + dx];
    return k !== undefined && isWaterKind(k);
  });
}

// 평지 가운데 덩어리로 모인 칸은 밭이 된다. 같은 지도는 늘 같은 자리에 밭이 생긴다.
function isFieldCell(kinds: Grid, x: number, y: number): boolean {
  return kinds[y][x] === "P" && !nearWater(kinds, x, y) && vnoise(x * 0.33 + 5.2, y * 0.33 + 1.7, 11) > 0.68;
}

// cleared(x, y)가 참인 칸은 3단계에서 고른 땅이라 낮은 흙판이 된다.
export function buildHeightField(grid: Grid, isCleared: (x: number, y: number) => boolean = () => false): HeightField {
  const { w, h } = gridSize(grid);
  const nw = w + 1;
  const nh = h + 1;
  const cleared = grid.map((row, y) => row.map((_, x) => isCleared(x, y)));
  const field = grid.map((row, y) => row.map((_, x) => !cleared[y][x] && isFieldCell(grid, x, y)));
  const isM = (x: number, y: number) => grid[y][x] === "M" && !cleared[y][x];

  let raw: Float32Array = new Float32Array(nw * nh);
  let mf: Float32Array = new Float32Array(nw * nh);
  const shore = new Int8Array(nw * nh); // 0 물 없음, 1 물가 모서리, 2 물 속
  for (let j = 0; j < nh; j++) {
    for (let i = 0; i < nw; i++) {
      let sum = 0;
      let ms = 0;
      let n = 0;
      let wet = 0;
      for (const dy of [-1, 0]) {
        for (const dx of [-1, 0]) {
          const x = i + dx;
          const y = j + dy;
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const kind = grid[y][x];
          sum += cleared[y][x] ? CLEARED_SHAPE.height : isWaterKind(kind) ? WATER_BED[kind] : terrainShape(kind).height;
          ms += isM(x, y) ? 1 : 0;
          if (isWaterKind(kind)) wet++;
          n++;
        }
      }
      raw[j * nw + i] = sum / n;
      mf[j * nw + i] = ms / n;
      shore[j * nw + i] = wet === 0 ? 0 : wet === n ? 2 : 1;
    }
  }
  raw = blur(raw, nw, nh);
  mf = blur(blur(mf, nw, nh), nw, nh);

  const nodes = new Float32Array(nw * nh);
  for (let j = 0; j < nh; j++) {
    for (let i = 0; i < nw; i++) {
      const k = j * nw + i;
      let v = raw[k];
      // 물이 닿는 모서리는 물높이 아래로 눌러, 폭이 한 칸인 강에도 물이 고이게 한다.
      if (shore[k] === 1) v = Math.min(v, 0);
      else if (shore[k] === 2) v = Math.min(v, -0.1);
      const land = smooth01(v / 0.25);
      v += (vnoise(i * 0.7 + 3.1, j * 0.7, 1) - 0.5) * 0.16 * land;
      v += mf[k] * mf[k] * 1.5 + mf[k] * (vnoise(i * 0.9, j * 0.9 + 7, 2) - 0.5) * 0.9;
      nodes[k] = v;
    }
  }

  const cellColors = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const kind = grid[y][x];
      let rgb: [number, number, number];
      if (cleared[y][x]) rgb = toRgb(CLEARED_COLOR);
      else if (isWaterKind(kind)) rgb = toRgb(BED_COLOR[kind]);
      else if (field[y][x]) rgb = toRgb(FIELD_SOIL);
      else {
        rgb = toRgb(terrainShape(kind).color);
        if ((kind === "P" || kind === "F" || kind === "T") && nearWater(grid, x, y)) rgb = mixRgb(rgb, toRgb(SAND), 0.55);
      }
      cellColors.set(rgb, (y * w + x) * 3);
    }
  }
  return { w, h, kinds: grid, cleared, field, nodes, cellColors };
}

// 월드 좌표 (wx, wz)에서 땅 높이(칸 사이를 부드럽게 이어 읽는다).
export function heightAt(hf: HeightField, wx: number, wz: number): number {
  const gx = Math.min(hf.w, Math.max(0, wx + hf.w / 2));
  const gz = Math.min(hf.h, Math.max(0, wz + hf.h / 2));
  const i = Math.min(hf.w - 1, Math.floor(gx));
  const j = Math.min(hf.h - 1, Math.floor(gz));
  const fx = gx - i;
  const fz = gz - j;
  const nw = hf.w + 1;
  const a = hf.nodes[j * nw + i];
  const b = hf.nodes[j * nw + i + 1];
  const c = hf.nodes[(j + 1) * nw + i];
  const d = hf.nodes[(j + 1) * nw + i + 1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

// 칸 네 모서리 가운데 가장 높은 곳. 시설, 표시판을 놓을 높이.
export function cellTop(hf: HeightField, x: number, y: number): number {
  const nw = hf.w + 1;
  return Math.max(hf.nodes[y * nw + x], hf.nodes[y * nw + x + 1], hf.nodes[(y + 1) * nw + x], hf.nodes[(y + 1) * nw + x + 1]);
}

export function terrainColorAt(hf: HeightField, wx: number, wz: number, height: number): [number, number, number] {
  const u = Math.min(hf.w - 1, Math.max(0, wx + hf.w / 2 - 0.5));
  const v = Math.min(hf.h - 1, Math.max(0, wz + hf.h / 2 - 0.5));
  const i = Math.min(hf.w - 2 < 0 ? 0 : hf.w - 2, Math.floor(u));
  const j = Math.min(hf.h - 2 < 0 ? 0 : hf.h - 2, Math.floor(v));
  const fx = smooth01(u - i);
  const fz = smooth01(v - j);
  const at = (x: number, y: number) => {
    const xx = Math.min(hf.w - 1, x);
    const yy = Math.min(hf.h - 1, y);
    const o = (yy * hf.w + xx) * 3;
    return [hf.cellColors[o], hf.cellColors[o + 1], hf.cellColors[o + 2]] as [number, number, number];
  };
  const top = mixRgb(at(i, j), at(i + 1, j), fx);
  const bottom = mixRgb(at(i, j + 1), at(i + 1, j + 1), fx);
  let c = mixRgb(top, bottom, fz);
  if (height > 0.7) c = mixRgb(c, toRgb(ROCK), smooth01((height - 0.7) / 2) * 0.85);
  const shade = 1 + (vnoise(wx * 2.3, wz * 2.3, 5) - 0.5) * 0.12;
  return [c[0] * shade, c[1] * shade, c[2] * shade];
}

export type MeshArrays = { positions: Float32Array; colors: Float32Array; indices: Uint32Array };

export const TERRAIN_SUB = 4;
const SKIRT_Y = -0.9;
const SKIRT_COLOR = toRgb("#7b5f45");

// 칸마다 TERRAIN_SUB x TERRAIN_SUB 조각으로 나눈 하나의 땅 그물. 가장자리에는 아래로 내려가는 치마를 둘러 속이 비어 보이지 않게 한다.
export function buildTerrainMesh(hf: HeightField, sub = TERRAIN_SUB): MeshArrays {
  const nx = hf.w * sub + 1;
  const nz = hf.h * sub + 1;
  const top = nx * nz;
  const skirt = 2 * (nx + nz);
  const positions = new Float32Array((top + skirt) * 3);
  const colors = new Float32Array((top + skirt) * 3);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const wx = -hf.w / 2 + i / sub;
      const wz = -hf.h / 2 + j / sub;
      const y = heightAt(hf, wx, wz);
      const o = (j * nx + i) * 3;
      positions.set([wx, y, wz], o);
      colors.set(terrainColorAt(hf, wx, wz, y), o);
    }
  }
  const indices: number[] = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = (j + 1) * nx + i;
      const c = j * nx + i + 1;
      const d = (j + 1) * nx + i + 1;
      indices.push(a, b, c, c, b, d);
    }
  }
  let next = top;
  const edge = (ids: number[], flip: boolean) => {
    const low = ids.map((id) => {
      const o = next * 3;
      positions.set([positions[id * 3], SKIRT_Y, positions[id * 3 + 2]], o);
      colors.set(SKIRT_COLOR, o);
      return next++;
    });
    for (let k = 0; k < ids.length - 1; k++) {
      const [a, a2, b, b2] = [ids[k], ids[k + 1], low[k], low[k + 1]];
      if (flip) indices.push(a, b, a2, a2, b, b2);
      else indices.push(a, a2, b, a2, b2, b);
    }
  };
  edge(Array.from({ length: nx }, (_, i) => i), false);
  edge(Array.from({ length: nx }, (_, i) => (nz - 1) * nx + i), true);
  edge(Array.from({ length: nz }, (_, j) => j * nx), true);
  edge(Array.from({ length: nz }, (_, j) => j * nx + nx - 1), false);
  return { positions, colors, indices: Uint32Array.from(indices) };
}

// ---------- 물 ----------

export const WATER_SUB = 2;

export function waveY(x: number, z: number, t: number): number {
  return WATER_LEVEL + 0.018 * Math.sin(x * 1.9 + t * 1.3) + 0.014 * Math.sin(z * 2.4 - t * 1.0 + x * 0.7);
}

export function waveSlope(x: number, z: number, t: number): [number, number] {
  const dx = 0.018 * 1.9 * Math.cos(x * 1.9 + t * 1.3) + 0.014 * 0.7 * Math.cos(z * 2.4 - t * 1.0 + x * 0.7);
  const dz = 0.014 * 2.4 * Math.cos(z * 2.4 - t * 1.0 + x * 0.7);
  return [dx, dz];
}

// 물 칸과 그 둘레 한 칸(땅 밑에 숨어 물가선을 만든다)만 덮는 그물. 높이는 매 장면 waveY로 바꾼다.
export function buildWaterMesh(hf: HeightField): (MeshArrays & { count: number }) | null {
  const sub = WATER_SUB;
  const nx = hf.w * sub + 1;
  const nz = hf.h * sub + 1;
  const near = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const k = hf.kinds[y + dy]?.[x + dx];
        if (k !== undefined && isWaterKind(k)) return true;
      }
    }
    return false;
  };
  const indices: number[] = [];
  for (let y = 0; y < hf.h; y++) {
    for (let x = 0; x < hf.w; x++) {
      if (!near(x, y)) continue;
      for (let sj = 0; sj < sub; sj++) {
        for (let si = 0; si < sub; si++) {
          const i = x * sub + si;
          const j = y * sub + sj;
          const a = j * nx + i;
          const b = (j + 1) * nx + i;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
  }
  if (indices.length === 0) return null;
  const positions = new Float32Array(nx * nz * 3);
  const colors = new Float32Array(nx * nz * 3);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const o = (j * nx + i) * 3;
      positions.set([-hf.w / 2 + i / sub, WATER_LEVEL, -hf.h / 2 + j / sub], o);
      let kind = "R";
      const cx = Math.floor(i / sub);
      const cy = Math.floor(j / sub);
      for (const [dx, dy] of [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
      ]) {
        const k = hf.kinds[Math.min(hf.h - 1, Math.max(0, cy + dy))]?.[Math.min(hf.w - 1, Math.max(0, cx + dx))];
        if (k !== undefined && isWaterKind(k)) {
          kind = k;
          break;
        }
      }
      colors.set(toRgb(WATER_COLOR[kind]), o);
    }
  }
  return { positions, colors, indices: Uint32Array.from(indices), count: nx * nz };
}

// ---------- 다리 ----------

// 물 칸에 놓인 길 시설은 물에 잠긴 땅 블록이 아니라 물 위에 뜬 다리 상판으로 그린다.
export const WATER_PATH_TYPES: ReadonlySet<string> = new Set(["bridge", "road", "walkway", "bike_path"]);
// 상판 윗면은 다리 칸의 y + BRIDGE_SURFACE. 땅 위 도로(짙은 회색 판)의 윗면과 같은 값이다.
export const BRIDGE_SURFACE = 0.04;
// 물결(WATER_LEVEL ± 0.03)보다 늘 위에 보이는 가장 낮은 상판 높이와, 산 옆에서도 너무 솟지 않게 하는 가장 높은 높이.
export const BRIDGE_DECK_MIN = WATER_LEVEL + 0.18;
const BRIDGE_DECK_MAX = 0.7;

// axis: 사람이 건너는 방향(x는 동서, z는 남북). ends: [음의 쪽, 양의 쪽] 끝이 땅에 닿으면 참(교대를 그린다).
export type BridgeSpan = { y: number; axis: "x" | "z"; ends: [boolean, boolean] };

// 이어진 물 위 다리 칸을 한 덩어리로 보고, 덩어리마다 높이와 방향을 하나로 정한다. 그래야 상판이 끊기지 않는다.
// 높이는 다리 끝이 닿는 땅 칸의 높이(그 칸의 도로 윗면과 같다)에 맞춘다.
export function bridgeLayout(hf: HeightField, facilities: readonly { type: string; x: number; y: number }[]): Map<string, BridgeSpan> {
  const out = new Map<string, BridgeSpan>();
  const key = (x: number, y: number) => `${x},${y}`;
  const isWater = (x: number, y: number) => {
    const k = hf.kinds[y]?.[x];
    return k !== undefined && isWaterKind(k);
  };
  const isLand = (x: number, y: number) => {
    const k = hf.kinds[y]?.[x];
    return k !== undefined && !isWaterKind(k);
  };
  const deck = new Set<string>();
  const pathOnLand = new Set<string>();
  for (const f of facilities) {
    if (!WATER_PATH_TYPES.has(f.type)) continue;
    if (isWater(f.x, f.y)) deck.add(key(f.x, f.y));
    else pathOnLand.add(key(f.x, f.y));
  }
  const seen = new Set<string>();
  for (const start of deck) {
    if (seen.has(start)) continue;
    const cells: [number, number][] = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const [x, y] = stack.pop()!.split(",").map(Number);
      cells.push([x, y]);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const k = key(x + dx, y + dy);
        if (deck.has(k) && !seen.has(k)) {
          seen.add(k);
          stack.push(k);
        }
      }
    }
    // 방향: 덩어리가 길게 뻗은 쪽. 한 칸짜리처럼 정할 수 없으면 땅(길이 있으면 더 크게)이 닿는 쪽.
    const xs = cells.map((c) => c[0]);
    const ys = cells.map((c) => c[1]);
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanZ = Math.max(...ys) - Math.min(...ys);
    const landScore = (dx: number, dy: number) =>
      cells.reduce((s, [x, y]) => {
        let n = 0;
        for (const sgn of [1, -1]) {
          const nx = x + dx * sgn;
          const ny = y + dy * sgn;
          if (isLand(nx, ny)) n += pathOnLand.has(key(nx, ny)) ? 2 : 1;
        }
        return s + n;
      }, 0);
    const axis: "x" | "z" =
      spanX !== spanZ ? (spanX > spanZ ? "x" : "z") : landScore(0, 1) > landScore(1, 0) ? "z" : "x";
    const [dx, dy] = axis === "x" ? [1, 0] : [0, 1];
    let top = -Infinity;
    for (const [x, y] of cells) {
      for (const sgn of [1, -1]) {
        const nx = x + dx * sgn;
        const ny = y + dy * sgn;
        if (isLand(nx, ny)) top = Math.max(top, cellTop(hf, nx, ny));
      }
    }
    const y = Math.min(BRIDGE_DECK_MAX, Math.max(BRIDGE_DECK_MIN, top));
    for (const [x, cy] of cells) {
      out.set(key(x, cy), { y, axis, ends: [isLand(x - dx, cy - dy), isLand(x + dx, cy + dy)] });
    }
  }
  return out;
}

// 행인이 밟는 높이: 다리 칸에서는 상판 윗면, 다리와 이어진 땅 칸의 끝자락에서는 상판으로 올라가는 비탈.
export function groundWithBridges(hf: HeightField, bridges: ReadonlyMap<string, BridgeSpan>): (wx: number, wz: number) => number {
  if (bridges.size === 0) return (wx, wz) => heightAt(hf, wx, wz);
  return (wx, wz) => {
    const gx = wx + hf.w / 2;
    const gz = wz + hf.h / 2;
    const cx = Math.floor(gx);
    const cy = Math.floor(gz);
    const here = bridges.get(`${cx},${cy}`);
    if (here) return here.y + BRIDGE_SURFACE;
    let g = heightAt(hf, wx, wz);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const b = bridges.get(`${cx + dx},${cy + dy}`);
      if (!b || (b.axis === "x") !== (dx !== 0)) continue;
      // 이웃 다리 칸과 맞닿은 변까지의 거리(0~1)
      const d = dx === 1 ? cx + 1 - gx : dx === -1 ? gx - cx : dy === 1 ? cy + 1 - gz : gz - cy;
      g = Math.max(g, b.y + BRIDGE_SURFACE - d * 0.6);
    }
    return g;
  };
}

// ---------- 나무, 풀, 꽃, 밭 ----------

export type Scatter = { x: number; y: number; z: number; scale: number; rot: number; tint: number };
export type Decor = {
  conifers: Scatter[];
  broadleaves: Scatter[];
  tufts: Scatter[];
  flowers: Scatter[];
  rows: Scatter[];
};

// blocked: 시설이 놓인 칸("x,y"). 그 칸에는 나무, 풀, 밭 줄무늬를 두지 않는다.
export function scatterDecor(hf: HeightField, blocked: ReadonlySet<string> = new Set()): Decor {
  const out: Decor = { conifers: [], broadleaves: [], tufts: [], flowers: [], rows: [] };
  const spot = (x: number, y: number, seed: number, margin = 0.1): Scatter => {
    const wx = -hf.w / 2 + x + margin + hash2(x, y, seed) * (1 - 2 * margin);
    const wz = -hf.h / 2 + y + margin + hash2(x, y, seed + 100) * (1 - 2 * margin);
    return {
      x: wx,
      z: wz,
      y: heightAt(hf, wx, wz),
      scale: 0.75 + hash2(x, y, seed + 200) * 0.6,
      rot: hash2(x, y, seed + 300) * Math.PI * 2,
      tint: hash2(x, y, seed + 400),
    };
  };
  for (let y = 0; y < hf.h; y++) {
    for (let x = 0; x < hf.w; x++) {
      if (blocked.has(`${x},${y}`) || hf.cleared[y][x]) continue;
      const kind = hf.kinds[y][x];
      if (kind === "F") {
        for (let n = 0; n < 5; n++) {
          const s = spot(x, y, n * 7 + 1, 0.12);
          (s.y > 0.7 || hash2(x, y, n + 50) < 0.45 ? out.conifers : out.broadleaves).push(s);
        }
        out.tufts.push(spot(x, y, 61), spot(x, y, 62));
      } else if (kind === "M") {
        for (let n = 0; n < 3; n++) {
          const s = spot(x, y, n * 5 + 3, 0.15);
          if (s.y < 1.9 && hash2(x, y, n + 70) < 0.6) out.conifers.push({ ...s, scale: s.scale * 0.85 });
        }
      } else if (kind === "P") {
        if (hf.field[y][x]) {
          const [cx, cz] = cellCenterOf(x, y, hf.w, hf.h);
          for (let r = 0; r < 5; r++) {
            const wz = cz - 0.36 + r * 0.18;
            out.rows.push({ x: cx, z: wz, y: heightAt(hf, cx, wz), scale: 1, rot: 0, tint: r % 2 });
          }
          continue;
        }
        if (hash2(x, y, 81) < 0.14) out.broadleaves.push(spot(x, y, 82, 0.2));
        const nt = 7;
        for (let n = 0; n < nt; n++) out.tufts.push(spot(x, y, 90 + n, 0.04));
        if (hash2(x, y, 120) > 0.5) {
          const cxm = hash2(x, y, 121);
          const czm = hash2(x, y, 122);
          for (let n = 0; n < 3; n++) {
            const wx = -hf.w / 2 + x + 0.15 + (cxm * 0.5 + hash2(x, y, 130 + n) * 0.25);
            const wz = -hf.h / 2 + y + 0.15 + (czm * 0.5 + hash2(x, y, 140 + n) * 0.25);
            out.flowers.push({ x: wx, z: wz, y: heightAt(hf, wx, wz), scale: 0.8 + hash2(x, y, 150 + n) * 0.5, rot: 0, tint: hash2(x, y, 160 + n) });
          }
        }
      }
    }
  }
  return out;
}

// ---------- 주민 움직임 ----------

export type VillagerPose = { dx: number; dz: number; hop: number; facing: number; walking: boolean; breathe: number };

// 말을 거는 주민은 폴짝 뛰고, 짝수 자리 주민은 칸 안에서 천천히 거닐고, 나머지는 제자리에서 숨 쉰다.
export function villagerPose(seat: number, active: boolean, t: number): VillagerPose {
  const phase = seat * 1.7;
  const breathe = Math.sin(t * 2 + phase) * 0.5 + 0.5;
  if (active) return { dx: 0, dz: 0, hop: Math.abs(Math.sin(t * 4)) * 0.12, facing: Math.PI / 4 * Math.sin(t * 1.5), walking: false, breathe };
  if (seat % 2 === 0) {
    const a = t * 0.35 + phase;
    return { dx: Math.cos(a) * 0.26, dz: Math.sin(a) * 0.26, hop: 0, facing: Math.atan2(-Math.sin(a), Math.cos(a)), walking: true, breathe };
  }
  return { dx: 0, dz: 0, hop: 0, facing: Math.sin(t * 0.5 + phase) * 0.6, walking: false, breathe };
}
