"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import DialogBox from "@/components/stage3/DialogBox";
import FacilityPalette from "@/components/stage3/FacilityPalette";
import NotebookPanel from "@/components/stage3/NotebookPanel";
import FlatMap, { type CellMark } from "@/components/map/FlatMap";
import { FACILITY_BY_ID, type FacilityId } from "@/data/facilities";
import { getResidents, RESIDENT_BY_ID } from "@/data/residents";
import { getTerrainGrid, LANDUSE_KINDS, LANDUSE_ORDER } from "@/lib/map";
import { canPlace, type PlacedFacility, type RuleInput } from "@/lib/rules";
import { afterChange, HAND_RAISE_TEXT } from "@/lib/stage3";
import {
  readGroupState,
  saveSnapshot,
  subscribeGroupState,
  writeGroupState,
  type GroupState,
  type StudentLogin,
} from "@/lib/store";

type Drag =
  | { from: "palette"; type: FacilityId; startX: number; startY: number; moved: boolean }
  | { from: "map"; facility: PlacedFacility; startX: number; startY: number; moved: boolean };

const getServerSnapshot = () => undefined;
const MOVE_THRESHOLD = 6;

function cellUnder(clientX: number, clientY: number): { x: number; y: number } | null {
  const el = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-x][data-y]");
  if (!el) return null;
  return { x: Number(el.dataset.x), y: Number(el.dataset.y) };
}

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
      const check = canPlace({ grid, residents, facilities: s.facilities }, type, x, y, moving?.id);
      if (!check.ok) {
        showNotice(check.message, { x, y });
        return;
      }
      if (moving) {
        if (moving.x === x && moving.y === y) return;
        commitFacilities(
          s,
          s.facilities.map((f) => (f.id === moving.id ? { ...f, x, y } : f)),
        );
      } else {
        const id = `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        commitFacilities(s, [...s.facilities, { id, type, x, y }]);
      }
    },
    [grid, residents, commitFacilities, showNotice],
  );

  // 끄는 동안 창 전체의 pointer 이벤트를 듣는다(HTML5 drag 대신 pointer 이벤트).
  useEffect(() => {
    if (!drag || !state) return;
    const typeOf = drag.from === "palette" ? drag.type : drag.facility.type;

    function onMove(e: PointerEvent) {
      if (!drag || !state) return;
      const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > MOVE_THRESHOLD;
      if (moved !== drag.moved) setDrag({ ...drag, moved });
      setPointer({ x: e.clientX, y: e.clientY });
      const cell = cellUnder(e.clientX, e.clientY);
      if (!cell) {
        setHighlight(null);
        return;
      }
      const ignore = drag.from === "map" ? drag.facility.id : undefined;
      const ok = canPlace({ grid, residents, facilities: state.facilities }, typeOf, cell.x, cell.y, ignore).ok;
      setHighlight({ ...cell, tone: ok ? "ok" : "bad" });
    }

    function onUp(e: PointerEvent) {
      if (!drag || !state) return;
      const cell = cellUnder(e.clientX, e.clientY);
      if (!drag.moved) {
        // 끌지 않고 눌렀다 뗐으면 고르기(시설 판) 또는 아무 일 없음(지도의 시설)
        if (drag.from === "palette") setSelected((cur) => (cur === drag.type ? null : drag.type));
      } else if (cell) {
        tryPlace(state, typeOf, cell.x, cell.y, drag.from === "map" ? drag.facility : undefined);
      } else if (drag.from === "map") {
        commitFacilities(
          state,
          state.facilities.filter((f) => f.id !== drag.facility.id),
        );
        showNotice(`지도에서 뺐어요: ${FACILITY_BY_ID[drag.facility.type].name}`);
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

  if (!state) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  const residentsWithQuestion = new Set(state.pending.map((p) => p.residentId));
  const openQuestion = openResident ? state.pending.find((p) => p.residentId === openResident) : undefined;
  const handRaise = state.pending.some((p) => p.handRaise);

  function startPaletteDrag(type: FacilityId, e: ReactPointerEvent) {
    e.preventDefault();
    setDrag({ from: "palette", type, startX: e.clientX, startY: e.clientY, moved: false });
  }

  function startMapDrag(facility: PlacedFacility, e: ReactPointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDrag({ from: "map", facility, startX: e.clientX, startY: e.clientY, moved: false });
  }

  function handleCellClick(x: number, y: number) {
    if (!selected || !state) return;
    tryPlace(state, selected, x, y);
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
          <FlatMap
            terrainId={login.terrainId}
            facilities={state.facilities}
            landuse={state.landuse}
            residents={residents}
            residentsWithQuestion={residentsWithQuestion}
            highlight={highlight}
            flash={flash}
            draggingId={drag?.from === "map" && drag.moved ? drag.facility.id : null}
            onResidentClick={handleResidentClick}
            onFacilityPointerDown={startMapDrag}
            onCellClick={handleCellClick}
          />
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
          onLater={() => setOpenResident(null)}
        />
      )}
    </div>
  );
}
