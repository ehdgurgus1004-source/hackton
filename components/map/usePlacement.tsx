"use client";

// 시설 놓기·옮기기·지우기의 화면 쪽 흐름(끌기, 칸 누르기, 고르기). 2단계와 3단계가 함께 쓴다.
// 무엇을 할지는 lib/placement.ts가 정하고, 바뀐 시설 목록을 어떻게 저장할지는 commit으로 받는다.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { CellMark } from "@/components/map/FlatMap";
import { cellAtPoint } from "@/components/map/cellPick";
import { FACILITY_BY_ID, type FacilityId } from "@/data/facilities";
import {
  decideDrop,
  decideTap,
  planPlace,
  planRemove,
  previewPlace,
  type DragSource,
} from "@/lib/placement";
import type {
  Cell,
  PlacedFacility,
  ResidentHome,
  RuleInput,
} from "@/lib/rules";
import type { GroupState } from "@/lib/store";

type Drag = DragSource & { startX: number; startY: number };

const MOVE_THRESHOLD = 6;

type Options = {
  grid: RuleInput["grid"];
  residents: ResidentHome[];
  state: GroupState | undefined;
  commit: (s: GroupState, next: PlacedFacility[]) => void;
  onResident: (residentId: string) => void;
};

export function usePlacement({
  grid,
  residents,
  state,
  commit,
  onResident,
}: Options) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [highlight, setHighlight] = useState<CellMark | null>(null);
  const [flash, setFlash] = useState<{ x: number; y: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<FacilityId | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(
    null,
  );
  const [selectedCell, setSelectedCell] = useState<Cell | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const showNotice = useCallback(
    (text: string, cell?: { x: number; y: number }) => {
      setNotice(text);
      setFlash(cell ?? null);
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
      noticeTimer.current = window.setTimeout(() => {
        setNotice(null);
        setFlash(null);
      }, 1600);
    },
    [],
  );

  const tryPlace = useCallback(
    (
      s: GroupState,
      type: FacilityId,
      x: number,
      y: number,
      moving?: PlacedFacility,
    ) => {
      const plan = planPlace(
        { grid, residents, facilities: s.facilities },
        type,
        x,
        y,
        moving,
      );
      if (!plan.ok) {
        showNotice(plan.message, plan.cell);
        return false;
      }
      if (plan.changed) commit(s, plan.next);
      return true;
    },
    [grid, residents, commit, showNotice],
  );

  // 끄는 동안 창 전체의 pointer 이벤트를 듣는다(HTML5 drag 대신 pointer 이벤트).
  // 놓는 자리는 평면도 칸이든 3D 칸이든 cellAtPoint가 찾는다.
  useEffect(() => {
    if (!drag || !state) return;
    const typeOf = drag.from === "palette" ? drag.type : drag.facility.type;

    function onMove(e: PointerEvent) {
      if (!drag || !state) return;
      const moved =
        drag.moved ||
        Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >
          MOVE_THRESHOLD;
      if (moved !== drag.moved) setDrag({ ...drag, moved });
      setPointer({ x: e.clientX, y: e.clientY });
      const cell = cellAtPoint(e.clientX, e.clientY);
      if (!cell) {
        setHighlight(null);
        return;
      }
      const ignore = drag.from === "map" ? drag.facility.id : undefined;
      setHighlight({
        ...cell,
        tone: previewPlace(
          { grid, residents, facilities: state.facilities },
          typeOf,
          cell,
          ignore,
        ),
      });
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
        commit(state, planRemove(state.facilities, action.facility.id));
        showNotice(
          `지도에서 뺐어요: ${FACILITY_BY_ID[action.facility.type].name}`,
        );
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
  }, [drag, state, grid, residents, tryPlace, commit, showNotice]);

  // 다른 모둠원이 지운 시설을 고르고 있었다면 고르기를 푼다.
  const selectedFacility =
    selectedFacilityId && state
      ? state.facilities.find((f) => f.id === selectedFacilityId)
      : undefined;

  function startPaletteDrag(type: FacilityId, e: ReactPointerEvent) {
    e.preventDefault();
    setDrag({
      from: "palette",
      type,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    });
  }

  function startMapDrag(facility: PlacedFacility, e: ReactPointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDrag({
      from: "map",
      facility,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    });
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
        onResident(action.residentId);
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
        if (
          tryPlace(
            state,
            action.facility.type,
            action.x,
            action.y,
            action.facility,
          )
        )
          setSelectedFacilityId(null);
        break;
      case "selectCell":
        setSelectedCell(action.cell);
        break;
    }
  }

  function handleHover(cell: Cell | null) {
    if (!state) return;
    const type = selected ?? selectedFacility?.type;
    if (!cell || !type) {
      setHighlight(null);
      return;
    }
    setHighlight({
      ...cell,
      tone: previewPlace(
        { grid, residents, facilities: state.facilities },
        type,
        cell,
        selectedFacility?.id,
      ),
    });
  }

  function deleteSelected() {
    if (!state || !selectedFacility) return;
    commit(state, planRemove(state.facilities, selectedFacility.id));
    showNotice(
      `지도에서 지웠어요: ${FACILITY_BY_ID[selectedFacility.type].name}`,
    );
    setSelectedFacilityId(null);
  }

  const dragType = drag
    ? drag.from === "palette"
      ? drag.type
      : drag.facility.type
    : null;

  return {
    selected,
    setSelected,
    selectedFacility,
    clearSelectedFacility: () => setSelectedFacilityId(null),
    selectedCell,
    highlight,
    flash,
    notice,
    showNotice,
    pointer,
    dragType,
    draggingId: drag?.from === "map" && drag.moved ? drag.facility.id : null,
    dragging: Boolean(drag?.moved),
    startPaletteDrag,
    startMapDrag,
    handleCellTap,
    handleHover,
    deleteSelected,
  };
}

