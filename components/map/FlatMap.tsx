import { memo, useLayoutEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { FACILITY_BY_ID } from "@/data/facilities";
import type { Resident } from "@/data/residents";
import type { TerrainId } from "@/data/terrains";
import { CELL_KINDS, LANDUSE_KINDS, getTerrainGrid, gridSize } from "@/lib/map";
import { cellKey, type Landuse, type PlacedFacility, type TerrainEdits } from "@/lib/rules";
import { CLEARED_COLOR } from "@/lib/model3d";

export type { PlacedFacility };

export type CellMark = { x: number; y: number; tone: "ok" | "bad" };

// 주민 조사(1차시)의 점 층. 주민 번호는 글자와 색으로 함께 보여 준다(색만으로 구분하지 않는다).
export const SURVEY_DOT_COLORS: Record<number, string> = { 1: "#1d4ed8", 2: "#c2410c", 3: "#7e22ce", 4: "#0f766e" };
export type SurveyDot = { x: number; y: number; residentNo: number };
export type SurveyLayer = {
  dots: SurveyDot[];
  // "x,y" 칸마다 겹친 주민 수. 2 이상이면 테두리와 숫자로 보여 준다.
  overlap?: Record<string, number>;
  // 모둠이 종합 지도에서 고른 칸
  picked?: string[];
};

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
  surveyLayer?: SurveyLayer;
  // 포트폴리오처럼 작게 줄여 그릴 때. 칸 크기에 맞춰 글자와 점을 줄이고 칸 밖으로 넘치지 않게 한다.
  compact?: boolean;
};

