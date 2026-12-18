// POST /api/teacher/classes: 학급 만들기. 학급 코드가 생기고 모둠 4개가 지형과 함께 만들어진다(DESIGN.md 12장).
import { randomInt } from "node:crypto";
import { DEFAULT_GROUP_TERRAIN } from "@/data/terrains";
import { db } from "@/lib/db";
import { jsonError, requireTeacher } from "@/lib/serverAuth";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const UNIQUE_VIOLATION = "23505";

function newCode(): string {
  return Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
}

export async function POST() {
  const denied = await requireTeacher();
  if (denied) return denied;

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    const { data: cls, error } = await db().from("classes").insert({ code }).select("id, code").single();
    if (error) {
      if (error.code === UNIQUE_VIOLATION) continue;
      return jsonError(500, "학급을 만들지 못했어요.");
    }
    const rows = [1, 2, 3, 4].map((number) => ({
      class_id: cls.id,
      number,
      terrain_id: DEFAULT_GROUP_TERRAIN[number],
    }));
    const { error: groupError } = await db().from("groups").insert(rows);
    if (groupError) {
      await db().from("classes").delete().eq("id", cls.id);
      return jsonError(500, "모둠을 만들지 못했어요.");
    }
    return Response.json({ id: cls.id, code: cls.code });
  }
  return jsonError(500, "학급 코드를 만들지 못했어요. 다시 눌러 주세요.");
}
