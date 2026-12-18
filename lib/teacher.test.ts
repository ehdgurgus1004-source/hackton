import { describe, expect, it } from "vitest";
import { mapSize } from "@/lib/map";
import { getResidents } from "@/data/residents";
import { achievementSection, conversationRows, groupAlerts, groupStats, parseComment, reopenRecorder, surveyBoard, surveyTalkRows } from "@/lib/teacher";

const turn = (question: string, askedAt: string) => ({ question, fallback: true, answer: "답", decision: "keep", askedAt });

describe("parseComment", () => {
  it("칸 코멘트와 모둠 전체 코멘트를 받는다", () => {
    expect(parseComment({ text: " 여기 ", x: 3, y: 4 })).toEqual({ text: "여기", x: 3, y: 4 });
    expect(parseComment({ text: "전체" })).toEqual({ text: "전체", x: null, y: null });
  });
  it("빈 글, 지도 밖 칸, 한쪽만 있는 좌표는 막는다", () => {
    expect(parseComment({ text: "  " })).toBeNull();
    expect(parseComment({ text: "a", x: 16, y: 0 }, mapSize("gimpo"))).toBeNull();
    expect(parseComment({ text: "a", x: 1 })).toBeNull();
    expect(parseComment({ text: "a".repeat(201) })).toBeNull();
  });
});

describe("groupAlerts", () => {
  it("3번 걸린 규칙과 신고한 답만 알린다", () => {
    const alerts = groupAlerts(
      {
        requests: [],
        hitCounts: { T1: 3, T3: 2 },
        interview: [{ residentId: "park-sunja", role: "resident", text: "x", reported: true }, { residentId: "lee-junho", role: "resident", text: "y" }],
      },
      "gimpo",
    );
    expect(alerts.map((a) => a.kind)).toEqual(["hits", "report"]);
    expect(alerts[0].text).toContain("T1");
    expect(alerts[1].text).toContain("박순자");
  });
});

describe("groupStats", () => {
  it("수첩 줄 수와 지켜진 줄, 단계별 제출을 센다", () => {
    const residents = getResidents("gimpo");
    const stats = groupStats(
      {
        requests: [{ id: "r1", residentId: "park-sunja", facilityId: "bus_stop", relation: "within", distance: 2, reason: "" }],
        socialSubmittedAt: "2026-01-01",
      },
      "gimpo",
      residents,
      [{ id: "f1", type: "bus_stop", x: 3, y: 7 }],
    );
    expect(stats).toEqual({ requestCount: 1, metCount: 1, submitted: { 1: true, 2: false, 3: false } });
  });
});

describe("conversationRows", () => {
  it("기록원, 인터뷰, 보여 주기를 시간순으로 모은다", () => {
    const rows = conversationRows({
      recorder: { map: turn("지도 질문?", "2026-01-01T00:02") },
      recorderHistory: [{ step: "evidence", turn: turn("문제 질문?", "2026-01-01T00:01") }],
      interview: [{ residentId: "park-sunja", role: "resident", text: "답", fallback: true, reported: true, createdAt: "2026-01-01T00:03" }],
      residentShows: { log: [{ at: "2026-01-01T00:04", residentId: "lee-junho", text: "보여", fallback: false }] },
    });
    expect(rows.map((r) => r.stage)).toEqual([1, 1, 1, 1, 2, 3]);
    expect(rows[4]).toMatchObject({ reported: true, fallback: true });
  });
});

describe("surveyTalkRows", () => {
  it("직접 묻기 기록을 주민 이름과 함께 학생 글/주민 글로 바꾼다", () => {
    const rows = surveyTalkRows({ surveyTalks: { "park-sunja": [{ role: "student", text: "요즘 어떠세요?" }, { role: "resident", text: "다리가 아파요." }] } }, "gimpo");
    expect(rows.map((r) => [r.who, r.role, r.stage])).toEqual([["모둠 → 박순자", "student", 1], ["박순자", "resident", 1]]);
    expect(surveyTalkRows({ surveyTalks: "엉터리" }, "gimpo")).toEqual([]);
  });
});

describe("reopenRecorder", () => {
  it("지난 질문을 기록으로 옮기고 그 단계만 비운다", () => {
    const t = turn("q?", "a");
    const out = reopenRecorder({ recorder: { evidence: t, map: t } }, "evidence");
    expect(out).toEqual({ recorder: { map: t }, recorderHistory: [{ step: "evidence", turn: t }] });
    expect(reopenRecorder({ recorder: {} }, "map")).toBeNull();
  });
});

describe("surveyBoard", () => {
  it("주민별 점 수와 지금 주민 이름을 모은다", () => {
    const board = surveyBoard(2, "gimpo", [{ residentNo: 1 }, { residentNo: 2 }, { residentNo: 2 }]);
    expect(board).toMatchObject({ step: 2, counts: [1, 2, 0, 0], total: 3, currentName: "이준호" });
  });
  it("조사 중이 아니면 지금 주민이 없다", () => {
    expect(surveyBoard(0, "gimpo", []).currentName).toBeNull();
    expect(surveyBoard(5, "gimpo", []).currentName).toBeNull();
  });
});

describe("achievementSection", () => {
  it("## 성취수준 부분만 꺼낸다", () => {
    expect(achievementSection("# 제목\n## 성취수준\nA 잘함\nE 못함\n## 다른\n끝")).toBe("A 잘함\nE 못함");
  });
});
