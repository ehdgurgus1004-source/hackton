"use client";

// 사회 1차시 주민 조사 학생 화면(DESIGN.md 14장 1-0, survey_step 1~4).
// 다음 주민으로 넘기는 단추는 없다. 교사가 넘기면 3초 안에 화면이 바뀐다.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import FlatMap from "@/components/map/FlatMap";
import styles from "@/components/stage1/survey.module.css";
import type { CentralProblemValue } from "@/components/stage1/SurveyOverview";
import { getSurveyResidents, SURVEY_EXPRESSIONS, SURVEY_LIMITS, SURVEY_MEMO_CHOICES } from "@/data/survey";
import { getTerrainGrid } from "@/lib/map";
import type { StudentLogin } from "@/lib/store";
import type { SurveyMark } from "@/lib/survey";

const POLL_MS = 3000;

export type SurveyData = {
  step: number | null;
  marks: SurveyMark[];
  centralProblem: CentralProblemValue | null;
};

export type SurveyApi = SurveyData & {
  postMark: (body: Record<string, unknown>) => Promise<{ ok: true } | { ok: false; error: string }>;
  saveCentralProblem: (value: CentralProblemValue) => Promise<{ ok: true } | { ok: false; error: string }>;
};

// 모둠의 주민 조사 단계와 점을 3초마다 읽는다. 단계는 서버(교사)가 정한다.
export function useSurveyData(enabled: boolean): SurveyApi {
  const [data, setData] = useState<SurveyData>({ step: null, marks: [], centralProblem: null });

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/group", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { surveyStep?: number; surveyMarks?: SurveyMark[]; state?: { centralProblem?: CentralProblemValue } };
      const next: SurveyData = {
        step: typeof body.surveyStep === "number" ? body.surveyStep : 0,
        marks: Array.isArray(body.surveyMarks) ? body.surveyMarks : [],
        centralProblem: body.state?.centralProblem ?? null,
      };
      setData((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
    } catch {
      // 다음 폴링에서 다시 읽는다.
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      await refresh();
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [enabled, refresh]);

  const send = useCallback(
    async (path: string, method: string, body: unknown) => {
      try {
        const res = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!res.ok) {
          const err = (await res.json().catch(() => null)) as { error?: string } | null;
          await refresh();
          return { ok: false as const, error: err?.error ?? "저장하지 못했어요. 다시 해 보세요." };
        }
        await refresh();
        return { ok: true as const };
      } catch {
        return { ok: false as const, error: "서버에 닿지 못했어요." };
      }
    },
    [refresh],
  );

  const postMark = useCallback((body: Record<string, unknown>) => send("/api/group/survey-marks", "POST", body), [send]);
  const saveCentralProblem = useCallback(
    (value: CentralProblemValue) => send("/api/group/state", "PUT", { patch: { centralProblem: value } }),
    [send],
  );

  return { ...data, postMark, saveCentralProblem };
}

// 내 자리(1~4번)는 이 기기에만 저장한다. 이름은 받지 않는다.
const seatKey = (login: StudentLogin) => `hackton.surveySeat.${login.classCode}.${login.groupNumber}`;
const seatListeners = new Set<() => void>();

