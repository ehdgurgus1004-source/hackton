"use client";

// 시설의 3D 모양. 시설 하나는 색 정점이 있는 하나의 지오메트리라 그리기 한 번으로 끝난다.
// 지붕, 창, 문, 굴뚝이 있는 따뜻한 모양이고, 모양 자료는 lib/model3d.ts(facilities-extra.json)에서 온다.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { GeoBuilder } from "@/components/map/geoBuilder";
import { FLOOR_HEIGHT, WINDOW_COLOR, facilityModel, type BuildingModel, type FlatKind } from "@/lib/model3d";

const WALL = 0.75;
const HALF = WALL / 2;
const FOUNDATION = "#8d8575";

export function facilityTop(type: string): number {
  const model = facilityModel(type);
  if (model.kind === "building") return model.floors * FLOOR_HEIGHT + (model.roof === "flat" ? 0.2 : 0.4);
  return model.shape === "wind" ? 1.8 : model.shape === "trees" ? 0.7 : 0.5;
}

function darker(hex: string, k = 0.8): string {
  return `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
}

function windowAt(b: GeoBuilder, face: "s" | "n" | "e" | "w", along: number, cy: number) {
  const d = HALF + 0.004;
  const ns = face === "s" || face === "n";
  const frame: [number, number, number] = ns ? [0.2, 0.22, 0.014] : [0.014, 0.22, 0.2];
  const glass: [number, number, number] = ns ? [0.15, 0.17, 0.02] : [0.02, 0.17, 0.15];
  const sill: [number, number, number] = ns ? [0.23, 0.025, 0.05] : [0.05, 0.025, 0.23];
  const at = (a: number, y: number, o = 0): [number, number, number] => {
    if (face === "s") return [a, y, d + o];
    if (face === "n") return [a, y, -d - o];
    if (face === "e") return [d + o, y, a];
    return [-d - o, y, a];
  };
  b.box(frame, at(along, cy), "#f7f1e3");
  b.box(glass, at(along, cy, 0.004), WINDOW_COLOR);
  b.box(sill, at(along, cy - 0.125, 0.01), "#d9cfb8");
}

function buildBuilding(model: BuildingModel): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const height = model.floors * FLOOR_HEIGHT;
  b.box([0.86, 0.5, 0.86], [0, -0.25, 0], FOUNDATION);
  b.box([0.8, 0.08, 0.8], [0, 0.04, 0], "#b9ae98");
  b.box([WALL, height, WALL], [0, height / 2, 0], model.wall);

  // 문: 남쪽 벽 가운데
  b.box([0.19, 0.31, 0.02], [0, 0.235, HALF + 0.004], "#f4ecd8");
  b.box([0.15, 0.27, 0.03], [0, 0.215, HALF + 0.012], "#8a5a3c");
  b.box([0.025, 0.025, 0.02], [0.045, 0.22, HALF + 0.03], "#e8c15a");
  b.box([0.3, 0.025, 0.14], [0, 0.07, HALF + 0.09], "#cfc6b0");

  for (let f = 0; f < model.floors; f++) {
    const cy = f * FLOOR_HEIGHT + FLOOR_HEIGHT * 0.58;
    if (model.glass) {
      const frame = model.detail?.kind === "frame" ? model.detail.color : "#ffffff";
      b.box([WALL + 0.02, 0.05, WALL + 0.02], [0, (f + 1) * FLOOR_HEIGHT - 0.02, 0], frame);
      for (const x of [-0.25, 0, 0.25]) {
        b.box([0.02, FLOOR_HEIGHT - 0.1, WALL + 0.02], [x, cy, 0], frame);
        b.box([WALL + 0.02, FLOOR_HEIGHT - 0.1, 0.02], [0, cy, x], frame);
      }
      continue;
    }
    for (const a of f === 0 ? [-0.25, 0.25] : [-0.2, 0.2]) windowAt(b, "s", a, cy);
    for (const a of [-0.18, 0.18]) {
      windowAt(b, "n", a, cy);
      windowAt(b, "e", a, cy);
      windowAt(b, "w", a, cy);
    }
  }

  if (model.detail?.kind === "band") b.box([WALL + 0.02, 0.1, WALL + 0.02], [0, height - 0.08, 0], model.detail.color);
  if (model.detail?.kind === "awning") {
    b.box([WALL * 0.9, 0.03, 0.2], [0, 0.46, HALF + 0.1], model.detail.color, [0.35, 0, 0]);
    for (let i = -2; i <= 2; i += 2) b.box([0.06, 0.03, 0.2], [i * 0.15, 0.462, HALF + 0.1], "#ffffff", [0.35, 0, 0]);
  }

  if (model.roof === "gable") {
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0);
    s.lineTo(0.5, 0);
    s.lineTo(0, 0.36);
    s.lineTo(-0.5, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.92, bevelEnabled: false });
    g.translate(0, 0, -0.46);
    b.shape(g, [0, height, 0], model.roofColor);
    g.dispose();
    b.box([0.05, 0.035, 0.96], [0, height + 0.36, 0], darker(model.roofColor));
    b.box([0.1, 0.3, 0.1], [0.2, height + 0.24, -0.15], "#9a4a3a");
    b.box([0.13, 0.03, 0.13], [0.2, height + 0.4, -0.15], "#6b3a30");
  } else if (model.roof === "round") {
    b.shape(new THREE.CylinderGeometry(HALF + 0.03, HALF + 0.03, WALL + 0.08, 20, 1, false, 0, Math.PI), [0, height, 0], model.roofColor, [0, 0, Math.PI / 2]);
    b.box([WALL + 0.08, 0.02, WALL + 0.06], [0, height, 0], darker(model.roofColor, 0.7));
  } else {
    const rail = "#bdb6a3";
    b.box([WALL + 0.04, 0.05, WALL + 0.04], [0, height + 0.025, 0], model.roofColor);
    b.box([WALL + 0.04, 0.08, 0.04], [0, height + 0.09, HALF], rail);
    b.box([WALL + 0.04, 0.08, 0.04], [0, height + 0.09, -HALF], rail);
    b.box([0.04, 0.08, WALL + 0.04], [HALF, height + 0.09, 0], rail);
    b.box([0.04, 0.08, WALL + 0.04], [-HALF, height + 0.09, 0], rail);
    b.box([0.2, 0.13, 0.2], [0.18, height + 0.115, -0.15], "#d9d2c0");
    b.box([0.22, 0.02, 0.22], [0.18, height + 0.19, -0.15], "#a8a08c");
  }
  return b.build();
}

const buildingCache = new Map<string, THREE.BufferGeometry>();

function conifer(b: GeoBuilder, x: number, z: number, s: number) {
  b.shape(new THREE.CylinderGeometry(0.02 * s, 0.03 * s, 0.14 * s, 6), [x, 0.07 * s, z], "#7a5230");
  b.shape(new THREE.ConeGeometry(0.13 * s, 0.2 * s, 7), [x, 0.2 * s, z], "#2f6a3c");
  b.shape(new THREE.ConeGeometry(0.1 * s, 0.18 * s, 7), [x, 0.32 * s, z], "#3a7d46");
}

function buildFlat(shape: FlatKind): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const grassBase = () => b.box([0.98, 0.5, 0.98], [0, -0.25, 0], "#86b46c");
  const stoneBase = () => b.box([0.98, 0.5, 0.98], [0, -0.25, 0], FOUNDATION);
  switch (shape) {
    case "road":
      stoneBase();
      b.box([0.98, 0.04, 0.98], [0, 0.02, 0], "#4f4f54");
      for (const z of [-0.3, 0.3]) b.box([0.05, 0.006, 0.22], [0, 0.043, z], "#f2eddc");
      break;
    case "light":
      stoneBase();
      b.box([0.98, 0.04, 0.98], [0, 0.02, 0], "#c9c6bd");
      b.box([0.03, 0.55, 0.03], [0.3, 0.3, 0.3], "#4a4a4a");
      b.shape(new THREE.SphereGeometry(0.06, 10, 8), [0.3, 0.6, 0.3], "#ffe9a6");
      b.box([0.1, 0.02, 0.1], [0.3, 0.57, 0.3], "#4a4a4a");
      break;
    case "bike":
      stoneBase();
      b.box([0.98, 0.04, 0.98], [0, 0.02, 0], "#c9c6bd");
      b.box([0.98, 0.045, 0.2], [0, 0.025, 0], "#3fa34d");
      b.box([0.98, 0.047, 0.02], [0, 0.026, 0], "#ffffff");
      break;
    case "levee":
      b.box([0.98, 0.5, 0.5], [0, -0.25, 0], "#8e4a38");
      b.box([0.98, 0.28, 0.5], [0, 0.14, 0], "#a9553f");
      b.box([0.98, 0.04, 0.3], [0, 0.3, 0], "#7fb069");
      break;
    case "pool":
      stoneBase();
      b.box([0.92, 0.08, 0.92], [0, 0.04, 0], "#c9c6bd");
      b.box([0.72, 0.085, 0.72], [0, 0.045, 0], "#4fa3e0");
      b.box([0.72, 0.01, 0.02], [0, 0.09, 0.2], "#ffffff");
      break;
    case "trees":
      grassBase();
      b.box([0.94, 0.04, 0.94], [0, 0.02, 0], "#7fb069");
      for (const [x, z, s] of [
        [-0.25, -0.22, 1.1],
        [0.24, -0.2, 0.9],
        [-0.2, 0.24, 1],
        [0.22, 0.22, 1.2],
        [0, 0, 1.3],
      ] as const)
        conifer(b, x, z, s * 1.4);
      break;
    case "dock":
      b.box([0.8, 0.05, 0.5], [0, 0.08, 0], "#b08a5e");
      for (const x of [-0.3, -0.1, 0.1, 0.3]) b.box([0.02, 0.052, 0.5], [x, 0.082, 0], "#8a6a46");
      for (const x of [-0.34, 0.34]) for (const z of [-0.2, 0.2]) b.box([0.06, 0.5, 0.06], [x, -0.15, z], "#6b5a45");
      break;
    case "bus_stop":
      stoneBase();
      b.box([0.9, 0.04, 0.9], [0, 0.02, 0], "#a9a9a9");
      b.box([0.04, 0.36, 0.04], [-0.25, 0.2, -0.15], "#555555");
      b.box([0.04, 0.36, 0.04], [0.25, 0.2, -0.15], "#555555");
      b.box([0.65, 0.04, 0.34], [0, 0.4, -0.08], "#3f6fb8");
      b.box([0.5, 0.05, 0.12], [0, 0.14, -0.2], "#8a6a46");
      b.box([0.03, 0.4, 0.03], [0.38, 0.22, 0.25], "#555555");
      b.box([0.16, 0.1, 0.02], [0.38, 0.46, 0.25], "#3f6fb8");
      break;
    case "solar":
      grassBase();
      b.box([0.94, 0.04, 0.94], [0, 0.02, 0], "#7fb069");
      for (const [x, z] of [
        [-0.22, -0.2],
        [0.22, -0.2],
        [-0.22, 0.2],
        [0.22, 0.2],
      ] as const) {
        b.box([0.36, 0.03, 0.3], [x, 0.16, z], "#23305e", [0.5, 0, 0]);
        b.box([0.34, 0.032, 0.02], [x, 0.16, z], "#8ca4d9", [0.5, 0, 0]);
        b.box([0.03, 0.12, 0.03], [x, 0.08, z + 0.03], "#8a8a8a");
      }
      break;
    case "wind":
      grassBase();
      b.box([0.9, 0.03, 0.9], [0, 0.015, 0], "#7fb069");
      b.shape(new THREE.CylinderGeometry(0.03, 0.055, 1.5, 10), [0, 0.75, 0], "#ffffff");
      b.shape(new THREE.SphereGeometry(0.07, 10, 8), [0, 1.5, 0.05], "#ffffff");
      break;
  }
  return b.build();
}

const flatCache = new Map<FlatKind, THREE.BufferGeometry>();

// 물 위 다리 한 칸. x 방향으로 건너는 모양이고(z 방향은 돌려서 쓴다), 이웃 칸과 상판·난간이 이어진다.
// 가운데 교각은 물 바닥까지 내려가고, 땅에 닿는 끝에는 교대(받침 벽)를 둔다.
function buildBridge(startEnd: boolean, endEnd: boolean): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const concrete = "#cfc8b6";
  const darkConcrete = "#a39b88";
  b.box([1.0, 0.08, 0.84], [0, 0, 0], concrete);
  b.box([1.0, 0.012, 0.64], [0, 0.044, 0], "#4f4f54");
  for (const x of [-0.25, 0.25]) b.box([0.2, 0.004, 0.04], [x, 0.052, 0], "#f2eddc");
  b.box([1.0, 0.07, 0.56], [0, -0.075, 0], darkConcrete);
  for (const z of [-0.39, 0.39]) {
    b.box([1.0, 0.06, 0.06], [0, 0.07, z], concrete);
    for (const x of [-0.25, 0.25]) b.box([0.04, 0.18, 0.04], [x, 0.16, z], "#e9e4d6");
    b.box([1.0, 0.035, 0.05], [0, 0.25, z], "#d9534f");
    b.box([1.0, 0.02, 0.025], [0, 0.17, z], "#e9e4d6");
  }
  b.box([0.16, 0.07, 0.8], [0, -0.14, 0], darkConcrete);
  for (const z of [-0.24, 0.24]) b.shape(new THREE.CylinderGeometry(0.065, 0.08, 1.0, 10), [0, -0.66, z], concrete);
  if (startEnd) b.box([0.1, 0.8, 0.84], [-0.46, -0.44, 0], darkConcrete);
  if (endEnd) b.box([0.1, 0.8, 0.84], [0.46, -0.44, 0], darkConcrete);
  return b.build();
}

const bridgeCache = new Map<string, THREE.BufferGeometry>();

export function BridgeDeck({ axis, ends }: { axis: "x" | "z"; ends: [boolean, boolean] }) {
  // z 방향(남북)은 y축으로 -90도 돌린다: 모양의 -x 끝이 -z(북) 끝이 된다.
  const key = `${ends[0] ? 1 : 0}${ends[1] ? 1 : 0}`;
  const geometry = useMemo(() => {
    let g = bridgeCache.get(key);
    if (!g) {
      g = buildBridge(ends[0], ends[1]);
      bridgeCache.set(key, g);
    }
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <mesh geometry={geometry} rotation={[0, axis === "z" ? -Math.PI / 2 : 0, 0]} castShadow receiveShadow>
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

function WindTurbineBlades() {
  const blades = useRef<THREE.Group>(null);
  const bladeGeo = useMemo(() => new THREE.BoxGeometry(0.06, 0.6, 0.02), []);
  useFrame((_, delta) => {
    if (blades.current) blades.current.rotation.z += delta * 0.8;
  });
  return (
    <group ref={blades} position={[0, 1.5, 0.14]}>
      {[0, 1, 2].map((i) => (
        <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]}>
          <mesh geometry={bladeGeo} position={[0, 0.32, 0]} castShadow>
            <meshLambertMaterial color="#f4f4f4" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Building({ model }: { model: BuildingModel }) {
  const key = JSON.stringify(model);
  const geometry = useMemo(() => {
    let g = buildingCache.get(key);
    if (!g) {
      g = buildBuilding(model);
      buildingCache.set(key, g);
    }
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshLambertMaterial vertexColors side={model.roof === "round" ? THREE.DoubleSide : THREE.FrontSide} />
    </mesh>
  );
}

export function FlatFacility({ shape }: { shape: FlatKind }) {
  const geometry = useMemo(() => {
    let g = flatCache.get(shape);
    if (!g) {
      g = buildFlat(shape);
      flatCache.set(shape, g);
    }
    return g;
  }, [shape]);
  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      {shape === "wind" && <WindTurbineBlades />}
    </group>
  );
}
