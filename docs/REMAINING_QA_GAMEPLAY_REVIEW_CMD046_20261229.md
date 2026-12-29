# 잔여 환경·장시간 안정성 QA 정리 및 기존 보스 플레이 경험 개선 검토 — CMD-20261225-046 (2026-12-29)

- 작성: 2026-12-29 KST · CLOCK TOWER 개발·QA 담당 피클
- 기준 라이브: **Beta 6.4.5 `44132bb`** · 기준 `origin/main`: **`21c7c73`** (`git fetch origin` 첫 시도 403/스킬 가드 → 재시도 1회 성공 rc=0 · 변동 0 · `21c7c738625935c3750dc55af7b2a461325ef3a7`)
- 격리 worktree: `/workspace/BBS_remaining_qa_gameplay_cmd046` · 브랜치 **`tmp/remaining-qa-gameplay-cmd046`** (`21c7c73` 기준)
- 작업 유형: **`QA / DESIGN_ONLY`** — 제품 코드(`src/`·`public/`·`package.json`) **0줄**, 공격 시간표·수치·판정·피해량 변경 0, 버전·패치노트 변경 0, `origin/main` push·머지·라이브 배포 0, 운영 DB 요청·쓰기 0, 음원 5트랙 SHA-256 불변, Glitch/Root 0, force push 0, 다른 worktree 미수정
- 앞선 사이클 추적: **CMD-20261225-045**는 다른 로컬 브랜치(`/workspace/BBS_long_run_qa_instrumentation_cmd045` · `tmp/long-run-qa-instrumentation-cmd045` · head `f5752b3`)에서 GPT 기술 검수 합격(`COMPLETED` 18/18 · 후보 A `ACCEPTED`)으로 완료됐고, 이번 CMD-046은 이를 이어받아 이 worktree에서 시작한다(자세한 추적: `docs/data/remaining-qa-gameplay-cmd046/gate/cmd045-harness-tracking.json`).
- 산출물: 이 문서 · `docs/data/remaining-qa-gameplay-cmd046/` (`environment/`·`p2/`·`p3/`·`gate/`·`gate.json`·`gpt_review_cmd046.txt`) · 스크립트 `scripts/remainingQaGameplayCmd046{Env,Gate,GateStatic}.mjs` · `scripts/chronoRampageCmd046Analysis.mjs`

---

## 0. 결론 요약

| 영역 | 결과 |
|---|---|
| **P0 잔여 실행 환경** | **변화 없음** — `changedSinceCmd033: false`(가용성 필드 전부 동일). 실행 가능 엔진은 **Chromium 131.0.6778.33(headless·SwiftShader 소프트웨어 래스터)** 뿐. Firefox·WebKit 실제 엔진 · Android/iOS 실기기 · 하드웨어 GPU · 물리 120/144Hz → **`ENVIRONMENT_UNAVAILABLE`** · 단일 600초 실제 rAF → **`INCOMPLETE_ENVIRONMENT_LIMIT`**(셸 1회 상한 300초) · **새 승인 환경 없음** |
| **P1 잔여 안정성 검증** | **보류** — P0 새 환경 없음 · 235초 계측 재반복 0 · 브라우저 설치 0 · CMD-045 하네스 이번 worktree 적용 0(추적만) |
| **P2 게임성 후보 재평가** | BAL-01~09 표 갱신 — **BAL-01 `FIXED_LIVE` 유지** · **BAL-04 학습 난이도 관점 재평가 완료**(쉬움 현행 유지, 보통·어려움 체감 후보 유지) · BAL-02/03 체감 대기 · BAL-05 타당성 분석 완료 · BAL-06 현행 F 유지·재실험 금지 · BAL-07 동결 · BAL-08/09 후보 보존. **자동 지표만으로 확정할 새 후보 없음** |
| **BAL-05 크로노 폭주 공백** | 91f(약 1.52초) 공백은 **의도된 준비 시간 상수가 아니라 `patternTick % interval === 1` 모듈러스 그리드와 예고 120f의 정렬 부산물**임을 소스·원자료 대조로 확인. 유지안 C vs 개선안 A1/A2/A3/B 5안 비교 완료 — **결함 확정 아님 · 이번 변경 0** · 승찬 체감 확인 후 독립 후보 CMD 제안 |
| **P3 직접 플레이 체크리스트** | 4보스 + 공통 = **19항목** 정리(`p3/play-checklist.json`, §5) — 자동 근거와 질문을 짝지어 즉시 피드백 가능한 형태 |
| **P4 합격 기준 16항** | **16/16 PASS** (`gate.json`) — 32스위트 **6,694건** · frame-pacer 64/64 · typecheck 0 · eslint src 0 errors(기존 warning 1) · env-less build `index-CdMpLPqR.js` **288,995 B** sha256 `9f31a177…`(Beta 6.4.5와 바이트 동일) · 음원 5트랙 SHA 불변 · 제품 diff 0줄 · DB 0 · push/배포 0 |
| **미검증 유지** | 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · 하드웨어 GPU · 물리 120/144Hz · 단일 600초 실제 rAF · 10분 단일 자연 생존 · 광과민 안전 보증 아님 |

---

## 1. P0 — 잔여 실행 환경 확인

원자료: `docs/data/remaining-qa-gameplay-cmd046/environment/environment.json` (스크립트 `scripts/remainingQaGameplayCmd046Env.mjs` · headless Chromium 1회 표본 기동만 · 장시간 세션 아님 · 운영 DB 요청 0)

### 1-1. 기존 CMD 의 환경 제한 대조

| CMD | 기록된 환경 제한 | 현재 상태 |
|---|---|---|
| CMD-033 | Chromium만 설치(`.pw-browsers` chromium 전용) · Firefox/WebKit/Android/iOS/하드웨어 GPU/120·144Hz `ENVIRONMENT_UNAVAILABLE` | 동일 |
| CMD-037 | 셸 1회 상한 300초 → 단일 연속 실제 rAF 최대 약 240~285초 · 600초 불가(`INCOMPLETE_ENVIRONMENT_LIMIT`) · 4보스 235~236초 | 동일 |
| CMD-042 | 235초 세션 반복으로 heap 추세 확인 · `BOUNDED_WARMUP` · 600초 미검증 | 동일 |
| CMD-045 | 235초×3방식 비교 · 셸 300초 상한 유지 · 후보 A 하네스 채택 | 이번 CMD P1 보류로 계측 재실행 0 |

### 1-2. 현재 환경 표본 결과 (`environment.json`)

