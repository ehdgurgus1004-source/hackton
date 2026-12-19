// 저장은 이 파일에만 둔다. 모둠 상태는 서버 API에 두고 3초마다 다시 읽는다(폴링). 단계·장면 신호는 1.5초마다 본다.
// 브라우저(localStorage)에는 '누구로 들어왔는지' 표시용 정보만 남기고, 진짜 로그인은 서버의 httpOnly 쿠키다.
import type { FacilityId } from "@/data/facilities";
import { DEFAULT_GROUP_TERRAIN, type TerrainId } from "@/data/terrains";
import { exampleRequests } from "@/lib/examples";
import { seedStageScene } from "@/lib/seedState";
import { EMPTY_EVALUATION, type Evaluation } from "@/lib/evaluation";
import type { Landuse, NotebookRequest, PlacedFacility, RuleId, TerrainEdits } from "@/lib/rules";
import type { Problem, RecorderStep, RecorderTurn } from "@/lib/social";
import type { PendingQuestion } from "@/lib/stage3";
import { demoSceneOf, demoSceneStep, demoSurveyStep, isDemoSceneStage, type CentralProblem, type SurveyMark, type SurveyMarkOp } from "@/lib/survey";

export type StudentLogin = {
  classCode: string;
  groupNumber: number;
  terrainId: TerrainId;
};

const LOGIN_KEY = "hackton.login";
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const CLASS_CODE_PATTERN = /^[A-Z0-9]{6}$/;

export function normalizeClassCode(input: string): string {
  return input.trim().toUpperCase();
}

export type LoginResult = { ok: true } | { ok: false; error: string };

async function postLogin(body: object): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: "서버에 닿지 못했어요. 인터넷을 확인해 주세요." } };
  }
}

// 학급 코드와 모둠 번호를 서버가 확인한다. 맞으면 쿠키가 생긴다.
export async function loginStudent(classCode: string, groupNumber: number): Promise<LoginResult> {
  const code = normalizeClassCode(classCode);
  const { ok, data } = await postLogin({ classCode: code, groupNumber });
  if (!ok) return { ok: false, error: String(data.error ?? "들어가지 못했어요.") };
  const terrainId = (data.terrainId as TerrainId) ?? DEFAULT_GROUP_TERRAIN[groupNumber];
  const login: StudentLogin = { classCode: code, groupNumber, terrainId };
  window.localStorage.setItem(LOGIN_KEY, JSON.stringify(login));
  notify();
  return { ok: true };
}

export async function loginTeacher(teacherCode: string): Promise<LoginResult> {
  const { ok, data } = await postLogin({ teacherCode });
  return ok ? { ok: true } : { ok: false, error: String(data.error ?? "들어가지 못했어요.") };
}

export function clearStudentLogin(): void {
  window.localStorage.removeItem(LOGIN_KEY);
  void fetch("/api/login", { method: "DELETE" }).catch(() => undefined);
  notify();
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
  terrainEdits: TerrainEdits;
  decisions: Decision[];
  hitCounts: Record<string, number>;
  pending: PendingQuestion[];
  selfCheck: Record<string, string>;
  evaluation: Evaluation;
  reflection: string;
  submittedAt: string | null;
  exampleNotebook: boolean;
  interview: InterviewMessage[];
  interviewSubmittedAt: string | null;
  // 주민 조사(14장 1-0)를 한 모둠만 쓴다.
  centralProblem?: CentralProblem;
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

const groupKey = (login: StudentLogin) => `${login.classCode}.${login.groupNumber}`;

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
    terrainEdits: {},
    decisions: [],
    hitCounts: {},
    pending: [],
    selfCheck: {},
    evaluation: { ...EMPTY_EVALUATION },
    reflection: "",
    submittedAt: null,
    exampleNotebook: true,
    interview: [],
    interviewSubmittedAt: null,
  };
}

