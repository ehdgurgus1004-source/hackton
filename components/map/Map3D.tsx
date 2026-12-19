"use client";

// DESIGN.md 8장 3D 지도. 부드러운 높이맵 땅, 물결 치는 강, 나무 무리, 지붕이 있는 시설, 귀여운 주민 인형을 그린다. 모델 파일과 외부 그림은 쓰지 않는다.
// 이 파일은 그리기와 칸 고르기(누르기)만 한다. editable이면 칸을 짧게 누를 때 onCellTap을 부르고,
// 놓기/옮기기/규칙 검사는 부르는 쪽이 lib/placement.ts, lib/rules.ts로 한다. 배치는 props로만 받는다.
// 지도 크기는 MAP_WIDTH/MAP_HEIGHT가 아니라 grid 배열(행 수, 첫 행 길이)에서 읽는다.
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { FACILITY_BY_ID, type FacilityId } from "@/data/facilities";
import type { Resident } from "@/data/residents";
import type { TerrainId } from "@/data/terrains";
import { LANDUSE_KINDS, getTerrainGrid } from "@/lib/map";
import {
  BRIDGE_SURFACE,
  VILLAGER_HEIGHT,
  bridgeLayout,
  buildHeightField,
  cameraPosition,
  cellCenterOf,
  cellTop,
  clampTargetTo,
  distanceLimits,
  facilityModel,
  groundWithBridges,
  heightAt,
  mapScale,
  scatterDecor,
  type BridgeSpan,
  type CameraView,
} from "@/lib/model3d";
import { MAX_POLAR_ANGLE, clampCameraY, isTap, type PointerSample } from "@/lib/mapEdit";
import { cellKey, type Cell, type Landuse, type PlacedFacility, type TerrainEdits } from "@/lib/rules";
import { registerCellResolver } from "@/components/map/cellPick";
import { BridgeDeck, Building, FlatFacility, facilityTop } from "@/components/map/buildings3d";
import { Clouds, DecorLayer, SKY_HORIZON, Sky, Terrain, Water } from "@/components/map/terrain3d";
import Walkers from "@/components/map/walkers3d";
import { walkerBlockedCells, walkerCountFor } from "@/lib/walkers";
import VillagerFigure, { type Villager3D } from "@/components/map/villager3d";

export type { Villager3D };

export type CellTone = Cell & { tone: "ok" | "bad" };

// 주민 조사: 땅에 서 있는 주민(active는 말을 걸어오는 주민)과 칸에 붙은 불편 스티커.
export type Sticker3D = { id: string; x: number; y: number; emoji: string; text: string };

export type Map3DProps = {
  terrainId: TerrainId;
  facilities: PlacedFacility[];
  landuse: Landuse;
  residents: Resident[];
  problemCells: { x: number; y: number }[];
  residentsWithQuestion?: Set<string>;
  defaultShowLanduse?: boolean;
  defaultShowProblems?: boolean;
  // 편집: 칸을 짧게 누르면 부른다(끌면 카메라가 돈다). onHoverCell은 마우스가 칸 위를 지날 때.
  onCellTap?: (cell: Cell) => void;
  onHoverCell?: (cell: Cell | null) => void;
  highlight?: CellTone | null;
  flash?: Cell | null;
  selectedCell?: Cell | null;
  selectedFacilityId?: string | null;
  hint?: string;
  onFatal?: () => void;
  // 3단계에서 고른 땅. 없으면 원래 지도 그대로 그린다.
  terrainEdits?: TerrainEdits;
  villagers?: Villager3D[];
  stickers?: Sticker3D[];
  // 말을 걸지 않는 행인 수. 없으면 건물·구역 수로 정하고(1모둠 평창만), 0이면 없앤다.
  walkerCount?: number;
};

