# 연습모드 UX 개선 2차 — 반복 연습·일시정지·재도전 동선 개선 + 보이드 공간 압축 티어 표시 — CMD-20261225-051 (2026-12-29)

- 작성·실행: 피클(CLOCK TOWER 개발·QA 담당) · 2026-12-29 (Asia/Seoul)
- 작업 구분: **`LOCAL_PRODUCT_CANDIDATE`** — 로컬 구현·검증 전용 후보. 제품 후보 `origin/main` push·머지·라이브 배포 **0**, 버전·패치노트 변경 **0**(`Beta 6.4.6` 유지 · `6.4.7` 표기 0), 운영 DB 쓰기 **0**, 음원 5트랙 SHA-256 불변, Glitch/Root **0**, force push **0**, 다른 worktree 무수정
- 기준 라이브: **Beta 6.4.6 `b845b5e`** · P0 전 `origin/main` `a9a9c93` → **P0 후 `origin/main` `477e5e3`**
- 지시 원문: `docs/data/qa-assets-integration-cmd050/gpt_review_cmd050.txt` §7 (`CMD-20261225-051`) · P0 절차 §5 · 추적 처분 §6
- 격리 worktree: `/workspace/BBS_practice_ux_phase2_cmd051` · 브랜치 **`tmp/practice-ux-phase2-cmd051`** (`477e5e3`에서 분기)
- 로컬 커밋: **`61c5866`** (P0 — CMD-050 QA 자산 `IN_MAIN` 갱신) + 본 문서 포함 후보 커밋(아래 §0-1)
- 산출물: 본 문서 · `docs/data/practice-ux-phase2-cmd051/{gate.json, qa.json, controls.json, defeat.json, p3/void-compress-cycle.json, perf/, gate/runlogs/*.txt, gate/tests-summary.json, shots/}` · `scripts/practiceUx2Cmd051*.mjs` · `tests/practiceUx2Cmd051.test.ts`

---

## 0. 결론 요약

| 영역 | 결과 |
|---|---|
| **P0 CMD-050 원격 통합** | 승인된 QA 자산 7커밋 + 문서 2커밋(`13b07c8`·`477e5e3`) = **9커밋**을 `origin/main`에 **일반 fast-forward push**(`a9a9c93..477e5e3`, force 0). 사전 점검: 제품/`public`/`package.json` **0파일** · 비밀값 스캔 0 · 과거 문서 삭제 줄 0(최신 Beta 6.4.6 완료 상태 보존) · ff 가능 확인. 자동 배포 **Actions run `52474317220` `success`**(07:38:11Z) · **Pages `index-nsATOgKH.js` 425,008 B / Vercel `index-CRBaFjHa.js` 300,484 B** — 양쪽 **Beta 6.4.6 유지** · `QA_ASSET_REGISTRY.md` 7자산 `IN_MAIN` 전환(`61c5866`). |
| **P0 연습 구조 조사·공통 계약** | 4보스 연습 시작·패턴 초기화·HP/탄환/경고선/엔진 tick·일시정지·탭/회전·패배 재도전·타이틀 복귀·오디오/타이머/입력/rAF 생명주기 대조. 미러 `restartPattern`은 **HP를 `MIRROR_PLAYER_MAX_HP`로 복구**하고 위치·무적·연출·타이머를 초기화한 뒤 인트로 없이 같은 패턴을 즉시 시작(gameKey 유지)한다 → **공통 계약: `패턴 다시` = HP를 최대치로 복구하는 전체 연습 재시작(인트로 생략), 현재 HP 유지 재실행은 별개 기능으로 두지 않는다.** |
| **P1 PC-03 반복 연습** | 크로노·기어 나이트·보이드 연습에 **`패턴 다시`** + **`일시정지/재개`** 추가. 재시작은 같은 보스·패턴·티어를 유지하고 HP·위치·무적·탄환/구조물/예고선·연출·예약 타이머를 초기화하며 인트로 없이 즉시 시작, **rAF(gameKey) 재생성 0**·기록/업적 저장 0. 수동 일시정지는 `clock.pause()`·입력 초기화·overlay paused, **`rotatedPauseRef` 미사용 → 가시성 회복·회전 복귀로 자동 재개 0**(재개는 버튼으로만). 가로 회전 자동 재개는 **hidden이면 중단**(4보스 공통 가드). **+1f는 미러 전용 유지**(다른 보스 미확대). |
| **P2 PC-04 패배 동선** | 4보스 연습 패배 화면을 **`같은 패턴 다시` · `패턴 선택으로` · `타이틀로`** 3버튼으로 변경(일반·불가능·무한 결과의 `다시 도전`·`타이틀로`는 그대로). `같은 패턴 다시`는 인트로 없이 즉시 같은 연습, Enter 키도 연습에서는 같은 동작. `패턴 선택으로`는 App `practiceReturn` → TitleScreen `initialPractice`로 **보스·패턴·미러 옵션 복원 + 직전 티어 `최근 선택` 표시**. |
| **P3 보이드 공간 압축 표시** | 동일 시드 전 주기(1,400f) 비교: 기본형 vs 강화형 **모든 프레임 관측 상태·이벤트 시퀀스 완전 동일**(재발동 `0,450,900,1350` · 깊이 0.3914 · halfW 230.215 · 탄환 0 · 피해 0 · 중력 동일). 쿨다운 내부 타이머(420/370)만 다르나 `phase=idle` 게이트로 실제 간격 450f 동일 → **`practiceTierApplies(void/compress)=false`** 로 정정하고 상태 라벨·인트로·강화 안내를 `강화형 미적용(기본형과 동일)`·`차이가 없습니다`로 통일. **공격 수치·깊이·판정·유예 시간·엔진 변경 0.** 5상태(선택 화면·시작 버튼 주변 안내·인트로·전투 HUD·재도전 후) 전부 실측. |
| **P4 필수 회귀** | 브라우저 QA **674/674 PASS**: `qa.json` **455/455**(32조합 진입·표시 · 320/390/768 레이아웃 8세션 · 큰 글꼴 20px · 저장 불변 · DB 요청 0) · `controls.json` **115/115**(3보스 패턴 다시·일시정지/재개·숨김/회전 겹침 3시나리오·20회 연속 재시작 + 다중 클릭 · tick 30→30 · AudioContext/BGM 루프 추가 0 · 미러 기존 조작) · `defeat.json` **104/104**(4보스 3버튼 3단계 동선 · 비연습 일반/불가능/무한 결과 불변). DEF-01 `mirrorPracticeSelectionDef01` **8,219/8,219 PASS**. |
| **P5 최종 게이트** | **22/22 PASS**(`gate.json`): 공식 테스트 **35스위트 15,597건 전부 PASS**(기준 34스위트 15,446건 + `practice-ux-cmd048` 533→534 정정 + 신규 `practice-ux2-cmd051` 150건 · `mirror-generator` 255건 192s 단독 실행) · frame-pacer **64/64** · typecheck **0** · ESLint src **0 errors·신규 경고 0**(기존 1 warning) / 전체 **120 problems = 기준 120과 동일** · Vite build 성공(`index-DtwSN8sR.js` 301,695 B) · 성능 5환경 레이아웃 **54/54**·FPS 회귀 없음(일부 표시는 분포 겹침, §7-6 참조) · 음원 5트랙 SHA 불변 · Glitch/Root 0 · 엔진 파일 변경 `src/game/practiceUi.ts`뿐 · 버전/패치노트 0 · DB 0 · 후보 push/배포 0. |
| **미검증 유지** | 사람 직접 플레이·청취 · Android/iOS 실기기 터치감 · Firefox/WebKit 실제 엔진 · 하드웨어 GPU · 물리 120/144Hz · 단일 600초 실제 rAF · 10분 자연 생존 · 미러 밸런스 동결 유지. |

