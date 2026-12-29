# PC-07 크로노·기어 나이트·보이드 반격 타이밍 전용 연습 구현 및 검증 — CMD-20261225-054 (2026-12-29)

- 작성·실행: 피클(CLOCK TOWER 개발·QA 담당) · 2026-12-29 (Asia/Seoul)
- 작업 구분: **`LOCAL_PRODUCT_CANDIDATE`** — 로컬 구현·검증 후보 (구현 후보 **B** 확정) · **`origin/main` push·머지·배포 0** · 버전·패치노트 변경 **0**(`Beta 6.4.7` 유지, `Beta 6.5.0` 표기·패치노트 미작성) · 운영 DB 요청·쓰기 **0** · 음원 5트랙 SHA-256 불변 · Glitch/Root **0** · force push **0** · 다른 worktree 무수정
- 기준 라이브: **Beta 6.4.7 `6c603ce`** · 기준 `origin/main`: **`32a66ac`** (`git fetch origin` 1차 403/스킬 가드 → 재시도 1회 `rc=0` · 변동 0 · `32a66ac9bbb66dcf8a18d222ef6c1a1c50c3b89b`)
- 격리 worktree: **`/workspace/BBS_counter_practice_impl_cmd054`** · 브랜치 **`tmp/counter-practice-impl-cmd054`** (`32a66ac` 기준)
- 구현 커밋(로컬만, 5개): `a6af99f`(공통 모듈+modes+practiceUi+영구 테스트 301) → `847a370`(선택 화면) → `5f7e3a3`(크로노) → `b4b208b`(기어 나이트) → `7ba5452`(보이드) · QA 문서·원자료 커밋 별도
- 산출물: 본 문서 · **`docs/data/counter-practice-impl-cmd054/`** (`pure-contract.json`, `virtual-qa.json`, `browser-qa-{chrono,gearknight,void}.json`, `gate/`, `perf/`, `regression/`, `baseline/`, `shots/`) · 스크립트 `scripts/counterPracticeCmd054{Contract.ts,Lib.mjs,VirtualQa.mjs,BrowserQa.mjs,Perf.mjs,GateTests.mjs}` · `tests/counterPracticeCmd054.test.ts`(영구 회귀 301건)
- 작업 환경: Node 20.18.1 · Vite 7.3.7 · Playwright headless Chromium 131 · env-less 빌드(기준 재현 `index-APvVfEN7.js` **301,695 B** = Beta 6.4.7 Vercel 번들과 바이트 동일)

---

## 0. 결론 요약

| 영역 | 결과 |
|---|---|
| **P0 기준선·증거 고정** | `origin/main 32a66ac` 재확인 · 새 격리 worktree · Beta 6.4.7 env-less 빌드 재현(301,695 B) · CMD-053 보고서·원자료·하네스 보존 확인(cmd053 worktree clean `c5ccfab`, 4개 파일 SHA 기록) · CMD-053 순수 계약 79건·브라우저 관찰 63건 원자료를 `baseline/`에 선별 복사(원본 SHA 동일)하고 **수정 후 코드로 재계산한 값이 모두 일치**함을 확인(125/125). 브랜치 통째 병합 0. |
| **P1 공통 모듈** | 신규 **`src/game/counterPractice.ts`** — 순수 상태 기계(창 270·기존 `isPerfectTiming` 분류·창당 1회 소비·시간 초과 1회·54틱 홀드·일시정지/재개·새 창·재시작 정리·진입 조건). rAF/setInterval/setTimeout·저장/업적/DB 호출 0. |
| **P2 3보스 연결·선택 화면** | 변경 허용 8파일 중 **7파일 사용**(`counterPractice.ts`·`modes.ts`·`practiceUi.ts`·`TitleScreen.tsx`·`BossBattle.tsx`·`GearKnightBattle.tsx`·`VoidBattle.tsx`) — **`App.tsx`는 변경 불필요**(`practice:{...launch.practice}`가 `counterOnly`를 그대로 보존) · 미러 3파일·`counter.ts`·기록/업적/저장 모듈 0줄 · `src` +621/−43줄 |
| **P3 신규 영구 회귀·브라우저 QA** | 순수 계약 **125/125** · 영구 회귀 테스트 **301/301** · 결정론적 가상 rAF **301/301** · 실제 rAF **343/343**(크로노 114·기어 나이트 114·보이드 115) — 결과별(완벽·정상·미스) **각 5회 이상 반복**, 270틱 창·54활성틱 홀드(완벽 +7f 히트스톱 = 61틱) 정확 |
| **P4 비회귀** | 공식 **36스위트 15,898/15,898**(기존 35스위트 15,597 유지 + 신규 301) · frame-pacer **64/64** · 브라우저 674/674 · 미러 고급 옵션 복원 125/125 · 일시정지·환경 경계 217/217 · 기존 반격 소비 QA 20/20 · 경계 QA 5/5 · 기존 테스트 기대값·허용 오차 수정 **0** |
| **P5 성능·번들** | 초기 `index` **301,695 → 302,842 B(+1,147 B·+0.38%, gzip +283 B)** — 목표 ≤ +1,200 B 충족 · CSS 불변 41,438 B · MirrorBattle 불변 55,487 B · 저사양 타이틀 **악화 없음**(12회 129.4→127.8ms, 집중 12회 132.8→123.1ms, −7.3%) · Desktop title +1.5ms(+3.7%, 10회 합산) · Mobile·Tablet 회귀 없음 · 반격 전용 연습 진입 32.6ms(Desktop)/110.1ms(Mobile)/180.8ms(Lowend), 6초 FPS Desktop 60.2·Mobile 59.8·Lowend 54.1(기존 패턴 연습 Lowend 55.7과 동급) |
| **P6 공식 후보 게이트** | typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120 problems=기준선 · build 성공 · 음원 5 SHA 불변 · 실제 공격 수치·판정 변경 0 · 기록·업적 저장 경로 0 · Glitch/Root 0 · 운영 DB 0 · **전체 역순 revert → `32a66ac` 대비 `src public package.json tests index.html` 0줄** · push·배포 0 |
| **P7 버전 제안** | **Beta 6.5.0 (MINOR)** — 신규 콘텐츠(3보스 반격 타이밍 전용 연습). 패치노트 초안 §9. **배포 권한 없음 — 미배포.** |

