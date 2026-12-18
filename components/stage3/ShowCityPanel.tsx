"use client";

import { useState } from "react";
import type { Resident } from "@/data/residents";
import { askResident } from "@/lib/residentFetch";

type Shown = { residentId: string; text: string; fallback: boolean };

// 14장 3단계 3번: 주민에게 보여 주기(9장 kind 3). 지도는 서버가 저장된 것을 읽어 글로 바꾼다.
// 1분에 한 번만 되는 것도 서버가 정한다. 주민의 질문은 답이 아니라 생각할 거리다.
export default function ShowCityPanel({ residents }: { residents: Resident[] }) {
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (residents.length === 0) return null;

  async function show(residentId: string) {
    setBusy(residentId);
    setError(null);
    setShown(null);
    const result = await askResident({ kind: 3, residentId });
    setBusy(null);
    if (result.ok) {
      setShown({ residentId, text: result.text, fallback: result.fallback });
      setPicking(false);
    } else {
      setError(result.error);
    }
  }

  const shownResident = shown ? residents.find((r) => r.id === shown.residentId) : undefined;

  return (
    <section aria-label="주민에게 보여 주기" className="flex flex-col gap-2 border-2 border-neutral-900 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setPicking((v) => !v)}
          aria-expanded={picking}
          className="border-2 border-neutral-900 bg-neutral-900 px-3 py-2 font-bold text-white"
        >
          🏙️ 주민에게 보여 주기
        </button>
        <span className="text-sm text-neutral-600">지금 지도를 주민 한 명에게 보여 줘요. 모둠마다 1분에 한 번.</span>
      </div>

      {picking && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="보여 줄 주민 고르기">
          {residents.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={busy !== null}
              onClick={() => void show(r.id)}
              className="border-2 border-neutral-900 px-3 py-2 font-bold disabled:opacity-40"
            >
              {busy === r.id ? `${r.name}이(가) 보는 중…` : `${r.name}에게`}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="font-bold text-red-700">
          {error}
        </p>
      )}

      {shown && shownResident && (
        <div className="flex flex-col gap-2 border-2 border-neutral-900 bg-black p-3 text-white" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            <strong>{shownResident.name}</strong>
            <span className="border border-white px-1.5 text-xs">가상 인물</span>
          </div>
          <p className="text-lg leading-relaxed">{shown.text}</p>
          <p className="text-sm text-neutral-300">모둠이 함께 이야기해 보고, 고칠지 둘지는 여러분이 정해요.</p>
          <button type="button" onClick={() => setShown(null)} className="self-start border-2 border-white px-3 py-1 font-bold">
            닫기
          </button>
        </div>
      )}
    </section>
  );
}
