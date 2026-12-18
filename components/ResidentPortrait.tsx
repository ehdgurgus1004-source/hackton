"use client";

// 주민 초상: public/assets/residents/<주민 id>.svg를 먼저 쓰고, 없으면 자료의 portrait 경로, 그것도 없으면 회색 사람 모양.
import { useState } from "react";

export function portraitCandidates(residentId: string, portrait?: string): string[] {
  const list = [`/assets/residents/${residentId}.svg`];
  if (portrait && !list.includes(portrait)) list.push(portrait);
  return list;
}

export default function ResidentPortrait({
  residentId,
  portrait,
  name,
  className = "",
}: {
  residentId: string;
  portrait?: string;
  name: string;
  className?: string;
}) {
  const candidates = portraitCandidates(residentId, portrait);
  const key = candidates.join("|");
  const [failed, setFailed] = useState<{ key: string; count: number }>({ key, count: 0 });
  const index = failed.key === key ? failed.count : 0;
  const src = candidates[index];

  return (
    <div
      className={`flex items-center justify-center overflow-hidden bg-neutral-300 ${className}`}
      role="img"
      aria-label={`${name} 초상`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          className="h-full w-full object-contain"
          onError={() => setFailed({ key, count: index + 1 })}
        />
      ) : (
        <span className="text-[4em] leading-none" aria-hidden>
          🧑
        </span>
      )}
    </div>
  );
}