| 항목 | 값 | 상태 |
|---|---|---|
| 호스트 | Linux 6.12.123-guest-1.2 x86_64 · 4 vCPU(AMD EPYC 9R45) · RAM 약 3.8 GiB · 스왑 0 | — |
| Node / npm | Node v22.14.0(시스템 `.node`) 외 `/workspace/tools/node20` v20.18.1(빌드·테스트 실행에 사용) · npm 10.9.2 · playwright 1.49.1 | — |
| `.pw-browsers` | `chromium-1148` · `chromium_headless_shell-1148` · `ffmpeg-1010` (+ 숨김 `.links`) — **firefox/webkit 디렉터리 없음** | 변화 없음 |
| Chromium | **AVAILABLE** 131.0.6778.33 · headless · rAF 120표본 median 16.7ms(≈59.9Hz) · WebGL `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)` | 소프트웨어 래스터 |
| Firefox 실제 엔진 | 미설치 · 대체(UA 변경) 금지 | **ENVIRONMENT_UNAVAILABLE** |
| WebKit 실제 엔진 | 미설치 | **ENVIRONMENT_UNAVAILABLE** |
| Android Chrome 실기기 | 연결 실기기 없음 · `adb` 없음 · USB 버스 엔트리 0 | **ENVIRONMENT_UNAVAILABLE** |
| iOS Safari | iOS 기기·시뮬레이터 없음(Linux 호스트) | **ENVIRONMENT_UNAVAILABLE** |
| 하드웨어 가속 GPU | `/dev/dri` 없음 · SwiftShader 소프트웨어 래스터 | **ENVIRONMENT_UNAVAILABLE** |
| 물리 120/144Hz | headless 가상 디스플레이 · `DISPLAY` 없음(가상 페이서 단위 검증 `frame-pacer` 64/64는 별도) | **ENVIRONMENT_UNAVAILABLE** |
| 단일 600초 실제 rAF | 셸 1회 호출 상한 300초 · 우회·detach 금지 | **INCOMPLETE_ENVIRONMENT_LIMIT** |
| 235초 계측 재반복 | 지시상 금지(이미 완료 · 같은 300초 상한) | 재실행 0 |
| 10분 단일 자연 생존 | 4보스 미달(봇 최장 183.9/201.5/336.3/92.0초) — 이번 CMD 재측정 0 | **PENDING** 유지 |

### 1-3. CMD-033 환경 기록과 대조

- `comparisonWithCmd033`: 호스트 vCPU·메모리, `browserDirs`, Chromium 상태·버전, Firefox/WebKit 상태, Android/iOS/HW GPU/120·144Hz 상태 **전부 동일 · `diffCount: 0`** → **`changedSinceCmd033: false`** · **`newApprovedEnvironmentFound: false`**
- 이번 지시에도 새로 승인된 실행 환경은 포함되지 않았다(다른 기기·브라우저·GPU 승인 없음). 브라우저·패키지 설치 0 · 외부 설정 변경 0.
- **판정**: `ENVIRONMENT_UNAVAILABLE`(Firefox/WebKit/실기기/HW GPU/120·144Hz) 및 `INCOMPLETE_ENVIRONMENT_LIMIT`(단일 600초 실제 rAF · `LONG_RUN_CONTINUOUS_10MIN_PENDING`)를 그대로 유지하고 **P1을 보류한 채 P2로 이동**한다. 불가능한 환경을 모사 시험으로 합격 처리하지 않는다.

### 1-4. CMD-045 신규 계측 방식 적용 여부 기록

- CMD-045 채택 하네스: `/workspace/BBS_long_run_qa_instrumentation_cmd045` · 브랜치 `tmp/long-run-qa-instrumentation-cmd045` · HEAD `f5752b3`
  - 채택 커밋: **`0031b58`**(온라인 누적 통계·고정 링 버퍼 3,600·히스토그램 1,101·WeakRef 인스턴스) · **`39f804c`**(결정론적 통계·참조 회수 검증 124건) · **`ccd012e`**(미사용 상수 `OVERSIZED_BYTES` 선언만 제거)
  - 문서 커밋: `54418a1`(보고서·원자료·게이트 18항·계획서) · `f5752b3`(GPT 검수 합격 기록·CMD-046 지시)
- 파일 SHA-256(6개 스크립트): `001` `gate/cmd045-harness-tracking.json` — `longRunQaInstrumentationCmd045Stats.mjs` `feb5348f…`, `…StatsTest.mjs` `62a6f060…`, `…Session.mjs` `e49590bc…`, `…Lifecycle.mjs` `6531ec51…`, `…P4Compare.mjs` `b5066e5d…`, `…Gate.mjs` `cb56ee00…`
- **이번 worktree(CMD-046) 적용 여부: 미적용(`appliedInThisWorktree: false`)** — P1이 보류되어 실제 브라우저 장시간 계측을 수행하지 않았고, QA 전용 작업이라 제품 코드/`package.json`에 영향을 주지 않는다. 후속 사이클에서 승인 환경이 생기거나 잔여 안정성 검증을 할 때 동일 worktree에서 이 하네스를 호출한다.
- 참고: `tests/counterCacheByteAccountingCmd043.test.ts`의 미사용 상수 `OVERSIZED_BYTES`는 `21c7c73`(main)에 그대로 남아 있어 전체 ESLint가 121 problems(main 기준선 120 + 1)다. CMD-045 로컬 커밋 `ccd012e`로만 제거된 상태이며(120), 이번 CMD는 QA_ONLY·제품 코드 0줄이라 main에 반영하지 않았다. **`eslint src`는 0 errors 1 warning(기존 `BossBattle.tsx:1266`)로 신규 오류·경고 0.**

---

## 2. P1 — 실행 가능한 잔여 안정성 검증 (보류)

- P0에서 새 환경이 확인되지 않았으므로 **P1 미실시**: 4보스 실제 브라우저 호환성(Firefox/WebKit) · 장시간 자원·GC 후 heap 추세(600초) · 10분 자연 생존 · 무피격 강제 구조는 이번 CMD에서 수행하지 않는다.
- 지시대로 이미 완료한 235초 계측을 같은 300초 상한으로 재반복하지 않았다(`repeated235sMeasurement: PROHIBITED_BY_CMD046`).
- 상태 갱신: `LONG_RUN_CONTINUOUS_10MIN_PENDING` = `INCOMPLETE_ENVIRONMENT_LIMIT` · `LONG_RUN_NATURAL_SURVIVAL_PENDING` = `PENDING` · `LONG_RUN_POST_GC_HEAP_GROWTH_FOLLOWUP_PENDING` = `ANALYZED_BOUNDED_WARMUP` 유지. 기존 기준선·미검증 목록은 §8에 그대로 기록했다.

---

## 3. P2 — 기존 4보스 게임성 개선 후보 재평가 (BAL-01~09)

원자료: `docs/data/remaining-qa-gameplay-cmd046/p2/bal-revaluation.json` · 이전 검토: `docs/CROSS_BOSS_BALANCE_REVIEW_CMD030_20261228.md` · `docs/data/cross-boss-balance-cmd030/`

- CMD-030 이후 제품 전투 코드 변경은 **BAL-01(검격 위험 범위 표시, 렌더링 전용·판정 0줄)** 뿐이며, BAL-02~09 관련 전투 수치·시간표는 **변경 0**이다. 따라서 CMD-030 정규화 지표(64구간·폭주·무한·정지)는 현재 라이브에도 유효하다.

