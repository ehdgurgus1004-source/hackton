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
  | "lodging";

export type Facility = {
  id: FacilityId;
  name: string;
  category: FacilityCategory;
  emoji: string;
  sprite?: string;
};

export const FACILITY_CATEGORIES: FacilityCategory[] = [
  "주거",
  "교통",
  "물·방재",
  "공공·복지",
  "환경·에너지",
  "산업·상업",
];

export const FACILITIES: Facility[] = [
  { id: "house", name: "단독주택", category: "주거", emoji: "🏠" },
  { id: "apartment", name: "아파트", category: "주거", emoji: "🏢" },
  { id: "public_housing", name: "공공임대주택", category: "주거", emoji: "🏘️" },
  { id: "senior_housing", name: "어르신 공동주택", category: "주거", emoji: "🏡" },
  { id: "road", name: "도로", category: "교통", emoji: "🛣️" },
  { id: "bus_stop", name: "버스 정류장", category: "교통", emoji: "🚏" },
  { id: "station", name: "철도역", category: "교통", emoji: "🚉" },
  { id: "bridge", name: "다리", category: "교통", emoji: "🌉" },
  { id: "bike_path", name: "자전거 도로", category: "교통", emoji: "🚲" },
  { id: "walkway", name: "보행로", category: "교통", emoji: "🚶" },
  { id: "levee", name: "제방", category: "물·방재", emoji: "🧱" },
  { id: "reservoir", name: "저수지", category: "물·방재", emoji: "💧" },
  { id: "water_plant", name: "정수장", category: "물·방재", emoji: "🚰" },
  { id: "sewage", name: "하수 처리장", category: "물·방재", emoji: "♻️" },
  { id: "retention_pond", name: "빗물 저류지", category: "물·방재", emoji: "🌧️" },
  { id: "shelter", name: "대피소", category: "물·방재", emoji: "⛑️" },
  { id: "school", name: "학교", category: "공공·복지", emoji: "🏫" },
  { id: "daycare", name: "어린이집", category: "공공·복지", emoji: "🧸" },
  { id: "health_center", name: "보건소", category: "공공·복지", emoji: "🏥" },
  { id: "hospital", name: "병원", category: "공공·복지", emoji: "🚑" },
  { id: "senior_center", name: "경로당", category: "공공·복지", emoji: "🍵" },
  { id: "library", name: "도서관", category: "공공·복지", emoji: "📚" },
  { id: "community_center", name: "주민센터", category: "공공·복지", emoji: "🏛️" },
  { id: "park", name: "공원", category: "공공·복지", emoji: "🌳" },
  { id: "playground", name: "놀이터", category: "공공·복지", emoji: "🛝" },
  { id: "solar", name: "태양광 발전소", category: "환경·에너지", emoji: "☀️" },
  { id: "wind", name: "풍력 발전기", category: "환경·에너지", emoji: "🌬️" },
  { id: "recycling", name: "재활용 센터", category: "환경·에너지", emoji: "🔄" },
  { id: "waste", name: "쓰레기 처리 시설", category: "환경·에너지", emoji: "🗑️" },
  { id: "eco_center", name: "생태 탐방 센터", category: "환경·에너지", emoji: "🦀" },
  { id: "market", name: "시장", category: "산업·상업", emoji: "🧺" },
  { id: "shop", name: "상가", category: "산업·상업", emoji: "🏪" },
  { id: "factory", name: "공장", category: "산업·상업", emoji: "🏭" },
  { id: "greenhouse", name: "스마트 온실", category: "산업·상업", emoji: "🌱" },
  { id: "dock", name: "선착장", category: "산업·상업", emoji: "⚓" },
  { id: "lodging", name: "숙박 시설", category: "산업·상업", emoji: "🏨" },
];

export const FACILITY_BY_ID: Record<FacilityId, Facility> = Object.fromEntries(
  FACILITIES.map((f) => [f.id, f]),
) as Record<FacilityId, Facility>;

// 묶음 이름(규칙에서 쓴다)
export const RESIDENTIAL: FacilityId[] = ["house", "apartment", "public_housing", "senior_housing"];
export const CARE: FacilityId[] = [...RESIDENTIAL, "school", "daycare", "health_center", "hospital"];
export const NUISANCE: FacilityId[] = ["factory", "waste"];
export const NATURE_FRIENDLY: FacilityId[] = ["park", "wind", "eco_center", "walkway"];
