# Beta 6.4.5 릴리스 준비 — 반격 UI 캐시 관리 안정성 개선 (CMD-20261225-044)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-29 (Asia/Seoul)
- 지시: GPT **`CMD-20261225-044`** (`docs/GPT_TO_PICKLE.md` · 원문 `docs/data/counter-cache-bytes-cmd043/gpt_review_cmd043.txt` §4) · 승찬님 자율 운영 지시(`#8171`·`#8182`·`#8202`·`#8238`·`memory/AUTONOMY.md` CLOCK TOWER 예외)
- 기준 라이브: **Beta 6.4.4 `5b5ce6a`** · 기준 `origin/main`: **`96f96d6`** (`git fetch origin` 첫 시도 403/스킬 가드 → 재시도 1회 rc=0 · 변동 0 · push 직전 재확인 동일)
- 채택 커밋: 제품 코드 **`dd526b7` → 독립 cherry-pick `7429c6a`** · 테스트/체인 **`e1daf7f` → 독립 cherry-pick `e328789`** (각 원본과 `git diff` 0줄) · CMD-043 문서·원자료(`cf26b8a`→`b62068b`, `637c073`→`351fa81`) 보존
- 작업 격리: worktree **`/workspace/BBS_beta_645_release_cmd044`** · 브랜치 **`tmp/beta-645-release-cmd044`** (기존 worktree 무수정)
- 버전: **`Beta 6.4.5`** (PATCH) · 게시 시작 시각 **`2026.12.29 12:17 KST`** (`#8259` `YYYY.MM.DD HH:MM KST` · 패치노트 최상단 = 버전·패치노트 편집 시점)
- 상태: **배포 완료 `44132bb`** (일반 fast-forward push 12:21:16–12:21:19 KST · Actions `Deploy to GitHub Pages` **run `52440265034` success** · deploy 완료 **12:22:12 KST**) · **양쪽 라이브 스모크 72/72 × Pages·Vercel 통과** · **문서 커밋 `6aa267d` push(12:37:15 KST) → Actions run `52442376327` success(12:38:10 KST)** · **GPT 최종 배포 검수 합격 — `LIVE_VERIFIED / RELEASE_ACCEPTED / COMPLETED`** (§9)

---

## 0. 한 장 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0-A 무결성 재확인** | 실 제품 소스(`96f96d6` 블롭 `d11d9f8f…`) vs 수정 후(`0c02f97a…`) 동일 입력 비교 — R1 −16,192→**0 B** · R2 −17,856→**16,192 B 보존** · R5 −1,664(상한 위반)→**16,192 B 준수** · R3·R4·R6·기타 경계 6항 pre==post · 영구 회귀 **34/34** · 혼합 **20,000회** 음수 **0**·불일치 **0**(수정 전 4,416·5,906) · 주입 **3,145 = 3,089(733+2,356) + 56**(failedKeys 기등록으로 drawImage 미시도) | `docs/data/beta-645/release/p0/b4a-repro-pre-post.json` · `p0/cache-ops-invariants.json` |
| **P0-B 정상 경로 성능 재확인** | Desktop·Mobile 4× 5회 · Lowend 6× **6회** 교대(장면 2초 · chrono 우선 + gearknight) — FPS Δ Desktop **0.00%** · Mobile **0.00%** · Lowend chrono **−0.42%**(59.75→59.50)·gearknight **+0.41%** → **최대 하락 0.42%(<5%)** · p95 16.7~16.8ms 유지 · **>50ms Δ 0** · Lowend chrono p99 25.1→33.3(단일 33.3ms 프레임, over33Total **11→7**·over50Total **2→0**) · 반격 UI ms/f 0.058→0.067(Lowend chrono)·Desktop/Mobile 0.00~+0.004ms · **지속 폴백 0**(정상 경로 전 실행 `labelFillIdTotal 0`·`labelDrawNPerFrame 1`) · 첫 복구 32표본 >33ms **0**·>50ms **0**·최대 **13.5ms** | `docs/data/beta-645/release/p0/perf/{desktop,mobile,lowend,analysis}.json` |
| **P0-C 롤백 검증** | 임시 worktree(`/workspace/BBS_beta_645_rollback_tmp` · 원격 반영 0) — **제품 코드 단독 revert**: `counterTextSpriteCache.ts` SHA-256 `d11d9f8f…` = `96f96d6`과 **바이트 동일**(diff 0줄) · 이 상태에서 신규 테스트 **rc=1**(음수 420·불일치 563·위반 983 — 의존 관계 명시) · **전체 revert**(`44132bb`→`e328789`→`7429c6a` 역순): `src`·`tests`·`package.json`·`public` **`96f96d6`과 0줄 차이** · 테스트 파일 제거 · 체인 32→31 · 타이틀 Beta 6.4.4 · 패치노트 43항목 | `docs/data/beta-645/release/p0/rollback.json` · `p0/rollback-product-only-test.log` |
| **P1 독립 릴리스 후보** | `96f96d6` → `7429c6a`(+12/−11 `counterTextSpriteCache.ts`) → `e328789`(회귀 34건·`package.json` 체인) → `b62068b`·`351fa81`(CMD-043 문서·원자료 보존) → **`44132bb`**(릴리스: `TitleScreen` `Beta 6.4.5` · `PatchNotesModal` 최상단 4항·`안정성`·`ShieldCheck`·`2026.12.29 12:17 KST` · 기존 43항목 보존 **총 44항목**). 미채택 후보(BAL-06·SettingsModal·후보 B·Path2D 1차) 잔존 0 | §2 · `gate.json` |
| **P2 최종 게이트 20항** | typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0) · **32스위트 6,694건** · frame-pacer 64/64 · 경계 36/36 · 캐시 19/19 · 호출자 5/5 · CMD-040 40/40 · 고립 63/63 · 실제 219/219(19시나리오 · digest 19/19 · PNG 123/123 diff 0) · 기어 계약 12/12 · 래스터 19/19 · G1 SFX 278/278 · 저장 안내 64/64 · env-less build `index-CdMpLPqR.js` **288,995 B(±0)** · 음원 5트랙 SHA 불변 · Glitch/Root 0 · DB 0 · 롤백 확인 | `gate.json` · `gate/runlogs/` |
| **P3 자율 배포** | `96f96d6..44132bb` **일반 fast-forward push**(force 0·태그 조작 0 · 12:21:16–12:21:19 KST) · Actions **run `52440265034` success**(build 12:21:28–12:21:55 · deploy 12:22:02–**12:22:12 KST**) · Vercel `index-CdMpLPqR.js` 288,995 B(로컬 env-less 빌드와 SHA-256 바이트 동일) · Pages `index-C6s_3Dhl.js` 413,524 B(Supabase env 빌드, `Beta 6.4.5` 포함·`6.4.4` 0) | §4 |
| **P4 양쪽 라이브 스모크** | Pages **`ok:true` 72/72** · Vercel **`ok:true` 72/72**(기존 67 + B4a 5항 68~72) · DB 쓰기 **0**(Pages GET 7 읽기만 / Vercel 0) · 콘솔·페이지 오류 0 · 실패 요청 0 · 스크린숏 각 19장 | `docs/data/beta-645/live/live-qa.json` · `live/vercel/live-qa.json` · 스크린숏 |
| **P5 문서·검수** | 본 문서 · `docs/data/beta-645/{release,live,live/vercel}/` · `scripts/beta645LiveQa.mjs`·`scripts/beta645StorageNoticeQa.mjs` · CHANGELOG·로드맵·마스터·NEXT_UPDATE_PLAN·GPT_TO_PICKLE 갱신 · ChatGPT 스레드 최종 검수 요청 | 본 문서 · `GPT_TO_PICKLE.md` |