### 0-1. 구현 커밋(로컬만)

| # | 커밋 | 내용 |
|---|---|---|
| 1 | `a6af99f` | `src/game/counterPractice.ts` 신규 · `modes.ts` `PracticeConfig.counterOnly?` · `practiceUi.ts` 반격 전용 라벨·티어 미적용·인트로·토글 문구 · `tests/counterPracticeCmd054.test.ts`(301) · `package.json` 테스트 스크립트 추가 |
| 2 | `847a370` | `TitleScreen.tsx` 3보스 `추가 연습 옵션 · {보스}`의 `반격 타이밍만 연습` 토글(단일 상태·`aria-pressed`) · 요약/시작 바 표시 · `launch.practice.counterOnly` 전달 · `연습 선택으로` 복원 · 보스 전환 시 초기화 |
| 3 | `5f7e3a3` | `BossBattle.tsx` 크로노 연결(전용 창 루프·결과 연출·`다시 시작`·일시정지/재개 transition 허용·`연습 선택으로`) |
| 4 | `b4b208b` | `GearKnightBattle.tsx` 기어 나이트 연결 |
| 5 | `7ba5452` | `VoidBattle.tsx` 보이드 연결(전용 루프에서 중력 0·엔진 진행 0) |

변경 파일(제품): `src/game/counterPractice.ts`(신규 +156) · `src/game/modes.ts`(+2) · `src/game/practiceUi.ts`(+27/−?) · `src/components/TitleScreen.tsx`(+49/−?) · `src/components/BossBattle.tsx`(+148) · `src/components/GearKnightBattle.tsx`(+137) · `src/components/VoidBattle.tsx`(+145) — 합 **621 insertions / 43 deletions**. `src/App.tsx`·`public/`·`index.html` 0줄, `package.json`은 테스트 스크립트 2곳만(`test` 체인 끝에 추가 + `test:counter-practice-cmd054` 신설). 의존성 추가 0(4 deps/14 devDeps 그대로).

---

## 1. P0 — 기준선·CMD-053 증거 고정

- `git fetch origin` 1차 `403` → 재시도 1회 `rc=0` · `origin/main = 32a66ac9bbb66dcf8a18d222ef6c1a1c50c3b89b` 변동 0.
- 기준 env-less 빌드 재현: `index-APvVfEN7.js` 301,695 B · `BossBattle-CB78PE8p.js` 39,122 · `GearKnightBattle-CTfWghXu.js` 37,176 · `VoidBattle-BzoGN66h.js` 53,012 · `MirrorBattle-CzQZUMt7.js` 55,487 · `RotateNotice-Dx2s4u1x.js` 26,275 · `achievementTrackers-DPQl7f-5.js` 25,475 · `gearKnightCurve-CaP2730I.js` 4,480 · `PatchNotesModal-GBq_3lLG.js` 52,452 · CSS 41,438 B — `docs/data/counter-practice-cmd053/bundle-baseline.json`과 동일.
- **CMD-053 보존 확인**: `/workspace/BBS_counter_practice_cmd053` clean(`c5ccfab`) · 무수정. 선별 복사한 기준선 원자료(원본과 SHA 일치):
  - `baseline/cmd053-p0-contract.json` `31b8b8be…`(79/79) · `baseline/cmd053-browser-probe.json` `3f0c5e15…`(63/63)
  - 원본 스크립트 SHA: `counterPracticeCmd053Contract.ts` `343be464…` · `counterPracticeCmd053Probe.mjs` `e84e77f3…` · 보고서 `b4d17a99…`
- **CMD-053 계약 재계산 일치**(`pure-contract.json`): 270 완벽 54..121(68)·정상 `1~53,122~270` · 300 완벽 60..135(76)·정상 `1~59,136~300` · `modeRules` 16조합 · 미러 `MIRROR_COUNTER{easy:300,normal:270,hard:270,impossible:270}`·`RESERVE 90` · 미러 창 길이표·반격 루프 전이·기록 정책·라벨 모두 기준선 JSON과 값 일치.

---

## 2. P1 — 공통 반격 연습 모듈 `src/game/counterPractice.ts` (후보 B)

### 2-1. API(순수 상태 기계 · 부수효과 없음)

| export | 역할 |
|---|---|
| `COUNTER_PRACTICE_WINDOW = COUNTER_WINDOW` | 270틱(기존 `COUNTER_WINDOW` 그대로 재사용) |
| `COUNTER_PRACTICE_HOLD = 54` | 결과 홀드 활성 게임 틱 |
| `isCounterPracticeEntry(isPractice, practice)` | **`isPractice && practice?.counterOnly === true`** — 유일한 진입 조건 |
| `createCounterPracticeState()` / `resetCounterPracticeState()` | 첫 창(270, windowIndex 1, paused false) 새 상태 — 시작·다시 시작·종료 정리 공용 |
| `pressCounterPractice(state)` | 창 열림 상태에서만 1회 소비 → `isPerfectTiming(timer, 270)`로 `perfect`/`normal` 분류, `phase:'hold'`, `hold:54`. 홀드·일시정지·이미 소비된 창은 `null`(상태 불변) |
| `stepCounterPractice(state)` | 활성 게임 틱 1회: 창 `timer-1`(0에서 `miss` 1회→홀드 54) · 홀드 `hold-1`(0에서 새 창 270 `reopen`) · 일시정지면 무변화 |
| `pauseCounterPractice(state)` / `resumeCounterPractice(state)` | 일시정지 중 step·press 모두 무시, 타이머·홀드 보존 후 재개 |
| `classifyCounterPracticeTimer(timer, window=270)` | 기존 `isPerfectTiming`만 사용 |
| `isCounterPracticeWindowOpen` · `counterPracticeSummary` | 입력 가능 여부·표시/QA 파생값 |

