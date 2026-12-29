# Beta 6.4.7 릴리스 준비 — 패턴 반복 연습 및 재도전 편의성 개선 (CMD-20261225-052)

- 작성·실행: 피클(CLOCK TOWER 개발·QA 담당) · 2026-12-29 (Asia/Seoul)
- 작업 구분: **`CMD-20261225-052` — Beta 6.4.7 연습모드 UX 2차 최종 검증 및 자율 배포** (`P0~P2 전 게이트 충족 → P3 자율 배포 → P4 양쪽 라이브 스모크 89/89 → P5 보고`)
- 기준 라이브: **Beta 6.4.6 `b845b5e`** · 배포 직전 `origin/main` **`477e5e3`** (Beta 6.4.6 제품 + CMD-050 QA_ONLY 자산) → **배포 후 `origin/main` `6c603ce`**
- 격리 worktree: `/workspace/BBS_beta_647_release_cmd052` · 브랜치 **`tmp/beta-647-release-cmd052`** (`477e5e3` 위에 후보 `61c5866`·`3f288fa`·`58457aa` + 릴리스 `6c603ce`)
- 릴리스 커밋: **`6c603ce`** (`df3f380` → 패치노트 게시 시작 시각을 실제 push 시각 `2026.12.29 18:08 KST`로 amend) · 타이틀 `Beta 6.4.7` · 패치노트 최상단 `Beta 6.4.7` 「패턴 반복 연습 및 재도전 편의성 개선」·`편의성 개선`·`Sparkles`·확정 5항·기존 45항목 보존 **총 46항목**. **게임 로직 변경 0**(버전·패치노트 2파일만).
- 산출물: 본 문서 · `docs/data/beta-647/{precheck,perf,gate,live,release}/` · `docs/data/qa-assets-integration-cmd050/runlogs/*.txt` · `scripts/beta647{MirrorAdvancedQa,PauseBoundaryQa,VoidHalfW,PerfExtra,TitleFocus,GateTests,LiveQa,LiveLocal}.mjs` · `docs/RELEASE_PREP_BETA_6_4_7_20261229.md`

---

## 0. 한 장 요약

