"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import MapWorkspace from "@/components/map/MapWorkspace";
import {
  FacilitiesSection,
  LanduseSection,
  ProblemsSection,
  RecorderSection,
  RequestsSection,
  TerrainEditsSection,
} from "@/components/portfolio/SceneSections";
import { getMapResidents } from "@/lib/survey";
import { TERRAINS, type TerrainId } from "@/data/terrains";
import { problemCells, requestRows, sceneTerrainEdits, type PortfolioState } from "@/lib/portfolio";
import type { PlacedFacility } from "@/lib/rules";

type Scene = PortfolioState & { facilities: PlacedFacility[] };
type ExampleGroup = { number: number; terrainId: TerrainId; scenes: Record<number, Scene> };
type ExamplesData = { code: string; groups: ExampleGroup[] };

const SCENES = [
  { stage: 1, name: "장면 1", about: "사회: 문제와 토지이용" },
  { stage: 2, name: "장면 2", about: "가정: 주민의 부탁" },
  { stage: 3, name: "장면 3", about: "기술: 시설 놓기" },
] as const;

const tabClass = (on: boolean) =>
  `border-2 border-neutral-900 px-3 py-1.5 font-bold ${on ? "bg-neutral-900 text-white" : "bg-white text-neutral-900 hover:bg-neutral-100"}`;

export default function ExamplesViewer() {
  const [data, setData] = useState<ExamplesData | null>(null);
  const [error, setError] = useState("");
  const [terrainId, setTerrainId] = useState<TerrainId | null>(null);
  const [stage, setStage] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/examples", { cache: "no-store" });
        if (!res.ok) throw new Error();
        const json = (await res.json()) as ExamplesData;
        if (alive) setData(json);
      } catch {
        if (alive) setError("예시를 읽지 못했어요. 잠시 뒤에 다시 열어 주세요.");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <p role="alert" className="p-8 text-center text-red-800">{error}</p>;
  if (!data) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  const group = data.groups.find((g) => g.terrainId === terrainId) ?? data.groups[0];
  if (!group) return <p className="p-8 text-center text-neutral-600">예시가 없어요.</p>;
  const terrain = TERRAINS[group.terrainId];
  const scene = group.scenes[stage];
  const facilities = stage === 3 ? scene.facilities : [];
  const residents = getMapResidents(group.terrainId);
  const rows = requestRows(group.terrainId, scene.requests, facilities, stage === 3 ? scene.selfCheck : undefined);
  const info = SCENES[stage - 1];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-neutral-800 pb-3">
        <div>
          <h1 className="text-2xl font-bold">다른 땅의 예시</h1>
          <p className="text-neutral-700">읽기만 할 수 있어요 · 예시 학급 {data.code}</p>
        </div>
        <Link href="/" className="rounded-md border-2 border-neutral-400 px-3 py-1 hover:border-neutral-900">
          처음으로
        </Link>
      </header>

      <nav aria-label="예시 땅" className="flex flex-wrap gap-2">
        {data.groups.map((g) => (
          <button
            key={g.terrainId}
            type="button"
            aria-pressed={g.terrainId === group.terrainId}
            onClick={() => setTerrainId(g.terrainId)}
            className={tabClass(g.terrainId === group.terrainId)}
          >
            {TERRAINS[g.terrainId].name}
          </button>
        ))}
      </nav>
      <p className="text-sm text-neutral-700">닮은 지역: {terrain.similarRegion}</p>

      <nav aria-label="장면" className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={stage === 1}
          onClick={() => setStage((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
          className="border-2 border-neutral-900 px-3 py-1.5 font-bold disabled:opacity-40"
        >
          ← 앞 장면
        </button>
        {SCENES.map((s) => (
          <button key={s.stage} type="button" aria-pressed={s.stage === stage} onClick={() => setStage(s.stage)} className={tabClass(s.stage === stage)}>
            {s.name}
          </button>
        ))}
        <button
          type="button"
          disabled={stage === 3}
          onClick={() => setStage((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s))}
          className="border-2 border-neutral-900 px-3 py-1.5 font-bold disabled:opacity-40"
        >
          다음 장면 →
        </button>
        <span className="font-semibold">{info.about}</span>
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <MapWorkspace
          key={`${group.terrainId}-${stage}`}
          terrainId={group.terrainId}
          landuse={scene.landuse}
          facilities={facilities}
          residents={stage >= 2 ? residents : []}
          problemCells={problemCells(scene.problems)}
          terrainEdits={stage === 3 ? scene.terrainEdits : undefined}
          showLanduse3D
          showProblems3D
        />
        <div className="flex flex-col gap-3 border-2 border-neutral-800 p-3">
          <h2 className="text-lg font-bold">
            {info.name} · {info.about}
          </h2>
          <ProblemsSection problems={scene.problems} problemList={scene.problemList} />
          <LanduseSection landuse={scene.landuse} reason={scene.landuseReason} />
          {stage === 1 && <RecorderSection recorder={scene.recorder} />}
          {stage >= 2 && <RequestsSection rows={rows} withEvidence={stage === 3} />}
          {stage === 3 && (
            <>
              <FacilitiesSection facilities={facilities} />
              <TerrainEditsSection rows={sceneTerrainEdits(scene)} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
