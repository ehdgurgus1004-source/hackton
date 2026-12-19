"use client";

// 말을 걸지 않는 행인. 길과 평지를 천천히 걷는다. 누르기·말 걸기 대상이 아니다(포인터 이벤트 무시).
// 사람 모양은 3개의 InstancedMesh(다리, 몸, 머리)로 그리고, 이동은 useFrame 한 곳에서 한다.
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { buildWalkable, spawnWalkers, stepWalker, type Walker } from "@/lib/walkers";
import type { HeightField } from "@/lib/model3d";

type Props = {
  hf: HeightField;
  blocked: ReadonlySet<string>;
  // 물 위 다리 칸처럼 땅 종류와 상관없이 걸을 수 있는 칸
  open?: ReadonlySet<string>;
  count: number;
  ground: (wx: number, wz: number) => number;
};

const SHIRTS = ["#e4572e", "#3a86c8", "#f2b134", "#4caf7a", "#9b5de5", "#ef8fb0", "#f4f1ea", "#2f4858"];
const PANTS = ["#33415c", "#4a4e69", "#6b705c", "#5c4033", "#2b2d42"];
const SKINS = ["#f1c9a5", "#e0a982", "#c68b62", "#f6d7b9"];
// 아이, 어른, 노인 키 차이
const SCALES = [0.62, 0.78, 0.92, 1, 1.05, 0.9];

const noPick = () => null;

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export default function Walkers({ hf, blocked, open, count, ground }: Props) {
  const legs = useRef<THREE.InstancedMesh>(null);
  const body = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const reduced = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduced.current = mq.matches;
    const on = () => reduced.current = mq.matches;
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const walkable = useMemo(() => buildWalkable(hf.kinds, hf.cleared, blocked, open), [hf, blocked, open]);
  const n = Math.max(0, Math.floor(count));
  const walkers = useMemo<Walker[]>(() => spawnWalkers(n, walkable, hf.w, hf.h, seeded(7919)), [n, walkable, hf.w, hf.h]);
  const rand = useMemo(() => seeded(104729), []);
  const looks = useMemo(() => {
    const r = seeded(31337);
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
    return walkers.map(() => ({
      shirt: new THREE.Color(pick(SHIRTS)),
      pants: new THREE.Color(pick(PANTS)),
      skin: new THREE.Color(pick(SKINS)),
      scale: pick(SCALES),
    }));
  }, [walkers]);

  useLayoutEffect(() => {
    looks.forEach((l, i) => {
      legs.current?.setColorAt(i, l.pants);
      body.current?.setColorAt(i, l.shirt);
      head.current?.setColorAt(i, l.skin);
    });
    for (const m of [legs.current, body.current, head.current]) {
      if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }, [looks]);

  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), []);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    const { m, q, p, s, up } = tmp;
    walkers.forEach((wk, i) => {
      if (!reduced.current) stepWalker(wk, dt, walkable, hf.w, hf.h, rand);
      const moving = !reduced.current && (wk.tx !== wk.x || wk.tz !== wk.z);
      const bob = moving ? Math.abs(Math.sin(t * 6 * wk.speed + i)) * 0.03 : 0;
      const sc = looks[i].scale;
      const y = ground(wk.x, wk.z) + bob;
      q.setFromAxisAngle(up, Math.atan2(wk.tx - wk.x || 0, wk.tz - wk.z || 0));
      const parts: [THREE.InstancedMesh | null, number][] = [
        [legs.current, 0.11],
        [body.current, 0.3],
        [head.current, 0.56],
      ];
      for (const [mesh, py] of parts) {
        if (!mesh) continue;
        p.set(wk.x, y + py * sc, wk.z);
        s.set(sc, sc, sc);
        m.compose(p, q, s);
        mesh.setMatrixAt(i, m);
      }
    });
    for (const mesh of [legs.current, body.current, head.current]) {
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
    }
  });

  if (n === 0 || walkers.length === 0) return null;
  const key = walkers.length;
  return (
    <group>
      <instancedMesh key={`l${key}`} ref={legs} args={[undefined, undefined, key]} raycast={noPick} castShadow frustumCulled={false}>
        <boxGeometry args={[0.16, 0.22, 0.1]} />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh key={`b${key}`} ref={body} args={[undefined, undefined, key]} raycast={noPick} castShadow frustumCulled={false}>
        <cylinderGeometry args={[0.09, 0.12, 0.3, 8]} />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh key={`h${key}`} ref={head} args={[undefined, undefined, key]} raycast={noPick} castShadow frustumCulled={false}>
        <sphereGeometry args={[0.1, 10, 8]} />
        <meshLambertMaterial />
      </instancedMesh>
    </group>
  );
}
