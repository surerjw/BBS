# 업적 다중 탭 저장 무결성 수정 및 Beta 6.4.1 후보 최종 보완 — CMD-20261225-025 (2026-12-28)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작업 유형: **로컬 격리 구현·검증 전용** (`origin/main` push·머지·라이브 배포 0 · 운영 DB 요청·쓰기 0 · Glitch/Root 변경 0 · 음원 5트랙 SHA 불변 · 기존 worktree 무수정 · `src/game` 0줄)
- 기준 라이브: **Beta 6.4.0 `f8c1fd3`** · 기준 `origin/main` **`3e743f0`** (`git fetch origin` 첫 403 → 재시도 성공 rc=0, 변동 0) · 통합 기준 CMD-024 후보 **`6a70804`** (`653d233`→`6a70804` 차이는 `docs/` 3파일(보고서 19줄·GPT_TO_PICKLE 34줄·gpt_review_cmd024.txt)뿐임을 확인 — `p0/preserved.json`의 `diff653d233To6a70804.filesOnlyDocs=true`)
- worktree `/workspace/BBS_achievement_integrity_cmd025` · 브랜치 `tmp/achievement-integrity-cmd025` (`tmp/common-fixes-cmd024` @`6a70804` 기반, `node_modules`는 기존 worktree 심볼릭 링크)
- 로컬 커밋(전부 로컬 전용, push 0):
  - **A `da8dcfb`** — `fix(achievements)`: `src/lib/achievements.ts` 업적 전용 Web Lock·ID별 병합·보류 큐·저장 상태 + `BossBattle.tsx`·`VoidBattle.tsx`·`GearKnightBattle.tsx`·`TitleScreen.tsx` 결과/타이틀 저장 상태 표시(최소 호출부)
  - **B `67f86e7`** — `fix(records)`: `src/lib/bestRecords.ts` `isBackupSubsumedByCurrent` 보수화 (`src/lib/achievements.ts`의 동명 함수도 커밋 A에서 함께 보수화)
  - **C `6feea75`** — `test(achievements)`: `tests/achievementIntegrity.test.ts` 121건 · `tests/recordsBackupIntegrity.test.ts` 최소 적응(41건 유지) · `package.json`(`test:achievement-integrity-cmd025` 추가 + `test` 체인 append) · 하네스 `scripts/commonFixesCmd025{P0Repro,Browser,AchievementMultiTab}.mjs` · 원자료 `docs/data/achievement-integrity-cmd025/`
  - **D** — 이 보고서·`docs/NEXT_UPDATE_PLAN_20261228.md`·마스터 계획서/로드맵 갱신
  - **E** — GPT 검수 판정·다음 CMD 기록(검수 후)
- 작업 원문: `docs/GPT_TO_PICKLE.md` 하단 `CMD-20261225-025` 요지, `docs/data/common-fixes-cmd024/gpt_review_cmd024.txt`, `docs/COMMON_SYSTEM_FIXES_CMD024_20261228.md` §10, `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`.

## 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0 재현·범위** | Beta 6.4.0 `f8c1fd3`·CMD-024 후보 `6a70804` **양쪽 모두** 4페이지 실제 브라우저에서 재현: 서로 다른 업적 4개 동시 지급 **10/10 라운드 유실**(최대 2건만 유지), 동일 업적 최고 지표 경쟁 Beta 6.4.0 **3/10 유실**·CMD-024 **4/10 유실**. 원인은 `achievements.ts` 무락 read-modify-write(CMD-024 신규 아님, Beta 6.4.0에도 동일). `grantAchievement()` 호출부 4곳(+조회·표시 경로) 전수 확인 | `p0/ach-repro-before.json` · `p0/preserved.json` |
| **P1 업적 전용 Web Lock (`da8dcfb`)** | `ACHIEVEMENTS_LOCK_NAME='clocktower.achievements.v1'` 배타 락(타임아웃 1000ms·fail-closed·기록 락과 비중첩) 안에서 최신 원문 재읽기→ID별 병합(`isBetterMetric` 유지·`firstUnlockedAt` 보존)→최상위 3키 저장. 락 대기 실패 시 무락 우회 0(보류 큐+유한 backoff 5회·자연 이벤트 재시도). Web Locks 미지원 환경만 기존 동기 폴백 유지 | `tests/achievementIntegrity.test.ts` A~M · `browser/multitab.json` |
| **P2 UI·저장 상태 분리 (`da8dcfb`)** | `grantAchievement` 동기 반환 계약 유지 + `granted/improved`(획득 조건)와 `saved/saveState(saved·pending·memory)/pendingSave/storage` 분리. 실제 컴포넌트 결과 화면에서 획득 표시·**저장 대기 중**·**이 탭에만 보관 중**·커밋 후 해제·타이틀 복원을 브라우저로 확인(정상·락 보류·락 거부·용량 실패 4모드), 미획득 히든 업적 사전 노출 0 | `browser/p2-ui.json` (allPass) |
| **P3 실제 독립 페이지 4개** | 서로 다른 업적 **30/30** · 동일 지표 경쟁 **30/30** · 복수·반복 혼합 **20/20** · 최초 획득 시각 **10/10** · 백업 vs 지급 경합 **20/20** · 백업 실패 후 복구 **10/10**(거짓 성공 안내 0) · 기록 저장 병행 **10/10** · 락 대기 중 탭 종료 5/5·새로고침 3/3(기존 데이터 손실 0) 전부 통과. Web Locks 지원/락 실패·타임아웃/미지원 3환경 분리(미지원은 기존 best-effort 폴백 한계 실측만) | `browser/multitab.json` (allPass) |
| **P4 백업 정책 보완 (`67f86e7`·커밋 A)** | `isBackupSubsumedByCurrent` 깊이 포함(`deepContains`) 보수 판정으로 교체(기록·업적): 수치가 좋아졌다는 이유만으로 교체 금지·미지원 필드/최초 시각/미지 항목/손상/상위 스키마/중복 소실 시 기존 백업 유지. 보류 상태 정교화(메모리 vs localStorage 구분·반복 조회 소실 0·복구 병합·유한 재시도·무한 재시도 0)를 영구 회귀 121건과 브라우저 라운드로 검증. CMD-024 테스트 41건 유지(41/41) | `tests/achievementIntegrity.test.ts` N·O·P·G · `p5/logs/test-records-backup-cmd024.log` |
| **P5 종합 게이트** | typecheck 0 · eslint 0 errors(기존 warning 1) · **26스위트 6,212건**(기존 25스위트 6,091 + 신규 121) 전부 통과 · frame-pacer **64/64** · env-less build `index-CbRlQi0n.js` **283,513 B**(+9,103 B = +3.32%) · 4보스 교차 회귀 PASS · **G1 278/278 정시** · 기록 Web Locks 197건·다중 탭 유실 0 · 음원 5트랙 SHA 불변 · DB 요청·쓰기 0 · `src/game`·`public` 0줄 · Glitch/Root 0 | `p5/gate.json` · `p5/logs/` |
| **Beta 6.4.1 패치노트** | 초안 5항 갱신(4항 업적 동시 획득 개선은 CMD-025 검수 합격 후에만 확정, 모든 브라우저 완전 불가 표현 금지) | §8 |
| **신규 업데이트 계획서** | `docs/NEXT_UPDATE_PLAN_20261228.md` 초안 제출(마스터 계획서·4보스 전수 QA·공통 QA·Beta 6.4.1 후보 반영) | 별도 문서 |

