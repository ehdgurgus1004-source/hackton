// GET /api/portfolio: 내 모둠의 포트폴리오 자료(지금 state, 시설, 제출한 세 장면). 학생 쿠키로만 읽는다.
// 주민 인터뷰의 대화 원문은 보내지 않고, 판정(맞음·틀림·확인 필요)과 근거만 남긴다.
import { jsonError, requireStudent } from "@/lib/serverAuth";
import { readPortfolio } from "@/lib/portfolioServer";

export async function GET() {
  const ctx = await requireStudent();
  if (ctx instanceof Response) return ctx;
  const data = await readPortfolio(ctx.group, false);
  return data ? Response.json(data) : jsonError(500, "기록을 읽지 못했어요.");
}
