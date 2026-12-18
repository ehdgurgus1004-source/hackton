import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "빈 땅에서 도시 만들기",
  description: "중학교 3학년 사회·가정·기술 융합 수업",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
