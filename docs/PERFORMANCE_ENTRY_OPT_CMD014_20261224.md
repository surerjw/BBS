# 지연 청크 진입 성능 보완 — 실험 A·B·계측 재검증 (CMD-20261224-014, 로컬 격리 후보)

- 지시: GPT **`CMD-20261224-014`** (스레드 <https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854>, 2026-12-24 20:47 KST 응답 — CMD-013 재검수 판정에 포함).
- 기준: CMD-013 최종 로컬 후보 **`0760455`** (코드 `889358e`, 초기 JS `index-BNbli7zz.js` **302,575 B / gzip 94,927 B**), 라이브 기준 `origin/main` **`6d0208e`** (`Beta 6.3.0`, `index-C01was3r.js` 382,515 B / gzip 118,786 B).
- 작업 격리: 새 worktree **`/workspace/BBS_entry_opt_cmd014`** · 브랜치 **`tmp/performance-entry-cmd014`** (`0760455`에서 분기). CMD-013 원본 `/workspace/BBS_portrait_opt_cmd013`·`docs/data/portrait-opt-cmd013/*` **수정 0**.
- **경계 준수**: `origin/main` 머지·푸시·배포 0 · 원격 push 0 · Preview/DB/Vercel env 변경 0 · `TitleScreen.tsx` 버전 표기(`Beta 6.3.0`)·`PatchNotesModal.tsx` 수정 0 · 미러·기존 3보스 공격 수치/판정/밸런스/외형 변경 0 · `public/audio/*` 변경 0 · Root/Glitch 착수 0 · 200ms 디바운스 전면 제거 0 · 미러 엔진 초기 청크 복귀 0 · 모든 보스 사전 로딩 0 · UI 재설계 0.

## 0. 커밋 (로컬 전용, 미배포)

| 단계 | SHA | 내용 | 초기 JS (`index-*.js`) |
|---|---|---|---|
| 기준 | `0760455` | CMD-013 최종 후보 (P1+P3 코드 `889358e` + 문서) | `index-BNbli7zz.js` 302,575 B (gzip 94,927 B) |
| **실험 A** | **`48b1bd1`** | 도전 버튼 진입 의도 입력 시 선택 보스 1종 사전 로딩(`App.tsx` +14줄, `TitleScreen.tsx` +7줄) | `index-W7A67miq.js` **302,877 B** (gzip **95,024 B**) — +302 B / +97 B(gzip) |
| 문서·원자료 | (이 문서 커밋) | `docs/PERFORMANCE_ENTRY_OPT_CMD014_20261224.md` · `docs/data/entry-opt-cmd014/*` · `scripts/entryOpt014*.mjs` | 변경 0 (문서 전용) |

- 실험 A `index-W7A67miq.js` SHA-256 `a40a9971334709763a05be979fee9ed1477bdb8786f486fc29319e395875a6e6` · 기준 `index-BNbli7zz.js` `15ec5ec0…7ac1a` · `Beta 6.3.0` `index-C01was3r.js` `9b90b018…defc98`.
- 변경 파일은 `src/App.tsx`·`src/components/TitleScreen.tsx` 두 개뿐(§3). 지연 청크 크기는 동일: `MirrorBattle` 53.98 kB(17.55 gzip) · `VoidBattle` 48.95(16.55) · `BossBattle` 35.14(11.75) · `GearKnightBattle` 32.78(11.21) · `RotateNotice` 21.72(7.85) · `achievementTrackers` 24.45(8.01) · `gearKnightCurve` 4.48(1.18).

---

## 1. P0 — 먼저 밝힌 것: CMD-013 문서의 "895 ms"는 계측 편향이 크게 섞여 있다

이번 CMD-014의 합격 기준("모바일 미러 즉시 진입 **895 ms** 대비 개선, 가능하면 ≤700 ms")의 895 ms는 CMD-013의 `scripts/portraitOpt013EntryScenarioQa.mjs`가 잰 값이다. 그 스크립트는 `'보스전 도전'` 클릭 직전 `performance.now()`를 t0으로 잡고, **Playwright `getByRole('button', {name:'전투 시작'}).first().waitFor({state:'visible'})`가 반환된 뒤**의 `performance.now()`를 t1으로 빼서 `entryMs`를 계산한다.

그런데 설치된 **playwright-core 1.49.1**의 `locator.waitFor` → `frame.waitForSelectorInternal`은 `retryWithProgressAndTimeouts(progress, [0, 20, 50, 100, 100, 500], …)`으로 폴링한다(`node_modules/playwright-core/lib/server/frames.js:638`). 즉 폴링 시각이 클릭 후 누적 **0 → 20 → 70 → 170 → 270 → 770 → 1270 ms…**로 벌어진다(이후 500 ms 간격).
- `Beta 6.3.0` 미러 즉시 진입: 버튼이 클릭 후 **~350 ms**에 보임 → 370 ms 폴에서 잡힘 → `entryMs` **~422-441 ms**.
- CMD-013 후보 미러 즉시 진입: 버튼이 클릭 후 **~465 ms**에 보임 → 270 ms 폴을 놓치고 **770 ms 폴**에서 잡힘 → `entryMs` **~895-909 ms**.
- 두 값의 차이(+473 ms)에는 **폴링 일정에 걸린 양자화(quantization) ~350 ms**가 섞여 있다.

