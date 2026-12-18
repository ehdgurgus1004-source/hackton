"use client";

// 부드러운 땅, 물결 치는 강, 나무·풀·꽃 무리, 하늘. 같은 모양은 InstancedMesh로 한꺼번에 그린다.
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergePlain } from "@/components/map/geoBuilder";
import {
  buildTerrainMesh,
  buildWaterMesh,
  hash2,
  waveSlope,
  waveY,
  worldCellOf,
  type Decor,
  type HeightField,
  type MeshArrays,
  type Scatter,
} from "@/lib/model3d";

export const SKY_HORIZON = "#dcefff";
const SKY_TOP = "#8fc4f2";

// lib가 돌려 준 sRGB 색 정점을 three의 선형 색으로 바꿔 geometry에 담는다.
function toGeometry(m: MeshArrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const colors = new Float32Array(m.colors.length);
  const c = new THREE.Color();
  for (let i = 0; i < colors.length; i += 3) {
    c.setRGB(m.colors[i], m.colors[i + 1], m.colors[i + 2], THREE.SRGBColorSpace);
    colors[i] = c.r;
    colors[i + 1] = c.g;
    colors[i + 2] = c.b;
  }
  g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  return g;
}

export function Terrain({ hf }: { hf: HeightField }) {
  const geometry = useMemo(() => {
    const g = toGeometry(buildTerrainMesh(hf));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }, [hf]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  // 땅은 한 덩어리라 누른 점에서 칸을 계산한다(Map3D의 칸 고르기가 읽는다).
  const userData = useMemo(() => ({ cellOf: (p: THREE.Vector3) => worldCellOf(p.x, p.z, hf.w, hf.h) }), [hf.w, hf.h]);
  return (
    <mesh geometry={geometry} userData={userData} castShadow receiveShadow>
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

export function Water({ hf }: { hf: HeightField }) {
  const data = useMemo(() => buildWaterMesh(hf), [hf]);
  const geometry = useMemo(() => {
    if (!data) return null;
    const g = toGeometry(data);
    const normals = new Float32Array(data.count * 3);
    for (let i = 0; i < data.count; i++) normals[i * 3 + 1] = 1;
    g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    return g;
  }, [data]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  const last = useRef(-1);
  useFrame(({ clock }) => {
    if (!data || !geometry) return;
    const t = clock.elapsedTime;
    // 태블릿에서도 가볍게: 물결은 1초에 30번까지만 새로 계산한다.
    const step = Math.floor(t * 30);
    if (step === last.current) return;
    last.current = step;
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const nor = geometry.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < data.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const [dx, dz] = waveSlope(x, z, t);
      const len = Math.hypot(dx, 1, dz);
      pos.setY(i, waveY(x, z, t));
      nor.setXYZ(i, -dx / len, 1 / len, -dz / len);
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  });
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} frustumCulled={false} renderOrder={1}>
      <meshStandardMaterial vertexColors transparent opacity={0.74} roughness={0.22} metalness={0.05} depthWrite={false} />
    </mesh>
  );
}

// ---------- 인스턴스 무리 ----------

function Instances({
  geometry,
  specs,
  color,
  lift = 0,
  cast = false,
}: {
  geometry: THREE.BufferGeometry;
  specs: Scatter[];
  color: (s: Scatter, out: THREE.Color) => THREE.Color;
  lift?: number;
  cast?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    specs.forEach((s, i) => {
      dummy.position.set(s.x, s.y + lift, s.z);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color(s, c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [specs, color, lift]);
  if (specs.length === 0) return null;
  return (
    <instancedMesh key={specs.length} ref={ref} args={[geometry, undefined, specs.length]} frustumCulled={false} castShadow={cast}>
      <meshLambertMaterial />
    </instancedMesh>
  );
}

const lerpColor = (a: string, b: string) => {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return (t: number, out: THREE.Color) => out.copy(ca).lerp(cb, t);
};

const CONIFER_COLOR = lerpColor("#2d6a3e", "#4a8a4e");
const BROAD_GREEN = lerpColor("#5f9e43", "#93b84c");
const BROAD_AUTUMN = new THREE.Color("#d39a3a");
const TUFT_COLOR = lerpColor("#6fa04c", "#a4c466");
const FLOWER_COLORS = ["#f6d44a", "#f58fb0", "#ffffff", "#c79bf0", "#ff9a5a"].map((c) => new THREE.Color(c));
const ROW_COLORS = [new THREE.Color("#5d9a3f"), new THREE.Color("#8a6238")];

const COLORS = {
  conifer: (s: Scatter, o: THREE.Color) => CONIFER_COLOR(s.tint, o),
  broad: (s: Scatter, o: THREE.Color) => (hash2(Math.floor(s.x * 97), Math.floor(s.z * 97), 9) > 0.93 ? o.copy(BROAD_AUTUMN) : BROAD_GREEN(s.tint, o)),
  trunk: (_s: Scatter, o: THREE.Color) => o.set("#7a5230"),
  tuft: (s: Scatter, o: THREE.Color) => TUFT_COLOR(s.tint, o),
  flower: (s: Scatter, o: THREE.Color) => o.copy(FLOWER_COLORS[Math.floor(s.tint * FLOWER_COLORS.length) % FLOWER_COLORS.length]),
  row: (s: Scatter, o: THREE.Color) => o.copy(ROW_COLORS[s.tint]),
};

export function DecorLayer({ decor }: { decor: Decor }) {
  const g = useMemo(() => {
    const trunk = new THREE.CylinderGeometry(0.03, 0.045, 0.3, 6);
    trunk.translate(0, 0.15, 0);
    const cone = (r: number, h: number, y: number) => {
      const c = new THREE.ConeGeometry(r, h, 7);
      c.translate(0, y, 0);
      return c;
    };
    const blob = (r: number) => new THREE.IcosahedronGeometry(r, 1);
    return {
      trunk,
      conifer: mergePlain([{ geometry: cone(0.2, 0.32, 0.3) }, { geometry: cone(0.15, 0.28, 0.46) }, { geometry: cone(0.1, 0.24, 0.62) }]),
      broad: mergePlain([
        { geometry: blob(0.2), at: [0, 0.4, 0], scale: [1, 0.9, 1] },
        { geometry: blob(0.14), at: [0.12, 0.5, 0.05] },
        { geometry: blob(0.13), at: [-0.12, 0.47, -0.07] },
      ]),
      tuft: new THREE.ConeGeometry(0.035, 0.15, 3),
      flower: new THREE.IcosahedronGeometry(0.035, 0),
      row: new THREE.BoxGeometry(0.86, 0.05, 0.07),
    };
  }, []);
  useEffect(() => () => Object.values(g).forEach((x) => x.dispose()), [g]);

  const trees = useMemo(() => [...decor.conifers, ...decor.broadleaves], [decor]);
  return (
    <group>
      <Instances geometry={g.trunk} specs={trees} color={COLORS.trunk} cast />
      <Instances geometry={g.conifer} specs={decor.conifers} color={COLORS.conifer} cast />
      <Instances geometry={g.broad} specs={decor.broadleaves} color={COLORS.broad} cast />
      <Instances geometry={g.tuft} specs={decor.tufts} color={COLORS.tuft} lift={0.07} />
      <Instances geometry={g.flower} specs={decor.flowers} color={COLORS.flower} lift={0.1} />
      <Instances geometry={g.row} specs={decor.rows} color={COLORS.row} lift={0.02} />
    </group>
  );
}

// ---------- 하늘 ----------

export function Sky() {
  const geometry = useMemo(() => {
    const g = new THREE.SphereGeometry(400, 24, 16);
    const top = new THREE.Color(SKY_TOP);
    const horizon = new THREE.Color(SKY_HORIZON);
    const pos = g.getAttribute("position");
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, pos.getY(i) / 260));
      c.copy(horizon).lerp(top, t);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} renderOrder={-1}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} />
    </mesh>
  );
}

export function Clouds({ span }: { span: number }) {
  const group = useRef<THREE.Group>(null);
  const puff = useMemo(() => new THREE.SphereGeometry(1, 10, 8), []);
  const clouds = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => ({
        x: (hash2(i, 1, 40) - 0.5) * span * 2.2,
        z: (hash2(i, 2, 40) - 0.5) * span * 1.6,
        y: span * (0.9 + hash2(i, 3, 40) * 0.5),
        s: span * (0.12 + hash2(i, 4, 40) * 0.08),
      })),
    [span],
  );
  const limit = span * 1.2;
  useFrame((_, delta) => {
    group.current?.children.forEach((c, i) => {
      c.position.x += delta * (0.25 + i * 0.05);
      if (c.position.x > limit) c.position.x = -limit;
    });
  });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]}>
          {[
            [0, 0, 0, 1],
            [1.0, -0.1, 0.2, 0.75],
            [-1.0, -0.15, -0.1, 0.7],
          ].map(([dx, dy, dz, k], j) => (
            <mesh key={j} geometry={puff} position={[dx * c.s, dy * c.s, dz * c.s]} scale={[c.s * k * 1.4, c.s * k * 0.6, c.s * k]}>
              <meshBasicMaterial color="#ffffff" transparent opacity={0.85} fog={false} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
