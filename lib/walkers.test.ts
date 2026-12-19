import { describe, expect, it } from "vitest";
import { WALKER_MAX, buildWalkable, spawnWalkers, stepWalker, walkerBlockedCells, walkerCountFor } from "@/lib/walkers";

describe("walkers", () => {
  it("빈 땅은 적게, 건물이 늘면 많게, 상한이 있다", () => {
    expect(walkerCountFor(0)).toBeGreaterThanOrEqual(6);
    expect(walkerCountFor(0)).toBeLessThanOrEqual(10);
    expect(walkerCountFor(10, 20)).toBeGreaterThan(walkerCountFor(2, 0));
    expect(walkerCountFor(999, 999)).toBe(WALKER_MAX);
  });

  it("물과 건물 칸으로는 걷지 않는다", () => {
    const kinds = ["PPPPP", "PRRPP", "PPPPP", "PPPPP"].map((r) => r.split(""));
    const walkable = buildWalkable(kinds, undefined, new Set(["3,2"]));
    expect(walkable[1][1]).toBe(false);
    expect(walkable[2][3]).toBe(false);
    let s = 1;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const ws = spawnWalkers(12, walkable, 5, 4, rand);
    for (let i = 0; i < 3000; i++) {
      for (const w of ws) {
        stepWalker(w, 0.1, walkable, 5, 4, rand);
        expect(walkable[w.cy][w.cx]).toBe(true);
      }
    }
  });

  it("도로·정류장·공원 칸은 걷고, 집과 가게 칸, 주민 집 칸은 막는다", () => {
    const blocked = walkerBlockedCells(
      [
        { type: "road", x: 0, y: 0 },
        { type: "bus_stop", x: 1, y: 0 },
        { type: "park", x: 2, y: 0 },
        { type: "house", x: 3, y: 0 },
        { type: "shop", x: 4, y: 0 },
      ],
      [{ x: 0, y: 1 }],
    );
    expect([...blocked].sort()).toEqual(["0,1", "3,0", "4,0"]);
  });

  it("물 위 다리 칸(open)은 걸을 수 있어 행인이 강을 건넌다", () => {
    const kinds = ["PRP"].map((r) => r.split(""));
    expect(buildWalkable(kinds, undefined, new Set())[0][1]).toBe(false);
    expect(buildWalkable(kinds, undefined, walkerBlockedCells([{ type: "bridge", x: 1, y: 0 }], []), new Set(["1,0"]))[0]).toEqual([true, true, true]);
  });
});
