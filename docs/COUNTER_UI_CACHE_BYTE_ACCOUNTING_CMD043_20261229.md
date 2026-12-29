# CMD-20261225-043 반격 UI 캐시 바이트 계수 무결성 수정(B4a) 및 비회귀 검증 — 로컬 구현·검증 보고

- 작성: **피클** (CLOCK TOWER 개발·QA 담당) · 2026-12-29 KST
- 기준 라이브: **Beta 6.4.4 `5b5ce6a`** · 기준 main: **`96f96d6`** (`git fetch origin` 첫 시도 403/스킬 가드 → 재시도 1회 성공 rc=0 · origin/main 변동 0)
- 작업 경로: `/workspace/BBS_counter_cache_bytes_cmd043` · 브랜치 `tmp/counter-cache-byte-accounting-cmd043` (기준 `96f96d6`)
- 작업 유형: **로컬 구현·검증 전용** · **Beta 6.4.5 배포 미승인** · 버전/패치노트 변경 0 · `origin/main` push·머지·배포 0 · 운영 DB 요청·쓰기 0 · 음원 5트랙 SHA 불변 · Glitch/Root 변경 0 · force push 0 · 다른 worktree 수정 0 · AA 허용 오차 8 유지 · `Math.max(0, bytes)` 가드 미사용
- 원문 지시: `CMD-20261225-043` (`docs/data/long-run-heap-growth-cmd042/gpt_review_cmd042.txt` §4 · CMD-042 worktree `/workspace/BBS_heap_growth_cmd042` 읽기 전용 보존)
- 변경 허용 범위 준수: 제품 코드 **`src/game/counterTextSpriteCache.ts` 1파일**(+12/−11) + 영구 회귀 테스트 1파일 + `package.json` 테스트 스크립트 1개 추가·체인 append + QA 하네스·원자료·문서만.

---

## 0. 결과 요약

| 항목 | 결과 |
|---|---|
| P0 수정 전 결함 재현 | 실 제품 소스(`96f96d6` 블롭 `d11d9f8f…1fd09ef`)로 B4a 재현 — R1 빈 캐시 과대 스프라이트 복사 실패 **−16,192 B** · R2 기존 항목 보유 중 −17,856 B · R5 음수 계수로 실제 저장량 32,384 B > 상한 30,000 B 위반(evictions 0). R3·R4·R6 및 기타 경계 6항은 pre==post 동일. |
| P1 최소 수정 | `removeStoredEntry(cache, key)` 헬퍼 — **실제로 캐시에서 제거된 항목의 바이트만 차감**(`entries.get`·`delete` 성공 시 `stats.bytes -= stored.bytes`). `store()` 퇴출·`drawImage` 예외 catch·`setMaxEntries`·`setMaxBytes` 4곳 모두 이 헬퍼 사용. **`Math.max(0, bytes)` 미사용**·상한(8개·512 KiB)·LRU 순서·실패 키 상한 32·폴백 계약 불변. |
| P2 영구 회귀 테스트 | `tests/counterCacheByteAccountingCmd043.test.ts` — 16항 + 결정론적 혼합 연산 3,000회 불변조건 **34/34 통과** (공식 체인 `test:counter-cache-byte-cmd043` 등록). |
| P3 반격 UI·4보스 비회귀 | 경계 QA **36/36**(가드 `PURE_FILLTEXT_PRE_CMD012`·officialResult true) · 캐시 QA **19/19** · 호출자 프로브 **5/5** · CMD-040 **40/40** · 고립 동등성 **63/63** · 실제 컴포넌트 **219/219**(19시나리오·digest 19/19·PNG 123건 전부 diff 0) · 기어 캐시 계약 **12/12**(+A5) · 래스터 경계 **19/19** · G1 SFX **278/278** 정시 · 저장 안내 **64/64**. |
| P4 성능·메모리 | 3환경×2장면×3경로×5회 교대 — 정상 경로 FPS 변화 Desktop·Mobile **0.00%**, Lowend **+0.02%**(<5%) · >50ms 0 · >33ms Δ +1(lowend chrono, 1→2) · 첫 복구 프레임 >33ms 0·>50ms 0(max 12.8ms) · 혼합 20,000연산 복사 실패 주입 3,145회(과대 733·저장 2,356) 후 **수정 전 음수 4,416·불일치 5,906 → 수정 후 0/0**(상한·항목·peak 위반 0). |
| P5 최종 게이트 | typecheck 0 · ESLint src 0 errors(기존 warning 1 `BossBattle.tsx:1266`·신규 0) · **32스위트 6,694건 전부 rc=0**(기존 31스위트 6,660 + CMD-043 34) · frame-pacer 64/64 · build 성공 `index-DXL2kwxw.js` 288,995 B(±0)·`RotateNotice-CBoh42qM.js` 26,270 B(−134 B) · 음원 5트랙 SHA 불변 · 제품 diff 1파일 · DB 0 · Glitch 0 · push·배포·버전 변경 0. |
| 최종 판정 | **B4a 로컬 수정·비회귀 검증 완료 — GPT 기술 검수 대기.** Beta 6.4.5 릴리스 후보 채택은 검수 합격 후 별도 결정. |

