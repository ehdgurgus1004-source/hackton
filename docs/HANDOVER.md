# Copilot 명령 인계서 (2026-12-19 05:40 기준)

최신 지도안과 지금 코드(main 821b787)를 견주어, **아직 고쳐야 하는 것만** 적었다. 위에서부터 차례로, 한 번에 하나씩 넣는다. 하나가 끝나면 테스트를 돌리고 커밋한 뒤 다음으로 간다.

공통 규칙: `.github/copilot-instructions.md`와 `docs/DESIGN.md`를 따른다. 앱과 AI는 점수, 정답, 놓을 위치를 말하지 않는다. `lib/rules.ts`의 T1~T8 판정은 바꾸지 않는다.

## 이미 된 것 (건드리지 않는다)

| 지도안 내용 | 코드 |
|---|---|
| 가정 4차시 집·공유 공간 놓기, 공유 텃밭, 수첩 줄 표시, 제출 조건 | `components/stage2/InterviewStage.tsx`, `data/facilities.ts` (커밋 dec8445) |
| 기술 땅 바꾸기(나무 베기, 산 깎기), T8, 8칸 한도, 바꾼 땅 기록 | `lib/terrainEdit.ts`, `components/stage3/TerrainTool.tsx` (커밋 482b901) |
| 다리 | 시설 `bridge`를 하천 칸에 놓는다(처음부터 있음) |

## 1. (오류) 가정 단계에서 놓은 집이 서버에 저장되지 않는다

지도안: 4차시에 놓은 집과 공유 공간이 기술 시간에 그대로 이어진다.
지금 코드: `app/api/group/placements/route.ts`가 `canWriteStage(group.open_stage, 3)`만 본다. 2단계가 열린 모둠이 놓으면 403이 난다.

```
app/api/group/placements/route.ts가 2단계가 열렸을 때도 배치를 받게 해 줘. docs/DESIGN.md 13장의 /api/group/placements 설명과 14장 2단계 3-3대로야.
- open_stage가 3이면 지금과 같아.
- open_stage가 2이면 add는 HOME_STAGE_FACILITIES에 든 시설만 받고, move와 remove는 모두 받아.
- 그 밖에는 지금처럼 403이야.
판단은 lib/sync.ts에 순수 함수(예: canWritePlacement(openStage, op, facilityId))로 두고 lib/sync.test.ts에 테스트를 더해 줘. 2단계에서는 지형 규칙 질문을 부르지 않는 지금 동작을 그대로 둬. 끝나면 2단계에서 집을 놓고 새로 고쳐도 남는지 확인하는 방법을 알려 줘.
```

## 2. 기술 평가를 세 기준으로 (새로 정해진 것)

지도안: 평가 기준이 5개에서 3개로 줄었다. **사용자 요구, 환경과 조건, 지속가능성**이다. 안정성(하중·배수)은 '환경과 조건'에 넣는다. 학습목표 ②는 "설계한 마을을 사용자 요구, 환경과 조건, 지속가능성의 기준으로 평가하고 개선할 수 있다."이다.
지금 코드: 3단계의 평가는 수첩 줄별 근거 한 줄(`selfCheck`)과 큰 물음 답뿐이다. 세 기준과 '개선한 것' 칸이 없다.

