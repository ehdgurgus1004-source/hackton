// 열린 단계에 따라 시설 배치를 받을지 정하는 순수 함수. /api/group/placements가 부른다.
import { HOME_STAGE_FACILITIES, type FacilityId } from "@/data/facilities";

export type PlacementOp = "add" | "move" | "remove";

// 3단계: 모두 받는다. 2단계: 더하기는 '가정 단계에서 놓는 시설'만, 옮기기·지우기는 모두. 그 밖에는 받지 않는다.
export function canWritePlacement(openStage: number, op: PlacementOp, facilityId?: string): boolean {
  if (openStage === 3) return true;
  if (openStage !== 2) return false;
  if (op !== "add") return true;
  return HOME_STAGE_FACILITIES.includes(facilityId as FacilityId);
}
