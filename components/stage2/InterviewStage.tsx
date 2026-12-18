"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import InterviewDialog from "@/components/stage2/InterviewDialog";
import ResidentPortrait from "@/components/ResidentPortrait";
import RequestModal from "@/components/stage2/RequestModal";
import { VERDICT_LABEL } from "@/components/stage2/ResidentAnswer";
import MapWorkspace from "@/components/map/MapWorkspace";
import {
  DragGhost,
  PlacementBar,
  usePlacement,
} from "@/components/map/usePlacement";
import FacilityPalette from "@/components/stage3/FacilityPalette";
import { STATUS_VIEW } from "@/components/stage3/NotebookPanel";
import {
  FACILITY_BY_ID,
  HOME_STAGE_FACILITIES,
  RESIDENTIAL,
  SHARED_SPACES,
} from "@/data/facilities";
import { getResidents, RESIDENT_BY_ID } from "@/data/residents";
import { addRequest, residentsWithoutRequest } from "@/lib/interview";
import { getMapResidents } from "@/lib/survey";
import { getTerrainGrid, LANDUSE_KINDS, LANDUSE_ORDER } from "@/lib/map";
import { requestStatus, type PlacedFacility } from "@/lib/rules";
import {
  readGroupState,
  saveSnapshot,
  subscribeGroupState,
  writeGroupState,
  type GroupState,
  type InterviewMessage,
  type StudentLogin,
  type Verdict,
} from "@/lib/store";

// 서버 컴포넌트가 넘겨주는, 학생 화면에 보여도 되는 주민 자료.
export type InterviewResidentView = {
  id: string;
  portrait: string | null;
  exampleQuestions: string[];
};

