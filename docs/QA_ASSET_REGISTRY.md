# QA 자산 등록부 (QA_ASSET_REGISTRY) — 2026-12-29

- 관리·갱신: 피클(CLOCK TOWER 개발·QA 담당) · 최초 작성 **CMD-20261225-050**(QA_ONLY) · 기준 라이브 **Beta 6.4.6 `b845b5e`** · 기준 `origin/main` **`477e5e3`**(CMD-050 QA 자산 CMD-051 P0 반영 후)
- 근거: `docs/NEXT_UPDATE_PLAN_20261229.md` §3-1 · `docs/data/next-update-planning-cmd047/qa-asset-inventory.json` · `docs/QA_ASSET_INTEGRATION_CMD050_20261229.md` · `docs/data/qa-assets-integration-cmd050/gate.json`
- 이 등록부는 QA_ONLY 자산(하네스·테스트·보고서·원자료)의 위치·커밋·해시·검증 결과·재사용법을 기록한다. 제품 코드·버전·패치노트는 포함하지 않는다.
- **상태 표기**: `INTEGRATED_LOCAL_CANDIDATE` = 로컬 브랜치 `tmp/qa-assets-integration-cmd050`(worktree `/workspace/BBS_qa_assets_integration_cmd050`)에 통합됨 · 원격 main 미반영(GPT 검수 대기) / `IN_MAIN` = `origin/main`에 이미 반영(CMD-051 P0에서 7자산 `477e5e3`로 반영 완료) / `ARCHIVED_LOCAL` = 로컬 브랜치에 역사 보존(통합 제외) / `BLOCKED_EXCLUDED` = 미채택 후보·승인 경계로 통합 금지.

## 1. 통합 자산 요약 (CMD-050)

| 자산 ID | 최초 CMD | 원본 커밋 | 통합 커밋 | 기준 버전 | 통합 여부 | 상태 |
|---|---|---|---|---|---|---|
| QA-CMD045-HARNESS | CMD-20261225-045 | `0031b58` | `3bad91b` | Beta 6.4.5 `44132bb` / main `21c7c73` | 통합(5파일, diff 0) | `IN_MAIN` (origin/main `477e5e3`) |
| QA-CMD045-STATS-TEST | CMD-20261225-045 | `39f804c` | `f766fe0` | Beta 6.4.5 `44132bb` / main `21c7c73` | 통합(2파일, diff 0) | `IN_MAIN` (origin/main `477e5e3`) |
| QA-CMD045-UNUSED-CONST | CMD-20261225-045 | `ccd012e` | `fc3ec2b` | Beta 6.4.5 `44132bb` / main `21c7c73` | 통합(1파일 −1줄, diff 0) | `IN_MAIN` (origin/main `477e5e3`) |
| QA-CMD037-BASELINE-GUARD | CMD-20261225-037 | `d32a60e`(파일 1개 선별) | `f6ff2f8` | Beta 6.4.3 릴리스 `c8e4cc4` / CMD-037 당시 main `2950c36` | 통합(`counterUiBoundaryQa013.mjs` +106/−1) | `IN_MAIN` (origin/main `477e5e3`) |
| QA-CMD046-ENV-GAMEPLAY | CMD-20261225-046 | `9cd6fb9` | `e7350be` | Beta 6.4.5 `44132bb` / main `21c7c73` | 선별 통합(21파일, diff 0) | `IN_MAIN` (origin/main `477e5e3`) |
| QA-CMD046-REPORT | CMD-20261225-046 | `739fee1` | `ca51fa2` | Beta 6.4.5 `44132bb` / main `21c7c73` | 선별 통합(보고서 + 계획서 append) | `IN_MAIN` (origin/main `477e5e3`) |
| QA-CMD046-REVIEW | CMD-20261225-046 | `2d7253f` | `eb8271e` | Beta 6.4.5 `44132bb` / main `21c7c73` | 선별 통합(`gpt_review_cmd046.txt`·보고서 §4-1 정정·gate) | `IN_MAIN` (origin/main `477e5e3`) |
| QA-CMD047-PLAN-ASSETS | CMD-20261225-047 | `b51aaf9`·`43bd48e` | — | main `a9a9c93` | 이미 main 반영(39/39 파일) · 중복 추가 0 | `IN_MAIN` |

