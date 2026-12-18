import { describe, expect, it } from "vitest";
import { WALKER_MAX, buildWalkable, spawnWalkers, stepWalker, walkerCountFor } from "@/lib/walkers";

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
});
