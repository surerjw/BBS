# Beta 6.4.4 릴리스 준비 — 반격 UI 렌더링 안정성 개선 (CMD-20261225-041)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-29 (Asia/Seoul)
- 지시: GPT **`CMD-20261225-041`** (`docs/GPT_TO_PICKLE.md` · 원문 `docs/data/counter-ui-transform-fix-cmd040/gpt_review_cmd040.txt` §6) · 승찬님 자율 운영 지시(`#8171`·`#8182`·`#8202`·`#8238`·`memory/AUTONOMY.md` CLOCK TOWER 예외)
- 기준 라이브: **Beta 6.4.3 `c8e4cc4`** · 기준 `origin/main`: **`2950c36`** (`git fetch origin` 첫 403 → 재시도 1회 성공 · 변동 0 · 착수 09:00 KST)
- 채택 후보: **후보 A** — CMD-040 커밋 `f4133f2`(제품 코드) · `e8817b9`(영구 회귀 40건·QA 하네스). `2950c36`에서 직접 분기한 독립 cherry-pick **`789d57e`** · **`7980fd2`** (각 원본과 `git diff` 0줄 확인)
- 작업 격리: worktree **`/workspace/BBS_beta_644_release_cmd041`** · 브랜치 **`tmp/beta-644-release-cmd041`** (기존 worktree 무수정)
- 버전: **`Beta 6.4.4`** (PATCH) · 게시 시작 시각 **`2026.12.29 09:42 KST`** (`#8259` `YYYY.MM.DD HH:MM KST` · 패치노트 최상단 = 버전·패치노트 편집 시점)
- 상태: **배포 완료 `5b5ce6a`** (일반 fast-forward push 09:42:58–09:43:00 KST · Actions `Deploy to GitHub Pages` **run `52419151057` success** · deploy 완료 **09:43:47 KST**) · **양쪽 라이브 스모크 67/67 × Pages·Vercel 통과** · **GPT 최종 배포 검수 합격 — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** (2026-12-29 KST · `docs/data/beta-644/release/gpt_review_cmd041.txt`)

---