통합 커밋 체인(`a9a9c93` 위 7커밋): `3bad91b` → `f766fe0` → `fc3ec2b` → `f6ff2f8` → `e7350be` → `ca51fa2` → `eb8271e`. 각 원본과 대상 파일 diff 0(공유 계획 문서는 append-only 충돌 해소).

## 2. 통합 자산 상세

### 2-1. QA-CMD045-HARNESS — 장시간 QA 하네스 계측 구조 (후보 A `ACCEPTED`)

- 최초 CMD: CMD-20261225-045 (원본 브랜치 `tmp/long-run-qa-instrumentation-cmd045` · head `f5752b3` · worktree `/workspace/BBS_long_run_qa_instrumentation_cmd045`)
- 원본 커밋 `0031b58` → 통합 커밋 `3bad91b` · 기준 버전 Beta 6.4.5 `44132bb`(main `21c7c73`)
- 계약: 온라인 누적 통계(전체 실행 보존) · 링 버퍼 최근 3,600표본(`Float64Array` 28,800 B) · 히스토그램 1,101구간(`Uint32Array` 4,404 B) · 고정 버퍼 **33,204 B** · 전체 p95·p99 구간 추정(정확값 포함 [lo, hi], [0,100) 0.25ms 폭) · 최근 p95·p99 정확 계산 · 인스턴스 WeakRef·WeakMap · 언마운트 강한 참조 잔존 방지(20틱 유예 해제).
- 실제 검증 결과: 통합 후 계약 상수·WeakRef/WeakMap 코드 확인 PASS · `node --check` 5/5 OK · 124건 시험에서 해당 계약 전부 PASS · 600초 실제 rAF·235초 반복은 미수행(환경 제한, 불필요).
- 재사용 방법: `node scripts/longRunQaInstrumentationCmd045Session.mjs`(`legacy037` / `bounded` / `minimal042` 모드) · 비교 `...P4Compare.mjs` · 생명주기 `...Lifecycle.mjs` · 게이트 `...Gate.mjs` — 사용법은 각 스크립트 헤더 주석. 향후 600초 실제 rAF 가능 환경이 확보됐을 때의 표준 계측.
- 이전 환경 제한·미검증: 단일 600초 실제 rAF `INCOMPLETE_ENVIRONMENT_LIMIT` · 10분 자연 생존 `PENDING` · 사람 플레이·실기기·Firefox/WebKit·HW GPU·120/144Hz 미검증(유지).

| 파일 | 바이트 | SHA-256 |
|---|---:|---|
| `scripts/longRunQaInstrumentationCmd045Gate.mjs` | 3344 | `cb56ee00bcec32fa96ed9a3c0d7c65e1ded9003513f6b8474e070e6aa81252e7` |
| `scripts/longRunQaInstrumentationCmd045Lifecycle.mjs` | 14377 | `6531ec5172d76c51f023b95fa532e8386d3edd76c23f351dbc63dd9e510621cc` |
| `scripts/longRunQaInstrumentationCmd045P4Compare.mjs` | 17113 | `b5066e5d30cdbccf20bff3e0b043fdfaca6d067d5671bc0e7ce65c965dc681bf` |
| `scripts/longRunQaInstrumentationCmd045Session.mjs` | 47880 | `e49590bc6aa10d270713cbe9b2589c26072de90c6de7671d89031af44aa3cf53` |
| `scripts/longRunQaInstrumentationCmd045Stats.mjs` | 14094 | `feb5348f18ce80a488abeb614f56d9c22c11b3dd84e0d9c541f98708bc83bf7e` |

### 2-2. QA-CMD045-STATS-TEST — 결정론적 통계·참조 수거 검증 124건

- 최초 CMD: CMD-20261225-045 · 원본 `39f804c` → 통합 `f766fe0` · 기준 버전 Beta 6.4.5 `44132bb`
- 실제 검증 결과: **124/124 PASS**(failed 0) · 커밋된 `p3/stats-test.json`과 재실행 `docs/data/qa-assets-integration-cmd050/p3/stats-test-rerun.json`의 `checks` 배열 완전 동일. 시험군 **T0~T11 113건**(합성 타임스탬프: T0_spec 5 · T1 11 · T2 10 · T3 9 · T4 10 · T5 6 · T6 5 · T7 11 · T8 11 · T9 8 · T10 15 · T11 12) + **R0~R4 11건**(WeakRef GC·참조: R0 1 · R1 3 · R2 2 · R3 3 · R4 2) = **124건**(원본 `stats-test.json` 기준).
- 재사용 방법: `node scripts/longRunQaInstrumentationCmd045StatsTest.mjs --out <출력.json>` — 외부 의존 없음. **공식 `npm test` 체인에는 미편입**(원 CMD-045도 미편입). 편입하려면 다음 CMD에서 `package.json` 스크립트 1개 추가(총 35스위트 15,570건으로 기록).
- 이전 환경 제한·미검증: 합성 타임스탬프 기반 통계 알고리즘 검증이며 600초 실제 rAF 연속 시험 완료를 의미하지 않는다.