---

## P0. 수정 전 결함 재현·영향 범위 (`docs/data/counter-cache-bytes-cmd043/p0/b4a-repro-pre-post.json`)

- 하네스 `scripts/counterCacheByteAccountingCmd043Repro.mjs`: `96f96d6` 블롭과 수정 후 소스를 각각 esbuild 번들 → 동일 가짜 캔버스 세계(CMD-040 회귀 테스트와 동일 + `metricsScale` 확장)에서 동일 입력 실행. 실 스프라이트 크기 기본 92×44×4 = **16,192 B**(과대 조건 `metricsScale 2` → 152×56×4 = 34,048 B).
- **R1 빈 캐시·시험 상한 1,000 B·과대 스프라이트 복사 실패**: `store()`는 `sprite.bytes > maxBytes`라 저장하지 않고 반환 → `drawImage` 예외 catch가 `entries.delete`(무해) 후 `bytes -= sprite.bytes` → **수정 전 `stats.bytes = −16,192`** (entries 0·failures 1) / **수정 후 `0`**.
- **R2 기존 정상 스프라이트(16,192 B) 보관 중 과대 스프라이트(34,048 B) 복사 실패**(상한 30,000 B): 수정 전 기존 계수까지 −17,856 B로 오염 / **수정 후 기존 16,192 B 보존·entries 1**·재사용 정상.
- **R3 실제 저장된 신규 스프라이트 복사 실패**(기본 상한): pre==post 동일 — 저장 후 예외 시 해당 항목만 제거(entries 0·bytes 0·peakBytes 16,192).
- **R4 기존 캐시 적중 항목 복사 실패**: pre==post 동일 — 해당 항목만 제거.
- **R5 음수 계수가 이후 캐시 삽입·퇴출 판단에 미치는 영향**: 수정 전 음수 계수로 상한 30,000 B에서 정상 항목 2개(실제 32,384 B)를 퇴출 없이 저장(`bytes −1,664`·evictions 0·상한 위반) / **수정 후 16,192 B·entries 1·상한 준수**.
- **R6 실제 기본 설정과 강제 축소 QA 상한 재현 조건 구분**: 기본 8개·512 KiB(524,288 B)에서 정상 라벨 16,192 B는 상한의 **3.09%**로 항상 저장되어 `store()` 미저장 경로 자체가 성립하지 않는다(10색 스윕 entries 8·bytes 129,536·음수 0·pre==post). B4a는 **maxBytes 1,000 B 강제 축소** 또는 단일 스프라이트 >512 KiB(픽셀 면적 131,072 px² 초과)인 시험 조건에서만 재현된다 — **축소 QA 결과를 일반 플레이 흔한 결함으로 표현하지 않는다.**
- **기타 기존 경계 6항 pre==post 동일**: B1 실제 실패 키 재시도 제한 · B2 실패 키 상한 32 경계(1·32 등록/33·40 미등록) · B3a 적중 중 `getTransform` 예외 보존 · B3b 미스 `getTransform` 예외 · B4b 저장 항목 `drawImage` 예외 · B5 실제 실패 키의 후속 흔들림/복귀 삭제 0.

## P1. 최소 범위 수정 (`src/game/counterTextSpriteCache.ts`, 커밋 `dd526b7`)

