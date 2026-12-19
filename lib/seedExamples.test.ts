import { describe, expect, it } from "vitest";
import seedsJson from "@/data/prepared/seeds.json";
import preparedResidents from "@/data/prepared/residents.json";
import { finalCheckItems } from "@/lib/finalCheck";
import { RESIDENTIAL } from "@/data/facilities";
import { getResidents } from "@/data/residents";
import { getTerrainGrid, mapSize } from "@/lib/map";
import { stripInterviewText, verdictSummary } from "@/lib/portfolio";
import { fillDemoPortfolio } from "@/lib/portfolioDemo";
import { canPlace, checkAll, requestStatus, type Landuse, type NotebookRequest } from "@/lib/rules";
import { DEMO_GROUP_NUMBER } from "@/lib/survey";
import { walkerCountFor } from "@/lib/walkers";
import { isEvaluationComplete } from "@/lib/evaluation";
import { applyDemoStageScene, applyDemoSurveyScene, applyGroupSeed } from "@/lib/seedDb";
import { LEVEL_OPEN_STAGE, seedFacilities, seedGroup, seedScenes, seedStageScene, seedSurveyMarks, seedSurveyScene } from "@/lib/seedState";
import type { InterviewMessage } from "@/lib/store";
import type { SupabaseClient } from "@supabase/supabase-js";

const TERRAINS = ["gimpo", "pyeongchang", "sinan", "gangneung"] as const;