| 파일 | 바이트 | SHA-256 |
|---|---:|---|
| `docs/data/long-run-qa-instrumentation-cmd045/p3/stats-test.json` | 31270 | `b1584aa720932f22b80ca847790b00bbef7239134c53e0eb64d3ec0f3e7cbac4` |
| `scripts/longRunQaInstrumentationCmd045StatsTest.mjs` | 26673 | `62a6f060002a38ea0522a01de710d5a801cc162159cd82b56d7d6be23255448f` |

### 2-3. QA-CMD045-UNUSED-CONST — 미사용 `OVERSIZED_BYTES` 제거

- 최초 CMD: CMD-20261225-045 · 원본 `ccd012e` → 통합 `fc3ec2b` · 기준 버전 Beta 6.4.5 `44132bb`
- 대상: `tests/counterCacheByteAccountingCmd043.test.ts` 미사용 `const OVERSIZED_BYTES` 선언 1줄만 제거(단언·검증 내용 0줄 변경 · 제품 코드 0).
- 실제 검증 결과: `npm run test:counter-cache-byte-cmd043` **34/34 PASS** · `npx eslint .` **121→120 problems**(110 errors, 10 warnings) · `grep -r OVERSIZED_BYTES tests src scripts` 0건 · `eslint src` 0 errors(기존 warning 1).
- 재사용 방법: `npm run test:counter-cache-byte-cmd043`(기존 공식 체인 스크립트 그대로).
- 이전 환경 제한·미검증: 없음(정적 정리 · 전체 체인 재실행은 하지 않음).

| 파일 | 바이트 | SHA-256 |
|---|---:|---|
| `tests/counterCacheByteAccountingCmd043.test.ts` | 37816 | `a3b6d19ec892bdfed4d7249337c1ed5f110e387b59e267ab1c212218c95934dc` |

### 2-4. QA-CMD037-BASELINE-GUARD — 반격 UI 기준선 보호 가드

- 최초 CMD: CMD-20261225-037(P4 채택 계약) · 원본 `d32a60e`의 `scripts/counterUiBoundaryQa013.mjs` 1파일만 선별 → 통합 `f6ff2f8` · 기준 버전 Beta 6.4.3 릴리스 `c8e4cc4` / CMD-037 당시 main `2950c36`(main의 스크립트와 원본 부모가 동일해 diff 0 · CMD-037 head `05669a0` 파일과 동일).
- 계약: ① 기준선 사전 검증(비교 계측 전) — 순수 벡터 fillText 기준선 `PURE_FILLTEXT_PRE_CMD012`(`ef05f05` · `counter.ts` SHA-256 `b81b38589fff75892630d3e768b73c2f8542d61f7fe05b0ab8f8a2672dce14dd` · 160 B)만 허용, 후보 A+B 스프라이트 캐시 트리·자기 자신 지정은 exit 3, 없는 경로 exit 2, 해시 불일치 exit 4 ② 기준선 종류·해시·커밋 기록 ③ 합성 E 검사 계약 유지(일반 허용 오차 8, 비기본 합성 ≤64 별도 조건, 비항등 변환 벡터 폴백) ④ 실제 실행 인자 기록(`effectiveArguments`) · 거부 JSON은 `officialResult:false`.
- 실제 검증 결과: 정상 `/workspace/_cmd012_base` → **36/36 PASS · `officialResult:true` · `baselineCommitMatchesPinned:true`** · 거부 4종 **exit 3(self) · exit 3(candidate A+B) · exit 2(missing) · exit 4(hash mismatch)** 모두 통과. 증거 `docs/data/qa-assets-integration-cmd050/p4/baseline-guard/`.
- 재사용 방법: `node scripts/counterUiBoundaryQa013.mjs --cand-dir . --base-dir /workspace/_cmd012_base --font /workspace/syslibs/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf --out <출력.json>` — 기준선은 반드시 `/workspace/_cmd012_base`만 사용.
- 이전 환경 제한·미검증: 헤드리스 Chromium SW 래스터 · 합성 E 비기본 합성 경로는 별도 허용 오차(≤64) 조건(원 계약 유지).

