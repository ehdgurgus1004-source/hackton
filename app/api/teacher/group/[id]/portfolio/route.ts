// GET /api/teacher/group/[id]/portfolio: 교사가 모둠 포트폴리오(단계별 평면도, 3D용 자료, 학생이 AI에게 쓴 글)를 읽는다.
// 채점은 하지 않는다. 학생 이름은 없고 자리 번호만 있다.
import { jsonError, requireTeacher } from "@/lib/serverAuth";
import { readPortfolio } from "@/lib/portfolioServer";
import { readTeacherGroup } from "@/lib/teacherServer";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireTeacher();
  if (denied) return denied;
  const { id } = await params;
  const found = await readTeacherGroup(id);
  if (found instanceof Response) return found;
  const data = await readPortfolio(found.group, true);
  return data ? Response.json(data) : jsonError(500, "포트폴리오를 읽지 못했어요.");
}
