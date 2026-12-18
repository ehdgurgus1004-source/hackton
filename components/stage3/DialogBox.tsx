"use client";

import { useEffect, useState } from "react";
import { FACILITY_BY_ID } from "@/data/facilities";
import type { Resident } from "@/data/residents";
import { HAND_RAISE_TEXT, type PendingQuestion } from "@/lib/stage3";
import { CLEARED_NAME } from "@/lib/terrainEdit";

type Props = {
  resident: Resident;
  question: PendingQuestion;
  // 주민이 질문을 고르는 중(9장 kind 2). 끝나면 부른 쪽이 key를 바꿔 새로 그린다.
  loading?: boolean;
  onDecide: (action: "fix" | "keep", reason: string) => void;
};

// 화면 아래 대화창. 글자가 한 자씩 찍히고, 누르면 한 번에 다 나온다.
// 고칠지 둘지 고르고 이유 한 줄을 써야 닫힌다(DESIGN.md 7장 5번). 이유 없이 닫는 단추는 두지 않는다.
export default function DialogBox({ resident, question, loading = false, onDecide }: Props) {
  const [shown, setShown] = useState(0);
  const [action, setAction] = useState<"fix" | "keep" | null>(null);
  const [reason, setReason] = useState("");
  const full = loading ? "…" : question.text;
  const done = !loading && shown >= full.length;

  useEffect(() => {
    if (done || loading) return;
    const timer = window.setTimeout(() => setShown((n) => n + 1), 45);
    return () => window.clearTimeout(timer);
  }, [shown, done, loading]);

  const facilityName = question.terrainFrom ? `고른 땅(원래 ${CLEARED_NAME[question.terrainFrom]})` : FACILITY_BY_ID[question.facilityId].name;
  const where = question.x >= 0 ? `(${question.x}, ${question.y}) ${facilityName}` : facilityName;
  const canSave = action !== null && reason.trim().length > 0;

  return (
    <section
      role="dialog"
      aria-label={`${resident.name}의 질문`}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-5xl p-3"
    >
      <div className="flex gap-4 border-2 border-white bg-black p-4 text-white shadow-2xl">
        <div
          aria-hidden
          className="flex h-20 w-20 shrink-0 items-center justify-center border-2 border-white bg-neutral-700 text-5xl"
        >
          🧑
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-lg">{resident.name}</strong>
            <span className="border border-white px-1.5 text-xs">가상 인물</span>
            <span className="text-sm text-neutral-300">· {where}</span>
          </div>
          <button
            type="button"
            onClick={() => setShown(full.length)}
            className="min-h-12 text-left text-lg leading-relaxed"
            aria-label={full}
          >
            <span aria-hidden>
              {loading ? "…생각하는 중" : full.slice(0, shown)}
              {!done && <span className="animate-pulse">▌</span>}
            </span>
          </button>

          {question.handRaise && (
            <p className="border-2 border-yellow-300 bg-yellow-300 px-2 py-1 font-bold text-black">
              ✋ {HAND_RAISE_TEXT}
            </p>
          )}

          {done && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                {(["fix", "keep"] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAction(a)}
                    aria-pressed={action === a}
                    className={`border-2 px-4 py-2 font-bold ${
                      action === a ? "border-white bg-white text-black" : "border-white bg-black text-white"
                    }`}
                  >
                    {a === "fix" ? "고칠게요" : "그대로 둘게요"}
                  </button>
                ))}
              </div>
              {action && (
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (canSave) onDecide(action, reason.trim());
                  }}
                >
                  <label className="sr-only" htmlFor="decision-reason">
                    이유 한 줄
                  </label>
                  <input
                    id="decision-reason"
                    autoFocus
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={120}
                    placeholder={action === "fix" ? "어떻게, 왜 고칠지 한 줄로 써요" : "왜 그대로 둘지 한 줄로 써요"}
                    className="min-w-0 flex-1 border-2 border-white bg-black px-3 py-2 text-white placeholder:text-neutral-400"
                  />
                  <button
                    type="submit"
                    disabled={!canSave}
                    className="border-2 border-white bg-white px-4 py-2 font-bold text-black disabled:opacity-40"
                  >
                    적기
                  </button>
                  {!canSave && <p className="w-full text-sm text-neutral-300">이유를 한 줄 써야 닫혀요.</p>}
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