검증(재현 스크립트 `scripts/entryOpt014HarnessBiasQa.mjs`, 원자료 `docs/data/entry-opt-cmd014/harness-bias/*.json`; 같은 모바일 조건 390×844·CPU 4×·1.6 Mbps/RTT 150 ms·headless Chromium):

| 빌드 | click → '전투 시작' 버튼 실제 표시(rAF, 페이지 내부) | 같은 시점을 `waitForFunction(polling:'raf')`로 감지 | 그 직후 CDP trusted 마우스 입력으로 '전투 시작' 클릭 → 전투 시작됨 | CMD-013 방식 `getByRole.waitFor` 반환(참고) |
|---|---:|---:|---|---:|
| `6.3.0` (`baseline630`, 3회) | 342 / 355 / 358 → **355** | 352 / 368 / 372 (+10~14) | **3/3 시작됨** | 441 (5회 중앙값, §2) |
| CMD-013 (`before`, 3회) | 483 / 470 / 466 → **470** | 497 / 482 / 478 (+12) | **3/3 시작됨** | 909 |
| 실험 A (`afterA`, 3회) | 461 / 462 / 472 → **468** | 475 / 478 / 487 (+14) | **3/3 시작됨** | 908 |

- 버튼이 DOM에 나타나 보이는(rAF) 그 순간이 실제 조작 가능 시점임을 trusted 입력으로 확인했다(9/9 전투 시작). 그 구간 페이지 메인스레드는 한가했다(rAF 간격 16~17 ms, `page.evaluate` 왕복 1~6 ms — `scripts/entryOpt014Probe.mjs`·`probes/tmpProbeRt.mjs` 로그).
- 따라서 **이번 보고의 주 지표는 페이지 내부 이벤트 타임스탬프**다:
  - `click→ready` = '보스전 도전' **click 이벤트** 타임스탬프 → '전투 시작' 버튼 표시(rAF 감지).
  - `pointerdown→ready` = 같은 버튼 **pointerdown** 타임스탬프 → 버튼 표시.
  - `선택→ready` = 마지막 보스 카드 **click** 타임스탬프 → 버튼 표시.
  - `(참고) Playwright waitFor` = CMD-013 문서와의 연속성을 위한 같은 하네스 값(폴링 양자화 포함).
- **정정된 회귀 폭**(모바일, 즉시 클릭, 페이지 내부 실측, 5회 중앙값): 미러 **356 → 468 ms (+112 ms)**, 보이드 **369 → 463 ms (+94 ms)**. CMD-013 문서의 +473 ms는 실제보다 약 4배 크게 잡힌 값이다.
- 같은 보이드에 대해 `getByRole.waitFor` 기준으로는 `6.3.0` 902 ms / CMD-013 905 ms로 구분되지 않는다(두 값 모두 770 ms 폴에 걸림) — 이 하네스 지표로는 ~100 ms 수준 차이를 판별할 수 없다.

> 아래 표부터는 모두 페이지 내부 실측(모바일 390×844 dpr2 isMobile · CDP CPU 4× · 1.6 Mbps/up 93.75 kbps · RTT 150 ms · headless Chromium · 5회 중앙값)이다. 원자료: `docs/data/entry-opt-cmd014/{baseline630,before,afterA,desktop-before,desktop-afterA}/<보스>.<시나리오>.json`, 합산 `summary.json`·`comparison.json`·`SUMMARY_TABLE.md`.

## 2. P0 — before(CMD-013 `0760455`) 4보스 × 7시나리오 베이스라인

시나리오: `immediate`(카드 선택 직후 즉시 클릭) · `immediateHold80`(버튼을 80 ms 누른 뒤 놓음 — 사람 탭 지속시간 모사, Playwright `click({delay:80})`) · `wait100/200/500/1000`(선택 후 100/200/500/1000 ms 뒤 클릭) · `rapid`(다른 보스 3종을 30 ms 간격으로 연속 선택한 뒤 최종 보스 선택 → 즉시 클릭) · `reentry`(진입 → '타이틀로' → 같은 보스 재입장).
모든 run 공통: 콘솔 오류 0 · 페이지 오류 0 · DB 쓰기 0 · 중복 에셋 요청 0 · 선택~클릭 사이 신규 mp3 0.

### 2.1 before (`0760455`)