### 0-1. 로컬 커밋

| 커밋 | 내용 |
|---|---|
| `61c5866` | P0 — `QA_ASSET_REGISTRY.md` 7자산 `IN_MAIN` 갱신(origin/main `477e5e3`·Actions `52474317220` success·Pages/Vercel Beta 6.4.6) |
| (본 문서 포함 후보 커밋) | P1~P5 — PC-03·PC-04·보이드 압축 티어 표시 + 회귀 테스트 150건 + QA 스크립트 5종 + 원자료·보고서. **`origin/main` push 없음** |

---

## 1. P0 — CMD-050 승인 QA 자산 원격 반영

- **대상**: `tmp/qa-assets-integration-cmd050` HEAD `477e5e3` (`a9a9c93` 위 9커밋 = QA 자산 7커밋 `3bad91b`·`f766fe0`·`fc3ec2b`·`f6ff2f8`·`e7350be`·`ca51fa2`·`eb8271e` + 문서 2커밋 `13b07c8`·`477e5e3`).
- **사전 점검**
  - `git fetch origin` 1회 403(skill guard) → 재시도 `rc=0` · `origin/main = a9a9c9332659dc4ecd85b67c438a491b37195678` 변동 0.
  - `git diff --stat a9a9c93..477e5e3` 52파일(+16,696/−2). **`src`·`public`·`package.json`·`index.html` 0파일**.
  - 비밀값 스캔(토큰/키/비밀번호/전화번호/이메일/JWT 패턴) **0** · dist·public의 `glitch` 0.
  - 과거 문서 최신 완료 상태 보존: `docs/GPT_TO_PICKLE.md`·`CHANGELOG.md`·`DEVELOPMENT_ROADMAP.md` 삭제 줄 **0**(append-only) · `AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`·`NEXT_UPDATE_PLAN_20261228/29.md` 삭제 줄 0.
  - `git merge-base --is-ancestor origin/main HEAD` → **FF_OK**.
- **push**: `git push origin HEAD:main` → **`a9a9c93..477e5e3 HEAD -> main` rc=0**(일반 fast-forward · force 0) · 이후 `origin/main = 477e5e3`.
- **자동 배포**: Actions `Deploy to GitHub Pages` run **`52474317220`** (head `477e5e3`) **completed / success**(updatedAt 2026-12-29T07:38:11Z).
- **라이브 Beta 6.4.6 유지 확인**(push 후 직접 내려받아 SHA 대조)
  - Pages `https://surerjw.github.io/BBS/` → `/assets/index-nsATOgKH.js` **425,008 B** SHA-256 `0d51c32b279bfbd9f8e0b6ad5b342381355a08bf0f53ce2f67d5746e37955ba6`
  - Vercel `https://bbs-chrono.vercel.app/` → `/assets/index-CRBaFjHa.js` **300,484 B** SHA-256 `c0e990a20a0d4790b8257075730f7c745fd3807205d5a906d2fd3531e898b290`
  - 둘 다 Beta 6.4.6 기준선(`docs/RELEASE_PREP_BETA_6_4_6_20261229.md`)과 **동일** → 신규 제품 릴리스 아님(패치노트·버전 추가 0).
