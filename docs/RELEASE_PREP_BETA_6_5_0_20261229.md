# Beta 6.5.0 릴리스 준비 — 반격 타이밍 전용 연습 (CMD-20261225-055)

- 작성·실행: 피클(CLOCK TOWER 개발·QA 담당) · 2026-12-29 (Asia/Seoul)
- 작업 구분: **`CMD-20261225-055` — Beta 6.5.0 반격 타이밍 전용 연습 최종 검증 및 조건부 자율 배포** (`P0~P2 전 게이트 충족 → P3 자율 배포 → P4 양쪽 라이브 스모크 100/100 → P5 보고`)
- 기준 라이브: **Beta 6.4.7 `6c603ce`** · 배포 직전 `origin/main` **`32a66ac`** → 배포 후 **`1d2855d`**
- 격리 worktree: `/workspace/BBS_beta_650_release_cmd055` · 브랜치 **`tmp/beta-650-release-cmd055`** (`32a66ac` 위에 CMD-054 채택 코드 5커밋 cherry-pick → P0-A 별도 커밋 → 릴리스 커밋)
- 릴리스 커밋: **`1d2855d`** (`95c9f1c` → 패치노트 게시 시작 시각을 실제 게시 시각 `2026.12.29 20:51 KST`로 amend) · 타이틀 `Beta 6.5.0` · 패치노트 최상단 `Beta 6.5.0` 「반격 타이밍 전용 연습」·`콘텐츠 추가`·`GraduationCap`·확정 5항·기존 46항목 보존 **총 47항목**. **게임 로직 변경 0**(버전·패치노트 2파일만).
- 커밋 구성(7개): `0a035aa`·`b312228`·`3799d6d`·`39ab867`·`90869d8` (CMD-054 채택 코드 5커밋 cherry-pick, 각 원본과 동일 내용) → **`0e8f593`** (CMD-055 P0-A 키보드 포커스 접근성 + 영구 회귀 87건, 별도 커밋) → **`1d2855d`** (릴리스).
- 산출물: 본 문서 · `docs/data/beta-650/{precheck,perf,gate,live,release}/` · `docs/COUNTER_PRACTICE_IMPL_CMD054_20261229.md`·`docs/data/counter-practice-impl-cmd054/`(CMD-054 보고·검수·원자료 보존 반영) · `scripts/beta650{CounterVirtualQa,KeyboardFocusQa,CounterBrowserQa,CounterContract,GateTests,FocusPerf,NetworkQa,LiveQa}.mjs`·`scripts/beta650CounterContract.ts` · `tests/keyboardFocusCmd055.test.ts`(87건)

---

## 0. 한 장 요약

