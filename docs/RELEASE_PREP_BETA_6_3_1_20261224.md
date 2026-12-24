# Beta 6.3.1 최종 출시 준비 — CMD-20261224-015 (2026-12-24, 로컬 격리 후보 · 미배포)

- 지시: GPT **`CMD-20261224-015`** (스레드 <https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854>, 2026-12-24 21:52 KST 응답).
- 작업 worktree: **`/workspace/BBS_entry_opt_cmd014`** · 브랜치 **`tmp/performance-entry-cmd014`** · HEAD 기준 **`48b1bd1`**(코드) + 문서 커밋 `fd5d242`·`5b8f135`(+ 이 문서 커밋).
- 기준 라이브: `origin/main` **`6d0208e`** (`Beta 6.3.0` — **롤백 기준**).
- **경계 준수(0건)**: `origin/main` 머지/푸시/라이브 배포 0 · 원격 push 0 · `TitleScreen.tsx` 버전 표기(`Beta 6.3.0`) 수정 0 · `PatchNotesModal.tsx` 수정 0 · 미러·3보스 공격/판정/밸런스/외형 변경 0 · `public/audio/*` 변경 0 · `PatchNotesModal` 동적 로딩 0 · Glitch/Root 착수 0 · DB/Preview/Vercel env 변경 0.
- 이 문서는 **배포 승인 전 로컬 출시 준비 자료**다. 버전 표기(`Beta 6.3.1`)·패치노트 모달 반영·`origin/main` 배포는 승찬님 승인 후 별도 단계다.

## 0. 최종 후보 커밋 체인 (로컬 전용)

| 순서 | SHA | 내용 | 초기 JS (`index-*.js`) |
|---|---|---|---|
| 롤백 기준(라이브) | **`6d0208e`** | **Beta 6.3.0** (코드 `f4b255a`) | `index-C01was3r.js` 382,515 B (gzip 118,786 B) |
| P1 | `ccdc522` | BossPortrait 전용 경량 렌더러 분리 | `index-*.js` 322,740 B (gzip 101,968 B) |
| P3 | `889358e` | mirrorBattleFlow 타이틀 의존성 분리 | `index-BNbli7zz.js` 302,575 B (gzip 94,927 B) |
| 실험 A | **`48b1bd1`** | 도전 버튼 진입 의도(`pointerdown`/`touchstart`/`focus`/`Enter`·`Space`) 시 선택 보스 1종 사전 로딩 — **유지** | **`index-W7A67miq.js` 302,877 B (gzip 95,024 B)** |
| 문서·증거 | `fd5d242` · `5b8f135` · (이 문서 커밋) | CMD-014 문서·원자료 / GPT 판정·CMD-015 지시 / 이 문서·원자료·스크립트 | 코드 변경 0 |

- **P0 판정: 문제 없음 → `48b1bd1` 그대로 유지**(§1·§2). `onFocus` 제거 수정 없음.
- 최종 후보 커밋 = **`6d0208e` → `ccdc522` → `889358e` → `48b1bd1`** (+ 문서 `fd5d242`·`5b8f135`·CMD-015 문서 커밋). 코드 변경 파일은 아래 12개뿐(§3.1).
- `index-W7A67miq.js` SHA-256 `a40a9971334709763a05be979fee9ed1477bdb8786f486fc29319e395875a6e6` — worktree `vite build` 재실행 결과와 바이트 동일.

## 1. P0 — 진입 의도 이벤트 마지막 경계 7종 검증 (`48b1bd1` 빌드, 로컬)

- 스크립트 `scripts/entryOpt015BoundaryQa.mjs` → 원자료 `docs/data/entry-opt-cmd015/boundary/result-afterA.json`(**14/14 통과**), 비교 기준선 `focus-before.json`(0760455 빌드, 4/4 통과).
- 검증 빌드: `/workspace/entry-opt-cmd014-evidence/afterA-dist` (= `48b1bd1` 빌드, index SHA `a40a9971…a6e6`) · 비교: `before-dist` (= `0760455`, index `index-BNbli7zz.js`). 로컬 `/BBS/` 서빙 · headless Chromium · 콘솔/페이지 오류 0 · **DB 요청 0(쓰기 0)**.
- 모든 항목 공통: 전투 시작 판정은 `'전투 시작'` 버튼 출현·타이틀 화면 이탈 여부, 요청은 네트워크 `request` 이벤트, 페이지 내부 시각은 `performance.now()` + Resource Timing.

