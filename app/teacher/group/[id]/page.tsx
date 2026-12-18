import { Suspense } from "react";
import type { Metadata } from "next";
import GroupDetail from "@/components/teacher/GroupDetail";

export const metadata: Metadata = {
  title: "모둠 자세히 보기 | 빈 땅에서 도시 만들기",
};

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GroupDetail groupId={id} />;
}

export default function TeacherGroupPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<p className="p-8">불러오는 중…</p>}>
        <Detail params={params} />
      </Suspense>
    </main>
  );
}
