import { describe, expect, it } from "vitest";
import { signSession, verifySession } from "@/lib/session";
import { canWriteStage, checkPlacement, checkStatePatchValues, checkSurveyStatePatch, splitStatePatch } from "@/lib/sync";
import { getTerrainGrid } from "@/lib/map";
import { getResidents } from "@/data/residents";

function findCell(terrain: "gimpo", pred: (kind: string, x: number, y: number) => boolean) {
  const grid = getTerrainGrid(terrain);
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      if (pred(grid[y][x], x, y)) return { x, y };
    }
  }
  throw new Error("cell not found");
}

describe("단계 검사", () => {
  it("열린 단계에서만 저장할 수 있다", () => {
    expect(canWriteStage(0, 1)).toBe(false);
    expect(canWriteStage(2, 3)).toBe(false);
    expect(canWriteStage(2, 1)).toBe(false);
    expect(canWriteStage(3, 3)).toBe(true);
  });

  it("열리지 않은 단계의 키와 모르는 키는 거부한다", () => {
    const { allowed, rejected } = splitStatePatch({ landuse: {}, reflection: "x", facilities: [], hack: 1 }, 1);
    expect(Object.keys(allowed)).toEqual(["landuse"]);
    expect(rejected.sort()).toEqual(["facilities", "hack", "reflection"]);
  });

  it("3단계 키 terrainEdits는 3단계에서만 받는다", () => {
    const edits = { "2,3": { from: "F", reason: "길" } };
    expect(splitStatePatch({ terrainEdits: edits }, 3).allowed).toEqual({ terrainEdits: edits });
    expect(splitStatePatch({ terrainEdits: edits }, 2).rejected).toEqual(["terrainEdits"]);
  });

  it("3단계 키 evaluation은 3단계에서만 받는다", () => {
    const evaluation = { needs: "a", conditions: "b", sustainability: "c", improvement: "d" };
    expect(splitStatePatch({ evaluation }, 3).allowed).toEqual({ evaluation });
    expect(splitStatePatch({ evaluation }, 2).rejected).toEqual(["evaluation"]);
  });

  it("아무 단계도 안 열렸으면 전부 거부한다", () => {
    expect(Object.keys(splitStatePatch({ landuse: {} }, 0).allowed)).toEqual([]);
  });

  it("3단계 최종 점검에서는 interview의 판정만 고칠 수 있다", () => {
    const stored = { interview: [{ id: "a1", residentId: "park-sunja", role: "resident", text: "답", fallback: false, createdAt: "t" }] };
    const judged = [{ ...stored.interview[0], verdict: { kind: "wrong", basis: "카드 수치와 다르다" } }];
    expect(splitStatePatch({ interview: judged }, 3, stored).allowed).toEqual({ interview: judged });
    const edited = [{ ...judged[0], text: "고친 답" }];
    expect(splitStatePatch({ interview: edited }, 3, stored).rejected).toEqual(["interview"]);
    expect(splitStatePatch({ interview: [...judged, judged[0]] }, 3, stored).rejected).toEqual(["interview"]);
    const noBasis = [{ ...stored.interview[0], verdict: { kind: "correct", basis: " " } }];
    expect(splitStatePatch({ interview: noBasis }, 3, stored).rejected).toEqual(["interview"]);
  });
});

describe("주민 조사 중 state 검사", () => {
  const central = { type: "교통", reason: "r", cells: ["1,1"] };
  it("조사 중(1~4)에는 문제 찍기 키를 거부한다", () => {
    for (const step of [1, 4]) {
      expect(checkSurveyStatePatch(step, { problems: [] }).ok).toBe(false);
      expect(checkSurveyStatePatch(step, { landuse: {} }).ok).toBe(false);
    }
    expect(checkSurveyStatePatch(0, { problems: [] }).ok).toBe(true);
    expect(checkSurveyStatePatch(6, { problems: [] }).ok).toBe(true);
    expect(checkSurveyStatePatch(3, { requests: [] }).ok).toBe(true);
  });
  it("centralProblem은 5 이상에서 올바른 값만 받는다", () => {
    expect(checkSurveyStatePatch(0, { centralProblem: central }).ok).toBe(false);
    expect(checkSurveyStatePatch(4, { centralProblem: central }).ok).toBe(false);
    expect(checkSurveyStatePatch(5, { centralProblem: central }).ok).toBe(true);
    expect(checkSurveyStatePatch(6, { centralProblem: { ...central, type: "정답" } }).ok).toBe(false);
    expect(splitStatePatch({ centralProblem: central }, 1).allowed).toEqual({ centralProblem: central });
  });
});

