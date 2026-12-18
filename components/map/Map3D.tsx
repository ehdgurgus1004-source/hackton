"use client";

// DESIGN.md 8장 3D 지도. 상자와 단순한 도형으로 세운 3D 지도. 모델 파일은 쓰지 않는다.
// 이 파일은 그리기와 칸 고르기(누르기)만 한다. editable이면 칸을 짧게 누를 때 onCellTap을 부르고,
// 놓기/옮기기/규칙 검사는 부르는 쪽이 lib/placement.ts, lib/rules.ts로 한다. 배치는 props로만 받는다.
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { FACILITY_BY_ID, type FacilityId } from "@/data/facilities";
import type { Resident } from "@/data/residents";
import type { TerrainId } from "@/data/terrains";
import { LANDUSE_KINDS, getTerrainGrid, type CellKind } from "@/lib/map";
import {
  FLOOR_HEIGHT,
  WINDOW_COLOR,
  facilityModel,
  terrainShapeAt,
  villagerLook,
  VILLAGER_HEIGHT,
  type BuildingModel,
  type FlatKind,
} from "@/lib/model3d";
import {
  MAX_DISTANCE,
  MAX_POLAR_ANGLE,
  MIN_DISTANCE,
  cellCenter,
  clampCameraY,
  clampTarget,
  isTap,
  type PointerSample,
} from "@/lib/mapEdit";
import { cellKey, type Cell, type Landuse, type PlacedFacility, type TerrainEdits } from "@/lib/rules";
import { registerCellResolver } from "@/components/map/cellPick";

export type CellTone = Cell & { tone: "ok" | "bad" };

// 주민 조사: 땅에 서 있는 주민(active는 말을 걸어오는 주민)과 칸에 붙은 불편 스티커.
export type Villager3D = { id: string; seat: number; name: string; x: number; y: number; active: boolean };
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
};

type CameraView = "start" | "top" | "south";

const CAMERA: Record<CameraView, [number, number, number]> = {
  start: [9, 11, 13],
  top: [0, 20, 0.01],
  south: [0, 6, 14],
};

const SKY = "#dcefff";
const WALL_SIZE = 0.75;

// "rgba(r, g, b, a)"를 three가 쓰는 색과 투명도로 나눈다.
function parseRgba(css: string): { color: string; opacity: number } {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (!m) return { color: css, opacity: 0.5 };
  const [r, g, b, a = "0.5"] = m[1].split(",").map((s) => s.trim());
  return { color: `rgb(${r}, ${g}, ${b})`, opacity: Math.min(0.85, Number(a) + 0.2) };
}

function Lambert({ color, ...rest }: { color: string } & Partial<THREE.MeshLambertMaterialParameters>) {
  return <meshLambertMaterial color={color} {...rest} />;
}

function Box({
  size,
  position,
  color,
  rotation,
}: {
  size: [number, number, number];
  position: [number, number, number];
  color: string;
  rotation?: [number, number, number];
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={size} />
      <Lambert color={color} />
    </mesh>
  );
}

function SmallTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const [x, y, z] = position;
  return (
    <group position={[x, y, z]} scale={scale}>
      <Box size={[0.05, 0.12, 0.05]} position={[0, 0.06, 0]} color="#7a5230" />
      <Box size={[0.16, 0.16, 0.16]} position={[0, 0.2, 0]} color="#3f8a3a" />
    </group>
  );
}

// ---------- 지형 ----------

