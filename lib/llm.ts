// LLM 호출은 이 파일에만 둔다. 모델 이름과 키는 환경변수에서만 읽는다.
// Gemini Interactions API(@google/genai)의 공식 스트리밍 예시를 따른다.
import { GoogleGenAI } from "@google/genai";

export class LlmUnavailableError extends Error {
  constructor() {
    super("LLM is not configured");
  }
}

function readConfig(): { apiKey: string; model: string } | null {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) return null;
  return { apiKey, model };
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
