// npm run seed: 예시 자료(DESIGN.md 11장)를 DB에 심는다. .env.local의 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY를 읽는다.
// 몇 번을 돌려도 같은 결과다. 시연 모둠(2모둠)은 처음 만들 때만 빈 땅으로 두고 다시 돌려도 건드리지 않는다.
import { db, isDbConfigured } from "@/lib/db";
import { seedExamples } from "@/lib/seedDb";

if (!isDbConfigured()) {
  console.error("SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY가 필요해요. .env.local을 확인해 주세요.");
  process.exit(1);
}

try {
  const result = await seedExamples(db());
  console.log(`예시 자료를 심었어요. 학급 코드 ${result.code}, 모둠 ${result.groups.map((g) => `${g.number}(${g.terrainId})`).join(" ")}`);
} catch (error) {
  console.error("예시 자료를 심지 못했어요:", error instanceof Error ? error.message : error);
  process.exit(1);
}