// "rgba(r, g, b, a)"를 three가 쓰는 색과 투명도로 나눈다.
function parseRgba(css: string): { color: string; opacity: number } {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (!m) return { color: css, opacity: 0.5 };
  const [r, g, b, a = "0.5"] = m[1].split(",").map((s) => s.trim());
  return { color: `rgb(${r}, ${g}, ${b})`, opacity: Math.min(0.85, Number(a) + 0.2) };
}

// ---------- 이름표 ----------

// 이름표: 시설과 주민 위에 emoji와 이름을 띄운다. 이름표마다 React 루트를 만드는 drei Html 대신,
// 캔버스 위의 글자 층 하나에 그리고 매 장면마다 3D 위치를 화면 위치로 옮긴다. 늘 정면을 본다.
const NAMES_KEY = "map3d-names";
const UNLABELED: ReadonlySet<string> = new Set(["road", "bridge", "walkway", "bike_path"]);

type Label = { key: string; at: [number, number, number]; text: string; tone: "facility" | "resident" | "sticker" | "alert" };

function LabelProjector({ labels, refs }: { labels: Label[]; refs: { current: (HTMLSpanElement | null)[] } }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    labels.forEach((l, i) => {
      const el = refs.current[i];
      if (!el) return;
      v.set(l.at[0], l.at[1], l.at[2]).project(camera);
      if (v.z > 1 || v.z < -1) {
        el.style.visibility = "hidden";
        return;
      }
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      el.style.visibility = "visible";
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      el.style.zIndex = String(Math.round((1 - v.z) * 1000));
    });
  });
  return null;
}

const LABEL_CLASS: Record<Label["tone"], string> = {
  resident: "whitespace-nowrap rounded-full bg-neutral-900 px-1.5 text-xs font-bold text-white",
  facility: "whitespace-nowrap rounded border border-neutral-800 bg-white/90 px-1 text-xs font-bold text-neutral-900",
  sticker: "whitespace-nowrap rounded-lg border-2 border-neutral-900 bg-yellow-200 px-1.5 py-0.5 text-sm font-bold text-neutral-900 shadow",
  alert: "whitespace-nowrap rounded-full border-2 border-neutral-900 bg-yellow-300 px-3 py-1 text-base font-bold text-neutral-900 shadow-lg",
};

function LabelLayer({ labels, refs }: { labels: Label[]; refs: { current: (HTMLSpanElement | null)[] } }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {labels.map((l, i) => (
        <span
          key={l.key}
          ref={(el) => {
            refs.current[i] = el;
          }}
          style={{ position: "absolute", left: 0, top: 0, visibility: "hidden" }}
          className={LABEL_CLASS[l.tone]}
        >
          {l.text}
        </span>
      ))}
    </div>
  );
}

// ---------- 시설, 주민 핀, 덧칠 ----------

function FacilityOnMap({
  facility,
  center,
  ground,
  selected,
  bridge,
}: {
  facility: PlacedFacility;
  center: [number, number];
  ground: number;
  selected: boolean;
  bridge?: BridgeSpan;
}) {
  const model = facilityModel(facility.type);
  const y = bridge ? bridge.y : ground;
  return (
    <group position={[center[0], y + (selected ? 0.12 : 0), center[1]]} userData={{ cell: [facility.x, facility.y] }}>
      {bridge ? (
        <BridgeDeck axis={bridge.axis} ends={bridge.ends} />
      ) : model.kind === "building" ? (
        <Building model={model} />
      ) : (
        <FlatFacility shape={model.shape} />
      )}
    </group>
  );
}

const PIN_COLORS = ["#e0605c", "#3f6fb8", "#d99a55", "#4f9a55"];
const PIN_OFFSET = 0.3;

function ResidentPin({ resident, center, ground, color }: { resident: Resident; center: [number, number]; ground: number; color: string }) {
  return (
    <group position={[center[0] + PIN_OFFSET, ground, center[1] + PIN_OFFSET]} userData={{ cell: [resident.home.x, resident.home.y] }}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.7, 8]} />
        <meshLambertMaterial color="#333333" />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <sphereGeometry args={[0.13, 16, 16]} />
        <meshLambertMaterial color={color} />
      </mesh>
    </group>
  );
}

