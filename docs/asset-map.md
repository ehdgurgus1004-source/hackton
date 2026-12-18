# 그림 짝짓기 표 (asset-map)

DESIGN.md 5장의 지형 8종과 6장의 시설 36개에 입체 보기용 그림 파일을 짝지은 표다. 그림을 한 장씩 직접 보고 골랐다. `data/terrains.ts`, `data/facilities.ts`의 `sprite` 칸에 아래 경로를 그대로 넣으면 된다.

## 먼저 알아둘 것

- "Isometric City"(cityTiles 128장)는 이름과 달리 보도, 차도, 화단, 수조 같은 **바닥 타일**만 들어 있다. 건물은 따로 받은 "Isometric Buildings"의 조각(바닥 층, 위층, 지붕)을 겹쳐 **시설별 완성 그림 21장**으로 합성해 `iso-buildings/`에 넣었다.
- 그림이 있는 시설은 36개 중 **34개**, **이모지 대체는 2개**(태양광 발전소, 풍력 발전기)다.
- 합성한 건물은 생김새가 일반 건물이라 그림만으로는 학교와 병원이 구별되지 않는다. **건물 위나 옆에 시설 emoji를 작은 이름표로 함께 그리기를 권한다.**
- 건물 그림은 너비 132~133, 높이 131~202다. 3층 건물(아파트, 병원, 학교, 공공임대주택, 숙박 시설)은 뒤 칸을 많이 가리므로 8장의 '마우스를 올리면 반투명'이 꼭 필요하다.
- 모든 타일은 너비 132px, 윗면 마름모는 132×66이다. 높이는 얇은 것 83(물, 흙), 보통 99~101, 키 큰 것 113~131이다. 8장에 적힌 대로 **그림의 아래쪽 가운데를 칸의 아래 꼭짓점에 맞추면** 물은 땅보다 한 단 낮게, 산은 높게 저절로 보인다. `W = 132`로 잡는다.
- "Isometric Roads & Water"(42장)는 한 장이 100×65로 **크기가 다르다**. 섞어 쓰려면 1.32배로 늘려야 해서 이번 표에서는 쓰지 않았다. 폴더에는 넣어 두었다.
- 다운로드 폴더의 RPG Urban Pack, Tiny Town은 위에서 내려다본 평면 그림이라 입체 보기에는 맞지 않는다. 옮기지 않았다.

## 폴더 (hackton/public/assets/)

| 폴더 | 내용 | 라이선스 |
|---|---|---|
| `iso-land/` | Isometric Landscape PNG 128장 | CC0, `License.txt` 있음 |
| `iso-city/` | Isometric City PNG 128장, `details/`에 소품 11장 | CC0, `License.txt` 있음 |
| `iso-buildings/` | Isometric Buildings 조각을 합성한 건물 21장 | CC0, `License.txt` 있음(원본 라이선스 + 합성 설명) |
| `iso-derived/` | 위 그림을 고쳐 만든 4장(바다, 석호, 갯벌, 숲) | CC0, `License.txt`에 원본 적음 |
| `iso-roads-water/` | Roads & Water 42장(예비, 크기 다름) | readme에 "개인·상업 사용 가능, 출처 표시는 선택"이라고만 적혀 있고 CC0라는 낱말은 없다. `License.txt`로 복사해 둠 |

세 묶음 모두 출처 표시 없이 쓸 수 있다. 발표 자료에 "그림: Kenney (kenney.nl), CC0" 한 줄을 넣으면 깔끔하다.

## 지형 8종

| 글자 | 뜻 | sprite | 비고 |
|---|---|---|---|
| `P` | 평지 | `/assets/iso-land/landscapeTiles_067.png` | 풀밭 평지. 132×99 |
| `F` | 숲 | `/assets/iso-derived/forest.png` | 풀밭에 나무 4그루를 올려 만든 그림. 132×119 |
| `M` | 산 | `/assets/iso-land/landscapeTiles_036.png` | 뾰족한 봉우리. 132×131, 뒤 칸을 가린다 |
| `T` | 갯벌 | `/assets/iso-derived/mudflat.png` | 흙 타일을 회갈색으로 바꾸고 물웅덩이를 그림. 132×83, 물과 같은 높이 |
| `S` | 모래사장 | `/assets/iso-land/landscapeTiles_059.png` | 모래 평지. 132×99 |
| `R` | 하천 | `/assets/iso-land/landscapeTiles_066.png` | 연한 하늘색 물. 132×83. 둑이 있는 강 타일(064, 072)도 있지만 방향을 맞춰야 해서 쓰지 않음 |
| `L` | 석호 | `/assets/iso-derived/lagoon.png` | 066을 청록색으로 바꿈 |
| `W` | 바다 | `/assets/iso-derived/sea.png` | 066을 짙은 파랑으로 바꿈 |

