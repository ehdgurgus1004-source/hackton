// 여러 도형을 색 정점이 있는 하나의 지오메트리로 합친다. 시설 하나가 그리기 한 번으로 끝난다.
import * as THREE from "three";

export class GeoBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];

  add(geometry: THREE.BufferGeometry, color: string, matrix?: THREE.Matrix4): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (matrix) g.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(c.r, c.g, c.b);
    }
    g.dispose();
    return this;
  }

  box(size: [number, number, number], at: [number, number, number], color: string, rot: [number, number, number] = [0, 0, 0]): this {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(1, 1, 1),
    );
    return this.add(new THREE.BoxGeometry(...size), color, m);
  }

  // 임의의 도형을 옮기고 돌려서 넣는다.
  shape(geometry: THREE.BufferGeometry, at: [number, number, number], color: string, rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): this {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale),
    );
    return this.add(geometry, color, m);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// 여러 도형을 색 없이 하나로 합친다(InstancedMesh용: 색은 인스턴스마다 준다).
export function mergePlain(parts: { geometry: THREE.BufferGeometry; at?: [number, number, number]; scale?: [number, number, number] }[]): THREE.BufferGeometry {
  const b = new GeoBuilder();
  for (const p of parts) b.shape(p.geometry, p.at ?? [0, 0, 0], "#ffffff", [0, 0, 0], p.scale);
  const g = b.build();
  g.deleteAttribute("color");
  return g;
}
