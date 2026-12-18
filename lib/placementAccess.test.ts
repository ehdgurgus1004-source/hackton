import { describe, expect, it } from "vitest";
import { canWritePlacement } from "@/lib/placementAccess";

describe("canWritePlacement", () => {
  it("3단계에서는 모두 받는다", () => {
    expect(canWritePlacement(3, "add", "hospital")).toBe(true);
    expect(canWritePlacement(3, "move", "hospital")).toBe(true);
    expect(canWritePlacement(3, "remove", "hospital")).toBe(true);
  });

  it("2단계에서는 가정 단계 시설만 더할 수 있다", () => {
    expect(canWritePlacement(2, "add", "house")).toBe(true);
    expect(canWritePlacement(2, "add", "shared_garden")).toBe(true);
    expect(canWritePlacement(2, "add", "hospital")).toBe(false);
    expect(canWritePlacement(2, "add", undefined)).toBe(false);
  });

  it("2단계에서도 옮기기와 지우기는 받는다", () => {
    expect(canWritePlacement(2, "move", "hospital")).toBe(true);
    expect(canWritePlacement(2, "remove")).toBe(true);
  });

  it("0, 1단계는 받지 않는다", () => {
    for (const stage of [0, 1]) {
      expect(canWritePlacement(stage, "add", "house")).toBe(false);
      expect(canWritePlacement(stage, "remove", "house")).toBe(false);
    }
  });
});
