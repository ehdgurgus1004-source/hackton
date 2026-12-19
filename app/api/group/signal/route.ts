// GET /api/group/signal: 학생 화면이 자주 부르는 가벼운 신호. 열린 단계, 조사 자리, 시연 장면 번호만 돌려준다.
// 값이 바뀌었으면 화면이 /api/group을 바로 다시 읽는다. DB는 모둠 한 줄의 작은 열만 읽는다.
import { db } from "@/lib/db";
import { jsonError, readSession } from "@/lib/serverAuth";
import { surveyStepOf } from "@/lib/survey";

export async function GET() {
  const session = await readSession();
  if (!session || session.role !== "student") return jsonError(401, "다시 들어가 주세요.");
  try {
    const { data, error } = await db()
      .from("groups")
      .select("open_stage, survey_step, demo_scene:state->demoScene")
      .eq("id", session.groupId)
      .maybeSingle();
    if (error) return jsonError(500, "저장소를 읽지 못했어요.");
    if (!data) return jsonError(401, "다시 들어가 주세요.");
    const scene = (data as { demo_scene?: unknown }).demo_scene;
    return Response.json({
      openStage: data.open_stage,
      surveyStep: surveyStepOf(data),
      demoScene: typeof scene === "number" ? scene : null,
    });
  } catch {
    return jsonError(500, "저장소를 읽지 못했어요.");
  }
}
