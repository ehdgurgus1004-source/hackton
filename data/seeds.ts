// DESIGN.md 11장 예시 자료. 좌표는 data/prepared/seeds.json에서 그대로 읽는다. 여기서 바꾸지 않는다.
// 장면 1(사회 끝) = 문제 + 토지이용, 장면 2(가정 끝) = + 부탁, 장면 3(기술 끝) = + 시설.
import type { FacilityId } from "@/data/facilities";
import type { TerrainId } from "@/data/terrains";
import seedsJson from "@/data/prepared/seeds.json";

export type LanduseKind = "res" | "ind" | "com" | "green" | "prob" | "cons";
export type ProblemType = "인구" | "환경" | "교통" | "자원 부족" | "주택" | "지역 격차·갈등" | "재해";

export type SeedRange = { kind: LanduseKind; from: [number, number]; to: [number, number] };
export type SeedProblem = { x: number; y: number; type: ProblemType; evidence: string };
export type SeedRequest = {
  residentId: string;
  facilityId: FacilityId;
  relation: "within" | "beyond";
  distance: number;
  reason: string;
};

// 시연 기술 장면 4(주민 말 점검)에 쓰는 인터뷰 기록. 답 글은 residents.json의 고정 답과 같다.
// requests는 이 답에서 받은 부탁의 순서(0부터). verdict가 없으면 학생이 직접 고른다.
export type SeedInterview = {
  residentId: string;
  question: string;
  answer: string;
  requests: number[];
  verdict?: { kind: "correct" | "wrong" | "unsure"; basis: string };
};

export type Seed = {
  problems: SeedProblem[];
  problemList: string;
  landuse: SeedRange[];
  landuseReason: string;
  requests: SeedRequest[];
  interview: SeedInterview[];
  facilities: { type: FacilityId; cells: [number, number][] }[];
};

type JsonSeed = (typeof seedsJson.seeds)["gimpo"];
type JsonInterview = Omit<SeedInterview, "residentId" | "verdict"> & { resident: string; verdict?: { kind: string; basis: string } };

const LANDUSE_BY_NAME: Record<string, LanduseKind> = { 보전: "cons", 주거: "res", 산업: "ind", 문제: "prob", 상업: "com", 녹지: "green" };
const RELATION_BY_NAME = { in: "within", out: "beyond" } as const;

// seeds.json의 주민 A, B, C(평창은 D까지)는 같은 지형의 주민 id(data/residents.ts)를 순서대로 가리킨다.
const RESIDENT_IDS: Record<TerrainId, string[]> = {
  gimpo: ["park-sunja", "lee-junho", "choi-daeun"],
  pyeongchang: ["choi-youngsu", "han-jiwoo", "jung-mina", "yoon-bora"],
  sinan: ["kang-malsun", "oh-sejin", "moon-hyerin"],
  gangneung: ["yoon-taesik", "seo-yuna", "lim-dohyun"],
};

function toSeed(terrainId: TerrainId, json: JsonSeed): Seed {
  const idOf = (key: string) => RESIDENT_IDS[terrainId]["ABCD".indexOf(key)];
  return {
    problems: json.problems.map((p) => ({ x: p.x, y: p.y, type: p.type as ProblemType, evidence: p.evidence })),
    problemList: json.problemList.map((t, i) => `${i + 1}. ${t}`).join(" "),
    landuse: json.landuse.map((l) => ({
      kind: LANDUSE_BY_NAME[l.type],
      from: l.from as [number, number],
      to: l.to as [number, number],
    })),
    landuseReason: json.landuseReason,
    requests: json.requests.map((r) => ({
      residentId: idOf(r.resident),
      facilityId: r.facility as FacilityId,
      relation: RELATION_BY_NAME[r.relation as "in" | "out"],
      distance: r.cells,
      reason: r.reason,
    })),
    interview: ((json as { interview?: JsonInterview[] }).interview ?? []).map(({ resident, verdict, ...rest }) => ({
      ...rest,
      residentId: idOf(resident),
      ...(verdict ? { verdict: verdict as SeedInterview["verdict"] } : {}),
    })),
    facilities: json.facilities.map((f) => ({ type: f.facility as FacilityId, cells: f.cells as [number, number][] })),
  };
}

export const SEEDS: Record<TerrainId, Seed> = {
  gimpo: toSeed("gimpo", seedsJson.seeds.gimpo),
  pyeongchang: toSeed("pyeongchang", seedsJson.seeds.pyeongchang as JsonSeed),
  sinan: toSeed("sinan", seedsJson.seeds.sinan as JsonSeed),
  gangneung: toSeed("gangneung", seedsJson.seeds.gangneung as JsonSeed),
};