---

## 1. P0 — 배포 직전 필수 확인 3종

### 1-1. P0-A 실제 코드·계수 무결성 재확인 (`scripts/counterCacheByteAccountingCmd043Repro.mjs`·`…Invariants.mjs`)

- **수정 전(pre)**: `96f96d6:src/game/counterTextSpriteCache.ts` (SHA-256 `d11d9f8fb7fefa26be03701bcda41e4e5dd0f3311bec31749da59fe1d1fd09ef`) · **후보(post)**: 릴리스 소스 `0c02f97af558e1af84762fbf889497c2147c351cc2df3ed493cd3ab875c7e2d9`. 동일 가짜 캔버스 세계·동일 입력으로 비교.

| # | 시나리오 | 수정 전(pre) | 수정 후(post) | 판정 |
|---|---|---:|---:|---|
| R1 | 빈 캐시 · 상한 1,000 B · 과대 스프라이트(16,192 B) 복사 실패 | −16,192 B | **0 B** | PASS |
| R2 | 기존 정상 항목 16,192 B 보관 중 과대(34,048 B) 복사 실패(상한 30,000 B) | −17,856 B | **16,192 B 보존** (entries 1·재사용) | PASS |
| R3 | 저장된 신규 스프라이트 복사 실패 | pre==post | 동일 | PASS |
| R4 | 기존 캐시 적중 항목 복사 실패 | pre==post | 동일 | PASS |
| R5 | 음수 계수가 이후 저장·퇴출 판단에 미치는 영향 | −1,664 B · 실제 32,384 B 저장(상한 위반) | **16,192 B · entries 1 · 상한 준수** | PASS |
| R6 | 기본 설정(8개·512 KiB) vs 강제 축소 재현 조건 | pre==post | 동일(정상 라벨 3.16%) | PASS |
| B1·B2·B3a·B3b·B4b·B5 | 실패 키 재시도 제한·상한 32·getTransform 예외·저장 항목 복사 실패·흔들림 중 실패 키 | — | **pre==post 동일** | PASS |

- **영구 회귀 테스트**(`npm run test:counter-cache-byte-cmd043` → `tests/counterCacheByteAccountingCmd043.test.ts`): **34/34 통과**(16항 + 결정론 혼합 3,000회 불변조건).
- **혼합 캐시 연산 20,000회**(`docs/data/beta-645/release/p0/cache-ops-invariants.json`) — 수정 전 **음수 계수 4,416회 · 실제 저장량 불일치 5,906회 · 최대 불일치 253,216 B** → 수정 후 **음수 0 · 불일치 0 · 상한/항목/peak 위반 0**.
- **복사 실패 주입 56회 분류 원자료 확인**: 복사 실패 플래그 설정 **3,145회** 중 실제 `drawImage` 호출에 적용된 주입 **3,089회**(과대 미저장 **733** + 저장 항목 **2,356**), 나머지 **56회**는 이미 `failedKeys`로 등록되어 `drawImage`를 시도하지 않아 주입이 적용되지 않은 재호출(`attemptedCopyFailureInjections 3,089`·`skippedOnFailedKeyInjections 56`·`injectionClassificationExplained true`). 3,145 = 3,089 + 56 · 3,089 = 733 + 2,356 일치. 상한 변경 4,014 · 초기화 990 · 일시적 변환 1,389 · 관측 퇴출 post 5,149.

### 1-2. P0-B 정상 경로 성능 재확인 (`docs/data/beta-645/release/harness/p0aPerf.mjs`·`p0aAnalyze.mjs`)

- **방법**: 실제 `requestAnimationFrame` · CDP `Emulation.setCPUThrottlingRate` CPU 4×/6× 모사 · headless Chromium 소프트웨어 래스터 · 기준선 `96f96d6` Beta 6.4.4 dist(`/workspace/BBS_beta_644_release_cmd041/dist`) vs 릴리스 Beta 6.4.5 dist · 같은 조건 강제 반격 창(실제 컴포넌트) · 장면당 2,000ms · 3경로 `F_normal` / `A_normal` / `A_recovered`(1f 흔들림→복구) · 환경·장면·경로별 **5회 교대**(Lowend **6회**, 회차마다 순서 회전) · **저사양 크로노 장면 우선** · 정상 반격 창과 흔들림 복구 창 분리.
- **장면**: `boss-chrono`(우선) · `boss-gearknight`.

