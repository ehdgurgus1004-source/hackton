"use client";

import { useState } from "react";
import { RECORDER_NAME, MAX_TEXT_LENGTH, USED_BUTTON_LABEL, type RecorderTurn } from "@/lib/social";

type Props = {
  buttonLabel: string;
  turn: RecorderTurn | undefined;
  waiting: boolean;
  disabledReason: string | null;
  decisionLabels: { fix: string; keep: string };
  onAsk: () => void;
  onAnswer: (answer: string) => void;
  onDecide: (decision: "fix" | "keep") => void;
};

// 마을 기록원 되묻기 한 번: 단추, 질문, 답 쓰기, 고칠지 정하기.
export default function RecorderBox({ buttonLabel, turn, waiting, disabledReason, decisionLabels, onAsk, onAnswer, onDecide }: Props) {
  const [message, setMessage] = useState<string | null>(null);

  function ask() {
    if (disabledReason) {
      setMessage(disabledReason);
      return;
    }
    setMessage(null);
    onAsk();
  }

  function decide(decision: "fix" | "keep") {
    if (!turn?.answer.trim()) {
      setMessage("기록원의 질문에 먼저 한 줄 이상 답해 주세요.");
      return;
    }
    setMessage(null);
    onDecide(decision);
  }

  return (
    <section className="flex flex-col gap-2 border-2 border-neutral-900 bg-white p-3">
      <button
        type="button"
        onClick={ask}
        disabled={Boolean(turn) || waiting}
        className="border-2 border-neutral-900 bg-amber-200 px-3 py-2 font-bold disabled:bg-neutral-200 disabled:text-neutral-600"
      >
        {turn ? USED_BUTTON_LABEL : buttonLabel}
      </button>

      {waiting && <p className="text-sm text-neutral-600">기록원이 읽고 있어요…</p>}

      {turn && !waiting && (
        <>
          <p className="text-sm font-bold">📜 {RECORDER_NAME} (가상 인물)</p>
          <p className="border-l-4 border-amber-500 bg-amber-50 px-2 py-1.5">{turn.question}</p>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold">우리 모둠의 답</span>
            <textarea
              value={turn.answer}
              maxLength={MAX_TEXT_LENGTH}
              rows={2}
              disabled={waiting}
              onChange={(e) => onAnswer(e.target.value)}
              className="border-2 border-neutral-500 p-2"
            />
          </label>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="고칠지 정하기">
            {(["fix", "keep"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={turn.decision === d}
                disabled={waiting}
                onClick={() => decide(d)}
                className={`border-2 border-neutral-900 px-2 py-1.5 ${turn.decision === d ? "bg-neutral-900 text-white" : "bg-white"}`}
              >
                {decisionLabels[d]}
              </button>
            ))}
          </div>
        </>
      )}

      {message && (
        <p role="alert" className="text-sm font-bold text-red-700">
          {message}
        </p>
      )}
    </section>
  );
}
