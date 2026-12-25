# Beta 6.3.6 릴리스 준비·배포·라이브 검증 — 반격 타이밍 UI 렌더링 최적화 (A 단독)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-25 (Asia/Seoul)
- 기준 라이브(직전 정상·롤백 기준): `origin/main` **`ef05f05`** · 릴리스 코드 **`4b0d263`** · **Beta 6.3.5**
- 작업 격리: worktree **`/workspace/BBS_counter_ui_release_cmd013`** · 브랜치 **`tmp/counter-ui-release-cmd013`** (`ef05f05` 분기)
- 지시: GPT **`CMD-20261225-013`** (`docs/GPT_TO_PICKLE.md` 하단) + 마스터 자율 실행 계획서(`docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`)
- 포함(체리픽): 공통 유틸 **`9cdbb98`** → 릴리스 트리 **`f98404c`** · 후보 A **`3f0b5f9`** → 릴리스 트리 **`d4a9656`** (내용 동일, 부모만 `ef05f05`)
- 제외: 후보 B **`b8132f9`** · A+B · 기존 미채택 Path2D 후보 · SettingsModal 후보 · 기타 렌더링·밸런스 변경. 기존 worktree `BBS_counter_ui_cmd012` 미수정.
- 상태: **P0 통과 → P1 자율 배포 → P2 라이브 스모크 → P3 문서·GPT 검수** (결과는 아래에 누적, 아래 절 번호 기준).

---

## P0 — A 단독 독립 릴리스 후보 최종 검증 (2026-12-25 11:15~11:5x KST)

### 0-1. 변경 범위·B 미포함 확인

| 구분 | 내용 |
|---|---|
| diff (`ef05f05..d4a9656`) | `src/game/counter.ts` +11/−6 · `src/game/counterTextSpriteCache.ts` 신규 242줄 — **2파일 +253/−6** |
| `counter.ts` 변경 | `drawCounterTiming()`의 안내 문구 `fillText`(bold 12px·center·보스별 색·그림자 rgba(2,6,23,0.9) blur 6) 한 곳만 `counterLabelTextCache.draw(...)`로 대체. `counterProgress`·`isPerfectTiming`·`PERFECT_FROM 0.55`·`PERFECT_TO 0.80`·`COUNTER_WINDOW 270`·남은 시간 문자열·게이지·조준 표시·판정/피해/기록 산식 **0줄 변경** |
| B 미포함 | `counter.ts`에 `counterTimeTextCache` 참조 **0**(`grep src` 비-유틸 0건). 공통 유틸 `9cdbb98`에 B용 인스턴스 `counterTimeTextCache` export가 정의만 되어 있고(빈 Map·호출 시에만 생성), A 단독 실행 경로에서 **builds 0 · hits 0 · misses 0**(boundary QA A2 · cache QA A2/B2/E). 빌드 `RotateNotice` 청크는 A 실험 빌드 `dist-a`와 **바이트 동일** |
| A 실험 빌드 동일성 | 릴리스 트리 env-less `vite build` 산출 `dist/assets/*` **10개 파일 SHA-256 전부 = CMD-012 `dist-a`(3f0b5f9)와 동일**(`index-CrTnmk8J.js` 269,957 B · `RotateNotice-BKeOnMfD.js` 25,542 B · `PatchNotesModal-BOnFeCs-.js` 45,423 B · `achievementTrackers--ne47VeI.js` 25,475 B 등) |
| 경계 준수 | `tests/` 0줄 · `public/audio/*` 5트랙 SHA-256 불변(`chrono 244c7506…` `gearknight 26bad07e…` `mirror dac87311…2d08dd` `title 280d1dba…` `void 649d5956…`) · `package.json` 미변경 · dist `glitch`/`글리치` 0 · DB·외부 서비스 0 |

### 0-2. 추가 경계 QA — GPT 조건부 4항 (`scripts/counterUiBoundaryQa013.mjs` → `docs/data/beta-636/release/boundary-qa.json`) **36/36 통과**

기준선 `/workspace/_cmd012_base`(ef05f05) vs 릴리스 트리 A 단독, headless Chromium 131(소프트웨어 래스터).

