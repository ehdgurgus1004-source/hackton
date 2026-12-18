"use client";

import { FACILITY_BY_ID } from "@/data/facilities";
import { RESIDENT_BY_ID } from "@/data/residents";
import { EVALUATION_MAX_LENGTH, normalizeEvaluation, type Evaluation, type EvaluationFacts } from "@/lib/evaluation";
import { requestStatus, type RequestStatus, type ResidentHome } from "@/lib/rules";
import type { GroupState } from "@/lib/store";

// 부탁이 지켜졌는지 보여 주는 표시. 2단계 수첩도 함께 쓴다.
export const STATUS_VIEW: Record<RequestStatus, { mark: string; label: string; className: string }> = {
  met: { mark: "●", label: "지켜짐", className: "text-green-700" },
  pending: { mark: "○", label: "아직", className: "text-neutral-600" },
  broken: { mark: "▲", label: "어긋남", className: "text-red-700" },
};

type Props = {
  state: GroupState;
  residents: ResidentHome[];
  facts: EvaluationFacts;
  submitMessage: string | null;
  onSelfCheck: (requestId: string, evidence: string) => void;
  onEvaluation: (key: keyof Evaluation, text: string) => void;
  onReflection: (text: string) => void;
  onSubmit: () => void;
};

const CRITERIA: { key: Exclude<keyof Evaluation, "improvement">; title: string; ask: string }[] = [
  { key: "needs", title: "사용자 요구", ask: "주민의 부탁을 생각하며 우리 마을을 한 줄로 평가해 보세요." },
  { key: "conditions", title: "환경과 조건", ask: "땅과 물, 주변 조건을 생각하며 우리 마을을 한 줄로 평가해 보세요." },
  { key: "sustainability", title: "지속가능성", ask: "오래 이어질 수 있는지 생각하며 우리 마을을 한 줄로 평가해 보세요." },
];

function Facts({ criterion, facts }: { criterion: (typeof CRITERIA)[number]["key"]; facts: EvaluationFacts }) {
  if (criterion === "needs") {
    const n = facts.needs;
    return (
      <p>
        수첩 {n.total}줄 중 지켜짐 {n.met}줄 · 아직 {n.pending}줄 · 어긋남 {n.broken}줄
      </p>
    );
  }
  if (criterion === "conditions") {
    const items = facts.conditions.items;
    return items.length === 0 ? (
      <p>지금 걸려 있는 지형 규칙이 없어요.</p>
    ) : (
      <ul className="list-disc pl-4">
        {items.map((i, idx) => (
          <li key={idx}>{i.text}</li>
        ))}
      </ul>
    );
  }
  const s = facts.sustainability;
  return (
    <ul className="list-disc pl-4">
      <li>바꾼 땅 {s.changedCells}칸</li>
      <li>
        {s.t8Cells.length === 0
          ? "가까이에 자연과 어울리는 시설이 없는 바꾼 땅은 없어요."
          : `가까이에 자연과 어울리는 시설이 없는 바꾼 땅: ${s.t8Cells.map((c) => `(${c.x}, ${c.y})`).join(" ")}`}
      </li>
      <li>
        {s.conserveFacilities.length === 0
          ? "보전 구역 위에 놓인 시설은 없어요."
          : `보전 구역 위에 놓인 시설: ${s.conserveFacilities.map((c) => `${c.facilityName} (${c.x}, ${c.y})`).join(", ")}`}
      </li>
      <li>자연과 어울리는 시설 {s.natureFriendlyCount}개</li>
    </ul>
  );
}

