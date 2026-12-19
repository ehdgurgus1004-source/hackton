import { describe, expect, it } from "vitest";
import { getResidents } from "@/data/residents";
import { TERRAIN_IDS } from "@/data/terrains";
import { exampleRuleInput } from "@/lib/examples";
import type { CellKind } from "@/lib/map";

const MAP_WIDTH = 16;
const MAP_HEIGHT = 12;
import {
  FIXED_QUESTIONS,
  QUESTION_ORDER,
  T8_QUESTIONS,
  canPlace,
  cellDistance,
  checkAll,
  checkTerrainRules,
  expandLanduse,
  findNewIssues,
  pickQuestion,
  requestStatus,
  type Landuse,
  type NotebookRequest,
  type PlacedFacility,
  type ResidentHome,
  type RuleInput,
  type TerrainEdits,
} from "@/lib/rules";
import type { FacilityId } from "@/data/facilities";

// 모두 평지인 지도에 몇 칸만 바꿔 넣는다.
function makeGrid(patch: Record<string, CellKind> = {}): CellKind[][] {
  return Array.from({ length: MAP_HEIGHT }, (_, y) =>
    Array.from({ length: MAP_WIDTH }, (_, x) => patch[`${x},${y}`] ?? "P"),
  );
}

let nextId = 0;
const f = (type: FacilityId, x: number, y: number): PlacedFacility => ({ id: `f${nextId++}`, type, x, y });

const farResident: ResidentHome = { id: "far", home: { x: 15, y: 11 } };

function input(partial: Partial<RuleInput>): RuleInput {
  return {
    grid: makeGrid(),
    landuse: {},
    facilities: [],
    requests: [],
    residents: [farResident],
    ...partial,
  };
}

const ruleIds = (i: RuleInput) => checkTerrainRules(i).map((x) => (x.kind === "rule" ? x.ruleId : "request"));

describe("cellDistance", () => {
  it("가로 칸 수 + 세로 칸 수", () => {
    expect(cellDistance({ x: 1, y: 2 }, { x: 4, y: 0 })).toBe(5);
  });
});

describe("canPlace (막는 것)", () => {
  const grid = makeGrid({ "1,1": "R", "2,2": "W", "3,3": "L" });
  const residents = [{ id: "a", home: { x: 5, y: 5 } }];
  const school = f("school", 6, 6);
  const base = { grid, residents, facilities: [school] };

  it("하천에는 다리만", () => {
    expect(canPlace(base, "house", 1, 1)).toMatchObject({ ok: false, reason: "water", message: "여기는 물이에요" });
    expect(canPlace(base, "bridge", 1, 1).ok).toBe(true);
  });
  it("바다에는 다리와 선착장만", () => {
    expect(canPlace(base, "bridge", 2, 2).ok).toBe(true);
    expect(canPlace(base, "dock", 2, 2).ok).toBe(true);
    expect(canPlace(base, "road", 2, 2)).toMatchObject({ ok: false, reason: "water" });
    expect(canPlace(base, "house", 2, 2)).toMatchObject({ ok: false, reason: "water" });
  });
  it("석호에는 아무것도", () => {
    expect(canPlace(base, "bridge", 3, 3).ok).toBe(false);
    expect(canPlace(base, "dock", 3, 3).ok).toBe(false);
  });
  it("주민 집 칸과 이미 시설이 있는 칸", () => {
    expect(canPlace(base, "park", 5, 5)).toMatchObject({ ok: false, reason: "home" });
    expect(canPlace(base, "park", 6, 6)).toMatchObject({ ok: false, reason: "occupied" });
  });
  it("옮기는 시설은 제자리에 다시 놓을 수 있다", () => {
    expect(canPlace(base, "school", 6, 6, school.id).ok).toBe(true);
  });
  it("지도 밖", () => {
    expect(canPlace(base, "park", 16, 0).ok).toBe(false);
  });
  it("숲, 산, 갯벌에는 놓을 수 있다(막지 않는다)", () => {
    const g = makeGrid({ "0,0": "F", "1,0": "M", "2,0": "T", "3,0": "S" });
    for (const x of [0, 1, 2, 3]) expect(canPlace({ ...base, grid: g }, "factory", x, 0).ok).toBe(true);
  });
});