| 구분 | 확인 내용 | 결과 |
|---|---|---|
| **① 글꼴 생성 전후 일치** | 최초 캐시 생성 오프스크린 `fillText`가 기준선 라벨과 같은 글꼴 `bold 12px ui-sans-serif, system-ui, sans-serif`·`center`·그림자 `rgba(2,6,23,0.9)` blur 6·색 `#fde68a`·좌표 (240,432)·480×480 | B1 ✓ |
| | 스프라이트 `drawImage` 시 ctx.font·정렬·색 동일, 그림자 0(이미지에 포함된 그림자만 사용) | B1b ✓ |
| | 그리기 후 컨텍스트 상태 14종(글꼴 포함) 기준선과 동일 — save/restore가 호출자 `ctx.font`(10px sans-serif) 복원 | B2 ✓ |
| | 최초 생성 프레임 기준선 대비 **최대 3/255 · Δ>8 0** · 생성(build) 프레임 vs 재사용(hit) 프레임 픽셀 **완전 동일(diff 0px)** | B3·B4 ✓ |
| | `document.fonts.ready` 전후 상태 동일(`loaded`·size 0·check true) · ready 후 같은 보스 재그리기 **재빌드 0** · 4보스 40쌍 최대 3/255·Δ>8 0 | B5 ✓ |
| **② 확대·축소·화면 크기** | fresh context DPR **1 · 1.25 · 1.5 · 2 · 3** 각 4보스×10 tick 40쌍: 전부 **최대 3/255 · Δ>8 0** | C 5/5 ✓ |
| | **세션 중 DPR 변경**(CDP `Emulation.setDeviceMetricsOverride` 1→1.25→1.5→2→3→1): DPR1에서 워밍한 캐시를 그대로 재사용해도 40쌍 **최대 3/255·Δ>8 0**(같은 DPR 재빌드와 동일) — DPR별 래스터 차이 없음 | D 5/5 ✓ |
| | 뷰포트/CSS 표시 크기 변화(1280×800 → 800×600 → 390×844 → 320×568 → 1280×800): 캔버스 백킹 480×480 고정·CSS 표시 480/390/320px, 캐시 재빌드 0·40쌍 최대 3/255·Δ>8 0 | H 5/5 ✓ |
| **③ 호출자 transform·globalAlpha·globalCompositeOperation 유지** | `translate(7,-3)`·`scale(1.5)`·`rotate(0.2)`·`alpha0.5+translate`: 비항등 변환 → 스프라이트 미사용·`fillText` 폴백(빌드 0)·기준선과 **diff 0px**, 상태 14종 동일 | E 4/4 ✓ |
| | `alpha0.5`·`alpha0.6+lighter`·`composite-lighter`·`destination-over`: 상태 14종 기준선 동일(alpha/composite/transform 그대로 보존·drawImage에 적용) · lighter 7·destination-over 0·alpha0.6+lighter 4 — **Δ>8 0** | E ✓ |
| | 경로 외 기록: 호출자 `globalAlpha 0.5` 최대 **16/255**(Δ>16 0)·`composite multiply` 최대 **59/255**(텍스트 영역만) — fillText+그림자 합성과 drawImage 합성의 차이. **실제 4보스 호출 경로는 모두 alpha 1·source-over·항등 변환**(아래 실게임 프로브)이라 도달 불가 | 기록 |
| **④ 글꼴 불일치 시 재생성/폴백** | 호출자 `ctx.font`를 `italic 30px monospace` 등으로 오염시켜도 옵션 글꼴로 맞춰 그림(기준 fillText와 ≤8/Δ>8 0) · 다른 글꼴 옵션은 **새 키로 재생성**(빌드 2)·스프라이트 혼용 0 · 같은 옵션 재호출 시 캐시 히트(font 복원) | F1·F2 ✓ |
| | 범위 외 한계 기록: 같은 글꼴 문자열의 실제 래스터가 **늦게 로드된 커스텀 웹폰트**로 바뀌면 키(글꼴 문자열)가 감지하지 못해 이전 래스터 재사용(새 글꼴 기준선과 최대 249/255 차) → `reset()` 후 새 글꼴로 재생성 시 일치(2/255). **현재 앱은 `@font-face`/웹폰트 0(`document.fonts.size 0`, 시스템 글꼴 고정)** → 도달 불가. 웹폰트 도입 시 캐시 무효화 필요 | G1 기록 |
| **B 미사용** | 4보스×10 tick 후 라벨 빌드 8·entries 8·hits>0, **`counterTimeTextCache` builds/hits/misses 0** | A2·A3 ✓ |
| 4보스×10 tick | 기준선 대비 최대 **3/255**·Δ>8 0·Δ>16 0 | A1 ✓ |