| 보스 | 시나리오 | click→ready | pointerdown→ready | 선택→ready | 참고: Playwright waitFor | 청크 요청수(선택 후) |
|---|---|---:|---:|---:|---:|---|
| **미러** | immediate | **468** | 468 | 639 | 909 | mirror 1 |
| | immediateHold80 | **461** | 550 | 706 | 983 | mirror 1 |
| | wait100 | 469 | 469 | 709 | 888 | mirror 1 |
| | wait200 | 357 | 357 | 702 | 439 | mirror 1 |
| | wait500 | 76 | 76 | 719 | 157 | mirror 1 (사전 로딩 완료) |
| | wait1000 | 68 | 68 | 1193 | 145 | mirror 1 |
| | rapid | 476 | 476 | 594 | 903 | 최종 mirror 1 (중간 보스 0) |
| | reentry | 28 | 28 | — | 97 | 전체 mirror 1 (재요청 0) |
| **보이드** | immediate | **463** | 463 | 626 | 905 | void 1 |
| | immediateHold80 | **464** | 553 | 755 | 1013 | void 1 |
| | wait100 | 462 | 462 | 718 | 900 | void 1 |
| | wait200 | 315 | 315 | 680 | 412 | void 1 |
| | wait500 | 66 | 66 | 728 | 187 | void 1 |
| | wait1000 | 75 | 75 | 1243 | 190 | void 1 |
| | rapid | 469 | 469 | 600 | 925 | 최종 void 1 (중간 0) |
| | reentry | 30 | 30 | — | 156 | 전체 void 1 |
| **크로노**(기본 선택·타이틀 3 s 대기 중 사전 로딩 완료) | immediate | 98 | 98 | 380 | 307 | 0 (이미 캐시) |
| | wait100/200/500/1000 | 72 / 95 / 78 / 86 | 72 / 95 / 78 / 87 | 397 / 607 / 844 / 1326 | 240 / 299 / 282 / 256 | 0 |
| | rapid | 84 | 84 | 293 | 279 | 0 |
| | reentry | 38 | 38 | — | 251 | 전체 chrono 1 |
| **기어 나이트** | immediate | 387 | 387 | 627 | 953 | gearknight 1 |
| | wait100 | 367 | 367 | 623 | 900 | gearknight 1 |
| | wait200 | 185 | 185 | 592 | 324 | gearknight 1 |
| | wait500 | 60 | 60 | 754 | 187 | gearknight 1 |
| | wait1000 | 81 | 81 | 1279 | 220 | gearknight 1 |
| | rapid | 382 | 382 | 527 | 930 | 최종 gearknight 1 (중간 0) |
| | reentry | 25 | 25 | — | 167 | 전체 gearknight 1 |

- `rapid` 구간(첫 카드 클릭~ready) 보스 청크: chrono 0 · gearknight `{gearknight:1}` · void `{void:1}` · mirror `{mirror:1}` — **연속 변경 중 중간 보스 청크 0**, 최종 보스만 1회.
- wait200 경계: 미러 357 / 보이드 315 / 기어 나이트 185 — 선택 후 200 ms 디바운스가 클릭 직전~직후에 걸쳐 사전 로딩이 이미 시작된 경우다.

### 2.2 Beta 6.3.0 기준선과 비교 (미러·보이드, `docs/data/entry-opt-cmd014/baseline630/`)

| 항목 | 6.3.0 | CMD-013 `0760455` | 차이 | 6.3.0 (참고 Playwright waitFor) | CMD-013 (참고 waitFor) |
|---|---:|---:|---:|---:|---:|
| 미러 immediate click→ready | **356** | **468** | **+112 ms** | 441 | 909 |
| 미러 immediateHold80 click→ready | 347 | 461 | +114 ms | 540 | 983 |
| 미러 wait1000 click→ready | 76 | 68 | −8 ms | 159 | 145 |
| 보이드 immediate click→ready | **369** | **463** | **+94 ms** | 902 | 905 |
| 보이드 immediateHold80 click→ready | 364 | 464 | +100 ms | 970 | 1013 |
| 보이드 wait1000 click→ready | 65 | 75 | +10 ms | 174 | 190 |
| 미러/보이드 즉시 진입 선택→ready | 515 / 527 | 639 / 626 | +124 / +99 ms | — | — |

- **보이드 즉시 진입 회귀 확인(GPT 요청)**: 페이지 내부 실측으로 6.3.0 369 ms → CMD-013 463 ms **+94 ms**(미러 +112 ms보다 약간 작음). 즉시 진입 시 새로 받는 양: 6.3.0 `VoidBattle` 30,400 B(transfer 10,955 B) → CMD-013 48,951 B(transfer 16,854 B). 사전 로딩 후 진입(wait1000)은 65 → 75 ms로 동등. CMD-013 문서의 "VoidBattle 청크 30.40→48.95 kB" 우려는 실측 회귀 **+94 ms**로 확정된다.

## 3. P1 — 실험 A: 도전 버튼 진입 의도 입력 시 선택 보스 1종 사전 로딩 (`48b1bd1`)

