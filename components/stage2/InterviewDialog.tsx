"use client";

import { useEffect, useRef, useState } from "react";
import ResidentPortrait from "@/components/ResidentPortrait";
import ResidentAnswer from "@/components/stage2/ResidentAnswer";
import { CONNECTION_FALLBACK_ANSWER, historyFor, MAX_QUESTION_LENGTH, type ResidentStreamEvent } from "@/lib/interview";
import type { InterviewMessage, Verdict } from "@/lib/store";

export type DialogResident = {
  id: string;
  name: string;
  intro: string;
  portrait: string | null;
  exampleQuestions: string[];
};

type Props = {
  resident: DialogResident;
  messages: InterviewMessage[];
  onAnswered: (question: string, answer: string, fallback: boolean) => void;
  onVerdict: (messageId: string, kind: Verdict, basis: string) => void;
  onReport: (messageId: string) => void;
  onMakeRequest: (message: InterviewMessage) => void;
  onClose: () => void;
};

const NETWORK_ERROR = "연결이 끊겼어요. 다시 눌러 보세요.";
const TYPE_DELAY_MS = 25;

// 2단계 인터뷰 대화창(DESIGN.md 14장). 주민의 답은 글자가 오는 대로 보여 준다.
export default function InterviewDialog({
  resident,
  messages,
  onAnswered,
  onVerdict,
  onReport,
  onMakeRequest,
  onClose,
}: Props) {
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [streaming, setStreaming] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const mine = messages.filter((m) => m.residentId === resident.id);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [mine.length, streaming]);

  async function ask(text: string) {
    const q = text.trim();
    if (!q || asking) return;
    setError(null);
    setAsking(q);
    setStreaming("");
    try {
      const res = await fetch("/api/resident", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: 1, residentId: resident.id, question: q, history: historyFor(messages, resident.id) }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? NETWORK_ERROR);
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let answer: { text: string; fallback: boolean } | null = null;
      try {
        while (!answer) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            const event = JSON.parse(line) as ResidentStreamEvent;
            if (event.type === "done" && event.text) answer = { text: event.text, fallback: event.fallback };
          }
        }
      } catch {
        answer = null;
      }
      // 읽지 못했거나 끊겼으면 고정 문장으로 대화를 잇는다.
      const final = answer ?? { text: CONNECTION_FALLBACK_ANSWER, fallback: true };
      // 서버가 검사를 마친 글만 한 자씩 찍어 보여 준다.
      const chars = Array.from(final.text);
      for (let i = 1; i <= chars.length; i++) {
        if (!alive.current) return;
        setStreaming(chars.slice(0, i).join(""));
        await new Promise((r) => setTimeout(r, TYPE_DELAY_MS));
      }
      if (!alive.current) return;
      onAnswered(q, final.text, final.fallback);
      setQuestion("");
    } catch {
      if (!alive.current) return;
      onAnswered(q, CONNECTION_FALLBACK_ANSWER, true);
      setQuestion("");
    } finally {
      setAsking(null);
      setStreaming("");
    }
  }

  return (
    <section
      role="dialog"
      aria-label={`${resident.name}와 인터뷰`}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-5xl p-3"
    >
      <div className="flex max-h-[75vh] flex-col gap-3 border-2 border-white bg-black p-4 text-white shadow-2xl">
        <header className="flex items-center gap-3">
          <ResidentPortrait
            residentId={resident.id}
            portrait={resident.portrait ?? undefined}
            name={resident.name}
            className="h-40 w-40 shrink-0 border-2 border-white text-base"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-lg">{resident.name}</strong>
              <span className="border border-white px-1.5 text-xs">가상 인물</span>
            </div>
            <p className="text-sm text-neutral-300">{resident.intro}</p>
          </div>
          <button type="button" onClick={onClose} className="self-start px-2 text-sm text-neutral-300 underline">
            닫기
          </button>
        </header>

        <div ref={listRef} className="min-h-24 flex-1 overflow-y-auto pr-1">
          {mine.length === 0 && !asking && (
            <p className="text-neutral-300">궁금한 것을 물어보세요. 주민의 답이 맞는지는 카드의 자료와 견주어 판정해요.</p>
          )}
          <ol className="flex flex-col gap-4">
            {mine.map((m) =>
              m.role === "student" ? (
                <li key={m.id} className="self-end bg-neutral-800 px-3 py-2">
                  <span className="sr-only">우리 모둠: </span>
                  {m.text}
                </li>
              ) : (
                <ResidentAnswer
                  key={m.id}
                  message={m}
                  residentName={resident.name}
                  onVerdict={(kind, basis) => onVerdict(m.id, kind, basis)}
                  onReport={() => onReport(m.id)}
                  onMakeRequest={() => onMakeRequest(m)}
                />
              ),
            )}
            {asking && (
              <>
                <li className="self-end bg-neutral-800 px-3 py-2">{asking}</li>
                <li className="border-l-4 border-white pl-3 text-lg leading-relaxed" aria-live="polite">
                  {streaming || <span className="animate-pulse text-neutral-400">생각하는 중…</span>}
                </li>
              </>
            )}
          </ol>
        </div>

        <form
          className="flex flex-col gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          <div className="flex gap-2">
            <label htmlFor="interview-question" className="sr-only">
              질문
            </label>
            <textarea
              id="interview-question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={MAX_QUESTION_LENGTH}
              rows={2}
              placeholder="궁금한 것을 자유롭게 써 보세요. 대답을 듣고 이어서 또 물어봐요."
              className="min-w-0 flex-1 resize-none border-2 border-white bg-black px-3 py-2 text-white placeholder:text-neutral-400"
            />
            <button
              type="submit"
              disabled={!question.trim() || !!asking}
              className="border-2 border-white bg-white px-4 font-bold text-black disabled:opacity-40"
            >
              묻기
            </button>
          </div>
          <div className="flex justify-between text-xs text-neutral-400">
            <span role="alert" className="font-bold text-yellow-300">
              {error ?? ""}
            </span>
            <span>
              {question.length}/{MAX_QUESTION_LENGTH}
            </span>
          </div>
        </form>

        {resident.exampleQuestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-xs" role="group" aria-label="예시 질문">
            <span className="text-neutral-400">이렇게 물어볼 수도 있어요:</span>
            {resident.exampleQuestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={!!asking}
                onClick={() => setQuestion(q)}
                className="border border-neutral-600 px-1.5 py-0.5 text-left text-neutral-300 disabled:opacity-40"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
