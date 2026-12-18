"use client";

// 주민 조사 종합 지도(DESIGN.md 14장 1-0, survey_step 5). 점과 겹친 칸을 사실대로 보여 줄 뿐, 어떤 문제를 고르라고 말하지 않는다.
import { useMemo, useState } from "react";
import FlatMap, { SURVEY_DOT_COLORS } from "@/components/map/FlatMap";
import styles from "@/components/stage1/survey.module.css";
import { getSurveyResidents } from "@/data/survey";
import type { ProblemType } from "@/data/seeds";
import type { TerrainId } from "@/data/terrains";
import { cellKey } from "@/lib/rules";
import { tallyMarks, type SurveyMark } from "@/lib/survey";

export type CentralProblemValue = { type: ProblemType; reason: string; cells: string[] };

export const PROBLEM_TYPE_LIST: ProblemType[] = ["인구", "환경", "교통", "자원 부족", "주택", "지역 격차·갈등", "재해"];

const REASON_MAX = 120;

export function overlapOf(marks: SurveyMark[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, t] of Object.entries(tallyMarks(marks))) out[key] = t.residentNos.length;
  return out;
}

export function SurveyLegend({ terrainId }: { terrainId: TerrainId }) {
  const residents = getSurveyResidents(terrainId);
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="주민 번호 보는 법">
      {residents.map((r) => (
        <li key={r.seat} className="flex items-center gap-1.5">
          <span className={styles.swatch} style={{ backgroundColor: SURVEY_DOT_COLORS[r.seat] }}>
            {r.seat}
          </span>
          {r.seat}번 {r.name}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="inline-block h-4 w-4 border-4 border-neutral-900" /> 굵은 테두리와 숫자: 겹친 주민 수
      </li>
    </ul>
  );
}

export function SurveyMarkList({ terrainId, marks, cell }: { terrainId: TerrainId; marks: SurveyMark[]; cell?: string | null }) {
  const residents = getSurveyResidents(terrainId);
  const shown = cell ? marks.filter((m) => cellKey(m.x, m.y) === cell) : marks;
  if (shown.length === 0) return <p className="text-sm text-neutral-600">{cell ? "이 칸에는 찍힌 점이 없어요." : "찍힌 점이 없어요."}</p>;
  return (
    <ul className="flex flex-col gap-0.5 text-sm">
      {[...shown]
        .sort((a, b) => a.residentNo - b.residentNo)
        .map((m) => (
          <li key={m.id}>
            <b>
              {m.residentNo}번 {residents.find((r) => r.seat === m.residentNo)?.name ?? ""}
            </b>{" "}
            ({m.x}, {m.y}) · {m.memo.trim() || "(메모 없음)"}
          </li>
        ))}
    </ul>
  );
}

// 교사 화면과 포트폴리오에서 쓰는 읽기 전용 종합 지도
export function SurveyReadOnly({
  terrainId,
  marks,
  centralProblem,
}: {
  terrainId: TerrainId;
  marks: SurveyMark[];
  centralProblem?: CentralProblemValue | null;
}) {
  const overlap = useMemo(() => overlapOf(marks), [marks]);
  return (
    <div className="flex flex-col gap-2">
      {centralProblem && (
        <p className="text-sm">
          <b>우리 모둠의 중심 문제: {centralProblem.type}</b> — {centralProblem.reason}
          {centralProblem.cells.length > 0 && <span className="text-neutral-600"> (칸 {centralProblem.cells.map((c) => `(${c})`).join(" ")})</span>}
        </p>
      )}
      <FlatMap terrainId={terrainId} surveyLayer={{ dots: marks, overlap, picked: centralProblem?.cells }} />
      <SurveyLegend terrainId={terrainId} />
      <SurveyMarkList terrainId={terrainId} marks={marks} />
    </div>
  );
}

type SaveResult = { ok: true } | { ok: false; error: string };

export default function SurveyOverview({
  terrainId,
  marks,
  centralProblem,
  onSave,
}: {
  terrainId: TerrainId;
  marks: SurveyMark[];
  centralProblem: CentralProblemValue | null;
  onSave: (value: CentralProblemValue) => Promise<SaveResult>;
}) {
  const overlap = useMemo(() => overlapOf(marks), [marks]);
  const [type, setType] = useState<ProblemType | "">(centralProblem?.type ?? "");
  const [cells, setCells] = useState<string[]>(centralProblem?.cells ?? []);
  const [reason, setReason] = useState(centralProblem?.reason ?? "");
  const [look, setLook] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  function clickCell(x: number, y: number) {
    const key = cellKey(x, y);
    setLook(key);
    setCells((c) => (c.includes(key) ? c.filter((k) => k !== key) : [...c, key]));
    setMessage("");
  }

  async function save() {
    if (!type || cells.length === 0 || !reason.trim()) {
      setMessage("문제 유형, 관련 칸 1개 이상, 이유 한 줄을 모두 적어 주세요.");
      return;
    }
    const r = await onSave({ type, cells, reason: reason.trim() });
    setMessage(r.ok ? "중심 문제를 저장했어요. 선생님이 다음으로 넘기면 구역 나누기를 해요." : r.error);
  }

  return (
    <div className="flex flex-col gap-4 pb-16">
      <div className="border-2 border-neutral-900 bg-white p-3">
        <h2 className="text-lg font-bold">종합 지도: 주민 4명이 찍은 점</h2>
        <p className="text-sm">점의 숫자는 주민 번호예요. 굵은 테두리의 숫자는 그 칸에 점을 찍은 주민의 수예요.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-2">
          <FlatMap terrainId={terrainId} surveyLayer={{ dots: marks, overlap, picked: cells }} selectedCell={look ? parseCell(look) : null} onCellClick={clickCell} />
          <SurveyLegend terrainId={terrainId} />
          <p className="text-sm text-neutral-600">칸을 누르면 그 칸의 점과 메모를 볼 수 있어요. 중심 문제와 관련 있는 칸은 노란 점선으로 표시돼요.</p>
        </div>

        <div className="flex flex-col gap-3">
          <section className="flex flex-col gap-2 border-2 border-neutral-900 bg-white p-3">
            <h3 className="font-bold">{look ? `칸 (${look})의 점` : "찍힌 점과 메모"}</h3>
            <SurveyMarkList terrainId={terrainId} marks={marks} cell={look} />
            {look && (
              <button type="button" onClick={() => setLook(null)} className="self-start text-sm underline">
                모든 점 보기
              </button>
            )}
          </section>

          <section className="flex flex-col gap-2 border-2 border-neutral-900 bg-white p-3">
            <h3 className="font-bold">우리 모둠의 중심 문제</h3>
            <p className="text-sm">모둠이 함께 이야기해서 정해요.</p>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-bold">문제 유형</span>
              <select value={type} onChange={(e) => setType(e.target.value as ProblemType | "")} className="border-2 border-neutral-500 p-2">
                <option value="">고르세요</option>
                {PROBLEM_TYPE_LIST.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <div className="text-sm">
              <span className="font-bold">관련 칸</span>: {cells.length === 0 ? "지도에서 칸을 눌러 골라요." : cells.map((c) => `(${c})`).join(" ")}
              {cells.length > 0 && (
                <button type="button" onClick={() => setCells([])} className="ml-2 underline">
                  모두 풀기
                </button>
              )}
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-bold">이유 한 줄</span>
              <input value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} className="border-2 border-neutral-500 p-2" />
            </label>
            <button type="button" onClick={() => void save()} className="border-2 border-neutral-900 bg-neutral-900 px-3 py-2 font-bold text-white">
              중심 문제 저장
            </button>
            {message && (
              <p role="status" className="text-sm font-bold">
                {message}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function parseCell(key: string): { x: number; y: number } {
  const [x, y] = key.split(",").map(Number);
  return { x, y };
}
