import { describe, expect, it } from "vitest";
import { canMirror, mirrorGroup, mirrorLevel, type MirrorGroupRow } from "@/lib/teacherMirror";

const row = (over: Partial<MirrorGroupRow>): MirrorGroupRow => ({
  id: "g",
  number: 1,
  terrain_id: "pyeongchang",
  open_stage: 3,
  survey_step: 0,
  read_only: false,
  state: {},
  updated_at: "2026-06-01T00:00:00.000Z",
  ...over,
});

describe("교사 화면 시연용 따라 그리기", () => {
  it("1모둠의 교과에 맞는 수준을 고른다", () => {
    expect(mirrorLevel(row({ open_stage: 3 }))).toBe("home");
    expect(mirrorLevel(row({ open_stage: 2 }))).toBe("social");
    expect(mirrorLevel(row({ open_stage: 0 }))).toBe("empty");
  });

  it("가정·기술은 1모둠의 장면 번호를 따라간다", () => {
    const own = row({ id: "g2", number: 2, terrain_id: "gimpo", open_stage: 0, state: {} });
    const requestsOf = (m: ReturnType<typeof mirrorGroup>) => (m.row.state?.requests as unknown[]).length;
    const home1 = mirrorGroup(own, row({ open_stage: 2, state: { demoScene: 1 } }));
    const home2 = mirrorGroup(own, row({ open_stage: 2, state: { demoScene: 2 } }));
    const home3 = mirrorGroup(own, row({ open_stage: 2, state: { demoScene: 3 } }));
    expect([requestsOf(home1) > 0, requestsOf(home2) > 0]).toEqual([false, true]);
    expect([home2.placements.length, home3.placements.length > 0]).toEqual([0, true]);
    const tech4 = mirrorGroup(own, row({ open_stage: 3, state: { demoScene: 4 } }));
    expect(tech4.row.state?.evaluation).toBeDefined();
  });
  it("2~4모둠만, 읽기 전용이 아닐 때만 따라 그린다", () => {
    const lead = row({});
    expect(canMirror(row({ number: 2 }), lead)).toBe(true);
    expect(canMirror(row({ number: 2, read_only: true }), lead)).toBe(false);
    expect(canMirror(lead, lead)).toBe(false);
    expect(canMirror(row({ number: 2 }), undefined)).toBe(false);
  });

  it("각자 땅의 예시 시설로 채우고 원래 행은 바꾸지 않는다", () => {
    const own = row({ id: "g2", number: 2, terrain_id: "gimpo", open_stage: 0, state: {} });
    const m = mirrorGroup(own, row({ open_stage: 3, state: { demoScene: 3 } }));
    expect(m.row.open_stage).toBe(3);
    expect(m.row.terrain_id).toBe("gimpo");
    expect(m.placements.length).toBeGreaterThan(0);
    expect(m.placements.every((p) => p.id.startsWith("ex-gimpo-"))).toBe(true);
    expect(own.open_stage).toBe(0);
  });
});
