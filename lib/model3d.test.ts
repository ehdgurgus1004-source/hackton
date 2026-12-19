import { describe, expect, it } from "vitest";
import { FACILITIES } from "@/data/facilities";
import extra from "@/data/prepared/facilities-extra.json";
import { CELL_KIND_ORDER, type CellKind } from "@/lib/map";
import {
  BRIDGE_DECK_MIN,
  BRIDGE_SURFACE,
  DEFAULT_BUILDING,
  WATER_LEVEL,
  bridgeLayout,
  buildHeightField,
  buildTerrainMesh,
  buildWaterMesh,
  cameraPosition,
  cellTop,
  clampTargetTo,
  distanceLimits,
  facilityModel,
  gridSize,
  groundWithBridges,
  heightAt,
  scatterDecor,
  terrainShape,
  villagerLook,
  villagerPose,
  worldCellOf,
} from "@/lib/model3d";

// 32x24 모의 지도: 왼쪽 위 산, 가운데 세로 강, 나머지 평지, 한쪽에 숲.
function bigGrid(): CellKind[][] {
  return Array.from({ length: 24 }, (_, y) =>
    Array.from({ length: 32 }, (_, x): CellKind => {
      if (x === 16) return "R";
      if (x < 6 && y < 6) return "M";
      if (x > 24 && y > 16) return "F";
      return "P";
    }),
  );
}

describe("32x24 지도의 3D 자료", () => {
  const grid = bigGrid();
  const hf = buildHeightField(grid);

  it("지도 크기를 grid 배열에서 읽고 카메라가 지도에 맞춰 물러난다", () => {
    expect(gridSize(grid)).toEqual({ w: 32, h: 24 });
    expect(cameraPosition("start", 32, 24)[0]).toBeGreaterThan(cameraPosition("start", 16, 12)[0]);
    expect(distanceLimits(32, 24).max).toBeGreaterThan(distanceLimits(16, 12).max);
    expect(clampTargetTo(99, -99, 32, 24)).toEqual([16, -12]);
    expect(worldCellOf(15.9, 11.9, 32, 24)).toEqual({ x: 31, y: 23 });
    expect(worldCellOf(16.1, 0, 32, 24)).toBeNull();
  });

  it("산은 높은 봉우리, 강은 땅보다 낮고, 평지는 완만하다", () => {
    const peak = heightAt(hf, -13, -9);
    const plain = heightAt(hf, 5, 5);
    const river = heightAt(hf, 0.5, 0);
    expect(peak).toBeGreaterThan(2);
    expect(river).toBeLessThan(0.08);
    expect(Math.abs(plain - 0.3)).toBeLessThan(0.2);
    expect(heightAt(hf, -13, -9)).toBe(peak);
  });

  it("3단계에서 고른 칸은 낮아진다", () => {
    const edited = buildHeightField(grid, (x, y) => x < 6 && y < 6);
    expect(heightAt(edited, -13, -9)).toBeLessThan(0.6);
  });

  it("땅 그물과 물 그물이 만들어진다", () => {
    const mesh = buildTerrainMesh(hf);
    expect(mesh.positions.length).toBeGreaterThanOrEqual((32 * 4 + 1) * (24 * 4 + 1) * 3);
    expect(mesh.colors.length).toBe(mesh.positions.length);
    expect(Math.max(...mesh.indices)).toBeLessThan(mesh.positions.length / 3);
    expect(buildWaterMesh(hf)?.indices.length).toBeGreaterThan(0);
    expect(buildWaterMesh(buildHeightField([["P", "P"]]))).toBeNull();
  });

  it("나무, 풀, 꽃, 밭 무리는 늘 같고 시설 칸은 피한다", () => {
    const a = scatterDecor(hf);
    expect(scatterDecor(hf)).toEqual(a);
    expect(a.conifers.length).toBeGreaterThan(0);
    expect(a.broadleaves.length).toBeGreaterThan(0);
    expect(a.tufts.length).toBeGreaterThan(0);
    const blocked = new Set<string>();
    for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) if (grid[y][x] === "F") blocked.add(`${x},${y}`);
    const b = scatterDecor(hf, blocked);
    expect(b.broadleaves.length + b.conifers.length).toBeLessThan(a.broadleaves.length + a.conifers.length);
  });
});