function TerrainCell({ kind, x, y, cleared = false }: { kind: CellKind; x: number; y: number; cleared?: boolean }) {
  const { height, color } = terrainShapeAt(kind, cleared);
  const [cx, cz] = cellCenter(x, y);
  if (cleared) {
    return (
      <group userData={{ cell: [x, y] }}>
        <Box size={[1, height, 1]} position={[cx, height / 2, cz]} color={color} />
      </group>
    );
  }
  if (kind === "M") {
    // 위가 좁은 사각뿔: 4각 원기둥을 45도 돌려 칸에 맞춘다.
    return (
      <mesh
        position={[cx, height / 2, cz]}
        rotation={[0, Math.PI / 4, 0]}
        userData={{ cell: [x, y] }}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.16, Math.SQRT1_2, height, 4]} />
        <Lambert color={color} flatShading />
      </mesh>
    );
  }
  return (
    <group userData={{ cell: [x, y] }}>
      <Box size={[1, height, 1]} position={[cx, height / 2, cz]} color={color} />
      {kind === "F" &&
        (
          [
            [-0.22, -0.18, 0.5],
            [0.2, -0.05, 0.6],
            [-0.05, 0.24, 0.45],
          ] as const
        ).map(([dx, dz, h], i) => (
          <mesh key={i} position={[cx + dx, height + h / 2, cz + dz]} castShadow>
            <coneGeometry args={[0.17, h, 6]} />
            <Lambert color="#2f5e2a" flatShading />
          </mesh>
        ))}
    </group>
  );
}

// ---------- 건물 ----------

const GABLE_GEOMETRY = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.44, 0);
  s.lineTo(0.44, 0);
  s.lineTo(0, 0.34);
  s.lineTo(-0.44, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.86, bevelEnabled: false });
  g.translate(0, 0, -0.43);
  return g;
})();