describe("예시 자료 장면", () => {
  it("시설 좌표는 seeds.json 그대로다", () => {
    for (const t of TERRAINS) {
      const expected = seedsJson.seeds[t].facilities.flatMap((f) => f.cells.map(([x, y]) => `${f.facility}:${x},${y}`)).sort();
      const actual = seedFacilities(t).map((f) => `${f.type}:${f.x},${f.y}`).sort();
      expect(actual).toEqual(expected);
    }
  });

  it("평창은 32열 24행이고 왼쪽 위 16x12가 원래 좌표대로 있어 기존 시설 좌표가 놓일 수 있다", () => {
    const grid = getTerrainGrid("pyeongchang");
    expect(grid).toHaveLength(24);
    expect(grid.every((row) => row.length === 32)).toBe(true);
    expect(mapSize("pyeongchang")).toEqual({ width: 32, height: 24 });
    for (const t of TERRAINS.filter((t) => t !== "pyeongchang")) expect(mapSize(t)).toEqual({ width: 16, height: 12 });
    const residents = getResidents("pyeongchang");
    const input = { grid, facilities: [], residents };
    for (const f of seedFacilities("pyeongchang")) {
      expect(canPlace(input, f.type, f.x, f.y).ok, `${f.type} (${f.x},${f.y})`).toBe(true);
    }
    for (const [x, y] of seedsJson.seeds.pyeongchang.problems.map((p) => [p.x, p.y])) expect(grid[y][x]).not.toBe("W");
  });

  it("시설 id는 모둠마다 겹치지 않고 64자 안이다", () => {
    const ids = TERRAINS.flatMap((t) => seedFacilities(t).map((f) => f.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.length <= 64 && /^[A-Za-z0-9_-]+$/.test(id))).toBe(true);
  });

  it("장면 1은 문제+토지이용, 장면 2는 +부탁, 장면 3은 +시설이다", () => {
    const s = seedScenes("gimpo");
    expect(s[1].problems).toHaveLength(3);
    expect(Object.keys(s[1].landuse ?? {}).length).toBeGreaterThan(0);
    expect(s[1].requests).toBeUndefined();
    expect(s[1].facilities).toEqual([]);
    expect(s[2].requests).toHaveLength(5);
    expect(s[2].facilities).toEqual([]);
    expect(s[3].facilities.length).toBe(seedFacilities("gimpo").length);
  });

  it("장면 3에서 부탁은 모두 지켜지고 규칙에 걸리지 않는다", () => {
    for (const t of TERRAINS) {
      const s = seedScenes(t)[3];
      const residents = getResidents(t);
      for (const r of s.requests ?? []) expect(requestStatus(r, residents, s.facilities)).toBe("met");
      const issues = checkAll({ grid: getTerrainGrid(t), landuse: s.landuse ?? {}, facilities: s.facilities, requests: s.requests ?? [], residents });
      expect(issues).toEqual([]);
      expect(Object.keys(s.selfCheck ?? {})).toHaveLength(s.requests?.length ?? 0);
    }
  });

  it("평창 완성된 도시(기술 3·4장면)는 집이 빽빽하고, 모든 시설이 놓일 수 있고 규칙에 걸리지 않는다", () => {
    const grid = getTerrainGrid("pyeongchang");
    const residents = getResidents("pyeongchang");
    for (const scene of [3, 4]) {
      const { state, facilities } = seedStageScene("pyeongchang", 3, scene);
      expect(facilities.filter((f) => RESIDENTIAL.includes(f.type)).length).toBeGreaterThanOrEqual(100);
      const placed: typeof facilities = [];
      for (const f of facilities) {
        expect(canPlace({ grid, facilities: placed, residents }, f.type, f.x, f.y).ok, `${f.type} (${f.x},${f.y})`).toBe(true);
        placed.push(f);
      }
      const requests = (state.requests ?? []) as NotebookRequest[];
      const issues = checkAll({ grid, landuse: (state.landuse ?? {}) as Landuse, facilities, requests, residents });
      expect(issues).toEqual([]);
      for (const kind of ["school", "bus_stop", "market", "shop", "factory", "park", "playground"] as const) {
        expect(facilities.some((f) => f.type === kind), kind).toBe(true);
      }
      expect(walkerCountFor(facilities.length, Object.keys(state.landuse ?? {}).length)).toBeGreaterThanOrEqual(30);
    }
    const portfolio = fillDemoPortfolio({ groupNumber: DEMO_GROUP_NUMBER, terrainId: "pyeongchang", scenes: {}, surveyMarks: null, centralProblem: null });
    expect(portfolio.scenes[3]?.facilities).toEqual(seedStageScene("pyeongchang", 3, 4).facilities);
  });

  it("되돌리기 단계마다 열린 단계, 장면, 시설이 맞다", () => {
    expect(LEVEL_OPEN_STAGE).toEqual({ empty: 0, social: 1, home: 2, tech: 3 });
    expect(seedGroup("gimpo", "empty")).toMatchObject({ openStage: 0, state: {}, facilities: [], snapshots: [] });
    expect(seedGroup("gimpo", "social").snapshots.map((s) => s.stage)).toEqual([1]);
    const home = seedGroup("gimpo", "home");
    expect(home.snapshots.map((s) => s.stage)).toEqual([1, 2]);
    expect(home.facilities).toEqual([]);
    expect(home.state).toHaveProperty("requests");
    expect(home.state).not.toHaveProperty("facilities");
    const tech = seedGroup("gimpo", "tech");
    expect(tech.snapshots.map((s) => s.stage)).toEqual([1, 2, 3]);
    expect(tech.facilities).toHaveLength(seedFacilities("gimpo").length);
  });
});

type Call = { table: string; op: string; arg?: unknown };

function fakeClient(calls: Call[]): SupabaseClient {
  const from = (table: string) => ({
    delete: () => ({ eq: async () => (calls.push({ table, op: "delete" }), { error: null }) }),
    insert: async (rows: unknown) => (calls.push({ table, op: "insert", arg: rows }), { error: null }),
    update: (values: unknown) => ({ eq: async () => (calls.push({ table, op: "update", arg: values }), { error: null }) }),
  });
  return { from } as unknown as SupabaseClient;
}