describe("지형 규칙", () => {
  it("T1: 하천과 맞닿은 돌봄 시설, 1칸 안에 제방 없음", () => {
    const grid = makeGrid({ "5,4": "R" });
    expect(ruleIds(input({ grid, facilities: [f("school", 5, 5)] }))).toEqual(["T1"]);
    expect(ruleIds(input({ grid, facilities: [f("school", 5, 5), f("levee", 6, 5)] }))).toEqual([]);
    // 대각선은 맞닿은 것이 아니다
    expect(ruleIds(input({ grid, facilities: [f("school", 6, 5)] }))).toEqual([]);
    // 돌봄 시설이 아니면 걸리지 않는다
    expect(ruleIds(input({ grid, facilities: [f("market", 5, 5)] }))).toEqual([]);
  });

  it("T2: 꺼리는 시설 2칸 안에 돌봄 시설이나 주민 집", () => {
    expect(ruleIds(input({ facilities: [f("factory", 2, 2), f("school", 4, 2), f("road", 3, 2)] }))).toEqual(["T2"]);
    expect(ruleIds(input({ facilities: [f("waste", 2, 2), f("school", 5, 2)] }))).toEqual([]);
    const residents = [{ id: "a", home: { x: 3, y: 3 } }];
    expect(ruleIds(input({ residents, facilities: [f("factory", 2, 2)] }))).toEqual(["T2"]);
  });

  it("T3: 갯벌·모래사장에는 자연과 어울리는 시설과 선착장만", () => {
    const grid = makeGrid({ "0,0": "T", "1,0": "S" });
    expect(ruleIds(input({ grid, facilities: [f("market", 0, 0)] }))).toEqual(["T3"]);
    expect(ruleIds(input({ grid, facilities: [f("shop", 1, 0)] }))).toEqual(["T3"]);
    expect(ruleIds(input({ grid, facilities: [f("dock", 0, 0), f("eco_center", 1, 0)] }))).toEqual([]);
  });

  it("T4: 숲·산에는 자연과 어울리는 시설만", () => {
    const grid = makeGrid({ "0,0": "F", "1,0": "M" });
    expect(ruleIds(input({ grid, facilities: [f("school", 0, 0), f("solar", 1, 0)] }))).toEqual(["T4", "T4"]);
    expect(ruleIds(input({ grid, facilities: [f("park", 0, 0), f("wind", 1, 0)] }))).toEqual([]);
  });

  it("T5: 주거 시설 2칸 안에 도로나 다리", () => {
    expect(ruleIds(input({ facilities: [f("house", 5, 5)] }))).toEqual(["T5"]);
    expect(ruleIds(input({ facilities: [f("house", 5, 5), f("road", 6, 6)] }))).toEqual([]);
    expect(ruleIds(input({ facilities: [f("apartment", 5, 5), f("bridge", 5, 7)] }))).toEqual([]);
    expect(ruleIds(input({ facilities: [f("house", 5, 5), f("road", 7, 6)] }))).toEqual(["T5"]);
  });

  it("T6: 보전으로 칠한 칸에는 자연과 어울리는 시설만", () => {
    const landuse: Landuse = { "2,2": "cons", "3,3": "res" };
    expect(ruleIds(input({ landuse, facilities: [f("shop", 2, 2)] }))).toEqual(["T6"]);
    expect(ruleIds(input({ landuse, facilities: [f("walkway", 2, 2), f("shop", 3, 3)] }))).toEqual([]);
  });

  it("T7: 꺼리는 시설 2칸 안에 하천이나 석호", () => {
    expect(ruleIds(input({ grid: makeGrid({ "4,2": "L" }), facilities: [f("waste", 2, 2)] }))).toEqual(["T7"]);
    expect(ruleIds(input({ grid: makeGrid({ "5,2": "R" }), facilities: [f("waste", 2, 2)] }))).toEqual([]);
  });

  it("집이 가장 가까운 주민이 묻는다", () => {
    const residents = [
      { id: "near", home: { x: 1, y: 1 } },
      { id: "far", home: { x: 10, y: 10 } },
    ];
    const [issue] = checkTerrainRules(input({ residents, facilities: [f("house", 3, 3)] }));
    expect(issue.residentId).toBe("near");
  });
});

