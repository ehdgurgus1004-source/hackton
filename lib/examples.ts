// 11장 예시 자료를 규칙 검사에 넣을 꼴로 바꾼다.
import { getResidents } from "@/data/residents";
import { SEEDS } from "@/data/seeds";
import type { TerrainId } from "@/data/terrains";
import { getTerrainGrid } from "@/lib/map";
import { expandLanduse, type Landuse, type NotebookRequest, type PlacedFacility, type RuleInput } from "@/lib/rules";

export function exampleLanduse(terrainId: TerrainId): Landuse {
  return expandLanduse(getTerrainGrid(terrainId), SEEDS[terrainId].landuse);
}

export function exampleRequests(terrainId: TerrainId): NotebookRequest[] {
  return SEEDS[terrainId].requests.map((r, i) => ({ id: `ex-${terrainId}-${i + 1}`, ...r }));
}

export function exampleFacilities(terrainId: TerrainId): PlacedFacility[] {
  return SEEDS[terrainId].facilities.flatMap(({ type, cells }) =>
    cells.map(([x, y]) => ({ id: `ex-${type}-${x}-${y}`, type, x, y })),
  );
}

export function exampleRuleInput(terrainId: TerrainId): RuleInput {
  return {
    grid: getTerrainGrid(terrainId),
    landuse: exampleLanduse(terrainId),
    facilities: exampleFacilities(terrainId),
    requests: exampleRequests(terrainId),
    residents: getResidents(terrainId),
  };
}