---

## 1. P0 — 수정 전 재현 고정·범위 확정 (`scripts/commonFixesCmd025P0Repro.mjs`)

### 1-1. 기준선·보존 (`p0/preserved.json`)
- `origin/main` `3e743f0a8ecf…` · Beta 6.4.0 `f8c1fd3` · CMD-024 후보 `653d233` → 기반 `6a70804`.
- `653d233`→`6a70804` diff는 `docs/COMMON_SYSTEM_FIXES_CMD024_20261228.md`(+19/−5)·`docs/GPT_TO_PICKLE.md`(+34)·`docs/data/common-fixes-cmd024/gpt_review_cmd024.txt`(+1190) **문서 3파일뿐**(`filesOnlyDocs=true`) — 소스 차이 0.
- CMD-024 worktree `/workspace/BBS_common_fixes_cmd024` clean(`git status --porcelain` 공백)·커밋 A~E 계보 보존·보고서/검수 원문/멀티탭 원자료/하네스/테스트 SHA-256 기록.

### 1-2. 두 시점 재현 (`p0/ach-repro-before.json`)
`git show f8c1fd3:src/lib/achievements.ts` 와 `6a70804:src/lib/achievements.ts` 를 그대로 꺼내 각각 브라우저용으로 번들하고, 같은 컨텍스트의 **실제 독립 페이지 4개**(공유 `localStorage`, BroadcastChannel 배리어 동시 출발)로 측정했다.

| 대상 | 서로 다른 업적 4개 동시 지급 (10라운드) | 동일 업적 최고 지표 경쟁 (10라운드, 11000~14000) |
|---|---|---|
| **Beta 6.4.0 `f8c1fd3`** | 4건 모두 유지 **0/10** · 유실 **10/10** (최대 2건) | 최댓값 14000 보존 **7/10** · **유실 3/10** |
| **CMD-024 후보 `6a70804`** | 4건 모두 유지 **0/10** · 유실 **10/10** | 최댓값 보존 **6/10** · **유실 4/10** |

→ CMD-024 P3에서 확정된 결함(`ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING` → `P1_DATA_INTEGRITY`)이 **Beta 6.4.0과 CMD-024 후보 양쪽에 동일하게 존재**함을 확인했다. CMD-024의 백업 정책 변경이 만든 결함이 아니다.

### 1-3. 범위 전수 조사
- **`grantAchievement()` 호출부(4곳, 모두 클리어 직후 1회)**:
  - `src/components/BossBattle.tsx` — `chrono.cycle12.cleared`(12사이클 4단계 종료), `chrono.hp1RampageClear`(승리·폭주 진입 HP 1)
  - `src/components/GearKnightBattle.tsx` — `gear.rotorPerfect`(불가능 승리·회전기어 내부 10초)
  - `src/components/VoidBattle.tsx` — `void.eventHorizon`(어려움 승리·밴드 7.5초·무피격)