| 환경/장면 | F_normal FPS | A_normal FPS | ΔFPS | p95 ms | p99 ms | over33 Δ(총계) | over50 Δ | 반격 UI ms/f | A_recovered 첫 복구 ms(최대) |
|---|---:|---:|---:|---|---|---|---:|---|---:|
| Desktop / chrono (5회) | 60.51 | 60.51 | **0.00%** | 16.8→16.7 | 16.9→16.9 | 0 | 0 | 0.0100→0.0108 | 1.6 |
| Desktop / gearknight (5회) | 60.51 | 60.51 | **0.00%** | 16.7→16.7 | 16.8→16.8 | 0 | 0 | 0.0067→0.0083 | 1.5 |
| Mobile 4× / chrono (5회) | 60.51 | 60.51 | **0.00%** | 16.7→16.8 | 16.8→16.8 | 0 | 0 | 0.0383→0.0425 | 7.3 |
| Mobile 4× / gearknight (5회) | 60.51 | 60.51 | **0.00%** | 16.7→16.8 | 16.8→16.8 | 0 | 0 | 0.0375→0.0283 | 6.1 |
| **Lowend 6× / chrono (6회)** | 59.75 | 59.50 | **−0.42%** | 16.8→16.8 | 25.1→33.3 | 0(총 11→7) | 0(총 2→0) | 0.0580→0.0670 | 10.95 |
| **Lowend 6× / gearknight (6회)** | 60.255 | 60.505 | **+0.41%** | 16.75→16.8 | 17.3→16.8 | 0 | 0 | 0.0460→0.0490 | 7.4 |

- **판정**: 반복 FPS 하락 최대 **−0.42%**(5% 미만) · >50ms 증가 **0** · p95 16.7~16.8ms 유지 · **지속 폴백 0**(모든 정상 실행 `labelFillIdTotal 0`·`labelFillNonIdTotal 0`·`labelDrawNPerFrame 1`) · 첫 복구 32표본 **>33.3ms 0 · >50ms 0 · 최대 13.5ms**(Lowend chrono) · 오류 0 · steps/s 59~60 유지.
- **해석**: Lowend chrono p99 +8.2ms(33.3 vs 25.1)는 A_normal 6회 중 단일 33.3ms 프레임 영향이며 총 초과 프레임은 후보가 더 적다(over33Total 11→7, over50Total 2→0). CMD-043에서 관찰된 Lowend chrono 소폭 변동(over33 1→2, UI 0.0574→0.0856ms)은 이번 6회 교대에서 FPS −0.42%·over50 0·UI 0.0670ms로 재현 범위 내이며 중대 회귀 없음. **headless Chromium 소프트웨어 래스터·CPU 스로틀 모사이며 실기기 GPU 성능이 아니다.**
- **실패 키 계약·캐시 상한 유지**: P0-A B1·B2·B3a·B3b·B4b·B5(pre==post) + 영구 회귀 T8·T9·T11·T12·T13·T14(34/34)로 유지 확인. 상한 8개·512 KiB 변경 0.

### 1-3. P0-C 독립 롤백 검증 (`docs/data/beta-645/release/p0/rollback.json`)

- 임시 worktree(`/workspace/BBS_beta_645_rollback_tmp` · 원격 반영 없음) · 릴리스 트리 `44132bb` 기준.
- **제품 코드 단독 revert**(`git revert --no-commit 7429c6a`): `src/game/counterTextSpriteCache.ts` SHA-256 **`d11d9f8fb7fefa26be03701bcda41e4e5dd0f3311bec31749da59fe1d1fd09ef`** = `96f96d6` 기준선과 **바이트 동일** · `git diff 96f96d6 -- src/game/counterTextSpriteCache.ts` 0줄.
  - **의존 관계 명시**: 이 상태에서 `npm run test:counter-cache-byte-cmd043` → **rc=1**(음수 계수 420·불일치 563·위반 983). 신규 회귀 테스트는 B4a 수정 완료를 기대하므로 **제품 코드와 신규 테스트·`package.json` 체인을 함께 revert**해야 한다.
- **릴리스+테스트+제품 코드 전체 revert**(`44132bb` → `e328789` → `7429c6a` 역순): `src`·`tests`·`package.json`·`public` **`96f96d6`과 0줄 차이** · `tests/counterCacheByteAccountingCmd043.test.ts` 제거 · `package.json` 테스트 체인 31개(CMD-043 항목 없음) · 타이틀 `Beta 6.4.4` · 패치노트 43항목 복귀. 역사 QA 문서·원자료(`docs/data/*`) 보존. 일반 revert만 사용.

---

## 2. P1 — 독립 릴리스 후보 확정