| 영역 | 결과 |
|---|---|
| **P0-A 키보드 포커스 접근성 (`KEYBOARD_FOCUS`)** | 반격 전용 연습 한정 최소 수정(커밋 **`0e8f593`**): ① 포커스된 버튼의 Space는 전역 가로채기를 양보해 버튼을 활성화(`isCounterPracticeButtonSpace`) ② `공격!` 버튼은 `onPointerDown` 유지 + 키보드 활성화 click(`detail 0`)만 `attackBoss`(`isCounterPracticeKeyboardClick`) ③ Canvas 포인터 입력 시 반격 전용에서 버튼 포커스 해제. 비연습·미러·전역 입력 변경 0. **영구 회귀 87/87** · **가상 rAF 307/307**(기존 301 계약, 포커스 2검사 승인 계약 갱신 + 신규 6) · **키보드 포커스 QA 127/127** · 실제 rAF 343/343 · 674/674. |
| **P0-B 低사양 성능 최종 재측정** | **6회 교대**: 타이틀 **−0.5%**(132.6→132.0ms) · 기존 패턴 연습 진입 **−0.9%**(522.3→517.5ms) · 전투 진입 −13.6% · FPS 유지 · 레이아웃 11/11 · flags 0. **집중 12회 교대**: 타이틀 **−4.9%**(133.5→127.0ms) · 패턴 연습 진입 **+1.0%/+5.5ms**(525.7→531.2ms, paired 중앙값 +9.3ms) — **CMD-054의 +6.5%/+33.5ms는 재현되지 않음**. **원인 분리**: 진입 중 네트워크 요청 집합 동일 · click→첫 rAF 0.6→0.1ms · 프레임 분포 동일(over33 31=31·over50 16=16) · longtask 6 vs 9(최대 63 vs 70ms) · DOM +5노드(195→200, details 1). **신규 반격 연습 진입 127.9ms**(중앙값) · FPS 58.8 · p95 16.8ms. |
| **P0-C 롤백 검증** | 릴리스·P0-A·코드 5커밋 **역순 revert** → `src public package.json tests index.html` `32a66ac` 대비 **0줄** · 깨끗한 적용(충돌 0). QA 문서·원자료·스크립트는 제품 커밋 밖이라 보존. |
| **P1 릴리스 편집** | `Beta 6.5.0` (MINOR) · 분류 `콘텐츠 추가` · 아이콘 `GraduationCap`(기존 `lucide-react` 0.446.0 지원 확인, 의존성 추가 0) · 확정 5항 원문 · 게시 시작 **`2026.12.29 20:51 KST`** · 기존 46항목 보존 **총 47항목** · 변경 파일 2개(`TitleScreen.tsx`·`PatchNotesModal.tsx`), 게임 로직 0. |
| **P2 공식 릴리스 게이트** | **33/33 PASS**(`release/gate.json`): 공식 **37스위트 15,985건 전부 rc=0**(기존 36스위트 15,898 + 신규 `keyboard-focus-cmd055` 87 · `mirror-generator` 255/197.6s) · frame-pacer **64/64** · typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120=기준 · build 성공 `index-DEuNESwI.js` 302,842 B · 순수 125 · 가상 307 · 포커스 127 · 실제 rAF 343 · 기존 브라우저 QA 674 · 미러 고급 옵션 125 · 환경·일시정지 경계 217 · 반격 소비 20 · 반격 경계 5 · 반격 UI 캐시 계약 40+34 · 음원 5 SHA 불변 · Glitch/Root 0 · DB 0 · **역순 revert 0줄**. |
| **P3 자율 배포** | `git push origin HEAD:main` **`32a66ac..1d2855d` 일반 fast-forward**(20:50:13–20:50:15 KST · force 0 · 태그 0) → Actions `Deploy to GitHub Pages` **run `52514399399` success**(created 20:50:17 · updated **20:51:30 KST**) → **Pages `index-C3pYXtoH.js` 427,364 B(`a9c35d4f…`) / Vercel `index-DEuNESwI.js` 302,842 B(`22aedd24…` = 로컬 env-less 빌드와 바이트 동일)** · 게시 시작 **`2026.12.29 20:51 KST`**. |
| **P4 라이브 스모크** | `scripts/beta650LiveQa.mjs` = 기존 Beta 6.4.7 **89체크 계약 보존** + PC-07 신규 **11항(90~100)** = **100체크**. **Pages 100/100 · Vercel 100/100 `ok:true`** · DB 쓰기 0(Pages GET 60 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 Pages 35장·Vercel 19장 → `docs/data/beta-650/live[/vercel]/`. |
| **미검증 유지** | 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 600초 단일 실제 rAF · 10분 자연 생존 · 실제 Supabase 쓰기 · 미러 밸런스 동결 · BAL-06 성능 보류 · Web Locks 미지원(`RISK_DISCLOSED`) · Glitch/Root 경계. |

---

## 1. P0-A — 키보드 포커스 접근성 (`KEYBOARD_FOCUS: PRE_RELEASE_CHECK_REQUIRED`)

### 1-1. 문제·수정(최소 · 반격 전용 한정 · 별도 커밋 `0e8f593`)
- **문제**: 전역 `window` keydown 핸들러가 Space를 항상 `preventDefault()`하고 반격으로 처리해, Tab으로 포커스한 `일시정지`·`다시 시작` 버튼에서 Space를 눌러도 버튼이 활성화되지 않고 공격만 발생했다(CMD-054 GPT 검수 지적). 또한 Canvas `pointerdown`의 `preventDefault`로 버튼 포커스가 남아, 버튼 클릭 뒤 Canvas를 눌러도 다음 Space가 버튼으로 가는 문제가 QA로 확인됐다.
- **수정(`src/game/counterPractice.ts` 순수 헬퍼 + 3보스 컴포넌트 소스 각 +13줄 · `src` +22/+39)**:
  - `isCounterPracticeButtonSpace(practiceCounterOnly, code, targetIsButton)` — 반격 전용 연습에서 Space의 대상이 버튼일 때만 전역 가로채기를 양보(비연습은 항상 false).
  - 3보스 keydown Space 분기: `target instanceof HTMLElement && target.closest('button')` → 양보 시 `preventDefault` 없이 return → 브라우저 기본 버튼 활성화(Space = keyup click, Enter = keydown click). 버튼이 아닌 전투 영역·Canvas·배경은 기존처럼 `preventDefault` + repeat 차단 + 반격 1회.
  - `공격!` 버튼: `onPointerDown` 공격 경로 유지 + `onClick`에서 `isCounterPracticeKeyboardClick(practiceCounterOnly, event.detail)`(키보드 활성화 click은 `detail === 0`, 포인터 click은 `detail ≥ 1`)일 때만 `attackBoss()` → 중복 소비 0.
  - Canvas `onPointerDown`: 반격 전용에서 `document.activeElement.blur()` → Canvas 클릭 뒤 포커스가 버튼에 남지 않아 다음 Space가 전투 영역 입력이 된다.
  - `다시 시작`·`일시정지/재개`·`연습 선택으로`·`타이틀로`·사운드 버튼은 기존 `onClick`이 네이티브 키보드 활성화(Space/Enter)를 그대로 받는다.
- **비변경**: `src/App.tsx` · `MirrorBattle.tsx` · `mirrorBoss.ts` · `mirrorBattleFlow.ts` · `mirrorRender.ts` · `mirrorGenerator.ts` · `counter.ts` · `sound.ts` 해시 불변 · 의존성 4/14 유지 · 전역 입력 시스템·미러·비연습 우선순위 변경 0 · 기존 실전 판정·중복 소비 테스트 완화 0.

### 1-2. 검증
- **영구 회귀 `tests/keyboardFocusCmd055.test.ts` — 87/87 PASS** (`npm run test:keyboard-focus-cmd055`, `npm test` 체인 편입 → 37번째 스위트): 헬퍼 결정표 · 3보스 소스 가드(양보 호출 1곳·`practiceCounterOnly` 단일 조건·repeat 차단 유지·공격! 버튼 onClick `detail 0` 1곳·기존 버튼 onClick 유지·Enter 분기/KEYS 불변·Canvas 포커스 해제) · 불변 파일 해시 8종 · 의존성 4/14 · 계약 결정표.
- **가상 rAF `precheck/virtual-qa.json` — 307/307 PASS** (기존 301 계약: 포커스 2검사를 승인 계약으로 갱신 + 보완 6 = 보스별 `일시정지 버튼 포커스+Space → 일시정지(반격 소비 0)` · `재개 버튼 포커스+Space → 재개` · `다시 시작 버튼 포커스+Space → 재시작(새 창 270·windowIndex 1·tick 0)` · `배경(버튼 아님) Space → 반격 1회`).
- **키보드 포커스 QA `precheck/keyboard-focus-qa.json` — 127/127 PASS** (3보스 각각, 가상 rAF): Tab 순환으로 모든 버튼(공격!·다시 시작·일시정지·연습 선택으로·타이틀로·사운드)에 실제 포커스 도달 + 순환 복귀 · Shift+Tab 역이동 · 전투 영역 Space 반격 1회 · 홀드 중 Space 소비 0(54→51 유지) · Canvas 포인터 입력 1회 + 포커스 해제 · 공격! 버튼 Space·Enter 반격 1회 + 포인터 click(`detail 1`) 중복 0 · 다시 시작 Space·Enter 재시작 · 일시정지 Space/Enter · 재개 Space/Enter · 연습 선택으로 Space·Enter 복귀(보스·토글 복원) · repeat 소비 0 · 같은 프레임 Space 2회 및 Space+공격! 동시 1회 소비 · 저장·DB 0.
- **실제 rAF 343/343**(크로노 114·기어 114·보이드 115) · **기존 브라우저 QA 674/674**(455+115+104) — P0-A 이후 릴리스 빌드에서 재실행, 실패 0(P0-A가 포인터·터치·탭 흐름을 깨지 않음 확인).

---

## 2. P0-B — 저사양 성능 최종 재확인 + 원인 분리

기준: Beta 6.4.7 `dist`(`/workspace/BBS_beta_647_release_cmd052/dist`, `index-APvVfEN7.js` 301,695 B) vs 최종 후보 `dist`(`index-DEuNESwI.js` 302,842 B · +1,147 B · +0.38%). 같은 세션 교대(회차마다 순서 반전).

### 2-1. Lowend 320×568 dpr2 CPU 6× — 6회 교대 (`perf/lowend.json`, `perf/summary.json`)

| 지표 | Beta 6.4.7 | Beta 6.5.0 | 변화 |
|---|---|---|---|
| 타이틀 조작 가능(중앙값) | 132.6 ms [93.1–146.3] | 132.0 ms [95.6–140.2] | **−0.5%** |
| 기존 패턴 연습 진입 | 522.3 ms [426.3–795.2] | 517.5 ms [481.0–574.0] | **−0.9%** |
| 연습 전투 진입 | 170.3 ms [144.6–191.4] | 147.2 ms [145.8–178.9] | −13.6% |
| 연습 선택 FPS / 전투 FPS | 58.33 / 55.7 | 58.33 / 56.0 | 0% / +0.6% |
| 레이아웃 | 11/11 | 11/11 | PASS |

flags 0 · DCL 57.1→57.8ms(+1.2%) · load 59.8→59.8ms(0%) · 5% 경고선 초과 항목 0.

### 2-2. Lowend 집중 교대 12회 + 원인 분리 (`perf/lowend-focus.json`, `scripts/beta650FocusPerf.mjs`)
- **타이틀 조작 가능**: 133.5 ms [102.1–152.4] → **127.0 ms** [96.0–134.7] — **−4.9%** · paired 중앙값 **−6.2 ms**.
- **기존 패턴 연습 진입**: 525.7 ms [458.7–687.3] → **531.2 ms** [442.8–661.4] — **+1.0% (+5.5 ms)** · paired 중앙값 **+9.3 ms** · p95 631.8→649.8 ms. CMD-054에서 12회 합산으로 관찰된 **+6.5%·+33.5 ms(514.5→548.0)는 재현되지 않음**(같은 회차 분포 폭 ±100ms, 6회 −0.9%·12회 +1.0% 모두 측정 변동 대역).
- **원인 분리**(`agg`):
  - **선택 UI 렌더링 비용**: click→첫 rAF 반응 **0.6 → 0.1 ms** · 진입 중 프레임 분포 동일(median 18 vs 17.5ms · over33 **31 = 31** · over50 **16 = 16**) · long task runsWithAny 6 vs 9(최대 63 vs 70ms) · 선택 화면 DOM **195 → 200 노드(+5: details 1·버튼 24→25)** — 선택 UI 렌더 비용 증가 근거 없음.
  - **지연 청크**: 진입 중 로드되는 자산 집합 **완전 동일**(`title.mp3`, BossBattle 청크, RotateNotice, 공용 청크(구 achievementTrackers → counterPractice), gearKnightCurve) · 패턴 연습 클릭으로 추가되는 요청은 양쪽 `title.mp3`뿐 · 전투 클릭 추가 요청 0. 공용 청크가 지연 로딩되는 시점·방식도 동일(load 이후 script 요청).
  - **결론**: CMD-054의 +6.5%는 선택 UI 렌더링 비용·지연 청크 지연 어느 쪽으로도 설명되지 않고, 오늘 같은 조건 재측정에서 −0.9%(6회)·+1.0%(12회, 절대 +5.5ms)로 측정 변동 범위. **재현 가능한 추가 악화 없음 → 리스크 기록하고 배포 진행.**

### 2-3. 신규 반격 전용 연습 성능 (`perf/counter/counter-practice-lowend.json`, 3회)
- 저사양 진입: 인트로 준비 **84.5 ms**(81.8–105.9) + 시작 클릭→첫 창 **44.2 ms**(43.4–45.9) = **127.9 ms**(127.7–150.1) 중앙값.
- 6초 실제 rAF: **FPS 58.0 / 58.84 / 59.17(중앙값 58.8)** · p95 **16.8 ms** · **50ms 초과 1회/6초** · 같은 세션 기존 패턴 연습 FPS 59.0 · p95 16.8 ms · 50ms 초과 0. (세션이 달라 CMD-054의 54.1 FPS와 직접 비교하지 않고 관찰값으로 기록)

### 2-4. 초기 JS·gzip·공유 청크·요청 시점 (`release/static.json`, `perf/network-assets.json`)
- 초기 `index`: **301,695 → 302,842 B(+1,147 B · +0.38%)** · gzip(zlib level 9) 89,729 → **90,009 B(+280 B)** · CSS 41,438 B 불변.
- **공용 지연 청크 별도 회계**: `achievementTrackers` 25,475 B → `counterPractice` 26,558 B (**+1,083 B**) — 초기 index에 포함되지 않고 load 이후 별도 `script` 요청(6.4.7도 같은 시점에 같은 방식으로 로드: base start 392ms vs cand 252ms는 loadEventEnd 세션 차이). 초기 실행 경로 신규 모듈 유입은 "기존과 동일한 지연 청크" 수준이며 초기 index 증가와는 구분됨.
- 보스/지연 청크: BossBattle 39,122→41,773(+2,651) · GearKnightBattle 37,176→39,740(+2,564) · VoidBattle 53,012→55,548(+2,536) · PatchNotesModal 52,452→53,723(+1,271) · **MirrorBattle 크기 55,487 B 동일·SHA 상이**(소스 파일 `MirrorBattle.tsx` 등 미러 모듈 무변경 — 청크 안에서는 import 참조 2곳의 해시 파일명만 변경: `./index-APvVfEN7.js`→`./index-DEuNESwI.js` · `./RotateNotice-Dx2s4u1x.js`→`./RotateNotice-BVytX9YG.js`. 해시 참조를 정규화하면 바이트 동일 — `release/mirror-chunk-normalized.json`) · RotateNotice 26,275 불변 · gearKnightCurve 4,480 불변.
- 요청 시점(`network-assets.json`): 타이틀 진입 시 `index`·CSS 후 load 직후 지연 청크(보스·공용·RotateNotice·curve) 요청, 패턴 연습 클릭 시 `title.mp3`만, 전투 시작 후 추가 자산 0 — 양쪽 동일.

---

## 3. P0-C — 롤백 검증 (`release/revert-check.json`)

- 임시 worktree(`1d2855d` detach)에서 `git revert --no-commit 1d2855d 0e8f593 90869d8 39ab867 3799d6d b312228 0a035aa` → 깨끗하게 적용(충돌 0).
- `git diff --cached 32a66ac -- src public package.json tests index.html` **0줄** — 배포 직전 정상 main과 제품·테스트 경로 완전 복원. QA 하네스·원자료·문서·스크립트(제품 커밋 밖) 보존 확인 후 임시 worktree 제거.

---

## 4. P1 — 릴리스 편집 (`1d2855d`)

- `TitleScreen.tsx`: `Beta 6.4.7` → **`Beta 6.5.0`** (1줄).
- `PatchNotesModal.tsx`: 최상단에 `Beta 6.5.0` 항목 추가 — 제목 `반격 타이밍 전용 연습` · 분류 `콘텐츠 추가` · 아이콘 `GraduationCap`(lucide-react 기존 의존성, 추가 의존성 0) · `2026.12.29 20:51 KST` · **확정 5항 원문 그대로**:
  1. 크로노, 기어 나이트, 보이드의 패턴 연습에 **반격 타이밍만 연습** 기능을 추가했습니다. 추가 연습 옵션에서 선택할 수 있습니다.
  2. 보스의 공격을 기다리지 않고 실제 전투와 동일한 판정 기준으로 정상 반격과 완벽한 반격을 반복해서 연습할 수 있습니다.
  3. 연습 중 다시 시작, 일시정지 및 재개, 연습 선택 화면 복귀 기능을 사용할 수 있습니다. 반격 결과가 표시된 후에는 새로운 반격 기회가 열립니다.
  4. 반격 전용 연습에는 기본형과 강화형의 차이가 없으며, 연습 결과는 최고 기록과 업적에 반영되지 않습니다.
  5. 기존 패턴 연습, 미러의 반격 연습, 일반·불가능·무한모드의 공격 패턴과 판정, 기존 음원 및 저장된 최고 기록은 그대로 유지됩니다.
- 기존 46항목 보존 **총 47항목** 확인 · 다른 기능·밸런스 변경 미포함(게임 로직 0, 변경 2파일).

---

## 5. P2 — 최종 릴리스 게이트 (`release/gate.json` **33/33** · `gate/runlogs/`)

| 검사 | 결과 |
|---|---|
| 공식 테스트 | **37스위트 15,985/15,985 전부 rc=0** (기존 36스위트 15,898 + 신규 `keyboard-focus-cmd055` 87 · `mirror-generator` 255/197.6s · 릴리스 커밋 코드) |
| frame-pacer | 64/64 |
| typecheck | 0 errors (`gate/runlogs/typecheck.txt`) |
| ESLint | `src` 0 errors(기존 warning 1) · 신규 0 · 전체 **120 problems = 기준선** (`eslint-src.txt`·`eslint-total.txt`) |
| Vite build | 성공 `index-DEuNESwI.js` **302,842 B** (`build.txt`) |
| 기존 브라우저 QA | **674/674** — qa 455 · controls 115 · defeat 104 (릴리스 트리 재실행) |
| 순수 반격 계약 | 125/125 |
| 가상 rAF | 307/307 (기존 301 계약 + 포커스 보완 6) |
| 키보드 포커스 | 127/127 |
| 실제 rAF | 343/343 (크로노 114 · 기어 114 · 보이드 115) |
| 미러 고급 옵션 복원 | 125/125 |
| 환경·일시정지 경계 | 217/217 |
| 반격 소비 QA | 20/20 (`QA_OTHER_BOSSES=gearknight,void,mirror` — Glitch 미출시 항목 N/A 유지) |
| 반격 경계 QA | 5/5 |
| 반격 UI 캐시 | `counter-transform-cache-cmd040` 40/40 · `counter-cache-byte-cmd043` 34/34 |
| 공격·판정 수치 | 변경 0 (`counter.ts`·MirrorBattle·mirror 모듈·sound.ts·App.tsx 해시 불변, 기존 테스트 기대값 수정 0) |
| 기존 기록·업적 | 변경 0 (기록/업적 경로 0줄 · 라이브 99 기록 오지급 0) |
| 음원 5트랙 | SHA-256 불변 (`static.json audio5.unchanged=true`) |
| Glitch·Root | 미포함 — 정적 문자열 스캔 `src public index.html` 히트 4건은 **전부 기존 주석**(`src/lib/bestRecords.ts` 1 · 3보스 `clear-input` 주석 3 "Mirror/Glitch 기존 clear-input 방식 재사용")뿐 · `dist` 스캔 0 · 미출시 기능 노출 0(보스 id·음원·UI·로직 없음) |
| 운영 DB | 요청·쓰기 0 (로컬 전부 abort · 라이브 Pages dbWrites 0/읽기 60 · Vercel 0) |
| 롤백 | 역순 revert → `32a66ac`과 0줄 |

---

## 6. P3 — 자율 배포

- `git fetch origin` → `origin/main` **`32a66ac`** 변동 0 · ancestor 검증 OK.
- `git push origin HEAD:main` **`32a66ac..1d2855d`** 일반 fast-forward — **20:50:13–20:50:15 KST** · force 0 · 태그 0.
- GitHub Actions: `Deploy to GitHub Pages` **run `52514399399`** — created 20:50:17 · updated **20:51:30 KST** · **success**.
- 라이브 반영: **Pages `index-C3pYXtoH.js` 427,364 B (`a9c35d4f…`, `Beta 6.5.0` 1회·`Beta 6.4.7` 0회)** / **Vercel `index-DEuNESwI.js` 302,842 B (`22aedd24…`) = 로컬 env-less 빌드와 바이트 동일**.
- 게시 시작 시각 **`2026.12.29 20:51 KST`** (패치노트 표기와 일치 · Actions 완료 20:51:30).

---

## 7. P4 — 양쪽 라이브 스모크 (`scripts/beta650LiveQa.mjs` = 기존 89 계약 + PC-07 신규 11 = **100**)

- **Pages 100/100 `ok:true`** · **Vercel 100/100 `ok:true`** · DB 쓰기 0(Pages GET 60 읽기만 / Vercel 0) · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 Pages 35장·Vercel 19장 → `docs/data/beta-650/live[/vercel]/live-qa.json`.
- 기존 89 계약은 Beta 6.4.7 기준 그대로(버전·패치노트 기대값만 6.5.0·5항·47항목·20:51 KST로 갱신) 통과.
- **PC-07 신규 11항(90~100)**:

| # | 검사 | 방법 | 결과 |
|---|---|---|---|
| 90 | 세 보스 반격 전용 연습 옵션 선택·진입 | 실제 rAF: 토글 aria-pressed false→true · 요약/시작 바 `반격 타이밍`·`기본형/강화형 미적용` · 인트로 문구 · 진입 창 1 | PASS ×3보스 |
| 91 | 첫 반격 창 timer 270 및 기존 게이지 | 실제 rAF: 진입 직후 245~270·window 1 · `counterTimer === cpTimer` · 창 안내 문구+공격! 버튼 · 480 캔버스 1·비어있지 않음 · 320ms 뒤 자연 감소 | PASS |
| 92 | 정상·완벽·미스 구분 | 실제 rAF 3보스: 완벽(문구·floats `완벽한 반격!`/`강타!`) → 정상(`유효타!`, 완벽 아님) → 미스(`타이밍을 놓쳤다 — 다시 시도합니다.`, `타이밍 놓침`) | PASS ×3보스 |
| 93 | 54활성 틱 결과 홀드 및 재개 | 실제 rAF(92와 동일 흐름): 완벽 56~66틱(7f 히트스톱+54) · 정상 50~58틱 · 미스 47~56틱 · 새 창 timer ≥250 | PASS ×3보스 |
| 94 | 중복 입력·키보드 repeat 소비 차단 | 실제 rAF: 같은 프레임 Space 2회 → 1회 소비(홀드 54·강타 1) · repeat keydown 소비 0 · 홀드 중 repeat+Space 소비 0 | PASS |
| 95 | 다시 시작·단일 rAF·중복 오디오 없음 | 실제 rAF: 같은 프레임 다시 시작 2회 클릭 → 창 1·timer 235~270·tick≤20 · 400ms tick 증가 정상 대역(단일 루프) · 캔버스 1 · AudioContext 생성 수 불변 | PASS |
| 96 | 일시정지·홀드 정지·탭/회전 보호 | 실제 rAF: 수동 정지 동결 · 숨김·복귀 유지 · 회전·세로 복귀 유지 · 계속하기 재개 · 회전 자동 정지→보이는 세로 자동 재개 · 홀드 중 정지 동결→재개 뒤 새 창 | PASS |
| 97 | 연습 선택 복귀 및 반격 전용 옵션 복원 | 실제 rAF: `연습 선택으로` → 요약 `선택한 패턴 · 크로노 · 반격 타이밍`·토글 aria-pressed true·보스 선택 유지·최근 선택 배지·전투 캔버스 0 | PASS |
| 98 | 모바일 320/390 및 키보드 포커스 계약 | 실제 rAF: 320·390에서 공격!·다시 시작·일시정지·연습 선택으로 44px+·화면 안·넘침 0. 키보드: 일시정지 포커스+Space → 일시정지(반격 소비 0) → Space 재개 · 다시 시작 포커스+Enter → 재시작 · 공격! 포커스+Space → 반격 1회 | PASS ×2 |
| 99 | 기록·업적 오지급 0·실제 공격 진행 0 | 실제 rAF: 시드 기록·업적 localStorage 값 완전 불변 · chrono bossHits 0·HP 5·탄환 0 · gear/void(92 측정) bossHits 0·HP 5·투척/탄환 0·playerTurn 유지 | PASS |
| 100 | 미러 기존 반격 전용 연습 및 고급 옵션 유지 | 실제 rAF: 미러 details 13버튼(2단계·4사이클·최종 폭주 포함) · `반격 타이밍만 연습` aria-pressed false→true·`켜짐`·요약 `미러 · 반격 타이밍` · 진입 후 `반격 타이밍 연습 — 금빛 구간에서 공격하세요.`·캔버스 1 | PASS |

- 경계값(121/122/54/53·270 만료·54 홀드·7f 히트스톱)은 결정론적 가상 rAF(`virtual-qa` 301 계약·343 실제 rAF 로컬 QA)로 검증, 라이브 90~100은 진입·자연 타이머·재시작·모바일·키보드 포커스를 실제 rAF로 검증.
- **하네스 메모(1차 Pages 실행 99/100 보존 기록)**: 1차 Pages 실행은 **99/100** — `live650_96_pauseHoldTabRotationProtection`의 `holdResumeOk`만 false. 원인은 제품이 아니라 하네스 기대값으로, `계속하기` 재개 직후 overlay를 `playerTurn`만으로 기대했으나 실제는 홀드 복귀(`overlay: transition`, pausedFrom 보존)였다. 검사 조건을 `holdResumed.overlay ∈ {"transition","playerTurn"} && reopened`로 정정(제품 변경 0) → 2차 실행 **100/100**. 1차 실행 원본 로그는 2차 실행이 같은 경로(`live/live-qa.json`)를 덮어써 별도 파일로 남아 있지 않고, 이 절과 §11에 경위·체크명·원인을 기록한다.
- 대표 스크린숏(`/workspace/BBS_beta_650_release_cmd055/` 기준):
  - `docs/data/beta-650/live/01-title-beta650.png`
  - `docs/data/beta-650/live/02-patch-notes-beta650.png`
  - `docs/data/beta-650/live/28-pc07-selection-beta650.png`
  - `docs/data/beta-650/live/29-pc07-first-window-beta650.png`
  - `docs/data/beta-650/live/30-pc07-perfect-hold-beta650.png`
  - `docs/data/beta-650/live/31-mobile-390-pc07-controls-beta650.png`
  - `docs/data/beta-650/live/32-mirror-counter-practice-beta650.png`

---

## 8. 롤백 기준·절차

- 롤백 기준: **Beta 6.4.7 `6c603ce`** · 정확한 배포 직전 비교 기준 **`32a66ac`**.
- 절차: `git revert --no-commit 1d2855d 0e8f593 90869d8 39ab867 3799d6d b312228 0a035aa` 역순 → `git diff --cached 32a66ac -- src public package.json tests index.html` **0줄** 확인 → 일반 fast-forward push. QA 하네스·원자료·문서·사용자 저장 데이터 보존(제품 커밋 밖).

---

## 9. 미검증·한계

- 사람 직접 플레이·청취 0 · Android/iOS 실기기 0 · Firefox/WebKit 0 · 하드웨어 GPU 0 · 물리 120/144Hz 0 · 600초 단일 실제 rAF 0 · 10분 자연 생존 미달.
- 성능 수치는 headless Chromium 1세션 표본(6·12·3회)이며 분포 폭이 크다(±100ms). 타이틀·연습 진입은 rAF 콜백 입도(1프레임≈16.7ms)와 환경 변동의 영향을 받는다.
- 라이브 90~100의 결과별 타이밍은 실제 rAF 관찰(허용 오차 대역), 정확한 틱 경계는 로컬 가상 rAF·실제 rAF 343 QA 근거.
- 미러 밸런스 `FROZEN_PENDING_USER_FEEDBACK` · BAL-06 `PERFORMANCE_HOLD` · Web Locks 미지원 다중 탭 유실 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING: MONITOR_NEXT_RELEASE` 유지 · Glitch/Root 보류 · 장시간 항목 유지.

---

## 10. GPT 검수 요청

1. **`CMD-20261225-055` 최종 배포 검수 판정** — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` 여부 · Beta 6.5.0 `1d2855d` · 게이트 33/33 · 37스위트 15,985 · Pages/Vercel 100/100 ×양쪽.
2. **P0-A 키보드 포커스 접근성** — 별도 커밋 `0e8f593` · 3보스 계약(양보 조건 `practiceCounterOnly` 단일 · 공격! 키보드 click `detail 0` · Canvas 포커스 해제) · 영구 회귀 87 · 가상 307 · 포커스 127 · 실패 0.
3. **P0-B 성능 판정** — 6회 −0.5%/−0.9% · 집중 12회 타이틀 −4.9%·연습 진입 +1.0%(+5.5ms) · 원인 분리(요청 동일·프레임 분포 동일·DOM +5·click→rAF 동일) → CMD-054의 +6.5%가 재현되지 않음을 어떻게 처분할지 · `LOWEND_PRACTICE_ENTRY_LATENCY_FOLLOWUP_PENDING` 최종 상태 · `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING` 유지.
4. **P0-C/P1/P2** — 역순 revert 0줄 · Beta 6.5.0 확정 5항·GraduationCap·47항목·20:51 KST · 초기 JS +1,147 B·공용 청크 +1,083 B 구분 · 캐시 계약 40+34.
5. **P4 라이브 스모크 100/100 ×양쪽** — 기존 89 보존·신규 11 수용.
6. **승찬님 지시(`#8171/#8238`)**: "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서(`docs/NEXT_UPDATE_PLAN_20261229.md`) 확인·분석 후 다음 CMD 제시 요청. **새 CMD는 착수하지 않고 기록·보고만 한다.**

---

## 11. GPT 최종 검수 결과

- **원문**: `docs/data/beta-650/release/gpt_review_cmd055.txt` (ChatGPT 스레드 "S3-B 구현 승인 (1)" `https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 2026-12-29 21:1x KST 수집 · 응답 7,686자 보존 · `docs/GPT_TO_PICKLE.md` 하단 기록)
- **판정**: **`LIVE_VERIFIED` PASS · `RELEASE_ACCEPTED` PASS · `CMD-20261225-055` COMPLETED** — "Beta 6.5.0 배포를 승인하며, CMD-20261225-055를 완료 처리한다." · "PC-07은 단순한 표시 개선이 아니라 크로노·기어 나이트·보이드에 신규 연습 콘텐츠를 추가한 작업이므로 Beta 6.4.7 → Beta 6.5.0 버전 상승이 적절하다." · 롤백 필요성 없음.
- **검수 확인 항목**: 릴리스 커밋 `1d2855d` · 배포 문서 커밋 `b69710b` · Actions `52514399399` Success · Actions `52516927369` Success(문서 커밋 — 2026-12-29 21:07:10 KST success 확인) · 버전 정책 MINOR 적합 · 패치노트 확정 5항·누적 47항목 · 운영 DB 쓰기 0건 · 음원 5트랙 SHA 불변 · Pages 100/100 · Vercel 100/100 · 자동 회귀 15,985/15,985 · 게이트 33/33.
- **P0~P4 세부 판정**: 전부 합격 — P0-A 키보드 포커스(`0e8f593` 승인: 버튼 포커스 Space 네이티브 활성화·키보드 공격 버튼·포인터/click 중복 반격 방지·캔버스 조작 시 버튼 포커스 해제·일시정지/재시작 오소비 0·비연습·미러 기존 입력 계약 유지 · 영구 87/87 · 포커스 127/127 · 가상 307/307 · 실제 343/343 · 674/674) · P0-B 저사양 성능(12회 집중: 타이틀 133.5→127.0ms 4.9% 개선 · 연습 진입 525.7→531.2ms +1.0%/+5.5ms — CMD-054의 +33.5ms 재현 안 됨 · "현재 측정 범위에서 재현 가능한 중대 회귀가 확인되지 않았다"로 정확히 기록, 요청 집합·프레임 분포 동일만으로 UI·청크 무영향 단정 금지 지적 수용 · 반격 전용 연습 58.8 FPS·p95 16.8ms 수용) · P0-C 7커밋 역순 revert 합격 · P1 릴리스 구성 합격 · P2 37스위트 15,985건 합격 · P3 일반 fast-forward·Actions 성공 합격 · P4 양쪽 100/100 합격. P4 신규 11항목(3보스 선택·진입 / 최초 270틱 창 / 정상·완벽·미스 / 54활성 틱 홀드 및 다음 창 / 중복·repeat 차단 / 재시작·단일 rAF / 오디오 중복 방지 / 일시정지·탭 숨김·회전 보호 / 연습 선택 복귀·옵션 복원 / 모바일·키보드 접근성 / 기록·업적 격리·미러 유지) 전부 승인 · 번들 +1,147 B 예산(+1,200 B) 충족 긍정 평가.
- **문서 정정 4건(GPT 지적 · 배포 취소 결함 아님 · 제품 재배포 불요)**: ① MirrorBattle "바이트 동일" 표현 → 크기 동일·SHA 상이, 소스 무변경과 청크 바이트 동일은 구분하고 공유 청크 참조 변경 여부를 정규화 diff로 확인(본 보고서 §2-4 정정 · `release/mirror-chunk-normalized.json`: 해시 참조 2곳 정규화 후 바이트 동일 확인) ② gzip 크기 → 원자료 기준 **90,009 B**로 통일(§2-4 정정, `release/static.json` 원본 값) ③ Glitch/Root 검사 → 정적 스캔 `hits=4`의 문자열 검출(전부 주석)과 실제 미출시 기능 노출 0 구분(§5 정정) ④ 최초 Pages 실행 99/100 결과 보존 + 이후 100/100 및 전환 홀드 상태를 고려한 단언 수정 근거 병기(§7 정정).
- **추적 항목 최종 처분**: `LOWEND_PRACTICE_ENTRY_LATENCY_FOLLOWUP_PENDING` → **`CLOSED_NOT_REPRODUCED`** · `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING` → **`MONITOR_NEXT_RELEASE`**(Beta 6.4.6부터의 누적 영향을 동일 세션에서 직접 비교하지 않았으므로 다음 제품 릴리스에서 한 번 더 관찰, 이를 이유로 동일 성능 테스트를 독립 CMD로 무한 반복하지 않음) · `PC-07` → `IMPLEMENTED_LIVE` · 반격 연습 키보드 포커스 결함 → `FIXED_LIVE` · 600초 단일 연속 QA → `INCOMPLETE_ENVIRONMENT_LIMIT` · 10분 자연 생존 → `PENDING` · Web Locks 미지원 다중 탭 유실 → `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 미러 최종 완료 → `FROZEN_PENDING_USER_FEEDBACK` · Glitch·Root → 기존 승인 대기 유지.
- **계획서**: `docs/NEXT_UPDATE_PLAN_20261229.md` 확인 — 승인 없이 진행 가능한 작업이 남아 있어 신규 업데이트 계획서 불필요, 기존 계획서 계속 사용.
- **다음 작업 `CMD-20261225-056` — 기록·업적 화면 사용성 감사 및 성장 확인 기능 통합 설계** (`PLANNING / QA_ONLY` · 기준 Beta 6.5.0 · 기준 릴리스 `1d2855d` · 확인된 문서 기준 `b69710b` · 실행 상태 **기록만·착수 대기** · worktree `/workspace/BBS_records_ux_audit_cmd056` · 브랜치 `tmp/records-ux-audit-cmd056` · 산출물 `docs/RECORDS_ACHIEVEMENTS_UX_AUDIT_CMD056_20261229.md` · `docs/data/records-ux-audit-cmd056/{current-contract.json,browser-audit.json,candidate-comparison.json,gate.json,shots/}` · P0 기존 기록·업적 시스템 계약 조사(`bestRecords.ts`·`achievements.ts`·`TitleScreen.tsx`·4보스 결과 화면·`StorageLimitNotice`·`formatReach`·구독/저장 상태 표시 · 4보스 일반 3난이도·불가능·무한, 연습은 미저장 별도 분류 · 비교 원칙: 생존 시간 길수록·클리어 시간 짧을수록·무한 도달 기존 계약·크로노 `reachVersion` 구분·획득 업적만 표시·이전 기록 없음=최초·읽기 실패/저장 보류를 기록 없음으로 오인 금지) · P1 실제 브라우저 사용성 감사(Desktop 1280×800·Mobile 320×568·390×844·Tablet 768×1024·큰 글꼴 20px · 데이터 조건 10종 · 미획득 히든 업적 비노출 유지) · P2 RC-01(보스별 기록·업적 통합 조회) · RC-02+LC-04(플레이 성장 확인: 신규 기록 이력 저장소 생성 금지, 실제 제출 전 스냅숏/기존 비교 결과만 사용, 추정 금지, 생존/클리어 우열 혼동·구/신 기준 도달 비교 금지) · RC-03(저장 상태·안내 일관성: 저장 완료/보류/메모리 보관/백업 확인 중/읽기 전용/저장 실패/Web Locks 미지원 안내 · 미저장인데 성공 문구 금지) · P3 후보 비교(A 기존 기록 영역 재구성·최소 확장 / B 별도 기록·업적 상세 모달 필요 시 지연 로딩 / F 현행 유지 — 모달 확정 전 동적 로딩 구현 금지) · P4 합격 기준 12항(스키마·저장 경로·Web Locks 정책 변경 없음 · 신규 기록 제출·업적 지급 없음 · 정상 조회 불필요 쓰기·락 증가 없음 · 손상 백업 보호 유지 · DB 0 · 제품 코드·버전·패치노트 변경 0 · 전체 15,985건 재실행 불요) · P5 산출물 · NEXT_UPDATE_PLAN·DEVELOPMENT_ROADMAP 진행 상태 갱신(이력 보존) · 제품 구현·원격 push·배포·버전 상승 금지 · 이후 순서: CMD-055 완료 → CMD-056 감사 → 채택 범위 구현 → LC-01·02·05 설계 → 사용자 피드백·환경 확대 QA → 계획서 갱신).
- **마지막 지시**: "피클은 CMD-055를 완료 처리하고 CMD-056을 다음 작업으로 기록한다. 이번 사이클에서는 신규 작업에 착수하지 않는다."