| 파일 | 바이트 | SHA-256 |
|---|---:|---|
| `scripts/counterUiBoundaryQa013.mjs` | 40709 | `53540546e93c94c69df8f83c32c6cb1e6c16f8f99f92ccc97e0109bb6faef87c` |

### 2-5. QA-CMD046-ENV-GAMEPLAY — 잔여 환경·게임성 검토 스크립트·원자료·게이트 16항

- 최초 CMD: CMD-20261225-046(원본 브랜치 `tmp/remaining-qa-gameplay-cmd046` · head `2d7253f` · worktree `/workspace/BBS_remaining_qa_gameplay_cmd046`) · 원본 `9cd6fb9` → 통합 `e7350be` · 기준 버전 Beta 6.4.5 `44132bb` / main `21c7c73`(고정 · 교체 금지).
- 내용: P0 환경 대조(`environment/environment.json` — CMD-033 대비 diff 0 · Firefox/WebKit/실기기/HW GPU/120·144Hz `ENVIRONMENT_UNAVAILABLE` · 600초 `INCOMPLETE_ENVIRONMENT_LIMIT`) · P2 BAL-01~09 재평가(`p2/bal-revaluation.json`) · BAL-05 폭주 91f 공백 분석(`p2/chrono-rampage-timeline.json`) · P3 4보스+공통 19항목 체크리스트(`p3/play-checklist.json`) · P4 게이트 16항(`gate.json`·`gate/*` · 역사 결과 16/16 · 32스위트 6,694건 · build `index-CdMpLPqR.js` 288,995 B).
- 실제 검증 결과: 통합 후 `node --check` 4/4 OK · 신규 JSON 18개 파싱 OK · 원본 diff 0 · `gate.json` 16/16(역사 기록). **현재 트리에서 게이트 스크립트 재실행은 하지 않았다**(역사 기준 `21c7c73`/Beta 6.4.5 고정 — 재실행 시 기준 불일치로 실패하는 것이 정상).
- 재사용 방법: 읽기 전용 참조 — `scripts/remainingQaGameplayCmd046Env.mjs`(`--out`) · `scripts/chronoRampageCmd046Analysis.mjs`(`--out`, CMD-015 원자료 대조) · `scripts/remainingQaGameplayCmd046Gate.mjs`/`...GateStatic.mjs`(역사 기준 전용). BAL-05 재개 시 타임라인·A1/A2/A3/B 비교 근거로 사용.
- 이전 환경 제한·미검증: 사람 직접 플레이·청취·실기기·Firefox/WebKit·HW GPU·120/144Hz·600초 rAF·10분 자연 생존 미검증 · BAL-05 설계안 위협·봇 수치는 미계측.