| ID | 영역 | 현행 상태 | CMD-046 처분 |
|---|---|---|---|
| **BAL-01** | 크로노 검격 표시/판정 정합성 | **`FIXED_LIVE`** — Beta 6.4.3 `c8e4cc4` · 후보 B `fb214bf` · CMD-031/032 · 중심 띠 26px + 6px 여유 띠 + ±19px 경계선 · 판정 0줄 | **완료 유지** · 재개봉 없음(사람 시각 안전성·전체 난이도 검증 완료 의미 아님) |
| **BAL-02** | 기어 나이트 불능 잔여 역전 | 불능 봇 피해 S1 10.0 → **S2 16.67~23.9**(검격 55.3%·고정 2.1%) → S3 6.67 → S4 10.0 · 어려움 S3 24.0 > S4 10.67 · `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING` | **체감 대기 · 자료 정리** — 자동 지표만으로 추가 변경 금지 |
| **BAL-03** | 보이드 어려움·불능 3단계 압박 하락 | 불능 S2 6.67 → **S3 0** → S4 3.33~10 · 어려움 S2 4 → S3 0 → S4 4 · 3단계는 붕괴 없는 유일 단계 · `VOID_STAGE3_DIFFICULTY_FOLLOWUP_PENDING` | **체감 대기 · 자료 정리** — 압축 추가 축소·중력 상한 상향 제외 유지 |
| **BAL-04** | 크로노 정지 클리어·난이도 곡선 | 정지 클리어 쉬움 13/30(43.3%)·보통 6/30(20.0%)·어려움 1/30(3.3%)·불능 0/20 · 불능 S4 단독 창 < S3, 폭주 포함 시 실질 최고 | **학습 난이도 관점 재평가 완료** — 아래 3-1 |
| **BAL-05** | 크로노 폭주 초반 91f 공백·late 편중 | 예고 120f → 첫 스폰 211(공백 91f ≈ 1.52초·시작 3.52초) · early 17.7 / mid1 9.9 / mid2 19.4 / **late 30.6%** · 4종 조합은 elapsed 1091(18.2초)부터 3웨이브 | **우선 타당성 재검토 완료** — §4 · 변경 0 · 결함 확정 아님 |
| **BAL-06** | 기어 회전기어 판독성 | 그려진 통로 82~104px vs 실효 42~65px(51~64%) · falseSafe 0 · 9+ 훑기 2.652px/f(102%) · 저사양 6× 성능 하락으로 **`PERFORMANCE_HOLD` · 현행 F** | **현행 F 유지 · 동일 후보 재실험 금지** |
| **BAL-07** | 미러 잔여 밸런스 | 고정 안전 2.07~58.57% · easy 스폰 무피해 · 봇 15/16단계 0(hard-1 5.33/60s) · 2→3 완화(easy −3.0pt·normal −0.8pt) · 불능 1→2 −1.5pt·3→4 −0.5pt · C1 후반 하한 미도달 | **`FROZEN_PENDING_USER_FEEDBACK` 동결** · 체크리스트 6항 유지 · 임의 상향 금지 |
| **BAL-08** | 무한모드 후기 압박·반복성 | 크로노 13+ 수치 고정·조합 회전(위협 최대 32.7~33.6%) · 기어 13+ 재사용 · 보이드 13+ S3=S4 · 미러 8+ 상한 · 보이드 9~12 통로 46~48px · 10분 자연 미달 | **장기 후보 보존** |
| **BAL-09** | 무한모드 업적·연출 콘텐츠 | 기어·보이드·미러 12사이클 완료 업적 없음(크로노만 `chrono.cycle12.cleared`) · 전용 연출 없음 · 미러 히든 업적 0 | **콘텐츠 후보 보존(결함 아님)** |

### 3-1. BAL-04 학습 난이도 관점 재평가

| 난이도 | 정지 클리어(이동 0·완벽 반격) | 학습 난이도 관점 해석 | 처분 |
|---|---|---|---|
| 쉬움 | 13/30 (**43.3%**) | 원리·패턴 학습 여유로 설계 의도 범위. 고정 안전 4px 46.25%·탄 3종+검격 | **현행 유지 확정** |
| 보통 | 6/30 (**20.0%**) | 5판 중 1판꼴로 이동 없이 통과 — 보통의 역할(타이밍·복수 조합 적응)과 어긋날 수 있음 | **체감 후보 유지**(승찬 피드백 후) |
| 어려움 | 1/30 (3.3%) | 사실상 이동 필요 | 체감 후보 유지(영향 미미) |
| 불가능 | 0/20 (0%) | 이동 강제 · S4 단독 창(17.5%·131.9px·봇 0)은 S3·어려움 S4보다 약하나 직후 1,440f 폭주(30.6%·102.8px) 포함 시 실질 최고 | **폭주 포함 기준 유지** |

### 3-2. 우선순위 갱신

1. **BAL-05** — 타당성 분석 완료 · 변경 비용 저~중 · 승찬 체감 확인 즉시 독립 후보 CMD(A1 vs A3) 검증 가능
2. **BAL-02** — 기어 불능 2단계 > 3·4단계 잔여 격차(체감 확인 필요)
3. **BAL-03** — 보이드 어려움·불능 3단계 봇 피해 0(체감 확인 필요)
4. **BAL-04** — 학습 난이도 재평가 완료 · 쉬움 유지 · 보통·어려움 체감 후보
5. **BAL-07** — 승찬 직접 플레이 피드백 최우선 대기 · 동결
6. **BAL-06** — `PERFORMANCE_HOLD` · 현행 F 유지
7. **BAL-08** — 무한 후기 장기 후보
8. **BAL-09** — 콘텐츠 후보(결함 아님)

- **자동 지표만으로 확정 가능한 새 후보: 없음**(BAL-01 완료 · BAL-06 성능 보류 · BAL-07 동결). 나머지는 모두 **승찬님 직접 플레이 체감 확인**이 선행 조건이다. 체감 피드백이 오면 해당 항목이 최우선이 된다.

---

## 4. BAL-05 — 크로노 불가능 최종 폭주 91f 공백 타당성 분석 (설계·분석 전용)

원자료: `docs/data/remaining-qa-gameplay-cmd046/p2/chrono-rampage-timeline.json` (스크립트 `scripts/chronoRampageCmd046Analysis.mjs` · 소스 3파일 SHA-256 기록 · **제품 코드 0줄**)
원본 대조: `BBS_chrono_e2e_cmd015/docs/data/chrono-e2e-cmd015/p3/rampage.json` · `docs/CHRONO_FULL_QA_CMD015_20261227.md` §4

### 4-1. 현행 시간표 — 소스 규칙 재현 = CMD-015 원자료 완전 일치

- 소스: `BossBattle.tsx` L85–86(`RAMPAGE_WARNING_DURATION = 120`, `RAMPAGE_DURATION = 22 * 60 = 1320`) · L986–997(`rampageElapsed = patternTick - 120` · `interval = elapsed >= 1020 ? 110 : 105` · `shouldSpawn = !isRampage || elapsed >= 0` · `patternTick % interval === 1`) · `bullets.ts` L234–254(구간 경계 `elapsed < 300` hands+radial / `< 600` hourglass / `< 1080` blades / 이후 4종 전부) · `achievementTrackers.ts` L20·L181(HP1 조건)
- 검증: `sourceChecksAllPass: true`(상수·조건·경계 14검사 전부 소스에서 확인) · **`matchesSimulatedBaseline: true`** — 시뮬레이션 12스폰의 `patternTick·elapsed·interval`이 CMD-015 원자료(모든 시드 동일)와 **완전 일치**(첫 211·마지막 1431·spawnCount 12)

| # | patternTick | elapsed(f) | 폭주 시작 기준(초) | 예고 종료 기준(초) | 간격(f) | 조합 |
|---|---|---|---|---|---|---|
| 1 | 211 | 91 | 3.517 | 1.517 | 105 | hands+radial |
| 2 | 316 | 196 | 5.267 | 3.267 | 105 | hands+radial |
| 3 | 421 | 301 | 7.017 | 5.017 | 105 | hourglass |
| 4 | 526 | 406 | 8.767 | 6.767 | 105 | hourglass |
| 5 | 631 | 511 | 10.517 | 8.517 | 105 | hourglass |
| 6 | 736 | 616 | 12.267 | 10.267 | 105 | blades |
| 7 | 841 | 721 | 14.017 | 12.017 | 105 | blades |
| 8 | 946 | 826 | 15.767 | 13.767 | 105 | blades |
| 9 | 1051 | 931 | 17.517 | 15.517 | 105 | blades |
| 10 | 1211 | 1091 | 20.183 | 18.183 | 110 | 4종 전부 |
| 11 | 1321 | 1201 | 22.017 | 20.017 | 110 | 4종 전부 |
| 12 | 1431 | 1311 | 23.850 | 21.850 | 110 | 4종 전부 |

