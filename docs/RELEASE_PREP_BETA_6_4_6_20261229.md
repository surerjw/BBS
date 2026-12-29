# Beta 6.4.6 릴리스 준비 — 패턴 연습 화면 및 이용 편의성 개선 (CMD-20261225-049)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-29 (Asia/Seoul)
- 지시: GPT **`CMD-20261225-049`** (`docs/GPT_TO_PICKLE.md` 하단 · 원문 `docs/data/practice-ux-cmd048/gpt_review_cmd048.txt` §6) · 승찬님 자율 운영·라이브 배포 위임 지시(`#8171`·`#8182`·`#8202`·`#8238`·`#8259` · `memory/AUTONOMY.md` CLOCK TOWER 예외)
- 기준 라이브: **Beta 6.4.5 `44132bb`** · 기준 `origin/main`: **`21c7c73`** (`git fetch origin` 첫 403 → 재시도 1회 rc=0 · 변동 0 · push 직전 재확인 동일)
- 작업 격리: worktree **`/workspace/BBS_beta_646_release_cmd049`** · 브랜치 **`tmp/beta-646-release-cmd049`** (기존 worktree 무수정)
- 버전: **`Beta 6.4.6`** (PATCH) · 게시 시작 시각 **`2026.12.29 15:48 KST`** (`#8259` `YYYY.MM.DD HH:MM KST` · 패치노트 최상단 = 릴리스 커밋 `b845b5e` 작성 시각 15:47:43)
- 상태: **배포 완료 `b845b5e`** (일반 fast-forward push 15:59:31–15:59:34 KST · Actions `Deploy to GitHub Pages` **run `52468900402` success** · deploy 완료 **16:00:22 KST**) · **양쪽 라이브 스모크 82/82 × Pages·Vercel 통과** · **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** (2026-12-29 16:2x KST · §9 · 원문 `docs/data/beta-646/release/gpt_review_cmd049.txt`) · **현재 정상 라이브 기준선 Beta 6.4.6 `b845b5e`**

---

