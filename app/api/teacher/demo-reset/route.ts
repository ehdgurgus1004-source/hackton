// GET /api/teacher/demo-reset: 시연 모둠이 있는지 읽는다.
// POST /api/teacher/demo-reset { level }: 시연 모둠(2모둠, gimpo)을 빈 땅 / 사회 끝 / 가정 끝 / 기술 끝으로 되돌린다.
import { db, isDbConfigured } from "@/lib/db";
import { EXAMPLE_CLASS_CODE, findDemoGroup, resetDemoGroup } from "@/lib/seedDb";
import { isDemoLevel } from "@/lib/seedState";
import { jsonError, requireTeacher } from "@/lib/serverAuth";

export async function GET() {
  const denied = await requireTeacher();
  if (denied) return denied;
  if (!isDbConfigured()) return jsonError(503, "서버 설정이 아직 끝나지 않았어요.");
  try {
    const group = await findDemoGroup(db());
    return Response.json({ seeded: Boolean(group), code: EXAMPLE_CLASS_CODE, openStage: group?.open_stage ?? 0 });
  } catch (error) {
    console.error("[demo-reset] read failed", error);
    return jsonError(500, "시연 모둠을 읽지 못했어요.");
  }
}

export async function POST(request: Request) {
  const denied = await requireTeacher();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "요청을 읽지 못했어요.");
  }
  if (!isDemoLevel(body.level)) return jsonError(400, "되돌릴 상태를 골라 주세요.");
  if (!isDbConfigured()) return jsonError(503, "서버 설정이 아직 끝나지 않았어요.");

  try {
    const done = await resetDemoGroup(db(), body.level);
    if (!done) return jsonError(404, "예시 자료를 먼저 심어 주세요.");
    return Response.json({ ok: true, level: body.level });
  } catch (error) {
    console.error("[demo-reset] failed", error);
    return jsonError(500, "되돌리지 못했어요.");
  }
}
