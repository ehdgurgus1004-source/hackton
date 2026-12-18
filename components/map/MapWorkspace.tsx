"use client";

// 지도 화면: 3D 지도가 메인, 평면도는 '평면도' 단추로 여는 작은 창. 같은 배치 자료(props)로 둘 다 그린다.
// WebGL이 안 되거나 3D에서 오류가 나면 오류 경계에서 평면도 전체 화면으로 자동으로 바꾼다.
// 시설 놓기, 옮기기, 규칙 검사는 하지 않는다. 눌린 칸과 끌기 이벤트를 부른 쪽(단계 화면)에 넘긴다.
import { useState, type PointerEvent as ReactPointerEvent } from "react";
import FlatMap, { type CellMark, type SurveyLayer } from "@/components/map/FlatMap";
import { Map3D, Map3DErrorBoundary, useWebGL } from "@/components/map/map3dLoader";
import type { Resident } from "@/data/residents";
import type { TerrainId } from "@/data/terrains";
import type { Cell, Landuse, PlacedFacility, TerrainEdits } from "@/lib/rules";

export type MapWorkspaceProps = {
  terrainId: TerrainId;
  facilities?: PlacedFacility[];
  landuse?: Landuse;
  residents?: Resident[];
  residentsWithQuestion?: Set<string>;
  // 평면도와 3D에 모두 표시하는 문제 칸(1단계에서 찍은 것)
  problemCells?: { x: number; y: number; label: string }[];
  // 3D의 '문제 표시' 단추로만 켜는 칸(규칙에 걸린 시설 등)
  issueCells?: Cell[];
  // 1단계 참고 층: 주민 조사 점(평면도에만 그린다)
  surveyLayer?: SurveyLayer;
  terrainEdits?: TerrainEdits;
  defaultView?: "3d" | "flat";
  showLanduse3D?: boolean;
  showProblems3D?: boolean;
  highlight?: CellMark | null;
  flash?: Cell | null;
  selectedCell?: Cell | null;
  selectedFacilityId?: string | null;
  draggingId?: string | null;
  hint3D?: string;
  // 3D: 칸을 짧게 눌렀을 때. 평면도: 칸 클릭.
  onCell3DTap?: (cell: Cell) => void;
  onCell3DHover?: (cell: Cell | null) => void;
  onFlatCellClick?: (x: number, y: number) => void;
  onResidentClick?: (residentId: string) => void;
  onFacilityPointerDown?: (facility: PlacedFacility, e: ReactPointerEvent) => void;
  // 평면도 바깥 상자의 pointerdown(칠하기 끌기)
  onFlatPointerDown?: (e: ReactPointerEvent) => void;
};

// 기본값을 매번 새로 만들면 평면도가 다시 그려져서, 한 번만 만든다.
const NO_FACILITIES: PlacedFacility[] = [];
const NO_LANDUSE: Landuse = {};
const NO_RESIDENTS: Resident[] = [];
const NO_CELLS: { x: number; y: number; label: string }[] = [];
const NO_ISSUES: Cell[] = [];

const tabClass = (on: boolean) =>
  `border-2 border-neutral-900 px-3 py-1.5 font-bold ${on ? "bg-neutral-900 text-white" : "bg-white text-neutral-900 hover:bg-neutral-100"}`;

export default function MapWorkspace(props: MapWorkspaceProps) {
  const {
    terrainId,
    facilities = NO_FACILITIES,
    landuse = NO_LANDUSE,
    residents = NO_RESIDENTS,
    residentsWithQuestion,
    problemCells = NO_CELLS,
    issueCells = NO_ISSUES,
    defaultView = "3d",
    highlight,
    flash,
    selectedCell,
    selectedFacilityId,
    draggingId,
  } = props;
  const canUse3D = useWebGL();
  const [broken, setBroken] = useState(false);
  const [mode, setMode] = useState<"3d" | "flat">(defaultView);
  const [flatOpen, setFlatOpen] = useState(false);
  const [mapKey, setMapKey] = useState(0);

  const use3D = canUse3D && !broken && mode === "3d";

  const flat = (
    <div onPointerDown={props.onFlatPointerDown}>
      <FlatMap
        terrainId={terrainId}
        facilities={facilities}
        landuse={landuse}
        residents={residents}
        residentsWithQuestion={residentsWithQuestion}
        highlight={highlight}
        flash={flash}
        draggingId={draggingId}
        selectedCell={selectedCell}
        selectedFacilityId={selectedFacilityId}
        problemCells={problemCells}
        surveyLayer={props.surveyLayer}
        terrainEdits={props.terrainEdits}
        onResidentClick={props.onResidentClick}
        onFacilityPointerDown={props.onFacilityPointerDown}
        onCellClick={props.onFlatCellClick}
      />
    </div>
  );

  const problems3D = [...problemCells, ...issueCells.filter((c) => !problemCells.some((p) => p.x === c.x && p.y === c.y))];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2" aria-label="지도 보기">
        {canUse3D && !broken && (
          <button
            type="button"
            aria-pressed={use3D}
            onClick={() => {
              setMode("3d");
              setFlatOpen(false);
            }}
            className={tabClass(use3D)}
          >
            🧊 3D 지도
          </button>
        )}
        <button
          type="button"
          aria-pressed={use3D ? flatOpen : true}
          onClick={() => (use3D ? setFlatOpen((v) => !v) : setMode("flat"))}
          className={tabClass(use3D ? flatOpen : true)}
        >
          🗺️ 평면도
        </button>
        {broken && <span className="text-sm text-neutral-700">3D 지도를 쓸 수 없어 평면도로 바꿨어요.</span>}
      </div>

      {use3D ? (
        <div className="relative h-[min(72vh,46rem)] min-h-[24rem] border-2 border-neutral-800">
          <Map3DErrorBoundary
            key={mapKey}
            onError={() => {
              setBroken(true);
              setFlatOpen(false);
              setMapKey((k) => k + 1);
            }}
          >
            <Map3D
              terrainId={terrainId}
              facilities={facilities}
              landuse={landuse}
              residents={residents}
              problemCells={problems3D}
              terrainEdits={props.terrainEdits}
              residentsWithQuestion={residentsWithQuestion}
              defaultShowLanduse={props.showLanduse3D}
              defaultShowProblems={props.showProblems3D}
              onCellTap={props.onCell3DTap}
              onHoverCell={props.onCell3DHover}
              highlight={highlight}
              flash={flash}
              selectedCell={selectedCell}
              selectedFacilityId={selectedFacilityId}
              hint={props.hint3D}
              onFatal={() => setBroken(true)}
            />
          </Map3DErrorBoundary>
          {flatOpen && (
            <section
              aria-label="평면도"
              className="absolute top-2 right-2 z-10 w-[min(28rem,62%)] border-2 border-neutral-900 bg-white p-1 shadow-lg"
            >
              <div className="mb-1 flex items-center justify-between px-1">
                <h3 className="text-sm font-bold">평면도</h3>
                <button
                  type="button"
                  onClick={() => setFlatOpen(false)}
                  className="border border-neutral-900 px-2 text-sm font-bold"
                >
                  닫기
                </button>
              </div>
              {flat}
            </section>
          )}
        </div>
      ) : (
        flat
      )}
    </div>
  );
}