- **등록부 갱신**: `docs/QA_ASSET_REGISTRY.md` 7자산 `INTEGRATED_LOCAL_CANDIDATE` → **`IN_MAIN` (origin/main `477e5e3`)** · 변경 이력 추가(로컬 커밋 `61c5866`).
- **기록 정합성 메모(GPT 확인 요청)**: CMD-050 보고서 §5가 증거로 적은 `docs/data/qa-assets-integration-cmd050/runlogs/*.log` 5개는 `.gitignore`의 `*.log` 규칙 때문에 커밋 `13b07c8`에 포함되지 않았고 `477e5e3`에도 없다(로컬 파일로만 존재). 승인 커밋을 그대로 push했고, 이번 CMD-051 증거부터는 `gate/runlogs/*.txt`로 저장했다. 필요 시 CMD-050 증거 목록 정정 여부 판단 요청.

---

## 2. P0 — 연습 구조 조사와 공통 계약 확정

| 항목 | 크로노 `BossBattle` | 기어 나이트 `GearKnightBattle` | 보이드 `VoidBattle` | 미러 `MirrorBattle` (기존) |
|---|---|---|---|---|
| 연습 시작 | 인트로 `연습 시작`→`beginRun`→`startBossTurn(practicePattern)` (1단계 고정) | `startBattle`→`startBossTurn([pattern],1,1)` | `startBattle`→`startBossTurn([pattern],1,1)` | `startBattle`→`openAttackWindow(flowStart)` |
| 패턴 재초기화 | 연습은 반격 턴 없이 `attackTimer<=0`→`startBossTurn(pattern)` 반복 | `segmentTick/patternTick=0`, 새 `gk`, `attackTimer=450` | 새 `engine=createVoidEngine()`, 새 타이머 | `restartPattern`: `mirrorFlowReset`+`openAttackWindow` |
| HP·탄환·경고선·tick 초기화 | 기존 `resetGame`은 bullets/blades는 지우나 **particles/floats/nextAttackRef/pendingTimers/hurtFlash는 남음** | 기존 `resetGame`은 전 필드 초기화하나 인트로로 감 | 기존 `resetGame`은 전 필드 초기화하나 인트로로 감 | **`restartPattern`은 HP 최대 복구·위치·무적 0·입자/전환/카운터 0·clock=0·program 재생성·인트로 생략** |
| 일시정지/재개 | 탭 숨김·회전 자동만. 수동 없음 | 동일 | 동일 | **연습 전용 수동 `일시정지/재개` + `+1f`** (탭/회전과 같은 paused 공유) |
| 탭 숨김·모바일 회전 | hidden→pause / 회전→pause 후 복귀 자동 재개 | 동일 | 동일 | 동일 (+수동 일시정지 중 자동 재개 없음) |
| 패배 재도전 | 오버레이 `다시 도전`→`resetGame`(인트로) / `타이틀로` / Enter=`resetGame` | 동일 | 동일 | 동일 |
| 타이틀·연습 선택 복귀 | `onExit`→타이틀 메인(연습 선택 복귀 경로 없음) | 동일 | 동일 | 동일 |
| 오디오·타이머·입력·rAF | `clockRef`, `pendingTimersRef`·`nextAttackRef`, `pacerRef` rAF 1개, keydown/keyup·blur 해제 | `transitionRef`·`pendingTimersRef`, rAF 1개 | 동일 | `fired` Set·`openAttackWindow`, rAF 1개, keydown/keyup |

**공통 계약(확정)**
- **`패턴 다시` = 전체 연습 재시작(HP 최대 복구 · 인트로 생략 · 같은 보스/패턴/티어)**. 미러 `restartPattern`의 실제 동작(HP를 `MIRROR_PLAYER_MAX_HP`로 되돌리고 clock=0으로 같은 패턴을 다시 연다)을 그대로 따른다. **현재 HP를 유지하는 별도 패턴 재실행은 두지 않는다.**
- 재시작은 **rAF 루프를 새로 만들지 않는다**(`gameKey` 유지 · 미러와 동일). 기록·업적·최고기록·DB 저장 경로 없음.
- 게임 시계(`clockRef`)는 `reset()+start()`로 0부터 다시 센다(연습은 표시 기록 없음). 연출 `tick`도 0으로 초기화.
- 일시정지는 탭/회전 자동과 같은 `paused` 오버레이·`resumeRun`(무적 90f)을 공유하되 **수동 일시정지는 회전 자동 재개 플래그(`rotatedPauseRef`)를 세우지 않는다.**

---

## 3. P1 — PC-03 반복 연습 편의성 개선

### 3-1. 구현 (3보스)
- **연습 제어 행**(메시지 바 아래 · `isPractice && overlay !== 'intro'`): `[패턴 다시] [일시정지/재개]` + 우측 `연습 · 기록 미저장`(미러 기존 행과 동일 배치 · `min-h-[44px]` · `flex-wrap` · 아레나·조이스틱 비가림).
- **`restartPractice`**(`BossBattle`·`GearKnightBattle`·`VoidBattle` 각각)
  - 공통: `pendingTimersRef` 정리·`nextAttackRef`/`transitionRef` 해제 · `sound.init` · `clockRef.reset()+start()` · 플레이어 `{시작 위치, hp=PLAYER_MAX_HP(5), invuln=0}` · `setPlayerHp(5)` · `setBossHits(0)` · `setSurvivalMs(0)` · `setRunOutcome(null)` · `unlockedHidden`/저장힌트 초기화 · 입력 `keys.clear()`·joystick 0 · `particles=[]`·`floats=[]`·`fx=createFx()`·`hurtFlash=0`·`counter*=0` · `s.tick=0` · `sfx.battleStart()` · **`startBossTurnRef.current(practicePattern…)`로 인트로 없이 즉시 시작** · 메시지 `{패턴} — 패턴을 처음부터 다시 시작합니다.`
  - 크로노: `bullets=[]`·`boss.blades=[]`·`boss.phase='intro'`·`cycle/stageNo=1`·`rampage=false`·`reversalArmed=false`·`timeReverseTimer=0`·`cycleBanner=null`
  - 기어: 새 `gk=createGearKnightState()`·`attackSequence=[]`·`segmentTick=0`·`mods={}`·`enhancedThrow/Slash` 초기화·`rampage*` 초기화·`stageNo/cycle=1`
  - 보이드: 새 `engine=createVoidEngine()`·`collapseFade=null`·`patterns=[pattern]`·`mods={}`·`attackDuration/Timer=450`·`rampage*` 초기화
  - **`setGameKey` 호출 없음**(rAF 재생성 0) · 기록/업적 함수 호출 0.