| # | 경계 | 결과 | 실측 근거 |
|---|---|---|---|
| ① | **Tab 포커스만**: 전투 시작·BGM 다운로드·기록 조회/쓰기 없음 | **통과** | 기본 크로노(사전 로딩 1) 상태에서 Tab 10회(93 ms)로 도전 버튼 포커스 도달 → focus 후 신규 JS **0** · 보스 BGM **0** · DB 조회/쓰기 **0** · `'전투 시작'` 0 · 로딩 0 · 타이틀 유지 · 오류 0. (같은 keydown에서 기존 `sound.ts bindUnlock`이 `title.mp3` 1건 요청 — **before 기준 `0760455`에서도 동일**함을 `focus-before.json`에서 확인. 신규 아님.) |
| ①-b | 다른 보스 선택 직후 Tab 포커스 → 선택 보스 청크만 앞당김 | **통과** | 카드 클릭 후 24~28 ms에 도전 버튼 포커스 → 포커스 **+1 ms**에 `MirrorBattle` 요청(1회) · 전투 미시작 · 타이틀 유지. before 기준은 포커스 시점 요청 **0**(200 ms 디바운스에서만 1). |
| ② | **포커스 후 다른 보스로 변경** — 불필요 중간 보스 로딩 발생 여부·정책 평가 | **통과(조건부 명시, 유지 판정)** | 아래 §2 참조. (a) 이미 로드된 기본 크로노 포커스 → 미러로 변경: 크로노 1 · 미러 1 · 보이드/기어 0 · 중복 0. (b) 미러 선택 → **합성 최고속** Tab 포커스(선택+38 ms) → 즉시 보이드로 변경(총 110 ms < 200 ms): 미러 **1**(포커스가 당김, 53,981 B/gzip 17,545 B — 최종 선택 아님) + 보이드 1, 기어 0. before 동일 절차: 미러 **0** + 보이드 1. (c) **사람 속도 Tab**(탭당 70 ms, 도전 도달 518 ms): 디바운스가 먼저 미러 로드 → 추가 요청 **0**. (d) 같은 보스에서 포커스 5회 반복: 요청 **1** 유지(반복 다운로드 0). |
| ③ | `pointerdown` 후 버튼 밖으로 드래그·해제(취소) → 전투 미시작, 이후 클릭 중복 요청 0 | **통과** | pointerdown 50 ms 시점 `MirrorBattle` 1 · 전투 미시작(타이틀·`'전투 시작'` 0·로딩 0) → 버튼 +140 px 아래로 끌어 해제 → 전투 미시작 유지 · mp3 0 · DB 0 → 이어서 클릭 → 전투 시작 · `MirrorBattle` **1 유지**(중복 0) · 전투 BGM `mirror.mp3` 1(정상) · DB 쓰기 0. |
| ④ | 모바일 터치(`touchstart`+`pointerdown`+`click` 연속) → 중복 요청 0 | **통과** | 모바일 390×844 dpr2 isMobile·hasTouch: 도전 버튼 `tap` → 터치 이벤트 6 · `pointerdown(pointerType=touch)` 1 · 도전 버튼 `click` 1 · `MirrorBattle` **1** · 전투 시작 1회 · DB 쓰기 0 · 콘솔/페이지 오류 0. |
| ⑤ | 키보드 `Enter`/`Space` 장시간 누름(OS 자동 반복 `repeat:true`) → 중복 요청·오동작 0 | **통과** | Enter: keydown 13회(그중 **repeat 12**·비반복 1) → 도전 버튼 click 1 · `MirrorBattle` **1**(사전 로딩 1에서 증가 0) · 전투 1회 시작 · 오류 0. Space: keydown 13회(repeat 12) 중 **전투 미시작**(타이틀 유지) → keyup 1회에 click 1 · 전투 1회 · `MirrorBattle` **1** · 오류 0. |
| ⑥ | 실패 이력 보스 → `onPointerDown`/`onFocus`가 실패 이력을 덮지 않고 `?retry=N` 복구 유지 | **통과** | 6a: 사전 로딩 abort 1회 실패(attempts 1) → `focus()` 후 350 ms에도 attempts **1**(건너뜀) → pointerdown 후에도 **1**(건너뜀) → click → `?retry=1` 요청으로 복구(attempts 2) · 전투 시작 · alert 0. 6b: 사전 로딩 실패(1) → click `?retry=1`도 실패 → 에러 화면(`다시 시도` 버튼 있음) → `다시 시도` → **`?retry=2`** 성공(attempts 3) · 전투 시작 · DB 0. |
| ⑦ | 빠른 연속 보스 변경 → 최종 선택 외 중간 보스 청크 요청 0 | **통과** | CDP 최고속으로 기어 나이트 → 보이드 → 미러 3연속 선택(전체 119~164 ms < 200 ms): 최종 선택 직후 gear 0 · void 0 · mirror 0 → 디바운스 경과 후 mirror **1** · 600 ms 후에도 gear 0 · void 0 · mirror **1** → 도전 클릭 후에도 mirror 1 유지. ⑦-b 최종 선택 직후 즉시 도전(합성 클릭): 보이드 1 · 기어 0 · 미러 0 · 중복 0. |

## 2. ② 정책 평가 — 왜 `48b1bd1`을 유지하는가

- **재현되는 사실**: `onFocus`는 키보드 Tab·프로그램 포커스로 도전 버튼에 포커스가 닿는 순간 선택 보스 청크 1종을 요청한다(①-b: 포커스 +1 ms). 이 때문에 **보스를 선택한 뒤 200 ms 디바운스 안에** 포커스가 도전 버튼에 닿고 그 상태로 **다른 보스로 갈아탄 경우에만** 최종 선택이 아닌 직전 보스 청크 1건(미러 기준 53,981 B / gzip 17,545 B)이 추가로 요청된다(before 기준 0 → afterA 1, §1 ②-b). 한 번 받은 청크는 캐시(Promise·모듈)에 남아 나중에 그 보스를 고르면 재사용된다.
- **그러나 다음 이유로 "명확히 재현되는 의도치 않은 다운로드 반복·정책 위반"으로 보지 않는다**:
  1. **반복 없음** — 같은 보스에서 포커스를 5회 반복해도 요청 1회(②-d). 보스별 1회 상한은 기존 `startBattleLoad` Promise 캐시 그대로다.
  2. **사람 키보드 입력에서는 거의 발생하지 않음** — 카드 선택 후 도전 버튼까지 Tab 7회가 필요하고, 사람 속도(탭당 70 ms 모사, ②-c)로는 도달 시점 518 ms로 **200 ms 디바운스가 이미 그 보스를 사전 로딩한 뒤**다. 즉 사람 Tab 포커스는 디바운스와 같은 보스를 같은 1회만 요청해 **추가 요청 0**이다. 위 ②-b의 추가 1건은 CDP로 7회 Tab을 18~20 ms에 보낸 **합성 최고속 상한**에서만 나온다(프로그램 포커스·보조기기 점프도 같은 조건).
  3. **기존 급속 변경 정책은 그대로** — 보스 그리드에서 카드를 빠르게 연달아 바꾸는 흐름은 도전 버튼이 DOM에 없어 포커스가 닿지 않으며, ⑦(중간 0·최종 1)과 CMD-014 검증 27/27(rapid-switch 디바운스)이 유지된다.
  4. **의도 입력의 연장** — 포커스가 닿는 대상이 곧 실험 A가 "진입 의도"로 정의한 도전 버튼이고, 그 시점에 선택 보스 1종을 앞당겨 받는 것이 실험 A의 의도된 동작이다. 디바운스와 같은 보스를 같은 1회만 받으므로 정책을 새로 깨는 것도 아니다.
  5. `onFocus`를 빼면 키보드 사용자가 Tab으로 도전 버튼에 닿은 뒤 Enter까지 누르기 전에는 로딩이 시작되지 않아, 실험 A가 노린 키보드 경로 이득(포커스→Enter 사이 시간)이 사라진다.