export default function NotebookPanel({ state, residents, facts, submitMessage, onSelfCheck, onEvaluation, onReflection, onSubmit }: Props) {
  const evaluation = normalizeEvaluation(state.evaluation);
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="notebook-title" className="flex flex-col gap-2 border-2 border-neutral-800 p-3">
        <h2 id="notebook-title" className="font-bold">
          부탁 수첩과 자기 평가
        </h2>
        {state.exampleNotebook && (
          <p className="bg-neutral-100 px-2 py-1 text-xs text-neutral-700">
            지금 수첩은 연습용 예시예요. 2단계에서 부탁을 받으면 모둠이 받은 부탁으로 바뀌어요. 토지이용도 아직 예시예요.
          </p>
        )}
        <ol className="flex flex-col gap-3">
          {state.requests.map((r) => {
            const status = STATUS_VIEW[requestStatus(r, residents, state.facilities)];
            const who = RESIDENT_BY_ID[r.residentId]?.name ?? r.residentId;
            const what = FACILITY_BY_ID[r.facilityId].name;
            const rel = r.relation === "within" ? `${r.distance}칸 안에` : `${r.distance}칸보다 멀리`;
            return (
              <li key={r.id} className="flex flex-col gap-1 border-b border-neutral-200 pb-2">
                <div className="flex items-start gap-2">
                  <span className={`font-bold ${status.className}`} aria-label={status.label}>
                    {status.mark}
                  </span>
                  <div className="flex-1 text-sm">
                    <p>
                      <strong>{who}</strong>: 집에서 {rel} {what}
                    </p>
                    <p className="text-xs text-neutral-600">{r.reason}</p>
                  </div>
                  <span className={`text-xs ${status.className}`}>{status.label}</span>
                </div>
                <label className="text-xs text-neutral-700">
                  근거 한 줄
                  <input
                    value={state.selfCheck[r.id] ?? ""}
                    onChange={(e) => onSelfCheck(r.id, e.target.value)}
                    maxLength={120}
                    placeholder="지도의 어디를 보면 알 수 있나요?"
                    className="mt-0.5 w-full border border-neutral-400 px-2 py-1 text-sm"
                  />
                </label>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="evaluation-title" className="flex flex-col gap-3 border-2 border-neutral-800 p-3">
        <h2 id="evaluation-title" className="font-bold">
          세 기준으로 평가하고 개선하기
        </h2>
        {CRITERIA.map((c) => (
          <div key={c.key} className="flex flex-col gap-1 border-b border-neutral-200 pb-2">
            <h3 className="text-sm font-bold">{c.title}</h3>
            <div className="bg-neutral-100 px-2 py-1 text-xs text-neutral-800">
              <Facts criterion={c.key} facts={facts} />
            </div>
            <label className="text-xs text-neutral-700">
              평가 한 줄
              <input
                value={evaluation[c.key]}
                onChange={(e) => onEvaluation(c.key, e.target.value)}
                maxLength={EVALUATION_MAX_LENGTH}
                placeholder={c.ask}
                className="mt-0.5 w-full border border-neutral-400 px-2 py-1 text-sm"
              />
            </label>
          </div>
        ))}
        <label className="text-xs text-neutral-700">
          개선한 것 한 줄
          <input
            value={evaluation.improvement}
            onChange={(e) => onEvaluation("improvement", e.target.value)}
            maxLength={EVALUATION_MAX_LENGTH}
            placeholder="무엇을 왜 고쳤나요?"
            className="mt-0.5 w-full border border-neutral-400 px-2 py-1 text-sm"
          />
        </label>
      </section>

      <section aria-labelledby="decision-title" className="flex flex-col gap-2 border-2 border-neutral-800 p-3">
        <h2 id="decision-title" className="font-bold">
          고치기·두기 기록
        </h2>
        {state.decisions.length === 0 ? (
          <p className="text-sm text-neutral-600">아직 기록이 없어요.</p>
        ) : (
          <ol className="flex flex-col gap-1.5 text-sm">
            {state.decisions.map((d) => (
              <li key={d.id}>
                <span className="font-bold">{d.action === "fix" ? "고침" : "둠"}</span> · {FACILITY_BY_ID[d.facilityId].name}
                {d.x >= 0 && ` (${d.x}, ${d.y})`} — {d.reason}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="reflection-title" className="flex flex-col gap-2 border-2 border-neutral-800 p-3">
        <h2 id="reflection-title" className="font-bold">
          큰 물음에 다시 답하기
        </h2>
        <p className="text-sm">이 땅에는 누가 살고, 모두가 살기 좋으려면 무엇이 필요할까?</p>
        <textarea
          value={state.reflection}
          onChange={(e) => onReflection(e.target.value)}
          rows={4}
          maxLength={1000}
          className="w-full border border-neutral-400 px-2 py-1 text-sm"
        />
        <button
          type="button"
          onClick={onSubmit}
          className="border-2 border-neutral-900 bg-neutral-900 px-4 py-2 font-bold text-white"
        >
          제출
        </button>
        {submitMessage && (
          <p role="status" className="text-sm font-bold">
            {submitMessage}
          </p>
        )}
      </section>
    </div>
  );
}