- **`togglePracticePause`**: `paused`면 `resumeRun()`, 아니면 `pausedFromRef=overlay` · `keys/joystick` 초기화 · (기어·보이드 transition이면 전환 타이머 보류) · `clockRef.pause()` · overlay paused · 메시지 `일시정지 — 패턴을 멈췄습니다. 재개를 누르면 이어집니다.`
- **가로 회전 자동 재개 가드(4보스 공통)**: `landscapeGate` 해제 시 `rotatedPauseRef`가 서 있어도 **`document.visibilityState === 'hidden'`이면 자동 재개하지 않고** 수동 재개 대상으로 남긴다(`세로 화면으로 돌아왔습니다. 계속하려면 아래 버튼을 누르세요.`). 수동 일시정지 상태에서는 `pauseIfPlaying`이 false라 `rotatedPauseRef`가 서지 않고, 가시성 회복만으로는 어떤 경로도 `resumeRun`을 호출하지 않는다(소스 가드 + QA).
- **`+1f`는 미러 전용 유지**(크로노·기어·보이드 소스에 `+1f`/`stepFrame` 0).
- 일시정지 오버레이 안내 문구를 `게임 시간과 공격 타이머가 멈췄습니다…`로 일반화(탭/수동 공용).

---

## 4. P2 — PC-04 패배 후 연습 동선 개선

- **연습 결과 화면(4보스)** — `isPractice`일 때만 3버튼으로 분기(비연습 `다시 도전`/`타이틀로` 블록은 원문 그대로 유지):
  - **`같은 패턴 다시`** → `restartPractice`(미러 `restartPattern`): 인트로 없이 동일 연습 즉시 시작(같은 보스·패턴·티어, HP 최대).
  - **`패턴 선택으로`** → `onPracticeSelect?.()`: App `returnToPracticeSelect`가 `practiceReturn = { bossId, practice: {...launch.practice} }`를 세우고 `screen='title'` → TitleScreen이 `initialPractice`로 마운트되어 **연습 선택 화면을 바로 열고 보스·패턴·미러 옵션을 복원**한다. 직전 티어 버튼에는 `최근 선택` 배지 표시. `goTitle()`·`start()`에서 `practiceReturn` 해제.
  - **`타이틀로`** → `onExit`(기존 타이틀 복귀와 동일, 연습은 확인 없음).
  - Enter 키: 연습 결과에서는 `restartPractice`(미러 `restartPattern`), 비연습은 기존 `resetGame`.
  - 버튼은 `min-h-[44px]`·`flex-wrap`으로 320px·큰 글꼴(20px)에서 넘침 0·가림 0.
- 미러 미러 옵션 복원은 DEF-01 단일 선택 상태를 유지하기 위해 `practiceUi`에 `mirrorPracticeSelectionFrom`(순수 변환) + `nextMirrorPracticeSelection` `restore` 액션을 추가해 **단일 전이 경로**로 복원한다. `TitleScreen`의 `useState<MirrorPracticeSelection>(MIRROR_PRACTICE_SELECTION_NONE)` 리터럴과 기존 13개 옵션·`aria-pressed` 경로는 그대로다.
- **비연습 결과 화면 불변**: 일반(기어)·불가능(크로노)·무한(기어) 실패 화면에서 `다시 도전`·`타이틀로` 유지, `같은 패턴 다시`·`패턴 선택으로`·`연습 모드 · 기록 미저장` 0, `다시 도전`→기존 인트로(`전투 시작`) 복귀 확인.

---

## 5. P3 — 보이드 공간 압축 강화형 표시 정합성 수정

### 5-1. 동일 시드 전 주기 비교 (`p3/void-compress-cycle.json`, `scripts/practiceUx2Cmd051P3.mjs`)
- 조건: 연습 1단계 `normal` · 단일 패턴 `compress` · 시드 `4242` · 1,400프레임(3.1사이클) · 실제 루프 순서(`maintainPatterns`→`stepVoid`) · 기본형 `mods={}` vs 강화형 `mods={bulletBonus:4, speedScale:1.06, cadenceScale:0.88}`.

| 관측 항목 | 기본형 | 강화형 | 일치 |
|---|---|---|---|
| 재발동 프레임 | `0, 450, 900, 1350` | `0, 450, 900, 1350` | ✅ (간격 **450f** = 패턴 414f + 휴지 36f) |
| 1,400f 전 프레임 상태 digest (phase·t·depth·halfW·halfH·outTimer·bullets·gravity·damage) | — | — | ✅ **완전 동일** |
| 이벤트 시퀀스(`compressStart`/`compressEnd`) | — | — | ✅ 동일 |
| 수축 깊이(1단계) | `0.3914` (=0.38×1.03) | `0.3914` | ✅ 동일 |
| halfW(수축 끝) | `230.215` | `230.215` | ✅ 동일 |
| 탄환·피해 합계 | 0발 · 0 | 0발 · 0 | ✅ 동일 |
| 중력(`voidPlayerGravity` 표본) | — | — | ✅ 동일 |