```ts
function removeStoredEntry(cache: Cache, key: string): boolean {
  // 실제로 캐시에 저장된 항목을 제거할 때만 그 항목의 바이트를 차감한다(미저장 스프라이트·이미 제거된 키는 계수 불변).
  const stored = cache.entries.get(key);
  if (!stored || !cache.entries.delete(key)) return false;
  cache.stats.bytes -= stored.bytes;
  return true;
}
```

- 적용 4곳: `store()` LRU 퇴출 루프 · `draw()` `drawImage` 예외 catch · `setMaxEntries()` 축소 루프 · `setMaxBytes()` 축소 루프. 모두 제거 전에 실제 저장 항목을 확인하고 그 항목의 `stored.bytes`만 차감한다.
- 유지 계약: 항목 수 상한 8·바이트 상한 512 KiB 변경 0 · LRU 퇴출 순서 동일 · 실패 키 등록 제한(32) 동일 · 실제 실패 시 벡터 폴백 유지 · 일시적 비항등 변환 현재 프레임만 폴백·항등 복귀 캐시 생성 유지 · Canvas 호출자 상태 동일 · 픽셀 허용 오차 8 완화 0 · 남은 시간 문자열 후보 B 재도입 0.
- 금지 사항 준수: `Math.max(0, stats.bytes)` 미사용 · 캐시 상한 확대 0 · 실패 키/재시도 정책 재설계 0 · 매 프레임 전체 캐시 순회 재계산 0 · 반격 문구·외형·타이밍·판정 변경 0(제품 diff `+12/−11`, `counterTextSpriteCache.ts` 1파일).

## P2. 영구 회귀 테스트 16항 + 혼합 불변조건 (`tests/counterCacheByteAccountingCmd043.test.ts`, 커밋 `e1daf7f`)

공식 체인 등록: `package.json` `test:counter-cache-byte-cmd043` 추가 + `test` 체인 끝 append. Node 실행·결정론 가짜 캔버스 세계(transform·예외 주입·`metricsScale`·호출 집계·바이트 추적). 결과 **34/34 통과**.

| # | 검증 항목 | 결과 요지 |
|---|---|---|
| T1 | 초기 빈 캐시 | bytes 0·entries 0·peakBytes 0·상한 기본값(8·512 KiB) |
| T2 | 정상 저장 | 16,192 B(실제 크기만)·이후 재사용 불변 |
| T3 | 과대 스프라이트 정상 복사 | 미저장(entries 0·bytes 0)·builds 2·failures 0 |
| T4 | 과대 스프라이트 복사 실패 | **0 B 유지(음수 0)**·failures 1·폴백 1 |
| T5 | 기존 항목 보유 중 미저장 실패 | 기존 16,192 B·entries 1 보존·이후 재사용 |
| T6 | 신규 저장 항목 복사 실패 | 해당 크기만 차감(A 유지·peakBytes 보존)·빈 캐시는 0 B |
| T7 | 캐시 적중 항목 복사 실패 | 적중 항목만 차감·다른 항목 유지 |
| T8 | 실패 키 재호출 | 과대 실패 키 5회·적중 실패 키 3회 재호출 중복 차감 0 |
| T9 | 동일 키 제거 반복 | 추가 차감 0·음수 0 |
| T10 | LRU 항목 퇴출 | 실제 제거 크기 일치·entries 3·bytes 48,576·순서 확인 |
| T11 | 바이트 상한 축소 | 20,000 B 축소 퇴출·1,000 B 축소 0 B·상한 준수 |
| T12 | 항목 수 상한 축소 | 5→2 entries·bytes 32,384·evictions +3 계약 유지 |
| T13 | 상한과 정확히 같은 크기 저장 | 16,192 B 정상 저장·2배 상한에서 2항목 |
| T14 | 실패 이후 새 정상 항목 삽입 | 상한 검사 정상(A 퇴출·B 저장·evictions 1)·과대 실패 후 상한 복원 정상 |
| T15 | 캐시 초기화 | bytes·entries·peak·통계 0·상한 보존 |
| T16 | 일시적 변환 후 복구 | 최초 1f·5f 흔들림 일시 폴백·실패 키 미등록 → 복귀 후 빌드 1·지속 폴백 0·기존 항목 보존 |
| MIXED | 결정론 혼합 연산 3,000회 | 사후 매 연산 `bytes>=0`·`bytes==sum(stored)`·`bytes<=maxBytes`·`entries<=maxEntries`·`peakBytes>=bytes` 위반 0·음수 0·불일치 0 |