// ── 서버와 맞추기 ─────────────────────────────────────
// 읽기는 동기(캐시)라서 화면 코드는 그대로 쓴다. 쓰기는 캐시에 먼저 반영하고 서버로 보낸다.
// - 시설(facilities)은 배치 하나씩 add/move/remove로 보낸다(4명이 동시에 고쳐도 덮어쓰지 않는다).
// - 나머지 칸은 바뀐 키만 1초 모아서 보낸다.
// - 보낼 것이 남아 있는 동안에는 폴링 결과로 그 부분을 덮어쓰지 않는다.

// 전체 상태는 3초마다 읽고, 그 사이 1.5초마다 가벼운 신호(/api/group/signal)로 단계·장면이 바뀌었는지만 본다.
// 탭이 안 보이면 10초마다 전체만 읽는다.
const POLL_MS = 3000;
const SIGNAL_MS = 1500;
const HIDDEN_POLL_MS = 10000;
const FULL_EVERY = POLL_MS / SIGNAL_MS;
const FLUSH_MS = 1000;

type Entry = {
  login: StudentLogin;
  state: GroupState;
  openStage: number | null;
  surveyStep: number;
  // 시연용 단추로 단계를 옮길 때마다 늘린다. 폴링이 읽는 사이에 옮겼다면 그 단계 값은 낡았다.
  stepSeq: number;
  surveyMarks: SurveyMark[];
  comments: TeacherComment[];
  dirty: Set<string>;
  version: number;
  inflight: number;
  // 보낸 일이 하나 끝날 때마다 1씩 늘린다. 폴링이 읽는 사이에 끝났다면 그 결과는 낡았을 수 있다.
  settled: number;
  queue: Promise<void>;
  flushTimer: ReturnType<typeof setTimeout> | null;
};

const entries = new Map<string, Entry>();

function entryOf(login: StudentLogin): Entry {
  const key = groupKey(login);
  let e = entries.get(key);
  if (!e) {
    e = {
      login,
      state: initialGroupState(login.terrainId),
      openStage: null,
      surveyStep: 0,
      stepSeq: 0,
      surveyMarks: [],
      comments: [],
      dirty: new Set(),
      version: 0,
      inflight: 0,
      settled: 0,
      queue: Promise.resolve(),
      flushTimer: null,
    };
    entries.set(key, e);
  }
  return e;
}

export function readGroupState(login: StudentLogin): GroupState {
  return entryOf(login).state;
}

// 서버가 알려 준 지금 열린 단계. 0은 아직 아무 단계도 안 열림, null은 아직 못 읽음.
export function readOpenStage(login: StudentLogin): number | null {
  return entryOf(login).openStage;
}

// 주민 조사(14장 1-0)의 지금 자리와 점. 서버 값을 3초마다 읽는다. 학생이 surveyStep을 바꾸는 길은 없다.
export function readSurveyStep(login: StudentLogin): number {
  return entryOf(login).surveyStep;
}

// 시연용 가정·기술: 지금 장면 번호(서버가 state.demoScene에 저장한 값, 없으면 1).
export function readDemoScene(login: StudentLogin): number {
  const e = entryOf(login);
  return demoSceneOf(e.openStage ?? 0, e.state);
}

// 시연용 장면이 바뀐 뒤: 보낼 것과 폴링 보호를 버리고 서버의 새 상태를 바로 받아 그린다.
async function adoptServerNow(e: Entry): Promise<void> {
  const r = await api("/api/group", "GET");
  if (!r.ok) return;
  const data = r.data as unknown as GroupResponse;
  if (e.flushTimer) {
    clearTimeout(e.flushTimer);
    e.flushTimer = null;
  }
  e.dirty.clear();
  e.state = { ...initialGroupState(e.login.terrainId), ...data.state, facilities: data.facilities };
  e.version++;
  e.openStage = data.openStage;
  e.surveyStep = typeof data.surveyStep === "number" ? data.surveyStep : 0;
  e.surveyMarks = Array.isArray(data.surveyMarks) ? data.surveyMarks : [];
  e.stepSeq++;
  notify();
}