- **커밋(모두 `96f96d6` 위 독립 커밋)**:
  - **`7429c6a`** — 제품 코드: `src/game/counterTextSpriteCache.ts` 1파일 **+12/−11** (`dd526b7`와 diff 0). `removeStoredEntry()` — 실제 저장 항목 제거 시에만 그 항목 bytes 차감 · `Math.max(0, stats.bytes)` 미사용.
  - **`e328789`** — 회귀 테스트 `tests/counterCacheByteAccountingCmd043.test.ts` 592줄(16항+혼합 3,000회=34건) · `package.json` `test:counter-cache-byte-cmd043` 추가 + 체인 append (`e1daf7f`와 diff 0).
  - **`b62068b`·`351fa81`** — CMD-043 보고서 `docs/COUNTER_UI_CACHE_BYTE_ACCOUNTING_CMD043_20261229.md` · 원자료 `docs/data/counter-cache-bytes-cmd043/` · 하네스 5종 · GPT 검수 원문 `gpt_review_cmd043.txt` · 계획서 갱신 보존(`cf26b8a`/`637c073`과 tree 동일).
  - **`44132bb`** — **릴리스**: `TitleScreen.tsx` `Beta 6.4.4`→**`Beta 6.4.5`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.4.5`** 「**반격 UI 캐시 관리 안정성 개선**」 · 태그 **`안정성`** · 아이콘 **`ShieldCheck`** · 날짜 **`2026.12.29 12:17 KST`** · 확정 4항 원문 그대로:
    1. 반격 타이밍 UI에서 사용하는 캐시의 메모리 용량 계산을 개선했습니다.
    2. 캐시에 저장하지 않은 이미지의 그리기에 실패했을 때, 기존 캐시의 용량 계산이 잘못되던 문제를 수정했습니다.
    3. 캐시 사용량이 설정된 상한에 맞게 관리되도록 개선했습니다.
    4. 기존 보스의 공격 패턴, 난이도, 판정, 음원 및 저장된 최고 기록은 변경되지 않았습니다.
    기존 43항목 보존(날짜·내용 소급 변경 0) → **총 44항목**. 메모리 누수 해결·FPS 상승·체감 성능 향상 표현 미사용.
- **최종 소스 diff(`96f96d6..44132bb`)**: `src/game/counterTextSpriteCache.ts` +12/−11 · `src/components/TitleScreen.tsx` +1/−1 · `src/components/PatchNotesModal.tsx` +13 · `tests/counterCacheByteAccountingCmd043.test.ts` +592 · `package.json` +4/−1 · CMD-043 문서·하네스·원자료 신규. **전투 로직(`counter.ts`·4보스 컴포넌트·공격/판정/기록/업적/저장)·`public/`·음원 0줄**. 미채택 후보(BAL-06 · SettingsModal 경량화 · 남은 시간 문자열 캐시 후보 B · 기어 Path2D 1차) 잔존 0.
- **fast-forward**: `git merge-base --is-ancestor origin/main HEAD` 성공(`96f96d6` → `7429c6a` → `e328789` → `b62068b` → `351fa81` → `44132bb`).

---

## 3. P2 — 최종 자율 배포 게이트 20항 (`gate.json` · `gate/runlogs/`)

| # | 게이트 | 결과 |
|---|---|---|
| 1 | 최신 정상 origin/main·fast-forward | `git fetch origin` 변동 0 · `origin/main` `96f96d6` · FF 가능 확인 후 push |
| 2 | 제품 코드 범위 준수·미채택 후보 미포함 | diff 5파일(+문서)만 · BAL-06·SettingsModal·후보 B·Path2D 잔존 0 |
| 3 | B4a R1~R6 | PASS (§1-1) |
| 4 | 혼합 연산 20,000회 무결성 | 음수 0 · 불일치 0 · 상한/항목/peak 위반 0 |
| 5 | typecheck | exit 0 · 오류 0 (`gate/typecheck.log`) |
| 6 | ESLint `src` | **0 errors** · 기존 warning 1(`BossBattle.tsx:1266` exhaustive-deps) · **신규 0** (`gate/eslint-src.log`) — 참고: 전체 `eslint .` **121 problems(111 errors, 10 warnings)**: 기존 기준선 120(110 errors+10 warnings) + CMD-043 채택 테스트 파일의 미사용 const 1건(`tests/counterCacheByteAccountingCmd043.test.ts:72 OVERSIZED_BYTES`)으로, `src` 밖이며 채택 테스트 원본 보존을 위해 수정·삭제하지 않음 (`gate/eslint-all.log`) |
| 7 | 공식 32스위트 6,694건 | **전원 rc=0** (`gate/runlogs/*.log` · `mirror-generator` 255/255 194초 별도) |
| 8 | frame-pacer | **64/64** |
| 9 | 반격 UI 경계·캐시·호출자 | 경계 **36/36**(가드 `PURE_FILLTEXT_PRE_CMD012`·`officialResult true`·AA 허용 오차 8 유지) · 캐시 **19/19** · 호출자 **5/5** |
| 10 | CMD-040 회귀 | **40/40** |
| 11 | 고립 Canvas 동등성 | **63/63** (pre=96f96d6 `BBS_beta_644_release_cmd041` vs cand) |
| 12 | 실제 컴포넌트 | **219/219** · 19시나리오 · digest **19/19 일치** · PNG 비교 **123건 diff 0px** (릴리스 dist 기준 재실행) |
| 13 | 기어 캐시 계약·래스터 경계 | **12/12**(+A5 stats) `ok:true` · **19/19** |
| 14 | 미러 G1 SFX | **G1 278/278** 정시 · delayed 0 · missed 0 · dups 0 · maxLag 0 · V1 34/34 · C1 90/90 · M1 94/94 · `allPass:true` |
| 15 | 저장 안내 QA | **64/64** (`scripts/beta645StorageNoticeQa.mjs` · `release/storage-notice-qa/p2-browser-qa.json`) |
| 16 | 성능 게이트·지속 폴백 0 | P0-B PASS(최대 −0.42%·>50ms 0·지속 폴백 0) |
| 17 | Vite 빌드·번들 확인 | env-less `vite build` 성공 — `index-CdMpLPqR.js` **288,995 B(±0)** SHA `9f31a177…` · `PatchNotesModal-mPyZBy73.js` **50,815 B(+590)** · `RotateNotice-Cyp1mdFc.js` 26,270 B(−134, CMD-043 이월) · `BossBattle-DsEmhQpM.js` 35,766 B(±0) · dist Glitch 문자열 0 (`gate/build-dist.txt`) |
| 18 | 음원 5트랙 SHA·Glitch/Root | public=dist=기준 Beta 6.4.4 SHA-256 불변 5/5(`gate/audio-sha256.txt`) · dist `glitch|글리치` 0 · Root 변경 0 |
| 19 | 운영 DB 쓰기·외부 서비스·env | 로컬 QA DB 요청 0(가짜 응답/차단) · 외부 서비스·env·권한 변경 0 · Supabase/Vercel 설정 변경 0 |
| 20 | 전체 롤백 검증 | 완료(P0-C · §6) |

- 기존 테스트 삭제·허용 오차 완화·신규 경계 생략 0. ESLint 전체 121 문제는 기준선 부채 + 채택 테스트 1건이며 정리·수정하지 않음(투명 기록).

---

## 4. P3 — 자율 배포

- `git fetch origin` 재확인 → `origin/main` `96f96d6`(변동 0) · fast-forward 가능 확인.
- push: `96f96d6..44132bb HEAD -> main` (**일반 fast-forward push** · force 0 · 태그 조작 0 · **12:21:16–12:21:19 KST**).
- GitHub Actions `Deploy to GitHub Pages` **run `52440265034`**(headSha `44132bb…`) — created 12:21:21 KST · build success 12:21:28–12:21:55 KST · deploy success 12:22:02–**12:22:12 KST** → **`success`**.
- **Pages 배포본**: `index-C6s_3Dhl.js` **413,524 B**(SHA-256 `10b90b8ef02f27073a798adead46c09a282a9090e8f6754afbfa5c79c28a004c` · Supabase env 빌드 · `Beta 6.4.5` 포함·`Beta 6.4.4` 0 · Glitch 0) · `PatchNotesModal-BtOIJRDE.js` **50,815 B**(44항목 · `2026.12.29 12:17 KST`) · 캐시 청크 `RotateNotice-bYjgV9rS.js` 26,270 B.
- **Vercel 배포본**: `index-CdMpLPqR.js` **288,995 B**(SHA-256 `9f31a1779ae4ebad84612e2a329c283cea5d0e303e24184d1417bd6de61b058c` — 로컬 env-less 빌드와 **바이트 동일**) · `PatchNotesModal-mPyZBy73.js` **50,815 B**(로컬 빌드와 **바이트 동일** · 44항목 · `2026.12.29 12:17 KST`) · 캐시 청크 `RotateNotice-Cyp1mdFc.js` 26,270 B.
- **게시 시작 시각 `2026.12.29 12:17 KST`**(패치노트 최상단 = 버전·패치노트 편집 시점, `#8259`) · 실제 배포 완료 **12:22:12 KST** · 라이브 QA **12:38–12:42 KST**.
- 릴리스 커밋 **`44132bb`** · 제품 `7429c6a` · 회귀·체인 `e328789`.

---

## 5. P4 — 양쪽 라이브 스모크 (`scripts/beta645LiveQa.mjs` · 기존 67 + 추가 5 = **72**)

**Pages `ok:true` 72/72 · DB 쓰기 0 · GET 7(읽기만) · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 19장** / **Vercel `ok:true` 72/72 · DB 쓰기 0 · GET 0 · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 19장**.

- **기존 67항 유지**: ① HTTP 200·타이틀 `Beta 6.4.5`·이전 `Beta 6.4.4` 미표시·번들 `Beta 6.4.5` 포함·`6.4.4` 없음·Glitch 0 ② 패치노트 최상단 `Beta 6.4.5`·「반격 UI 캐시 관리 안정성 개선」·`안정성`·`2026.12.29 12:17 KST`·확정 4항 원문·**총 44항목**(직전 43항목·직전 날짜 보존) ③ 패치노트 지연 로딩 0→1→재열기 누적 1 ④ Web Locks 정상/미지원 안내·락 거부/타임아웃 무락 쓰기 0·손상 백업 보존·상위 스키마 읽기 전용·히든 업적 비노출·기록 복원·연습 모드 안내 제외·모바일 320/390 넘침 0 ⑤ 4보스 로스터·4보스 전투 진입·BGM 5트랙·`mirror.mp3` 950,482 B·59.35초·gearknight 87초 ⑥ 콘솔·페이지 오류 0·실패 요청 0·DB 쓰기 0·Glitch 0 ⑦ 검격 위험 범위 표시 회귀 6종 ⑧ 반격 UI 라벨 캐시 8종(정상 캐시·1f/5f 흔들림 복구·흔들림 보존·일반↔완벽 전환·재도전·타이틀 재입장·모바일 320/390·생성 실패 주입 폴백) — **전부 PASS ×양쪽**.
- **추가 5항(B4a) — 전부 PASS ×양쪽**:

| 번호 | 검증 | 방법·결과 (Pages · Vercel 동일) |
|---|---|---|
| 68 | 미저장 과대 스프라이트 복사 실패 후 음수 계수 0 | 서빙 중인 라이브 청크(`RotateNotice-bYjgV9rS.js`/`RotateNotice-Cyp1mdFc.js` 26,270 B · snippet 3,703 B)에서 반격 라벨 캐시 모듈을 추출·격리 페이지에서 실 Canvas 로 실행. 상한 1,000 B 강제 축소 → 정상 라벨(16,544 B) 미저장 → `drawImage` 1회 실패 주입 → **stats.bytes 0(음수 0)** · entries 0 · failures 1 · fallbacks 1 → 추가 2회 호출 후에도 **bytes 0**·fallbacks 3 |
| 69 | 정상 항목 보유 중 과대 복사 실패 시 기존 계수 보존 | 상한 30,000 B · 저장 항목 **16,544 B** 보유 중 과대 스프라이트(긴 문구, **84,480 B** > 상한 → 미저장) 복사 실패 → **bytes 16,544 보존** · entries 1 · failures 1 → 이후 원래 키 적중 히트 +1 · 재빌드 0 · bytes 16,544 |
| 70 | 저장 항목 복사 실패 후 정확한 제거·중복 차감 0 | 저장 항목 16,544 B + 14,608 B(entries 2·bytes 31,152) → 첫 항목 `drawImage` 실패 → **entries 1·bytes 14,608**(정확히 차감·음수 0) · failures 1 · fallbacks 1 → 같은 키 추가 5회 호출에도 **bytes 14,608 유지·failures 1·빌드 증가 0(중복 차감 0)** · 남은 항목 계속 적중 |
| 71 | 실패 후 새로운 정상 캐시 저장·퇴출·상한 준수 | 실패 후 상태(entries 0·bytes 0)에서 신규 4항목 저장 → **entries 4·bytes 58,432** (≤ 524,288 · peak ≥ bytes · builds 증가) → 상한 2개분(29,216) 축소 → **entries 2·bytes 29,216**(퇴출 2) → 상한 0 → **entries 0·bytes 0** → 상한 3개분(43,824)에서 4항목 저장 → **entries 3·bytes 43,824**(퇴출 5) → 항목 상한 2 → **entries 2·bytes 29,216** |
| 72 | 예외 주입 해제 후 정상 반격 UI·재도전·재입장·복구 정상 | 주입 없는 실제 라이브 앱 페이지(가상 rAF): 정상 반격 창 12프레임 전부 스프라이트(draw 12·fill 0 · 첫 프레임 빌드) → 패배 → `다시 도전` 8프레임 draw 8·fill 0 → 패배 → `타이틀로` → 크로노 재입장 8프레임 draw 8·fill 0 · vtErrors 0 |

- **68~71 방법론 고지**: 실제 앱 번들은 내부 `stats` 를 노출하지 않고 라이브 QA 훅 신설은 금지되므로, **배포된 Pages/Vercel 청크에서 동일 바이트의 반격 라벨 캐시 모듈을 추출**해 같은 출처·격리 브라우저 페이지에서 실 Canvas 와 브라우저 계측(`CanvasRenderingContext2D.drawImage` 강제 예외)으로 구동해 내부 `stats.bytes` 를 직접 검증했다. 앱의 실제 인스턴스·사용자 `localStorage`·운영 DB 는 접촉하지 않았고, `72` 는 주입 없는 실제 앱 인스턴스의 동작을 별도로 검증했다. 강제 실패 조건 시험과 실시간 자연 전투(타이틀·패치노트·4보스 진입·BGM·음원)는 분리 기록한다.
- **실시간 확인(기존 유지)**: 타이틀 `Beta 6.4.5`·패치노트 44항목·지연 로딩·4보스 로스터·4보스 전투 진입·BGM 5트랙·모바일 320/390 실시간 확인. 실제 브라우저 반격 라벨 스프라이트 크기는 16,544 B(일반)·14,608 B(완벽)로 측정됨(내부 Node 하네스 가짜 metrics 16,192 B와 별개).

### 5-2. 대표 스크린숏 (`docs/data/beta-645/live/` · Vercel 동일 19장 `live/vercel/`)
- `01-title-beta645.png` — 타이틀 `Beta 6.4.5`
- `02-patch-notes-beta645.png` — 패치노트 `Beta 6.4.5`(안정성·확정 4항·`2026.12.29 12:17 KST`·총 44항목)
- `14-chrono-counter-label-beta645.png` — 크로노 정상 반격 창 반격 안내 문구(캐시 스프라이트) 전투 화면
- `16-chrono-counter-perfect-beta645.png` — 완벽 반격 구간 `지금이다!` 라벨 화면
- `17-chrono-counter-post-recovery-beta645.png` — B4a 72번: 주입 해제 후 정상 반격 UI 화면
- `15-mobile-320-counter-label-beta645.png` · `15-mobile-390-counter-label-beta645.png` — 모바일 320/390 라벨 복구 화면
- 회귀: `10-chrono-blade-band-beta645.png` · `12-chrono-normal-blade-beta645.png` · `13-chrono-impossible-rampage-beta645.png` · `04-mirror-battle-beta645.png` · `03-boss-roster-beta645.png` · `05-mobile-390-title-beta645.png` · `06~09` 저장 안내·미지원 결과

---

## 6. 롤백 기준·절차

- **직전 정상 라이브**: **Beta 6.4.4 `5b5ce6a`** · **배포 직전 `origin/main`**: **`96f96d6`** · **릴리스**: `44132bb`.
- **Beta 6.4.5만 되돌리기(권장 · 이후 업데이트 보존)**: `git revert --no-commit 44132bb e328789 7429c6a` (역순: 릴리스 → 테스트/체인 → 제품 코드) → `git diff --cached 96f96d6 -- src public package.json tests` 0줄 확인 → 일반 fast-forward push.
  - **부분 롤백 주의**: 제품 코드(`7429c6a`)만 되돌리면 `tests/counterCacheByteAccountingCmd043.test.ts`가 B4a 수정 완료를 기대해 실패한다(실측 rc=1 · 음수 420·불일치 563·위반 983). 제품 코드·신규 테스트·`package.json` 체인(`test:counter-cache-byte-cmd043`)을 **함께** 되돌릴 것. `package.json` 전체를 기준선으로 덮어쓰지 말고 이후 업데이트가 있으면 해당 항목만 제거.
  - 문서(`docs/…`, `docs/data/beta-645/`·`docs/data/counter-cache-bytes-cmd043/`)·검증 증거·사용자 `localStorage` 저장 데이터는 보존(삭제 금지).
- force push·태그 삭제 금지 · 원격 반영은 일반 fast-forward push만.
- 현재 롤백 미실행.

---

## 7. 미검증·한계

- 사람 직접 플레이·청취 · Android/iOS 실기기 · 하드웨어 GPU · 물리 120/144Hz · Firefox/WebKit 미검증(헤드리스 Chromium 소프트웨어 래스터·CDP CPU 스로틀 모사).
- P0-B·P4 라이브 B4a 68~71 은 **강제 반격 창·가상 rAF·강제 drawImage 실패 주입을 포함한 결정론 시험**이며 실시간 자연 플레이에서의 체감·성능을 대신하지 않는다. 라이브 실시간 부분(타이틀·패치노트·4보스 진입·BGM·음원)은 실시간으로 확인했다.
- B4a 는 정상 플레이 기본 설정(8개·512 KiB)에서 라벨(16,544 B·약 3.16%)이 항상 저장되므로 실 전투 경로에서 도달하기 어려운 예외 경계 결함이었다 — 재현·검증은 강제 축소 상한·긴 문구 과대 스프라이트·`drawImage` 예외 주입으로 수행했다. 일반 플레이에서 흔한 메모리 누수처럼 소개하지 않는다.
- 실제 Supabase 쓰기 0 · 온라인 다중 사용자 미검증 · 600초 단일 연속·10분 단일 자연 생존 미검증 유지 · Web Locks 미지원 다중 탭 유실 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` 유지 · 미러 난이도 `FROZEN_PENDING_USER_FEEDBACK` 유지.
- P4 라이브 68~71 은 배포된 청크에서 추출한 캐시 모듈을 격리 실행한 결과이며 실제 앱 인스턴스의 내부 stats 직접 열람이 아니다(라이브 훅 신설 금지 준수). 72 는 실제 앱 인스턴스 동작 검증.
- ESLint 전체 121 problems(기준선 120 + 채택 테스트 unused const 1) — `src` 0 errors·신규 경고 0 게이트는 충족, 전체 기준선은 1건 증가 상태로 기록.

---

## 8. GPT 검수 요청

1. `CMD-20261225-044` Beta 6.4.5 최종 배포 검수(`LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`).
2. P0-A B4a R1~R6·34/34·혼합 20,000회(3,145 = 3,089 + 56 · 733 + 2,356) · P0-B 3환경 5~6회 교대(저사양 크로노 우선, 최대 −0.42%·지속 폴백 0·복구 최대 13.5ms) · P0-C 제품 단독 revert 바이트 동일·전체 revert 0줄 수용.
3. Beta 6.4.5 `44132bb` Actions `52440265034` success · Pages `index-C6s_3Dhl.js` 413,524 B / Vercel `index-CdMpLPqR.js` 288,995 B(로컬 env-less 빌드와 SHA 동일) · 양쪽 라이브 72/72(68~72 B4a 포함).
4. 추적 항목 `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING` 최종 처분(`FIXED_LIVE` 여부) 및 다음 CMD(`CMD-045` 등) — **새 CMD는 착수하지 않고 기록·보고만 한다.**
5. 승찬님 지시: "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해."

---

## 9. GPT 최종 검수 결과

- **원문**: `docs/data/beta-645/release/gpt_review_cmd044.txt` (ChatGPT 스레드 `https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 2026-12-29 KST · 34초 처리).
- **판정**: **최종 배포 검수 합격** — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` · 최종 배포 게이트 **20/20** · 공식 자동 테스트 **6,694/6,694** · Pages **72/72** · Vercel **72/72** · 합계 **144/144** 라이브 체크 · 롤백 필요 여부 **NO** · 추가 긴급 수정 요구 없음.
- **P0 판정**: P0-A B4a R1~R6 전부 통과 · 34/34 · 혼합 20,000회 계수 불일치 0 · 실패 주입 56회 분류 원인 확인(3,145 = 3,089(2,356+733) + 56) PASS. P0-B 정상 경로 성능 PASS(최대 FPS 하락 0.42%, p95 16.8ms 유지, 33ms 초과 총계 11→7·50ms 초과 2→0, 지속 폴백 0, 복구 32표본 최대 13.5ms) — Lowend 크로노 p99 25.1→33.3 단일 프레임·반격 UI 0.058→0.067ms는 기록 유지, 실제 Android/iOS·하드웨어 GPU 성능 보장 아님. P0-C 롤백 기준 확정(제품 단독 revert 바이트 동일·신규 테스트 rc=1은 검출 증거·전체 revert 지정 범위 0줄) — 현재 롤백 불필요.
- **Actions·라이브 확인**: GPT가 Actions run `52440265034` 작업 결과(Checkout~Deploy to GitHub Pages 전부 성공·completed/success)를 직접 조회 · 양쪽 `live-qa.json` 원자료 직접 확인(실패 0·콘솔 오류 0·실패 요청 0·DB 쓰기 0·Pages GET 7 / Vercel 0·스크린숏 19장×양쪽·`ok: true`) · B4a 68~71은 격리 실행·72는 실제 라이브 앱이라는 구분 인정, 일반 사용자 앱 인스턴스 자연 발생 복구로 표현 금지 · 게시 시작 2026.12.29 12:17·ff push 12:21:16~19·Actions 배포 완료 12:22:12 KST로 `#8259` 준수 확인.
- **번들·패치노트**: 초기 JS 288,995 B(증가 0 B) · 공유 지연 청크 −134 B · 패치노트 청크 +590 B · 패치노트 제목·확정 4항·총 44항목·직전 43항목 보존 수용.
- **신규 관찰(ESLint 1건)**: 전체 ESLint 120→121건(신규 테스트 `tests/counterCacheByteAccountingCmd043.test.ts` 미사용 상수 `OVERSIZED_BYTES` 1건) — `src` 0 errors·신규 경고 0 게이트로 릴리스 합격 유지. 새 추적 항목 **`COUNTER_CACHE_TEST_UNUSED_CONST_FOLLOWUP_PENDING`** (`TYPE: QA_MAINTENANCE · PRIORITY: LOW · RELEASE_BLOCKER: NO`) 등록 — CMD-045에서 실제 미사용 확인 후 선언만 제거(검증 내용 삭제·ESLint 무시 주석·설정 완화·기존 120건 전체 정리 금지).
- **추적 확정**: `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING` → **`FIXED_LIVE`** (RELEASE Beta 6.4.5 · COMMIT `44132bb` · PRODUCT_COMMIT `7429c6a` · CMD-20261225-044 · MIXED_OPERATIONS 20000 · NEGATIVE_BYTES 0 · ACCOUNTING_MISMATCH 0 · LIVE_QA 144/144 PASS · ROLLBACK_REQUIRED NO) — 별도 후속 구현 없이 해결 완료 · `COUNTER_UI_TRANSIENT_TRANSFORM_CACHE_FOLLOWUP_PENDING` `FIXED_LIVE` 유지 · `LONG_RUN_POST_GC_HEAP_GROWTH_FOLLOWUP_PENDING` `ANALYZED_BOUNDED_WARMUP` 유지 · `LONG_RUN_QA_INSTRUMENTATION_RETENTION_FOLLOWUP_PENDING` 다음 작업 지정 · `LONG_RUN_CONTINUOUS_10MIN_PENDING` `INCOMPLETE_ENVIRONMENT_LIMIT` · `LONG_RUN_NATURAL_SURVIVAL_PENDING` `PENDING` · BAL-06 현행 F 유지 · 시각 안정성 추적 유지 · Web Locks `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 미러 콘텐츠 `FROZEN_PENDING_USER_FEEDBACK` · Glitch 신규 구현·출시 보류 · Root 실제 제작 보류.
- **최종 확정 기록**: `CMD-20261225-044: COMPLETED · CURRENT_LIVE: Beta 6.4.5 · RELEASE_COMMIT: 44132bb · LIVE_VERIFIED: YES · RELEASE_ACCEPTED: YES · ROLLBACK_REQUIRED: NO · RELEASE_GATE: 20/20 PASS · UNIT_TESTS: 6694/6694 PASS · PAGES_LIVE_QA: 72/72 PASS · VERCEL_LIVE_QA: 72/72 PASS · COUNTER_UI_CACHE_BYTE_ACCOUNTING: FIXED_LIVE · INJECTION_CLASSIFICATION: RESOLVED — 3145 = 3089 + 56 · COUNTER_CACHE_TEST_UNUSED_CONST: QA_MAINTENANCE_PENDING · NEXT_CMD: CMD-20261225-045 · NEXT_CMD_STATUS: READY_FOR_NEXT_CYCLE · PRODUCT_CHANGE_ALLOWED: NO · DEPLOYMENT_ALLOWED: NO · CURRENT_CYCLE: RECORD_AND_REPORT_ONLY`.
- **다음 CMD — `CMD-20261225-045` 장시간 QA 하네스 계측 메모리 및 통계 정확성 개선**(`READY_FOR_NEXT_CYCLE` · `QA_ONLY` · 기준 라이브 Beta 6.4.5 `44132bb` · 기준 main 착수 시 최신 정상 main 확인 · 목표: 장시간 QA 자체의 메모리 증가 및 통계 오차 방지 · 제품 코드 변경 금지 · 버전 변경 없음 · 원격 push·배포 금지 · 이번 사이클 **기록·보고만** · 미착수):
  - **P0** CMD-037·042 장시간 QA 하네스 읽기 전용 계약 조사(`__lr.frames` 생성·보관, 최대 30,000 타임스탬프, FPS·p95/p99 산식, 33/50ms 초과 집계, 실제 경과 시간 vs 게임 프레임, `instanceRef` 유지·해제, GC 표본 전후 참조, 재현성 — 타임스탬프 +0.081 MB/230초, instanceRef 누수 가능성 기준)
  - **P1** 후보 A — 온라인 누적 통계(누적 프레임 수·실제 경과 시간·초과 횟수·최대·분위수) + 고정 크기 링 버퍼(최근 구간 p95/p99·순간 드랍). 전체 세션 통계는 덮어쓰기 후에도 유지 · 전체/최근 구간 p95/p99 명확 분리 · 근사 사용 시 오차 문서화 · 3,600개 ≈ 명목 60FPS 60초 분량 명시 · 배열 축소로 기존 통계 의미 변경 금지
  - **P2** `instanceRef` — WeakRef 기반 동일성 판단·종료/재도전/타이틀 복귀 시 참조 해제·이전/신규 인스턴스 구분·기록 객체/클로저 보유 검사. 제품 React·전투 상태 코드 수정 금지
  - **P3** 결정론적 통계 검증 — 60Hz 고정 · 120/144Hz 가상 · 불규칙 · `>` 경계 유지 · 긴 프레임 1회 · 링 버퍼 1바퀴/여러 바퀴 · 30,000프레임 초과 합성 입력 · 세션 재시작 · 일시정지/탭 숨김 분리 · 전체 p95/p99 정확값(또는 명시 오차) · 최근 구간 p95/p99 일치. 합성 시험은 600초 실제 rAF 완료로 기록 금지
  - **P4** 실제 브라우저 비회귀 — 기어 나이트 우선 · A(CMD-037 전체) / B(개선 제한 메모리) / C(CMD-042 최소) 비교 · GC 후 heap·타임스탬프 보관량·실제 프레임/FPS·p95/p99·초과 프레임·rAF/콜백 수·이전 인스턴스 수거 · 셸 300초 상한 유지·약 235초(단축 시 실제 시간 명시) · V8 워밍업 제거 아님
  - **P5** 소규모 QA 유지보수 — `tests/counterCacheByteAccountingCmd043.test.ts` `OVERSIZED_BYTES` 미사용 확인 후 선언만 제거(34/34·6,694건 유지·전체 ESLint 121→120·제품 코드·검증 기능 변경 0) · 하네스 개선과 별도 커밋
  - **P6** 최종 합격 기준 **18항** · **P7** 산출물 `docs/LONG_RUN_QA_INSTRUMENTATION_CMD045_20261229.md`·`docs/data/long-run-qa-instrumentation-cmd045/`·`scripts/longRunQaInstrumentationCmd045*.mjs` · worktree `/workspace/BBS_long_run_qa_instrumentation_cmd045`·브랜치 `tmp/long-run-qa-instrumentation-cmd045` · 커밋 4분리 · 제품 업데이트 아님(**Beta 6.4.6 표기·패치노트 미작성**)
- **로드맵 메모**: CMD-045와 잔여 QA 정리 후에는 작은 성능 개선 반복보다 **실제 게임성·콘텐츠 완성도 개선 중심**으로 전환 권고 · 승찬님 직접 플레이 피드백 최우선 · 미러 콘텐츠 완료 판정은 승찬님·Glitch/Root 보류 유지.
- **검수 한계**: GPT는 첨부 보고서·원격 릴리스 소스·혼합 연산 JSON·Actions 결과·양쪽 라이브 QA JSON을 조회했으며 별도 브라우저 144개 체크 재수행·사람 직접 플레이·청취·실기기 시험은 새로 수행하지 않음(미검증 유지).
- **이번 사이클**: CMD-044 검수 결과를 `gpt_review_cmd044.txt`·`gate.json`·본 문서·`GPT_TO_PICKLE.md`에 기록·push하고 **CMD-045는 착수하지 않고 기록·보고만** 완료. **현재 라이브 Beta 6.4.5 `44132bb` 유지.**
