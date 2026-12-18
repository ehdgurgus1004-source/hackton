// gimpo 주민 3명과 pyeongchang 주민 4명의 자세한 자료(DESIGN.md 10장)는 data/prepared/residents.json을 그대로 읽는다.
// '물어야 나오는 것'이 들어 있으므로 이 파일은 서버(라우트, 서버 컴포넌트)에서만 불러온다.
import prepared from "@/data/prepared/residents.json";

export type FallbackAnswer = { topic: string; matchHint: string; answer: string };

export type ResidentProfile = {
  id: string;
  terrain: string;
  name: string;
  age: number;
  household: string;
  home: number[];
  portrait: string;
  life: string;
  day: string;
  troubles: string;
  wishes: string;
  human: string;
  hidden: string;
  tone: string;
  exampleQuestions: string[];
  fixedQuestions: string[];
  fallbackAnswers: FallbackAnswer[];
  fallbackDefault: string;
};

// 학생 화면에 넘겨도 되는 것만.
export type InterviewResident = {
  id: string;
  age: number;
  household: string;
  portrait: string;
  exampleQuestions: string[];
};

const PROFILES: ResidentProfile[] = prepared.residents;

export function getResidentProfile(id: string): ResidentProfile | undefined {
  return PROFILES.find((p) => p.id === id);
}

export function getInterviewResidents(): InterviewResident[] {
  return PROFILES.map(({ id, age, household, portrait, exampleQuestions }) => ({
    id,
    age,
    household,
    portrait,
    exampleQuestions,
  }));
}

// 9장 공통 프롬프트의 [인물 자료]에 넣는 글.
export function profileText(p: ResidentProfile): string {
  return [
    `이름: ${p.name} (${p.age}세, ${p.household})`,
    `사는 모습: ${p.life}`,
    `하루: ${p.day}`,
    `불편: ${p.troubles}`,
    `바람: ${p.wishes}`,
    `인간적인 면: ${p.human}`,
    `물어야 나오는 것: ${p.hidden}`,
    `말투: ${p.tone}`,
  ].join("\n");
}
