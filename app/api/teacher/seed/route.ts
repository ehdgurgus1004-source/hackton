// POST /api/teacher/seed: 예시 자료(11장)를 DB에 심는다. 몇 번을 눌러도 같은 결과다.
import { db, isDbConfigured } from "@/lib/db";
import { seedExamples } from "@/lib/seedDb";
import { jsonError, requireTeacher } from "@/lib/serverAuth";

export async function POST() {
  const denied = await requireTeacher();
  if (denied) return denied;
  if (!isDbConfigured()) return jsonError(503, "서버 설정이 아직 끝나지 않았어요.");
  try {
    const result = await seedExamples(db());
    return Response.json({ ok: true, code: result.code, groups: result.groups });
  } catch (error) {
    console.error("[seed] failed", error);
    return jsonError(500, "예시 자료를 심지 못했어요.");
  }
}
