"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import MapWorkspace from "@/components/map/MapWorkspace";
import { cellAtPoint } from "@/components/map/cellPick";
import ProblemModal from "@/components/stage1/ProblemModal";
import RecorderBox from "@/components/stage1/RecorderBox";
import { overlapOf, SurveyReadOnly } from "@/components/stage1/SurveyOverview";
import type { SurveyData } from "@/components/stage1/SurveyStage";
import { getResidents } from "@/data/residents";
import type { LanduseKind, ProblemType } from "@/data/seeds";
import { TERRAINS } from "@/data/terrains";
import { CELL_KINDS, getTerrainGrid, LANDUSE_KINDS, LANDUSE_ORDER } from "@/lib/map";
import {
  MAX_PROBLEMS,
  MAX_TEXT_LENGTH,
  paintCell,
  RECORDER_FIXED_QUESTIONS,
  socialSubmitProblem,
  WATER_PAINT_MESSAGE,
  type Problem,
  type RecorderStep,
  type RecorderTurn,
} from "@/lib/social";
import {
  readGroupState,
  saveSnapshot,
  subscribeGroupState,
  writeGroupState,
  type GroupState,
  type StudentLogin,
} from "@/lib/store";

type Tool = "problem" | LanduseKind | "erase";

const getServerSnapshot = () => undefined;