`scripts/counterUiCacheQa013.mjs`(CMD-012 `counterUiCacheQa.mjs`의 A 단독 변형) → `docs/data/beta-636/release/cache-qa.json` **19/19 통과**: 라벨 270프레임 빌드 2·hits 268 · tick/진행도 비키(timer 고정 50프레임 빌드 1 유지·hits 49) · 4보스 8조합 entries 8·124,608 B · 합성 색 14종 LRU 퇴출·단일 스프라이트 > maxBytes 미저장 · 실패 폴백 3종(createElement throw·오프스크린 getContext null·drawImage throw) 예외 0·**4보스×90프레임 기준선 diff 0px**·실패 키 8개 각 1회 후 재시도 0 · 컨텍스트 상태 12종 동일 · 비항등 변환 폴백 diff 0 · DPR1/2(320·390) 40쌍 최대 ≤8/Δ>8 0 · 시간 인스턴스 전 구간 0. (후보 B 시간 캐시 3방식 비교는 CMD-012 23/23에서 완료·미채택.)

### 0-3. 4보스 반격 회귀 — 동등성 33런 (`scripts/counterUiEquivQa.mjs` → `docs/data/beta-636/release/equiv/a/`, 비교 `docs/data/beta-636/release/equiv/compare.json`)

- 릴리스 빌드 `dist`로 4보스 × {window, perfect, normal, dup, pause, fxoff, mobile320, mobile390} + chrono reentry = **33런**, 기준선은 CMD-012 `docs/data/counter-ui-cmd012/equiv/baseline`(ef05f05 `dist-baseline`).
- **per-tick 상태 digest 33/33 동일**(32런 `digest` + reentry `digest2` 450tick) · 캡처 상태 불일치 **0/150** · 콘솔/페이지 오류 0 · 실패 요청 0 · DB 쓰기 0.
- 동일 tick 스크린숏 PNG **110쌍** 비교: 차이 79쌍 전부 라벨 박스(200..282, 412..444) 안 · **라벨 박스 밖 0px** · Δ>8 **0** · Δ>16 **0** · 최대 채널 차 **5.0/255**(평균 2.45/255, 8비트 반올림) · worst `chrono-window timer121`(bbox 208..271 × 415..440).
- QA 12종(진입 첫 프레임·122/121/54/53 전환·마지막 1·성공/완벽/실패·중복 입력 1회 소비·모바일 탭 성공·일시정지/재개·다음 공격 전환·타이틀 복귀·재입장 450f·연출 OFF·모바일 320/390·동일 tick 비교) 기준선과 동일.

### 0-4. 실게임 4보스 호출 상태 프로브 (`scripts/counterUiCallerStateProbe013.mjs` → `docs/data/beta-636/release/caller-state-probe.json`) **5/5**

릴리스 빌드 `dist`를 실제 UI로 구동(chrono·gearknight·void 보통 난이도 첫 반격 창 ~8.0초, mirror '반격 타이밍만 연습' ~0.5초), 반격 창 전체(약 4.5초) 동안 라벨 draw 호출 기록.

| 보스 | 메인 라벨 호출 | 스프라이트 | 상태 |
|---|---:|---|---|
| 크로노 | 267 | `94×44` 199회(`반격 타이밍`) · `83×44` 68회(`지금이다!`) | 전부 alpha 1 · source-over · 항등 변환 |
| 기어 나이트 | 268 | 94×44 200 · 83×44 68 | 동일 |
| 보이드 | 267 | 94×44 199 · 83×44 68 | 동일 |
| 미러 | 265 | 94×44 197 · 83×44 68 | 동일 |

