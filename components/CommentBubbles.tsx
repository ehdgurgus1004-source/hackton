"use client";

// 교사 말풍선(DESIGN.md 12장 코멘트). 누르면 읽음으로 바뀌고 사라진다.
import { useCallback, useSyncExternalStore } from "react";
import { markCommentRead, readComments, subscribeGroupState, type StudentLogin, type TeacherComment } from "@/lib/store";

const EMPTY: TeacherComment[] = [];
const getServerSnapshot = () => EMPTY;

export function cellWords(x: number, y: number): string {
  return `왼쪽에서 ${x + 1}번째, 위에서 ${y + 1}번째 칸`;
}

export default function CommentBubbles({ login }: { login: StudentLogin }) {
  const get = useCallback(() => readComments(login), [login]);
  const comments = useSyncExternalStore(subscribeGroupState, get, getServerSnapshot);
  if (comments.length === 0) return null;

  return (
    <section aria-label="선생님 코멘트" className="flex flex-col gap-2">
      {comments.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => markCommentRead(login, c.id)}
          className="relative self-start rounded-2xl border-2 border-amber-600 bg-amber-50 px-4 py-2 text-left shadow"
        >
          <span className="block text-sm font-bold text-amber-800">
            💬 선생님 · {c.x !== null && c.y !== null ? cellWords(c.x, c.y) : "우리 모둠 전체"}
          </span>
          <span className="block text-lg">{c.text}</span>
          <span className="block text-sm text-neutral-600">읽었으면 눌러 주세요</span>
        </button>
      ))}
    </section>
  );
}