## 0. 한 장 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0-A 정상 경로 직접 성능** | **F_normal vs A_normal** — Desktop 1280×800 · Mobile 390×844 CPU 4× · Lowend 320×568 CPU 6× × 5장면(4보스 반격 창 · 최초 피격+두 번째 창) × **5회 교대** · **FPS 변화 −0.83%~+2.56%(정상 경로 반복 하락 5% 미만)** · p95 프레임 간격 악화 0(16.7~16.8ms) · >50ms 프레임 증가 **0** · steps/s 동일 · 반격 UI 작업 0.0042~0.105 ms/프레임(F 0.0042~0.1193) · **A_recovered 첫 복구 프레임 90회 중 >33ms 0·>50ms 0 (최대 17.3ms)** | `docs/data/beta-644/release/p0/perf/{desktop,mobile,lowend,analysis}.json` |
| **P0-B 실패 키·메모리 상한 경계** | 수정 전 F(`2950c36`) vs 후보 A 동일 입력 비교 **7항 전부 동일**: ① 실패 키 재시도 제한 유지 ② 실패 키 상한 32 경계(1·32번 등록/33·40번 미등록) 동작 동일 ③ 적중 중 `getTransform` 예외 시 기존 캐시 보존·복구 후 재사용 ④ 미스 `getTransform` 예외 실패 키 계약 동일 ⑤ 저장 스프라이트 `drawImage` 예외 시 bytes 0·항목 삭제 계수 동일 ⑥ **기존 기준선 경계 1건**(미저장 과대 스프라이트 `drawImage` 예외 시 bytes −16192 — F·A 동일, 신규 회귀 아님 별도 보고) ⑦ 실제 실패 키의 후속 흔들림에도 삭제 0 | `docs/data/beta-644/release/p0/boundary/boundary-compare.json` |
| **P0-C 독립 롤백 검증** | 임시 worktree에서 **제품 코드 커밋 `789d57e`만 revert** → `src/game/counterTextSpriteCache.ts` **`2950c36`과 바이트 동일**(SHA-256 `3080f439…78f0f`) · **릴리스+테스트+제품 코드 revert** → `src`·`tests`·`package.json`·`public` **`2950c36`과 0줄 차이** · package.json 테스트 체인 30개 복귀·`tests/counterTransformCacheCmd040.test.ts`·하네스 제거 | `docs/data/beta-644/release/p0/rollback.json` |
| **P1 독립 릴리스 후보** | `2950c36` → `789d57e`(후보 A 제품 코드 `counterTextSpriteCache.ts` 1파일 +61/−31) → `7980fd2`(회귀 40건·하네스·`package.json` 테스트 스크립트/체인) → **`5b5ce6a`**(릴리스: `TitleScreen` `Beta 6.4.4` · `PatchNotesModal` 최상단 4항·`안정성`·`ShieldCheck`·`2026.12.29 09:42 KST` · 기존 42항목 보존 **총 43항목**). CMD-040 보고서·원자료·GPT 검수 문서 보존 · BAL-06 잔존 0 | §2 · `gate.json` |
| **P2 최종 게이트 20항** | typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0) · 전체 eslint 120 problems 기준선 동일 · **31스위트 6,660건**(기존 30스위트 6,620 + CMD-040 40) · frame-pacer 64/64 · 반격 UI 경계 36/36 · 캐시 19/19 · 호출자 5/5 · 게임 상태 동등성 19/19 digest·218/218 · 기어 캐시 계약 12/12 · 래스터 경계 19/19 · 미러 G1 SFX 278/278 · 저장 안내 64/64 · env-less build `index-DB5VdAhq.js` **288,995 B**(±0 B) · 음원 5트랙 SHA 불변 · Glitch/Root 0 · DB 0 · 롤백 확인 | `gate.json` · `runlogs/` |
| **P3 자율 배포** | `2950c36..5b5ce6a` **일반 fast-forward push**(force 0·태그 조작 0 · 09:42:58–09:43:00 KST) · Actions **run `52419151057` success**(build 09:43:09–09:43:29 · deploy 09:43:37–**09:43:47 KST**) · Pages `index-CMPwZdDt.js` 413,524 B / Vercel `index-DB5VdAhq.js` 288,995 B(로컬 env-less 빌드와 SHA-256 바이트 동일) | §4 |
| **P4 양쪽 라이브 스모크** | Pages **`ok:true` 67/67** · Vercel **`ok:true` 67/67**(기존 59 + 반격 UI 라벨 캐시 8종) · DB 쓰기 **0**(Pages GET 7 읽기만 / Vercel 0) · 콘솔·페이지 오류 0 · 실패 요청 0 · 스크린숏 각 18장 | `live/live-qa.json` · `live/vercel/live-qa.json` · `live/*.png` |
| **P5 문서·검수** | 본 문서 · `docs/data/beta-644/{release,live,live/vercel}/` · CHANGELOG·로드맵·마스터·NEXT_UPDATE_PLAN·GPT_TO_PICKLE 갱신 · ChatGPT 스레드 최종 검수 요청 | 본 문서 · `GPT_TO_PICKLE.md` |

---

## 1. P0 — 배포 직전 추가 경계 검증

### 1-1. P0-A 정상 경로 직접 성능 비교 (`docs/data/beta-644/release/harness/p0aPerf.mjs` · `p0aAnalyze.mjs`)

- **목적**: 후보 A의 `transformState()` 상태 분류·반환 객체 생성이 **처음부터 흔들림 없는 정상 캐시 경로(A_normal)** 에 지속 비용을 더하지 않는지 수정 전(F_normal)과 직접 비교. P4(CMD-040)에 없던 A_normal 경로를 추가했다.
- **방법**: 실제 `requestAnimationFrame` · CDP `Emulation.setCPUThrottlingRate` CPU 4×/6× 모사 · headless Chromium 소프트웨어 래스터 · 기준선 `2950c36` 빌드(`index-K6FjVhk-.js` 288,995 B) vs 후보 A 빌드(`index-D0MKD1Co.js` 288,995 B) · **같은 조건 강제 반격 창 · 실제 컴포넌트** · 장면당 2초(120프레임) · 환경·장면별 **5회 교대(회차마다 경로 순서 회전)**.
- **경로**: `F_normal`(수정 전 정상 캐시) / `A_normal`(수정 후 정상 캐시, 처음부터 흔들림 없음) / `A_recovered`(수정 후 1f 흔들림 → 복구, 첫 복구 프레임 비용 확인).
- **장면**: `boss-chrono` · `boss-gearknight` · `boss-void` · `boss-mirror`(보스별 정상 반격 창) · `hit-first-second`(최초 피격 직후 반격 창 + 이후 두 번째 반격 창).

