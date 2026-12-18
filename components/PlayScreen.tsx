"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import InterviewStage, { type InterviewResidentView } from "@/components/stage2/InterviewStage";
import Map3DButton from "@/components/map/Map3DButton";
import SocialStage from "@/components/stage1/SocialStage";
import TerrainPreview from "@/components/map/TerrainPreview";
import TechStage from "@/components/stage3/TechStage";
import { TERRAINS } from "@/data/terrains";
import { CELL_KINDS, CELL_KIND_ORDER } from "@/lib/map";
import { clearStudentLogin, readStudentLogin, subscribeStudentLogin } from "@/lib/store";

// 서버에서는 아직 모르므로 undefined, 브라우저에서 로그인이 없으면 null.
const getServerSnapshot = () => undefined;

const STAGE_TABS = [
  { stage: 1, label: "1단계 사회 · 문제 찾기" },
  { stage: 2, label: "2단계 가정 · 인터뷰" },
  { stage: 3, label: "3단계 기술 · 도시 짓기" },
] as const;

export default function PlayScreen({ interviewResidents }: { interviewResidents: InterviewResidentView[] }) {
  const router = useRouter();
  const login = useSyncExternalStore(subscribeStudentLogin, readStudentLogin, getServerSnapshot);
  const [stage, setStage] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    if (login === null) router.replace("/");
  }, [login, router]);

  if (!login) {
    return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;
  }

  const terrain = TERRAINS[login.terrainId];

  function handleLogout() {
    clearStudentLogin();
    router.replace("/");
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-neutral-800 pb-3">
        <div>
          <h1 className="text-2xl font-bold">{terrain.name}</h1>
          <p className="text-neutral-700">닮은 지역: {terrain.similarRegion}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-md bg-neutral-900 px-3 py-1 text-lg font-bold text-white">
            {login.groupNumber}모둠
          </span>
          <span className="text-neutral-700">학급 {login.classCode}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md border-2 border-neutral-400 px-3 py-1 hover:border-neutral-900"
          >
            나가기
          </button>
        </div>
      </header>

      <nav aria-label="수업 단계" className="flex flex-wrap gap-2">
        {STAGE_TABS.map((t) => (
          <button
            key={t.stage}
            type="button"
            onClick={() => setStage(t.stage)}
            aria-current={stage === t.stage ? "page" : undefined}
            className={`border-2 border-neutral-900 px-4 py-2 font-bold ${
              stage === t.stage ? "bg-neutral-900 text-white" : "bg-white text-neutral-900"
            }`}
          >
            {t.label}
          </button>
        ))}
        <Map3DButton login={login} />
      </nav>

      {stage === 1 ? (
        <SocialStage login={login} />
      ) : stage === 2 ? (
        <InterviewStage login={login} interviewResidents={interviewResidents} />
      ) : (
        <TechStage login={login} />
      )}

      <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="지도 보는 법">
        {CELL_KIND_ORDER.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span
              className="inline-flex h-6 w-6 items-center justify-center border border-neutral-800 text-sm"
              style={{ backgroundColor: CELL_KINDS[k].color }}
            >
              {CELL_KINDS[k].emoji}
            </span>
            {CELL_KINDS[k].name}
          </li>
        ))}
      </ul>

      <TerrainPreview currentId={login.terrainId} />
    </div>
  );
}