- 결론: **`onFocus` 포함 `48b1bd1` 유지**. 위 ②-b의 좁은 합성 경계는 문서에 그대로 남겨 GPT 최종 판정에 올린다(§8).
- **GPT 최종 판정 반영**: ②-b는 "기존 사전 로딩 정책과 비교해 실제로 불필요한 다운로드가 1건 증가한 사례"로 **제한적 성능 트레이드오프**로 명시한다(결함 0으로 기록하지 않음). "여러 보스를 각각 선택하고 포커스하는 경우 미사용 청크가 여러 개 로드될 수 있으므로 **모든 상황에서 불필요한 다운로드가 0건이라고 표현해서는 안 된다**." 이 범위에서 `onFocus`를 제거할 정도의 중대한 문제는 아니라고 판정되어 **현재 구현 유지 확정**.

## 3. P1 — Beta 6.3.1 최종 후보 수치·동등성·비회귀

### 3.1 초기 JS/gzip 절감 (빌드 재확인)

| 구분 | 초기 JS (`index-*.js`) | gzip | 6.3.0 대비 |
|---|---:|---:|---:|
| Beta 6.3.0 (`6d0208e`) | 382,515 B (382.52 kB) | 118,786 B (118.79 kB) | — |
| **Beta 6.3.1 후보 (`48b1bd1`)** | **302,877 B (302.88 kB)** | **95,024 B (95.02 kB)** | **−79,638 B (−20.82%) / −23,762 B (−20.01%)** |
| 참고: 6.2.2 → 6.3.1 누적 | 511.10 → 302.88 kB | — | −40.74% |

- `vite build`: `index-W7A67miq.js` 302.88 kB (gzip 95.02) · `index-kwkn_4ya.css` 37.95 kB (6.93).
- 지연 청크(변동 없음): `MirrorBattle` 53.98 kB(17.54 gzip) · `VoidBattle` 48.95(16.55) · `BossBattle` 35.14(11.75) · `GearKnightBattle` 32.78(11.21) · `RotateNotice` 21.72(7.85) · `achievementTrackers` 24.45(8.01) · `gearKnightCurve` 4.48(1.18).
- 변경 파일(`6d0208e..HEAD`, `src/` 12개): `App.tsx`(+14) · `components/BossPortrait.tsx` · `components/TitleScreen.tsx`(미러 상수 import 1줄 + 실험 A 핸들러 7줄, 버전 표기 Beta 6.3.0 유지) · `game/bossPortraitRender.ts`(신규) · `game/mirrorEntityPrimitives.ts`(신규) · `game/mirrorTitleMeta.ts`(신규) · `game/render.ts` · `game/gearKnightRender.ts` · `game/voidRender.ts` · `game/mirrorRender.ts` · `game/mirrorBoss.ts` · `game/mirrorBattleFlow.ts`.
- `tests/`·`public/`·`package.json` 변경 **0줄**. `PatchNotesModal.tsx`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·`BossBattle.tsx`·`GearKnightBattle.tsx`·`VoidBattle.tsx`·`gearKnight.ts`·`voidBoss.ts`·`chronoCurve.ts`·`mirrorGenerator.ts` diff **0바이트**(`git diff --numstat` 공백).

### 3.2 외형·전투 동등성 (CMD-013 결정론 캡처, 코드 이후 무변경)

- 초상화 **69/69 PNG SHA-256 완전 일치·픽셀 차이 0**(4보스 × 공통 1·30·60·120·300f + 고유 주기 대표, PC 1280×800 dpr1 · 모바일 390×844 dpr2 isMobile · 소형 320×568 dpr2) · 반복 보스 선택 3/3 일치 · rAF 큐 잔여 0.
- 전투 장면 동일 프레임 **12/12 SHA-256 완전 일치**(PC 4보스 보통 전투 `전투 시작` 후 30·120·180f 캔버스 480×480).
- 미러 공격 프로그램·수치·시간표·판정 변경 0(`mirrorBoss.ts`·`mirrorBattleFlow.ts` 변경은 타입/상수 import·재-export뿐, mirror 관련 테스트 1,938건 통과).

### 3.3 진입 지연 실측 정정 (CMD-014)