### 2-2. 계약(실전과 같은 판정 함수만 공유)

- 창: **생성 프레임 감소 없음**. `reopen`을 반환한 스텝의 새 상태는 `timer 270`, 다음 활성 틱에 269. 시작·다시 시작(핸들러에서 생성)도 창 값 270에서 첫 활성 틱이 269.
- 만료: `timer 1`에서 입력 가능(정상), 다음 활성 틱에 `timer 0` → **`miss` 이벤트 정확히 1회**(`result:'miss'`, `hold:54`) · 만료 상태에서 입력 불가.
- 완벽 구간: **270: 54..121(68틱)** · 정상: `1~53,122~270` · 300 경계는 기존 판정 함수 경계로만 검증(3보스 연습은 270 통일, 미러 쉬움 실전 300 불변).
- 결과 확정: `perfect`/`normal`/`miss` 중 하나만 · 창당 입력 1회 소비 · 홀드 중 입력 `null`.
- 홀드: **54개의 활성 게임 틱**. 컴포넌트 루프가 `!frozen`일 때만 step을 호출하므로 완벽의 기존 7f 히트스톱·일시정지·탭 숨김·회전 정지에서 함께 멈춘다(벽시계 타이머 없음). 연출 OFF면 히트스톱 0 → 완벽도 54활성틱.
- 모듈은 rAF/setInterval/setTimeout·window/document·저장/업적/DB를 만들거나 호출하지 않는다(소스 가드 + 단위 테스트).

---

## 3. P2 — 선택 화면·3보스 연결

### 3-1. 선택 화면(3보스 공통, `TitleScreen.tsx`)

- 타이틀 → `패턴 연습` → 크로노·기어 나이트·보이드 선택 시 **`추가 연습 옵션 · {보스}`**(접힌 details) 안에 **`반격 타이밍만 연습`** 토글 버튼(`aria-pressed={counterOnlyPractice}`, 단일 상태).
- 켜짐 표시: 선택 요약 `선택한 패턴 · {보스} · 반격 타이밍`, 패턴 회피 안내 숨김, 시작 바 `연습 시작 · {보스} · 반격 타이밍` + `기본형/강화형 미적용`, 시작 시 `practice: { pattern, tier, counterOnly: true }`(난이도 normal 고정, chrono 강화형이어도 반격 전용은 normal).
- **복원**: `연습 선택으로` → `App.returnToPracticeSelect`(기존 PC-04 경로, `{...launch.practice}`라 `counterOnly` 보존) → TitleScreen `useState(() => Boolean(initialPractice && initialPractice.bossId !== 'mirror' && initialPractice.practice.counterOnly))`로 토글·요약·최근 선택 티어 복원.
- 보스 전환·뒤로가기·패턴 연습 새 진입 시 토글 false 초기화. **미러 details·13버튼 구조·DEF-01 단일 선택 상태는 그대로**(미러 details가 소스에서 먼저 오도록 유지 — 기존 CMD-048 소스 가드 보존, 기존 테스트 무수정).
- 표시 문구(`practiceUi.ts`): `practicePrimaryLabel` → `반격 타이밍` · `practiceHeaderLabel` → `연습 · 반격 타이밍` · `practiceTierApplies` → `false` · 상태 라벨 `기본형(강화형과 동일)`/`강화형 미적용(기본형과 동일)` · `practiceTierNote` → `기본형/강화형 미적용` · `practiceIntroText` → `반격 타이밍 연습 — 270틱(4.5초) 창이 반복됩니다. 완벽 구간에서 공격하면 완벽한 반격!`
- `COUNTER_PRACTICE_TOGGLE_LABEL = '반격 타이밍만 연습'` 단일 출처.

### 3-2. 3보스 컴포넌트(얇은 연결, 진입 `isCounterPracticeEntry(isPractice, launch.practice)`)

