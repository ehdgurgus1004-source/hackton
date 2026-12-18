import { describe, expect, it } from "vitest";
import { getTerrainGrid, mapSize } from "@/lib/map";
import { demoNextStep, demoSceneOf, demoSceneStep, demoSurveyStep, canMarkSurvey, canSubmitSurvey, getMapResidents, nextSurveyStep, parseCentralProblem, problemsFromCentral, surveyStepOf, tallyMarks, applyPending, shownStepMarks, stickerOf, villagerSpot, SURVEY_STICKERS, type MarkInput, type SurveyMark } from "@/lib/survey";
import { getResidents } from "@/data/residents";

describe("getMapResidents", () => {
  it("지형마다 조사에서 만난 4번 주민까지 4명을 돌려준다", () => {
    for (const t of ["gimpo", "pyeongchang", "sinan", "gangneung"] as const) {
      const list = getMapResidents(t);
      expect(list).toHaveLength(4);
      expect(list.slice(0, getResidents(t).length)).toEqual(getResidents(t));
    }
    // 평창(1모둠)은 윤보라도 집과 부탁이 있는 주민이라 getResidents와 같다.
    expect(getMapResidents("pyeongchang")).toEqual(getResidents("pyeongchang"));
    expect(getMapResidents("pyeongchang")[3]).toMatchObject({ name: "윤보라", home: { x: 10, y: 7 } });
  });
});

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
    expect(parseCentralProblem({ ...full, cells: ["16,0"] }, mapSize("gimpo"))).toBeNull();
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

describe("demoSurveyStep (시연용 1모둠 단추)", () => {
  const base = { groupNumber: 1, openStage: 1, step: 1 };
  it("1모둠만 허용한다", () => {
    expect(demoSurveyStep({ ...base, action: "next" })).toEqual({ ok: true, step: 5 });
    expect(demoSurveyStep({ ...base, step: 5, action: "prev" })).toEqual({ ok: true, step: 1 });
    expect(demoSurveyStep({ ...base, groupNumber: 2, action: "next" })).toMatchObject({ ok: false, status: 403 });
  });
  it("주민 조사 다음은 바로 중심 문제, 그다음 구역 나누기다(다음 주민으로 넘기지 않는다)", () => {
    expect([0, 1, 5].map((step) => demoNextStep(step, "next"))).toEqual([1, 5, 6]);
    expect([6, 5].map((step) => demoNextStep(step, "prev"))).toEqual([5, 1]);
    expect(demoNextStep(3, "next")).toBe(5);
  });
  it("범위 밖과 닫힌 교과는 거절한다", () => {
    expect(demoSurveyStep({ ...base, step: 6, action: "next" })).toMatchObject({ ok: false });
    expect(demoSurveyStep({ ...base, step: 1, action: "prev" })).toMatchObject({ ok: false });
    expect(demoSurveyStep({ ...base, openStage: 2, action: "next" })).toMatchObject({ ok: false });
    expect(demoSurveyStep({ ...base, action: "jump" })).toMatchObject({ ok: false, status: 400 });
  });
  it("0에서 다음은 조사 시작이다", () => {
    expect(demoSurveyStep({ ...base, step: 0, action: "next" })).toEqual({ ok: true, step: 1 });
  });
});

describe("problemsFromCentral", () => {
  it("중심 문제의 칸마다 문제 하나로 바꾼다", () => {
    const out = problemsFromCentral({ type: "교통", reason: "버스가 드물다", cells: ["3,4", "5,6"] });
    expect(out).toEqual([
      { id: "c1", x: 3, y: 4, type: "교통", evidence: "버스가 드물다" },
      { id: "c2", x: 5, y: 6, type: "교통", evidence: "버스가 드물다" },
    ]);
    expect(problemsFromCentral(null)).toEqual([]);
  });
});

describe("demoSceneStep (가정 3장면·기술 4장면)", () => {
  const base = { groupNumber: 1, openStage: 2, scene: 1 };
  it("가정은 1→2→3, 기술은 1→2→3→4로 오간다", () => {
    expect(demoSceneStep({ ...base, action: "next" })).toEqual({ ok: true, scene: 2 });
    expect(demoSceneStep({ ...base, scene: 3, action: "prev" })).toEqual({ ok: true, scene: 2 });
    expect(demoSceneStep({ ...base, scene: 3, action: "next" })).toMatchObject({ ok: false, status: 409 });
    expect(demoSceneStep({ ...base, openStage: 3, scene: 3, action: "next" })).toEqual({ ok: true, scene: 4 });
    expect(demoSceneStep({ ...base, openStage: 3, scene: 4, action: "next" })).toMatchObject({ ok: false, status: 409 });
    expect(demoSceneStep({ ...base, action: "prev" })).toMatchObject({ ok: false, status: 409 });
  });
  it("1모둠만, 열린 교과만 허용한다", () => {
    expect(demoSceneStep({ ...base, groupNumber: 2, action: "next" })).toMatchObject({ ok: false, status: 403 });
    expect(demoSceneStep({ ...base, openStage: 1, action: "next" })).toMatchObject({ ok: false, status: 409 });
    expect(demoSceneStep({ ...base, action: "jump" })).toMatchObject({ ok: false, status: 400 });
  });
  it("장면 번호는 state.demoScene에서 읽고, 없거나 이상하면 1", () => {
    expect(demoSceneOf(3, { demoScene: 4, requests: [], facilities: [] })).toBe(4);
    expect(demoSceneOf(2, { demoScene: 4 })).toBe(1);
    expect(demoSceneOf(2, { requests: [{}] })).toBe(1);
    expect(demoSceneOf(2, null)).toBe(1);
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

describe("shownStepMarks", () => {
  const marks: SurveyMark[] = [
    { id: "a", residentNo: 1, seat: 1, x: 1, y: 1, memo: "m" },
    { id: "b", residentNo: 2, seat: 2, x: 2, y: 2, memo: "m" },
  ];
  it("이야기를 듣기 전(heard 0)에는 미리 들어간 스티커도 보여 주지 않는다", () => {
    expect(shownStepMarks(marks, 2, 0)).toEqual([]);
  });
  it("한 줄이라도 들으면 지금 차례 주민의 스티커만 보여 준다", () => {
    expect(shownStepMarks(marks, 2, 1).map((m) => m.id)).toEqual(["b"]);
  });
});
