// DESIGN.md 10장과 11장. 주민은 모두 지어낸 인물이다.
// 지금은 이름, 소개, 집 칸만 넣는다. gimpo·pyeongchang 주민의 자세한 자료(하루, 불편, 말투 등)는 data/prepared/residents.json에 있다.
// pyeongchang(1모둠)은 주민 조사의 넷째 주민(윤보라)까지 4명이 집과 부탁을 갖는다. 다른 지형은 3명이다.
import type { TerrainId } from "@/data/terrains";

export type Resident = {
  id: string;
  terrainId: TerrainId;
  name: string;
  intro: string;
  home: { x: number; y: number };
};

export const RESIDENTS: Resident[] = [
  { id: "park-sunja", terrainId: "gimpo", name: "박순자", intro: "78세, 혼자 사는 고령 가구", home: { x: 3, y: 8 } },
  { id: "lee-junho", terrainId: "gimpo", name: "이준호", intro: "34세, 1인 가구, 출퇴근", home: { x: 12, y: 9 } },
  { id: "choi-daeun", terrainId: "gimpo", name: "최다은", intro: "41세, 어린 자녀 가정", home: { x: 6, y: 4 } },

  { id: "choi-youngsu", terrainId: "pyeongchang", name: "최영수", intro: "71세, 고랭지 배추 농사, 부부만 사는 고령 가구", home: { x: 4, y: 6 } },
  { id: "han-jiwoo", terrainId: "pyeongchang", name: "한지우", intro: "17세, 읍내 고등학교까지 버스로 통학", home: { x: 10, y: 3 } },
  { id: "jung-mina", terrainId: "pyeongchang", name: "정민아", intro: "36세, 도시에서 옮겨 온 부부, 재택근무", home: { x: 9, y: 7 } },
  { id: "yoon-bora", terrainId: "pyeongchang", name: "윤보라", intro: "47세, 읍내 큰길가에서 식당을 함", home: { x: 10, y: 7 } },

  { id: "kang-malsun", terrainId: "sinan", name: "강말순", intro: "66세, 갯벌에서 낙지를 잡고 김을 기름", home: { x: 4, y: 5 } },
  { id: "oh-sejin", terrainId: "sinan", name: "오세진", intro: "29세, 고향에 돌아와 민박을 엶, 1인 가구", home: { x: 10, y: 4 } },
  { id: "moon-hyerin", terrainId: "sinan", name: "문혜린", intro: "38세, 섬에 살며 초등학생 아이를 키움", home: { x: 5, y: 9 } },

  { id: "yoon-taesik", terrainId: "gangneung", name: "윤태식", intro: "63세, 감자와 벼농사", home: { x: 4, y: 8 } },
  { id: "seo-yuna", terrainId: "gangneung", name: "서유나", intro: "31세, 바닷가에서 카페를 함, 1인 가구", home: { x: 10, y: 2 } },
  { id: "lim-dohyun", terrainId: "gangneung", name: "임도현", intro: "42세, 아이 둘을 키우는 맞벌이 가정", home: { x: 5, y: 3 } },
];

export const RESIDENT_BY_ID: Record<string, Resident> = Object.fromEntries(RESIDENTS.map((r) => [r.id, r]));

export function getResidents(terrainId: TerrainId): Resident[] {
  return RESIDENTS.filter((r) => r.terrainId === terrainId);
}