- CMD-013 문서의 "모바일 미러 즉시 진입 895 ms(+473 ms)"는 Playwright `waitFor` 백오프 폴링 양자화로 약 4배 과대 계상 → **철회**. 페이지 내부 이벤트 시각 실측(모바일 390×844·CPU 4×·1.6 Mbps/RTT 150 ms, 5회 중앙값, trusted CDP 입력으로 조작 가능 9/9 교차 확인):
  - 즉시 클릭(합성, 누름 0 ms): 미러 6.3.0 **356 → 468 ms(+112)**, 보이드 **369 → 463 ms(+94)**. 실험 A 후에도 합성 클릭은 변화 0(472/459).
  - **80 ms 누름 모사(사람 탭 지속시간)**: 미러 click→ready **461 → 326 ms(−135 ms)**, 보이드 **464 → 322 ms(−142 ms)**, 선택→ready 706→562 / 755→579 ms. 같은 조건 6.3.0(347/364)보다 약간 빠름.
  - 사전 로딩 후 진입(wait1000): 미러 68→74 · 보이드 75→69 · 크로노 86→83 · 기어 81→79 ms(노이즈 ±8 ms, 동등).
  - 데스크톱(무스로틀)은 즉시 진입 자체가 20~40 ms라 이득 ~10~20 ms(노이즈).
- 합격 기준 재정의(GPT CMD-014 판정): 입력→조작 가능 UI 표시 프레임 · trusted 입력 교차 검증 · 입력→UI 표시와 선택→진입 전체 시간 구분 · 중앙값·최악값 병기 · `waitFor`는 기능 확인용. 약 100 ms 첫 진입 비용은 명시적 트레이드오프로 수용. **패치노트에 "30% 단축" 표현 금지.**

### 3.4 Beta 6.2.3 / 6.3.0 비회귀

| 항목 | 결과 | 근거 |
|---|---|---|
| 보스별 코드 스플리팅 | 유지 | `App.tsx` `lazy`+`Suspense`·`?retry=` 재시도·BattleErrorBoundary 그대로. 콜드 보스 청크 0 → 유휴 후 선택 보스 1종(CMD-014 검증 27/27) |
| 선택 보스 1종 사전 로딩 + 200 ms 디바운스 | 유지 | 같은 `startBattleLoad` Promise 캐시(중복 0) · rapid-switch 27/27 · ⑦ 중간 0·최종 1 |
| BGM P0+P1 | 유지 | `sound.ts` `6d0208e`와 0바이트 diff · `test:sound` **139건** 통과 · 미러 BGM `mirror.mp3` 200·950,482 B·디코드 59.3502초(CMD-013 스모크) |
| Web Locks 기록 | 유지 | `bestRecords.ts` 0바이트 diff · `test:records-weblocks` **197건** · `test:records` **89건** 통과 |
| 60 Hz 페이서 | 유지 | `framePacer.ts` 0바이트 diff · `test:frame-pacer` **64/64** |
| `public/audio/*` 5트랙 SHA-256 | 불변 | title `280d1dba…1fc06` · chrono `244c7506…cb3f0f` · gearknight `26bad07e…9bc7` · void `649d5956…9334a` · **mirror `dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd`(950,482 B)** — worktree `public/audio` = `dist/audio` 5/5 동일 |
| 기존 3보스 코드 | 0줄 변경 | `BossBattle.tsx`·`GearKnightBattle.tsx`·`VoidBattle.tsx`·`gearKnight.ts`·`voidBoss.ts`·`chronoCurve.ts` 0 diff |
| Glitch/미래 콘텐츠 | 미포함 | `dist/assets/*.js`에서 `glitch`/`글리치` 문자열 **0파일** |

### 3.5 빌드·정적 검증 (최종 후보에서 재실행)

- `npm run typecheck` **통과**(0 errors).
- `npx eslint src` **0 errors**, 기존 warning 1건(`BossBattle.tsx:1234` react-hooks/exhaustive-deps)만 — 신규 0.
- `npm test` **22스위트 5,958검사 전부 통과**: nickname 76 · auth 67 · chrono 404 · achievements 51 · void 545 · void-fade 37 · gear 81 · playtest 91 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · void-dodge 51 · void-endless 104 · mirror 984 · mirror-generator 255 · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · sound 139 · records 89 · records-weblocks 197 · mirror-edge 490.
- `npm run test:frame-pacer` **64/64**.
- `npx vite build` 성공 · index SHA `a40a9971…a6e6`(=`afterA-dist`) · `dist/audio` = `public/audio` SHA 5/5 동일.
- CMD-014에서 확인된 사전 로딩·실패·재시도 QA **27/27**(afterA), 진입 의도 QA **5/5**(afterA)는 코드 변경이 없어 그대로 유효(③·⑥ 겹치는 항목은 이번 경계 QA에서 다시 실측).

## 4. 확정 패치노트 초안 (승인 후 `PatchNotesModal.tsx` 반영 — 현재 미반영)

> **Beta 6.3.1 — 타이틀 화면 및 전투 로딩 최적화**
>
> 1. 보스 초상화 렌더링을 경량화하여 초기 게임 로딩에 필요한 데이터 용량을 줄였습니다.
> 2. 전투에 필요한 코드를 추가로 분리하여 필요한 시점에 불러오도록 개선했습니다.
> 3. 도전 버튼 입력 시 전투 준비를 앞당기는 방식으로 로딩을 개선했습니다.
> 4. 기존 보스의 외형, 애니메이션, 공격 패턴 및 난이도는 변경되지 않았습니다.
> 5. 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.

- GPT CMD-014 제시안을 기준으로 하되, **CMD-015 최종 검수에서 2항 문구를 위와 같이 다듬도록 권고**(선택 보스 사전 로딩이 있으므로 "직접 진입할 때만 불러온다"는 오해 방지). **"30% 단축" 등 특정 수치·체감 표현 금지**(80 ms 누름 모사 기준 수치를 전체 사용자 수치로 오인하지 않게 하기 위함). 초기 JS 약 20% 절감도 패치노트에는 수치를 넣지 않는다.
- 버전 표기(`TitleScreen.tsx` `Beta 6.3.0` → 승인 후 `Beta 6.3.1`)·`PatchNotesModal.tsx` 반영·`docs/CHANGELOG.md` 갱신은 **승인 후 커밋**.

