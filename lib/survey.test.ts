import { describe, expect, it } from "vitest";
import { getTerrainGrid } from "@/lib/map";
import { canMarkSurvey, canSubmitSurvey, nextSurveyStep, parseCentralProblem, surveyStepOf, tallyMarks, applyPending, stickerOf, villagerSpot, SURVEY_STICKERS, type MarkInput, type SurveyMark } from "@/lib/survey";

function findCell(pred: (kind: string) => boolean) {
  const grid = getTerrainGrid("gimpo");
  for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) if (pred(grid[y][x])) return { x, y };
  throw new Error("cell not found");
}

const land = findCell((k) => k === "P");
const water = findCell((k) => k === "W" || k === "L");
const base: MarkInput = { openStage: 1, readOnly: false, step: 2, residentNo: 2, terrainId: "gimpo", ...land, memo: "", countForResident: 0, op: "add" };

describe("nextSurveyStep", () => {
  it("시작은 0에서만, 4 다음은 5, 5 다음은 6", () => {
    expect(nextSurveyStep(0, "start")).toBe(1);
    expect(nextSurveyStep(2, "start")).toBe(2);
    expect(nextSurveyStep(1, "next")).toBe(2);
    expect(nextSurveyStep(4, "next")).toBe(5);
    expect(nextSurveyStep(5, "next")).toBe(6);
  });
  it("범위 밖이면 그대로 둔다", () => {
    expect(nextSurveyStep(0, "next")).toBe(0);
    expect(nextSurveyStep(6, "next")).toBe(6);
    expect(nextSurveyStep(1, "prev")).toBe(1);
    expect(nextSurveyStep(6, "prev")).toBe(5);
  });
});

describe("canMarkSurvey", () => {
  it("지금 주민의 점은 받는다", () => {
    expect(canMarkSurvey(base)).toEqual({ ok: true });
  });
  it("1단계가 아니거나 읽기 전용이거나 지금 주민이 아니면 이유와 함께 막는다", () => {
    expect(canMarkSurvey({ ...base, openStage: 2 })).toMatchObject({ ok: false, reason: "stage" });
    expect(canMarkSurvey({ ...base, readOnly: true })).toMatchObject({ ok: false, reason: "readonly" });
    expect(canMarkSurvey({ ...base, residentNo: 3 })).toMatchObject({ ok: false, reason: "turn" });
    expect(canMarkSurvey({ ...base, step: 5, residentNo: 2 })).toMatchObject({ ok: false, reason: "turn" });
  });
  it("물 칸, 지도 밖, 5개 초과, 30자 초과 메모를 막는다", () => {
    expect(canMarkSurvey({ ...base, ...water })).toMatchObject({ ok: false, reason: "water" });
    expect(canMarkSurvey({ ...base, x: 16 })).toMatchObject({ ok: false, reason: "range" });
    expect(canMarkSurvey({ ...base, countForResident: 5 })).toMatchObject({ ok: false, reason: "limit" });
    expect(canMarkSurvey({ ...base, memo: "가".repeat(31) })).toMatchObject({ ok: false, reason: "memo" });
    expect(canMarkSurvey({ ...base, memo: "가".repeat(30) })).toEqual({ ok: true });
  });
  it("고치기는 5개째여도 되고, 지우기는 칸 검사를 하지 않는다", () => {
    expect(canMarkSurvey({ ...base, op: "update", countForResident: 4 })).toEqual({ ok: true });
    expect(canMarkSurvey({ ...base, op: "remove", ...water, memo: "x".repeat(99) })).toEqual({ ok: true });
  });
});

describe("tallyMarks", () => {
  it("칸마다 점 수와 겹친 주민 번호를 센다", () => {
    const t = tallyMarks([
      { residentNo: 3, x: 1, y: 1 },
      { residentNo: 1, x: 1, y: 1 },
      { residentNo: 1, x: 1, y: 1 },
      { residentNo: 2, x: 4, y: 5 },
    ]);
    expect(t["1,1"]).toEqual({ count: 3, residentNos: [1, 3] });
    expect(t["4,5"]).toEqual({ count: 1, residentNos: [2] });
  });
});

describe("중심 문제", () => {
  const full = { type: "교통", reason: "점이 겹쳤다", cells: ["1,1", "2,2"] };
  it("작성 중인 값과 이상한 값을 가른다", () => {
    expect(parseCentralProblem(full)).toEqual(full);
    expect(parseCentralProblem({ ...full, cells: [] })).not.toBeNull();
    expect(parseCentralProblem({ ...full, type: "정답" })).toBeNull();
    expect(parseCentralProblem({ ...full, cells: ["16,0"] })).toBeNull();
    expect(parseCentralProblem("x")).toBeNull();
  });
  it("step 6이면 유형, 칸, 이유가 있어야 제출한다", () => {
    expect(canSubmitSurvey(0, undefined)).toEqual({ ok: true });
    expect(canSubmitSurvey(5, undefined)).toEqual({ ok: true });
    expect(canSubmitSurvey(6, full)).toEqual({ ok: true });
    for (const bad of [undefined, { ...full, cells: [] }, { ...full, reason: "  " }]) {
      expect(canSubmitSurvey(6, bad)).toEqual({ ok: false, message: "조사에서 정한 중심 문제를 적어 주세요." });
    }
  });
});

describe("surveyStepOf", () => {
  it("열이 없거나 이상하면 0", () => {
    expect(surveyStepOf({ survey_step: 3 })).toBe(3);
    expect(surveyStepOf({})).toBe(0);
    expect(surveyStepOf({ survey_step: 9 })).toBe(0);
  });
});

describe("불편 스티커", () => {
  const m = (id: string, x = 1, memo = "위험하다"): SurveyMark => ({ id, residentNo: 1, seat: 1, x, y: 1, memo });
  it("스티커는 메모 고르기 값과 같고 모르는 글자는 핀으로 보인다", () => {
    expect(SURVEY_STICKERS.length).toBeGreaterThan(0);
    expect(stickerOf("위험하다").short).toBe("위험해요");
    expect(stickerOf("내가 쓴 말").emoji).toBe("📌");
  });
  it("확인 전의 붙이기, 바꾸기, 떼기를 서버 점 위에 덧씌운다", () => {
    const server = [m("a"), m("b", 2)];
    const out = applyPending(server, [
      { op: "add", mark: m("c", 3) },
      { op: "update", mark: m("a", 1, "너무 멀다") },
      { op: "remove", mark: m("b", 2) },
    ]);
    expect(out.map((x) => [x.id, x.memo])).toEqual([["a", "너무 멀다"], ["c", "위험하다"]]);
    expect(applyPending(server, [])).toBe(server);
  });
  it("주민 서는 칸은 물이 아니다", () => {
    for (const seat of [1, 2, 3, 4]) {
      const { x, y } = villagerSpot("gimpo", seat);
      expect(["W", "L"]).not.toContain(getTerrainGrid("gimpo")[y][x]);
    }
  });
});