| 영역 | 결과 |
|---|---|
| **P0-A 기록 정합성** | ① CMD-050 `runlogs/*.log` 5개(빌드·타입체크·ESLint·CMD-043)를 내용 그대로 **`.txt` 사본**으로 `docs/data/qa-assets-integration-cmd050/runlogs/`에 보존(원본 SHA-256·비밀값 스캔 0 → `provenance.json`), CMD-050 보고서 증거 경로 정정(원본 `.log`는 `LOCAL_ONLY — 원격 미보존`). ② **보이드 `halfW` 정정**: 230.215px는 **프레임 1399(shrink t=20) 표본**이었고, 실제 최소 반폭은 **146.064px**(=240×(1−0.3914), 수축 종료·유지 구간 f=221–340) — `precheck/void-compress-halfw.json`. ③ 공식 집계 **15,446+1+150=15,597 확인** · QA 계측기 124건은 공식 체인 밖 별도 유지. |
| **P0-B 미러 고급 옵션 복원** | 2단계·4단계(강화)·무한 4사이클·10사이클·반격 타이밍·최종 폭주 6종: 모드 선택 → 연습 시작 → **연습 종료(QA 상태 주입 패배)** → 패턴 선택으로 → **aria-pressed 정확히 1개**·summary `현재:`·시작 바 라벨·최근 선택 티어 확인 → 같은 모드 재시작 → **실제 실행 프로그램 stage·cycle·window·difficulty·delta·units 일치**. `precheck/mirror-advanced.json` **125/125 PASS** · 중복 0 · 불일치 0 · 최근 티어 오류 0. |
| **P0-C 일시정지·환경 경계** | 연습 3보스: 수동 정지→탭 숨김·복귀 유지 · 수동 정지→가로/세로 회전 유지 · 회전 정지→숨김 중 세로 복귀 재개 0(가시성 회복도 0→수동 재개) · 정상 회전 정지→보이는 세로 복귀 자동 재개 · **재시작 중 연속 클릭 20회+Enter 12회 → 단일 루프·AudioContext/BGM 추가 0** · 정지·재시작 중 타이틀 복귀 → 입력·타이머 잔존 0. 비연습 **4보스×일반·불가능·무한 12세션** 탭 숨김/회전 보호 재검증. `precheck/pause-boundary.json` **217/217 PASS**. |
| **P1 성능** | Lowend 6회 · Tablet 5회 교대 + 일반 전투 진입/연습 시작/패턴 다시 지연. **태블릿 전 항목 −8.5%~+0.1%·FPS 60**. **저사양은 타이틀 조작 가능 시각만** 6회 중앙값 +16.2%(+18.3ms·rAF 1프레임 이내), 집중 12회 교대 +5.4%(+6.6ms, MW p≈0.04), 18회 합산 +6.7%(120.5→128.6ms) — 나머지(연습 진입 +0.7%·연습 전투 인트로 +2.9%·일반 전투 진입 0.0%·FPS Δ≤+0.6%·>50ms 6=6·레이아웃 11/11)는 비회귀. **중대 회귀 아님으로 판단·채택 유지**(근거 전체 공개, `release/perf-summary.json`). |
| **P2 최종 게이트** | **22/22 PASS**(`release/gate.json`): 공식 **35스위트 15,597건 전부 rc=0**(릴리스 커밋 코드 · `mirror-generator` 255/193.6s) · frame-pacer **64/64** · typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120 = 기준 120 · build `index-APvVfEN7.js` 301,695 B(+0.40%) · 기존 브라우저 QA **674 재실행 PASS**(455+115+104) · 미러 고급 옵션 브라우저 복원 PASS · 4보스 공격·판정·난이도 비회귀 · 연습 기록·업적 오지급 0 · 음원 5 SHA 불변 · Glitch/Root 0 · DB 0 · **전체 역순 revert → `477e5e3`과 0줄**. |
| **P3 배포** | `git push origin HEAD:main` **`477e5e3..6c603ce` 일반 fast-forward**(18:08:45–18:08:47 KST · force 0 · 태그 0) → Actions **`Deploy to GitHub Pages` run `52488092778` success**(build·deploy success · 18:09:46 KST) → **Pages `index-ZWuOT9pj.js` 426,217 B(`0efc7ad7…`) / Vercel `index-APvVfEN7.js` 301,695 B(`2bea3329…` = 로컬 env-less 빌드와 바이트 동일)** · 게시 시작 **`2026.12.29 18:08 KST`**. |
| **P4 라이브 스모크** | `scripts/beta647LiveQa.mjs` = 기존 Beta 6.4.6 **82체크 계약 보존**(79번은 PC-04 3버튼 계약으로 갱신) + 신규 **7항(83~89)** = **89체크**. **Pages 89/89 · Vercel 89/89 `ok:true`** · DB 쓰기 0(Pages GET 44 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 Pages 30장·Vercel 19장 → `docs/data/beta-647/live[/vercel]/`. |
| **미검증 유지** | 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 600초 단일 실제 rAF · 10분 자연 생존 · 실제 Supabase 쓰기 · 미러 밸런스 동결 · BAL-06 성능 보류 · Web Locks 미지원(`RISK_DISCLOSED`) · Glitch/Root 경계. |

---

## 1. P0-A — QA 자산·기록 정합성

### 1-1. CMD-050 `runlogs/*.log` → `.txt` 보존·정정
- 원본: `/workspace/BBS_qa_assets_integration_cmd050/docs/data/qa-assets-integration-cmd050/runlogs/{build,cmd043-test,eslint-src,eslint-total,typecheck}.log` (`.gitignore`의 `*.log`로 `13b07c8`·`477e5e3`에 미포함).
- 조치: 내용 그대로 `.txt` 사본 5개를 `docs/data/qa-assets-integration-cmd050/runlogs/`에 추가. 비밀값 스캔(토큰/키/비밀번호/JWT/이메일/전화번호/hex32+) **0건**. 원본 SHA-256 = 사본 SHA-256 (`provenance.json`): build `c897ee51…` 1,155 B · cmd043-test `25906fd3…` 373 B · eslint-src `d920b3a1…` 301 B · eslint-total `62b21302…` 15,691 B · typecheck `859c4cc4…` 86 B.
- `docs/QA_ASSET_INTEGRATION_CMD050_20261229.md` 산출물·증거 경로를 `.txt`로 정정하고 원본 `.log`는 `LOCAL_ONLY — 원격 미보존`으로 명시. `.gitignore` 정책 변경 0 · 과거 전체 테스트 재실행 0.

### 1-2. 보이드 공간 압축 `halfW` 표기 정정 (`precheck/void-compress-halfw.json`, `scripts/beta647VoidHalfW.mjs`)
- `voidBoss.ts`: `halfW = baseHalfW×(1 − depth×p)` · `baseHalfW=240` · 1단계 `depth=0.38×1.03=0.3914`.
- 실측(시드 4242·1,400f·기본형=강화형 동일): 재발동 `0,450,900,1350` · warn `30f`(f0–28) → shrink(f29) → **수축 종료 f=221 `halfW=146.064px`** → hold **f221–340**(120f, 최소 반폭 유지) → expand f341–412 → idle f413 · 재발동 450f.
- **CMD-051 보고서의 `230.215px`는 프레임 1399(재발동 후 shrink t=20 진행 중) 표본**이었다. 보고서 표기를 "halfW(수축 끝)=230.215"로 적은 것은 오기이며, 실제 최소 반폭·수축 종료 시점은 위와 같다. 기본형=강화형 완전 동일 결론은 그대로.

### 1-3. 집계 정합성
- `tests-summary.json`: 35스위트 **15,597건** = 34 기준 15,446 + `practice-ux-cmd048` 533→534(+1) + 신규 `practice-ux2-cmd051` 150. QA 계측기 124건(CMD-045)은 공식 체인 밖 별도 유지(변경 0).

---

## 2. P0-B — 미러 고급 연습 실제 브라우저 복원 (`precheck/mirror-advanced.json` 125/125)

`scripts/beta647MirrorAdvancedQa.mjs` · 실제 Chromium·실제 rAF·`dist` · 연습 종료는 **QA 상태 주입 패배**(React flow 상태 dispatch, 제품 코드 무수정). 흐름 그대로: 모드 선택 → 연습 시작 → 연습 종료 → 패턴 선택으로 → 선택값 확인 → 같은 모드 재시작 → 실제 실행 확인. 재시작 후 실행은 실제 `state.program`을 읽어 판정.

| 케이스(티어) | 선택값 복원(summary·aria-pressed 1개·시작 바) | 1차 실행 | 재시작 실행 | 최근 선택 |
|---|---|---|---|---|
| 2단계(기본형) | `현재: 2단계` · `2단계` | stage 2 · normal · cycle 1 · units 6 · window 450 | 동일 | 기본형 |
| 4단계(강화형) | `현재: 4단계` · `4단계` | stage 4 · hard · clone 2 · delta 26 · units 6 | 동일 | 강화형 |
| 무한 4사이클(기본형) | `현재: 무한 4사이클` · `4사이클` | cycle 4 · window 600 · impossible · delta 21 | 동일 | 기본형 |
| 무한 10사이클(기본형) | `현재: 무한 10사이클` · `10사이클` | cycle 10 · window 600 · impossible · delta 18 | 동일 | 기본형 |
| 반격 타이밍(기본형) | `현재: 반격 타이밍` · `반격 타이밍만 연습 · 켜짐` | 즉시 `playerTurn`(공격 창 생략) · counterTimer ≤270(=270) · window 450 | 동일 | 기본형 |
| 최종 폭주(기본형) | `현재: 최종 폭주` · `최종 폭주 연습 · 켜짐` | window 1440 · impossible · delta 24 · units 16 | 동일 | 기본형 |

- 옵션 버튼 13개 · **aria-pressed 중복 0(정확히 1개)** · **실제 실행 불일치 0** · **최근 티어 표시 오류 0** · 저장(localStorage) 불변 · pageerror/console error/실패 요청/DB 요청 0.
- 4단계·2단계 등 패턴 선택 화면 복귀 시 보스(미러)·패턴(되감긴 시계)·summary·시작 바·티어 안내까지 복원.

## 3. P0-C — 일시정지·환경 전환 경계 (`precheck/pause-boundary.json` 217/217)

`scripts/beta647PauseBoundaryQa.mjs` · 실제 Chromium·실제 rAF.

| 검증 | 결과(연습 크로노·기어 나이트·보이드 각각) |
|---|---|
| 수동 정지 → 탭 숨김·복귀 | overlay `paused` 유지 · 공격 상태 tick 외 완전 동일(입력·타이머·탄환 0 변화) |
| 수동 정지 → 가로(640×360)·세로 복귀 | 수동 정지 유지(자동 재개 0) → 버튼 재개 동작 |
| 회전 자동 정지 → 숨김 중 세로 복귀 | 재개 0 · 가시성 회복에도 자동 재개 0 → 수동 재개 |
| 정상 회전 정지 → 보이는 세로 복귀 | 기존 규칙대로 자동 재개 |
| 재시작 중 연속 클릭 20회 + Enter 12회 | 단일 `bossTurn` · HP 5 · tick<40 · 0.5s tick 속도 기준 이내 · 캔버스 1 · AudioContext 추가 0 · BGM 루프 소스 추가 0 |
| 정지 중 타이틀 복귀 / 재시작 중 타이틀 복귀 | 타이틀 복귀 후 전투 상태 언마운트(null) · 재진입 시 keys 0/jx·jy 0 · 이전 정지 문구 잔존 0 · tick 단일 속도 |
| **비연습 4보스×일반·불가능·무한(12세션)** | 전투 중 수동 일시정지·패턴 다시 버튼 0 · 탭 숨김 자동 정지 · 가시성 회복만 자동 재개 0 · 회전 정지→보이는 세로 복귀 자동 재개 · 회전+숨김 겹침 시 숨김 중 세로 복귀/가시성 회복 모두 자동 재개 0 → 수동 재개 |

## 4. P1 — 성능·불변성 최종 측정 (`docs/data/beta-647/perf/`, `release/perf-summary.json`)

기준: Beta 6.4.6 `dist` (`index-CRBaFjHa.js` 300,484 B) vs Beta 6.4.7 `dist` (`index-APvVfEN7.js` 301,695 B · +1,211 B +0.40% · CSS 41,438 B +884 B +2.18% · PatchNotesModal 52,452 B). 같은 세션 교대(회차마다 순서 반전).

### 4-1. Lowend 320×568 dpr2 CPU 6× — 6회 교대 (`perf/lowend.json`)

| 지표 | Beta 6.4.6 | Beta 6.4.7 | 변화 |
|---|---|---|---|
| 타이틀 조작 가능(중앙값) | 112.7 ms [101.7–155.2] | 131.0 ms [102.2–145.5] | **+16.2% (+18.3 ms)** ⚠ |
| 연습 화면 진입 | 538.6 ms [503.1–557.2] | 542.3 ms [497.0–641.5] | +0.7% |
| 연습 전투 인트로 진입 | 167.5 ms [161.9–184.5] | 172.4 ms [148.1–216.5] | +2.9% |
| 연습 FPS(중앙값) / p95 | 58.33 / 16.8 ms (over50 합 3) | 58.33 / 16.8 ms (over50 합 0) | 0% |
| 전투 FPS(중앙값) / p95 | 55.0 / 16.8–33.3 ms (over50 합 6) | 55.3 / 16.7–16.8 ms (over50 합 6) | +0.6% |
| 레이아웃 | 11/11 | 11/11 | PASS |
| DCL·load(중앙값) | 66.9 / 68.1 ms | 57.6 / 60.9 ms | −13.9% / −10.6% |

추가(`beta647PerfExtra.mjs` · 6회 교대): **일반 전투 진입 총합** 188.7 → 188.6 ms(0.0% · 인트로 150.7→151.1 · 전투 시작 39.7→36.2) · **연습 시작(연습 시작 클릭→bossTurn)** 중앙값 **21.3 ms**(17.9–29.4) · **패턴 다시 지연** 42표본 중앙값 **7.9 ms**(6.0–9.7).

### 4-2. Tablet 768×1024 dpr2 CPU 1× 터치 — 5회 교대 (`perf/tablet.json`)

| 지표 | Beta 6.4.6 | Beta 6.4.7 | 변화 |
|---|---|---|---|
| 타이틀 조작 가능 | 41.5 ms [39.5–57.4] | 41.4 ms [37.5–45.3] | −0.2% |
| 연습 화면 진입 | 135.8 ms [121.3–207.6] | 124.3 ms [118.1–134.9] | −8.5% |
| 연습 전투 인트로 진입 | 97.6 ms [97.1–97.7] | 97.7 ms [97.1–98.7] | +0.1% |
| 연습·전투 FPS / p95 / over50 | 60 / 16.7–16.8 ms / 0 | 60 / 16.7–16.8 ms / 0 | 0 |
| 레이아웃 | 11/11 | 11/11 | PASS |

추가(5회 교대): 일반 전투 진입 총합 27.9 → 24.0 ms · 연습 시작 중앙값 **5.6 ms** · 패턴 다시 지연 35표본 중앙값 **2.1 ms**(1.1–14.8).

### 4-3. 저사양 타이틀 집중 재측정 (`perf/lowend-title-focus.json`, 12회 교대)
- Beta 6.4.6 중앙값 **121.4 ms**(min 98.8 · max 342.6 — 첫 회 cold outlier 1건) vs Beta 6.4.7 **127.9 ms**(113.8–138.9) → **+5.4% (+6.6 ms)** · outlier 제외 평균 117.5 → 127.6 ms · Mann-Whitney z=−2.08(p≈0.04).
- 18회(6+12) 합산 중앙값 120.5 → 128.55 ms(**+6.7%** · 평균은 130.6 → 127.4 ms로 6.4.7이 낮음 — base outlier 때문).
- rAF 콜백에서 조작 가능 버튼을 관측하므로 측정 입도가 **1프레임(16.7ms)** — +6.6~18.3 ms 차이는 1프레임 이내/전후 경계.

### 4-4. 판정
- **중대한 성능 회귀 없음 · 채택 유지 — GPT 최종 검수: 배포 유지, 단 「성능 회귀가 전혀 없다」는 판정은 보류.** 유일하게 5% 경고선을 넘은 항목은 저사양 타이틀 조작 가능 시각(+18.3ms/6회). **최초 측정 +18.3ms는 60Hz 기준 16.7ms보다 크므로 모든 결과가 「한 프레임 이내」라는 표현은 「한 프레임 전후」로 정정**(GPT 검수 지적). 분포 겹침(base 101.7–155.2 vs cand 102.2–145.5)은 관측이며 통계적 동등성 입증 아님. 추가 12회 교대 +6.6 ms(+5.4%), 통합 18회 +8.1 ms(+6.7% · 중앙값 120.5→128.6 ms), 평균은 outlier 제외 시 +10 ms, 포함 시 6.4.7이 낮다.
- 나머지 지표: 연습 진입 +0.7%(6회) — CMD-051 3회(+2.9%)와 함께 봐도 ≥5% 아님 · 연습 전투 인트로 +2.9%(CMD-051 +9.1% → 6회에서 2.9%로 축소, 절대 +4.9ms) · 일반 전투 진입 0.0% · FPS 전 환경 동일(Δ≤+0.6%) · 50ms 초과 프레임 동일(6=6) · 레이아웃 24/24 · Tablet 전 항목 비회귀.
- 증가 원인 범위: 초기 JS +1,211 B(+0.40%), CSS +884 B(+2.18%, 새 제어 행 클래스) — HTML 정규화 동일, DCL/load 중앙값은 오히려 감소. **번들 증가와 타이틀 지연의 인과관계는 미확정**(GPT 검수 지적).
- **미해소 리스크로 공개**: 저사양 타이틀 조작 가능 시각이 한 프레임 전후(6~18ms) 늦어지는 방향의 소폭 변화가 3회 측정(CMD-051 3회 +7.3% · 6회 +16.2% · 12회 +5.4%) 모두에서 관측됨. 사람 체감 영향은 **미검증**(사람 플레이 0)이며 기능·FPS에는 중대한 악화 없음 → 배포 진행 · GPT 최종 검수에서 재판단 요청 → **GPT 판정: 배포 유지, 신규 추적 항목 `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING` 등록(`OBSERVED_MINOR_REGRESSION — MONITOR_NEXT_RELEASE`, 즉시 최적화 CMD 불필요, 다음 제품 릴리스에서 동일 조건 교대 재측정).**

## 5. P2 — 최종 릴리스 게이트 (`release/gate.json` 22/22 · `gate/runlogs/`)

| # | 항목 | 결과 |
|---|---|---|
| 1–3 | P0-A 기록 정합성(halfW·.txt·집계) | PASS (`provenance.json` · `void-compress-halfw.json`) |
| 4 | P0-B 미러 고급 옵션 복원 | 125/125 PASS |
| 5 | P0-C 경계 + 비연습 12세션 | 217/217 PASS |
| 6 | P1 성능 | PASS(위 §4 판정) |
| 7 | 공식 35스위트 15,597건 | **15,597/15,597 rc=0** (릴리스 커밋 코드 · `mirror-generator` 255/193.6s · `tests-summary.json`) |
| 8 | frame-pacer | **64/64** |
| 9 | typecheck | rc=0 |
| 10 | ESLint | src 0 errors·기존 warning 1 · 전체 **120 problems = 기준 120** |
| 11 | Vite build | rc=0 · `index-APvVfEN7.js` 301,695 B · `PatchNotesModal-GBq_3lLG.js` 52,452 B · `index-DaiR7ANZ.css` 41,438 B |
| 12 | 기존 브라우저 QA 674 유지 | **재실행 455/455 + 115/115 + 104/104 = 674 PASS** · P3 `digestIdentical=true` (`browser-qa-674-rerun.txt`) |
| 13 | 미러 고급 옵션 브라우저 복원 | P0-B 125/125 + 라이브 `live647_89` |
| 14 | 4보스 공격·판정·난이도 비회귀 | `src/game` 변경 `practiceUi.ts`(표시 순수 함수)뿐 · 4보스 컴포넌트는 연습 분기만 · 15,597건 |
| 15 | 연습 기록·업적 오지급 0 | P0 QA 저장 불변 + 라이브 `live647_88`·`live646_81` |
| 16 | 음원 5트랙 SHA-256 | public=dist=6.4.6 기준 동일(title `280d1dba…`·chrono `244c7506…`·gearknight `26bad07e…`·void `649d5956…`·mirror `dac87311…`) |
| 17 | Glitch/Root 미포함 | dist glitch 파일·문자열 0 · diff 0 |
| 18 | DB 쓰기 0 | P0 스크립트 dbRequests 0 · 라이브 dbWrites 0 |
| 19 | 전체 릴리스 역순 revert | `git revert --no-commit 6c603ce 3f288fa` → `git diff --cached 477e5e3 -- src public package.json tests index.html` **0줄** (`release/revert-check.json`; 문서 modify/delete 충돌은 QA 문서 보존으로 해결) |
| 20 | P3 ff push | `477e5e3..6c603ce` ordinary fast-forward |
| 21 | Actions | run `52488092778` build·deploy success (18:09:46 KST) |
| 22 | Pages/Vercel 반영 | Pages `index-ZWuOT9pj.js` 426,217 B `0efc7ad7…` / Vercel `index-APvVfEN7.js` 301,695 B `2bea3329…` = 로컬 빌드 동일 |

- 참고: `tests/`의 `practiceUxCmd048.test.ts`(800→960)·`counterCacheByteAccountingCmd043.test.ts`(미사용 상수 제거)는 **CMD-050 QA_ONLY 자산**(`477e5e3`)에서 이미 바뀐 상태로 보존됨. revert 비교 기준은 `b845b5e`가 아니라 `477e5e3`가 정확하다.
- P0 추가 영구 회귀 테스트: CMD-051의 150건(미러 복원 순수 전이·경계 소스 가드 포함)이 이미 공식 체인에 있고, 이번 P0-B(125)·P0-C(217)는 영구 QA 스크립트(`scripts/beta647*`)로 커밋했다. 제품 코드 변경 0이므로 공식 건수(15,597)는 그대로 유지.

## 6. P3 — 자율 배포
- 조건: P0·P1·P2 전 게이트 PASS → 배포 진행.
- `git fetch origin` → `origin/main=477e5e3` 변동 0 · `git merge-base --is-ancestor origin/main HEAD` FF_OK.
- `git push origin HEAD:main` → **`477e5e3..6c603ce HEAD -> main` rc=0** (18:08:45–18:08:47 KST · 일반 fast-forward · force 0 · 태그 조작 0).
- Actions `Deploy to GitHub Pages` **run `52488092778`** head `6c603ce` — created 09:08:50Z · build success · deploy success · **completed 2026-12-29T09:09:46Z (18:09:46 KST)**.
- 라이브 반영: Pages `index-ZWuOT9pj.js` 426,217 B · Vercel `index-APvVfEN7.js` 301,695 B(로컬 env-less `dist` SHA-256 `2bea3329…`와 바이트 동일) · 타이틀 `Beta 6.4.7` · 패치노트 최상단 46항목.
- 금지 준수: force push 0 · 태그 0 · 신규 음원 0 · DB 변경 0 · 외부 서비스 설정 0 · Glitch/Root 0 · 공격·난이도·판정·피해량 0 · PC-07 미착수.

## 7. P4 — 양쪽 라이브 스모크 (`scripts/beta647LiveQa.mjs` = 기존 82 계약 + 신규 7 = **89**)

- **Pages 89/89 · Vercel 89/89 `ok:true`** · console error 0 · pageerror 0 · 실패 요청 0 · DB 쓰기 0(Pages GET 44 읽기만 / Vercel 0) · 스크린숏 Pages 30장 · Vercel 19장 → `docs/data/beta-647/live/`·`live/vercel/` · 원자료 `live/live-qa.json`·`live/vercel/live-qa.json`.
- 기존 Beta 6.4.6 82체크 계약: 그대로 보존. 단 **79번**(연습 패배 후 동선)은 Beta 6.4.7 PC-04 변경(3버튼)에 맞춰 새 계약으로 갱신 — 패배 → `같은 패턴 다시`(인트로 생략 즉시 `bossTurn`) → 2차 패배 → `패턴 선택으로`(크로노·시곗바늘·기본형 `최근 선택` 복원) → 재시작 → 3차 패배 → `타이틀로`. 75번 보이드/압축 강화 안내 문구도 6.4.7 문구로 갱신.
- 신규 7항(83~89):

| 체크 | 내용 | 실행 방식 |
|---|---|---|
| 83 `live647_83_practiceRestart4Bosses` | 4보스 연습 `패턴 다시` → 인트로 없음·캔버스 1·버튼 유지 | 실시간(실제 rAF) |
| 84 `live647_84_pauseResume3Bosses` | 크로노·기어·보이드 `일시정지` → `계속하기` 표시·안내 → `계속하기` → 복귀 | 실시간(실제 rAF) |
| 85 `live647_85_voidCompressTierLabelConsistent` | 공간 압축 선택 안내·인트로·전투 상태 `강화형 미적용(기본형과 동일)` 일관·구 문구 0 | 실시간(실제 rAF) |
| 86 `live647_86_mobilePracticeControls320_390` | 모바일 320/390 제어 버튼 44px+·화면 안·넘침 0·터치로 패턴 다시 동작 | 실시간(실제 rAF) |
| 87 `live647_87_rotationVisibilityProtection` | 수동 정지→숨김/복귀 유지 · 회전 정지→숨김 중 세로 복귀 재개 0 · 정상 회전 복귀 자동 재개 · 수동 재개 | 실시간(실제 rAF) |
| 88 `live647_88_practiceNoRecordRealtime` | 연습 시작→패턴 다시→일시정지/재개 동안 localStorage(기록·업적 시드) 불변 | 실시간(실제 rAF) |
| 89 `live647_89_mirrorAdvancedOptionRestore` | 미러 2단계·4사이클: 선택→시작→패배 주입→패턴 선택으로→summary/aria-pressed 1개→재시작 program 일치 | 가상 rAF · QA 상태 주입(패배) |

- 실제 rAF vs QA 상태 주입 구분: 83~88 + 기존 1~78은 실시간. 68~72·77 일부·79·81·89는 가상 rAF/상태 주입(테스트 컨텍스트 한정, Deployed bundle 그대로 사용, 운영 DB 무접촉).
- 대표 스크린숏(Pages): `docs/data/beta-647/live/01-title-beta647.png` · `02-patch-notes-beta647.png` · `23-practice-restart-chrono-beta647.png` · `24-practice-paused-void-beta647.png` · `22-practice-defeat-beta647.png` · `25-void-compress-tier-beta647.png` · `26-mobile-390-practice-controls-beta647.png` · `27-mirror-advanced-restore-stage2-beta647.png` · `27-mirror-advanced-restore-cycle4-beta647.png`.

## 8. 롤백 기준·절차 (`release/revert-check.json`)
- **직전 기준선**: `477e5e3` (Beta 6.4.6 제품 + CMD-050 QA_ONLY 자산). 릴리스 전 main.
- **검증된 절차**: `git revert --no-commit 6c603ce 3f288fa`(역순) → `docs/PRACTICE_MODE_UX_PHASE2_CMD051_20261229.md` modify/delete 충돌은 HEAD(QA 문서) 유지로 `git add` → `git diff --cached 477e5e3 -- src public package.json tests index.html` **0줄** 확인 → 일반 fast-forward push(force 금지). 문서·QA 자산·사용자 저장 데이터 보존.
- 주의: `b845b5e`가 아니라 `477e5e3`가 비교 기준(CMD-050 QA_ONLY 커밋이 테스트 2파일을 수정). 릴리스 `6c603ce` 단독 revert는 패치노트·버전만 되돌림(후보 3f288fa가 다시 상단).

## 9. 미검증·한계
- 사람 직접 플레이·청취 0 · Android/iOS 실기기 터치 0 · Firefox/WebKit 실제 엔진 0 · 하드웨어 GPU 0 · 물리 120/144Hz 0 · 단일 600초 실제 rAF 0 · 10분 자연 생존 미달 · 실제 Supabase 쓰기 0.
- 라이브 스모크의 연습 패배 도달(79·89)은 QA 상태 주입이며 실제 전투 판정·rAF 흐름 자체는 별도 실시간 체크·전수 테스트로 확인.
- Lowend 타이틀 조작 가능 시각 +1프레임 전후 소폭 증가 방향은 공개된 미해소 리스크(§4-4).
- 미러 난이도 `FROZEN_PENDING_USER_FEEDBACK` · BAL-06 `PERFORMANCE_HOLD` · Web Locks 미지원 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · Glitch/Root 보류 · 장시간 `LONG_RUN_CONTINUOUS_10MIN_PENDING`·`LONG_RUN_NATURAL_SURVIVAL_PENDING`·`LONG_RUN_POST_GC_HEAP_GROWTH_FOLLOWUP_PENDING` 유지.
- 추적 항목: `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING → RESOLVED_LOCAL_CANDIDATE` → Beta 6.4.7 라이브 검증(`live647_85` Pages·Vercel 89/89) 완료 → **`FIXED_LIVE`** 전환(GPT 확인 요청).

## 10. GPT 검수 요청
1. **CMD-20261225-052 최종 배포 검수** — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` 여부 · Beta 6.4.7 `6c603ce` · 게이트 22/22 · 35스위트 15,597 · 라이브 89/89 ×양쪽.
2. P0-A 정정(CMD-050 `.txt` 보존·`provenance.json` · halfW 실제 최소 146.064px·수축 종료 f=221, 230.215는 프레임 1399 표본) 확인.
3. P0-B 미러 고급 옵션 6종 브라우저 복원(125/125) · P0-C 경계 + 비연습 12세션(217/217) 확인.
4. P1 Lowend·Tablet 재측정 검토 — 저사양 타이틀 6회 +16.2%(+18.3ms)·12회 집중 +5.4%(+6.6ms)·18회 +6.7% 공개, 중대 회귀 아님 판단의 타당성.
5. `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING → FIXED_LIVE` 전환 확인 · 롤백 절차(`477e5e3` 기준 0줄) 확인.
6. 다음 작업 CMD(`CMD-20261225-053` 등) 제시 — 승찬님 지시: "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서 확인·분석 후 제시. **새 CMD는 착수하지 않고 기록·보고만 한다.**

## 11. GPT 최종 검수 결과
- 원문: `docs/data/beta-647/release/gpt_review_cmd052.txt` (ChatGPT 스레드 "S3-B 구현 승인 (1)" · 2026-12-29 KST 수집 · 9,267자). 요약은 `docs/GPT_TO_PICKLE.md` 후미 「GPT 검수 결과 — CMD-20261225-052」.
- **판정: `LIVE_VERIFIED` · `RELEASE_ACCEPTED` · `CMD-20261225-052: COMPLETED`** — 최종 릴리스 게이트 22/22 · 자동 회귀 15,597/15,597 · Pages 89/89 · Vercel 89/89 · 미러 고급 옵션 복원 125/125 · 일시정지·환경 경계 217/217. Beta 6.4.7(`6c603ce`, 2026.12.29 18:08 KST) 라이브 유지 승인. Actions 52488092778·52489234625 build·deploy success 직접 확인.
- P0-A 정정 승인(CMD-050 `.log` LOCAL_ONLY·`.txt` 사본 원격 보존 — `RESOLVED_QA_ONLY` 종료 · 보이드 최소 반폭 146.064px=240×(1−0.3914)·최소 안전 영역 한 변 292.128px·수축 종료 f221·유지 f221~340 · 15,446+1+150=15,597). P0-B 125/125 수용(라이브는 2단계·4사이클 대표, 6종 전체는 로컬 브라우저 QA 근거). P0-C 217/217 수용 — 수동 일시정지 유지·숨김+회전 겹침 재개 0·재시작 단일 루프·비연습 미노출·기록·업적 0을 영구 회귀 기준으로 유지.
- P1: **배포 유지, 단 성능 회귀가 전혀 없다는 판정은 내리지 않음** — 최초 +18.3ms는 16.7ms보다 크므로 「한 프레임 전후」로 정정 · 사람 체감 미검증 · 번들-지연 인과 미확정 · 분포 겹침은 동등성 입증 아님 → 신규 추적 `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING` = `OBSERVED_MINOR_REGRESSION — MONITOR_NEXT_RELEASE`(현행 릴리스 유지 · 즉시 최적화 CMD 불필요 · 다음 제품 릴리스에서 동일 조건 교대 재측정 · 이 항목 때문에 연습모드 개발 중단·동일 성능 검사 반복 금지).
- 추적 처분: `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING` → **`FIXED_LIVE`** · CMD-050 로그 보존 → `RESOLVED_QA_ONLY` · PC-03·PC-04 → `LIVE_COMPLETED` · 미러 선택값 경합 DEF-01 `FIXED_LIVE` 유지 · BAL-06 `PERFORMANCE_HOLD` · 미러 밸런스 `FROZEN_PENDING_USER_FEEDBACK` · Web Locks `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 600초·자연 생존 미해결 · Glitch·Root 보류.
- 롤백 절차 승인: 직전 제품 릴리스 Beta 6.4.6 `b845b5e` · 배포 직전 비교 기준 `477e5e3` · 현재 릴리스 `6c603ce` — `git revert --no-commit 6c603ce 3f288fa` → 문서 modify/delete 충돌 시 QA 문서·원자료 보존 → `git diff --cached 477e5e3 -- src public package.json tests index.html` 0줄 확인. 현재 롤백 미실행.
- 하네스 정비 메모(다음 작업 시): 라이브 QA JSON `command` 필드가 `CMD-20261225-049 P4 live smoke`로 남음 → 실행 CMD 번호 일치하도록 개선(기존 원자료 임의 덮어쓰기 금지) · Vercel 원자료 env-less 예상 DB 오류 5건은 예상 오류/실제 실패 구분 보존.
- **다음 작업 `CMD-20261225-053` — 4보스 공통 반격 타이밍 전용 연습 타당성 검증(PC-07)** `QUEUED — NOT_STARTED` · 기준 라이브 Beta 6.4.7 `6c603ce` · 기준 main `36e3967` · 로컬 분석·설계·타당성 검증만 · 브랜치 `tmp/counter-practice-cmd053` · 보고서 `docs/COUNTER_PRACTICE_CMD053_20261229.md` · 원자료 `docs/data/counter-practice-cmd053/` · 원격 push·배포·버전 변경 금지. 새 업데이트 계획서 불필요(`NEXT_UPDATE_PLAN_20261229.md` 계속 사용). **이번 사이클에는 착수하지 않고 대기열 등록만.**
- 검수 한계: GPT는 첨부 보고서·원격 계획서·Actions 결과·라이브 QA JSON을 대조했으나 전체 자동 테스트·실제 게임 플레이를 새로 수행하지 않음. 실기기·사람 체감·장시간 안정성 미검증 유지.