> **정정(2026-12-29 · GPT 검수 반영)**: 초기 표의 「시작 후(초)」 열은 1~2행이 폭주 시작 기준(3.517·5.267초), 3행 이후가 예고 종료 기준(elapsed/60)으로 혼용되어 있었다. 폭주 시작 기준(patternTick/60)과 예고 종료 기준(elapsed/60) 두 열로 분리한다. 첫 스폰 시각(patternTick 211)과 탄환이 플레이어에게 실제 도달할 수 있는 최초 시각은 별개이며, 도달 최초 시각은 이번 분석에서 계측하지 않았다.

- 예고: patternTick 1~120(2.0초) 스폰 0. **예고 종료(120) → 첫 스폰(211) = 91f = 1.517초**(폭주 시작 후 3.517초). 총 창 1,440f(120+1,320) + 시작 히트스톱 7f = 1,447f.
- 구간 통계(CMD-015 원자료): warning 최대 탄 0 · early(0–5s) 최대 탄 85·위협 17.7%·통로 123.9px·평균 위협 8.1% · mid1(5–10s) 50·9.9%·190.8px·4.7% · mid2(10–18s) 15·19.4%·311.7px·4.6% · **late(18–22s) 120·30.6%·102.8px·17.0%**·고정 안전점 34(1.0%).

### 4-2. 공백의 원인 — 의도된 준비 시간인가?

- 스폰 규칙은 `elapsed >= 0 && patternTick % interval === 1` 이다. `patternTick`(1부터 시작) 기준 모듈러스 그리드 지점은 106, 211, 316, … 인데, **106은 예고 중(elapsed −14)이라 제외**되고, 예고가 끝나는 120 이후 첫 그리드 지점이 **211**이라서 91f가 빈다.
- 코드 주석은 `"2s warning, then 22s rampage. Final overlap lasts 4 seconds."` · `"Schedule: 0-5s hands+radial, 5-10s hourglass, 10-18s blades, 18-22s all patterns combined."` 뿐이며, **"첫 공격을 지연한다"는 상수·주석·의도 표기는 없다**. 예고 중 스폰을 막는 `shouldSpawn = !isRampage || elapsed >= 0` 게이트를 `patternTick` 기준 그리드에 얹은 결과다.
- **판정**: **오류로 확정하지 않지만, 의도된 준비 시간이라기보다 모듈러스 그리드 정렬의 구조적 부산물**로 보는 것이 코드 근거에 부합한다. 다만 플레이어가 이 1.52초를 "호흡"으로 느끼는지는 사람 체감 영역이다.
- 참고로 "시간 붕괴! 모든 패턴이 동시에 몰아친다!" 메시지는 `elapsed === 1080`(patternTick 1200)에 표시되지만 첫 4종 웨이브는 1211(elapsed 1091)로 **11f(0.18초) 뒤**에 나온다(메시지가 공격보다 먼저 뜨는 것은 자연스러움).

### 4-3. 폭주 시작 시 메시지·연출·공격 예고의 연결성

| 시점(patternTick) | 연출 | 공격 |
|---|---|---|
| 0 (startRampage) | 메시지 「시계탑이 한계에 도달했다… 폭주를 견뎌라!」 · `chronoRampageBurst` 파티클 · `sfx.chronoRampage()` · 붉은 테두리 맥동 시작 · `rageLevel = min(1, pt/60)` | 탄·경고선 0으로 비움 |
| 1~120 (예고 2초) | 붉은 테두리 + **수축 시계 링 + 눈금 24개 순차 점등**(`rampageWarning`) | **스폰 0** |
| 121~210 (91f ≈ 1.52초) | 경고 링 사라짐 · `rageLevel`은 60에서 이미 포화 · 붉은 테두리 맥동만 계속 · **스폰음 없음** | **스폰 0** |
| 211 | `sfx.chronoRadial()` + 웨이브 | 첫 hands+radial 46발(불능) |
| 1200 / 1211 | 「시간 붕괴!…」 메시지 | 11f 뒤 첫 4종 웨이브 |

- **연결성 문제**: 예고 링·눈금이 "곧 온다"고 예고하고 끝나는데, 그 뒤 91f 동안 스폰·예고·소리 변화가 없어 **예고 → 공격 사이가 끊겨 보일 수 있다**. 특히 예고 링이 끝나는 120과 첫 공격 211 사이에 시각·청각 큐가 없다.

### 4-4. 유지안 vs 개선안 비교 (모두 가상 · 소스 변경 0)

| 안 | 변경점 | 첫 스폰(공백) | 첫 위협 시작 | 총 스폰 | 구성 (hands+radial / hourglass / blades / 4종) | 최대 웨이브 간격 | 후반 4종 3웨이브(1091·1201·1311) | 22초 총 시간 | HP1 업적 영향 | 회귀 위험 |
|---|---|---|---|---|---|---|---|---|---|---|
| **C 현행 유지** | 없음 | 211 (91f = 1.517s) | 3.517s | 12 | 2 / 3 / 4 / 3 | 160f | 유지 | 유지 | 기준선 | 없음 |
| **A1 오프닝 웨이브 추가** | 스폰 조건 1곳(`patternTick === 121`) | **121 (1f = 0.017s)** | **2.017s** | **13** | 3 / 3 / 4 / 3 | 160f | **유지(불변)** | 유지 | 초반 +1 웨이브로 소폭 상승 | 낮음~중간 |
| **A2 elapsed 기준 그리드** | 105 그리드 기준 1곳(`elapsed % 105 === 1`), 110 그리드 유지 | **121 (1f)** | **2.017s** | **13** | 3 / 3 / 4 / 3 (초반 90f 앞당겨짐: 121·226·331·436·541·646·751·856·961·1066) | 145f | **유지(불변)** | 유지 | 초반 +1 웨이브로 소폭 상승 | 중간 |
| **A3 12스폰 보존 스케치** | 그리드 기준·상한(9웨이브) + 구간 경계 2개(300→205 · 600→500) = **3~4곳** | **121 (1f)** | **2.017s** | **12** | 2 / 3 / 4 / 3 (121·226·331·436·541·646·751·856·961 + 1211·1321·1431) | **250f** (961→1211 ≈ 4.17초 침묵) | **유지(불변)** | 유지 | 구성 유지로 영향 최소 | 중간(시간표 재배치) |
| **B 공백+후반 분산** | 오프닝 1개 추가 + 마지막 4종 웨이브(1431) 1개 제거 | **121 (1f)** | **2.017s** | 12 | 3 / 3 / 4 / **2** | 160f | **감소(3→2)** | 유지 | 후반 부담 감소로 약간 완화 | 중간~높음(후반 압박 감소) |

