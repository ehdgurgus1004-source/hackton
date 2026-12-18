// POST /api/teacher/group/[id]/recorder: 마을 기록원 되묻기(0-1 또는 0-2)를 한 번 더 열어 준다.
// 지난 질문과 답은 recorderHistory로 옮겨 기록에 남긴다.
import { db } from "@/lib/db";
import { jsonError, requireTeacher } from "@/lib/serverAuth";
import { reopenRecorder } from "@/lib/teacher";
import { readTeacherGroup } from "@/lib/teacherServer";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireTeacher();
  if (denied) return denied;
  const { id } = await params;
  const found = await readTeacherGroup(id);
  if (found instanceof Response) return found;

  const body = (await request.json().catch(() => null)) as { step?: unknown } | null;
  const step = body?.step;
  if (step !== "evidence" && step !== "map") return jsonError(400, "열 질문을 골라 주세요.");
  const patch = reopenRecorder(found.group.state ?? {}, step);
  if (!patch) return jsonError(409, "이 모둠은 아직 이 질문을 쓰지 않았어요.");
  const { error } = await db().rpc("merge_group_state", { p_group: found.group.id, p_patch: patch });
  if (error) return jsonError(500, "다시 열지 못했어요.");
  return Response.json({ ok: true });
}
