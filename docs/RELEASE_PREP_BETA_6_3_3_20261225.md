# Beta 6.3.3 출시·라이브 배포 기록 — CMD-20261225-006 / CMD-20261225-007 (2026-12-25, 자율 배포)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 지시: `CMD-20261225-006`(크로노 아레나 정적 배경 렌더링 캐시 최적화) → GPT 기술 검수 **`TECH_QA_ACCEPTED / CANDIDATE_A_ADOPTED / RELEASE_AUTHORIZED_AFTER_FINAL_GATES`** → `CMD-20261225-007`(Beta 6.3.3 최종 릴리스 및 라이브 검증) → **자율 배포**(마스터 계획서 자율 배포 규칙, 승찬님 별도 배포 승인 불요)
- 기준 라이브(직전 정상 롤백 기준): 릴리스 코드 **`3523ce2`** · 문서 `72310e8` · **Beta 6.3.2**
- 배포 결과: **Beta 6.3.3 라이브 배포 완료** — GitHub Pages·Vercel 라이브 스모크 **34개 체크 전부 통과**(`result.json` 각 `ok: true`)
- 🕒 **릴리스 게시 시작 시각(게임 내 패치노트 표기, KST)**: **`2026.12.25 06:19 KST`** — Beta 6.3.3 버전 표기·패치노트 반영을 시작(값 기록)한 시각 · 릴리스 커밋 `bd22a39` 06:24:49 KST · push 06:24:58 KST · 배포 완료 06:26:01 KST (`#8259` 확정 규칙: `YYYY.MM.DD HH:MM KST` · 하이픈 금지)

## 0. 커밋 체인·배포

