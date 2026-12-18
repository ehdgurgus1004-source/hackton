// 끌어다 놓을 때 마우스(손가락) 아래의 칸을 찾는다. 평면도는 칸마다 data-x, data-y가 있어 DOM에서 찾고,
// 3D 지도는 자기 캔버스 위일 때만 광선을 쏴서 찾는 함수를 등록한다.
import type { Cell } from "@/lib/rules";

type Resolver = (clientX: number, clientY: number) => Cell | null;

const resolvers = new Set<Resolver>();

export function registerCellResolver(resolver: Resolver): () => void {
  resolvers.add(resolver);
  return () => {
    resolvers.delete(resolver);
  };
}

export function cellAtPoint(clientX: number, clientY: number): Cell | null {
  const el = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-x][data-y]");
  if (el) return { x: Number(el.dataset.x), y: Number(el.dataset.y) };
  for (const resolve of resolvers) {
    const cell = resolve(clientX, clientY);
    if (cell) return cell;
  }
  return null;
}
