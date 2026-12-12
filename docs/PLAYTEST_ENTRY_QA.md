# 테스트 진입(?playtest) — Gear Knight 8·10·12사이클 관찰 모드

- 작성: 2026-12-12 (Asia/Seoul) · CLOCK TOWER 개발·QA 담당 (Pickle/Luna)
- 지시 근거: GPT 스레드 `V4 조사 및 계측 (4)`(`https://chatgpt.com/c/6b1d12c1-bd60-83ee-a2ff-ec6b00c34e4d`) 승인 — "B → C → A → D 순서로 진행 승인"
- 설계 근거: `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md` §4 (GPT 재요청 기준 5개)
- 기준선: `origin/main` `b0d7b01` · UI **Beta 4.2.11 유지**(배포 전이므로 버전을 올리지 않는다) · 작업 위치 `/workspace/BBS_boss_work`(브랜치 `boss-polish`)

## 1. 무엇을 만들었나

`?playtest=8` / `?playtest=10` / `?playtest=12`로 들어오면 타이틀을 건너뛰고 **기어 나이트 무한모드의 해당 사이클 1단계**로 바로 시작한다. 8·10·12사이클은 자연 진입으로는 각각 4분 30초·5분 59초·7분 28초가 걸려 반복 관찰이 불가능했다(H-02~H-04).

- 구현: `src/game/playtest.ts`(파싱) · `src/game/modes.ts`(`PlaytestConfig`) · `src/App.tsx`(진입) · `src/components/GearKnightBattle.tsx`(시작 사이클·TEST 표시·저장 차단)
- 검증: `tests/playtest.test.ts`(68건) · `scripts/playtestQa.mjs`(Playwright 23검사)
- 실행
  - 로컬: `npm run build` → `npx vite preview --host 127.0.0.1 --port 4180` → `http://127.0.0.1:4180/BBS/?playtest=8`
  - QA 자동화: `QA_URL=http://127.0.0.1:4180/BBS/ npm run qa:playtest`

## 2. 안전 계약 (GPT 재요청 5기준)

| 기준 | 구현 | 증거 |
| --- | --- | --- |
| ① `recordTarget: 'none'` | 무한모드 패배 저장 경로에서 `submitRun` 호출을 건너뛴다 | 패배 후 `clocktower.records.best.v1` **바이트 단위 동일** |
| ② 정식·최고 기록 불변 | 최고 기록을 읽지도 않고(`getBestRecord` 호출 차단) 비교·갱신하지 않는다 | HUD `최고 —`, 결과 화면 `TEST 모드 · 기록 미저장`, 저장소 동일 |
| ③ 업적·해금·통계 미반영 | 업적 평가 호출을 `!isPlaytest`로 막고 구원 기록(`saveRecord`) 경로에도 들어가지 않는다 | `clocktower.achievements.v1` **키 없음**(쓰기 0) |
| ④ TEST 배지 상시 | 헤더 `[TEST] 사이클 N · 단계`, HUD `TEST` 칩, 상태 줄 `TEST · 기록 미저장` | 인트로·전투·결과 스크린숏 |
| ⑤ 허용값만·무파라미터 무영향 | `8`·`10`·`12` 문자열만 통과. 중복 파라미터·`9`·`08`·`abc`·빈 값은 `null` → 기존 타이틀 | 23검사 중 6건이 거부 경로 |

- **일반 플레이 경로 무변경**: 파라미터가 없으면 `App`의 초기 화면·launch가 이전과 완전히 같다. 무한모드 시작 사이클 기본값도 `1`이다(`playtestStartCycle ?? 1`).
- **서버 요청 0**: 로컬 빌드에는 Supabase env가 없고, 실행 중 `supabase`·`/rest/v1`·`/auth/v1` 요청은 **0건**이었다.

## 3. 브라우저 실측 결과 (2026-12-12, 로컬 프로덕션 빌드)