원본에는 물 타일이 한 색뿐이라 하천, 석호, 바다가 구별되지 않는다. 그래서 색만 바꾼 그림 두 장을 만들었다.

## 시설 36개

"바닥"은 emoji를 세울 때 밑에 깔 타일이다. 시설을 놓으면 지형 타일 대신(또는 위에) 이 그림을 그린다.

### 바닥·시설 타일이 있는 시설 (14개)

| id | 이름 | sprite | 비고 |
|---|---|---|---|
| `road` | 도로 | `/assets/iso-land/landscapeTiles_081.png` | 방향 없는 아스팔트 한 칸. 이웃과 잇는 계산이 필요 없다. 보도 있는 직선은 074, 082, 네거리는 090 |
| `bus_stop` | 버스 정류장 | `/assets/iso-city/cityTiles_042.png` | 차도 옆에 정류장 지붕. 반대 방향은 049 |
| `bridge` | 다리 | `/assets/iso-land/landscapeTiles_046.png` | 물 위 다리. 방향이 반대면 054. 강이 흐르는 방향에 맞춰 고른다 |
| `bike_path` | 자전거 도로 | `/assets/iso-land/landscapeTiles_113.png` | 가운데 초록 줄이 있는 좁은 길. 🚲를 작게 덧붙이면 뜻이 분명해진다. 반대 방향은 107 |
| `walkway` | 보행로 | `/assets/iso-city/cityTiles_066.png` | 보도블록 평지 |
| `levee` | 제방 | `/assets/iso-city/cityTiles_007.png` | 한쪽 가장자리에 붉은 벽. 네 방향: 007, 008(앞쪽 두 변), 004, 012(뒤쪽 두 변). 강 쪽 변에 벽이 오게 고르거나, 007 하나로 통일 |
| `reservoir` | 저수지 | `/assets/iso-land/landscapeTiles_055.png` | 풀 둑에 둘러싸인 물 |
| `water_plant` | 정수장 | `/assets/iso-city/cityTiles_043.png` | 수조 가운데 파란 물탑 |
| `sewage` | 하수 처리장 | `/assets/iso-land/landscapeTiles_085.png` | 둥근 콘크리트 수조. ♻️를 덧붙이면 좋다 |
| `retention_pond` | 빗물 저류지 | `/assets/iso-city/cityTiles_053.png` | 보도 안의 네모 수조. 작은 것은 051 |
| `park` | 공원 | `/assets/iso-city/cityTiles_067.png` | 화단에 나무 한 그루. 잔디+나무는 075, 083 |
| `playground` | 놀이터 | `/assets/iso-city/cityTiles_069.png` + 🛝 | 잔디 마당 타일 위에 emoji |
| `dock` | 선착장 | `/assets/iso-city/cityTiles_127.png` + ⚓ | 물길이 지나는 부두 바닥. 바다 칸에 놓이므로 어울린다 |
| `greenhouse` | 스마트 온실 | `/assets/iso-buildings/greenhouse.png` | 두 층이 모두 유리인 건물 |

### 합성한 건물 (20개, 스마트 온실까지 21장)

조각 번호는 `buildingTiles_번호.png`이고 바닥 층 + 위층 + 지붕 순서다. 스마트 온실은 003 + 015 + 079다.

