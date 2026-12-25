# Beta 6.3.5 출시·라이브 배포 기록 — CMD-20261225-010 / CMD-20261225-011 (2026-12-25, 자율 배포)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 지시: `CMD-20261225-010`(기어 나이트 렌더링 최적화 2차 — 래스터 비용 절감: 후보 A 던져지는 기어 제한적 래스터 캐시 · 후보 B 회전기어 그라디언트 재사용) → GPT 기술 검수 **조건부 합격 · 최종 후보 A+B 채택** → `CMD-20261225-011`(P0 공격 가독성 최종 검증 · P1 캐시/브라우저 경계 · P2 Beta 6.3.5 자율 배포 · P3 문서·GPT 최종 검수) → **자율 배포**(마스터 계획서 자율 배포 규칙, 승찬님 별도 배포 승인 불요)
- 기준 라이브(직전 정상 롤백 기준): 릴리스 코드 **`85a062b`** · **Beta 6.3.4** (배포 직전 main `d436d00`)
- 배포 결과: **Beta 6.3.5 라이브 배포 완료** — GitHub Pages·Vercel 라이브 스모크 **37개 체크 전부 통과**(`result.json` 각 `ok: true`)
- 🕒 **릴리스 게시 시작 시각(게임 내 패치노트 표기, KST)**: **`2026.12.25 09:25 KST`** — Beta 6.3.5 버전 표기·패치노트 반영 시작 시각(`TZ=Asia/Seoul date` 09:25:26 → 파일 수정 09:25:34 → 릴리스 커밋 09:25:34 KST) · push 09:32:22 KST · 배포 완료 09:33:22 KST (`#8259` 형식 `YYYY.MM.DD HH:MM KST` · 하이픈 금지)

## 0. 커밋 체인·배포

