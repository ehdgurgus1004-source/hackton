// 인터뷰(DESIGN.md 9장 kind 1)의 순수 함수. 서버 라우트와 학생 화면이 함께 쓴다.
import type { NotebookRequest } from "@/lib/rules";

export const MAX_QUESTION_LENGTH = 300;
export const MAX_HISTORY = 10;
export const MAX_ANSWER_LENGTH = 280;
export const MAX_ANSWER_SENTENCES = 4;
export const FIRST_CHUNK_TIMEOUT_MS = 8000;

export const OUT_OF_ROLE_MARK = "[역할밖]";
export const OUT_OF_ROLE_ANSWER = "저는 이 동네에 사는 주민이라 그건 잘 몰라요. 제 생활에 대해 물어봐 주세요.";
export const PERSONAL_INFO_MESSAGE = "개인정보는 쓰지 않아요";
// 연결이 끊기거나 서버의 답을 읽지 못했을 때 학생 화면이 대신 보여 주는 고정 문장.
export const CONNECTION_FALLBACK_ANSWER = "지금은 말이 잘 안 나오네요. 잠시 뒤에 다시 물어봐 주시겠어요?";

// 전화번호, 주민등록번호처럼 보이는 숫자 묶음: 띄어쓰기·하이픈·점을 빼고 숫자가 9개 넘게 이어지면 막는다.
export function looksLikePersonalNumber(text: string): boolean {
  const runs = text.match(/\d[\d\s.-]*\d/g) ?? [];
  return runs.some((run) => run.replace(/\D/g, "").length >= 9);
}

function normalize(text: string): string {
  return text.replace(/[\s.,!?~…·'"“”‘’()]/g, "");
}

// residents.json의 _note: 학생 질문에 matchHint나 topic 낱말이 들어 있으면 그 답, 없으면 fallbackDefault.
export function matchFallback(
  question: string,
  answers: { topic: string; matchHint: string; answer: string }[],
  fallbackDefault: string,
): string {
  const q = normalize(question);
  const hit =
    answers.find((a) => q.includes(normalize(a.matchHint))) ?? answers.find((a) => q.includes(normalize(a.topic)));
  return hit ? hit.answer : fallbackDefault;
}

// 4문장 이하(기록원은 2문장), 280자 이하로 자른다. 문장 끝은 . ! ? 다음에 빈칸이나 글의 끝이 오는 곳으로 본다.
export function trimAnswer(text: string, maxSentences = MAX_ANSWER_SENTENCES): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const ends = /[.!?。？](["'”’)]*)(?=\s|$)/g;
  let count = 0;
  let cut = clean.length;
  for (let m = ends.exec(clean); m; m = ends.exec(clean)) {
    count += 1;
    if (count === maxSentences) {
      cut = m.index + m[0].length;
      break;
    }
  }
  return clean.slice(0, Math.min(cut, MAX_ANSWER_LENGTH)).trim();
}

// 모델의 답을 마지막으로 다듬는다. [역할밖]이 있으면 고정 응답으로 바꾼다.
export function finalizeAnswer(raw: string): { text: string; outOfRole: boolean } {
  if (raw.includes(OUT_OF_ROLE_MARK)) return { text: OUT_OF_ROLE_ANSWER, outOfRole: true };
  return { text: trimAnswer(raw), outOfRole: false };
}

// 주민이 칸·좌표를 말하거나 '무엇을 어디에 지어/세워/옮겨 달라'고 직접 지시한 글.
// 생활 이야기에 '해결', '설치' 같은 낱말이 들어간 것만으로는 막지 않는다.
const COORDINATE_TALK = /\(\s*\d+\s*,\s*\d+\s*\)|좌표|\d+\s*칸/;
const BUILD_ORDER =
  /(지어|세워|옮겨)\s*(주세요|주십시오|줘|주면|주시면|야\s*(해|돼|합|됩))|(지으|세우|옮기)(세요|십시오|라고|면\s*(돼|됩|해결))|(지으|세우|옮기)라/;
const PLACE_ORDER = /(에|옆에|쪽에|앞에|근처에|가까이에)\s+\S+\s*(을|를)\s*(만들어|놓아|놔|두어|둬)\s*(주세요|줘|야\s*(해|돼|합|됩))/;

export function hasForbiddenAnswer(text: string): boolean {
  return COORDINATE_TALK.test(text) || BUILD_ORDER.test(text) || PLACE_ORDER.test(text);
}

// kind 1·4 주민 답의 검사 결과. retry: 해결책·위치를 말해서 한 번 다시 묻는다. null: 빈 답.
export type AnswerCheck = { text: string; fallback: boolean } | { retry: true } | null;

export function checkResidentAnswer(raw: string): AnswerCheck {
  const final = finalizeAnswer(raw);
  if (final.outOfRole) return { text: final.text, fallback: true };
  if (!final.text) return null;
  if (hasForbiddenAnswer(final.text)) return { retry: true };
  return { text: final.text, fallback: false };
}

// 학생 화면과 서버가 주고받는 한 줄(줄마다 JSON).
// 서버는 최종 검사를 마친 글만 done으로 보낸다. 글자가 찍히는 효과는 학생 화면이 만든다.
export type ResidentStreamEvent = { type: "done"; text: string; fallback: boolean };

// ── 수첩(14장 2단계) ─────────────────────────────────────────

type NotebookState = { requests: NotebookRequest[]; exampleNotebook: boolean };

// 첫 부탁을 받으면 연습용 예시 수첩을 비우고 모둠의 부탁으로 시작한다.
export function addRequest<S extends NotebookState>(state: S, request: NotebookRequest): S {
  const base = state.exampleNotebook ? [] : state.requests;
  return { ...state, requests: [...base, request], exampleNotebook: false };
}

// 제출 조건: 인터뷰할 수 있는 주민 모두에게서 부탁을 1개 이상 받았다.
export function residentsWithoutRequest(state: NotebookState, residentIds: string[]): string[] {
  if (state.exampleNotebook) return residentIds;
  return residentIds.filter((id) => !state.requests.some((r) => r.residentId === id));
}

// 대화창에서 서버로 보내는 지난 대화: 이 주민과의 것 가운데 신고하지 않은 최근 10개.
export function historyFor(
  messages: { residentId: string; role: "student" | "resident"; text: string; reported?: boolean }[],
  residentId: string,
): { role: "student" | "resident"; text: string }[] {
  return messages
    .filter((m) => m.residentId === residentId && !m.reported)
    .slice(-MAX_HISTORY)
    .map(({ role, text }) => ({ role, text }));
}