- **핵심 발견 1**: "첫 공격만 앞당기고 공격 수 12를 유지"하는 1~2 상수 변경은 현재 그리드 구조로 성립하지 않는다. 105f 그리드를 예고 종료(121)에 맞추면 그리드가 1칸 늘어 **13스폰**이 되고(A1·A2), 12스폰을 유지하려면 A3처럼 그리드 상한과 구간 경계를 함께 조정해야 하며 그 대가로 **마지막 blades(961) → 첫 4종(1211) 사이 250f(4.17초)**의 긴 간격이 생긴다(현행은 1051→1211 160f).
- **핵심 발견 2**: 후반 4종 3웨이브(1091·1201·1311)는 **A1·A2·A3 모두에서 그대로 보존**된다. 후반 압박을 유지한 채 초반 공백만 줄이는 것이 가능하다(A1이 가장 침습적이지 않다 — 바꾸는 곳 1개, 후반·구간 경계 불변).
- **핵심 발견 3**: B는 후반 복합 웨이브를 3→2로 줄여 "마지막 복합 공격 구간의 압박 보존" 조건과 상충한다. late 편중(평균 위협 17.0% vs mid 4.6~4.7%)을 다루고 싶다면 별도 체감 확인 후 별도 설계안이 필요하다.
- **GPT 검수 추가 제안 A4(미검증 설계 후보 · 구현·승인 아님)**: 기존 첫 스폰 211f만 121f로 독립 대체하고 2번째 스폰 316f부터 기존 시간표 유지 → 총 12웨이브·패턴 조합별 구성·후반 3웨이브 불변, 대신 1→2번째 스폰 간격이 195f(약 3.25초)로 늘어난다. 향후 BAL-05 재개 시 A1·A4 비교 대상에 포함한다.

### 4-5. HP 1 진입 및 히든 업적 영향

- 업적 **`chrono.hp1RampageClear`「시간의 틈새」**: 불가능 · 연습 아님 · **승리** · **폭주 진입 시점 HP === 1** (threshold 1 · `startRampage`에서 1회 캡처). **어느 안도 업적 판정 코드·조건은 변경하지 않는다.**
- 기준선 증거(CMD-015): 자연 자동 6판 5승 1패(패배 1판은 폭주 진입 HP1에서 late 피격) · 강제 HP1 8시드 **승리 2/8**(2판 모두 eligible) · 봇 HP1(반응 0/12/24×6시드) **0/18** — HP1 폭주 통과는 사실상 무피격 요구.
- 영향: A1/A2는 초반(약 2.0초)에 hands+radial 웨이브 1개(46발)가 늘어 무피격 요구 난이도가 소폭 상승한다. A3는 총 웨이브 수·구성이 같아 영향이 가장 작다. B는 후반 1웨이브 감소로 후반 부담이 줄어 HP1 클리어가 약간 쉬워질 수 있다. **HP1 진입 시점(4단계 종료 → startRampage)·총 22초 창·마지막 반격 진입은 모든 안에서 불변**이다.

### 4-6. 결론·권장 처분

- **분류**: `DESIGN_REVIEW_CANDIDATE` — **리듬·연출 연결성 개선 후보(결함 확정 아님)**. 오류로 확정되지 않았고, 실제 플레이에서 답답한지도 아직 모른다.
- **이번 CMD 변경: 0줄**(제품 코드·시간표·수치·판정·피해량 금지 준수).
- **권장**: 승찬 체감 확인(체크리스트 CH-1) 결과에 따라 —
  - "괜찮다/준비 시간이다" → **현행 유지(C)**, 추적 닫음.
  - "답답하다/끊긴다" → **독립 후보 CMD 제안**: `BAL-05 폭주 초반 공백 개선 후보 검증` — **A1**(변경 1곳·총 13스폰 수용·후반 불변·최소 침습) vs **A3**(12스폰·구성 유지·250f 간격 주의) 비교 계측(첫 스폰 시각·구간 위협·봇 HP5/HP1·브라우저 타임라인·기존 QA 회귀). 채택 전 제품 변경·배포 금지.

---

## 5. P3 — 승찬님 직접 플레이 체크리스트 (4보스)

원자료: `docs/data/remaining-qa-gameplay-cmd046/p3/play-checklist.json` (4보스 18항목 + 공통 1 = **19항목**). 자동 QA(엔진·자동 회피·정적 격자)는 통과했지만 **사람의 체감·시각 판독·난이도 완료 판정**은 직접 플레이 영역이다. 항목 번호로 짧게 답하면 바로 다음 작업에 반영한다. 응답을 기다리느라 작업을 멈추지 않는다.

### 크로노 (5항목)
1. **CH-1 폭주 진입 흐름(BAL-05)** — 예고 2초 → 약 1.52초 공백 → 첫 공격(시작 3.52초). 공백이 (a) 답답한가 (b) 준비 시간으로 괜찮은가? 마지막 4초 압박 편중 체감은?
2. **CH-2 검격 위험 범위 표시(BAL-01)** — 중심 띠 + 6px 여유 띠 + ±19px 경계선이 실제 피격 범위와 맞아 보이는가? 여유 띠가 거슬리지 않는가?
3. **CH-3 불가능 난이도(BAL-04)** — 1→4단계→폭주 순 난이도 상승 체감? 4단계 단독 창은 호흡으로 적절한가? 폭주·HP1 업적 난이도는?
4. **CH-4 쉬움·보통 정지 클리어(BAL-04)** — 이동 없이 이겨지는 판(쉬움 43.3%·보통 20.0%)이 괜찮은가? 보통에서 이동을 더 강제해야 하는가?
5. **CH-5 무한 후기(BAL-08)** — 13+ 수치 고정·조합 회전의 반복감·압박은?

### 기어 나이트 (4항목)
1. **GK-1 회전기어 통로 판독성(BAL-06)** — 그려진 통로보다 실제 안전 폭이 좁게 느껴지는가? 9+ 수평 훑기(플레이어의 102%) 추종 부담은? *(현재 개선 후보는 성능 때문에 보류)*
2. **GK-2 불가능 2~4단계 흐름(BAL-02)** — 불능 2단계가 3·4단계보다 어렵게 느껴지는가? 3단계 2부 전환(270f) 읽기 난이도는? 어려움 3·4단계 순서 체감은?
3. **GK-3 쉬움·보통 3단계 학습 구간** — 회전기어 단독(1대·2대) → 4단계 복합으로 넘어가는 흐름이 적절한가?
4. **GK-4 무한 9+·후기/12사이클 업적(BAL-08·09)** — 후기 압박·반복감은? 12사이클 업적·연출이 있으면 좋겠는가?

### 보이드 (4항목)
1. **VD-1 중력 반전** — 방향·타이밍이 읽히는가? 조작감은?
2. **VD-2 공간 압축 경계** — 경계가 명확한가? 유지 시간(2초)·경계 피해 규칙이 납득되는가?
3. **VD-3 어려움·불능 3단계(BAL-03)** — 3단계(압축+궤도+중력, 붕괴 없음)가 학습 구간으로 적절한가, 너무 쉬운가?
4. **VD-4 무한 후기(BAL-08)** — 9~12 통로(46~48px)가 빠듯한가? 13+ S3=S4 반복이 거슬리는가?

### 미러 (5항목 · `FROZEN_PENDING_USER_FEEDBACK`)
1. **MR-1 C1/G1/V1/M1 재미·차별성** — 네 패턴이 구별되고 재미있는가? 가장 답답하거나 애매한 패턴은?
2. **MR-2 전체 난이도(BAL-07)** — (과거 "난이도 부족" 피드백 이후) 지금은 어떤가? 2→3 완화·불능 4단계 압박 체감은?
3. **MR-3 G1 32px 통과 폭·예외 30px 2건** — 답답하지 않은가? 30px 예외가 불합리하지 않은가?
4. **MR-4 C1 후반 하단 미도달** — 후반 C1이 아랫쪽까지 오지 않아 허전한가?
5. **MR-5 폭주 마지막(V1 복제 20f·t=1394 M1 피격)·무한 8+** — 불합리하게 느껴지지 않는가? 후기 압박·반복감은?

### 공통 (1항목)
- **XB-1** — 실제 폰(Android)에서 소리·터치·가로 전환이 이상하지 않은지(실기기·청취·가로는 자동 QA로 대체 불가).