| 환경 | F_normal FPS | A_normal FPS | ΔFPS(A vs F) | p95 프레임(기준→후보) | >33ms Δ | >50ms Δ | 반격 UI ms/프레임(F→A) |
|---|---:|---:|---:|---|---:|---:|---|
| Desktop 1280×800 | 60.51 | 60.51 | **0.00%** (4보스·2번 창) | 16.8→16.7~16.8 | 0 | 0 | 0.0108~0.0292 → 0.0083~0.0225 |
| Mobile 390×844 CPU 4× | 60.50~60.51 | 60.51 | **0.00~+0.02%** | 16.7~16.8→동일 | 0 | 0 | 0.0355~0.0926 → 0.0383~0.0752 |
| Lowend 320×568 CPU 6× | 58.0~60.51 | 58.52~60.51 | **−0.83~+2.56%** | 16.7~16.8→동일 | −5(후보가 적음) | −1(후보가 적음) | 0.0483~0.1193 → 0.0538~0.105 |

- **판정**: 정상 경로 반복 FPS 하락 **최대 −0.83%**(5% 미만) · 중대 프레임 안정성 회귀 없음(p95/p99 동일, >50ms 증가 0) · steps/s 동일(58~60) · **A_normal 지속 폴백 0**(`labelFillNonIdTotal` 합계 0, 반격 창 매 프레임 스프라이트 drawImage) · 오류 0/270 세그먼트.
- **첫 복구 프레임 비용(A_recovered)**: 3환경 × 5장면 × (1·2번 창) × 5회 = **90회 중 >33.3ms 0회 · >50ms 0회 · 최대 17.3ms**(lowend). CMD-040에서 관찰된 33.8ms 1회는 이번 90회 표본에서 재현되지 않았고 악화 없음.
- **해석**: 정상 캐시 경로는 `transformState()`의 `getTransform()` 1회 추가 판정 외 렌더링 코드가 같아 FPS·프레임 간격 변화가 없다(기대대로). **headless Chromium 소프트웨어 래스터·CPU 스로틀 모사이며 실기기 GPU 성능이 아니다.**

### 1-2. P0-B 실제 실패 vs 일시적 변환 경계 재확인 (`docs/data/beta-644/release/harness/p0bBoundaryCompare.mjs`)

- **방법**: F = `2950c36` 블롭 `counterTextSpriteCache.ts`(SHA-256 `3080f439…`), A = 릴리스 제품 코드(`d11d9f8f…`)를 각각 esbuild 번들 → 동일 가짜 캔버스 세계(CMD-040 회귀 테스트와 동일) · 동일 입력 · `transientFallbacks` 제외 통계·호출 수·캔버스 생성 수를 전부 비교.

| # | 시나리오 | 결과 | 요지 |
|---|---|---|---|
| B1 | 실제 실패로 등록된 키의 후속 재시도 제한 | **동일 PASS** | `createElement` 실패 3회 → 생성 시도 1회·failures 1·폴백 3 → 복구 후 2회도 재시도 0(폴백 5, 생성 1 유지) |
| B2 | 실패 키 상한 32 경계 밖 동작 | **동일 PASS** | 40개 키 실패(failures 40·생성 40) 후 복구: 1번·32번 키(등록) 재시도 0 · 33번·40번 키(상한 밖) 빌드 성공·캐시 히트 — F·A 전 단계 동일 |
| B3a | 적중 중 `getTransform` 예외 | **동일 PASS** | 캐시 항목·bytes 16192 보존·drawImage 미사용·fillText 3·failures 0 → API 복구 후 같은 항목으로 drawImage 재개(2회) |
| B3b | 미스에서 `getTransform` 예외(`unavailable`) | **동일 PASS** | failures 1·실패 키 등록(항등으로 간주 안 함)·복구 후 재시도 0 — F와 동일 |
| B4a | 미저장 과대 스프라이트(maxBytes 1000 초과)에서 `drawImage` 예외 | **동일 PASS · 기존 기준선 경계** | F·A 모두 `stats.bytes = −16192`(저장되지 않은 항목인데 `bytes -= sprite.bytes`) — **F·A 동일 = 신규 회귀 아님** |
| B4b | 정상 저장 스프라이트 `drawImage` 예외 | **동일 PASS** | 항목 삭제·bytes 0·peakBytes 보존·실패 키 1회 등록·재시도 0 |
| B5 | 실제 실패 키의 후속 흔들림/복귀 | **동일 PASS** | 흔들림 3프레임·복귀 3프레임에도 실패 키 삭제 0·생성 시도 1회 유지(transientFallbacks 0) |

