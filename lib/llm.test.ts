import { afterEach, describe, expect, it, vi } from "vitest";
import { streamText } from "./llm";

function sse(parts: string[]): Response {
  const body = parts
    .map((t) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\r\n\r\n`)
    .join("");
  return new Response(body, { status: 200 });
}

describe("streamText (GEMINI_BASE_URL)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("프록시 주소로 SSE를 불러 글 조각을 내놓는다", async () => {
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubEnv("GEMINI_MODEL", "m");
    vi.stubEnv("GEMINI_BASE_URL", "https://proxy.example/google/");
    const fetchMock = vi.fn().mockResolvedValue(sse(["안녕", "하세요"]));
    vi.stubGlobal("fetch", fetchMock);

    const out: string[] = [];
    for await (const t of streamText({ system: "s", input: "i", signal: new AbortController().signal })) out.push(t);

    expect(out).toEqual(["안녕", "하세요"]);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://proxy.example/google/v1beta/models/m:streamGenerateContent?alt=sse",
    );
  });

  it("응답이 실패하면 예외를 던진다", async () => {
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubEnv("GEMINI_MODEL", "m");
    vi.stubEnv("GEMINI_BASE_URL", "https://proxy.example/google");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 404 })));

    const run = async () => {
      for await (const _ of streamText({ system: "s", input: "i", signal: new AbortController().signal })) void _;
    };
    await expect(run()).rejects.toThrow();
  });
});