---

## 6. P4 — 최종 합격 기준 16항 점검 (`gate.json` · **16/16 PASS**)

| # | 합격 기준 | 결과 | 근거 |
|---|---|---|---|
| 1 | 최신 정상 `origin/main` 기준 확인 | **PASS** | `git fetch origin` 첫 403/스킬 가드 → 재시도 1회 성공 rc=0 · 변동 0 · `origin/main` `21c7c738625935c3750dc55af7b2a461325ef3a7` · worktree base `21c7c73` |
| 2 | 잔여 환경 목록 및 가용성 정직 기록 | **PASS** | `environment/environment.json` (§1) |
| 3 | 불가능 환경을 다른 모사 시험으로 대체해 합격 처리하지 않음 | **PASS** | P1 미실시 · UA 변경/모사 대체 0 · 235초 재반복 0 · 브라우저 설치 0 |
| 4 | CMD-045 신규 계측 방식 적용 여부 기록 | **PASS** | `gate/cmd045-harness-tracking.json` — 채택 `0031b58`·`39f804c`·`ccd012e` · `appliedInThisWorktree: false` |
| 5 | 기존 보스 게임성 후보 재평가 완료 | **PASS** | `p2/bal-revaluation.json` (§3) |
| 6 | BAL-05 유지안·개선안 비교 완료 | **PASS** | `p2/chrono-rampage-timeline.json` — 유지 C · A1 · A2 · A3 · B 비교 (§4) · CMD-015 원자료 완전 일치 |
| 7 | 4보스 직접 플레이 체크리스트 작성 | **PASS** | `p3/play-checklist.json` (§5 · 19항목) |
| 8 | 공식 테스트 32스위트 6,694건 유지 | **PASS** | `gate/tests-summary.json` — 32/32 · **6,694건** · 전부 rc=0(part1 31스위트 6,439 + `mirror-generator` 255/192.2s) |
| 9 | frame-pacer 64/64 | **PASS** | `gate/frame-pacer.txt` — ✓ 64건 모두 통과 |
| 10 | typecheck 오류 0 | **PASS** | `gate/typecheck.txt` rc=0 |
| 11 | ESLint src 신규 오류·경고 0 | **PASS** | `gate/eslint-src.txt` — 0 errors 1 warning(기존 `BossBattle.tsx:1266`) · 참고 전체 `eslint .` 121 problems(main 기준선 120 + CMD-043 테스트 `OVERSIZED_BYTES` 1 — CMD-045 로컬 `ccd012e`로만 제거, main 미반영) |
| 12 | Beta 6.4.5 기준 빌드 재현 | **PASS** | env-less build `index-CdMpLPqR.js` **288,995 B** sha256 `9f31a1779ae4ebad84612e2a329c283cea5d0e303e24184d1417bd6de61b058c`(CMD-044/045와 바이트 동일) · `gate/build.txt`·`dist-checks.txt` |
| 13 | 제품 코드·버전·패치노트 변경 0 | **PASS** | `git diff 21c7c73 -- src public package.json` **0줄** · TitleScreen `Beta 6.4.5` · `Beta 6.4.6` 표기 0 · 패치노트 44항목 최상단 `Beta 6.4.5` · `package.json` version 0.0.0 |
| 14 | 기존 음원 5트랙 SHA-256 불변 | **PASS** | `gate/audio-sha256.txt` — public=dist=기준선 5/5(title `280d1dba…`·chrono `244c7506…`·gearknight `26bad07e…`·void `649d5956…`·mirror `dac87311…`) |
| 15 | Glitch/Root 변경 0 | **PASS** | 제품 diff 0줄 · `gate/dist-checks.txt` glitch 문자열 0 |
| 16 | 운영 DB 요청·쓰기, push 및 배포 0 | **PASS** | 운영 DB 요청·쓰기 0(정적·단위 테스트·로컬 build·환경 표본 Chromium `about:blank`만) · 로컬 브랜치 `tmp/remaining-qa-gameplay-cmd046` 커밋만 · `origin/main` 무변경 · push/배포 0 |

---

## 7. P5 — 산출물·재현 방법

- 보고서: `docs/REMAINING_QA_GAMEPLAY_REVIEW_CMD046_20261229.md` (이 문서 · §10 GPT 검수 결과 포함)
- 원자료 `docs/data/remaining-qa-gameplay-cmd046/`:
  - `gate.json` — 16항 판정·기준선·요약
  - `environment/environment.json` — P0 환경 표본(호스트·소프트웨어·엔진·기기·디스플레이·장시간 제약·CMD-033 대조)
  - `p2/bal-revaluation.json` — BAL-01~09 재평가·BAL-04 학습 재평가·우선순위
  - `p2/chrono-rampage-timeline.json` — BAL-05 소스 재현 타임라인·CMD-015 대조·C/A1/A2/A3/B 비교·영향 분석
  - `p3/play-checklist.json` — 4보스+공통 19항목 체크리스트
  - `gate/static-gate.json` · `gate/typecheck.txt` · `gate/eslint-src.txt` · `gate/eslint-total.txt` · `gate/frame-pacer.txt` · `gate/build.txt` · `gate/dist-checks.txt` · `gate/audio-sha256.txt` · `gate/product-diff.txt` · `gate/version-check.json` · `gate/cmd045-harness-tracking.json`
  - `gate/tests-summary.json` · `gate/runlogs/*.log`(32개)
  - `gpt_review_cmd046.txt` — GPT 검수 원문(§10)
- 스크립트:
  - `scripts/remainingQaGameplayCmd046Env.mjs` — 환경 표본 1회
  - `scripts/remainingQaGameplayCmd046Gate.mjs` — 32스위트 실행·집계(`--skip mirror-generator --part 1` / `--only mirror-generator --part 2`)
  - `scripts/remainingQaGameplayCmd046GateStatic.mjs` — typecheck·eslint·frame-pacer·build·음원 SHA·diff·버전·CMD-045 추적
  - `scripts/chronoRampageCmd046Analysis.mjs` — BAL-05 시간표 재현·비교
- 재현 예:
  - `PATH=/workspace/tools/node20/bin:$PATH node scripts/chronoRampageCmd046Analysis.mjs --out docs/data/remaining-qa-gameplay-cmd046/p2/chrono-rampage-timeline.json`
  - `PATH=/workspace/tools/node20/bin:$PATH node scripts/remainingQaGameplayCmd046GateStatic.mjs`
  - `PATH=/workspace/tools/node20/bin:$PATH node scripts/remainingQaGameplayCmd046Gate.mjs --skip mirror-generator --part 1` → `--only mirror-generator --part 2`
  - `PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu node scripts/remainingQaGameplayCmd046Env.mjs --out docs/data/remaining-qa-gameplay-cmd046/environment/environment.json`
- 경계: 제품 코드 0줄 · 기존 worktree 미수정 · 운영 DB 0 · 원격 push/배포 0 · 로컬 커밋은 `tmp/remaining-qa-gameplay-cmd046`에만.

---

## 8. 미검증·한계 · 추적 목록

### 8-1. 추적 항목 상태 (변경 없음 · 유지)