```
docs/DESIGN.md 14장 3단계의 4-2와 5-2, 13장의 state.evaluation을 구현해 줘.
1. components/stage3/NotebookPanel.tsx의 자기 평가 아래에 '세 기준으로 평가하고 개선하기' 묶음을 넣어 줘. 기준은 사용자 요구, 환경과 조건, 지속가능성 세 개야.
2. 기준마다 앱이 사실만 보여 줘. 사용자 요구는 수첩 줄의 지켜짐/아직/어긋남 수(requestStatus), 환경과 조건은 지금 걸려 있는 T1~T7 목록(checkTerrainRules, 쉬운 말로), 지속가능성은 바꾼 땅 칸 수와 T8에 걸린 칸, T6에 걸린 시설, 자연과 어울리는 시설 수야. 이 계산은 lib에 순수 함수 하나로 만들고 테스트를 붙여 줘.
3. 기준마다 평가 한 줄, 맨 아래에 '개선한 것 한 줄'을 쓰는 칸을 넣고 state.evaluation = { needs, conditions, sustainability, improvement }에 저장해 줘. lib/sync.ts의 splitStatePatch에서 evaluation을 3단계 키로 받게 해 줘.
4. 3단계 제출 조건에 네 칸이 모두 차 있는지를 더하고, 모자라면 "세 기준으로 마을을 평가하고, 고친 점을 한 줄 써 주세요."를 보여 줘.
5. 점수, 등급, 잘했다/못했다는 말은 넣지 마. 교사 화면(components/TeacherBoard.tsx)의 모둠 보기에 네 칸의 글을 보여 줘.
6. 지금 있는 selfCheck와 큰 물음 답은 그대로 둬.
```

## 3. 화면에 보이는 학습목표와 안내 문구 맞추기

지도안의 확정 학습목표는 `docs/LESSON.md`에 있다(사회 ①②, 가정 ①②, 기술 ①②). 화면에 학습목표나 단계 안내 문구가 있으면 이 문장에 맞춘다.

```
docs/LESSON.md의 블록별 학습목표 문장을 읽고, 화면(components/PlayScreen.tsx, stage1~3, TeacherBoard)에 학습목표나 단계 안내가 적힌 곳이 있으면 그 문장에 맞춰 줘. 없으면 각 단계 화면 맨 위에 '이번 시간의 목표' 두 줄을 작게 보여 줘. 기술 단계 문구에서 '5개 기준', '경제성', '안정성' 같은 말이 있으면 세 기준(사용자 요구, 환경과 조건, 지속가능성)으로 바꿔 줘. 동작은 바꾸지 마.
```

## 4. 포트폴리오를 만들 때 넣을 것 (아직 포트폴리오 화면이 없다)

```
docs/DESIGN.md 14장 '포트폴리오'를 구현할 때 장면 3에 바꾼 땅 목록(lib/terrainEdit.ts의 목록 함수), 세 기준 평가 세 줄, 개선한 것 한 줄을 넣어 줘. 장면 2에는 가정 단계에서 놓은 집과 공유 공간이 보이는 지도를 넣어 줘.
```

## 5. (시간이 남을 때만) 사회 1차시 주민 조사

지도안: 사회 1차시에 주민 4명을 모둠원이 한 명씩 전담해 만나고(고정 대사와 표정, 교사가 `다음 주민`으로 넘김), 불편한 곳에 점을 찍어 종합 지도로 중심 문제를 정한다.
지금 코드: 없다. 주민은 3명이고, 사회 단계는 문제 찍기와 기록원 되묻기만 있다. 저장소의 `docs/DESIGN.md`에도 아직 없다.
이 기능은 표(`survey_marks`)와 교사 단추, 주민 자료가 함께 들어가 가장 크다. 시연 전에는 넣지 않는 것을 권한다. 넣지 않으면 시연에서는 "주민 조사는 활동지와 지형 카드로 한다"고 말한다.

**설계와 자료는 이미 저장소에 있다(2026-12-19).** 구현 전에 아래를 확인한다.
- `docs/DESIGN.md` 14장 '사회 1차시: 주민 조사(1-0)', 12장 교사 화면(주민 조사 단추), 13장(`survey_marks`, `survey_step`, `centralProblem`, 새 라우트 2개), 15장 5-0.
- 주민 자료: `data/prepared/survey.json`(지형마다 주민 4명, 고정 대사 4줄과 표정). 기존 `residents.json`, `data/residents.ts`는 바뀌지 않았다.
- SQL: `docs/sql/survey.sql`(`supabase/schema.sql` 끝에도 같은 내용). **구현 전에 Supabase SQL 편집기에 붙여 넣어 실행해야 한다.**