describe("배치 충돌 검사", () => {
  const land = findCell("gimpo", (k, x, y) => k === "P" && !getResidents("gimpo").some((r) => r.home.x === x && r.home.y === y));
  const water = findCell("gimpo", (k) => k === "W");

  it("바뀐 지도로 검사한다: 고른 땅에는 놓을 수 있고, 물 칸 기록은 물을 풀지 못한다", () => {
    const forest = findCell("gimpo", (k, x, y) => k === "F" && !getResidents("gimpo").some((r) => r.home.x === x && r.home.y === y));
    const edits = { [`${forest.x},${forest.y}`]: { from: "F" as const, reason: "길" }, [`${water.x},${water.y}`]: { from: "F" as const, reason: "x" } };
    expect(checkPlacement("gimpo", [], { id: "a", type: "house", ...forest }, false, edits).ok).toBe(true);
    expect(checkPlacement("gimpo", [], { id: "a", type: "house", ...water }, false, edits)).toMatchObject({ reason: "water" });
  });

  it("빈 땅에는 놓을 수 있다", () => {
    expect(checkPlacement("gimpo", [], { id: "a", type: "house", ...land }, false).ok).toBe(true);
  });

  it("같은 칸에 두 번째 시설은 거부한다", () => {
    const existing = [{ id: "a", type: "house" as const, ...land }];
    const r = checkPlacement("gimpo", existing, { id: "b", type: "school", ...land }, false);
    expect(r).toMatchObject({ ok: false, reason: "occupied" });
  });

  it("자기 자신이 있던 칸으로는 옮길 수 있고, 없는 시설은 옮길 수 없다", () => {
    const existing = [{ id: "a", type: "house" as const, ...land }];
    expect(checkPlacement("gimpo", existing, { id: "a", type: "house", ...land }, true).ok).toBe(true);
    expect(checkPlacement("gimpo", existing, { id: "zz", type: "house", ...land }, true).ok).toBe(false);
  });

  it("물 위와 잘못된 입력은 거부한다", () => {
    expect(checkPlacement("gimpo", [], { id: "a", type: "house", ...water }, false)).toMatchObject({ reason: "water" });
    expect(checkPlacement("gimpo", [], { id: "a", type: "nope", ...land }, false)).toMatchObject({ reason: "bad_input" });
    expect(checkPlacement("gimpo", [], { id: "a", type: "house", x: -1, y: 0 }, false).ok).toBe(false);
  });
});

describe("로그인 쿠키 서명", () => {
  const secret = "test-secret";
  const session = { role: "teacher" as const, exp: 2_000_000_000 };

  it("서명이 맞으면 읽힌다", () => {
    expect(verifySession(signSession(session, secret), secret, 1000)).toEqual(session);
  });

  it("고치거나 다른 비밀값이면 거부한다", () => {
    const token = signSession(session, secret);
    expect(verifySession(token, "other", 1000)).toBeNull();
    expect(verifySession(`x${token}`, secret, 1000)).toBeNull();
  });

  it("기한이 지나면 거부한다", () => {
    expect(verifySession(signSession(session, secret), secret, 3_000_000_000_000)).toBeNull();
  });
});

describe("checkStatePatchValues(terrainEdits 서버 검사)", () => {
  const forest = findCell("gimpo", (k) => k === "F");
  const plain = findCell("gimpo", (k) => k === "P");
  const key = (c: { x: number; y: number }) => `${c.x},${c.y}`;

  it("terrainEdits가 없는 patch는 통과", () => {
    expect(checkStatePatchValues("gimpo", { reflection: "x" })).toEqual({ ok: true });
  });

  it("숲 칸을 이유와 함께 바꾸는 것은 통과, 평지나 8칸 초과는 거부", () => {
    expect(checkStatePatchValues("gimpo", { terrainEdits: { [key(forest)]: { from: "F", reason: "길" } } })).toEqual({ ok: true });
    expect(checkStatePatchValues("gimpo", { terrainEdits: { [key(plain)]: { from: "F", reason: "길" } } }).ok).toBe(false);
    const nine = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`${i},0`, { from: "F", reason: "x" }]));
    expect(checkStatePatchValues("gimpo", { terrainEdits: nine }).ok).toBe(false);
  });
});
