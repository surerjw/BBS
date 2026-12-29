# CMD-20261225-040 반격 UI 일시적 변환 캐시 실패 처리 최소 수정 및 비회귀 검증 — 로컬 구현·검증 보고

- 작성: **피클** (CLOCK TOWER 개발·QA 담당) · 2026-12-29 KST
- 기준 라이브: **Beta 6.4.3 `c8e4cc4`** · 기준 main: **`2950c36`** (`git fetch origin` 첫 시도 403/스킬 가드 → 재시도 1회 성공 · 변동 0)
- 작업 경로: `/workspace/BBS_counter_transform_fix_cmd040` · 브랜치 `tmp/counter-transform-cache-fix-cmd040` (기준 `2950c36`)
- 작업 유형: **로컬 구현·회귀 검증 전용** · **배포 미승인(Beta 6.4.4 배포 0)** · 버전/패치노트 변경 0 · `origin/main` push·머지·배포 0 · 운영 DB 요청·쓰기 0 · 음원 5트랙 SHA 불변 · Glitch/Root 변경 0 · force push 0 · 다른 worktree 수정 0 · **AA 허용 오차 8 임의 완화 0**
- 원문 지시: `CMD-20261225-040` (CMD-039 GPT 검수 원문 `docs/data/counter-ui-transform-cmd039/gpt_review_cmd039.txt` §5 · CMD-039 worktree `/workspace/BBS_counter_transform_cmd039` 읽기 전용 보존)
- 변경 허용 범위: 제품 코드 **`src/game/counterTextSpriteCache.ts` 1파일**(후보 A 최소 수정) + 영구 회귀 테스트 1파일 + `package.json` 테스트 스크립트 추가만 — 실제 diff: `src/game/counterTextSpriteCache.ts` `+61/−31` · `tests/counterTransformCacheCmd040.test.ts` 신규 · `package.json` 테스트 스크립트 1개 추가·`test` 체인 append.

---

## 0. 결과 요약

| 항목 | 결과 |
|---|---|
| P0 기준선·재현 | 수정 전 실 제품 소스(`3080f439…`)로 CMD-039 결정론 하네스 13/13 — S2/S3 최초 흔들림 후 실패 키 등록 → 항등 복귀에도 `builds 0·entries 0` 지속 폴백 재확인. 미채택 회전기어 후보 B·C·D 없음(fresh `2950c36`). |
| P1 후보 A 구현 | `identity / transformed / unavailable` 3상태 구분 · `transformed`는 현재 프레임만 벡터 fillText 폴백·**실패 키 미등록** · `unavailable`(getTransform 예외)·실제 생성/복사 실패는 기존 실패 키 계약 유지 · 기존 항목 흔들림 중 보존 · 호출자 변환/그리기 상태 무변경. |
| P2 영구 회귀 테스트 14항 | `tests/counterTransformCacheCmd040.test.ts` — **40/40 통과** (T1~T14, 공식 체인 등록). |
| P3 외형·판정·공정성 동등성 | 고립 3기준 비교 **63/0**(DPR 1/1.25/1.5/2/3 · 뷰포트 4종 · 4보스 · 미러 300f · 흔들림 1f/5f 복귀) · 실제 게임 컴포넌트 **218/0**(19시나리오 · 상태 digest 19/19 100% 일치 · 라벨 영역 외 변화 0) · 경계 QA **36/36**(CMD-037 가드) · 캐시 QA **19/19** · 호출자 프로브 **5/5**. |
| P4 전체 게임 성능 | 3환경×8장면×3경로×5회 교대(lowend hit-first-second 10회 재확인) — 후보 A **지속 폴백 0**, 정상 복귀 스프라이트 사용, **A vs F_normal FPS −0.88~+0.83%(<5%)**, **A vs F_failed 반격 UI 작업 −84.0~91.8%(1번 창)·−97.9~98.6%(2번 창)**, 첫 복구 프레임 125회 중 >33ms 1회(33.8ms lowend 6×)·>50ms 0회, >50ms 프레임 0. |
| P5 로컬 게이트 | typecheck 0 · ESLint src 0 errors(기존 warning 1·신규 0)·전체 120 problems 기준선 동일 · **기존 30스위트 6,620건 + 신규 40건 = 31스위트 6,660건** · frame-pacer 64/64 · 경계 36/36 · 캐시 19/19 · 호출자 5/5 · 기어 캐시 계약 12/12 · 래스터 경계 19/19 · build entry `288,995 B`(±0)·공유 chunk `RotateNotice` `+484 B` · 음원 5트랙 SHA 불변 · 제품 diff 1파일. |
| 최종 판정 | **후보 A 로컬 채택 권장** — 정상 경로 완전 동등, 실패-지속 경로 대비 반격 UI 비용 대폭 감소, 신규 회귀 0. **Beta 6.4.4 릴리스·배포는 GPT 최종 검수에서 별도 결정.** |