// 시연용(1모둠 전용): 사회는 화면의 단계를 먼저 옮기고 서버에 보낸다. 가정·기술은 서버가 장면을 바꾼 뒤 바로 읽어 온다.
export function sendDemoStep(login: StudentLogin, action: "next" | "prev"): void {
  const e = entryOf(login);
  const stage = e.openStage ?? 0;
  if (isDemoSceneStage(stage)) {
    const scene = demoSceneStep({ groupNumber: login.groupNumber, openStage: stage, scene: readDemoScene(login), action });
    if (!scene.ok) return;
    // 서버가 넣을 장면과 같은 예시 자료로 화면을 먼저 바꾼다. 서버가 끝나면 그 값으로 다시 맞춘다.
    const seed = seedStageScene(login.terrainId, stage, scene.scene);
    if (e.flushTimer) {
      clearTimeout(e.flushTimer);
      e.flushTimer = null;
    }
    e.dirty.clear();
    e.state = { ...initialGroupState(login.terrainId), ...(seed.state as Partial<GroupState>), facilities: seed.facilities };
    e.version++;
    notify();
    enqueue(e, async () => {
      const r = await api("/api/group/demo-step", "POST", { action });
      if (!r.ok) handleFailure(e, r);
      else await adoptServerNow(e);
    });
    return;
  }
  const check = demoSurveyStep({ groupNumber: login.groupNumber, openStage: stage, step: e.surveyStep, action });
  if (!check.ok) return;
  e.surveyStep = check.step;
  e.stepSeq++;
  notify();
  enqueue(e, async () => {
    const r = await api("/api/group/demo-step", "POST", { action });
    if (!r.ok) {
      e.stepSeq++;
      handleFailure(e, r);
    } else {
      await adoptServerNow(e);
      if (typeof window !== "undefined") window.dispatchEvent(new Event(DEMO_STEP_EVENT));
    }
  });
}

// 시연 장면이 바뀐 뒤 주민 조사 화면도 바로 새로 읽게 알린다.
export const DEMO_STEP_EVENT = "demo-step-done";

const NO_MARKS: SurveyMark[] = [];

export function readSurveyMarks(login: StudentLogin): SurveyMark[] {
  return entryOf(login).surveyMarks ?? NO_MARKS;
}

// 점 하나를 더하거나 고치거나 지운다. 서버가 받으면 바로 다시 읽어 화면을 맞춘다.
export function sendSurveyMark(login: StudentLogin, op: SurveyMarkOp, mark: SurveyMark): void {
  const e = entryOf(login);
  enqueue(e, async () => {
    const r = await api("/api/group/survey-marks", "POST", { op, ...mark });
    if (!r.ok) handleFailure(e, r);
    else setTimeout(() => void pollOnce(e), 0);
  });
}

// 교사 코멘트(말풍선). x, y가 null이면 모둠 전체에 남긴 것.
export type TeacherComment = { id: string; x: number | null; y: number | null; text: string };

export function readComments(login: StudentLogin): TeacherComment[] {
  return entryOf(login).comments;
}

// 모둠이 말풍선을 누르면 바로 숨기고, 서버에 읽음으로 남긴다.
const readCommentIds = new Set<string>();

export function markCommentRead(login: StudentLogin, id: string): void {
  const e = entryOf(login);
  readCommentIds.add(id);
  e.comments = e.comments.filter((c) => c.id !== id);
  notify();
  void api("/api/group/comments", "POST", { id }).then((r) => {
    if (!r.ok) handleFailure(e, r);
  });
}

export type SyncNotice = { text: string; authLost: boolean };
let syncNotice: SyncNotice | null = null;

export function readSyncNotice(): SyncNotice | null {
  return syncNotice;
}

export function dismissSyncNotice(): void {
  syncNotice = null;
  notify();
}

function setNotice(text: string, authLost = false) {
  syncNotice = { text, authLost };
  notify();
}

type ApiResult = { ok: boolean; status: number; data: Record<string, unknown> };

async function api(path: string, method: string, body?: unknown): Promise<ApiResult> {
  try {
    const res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "서버에 닿지 못했어요." } };
  }
}

