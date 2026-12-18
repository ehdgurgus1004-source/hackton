import { describe, expect, it } from "vitest";
import { MAP_HEIGHT, MAP_WIDTH, type CellKind } from "@/lib/map";
import type { Landuse, PlacedFacility, ResidentHome } from "@/lib/rules";
import { CLEAR_BLOCKED, MAX_CLEARED_CELLS, applyTerrainEdits, canClear, decideTerrainTap, remainingCells, terrainEditRows, validateTerrainEdits, withTerrainEdit, withoutTerrainEdit, type TerrainEdits } from "@/lib/terrainEdit";

function makeGrid(patch: Record<string, CellKind> = {}): CellKind[][] {
  return Array.from({ length: MAP_HEIGHT }, (_, y) =>
    Array.from({ length: MAP_WIDTH }, (_, x) => patch[`${x},${y}`] ?? "P"),
  );
}

const grid = makeGrid({ "2,2": "F", "3,2": "M", "4,2": "T", "5,5": "F", "6,6": "F", "7,7": "M" });
const base = {
  grid,
  landuse: {} as Landuse,
  facilities: [] as PlacedFacility[],
  residents: [{ id: "r", home: { x: 6, y: 6 } }] as ResidentHome[],
};

describe("applyTerrainEdits", () => {
  it("F와 M 칸을 P로 바꾸고 원본은 그대로 둔다", () => {
    const edits: TerrainEdits = { "2,2": { from: "F", reason: "길" }, "3,2": { from: "M", reason: "집터" } };
    const next = applyTerrainEdits(grid, edits);
    expect(next[2][2]).toBe("P");
    expect(next[2][3]).toBe("P");
    expect(grid[2][2]).toBe("F");
    expect(grid[2][3]).toBe("M");
    expect(next).not.toBe(grid);
  });

  it("edits가 없거나 F·M이 아닌 칸이면 바꾸지 않는다", () => {
    expect(applyTerrainEdits(grid, undefined)).toEqual(grid);
    expect(applyTerrainEdits(grid, { "4,2": { from: "F", reason: "x" }, "99,99": { from: "F", reason: "x" } })).toEqual(grid);
  });
});

describe("canClear", () => {
  it("숲과 산 칸은 바꿀 수 있다", () => {
    expect(canClear(base, 2, 2).ok).toBe(true);
    expect(canClear(base, 3, 2).ok).toBe(true);
  });

  it("F·M이 아닌 칸은 막는다", () => {
    expect(canClear(base, 4, 2)).toMatchObject({ ok: false, reason: "kind" });
    expect(canClear(base, 0, 0)).toMatchObject({ ok: false, reason: "kind" });
  });

  it("주민 집, 시설이 있는 칸을 막는다", () => {
    expect(canClear(base, 6, 6)).toMatchObject({ ok: false, reason: "home" });
    const facilities: PlacedFacility[] = [{ id: "a", type: "park", x: 5, y: 5 }];
    expect(canClear({ ...base, facilities }, 5, 5)).toMatchObject({ ok: false, reason: "facility" });
  });

  it("보전 칸은 정해진 문장으로 막는다", () => {
    const r = canClear({ ...base, landuse: { "2,2": "cons" } }, 2, 2);
    expect(r).toEqual({ ok: false, reason: "conserve", message: "여러분이 지키기로 한 땅이에요. 토지이용 지도를 먼저 고쳐 주세요." });
  });

  it("8칸을 넘기면 정해진 문장으로 막고, 이미 바꾼 칸은 다시 못 바꾼다", () => {
    const edits: TerrainEdits = {};
    for (let i = 0; i < MAX_CLEARED_CELLS; i++) edits[`${i},9`] = { from: "F", reason: "x" };
    const r = canClear({ ...base, terrainEdits: edits }, 2, 2);
    expect(r).toEqual({ ok: false, reason: "limit", message: "땅은 8칸까지만 바꿀 수 있어요." });
    expect(CLEAR_BLOCKED.limit).toBe(r.ok ? "" : r.message);
    expect(canClear({ ...base, terrainEdits: { "2,2": { from: "F", reason: "x" } } }, 2, 2)).toMatchObject({ reason: "already" });
  });

  it("7칸을 바꿨으면 8번째는 된다", () => {
    const edits: TerrainEdits = {};
    for (let i = 0; i < MAX_CLEARED_CELLS - 1; i++) edits[`${i},9`] = { from: "F", reason: "x" };
    expect(canClear({ ...base, terrainEdits: edits }, 2, 2).ok).toBe(true);
  });
});