| 코드 | 상태 | 내용 |
|---|---|---|
| `LONG_RUN_CONTINUOUS_10MIN_PENDING` | **`INCOMPLETE_ENVIRONMENT_LIMIT` 유지** | 셸 1회 300초 상한 → 단일 600초 실제 rAF 불가 · 최장 235초(CMD-045) |
| `LONG_RUN_NATURAL_SURVIVAL_PENDING` | **`PENDING` 유지** | 10분 단일 자연 생존 4보스 미달(봇 최장 183.9/201.5/336.3/92.0초) · 합산 금지 |
| `LONG_RUN_POST_GC_HEAP_GROWTH_FOLLOWUP_PENDING` | `ANALYZED_BOUNDED_WARMUP` 유지 | 235초 반복 진입 범위 · 600초 미검증 |
| `VISUAL_FLICKER_FOLLOWUP_PENDING` | 추적 유지 | 자동 픽셀 계측 한계·광과민 안전 보증 아님 |
| `BAL-01` | `FIXED_LIVE` 유지 | Beta 6.4.3 · 검격 위험 범위 시각화(사람 시각 판정은 CH-2) |
| `BAL-06` | `PERFORMANCE_HOLD` · 현행 F | 동일 후보 재실험 금지 |
| `MIRROR_DIFFICULTY_FOLLOWUP_PENDING` | `FROZEN_PENDING_USER_FEEDBACK` | `MIRROR_C1_LATE_WINDOW_REACH_FOLLOWUP_PENDING` 유지 |
| `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING` | 유지 | BAL-02 체감 대기 |
| `VOID_STAGE3_DIFFICULTY_FOLLOWUP_PENDING` · `VOID_ENDLESS_LATE_CYCLE_FOLLOWUP_PENDING` · `VOID_ORBIT_CORE_EXPIRY_FOLLOWUP_PENDING` | 유지 | BAL-03·BAL-08 |
| `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` · `ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` | `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` 유지 | 저장 구조 자체 미해결(안내 완화) |
| `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` | 유지 | — |
| `LONG_RUN_QA_INSTRUMENTATION_RETENTION_FOLLOWUP_PENDING` · `COUNTER_CACHE_TEST_UNUSED_CONST_FOLLOWUP_PENDING` | `RESOLVED_QA_ONLY` 유지(CMD-045) | 로컬 QA 전용 · `FIXED_LIVE` 아님 · `UNUSED_CONST`는 **로컬 수정 완료(`ccd012e`)·main 미반영** → 이 worktree의 ESLint 121 problems(기준선 120 + 1)는 신규 회귀 아님 |
| `BAL-05` | `ANALYZED_PENDING_USER_FEEDBACK` | 이번 분석 완료 · 체감 확인 후 독립 후보 CMD 조건부 |
| Glitch 신규 구현·출시 / Root 실제 제작 | 보류 유지 | 미러 완료 판정 전 |
| Firefox/WebKit 실제 엔진 · Android/iOS 실기기 · 하드웨어 GPU · 물리 120/144Hz | **`ENVIRONMENT_UNAVAILABLE`** | UA 변경 대체 금지 |

### 8-2. 미검증 한계

- 사람 직접 플레이 0판(이번 CMD도 자동·정적 분석만 — 난이도 체감·폭주 공백 체감·시각 판독·청취·미러 완료 판정은 승찬님 영역).
- Android/iOS 실기기 0 · Firefox/WebKit 0 · 하드웨어 GPU 0(SwiftShader) · 물리 120/144Hz 0 · 단일 600초 실제 rAF 0 · 10분 단일 자연 생존 미달.
- BAL-05 분석은 소스 재현 + CMD-015 원자료 대조이며, 설계안 A1/A2/A3/B 의 실제 위협 비율·봇 피해는 이번에 시뮬레이션하지 않았다(설계·타당성 분석까지만 — 변경 필요성 입증 시 독립 후보 CMD에서 계측).
- BAL-02~09 자동 지표는 CMD-030/CMD-015/018/021/022 원자료 재사용이며 이번에 재계측하지 않았다(전투 코드 변경 0 확인에 근거).
- GPT 검수는 첨부 보고서·소스·원자료·게이트 JSON 기반이며 별도 브라우저 테스트를 독립 재실행하지 않는다.

---

## 9. 검토 요청 (GPT)

1. **`CMD-20261225-046` 기술 검수 판정** — P0~P5·합격 기준 16항(16/16)·게이트(32스위트 6,694건·frame-pacer 64/64·typecheck 0·eslint src 0 errors·build `index-CdMpLPqR.js` 288,995 B·음원 5트랙 SHA 불변·제품 diff 0줄·DB 0·push/배포 0).
2. **P0/P1 처분** — 새 환경 없음(`changedSinceCmd033: false`) → `ENVIRONMENT_UNAVAILABLE`/`INCOMPLETE_ENVIRONMENT_LIMIT` 유지·P1 보류·235초 재반복 0 수용. CMD-045 채택 하네스 추적(`0031b58`·`39f804c`·`ccd012e` · 이번 worktree 미적용)의 기록 방식 확인.
3. **BAL-04 학습 난이도 재평가·우선순위 갱신 수용** — 쉬움 현행 유지·보통/어려움 체감 후보·불능 S4 폭주 포함 기준. 자동 지표만으로 확정 가능한 새 후보 없음 확인.
4. **BAL-05 결론 수용** — 91f 공백 = `patternTick % interval === 1` 그리드 정렬 부산물(의도 상수 없음) · C/A1/A2/A3/B 비교 · "12스폰 유지 + 첫 스폰만 앞당기기"는 1~2 상수로 불가 · 저장소 코드 0줄 변경 · 결함 확정 아님 · 승찬 체감 후 독립 후보 CMD(A1 vs A3) 제안 방식 확인.
5. **P3 체크리스트(19항목) 수용** — 승찬님 피드백 유도 형식 확인.
6. **다음 작업 CMD 제시** — `NEXT_UPDATE_PLAN_20261228.md`·`DEVELOPMENT_ROADMAP.md`·`AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`와 지금까지 작업 확인. 승찬님 지시(`#8171/#8238`): "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서 확인·분석 후 다음 CMD 제시. **새 CMD는 착수하지 않고 기록·보고만 한다.**

---

## 10. GPT 검수 결과 — CMD-20261225-046 (2026-12-29 KST · 원문 `docs/data/remaining-qa-gameplay-cmd046/gpt_review_cmd046.txt`)