describe("시연 되돌리기", () => {
  it("가정 끝이면 장면 1·2만 넣고 시설은 지운 채 둔다", async () => {
    const calls: Call[] = [];
    await applyGroupSeed(fakeClient(calls), "g1", "gimpo", "home", false);
    expect(calls.filter((c) => c.op === "delete").map((c) => c.table)).toContain("placements");
    const snaps = calls.find((c) => c.table === "snapshots" && c.op === "insert")?.arg as { stage: number }[];
    expect(snaps.map((s) => s.stage)).toEqual([1, 2]);
    expect(calls.some((c) => c.table === "placements" && c.op === "insert")).toBe(false);
    const group = calls.find((c) => c.table === "groups")?.arg as { open_stage: number; read_only: boolean };
    expect(group).toMatchObject({ open_stage: 2, read_only: false });
  });

  it("시연 단추: 교과를 그대로 두고 평창 장면만 바꾼다", async () => {
    const calls: Call[] = [];
    await applyGroupSeed(fakeClient(calls), "g1", "pyeongchang", "social", false, true);
    const group = calls.find((c) => c.table === "groups")?.arg as Record<string, unknown>;
    expect(group).not.toHaveProperty("open_stage");
    expect(group.state).not.toHaveProperty("requests");
    const snaps = calls.find((c) => c.table === "snapshots" && c.op === "insert")?.arg as { stage: number }[];
    expect(snaps.map((s) => s.stage)).toEqual([1]);

    const techCalls: Call[] = [];
    await applyGroupSeed(fakeClient(techCalls), "g1", "pyeongchang", "tech", false, true);
    const rows = techCalls.find((c) => c.table === "placements" && c.op === "insert")?.arg as unknown[];
    expect(rows).toHaveLength(seedFacilities("pyeongchang").length);
    expect(techCalls.find((c) => c.table === "groups")?.arg).not.toHaveProperty("open_stage");
  });

  it("시연 사회 장면: 주민 조사 점은 16x12 안, 중심 문제와 구역 나누기는 예시 자료로 채운다", async () => {
    for (const t of TERRAINS) {
      const marks = seedSurveyMarks(t, "ex-g");
      expect(new Set(marks.map((m) => m.seat))).toEqual(new Set([1, 2, 3, 4]));
      expect(marks.every((m) => m.x < 16 && m.y < 12 && getTerrainGrid(t)[m.y][m.x] !== "W")).toBe(true);
      expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length);
    }
    expect(seedSurveyScene("pyeongchang", 1)).toEqual({ state: {}, marks: true });
    expect(seedSurveyScene("pyeongchang", 5).state).toHaveProperty("centralProblem");
    const zones = seedSurveyScene("pyeongchang", 6).state;
    expect(Object.keys(zones.landuse as object).length).toBeGreaterThan(0);
    expect(zones).toHaveProperty("centralProblem");
    expect(zones).not.toHaveProperty("socialSubmittedAt");
    expect(zones).not.toHaveProperty("facilities");
  });

  it("시연 사회 장면을 DB에 넣으면 점을 지우고 다시 넣은 뒤 단계를 바꾼다", async () => {
    const calls: Call[] = [];
    await applyDemoSurveyScene(fakeClient(calls), "g1", "pyeongchang", 6);
    expect(calls.map((c) => `${c.table}:${c.op}`)).toEqual(["survey_marks:delete", "survey_marks:insert", "groups:update"]);
    expect(calls[2].arg).toMatchObject({ survey_step: 6 });
  });

  it("평창 예시 구역 배정에는 문제 구역이 몇 칸 들어 있다", () => {
    const zones = seedScenes("pyeongchang")[1].landuse ?? {};
    expect(Object.values(zones).filter((k) => k === "prob").length).toBeGreaterThanOrEqual(3);
  });

  it("평창 예시 구역은 32x24 땅을 네 구석까지 고르게 쓴다", () => {
    const zones = Object.entries(seedScenes("pyeongchang")[1].landuse ?? {}).filter(([, k]) => k !== "cons");
    const quadrants = new Set(zones.map(([key]) => key.split(",").map(Number)).map(([x, y]) => `${x >= 16}${y >= 12}`));
    expect(quadrants.size).toBe(4);
    for (const kind of ["res", "com", "ind", "green", "prob"]) {
      expect(zones.some(([key, k]) => k === kind && Number(key.split(",")[1]) >= 12)).toBe(true);
      expect(zones.some(([key, k]) => k === kind && Number(key.split(",")[0]) >= 16)).toBe(true);
    }
  });

  it("시연 가정·기술 장면은 부탁·시설·수첩·평가가 차례로 채워진다", () => {
    const at = (stage: 2 | 3, n: number) => seedStageScene("pyeongchang", stage, n);
    const count = (s: ReturnType<typeof at>, key: string) => ((s.state[key] as unknown[] | undefined) ?? []).length;
    expect([1, 2, 3].map((n) => at(2, n).state.demoScene)).toEqual([1, 2, 3]);
    expect([count(at(2, 1), "requests"), count(at(2, 2), "requests") > 0]).toEqual([0, true]);
    // 부탁 수첩 장면에는 1모둠 주민 4명(윤보라 포함)의 부탁이 모두 있다.
    const askers = new Set((at(2, 2).state.requests as { residentId: string }[]).map((r) => r.residentId));
    expect(getResidents("pyeongchang").map((r) => askers.has(r.id))).toEqual([true, true, true, true]);
    expect([at(2, 2).facilities.length, at(2, 3).facilities.length > 0]).toEqual([0, true]);
    const home = at(2, 3).facilities.length;
    expect(at(3, 1).facilities).toHaveLength(home);
    expect(Object.keys(at(3, 2).state.selfCheck as object).length).toBeGreaterThan(0);
    expect(at(3, 3).facilities).toHaveLength(seedFacilities("pyeongchang").length);
    expect(at(3, 3).state.submittedAt).toBeNull();
    expect(isEvaluationComplete(at(3, 3).state.evaluation)).toBe(false);
    expect(isEvaluationComplete(at(3, 4).state.evaluation)).toBe(true);
  });

  it("시연 기술 장면 4에는 1모둠 주민 4명의 답이 부탁과 이어져 있어 '주민 말 점검'을 할 수 있다", () => {
    const { state } = seedStageScene("pyeongchang", 3, 4);
    const interview = state.interview as InterviewMessage[];
    const items = finalCheckItems(interview, state.requests as NotebookRequest[]);
    expect(items.every((item) => item.message !== null)).toBe(true);
    expect(new Set(items.map((item) => item.message!.residentId))).toEqual(new Set(getResidents("pyeongchang").map((r) => r.id)));
    // 답 글은 그 주민의 고정 답(residents.json) 그대로다.
    for (const m of interview.filter((m) => m.role === "resident")) {
      const profile = preparedResidents.residents.find((p) => p.id === m.residentId);
      expect(profile?.fallbackAnswers.map((a) => a.answer)).toContain(m.text);
    }
    // 판정은 일부만 채워 두고 나머지는 학생이 고른다.
    const verdicts = items.map((item) => item.message!.verdict);
    expect(verdicts.some((v) => v)).toBe(true);
    expect(verdicts.some((v) => !v)).toBe(true);
    // 장면 3까지는 인터뷰 기록이 비어 있다.
    expect(seedStageScene("pyeongchang", 3, 3).state.interview).toEqual([]);
  });

  it("시연 장면 넣기는 읽기 전용 값과 교과를 건드리지 않고 장면 번호를 state에 남긴다", async () => {
    const calls: Call[] = [];
    await applyDemoStageScene(fakeClient(calls), "g1", "pyeongchang", 3, 4);
    const group = calls.find((c) => c.table === "groups")?.arg as Record<string, unknown>;
    expect(group).not.toHaveProperty("read_only");
    expect(group).not.toHaveProperty("open_stage");
    expect(group.state).toMatchObject({ demoScene: 4 });
  });

  it("기술 끝이면 시설이 placements에 들어간다", async () => {
    const calls: Call[] = [];
    await applyGroupSeed(fakeClient(calls), "g1", "gimpo", "tech", false);
    const rows = calls.find((c) => c.table === "placements" && c.op === "insert")?.arg as unknown[];
    expect(rows).toHaveLength(seedFacilities("gimpo").length);
  });
});

describe("포트폴리오 자료", () => {
  it("인터뷰 대화 원문은 지우고 판정만 남긴다", () => {
    const interview = [
      { id: "1", residentId: "park-sunja", role: "student", text: "비밀 질문", fallback: false, createdAt: "" },
      { id: "2", residentId: "park-sunja", role: "resident", text: "원문 답", fallback: false, verdict: { kind: "correct", basis: "수치와 맞다" }, createdAt: "" },
    ] as InterviewMessage[];
    const out = stripInterviewText({ interview, reflection: "답" });
    expect(JSON.stringify(out)).not.toContain("원문 답");
    expect(JSON.stringify(out)).not.toContain("비밀 질문");
    expect(out.reflection).toBe("답");
    const summary = verdictSummary(out.interview as InterviewMessage[]);
    expect(summary.counts).toEqual({ correct: 1, wrong: 0, unsure: 0 });
    expect(summary.items[0].basis).toBe("수치와 맞다");
  });
});
