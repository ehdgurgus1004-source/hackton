import type { Metadata } from "next";
import PlayScreen from "@/components/PlayScreen";

export const metadata: Metadata = {
  title: "지도 | 빈 땅에서 도시 만들기",
};

export default function PlayPage() {
  return (
    <main className="flex flex-1 flex-col">
      <PlayScreen />
    </main>
  );
}
