import type { PointerEvent as ReactPointerEvent } from "react";
import { FACILITY_BY_ID } from "@/data/facilities";
import type { Resident } from "@/data/residents";
import type { TerrainId } from "@/data/terrains";
import { CELL_KINDS, LANDUSE_KINDS, MAP_WIDTH, getTerrainGrid } from "@/lib/map";
import { cellKey, type Landuse, type PlacedFacility, type TerrainEdits } from "@/lib/rules";
import { CLEARED_COLOR } from "@/lib/model3d";

export type { PlacedFacility };

export type CellMark = { x: number; y: number; tone: "ok" | "bad" };

type FlatMapProps = {
  terrainId: TerrainId;
  facilities?: PlacedFacility[];
  landuse?: Landuse;
  residents?: Resident[];
  residentsWithQuestion?: Set<string>;
  highlight?: CellMark | null;
  flash?: { x: number; y: number } | null;
  draggingId?: string | null;
  selectedCell?: { x: number; y: number } | null;
  selectedFacilityId?: string | null;
  onResidentClick?: (residentId: string) => void;
  onFacilityPointerDown?: (facility: PlacedFacility, e: ReactPointerEvent) => void;
  onCellClick?: (x: number, y: number) => void;
  problemCells?: { x: number; y: number; label: string }[];
  // 3단계에서 고른 땅. 없으면 원래 지도 그대로 그린다.
  terrainEdits?: TerrainEdits;
};

// 평면 보기: 정사각형 칸. 지형은 색, 시설은 emoji. 그림 파일이 없어도 돌아간다.
// 칸마다 data-x, data-y를 달아 끌어다 놓을 때 마우스 아래 칸을 찾는다.
export default function FlatMap({
  terrainId,
  facilities = [],
  landuse = {},
  residents = [],
  residentsWithQuestion,
  highlight,
  flash,
  draggingId,
  selectedCell,
  selectedFacilityId,
  onResidentClick,
  onFacilityPointerDown,
  onCellClick,
  problemCells = [],
  terrainEdits,
}: FlatMapProps) {
  const grid = getTerrainGrid(terrainId);
  const facilityAt = new Map(facilities.map((f) => [cellKey(f.x, f.y), f]));
  const residentAt = new Map(residents.map((r) => [cellKey(r.home.x, r.home.y), r]));
  const problemAt = new Map(problemCells.map((p) => [cellKey(p.x, p.y), p]));

  return (
    <div
      role="grid"
      aria-label="지도"
      className="grid w-full touch-none gap-px border-2 border-neutral-800 bg-neutral-800"
      style={{ gridTemplateColumns: `repeat(${MAP_WIDTH}, minmax(0, 1fr))` }}
    >
      {grid.flatMap((row, y) =>
        row.map((kind, x) => {
          const key = cellKey(x, y);
          const cleared = terrainEdits !== undefined && Object.hasOwn(terrainEdits, key) && (kind === "F" || kind === "M");
          const info = cleared ? { name: "고른 땅", color: CLEARED_COLOR, emoji: "" } : CELL_KINDS[kind];
          const facility = facilityAt.get(key);
          const resident = residentAt.get(key);
          const use = landuse[key];
          const isHighlight = highlight && highlight.x === x && highlight.y === y;
          const isFlash = flash && flash.x === x && flash.y === y;
          const hasQuestion = resident ? residentsWithQuestion?.has(resident.id) : false;
          const parts = [`(${x}, ${y}) ${info.name}`];
          if (use) parts.push(`토지이용 ${LANDUSE_KINDS[use].name}`);
          if (facility) parts.push(FACILITY_BY_ID[facility.type].name);
          if (resident) parts.push(`${resident.name}의 집`);
          const problem = problemAt.get(key);
          if (problem) parts.push(`문제: ${problem.label}`);
          const label = parts.join(", ");
          return (
            <div
              key={key}
              role="gridcell"
              data-x={x}
              data-y={y}
              title={label}
              aria-label={label}
              onClick={onCellClick ? () => onCellClick(x, y) : undefined}
              className="relative flex aspect-square items-center justify-center select-none text-[clamp(10px,2.2vw,26px)] leading-none"
              style={{ backgroundColor: info.color }}
            >
              {use && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 p-0.5 text-[9px] font-bold text-neutral-900/60"
                  style={{ backgroundColor: LANDUSE_KINDS[use].color }}
                >
                  {LANDUSE_KINDS[use].mark}
                </span>
              )}
              {resident ? (
                <button
                  type="button"
                  aria-label={`${resident.name}${hasQuestion ? ", 물어볼 것이 있어요" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onResidentClick?.(resident.id);
                  }}
                  className="relative z-10 flex h-full w-full items-center justify-center rounded-sm bg-white/70 ring-2 ring-inset ring-neutral-900"
                >
                  <span aria-hidden>🧑</span>
                  {hasQuestion && (
                    <span
                      aria-hidden
                      className="absolute -top-3 -right-2 flex h-6 w-6 animate-bounce items-center justify-center rounded-full border-2 border-neutral-900 bg-yellow-300 text-sm font-black"
                    >
                      !
                    </span>
                  )}
                </button>
              ) : facility ? (
                <span
                  onPointerDown={onFacilityPointerDown ? (e) => onFacilityPointerDown(facility, e) : undefined}
                  className={`relative z-10 cursor-grab ${draggingId === facility.id ? "opacity-30" : ""}`}
                >
                  {FACILITY_BY_ID[facility.type].emoji}
                </span>
              ) : (
                <span className="relative opacity-70">{info.emoji}</span>
              )}
              {problem && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-10 flex items-start justify-end border-[3px] border-red-600"
                >
                  <span className="bg-red-600 px-0.5 text-[clamp(8px,1vw,11px)] font-bold leading-tight text-white">
                    {problem.label}
                  </span>
                </span>
              )}
              {isHighlight && (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-0 z-20 border-4 ${
                    highlight.tone === "ok" ? "border-green-600 bg-green-400/40" : "border-red-600 bg-red-500/40"
                  }`}
                />
              )}
              {isFlash && (
                <span aria-hidden className="pointer-events-none absolute inset-0 z-20 animate-pulse bg-red-600/70" />
              )}
              {((selectedCell && selectedCell.x === x && selectedCell.y === y) ||
                (facility && facility.id === selectedFacilityId)) && (
                <span aria-hidden className="pointer-events-none absolute inset-0 z-20 border-4 border-yellow-400 bg-yellow-300/30" />
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}
