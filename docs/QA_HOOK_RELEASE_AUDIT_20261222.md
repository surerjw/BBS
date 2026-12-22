# QA 훅·릴리스 무결성 감사 — P0-B (CMD-20261222-002, 2026-12-22)

**결론: 실제 결함 없음 → 게임 코드 변경 0.** 읽기 전용 진단 훅은 기존 정책상 허용 범위이며 결과·HP·clock·기록을 바꾸는 경로가 없다. QA 빌드 분리(`VITE_QA_HOOKS`)는 제안으로만 남긴다.

## 1. 런타임 훅 인벤토리
| 훅/URL | 위치 | 내용 | 영향 |
|---|---|---|---|
| `window.__clockTowerAudio` | `src/game/sound.ts:1000`~ (git `f65edc7`부터) | `{state, settings, bgm, play(name)}` | SFX 재생만 — 점수·기록·전투 무변경 |
| `window.__mirrorBattle = {read}` | `MirrorBattle.tsx:649` (cdccf1e부터, P1-1에서 read 필드 `pausedFrom, transitionFrames, px, py, keys, joystick` 추가) | **읽기 전용 스냅샷** | 상태 변이 API 없음 |
| `window.__glitchBattle = {read}` | `GlitchBattle.tsx:337` (4ece591부터) | **읽기 전용 스냅샷** | 상태 변이 API 없음 |
| `?playtest=8|10|12` | `src/game/playtest.ts` `parsePlaytestLaunch` | 기어 나이트 사이클 연습 | `recordTarget:'none'`, TEST 배지, 기록/업적 미반영 |
| `?playtest=rampage` / `?playtest=mirror-rampage` | 동일 | 불가능 폭주/미러 폭주 연습 | `recordTarget:'none'`, TEST 배지, 기록 미반영 |
- 중복 param 거부, 그 외 값 `null`. 다른 window 훅·디버그 URL 플래그 없음(소스 grep).
- **분류**: 읽기 전용 순수 스냅샷·연습 실행은 합격 기준 충족. 결과/HP/clock/기록 변경·강제 클리어·기록 우회 API **0**.

## 2. dist 산출물 검사 (glitch-v1 빌드 + mirror-rework 빌드)
- glitch-v1 dist 문자열: `__glitchBattle` 2회·`__mirrorBattle` 2회·`__clockTowerAudio` 1회 존재(빌드 산출물 코드 내, 외부 노출 비밀 없음).
- 비밀/디버그 잔존 0: `dummy-p01`·`not-a-url`·`fake.local`·`playtest=`·`service_role`·`VITE_SUPABASE` 0건.
- dist 파일 구성: `index.html`, `favicon.svg`, `og-image.png`, `audio/*.mp3` 5개(chrono/gearknight/mirror/title/void), `assets/index-*.js/css`만 — docs/tests/QA 출력 포함 0.
- 최신 빌드: mirror-rework `index-BFU_75Ad.js` 493.93kB(gzip 144.40kB)+`index-DUogHkic.css` 37.41/6.79 · glitch-v1 `index-4XqVxKn8.js` 520.60kB(gzip 151.55kB)+`index-D7I7bqtM.css` 37.96/6.91.

## 3. 제안(코드 변경 0): QA 빌드 분리
- `VITE_QA_HOOKS=1` 빌드에서만 훅·playtest 파서를 포함하고 프로덕션 빌드에선 dead-code 제거; QA 스크립트는 QA 빌드만 사용. 장점: 프로덕션 공격면 0. 비용: CI 빌드 2종·QA 스크립트 env 정비. 현 훅은 읽기 전용이라 긴급도 낮음.

## 4. 브랜치 차이·통합 리허설
- 공통 동일 파일 10개(해시 동일): `MirrorBattle.tsx`, `PatchNotesModal.tsx`, `supabaseClient.ts`, `battleLifecycleQa.mjs`, `smallMobileQa.mjs`, `visibilityFlashQa.mjs`, `recordsIntegrityQa.mjs`, `recordsIntegrity.test.ts`, `mirrorEdge.test.ts`, `vercel.json`.
- 차이: `package.json`, glitch 전용 `GlitchBattle.tsx`·`glitchBoss.ts`·`glitchRender.ts`·`tests/glitchBoss|glitchDraft|soundBgm.test.ts`·glitch QA 스크립트, mirror 전용 `BossBattle/GearKnight/Void` 계열·`mirrorBoss.ts`·`vercelRewriteQa.mjs`·`balanceCompareReport.ts`, 양쪽 `refreshRateQa.mjs`·`longRunPerfQa.mjs`.
- 임시 worktree `/workspace/BBS_integration_rehearsal`(branch `tmp/quality-integration-20261222`, `b5793a6`, 저장소 밖 symlink node_modules): mirror-rework+glitch-v1 머지. 충돌 3건 해소(`package.json`→glitch superset, `docs/CHANGELOG.md`→양쪽 top entry 병합, `docs/QUALITY_CYCLE_20261222.md`→양쪽 append). 리허설: typecheck·build(`index-DGRkyQOZ.js` 519.85kB)·단위(glitchBoss 627·sound 70·records 55·glitchDraft 862·mirrorEdge 490·mirrorRender 47·mirrorBattle 122·mirrorRampage 31)·브라우저 smoke(soundBgm 통과·glitchDraftAccessQa 16/16·recordsIntegrityQa[mirror] 15/15). **리허설은 품질 기준 시점이며, 이후 CMD-003 밸런스 커밋(651f7ed)·P1-B 스크립트는 별도 main 미반영.**
- 미접촉: `n3-client-integration-prep`, `BBS_preview_fix`, `surerjw/zero`.

## 5. 릴리스 무결성 체크리스트 (승인 전 금지 항목 명시)
- [ ] `origin/main` 머지·푸시는 **승인 후에만** (현재 로컬 브랜치 커밋만; main `66f3603` 불변)
- [ ] Vercel 배포·환경변수·보호 설정 변경은 **승인 후** (로컬 `vercel.json` rewrite는 mirror-rework에만 기존 커밋)
- [ ] Supabase 운영 DB 변경·접근·키 조회·공개 **금지**(로컬 DB mock QA만)
- [x] dist에 비밀·QA 산출물·테스트 파일 미포함
- [x] 런타임 훅은 읽기 전용, 기록 우회 경로 0
- [x] Mirror/Glitch 로컬 빌드·typecheck·eslint 오류 0
- [ ] 사람 실플레이·안드로이드 실기기·사운드 청취·색맹 판독 — **미검증 유지**
- [ ] 물리 120Hz 디스플레이·Firefox/WebKit(컨테이너에 Chromium만 설치) — **미검증**
