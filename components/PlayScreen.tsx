"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import CommentBubbles from "@/components/CommentBubbles";
import StageGoal from "@/components/StageGoal";
import InterviewStage, { type InterviewResidentView } from "@/components/stage2/InterviewStage";
import Map3DButton from "@/components/map/Map3DButton";
import { preloadMap3D } from "@/components/map/map3dLoader";
import SocialStage from "@/components/stage1/SocialStage";
import SurveyOverview from "@/components/stage1/SurveyOverview";
import SurveyStage, { useSurveyData, type SurveyApi } from "@/components/stage1/SurveyStage";
import TechStage from "@/components/stage3/TechStage";
import { TERRAINS } from "@/data/terrains";
import { DEMO_GROUP_NUMBER, DEMO_SCENE_NAMES, demoSceneStep, demoSurveyStep, isDemoSceneStage } from "@/lib/survey";
import { CELL_KINDS, CELL_KIND_ORDER } from "@/lib/map";
import {
  clearStudentLogin,
  dismissSyncNotice,
  readOpenStage,
  readDemoScene,
  readStudentLogin,
  readSyncNotice,
  readSurveyStep,
  sendDemoStep,
  startGroupSync,
  subscribeStudentLogin,
  type StudentLogin,
} from "@/lib/store";

// 서버에서는 아직 모르므로 undefined, 브라우저에서 로그인이 없으면 null.
const getServerSnapshot = () => undefined;

const STAGE_NAMES: Record<number, string> = {
  1: "1단계 사회 · 문제 찾기",
  2: "2단계 가정 · 인터뷰",
  3: "3단계 기술 · 도시 짓기",
};

function Stage1({ login, survey }: { login: StudentLogin; survey: SurveyApi }) {
  if (survey.step === null) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;
  if (survey.step >= 1 && survey.step <= 4) {
    return <SurveyStage login={login} step={survey.step} marks={survey.marks} postMark={survey.postMark} talks={survey.talks} addTalk={survey.addTalk} />;
  }
  if (survey.step === 5) {
    return (
      <SurveyOverview
        terrainId={login.terrainId}
        marks={survey.marks}
        centralProblem={survey.centralProblem}
        onSave={survey.saveCentralProblem}
      />
    );
  }
  return <SocialStage login={login} survey={survey.step === 6 ? survey : undefined} />;
}

// 시연용 사회 장면 이름: 주민 조사 → 중심 문제 → 구역 나누기
const SURVEY_SCENE_NAMES: Record<number, string> = { 0: "시작 전", 1: "주민 조사", 2: "주민 조사", 3: "주민 조사", 4: "주민 조사", 5: "중심 문제", 6: "구역 나누기" };

// 시연용(1모둠만): 교사가 교과(단계)를 열면, 그 안의 주민 조사 단계는 1모둠 학생이 이전/다음으로 넘긴다.
function DemoStepButtons({ login, openStage }: { login: StudentLogin; openStage: number }) {
  const getStep = useCallback(() => readSurveyStep(login), [login]);
  const step = useSyncExternalStore(subscribeStudentLogin, getStep, () => 0);
  const getScene = useCallback(() => readDemoScene(login), [login]);
  const sceneNo = useSyncExternalStore(subscribeStudentLogin, getScene, () => 1);
  const scene = isDemoSceneStage(openStage);
  const base = { groupNumber: login.groupNumber, openStage };
  const canPrev = scene ? demoSceneStep({ ...base, scene: sceneNo, action: "prev" }).ok : demoSurveyStep({ ...base, step, action: "prev" }).ok;
  const canNext = scene ? demoSceneStep({ ...base, scene: sceneNo, action: "next" }).ok : demoSurveyStep({ ...base, step, action: "next" }).ok;
  const cls = "rounded-md border-2 border-neutral-400 px-3 py-1 hover:border-neutral-900 disabled:opacity-40 disabled:hover:border-neutral-400";
  return (
    <span className="flex items-center gap-2" aria-label="시연용 단계 넘기기">
      <button type="button" className={cls} disabled={!canPrev} onClick={() => sendDemoStep(login, "prev")}>
        ◀ 이전
      </button>
      {scene ? <span className="font-bold text-neutral-900">{isDemoSceneStage(openStage) ? DEMO_SCENE_NAMES[openStage][sceneNo - 1] : ""}</span> : <span className="font-bold text-neutral-900">{SURVEY_SCENE_NAMES[step] ?? "주민 조사"}</span>}
      <button type="button" className={cls} disabled={!canNext} onClick={() => sendDemoStep(login, "next")}>
        다음 ▶
      </button>
    </span>
  );
}

export default function PlayScreen({ interviewResidents }: { interviewResidents: InterviewResidentView[] }) {
  const router = useRouter();
  const login = useSyncExternalStore(subscribeStudentLogin, readStudentLogin, getServerSnapshot);
  const getOpenStage = useCallback(() => (login ? readOpenStage(login) : null), [login]);
  // 어느 단계를 보여 줄지는 서버가 정한다. 학생이 바꾸는 길은 없다.
  const openStage = useSyncExternalStore(subscribeStudentLogin, getOpenStage, getServerSnapshot);
  const notice = useSyncExternalStore(subscribeStudentLogin, readSyncNotice, getServerSnapshot);

  useEffect(() => {
    if (login === null) router.replace("/");
  }, [login, router]);

  useEffect(() => (login ? startGroupSync(login) : undefined), [login]);
  useEffect(() => preloadMap3D(), []);

  const survey = useSurveyData(Boolean(login) && openStage === 1);
  useEffect(() => {
    if (notice?.authLost) {
      clearStudentLogin();
      dismissSyncNotice();
    }
  }, [notice]);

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
          {login.groupNumber === DEMO_GROUP_NUMBER && (openStage === 1 || openStage === 2 || openStage === 3) && <DemoStepButtons login={login} openStage={openStage} />}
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

      {notice && !notice.authLost && (
        <p role="alert" className="flex items-center justify-between gap-3 border-2 border-red-700 bg-red-50 px-3 py-2 text-red-800">
          <span>{notice.text}</span>
          <button type="button" onClick={dismissSyncNotice} className="font-bold underline">
            닫기
          </button>
        </p>
      )}

      <nav aria-label="수업 단계" className="flex flex-wrap items-center gap-2">
        {openStage ? (
          <span className="border-2 border-neutral-900 bg-neutral-900 px-4 py-2 font-bold text-white">
            {STAGE_NAMES[openStage]}
          </span>
        ) : null}
        <Map3DButton login={login} />
      </nav>

      <CommentBubbles login={login} />

      {(openStage === 1 || openStage === 2 || openStage === 3) && <StageGoal stage={openStage} />}

      {openStage === null || openStage === undefined ? (
        <p className="p-8 text-center text-neutral-600">불러오는 중…</p>
      ) : openStage === 0 ? (
        <p className="border-2 border-dashed border-neutral-400 p-8 text-center text-xl font-bold">
          선생님이 열어 주시면 시작해요. 잠깐만 기다려 주세요.
        </p>
      ) : openStage === 1 ? (
        <Stage1 login={login} survey={survey} />
      ) : openStage === 2 ? (
        <InterviewStage login={login} interviewResidents={interviewResidents} />
      ) : (
        <TechStage login={login} aiResidentIds={interviewResidents.map((r) => r.id)} />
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
    </div>
  );
}