| 파일 | 바이트 | SHA-256 |
|---|---:|---|
| `docs/data/remaining-qa-gameplay-cmd046/environment/environment.json` | 7359 | `45e3d4b4206265b6f22ef465477b936673164ca98473e9c27ec8dbac1ab424ed` |
| `docs/data/remaining-qa-gameplay-cmd046/gate.json` | 9971 | `ad317d8fbe19f5f8ab523043d46d8464bd338fd0d5bc13bb7dd41884d07fe81f` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/audio-sha256.txt` | 1222 | `0038c7f30ea2fecf299f80e62c7bb1f3eb33e530fe50a57a87e13f499f6206e4` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/build.txt` | 1097 | `d0b4ad70ca8740d435aa07ae6caf9580e82ccc857c9ec90a4a825853b089659f` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/cmd045-harness-tracking.json` | 2478 | `16ef916428c04e9ae938d97b13a67907f781774b127ee5d2233c80438822cab1` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/dist-checks.txt` | 1774 | `de659b53ee1f44604309a7b6389f2397501adb1bbeae912b0bb5c4504eac3239` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/eslint-src.txt` | 301 | `6fa3573971aef09b74ff8cb13702034a0998812dcf83a6635b208101a1f4dfb3` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/eslint-total.txt` | 15886 | `b12e9a153cdbef3f31b885200cb3ae7061c9f7368a18a84374e345835814ed29` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/frame-pacer.txt` | 261 | `5a58356278efbd4440135de35e83f8e08288d29ee4e5156424312070d1997e70` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/product-diff.txt` | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/static-gate.json` | 5413 | `899ce35084c5da55e4cda11dc53b10aaa21901a06094b296c6979c196099fa25` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/tests-summary.json` | 10966 | `719a3a72fa57241eef2dc958bfc668a8b723e95c432a02f79341be967af6b6fc` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/typecheck.txt` | 86 | `859c4cc422c2c1e17f29e0b04205936fb1bcd8547564b0d78b3fe3e0ced5a9cd` |
| `docs/data/remaining-qa-gameplay-cmd046/gate/version-check.json` | 207 | `a9236151c2f6b1d1b50f4e0aa2b2b6c6528ae76b01ac0e732cd919bb622958fc` |
| `docs/data/remaining-qa-gameplay-cmd046/p2/bal-revaluation.json` | 12536 | `6dfca5b1f454f1dee6280935f4aca4e50314ca2aef2df9d975d710ce944cf168` |
| `docs/data/remaining-qa-gameplay-cmd046/p2/chrono-rampage-timeline.json` | 37001 | `cdd107631ab8bdce671375ff9e5a78afbcfa3f86eb9ccee41dcb71bd9b62f18c` |
| `docs/data/remaining-qa-gameplay-cmd046/p3/play-checklist.json` | 13316 | `6a2461c5c8afa4c98d08f60809c6b5c239f573fc06cc2f075be78cbc27898dc6` |
| `scripts/chronoRampageCmd046Analysis.mjs` | 23652 | `bd70a49ce9e5bc0c18eac44b4936b74826e8e01d652099bd27ba0d6a3a41f98a` |
| `scripts/remainingQaGameplayCmd046Env.mjs` | 15136 | `50c5faf6ef693ab03a191eb6b8863c7258db97b028158920aef3884119dd3999` |
| `scripts/remainingQaGameplayCmd046Gate.mjs` | 3349 | `d4108df7bb8e98f490d98f127d36de5c1da1005cf97c0bca490337ff12063f74` |
| `scripts/remainingQaGameplayCmd046GateStatic.mjs` | 10377 | `7fc3c5e757473e68a147b1ed3b342e605041bd762657a954c7003a2a5b61051f` |

### 2-6. QA-CMD046-REPORT — 잔여 환경·게임성 개선 검토 보고서

- 최초 CMD: CMD-20261225-046 · 원본 `739fee1` → 통합 `ca51fa2`(이어 `2d7253f`/통합 `eb8271e`의 §4-1 시간 열 정정 반영본) · 기준 버전 Beta 6.4.5 `44132bb`
- 실제 검증 결과: 원본 `2d7253f`의 최종 보고서와 diff 0 · 포함 내용 P0 환경 · P1 보류 · P2 BAL 재평가 · BAL-05 타당성 · P3 19항목 체크리스트 · P4 16항 · P5 산출물.
- 공유 계획 문서: `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`·`docs/DEVELOPMENT_ROADMAP.md`·`docs/GPT_TO_PICKLE.md`·`docs/NEXT_UPDATE_PLAN_20261228.md`에 CMD-045·046 기록을 append — **충돌 시 최신 Beta 6.4.6 정보·완료 상태 보존**, 과거 행·원자료 삭제 0.
- 재사용 방법: BAL-05 후보 재개·체감 체크리스트·CMD-045 하네스 추적 시 참조.

| 파일 | 바이트 | SHA-256 |
|---|---:|---|
| `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md` | 135045 | `86438caf3bb83b974178774abce3d3fcd359eeaa17fa27455bb88fc917308126` |
| `docs/DEVELOPMENT_ROADMAP.md` | 344627 | `b910ac01a8d69669a54e849f18803df415befc12f4963a0d6b03ef167355cceb` |
| `docs/GPT_TO_PICKLE.md` | 1096036 | `a3977ce33e9ac724ba281e22b3096c6c281be8910334aacb9f2812e86579f1f0` |
| `docs/NEXT_UPDATE_PLAN_20261228.md` | 69252 | `d0b8b7d809bd325b114560081e0a132b3f539931c12e98e4e78ca81eb72b2673` |
| `docs/REMAINING_QA_GAMEPLAY_REVIEW_CMD046_20261229.md` | 47579 | `ba194e759fcf71369d6b06c711449b99f9d68f0963942d28d47b3a17f4a8d12c` |

### 2-7. QA-CMD046-REVIEW — CMD-046 GPT 검수 기록

- 최초 CMD: CMD-20261225-046 · 원본 `2d7253f` → 통합 `eb8271e` · 기준 버전 Beta 6.4.5 `44132bb`
- 내용: `docs/data/remaining-qa-gameplay-cmd046/gpt_review_cmd046.txt`(977줄 — 기술 검수 합격 `COMPLETED` 16/16 · BAL-05 `ANALYZED_PENDING_USER_FEEDBACK` · CMD-047 지시) · `gate.json`의 `gptReview`/`nextCommand` 갱신.
- 실제 검증 결과: 원본과 diff 0 · JSON 파싱 OK.
- 재사용 방법: 읽기 전용 역사 기록. 참고: `gpt_review_cmd046.txt` 해시 `acab90f782899c10b518bd3ee23392aa34b4bb64ff8da200a2586ab6a06bc9cf`.

## 3. 이미 main 반영된 자산 (통합 제외 · 중복 0)

| 자산 | CMD | 상태 | 비고 |
|---|---|---|---|
| 차기 계획서·연습모드 감사·QA 자산 목록·CMD 상태표 | CMD-20261225-047 (`b51aaf9`·`43bd48e`) | `IN_MAIN` | `docs/NEXT_UPDATE_PLAN_20261229.md` · `docs/NEXT_UPDATE_PLANNING_CMD047_20261229.md` · `docs/data/next-update-planning-cmd047/{qa-asset-inventory.json,practice-audit.json,cmd-status-registry.json,gpt_review_cmd047.txt,gate.json,shots/}` 등 39파일 전부 main 존재 — 이번에 추가 0 |
| CMD-040 반격 UI 캐시 후보 A 제품 코드 | CMD-20261225-040 | `IN_MAIN`(Beta 6.4.4) | `f4133f2`·테스트 `e8817b9`가 CMD-041 릴리스로 반영 |
| CMD-043 B4a 제품 코드·테스트 | CMD-20261225-043 | `IN_MAIN`(Beta 6.4.5) | `dd526b7`→`7429c6a` · `e1daf7f`→`e328789` · CMD-050에서 테스트 1줄만 추가 정리 |
| CMD-048/049 연습모드 UX·DEF-01 | CMD-20261225-048/049 | `IN_MAIN`(Beta 6.4.6) | `b845b5e`·`61823e2`·`a9a9c93` |

## 4. 역사 보존 자산 (통합 제외 · 로컬 브랜치/worktree 읽기 전용)

| CMD | 브랜치 / worktree | 상태 | 통합 처분 |
|---|---|---|---|
| CMD-021 | `tmp/void-e2e-qa-cmd021` · `BBS_void_e2e_cmd021` | `COMPLETED · LOCAL_ONLY_QA` | 역사 보존(SHA 참조) |
| CMD-022 | `tmp/mirror-e2e-qa-cmd022` · `BBS_mirror_e2e_cmd022` | `COMPLETED · LOCAL_ONLY_QA` | 역사 보존(MR-3 문구 재대조 근거) |
| CMD-023 | `tmp/cross-boss-qa-cmd023` · `BBS_cross_boss_qa_cmd023` | `COMPLETED · LOCAL_ONLY_QA` | 역사 보존 |
| CMD-033 | `tmp/cross-platform-qa-cmd033` · `BBS_cross_platform_qa_cmd033` | `COMPLETED · LOCAL_ONLY_QA` | 환경 의존 — 새 환경 확보 시 스크립트 참조 |
| CMD-034 | `tmp/gearknight-rotor-visibility-cmd034` · `BBS_gearknight_rotor_visibility_cmd034` | 후보 A `6b3fc88` `REJECTED` · 후보 B `7b62dff` `PERFORMANCE_HOLD` | **통합 금지** — 미채택 후보 `src/gearKnightRender.ts` +77줄·테스트 포함 |
| CMD-035 | `tmp/glitch-compatibility-audit-cmd035` · `BBS_glitch_compatibility_cmd035` | `AUDIT_COMPLETE · ANALYSIS_ONLY` | **통합 금지** — Glitch 선별 이식 계획 문서(구현·출시 금지 유지) |
| CMD-036 | `tmp/counter-composite-audit-cmd036` · `BBS_counter_composite_cmd036` | `COMPLETED · LOCAL_ONLY_QA` | 역사 보존 |
| CMD-037 | `tmp/long-run-continuous-qa-cmd037` · `BBS_long_run_continuous_cmd037` | `COMPLETED · LOCAL_ONLY_QA` | 본체 역사 보존 · **기준선 보호 가드 1파일만 CMD-050에서 선별 통합** |
| CMD-038 | `tmp/gearknight-rotor-opt-cmd038` · `BBS_gearknight_rotor_opt_cmd038` | 후보 C `512937e`·D `6436a31` `REJECTED_PERFORMANCE_REGRESSION` · F 유지 | **통합 금지** — 미채택 후보 `src/gearKnightRender.ts` 포함 · 3차 최적화 `NOT_AUTHORIZED` |
| CMD-039 | `tmp/counter-transform-cache-audit-cmd039` · `BBS_counter_transform_cmd039` | `COMPLETED · LOCAL_ONLY_QA` | 역사 보존(설계는 CMD-040으로 라이브 반영) |
| CMD-042 | `tmp/heap-growth-audit-cmd042` · `BBS_heap_growth_cmd042` | `COMPLETED · LOCAL_ONLY_QA` | 역사 보존 |
| CMD-045 | `tmp/long-run-qa-instrumentation-cmd045` · `BBS_long_run_qa_instrumentation_cmd045` | `COMPLETED · 후보 A ACCEPTED` | 채택 3커밋 통합 완료 · 문서 커밋(`54418a1`·`f5752b3` — `docs/LONG_RUN_QA_INSTRUMENTATION_CMD045_20261229.md`)는 통합 대상 3커밋에 미포함이라 원본 브랜치에만 보존 |
| CMD-046 | `tmp/remaining-qa-gameplay-cmd046` · `BBS_remaining_qa_gameplay_cmd046` | `COMPLETED · LOCAL_ONLY_QA` | 3커밋 선별 통합 완료(원본 브랜치는 그대로 보존) |

## 5. CMD별 고정 커밋·기준 버전 대응 (역사 앵커 — 일괄 교체 금지)

| CMD | 기준 라이브 / main | 고정 앵커(스크립트·해시) | 비고 |
|---|---|---|---|
| CMD-012 이전 | 기준선 커밋 `ef05f05bd649095f5d24f8ad70eb7a08be2a510b` | `/workspace/_cmd012_base` · `src/game/counter.ts` SHA-256 `b81b38589fff75892630d3e768b73c2f8542d61f7fe05b0ab8f8a2672dce14dd` · 160 B | 반격 UI 기준선 보호 가드가 유일하게 허용하는 기준선 |
| CMD-013 | Beta 6.3.6 | `scripts/counterUiBoundaryQa013.mjs`(허용 오차 8 · 합성 E ≤64) | CMD-037 가드로 사전 검증 추가 |
| CMD-037 | Beta 6.4.3 릴리스 `c8e4cc4` / 당시 main `2950c36` | 기준선 보호 가드(exit 2/3/4) · `BBS_long_run_continuous_cmd037` | CMD-050에서 스크립트 1개만 통합 |
| CMD-042 | Beta 6.4.4 `5b5ce6a` | `BBS_heap_growth_cmd042`(`7733d35`) | 역사 보존(CMD-045가 결함 이어 개선) |
| CMD-043 | Beta 6.4.5 `44132bb` | `tests/counterCacheByteAccountingCmd043.test.ts` 34건 | CMD-050에서 `OVERSIZED_BYTES` 1줄 제거 |
| CMD-045 | Beta 6.4.5 `44132bb` / main `21c7c73` | `RQ_BOUNDED_SPEC`(링 3,600 · 1,101구간 · 33,204 B) · 시험 124건 | CMD-050에서 3커밋 통합 |
| CMD-046 | Beta 6.4.5 `44132bb` / main `21c7c73` | `remainingQaGameplayCmd046*.mjs` · `chronoRampageCmd046Analysis.mjs`(기준 `21c7c73` · build `index-CdMpLPqR.js` 288,995 B) | CMD-050에서 3커밋 선별 통합 · 기준 교체 0 |
| CMD-048/049 | Beta 6.4.6 `b845b5e` | 연습모드 UX 33스위트 7,227건 + DEF-01 8,219건 = 34스위트 15,446건 | 현재 공식 기준선 |
| CMD-050 | Beta 6.4.6 `b845b5e` / main `a9a9c93` | 통합 7커밋 · `docs/data/qa-assets-integration-cmd050/gate.json` 18/18 | 로컬 검수 후보 |

## 6. 운용 규칙

- QA_ONLY 자산은 제품 릴리스 커밋에 섞지 않는다. 원격 main 반영은 **별도 GPT 검수 후** 결정한다.
- 통합은 최신 정상 main에서 격리 worktree를 만들고 **승인된 커밋만 시간순 cherry-pick**한다. 브랜치 통째 merge 금지(특히 CMD-034·038·035)·과거 원자료·하네스 삭제 금지·역사 하네스의 고정 기준 버전 일괄 교체 금지.
- 변경된 QA 자산의 대상 검사만 수행한다(전체 과거 검사 재실행 금지). 신규 자산을 공식 체인에 편입하면 전체 스위트·검사 수와 편입 근거를 본 등록부에 별도 기록한다.
- 자산을 추가·수정·통합하면 **최초 CMD · 원본/통합 커밋 · 기준 버전 · 파일 SHA-256 · 검증 결과 · 재사용 방법 · 통합 여부 · 환경 제한**을 이 문서에 갱신한다. 상태 필드는 `cmd-status-registry.json`의 5필드(작업 완료 · 제품 라이브 반영 · QA 하네스 main 반영 · 문서·원자료 main 반영 · 후보 채택/미채택)와 분리해 기록한다.

## 7. 변경 이력

- **2026-12-29 · CMD-20261225-050**: 최초 작성. CMD-045 3커밋 + CMD-037 가드 1파일 + CMD-046 3커밋을 `tmp/qa-assets-integration-cmd050`에 통합(`INTEGRATED_LOCAL_CANDIDATE`). CMD-047은 `IN_MAIN` 확인·중복 0. 보고서·등록부·gate.json은 별도 문서 커밋 `13b07c8`으로 기록.
- **2026-12-29 · CMD-051 P0 원격 반영 완료**: CMD-050 승인 QA 자산 7커밋 + 문서 커밋 2건(`13b07c8`·`477e5e3`)을 `origin/main`에 일반 fast-forward push(`a9a9c93..477e5e3`, force 0) · Actions run `52474317220` success · 라이브 Pages `index-nsATOgKH.js` 425,008 B(0d51c32b…)/Vercel `index-CRBaFjHa.js` 300,484 B(c0e990a2…) **Beta 6.4.6 유지** · 등록부 7자산 상태 `INTEGRATED_LOCAL_CANDIDATE` → **`IN_MAIN`** 전환. 제품 코드/public/package.json diff 0 · 비밀값 스캔 0 · 과거 문서 삭제 줄 0.
- **2026-12-29 · CMD-050 GPT 검수 결과 반영**(원문 `docs/data/qa-assets-integration-cmd050/gpt_review_cmd050.txt`): **기술 검수 합격 `COMPLETED`** · 18/18 · 통합 커밋 7개 채택 · 원격 main 통합 `APPROVED_FOR_NEXT_CYCLE`(실제 push는 CMD-051 P0 — 이번 사이클 push 0). 검수 지적 3건 반영: ① 시험군 세부 수치 정정(T0~T11 113 + R0~R4 11 = 124) ② CMD-037 기준 버전 표기 구분(Beta 6.4.3 릴리스 `c8e4cc4` / CMD-037 당시 main `2950c36`) ③ 문서·증거 커밋 `13b07c8` 확인(검수 기록은 별도 커밋). `IN_MAIN` 전환은 CMD-051 P0의 원격 반영 후에만 한다. 124건은 공식 체인과 분리 유지(34스위트 15,446건 그대로) — 변경 시·새 환경 장시간 QA 전에 필수 실행. 장시간 계약의 0.25ms 폭은 [0,100)ms 히스토그램 구간 한정(다른 구간·초과 버킷에 동일 오차 주장 금지).