- `stateRef.cp: CounterPracticeState`(초기 `createCounterPracticeState()`), `s.counterTimer = cp.timer` 미러링(기존 `drawCounterTiming` 그대로 사용).
- **창 루프**: 기존 rAF 루프에서 `practiceCounterOnly && !frozen && (overlay==='playerTurn' || 'transition')`일 때만 `stepCounterPractice` 1회 · `miss` → float `타이밍 놓침`+`sfx.miss()`+메시지 `타이밍을 놓쳤다 — 다시 시도합니다.` · `reopen` → overlay `playerTurn`·메시지 창 안내·`sfx.counterReady()`.
- **진입(연습 시작)**: 공격 창 없이 첫 창(270, overlay `playerTurn`, turn `player`, 메시지 `반격 타이밍 연습 — {보스 구간색} 구간에서 공격하세요.`, `sfx.counterReady()`). 창 안내 문구는 보스별 반격 게이지 색에 맞춘 표현: 크로노 **금빛** · 기어 나이트 **청록** · 보이드 **보랏빛**(CMD-053 P2 예시의 "금빛"을 세 보스 색에 맞게 구체화).
- **입력**: `attackBoss`에서 `pressCounterPractice(s.cp)` — null(홀드·중복·repeat 등)이면 반환. Space(repeat 무시)·캔버스 pointerdown·`공격!` 버튼 기존 경로 그대로. `preventDefault`로 포커스된 버튼의 Space 활성화와 중복 처리 없음.
- **결과 연출**(`playCounterPracticeHit`): 실전 `dealDamageToBoss`의 연출·SFX만 복사·재사용 — 완벽: `counterFlash`·(크로노)`counterSpin`·`addFreeze(7)`·`addFlash`·`addShake(10,3.6)`·`addWave`·`spawnBurst 46`·float `완벽한 반격!`+`강타!`·`sfx.perfectCounter()` / 정상: `addShake(6,2)`·`addWave`·`spawnBurst 30`·float `강타!`·`sfx.counterHit()`. 메시지 `완벽한 반격! 다음 반격 창이 열립니다.` / `유효타! 다음 반격 창이 열립니다.`. overlay `transition`(홀드). **보스 피해·bossHits·단계·승리/패배·업적 evaluate/grant·기록 saveRecord/submitRun 경로 없음**(소스 가드 + 브라우저 QA).
- **제어 행**: 반격 전용에서 `[다시 시작] [일시정지/재개] [연습 선택으로]` + `연습 · 기록 미저장`. 기존 패턴 연습은 `패턴 다시`·`일시정지/재개` 그대로(문구·동선 불변).
- **다시 시작**: 공통 모듈 `resetCounterPracticeState()` → 인트로 없이 새 창(270) 즉시 · 기존 리셋(HP 5·위치·무적·파티클/플로트·fx·tick·타이머 정리) 그대로 · `gameKey` 미변경(rAF 재사용).
- **일시정지/재개**: PC-03 수동 일시정지 계약 재사용(`paused` overlay·`clock.pause()`·`rotatedPauseRef` 미사용) + `pauseCounterPractice`/`resumeCounterPractice`. 크로노는 counter-only 홀드(`transition`)에서도 일시정지·탭 숨김·회전 자동 정지가 걸리도록 `pauseIfPlaying`·`togglePracticePause` 허용 overlay에 `transition` 추가(일반 모드에서는 `transition` overlay가 없어 동작 변화 0). 기어·보이드는 기존 허용 범위 그대로.
- **공격 진행 0**: 루프의 보스 턴 블록(`!practiceCounterOnly && overlay==='bossTurn'`), 일반 `counterTimer -= 1`/`counterHold` 경로 차단. 보이드는 추가로 `gravity = practiceCounterOnly ? {x:0,y:0} : voidPlayerGravity(...)`로 중력 0, 엔진은 빈 `createVoidEngine()` 유지(패턴 0).
- **미러**: 코드 0줄(해시 불변) — 결과적으로 4보스 모두 반격 타이밍 전용 연습 지원(미러는 기존 경로).

---

## 4. P3 — 3보스 반격 창·홀드 검증 결과

### 4-1. 순수 계약 `pure-contract.json` — **125/125 PASS**

- CMD-053 계약 재계산 + 기준선 JSON 값 대조(§1) + 모듈 계약: 270 만료 정확히 270틱 · 홀드 정확히 54틱 · reopen 프레임 270/다음 틱 269 · 121/54 완벽·122/53/270 정상 · 같은 창 재입력 null · 만료 press null · 일시정지 중 step 무시·press null·재개 보존 · reset · entry 6조합 · 7창 반복(완벽·정상·미스 혼합) 결과·홀드 전부 정확.

### 4-2. 영구 회귀 테스트 `tests/counterPracticeCmd054.test.ts` — **301/301 PASS**

- A 모듈 계약: 상수·초기 상태·270/300 경계 8값·전수 스캔(68/202·76/224)·생성 프레임/270 만료/미스 1회/54 홀드/reopen/5+ 반복·일시정지·재시작·entry·요약.
- B 표시 순수 함수: 3보스 반격 전용 라벨·헤더·티어 미적용·인트로·토글 라벨 + 기존 패턴/미러 표시·`modeRules` 16조합 불변.
- C 3보스 소스 가드: 진입 조건·공통 모듈 사용·연출 함수에 피해/단계/승리/기록/업적 0·press null 반환·실전 판정 유지·미진입 가드(chrono attackTimer·gear maintainPatterns·void stepVoid/중력 0)·모듈 내 rAF/타이머/저장/DB 0.
- D 선택 화면·경계: 토글/aria-pressed/복원/전달/초기화·App 복원 경로·`modes` 의미 불변·**불변 파일 해시 8개**(`counter.ts` `0a150528…`·`MirrorBattle.tsx` `14109b29…`·`mirrorBoss.ts` `72e75fb4…`·`mirrorBattleFlow.ts` `2e0e9927…`·`mirrorRender.ts` `f487e61c…`·`mirrorGenerator.ts` `9828cf3f…`·`mirrorTitleMeta.ts` `753084b2…`·`counterTextSpriteCache.ts` `0c02f97a…`)·의존성 4/14 유지·`practiceUi`/`TitleScreen`이 counter 모듈 정적 import 안 함.

### 4-3. 결정론적 가상 rAF `virtual-qa.json` — **301/301 PASS** (3보스 × 약 100검사)

가상 `requestAnimationFrame` 큐(`__vtStep(n)`)로 정확히 1틱씩 진행. 보스마다:

| 검사 | 결과(3보스 동일) |
|---|---|
| 선택 화면 토글 `aria-pressed=true`·요약 `… · 반격 타이밍`·회피 안내 숨김·`기본형/강화형 미적용`·인트로 문구 | PASS |
| 시작 직후(프레임 0) `playerTurn`·창 270(`cpPhase window`, windowIndex 1)·안내 문구·헤더 `연습 · 반격 타이밍`·상태 바·`공격!`·제어 3버튼 | PASS |
| 첫 활성 틱 269(생성 프레임 감소 없음) · reopen 뒤 다음 틱 269 | PASS |
| 경계: **122 정상 · 121 완벽 · 54 완벽 · 53 정상**(각각 perfect/normal 연출·문구·float) | PASS |
| 정상 홀드 정확히 **54틱** → 새 창 270(windowIndex +1) | PASS |
| 완벽: 7틱 히트스톱 동안 홀드 54 동결, 홀드 감소는 8번째 틱부터, **7+54=61틱** 뒤 reopen | PASS |
| 시간 초과: 정확히 **270틱**에 미스 1회 · float `타이밍 놓침`·메시지·홀드 중 입력 무시·미스 재발생 0·홀드 54틱 뒤 reopen | PASS |
| 같은 프레임 Space 2회 + `공격!` pointerdown + 캔버스 pointerdown → **1회만 소비**·강타 float 1개·windowIndex 1회 증가 | PASS |
| repeat keydown 무시 · 키를 누른 채 다음 창에 들어가도 자동 소비 0 | PASS |
| `일시정지` 버튼 포커스+Space → 공격만(일시정지 안 됨) · `다시 시작` 포커스+Space → 공격만(재시작 0) | PASS |
| 수동 일시정지(창 중): `paused`·타이머 동결·재개 뒤 이어서 감소 | PASS |
| 홀드 중 일시정지 가능·hold 동결·재개 유지 · 홀드 중 탭 숨김 자동 정지·복귀 자동 재개 0·남은 홀드 정확 | PASS |
| 다시 시작 20회(+더블클릭): 항상 새 창 270·틱 1·캔버스 1·rAF 1·AudioContext 추가 0 | PASS |
| 이동 가능(← 5틱 px 감소)·HP 5 유지 · 탄환/검격/구조물/보이드 엔진 진행 0·bossHits 0·승리/패배 0 | PASS |
| `연습 선택으로`: 보스 선택 유지·토글 `aria-pressed=true`·요약·480 캔버스 0·전투 루프 분리 → 재진입도 반격 전용(270) | PASS |
| `타이틀로`: 메인 타이틀·480 캔버스 0·루프 분리 | PASS |
| 토글 해제 → 기존 패턴 연습은 `bossTurn`·`counterTimer 0`·attackTimer 감소(반격 창 미진입) | PASS |
| 기록·업적 저장 쓰기 0 · DB 0 · pageerror/console error 0 | PASS |

### 4-4. 실제 rAF `browser-qa-{chrono,gearknight,void}.json` — **114+114+115 = 343/343 PASS**

Playwright headless Chromium 실제 rAF · 390×844 모바일 터치 · DB 차단. 3보스 동일 패턴:

| 검사 | 결과 |
|---|---|
| 진입(선택·인트로·첫 창·문구·상태 바·제어 3버튼+`공격!`) · 400ms 실측 타이머 감소 24틱(≈60Hz) | PASS |
| **완벽 5회**: 매회 `counterTimer=121`에서 Space → 완벽 문구·float 2종·reopen까지 **Δ 61틱**(7f 히트스톱+54활성틱) · 새 창 270 | 5/5 ×3보스 |
| **정상 5회**: `counterTimer 270·266`에서 Space → 정상 문구·`강타!`만 · **Δ 54틱** · 새 창 270 | 5/5 ×3보스 |
| **미스 5회**: 무입력 만료까지 벽시계 **4,494~4,498ms**(270틱=4.5초) → 미스 문구·float · **Δ 54틱** · 새 창 270 | 5/5 ×3보스 |
| 수동 일시정지 350ms 동결 · 수동 정지→탭 숨김/가로 회전/세로 복귀 유지 · 계속하기 재개 · 회전 자동 정지→숨김 중 세로 복귀 재개 0→수동 재개 · 정상 회전 복귀 자동 재개 | PASS |
| 홀드 중 즉시 일시정지(`overlay paused`, hold 동결)→재개→새 창 | PASS |
| 다시 시작 20회+더블클릭: 캔버스 1·AudioContext 추가 0·350ms tick 21(단일 루프)·직후 새 창(245~270, windowIndex 1) | PASS |
| 레이아웃 **320×568 · 390×844 · 768×1024 · 390 큰 글꼴 20px · 768 큰 글꼴 20px**: 제어 3버튼 각 **44×44px 이상**·가로 넘침 0·제어 버튼 아레나 비가림 | 5/5 |
| 화면 연출 OFF(별도 컨텍스트): 완벽 판정 유지·**freeze 0·shake 0·flash 0**·홀드 **Δ 54틱**(히트스톱 없음) | PASS |
| `연습 선택으로`(보스 유지·토글 pressed·최근 선택 배지)→재진입(반격 전용·창 270)→`타이틀로`→재진입(강화형도 반격 전용·`강화형 미적용(기본형과 동일)`) | PASS |
| 재진입 뒤에도 보스 공격·피해 0(void 엔진 tick 0·상태 idle·패턴 0) · 기록·업적 localStorage 불변·저장 쓰기 0 · DB 0 · pageerror/console error 0 | PASS |

- 대표 스크린숏 `docs/data/counter-practice-impl-cmd054/shots/` (24장): `chrono-01-selection-toggle.png`(선택 토글) · `chrono-02-counter-window.png`(270틱 창·게이지) · `chrono-04-miss-feedback.png` · `chrono-05-paused.png` · `*-06-mobile-320-controls.png` · `*-07-restored-selection.png` 등.

---

## 5. P4 — 기존 전투·연습 비회귀