---

## P0. 기준선 및 재현 증거 고정

산출물 `docs/data/counter-ui-transform-fix-cmd040/p0-baseline/` (`p0-summary.json` · `pre-fix-p1-scenarios.json`)

- `origin/main` = **`2950c36`** (`git fetch origin` 첫 시도 403/스킬 가드 거부 → 재시도 성공 · 변동 0). 기준 라이브 Beta 6.4.3 `c8e4cc4` 유지.
- CMD-039 보고서·원자료·QA 하네스·제안 패치는 `/workspace/BBS_counter_transform_cmd039`에 **읽기 전용 보존**(수정 0).
- 새 worktree는 `2950c36` fresh checkout — **미채택 회전기어 후보 B·C·D 파일·이력 0** (수정 전 `git diff --stat 2950c36 -- src public package.json` 0줄).
- 소스 해시: `src/game/counterTextSpriteCache.ts` 수정 전 `3080f439…78f0f` · `src/game/counter.ts` `0a150528…d571` · 순수 fillText 기준선 `/workspace/_cmd012_base` `ef05f05` · `b81b3858…6ce14dd`(동일).
- **수정 전 실 제품 소스로 P1 핵심 재현**(CMD-039 결정론 하네스 `harness/p1DeterministicRepro.mjs`, 13/13 PASS):
  - S2 최초 1프레임 흔들림 → `failures 1` 실패 키 등록 → 항등 복귀 후 5프레임 모두 폴백(`builds 0·entries 0·fallbacks 6`).
  - S3 최초 5프레임 흔들림 → `fallbacks 15·builds 0`(흔들림 5 + 복귀 후 지속 10).
  - S1·S4·S7·S8·S9·S10·S12 등은 수정 전 계약 그대로 PASS.
- **CMD-039 실험 모델을 제품 구현 기준으로 삼지 않음** — 수정 전 라이브 소스가 기준이며, 위 재현은 실제 제품 소스에서 재확인했다.

## P1. 후보 A 최소 구현 (`src/game/counterTextSpriteCache.ts`)

- **변환 상태 3구분** `transformState(ctx)`:
  - `identity` — 항등행렬 → 기존 캐시 생성·재사용.
  - `transformed` — 비항등(화면 흔들림 `ctx.translate`) → **현재 프레임만** 벡터 fillText 폴백, `failedKeys`에 **등록하지 않음**, 오프스크린 캔버스 생성 시도 0.
  - `unavailable` — `getTransform()` 예외 → **정상 항등으로 간주하지 않음** → 기존 실패 키 계약(1회 실패 등록 후 재시도 0).
- `buildSprite()` 반환을 `{ sprite, transient }`로 구분. `draw()`에서 `built.transient`면 `transientFallbacks+1·fallbacks+1`만 하고 실패 키 미등록. 실제 생성 실패(`createElement` throw · 오프스크린 `getContext` null/throw · `measureText` 비유한 · `drawImage` 복사 예외)와 `getTransform` 예외는 기존처럼 `failures+1·failedKeys.add(key)`(상한 32 유지).
- **이미 캐시 항목이 있을 때 흔들림**: `hits`만 증가·항목/bytes 보존·`drawImage` 건너뛰고 fillText(기존 동작 유지, `transientFallbacks`만 추가 기록) → 복귀 시 같은 스프라이트 재사용. **이미 실제 실패로 등록된 키**는 흔들림을 지나도 그대로 실패 키 유지(삭제 0).
- **실제 복사 실패(`ctx.drawImage` 예외)**: `shadowBlur` 원복 · 실패 키 등록 · `entries.delete` · `bytes -= sprite.bytes`로 항목 수·바이트 정확 유지 · 예외 전파 0.
- **호출자 상태 무변경**: 변환 행렬·alpha·composite·shadow 설정을 새로 바꾸지 않고, `drawImage` 경로의 기존 `shadowBlur` 0/원복 패턴만 유지.
- **통계 의미(문서화, 코드 상단 주석·`implementation-summary.json`)**:
  - `hits` = 캐시 항목이 있어 재사용 경로에 들어간 호출 수(비항등 변환으로 이번 프레임 fillText로 그려진 경우도 항목 보존으로 포함 — 기존 의미 유지).
  - `fallbacks` = 캐시 미스/실패 경로에서 벡터 fillText로 끝난 호출 수(실패 키·일시적 비항등 미스 포함; 적중 프레임이 비항등이라 fillText인 경우는 `hits`에만 포함 — 기존 의미 유지).
  - `failures` = 실제 생성·복사 실패 및 `getTransform` 예외(`unavailable`)로 실패 키가 된 횟수(일시적 비항등 변환은 제외).
  - `transientFallbacks`(신규 1필드) = 일시적 비항등 변환 때문에 이번 프레임 스프라이트를 쓰지 못하고 벡터로 그린 호출 수(적중·미스 모두).
