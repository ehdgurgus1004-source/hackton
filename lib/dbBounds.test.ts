import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_MAP_HEIGHT, MAX_MAP_WIDTH } from "@/lib/map";

// DB의 칸 범위가 지도보다 작으면 큰 지도(평창 32x24)에서 놓은 시설이 저장되지 않고 화면이 되돌아간다.
describe("DB 칸 범위", () => {
  for (const file of ["supabase/schema.sql", "docs/sql/survey.sql"]) {
    it(`${file}의 x, y 범위가 가장 큰 지도를 담는다`, () => {
      const sql = readFileSync(file, "utf8");
      const xs = [...sql.matchAll(/\bx int not null check \(x >= 0 and x < (\d+)\)/g)].map((m) => Number(m[1]));
      const ys = [...sql.matchAll(/\by int not null check \(y >= 0 and y < (\d+)\)/g)].map((m) => Number(m[1]));
      expect(xs.length).toBeGreaterThan(0);
      expect(ys.length).toBe(xs.length);
      for (const x of xs) expect(x).toBeGreaterThanOrEqual(MAX_MAP_WIDTH);
      for (const y of ys) expect(y).toBeGreaterThanOrEqual(MAX_MAP_HEIGHT);
    });
  }
});