- `TitleScreen.tsx`: '보스전 도전' 버튼에 **`onPointerDown`(주 버튼) · `onTouchStart` · `onFocus` · `onKeyDown(Enter/Space)`**를 추가해 상위 `onStartIntent(selectedBoss)` 호출(5줄 + prop 선언). 기존 `onClick` → `sound.init(); onStart(...)`는 그대로.
- `App.tsx`: `preloadOnEntryIntent(boss)` — `screen==='title'`일 때, 아직 로딩 전이고 사전 로딩 실패 이력도 없으면 **기존 `startBattleLoad(boss)`** 호출(디바운스·최초 유휴 예약 effect는 그대로 유지). `startBattleLoad`는 `battleLoadRef`에 Promise를 동기 등록하므로 pointerdown·touchstart·focus·keydown이 연달아 와도 요청은 1회. 실패 시 기존과 같이 `preloadFailedRef`에 남겨 **진입 시 `?retry=N` 쿼리 복구 경로**를 유지.
- 전투 컴포넌트를 마운트하지 않으므로 공격·기록·DB·BGM 전환은 없다. **200ms 디바운스는 선택 보스 사전 로딩 정책에 그대로 남아 있다.**
- 동작 QA(`scripts/entryOpt014IntentQa.mjs` → `docs/data/entry-opt-cmd014/intent/result.json`): **5/5 통과**
  - pointerdown만으로 청크 1회 요청·전투 미마운트 → 버튼 밖으로 끌어 취소해도 전투 안 시작 → 이어서 정상 클릭 시 같은 Promise 재사용(요청 1회). 보스 BGM 요청 0(타이틀 루트 `onPointerDownCapture`의 기존 `sfx.uiClick()`이 title.mp3를 요청하는 것은 기준선과 동일).
  - 키보드 focus → 청크 로딩, Enter 진입 요청 1회 · focus 후 Space keydown → keyup에서 진입 요청 1회.
  - 사전 로딩이 한 번 실패한 보스에서는 pointerdown을 건너뛰고 클릭 시 `?retry=1`로 복구(시도 총 2회) — 기존 복구 경로 보존.

### 3.1 afterA (`48b1bd1`) 계측 (모바일, before와 같은 조건·5회 중앙값)

| 보스 | 시나리오 | click→ready | pointerdown→ready | 선택→ready | 참고: waitFor | before 대비 click→ready |
|---|---|---:|---:|---:|---:|---:|
| **미러** | immediate | 472 | 472 | 630 | 908 | +4 (변화 없음) |
| | immediateHold80 | **326** | **421** | **562** | 507 | **−135 ms** |
| | wait100 | 462 | 462 | 711 | 888 | −7 |
| | wait200 | 363 | 363 | 672 | 870 | +6 |
| | wait500 | 72 | 72 | 685 | 141 | −4 |
| | wait1000 | 74 | 74 | 1233 | 153 | +6 |
| | rapid | 459 | 459 | 565 | 889 | −17 (노이즈 범위) |
| | reentry | 29 | 29 | — | 102 | +1 |
| **보이드** | immediate | 459 | 459 | 634 | 926 | −4 (변화 없음) |
| | immediateHold80 | **322** | **415** | **579** | 524 | **−142 ms** |
| | wait100 | 462 | 462 | 705 | 898 | 0 |
| | wait200 | 314 | 314 | 677 | 437 | −1 |
| | wait500 | 72 | 72 | 726 | 173 | +6 |
| | wait1000 | 69 | 69 | 1208 | 167 | −6 |
| | rapid | 455 | 455 | 573 | 890 | −14 (노이즈 범위) |
| | reentry | 27 | 27 | — | 140 | −3 |
| **크로노** | immediate / wait100·200·500·1000 / rapid / reentry | 90 / 74·82·85·83 / 76 / 24 | 동일 | 349 / 425·513·803·1326 / 261 / — | 278 / 259·255·255·263 / 261 / 251 | 변화 없음 |
| **기어 나이트** | immediate / wait100·200·500·1000 / rapid / reentry | 371 / 376·240·70·79 / 373 / 27 | 동일 | 589 / 639·636·742·1243 / 506 / — | 912 / 888·345·203·206 / 904 / 208 | 변화 없음 |

- afterA도 모든 config에서 중복 요청 0 · 불필요 보스 청크 0(rapid 중간 0·최종 1) · 선택~클릭 신규 mp3 0 · 콘솔/페이지 오류 0 · DB 쓰기 0.

### 3.2 pointerdown → click 간격과 이득의 정직한 크기

- **Playwright 합성 클릭(`locator.click()`)은 mousedown·mouseup·click을 사실상 한 시점에 보낸다** — 150회 afterA run 전부에서 `pointerdown→click` 간격 **0 ms**(이벤트 타임스탬프 동일). 그래서 합성 클릭 시나리오(immediate, wait100, rapid)에서는 실험 A의 이득이 **~0**(472 vs 468 ns, 459 vs 463 ns; 노이즈 범위).
- 사람 입력은 누르는 동안의 지속시간이 있다. 그 지속시간을 **80 ms**로 모사한 `immediateHold80`(Playwright `click({delay:80})` — 실제 `mousedown → 80 ms → mouseup` 경로, 실제 측정 간격 **93~94 ms**):

