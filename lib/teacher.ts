// 교사 화면(DESIGN.md 12장)의 순수 함수. 모둠 state를 읽어 관찰판 숫자, 알림, 대화 줄로 바꾼다.
// 채점은 하지 않는다. 화면과 서버 라우트가 함께 쓴다.
import { RESIDENT_BY_ID } from "@/data/residents";
import { getSurveyResidents } from "@/data/survey";
import { exampleRequests } from "@/lib/examples";
import { MAX_MAP_HEIGHT, MAX_MAP_WIDTH, inSize, type MapSize } from "@/lib/map";

const ANY_MAP: MapSize = { width: MAX_MAP_WIDTH, height: MAX_MAP_HEIGHT };
import { RECORDER_NAME, type RecorderStep, type RecorderTurn } from "@/lib/social";
import { requestStatus, type NotebookRequest, type PlacedFacility, type ResidentHome } from "@/lib/rules";
import { HAND_RAISE_COUNT } from "@/lib/stage3";
import { parseSurveyTalks } from "@/lib/surveyTalk";
import type { TerrainId } from "@/data/terrains";

export const MAX_COMMENT_LENGTH = 200;

type State = Record<string, unknown>;

function arr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function obj<T extends object>(v: unknown): T {
  return (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as T;
}

export function stateRequests(state: State, terrainId: TerrainId): NotebookRequest[] {
  return Array.isArray(state.requests) ? (state.requests as NotebookRequest[]) : exampleRequests(terrainId);
}

export type GroupStats = {
  requestCount: number;
  metCount: number;
  submitted: { 1: boolean; 2: boolean; 3: boolean };
};

export function groupStats(state: State, terrainId: TerrainId, residents: ResidentHome[], facilities: PlacedFacility[]): GroupStats {
  const requests = stateRequests(state, terrainId);
  return {
    requestCount: requests.length,
    metCount: requests.filter((r) => requestStatus(r, residents, facilities) === "met").length,
    submitted: {
      1: typeof state.socialSubmittedAt === "string",
      2: typeof state.interviewSubmittedAt === "string",
      3: typeof state.submittedAt === "string",
    },
  };
}

export type SurveyBoard = {
  step: number;
  // 주민 번호 1~4 순서로 찍힌 점 수
  counts: [number, number, number, number];
  // 지금 만나는 주민 이름. 1~4일 때만 있다.
  currentName: string | null;
  total: number;
};

// 관찰판용: 주민 조사의 지금 자리, 주민별 점 수, 지금 주민 이름.
export function surveyBoard(step: number, terrainId: TerrainId, marks: { residentNo: number }[]): SurveyBoard {
  const counts: SurveyBoard["counts"] = [0, 0, 0, 0];
  for (const m of marks) if (m.residentNo >= 1 && m.residentNo <= 4) counts[m.residentNo - 1]++;
  const current = step >= 1 && step <= 4 ? getSurveyResidents(terrainId).find((r) => r.seat === step) : undefined;
  return { step, counts, currentName: current?.name ?? null, total: counts[0] + counts[1] + counts[2] + counts[3] };
}

export type TeacherAlert = { kind: "hits" | "report"; text: string };

// ① 같은 규칙·부탁에 3번 걸림 ② 이상한 답 신고. (③ 새 시설 승인, ④ 금칙어는 그 기능이 생길 때 더한다.)
export function groupAlerts(state: State, terrainId: TerrainId): TeacherAlert[] {
  const alerts: TeacherAlert[] = [];
  const requests = stateRequests(state, terrainId);
  for (const [key, count] of Object.entries(obj<Record<string, number>>(state.hitCounts))) {
    if (typeof count !== "number" || count < HAND_RAISE_COUNT) continue;
    alerts.push({ kind: "hits", text: `${hitLabel(key, requests)}에 ${count}번 걸렸어요` });
  }
  const reported = arr<{ reported?: boolean; residentId?: string }>(state.interview).filter((m) => m.reported);
  for (const m of reported) {
    alerts.push({ kind: "report", text: `${residentName(m.residentId)}의 답을 이상하다고 신고했어요` });
  }
  return alerts;
}

function hitLabel(key: string, requests: NotebookRequest[]): string {
  if (/^T\d$/.test(key)) return `규칙 ${key}`;
  const request = requests.find((r) => key.includes(r.id));
  return request ? `${residentName(request.residentId)}의 부탁` : "부탁";
}

export function residentName(id: unknown): string {
  if (id === "guide") return RECORDER_NAME;
  return (typeof id === "string" && RESIDENT_BY_ID[id]?.name) || "주민";
}

export type ConversationRow = {
  at: string;
  who: string;
  role: "student" | "resident" | "teacher";
  stage: 1 | 2 | 3;
  text: string;
  fallback: boolean;
  reported: boolean;
  verdict?: { kind: string; basis: string };
};

// 모둠의 AI 대화 전체를 시간순으로 모은다. 1단계 기록원, 2단계 인터뷰, 3단계 보여 주기.
export function conversationRows(state: State): ConversationRow[] {
  const rows: ConversationRow[] = [];
  const recorder = obj<Partial<Record<RecorderStep, RecorderTurn>>>(state.recorder);
  const history = arr<{ step: RecorderStep; turn: RecorderTurn }>(state.recorderHistory);
  const turns = [
    ...history.map((h) => [h.step, h.turn] as const),
    ...(Object.entries(recorder) as [RecorderStep, RecorderTurn][]),
  ];
  for (const [step, turn] of turns) {
    if (!turn || typeof turn.question !== "string") continue;
    const at = String(turn.askedAt ?? "");
    rows.push({ at, who: `${RECORDER_NAME} (${step === "evidence" ? "문제" : "지도"})`, role: "resident", stage: 1, text: turn.question, fallback: !!turn.fallback, reported: false });
    if (turn.answer?.trim()) {
      const decision = turn.decision === "fix" ? " · 고치기로 함" : turn.decision === "keep" ? " · 그대로 두기로 함" : "";
      rows.push({ at, who: "모둠", role: "student", stage: 1, text: `${turn.answer}${decision}`, fallback: false, reported: false });
    }
  }
  for (const m of arr<{ residentId: string; role: "student" | "resident"; text: string; fallback?: boolean; reported?: boolean; verdict?: { kind: string; basis: string }; createdAt: string }>(state.interview)) {
    rows.push({
      at: String(m.createdAt ?? ""),
      who: m.role === "student" ? `모둠 → ${residentName(m.residentId)}` : residentName(m.residentId),
      role: m.role === "student" ? "student" : "resident",
      stage: 2,
      text: String(m.text ?? ""),
      fallback: !!m.fallback,
      reported: !!m.reported,
      verdict: m.verdict,
    });
  }
  for (const s of arr<{ at: string; residentId: string; text: string; fallback: boolean }>(obj<{ log?: unknown }>(state.residentShows).log)) {
    rows.push({ at: String(s.at ?? ""), who: `${residentName(s.residentId)} (보여 주기)`, role: "resident", stage: 3, text: String(s.text ?? ""), fallback: !!s.fallback, reported: false });
  }
  return rows.sort((a, b) => a.at.localeCompare(b.at));
}

// 1단계 주민 조사에서 '직접 묻기'로 주고받은 말. 저장된 것만 읽는다(주민마다 최근 40줄). 시각은 저장하지 않는다.
export function surveyTalkRows(state: State, terrainId: TerrainId): ConversationRow[] {
  const rows: ConversationRow[] = [];
  const names = new Map(getSurveyResidents(terrainId).map((r) => [r.residentId, r.name]));
  for (const [id, list] of Object.entries(parseSurveyTalks(state.surveyTalks) ?? {})) {
    const name = names.get(id) ?? RESIDENT_BY_ID[id]?.name ?? "주민";
    for (const t of list) {
      rows.push({ at: "", who: t.role === "student" ? `모둠 → ${name}` : name, role: t.role, stage: 1, text: t.text, fallback: false, reported: false });
    }
  }
  return rows;
}

export type CommentInput = { text: string; x: number | null; y: number | null };

// 교사 코멘트 검사. 칸 없이 모둠 전체에 남길 수도 있다.
export function parseComment(body: unknown, size: MapSize = ANY_MAP): CommentInput | null {
  const { text, x, y } = obj<Record<string, unknown>>(body);
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > MAX_COMMENT_LENGTH) return null;
  if (x === undefined || x === null || y === undefined || y === null) {
    return x == null && y == null ? { text: trimmed, x: null, y: null } : null;
  }
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  if (!inSize(size, x as number, y as number)) return null;
  return { text: trimmed, x: x as number, y: y as number };
}

// 기록원 되묻기를 한 번 더 열기: 지난 기록은 recorderHistory로 옮기고 그 단계를 비운다.
export function reopenRecorder(state: State, step: RecorderStep): { recorder: State; recorderHistory: unknown[] } | null {
  const recorder = { ...obj<State>(state.recorder) };
  const turn = recorder[step];
  if (!turn) return null;
  delete recorder[step];
  return { recorder, recorderHistory: [...arr(state.recorderHistory), { step, turn }] };
}

// 지식 베이스의 '## 성취수준' 부분을 글자 그대로 꺼낸다.
export function achievementSection(markdown: string): string {
  const start = markdown.search(/^## 성취수준\s*$/m);
  if (start < 0) return "";
  const rest = markdown.slice(start).replace(/^## 성취수준\s*\n/, "");
  const end = rest.search(/^## /m);
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}
