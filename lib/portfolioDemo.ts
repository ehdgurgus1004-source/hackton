// 포트폴리오 시연: 1모둠(DEMO_GROUP_NUMBER)은 아직 하지 않은 장면도 평창 예시 자료로 채워서 늘 끝까지 보이게 한다.
// 새 좌표나 새 글을 만들지 않고 data/seeds.ts(= seeds.json), lib/seedState.ts의 장면을 그대로 쓴다.
import { HOME_STAGE_FACILITIES } from "@/data/facilities";
import { DEMO_EVALUATION } from "@/data/portfolioDemo";
import type { TerrainId } from "@/data/terrains";
import { hasEvaluationText } from "@/lib/evaluation";
import { NO_SAMPLE, type PortfolioState, type SampleFlags } from "@/lib/portfolio";
import type { PlacedFacility } from "@/lib/rules";
import { seedCentralProblem, seedScenes, seedSurveyMarks } from "@/lib/seedState";
import { DEMO_GROUP_NUMBER, type CentralProblem, type SurveyMark } from "@/lib/survey";

export type DemoInput = {
  groupNumber: number;
  terrainId: TerrainId;
  scenes: Partial<Record<number, PortfolioState>>;
  surveyMarks: SurveyMark[] | null;
  centralProblem: CentralProblem | null;
};

export type DemoOutput = {
  scenes: Partial<Record<number, PortfolioState>>;
  surveyMarks: SurveyMark[] | null;
  centralProblem: CentralProblem | null;
  sample: SampleFlags;
};

// 1모둠이 아닌 모둠은 그대로 돌려준다. 1모둠은 내지 않은 장면, 비어 있는 조사와 평가만 예시로 채운다.
export function fillDemoPortfolio(input: DemoInput): DemoOutput {
  if (input.groupNumber !== DEMO_GROUP_NUMBER) {
    return { scenes: input.scenes, surveyMarks: input.surveyMarks, centralProblem: input.centralProblem, sample: NO_SAMPLE };
  }
  const { terrainId } = input;
  const seeds = seedScenes(terrainId);
  const homeFacilities: PlacedFacility[] = seeds[3].facilities.filter((f) => HOME_STAGE_FACILITIES.includes(f.type));
  const sample: SampleFlags = { survey: false, scenes: { 1: false, 2: false, 3: false }, evaluation: false };
  const scenes: Partial<Record<number, PortfolioState>> = { ...input.scenes };

  if (!scenes[1]) {
    scenes[1] = seeds[1];
    sample.scenes[1] = true;
  }
  if (!scenes[2]) {
    scenes[2] = { ...seeds[2], facilities: homeFacilities };
    sample.scenes[2] = true;
  }
  if (!scenes[3]) {
    scenes[3] = seeds[3];
    sample.scenes[3] = true;
  }
  const third = scenes[3] as PortfolioState;
  const evaluation = DEMO_EVALUATION[terrainId];
  if (evaluation && !hasEvaluationText(third.evaluation)) {
    scenes[3] = { ...third, evaluation };
    sample.evaluation = true;
  }

  let surveyMarks = input.surveyMarks;
  if (!surveyMarks || surveyMarks.length === 0) {
    surveyMarks = seedSurveyMarks(terrainId, "demo");
    sample.survey = true;
  }
  let centralProblem = input.centralProblem;
  if (!centralProblem) {
    centralProblem = scenes[1]?.centralProblem ?? seedCentralProblem(terrainId);
    sample.survey = true;
  }
  return { scenes, surveyMarks, centralProblem, sample };
}
