// 3단계(기술): 시설을 놓거나 옮기거나 지운 뒤의 흐름(DESIGN.md 7장 '걸렸을 때의 흐름').
// 여기서는 7장의 고정 질문을 만든다. 인물 자료가 있는 주민은 TechStage가 9장 kind 2로 말투를 바꿔 보고,
// 실패하면 이 고정 질문이 그대로 남는다.
import type { FacilityId } from "@/data/facilities";
import {
  FIXED_QUESTIONS,
  cellDistance,
  checkAll,
  findNewIssues,
  issueCountKey,
  pickQuestion,
  T8_QUESTIONS,
  type Issue,
  type RuleId,
  type RuleInput,
} from "@/lib/rules";
import type { ClearableKind } from "@/lib/terrainEdit";

export const HAND_RAISE_COUNT = 3;
export const HAND_RAISE_TEXT = "선생님께 손을 들어 보세요";

export type PendingQuestion = {
  key: string;
  group: RuleId | "request";
  ruleId: RuleId | null;
  requestId: string | null;
  residentId: string;
  text: string;
  // T8은 시설이 없어 자리 표시 값이다. 화면에는 terrainFrom(원래 땅)으로 '고른 땅'이라고 보인다.
  facilityId: FacilityId;
  terrainFrom?: ClearableKind;
  x: number;
  y: number;
  handRaise: boolean;
};

export type ChangeResult = {
  question: PendingQuestion | null;
  hitCounts: Record<string, number>;
};

function questionFrom(issue: Issue, after: RuleInput, handRaise: boolean): PendingQuestion | null {
  if (issue.kind === "rule") {
    if (!issue.residentId) return null;
    // T8은 시설이 아니라 고른 땅에 걸리므로 원래 땅(from)으로 문장을 고른다.
    const text = issue.ruleId === "T8" && issue.from ? T8_QUESTIONS[issue.from] : FIXED_QUESTIONS[issue.ruleId];
    return {
      key: issue.key,
      group: issue.ruleId,
      ruleId: issue.ruleId,
      requestId: null,
      residentId: issue.residentId,
      text,
      facilityId: issue.facility.type,
      terrainFrom: issue.ruleId === "T8" ? issue.from : undefined,
      x: issue.facility.x,
      y: issue.facility.y,
      handRaise,
    };
  }
  // 부탁 어긋남: 그 주민 집에서 가장 가까운 그 시설을 가리킨다.
  const home = after.residents.find((r) => r.id === issue.residentId)?.home;
  const offending = after.facilities
    .filter((f) => f.type === issue.request.facilityId)
    .sort((a, b) => (home ? cellDistance(a, home) - cellDistance(b, home) : 0))[0];
  return {
    key: issue.key,
    group: "request",
    ruleId: null,
    requestId: issue.request.id,
    residentId: issue.residentId,
    text: FIXED_QUESTIONS.request,
    facilityId: issue.request.facilityId,
    x: offending?.x ?? -1,
    y: offending?.y ?? -1,
    handRaise,
  };
}

// 바뀌기 전과 뒤를 비교한다. 새로 걸린 것은 모두 횟수를 세고, 질문은 순서대로 하나만 고른다.
export function afterChange(before: RuleInput, after: RuleInput, hitCounts: Record<string, number>): ChangeResult {
  const fresh = findNewIssues(checkAll(before), checkAll(after));
  if (fresh.length === 0) return { question: null, hitCounts };

  const counted = new Set(fresh.map(issueCountKey));
  const nextCounts = { ...hitCounts };
  for (const key of counted) nextCounts[key] = (nextCounts[key] ?? 0) + 1;

  // 3번째로 걸린 것이 이번에 고른 질문이 아니어도 손 들기는 켠다(7장 6번).
  const handRaise = fresh.some((i) => (nextCounts[issueCountKey(i)] ?? 0) >= HAND_RAISE_COUNT);
  const picked = pickQuestion(fresh);
  return { question: picked ? questionFrom(picked, after, handRaise) : null, hitCounts: nextCounts };
}
