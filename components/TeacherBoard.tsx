"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { TERRAINS, type TerrainId } from "@/data/terrains";
import type { TerrainEditRow } from "@/lib/terrainEdit";

type Group = {
  id: string;
  number: number;
  terrainId: TerrainId;
  openStage: number;
  updatedAt: string;
  terrainEdits?: TerrainEditRow[];
};
type ClassInfo = { id: string; code: string; groups: Group[] };

const STAGES = [
  { stage: 1, name: "1 사회" },
  { stage: 2, name: "2 가정" },
  { stage: 3, name: "3 기술" },
] as const;

const POLL_MS = 3000;

function stageLabel(stage: number): string {
  return STAGES.find((s) => s.stage === stage)?.name ?? "아직 안 열림";
}

export default function TeacherBoard() {
  const router = useRouter();
  const [classes, setClasses] = useState<ClassInfo[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/teacher/overview", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { classes: ClassInfo[] };
      setClasses(data.classes);
    } catch {
      // 다음 폴링에서 다시 읽는다.
    }
  }, [router]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      await load();
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load]);

  async function post(path: string, body?: object): Promise<Record<string, unknown> | null> {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setMessage(String(data.error ?? "하지 못했어요."));
        return null;
      }
      return data;
    } catch {
      setMessage("서버에 닿지 못했어요.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function createClass() {
    const data = await post("/api/teacher/classes");
    if (data) {
      setSelectedId(String(data.id));
      setMessage(`학급 코드 ${String(data.code)} 가 만들어졌어요. 칠판에 적어 주세요.`);
      await load();
    }
  }

  async function openStage(classId: string, stage: number, groupId?: string) {
    const data = await post("/api/teacher/stage", { classId, stage, groupId });
    if (data) await load();
  }

  async function logout() {
    await fetch("/api/login", { method: "DELETE" });
    router.replace("/");
  }

  const current = classes?.find((c) => c.id === selectedId) ?? classes?.[0] ?? null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-neutral-800 pb-3">
        <h1 className="text-2xl font-bold">교사 화면</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={createClass}
            disabled={busy}
            className="rounded-md bg-neutral-900 px-4 py-2 font-bold text-white disabled:opacity-60"
          >
            학급 만들기
          </button>
          <button type="button" onClick={logout} className="rounded-md border-2 border-neutral-400 px-3 py-2">
            나가기
          </button>
        </div>
      </header>

      {message && (
        <p role="status" className="border-2 border-neutral-800 bg-neutral-100 px-3 py-2 font-medium">
          {message}
        </p>
      )}

      {classes === null ? (
        <p className="text-neutral-600">불러오는 중…</p>
      ) : !current ? (
        <p className="text-neutral-700">아직 학급이 없어요. ‘학급 만들기’를 눌러 시작하세요.</p>
      ) : (
        <>
          {classes.length > 1 && (
            <label className="flex items-center gap-2">
              <span className="font-semibold">학급</span>
              <select
                value={current.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="rounded-md border-2 border-neutral-400 px-3 py-1"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
            </label>
          )}

          <section className="flex flex-wrap items-center gap-3 border-2 border-neutral-800 p-3">
            <p className="text-lg">
              학급 코드 <strong className="tracking-widest">{current.code}</strong>
            </p>
            <span className="font-semibold">모든 모둠에 열기</span>
            {STAGES.map((s) => (
              <button
                key={s.stage}
                type="button"
                disabled={busy}
                onClick={() => openStage(current.id, s.stage)}
                className="rounded-md border-2 border-neutral-900 px-4 py-2 font-bold hover:bg-neutral-900 hover:text-white disabled:opacity-60"
              >
                {s.name}
              </button>
            ))}
          </section>

          <ul className="grid gap-3 sm:grid-cols-2" aria-label="모둠 목록">
            {current.groups.map((g) => (
              <li key={g.id} className="flex flex-col gap-3 border-2 border-neutral-800 p-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-xl font-bold">{g.number}모둠</h2>
                  <span className="text-neutral-700">{TERRAINS[g.terrainId]?.name}</span>
                </div>
                <p>
                  지금 열린 단계: <strong>{stageLabel(g.openStage)}</strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  {STAGES.map((s) => (
                    <button
                      key={s.stage}
                      type="button"
                      disabled={busy || g.openStage === s.stage}
                      onClick={() => openStage(current.id, s.stage, g.id)}
                      aria-pressed={g.openStage === s.stage}
                      className={`rounded-md border-2 border-neutral-900 px-3 py-1 font-semibold disabled:opacity-60 ${
                        g.openStage === s.stage ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"
                      }`}
                    >
                      {s.name} 열기
                    </button>
                  ))}
                </div>
                {g.terrainEdits && g.terrainEdits.length > 0 && (
                  <div className="text-sm">
                    <p className="font-semibold">바꾼 땅 {g.terrainEdits.length}칸</p>
                    <ul className="list-disc pl-5">
                      {g.terrainEdits.map((t) => (
                        <li key={`${t.x},${t.y}`}>
                          ({t.x}, {t.y}) 원래 {t.fromName} · {t.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