describe("주민 인형", () => {
  it("네 자리는 옷과 머리색이 서로 다르다", () => {
    const looks = [1, 2, 3, 4].map(villagerLook);
    expect(new Set(looks.map((l) => l.shirt)).size).toBe(4);
    expect(new Set(looks.map((l) => l.style)).size).toBeGreaterThan(2);
  });

  it("말 거는 주민만 뛰고, 나머지는 칸 안에서 숨 쉬거나 거닌다", () => {
    expect(villagerPose(1, true, 0.4).hop).toBeGreaterThan(0);
    for (const seat of [1, 2, 3, 4]) {
      for (let t = 0; t < 60; t += 1.3) {
        const p = villagerPose(seat, false, t);
        expect(p.hop).toBe(0);
        expect(Math.hypot(p.dx, p.dz)).toBeLessThan(0.4);
      }
    }
    expect(villagerPose(2, false, 5).walking).toBe(true);
    expect(villagerPose(1, false, 5).walking).toBe(false);
  });
});

describe("3D 모양 자료", () => {
  it("json의 시설은 모두 알아들을 수 있는 모양으로 바뀐다", () => {
    for (const f of extra.facilities) {
      const m = facilityModel(f.id);
      if ("flat3d" in f) expect(m.kind, f.id).toBe("flat");
      else expect(m, f.id).not.toBe(DEFAULT_BUILDING);
    }
  });

  it("차양과 띠 설명도 모두 알아듣는다", () => {
    for (const f of extra.facilities) {
      const m = facilityModel(f.id);
      if ("model3d" in f && f.model3d && "detail" in f.model3d) {
        expect(m.kind === "building" && m.detail, f.id).toBeTruthy();
      }
    }
  });

  it("시설 37개 가운데 shared_garden만 기본 모양을 쓴다", () => {
    expect(FACILITIES).toHaveLength(37);
    for (const f of FACILITIES) {
      if (f.id === "shared_garden") expect(facilityModel(f.id)).toBe(DEFAULT_BUILDING);
      else expect(facilityModel(f.id), f.id).not.toBe(DEFAULT_BUILDING);
    }
  });

  it("값이 없는 새 시설은 1층 회색 평지붕", () => {
    expect(facilityModel("student_idea")).toEqual({
      kind: "building",
      floors: 1,
      wall: "#cfc9b8",
      glass: false,
      roof: "flat",
      roofColor: "#d8d2c0",
      detail: null,
    });
  });

  it("지형 8종의 높이와 색이 있다", () => {
    for (const k of CELL_KIND_ORDER) {
      const t = terrainShape(k);
      expect(t.height, k).toBeGreaterThan(0);
      expect(t.color, k).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(terrainShape("M").height).toBe(1.6);
  });
});

describe("물 위 다리", () => {
  // 가운데 세로 강(x=4)과 오른쪽 바다(x>=7, 가로로 두 칸 다리)
  const grid: CellKind[][] = Array.from({ length: 6 }, () =>
    Array.from({ length: 10 }, (_, x): CellKind => (x === 4 ? "R" : x === 7 || x === 8 ? "W" : "P")),
  );
  const hf = buildHeightField(grid);
  const facilities = [
    { type: "road", x: 3, y: 2 },
    { type: "bridge", x: 4, y: 2 },
    { type: "road", x: 5, y: 2 },
    { type: "bridge", x: 7, y: 3 },
    { type: "bridge", x: 8, y: 3 },
    { type: "house", x: 1, y: 1 },
  ];
  const layout = bridgeLayout(hf, facilities);

  it("물 칸의 다리는 물결보다 위에 뜨고, 이어진 땅 칸 도로와 높이가 같다", () => {
    const river = layout.get("4,2")!;
    expect(river.axis).toBe("x");
    expect(river.ends).toEqual([true, true]);
    expect(river.y).toBeGreaterThanOrEqual(BRIDGE_DECK_MIN);
    expect(river.y).toBeGreaterThan(WATER_LEVEL + 0.1);
    expect(river.y).toBeCloseTo(Math.max(cellTop(hf, 3, 2), cellTop(hf, 5, 2)), 5);
    expect(layout.has("3,2")).toBe(false);
    expect(layout.has("1,1")).toBe(false);
  });

  it("바다 위 두 칸 다리는 한 덩어리라 높이와 방향이 같다", () => {
    const a = layout.get("7,3")!;
    const b = layout.get("8,3")!;
    expect(a.y).toBe(b.y);
    expect(a.axis).toBe("x");
    expect(a.ends).toEqual([true, false]);
    expect(b.ends).toEqual([false, true]);
  });

  it("행인은 다리 위에서 상판을 밟고, 다리 앞 땅에서는 비탈로 올라간다", () => {
    const ground = groundWithBridges(hf, layout);
    const [cx, cz] = [4 - 5 + 0.5, 2 - 3 + 0.5];
    expect(ground(cx, cz)).toBeCloseTo(layout.get("4,2")!.y + BRIDGE_SURFACE, 5);
    expect(ground(cx - 0.51, cz)).toBeGreaterThan(heightAt(hf, cx - 0.51, cz));
    expect(groundWithBridges(hf, new Map())(cx, cz)).toBe(heightAt(hf, cx, cz));
  });
});