- 원인: `compress`는 탄환을 쓰지 않고(`bulletBonus`·`speedScale` 무관), 재발동은 `voidPatternDue`의 **`phase === 'idle'` 게이트** 때문에 쿨다운 내부 타이머(기본 420 / 강화 370)가 소진돼도 패턴 종료(414f) 뒤 휴지 36f가 하한이 되어 **실제 간격이 양쪽 450f**로 같다. 수축 깊이는 `mods.compressDepth`만 받는데 연습 강화 mods에 없다. → **실제 차이 없음.**
- **수정**: `practiceTierApplies(void, compress) = false` · `practiceTierNote(void, compress)` = `공간 압축은 기본형과 강화형의 실제 차이가 없습니다. …수축 깊이·예고·수축·유지·확장·재발동 간격(450f)·중력·판정이 모두 같습니다.` · `practiceIntroText`/`practiceTierStatusLabel`이 공용 헬퍼로 자동 통일.
- **기존 회귀 테스트 정정(근거 기록)**: `tests/practiceUxCmd048.test.ts` B의 보이드 루프는 460f 초기 스냅샷 비교에서 `compress`의 내부 쿨다운 타이머 차이만 보고 `강화 차이 있음(false)`로 기대해 tier 적용 표시를 `true`로 고정하고 있었다. 위 전 주기 실측 근거로 **compress만 tier 미적용(false)** 으로 정정(+1 검사: 533→534건). 다른 3패턴(collapse/flip/orbit)은 적용 유지.

### 5-2. 다섯 상태 표시 실측 (`qa.json` p3 · defeat.json)

| 표시 지점 | 결과(강화형 선택 시) |
|---|---|
| ① 선택 화면 | `공간 압축` 선택 표시·회피 안내 유지 · 강화형 차이 주장 문구 0 · 선택 화면 내 강화 안내(`practiceTierNote`)에 `차이가 없습니다` |
| ② 시작 버튼 주변 안내 | `공간 압축은 기본형과 강화형의 실제 차이가 없습니다. …450f…` |
| ③ 연습 인트로 | `연습모드 · 공간 압축만 반복합니다. 기본형과 강화형의 차이가 없습니다.` |
| ④ 전투 HUD | 헤더 `연습 · 공간 압축` · 상태 바 `공간 압축` `강화형 미적용(기본형과 동일)` `기록 미저장` |
| ⑤ 재도전 후 상태 | `패턴 다시` 직후 · 패배 → `같은 패턴 다시` 직후 모두 `강화형 미적용(기본형과 동일)` 유지(인트로 없음) |

---

## 6. P4 — 필수 회귀 검사 (`qa.json` · `controls.json` · `defeat.json`)

### 6-1. 32조합 진입·표시·레이아웃 (`qa.json` 455/455)
- 4보스×4패턴×기본형/강화형 = **32조합**: 선택 화면 안내·회피 안내 → 인트로(헤더·상태 바·인트로·`연습 시작`) → 전투 진입(`bossTurn`, 헤더·상태 바·기록 미저장) → 레이아웃(넘침 0·조작 버튼이 아레나 비가림·버튼 화면 안·44px+) 전부 단일 출처 `practiceUi` 기대값과 일치.
- 390×844·768×1024 대표 전투 레이아웃 4보스 = **8세션** PASS · 큰 글꼴 20px(선택 화면·전투·패턴 다시 후·결과 3버튼) PASS · 스크린숏 40장.
- **저장 불변**: 시드 최고기록·업적 localStorage가 32조합+레이아웃+P3+큰 글꼴 전 기간 전후 **완전 동일** · DB 요청 **0** · pageerror/console error/실패 요청 0.

### 6-2. PC-03 동작 (`controls.json` 115/115 · 크로노/기어/보이드 + 미러 확인)
- 수동 일시정지 0.8s: `attackTimer·patternTick·segmentTick·bullets/blades·thrown/rotors/slashes·compressPhase/T/halfW` 등 **공격 상태 완전 정지** · 입력 0 · 공격 생성 0.
- 재개: `bossTurn` 복귀 · 무적 90f · 공격 진행 재개.
- 수동 일시정지 + 탭 hidden→visible: **자동 재개 0**(paused 유지·공격 상태 동일) → 버튼 재개만 동작.
- 탭 hidden 자동 일시정지 → visible 복귀만으로 자동 재개 0.
- 가로 회전(`640×360`) 자동 일시정지 → 세로 복귀(보임) 자동 재개 · **회전 일시정지+탭 hidden 중 세로 복귀 → 자동 재개 0 · visible 복귀에도 자동 재개 0** → 수동 재개.
- 패턴 다시: 피해(HP 5→4) 후 클릭 → 즉시 `bossTurn`(인트로 `연습 시작` 없음) · HP 5/하트 5 복구 · `tick<20`(새 루프가 아니라 같은 루프 재시작) · 무적 0 · 크로노 탄환 첫 웨이브(≤6, 화면 가장자리)·blades 0 / 기어 thrown ≤3·slashes 0·rotors 0·segmentTick<20 / 보이드 bullets 0·compressT<20·patterns=compress.
- **20회 연속 재시작 + 더블 클릭 1회**: 이후 tick 진행 `30→30`(0.5s, 기준과 동일 — 중복 루프 0) · 캔버스 1개 · **AudioContext 추가 생성 0 · 장시간(>5s) BGM 버퍼 소스 추가 0** · HP 최대 유지 · 기록·업적 localStorage 불변.
- 미러 기존 조작(`패턴 다시`·`일시정지`·`+1f`) 유지: 일시정지 중 clock 정지(53) → `+1f`로 54 → 재개.

