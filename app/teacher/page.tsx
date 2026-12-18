import type { Metadata } from "next";
import TeacherBoard from "@/components/TeacherBoard";

export const metadata: Metadata = {
  title: "교사 화면 | 빈 땅에서 도시 만들기",
};

export default function TeacherPage() {
  return (
    <main className="flex flex-1 flex-col">
      <TeacherBoard />
    </main>
  );
}
