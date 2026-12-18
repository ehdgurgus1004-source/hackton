// POST /api/resident — AI 주민(DESIGN.md 9장).
// kind 0 마을 기록원, kind 1 인터뷰, kind 2 걸린 뒤 질문, kind 3 주민에게 보여 주기, kind 4 주민 조사에서 직접 묻기.
import { FACILITY_BY_ID } from "@/data/facilities";
import { getResidents, RESIDENT_BY_ID } from "@/data/residents";
import { TERRAINS, type TerrainId } from "@/data/terrains";
import { db } from "@/lib/db";
import { exampleRequests } from "@/lib/examples";
import {
  checkResidentQuestion,
  cityText,
  pickFixedQuestion,
  requestWhenText,
  RULE_WHEN_PLAIN,
  showWaitSeconds,
} from "@/lib/residentAsk";
import { applyTerrainEdits, FIXED_QUESTIONS, T8_QUESTIONS, type Landuse, type NotebookRequest, type RuleId } from "@/lib/rules";
import type { ClearableKind, TerrainEdits } from "@/lib/terrainEdit";
import { requireStudent } from "@/lib/serverAuth";
import { isFacilityId } from "@/lib/sync";
import {
  FIRST_CHUNK_TIMEOUT_MS,
  finalizeAnswer,
  looksLikePersonalNumber,
  matchFallback,
  MAX_HISTORY,
  MAX_QUESTION_LENGTH,
  OUT_OF_ROLE_MARK,
  PERSONAL_INFO_MESSAGE,
  trimAnswer,
  type ResidentStreamEvent,
} from "@/lib/interview";
import { knowledgeForKind } from "@/lib/knowledge";
import { isLlmConfigured, streamText } from "@/lib/llm";
import {
  interviewInput,
  interviewPrompt,
  recorderInput,
  recorderPrompt,
  RULE_QUESTION_INPUT,
  ruleQuestionPrompt,
  SHOW_CITY_INPUT,
  showCityPrompt,
  surveyTalkInput,
  surveyTalkPrompt,
  type HistoryMessage,
} from "@/lib/prompts";
import { getSurveyResidents } from "@/data/survey";
import { getResidentProfile, type ResidentProfile } from "@/lib/residentProfiles";
import { surveyStepOf } from "@/lib/survey";
import {
  checkAskLimit,
  checkSurveyAnswer,
  closestAnswer,
  getSurveyDialogue,
  readAskUsage,
  SURVEY_ASK_MAX_LENGTH,
} from "@/lib/surveyTalk";
import { getTerrainGrid, gridSize } from "@/lib/map";
import {
  evidenceText,
  isSingleQuestion,
  mapText,
  MAX_TEXT_LENGTH,
  parseLanduse,
  parseProblems,
  RECORDER_FIXED_QUESTIONS,
  RECORDER_MAX_SENTENCES,
  type RecorderStep,
} from "@/lib/social";

const TOTAL_TIMEOUT_MS = 25000;

function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

