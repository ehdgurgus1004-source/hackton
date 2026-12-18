// GET /api/teacher/group/[id]: 교사가 모둠 하나를 자세히 본다(DESIGN.md 12장).
// 큰 지도 자료, AI 대화 전체, 기록, 세 장면, 코멘트. 채점은 하지 않는다.
import { db } from "@/lib/db";
import { jsonError, requireTeacher } from "@/lib/serverAuth";
import { readKnowledge } from "@/lib/knowledge";
import { verdictSummary } from "@/lib/portfolio";
import { normalizeEvaluation } from "@/lib/evaluation";
import { achievementSection, conversationRows, stateRequests } from "@/lib/teacher";
import { groupView, readMirror, readPlacements, readSurveyMarks, readTeacherGroup } from "@/lib/teacherServer";
import { surveyStepOf } from "@/lib/survey";
import type { TerrainId } from "@/data/terrains";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireTeacher();
  if (denied) return denied;
  const { id } = await params;
  const found = await readTeacherGroup(id);
  if (found instanceof Response) return found;
  const { group: realGroup, isExample } = found;
  const mirror = await readMirror(realGroup, isExample);
  const group = mirror ? { ...realGroup, ...mirror.row } : realGroup;

  const [realPlacements, snapshots, comments, realMarks] = await Promise.all([
    readPlacements([group.id]),
    db().from("snapshots").select("stage, state, created_at").eq("group_id", group.id).order("stage"),
    db().from("comments").select("id, x, y, text, read_at, created_at").eq("group_id", group.id).order("created_at"),
    readSurveyMarks([group.id]),
  ]);
  if (!realPlacements || !realMarks || snapshots.error || comments.error) return jsonError(500, "모둠 기록을 읽지 못했어요.");
  // 시연용 표시에서는 1모둠 땅의 조사 점을 다른 땅에 옮기지 않는다.
  const surveyMarks = mirror ? [] : realMarks;
  const placements = mirror
    ? mirror.placements.map((p) => ({ ...p, group_id: group.id, updated_at: group.updated_at }))
    : realPlacements;
  const snapshotRows = mirror
    ? mirror.snapshots.map((s) => ({ stage: s.stage, state: s.state, created_at: group.updated_at }))
    : (snapshots.data ?? []);

  const unread = (comments.data ?? []).filter((c) => !c.read_at).length;
  const state = group.state ?? {};
  return Response.json({
    isExample,
    group: groupView(group, placements, unread, surveyMarks, !!mirror),
    conversation: conversationRows(state),
    // 주민 조사를 하지 않은 모둠은 점이 없고 centralProblem도 없다.
    survey: { step: surveyStepOf(group), marks: surveyMarks, centralProblem: state.centralProblem ?? null },
    records: {
      problems: Array.isArray(state.problems) ? state.problems : [],
      problemList: typeof state.problemList === "string" ? state.problemList : "",
      landuseReason: typeof state.landuseReason === "string" ? state.landuseReason : "",
      requests: stateRequests(state, group.terrain_id as TerrainId),
      decisions: Array.isArray(state.decisions) ? state.decisions : [],
      reflection: typeof state.reflection === "string" ? state.reflection : "",
      recorder: state.recorder && typeof state.recorder === "object" ? state.recorder : {},
      selfCheck: state.selfCheck && typeof state.selfCheck === "object" ? state.selfCheck : {},
      evaluation: normalizeEvaluation(state.evaluation),
      verdicts: verdictSummary(Array.isArray(state.interview) ? state.interview : undefined),
    },
    snapshots: snapshotRows.map((s) => ({ stage: s.stage, savedAt: s.created_at, state: s.state })),
    achievements: [
      { subject: "사회", text: achievementSection(readKnowledge("curriculum-social.md")) },
      { subject: "가정", text: achievementSection(readKnowledge("curriculum-home.md")) },
      { subject: "기술", text: achievementSection(readKnowledge("curriculum-tech.md")) },
    ],
    comments: (comments.data ?? []).map((c) => ({ id: c.id, x: c.x, y: c.y, text: c.text, readAt: c.read_at, createdAt: c.created_at })),
  });
}