- 4보스 모두 라벨이 스프라이트 `drawImage`로만 그려짐(A 경로 활성 확인) · 콘솔/페이지 오류 0 · 화면 흔들림 등 비항등 변환 프레임은 QA E의 폴백 경로.

### 0-5. 성능 재확인 — 릴리스 빌드 대표 환경 5회 중앙값(실게임 rAF · 미러 반격 연습 창 275~284f · `scripts/counterUiRealPerf.mjs` → `docs/data/beta-636/release/perf/`)

같은 세션에서 기준선 `dist-baseline`(Beta 6.3.5)과 릴리스 `dist`를 각 5회 측정. headless Chromium 131 소프트웨어 래스터 — 실기기 GPU 아님.

| ENV | 지표 | 기준선(같은 세션) | **릴리스 A** | Δ |
|---|---|---:|---:|---:|
| **desktop** 1280×800 | `dur` 평균 ms | 0.663 | **0.368** | **−44.5%** |
| | `drawT` 평균 ms / `fillText` ms/f | 0.389 / 0.351 | **0.082 / 0.035** | −78.9% / **−90.0%** |
| | `fillText` 호출/f · `drawImage` ms/f | 2.00 · 0 | 1.004 · 0.017 | |
| **mobile** 390×844 dpr2 CPU4× | `dur` 평균 ms | 1.880 | **1.190** | **−36.7%** |
| | `drawT` 평균 ms / `fillText` ms/f | 1.121 / 1.013 | **0.287 / 0.111** | −74.4% / **−89.0%** |
| | `drawImage` ms/f (호출) | 0 | 0.060 (1.004) | |
| **lowend** 320×568 dpr2 CPU6× | `dur` 평균 ms | 2.879 | **1.930** | **−33.0%** |
| | `drawT` 평균 ms / `fillText` ms/f | 1.738 / 1.582 | **0.452 / 0.163** | −74.0% / **−89.7%** |
| | `drawImage` ms/f (호출) | 0 | 0.096 (1.004) | |

- 프레임 >33ms 드랍 반격 창 내 **0**(전 환경·전 런) · 오류 0 · DB 쓰기 0.
- CMD-012 A 실험 측정(모바일 `dur` −46.8%·저사양 −46.2%·텍스트 −88.8%)과 같은 방향·같은 수준(절대값은 세션 편차) — **`fillText` −89~−90%·`dur` −33~−45% 개선 유지**.

### 0-6. 정적·단위 검증 (릴리스 트리 `d4a9656` · env-less 빌드)

| 항목 | 결과 |
|---|---|
| `npm run typecheck` | 통과(0 errors) |
| `npx eslint src` | **0 errors** (기존 warning 1: `BossBattle.tsx:1234` — 기준선 동일) |
| `npm test` | **22/22 스위트 · 5,958건 통과** (nickname 76 · auth 67 · chrono 404 · achievements 51 · void 545 · void-fade 37 · gear 81 · playtest 91 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · void-dodge 51 · void-endless 104 · mirror 984 · mirror-generator 255 · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · sound 139 · records 89 · records-weblocks 197 · mirror-edge 490 = 5,958 · 테스트 소스 수정 0) |
| `npm run test:frame-pacer` | **64/64** |
| `vite build` (env-less) | 성공 · 초기 JS **269,957 B**(gzip 82,466) 불변 · `RotateNotice` 22,197→**25,542 B**(+3,345 · gzip 8,039→9,072) · `achievementTrackers` 25,475 B 불변 · dist glitch/글리치 **0** · 음원 5트랙 SHA-256 public=dist 불변 |
| 미검증 유지 | 사람 직접 플레이·청취 · Android/iOS 실기기 · Firefox/WebKit · 하드웨어 가속 GPU · 물리 120/144Hz |

---

## P1 — 자율 배포 게이트 10항 & Beta 6.3.6 릴리스 (2026-12-25 11:42~11:58 KST)