function parseHistory(value: unknown): HistoryMessage[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const out: HistoryMessage[] = [];
  for (const item of value.slice(-MAX_HISTORY)) {
    if (!item || typeof item !== "object") return null;
    const { role, text } = item as Record<string, unknown>;
    if ((role !== "student" && role !== "resident") || typeof text !== "string") return null;
    const trimmed = text.trim().slice(0, MAX_QUESTION_LENGTH);
    if (role === "student" && looksLikePersonalNumber(trimmed)) continue;
    if (trimmed) out.push({ role, text: trimmed });
  }
  return out;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  if (!body || typeof body !== "object") return jsonError(400, "요청을 읽지 못했어요.");

  if (body.kind === 0) return recorder(request, body);
  if (body.kind === 2) return ruleQuestion(request, body);
  if (body.kind === 3) return showCity(request, body);
  if (body.kind === 4) return surveyAsk(request, body);
  if (body.kind !== 1) return jsonError(400, "아직 준비되지 않은 기능이에요.");

  // 인터뷰는 선생님이 가정 단계(2단계)를 연 뒤에만 한다.
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  if (ctx.group.open_stage < 2) return jsonError(403, "선생님이 가정 단계를 열면 주민과 이야기할 수 있어요.");

  const profile = typeof body.residentId === "string" ? getResidentProfile(body.residentId) : undefined;
  if (!profile) return jsonError(404, "이 주민과는 아직 이야기할 수 없어요.");

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) return jsonError(400, "질문을 써 주세요.");
  if (question.length > MAX_QUESTION_LENGTH) return jsonError(400, `질문은 ${MAX_QUESTION_LENGTH}자까지 쓸 수 있어요.`);
  if (looksLikePersonalNumber(question)) return jsonError(422, PERSONAL_INFO_MESSAGE);

  const history = parseHistory(body.history);
  if (!history) return jsonError(400, "요청을 읽지 못했어요.");

  const terrain = TERRAINS[profile.terrain as TerrainId];
  const fallbackText = () => matchFallback(question, profile.fallbackAnswers, profile.fallbackDefault);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ResidentStreamEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));

      if (!isLlmConfigured()) {
        send({ type: "done", text: fallbackText(), fallback: true });
        controller.close();
        return;
      }

      const abort = new AbortController();
      const onClientAbort = () => abort.abort();
      request.signal.addEventListener("abort", onClientAbort);
      const firstTimer = setTimeout(() => abort.abort(), FIRST_CHUNK_TIMEOUT_MS);
      const totalTimer = setTimeout(() => abort.abort(), TOTAL_TIMEOUT_MS);

      let raw = "";
      let gotFirst = false;
      try {
        const system = interviewPrompt(profile, terrain, knowledgeForKind(1));
        const input = interviewInput(profile, history, question);
        // 조각은 서버에서 모아 최종 검사를 거친 글만 done으로 보낸다.
        for await (const chunk of streamText({ system, input, signal: abort.signal })) {
          if (!chunk) continue;
          if (!gotFirst) {
            gotFirst = true;
            clearTimeout(firstTimer);
          }
          raw += chunk;
          if (raw.includes(OUT_OF_ROLE_MARK)) break;
          // 3문장이나 200자를 넘었으면 더 받지 않는다.
          if (trimAnswer(raw).length < raw.replace(/\s+/g, " ").trim().length) break;
        }

        const final = finalizeAnswer(raw);
        if (!gotFirst || !final.text) throw new Error("empty answer");
        send({ type: "done", text: final.text, fallback: final.outOfRole });
      } catch (error) {
        console.error("resident interview fell back:", error instanceof Error ? error.name : "unknown");
        send({ type: "done", text: fallbackText(), fallback: true });
      } finally {
        clearTimeout(firstTimer);
        clearTimeout(totalTimer);
        abort.abort();
        request.signal.removeEventListener("abort", onClientAbort);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}

