import { Suspense } from "react";
import type { Metadata } from "next";
import PortfolioView from "@/components/portfolio/PortfolioView";

export const metadata: Metadata = {
  title: "모둠 포트폴리오 | 빈 땅에서 도시 만들기",
};

async function Portfolio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PortfolioView teacherGroupId={id} />;
}

export default function TeacherPortfolioPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<p className="p-8">불러오는 중…</p>}>
        <Portfolio params={params} />
      </Suspense>
    </main>
  );
}