### 1-1. 게이트 10항

| # | 게이트 | 충족 근거 |
|---|---|---|
| 1 | 최신 `origin/main` 기준 | 배포 전 `git fetch origin` → `origin/main` `ef05f05` 유지, 후보 브랜치 fast-forward 가능(`merge-base --is-ancestor` OK) |
| 2 | 변경 범위·목적 명확 | 코드 `f98404c`+`d4a9656`(2파일 +253/−6, A 단독) · P0 검증 문서·원자료 `c39e65f` · 릴리스 `46face7`(TitleScreen 1줄·PatchNotesModal 14줄) · 제외 B `b8132f9`·A+B·Path2D·Settings 후보 |
| 3 | 객관적 개선 근거 | §0-5 같은 세션 5회 중앙값: `fillText` −89~−90% · `dur` desktop −44.5%/mobile −36.7%/lowend −33.0% · 동등성 33/33·경계 QA 36/36·캐시 QA 19/19 |
| 4 | TypeScript·ESLint·회귀·빌드 | typecheck 0 · eslint src 0 errors(기존 warning 1) · `npm test` 22스위트 5,958건 · frame-pacer 64/64 · vite build 성공(§1-3) |
| 5 | 기존 기능 무변경 | 전투 판정·밸런스·외형 0줄(코드 diff는 `counter.ts` 라벨 1곳 + 유틸 신규) · 음원 5트랙 SHA 불변 · 기록 형식 미변경 · 로스터 4보스·Glitch 0 |
| 6 | 운영 DB 테스트 기록 0 | 라이브 스모크에서 전투를 기록 없이 종료(타이틀→기록 없이 나가기), **DB 쓰기 0**(Pages GET 13은 읽기/세션 확인만 · Vercel GET 0) |
| 7 | GPT 최종 변경 후보 검수 | CMD-012 GPT 기술 검수 **합격** — 후보 A 단독(`3f0b5f9`) 채택 확정·DPR2 절대좌표 1:1 복사 승인·Beta 6.3.6 패치노트 5항 최종 승인 → CMD-013 P1 + 게이트 충족 시 자율 배포 허용. 릴리스 트리는 `9cdbb98`+`3f0b5f9` 그대로(빌드 `dist-a`와 바이트 동일) |
| 8 | 버전·패치노트 | `TitleScreen.tsx` `Beta 6.3.5`→**`Beta 6.3.6`** · `PatchNotesModal.tsx` 최상단 **「반격 타이밍 UI 렌더링 최적화」** · 태그 `성능` · **`2026.12.25 11:42 KST`**(릴리스 게시 시작 시각 · `#8259` `YYYY.MM.DD HH:MM KST`) · GPT 승인 5항 원문 그대로 · 임의 수치·B 설명 없음 |
| 9 | 롤백 기준·절차 | 직전 정상 **Beta 6.3.5 `4b0d263`**(배포 직전 main `ef05f05`) · `git revert 46face7 c39e65f d4a9656 f98404c` 후 일반 push(force 0), 검증·배포 이력 문서는 역사 기록으로 보존 |
| 10 | 배포 후 검증 계획 | `scripts/beta636LiveQa.mjs` 로컬 dry-run 32/32 → Pages·Vercel 스모크 15항목 32체크 · 스크린숏 `docs/data/beta-636/live/`(+`vercel/`) · Actions success 확인 |

### 1-2. 릴리스 커밋·push·Actions

