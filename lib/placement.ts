// 시설 놓기, 옮기기, 지우기의 공용 흐름. 평면도(끌어다 놓기)와 3D(칸 누르기)가 같은 함수를 쓴다.
// 규칙 검사는 lib/rules.ts의 canPlace가 하고, 여기서는 그 결과로 무엇을 할지만 정한다.
import type { FacilityId } from "@/data/facilities";
import { canPlace, type Cell, type PlacedFacility, type ResidentHome, type RuleInput } from "@/lib/rules";

export type PlaceContext = Pick<RuleInput, "grid" | "residents"> & { facilities: PlacedFacility[] };

export type PlacePlan =
  | { ok: true; changed: boolean; next: PlacedFacility[] }
  | { ok: false; message: string; cell: Cell };

export function newFacilityId(): string {
  return `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

// 놓거나(moving 없음) 옮긴 뒤의 시설 목록. 물 위, 주민 집, 이미 시설이 있는 칸이면 막는다(canPlace).
export function planPlace(ctx: PlaceContext, type: FacilityId, x: number, y: number, moving?: PlacedFacility): PlacePlan {
  const check = canPlace(ctx, type, x, y, moving?.id);
  if (!check.ok) return { ok: false, message: check.message, cell: { x, y } };
  if (moving) {
    if (moving.x === x && moving.y === y) return { ok: true, changed: false, next: ctx.facilities };
    return { ok: true, changed: true, next: ctx.facilities.map((f) => (f.id === moving.id ? { ...f, x, y } : f)) };
  }
  return { ok: true, changed: true, next: [...ctx.facilities, { id: newFacilityId(), type, x, y }] };
}

export function planRemove(facilities: PlacedFacility[], id: string): PlacedFacility[] {
  return facilities.filter((f) => f.id !== id);
}

// 끌거나 고른 시설을 이 칸에 놓을 수 있는지(초록/빨강 표시용).
export function previewPlace(ctx: PlaceContext, type: FacilityId, cell: Cell, movingId?: string): "ok" | "bad" {
  return canPlace(ctx, type, cell.x, cell.y, movingId).ok ? "ok" : "bad";
}

export type Selection = {
  type: FacilityId | null; // 시설 판에서 고른 종류
  facilityId: string | null; // 지도에서 고른 시설
};

export type TapAction =
  | { kind: "resident"; residentId: string }
  | { kind: "place"; type: FacilityId; x: number; y: number }
  | { kind: "move"; facility: PlacedFacility; x: number; y: number }
  | { kind: "selectFacility"; facilityId: string }
  | { kind: "clearFacility" }
  | { kind: "selectCell"; cell: Cell };

// 칸을 눌렀을 때 할 일. 주민 집 > 시설(고르기/풀기) > 빈 칸(놓기, 옮기기, 칸 고르기) 순서다.
export function decideTap(
  selection: Selection,
  facilities: PlacedFacility[],
  residents: ResidentHome[],
  cell: Cell,
): TapAction {
  const resident = residents.find((r) => r.home.x === cell.x && r.home.y === cell.y);
  if (resident) return { kind: "resident", residentId: resident.id };

  const here = facilities.find((f) => f.x === cell.x && f.y === cell.y);
  if (here) {
    return selection.facilityId === here.id ? { kind: "clearFacility" } : { kind: "selectFacility", facilityId: here.id };
  }

  if (selection.type) return { kind: "place", type: selection.type, x: cell.x, y: cell.y };
  const moving = selection.facilityId ? facilities.find((f) => f.id === selection.facilityId) : undefined;
  if (moving) return { kind: "move", facility: moving, x: cell.x, y: cell.y };
  return { kind: "selectCell", cell };
}

export type DragSource =
  | { from: "palette"; type: FacilityId; moved: boolean }
  | { from: "map"; facility: PlacedFacility; moved: boolean };

export type DropAction =
  | { kind: "togglePalette"; type: FacilityId }
  | { kind: "place"; type: FacilityId; x: number; y: number; moving?: PlacedFacility }
  | { kind: "remove"; facility: PlacedFacility }
  | { kind: "none" };

// 끌었다 놓았을 때 할 일. 끌지 않았으면 고르기, 칸 위에서 놓았으면 놓기/옮기기, 지도 밖이면 지우기.
export function decideDrop(drag: DragSource, cell: Cell | null): DropAction {
  if (!drag.moved) return drag.from === "palette" ? { kind: "togglePalette", type: drag.type } : { kind: "none" };
  if (cell) {
    return drag.from === "palette"
      ? { kind: "place", type: drag.type, x: cell.x, y: cell.y }
      : { kind: "place", type: drag.facility.type, x: cell.x, y: cell.y, moving: drag.facility };
  }
  return drag.from === "map" ? { kind: "remove", facility: drag.facility } : { kind: "none" };
}