| 순서 | 커밋 | 내용 |
|---|---|---|
| 기준 | `d436d00` | `origin/main` Beta 6.3.4(릴리스 코드 `85a062b`) |
| 후보 A 코드 | **`2fa5876`** | `perf(gearknight): 던져지는 기어 고정 외형 제한적 래스터 캐시 후보 A (CMD-20261225-010)` — `src/game/gearKnightRender.ts` (+161/−16) |
| 후보 B 코드 | **`bdde4e9`** | `perf(gearknight): 회전기어 그라디언트 중복 생성 감소 후보 B (CMD-20261225-010)` — `src/game/gearKnightRender.ts` (+13/−10) |
| 문서 | `def0d93` · `1d0a41f` | CMD-010 P0/A/B 보고·동등성·성능 원자료·하네스 · GPT 검수(조건부 합격·A+B 채택) 기록 |
| 문서·검증 | **`a4e609f`** | CMD-011 **P0 가독성 최종 검증·P1 캐시/브라우저 경계** — `docs/GEARKNIGHT_RASTER_CMD011_READABILITY_20261225.md` · 원자료 `docs/data/gearknight-raster-cmd010/readability/`·`qa/p1-boundary.json` · 하네스(아래 §4) |
| **릴리스** | **`4b0d263`** | 타이틀 `Beta 6.3.4` → **`Beta 6.3.5`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.5`** 「기어 나이트 렌더링 최적화 2차」 승인 5항 · 태그 `성능` · **`2026.12.25 09:25 KST`** |

- push: `d436d00..4b0d263` **일반 fast-forward push**(force push 0, 태그 삭제 0). 배포 직전 `git fetch origin`으로 `origin/main` == `d436d00` 확인.
- **GitHub Actions `Deploy to GitHub Pages` run `51694612233`** (`4b0d263`) — **success**. created 00:32:24Z(**09:32:24 KST**) · build job 00:32:31–00:33:06Z(Build 00:32:57–00:33:01Z = **09:32:57–09:33:01 KST**) · deploy job 00:33:15–00:33:24Z(Deploy 00:33:16–00:33:22Z = **09:33:16–09:33:22 KST**) · completed 00:33:25Z(**09:33:25 KST**).
- GitHub Pages 라이브: `index-B3aTiMg1.js` decoded **394,478 B** / encoded 117,370 B / transfer 117,670 B(Supabase env 포함 Actions 빌드, 6.3.4와 동일 크기) · `PatchNotesModal-C5s-iI5a.js` 45,423 B · index last-modified 00:33:20 GMT(**09:33:20 KST**) · js last-modified 00:33:18 GMT(09:33:18 KST).
- Vercel 라이브: `index-ZXeRNZFc.js` **269,957 B** decoded / encoded 85,303 B / transfer 85,603 B(로컬 env-less 빌드와 바이트 동일) · `PatchNotesModal-4FyLh_0W.js` 45,423 B · last-modified index 00:34:11 GMT(**09:34:11 KST**).
- 포함 범위: `src/` 최종 변경 — 코드 `src/game/gearKnightRender.ts`(후보 A+B) + 릴리스 표기 `TitleScreen.tsx`·`PatchNotesModal.tsx`. `gearKnight.ts`·`gearKnightCurve.ts`·`bossPortraitRender.ts`·`render.ts`·`GearKnightBattle.tsx`·`BossBattle.tsx`·`VoidBattle.tsx`·`MirrorBattle.tsx`·`App.tsx`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·`public/audio/*`·`package.json`·`tests/` **0바이트 diff**. DB·Vercel env·Glitch·Root 0. CMD-008 미채택 후보(Path2D) 및 기존 worktree 미수정.

### 0-1. 릴리스 빌드(env-less, `4b0d263`)

- `dist/assets/index-ZXeRNZFc.js` **269,957 B** / gzip 82.55 kB / SHA-256 `85935a855ae393d8…` (6.3.4와 동일 크기)
- `dist/assets/PatchNotesModal-4FyLh_0W.js` **45,423 B** / SHA-256 `6ba9258b2b765b23…` (6.3.4 44,391 B + 신규 항목 1,032 B)
- `dist/assets/achievementTrackers-90Fd1XjP.js` **25,475 B** / SHA-256 `d74d294fa498d6fd…` (기어 렌더 코드 공용 청크 · 6.3.4 24,450 B + A/B 1,025 B)
- `dist/assets/GearKnightBattle-DvgNuxl9.js` 32,777 B / SHA-256 `762354c714406dd1…`(동일 크기) · `dist/assets/index-BjZgWNhR.css` 38,042 B / SHA-256 `cc8a09ffe02f8de6…`(동일) · `dist/index.html` 1,745 B / SHA-256 `9ba600aa73332985…`
- 지연 청크: `BossBattle-CpZvFzug.js` 35,141 B · `VoidBattle-DRAWF4H5.js` 48,951 B · `MirrorBattle-CZ2MM0kc.js` 53,981 B · `RotateNotice-BK9nGokW.js` 22,197 B · `gearKnightCurve-CaP2730I.js` 4,480 B

## 1. P0/P1 최종 게이트 결과 (상세 `docs/GEARKNIGHT_RASTER_CMD011_READABILITY_20261225.md`)

- **P0 공격 가독성 최종 검증: 합격** — 대표 장면 24쌍(playtest-8 t180·playtest-12 t150·hit-shake t84·diff-impossible t90/t240·endless t180/t240·practice-throw 강화 t180·practice-throw-basic t80/t180·mobile-320/390 기어 던지기 강화형) + 대각 45/135/225/315° 12건 + 게임 70프레임·합성 회전 70프레임 시퀀스.
  - 형상: 고립 기어 40개 중심 Δ 최대 0.138px·외곽 반경 Δ 최대 0.5px(P95 ≤0.25px) · 대각 중심 Δ ≤0.06px·외곽 Δ 0.00px · **고체 실루엣(alpha≥32) 반경 완전 동일**(복귀 23.43=23.43 · 외출 22.85=22.85 · r9 15.81=15.81). 복귀 후광의 흐린 꼬리(alpha≥1)만 +0.22~0.26px(대각).
  - 톱니: FFT 지배 주파수 **r12=8·r9=7, rank 1 100%**(게임 40/40·대각 12/12·시퀀스 표본 전부) · 위상 이동 0.00° · 프로파일 상관 ≥0.987 · 회전 방향 유지(프레임 위상 이동 −8.39°/−8.36° vs 0.15 rad=8.59°).
  - 외출/복귀 구분: 금빛 지수(R−B) 복귀 +21.0~+45.5 vs 외출 −24.6~−27.9(기준선·후보 차 ±1.3 이내).
  - 복귀 점선 링: 게임 48개 top-30% 밝기 비율 최소 0.9978·평균 1.0076(악화 없음) · 합성 P90 211.9→222.1.
  - 가림: 검격 예고 띠 Δ>16 360px = **밝아짐 180 : 어두워짐 180(편향 0)** · 플레이어 심장 핵심 r≤14에서 Δ>32 0px · 평균 절대 차 ≤0.72.
  - 점멸: 10% 상대 휘도 전이 ≥4/≥8/≥12회 게임 기어 영역 22,178/18,539/6,577 → **22,134/18,029/6,097(감소)** · 방향 반전 ≥12회 329→326 · 합성 장면 동일 범위. 국소 고주파 가속은 윤곽 일부 픽셀에서 +3~5%(게임 기어 영역 23,007px 중 5,698px 순간 최대 +14.6%) — 반복 전이는 증가하지 않음. **자동 픽셀 계측이며 사람 시각·광과민 안전 보증 아님.**
- **P1 캐시·브라우저 경계: 19/19 통과** (`scripts/gearknightCacheBoundaryQa.mjs` → `docs/data/gearknight-raster-cmd010/qa/p1-boundary.json`): smoothing enabled/quality 비오염(기본·강제 low·high 모두 유지, 빌드 시점 설정이 스프라이트에 미반영 SHA 일치) · 실패 폴백 3종(createElement throw·getContext null·setTransform throw) 모두 480×480 SHA = 기준선 벡터 완전 일치·재시도 0 · 일반→복귀→일반 상태 선택 정상·새 빌드 0·키 2종 · 키 51회 추가·퇴출 전 과정 상한 위반 0(최대 1,406,720 B, 이론 최대 8×230,400=1,843,200 B<2MiB). **Firefox/WebKit 미설치·Chromium GPU는 SwiftShader(소프트웨어 래스터) → 미검증 유지.**
- **최종 검증(릴리스 커밋 `4b0d263`)**: typecheck 0 · eslint src **0 errors**(기존 warning 1 `BossBattle.tsx:1234`) · `npm test` **22스위트 5,958건 전부 통과**(분할 실행 합산: nickname 76·auth 67·chrono 404·achievements 51·void 545·void-fade 37·gear 81·playtest 91·gear-twin-room 1,398·gear-endless 205·gear-endless-812 485·void-dodge 51·void-endless 104·mirror 984·mirror-generator 255·mirror-render 56·mirror-battle 122·mirror-rampage 31·sound 139·records 89·records-weblocks 197·mirror-edge 490) · frame-pacer **64/64** · vite build 성공 · dist glitch/글리치 **0** · 음원 5트랙 SHA-256 불변(`chrono 244c7506…`·`gearknight 26bad07e…`·`mirror dac87311…2d08dd`·`title 280d1dba…`·`void 649d5956…`) · **4보스 회귀 QA 25/25**(`scripts/gearRenderRegressionQa.mjs` → `docs/data/beta-635/release/regression-635.json`: 4보스 진입·BGM 5트랙·기어 나이트 4난이도+무한·연습 4패턴 강화형·재입장 아레나 캐시 추가 0·최고 기록 `42초` 복원·타이틀 초상 260×184·오류 0·실패 요청 0·DB 요청/쓰기 0).

## 2. 라이브 스모크 — 12항목 · 37체크 × Pages·Vercel (`scripts/beta635LiveQa.mjs`)

| 사이트 | 결과 | 시각(KST) | 스크린숏 | 원자료 |
|---|---|---|---|---|
| GitHub Pages | **ok: true (37/37)** | 09:36:51–09:37:21 | `docs/data/beta-635/live/` **16장** | `docs/data/beta-635/live/result.json` |
| Vercel | **ok: true (37/37)** | 09:36:14–09:36:43 | `docs/data/beta-635/live/vercel/` **16장** | `docs/data/beta-635/live/vercel/result.json` |

- ① 타이틀 `Beta 6.3.5` · 패치노트 최상단 Beta 6.3.5 「기어 나이트 렌더링 최적화 2차」 `성능` · **`2026.12.25 09:25 KST`** · 승인 5항 전부 일치 · 임의 수치 없음 · **총 36개 항목**(6.3.4 `07:49 KST`·6.3.3 `06:19 KST` 소급 없음)
- ② 패치노트 동적 로딩: 미열기 청크 0 → 최초 열기 1 → 재열기 누적 1 · 닫기/재열기 정상 · 청크에 버전·제목·KST 시각 포함
- ③ 4보스 로스터·초상화 정상(타이틀 초상 260×184·카드 4장 비어 있지 않음) · Glitch 0
- ④ 기어 나이트 불가능 진입·진행(tick 94까지) · 480×480 · 아레나 비투명 20,946 · 눈금 링 금색 3,084 / 18,864 · 테두리·모서리 장식 · 프레임 변화
- ⑤ 기어 나이트 1차 진입: 캔버스 생성 +4(전투 캔버스·아레나 캐시 1개·던지는 기어 스프라이트 2종 — 첫 등장 시 1회) · 비표시 getContext +3 · **재입장 비표시 캐시 추가 생성 0** · 재입장 tick 63 · 아레나 정상(ringGold 3,004)
- ⑥ 모바일 390×844: 가로 넘침 0(scrollWidth 390) · 전투 캔버스 **358×358** 뷰포트 내 온전히 표시
- ⑦ 크로노·보이드·미러 진입·진행 · 각 캔버스 생성 +1(전투 캔버스만)·비표시 캐시 생성 +0 → 아레나 캐시 공유 유지
- ⑧ 설정 모달 열기/닫기 정상 · 최고 기록 localStorage `42초` 복원
- ⑨ `mirror.mp3` 200 · 950,482 B · 디코드 59.35초 · 재생 시작 1회 · 5트랙 크기 유지(chrono/gearknight/title 1,393,101 · void 2,148,765)
- ⑩ 콘솔/페이지 오류 0 · 실패 요청 0 · ⑪ 운영 DB 쓰기 0(Pages GET 12 · Vercel GET 0) · ⑫ Glitch 0
- ⑬ **기어 나이트 패턴 연습**(실행 4): 기어 던지기 강화형 — 은빛 톱니 밝은 픽셀 최대 **675**·**금빛 복귀 기어 픽셀 최대 128**(Pages)/114(Vercel) · 프레임 변화 · 회전기어 강화형 — 금빛 픽셀 **314**/330 · 프레임 변화 → 던진 기어·복귀 기어·회전기어가 라이브에서 정상 표시
- 스크린숏: `01-title-beta635.png`·`01b-title-beta635-version.png`·`02-patch-notes-beta635.png`·`02b-patch-notes-reopen-beta635.png`·`03-boss-roster-beta635.png`·`04-gearknight-battle-beta635.png`·`05-gearknight-reentry-beta635.png`·`06-chrono-beta635.png`·`07-void-beta635.png`·`08-mirror-beta635.png`·`09-back-to-title-beta635.png`·`10-settings-beta635.png`·`11-records-restored-beta635.png`·`12-mirror-battle-beta635.png`·`13-gearknight-throw-practice-beta635.png`·`14-gearknight-rotor-practice-beta635.png` (Pages·Vercel 동일 16장)

