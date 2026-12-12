# 테스트 진입(?playtest) — Gear Knight 8·10·12사이클 · Void 최종 폭주 관찰 모드

- 작성: 2026-12-12 (Asia/Seoul) · CLOCK TOWER 개발·QA 담당 (Pickle/Luna)
- 지시 근거: GPT 스레드 `V4 조사 및 계측 (4)`(`https://chatgpt.com/c/6b1d12c1-bd60-83ee-a2ff-ec6b00c34e4d`) 승인 — "B → C → A → D 순서로 진행 승인"
- 설계 근거: `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md` §4(8·10·12) · `docs/VOID_UNVERIFIED_ITEMS_CMD028.md` §3(폭주)
- 기준선: `origin/main` `b0d7b01` · UI **Beta 4.2.11 유지**(배포 전이므로 버전을 올리지 않는다) · 작업 위치 `/workspace/BBS_boss_work`(브랜치 `boss-polish`)

## 1. 무엇을 만들었나

| 값 | 진입 | 목적 | 허용 문자열 |
| --- | --- | --- | --- |
| `?playtest=8`·`10`·`12` | 기어 나이트 무한모드 해당 사이클 1단계 | H-02~H-04(8·10·12 관찰) | `8`,`10`,`12` |
| `?playtest=rampage` | 보이드 불가능 최종 폭주(예고 120f + 5구간 1,374f) | H-02·H-06(폭주 1·2구간 압박) | `rampage` |

- 8·10·12사이클은 자연 진입으로 각각 4분 30초·5분 59초·7분 28초, 폭주는 불가능 4단계를 통과해야만 볼 수 있어 반복 관찰이 불가능했다.
- 구현: `src/game/playtest.ts`(파싱) · `src/game/modes.ts`(`PlaytestConfig` 유니온) · `src/App.tsx`(진입) · `src/components/GearKnightBattle.tsx` · `src/components/VoidBattle.tsx`
- 검증: `tests/playtest.test.ts`(91건) · `scripts/playtestQa.mjs`(Playwright 41검사)
- 실행
  - 로컬: `npm run build` → `npx vite preview --host 127.0.0.1 --port 4180` → `http://127.0.0.1:4180/BBS/?playtest=8` (`?playtest=rampage`)
  - QA 자동화: `QA_URL=http://127.0.0.1:4180/BBS/ npm run qa:playtest`

## 2. 안전 계약 (GPT 재요청 5기준 — 두 종류 공통)

| 기준 | 구현 | 증거 |
| --- | --- | --- |
| ① `recordTarget: 'none'` | 무한모드·불가능 패배/승리 저장 경로에서 `submitRun` 호출을 건너뛴다 | 패배 후 `clocktower.records.best.v1` **바이트 단위 동일** |
| ② 정식·최고 기록 불변 | 기어는 최고 기록을 읽지도 않고(`getBestRecord` 차단) 비교·갱신하지 않는다 | HUD `최고 —`, 결과 `TEST 모드 · 기록 미저장` |
| ③ 업적·해금·통계 미반영 | `evaluateGearRotorAchievement`·`evaluateVoidAchievement` 호출을 막고 `saveRecord` 경로에도 들어가지 않는다 | `clocktower.achievements.v1` **키 없음**(쓰기 0) |
| ④ TEST 배지 상시 | 기어: 헤더 `[TEST] 사이클 N · 단계`·HUD TEST 칩. 보이드: 헤더 `[TEST] 최종 폭주` + TEST 배지 | 인트로·전투·결과 스크린숏 |
| ⑤ 허용값만·무파라미터 무영향 | `8`·`10`·`12`·`rampage` 문자열만 통과. 중복·`9`·`08`·`Rampage`·`abc`·빈 값은 `null` → 기존 타이틀 | 39검사 중 8건이 거부 경로 |

- **일반 플레이 경로 무변경**: 파라미터가 없으면 `App`의 초기 화면·launch가 이전과 완전히 같다. 무한모드 시작 사이클 기본값 1, 불가능 진입 조건(`mode==='impossible' && stageNo===4`)도 그대로다.
- **4단계를 통과한 것으로 처리하지 않는다**: 폭주 테스트는 `bossHits`를 0으로 두고 `startRampage`만 직접 호출한다. 스테이지 클리어 판정·보스 피격 수·클리어 기록이 생기지 않는다.
- **서버 요청 0**: 로컬 빌드에는 Supabase env가 없고, 실행 중 `supabase`·`/rest/v1`·`/auth/v1` 요청은 **0건**이었다.

## 3. 브라우저 실측 결과 (2026-12-12, 로컬 프로덕션 빌드)

환경: `vite build` 산출물(`index-DYEiKz8z.js`, 423.79kB / gzip 124.65kB) → `vite preview`(127.0.0.1:4180) → Playwright Chromium 1280×800.
원자료: `docs/data/playtest-qa/local-boss-polish/result.json` · 스크린숏 16장.

### 3-1. Gear Knight 8·10·12 (23검사)

