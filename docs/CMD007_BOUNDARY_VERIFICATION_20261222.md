# CMD-20261222-007 남은 경계 검증 결과 (후보 B 최종 후보 기준, 격리 로컬)

- 대상: `/workspace/BBS_candidate_b` `tmp/candidate-b-mirror-620-stability-20261222` (후보 C `/workspace/BBS_candidate_c` 동일 검증, Glitch 포함 항목은 본문에 구분)
- 모든 검증: 가상 rAF(60Hz 고정 스텝 페이서 적용 시 60 게임스텝/s) · 헤드리스 Chromium · 로컬 dist · `/rest/v1/**` 차단 · 운영 DB/네트워크 0. 물리 120/144Hz·실기기·사람 플레이·청취 미검증, 자동 분석은 사람 광과민/청각 안전 보증이 아니다.

## 1. P0-A 보완 — `in-phase ≥100px`가 놓칠 수 있는 국소 명암 변화(<100px·저진폭) 확인

### 방법 (`scripts/flickerLocalQa.mjs`, `flickerLegacyBossQa.mjs` 기반 확장)
- 기존 `flickerLegacyBossQa`는 (a) 전역 `maxAmp`의 50%(`absThreshold`, 약 100gray 이상) 이상인 픽셀만, (b) 전이 프레임 signature가 같은 픽셀 그룹이 **≥100px**일 때만 고정 반복으로 셌다.
- 새 검사는 같은 7개 장면·같은 게임 스텝 구간(틱 265→414 등)·480×480 원본 픽셀·60/120Hz에서:
  - **진폭 ≥4gray인 모든 픽셀**(저진폭 포함)에 대해 방향 반전(hysteresis: 창 진폭의 10%, 최소 3gray) 전이를 검출하고,
  - 같은 위치에서 **≥3Hz 왕복이 1초 이상 지속**되는 사슬(전이 ≥6, 간격 ≤400ms, 연속 두 간격 ≤333.4ms, fastCycles ≥3)만 반복 점멸로 인정하고(단발 1프레임 반짝임·이동 탄환 통과·단발 임팩트 제외),
  - 전이 시점 signature가 같은 픽셀 그룹을 **크기 제한 없이** 집계해 **≥2px 동기화 면적**이면 100px 미만이라도 위반으로 본다. 1px 단일 픽셀 변화는 면적 점멸이 아니므로 참고값으로만 보고한다.
  - WCAG 상대휘도 10% 기준도 같은 방식으로 <100px·≥2px 동기화·지속 1초를 별도 집계한다.

### 결과 — `docs/data/flicker-local-20261222/result.json` **42/42 통과** (7씬 × 60/120Hz)
| 장면 | 반복 픽셀 수(60/120Hz, 전부 단일 픽셀) | 동기화 면적 픽셀(≥2px) | 최대 그룹 | WCAG 국소 동기화 |
|---|---|---|---|---|
| chrono-blades | 164 / 150 | **0** | 1px | 0 |
| gearknight-slash | 1053 / 989 | **0** | 1px | 0 |
| void-orbit | 219 / 226 | **0** | 1px | 0 |
| void-flip | 37 / 36 | **0** | 1px | 0 |
| void-compress | 38 / 37 | **0** | 1px | 0 |
| void-compress-outside | 1 / 1 | **0** | 1px | 0 |
| void-collapse | 15 / 15 | **0** | 1px | 0 |

- 기존 100px 게이트 검사(`flickerLegacyBossQa`)도 후보 B에서 **35/35** 재통과(60/90/120/144Hz).
- 단일 픽셀 반복의 예: 크로노 (192,46) 등 — 여러 탄환·충돌 이펙트가 같은 픽셀을 지나며 만든 비동기 점이고, 이웃 픽셀과 전이 시점이 겹치는 2px 이상 면적은 0이다. 즉 **국소(<100px) 동기화 면적 반복 점멸은 최종 후보에 0**.
- 한계: 픽셀 밝기 분석 기반이며 사람의 광과민 안전을 보증하지 않는다. 물리 디스플레이 실측 아님. 사람에게 문제 점멸을 시험하지 않았다.

## 2. P0-B 경계 3건 검증 (`scripts/chronoCounterBoundaryQa.mjs` → `docs/data/chrono-counter-boundary-20261222/result.json` **5/5**)

### ① Space를 계속 누른 상태에서 다음 반격 기회가 시작되는 경우 — **결함 재현 → 최소 수정**
- 수정 전(후보 B P0-B 적용, repeat 가드 없음) 실측:
  - ①-a: 첫 창에서 Space 1회 적중 후 키업 없이 held + OS 자동 반복(`repeat:true`)을 900ms 전환·다음 보스 턴 동안 계속 보내면, **다음 반격 창이 열리자 repeat 이벤트 1회가 새 기회를 자동 소비**(`repeatConsumed:1`, hits 1→2, 이후 새 `repeat:false` 입력은 `freshHits:0`).
  - ①-b: 보스 턴부터 Space held + repeat이면 이전 적중 없이도 새 반격 창에서 **repeat 1회가 자동 소비**(`repeatConsumed:1`).
  - 영향: Space를 누른 채 보스 공격만 피하면 매 반격 창이 자동으로 정상 반격된다(타이밍 입력 생략). 같은 핸들러가 Chrono·Gear·Void·Mirror·Glitch에 있었다.
