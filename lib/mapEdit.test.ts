import { describe, expect, it } from "vitest";
import { getTerrainGrid, mapSize } from "@/lib/map";
import { clampCameraY, clampTarget, cellCenter, inMapCell, isTap, issueCells, worldToCell } from "@/lib/mapEdit";
import { decideDrop, decideTap, planPlace, planRemove, previewPlace } from "@/lib/placement";
import type { PlacedFacility } from "@/lib/rules";

const SIZE = mapSize("gimpo");
const BIG = mapSize("pyeongchang");

describe("칸 좌표 변환", () => {
  it("칸 가운데를 월드 좌표로 바꿨다가 되돌린다", () => {
    for (const [x, y] of [
      [0, 0],
      [15, 11],
      [7, 4],
    ]) {
      const [wx, wz] = cellCenter(SIZE, x, y);
      expect(worldToCell(SIZE, wx, wz)).toEqual({ x, y });
    }
    const [wx, wz] = cellCenter(BIG, 31, 23);
    expect(worldToCell(BIG, wx, wz)).toEqual({ x: 31, y: 23 });
  });

  it("(0,0)은 북서쪽 모서리, 지도 밖은 null", () => {
    expect(cellCenter(SIZE, 0, 0)).toEqual([-SIZE.width / 2 + 0.5, -SIZE.height / 2 + 0.5]);
    expect(worldToCell(SIZE, -SIZE.width / 2 - 0.01, 0)).toBeNull();
    expect(worldToCell(SIZE, 0, SIZE.height / 2)).toBeNull();
    expect(inMapCell(SIZE, 16, 0)).toBe(false);
    expect(inMapCell(BIG, 16, 0)).toBe(true);
    expect(inMapCell(BIG, 32, 0)).toBe(false);
  });
});

describe("누르기와 돌리기 구분", () => {
  it("조금 움직이고 짧게 누르면 누르기", () => {
    expect(isTap({ x: 100, y: 100, t: 0 }, { x: 104, y: 103, t: 200 })).toBe(true);
  });
  it("많이 움직이면 돌리기", () => {
    expect(isTap({ x: 100, y: 100, t: 0 }, { x: 130, y: 100, t: 200 })).toBe(false);
  });
  it("오래 누르고 있으면 돌리기", () => {
    expect(isTap({ x: 100, y: 100, t: 0 }, { x: 100, y: 100, t: 1500 })).toBe(false);
  });
});

describe("카메라 제한", () => {
  it("돌리는 중심은 지도 안에 머문다", () => {
    expect(clampTarget(SIZE, 100, -100)).toEqual([SIZE.width / 2, -SIZE.height / 2]);
    expect(clampTarget(SIZE, 1, 2)).toEqual([1, 2]);
  });
  it("카메라는 땅 밑으로 가지 않는다", () => {
    expect(clampCameraY(-3)).toBeGreaterThan(0);
    expect(clampCameraY(9)).toBe(9);
  });
});

// gimpo 지도: 0~1줄 하천(R), 2줄부터 x=1 갯벌(T), x=2.. 평지(P), 바다(W)는 x=0
const grid = getTerrainGrid("gimpo");
const residents = [{ id: "r1", home: { x: 5, y: 5 } }];
const school: PlacedFacility = { id: "f1", type: "school", x: 3, y: 3 };
const ctx = { grid, residents, facilities: [school] };

