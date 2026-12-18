"use client";

import { useState } from "react";
import { CLEARED_NAME, MAX_CLEARED_CELLS, MAX_REASON_LENGTH, remainingCells, terrainEditRows } from "@/lib/terrainEdit";
import type { ClearableKind, TerrainEdits } from "@/lib/terrainEdit";

// 시설 판 옆의 '땅 고르기' 도구(DESIGN.md 7장 '땅 바꾸기'). 숲(F)과 산(M)만 바꾼다.
export function TerrainToolPanel({
  active,
  edits,
  onToggle,
}: {
  active: boolean;
  edits: TerrainEdits;
  onToggle: () => void;
}) {
  const rows = terrainEditRows(edits);
  return (
    <section aria-label="땅 고르기" className="flex flex-col gap-2 border-2 border-neutral-900 p-3">
      <button
        type="button"
        aria-pressed={active}
        onClick={onToggle}
        className={`border-2 border-neutral-900 px-3 py-2 font-bold ${active ? "bg-neutral-900 text-white" : "bg-white hover:bg-neutral-100"}`}
      >
        ⛏️ 땅 고르기
      </button>
      <p className="text-sm">
        바꿀 수 있는 땅 <b>{remainingCells(edits)}</b>칸 남았어요 (최대 {MAX_CLEARED_CELLS}칸)
      </p>
      {active && (
        <p className="text-sm text-neutral-700">
          숲이나 산 칸을 누르면 땅을 골라요. 이미 고른 땅(시설이 없는 칸)을 누르면 되돌려요.
        </p>
      )}
      {rows.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm" aria-label="바꾼 땅">
          {rows.map((r) => (
            <li key={`${r.x},${r.y}`}>
              ({r.x}, {r.y}) 원래 {r.fromName} · {r.reason}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// 이유 한 줄을 써야 땅이 바뀐다. 빈 이유는 저장 단추가 눌리지 않는다.
export function TerrainReasonDialog({
  cell,
  onSave,
  onCancel,
}: {
  cell: { x: number; y: number; from: ClearableKind };
  onSave: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const ok = reason.trim().length > 0;
  const verb = cell.from === "F" ? "나무를 벨" : "산을 깎을";
  return (
    <section role="dialog" aria-label="땅을 바꾸는 이유" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <form
        className="flex w-full max-w-md flex-col gap-3 border-2 border-neutral-900 bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSave(reason);
        }}
      >
        <h3 className="text-lg font-bold">
          ({cell.x}, {cell.y}) {CLEARED_NAME[cell.from]} 땅을 골라요
        </h3>
        <label className="flex flex-col gap-1">
          <span>{verb} 이유를 한 줄로 써 주세요.</span>
          <input
            autoFocus
            value={reason}
            maxLength={MAX_REASON_LENGTH}
            onChange={(e) => setReason(e.target.value)}
            className="border-2 border-neutral-900 px-2 py-1.5"
          />
        </label>
        <div className="flex gap-2">
          <button type="submit" disabled={!ok} className="border-2 border-neutral-900 bg-neutral-900 px-3 py-1.5 font-bold text-white disabled:opacity-40">
            땅 바꾸기
          </button>
          <button type="button" onClick={onCancel} className="border-2 border-neutral-900 px-3 py-1.5 font-bold">
            그만두기
          </button>
        </div>
      </form>
    </section>
  );
}
