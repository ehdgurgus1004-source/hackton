"use client";

import { FACILITY_BY_ID } from "@/data/facilities";
import { RESIDENT_BY_ID } from "@/data/residents";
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
  submitMessage: string | null;
  onSelfCheck: (requestId: string, evidence: string) => void;
  onReflection: (text: string) => void;
  onReview: () => void;
  onSubmit: () => void;
};

export default function NotebookPanel({ state, residents, submitMessage, onSelfCheck, onReflection, onReview, onSubmit }: Props) {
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

      <button type="button" onClick={onReview} className="border-2 border-neutral-900 px-4 py-2 font-bold">
        최종 검토하기
      </button>

      <section aria-labelledby="reflection-title" className="flex flex-col gap-2 border-2 border-neutral-800 p-3">
        <h2 id="reflection-title" className="font-bold">
          문제에 다시 답하기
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
