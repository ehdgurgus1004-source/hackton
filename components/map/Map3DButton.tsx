"use client";

// '3D 크게 보기' 단추와 창. 지도 화면 안의 3D와 같은 Map3D를 쓰지만 여기서는 보기만 한다(전체 화면).
// WebGL을 못 쓰거나 오류가 나면 단추를 숨긴다. 시설은 단계 화면의 지도에서 놓고 고친다.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Map3D, Map3DErrorBoundary, useWebGL } from "@/components/map/map3dLoader";
import { getResidents } from "@/data/residents";
import { getMapResidents } from "@/lib/survey";
import { getTerrainGrid } from "@/lib/map";
import { issueCells } from "@/lib/mapEdit";
import { readGroupState, subscribeGroupState, type StudentLogin } from "@/lib/store";

export default function Map3DButton({ login }: { login: StudentLogin }) {
  const canUse3D = useWebGL();
  const [broken, setBroken] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!canUse3D || broken) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ml-auto border-2 border-neutral-900 bg-white px-4 py-2 font-bold text-neutral-900 hover:bg-neutral-100"
      >
        🧊 3D 크게 보기
      </button>
      {open && (
        <Map3DWindow
          login={login}
          onClose={() => setOpen(false)}
          onError={() => {
            setOpen(false);
            setBroken(true);
          }}
        />
      )}
    </>
  );
}

function Map3DWindow({ login, onClose, onError }: { login: StudentLogin; onClose: () => void; onError: () => void }) {
  const getSnapshot = useMemo(() => () => readGroupState(login), [login]);
  const state = useSyncExternalStore(subscribeGroupState, getSnapshot, () => undefined);
  const residents = useMemo(() => getResidents(login.terrainId), [login.terrainId]);
  const mapResidents = useMemo(() => getMapResidents(login.terrainId), [login.terrainId]);

  const problemCells = useMemo(
    () =>
      state
        ? issueCells(
            {
              grid: getTerrainGrid(login.terrainId),
              landuse: state.landuse,
              facilities: state.facilities,
              requests: state.requests,
              residents,
            },
            residents,
          )
        : [],
    [state, residents, login.terrainId],
  );

  return (
    <div role="dialog" aria-modal="true" aria-label="3D 크게 보기" className="fixed inset-0 z-50 flex flex-col bg-white">
      <div className="flex items-center justify-between gap-3 border-b-2 border-neutral-900 px-4 py-2">
        <div>
          <h2 className="text-xl font-bold">3D 크게 보기</h2>
          <p className="text-sm text-neutral-700">
            보기만 하는 큰 화면이에요. 끌어서 돌리고, 두 손가락(휠)으로 가까이 보세요. 시설은 지도에서 놓고 옮겨요.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 whitespace-nowrap border-2 border-neutral-900 bg-neutral-900 px-4 py-2 font-bold text-white"
        >
          닫기
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        {state && (
          <Map3DErrorBoundary onError={onError}>
            <Map3D
              terrainId={login.terrainId}
              facilities={state.facilities}
              landuse={state.landuse}
              residents={mapResidents}
              problemCells={problemCells}
            />
          </Map3DErrorBoundary>
        )}
      </div>
    </div>
  );
}