describe("땅 고르기 도구(화면 쪽 순수 함수)", () => {
  it("숲 칸을 누르면 이유를 묻고, 이미 바꾼 빈 칸을 누르면 되돌린다", () => {
    expect(decideTerrainTap(base, 2, 2)).toEqual({ kind: "ask", x: 2, y: 2, from: "F" });
    expect(decideTerrainTap(base, 3, 2)).toMatchObject({ kind: "ask", from: "M" });
    const edits: TerrainEdits = { "2,2": { from: "F", reason: "길" } };
    expect(decideTerrainTap({ ...base, terrainEdits: edits }, 2, 2)).toEqual({ kind: "undo", x: 2, y: 2 });
  });

  it("막히면 고정 문장을 돌려준다", () => {
    expect(decideTerrainTap(base, 4, 2)).toEqual({ kind: "blocked", message: CLEAR_BLOCKED.kind });
    expect(decideTerrainTap({ ...base, landuse: { "2,2": "cons" } }, 2, 2)).toEqual({ kind: "blocked", message: CLEAR_BLOCKED.conserve });
    const edits: TerrainEdits = { "2,2": { from: "F", reason: "길" } };
    const park: PlacedFacility = { id: "p", type: "park", x: 2, y: 2 };
    expect(decideTerrainTap({ ...base, terrainEdits: edits, facilities: [park] }, 2, 2)).toEqual({
      kind: "blocked",
      message: CLEAR_BLOCKED.facility,
    });
  });

  it("빈 이유는 바꾸지 않고, 이유를 쓰면 { from, reason }로 저장하며 되돌리면 키가 지워진다", () => {
    expect(withTerrainEdit({}, 2, 2, "F", "   ")).toBeNull();
    const edits = withTerrainEdit({}, 2, 2, "F", " 길을 내려고 ");
    expect(edits).toEqual({ "2,2": { from: "F", reason: "길을 내려고" } });
    expect(withoutTerrainEdit(edits!, 2, 2)).toEqual({});
    expect(edits).toEqual({ "2,2": { from: "F", reason: "길을 내려고" } });
  });

  it("남은 칸 수와 바꾼 땅 목록(칸, 원래 땅, 이유)", () => {
    const edits: TerrainEdits = { "3,2": { from: "M", reason: "집터" }, "2,2": { from: "F", reason: "길" } };
    expect(remainingCells(edits)).toBe(MAX_CLEARED_CELLS - 2);
    expect(remainingCells({})).toBe(MAX_CLEARED_CELLS);
    expect(terrainEditRows(edits)).toEqual([
      { x: 2, y: 2, from: "F", fromName: "숲", reason: "길" },
      { x: 3, y: 2, from: "M", fromName: "산", reason: "집터" },
    ]);
    expect(terrainEditRows("엉뚱한 값")).toEqual([]);
  });
});

describe("validateTerrainEdits(서버 검사)", () => {
  const ok = { from: "F", reason: "길" };
  const check = (v: unknown) => validateTerrainEdits(grid, base.residents, v);

  it("숲과 산 칸에 이유가 있으면 통과", () => {
    expect(check({})).toEqual({ ok: true });
    expect(check({ "2,2": ok, "3,2": { from: "M", reason: "집터" } })).toEqual({ ok: true });
  });

  it("8칸을 넘으면 거부", () => {
    const nine = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`${i},9`, ok]));
    expect(check(nine)).toEqual({ ok: false, message: CLEAR_BLOCKED.limit });
  });

  it("숲·산이 아닌 칸, 원래 땅이 다른 기록, 빈 이유, 주민 집, 모양이 틀린 값은 거부", () => {
    expect(check({ "4,2": { from: "F", reason: "x" } })).toMatchObject({ ok: false, message: CLEAR_BLOCKED.kind });
    expect(check({ "2,2": { from: "M", reason: "x" } })).toMatchObject({ ok: false });
    expect(check({ "2,2": { from: "F", reason: "  " } })).toMatchObject({ ok: false });
    expect(check({ "6,6": ok })).toMatchObject({ ok: false, message: CLEAR_BLOCKED.home });
    expect(check({ "99,99": ok })).toMatchObject({ ok: false });
    expect(check([])).toMatchObject({ ok: false });
    expect(check(null)).toMatchObject({ ok: false });
  });
});
