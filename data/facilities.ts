// DESIGN.md 6장. sprite는 입체 보기에서 쓸 그림 파일 경로(팀이 짝짓는다). 없으면 emoji를 쓴다.

export type FacilityCategory =
  | "주거"
  | "교통"
  | "물·방재"
  | "공공·복지"
  | "환경·에너지"
  | "산업·상업";

export type FacilityId =
  | "house"
  | "apartment"
  | "public_housing"
  | "senior_housing"
  | "road"
  | "bus_stop"
  | "station"
  | "bridge"
  | "bike_path"
  | "walkway"
  | "levee"
  | "reservoir"
  | "water_plant"
  | "sewage"
  | "retention_pond"
  | "shelter"
  | "school"
  | "daycare"
  | "health_center"
  | "hospital"
  | "senior_center"
  | "library"
  | "community_center"
  | "park"
  | "playground"
  | "solar"
  | "wind"
  | "recycling"
  | "waste"
  | "eco_center"
  | "market"
  | "shop"
  | "factory"
  | "greenhouse"
  | "dock"
  | "lodging"
  | "shared_garden";

export type Facility = {
  id: FacilityId;
  name: string;
  category: FacilityCategory;
  emoji: string;
  sprite?: string;
  // sprite가 없을 때 깔 바닥 타일. 그 위에 emoji를 세워 그린다.
  base?: string;
};

const BASE_FLOOR = "/assets/iso-city/cityTiles_066.png";
const B = (id: string) => `/assets/iso-buildings/${id}.png`;

export const FACILITY_CATEGORIES: FacilityCategory[] = [
  "주거",
  "교통",
  "물·방재",
  "공공·복지",
  "환경·에너지",
  "산업·상업",
];

