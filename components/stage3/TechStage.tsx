"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import DialogBox from "@/components/stage3/DialogBox";
import FacilityPalette from "@/components/stage3/FacilityPalette";
import NotebookPanel from "@/components/stage3/NotebookPanel";
import MapWorkspace from "@/components/map/MapWorkspace";
import type { CellMark } from "@/components/map/FlatMap";
import { cellAtPoint } from "@/components/map/cellPick";
import { FACILITY_BY_ID, type FacilityId } from "@/data/facilities";
import { getResidents, RESIDENT_BY_ID } from "@/data/residents";
import { getTerrainGrid, LANDUSE_KINDS, LANDUSE_ORDER } from "@/lib/map";
import { issueCells } from "@/lib/mapEdit";
import {
  decideDrop,
  decideTap,
  planPlace,
  planRemove,
  previewPlace,
  type DragSource,
} from "@/lib/placement";
import type { Cell, PlacedFacility, RuleInput } from "@/lib/rules";
import { afterChange, HAND_RAISE_TEXT } from "@/lib/stage3";
import {
  readGroupState,
  saveSnapshot,
  subscribeGroupState,
  writeGroupState,
  type GroupState,
  type StudentLogin,
} from "@/lib/store";

type Drag = DragSource & { startX: number; startY: number };

const getServerSnapshot = () => undefined;
const MOVE_THRESHOLD = 6;

