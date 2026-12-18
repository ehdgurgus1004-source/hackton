"use client";

// 주민 인형: 큰 머리, 몸, 팔, 다리가 있는 귀여운 모습. 옷과 머리색은 자리마다 다르다.
// 말을 거는 주민은 폴짝 뛰고 머리 위에 느낌표가 뜨고, 나머지는 숨 쉬듯 움직이거나 집 근처를 천천히 거닌다.
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { villagerLook, villagerPose, type VillagerLook } from "@/lib/model3d";

export type Villager3D = { id: string; seat: number; name: string; x: number; y: number; active: boolean };

function M({ color }: { color: string }) {
  return <meshLambertMaterial color={color} />;
}

function Hair({ look }: { look: VillagerLook }) {
  const cap = (
    <mesh position={[0, 0.8, -0.015]} rotation={[-0.3, 0, 0]} castShadow>
      <sphereGeometry args={[0.215, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.46]} />
      <M color={look.hair} />
    </mesh>
  );
  if (look.style === "long") {
    return (
      <>
        {cap}
        <mesh position={[0, 0.68, -0.1]} scale={[1, 1.3, 0.55]} castShadow>
          <sphereGeometry args={[0.2, 14, 12]} />
          <M color={look.hair} />
        </mesh>
      </>
    );
  }
  if (look.style === "bun") {
    return (
      <>
        {cap}
        <mesh position={[0, 1.0, -0.09]} castShadow>
          <sphereGeometry args={[0.085, 12, 10]} />
          <M color={look.hair} />
        </mesh>
      </>
    );
  }
  if (look.style === "cap") {
    return (
      <>
        <mesh position={[0, 0.82, -0.015]} castShadow>
          <sphereGeometry args={[0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
          <M color={look.extraColor} />
        </mesh>
        <mesh position={[0, 0.84, 0.2]} rotation={[0.1, 0, 0]} castShadow>
          <boxGeometry args={[0.2, 0.02, 0.14]} />
          <M color={look.extraColor} />
        </mesh>
        <mesh position={[0, 0.74, -0.15]} scale={[1, 0.6, 0.5]}>
          <sphereGeometry args={[0.18, 10, 8]} />
          <M color={look.hair} />
        </mesh>
      </>
    );
  }
  return cap;
}

function Extras({ look }: { look: VillagerLook }) {
  if (look.extra === "hat") {
    return (
      <group position={[0, 0.96, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.31, 0.31, 0.02, 20]} />
          <M color={look.extraColor} />
        </mesh>
        <mesh position={[0, 0.06, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.17, 0.11, 16]} />
          <M color={look.extraColor} />
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.172, 0.172, 0.03, 16]} />
          <M color="#c0563f" />
        </mesh>
      </group>
    );
  }
  if (look.extra === "bag") {
    return (
      <mesh position={[0, 0.46, -0.17]} castShadow>
        <boxGeometry args={[0.2, 0.24, 0.09]} />
        <M color={look.extraColor} />
      </mesh>
    );
  }
  if (look.extra === "scarf") {
    return (
      <mesh position={[0, 0.63, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.1, 0.035, 8, 16]} />
        <M color={look.extraColor} />
      </mesh>
    );
  }
  return null;
}

