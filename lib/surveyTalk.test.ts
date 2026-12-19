import { describe, expect, it } from "vitest";
import { getSurveyResidents } from "@/data/survey";
import { checkResidentAnswer, hasForbiddenAnswer, OUT_OF_ROLE_ANSWER } from "@/lib/interview";
import {
  allChoices,
  checkAskLimit,
  closestAnswer,
  getSurveyDialogue,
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

  it("AI의 답 검사: 생활 이야기는 통과, 칸·좌표·직접 해결책 지시는 다시 묻기, 역할 밖은 고정 응답", () => {
    const ok = "눈 오는 날엔 버스가 늦어서 마음이 급해요.";
    expect(checkResidentAnswer(ok)).toEqual({ text: ok, fallback: false });
    expect(checkResidentAnswer("[역할밖]")).toEqual({ text: OUT_OF_ROLE_ANSWER, fallback: true });
    expect(checkResidentAnswer("")).toBeNull();
    expect(checkResidentAnswer("정류장 옆에 쉼터를 지어 주세요.")).toEqual({ retry: true });
    expect(checkResidentAnswer("그 문제는 3칸 옆이면 돼요.")).toEqual({ retry: true });
  });

  it("'해결', '설치' 같은 낱말이 든 평범한 생활 이야기는 막지 않는다", () => {
    const lives = [
      "그 일은 아직 해결이 안 돼서 속상해요.",
      "작년에 집에 보일러를 설치했더니 겨울이 좀 나아졌어요.",
      "아파트 건설 소리 때문에 아침마다 잠을 깨요.",
      "병원이 가까이 있으면 좋겠어요. 학생들은 아플 때 어디로 가요?",
      "엄마가 저를 차로 데려다줘요.",
    ];
    for (const t of lives) expect(hasForbiddenAnswer(t), t).toBe(false);
  });

  it("좌표, N칸, '~를 ~에 지어/세워/옮겨 주세요' 같은 직접 지시는 막는다", () => {
    const orders = [
      "(3, 4)에 병원이 있으면 좋겠어요.",
      "집에서 2칸 안에 정류장이 있어야 해요.",
      "학교 옆에 공원을 세워 주세요.",
      "쓰레기장은 강 건너로 옮겨 주면 돼요.",
      "병원을 마을 입구에 지으면 돼요.",
      "다리 앞에 쉼터를 만들어 주세요.",
    ];
    for (const t of orders) expect(hasForbiddenAnswer(t), t).toBe(true);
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
