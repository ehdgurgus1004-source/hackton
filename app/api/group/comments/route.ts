// POST /api/group/comments: 모둠이 교사 말풍선을 눌러 읽음으로 바꾼다. 자기 모둠 것만.
import { db } from "@/lib/db";
import { jsonError, requireStudent } from "@/lib/serverAuth";

export async function POST(request: Request) {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== "string" || body.id.length > 64) return jsonError(400, "요청을 읽지 못했어요.");
  const { error } = await db()
    .from("comments")
    .update({ read_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("group_id", ctx.group.id)
    .is("read_at", null);
  if (error) return jsonError(500, "읽음으로 바꾸지 못했어요.");
  return Response.json({ ok: true });
}