export type Placement = ReturnType<typeof usePlacement>;

// 지도 아래의 '고른 시설 / 고른 종류' 줄.
export function PlacementBar({ p }: { p: Placement }) {
  const f = p.selectedFacility;
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2 border-2 border-neutral-300 px-3 py-1.5 text-sm">
      {f ? (
        <>
          <span>
            고른 시설:{" "}
            <b>
              {FACILITY_BY_ID[f.type].emoji} {FACILITY_BY_ID[f.type].name}
            </b>{" "}
            ({f.x}, {f.y}) · 옮길 빈 칸을 누르세요.
          </span>
          <button
            type="button"
            onClick={p.deleteSelected}
            className="border-2 border-red-700 px-2 py-1 font-bold text-red-700"
          >
            지우기
          </button>
          <button
            type="button"
            onClick={p.clearSelectedFacility}
            className="border-2 border-neutral-700 px-2 py-1 font-bold"
          >
            고르기 풀기
          </button>
        </>
      ) : p.selected ? (
        <>
          <span>
            고른 종류:{" "}
            <b>
              {FACILITY_BY_ID[p.selected].emoji}{" "}
              {FACILITY_BY_ID[p.selected].name}
            </b>{" "}
            · 놓을 칸을 누르세요.
          </span>
          <button
            type="button"
            onClick={() => p.setSelected(null)}
            className="border-2 border-neutral-700 px-2 py-1 font-bold"
          >
            고르기 풀기
          </button>
        </>
      ) : (
        <span className="text-neutral-600">
          시설 판에서 시설을 고르거나, 지도의 시설을 눌러 보세요.
        </span>
      )}
    </div>
  );
}

// 끄는 동안 손가락을 따라다니는 시설 그림.
export function DragGhost({ p }: { p: Placement }) {
  if (!p.dragging || !p.pointer || !p.dragType) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 text-4xl drop-shadow"
      style={{ left: p.pointer.x, top: p.pointer.y }}
    >
      {FACILITY_BY_ID[p.dragType].emoji}
    </div>
  );
}
