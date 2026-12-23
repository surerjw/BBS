# Glitch 1차 Vercel Preview — 배포·검증 기록 (2026-12-21, CMD-20261221-006 승인 범위)

- 작성: 2026-12-21 (Asia/Seoul) · CLOCK TOWER 개발·QA 담당 피클
- 대상: 브랜치 `glitch-v1` (`origin/glitch-v1`) — Glitch 1차 구현 + 최신 `origin/main`(Mirror Beta 6.1.0) 문서·코드 머지 포함
- **Preview URL**: https://bbs-chrono-git-glitch-v1-surerjw.vercel.app/
- **접속 보호**: Vercel Deployment Protection(Vercel Authentication) — Vercel 계정 로그인(이메일 코드) 필요. 링크만으로는 로그인 화면이 뜬다. 보호는 임의로 해제하지 않는다.
- 상태: **Ready** · 검증 대상 배포 `5pkUyKSyf21gMyEew1FeuR28D9bF`(커밋 `cc50678`) · canonical URL은 이후 문서·QA 스크립트만 추가한 커밋(`3e9d476`)을 가리킨다(게임 코드·앱 번들 동일).

## 1. Preview를 플레이 가능하게 만든 수정

- `vite.config.ts`의 `base: '/BBS/'`(GitHub Pages용) 때문에 Vercel 루트(`/`)에서 `/BBS/assets/*.js`·`.css`가 404 → **흰 화면**이었다.
- `vercel.json` 추가(Preview 전용 보정): `/BBS/(.*)` → `/$1` rewrite. 앱 빌드 설정(`base`, 빌드 명령)은 바꾸지 않았고 GitHub Pages(`/BBS/`)에는 영향 없음. `glitch-v1`에만 있음.
- `GLITCH_DB_ENABLED=false` 유지(코드 변경 0줄) · 운영 DB 변경 0 · `main`·`n3-client-integration-prep` 무영향.

## 2. 자동 검증 (Playwright, 실제 Preview URL)

- 스크립트: `scripts/glitchPreviewQa.mjs` (`QA_STATE`로 Vercel SSO 쿠키 storageState 주입 · 쿠키 파일은 저장소·작업물에 남기지 않음)
- 결과: `docs/data/glitch-preview-20261221/result.json` · 스크린숏 13장 · 실행 시각 `startedAt` 2026-12-21T10:14:02Z / `finishedAt` 10:14:47Z · 커밋 `cc50678` · deployment `5pkUyKSyf21gMyEew1FeuR28D9bF`

| 항목 | 결과 |
| --- | --- |
| 타이틀 표기 | `Beta 6.1.0` |
| 보스 선택 | **글리치** 선택 가능 — `깨진 신호의 수호자 글리치` |
| 난이도 버튼 | **쉬움·보통·어려움 3개만** (불가능·무한 없음) · 패턴 연습 버튼 숨김 |
| PC 보통 전투 | 1→2→3→4단계, 규칙 카드 `R2`(2단계) → `R4`(3단계) → `R3`(4단계), 반격 4회 성공 → **34.4초(34,411ms) 승리** · 60fps |
| 모바일(390×844) | 진입·전투, HUD 넘침 0(canvas 372px), `visibilitychange` 일시정지(clock 정지)·계속하기 복귀 정상 |
| 원시 콘솔 오류 | 2건 — 모두 미구현 BGM `glitch.mp3` HTTP 404 2건(PC 보통·모바일 각 1회) |
| 예외(설계된 것) | 미구현 BGM `glitch.mp3` 404(미러 `mirror.mp3` 폴백, `sound.ts` `BGM_FALLBACK.glitch='mirror'`) · 예상 HEAD 취소 1건(`expectedNonFatal`에 별도 기록) |
| 필터 후 오류 | 이를 제외한 게임/JS 오류 **0** · 페이지 오류 0 · 실패 요청 0 · HTTP 404는 BGM 2건 (result.json `consoleErrorsRaw`/`expectedNonFatal`/`consoleErrors` 분리) |
| DB | **쓰기 0건**(POST/PATCH/PUT/DELETE 0) · 읽기만 `clock_tower_records` GET 4회(200, 타이틀 최근 기록 8건) |

## 3. 스크린숏

- `01-title-glitch-selected.png` — 글리치 선택·난이도 3종
- `pc-normal-00-intro.png` → `pc-normal-stage1-attack.png` → `pc-normal-stage2-card.png`(R2 탄이 돌아온다) → `pc-normal-stage2-attack.png` → `pc-normal-stage3-card.png`(R4) → `pc-normal-stage3-attack.png` → `pc-normal-stage4-card.png`(R3) → `pc-normal-stage4-attack.png` → `pc-normal-99-victory.png`
- `mobile-01-battle.png` · `mobile-02-paused.png`

## 4. 미검증·참고

- 사람 플레이 0판(체감 난이도·카드 판독) · 안드로이드 실기기 0회 · 사운드 청취 미실시(`glitch.mp3` 없음 → 미러 트랙 폴백).
- Glitch Playwright 검증은 자동 조작이다. 체크리스트는 `docs/GLITCH_V1_USER_CHECKLIST.md`.
- Preview 검증을 위해 Vercel 계정 이메일로 온 로그인 코드 1회를 사용했다(계정 설정 변경 없음, 자격증명·쿠키·코드는 문서·저장소에 남기지 않고 쿠키 파일은 검증 후 삭제).