- **기존 기준선 경계(별도 보고 · 범위 밖 수정 금지)**: **B4a** — `store()`가 상한 초과로 저장하지 않은 스프라이트를 `draw()`가 그대로 `drawImage` 하다 예외가 나면 두 catch 경로 모두 `entries.delete(key)`(무해) 후 `stats.bytes -= sprite.bytes`를 실행해 `bytes`가 음수가 된다. **수정 전 F(`2950c36`)에도 동일하게 존재**하며 A가 새로 만든 회귀가 아니다. 실제 게임에서는 `maxBytes` 512KiB 대비 라벨 스프라이트가 ~16KiB(약 92×44×4)라 미저장 조건이 성립하지 않아 도달 불가에 가깝고 `bytes`는 통계 표시용이다. 이번 CMD 승인 범위 밖이므로 **수정하지 않고** 별도 보고한다(후속 CMD 후보).
- **의도적 변경 확인(참고)**: 최초 흔들림 후 복귀(B7) — F는 실패 키 등록 후 지속 폴백(fillText 4·builds 0), A는 빌드 1 후 스프라이트 복구(draws 3·fills 1·failures 0). 정상 캐시 후 흔들림(B6)은 양쪽 동작 동일하며 A만 `transientFallbacks`를 센다.

### 1-3. P0-C 독립 롤백 검증

- 임시 worktree(`/workspace/BBS_beta_644_rollback_tmp` · 원격 반영 없음)에서 릴리스 트리 HEAD `5b5ce6a` 기준으로 검증.
- **제품 코드 커밋만 revert**: `git revert --no-commit 789d57e` → `src/game/counterTextSpriteCache.ts` SHA-256 **`3080f439055d4f20b93298a8fcd1201543558b41e0de9c964c5453e79ec78f0f`** = `2950c36` 기준선과 바이트 동일 · `git diff 2950c36 -- src/game/counterTextSpriteCache.ts` 0줄.
- **릴리스+테스트+제품 코드 역순 revert**: `5b5ce6a` → `7980fd2` → `789d57e` → `src`·`tests`·`package.json`·`public` **`2950c36`과 0줄 차이** · `tests/counterTransformCacheCmd040.test.ts`·`docs/data/counter-ui-transform-fix-cmd040/harness/` 제거 · `package.json` 테스트 체인 30개·`test:counter-transform-cache-cmd040` 없음 · 타이틀 `Beta 6.4.3`·패치노트 42항목 복귀.
- **일관 롤백 절차**: 제품 코드만 되돌리면 신규 회귀 테스트가 `transientFallbacks` 필드를 기대해 실패하므로, 제품 코드와 신규 테스트·`package.json` 체인 변경을 **함께** revert해야 한다(테스트 커밋은 제품 코드·package.json만 건드리며 `docs/data/.../harness`는 QA 산출물). 전체 릴리스 복원은 `5b5ce6a`·`7980fd2`·`789d57e` 역순 revert.

---

## 2. P1 — 독립 릴리스 후보 확정

