"use client";

import { useState } from "react";
import FlatMap from "@/components/map/FlatMap";
import { TERRAINS, TERRAIN_IDS, type TerrainId } from "@/data/terrains";

// 확인용: 모둠과 상관없이 지형 4개를 모두 눌러서 볼 수 있다. 보기만 되고 저장하지 않는다.
export default function TerrainPreview({ currentId }: { currentId: TerrainId }) {
  const [shown, setShown] = useState<TerrainId>(currentId);
  const terrain = TERRAINS[shown];

  return (
    <section aria-label="지형 4개 보기" className="space-y-3 border-t-2 border-neutral-800 pt-4">
      <h2 className="text-xl font-bold">지형 4개 모두 보기</h2>
      <p className="text-neutral-700">다른 모둠의 땅이 어떻게 생겼는지 볼 수 있어요. 보기만 되고, 내 지도는 그대로예요.</p>
      <div className="flex flex-wrap gap-2">
        {TERRAIN_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setShown(id)}
            aria-pressed={shown === id}
            className={`border-2 border-neutral-900 px-3 py-2 font-bold ${
              shown === id ? "bg-neutral-900 text-white" : "bg-white text-neutral-900"
            }`}
          >
            {TERRAINS[id].name}
            {id === currentId ? " (우리 땅)" : ""}
          </button>
        ))}
      </div>
      <p className="text-neutral-700">
        <strong>{terrain.name}</strong> · 닮은 지역: {terrain.similarRegion}
      </p>
      <div className="max-w-3xl">
        <FlatMap terrainId={shown} />
      </div>
    </section>
  );
}