function Roof({ model, top }: { model: BuildingModel; top: number }) {
  if (model.roof === "gable") {
    return (
      <mesh geometry={GABLE_GEOMETRY} position={[0, top, 0]} castShadow receiveShadow>
        <Lambert color={model.roofColor} flatShading />
      </mesh>
    );
  }
  if (model.roof === "round") {
    // 반원기둥: 위쪽 반만 남긴 원기둥을 눕힌다.
    return (
      <mesh position={[0, top, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[WALL_SIZE / 2 + 0.02, WALL_SIZE / 2 + 0.02, WALL_SIZE + 0.06, 16, 1, false, 0, Math.PI]} />
        <Lambert color={model.roofColor} side={THREE.DoubleSide} />
      </mesh>
    );
  }
  // 평지붕: 얇은 판과 낮은 난간.
  const half = WALL_SIZE / 2;
  const rail = "#bdb6a3";
  return (
    <group position={[0, top, 0]}>
      <Box size={[WALL_SIZE + 0.04, 0.05, WALL_SIZE + 0.04]} position={[0, 0.025, 0]} color={model.roofColor} />
      <Box size={[WALL_SIZE + 0.04, 0.08, 0.04]} position={[0, 0.09, half]} color={rail} />
      <Box size={[WALL_SIZE + 0.04, 0.08, 0.04]} position={[0, 0.09, -half]} color={rail} />
      <Box size={[0.04, 0.08, WALL_SIZE + 0.04]} position={[half, 0.09, 0]} color={rail} />
      <Box size={[0.04, 0.08, WALL_SIZE + 0.04]} position={[-half, 0.09, 0]} color={rail} />
    </group>
  );
}

// 벽 네 면에 층마다 창문 2개. 유리 벽은 층마다 흰(또는 지정한 색) 창틀 띠를 두른다.
function Windows({ model }: { model: BuildingModel }) {
  const half = WALL_SIZE / 2 + 0.006;
  const items: ReactNode[] = [];
  for (let f = 0; f < model.floors; f++) {
    const cy = f * FLOOR_HEIGHT + FLOOR_HEIGHT * 0.55;
    if (model.glass) {
      const frame = model.detail?.kind === "frame" ? model.detail.color : "#ffffff";
      items.push(
        <Box
          key={`frame-${f}`}
          size={[WALL_SIZE + 0.02, 0.05, WALL_SIZE + 0.02]}
          position={[0, (f + 1) * FLOOR_HEIGHT - 0.02, 0]}
          color={frame}
        />,
      );
      continue;
    }
    for (const dx of [-0.18, 0.18]) {
      items.push(
        <Box key={`s${f}${dx}`} size={[0.16, 0.2, 0.01]} position={[dx, cy, half]} color={WINDOW_COLOR} />,
        <Box key={`n${f}${dx}`} size={[0.16, 0.2, 0.01]} position={[dx, cy, -half]} color={WINDOW_COLOR} />,
        <Box key={`e${f}${dx}`} size={[0.01, 0.2, 0.16]} position={[half, cy, dx]} color={WINDOW_COLOR} />,
        <Box key={`w${f}${dx}`} size={[0.01, 0.2, 0.16]} position={[-half, cy, dx]} color={WINDOW_COLOR} />,
      );
    }
  }
  return <>{items}</>;
}

function Building({ model }: { model: BuildingModel }) {
  const height = model.floors * FLOOR_HEIGHT;
  const front = WALL_SIZE / 2 + 0.01;
  return (
    <group>
      <Box size={[WALL_SIZE, height, WALL_SIZE]} position={[0, height / 2, 0]} color={model.wall} />
      <Windows model={model} />
      {model.detail?.kind === "band" && (
        <Box size={[WALL_SIZE + 0.02, 0.1, WALL_SIZE + 0.02]} position={[0, height - 0.08, 0]} color={model.detail.color} />
      )}
      {model.detail?.kind === "awning" && (
        <Box
          size={[WALL_SIZE * 0.9, 0.03, 0.18]}
          position={[0, 0.42, front + 0.07]}
          rotation={[0.35, 0, 0]}
          color={model.detail.color}
        />
      )}
      <Roof model={model} top={height} />
    </group>
  );
}

// ---------- 납작한 시설 ----------

function WindTurbine() {
  const blades = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (blades.current) blades.current.rotation.z += delta * 0.8;
  });
  return (
    <group>
      <Box size={[0.9, 0.03, 0.9]} position={[0, 0.015, 0]} color="#7fb069" />
      <mesh position={[0, 0.75, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.05, 1.5, 8]} />
        <Lambert color="#ffffff" />
      </mesh>
      <group ref={blades} position={[0, 1.5, 0.07]}>
        <mesh>
          <sphereGeometry args={[0.06, 10, 10]} />
          <Lambert color="#ffffff" />
        </mesh>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]}>
            <Box size={[0.06, 0.6, 0.02]} position={[0, 0.32, 0]} color="#f4f4f4" />
          </group>
        ))}
      </group>
    </group>
  );
}

