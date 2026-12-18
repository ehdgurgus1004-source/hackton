// 3단계 주민 질문(DESIGN.md 9장 kind 2, kind 3)의 순수 함수. 서버 라우트와 학생 화면이 함께 쓴다.
// 규칙 판정은 lib/rules.ts가 하고, 이 파일은 그 결과를 주민에게 건넬 글로 바꾸기만 한다.
import { FACILITY_BY_ID } from "@/data/facilities";
import { LANDUSE_KINDS, LANDUSE_ORDER } from "@/lib/map";
import {
  cellDistance,
  checkTerrainRules,
  requestStatus,
  type NotebookRequest,
  type RuleInput,
} from "@/lib/rules";
import { isSingleQuestion } from "@/lib/social";
import { terrainEditRows } from "@/lib/terrainEdit";
import { trimAnswer } from "@/lib/interview";

export const SHOW_COOLDOWN_MS = 60_000;
export const RESIDENT_QUESTION_MAX_SENTENCES = 2;

// 7장 표의 '걸리는 때'를 주민이 알아듣는 말로 풀어 쓴 것. 좌표와 칸 기호는 넣지 않는다.
// 규칙이 늘어나도 이 파일이 먼저 깨지지 않도록 키를 string으로 둔다. 없는 규칙은 읽는 쪽에서 건너뛴다.
export const RULE_WHEN_PLAIN: Record<string, string> = {
  T1: "아이나 어르신이 지내는 곳이 하천 바로 옆에 있는데, 가까이에 제방이 없어요",
  T2: "사람들이 꺼리는 시설에서 2칸 안에 사람이 지내는 곳이나 주민의 집이 있어요",
  T3: "물이 들고 나는 갯벌이나 모래사장에 자연과 어울리지 않는 시설이 들어섰어요",
  T4: "숲이나 산에 자연과 어울리지 않는 시설이 들어섰어요",
  T5: "사람이 사는 집에서 2칸 안에 도로나 다리가 없어요",
  T6: "모둠이 지키기로 한 보전 땅에 자연과 어울리지 않는 시설이 들어섰어요",
  T7: "사람들이 꺼리는 시설에서 2칸 안에 하천이나 호수가 있어요",
  T8: "숲이나 산을 깎아 새 땅을 만들었어요",
};

export type RequestBrief = Pick<NotebookRequest, "facilityId" | "relation" | "distance">;

// 수첩의 부탁이 어긋났을 때 주민의 처지에서 쓴 문장.
export function requestWhenText(request: RequestBrief): string {
  const name = FACILITY_BY_ID[request.facilityId].name;
  return request.relation === "beyond"
    ? `제 집에서 ${request.distance}칸 안에는 ${name}이(가) 없었으면 한다고 부탁했는데, 그 안에 ${name}이(가) 들어왔어요`
    : `제 집에서 ${request.distance}칸 안에 ${name}이(가) 있으면 좋겠다고 부탁했는데, 아직 그 안에 없어요`;
}

const RELATION_TEXT = { within: "안에 있으면 좋겠다", beyond: "안에는 없었으면 한다" } as const;
const STATUS_TEXT = { met: "지켜짐", pending: "아직", broken: "어긋남" } as const;