- **변경 금지 항목 준수**: `counter.ts` 렌더 구조·반격 게이지·완벽 판정·270f/300f 계약·4보스 컴포넌트·공격/이동/충돌/난이도·남은 시간 문자열·캐시 상한 8개/512KiB·실패 키 상한 32·화면 연출/흔들림·음원/기록/업적/저장 구조 **0줄**.
- **수정 후 CMD-039 하네스 재실행**(참고 `p1-implementation/post-fix-p1-scenarios.json`): 옛 기대값(실패 키 등록)을 단언하는 S2·S3·S5·S6·S11·S12 6건만 뒤집히며, 각 stats가 의도한 정상 복구를 보인다 — S2 `builds 1·entries 1·failures 0·transientFallbacks 1·hits 4` / S3 `builds 1·hits 9·failures 0·transientFallbacks 5` / S5·S6 해당 키만 복구·S11 같은 세션 재도전·재입장도 스프라이트 / S12 4보스 8키 전부 정상(`entries 8·failures 0`). S1·S4·S7·S8·S9·S10은 수정 전과 동일 PASS.

## P2. 영구 회귀 테스트 14항 — `tests/counterTransformCacheCmd040.test.ts` (40/40 통과)

공식 체인 등록: `package.json` `test:counter-transform-cache-cmd040` 스크립트 추가 + `test` 체인 끝에 append. Node 실행(실 Canvas 대신 결정론 가짜 캔버스 세계 — transform 행렬·getTransform 예외·createElement/getContext/drawImage 실패 주입·fillText/drawImage 호출 집계·bytes 추적).

| # | 테스트 | 결과 요지 |
|---|---|---|
| T1 | 정상 최초 호출 | 빌드 1회·이후 4회 히트·drawImage 5·fillText 0·failures 0 |
| T2 | 최초 1프레임 흔들림 | 흔들림 프레임 빌드 시도 0·failures 0·실패 키 미등록 → 복귀 직후 빌드 1·entries 1·이후 재사용 |
| T3 | 최초 5프레임 흔들림 | 폴백 5·transientFallbacks 5 → 복귀 10프레임 빌드 1·히트 9·지속 폴백 0 |
| T4 | 장시간 비항등 변환 | 600프레임 동안 createCanvas 0·빌드 0·failures 0·transientFallbacks 600 → 복귀 빌드 1·재사용 |
| T5 | 일반 라벨 최초 흔들림 | `drawCounterTiming` 실제 경로: 흔들림 프레임 벡터 폴백 → 복귀 후 스프라이트 4회·추가 fillText 0 |
| T6 | 완벽 라벨 최초 흔들림 | `지금이다!` 최초 흔들림 → 복귀 후 스프라이트 + 일반↔완벽 전환 6프레임 재빌드 0 |
| T7 | 정상 캐시 후 흔들림 | 항목·bytes 보존·재빌드 0·drawImage 추가 0·fillText 3 → 복귀 후 같은 항목 재사용 |
| T8 | 실제 캔버스 생성 실패 | createElement throw·measureText 비유한 → 1회 실패 등록·재시도 0·다른 키 격리 |
| T9 | getContext 실패 | 오프스크린 getContext null·throw → 예외 전파 0·1회 실패·재시도 폭주 0 |
| T10 | getTransform 예외 | 최초 호출부터 예외 → 실패 키 등록(항등으로 간주 안 함)·복구 후에도 재시도 0 / 적중 중 예외 → drawImage 미사용·항목 보존·API 복구 후 재개 |
| T11 | drawImage 예외 | `shadowBlur` 복원·항목 삭제(entries 0·bytes 0)·peakBytes 보존·실패 키 등록·재시도 0 |
| T12 | 실제 실패 키의 후속 변환 | createElement 실패 키·getTransform 실패 키 모두 후속 흔들림·복귀에 삭제 0 |
| T13 | 여러 보스 사용 | 4보스 8키 전부 빌드·재사용(transient 1) / 크로노 1키 실패가 다른 3보스 6키+크로노 완벽 라벨에 영향 0 |
| T14 | 캐시 상한·퇴출 | 합성 색 14종 entries 8·evictions 6·LRU 재빌드 1 · maxBytes 초과 스프라이트 미저장(실패 아님) · setMaxEntries 축소 즉시 퇴출 · 실패 키 상한 32(40키 실패 중 상한 밖 키만 복구 후 빌드) |

- 기존 테스트 삭제·완화·예상값 변경 0. 기존 30스위트 6,620건 전부 rc=0 유지.

## P3. 외형·판정·공정성 동등성

### P3-A. 고립 Canvas 3기준 비교 — `63/0` (`p3-equivalence/isolated.json`, 하네스 `harness/p3Isolated.mjs`)