- **판정**: **기술 검수 합격 `COMPLETED`** — 최종 합격 기준 **16/16** · 공식 자동 테스트 **6,694/6,694** · frame-pacer **64/64** · 직접 플레이 체크리스트 **19항목** 채택 · 작업 분류 `QA / DESIGN_ONLY` · **신규 제품 결함 확정 0건** · 현재 라이브 Beta 6.4.5 유지 · 제품 수정·Beta 6.4.6 표기·신규 라이브 배포 불필요 · 로컬 커밋 `9cd6fb9`·`739fee1` 보존.
- **P0~P5**: P0 PASS · P1 "환경 제한 보류"(P1 미실시는 조건부 작업이므로 누락 아님) · P2 PASS · P3 PASS · P4 PASS(16항) · P5 PASS.
- **잔여 환경 QA 최종 처분**: Chromium headless 검증 완료 · Firefox/WebKit 실제 엔진·Android/iOS 실기기·하드웨어 GPU·물리 120/144Hz `ENVIRONMENT_UNAVAILABLE` · 단일 600초 실제 rAF `INCOMPLETE_ENVIRONMENT_LIMIT` · 10분 단일 자연 생존 `PENDING` — **환경 변화 전까지 반복 검증 대상에서 제외**(같은 환경 재조사·235초 세션 반복 불필요). CMD-045 신규 계측 방식은 이번 장시간 계측 없음 → 미적용 정상. CMD-045 채택 커밋 `0031b58`·`39f804c`·`ccd012e`는 아직 원격 main 미반영 → 향후 QA 자산 통합 과정에서 처리 · `COUNTER_CACHE_TEST_UNUSED_CONST_FOLLOWUP_PENDING`은 `RESOLVED_QA_ONLY` 유지에 "로컬 수정 완료·main 미반영" 설명 추가(CMD-046 ESLint 121건은 신규 회귀 아님).
- **BAL-04**: 난이도별 처분 동의 — 쉬움 현행 유지(학습 단계) · 보통 개선 후보 유지 · 어려움 낮은 우선순위 후보 · 불가능 현행 유지(폭주 포함 평가). 자동 완벽 반격 전제 정지 실험만으로 난이도 변경 결정 안 함.
- **BAL-05**: 소스 대조 결과 원인 분석 일치(106f 예고 중 제외 → 211f까지 91f 공백 · 별도 첫 공격 지연 상수 없음 · 모듈러스 그리드 정렬 구조적 결과 수용). 확정 결함 아닌 전투 리듬 개선 후보 유지. 후보 처분: C 현행 채택 유지 · **A1 1순위 후보** · A2 예비 후보 · A3 비교 후보(250f 간격 주의) · B 현 범위 미채택. **추가 설계 후보 A4** 제안(첫 스폰만 211→121f · 2번째 316f부터 유지 · 총 12스폰·후반 3웨이브 불변 · 1→2번째 195f≈3.25초) — 미검증 설계안, 구현·배포 승인 아님. 향후 후보 검증 필수 비교 6항(HP5 폭주 생존·HP1 폭주 생존·구간별 위협도와 연속 회피 경로·첫 공격 실제 도달 시간·후반 복합 압박·마지막 반격 및 업적 지급 조건). 상태 **`BAL-05: ANALYZED_PENDING_USER_FEEDBACK`** 확정. **보고서 §4-1 정정 완료**(폭주 시작 기준/예고 종료 기준 두 열 분리 · 첫 스폰 시각과 실제 도달 최초 시각 구분).
- **P3 체크리스트**: 19항목 모두 채택. 우선 핵심 질문 5개(① 미러 전체 난이도·재미·개선 패턴 ② 크로노 폭주 공백이 답답한지 ③ 기어 나이트 불능 2단계가 3·4단계보다 어려운지 ④ 보이드 어려움·불능 3단계가 너무 쉬운지 ⑤ 공통 모바일 이동·반격·판독). 미러 피드백이 신규 보스 선행 조건이라 최우선. **MR-3 미러 G1 통과 폭 문구는 기존 CMD-022 원자료·실제 판정 기준과 재대조 후 확정**(문서 간 기준 혼용 금지 — 미해결 기록).
- **기존 계획서 종료 판정**: `NEXT_UPDATE_PLAN_20261228.md` 자율 실행 가능 항목 사실상 소진 → 역사 기록으로 유지하고 **승찬님 지시 #8238에 따라 새로운 실행 로드맵 작성**(`docs/NEXT_UPDATE_PLAN_20261229.md`). 앞으로는 실제 플레이 경험 개선 중심·검증된 성능 항목 무근거 반복 금지.
- **다음 작업 `CMD-20261225-047` — 차기 업데이트 계획서 수립 및 기존 보스 플레이 경험 개선 과제 발굴**(`READY_FOR_NEXT_CYCLE` · `PLANNING / QA_ONLY` · 기준 Beta 6.4.5 · 제품 코드 변경 금지 · 목표: 신규 실행 로드맵 확정 · **이번 사이클은 기록·보고만 · 미착수**):
  - **P0** CMD-001~046 완료·보류·미채택·미해결 상태 정리 · 라이브 제품 수정과 로컬 전용 QA 산출물 구분 · CMD-045 하네스·테스트 정리 커밋 확인 · 승인 QA 자산 통합 방법 마련 · 역사적 하네스·미채택 후보 보존 · 모든 과거 검사 재실행 금지.
  - **P1** `docs/NEXT_UPDATE_PLAN_20261229.md` 신규 작성 — 8개 축(① 사용자 피드백 반영 ② 연습모드 사용 경험 ③ 기존 보스 전투 UX ④ 기록·업적 UX ⑤ 무한모드 콘텐츠 설계 ⑥ 저장 안전성 장기 후보 ⑦ Glitch·Root — 승인 경계 유지·설계 문서 한정 ⑧ 환경 의존 QA — 새 환경 확보 시에만) · 각 항목에 기대 효과·실행 비용·영향 범위·필요 승인·검증 및 롤백 기준.
  - **P2** 첫 번째 신규 작업 후보 — **4보스 연습모드 사용성 감사**(진입·패턴 선택·기본형/강화형 구분·현재 패턴·난이도 확인·핵심 회피 이해·반복 연습·재도전/타이틀/재선택 동선·모바일 320/390·기록·업적 오지급 여부·공통 UI 일관성·실전 활용 구조 10항 조사 · 개선 후보 예시 5개 · 결함 확정 아님 · 신규 제품 변경은 GPT 검수 후 독립 CMD).
  - **P3** 장기 콘텐츠 개선 후보 정리(BAL-08·09 — 무한모드 사이클 성취감·후기 반복성·12사이클 숙련 목표·보스별 업적·연출·기록 비교·성장 확인 · 기존 공격 수치 임의 상향 금지 · Glitch·Root 실제 구현 계속 보류).
  - **P4** 대기 항목 및 작업 중단 방지 규칙(환경 없으면 해당 QA만 보류 · 미러 피드백 없으면 미러 밸런스만 동결 · BAL-02~05 체감 없으면 기존 수치 유지 · 신규 콘텐츠 승인 없으면 기존 보스 공통 사용성 개선으로 이동 · 종료한 미세 성능 최적화는 새 결함 근거 없이 재개 금지).
  - **P5** 산출물 — worktree `/workspace/BBS_next_update_plan_cmd047` · branch `tmp/next-update-plan-cmd047` · `docs/NEXT_UPDATE_PLAN_20261229.md` · `docs/NEXT_UPDATE_PLANNING_CMD047_20261229.md` · `docs/data/next-update-planning-cmd047/` · 합격 기준 12항(역사 기록 보존 · CMD-001~046 정리 · 로컬/라이브 구분 · 신규 계획서 · 실행·승인·환경 분리 · 연습모드 조사 · 후보·검증 기준 · BAL-08/09 정리 · 미러 완료 판정 대기 · Glitch/Root 0 · 제품·버전·패치노트 0 · 음원·DB·push·배포 0).
- **최종 확정 기록**: `CMD-20261225-046: COMPLETED · REVIEW 16/16 · UNIT_TESTS 6694/6694 · FRAME_PACER 64/64 · CHECKLIST 19 · COMMITS 9cd6fb9,739fee1 · CURRENT_LIVE Beta 6.4.5 · NEW_PRODUCT_DEFECTS 0 · NEXT_CMD CMD-20261225-047 · NEXT_CMD_STATUS READY_FOR_NEXT_CYCLE · CURRENT_CYCLE RECORD_AND_REPORT_ONLY`
- **검수 한계**: GPT는 첨부 보고서 전문과 원격 계획서·마스터 계획서·로드맵 및 Beta 6.4.5 `BossBattle.tsx`·`bullets.ts` 소스를 대조했으며, 미푸시 worktree 원자료 전체 열람·테스트 독립 재실행은 하지 않음. BAL-05 문서상 시간 기준 정정과 A4 후보는 GPT 검수에서 제안.
- **이번 사이클 처리**: CMD-047은 **착수하지 않고 기록·보고만** · `origin/main` push·머지·배포 0 · Beta 6.4.5 유지.