- 기존 테스트 삭제·완화·예상값 변경 0. CMD-040 회귀 `tests/counterTransformCacheCmd040.test.ts` **40/40** 유지.

## P3. 기존 반격 UI·4보스 비회귀

| 항목 | 결과 | 증거 |
|---|---|---|
| 반격 UI 경계 QA | **36/36** — CMD-037 가드본 `counterUiBoundaryQa013_guarded.mjs` · `PURE_FILLTEXT_PRE_CMD012` · `officialResult true` · baseline `ef05f05`·`b81b3858…` · AA 허용 오차 8 유지 | `p3/boundary-qa.json` |
| 반격 캐시 QA | **19/19** (`scripts/counterUiCacheQa013.mjs`) | `p3/cache-qa.json` |
| 호출자 상태 프로브 | **5/5** (`--dist dist` · 4보스 반격 창 alpha 1·source-over·항등 변환·오류 0) | `p3/caller-state-probe.json` |
| CMD-040 회귀 | **40/40** (T1~T14 일시적 변환 실패 처리 계약) | `gate/runlogs/counter-transform-cache-cmd040.log` |
| 고립 Canvas 동등성 (pre=96f96d6 vs cand) | **63/63** — 9매트릭스(DPR 1/1.25/1.5/2/3·뷰포트 320/390/768/1280) × C1~C7: 전 경로 **cand==pre diff 0px**·상태 동일·cand vs 순수 fillText AA≤8/Δ>8 0·컨텍스트 상태 14종 비누출·흔들림 1f/5f 복귀 정상(양쪽 failures 0·transient 1/5) | `p3/isolated.json` |
| 실제 게임 컴포넌트 회귀 (pre dist `Beta 6.4.4` vs cand dist) | **219/219** — 19시나리오(4보스 normal·shake1f·shake5f·move-invuln·fxoff·success-perfect·success-normal·mirror-easy-300·pause·retry-reenter) · **게임 상태 digest 19/19 일치** · PNG 비교 123건 **전부 diff 0px**·라벨 영역 외 변화 0 · 오류 0·DB 요청 0 · 4보스 정상/완벽 문구 동일 | `p3/real-game.json`·`p3/png/` |
| 일시적 변환 1f·5f 지속 폴백 | **0** (T16·CMD-040 40/40·isolated C2/C3·real-game shake 복귀) | 위 산출물 |
| 모바일 320/390 DPR2 경계 | 유지 (isolated viewport320-dpr2·viewport390-dpr1·dpr2-mobile390 63/63, 경계 QA H-320x568·H-390x844 PASS) | `p3/isolated.json`·`p3/boundary-qa.json` |
| 기어 캐시 계약 | **12/12**(+A5 stats `{created 4, detached 3, 480×480 1, 108×108 1, 160×160 1, bound 18}`) (`gearknightCacheContractQa.mjs --dir dist`) | `p3/gearknight-cache-contract.json` |
| 래스터 캐시 경계 | **19/19** (`gearknightCacheBoundaryQa.mjs` · 상한 8개·2 MiB·실패 주입 재시도 0·출력 동일) | `p3/raster-cache-boundary.json` |
| 미러 G1 SFX | **G1 278/278** onTime·delayed 0·missed 0·중복 0·maxLag 0 · V1 34/34·C1 90/90·M1 94/94 · `allPass:true` | `p3/g1-sfx.json` |
| 저장 안내 QA | **64/64** (`scripts/beta644StorageNoticeQa.mjs` · 정상/미지원/불명확·락 거부/타임아웃·모바일 320/390) | `p3/storage-notice-qa/p2-browser-qa.json` |

- CMD-041 B4a 재현 하네스 구분: **수정 전(결함 재현)** = `p0/b4a-repro-pre-post.json` pre(R1·R2·R5 음수/상한 위반·기타 경계 동일) / **수정 후(음수 0)** = post(R1 0 B·R2 보존·R5 상한 준수) / **기타 기존 경계(동일)** = B1~B5 pre==post. CMD-040 역사 하네스는 수정하지 않고 CMD-043 비교용 변형(`scripts/counterCacheByteAccountingCmd043Isolated.mjs`·`…RealGame.mjs`)에서 pre=96f96d6 현행 기준(양쪽 CMD-040 복구 계약)으로 기대값을 분리했다 — 과거 pre(2950c36)의 실패를 요구하는 단언은 새 합격 기준으로 쓰지 않았다.

