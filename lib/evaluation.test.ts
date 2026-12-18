import { describe, expect, it } from "vitest";
import { EMPTY_EVALUATION, evaluationFacts, isEvaluationComplete, normalizeEvaluation } from "@/lib/evaluation";
import { MAP_HEIGHT, MAP_WIDTH, type CellKind } from "@/lib/map";
import type { NotebookRequest, RuleInput } from "@/lib/rules";

const grid: CellKind[][] = Array.from({ length: MAP_HEIGHT }, () => Array.from({ length: MAP_WIDTH }, () => "P" as CellKind));
const residents = [{ id: "r1", home: { x: 0, y: 0 } }];
const request = (id: string, relation: "within" | "beyond", distance: number, facilityId: "park" | "factory"): NotebookRequest => ({
  id,
  residentId: "r1",
  facilityId,
  relation,
  distance,
  reason: "",
});

function input(patch: Partial<RuleInput>): RuleInput {
  return { grid, landuse: {}, facilities: [], requests: [], residents, ...patch };
}

describe("세 기준 사실 계산", () => {
  it("사용자 요구: 지켜짐·아직·어긋남 줄 수", () => {
    const facts = evaluationFacts(
      input({
        requests: [request("a", "within", 3, "park"), request("b", "within", 3, "factory"), request("c", "beyond", 3, "factory")],
        facilities: [
          { id: "p", type: "park", x: 1, y: 1 },
          { id: "f", type: "factory", x: 1, y: 0 },
        ],
      }),
    );
    expect(facts.needs).toEqual({ met: 2, pending: 0, broken: 1, total: 3 });
  });

  it("환경과 조건: T1~T7만 쉬운 말로 담고 T8은 담지 않는다", () => {
    const facts = evaluationFacts(
      input({
        facilities: [{ id: "f", type: "factory", x: 1, y: 0 }],
        terrainEdits: { "10,10": { from: "F", reason: "길을 내려고" } },
      }),
    );
    expect(facts.conditions.items.map((i) => i.ruleId)).toEqual(["T2"]);
    expect(facts.conditions.items[0].text).toContain("(1, 0)");
  });

  it("지속가능성: 바꾼 칸 수, T8 칸, 보전 구역 시설, 자연과 어울리는 시설 수", () => {
    const facts = evaluationFacts(
      input({
        landuse: { "5,5": "cons" },
        terrainEdits: { "10,10": { from: "F", reason: "a" }, "12,8": { from: "M", reason: "b" } },
        facilities: [
          { id: "s", type: "school", x: 5, y: 5 },
          { id: "p", type: "park", x: 11, y: 10 },
        ],
      }),
    );
    expect(facts.sustainability.changedCells).toBe(2);
    expect(facts.sustainability.t8Cells).toEqual([{ x: 12, y: 8 }]);
    expect(facts.sustainability.conserveFacilities).toHaveLength(1);
    expect(facts.sustainability.natureFriendlyCount).toBe(1);
  });
});

describe("평가 글", () => {
  it("값이 없거나 이상해도 빈 값으로 읽는다", () => {
    expect(normalizeEvaluation(undefined)).toEqual(EMPTY_EVALUATION);
    expect(normalizeEvaluation({ needs: 3, improvement: "고침" })).toEqual({ ...EMPTY_EVALUATION, improvement: "고침" });
  });

  it("네 칸이 모두 차야 완성이다", () => {
    const full = { needs: "a", conditions: "b", sustainability: "c", improvement: "d" };
    expect(isEvaluationComplete(full)).toBe(true);
    expect(isEvaluationComplete({ ...full, improvement: "  " })).toBe(false);
    expect(isEvaluationComplete(null)).toBe(false);
  });
});
