"use client";

// '3D 둘러보기' 단추와 창. Map3D는 이 창을 열 때만 내려받고(ssr 끔), 오류 경계로 감싼다.
// WebGL을 못 쓰거나 오류가 나면 단추를 숨기고, 평면 보기는 그대로 쓴다.
import dynamic from "next/dynamic";
import { Component, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { getResidents } from "@/data/residents";
import { getTerrainGrid } from "@/lib/map";
import { checkAll } from "@/lib/rules";
import { readGroupState, subscribeGroupState, type StudentLogin } from "@/lib/store";

const Map3D = dynamic(() => import("@/components/map/Map3D"), {
  ssr: false,
  loading: () => <p className="p-6 text-center text-neutral-700">3D 지도를 세우는 중…</p>,
});

class Map3DErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("3D 둘러보기를 끕니다:", error);
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

let webglCache: boolean | null = null;
function hasWebGL(): boolean {
  if (webglCache === null) {
    try {
      const canvas = document.createElement("canvas");
      webglCache = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
    } catch {
      webglCache = false;
    }
  }
  return webglCache;
}

const noop = () => () => {};

export default function Map3DButton({ login }: { login: StudentLogin }) {
  const canUse3D = useSyncExternalStore(noop, hasWebGL, () => false);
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
        🧊 3D 둘러보기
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

  const problemCells = useMemo(() => {
    if (!state) return [];
    const issues = checkAll({
      grid: getTerrainGrid(login.terrainId),
      landuse: state.landuse,
      facilities: state.facilities,
      requests: state.requests,
      residents,
    });
    const cells = new Map<string, { x: number; y: number }>();
    for (const issue of issues) {
      const at =
        issue.kind === "rule"
          ? { x: issue.facility.x, y: issue.facility.y }
          : residents.find((r) => r.id === issue.residentId)?.home;
      if (at) cells.set(`${at.x},${at.y}`, at);
    }
    return [...cells.values()];
  }, [state, residents, login.terrainId]);

  return (
    <div role="dialog" aria-modal="true" aria-label="3D 둘러보기" className="fixed inset-0 z-50 flex flex-col bg-white">
      <div className="flex items-center justify-between gap-3 border-b-2 border-neutral-900 px-4 py-2">
        <div>
          <h2 className="text-xl font-bold">3D 둘러보기</h2>
          <p className="text-sm text-neutral-700">
            보기만 하는 화면이에요. 끌어서 돌리고, 휠로 가까이 보세요. 시설은 평면 보기에서 놓고 고쳐요.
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
              residents={residents}
              problemCells={problemCells}
            />
          </Map3DErrorBoundary>
        )}
      </div>
    </div>
  );
}