export default function SocialStage({ login, survey }: { login: StudentLogin; survey?: SurveyData }) {
  const subscribe = useCallback((l: () => void) => subscribeGroupState(l), []);
  const getSnapshot = useCallback(() => readGroupState(login), [login]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const terrain = TERRAINS[login.terrainId];
  const grid = useMemo(() => getTerrainGrid(login.terrainId), [login.terrainId]);
  const residents = useMemo(() => getResidents(login.terrainId), [login.terrainId]);

  const [tool, setTool] = useState<Tool>("problem");
  const [painting, setPainting] = useState(false);
  const [openCell, setOpenCell] = useState<{ x: number; y: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<RecorderStep | null>(null);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [showSurveyLayer, setShowSurveyLayer] = useState(false);
  const noticeTimer = useRef<number | null>(null);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 1800);
  }, []);

  // 언제나 가장 새 상태를 읽어서 고친다(끄는 동안이나 기다리는 동안 덮어쓰지 않도록).
  const update = useCallback(
    (change: (s: GroupState) => GroupState) => writeGroupState(login, change(readGroupState(login))),
    [login],
  );

  const paintAt = useCallback(
    (x: number, y: number) => {
      if (tool === "problem") return;
      const s = readGroupState(login);
      const result = paintCell(grid, s.landuse, x, y, tool);
      if (!result.ok) showNotice(WATER_PAINT_MESSAGE);
      if (result.landuse !== s.landuse) writeGroupState(login, { ...s, landuse: result.landuse });
    },
    [tool, grid, login, showNotice],
  );

  useEffect(() => {
    if (!painting) return;
    const onMove = (e: PointerEvent) => {
      const cell = cellAtPoint(e.clientX, e.clientY);
      if (cell) paintAt(cell.x, cell.y);
    };
    const onUp = () => setPainting(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [painting, paintAt]);

  if (!state) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  const openProblem = openCell ? (state.problems.find((p) => p.x === openCell.x && p.y === openCell.y) ?? null) : null;
  const paintedCount = Object.keys(state.landuse).length;

  function handleMapPointerDown(e: ReactPointerEvent) {
    if (tool === "problem") return;
    const cell = cellAtPoint(e.clientX, e.clientY);
    if (!cell) return;
    e.preventDefault();
    paintAt(cell.x, cell.y);
    setPainting(true);
  }

  // 3D 지도에서 칸을 짧게 눌렀을 때: 문제 찍기 또는 한 칸 칠하기(3D에서는 끌면 카메라가 돌아간다).
  function handleCell3DTap(cell: { x: number; y: number }) {
    if (tool === "problem") handleCellClick(cell.x, cell.y);
    else paintAt(cell.x, cell.y);
  }

  function handleCellClick(x: number, y: number) {
    if (tool !== "problem") return;
    const exists = state?.problems.some((p) => p.x === x && p.y === y);
    if (!exists && (state?.problems.length ?? 0) >= MAX_PROBLEMS) {
      showNotice(`문제는 ${MAX_PROBLEMS}개까지 찍을 수 있어요.`);
      return;
    }
    setOpenCell({ x, y });
  }

  function saveProblem(type: ProblemType, evidence: string) {
    if (!openCell) return;
    const cell = openCell;
    update((s) => {
      const found = s.problems.find((p) => p.x === cell.x && p.y === cell.y);
      const problems: Problem[] = found
        ? s.problems.map((p) => (p.id === found.id ? { ...p, type, evidence } : p))
        : [...s.problems, { id: `p-${Date.now().toString(36)}`, x: cell.x, y: cell.y, type, evidence }];
      return { ...s, problems };
    });
    setOpenCell(null);
  }

  function deleteProblem() {
    if (!openCell) return;
    const cell = openCell;
    update((s) => ({ ...s, problems: s.problems.filter((p) => !(p.x === cell.x && p.y === cell.y)) }));
    setOpenCell(null);
  }

  function setTurn(step: RecorderStep, turn: RecorderTurn | undefined) {
    update((s) => {
      const recorder = { ...s.recorder };
      if (turn) recorder[step] = turn;
      else delete recorder[step];
      return { ...s, recorder };
    });
  }

  // 되묻기는 모둠마다 한 번. 누르자마자 고정 질문으로 기록해 두어 다시 눌리지 않게 하고,
  // 서버의 질문이 오면 바꾼다. 서버가 요청을 받지 않으면(빈 칸, 개인 정보) 기록을 되돌린다.
  async function askRecorder(step: RecorderStep) {
    const s = readGroupState(login);
    if (s.recorder[step] || waiting) return;
    const fixed = RECORDER_FIXED_QUESTIONS[step];
    const turn: RecorderTurn = { question: fixed, fallback: true, answer: "", decision: null, askedAt: new Date().toISOString() };
    setTurn(step, turn);
    setWaiting(step);

    const body =
      step === "evidence"
        ? { kind: 0, step, terrainId: login.terrainId, problems: s.problems.map(({ type, evidence }) => ({ type, evidence })) }
        : { kind: 0, step, terrainId: login.terrainId, problems: s.problems, landuse: s.landuse, landuseReason: s.landuseReason };

    try {
      const res = await fetch("/api/resident", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 400 || res.status === 422) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setTurn(step, undefined);
        showNotice(data?.error ?? "보낼 내용을 다시 확인해 주세요.");
        return;
      }
      if (!res.ok || !res.body) return;
      const text = await res.text();
      for (const line of text.split("\n")) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as { type: string; text?: string; fallback?: boolean };
        if (event.type === "done" && event.text) {
          const question = event.text;
          const fallback = Boolean(event.fallback);
          update((cur) => {
            const t = cur.recorder[step];
            return t ? { ...cur, recorder: { ...cur.recorder, [step]: { ...t, question, fallback } } } : cur;
          });
        }
      }
    } catch {
      // 연결이 끊기면 고정 질문을 그대로 둔다.
    } finally {
      setWaiting(null);
    }
  }

  function updateTurn(step: RecorderStep, change: Partial<RecorderTurn>) {
    update((s) => {
      const t = s.recorder[step];
      return t ? { ...s, recorder: { ...s.recorder, [step]: { ...t, ...change } } } : s;
    });
  }

  function handleSubmit() {
    const s = readGroupState(login);
    if (survey) {
      const c = survey.centralProblem;
      if (!c || !c.type || c.cells.length === 0 || !c.reason.trim()) {
        setSubmitMessage("조사에서 정한 중심 문제를 적어 주세요.");
        return;
      }
    }
    const problem = socialSubmitProblem(s);
    if (problem) {
      setSubmitMessage(problem);
      return;
    }
    const submitted = { ...s, socialSubmittedAt: new Date().toISOString() };
    writeGroupState(login, submitted);
    saveSnapshot(login, 1, submitted);
    setSubmitMessage("제출했어요. 지금 지도가 장면 1로 저장되었어요. 2단계로 넘어가세요.");
  }

  const toolButton = (t: Tool, label: string, swatch?: string) => (
    <button
      key={t}
      type="button"
      aria-pressed={tool === t}
      onClick={() => setTool(t)}
      className={`flex items-center gap-1.5 border-2 border-neutral-900 px-2 py-1.5 ${tool === t ? "bg-neutral-900 text-white" : "bg-white"}`}
    >
      {swatch && <span className="inline-block h-4 w-4 border border-neutral-800" style={{ backgroundColor: swatch }} />}
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-4 pb-16">
      {survey && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-neutral-400 bg-neutral-50 px-3 py-1.5 text-sm">
          <p>
            {survey.centralProblem ? (
              <>
                우리 모둠의 중심 문제: <b>{survey.centralProblem.type}</b> — {survey.centralProblem.reason}
              </>
            ) : (
              "우리 모둠의 중심 문제: 아직 적지 않았어요."
            )}
          </p>
          <button
            type="button"
            aria-pressed={showSurveyLayer}
            onClick={() => setShowSurveyLayer((v) => !v)}
            className={`border-2 border-neutral-900 px-2 py-0.5 font-bold ${showSurveyLayer ? "bg-neutral-900 text-white" : "bg-white"}`}
          >
            조사 점 참고 {showSurveyLayer ? "끄기" : "켜기"}
          </button>
        </div>
      )}
      {survey && showSurveyLayer && (
        <details open className="border-2 border-neutral-400 bg-white p-2">
          <summary className="cursor-pointer font-bold">참고용 종합 지도 (주민 조사)</summary>
          <div className="mt-2 max-w-xl">
            <SurveyReadOnly terrainId={login.terrainId} marks={survey.marks} centralProblem={survey.centralProblem} />
          </div>
        </details>
      )}
      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)_19rem]">
        <details open className="h-fit border-2 border-neutral-900 bg-white p-3">
          <summary className="cursor-pointer text-lg font-bold">지형 카드 · {terrain.name}</summary>
          <p className="mt-2 text-sm">{terrain.description}</p>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {terrain.card.map((row) => (
                <tr key={row.label} className="border-t border-neutral-300 align-top">
                  <th className="py-1 pr-2 text-left font-bold whitespace-nowrap">{row.label}</th>
                  <td className="py-1">
                    {row.value}
                    <span className="block text-xs text-neutral-500">출처: {row.source}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="mt-3 font-bold">이 땅에 사는 주민 (가상 인물)</h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {residents.map((r) => (
              <li key={r.id}>
                <b>{r.name}</b> · {r.intro}
              </li>
            ))}
          </ul>
        </details>

        <div className="flex flex-col gap-2">
          <MapWorkspace
            terrainId={login.terrainId}
            landuse={state.landuse}
            problemCells={state.problems.map((p) => ({ x: p.x, y: p.y, label: p.type }))}
            surveyLayer={
              survey && showSurveyLayer && survey.marks.length > 0
                ? { dots: survey.marks, overlap: overlapOf(survey.marks), picked: survey.centralProblem?.cells }
                : undefined
            }
            defaultView="flat"
            showLanduse3D
            showProblems3D
            hint3D="칸을 짧게 누르면 칠하거나 문제를 찍어요. 끌면 지도가 돌아가요. 많이 칠할 때는 평면도가 편해요."
            onCell3DTap={handleCell3DTap}
            onFlatCellClick={tool === "problem" ? handleCellClick : undefined}
            onFlatPointerDown={handleMapPointerDown}
          />
          <p role="status" aria-live="polite" className="min-h-6 text-center font-bold text-red-700">
            {notice ?? ""}
          </p>
          <p className="text-center text-sm text-neutral-600">
            {tool === "problem"
              ? "문제가 있다고 본 칸을 누르세요. 찍은 칸을 다시 누르면 고치거나 지울 수 있어요."
              : tool === "erase"
                ? "지울 칸을 누르거나 끌어 보세요."
                : `${LANDUSE_KINDS[tool].name}(으)로 칠할 칸을 누르거나 끌어 보세요.`}
          </p>
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm" aria-label="토지이용 보는 법">
            {LANDUSE_ORDER.map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span className="inline-block h-4 w-4 border border-neutral-800" style={{ backgroundColor: LANDUSE_KINDS[k].color }} />
                {LANDUSE_KINDS[k].name}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-4 w-4 border-2 border-red-600" /> 찍은 문제
            </li>
          </ul>
        </div>

        <div className="flex flex-col gap-3">
          <section className="flex flex-col gap-2 border-2 border-neutral-900 bg-white p-3">
            <h2 className="font-bold">① 문제 찍기</h2>
            <div className="flex flex-wrap gap-2">{toolButton("problem", "📍 문제 찍기")}</div>
            {state.problems.length === 0 ? (
              <p className="text-sm text-neutral-600">아직 찍은 문제가 없어요.</p>
            ) : (
              <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
                {state.problems.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="text-left underline" onClick={() => { setTool("problem"); setOpenCell({ x: p.x, y: p.y }); }}>
                      <b>{p.type}</b> · {p.evidence}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <RecorderBox
            buttonLabel="기록원에게 보여 주기"
            turn={state.recorder.evidence}
            waiting={waiting === "evidence"}
            disabledReason={state.problems.length === 0 ? "지도에 문제를 1개 이상 찍고 근거를 써 주세요." : null}
            decisionLabels={{ fix: "문제를 고칠래요", keep: "이대로 둘래요" }}
            onAsk={() => void askRecorder("evidence")}
            onAnswer={(answer) => updateTurn("evidence", { answer })}
            onDecide={(decision) => updateTurn("evidence", { decision })}
          />

          <section className="flex flex-col gap-2 border-2 border-neutral-900 bg-white p-3">
            <h2 className="font-bold">② 토지이용 칠하기</h2>
            <div className="flex flex-wrap gap-2">
              {LANDUSE_ORDER.map((k) => toolButton(k, LANDUSE_KINDS[k].name, LANDUSE_KINDS[k].color))}
              {toolButton("erase", "🧽 지우개")}
            </div>
            <p className="text-sm text-neutral-600">칠한 칸 {paintedCount}개</p>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-bold">구역을 이렇게 나눈 이유</span>
              <textarea
                value={state.landuseReason}
                maxLength={MAX_TEXT_LENGTH}
                rows={3}
                onChange={(e) => update((s) => ({ ...s, landuseReason: e.target.value }))}
                className="border-2 border-neutral-500 p-2"
              />
            </label>
          </section>

          <RecorderBox
            buttonLabel="지도 보여 주기"
            turn={state.recorder.map}
            waiting={waiting === "map"}
            disabledReason={
              state.problems.length === 0
                ? "지도에 문제를 1개 이상 찍어 주세요."
                : paintedCount === 0
                  ? "토지이용을 먼저 칠해 주세요."
                  : null
            }
            decisionLabels={{ fix: "지도를 고칠래요", keep: "이대로 둘래요" }}
            onAsk={() => void askRecorder("map")}
            onAnswer={(answer) => updateTurn("map", { answer })}
            onDecide={(decision) => updateTurn("map", { decision })}
          />

          <section className="flex flex-col gap-2 border-2 border-neutral-900 bg-white p-3">
            <h2 className="font-bold">③ 문제 목록 쓰고 제출</h2>
            <label className="flex flex-col gap-1">
              <span className="text-sm">우리 모둠이 이 땅에서 풀 문제를 중요한 차례로 써요.</span>
              <textarea
                value={state.problemList}
                maxLength={MAX_TEXT_LENGTH}
                rows={3}
                onChange={(e) => update((s) => ({ ...s, problemList: e.target.value }))}
                className="border-2 border-neutral-500 p-2"
              />
            </label>
            <button type="button" onClick={handleSubmit} className="border-2 border-neutral-900 bg-neutral-900 px-3 py-2 font-bold text-white">
              1단계 제출
            </button>
            {state.socialSubmittedAt && !submitMessage && <p className="text-sm text-neutral-600">제출한 적이 있어요. 고친 뒤 다시 제출할 수 있어요.</p>}
            {submitMessage && (
              <p role="status" className="text-sm font-bold">
                {submitMessage}
              </p>
            )}
          </section>
        </div>
      </div>

      {openCell && (
        <ProblemModal
          key={`${openCell.x},${openCell.y}`}
          cell={{ ...openCell, terrainName: CELL_KINDS[grid[openCell.y][openCell.x]].name }}
          existing={openProblem}
          onSave={saveProblem}
          onDelete={deleteProblem}
          onCancel={() => setOpenCell(null)}
        />
      )}
    </div>
  );
}