- **조회·표시 경로**: `TitleScreen.tsx` `unlockedAchievements()`(히든 업적 목록), `getAchievement`·`isAchievementUnlocked`(테스트·내부), 각 결과 화면 `unlockedHidden`(획득한 것만 이름 표시 — 미획득 히든 업적은 어떤 경로로도 노출하지 않음).
- **읽기/쓰기/백업/메모리 폴백 소유권**: 전부 `src/lib/achievements.ts` 단일 소유(`ACHIEVEMENTS_KEY='clocktower.achievements.v1'`, `ACHIEVEMENTS_BACKUP_KEY='…v1.backup'`, `memoryFile`, `pendingOps`). `bestRecords.ts`와 저장 키·락 이름·함수 모두 분리. DB·네트워크 경로 없음.

---

## 2. P1 — 업적 전용 Web Lock 직렬화 (`da8dcfb`, `src/lib/achievements.ts` 중심)

### 2-1. 설계
- **업적 전용 락 이름** `ACHIEVEMENTS_LOCK_NAME = 'clocktower.achievements.v1'` — 기록 저장 락(`clocktower.records.best.v1`)과 다른 이름. 두 모듈은 서로의 함수를 호출하지 않으므로 **락 중첩 획득 0**(브라우저 계측 `nestedRequests=0`, 락 콜백 실행 중 다른 락 요청 0).
- **배타 락 + 대기 상한**: `navigator.locks.request(name, { mode: 'exclusive', signal })`, `ACHIEVEMENTS_LOCK_TIMEOUT_MS=1000`. 실패(타임아웃 `AbortError`·거부·동기 예외) 시 **잠금 없이 쓰지 않는다(fail-closed)**. 상태 불명확(`locks` 객체는 있으나 `request`가 함수가 아님)도 무락 쓰기 금지.
- **락 안 처리(동기 RMW만, await/DB/타이머 없음)**: 최신 `ACHIEVEMENTS_KEY` 원문 재읽기 → 파싱 → 손상/미지 항목이면 백업 확보(실패·보존 시 원문 덮어쓰기 보류) → 메모리 보류 병합 → **업적 ID별 병합** → `{schemaVersion, updatedAt, unlocks}` 최상위 3키 그대로 저장.
  - 병합 규칙: 기존 ID가 없으면 새 항목(`firstUnlockedAt=unlockedAt=지급 시각`), 있으면 **`firstUnlockedAt` 보존**·`isBetterMetric` 정책 유지(HP는 작을수록·나머지는 클수록)·개선일 때만 `metric`/`difficulty`/`run`/`unlockedAt` 갱신, 비개선 지급은 저장 없음(중복 항목 0). 여러 탭의 같은 ID 경쟁은 락 순서대로 최신 저장값과 비교하므로 **최종값이 최댓값(최솟값)으로 수렴**한다.
- **동기 반환 계약 유지 + 보류 큐**: `grantAchievement()` 는 지급을 `pendingOps`에 넣고 즉시 낙관 뷰 결과를 반환한다(전투 루프·결과 화면 지연 0). `drainLoop`가 1건 in-flight로 락 커밋. 실패 시 `ACHIEVEMENTS_RETRY_DELAYS_MS=[100,200,400,800,1600]`(총 5회, 소진 후 정지 — **무한 busy retry 0**), 자연 이벤트(`loadAchievements`·`storage`·`focus`·`pageshow`·`online`·`visibilitychange`)로 재시도. `loadAchievements()`·`getAchievement()`·`unlockedAchievements()` 는 최신 저장 뷰 위에 보류 큐를 다시 적용해 반환한다(반복 조회로 보류 데이터 소실 0).
- **Web Locks 미지원 환경만** 기존 동기 read-merge-write 폴백 유지(Node 테스트·구형 브라우저 — 기존 `achievements.test.ts` 51건 계약 그대로 통과).
- **서버 저장/DB 연동 추가 0** — localStorage 전용.

### 2-2. 백업 변경 vs 원본 저장 경합
- 락 안 커밋은 원본을 덮어쓰기 전에 항상 백업을 확보한다(실패/보존 시 `memory` 보류 → 원본 유지).
- 읽기 경로(`loadAchievements`)의 백업 보존은 승인된 CMD-024 계약(동기 안내 정확성·41건 테스트)을 유지하기 위해 동기로 남겼다. 이 경로가 쓰는 값은 항상 "아직 원본을 덮어쓰지 못한 보존 대상 원문" 그대로이며(원본이 이 원문인 동안에만 발생), 동시 쓰기가 일어나도 같은 값이고 **가치 있는 기존 백업은 보수적 판정으로 절대 덮지 않는다**. 브라우저 20라운드 경합(`A5`)에서 백업 원문 일치 20/20·원본 유실 0·미지 항목 회복 가능 확인.

---

## 3. P2 — 획득 조건·저장 상태 분리와 UI (`da8dcfb`)

### 3-1. 계약
- `GrantResult`: 기존 `granted`(이번 호출로 획득 **조건** 충족)·`improved`·`unlock` 유지 + **`saved`**(영구 저장 완료 여부)·**`saveState: 'saved' | 'pending' | 'memory'`**·`pendingSave`·`storage` 추가.
- `AchievementsFile`: `pendingSave`·`pendingReason('lock'|'storage')` 추가. `achievementSaveStateLabel(file)` — `'업적 저장 대기 중'` / `'업적을 이 탭에만 보관 중'` / 완료 시 `null`(영구 저장 전에는 완료 문구를 내지 않는다).
- `subscribeAchievements(listener)` — 커밋 완료·보류·다른 탭 저장 시 최신 뷰 알림. `storage`·`focus` 등 자연 이벤트로 재시도·재반영.
- 결과 화면(3개 보스 전투) — 기존 `히든 업적 · 이름` 아래에 저장 상태 한 줄(`hiddenSaveHint`)만 추가. 시작·재도전 시 초기화. 타이틀 — 히든 업적 목록 아래 저장 상태 한 줄 + `subscribeAchievements` 구독. 그 외 UI·연출·문구 변경 없음.

