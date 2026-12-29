# Beta 6.5.1 릴리스 준비 — 기록·업적 화면 개선과 전투 성장 확인 (CMD-20261225-060)

- 작성·실행: 피클(CLOCK TOWER 개발·QA 담당) · 2026-12-30 (Asia/Seoul)
- 작업 구분: **`CMD-20261225-060` — Beta 6.5.1 기록·업적 UX 통합 최종 검증 및 조건부 자율 배포** (`P0-A~D → P1 → P2 전 게이트 충족 → P3 자율 배포 → P4 양쪽 라이브 스모크 117/117 → P5 보고`)
- 기준 라이브: **Beta 6.5.0 `1d2855d`** · 배포 직전 `origin/main` **`db61d1f`** → 배포 후 **`c0cd587`**
- 격리 worktree: `/workspace/BBS_beta_651_release_cmd060` · 브랜치 **`tmp/beta-651-release-cmd060`** (통합 후보 체인 `b785c8b` 위에 P0-A 보완 커밋 → 릴리스 커밋)
- 커밋 구성: 통합 후보 체인 `5270869`(RC-03 `24393d9` + RC-01 `0227dba` + 문서) → `428853c`(P4 문구) → `6502fce`(RC-02) → `764b19c`·`020740e`·`b785c8b`(문서) → **`9d1ba0f`** (CMD-060 P0-A 필수 보완 2건 + 영구 회귀 38건, 별도 소규모 커밋) → **`c0cd587`** (릴리스: 타이틀 `Beta 6.5.1` · 패치노트 최상단 `Beta 6.5.1` 「기록·업적 화면 개선과 전투 성장 확인」·`사용성 개선`·`Sparkles`·`2026.12.30 01:15 KST`·GPT 승인 5항 원문·기존 47항목 보존 **총 48항목**; `PatchNotesModal.tsx`·`TitleScreen.tsx`·`tests/recordsSummaryUxCmd058.test.ts`(F2 버전 계약만 갱신) — 게임 로직 변경 0)
- 산출물: 본 문서 · `docs/data/beta-651/{release,live}/` · `scripts/beta651{ReleaseQa,SubmitRaceQa,ResultQa,MultiTabQa,StorageQa,SummaryQa,NavQa,PerfMatrix,StaticEvidence,GateTests,LiveQa,LiveShots}.mjs` · `tests/recordsGrowthReleaseCmd060.test.ts`(38건) · `NEXT_UPDATE_PLAN_20261229.md`·`DEVELOPMENT_ROADMAP.md`·`CHANGELOG.md`·`AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`·`GPT_TO_PICKLE.md` 갱신

---

## 0. 한 장 요약