// 평면 보기: 정사각형 칸. 지형은 색, 시설은 emoji. 그림 파일이 없어도 돌아간다.
// 칸마다 data-x, data-y를 달아 끌어다 놓을 때 마우스 아래 칸을 찾는다.
function FlatMapView({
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
  surveyLayer,
  compact,
}: FlatMapProps) {
  // 부른 쪽이 매번 새 함수를 넘겨도 지도를 다시 그리지 않도록, 최신 함수는 ref로 부른다.
  const handlers = useRef({ onResidentClick, onFacilityPointerDown, onCellClick });
  useLayoutEffect(() => {
    handlers.current = { onResidentClick, onFacilityPointerDown, onCellClick };
  });
  const hasCellClick = !!onCellClick;
  const hasFacilityDown = !!onFacilityPointerDown;
  const grid = getTerrainGrid(terrainId);
  // 칸이 많은 지도는 칸이 작아지므로 글자와 점도 같은 비율로 줄인다(--cs = 16 / 가로 칸 수).
  const { width } = gridSize(grid);
  const dotsAt = new Map<string, number[]>();
  for (const d of surveyLayer?.dots ?? []) {
    const k = cellKey(d.x, d.y);
    const list = dotsAt.get(k) ?? [];
    if (!list.includes(d.residentNo)) list.push(d.residentNo);
    dotsAt.set(k, list.sort((a, b) => a - b));
  }
  const pickedCells = new Set(surveyLayer?.picked ?? []);
  const facilityAt = new Map(facilities.map((f) => [cellKey(f.x, f.y), f]));
  const residentAt = new Map(residents.map((r) => [cellKey(r.home.x, r.home.y), r]));
  const problemAt = new Map(problemCells.map((p) => [cellKey(p.x, p.y), p]));

  return (
    <div
      role="grid"
      aria-label="지도"
      className="grid w-full touch-none gap-px border-2 border-neutral-800 bg-neutral-800"
      style={
        {
          gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`,
          "--cs": 16 / width,
          ...(compact ? { containerType: "inline-size" } : null),
        } as CSSProperties
      }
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
          const surveyNos = dotsAt.get(key);
          const overlapCount = surveyLayer?.overlap?.[key] ?? 0;
          if (surveyNos) parts.push(`조사 점: ${surveyNos.map((n) => `${n}번 주민`).join(", ")}`);
          if (overlapCount > 1) parts.push(`${overlapCount}명의 점이 겹침`);
          const label = parts.join(", ");
          return (
            <div
              key={key}
              role="gridcell"
              data-x={x}
              data-y={y}
              title={label}
              aria-label={label}
              onClick={hasCellClick ? () => handlers.current.onCellClick?.(x, y) : undefined}
              className={`relative flex aspect-square items-center justify-center select-none leading-none ${
                compact ? "overflow-hidden" : "text-[clamp(8px,calc(2.2vw*var(--cs)),26px)]"
              }`}
              style={{
                backgroundColor: info.color,
                ...(compact ? { fontSize: `${(100 / width) * 0.75}cqw` } : null),
              }}
            >
              {use && (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-0 overflow-hidden font-bold text-neutral-900/60 ${
                    compact ? "p-0 text-[0.7em]" : "p-0.5 text-[9px]"
                  }`}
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
                    handlers.current.onResidentClick?.(resident.id);
                  }}
                  className={`relative z-10 flex h-full w-full items-center justify-center rounded-sm bg-white/70 ring-inset ring-neutral-900 ${compact ? "ring-1" : "ring-2"}`}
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
                  onPointerDown={hasFacilityDown ? (e) => handlers.current.onFacilityPointerDown?.(facility, e) : undefined}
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
                  className={`pointer-events-none absolute inset-0 z-10 flex items-start justify-end border-red-600 ${compact ? "border" : "border-[3px]"}`}
                >
                  <span
                    className={`bg-red-600 px-0.5 font-bold leading-tight text-white ${
                      compact ? "text-[0.8em]" : "text-[clamp(8px,1vw,11px)]"
                    }`}
                  >
                    {problem.label}
                  </span>
                </span>
              )}
              {surveyNos && (
                <span aria-hidden className="pointer-events-none absolute top-0 left-0 z-10 flex flex-wrap gap-px p-px">
                  {surveyNos.map((n) => (
                    <span
                      key={n}
                      className="flex items-center justify-center rounded-full border border-white font-bold leading-none text-white"
                      style={{
                        backgroundColor: SURVEY_DOT_COLORS[n] ?? "#404040",
                        width: compact ? "0.7em" : "clamp(8px, calc(1.5vw * var(--cs)), 18px)",
                        height: compact ? "0.7em" : "clamp(8px, calc(1.5vw * var(--cs)), 18px)",
                        fontSize: compact ? "0.5em" : "clamp(6px, calc(1vw * var(--cs)), 11px)",
                      }}
                    >
                      {n}
                    </span>
                  ))}
                </span>
              )}
              {overlapCount > 1 && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-10 flex items-end justify-end border-neutral-900"
                  style={{ borderStyle: "solid", borderWidth: compact ? Math.min(overlapCount, 3) : Math.min(overlapCount, 4) * 1.5 }}
                >
                  <span
                    className={`bg-neutral-900 px-0.5 font-bold leading-tight text-white ${
                      compact ? "text-[0.8em]" : "text-[clamp(8px,1vw,11px)]"
                    }`}
                  >
                    {overlapCount}
                  </span>
                </span>
              )}
              {pickedCells.has(key) && (
                <span aria-hidden className={`pointer-events-none absolute inset-0 z-20 border-dashed border-yellow-400 bg-yellow-300/30 ${compact ? "border-2" : "border-4"}`} />
              )}
              {isHighlight && (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-0 z-20 ${compact ? "border-2" : "border-4"} ${
                    highlight.tone === "ok" ? "border-green-600 bg-green-400/40" : "border-red-600 bg-red-500/40"
                  }`}
                />
              )}
              {isFlash && (
                <span aria-hidden className="pointer-events-none absolute inset-0 z-20 animate-pulse bg-red-600/70" />
              )}
              {((selectedCell && selectedCell.x === x && selectedCell.y === y) ||
                (facility && facility.id === selectedFacilityId)) && (
                <span aria-hidden className={`pointer-events-none absolute inset-0 z-20 border-yellow-400 bg-yellow-300/30 ${compact ? "border-2" : "border-4"}`} />
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}

const FUNCTION_PROPS = new Set<string>(["onResidentClick", "onFacilityPointerDown", "onCellClick"]);

// 함수 말고 자료가 같으면 다시 그리지 않는다. 함수가 있는지 없는지는 바뀌면 다시 그린다.
function samePropsIgnoringHandlers(a: FlatMapProps, b: FlatMapProps): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof FlatMapProps>;
  for (const k of keys) {
    if (FUNCTION_PROPS.has(k)) {
      if (!!a[k] !== !!b[k]) return false;
    } else if (!Object.is(a[k], b[k])) return false;
  }
  return true;
}

export default memo(FlatMapView, samePropsIgnoringHandlers);
