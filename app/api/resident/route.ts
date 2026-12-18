// POST /api/resident — AI 주민(DESIGN.md 9장). 지금은 kind 1(인터뷰)만 받는다.
// kind 2·3은 15장 4단계, kind 0은 5단계에서 붙인다.
import { TERRAINS, type TerrainId } from "@/data/terrains";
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
import { interviewPrompt, type HistoryMessage } from "@/lib/prompts";
import { getResidentProfile } from "@/lib/residentProfiles";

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

// 아직 보내지 않은 꼬리가 "[역할밖]"의 앞부분일 수 있으면 그 부분은 잠시 붙잡아 둔다.
function safePrefix(text: string): string {
  const open = text.lastIndexOf("[");
  if (open >= 0 && OUT_OF_ROLE_MARK.startsWith(text.slice(open))) return text.slice(0, open);
  return text;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  if (!body || typeof body !== "object") return jsonError(400, "요청을 읽지 못했어요.");

  if (body.kind !== 1) return jsonError(400, "아직 준비되지 않은 기능이에요.");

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
      let sent = "";
      let gotFirst = false;
      try {
        const system = interviewPrompt(profile, terrain, knowledgeForKind(1), history);
        for await (const chunk of streamText({ system, input: question, signal: abort.signal })) {
          if (!chunk) continue;
          if (!gotFirst) {
            gotFirst = true;
            clearTimeout(firstTimer);
          }
          raw += chunk;
          if (raw.includes(OUT_OF_ROLE_MARK)) break;

          const trimmed = trimAnswer(raw);
          const safe = safePrefix(trimmed);
          if (safe.startsWith(sent) && safe.length > sent.length) {
            send({ type: "delta", text: safe.slice(sent.length) });
            sent = safe;
          }
          // 3문장이나 200자를 넘었으면 더 받지 않는다.
          if (trimmed.length < raw.replace(/\s+/g, " ").trim().length) break;
        }

        const final = finalizeAnswer(raw);
        if (!gotFirst || !final.text) throw new Error("empty answer");
        send({ type: "done", text: final.text, fallback: false });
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
