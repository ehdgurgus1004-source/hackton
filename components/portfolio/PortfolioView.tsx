"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import "./portfolio.css";
import {
  Block,
  ConstraintsSection,
  DecisionsSection,
  Empty,
  EvaluationSection,
  FacilitiesSection,
  LanduseSection,
  ProblemsSection,
  RecorderSection,
  RequestsSection,
  TerrainEditsSection,
  VerdictSection,
} from "@/components/portfolio/SceneSections";
import Portfolio3D, { type Scene3D } from "@/components/portfolio/Portfolio3D";
import PromptsSection from "@/components/portfolio/PromptsSection";
import { overlapOf, SurveyLegend, SurveyMarkList, type CentralProblemValue } from "@/components/stage1/SurveyOverview";
import type { SurveyMark } from "@/lib/survey";
import FlatMap from "@/components/map/FlatMap";
import { getResidents } from "@/data/residents";
import { HOME_STAGE_FACILITIES } from "@/data/facilities";
import { TERRAINS, type TerrainId } from "@/data/terrains";
import {
  NO_SAMPLE,
  pickScene,
  problemCells,
  requestRows,
  sceneTerrainEdits,
  terrainConstraintRows,
  verdictSummary,
  type PortfolioState,
  type SampleFlags,
} from "@/lib/portfolio";
import type { PlacedFacility } from "@/lib/rules";
import type { ConversationRow } from "@/lib/teacher";

type PortfolioData = {
  classCode: string;
  groupNumber: number;
  terrainId: TerrainId;
  state: PortfolioState;
  facilities: PlacedFacility[];
  scenes: Partial<Record<number, PortfolioState>>;
  surveyMarks?: SurveyMark[] | null;
  centralProblem?: CentralProblemValue | null;
  sample?: SampleFlags;
  prompts?: ConversationRow[];
};

type StepProps = { id: string; subject?: string; title: string; note?: string; map: React.ReactNode; children: React.ReactNode };

function Step({ id, subject, title, note, map, children }: StepProps) {
  return (
    <>
      {subject && <h2 className="pf-subject mt-2 border-b-2 border-neutral-800 text-xl font-bold">{subject}</h2>}
      <section id={id} className="pf-scene flex scroll-mt-4 flex-col gap-3 border-2 border-neutral-800 p-4 lg:flex-row print:flex-row">
        <div className="pf-map w-full max-w-md shrink-0 lg:w-[24rem]">{map}</div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h3 className="text-lg font-bold">
            {title}
            {note && <span className="ml-2 text-xs font-normal text-neutral-600">{note}</span>}
          </h3>
          {children}
        </div>
      </section>
    </>
  );
}

const sampleNote = (on: boolean | undefined) => (on ? "예시 자료예요" : undefined);
const NO_FACILITIES: PlacedFacility[] = [];