describe("부탁 검사", () => {
  const residents = [{ id: "a", home: { x: 5, y: 5 } }];
  const within: NotebookRequest = { id: "r1", residentId: "a", facilityId: "school", relation: "within", distance: 3, reason: "" };
  const beyond: NotebookRequest = { id: "r2", residentId: "a", facilityId: "factory", relation: "beyond", distance: 4, reason: "" };

  it("안: 가장 가까운 것이 칸 수 이하이면 지켜짐, 없거나 멀면 아직", () => {
    expect(requestStatus(within, residents, [])).toBe("pending");
    expect(requestStatus(within, residents, [f("school", 9, 9)])).toBe("pending");
    expect(requestStatus(within, residents, [f("school", 9, 9), f("school", 7, 6)])).toBe("met");
  });

  it("밖: 없거나 칸 수보다 멀면 지켜짐, 안쪽이면 어긋남", () => {
    expect(requestStatus(beyond, residents, [])).toBe("met");
    expect(requestStatus(beyond, residents, [f("factory", 10, 5)])).toBe("met");
    expect(requestStatus(beyond, residents, [f("factory", 9, 5)])).toBe("broken");
  });

  it("어긋남만 걸린 것으로 낸다", () => {
    const issues = checkAll(input({ residents, requests: [within, beyond], facilities: [f("factory", 6, 5)] }));
    expect(issues.filter((i) => i.kind === "request").map((i) => i.key)).toEqual(["request:r2"]);
  });
});

describe("걸렸을 때의 흐름", () => {
  it("새로 걸린 것만 고른다", () => {
    const house = f("house", 5, 5);
    const before = checkAll(input({ facilities: [house] }));
    const after = checkAll(input({ facilities: [house, f("house", 9, 9)] }));
    const fresh = findNewIssues(before, after);
    expect(fresh).toHaveLength(1);
    expect(fresh[0].kind === "rule" && fresh[0].facility.x).toBe(9);
  });

  it("새로 걸린 것이 없으면 아무 말도 하지 않는다", () => {
    expect(pickQuestion([])).toBeNull();
  });

  it("부탁 어긋남 → T1 → T2 → T7 → T3 → T4 → T6 → T5 순서로 하나만", () => {
    const residents = [{ id: "a", home: { x: 6, y: 5 } }];
    const req: NotebookRequest = { id: "r", residentId: "a", facilityId: "factory", relation: "beyond", distance: 4, reason: "" };
    const grid = makeGrid({ "7,4": "T" });
    // 갯벌 위 공장: 집과 가까워 T2, 갯벌이라 T3, 부탁 어긋남
    const issues = checkAll(input({ grid, residents, requests: [req], facilities: [f("factory", 7, 4)] }));
    expect(pickQuestion(issues)?.kind).toBe("request");
    const noRequest = issues.filter((i) => i.kind === "rule");
    const picked = pickQuestion(noRequest);
    expect(picked?.kind === "rule" && picked.ruleId).toBe("T2");
    const onlyT3T5 = checkTerrainRules(input({ grid, facilities: [f("house", 7, 4)] }));
    const p2 = pickQuestion(onlyT3T5);
    expect(p2?.kind === "rule" && p2.ruleId).toBe("T3");
  });
});

