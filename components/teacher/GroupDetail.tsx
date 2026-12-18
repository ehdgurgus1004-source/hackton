"use client";

// 교사 모둠 자세히 보기 (DESIGN.md 12장). 3초마다 다시 읽는다. 채점 기능은 없다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import FlatMap from "@/components/map/FlatMap";
import { cellWords } from "@/components/CommentBubbles";
import {
  Block,
  DecisionsSection,
  Empty,
  EvaluationSection,
  FacilitiesSection,
  LanduseSection,
  ProblemsSection,
  RecorderSection,
  RequestsSection,
  SurveySection,
  TerrainEditsSection,
  VerdictSection,
} from "@/components/portfolio/SceneSections";
import { overlapOf, type CentralProblemValue } from "@/components/stage1/SurveyOverview";
import type { SurveyMark } from "@/lib/survey";
import { getResidents } from "@/data/residents";
import type { Evaluation } from "@/lib/evaluation";
import { TERRAINS } from "@/data/terrains";
import { problemCells, requestRows, sceneTerrainEdits, VERDICT_LABEL, type PortfolioState, type VerdictSummary } from "@/lib/portfolio";
import { RECORDER_NAME, type Problem, type RecorderStep, type RecorderTurn } from "@/lib/social";
import type { Decision } from "@/lib/store";
import { MAX_COMMENT_LENGTH, type ConversationRow } from "@/lib/teacher";
import type { NotebookRequest, PlacedFacility } from "@/lib/rules";
import type { TeacherGroupView } from "@/lib/teacherServer";

type Detail = {
  isExample: boolean;
  group: TeacherGroupView;
  conversation: ConversationRow[];
  records: {
    problems: Problem[];
    problemList: string;
    landuseReason: string;
    requests: NotebookRequest[];
    decisions: Decision[];
    reflection: string;
    recorder: Partial<Record<RecorderStep, RecorderTurn>>;
    selfCheck: Record<string, string>;
    evaluation: Evaluation;
    verdicts: VerdictSummary;
  };
  snapshots: { stage: number; savedAt: string; state: PortfolioState | null }[];
  comments: { id: string; x: number | null; y: number | null; text: string; readAt: string | null; createdAt: string }[];
  achievements: { subject: string; text: string }[];
  // 주민 조사를 하지 않은 모둠은 점이 없고 centralProblem도 없다.
  survey?: { step: number; marks: SurveyMark[]; centralProblem: CentralProblemValue | null };
};

type Layer = "landuse" | "facilities" | "residents" | "problems" | "edits" | "comments" | "survey";

const LAYERS: { id: Layer; name: string }[] = [
  { id: "landuse", name: "토지이용" },
  { id: "facilities", name: "시설" },
  { id: "residents", name: "주민 집" },
  { id: "problems", name: "문제 표시" },
  { id: "survey", name: "조사 점" },
  { id: "edits", name: "바꾼 땅" },
  { id: "comments", name: "코멘트 칸" },
];

const POLL_MS = 3000;
const STAGE_NAME: Record<number, string> = { 1: "1 사회", 2: "2 가정", 3: "3 기술" };

function timeLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function person(row: ConversationRow): string {
  if (row.stage === 1) return RECORDER_NAME;
  return row.who.replace(/^모둠 → /, "").replace(/ \(.*\)$/, "");
}

