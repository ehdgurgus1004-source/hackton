import { describe, expect, it } from "vitest";
import { exampleLanduse } from "@/lib/examples";
import { getTerrainGrid, mapSize } from "@/lib/map";
import {
  evidenceText,
  isSingleQuestion,
  mapText,
  paintCell,
  parseLanduse,
  parseProblems,
  socialSubmitProblem,
} from "@/lib/social";
import { SEEDS } from "@/data/seeds";

const grid = getTerrainGrid("gimpo");

describe("paintCell", () => {
  it("물 칸에는 보전만 칠한다", () => {
    // (0,0)은 gimpo의 하천
    expect(paintCell(grid, {}, 0, 0, "res")).toEqual({ landuse: {}, ok: false });
    expect(paintCell(grid, {}, 0, 0, "cons")).toEqual({ landuse: { "0,0": "cons" }, ok: true });
  });

  it("평지는 어느 색이든 칠하고 지우개로 지운다", () => {
    const { landuse } = paintCell(grid, {}, 3, 3, "com");
    expect(landuse).toEqual({ "3,3": "com" });
    expect(paintCell(grid, landuse, 3, 3, "erase").landuse).toEqual({});
  });
});

describe("기록원에게 보내는 글", () => {
  const seed = SEEDS.gimpo;

  it("0-1은 문제 유형과 근거만 보낸다", () => {
    const text = evidenceText(seed.problems);
    expect(text).toContain("문제 유형: 교통");
    expect(text).toContain("183.7%");
    expect(text).not.toMatch(/\(\d+,\s*\d+\)/);
  });

  it("0-2는 지도를 좌표 없이 글로 바꾼다", () => {
    const text = mapText(grid, seed.problems, exampleLanduse("gimpo"), seed.landuseReason);
    expect(text).toContain("문제 표시 3개: 교통 2개, 재해 1개");
    expect(text).toContain("1번 표시(교통)가 놓인 칸의 지형: 평지");
    expect(text).toMatch(/보전으로 칠한 갯벌 \d+칸/);
    expect(text).toMatch(/주거 \d+칸/);
    expect(text).toContain(`토지이용 이유: ${seed.landuseReason}`);
    expect(text).not.toMatch(/\d+\s*,\s*\d+/);
  });
});

describe("서버가 받는 자료 검사", () => {
  it("문제 유형이 목록에 없거나 근거가 비면 받지 않는다", () => {
    expect(parseProblems([{ x: 1, y: 1, type: "날씨", evidence: "a" }], true)).toBeNull();
    expect(parseProblems([{ x: 1, y: 1, type: "교통", evidence: " " }], true)).toBeNull();
    expect(parseProblems([], true)).toBeNull();
    expect(parseProblems([{ x: 16, y: 1, type: "교통", evidence: "a" }], true, mapSize("gimpo"))).toBeNull();
    expect(parseProblems([{ x: 16, y: 1, type: "교통", evidence: "a" }], true, mapSize("pyeongchang"))).toHaveLength(1);
    expect(parseProblems([{ type: "교통", evidence: "a" }], false)).toHaveLength(1);
  });

  it("토지이용의 물 칸에 칠한 보전 아닌 색은 버린다", () => {
    expect(parseLanduse({ "0,0": "res", "3,3": "res" }, grid)).toEqual({ "3,3": "res" });
    expect(parseLanduse({ "3,3": "farm" }, grid)).toBeNull();
    expect(parseLanduse({ "20,3": "res" }, grid)).toBeNull();
  });
});

describe("기록원의 답과 제출 조건", () => {
  it("질문이 정확히 1개인 답만 쓴다", () => {
    expect(isSingleQuestion("카드의 어느 줄을 보셨나요?")).toBe(true);
    expect(isSingleQuestion("좋은 문제예요.")).toBe(false);
    expect(isSingleQuestion("왜죠? 어디서요?")).toBe(false);
  });

  it("문제, 토지이용, 이유, 문제 목록이 모두 있어야 제출된다", () => {
    const problem = { id: "p1", x: 3, y: 3, type: "교통" as const, evidence: "카드" };
    const ok = { problems: [problem], landuse: { "3,3": "res" as const }, landuseReason: "a", problemList: "a" };
    expect(socialSubmitProblem({ ...ok, problems: [] })).toBeNull();
    expect(socialSubmitProblem({ ...ok, problems: [{ ...problem, evidence: " " }] })).not.toBeNull();
    expect(socialSubmitProblem({ ...ok, landuse: {} })).toContain("구역");
    expect(socialSubmitProblem({ ...ok, landuseReason: "" })).not.toBeNull();
    expect(socialSubmitProblem({ ...ok, problemList: "" })).not.toBeNull();
    expect(socialSubmitProblem(ok)).toBeNull();
  });

  it("기록원 질문을 받았다면 답을 쓰고 고칠지 정해야 제출된다. 받지 않았으면 건너뛴다", () => {
    const ok = {
      problems: [{ id: "p1", x: 3, y: 3, type: "교통" as const, evidence: "카드" }],
      landuse: { "3,3": "res" as const },
      landuseReason: "a",
      problemList: "a",
    };
    const turn = { question: "q?", fallback: true, answer: "", decision: null, askedAt: "" };
    expect(socialSubmitProblem({ ...ok, recorder: {} })).toBeNull();
    expect(socialSubmitProblem({ ...ok, recorder: { evidence: turn } })).toContain("답을 써");
    expect(socialSubmitProblem({ ...ok, recorder: { evidence: { ...turn, answer: "카드를 봤다" } } })).toContain("정해");
    const answered = { ...turn, answer: "카드를 봤다", decision: "keep" as const };
    expect(socialSubmitProblem({ ...ok, recorder: { evidence: answered } })).toBeNull();
    expect(socialSubmitProblem({ ...ok, recorder: { evidence: answered, map: turn } })).toContain("지도");
  });
});
