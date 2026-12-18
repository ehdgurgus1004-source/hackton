"use client";

import { useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  FACILITIES,
  FACILITY_BY_ID,
  FACILITY_CATEGORIES,
  type FacilityCategory,
  type FacilityId,
} from "@/data/facilities";

type Props = {
  selected: FacilityId | null;
  onPointerDown: (type: FacilityId, e: ReactPointerEvent) => void;
  // 값이 있으면 갈래 탭 없이 이 시설만 보여 준다(2단계 가정).
  only?: FacilityId[];
};

// 시설 고르는 판. 갈래별 탭. 끌어서 지도에 놓거나, 눌러 고른 뒤 칸을 누른다.
export default function FacilityPalette({
  selected,
  onPointerDown,
  only,
}: Props) {
  const [category, setCategory] = useState<FacilityCategory>("주거");
  const items = only
    ? only.map((id) => FACILITY_BY_ID[id])
    : FACILITIES.filter((f) => f.category === category);

  return (
    <section
      aria-label="시설 판"
      className="flex flex-col gap-2 border-2 border-neutral-800 p-3"
    >
      <h2 className="font-bold">시설 판</h2>
      {!only && (
        <div
          role="tablist"
          aria-label="시설 갈래"
          className="flex flex-wrap gap-1"
        >
          {FACILITY_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={c === category}
              onClick={() => setCategory(c)}
              className={`border-2 px-2 py-1 text-sm ${
                c === category
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-300"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}
      <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-3">
        {items.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              onPointerDown={(e) => onPointerDown(f.id, e)}
              aria-pressed={selected === f.id}
              className={`flex w-full touch-none flex-col items-center gap-0.5 border-2 p-1.5 text-xs select-none ${
                selected === f.id
                  ? "border-green-600 bg-green-100"
                  : "border-neutral-300 hover:border-neutral-900"
              }`}
            >
              <span aria-hidden className="text-2xl leading-none">
                {f.emoji}
              </span>
              {f.name}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-neutral-600">
        시설을 눌러 고른 뒤 3D 지도의 칸을 눌러 놓아요. 끌어서 칸 위에 놓아도
        돼요. 놓은 시설을 눌러 고른 뒤 빈 칸을 누르면 옮겨지고, 지우기 단추로
        지워요.
      </p>
    </section>
  );
}