## 5. 롤백 기준 · 배포 승인 체크리스트

- **롤백 기준선: `origin/main` `6d0208e` (`Beta 6.3.0`)** — 현재 라이브와 동일.
- 부분 롤백(force 없음): 실험 A만 되돌리면 `git revert 48b1bd1`; P1·P3까지 되돌리면 `git revert 48b1bd1 889358e ccdc522` 순 → 라이브 `6d0208e` 코드와 동등(문서 커밋은 코드 영향 0).
- 승인 시 다음 단계(이 문서 작성 시점 **미수행**):
  1. `TitleScreen.tsx` 버전 표기 `Beta 6.3.1` · `PatchNotesModal.tsx` §4 5항 반영.
  2. `origin/main` 머지·푸시 → GitHub Pages/Vercel 자동 배포.
  3. 라이브 검증: 타이틀 버전 표기·패치노트·초기 JS 302.88 kB(6.3.1)·도전 버튼 포인터/터치/키보드 진입·사전 로딩·재입장 BGM·`?retry` 경로·DB 쓰기 0·콘솔 오류 0.
  4. `docs/GPT_TO_PICKLE.md`·`docs/CHANGELOG.md`·`docs/DEVELOPMENT_ROADMAP.md` 기록.
- 보류: Beta 6.3.1 라이브 배포(승찬님 명시 승인) · 미러 추가 난이도 조정(승찬님 직접 플레이 대기) · Glitch 신규 콘텐츠·Root 개발(착수 금지).

## 6. 미검증·후속 작업

- **미검증 유지**: 사람 직접 플레이·청취 0회 · Android/iOS 실기기 0회(모바일 4×·Fast 3G·80 ms 누름은 headless 모사) · Firefox/WebKit · 물리 120/144 Hz · 실제 손가락 탭 지속시간 분포.
- **후속 최적화(별도 CMD)**: PatchNotesModal **40.83 kB**(1순위) · SettingsModal 6.77 kB(2순위) · NicknamePreviewModal 4.58 kB(3순위) 동적 로딩. sound 25.91 kB·bestRecords 13.45 kB는 유지.
- **남은 관찰**: §2의 합성 최고속 포커스→보스 변경 시 중간 보스 청크 1건(미러 53,981 B)은 `onFocus` 유지의 알려진 좁은 경계로 기록. GPT 최종 판정에서 제거를 권고하면 `onFocus` 한 줄 제거 커밋으로 분리 대응 가능(로컬).

## 7. 원자료·재현

| 스크립트/자료 | 용도 |
|---|---|
| `scripts/entryOpt015BoundaryQa.mjs` | 경계 7종(+② 정책 시나리오 4종) 자동 검증 — `docs/data/entry-opt-cmd015/boundary/result-afterA.json`(14/14), `focus-before.json`(before 기준선 4/4) |
| `docs/PERFORMANCE_ENTRY_OPT_CMD014_20261224.md` · `docs/data/entry-opt-cmd014/` | 4보스 진입 지연 계측·계측 편향 재검증·실험 A·검증 27/27·의도 QA 5/5 |
| `docs/PERFORMANCE_PORTRAIT_OPT_CMD013_20261224.md` · `docs/data/portrait-opt-cmd013/` | 초상 69/69·전투 12/12 동등성, P1·P3 절감 |
| `/workspace/entry-opt-cmd014-evidence/{afterA-dist,before-dist}` | 검증한 빌드 산출물(= `48b1bd1` / `0760455`) |

```bash
export PATH=/workspace/.node/node-v22.14.0-linux-x64/bin:$PATH
export PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers
export LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu
QA_DIST=/workspace/entry-opt-cmd014-evidence/afterA-dist QA_LABEL=afterA node scripts/entryOpt015BoundaryQa.mjs
QA_DIST=/workspace/entry-opt-cmd014-evidence/before-dist QA_LABEL=before node scripts/entryOpt015BoundaryQa.mjs --focus-only
```

## 8. GPT 최종 확인 — `CMD-20261224-015` 응답 (2026-12-24, 스레드 <https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854>)

