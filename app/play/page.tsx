import { existsSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import PlayScreen from "@/components/PlayScreen";
import { getInterviewResidents } from "@/lib/residentProfiles";

export const metadata: Metadata = {
  title: "지도 | 빈 땅에서 도시 만들기",
};

// 주민 자료 가운데 학생 화면에 보여도 되는 것만 넘긴다('물어야 나오는 것'은 서버에만 둔다).
// 초상 그림 파일이 아직 없으면 그림 대신 기호를 쓴다.
function interviewResidents() {
  return getInterviewResidents().map(({ id, portrait, exampleQuestions }) => ({
    id,
    portrait: portrait && existsSync(path.join(process.cwd(), "public", portrait)) ? portrait : null,
    exampleQuestions,
  }));
}

export default function PlayPage() {
  return (
    <main className="flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-7xl justify-end px-4 pt-3">
        <Link href="/portfolio" className="rounded-md border-2 border-neutral-400 px-3 py-1 hover:border-neutral-900">
          우리 모둠 포트폴리오
        </Link>
      </div>
      <PlayScreen interviewResidents={interviewResidents()} />
    </main>
  );
}
