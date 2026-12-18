"use client";

import { useState } from "react";
import { FACILITIES, FACILITY_CATEGORIES, type FacilityId } from "@/data/facilities";
import type { NotebookRequest } from "@/lib/rules";

type Props = {
  residentId: string;
  residentName: string;
  quote: string;
  onSave: (request: Omit<NotebookRequest, "id">) => void;
  onCancel: () => void;
};

const DISTANCES = [1, 2, 3, 4, 5, 6];

// 판정에서 맞음을 고른 답을 부탁 한 줄로 옮긴다. 칸은 모두 비어 있고 모둠이 채운다(AI는 채우지 않는다).
export default function RequestModal({ residentId, residentName, quote, onSave, onCancel }: Props) {
  const [facilityId, setFacilityId] = useState<FacilityId | "">("");
  const [relation, setRelation] = useState<NotebookRequest["relation"] | "">("");
  const [distance, setDistance] = useState<number | "">("");
  const [reason, setReason] = useState("");
  const canSave = facilityId !== "" && relation !== "" && distance !== "" && reason.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
      <form
        role="dialog"
        aria-label={`${residentName}의 부탁 적기`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSave) return;
          onSave({ residentId, facilityId, relation, distance, reason: reason.trim() });
        }}
        className="flex w-full max-w-lg flex-col gap-3 border-2 border-neutral-900 bg-white p-4"
      >
        <h2 className="text-lg font-bold">{residentName}의 부탁 적기</h2>
        <blockquote className="border-l-4 border-neutral-400 pl-2 text-sm text-neutral-700">{quote}</blockquote>

        <label className="flex flex-col gap-1 text-sm font-bold">
          어떤 시설이 필요할까요?
          <select
            value={facilityId}
            onChange={(e) => setFacilityId(e.target.value as FacilityId | "")}
            className="border-2 border-neutral-800 px-2 py-2 font-normal"
          >
            <option value="">고르세요</option>
            {FACILITY_CATEGORIES.map((c) => (
              <optgroup key={c} label={c}>
                {FACILITIES.filter((f) => f.category === c).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.emoji} {f.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="font-bold">집에서 가까워야 하나요, 멀어야 하나요?</legend>
          <div className="flex gap-4">
            {(
              [
                ["within", "가까이(안)"],
                ["beyond", "멀리(밖)"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-1.5">
                <input type="radio" name="relation" checked={relation === value} onChange={() => setRelation(value)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-1 text-sm font-bold">
          몇 칸?
          <select
            value={distance}
            onChange={(e) => setDistance(e.target.value ? Number(e.target.value) : "")}
            className="border-2 border-neutral-800 px-2 py-2 font-normal"
          >
            <option value="">고르세요</option>
            {DISTANCES.map((d) => (
              <option key={d} value={d}>
                {d}칸
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm font-bold">
          이유 한 줄
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={120}
            placeholder="주민의 어떤 말 때문인가요?"
            className="border-2 border-neutral-800 px-2 py-2 font-normal"
          />
        </label>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="border-2 border-neutral-400 px-4 py-2">
            그만두기
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="border-2 border-neutral-900 bg-neutral-900 px-4 py-2 font-bold text-white disabled:opacity-40"
          >
            수첩에 적기
          </button>
        </div>
      </form>
    </div>
  );
}