| # | 검사 | 결과 |
| --- | --- | --- |
| 1~5 | `?playtest=8` 타이틀 건너뛰기 · 인트로 `[TEST] 8사이클` · TEST · 1단계 · 최고 기록 비교 없음 | PASS |
| 6~7 | 전투 시작 후 `CYCLE 8`·TEST 유지, 비교 줄 없음 | PASS |
| 8~10 | 가만히 둔 판이 패배까지 도달, 결과 `TEST 모드 · 기록 미저장`, `최고 기록 갱신!` 없음 | PASS |
| 11~14 | 최고 기록 저장소 전후 바이트 동일 · 업적 쓰기 0 · Supabase 요청 0 · 콘솔 오류 0 | PASS |
| 15~17 | `?playtest=12` 인트로 문구·`CYCLE 12`·TEST | PASS |
| 18~23 | `?playtest=9`·`abc`·무파라미터 → 기존 타이틀, TEST 없음 | PASS |
| 24 | 결과 화면 `다시 도전`도 같은 테스트 모드(`CYCLE 8`·TEST)로 재시작 | PASS |

### 3-2. Void 최종 폭주 (17검사)

| # | 검사 | 결과 |
| --- | --- | --- |
| 1~3 | `?playtest=rampage` 타이틀 건너뛰기 · `[TEST]`·"4단계를 통과한 것으로 처리하지 않고" · 예고 2.0초·폭주 22.9초 표기 | PASS |
| 4~6 | 시작 직후 헤더 `[TEST] 최종 폭주` · "특이점이 임계를 넘었다" · 폭주 카운트다운 | PASS |
| 7~8 | 예고 2초 뒤 1구간(붕괴+반전) 진입, 2구간(궤도 폭풍)까지 진행 | PASS |
| 9~11 | 폭주 중 패배 도달 · 결과 `TEST 모드 · 기록 미저장` · `최고 기록 갱신!` 없음 | PASS |
| 12~15 | 최고 기록 저장소 동일 · 업적 쓰기 0 · Supabase 요청 0 · 콘솔 오류 0 | PASS |
| 16 | 폭주 `다시 도전`도 테스트 모드(`[TEST] 최종 폭주`)로 재시작 | PASS |
| 17 | `?playtest=Rampage`(대문자) 거부 → 기존 타이틀 | PASS |

**합계 41/41 통과.** 사망까지 걸린 시간과 피격 원인은 이 모드의 관찰 대상이지 판정 대상이 아니다(사람 플레이 0판 유지).

## 4. 단위 테스트 (91건)

`npm run test:playtest`
- Gear: 허용 목록 고정 / `8`·`10`·`12` 해석 / `9`·`11`·`13`·`0`·`08`·`+8`·`8.0`·공백·`abc`·빈 값 거부 / 기술서가 `gearknight`·`endless`·`impossible`인지 / 허용값 밖 쿼리·중복 파라미터 거부 / 8·10·12가 서로 다른 표 행(라벨·전환 대기) / 공격 창이 1사이클보다 긴지 / 무한모드 규칙 유지.
- Void: `rampage`만 통과(`Rampage`·`rampage `·`rampage=1`·`폭주` 거부) / `void`·`impossible`·`impossible` 기술서 / `startCycle` 없음 / 중복·혼합 거부 / **엔진 상수 그대로**(예고 120f, 구간 5개, 총 1,374f, 1구간 240f, 2구간 360f, 3구간 414f, 시작 프레임 0·240·600) / 불가능 규칙은 `battle`(컴포넌트가 차단).

## 5. 미검증·주의 (완료로 표시하지 않음)

- **사람 플레이 0판**: 이 모드는 관찰 도구일 뿐, H-02~H-04(기어)·H-02·H-06(보이드)의 난이도·공정성 판정이 아니다.
- **실기기·세로 화면**: 1280×800 데스크톱 뷰포트만 확인했다.
- **실제 배포 사이트**: 로컬 빌드에서만 확인했다(Vercel 한도·배포 금지). 배포 시 GitHub Pages 경로 `https://surerjw.github.io/BBS/?playtest=8`·`?playtest=rampage`로 다시 확인해야 한다.
- **폭주 후반 구간**: 서 있는 플레이가 1~2구간에서 사망해 3~5구간은 자동 캡처하지 못했다. 구간 시간표는 단위 테스트로 고정했지만 화면 캡처는 사람 플레이에서 확인해야 한다.
- **버전**: 배포 번들에 이 기능이 포함되면 테스트 전용이라도 코드 변경이므로 **PATCH 증가(4.2.12)** 대상이다(GPT 지침). 지금은 배포하지 않았으므로 표기는 4.2.11이다.
- 패치노트에는 이 기능을 넣지 않았다(테스트 전용 경로이며 일반 사용자에게 노출하지 않는다).

## 6. 승찬님이 직접 확인하는 방법 (배포 후)

1. `https://surerjw.github.io/BBS/?playtest=8` (또는 `=10`, `=12`) — 기어 나이트 8·10·12사이클 1단계
2. `https://surerjw.github.io/BBS/?playtest=rampage` — 보이드 최종 폭주 (예고 2초 → 폭주 22.9초)
3. 화면에 `TEST`가 떠 있으면 기록이 저장되지 않는 관찰 모드다.
4. 패배하면 결과 화면에 `TEST 모드 · 기록 미저장`이 뜨고, 타이틀의 최고 기록은 그대로다. `다시 도전`도 같은 테스트 모드로 다시 시작한다.
5. 8·10·12사이클은 기록지(`GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md` §5·§9), 폭주는 `VOID_UNVERIFIED_ITEMS_CMD028.md` §3의 H-02·H-06 항목에 적는다.
