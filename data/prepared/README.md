# data/prepared: 미리 옮겨 둔 자료

`docs/DESIGN.md`의 표를 기계가 읽기 쉬운 JSON으로 옮긴 것이다. **프로그램 코드가 아니라 자료**이고, 문서를 스크립트로 읽어 만들었기 때문에 좌표와 문장이 문서와 같다. Copilot이 문서의 표를 손으로 옮기느라 토큰을 쓰거나 좌표를 틀리지 않게 하려고 둔다.

| 파일 | 내용 | 쓰는 단계 | 원본 |
|---|---|---|---|
| `rule-questions.json` | 지형 규칙 T1~T7의 고정 질문, 질문 순서, 안내 문장 | 2단계 | DESIGN.md 7장 |
| `residents.json` | gimpo 주민 3명의 인물 자료, 고정 질문, 고정 답 5개씩. 예시 모둠 주민 9명의 이름과 집 | 3단계, 4단계 | DESIGN.md 10장, 11장 |
| `survey.json` | 사회 1차시 주민 조사: 지형마다 주민 4명(넷째는 조사에만 나옴), 고정 대사 4줄과 표정, 점 메모 고르기, 한도 | 5-0단계 | DESIGN.md 14장 1-0 |
| `seeds.json` | 지형 4개의 예시 자료(문제, 토지이용, 부탁, 시설 좌표) | 2단계 테스트, 8단계 | DESIGN.md 11장 |
| `facilities-extra.json` | 시설 36개의 그림 경로(`sprite`, `base`)와 3D 모양(`model3d`, `flat3d`), 지형 8종의 그림과 3D 높이·색, 시설 묶음 | 10단계, 1-2단계 | DESIGN.md 6장·8장, asset-map.md |

- 문서와 이 폴더가 다르면 **문서가 맞다.** 문서를 고쳤으면 이 폴더도 고친다.
- `residents.json`의 `fallbackAnswers`만 문서에 없는 새 글이다. LLM이 끊기거나 키가 없을 때 인터뷰에 쓰는 고정 답이고, 10장의 인물 자료 문장으로만 만들었다.
- 좌표는 (x, y)이고 왼쪽 위가 (0, 0)이다.

## Copilot 프롬프트 끝에 붙이는 문장

- 2단계: `7장의 고정 질문은 data/prepared/rule-questions.json을, 11장의 예시 자료는 data/prepared/seeds.json을 그대로 읽어서 써 줘. 문서의 표를 다시 옮겨 적지 말아 줘.`
- 3단계: `주민 자료는 data/prepared/residents.json을 그대로 읽어서 data/residents.ts에서 내보내 줘. LLM이 실패하면 fallbackAnswers에서 질문에 맞는 답을, 없으면 fallbackDefault를 보여 줘.`
- 5-0단계: `주민 조사 자료는 data/prepared/survey.json을 그대로 읽어서 data/survey.ts에서 내보내 줘. 문서의 대사를 다시 옮겨 적지 말아 줘.`
- 8단계: `예시 자료는 data/prepared/seeds.json을 그대로 읽어서 심어 줘.`
- 10단계: `시설과 지형의 3D 모양은 data/prepared/facilities-extra.json의 model3d, flat3d, terrains를 읽어서 써 줘.`
- 1-2단계: `sprite와 base 경로는 data/prepared/facilities-extra.json에서 읽어 줘.`