## 0. 한 장 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0 문구 보완** | 기어 나이트 강화형 투척 안내를 GPT 권장 문구로 정정(공격 코드 0) · 보이드 강화 안내를 **공통 강화 설정(탄환 수 +4·속도 ×1.06·주기 ×0.88)과 패턴별 실제 효과**로 구분(실측: collapse 폭발탄 +4·폭발 속도 ×1.06·재발동 230→202f · flip 재발동 300→264f만 · orbit 궤도탄 15→19·궤도 2바퀴 회전 뒤 방출·속도 ×1.06·190→167f · compress 수축 깊이 146.064px·실제 재발동 450f 동일 → 차이 없음 문구) · 800→**960조합** 정정 · 롤백 계약 정정 | `src/game/practiceUi.ts` (`2af30a0`) · `docs/PRACTICE_MODE_UX_CMD048_20261229.md` §9 |
| **P0 DEF-01 수정** | 미러 연습 선택값을 **단일 상태**(`MirrorPracticeSelection`)로 정리 — 순수 전이 `nextMirrorPracticeSelection` · `aria-pressed` 단일 출처 `mirrorPracticeOptionPressed`(실행 모드 버튼 정확히 1개 true, `없음`은 해제 동작) · 방어적 우선순위 `mirrorPracticeKind` 보존 · 공격 프로그램·난이도·복제 간격·판정 0줄. 영구 회귀 **8,219건** · 브라우저 QA **612/0**(전이 쌍 169 전수·트리플 60·시작 헤더 일치·320/390/768 레이아웃) | `d61ba4b` · `373ffd8` · `tests/mirrorPracticeSelectionDef01.test.ts` · `docs/data/beta-646/release/p0/selection-qa.json` |
| **P1 초기 로딩·접근성** | Beta 6.4.5 vs Beta 6.4.6 같은 세션 5회 교대 — Desktop/Mobile 4×/Lowend 6×/Tablet/LargeFont. 초기 JS **288,995→300,484 B(+11,489 B · +3.98%)** — 타이틀 조작 가능 중앙값 Δ desktop +0.7% · mobile −2.0% · lowend **−11.7%** · tablet +6.6%(+2.7ms) · largefont −0.7% · 연습 진입 Δ −9.7~−19.0% · 전투 진입 Δ −4.9~+0.0% · FPS Δ 전 환경 0.00% · 레이아웃 **54/54 PASS**(5환경 × 10~11항: 넘침 0·버튼 44px+·sticky 시작 바·터치 탭·큰 글꼴 20px 세로 스크롤·포커스 가시) | `docs/data/beta-646/release/p1/{desktop,mobile,lowend,tablet,largefont,summary}.json` · `scripts/beta646InitialLoadQa.mjs`·`beta646InitialLoadAnalyze.mjs` |
| **P2 최종 게이트** | **34스위트 15,446건 전부 rc=0**(기존 33스위트 7,227 + DEF-01 8,219 · `mirror-generator` 255/255 · pre·post 릴리스 코드 2회) · frame-pacer **64/64** · typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0) · 전체 121 problems 기준선 동일 · 엔진 digest **54/54** · 연습 세션 QA **752/0**(32연습+미러 15+비연습 12+레이아웃 8+패배 1 · 시드 localStorage 불변 · DB 요청 0) · 음원 5트랙 SHA 불변 · Glitch/Root 0 · DB 쓰기 0 · **전체 역순 revert → `21c7c73`과 0줄** | `docs/data/beta-646/release/gate.json` · `gate/runlogs/` · `engine.json` · `p2-sessions/sessions.json` |
| **P3 자율 배포** | `21c7c73..b845b5e` **일반 fast-forward push**(force 0 · 태그 조작 0 · 15:59:31–15:59:34 KST) · Actions **run `52468900402` success**(created 15:59:36 · build 15:59:43–16:00:06 · deploy 16:00:13–**16:00:22 KST**) · Vercel `index-CRBaFjHa.js` 300,484 B(`c0e990a2…` 로컬 env-less 빌드와 **바이트 동일**) · Pages `index-nsATOgKH.js` 425,008 B(`0d51c32b…` Supabase env 빌드 · `Beta 6.4.6` 1·`6.4.5` 0) | §4 |
| **P4 양쪽 라이브 스모크** | Pages **`ok:true` 82/82** · Vercel **`ok:true` 82/82**(기존 Beta 6.4.5 72계약 + 신규 73~82) · DB 쓰기 **0**(Pages GET 20 읽기만 / Vercel 0) · 콘솔·페이지 오류 0 · 실패 요청 0 · 스크린숏 Pages 24장·Vercel 19장 | `docs/data/beta-646/live/live-qa.json` · `live/vercel/live-qa.json` · 스크린숏 |
| **P5 문서·검수** | 본 문서 · `docs/data/beta-646/{release,live,live/vercel}/` · `scripts/beta646*.mjs` · CHANGELOG·DEVELOPMENT_ROADMAP·AUTONOMOUS_EXECUTION_MASTER_PLAN·NEXT_UPDATE_PLAN_20261229·GPT_TO_PICKLE 갱신 · ChatGPT 스레드 최종 검수 요청 | 본 문서 · `GPT_TO_PICKLE.md` |

---

## 1. P0 — 릴리스 직전 보완 4건 + DEF-01

### 1-1. 커밋 구성 (`21c7c73` 위 11개 커밋)

| 순서 | 새 커밋 | 원본·내용 |
|---|---|---|
| 1~5 | `7561779`·`c25ba07`·`8e2f915`·`2617d43`·`0296b2b` | CMD-048 채택 후보 PC-05·PC-01·PC-06·PC-02·PC-08 cherry-pick — 원본(`672511f`·`330b304`·`eec659e`·`6edfac2`·`82460a1`)과 `git diff` **0줄** |
| 6~7 | `8067ead`·`b8af758` | CMD-048 테스트 533건·QA 하네스·보고서·원자료·GPT 검수 기록 cherry-pick — 원본(`000fde0`·`85372b5`)과 diff **0줄** |
| 8 | **`2af30a0`** | **P0 문구 보완** — 기어 강화형 투척 안내 정정 · 보이드 공통 강화 설정/패턴별 실제 효과 구분(`src/game/practiceUi.ts`만 · 공격 코드 0) |
| 9 | **`d61ba4b`** | **DEF-01 독립 커밋** — 미러 연습 선택값 상호 배타 수정(`practiceUi.ts` 전이/표시 함수 + `TitleScreen.tsx` 단일 선택 상태) |
| 10 | **`373ffd8`** | DEF-01 영구 회귀 테스트 **8,219건** + `package.json` 공식 체인 등록 |
| 11 | **`b845b5e`** | **릴리스** — `TitleScreen` `Beta 6.4.6` · `PatchNotesModal` 최상단 `Beta 6.4.6` 「패턴 연습 화면 및 이용 편의성 개선」·태그 `편의성 개선`·아이콘 `Sparkles`·`2026.12.29 15:48 KST`·확정 5항 원문 그대로·기존 44항목 보존 **총 45항목** (버전·패치노트 2파일만) |

### 1-2. 문구 보완 (`2af30a0`)