### 3-2. 실제 컴포넌트 브라우저 검증 (`browser/p2-ui.json`, env-less dist + 가상 rAF, 4모드 모두 `allPass=true`)
기어 나이트 불가능 전투에서 실제 컴포넌트 상태(회전기어 누적 660프레임=11000ms, 마지막 반격)로 승리 결과 화면을 열었다. 결과 화면 히든 업적 표시·저장 상태 문구·저장소를 함께 관측했다.

| 모드 | 확인 결과 |
|---|---|
| 타이틀 사전 노출·복원 | 미획득 상태에서 히든 업적 4개 이름 **노출 0**·힌트 없음. 저장된 업적 시드 후 새로고침 → `히든 업적 1/4 · 완벽한 톱니바퀴` 복원, 나머지 3개는 숨김 유지 |
| **정상(락 부여)** | 결과 화면 `히든 업적 · 완벽한 톱니바퀴` 표시 · 커밋 후 `업적 저장 대기 중` 문구 없음 · 저장값 `metric.value=11000`·`difficulty='impossible'`·`firstUnlockedAt` ISO 유효 · `타이틀로` 복귀 시 `히든 업적 1/4` 복원 |
| **락 보류(수동 지연)** | 즉시 `업적 저장 대기 중` 표시·localStorage 쓰기 0(완료 주장 0) → 락 해제 후 커밋·문구 사라짐 |
| **락 거부** | `업적 저장 대기 중` 유지·localStorage 쓰기 0·예외 0 |
| **용량 실패(저장소 쓰기 예외)** | `업적을 이 탭에만 보관 중` 표시·localStorage 쓰기 0 → 저장 가능 복구 후 재시도로 커밋·문구 사라짐 |
| 공통 | 페이지 오류 0 · `/rest/v1/**` 요청 0 |

- 정상 저장 후 재도전·타이틀 복귀·새로고침 시 실제 업적 복원은 `tests/achievements.test.ts` 51건(기존)·`tests/achievementIntegrity.test.ts` A·G·M과 위 브라우저로 확인.

---

## 4. P3 — 실제 독립 브라우저 페이지 4개 검증 (`browser/multitab.json`, `scripts/commonFixesCmd025AchievementMultiTab.mjs`)

같은 브라우저 컨텍스트의 **독립 페이지 4개**(페이지별 독립 모듈 인스턴스, 실제 `localStorage`·`navigator.locks`·`BroadcastChannel` 공유)를 배리어로 동시 출발시켰다. `Storage.prototype.setItem`·`navigator.locks.request` 래퍼로 **락 보유 중 쓰기(`held`) / 무락 쓰기(`unlocked`) / 락 중첩 요청 / 백업 쓰기**를 페이지별 계측했다. 운영 DB `/rest/v1/**` 차단·기록 0.

### 4-1. Web Locks 지원(정상) — 요구 라운드 전부

| # | 시나리오 | 라운드 | 결과 |
|---|---|---|---|
| A1 | 서로 다른 업적 4개 동시 지급 | **30** | **30/30 유실 0** · `achHeld 120 / achUnlocked 0` · 중첩 0 |
| A2 | 동일 업적 최고 지표 경쟁(11000~14000, 시드 10000) | **30** | **최댓값 14000 보존 30/30** · `firstUnlockedAt` 시드 보존 30/30 |
| A3 | 복수·반복 지급 혼합(같은 페이지 연속 개선·비개선 반복·HP 작을수록 개선 포함) | **20** | **20/20 중복 0·유실 0** · gear 15000·void 8000·hp 1(3은 비개선)·cycle12 534000 |
| A4 | 최초 획득 시각 경쟁(기존 T0 개선 경쟁 + 시드 없는 최초 지급 경쟁) | **10** | **10/10 계약 위반 0**(T0 보존·항목 1건·최초 시각 확정) |
| A5 | 백업 생성 vs 업적 지급 경합(미지 업적 포함 원문 + 1탭 로드 + 3탭 지급) | **20** | **20/20** 백업=원문 그대로·최종 4건·미지 원문 유실 0·무락 쓰기 0 |
| A6 | 백업 실패 후 보류·복구(모든 탭 백업 키 쓰기 실패 주입) | **10** | **10/10** 거짓 성공 안내 **0**·보류(memory·pendingSave)·원본 유지·복구 후 백업+병합 커밋 |
| A7 | 기존 기록 저장 vs 업적 지급 병행(기록 2탭·업적 2탭) | **10** | **10/10** 기록·업적 각각 정확 병합·교차 오염 0·`recUnlocked 0·achUnlocked 0`·중첩 0 |
| A8 | 락 대기 중 탭 종료/새로고침 경계 | 종료 5 + 새로고침 3 | **8/8** 대기 중 페이지 `close()`/`reload()` 후에도 기존 데이터 원문 손실 **0**·이후 다른 탭 정상 커밋·새로고침 후 복원 정상 |

