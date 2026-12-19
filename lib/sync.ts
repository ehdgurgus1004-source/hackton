// 단계 검사와 배치 충돌 검사. 서버 라우트가 부르는 순수 함수라서 테스트할 수 있다.
import { FACILITY_BY_ID, type FacilityId } from "@/data/facilities";
import type { TerrainId } from "@/data/terrains";
import { getResidents } from "@/data/residents";
import { getTerrainGrid, type MapSize } from "@/lib/map";
import { applyTerrainEdits, canPlace, type PlacedFacility, type TerrainEdits } from "@/lib/rules";
import { isVerdictOnlyChange } from "@/lib/finalCheck";
import { parseCentralProblem } from "@/lib/survey";
import { parseSurveyTalks } from "@/lib/surveyTalk";
import { validateTerrainEdits } from "@/lib/terrainEdit";

export type Stage = 1 | 2 | 3;
export const STAGES: Stage[] = [1, 2, 3];

// 모둠 state의 키가 어느 단계에서 쓰이는지. 시설(facilities)은 placements 표로 따로 저장한다.
export const STATE_KEY_STAGE: Record<string, Stage> = {
  problems: 1,
  problemList: 1,
  landuseReason: 1,
  recorder: 1,
  socialSubmittedAt: 1,
  landuse: 1,
  centralProblem: 1,
  surveyTalks: 1,
  requests: 2,
  exampleNotebook: 2,
  interview: 2,
  interviewSubmittedAt: 2,
  decisions: 3,
  terrainEdits: 3,
  hitCounts: 3,
  pending: 3,
  selfCheck: 3,
  evaluation: 3,
  reflection: 3,
  submittedAt: 3,
};

export function isStage(value: unknown): value is Stage {
  return value === 1 || value === 2 || value === 3;
}

// 지금 열린 단계에서만 저장할 수 있다. 0은 아직 아무 단계도 열리지 않은 것이다.
export function canWriteStage(openStage: number, stage: number): boolean {
  return isStage(stage) && openStage === stage;
}

export function splitStatePatch(
  patch: Record<string, unknown>,
  openStage: number,
  stored?: Record<string, unknown>,
): { allowed: Record<string, unknown>; rejected: string[] } {
  const allowed: Record<string, unknown> = {};
  const rejected: string[] = [];
  for (const [key, value] of Object.entries(patch)) {
    const stage = STATE_KEY_STAGE[key];
    if (stage !== undefined && canWriteStage(openStage, stage)) allowed[key] = value;
    // 최종 점검(3단계)에서는 주민 답의 판정만 고칠 수 있다.
    else if (key === "interview" && openStage === 3 && isVerdictOnlyChange(stored?.interview, value)) allowed[key] = value;
    else rejected.push(key);
  }
  return { allowed, rejected };
}

// 저장하기 전에 patch 안의 값을 검사한다. 지금은 terrainEdits(8칸 한도, 숲·산 칸만, 이유 필수)만 본다.
export function checkStatePatchValues(terrainId: TerrainId, patch: Record<string, unknown>): { ok: true } | { ok: false; message: string } {
  if (Object.hasOwn(patch, "surveyTalks") && !parseSurveyTalks(patch.surveyTalks)) {
    return { ok: false, message: "대화 기록이 올바르지 않아요." };
  }
  if (Object.hasOwn(patch, "terrainEdits")) {
    return validateTerrainEdits(getTerrainGrid(terrainId), getResidents(terrainId), patch.terrainEdits);
  }
  return { ok: true };
}

// 주민 조사(14장 1-0) 중에는 1단계의 문제 찍기 키가 잠기고, 중심 문제는 종합 지도(5) 이후에만 받는다.
export function checkSurveyStatePatch(surveyStep: number, patch: Record<string, unknown>, size?: MapSize): { ok: true } | { ok: false; message: string } {
  if (surveyStep >= 1 && surveyStep <= 4) {
    const locked = Object.keys(patch).filter((k) => k !== "centralProblem" && k !== "surveyTalks" && STATE_KEY_STAGE[k] === 1);
    if (locked.length > 0) return { ok: false, message: "주민 조사 중에는 구역 나누기를 할 수 없어요." };
  }
  if (Object.hasOwn(patch, "centralProblem")) {
    if (surveyStep < 5) return { ok: false, message: "종합 지도를 본 뒤에 중심 문제를 정할 수 있어요." };
    if (!parseCentralProblem(patch.centralProblem, size)) return { ok: false, message: "중심 문제 내용이 올바르지 않아요." };
  }
  return { ok: true };
}

export type PlacementInput = { id: string; type: string; x: number; y: number };
export type PlacementCheck =
  | { ok: true }
  | { ok: false; reason: "bad_input" | "outside" | "water" | "home" | "occupied"; message: string };

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function isFacilityId(value: unknown): value is FacilityId {
  return typeof value === "string" && Object.hasOwn(FACILITY_BY_ID, value);
}

// 같은 칸 충돌과 물 위 배치를 막는다(규칙 위반은 막지 않는다). existing은 서버에 이미 있는 배치.
export function checkPlacement(
  terrainId: TerrainId,
  existing: PlacedFacility[],
  input: PlacementInput,
  moving: boolean,
  terrainEdits?: TerrainEdits | null,
): PlacementCheck {
  if (!ID_PATTERN.test(input.id) || !isFacilityId(input.type) || !Number.isInteger(input.x) || !Number.isInteger(input.y)) {
    return { ok: false, reason: "bad_input", message: "배치 정보가 올바르지 않아요." };
  }
  const known = existing.some((f) => f.id === input.id);
  if (moving !== known) {
    return { ok: false, reason: "bad_input", message: moving ? "옮길 시설이 없어요." : "이미 있는 시설이에요." };
  }
  const check = canPlace(
    { grid: applyTerrainEdits(getTerrainGrid(terrainId), terrainEdits), residents: getResidents(terrainId), facilities: existing },
    input.type,
    input.x,
    input.y,
    input.id,
  );
  if (check.ok) return check;
  const message = check.reason === "occupied" ? "다른 친구가 방금 그 칸에 시설을 놓았어요." : check.message;
  return { ok: false, reason: check.reason, message };
}