export default function GroupDetail({ groupId }: { groupId: string }) {
  const router = useRouter();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [layers, setLayers] = useState<Set<Layer>>(new Set(["landuse", "facilities", "residents", "problems", "edits", "comments", "survey"]));
  const [cell, setCell] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [who, setWho] = useState("전체");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/teacher/group/${groupId}`, { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      if (res.status === 404) {
        setError("모둠을 찾지 못했어요.");
        return;
      }
      if (!res.ok) return;
      setError("");
      setData((await res.json()) as Detail);
    } catch {
      // 다음 폴링에서 다시 읽는다.
    }
  }, [groupId, router]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      if (!document.hidden) await load();
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load]);

  const people = useMemo(() => ["전체", ...new Set((data?.conversation ?? []).map(person))], [data?.conversation]);
  const rows = useMemo(() => (data?.conversation ?? []).filter((r) => who === "전체" || person(r) === who), [data?.conversation, who]);

  if (error) {
    return (
      <div className="p-8 text-center">
        <p role="alert" className="text-red-800">{error}</p>
        <Link href="/teacher" className="mt-3 inline-block underline">← 관찰판으로</Link>
      </div>
    );
  }
  if (!data) return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;

  const { group, records } = data;
  const terrain = TERRAINS[group.terrainId];
  const on = (l: Layer) => layers.has(l);
  const toggle = (l: Layer) =>
    setLayers((prev) => {
      const next = new Set(prev);
      if (!next.delete(l)) next.add(l);
      return next;
    });

  const commentCells = data.comments.filter((c) => c.x !== null && c.y !== null).map((c) => ({ x: c.x as number, y: c.y as number, label: "💬" }));
  const marks = [...(on("problems") ? problemCells(records.problems) : []), ...(on("comments") ? commentCells : [])];
  const surveyMarks = data.survey?.marks ?? [];
  const centralProblem = data.survey?.centralProblem ?? null;

  async function send() {
    if (sending || !text.trim()) return;
    setSending(true);
    setNotice("");
    try {
      const res = await fetch(`/api/teacher/group/${groupId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cell ? { text, x: cell.x, y: cell.y } : { text }),
      });
      if (res.ok) {
        setText("");
        setCell(null);
        await load();
      } else {
        setNotice(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "코멘트를 남기지 못했어요.");
      }
    } catch {
      setNotice("서버에 닿지 못했어요.");
    } finally {
      setSending(false);
    }
  }

  const rowsNow = requestRows(group.terrainId, records.requests, group.facilities, records.selfCheck);
  const residents = getResidents(group.terrainId);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-neutral-800 pb-2">
        <div>
          <Link href="/teacher" className="text-sm underline">← 관찰판으로</Link>
          <h1 className="text-2xl font-bold">
            {group.number}모둠 · {terrain.name}
          </h1>
          <Link href={`/teacher/group/${group.id}/portfolio`} className="mt-1 inline-block rounded-md border-2 border-neutral-900 px-3 py-1 text-sm font-bold hover:bg-neutral-100">
            포트폴리오 보기 (3D · 평면도 · AI에 쓴 글)
          </Link>
        </div>
        <p className="text-sm text-neutral-700">
          열린 단계: {STAGE_NAME[group.openStage] ?? "아직 안 열림"} · 마지막 활동 {timeLabel(group.lastActivity)}
          {data.isExample && " · 예시 학급"}
          {group.mirrored && " · 시연용 모습(1모둠을 따라 보여 줘요)"}
        </p>
      </header>

      {group.alerts.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-md border-2 border-red-700 bg-red-50 p-3 font-bold text-red-900">
          {group.alerts.map((a, i) => (
            <li key={i}>🔔 {a.text}</li>
          ))}
        </ul>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="flex flex-col gap-2" aria-label="큰 지도">
          <div className="flex flex-wrap gap-2" role="group" aria-label="지도 층">
            {LAYERS.map((l) => (
              <label key={l.id} className="flex items-center gap-1 rounded-md border-2 border-neutral-400 px-2 py-1 text-sm">
                <input type="checkbox" checked={on(l.id)} onChange={() => toggle(l.id)} />
                {l.name}
              </label>
            ))}
          </div>
          <FlatMap
            terrainId={group.terrainId}
            landuse={on("landuse") ? group.landuse : undefined}
            facilities={on("facilities") ? group.facilities : []}
            residents={on("residents") ? residents : []}
            problemCells={marks}
            surveyLayer={on("survey") && surveyMarks.length > 0 ? { dots: surveyMarks, overlap: overlapOf(surveyMarks), picked: centralProblem?.cells } : undefined}
            terrainEdits={on("edits") ? group.terrainEdits : undefined}
            selectedCell={cell}
            onCellClick={(x, y) => setCell((c) => (c && c.x === x && c.y === y ? null : { x, y }))}
          />
          <p className="text-sm text-neutral-700">지도의 칸을 누르면 그 칸에 코멘트를 쓸 수 있어요.</p>
        </section>

        <section className="flex flex-col gap-3" aria-label="코멘트">
          <h2 className="text-lg font-bold">선생님 코멘트</h2>
          <div className="flex flex-col gap-2 rounded-md border-2 border-neutral-800 p-3">
            <p className="text-sm font-bold">{cell ? `${cellWords(cell.x, cell.y)}에 쓰기` : "우리 모둠 전체에 쓰기"}</p>
            {cell && (
              <button type="button" onClick={() => setCell(null)} className="self-start text-sm underline">
                칸 고르기 풀기
              </button>
            )}
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_COMMENT_LENGTH}
              rows={3}
              aria-label="코멘트"
              className="rounded border-2 border-neutral-400 p-2"
              placeholder="학생에게 남길 말을 짧게 써 주세요."
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-neutral-600">
                {text.length}/{MAX_COMMENT_LENGTH}
              </span>
              <button
                type="button"
                onClick={send}
                disabled={sending || !text.trim()}
                className="rounded-md bg-neutral-900 px-4 py-1 font-bold text-white disabled:opacity-40"
              >
                남기기
              </button>
            </div>
            {notice && <p role="alert" className="text-sm text-red-800">{notice}</p>}
          </div>
          {data.comments.length === 0 ? (
            <Empty>남긴 코멘트가 없어요.</Empty>
          ) : (
            <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
              {[...data.comments].reverse().map((c) => (
                <li key={c.id} className="rounded-md border-2 border-neutral-300 p-2 text-sm">
                  <p className="font-bold">
                    {c.x !== null && c.y !== null ? cellWords(c.x, c.y) : "모둠 전체"}
                    <span className={`ml-2 font-normal ${c.readAt ? "text-green-800" : "text-amber-800"}`}>
                      {c.readAt ? `✔ 읽음 ${timeLabel(c.readAt)}` : "아직 안 읽음"}
                    </span>
                  </p>
                  <p>{c.text}</p>
                  <p className="text-xs text-neutral-600">{timeLabel(c.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="flex flex-col gap-2" aria-label="AI 대화">
        <h2 className="text-lg font-bold">AI와 나눈 대화</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="주민 고르기">
          {people.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={who === p}
              onClick={() => setWho(p)}
              className={`rounded-full border-2 px-3 py-0.5 text-sm ${who === p ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-400"}`}
            >
              {p}
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <Empty>아직 나눈 대화가 없어요.</Empty>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {rows.map((r, i) => (
              <li key={i} className={`rounded-md border-2 p-2 text-sm ${r.role === "student" ? "border-neutral-300 bg-neutral-50" : "border-sky-300 bg-sky-50"}`}>
                <p className="flex flex-wrap items-center gap-x-2 font-bold">
                  <span>{r.who}</span>
                  <span className="text-xs font-normal text-neutral-600">
                    {STAGE_NAME[r.stage]} · {timeLabel(r.at)}
                  </span>
                  {r.fallback && <span className="rounded bg-neutral-200 px-1 text-xs font-normal">고정 문장</span>}
                  {r.reported && <span className="rounded bg-red-100 px-1 text-xs font-normal text-red-900">🚩 이상하다고 신고함</span>}
                  {r.verdict && (
                    <span className="rounded bg-amber-100 px-1 text-xs font-normal">
                      판정: {VERDICT_LABEL[r.verdict.kind as keyof typeof VERDICT_LABEL] ?? r.verdict.kind}
                      {r.verdict.basis && ` · 근거: ${r.verdict.basis}`}
                    </span>
                  )}
                </p>
                <p className="whitespace-pre-wrap">{r.text}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="flex flex-col gap-3 border-2 border-neutral-800 p-4" aria-label="기록">
        <h2 className="text-lg font-bold">모둠 기록</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <SurveySection terrainId={group.terrainId} marks={surveyMarks} centralProblem={centralProblem} />
            <ProblemsSection problems={records.problems} problemList={records.problemList} />
            <LanduseSection landuse={group.landuse} reason={records.landuseReason} />
            <RecorderSection recorder={records.recorder} />
          </div>
          <div className="flex flex-col gap-3">
            <RequestsSection rows={rowsNow} withEvidence />
            <VerdictSection summary={records.verdicts} />
            <FacilitiesSection facilities={group.facilities} />
            <TerrainEditsSection rows={sceneTerrainEdits({ terrainEdits: group.terrainEdits })} />
            <DecisionsSection decisions={records.decisions} />
            <EvaluationSection evaluation={records.evaluation} />
            <Block title="큰 물음에 대한 생각">
              {records.reflection.trim() ? <p className="whitespace-pre-wrap text-sm">{records.reflection}</p> : <Empty>아직 쓰지 않았어요.</Empty>}
            </Block>
          </div>
        </div>

        <h3 className="font-bold">낸 장면</h3>
        {data.snapshots.length === 0 ? (
          <Empty>아직 낸 장면이 없어요.</Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {data.snapshots.map((s) => {
              const state = s.state ?? {};
              const facilities: PlacedFacility[] = state.facilities ?? [];
              return (
                <figure key={s.stage} className="flex flex-col gap-1">
                  <figcaption className="text-sm font-bold">
                    장면 {STAGE_NAME[s.stage] ?? s.stage} <span className="font-normal text-neutral-600">· {timeLabel(s.savedAt)}</span>
                  </figcaption>
                  <FlatMap
                    terrainId={group.terrainId}
                    landuse={state.landuse}
                    facilities={facilities}
                    terrainEdits={state.terrainEdits}
                    problemCells={problemCells(state.problems)}
                  />
                </figure>
              );
            })}
          </div>
        )}
      </section>

      <details className="rounded-md border-2 border-neutral-400 p-3">
        <summary className="cursor-pointer font-bold">성취수준 보기 (교과 성취수준 A~E 그대로)</summary>
        <div className="mt-2 flex flex-col gap-3">
          {data.achievements.map((a) => (
            <div key={a.subject}>
              <h3 className="font-bold">{a.subject}</h3>
              {a.text ? <pre className="whitespace-pre-wrap font-sans text-sm">{a.text}</pre> : <Empty>자료가 없어요.</Empty>}
            </div>
          ))}
          <p className="text-sm text-neutral-600">이 앱은 점수를 매기지 않아요. 기록을 보고 선생님이 직접 평가해 주세요.</p>
        </div>
      </details>
    </div>
  );
}
