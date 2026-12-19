"use client";

import ResidentCheck from "@/components/stage3/ResidentCheck";
import { EVALUATION_MAX_LENGTH, normalizeEvaluation, type Evaluation, type EvaluationFacts } from "@/lib/evaluation";
import type { GroupState, Verdict } from "@/lib/store";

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

type Props = {
  state: GroupState;
  facts: EvaluationFacts;
  onEvaluation: (key: keyof Evaluation, text: string) => void;
  onVerdict: (messageId: string, kind: Verdict, basis: string) => void;
  onBack: () => void;
};

// 3단계의 따로 떨어진 화면(최종 점검): 주민 말을 점검하고, 완성한 도시를 세 기준으로 평가하고 개선한 점을 적는다.
export default function EvaluationPanel({ state, facts, onEvaluation, onVerdict, onBack }: Props) {
  const evaluation = normalizeEvaluation(state.evaluation);
  return (
    <section aria-labelledby="evaluation-title" className="mx-auto flex w-full max-w-3xl flex-col gap-3 border-2 border-neutral-800 p-4">
      <h2 id="evaluation-title" className="text-xl font-bold">
        세 기준으로 평가하고 개선하기
      </h2>
      <p className="text-sm text-neutral-700">주민의 말을 점검하고, 완성한 도시를 세 기준으로 살펴본 뒤 고친 점을 한 줄 적어요. 다 쓰면 도시 화면으로 돌아가 제출해요.</p>
      <ResidentCheck state={state} onVerdict={onVerdict} />
      {CRITERIA.map((c) => (
        <div key={c.key} className="flex flex-col gap-1 border-b border-neutral-200 pb-2">
          <h3 className="font-bold">{c.title}</h3>
          <div className="bg-neutral-100 px-2 py-1 text-sm text-neutral-800">
            <Facts criterion={c.key} facts={facts} />
          </div>
          <label className="text-sm text-neutral-700">
            평가 한 줄
            <input
              value={evaluation[c.key]}
              onChange={(e) => onEvaluation(c.key, e.target.value)}
              maxLength={EVALUATION_MAX_LENGTH}
              placeholder={c.ask}
              className="mt-0.5 w-full border border-neutral-400 px-2 py-1"
            />
          </label>
        </div>
      ))}
      <label className="text-sm text-neutral-700">
        개선한 것 한 줄
        <input
          value={evaluation.improvement}
          onChange={(e) => onEvaluation("improvement", e.target.value)}
          maxLength={EVALUATION_MAX_LENGTH}
          placeholder="무엇을 왜 고쳤나요?"
          className="mt-0.5 w-full border border-neutral-400 px-2 py-1"
        />
      </label>
      <button type="button" onClick={onBack} className="self-start border-2 border-neutral-900 px-4 py-2 font-bold">
        ◀ 도시로 돌아가기
      </button>
    </section>
  );
}