- **기어 나이트 강화형 투척**: “강화형은 기어를 두 방향으로 0.8초 간격 번갈아 던집니다.” → **“강화형은 첫 투척 0.8초 후 교차 방향으로 기어를 한 번 더 던지며, 이 공격을 3초 주기로 반복합니다.”** (`GearKnightBattle.tsx` `segmentTick - 48 % 180`·`% 180` 실측 근거 · 공격 코드 수정 0).
- **보이드 강화형 안내 — 공통 설정과 패턴별 실제 효과 구분**(`voidBoss.ts`·`VoidBattle.tsx modsFor` 실측 · 연습 1단계 normal · `mods {bulletBonus:4, speedScale:1.06, cadenceScale:0.88}`):
  - 특이점 붕괴: 폭발 탄환 +4 · 폭발 속도 ×1.06 · 재발동 주기 ×0.88 (230→202f, 폭발탄 19→23)
  - 중력 반전: 재발동 주기 ×0.88만 (300→264f · 중력 세기·지속 시간 그대로)
  - 궤도 탄막: 궤도탄 +4 · 궤도 2바퀴 회전 뒤 방출(기본형 1바퀴) · 방출 속도 ×1.06 · 재발동 주기 ×0.88 (190→167f, 궤도탄 15→19)
  - 공간 압축: 수축 깊이(146.064px)와 실제 재발동 간격(450f)이 기본형과 동일 → **차이가 없음** 문구
  - 기타: 크로노 3패턴/검격 레이저 무차이·기어 검격/회전기어/기어 톱니·미러 패턴/단계/무한·반격·폭주 안내는 CMD-048 문구 유지.
- **기타 정정**: CMD-048 보고 §6-1 `800조합` → **960조합**(4패턴×2티어×5단계×6사이클×2반격×2폭주 전수 실행·불일치 0, 보고서 §9 정정 기록 · 테스트 라벨도 960으로 정정) · 롤백 계약(후보별 분리 완료·전체 역순 revert 복원 완료·무조건적 독립 revert는 보장되지 않음) 명시.

### 1-3. DEF-01 미러 연습 선택값 경합 수정 (`d61ba4b`)

- **원인**: 기존 타이틀 `onClick`이 단계/사이클 선택 시 서로의 `counterOnly/rampage` 상태를 지우지 않아(반격→2단계, 폭주→4사이클에서 두 버튼 모두 눌림) 마지막 선택과 실행이 어긋났다.
- **수정**: `mirrorStage/mirrorCycle/mirrorCounterOnly/mirrorRampagePractice` 4개 상태 → 단일 `mirrorSelection: MirrorPracticeSelection` + 순수 전이 `nextMirrorPracticeSelection(current, action)`.
  - 단계 N(1~4) → 단계 연습만 · **패턴만(0) → 단일 패턴 복귀(모든 추가 선택 해제)** · N사이클(N>0) → 무한 사이클만 · **없음(0) → 무한 사이클이 켜져 있으면 단일 패턴 복귀, 아니면 다른 선택 유지** · 반격/폭주 토글 → 켜면 다른 선택 해제, 다시 누르면 단일 패턴 복귀.
  - `aria-pressed`는 `mirrorPracticeOptionPressed(state, option)` 단일 출처 — **실행 모드 버튼 정확히 1개만 true**(패턴만/N단계/N사이클/반격 타이밍/최종 폭주), `없음`은 항상 false(해제 동작 버튼). 선택 요약·하단 시작 바·전투 헤더·인트로는 기존 `practicePrimaryLabel`/`mirrorPracticeKindFrom` 경유로 실행 모드와 일치.
  - **방어적 우선순위 `mirrorPracticeKind`(반격>폭주>사이클>단계>패턴)는 호환성 안전장치로 보존** — 미러 공격 프로그램·난이도·복제 간격·판정 0줄.
- **검증**:
  - `tests/mirrorPracticeSelectionDef01.test.ts` **8,219건** — 12 정규 상태 × 13 동작 156 전이(상호 배타·마지막 명시 선택=실행·pressed 단일·4패턴×2티어 라벨/tier 상태) · 길이 1~3 모든 시퀀스 2,379 스텝 경합 0 · DEF-01 재현 10종(반격→2단계=2단계 실행, 폭주→4사이클=4사이클 실행, 패턴만 복귀, 없음 해제 의미, 토글 해제 등) · 방어적 우선순위 5 · 구조 가드(개별 세터 잔존 0·순수 함수 사용·미러 옵션 13개 유지).
  - `scripts/beta646SelectionQa.mjs` **612/0** (실제 Chromium 클릭 · 320/390/768): 미러 옵션 13개 44px+ · 390×844 전이 쌍 **169 전수**(패턴만 초기화→A→B 클릭, DOM pressed/summary/start-bar/guide 일치) · 트리플 표본 60 · 시작→전투 헤더/상태 바 8시나리오 헤더 일치(`연습 · 2단계` 등) · 보이드 4패턴 강화 안내 3뷰포트 레이아웃(가로 넘침 0·시작 버튼 화면 안) · 기어 투척 정정 문구 · DB 요청 0 · pageErrors 0.

