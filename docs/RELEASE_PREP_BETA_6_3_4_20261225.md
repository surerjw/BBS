# Beta 6.3.4 출시·라이브 배포 기록 — CMD-20261225-008 / CMD-20261225-009 (2026-12-25, 자율 배포)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 지시: `CMD-20261225-008`(기어 나이트 렌더링 구조 최적화 1차 — P0 비용 재분석 · 후보 A Path2D 경로 캐시 · 후보 B 제한적 오프스크린 캐시) → GPT 기술 검수 **합격 · 최종 채택은 A+B가 아니라 B 단독**(A 보류·A+B 이번 배포 미채택, 로컬 보존) → `CMD-20261225-009`(Beta 6.3.4 B 단독 최종 통합 및 자율 배포) → **자율 배포**(마스터 계획서 자율 배포 규칙, 승찬님 별도 배포 승인 불요)
- 기준 라이브(직전 정상 롤백 기준): 릴리스 코드 **`bd22a39`** · **Beta 6.3.3**
- 배포 결과: **Beta 6.3.4 라이브 배포 완료** — GitHub Pages·Vercel 라이브 스모크 **34개 체크 전부 통과**(`result.json` 각 `ok: true`)
- 🕒 **릴리스 게시 시작 시각(게임 내 패치노트 표기, KST)**: **`2026.12.25 07:49 KST`** — Beta 6.3.4 버전 표기·패치노트 반영 시작 시각(`TZ=Asia/Seoul date` 07:49:14 → 파일 수정 07:49:20 → 릴리스 커밋 07:49:28 KST) · push 08:00:13 KST · 배포 완료 08:01:02 KST (`#8259` 형식 `YYYY.MM.DD HH:MM KST` · 하이픈 금지)

## 0. 커밋 체인·배포