- `origin/main` `ef05f05` → **`46face7`** 일반 fast-forward push(force 0 · 태그 삭제 0). 순서: `f98404c`(유틸) → `d4a9656`(후보 A) → `c39e65f`(P0 검증) → **`46face7` release: Beta 6.3.6 — 반격 타이밍 UI 렌더링 최적화 (반격 안내 문구 제한적 이미지 캐시 A 단독)**.
- **릴리스 게시 시작 시각(게임 내 패치노트 표기): `2026.12.25 11:42 KST`** — 실제 배포 완료·라이브 검증 시각은 아래 별도 기록.
- GitHub Actions **`Deploy to GitHub Pages` run `51713216052` success** — createdAt 11:57:43 KST · build 11:57:51–11:58:28 KST · deploy 11:58:37–11:58:47 KST · completed **11:58:48 KST**.
- 라이브 자산: Pages `index-fGJ46CCY.js` **394,478 B** decoded(Supabase env 포함 Actions 빌드) · `PatchNotesModal-B4BMVyE4.js` **24,469 B** / Vercel `index-D5lbuya3.js` **269,957 B**(env-less 로컬 빌드와 바이트 동일 · SHA-256 `0b29bd94…`) · `PatchNotesModal-CnWOvQfq.js` **24,469 B** · `RotateNotice-CwRN_knm.js` 25,542 B · `achievementTrackers-BC3GwBGr.js` 25,475 B.

### 1-3. 최종 검증 — 릴리스 커밋 `46face7`

| 항목 | 결과 |
|---|---|
| `npm run typecheck` | 통과(0 errors) |
| `npx eslint src` | **0 errors** (기존 warning 1: `BossBattle.tsx:1234`) |
| `npm test` | **22/22 스위트 · 5,958건 통과**(분할 실행 합산 · 테스트 소스 수정 0) |
| `npm run test:frame-pacer` | **64/64** |
| `vite build` (env-less) | 성공 · `index-D5lbuya3.js` **269,957 B**(gzip 82,466 — 크기 불변) · `PatchNotesModal-CnWOvQfq.js` **46,080 B**(6.3.5 45,423 → +657 B, 패치노트 5항) · `RotateNotice-CwRN_knm.js` 25,542 B · CSS 38,042 B 동일 · dist glitch/글리치 **0** |
| 음원 5트랙 SHA-256 | public = dist 불변(`chrono 244c7506…` `gearknight 26bad07e…` `mirror dac87311…2d08dd` `title 280d1dba…` `void 649d5956…`) |
| 범위 | 릴리스 커밋 변경 2파일(`TitleScreen.tsx` 1줄 · `PatchNotesModal.tsx` +14줄)뿐 |

- P0 검증(동등성 33/33·경계 QA 36/36·캐시 QA 19/19·호출 상태 5/5·성능 5회)은 A 코드 트리 `d4a9656` 빌드에서 수행했고, 릴리스 커밋은 버전 문자열·패치노트 문구만 바꿔 전투 코드·청크(`RotateNotice-CwRN_knm.js` 25,542 B — 이름만 바뀜, 내용 동일)에 영향 없음. 정적·단위·빌드는 릴리스 커밋에서 재수행.

## P2 — 라이브 스모크 15항목 (2026-12-25 12:05~12:07 KST)

- 실행: `QA_SITE=pages node scripts/beta636LiveQa.mjs` → `docs/data/beta-636/live/`(12:05:13–12:06:18 KST, 스크린숏 20장) · `QA_SITE=vercel …` → `docs/data/beta-636/live/vercel/`(12:06:22–12:07:26 KST, 스크린숏 20장). **Pages·Vercel 모두 `ok:true` · 32/32 체크**. `result.json`에 원자료.