---

## 2. P1 — 초기 로딩 및 접근성 최종 검증

`scripts/beta646InitialLoadQa.mjs`(측정) + `beta646InitialLoadAnalyze.mjs`(분석) · 결과 `docs/data/beta-646/release/p1/`.
Beta 6.4.5(=`21c7c73` 빌드 `index-CdMpLPqR.js` 288,995 B)와 Beta 6.4.6 후보(`index-CRBaFjHa.js` 300,484 B · **+11,489 B · +3.98%**)를 **같은 브라우저 세션에서 5회 교대(회차마다 순서 회전, 워밍업 1회 제외)** · CDP CPU 스로틀(4×/6×) · `/rest/v1` 차단 · 실제 rAF.

| 환경 | 타이틀 조작 가능 중앙값 | 연습 진입 | 전투 진입 | 연습 선택 FPS | 전투 인트로 FPS | 레이아웃 |
|---|---|---|---|---|---|---|
| Desktop 1280×800 CPU 1× | 40.5→40.8ms (+0.7%) | 59.6→53.8ms (−9.7%) | 81.1→81.0ms (−0.1%) | 60.0→60.0 (0%) | 60.0→60.0 (0%) | 10/10 |
| Mobile 390×844 CPU 4× | 83.9→82.2ms (−2.0%) | 315.4→279.6ms (−11.4%) | 133.1→126.6ms (−4.9%) | 60.0→60.0 (0%) | 58.7→58.7 (0%) | 11/11 |
| Lowend 320×568 CPU 6× | 137.4→121.3ms (**−11.7%**) | 598.1→484.5ms (**−19.0%**) | 173.8→167.1ms (−3.9%) | 58.3→58.3 (0%) | 56.0→56.0 (0%) | 11/11 |
| Tablet 768×1024 touch | 41.1→43.8ms (+6.6%, +2.7ms) | 124.5→121.9ms (−2.1%) | 97.9→97.7ms (−0.2%) | 60.0→60.0 (0%) | 60.0→60.0 (0%) | 11/11 |
| LargeFont 390×844 html 20px | 42.1→41.8ms (−0.7%) | 118.6→119.6ms (+0.8%) | 97.9→97.6ms (−0.3%) | 60.0→60.0 (0%) | 60.0→60.0 (0%) | 11/11 |

- **5% 이상 표시 항목 검토(2건, 모두 중대 회귀 아님 → 배포 보류 사유 없음)**:
  1. Desktop `dclMs/loadMs` +6%(15.1→16.0ms, **+0.9ms**) — 분포 base 14.7~19.7 vs cand 15.1~18.0.
  2. Tablet `titleInteractiveMs` +6.6%(41.1→43.8ms, **+2.7ms**) — 분포 base 33.4~47.9 vs cand 36.9~47.0(겹침), 같은 지표가 lowend −11.7%·mobile −2.0%·largefont −0.7%로 개선.
  - 그 외 전 지표 ±5% 이내, FPS Δ 전 환경 0.00%, 연습 진입은 sticky 시작 바·단순 레이아웃으로 3환경에서 10~19% 빨라짐.
- **레이아웃/접근성 54/54 PASS**: 타이틀·연습 화면 가로 넘침 0 · 연습 버튼 전부 44px+ · 하단 시작 바 sticky 첫 화면 노출(버튼 2개 44px+ 화면 안) · 세로 스크롤 · 터치 탭 선택 반영 · 미러 옵션 13개 44px+ · **큰 글꼴 20px** 넘침 0/자연 세로 스크롤/시작 바 유지/시작 버튼 포커스 가시.
- 번들: 기능 제거로 축소하지 않음. +11,489 B는 16개 회피 안내·연습 상태 UI·DEF-01 선택 상태/전이 코드.

---

## 3. P2 — 최종 릴리스 게이트 (`docs/data/beta-646/release/gate.json` · `gate/runlogs/`)

