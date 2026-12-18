import { STAGE_GOALS } from "@/data/goals";

export default function StageGoal({ stage }: { stage: 1 | 2 | 3 }) {
  const [first, second] = STAGE_GOALS[stage];
  return (
    <section aria-label="이번 시간의 목표" className="border-l-4 border-neutral-800 bg-neutral-50 px-3 py-2 text-sm text-neutral-800">
      <h2 className="font-bold">이번 시간의 목표</h2>
      <ol className="mt-1 space-y-0.5">
        <li>① {first}</li>
        <li>② {second}</li>
      </ol>
    </section>
  );
}
