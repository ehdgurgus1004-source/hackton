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
  it("1모둠의 활동 전후에 맞춰 단계를 고른다", () => {
    expect(mirrorLevel(row({ open_stage: 3 }), 0)).toBe("home");
    expect(mirrorLevel(row({ open_stage: 3 }), 5)).toBe("tech");
    expect(mirrorLevel(row({ open_stage: 2, state: { requests: [{}] } }), 0)).toBe("home");
    expect(mirrorLevel(row({ open_stage: 2 }), 0)).toBe("social");
    expect(mirrorLevel(row({ open_stage: 0 }), 0)).toBe("empty");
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
    const m = mirrorGroup(own, row({ open_stage: 3 }), 5);
    expect(m.row.open_stage).toBe(3);
    expect(m.row.terrain_id).toBe("gimpo");
    expect(m.placements.length).toBeGreaterThan(0);
    expect(m.placements.every((p) => p.id.startsWith("ex-gimpo-"))).toBe(true);
    expect(own.open_stage).toBe(0);
  });
});