| # | 기준 | 결과 |
|---|---|---|
| 1 | 공식 테스트 **34스위트 15,446건** (기존 33스위트 7,227 + DEF-01 8,219) | **전부 rc=0** — pre(후보) `15048+143(nickname 76·auth 67)=15,446` · post(릴리스 `b845b5e`) 동일 · `mirror-generator` 255/255 별도 실행 |
| 2 | frame-pacer | **64/64** |
| 3 | typecheck | **0 errors** |
| 4 | ESLint `src` | **0 errors** · 기존 warning 1(`BossBattle.tsx:1274` exhaustive-deps)·신규 0 · 전체 eslint **121 problems 기준선 동일**(신규 파일 기여 0) |
| 5 | Vite build (env-less) | `index-CRBaFjHa.js` **300,484 B**(gzip 89.87 kB) · `PatchNotesModal-CIhZdDHJ.js` 51,607 B · `RotateNotice-C7KqRqUQ.js` 26,275 B · `BossBattle-CHSX-MOC.js` 36,299 B · `GearKnightBattle-Dkpds4RJ.js` 34,232 B · `VoidBattle-C-W0EEPT.js` 50,167 B · `MirrorBattle-CJBZ22CQ.js` 54,588 B |
| 6 | 엔진 결정론 digest 54/54 | **54/54 동일** · 기존 엔진 파일(`src/game/*` 기존·`src/lib/*`·`public/*`) 변경 0 |
| 7 | 연습 세션·비연습 HUD 비회귀·기록/업적 미저장 | `scripts/beta646SessionsQa.mjs` **752/0** — 32연습 세션 + 미러 고급 15 + 비연습 12 HUD + 레이아웃 8 + 패배 1 · 시드 localStorage 전 기간 불변 · DB 요청 0 · pageErrors 0 |
| 8 | 미러 선택값 경합 0 · 표시=실행 | Node 8,219건 + 브라우저 612/0(§1-3) |
| 9 | 음원 5트랙 SHA-256 불변 | 5/5 `public`=`dist`=`21c7c73` 동일 (`gate/audio-sha256.txt`) |
| 10 | Glitch/Root 미포함 | diff 0 · `glitch.mp3` 부재 · `engine.json glitchRootZero true` |
| 11 | 운영 DB 쓰기 0 | selection QA 0 · sessions 0 · live Pages GET 20만(읽기)/Vercel 0 · 쓰기 0 |
| 12 | 버전·패치노트 최종 | `TitleScreen` `Beta 6.4.6`(6.4.5 없음) · `PatchNotesModal` `Beta 6.4.6`·`Beta 6.4.5` 45항목 · `engine.json versionFinal true` |
| 13 | 전체 릴리스 역순 revert 복원 | 임시 worktree `/workspace/BBS_beta_646_revert_tmp`: `git revert --no-commit b845b5e 373ffd8 d61ba4b 2af30a0 b8af758 8067ead 0296b2b 2617d43 8e2f915 c25ba07 7561779` → **`git diff --cached 21c7c73 -- src public package.json tests` 0줄** |
| 14 | 기존 19게이트 유지 | CMD-048 게이트 항목(범위·공격 0·연습 전용·비연습 HUD·연습 옵션 13·접근성·기록 0·기존 테스트·신규 회귀·frame-pacer·typecheck·eslint·build·음원·Glitch/Root·DB·버전·push 0·롤백) 전부 충족 — CMD-048 Playwright QA의 경합 기록 2검사는 수정 전 기준선 증거로 보존하고 `beta646SelectionQa` 612검사가 전이 전수·레이아웃을 대체 검증 |
| 15 | force push·태그 조작 0 | force push 0 · 태그 조작 0 · 외부 서비스 설정 변경 0 |

- `docs/CHANGELOG.md`·`docs/DEVELOPMENT_ROADMAP.md`·`docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`·`docs/NEXT_UPDATE_PLAN_20261229.md`(CMD-047 계획서 — 이번에 main 문서로 반영·갱신)·`docs/GPT_TO_PICKLE.md` 갱신.

---

## 4. P3 — 자율 배포

- **push**: `21c7c73..b845b5e` **일반 fast-forward push** — **15:59:31–15:59:34 KST**(force 0 · 태그 조작 0 · push 직전 `origin/main` 21c7c73·ff 가능 재확인).
- **GitHub Actions**: `Deploy to GitHub Pages` **run `52468900402` completed/success** — created **15:59:36** · build **15:59:43–16:00:06** · deploy **16:00:13–16:00:22 KST**.
- **반영 확인**:
  - **Pages**: `index-nsATOgKH.js` **425,008 B** SHA-256 `0d51c32b…` (Supabase env 포함 빌드 · `Beta 6.4.6` 1·`Beta 6.4.5` 0) · `PatchNotesModal-*.js` 라이브 QA에서 로드/검증.
  - **Vercel**: `index-CRBaFjHa.js` **300,484 B** SHA-256 `c0e990a2…` — 로컬 env-less 빌드 `dist/assets/index-CRBaFjHa.js`와 **바이트 동일**(SHA-256 `c0e990a2…`).