**순서: A를 먼저 끝내고 커밋한 뒤 B를 한다.** 두 작업이 고치는 파일은 겹치지 않는다. B는 A가 만든 타입과 라우트를 읽기만 한다.

### 프롬프트 A: 서버·자료·순수 함수·테스트

고치거나 새로 만드는 파일은 이것뿐이다: `lib/survey.ts`(새), `lib/survey.test.ts`(새), `data/survey.ts`(새), `lib/sync.ts`, `lib/sync.test.ts`, `lib/store.ts`, `lib/teacher.ts`, `lib/teacherServer.ts`, `lib/teacher.test.ts`, `lib/portfolio.ts`, `lib/seedDb.ts`, `app/api/group/route.ts`, `app/api/group/state/route.ts`, `app/api/group/submit/route.ts`, `app/api/group/survey-marks/route.ts`(새), `app/api/teacher/survey/route.ts`(새), `app/api/teacher/overview/route.ts`, `app/api/teacher/group/[id]/route.ts`, `app/api/teacher/demo-reset/route.ts`, `app/api/portfolio/route.ts`. `components/`와 `app/*/page.tsx`는 고치지 않는다.

```
docs/DESIGN.md 14장 '사회 1차시: 주민 조사(1-0)', 13장, 12장의 주민 조사 단추를 읽고 서버, 자료, 순수 함수, 테스트만 구현해 줘. 화면(components, page.tsx)은 다른 작업자가 하니 만지지 마. docs/sql/survey.sql은 이미 DB에 적용됐다고 보고 groups.survey_step, classes.survey_step, survey_marks 표를 쓰면 돼.
1. data/survey.ts(새): data/prepared/survey.json을 그대로 읽어 내보내(표를 다시 옮겨 적지 마). 타입 SurveyResident { seat, residentId, name, intro, surveyOnly, portrait, lines: { expr, text }[] }와 SURVEY_LIMITS, SURVEY_EXPRESSIONS, SURVEY_MEMO_CHOICES, getSurveyResidents(terrainId)를 만든다. data/residents.ts와 residents.json은 고치지 마.
2. lib/survey.ts(새)에 순수 함수와 타입: SurveyMark { id, residentNo, seat, x, y, memo }, SURVEY_STEPS(0~6), nextSurveyStep(step, 'start'|'next'|'prev')(범위 밖이면 그대로, 4 다음은 5, 5 다음은 6), canMarkSurvey({ openStage, readOnly, step, residentNo, terrainId, x, y, memo, countForResident, op })(막는 이유 문장을 함께 돌려줘: 열린 단계가 1이 아님, 지금 주민이 아님, 물 칸 W/L, 점 5개 초과, 메모 30자 초과, 좌표 범위 밖. 규칙에 걸려도 학생의 배치를 막지 않는다는 원칙에서 물 칸만 막는 것은 이미 있는 규칙이다), tallyMarks(marks)(칸 "x,y"마다 { count, residentNos }), canSubmitSurvey(step, centralProblem)(step 6이면 유형, 칸 1개 이상, 이유가 있어야 하고, 모자라면 "조사에서 정한 중심 문제를 적어 주세요."), parseCentralProblem(value)(검증). 모두 lib/survey.test.ts에 테스트를 붙여.
3. lib/sync.ts: STATE_KEY_STAGE에 centralProblem을 1단계 키로 더하고, 서버가 state를 받을 때 survey_step이 1~4면 1단계의 problems, landuse, landuseReason, problemList 같은 키를 거부하고, centralProblem은 survey_step이 5 이상일 때만 받게 하는 순수 함수를 더해(예: checkSurveyStatePatch). lib/sync.test.ts에 테스트를 더해. lib/store.ts의 GroupState에 centralProblem?을 더해.
4. app/api/group/survey-marks/route.ts(새): POST { op: 'add'|'update'|'remove', id, residentNo, seat, x, y, memo }. 쿠키로 학생 모둠을 확인하고 canMarkSurvey로 판단해. 통과하면 survey_marks에 넣고 고치고 지워(update와 remove는 같은 모둠의 같은 residentNo 점만). 5개 초과는 409, 규칙에 걸리면 403 또는 400과 이유 문장. LLM을 부르지 마.
5. app/api/teacher/survey/route.ts(새): POST { scope: 'class'|'group', groupId?, action }. 교사 쿠키만. nextSurveyStep으로 새 값을 구해 groups.survey_step을 바꾸고(scope가 class이면 open_stage가 1인 모둠만) classes.survey_step에 마지막 값을 기록해. 바뀐 모둠 목록을 돌려줘.
6. app/api/group/route.ts에 surveyStep과 surveyMarks(내 모둠의 점 전부)를 더해. app/api/group/submit/route.ts에 canSubmitSurvey를 더해(survey_step이 0이면 조건이 없다). app/api/teacher/overview/route.ts와 lib/teacher.ts, lib/teacherServer.ts에 모둠마다 surveyStep, 주민별 점 수 4개, 지금 주민 이름을 더하고 lib/teacher.test.ts에 테스트를 더해. app/api/teacher/group/[id]/route.ts에는 그 모둠의 survey_marks 전부를 더해. lib/portfolio.ts와 app/api/portfolio/route.ts에는 장면 1에 넣을 surveyMarks와 centralProblem을 더해(조사를 안 한 모둠은 없음). lib/seedDb.ts와 app/api/teacher/demo-reset/route.ts는 되돌릴 때 survey_step을 0으로 두고 그 모둠의 survey_marks를 지우게 해.
7. 지켜야 할 것: AI와 LLM을 쓰지 않는다(lib/llm.ts 만지지 마). 학생 이름 칸은 없고 seat 숫자만 받는다. 학생이 survey_step을 바꾸는 길은 만들지 않는다. survey.json의 지형 칸 좌표나 5장 지도는 바꾸지 마. 비밀값은 쓰지 마.
끝나면 npm test와 npm run build를 돌리고, 직접 확인할 방법(교사 쿠키로 /api/teacher/survey를 부르고 학생 쿠키로 survey-marks를 부르는 curl 예)을 세 줄 안으로 알려 줘.
```

