"use client";

import { useEffect, useState } from "react";
import { DEMO_LEVELS, type DemoLevel } from "@/lib/seedState";

type Status = { seeded: boolean; code: string; openStage: number };

// 시연용 학급(예시 학급)의 2모둠을 정해 둔 상태로 되돌린다. 예시 자료를 DB에 심는 단추도 여기에 있다.
export default function DemoReset() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/teacher/demo-reset", { cache: "no-store" });
        const data = (await res.json().catch(() => ({}))) as Partial<Status> & { error?: string };
        if (!alive) return;
        if (res.ok) setStatus(data as Status);
        else setMessage(data.error ?? "");
      } catch {
        if (alive) setMessage("서버에 닿지 못했어요.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [version]);

  async function run(path: string, body: object | undefined, done: string) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setMessage(res.ok ? done : (data.error ?? "하지 못했어요."));
      if (res.ok) setVersion((v) => v + 1);
    } catch {
      setMessage("서버에 닿지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  function reset(level: DemoLevel, label: string) {
    if (!window.confirm(`시연 모둠(2모둠)의 기록을 지우고 ‘${label}’ 상태로 되돌릴까요?`)) return;
    void run("/api/teacher/demo-reset", { level }, `2모둠을 ‘${label}’ 상태로 되돌렸어요.`);
  }

  return (
    <details className="border-2 border-neutral-800 p-3">
      <summary className="cursor-pointer font-bold">시연 되돌리기 · 예시 자료</summary>
      <div className="mt-3 flex flex-col gap-3">
        {status === null ? (
          <p className="text-neutral-600">불러오는 중…</p>
        ) : !status.seeded ? (
          <p>아직 예시 자료가 없어요. ‘예시 자료 심기’를 눌러 주세요.</p>
        ) : (
          <>
            <p>
              시연 학급 코드 <strong className="tracking-widest">{status.code}</strong> · 2모둠(김포 하천 하류 평야)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {DEMO_LEVELS.map((d) => (
                <button
                  key={d.level}
                  type="button"
                  disabled={busy}
                  onClick={() => reset(d.level, d.label)}
                  className="rounded-md border-2 border-neutral-900 px-4 py-2 font-bold hover:bg-neutral-900 hover:text-white disabled:opacity-60"
                >
                  {d.label}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => run("/api/teacher/seed", undefined, "예시 자료를 심었어요. 예시 땅 3개는 읽기 전용이에요.")}
            className="rounded-md border-2 border-neutral-400 px-3 py-1 hover:border-neutral-900 disabled:opacity-60"
          >
            {status?.seeded ? "예시 자료 다시 심기" : "예시 자료 심기"}
          </button>
          <a href="/examples" className="underline">
            예시 보러 가기
          </a>
        </div>
        {message && (
          <p role="status" className="border-2 border-neutral-800 bg-neutral-100 px-3 py-2 font-medium">
            {message}
          </p>
        )}
      </div>
    </details>
  );
}