환경: `vite build` 산출물(`index-C5TVRgjC.js`, 422.61kB / gzip 124.34kB) → `vite preview`(127.0.0.1:4180) → Playwright Chromium 1280×800.
원자료: `docs/data/playtest-qa/local-boss-polish/result.json` · 스크린숏 8장.

| # | 검사 | 결과 |
| --- | --- | --- |
| 1 | `?playtest=8`이 타이틀을 건너뛰고 전투 인트로로 진입 | PASS |
| 2 | 인트로 문구 `[TEST] 8사이클부터 …` | PASS |
| 3 | 인트로에 TEST 표시 | PASS |
| 4 | 1단계로 시작 | PASS |
| 5 | 인트로에서 최고 기록 비교 표시 없음(`최고 —`) | PASS |
| 6 | 전투 시작 후 `CYCLE 8` · TEST 배지 유지 | PASS |
| 7 | 전투 중 최고 기록 비교 줄 없음 | PASS |
| 8 | 가만히 둔 플레이가 패배까지 도달(결과 경로 실행) | PASS |
| 9 | 결과 화면 `TEST 모드 · 기록 미저장` | PASS |
| 10 | 결과 화면에 `최고 기록 갱신!` 없음 | PASS |
| 11 | 최고 기록 저장소 전후 **바이트 동일** | PASS |
| 12 | 업적 저장소 쓰기 0 | PASS |
| 13 | Supabase/기록 네트워크 요청 0 | PASS |
| 14 | 콘솔 오류 0 | PASS |
| 15~17 | `?playtest=12` 인트로 문구·`CYCLE 12`·TEST | PASS |
| 18~23 | `?playtest=9`·`?playtest=abc`·파라미터 없음 → 기존 타이틀, TEST 없음 | PASS |

**합계 23/23 통과.** 사망까지 걸린 시간과 피격 원인은 이 모드의 관찰 대상이지 판정 대상이 아니다(사람 플레이 0판 유지).

## 4. 단위 테스트 (68건)

`npm run test:playtest` — 허용 목록 고정 / `8`·`10`·`12` 해석 / `9`·`11`·`13`·`0`·`08`·`+8`·`8.0`·공백·`abc`·빈 값 거부 / 기술서가 `gearknight`·`endless`·`impossible`인지 / 허용값 밖 쿼리 거부 / 중복 파라미터 거부 / 8·10·12가 서로 다른 표 행(라벨·전환 대기)을 쓰는지 / 공격 창이 1사이클보다 긴지 / 무한모드 규칙(승리 없음·반격 없음) 유지.

## 5. 미검증·주의 (완료로 표시하지 않음)

- **사람 플레이 0판**: 이 모드는 관찰 도구일 뿐, H-02~H-04의 난이도·공정성 판정이 아니다.
- **실기기·세로 화면**: 1280×800 데스크톱 뷰포트만 확인했다.
- **실제 배포 사이트**: 로컬 빌드에서만 확인했다(Vercel 한도·배포 금지). 배포 시에는 GitHub Pages 경로 `https://surerjw.github.io/BBS/?playtest=8`로 다시 확인해야 한다.
- **버전**: 배포 번들에 이 기능이 포함되면 테스트 전용이라도 코드 변경이므로 **PATCH 증가(4.2.12)** 대상이다(GPT 지침). 지금은 배포하지 않았으므로 표기는 4.2.11이다.
- 패치노트에는 이 기능을 넣지 않았다(테스트 전용 경로이며 일반 사용자에게 노출하지 않는다).

## 6. 승찬님이 직접 확인하는 방법 (배포 후)

1. `https://surerjw.github.io/BBS/?playtest=8` (또는 `?playtest=10`, `?playtest=12`)
2. 화면에 `TEST`가 떠 있으면 기록이 저장되지 않는 관찰 모드다.
3. 패배하면 결과 화면에 `TEST 모드 · 기록 미저장`이 뜨고, 타이틀의 최고 기록은 그대로다.
4. 8·10·12사이클의 화면 밀도·안전 공간·피격 원인을 관찰해 기록지(`GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md` §5·§9)에 적는다.