function handleFailure(e: Entry, r: ApiResult) {
  if (r.status === 401) setNotice("다시 들어가 주세요. 로그인이 끝났어요.", true);
  else setNotice(String(r.data.error ?? "저장하지 못했어요."));
  setTimeout(() => void pollOnce(e), 0);
}

function enqueue(e: Entry, job: () => Promise<void>) {
  e.inflight++;
  e.queue = e.queue.then(job).finally(() => {
    e.inflight--;
    e.settled++;
  });
}

function sendPlacement(e: Entry, body: Record<string, unknown>) {
  enqueue(e, async () => {
    const r = await api("/api/group/placements", "POST", body);
    if (!r.ok) handleFailure(e, r);
  });
}

function flushPatch(e: Entry) {
  e.flushTimer = null;
  if (e.dirty.size === 0) return;
  const patch: Record<string, unknown> = {};
  for (const k of e.dirty) patch[k] = e.state[k as keyof GroupState];
  e.dirty.clear();
  enqueue(e, async () => {
    const r = await api("/api/group/state", "PUT", { patch });
    if (!r.ok) handleFailure(e, r);
  });
}

export function writeGroupState(login: StudentLogin, state: GroupState): void {
  const e = entryOf(login);
  const prev = e.state;
  if (state === prev) return;

  for (const k of Object.keys(state) as (keyof GroupState)[]) {
    if (k !== "facilities" && state[k] !== prev[k]) e.dirty.add(k);
  }

  const before = new Map(prev.facilities.map((f) => [f.id, f]));
  const after = new Set(state.facilities.map((f) => f.id));
  for (const f of prev.facilities) if (!after.has(f.id)) sendPlacement(e, { op: "remove", id: f.id });
  for (const f of state.facilities) {
    const old = before.get(f.id);
    if (!old) sendPlacement(e, { op: "add", id: f.id, type: f.type, x: f.x, y: f.y });
    else if (old.x !== f.x || old.y !== f.y) sendPlacement(e, { op: "move", id: f.id, type: f.type, x: f.x, y: f.y });
  }

  e.state = state;
  e.version++;
  if (e.dirty.size > 0 && !e.flushTimer) e.flushTimer = setTimeout(() => flushPatch(e), FLUSH_MS);
  notify();
}

type GroupResponse = {
  openStage: number;
  state: Partial<GroupState>;
  facilities: PlacedFacility[];
  comments?: TeacherComment[];
  surveyStep?: number;
  surveyMarks?: SurveyMark[];
};

async function pollOnce(e: Entry): Promise<void> {
  const version = e.version;
  const settled = e.settled;
  const stepSeq = e.stepSeq;
  const r = await api("/api/group", "GET");
  if (!r.ok) {
    if (r.status === 401) setNotice("다시 들어가 주세요. 로그인이 끝났어요.", true);
    return;
  }
  const data = r.data as unknown as GroupResponse;
  // 코멘트는 학생이 고치지 않으므로 늘 서버 값을 쓴다.
  const comments = (Array.isArray(data.comments) ? data.comments : []).filter((c) => !readCommentIds.has(c.id));
  if (JSON.stringify(comments) !== JSON.stringify(e.comments)) {
    e.comments = comments;
    notify();
  }
  // 조사 자리와 점은 학생이 고치는 값이 아니라서 늘 서버 값을 쓴다.
  const stepStale = stepSeq !== e.stepSeq || (e.inflight > 0 && e.stepSeq > 0);
  const surveyStep = stepStale ? e.surveyStep : typeof data.surveyStep === "number" ? data.surveyStep : 0;
  const surveyMarks = Array.isArray(data.surveyMarks) ? data.surveyMarks : [];
  if (surveyStep !== e.surveyStep || JSON.stringify(surveyMarks) !== JSON.stringify(e.surveyMarks)) {
    const stepMoved = surveyStep !== e.surveyStep;
    e.surveyStep = surveyStep;
    e.surveyMarks = surveyMarks;
    notify();
    // 교사가 조사 자리를 넘겼으면 주민 조사 화면도 다음 폴링을 기다리지 않고 바로 다시 읽게 한다.
    if (stepMoved && typeof window !== "undefined") window.dispatchEvent(new Event(DEMO_STEP_EVENT));
  }
  // 읽는 사이에 내가 고쳤거나 보내는 중이면 이번 결과는 버린다. 다음 폴링에서 맞춘다.
  if (version !== e.version || e.inflight > 0 || settled !== e.settled) return;
  const merged: GroupState = { ...initialGroupState(e.login.terrainId), ...data.state, facilities: data.facilities };
  for (const k of e.dirty) (merged as Record<string, unknown>)[k] = e.state[k as keyof GroupState];
  const changed = JSON.stringify(merged) !== JSON.stringify(e.state);
  const stageChanged = e.openStage !== data.openStage;
  if (changed) e.state = merged;
  e.openStage = data.openStage;
  if (changed || stageChanged) notify();
}