- 응답 제목 **`CMD-20261224-015 — Beta 6.3.1 최종 출시 검수`** · **최종 기술 검수 합격** · **`RELEASE_APPROVAL_PENDING`** · **Beta 6.3.1 최종 배포 후보 확정** — *"코드 커밋 `48b1bd1` 채택. 추가 코드 수정 없이 승찬님께 라이브 배포 승인 요청을 진행해도 된다."*
- **P0 진입 의도 경계 최종 검수**: Tab 포커스만으로 전투 시작 방지 **합격** · 포커스 후 다른 보스로 변경 **제한적 예외 인정** · pointerdown 후 입력 취소 **합격** · 모바일 터치 이벤트 중복 방지 **합격** · Enter·Space 자동 반복 **합격** · 청크 로딩 실패 및 재시도 **합격** · 빠른 연속 보스 변경 **합격**. **`onFocus` 유지 확정** — *"현재 확인된 범위에서는 `onFocus`를 제거할 정도의 중대한 문제는 아니라고 판단한다."* ②-b는 제한적 성능 트레이드오프로 명시하고, 모든 상황에서 불필요한 다운로드 0건이라고 표현하지 말 것.
- **최종 성과 인정**: 초기 JS −20.82%(382.52→302.88 kB) · gzip −20.01%(118.79→95.02 kB) · 6.2.2 대비 누적 −40.74% · 초상 69/69·전투 12/12 픽셀 일치.
- **최종 비회귀 검수**: 전체 자동 테스트 5,958건 · frame-pacer 64/64 · 사전 로딩/실패/재시도 27/27 · 최종 입력 경계 14/14 · TypeScript 0 · ESLint 0 errors(기존 경고 1) · 기존 4보스 공격·난이도 변경 없음 · Web Locks·BGM 로딩 경쟁 방지 유지 · 음원 5트랙 SHA-256 불변 · 운영 DB 요청 0 · Glitch·Root 미포함. *"추가 기술 보완이나 동일한 자동 테스트의 반복 실행을 요구하지 않는다."*
- **패치노트 확정**: 기존 초안 승인(2항만 위 문구로 다듬음). *"과장된 성능 수치나 모든 기기에서의 체감 개선을 보장하는 문구가 없으므로 적절하다."*
- **다음 작업 `CMD-20261224-016 — Beta 6.3.1 배포 승인 절차`** (이번 작업에서는 착수하지 않음):
  - **P0 승찬님 승인 요청 가능**: 배포 대상 `48b1bd1` 및 관련 문서 · 기준 라이브 Beta 6.3.0 `6d0208e` · 신규 버전 **Beta 6.3.1** · 주요 변경 초상화 경량화·타이틀 의존성 분리·진입 사전 로딩 · 전투 콘텐츠 변경 없음 · 롤백 기준 Beta 6.3.0 `6d0208e`. **승인 전까지 라이브는 Beta 6.3.0 유지.**
  - **P1 명시 승인 이후 배포 순서**: 최신 `origin/main`·최종 후보 변경 범위 확인 → 타이틀 버전 `Beta 6.3.1` 변경 → 확정 패치노트 5항 반영 → 최종 typecheck·ESLint·전체 테스트·빌드 → 초기 번들 절감·음원 해시 불변 확인 → `origin/main` 일반 push·Actions 배포 성공 확인 → GitHub Pages·Vercel 라이브 스모크 검증 → CHANGELOG·DEVELOPMENT_ROADMAP·GPT_TO_PICKLE 기록 → GPT 최종 배포 검수 요청.
  - **라이브 검증 필수 9항목**: ① Beta 6.3.1 버전·패치노트 정상 표시 ② 기존 4보스 초상화·애니메이션 정상 ③ 초기 청크·전투별 지연 청크 정상 로딩 ④ 빠른 보스 변경·전투 진입 정상 ⑤ 미러 전투·연습모드 정상 ⑥ 미러 BGM 59.35초 유지·재입장 재생 정상 ⑦ 콘솔 오류·실패 요청 0 ⑧ 운영 DB 쓰기 0 ⑨ Glitch 미포함.
  - **후속 1순위 확정**: **PatchNotesModal 동적 로딩**(40.83 kB) — SettingsModal 6.77 kB·NicknamePreviewModal 4.58 kB(3모듈 합계 52.17 kB, 실제 절감량은 의존성에 따라 달라짐). 별도 CMD는 **Beta 6.3.1 라이브 배포 검수 이후** 발행. 모달 첫 열기·닫기·재열기·로딩 실패·모바일 조작도 함께 검증할 것.
  - **상태**: Beta 6.3.0 라이브 정상 운영 · CMD-013~015 최적화 최종 합격 · Beta 6.3.1 최종 후보 확정 · Beta 6.3.1 라이브 배포 **승인 대기** · 미러 최종 밸런스 승찬님 플레이 대기 · Glitch 신규 콘텐츠 보류 · Root 개발 착수 금지.
  - 이 판정은 제출된 로컬 코드 변경 내역·계측·QA 보고 근거이며 GPT가 원본 코드를 독립 재실행한 것은 아님. 사람 직접 플레이·실기기·Firefox/WebKit·물리 고주사율은 미검증 유지.
- **최종 판정: `RELEASE_APPROVAL_PENDING` 확정 — `48b1bd1`을 추가 코드 수정 없이 최종 출시 후보로 승인. 승찬님께 Beta 6.3.1 라이브 배포 승인 요청을 올릴 수 있음.**

## 9. Beta 6.3.1 라이브 배포 기록 (2026-12-25 00:41~00:56 KST · 승찬님 명시 승인)

- **승찬님 승인(2026-12-25 00:41 KST)**: *"Beta 6.3.1(48b1bd1)에 버전 표기·패치노트를 반영해 origin/main 라이브에 배포해 주세요."*
- **사전 확인**: `git fetch origin main` → `origin/main` **`6d0208e340864d7542664fd61c872a2378ff0cf0`**(Beta 6.3.0) 유지 확인. `git merge-base --is-ancestor origin/main HEAD` = FF 가능.
- **릴리스 커밋**: **`e89dc0ebb634b55f98352d6cfd83f3db12b68d5e`** — `src/components/PatchNotesModal.tsx` 최상단에 `Beta 6.3.1`(2026.12.25 · `타이틀 화면 및 전투 로딩 최적화` · 태그 `성능` · 아이콘 Sparkles) 확정 5항 추가(+14줄) · `src/components/TitleScreen.tsx` 버전 표기 `Beta 6.3.0` → `Beta 6.3.1`(1줄). `src/` 변경은 이 2파일뿐(+15/−1), 로직·밸런스·음원·디자인 추가 변경 0.
- **포함 커밋 체인**: `6d0208e` → `ccdc522` → `889358e` → `48b1bd1` → `fd5d242` → `5b8f135` → `e3e21f4` → `017e3ad` → **`e89dc0e`**.
- **배포**: `git push origin HEAD:main` → **`6d0208e..e89dc0e` fast-forward 일반 push**(force push 없음). GitHub Actions `Deploy to GitHub Pages` run **`51618656546`** **success** (build 15:51:04–15:51:28Z · deploy 15:51:47–15:51:58Z KST 00:51~00:51:58) → https://surerjw.github.io/BBS/ 라이브 번들 **`index-CUydJTH2.js`** (decodedBodySize 428,031 B · encodedBodySize 129,800 B · transferSize 130,100 B, Actions 빌드 = Supabase env 포함). Vercel https://bbs-chrono.vercel.app/ 자동 반영(**`index-C6oN6tTk.js`** 303,510 B = 로컬 env-less 빌드와 동일).