function FlatFacility({ shape }: { shape: FlatKind }) {
  switch (shape) {
    case "road":
      return <Box size={[0.98, 0.04, 0.98]} position={[0, 0.02, 0]} color="#4a4a4a" />;
    case "light":
      return <Box size={[0.98, 0.04, 0.98]} position={[0, 0.02, 0]} color="#c9c6bd" />;
    case "bike":
      return (
        <group>
          <Box size={[0.98, 0.04, 0.98]} position={[0, 0.02, 0]} color="#c9c6bd" />
          <Box size={[0.98, 0.045, 0.12]} position={[0, 0.025, 0]} color="#3fa34d" />
        </group>
      );
    case "levee":
      return <Box size={[0.98, 0.28, 0.5]} position={[0, 0.14, 0]} color="#a9553f" />;
    case "pool":
      return (
        <group>
          <Box size={[0.92, 0.08, 0.92]} position={[0, 0.04, 0]} color="#8f8f8f" />
          <Box size={[0.72, 0.085, 0.72]} position={[0, 0.045, 0]} color="#2f6fd0" />
        </group>
      );
    case "trees":
      return (
        <group>
          <Box size={[0.94, 0.04, 0.94]} position={[0, 0.02, 0]} color="#7fb069" />
          {(
            [
              [-0.25, -0.22],
              [0.24, -0.2],
              [-0.2, 0.24],
              [0.22, 0.22],
            ] as const
          ).map(([dx, dz], i) => (
            <SmallTree key={i} position={[dx, 0.04, dz]} />
          ))}
        </group>
      );
    case "dock":
      return (
        <group>
          <Box size={[0.8, 0.05, 0.5]} position={[0, 0.08, 0]} color="#9a9a9a" />
          <Box size={[0.06, 0.16, 0.06]} position={[-0.34, 0.03, 0.2]} color="#6b5a45" />
          <Box size={[0.06, 0.16, 0.06]} position={[0.34, 0.03, 0.2]} color="#6b5a45" />
        </group>
      );
    case "bus_stop":
      return (
        <group>
          <Box size={[0.9, 0.04, 0.9]} position={[0, 0.02, 0]} color="#a9a9a9" />
          <Box size={[0.04, 0.36, 0.04]} position={[-0.25, 0.2, -0.15]} color="#555555" />
          <Box size={[0.04, 0.36, 0.04]} position={[0.25, 0.2, -0.15]} color="#555555" />
          <Box size={[0.65, 0.04, 0.32]} position={[0, 0.39, -0.08]} color="#3f6fb8" />
        </group>
      );
    case "solar":
      return (
        <group>
          <Box size={[0.94, 0.04, 0.94]} position={[0, 0.02, 0]} color="#7fb069" />
          {(
            [
              [-0.22, -0.2],
              [0.22, -0.2],
              [-0.22, 0.2],
              [0.22, 0.2],
            ] as const
          ).map(([dx, dz], i) => (
            <Box key={i} size={[0.36, 0.03, 0.3]} position={[dx, 0.16, dz]} rotation={[0.5, 0, 0]} color="#23305e" />
          ))}
        </group>
      );
    case "wind":
      return <WindTurbine />;
  }
}

// ---------- 시설, 주민, 덧칠 ----------

// 이름표: 시설과 주민 위에 emoji와 이름을 띄운다. 이름표마다 React 루트를 만드는 drei Html 대신,
// 캔버스 위의 글자 층 하나에 그리고 매 장면마다 3D 위치를 화면 위치로 옮긴다. 늘 정면을 본다.
type Label = { key: string; at: [number, number, number]; text: string; tone: "facility" | "resident" | "sticker" | "alert" };

function facilityTop(type: string): number {
  const model = facilityModel(type);
  if (model.kind === "building") return model.floors * FLOOR_HEIGHT + (model.roof === "flat" ? 0.1 : 0.36);
  return model.shape === "wind" ? 1.8 : 0.4;
}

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

function FacilityOnMap({ facility, ground, selected }: { facility: PlacedFacility; ground: number; selected: boolean }) {
  const [cx, cz] = cellCenter(facility.x, facility.y);
  const model = facilityModel(facility.type);
  return (
    <group position={[cx, ground + (selected ? 0.12 : 0), cz]} userData={{ cell: [facility.x, facility.y] }}>
      {model.kind === "building" ? <Building model={model} /> : <FlatFacility shape={model.shape} />}
    </group>
  );
}

const PIN_COLORS = ["#e0605c", "#3f6fb8", "#d99a55", "#4f9a55"];
const PIN_OFFSET = 0.3;