describe("놓기와 옮기기 계획(규칙은 canPlace)", () => {
  it("빈 평지에 놓으면 시설이 늘어난다", () => {
    const plan = planPlace(ctx, "park", 4, 4);
    expect(plan.ok && plan.next).toHaveLength(2);
  });
  it("물 위, 주민 집, 이미 있는 칸은 막고 이유를 준다", () => {
    for (const [x, y] of [
      [0, 0], // 하천
      [5, 5], // 주민 집
      [3, 3], // 시설이 있는 칸
    ]) {
      const plan = planPlace(ctx, "park", x, y);
      expect(plan.ok).toBe(false);
      if (!plan.ok) expect(plan.message.length).toBeGreaterThan(0);
    }
  });
  it("옮기면 같은 id로 칸만 바뀌고, 제자리면 바뀐 것이 없다", () => {
    const moved = planPlace(ctx, "school", 4, 3, school);
    expect(moved.ok && moved.next).toEqual([{ ...school, x: 4 }]);
    const same = planPlace(ctx, "school", 3, 3, school);
    expect(same.ok && !same.changed).toBe(true);
  });
  it("다리는 하천에, 시설은 그 외 물에 못 놓는다", () => {
    expect(planPlace(ctx, "bridge", 0, 0).ok).toBe(true);
    expect(planPlace(ctx, "school", 0, 0).ok).toBe(false);
  });
  it("지우면 그 시설만 빠진다", () => {
    expect(planRemove([school, { id: "f2", type: "park", x: 1, y: 1 }], "f1").map((f) => f.id)).toEqual(["f2"]);
  });
  it("미리 보기는 canPlace와 같은 판정", () => {
    expect(previewPlace(ctx, "park", { x: 4, y: 4 })).toBe("ok");
    expect(previewPlace(ctx, "park", { x: 5, y: 5 })).toBe("bad");
    expect(previewPlace(ctx, "school", { x: 3, y: 3 }, "f1")).toBe("ok");
  });
});

describe("칸 누르기 흐름", () => {
  const none = { type: null, facilityId: null };
  it("주민 집을 누르면 주민", () => {
    expect(decideTap(none, [school], residents, { x: 5, y: 5 })).toEqual({ kind: "resident", residentId: "r1" });
  });
  it("시설을 누르면 고르고, 다시 누르면 푼다", () => {
    expect(decideTap(none, [school], residents, { x: 3, y: 3 })).toEqual({ kind: "selectFacility", facilityId: "f1" });
    expect(decideTap({ type: null, facilityId: "f1" }, [school], residents, { x: 3, y: 3 })).toEqual({ kind: "clearFacility" });
  });
  it("시설 판에서 고른 뒤 빈 칸을 누르면 놓기", () => {
    expect(decideTap({ type: "park", facilityId: null }, [school], residents, { x: 4, y: 4 })).toEqual({
      kind: "place",
      type: "park",
      x: 4,
      y: 4,
    });
  });
  it("지도의 시설을 고른 뒤 빈 칸을 누르면 옮기기, 아무것도 안 골랐으면 칸 고르기", () => {
    expect(decideTap({ type: null, facilityId: "f1" }, [school], residents, { x: 4, y: 4 })).toMatchObject({ kind: "move", x: 4 });
    expect(decideTap(none, [school], residents, { x: 4, y: 4 })).toEqual({ kind: "selectCell", cell: { x: 4, y: 4 } });
  });
});

describe("끌어다 놓기 흐름", () => {
  it("끌지 않고 뗐으면 시설 판은 고르기, 지도 시설은 아무 일 없음", () => {
    expect(decideDrop({ from: "palette", type: "park", moved: false }, { x: 1, y: 1 })).toEqual({ kind: "togglePalette", type: "park" });
    expect(decideDrop({ from: "map", facility: school, moved: false }, { x: 1, y: 1 })).toEqual({ kind: "none" });
  });
  it("칸 위에서 놓으면 놓기/옮기기, 지도 밖이면 지도의 시설만 지우기", () => {
    expect(decideDrop({ from: "palette", type: "park", moved: true }, { x: 4, y: 4 })).toMatchObject({ kind: "place", x: 4 });
    expect(decideDrop({ from: "map", facility: school, moved: true }, { x: 4, y: 4 })).toMatchObject({ kind: "place", moving: school });
    expect(decideDrop({ from: "map", facility: school, moved: true }, null)).toEqual({ kind: "remove", facility: school });
    expect(decideDrop({ from: "palette", type: "park", moved: true }, null)).toEqual({ kind: "none" });
  });
});

describe("문제 칸 모으기", () => {
  it("공장을 주민 집 가까이에 놓으면 걸린 칸이 나온다", () => {
    const cells = issueCells(
      { grid, landuse: {}, requests: [], residents, facilities: [{ id: "f9", type: "factory", x: 5, y: 6 }] },
      residents,
    );
    expect(cells).toContainEqual({ x: 5, y: 6 });
    expect(new Set(cells.map((c) => `${c.x},${c.y}`)).size).toBe(cells.length);
  });
});
