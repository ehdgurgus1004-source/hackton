// DESIGN.md 10장 '지식 베이스'. data/knowledge의 마크다운을 서버에서 글자 그대로 읽는다.
// 검색, 벡터 DB, 파일 올리기는 만들지 않는다. 서버(라우트)에서만 부른다.
import { readFileSync } from "node:fs";
import path from "node:path";

export type KnowledgeFile = "curriculum-social.md" | "textbook-social.md" | "curriculum-home.md" | "curriculum-tech.md";

const cache = new Map<KnowledgeFile, string>();

export function readKnowledge(file: KnowledgeFile): string {
  const hit = cache.get(file);
  if (hit !== undefined) return hit;
  const text = readFileSync(path.join(process.cwd(), "data", "knowledge", file), "utf8").trim();
  cache.set(file, text);
  return text;
}

// kind에 맞는 파일(9장 공통 프롬프트, 10장 표).
export const KNOWLEDGE_BY_KIND: Record<0 | 1 | 2 | 3, KnowledgeFile[]> = {
  0: ["curriculum-social.md", "textbook-social.md"],
  1: ["curriculum-home.md"],
  2: ["curriculum-tech.md"],
  3: ["curriculum-tech.md"],
};

export function knowledgeForKind(kind: 0 | 1 | 2 | 3): string {
  return KNOWLEDGE_BY_KIND[kind].map(readKnowledge).join("\n\n");
}