### 6-3. PC-04 동선 (`defeat.json` 104/104)
- 4보스 각각: 패배 3버튼(320px 넘침 0·화면 안·44px+·겹침 0·`다시 도전` 버튼 없음·`연습 모드 · 기록 미저장`) → **`같은 패턴 다시`** 즉시 `bossTurn`·인트로 0·헤더/상태 바/패턴 라벨·HP 5 유지 → 2차 패배 → **`패턴 선택으로`** 연습 선택 화면(메인 타이틀 아님) · 보스 aria-pressed 유지 · 패턴 aria-pressed 유지 · 시작 바 `보스명 · 패턴` + 강화 안내 유지 · **직전 티어 버튼에 `최근 선택`**(다른 티어에는 없음) → 같은 티어 재시작 인트로 일치 → 3차 패배 → **`타이틀로`** 메인 타이틀(보스 선택 유지).
- 비연습 일반(기어)·불가능(크로노)·무한(기어): 전투 중 `패턴 다시`/`일시정지` 버튼 0 · 패배 화면 `다시 도전`·`타이틀로`만(연습 3버튼 0·연습 문구 0) · 일반·불가능 `다시 도전`→기존 인트로 · 무한 결과 `타이틀로`→타이틀.

### 6-4. DEF-01·엔진 비회귀
- `test:mirror-selection-cmd049` **8,219/8,219 PASS**(단일 선택 상태 리터럴 유지·240조합 등 기존 계약 그대로).
- 엔진 파일(`src/game/*` 기존·`src/lib/*`) 변경 **0**(`src/game/practiceUi.ts`만 변경) · 공격 스폰·판정·수치·난이도·기록 로직 0줄.

---

## 7. P5 — 최종 로컬 후보 게이트 (`gate.json` 22/22 PASS)

| # | 기준 | 결과 | 근거 |
|---|---|---|---|
| 1 | P0 origin/main ff 반영 | PASS | `a9a9c93..477e5e3` · `origin/main=477e5e3` |
| 2 | P0 Actions success | PASS | run `52474317220` success 07:38:11Z |
| 3 | P0 라이브 Beta 6.4.6 유지 | PASS | Pages `index-nsATOgKH.js` 425,008 B 0d51c32b… / Vercel `index-CRBaFjHa.js` 300,484 B c0e990a2… |
| 4 | P0 push 범위 제품/public/package 0 | PASS | diff 0파일 |
| 5 | P0 비밀값 0·과거 문서 보존 | PASS | 삭제 줄 0 · 스캔 0 |
| 6 | P0 등록부 IN_MAIN | PASS | 7자산 `IN_MAIN` (`61c5866`) |
| 7 | 32조합·레이아웃·큰 글꼴·저장 불변 | PASS | `qa.json` 455/455 |
| 8 | PC-03 동작·20회 재시작·미러 유지 | PASS | `controls.json` 115/115 |
| 9 | PC-04 3버튼 동선·비연습 불변 | PASS | `defeat.json` 104/104 |
| 10 | P3 압축 전 주기 동일·미적용 표시 | PASS | `p3/void-compress-cycle.json` |
| 11 | 공식 테스트 35스위트 전부 PASS | PASS | **15,597건**(34 기준 15,446 → `practice-ux-cmd048` 533→534 + 신규 **150건**) · `gate/runlogs/*.txt` · `gate/tests-summary.json` |
| 12 | frame-pacer 64/64 | PASS | `frame-pacer.txt` |
| 13 | typecheck 0 | PASS | `typecheck.txt` rc=0 |
| 14 | ESLint 신규 0 | PASS | `eslint-src.txt` 0 errors·기존 warning 1(BossBattle exhaustive-deps) / `eslint-total.txt` **120 problems(110 errors, 10 warnings)** = 기준 120과 동일 |
| 15 | Vite build 성공 | PASS | `build.txt` · `dist/assets/index-DtwSN8sR.js` **301,695 B** SHA-256 `9cf6616a…`(기준 env-less 300,484 B 대비 +1,211 B · +0.40%) |
| 16 | 성능 비회귀(5환경) | PASS(표시 검토) | §7-6 |
| 17 | 음원 5트랙 SHA 불변 | PASS | public=dist=기준: title `280d1dba…`·chrono `244c7506…`·gearknight `26bad07e…`·void `649d5956…`·mirror `dac87311…` |
| 18 | Glitch/Root 0 | PASS | `glitch.mp3` 부재 · dist `glitch` 0 · diff 0 |
| 19 | 공격 로직·판정 수치 0 | PASS | `src/game` 변경 `practiceUi.ts`뿐 |
| 20 | 버전·패치노트 0 | PASS | `Beta 6.4.6` 유지 · `6.4.7` 0 · CHANGELOG·PatchNotes diff 0 |
| 21 | 운영 DB 쓰기 0 | PASS | 3 QA 스크립트 `dbRequests=0` · `src/lib` 변경 0 |
| 22 | 제품 후보 push·배포 0 | PASS | `origin/main=477e5e3` 유지 · 로컬 브랜치만 |

### 7-6. 성능 비교 (`perf/` · Beta 6.4.6 `index-CRBaFjHa.js` 300,484 B vs 후보 `index-DtwSN8sR.js` 301,695 B, 같은 세션 교대)
- 레이아웃 **54/54 PASS**(desktop 10 + mobile/lowend/tablet/largefont 각 11).
- 중앙값 변화(3~5회):

