"use client";

// DESIGN.md 8장 '3D 둘러보기'. 완성된 지도를 상자와 단순한 도형으로 세워 돌려 보는 보기 전용 화면.
// 놓기, 옮기기, 규칙 검사는 하지 않는다. 모델 파일은 쓰지 않는다.
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { FACILITY_BY_ID, type FacilityId } from "@/data/facilities";
import type { Resident } from "@/data/residents";
import type { TerrainId } from "@/data/terrains";
import { LANDUSE_KINDS, MAP_HEIGHT, MAP_WIDTH, getTerrainGrid, type CellKind } from "@/lib/map";
import {
  FLOOR_HEIGHT,
  WINDOW_COLOR,
  facilityModel,
  terrainShape,
  type BuildingModel,
  type FlatKind,
} from "@/lib/model3d";
import { cellKey, type Landuse, type PlacedFacility } from "@/lib/rules";

export type Map3DProps = {
  terrainId: TerrainId;
  facilities: PlacedFacility[];
  landuse: Landuse;
  residents: Resident[];
  problemCells: { x: number; y: number }[];
};

type CameraView = "start" | "top" | "south";

const CAMERA: Record<CameraView, [number, number, number]> = {
  start: [9, 11, 13],
  top: [0, 20, 0.01],
  south: [0, 5, 15],
};

const SKY = "#dcefff";
const WALL_SIZE = 0.75;

// 칸 (x, y)의 가운데. 왼쪽 위 (0,0)이 북서쪽, y가 커지면 남쪽(+z)이다.
function cellCenter(x: number, y: number): [number, number] {
  return [x - MAP_WIDTH / 2 + 0.5, y - MAP_HEIGHT / 2 + 0.5];
}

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

function TerrainCell({ kind, x, y }: { kind: CellKind; x: number; y: number }) {
  const { height, color } = terrainShape(kind);
  const [cx, cz] = cellCenter(x, y);
  if (kind === "M") {
    // 위가 좁은 사각뿔: 4각 원기둥을 45도 돌려 칸에 맞춘다.
    return (
      <mesh position={[cx, height / 2, cz]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.16, Math.SQRT1_2, height, 4]} />
        <Lambert color={color} flatShading />
      </mesh>
    );
  }
  return (
    <group>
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
type Label = { key: string; at: [number, number, number]; text: string; tone: "facility" | "resident" };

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
          className={
            l.tone === "resident"
              ? "whitespace-nowrap rounded-full bg-neutral-900 px-1.5 text-xs font-bold text-white"
              : "whitespace-nowrap rounded border border-neutral-800 bg-white/90 px-1 text-xs font-bold text-neutral-900"
          }
        >
          {l.text}
        </span>
      ))}
    </div>
  );
}

function FacilityOnMap({ facility, ground }: { facility: PlacedFacility; ground: number }) {
  const [cx, cz] = cellCenter(facility.x, facility.y);
  const model = facilityModel(facility.type);
  return (
    <group position={[cx, ground, cz]}>
      {model.kind === "building" ? <Building model={model} /> : <FlatFacility shape={model.shape} />}
    </group>
  );
}

const PIN_COLORS = ["#e0605c", "#3f6fb8", "#d99a55", "#4f9a55"];
const PIN_OFFSET = 0.3;

function ResidentPin({ resident, ground, color }: { resident: Resident; ground: number; color: string }) {
  const [cx, cz] = cellCenter(resident.home.x, resident.home.y);
  return (
    <group position={[cx + PIN_OFFSET, ground, cz + PIN_OFFSET]}>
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

export default function Map3D({ terrainId, facilities, landuse, residents, problemCells }: Map3DProps) {
  const grid = useMemo(() => getTerrainGrid(terrainId), [terrainId]);
  const [view, setView] = useState<{ view: CameraView; nonce: number }>({ view: "start", nonce: 0 });
  const [showLanduse, setShowLanduse] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  const groundAt = (x: number, y: number) => terrainShape(grid[y][x]).height;
  const facilityCells = new Set(facilities.map((f) => cellKey(f.x, f.y)));
  const residentGround = (r: Resident) =>
    terrainShape(grid[r.home.y][r.home.x]).height + (facilityCells.has(cellKey(r.home.x, r.home.y)) ? 0.05 : 0);

  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const labels = useMemo<Label[]>(() => {
    const ground = (x: number, y: number) => terrainShape(grid[y][x]).height;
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
        text: `🧑 ${r.name}`,
        tone: "resident",
      });
    }
    return out;
  }, [facilities, residents, grid]);

  function goTo(v: CameraView) {
    setView((prev) => ({ view: v, nonce: prev.nonce + 1 }));
  }

  const toggleClass = (on: boolean) =>
    `border-2 border-neutral-900 px-3 py-1.5 font-bold ${on ? "bg-neutral-900 text-white" : "bg-white text-neutral-900"}`;

  return (
    <div className="relative h-full w-full">
      <Canvas shadows="soft" camera={{ position: CAMERA.start, fov: 45, near: 0.1, far: 200 }} dpr={[1, 2]}>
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

        {grid.map((row, y) => row.map((kind, x) => <TerrainCell key={cellKey(x, y)} kind={kind} x={x} y={y} />))}

        {facilities.map((f) => (
          <FacilityOnMap key={f.id} facility={f} ground={groundAt(f.x, f.y)} />
        ))}

        {residents.map((r, i) => (
          <ResidentPin
            key={r.id}
            resident={r}
            ground={residentGround(r)}
            color={PIN_COLORS[i % PIN_COLORS.length]}
          />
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

        <OrbitControls
          makeDefault
          enableDamping
          minDistance={4}
          maxDistance={50}
          maxPolarAngle={(80 * Math.PI) / 180}
        />
        <CameraRig view={view.view} nonce={view.nonce} />
        <LabelProjector labels={labels} refs={labelRefs} />
      </Canvas>
      <LabelLayer labels={labels} refs={labelRefs} />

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
