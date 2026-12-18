// DESIGN.md 14장 3단계 4-2: 세 기준(사용자 요구, 환경과 조건, 지속가능성)마다 앱이 보여 주는 사실.
// 사실만 계산한다. 점수, 등급, 잘잘못은 만들지 않는다.
import { FACILITY_BY_ID, NATURE_FRIENDLY } from "@/data/facilities";
import { checkTerrainRules, requestStatus, type RuleId, type RuleInput } from "@/lib/rules";
import { terrainEditRows } from "@/lib/terrainEdit";

export type Evaluation = { needs: string; conditions: string; sustainability: string; improvement: string };
export const EMPTY_EVALUATION: Evaluation = { needs: "", conditions: "", sustainability: "", improvement: "" };
export const EVALUATION_KEYS = ["needs", "conditions", "sustainability", "improvement"] as const;
export const EVALUATION_MAX_LENGTH = 200;
export const EVALUATION_MISSING_MESSAGE = "'최종 검토하기'에서 세 기준으로 마을을 평가하고, 고친 점을 한 줄 써 주세요.";

// 저장된 값이 없거나 모양이 달라도(예시 자료 등) 네 칸이 모두 글로 채워진 값을 돌려준다.
export function normalizeEvaluation(value: unknown): Evaluation {
  const v = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const pick = (k: keyof Evaluation) => (typeof v[k] === "string" ? (v[k] as string) : "");
  return { needs: pick("needs"), conditions: pick("conditions"), sustainability: pick("sustainability"), improvement: pick("improvement") };
}

export function isEvaluationComplete(value: unknown): boolean {
  const e = normalizeEvaluation(value);
  return EVALUATION_KEYS.every((k) => e[k].trim().length > 0);
}

export function hasEvaluationText(value: unknown): boolean {
  const e = normalizeEvaluation(value);
  return EVALUATION_KEYS.some((k) => e[k].trim().length > 0);
}

// 규칙마다 걸린 까닭을 쉬운 말로. 질문이 아니라 사실만 적는다.
export const RULE_PLAIN: Record<RuleId, string> = {
  T1: "물가에 있고 제방이 가까이 없어요",
  T2: "꺼리는 시설이 돌봄 시설이나 집과 가까워요",
  T3: "갯벌이나 모래사장에 놓였어요",
  T4: "숲이나 산에 놓였어요",
  T5: "가까이에 도로나 다리가 없어요",
  T6: "보전하기로 칠한 땅에 놓였어요",
  T7: "꺼리는 시설이 물과 가까워요",
  T8: "바꾼 땅 가까이에 자연과 어울리는 시설이나 물을 모으는 시설이 없어요",
};

export type ConditionItem = { ruleId: RuleId; facilityName: string; x: number; y: number; text: string };

export type EvaluationFacts = {
  needs: { met: number; pending: number; broken: number; total: number };
  conditions: { items: ConditionItem[] };
  sustainability: {
    changedCells: number;
    t8Cells: { x: number; y: number }[];
    conserveFacilities: { facilityName: string; x: number; y: number }[];
    natureFriendlyCount: number;
  };
};

export function evaluationFacts(input: RuleInput): EvaluationFacts {
  const needs = { met: 0, pending: 0, broken: 0, total: input.requests.length };
  for (const r of input.requests) needs[requestStatus(r, input.residents, input.facilities)]++;

  const issues = checkTerrainRules(input).filter((i) => i.kind === "rule");
  const conditions: ConditionItem[] = [];
  const t8Cells: { x: number; y: number }[] = [];
  const conserveFacilities: EvaluationFacts["sustainability"]["conserveFacilities"] = [];
  for (const i of issues) {
    if (i.kind !== "rule") continue;
    const { x, y } = i.facility;
    const facilityName = FACILITY_BY_ID[i.facility.type]?.name ?? i.facility.type;
    if (i.ruleId === "T8") {
      t8Cells.push({ x, y });
      continue;
    }
    // T6은 환경과 조건과 지속가능성 두 곳에서 모두 보인다.
    if (i.ruleId === "T6") conserveFacilities.push({ facilityName, x, y });
    conditions.push({ ruleId: i.ruleId, facilityName, x, y, text: `${facilityName} (${x}, ${y}): ${RULE_PLAIN[i.ruleId]}` });
  }

  return {
    needs,
    conditions: { items: conditions },
    sustainability: {
      changedCells: terrainEditRows(input.terrainEdits).length,
      t8Cells,
      conserveFacilities,
      natureFriendlyCount: input.facilities.filter((f) => NATURE_FRIENDLY.includes(f.type)).length,
    },
  };
}