## 3. 롤백

- **롤백 기준: Beta 6.3.4 `85a062b`** (배포 직전 정상 main `d436d00`). 전체 되돌림은 릴리스 커밋·후보 코드·문서 커밋을 일반 revert 후 일반 push(force 금지): `git revert 4b0d263 <docs commit> a4e609f 1d0a41f def0d93 bdde4e9 2fa5876` (뒤에서부터 적용).
- 배포 실패·장애 시: 후속 기능보다 복구 우선, 문제 커밋만 revert, Actions success·라이브 스모크 재확인.

## 4. 산출물·재현

- 문서: 이 문서 · `docs/GEARKNIGHT_RASTER_CMD011_READABILITY_20261225.md` · `docs/GEARKNIGHT_RASTER_OPT_CMD010_20261225.md` §8 · `docs/GPT_TO_PICKLE.md` 하단
- 원자료: `docs/data/gearknight-raster-cmd010/readability/`(p0-analysis.json · baseline/ · ab/ · diagonal/ · zoom/ 30장+) · `docs/data/gearknight-raster-cmd010/qa/p1-boundary.json` · `docs/data/beta-635/release/regression-635.json` · `docs/data/beta-635/live/`(16장 + result.json) · `docs/data/beta-635/live/vercel/`
- 하네스: `scripts/gearknightReadabilityCapture.mjs`(같은 tick 대표 장면·모바일 view 캡처·70프레임 시퀀스) · `scripts/gearknightSpinSeq.mjs`(합성 회전 시퀀스) · `scripts/gearknightReadabilityAnalyze.py`(형상·링·가림·점멸 분석·확대 패널) · `scripts/gearknightCacheBoundaryQa.mjs`(P1 19체크) · `scripts/gearknightRasterEquiv.mjs --png-angles`(대각 확대 패널 옵션) · `scripts/beta635LiveQa.mjs`(라이브 37체크)
- 환경: `PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers` `LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu` node 22 · headless Chromium 131 소프트웨어 래스터
- 실행 예:
  - `node scripts/gearknightReadabilityCapture.mjs --dir dist-baseline --label baseline --out docs/data/gearknight-raster-cmd010/readability/baseline --seq-dir .tmp-test/readability/seq/baseline`
  - `node scripts/gearknightSpinSeq.mjs --base-dir /workspace/BBS_gearknight_cache_release_cmd009 --cand-dir . --base-out .tmp-test/readability/spinseq/baseline --cand-out .tmp-test/readability/spinseq/ab`
  - `python3 scripts/gearknightReadabilityAnalyze.py all`
  - `node scripts/gearknightCacheBoundaryQa.mjs --cand-dir . --base-dir /workspace/BBS_gearknight_cache_release_cmd009 --out docs/data/gearknight-raster-cmd010/qa/p1-boundary.json`
  - `QA_SITE=pages node scripts/beta635LiveQa.mjs` · `QA_SITE=vercel node scripts/beta635LiveQa.mjs`

## 5. 미검증 유지

- 사람 직접 플레이·청취(기어 나이트 새 스프라이트 체감 포함) · Android/iOS 실기기(모바일 모사는 headless 소프트웨어 래스터) · Firefox/WebKit · 하드웨어 가속 GPU Chromium · 물리 120/144Hz · 장시간 생존 · 자동 픽셀 분석의 사람 시각/광과민 안전 보증 아님.
