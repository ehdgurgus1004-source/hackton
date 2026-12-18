"use client";

// 사회 1차시 주민 조사 학생 화면(DESIGN.md 14장 1-0, survey_step 1~4).
// 3D 마을에 주민이 서 있고, 교사가 넘기면 다음 주민이 말을 걸어온다. 학생이 단계를 넘기는 단추는 없다.
// AI는 쓰지 않는다. 주민의 말은 고정 대사이고, 학생은 불편 스티커를 지도 칸에 붙인다. 옳고 그름은 따지지 않는다.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import FlatMap from "@/components/map/FlatMap";
import type { Villager3D } from "@/components/map/Map3D";
import { Map3D, Map3DErrorBoundary, useWebGL } from "@/components/map/map3dLoader";
import ResidentPortrait from "@/components/ResidentPortrait";
import styles from "@/components/stage1/survey.module.css";
import type { CentralProblemValue } from "@/components/stage1/SurveyOverview";
import { getSurveyResidents, SURVEY_EXPRESSIONS, SURVEY_LIMITS, type SurveyResident } from "@/data/survey";
import { getTerrainGrid } from "@/lib/map";
import type { StudentLogin } from "@/lib/store";
import { applyPending, stickerOf, SURVEY_STICKERS, villagerSpot, type PendingMark, type SurveyMark, type SurveyMarkOp } from "@/lib/survey";

const POLL_MS = 3000;
const TYPE_MS = 28;

export type SurveyData = {
  step: number | null;
  marks: SurveyMark[];
  centralProblem: CentralProblemValue | null;
};

type SendResult = { ok: true } | { ok: false; error: string };

export type SurveyApi = SurveyData & {
  postMark: (body: Record<string, unknown>) => Promise<SendResult>;
  saveCentralProblem: (value: CentralProblemValue) => Promise<SendResult>;
};

type PendingEntry = PendingMark & { key: number; doneSeq: number | null };

// 모둠의 주민 조사 단계와 점을 3초마다 읽는다. 단계는 서버(교사)가 정한다.
// 붙이기와 떼기는 먼저 화면에 보이고(낙관적 갱신), 서버가 거절하면 되돌린다.
// 서버가 확인하기 전에 시작한 폴링 결과는 방금 한 일을 덮어쓰지 못한다.
export function useSurveyData(enabled: boolean): SurveyApi {
  const [data, setData] = useState<SurveyData>({ step: null, marks: [], centralProblem: null });
  const [pending, setPending] = useState<PendingEntry[]>([]);
  const startSeq = useRef(0);
  const appliedSeq = useRef(0);
  const entryKey = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const refresh = useCallback(async () => {
    const mySeq = ++startSeq.current;
    try {
      const res = await fetch("/api/group", { cache: "no-store" });
      if (!res.ok || mySeq < appliedSeq.current) return;
      const body = (await res.json()) as { surveyStep?: number; surveyMarks?: SurveyMark[]; state?: { centralProblem?: CentralProblemValue } };
      if (mySeq < appliedSeq.current) return;
      appliedSeq.current = mySeq;
      const next: SurveyData = {
        step: typeof body.surveyStep === "number" ? body.surveyStep : 0,
        marks: Array.isArray(body.surveyMarks) ? body.surveyMarks : [],
        centralProblem: body.state?.centralProblem ?? null,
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

  return { ...data, marks, postMark, saveCentralProblem };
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

type Tool = string | null; // 스티커 글자, "erase"(떼기), 또는 고르지 않음

function SurveyScene({ login, step, seat, marks, postMark }: { login: StudentLogin; step: number; seat: number; marks: SurveyMark[]; postMark: SurveyApi["postMark"] }) {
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
  const stickers3D = current.map((m) => {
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
            <FlatMap terrainId={login.terrainId} surveyLayer={{ dots: current }} onCellClick={(x, y) => handleCell(x, y)} />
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

      {mine ? (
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
    </div>
  );
}

// 화면 아래의 큰 말상자와 큰 초상. 글자가 차례로 나오고, 누르면 바로 다 보인다. 다 보인 뒤에 누르면 다음 줄로 넘어간다.
function DialogBox({
  resident,
  className = "",
  onProgress,
  onClose,
}: {
  resident: SurveyResident;
  className?: string;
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
          {done ? (last ? "▶ 닫기" : "▶ 다음") : "눌러서 한 번에 보기"} ({idx + 1}/{lines.length})
        </span>
      </button>
    </div>
  );
}
