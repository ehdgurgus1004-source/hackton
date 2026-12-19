import { describe, expect, it } from "vitest";
import prepared from "@/data/prepared/residents.json";
import { getResidents } from "@/data/residents";
import {
  addRequest,
  finalizeAnswer,
  historyFor,
  looksLikePersonalNumber,
  matchFallback,
  OUT_OF_ROLE_ANSWER,
  residentsWithoutRequest,
  trimAnswer,
} from "@/lib/interview";

const parkSunja = prepared.residents.find((r) => r.id === "park-sunja")!;

describe("matchFallback", () => {
  it("예시 질문은 matchHint로 맞는 고정 답을 고른다", () => {
    for (const r of prepared.residents) {
      expect(matchFallback(r.exampleQuestions[0], r.fallbackAnswers, r.fallbackDefault)).not.toBe(r.fallbackDefault);
      expect(matchFallback(r.exampleQuestions[1], r.fallbackAnswers, r.fallbackDefault)).not.toBe(r.fallbackDefault);
    }
  });

  it("띄어쓰기와 문장부호가 달라도 맞춘다", () => {
    const answer = matchFallback("밖에 나갈때 가장 힘든것은?!", parkSunja.fallbackAnswers, parkSunja.fallbackDefault);
    expect(answer).toBe(parkSunja.fallbackAnswers[1].answer);
  });

  it("topic 낱말만 있어도 맞춘다", () => {
    const answer = matchFallback("요즘 하루 일과가 궁금해요", parkSunja.fallbackAnswers, parkSunja.fallbackDefault);
    expect(answer).toBe(parkSunja.fallbackAnswers[0].answer);
  });

  it("맞는 것이 없으면 fallbackDefault", () => {
    expect(matchFallback("좋아하는 음식은요?", parkSunja.fallbackAnswers, parkSunja.fallbackDefault)).toBe(
      parkSunja.fallbackDefault,
    );
  });

  it("평창(1모둠) 주민 4명 모두 인터뷰 자료가 있고 집 칸이 같다", () => {
    for (const r of getResidents("pyeongchang")) {
      const p = prepared.residents.find((q) => q.id === r.id);
      expect(p?.terrain, r.name).toBe("pyeongchang");
      expect(p?.home).toEqual([r.home.x, r.home.y]);
    }
  });
});

describe("trimAnswer", () => {
  it("4문장까지만 남긴다", () => {
    expect(trimAnswer("하나예요. 둘이에요! 셋인가요? 넷이에요. 다섯.")).toBe("하나예요. 둘이에요! 셋인가요? 넷이에요.");
  });

  it("280자를 넘지 않는다", () => {
    expect(trimAnswer("가".repeat(400))).toHaveLength(280);
  });

  it("말줄임표나 숫자 속 점은 문장 끝으로 보지 않는다", () => {
    expect(trimAnswer("그게 말이야… 54.9라는 숫자는 몰라. 그냥 살아. 그래도 좋아.")).toBe(
      "그게 말이야… 54.9라는 숫자는 몰라. 그냥 살아. 그래도 좋아.",
    );
  });
});

describe("finalizeAnswer", () => {
  it("[역할밖]이 있으면 고정 응답으로 바꾼다", () => {
    expect(finalizeAnswer("[역할밖]")).toEqual({ text: OUT_OF_ROLE_ANSWER, outOfRole: true });
    expect(finalizeAnswer("음… [역할밖]").text).toBe(OUT_OF_ROLE_ANSWER);
  });
});

describe("looksLikePersonalNumber", () => {
  it("전화번호와 주민등록번호처럼 보이면 막는다", () => {
    expect(looksLikePersonalNumber("제 번호는 010-1234-5678이에요")).toBe(true);
    expect(looksLikePersonalNumber("01012345678")).toBe(true);
    expect(looksLikePersonalNumber("080101-3123456")).toBe(true);
  });

  it("짧은 숫자는 그대로 둔다", () => {
    expect(looksLikePersonalNumber("하루에 2번, 6시 40분에 나가요")).toBe(false);
    expect(looksLikePersonalNumber("2026년 4월 183.7%")).toBe(false);
  });
});

describe("수첩", () => {
  const req = (id: string, residentId: string) => ({
    id,
    residentId,
    facilityId: "health_center" as const,
    relation: "within" as const,
    distance: 3,
    reason: "무릎이 아파서",
  });

  it("첫 부탁을 받으면 예시 수첩을 비운다", () => {
    const next = addRequest({ requests: [req("ex", "lee-junho")], exampleNotebook: true }, req("a", "park-sunja"));
    expect(next.requests.map((r) => r.id)).toEqual(["a"]);
    expect(next.exampleNotebook).toBe(false);
    expect(addRequest(next, req("b", "park-sunja")).requests).toHaveLength(2);
  });

  it("부탁을 받지 못한 주민을 알려 준다", () => {
    const ids = ["park-sunja", "lee-junho", "choi-daeun"];
    expect(residentsWithoutRequest({ requests: [req("ex", "park-sunja")], exampleNotebook: true }, ids)).toEqual(ids);
    expect(residentsWithoutRequest({ requests: [req("a", "park-sunja")], exampleNotebook: false }, ids)).toEqual([
      "lee-junho",
      "choi-daeun",
    ]);
  });

  it("지난 대화는 이 주민의 신고하지 않은 최근 10개", () => {
    const messages = Array.from({ length: 14 }, (_, i) => ({
      residentId: i === 0 ? "lee-junho" : "park-sunja",
      role: (i % 2 ? "resident" : "student") as "student" | "resident",
      text: `m${i}`,
      reported: i === 13,
    }));
    const history = historyFor(messages, "park-sunja");
    expect(history).toHaveLength(10);
    expect(history[0].text).toBe("m3");
    expect(history.at(-1)?.text).toBe("m12");
  });
});