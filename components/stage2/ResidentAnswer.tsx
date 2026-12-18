"use client";

import { useState } from "react";
import type { InterviewMessage, Verdict } from "@/lib/store";

export const VERDICT_LABEL: Record<Verdict, string> = {
  correct: "맞음",
  wrong: "틀림",
  unsure: "확인 필요",
};

const VERDICT_ORDER: Verdict[] = ["correct", "wrong", "unsure"];

type Props = {
  message: InterviewMessage;
  residentName: string;
  onVerdict: (kind: Verdict, basis: string) => void;
  onReport: () => void;
  onMakeRequest: () => void;
};

// 주민의 답 한 개와 그 아래 판정 칸(DESIGN.md 9장 kind 1).
// 판정에는 근거 한 줄이 있어야 하고, 맞음으로 판정한 답에만 '부탁으로 받기'가 생긴다.
export default function ResidentAnswer({ message, residentName, onVerdict, onReport, onMakeRequest }: Props) {
  const [choosing, setChoosing] = useState<Verdict | null>(null);
  const [basis, setBasis] = useState("");
  const [editing, setEditing] = useState(false);
  const verdict = message.verdict;
  const showForm = !message.reported && (!verdict || editing);

  function save() {
    if (!choosing || !basis.trim()) return;
    onVerdict(choosing, basis.trim());
    setEditing(false);
    setChoosing(null);
  }

  return (
    <li className={`flex flex-col gap-2 border-l-4 border-white pl-3 ${message.reported ? "opacity-40" : ""}`}>
      <p className="text-sm text-neutral-300">
        {residentName}
        {message.fallback && <span className="ml-2 border border-neutral-400 px-1 text-xs">준비된 답</span>}
      </p>
      <p className="text-lg leading-relaxed">{message.text}</p>

      {message.reported ? (
        <p className="text-sm text-neutral-300">신고했어요. 이 답으로는 판정하거나 부탁을 받을 수 없어요.</p>
      ) : (
        <>
          {verdict && !editing && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="border-2 border-white bg-white px-2 py-0.5 font-bold text-black">
                {VERDICT_LABEL[verdict.kind]}
              </span>
              <span className="text-neutral-200">근거: {verdict.basis}</span>
              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                  setChoosing(verdict.kind);
                  setBasis(verdict.basis);
                }}
                className="text-neutral-300 underline"
              >
                다시 판정
              </button>
            </div>
          )}

          {showForm && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2" role="group" aria-label="판정">
                {VERDICT_ORDER.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setChoosing(v)}
                    aria-pressed={choosing === v}
                    className={`border-2 border-white px-3 py-1.5 font-bold ${
                      choosing === v ? "bg-white text-black" : "bg-black text-white"
                    }`}
                  >
                    {VERDICT_LABEL[v]}
                  </button>
                ))}
              </div>
              {choosing && (
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    save();
                  }}
                >
                  <label className="sr-only" htmlFor={`basis-${message.id}`}>
                    판정 근거 한 줄
                  </label>
                  <input
                    id={`basis-${message.id}`}
                    value={basis}
                    onChange={(e) => setBasis(e.target.value)}
                    maxLength={120}
                    placeholder="카드의 어떤 자료와 견주어 보았나요?"
                    className="min-w-0 flex-1 border-2 border-white bg-black px-3 py-1.5 text-white placeholder:text-neutral-400"
                  />
                  <button
                    type="submit"
                    disabled={!basis.trim()}
                    className="border-2 border-white bg-white px-3 py-1.5 font-bold text-black disabled:opacity-40"
                  >
                    판정하기
                  </button>
                  {!basis.trim() && <p className="w-full text-sm text-neutral-300">근거를 한 줄 써야 판정돼요.</p>}
                </form>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {verdict?.kind === "correct" && !editing && (
              <button
                type="button"
                onClick={onMakeRequest}
                className="border-2 border-yellow-300 bg-yellow-300 px-3 py-1.5 font-bold text-black"
              >
                부탁으로 받기
              </button>
            )}
            <button type="button" onClick={onReport} className="ml-auto text-sm text-neutral-300 underline">
              이상한 답 신고
            </button>
          </div>
        </>
      )}
    </li>
  );
}
