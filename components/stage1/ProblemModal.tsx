"use client";

import { useEffect, useState } from "react";
import { PROBLEM_TYPES, EMPTY_EVIDENCE_MESSAGE, MAX_TEXT_LENGTH, type Problem } from "@/lib/social";
import type { ProblemType } from "@/data/seeds";

type Props = {
  cell: { x: number; y: number; terrainName: string };
  existing: Problem | null;
  onSave: (type: ProblemType, evidence: string) => void;
  onDelete: () => void;
  onCancel: () => void;
};

// 문제 찍기 창: 유형을 고르고 근거를 쓴다. 근거가 비면 저장하지 않는다.
export default function ProblemModal({ cell, existing, onSave, onDelete, onCancel }: Props) {
  const [type, setType] = useState<ProblemType | null>(existing?.type ?? null);
  const [evidence, setEvidence] = useState(existing?.evidence ?? "");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  function save() {
    if (!type) {
      setMessage("문제 유형을 골라 주세요.");
      return;
    }
    if (!evidence.trim()) {
      setMessage(EMPTY_EVIDENCE_MESSAGE);
      return;
    }
    onSave(type, evidence.trim());
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="problem-title"
        className="flex w-full max-w-lg flex-col gap-3 border-2 border-neutral-900 bg-white p-4"
      >
        <h2 id="problem-title" className="text-lg font-bold">
          {existing ? "문제 고치기" : "문제 찍기"} · {cell.terrainName} 칸
        </h2>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-bold">문제 유형</legend>
          <div className="flex flex-wrap gap-2">
            {PROBLEM_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={type === t}
                onClick={() => {
                  setType(t);
                  setMessage(null);
                }}
                className={`border-2 border-neutral-900 px-3 py-1.5 ${type === t ? "bg-neutral-900 text-white" : "bg-white"}`}
              >
                {t}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-1">
          <span className="font-bold">근거</span>
          <span className="text-sm text-neutral-600">지형 카드의 어떤 자료를 보고 이 문제를 골랐는지 써요.</span>
          <textarea
            value={evidence}
            maxLength={MAX_TEXT_LENGTH}
            rows={3}
            onChange={(e) => {
              setEvidence(e.target.value);
              setMessage(null);
            }}
            className="border-2 border-neutral-500 p-2"
          />
        </label>

        {message && (
          <p role="alert" className="font-bold text-red-700">
            {message}
          </p>
        )}

        <div className="flex flex-wrap justify-between gap-2">
          <div>
            {existing && (
              <button type="button" onClick={onDelete} className="border-2 border-red-700 px-3 py-2 text-red-700">
                이 문제 지우기
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className="border-2 border-neutral-500 px-4 py-2">
              닫기
            </button>
            <button type="button" onClick={save} className="border-2 border-neutral-900 bg-neutral-900 px-4 py-2 font-bold text-white">
              저장
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
