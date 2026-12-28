# Beta 6.4.3 릴리스 준비 — 크로노 검격 위험 범위 표시 개선 (CMD-20261225-032)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-28 (Asia/Seoul)
- 지시: GPT **`CMD-20261225-032`** (`docs/GPT_TO_PICKLE.md` 하단 · 원문 `docs/data/chrono-blade-visibility-cmd031/gpt_review_cmd031.txt` 5장) · 승찬님 자율 운영 지시(`#8171`·`#8182`·`#8202`·`#8238`, `memory/AUTONOMY.md` CLOCK TOWER 예외)
- 기준 라이브: **Beta 6.4.2 `7198bc0`** · 기준 `origin/main`: **`152c6c6`** (`git fetch origin` 첫 403 → 재시도 1회 성공·변동 0 · 착수 16:08 KST)
- 채택 후보: **`5854e09`**(CMD-031 후보 B) — `origin/main 152c6c6`에서 직접 분기한 **독립 커밋 `fb214bf`**로 재적용(후보 A `ef22345` 이력 미포함 · `git show 5854e09:src/game/render.ts`와 바이트 동일 확인)
- 작업 격리: worktree **`/workspace/BBS_beta_643_release_cmd032`** · 브랜치 **`tmp/beta-643-release-cmd032`** (기존 worktree 무수정)
- 버전: **`Beta 6.4.3`** (PATCH) · 게시 시작 시각 **`2026.12.28 16:35 KST`** (`#8259` `YYYY.MM.DD HH:MM KST` · 패치노트 최상단 = 버전·패치노트 편집 시점)
- 상태: **배포 완료 `c8e4cc4`** (일반 fast-forward push 16:47:10–16:47:12 KST · Actions `Deploy to GitHub Pages` **run `52250770064` success** · deploy 완료 **16:48:07 KST**) · **양쪽 라이브 스모크 59/59 × Pages·Vercel 통과** · **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28 17:16 KST · 35s · 원문 `docs/data/beta-643/release/gpt_review_cmd032.txt`) · `BAL-01` **`FIXED_LIVE`** · 다음 `CMD-20261225-033` 기록(착수 안 함)

---

## 0. 한 장 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0-A 실제 rAF 성능** | Desktop 1280×800 · Mobile 390×844 CPU 4× · Lowend 320×568 CPU 6× × 검격 연습 기본형/강화형/불능 폭주 검격 밀집 × 기준선·후보 각 5회 중앙값. **FPS 중앙값 변화 −2.45%~+1.97%(전부 5% 미만) · p95 프레임 간격 악화 0(전부 동일 16.7~33.4ms) · 50ms 초과 프레임 0** · lowend practice-basic 1차 −2.45%는 5회 반복 재측정 **+1.23%**로 변동 확인 | `docs/data/beta-643/release/p0/perf/{desktop,mobile,lowend}.json` · `lowend-practice-basic-confirm.json` · `p0/summary.json` |
| **P0-B 복수 검격·시각 경계** | 동일 시드·동일 tick **19시나리오 79캡처**: 상태 JSON **79/79**·시나리오 digest **19/19** 일치 · 경고 표시 영역(±19px+AA) **밖 픽셀 변화 0** · 미발사 경고가 없는 캡처는 전부 픽셀 변화 0(발사·잔광·소멸 무변경) · 다른 3보스 픽셀 변화 **0** · stability 14f 고정(점멸 없음) · 여유/경계 휘도 < 중심 띠 · 모바일 320/390 넘침 0 · 충돌 판정 18.99px 피격/19px 판정 밖 유지 | `docs/data/beta-643/release/p0/visual/compare-baseline-vs-cand.json` · `visual/{baseline,cand}/` · `p0/summary.json` |
| **P0-C 롤백 검증** | 임시 worktree에서 **단일 후보 B 커밋 `fb214bf`만 `git revert`** → `src/game/render.ts` **`152c6c6`과 바이트 동일**(blob `09697581…` · `ctx.lineWidth = l.width;` 26px 기준선 복귀) · 비문서 diff 0줄. 후보 A 이력이 없어 B 단독 revert로 기준선 완전 복귀 | `docs/data/beta-643/release/p0/rollback.json` |
| **P1 독립 릴리스 후보** | `152c6c6` 위 독립 커밋 `fb214bf`(후보 B 소스·영구 회귀 277건·`test:chrono-blade-cmd031`) + `074523f`(CMD-030·031 문서) + **`c8e4cc4`**(릴리스: `TitleScreen` `Beta 6.4.3` · `PatchNotesModal` 최상단 4항·`시인성 개선`·`2026.12.28 16:35 KST`·기존 41항목 보존 **총 42항목**). `src/game/render.ts` diff = 후보 B만 `+36 −1` · `BossBattle.tsx`·`bullets.ts`·`types.ts`·`public/` 0줄 | §2 · `gate.json` |
| **P2 최종 게이트 16항** | typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0) · 전체 eslint 120 problems 기준선 동일 · **30스위트 6,620건**(기존 29스위트 6,343 + 신규 277) · frame-pacer 64/64 · 상태 동등성 19/19·79/79 · 4보스 교차 · G1 **278/278** 정시 · 저장 안내 QA 64/64 · UI 조건 10/10 · env-less build `index-K6FjVhk-.js` **288,995 B**(Beta 6.4.2와 ±0 B) · 음원 5트랙 SHA 불변 · DB 0 · Glitch 0 | `gate.json` · `runlogs/` |
| **P3 자율 배포** | `152c6c6..c8e4cc4` **일반 fast-forward push**(force 0·태그 조작 0 · 16:47:10–16:47:12 KST) · Actions **run `52250770064` success**(build 16:47:22–16:47:50 · deploy 16:47:58–**16:48:07 KST**) · Pages `index-BbSduEOx.js` 413,524 B / Vercel `index-K6FjVhk-.js` 288,995 B(로컬 env-less 빌드와 SHA-256 바이트 동일) | §4 |
| **P4 양쪽 라이브 스모크** | Pages **`ok:true` 59/59** · Vercel **`ok:true` 59/59**(기존 53 + 검격 표시 6종) · DB 쓰기 **0**(Pages GET 7 읽기만 / Vercel 0) · 콘솔·페이지 오류 0 · 실패 요청 0 · 스크린숏 각 14장 | `live/live-qa.json` · `live/vercel/live-qa.json` · `live/*.png` |
| **P5 문서·검수** | 본 문서 · `docs/data/beta-643/{release,live,live/vercel}/` · CHANGELOG·로드맵·마스터·NEXT_UPDATE_PLAN·GPT_TO_PICKLE 갱신 · ChatGPT 스레드 최종 검수 요청 | 본 문서 · `GPT_TO_PICKLE.md` |