| 환경 | 타이틀 조작 | 연습 진입 | 전투 진입 | 연습/전투 FPS | 5% 초과 표시 |
|---|---|---|---|---|---|
| desktop (3회) | −5.0% | −9.7% | −1.8% | 60→60 / 60→60 | 없음 |
| mobile 4× (5회) | −3.6% | −3.9% | +1.0% | 60→59.2(−1.4%) / 58.7→58(−1.1%) | 없음 |
| lowend 6× (3회) | +7.3% (125.4→134.5ms) | +2.9% | +9.1% (155.9→170.1ms) | 58.3→58.3 / 54.7→55.3 | title·battle·dcl +5.5%·load +7.8% |
| tablet (3회) | +5.3% (41.8→44.0ms) | +3.5% | +0.3% | 60→60 / 60→60 | title·dcl +5.5% |
| largefont 20px (3회) | +3.9% | −5.4% | +0.4% | 60→60 / 60→60 | 없음 |

- **검토**: lowend·tablet의 표시는 3회 표본에서 절대 +8~14ms 수준이고 분포가 겹친다(예: lowend title base `[125.4, 121.9, 128.5]` vs 후보 `[135.3, 134.5, 127.7]` · lowend battle base `[155.9, 144.6, 172.2]` vs 후보 `[181.4, 170.1, 153.4]` · tablet title base `[46.9, 41.3, 41.8]` vs 후보 `[42.1, 44.0, 45.2]`). 직전 5회 mobile 러닝에서 표시됐던 모바일 항목은 이번 러닝에서 전부 없음(−3.6/−3.9/+1.0%)으로 측정돼 **일관된 회귀 방향 없음**. 번들 증가는 +0.40%(+1,211 B)로 CMD-049에서 검토된 +3.98%(+11,489 B)보다 훨씬 작다. FPS는 전 환경 60/58 유지(변동 ≤1.4%). → **중대 성능 회귀 아님**으로 판단(원자료 `perf/{desktop,mobile,lowend,tablet,largefont,summary}.json`).

### 7-7. 재현 명령
```bash
cd /workspace/BBS_practice_ux_phase2_cmd051
export PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
  LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu
npm run build
npm run test:practice-ux-cmd048 && npm run test:mirror-selection-cmd049 && npm run test:practice-ux2-cmd051
node scripts/practiceUx2Cmd051P3.mjs
node scripts/practiceUx2Cmd051Qa.mjs
node scripts/practiceUx2Cmd051Controls.mjs
node scripts/practiceUx2Cmd051Defeat.mjs
BASE_DIST=/workspace/BBS_beta_646_release_cmd049/dist node scripts/beta646InitialLoadQa.mjs --env desktop --runs 3 --out docs/data/practice-ux-phase2-cmd051/perf
node scripts/beta646InitialLoadAnalyze.mjs --dir docs/data/practice-ux-phase2-cmd051/perf
```

---

## 8. 미검증·한계

- 사람 직접 플레이·청취 0 · Android/iOS 실기기 터치 0 · Firefox/WebKit 실제 엔진 0 · 하드웨어 GPU 0 · 물리 120/144Hz 0 · 단일 600초 실제 rAF 0 · 10분 자연 생존 미달.
- 브라우저 QA는 headless Chromium 131·실제 rAF이며 사람 체감·실기기 터치감을 대신하지 않는다. `forceDefeat`·`HitOnce`는 **QA 전용 상태 주입**(HP·위협)으로 패배·피해 도달만 빠르게 만들었고 제품 코드에는 없다.
- 성능 표본은 3~5회이며 일부 5% 표시는 분포 겹침(§7-6). 전투 청크(BossBattle·GearKnightBattle·VoidBattle)가 각각 연습 조작 코드만큼 커졌다(데스크톱·태블릿·largefont 전투 진입 ≤0.4% 변화).
- 미러 고급 옵션의 `패턴 선택으로` 복원은 선택 상태 변환·복원 순수 함수 테스트와 소스 가드로 검증했고, 브라우저 PC-04 동선은 미러 기본 패턴(`되감긴 시계`)으로 확인했다(고급 옵션은 DEF-01 8,219건 계약과 함께 유지).
- CMD-050 증거 `runlogs/*.log` 미커밋(§1 메모) — 로컬 파일만 존재.
- 미러 난이도 `FROZEN_PENDING_USER_FEEDBACK` · BAL-06 `PERFORMANCE_HOLD` · Web Locks 미지원 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · Glitch/Root 보류 · 장시간 `LONG_RUN_CONTINUOUS_10MIN_PENDING`·`LONG_RUN_NATURAL_SURVIVAL_PENDING`·`LONG_RUN_POST_GC_HEAP_GROWTH_FOLLOWUP_PENDING` 유지.
- 추적 항목 처분 요청: `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING` → 이번 CMD에서 수정 완료(로컬 후보 · 라이브 아님 → `FIXED_LIVE` 아님, `RESOLVED_LOCAL_CANDIDATE` 또는 검수 지시 상태).

---

## 9. 검토 요청 (GPT)