### 4-2. 세 환경 분리
| 환경 | 결과 |
|---|---|
| **B1 지원하지만 락 요청 거부(`SecurityError`)** | 지급 반환 `pending·saved=false` · 락 요청 대기 중/후 **무락 쓰기 0**·원본 불변 · 보류 뷰(`pendingSave=true`·획득 조회 가능·라벨 `업적 저장 대기 중`) · 락 정상 복구 후 재시도로 **병합 커밋**(3건) |
| **B2 지원하지만 타임아웃(부여 안 됨, AbortSignal로만 종료)** | 1000ms 타임아웃 후에도 **무락 쓰기 0** · 대기 1.4초 동안 락 요청 **2회**(유한·폭주 없음) · 보류 뷰 정상 · 복구 후 커밋 |
| **C 미지원(`navigator.locks` 없음)** | 단일 페이지 지급은 기존 동기 폴백으로 **즉시 `saved`** 저장(기존 계약 유지) · 4페이지 동시 지급은 실측 5라운드 유지 건수 `[1,2,1,1,1]` — 기존 **best-effort 폴백 한계**(완전한 동시 저장 안전성을 주장하지 않으며 `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`과 같은 성격으로 별도 기록) |

---

## 5. P4 — CMD-024 백업 정책 보완 2건

### 5-1. `isBackupSubsumedByCurrent` 가치 판정 보수화 (`67f86e7` 기록·커밋 A 업적)
- 기존(CMD-024): 기록 수치가 같거나 좋으면 "정보 보존"으로 간주해 이전 백업을 교체할 수 있었다.
- 변경: **`deepContains(existing, current)` 깊이 포함** 판정으로 교체 —
  - 객체는 existing의 **모든 키**가 current에 있고 재귀 포함(추가 필드는허용), 배열은 같은 길이·원소별 포함, 원시값은 `Object.is` **동일**해야 한다. → 최고 수치가 더 좋아졌어도 내용이 다르면 **교체하지 않는다**.
  - `schemaVersion`이 없거나 다르면(미지원 스키마 포함) 교체 거부. 최상위 메타데이터는 `updatedAt`만 제외하고 모두 보존돼야 한다.
  - 이전 항목은 현재 원본의 **서로 다른 항목 하나**에 일대일로 포함돼야 한다(중복 항목 소실 시 교체 거부).
  - 파싱 불가(손상)·형식 불명·미지 항목·동일 ID 다른 내용·인식 항목의 미지원 추가 필드·최초 획득 시각 변경·원문 전용 추가 정보는 전부 **가치 있는 백업으로 유지(kept-existing, 쓰기 0·성공 안내 금지)**.
- 영구 회귀(업적 N1~N10·기록 O1~O7): 과거 지표가 더 좋은 백업·추가 필드·최초 시각 메타·최상위 추가 정보·상위 스키마·손상 원문·중복 소실·동일 ID 다른 미지 항목 → **전부 유지**, 내용 그대로 포함된 부분집합·현재 항목이 필드를 더 가진 경우만 교체. CMD-024 `tests/recordsBackupIntegrity.test.ts` 41건 계약(포함된 이전 백업 교체 포함) 그대로 유지.

### 5-2. 저장 보류 상태 처리 정교화
- 업적: `pendingOps` 보류 중 `storage`(localStorage 가능 여부)·`pendingSave/pendingReason`·뷰 storage('memory'=이 탭 메모리만)를 분리. 메모리 보관 중에는 `storage='memory'`·라벨 `업적을 이 탭에만 보관 중`·`saved=false`. 반복 조회·타 탭 storage 이벤트 후에도 보류 항목 유지, 안전해지면 최신 영구 목록과 ID별 병합, 자동 재시도 5회 소진 후 정지(새 지급·자연 이벤트로만 해제).
- 기록: 기존 보류 구조 검증·회귀 고정 — `tests/achievementIntegrity.test.ts` P1~P8(백업 실패로 원본 유지·보류 뷰 memory·pendingSave·반복 조회 8회 소실 0·복구 후 백업+병합·유한 재시도·무락 쓰기 0).
- CMD-024 테스트 41건 유지: `tests/recordsBackupIntegrity.test.ts` 는 **삭제·완화 0** — 비동기 커밋 계약에 맞춰 시나리오 2에 커밋 완료 대기(`waitFor`)를 추가하고(같은 단언 유지·오히려 새 업적 ID 커밋까지 확인), 시나리오 8 끝에 테스트용 `resetAchievementCache()` 로 보류 타이머만 정리했다. 41/41 반복 실행 안정.

---

## 6. P5 — 종합 품질 게이트 (`p5/gate.json`)