- 게시 시작 시각 `2026.12.29 15:48 KST` / ff push 15:59:31–15:59:34 KST / 배포 완료 16:00:22 KST / 라이브 QA Pages **16:06:04–16:07:10 KST** · Vercel **16:07:14–16:08:22 KST** (`#8259` 구분 기록).

---

## 5. P4 — 양쪽 라이브 스모크 (`scripts/beta646LiveQa.mjs` = 기존 72 + 신규 10 = **82**)

- **결과**: **Pages `ok:true` 82/82 · Vercel `ok:true` 82/82** · DB 쓰기 **0**(Pages GET 20 읽기만 / Vercel 0) · 콘솔·페이지 오류 0 · 실패 요청 0 · 스크린숏 Pages 24장 / Vercel 19장 → `docs/data/beta-646/live[/vercel]/`.
- **기존 Beta 6.4.5 72계약 유지**: 타이틀 `Beta 6.4.6`(이전 버전 0)·패치노트 5항·45항목·`2026.12.29 15:48 KST`·기존 날짜 보존·패치 청크 지연 0→1→1·정상 지원 안내 0·4보스 로스터/초상·4보스 전투 진입·BGM 5트랙 길이(`mirror.mp3` 59.35초·`gearknight.mp3` 87초)·모바일 320/390·미지원 안내·락 거부/타임아웃·손상 백업·상위 스키마·히든 업적 비노출·기록 복원·연습 미지원 안내 0·검격 위험 범위 6종·반격 UI 라벨 캐시 8종·B4a 캐시 바이트 계수 5종 전부 PASS.
- **신규 73~82 (CMD-049 · 전부 양쪽 PASS)**:
  - **73** Beta 6.4.6 버전·패치노트(타이틀 `Beta 6.4.6`·6.4.5 0 · 최상단 45항목 · 제목·태그 `편의성 개선`·`2026.12.29 15:48 KST`·확정 5항 원문).
  - **74** 4보스 연습 선택 화면(보스 선택 단일 aria-pressed·패턴 4개 라벨 일치).
  - **75** 기본형·강화형 적용 안내 정정(기어 던지기 **첫 투척 0.8초 후 교차 방향 1회 추가·3초 주기 반복** 문구 exact·과거 문구 0 · 보이드 4패턴 공통 설정/패턴별 실제 효과 · 크로노 검격 레이저 무차이 · 미러 패턴/단계/사이클/특수 모드 안내).
  - **76** 16개 패턴 설명(4보스×4패턴 16개 모두 정확히 일치·선택한 1개만 표시·다른 안내 미표시·16개 서로 다름).
  - **77** 미러 선택 경합 해소(DEF-01) — 12단계 클릭 시퀀스마다 details pressed **정확히 1개**·summary `현재: {모드}`·시작 바 `연습 시작 · 미러 · {모드}`·guideBox 일치(반격→2단계=**2단계**, 폭주→4사이클=**무한 4사이클**, 없음→패턴만, 토글 해제→패턴만, 반격→4사이클→반격=반격).
  - **78** 4보스 연습 진입·상태 표시(실시간 · 기본형) — 인트로·전투 헤더 `연습 · {패턴}` · 상태 바 `{패턴} 기본형 기록 미저장` · `연습 시작` 버튼·캔버스.
  - **79** 연습 패배·재도전·타이틀 복귀(가상 rAF · 크로노 연습) — 패배 오버레이 `연습 모드 · 기록 미저장` → `다시 도전` → 인트로 → 재시작·재패배 → 결과 `타이틀로` → 타이틀 복귀.
  - **80** 모바일 320/390 버튼·스크롤 — 가로 넘침 0·연습 버튼 전부 44px+·sticky 시작 바 버튼 2개 44px+ 화면 안·보이드 궤도 탄막 강화 안내 일치·스크롤 가능.
  - **81** 기록·업적 미저장(가상 rAF · 시드 기록 1·업적 1) — 연습 전 과정 후 localStorage 키·값 완전 동일·기록/업적 쓰기 0.
  - **82** 일반 전투 비회귀(크로노 보통) — `전투 시작`·헤더 `1단계 패턴`·연습 상태 바/`기록 미저장` 미표시·캔버스.