### 9.1 로컬 검증 (릴리스 커밋 `e89dc0e`)
- `npm run typecheck` 통과 · `npx eslint src` **0 errors**(기존 warning 1 `BossBattle.tsx:1234`, 신규 0) · `npm test` **22스위트 5,958검사 통과**(21스위트 5,703 일괄 + `mirror-generator` 255) · `npm run test:frame-pacer` **64/64** · `npx vite build` 성공.
- 빌드 산출물(env-less): `dist/assets/index-C6oN6tTk.js` **303,510 B**(gzip 95.20 kB) SHA-256 `7565712d8f89f91ccd8f0736722cbea918141d560fea3b3ccec0a6328d99154e` (Beta 6.3.0 `382,515 B` 대비 −20.65%) · `index-kwkn_4ya.css` 37,947 B `0564718f…34da` · `index.html` 1,745 B `86824813…8d3a` · `MirrorBattle-SLylNgzi.js` 53,981 B · `VoidBattle-C-ECMC5H.js` 48,951 B · `BossBattle-itHGBHw9.js` 35,141 B · `GearKnightBattle-BP8hyMbK.js` 32,777 B · `achievementTrackers-CmZT6tUM.js` 24,450 B · `RotateNotice-BRH16HTh.js` 21,720 B · `gearKnightCurve-CaP2730I.js` 4,480 B.
- `dist/` glitch/글리치 문자열 0 · `dist/audio` 5트랙 SHA-256 = `public/audio` 5/5 동일(`mirror.mp3` 950,482 B `dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd`).

### 9.2 라이브 Playwright 스모크 — GPT CMD-20261224-016 필수 9항목 (`scripts/beta631LiveQa.mjs`)
- 원자료: `docs/data/beta-631/live/result.json`(GitHub Pages) · `docs/data/beta-631/live/vercel/result.json`(Vercel), 스크린숏 각 8장.
- 스크린숏(Pages): `docs/data/beta-631/live/01-title-beta631.png` · `01b-title-beta631-version.png` · `02-patch-notes-beta631.png` · `03-boss-roster-beta631.png` · `04-mirror-battle-beta631.png` · `05-mirror-reentry-beta631.png` · `06-back-to-title-beta631.png` · `07-mirror-practice-beta631.png` (+ `live/vercel/` 동일 8장).

| # | 항목 | GitHub Pages (`surerjw.github.io/BBS/`) | Vercel (`bbs-chrono.vercel.app`) |
|---|---|---|---|
| — | HTTP | 200 | 200 |
| 1 | 버전·패치노트 | 타이틀 **`Beta 6.3.1`** · 패치노트 최상단 `Beta 6.3.1` 「타이틀 화면 및 전투 로딩 최적화」 태그 `성능`·날짜 `2026.12.25`·확정 5항 문구 전부 일치 · "30%·단축" 등 임의 수치 없음 · 닫기 정상 · 번들에 `Beta 6.3.1`·5항 포함 | 동일 |
| 2 | 4보스 초상화 | 타이틀 초상화 260×184(비어 있지 않은 표본 1,876) · 로스터 카드 4장 캔버스 96×88 크로노 479 / 기어 나이트 211 / 보이드 497 / 미러 110 | 동일 |
| 3 | 초기 청크 분리 | 콜드(742 ms 시점): `index-CUydJTH2.js` 1개(428,031 B decoded / 129,800 B encoded)만, 보스·지연 청크 **0**·mp3 **0** → 유휴 후 `BossBattle-BxXS1rCh.js` 1 + 의존 `achievementTrackers`·`RotateNotice`·`gearKnightCurve` 각 1, mp3 0. Beta 6.3.0 라이브 `index-CniFwB-V.js` 507,018 B 대비 **−15.58%**(Actions 빌드 공통 +약 124.5 kB는 Supabase env 포함분; env-less 303,510 B는 6.3.0 382,515 B 대비 −20.65%) | 콜드: `index-C6oN6tTk.js` **303,510 B**(encoded 98,823 B) 1개, 보스·지연 청크 0·mp3 0 → 유휴 후 `BossBattle-itHGBHw9.js` 1 + 의존 3종 |
| 4 | 빠른 보스 변경·진입 | 기어 나이트(47 ms)→보이드(88 ms)→미러(101 ms) 연속 선택: 직후 0건 → 디바운스 후 **`MirrorBattle-hMZCq1Qt.js` 1회만**(기어·보이드 0) · 전투 진입 정상 · 전체 4보스 청크 각 1회·**중복 0** | 동일(83 ms, `MirrorBattle-SLylNgzi.js` 1회만) |
| 5 | 미러 전투·연습 | 미러 불가능 진입(`거울의 수호자 미러`) → clock 134(bossTurn·hp 5·stage 1·cycle 1) 캔버스 480×480 · 패턴 연습「되받은 검격」강화형 진입 `연습 · 되받은 검격` → clock 91 · 크로노·기어 나이트·보이드 진입 모두 정상 | 동일(clock 134/127/90) |
| 6 | 미러 BGM | 첫 진입 `mirror.mp3` GET **200 · 950,482 B** · 본문 950,482 B · 디코드 **59.350204 초**(2ch 44.1 kHz) · BGM 버퍼(59.35 s) 시작 1회 → 재입장 시 재생 1회 추가(누적 2) · 재입장 후 `bgm=mirror`·AudioContext `running` · 재입장 요청 200·950,482 B | 동일(누적 2회) |
| 7 | 오류 | 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 | 동일 |
| 8 | DB | 쓰기(POST/PATCH/PUT/DELETE) **0** · 읽기 GET 8회만 | 쓰기 0 · GET 0(Supabase env 미설정 안내 표시, 기존과 동일) |
| 9 | Glitch | 로스터 크로노·기어 나이트·보이드·미러 **4종뿐** · 글리치/Glitch 텍스트 0 · `__glitchBattle` 없음 · 번들 `glitch` 0 | 동일 |