| # | 항목 | 결과(Pages · Vercel 동일) |
|---|---|---|
| ① | **Beta 6.3.6 버전 표기** | 타이틀 `Beta 6.3.6` · index 번들에 `Beta 6.3.6` 포함 ✓ |
| ② | **패치노트 문구·KST 시각** | 최상단 `Beta 6.3.6` 「반격 타이밍 UI 렌더링 최적화」 · 태그 `성능` · **`2026.12.25 11:42 KST`** · 승인 5항 전부 · 임의 수치 표현 0 · 총 37개 항목(직전 36 유지: 6.3.5 `09:25`·6.3.4 `07:49`·6.3.3 `06:19` 소급 없음) ✓ |
| ③ | **패치노트 지연 로딩·재열기** | 열기 전 청크 요청 0 → 최초 열기 1회 → 닫기·재열기 누적 1회 · 청크(`PatchNotesModal-*.js` 24,469 B)에 버전·제목·시각 포함 ✓ |
| ④ | **4보스 로스터·초상화** | 크로노·기어 나이트·보이드·미러 4장 visible·non-empty · 타이틀 초상 표시 · 글리치 0 ✓ |
| ⑤ | **크로노 반격 UI** | 반격 창 도달(`반격 타이밍` 스프라이트 `94×44` 148회 · `지금이다!` `83×44` 7회 — 전부 alpha 1·source-over·항등 변환) · 라벨 밝은 픽셀 223/283 · 게이지 완벽 밴드 334→750 ✓ |
| ⑥ | **기어 나이트 반격 UI** | `94×44` 148회 · `83×44` 7회 · 라벨 229/280 · 밴드 310→750 ✓ |
| ⑦ | **보이드 반격 UI** | `94×44` 201회 · `83×44` 68회 · 라벨 179/231 · 밴드 331→750 · 무입력 창 종료 후 `bossTurn` 복귀(miss) ✓ |
| ⑧ | **미러 반격 UI** | '반격 타이밍만 연습' `94×44` 145회 · `83×44` 7회 · 라벨 179/227 · 밴드 283→750 · 완벽 반격 성공(overlay transition · floats `완벽한 반격!`·`유효타!` · transitionFrames 47) ✓ |
| ⑨ | **완벽 반격 안내 전환·게이지** | 4보스 모두 timer 240(normal) → 118(perfect)에서 `83×44` 스프라이트 등장 · 게이지 완벽 밴드 합 283~334 → **750** · 라벨 밝은 픽셀 증가 ✓ |
| ⑩ | **반격 성공·단계 전환** | 크로노 timer 118 Space → `bossHits 0→1` · `bossHp 16→12` · overlay `playerTurn→bossTurn` · floats `완벽한 반격!`·`강타!` · 기어 나이트 동일(`stage 2`·`1/4`) · 미러 완벽 성공 · 보이드 miss `playerTurn→bossTurn` ✓ |
| ⑪ | **크로노·기어 나이트 렌더링 캐시 유지** | 기어 나이트 불가능 진입: tick 진행·아레나 캐시(비표시 3개: 아레나 1+기어 스프라이트 2) · 테두리 금색·링 금색 픽셀 >60·nonTransparent >3000·중앙 alpha 255·프레임 변화 · **재입장 추가 비표시 캔버스 0** · 크로노 진입 캐시 공유(추가 0)·진행 ✓ |
| ⑫ | **모바일 화면·반격 버튼 정합성** | 390×844 `scrollWidth 390` 넘침 0 · 캔버스 358×358 정사각·뷰포트 내 · 미러 반격 창 라벨 179px · **캔버스 touch pointerdown → 완벽 반격 성공**(floats `완벽한 반격!`·`유효타!`·transitionFrames 48) ✓ |
| ⑬ | **BGM·설정·로컬 기록 복원** | 설정 열기/닫기 · 최고 기록 `0:42` 표시·localStorage 복원 1건 · `mirror.mp3` 950,482 B·200·Content-Length 일치·**59.35초** 디코드·재생 시작 길이 일치 · `gearknight.mp3` 1,393,101 B·200·재생 시작(87초 stereo 44.1kHz) · 5트랙 크기 모두 일치 ✓ |
| ⑭ | **콘솔·페이지 오류·실패 요청 0** | 콘솔/페이지 오류 **0** · 실패 요청 **0** ✓ |
| ⑮ | **운영 DB 쓰기 0·Glitch 미포함** | DB 쓰기 **0**(Pages GET 13 · Vercel GET 0) · 타이틀/로스터/번들/패치 청크 glitch·글리치 0 · `__glitchBattle` 없음 ✓ |