// ── kind 0: 마을 기록원의 되묻기(9장) ─────────────────────────
// 질문 1개만 짧게 오므로 조각을 보내지 않고, 다 받은 뒤 검사해서 한 번에 보낸다.
// 모둠마다 한 번만 누르게 하는 일은 지금은 학생 화면이 맡는다(6단계에서 서버 기록으로 옮긴다).
async function recorder(request: Request, body: Record<string, unknown>) {
  const step = body.step;
  if (step !== "evidence" && step !== "map") return jsonError(400, "요청을 읽지 못했어요.");
  const terrainId = body.terrainId;
  if (typeof terrainId !== "string" || !(terrainId in TERRAINS)) return jsonError(400, "요청을 읽지 못했어요.");
  const terrain = TERRAINS[terrainId as TerrainId];
  const grid = getTerrainGrid(terrain.id);

  const problems = parseProblems(body.problems, step === "map", gridSize(grid));
  if (!problems) return jsonError(400, "문제와 근거를 먼저 써 주세요.");

  let written: string;
  const texts = problems.map((p) => p.evidence);
  if (step === "evidence") {
    written = evidenceText(problems);
  } else {
    const landuse = parseLanduse(body.landuse, grid);
    const reason = typeof body.landuseReason === "string" ? body.landuseReason.trim() : "";
    if (!landuse || Object.keys(landuse).length === 0) return jsonError(400, "토지이용을 먼저 칠해 주세요.");
    if (reason.length > MAX_TEXT_LENGTH) return jsonError(400, `이유는 ${MAX_TEXT_LENGTH}자까지 쓸 수 있어요.`);
    texts.push(reason);
    written = mapText(grid, problems, landuse, reason);
  }
  if (texts.some(looksLikePersonalNumber)) return jsonError(422, PERSONAL_INFO_MESSAGE);

  const fixed = RECORDER_FIXED_QUESTIONS[step as RecorderStep];
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ResidentStreamEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      if (!isLlmConfigured()) {
        send({ type: "done", text: fixed, fallback: true });
        controller.close();
        return;
      }

      const abort = new AbortController();
      const onClientAbort = () => abort.abort();
      request.signal.addEventListener("abort", onClientAbort);
      const firstTimer = setTimeout(() => abort.abort(), FIRST_CHUNK_TIMEOUT_MS);
      const totalTimer = setTimeout(() => abort.abort(), TOTAL_TIMEOUT_MS);
      let raw = "";
      try {
        const system = recorderPrompt(terrain, knowledgeForKind(0));
        for await (const chunk of streamText({ system, input: recorderInput(written), signal: abort.signal })) {
          if (!chunk) continue;
          clearTimeout(firstTimer);
          raw += chunk;
        }
        const text = trimAnswer(raw, RECORDER_MAX_SENTENCES);
        if (!text || !isSingleQuestion(text)) throw new Error("not a single question");
        send({ type: "done", text, fallback: false });
      } catch (error) {
        console.error("recorder fell back:", error instanceof Error ? error.name : "unknown");
        send({ type: "done", text: fixed, fallback: true });
      } finally {
        clearTimeout(firstTimer);
        clearTimeout(totalTimer);
        abort.abort();
        request.signal.removeEventListener("abort", onClientAbort);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
// ── kind 2·3 공용: 질문 1개를 다 받은 뒤 검사해서 보낸다. 8초 안에 첫 조각이 없거나 실패하면 null ──
async function askOnce(
  request: Request,
  system: string,
  input: string,
  check: (raw: string) => string | null = checkResidentQuestion,
): Promise<string | null> {
  if (!isLlmConfigured()) return null;
  const abort = new AbortController();
  const onClientAbort = () => abort.abort();
  request.signal.addEventListener("abort", onClientAbort);
  const firstTimer = setTimeout(() => abort.abort(), FIRST_CHUNK_TIMEOUT_MS);
  const totalTimer = setTimeout(() => abort.abort(), TOTAL_TIMEOUT_MS);
  let raw = "";
  try {
    for await (const chunk of streamText({ system, input, signal: abort.signal })) {
      if (!chunk) continue;
      clearTimeout(firstTimer);
      raw += chunk;
    }
    return check(raw);
  } catch (error) {
    console.error("resident question fell back:", error instanceof Error ? error.name : "unknown");
    return null;
  } finally {
    clearTimeout(firstTimer);
    clearTimeout(totalTimer);
    abort.abort();
    request.signal.removeEventListener("abort", onClientAbort);
  }
}

function doneResponse(text: string, fallback: boolean, extra?: Record<string, unknown>) {
  const event: ResidentStreamEvent & Record<string, unknown> = { type: "done", text, fallback, ...extra };
  return new Response(`${JSON.stringify(event)}\n`, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// 주민 말로 풀어 둔 문장과 고정 질문이 모두 있는 규칙만 받는다.
const RULE_IDS = Object.keys(RULE_WHEN_PLAIN).filter((id) => id in FIXED_QUESTIONS) as RuleId[];

// ── kind 2: 걸린 뒤 질문(9장). 규칙 판정은 학생 화면의 lib/rules.ts가 이미 했고, 여기서는 말투만 바꾼다 ──
async function ruleQuestion(request: Request, body: Record<string, unknown>) {
  const resident = typeof body.residentId === "string" ? RESIDENT_BY_ID[body.residentId] : undefined;
  if (!resident) return jsonError(400, "요청을 읽지 못했어요.");
  const isTerrain = body.ruleId === "T8";
  if (!isTerrain && !isFacilityId(body.facilityId)) return jsonError(400, "요청을 읽지 못했어요.");
  if (isTerrain && body.from !== "F" && body.from !== "M") return jsonError(400, "요청을 읽지 못했어요.");
  const facilityName = isFacilityId(body.facilityId) ? FACILITY_BY_ID[body.facilityId].name : "";

  let when: string;
  let fixed: string;
  let lead: string | undefined;
  if (isTerrain) {
    const from = body.from as ClearableKind;
    when = RULE_WHEN_PLAIN.T8;
    fixed = T8_QUESTIONS[from];
    lead = from === "F" ? "방금 학생 모둠이 숲의 나무를 베어 땅을 골랐습니다." : "방금 학생 모둠이 산을 깎아 땅을 골랐습니다.";
  } else if (typeof body.ruleId === "string" && RULE_IDS.includes(body.ruleId as RuleId)) {
    const ruleId = body.ruleId as RuleId;
    when = RULE_WHEN_PLAIN[ruleId];
    fixed = FIXED_QUESTIONS[ruleId];
  } else {
    const r = body.request as Record<string, unknown> | undefined;
    const ok =
      r &&
      isFacilityId(r.facilityId) &&
      (r.relation === "within" || r.relation === "beyond") &&
      Number.isInteger(r.distance) &&
      (r.distance as number) >= 1 &&
      (r.distance as number) <= 6;
    if (!ok) return jsonError(400, "요청을 읽지 못했어요.");
    when = requestWhenText({ facilityId: r.facilityId as NotebookRequest["facilityId"], relation: r.relation as NotebookRequest["relation"], distance: r.distance as number });
    fixed = FIXED_QUESTIONS.request;
  }

  // 인물 자료가 없는 주민(gimpo 밖)은 AI 없이 고정 질문만 한다.
  const profile = getResidentProfile(resident.id);
  if (!profile) return doneResponse(fixed, true);
  const terrain = TERRAINS[profile.terrain as TerrainId];
  const system = ruleQuestionPrompt(profile, terrain, knowledgeForKind(2), facilityName, when, fixed, lead);
  const text = await askOnce(request, system, RULE_QUESTION_INPUT);
  return text ? doneResponse(text, false) : doneResponse(fixed, true);
}

// ── kind 3: 주민에게 보여 주기(9장). 지도는 서버가 DB에서 읽어 글로 바꾼다. 모둠마다 1분에 1번 ──
type ShowRecord = { at: string; residentId: string; text: string; fallback: boolean };
type ResidentShows = { lastAt: string | null; used: Record<string, string[]>; log: ShowRecord[] };

function readShows(value: unknown): ResidentShows {
  const v = (value && typeof value === "object" ? value : {}) as Partial<ResidentShows>;
  return {
    lastAt: typeof v.lastAt === "string" ? v.lastAt : null,
    used: v.used && typeof v.used === "object" ? v.used : {},
    log: Array.isArray(v.log) ? v.log.slice(-20) : [],
  };
}

async function saveShows(groupId: string, shows: ResidentShows) {
  const { error } = await db().rpc("merge_group_state", { p_group: groupId, p_patch: { residentShows: shows } });
  if (error) console.error("residentShows save failed");
}

async function showCity(request: Request, body: Record<string, unknown>) {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group } = ctx;
  if (group.open_stage !== 3) return jsonError(403, "선생님이 3단계를 열면 쓸 수 있어요.");
  if (group.read_only) return jsonError(403, "이 모둠은 읽기만 할 수 있어요.");

  const terrainId = group.terrain_id as TerrainId;
  const profile = typeof body.residentId === "string" ? getResidentProfile(body.residentId) : undefined;
  if (!profile || profile.terrain !== terrainId) return jsonError(404, "이 주민에게는 아직 보여 줄 수 없어요.");

  const state = (group.state ?? {}) as Record<string, unknown>;
  const shows = readShows(state.residentShows);
  const now = Date.now();
  const wait = showWaitSeconds(shows.lastAt, now);
  if (wait > 0) return jsonError(429, `주민에게 보여 주기는 1분에 한 번 할 수 있어요. ${wait}초 뒤에 다시 눌러 보세요.`);
  // 먼저 시각을 적어 두어 같은 모둠이 겹쳐 누르는 것을 줄인다.
  shows.lastAt = new Date(now).toISOString();
  await saveShows(group.id, shows);

  const { data, error } = await db().from("placements").select("id, facility_id, x, y").eq("group_id", group.id);
  if (error) return jsonError(500, "배치를 읽지 못했어요.");
  const facilities = (data ?? [])
    .filter((p) => isFacilityId(p.facility_id))
    .map((p) => ({ id: String(p.id), type: p.facility_id as NotebookRequest["facilityId"], x: p.x as number, y: p.y as number }));
  const requests = Array.isArray(state.requests) ? (state.requests as NotebookRequest[]) : exampleRequests(terrainId);
  const landuse = (state.landuse && typeof state.landuse === "object" ? state.landuse : {}) as Landuse;
  const residents = getResidents(terrainId);
  const names = Object.fromEntries(residents.map((r) => [r.id, r.name]));
  const terrainEdits = (state.terrainEdits && typeof state.terrainEdits === "object" ? state.terrainEdits : {}) as TerrainEdits;
  const city = cityText(
    {
      grid: applyTerrainEdits(getTerrainGrid(terrainId), terrainEdits),
      terrainEdits,
      landuse,
      facilities,
      requests: requests.filter((r) => isFacilityId(r?.facilityId)),
      residents,
    },
    profile.id,
    names,
  );

  const others = residents.map((r) => getResidentProfile(r.id)).filter((p): p is ResidentProfile => !!p && p.id !== profile.id);
  const system = showCityPrompt(profile, TERRAINS[terrainId], knowledgeForKind(3), city, others);
  const answer = await askOnce(request, system, SHOW_CITY_INPUT);
  const used = shows.used[profile.id] ?? [];
  const text = answer ?? pickFixedQuestion(profile.fixedQuestions, used);
  if (!answer) shows.used[profile.id] = [...used, text];
  shows.log = [...shows.log, { at: shows.lastAt, residentId: profile.id, text, fallback: !answer }].slice(-20);
  await saveShows(group.id, shows);
  return doneResponse(text, !answer, { residentId: profile.id });
}

// ── kind 4: 1단계 주민 조사에서 학생이 직접 묻는 말(14장 1-0). 선택지 대화(survey-dialogue.json)와 함께 쓴다 ──
// 키가 없거나 실패하거나 8초를 넘기면 가장 비슷한 선택지 답이나 기본 답으로 대신한다. 모둠마다 20번까지, 4초에 한 번.
async function surveyAsk(request: Request, body: Record<string, unknown>) {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const { group } = ctx;
  if (group.open_stage !== 1) return jsonError(403, "지금은 주민 조사를 할 수 없어요.");
  if (group.read_only) return jsonError(403, "이 모둠은 읽기만 할 수 있어요.");

  const terrainId = group.terrain_id as TerrainId;
  const residentId = typeof body.residentId === "string" ? body.residentId : "";
  const resident = getSurveyResidents(terrainId).find((r) => r.residentId === residentId);
  const dialogue = resident ? getSurveyDialogue(terrainId, residentId) : undefined;
  if (!resident || !dialogue) return jsonError(404, "이 주민에게는 아직 직접 물어볼 수 없어요.");
  if (resident.seat > surveyStepOf(group)) return jsonError(403, "아직 만나지 않은 주민이에요.");

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) return jsonError(400, "질문을 써 주세요.");
  if (question.length > SURVEY_ASK_MAX_LENGTH) return jsonError(400, `질문은 ${SURVEY_ASK_MAX_LENGTH}자까지 쓸 수 있어요.`);
  if (looksLikePersonalNumber(question)) return jsonError(422, PERSONAL_INFO_MESSAGE);
  const history = parseHistory(body.history);
  if (!history) return jsonError(400, "요청을 읽지 못했어요.");

  const fixed = closestAnswer(question, dialogue);
  if (!isLlmConfigured()) return doneResponse(fixed.text, true);

  const usage = readAskUsage(((group.state ?? {}) as Record<string, unknown>).surveyAsk);
  const limit = checkAskLimit(usage, Date.now());
  if (!limit.ok) return jsonError(429, limit.message);
  // 먼저 적어 두어 겹쳐 누르는 것을 줄인다.
  const used = { count: usage.count + 1, lastAt: new Date().toISOString() };
  const { error } = await db().rpc("merge_group_state", { p_group: group.id, p_patch: { surveyAsk: used } });
  if (error) console.error("surveyAsk save failed");

  const system = surveyTalkPrompt(resident, dialogue, TERRAINS[terrainId]);
  const answer = await askOnce(request, system, surveyTalkInput(resident.name, history, question), checkSurveyAnswer);
  return answer ? doneResponse(answer, false) : doneResponse(fixed.text, true);
}