## P4. 성능·메모리 경계

### P4-A. 실제 rAF 성능 (정상 경로 vs 강제 복사 실패 경로 분리 — 실패 주입은 P4-B 결정론 하네스에서 검증)

- 하네스 `docs/data/beta-644/release/harness/p0aPerf.mjs` (CMD-041 P0-A 도구 재사용) · 3환경 Desktop 1280×800(1×)·Mobile 390×844(4×)·Lowend 320×568(6×) · 장면 `boss-chrono`,`boss-gearknight` · 3경로 F_normal(pre `96f96d6` dist) / A_normal(post B4a fix dist) / A_recovered(post + 1f 흔들림 → 복구) · **5회 교대(순서 회전)** · 장면당 2,000ms · headless Chromium SW 래스터·CDP CPU 스로틀 모사.

| 환경/장면 | F_normal FPS | A_normal FPS | Δ% | p95 ms | over33 Δ / over50 Δ | 반격 UI ms/f | A_recovered 첫 복구 ms |
|---|---|---|---|---|---|---|---|
| Desktop / boss-chrono | 60.51 | 60.51 | 0.00% | 16.8→16.7 | 0 / 0 | 0.0108→0.0108 | 1.6 |
| Desktop / boss-gearknight | 60.51 | 60.51 | 0.00% | 16.7→16.7 | 0 / 0 | 0.0092→0.0108 | 1.5 |
| Mobile 4× / boss-chrono | 60.51 | 60.51 | 0.00% | 16.8→16.7 | 0 / 0 | 0.040→0.035 | 7.9 |
| Mobile 4× / boss-gearknight | 60.51 | 60.51 | 0.00% | 16.8→16.8 | 0 / 0 | 0.0383→0.0308 | 6.6 |
| Lowend 6× / boss-chrono | 58.48 | 58.49 | +0.02% | 16.8→16.8 | +1 / 0 | 0.0574→0.0856 | 9.8 |
| Lowend 6× / boss-gearknight | 60.50 | 60.51 | +0.02% | 16.7→16.8 | 0 / 0 | 0.0458→0.0467 | 9.9 |

- 집계(`p4/perf/analysis.json`): `normalPathFpsDropUnder5Pct true` · `worstFpsPct 0` · `normalPathOver50Total 0` · `normalPathOver33Total +1` · `firstRecoveryOver33 0` · `firstRecoveryOver50 0` · `firstRecoveryMax 12.8ms`. steps/s 동일(58~60). 정상 경로는 전 경로 스프라이트 계속 사용(`labelFillIdTotal 0`·`labelDrawNPerFrame 1`), A_recovered 1f 흔들림 후 복구 정상. Mobile 4× 기존 반격 UI 캐시 이득 유지(0.03~0.04ms/f), Lowend 6× 중대 신규 프레임 회귀 없음(FPS +0.02%·>50ms 0). **전체 FPS 향상 목적 아님.**

### P4-B. 실패 주입·반복 캐시 연산 (`p4/cache-ops-invariants.json`, 하네스 `scripts/counterCacheByteAccountingCmd043Invariants.mjs`)

- 동일 결정론 혼합 연산 **20,000회**(정상 생성·캐시 적중·강제 퇴출·drawImage 복사 실패 주입·과대 미저장 스프라이트 복사 실패·바이트/항목 상한 변경·초기화·일시적 비항등 변환)을 pre(`96f96d6`)·post(수정 후)에 각각 실행. 독립 모델("실제 저장 항목"과 그 바이트 합)로 매 연산 검사.
- 주입 통계(post): 복사 실패 플래그 **3,145회** — 그중 실제 `drawImage` 호출에 적용된 주입은 **3,089회**(과대 미저장 733 + 저장 항목 2,356), 나머지 **56회는 이미 실패 키(`failedKeys`)로 등록된 키여서 `drawImage`를 시도하지 않아 주입이 적용되지 않았다**(`skippedOnFailedKeyInjections 56` · `attemptedCopyFailureInjections 3,089` · 분류 합계 일치 확인). 상한 변경 4,014회 · 초기화 990회 · 관측 퇴출 5,149회.
- **수정 전**: 음수 계수 **4,416회** · `bytes != sum(stored)` **5,906회** · 최대 불일치 253,216 B · 첫 실패 step 20 (`bytes −16,192`·entries 0·modelSum 0).
- **수정 후**: 음수 계수 **0** · 불일치 **0** · `bytes>maxBytes`/`entries>maxEntries`/`peak<bytes` **0** · `postInvariantsPass true` → 실패 주입 바이트 불일치 0 · 반복 캐시 연산 저장량=계수 일치.
- **GPT 검수 문서 보완 반영(56회 분류)**: 초기 보고의 3,145회와 세부 분류 합계 3,089회의 차이 56회는 원자료(`p4/cache-ops-invariants.json`)에서 **이미 실패 키로 등록되어 `drawImage` 호출 자체가 없었던 재호출**로 확인했다. 하네스에 `attemptedCopyFailureInjections`·`skippedOnFailedKeyInjections`·`injectionClassificationExplained`를 추가해 재실행·재기록했으며, 3,145 = 3,089(실제 주입) + 56(미적용) 및 3,089 = 733 + 2,356가 일치한다.

