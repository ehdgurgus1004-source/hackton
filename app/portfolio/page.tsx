import type { Metadata } from "next";
import PortfolioView from "@/components/portfolio/PortfolioView";

export const metadata: Metadata = {
  title: "포트폴리오 | 빈 땅에서 도시 만들기",
};

export default function PortfolioPage() {
  return (
    <main className="flex flex-1 flex-col">
      <PortfolioView />
    </main>
  );
}