- **보존**: CMD-040 보고서 `docs/COUNTER_UI_TRANSFORM_CACHE_FIX_CMD040_20261229.md` · 원자료 `docs/data/counter-ui-transform-fix-cmd040/{gate.json,summary.json,gpt_review_cmd040.txt,p0-baseline,p1-implementation,p3-equivalence,p4-performance,p5-regression,harness}` · 계획서 갱신(마스터·NEXT_UPDATE_PLAN·GPT_TO_PICKLE)을 `fa149f5`에서 반영.
- **커밋(모두 `2950c36` 위 독립 커밋)**:
  - **`789d57e`** — 후보 A 제품 코드: `src/game/counterTextSpriteCache.ts` 1파일 `+61/−31` (원본 `f4133f2`와 diff 0). `identity / transformed / unavailable` 3상태 · `transformed`는 현재 프레임만 벡터 폴백·실패 키 미등록 · `unavailable`·실제 생성/복사 실패는 기존 실패 키 계약 유지 · 기존 항목·바이트 보존 · `transientFallbacks` 통계 추가.
  - **`7980fd2`** — 영구 회귀 테스트 `tests/counterTransformCacheCmd040.test.ts` 40건(T1~T14) · QA 하네스 `docs/data/counter-ui-transform-fix-cmd040/harness/` 6종 · `package.json` `test:counter-transform-cache-cmd040` 추가 + `test` 체인 append (원본 `e8817b9`와 diff 0).
  - **`5b5ce6a`** — **릴리스**: `TitleScreen.tsx` `Beta 6.4.3`→**`Beta 6.4.4`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.4.4`** 「**반격 UI 렌더링 안정성 개선**」 · 태그 **`안정성`** · 아이콘 **`ShieldCheck`** · 날짜 **`2026.12.29 09:42 KST`** · 확정 4항 원문 그대로:
    1. 화면이 흔들리는 동안 반격 안내 문구의 렌더링 최적화가 해제된 뒤 다시 적용되지 않던 문제를 수정했습니다.
    2. 화면 흔들림이 끝나면 반격 안내 문구의 렌더링 최적화가 정상적으로 다시 적용되도록 개선했습니다.
    3. 기존 반격 타이밍, 공격 패턴, 난이도 및 판정은 변경되지 않았습니다.
    4. 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.
    기존 42항목 보존(날짜·내용 소급 변경 0) → **총 43항목**.
- **최종 소스 diff(`2950c36..5b5ce6a`)**: `src/game/counterTextSpriteCache.ts` +61/−31 · `src/components/PatchNotesModal.tsx` +13/−0 · `src/components/TitleScreen.tsx` +1/−1 · `tests/counterTransformCacheCmd040.test.ts` +573 · `package.json` +4/−1 · 하네스 신규. **`counter.ts`·4보스 컴포넌트·공격/판정/기록/업적/저장·`public/`·음원 0줄**. 미채택 후보(SettingsModal 동적 로딩 · 기어 Path2D 1차 · BAL-06 위험 범위 표시) 잔존 0.
- **fast-forward**: `git merge-base --is-ancestor origin/main HEAD` 성공(`2950c36` → `789d57e` → `7980fd2` → `5b5ce6a`).

---

## 3. P2 — 최종 자율 배포 게이트 20항 (`gate.json` · `runlogs/`)

| # | 게이트 | 결과 |
|---|---|---|
| 1 | typecheck | exit 0 (`tsc --noEmit -p tsconfig.app.json`) |
| 2 | ESLint `src` | 0 errors · 기존 warning 1(`BossBattle.tsx:1266` exhaustive-deps, `2950c36` 기준선 동일) · 신규 0 · 전체 `eslint .` **120 problems(110 errors, 10 warnings)** 기준선 동일 |
| 3 | 공식 전체 테스트 | **31스위트 6,660건 전부 통과** — 기존 30스위트 6,620건 + 신규 `counterTransformCacheCmd040` 40건(`runlogs/` · `mirror-generator` 255건 198초 별도 실행) |
| 4 | 신규 CMD-040 회귀 | **40/40** (T1~T14) |
| 5 | frame-pacer | **64/64** |
| 6 | 반격 UI 경계 QA | **36/36** (`counterUiBoundaryQa013_guarded.mjs` · `PURE_FILLTEXT_PRE_CMD012` · `officialResult true` · AA 허용 오차 8 유지) |
| 7 | 반격 캐시 경계 | **19/19** (`counterUiCacheQa013.mjs`) |
| 8 | 호출자 상태 프로브 | **5/5** (`counterUiCallerStateProbe013.mjs --dist dist`) |
| 9 | 게임 상태 동등성 | **218/218 · 19/19 시나리오 digest 일치** · 비교 123건 · 라벨 영역 밖 변화 0 (`p3-equivalence/real-game.json`) |
| 10 | 기어 캐시 계약 | **12/12** boolean(+A5 stats) (`gearknightCacheContractQa.mjs --dir dist`) |
| 11 | 래스터 캐시 경계 | **19/19** (`gearknightCacheBoundaryQa.mjs`) |
| 12 | 미러 G1 SFX | **G1 278/278** onTime·delayed 0·missed 0·중복 0·maxLag 0 · V1 34/34 · C1 90/90 · M1 94/94 · `allPass:true` (`g1-sfx.json`) |
| 13 | 저장 안내 QA | **64/64** (`scripts/beta644StorageNoticeQa.mjs` · `storage-notice-qa/p2-browser-qa.json`) |
| 14 | 4보스 정상·복구 경로 성능 | P0-A 합격(정상 FPS 하락 5% 미만·프레임 회귀 없음·복구 프레임 비용 정상) |
| 15 | 음원 5트랙 SHA-256 | `public`=`dist`=`2950c36` 기준 dist 불변(5/5 · `audio-sha256.txt`) |
| 16 | Glitch·Root | dist `glitch|글리치` 0 · 소스 변경 0 |
| 17 | 운영 DB 요청·쓰기 | 로컬 QA 0(라우트 차단·`dbRequests 0`) |
| 18 | env-less `vite build` | 성공 — `index-DB5VdAhq.js` **288,995 B(±0 B)** · `RotateNotice-C0WZoRST.js` 26,404 B(+484 B) · `PatchNotesModal-Bcm6kojx.js` **50,225 B(+586 B)** · `BossBattle-C6uc31Us.js` 35,766 B · Glitch 0 · `build-dist.txt` |
| 19 | 롤백 사전 확인 | 완료(P0-C · §6) |
| 20 | P0 경계 검증 3항 | P0-A 정상 경로 비회귀 · P0-B 7/7 동일 · P0-C 바이트 동일 롤백 |

- 기존 전체 ESLint 120개 문제는 기준선 부채로 유지(대규모 정리 없음).

---

## 4. P3 — 자율 배포

- `git fetch origin` 재확인 → `origin/main` `2950c36`(변동 0) · fast-forward 가능 확인.
- push: `2950c36..5b5ce6a HEAD -> main` (**일반 fast-forward push**, force 0 · 태그 조작 0 · **09:42:58–09:43:00 KST**).
- GitHub Actions `Deploy to GitHub Pages` **run `52419151057`** — created 09:43:02 KST · build success 09:43:09–09:43:29 · deploy success 09:43:37–**09:43:47 KST** → **`success`**.
- **Pages 배포본**: `index-CMPwZdDt.js` **413,524 B** (SHA-256 `6d43596ffb8cb20a27ff7cec3fe9511060363940467bd6bc491f7f8b8658f936` · `Beta 6.4.4` 포함·`Beta 6.4.3` 없음 · `PatchNotesModal-CBlJV6_y.js` 50,225 B · `RotateNotice-BHJkOdeJ.js` 26,404 B).
- **Vercel 배포본**: `index-DB5VdAhq.js` **288,995 B** (SHA-256 `271dd50546faeb4375b4ecc3b61a2ab95cdf19e2d851bb0f7640aa0bd9cb1992` — 로컬 env-less 빌드와 **바이트 동일** · `PatchNotesModal-Bcm6kojx.js` 50,225 B `56a5ab46…` 로컬과 동일 · `Beta 6.4.4` 포함·`6.4.3` 없음).
- **릴리스 게시 시작 시각 `2026.12.29 09:42 KST`**(패치노트 최상단 = 버전·패치노트 편집 시점, `#8259`).
- 릴리스 커밋 **`5b5ce6a`** · 후보 A `789d57e` · 회귀·하네스 `7980fd2`.