| # | 항목 | 결과 | 증거 |
|---|---|---|---|
| 1 | 수정 전 재현(Beta 6.4.0·CMD-024 양쪽) | PASS — 4건 유지 0/10 ×2 · 지표 유실 3/10·4/10 | `p0/ach-repro-before.json` |
| 2 | typecheck | PASS (exit 0) | `p5/logs/typecheck.log` |
| 3 | eslint | PASS — 0 errors · 기존 warning 1(`BossBattle.tsx:1255` `react-hooks/exhaustive-deps`, CMD-024와 동일·신규 경고 0) | `p5/logs/eslint.log` |
| 4 | 기존 단위 테스트 25스위트 6,091건 | **전부 통과** | `p5/logs/test-*.log` |
| 5 | 신규 영구 회귀 | **`achievement-integrity-cmd025` 121건 통과** → **26스위트 6,212건** | `p5/logs/test-achievement-integrity-cmd025.log` |
| 6 | 60Hz frame-pacer | **64/64** | `p5/logs/frame-pacer.log` |
| 7 | env-less Vite build | PASS — `index-CbRlQi0n.js` **283,513 B**(SHA-256 기록) · CMD-024 274,410 대비 **+9,103 B (+3.32%)** · `GearKnightBattle` 33,477 B·`BossBattle` 35,526 B·`VoidBattle` 49,308 B·`MirrorBattle` 54,151 B | `p5/gate.json` · `p5/logs/build.log` |
| 8 | 4보스 교차 회귀(실제 앱·가상 rAF) | PASS — 크로노·기어 나이트·보이드·미러 각 `bossTurn` 진입·타이틀 복귀·오류 0·DB 0 | `browser/cross-boss.json` |
| 9 | 미러 G1 정시 | **278/278 정시**·지연 0·누락 0·중복 0·V1/C1/M1 계약 유지 | `p5/g1-sfx.json` |
| 10 | 기록 Web Locks 유실 0 | PASS — `recordsWebLocks` **197건** · 다중 탭 기록 병행 10/10 유실 0·무락 쓰기 0 | `p5/logs/test-records-weblocks.log` · `browser/multitab.json` A7 |
| 11 | 업적 다중 탭·3환경 | PASS — §4 전 라운드(allPass) | `browser/multitab.json` |
| 12 | 업적 UI 저장 상태 | PASS — §3(p2-ui allPass) | `browser/p2-ui.json` |
| 13 | 음원 5트랙 SHA-256 불변 | PASS — public=dist: title `280d1dba…fc06` · chrono `244c7506…3f0f` · gearknight `26bad07e…9bc7` · void `649d5956…334a` · mirror `dac87311…08dd`(CMD-024 기준 동일) | `p5/gate.json` audio |
| 14 | 운영 DB 요청·쓰기 0 | PASS — 전 브라우저 시험 `/rest/v1/**` 요청 0·차단 | `browser/*.json` |
| 15 | 게임 엔진·Glitch/Root 불변 | PASS — `src/game`·`public` diff **0줄** · Glitch/Root 변경 파일 0·dist glitch 자산 0 · 변경 파일은 `package.json`·`src/lib/{achievements,bestRecords}.ts`·`src/components/{BossBattle,VoidBattle,GearKnightBattle,TitleScreen}.tsx`·`tests/*`·하네스·문서뿐 | `p5/gate.json` |

- JS 증가(+9,103 B)는 `achievements.ts` 락·보류 큐·병합 코드(+759/−48줄, 주석 제외 런타임 분량)와 3개 전투 화면·타이틀의 저장 상태 표시 최소 추가분이며, 용량을 위해 안전장치를 제거하지 않았다.
- 테스트 수 기준선 갱신: 기존 **25스위트 6,091건** → 신규 `achievement-integrity-cmd025` 121건 포함 **26스위트 6,212건**.

---

## 7. 경계·미검증

- **경계 준수**: `origin/main` push·머지·배포 0 · Beta 6.4.1 버전/패치노트 소스 반영 0(버전 `0.0.0` 유지) · 운영 DB 0 · 외부 서비스 설정 0 · force push 0 · 기존 worktree(CMD-021/022/023/024 등) 무수정 · `src/game`·`public` 0줄 · 저장 키·최상위 3키 형식 불변 · Glitch/Root 0 · 기록 락 계약·`bestRecords` 동작 불변(백업 판정만 보수화).
- **미검증 유지**: 사람 직접 플레이·청취 0 · Android/iOS 실기기 0 · Firefox/WebKit 0(Chromium 계열만 설치) · 하드웨어 GPU 0 · 물리 120/144Hz 0 · 실제 Supabase 0 · 10분 단일 자연 생존 미달.
- P3 브라우저 검증은 Chromium 1개 브라우저의 독립 페이지 4개(같은 오리진) 기준이며 다른 브라우저·프로세스 격리 차이는 미검증. Web Locks 미지원 환경은 기존 동기 폴백 계약만 검증했고 동시 저장 완전 안전성을 주장하지 않는다.
- 읽기 경로(`loadAchievements`)의 백업 보존 쓰기는 승인된 CMD-024 계약 유지를 위해 동기로 남겼다(§2-2 위험 분석·A5 20/20 실측). 락 안으로 완전 이관하는 것은 읽기 API 비동기화가 필요해 이번 CMD 범위 밖으로 두었다.

---

## 8. Beta 6.4.1 패치노트 초안 (5항, CMD-025 반영)