| 항목 (모바일, 80 ms 누름) | before | afterA | 차이 | 6.3.0 기준 |
|---|---:|---:|---:|---:|
| 미러 click→ready | 461 | **326** | **−135 ms (−29%)** | 347 |
| 미러 pointerdown→ready | 550 | **421** | −129 ms | 434 |
| 미러 선택(카드 click)→ready | 706 | **562** | −144 ms | 594 |
| 보이드 click→ready | 464 | **322** | **−142 ms (−31%)** | 364 |
| 보이드 pointerdown→ready | 553 | **415** | −138 ms | 451 |
| 보이드 선택→ready | 755 | **579** | −176 ms | 616 |

  - 이득의 구조: before는 click 뒤에야 청크 요청이 나가지만(click+8~15 ms), afterA는 pointerdown+11 ms에 요청이 나가 **누름 지속시간(~93 ms)만큼 먼저** 받기 시작한다. 여기에 그 구간에 메인스레드가 유휴라 청크 다운로드 완료가 408~410 → 363 ms로 짧아진 몫(관찰값, ±수 ms 변동)이 더해져 135~142 ms가 됐다. 즉 **80 ms 누름 가정에서 회복 폭은 약 130~140 ms**이고, 이는 6.3.0의 same-scenario(347/364)보다도 약간 빠르다(누름 시간이 다운로드와 겹치므로).
  - 반대로 **누름 지속시간이 0에 가까운 합성 클릭/즉시 입력**에서는 회복이 없다. 즉시 진입 회귀 +112 ms(미러)를 손가락 누름 시간만으로 완전히 덮으려면 실제 사용자의 누름 지속시간이 그만큼(≈100 ms) 있어야 한다.
- **데스크톱(1280×800, 스로틀 없음), 3회 중앙값**: before 미러 immediate 40 ms / hold80 21 ms, 보이드 36 / 30 ms → afterA 미러 32 / 14 ms, 보이드 21 / 25 ms. 데스크톱은 즉시 진입 자체가 20~40 ms라 다운로드가 누름 시간 안에 끝나 이득 상한이 ~10~20 ms(노이즈 수준)다. (`docs/data/entry-opt-cmd014/desktop-*/`)

## 4. P1 — 실험 B(선택 확정/임시 선택 구분) 검토 결과: 현 UI에서는 구분 불가 → 미구현

- `src/components/TitleScreen.tsx`에서 보스 선택 상태 `selectedBoss`가 바뀌는 곳은 **한 곳**뿐이다: 보스 선택 그리드의 카드 `onClick` — 이때 `setSelectedBoss(id)`와 함께 `setShowBossSelect(false)`로 그리드가 **즉시 닫히고** 메인 타이틀로 확정 복귀한다(381행). 그리드 안 hover·포커스 이동·스크롤 등으로 바뀌는 **탐색(preview) 상태가 없다**(`onMouseEnter`/`onPointerEnter`/`onFocus`로 보스를 바꾸는 코드 0개, 139·157·356·381·442행이 전부).
- 따라서 현재 UI에서 관측 가능한 보스 변경 이벤트는 **전부 이미 '확정' 선택**이고, '확정 보스만 빠르게 사전 로딩'한다는 것은 곧 **모든 카드 클릭에서 200 ms 디바운스를 없애는 것**과 같다. 그러면 (a) 실제로 빠르게 카드를 연달아 바꾸는 사용자와 (b) 기존 검수 항목 `rapid-switch-debounce-only-final-boss`(빠른 연속 변경 시 중간 보스 청크 0)가 무너진다. GPT 지침의 "중간 선택 보스 연속 다운로드 비권장·기존 디바운스 정책 유지"에 정면으로 어긋난다.
- 탐색과 확정을 실제로 나누려면 "카드에 포커스/호버만 했을 때 미리보기 선택, 별도 확정 버튼" 같은 **새 UI 상태·재설계**가 필요해 이번 CMD 경계(UI 재설계 금지, 새 UI 상태 억지 도입 불필요) 밖이다.
- 결론: **실험 B는 구조상 의미 있게 구현 불가(실효 없음)로 미구현**, 실험 A로 평가한다.

## 5. P2 — 합격 기준 판정

| 기준 | 결과 | 근거 |
|---|---|---|
| 초기 JS·gzip 절감 유지(302.58/94.93 동등, 악화 금지) | **충족(동등)** — 302.58→**302.88 kB**(+0.30 kB, +0.10%) / gzip 94.93→**95.02 kB**(+0.09 kB, +0.10%). 6.3.0 대비 −20.81% / −20.01% | §0·`vite build` |
| 모바일 미러 즉시 진입 895 ms 대비 개선(가능하면 ≤700) | **기준선 자체가 계측 편향(§1)**. 같은 하네스 값은 909→908 ms(변화 0). 페이지 내부 실측은 합성 클릭 468→472(변화 0), **80 ms 누름 461→326 ms(−135)**, 선택→ready 639→562 | §1·§3.2 |
| 보이드 즉시 진입 회귀 확인 | **확인: 6.3.0 369 → CMD-013 463(+94 ms)**. 실험 A 후 합성 클릭 459(변화 0)·80 ms 누름 464→322 | §2.2·§3.2 |
| 일반 선택 후(≥1초) 진입 동등 이상 | **충족** — wait1000 미러 68→74 · 보이드 75→69 · 크로노 86→83 · 기어 81→79 ms(노이즈 ±8 ms); wait500 76→72 / 66→72 / 78→85 / 60→70 | §3.1 |
| 불필요 청크·중복 요청 0 | **충족** — afterA 150 run 전부 중복 0, rapid 중간 보스 0·최종 1, 선택~클릭 사이 다른 보스 청크 0 | `summary.json` |
| BGM 신규 사전 다운로드 0 | **충족** — 선택~클릭 사이 mp3 요청 0(전 config). 실험 A는 사운드 초기화·`setBgm`을 호출하지 않음(타이틀 루트의 기존 `sfx.uiClick()`은 기준선과 동일) | §3 · `intent/result.json` |
| 판정·외형·밸런스 변경 0 | **충족** — 코드 변경은 `App.tsx`(+14)·`TitleScreen.tsx`(+7)의 이벤트 핸들러뿐. 게임 로직·수치·렌더러·`public/audio/*` 0줄(5트랙 SHA-256 동일) | §0·§6 |
| 신규 오류 0 | **충족** — 150 run 콘솔 0·페이지 0·DB 0; 사전 로딩/실패/재시도 검증 **27/27**; 진입 의도 QA **5/5** | §5.2 |