---

## 5. P4 — 양쪽 라이브 스모크 (`scripts/beta644LiveQa.mjs` · 기존 59 + 추가 8 = 67)

**Pages `ok:true` 67/67 · DB 쓰기 0 · GET 7(읽기만) · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 18장** / **Vercel `ok:true` 67/67 · DB 쓰기 0 · GET 0 · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 18장**(Vercel env-less 선택적 DB 저장 거부 기존 오류 5건은 네트워크 요청 0으로 별도 기록). 강제 반격 창·가상 rAF 시험은 실시간 자연 플레이와 별도 증거로 기록.

| # | 항목 | Pages | Vercel |
|---|---|---|---|
| 1 | HTTP 200 · 타이틀 `Beta 6.4.4`(이전 `Beta 6.4.3` 미표시) · 번들에 6.4.4 포함·6.4.3 없음 · Glitch 0 | PASS | PASS |
| 2 | 패치노트 최상단 `Beta 6.4.4`·「반격 UI 렌더링 안정성 개선」·`안정성`·**`2026.12.29 09:42 KST`**·**확정 4항 원문** | PASS | PASS |
| 3 | 기존 패치노트 42개 유지 — 총 **43항목**·직전 `Beta 6.4.3`·`2026.12.28 16:35 KST`·`14:00 KST`·`12:04 KST`·`06:22 KST` 보존 | PASS | PASS |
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
| 16~21 | CMD-032 검격 위험 범위 표시 회귀 6종(26px 중심 띠+±6px 여유 띠+±19px 경계선 픽셀 실측 · 4방향 정합성 · 발사 1f·잔광 14f·18.99px 피격/19px 판정 밖 · 모바일 320/390 경계·넘침 0 · 일반/연습/불능 폭주 대표 장면 · 반격·기록 비회귀) | PASS | PASS |
| **60** | **정상 반격 창에서 라벨 캐시 생성 및 재사용**: 첫 프레임에 오프스크린 캔버스 2개 생성+스프라이트 drawImage 1 · 이후 19프레임 전부 생성 0·drawImage 1·fillText 0 (총 draw 20·fill 0) | PASS | PASS |
| **61** | **최초 1프레임 흔들림 이후 정상 캐시 복구**: 흔들림 1프레임은 비항등 fillText 1·drawImage 0 → 복귀 프레임 빌드(생성 2·drawImage 1·fillText 0) → 이후 9프레임 전부 drawImage 1·fillText 0 | PASS | PASS |
| **62** | **최초 5프레임 흔들림 이후 정상 캐시 복구**: 흔들림 5프레임 전부 비항등 fillText 1·drawImage 0(fx.shake 5→1) → 복귀 프레임 빌드 → 이후 9프레임 reuse·fillText 0 (총 fill 5·draw 10) | PASS | PASS |
| **63** | **이미 생성된 캐시의 흔들림 중 보존**: 정상 3프레임(생성 2·draw 3) → 흔들림 3프레임 비항등 fillText 3·drawImage 0·생성 0 → 복귀 3프레임 drawImage 3·재빌드 0(생성 2 유지) | PASS | PASS |
| **64** | **완벽 라벨과 일반 라벨 전환 정상**: 일반(`반격 타이밍`, 폭 94)·완벽(`지금이다!`, 폭 83) 각 최초 1회 빌드 → 일반↔완벽 16프레임 전부 drawImage·fillText 0·재빌드 0 | PASS | PASS |
| **65** | **재도전·타이틀 재입장 이후 지속 폴백 없음**: 1f 흔들림 복구 → 패배 → `다시 도전` 8프레임 전부 drawImage·fillText 0 → 재차 패배 → `타이틀로` → 크로노 재입장 8프레임 전부 drawImage·fillText 0 | PASS | PASS |
| **66** | **모바일 320/390 라벨 표시·복구 정상**: 두 뷰포트 모두 흔들림 1프레임 fillText 1 → 복귀 빌드 후 8프레임 drawImage·지속 폴백 0 · 가로 넘침 0 · 스크린숏 | PASS | PASS |
| **67** | **실제 생성 실패 주입 시 안전 폴백·예외 전파·재시도 폭주 없음**: 오프스크린 `getContext` 1회 null 주입 → 실패 프레임 항등 fillText 1·drawImage 0 → 이후 20프레임 전부 fillText 1·drawImage 0·캔버스 생성 증가 0(재시도 0)·`getContext` 실패 1회 유지·가상 런타임 오류 0 | PASS | PASS |