export default function PortfolioView({ teacherGroupId }: { teacherGroupId?: string } = {}) {
  const router = useRouter();
  const [data, setData] = useState<PortfolioData | null>(null);
  const [error, setError] = useState("");
  const endpoint = teacherGroupId ? `/api/teacher/group/${teacherGroupId}/portfolio` : "/api/portfolio";

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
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
  }, [router, endpoint]);

  if (error) return <p role="alert" className="p-8 text-center text-red-800">{error}</p>;
  if (!data) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  const sample = data.sample ?? NO_SAMPLE;
  const terrain = TERRAINS[data.terrainId];
  const residents = getResidents(data.terrainId);
  const s1 = pickScene(1, data.scenes, data.state, data.facilities);
  const s2 = pickScene(2, data.scenes, data.state, data.facilities);
  const s3 = pickScene(3, data.scenes, data.state, data.facilities);
  const marks = data.surveyMarks ?? [];
  const central = data.centralProblem ?? null;
  const hasSurvey = marks.length > 0 || !!central;
  const homeFacilities = s3.facilities.filter((f) => HOME_STAGE_FACILITIES.includes(f.type));
  const rows2Plan = requestRows(data.terrainId, s2.state.requests, NO_FACILITIES, undefined);
  const rows2 = requestRows(data.terrainId, s2.state.requests, s2.facilities, undefined);
  const rows3 = requestRows(data.terrainId, s3.state.requests, s3.facilities, s3.state.selfCheck);
  const edits = sceneTerrainEdits(s3.state);
  const constraints = terrainConstraintRows(data.terrainId, s3.state, s3.facilities);
  const reflection = s3.state.reflection?.trim();
  const note = (stage: 1 | 2 | 3, fromNow: boolean) => (sample.scenes[stage] ? "예시 자료예요" : fromNow ? "아직 제출 전" : undefined);

  const surveyLayer = (picked?: string[]) => ({ dots: marks, overlap: overlapOf(marks), picked });
  const probCells = problemCells(s1.state.problems);

  const steps = [
    ...(hasSurvey ? [{ id: "pf-survey", label: "주민 조사" }] : []),
    { id: "pf-central", label: "중심 문제" },
    { id: "pf-zones", label: "구역 배정" },
    { id: "pf-requests", label: "부탁 수첩" },
    { id: "pf-homes", label: "집 짓기" },
    { id: "pf-terrain", label: "지형 제약" },
    { id: "pf-city", label: "완성된 도시" },
  ];

  const scenes3D: Scene3D[] = [
    { label: "구역 배정 뒤", landuse: s1.state.landuse ?? {}, facilities: NO_FACILITIES, withResidents: false, problemCells: probCells },
    { label: "집 짓기 뒤", landuse: s2.state.landuse ?? {}, facilities: s2.facilities, withResidents: true, problemCells: [] },
    { label: "완성된 도시", landuse: s3.state.landuse ?? {}, facilities: s3.facilities, terrainEdits: s3.state.terrainEdits, withResidents: true, problemCells: [] },
  ];

  return (
    <div className="pf-page mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={teacherGroupId ? `/teacher/group/${teacherGroupId}` : "/play"}
          className="rounded-md border-2 border-neutral-400 px-3 py-1 hover:border-neutral-900"
        >
          {teacherGroupId ? "← 모둠 자세히 보기로" : "← 지도로 돌아가기"}
        </Link>
        <button type="button" onClick={() => window.print()} className="rounded-md bg-neutral-900 px-4 py-2 font-bold text-white">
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

      <nav aria-label="변화 과정" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm print:hidden">
        <strong>변화 과정</strong>
        {steps.map((s, i) => (
          <span key={s.id}>
            {i > 0 && <span aria-hidden> → </span>}
            <a href={`#${s.id}`} className="underline">
              {s.label}
            </a>
          </span>
        ))}
      </nav>

      {teacherGroupId && <Portfolio3D terrainId={data.terrainId} scenes={scenes3D} />}
      {teacherGroupId && <PromptsSection rows={data.prompts ?? []} />}

      {hasSurvey && (
        <Step
          id="pf-survey"
          subject="사회"
          title="① 주민 조사"
          note={sampleNote(sample.survey)}
          map={<FlatMap compact terrainId={data.terrainId} surveyLayer={surveyLayer()} />}
        >
          <Block title="주민에게 들은 불편 (점 찍기)">
            <SurveyLegend terrainId={data.terrainId} />
            <SurveyMarkList terrainId={data.terrainId} marks={marks} />
          </Block>
        </Step>
      )}

      <Step
        id="pf-central"
        subject={hasSurvey ? undefined : "사회"}
        title="② 중심 문제"
        note={note(1, s1.fromNow) ?? sampleNote(sample.survey)}
        map={
          central ? (
            <FlatMap compact terrainId={data.terrainId} surveyLayer={surveyLayer(central.cells)} />
          ) : (
            <FlatMap compact terrainId={data.terrainId} problemCells={probCells} />
          )
        }
      >
        {central && (
          <Block title="우리 모둠의 중심 문제">
            <p className="text-sm">
              <strong>{central.type}</strong> — {central.reason}
            </p>
          </Block>
        )}
        <ProblemsSection problems={s1.state.problems} problemList={s1.state.problemList} />
        <RecorderSection recorder={s1.state.recorder} only="evidence" />
      </Step>

      <Step
        id="pf-zones"
        title="③ 구역 배정"
        note={note(1, s1.fromNow)}
        map={<FlatMap compact terrainId={data.terrainId} landuse={s1.state.landuse} problemCells={probCells} />}
      >
        <LanduseSection landuse={s1.state.landuse} reason={s1.state.landuseReason} />
        <RecorderSection recorder={s1.state.recorder} only="map" />
      </Step>

      <Step
        id="pf-requests"
        subject="가정"
        title="④ 부탁 수첩"
        note={note(2, s2.fromNow)}
        map={<FlatMap compact terrainId={data.terrainId} landuse={s2.state.landuse} residents={residents} />}
      >
        <RequestsSection rows={rows2Plan} />
        <VerdictSection summary={verdictSummary(s2.state.interview)} />
      </Step>

      <Step
        id="pf-homes"
        title="⑤ 집 짓기"
        note={note(2, s2.fromNow)}
        map={<FlatMap compact terrainId={data.terrainId} landuse={s2.state.landuse} facilities={s2.facilities} residents={residents} />}
      >
        <FacilitiesSection facilities={s2.facilities} />
        <RequestsSection rows={rows2} />
      </Step>

      <Step
        id="pf-terrain"
        subject="기술"
        title="⑥ 지형 제약"
        note={note(3, s3.fromNow)}
        map={<FlatMap compact terrainId={data.terrainId} landuse={s3.state.landuse} facilities={homeFacilities} terrainEdits={s3.state.terrainEdits} />}
      >
        <ConstraintsSection lines={constraints} />
        <TerrainEditsSection rows={edits} />
        <DecisionsSection decisions={s3.state.decisions} />
      </Step>

      <Step
        id="pf-city"
        title="⑦ 완성된 도시와 평가"
        note={note(3, s3.fromNow) ?? sampleNote(sample.evaluation)}
        map={<FlatMap compact terrainId={data.terrainId} landuse={s3.state.landuse} facilities={s3.facilities} terrainEdits={s3.state.terrainEdits} />}
      >
        <FacilitiesSection facilities={s3.facilities} />
        <RequestsSection rows={rows3} withEvidence />
        <EvaluationSection evaluation={s3.state.evaluation} />
      </Step>

      <section className="pf-scene flex flex-col gap-1 border-2 border-neutral-800 p-4">
        <Block title="큰 물음: 이 땅에는 누가 살고, 모두가 살기 좋으려면 무엇이 필요할까?">
          {reflection ? <p className="whitespace-pre-wrap text-sm">{reflection}</p> : <Empty>아직 쓰지 않았어요.</Empty>}
        </Block>
      </section>
    </div>
  );
}