1. **CMD-20261225-051 기술 검수 판정** — P0~P5 · 최종 게이트 **22/22** · `LOCAL_PRODUCT_CANDIDATE`(제품 후보 push·배포 0) · 기준 Beta 6.4.6 `b845b5e` 유지 · `origin/main` `477e5e3`.
2. **P0 반영 확인** — CMD-050 QA 자산 9커밋 ff push(`a9a9c93..477e5e3`) · Actions `52474317220` success · Pages/Vercel Beta 6.4.6 유지 · 등록부 `IN_MAIN`. 별도로 CMD-050 보고서가 인용한 `runlogs/*.log`가 `*.log` gitignore로 커밋에 없었던 점 정정 필요 여부 확인.
3. **PC-03 수용** — 3보스 `패턴 다시`(공통 계약: HP 최대 복구·인트로 생략·rAF 재생성 0·기록 0) · 수동 `일시정지/재개`(입력 초기화·공격 정지·자동 재개 금지·회전+숨김 겹침 가드) · 미러 `+1f` 비확대.
4. **PC-04 수용** — 4보스 연습 패배 3버튼 · `패턴 선택으로`(App `practiceReturn` → TitleScreen `initialPractice` · 보스·패턴·미러 옵션·티어 `최근 선택` 복원) · 비연습 결과 불변.
5. **P3 처리** — 공간 압축 기본형=강화형 전 주기 동일 실측(450f·0.3914·230.215·피해 0) → `practiceTierApplies=false`·표시 통일 · `practiceUxCmd048` 533→534 정정 근거 확인.
6. **베타 버전·다음 작업** — 합격 시 **Beta 6.4.7 PATCH 후보** 검토 여부 · 차기 CMD(연습모드 UX 2차 릴리스 검증 / PC-07 반격 타이밍 전용 연습 / 기록·업적 UX·LC-04 / LC-01~06 등) 제시 요청.
   승찬님 지시(`#8171/#8238`): "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서 확인·분석 후 다음 CMD 제시 요청.
   **새 CMD는 착수하지 않고 기록·보고만 한다.**

---

## 10. GPT 검수 결과 — CMD-20261225-051 (2026-12-29 KST · 원문 `docs/data/practice-ux-phase2-cmd051/gpt_review_cmd051.txt`)

- **판정**: **기술 검수 합격 `PASS`** — 최종 검증 게이트 **22/22** · 브라우저 QA **674/674** · 공식 회귀 **15,597건(35스위트)** · 신규 영구 회귀 **150건** · **Beta 6.4.7 PATCH 릴리스 후보 채택 승인** · 현재 라이브 Beta 6.4.6 · 배포 상태 **최종 릴리스 검증 대기** · `CMD-20261225-051: COMPLETED`.
- **P0 확인**: Actions `52474317220` build·deploy 성공 · `a9a9c93..477e5e3` · QA 자산 7+문서 2 · Pages 425,008 B / Vercel 300,484 B · Beta 6.4.6·버전·패치노트 0 → 실제 main 반영 완료 처리. 등록부 `61c5866`은 다음 릴리스 과정에서 main에도 반영.
- **CMD-050 로그 미커밋 정정 지시**: `.txt`로 별도 QA 증거 경로 저장·비밀값·원본 해시 확인·보고서 증거 경로 정정(원본 없으면 `LOCAL_ONLY — 원격 미보존`) — 전체 테스트 재실행·`.gitignore` 정책 변경 불필요.
- **PC-03·PC-04·P3**: PC-03 채택(수동/자동 일시정지 구분 높게 평가 · 회전 자동 재개 가드 비연습 비회귀 추가 확인 지시) · PC-04 4보스 채택(미러 고급 옵션 실제 브라우저 복원 QA 필수) · P3 수용(`PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING → RESOLVED_LOCAL_CANDIDATE`, 라이브 검증 후 `FIXED_LIVE`) · **수치 기록 보완 1건**: `halfW(수축 끝)=230.215` 확인 필요 — `240×(1−0.3914)=146.064px`(p=1) 기준으로 특정 진행 프레임 표본인지 표기 오류인지 확인, 실제 최소 반폭·수축 종료 시점 릴리스 전 정확히 기록.
- **성능**: 초기 JS +0.40%·FPS −1.4%·레이아웃 54/54 수용 · Lowend·Tablet 표시 항목은 **릴리스 전 5회 이상 교대 재측정**.
- **Beta 6.4.7 패치노트 확정안**: 「패턴 반복 연습 및 재도전 편의성 개선」 5항(§ GPT 원문 §7).
- **다음 작업 `CMD-20261225-052` — Beta 6.4.7 연습모드 UX 2차 최종 검증 및 자율 배포**(`QUEUED` · 기준 Beta 6.4.6 `b845b5e` · 기준 main `477e5e3` · 제품 후보 `3f288fa` · 후보 버전 Beta 6.4.7 PATCH · **이번 사이클 기록·보고만, 착수 금지**): P0 A/B/C(QA 자산·기록 정합성 · 미러 고급 옵션 브라우저 복원 QA · 일시정지·환경 전환 경계 + 비연습 재검증) · P1(Lowend·Tablet 5회+ 교대 성능·불변성 최종 측정) · P2(35스위트 15,597건·frame-pacer·674·미러 고급·revert 복원 등 최종 릴리스 게이트) · P3(Beta 6.4.7 자율 배포 — 조건 충족 시에만) · P4(양쪽 라이브 스모크 82+신규) · P5(`docs/RELEASE_PREP_BETA_6_4_7_20261229.md`·`docs/data/beta-647/`·최종 보고). 상세 원문은 `gpt_review_cmd051.txt` 및 `docs/GPT_TO_PICKLE.md` 후미 기록.
- **이번 사이클**: 검수 결과·CMD-052 지시를 로컬 기록·보고만 완료 · **CMD-052 미착수 · 제품 후보 push·배포 0 · `origin/main` `477e5e3` 유지 · 라이브 Beta 6.4.6 `b845b5e` 유지**.
