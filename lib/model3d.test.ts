import { describe, expect, it } from "vitest";
import { FACILITIES } from "@/data/facilities";
import extra from "@/data/prepared/facilities-extra.json";
import { CELL_KIND_ORDER } from "@/lib/map";
import { DEFAULT_BUILDING, facilityModel, terrainShape } from "@/lib/model3d";

describe("3D 모양 자료", () => {
  it("json의 시설은 모두 알아들을 수 있는 모양으로 바뀐다", () => {
    for (const f of extra.facilities) {
      const m = facilityModel(f.id);
      if ("flat3d" in f) expect(m.kind, f.id).toBe("flat");
      else expect(m, f.id).not.toBe(DEFAULT_BUILDING);
    }
  });

  it("차양과 띠 설명도 모두 알아듣는다", () => {
    for (const f of extra.facilities) {
      const m = facilityModel(f.id);
      if ("model3d" in f && f.model3d && "detail" in f.model3d) {
        expect(m.kind === "building" && m.detail, f.id).toBeTruthy();
      }
    }
  });

  it("시설 37개 가운데 shared_garden만 기본 모양을 쓴다", () => {
    expect(FACILITIES).toHaveLength(37);
    for (const f of FACILITIES) {
      if (f.id === "shared_garden") expect(facilityModel(f.id)).toBe(DEFAULT_BUILDING);
      else expect(facilityModel(f.id), f.id).not.toBe(DEFAULT_BUILDING);
    }
  });

  it("값이 없는 새 시설은 1층 회색 평지붕", () => {
    expect(facilityModel("student_idea")).toEqual({
      kind: "building",
      floors: 1,
      wall: "#cfc9b8",
      glass: false,
      roof: "flat",
      roofColor: "#d8d2c0",
      detail: null,
    });
  });

  it("지형 8종의 높이와 색이 있다", () => {
    for (const k of CELL_KIND_ORDER) {
      const t = terrainShape(k);
      expect(t.height, k).toBeGreaterThan(0);
      expect(t.color, k).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(terrainShape("M").height).toBe(1.6);
  });
});