export const FACILITIES: Facility[] = [
  { id: "house", name: "단독주택", category: "주거", emoji: "🏠", sprite: B("house") },
  { id: "apartment", name: "아파트", category: "주거", emoji: "🏢", sprite: B("apartment") },
  { id: "public_housing", name: "공공임대주택", category: "주거", emoji: "🏘️", sprite: B("public_housing") },
  { id: "senior_housing", name: "어르신 공동주택", category: "주거", emoji: "🏡", sprite: B("senior_housing") },
  { id: "road", name: "도로", category: "교통", emoji: "🛣️", sprite: "/assets/iso-land/landscapeTiles_081.png" },
  { id: "bus_stop", name: "버스 정류장", category: "교통", emoji: "🚏", sprite: "/assets/iso-city/cityTiles_042.png" },
  { id: "station", name: "철도역", category: "교통", emoji: "🚉", sprite: B("station") },
  { id: "bridge", name: "다리", category: "교통", emoji: "🌉", sprite: "/assets/iso-land/landscapeTiles_046.png" },
  { id: "bike_path", name: "자전거 도로", category: "교통", emoji: "🚲", sprite: "/assets/iso-land/landscapeTiles_113.png" },
  { id: "walkway", name: "보행로", category: "교통", emoji: "🚶", sprite: BASE_FLOOR },
  { id: "levee", name: "제방", category: "물·방재", emoji: "🧱", sprite: "/assets/iso-city/cityTiles_007.png" },
  { id: "reservoir", name: "저수지", category: "물·방재", emoji: "💧", sprite: "/assets/iso-land/landscapeTiles_055.png" },
  { id: "water_plant", name: "정수장", category: "물·방재", emoji: "🚰", sprite: "/assets/iso-city/cityTiles_043.png" },
  { id: "sewage", name: "하수 처리장", category: "물·방재", emoji: "♻️", sprite: "/assets/iso-land/landscapeTiles_085.png" },
  { id: "retention_pond", name: "빗물 저류지", category: "물·방재", emoji: "🌧️", sprite: "/assets/iso-city/cityTiles_053.png" },
  { id: "shelter", name: "대피소", category: "물·방재", emoji: "⛑️", sprite: B("shelter") },
  { id: "school", name: "학교", category: "공공·복지", emoji: "🏫", sprite: B("school") },
  { id: "daycare", name: "어린이집", category: "공공·복지", emoji: "🧸", sprite: B("daycare") },
  { id: "health_center", name: "보건소", category: "공공·복지", emoji: "🏥", sprite: B("health_center") },
  { id: "hospital", name: "병원", category: "공공·복지", emoji: "🚑", sprite: B("hospital") },
  { id: "senior_center", name: "경로당", category: "공공·복지", emoji: "🍵", sprite: B("senior_center") },
  { id: "library", name: "도서관", category: "공공·복지", emoji: "📚", sprite: B("library") },
  { id: "community_center", name: "주민센터", category: "공공·복지", emoji: "🏛️", sprite: B("community_center") },
  { id: "park", name: "공원", category: "공공·복지", emoji: "🌳", sprite: "/assets/iso-city/cityTiles_067.png" },
  { id: "playground", name: "놀이터", category: "공공·복지", emoji: "🛝", base: "/assets/iso-city/cityTiles_069.png" },
  { id: "solar", name: "태양광 발전소", category: "환경·에너지", emoji: "☀️", base: BASE_FLOOR },
  { id: "wind", name: "풍력 발전기", category: "환경·에너지", emoji: "🌬️", base: "/assets/iso-land/landscapeTiles_067.png" },
  { id: "recycling", name: "재활용 센터", category: "환경·에너지", emoji: "🔄", sprite: B("recycling") },
  { id: "waste", name: "쓰레기 처리 시설", category: "환경·에너지", emoji: "🗑️", sprite: B("waste") },
  { id: "eco_center", name: "생태 탐방 센터", category: "환경·에너지", emoji: "🦀", sprite: B("eco_center") },
  { id: "market", name: "시장", category: "산업·상업", emoji: "🧺", sprite: B("market") },
  { id: "shop", name: "상가", category: "산업·상업", emoji: "🏪", sprite: B("shop") },
  { id: "factory", name: "공장", category: "산업·상업", emoji: "🏭", sprite: B("factory") },
  { id: "greenhouse", name: "스마트 온실", category: "산업·상업", emoji: "🌱", sprite: B("greenhouse") },
  { id: "dock", name: "선착장", category: "산업·상업", emoji: "⚓", base: "/assets/iso-city/cityTiles_127.png" },
  { id: "lodging", name: "숙박 시설", category: "산업·상업", emoji: "🏨", sprite: B("lodging") },
  // 2단계(가정)에서 더한 공유 공간. 3D 모양 값이 없어 기본 모양(1층 평지붕)으로 그린다.
  { id: "shared_garden", name: "공유 텃밭", category: "공공·복지", emoji: "🥕", base: BASE_FLOOR },
];

export const FACILITY_BY_ID: Record<FacilityId, Facility> = Object.fromEntries(
  FACILITIES.map((f) => [f.id, f]),
) as Record<FacilityId, Facility>;

// 묶음 이름(규칙에서 쓴다)
export const RESIDENTIAL: FacilityId[] = ["house", "apartment", "public_housing", "senior_housing"];
export const CARE: FacilityId[] = [...RESIDENTIAL, "school", "daycare", "health_center", "hospital"];
export const NUISANCE: FacilityId[] = ["factory", "waste"];
export const NATURE_FRIENDLY: FacilityId[] = ["park", "wind", "eco_center", "walkway", "shared_garden"];

// 2단계(가정)에서 놓을 수 있는 시설: 집과 함께 쓰는 공간(DESIGN.md 6장 '가정 단계에서 놓는 시설').
export const HOME_STAGE_FACILITIES: FacilityId[] = [
  "house",
  "apartment",
  "public_housing",
  "senior_housing",
  "senior_center",
  "community_center",
  "park",
  "playground",
  "shared_garden",
];
// 2단계 제출에 필요한 공유 공간(HOME_STAGE_FACILITIES 가운데 주거 시설이 아닌 것).
export const SHARED_SPACES: FacilityId[] = HOME_STAGE_FACILITIES.filter((id) => !RESIDENTIAL.includes(id));