## P5. 최종 로컬 게이트 (`gate.json`·`gate/runlogs/`)

| 항목 | 결과 |
|---|---|
| typecheck | rc=0 오류 0 (`gate/typecheck.log`) |
| ESLint src | rc=0 **0 errors** · 기존 warning 1(`BossBattle.tsx:1266`)·**신규 0** (`gate/eslint-src.log`) |
| 공식 자동 테스트 | **32스위트 6,694건 전부 rc=0** — 기존 31스위트 6,660건 유지 + CMD-043 34건 (`gate/runlogs/*.log`; `mirror-generator` 255/255) |
| frame-pacer | **64/64** |
| 반격 UI 경계 / 캐시 / 호출자 | **36/36** · **19/19** · **5/5** |
| CMD-040 · 041 비회귀 | CMD-040 40/40 · 고립 63/63 · 실제 컴포넌트 219/219(digest 19/19·PNG 123 diff 0) · 기어 계약 12/12 · 래스터 19/19 · G1 SFX 278/278 · 저장 안내 64/64 |
| build | 성공 — entry `index-DXL2kwxw.js` **288,995 B**(pre `index-DB5VdAhq.js` 288,995 B ±0 · SHA `7ff66fff…d92cb36f9c`) · `RotateNotice-CBoh42qM.js` **26,270 B**(pre 26,404 B, −134 B)·`PatchNotesModal-BscecKdd.js` 50,225 B·`BossBattle-BIBrjL6S.js` 35,766 B · Glitch 문자열 0 · audio 5 (`gate/build-dist.txt`) |
| 음원 5트랙 SHA-256 | public=dist=기준 Beta 6.4.4 불변 5/5 (`gate/audio-sha256.txt`) |
| 제품 diff | `src`·`public` 1파일 `src/game/counterTextSpriteCache.ts` +12/−11 · 나머지 게임 로직 0줄 |
| DB·Glitch·Root·push·배포·버전 | DB 요청·쓰기 0 · Glitch/Root 변경 0 · 원격 push·머지·배포 0 · 버전/패치노트 변경 0 |

## P6. 산출물·커밋·롤백