### 5.1 정적 검증·테스트

- `npm run typecheck` **통과**(0 errors).
- `npx eslint src` **0 errors**, 기존 warning 1건(`BossBattle.tsx:1234` react-hooks/exhaustive-deps)만 — 신규 0.
- `npm test` **22스위트 5,958검사 전부 통과** (CMD-013과 동일 건수): nickname 76 · auth 67 · chrono 404 · achievements 51 · void 545 · void-fade 37 · gear 81 · playtest 91 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · void-dodge 51 · void-endless 104 · mirror 984 · **mirror-generator 255(단독 203초)** · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · sound 139 · records 89 · records-weblocks 197 · mirror-edge 490.
- `npm run test:frame-pacer` **64/64**.
- `vite build` 성공(§0 크기). `dist/assets/*.js`에 `glitch`/`글리치` 문자열 **0**. `public/audio/*` 5트랙 = `dist/audio/*` SHA-256 불변.

### 5.2 사전 로딩·실패·재시도 QA 재검증 (`scripts/entryOpt014ValidationQa.mjs` — CMD-013 검증 스크립트의 출력 경로만 변경)

- before(`before-dist`) **27/27** · afterA(`afterA-dist`) **27/27** (`docs/data/entry-opt-cmd014/validation/result-before.json`, `result.json`).
- 항목: 콜드 타이틀 보스 청크 0 → 조작 가능 뒤 선택 보스 1종만(지연 268 ms ≥ 150) · 사전 로딩 부작용 0(마운트·전투 UI·mp3 0) · 선택 보스 1종·진입 시 재요청 0 · 4보스 격리 · rapid-switch 디바운스(간격 53·44·45 ms에서 중간 0·최종 미러만) · immediate-entry 중복 0 · double-click 단일 시작 · preload abort 1회 → 타이틀 조용히 실패 → 진입 `?retry=1` 복구(시도 2) · 404 에러 화면/타이틀 복귀 시 선택 유지/2회째 새로고침 안내/새로고침 복구 · `?playtest` 직접 진입 · 모바일 사전 로딩.
- DB 요청 0 · 콘솔 오류는 실패 주입 테스트의 `ERR_FAILED`/404 1건씩만(기존과 동일).

## 6. 음원·보존 확인

- `public/audio/*` 5트랙 SHA-256 기준선과 동일: title `280d1dba…fc06` · chrono `244c7506…3f0f` · gearknight `26bad07e…9bc7` · void `649d5956…334a` · mirror `dac87311…08dd`(950,482 B).
- 변경 파일(실험 A 커밋): `src/App.tsx` · `src/components/TitleScreen.tsx`뿐. `TitleScreen.tsx` 버전 표기(`Beta 6.3.0`)·`PatchNotesModal.tsx`·`BossPortrait.tsx`·`render.ts`·`mirrorBoss.ts`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·3보스/미러 컴포넌트·`package.json`·`public/audio/*` 변경 0.
- DB·Supabase·Vercel env·Glitch/Root 변경 0. 원격 push 0.

## 7. 스크립트와 재현 방법

| 스크립트 | 용도 | 출력 |
|---|---|---|
| `scripts/entryOpt014ScenarioQa.mjs` | 4보스 × 7(+hold80)시나리오 진입 계측(모바일/데스크톱) | `docs/data/entry-opt-cmd014/<label>/<boss>.<scenario>.json` |
| `scripts/entryOpt014Summarize.mjs` | 원자료 합산·Markdown 표 | `summary.json` · `SUMMARY_TABLE.md` |
| `scripts/entryOpt014HarnessBiasQa.mjs` | Playwright waitFor 폴링 편향 vs 페이지 내부 실측 vs trusted 입력 검증 | `harness-bias/{baseline630,before,afterA}.json` |
| `scripts/entryOpt014Probe.mjs` | 한 보스 즉시 진입 리소스 타임라인 프로브 | stdout |
| `scripts/entryOpt014ValidationQa.mjs` | 사전 로딩·실패·재시도 27항(CMD-013 스크립트 복제, 출력 경로 변경) | `validation/result*.json` + PNG |
| `scripts/entryOpt014IntentQa.mjs` | 실험 A 진입 의도 입력별 동작 5항 | `intent/result.json` |
| `comparison.json` | 3빌드 비교(자동 생성) | `docs/data/entry-opt-cmd014/comparison.json` |

