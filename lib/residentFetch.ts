// 학생 화면에서 /api/resident의 kind 2·3을 부른다. 서버는 검사를 마친 글을 done 한 줄로 보낸다.
// 연결이 끊기거나 읽지 못하면 { ok: false }를 돌려주고, 부른 쪽이 고정 문장을 그대로 둔다.
export type AskResult = { ok: true; text: string; fallback: boolean; aiOff?: boolean } | { ok: false; error: string; network?: boolean; choicesOnly?: boolean };

const CLIENT_TIMEOUT_MS = 30_000;

export async function askResident(body: Record<string, unknown>): Promise<AskResult> {
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), CLIENT_TIMEOUT_MS);
  try {
    const res = await fetch("/api/resident", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: abort.signal,
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string; choicesOnly?: unknown };
      return { ok: false, error: data.error ?? "주민에게 닿지 못했어요.", choicesOnly: data.choicesOnly === true };
    }
    const lines = (await res.text()).split("\n").filter(Boolean);
    for (const line of lines.reverse()) {
      const event = JSON.parse(line) as { type?: string; text?: unknown; fallback?: unknown; aiOff?: unknown };
      if (event.type === "done" && typeof event.text === "string" && event.text) {
        return { ok: true, text: event.text, fallback: event.fallback === true, aiOff: event.aiOff === true };
      }
    }
    return { ok: false, error: "주민의 말을 읽지 못했어요." };
  } catch {
    return { ok: false, error: "주민에게 닿지 못했어요. 인터넷을 확인해 주세요.", network: true };
  } finally {
    window.clearTimeout(timer);
  }
}