---

## 1. P0 — 배포 직전 게이트 3항

### 1-1. P0-A 실제 rAF 성능 회귀 (`scripts/beta643PerfP0.mjs`)

- **방법**: 실제 `requestAnimationFrame` 타임스탬프(가상 rAF 아님) · CDP `Emulation.setCPUThrottlingRate`로 CPU 4×/6× 모사 · headless Chromium 소프트웨어 래스터 · **같은 브라우저 세션에서 회차마다 기준선→후보 교대** · 환경별 5초 측정 × 5회 중앙값. 기준선 = `152c6c6` 빌드(`index-BCrRUHSN.js` 288,995 B), 후보 = `fb214bf` 빌드(`index-CUeTyVM7.js` 288,995 B · `BossBattle-CPbzVbCi.js` 35,766 B).
- **시나리오**: `practice-basic`(크로노 패턴 연습 검격 레이저 기본형) · `practice-enhanced`(강화형) · `impossible-rampage`(불능 폭주 검격 밀집: 실제 폭주 스케줄 elapsed 600~1080 검격 전용 구간, `patternTick 720`·`bossHits 3`(4단계)로 시작해 5초) · 평균 경고선 수 5.3~7.3선.
- **지표**: FPS(캔버스 렌더 프레임/초) · steps/s · 프레임 간격 p50/p95/p99/max · 33.34ms·50ms 초과 프레임 수 · rAF 콜백 작업 시간(`dur`) · Canvas 그리기 시간 · Canvas 호출 수.

| 환경 | 시나리오 | 베이스 FPS / 후보 FPS | ΔFPS | p95(기준→후보) | 33ms 초과(기준→후보) | 50ms 초과 | 작업 ms(기준→후보) | Canvas ms(기준→후보) | 호출(기준→후보) |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|
| Desktop 1280×800 | practice-basic | 59.80 → 59.81 | +0.02% | 16.8 → 16.7 | 0 → 0 | 0 → 0 | 0.411 → 0.420 | 0.085 → 0.086 | 1,537 → 1,556 |
| Desktop 1280×800 | practice-enhanced | 59.78 → 59.81 | +0.05% | 16.7 → 16.7 | 0 → 0 | 0 → 0 | 0.400 → 0.423 | 0.083 → 0.088 | 1,536 → 1,556 |
| Desktop 1280×800 | impossible-rampage | 59.80 → 59.80 | 0.00% | 16.8 → 16.8 | 0 → 0 | 0 → 0 | 0.397 → 0.406 | 0.082 → 0.088 | 1,584 → 1,612 |
| Mobile 390×844 CPU 4× | practice-basic | 59.52 → 59.55 | +0.05% | 16.8 → 16.8 | 0 → 0 | 0 → 0 | 1.461 → 1.417 | 0.318 → 0.306 | 1,534 → 1,553 |
| Mobile 390×844 CPU 4× | practice-enhanced | 59.64 → 59.56 | −0.13% | 16.8 → 16.8 | 0 → 0 | 0 → 0 | 1.498 → 1.434 | 0.307 → 0.320 | 1,534 → 1,553 |
| Mobile 390×844 CPU 4× | impossible-rampage | 58.89 → 58.70 | −0.32% | 16.7 → 16.8 | 2 → 2 | 0 → 0 | 1.670 → 1.702 | 0.323 → 0.332 | 1,583 → 1,610 |
| Lowend 320×568 CPU 6× | practice-basic | 58.67 → 57.23 | **−2.45%** | 16.8 → 16.8 | 1 → 4 | 0 → 0 | 2.181 → 2.384 | 0.467 → 0.534 | 1,533 → 1,555 |
| Lowend 320×568 CPU 6× | practice-enhanced | 58.96 → 58.95 | −0.02% | 16.8 → 16.7 | 1 → 1 | 0 → 0 | 2.228 → 2.120 | 0.470 → 0.460 | 1,533 → 1,552 |
| Lowend 320×568 CPU 6× | impossible-rampage | 53.25 → 54.30 | +1.97% | 33.4 → 33.3 | 13 → 13 | 0 → 0 | 2.417 → 2.387 | 0.467 → 0.507 | 1,591 → 1,613 |
| Lowend 320×568 CPU 6× | practice-basic **반복 재측정 5회** | 57.79 → 58.50 | **+1.23%** | 16.8 → 16.8 | 2 → 3 | 0 → 0 | 2.482 → 2.401 | 0.527 → 0.471 | 1,534 → 1,552 |

