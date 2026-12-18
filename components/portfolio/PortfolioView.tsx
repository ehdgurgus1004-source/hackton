"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import "./portfolio.css";
import { DecisionsSection, EvaluationSection, FacilitiesSection, LanduseSection, ProblemsSection, RecorderSection, RequestsSection, SurveySection, TerrainEditsSection, VerdictSection, Block, Empty } from "@/components/portfolio/SceneSections";
import type { CentralProblemValue } from "@/components/stage1/SurveyOverview";
import type { SurveyMark } from "@/lib/survey";
import FlatMap from "@/components/map/FlatMap";
import { getResidents } from "@/data/residents";
import { TERRAINS, type TerrainId } from "@/data/terrains";
import {
  pickScene,
  problemCells,
  requestRows,
  sceneTerrainEdits,
  verdictSummary,
  type PortfolioState,
} from "@/lib/portfolio";
import type { PlacedFacility } from "@/lib/rules";

type PortfolioData = {
  classCode: string;
  groupNumber: number;
  terrainId: TerrainId;
  state: PortfolioState;
  facilities: PlacedFacility[];
  scenes: Partial<Record<number, PortfolioState>>;
  surveyMarks?: SurveyMark[] | null;
  centralProblem?: CentralProblemValue | null;
};

function Scene({ title, note, map, children }: { title: string; note?: string; map: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="pf-scene flex flex-col gap-3 border-2 border-neutral-800 p-4 sm:flex-row">
      <div className="pf-map w-full shrink-0 sm:w-[22rem]">{map}</div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 className="text-lg font-bold">
          {title}
          {note && <span className="ml-2 text-xs font-normal text-neutral-600">{note}</span>}
        </h3>
        {children}
      </div>
    </section>
  );
}

export default function PortfolioView() {
  const router = useRouter();
  const [data, setData] = useState<PortfolioData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/portfolio", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/");
          return;
        }
        if (!res.ok) throw new Error();
        const json = (await res.json()) as PortfolioData;
        if (alive) setData(json);
      } catch {
        if (alive) setError("포트폴리오를 읽지 못했어요. 잠시 뒤에 다시 열어 주세요.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [router]);

  if (error) return <p role="alert" className="p-8 text-center text-red-800">{error}</p>;
  if (!data) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  const terrain = TERRAINS[data.terrainId];
  const residents = getResidents(data.terrainId);
  const s1 = pickScene(1, data.scenes, data.state, data.facilities);
  const s2 = pickScene(2, data.scenes, data.state, data.facilities);
  const s3 = pickScene(3, data.scenes, data.state, data.facilities);
  const rows2 = requestRows(data.terrainId, s2.state.requests, s2.facilities, undefined);
  const rows3 = requestRows(data.terrainId, s3.state.requests, s3.facilities, s3.state.selfCheck);
  const edits = sceneTerrainEdits(s3.state);
  const reflection = s3.state.reflection?.trim();

  return (
    <div className="pf-page mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/play" className="rounded-md border-2 border-neutral-400 px-3 py-1 hover:border-neutral-900">
          ← 지도로 돌아가기
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md bg-neutral-900 px-4 py-2 font-bold text-white"
        >
          인쇄 / PDF로 저장
        </button>
      </div>

      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-neutral-800 pb-2">
        <div>
          <h1 className="text-2xl font-bold">{terrain.name}</h1>
          <p className="text-sm text-neutral-700">닮은 지역: {terrain.similarRegion}</p>
        </div>
        <p className="font-bold">
          {data.groupNumber}모둠 <span className="font-normal text-neutral-700">· 학급 {data.classCode}</span>
        </p>
      </header>

      <Scene
        title="장면 1 · 사회: 문제와 토지이용"
        note={s1.fromNow ? "아직 제출 전" : undefined}
        map={<FlatMap terrainId={data.terrainId} landuse={s1.state.landuse} problemCells={problemCells(s1.state.problems)} />}
      >
        <SurveySection terrainId={data.terrainId} marks={data.surveyMarks ?? undefined} centralProblem={data.centralProblem} />
        <ProblemsSection problems={s1.state.problems} problemList={s1.state.problemList} />
        <LanduseSection landuse={s1.state.landuse} reason={s1.state.landuseReason} />
        <RecorderSection recorder={s1.state.recorder} />
      </Scene>

      <Scene
        title="장면 2 · 가정: 주민의 부탁"
        note={s2.fromNow ? "아직 제출 전" : undefined}
        map={
          <FlatMap
            terrainId={data.terrainId}
            landuse={s2.state.landuse}
            facilities={s2.facilities}
            residents={residents}
            problemCells={problemCells(s2.state.problems)}
          />
        }
      >
        <FacilitiesSection facilities={s2.facilities} />
        <RequestsSection rows={rows2} />
        <VerdictSection summary={verdictSummary(s2.state.interview)} />
      </Scene>

      <Scene
        title="장면 3 · 기술: 도시 배치도"
        note={s3.fromNow ? "아직 제출 전" : undefined}
        map={
          <FlatMap
            terrainId={data.terrainId}
            landuse={s3.state.landuse}
            facilities={s3.facilities}
            terrainEdits={s3.state.terrainEdits}
          />
        }
      >
        <FacilitiesSection facilities={s3.facilities} />
        <TerrainEditsSection rows={edits} />
        <DecisionsSection decisions={s3.state.decisions} />
        <RequestsSection rows={rows3} withEvidence />
        <EvaluationSection evaluation={s3.state.evaluation} />
      </Scene>

      <section className="pf-scene flex flex-col gap-1 border-2 border-neutral-800 p-4">
        <Block title="큰 물음: 이 땅에는 누가 살고, 모두가 살기 좋으려면 무엇이 필요할까?">
          {reflection ? <p className="whitespace-pre-wrap text-sm">{reflection}</p> : <Empty>아직 쓰지 않았어요.</Empty>}
        </Block>
      </section>
    </div>
  );
}
