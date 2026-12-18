// DESIGN.md 11장 예시 자료. 좌표를 바꾸지 않는다.
// 장면 1(사회 끝) = 문제 + 토지이용, 장면 2(가정 끝) = + 부탁, 장면 3(기술 끝) = + 시설.
import type { FacilityId } from "@/data/facilities";
import type { TerrainId } from "@/data/terrains";

export type LanduseKind = "res" | "com" | "green" | "cons";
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

export type Seed = {
  problems: SeedProblem[];
  problemList: string;
  landuse: SeedRange[];
  landuseReason: string;
  requests: SeedRequest[];
  facilities: { type: FacilityId; cells: [number, number][] }[];
};

export const SEEDS: Record<TerrainId, Seed> = {
  gimpo: {
    problems: [
      { x: 12, y: 9, type: "교통", evidence: "큰 도시로 가는 철도가 너무 붐빈다. 카드: 도시철도 최고 혼잡도 183.7%" },
      { x: 3, y: 8, type: "교통", evidence: "옛 마을에서 정류장과 보건소가 멀다. 카드: 교통 용지가 동쪽에 몰려 있다" },
      { x: 9, y: 6, type: "재해", evidence: "하천 옆 낮은 땅이라 큰비에 잠길 수 있다. 카드: 내륙수 22.8㎢, 하천과 맞닿은 평지" },
    ],
    problemList: "1. 출퇴근 철도 혼잡 2. 옛 마을의 이동 불편 3. 하천 범람 위험",
    landuse: [
      { kind: "cons", from: [1, 2], to: [1, 11] },
      { kind: "res", from: [3, 3], to: [7, 9] },
      { kind: "com", from: [11, 7], to: [14, 10] },
      { kind: "green", from: [13, 4], to: [15, 6] },
    ],
    landuseReason:
      "갯벌은 보전한다. 하천 서쪽의 넓은 평지는 주거로, 큰 도시와 가까운 동쪽은 역을 중심으로 상업으로, 숲이 있는 언덕은 녹지로 둔다.",
    requests: [
      { residentId: "park-sunja", facilityId: "health_center", relation: "within", distance: 3, reason: "무릎이 아파 오래 걷지 못한다고 했다" },
      { residentId: "park-sunja", facilityId: "bus_stop", relation: "within", distance: 2, reason: "버스 계단과 걷는 거리가 힘들다고 했다" },
      { residentId: "lee-junho", facilityId: "station", relation: "within", distance: 3, reason: "출근길에 힘을 다 쓴다고 했다" },
      { residentId: "choi-daeun", facilityId: "school", relation: "within", distance: 3, reason: "아이가 혼자 걸어서 학교에 가길 바란다고 했다" },
      { residentId: "choi-daeun", facilityId: "factory", relation: "beyond", distance: 4, reason: "큰 차와 공장이 집에서 멀기를 바란다고 했다" },
    ],
    facilities: [
      {
        type: "road",
        cells: [
          [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7], [8, 7], [10, 7], [11, 7], [12, 7], [13, 7], [14, 7], [15, 7],
          [14, 8], [14, 9], [14, 10],
        ],
      },
      { type: "bridge", cells: [[9, 7]] },
      { type: "station", cells: [[13, 8]] },
      { type: "bus_stop", cells: [[4, 8], [6, 6]] },
      { type: "health_center", cells: [[5, 8]] },
      { type: "senior_center", cells: [[2, 8]] },
      { type: "market", cells: [[11, 8]] },
      { type: "school", cells: [[7, 5]] },
      { type: "park", cells: [[7, 4]] },
      { type: "playground", cells: [[5, 4]] },
      { type: "apartment", cells: [[12, 10], [13, 10]] },
      { type: "levee", cells: [[8, 6], [8, 8]] },
      { type: "retention_pond", cells: [[10, 9]] },
    ],
  },

  pyeongchang: {
    problems: [
      { x: 4, y: 6, type: "인구", evidence: "젊은 사람이 떠나고 노인이 많다. 카드: 인구 43,500명 → 39,963명, 읍 지역 65세 이상 35.5%" },
      { x: 10, y: 3, type: "교통", evidence: "학교와 병원이 멀고 버스가 드물다. 카드: 교통 용지 8.1㎢뿐" },
      { x: 7, y: 4, type: "재해", evidence: "골짜기 하천 옆이라 큰비와 폭설에 길이 끊길 수 있다. 카드: 산림 1157.3㎢, 평지는 하천 옆뿐" },
    ],
    problemList: "1. 인구 감소와 고령화 2. 학교·병원까지의 거리 3. 산사태와 폭설 고립",
    landuse: [
      { kind: "cons", from: [0, 0], to: [2, 11] },
      { kind: "cons", from: [13, 0], to: [15, 11] },
      { kind: "res", from: [3, 4], to: [5, 7] },
      { kind: "res", from: [8, 6], to: [10, 7] },
      { kind: "com", from: [8, 3], to: [11, 5] },
      { kind: "green", from: [11, 6], to: [12, 7] },
    ],
    landuseReason: "산은 보전한다. 평지가 좁으니 하천 양쪽에 주거를 나누고, 다리 건너 가운데를 상업으로 모은다.",
    requests: [
      { residentId: "choi-youngsu", facilityId: "health_center", relation: "within", distance: 3, reason: "밭일하다 다쳐도 읍내까지 가기 어렵다고 했다" },
      { residentId: "choi-youngsu", facilityId: "senior_center", relation: "within", distance: 2, reason: "겨울에 이웃 얼굴 볼 곳이 필요하다고 했다" },
      { residentId: "han-jiwoo", facilityId: "bus_stop", relation: "within", distance: 2, reason: "버스를 놓치면 한 시간을 기다린다고 했다" },
      { residentId: "han-jiwoo", facilityId: "school", relation: "within", distance: 4, reason: "통학에 하루 두 시간을 쓴다고 했다" },
      { residentId: "jung-mina", facilityId: "library", relation: "within", distance: 3, reason: "일하고 사람을 만날 곳이 없다고 했다" },
    ],
    facilities: [
      { type: "road", cells: [[3, 5], [4, 5], [5, 5], [8, 5], [9, 5], [10, 5], [11, 5], [12, 5], [9, 4]] },
      { type: "bridge", cells: [[6, 5], [7, 5]] },
      { type: "health_center", cells: [[4, 4]] },
      { type: "senior_center", cells: [[3, 6]] },
      { type: "bus_stop", cells: [[5, 6], [10, 4]] },
      { type: "school", cells: [[10, 6]] },
      { type: "library", cells: [[11, 6]] },
      { type: "public_housing", cells: [[8, 6], [9, 6]] },
      { type: "market", cells: [[8, 4]] },
      { type: "shelter", cells: [[5, 4]] },
      { type: "solar", cells: [[11, 4]] },
      { type: "senior_housing", cells: [[3, 4]] },
    ],
  },

  sinan: {
    problems: [
      { x: 9, y: 7, type: "환경", evidence: "바다에서 쓰레기가 밀려와 갯벌에 쌓인다. 카드: 해양 쓰레기 수거량 197,033t, 전국의 30.3%" },
      { x: 5, y: 9, type: "교통", evidence: "섬과 뭍을 오가기 어렵다. 카드: 섬이 떨어져 있고 교통 용지가 적다" },
      { x: 12, y: 6, type: "환경", evidence: "갯벌이 넓어 개발하면 잃는 것이 크다. 카드: 연안습지 23.5㎢" },
    ],
    problemList: "1. 해양 쓰레기 2. 섬 주민의 이동 3. 갯벌 보전과 개발의 충돌",
    landuse: [
      { kind: "cons", from: [8, 6], to: [15, 8] },
      { kind: "res", from: [2, 3], to: [5, 5] },
      { kind: "res", from: [8, 3], to: [11, 4] },
      { kind: "com", from: [7, 1], to: [9, 2] },
      { kind: "green", from: [8, 0], to: [9, 0] },
    ],
    landuseReason: "동쪽의 넓은 갯벌은 보전한다. 주거는 뭍의 평지 두 곳에 두고 갯벌 쪽으로 넓히지 않는다.",
    requests: [
      { residentId: "kang-malsun", facilityId: "health_center", relation: "within", distance: 3, reason: "허리가 아파도 참고 물때에 맞춰 나간다고 했다" },
      { residentId: "kang-malsun", facilityId: "factory", relation: "beyond", distance: 5, reason: "갯벌 물이 더러워지면 생계가 끊긴다고 했다" },
      { residentId: "oh-sejin", facilityId: "recycling", relation: "within", distance: 3, reason: "손님들이 남긴 쓰레기를 둘 곳이 없다고 했다" },
      { residentId: "moon-hyerin", facilityId: "dock", relation: "within", distance: 2, reason: "아이가 배를 타야 학교에 간다고 했다" },
      { residentId: "moon-hyerin", facilityId: "shelter", relation: "within", distance: 2, reason: "태풍이 오면 섬에서 나갈 수 없다고 했다" },
    ],
    facilities: [
      {
        type: "road",
        cells: [[2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 2], [12, 2], [13, 2]],
      },
      { type: "health_center", cells: [[4, 3]] },
      { type: "school", cells: [[9, 3]] },
      { type: "market", cells: [[8, 1]] },
      { type: "recycling", cells: [[12, 3]] },
      { type: "eco_center", cells: [[11, 5]] },
      { type: "dock", cells: [[4, 7], [5, 8]] },
      { type: "shelter", cells: [[6, 9]] },
      { type: "solar", cells: [[6, 10]] },
      { type: "house", cells: [[3, 4], [2, 4]] },
      { type: "senior_center", cells: [[5, 4]] },
      { type: "sewage", cells: [[13, 1]] },
      { type: "bus_stop", cells: [[4, 1], [10, 1]] },
    ],
  },

  gangneung: {
    problems: [
      { x: 9, y: 5, type: "자원 부족", evidence: "비가 적게 오면 쓸 물이 모자란다. 카드: 저수율 15.3%, 제한급수" },
      { x: 10, y: 2, type: "지역 격차·갈등", evidence: "여름에 관광객이 몰리면 주민이 쓸 물과 길이 모자란다. 카드: 상업 5.7㎢가 바닷가에 몰려 있다" },
      { x: 2, y: 5, type: "재해", evidence: "산이 가깝고 건조해 산불 위험이 있다. 카드: 산림 779.6㎢" },
    ],
    problemList: "1. 물 부족 2. 관광객과 주민의 물·교통 갈등 3. 산불",
    landuse: [
      { kind: "cons", from: [7, 3], to: [11, 7] },
      { kind: "cons", from: [12, 0], to: [12, 11] },
      { kind: "res", from: [3, 2], to: [5, 4] },
      { kind: "res", from: [3, 8], to: [5, 9] },
      { kind: "com", from: [8, 0], to: [11, 2] },
      { kind: "green", from: [2, 5], to: [3, 6] },
    ],
    landuseReason: "석호와 모래사장은 보전한다. 상업은 북쪽 바닷가에 모으고, 주거는 물을 대기 쉬운 서쪽 평지에 둔다.",
    requests: [
      { residentId: "yoon-taesik", facilityId: "reservoir", relation: "within", distance: 4, reason: "가뭄 때 논에 댈 물이 끊겼다고 했다" },
      { residentId: "yoon-taesik", facilityId: "retention_pond", relation: "within", distance: 2, reason: "비가 올 때 물을 모아 두면 좋겠다고 했다" },
      { residentId: "seo-yuna", facilityId: "bus_stop", relation: "within", distance: 2, reason: "손님들이 차 없이 올 수 있으면 좋겠다고 했다" },
      { residentId: "lim-dohyun", facilityId: "water_plant", relation: "within", distance: 2, reason: "제한급수 때 아이들을 씻기기 어려웠다고 했다" },
      { residentId: "lim-dohyun", facilityId: "school", relation: "within", distance: 3, reason: "아이가 걸어서 학교에 가길 바란다고 했다" },
    ],
    facilities: [
      {
        type: "road",
        cells: [
          [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1], [11, 1], [6, 2], [6, 3], [6, 4], [6, 6], [6, 7], [6, 8],
          [6, 9], [7, 8], [8, 8], [9, 8], [10, 8],
        ],
      },
      { type: "bridge", cells: [[6, 5]] },
      { type: "reservoir", cells: [[3, 5]] },
      { type: "water_plant", cells: [[4, 4]] },
      { type: "retention_pond", cells: [[5, 7]] },
      { type: "sewage", cells: [[11, 8]] },
      { type: "apartment", cells: [[4, 2], [4, 3]] },
      { type: "school", cells: [[7, 2]] },
      { type: "health_center", cells: [[8, 2]] },
      { type: "shop", cells: [[9, 0], [10, 0]] },
      { type: "lodging", cells: [[11, 0]] },
      { type: "park", cells: [[7, 7]] },
      { type: "house", cells: [[4, 9], [5, 9]] },
      { type: "bus_stop", cells: [[5, 8], [9, 2]] },
      { type: "shelter", cells: [[3, 8]] },
    ],
  },
};