- 비교: **수정 전 Beta 6.4.3 소스(2950c36, `3080f439…`)** / **후보 A** / **순수 fillText 기준선(`ef05f05`, `b81b3858…`)** — 같은 조건·같은 tick에서 480×480 캔버스 픽셀·스탯·컨텍스트 상태 14종 비교.
- 매트릭스 9종: DPR 1 · 1.25 · 1.5 · 2(390×844) · 3 · 뷰포트 320×568 · 768×1024 · 390×844 · 1280×800(DPR2).
- 각 매트릭스 C1~C7 전항 통과:
  - C1 정상 최초 4보스: cand==pre **0px** · cand vs base ≤8/Δ>8 0 · 상태 동일 · 빌드 4·실패 0.
  - C2 1f 흔들림: 흔들림 프레임 **cand==base 0px·cand==pre 0px** → 복귀 후 **cand == 기존 정상 캐시(pre) 0px**·base AA≤8/Δ>8 0 (cand builds 1·failures 0·transient 1 / pre failures 1·지속 폴백). 수정 전 흔들림 경로는 같은 정상 캐시와 라벨 영역 내에서만 차이(diffPx 872·max 3).
  - C3 5f 흔들림: 동일 — cand builds 1·failures 0·transient 5.
  - C4 4보스 스윕(일반↔완벽 전환)+조준 대상 이동: cand==pre **0px** · cand vs base ≤8/Δ>8 0 · **라벨 영역 외 0** · 상태 cand==base.
  - C5 미러 쉬움 300f(window 300): cand==pre 0 · cand vs base ≤8/Δ>8 0 · 라벨 영역 외 0.
  - C6 화면 연출 OFF·tick 변화: cand==pre 0·Δ>8 0·상태 동일.
  - C7 컨텍스트 상태 14종 비누출(정상·완벽·흔들림·복귀·전환): 불일치 0.

### P3-B. 실제 게임 컴포넌트 동등성 — `218/0` (`p3-equivalence/real-game.json`, 하네스 `harness/p3RealGame.mjs`)

- 비교: **수정 전 dist**(Beta 6.4.3 `2950c36` 빌드 `index-K6FjVhk-.js`) vs **후보 A dist**(`index-D0MKD1Co.js`) — 결정론 가상 rAF·동일 시드·실제 4보스/미러 컴포넌트·운영 DB 라우트 차단(요청 0).
- 19시나리오 × 양쪽: 4보스 `normal` / `shake1f`(정확히 1프레임 비항등) / `shake5f`(정확히 5프레임) · `move-invuln-chrono`(이동+무적+흔들림) · `fxoff-chrono`(연출 OFF+흔들림 주입) · `success-perfect-chrono`(완벽 반격 성공) · `success-normal-chrono`(일반 성공) · `mirror-easy-300`(미러 쉬움 300f) · `pause-chrono`(일시정지→계속하기) · `retry-reenter`(재도전·타이틀 재입장).
- **게임 상태 digest(동일 시드·동일 tick) 19/19 100% 일치** — 판정·피해·이동·기록 산식 변화 0.
- 라벨 이벤트: 정상 창 양쪽 모두 전부 스프라이트·폴백 0·빌드 2(일반 성공 창은 빌드 1) · shake 시나리오 **후보 A: 흔들림 N프레임 일시 폴백 → 복귀 후 스프라이트(지속 폴백 0·빌드 1)** / 수정 전: 실패 키 등록 → **지속 폴백 > 0** · `fxoff`는 양쪽 다 흔들림 0(전부 항등 스프라이트).
- 픽셀 비교 123건(480×480 PNG): 정상 캐시 경로·성공/실패·연출 OFF·미러 300f·이동/무적 **cand vs pre diff 0px** · 흔들림 프레임 양쪽 벡터 폴백 **0px** · shake 복귀 프레임 **cand == 기존 정상 캐시(pre normal 같은 인덱스) 0px**, 수정 전 지속 폴백은 같은 정상 캐시와 라벨 영역 내에서만 차이(bbox [203,415]~[278,440]) · **모든 비교에서 라벨 영역(x 180..300, y 395..465) 밖 픽셀 변화 0**.
- `pause-chrono`: 상태 digest 일치 · 일시정지(paused overlay·라벨 0) → 계속하기 후 스프라이트 지속·폴백 0.
- `retry-reenter`: 재도전 창 후보 A 스프라이트 사용·지속 폴백 0(수정 전 지속 폴백 >0) · 타이틀 재입장 창 후보 A 스프라이트·폴백 0 · 각 digest 100% 일치 · 오류 0.
- 대표 PNG만 `p3-equivalence/png/`에 보존(전체 비교 수치는 `real-game.json`의 `comparisons` 123건).

### P3-C. 공식 QA·가드