| 검사 | 결과 |
|---|---|
| 공식 테스트 **36스위트 15,898건**(기존 35스위트 15,597 유지 + 신규 `counter-practice-cmd054` 301) | **15,898/15,898 PASS** (`gate/tests-summary.json`·`gate/runlogs/*.txt`) |
| frame-pacer | **64/64** |
| 기존 브라우저 QA 674(`practice-ux2-cmd051` qa 455·controls 115·defeat 104) 최종 빌드 재실행 | **674/674** (`regression/practice-ux2-cmd051-*.json`) |
| 미러 고급 옵션 복원(`beta647MirrorAdvancedQa`) | **125/125** |
| 일시정지·환경 경계 + 비연습 4보스×3모드(`beta647PauseBoundaryQa`) | **217/217** |
| 크로노 반격 단일 소비(`chronoCounterConsumeQa`, `QA_OTHER_BOSSES=gearknight,void,mirror`) | **20/20** (`regression/chrono-counter-consume/result.json`·txt) |
| 크로노 반격 경계(`chronoCounterBoundaryQa`) | **5/5** (`regression/chrono-counter-boundary/result.txt`) |
| `mirror-selection-cmd049`(DEF-01) · 기존 미러 테스트군 | 8,219/8,219 · 전부 PASS(위 36스위트) |
| 기존 테스트 기대값·허용 오차 수정 | **0건** (신규 스위트만 추가, TitleScreen은 미러 `<details>`를 소스 첫 번째로 유지해 CMD-048 가드 무수정) |
| 불변 파일 | `counter.ts`·`MirrorBattle.tsx`·`mirrorBoss.ts`·`mirrorBattleFlow.ts`·`mirrorRender.ts`·`mirrorGenerator.ts`·`mirrorTitleMeta.ts`·`counterTextSpriteCache.ts`·`App.tsx`·`PatchNotesModal*.tsx` 해시 동일 |
| 실제 공격 수치·판정 변경 | **0** — 공격·판정·스폰·난이도 코드 0줄, `isPerfectTiming`·`COUNTER_WINDOW`·`PERFECT_FROM/TO` 불변, CONTER 없음. 기어·보이드 실전 첫 프레임 269 동작 유지 |

---

## 6. P5 — 번들·성능

### 6-1. 번들(env-less build, `gate/static.json`)

| 자산 | Beta 6.4.7 기준 | 후보 | 증감 |
|---|---|---|---|
| **초기 `index-*.js`** | `index-APvVfEN7.js` 301,695 B (gzip 89,729) | **`index-TGOzZiIG.js` 302,842 B (gzip 90,012)** | **+1,147 B(+0.38%)·gzip +283 B** — 목표 ≤ +1,200 B 충족 |
| `index-*.css` | 41,438 B | 41,438 B | 0 |
| `MirrorBattle-*.js` | 55,487 B | 55,487 B | 0(미러 불변) |
| `RotateNotice-*.js` | 26,275 B | 26,275 B | 0 |
| `gearKnightCurve-*.js` | 4,480 B | 4,480 B | 0 |
| `PatchNotesModal-*.js` | 52,452 B | 52,452 B | 0 |
| 공용 지연 청크 `achievementTrackers→counterPractice` | 25,475 B | `counterPractice-DDSOCEI3.js` 26,465 B | +990 B(보스 청크와 함께만 로드, 초기 청크 밖) |
| `BossBattle-*.js` | 39,122 B | 41,553 B | +2,431 B |
| `GearKnightBattle-*.js` | 37,176 B | 39,520 B | +2,344 B |
| `VoidBattle-*.js` | 53,012 B | 55,328 B | +2,316 B |

- 초기 청크 유입 경로: `TitleScreen` 토글 details·문구·상태 분기(+1,147 B). `counterPractice.ts`는 공용 지연 청크에만 포함되어 **초기 index에 없음**(grep 0) · 전투 모듈 타이틀 정적 import 0 · 외부 의존성 0.
- 공용 지연 청크 이름이 `achievementTrackers` → `counterPractice`로 바뀐 것은 Rollup 공유 그룹 명명 변경(같은 그룹에 신규 모듈 합류, 크기 +990 B).

### 6-2. 성능(동일 세션 교대, 기준=Beta 6.4.7 `6c603ce` 빌드 · `perf/`·`perf-r2/`)

| 환경 | 표본 | 타이틀 조작 가능 | 패턴 연습 진입 | 전투(연습) 진입 | 연습 FPS | 전투 FPS | 레이아웃 |
|---|---|---|---|---|---|---|---|
| **Lowend 320×568 CPU 6×** | 6회 + 6회 = **12회** 교대 | 129.4 → **127.8ms(−1.2%)** | 514.5 → 548.0ms(+6.5%) | 166.2 → 167.2ms(+0.6%) | 58.3 → 58.3 | 56.0 → 56.3 | 11/11 |
| **Lowend 타이틀 집중**(`beta647TitleFocus`) | **12회** | 132.8 → **123.1ms(−7.3%)** | — | — | — | — | — |
| **Tablet 768×1024 dpr2** | 5회 | 41.8 → 38.8ms(−7.2%) | 124.0 → 122.7ms(−1.0%) | 97.8 → 98.1ms(+0.3%) | 60.0 → 60.0 | 60.0 → 60.0 | 11/11 |
| **Mobile 390×844 CPU 4×** | 5회 | 86.9 → 86.0ms(−1.0%) | 283.5 → 283.0ms(−0.2%) | 135.8 → 138.5ms(+2.0%) | 59.2 → 59.2 | 58.0 → 58.0 | 11/11 |
| **Desktop 1280×800 CPU 1×** | 5회 + 5회 = **10회** 교대 | 40.5 → 42.0ms(+3.7%·+1.5ms) | 55.7 → 52.9ms(−5.0%) | 82.3 → 81.3ms(−1.2%) | 60 → 60 | 60 → 59.3 | 10/10 |

