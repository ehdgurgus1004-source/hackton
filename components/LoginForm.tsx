"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CLASS_CODE_PATTERN, normalizeClassCode, saveStudentLogin } from "@/lib/store";

const GROUP_NUMBERS = [1, 2, 3, 4];

export default function LoginForm() {
  const router = useRouter();
  const [classCode, setClassCode] = useState("");
  const [groupNumber, setGroupNumber] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [teacherCode, setTeacherCode] = useState("");
  const [teacherNotice, setTeacherNotice] = useState("");

  function handleStudentSubmit(e: FormEvent) {
    e.preventDefault();
    const code = normalizeClassCode(classCode);
    if (!CLASS_CODE_PATTERN.test(code)) {
      setError("학급 코드는 영어 대문자와 숫자 6자리예요. 칠판의 코드를 다시 확인해 보세요.");
      return;
    }
    if (groupNumber === null) {
      setError("모둠 번호를 골라 주세요.");
      return;
    }
    setError("");
    saveStudentLogin(code, groupNumber);
    router.push("/play");
  }

  function handleTeacherSubmit(e: FormEvent) {
    e.preventDefault();
    // 교사 코드는 서버에서만 확인한다. 서버 로그인을 만들기 전까지는 받지도 저장하지도 않는다.
    setTeacherCode("");
    setTeacherNotice("교사 화면은 아직 준비 중이에요. 지금은 학생 화면만 열 수 있어요.");
  }

  return (
    <div className="w-full max-w-md space-y-8">
      <form onSubmit={handleStudentSubmit} className="space-y-6" noValidate>
        <div className="space-y-2">
          <label htmlFor="class-code" className="block text-lg font-semibold">
            학급 코드
          </label>
          <input
            id="class-code"
            value={classCode}
            onChange={(e) => setClassCode(e.target.value.toUpperCase())}
            maxLength={6}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="예: AB12CD"
            className="w-full rounded-md border-2 border-neutral-400 px-4 py-3 text-2xl tracking-[0.3em] uppercase focus:border-neutral-900 focus:outline-none"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-lg font-semibold">모둠 번호</legend>
          <div className="grid grid-cols-4 gap-3">
            {GROUP_NUMBERS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setGroupNumber(n)}
                aria-pressed={groupNumber === n}
                className={`rounded-md border-2 py-4 text-2xl font-bold ${
                  groupNumber === n
                    ? "border-neutral-900 bg-neutral-900 text-white"
                    : "border-neutral-400 bg-white hover:border-neutral-900"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="font-medium text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="w-full rounded-md bg-neutral-900 py-4 text-xl font-bold text-white hover:bg-neutral-700"
        >
          들어가기
        </button>
      </form>

      <details className="border-t border-neutral-300 pt-4">
        <summary className="cursor-pointer text-neutral-700">교사로 들어가기</summary>
        <form onSubmit={handleTeacherSubmit} className="mt-3 flex gap-2">
          <label htmlFor="teacher-code" className="sr-only">
            교사 코드
          </label>
          <input
            id="teacher-code"
            type="password"
            value={teacherCode}
            onChange={(e) => setTeacherCode(e.target.value)}
            autoComplete="off"
            placeholder="교사 코드"
            className="min-w-0 flex-1 rounded-md border-2 border-neutral-400 px-3 py-2 focus:border-neutral-900 focus:outline-none"
          />
          <button type="submit" className="rounded-md border-2 border-neutral-900 px-4 py-2 font-semibold">
            들어가기
          </button>
        </form>
        {teacherNotice && <p className="mt-2 text-sm text-neutral-700">{teacherNotice}</p>}
      </details>
    </div>
  );
}
