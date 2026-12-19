"use client";

// 사회 1차시 주민 조사 학생 화면(DESIGN.md 14장 1-0, survey_step 1~4).
// 3D 마을에 주민이 서 있고, 교사가 넘기면 다음 주민이 말을 걸어온다. 학생이 단계를 넘기는 단추는 없다.
// 대사를 다 들으면 질문 선택지와 직접 묻기가 열리고, 주고받은 말은 주민마다 대화 기록으로 남는다(선택지는 AI 없이 돌고, 직접 묻기만 서버가 AI로 답한다).
// 학생은 불편 스티커를 지도 칸에 붙인다. 옳고 그름은 따지지 않는다.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import FlatMap from "@/components/map/FlatMap";
import type { Villager3D } from "@/components/map/Map3D";
import { Map3D, Map3DErrorBoundary, useWebGL } from "@/components/map/map3dLoader";
import ResidentPortrait from "@/components/ResidentPortrait";
import styles from "@/components/stage1/survey.module.css";
import type { CentralProblemValue } from "@/components/stage1/SurveyOverview";
import { getSurveyResidents, SURVEY_EXPRESSIONS, SURVEY_LIMITS, type SurveyResident } from "@/data/survey";
import { getTerrainGrid } from "@/lib/map";
import { askResident } from "@/lib/residentFetch";
import { DEMO_STEP_EVENT, type StudentLogin } from "@/lib/store";
import { applyPending, shownStepMarks, stickerOf, SURVEY_STICKERS, villagerSpot, type PendingMark, type SurveyMark, type SurveyMarkOp } from "@/lib/survey";
import {
  appendTalk,
  closestAnswer,
  getSurveyDialogue,
  mergeTalks,
  parseSurveyTalks,
  SURVEY_ASK_MAX_LENGTH,
  type DialogueChoice,
  type ResidentDialogue,
  type SurveyTalks,
  type TalkEntry,
} from "@/lib/surveyTalk";

const POLL_MS = 3000;
const TYPE_MS = 28;

export type SurveyData = {
  step: number | null;
  marks: SurveyMark[];
  centralProblem: CentralProblemValue | null;
  talks: SurveyTalks;
};

type SendResult = { ok: true } | { ok: false; error: string };

export type SurveyApi = SurveyData & {
  postMark: (body: Record<string, unknown>) => Promise<SendResult>;
  saveCentralProblem: (value: CentralProblemValue) => Promise<SendResult>;
  addTalk: (residentId: string, entries: TalkEntry[]) => Promise<SendResult>;
};

type PendingEntry = PendingMark & { key: number; doneSeq: number | null };