- **판정**: CMD 기준(FPS 5% 이상 반복 하락·p95 유의미 악화)에 해당하는 회귀 **없음**. Lowend practice-basic 1차 −2.45%는 단일 변동으로, 동일 조건 5회 반복 재측정에서 **+1.23%**(작업 시간 −3.26% · Canvas −10.63%)로 회귀 아님을 확인. 단위(Canvas 호출 수)는 경고선당 +2 stroke로 전 환경 +1.3~1.9% 늘었으나 작업 시간·FPS·p95에는 유의미한 영향 없음. **headless Chromium 소프트웨어 래스터·CPU 스로틀 모사이며 실제 기기 GPU 성능이 아니다.**

### 1-2. P0-B 복수 검격·시각 경계 최종 확인 (`scripts/chronoBladeCmd032Capture.mjs` · `chronoBladeCmd032Compare.mjs`)

- **방법**: 기준선 `152c6c6` 빌드와 후보 `fb214bf` 빌드를 같은 시드·같은 tick(가상 rAF 60Hz)으로 캡처. 480×480 캔버스 RGBA SHA-256 + 상태 JSON + 시나리오 digest. 픽셀 차 = premultiplied 채널 차. **허용 마스크 = 미발사 경고 검격 중심선 수직 거리 ≤ 19px + AA 여유 2px**.
- **결과**: **19시나리오 79캡처** 비교 · 상태 JSON **79/79 일치** · 시나리오 digest **19/19 일치** · **마스크 밖 픽셀 변화 0** · 누락 0.
  - 시나리오: practice-basic/enhanced(8/4캡처) · diff-easy/normal/hard/impossible(5/4/4/12) · endless-early(9) · endless-late(5) · effect-off(5) · hit-invuln-shake(7) · edge-corner(1) · stability(0캡처·14f 표본) · perf(0) · mobile-320/390(6/6, 뷰 스크린숏) · cross-gearknight/void/mirror(각 1).
  - **변경은 모두 미발사 경고 검격의 ±19px 마스크 안에만** 분포: diff>0인 캡처는 전부 미발사 경고선이 있고, 미발사 경고선이 있는 캡처는 전부 diff>0(0 예외). 미발사 경고가 없는 캡처(practice-basic `strike`·`fade`·`last-visible`·`expired` 등)는 **픽셀 변화 0** → 발사·잔광·소멸 표시 변화 없음.
  - **다른 3보스**: cross-gearknight/void/mirror 픽셀 변화 **0**. **4보스 교차** UI 조건 10/10(4보스×재입장 2회 bossTurn 정상·오류 0·DB 0).
  - **시각 안정성(stability 14f)**: 중심 띠 픽셀 기준선과 동일 `[133,106,35,255]` 고정 · 후보 여유 띠 `[57,52,35]`/`[59,53,35]`·경계선 `[36,39,43]`/`[76,68,43]` 모두 14프레임 **고정(점멸·시간 변화 0)** · 여유/경계 휘도 < 중심 띠(고휘도 아님) · 배경 14f 변동 0.
  - **모바일 320×568 / 390×844**: 캔버스·뷰 스크린숏 저장 · 가로·세로 넘침 0 · 경고 띠·경계선 표시 확인. 연출 ON/OFF(`effect-off`) 모두 동일 마스크 규칙.
  - **탄환·플레이어 겹침**: diff-normal(diag-spawn 등 34탄환)·diff-impossible(26~62탄환)·endless-late(126~151탄환) 및 블레이드 위 플레이어(`hit-invuln-shake`) 캡처 포함, 마스크 밖 변화 0.
  - **실제 피해 판정 4방향 유지**: h·v·d1·d2 모두 12.99/13/13.01/18.99px **피격**, 19/19.01px **판정 밖**(후보·기준선 동일). 무적 invuln=90 → hp 5 유지 · 피격 시 hp 5→3·피해 2·invuln 89 · 히트스톱 5f 정지 후 발사.
  - **경고 표시가 실제 피해 판정을 초과 지속하지 않음**: 경고는 `!fired` 분기에서만 그리고, 발사 후(`timer 0..−13` 잔광 14f)에는 경고 분기 미실행(마스크 밖/발사 프레임 변화 0 · 상태 digest 동일) · `timer ≤ −14`부터 미표시.

### 1-3. P0-C 롤백 검증 — 단일 B 커밋 revert

- 임시 worktree(원격 반영 없음)에서 릴리스 트리 HEAD에 **후보 B 독립 커밋 `fb214bf`만 `git revert`**.
- 결과: `src/game/render.ts` **`152c6c6`과 바이트 동일**(blob `09697581c83aed3fe5942901ec20ce0e42ecc5fe` → 동일) · 26px 기준선(`ctx.lineWidth = l.width;`) 복귀 · `docs` 제외 diff **0줄**(`src`·`public`·`package.json`·`tests` 전부 `152c6c6`과 동일) · `tests/chronoBladeVisibilityCmd031.test.ts` 삭제 · `package.json`의 `test:chrono-blade-cmd031` 항목·체인 제거.
- **후보 A(`ef22345`)는 릴리스 이력에 없으므로 B 단독 revert만으로 Beta 6.4.2 기준선에 완전 복귀**한다(CMD-031 검수 우려 해소). 임시 worktree는 검증 후 제거.