- 보고서: 이 문서 `docs/COUNTER_UI_CACHE_BYTE_ACCOUNTING_CMD043_20261229.md`
- 원자료 `docs/data/counter-cache-bytes-cmd043/`: `gate.json` · `p0/b4a-repro-pre-post.json` · `p3/{boundary-qa.json,cache-qa.json,caller-state-probe.json,isolated.json,real-game.json,png/,gearknight-cache-contract.json,raster-cache-boundary.json,g1-sfx.json,storage-notice-qa/}` · `p4/{perf/{desktop,mobile,lowend,analysis}.json,cache-ops-invariants.json}` · `gate/{runlogs/,typecheck.log,eslint-src.log,vite-build.log,audio-sha256.txt,build-dist.txt}`
- 하네스 `scripts/counterCacheByteAccountingCmd043{Repro,Invariants,Isolated,RealGame,PerfAnalyze}.mjs` · 테스트 `tests/counterCacheByteAccountingCmd043.test.ts` · `package.json`
- 커밋 3분리(로컬만·push 0): ① 제품 코드 최소 수정 `dd526b7` ② 영구 회귀 테스트·공식 체인 `e1daf7f` ③ QA 원자료·문서·계획서 갱신(본 커밋) — 이후 GPT 검수 기록 커밋 추가.
- 롤백: 제품 코드 커밋 `dd526b7` 단독 revert → `96f96d6`의 `src/game/counterTextSpriteCache.ts`(SHA-256 `d11d9f8fb7fefa26be03701bcda41e4e5dd0f3311bec31749da59fe1d1fd09ef`) 복귀. 테스트·체인·문서는 별도 커밋이라 영향 없음. 최종 릴리스 시 Beta 6.4.5 롤백 기준은 Beta 6.4.4 `5b5ce6a`.
- 문서 갱신: `docs/NEXT_UPDATE_PLAN_20261228.md` 상단 CMD-041 검수 대기 표기 정리(GPT 지시) — CMD-041 `LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`COMPLETED` · CMD-042 `COMPLETED`(`BOUNDED_WARMUP`·제품 누수 미확인) 반영 + CMD-043 로컬 완료 기록 · `docs/GPT_TO_PICKLE.md` CMD-042 검수 요약·CMD-043 보고·검수 절 추가.

## 미검증·한계

- 사람 직접 플레이·청취·Android/iOS 실기기·하드웨어 GPU·물리 120/144Hz·Firefox/WebKit 미검증(헤드리스 Chromium SW 래스터·CDP CPU 스로틀 모사).
- B4a는 정상 플레이 기본 설정(8개·512 KiB)에서 16,192 B 라벨(3.09%)이 항상 저장되므로 실 전투 경로에서 도달하기 어려운 예외 경계 결함이었다 — 재현·검증은 강제 축소 상한(1,000 B)·과대 metrics·drawImage 예외 주입 결정론 하네스로 수행했다.
- P4-A는 실제 컴포넌트·실제 rAF로 반격 창을 강제 오픈해 2초씩 측정했으며 자연 전투 빈도·자연 피해 발생은 포함하지 않는다(P4-B와 분리).
- 600초 단일 연속·10분 자연 생존은 CMD-042와 동일하게 미검증 상태 유지(환경 제한).
- GPT 검수는 첨부 보고서 전문·제품 소스·원자료 검토 기반이며 개별 Chromium 실행을 직접 재수행하지 않는다.

## GPT 검토 요청

1. `CMD-20261225-043` B4a 바이트 계수 무결성 수정 기술 검수 판정(P0~P6 합격 여부 · `removeStoredEntry` 구조적 수정 수용 · `Math.max` 가드 미채택 확인).
2. 검수 합격 시 **Beta 6.4.5(PATCH) 릴리스 후보 채택 여부** 및 다음 단계 지시(별도 CMD로 릴리스 검증·자율 배포 여부).
3. 추적 항목 `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING` 처분 및 기존 추적 항목(`LONG_RUN_QA_INSTRUMENTATION_RETENTION_FOLLOWUP_PENDING` 등) 유지 확인.
4. 승찬님 지시(`#8171/#8202/#8238`): "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서(`NEXT_UPDATE_PLAN_20261228.md`) 확인·분석 후 다음 CMD 제시. **새 CMD는 착수하지 않고 기록·보고만 한다.**

---

## GPT 검수 결과 (CMD-20261225-043 · 2026-12-29 KST · 원문 `docs/data/counter-cache-bytes-cmd043/gpt_review_cmd043.txt`)

