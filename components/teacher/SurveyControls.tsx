"use client";

// 교사의 주민 조사 단추(DESIGN.md 12장). survey_step을 바꾸는 것은 이 단추뿐이다.
import type { SurveyBoard } from "@/lib/teacher";

export type SurveyAction = "start" | "next" | "prev";

export function surveyNextLabel(step: number): string | null {
  if (step === 0) return "주민 조사 시작";
  if (step >= 1 && step <= 3) return "다음 주민 ▶";
  if (step === 4) return "종합 지도 보기";
  if (step === 5) return "조사 마치고 문제 찍기로";
  return null;
}

// 관찰판 칸에 보여 주는 한 줄
export function surveyStatusText(board: SurveyBoard | undefined): string | null {
  if (!board) return null;
  const { step, counts } = board;
  if (step >= 1 && step <= 4) return `조사 ${step}/4 ${board.currentName ?? ""} · 점 ${counts[step - 1]}개`;
  if (step === 5) return `종합 지도 · 주민별 점 ${counts.map((n, i) => `${i + 1}번 ${n}`).join(" · ")}`;
  if (step === 6) return "조사 끝";
  return null;
}

export default function SurveyControls({
  step,
  mixed,
  currentLabel,
  busy,
  onAction,
}: {
  // 모둠이 하나면 그 값, 반 전체에서 모둠마다 값이 다르면 mixed
  step: number;
  mixed?: boolean;
  currentLabel?: string | null;
  busy: boolean;
  onAction: (action: SurveyAction) => void;
}) {
  const nextLabel = mixed ? "다음으로 ▶" : surveyNextLabel(step);
  const showPrev = mixed || step >= 2;
  const btn = "rounded-md border-2 border-neutral-900 px-3 py-1 font-semibold hover:bg-neutral-900 hover:text-white disabled:opacity-60";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="주민 조사 단추">
      <span className="font-semibold">주민 조사</span>
      {showPrev && (
        <button type="button" disabled={busy} onClick={() => onAction("prev")} className={btn}>
          ◀ 이전
        </button>
      )}
      {mixed && (
        <button type="button" disabled={busy} onClick={() => onAction("start")} className={btn}>
          주민 조사 시작
        </button>
      )}
      {nextLabel && (
        <button type="button" disabled={busy} onClick={() => onAction(!mixed && step === 0 ? "start" : "next")} className={btn}>
          {nextLabel}
        </button>
      )}
      {!mixed && step >= 1 && step <= 4 && currentLabel && (
        <span>
          지금 {step}번 · {currentLabel}
        </span>
      )}
      {!mixed && step === 5 && <span>종합 지도를 보고 있어요</span>}
      {!mixed && step === 6 && <span>조사가 끝났어요</span>}
    </div>
  );
}
