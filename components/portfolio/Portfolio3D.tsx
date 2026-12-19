"use client";

// 교사용 3D 보기: 장면(구역 배정 뒤, 집 짓기 뒤, 완성된 도시)을 골라 돌려 볼 수 있다. 인쇄에서는 빠진다(평면도가 대신한다).
import { useState } from "react";
import { Map3D, Map3DErrorBoundary, useWebGL } from "@/components/map/map3dLoader";
import { getMapResidents } from "@/lib/survey";
import type { TerrainId } from "@/data/terrains";
import type { Landuse, PlacedFacility, TerrainEdits } from "@/lib/rules";

export type Scene3D = {
  label: string;
  landuse: Landuse;
  facilities: PlacedFacility[];
  terrainEdits?: TerrainEdits;
  withResidents: boolean;
  problemCells: { x: number; y: number }[];
};

const NO_CELLS: { x: number; y: number }[] = [];

export default function Portfolio3D({ terrainId, scenes }: { terrainId: TerrainId; scenes: Scene3D[] }) {
  const canUse3D = useWebGL();
  const [index, setIndex] = useState(scenes.length - 1);
  const [broken, setBroken] = useState(false);
  const scene = scenes[index];
  const residents = getMapResidents(terrainId);

  return (
    <section aria-label="3D 보기" className="flex flex-col gap-2 border-2 border-neutral-800 p-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">3D로 보기</h2>
        {scenes.map((s, i) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
            className={`border-2 border-neutral-900 px-3 py-1 text-sm font-bold ${i === index ? "bg-neutral-900 text-white" : "bg-white hover:bg-neutral-100"}`}
          >
            {s.label}
          </button>
        ))}
      </div>
      {canUse3D && !broken ? (
        <div className="relative h-[min(60vh,32rem)] min-h-[20rem] border-2 border-neutral-800">
          {/* 장면을 바꿔도 같은 캔버스를 두고 자료만 바꾼다(다시 세우지 않는다). */}
          <Map3DErrorBoundary onError={() => setBroken(true)}>
            <Map3D
              terrainId={terrainId}
              facilities={scene.facilities}
              landuse={scene.landuse}
              residents={scene.withResidents ? residents : []}
              problemCells={scene.problemCells.length ? scene.problemCells : NO_CELLS}
              terrainEdits={scene.terrainEdits}
              defaultShowLanduse
              onFatal={() => setBroken(true)}
            />
          </Map3DErrorBoundary>
        </div>
      ) : (
        <p className="text-sm text-neutral-700">이 컴퓨터에서는 3D를 열 수 없어요. 아래 평면도를 봐 주세요.</p>
      )}
    </section>
  );
}