// 가벼운 신호를 읽어 열린 단계, 조사 자리, 시연 장면이 내가 아는 값과 다른지 본다. 못 읽으면 다음 전체 읽기에 맡긴다.
async function signalChanged(e: Entry): Promise<boolean> {
  const r = await api("/api/group/signal", "GET");
  if (!r.ok) return false;
  const demoScene = (e.state as { demoScene?: unknown }).demoScene;
  return (
    r.data.openStage !== e.openStage ||
    r.data.surveyStep !== e.surveyStep ||
    (r.data.demoScene ?? null) !== (typeof demoScene === "number" ? demoScene : null)
  );
}

type Poller = { count: number; timer: ReturnType<typeof setTimeout> | null; stopped: boolean; running: boolean; onVisible: () => void };
const pollers = new Map<string, Poller>();

// 화면이 떠 있는 동안 서버에서 다시 읽는다(전체 3초, 신호 1.5초, 안 보이면 10초). 돌려주는 함수를 부르면 멈춘다.
export function startGroupSync(login: StudentLogin): () => void {
  const key = groupKey(login);
  let p = pollers.get(key);
  if (!p) {
    const e = entryOf(login);
    let round = 0;
    const created: Poller = { count: 0, timer: null, stopped: false, running: false, onVisible: () => undefined };
    p = created;
    pollers.set(key, created);
    const tick = async () => {
      if (created.running || created.stopped) return;
      created.running = true;
      if (created.timer) clearTimeout(created.timer);
      created.timer = null;
      const hidden = typeof document !== "undefined" && document.hidden;
      try {
        if (hidden || round % FULL_EVERY === 0 || (await signalChanged(e))) await pollOnce(e);
      } finally {
        round++;
        created.running = false;
      }
      if (!created.stopped) created.timer = setTimeout(tick, typeof document !== "undefined" && document.hidden ? HIDDEN_POLL_MS : SIGNAL_MS);
    };
    created.onVisible = () => {
      if (!document.hidden) {
        round = 0;
        void tick();
      }
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", created.onVisible);
    void tick();
  }
  p.count++;
  return () => {
    const cur = pollers.get(key);
    if (!cur) return;
    cur.count--;
    if (cur.count <= 0) {
      cur.stopped = true;
      if (cur.timer) clearTimeout(cur.timer);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", cur.onVisible);
      pollers.delete(key);
    }
  };
}

// 지금 단계의 장면을 서버에 남긴다. 반환값은 그대로 쓰고, 저장은 뒤에서 한다.
export function saveSnapshot(login: StudentLogin, stage: number, state: GroupState): Snapshot {
  const snapshot: Snapshot = { stage, savedAt: new Date().toISOString(), state };
  const e = entryOf(login);
  if (e.flushTimer) {
    clearTimeout(e.flushTimer);
    flushPatch(e);
  }
  enqueue(e, async () => {
    const r = await api("/api/group/submit", "POST", { stage, state });
    if (!r.ok) handleFailure(e, r);
  });
  return snapshot;
}

export const subscribeGroupState = subscribeStudentLogin;
