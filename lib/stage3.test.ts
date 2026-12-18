import { describe, expect, it } from "vitest";
import { exampleRuleInput } from "@/lib/examples";
import type { PlacedFacility } from "@/lib/rules";
import { getTerrainGrid } from "@/lib/map";
import { T8_QUESTIONS } from "@/lib/rules";
import { applyTerrainEdits } from "@/lib/terrainEdit";
import { afterChange, HAND_RAISE_COUNT } from "@/lib/stage3";

const base = { ...exampleRuleInput("gimpo"), facilities: [] as PlacedFacility[] };
const withFacilities = (facilities: PlacedFacility[]) => ({ ...base, facilities });

describe("3단계 흐름", () => {
  it("하천 옆에 집을 놓으면 집이 가장 가까운 주민이 T1 고정 질문을 한다", () => {
    const house: PlacedFacility = { id: "h", type: "house", x: 9, y: 5 };
    const { question, hitCounts } = afterChange(base, withFacilities([house]), {});
    expect(question).toMatchObject({ ruleId: "T1", residentId: "choi-daeun", x: 9, y: 5 });
    expect(question?.text).toBe("큰비가 오면 여기까지 물이 차오를 텐데, 그때 이곳 사람들은 어떻게 될까요?");
    // T5도 새로 걸렸으므로 횟수는 함께 센다
    expect(hitCounts).toEqual({ T1: 1, T5: 1 });
  });

  it("새로 걸린 것이 없으면 아무 말도 하지 않는다", () => {
    const park: PlacedFacility = { id: "p", type: "park", x: 5, y: 5 };
    expect(afterChange(base, withFacilities([park]), {}).question).toBeNull();
  });

  it("부탁 어긋남을 먼저 묻는다", () => {
    // 최다은(6,4)은 공장이 4칸 밖에 있기를 바란다.
    const factory: PlacedFacility = { id: "f", type: "factory", x: 6, y: 6 };
    const { question } = afterChange(base, withFacilities([factory]), {});
    expect(question).toMatchObject({ group: "request", residentId: "choi-daeun", x: 6, y: 6 });
    expect(question?.text).toBe("제가 전에 부탁드린 것, 기억하세요?");
  });

  it(`같은 규칙에 ${HAND_RAISE_COUNT}번 걸리면 손 들기 안내를 붙인다`, () => {
    const house: PlacedFacility = { id: "h", type: "house", x: 9, y: 5 };
    expect(afterChange(base, withFacilities([house]), { T1: 1 }).question?.handRaise).toBe(false);
    expect(afterChange(base, withFacilities([house]), { T1: 2 }).question?.handRaise).toBe(true);
  });

  it("3번째로 걸린 규칙이 이번에 고른 질문이 아니어도 손 들기가 켜진다", () => {
    const house: PlacedFacility = { id: "h", type: "house", x: 9, y: 5 };
    // 질문은 순서가 앞선 T1이지만, T5가 이번에 3번째로 걸렸다.
    const { question } = afterChange(base, withFacilities([house]), { T5: 2 });
    expect(question?.ruleId).toBe("T1");
    expect(question?.handRaise).toBe(true);
  });

  it("이미 걸린 시설을 다른 걸리는 칸으로 옮기면 새로 걸린 것으로 보고 다시 묻는다", () => {
    const at = (x: number, y: number) => withFacilities([{ id: "h", type: "house", x, y }]);
    const moved = afterChange(at(9, 5), at(9, 4), { T1: 1, T5: 1 });
    expect(moved.question).toMatchObject({ ruleId: "T1", x: 9, y: 4 });
    expect(moved.hitCounts.T1).toBe(2);
  });

  it("걸린 시설이 그대로 있으면 다시 묻지 않는다", () => {
    const house: PlacedFacility = { id: "h", type: "house", x: 9, y: 5 };
    const park: PlacedFacility = { id: "p", type: "park", x: 5, y: 5 };
    expect(afterChange(withFacilities([house]), withFacilities([house, park]), {}).question).toBeNull();
  });
});

describe("3단계 T8 질문", () => {
  const grid = getTerrainGrid("gimpo");
  const find = (kind: string) => {
    for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) if (grid[y][x] === kind) return { x, y };
    throw new Error("cell not found");
  };
  const edit = (kind: "F" | "M") => {
    const { x, y } = find(kind);
    const terrainEdits = { [`${x},${y}`]: { from: kind, reason: "길" } };
    return { x, y, after: { ...base, grid: applyTerrainEdits(grid, terrainEdits), terrainEdits, facilities: [] as PlacedFacility[] } };
  };

  it("숲을 고르면 숲 문장, 산을 고르면 산 문장으로 묻는다(시설 종류는 쓰지 않는다)", () => {
    for (const kind of ["F", "M"] as const) {
      const { x, y, after } = edit(kind);
      const { question } = afterChange({ ...base, grid }, after, {});
      expect(question).toMatchObject({ ruleId: "T8", x, y, text: T8_QUESTIONS[kind], terrainFrom: kind });
    }
  });

  it("되돌리면 질문이 없고, 가까이에 자연과 어울리는 시설이 있으면 걸리지 않는다", () => {
    const { x, y, after } = edit("F");
    expect(afterChange(after, { ...base, grid }, {}).question).toBeNull();
    const park: PlacedFacility = { id: "p", type: "park", x, y: y + 1 };
    expect(afterChange({ ...base, grid }, { ...after, facilities: [park] }, {}).question).toBeNull();
  });
});