- **반격 UI 경계 QA 36/36** — CMD-037 가드본 `harness/counterUiBoundaryQa013_guarded.mjs` · `baselineKind PURE_FILLTEXT_PRE_CMD012` · `officialResult true` · `baselineCommit ef05f05` · `baselineCounterHash b81b3858…6ce14dd` · `p5-regression/boundary-qa.json`. DPR 1/1.25/1.5/2/3·DPR 변경·뷰포트 5종·컨텍스트 상태 14종·E 합성(일반 ≤8/Δ>8 0, 경로 밖 alpha0.5/multiply/alpha0.6+lighter 기존 조건 그대로)·비항등 4종 fillText 폴백 빌드 0·diff 0.
- **캐시 QA 19/19** (`scripts/counterUiCacheQa013.mjs`) · **호출자 상태 프로브 5/5** (`scripts/counterUiCallerStateProbe013.mjs --dist dist`, 4보스 실제 창: alpha 1·source-over·항등 변환·오류 0).

## P4. 전체 게임 렌더링 경로 실제 성능 (`p4-performance/`, 하네스 `harness/p4Perf.mjs`)

- 3경로: **F_normal**(수정 전 정상 캐시) / **F_failed**(수정 전 일시 변환 후 실패 키 지속) / **A_recovered**(수정 후 정상 복구).
- 3환경: Desktop 1280×800(CPU 1×) · Mobile 390×844 CPU 4× · Lowend 320×568 CPU 6× (CDP CPU 스로틀 모사 · headless Chromium 소프트웨어 래스터 · 실제 rAF).
- 8장면: 4보스 일반 반격 창(크로노·기어 나이트·보이드·미러) · 최초 피격 직후 반격 창 + 이후 두 번째 반격 창(크로노) · 크로노 무한 후기(cycle 3·stage 4 강제) · 기어 나이트 렌더링 부담 장면(보스 턴 투사체·구조 유지) · 미러 쉬움 300f 반격 창.
- 같은 조건 강제 반격 창(실제 컴포넌트·실제 rAF) · **회차마다 경로 순서 회전 5회 교대** · 장면당 2초(120프레임) 측정 · lowend `hit-first-second`는 분산 확인차 5회 추가(총 10회).

| 환경 | 반격 UI ms/프레임 (F_normal / F_failed / A_recovered, 장면 중앙값 범위) | A vs F_failed 개선(1번 창 / 2번 창) | A vs F_normal FPS(중앙값) | 첫 복구 프레임 중앙값 |
|---|---|---|---|---|
| Desktop | 0.007~0.024 / 0.224~0.292 / 0.020~0.037 | **−84.6~91.8%** / −98.6% | **0.00%** | 1.7~2.1ms |
| Mobile 4× | 0.029~0.105 / 0.775~0.954 / 0.094~0.133 | **−84.0~89.9%** / −97.9% | **0.00%** | 6.1~9.0ms |
| Lowend 6× | 0.045~0.122 / 1.180~1.524 / 0.127~0.190 | **−84.0~90.1%** / −98.6% | −0.88~+0.83% | 8.6~15.6ms |

- **후보 A 채택 기준 판정 — 전항 충족**:
  - 일시적 흔들림 종료 이후 해당 키 지속 폴백 **0** (모든 24개 환경×장면, 125회 중 A `labelFillIdTotal 0`, `labelDrawNPerFrame 0.935~0.942`).
  - 정상 변환 복귀 시 최초 캐시 생성 성공·이후 재사용(A `labelFillNonIdTotal 7`, `labelDrawNPerFrame ≥0.935`; 2번 창 `1.0`).
  - 기존 정상 캐시 경로 비회귀: A vs F_normal FPS 변화 −0.88~+0.83%(전부 5% 미만)·steps/s 동일 범위(59~60)·**50ms 초과 프레임 중앙값 0**(전 경로) · p95/p99 반복 악화 없음(lowend 분산은 환경 변동 — hit-first-second 10회 재확인에서 −0.88%).
  - 수정 전 실패 지속 경로 대비 반격 UI 작업 시간 **−84~92%(1번 창)·−98%대(2번 창)** — 라벨 fillText 0.8~1.5ms/프레임 → 스프라이트 drawImage 0.02~0.04ms 수준.
  - 첫 복구 프레임 생성 비용(33/50ms 초과 여부 기록): 125회 중 **>33.3ms 1회(33.8ms · lowend hit-first-second 1회)** · **>50ms 0회** (lowend 6× 환경의 일반 33.4ms 슬립 범위).
  - 캐시 메모리 한도 유지: 코드 상한(항목 8·512KiB·실패 키 32) 불변 — T14·캐시 QA 19/19·기어 캐시 계약에서 상한·퇴출·바이트 추적 확인.
  - 실제 생성 실패 재시도 제한 유지: T8~T12·경계 QA E·기어 캐시 계약(실패 주입 4종 재시도 0).
