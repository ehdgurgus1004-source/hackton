"use client";

// 교사 화면 /teacher (DESIGN.md 12장): 학급 만들기, 단계 열기, 기록원 되묻기 다시 열기, 알림 줄, 관찰판.
// 관찰판은 3초마다 서버에서 다시 읽는다. 채점 기능은 없다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import FlatMap from "@/components/map/FlatMap";
import DemoReset from "@/components/teacher/DemoReset";
import SurveyControls, { surveyStatusText, type SurveyAction } from "@/components/teacher/SurveyControls";
import { TERRAINS } from "@/data/terrains";
import { hasEvaluationText } from "@/lib/evaluation";
import { nextSurveyStep } from "@/lib/survey";
import { surveyBoard } from "@/lib/teacher";
import type { TeacherGroupView } from "@/lib/teacherServer";

type ClassInfo = { id: string; code: string };
type Overview = { classes: ClassInfo[]; current: (ClassInfo & { groups: TeacherGroupView[] }) | null };

export const STAGES = [
  { stage: 1, name: "1 사회" },
  { stage: 2, name: "2 가정" },
  { stage: 3, name: "3 기술" },
] as const;

const POLL_MS = 3000;

export function stageLabel(stage: number): string {
  return STAGES.find((s) => s.stage === stage)?.name ?? "아직 안 열림";
}

export function timeLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export async function teacherPost(path: string, body?: object): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, data: res.ok ? data : { error: data.error ?? "하지 못했어요." } };
  } catch {
    return { ok: false, data: { error: "서버에 닿지 못했어요." } };
  }
}

