import { describe, expect, it } from "vitest";
import { getSurveyResidents } from "@/data/survey";
import { OUT_OF_ROLE_ANSWER } from "@/lib/interview";
import { checkSurveyAnswer } from "@/lib/surveyTalk";
import {
  allChoices,
  checkAskLimit,
  closestAnswer,
  getSurveyDialogue,
  hasForbiddenAnswer,
  mergeTalks,
  parseSurveyTalks,
  SURVEY_ASK_GAP_MS,
  SURVEY_ASK_LIMIT,
  type DialogueChoice,
} from "@/lib/surveyTalk";

const RESIDENTS = getSurveyResidents("pyeongchang");

function depth(choices: DialogueChoice[]): number {
  return choices.length === 0 ? 0 : 1 + Math.max(...choices.map((c) => depth(c.next ?? [])));
}

describe("평창 주민 선택지 대화 자료", () => {
  it("조사 주민 4명 모두에게 대화가 있다", () => {
    expect(RESIDENTS).toHaveLength(4);
    for (const r of RESIDENTS) expect(getSurveyDialogue("pyeongchang", r.residentId), r.name).toBeDefined();
  });

  it("다른 땅 주민은 대화 자료가 없다", () => {
    expect(getSurveyDialogue("gimpo", "park-sunja")).toBeUndefined();
  });

  it("처음 선택지는 2~3개, 깊이는 2~3단계이고 모든 선택지가 답으로 이어진다", () => {
    for (const r of RESIDENTS) {
      const d = getSurveyDialogue("pyeongchang", r.residentId)!;
      expect(d.choices.length, r.name).toBeGreaterThanOrEqual(2);
      expect(d.choices.length, r.name).toBeLessThanOrEqual(3);
      expect(depth(d.choices), r.name).toBeGreaterThanOrEqual(2);
      expect(depth(d.choices), r.name).toBeLessThanOrEqual(3);
      for (const c of allChoices(d.choices)) {
        expect(c.ask.trim().endsWith("?"), c.ask).toBe(true);
        expect(c.answer.trim().length, c.ask).toBeGreaterThan(0);
        expect(c.keywords.length, c.ask).toBeGreaterThan(0);
        expect((c.next ?? []).length, c.ask).toBeLessThanOrEqual(3);
      }
    }
  });

  it("주민의 답에 해결책, 시설 위치, 정답을 말하는 낱말이 없다", () => {
    for (const r of RESIDENTS) {
      const d = getSurveyDialogue("pyeongchang", r.residentId)!;
      const texts = [d.fallback.text, ...allChoices(d.choices).map((c) => c.answer)];
      for (const t of texts) expect(hasForbiddenAnswer(t), t).toBe(false);
    }
  });
});

describe("고정 답 경로", () => {
  const d = getSurveyDialogue("pyeongchang", "han-jiwoo")!;

  it("직접 쓴 질문과 가장 비슷한 선택지의 답을 고른다", () => {
    expect(closestAnswer("버스 정류장이 어때요?", d).text).toContain("정류장");
    expect(closestAnswer("지각한 적 있어요?", d).text).toContain("지각");
  });

  it("비슷한 것이 없으면 기본 답을 준다", () => {
    expect(closestAnswer("ㅋㅋㅋ", d)).toEqual(d.fallback);
  });

  it("AI의 답은 역할 밖, 해결책, 시설 위치를 걸러 낸다", () => {
    expect(checkSurveyAnswer("눈 오는 날엔 버스가 늦어서 마음이 급해요.")).toBe("눈 오는 날엔 버스가 늦어서 마음이 급해요.");
    expect(checkSurveyAnswer("[역할밖]")).toBeNull();
    expect(checkSurveyAnswer("정류장에 쉼터를 지어 주세요.")).toBeNull();
    expect(checkSurveyAnswer("그 문제는 3칸 옆에 해결하면 돼요.")).toBeNull();
    expect(OUT_OF_ROLE_ANSWER).toBeTruthy();
  });
});

describe("직접 묻기 한도", () => {
  const now = Date.parse("2026-12-19T00:00:00Z");

  it("모둠마다 정해진 횟수까지만 받는다", () => {
    expect(checkAskLimit({ count: SURVEY_ASK_LIMIT - 1, lastAt: null }, now).ok).toBe(true);
    expect(checkAskLimit({ count: SURVEY_ASK_LIMIT, lastAt: null }, now).ok).toBe(false);
  });

  it("바로 이어서 보내면 기다리게 한다", () => {
    const last = new Date(now - SURVEY_ASK_GAP_MS + 500).toISOString();
    expect(checkAskLimit({ count: 1, lastAt: last }, now).ok).toBe(false);
    expect(checkAskLimit({ count: 1, lastAt: new Date(now - SURVEY_ASK_GAP_MS - 1).toISOString() }, now).ok).toBe(true);
  });
});

describe("대화 기록", () => {
  it("올바른 모양만 받는다", () => {
    expect(parseSurveyTalks({ "han-jiwoo": [{ role: "student", text: "안녕하세요?" }] })).not.toBeNull();
    expect(parseSurveyTalks({ "han-jiwoo": [{ role: "teacher", text: "x" }] })).toBeNull();
    expect(parseSurveyTalks({ "han-jiwoo": "x" })).toBeNull();
    expect(parseSurveyTalks([])).toBeNull();
  });

  it("화면 기록과 서버 기록 가운데 더 긴 쪽을 쓴다", () => {
    const a = [{ role: "student" as const, text: "q" }];
    const b = [...a, { role: "resident" as const, text: "a" }];
    expect(mergeTalks({ x: a }, { x: b }).x).toEqual(b);
    expect(mergeTalks({ x: b }, { x: a }).x).toEqual(b);
  });
});