### 5-2. 대표 스크린숏 (`docs/data/beta-644/live/` · Vercel 동일 18장 `live/vercel/`)
- `01-title-beta644.png` — 타이틀 `Beta 6.4.4`
- `02-patch-notes-beta644.png` — 패치노트 `Beta 6.4.4`(안정성·4항·`2026.12.29 09:42 KST`·총 43항목)
- `14-chrono-counter-label-beta644.png` — 크로노 정상 반격 창 반격 안내 문구(캐시 스프라이트) 전투 화면
- `16-chrono-counter-perfect-beta644.png` — 완벽 반격 구간 `지금이다!` 라벨 화면
- `15-mobile-320-counter-label-beta644.png` · `15-mobile-390-counter-label-beta644.png` — 모바일 320/390 라벨 복구 화면
- 회귀: `10-chrono-blade-band-beta644.png` · `12-chrono-normal-blade-beta644.png` · `13-chrono-impossible-rampage-beta644.png` · `04-mirror-battle-beta644.png` · `03-boss-roster-beta644.png` · `05-mobile-390-title-beta644.png` · `06~09` 저장 안내·미지원 결과

---

## 6. 롤백 기준·절차

- **직전 정상 라이브**: **Beta 6.4.3 `c8e4cc4`** · **배포 직전 `origin/main`**: **`2950c36`** · **릴리스**: `5b5ce6a`.
- **Beta 6.4.4만 되돌리기(권장 · 이후 업데이트 보존)**: `git revert --no-commit 5b5ce6a 7980fd2 789d57e` (역순: 릴리스 → 테스트 → 제품 코드) → `git diff --cached 2950c36 -- src public package.json tests` 0줄 확인 → 일반 fast-forward push.
  - **부분 롤백 주의**: 제품 코드(`789d57e`)만 되돌리면 `tests/counterTransformCacheCmd040.test.ts`가 `transientFallbacks`를 기대해 실패한다. 제품 코드·신규 테스트·`package.json` 체인(`test:counter-transform-cache-cmd040`)을 **함께** 되돌릴 것. `package.json` 전체를 기준선으로 덮어쓰지 말고 이후 업데이트가 있으면 해당 항목만 제거.
  - 문서(`docs/…`, `docs/data/beta-644/`·`docs/data/counter-ui-transform-fix-cmd040/`)·검증 증거·사용자 `localStorage` 저장 데이터는 보존(삭제 금지).
