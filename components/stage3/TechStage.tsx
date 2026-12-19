"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import DialogBox from "@/components/stage3/DialogBox";
import EvaluationPanel from "@/components/stage3/EvaluationPanel";
import FacilityPalette from "@/components/stage3/FacilityPalette";
import NotebookPanel from "@/components/stage3/NotebookPanel";
import ShowCityPanel from "@/components/stage3/ShowCityPanel";
import MapWorkspace from "@/components/map/MapWorkspace";
import { DragGhost, PlacementBar, usePlacement } from "@/components/map/usePlacement";
import { getResidents, RESIDENT_BY_ID } from "@/data/residents";
import { evaluationFacts, EVALUATION_MISSING_MESSAGE, isEvaluationComplete, normalizeEvaluation } from "@/lib/evaluation";
import { updateInterviewMessage } from "@/lib/finalCheck";
import { getTerrainGrid, LANDUSE_KINDS, LANDUSE_ORDER } from "@/lib/map";
import { issueCells } from "@/lib/mapEdit";
import type { PlacedFacility, RuleInput } from "@/lib/rules";
import { applyTerrainEdits, canClear, decideTerrainTap, withTerrainEdit, withoutTerrainEdit } from "@/lib/terrainEdit";
import type { ClearableKind, TerrainEdits } from "@/lib/terrainEdit";
import { TerrainReasonDialog, TerrainToolPanel } from "@/components/stage3/TerrainTool";
import { afterChange, HAND_RAISE_TEXT, type PendingQuestion } from "@/lib/stage3";
import { askResident } from "@/lib/residentFetch";
import { getMapResidents } from "@/lib/survey";
import {
  readGroupState,
  saveSnapshot,
  sendDemoStep,
  readDemoScene,
  subscribeGroupState,
  writeGroupState,
  type GroupState,
  type StudentLogin,
} from "@/lib/store";

const getServerSnapshot = () => undefined;
const newDecisionId = () => `d-${Date.now().toString(36)}`;