- 1차 분석기(`beta646InitialLoadAnalyze`)는 5~6회 표본에서 desktop title +5.2%(+2.1ms)·lowend practiceEntry +10.4%·lowend 재측정 battleEntry +7.7%를 5% 기준으로 표시했으나, **추가 교대 측정을 합친 10~12회 표본에서는 각각 +3.7%·+6.5%·+0.6%로 잦아들었고 lowend 타이틀은 −1.2%/−7.3%로 오히려 빨라짐**. lowend practiceEntry는 후보가 +6.5%(+33.5ms, 514.5→548.0ms, 분포 겹침·첫 회 기준 outlier 포함)로 소폭 늘어 관찰 항목으로 기록.
- **6.4.6→6.4.7 누적 검토**: 6.4.6 lowend 타이틀 중앙값 112.7ms(CMD-052) → 6.4.7 130.9ms → 후보 127.8ms(12회)/123.1ms(집중 12회). 후보는 6.4.7 대비 추가 악화 0(−1.2~−7.3%), 6.4.6 대비로는 6.4.7에서 관측된 증가가 그대로 남아 있음. `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING`은 `MONITOR_NEXT_RELEASE` 유지(이번 후보는 그 증가를 키우지 않음).
- **반격 전용 연습 전용 측정**(`perf/counter-practice-{desktop,mobile,lowend}.json`, 3회): 진입(기본형 클릭→인트로→연습 시작→첫 창) Desktop 32.6ms · Mobile 110.1ms · Lowend 180.8ms(인트로 표시 20.2/71.8/120.2 + 시작 12.4/34.2/58.8). 창 반복 6초 프레임: Desktop 60.2 FPS(p95 16.7ms·>50ms 0) · Mobile 59.8(p95 16.8·>50ms 0/0/1) · Lowend 54.1(p95 33.3·>50ms 1~2) — 같은 환경 기존 패턴 연습 55.7(p95 33.3·>50ms 0)과 같은 대역(반격 전용 루프는 탄환·검격·중력·압축 연산 없이 아레나·보스 대기·플레이어·기존 게이지만 처리). Lowend CPU 6×에서 33ms대 프레임이 간헐적으로 나오는 것은 패턴 연습과 같은 경향.
- 사람 체감 영향은 미검증(자동 수치만).

---

## 7. P6 — 공식 후보 게이트 (`gate/static.json`·`gate/tests-summary.json`·`gate/runlogs/`)

| 항목 | 결과 |
|---|---|
| 기존 공식 테스트 | 35스위트 15,597/15,597 유지 |
| 신규 영구 테스트 | `counter-practice-cmd054` 301/301 |
| 전체 | **36스위트 15,898/15,898** · frame-pacer 64/64 |
| TypeScript | `tsc --noEmit -p tsconfig.app.json` rc=0 |
| ESLint | `eslint src` **0 errors·1 warning(기존 `BossBattle.tsx:1478` exhaustive-deps)** · `eslint .` 120 problems(110 errors·10 warnings) = 기준선 120 · 신규 파일 0 |
| Vite build | 성공 (위 번들 표) |
| 음원 5트랙 SHA-256 | `public`=`dist`=기준선과 동일 5/5 (`gate/static.json`) |
| 실제 공격 수치·판정 | 변경 0(§5) |
| 기록·업적 저장 경로 | 변경 0(`records.ts`·`achievements.ts`·`bestRecords.ts` diff 0) |
| Glitch·Root | 0 |
| 운영 DB | 요청·쓰기 0(모든 QA `**/rest/v1/**` abort·계수 0) |
| **롤백 검증** | `7ba5452`·`b4b208b`·`5f7e3a3`·`847a370`·`a6af99f` 역순 `git revert --no-commit` → `git diff --cached 32a66ac -- src public package.json tests index.html` **0줄**(QA 문서·스크립트 untracked 보존) |
| Push·배포 | **0** (로컬 브랜치 `tmp/counter-practice-impl-cmd054`만 · `origin/main 32a66ac`·라이브 Beta 6.4.7 `6c603ce` 유지) |

---

## 8. 미검증·한계·QA 하네스 메모

- 사람 직접 플레이·청취 0 · Android/iOS 실기기 0 · Firefox/WebKit 0 · 하드웨어 GPU 0 · 물리 120/144Hz 0 · 600초 단일 실제 rAF 0 · 10분 자연 생존 미달.
- 실제 rAF QA는 headless Chromium 131 1세션·1환경 표본이며 결과별 5회는 실시간으로 확인했다. 경계값(121/122/54/53·270 만료·54 홀드·7f 히트스톱)은 결정론적 가상 rAF로 1틱 단위 검증했다.
- 성능은 3~12회 표본(중앙값)이며 저사양 practiceEntry +6.5%(+33.5ms) 관찰, lowend 반격 전용 FPS 54.1은 같은 환경 패턴 연습 55.7과 같은 대역이나 6× 쓰로틀에서 33ms대 프레임이 관찰됨(사람 체감 미검증).
- `chronoCounterConsumeQa`는 기본 보스 목록에 이미 타이틀에 없는 `glitch`가 남아 있어 기본 실행 시 마지막 단계에서 locator 타임아웃이 난다(기존 스크립트 잔여 — 제품 회귀 아님). `QA_OTHER_BOSSES=gearknight,void,mirror`로 실행해 20/20 확인.
- 기존 스크립트는 산출물을 기존 경로(`docs/data/practice-ux-phase2-cmd051`·`docs/data/beta-647/precheck`)에 덮어쓰므로 실행 후 원본 산출물을 `git checkout`으로 복원했고, 새 실행 결과는 `docs/data/counter-practice-impl-cmd054/regression/`에 별도 보존했다.
- 미러 밸런스 `FROZEN_PENDING_USER_FEEDBACK` · BAL-06 `PERFORMANCE_HOLD` · Web Locks 미지원 다중 탭 유실 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · Glitch/Root 보류 · 장시간 항목 유지.