export default function TechStage({ login }: { login: StudentLogin }) {
  const subscribe = useCallback((l: () => void) => subscribeGroupState(l), []);
  const getSnapshot = useCallback(() => readGroupState(login), [login]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const grid = useMemo(() => getTerrainGrid(login.terrainId), [login.terrainId]);
  const residents = useMemo(() => getResidents(login.terrainId), [login.terrainId]);

  const [drag, setDrag] = useState<Drag | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [highlight, setHighlight] = useState<CellMark | null>(null);
  const [flash, setFlash] = useState<{ x: number; y: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<FacilityId | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<Cell | null>(null);
  const [openResident, setOpenResident] = useState<string | null>(null);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const showNotice = useCallback((text: string, cell?: { x: number; y: number }) => {
    setNotice(text);
    setFlash(cell ?? null);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => {
      setNotice(null);
      setFlash(null);
    }, 1600);
  }, []);

  const ruleInput = useCallback(
    (s: GroupState, facilities: PlacedFacility[]): RuleInput => ({
      grid,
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
      const pending =
        question && !s.pending.some((p) => p.key === question.key) ? [...s.pending, question] : s.pending;
      writeGroupState(login, { ...s, facilities: next, hitCounts, pending });
    },
    [login, ruleInput],
  );

  const tryPlace = useCallback(
    (s: GroupState, type: FacilityId, x: number, y: number, moving?: PlacedFacility) => {
      const plan = planPlace({ grid, residents, facilities: s.facilities }, type, x, y, moving);
      if (!plan.ok) {
        showNotice(plan.message, plan.cell);
        return false;
      }
      if (plan.changed) commitFacilities(s, plan.next);
      return true;
    },
    [grid, residents, commitFacilities, showNotice],
  );

  // 끄는 동안 창 전체의 pointer 이벤트를 듣는다(HTML5 drag 대신 pointer 이벤트).
  // 놓는 자리는 평면도 칸이든 3D 칸이든 cellAtPoint가 찾는다.
  useEffect(() => {
    if (!drag || !state) return;
    const typeOf = drag.from === "palette" ? drag.type : drag.facility.type;

    function onMove(e: PointerEvent) {
      if (!drag || !state) return;
      const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > MOVE_THRESHOLD;
      if (moved !== drag.moved) setDrag({ ...drag, moved });
      setPointer({ x: e.clientX, y: e.clientY });
      const cell = cellAtPoint(e.clientX, e.clientY);
      if (!cell) {
        setHighlight(null);
        return;
      }
      const ignore = drag.from === "map" ? drag.facility.id : undefined;
      setHighlight({ ...cell, tone: previewPlace({ grid, residents, facilities: state.facilities }, typeOf, cell, ignore) });
    }

    function onUp(e: PointerEvent) {
      if (!drag || !state) return;
      const action = decideDrop(drag, cellAtPoint(e.clientX, e.clientY));
      if (action.kind === "togglePalette") {
        setSelected((cur) => (cur === action.type ? null : action.type));
        setSelectedFacilityId(null);
      } else if (action.kind === "place") {
        tryPlace(state, action.type, action.x, action.y, action.moving);
      } else if (action.kind === "remove") {
        commitFacilities(state, planRemove(state.facilities, action.facility.id));
        showNotice(`지도에서 뺐어요: ${FACILITY_BY_ID[action.facility.type].name}`);
      }
      setDrag(null);
      setPointer(null);
      setHighlight(null);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [drag, state, grid, residents, tryPlace, commitFacilities, showNotice]);

  const issues = useMemo(
    () =>
      state
        ? issueCells({ grid, landuse: state.landuse, facilities: state.facilities, requests: state.requests, residents }, residents)
        : [],
    [state, grid, residents],
  );

  if (!state) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  const residentsWithQuestion = new Set(state.pending.map((p) => p.residentId));
  const openQuestion = openResident ? state.pending.find((p) => p.residentId === openResident) : undefined;
  const handRaise = state.pending.some((p) => p.handRaise);
  // 다른 모둠원이 지운 시설을 고르고 있었다면 고르기를 푼다.
  const selectedFacility = selectedFacilityId ? state.facilities.find((f) => f.id === selectedFacilityId) : undefined;

  function startPaletteDrag(type: FacilityId, e: ReactPointerEvent) {
    e.preventDefault();
    setDrag({ from: "palette", type, startX: e.clientX, startY: e.clientY, moved: false });
  }

  function startMapDrag(facility: PlacedFacility, e: ReactPointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDrag({ from: "map", facility, startX: e.clientX, startY: e.clientY, moved: false });
  }

  // 3D에서 칸을 짧게 누르거나 평면도 칸을 눌렀을 때. 무엇을 할지는 decideTap이 정한다.
  function handleCellTap(cell: Cell) {
    if (!state) return;
    const action = decideTap(
      { type: selected, facilityId: selectedFacility?.id ?? null },
      state.facilities,
      residents,
      cell,
    );
    switch (action.kind) {
      case "resident":
        handleResidentClick(action.residentId);
        break;
      case "selectFacility":
        setSelected(null);
        setSelectedCell(null);
        setSelectedFacilityId(action.facilityId);
        break;
      case "clearFacility":
        setSelectedFacilityId(null);
        break;
      case "place":
        tryPlace(state, action.type, action.x, action.y);
        break;
      case "move":
        if (tryPlace(state, action.facility.type, action.x, action.y, action.facility)) setSelectedFacilityId(null);
        break;
      case "selectCell":
        setSelectedCell(action.cell);
        break;
    }
  }

  function handleHover(cell: Cell | null) {
    if (!state) return;
    const movingType = selectedFacility?.type;
    const type = selected ?? movingType;
    if (!cell || !type) {
      setHighlight(null);
      return;
    }
    setHighlight({ ...cell, tone: previewPlace({ grid, residents, facilities: state.facilities }, type, cell, selectedFacility?.id) });
  }

  function deleteSelected() {
    if (!state || !selectedFacility) return;
    commitFacilities(state, planRemove(state.facilities, selectedFacility.id));
    showNotice(`지도에서 지웠어요: ${FACILITY_BY_ID[selectedFacility.type].name}`);
    setSelectedFacilityId(null);
  }

  function handleResidentClick(residentId: string) {
    if (state?.pending.some((p) => p.residentId === residentId)) {
      setOpenResident(residentId);
    } else {
      showNotice(`${RESIDENT_BY_ID[residentId]?.name ?? "주민"}에게서 온 질문은 아직 없어요`);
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
          id: `d-${Date.now().toString(36)}`,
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
    if (!state.reflection.trim()) {
      setSubmitMessage("큰 물음에 대한 답을 써 주세요.");
      return;
    }
    const submitted = { ...state, submittedAt: new Date().toISOString() };
    writeGroupState(login, submitted);
    saveSnapshot(login, 3, submitted);
    setSubmitMessage("제출했어요. 지금 지도가 장면 3으로 저장되었어요.");
  }

  const dragType = drag ? (drag.from === "palette" ? drag.type : drag.facility.type) : null;

  return (
    <div className="flex flex-col gap-4 pb-56">
      {handRaise && (
        <p role="alert" className="border-2 border-neutral-900 bg-yellow-300 px-3 py-2 text-center font-bold">
          ✋ {HAND_RAISE_TEXT}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)_18rem]">
        <FacilityPalette selected={selected} onPointerDown={startPaletteDrag} />

        <div className="flex flex-col gap-2">
          <MapWorkspace
            terrainId={login.terrainId}
            facilities={state.facilities}
            landuse={state.landuse}
            residents={residents}
            residentsWithQuestion={residentsWithQuestion}
            issueCells={issues}
            highlight={highlight}
            flash={flash}
            selectedCell={selectedCell}
            selectedFacilityId={selectedFacility?.id ?? null}
            draggingId={drag?.from === "map" && drag.moved ? drag.facility.id : null}
            hint3D="칸을 짧게 누르면 골라져요. 끌면 돌아가고, 두 손가락으로 크게·작게 봐요."
            onCell3DTap={handleCellTap}
            onCell3DHover={handleHover}
            onFlatCellClick={(x, y) => handleCellTap({ x, y })}
            onResidentClick={handleResidentClick}
            onFacilityPointerDown={startMapDrag}
          />
          <div className="flex min-h-11 flex-wrap items-center gap-2 border-2 border-neutral-300 px-3 py-1.5 text-sm">
            {selectedFacility ? (
              <>
                <span>
                  고른 시설: <b>{FACILITY_BY_ID[selectedFacility.type].emoji} {FACILITY_BY_ID[selectedFacility.type].name}</b> ({selectedFacility.x}, {selectedFacility.y}) · 옮길 빈 칸을 누르세요.
                </span>
                <button type="button" onClick={deleteSelected} className="border-2 border-red-700 px-2 py-1 font-bold text-red-700">
                  지우기
                </button>
                <button type="button" onClick={() => setSelectedFacilityId(null)} className="border-2 border-neutral-700 px-2 py-1 font-bold">
                  고르기 풀기
                </button>
              </>
            ) : selected ? (
              <>
                <span>
                  고른 종류: <b>{FACILITY_BY_ID[selected].emoji} {FACILITY_BY_ID[selected].name}</b> · 놓을 칸을 누르세요.
                </span>
                <button type="button" onClick={() => setSelected(null)} className="border-2 border-neutral-700 px-2 py-1 font-bold">
                  고르기 풀기
                </button>
              </>
            ) : (
              <span className="text-neutral-600">시설 판에서 시설을 고르거나, 지도의 시설을 눌러 보세요.</span>
            )}
          </div>
          <p role="status" aria-live="polite" className="min-h-6 text-center font-bold text-red-700">
            {notice ?? ""}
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
        </div>

        <NotebookPanel
          state={state}
          residents={residents}
          submitMessage={submitMessage}
          onSelfCheck={(requestId, evidence) =>
            writeGroupState(login, { ...state, selfCheck: { ...state.selfCheck, [requestId]: evidence } })
          }
          onReflection={(reflection) => writeGroupState(login, { ...state, reflection })}
          onSubmit={handleSubmit}
        />
      </div>

      {drag?.moved && pointer && dragType && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 text-4xl drop-shadow"
          style={{ left: pointer.x, top: pointer.y }}
        >
          {FACILITY_BY_ID[dragType].emoji}
        </div>
      )}

      {openQuestion && RESIDENT_BY_ID[openQuestion.residentId] && (
        <DialogBox
          key={openQuestion.key}
          resident={RESIDENT_BY_ID[openQuestion.residentId]}
          question={openQuestion}
          onDecide={handleDecide}
        />
      )}
    </div>
  );
}