// aiResidentIds: 인물 자료가 있어 AI로 말할 수 있는 주민. 나머지 주민은 7장의 고정 질문으로만 말한다.
export default function TechStage({ login, aiResidentIds }: { login: StudentLogin; aiResidentIds: string[] }) {
  const subscribe = useCallback((l: () => void) => subscribeGroupState(l), []);
  const getSnapshot = useCallback(() => readGroupState(login), [login]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const grid = useMemo(() => getTerrainGrid(login.terrainId), [login.terrainId]);
  const residents = useMemo(() => getResidents(login.terrainId), [login.terrainId]);
  const mapResidents = useMemo(() => getMapResidents(login.terrainId), [login.terrainId]);

  const [openResident, setOpenResident] = useState<string | null>(null);
  // 최종 검토 화면: 누른 장면 번호를 적어 두어, 시연에서 장면이 바뀌면 저절로 닫힌다.
  const [reviewAt, setReviewAt] = useState<number | null>(null);
  const getScene = useCallback(() => readDemoScene(login), [login]);
  const demoScene = useSyncExternalStore(subscribeGroupState, getScene, () => 1);
  const reviewing = reviewAt === demoScene || demoScene === 4;
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [asking, setAsking] = useState<Set<string>>(() => new Set());

  // 9장 kind 2: 새로 걸린 질문을 주민의 말투로 바꾼다. 실패하거나 8초를 넘기면 서버가 고정 질문을 돌려주고,
  // 연결이 끊기면 처음 넣어 둔 고정 질문을 그대로 둔다.
  const rewriteQuestion = useCallback(
    async (question: PendingQuestion, requests: GroupState["requests"]) => {
      const request = question.requestId ? requests.find((r) => r.id === question.requestId) : undefined;
      setAsking((cur) => new Set(cur).add(question.key));
      const result = await askResident({
        kind: 2,
        residentId: question.residentId,
        facilityId: question.facilityId,
        ruleId: question.ruleId,
        from: question.terrainFrom,
        request: request && { facilityId: request.facilityId, relation: request.relation, distance: request.distance },
      });
      setAsking((cur) => {
        const next = new Set(cur);
        next.delete(question.key);
        return next;
      });
      if (!result.ok || result.text === question.text) return;
      const cur = readGroupState(login);
      if (!cur.pending.some((p) => p.key === question.key && p.text === question.text)) return;
      writeGroupState(login, {
        ...cur,
        pending: cur.pending.map((p) => (p.key === question.key ? { ...p, text: result.text } : p)),
      });
    },
    [login],
  );

  const ruleInput = useCallback(
    (s: GroupState, facilities: PlacedFacility[], edits: TerrainEdits = s.terrainEdits): RuleInput => ({
      grid: applyTerrainEdits(grid, edits),
      terrainEdits: edits,
      landuse: s.landuse,
      requests: s.requests,
      residents,
      facilities,
    }),
    [grid, residents],
  );

  const commitFacilities = useCallback(
    (s: GroupState, next: PlacedFacility[]) => {
      const { question, hitCounts } = afterChange(ruleInput(s, s.facilities), ruleInput(s, next), s.hitCounts);
      const isNew = question !== null && !s.pending.some((p) => p.key === question.key);
      const pending = isNew ? [...s.pending, question] : s.pending;
      writeGroupState(login, { ...s, facilities: next, hitCounts, pending });
      if (isNew && aiResidentIds.includes(question.residentId)) void rewriteQuestion(question, s.requests);
    },
    [login, ruleInput, aiResidentIds, rewriteQuestion],
  );

  const residentsWithQuestion = useMemo(() => new Set((state?.pending ?? []).map((p) => p.residentId)), [state?.pending]);

  const [terrainTool, setTerrainTool] = useState(false);
  const [askCell, setAskCell] = useState<{ x: number; y: number; from: ClearableKind } | null>(null);

  const ruleGrid = useMemo(() => applyTerrainEdits(grid, state?.terrainEdits), [grid, state?.terrainEdits]);

  const placement = usePlacement({ grid: ruleGrid, residents, state, commit: commitFacilities, onResident: handleResidentClick });

  const issues = useMemo(
    () =>
      state
        ? issueCells(
            { grid: ruleGrid, terrainEdits: state.terrainEdits, landuse: state.landuse, facilities: state.facilities, requests: state.requests, residents },
            residents,
          )
        : [],
    [state, ruleGrid, residents],
  );

  const facts = useMemo(
    () =>
      state
        ? evaluationFacts({ grid: ruleGrid, terrainEdits: state.terrainEdits, landuse: state.landuse, facilities: state.facilities, requests: state.requests, residents })
        : null,
    [state, ruleGrid, residents],
  );

  // 땅이 바뀐 뒤에 새로 걸린 것을 센다. 되돌리면 그 칸의 묻지 않은 T8 질문도 지운다.
  function commitTerrain(s: GroupState, nextEdits: TerrainEdits, undoneKey?: string) {
    const { question, hitCounts } = afterChange(ruleInput(s, s.facilities), ruleInput(s, s.facilities, nextEdits), s.hitCounts);
    const isNew = question !== null && !s.pending.some((p) => p.key === question.key);
    const kept = undoneKey ? s.pending.filter((p) => p.key !== `T8:${undoneKey}`) : s.pending;
    writeGroupState(login, { ...s, terrainEdits: nextEdits, hitCounts, pending: isNew ? [...kept, question] : kept });
    if (isNew && aiResidentIds.includes(question.residentId)) void rewriteQuestion(question, s.requests);
  }

  function handleTerrainTap(x: number, y: number) {
    if (!state) return;
    const tap = decideTerrainTap(
      { grid, landuse: state.landuse, facilities: state.facilities, residents, terrainEdits: state.terrainEdits },
      x,
      y,
    );
    if (tap.kind === "blocked") placement.showNotice(tap.message, { x, y });
    else if (tap.kind === "ask") setAskCell({ x, y, from: tap.from });
    else {
      commitTerrain(state, withoutTerrainEdit(state.terrainEdits, x, y), `${x},${y}`);
      placement.showNotice("땅을 되돌렸어요");
    }
  }

  function handleSaveTerrain(reason: string) {
    const cur = readGroupState(login);
    if (!askCell) return;
    const next = withTerrainEdit(cur.terrainEdits, askCell.x, askCell.y, askCell.from, reason);
    // 창이 열려 있는 사이에 친구가 먼저 바꿨을 수 있어서 다시 확인한다.
    const check = canClear(
      { grid, landuse: cur.landuse, facilities: cur.facilities, residents, terrainEdits: cur.terrainEdits },
      askCell.x,
      askCell.y,
    );
    setAskCell(null);
    if (!check.ok) placement.showNotice(check.message);
    else if (next) commitTerrain(cur, next);
  }

  const onCellTap = (cell: { x: number; y: number }) => (terrainTool ? handleTerrainTap(cell.x, cell.y) : placement.handleCellTap(cell));

  if (!state || !facts) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  const openQuestion = openResident ? state.pending.find((p) => p.residentId === openResident) : undefined;
  const handRaise = state.pending.some((p) => p.handRaise);
  function handleResidentClick(residentId: string) {
    if (state?.pending.some((p) => p.residentId === residentId)) {
      setOpenResident(residentId);
    } else {
      placement.showNotice(`${RESIDENT_BY_ID[residentId]?.name ?? "주민"}에게서 온 질문은 아직 없어요`);
    }
  }

  function handleDecide(action: "fix" | "keep", reason: string) {
    if (!state || !openQuestion) return;
    writeGroupState(login, {
      ...state,
      pending: state.pending.filter((p) => p.key !== openQuestion.key),
      decisions: [
        ...state.decisions,
        {
          id: newDecisionId(),
          ruleId: openQuestion.ruleId,
          requestId: openQuestion.requestId,
          facilityId: openQuestion.facilityId,
          x: openQuestion.x,
          y: openQuestion.y,
          action,
          reason,
        },
      ],
    });
    setOpenResident(null);
  }

  function handleSubmit() {
    if (!state) return;
    if (state.pending.length > 0) {
      setSubmitMessage("아직 답하지 않은 주민의 질문이 있어요. 지도의 ! 를 눌러 보세요.");
      return;
    }
    if (state.requests.some((r) => !(state.selfCheck[r.id] ?? "").trim())) {
      setSubmitMessage("수첩의 줄마다 근거를 한 줄씩 써 주세요.");
      return;
    }
    if (!isEvaluationComplete(state.evaluation)) {
      setSubmitMessage(EVALUATION_MISSING_MESSAGE);
      return;
    }
    if (!state.reflection.trim()) {
      setSubmitMessage("문제에 대한 답을 써 주세요.");
      return;
    }
    const submitted = { ...state, submittedAt: new Date().toISOString() };
    writeGroupState(login, submitted);
    saveSnapshot(login, 3, submitted);
    setSubmitMessage("제출했어요. 지금 지도가 장면 3으로 저장되었어요.");
  }

  if (reviewing) {
    return (
      <EvaluationPanel
        state={state}
        facts={facts}
        onEvaluation={(key, text) =>
          writeGroupState(login, { ...state, evaluation: { ...normalizeEvaluation(state.evaluation), [key]: text } })
        }
        onVerdict={(id, kind, basis) =>
          writeGroupState(login, { ...state, interview: updateInterviewMessage(state.interview, id, { verdict: { kind, basis } }) })
        }
        onBack={() => {
          setReviewAt(null);
          if (demoScene === 4) sendDemoStep(login, "prev");
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-56">
      {handRaise && (
        <p role="alert" className="border-2 border-neutral-900 bg-yellow-300 px-3 py-2 text-center font-bold">
          ✋ {HAND_RAISE_TEXT}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)_18rem]">
        <div className="flex flex-col gap-3">
          <FacilityPalette
            selected={placement.selected}
            onPointerDown={(type, e) => {
              setTerrainTool(false);
              placement.startPaletteDrag(type, e);
            }}
          />
          <TerrainToolPanel
            active={terrainTool}
            edits={state.terrainEdits}
            onToggle={() => {
              setTerrainTool((v) => !v);
              placement.setSelected(null);
              placement.clearSelectedFacility();
            }}
          />
        </div>

        <div className="flex flex-col gap-2">
          <MapWorkspace
            terrainId={login.terrainId}
            facilities={state.facilities}
            landuse={state.landuse}
            terrainEdits={state.terrainEdits}
            residents={mapResidents}
            residentsWithQuestion={residentsWithQuestion}
            issueCells={issues}
            highlight={placement.highlight}
            flash={placement.flash}
            selectedCell={placement.selectedCell}
            selectedFacilityId={placement.selectedFacility?.id ?? null}
            draggingId={placement.draggingId}
            hint3D={terrainTool ? "땅 고르기 중: 숲이나 산 칸을 짧게 누르세요." : "칸을 짧게 누르면 골라져요. 끌면 돌아가고, 두 손가락으로 크게·작게 봐요."}
            onCell3DTap={onCellTap}
            onCell3DHover={terrainTool ? undefined : placement.handleHover}
            onFlatCellClick={(x, y) => onCellTap({ x, y })}
            onResidentClick={handleResidentClick}
            onFacilityPointerDown={placement.startMapDrag}
          />
          <PlacementBar p={placement} />
          <p role="status" aria-live="polite" className="min-h-6 text-center font-bold text-red-700">
            {placement.notice ?? ""}
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="토지이용 보는 법">
            {LANDUSE_ORDER.map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span className="inline-block h-4 w-4 border border-neutral-800" style={{ backgroundColor: LANDUSE_KINDS[k].color }} />
                {LANDUSE_KINDS[k].name}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span aria-hidden>🧑</span> 주민의 집
            </li>
          </ul>
          <ShowCityPanel residents={residents.filter((r) => aiResidentIds.includes(r.id))} />
        </div>

        <NotebookPanel
          state={state}
          residents={residents}
          submitMessage={submitMessage}
          onSelfCheck={(requestId, evidence) =>
            writeGroupState(login, { ...state, selfCheck: { ...state.selfCheck, [requestId]: evidence } })
          }
          onReflection={(reflection) => writeGroupState(login, { ...state, reflection })}
          onReview={() => setReviewAt(demoScene)}
          onSubmit={handleSubmit}
        />
      </div>

      <DragGhost p={placement} />

      {askCell && <TerrainReasonDialog cell={askCell} onSave={handleSaveTerrain} onCancel={() => setAskCell(null)} />}

      {openQuestion && RESIDENT_BY_ID[openQuestion.residentId] && (
        <DialogBox
          key={`${openQuestion.key}:${asking.has(openQuestion.key) ? "wait" : "ready"}`}
          resident={RESIDENT_BY_ID[openQuestion.residentId]}
          question={openQuestion}
          loading={asking.has(openQuestion.key)}
          onDecide={handleDecide}
        />
      )}
    </div>
  );
}