제목 「전투 효과음 및 기록·업적 저장 안정성 개선」 · 태그 `버그 수정` (버전 표기·배포 시각은 CMD-026 배포 시 확정, 소스 미반영)
1. 미러 검격 공격의 효과음이 실제 검격 발동 시점보다 늦게 재생되던 문제를 개선했습니다.
2. 알 수 없는 기록과 업적을 제외할 때 기존 원본 데이터를 보존하는 백업 정책을 개선하고, 이전 백업은 정보가 그대로 보존되는 경우에만 교체하도록 보수적으로 판단합니다.
3. 데이터 백업 실패 시 안내 문구가 실제 저장 결과와 일치하도록 개선했습니다.
4. 여러 탭에서 업적을 동시에 획득하거나 최고 지표를 갱신할 때 일부 업적이나 최고 지표가 유실되던 문제를 개선하고, 결과 화면에서 업적 저장 대기·완료·실패 상태를 정확히 구분해 표시합니다. → **CMD-025 검수 합격 후에만 확정** · 모든 브라우저에서 완전히 불가능하다는 표현 금지(Web Locks 미지원 환경은 기존 best-effort 폴백).
5. 기존 보스의 공격 패턴, 난이도, 판정 및 음원은 변경되지 않았습니다.

---

## 9. 검토 요청 (GPT)

1. **CMD-20261225-025 기술 검수 판정**(커밋 A `da8dcfb`·B `67f86e7`·C `6feea75`·D 문서, 게이트 15항): 업적 전용 Web Lock 직렬화·ID별 병합·저장 상태 분리·P3 30/30/20/10/20/10/10라운드·3환경·P4 백업 보수화·보류 상태 검증.
2. 읽기 경로 백업 보존 쓰기의 동기 유지(§2-2·§7)에 대한 계약 적합성 확인 — 락 안 완전 이관이 필요하면 별도 CMD 범위 제안 요청.
3. **`CMD-026` Beta 6.4.1 통합 최종 검증·배포 진행 여부**(현재 라이브 Beta 6.4.0 `f8c1fd3`, 롤백 기준 동일, 배포 직전 최신 정상 `origin/main` 재기록)와 패치노트 5항 확정.
4. **`docs/NEXT_UPDATE_PLAN_20261228.md` 초안 검수** 및 차기 로드맵(우선순위 ①~⑦) 승인·수정 지시.
5. 별도 후속 항목 처분: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`(Web Locks 미지원 기록 저장 안전성 타당성) · `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING` 상태 갱신.

## 10. GPT 검수 결과 (2026-12-28 11:4x KST · ChatGPT 스레드 `https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 37s 처리 · 원문 `docs/data/achievement-integrity-cmd025/gpt_review_cmd025.txt` · `docs/GPT_TO_PICKLE.md` 하단 기록)