| id | 이름 | sprite | 생김새 | 쓴 조각 |
|---|---|---|---|---|
| `house` | 단독주택 | `/assets/iso-buildings/house.png` | 노란 벽 1층, 빨간 박공지붕 | 029 + 074 |
| `apartment` | 아파트 | `/assets/iso-buildings/apartment.png` | 회색 3층, 평지붕 | 037 + 053 + 053 + 111 |
| `public_housing` | 공공임대주택 | `/assets/iso-buildings/public_housing.png` | 노란 3층, 평지붕 | 022 + 044 + 044 + 118 |
| `senior_housing` | 어르신 공동주택 | `/assets/iso-buildings/senior_housing.png` | 갈색 2층, 주황 박공지붕 | 021 + 038 + 065 |
| `station` | 철도역 | `/assets/iso-buildings/station.png` | 유리벽 1층, 둥근 회색 지붕 | 116 + 097 |
| `shelter` | 대피소 | `/assets/iso-buildings/shelter.png` | 빨간 띠를 두른 회색 1층 | 114 + 120 |
| `school` | 학교 | `/assets/iso-buildings/school.png` | 붉은 벽돌 3층 | 030 + 049 + 049 + 121 |
| `daycare` | 어린이집 | `/assets/iso-buildings/daycare.png` | 파란 차양, 둥근 빨간 지붕 | 034 + 090 |
| `health_center` | 보건소 | `/assets/iso-buildings/health_center.png` | 유리벽 1층, 흰 박공지붕 | 003 + 057 |
| `hospital` | 병원 | `/assets/iso-buildings/hospital.png` | 유리벽 3층 | 109 + 024 + 024 + 126 |
| `senior_center` | 경로당 | `/assets/iso-buildings/senior_center.png` | 갈색 1층, 둥근 주황 지붕 | 014 + 071 |
| `library` | 도서관 | `/assets/iso-buildings/library.png` | 회색 2층, 빨간 박공지붕 | 042 + 050 + 069 |
| `community_center` | 주민센터 | `/assets/iso-buildings/community_center.png` | 유리벽 2층, 빨간 현관 차양 | 117 + 031 + 086 |
| `recycling` | 재활용 센터 | `/assets/iso-buildings/recycling.png` | 큰 문이 있는 회색 창고 | 093 + 095 |
| `waste` | 쓰레기 처리 시설 | `/assets/iso-buildings/waste.png` | 큰 문이 있는 창고, 둥근 회색 지붕 | 101 + 104 |
| `eco_center` | 생태 탐방 센터 | `/assets/iso-buildings/eco_center.png` | 초록 차양, 흰 박공지붕 | 020 + 067 |
| `market` | 시장 | `/assets/iso-buildings/market.png` | 초록 차양 아래 물건 진열대 | 100 + 120 |
| `shop` | 상가 | `/assets/iso-buildings/shop.png` | 주황 차양의 붉은 가게 | 113 + 119 |
| `factory` | 공장 | `/assets/iso-buildings/factory.png` | 붉은 2층, 둥근 회색 지붕 | 092 + 052 + 105 |
| `lodging` | 숙박 시설 | `/assets/iso-buildings/lodging.png` | 빨간 창틀 유리 3층 | 123 + 016 + 016 + 127 |

### 이모지 대체 (2개)

| id | 이름 | 짝 | 바닥 |
|---|---|---|---|
| `solar` | 태양광 발전소 | 이모지 대체 ☀️ | `/assets/iso-city/cityTiles_066.png` |
| `wind` | 풍력 발전기 | 이모지 대체 🌬️ | `/assets/iso-land/landscapeTiles_067.png` |

학생이 '새 시설 제안'으로 만든 시설도 `cityTiles_066` 바닥 위에 emoji로 그린다.

## 소품 (iso-city/details/)

| 파일 | 그림 | 쓸 곳 |
|---|---|---|
| `cityDetails_010.png` | 나무 한 그루(32×45) | 숲, 공원에 더 올릴 때 |
| `cityDetails_001.png` ~ `004.png` | 정류장 지붕(네 방향) | 도로 타일 위에 올려 정류장 만들 때 |
| `cityDetails_000.png`, `005.png` ~ `007.png` | 가로등 | 꾸미기 |
| `cityDetails_008.png`, `009.png` | 붉은 벽 | 제방을 길게 이을 때 |

## 건물을 바꾸거나 더 만들고 싶다면

원본 조각은 다운로드 폴더의 `Isometric Buildings.zip`(Kenney, CC0, https://opengameart.org/content/isometric-buildings-1 )에 있다. 바닥 층(132×127)은 그대로 두고, 위층(99×85)은 35px씩 위로, 지붕은 맨 위층에 맞춰 가운데 정렬로 겹치면 된다.