- 수정: 독립 커밋 `6afafcf`(후보 B: 4보스) / `29839b7`(후보 C: 전 5보스) — `keydown`의 Space/Enter에서 `repeat === true`는 새 입력으로 소비하지 않는다(수동 새 입력 `repeat:false`·포인터 입력·반격 창·피해량·수치는 0줄 변경).
- 수정 후: ①-a·①-b 모두 `repeatConsumed:0`, 새 `repeat:false` Space 1회만 `hits 1`·`bossTurn` 전환. 기존 `chronoCounterConsumeQa`도 20/20(후보 B)·21/21(후보 C) 유지.

### ② 반격 직후 재시작 — 이전 전환 타이머 잔존
- 반격 적중 직후 900ms `setTimeout` 1개가 예약된 상태에서 즉시 `타이틀로` 클릭(언마운트) → 타이머 **clear=true** 확인(래퍼 계측), 실시간 1200ms 경과 후에도 fired되지 않음. 같은 크로노 배틀 재입장 시 인트로(`overlay:'intro'`) 유지, 이전 타이머가 새 전투를 시작/공격하지 않음. 새 전투 2연타 → 1적중·`bossTurn`.
- 승리(4번째 반격)에서는 애초에 900ms 타이머 0, Enter 재시작 정상(기존 `chronoCounterConsumeQa` 통과). 일시정지(`holdNextAttack`)·언마운트(`pendingTimersRef` 정리) 경로도 코드 확인.
- 판정: 잔존 타이머로 인한 새 전투 오염 **없음**(수정 불필요).

### ③ 키보드·모바일 버튼 연속 입력이 전환 경계에서 겹침
- 첫 창: Space keydown + 공격 버튼 pointerdown 동시 → **1적중**.
- 900ms 전환·다음 보스 턴 동안 Space+버튼을 반복 교차 입력 → 보스 턴 중 적중 **0**.
- 다음 반격 창이 열린 정확한 경계에서 Space+버튼을 같은 동기 블록에 동시 입력 → **정확히 1적중**, 같은 창에서 추가 3회 겹침 → 추가 적중 **0**.
- 타임아웃 경계: `counterTimer=1`에서 Space+버튼 동시 입력 → 1적중·`bossTurn`, `타이밍 놓침`과 충돌 없음.
- 판정: 전환 경계 중복 소비 **없음**.

## 3. P1-B 보완 — Mirror·Glitch 대표 전투 RNG 회귀 + bestRecords(Math.random) 전투 중 영향

### 3-1. Mirror·Glitch 회귀 (`scripts/audioRngIsolationQa.mjs`)
- 고정 시드 게임 `Math.random` 호출 수 + `stateRef.current` 정규화 해시 궤적(틱 1→420, 보통, 가상 60/120Hz)을 오디오 6시나리오(`on60`, `on120`, `off60`, `noAC120`, `delayed120`(틱 200 해금), `spam120`)로 비교.
- 후보 C 5보스 일괄 **30/30**, 후보 B 4보스 **24/24** 통과. Mirror·Glitch 모두 6시나리오 해시·호출 수·최종 상태 완전 동일(후보 C `docs/data/audio-rng-isolation-20261222/result.json`, 후보 B 동일 경로).
- 호출 수(전투 틱 동안, 모든 시나리오 동일): Chrono 40 · Gear 268 · Void 103 · **Mirror 64**(`bullets.spawnBurst` 파티클 위치용, 오디오와 무관) · **Glitch 0**(순수 결정론). 지연 해금(`delayed120`)에서도 오디오가 게임 Math.random을 추가 소비하지 않음.

### 3-2. bestRecords의 `Math.random` 경로 (`scripts/bestRecordsRngQa.mjs`)
- 코드 확인: 현재 트리에 별도 "게스트 ID 생성기"는 없다(게스트 = 로그인 전 로컬 기록). `bestRecords.ts`에서 `Math.random`을 쓰는 곳은 **`newSyncId()`의 폴백 한 곳**(`crypto.randomUUID`가 없을 때만 8회 호출, `src/lib/bestRecords.ts:173-178`)이며, 기록 로드 정규화(제목 화면)와 런 결과 `submitRun`(승리/패배 종료 시점)에서만 불린다. 전투 틱 경로에는 없다.
- QA(`docs/data/rng-regression-20261222/result.json`): 후보 C Mirror·Glitch **6/6**, 후보 B Mirror **3/3**.
  - 제어: `crypto.randomUUID` 있음 + `syncId` 있는 기록 시드 → 제목 로드 `Math.random` 호출 2회.
  - 실험: `crypto.randomUUID` 제거 + `syncId` 없는 기록 시드 → 제목 로드 42회(+40 = 로드 5회 × 8회 폴백).
  - 두 경우 전투 활성 틱의 `Math.random` 호출 수 동일(Mirror 64/64/64, Glitch 0/0/0), 엔진 상태 궤적 해시·최종 상태 동일(Mirror `3179495017`, Glitch `2973682281`).
- 결론: bestRecords의 `newSyncId()` 폴백은 제목 로드/런 종료 경계에서만 소비되고 **전투 활성 틱 중에는 0회**이므로 전투 게임 난수에 영향을 주지 않는다. 대상 서비스(https/보안 컨텍스트)에서는 `crypto.randomUUID`가 있어 실제 폴백은 거의 쓰이지 않는다. 수정 불필요.

## 4. 남은 미검증
- 물리 120/144Hz 디스플레이, Android/iOS 실기기, 사람 직접 플레이·사운드 청취, Firefox/WebKit.
- OS 실제 키 자동 반복 주기·하드웨어 키보드/모바일 브라우저의 합성 이벤트 차이는 가상 이벤트로만 모사했다.
- 후보 A(무안정성)는 위 수정이 없으므로 같은 경계 결함이 그대로 남는다(비교 기준).