- **최종 판정**: **CMD-20261225-025 기술 검수 합격 · `COMPLETED`**. 커밋 A `da8dcfb` 합격 · B `67f86e7` 합격 · C `6feea75` 합격 · D `5d4cf56` 합격(문서 보완). 업적 다중 탭 저장 직렬화 **채택** · 업적 저장 상태 UI **채택** · 백업 가치 판정 보수화 **채택** · 동기 백업 읽기 경로 **최종 보완 필요** · Beta 6.4.1 릴리스 **조건부 승인** · 신규 업데이트 계획서 **보완 후 확정**(보완 5건 반영 후 `APPROVED`).
- **다중 탭 검증 인정**: 총 138라운드(30/30/20/10/20/10/10 + 종료 5·새로고침 3) 정상·경계 결과 인정. 기록·업적 별도 배타 락 · 락 후 최신 원문 재읽기 · ID별 병합·중복 제거 · 높은/낮은 값 지표 규칙 · `firstUnlockedAt` 보존 · fail-closed · 1000ms 상한·제한 재시도 · 전투 루프 비정지 등 구현 판단 적절. Beta 6.4.0에서도 동일 결함 재현 → 기존 저장 구조의 결함이라는 원인 판정 승인. 저장 상태 UI(`saved`/`pending`/`memory`) · 거짓 안내 금지 · 미획득 히든 사전 노출 0 인정. CMD-026 추가 확인 2건: ① 탭을 닫기 전 아직 저장되지 않은 요청은 복원되지 않을 수 있다는 한계 안내 ② 타이틀·결과 화면 구독이 재도전·재입장마다 중복 등록되지 않는지.
- **동기 백업 읽기 경로 — CMD-026 P0 배포 직전 필수 게이트**: `loadAchievements()` 동기 반환 API는 유지하되, 읽기 과정의 백업 쓰기까지 동기로 둘 필요는 없다는 지적. old 원문 X 판정 후 백업 쓰기 사이에 다른 탭이 원문·백업 상태를 바꾸는 잠재적 실행 순서(실제 유실 확인된 신규 결함 아님). 권장: Web Locks 지원 환경에서 백업 생성·교체를 해당 저장소의 동일 락으로 보호(최신 원문·백업 재확인·중첩 방지·반복 조회 폭주 방지), `bestRecords.ts` 동기 읽기 백업 경로도 확인. 동등한 보호 장치 증거가 있으면 현행 유지 가능, 아니면 제한 범위 보완을 Beta 6.4.1 배포 전에 통과. `RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING` 추적 항목 등록(CMD-026 최종 경계 검증 대기).
- **P5·성능**: 게이트 15항 수용(시험 범위 합격, Web Locks 미지원 데이터 무결성 해결 의미 아님). 26스위트 6,212건 공식 기준선 갱신. 초기 JS +9,103 B(+3.32%)·Beta 6.4.0 대비 +13,556 B(+5.02%) 수용. CMD-026에서 타이틀 최초 조작 시각·저사양 모바일 초기 로딩·대기열 비었을 때 CPU/타이머 잔존·반복 조회 파싱/락 요청·4보스 재입장 비회귀 확인(용량 위해 안전장치 제거 금지).
- **패치노트 확정(PATCH)**: Beta 6.4.1 = `PATCH` · `버그 수정` · `Wrench` · 「전투 효과음 및 기록·업적 저장 안정성 개선」 · 기존 39개 유지·총 40항목. 확정 5항: ① 미러 검격 공격의 효과음이 실제 검격 발동 시점보다 늦게 재생되던 문제를 수정했습니다. ② 알 수 없는 기록과 업적의 원본 데이터를 보존하도록 백업 정책을 개선하고, 이전 백업에 포함된 정보가 보존되는 경우에만 백업을 교체하도록 했습니다. ③ 데이터 백업 또는 저장에 실패했을 때 실제 저장 상태에 맞는 안내가 표시되도록 개선했습니다. ④ Web Locks를 지원하는 브라우저에서 여러 탭의 업적 획득 및 최고 지표 갱신이 겹칠 때 일부 데이터가 유실되던 문제를 개선했습니다. 업적 저장 대기 및 저장 실패 상태도 확인할 수 있습니다. ⑤ 기존 보스의 공격 패턴, 난이도, 판정 및 음원은 변경되지 않았습니다.
- **신규 업데이트 계획서**: 차기 운영 계획서로 채택 — 보완 5건(① P1 표 MINOR→**PATCH**, "PATCH→MINOR 표기는 GPT 확정" 삭제 ② CMD-026 선행 게이트에 읽기 경로 동기 백업 경합 최종 검증 포함 ③ P2 범위에 업적 저장 안전성 포함·저장 구조 전면 변경은 별도 CMD 검수 후 ④ 작성 담당자 확인·정정 ⑤ 기술 완료와 콘텐츠 완료 구분 유지) 반영 후 `APPROVED`. 기존 마스터 계획서는 운영 규칙 문서로 유지하고 신규 계획서를 그 아래 실행 로드맵으로 연결.
- **추적 항목 갱신**: `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING` → **`FIXED_LOCAL — RELEASE_PENDING`**(Web Locks 지원 경로) · `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` 유지·후속 우선 작업 · **`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` 신규 등록**(4개 업적 동시 지급 5라운드 보존 `[1,2,1,1,1]` 명확히 기록) · `MIRROR_G1_SFX_TIMING_CHECK_PENDING` → `FIXED_LOCAL — RELEASE_PENDING` · **`RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING`** CMD-026 최종 경계 검증 대기 · 후속: Beta 6.4.1 배포 후 Web Locks 미지원 폴백을 하나의 분석 CMD로 묶어 IndexedDB 트랜잭션·단일 탭 쓰기 위임·브라우저 간 메시지 전달 등 비교(localStorage 락 리스·BroadcastChannel만으로 완전 배타 저장 가정 금지·성급한 전면 교체 금지).
- **다음 작업 `CMD-20261225-026` — Beta 6.4.1 통합 최종 검증·백업 경계 보완 및 자율 배포** (Tier 1 · 기준 라이브 Beta 6.4.0 `f8c1fd3` · 통합 후보 기준 `5d4cf56` 또는 검수 기록 포함 후속 HEAD · worktree `/workspace/BBS_beta_641_release_cmd026` · 브랜치 `tmp/beta-641-release-cmd026` · 필수 게이트 충족 시 자율 배포 허용): **P0 백업 동기 읽기 경로 최종 검증**(오래된 판정 후 백업 쓰기 경쟁·서로 다른 보존 대상 원문 경쟁·락 보유 중 조회·기존 백업 유지 중 신규 저장·락 거부/타임아웃·반복 조회/구독 폭주·실패 후 복구·상위 스키마 — 배리어로 경쟁 순서 의도 재현, 필요 시 최소 보완은 별도 커밋·계약 변경 시 push 전 GPT 추가 검수) → **P1 최종 후보 통합 확인**(CMD-024 A/B + CMD-025 A/B + P0 보완, 게임 엔진·공격·판정·난이도·렌더러·BGM·음원·페이서 불변) → **P2 릴리스 최종 검증**(typecheck 0·eslint 0 errors·6,212건+신규 경계·frame-pacer 64/64·G1 278/278·기록 197·업적 4페이지 다중 탭·백업 41·업적 121·4보스 회귀·음원 SHA·DB 0·Glitch/Root 0·빌드·타이틀 로딩) → **P3 자율 배포**(최신 origin/main·fast-forward·버전·패치노트·Actions success·Pages/Vercel 라이브 검증, fetch 403 우회/force push 금지) → **P4 양쪽 라이브 스모크**(버전·패치노트 0→1→재열기 누적 1·4보스·G1 SFX·업적 복원·저장 상태·다중 탭 업적 저장·기록/업적 보존·백업 안내·미러 BGM 59.35초·오류 0·DB 0·Glitch 0, 테스트 전용 컨텍스트·혼합 버전 경합 별도 기록). 결과물 `docs/RELEASE_PREP_BETA_6_4_1_20261228.md` · `docs/data/beta-641/{release,live,live/vercel}/`.
- **최종 지시**: "이번 사이클에서는 검수 결과와 CMD-026 지시를 기록·보고만 한다. 다음 사이클에서 Beta 6.4.1 최종 릴리스 작업을 시작한다." — **CMD-026은 기록·보고만 하고 착수하지 않는다.**
