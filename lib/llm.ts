// LLM 호출은 이 파일에만 둔다. 모델 이름과 키는 환경변수에서만 읽는다.
// 기본은 Gemini Interactions API(@google/genai). GEMINI_BASE_URL이 있으면 Google 형식 프록시의
// streamGenerateContent(SSE)를 fetch로 직접 부른다.
import { GoogleGenAI } from "@google/genai";

export class LlmUnavailableError extends Error {
  constructor() {
    super("LLM is not configured");
  }
}

function readConfig(): { apiKey: string; model: string; baseUrl?: string } | null {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) return null;
  const baseUrl = process.env.GEMINI_BASE_URL?.trim().replace(/\/+$/, "") || undefined;
  return { apiKey, model, baseUrl };
}

async function* streamViaProxy(
  config: { apiKey: string; model: string; baseUrl: string },
  options: { system: string; input: string; signal: AbortSignal; maxOutputTokens?: number },
): AsyncGenerator<string> {
  const url = `${config.baseUrl}/v1beta/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse`;
  const res = await fetch(url, {
    method: "POST",
    // 프록시마다 받는 인증 방식이 달라 두 헤더를 함께 보낸다. 키는 로그에 남기지 않는다.
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": config.apiKey,
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: options.system }] },
      contents: [{ role: "user", parts: [{ text: options.input }] }],
      generationConfig: { maxOutputTokens: options.maxOutputTokens ?? 1024 },
    }),
    signal: options.signal,
  });
  if (!res.ok || !res.body) throw new Error(`LLM request failed: ${res.status}`);

  const decoder = new TextDecoder();
  let buffer = "";
  const readLine = (line: string): string => {
    if (!line.startsWith("data:")) return "";
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return "";
    const json = JSON.parse(data) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    return (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  };

  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const text = readLine(line);
      if (text) yield text;
    }
  }
  const last = readLine(buffer + decoder.decode());
  if (last) yield last;
}

export function isLlmConfigured(): boolean {
  return readConfig() !== null;
}

// 글 조각을 하나씩 내놓는다. 실패하면 예외를 던지고, 고정 문장으로 넘어가는 일은 부르는 쪽이 한다.
export async function* streamText(options: {
  system: string;
  input: string;
  signal: AbortSignal;
  maxOutputTokens?: number;
}): AsyncGenerator<string> {
  const config = readConfig();
  if (!config) throw new LlmUnavailableError();

  if (config.baseUrl) {
    yield* streamViaProxy({ ...config, baseUrl: config.baseUrl }, options);
    return;
  }

  const ai = new GoogleGenAI({ apiKey: config.apiKey });
  const stream = await ai.interactions.create(
    {
      model: config.model,
      input: options.input,
      system_instruction: options.system,
      generation_config: { max_output_tokens: options.maxOutputTokens ?? 1024 },
      store: false,
      stream: true,
    },
    { signal: options.signal, maxRetries: 0 },
  );

  for await (const event of stream) {
    if (event.event_type === "step.delta" && event.delta.type === "text") {
      yield event.delta.text;
    }
  }
}
