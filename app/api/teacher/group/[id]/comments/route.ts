// POST /api/teacher/group/[id]/comments: 교사 코멘트. 칸(x, y)에 또는 모둠 전체에(x, y 없음).
import { db } from "@/lib/db";
import type { TerrainId } from "@/data/terrains";
import { mapSize } from "@/lib/map";
import { jsonError, requireTeacher } from "@/lib/serverAuth";
import { MAX_COMMENT_LENGTH, parseComment } from "@/lib/teacher";
import { readTeacherGroup } from "@/lib/teacherServer";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireTeacher();
  if (denied) return denied;
  const { id } = await params;
  const found = await readTeacherGroup(id);
  if (found instanceof Response) return found;

  const comment = parseComment(await request.json().catch(() => null), mapSize(found.group.terrain_id as TerrainId));
  if (!comment) return jsonError(400, `코멘트를 1자 이상 ${MAX_COMMENT_LENGTH}자 안으로 써 주세요.`);
  const { error } = await db().from("comments").insert({ group_id: found.group.id, ...comment });
  if (error) return jsonError(500, "코멘트를 남기지 못했어요.");
  return Response.json({ ok: true });
}