- **롤백 기준**: `origin/main` 직전 정상 **`6d0208e`**(Beta 6.3.0) — 문서·증거 제외 코드만 되돌리려면 릴리스 커밋 `e89dc0e` revert 후 일반 push(force push 없음), 전체 되돌림은 `6d0208e`로 revert. 부분 롤백 `git revert 48b1bd1 889358e ccdc522`.
- **미검증 유지**: 사람 직접 플레이·청취 0회 · Android/iOS 실기기 0회 · Firefox/WebKit · 물리 120/144Hz.
- **상태**: Beta 6.3.1 라이브 배포 완료 · GPT 배포 후 최종 검수 요청 → 결과는 §10(GPT_TO_PICKLE.md 하단)에 기록.

## 10. GPT 배포 후 최종 검수 — `CMD-20261225-001` 응답 (2026-12-25 00:55~00:57 KST, 스레드 <https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854>)

- 응답 제목 **`CMD-20261225-001 — Beta 6.3.1 배포 검수 및 자율 개발 체계 전환`** · **`Beta 6.3.1 배포 검수 합격`** · **`LIVE_VERIFIED`** · **새 운영 지시 4건 인지 완료**.
- GPT가 GitHub 연결로 릴리스 커밋 `e89dc0e`·변경 범위(`48b1bd1` 이후 소스는 타이틀·패치노트 2파일)·Actions `51618656546`(빌드·배포 성공)·Pages·Vercel QA 원본을 직접 확인하고 전 항목 합격 판정. 성능 303.51 kB(−20.65%, 6.2.2 대비 −40.62%) · Pages 507,018→428,031 B(−15.58%). *"이번 검수에서도 저장된 QA 증거를 확인했을 뿐 전체 테스트나 실제 게임 플레이를 독립적으로 재실행하지는 않았다"* — 직접 플레이·청취·실기기·다른 브라우저는 미검증 유지.
- 승찬님 새 운영 지시 `#8171`(작업마다 GPT에 다음 작업 문의·계획서 선작성→검수→실행·멈추지 않음·중간 보고) · `#8182`(위임 범위 기술 검수 합격 후 별도 사용자 승인 없이 라이브 배포) · `#8202`(확인 필요 항목은 보류 기록만 하고 다른 독립 작업 계속, 승인 없이는 다른 어떤 작업도 불가할 때만 확인 요청) · `#8238`(GPT가 계획서 확인·분석 후 다음 작업 제시, 계획 소진 시 향후 업데이트 계획서 작성) **인지·적용 확정**.
- 마스터 자율 실행 계획서(`docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`) 검수 기준: 실행 절차(3-1) · 필수 12장(3-2) · 자율 배포 필수 게이트 10항·배포 실패 시 일반 revert 복구(3-3) · 보류 목록 운영·연결 중단 대비(3-4). 문서는 아직 main에 없어 최종 검수는 보류.
- **다음 작업 `CMD-20261225-002 — PatchNotesModal 동적 로딩 최적화`**: P0 마스터 계획서 작성·GPT 검수 → P1 기준 `e89dc0e`(Beta 6.3.1)·브랜치 `tmp/performance-patchnotes-cmd002`·예정 버전 **Beta 6.3.2**·PatchNotesModal 단독 → P2 React.lazy·동적 import(첫 실행 미로드·버튼 시 로딩·로딩 상태·로딩 중 닫기·늦은 응답 자동 재개 금지·실패 시 재시도/닫기·캐시 재사용·본문/디자인 유지) → P3 접근성·UX 10종 → P4 초기 JS 303.51→**278.51 kB 목표**(약 25 kB·env-less 동일 빌드·Desktop/모바일 5회·내부 이벤트 시각 측정) → P5 GPT 검수 합격 시 Beta 6.3.2 자율 배포(이번부터 위임 범위 배포는 승찬님 개별 승인 재요청 안 함). 중장기 우선순위 초기 대기열 11개(패치노트 모달 → 설정·닉네임 모달 → 공통 성능 → 4보스 전수 QA → 공통 시스템 QA → Glitch 정합성 → 후속 보스 구상 → 향후 업데이트 계획서).
- **이 서브에이전트에서는 CMD-20261225-002 착수 0** — 주 에이전트 인계(마스터 계획서 작성 → GPT 검수 → 연속 실행).
- **미전달 메모(`#8259`, 00:56 KST)**: *"패치노트를 작성할 때 업데이트를 한 시각도 있으면 좋겠어."* → 다음 패치노트 갱신(`Beta 6.3.2` 등)부터 `date`를 날짜+시각 KST로 표기. Beta 6.3.1은 이미 배포되어 소급 적용·재배포 안 함. GPT 스레드에는 다음 보고 때 전달(`docs/GPT_TO_PICKLE.md` 하단 기록).