function subscribeSeat(listener: () => void) {
  seatListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    seatListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function writeSeat(login: StudentLogin, seat: number | null) {
  if (seat === null) window.localStorage.removeItem(seatKey(login));
  else window.localStorage.setItem(seatKey(login), String(seat));
  seatListeners.forEach((l) => l());
}

const getServerSeat = () => undefined;

function newMarkId() {
  return `sm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function SurveyStage({ login, step, marks, postMark }: { login: StudentLogin; step: number; marks: SurveyMark[]; postMark: SurveyApi["postMark"] }) {
  const readSeat = useCallback(() => {
    const n = Number(window.localStorage.getItem(seatKey(login)));
    return n >= 1 && n <= 4 ? n : null;
  }, [login]);
  const seat = useSyncExternalStore(subscribeSeat, readSeat, getServerSeat);

  if (seat === undefined) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  if (seat === null) {
    return (
      <div className="flex flex-col items-center gap-4 border-2 border-neutral-900 bg-white p-6">
        <h2 className="text-xl font-bold">내 자리를 골라요</h2>
        <p className="text-center">모둠원이 한 명씩 주민을 맡아요. 1번 자리는 1번 주민, 2번 자리는 2번 주민을 만나요. 이름은 쓰지 않아요.</p>
        <div className="flex flex-wrap justify-center gap-3">
          {[1, 2, 3, 4].map((n) => (
            <button key={n} type="button" aria-pressed={false} className={styles.seat} onClick={() => writeSeat(login, n)}>
              {n}번
            </button>
          ))}
        </div>
      </div>
    );
  }

  return <SurveyScene key={step} login={login} step={step} seat={seat} marks={marks} postMark={postMark} />;
}

function SurveyScene({ login, step, seat, marks, postMark }: { login: StudentLogin; step: number; seat: number; marks: SurveyMark[]; postMark: SurveyApi["postMark"] }) {
  const resident = useMemo(() => getSurveyResidents(login.terrainId).find((r) => r.seat === step), [login.terrainId, step]);
  const grid = useMemo(() => getTerrainGrid(login.terrainId), [login.terrainId]);
  const [lineIndex, setLineIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);

  if (!resident) return <p className="p-8 text-center">주민 자료를 찾지 못했어요.</p>;

  const mine = seat === step;
  const current = marks.filter((m) => m.residentNo === step);
  const selected = current.find((m) => m.id === selectedId) ?? null;
  const memoText = selected ? (draft?.id === selected.id ? draft.text : selected.memo) : "";
  const lines = resident.lines;
  const shownLines = lines.slice(0, lineIndex + 1);
  const finished = lineIndex >= lines.length - 1;
  const portraitFailed = !resident.portrait;

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    const r = await postMark({ residentNo: step, seat, ...body });
    setBusy(false);
    setNotice(r.ok ? "" : r.error);
    return r.ok;
  }

  async function handleCell(x: number, y: number) {
    if (!mine || busy) return;
    const kind = grid[y][x];
    const here = current.find((m) => m.x === x && m.y === y);
    if (moving && selected) {
      if (kind === "W" || kind === "L") return setNotice("물 위에는 점을 찍을 수 없어요.");
      if (await run({ op: "update", id: selected.id, x, y, memo: selected.memo })) setMoving(false);
      return;
    }
    if (here) {
      setSelectedId(here.id);
      setNotice("");
      return;
    }
    if (kind === "W" || kind === "L") return setNotice("물 위에는 점을 찍을 수 없어요.");
    if (current.length >= SURVEY_LIMITS.marksPerResident) return setNotice(`점은 ${SURVEY_LIMITS.marksPerResident}개까지 찍을 수 있어요.`);
    const id = newMarkId();
    if (await run({ op: "add", id, x, y, memo: "" })) setSelectedId(id);
  }

  async function saveMemo(text: string) {
    if (!selected) return;
    const memo = text.slice(0, SURVEY_LIMITS.memoMax);
    if (memo === selected.memo) return;
    await run({ op: "update", id: selected.id, x: selected.x, y: selected.y, memo });
  }

  async function removeSelected() {
    if (!selected) return;
    if (await run({ op: "remove", id: selected.id, x: selected.x, y: selected.y, memo: selected.memo })) {
      setSelectedId(null);
      setMoving(false);
    }
  }

  const expr = SURVEY_EXPRESSIONS[lines[lineIndex].expr];

  return (
    <div className="flex flex-col gap-4 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-neutral-900 bg-white px-3 py-2">
        <p className="font-bold">
          주민 조사 {step}/4 · 지금은 {step}번 주민을 만나는 시간이에요
        </p>
        <p className="flex items-center gap-2 text-sm">
          내 자리: <b>{seat}번</b>
          <button type="button" className="underline" onClick={() => writeSeat(login, null)}>
            자리 바꾸기
          </button>
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <section className="flex flex-col gap-3 border-2 border-neutral-900 bg-white p-3" aria-label={`${step}번 주민`}>
          <div className="flex items-center gap-3">
            <div className={styles.portrait} aria-hidden>
              {portraitFailed ? "🧑" : <PortraitImage src={resident.portrait} />}
            </div>
            <div>
              <h2 className="text-lg font-bold">
                {step}번 주민 · {resident.name}
              </h2>
              <p className="text-sm">{resident.intro}</p>
              <p className="mt-1 inline-block rounded bg-neutral-200 px-1.5 text-xs font-bold">가상 인물</p>
            </div>
          </div>

          <button
            type="button"
            className={styles.dialog}
            disabled={finished}
            onClick={() => setLineIndex((i) => Math.min(i + 1, lines.length - 1))}
            aria-label={finished ? "이야기를 모두 읽었어요" : "눌러서 다음 말 듣기"}
          >
            <span className="inline-flex items-center gap-1.5 self-start rounded bg-neutral-100 px-2 py-0.5 text-sm font-bold">
              <span aria-hidden>{expr.emoji}</span>
              {expr.label}
            </span>
            {shownLines.map((l, i) => (
              <span key={i} className={`${styles.line} ${i === lineIndex ? styles.lineNow : ""}`}>
                {l.text}
              </span>
            ))}
            <span className="text-sm text-neutral-600">
              {finished ? "이야기를 모두 들었어요." : `눌러서 다음 말 듣기 (${lineIndex + 1}/${lines.length})`}
            </span>
          </button>
        </section>

        <div className="flex flex-col gap-3">
          <FlatMap
            terrainId={login.terrainId}
            surveyLayer={{ dots: current }}
            selectedCell={selected ? { x: selected.x, y: selected.y } : null}
            onCellClick={mine ? (x, y) => void handleCell(x, y) : undefined}
          />
          <p role="status" aria-live="polite" className="min-h-6 text-center font-bold text-red-700">
            {notice}
          </p>

          {mine ? (
            <section className="flex flex-col gap-2 border-2 border-neutral-900 bg-white p-3">
              <h3 className="font-bold">
                {resident.name}님이 불편해 보이는 곳에 점을 찍어요 ({current.length}/{SURVEY_LIMITS.marksPerResident})
              </h3>
              {moving ? (
                <p className="text-sm font-bold">옮길 칸을 누르세요.</p>
              ) : !selected ? (
                <p className="text-sm text-neutral-700">지도의 칸을 누르면 점이 찍혀요. 찍은 점을 다시 누르면 메모를 쓰거나 옮기고 지울 수 있어요.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-sm">
                    고른 점: ({selected.x}, {selected.y}) · 메모는 비워도 돼요.
                  </p>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="메모 고르기">
                    {SURVEY_MEMO_CHOICES.map((c) => (
                      <button key={c} type="button" aria-pressed={selected.memo === c} className={styles.chip} disabled={busy} onClick={() => void saveMemo(c)}>
                        {c}
                      </button>
                    ))}
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="text-sm font-bold">내가 쓰기 ({memoText.length}/{SURVEY_LIMITS.memoMax}자)</span>
                    <input
                      value={memoText}
                      maxLength={SURVEY_LIMITS.memoMax}
                      onChange={(e) => setDraft({ id: selected.id, text: e.target.value })}
                      onBlur={() => void saveMemo(memoText)}
                      onKeyDown={(e) => e.key === "Enter" && void saveMemo(memoText)}
                      className="border-2 border-neutral-500 p-2"
                    />
                  </label>
                  <p className="text-sm font-bold text-red-800">이름이나 연락처는 쓰지 마세요.</p>
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} onClick={() => setMoving(true)} className="border-2 border-neutral-900 px-3 py-1 font-bold">
                      점 옮기기
                    </button>
                    <button type="button" disabled={busy} onClick={() => void removeSelected()} className="border-2 border-neutral-900 px-3 py-1 font-bold">
                      점 지우기
                    </button>
                  </div>
                </div>
              )}
              {moving && (
                <button type="button" onClick={() => setMoving(false)} className="self-start text-sm underline">
                  옮기기 그만두기
                </button>
              )}
            </section>
          ) : (
            <p className="border-2 border-dashed border-neutral-400 p-3 text-center">
              지금은 {step}번 자리의 친구가 점을 찍어요. 지도에서 점이 찍히는 것을 함께 봐요. (점 {current.length}개)
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// 초상 파일이 없으면 회색 사람 모양으로 바꾼다.
function PortraitImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span>🧑</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" onError={() => setFailed(true)} />;
}
