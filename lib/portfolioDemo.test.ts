import { describe, expect, it } from "vitest";
import { DEMO_EVALUATION } from "@/data/portfolioDemo";
import { getResidents } from "@/data/residents";
import { SURVEY_MEMO_CHOICES } from "@/data/survey";
import { EVALUATION_MAX_LENGTH, evaluationFacts, hasEvaluationText } from "@/lib/evaluation";
import { getTerrainGrid } from "@/lib/map";
import { NO_SAMPLE, terrainConstraintRows } from "@/lib/portfolio";
import { fillDemoPortfolio } from "@/lib/portfolioDemo";

const empty = { terrainId: "pyeongchang" as const, scenes: {}, surveyMarks: null, centralProblem: null };

describe("fillDemoPortfolio", () => {
  it("1모둠은 비어 있는 장면, 조사, 평가를 평창 예시로 채우고 표시한다", () => {
    const out = fillDemoPortfolio({ groupNumber: 1, ...empty });
    expect(out.sample).toEqual({ survey: true, scenes: { 1: true, 2: true, 3: true }, evaluation: true });
    expect(out.scenes[1]?.problems?.length).toBeGreaterThan(0);
    expect(out.scenes[2]?.facilities?.length).toBeGreaterThan(0);
    expect(out.scenes[2]?.facilities?.every((f) => f.type !== "library" && f.type !== "school")).toBe(true);
    expect(out.scenes[3]?.facilities?.length).toBeGreaterThan(out.scenes[2]?.facilities?.length ?? 0);
    expect(hasEvaluationText(out.scenes[3]?.evaluation)).toBe(true);
    expect(out.surveyMarks?.map((m) => m.seat)).toEqual(expect.arrayContaining([1, 2, 3, 4]));
    expect(out.surveyMarks?.every((m) => SURVEY_MEMO_CHOICES.includes(m.memo))).toBe(true);
    expect(out.centralProblem?.cells.length).toBeGreaterThan(0);
  });

  it("1모둠이 이미 낸 장면과 평가는 그대로 둔다", () => {
    const evaluation = { needs: "a", conditions: "b", sustainability: "c", improvement: "d" };
    const real = { facilities: [], reflection: "내가 쓴 글", evaluation };
    const out = fillDemoPortfolio({ groupNumber: 1, ...empty, scenes: { 3: real } });
    expect(out.scenes[3]).toBe(real);
    expect(out.sample.scenes[3]).toBe(false);
    expect(out.sample.evaluation).toBe(false);
  });

  it("다른 모둠은 건드리지 않는다", () => {
    const out = fillDemoPortfolio({ groupNumber: 2, ...empty });
    expect(out).toEqual({ scenes: {}, surveyMarks: null, centralProblem: null, sample: NO_SAMPLE });
  });
});

describe("평창 예시 평가", () => {
  const evaluation = DEMO_EVALUATION.pyeongchang!;
  const scene = fillDemoPortfolio({ groupNumber: 1, ...empty }).scenes[3]!;

  it("글자 수 제한 안이고 예시 자료의 사실과 맞다", () => {
    for (const text of Object.values(evaluation)) expect(text.length).toBeLessThanOrEqual(EVALUATION_MAX_LENGTH);
    const facts = evaluationFacts({
      grid: getTerrainGrid("pyeongchang"),
      landuse: scene.landuse ?? {},
      facilities: scene.facilities ?? [],
      requests: scene.requests ?? [],
      residents: getResidents("pyeongchang"),
    });
    expect(facts.needs).toMatchObject({ met: 5, total: 5 });
    expect(terrainConstraintRows("pyeongchang", scene, scene.facilities ?? [])).toEqual([]);
  });
});
