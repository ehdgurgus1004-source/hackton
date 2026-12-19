// 최종 점검의 '주민 말 점검'(14장 3단계). 부탁으로 받은 주민 답을 모아 맞음/틀림/확인 필요를 고른다.
import type { NotebookRequest } from "@/lib/rules";
import type { Verdict } from "@/lib/store";

export const VERDICTS: Verdict[] = ["correct", "wrong", "unsure"];
export const MAX_VERDICT_BASIS = 120;

type Message = {
  id: string;
  residentId: string;
  role: "student" | "resident";
  text: string;
  reported?: boolean;
  verdict?: { kind: Verdict; basis: string };
};

export type FinalCheckItem<M extends Message> = { message: M | null; requests: NotebookRequest[] };

// 부탁마다 출처가 된 답(sourceMessageId)을 찾는다. 출처가 적혀 있지 않은 예전 부탁은 그 주민의 마지막 답을 쓴다.
// 이어진 답이 없으면 message가 null이고 부탁만 보여 준다. 같은 답에서 받은 부탁은 한 묶음으로 둔다.
export function finalCheckItems<M extends Message>(interview: M[], requests: NotebookRequest[]): FinalCheckItem<M>[] {
  const answers = interview.filter((m) => m.role === "resident" && !m.reported);
  const items: FinalCheckItem<M>[] = [];
  const byMessage = new Map<string, FinalCheckItem<M>>();
  for (const r of requests) {
    const linked = r.sourceMessageId ? answers.find((m) => m.id === r.sourceMessageId) : undefined;
    const message = linked ?? (r.sourceMessageId ? undefined : answers.filter((m) => m.residentId === r.residentId).pop());
    if (!message) {
      items.push({ message: null, requests: [r] });
      continue;
    }
    const found = byMessage.get(message.id);
    if (found) found.requests.push(r);
    else {
      const item = { message, requests: [r] };
      byMessage.set(message.id, item);
      items.push(item);
    }
  }
  return items;
}

// 인터뷰 기록 한 줄을 바꾼다. 2단계(신고)와 최종 점검(판정)이 함께 쓴다.
export function updateInterviewMessage<M extends { id: string }>(interview: M[], id: string, patch: Partial<M>): M[] {
  return interview.map((m) => (m.id === id ? { ...m, ...patch } : m));
}

function isVerdict(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  const v = value as { kind?: unknown; basis?: unknown };
  return (
    VERDICTS.includes(v.kind as Verdict) &&
    typeof v.basis === "string" &&
    v.basis.trim().length > 0 &&
    v.basis.length <= MAX_VERDICT_BASIS
  );
}

// 3단계에서 interview를 저장할 때: 판정(verdict)만 바뀌었는지 본다. 줄 수, 순서, 다른 칸은 그대로여야 한다.
export function isVerdictOnlyChange(stored: unknown, next: unknown): boolean {
  if (!Array.isArray(next)) return false;
  const before = Array.isArray(stored) ? stored : [];
  if (before.length !== next.length) return false;
  return next.every((item, i) => {
    const old = before[i];
    if (!item || typeof item !== "object" || !old || typeof old !== "object") return false;
    const a = old as Record<string, unknown>;
    const b = item as Record<string, unknown>;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      if (k === "verdict") continue;
      if (a[k] !== b[k]) return false;
    }
    return JSON.stringify(a.verdict) === JSON.stringify(b.verdict) || isVerdict(b.verdict);
  });
}