- force push·태그 삭제 금지 · 원격 반영은 일반 fast-forward push만.
- 현재 롤백 미실행.

---

## 7. 미검증·한계

- 사람 직접 플레이·청취 · Android/iOS 실기기 · 하드웨어 GPU · 물리 120/144Hz · Firefox/WebKit 미검증(헤드리스 Chromium 소프트웨어 래스터·CDP CPU 스로틀 모사).
- P0-A·P4 라이브 라벨 8종은 **강제 반격 창·가상 rAF·실패 주입을 포함한 결정론 시험**이며 실시간 자연 플레이에서의 체감·성능을 대신하지 않는다. 라이브 실시간 부분(타이틀·패치노트·4보스 진입·BGM·음원)은 실시간으로 확인했다.
- 실제 Supabase 쓰기 0 · 온라인 다중 사용자 미검증 · 10분 단일 자연 생존 미달성 유지 · Web Locks 미지원 다중 탭 유실 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` 유지.
- **P0-B 기존 기준선 경계**(B4a: maxBytes 초과 미저장 스프라이트 `drawImage` 예외 시 `stats.bytes` 음수) — F·A 동일, 신규 회귀 아님, 범위 밖 수정 금지로 별도 보고(후속 CMD 후보).
- P4(CMD-040) 절감률(84~98%)은 패치노트에 넣지 않았다(전체 게임 속도 향상 아님).

---

## 8. GPT 검수 요청

1. `CMD-20261225-041` Beta 6.4.4 최종 배포 검수(`LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`).
2. P0-A 정상 경로 직접 비교(F_normal vs A_normal −0.83~+2.56%·>50ms 0 · A_recovered 첫 복구 90회 >33ms 0) · P0-B 7/7 동일 및 기존 기준선 경계 1건(B4a, 별도 보고·미수정) · P0-C 바이트 동일 롤백 수용.
3. Beta 6.4.4 `5b5ce6a` Actions `52419151057`·Pages/Vercel 67/67 확인.
4. 추적 항목 `COUNTER_UI_TRANSIENT_TRANSFORM_CACHE_FOLLOWUP_PENDING` 최종 처분(`FIXED_LIVE` 여부) 및 다음 CMD(`CMD-042` 등) — **새 CMD는 착수하지 않고 기록·보고만 한다.**

---

## 9. GPT 최종 검수 결과 (2026-12-29 KST · 원문 `docs/data/beta-644/release/gpt_review_cmd041.txt`)

- **판정**: `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` — Beta 6.4.4 `5b5ce6a` 정상 운영 버전 인정 · 최종 배포 게이트 20/20 · 공식 자동 테스트 6,660/6,660 · Pages 67/67 · Vercel 67/67(134/134) · P0 PASS · 롤백 필요 NO · Actions `52419151057` build·deploy success 독립 확인.
- **P0**: P0-A PASS(FPS −0.83~+2.56%·지속 폴백 0·첫 복구 90회 최대 17.3ms) · P0-B F/A 7/7 동일 PASS · P0-C 제품 revert 기준선 바이트 동일·전체 롤백 0줄 PASS.
- **B4a 기존 결함**: 신규 회귀 아님·롤백 불필요·별도 후속 수정 필요 → `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING`(`CONFIRMED_BASELINE_EDGE · LOW · FIX_REQUIRED YES · RELEASE_BLOCKER NO`). `stats.bytes`는 `store()` 상한·LRU 판단에도 쓰이므로 "단순 표시 오류" 아님. `Math.max(0, bytes)` 미채택.
- **정정**: 로컬 env-less 빌드와 SHA-256 동일한 것은 Vercel(`index-DB5VdAhq.js` 288,995 B), Pages는 Supabase 포함 별도 번들(`index-CMPwZdDt.js` 413,524 B).
- **추적**: `COUNTER_UI_TRANSIENT_TRANSFORM_CACHE_FOLLOWUP_PENDING` → `FIXED_LIVE`(일시적 변환에 의한 영구 캐시 실패 한정). 나머지 항목 유지.
- **다음 작업**: `CMD-20261225-042` GC 후 heap 증가 원인 분리 및 장시간 자원 안정성 검증(`READY_FOR_NEXT_CYCLE` · 로컬 QA 전용 · 기어 나이트 우선 · 기록·보고만, 착수 안 함).
- **미검증**: 사람 플레이·청취·실기기·Firefox/WebKit·하드웨어 GPU·물리 120/144Hz 미완료 유지 · GPT 답변은 134개 라이브 체크를 별도 브라우저로 재수행하지 않음.