// 단순한 사람 모양 주민. 말을 걸어오는 주민(active)은 폴짝 뛰고 발밑에 노란 고리가 생긴다.
function VillagerFigure({ villager, ground }: { villager: Villager3D; ground: number }) {
  const [cx, cz] = cellCenter(villager.x, villager.y);
  const look = villagerLook(villager.seat);
  const body = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (body.current) body.current.position.y = villager.active ? Math.abs(Math.sin(clock.elapsedTime * 4)) * 0.12 : 0;
  });
  const h = VILLAGER_HEIGHT;
  return (
    <group position={[cx, ground, cz]} userData={{ cell: [villager.x, villager.y] }}>
      {villager.active && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.3, 0.42, 24]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
      )}
      <group ref={body}>
        <mesh position={[-0.07, h * 0.15, 0]} castShadow>
          <boxGeometry args={[0.1, h * 0.3, 0.12]} />
          <Lambert color={look.pants} />
        </mesh>
        <mesh position={[0.07, h * 0.15, 0]} castShadow>
          <boxGeometry args={[0.1, h * 0.3, 0.12]} />
          <Lambert color={look.pants} />
        </mesh>
        <mesh position={[0, h * 0.45, 0]} castShadow>
          <boxGeometry args={[0.3, h * 0.32, 0.18]} />
          <Lambert color={look.shirt} />
        </mesh>
        <mesh position={[-0.2, h * 0.45, 0]} castShadow>
          <boxGeometry args={[0.07, h * 0.28, 0.1]} />
          <Lambert color={look.shirt} />
        </mesh>
        <mesh position={[0.2, h * 0.45, 0]} castShadow>
          <boxGeometry args={[0.07, h * 0.28, 0.1]} />
          <Lambert color={look.shirt} />
        </mesh>
        <mesh position={[0, h * 0.72, 0]} castShadow>
          <sphereGeometry args={[0.15, 16, 16]} />
          <Lambert color={look.skin} />
        </mesh>
        <mesh position={[0, h * 0.78, -0.03]} castShadow>
          <sphereGeometry args={[0.155, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <Lambert color={look.hair} />
        </mesh>
      </group>
    </group>
  );
}

function ResidentPin({ resident, ground, color }: { resident: Resident; ground: number; color: string }) {
  const [cx, cz] = cellCenter(resident.home.x, resident.home.y);
  return (
    <group position={[cx + PIN_OFFSET, ground, cz + PIN_OFFSET]} userData={{ cell: [resident.home.x, resident.home.y] }}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.7, 8]} />
        <Lambert color="#333333" />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <sphereGeometry args={[0.13, 16, 16]} />
        <Lambert color={color} />
      </mesh>
    </group>
  );
}

