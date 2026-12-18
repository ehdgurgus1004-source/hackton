import { describe, expect, it } from "vitest";
import { FACILITIES } from "@/data/facilities";
import extra from "@/data/prepared/facilities-extra.json";
import { CELL_KIND_ORDER, type CellKind } from "@/lib/map";
import {
  DEFAULT_BUILDING,
  buildHeightField,
  buildTerrainMesh,
  buildWaterMesh,
  cameraPosition,
  clampTargetTo,
  distanceLimits,
  facilityModel,
  gridSize,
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