- 스크린숏(각 20장): `docs/data/beta-636/live/01-title-beta636.png` · `01b-title-beta636-version.png` · `02-patch-notes-beta636.png` · `02b-patch-notes-reopen-beta636.png` · `03-boss-roster-beta636.png` · `04-mirror-counter-beta636.png` · `05-mirror-counter-perfect-hit-beta636.png` · `06-chrono-counter-beta636.png` · `07-chrono-counter-perfect-hit-beta636.png` · `08-gearknight-counter-beta636.png` · `09-gearknight-counter-perfect-hit-beta636.png` · `10-void-counter-beta636.png` · `11-mobile-mirror-counter-beta636.png` · `12-mobile-counter-tap-beta636.png` · `13-gearknight-battle-beta636.png` · `14-gearknight-reentry-beta636.png` · `15-settings-beta636.png` · `16-records-restored-beta636.png` · `17-mirror-battle-beta636.png` · `18-gearknight-battle-beta636.png` (+ `vercel/` 동일 세트). 기존 `beta-633`/`634`/`635` 미변경.
- 라이브 검증은 **연습/제어 세션**(무입력 또는 완벽 구간 입력 후 기록 없이 종료)으로 실제 운영 기록을 생성하지 않았음.
- 미검증 유지: 사람 직접 플레이·청취 · Android/iOS 실기기 · Firefox/WebKit · 하드웨어 가속 GPU · 물리 120/144Hz. (라이브 스모크는 headless Chromium 131.)

## P3 — 문서 기록·GPT 배포 후 최종 검수

- 문서 갱신: `docs/CHANGELOG.md` 최상단 · `docs/DEVELOPMENT_ROADMAP.md` 최상단 · `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`(머리말·§2-1·§3-1·§7-2·§13·다음 CMD) · `docs/GPT_TO_PICKLE.md` 하단(CMD-013 보고). push 후 Actions success 확인.
- GPT 스레드 보고 후 최종 배포 검수 판정·다음 CMD(CMD-20261225-014)는 `docs/GPT_TO_PICKLE.md` 하단에 기록한다(새 CMD는 착수하지 않고 보고만).
  - **2026-12-25 12:15 KST GPT 최종 검수: 합격** — Beta 6.3.6 **`LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** · 후보 A 단독 채택 유지 · Actions `51713216052`·`51714923462` 성공 확인. 경로 외 alpha/composite(16/255·59/255)와 늦은 커스텀 웹폰트 한계는 **추적 조건으로 수용**(후속 회귀 기준: `ctx.globalAlpha === 1 && ctx.globalCompositeOperation === 'source-over'`를 벗어나는 렌더 경로가 생기면 fillText 폴백 — CMD-014에서 재확인). 관찰 2건(신규 결함 아님·후속 유지보수): ① `counterTextSpriteCache.ts` 주석 "기준선과 다르게 렌더되면 빌드를 거부"는 실제 런타임 픽셀 비교가 없으므로 "자동 QA 동등성 검증"으로 정정 필요 ② 후보 B는 "렌더 경로 미채택(공통 유틸에 `counterTimeTextCache` 인스턴스 정의 잔존)"으로 기록("모든 B 코드 제거" 표현 금지).
  - **다음 작업 `CMD-20261225-014` 공통 성능 개선 효과 및 시각 안정성 종합 검증** 수령(기준 Beta 6.3.6 `46face7` · main `fa8049f` · 비교 기준선 Beta 6.3.2 `3523ce2` · worktree `/workspace/BBS_common_perf_final_cmd014` · 브랜치 `tmp/common-performance-final-cmd014` · 결과 `docs/COMMON_PERFORMANCE_FINAL_AUDIT_CMD014_20261225.md` · 원자료 `docs/data/common-perf-final-cmd014/` · 계측·회귀·안정성 감사 전용·신규 배포 없음·엔진/렌더링 코드·밸런스·음원·운영 DB·푸시/배포 금지 · P0 버전별 누적 성능 6.3.2~6.3.6 · P1 4보스 대표 전투 · P2 캐시/메모리 생명주기(합계 1,209,664 B ≈1.15MiB 이론 픽셀 저장량) · P3 `VISUAL_FLICKER_FOLLOWUP_PENDING` 재포함 시각 안정성 · P4 최적화 단계 종료 10조건) — **기록만 완료, 착수는 다음 사이클**.
- **롤백 기준: Beta 6.3.5 `4b0d263`**(배포 직전 main `ef05f05`). 되돌림: `git revert 46face7 c39e65f d4a9656 f98404c` 후 일반 push(force 0) — 검증·배포 이력 문서는 역사 기록으로 보존.
