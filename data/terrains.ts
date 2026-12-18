// DESIGN.md 5장의 지도와 10장의 지형 카드. 지도는 지형마다 크기가 다르다(평창만 32x24, 나머지 16x12).
// 평창의 왼쪽 위 16x12는 원래 지도와 같은 좌표이고, 오른쪽·아래로 평지와 하천을 늘렸다.
// 화면에는 실제 지명을 쓰지 않고 지형 이름과 '닮은 지역'만 보여 준다.

export type TerrainId = "gimpo" | "pyeongchang" | "sinan" | "gangneung";

export type CardRow = { label: string; value: string; source: string };

export type Terrain = {
  id: TerrainId;
  name: string;
  similarRegion: string;
  description: string;
  card: CardRow[];
  map: string[];
};

// 입체 보기용 칸 종류별 그림(docs/asset-map.md 지형 8종). 칸 색과 emoji는 lib/map.ts의 CELL_KINDS에 있다.
export const TERRAIN_KIND_SPRITES: Record<string, string> = {
  P: "/assets/iso-land/landscapeTiles_067.png",
  F: "/assets/iso-derived/forest.png",
  M: "/assets/iso-land/landscapeTiles_036.png",
  T: "/assets/iso-derived/mudflat.png",
  S: "/assets/iso-land/landscapeTiles_059.png",
  R: "/assets/iso-land/landscapeTiles_066.png",
  L: "/assets/iso-derived/lagoon.png",
  W: "/assets/iso-derived/sea.png",
};