- **대표 스크린숏** (`docs/data/beta-646/live/`):
  - `01-title-beta646.png` (타이틀 `Beta 6.4.6`)
  - `02-patch-notes-beta646.png` (패치노트 최상단 5항·45항목·`2026.12.29 15:48 KST`)
  - `19-practice-battle-status-beta646.png` (연습 중 헤더 `연습 · 시곗바늘` + 상태 바)
  - `20-mirror-def01-beta646.png` (반격→2단계 후 2단계만 선택된 미러 옵션)
  - `21-mobile-320-practice-beta646.png` · `21-mobile-390-practice-beta646.png` (모바일 연습모드 화면)
  - `22-practice-defeat-beta646.png` (연습 패배 오버레이 `연습 모드 · 기록 미저장`)

---

## 6. 롤백 기준·절차

- **직전 정상 라이브**: Beta 6.4.5 `44132bb` · **배포 직전 `origin/main`**: `21c7c73`.
- **전체 롤백(검증됨)**: `git revert --no-commit b845b5e 373ffd8 d61ba4b 2af30a0 b8af758 8067ead 0296b2b 2617d43 8e2f915 c25ba07 7561779` 역순 → `git diff --cached 21c7c73 -- src public package.json tests` **0줄** 확인 → 일반 fast-forward push. 문서·원자료·사용자 저장 데이터 보존.
- **제품 코드만 되돌리기**: `b845b5e`(버전·패치노트) → `d61ba4b`+`373ffd8`(DEF-01 코드·테스트 — 테스트를 함께 revert해야 함) → `2af30a0`(문구) → CMD-048 후보 7커밋 역순. PC-01·PC-05는 동일 `TitleScreen.tsx` 연속 수정이라 역순 revert 권장(무조건적 독립 revert 보장 아님).
- force push·태그 삭제·DB 변경·외부 서비스 설정 변경 금지. 현재 롤백 미실행.

---

## 7. 미검증·한계

- 사람 직접 플레이·청취 · Android/iOS 실기기 · Firefox/WebKit 실제 엔진 · 하드웨어 GPU · 물리 120/144Hz · 단일 600초 실제 rAF · 10분 단일 자연 생존 미검증 유지.
- P1은 헤드리스 Chromium SW 래스터·CDP CPU 스로틀 모사(실기기 성능 보장 아님) · 5회 교대 중앙값 기준.
- 라이브 QA 일부(DEF-01 미러 시퀀스는 실시간 데스크톱 클릭, 연습 패배·기록 미저장은 가상 rAF)는 결정론 시험이며 사람의 실시간 조작·체감을 대체하지 않는다. 운영 DB는 읽기만(Pages GET 20 · Vercel 0), 쓰기 0.
- 보이드 `공간 압축` 강화형은 실측상 수축 깊이·실제 재발동 간격(450f)이 기본형과 동일해 문구에 차이가 없다고 적었다(`practiceTierApplies`·상태 바 '강화형' 표시는 CMD-048 회귀 계약 보존을 위해 변경하지 않음 — 후속 검토 후보).
- 미러 밸런스 `FROZEN_PENDING_USER_FEEDBACK` · BAL-06 현행 F · Web Locks `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 600초 `INCOMPLETE_ENVIRONMENT_LIMIT` · Glitch 신규 구현·출시/Root 제작 보류 · 10분 자연 생존 `PENDING` 유지.

---

## 8. GPT 검수 요청

1. `CMD-20261225-049` Beta 6.4.6 최종 배포 검수 — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`.
2. P0 문구 보완 4건(기어 투척 정정 문구·보이드 공통/패턴별 구분·960조합 정정·롤백 계약) 및 DEF-01 수정(단일 상태·`aria-pressed` 단일 출처·`없음` 해제 의미·방어적 우선순위 보존) 수용.
3. P1 초기 로딩·접근성 5환경 5회 교대 결과 및 5% 표시 2건(절대 +0.9ms/+2.7ms, 분포 겹침) 검토 — 배포 보류 사유 아님 판단.
4. P2 게이트(34스위트 15,446건 · frame-pacer 64/64 · 엔진 54/54 · 세션 752/0 · 선택 QA 612/0 · 전체 역순 revert 0줄) · `b845b5e` Actions `52468900402` · Pages/Vercel 82/82 확인.
5. `PRACTICE_MIRROR_SELECTION_CONFLICT_FOLLOWUP_PENDING` 최종 처분(`FIXED_LIVE` 여부) 및 `DEF-01` 종결 · `NEXT_UPDATE_PLAN_20261229.md` 후속 순서 확인.
6. 승찬님 지시: "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서 확인·분석 후 다음 CMD 제시. **새 CMD는 착수하지 않고 기록·보고만 한다.**

