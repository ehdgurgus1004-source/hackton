// 말을 걸지 않는 행인: 걸을 수 있는 칸 계산, 인원 정하기, 한 걸음 옮기기. 그리기는 components/map/walkers3d.tsx.
import { cellKey } from "@/lib/rules";

export const WALKER_MIN = 6;
export const WALKER_MAX = 40;

// 빈 땅은 6명 안팎, 건물이 늘수록 많아진다. 다른 장면에서 더 키우려면 Map3D의 walkerCount를 쓴다.
export function walkerCountFor(buildingCount: number, zoneCellCount = 0): number {
  const n = WALKER_MIN + Math.round(Math.max(0, buildingCount) * 0.7 + Math.max(0, zoneCellCount) * 0.1);
  return Math.min(WALKER_MAX, n);
}

// 사람이 걸어 다니는 시설(길, 다리, 정류장, 공원). 이 칸은 막지 않아 행인이 도로와 공원을 따라 걷는다.
export const WALKABLE_FACILITIES: ReadonlySet<string> = new Set(["road", "bridge", "walkway", "bike_path", "bus_stop", "park", "playground", "shared_garden"]);

// 행인이 들어가지 않는 칸: 걸을 수 있는 시설이 아닌 건물 칸과 주민 집 칸.
export function walkerBlockedCells(facilities: readonly { type: string; x: number; y: number }[], homes: readonly { x: number; y: number }[]): Set<string> {
  const out = new Set<string>();
  for (const f of facilities) if (!WALKABLE_FACILITIES.has(f.type)) out.add(cellKey(f.x, f.y));
  for (const h of homes) out.add(cellKey(h.x, h.y));
  return out;
}

type Kinds = readonly (readonly string[])[];
type Flags = readonly (readonly boolean[])[] | undefined;

// 평지와 모래사장(또는 3단계에서 정리한 칸)만 걷는다. 물, 숲, 산, 갯벌, 건물 칸은 피한다.
// open은 땅 종류와 상관없이 걷는 칸(물 위 다리 칸).
export function buildWalkable(kinds: Kinds, cleared: Flags, blocked: ReadonlySet<string>, open: ReadonlySet<string> = new Set()): boolean[][] {
  return kinds.map((row, y) =>
    Array.from(row, (k, x) => open.has(cellKey(x, y)) || ((k === "P" || k === "S" || !!cleared?.[y]?.[x]) && !blocked.has(cellKey(x, y)))),
  );
}

export type Walker = { x: number; z: number; tx: number; tz: number; cx: number; cy: number; speed: number; dir: number };

// 난수는 0~1을 돌려주는 함수를 받는다(테스트에서 고정 가능).
export function spawnWalkers(count: number, walkable: boolean[][], w: number, h: number, rand: () => number): Walker[] {
  const cells: [number, number][] = [];
  walkable.forEach((row, y) => row.forEach((ok, x) => ok && cells.push([x, y])));
  if (cells.length === 0) return [];
  return Array.from({ length: count }, () => {
    const [cx, cy] = cells[Math.floor(rand() * cells.length)];
    const x = cx - w / 2 + 0.5;
    const z = cy - h / 2 + 0.5;
    return { x, z, tx: x, tz: z, cx, cy, speed: 0.35 + rand() * 0.35, dir: Math.floor(rand() * 8) };
  });
}

const DIRS: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

// 이웃 칸으로 가는 길이 모서리를 가로지르지 않을 때만 갈 수 있다.
function canStep(walkable: boolean[][], cx: number, cy: number, dx: number, dy: number): boolean {
  if (!walkable[cy + dy]?.[cx + dx]) return false;
  return dx === 0 || dy === 0 || (!!walkable[cy]?.[cx + dx] && !!walkable[cy + dy]?.[cx]);
}

// 도착하면 가던 방향을 주로 지키며 다음 칸을 고르고, 갈 곳이 없으면 가만히 선다.
export function stepWalker(wk: Walker, dt: number, walkable: boolean[][], w: number, h: number, rand: () => number): void {
  const dx = wk.tx - wk.x;
  const dz = wk.tz - wk.z;
  const dist = Math.hypot(dx, dz);
  const move = wk.speed * dt;
  if (dist > move) {
    wk.x += (dx / dist) * move;
    wk.z += (dz / dist) * move;
    return;
  }
  wk.x = wk.tx;
  wk.z = wk.tz;
  const order = [0, 0, 0, 1, -1, 2, -2, 3, 4].map((o) => (o === 0 && rand() < 0.5 ? (rand() < 0.5 ? 1 : -1) : o));
  if (rand() < 0.35) order.unshift(rand() < 0.5 ? 2 : -2);
  for (const o of order) {
    const d = (wk.dir + o + 8) % 8;
    const [sx, sy] = DIRS[d];
    if (canStep(walkable, wk.cx, wk.cy, sx, sy)) {
      wk.dir = d;
      wk.cx += sx;
      wk.cy += sy;
      wk.tx = wk.cx - w / 2 + 0.5;
      wk.tz = wk.cy - h / 2 + 0.5;
      return;
    }
  }
}