function OverlayPlate({ x, y, top, color, opacity }: { x: number; y: number; top: number; color: string; opacity: number }) {
  const [cx, cz] = cellCenter(x, y);
  return (
    <mesh position={[cx, top + 0.012, cz]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.96, 0.96]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

// 고른 칸, 놓을 수 있는지 보여 주는 칸, 놓기를 막은 칸의 표시: 칸 테두리 네 줄과 반투명 판.
// 건물에 가려지지 않게 깊이를 무시하고 맨 위에 그린다.
function CellFrame({
  x,
  y,
  top,
  color,
  width = 0.07,
  plate = 0,
}: {
  x: number;
  y: number;
  top: number;
  color: string;
  width?: number;
  plate?: number;
}) {
  const [cx, cz] = cellCenter(x, y);
  const y0 = top + 0.03;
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

// 화면 좌표 아래의 칸을 찾아 주고(광선), 짧게 눌렀을 때만 onTap을 부른다. 두 손가락(확대, 이동)은 무시한다.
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
function CameraLimits() {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;
  useFrame(({ camera }) => {
    if (controls) {
      const [tx, tz] = clampTarget(controls.target.x, controls.target.z);
      controls.target.set(tx, 0, tz);
    }
    camera.position.y = clampCameraY(camera.position.y);
  });
  return null;
}

// ---------- 카메라 ----------

function CameraRig({ view, nonce }: { view: CameraView; nonce: number }) {
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    // 좁은 화면에서는 지도 전체가 들어오게 뒤로 물린다.
    const k = Math.max(1, 1.5 / aspect);
    const [x, y, z] = CAMERA[view];
    camera.position.set(x * k, y * k, z * k);
    if (controls) {
      controls.target.set(0, 0, 0);
      controls.update();
    } else {
      camera.lookAt(0, 0, 0);
    }
    // 창 크기가 바뀔 때는 학생이 돌려 둔 위치를 지킨다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, nonce, camera, controls]);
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
}: Map3DProps) {
  const grid = useMemo(() => getTerrainGrid(terrainId), [terrainId]);
  const clearedKey = terrainEdits ? Object.keys(terrainEdits).join("|") : "";
  const cleared = useMemo(() => new Set(clearedKey ? clearedKey.split("|") : []), [clearedKey]);
  const isCleared = (x: number, y: number) => cleared.has(cellKey(x, y)) && (grid[y]?.[x] === "F" || grid[y]?.[x] === "M");
  const [view, setView] = useState<{ view: CameraView; nonce: number }>({ view: "start", nonce: 0 });
  const [showLanduse, setShowLanduse] = useState(defaultShowLanduse);
  const [showProblems, setShowProblems] = useState(defaultShowProblems);
  const pickRef = useRef<THREE.Group>(null);

  const groundAt = (x: number, y: number) => terrainShapeAt(grid[y][x], isCleared(x, y)).height;
  const facilityCells = new Set(facilities.map((f) => cellKey(f.x, f.y)));
  const residentGround = (r: Resident) =>
    terrainShapeAt(grid[r.home.y][r.home.x], isCleared(r.home.x, r.home.y)).height +
    (facilityCells.has(cellKey(r.home.x, r.home.y)) ? 0.05 : 0);
  const selectedFacility = selectedFacilityId ? facilities.find((f) => f.id === selectedFacilityId) : undefined;

  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const labels = useMemo<Label[]>(() => {
    const ground = (x: number, y: number) => terrainShapeAt(grid[y][x], cleared.has(cellKey(x, y))).height;
    const out: Label[] = facilities.map((f) => {
      const [cx, cz] = cellCenter(f.x, f.y);
      const info = FACILITY_BY_ID[f.type as FacilityId];
      return {
        key: `f-${f.id}`,
        at: [cx, ground(f.x, f.y) + facilityTop(f.type) + 0.25, cz],
        text: info ? `${info.emoji} ${info.name}` : "새 시설",
        tone: "facility",
      };
    });
    for (const r of residents) {
      const [cx, cz] = cellCenter(r.home.x, r.home.y);
      out.push({
        key: `r-${r.id}`,
        at: [cx + PIN_OFFSET, ground(r.home.x, r.home.y) + 1.05, cz + PIN_OFFSET],
        text: `🧑 ${r.name}${residentsWithQuestion?.has(r.id) ? " ❗" : ""}`,
        tone: "resident",
      });
    }
    const stackAt = new Map<string, number>();
    for (const s of stickers) {
      const k = cellKey(s.x, s.y);
      const n = stackAt.get(k) ?? 0;
      stackAt.set(k, n + 1);
      const [cx, cz] = cellCenter(s.x, s.y);
      out.push({ key: `s-${s.id}`, at: [cx, ground(s.x, s.y) + 0.3 + n * 0.32, cz], text: `${s.emoji} ${s.text}`, tone: "sticker" });
    }
    for (const v of villagers) {
      const [cx, cz] = cellCenter(v.x, v.y);
      out.push({
        key: `v-${v.id}`,
        at: [cx, ground(v.x, v.y) + VILLAGER_HEIGHT + 0.45, cz],
        text: v.active ? `❗ ${v.name}` : v.name,
        tone: v.active ? "alert" : "resident",
      });
    }
    return out;
  }, [facilities, residents, residentsWithQuestion, stickers, villagers, grid, cleared]);

  function goTo(v: CameraView) {
    setView((prev) => ({ view: v, nonce: prev.nonce + 1 }));
  }

  const toggleClass = (on: boolean) =>
    `border-2 border-neutral-900 px-3 py-1.5 font-bold ${on ? "bg-neutral-900 text-white" : "bg-white text-neutral-900"}`;

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows="soft"
        camera={{ position: CAMERA.start, fov: 45, near: 0.1, far: 200 }}
        dpr={[1, 2]}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            onFatal?.();
          });
        }}
      >
        <color attach="background" args={[SKY]} />
        <ambientLight intensity={1.4} />
        <directionalLight
          position={[-8, 14, 9]}
          intensity={2.2}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={12}
          shadow-camera-bottom={-12}
          shadow-bias={-0.0005}
        />

        <group ref={pickRef}>
          {grid.map((row, y) =>
            row.map((kind, x) => <TerrainCell key={cellKey(x, y)} kind={kind} x={x} y={y} cleared={isCleared(x, y)} />),
          )}

          {facilities.map((f) => (
            <FacilityOnMap key={f.id} facility={f} ground={groundAt(f.x, f.y)} selected={f.id === selectedFacilityId} />
          ))}

          {residents.map((r, i) => (
            <ResidentPin
              key={r.id}
              resident={r}
              ground={residentGround(r)}
              color={PIN_COLORS[i % PIN_COLORS.length]}
            />
          ))}

          {villagers.map((v) => (
            <VillagerFigure key={v.id} villager={v} ground={groundAt(v.x, v.y)} />
          ))}
        </group>

        {stickers.map((s) => (
          <OverlayPlate key={`st-${s.id}`} x={s.x} y={s.y} top={groundAt(s.x, s.y)} color="#facc15" opacity={0.55} />
        ))}

        {showLanduse &&
          Object.entries(landuse).map(([key, kind]) => {
            const [x, y] = key.split(",").map(Number);
            if (grid[y]?.[x] === undefined) return null;
            const { color, opacity } = parseRgba(LANDUSE_KINDS[kind].color);
            return <OverlayPlate key={`lu-${key}`} x={x} y={y} top={groundAt(x, y)} color={color} opacity={opacity} />;
          })}

        {showProblems &&
          problemCells.map((c) => (
            <OverlayPlate
              key={`pb-${c.x},${c.y}`}
              x={c.x}
              y={c.y}
              top={groundAt(c.x, c.y)}
              color="#e11d1d"
              opacity={0.6}
            />
          ))}

        {selectedCell && grid[selectedCell.y]?.[selectedCell.x] !== undefined && (
          <CellFrame x={selectedCell.x} y={selectedCell.y} top={groundAt(selectedCell.x, selectedCell.y)} color="#facc15" plate={0.3} />
        )}
        {selectedFacility && (
          <CellFrame x={selectedFacility.x} y={selectedFacility.y} top={groundAt(selectedFacility.x, selectedFacility.y)} color="#facc15" width={0.12} />
        )}
        {highlight && grid[highlight.y]?.[highlight.x] !== undefined && (
          <CellFrame
            x={highlight.x}
            y={highlight.y}
            top={groundAt(highlight.x, highlight.y)}
            color={highlight.tone === "ok" ? "#16a34a" : "#dc2626"}
            plate={0.4}
          />
        )}
        {flash && grid[flash.y]?.[flash.x] !== undefined && (
          <CellFrame x={flash.x} y={flash.y} top={groundAt(flash.x, flash.y)} color="#dc2626" width={0.14} plate={0.6} />
        )}

        <OrbitControls
          makeDefault
          enableDamping
          minDistance={MIN_DISTANCE}
          maxDistance={MAX_DISTANCE}
          maxPolarAngle={MAX_POLAR_ANGLE}
        />
        <CameraRig view={view.view} nonce={view.nonce} />
        <CameraLimits />
        <CellPicker pickRef={pickRef} onTap={onCellTap} onHover={onHoverCell} />
        <LabelProjector labels={labels} refs={labelRefs} />
      </Canvas>
      <LabelLayer labels={labels} refs={labelRefs} />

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
      </div>
    </div>
  );
}
