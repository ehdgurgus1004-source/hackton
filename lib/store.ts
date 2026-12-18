// 저장은 이 파일에만 둔다. 지금은 브라우저(localStorage)에만 저장하고, 6단계에서 서버 저장으로 바꾼다.
import type { FacilityId } from "@/data/facilities";
import { DEFAULT_GROUP_TERRAIN, type TerrainId } from "@/data/terrains";
import { exampleRequests } from "@/lib/examples";
import type { Landuse, NotebookRequest, PlacedFacility, RuleId } from "@/lib/rules";
import type { Problem, RecorderStep, RecorderTurn } from "@/lib/social";
import type { PendingQuestion } from "@/lib/stage3";

export type StudentLogin = {
  classCode: string;
  groupNumber: number;
  terrainId: TerrainId;
};

const LOGIN_KEY = "hackton.login";
const listeners = new Set<() => void>();

export const CLASS_CODE_PATTERN = /^[A-Z0-9]{6}$/;

export function normalizeClassCode(input: string): string {
  return input.trim().toUpperCase();
}

export function saveStudentLogin(classCode: string, groupNumber: number): StudentLogin {
  const login: StudentLogin = {
    classCode: normalizeClassCode(classCode),
    groupNumber,
    terrainId: DEFAULT_GROUP_TERRAIN[groupNumber],
  };
  window.localStorage.setItem(LOGIN_KEY, JSON.stringify(login));
  listeners.forEach((l) => l());
  return login;
}

export function clearStudentLogin(): void {
  window.localStorage.removeItem(LOGIN_KEY);
  listeners.forEach((l) => l());
}

// useSyncExternalStore에 넘기는 함수들. 같은 문자열이면 같은 값을 돌려주어 다시 그리지 않게 한다.
let cachedRaw: string | null = null;
let cachedLogin: StudentLogin | null = null;

export function readStudentLogin(): StudentLogin | null {
  const raw = window.localStorage.getItem(LOGIN_KEY);
  if (raw === cachedRaw) return cachedLogin;
  cachedRaw = raw;
  cachedLogin = null;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as StudentLogin;
      if (CLASS_CODE_PATTERN.test(parsed.classCode) && DEFAULT_GROUP_TERRAIN[parsed.groupNumber]) {
        cachedLogin = parsed;
      }
    } catch {
      cachedLogin = null;
    }
  }
  return cachedLogin;
}

export function subscribeStudentLogin(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

// ── 모둠 상태 ─────────────────────────────────────────
// 토지이용은 1단계에서 모둠이 칠한다. 수첩은 처음에 11장의 예시로 시작하고,
// 2단계에서 처음 부탁을 받으면 예시 수첩은 모둠의 부탁으로 바뀐다.

export type Decision = {
  id: string;
  ruleId: RuleId | null;
  requestId: string | null;
  facilityId: FacilityId;
  x: number;
  y: number;
  action: "fix" | "keep";
  reason: string;
};

export type GroupState = {
  problems: Problem[];
  problemList: string;
  landuseReason: string;
  recorder: Partial<Record<RecorderStep, RecorderTurn>>;
  socialSubmittedAt: string | null;
  landuse: Landuse;
  requests: NotebookRequest[];
  facilities: PlacedFacility[];
  decisions: Decision[];
  hitCounts: Record<string, number>;
  pending: PendingQuestion[];
  selfCheck: Record<string, string>;
  reflection: string;
  submittedAt: string | null;
  exampleNotebook: boolean;
  interview: InterviewMessage[];
  interviewSubmittedAt: string | null;
};

export type Snapshot = { stage: number; savedAt: string; state: GroupState };

// 2단계 인터뷰의 한 줄. 6단계에서 messages 테이블로 옮긴다.
export type Verdict = "correct" | "wrong" | "unsure";

export type InterviewMessage = {
  id: string;
  residentId: string;
  role: "student" | "resident";
  text: string;
  fallback: boolean;
  verdict?: { kind: Verdict; basis: string };
  reported?: boolean;
  createdAt: string;
};

const groupKey = (login: StudentLogin) => `hackton.group.${login.classCode}.${login.groupNumber}`;
const snapshotKey = (login: StudentLogin, stage: number) => `${groupKey(login)}.snapshot.${stage}`;

function initialGroupState(terrainId: TerrainId): GroupState {
  return {
    problems: [],
    problemList: "",
    landuseReason: "",
    recorder: {},
    socialSubmittedAt: null,
    landuse: {},
    requests: exampleRequests(terrainId),
    facilities: [],
    decisions: [],
    hitCounts: {},
    pending: [],
    selfCheck: {},
    reflection: "",
    submittedAt: null,
    exampleNotebook: true,
    interview: [],
    interviewSubmittedAt: null,
  };
}

const groupCache = new Map<string, { raw: string | null; state: GroupState }>();

export function readGroupState(login: StudentLogin): GroupState {
  const key = groupKey(login);
  const raw = window.localStorage.getItem(key);
  const cached = groupCache.get(key);
  if (cached && cached.raw === raw) return cached.state;
  let state = initialGroupState(login.terrainId);
  if (raw) {
    try {
      state = { ...state, ...(JSON.parse(raw) as Partial<GroupState>) };
    } catch {
      // 깨진 값이면 처음 상태로 시작한다.
    }
  }
  groupCache.set(key, { raw, state });
  return state;
}

export function writeGroupState(login: StudentLogin, state: GroupState): void {
  window.localStorage.setItem(groupKey(login), JSON.stringify(state));
  listeners.forEach((l) => l());
}

export function saveSnapshot(login: StudentLogin, stage: number, state: GroupState): Snapshot {
  const snapshot: Snapshot = { stage, savedAt: new Date().toISOString(), state };
  window.localStorage.setItem(snapshotKey(login, stage), JSON.stringify(snapshot));
  return snapshot;
}

export const subscribeGroupState = subscribeStudentLogin;