function OverlayPlate({ center, top, color, opacity }: { center: [number, number]; top: number; color: string; opacity: number }) {
  return (
    <mesh position={[center[0], top + 0.03, center[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
      <planeGeometry args={[0.96, 0.96]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

// 고른 칸, 놓을 수 있는지 보여 주는 칸, 놓기를 막은 칸의 표시: 칸 테두리 네 줄과 반투명 판.
// 건물에 가려지지 않게 깊이를 무시하고 맨 위에 그린다.
function CellFrame({
  center,
  top,
  color,
  width = 0.07,
  plate = 0,
}: {
  center: [number, number];
  top: number;
  color: string;
  width?: number;
  plate?: number;
}) {
  const [cx, cz] = center;
  const y0 = top + 0.06;
  const half = 0.5 - width / 2;
  const bar = (key: string, size: [number, number, number], pos: [number, number, number]) => (
    <mesh key={key} position={pos} renderOrder={20}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={color} depthTest={false} transparent />
    </mesh>
  );
  return (
    <group>
      {bar("n", [1, 0.04, width], [cx, y0, cz - half])}
      {bar("s", [1, 0.04, width], [cx, y0, cz + half])}
      {bar("w", [width, 0.04, 1], [cx - half, y0, cz])}
      {bar("e", [width, 0.04, 1], [cx + half, y0, cz])}
      {plate > 0 && (
        <mesh position={[cx, y0, cz]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={19}>
          <planeGeometry args={[0.96, 0.96]} />
          <meshBasicMaterial color={color} transparent opacity={plate} depthTest={false} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

// ---------- 칸 고르기: 짧게 누르면 고르기, 끌면 카메라 돌리기 ----------

type CellOf = (p: THREE.Vector3) => Cell | null;

// 화면 좌표 아래의 칸을 찾아 주고(광선), 짧게 눌렀을 때만 onTap을 부른다. 두 손가락(확대, 이동)은 무시한다.
// 칸 정보는 물체의 userData.cell([x, y])이나, 땅 한 덩어리처럼 userData.cellOf(누른 점 → 칸)에서 읽는다.
function CellPicker({
  pickRef,
  onTap,
  onHover,
}: {
  pickRef: RefObject<THREE.Group | null>;
  onTap?: (cell: Cell) => void;
  onHover?: (cell: Cell | null) => void;
}) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const handlers = useRef({ onTap, onHover });
  useEffect(() => {
    handlers.current = { onTap, onHover };
  });

  useEffect(() => {
    const el = gl.domElement;
    const cellAt = (cx: number, cy: number): Cell | null => {
      const root = pickRef.current;
      const rect = el.getBoundingClientRect();
      if (!root || cx < rect.left || cx > rect.right || cy < rect.top || cy > rect.bottom) return null;
      ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      for (const hit of raycaster.intersectObject(root, true)) {
        for (let o: THREE.Object3D | null = hit.object; o && o !== root; o = o.parent) {
          const c = o.userData.cell as [number, number] | undefined;
          if (c) return { x: c[0], y: c[1] };
          const f = o.userData.cellOf as CellOf | undefined;
          if (f) {
            const cell = f(hit.point);
            if (cell) return cell;
          }
        }
      }
      return null;
    };

    const unregister = registerCellResolver((cx, cy) =>
      document.elementFromPoint(cx, cy) === el ? cellAt(cx, cy) : null,
    );

    const downs = new Map<number, PointerSample & { cancelled: boolean }>();
    let hover = "";
    const onDown = (e: PointerEvent) => {
      downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, cancelled: false });
      if (downs.size > 1) downs.forEach((d) => (d.cancelled = true));
    };
    const onUp = (e: PointerEvent) => {
      const down = downs.get(e.pointerId);
      downs.delete(e.pointerId);
      if (!down || down.cancelled || !isTap(down, { x: e.clientX, y: e.clientY, t: e.timeStamp })) return;
      const cell = cellAt(e.clientX, e.clientY);
      if (cell) handlers.current.onTap?.(cell);
    };
    const onCancel = (e: PointerEvent) => {
      downs.delete(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.buttons !== 0 || !handlers.current.onHover) return;
      const cell = cellAt(e.clientX, e.clientY);
      const key = cell ? `${cell.x},${cell.y}` : "";
      if (key === hover) return;
      hover = key;
      handlers.current.onHover(cell);
    };
    const onLeave = () => {
      if (hover) handlers.current.onHover?.(null);
      hover = "";
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      unregister();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [gl, camera, raycaster, ndc, pickRef]);

  return null;
}

// 돌리는 중심을 지도 안에 가두고 카메라가 땅 밑으로 내려가지 않게 한다.
function CameraLimits({ w, h }: { w: number; h: number }) {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;
  useFrame(({ camera }) => {
    if (controls) {
      const [tx, tz] = clampTargetTo(controls.target.x, controls.target.z, w, h);
      controls.target.set(tx, 0, tz);
    }
    camera.position.y = clampCameraY(camera.position.y);
  });
  return null;
}

// ---------- 카메라 ----------

function CameraRig({ view, nonce, w, h }: { view: CameraView; nonce: number; w: number; h: number }) {
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    // 좁은 화면에서는 지도 전체가 들어오게 뒤로 물린다.
    const k = Math.max(1, 1.5 / aspect);
    const [x, y, z] = cameraPosition(view, w, h);
    camera.position.set(x * k, y * k, z * k);
    if (controls) {
      controls.target.set(0, 0, 0);
      controls.update();
    } else {
      camera.lookAt(0, 0, 0);
    }
    // 창 크기가 바뀔 때는 학생이 돌려 둔 위치를 지킨다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, nonce, w, h, camera, controls]);
  return null;
}

// ---------- 전체 ----------

export default function Map3D({
  terrainId,
  facilities,
  landuse,
  residents,
  problemCells,
  residentsWithQuestion,
  defaultShowLanduse = false,
  defaultShowProblems = false,
  onCellTap,
  onHoverCell,
  highlight,
  flash,
  selectedCell,
  selectedFacilityId,
  hint,
  onFatal,
  terrainEdits,
  villagers = [],
  stickers = [],
  walkerCount,
}: Map3DProps) {
  const grid = useMemo(() => getTerrainGrid(terrainId), [terrainId]);
  const w = grid[0]?.length ?? 0;
  const h = grid.length;
  const span = mapScale(w, h);
  const limits = distanceLimits(w, h);
  const clearedKey = terrainEdits ? Object.keys(terrainEdits).join("|") : "";
  // 3단계에서 고른 칸은 나무와 산 덩어리가 없는 낮은 흙빛 판이 된다.
  const hf = useMemo(() => {
    const cleared = new Set(clearedKey ? clearedKey.split("|") : []);
    return buildHeightField(grid, (x, y) => cleared.has(cellKey(x, y)) && (grid[y][x] === "F" || grid[y][x] === "M"));
  }, [grid, clearedKey]);

  const facilityKey = facilities.map((f) => cellKey(f.x, f.y)).join("|");
  const decor = useMemo(() => scatterDecor(hf, new Set(facilityKey ? facilityKey.split("|") : [])), [hf, facilityKey]);

  const blockedKey = useMemo(
    () => [...walkerBlockedCells(facilities, residents.map((r) => r.home))].join("|"),
    [facilities, residents],
  );
  const walkerBlocked = useMemo(() => new Set(blockedKey.split("|").filter(Boolean)), [blockedKey]);
  const zoneCells = Object.keys(landuse).length;
  const walkers = walkerCount ?? (terrainId === "pyeongchang" ? walkerCountFor(facilities.length, zoneCells) : 0);

  const [view, setView] = useState<{ view: CameraView; nonce: number }>({ view: "start", nonce: 0 });
  const [showLanduse, setShowLanduse] = useState(defaultShowLanduse);
  const [showProblems, setShowProblems] = useState(defaultShowProblems);
  const [showNames, setShowNames] = useState(() => {
    try {
      return window.localStorage.getItem(NAMES_KEY) !== "off";
    } catch {
      return true;
    }
  });
  function toggleNames() {
    const next = !showNames;
    setShowNames(next);
    try {
      window.localStorage.setItem(NAMES_KEY, next ? "on" : "off");
    } catch {
      // 기억하지 못해도 이번 화면에서는 바뀐다.
    }
  }
  const pickRef = useRef<THREE.Group>(null);

  const centerOf = (x: number, y: number) => cellCenterOf(x, y, w, h);
  // 물 위 다리 칸: 상판 높이와 방향. 표시판과 테두리도 상판 위에 그린다.
  const bridges = useMemo(() => bridgeLayout(hf, facilities), [hf, facilities]);
  const topAt = (x: number, y: number) => {
    if (hf.kinds[y]?.[x] === undefined) return 0;
    const b = bridges.get(cellKey(x, y));
    return b ? Math.max(cellTop(hf, x, y), b.y + BRIDGE_SURFACE) : cellTop(hf, x, y);
  };
  const inMap = (c: { x: number; y: number }) => hf.kinds[c.y]?.[c.x] !== undefined;
  const facilityCells = new Set(facilities.map((f) => cellKey(f.x, f.y)));
  const residentGround = (r: Resident) => topAt(r.home.x, r.home.y) + (facilityCells.has(cellKey(r.home.x, r.home.y)) ? 0.05 : 0);
  const selectedFacility = selectedFacilityId ? facilities.find((f) => f.id === selectedFacilityId) : undefined;
  const groundAtWorld = useMemo(() => (wx: number, wz: number) => heightAt(hf, wx, wz), [hf]);
  // 행인은 다리 위를 건넌다: 다리 칸은 걸을 수 있고, 밟는 높이는 상판 윗면이다.
  const walkerGround = useMemo(() => groundWithBridges(hf, bridges), [hf, bridges]);
  const bridgeCellsKey = [...bridges.keys()].join("|");
  const bridgeCells = useMemo(() => new Set(bridgeCellsKey ? bridgeCellsKey.split("|") : []), [bridgeCellsKey]);

  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const labels = useMemo<Label[]>(() => {
    const top = (x: number, y: number) => {
      const b = bridges.get(cellKey(x, y));
      return b ? Math.max(cellTop(hf, x, y), b.y + BRIDGE_SURFACE) : cellTop(hf, x, y);
    };
    const at = (x: number, y: number) => cellCenterOf(x, y, w, h);
    // 길(도로·다리·산책로·자전거 길)은 이름표를 달지 않는다. 큰 도시에서 글자가 겹치고 화면이 느려진다.
    const out: Label[] = facilities.filter((f) => !UNLABELED.has(f.type)).map((f) => {
      const [cx, cz] = at(f.x, f.y);
      const info = FACILITY_BY_ID[f.type as FacilityId];
      return {
        key: `f-${f.id}`,
        at: [cx, top(f.x, f.y) + facilityTop(f.type) + 0.25, cz],
        text: info ? `${info.emoji} ${info.name}` : "새 시설",
        tone: "facility",
      };
    });
    for (const r of residents) {
      const [cx, cz] = at(r.home.x, r.home.y);
      out.push({
        key: `r-${r.id}`,
        at: [cx + PIN_OFFSET, top(r.home.x, r.home.y) + 1.05, cz + PIN_OFFSET],
        text: `🧑 ${r.name}${residentsWithQuestion?.has(r.id) ? " ❗" : ""}`,
        tone: "resident",
      });
    }
    const stackAt = new Map<string, number>();
    for (const s of stickers) {
      const k = cellKey(s.x, s.y);
      const n = stackAt.get(k) ?? 0;
      stackAt.set(k, n + 1);
      const [cx, cz] = at(s.x, s.y);
      out.push({ key: `s-${s.id}`, at: [cx, top(s.x, s.y) + 0.3 + n * 0.32, cz], text: `${s.emoji} ${s.text}`, tone: "sticker" });
    }
    for (const v of villagers) {
      const [cx, cz] = at(v.x, v.y);
      out.push({
        key: `v-${v.id}`,
        at: [cx, top(v.x, v.y) + VILLAGER_HEIGHT + (v.active ? 0.7 : 0.3), cz],
        text: v.active ? `❗ ${v.name}` : v.name,
        tone: v.active ? "alert" : "resident",
      });
    }
    return out;
  }, [facilities, residents, residentsWithQuestion, stickers, villagers, hf, bridges, w, h]);
  // 이름표를 끄면 건물과 사람 이름만 숨긴다. 붙임 쪽지와 "물어볼 것이 있어요" 알림은 그대로 둔다.
  const shownLabels = useMemo(
    () => (showNames ? labels : labels.filter((l) => l.tone === "sticker" || l.tone === "alert")),
    [labels, showNames],
  );

  function goTo(v: CameraView) {
    setView((prev) => ({ view: v, nonce: prev.nonce + 1 }));
  }

  const toggleClass = (on: boolean) =>
    `border-2 border-neutral-900 px-3 py-1.5 font-bold ${on ? "bg-neutral-900 text-white" : "bg-white text-neutral-900"}`;

  const lightDist = 14 * span;
  const shadowHalf = Math.hypot(w, h) / 2 + 1;

  return (
    <div className="relative h-full w-full">
      <Canvas
        key={`${w}x${h}`}
        shadows="soft"
        camera={{ position: cameraPosition("start", w, h), fov: 45, near: 0.1, far: 900 }}
        dpr={[1, 1.75]}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            onFatal?.();
          });
        }}
      >
        <color attach="background" args={[SKY_HORIZON]} />
        <fog attach="fog" args={[SKY_HORIZON, 20 * span, 70 * span]} />
        <hemisphereLight args={["#cfe6ff", "#8a7b5a", 0.9]} />
        <ambientLight intensity={0.7} />
        <directionalLight
          position={[-0.55 * lightDist, lightDist, 0.65 * lightDist]}
          color="#fff2d6"
          intensity={2.2}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-shadowHalf}
          shadow-camera-right={shadowHalf}
          shadow-camera-top={shadowHalf}
          shadow-camera-bottom={-shadowHalf}
          shadow-camera-near={1}
          shadow-camera-far={lightDist * 3}
          shadow-bias={-0.0004}
          shadow-normalBias={0.03}
        />
        <Sky />
        <Clouds span={Math.max(w, h)} />

        <group ref={pickRef}>
          <Terrain hf={hf} />

          {facilities.map((f) => (
            <FacilityOnMap
              key={f.id}
              facility={f}
              center={centerOf(f.x, f.y)}
              ground={topAt(f.x, f.y)}
              selected={f.id === selectedFacilityId}
              bridge={bridges.get(cellKey(f.x, f.y))}
            />
          ))}

          {residents.map((r, i) => (
            <ResidentPin key={r.id} resident={r} center={centerOf(r.home.x, r.home.y)} ground={residentGround(r)} color={PIN_COLORS[i % PIN_COLORS.length]} />
          ))}

          {villagers.map((v) => (
            <VillagerFigure key={v.id} villager={v} center={centerOf(v.x, v.y)} ground={groundAtWorld} />
          ))}
        </group>

        <Walkers hf={hf} blocked={walkerBlocked} open={bridgeCells} count={walkers} ground={walkerGround} />

        <Water hf={hf} />
        <DecorLayer decor={decor} />

        {stickers.filter(inMap).map((s) => (
          <OverlayPlate key={`st-${s.id}`} center={centerOf(s.x, s.y)} top={topAt(s.x, s.y)} color="#facc15" opacity={0.55} />
        ))}

        {showLanduse &&
          Object.entries(landuse).map(([key, kind]) => {
            const [x, y] = key.split(",").map(Number);
            if (!inMap({ x, y })) return null;
            const { color, opacity } = parseRgba(LANDUSE_KINDS[kind].color);
            return <OverlayPlate key={`lu-${key}`} center={centerOf(x, y)} top={topAt(x, y)} color={color} opacity={opacity} />;
          })}

        {showProblems &&
          problemCells.filter(inMap).map((c) => (
            <OverlayPlate key={`pb-${c.x},${c.y}`} center={centerOf(c.x, c.y)} top={topAt(c.x, c.y)} color="#e11d1d" opacity={0.6} />
          ))}

        {selectedCell && inMap(selectedCell) && (
          <CellFrame center={centerOf(selectedCell.x, selectedCell.y)} top={topAt(selectedCell.x, selectedCell.y)} color="#facc15" plate={0.3} />
        )}
        {selectedFacility && inMap(selectedFacility) && (
          <CellFrame center={centerOf(selectedFacility.x, selectedFacility.y)} top={topAt(selectedFacility.x, selectedFacility.y)} color="#facc15" width={0.12} />
        )}
        {highlight && inMap(highlight) && (
          <CellFrame
            center={centerOf(highlight.x, highlight.y)}
            top={topAt(highlight.x, highlight.y)}
            color={highlight.tone === "ok" ? "#16a34a" : "#dc2626"}
            plate={0.4}
          />
        )}
        {flash && inMap(flash) && <CellFrame center={centerOf(flash.x, flash.y)} top={topAt(flash.x, flash.y)} color="#dc2626" width={0.14} plate={0.6} />}

        <OrbitControls
          makeDefault
          enableDamping
          minDistance={limits.min}
          maxDistance={limits.max}
          maxPolarAngle={MAX_POLAR_ANGLE}
        />
        <CameraRig view={view.view} nonce={view.nonce} w={w} h={h} />
        <CameraLimits w={w} h={h} />
        <CellPicker pickRef={pickRef} onTap={onCellTap} onHover={onHoverCell} />
        <LabelProjector labels={shownLabels} refs={labelRefs} />
      </Canvas>
      <LabelLayer labels={shownLabels} refs={labelRefs} />

      {hint && (
        <p className="pointer-events-none absolute top-2 left-2 max-w-[70%] rounded border border-neutral-700 bg-white/85 px-2 py-1 text-sm text-neutral-900">
          {hint}
        </p>
      )}

      <div className="absolute bottom-3 left-3 flex flex-wrap gap-2" aria-label="카메라 위치">
        <button type="button" onClick={() => goTo("top")} className={toggleClass(false)}>
          위에서
        </button>
        <button type="button" onClick={() => goTo("south")} className={toggleClass(false)}>
          남쪽에서
        </button>
        <button type="button" onClick={() => goTo("start")} className={toggleClass(false)}>
          처음 위치
        </button>
      </div>

      <div className="absolute bottom-3 right-3 flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={showLanduse}
          onClick={() => setShowLanduse((v) => !v)}
          className={toggleClass(showLanduse)}
        >
          토지이용 색
        </button>
        <button
          type="button"
          aria-pressed={showProblems}
          onClick={() => setShowProblems((v) => !v)}
          className={toggleClass(showProblems)}
        >
          문제 표시
        </button>
        <button
          type="button"
          aria-pressed={showNames}
          onClick={toggleNames}
          className={`${toggleClass(showNames)} min-h-11`}
        >
          🏷️ 이름표 {showNames ? "켜짐" : "꺼짐"}
        </button>
      </div>
    </div>
  );
}