- 해석: 정상 경로는 코드가 동일해 FPS·프레임 간격 변화가 없고(기대대로), 수정 효과는 **흔들림이 최초 라벨 호출과 겹친 뒤 복구된 세션**에서 반격 UI 비용이 정상 캐시 수준으로 돌아오는 것으로 확인됐다. 전체 게임 FPS는 반격 UI 비중이 작아 중대 변화 없음(채택 기준 허용).

## P5. 최종 로컬 후보 게이트 — `gate.json`

| 항목 | 결과 | 증거 |
|---|---|---|
| typecheck | 오류 0 | `p5-regression/typecheck.txt` |
| ESLint src | 0 errors · 기존 warning 1(`BossBattle.tsx:1266`) · 신규 0 | `eslint-src.txt` |
| ESLint 전체 | 120 problems(110/10) **기준선 동일** | `eslint-all.txt` |
| 기존 공식 30스위트 6,620건 | 전부 rc=0 | `runlogs/` (`mirror-generator` 255건 194s) |
| 신규 영구 회귀 테스트 | **40/40** (T1~T14) | `runlogs/counter-transform-cache-cmd040.txt` |
| 합계 | **31스위트 6,660건** | — |
| frame-pacer | 64/64 | `frame-pacer.txt` |
| 반격 UI 경계 QA | **36/36** (CMD-037 가드) | `boundary-qa.json` |
| 캐시 QA | **19/19** | `cache-qa.json` |
| 호출자 상태 프로브 | **5/5** | `caller-state-probe.json` |
| 기어 나이트 캐시 계약 | **12/12** (불리언 12 + A5 stats) | `gearknight-cache-contract.json` |
| 래스터 캐시 경계 | **19/19** | `raster-cache-boundary.json` |
| 4보스 반격 동등성 | 19시나리오 digest 19/19·픽셀 123건·218/218 | `p3-equivalence/real-game.json` |
| 타이틀 복귀·재입장·재도전 | 정상(A 스프라이트 복구·digest 일치·오류 0) | `p3-equivalence/real-game.json` |
| 정상 캐시 경로 성능 비회귀 | FPS −0.88~+0.83%(<5%)·steps/s 동일 | `p4-performance/analysis.json` |
| 후보 A 복구 후 성능 개선 | 반격 UI −84~92%·2번 창 −98%대 | `p4-performance/analysis.json` |
| 빌드 | 성공 · entry `index-D0MKD1Co.js` **288,995 B(±0 B)** · 공유 chunk `RotateNotice-CtfdJaZH.js` 26,404 B(**+484 B**, 캐시 코드 포함) · 나머지 지연 chunk 크기 동일(해시만 변경) · Glitch 문자열 0 | `build-dist.txt` |
| 음원 5트랙 SHA-256 | public=dist=기준 dist 불변(5/5) | `audio-sha256.txt` |
| 기록·업적·판정·공격 구조 | 변경 0줄 (`src/game/counter.ts` 포함) | `product-diff-2950c36.txt` |
| 운영 DB 요청·쓰기 | 0 (라우트 차단·P3 기록 0) | `real-game.json` |
| Glitch·Root | 0 | `build-dist.txt` |
| 원격 push·머지·배포 | 0 (로컬 브랜치·로컬 커밋만) | — |

## P6. 산출물·커밋

- 보고서: 이 문서 `docs/COUNTER_UI_TRANSFORM_CACHE_FIX_CMD040_20261229.md`
- 원자료: `docs/data/counter-ui-transform-fix-cmd040/` — `summary.json` · `gate.json` · `p0-baseline/` · `p1-implementation/` · `p3-equivalence/{isolated.json,real-game.json,png/}` · `p4-performance/{desktop,mobile,lowend,analysis}.json` · `p5-regression/` · `harness/`(p1DeterministicRepro·counterUiBoundaryQa013_guarded·gearknightCacheContractQa·p3Isolated·p3RealGame·p4Perf)
- 코드/테스트: `src/game/counterTextSpriteCache.ts` · `tests/counterTransformCacheCmd040.test.ts` · `package.json`
- 문서 갱신: `docs/GPT_TO_PICKLE.md`(피클 보고·GPT 검수 절) · `docs/NEXT_UPDATE_PLAN_20261228.md` · `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`
- **커밋 3분리(권장안 준수)**: ① 후보 A 제품 코드 수정(`src/game/counterTextSpriteCache.ts`) ② 영구 회귀 테스트·QA 하네스(`tests/…`·`package.json`·`docs/data/.../harness/`) ③ 문서·원자료·계획서 갱신(나머지 `docs/…`) — 로컬 커밋만 · push/배포 0.
- 롤백: 후보 A 제품 코드 커밋 단독 revert로 `2950c36` `counterTextSpriteCache.ts`(`3080f439…`) 복귀(+ `package.json` 테스트 체인·신규 테스트·문서는 별도 커밋). 현재 롤백 미실행.

## 미검증·한계