---

## 9. P7 — 버전 제안·패치노트 초안(미반영)

- **버전 제안: `Beta 6.5.0` (MINOR)** — 세 보스에 신규 전용 연습 방식(반격 타이밍 전용 연습)을 추가하는 신규 콘텐츠. 현재 라이브·타이틀·패치노트는 `Beta 6.4.7` 그대로, 이번 사이클에서 버전·패치노트 변경 0.
- **패치노트 초안**(배포 승인 시 실제 게시 시작 시각 `YYYY.MM.DD HH:MM KST`로 기입):
  - 「**Beta 6.5.0 · 반격 타이밍 전용 연습** · `YYYY.MM.DD HH:MM KST`」
  1. 크로노·기어 나이트·보이드 패턴 연습에 **반격 타이밍만 연습** 추가 — 추가 연습 옵션에서 켜면 공격 패턴 없이 270틱(4.5초) 반격 창이 반복됩니다.
  2. 반격 창은 실전과 같은 판정 함수를 사용하며 완벽 구간은 진행 55~80%입니다. 결과(완벽·정상·시간 초과)를 54틱 보여 준 뒤 다음 창이 열립니다.
  3. 반격 전용 연습 제어: 다시 시작·일시정지/재개·연습 선택으로(보스와 선택 복원)·타이틀로.
  4. 기본형/강화형은 반격 전용 연습에 적용되지 않으며 기록·업적·통계에 저장되지 않습니다.
  5. 기존 패턴 연습·미러 반격 연습·일반/불가능/무한 전투·공격 패턴·판정·음원·저장 기록은 변경하지 않았습니다.

---

## 10. 재현 명령

```bash
cd /workspace/BBS_counter_practice_impl_cmd054
export PATH=/workspace/tools/node20/bin:$PATH
export PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers
export LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu
npm run build && npm run typecheck && npx eslint src
# 순수 계약 125
./node_modules/.bin/esbuild scripts/counterPracticeCmd054Contract.ts --bundle --platform=node --format=esm --outfile=.tmp-test/counterPracticeCmd054Contract.mjs --log-level=error && node .tmp-test/counterPracticeCmd054Contract.mjs
# 공식 36스위트 + frame-pacer (mirror-generator 분리)
node scripts/counterPracticeCmd054GateTests.mjs --exclude mirror-generator
node scripts/counterPracticeCmd054GateTests.mjs --only mirror-generator --append
# 가상 rAF 301 · 실제 rAF 343(보스별)
node scripts/counterPracticeCmd054VirtualQa.mjs
node scripts/counterPracticeCmd054BrowserQa.mjs --boss chrono --port 5181
node scripts/counterPracticeCmd054BrowserQa.mjs --boss gearknight --port 5183
node scripts/counterPracticeCmd054BrowserQa.mjs --boss void --port 5184
# 성능(기준 Beta 6.4.7 빌드 교대)
BASE_DIST=/workspace/BBS_beta_647_release_cmd052/dist node scripts/beta646InitialLoadQa.mjs --env lowend --runs 6 --out docs/data/counter-practice-impl-cmd054/perf
node scripts/beta646InitialLoadAnalyze.mjs --dir docs/data/counter-practice-impl-cmd054/perf
node scripts/counterPracticeCmd054Perf.mjs --env lowend --runs 3 --out docs/data/counter-practice-impl-cmd054/perf
```

---

## 11. 검토 요청 (GPT)

1. **`CMD-20261225-054` 기술 검수 판정** — P0~P7 · 후보 B 구현 · 구현 커밋 5개(`a6af99f`·`847a370`·`5f7e3a3`·`b4b208b`·`7ba5452`) · 게이트(36스위트 15,898·frame-pacer 64·typecheck 0·ESLint 기준선 120·build) · `origin/main 32a66ac`·라이브 Beta 6.4.7 `6c603ce` 유지 · push·배포 0.
2. **초기 번들 +1,147 B(+0.38%) 목표 충족** 및 공용 지연 청크 재명명(`achievementTrackers`→`counterPractice`, +990 B·초기 청크 밖) 수용 여부.
3. **성능**: lowend 타이틀 악화 없음(12회 −1.2%·집중 12회 −7.3%), desktop title +1.5ms(+3.7%, 10회)·lowend practiceEntry +6.5%(+33.5ms) 관찰 기록, 반격 전용 연습 Lowend 54.1 FPS(패턴 연습 55.7 동급) 수용/추가 조치 여부.
4. **QA 요약 수용**: 순수 125 · 영구 301 · 가상 rAF 301 · 실제 rAF 343(완벽/정상/미스 각 5회×3보스, Δ61/54/54틱, 미스 4.5초) · 비회귀 674/125/217/20/5 · 역순 revert 0줄.
5. **버전 방향**: `Beta 6.5.0` (MINOR) 채택 및 패치노트 초안(§9) 검토 · 다음 단계(최종 릴리스 검증 CMD 등) 제시.
6. **승찬님 지시(`#8171/#8238`)**: "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서(`docs/NEXT_UPDATE_PLAN_20261229.md`) 확인·분석 후 다음 작업 제시 요청. **새 CMD는 착수하지 않고 기록·보고만 한다.**
