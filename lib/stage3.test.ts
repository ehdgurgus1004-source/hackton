import { describe, expect, it } from "vitest";
import { exampleRuleInput } from "@/lib/examples";
import type { PlacedFacility } from "@/lib/rules";
import { afterChange, HAND_RAISE_COUNT } from "@/lib/stage3";

const base = { ...exampleRuleInput("gimpo"), facilities: [] as PlacedFacility[] };
const withFacilities = (facilities: PlacedFacility[]) => ({ ...base, facilities });

describe("3단계 흐름", () => {
  it("하천 옆에 집을 놓으면 집이 가장 가까운 주민이 T1 고정 질문을 한다", () => {
    const house: PlacedFacility = { id: "h", type: "house", x: 9, y: 5 };
    const { question, hitCounts } = afterChange(base, withFacilities([house]), {});
    expect(question).toMatchObject({ ruleId: "T1", residentId: "choi-daeun", x: 9, y: 5 });
    expect(question?.text).toBe("큰비가 오면 여기까지 물이 차오를 텐데, 그때 이곳 사람들은 어떻게 될까요?");
    // T5도 새로 걸렸으므로 횟수는 함께 센다
    expect(hitCounts).toEqual({ T1: 1, T5: 1 });
  });

  it("새로 걸린 것이 없으면 아무 말도 하지 않는다", () => {
    const park: PlacedFacility = { id: "p", type: "park", x: 5, y: 5 };
    expect(afterChange(base, withFacilities([park]), {}).question).toBeNull();
  });

  it("부탁 어긋남을 먼저 묻는다", () => {
    // 최다은(6,4)은 공장이 4칸 밖에 있기를 바란다.
    const factory: PlacedFacility = { id: "f", type: "factory", x: 6, y: 6 };
    const { question } = afterChange(base, withFacilities([factory]), {});
    expect(question).toMatchObject({ group: "request", residentId: "choi-daeun", x: 6, y: 6 });
    expect(question?.text).toBe("제가 전에 부탁드린 것, 기억하세요?");
  });

  it(`같은 규칙에 ${HAND_RAISE_COUNT}번 걸리면 손 들기 안내를 붙인다`, () => {
    const house: PlacedFacility = { id: "h", type: "house", x: 9, y: 5 };
    expect(afterChange(base, withFacilities([house]), { T1: 1 }).question?.handRaise).toBe(false);
    expect(afterChange(base, withFacilities([house]), { T1: 2 }).question?.handRaise).toBe(true);
  });
});
