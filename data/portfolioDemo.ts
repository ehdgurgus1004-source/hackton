// 포트폴리오 시연용 예시: 1모둠이 아직 쓰지 못한 '세 기준 평가'를 평창 예시 자료(data/prepared/seeds.json)의 사실로 채운다.
// 좌표와 숫자는 seeds.json의 집, 부탁, 시설과 맞춘다(lib/portfolioDemo.test.ts가 맞는지 확인한다).
import type { TerrainId } from "@/data/terrains";
import type { Evaluation } from "@/lib/evaluation";

export const DEMO_EVALUATION: Partial<Record<TerrainId, Evaluation>> = {
  pyeongchang: {
    needs: "주민 네 분의 부탁 6개가 모두 지켜졌다. 최영수 할아버지 집에서 보건소 2칸, 경로당 1칸이고, 한지우의 학교는 4칸 안, 윤보라 집에서 버스 정류장은 3칸이다.",
    conditions: "평지가 하천 옆뿐이라 다리 두 칸으로 두 동네를 이었다. 지형 규칙에 걸린 시설은 하나도 없다.",
    sustainability: "산과 숲이 있는 양쪽 가장자리를 보전으로 두고 땅을 깎지 않았다. 태양광 발전소를 1칸 놓았다.",
    improvement: "산사태와 폭설로 고립될까 걱정돼서 대피소를 주거 지역 가까이에 두고 다리로 이었다.",
  },
};
