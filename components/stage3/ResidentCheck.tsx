"use client";

import { useState } from "react";
import { FACILITY_BY_ID } from "@/data/facilities";
import { RESIDENT_BY_ID } from "@/data/residents";
import { finalCheckItems, MAX_VERDICT_BASIS, VERDICTS } from "@/lib/finalCheck";
import { VERDICT_LABEL } from "@/lib/portfolio";
import type { NotebookRequest } from "@/lib/rules";
import type { GroupState, InterviewMessage, Verdict } from "@/lib/store";

function requestLine(r: NotebookRequest): string {
  const where = r.relation === "within" ? `${r.distance}칸 안에` : `${r.distance}칸보다 멀리`;
  return `집에서 ${where} ${FACILITY_BY_ID[r.facilityId]?.name ?? r.facilityId}`;
}

function VerdictForm({ message, onVerdict }: { message: InterviewMessage; onVerdict: (kind: Verdict, basis: string) => void }) {
  const saved = message.verdict;
  const [editing, setEditing] = useState(!saved);
  const [kind, setKind] = useState<Verdict | null>(saved?.kind ?? null);
  const [basis, setBasis] = useState(saved?.basis ?? "");

  if (saved && !editing) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="border-2 border-neutral-900 bg-neutral-900 px-2 py-0.5 font-bold text-white">{VERDICT_LABEL[saved.kind]}</span>
        <span>근거: {saved.basis}</span>
        <button
          type="button"
          onClick={() => {
            setKind(saved.kind);
            setBasis(saved.basis);
            setEditing(true);
          }}
          className="text-neutral-600 underline"
        >
          다시 고르기
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!kind || !basis.trim()) return;
        onVerdict(kind, basis.trim());
        setEditing(false);
      }}
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="주민 말 점검">
        {VERDICTS.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setKind(v)}
            aria-pressed={kind === v}
            className={`border-2 border-neutral-900 px-3 py-1 text-sm font-bold ${kind === v ? "bg-neutral-900 text-white" : "bg-white"}`}
          >
            {VERDICT_LABEL[v]}
          </button>
        ))}
      </div>
      {kind && (
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor={`basis-${message.id}`}>
            근거 한 줄
          </label>
          <input
            id={`basis-${message.id}`}
            value={basis}
            onChange={(e) => setBasis(e.target.value)}
            maxLength={MAX_VERDICT_BASIS}
            placeholder="카드의 어떤 자료와 견주어 보았나요?"
            className="min-w-0 flex-1 border border-neutral-400 px-2 py-1 text-sm"
          />
          <button
            type="submit"
            disabled={!basis.trim()}
            className="border-2 border-neutral-900 bg-neutral-900 px-3 py-1 text-sm font-bold text-white disabled:opacity-40"
          >
            적기
          </button>
          {!basis.trim() && <p className="w-full text-xs text-neutral-600">근거를 한 줄 써야 적혀요.</p>}
        </div>
      )}
    </form>
  );
}

type Props = {
  state: GroupState;
  onVerdict: (messageId: string, kind: Verdict, basis: string) => void;
};

// 최종 점검의 '주민 말 점검': 부탁으로 받은 주민의 말이 카드의 자료와 맞는지 모둠이 따진다.
export default function ResidentCheck({ state, onVerdict }: Props) {
  const items = finalCheckItems(state.interview ?? [], state.exampleNotebook ? [] : state.requests);
  return (
    <div className="flex flex-col gap-1 border-b border-neutral-200 pb-2">
      <h3 className="font-bold">주민 말 점검</h3>
      <p className="text-sm text-neutral-700">
        부탁으로 받은 주민의 말이 카드의 자료와 맞는지 살펴보고, 맞음·틀림·확인 필요 가운데 하나와 근거 한 줄을 적어요.
      </p>
      {items.length === 0 ? (
        <p className="text-sm text-neutral-600">받은 부탁이 없어요.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {items.map((item) => {
            const residentId = item.message?.residentId ?? item.requests[0].residentId;
            const name = RESIDENT_BY_ID[residentId]?.name ?? "주민";
            return (
              <li key={item.message?.id ?? item.requests[0].id} className="flex flex-col gap-1 bg-neutral-100 px-2 py-2 text-sm">
                <p className="font-bold">{name}</p>
                {item.message && <blockquote className="border-l-4 border-neutral-400 pl-2">{item.message.text}</blockquote>}
                <ul className="list-disc pl-4 text-neutral-700">
                  {item.requests.map((r) => (
                    <li key={r.id}>
                      받은 부탁: {requestLine(r)}
                      {r.reason && ` (${r.reason})`}
                    </li>
                  ))}
                </ul>
                {item.message ? (
                  <VerdictForm
                    message={item.message}
                    onVerdict={(kind, basis) => onVerdict(item.message!.id, kind, basis)}
                  />
                ) : (
                  <p className="text-xs text-neutral-600">이 부탁과 이어진 인터뷰 기록이 없어 점검할 답이 없어요.</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