export default function VillagerFigure({
  villager,
  center,
  ground,
}: {
  villager: Villager3D;
  center: [number, number];
  ground: (wx: number, wz: number) => number;
}) {
  const look = villagerLook(villager.seat);
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const mark = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const p = villagerPose(villager.seat, villager.active, t);
    const wx = center[0] + p.dx;
    const wz = center[1] + p.dz;
    if (root.current) {
      root.current.position.set(wx, ground(wx, wz) + p.hop, wz);
      root.current.rotation.y = p.facing;
    }
    if (body.current) body.current.scale.set(1, 1 + 0.025 * p.breathe, 1);
    const swing = p.walking ? Math.sin(t * 5 + villager.seat) * 0.6 : 0;
    if (legL.current) legL.current.rotation.x = swing;
    if (legR.current) legR.current.rotation.x = -swing;
    if (armL.current) armL.current.rotation.x = -swing * 0.8;
    if (armR.current) {
      armR.current.rotation.x = villager.active ? 0 : swing * 0.8;
      armR.current.rotation.z = villager.active ? -2.4 + Math.sin(t * 8) * 0.35 : -0.12;
    }
    if (head.current) head.current.rotation.z = Math.sin(t * 1.3 + villager.seat) * 0.04 * (0.5 + p.breathe);
    if (mark.current) {
      mark.current.position.y = 1.38 + Math.sin(t * 5) * 0.06;
      mark.current.rotation.y = t * 2;
    }
  });

  const [cx, cz] = center;
  return (
    <group ref={root} position={[cx, 0, cz]} userData={{ cell: [villager.x, villager.y] }}>
      {villager.active && (
        <>
          <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.32, 0.44, 28]} />
            <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} />
          </mesh>
          <group ref={mark} position={[0, 1.38, 0]}>
            <mesh position={[0, 0.07, 0]}>
              <capsuleGeometry args={[0.035, 0.12, 4, 8]} />
              <meshBasicMaterial color="#f97316" />
            </mesh>
            <mesh position={[0, -0.07, 0]}>
              <sphereGeometry args={[0.04, 10, 8]} />
              <meshBasicMaterial color="#f97316" />
            </mesh>
          </group>
        </>
      )}

      <group ref={legL} position={[-0.075, 0.27, 0]}>
        <mesh position={[0, -0.11, 0]} castShadow>
          <capsuleGeometry args={[0.05, 0.12, 4, 8]} />
          <M color={look.pants} />
        </mesh>
        <mesh position={[0, -0.25, 0.03]} scale={[1, 0.6, 1.5]} castShadow>
          <sphereGeometry args={[0.055, 10, 8]} />
          <M color={look.shoes} />
        </mesh>
      </group>
      <group ref={legR} position={[0.075, 0.27, 0]}>
        <mesh position={[0, -0.11, 0]} castShadow>
          <capsuleGeometry args={[0.05, 0.12, 4, 8]} />
          <M color={look.pants} />
        </mesh>
        <mesh position={[0, -0.25, 0.03]} scale={[1, 0.6, 1.5]} castShadow>
          <sphereGeometry args={[0.055, 10, 8]} />
          <M color={look.shoes} />
        </mesh>
      </group>

      <group ref={body} position={[0, 0.27, 0]}>
        <group position={[0, -0.27, 0]}>
          <mesh position={[0, 0.43, 0]} castShadow>
            <capsuleGeometry args={[0.125, 0.15, 6, 12]} />
            <M color={look.shirt} />
          </mesh>
          <Extras look={look} />
          <group ref={armL} position={[-0.17, 0.52, 0]} rotation={[0, 0, 0.12]}>
            <mesh position={[0, -0.1, 0]} castShadow>
              <capsuleGeometry args={[0.04, 0.1, 4, 8]} />
              <M color={look.shirt} />
            </mesh>
            <mesh position={[0, -0.21, 0]} castShadow>
              <sphereGeometry args={[0.042, 10, 8]} />
              <M color={look.skin} />
            </mesh>
          </group>
          <group ref={armR} position={[0.17, 0.52, 0]} rotation={[0, 0, -0.12]}>
            <mesh position={[0, -0.1, 0]} castShadow>
              <capsuleGeometry args={[0.04, 0.1, 4, 8]} />
              <M color={look.shirt} />
            </mesh>
            <mesh position={[0, -0.21, 0]} castShadow>
              <sphereGeometry args={[0.042, 10, 8]} />
              <M color={look.skin} />
            </mesh>
          </group>
          <group ref={head}>
            <mesh position={[0, 0.78, 0]} castShadow>
              <sphereGeometry args={[0.2, 20, 16]} />
              <M color={look.skin} />
            </mesh>
            {[-0.075, 0.075].map((x) => (
              <mesh key={x} position={[x, 0.79, 0.178]} scale={[1, 1.25, 0.6]}>
                <sphereGeometry args={[0.026, 8, 8]} />
                <meshBasicMaterial color="#2b2118" />
              </mesh>
            ))}
            {[-0.125, 0.125].map((x) => (
              <mesh key={x} position={[x, 0.74, 0.15]} scale={[1, 0.65, 0.4]}>
                <sphereGeometry args={[0.04, 8, 8]} />
                <meshBasicMaterial color="#f59aa0" transparent opacity={0.7} />
              </mesh>
            ))}
            <mesh position={[0, 0.725, 0.185]} scale={[1.6, 0.7, 0.5]}>
              <sphereGeometry args={[0.018, 8, 6]} />
              <meshBasicMaterial color="#b4514b" />
            </mesh>
            <Hair look={look} />
          </group>
        </group>
      </group>
    </group>
  );
}