- **판정**: **기술 검수 합격 `COMPLETED`** — P0~P6 전 항목 PASS · 공식 자동 테스트 **6,694/6,694** · 신규 영구 회귀 **34/34** · 혼합 캐시 연산 20,000회 PASS · 실제 컴포넌트 **219/219** · PRODUCT_CANDIDATE `ACCEPTED` · PRODUCT_COMMIT `dd526b7` · TEST_COMMIT `e1daf7f` · DOCUMENT_COMMIT `cf26b8a` · `COMPLETED / CANDIDATE_ACCEPTED / RELEASE_PENDING`.
- **검수 요지**: R5 상한 위반 재현으로 B4a 영향 인정 · `removeStoredEntry()` 구조적 수정·4곳 적용·`Math.max(0, stats.bytes)` 미채택·제품 1파일 +12/−11 범위 승인 · P3 비회귀 전 항목 수용 · 정상 경로 FPS Desktop 0.00%·Mobile 0.00%·Lowend +0.02%·첫 복구 최대 12.8ms·>50ms 0 수용(Lowend chrono over33 1→2·반격 UI 0.0574→0.0856ms는 중대 회귀 근거 부족이나 릴리스 직전 반복 측정 항목으로 유지).
- **문서 보완 1건 반영**: 복사 실패 주입 3,145회와 세부 합계 3,089회의 차이 **56회**는 `failedKeys`에 이미 등록되어 `drawImage`를 시도하지 않아 주입이 적용되지 않은 재호출 — 하네스에 `attemptedCopyFailureInjections 3,089`(과대 733+저장 2,356)·`skippedOnFailedKeyInjections 56`·`injectionClassificationExplained true`를 추가해 재실행·재기록하고 P4-B·gate·GPT_TO_PICKLE에 명시했다(3,145 = 3,089 + 56).
- **Beta 6.4.5 릴리스 후보 채택 확정**: `RELEASE_CANDIDATE_ACCEPTED` · PATCH · 제목 「Beta 6.4.5 — 반격 UI 캐시 관리 안정성 개선」 · 태그 `안정성` · `ShieldCheck` · 날짜 `YYYY.MM.DD HH:MM KST` · 확정 패치노트 4항(① 캐시 메모리 용량 계산 개선 ② 미저장 이미지 그리기 실패 시 기존 캐시 용량 계산 오류 수정 ③ 캐시 사용량 상한 관리 개선 ④ 기존 보스 공격 패턴·난이도·판정·음원·기록 변경 없음) · 기존 43항목 보존 총 44항목 · 메모리 누수 해결/FPS 상승/체감 성능 향상 표현 금지.
- **추적 확정**: `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING → FIXED_LOCAL — RELEASE_PENDING`(Beta 6.4.5 배포+배포 후 검수 전 `FIXED_LIVE` 금지) · 나머지 추적 항목 유지(`COUNTER_UI_TRANSIENT_TRANSFORM_CACHE` FIXED_LIVE · `ANALYZED_BOUNDED_WARMUP` · QA_ONLY FOLLOWUP · `INCOMPLETE_ENVIRONMENT_LIMIT` · `PENDING` · `RESOLVED_QA_ONLY` · Web Locks `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 미러 `FROZEN_PENDING_USER_FEEDBACK`).
- **다음 작업 `CMD-20261225-044` — Beta 6.4.5 캐시 관리 안정성 개선 최종 검증 및 자율 배포**(`READY_FOR_NEXT_CYCLE` · 조건부 자율 배포 승인 · 기준 Beta 6.4.4 `5b5ce6a` · 채택 `dd526b7`/`e1daf7f` · worktree `/workspace/BBS_beta_645_release_cmd044` · 브랜치 `tmp/beta-645-release-cmd044`): P0-A 무결성 재확인(56회 분류 정리 포함) · P0-B 3환경 정상 경로 성능 재확인(저사양 크로노 우선·5회 이상 교대·FPS 하락 <5%·지속 폴백 0) · P0-C 롤백 검증(제품 단독 revert·전체 revert) · P1 릴리스 구성(Beta 6.4.5·패치노트 4항/44항목·미채택 후보 제외) · P2 게이트 20항(32스위트 6,694건 등) · P3 자율 배포(ff only·force 금지) · P4 라이브 스모크 67+5=72/72 ×양쪽(68~72 B4a 강제 실패 조건 격리 검증) · P5 `docs/RELEASE_PREP_BETA_6_4_5_20261229.md`·`docs/data/beta-645/`·`scripts/beta645LiveQa.mjs`·문서 갱신. **이번 사이클은 기록·보고만 — CMD-044 착수·push·배포 0. 현재 라이브 Beta 6.4.4 유지.**
- **미검증·한계**: GPT 검수는 첨부 보고서·원격 기준 제품 소스·원격 계획서 토대이며 미배포 로컬 커밋의 개별 원자료·Chromium 테스트를 직접 재실행한 것은 아님 · 원격 계획서는 CMD-043 로컬 변경 전 상태로 이번 검수 결과는 다음 릴리스 문서에 함께 반영 · 사람 플레이·실기기·Firefox/WebKit·HW GPU·120/144Hz·600초 단일 연속 미검증 유지.