```bash
export PATH=/workspace/.node/node-v22.14.0-linux-x64/bin:$PATH
export PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers
export LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu
# before 빌드: git checkout 0760455 후 vite build → /workspace/entry-opt-cmd014-evidence/before-dist
# afterA 빌드: git checkout 48b1bd1 후 vite build → /workspace/entry-opt-cmd014-evidence/afterA-dist
node scripts/entryOpt014ScenarioQa.mjs --dir <dist> --label before --boss mirror --scenarios immediate,immediateHold80,wait100,wait200,wait500,wait1000,rapid,reentry --runs 5 --out docs/data/entry-opt-cmd014/before
node scripts/entryOpt014HarnessBiasQa.mjs --dir <dist> --label before --runs 3
QA_DIST=<dist> node scripts/entryOpt014ValidationQa.mjs
QA_DIST=<dist> node scripts/entryOpt014IntentQa.mjs
```

- 빌드 산출물: `/workspace/entry-opt-cmd014-evidence/{before-dist,afterA-dist}`(로컬 보존). `baseline630`은 `/workspace/cmd013-evidence/baseline-dist`(=`6d0208e` 빌드, index SHA `9b90b018…` = 라이브 Beta 6.3.0과 동일).

## 8. 판정·권고 (GPT 재검수 요청)

1. **계측 정정(가장 중요)**: CMD-013 문서의 "모바일 미러 즉시 진입 895 ms(+473 ms)"는 Playwright `waitFor` 백오프 폴링 때문에 실제보다 약 4배 크게 잡힌 값이다. 페이지 내부 실측 + trusted 입력 검증으로 재면 **6.3.0 356 → CMD-013 468 ms(+112 ms, 미러) / 369 → 463 ms(+94 ms, 보이드)**이고, 사전 로딩 후 진입(68~75 ms)은 동등하다. **"895→≤700 ms" 합격 기준은 폐기·재정의**가 필요하며, CMD-013 경량화(초기 JS −20.9%)의 실제 비용은 즉시 진입 +~100 ms다. 이 차이는 "0.47초 때문에 20.9% 절감을 포기할 필요는 없다"는 판단을 더욱 뒷받침한다.
2. **실험 A(`48b1bd1`) — 채택 후보로 권장(선택)**: 초기 JS +0.30 kB / gzip +0.09 kB(302.88/95.02 kB, 여전히 6.3.0 대비 −20.8%)의 거의 0에 가까운 비용으로, (a) 사람이 누르는 지속시간(80 ms 모사)에서 **click→ready −135~−142 ms**, 선택→ready −144~−176 ms(6.3.0 즉시 진입과 같은 수준 또는 약간 빠름), (b) 키보드 focus/Enter·Space에서도 청크 로딩이 앞당겨짐. 부작용 없음(중복 0·불필요 청크 0·rapid 디바운스 27/27 유지·BGM 0·오류 0·실패 시 retry 복구 유지). 단, 합성 클릭(입력 지속 0 ms)에서는 이득 0이므로, 하네스 기준값(908 ms)만 보면 개선이 없어 보인다 — 이 점을 감안해 판정해 달라.
3. **실험 B — 미구현(구조상 불가)**: 현재 TitleScreen은 보스 카드 클릭 = 즉시 확정·그리드 닫힘이고 탐색 상태가 없다. 확정/탐색 구분을 강제하면 200 ms 디바운스 정책을 깨거나 UI 재설계가 된다(§4).
4. **최종 제안**: ① 실험 A를 CMD-013 후보에 얹은 `48b1bd1`(+문서 커밋)을 Beta 6.3.1 후보로 진행하거나, ② A의 이득(사람 탭 기준 ~100~140 ms 회복)이 불필요하다고 보면 CMD-013 원본 `0760455`를 그대로 유지. 둘 다 초기 절감·안정성은 동일하게 통과한다. 어느 쪽이든 라이브 배포·main 머지는 승찬님 승인 사항으로 남긴다.
5. **미검증 유지**: 사람 직접 플레이 0회 · Android/iOS 실기기 0회(모바일 4×·Fast 3G는 headless 모사, 80 ms 누름은 모사값) · Firefox/WebKit · 실제 손가락 탭 지속시간 분포 · 물리 120/144 Hz.

## 9. GPT 재검수 결과 (2026-12-24 21:52 KST, 스레드 응답)