- 사람 직접 플레이·실기기(Android/iOS)·하드웨어 GPU·120/144Hz·Firefox/WebKit 미검증(헤드리스 Chromium 소프트웨어 래스터·CDP CPU 스로틀 모사).
- P4는 실제 컴포넌트·실제 rAF로 반격 창을 강제 오픈해 창 진입 직후 2초(120프레임)를 측정했다 — 자연 전투의 보스 턴 대기 시간·자연 피격 발생 빈도는 포함하지 않으며, 자연 빈도는 CMD-039 P2 결과(지속 손실 0/41창)를 그대로 참조한다.
- P4의 F_failed/A_recovered 경로는 실제 화면 흔들림과 같은 `fx.shake=8/8/3`을 창 시작에 주입해 구성했다(피해·HP 등 게임 로직 변화 0 — P3 digest 일치로 확인).
- 고립/실제 게임 픽셀 비교는 소프트웨어 래스터 Chromium 결과이며 GPU 래스터·다른 엔진의 AA 차이는 미검증(기존 허용 오차 8 계약 유지).
- 전체 게임 FPS 개선 폭은 크지 않다(반격 UI 비중 소) — 채택 근거는 정상 캐시 복원·신규 회귀 0·실패-지속 대비 비용 감소다.

## GPT 검수 요청

1. `CMD-20261225-040` 후보 A 로컬 구현·비회귀 검증 기술 검수 판정(P0~P6 합격 여부 · 후보 A 채택 vs F 현행 유지).
2. 후보 A 로컬 채택 시 **Beta 6.4.4 PATCH 릴리스 검토** 여부(별도 CMD) 및 롤백 기준·절차 확인.
3. 추적 항목 `COUNTER_UI_TRANSIENT_TRANSFORM_CACHE_FOLLOWUP_PENDING` 처분(`FIXED_LOCAL — RELEASE_PENDING` 등)과 기존 추적 항목 유지 확인.
4. 승찬님 지시(`#8171/#8202/#8238`) — "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서 확인·분석 후 다음 CMD 제시. **새 CMD는 착수하지 않고 기록·보고만 한다.**

## GPT 검수 결과 (CMD-20261225-040 · 2026-12-29 KST · 원문 `docs/data/counter-ui-transform-fix-cmd040/gpt_review_cmd040.txt`)