---

## 2. P1 — 독립 릴리스 후보 확정

- **보존**: CMD-030·031 기록은 `074523f`로 반영(`docs/CROSS_BOSS_BALANCE_REVIEW_CMD030_20261228.md`·`docs/CHRONO_BLADE_VISIBILITY_CMD031_20261228.md`·`docs/data/{cross-boss-balance-cmd030,chrono-blade-visibility-cmd031}/`·`scripts/crossBossBalanceCmd030Extract.mjs` · A/B 캡처 이미지 44MB는 로컬 worktree `/workspace/BBS_chrono_blade_visibility_cmd031`에 보존, 원격 미포함).
- **커밋**:
  - `fb214bf` — 후보 B 독립 커밋(`origin/main 152c6c6` 직접 분기): `src/game/render.ts`(+36 −1) · `tests/chronoBladeVisibilityCmd031.test.ts`(277건) · `package.json`(`test:chrono-blade-cmd031` 추가·체인 append). `git show 5854e09:src/game/render.ts`와 **바이트 동일**(후보 A 이력 미포함).
  - `074523f` — CMD-030·031 문서·원자료.
  - **`c8e4cc4`** — 릴리스: `TitleScreen.tsx` `Beta 6.4.2`→**`Beta 6.4.3`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.4.3`** 「크로노 검격 위험 범위 표시 개선」 · 태그 **`시인성 개선`**(태그는 자유 문자열로 표시 지원) · 아이콘 `Sparkles` · 날짜 **`2026.12.28 16:35 KST`** · GPT 확정 4항 원문 그대로 · 기존 41항목 보존 **총 42항목** · 이전 날짜·내용 소급 변경 0.
- **최종 소스 diff(`152c6c6..c8e4cc4`)**: `src/game/render.ts` +36/−1 · `src/components/PatchNotesModal.tsx` +13/−0 · `src/components/TitleScreen.tsx` +1/−1 · `tests/chronoBladeVisibilityCmd031.test.ts` +341 · `package.json` +3/−2. **`BossBattle.tsx`·`bullets.ts`·`types.ts`·`public/`·음원·저장 스키마·다른 3보스 0줄**. `l.width`(26)·충돌 판정 무변경, A안 전체 38px 방식 잔존 0.
- **fast-forward**: `git merge-base --is-ancestor origin/main HEAD` 성공(`152c6c6` → `fb214bf` → `074523f` → `c8e4cc4`).

---

## 3. P2 — 최종 자율 배포 게이트 16항 (`gate.json` · `runlogs/`)

| # | 게이트 | 결과 |
|---|---|---|
| 1 | typecheck | exit 0 (`tsc --noEmit -p tsconfig.app.json`) |
| 2 | ESLint | `eslint src` 0 errors · 기존 warning 1(`BossBattle.tsx:1266` exhaustive-deps, 152c6c6 기준선 동일) · 신규 0 · 전체 `eslint .` **120 problems(110 errors, 10 warnings)** = 152c6c6 기준선과 동일 |
| 3 | 전체 테스트 | **30스위트 6,620건 전부 통과**(기존 29스위트 6,343 + 신규 `chronoBladeVisibilityCmd031` 277). shell 300초 상한으로 4그룹 분할 실행(전부 exit 0·누락 0) — 닉네임 76·인증 67·chronoCurve 404·achievements 51·voidBoss 545·void-fade 37·gearKnight 81·playtest 91 / twinThrow 1,398·gearEndless 205·gearEndless812 485·voidDodge 51·voidEndless 104 / mirrorBoss 984·mirrorGenerator 255·mirrorRender 56·mirrorBattle 122·mirrorRampage 31·soundBgm 139·recordsIntegrity 89·recordsWebLocks 197 / mirrorEdge 490·gearBalance640 55·mirrorSfxTiming 37·recordsBackupIntegrity 41·achievementIntegrity 121·beta641BackupBoundary 41·storageNoticeCmd028 50·storageLockBoundaryCmd029 40·chronoBladeVisibilityCmd031 277 |
| 4 | 신규 검격 회귀 | **277/277** |
| 5 | frame-pacer | **64/64** |
| 6 | 상태 동등성 | **19/19 시나리오 digest · 79/79 캡처 상태 일치** · 표시 영역 밖 변화 0 |
| 7 | 4보스 교차 QA | UI 조건 10/10 · 다른 3보스 픽셀 변화 0 · 4보스 전투 진입·복귀 정상 |
| 8 | 미러 G1 SFX | **G1 278/278** onTime·delayed 0·missed 0·duplicates 0·maxLag 0 · V1 34/34·C1 90/90·M1 94/94 · `allPass:true` |
| 9 | 기록·업적·백업 | 기록 Web Locks 197 · 기록 백업 41 · 업적 무결성 121 · Beta 6.4.1 경계 41 유지 |
| 10 | 저장 안내 계약 | 저장 안내 브라우저 QA **64/64**(정상 지원/미지원/fail-closed · `scripts/beta643StorageNoticeQa.mjs`) |
| 11 | env-less `vite build` | 성공 — `index-K6FjVhk-.js` **288,995 B**(gzip 86.47 kB·SHA-256 `2ee75cf3…`) · Beta 6.4.2 288,995 B 대비 **±0 B** · `BossBattle-192g22uO.js` 35,766 B(release 전 후보 `BossBattle-CPbzVbCi.js`와 바이트 동일 — import index 청크 파일명 참조만 변경) · `PatchNotesModal-DhZ7JVPb.js` 49,639 B(+617 B·새 항목) · CSS 38,123 B |
| 12 | 음원 5트랙 SHA-256 | `public`=`dist` 불변(chrono `244c7506…` · gearknight `26bad07e…` · mirror `dac87311…` · title `280d1dba…` · void `649d5956…`) |
| 13 | Glitch·Root | dist `glitch|글리치` 0파일 · 소스 변경 0 |
| 14 | 운영 DB 쓰기 | 로컬 QA `/rest/v1/**` 차단·dbWrites 0 · 라이브 QA DB 쓰기 0 |
| 15 | 롤백 사전 확인 | 완료(§1-3 · §6) |
| 16 | P0 게이트 3항 | P0-A 회귀 없음 · P0-B 79/79·마스크 밖 0 · P0-C 단일 revert 기준선 복귀 |

- 기존 전체 ESLint 120개 문제는 기준선 부채로 유지(이번 CMD에서 대규모 정리 없음).

---

## 4. P3 — 자율 배포

- `git fetch origin` 재확인 → `origin/main` `152c6c6`(변동 0) · fast-forward 가능 확인.
- push: `152c6c6..c8e4cc4 HEAD -> main` (**일반 fast-forward push**, force 0 · 태그 조작 0 · **16:47:10–16:47:12 KST**).
- GitHub Actions `Deploy to GitHub Pages` **run `52250770064`** — created 16:47:14 KST · build success 16:47:22–16:47:50 · deploy success 16:47:58–**16:48:07 KST** → **`success`**.
- Pages 배포본: `index-BbSduEOx.js` **413,524 B**(Supabase env 빌드 · SHA-256 `dcc379fa…` · `has643:true, has642:false`).
- Vercel 배포본: `index-K6FjVhk-.js` **288,995 B**(로컬 env-less 빌드와 SHA-256 `2ee75cf3…` **바이트 동일** · `has643:true, has642:false`).
- **릴리스 게시 시작 시각 `2026.12.28 16:35 KST`**(패치노트 최상단 = 버전·패치노트 편집 시점, `#8259`).
- 릴리스 커밋 **`c8e4cc4`** · 후보 B `fb214bf` · 문서 `074523f`.

---

## 5. P4 — 양쪽 라이브 스모크 (`scripts/beta643LiveQa.mjs` · 기존 53 + 추가 6 = 59)

**Pages `ok:true` 59/59 · DB 쓰기 0 · GET 7(읽기만) · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 14장** / **Vercel `ok:true` 59/59 · DB 쓰기 0 · GET 0 · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 14장**(Vercel env-less 선택적 DB 저장 거부 기존 오류 5건은 네트워크 요청 0으로 별도 기록). 미지원·저장 실패 조건은 독립 브라우저 컨텍스트에 주입, 가상 컨텍스트 `/rest/v1/**`는 가짜 응답(운영 DB 무접촉).

| # | 항목 | Pages | Vercel |
|---|---|---|---|
| 1 | HTTP 200 · 타이틀 `Beta 6.4.3`(이전 `Beta 6.4.2` 미표시) · 번들에 6.4.3 포함·6.4.2 없음 · Glitch 0 | PASS | PASS |
| 2 | 패치노트 최상단 `Beta 6.4.3`·「크로노 검격 위험 범위 표시 개선」·`시인성 개선`·**`2026.12.28 16:35 KST`**·**확정 4항 원문** | PASS | PASS |
| 3 | 기존 패치노트 41개 유지 — 총 **42항목**·직전 `Beta 6.4.2`·`2026.12.28 14:00 KST`·`12:04 KST`·`06:22 KST` 보존 | PASS | PASS |
| 4 | 패치노트 지연 로딩 **0 → 1 → 재열기 누적 1** | PASS | PASS |
| 5 | 정상 Web Locks 지원 환경: 불필요한 저장 안내 0(타이틀 `role="note"` 0 · 모바일 320/390 동일) | PASS | PASS |
| 6 | Web Locks 미지원 모사: 타이틀 안내(제목·본문·1개)·저장 키 0 | PASS | PASS |
| 7 | 미지원 4보스 결과 화면 공용 안내 — 승리·안내 문구·`role="note"` | PASS | PASS |
| 8 | 미지원 연습 모드 결과: 안내 미표시(`role="note"` 0) | PASS | PASS |
| 9 | 락 거부·타임아웃: 무락 쓰기 0(기록·업적 키 null)·기존 보류 안내·미지원 안내 미표시 | PASS | PASS |
| 10 | 손상 원문 `.backup` 보존·상위 `schemaVersion:2` 읽기 전용·원문 불변 | PASS | PASS |
| 11 | 기록 복원(12초·2사이클 3단계)·히든 업적 1/4만 노출·저장 키 2개 | PASS | PASS |
| 12 | 모바일 320×568·390×844: 타이틀(미지원/정상)·4보스 결과 넘침 0·안내·버튼 접근성 | PASS | PASS |
| 13 | 기존 4보스 전투 진입(실시간 4종)·4보스 BGM·**`mirror.mp3` 950,482 B·59.35초**·gearknight 87초·5트랙 정상 | PASS | PASS |
| 14 | 콘솔·페이지 오류 0 · 실패 요청 0 | PASS | PASS |
| 15 | 운영 DB 쓰기 0 · Glitch 노출 0 | PASS | PASS |
| **추가 1** | **26px 중심 띠 + ±6px 여유 띠 + ±19px 경계선**: 연습 기본형 자연 경고 검격 픽셀 — 중심 띠 R+118/+122 · 여유 띠 R+59/+47 · 경계선 R+148/+129 · 경계 밖(±30px) R+1/+4 (여유<중심) | PASS | PASS |
| **추가 2** | **수평·수직·대각선 2종 정합성**: 4방향 모두 중심/여유/경계/밖 픽셀 패턴 통과 | PASS | PASS |
| **추가 3** | **발사 1f·잔광 14f 계약**: 발사 1f(timer 0)+잔광 13f(timer −1..−13)=14f · 첫 무표시 timer −14 · 18.99px 피격(hp 5→3·invuln 89·잔광 중 추가 피해 0)·19px 판정 밖(hp 5)·수직 동일 | PASS | PASS |
| **추가 4** | **모바일 320/390 경계 표시·넘침 0**: 두 뷰포트 모두 경고 띠·경계선 표시 · scrollWidth=innerWidth · 스크린숏 | PASS | PASS |
| **추가 5** | **크로노 일반·연습·불능 폭주 대표 장면**: 보통 난이도 전투 경고 검격 1선(상태 주입) · 연습 기본형 자연 경고 · 불능 폭주 `patternTick 760`·경고 3선 밀집 · 스크린숏 3장 | PASS | PASS |
| **추가 6** | **피해량·충돌·반격·기록 비회귀**: 공격 기회 반격 성공(bossHits 0→1·counterConsumed) · 크로노 무한모드 실제 피격 패배 → `submitRun` 로컬 최고 기록 저장(`"endless"`·`"chrono"`) · 운영 DB 요청 0 | PASS | PASS |

### 5-2. 대표 스크린숏 (`docs/data/beta-643/live/` · Vercel 동일 14장 `live/vercel/`)
- `01-title-beta643.png` — 타이틀 `Beta 6.4.3`
- `02-patch-notes-beta643.png` — 패치노트 `Beta 6.4.3`(시인성 개선·4항·`2026.12.28 16:35 KST`)
- `10-chrono-blade-band-beta643.png` — 크로노 검격 경고 띠(26px 중심 + 여유 띠 + ±19px 경계선)
- `11-mobile-320-blade-beta643.png` · `11-mobile-390-blade-beta643.png` — 모바일 320/390 경계 표시
- `12-chrono-normal-blade-beta643.png` · `13-chrono-impossible-rampage-beta643.png` — 보통 난이도·불능 폭주 대표 장면
- 추가: `03-boss-roster-beta643.png` · `04-mirror-battle-beta643.png` · `05-mobile-390-title-beta643.png` · `06-title-unsupported-notice-beta643.png` · `07-result-unsupported-gearknight-beta643.png` · `08-mobile-320-title-unsupported-beta643.png` · `09-mobile-320-result-unsupported-beta643.png`

---

## 6. 롤백 기준·절차

- **롤백 기준: Beta 6.4.2 `7198bc0` / 배포 직전 `origin/main` `152c6c6`**.
- Beta 6.4.3의 게임 코드 변경은 **단일 독립 커밋 `fb214bf`(후보 B) 하나**뿐이다(후보 A 이력 없음 → B·A 역순 revert 불필요). 릴리스 `c8e4cc4`는 타이틀 버전·패치노트만, `074523f`는 문서뿐이다.

```bash
# 0) 최신 main에서 시작, force push 금지
git fetch origin && git switch -c revert/beta-643-to-642 origin/main
# 1) 이번 릴리스 범위 커밋 확인
git log --oneline 152c6c6..origin/main
# 2) 후보 B 소스 커밋과 릴리스를 시간 역순 revert (문서·원자료 커밋은 역사 증거로 보존)
git revert --no-commit <릴리스 c8e4cc4> fb214bf      # 이후 커밋이 있다면 Beta 6.4.3 관련 커밋만 식별해 revert
# 3) 스테이징된 변경이 기준선과 같은지 검증
git diff --cached 152c6c6 -- src public package.json tests   # 0줄이어야 함(문서 제외)
git diff 152c6c6 -- src/game/render.ts                       # 0줄 · 26px 기준선 복귀
# 4) 커밋 → 일반 fast-forward push(force 0) → Actions success → Pages·Vercel Beta 6.4.2 확인
git commit -m "revert: Beta 6.4.3 -> Beta 6.4.2 (152c6c6 / 7198bc0 기준)"
git push origin HEAD:main
```
- **P0-C로 사전 검증 완료**: `fb214bf` 단독 revert 시 `src/game/render.ts`가 `152c6c6`과 바이트 동일하고 `src·public·package.json·tests` diff 0줄(문서 제외).
- **P0-C 원자료 표기 보완(GPT CMD-032 최종 검수)**: `p0/rollback.json`의 `release worktree HEAD`는 **실제 버전 커밋 `c8e4cc4` 적용 전의 후보 HEAD(`fb214bf`) 기준** 검증이다(버전 반영 후 `fb214bf`만 revert하면 타이틀·패치노트는 Beta 6.4.3으로 남는다). **검격 표시 코드만 복원 = `fb214bf` revert** / **Beta 6.4.2 전체 릴리스 복원 = `c8e4cc4` → `fb214bf` 역순 revert**로 구분한다.
- **주의**: ① 이후 업데이트가 추가된 상태에서는 `152c6c6..origin/main` 전체를 무조건 revert하지 않는다 — Beta 6.4.3 관련 커밋(`c8e4cc4`·`fb214bf`)만 식별해 revert하고 이후 변경은 보존한다 ② 부분 롤백 시 `package.json` 전체 복원 금지 — 이번 CMD의 `test:chrono-blade-cmd031` 항목과 체인 한 조각만 수동 제거하고 이후 테스트 체인은 보존한다 ③ 역사 문서·QA 원자료(`docs/data/beta-643/`·`docs/data/chrono-blade-visibility-cmd031/`·`scripts/beta643*`·`chronoBladeCmd032*`)·사용자 저장 데이터(`localStorage`)는 롤백 과정에서도 보존한다.
- 현재 정상 운영 중이므로 실제 롤백은 진행하지 않는다.

---

## 7. 미검증 유지

사람 직접 플레이·청취 0 · Android/iOS 실기기 0 · Firefox/WebKit 0(Chromium만 설치) · 하드웨어 GPU 0 · 물리 120/144Hz 0 · **광과민 안전성·사람의 실가독성 보증 아님**(headless Chromium 소프트웨어 래스터·가상 rAF/CPU 스로틀 모사) · 실제 Supabase 쓰기 0(라이브 GET 읽기만 · 테스트 컨텍스트 DB 요청 0) · 10분 단일 자연 생존 미달(`LONG_RUN_NATURAL_SURVIVAL_PENDING`) · 시각 픽셀 변화 후속(`VISUAL_FLICKER_FOLLOWUP_PENDING`) · Web Locks 미지원 다중 탭 저장 유실은 기술적 미해결(`RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · `FIXED_LIVE` 금지) · 혼합 버전 경합(`MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING`).

---

## 8. GPT 최종 배포 검수 결과 및 다음 CMD 기록 (2026-12-28 17:16 KST · 35s 처리)

- **판정**: **최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** · `FINAL_TECHNICAL_REVIEW: PASS` · `RELEASE_COMMIT: c8e4cc4` · `ACCEPTED_CODE: fb214bf` · 라이브 버전 **Beta 6.4.3** · 최종 배포 게이트 **16/16** · 전체 단위 테스트 6,620건 · GitHub Pages 59/59 · Vercel 59/59 · 게임 상태 동등성 79/79 · 충돌 판정 변경 0줄 · `ROLLBACK_REQUIRED: NO` · `BAL-01: FIXED_LIVE` · 원문 `docs/data/beta-643/release/gpt_review_cmd032.txt`(ChatGPT 스레드 `6b1fcada-cb04-83e8-9c81-6d29bca0c854`).
- **P0~P5 검수**: 전 항목 PASS — P0-A 실제 rAF 성능(지정 5% 회귀 기준 충족 · 저사양 기본형 1차 −2.45%·재측정 +1.23% 차이는 환경 변동 가능성으로 보고 추가 재측정 +1.23%를 성능 향상 증거로 해석하지 않음 · Canvas 호출 +1.3~1.9% 예상 비용 수용) · P0-B 상태 79/79·digest 19/19 · P0-C 독립 B 커밋 revert로 코드 복원 확인 · P1 A안 미포함·패치노트 확정 문구 반영 · P2 16항·30스위트 6,620건 · P3 일반 fast-forward·Actions 성공 · P4 총 118/118 체크 · P5 계획서·릴리스 기록 갱신 확인. 자율 배포 절차는 승찬님 `#8171`·`#8182`·`#8202`·`#8238` 운영 지침에 부합.
- **문서 보완 사항(릴리스 결함 아님)**:
  - 라이브에서 측정한 `R+148` 등은 **적색 채널 변화량** — 전체 휘도 증가량·광과민 안전성 지표로 혼용하지 않는다. 사람의 실제 가독성·광과민 안전성까지 보장하는 판정은 내리지 않는다.
  - 롤백 절차 구분: **검격 표시 코드만 복원 = `fb214bf` revert** / **Beta 6.4.2 전체 릴리스 복원 = `c8e4cc4` → `fb214bf` 역순 revert** · 역사 문서·검증 증거 보존 · 사용자 저장 데이터 보존 · 현재 롤백 불필요.
  - P0-C 원자료의 `release worktree HEAD` 표현은 **실제 버전 커밋 적용 전의 후보 HEAD** 기준임을 명시(버전 반영 후 `fb214bf`만 revert하면 타이틀·패치노트는 Beta 6.4.3으로 남음).
  - Vercel env-less 예상 DB 저장 거부 5건(`expectedEnvlessDbErrors: 5`)은 기존 환경 계약에 따른 결과로 결함 아님.
  - `BAL-01`의 `FIXED_LIVE`는 검격 위험 범위 시각화 개선이 라이브에 정상 반영되었다는 의미로 한정한다(전체 크로노 난이도·사람 시각 안전성 검증 완료 아님).
- **추적 상태 확정**: `BAL-01 크로노 검격 위험 범위 표시` → **`FIXED_LIVE`** · `LONG_RUN_NATURAL_SURVIVAL_PENDING` 유지 · `VISUAL_FLICKER_FOLLOWUP_PENDING` 유지 · Firefox/WebKit·실기기 검증 미검증 유지 · BAL-02~05 사용자 체감 대기 · BAL-06 후보 보존 · `MIRROR_DIFFICULTY_FOLLOWUP_PENDING` 유지(현행 밸런스 동결) · Web Locks 미지원 기록·업적 경합 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 혼합 버전 저장 경합 유지 · Glitch 신규 개발·출시 미승인 · Root 실제 제작 미승인.
- **다음 작업 `CMD-20261225-033` — 4보스 브라우저 호환성·모바일 환경·장시간 안정성 확대 QA**(기록만 · **착수 안 함**): 로컬 QA 승인 · 제품 코드 변경 금지 · 배포 금지 · 기준 라이브 Beta 6.4.3 · 기준 코드 `c8e4cc4` · 기준 main 착수 시 최신 정상 main 확인 · worktree `/workspace/BBS_cross_platform_qa_cmd033` · 브랜치 `tmp/cross-platform-qa-cmd033` · 작업 유형 분석·계측·자동 QA · 버전 변경 없음 · 이번 사이클 기록·보고만.
  - **P0 실행 환경 조사**: Chromium / Firefox / WebKit / Android Chrome / iOS Safari / 하드웨어 GPU / 120Hz·144Hz — 실행 가능한 경우만 실제 엔진 검증, 불가 시 `ENVIRONMENT_UNAVAILABLE` 또는 `NOT_TESTED`로 기록하고 나머지 계속 · **UA 변경 대체 금지**.
  - **P1 브라우저 엔진별 필수 호환성 15항**: 초기 실행 · 코드 스플리팅 · 패치노트 · 보스 초상화 · 전투(4보스 진입·공격·반격·복귀) · 크로노 검격 · 기어 캐시 · 보이드 압축 · 미러(C1/G1/V1/M1·G1 효과음) · 오디오 · 입력 · 일시정지 · 저장 · Web Locks · 자원 정리 — 엔진 간 PNG 바이트 일치 요구 금지, 공격 상태·기하학적 표시 범위·충돌 판정·공격 시간표 동일성·폴백 검증.
  - **P2 모바일 환경 확대 QA**: 320×568 · 360×640 · 390×844 · 430×932 · 768×1024 · 1024×768 (전부 **모바일 모사** — 실기기 검증 대체 아님) · 조이스틱 자동/항상/끔 · 터치 이동·반격·다중 입력·해제 · 회전·일시정지 · 패치노트·설정·기록 안내 · 경고선·위험 경계 공간 · 넘침·버튼 접근 불가·전투 화면 가림.
  - **P3 장시간 안정성 3분리**: A. 장시간 실제 rAF 세션(보스별 10분 이상 연속 목표 · 30~60초 간격 FPS·steps/s·배열 크기·rAF/타이머·리스너·캐시·heap·AudioContext·입력 고착·재도전 자원 정리 · 300초 셸 제한 시 실제 측정 시간만 기록) · B. 단일 자연 자동 생존(보스별 최대 5시드 · 무적·회복·피해 무효화·공격 삭제·판 합산 금지 · **10분 달성은 CMD-033 전체 필수 합격 조건 아님** · 기존 최장 크로노 3:03.9·기어 3:21.5·보이드 5:36.3·미러 1:32) · C. 가상 rAF 후기 구조 검증(1~20사이클 · 후기 전이·배열 상한·시간표 위반·HUD·캐시·반격·일시정지·전환 계약 · B와 별도 표).
  - **P4 Web Locks·저장 안전성 교차 확인**: 정상 지원=배타 락 · 명확한 미지원=폴백+한 탭 안내 · 락 거부/타임아웃=보류·무락 쓰기 금지 · 판별 불명확·getter 예외=fail-closed · 손상 데이터=원문 백업 보존·안내 · 상위 스키마=읽기 전용. IndexedDB 정본·localStorage 리스·저장 스키마 변경은 범위 제외.
  - **P5 합격 기준 15항**: 환경 구분 · 실행 가능 브라우저 필수 기능 QA · 모바일·태블릿 확대 · 크로노 검격 비회귀 · 4보스 전투·입력·반격 계약 · 오디오·저장 계약 · 장시간 세션 추이 기록 · 자연 생존·실시간·가상 검증 분리 · 결함 재현 절차·우선순위 · 공식 **30스위트 6,620건** 유지 · frame-pacer 64/64 · typecheck·`eslint src`·build 통과 · 음원 5트랙 SHA-256 불변 · 제품 코드·버전·저장 정책 변경 0 · 운영 DB 요청·쓰기·원격 push·배포 0. 실행 불가 항목 억지 PASS 금지, PASS·FAIL·N/A·미검증 구분 보고, 결함 발견 시 이번 CMD 임의 수정 금지.
  - **산출물**: `docs/CROSS_PLATFORM_LONG_RUN_QA_CMD033_20261228.md` · `docs/data/cross-platform-qa-cmd033/{environment,browser,mobile,long-run,storage,summary.json}`.
- **최종 코드**: `CMD-20261225-032: COMPLETED / LIVE_VERSION: Beta 6.4.3 / RELEASE_COMMIT: c8e4cc4 / ACCEPTED_CODE: fb214bf / FINAL_TECHNICAL_REVIEW: PASS / LIVE_VERIFIED: TRUE / RELEASE_ACCEPTED: TRUE / LIVE_QA_PAGES: 59/59 / LIVE_QA_VERCEL: 59/59 / ROLLBACK_REQUIRED: NO / BAL-01: FIXED_LIVE / NEXT_CMD: CMD-20261225-033 / NEXT_TASK: CROSS_PLATFORM_LONG_RUN_QA / PRODUCT_CODE_CHANGE: NOT_AUTHORIZED / DEPLOYMENT: NOT_AUTHORIZED / CURRENT_CYCLE: RECORD_AND_REPORT_ONLY`.