// kind 3: 지도를 글로 바꾼다. 좌표, 학생이 쓴 글(부탁의 이유)은 넣지 않는다.
export function cityText(
  input: RuleInput,
  residentId: string,
  residentNames: Record<string, string>,
  maxFacilities = 15,
): string {
  const home = input.residents.find((r) => r.id === residentId)?.home;
  if (!home) return "";
  const lines: string[] = [];

  const near = [...input.facilities]
    .map((f) => ({ name: FACILITY_BY_ID[f.type].name, d: cellDistance(f, home) }))
    .sort((a, b) => a.d - b.d || a.name.localeCompare(b.name, "ko"));
  lines.push("[당신의 집에서 가까운 순서로 본 시설]");
  if (near.length === 0) lines.push("- 아직 놓인 시설이 없습니다.");
  for (const f of near.slice(0, maxFacilities)) lines.push(`- ${f.name}: ${f.d}칸`);
  if (near.length > maxFacilities) lines.push(`- 그 밖에 시설 ${near.length - maxFacilities}개가 더 멀리 있습니다.`);

  lines.push("", "[모둠 수첩의 부탁과 지금 상태]");
  if (input.requests.length === 0) lines.push("- 수첩에 적힌 부탁이 없습니다.");
  for (const r of input.requests) {
    const who = r.residentId === residentId ? "당신" : (residentNames[r.residentId] ?? "다른 주민");
    const status = requestStatus(r, input.residents, input.facilities);
    lines.push(
      `- ${who}의 부탁: 집에서 ${r.distance}칸 ${RELATION_TEXT[r.relation]} — ${FACILITY_BY_ID[r.facilityId].name} → ${STATUS_TEXT[status]}`,
    );
  }

  lines.push("", "[지금 걸려 있는 지형 규칙]");
  const hits = checkTerrainRules(input);
  if (hits.length === 0) lines.push("- 없습니다.");
  for (const h of hits) {
    if (h.kind !== "rule") continue;
    const when = RULE_WHEN_PLAIN[h.ruleId];
    if (!when) continue;
    // 땅을 바꾼 규칙(T8)은 시설이 아니라 칸에 걸린다.
    const what = FACILITY_BY_ID[h.facility.type]?.name ?? "새로 만든 땅";
    lines.push(`- ${what}(당신 집에서 ${cellDistance(h.facility, home)}칸): ${when}`);
  }

  lines.push("", "[토지이용 구역별 칸 수]");
  const counts = Object.values(input.landuse).reduce<Record<string, number>>((acc, k) => {
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});
  lines.push(LANDUSE_ORDER.map((k) => `${LANDUSE_KINDS[k].name} ${counts[k] ?? 0}칸`).join(", "));

  const changed = terrainEditRows(input.terrainEdits);
  if (changed.length > 0) {
    lines.push("", `[모둠이 바꾼 땅: ${changed.length}칸. 원래 땅과 학생이 쓴 이유는 학생이 쓴 자료]`);
    lines.push('"""');
    for (const c of changed) {
      const reason = c.reason.replace(/"""/g, "'''").replace(/\s+/g, " ").trim();
      lines.push(`- 당신 집에서 ${cellDistance(c, home)}칸, 원래 ${c.fromName}: ${reason}`);
    }
    lines.push('"""');
  }
  return lines.join("\n");
}

// 준비한 고정 질문 가운데 아직 쓰지 않은 것. 다 썼으면 처음부터 다시 돈다.
export function pickFixedQuestion(fixed: string[], used: string[]): string {
  const fresh = fixed.find((q) => !used.includes(q));
  return fresh ?? fixed[used.length % Math.max(fixed.length, 1)] ?? "";
}

// 다음에 누를 수 있을 때까지 남은 초. 0이면 지금 누를 수 있다.
export function showWaitSeconds(lastAt: string | null | undefined, now: number): number {
  if (!lastAt) return 0;
  const at = Date.parse(lastAt);
  if (Number.isNaN(at)) return 0;
  return Math.max(0, Math.ceil((at + SHOW_COOLDOWN_MS - now) / 1000));
}

const COORDINATE = /\(\s*\d+\s*,\s*\d+\s*\)|\d+\s*번?\s*칸\s*(?:으로|에|쪽)\s*(?:옮|놓|지)/;

// 주민의 질문을 다듬고 검사한다. 질문이 1개가 아니거나 좌표·위치 지시가 있으면 null(고정 질문을 쓴다).
export function checkResidentQuestion(raw: string): string | null {
  if (raw.includes("[역할밖]")) return null;
  const text = trimAnswer(raw, RESIDENT_QUESTION_MAX_SENTENCES);
  if (!text || !isSingleQuestion(text) || COORDINATE.test(text)) return null;
  return text;
}