const getServerSnapshot = () => undefined;
const newId = (p: string) =>
  `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

type Props = {
  login: StudentLogin;
  interviewResidents: InterviewResidentView[];
};

// 14장 2단계(가정): 주민 인터뷰 → 판정 → 부탁으로 받기 → 수첩, 집과 공유 공간 놓기.
export default function InterviewStage({ login, interviewResidents }: Props) {
  const subscribe = useCallback((l: () => void) => subscribeGroupState(l), []);
  const getSnapshot = useCallback(() => readGroupState(login), [login]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const grid = useMemo(
    () => getTerrainGrid(login.terrainId),
    [login.terrainId],
  );
  const residents = useMemo(
    () => getResidents(login.terrainId),
    [login.terrainId],
  );
  const mapResidents = useMemo(() => getMapResidents(login.terrainId), [login.terrainId]);
  const interviewable = useMemo(
    () =>
      residents.filter((r) => interviewResidents.some((p) => p.id === r.id)),
    [residents, interviewResidents],
  );

  const [openId, setOpenId] = useState<string | null>(null);
  const [requestFrom, setRequestFrom] = useState<InterviewMessage | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  // 2단계는 시설만 바꾼다. 3단계와 달리 주민 질문(afterChange, hitCounts, pending)은 건드리지 않는다.
  const commitFacilities = useCallback(
    (cur: GroupState, next: PlacedFacility[]) =>
      writeGroupState(login, { ...cur, facilities: next }),
    [login],
  );
  const placement = usePlacement({
    grid,
    residents,
    state,
    commit: commitFacilities,
    onResident: handleResidentClick,
  });

  if (!state)
    return <p className="p-8 text-center text-neutral-600">불러오는 중…</p>;
  const s = state;

  const openResident = openId ? RESIDENT_BY_ID[openId] : undefined;
  const openProfile = interviewResidents.find((p) => p.id === openId);

  function handleResidentClick(id: string) {
    if (!interviewResidents.some((p) => p.id === id)) {
      setNotice("이 지형의 주민 인터뷰는 아직 준비 중이에요.");
      return;
    }
    setNotice(null);
    setOpenId(id);
  }

  function updateMessage(id: string, patch: Partial<InterviewMessage>) {
    writeGroupState(login, {
      ...s,
      interview: s.interview.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  }

  function handleAnswered(
    residentId: string,
    question: string,
    answer: string,
    fallback: boolean,
  ) {
    const now = new Date().toISOString();
    // 같은 순간에 다른 탭이 바꾼 값을 덮지 않도록 가장 새 상태를 읽어 붙인다.
    const latest = readGroupState(login);
    writeGroupState(login, {
      ...latest,
      interview: [
        ...latest.interview,
        {
          id: newId("q"),
          residentId,
          role: "student",
          text: question,
          fallback: false,
          createdAt: now,
        },
        {
          id: newId("a"),
          residentId,
          role: "resident",
          text: answer,
          fallback,
          createdAt: now,
        },
      ],
    });
  }

  function handleSubmit() {
    const missing = residentsWithoutRequest(
      s,
      interviewable.map((r) => r.id),
    );
    if (interviewable.length === 0) {
      setSubmitMessage("이 지형은 인터뷰가 아직 준비 중이에요.");
      return;
    }
    if (missing.length > 0) {
      const names = missing
        .map((id) => RESIDENT_BY_ID[id]?.name ?? id)
        .join(", ");
      setSubmitMessage(`아직 이야기를 듣지 못한 이웃이 있어요. (${names})`);
      return;
    }
    const hasHome = s.facilities.some((f) => RESIDENTIAL.includes(f.type));
    const hasShared = s.facilities.some((f) => SHARED_SPACES.includes(f.type));
    if (!hasHome || !hasShared) {
      setSubmitMessage("집과 함께 쓰는 공간을 지도에 놓아 보세요.");
      return;
    }
    const submitted = { ...s, interviewSubmittedAt: new Date().toISOString() };
    writeGroupState(login, submitted);
    saveSnapshot(login, 2, submitted);
    setSubmitMessage(
      "제출했어요. 선생님이 3단계를 열어 주시면 부탁을 지키며 도시를 지어 보세요.",
    );
  }

  const answers = s.interview.filter(
    (m) => m.role === "resident" && !m.reported,
  );
  const counts = (["correct", "wrong", "unsure"] as Verdict[]).map(
    (v) => [v, answers.filter((m) => m.verdict?.kind === v).length] as const,
  );
  const requests = s.exampleNotebook ? [] : s.requests;

  return (
    <div className="flex flex-col gap-4 pb-80">
      <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)_20rem]">
        <FacilityPalette
          selected={placement.selected}
          onPointerDown={placement.startPaletteDrag}
          only={HOME_STAGE_FACILITIES}
        />

        <div className="flex flex-col gap-2">
          <p className="text-sm text-neutral-700">
            지도에서 🧑 주민을 눌러 인터뷰하세요. 답이 맞는지는 모둠이 카드의
            자료와 견주어 판정해요. 부탁을 들었다면 시설 판에서 집과 함께 쓰는
            공간을 골라 지도에 놓아 보세요.
          </p>
          <MapWorkspace
            terrainId={login.terrainId}
            facilities={s.facilities}
            landuse={s.landuse}
            residents={mapResidents}
            highlight={placement.highlight}
            flash={placement.flash}
            selectedCell={placement.selectedCell}
            selectedFacilityId={placement.selectedFacility?.id ?? null}
            draggingId={placement.draggingId}
            hint3D="칸을 짧게 누르면 골라져요. 끌면 돌아가고, 두 손가락으로 크게·작게 봐요."
            onCell3DTap={placement.handleCellTap}
            onCell3DHover={placement.handleHover}
            onFlatCellClick={(x, y) => placement.handleCellTap({ x, y })}
            onResidentClick={handleResidentClick}
            onFacilityPointerDown={placement.startMapDrag}
          />
          <PlacementBar p={placement} />
          <p
            role="status"
            aria-live="polite"
            className="min-h-6 text-center font-bold text-red-700"
          >
            {placement.notice ?? notice ?? ""}
          </p>
          <ul
            className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
            aria-label="토지이용 보는 법"
          >
            {LANDUSE_ORDER.map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-4 w-4 border border-neutral-800"
                  style={{ backgroundColor: LANDUSE_KINDS[k].color }}
                />
                {LANDUSE_KINDS[k].name}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-4">
          <section
            aria-labelledby="interview-residents"
            className="flex flex-col gap-2 border-2 border-neutral-800 p-3"
          >
            <h2 id="interview-residents" className="font-bold">
              이웃 인터뷰
            </h2>
            {interviewable.length === 0 ? (
              <p className="text-sm text-neutral-600">
                이 지형의 주민 인터뷰는 아직 준비 중이에요.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {interviewable.map((r) => {
                  const got = requests.some((q) => q.residentId === r.id);
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => handleResidentClick(r.id)}
                        className="flex w-full items-center gap-2 border border-neutral-400 px-2 py-1.5 text-left hover:border-neutral-900"
                      >
                        <ResidentPortrait
                          residentId={r.id}
                          portrait={interviewResidents.find((p) => p.id === r.id)?.portrait ?? undefined}
                          name={r.name}
                          className="h-10 w-10 shrink-0 border border-neutral-900 text-xs"
                        />
                        <span className="flex-1">
                          <strong>{r.name}</strong>
                          <span className="block text-xs text-neutral-600">
                            {r.intro}
                          </span>
                        </span>
                        <span className="text-xs">
                          {got ? "부탁 받음" : "아직"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="interview-notebook"
            className="flex flex-col gap-2 border-2 border-neutral-800 p-3"
          >
            <h2 id="interview-notebook" className="font-bold">
              부탁 수첩
            </h2>
            <p className="text-xs text-neutral-700">
              판정:{" "}
              {counts.map(([v, n]) => `${VERDICT_LABEL[v]} ${n}`).join(" · ")}
            </p>
            {requests.length === 0 ? (
              <p className="text-sm text-neutral-600">
                아직 받은 부탁이 없어요. 맞음으로 판정한 답에서 부탁을 받을 수
                있어요.
              </p>
            ) : (
              <ol className="flex flex-col gap-2">
                {requests.map((r) => {
                  const status =
                    STATUS_VIEW[requestStatus(r, residents, s.facilities)];
                  return (
                    <li
                      key={r.id}
                      className="flex items-start gap-2 border-b border-neutral-200 pb-2 text-sm"
                    >
                      <span
                        className={`font-bold ${status.className}`}
                        aria-label={status.label}
                      >
                        {status.mark}
                      </span>
                      <div className="flex-1">
                        <p>
                          <strong>
                            {RESIDENT_BY_ID[r.residentId]?.name ?? r.residentId}
                          </strong>
                          : 집에서{" "}
                          {r.relation === "within"
                            ? `${r.distance}칸 안에`
                            : `${r.distance}칸보다 멀리`}{" "}
                          {FACILITY_BY_ID[r.facilityId].name}
                        </p>
                        <p className="text-xs text-neutral-600">{r.reason}</p>
                        <p className={`text-xs ${status.className}`}>
                          {status.label}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          writeGroupState(login, {
                            ...s,
                            requests: s.requests.filter((q) => q.id !== r.id),
                          });
                          setSubmitMessage(null);
                        }}
                        className="text-xs text-neutral-600 underline"
                      >
                        지우기
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            <button
              type="button"
              onClick={handleSubmit}
              className="border-2 border-neutral-900 bg-neutral-900 px-4 py-2 font-bold text-white"
            >
              2단계 제출
            </button>
            {submitMessage && (
              <p role="status" className="text-sm font-bold">
                {submitMessage}
              </p>
            )}
            {s.interviewSubmittedAt && !submitMessage && (
              <p className="text-xs text-neutral-600">
                제출했어요. 고친 뒤 다시 제출해도 돼요.
              </p>
            )}
          </section>
        </div>
      </div>

      <DragGhost p={placement} />

      {openResident && openProfile && !requestFrom && (
        <InterviewDialog
          resident={{
            id: openResident.id,
            name: openResident.name,
            intro: openResident.intro,
            portrait: openProfile.portrait,
            exampleQuestions: openProfile.exampleQuestions,
          }}
          messages={s.interview}
          onAnswered={(q, a, fallback) =>
            handleAnswered(openResident.id, q, a, fallback)
          }
          onVerdict={(id, kind, basis) =>
            updateMessage(id, { verdict: { kind, basis } })
          }
          onReport={(id) => updateMessage(id, { reported: true })}
          onMakeRequest={(m) => setRequestFrom(m)}
          onClose={() => setOpenId(null)}
        />
      )}

      {requestFrom && (
        <RequestModal
          residentId={requestFrom.residentId}
          residentName={RESIDENT_BY_ID[requestFrom.residentId]?.name ?? ""}
          quote={requestFrom.text}
          onCancel={() => setRequestFrom(null)}
          onSave={(request) => {
            writeGroupState(
              login,
              addRequest(s, { ...request, id: newId("r") }),
            );
            setRequestFrom(null);
            setSubmitMessage(null);
          }}
        />
      )}
    </div>
  );
}
