import Link from "next/link";
import LoginForm from "@/components/LoginForm";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 p-8">
      <h1 className="text-3xl font-bold">빈 땅에서 도시 만들기</h1>
      <LoginForm />
      <Link href="/examples" className="text-sm text-gray-500 underline">
        예시 보기
      </Link>
    </main>
  );
}
