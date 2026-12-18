import type { Metadata } from "next";
import ExamplesViewer from "@/components/examples/ExamplesViewer";

export const metadata: Metadata = {
  title: "예시 | 빈 땅에서 도시 만들기",
};

export default function ExamplesPage() {
  return (
    <main className="flex flex-1 flex-col">
      <ExamplesViewer />
    </main>
  );
}