export const TERRAINS: Record<TerrainId, Terrain> = {
  gimpo: {
    id: "gimpo",
    name: "하천 하류 평야",
    similarRegion: "경기 김포",
    description:
      "큰 강이 바다와 만나는 낮고 넓은 평야다. 북쪽에 큰 강, 서쪽에 바다와 갯벌이 있고, 작은 하천이 남쪽에서 북쪽으로 흘러 큰 강에 닿는다. 땅이 평평해 집과 논밭을 만들기 쉽지만, 큰비에 물이 넘칠 수 있다. 큰 도시와 가까워 그곳으로 일하러 다니는 사람이 많다.",
    card: [
      {
        label: "땅의 쓰임",
        value:
          "- 산과 숲: 54.9㎢\n- 논: 53.5㎢\n- 밭: 31.7㎢\n- 집이 있는 땅(주거): 12.2㎢\n- 공장이 있는 땅(공업): 18.8㎢\n- 가게·회사 땅(상업): 11.2㎢\n- 도로·철도 땅(교통): 13.7㎢\n- 갯벌: 1.5㎢\n- 강·호수: 22.8㎢",
        source: "환경부 중분류 토지피복지도 지역별 통계(2024년 기준), 공공데이터포털 15166514",
      },
      {
        label: "도시철도 최고 혼잡도",
        value: "2026년 4월 183.7%. 개통 초기에는 최대 290%. 170~190%는 '혼잡' 단계",
        source: "국토교통부 자료를 인용한 언론 보도(2026-05-04)",
      },
    ],
    map: [
      "RRRRRRRRRRRRRRRR",
      "RRRRRRRRRRRRRRRR",
      "WTPPPPPPPPRPPPPP",
      "WTPPPPPPPPRPPPPP",
      "WTPPPPPPPPRPPFFP",
      "WTPPPPPPPPRPPFMF",
      "WTPPPPPPPRRPPPFP",
      "WTPPPPPPPRPPPPPP",
      "WTPPPPPPPRPPPPPP",
      "WTTPPPPPPRPPPPPP",
      "WWTPPPPPPRPPPPPP",
      "WWTPPPPPPRPPPPPP",
    ],
  },
  pyeongchang: {
    id: "pyeongchang",
    name: "산지 골짜기",
    similarRegion: "강원 평창",
    description:
      "높은 산으로 둘러싸인 좁은 골짜기다. 가운데로 하천이 흐르고 평지는 하천 옆에만 있다. 겨울에 눈이 많이 오고, 큰비에 산사태가 날 수 있다. 젊은 사람이 줄고 있다.",
    card: [
      {
        label: "땅의 쓰임",
        value:
          "- 산과 숲: 1157.3㎢\n- 논: 5.6㎢\n- 밭: 137.8㎢\n- 집이 있는 땅(주거): 1.5㎢\n- 가게·회사 땅(상업): 2.4㎢\n- 도로·철도 땅(교통): 8.1㎢",
        source: "토지피복 통계 2024",
      },
      { label: "인구", value: "2015년 43,500명 → 2025년 6월 39,963명", source: "언론 보도" },
      { label: "읍 지역 65세 이상", value: "35.5%(2026년 11월)", source: "주민등록 기반" },
    ],
    map: [
      "MMMMMMFFRFFMMMMMMMMMFFFFRFFMMMMM",
      "MMMMFFPPRPFFMMMMMMFFPPPPRPPPFFMM",
      "MMMFFPPPRPPFFMMMMFPPPPPPRRPPPPFM",
      "MMFFPPPRRPPPFMMMFPPPPPPPPRPPPPPF",
      "MMFPPPPRPPPPFPPPPPPPPPPPRRPPPPPF",
      "MFFPPPRRPPPPPPPPPPPPPPPPRPPPPPPP",
      "MFPPPPRPPPPPFPPPPPPPPPPRRPPPPPPF",
      "MFFPPRRPPPPFFMMMFPPPPPPRPPPPPPPF",
      "MMFPPRPPPPFFMMMMMFPPPPRRPPPPPPFF",
      "MMFFPRPPPFFMMMMMMMFPPRRPPPPPPFFM",
      "MMMFFRPPFFMMMMMMMMMFPRPPPPPPPFMM",
      "MMMMPRPPPMMMMMMMMMMFRRPPPPPPPPFM",
      "MMFPPRPPPPPPPPPPPPPPRPPPPPPPPFFM",
      "MFPPPRRPPPPPPPPPPPPRRPPPPPPPPPFM",
      "MFPPPPRRRPPPPPPPPPPRPPPPPPPPPPFM",
      "MFPPPPPPRRRRPPPPPPRRPPPPPPPPPPPF",
      "MFPPPPPPPPPRRRRPPPRPPPPPPPPPPPFF",
      "MFPPPPPPPPPPPPRRRRRPPPPPPPPPPPPF",
      "MMFPPPPPPPPPPPPPPRRPPPPPPPPPPPPF",
      "MMFPPPPPPPPPPPPPPRRPPPPPPPPPPPFF",
      "MMFFPPPPPPPPPPPPRRPPPPPPPPPPPFFM",
      "MMFFPPPPPPPPPPPRRPPPPPPPPPPPFFMM",
      "MMMFFPPPPPPPPPPRRRPPPPPPPPPFFFMM",
      "MMMMFFFPPPPPPPPPFRRRPPPPPPFFFMMM",
    ],
  },
  sinan: {
    id: "sinan",
    name: "서·남해안 갯벌",
    similarRegion: "전남 신안",
    description:
      "바다와 넓은 갯벌에 닿은 땅이고 작은 섬이 있다. 갯벌에서 낙지와 조개를 잡고 김을 기른다. 바다에서 쓰레기가 밀려온다. 섬과 뭍을 오가기 어렵다.",
    card: [
      {
        label: "땅의 쓰임",
        value: "- 산과 숲: 285.6㎢\n- 논: 103.0㎢\n- 밭: 122.8㎢\n- 집이 있는 땅(주거): 5.0㎢\n- 갯벌: 23.5㎢\n- 강·호수: 29.8㎢",
        source: "토지피복 통계 2024",
      },
      {
        label: "해양 쓰레기 수거량",
        value: "전남 2020~2024년 197,033t, 전국의 30.3%로 1위(도 단위 수치)",
        source: "해양수산부 자료를 인용한 언론 보도",
      },
    ],
    map: [
      "PPPPPPPPFFPPPPPP",
      "PPPPPPPPPFPPPPPP",
      "PPPPPPPPPPPPPPPP",
      "PPPPPPRPPPPPPPPP",
      "PPPPPPRPPPPPPPTT",
      "TPPPPPRPPPPPTTTT",
      "TTTPPPRPPTTTTTTT",
      "TTTTTTRTTTTTTTTW",
      "TTTTTTTTTTTTWWWW",
      "WTTTTPPTTTWWWWWW",
      "WWTTTPPTWWWWWWWW",
      "WWWWWWWWWWWWWWWW",
    ],
  },
  gangneung: {
    id: "gangneung",
    name: "동해안 석호",
    similarRegion: "강원 강릉",
    description:
      "서쪽은 산, 동쪽은 바다와 모래사장이고 그 사이에 석호(바닷가 호수)가 있다. 여름에 관광객이 많이 온다. 비가 적게 오면 쓸 물이 모자란다.",
    card: [
      {
        label: "땅의 쓰임",
        value:
          "- 산과 숲: 779.6㎢\n- 논: 30.1㎢\n- 밭: 78.0㎢\n- 집이 있는 땅(주거): 8.5㎢\n- 가게·회사 땅(상업): 5.7㎢\n- 도로·철도 땅(교통): 12.2㎢\n- 강·호수: 9.2㎢",
        source: "토지피복 통계 2024",
      },
      {
        label: "가뭄",
        value: "2025년 8월 30일 주 저수지 저수율 15.3%, 8월 20일 제한급수 시작, 8월 30일 재난사태 선포",
        source: "언론 보도",
      },
    ],
    map: [
      "MMMFFPPPPPPPSWWW",
      "MMFFPPPPPPPPSWWW",
      "MMFPPPPPPPPSSWWW",
      "MFFPPPPPLLLPSWWW",
      "MFPPPPPLLLLLSWWW",
      "MFPPPRRLLLLLSWWW",
      "MFFRRRPLLLLRSWWW",
      "MMFPPPPPLLLPSWWW",
      "MMFPPPPPPPPPSWWW",
      "MMFFPPPPPPPPSSWW",
      "MMMFFPPPPPPPPSWW",
      "MMMMFFPPPPPPPSWW",
    ],
  },
};

export const TERRAIN_IDS: TerrainId[] = ["gimpo", "pyeongchang", "sinan", "gangneung"];

// DESIGN.md 12장: 학급을 만들면 모둠 1~4에 이 순서로 지형이 붙는다.
export const DEFAULT_GROUP_TERRAIN: Record<number, TerrainId> = {
  1: "pyeongchang",
  2: "gimpo",
  3: "sinan",
  4: "gangneung",
};