---

## 9. GPT 최종 검수 결과

- **판정**: **최종 배포 검수 합격** — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` · Beta 6.4.6을 현재 정상 라이브 기준선으로 확정 · 롤백 필요 NO · 문서 커밋 `61823e2` Actions `52470766740` 성공 확인. 원문 `docs/data/beta-646/release/gpt_review_cmd049.txt`.
- **수용**: P0 보완 4건(기어 투척 문구·보이드 공통/패턴별 구분·800→960조합 정정·롤백 계약 정정) 채택/확인 · P0 DEF-01 수정 합격 — 단일 `MirrorPracticeSelection`·순수 전이 `nextMirrorPracticeSelection` 승인 · `live646_77_mirrorSelectionConflictResolved` 양쪽 true 확인.
- **추적**: `PRACTICE_MIRROR_SELECTION_CONFLICT_FOLLOWUP_PENDING` → **`FIXED_LIVE`** · **`DEF-01: CLOSED`**(수정 `d61ba4b` · 릴리스 `b845b5e`) · 신규 **`PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING`**(`분류: P3 표시 일관성 · 상태: CONFIRMED_FOLLOWUP` — 긴급 수정·롤백 사유 아님 · PC-03·04 연습모드 UX 개선 2차에서 함께 검증, 필요 시 `practiceTierApplies`와 실제 적용 티어 표시 일치, 기존 회귀 테스트 중 잘못된 표시 기대 항목은 근거 기록 후 올바른 계약 정정, 공간 압축 깊이·속도·유예 시간·공격 엔진 변경 금지).
- **P1 검수**: 합격 — 5% 표시 2건(Desktop DCL/load +0.9ms · Tablet 타이틀 +2.7ms)은 "현재 측정 범위에서 중대한 성능 회귀가 발견되지 않았다"는 판정으로 기록(5회 측정으로 통계적 동등성 증명 아님). 단 보고서 요약의 연습 진입 개선율 `−9.7~−19.0%`는 Desktop·Mobile·Lowend 세 환경에 해당하며 Tablet −2.1%·큰 글꼴 +0.8%는 구분해 기록. 초기 JS +11,489 B(+3.98%) 수용 — 신규 병목 증거 전까지 재경량화 진행 안 함.
- **다음 작업 `CMD-20261225-050` — 승인된 QA 자산 선별 통합 및 회귀 검사 체계 정비**(`QA_ONLY` · `QUEUED` · 기준 Beta 6.4.6 `b845b5e` · 기준 main `61823e2` · worktree `/workspace/BBS_qa_assets_integration_cmd050` · 브랜치 `tmp/qa-assets-integration-cmd050` · 제품 코드 수정 금지 · 버전 상승 없음 · 원격 push 금지 · 기준 공식 테스트 34스위트 15,446건 · P0 통합 대상(CMD-045 `0031b58`·`39f804c`·`ccd012e`, CMD-046 `9cd6fb9`·`739fee1`·`2d7253f`, CMD-047 누락분만, CMD-037 기준선 보호 가드) · P1 선별 통합(CMD-034·038 미채택 회전기어 후보·CMD-035 Glitch 후보 배제) · P2 장시간 계측 하네스 계약(링버퍼 3,600·히스토그램 1,101구간·버퍼 33,204 B·WeakRef) · P3 `OVERSIZED_BYTES` 1줄 제거(ESLint 121→120) · P4 대상 회귀(CMD-045 124/124·CMD-043 34/34·typecheck 0·eslint src 0 errors·vite build·제품 불변 `src`/`public`/버전/패치노트/음원 SHA 불변/DB 0) · P5 `docs/QA_ASSET_INTEGRATION_CMD050_20261229.md`·`docs/QA_ASSET_REGISTRY.md` · 로컬 검수 후보 상태로만 보고·원격 main 반영은 GPT 검수 후 결정). **이번 사이클은 기록·보고만 — 착수 금지.**
- **중장기 순서**: 연습모드 UX 1차(Beta 6.4.6 완료·라이브) → QA 자산 선별 통합(CMD-050) → 연습모드 UX 2차(PC-03·04 + 보이드 강화형 표시 정합성) → PC-07 공통 반격 타이밍 연습 → 기록·업적 화면 사용성 개선 → 무한모드 장기 콘텐츠 설계(LC-01~06). 승찬님 실제 플레이 피드백 우선 · 미러 밸런스 동결·BAL-06 성능 보류·Web Locks 미해결·600초 제한·Glitch/Root 승인 경계 유지.
