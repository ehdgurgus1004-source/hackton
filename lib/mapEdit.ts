// 3D 지도 편집에 쓰는 순수 함수: 칸 좌표 변환, 누르기/돌리기 구분, 카메라 제한, 문제 칸 모으기.
// 그리는 코드(components/map/Map3D.tsx)와 분리해 테스트한다. 칸 (0,0)은 북서쪽, y가 커지면 남쪽(+z).
import { MAP_HEIGHT, MAP_WIDTH } from "@/lib/map";
import { checkAll, type Cell, type ResidentHome, type RuleInput } from "@/lib/rules";

export function inMapCell(x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < MAP_WIDTH && y >= 0 && y < MAP_HEIGHT;
}

// 칸 (x, y)의 가운데 월드 좌표 [x, z]. 지도 전체가 원점을 가운데로 놓인다.
export function cellCenter(x: number, y: number): [number, number] {
  return [x - MAP_WIDTH / 2 + 0.5, y - MAP_HEIGHT / 2 + 0.5];
}

// 월드 좌표를 칸으로. 지도 밖이면 null.
export function worldToCell(wx: number, wz: number): Cell | null {
  const x = Math.floor(wx + MAP_WIDTH / 2);
  const y = Math.floor(wz + MAP_HEIGHT / 2);
  return inMapCell(x, y) ? { x, y } : null;
}

export type PointerSample = { x: number; y: number; t: number };

export const TAP_MAX_DISTANCE = 10; // 화면 픽셀. 이보다 많이 움직이면 돌리기로 본다.
export const TAP_MAX_MS = 600;

// 짧게 눌렀다 뗐으면 고르기(true), 조금이라도 많이 움직였거나 오래 눌렀으면 카메라 돌리기(false).
export function isTap(down: PointerSample, up: PointerSample): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) <= TAP_MAX_DISTANCE && up.t - down.t <= TAP_MAX_MS;
}

// 카메라 제한: 너무 눕지 않고(70도), 땅 밑으로 가지 않고, 지도 밖으로 멀리 밀려나지 않게.
export const MAX_POLAR_ANGLE = (70 * Math.PI) / 180;
export const MIN_CAMERA_Y = 0.8;
export const MIN_DISTANCE = 4;
export const MAX_DISTANCE = 40;

// 돌리는 중심(target)을 지도 안쪽으로 가둔다.
export function clampTarget(x: number, z: number): [number, number] {
  const hx = MAP_WIDTH / 2;
  const hz = MAP_HEIGHT / 2;
  return [Math.min(hx, Math.max(-hx, x)), Math.min(hz, Math.max(-hz, z))];
}

export function clampCameraY(y: number): number {
  return Math.max(MIN_CAMERA_Y, y);
}

// 규칙에 걸린 시설 칸과 요청이 깨진 주민 집 칸(중복 없이).
export function issueCells(input: RuleInput, residents: ResidentHome[]): Cell[] {
  const cells = new Map<string, Cell>();
  for (const issue of checkAll(input)) {
    const at =
      issue.kind === "rule" ? { x: issue.facility.x, y: issue.facility.y } : residents.find((r) => r.id === issue.residentId)?.home;
    if (at) cells.set(`${at.x},${at.y}`, { x: at.x, y: at.y });
  }
  return [...cells.values()];
}
