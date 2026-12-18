// DESIGN.md 14장 1-0. 사회 1차시 주민 조사의 고정 대사와 표정. 자료는 data/prepared/survey.json 하나만 읽고 다시 옮겨 적지 않는다.
import survey from "@/data/prepared/survey.json";
import type { TerrainId } from "@/data/terrains";

export type SurveyExpression = "calm" | "smile" | "tired" | "worried";

export type SurveyLine = { expr: SurveyExpression; text: string };

export type SurveyResident = {
  seat: number;
  residentId: string;
  name: string;
  intro: string;
  surveyOnly: boolean;
  portrait: string;
  lines: SurveyLine[];
};

type SurveyFile = {
  limits: { marksPerResident: number; memoMax: number };
  expressions: Record<SurveyExpression, { emoji: string; label: string }>;
  memoChoices: string[];
  terrains: Record<TerrainId, { residents: SurveyResident[] }>;
};

const data = survey as unknown as SurveyFile;

export const SURVEY_LIMITS = data.limits;
export const SURVEY_EXPRESSIONS = data.expressions;
export const SURVEY_MEMO_CHOICES = data.memoChoices;

export function getSurveyResidents(terrainId: TerrainId): SurveyResident[] {
  return data.terrains[terrainId]?.residents ?? [];
}
