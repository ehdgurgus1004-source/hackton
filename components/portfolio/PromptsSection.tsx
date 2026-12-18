"use client";

// 교사용: 학생들이 AI에게 쓴 글. 앱이 저장한 것만 보여 준다(모델에 보낸 안내문은 저장하지 않는다).
import { useState } from "react";
import { VERDICT_LABEL } from "@/lib/portfolio";
import type { ConversationRow } from "@/lib/teacher";

const STAGES = [
  { stage: 1, name: "1 사회", empty: "1단계에서 저장된 글이 아직 없어요." },
  { stage: 2, name: "2 가정", empty: "2단계에서 저장된 글이 아직 없어요." },
  { stage: 3, name: "3 기술", empty: "3단계에서 저장된 글이 아직 없어요." },
] as const;

export default function PromptsSection({ rows }: { rows: ConversationRow[] }) {
  const [onlyStudent, setOnlyStudent] = useState(true);
  const studentCount = rows.filter((r) => r.role === "student").length;

  return (
    <section aria-label="학생이 AI에게 쓴 글" className="flex flex-col gap-2 border-2 border-neutral-800 p-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">학생들이 AI에게 쓴 글</h2>
        <span className="text-sm text-neutral-700">모둠이 쓴 글 {studentCount}개</span>
        <label className="ml-auto flex items-center gap-1 text-sm">
          <input type="checkbox" checked={onlyStudent} onChange={(e) => setOnlyStudent(e.target.checked)} />
          학생이 쓴 글만 보기
        </label>
      </div>
      <p className="text-xs text-neutral-600">
        저장된 것만 보여요: 마을 기록원에게 쓴 답, 주민 조사에서 직접 물은 말, 2단계 인터뷰 질문. 이름은 저장하지 않아요.
      </p>
      {STAGES.map(({ stage, name, empty }) => {
        const list = rows.filter((r) => r.stage === stage && (!onlyStudent || r.role === "student"));
        return (
          <div key={stage} className="flex flex-col gap-1">
            <h3 className="text-sm font-bold">{name}</h3>
            {list.length === 0 ? (
              <p className="text-sm text-neutral-600">{empty}</p>
            ) : (
              <ol className="flex flex-col gap-1">
                {list.map((r, i) => (
                  <li key={i} className={`rounded-md border-2 p-2 text-sm ${r.role === "student" ? "border-neutral-300 bg-neutral-50" : "border-sky-300 bg-sky-50"}`}>
                    <p className="flex flex-wrap gap-x-2 font-bold">
                      <span>{r.who}</span>
                      {r.fallback && <span className="rounded bg-neutral-200 px-1 text-xs font-normal">고정 문장</span>}
                      {r.verdict && (
                        <span className="rounded bg-amber-100 px-1 text-xs font-normal">
                          판정: {VERDICT_LABEL[r.verdict.kind as keyof typeof VERDICT_LABEL] ?? r.verdict.kind}
                          {r.verdict.basis && ` · 근거: ${r.verdict.basis}`}
                        </span>
                      )}
                    </p>
                    <p className="whitespace-pre-wrap">{r.text}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        );
      })}
    </section>
  );
}