### 프롬프트 B: 학생 화면·교사 화면 (A가 끝난 뒤)

고치거나 새로 만드는 파일은 이것뿐이다: `components/stage1/SurveyStage.tsx`(새), `components/stage1/SurveyOverview.tsx`(새), `components/stage1/survey.module.css`(새), `components/stage1/SocialStage.tsx`, `components/PlayScreen.tsx`, `components/map/FlatMap.tsx`(점 그리는 층 하나만), `components/teacher/SurveyControls.tsx`(새), `components/TeacherBoard.tsx`, `components/teacher/GroupDetail.tsx`, `components/portfolio/SceneSections.tsx`. `lib/`, `data/`, `app/api/`는 고치지 않는다(A의 파일이다). 필요한 함수가 없으면 고치지 말고 알려 달라고 한다.

```
docs/DESIGN.md 14장 '사회 1차시: 주민 조사(1-0)'와 12장의 주민 조사 단추를 읽고 화면만 구현해 줘. 서버와 순수 함수는 이미 끝났어: lib/survey.ts(tallyMarks, 타입), data/survey.ts(주민 4명, 대사, 표정, 메모 고르기), GET /api/group의 surveyStep과 surveyMarks, POST /api/group/survey-marks, POST /api/teacher/survey, PUT /api/group/state의 centralProblem. 이것들을 읽어 쓰기만 하고 lib, data, app/api는 고치지 마.
1. components/stage1/SurveyStage.tsx(새)와 components/PlayScreen.tsx: 모둠의 surveyStep이 1~6이면 1단계 화면에서 SurveyStage를 보여 줘(0이면 지금 SocialStage 그대로). 맨 처음에 '내 자리' 큰 단추 1~4번을 보여 주고 기기에만 저장해(이름 칸 금지). 1~4: 왼쪽에 n번 주민(초상 없으면 회색 사람, 이름, 소개, 가상 인물 표시, 표정 배지, 대화창에서 대사 4줄을 눌러 넘기기), 오른쪽에 지도. 내 자리가 지금 주민 번호와 같을 때만 칸을 눌러 점을 찍고, 점마다 메모 고르기(비워도 됨, 30자까지)를 보여 줘. 다른 자리는 점을 읽기만 한다. 한 주민 5개까지. 메모 칸 아래에 "이름이나 연락처는 쓰지 마세요."를 보여 줘. 다음 주민으로 넘기는 단추를 학생 화면에 만들지 마. 3초마다 새로 읽는 지금 방식을 따라 교사가 넘기면 화면이 바뀌게 해.
2. components/stage1/SurveyOverview.tsx(새): surveyStep 5의 종합 지도. 주민 번호 글자와 색으로 구분한 점, 칸마다 겹친 주민 수(테두리 굵기와 숫자)를 tallyMarks로 그려. 모둠이 중심 문제를 정하는 칸(유형 고르기, 관련 칸 누르기, 이유 한 줄)을 넣고 state.centralProblem으로 저장해. 앱 문장에서 "여기가 중요하다", "이 문제를 고르세요" 같은 말은 쓰지 마.
3. components/stage1/SocialStage.tsx: surveyStep이 6이면 위에 "우리 모둠의 중심 문제: 유형 — 이유"를 작게 보여 주고, 종합 지도의 점을 참고 층으로 켜고 끄는 단추를 더해. 그 밖의 문제 찍기, 토지이용, 기록원 되묻기, 제출은 바꾸지 마. 제출이 서버의 "조사에서 정한 중심 문제를 적어 주세요." 거절을 받으면 그 문장을 그대로 보여 줘.
4. components/map/FlatMap.tsx: 점을 그리는 층 prop 하나만 더해(주민 번호 글자와 색). 3D 쪽은 만지지 마. 평면에서 점을 찍는다.
5. components/teacher/SurveyControls.tsx(새)와 components/TeacherBoard.tsx: 1단계가 열린 모둠에 12장의 단추(주민 조사 시작, 다음 주민 ▶ 옆에 '지금 1번 · 이름', 종합 지도 보기, 조사 마치고 문제 찍기로, ◀ 이전)를 반 전체와 모둠별로 보여 줘. 관찰판 칸에 '조사 2/4 이름 · 점 3개'를 보여 줘.
6. components/teacher/GroupDetail.tsx: 그 모둠의 종합 지도(점과 메모, 겹친 칸)와 중심 문제를 보여 줘. components/portfolio/SceneSections.tsx: 장면 1에 종합 지도와 중심 문제를 보여 줘(조사를 안 한 모둠은 칸이 없다).
7. 화면 글은 모두 한국어로 중학생이 읽기 쉽게. 점수, 잘했다/못했다, 정답 같은 말은 넣지 마. 평면에서 모두 되어야 하고 3D는 건드리지 않는다.
끝나면 npm run build를 돌리고, 직접 눌러 확인할 방법을 세 줄 안으로 알려 줘(교사 화면에서 주민 조사 시작 → 학생 화면에서 자리 1번 → 1번 주민에게 점 찍기 → 다음 주민 ×4 → 종합 지도에서 중심 문제 적기 → 문제 찍기).
```

## 적용 순서 한 줄 요약

`git pull` → 1번(오류) → 확인·커밋 → 2번(세 기준) → 확인·커밋 → 3번(문구) → 4번은 포트폴리오를 만들 때 → 5번은 시연 뒤.