export default function TeacherBoard() {
  const router = useRouter();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const selectedRef = useRef<string | null>(null);
  const lastRaw = useRef("");
  const [deleting, setDeleting] = useState(false);
  const [deleteCode, setDeleteCode] = useState("");
  // 단계 열기·주민 조사 단추: 누르면 화면을 먼저 바꾸고, 요청은 누른 순서대로 하나씩 보낸다.
  const opSeq = useRef(0);
  const pendingOps = useRef(0);
  const opQueue = useRef<Promise<void>>(Promise.resolve());

  const load = useCallback(async () => {
    const seq = opSeq.current;
    try {
      const q = selectedRef.current ? `?classId=${encodeURIComponent(selectedRef.current)}` : "";
      const res = await fetch(`/api/teacher/overview${q}`, { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      if (!res.ok) return;
      // 내용이 같으면 다시 그리지 않는다(지도 4개가 3초마다 다시 그려지는 것을 막는다).
      const raw = await res.text();
      // 읽는 사이에 단추를 눌렀거나 보내는 중이면, 먼저 바꿔 둔 화면을 옛 값으로 덮지 않는다.
      if (seq !== opSeq.current || pendingOps.current > 0) return;
      if (raw === lastRaw.current) return;
      lastRaw.current = raw;
      setOverview(JSON.parse(raw) as Overview);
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

  async function post(path: string, body?: object) {
    setBusy(true);
    setMessage("");
    const r = await teacherPost(path, body);
    setBusy(false);
    if (!r.ok) setMessage(String(r.data.error));
    return r.ok ? r.data : null;
  }

  async function createClass() {
    const data = await post("/api/teacher/classes");
    if (data) {
      selectedRef.current = String(data.id);
      setMessage(`학급 코드 ${String(data.code)} 가 만들어졌어요. 칠판에 적어 주세요.`);
      await load();
    }
  }

  // 화면을 먼저 바꾸고(낙관적 갱신) 서버에 보낸다. 마지막 요청이 끝나면 바로 다시 읽어 서버 값과 맞춘다.
  function act(path: string, body: object, optimistic: (groups: TeacherGroupView[]) => TeacherGroupView[]) {
    opSeq.current++;
    pendingOps.current++;
    lastRaw.current = "";
    setMessage("");
    setOverview((o) => (o?.current ? { ...o, current: { ...o.current, groups: optimistic(o.current.groups) } } : o));
    opQueue.current = opQueue.current.then(async () => {
      const r = await teacherPost(path, body);
      if (!r.ok) setMessage(String(r.data.error));
      pendingOps.current--;
      if (pendingOps.current === 0) void load();
    });
  }

  function openStage(classId: string, stage: number, groupId?: string) {
    act("/api/teacher/stage", { classId, stage, groupId }, (groups) =>
      groups.map((g) => (!groupId || g.id === groupId ? { ...g, openStage: stage } : g)),
    );
  }

  async function reopenRecorder(groupId: string, step: "evidence" | "map") {
    if (await post(`/api/teacher/group/${groupId}/recorder`, { step })) {
      setMessage(`${step === "evidence" ? "문제" : "지도"} 되묻기를 한 번 더 누를 수 있게 했어요.`);
      await load();
    }
  }

  function surveyAction(scope: "class" | "group", action: SurveyAction, groupId?: string) {
    act("/api/teacher/survey", { scope, groupId, action }, (groups) =>
      groups.map((g) => {
        if (g.openStage !== 1 || (scope === "group" && g.id !== groupId)) return g;
        const step = nextSurveyStep(g.survey.step, action);
        return { ...g, survey: { ...g.survey, step, currentName: surveyBoard(step, g.terrainId, []).currentName } };
      }),
    );
  }

  async function deleteClass(cls: ClassInfo) {
    if (deleteCode.trim().toUpperCase() !== cls.code) {
      setMessage("학급 코드가 달라요. 다시 확인해 주세요.");
      return;
    }
    if (await post("/api/teacher/class/delete", { classId: cls.id, code: deleteCode })) {
      selectedRef.current = null;
      setDeleting(false);
      setDeleteCode("");
      setMessage(`학급 ${cls.code} 를 지웠어요.`);
      await load();
    }
  }

  async function logout() {
    await fetch("/api/login", { method: "DELETE" });
    router.replace("/");
  }

  const current = overview?.current ?? null;
  const alerts = current?.groups.flatMap((g) => g.alerts.map((a, i) => ({ ...a, group: g, key: `${g.id}-${i}` }))) ?? [];
  const openGroups = current?.groups.filter((g) => g.openStage === 1) ?? [];
  const openSteps = new Set(openGroups.map((g) => g.survey.step));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4">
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

      <DemoReset />

      {overview === null ? (
        <p className="text-neutral-600">불러오는 중…</p>
      ) : !current ? (
        <p className="text-neutral-700">아직 학급이 없어요. ‘학급 만들기’를 눌러 시작하세요.</p>
      ) : (
        <>
          {overview.classes.length > 1 && (
            <label className="flex items-center gap-2">
              <span className="font-semibold">학급</span>
              <select
                value={current.id}
                onChange={(e) => {
                  selectedRef.current = e.target.value;
                  setDeleting(false);
                  void load();
                }}
                className="rounded-md border-2 border-neutral-400 px-3 py-1"
              >
                {overview.classes.map((c) => (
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

          {openGroups.length > 0 && (
            <section className="flex flex-col gap-1 border-2 border-neutral-800 p-3" aria-label="반 전체 주민 조사">
              <p className="text-sm text-neutral-700">1단계가 열린 모든 모둠에 한 번에 누릅니다.</p>
              <SurveyControls
                step={openSteps.size === 1 ? [...openSteps][0] : 0}
                mixed={openSteps.size > 1}
                busy={busy}
                onAction={(a) => void surveyAction("class", a)}
              />
              {openSteps.size > 1 && <p className="text-sm text-neutral-700">모둠마다 조사 단계가 달라요. 모둠 칸의 단추로 하나씩 넘길 수도 있어요.</p>}
            </section>
          )}

          <section aria-label="학급 지우기" className="flex flex-col gap-2 border-2 border-neutral-400 p-3">
            {!deleting ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDeleting(true);
                  setDeleteCode("");
                }}
                className="self-start rounded-md border-2 border-red-700 px-3 py-1 font-semibold text-red-800 disabled:opacity-60"
              >
                이 학급 지우기
              </button>
            ) : (
              <div role="alertdialog" aria-label="학급 지우기 확인" className="flex flex-col gap-2">
                <p className="font-semibold text-red-800">
                  {current.code} 학급과 모든 모둠의 자료가 지워지고, 되돌릴 수 없어요. 지우려면 학급 코드를 다시 써 주세요.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={deleteCode}
                    onChange={(e) => setDeleteCode(e.target.value)}
                    maxLength={6}
                    aria-label="학급 코드 다시 쓰기"
                    placeholder="학급 코드"
                    className="w-32 rounded-md border-2 border-neutral-500 px-2 py-1 tracking-widest uppercase"
                  />
                  <button
                    type="button"
                    disabled={busy || deleteCode.trim().toUpperCase() !== current.code}
                    onClick={() => void deleteClass(current)}
                    className="rounded-md bg-red-700 px-3 py-1 font-bold text-white disabled:opacity-50"
                  >
                    지우기
                  </button>
                  <button type="button" onClick={() => setDeleting(false)} className="rounded-md border-2 border-neutral-500 px-3 py-1">
                    그만두기
                  </button>
                </div>
              </div>
            )}
          </section>

          <section aria-label="알림" className="border-2 border-red-700 p-3">
            <h2 className="font-bold text-red-800">알림 {alerts.length > 0 ? `${alerts.length}개` : ""}</h2>
            {alerts.length === 0 ? (
              <p className="text-neutral-600">지금은 알림이 없어요.</p>
            ) : (
              <ul className="mt-1 flex flex-col gap-1">
                {alerts.map((a) => (
                  <li key={a.key}>
                    <Link href={`/teacher/group/${a.group.id}`} className="underline decoration-2 hover:bg-red-50">
                      {a.kind === "report" ? "🚩" : "✋"} {a.group.number}모둠: {a.text}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <ul className="grid gap-3 md:grid-cols-2" aria-label="관찰판">
            {current.groups.map((g) => (
              <li key={g.id} className="flex flex-col gap-3 border-2 border-neutral-800 p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-xl font-bold">
                    <Link href={`/teacher/group/${g.id}`} className="underline decoration-2">
                      {g.number}모둠
                    </Link>
                  </h2>
                  <span className="text-neutral-700">
                    <Link href={`/teacher/group/${g.id}/portfolio`} className="mr-2 text-sm underline">
                      포트폴리오
                    </Link>
                    {TERRAINS[g.terrainId]?.name}
                    {g.mirrored && <span className="ml-2 text-xs text-neutral-500">(시연용 모습)</span>}
                  </span>
                </div>

                <Link href={`/teacher/group/${g.id}`} aria-label={`${g.number}모둠 자세히 보기`} className="block">
                  <div className="pointer-events-none">
                    <FlatMap terrainId={g.terrainId} facilities={g.facilities} landuse={g.landuse} terrainEdits={g.terrainEdits} />
                  </div>
                </Link>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                  <dt className="font-semibold">지금 단계</dt>
                  <dd>{stageLabel(g.openStage)}</dd>
                  <dt className="font-semibold">제출</dt>
                  <dd>
                    {STAGES.map((s) => `${s.stage}단계 ${g.stats.submitted[s.stage] ? "✔" : "–"}`).join(" · ")}
                  </dd>
                  <dt className="font-semibold">수첩</dt>
                  <dd>
                    {g.stats.requestCount}줄 중 {g.stats.metCount}줄 지켜짐
                  </dd>
                  <dt className="font-semibold">마지막 활동</dt>
                  <dd>{timeLabel(g.lastActivity)}</dd>
                  {g.openStage === 1 && surveyStatusText(g.survey) && (
                    <>
                      <dt className="font-semibold">주민 조사</dt>
                      <dd>{surveyStatusText(g.survey)}</dd>
                    </>
                  )}
                  {g.unreadComments > 0 && (
                    <>
                      <dt className="font-semibold">안 읽은 코멘트</dt>
                      <dd>{g.unreadComments}개</dd>
                    </>
                  )}
                </dl>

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

                {g.openStage === 1 && (
                  <SurveyControls
                    step={g.survey.step}
                    currentLabel={g.survey.currentName}
                    busy={busy}
                    onAction={(a) => void surveyAction("group", a, g.id)}
                  />
                )}

                {(g.recorderUsed.evidence || g.recorderUsed.map) && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">기록원 되묻기 한 번 더</span>
                    {g.recorderUsed.evidence && (
                      <button type="button" disabled={busy} onClick={() => reopenRecorder(g.id, "evidence")} className="rounded-md border-2 border-neutral-700 px-2 py-0.5">
                        문제(0-1)
                      </button>
                    )}
                    {g.recorderUsed.map && (
                      <button type="button" disabled={busy} onClick={() => reopenRecorder(g.id, "map")} className="rounded-md border-2 border-neutral-700 px-2 py-0.5">
                        지도(0-2)
                      </button>
                    )}
                  </div>
                )}

                {g.terrainEditList.length > 0 && (
                  <div className="text-sm">
                    <p className="font-semibold">바꾼 땅 {g.terrainEditList.length}칸</p>
                    <ul className="list-disc pl-5">
                      {g.terrainEditList.map((t) => (
                        <li key={`${t.x},${t.y}`}>
                          ({t.x}, {t.y}) 원래 {t.fromName} · {t.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {hasEvaluationText(g.evaluation) && (
                  <div className="text-sm">
                    <p className="font-semibold">세 기준 평가와 개선</p>
                    <ul className="list-disc pl-5">
                      <li>사용자 요구: {g.evaluation.needs.trim() || "-"}</li>
                      <li>환경과 조건: {g.evaluation.conditions.trim() || "-"}</li>
                      <li>지속가능성: {g.evaluation.sustainability.trim() || "-"}</li>
                      <li>개선한 것: {g.evaluation.improvement.trim() || "-"}</li>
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
