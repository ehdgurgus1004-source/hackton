import { LANDUSE_KINDS, LANDUSE_ORDER } from "@/lib/map";
import { SurveyReadOnly, type CentralProblemValue } from "@/components/stage1/SurveyOverview";
import type { TerrainId } from "@/data/terrains";
import type { SurveyMark } from "@/lib/survey";
import { hasEvaluationText, normalizeEvaluation } from "@/lib/evaluation";
import type { VerdictSummary, RequestRow } from "@/lib/portfolio";
import { decisionRows, facilityCounts } from "@/lib/portfolio";
import { RECORDER_NAME, type Problem, type RecorderStep, type RecorderTurn } from "@/lib/social";
import type { Landuse, PlacedFacility } from "@/lib/rules";
import type { TerrainEditRow } from "@/lib/terrainEdit";
import type { Decision } from "@/lib/store";

// 포트폴리오와 /examples가 함께 쓰는 글 부분. 흑백 인쇄에서도 읽히게 색보다 글과 기호로 보인다.

export function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="pf-block flex flex-col gap-1">
      <h4 className="text-sm font-bold">{title}</h4>
      {children}
    </section>
  );
}

export function Empty({ children = "기록이 없어요." }: { children?: string }) {
  return <p className="text-sm text-neutral-600">{children}</p>;
}

export function SurveySection({
  terrainId,
  marks,
  centralProblem,
}: {
  terrainId: TerrainId;
  marks: SurveyMark[] | undefined;
  centralProblem: CentralProblemValue | null | undefined;
}) {
  // 주민 조사를 하지 않은 모둠은 이 칸이 없다.
  if ((!marks || marks.length === 0) && !centralProblem) return null;
  return (
    <Block title="주민 조사 종합 지도와 중심 문제">
      <SurveyReadOnly terrainId={terrainId} marks={marks ?? []} centralProblem={centralProblem} />
    </Block>
  );
}

export function ProblemsSection({ problems, problemList }: { problems: Problem[] | undefined; problemList: string | undefined }) {
  return (
    <>
      <Block title="문제 목록">
        {problemList?.trim() ? <p className="text-sm">{problemList}</p> : <Empty />}
      </Block>
      <Block title="문제와 근거">
        {problems && problems.length > 0 ? (
          <ol className="flex flex-col gap-0.5 text-sm">
            {problems.map((p, i) => (
              <li key={p.id}>
                <strong>
                  {i + 1}. {p.type}
                </strong>{" "}
                ({p.x}, {p.y}) · {p.evidence}
              </li>
            ))}
          </ol>
        ) : (
          <Empty />
        )}
      </Block>
    </>
  );
}

export function LanduseSection({ landuse, reason }: { landuse: Landuse | undefined; reason: string | undefined }) {
  const counts = LANDUSE_ORDER.map((k) => ({
    kind: k,
    n: Object.values(landuse ?? {}).filter((v) => v === k).length,
  })).filter((c) => c.n > 0);
  return (
    <Block title="토지이용">
      {counts.length > 0 ? (
        <p className="text-sm">
          {counts.map((c) => `${LANDUSE_KINDS[c.kind].mark} ${LANDUSE_KINDS[c.kind].name} ${c.n}칸`).join(" · ")}
        </p>
      ) : (
        <Empty />
      )}
      {reason?.trim() && <p className="text-sm">이유: {reason}</p>}
    </Block>
  );
}

const RECORDER_STEPS: { step: RecorderStep; label: string }[] = [
  { step: "evidence", label: "문제 근거" },
  { step: "map", label: "지도" },
];