| 영역 | 결과 |
|---|---|
| **P0-A 필수 보완 2건 (`9d1ba0f`)** | ① `previousReadable` 을 **제출 전** 파일 상태(`readStatus 'ok' && !readOnly`)로 `submitRun` 안에서 확정({SubmitResult} 5개 반환 경로 포함) → `outcomeFromSubmit` 은 재계산 없이 그대로 전달 · `reconcileBestOutcome` 은 스프레드로 보존(제출 후 정상화·저장 성공·reconcile 로 불변). ② 확인 불가 이전 기록은 최초/갱신 대신 **unconfirmed** — 제목 **`이번 전투 기록`** + 보조 **`기존 기록과 비교할 수 없습니다.`** (읽기 전용·유효하지 않은 제출은 기존대로 `unavailable`, 정상 확인 기록의 갱신 문구는 유지). **영구 회귀 38/38**(`tests/recordsGrowthReleaseCmd060.test.ts`). |
| **P0-B 추가 검증** | 두 독립 페이지 **실제 submitRun 경쟁 9/9** · 릴리스 보완 브라우저 QA **36/36** (4보스 손상 원문 unconfirmed·저장소 불가 unconfirmed·결과 버튼 Enter/Space 일반·불가능·연습 회귀·cycle12 업적 표시) · MirrorBattle 해시 가드 범위 확인(result 표시·Enter 양보·readOnly reconcile 외 0) · `chrono.cycle12.cleared` 지급 경계·표시 보존 · 결과 QA **61/61** · 다중 탭 **8/8** · RC-03 **54/54** · RC-01 **42/42** · 접근성·동선 **24/24** · 연습 **674/674** · 미러 고급 옵션 **125/125** · 일시정지 경계 **217/217** · 반격 전용 연습 실제 rAF **343/343**. |
| **P0-C 누적 성능** | Lowend 6× **12회 교대**: 타이틀 129.9→132.1ms(**+1.7%**, paired **+3.5ms**) · 패턴 연습 진입 544.5→544.5ms(0%, paired +10.3ms). Desktop·Mobile 4×·Lowend 6× 3~5회 교대: 타이틀 desktop −2.7%·mobile −16.1%·lowend +0.15%, 연습 진입 0%/−0.95%/−16.7%, 4보스 최초 진입·재입장·결과 진입·연습 0~±17%(절대 수십 ms·3회↔5회 방향 반전) → **반복되는 중대 회귀 없음**. 초기 JS +1,238 B와 지연 청크 실제 전송 비용 분리(§3-3). |
| **P0-D 문서·롤백** | 문서 정정 2건(CMD-058 paired −0.6ms 기준 / `chrono.cycle12.cleared` 존재) 반영 · `NEXT_UPDATE_PLAN_20261229.md` 현행 상태 갱신 · **전체 역순 revert → `db61d1f` 대비 `src public package.json tests index.html` 0줄** (`c0cd587`·`9d1ba0f`·`6502fce`·`428853c`·`0227dba`·`24393d9`). |
| **P1 릴리스 편집** | `Beta 6.5.1` (PATCH) · 제목 `기록·업적 화면 개선과 전투 성장 확인` · 태그 `사용성 개선` · 아이콘 `Sparkles` · GPT 승인 5항 원문 · 게시 시작 **`2026.12.30 01:15 KST`** · 기존 47항목 보존 **총 48항목** · 변경 3파일(게임 로직 0). |
| **P2 최종 게이트 24/24** | 공식 **41스위트 16,299건 전부 rc=0**(기존 40스위트 16,261건 스위트별 보존 + 신규 `records-growth-release-cmd060` 38건 · `mirror-generator` 255/197.0s) · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120=기준선 · build `index-DU0MFv0r.js` **304,080 B** · 음원 5 SHA 불변 · Glitch/Root 0 · DB 쓰기 0 · 역순 revert 0줄. |
| **P3 자율 배포** | `git push origin HEAD:main` **`db61d1f..c0cd587` 일반 fast-forward**(01:13:56–01:14:02 KST · force 0 · 태그 0) → Actions `Deploy to GitHub Pages` **run `52561203943` success**(created 01:14:05 · updated **01:14:52 KST**) → **Pages `index-B2z8xK_C.js` 428,602 B(`54ac214f…`) / Vercel `index-DU0MFv0r.js` 304,080 B(`06ac5ff3…` = 로컬 env-less 빌드와 바이트 동일)** · 게시 시작 **`2026.12.30 01:15 KST`**(Pages 완료 01:14:52 · Vercel 반영 확인 01:15:16 KST). |
| **P4 양쪽 라이브 스모크** | `scripts/beta651LiveQa.mjs` = 기존 Beta 6.5.0 **100체크 계약 보존** + Beta 6.5.1 신규 **17항(101~117)** = **117체크**. **Pages 117/117 · Vercel 117/117 `ok:true`** · DB 쓰기 0(Pages GET 60 읽기만 / Vercel 0) · 예기치 않은 콘솔·페이지 오류 0(Vercel 예상 환경 오류 5건 `expectedEnvlessDbErrors: 5` 별도 유지) · 실패 요청 0 · 스크린숏 자동 QA Pages 38장·Vercel 20장 + 대표 추가 촬영 Pages 3장·Vercel 1장(총 Pages 41장·Vercel 21장) → `docs/data/beta-651/live[/vercel]/` · **Vercel F-07**: 내부 `Supabase environment variables are not configured` 문구 0, 새 안내 `이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.` 표시를 실제 스크린숏으로 확인. |
| **미검증 유지** | 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 600초 단일 실제 rAF·10분 자연 생존 · 실제 Supabase 쓰기 · Web Locks 미지원(`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · 미러 밸런스 동결·BAL-06 성능 보류 · Glitch/Root 보류. |

---

## 1. P0-A — 필수 보완 2건 (커밋 `9d1ba0f`)

### 1-1. ① `previousReadable` 제출 전 스냅숏 확정
- **변경(`src/lib/bestRecords.ts`)**: `SubmitResult` 에 `previousReadable: boolean` 추가. `submitRun` 첫 줄에서 `const preSubmitReadable = file.readStatus === 'ok' && !file.readOnly;` 로 **제출 전 파일 상태**를 확정하고 5개 반환 경로 모두에 포함(유효하지 않은 제출·읽기 전용은 `false`, 나머지 `preSubmitReadable`). `outcomeFromSubmit` 은 `previousReadable: result.previousReadable` 그대로 전달(제출 후 `result.file.readStatus` 재계산 0). `reconcileBestOutcome` 은 `...outcome` 스프레드로 보존(재기록 0).
- **효과**: 손상 원문·저장소 불가처럼 제출 전 기록을 확인할 수 없었던 제출은, 제출 과정에서 저장 원문이 복구되어 반환 파일이 정상(`readStatus 'ok'`)이 되어도 `previousReadable=false` 로 남는다. 반대로 첫 제출이 저장을 정상화한 뒤의 **다음** 제출은 그 시점 상태(`ok`)를 새로 본다(제출 전 기준).

### 1-2. ② 확인 불가 이전 기록 표시 — unconfirmed
- **변경(`src/lib/recordsGrowth.ts`·`src/components/ResultGrowth.tsx`)**: `compareGrowth` 분기 순서 `unavailable(readOnly || thisRun===null)` → **`unconfirmed(!previousReadable)`** → `first/improved/tie/missed`. 상수 `GROWTH_UNCONFIRMED_LABEL = '이번 전투 기록'` · `GROWTH_UNCONFIRMED_DETAIL = '기존 기록과 비교할 수 없습니다.'`. `ResultGrowth` 의 `unavailable` 분기에서는 `최고 기록 갱신!` 문구를 제거하고 확인 가능한 최고 기록 줄만 표시(읽기 전용 안내는 기존 결과 화면 담당). 정상 확인 기록의 최초(`최초 기록`+`비교할 이전 기록 없음`)·갱신(`최고 기록 갱신!`+델타·도달)·동률·미달 문구는 그대로.
- **저장 상태**: 기존 RC-03 계약(`저장 대기 중`·`이 탭에만 보관 중`·`기록 읽기 전용 — 새 기록을 저장하지 않습니다`·`StorageLimitNotice`)을 그대로 동반 표시하며 '저장 완료' 문구 0 유지.

### 1-3. 영구 회귀 `tests/recordsGrowthReleaseCmd060.test.ts` — **38/38 PASS** (`npm run test:records-growth-release-cmd060`, `npm test` 체인 편입 → 41번째 스위트)
- **A1~A10 제출 전 스냅숏**: Web Locks 경로(모의 락)에서 손상 원문 제출 → `previousReadable false`·unconfirmed → 커밋으로 저장 원문 정상화(`readStatus ok`·저장 133000·백업 보존) → **정상화된 파일로 reconcile 해도 `previousReadable false`·unconfirmed 유지** → 다음 제출(제출 시점 `ok`)은 `previousReadable true`·improved +17초. 레거시 동기 경로도 동일(제출 반환 파일 `corrupt` → 정상 파일 reconcile 불변).
- **A11~A15**: 저장소 불가(memory) unconfirmed · 상위 스키마 읽기 전용 unavailable · 유효하지 않은 제출 unavailable · 정상 빈 저장소 최초 first·`previousReadable true` · 동률 반환도 `previousReadable` 포함.
- **B1~B11 문구 계약**: 두 상수 원문·기존 갱신/최초/동률 문구 보존·unconfirmed 는 first/improved/tie/missed 아님·방어 조건(best 존재해도 unconfirmed 유지)·정상 갱신/최초 유지·읽기 전용 unavailable·thisRun null unavailable.
- **C1~C12 소스 계약**: `preSubmitReadable` 이 `file.readOnly` 분기보다 앞 · submitRun 반환 5곳 중 false 2·preSubmitReadable 3 · `outcomeFromSubmit` 에 `readStatus` 미참조 · reconcile 재기록 0 · 분기 순서 · unconfirmed 는 `thisRun` 만 · unavailable 분기에 `GROWTH_NEW_BEST_LABEL` 0 · 최고 기록 갱신 문구는 improved 1곳 · 전투 컴포넌트 하드코딩 0 · 저장 JSON 스냅숏 필드 0 · package.json 편입.
- **기존 CMD-059 테스트 계약 갱신(승인 계약)**: A42(조회 불가 → unconfirmed) · B28(손상 원문 → unconfirmed) · B30(저장소 불가 → unconfirmed) · C1/C2/C3(previousReadable 필드·전달·5경로) · C12(unconfirmed 분기) · C17(체인). CMD-058 F2 `Beta 6.5.0 유지` → `Beta 6.5.1 릴리스`(릴리스 편집 커밋에 포함). 테스트 삭제 0.

---

## 2. P0-B — 다중 탭 실제 제출 경쟁·회귀 검증

### 2-1. 두 독립 페이지 실제 `submitRun` 경쟁 QA — **9/9 PASS** (`docs/data/beta-651/release/submit-race-qa.json` · `scripts/beta651SubmitRaceQa.mjs` · 같은 브라우저 컨텍스트 공유 localStorage·실제 Web Locks · env-less 후보 빌드)
- **Q1 다른 시간 경쟁**(시드 1:00·다른 보스 void 1:30 보존 · A 2:00·B 2:30 동시 무한모드 패배 → 실제 `submitRun`): 최종 저장 **chrono 2:30 레코드 1개** · void 시드 보존·전체 2개 · 백업 0 · **열세 A 결과 화면 갱신 주장 철회**(`최고 기록 갱신!` 0 · `최고 기록 2:30` · `기존 최고 대비 −30초`) · 우세 B `최고 기록 갱신!`(+30초 또는 +1분 30초) · 저장 최상위 키 `records,schemaVersion,updatedAt` 만·`previousReadable` 비저장.
- **Q2 동률 경쟁**(1:00 시드 · A 2:13 · B 2:13): 저장 2:13 1개(동률은 기존 기록 유지·덮어쓰기 0) · 한쪽 갱신(1)·다른 쪽 동률(1) · 백업 0.
- **Q3 저장 키 불변**: `clocktower.records.best.v1`·`clocktower.achievements.v1` 외 신규 저장 키 0 · DB 요청 0 · pageError 0.

### 2-2. 릴리스 보완 브라우저 QA — **36/36 PASS** (`docs/data/beta-651/release/release-fix-qa.json` · `scripts/beta651ReleaseQa.mjs` · env-less 최종 트리 빌드 · shots 3장)
- **F1~F3 4보스 손상 원문 ×4**: 각 보스 무한모드 패배 → 결과 화면 **`이번 전투 기록` + `기존 기록과 비교할 수 없습니다.`** · `최고 기록 갱신!` 0 · `최초 기록` 0 · `이전 최고` 0 · 저장 133000·백업 보존 · **제출 후 정상화(reconcile) 후에도 unconfirmed 유지** · 거짓 성공 0.
- **F4 저장소 불가(메모리 보관)**: unconfirmed + `이 탭에만 보관 중` 동반·갱신 문구 0.
- **K1~K6 결과 버튼 Enter·Space 회귀 — 4보스 × 일반(보통)·불가능·연습**:
  - 일반: `다시 도전` 포커스+Enter → 재시작 인트로(canvas 1) · 포커스 없음 Enter 2회 반복 → 기존 재도전 1회·중복 전투 시작 0.
  - 불가능: `타이틀로` 포커스+Enter → 타이틀 복귀.
  - 연습(패턴 연습): `같은 패턴 다시` 포커스+Enter → 같은 패턴 재시작 · `타이틀로` 포커스+Enter → 타이틀.
  - Space 기존 계약 유지(`다시 도전` 포커스에서도 전역 Space 는 버튼 네이티브 활성화 없음·중복 시작 0).
- **C1~C2 `chrono.cycle12.cleared` 표시 보존**: 획득 업적 시드(12사이클 4단계) → 타이틀 통합 카드에 **`영원의 지배자`** 표시 · 미획득 히든 3종(사건의 지평선·시간의 틈새·붕괴 직전 등) 이름 누출 0.
- env-less 빌드의 보이드 일반·불가능 서버 저장 시도는 기존 F-07 계약대로 콘솔 `ServerRecordsUnavailableError` 3건(예상 환경 콘솔, unexpected 0) · DB 요청 0 · pageError 0.

### 2-3. `MirrorBattle.tsx` 해시 가드 갱신 범위 확인
- `git diff db61d1f..c0cd587 -- src/components/MirrorBattle.tsx` = **17줄 변경(7+/…)** 뿐: `ResultGrowth` import 1 · `reconcile` 비교에 `readOnly` 추가 1 · 결과 오버레이 Enter 양보 3줄 · `ResultGrowth` 렌더 1 + 읽기 전용 안내·`bestSaveStateLabel` 게이트(CMD-057/059) — **결과 표시·입력 분기 외 미러 전투 코드 변경 0**.
- 해시 가드 2개(`tests/keyboardFocusCmd055.test.ts`·`tests/counterPracticeCmd054.test.ts`)는 CMD-057·CMD-059 승인 계약 주석과 갱신된 해시(`79d766b7…`)만 기록 — 스위트 통과(87/87·301/301).

### 2-4. 기존 회귀 재실행(최종 트리 빌드 · `docs/data/beta-651/release/`)
| 검사 | 결과 | 비고 |
|---|---|---|
| 결과 브라우저 QA(CMD-059 61계약) | **61/61** | `result-qa/result-browser-qa.json` · B3 검사에 신규 문구 계약 반영(동일 61건) · dbRequests 0·pageErrors 0·consoleErrors 0 · 레이아웃 8 |
| 다중 탭 R1~R4(CMD-059 8계약) | **8/8** | `multitab-qa/multitab-reconcile-qa.json` |
| RC-03 저장 상태 회귀(CMD-057 54계약) | **54/54** | `storage-qa/storage-regression.json` |
| RC-01 통합 카드 회귀(CMD-058 42계약) | **42/42** | `summary-qa/summary-regression.json` (mock-dist 503 모의 1건 포함) |
| 접근성·동선(CMD-058 24계약) | **24/24** | `nav-qa/navigation-qa.json` |
| 연습 QA 674 (CMD-051) | **674/674** | `practice-qa/` 455+115+104 — 기록·업적 오지급 0 |
| 미러 고급 옵션 복원(CMD-052 125) | **125/125** | `extra-qa/mirror-advanced.json` |
| 일시정지·환경 경계(CMD-052 217) | **217/217** | `extra-qa/pause-boundary.json` |
| 반격 전용 연습 실제 rAF(CMD-055) | **343/343** | `extra-qa/browser-qa-{chrono,gearknight,void}.json` 114+114+115 |

---

## 3. P0-C — 누적 성능·전송 비용 (`docs/data/beta-651/release/perf/` · `scripts/beta651PerfMatrix.mjs`)

기준: **Beta 6.5.0 `1d2855d` env-less dist**(`/workspace/BBS_beta_650_release_cmd055/dist`, `index-DEuNESwI.js` 302,842 B `22aedd24…`) vs **Beta 6.5.1 최종 후보 dist**(`index-DU0MFv0r.js` 304,080 B `06ac5ff3…`). 같은 세션 교대(회차마다 순서 반전).

### 3-1. Lowend 320×568 dpr2 CPU 6× · 12회 교대 (`lowend-focus-live-vs-cand.json` · 기존 CMD-059 12회 하네스 그대로)
| 지표 | Beta 6.5.0 | Beta 6.5.1 | 변화 |
|---|---|---|---|
| 타이틀 조작 가능(중앙값) | 129.9 ms [106.3–142.4, p95 139.8] | 132.1 ms [p95 141.8] | **+1.7% (+2.2 ms) · paired 중앙값 +3.5 ms** |
| 기존 패턴 연습 진입 | 544.5 ms [p95 579.2] | 544.5 ms [p95 609.4] | **0.0% · paired +10.3 ms** |
| 연습 진입 프레임 | median 17.5 · over33 31 · over50 12 | (동일 대역) | — |
| 진입 중 long task | 10회 중 10회·최대 70 ms | 10회 중 7회·최대 72 ms | 악화 아님 |
| 연습 진입 중 자산 요청 | title.mp3·BossBattle·RotateNotice·counterPractice·gearKnightCurve | 동일 5종(청크 해시만 변경) | 동일 |

### 3-2. Desktop / Mobile 4× / Lowend 6× 3~5회 교대 (`perf-matrix-{desktop,mobile,lowend}.json`)
| 환경(회차) | 타이틀 interactive | 패턴 연습 진입 | 4보스 최초 진입(chrono/gear/void/mirror) | 재입장(chrono) | 결과 화면(chrono) |
|---|---|---|---|---|---|
| Desktop 1280×800·CPU 1× (3회) | 40.7→39.6 ms (−2.7%) | 179→179 ms (0%) | 75→73·49→50·52→50·49→52 ms | 51→48 ms | 49→48 ms |
| Mobile 390×844·dpr2·CPU 4× (5회) | 94.4→79.2 ms (−16.1%) | 211→209 ms (−0.95%) | 304→272·119→124·157→158·118→112 ms | 238→248 ms (+4.2%) | 159→160 ms (+0.63%) |
| Lowend 320×568·dpr2·CPU 6× (5회) | 131.9→132.1 ms (+0.15%) | 282→235 ms (−16.7%) | 464→419·202→194·308→330·178→190 ms | 373→376 ms (+0.8%) | 236→222 ms (−5.9%) |

- **5% 이상 변화 검토**: Mobile 결과 화면(gear 132→149 ms +17 ms · void 136→147 ms +11 ms)과 Lowend 일부 최초 진입(미러 +12 ms·보이드 +22 ms)이 5% 안팎~13%로 나왔으나 **절대 수십 ms**이며, 같은 지표가 3회 측정(§첫 실행, `perf-matrix-*` 덮어쓰기 전 기록: lowend result:chrono 205→238 ms +33 ms)과 5회 측정(−14 ms)에서 **방향이 뒤집힘** — rAF 정렬·스로틀링 변동 대역으로 판단. **반복되는 중대 회귀는 확인되지 않았다.**
- long task: desktop 0/0 · mobile 8→5회(최대 165→66 ms) · lowend 23→14회(최대 167→107 ms) — 악화 없음.
- 결과 화면(미러, 가상 충돌 대기 포함) 2,10x ms대는 강제 패배 후 자연 충돌 대기 고정 비용 — 양쪽 동일.
- 기존 추적 항목 유지: `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING: MONITOR_NEXT_RELEASE`(12회 +1.7%·paired +3.5 ms·절대 2 ms) · `LOWEND_PRACTICE_ENTRY_LATENCY_FOLLOWUP_PENDING: CLOSED_NOT_REPRODUCED` 유지.

### 3-3. 초기 JS·지연 청크 실제 전송 비용 분리 (`static.json`·`bundle.json`·`perf-matrix-*/costByStage`)
- **초기 JS(항상 전송)**: `302,842 → 304,080 B` **+1,238 B (+0.41%)** · gzip(level 9) 90,371→90,930 B **+559 B** — 목표 +1.5 KB 이내(+1,536 B). CSS 41,438→41,381 B(**−57 B**).
- **지연 공유 청크(첫 전투 진입 시 1회, 4보스 공용)**: `RotateNotice.js` 26,275→**30,217 B (+3,942 B · gzip +1,151 B)** — RC-02(+3,705) + CMD-060 P0-A(+237). 초기 index 미포함.
- **보스별 지연 청크**: BossBattle 41,680→41,773(+93) · GearKnightBattle 39,740→39,727(−13) · VoidBattle 55,548→55,470(−78) · MirrorBattle 55,487→55,582(+95) — 합 +97 B.
- **단계별 실제 로드 자산(비압축 자산 바이트 합계 — 네트워크 압축 전송량과 동일하지 않음)**: 타이틀→첫 보스 진입 총합 = base `344,280 + 99,086 = 443,366 B` vs cand `444,102 + 4,480 = 448,582 B` (**+5,216 B** = 초기 JS +1,238 + 지연 공유 청크 +3,942 + BossBattle +93 − CSS −57, 검산 일치). 지연 청크 요청 시점이 load 직후라 title/첫 진입 중 어느 단계에 잡히는지는 회차에 따라 달라(§비교) 단계 합산으로 보고.
- **재입장·결과 화면 진입·연습 화면 전환**: 신규 로드 자산 **0 B**(모듈 캐시 재사용 — 4보스 전부). gearKnightCurve 4,480 B 불변.
- 요청 시점: 타이틀 load 직후 공유·보스 지연 청크 요청(양쪽 동일) · 패턴 연습 클릭 시 `title.mp3`만.

---

## 4. P0-D — 문서 정정·계획서 갱신·전체 롤백

### 4-1. 보고서 정정 2건(측정 원자료 불변 · 과거 보고서 본문은 역사 기록으로 보존)
- **A. CMD-059 보고서 §7-3 "직전 CMD-058 12회는 라이브 대비 −0.6 ms"** → 비교 기준 오기. CMD-058의 **−0.6 ms 는 RC-03 기준과 RC-01 후보 사이의 paired 값**이다(라이브 대비 아님). CMD-059 원자료 `perf/lowend-focus-rc01-vs-cand.json`·`lowend-focus-live-vs-cand.json` 만 사용.
- **B. CMD-059 보고서 §12 "무한모드 업적 0"** → 오기. 크로노에 기존 무한모드 12사이클 완료 업적 **`chrono.cycle12.cleared`(「영원의 지배자」)** 가 존재한다. 기존 지급 조건(`chronoCurve` `cycle === 12 && stageNo === 4` endCycle → `BossBattle` `grantAchievement`)·저장 경로 유지, 신규 업적 0. 지급 경계는 기존 `chronoCurve`(11사이클 비지급·12사이클 4단계 지급·13사이클 비지급) 테스트 404건과 업적 시스템 51건·`achievementIntegrity` 121건 통과로 확인, 결과·타이틀 표시는 릴리스 보완 QA C1/C2(§2-2)·라이브 101(§7)로 확인.

### 4-2. `NEXT_UPDATE_PLAN_20261229.md` 현행 상태 갱신
- 현재 라이브 Beta 6.5.1 `c0cd587`·게이트 24/24·41스위트 16,299건·Pages/Vercel 117/117·축 4(기록·업적 UX) **Beta 6.5.1 라이브 완료**·축 5(무한모드 콘텐츠) LC-04 라이브 반영·다음 대기열(LC-01 → LC-02 → LC-05 → 재평가) 명시. 과거 계획서·보고서 삭제 0.

### 4-3. 전체 역순 revert 검증 (`docs/data/beta-651/release/revert-check.json`)
- 임시 worktree(`--detach c0cd587`)에서 `git revert --no-commit c0cd587 9d1ba0f 6502fce 428853c 0227dba 24393d9` (릴리스·P0-A·CMD-059 RC-02·P4·CMD-058 RC-01·CMD-057 RC-03 역순) → **충돌 0**.
- `git diff --cached db61d1f -- src public package.json tests index.html` → **0줄 · 0파일**. QA 원자료·문서·스크립트는 제품 커밋 밖이라 보존. 실제 사용자 기록·업적 삭제 0.

---

## 5. P1 — 릴리스 편집 (`c0cd587`)

- `TitleScreen.tsx`: `Beta 6.5.0` → **`Beta 6.5.1`**(1줄).
- `PatchNotesModal.tsx`: 최상단 `Beta 6.5.1` — 제목 **`기록·업적 화면 개선과 전투 성장 확인`** · 태그 **`사용성 개선`** · 아이콘 **`Sparkles`**(기존 `lucide-react` 의존성, 추가 의존성 0) · **`2026.12.30 01:15 KST`** · **GPT 승인 5항 원문 그대로**:
  1. 타이틀 화면에서 보스별 무한모드 최고 생존 시간, 도달 기록 및 획득한 업적을 한눈에 확인할 수 있도록 개선했습니다.
  2. 무한모드 결과 화면에서 이전 최고 기록과 이번 기록을 비교할 수 있도록 개선했습니다. 최초 기록, 최고 기록 갱신, 동률 및 미달을 구분하고, 비교 기준이 다른 도달 기록은 별도로 표시합니다.
  3. 기록 및 업적의 저장 대기, 임시 보관, 읽기 전용 상태와 기록 확인이 불가능한 상황에 대한 안내를 개선했습니다.
  4. 기록·업적 영역의 글꼴 크기 대응과 결과 화면의 키보드 조작 편의성을 개선했습니다.
  5. 기존 전투 난이도, 공격 패턴, 판정, 음원, 기록 및 업적의 저장 방식은 변경되지 않았습니다.
- 기존 47항목 보존 **총 48항목**(기존 날짜 소급 수정 0). 변경 파일 3개(게임 로직 0 · `tests/recordsSummaryUxCmd058.test.ts` F2 버전 계약만 Beta 6.5.1로 갱신).

---

## 6. P2 — 최종 릴리스 게이트 (`release/gate.json` **24/24** · `gate/runlogs/`)

| 검사 | 결과 |
|---|---|
| 공식 테스트 | **41스위트 16,299/16,299 전부 rc=0** — 기존 40스위트 16,261건 스위트별 동일 보존 + 신규 `records-growth-release-cmd060` 38건 (`mirror-generator` 255/197.0s) |
| frame-pacer | 64/64 |
| typecheck | 0 errors |
| ESLint | `src` 0 errors(기존 warning 1 BossBattle exhaustive-deps) · 신규 0 · 전체 **120 problems = 기준선** |
| Vite build | 성공 `index-DU0MFv0r.js` **304,080 B** · `PatchNotesModal-C3LUjTUU.js` · CSS 41,381 B |
| 초기 JS | 라이브 302,842 → 304,080 B **+1,238 B(+0.41%)** (목표 +1.5 KB 이내) · gzip +559 B |
| 지연 청크 | 공유 RotateNotice +3,942 B · 4보스 +97 B · 재입장/결과/연습 추가 0 |
| 기존 브라우저 QA | 61/61 · 8/8 · 54/54 · 42/42 · 24/24 · 674/674 · 125/125 · 217/217 · 343/343 · **보완 36/36 · 경쟁 9/9** |
| 저장 키·스키마·락·백업 | 불변 · 신규 저장 키 0 · 스냅숏 비저장 · 추가 구독자 0(4보스 각 1회) |
| 히든 업적 | 미획득 비노출·기존 지급 조건 유지·`chrono.cycle12.cleared` 표시 보존 |
| 저장 상태 안내 | 거짓 성공('저장 완료') 문구 0 |
| 음원 5트랙 | SHA-256 불변(db61d1f 대비) |
| Glitch/Root | 누적 diff 추가 줄 0 · dist 스캔 히트 0 · 미출시 노출 0 |
| 운영 DB | 쓰기 0 (로컬 QA 전부 차단/모의 · 라이브 Pages GET 60 읽기만 / Vercel 0) |
| 롤백 | 역순 revert → db61d1f과 0줄 0파일 |

---

## 7. P3 — 자율 배포

- `git fetch origin` → `origin/main` **`db61d1f`** 변동 0 · ancestor 검증 OK.
- `git push origin HEAD:main` **`db61d1f..c0cd587`** 일반 fast-forward — **01:13:56–01:14:02 KST** · force 0 · 태그 0.
- GitHub Actions: `Deploy to GitHub Pages` **run `52561203943`** (head `c0cd587`) — created 01:14:05 · **completed success 01:14:52 KST**.
- 라이브 반영: **Pages `index-B2z8xK_C.js` 428,602 B(`54ac214f…`)** — 번들에 `Beta 6.5.1` 1회·`Beta 6.5.0` 0회 · **Vercel `index-DU0MFv0r.js` 304,080 B(`06ac5ff3…`) = 로컬 env-less 빌드와 바이트 동일** · Vercel 번들에 새 F-07 안내 문구 포함.
- 게시 시작 시각 **`2026.12.30 01:15 KST`** (Pages Actions 완료 01:14:52 · Vercel 반영 확인 01:15:16 KST — 패치노트 표기와 일치).
- 환경별 빌드 차이: Pages 는 Supabase env 포함 빌드(428 KB대) · Vercel 은 env-less(304,080 B · F-07 안내).

---

## 8. P4 — 양쪽 라이브 스모크 (`scripts/beta651LiveQa.mjs` = 기존 100 계약 보존 + 신규 17항 = **117**)

- **Pages 117/117 `ok:true`** · **Vercel 117/117 `ok:true`** · DB 쓰기 0(Pages GET 60 읽기만 / Vercel 0) · 예기치 않은 콘솔 오류 0(Vercel은 env-less 빌드의 예상 환경 오류 5건이 `expectedEnvlessDbErrors: 5`로 별도 계수됨) · 페이지 오류 0 · 실패 요청 0 · 스크린숏: `live-qa.json` 자동 촬영 Pages 38장·Vercel 20장, 대표 추가 촬영(beta651LiveShots.mjs) Pages 3장(`40-title-records-card-beta651-full.png`·`42-result-growth-improved-beta651.png`·`44-mobile-390-title-records-card-beta651.png`)·Vercel 1장(`41-vercel-env-notice-beta651-full.png`) → 디렉터리 총 Pages 41장·Vercel 21장 → `docs/data/beta-651/live[/vercel]/live-qa.json`.
- **기존 100 계약(90~100 포함)**: 버전·패치노트 기대값만 Beta 6.5.1·확정 5항·48항목·`2026.12.30 01:15 KST`로 갱신해 전부 PASS(섹션 11의 47→48 항목 수 계약 포함). 패치노트 지연 로딩 0→1→재열기 1 · 4보스 로스터·전투·BGM·음원 5트랙 크기/길이 · 미지원 안내 · 락 거부/타임아웃 · 손상/상위 스키마 · 히든 비노출 · 검격 위험 범위 · 반격 라벨 캐시 · 연습 CX·PC-07(90~100) 전부 유지.
- **신규 101~117**:

| # | 검사 | 방법 | 결과 |
|---|---|---|---|
| 101 | 타이틀 4보스 통합 기록 카드 | 시드(chrono 3:04 5사이클 3단계 · 획득 업적 `영원의 지배자`·`완벽한 톱니바퀴`) → 카드 헤딩·보스 순서(크로노→기어 나이트→보이드→미러)·기록·획득 업적 표시·빈 카드 3개·미획득 히든 비노출 | PASS ×양쪽 |
| 102 | 무한모드 최초 기록 | 빈 시드 → `최초 기록`+`비교할 이전 기록 없음`, 갱신 문구 0, 저장 102000 | PASS ×양쪽 |
| 103 | 무한모드 갱신 | 1:40 → 2:13 (+33초)·도달 1사이클 1단계 → 2사이클 1단계·`+0초` 0 | PASS ×양쪽 |
| 104 | 밀리초 단위 향상 | 133000 → 133400 → `(+0.4초)`·`도달 동일`·동률 아님 | PASS ×양쪽 |
| 105 | 동률 | 같은 시간·같은 도달 → `이번 기록은 최고와 동률입니다.`·저장 syncId 보존 | PASS ×양쪽 |
| 106 | 미달 | 3:20 최고 vs 2:13 → `최고 기록 3:20 · 6사이클 1단계` + `기존 최고 대비 −1분 7초` | PASS ×양쪽 |
| 107 | 크로노 구/신 기준 혼재 | v1 3사이클 4단계 → v2 4사이클 1단계 → `도달 비교 없음 — … 구 기준 · 이번 4사이클 1단계`·화살표 0 | PASS ×양쪽 |
| 108 | 저장 대기(락 거부) | `저장 대기 중`+성장 비교(+33초) 유지·거짓 성공 0·영구 저장 100000 유지 | PASS ×양쪽 |
| 109 | 메모리 보관 | Web Locks 미지원 + 저장 실패 → `이 탭에만 보관 중`+StorageLimitNotice+성장 비교·저장 불변 | PASS ×양쪽 |
| 110 | 읽기 전용(상위 스키마) | `기록 읽기 전용 — 새 기록을 저장하지 않습니다`·갱신 문구 0·확인 가능한 최고 기록만·schema 2 불변 | PASS ×양쪽 |
| 111 | 손상 원문 | `이번 전투 기록`+`기존 기록과 비교할 수 없습니다.`·`최고 기록 갱신!` 0·백업 `{broken json`·저장 133000 | PASS ×양쪽 |
| 112 | 상위 스키마 빈 기록 문구 | 카드 ×4 `이 버전에서 확인 가능한 기록이 없습니다.`·옛 빈 문구 0 | PASS ×양쪽 |
| 113 | 다른 탭 높은 기록 철회 | 두 페이지 실제 submitRun(1:00 시드·2:00 vs 2:30) → 저장 2:30·A `최고 기록 2:30`·`기존 최고 대비 −30초`·갱신 0·B 갱신 | PASS ×양쪽 |
| 114 | 결과 버튼 키보드 | `다시 도전` 포커스 Enter 재시작·포커스 없음 Enter 재도전·`타이틀로` 포커스 Enter 타이틀 | PASS ×양쪽 |
| 115 | 모바일·큰 글꼴 레이아웃 | 320×568 20px·390×844 — 타이틀·결과 가로 넘침 0·버튼 화면 안 44px | PASS ×양쪽 |
| 116 | 비무한모드 비회귀 | 일반·불가능·패턴 연습(기록 미저장)·플레이테스트(`?playtest=8` TEST 모드·기록 미저장) 성장 비교 문구 0 | PASS ×양쪽 |
| 117 | Vercel F-07 안내 | 내부 `Supabase environment variables are not configured`·`오류 상세` 0 · Vercel 새 안내 `이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.` 표시(실제 스크린숏) | PASS ×양쪽 |

- 대표 스크린숏(`docs/data/beta-651/live/` · `/workspace/BBS_beta_651_release_cmd060/` 기준):
  - `01-title-beta651.png`(타이틀 Beta 6.5.1)
  - `02-patch-notes-beta651.png`(패치노트 Beta 6.5.1 · 5항)
  - `40-title-records-card-beta651.png`·`40-title-records-card-beta651-full.png`·`44-mobile-390-title-records-card-beta651.png`(통합 기록 카드)
  - `42-result-growth-improved-beta651.png`(무한모드 성장 비교 — 이전 최고 1:40 → 2:13 (+33초)·도달 상승) · `42-result-growth-missed-beta651.png`(미달)
  - `43-mobile-320-largefont-result-growth-beta651.png`(320 큰 글꼴 결과)
  - `vercel/41-vercel-env-notice-beta651.png`·`vercel/41-vercel-env-notice-beta651-full.png`(Vercel F-07 새 안내 문구)

---

## 9. 롤백 기준·절차

- 롤백 기준: **Beta 6.5.0 `1d2855d`** · 정확한 배포 직전 비교 기준 **`db61d1f`**.
- 절차: `git revert --no-commit c0cd587 9d1ba0f 6502fce 428853c 0227dba 24393d9` 역순 → `git diff --cached db61d1f -- src public package.json tests index.html` **0줄** 확인 → 일반 fast-forward push. 문서·QA 원자료·스크립트·사용자 저장 데이터 보존(제품 커밋 밖). 저장 스키마 변경 0이므로 롤백 시 사용자 기록·업적 영향 0.

---

## 10. 미검증·한계

- 사람 직접 플레이·청취 0 · Android/iOS 실기기 0 · Firefox/WebKit 0 · 하드웨어 GPU 0 · 물리 120/144Hz 0 · 600초 단일 실제 rAF 0 · 10분 자연 생존 0.
- 무한모드 패배 결과는 QA fiber 강제 패배(`__qaForceDefeat`) + 결정적 클록(`__qaPatchClock`) 주입 — 자연 플레이 아님(라이브 101~116 포함). 미러는 자연 충돌 대기(22초 한도).
- 성능은 headless Chromium 1세션 교대 표본(3·5·12회)이며 회차 변동 폭이 크다. 3회↔5회에서 일부 지표 방향이 뒤집혔다.
- 라이브 Vercel 은 env-less 빌드로 서버 전투 기록을 쓸 수 없어 F-07 새 안내를 표시한다(실제 Supabase 통합은 Pages env 빌드에서 확인).
- 라이브 스모크의 101~116 검사·대표 스크린숏은 격리 브라우저 컨텍스트에 로컬 저장 시드를 주입하고 `/rest/v1/**` 를 로컬 모의 응답으로 처리(운영 DB 무접촉).
- 브라우저 QA 원자료(결과 61·다중 탭 8·저장 54·요약 42·동선 24·연습 674·미러 125·경계 217·반격 343·릴리스 보완 36·경쟁 9)는 사전 amend 빌드(`index-CiHbnoPl.js`, `3192767`)에서 수집했고, 최종 릴리스 커밋 `c0cd587` 은 같은 코드에서 **패치노트 날짜 문자열 1곳만** 변경(`02:00 → 01:15 KST`, 동적 청크 참조로 index 해시만 변경)이다. 정적·번들·revert 증거와 라이브 117 검사는 최종 커밋 `c0cd587` 기준으로 수집했다.
- 미러 밸런스 `FROZEN_PENDING_USER_FEEDBACK` · BAL-06 `PERFORMANCE_HOLD` · Web Locks 미지원 다중 탭 유실 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING: MONITOR_NEXT_RELEASE` 유지 · Glitch/Root 보류 · 장시간 항목 유지.

---

## 11. GPT 검수 요청

1. **`CMD-20261225-060` 최종 배포 검수 판정** — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` 여부 · Beta 6.5.1 `c0cd587` · 게이트 24/24 · 41스위트 16,299건(기존 40스위트 16,261 보존 + 신규 38) · Pages/Vercel 117/117 ×양쪽 · Actions `52561203943` success · 게시 시작 `2026.12.30 01:15 KST`.
2. **P0-A 필수 보완 2건(`9d1ba0f`)**: ① `previousReadable` 제출 전 스냅숏 확정(submitRun 5경로·outcomeFromSubmit 전달·reconcile 보존) ② unconfirmed 표시(`이번 전투 기록` + `기존 기록과 비교할 수 없습니다.`) 와 unavailable(읽기 전용·유효하지 않은 제출) 분리 · 영구 회귀 38건 · 기존 CMD-059 계약 테스트 6곳 갱신 승인.
3. **P0-B 추가 검증**: 두 독립 페이지 실제 submitRun 경쟁 9/9(2:00 vs 2:30 · 동률) · 릴리스 보완 36/36(4보스 손상 unconfirmed·저장소 불가·결과 버튼 Enter/Space 일반·불가능·연습·cycle12 표시) · MirrorBattle 해시 가드 범위(결과 표시·Enter 양보·readOnly reconcile 외 0) · 결과 61·다중 탭 8·저장 54·요약 42·동선 24·연습 674·미러 125·경계 217·반격 343 재실행.
4. **P0-C 누적 성능 판정**: Lowend 12회 교대 타이틀 +1.7%(+2.2ms·paired +3.5ms)·연습 0%(paired +10.3ms) · Desktop/Mobile/Lowend 3~5회 교대에서 5% 안팎 지표는 절대 수십 ms이고 3회↔5회 방향 반전 → 중대 신규 회귀 없음 판정 · 초기 JS +1,238 B(목표 +1.5KB 이내)·지연 공유 청크 +3,942 B·보스 +97 B·재입장/결과/연습 추가 0·타이틀→첫 보스 총합 +5,216 B 분리.
5. **P0-D/P1/P2**: 문서 정정 2건(CMD-058 paired 기준·`chrono.cycle12.cleared`) · 전체 역순 revert 0줄 · Beta 6.5.1 확정 5항·Sparkles·48항목·`2026.12.30 01:15 KST` · 게이트 24/24.
6. **P4 라이브 117/117 ×양쪽**: 기존 100 계약 보존 + 신규 17항(101~117) 수용 · Vercel F-07 새 안내 문구 실제 스크린숏 확인(내부 env 문구 0).
7. **승찬님 지시(`#8171/#8238`)**: "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서(`docs/NEXT_UPDATE_PLAN_20261229.md`) 확인·분석 후 다음 CMD(`LC-01` 등) 제시 요청. **새 CMD는 착수하지 않고 기록·보고만 한다.**

---

## 12. GPT 최종 검수 결과 (2026-12-30 KST · 원문 `docs/data/beta-651/release/gpt_review_cmd060.txt` 전문 12,210자)

- **판정**: **최종 검수 합격 — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `CMD-20261225-060: COMPLETED`** · Beta 6.5.1 `c0cd587` **라이브 유지 승인** · 롤백 필요성 없음 · `RC-01·02·03` `IMPLEMENTED_LIVE` · `LC-04` `IMPLEMENTED_LIVE` · `P0-A 필수 보완` `FIXED_LIVE` · 기록·업적 UX 개선 단계 종료·라이브 유지.
- **검수 범위**: 첨부 보고서 전문 + GitHub의 최종 게이트 JSON·Pages/Vercel 라이브 QA 원자료·두 Actions 실행(`52561203943`·`52564886097`) success·`NEXT_UPDATE_PLAN_20261229.md` 직접 대조. `LIVE_VERIFIED`는 배포 성공 기록과 제출된 라이브 QA 원자료 확인을 뜻하며 전체 자동 테스트 독립 재실행·사람 직접 플레이는 아니다.
- **P0-A(`9d1ba0f`) 전체 승인**: ① `previousReadable` 제출 전 스냅숏 확정(제출 후 저장소 정상화에도 false 유지) · `SubmitResult` 5경로·reconcile 보존 채택 ② unconfirmed(`이번 전투 기록` + `기존 기록과 비교할 수 없습니다.`)·unavailable 분리 승인 · 영구 회귀 38/38·CMD-059 계약 갱신 수용.
- **P0-B 전 항목 합격**: 경쟁 9/9 · 보완 36/36 · 결과 61/61 · 다중 탭 8/8 · 저장 54/54 · 요약 42/42 · 동선 24/24 · 연습 674/674 · 미러 125/125 · 경계 217/217 · 반격 343/343. 다중 탭 경쟁은 **Web Locks 지원 환경 한정** 검증으로 기록(미지원 환경·구/신버전 탭 혼합 위험의 기술적 해결 아님). `chrono.cycle12.cleared`는 기존 지급 조건 회귀·획득 데이터 주입 표시 검증으로 수용(신규 업적·자연 플레이 클리어 아님). MirrorBattle 변경 범위(결과 표시·읽기 전용 reconcile·Enter 양보)와 해시 가드 갱신 승인.
- **P0-C**: **중대한 신규 성능 회귀 없음 · 배포 유지 승인** — Lowend 12회 타이틀 +1.7%·연습 진입 0.0% (paired +10.3ms·p95 +30.2ms 존재는 인정, 완전 동등하다고 주장하지 않음) · 초기 JS +1,238 B·gzip +559 B·공용 지연 청크 +3,942 B·CSS −57 B·타이틀→최초 전투 누적 +5,216 B(비압축 자산 바이트 기준, 네트워크 압축 전송량과 동일하게 표현하지 않음)·재입장/결과 추가 자산 0 B 수용. 성능 추적 `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING → MONITOR_NEXT_RELEASE` · `LOWEND_PRACTICE_ENTRY_LATENCY_FOLLOWUP_PENDING → CLOSED_NOT_REPRODUCED` 유지 · 독립 성능 재검증 CMD 발행 안 함.
- **P0-D·P1·P2 승인**: 문서 정정 2건 승인 · 전체 롤백 순서 `git revert --no-commit c0cd587 9d1ba0f 6502fce 428853c 0227dba 24393d9` → `git diff --cached db61d1f -- src public package.json tests index.html` 0줄 수용(실행 중인 롤백 없음) · 릴리스 편집 3파일 수용 · 게이트 24/24 · 41스위트 16,299건 집계 일치 · 사전 amend 브라우저 QA와 최종 커밋 라이브 QA 구분 수용.
- **경미한 보고서 보완 사항(배포 철회 사유 아님 · 문서상 범위만 명확히 — 본 문서 §0·§3-3·§8에 반영 완료)**: ① Pages `live-qa.json` 등록 스크린숏은 38장 — 보고서 수치를 자동 촬영과 대표 추가 촬영으로 구분 기록(자동 38 + 대표 추가 3 = 디렉터리 41장, Vercel 자동 20 + 대표 추가 1 = 21장) ② Vercel 원자료 `expectedEnvlessDbErrors: 5` 별도 유지(예기치 않은 콘솔 오류 0은 맞음).
- **계획서 재확인**: 상단 현행 상태(Beta 6.5.1·기록·업적 UX 라이브) 확인 · 자율적으로 설계 가능한 LC-01·02·05가 남아 있으므로 신규 업데이트 계획서는 작성하지 않고 현행 계획서 유지.
- **다음 작업**: **`CMD-20261225-061` — LC-01 4보스 무한모드 12사이클 숙련 목표 및 업적 지급 계약 상세 설계** (`PLANNING / QA_ONLY / DESIGN_ONLY` · **`QUEUED — NOT_STARTED`** · 기준 라이브 Beta 6.5.1 `c0cd587` · 보고된 최신 문서 커밋 `0d42ef5` · worktree `/workspace/BBS_endless_mastery_design_cmd061` · branch `tmp/endless-mastery-design-cmd061` · 산출물 `docs/ENDLESS_MASTERY_DESIGN_CMD061_20261230.md` 외 `docs/data/endless-mastery-cmd061/{boss-cycle-comparison,achievement-contract,compatibility-risk,candidate-comparison,gate}.json` · P0 기존 업적 계약 조사 · P1 4보스 12사이클 숙련 목표 비교 · P2 후보 A(공통 12사이클 완료 업적)·B(보스별 단계적 도입)·F(현행 유지) 비교 · P3 지급 경계 14항목 계약표 · P4 저장 무결성·호환성·업적 UX · P5 합격 기준 16항 · P6 산출물 · 신규 업적 지급 코드·조건 변경·난이도 변경·버전/패치노트·push/배포 금지). **이번 사이클은 기록·보고만, CMD-061 착수 안 함.**
- **이어지는 대기열**: LC-01(다음) → LC-02(사이클 마일스톤 연출 설계) → LC-05(보스별 차별화 성취 콘텐츠 설계) → 남은 자율 작업 재평가·차기 계획서. LC-03은 사람 체감 피드백 대기, LC-06 보이드 후기 통로는 관찰 항목 유지. 미러 밸런스 `FROZEN_PENDING_USER_FEEDBACK` · Glitch/Root 보류 · Web Locks 미지원 위험 `기술적 미해결 유지` · 장시간·실기기 QA 미검증 유지.
