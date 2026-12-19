"use client";

// 3D 지도를 쓰는 데 필요한 공통 부품: next/dynamic(ssr 끔)으로 부른 Map3D, 오류 경계, WebGL 검사.
// 3D 지도 화면(MapWorkspace)과 3D 창 단추(Map3DButton)가 함께 쓴다.
import dynamic from "next/dynamic";
import { Component, useSyncExternalStore, type ReactNode } from "react";

export const Map3D = dynamic(() => import("@/components/map/Map3D"), {
  ssr: false,
  loading: () => <p className="p-6 text-center text-neutral-700">3D 지도를 세우는 중…</p>,
});

// 3D 지도 코드를 미리 받아 둔다. 처음 3D 화면이 열릴 때 '세우는 중…'을 기다리지 않게 한다.
export function preloadMap3D(): void {
  void import("@/components/map/Map3D").catch(() => undefined);
}

export class Map3DErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("3D 지도를 끄고 평면도로 바꿉니다:", error);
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

// 서버 렌더링 때는 false, 브라우저에서는 WebGL을 쓸 수 있는지.
export function useWebGL(): boolean {
  return useSyncExternalStore(noop, hasWebGL, () => false);
}
