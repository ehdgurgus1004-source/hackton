"use client";

import type { InterviewMessage } from "@/lib/store";

type Props = {
  message: InterviewMessage;
  residentName: string;
  onReport: () => void;
  onMakeRequest: () => void;
};

// 주민의 답 한 개(DESIGN.md 9장 kind 1). 인터뷰 중에는 판정하지 않는다.
// 신고하지 않은 답이면 바로 '부탁으로 받기'를 쓸 수 있다. 맞는지는 3단계 최종 점검에서 따진다.
export default function ResidentAnswer({ message, residentName, onReport, onMakeRequest }: Props) {
  return (
    <li className={`flex flex-col gap-2 border-l-4 border-white pl-3 ${message.reported ? "opacity-40" : ""}`}>
      <p className="text-sm text-neutral-300">
        {residentName}
        {message.fallback && <span className="ml-2 border border-neutral-400 px-1 text-xs">준비된 답</span>}
      </p>
      <p className="text-lg leading-relaxed">{message.text}</p>

      {message.reported ? (
        <p className="text-sm text-neutral-300">신고했어요. 이 답으로는 부탁을 받을 수 없어요.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onMakeRequest}
            className="border-2 border-yellow-300 bg-yellow-300 px-3 py-1.5 font-bold text-black"
          >
            부탁으로 받기
          </button>
          <button type="button" onClick={onReport} className="ml-auto text-sm text-neutral-300 underline">
            이상한 답 신고
          </button>
        </div>
      )}
    </li>
  );
}