- 제목 **`CMD-20261224-014 — 지연 청크 진입 성능 최종 재검수`** · **계측 정정 인정 · 실험 A 채택 권장 · Beta 6.3.1 최종 후보 확정 단계** · 최종 판정 **`OPTIMIZATION_ACCEPTED / FINAL_RELEASE_PREP`**.
- 총평: *"Playwright 자체의 폴링 간격까지 분석해서 측정 오차를 발견한 것은 매우 좋은 QA 결과야. 단순히 기존 수치에 맞추려고 코드를 수정했다면 오히려 불필요한 복잡성과 다운로드가 추가됐을 수도 있어."*
- **1. 측정 정정 인정**: 기존 **895 ms·+473 ms 성능 회귀 판정 철회**. `waitFor({state:'visible'})` 반환 시각은 실제 버튼 표시 시각과 일치하지 않으며 폴링 간격이 길어지는 구간에서 오차가 크다 — 페이지 내부 이벤트 시각 + trusted CDP 입력 교차 확인의 새 측정 방식을 채택. 정정 수치(미러 356→468 **+112 ms**, 보이드 369→463 **+94 ms**, 사전 로딩 후 76→68·65→75) 인정: *"회귀가 완전히 없어진 것은 아니지만, 초기 번들 20% 이상 감소와 비교하면 충분히 수용 가능한 수준"*. **895 ms 기준·700 ms 목표 폐기.** 새 기준: ① 페이지 내부 입력 이벤트 → 조작 가능 UI 표시 프레임 ② trusted 입력으로 조작 가능 교차 검증 ③ 입력→UI 표시 시간과 선택→전투 진입 전체 시간 구분 ④ 동일 조건 중앙값·최악값 함께 기록 ⑤ Playwright `waitFor`는 기능 성공 확인용, 정밀 성능 수치로 사용하지 않음. 이번 최적화에 한해 약 100 ms 수준 첫 진입 비용을 명시적 트레이드오프로 수용.
- **2. 실험 A(`48b1bd1`) 채택 권장**: 초기 JS +0.3 kB · 기존 Promise 공유 재사용 · 200 ms 디바운스 유지 · 중복 다운로드·이중 전투 시작 0 · 실패·재시도 정책 유지 · 판정·난이도·기록·음원 변경 0. *"실제 입력 간격이 존재하는 상황에서는 이득이 있고, 입력 간격이 없는 합성 클릭에서는 큰 개선이 없다는 점도 합리적인 결과야."* 단 패치노트에 모든 사용자의 진입 시간이 30% 단축됐다고 표현 금지(80 ms 누름 모사 기준).
- **3. 실험 B**: 미구현 결정 인정, 추가 구현 안 함 — 기존 보스 선택 방식·플레이 경험 유지 우선.
- **최종 후보(P1)**: 라이브 `6d0208e`(6.3.0) + 초상화 경량화 `ccdc522` + 타이틀 의존성 분리 `889358e` + 진입 의도 기반 사전 로딩 **`48b1bd1`** + 문서·QA 증거 `fd5d242`(로컬) = **Beta 6.3.1**, 배포는 승찬님 명시 승인 이후. 초기 JS **302.88 kB** (6.3.0 대비 −20.82%, 6.2.2 대비 누적 −40.74%).
- **Beta 6.3.1 패치노트 초안(GPT 제시, 승인 후 반영)**: 성능 — 타이틀 화면 및 전투 로딩 최적화. ① 보스 초상화 렌더링을 경량화하여 초기 게임 로딩에 필요한 데이터 용량을 줄였습니다. ② 전투에 필요한 일부 코드를 실제 보스전 진입 시 불러오도록 개선했습니다. ③ 도전 버튼 입력 시 전투 준비를 앞당기는 방식으로 로딩을 개선했습니다. ④ 기존 보스의 외형, 애니메이션, 공격 패턴 및 난이도는 변경되지 않았습니다. ⑤ 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.
- **다음 작업 `CMD-20261224-015 — Beta 6.3.1 최종 출시 준비`** (이번 작업에서는 착수하지 않고 범위만 기록):
  - **P0 진입 의도 이벤트 마지막 경계 확인** — `onFocus`는 도전 의사 없이 키보드 Tab 이동·프로그램 포커스 설정으로 발생할 수 있다. 미검증 경계만 추가 확인: ① Tab으로 도전 버튼 포커스 → 전투 시작·BGM 변경·기록 생성 없음 ② 포커스 후 다른 보스로 변경 → 불필요한 중간 보스 로딩이 기존 정책 훼손 안 함 ③ pointerdown 후 버튼 밖에서 입력 해제 → 전투 시작 없음 ④ 터치·포인터 이벤트 중복 → 같은 Promise 공유·중복 요청 0 ⑤ Enter·Space 자동 반복 → 이중 진입·요청 중복 0 ⑥ 로딩 실패 이력 보스 → 기존 `?retry` 복구 정상 ⑦ 빠른 보스 변경 → 최종 선택 보스 외 불필요 요청 0. 문제 없으면 `48b1bd1` 유지, 포커스만으로 불필요 다운로드가 반복되는 사례가 나오면 **`onFocus`만 제거**하고 포인터·터치·키보드 활성화 입력을 유지하는 최소 수정안 권장. 이미 검증한 항목 전부 재실행 불필요.
  - **P1 최종 후보 확정** → 승찬님께 배포 승인 요청. **P2** 패치노트 초안은 승인 이후 반영. **후속**: PatchNotesModal 경량화(1순위 40.83 kB) · SettingsModal 6.77 kB · NicknamePreviewModal 4.58 kB 별도 격리 작업, sound 25.91 kB·bestRecords 13.45 kB 유지.
  - **보류**: Beta 6.3.1 라이브 배포 — 승찬님 명시 승인 필요 · 미러 추가 난이도 조정 — 승찬님 플레이 대기 · Glitch 신규·Root 착수 금지 · 승인 전 main 머지·원격 push·배포·DB 변경 금지.
- 이 판정은 제출된 로컬 계측·QA 보고 기반이며 GPT가 원본 소스·성능 자료를 독립 실행한 것은 아님. 실기기 성능·사람의 실제 입력 시간 미검증 유지.