- **기술 검수 합격 `COMPLETED`** — P0 13/13 · P1 PASS · P2 40/40 · P3-A 63/63 · P3-B 218/218 · P3-C 36/36 · P4 PASS(기존 정상 경로 중대 회귀 없음) · P5 PASS(공식 31스위트 6,660건) · P6 PASS(구현·테스트·문서 독립 관리).
- **커밋별 판정**: `f4133f2` 채택 · `e8817b9` 채택 · `61184e0` 보존 및 반영. `counterTextSpriteCache.ts` 1파일 제한·테스트·문서 분리 적절.
- **후보 A 구현 승인** — identity / transformed / unavailable 계약·기존 실패 키 임의 초기화 0·기존 정상 캐시 흔들림 중 항목·바이트 보존·`transientFallbacks` 통계 승인. 600프레임 비항등 변환 중 캔버스 생성 0·복귀 후 빌드 1·4보스 8키 독립성·상한 유지 긍정 평가.
- **성능 검수**: 1번 창 작업감소 84.0~91.8%(Desktop 84.6~91.8 · Mobile 84.0~89.9 · Lowend 84.0~90.1) / 2번 창 98.6%·97.9%·98.6% · Desktop·Mobile FPS 0.00%, Lowend −0.88~+0.83% 합격 · 지속 폴백 0 · 첫 복구 >33ms 1/125 관찰 기록·>50ms 0/125 합격 · 초기 JS 0 B·공유 지연 청크 +484 B 수용. (전체 게임이 84~98% 빨라졌다는 의미 아님 — 패치노트에 절감률 금지.)
- **Beta 6.4.4 릴리스 후보 확정 `RELEASE_CANDIDATE_ACCEPTED` · PATCH** — 제목 「반격 UI 렌더링 안정성 개선」 · 안정성 · ShieldCheck · 확정 패치노트 4항(기존 42항목 보존 → 총 43개). 미채택 후보(SettingsModal 동적 로딩·기어 Path2D 1차·BAL-06 위험 범위 표시) 이번 릴리스 미포함.
- **추적 확정**: CMD-040 `COMPLETED` · 후보 A `ACCEPTED` · Beta 6.4.4 `RELEASE_CANDIDATE_ACCEPTED` · `COUNTER_UI_TRANSIENT_TRANSFORM_CACHE_FOLLOWUP_PENDING → FIXED_LOCAL — RELEASE_PENDING`(CMD-041 배포 후 최종 검수 전 `FIXED_LIVE` 전환 금지) · `COUNTER_UI_COMPOSITE_AA_TOLERANCE_FOLLOWUP_PENDING`·`COUNTER_UI_QA_BASELINE_GUARD_PENDING`·`GEARKNIGHT_CACHE_QA_STALE_ASSERTION_PENDING` `RESOLVED_QA_ONLY` 유지 · `LONG_RUN_POST_GC_HEAP_GROWTH_FOLLOWUP_PENDING` 조사 대기 · `LONG_RUN_CONTINUOUS_10MIN_PENDING` `INCOMPLETE_ENVIRONMENT_LIMIT` · `LONG_RUN_NATURAL_SURVIVAL_PENDING` 미달성 유지 · `VISUAL_FLICKER_FOLLOWUP_PENDING` 유지 · `BAL-06 DEFERRED — PERFORMANCE_GATE_FAILED` · Web Locks 미지원 다중 탭 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`.
- **다음 작업 `CMD-20261225-041` — Beta 6.4.4 반격 UI 캐시 안정성 개선 최종 검증 및 자율 배포**(`READY_FOR_NEXT_CYCLE` · 조건부 자율 배포 승인 · 기준 라이브 Beta 6.4.3 `c8e4cc4` · 기준 main `2950c36` · 채택 코드 `f4133f2` · 채택 테스트 `e8817b9` · worktree `/workspace/BBS_beta_644_release_cmd041` · 브랜치 `tmp/beta-644-release-cmd041`): **P0 선행 경계 검증** — ① 수정 전후 실제 정상 캐시 경로 직접 비교(F_normal vs A_normal · 3환경×5회 이상 교대 · 정상 반격 창 + 흔들림 복구 창 · 라벨 작업시간·FPS·steps/s·p95/p99·33/50ms 초과 프레임 · 정상 경로 반복 FPS 하락 5% 미만) ② 실패 키·메모리 상한 경계 재확인(실제 실패 키 재시도 제한·상한 32 밖 동작 기존 F 동일·적중 중 getTransform 예외 시 기존 캐시 보존·미저장 과대 스프라이트 복사 예외 시 바이트 계수 정확성·신규 결함/기존 기준선 경계 분리, 기존 결함 발견 시 별도 보고·신규 회귀 여부 우선 판별·범위 밖 수정 금지) ③ 독립 롤백 검증(제품 코드 커밋 revert 시 `counterTextSpriteCache.ts` 바이트 단위 동일·테스트/체인 일관 롤백). **P1** 릴리스 구성(후보 A+회귀 테스트만·CMD-036~040 문서 보존·BAL-06 잔존 0·TitleScreen Beta 6.4.4·PatchNotesModal 확정 4항·게시 시작 시각 KST·버전/패치노트 별도 커밋). **P2** 배포 게이트 20항(30스위트 6,620 + CMD-040 40/40 = 31스위트 6,660 이상·frame-pacer 64/64·경계 36/36·캐시 19/19·호출자 5/5·digest 19/19·기어 12/12·래스터 19/19·미러 G1 SFX 278/278·저장 안내 64/64 이상·음원 SHA 불변·Glitch/Root 0·DB 0·빌드·롤백). **P3** P0~P2 통과 시 별도 승인 없이 fast-forward push·Actions success·Pages/Vercel Beta 6.4.4 반영·자산 기록·라이브 스모크. **P4** 기존 59 + 추가 8 = Pages 67/67·Vercel 67/67(정상 캐시·1f/5f 흔들림 복구·캐시 흔들림 보존·일반↔완벽 전환·재도전/재입장 지속 폴백 0·모바일 320/390·실제 생성 실패 주입). **P5** 롤백 안전장치(Beta 6.4.3 `c8e4cc4`·일반 revert·ff push·force push/태그 삭제 금지). **P6** 보고서 `docs/RELEASE_PREP_BETA_6_4_4_20261229.md`·원자료 `docs/data/beta-644/{release,live,live/vercel}/`·CHANGELOG·DEVELOPMENT_ROADMAP·MASTER_PLAN·NEXT_UPDATE_PLAN·GPT_TO_PICKLE 갱신 후 GPT 최종 배포 검수 요청.
- **CMD-041 이후**: CMD-042 예정 — GC 이후 heap 증가 원인 분리(기어 나이트 우선, CMD-037 후기 +1.02MB) → 남은 QA 환경·장시간 안정성 검토 → 기존 보스 게임성 개선 후보 재검토 → 자율 실행 가능 항목 소진 시 향후 업데이트 계획서 작성. 미러 콘텐츠 완료 승인 전 Glitch 신규 구현·출시·Root 실제 제작 보류 유지.
- **이번 사이클 조치**: 검수 결과와 CMD-041 지시를 문서(`gpt_review_cmd040.txt`·`GPT_TO_PICKLE.md`·계획서·보고서)에 기록·보고만 완료. **CMD-041 착수 0 · push/배포 0.**