// 모둠의 주민 조사 단계와 점을 3초마다 읽는다. 단계는 서버(교사)가 정한다.
// 붙이기와 떼기는 먼저 화면에 보이고(낙관적 갱신), 서버가 거절하면 되돌린다.
// 서버가 확인하기 전에 시작한 폴링 결과는 방금 한 일을 덮어쓰지 못한다.
export function useSurveyData(enabled: boolean): SurveyApi {
  const [data, setData] = useState<SurveyData>({ step: null, marks: [], centralProblem: null, talks: {} });
  const [localTalks, setLocalTalks] = useState<SurveyTalks>({});
  const [pending, setPending] = useState<PendingEntry[]>([]);
  const startSeq = useRef(0);
  const appliedSeq = useRef(0);
  const entryKey = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const talkQueue = useRef<Promise<unknown>>(Promise.resolve());
  const latestTalks = useRef<SurveyTalks>({});

  const refresh = useCallback(async () => {
    const mySeq = ++startSeq.current;
    try {
      const res = await fetch("/api/group", { cache: "no-store" });
      if (!res.ok || mySeq < appliedSeq.current) return;
      const body = (await res.json()) as {
        surveyStep?: number;
        surveyMarks?: SurveyMark[];
        state?: { centralProblem?: CentralProblemValue; surveyTalks?: unknown };
      };
      if (mySeq < appliedSeq.current) return;
      appliedSeq.current = mySeq;
      const next: SurveyData = {
        step: typeof body.surveyStep === "number" ? body.surveyStep : 0,
        marks: Array.isArray(body.surveyMarks) ? body.surveyMarks : [],
        centralProblem: body.state?.centralProblem ?? null,
        talks: parseSurveyTalks(body.state?.surveyTalks) ?? {},
      };
      setData((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
      setPending((p) => {
        const keep = p.filter((e) => e.doneSeq === null || mySeq <= e.doneSeq);
        return keep.length === p.length ? p : keep;
      });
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

  useEffect(() => {
    if (!enabled) return;
    const onDemo = () => void refresh();
    window.addEventListener(DEMO_STEP_EVENT, onDemo);
    return () => window.removeEventListener(DEMO_STEP_EVENT, onDemo);
  }, [enabled, refresh]);

  const send = useCallback(
    async (path: string, method: string, body: unknown): Promise<SendResult> => {
      try {
        const res = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!res.ok) {
          const err = (await res.json().catch(() => null)) as { error?: string } | null;
          void refresh();
          return { ok: false, error: err?.error ?? "저장하지 못했어요. 다시 해 보세요." };
        }
        void refresh();
        return { ok: true };
      } catch {
        return { ok: false, error: "서버에 닿지 못했어요." };
      }
    },
    [refresh],
  );

  const postMark = useCallback(
    (body: Record<string, unknown>): Promise<SendResult> => {
      const key = ++entryKey.current;
      const entry: PendingEntry = {
        key,
        op: body.op as SurveyMarkOp,
        mark: {
          id: String(body.id),
          residentNo: Number(body.residentNo),
          seat: Number(body.seat),
          x: Number(body.x),
          y: Number(body.y),
          memo: typeof body.memo === "string" ? body.memo : "",
        },
        doneSeq: null,
      };
      setPending((p) => [...p, entry]);
      // 같은 점에 대한 요청이 뒤바뀌지 않게 차례로 보낸다. 화면은 기다리지 않는다.
      const run = async (): Promise<SendResult> => {
        try {
          const res = await fetch("/api/group/survey-marks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (!res.ok) {
            const err = (await res.json().catch(() => null)) as { error?: string } | null;
            setPending((p) => p.filter((e) => e.key !== key));
            void refresh();
            return { ok: false, error: err?.error ?? "저장하지 못했어요. 다시 해 보세요." };
          }
          const seq = startSeq.current;
          setPending((p) => p.map((e) => (e.key === key ? { ...e, doneSeq: seq } : e)));
          void refresh();
          return { ok: true };
        } catch {
          setPending((p) => p.filter((e) => e.key !== key));
          return { ok: false, error: "서버에 닿지 못했어요." };
        }
      };
      const result = queue.current.then(run);
      queue.current = result.catch(() => undefined);
      return result;
    },
    [refresh],
  );

  const saveCentralProblem = useCallback(
    (value: CentralProblemValue) => send("/api/group/state", "PUT", { patch: { centralProblem: value } }),
    [send],
  );

  const marks = useMemo(() => applyPending(data.marks, pending), [data.marks, pending]);
  const talks = useMemo(() => mergeTalks(localTalks, data.talks), [localTalks, data.talks]);

  useEffect(() => {
    latestTalks.current = talks;
  }, [talks]);

  // 주고받은 말은 먼저 화면에 남기고, 모둠 state의 surveyTalks로 차례로 저장한다(새 DB 표 없음).
  const addTalk = useCallback(
    (residentId: string, entries: TalkEntry[]): Promise<SendResult> => {
      const next = { ...latestTalks.current, [residentId]: appendTalk(latestTalks.current[residentId] ?? [], ...entries) };
      latestTalks.current = next;
      setLocalTalks(next);
      const result = talkQueue.current.then(() => send("/api/group/state", "PUT", { patch: { surveyTalks: latestTalks.current } }));
      talkQueue.current = result.catch(() => undefined);
      return result;
    },
    [send],
  );

  return { ...data, marks, talks, postMark, saveCentralProblem, addTalk };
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

type SceneProps = { login: StudentLogin; step: number; marks: SurveyMark[]; postMark: SurveyApi["postMark"]; talks: SurveyTalks; addTalk: SurveyApi["addTalk"] };

export default function SurveyStage({ login, step, marks, postMark, talks, addTalk }: SceneProps) {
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

  return <SurveyScene login={login} step={step} seat={seat} marks={marks} postMark={postMark} talks={talks} addTalk={addTalk} />;
}

type Tool = string | null; // 스티커 글자, "erase"(떼기), 또는 고르지 않음

function SurveyScene({ login, step, seat, marks, postMark, talks, addTalk }: SceneProps & { seat: number }) {
  const residents = useMemo(() => getSurveyResidents(login.terrainId), [login.terrainId]);
  const resident = residents.find((r) => r.seat === step);
  const grid = useMemo(() => getTerrainGrid(login.terrainId), [login.terrainId]);
  const canUse3D = useWebGL();
  const [broken, setBroken] = useState(false);
  const [mapKey, setMapKey] = useState(0);
  const [talk, setTalk] = useState<"alert" | "open" | "closed">("alert");
  const [talkSeat, setTalkSeat] = useState(step);
  const [talkRun, setTalkRun] = useState(0);
  const [heard, setHeard] = useState(0);
  const [tool, setTool] = useState<Tool>(null);
  const [notice, setNotice] = useState("");

  // 주민이 바뀌면 대화만 처음부터 한다. 3D 지도(Canvas)는 다시 만들지 않는다.
  const [shownStep, setShownStep] = useState(step);
  if (shownStep !== step) {
    setShownStep(step);
    setTalk("alert");
    setTalkSeat(step);
    setTalkRun(0);
    setHeard(0);
    setTool(null);
    setNotice("");
  }

  // 처음부터 주민 모두가 마을에 있고, 지금 차례인 주민만 active(느낌표와 폴짝)다.
  const villagers = useMemo<Villager3D[]>(
    () =>
      residents.map((r) => ({ id: r.residentId, seat: r.seat, name: r.name, active: r.seat === step, ...villagerSpot(login.terrainId, r.seat) })),
    [residents, step, login.terrainId],
  );

  if (!resident) return <p className="p-8 text-center">주민 자료를 찾지 못했어요.</p>;

  const mine = seat === step;
  const current = marks.filter((m) => m.residentNo === step);
  const talkResident = residents.find((r) => r.seat === talkSeat) ?? resident;
  // 이야기를 듣기 전에는 지도와 '붙인 스티커' 줄에 이름표를 미리 보이지 않는다(시연 자료나 다른 기기에서 붙인 것 포함).
  const shown = shownStepMarks(marks, step, heard);
  const stickers3D = shown.map((m) => {
    const s = stickerOf(m.memo);
    return { id: m.id, x: m.x, y: m.y, emoji: s.emoji, text: s.short };
  });
  const use3D = canUse3D && !broken;

  function say(text: string) {
    setNotice(text);
  }

  function post(body: Record<string, unknown>) {
    void postMark({ residentNo: step, seat, ...body }).then((r) => {
      if (!r.ok) say(r.error);
    });
  }

  function openTalk(forSeat = step) {
    setTalkSeat(forSeat);
    setTalkRun((n) => n + 1);
    setTalk("open");
  }

  function closeTalk() {
    // 지난 주민의 이야기를 다시 본 뒤에는, 아직 못 들은 지금 주민의 알림으로 돌아간다.
    setTalk(talkSeat !== step && heard === 0 ? "alert" : "closed");
  }

  function handleCell(x: number, y: number) {
    const onVillager = villagers.find((v) => v.x === x && v.y === y);
    if (onVillager && ((talk === "alert" && onVillager.active) || tool === null)) {
      if (onVillager.seat > step) return say(`${onVillager.name}님은 아직 말을 걸어오지 않았어요. 차례가 되면 만나요.`);
      say("");
      openTalk(onVillager.seat);
      return;
    }
    if (!mine) return;
    if (tool === null) return say("아래에서 스티커를 먼저 골라요.");
    const kind = grid[y][x];
    const here = current.find((m) => m.x === x && m.y === y);
    if (tool === "erase") {
      if (!here) return say("뗄 스티커를 누르세요.");
      say("");
      return post({ op: "remove", id: here.id, x: here.x, y: here.y, memo: here.memo });
    }
    if (kind === "W" || kind === "L") return say("물 위에는 스티커를 붙일 수 없어요.");
    if (here) {
      say("");
      if (here.memo === tool) return post({ op: "remove", id: here.id, x: here.x, y: here.y, memo: here.memo });
      return post({ op: "update", id: here.id, x, y, memo: tool });
    }
    if (current.length >= SURVEY_LIMITS.marksPerResident) return say(`스티커는 ${SURVEY_LIMITS.marksPerResident}개까지 붙일 수 있어요. 떼기로 하나를 떼어 보세요.`);
    say("");
    post({ op: "add", id: newMarkId(), x, y, memo: tool });
  }

  const talkNode =
    talk === "open" ? (
      <DialogBox
        key={talkRun}
        resident={talkResident}
        hasChoices={talkSeat === step && !!getSurveyDialogue(login.terrainId, talkResident.residentId)}
        className={use3D ? styles.talkAbs : ""}
        onProgress={(i) => {
          if (talkSeat === step) setHeard((h) => Math.max(h, i + 1));
        }}
        onClose={closeTalk}
      />
    ) : null;

  const alertNode =
    talk === "alert" ? (
      <button type="button" className={styles.alertBanner} onClick={() => openTalk()}>
        ❗ {resident.name}님이 말을 걸어왔다! <span className="block text-base font-bold">눌러서 이야기를 들어요</span>
      </button>
    ) : null;

  const placed = (
    <>
      {use3D ? (
        <div className={`${styles.stage} ${styles.stage3d}`}>
          <Map3DErrorBoundary
            key={mapKey}
            onError={() => {
              setBroken(true);
              setMapKey((k) => k + 1);
            }}
          >
            <Map3D
              terrainId={login.terrainId}
              facilities={[]}
              landuse={{}}
              residents={[]}
              problemCells={[]}
              villagers={villagers}
              stickers={stickers3D}
              onCellTap={(cell) => handleCell(cell.x, cell.y)}
              onFatal={() => setBroken(true)}
            />
          </Map3DErrorBoundary>
          {alertNode}
          {talkNode}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className={`${styles.stage} relative`}>
            {alertNode}
            <FlatMap terrainId={login.terrainId} surveyLayer={{ dots: shown }} onCellClick={(x, y) => handleCell(x, y)} />
          </div>
          {talkNode}
          {stickers3D.length > 0 && (
            <p className="text-sm">
              붙인 스티커: {stickers3D.map((s) => `${s.emoji} ${s.text}`).join(" · ")}
            </p>
          )}
        </div>
      )}
    </>
  );

  const lines = resident.lines.slice(0, heard);
  const dialogue = getSurveyDialogue(login.terrainId, resident.residentId);
  const pastResidents = residents.filter((r) => r.seat < step && (talks[r.residentId]?.length ?? 0) > 0);

  return (
    <div className="flex flex-col gap-3 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-neutral-900 bg-white px-3 py-2">
        <p className="font-bold">
          주민 조사 {step}/4 · 지금은 {step}번 주민 {resident.name}님이 말을 걸어오는 시간이에요
        </p>
        <p className="flex items-center gap-2 text-sm">
          내 자리: <b>{seat}번</b>
          <button type="button" className="underline" onClick={() => writeSeat(login, null)}>
            자리 바꾸기
          </button>
        </p>
      </div>

      <p className="text-center text-sm text-neutral-700">
        마을에는 주민 4명이 살고 있어요. ❗가 뜬 주민이 지금 말을 거는 주민이에요. 이미 만난 주민을 누르면 이야기를 다시 볼 수 있어요.
      </p>

      {placed}

      <p role="status" aria-live="polite" className="min-h-6 text-center font-bold text-red-700">
        {notice}
      </p>

      {heard === 0 ? (
        <p className="border-2 border-dashed border-neutral-400 p-3 text-center">먼저 주민의 이야기를 들어요.</p>
      ) : mine ? (
        <section className="flex flex-col gap-2 border-2 border-neutral-900 bg-white p-3" aria-label="불편 스티커">
          <h3 className="font-bold">
            불편 스티커 ({current.length}/{SURVEY_LIMITS.marksPerResident})
          </h3>
          <p className="text-sm text-neutral-700">
            {resident.name}님의 말에서 불편한 일을 찾아 보세요. 스티커를 고르고, 지도에서 그 일이 있을 것 같은 칸을 누르면 붙어요. 같은 칸을 다시 누르면 떨어져요.
          </p>
          <div className={styles.stickerGrid} role="group" aria-label="스티커 고르기">
            {SURVEY_STICKERS.map((s) => (
              <button key={s.label} type="button" aria-pressed={tool === s.label} className={styles.sticker} onClick={() => setTool(tool === s.label ? null : s.label)}>
                <span className={styles.stickerIcon} aria-hidden>
                  {s.emoji}
                </span>
                {s.short}
              </button>
            ))}
            <button type="button" aria-pressed={tool === "erase"} className={styles.sticker} onClick={() => setTool(tool === "erase" ? null : "erase")}>
              <span className={styles.stickerIcon} aria-hidden>
                🧽
              </span>
              떼기
            </button>
          </div>
        </section>
      ) : (
        <p className="border-2 border-dashed border-neutral-400 p-3 text-center">
          지금은 {step}번 자리의 친구가 스티커를 붙여요. 지도에 스티커가 붙는 것을 함께 봐요. (스티커 {current.length}개)
        </p>
      )}

      <section className="flex flex-col gap-2 border-2 border-neutral-400 bg-white p-3" aria-label="주민이 한 말">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">{resident.name}님이 한 말</h3>
          {talk !== "open" && (
            <button type="button" onClick={() => openTalk()} className="border-2 border-neutral-900 px-3 py-1 font-bold">
              {talk === "alert" ? "이야기 듣기" : "다시 듣기"}
            </button>
          )}
        </div>
        {lines.length === 0 ? (
          <p className="text-sm text-neutral-600">이야기를 들으면 여기에 남아요.</p>
        ) : (
          <ol className="flex flex-col gap-1 text-sm">
            {lines.map((l, i) => (
              <li key={i} className={styles.line}>
                <span aria-hidden>{SURVEY_EXPRESSIONS[l.expr].emoji} </span>
                {l.text}
              </li>
            ))}
          </ol>
        )}
      </section>

      {dialogue && heard >= resident.lines.length ? (
        <TalkPanel
          key={resident.residentId}
          resident={resident}
          dialogue={dialogue}
          entries={talks[resident.residentId] ?? []}
          onAdd={(entries) => void addTalk(resident.residentId, entries)}
        />
      ) : dialogue ? (
        <p className="border-2 border-dashed border-neutral-400 p-3 text-center text-sm text-neutral-700">
          {resident.name}님의 이야기를 끝까지 들으면 궁금한 것을 물어볼 수 있어요.
        </p>
      ) : null}

      {pastResidents.length > 0 && (
        <section className="flex flex-col gap-2 border-2 border-neutral-400 bg-white p-3" aria-label="지난 주민과 나눈 대화">
          <h3 className="font-bold">지난 주민과 나눈 대화</h3>
          {pastResidents.map((r) => (
            <details key={r.residentId} className="border border-neutral-400 p-2">
              <summary className="cursor-pointer font-bold">{r.name}님과 나눈 대화</summary>
              <TalkLog name={r.name} entries={talks[r.residentId] ?? []} />
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

function TalkLog({ name, entries }: { name: string; entries: TalkEntry[] }) {
  if (entries.length === 0) return <p className="text-sm text-neutral-600">아직 나눈 대화가 없어요.</p>;
  return (
    <ol className="flex flex-col gap-1 text-sm" aria-label={`${name}님과 나눈 대화`}>
      {entries.map((e, i) => (
        <li key={i} className={e.role === "student" ? "self-end border-r-4 border-blue-700 bg-blue-50 px-2 py-1 text-right" : "self-start border-l-4 border-neutral-500 bg-neutral-50 px-2 py-1"}>
          <b>{e.role === "student" ? "우리 모둠" : name}</b>: {e.text}
        </li>
      ))}
    </ol>
  );
}

// 주민 이야기를 다 들은 뒤의 대화. 학생이 직접 묻고 서버가 AI 주민으로 답하는 것이 중심이고, 준비된 질문은 작은 예시로만 보인다.
// 서버가 AI가 꺼졌다고 알려 주면(aiOff) 그때부터 AI 없이 도는 선택지 대화로 돌아간다.
function TalkPanel({
  resident,
  dialogue,
  entries,
  onAdd,
}: {
  resident: SurveyResident;
  dialogue: ResidentDialogue;
  entries: TalkEntry[];
  onAdd: (entries: TalkEntry[]) => void;
}) {
  const [options, setOptions] = useState<DialogueChoice[]>(dialogue.choices);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [aiOff, setAiOff] = useState(false);

  function nextOptions(choice: DialogueChoice) {
    setOptions(choice.next && choice.next.length > 0 ? choice.next : dialogue.choices);
  }

  function choose(choice: DialogueChoice) {
    setNotice("");
    onAdd([
      { role: "student", text: choice.ask },
      { role: "resident", text: choice.answer },
    ]);
    nextOptions(choice);
  }

  async function ask() {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setNotice("");
    const result = await askResident({
      kind: 4,
      residentId: resident.residentId,
      question: text,
      history: entries.slice(-10).map((e) => ({ role: e.role, text: e.text })),
    });
    setBusy(false);
    if (result.ok) {
      if (result.aiOff) setAiOff(true);
      onAdd([
        { role: "student", text },
        { role: "resident", text: result.text },
      ]);
      setQuestion("");
      return;
    }
    if (result.network) {
      onAdd([
        { role: "student", text },
        { role: "resident", text: closestAnswer(text, dialogue).text },
      ]);
      setQuestion("");
      return;
    }
    if (result.choicesOnly) setAiOff(true);
    setNotice(result.error);
  }

  const examples = (
    <div className="flex flex-wrap items-center gap-1 text-sm" role="group" aria-label="예시 질문">
      <span className="text-neutral-600">이렇게 물어볼 수도 있어요:</span>
      {options.map((c) => (
        <button
          key={c.ask}
          type="button"
          disabled={busy}
          className="border border-neutral-400 px-2 py-0.5 text-left text-neutral-700 disabled:opacity-50"
          onClick={() => {
            setQuestion(c.ask.slice(0, SURVEY_ASK_MAX_LENGTH));
            nextOptions(c);
          }}
        >
          {c.ask}
        </button>
      ))}
    </div>
  );

  return (
    <section className="flex flex-col gap-3 border-2 border-neutral-900 bg-white p-3" aria-label={`${resident.name}님과 이야기하기`}>
      <h3 className="font-bold">{resident.name}님과 이야기하기</h3>
      <div className="max-h-72 overflow-y-auto" tabIndex={0}>
        {entries.length === 0 ? (
          <p className="text-sm text-neutral-600">{aiOff ? "궁금한 것을 골라 물어보면 대화가 여기에 남아요." : "궁금한 것을 우리 말로 물어보세요. 대화가 여기에 남아요."}</p>
        ) : (
          <TalkLog name={resident.name} entries={entries} />
        )}
      </div>
      {aiOff ? (
        <>
          <p className="text-sm text-neutral-700">지금은 주민이 준비된 이야기만 할 수 있어요. 아래 질문을 골라 물어보세요.</p>
          <div className="flex flex-col gap-2" role="group" aria-label="질문 고르기">
            {options.map((c) => (
              <button key={c.ask} type="button" className="border-2 border-neutral-900 bg-yellow-100 px-3 py-2 text-left font-bold" onClick={() => choose(c)}>
                💬 {c.ask}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask();
            }}
          >
            <label className="flex min-w-48 flex-1 flex-col gap-1 font-bold">
              {resident.name}님께 묻고 싶은 것 ({question.length}/{SURVEY_ASK_MAX_LENGTH})
              <textarea
                value={question}
                maxLength={SURVEY_ASK_MAX_LENGTH}
                rows={2}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void ask();
                  }
                }}
                placeholder="궁금한 것을 자유롭게 써 보세요. 주민의 대답을 듣고 이어서 또 물어봐요."
                className="resize-none border-2 border-neutral-900 px-2 py-2 text-base font-normal"
              />
            </label>
            <button type="submit" disabled={busy || !question.trim()} className="border-2 border-neutral-900 bg-neutral-900 px-4 py-2 font-bold text-white disabled:opacity-50">
              {busy ? "답을 기다려요…" : "물어보기"}
            </button>
          </form>
          {examples}
        </>
      )}
      <p role="status" aria-live="polite" className="min-h-5 text-sm font-bold text-red-700">
        {notice}
      </p>
      <p className="text-xs text-neutral-600">가상 인물이 하는 말이에요. 이름, 사진, 전화번호는 쓰지 않아요.</p>
    </section>
  );
}

// 화면 아래의 큰 말상자와 큰 초상. 글자가 차례로 나오고, 누르면 바로 다 보인다. 다 보인 뒤에 누르면 다음 줄로 넘어간다.
function DialogBox({
  resident,
  className = "",
  hasChoices,
  onProgress,
  onClose,
}: {
  resident: SurveyResident;
  className?: string;
  hasChoices: boolean;
  onProgress: (lineIndex: number) => void;
  onClose: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const [chars, setChars] = useState(0);
  const lines = resident.lines;
  const line = lines[idx];
  const done = chars >= line.text.length;
  const last = idx >= lines.length - 1;
  const expr = SURVEY_EXPRESSIONS[line.expr];

  useEffect(() => {
    onProgress(idx);
  }, [idx, onProgress]);

  useEffect(() => {
    if (done) return;
    const timer = window.setInterval(() => setChars((c) => c + 1), TYPE_MS);
    return () => window.clearInterval(timer);
  }, [done, idx]);

  function advance() {
    if (!done) return setChars(line.text.length);
    if (last) return onClose();
    setIdx(idx + 1);
    setChars(0);
  }

  return (
    <div className={`${styles.talk} ${className}`}>
      <div className={styles.talkHead}>
        <ResidentPortrait residentId={resident.residentId} portrait={resident.portrait} name={resident.name} className={styles.bigPortrait} />
        <div className={styles.badges}>
          <span className={styles.badge}>
            <span aria-hidden>{expr.emoji}</span>
            {expr.label}
          </span>
          <span className={`${styles.badge} ${styles.badgeSoft}`}>가상 인물</span>
        </div>
      </div>
      <button type="button" className={styles.talkBox} onClick={advance} aria-label={`${resident.name}: ${line.text}`}>
        <span className={styles.nameTag}>{resident.name}</span>
        <span aria-hidden>{line.text.slice(0, chars)}</span>
        <span className={styles.nextHint} aria-hidden>
          {done ? (last ? (hasChoices ? "▶ 닫고 질문하기" : "▶ 닫기") : "▶ 다음") : "눌러서 한 번에 보기"} ({idx + 1}/{lines.length})
        </span>
      </button>
    </div>
  );
}