describe("expandLanduse", () => {
  it("하천·석호·바다 칸에는 보전만 칠한다", () => {
    const grid = makeGrid({ "1,0": "R" });
    const landuse = expandLanduse(grid, [{ kind: "res", from: [0, 0], to: [2, 0] }]);
    expect(landuse).toEqual({ "0,0": "res", "2,0": "res" });
    expect(expandLanduse(grid, [{ kind: "cons", from: [1, 0], to: [1, 0] }])).toEqual({ "1,0": "cons" });
  });
});

describe("11장 예시 자료", () => {
  describe.each(TERRAIN_IDS)("%s", (terrainId) => {
    const ex = exampleRuleInput(terrainId);

    it("모든 시설이 놓을 수 있는 칸에 있다(물 위, 주민 집, 겹침 없음)", () => {
      for (const fac of ex.facilities) {
        const others = ex.facilities.filter((o) => o.id !== fac.id);
        const check = canPlace({ grid: ex.grid, residents: ex.residents, facilities: others }, fac.type, fac.x, fac.y);
        expect(check, `${fac.type} (${fac.x}, ${fac.y})`).toEqual({ ok: true });
      }
    });

    it("T1, T3, T4, T5에 걸리지 않는다", () => {
      const hits = checkTerrainRules(ex).filter(
        (i) => i.kind === "rule" && ["T1", "T3", "T4", "T5"].includes(i.ruleId),
      );
      expect(hits.map((i) => i.key)).toEqual([]);
    });

    // 평창(1모둠)은 주민 조사의 넷째 주민 윤보라까지 4명, 부탁 6개다.
    const residentCount = terrainId === "pyeongchang" ? 4 : 3;

    it("부탁이 모두 지켜진다", () => {
      expect(ex.requests).toHaveLength(terrainId === "pyeongchang" ? 6 : 5);
      for (const r of ex.requests) {
        expect(requestStatus(r, ex.residents, ex.facilities), `${r.residentId} ${r.facilityId}`).toBe("met");
      }
    });

    it("주민의 집이 물 위에 있지 않다", () => {
      const residents = getResidents(terrainId);
      expect(residents).toHaveLength(residentCount);
      for (const r of residents) expect(["R", "L", "W"]).not.toContain(ex.grid[r.home.y][r.home.x]);
    });
  });
});

describe("T8: 고른 땅", () => {
  const edits = { "5,5": { from: "F" as const, reason: "길을 내려고" } };
  const t8 = (facilities: PlacedFacility[], e: TerrainEdits = edits) =>
    checkTerrainRules(input({ grid: makeGrid(), facilities, terrainEdits: e })).filter(
      (i) => i.kind === "rule" && i.ruleId === "T8",
    );

  it("2칸 안에 자연 시설이 없으면 걸리고 원래 땅이 따라온다", () => {
    const hits = t8([f("school", 5, 6)]);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ key: "T8:5,5", from: "F", residentId: "far" });
  });

  it("공원, 저류지, 저수지가 2칸 안에 있으면 안 걸린다", () => {
    expect(t8([f("park", 5, 7)])).toHaveLength(0);
    expect(t8([f("retention_pond", 4, 4)])).toHaveLength(0);
    expect(t8([f("reservoir", 6, 6)])).toHaveLength(0);
    expect(t8([f("park", 5, 8)])).toHaveLength(1);
  });

  it("고른 땅이 없으면 걸리지 않고, T4 다음에 묻는다", () => {
    expect(t8([], {})).toHaveLength(0);
    const order = QUESTION_ORDER;
    expect(order.indexOf("T8")).toBe(order.indexOf("T4") + 1);
    expect(FIXED_QUESTIONS.T8).toBe("여기 있던 나무들이 없어졌네요. 큰비가 오는 날 흙과 빗물은 어디로 갈까요?");
    expect(T8_QUESTIONS.M).toBe("산을 깎았네요. 깎인 비탈 아래에 사는 사람들은 비 오는 날 괜찮을까요?");
  });
});
