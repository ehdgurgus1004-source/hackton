// 1단계 주민 조사의 선택지 대화(DESIGN.md 14장 1-0). 자료는 data/prepared/survey-dialogue.json 하나만 읽는다.
// 서버 라우트와 학생 화면이 함께 쓰는 순수 함수다. 규칙을 판정하지 않고, 주민의 답을 고르기만 한다.
import dialogue from "@/data/prepared/survey-dialogue.json";
import type { SurveyExpression } from "@/data/survey";
import type { TerrainId } from "@/data/terrains";

export type DialogueChoice = {
  ask: string;
  answer: string;
  expr: SurveyExpression;
  keywords: string[];
  next?: DialogueChoice[];
};

export type ResidentDialogue = {
  fallback: { expr: SurveyExpression; text: string };
  choices: DialogueChoice[];
};

type DialogueFile = { terrains: Partial<Record<TerrainId, { residents: Record<string, ResidentDialogue> }>> };

const data = dialogue as unknown as DialogueFile;

// 자료가 없는 땅과 주민은 undefined. 그때 화면은 지금처럼 대사만 보여 준다.
export function getSurveyDialogue(terrainId: string, residentId: string): ResidentDialogue | undefined {
  return data.terrains[terrainId as TerrainId]?.residents[residentId];
}

export function allChoices(choices: DialogueChoice[]): DialogueChoice[] {
  return choices.flatMap((c) => [c, ...allChoices(c.next ?? [])]);
}

function normalize(text: string): string {
  return text.replace(/[\s.,!?~…·'"“”‘’()]/g, "");
}

// 학생이 직접 쓴 질문과 가장 비슷한 선택지의 답. 낱말이 길게 겹칠수록 비슷하다고 본다. 겹치는 것이 없으면 기본 답.
export function closestAnswer(question: string, d: ResidentDialogue): { expr: SurveyExpression; text: string } {
  const q = normalize(question);
  let best: DialogueChoice | null = null;
  let bestScore = 0;
  for (const c of allChoices(d.choices)) {
    const score = c.keywords.reduce((sum, k) => (q.includes(normalize(k)) ? sum + normalize(k).length : sum), 0);
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best ? { expr: best.expr, text: best.answer } : d.fallback;
}

// ── 직접 묻기 한도(비용 보호) ─────────────────────────────────
export const SURVEY_ASK_MAX_LENGTH = 120;
export const SURVEY_ASK_LIMIT = 60;
export const SURVEY_ASK_GAP_MS = 4000;

export type SurveyAskUsage = { count: number; lastAt: string | null };

export function readAskUsage(value: unknown): SurveyAskUsage {
  const v = (value && typeof value === "object" ? value : {}) as Partial<SurveyAskUsage>;
  return {
    count: typeof v.count === "number" && v.count >= 0 ? Math.floor(v.count) : 0,
    lastAt: typeof v.lastAt === "string" ? v.lastAt : null,
  };
}

export type AskLimitCheck = { ok: true } | { ok: false; message: string };

// 모둠마다 60번까지, 한 번 묻고 4초 뒤에 다음 질문을 보낼 수 있다.
export function checkAskLimit(usage: SurveyAskUsage, now: number): AskLimitCheck {
  if (usage.count >= SURVEY_ASK_LIMIT) {
    return { ok: false, message: `직접 묻기는 모둠마다 ${SURVEY_ASK_LIMIT}번까지 할 수 있어요. 이제는 아래 질문을 골라 이어 가세요.` };
  }
  const last = usage.lastAt ? Date.parse(usage.lastAt) : NaN;
  if (Number.isFinite(last) && now - last < SURVEY_ASK_GAP_MS) {
    return { ok: false, message: "조금 있다가 다시 물어봐 주세요." };
  }
  return { ok: true };
}

// ── 대화 기록(모둠 state의 surveyTalks) ───────────────────────
export type TalkEntry = { role: "student" | "resident"; text: string };
export type SurveyTalks = Record<string, TalkEntry[]>;

export const TALK_ENTRY_MAX = 40;
export const TALK_TEXT_MAX = 300;

// 주민 id마다 최근 40줄까지. 모양이 이상하면 null.
export function parseSurveyTalks(value: unknown): SurveyTalks | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: SurveyTalks = {};
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 8) return null;
  for (const [id, list] of entries) {
    if (!/^[a-z-]{1,40}$/.test(id) || !Array.isArray(list) || list.length > TALK_ENTRY_MAX) return null;
    const clean: TalkEntry[] = [];
    for (const item of list) {
      if (!item || typeof item !== "object") return null;
      const { role, text } = item as Record<string, unknown>;
      if ((role !== "student" && role !== "resident") || typeof text !== "string" || text.length > TALK_TEXT_MAX) return null;
      clean.push({ role, text });
    }
    out[id] = clean;
  }
  return out;
}

// 화면에 있는 기록과 서버 기록 가운데 더 긴 쪽을 쓴다. 폴링이 방금 한 대화를 지우지 않게 한다.
export function mergeTalks(local: SurveyTalks, server: SurveyTalks): SurveyTalks {
  const out: SurveyTalks = { ...server };
  for (const [id, list] of Object.entries(local)) {
    if (list.length >= (out[id]?.length ?? 0)) out[id] = list;
  }
  return out;
}

export function appendTalk(list: TalkEntry[], ...entries: TalkEntry[]): TalkEntry[] {
  return [...list, ...entries].slice(-TALK_ENTRY_MAX);
}