| 순서 | 커밋 | 내용 |
|---|---|---|
| 기준 | `72310e8` | `origin/main` Beta 6.3.2 문서(릴리스 코드 `3523ce2`) |
| 코드 | **`38f365a`** | `perf(chrono): 아레나 정적 하단 레이어 오프스크린 캐시 (CMD-20261225-006)` — `src/game/render.ts`(+161/−73) · `src/components/BossBattle.tsx`(+2/−2) |
| 문서 | `d323c2f` | 보고서 `docs/CHRONO_ARENA_CACHE_CMD006_20261225.md` · 원자료 `docs/data/chrono-cache-cmd006/` · 하네스 `scripts/chronoCache*.mjs`·`commonPerfAudit.mjs`·`compareChronoCacheEquiv.py` · GPT 보고 |
| 문서 | `aa1b92a` | GPT 검수 합격·CMD-007 기록 · 배포 직전 보완 3종(흔들림 계약·폴백 실동작 7/7·메모리/모사 표현) |
| **릴리스** | **`bd22a3949cfb82a797ddd0935bbb447f3159502c`** | 타이틀 `Beta 6.3.2` → **`Beta 6.3.3`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.3`** 「크로노 전투 배경 렌더링 최적화」 승인 5항 · 태그 `성능` · **`2026.12.25 06:19 KST`** |

- push: `72310e8..bd22a39` **일반 fast-forward push**(force push 0, 태그 삭제 0). 배포 직전 `git fetch origin`으로 `origin/main` == `72310e8`·fast-forward 가능 확인.
- **GitHub Actions `Deploy to GitHub Pages` run `51669655417`** (`bd22a39`) — **success**. created 21:24:58Z(06:24:58 KST) · build 21:25:05–21:25:35Z(**06:25:05–06:25:35 KST**) · deploy 21:25:50–21:26:01Z(**06:25:50–06:26:01 KST**) · completed 21:26:02Z(**06:26:02 KST**).
- GitHub Pages 라이브: `index-BskMHbVu.js` decoded **394,478 B** / encoded 117,374 B / transfer 117,674 B (Beta 6.3.2 `index--goH7TvZ.js` 394,478 B와 동일 크기 — Supabase env 포함 Actions 빌드, 추가 코드는 지연 청크) · 패치노트 청크 `PatchNotesModal-CzahrMdY.js` · 응답 last-modified `Thu, 24 Dec 2026 21:25:55 GMT`(06:25:55 KST).
- Vercel 라이브: `index-ed4maNxK.js` **269,957 B** decoded / encoded 85,299 B (로컬 env-less 빌드와 바이트 동일) · 패치노트 청크 `PatchNotesModal-DCMN746p.js` · 응답 last-modified `Thu, 24 Dec 2026 21:26:20 GMT`(06:26:20 KST).
- 포함 범위: `src/` 최종 변경 2파일(코드 `render.ts`·`BossBattle.tsx` + 릴리스 표기 `TitleScreen.tsx`·`PatchNotesModal.tsx` 데이터 항목). `GearKnightBattle.tsx`·`VoidBattle.tsx`·`MirrorBattle.tsx`·`App.tsx`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·`effects.ts`·`counter.ts`·`bullets.ts`·`chronoCurve.ts`·`public/audio/*`·`package.json`·`tests/` 0바이트 diff. DB·Vercel env·Glitch·Root·기어 나이트 최적화 변경 0. `BBS_common_perf_cmd005`·`BBS_settings_cmd004` 기존 worktree 미수정.

### 0-1. 릴리스 빌드(env-less, `bd22a39`)

- `dist/assets/index-ed4maNxK.js` **269,957 B** / gzip(level 9) 82,268 B / SHA-256 `5ca246425b14ad817963a156197a6faa131d947c77ffabdaf44a4a5d9e481e4a` (Beta 6.3.2 269,957 B와 동일 크기)
- `dist/assets/PatchNotesModal-DCMN746p.js` **43,662 B** / gzip 15,250 B / SHA-256 `e96a15105c506a757223d50eb9708b6d1676ccba1713f5b04c4adf46d413dbc2` (6.3.2 42,958 B + 신규 항목 704 B)
- `dist/assets/index-BjZgWNhR.css` 38,042 B / SHA-256 `cc8a09ffe02f8de63181e3603a2f86be4947a8054abea66c8dd3f9d5aec5ab96`(6.3.2와 동일) · `dist/index.html` 1,745 B / SHA-256 `a5ffba76181070e9e6213c8e48527bcf5a666e853d3680a73d2a5361ff9a26f5`
- 지연 청크: `BossBattle-BGFWUnMq.js` 35,141 B · `GearKnightBattle-DOQXsyzs.js` 32,777 B · `VoidBattle-CDfdD3W0.js` 48,951 B · `MirrorBattle--4nCOyyX.js` 53,981 B · `RotateNotice-C7TSWcuP.js` 22,236 B(6.3.2 21,720 B + 캐시 코드 516 B) · `achievementTrackers-DR3hubeX.js` · `gearKnightCurve-CaP2730I.js`
- `dist/` glitch/글리치 문자열 0 · `dist/audio` 5트랙 SHA-256 = `public/audio` 불변(chrono `244c7506…5cb3f0f` · gearknight `26bad07e…f99bc7` · mirror `dac87311…2d08dd` 950,482 B · title `280d1dba…6d31fc06` · void `649d5956…69334a`)

## 1. 최종 검증 (릴리스 커밋 `bd22a39`에서 재실행)

| 검증 | 결과 |
|---|---|
| `npm run typecheck` | 통과 (0 errors) |
| `npx eslint src` | **0 errors** (기존 warning 1 `BossBattle.tsx:1234` 동일) |
| `npm test` 22스위트 | **22/22 스위트 · 5,958건 전부 통과** (nickname 76 · auth 67 · chrono 404 · achievements 51 · void 545 · void-fade 37 · gear 81 · playtest 91 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · void-dodge 51 · void-endless 104 · mirror 984 · mirror-generator 255 · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · sound 139 · records 89 · records-weblocks 197 · mirror-edge 490) |
| `npm run test:frame-pacer` | **64/64** |
| `npx vite build` (env-less) | 성공 — 위 §0-1 빌드 · `beta 6.3.3` 포함 · `2026.12.25 06:19 KST` 포함 |
| 음원 5트랙 SHA-256 | public = dist = 기준선 **불변** |
| Glitch | 미포함 · 0줄 |
| CMD-006 동등성 | 동일 tick **136/136 SHA-256 픽셀 완전 일치** · 상태 136/136 · 전 tick digest 17/17 · 기어 나이트 0 diff (`docs/CHRONO_ARENA_CACHE_CMD006_20261225.md` §2) |
| CMD-006 회귀 QA | **24/24** (4보스 진입·크로노 4난이도+무한·연습 4패턴·재입장 캐시 추가 0·기록 복원·오류 0·DB 쓰기 0) |
| 배포 직전 보완 ② 폴백 실동작 | **7/7** — 실패 주입 4시나리오(`fallback-qa.json`): `paintArena('full')` 복귀 · 흰 화면·오류 0 · 재시도 루프 없음 |
| 배포 게이트 10항 | 충족 — 최신 `origin/main`(`72310e8`) 기준·fast-forward, 변경 범위 2파일·포함 커밋 SHA 명시, 객관적 개선 근거(전후 5회 실측+136/136 동등성), 정적·단위 검증, 기존 기능 비회귀(4보스 0줄·음원 SHA·기록), 운영 DB 쓰기 0, GPT 검수 합격(`TECH_QA_ACCEPTED`), 버전·패치노트 승인 문구·`2026.12.25 06:19 KST`(#8259), 롤백 기준 `3523ce2`·절차 기록, 라이브 스모크 계획·실행 |

## 2. 라이브 스모크 (GPT CMD-20261225-007 라이브 필수 검증 12항목) — Pages·Vercel 모두 통과

`scripts/beta633LiveQa.mjs` → `docs/data/beta-633/live/result.json` · `docs/data/beta-633/live/vercel/result.json` (각 `ok: true`, **34/34 checks true**, 스크린숏 각 14장)

- 실행 시각: Pages 21:29:14–21:29:37Z(**06:29:14–06:29:37 KST**) · Vercel 21:29:41–21:30:04Z(**06:29:41–06:30:04 KST**)
- 모바일 뷰포트 390×844 · headless Chromium 131 · 실제 배포본.

| # | 항목 | GitHub Pages `https://surerjw.github.io/BBS/` | Vercel `https://bbs-chrono.vercel.app/` |
|---|---|---|---|
| — | HTTP | 200 | 200 |
| 1 | **버전·패치노트 Beta 6.3.3·승인 5항·KST 시각** | 타이틀 **`Beta 6.3.3`** · 패치노트 최상단 **`Beta 6.3.3`** 「크로노 전투 배경 렌더링 최적화」 태그 `성능` · 날짜 **`2026.12.25 06:19 KST`** · 승인 5항 전부 일치 · 임의 수치 없음 · 총 **34개** 항목(기존 33개 유지, `Beta 6.3.2` = `2026.12.25 02:01 KST`, `Beta 6.3.1` = `2026.12.25` 소급 없음) · 번들·청크에 `Beta 6.3.3`·제목·시각 포함 | 동일 |
| 2 | **패치노트 동적 로딩 유지** | 콜드(보스·지연·mp3 0) → 유휴 후 기본 보스만 · 미열기 `PatchNotesModal-*.js` 요청 **0** → 최초 열기 **1회**(`PatchNotesModal-CzahrMdY.js`) → 닫기·재열기 누적 **1**(중복 0) | 동일(`PatchNotesModal-DCMN746p.js`) |
| 3 | **기존 3보스 정상 진입·진행** | 기어 나이트·보이드·미러(불가능) 진입, tick/clock 증가(90→/89→/79→), 480×480 · 각 보스 캐시 생성 0 | 동일 |
| 4 | **크로노 전투 정상 진입·진행** | 크로노 불가능 진입 tick 63 → 0.4초 후 95 (실제 rAF 진행) · 4보스 로스터(글리치 0)·초상화 정상 | 동일(63 → 95) |
| 5 | **크로노 배경 눈금·분침·초침·테두리 정상** | 캔버스 480×480 비어 있지 않음(비투명 샘플 20,946) · 눈금/문자판 링(158~176px) 금색 픽셀 **1,177/18,864** · 테두리 금색(상·하·좌·우) · 모서리 장식 3점 금색([141,130,86]·[140,130,86]·[197,172,91]) · 0.5초 뒤 프레임 SHA 상이(시곗바늘 이동) | 동일(링 1,166 · 모서리 동일값) |
| 6 | **크로노 재입장 캐시 추가 생성 없음** | 1차 진입 canvas +2(전투+캐시)·비표시 캔버스 getContext +1 → 재입장 비표시 캔버스 getContext **+0** · 재입장 후 배경 링 1,149·테두리 정상·tick 64 | 동일(링 1,173·tick 61) |
| 7 | **모바일 화면 가로 넘침·배경 잘림 없음** | innerWidth 390 = scrollWidth **390** · 캔버스 rect {x:16, y:267, w:358, h:358} (정사각·뷰포트 내 온전히 표시) | 동일 |
| 8 | **설정·기록 기존 동작 유지** | 설정 다이얼로그 열기/ESC 닫기 정상 · 최고 기록 localStorage(`clocktower.records.best.v1`) 복원 → 타이틀 `42초` 표시 · 기록 키 파싱 1건 | 동일 |
| 9 | **기존 BGM 5트랙 유지·미러 59.35초** | `mirror.mp3` 200·950,482 B·디코드 59.350204초·재생 시작 1회 · 5트랙 크기(chrono 1,393,101 · gearknight 1,393,101 · mirror 950,482 · title 1,393,101 · void 2,148,765) 전부 유지 | 동일 |
| 10 | **콘솔·페이지 오류 0** | 오류 0 · 실패 요청 0 | 오류 0 · 실패 요청 0 |
| 11 | **운영 DB 쓰기 0** | 쓰기 **0** · 읽기 GET 9회만(Pages Actions 빌드는 Supabase env 포함) | 쓰기 **0** · GET 0(Vercel env-less 빌드, 기존과 동일) |
| 12 | **Glitch 라이브 미포함** | 타이틀 텍스트 0 · `__glitchBattle` 없음 · 번들·패치노트 청크 0 · 로스터 4보스 | 동일 |

- 스크린숏: `docs/data/beta-633/live/` 14장(`01-title-beta633` · `01b-title-beta633-version` · `02-patch-notes-beta633` · `02b-patch-notes-reopen-beta633` · `03-boss-roster-beta633` · `04-chrono-battle-beta633` · `05-chrono-reentry-beta633` · `06-gearknight-beta633` · `07-void-beta633` · `08-mirror-beta633` · `09-back-to-title-beta633` · `10-settings-beta633` · `11-records-restored-beta633` · `12-mirror-battle-beta633`) + `docs/data/beta-633/live/vercel/` 14장.

### 2-1. 라이브 스모크 방법 메모

- 첫 실행에서 `arenaCornerDeco` 샘플 좌표(모서리 장식선 밖)·재입장 `canvasCreate` 카운트(타이틀 복귀 시 초상화 캔버스 재생성분 포함)·설정 모달 선택자(native `<dialog>`라 `[role="dialog"]` 불일치) 3건이 계측 문제로 false/중단 → 스크립트만 수정(앱 아님) 후 재실행에서 34/34. 재입장 캐시 검증은 "비표시 캔버스 `getContext` 호출 증가 0"으로 판정.
- `05…reentry` 결과의 `canvasCreateDelta 6`은 타이틀 복귀 시 초상화 캔버스(타이틀·로스터 4장) 재생성분이며 캐시와 무관(비표시 캔버스 `getContext` 증가 0, 재입장 프레임 렌더 동일).

## 3. 시각 기록 (KST)

| 사건 | 시각 |
|---|---|
| 릴리스 게시 시작 시각(패치노트 표기 · `#8259`) | **2026.12.25 06:19 KST** |
| 릴리스 게시 시작(버전 표기·패치노트 반영값 기록) | 2026-12-25 06:19 KST — 이 시각을 게임 내 패치노트에 표기 |
| 릴리스 커밋 `bd22a39` 생성 | 2026-12-25 06:24:49 KST |
| `origin/main` push `72310e8..bd22a39` | 2026-12-25 06:24:58 KST 전후 (Actions run created 06:24:58) |
| GitHub Actions run `51669655417` build | 06:25:05–06:25:35 KST |
| GitHub Actions deploy | 06:25:50–06:26:01 KST (completed 06:26:02) |
| Pages 응답 last-modified | 06:25:55 KST |
| Vercel 응답 last-modified | 06:26:20 KST |
| 라이브 스모크 Pages | 06:29:14–06:29:37 KST |
| 라이브 스모크 Vercel | 06:29:41–06:30:04 KST |
| 문서 기록 push | 아래 커밋(별도 기록) |

## 4. 롤백 기준·절차

- **롤백 기준**: 직전 정상 라이브 **Beta 6.3.2** · 릴리스 코드 **`3523ce2`** · 배포 직전 정상 `origin/main` **`72310e8`**.
- **절차**(force push 금지): ① `git revert bd22a39`(Beta 6.3.3 버전 표기·패치노트 항목 제거) ② `git revert 38f365a`(크로노 아레나 캐시 코드 제거 — `render.ts`·`BossBattle.tsx`) ③ 일반 push → Actions success → 라이브 스모크(Beta 6.3.2 표기·패치노트·4보스) → 문서·GPT 보고. 문서 커밋(`d323c2f`·`aa1b92a`·이 문서)은 런타임 무관, 되돌리지 않아도 된다. 실제 배포 이후 롤백 시 버전 표기·패치노트까지 포함해 복구 범위를 결정한다.

## 5. 미검증 유지

- 사람 직접 플레이 체감·청취 · Android/iOS 실기기(모바일 모사는 headless 소프트웨어 래스터·CPU 스로틀) · Firefox/WebKit · 물리 120/144Hz · 장시간(10분+) 생존 · 보스 완료 판정(승찬님 직접 플레이로만).

## 6. GPT 배포 후 최종 검수 — **합격** (2026-12-25 06:4x KST · 스레드 응답)

- **판정: "Beta 6.3.3 라이브 배포 최종 검수 합격이야."** · **최종 상태 `LIVE_VERIFIED / RELEASE_ACCEPTED / COMPLETED`** · "이번 배포에 대한 추가 수정이나 재배포는 필요 없어."
- GPT가 직접 확인: GitHub Actions build·deploy 성공, 릴리스 커밋 `bd22a39` 변경 파일, Pages·Vercel 라이브 검증 원자료(34/34 · 34/34), 갱신된 마스터 자율 실행 계획서. **자율 배포 게이트 10항 전 항목 합격 · 배포 직전 보완 사항 3종 합격**(흔들림·캐시 경계 계약 / 폴백 실동작 7/7 / 메모리·측정 한계 표현).
- 시각 기록 지침: 게임 내 패치노트의 게시 시작 시각(`06:19 KST`)과 Actions 실행 시각(`06:24:58 KST`)을 구분해 기록한 것을 확인, 앞으로도 게시 시작 시각은 실제 작업 로그 근거로 기록.
- 이번 검수는 Actions·라이브 원자료 직접 확인 기반이며 테스트 전체 재실행·실기기 플레이는 아님(미검증 항목 유지). `CMD-20261225-007` 종료 → **`CMD-20261225-008`(기어 나이트 렌더링 구조 최적화 1차 — 반복 기하 경로 캐시)** 확정 — **이번 사이클은 기록·보고만**, 상세 `docs/GPT_TO_PICKLE.md` 하단.