export function RecorderSection({
  recorder,
  only,
}: {
  recorder: Partial<Record<RecorderStep, RecorderTurn>> | undefined;
  only?: RecorderStep;
}) {
  const turns = RECORDER_STEPS.filter((s) => recorder?.[s.step] && (!only || s.step === only));
  return (
    <Block title={`${RECORDER_NAME}의 질문과 모둠의 답`}>
      {turns.length === 0 ? (
        <Empty />
      ) : (
        <ul className="flex flex-col gap-1.5 text-sm">
          {turns.map(({ step, label }) => (
            <li key={step}>
              <p>
                <strong>[{label}]</strong> {recorder?.[step]?.question}
              </p>
              <p className="pl-3">답: {recorder?.[step]?.answer || "(쓰지 않았어요)"}</p>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

export function RequestsSection({ rows, withEvidence }: { rows: RequestRow[]; withEvidence?: boolean }) {
  const marks = { met: "●", pending: "○", broken: "▲" } as const;
  return (
    <Block title="부탁 수첩">
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <ol className="flex flex-col gap-1 text-sm">
          {rows.map((r) => (
            <li key={r.id}>
              <span aria-hidden>{marks[r.status]} </span>
              <strong>{r.who}</strong>: {r.text} <span className="text-neutral-600">({r.statusLabel})</span>
              <br />
              <span className="text-neutral-700">{r.reason}</span>
              {withEvidence && r.evidence && (
                <>
                  <br />
                  <span>근거: {r.evidence}</span>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </Block>
  );
}

export function VerdictSection({ summary }: { summary: VerdictSummary }) {
  const { counts, items } = summary;
  return (
    <Block title="주민 말 점검">
      <p className="text-sm">
        맞음 {counts.correct}개 · 틀림 {counts.wrong}개 · 확인 필요 {counts.unsure}개
      </p>
      {items.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-sm">
          {items.map((v, i) => (
            <li key={i}>
              <strong>[{v.label}]</strong> {v.who}의 말 · 근거: {v.basis || "(쓰지 않았어요)"}
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

export function FacilitiesSection({ facilities }: { facilities: PlacedFacility[] }) {
  const counts = facilityCounts(facilities);
  return (
    <Block title="놓은 시설">
      {counts.length === 0 ? (
        <Empty />
      ) : (
        <p className="text-sm">{counts.map((c) => `${c.emoji} ${c.name} ${c.count}`).join(" · ")}</p>
      )}
    </Block>
  );
}

export function TerrainEditsSection({ rows }: { rows: TerrainEditRow[] }) {
  if (rows.length === 0) return null;
  return (
    <Block title={`바꾼 땅 ${rows.length}칸`}>
      <ul className="flex flex-col gap-0.5 text-sm">
        {rows.map((t) => (
          <li key={`${t.x},${t.y}`}>
            ({t.x}, {t.y}) 원래 {t.fromName} · 이유: {t.reason || "(쓰지 않았어요)"}
          </li>
        ))}
      </ul>
    </Block>
  );
}

export function EvaluationSection({ evaluation }: { evaluation: unknown }) {
  const e = normalizeEvaluation(evaluation);
  const rows: [string, string][] = [
    ["사용자 요구", e.needs],
    ["환경과 조건", e.conditions],
    ["지속가능성", e.sustainability],
  ];
  return (
    <Block title="세 기준 평가와 개선">
      {!hasEvaluationText(evaluation) ? (
        <Empty />
      ) : (
        <ul className="flex flex-col gap-0.5 text-sm">
          {rows.map(([name, text]) => (
            <li key={name}>
              <strong>{name}</strong>: {text.trim() || "(쓰지 않았어요)"}
            </li>
          ))}
          <li>
            <strong>개선한 것</strong>: {e.improvement.trim() || "(쓰지 않았어요)"}
          </li>
        </ul>
      )}
    </Block>
  );
}

export function ConstraintsSection({ lines }: { lines: string[] }) {
  return (
    <Block title="땅의 조건 확인">
      {lines.length === 0 ? (
        <p className="text-sm">땅의 조건에 걸린 시설이 없어요.</p>
      ) : (
        <ul className="flex flex-col gap-0.5 text-sm">
          {lines.map((l, i) => (
            <li key={i}>▲ {l}</li>
          ))}
        </ul>
      )}
    </Block>
  );
}

export function DecisionsSection({ decisions }: { decisions: Decision[] | undefined }) {
  const rows = decisionRows(decisions);
  return (
    <Block title="고치기·두기 기록">
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <ol className="flex flex-col gap-0.5 text-sm">
          {rows.map((d, i) => (
            <li key={i}>
              <strong>{d.action}</strong> · {d.facility} {d.where} — {d.reason}
            </li>
          ))}
        </ol>
      )}
    </Block>
  );
}