| 순서 | 커밋 | 내용 |
|---|---|---|
| 기준 | `ceefd94` | `origin/main` Beta 6.3.3(릴리스 코드 `bd22a39`) |
| B 코드 | **`5c21776`** | `perf(gearknight): 아레나 정적 하단 오프스크린 캐시 재사용 후보 B (CMD-20261225-008)` — `731acdc` 변경만 cherry-pick · `src/components/GearKnightBattle.tsx`(+4/−2) 1파일 · **A `b937c3e` 미포함** |
| 문서 | `7f5532e` | `docs/GEARKNIGHT_RENDER_OPT_CMD008_20261225.md` · 원자료 `docs/data/gearknight-render-cmd008/` · 하네스 `scripts/gearRender*.mjs` · GPT 검수 기록 |
| 문서 | `0c95f4b` | CMD-009 B 단독 릴리스 검증 — `scripts/gearknightCacheReleaseQa.mjs` · `scripts/gearknightCacheFallbackTest.mjs` · `docs/data/beta-634/release/`(캐시 공유 순서 QA·폴백·회귀 25/25·최종 빌드 성능·Paint trace) |
| **릴리스** | **`85a062b`** | 타이틀 `Beta 6.3.3` → **`Beta 6.3.4`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.4`** 「기어 나이트 전투 배경 렌더링 최적화」 승인 5항 · 태그 `성능` · **`2026.12.25 07:49 KST`** |

- push: `ceefd94..85a062b` **일반 fast-forward push**(force push 0, 태그 삭제 0). 배포 직전 `git fetch origin`으로 `origin/main` == `ceefd94` 확인.
- **GitHub Actions `Deploy to GitHub Pages` run `51682609437`** (`85a062b`) — **success**. created 23:00:13Z(**08:00:13 KST**) · build 23:00:20–23:00:44Z(**08:00:20–08:00:44 KST**) · deploy 23:00:52–23:01:02Z(**08:00:52–08:01:02 KST**) · completed 23:01:03Z(**08:01:03 KST**).
- GitHub Pages 라이브: `index-DpA3FrzT.js` decoded **394,478 B** / encoded 117,373 B / transfer 117,673 B(Supabase env 포함 Actions 빌드, Beta 6.3.3과 동일 크기) · 패치노트 청크 · last-modified 08:00:58 KST.
- Vercel 라이브: `index-BsunqwDV.js` **269,957 B** decoded / encoded 85,297 B(로컬 env-less 빌드와 바이트 동일) · last-modified 08:02:14 KST.
- 포함 범위: `src/` 최종 변경 — 코드 `GearKnightBattle.tsx`(아레나 캐시 호출 전환, +4/−2) + 릴리스 표기 `TitleScreen.tsx`·`PatchNotesModal.tsx`. `gearKnightRender.ts`·`bossPortraitRender.ts`·`render.ts`·`BossBattle.tsx`·`VoidBattle.tsx`·`MirrorBattle.tsx`·`App.tsx`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·`public/audio/*`·`package.json`·`tests/` **0바이트 diff**. DB·Vercel env·Glitch·Root·A 코드 변경 0. 기존 worktree(`BBS_gearknight_render_cmd008` 등) 미수정.

### 0-1. 릴리스 빌드(env-less, `85a062b`)

- `dist/assets/index-BsunqwDV.js` **269,957 B** / gzip 82.55 kB / SHA-256 `8b1eca025f2bd104…` (Beta 6.3.3과 동일 크기 — 추가 코드는 지연 청크)
- `dist/assets/PatchNotesModal-CytVoTkB.js` **44,391 B** / SHA-256 `7f487c7a2244a20c…` (6.3.3 43,662 B + 신규 항목 729 B)
- `dist/assets/GearKnightBattle-cqyFgZpW.js` **32,777 B** / SHA-256 `713a0d629dedb06c…` (6.3.3과 동일 크기 — import 경로만 변경)
- `dist/assets/index-BjZgWNhR.css` 38,042 B / SHA-256 `cc8a09ffe02f8de6…`(동일) · `dist/index.html` 1,745 B / SHA-256 `5954124dbc09e3c3…`
- 지연 청크: `BossBattle-DRNfp1D_.js` · `VoidBattle-B0cZNKKh.js` · `MirrorBattle-BpCff_D0.js` · `RotateNotice-Bd_D5O_D.js` · `achievementTrackers-BhG4anyp.js` · `gearKnightCurve-CaP2730I.js`

## 1. B 단독 최종 회귀 검증 (CMD-20261225-009 P1 · `85a062b`·B 코드 트리에서 실행)

- **B 단독 동일성 증거**: 릴리스 트리(B 코드만) env-less 빌드 `dist/assets/*` SHA-256 전체가 CMD-008 B 단독 실험 빌드 `dist-b`와 **바이트 동일** → CMD-008 B 단독 동등성(렌더러 524/524는 A·A+B, 실게임 152/152는 A·B·A+B 각각 독립 PASS 중 **B 152/152**·상태 diff 0·digest 22/22·타이틀 초상 14/14·안전 통로/검격 예고/판정 0 diff — `docs/data/gearknight-render-cmd008/equiv-game/b/result.json`, `compare-game-b.json`)와 성능 실측 재사용.
- **캐시 공유·순서·재입장**(`scripts/gearknightCacheReleaseQa.mjs` → `docs/data/beta-634/release/cache-share-qa.json`) **7/7**: 기어→크로노→기어→크로노 및 반대 순서(크로노→기어→크로노→기어) 각 새 페이지에서 전투 진입별 `document.createElement('canvas')` 증가 **[2,1,1,1]** → 첫 전투 +2(전투 캔버스 + 아레나 캐시 1개) · 이후 +1(전투 캔버스만) → 같은 아레나 캐시 공유·페이지당 최대 1개·재입장 추가 생성 0. 각 진입 tick 진행·연결 캔버스 480×480 1개·비투명 샘플 정상·콘솔/페이지 오류 0·실패 요청 0·DB 요청 0.
- **캐시 생성 실패 폴백**(`scripts/gearknightCacheFallbackTest.mjs` → `docs/data/beta-634/release/fallback-gearknight.json`) **7/7**: 기어 나이트 `?playtest=12`에서 control·getContext null·getContext throw·캐시 createElement throw 4시나리오 — `paintArena('full')` 폴백으로 tick 70→187 진행·프레임 변화·비백지·480×480·오류 0·실패 지점 호출 1회 고정(재시도 루프 없음).
- **기능 회귀 QA**(`scripts/gearRenderRegressionQa.mjs` → `docs/data/beta-634/release/regression-b-release.json`) **25/25**: 4보스 진입·BGM 5트랙·기어 나이트 4난이도+무한·연습 4패턴 강화형·SPA 재입장 캐시 추가 생성 0·최고 기록 복원·타이틀 초상·콘솔/페이지 오류 0·DB 0·Glitch 0.
- **정적·단위 검증(릴리스 커밋 `85a062b`)**: typecheck 0 · eslint src **0 errors**(기존 warning 1) · `npm test` **22스위트 5,958건 전부 통과** · frame-pacer **64/64** · vite build 성공 · dist glitch 0 · 음원 5트랙 SHA-256 불변(`chrono 244c7506…`·`gearknight 26bad07e…`·`mirror dac87311…08dd`·`title 280d1dba…`·`void 649d5956…`).
- **최종 빌드 대표 성능 회귀(5회 중앙값 · headless Chromium 소프트웨어 래스터·모바일 모사)** — `docs/data/beta-634/release/perf-b-final/`, `trace-b-final.json`: mobile 4× **FPS 38.58**(steps/s 38.03 · 콜 4,520.9 · 작업 4.23ms · p95 33.4ms · >33ms 77) · lowend 6× **FPS 25.00**(steps/s 24.57 · 콜 4,426.9 · 작업 6.73ms · p95 50.1ms · >33ms 140) · Paint 모바일 4× 3회 중앙값 **20.64ms**(rAF p95 33.4 · FireAnimationFrame 3.78ms). CMD-008 B 실험(38.88/25.00 FPS · Paint 21.09ms)과 동일 범위.
- **동등성(CMD-008 B 단독, `dist-b` = 릴리스 빌드와 바이트 동일)**: 렌더러 합성 524건 중 B 해당분 전부 일치 · 실게임 152/152 SHA-256 완전 일치·상태 diff 0·digest 22/22·타이틀 초상 14/14(400×320 dpr2·rage 3종·tick 5종).

## 2. 라이브 스모크 — 12항목 · 34체크 × Pages·Vercel (`scripts/beta634LiveQa.mjs`)

| 사이트 | 결과 | 시각(KST) | 스크린숏 | 원자료 |
|---|---|---|---|---|
| GitHub Pages | **ok: true (34/34)** | 08:02:47–08:03:09 | `docs/data/beta-634/live/` 14장 | `docs/data/beta-634/live/result.json` |
| Vercel | **ok: true (34/34)** | 08:03:09–08:03:31 | `docs/data/beta-634/live/vercel/` 14장 | `docs/data/beta-634/live/vercel/result.json` |

- ① 타이틀 `Beta 6.3.4` · 패치노트 최상단 Beta 6.3.4 「기어 나이트 전투 배경 렌더링 최적화」 `성능` · `2026.12.25 07:49 KST` · 승인 5항 전부 일치 · 임의 수치 없음 · 총 35개 항목(6.3.3 `06:19 KST`·6.3.2 `02:01 KST` 소급 없음)
- ② 패치노트 동적 로딩: 미열기 청크 0 → 최초 열기 1 → 재열기 누적 1 · 닫기/재열기 정상
- ③ 4보스 로스터·초상화 정상(타이틀·카드 4장 모두 비어 있지 않음) · Glitch 0
- ④ 기어 나이트 불가능 진입·진행 tick 64→95 · 480×480 · 아레나 배경 비투명 20,946 · 눈금 링 금색 3,059/18,864 · 테두리 금색 · 모서리 장식 · 프레임 변화
- ⑤ 기어 나이트 1차 진입 비표시 캔버스 getContext +1(캐시 생성) · 재입장 +0(캐시 추가 생성 없음) · 재입장 tick 61 · 아레나 정상
- ⑥ 모바일 390×844: 가로 넘침 0 · 전투 캔버스 정사각·뷰포트 내 온전히 표시
- ⑦ 크로노·보이드·미러 진입·진행 · **각 캔버스 생성 +1(전투 캔버스만)·비표시 캐시 생성 +0** → 같은 아레나 캐시 공유
- ⑧ 설정 모달 열기/닫기 정상 · 최고기록 localStorage `42초` 복원
- ⑨ `mirror.mp3` 200 · 950,482 B · 디코드 59.350204초 · 재생 시작 1회 · 5트랙 크기 유지
- ⑩ 콘솔/페이지 오류 0 · 실패 요청 0 · ⑪ 운영 DB 쓰기 0(Pages GET 10 · Vercel GET 0) · ⑫ Glitch 0

## 3. 롤백 기준·미검증

- **롤백 기준: Beta 6.3.3 `bd22a39`**(배포 직전 정상 main `ceefd94`) — `git revert 85a062b 0c95f4b 7f5532e 5c21776` 후 일반 push(force 금지). 코드만 되돌리려면 `5c21776` revert(릴리스 표기·패치노트는 별도 판단).
- **미검증 유지**: 사람 직접 플레이·청취 · Android/iOS 실기기(모바일 모사는 headless Chromium 소프트웨어 래스터·CPU 스로틀) · Firefox/WebKit · 물리 120/144Hz · 장시간(10분+) 생존.
- GPT 기술 검수·배포 후 검수 기록: `docs/GPT_TO_PICKLE.md` 하단 · `docs/GEARKNIGHT_RENDER_OPT_CMD008_20261225.md` §8~§9.

## 4. GPT 배포 후 최종 검수 (2026-12-25 08:1x KST)

- **합격 — `LIVE_VERIFIED / RELEASE_ACCEPTED / COMPLETED`** ("Beta 6.3.4 라이브 배포 최종 검수 합격이야. B 단독 채택 지시와 배포 전 보완 사항이 정확하게 반영되었어."). Actions·릴리스 변경 파일·Pages/Vercel 34/34·캐시 공유 7/7·폴백 7/7·5,958/5,958·DB 0 직접 확인, 자율 배포 게이트 10항 합격, 추가 수정·재배포 불필요. `CMD-20261225-009` 종료.
- **다음 작업 `CMD-20261225-010` — 기어 나이트 렌더링 최적화 2차: 래스터 비용 절감**(기준 Beta 6.3.4 `85a062b` · 브랜치 `tmp/gearknight-raster-opt-cmd010` · worktree `/workspace/BBS_gearknight_raster_cmd010` · 후보 A 던져지는 기어 외형 제한적 래스터 캐시 · 후보 B 회전기어 그라디언트 중복 생성 감소 · 목표 mobile 42.4+·lowend 27.5+·Paint 18.58ms 이하 · 채택 시 Beta 6.3.5 후보) — **기록·보고만, 착수는 다음 사이클**.
