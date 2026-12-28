# 미러 검격 효과음 및 기록·업적 백업 무결성 수정 — CMD-20261225-024 (2026-12-28)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작업 유형: **로컬 수정·회귀 검증 전용** (`origin/main` push·머지·라이브 배포 0 · 운영 DB 요청·쓰기 0 · Glitch/Root 변경 0 · 음원 5트랙 SHA 불변 · 기존 worktree 무수정)
- 기준 라이브: **Beta 6.4.0 `f8c1fd3`** · 기준 `origin/main`(로컬) **`3e743f0`** — `git fetch origin` 첫 시도 403 → 재시도 1회 성공(2026-12-28 10:08 KST), `origin/main = 3e743f0` 변동 0 확인.
- worktree `/workspace/BBS_common_fixes_cmd024` · 브랜치 `tmp/common-fixes-cmd024` (`3e743f0` 기준, `node_modules`는 기존 worktree 심볼릭 링크)
- 커밋(로컬 전용):
  - **A `7c48dd0`** — `fix(mirror)`: `MirrorBattle.tsx` 발사음 경로 + `tests/mirrorSfxTiming.test.ts` 37건 + `package.json`(`test:mirror-sfx-timing`)
  - **B `09345b6`** — `fix(records)`: `bestRecords.ts`·`achievements.ts` 백업 무결성 + `tests/recordsBackupIntegrity.test.ts` 41건 + `package.json`(`test:records-backup-cmd024`)
  - **C `8bb86a8`** — 하네스 5개 + 원자료 `docs/data/common-fixes-cmd024/` (게임 코드 0줄)
  - **D** — 이 보고서 문서 커밋(뒤이어 기록)
  - **E** — ChatGPT 기술 검수 판정·다음 CMD 기록 (`docs/GPT_TO_PICKLE.md` 하단 · `docs/data/common-fixes-cmd024/gpt_review_cmd024.txt` · 이 문서 §10)
- 작업 원문: `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`, CMD-023 GPT 검수 원문(읽기 전용 `/workspace/BBS_cross_boss_qa_cmd023/docs/data/cross-boss-qa-cmd023/gpt_review_cmd023.txt`), `CMD-20261225-024` P0~P5·합격 기준 8항·계약 9항·검증 11항·게이트 15항.

## 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0 수정 전 재현 고정** | G1 76유닛·278활성 중 **정시 76·지연 202(18f/33f)** 재현(CMD-023과 동일) · 기록/업적 백업 체크 **22/41**(19건 실패 = 결함 재현) · CMD-023 worktree/원자료/하네스 해시 보존 확인 | `p0/g1-sfx-before.json` · `p0/records-backup-before.json` · `p0/preserved.json` |
| **P1 미러 G1 SFX (`7c48dd0`)** | 45프로그램·G1 **278/278 정시**·지연 0·누락 0·종료 후 0·중복 0 · V1 68활성→34이벤트(동일 시작 중복 0) · C1 90/90 · M1 94/94 · 쿨다운 억제 분리(원시 496, 억제 4→3) · 실제 컴포넌트 브라우저(가상 rAF) 일시정지/복귀·히트스톱·재도전 초기화·M1 2차 활성 모두 정시 | `p1/g1-sfx-after.json` · `browser/mirror-sfx-browser.json` · `tests/mirrorSfxTiming.test.ts` 37건 |
| **P2 백업 무결성 (`09345b6`)** | 원본 raw 그대로 `.backup` 보존 · 가치 있는 이전 백업 유지 · 반복 로드 무복제(쓰기 1회) · 백업 실패/보존 시 성공 안내 금지 + 원본 조용히 덮어쓰기 차단(복구 후 저장) · 손상 업적 JSON 백업 실패 안내 수정 · 상위 스키마 읽기 전용 유지 · 검증 11항 **41/41 PASS** | `p2/records-backup-after.json` · `tests/recordsBackupIntegrity.test.ts` 41건 |
| **P3 실제 4페이지 다중 탭** | 기록 Web Locks: 3/3 라운드 유실 0·무락 쓰기 0(유지 쓰기 24) · 백업 vs 저장 경합: 5/5 라운드 원본 백업·기록 정상·무락 쓰기 0 · **신규 확정 결함: 업적 동시 지급 유실 10/10 라운드(4건 중 1~2건만 유지)·동일 지표 최댓값 유실 4/10 → 별도 수정 범위로 보고(이번 CMD 미수정)** · Web Locks 미지원 기록 폴백은 5/5 라운드 경합 유실(기존 best-effort 폴백 계약 범위, 기록) | `browser/multitab.json` |
| **P4 커밋 분리** | A(미러 SFX + 테스트 37) / B(백업 무결성 + 테스트 41) / C(하네스·원자료) / D(문서) / E(검수 기록) 분리 | `git log 3e743f0..HEAD` |
| **P5 종합 게이트 15항** | **15/15 PASS**(제5항은 GPT 정정으로 적용 범위 한정 — §6·§10) — typecheck 0 · eslint 0 errors(기존 warning 1) · **25스위트 6,091건**(기존 23스위트 6,013 + 신규 78) · frame-pacer 64/64 · env-less build 성공 `index-BtkKwAWR.js` 274,410 B · 4보스 교차 회귀 PASS · 음원 5트랙 SHA 불변 · DB 0 · 게임 엔진 diff 0 · Glitch/Root 0 | `p5/gate.json` · `p5/logs/` |
| **GPT 기술 검수** | **CMD-024 합격·COMPLETED** · 커밋 A 채택 확정 · B 조건부 채택 · P3 업적 다중 탭 유실 `P1_DATA_INTEGRITY` 확정 · **Beta 6.4.1 배포 보류** · 다음 작업 **CMD-20261225-025** `READY_FOR_NEXT_CYCLE`(기록만, 착수 안 함) | §10 · `docs/data/common-fixes-cmd024/gpt_review_cmd024.txt` · `docs/GPT_TO_PICKLE.md` |

---

## 1. P0 — 수정 전 결함 재현 고정

### 1-1. CMD-023 증거 보존
`p0/preserved.json` — `/workspace/BBS_cross_boss_qa_cmd023` (`tmp/cross-boss-qa-cmd023` @`e5c0948`, `git status --porcelain` 공백)의 보고서 `CROSS_BOSS_SYSTEM_QA_CMD023_20261228.md`(38,630 B, SHA-256 `2e580824…f309`), `gpt_review_cmd023.txt`(16,236 B, `e760182b…646b`), `p4/g1-sfx.json`(`05e4c491…4063`), `p3/records.json`(`ae48540f…5a14`), 하네스 4종 해시를 그대로 기록했다. CMD-023 worktree·브랜치·원자료는 수정하지 않았다.

### 1-2. G1 SFX 수정 전 재현 (`scripts/commonFixesCmd024G1Sfx.ts --legacy`)
`p0/g1-sfx-before.json` — 45프로그램(정규 16 + 폭주 1 + 무한 20 + 연습 8), CMD-023의 `mirrorActivationIndex(unit, clock)` 첫-활성 인덱스 루프를 동일하게 재현.

| 패턴 | 유닛 | 활성 | 시작 이벤트 | 정시 | 지연 | 누락 | 종료 후 | 중복 | 최대 지연 |
|---|---|---|---|---|---|---|---|---|---|
| **G1** | 76 | 278 | 278 | **76** | **202** | 0 | 0 | 0 | 33f |
| V1 | 34 | 68 | 34(동일 시작 2활성→1사건) | 34 | 0 | 0 | 0 | 0 | 0 |
| C1 | 90 | 90 | 90 | 90 | 0 | 0 | 0 | 0 | 0 |
| M1 | 49 | 94 | 94 | 94 | 0 | 0 | 0 | 0 | 0 |

쿨다운(60fps 환산) 원시 호출 496·억제 4(normal-4·hard-3·impossible-2·impossible-3). CMD-023과 수치 완전 일치.

### 1-3. 기록·업적 백업 수정 전 재현 (`scripts/commonFixesCmd024RecordsBackup.mjs --phase=before`)
`p0/records-backup-before.json` — 41검사 중 **22 통과·19 실패**. 수정 전(3e743f0 소스) 확인된 결함:
- 미지 기록 1건·미지 업적 1건·여러 미지 항목: 안내는 「원본은 백업에 보관」이지만 **`.backup` 키 미생성**(`backupEqualsRaw` undefined), 반복 로드 백업 쓰기 **0**.
- 기존 가치 있는 백업이 있는 상태에서도 성공 안내 반환, 다음 정상 저장 시 **미지 항목 포함 원본이 조용히 덮어써짐**(원본 유실).
- 백업 저장 실패(정상 JSON+미지 기록 / 손상 업적 JSON): **성공 안내 반환** + 다음 저장이 원본을 덮어씀. 손상 업적 JSON 백업 실패 안내 불일치(GPT 추가 발견) 재현.
- 기존 업적·기록 정상 저장·손상 복구·상위 스키마 읽기 전용·락 계약은 수정 전에도 통과(기준선).

---

## 2. P1 — 미러 발사음 경로 수정 (`7c48dd0`)

### 2-1. 변경 내용 (`src/components/MirrorBattle.tsx` 발사음 경로만 +32/−6)
- 모듈 함수 `mirrorFireEventKey(unit: MirrorUnit, clock: number): number` 추가:
  - 각 활성 구간(`activation`)의 **시작 프레임 `start === clock`** 에만 이벤트 키 `uid*10 + 첫 인덱스` 반환(활성 유지 전체가 아님).
  - 같은 유닛에서 같은 `start` 를 공유하는 활성(예: V1 폭발탄·파편)은 **첫 인덱스 하나만** 사건으로 인정 → 1회 호출.
- 발사음 루프: `mirrorActivationIndex(unit, s.clock)` 첫-활성 인덱스 방식 제거 → `const key = mirrorFireEventKey(unit, s.clock)` 로 교체. `s.fired` Set으로 이벤트별 1회 보장. `unit.entity === 'body'` → `sfx.mirrorFire()`, 그 외 → `sfx.mirrorFireClone()` (본체·분신 구분 유지).
- `mirrorActivationIndex` import 제거(다른 사용처 0).
- 루프는 기존처럼 `current.overlay === 'bossTurn' && !frozen` 안에서만 실행 → **일시정지·히트스톱(clock 정지) 중 중복 0**. `s.fired` 초기화는 기존 3경로(`openAttackWindow`=단계 전환·연속 사이클·startBattle·연습 패턴 재시작, `resetGame`=재도전)를 그대로 유지.
- 변경 없음: `mirrorBoss.ts`·판정(`mirrorHitTest`)·시간표·렌더러(`mirrorRender.ts`)·피해량·`sound.ts` 쿨다운/음량/음원·저장 형식.

### 2-2. 패턴별 SFX 호출 계약 결과 (`p1/g1-sfx-after.json`, 45프로그램)
| 패턴 | 계약 | 결과 |
|---|---|---|
| **G1** | 각 검격 띠 활성 시작 시 각각 1회 | **278/278 정시 · 지연 0(기존 202 제거) · 누락 0 · 종료 후 0 · 중복 0** (76유닛, 본체/분신 구분 유지) |
| **V1** | 폭발탄·파편 동시 활성은 폭발음 1회 | 34유닛·68활성 → **34 이벤트 각 시작 프레임 1회**, 동일 시작 중복 0, 인덱스 1 키 호출 0 |
| **C1** | 탄환 웨이브 활성 시작 1회 | 90/90 정시 (계약 유지) |
| **M1** | 1차·2차 활성 시작 각 1회 | 94/94 정시 (계약 유지) |
| 공통 | 쿨다운 유지·억제/지연/누락 분리 | 원시 호출 496 불변 · 쿨다운 억제 **3**(normal-4 1·impossible-2 2, 90ms/120ms 쿨다운에 의한 의도적 억제) — 지연·누락과 분리 집계. 억제 4→3은 G1 호출 시점이 실제 시작 프레임으로 정상화되며 우연한 충돌 1건이 사라진 것 |
| 합격 8항 | 전부 | `contracts` 11/11 true · `allPass=true` |
| 불변 | 프로그램 내용 | 수정 전후 45프로그램 digest **전부 동일** (`programDigests` 45/45 일치) |

### 2-3. 실제 컴포넌트 브라우저(가상 rAF) 검증 (`browser/mirror-sfx-browser.json`)
env-less dist(`index-BtkKwAWR.js`·`MirrorBattle-DLa6cZcT.js`)를 로컬 서버로 제공하고 가상 rAF·가상 AudioContext로 실제 `MirrorBattle` 컴포넌트를 실행. React fiber의 sceneRef `fired` Set 추가 프레임을 프로그램의 활성 시작 이벤트와 대조했고, 가상 AudioContext의 노이즈 버스트(발사음 `noiseBurst`) 시각도 함께 관측했다.

| 시험 | 결과 |
|---|---|
| G1 보통 2단계 전체 창(450f) | 기대 18이벤트 **18/18 정시**·지연 0·누락 0·종료 후 0·중복 0·추가 키 0 · 노이즈 시작 28회(18회 호출, 분신 에코 포함)·AudioContext 1개 |
| 일시정지/복귀(clock 40에서 탭 숨김 → 20프레임 정지 → 「계속하기」 클릭) | 정지 중 overlay=`paused`·clock 40 불변·fired 1 불변 → 복귀 후 overlay=`bossTurn`·clock 40 유지 · **18/18 정시·중복 0** |
| 히트스톱(clock 45에서 freeze=6) | 3프레임 관측 동안 clock 45 불변·추가 0 → 이후 **18/18 정시** |
| C1 1단계 | 5유닛 **5/5 정시**, 노이즈 호출 5 |
| V1 3단계 | 2유닛·4활성 → **3이벤트 3/3 정시**, 중복·오류 유닛 0, 인덱스 1 키 호출 0 |
| M1 보통 4단계 / 어려움 4단계(2차 활성 `[72,118]`) | 보통 10/10 정시 · 어려움 **13/13 정시**, M1 2차 활성 유닛 1 |
| 재도전(fired 초기화 후 2단계 재진입) | **18/18 정시** 재발사(이전 fired 잔존 0) |
| 페이지/가상 오류·DB 요청 | 0 · 0 |

---

## 3. P2 — 기록·업적 원본 백업 무결성 (`09345b6`)

### 3-1. 변경 내용 (`src/lib/bestRecords.ts` +188/−?, `src/lib/achievements.ts` +141/−? — 두 파일만)
- `parseFile` 을 `{ file, dropped }` 로 분리: 미지 항목 안내 문구는 호출자가 **백업 결과를 확인한 뒤** 결정.
- 공통 백업 정책(두 모듈 동일 구현, 각 파일 내부):
  - `ensureRecordsBackup` / `ensureAchievementBackup(storage, raw)`: 필터링·재직렬화 전 **원문 raw 그대로** `.backup` 키에 저장 시도.
    - 기존 백업 있음 & **동일 원본** → 쓰기 없이 `present`.
    - 기존 백업 있고 다름 → `isBackupSubsumedByCurrent` 로 **가치 판정**: 파싱 불가(손상)·형식 불명·현재 원본에 없는 항목(미지 항목 포함)이 하나라도 있으면 **가치 있는 백업으로 유지(`kept-existing`, 덮어쓰기 0)**. 현재 원본이 이전 백업의 모든 항목을 포함/상회하면 교체 허용(`saved`).
    - 쓰기 예외 → `failed`.
- 안내문 분기(성공 여부 정확):
  - 성공(`saved`/`present`): 기존 문구 유지 — `알 수 없는 기록 N건을 제외했습니다(원본은 백업에 보관).` / `기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.` (업적 동일).
  - `kept-existing`: `… 이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.` (성공 주장 금지)
  - `failed`: `… 원본 백업에 실패했습니다.` / `기록을 읽지 못했습니다. 원본 백업에도 실패했습니다.`
  - **손상 업적 JSON 백업 실패 시 성공 안내를 반환하던 버그 수정**(실패/이전 백업 보존 분기).
- **원본 유실 방지(조용한 덮어쓰기 차단)**:
  - `commitBatchInner`(Web Locks 락 안)과 `persist`(Web Locks 미지원 동기 폴백): 저장 전 현재 원문을 다시 확인해 손상 JSON이거나 `dropped>0` 인데 백업을 확보하지 못했으면(실패·`kept-existing`) **최고 기록 키를 덮어쓰지 않고** 메모리 보류(`memory`, pending 사유 storage)로 돌려 재시도한다. 백업이 확보되면(기존 백업 제거·용량 확보 등) 다음 backoff 재시도에서 백업 저장 + 정상 커밋.
  - 업적 `persist`도 동일 차단(손상·미지 업적 원본 보존).
- 유지: Web Locks 이름·배타 락·lock 안 쓰기·backoff 상한·상위 schemaVersion 읽기 전용(백업·쓰기 0)·저장 JSON 최상위 3키(`schemaVersion,updatedAt,records`/`unlocks`)·정상 최고 기록/업적 값·DB 무접촉.

### 3-2. 계약 9항 대응
| 계약 | 구현·증거 |
|---|---|
| 원문을 필터링·재직렬화 전 그대로 보존 | `ensure*Backup(storage, raw)` 가 raw 문자열 그대로 setItem — A2/B2/C2/C4/F1/F2 |
| 기존 `.backup` 활용·가치 있는 이전 백업 무조건 덮어쓰지 않음 | `kept-existing` 분기 + `isBackupSubsumedByCurrent` — E1~E4, E5/E6(포함된 이전 백업만 교체) |
| 동일 원본 반복 백업 금지 | `existing === raw → present` — D1/D3(6회 로드 백업 쓰기 1회) |
| 백업 성공 여부 안내 정확 분기 | `recordsDroppedNotice`/`recordsCorruptNotice`·`achievement*Notice` — A1/B1/C1/C3/E3/F1~F4/G1/G6 |
| 백업 실패 시 미지 항목 원본 조용히 덮어쓰지 않음 | commit/persist 차단 — E4·G2·G7 (원본 그대로 유지, 복구 후 G3/G4) |
| Web Locks 기록 쓰기 계약 우회 금지 | 변경 없음: 락 안 커밋만 최고 기록 키 쓰기 — A6·G5 `lockWritesWithoutLock=0`, 기존 recordsWebLocks 197건 |
| 정상 최고 기록·획득 업적 불변 | A4/B4/C2/C4·existing tests records 89·achievements 51 |
| 상위 스키마 읽기 전용 계약 유지 | H1/H2 — readOnly true, 백업 0, 원문 불변, 기록 거부 |
| 저장 형식·운영 DB 불변 | main 파일 최상위 3키 그대로(기존 테스트 `저장 파일 최상위 키는 기존 3개 그대로` 통과), DB 요청 0 |

### 3-3. 검증 11항 결과 (`p2/records-backup-after.json` **41/41 PASS**, 수정 전 22/41)
| # | 검증 항목 | 결과(증거) |
|---|---|---|
| 1 | 미지 기록 1건 포함 | 안내 정확·원본 raw 그대로 `.backup`·정상 기록 1건 유지 (A1~A3) |
| 2 | 미지 업적 포함 | 안내 정확·원본 백업·정상 업적 1건 유지 (B1~B3) |
| 3 | 여러 미지 항목 | 기록 3건/업적 2건 **제외 개수 안내 정확**·원본 백업 (C1~C4) |
| 4 | 이후 정상 저장 | 미지 기록/업적 원문 **백업 유지(복구 가능)**, 새 기록 2건 저장 (A4·A5·B4·B5) |
| 5 | 동일 데이터 반복 로드 | 6회 로드 백업 쓰기 **1회**·추가 쓰기 0 (D1~D3) |
| 6 | 기존 백업 존재 | 가치 있는 이전 백업 보존(쓰기 0·새 원본 미보관 안내·원본 덮어쓰기 차단 E1~E4) / 현재 원본에 포함된 이전 백업은 교체(E5·E6) |
| 7 | 손상 JSON | 기록·업적 기존 복구 계약 유지(F1·F2) + **손상 업적 백업 실패 안내 정확**(F3) + 기록 동일(F4) |
| 8 | 백업 저장 실패 | 성공 안내 금지·원본 조용히 덮어쓰기 차단(기록 G1·G2·G7, 업적 G6·G7) · 백업 복구 후 백업 저장+새 기록 커밋(G3·G4) |
| 9 | 상위 스키마 버전 | 읽기 전용·백업 0·원문 불변·기록 거부 (H1·H2) |
| 10 | 다중 탭 기록 경합 | 노드 4탭 모의 8제출 유실 0·무락 쓰기 0 + **실제 브라우저 독립 4페이지 3/3 라운드 유실 0·무락 쓰기 0**(P3) |
| 11 | 저장 불가 환경 | 예외 0·유한 재시도(primary 6회·backup 6회 이하, 무한 재시도 0)·원본 유지(I1~I3) · localStorage 없음 예외 0·memory(I4) |

---

## 4. P3 — 실제 독립 브라우저 페이지 4개 다중 탭 경합 (`browser/multitab.json`)

같은 브라우저 컨텍스트의 **독립 페이지 4개**(각자 페이지 번들의 독립 모듈 인스턴스, 실제 `localStorage`·`navigator.locks`·`BroadcastChannel` 공유). BroadcastChannel 배리어로 4페이지를 동시에 출발시켰다. `Storage.prototype.setItem`·`navigator.locks.request` 래퍼로 락 보유 중 쓰기/무락 쓰기를 페이지별로 계측.

| 시나리오 | 결과 | 판정 |
|---|---|---|
| **1. Web Locks 지원 — 기록 동시 8제출** (4페이지×2, 3라운드) | 3/3 라운드 최종 `chrono:15000·gearknight:25000·void:55000·mirror:60000`(키별 최댓값) 유지·기록 4건·pending 해소 · 락 요청/콜백 8/8(라운드), **락 안 쓰기 8·무락 쓰기 0**(3라운드 합계 held 24/unlocked 0) · 백업 쓰기 0 | **PASS** |
| **2. Web Locks 미지원 — 기존 동기 폴백** (4페이지 동시 8제출, 5라운드) | 5/5 라운드에서 경합 유실 발생(예: `chrono:10000·gearknight:20000` 유지, `void:55000·mirror:45000`만 반영 등 2~4키 유실). 모든 페이지 `navigator.locks` 없음 확인 · 쓰기는 전부 동기 폴백 경로 | 기존 폴백 계약(best-effort, 동시 탭 경합 범위 밖)의 알려진 한계 — **이번 CMD의 수정 범위 아님, 기록만** |
| **3. 업적 동시 지급 — 서로 다른 업적 4개** (4페이지, 10라운드) | **4건 모두 유지 0/10 라운드**, 유실 10/10. 최종 유지 1건(7회)·2건(3회). 업적 쓰기는 Web Locks 밖(무락) | **신규 확정 결함 `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING` → CONFIRMED** — 별도 수정 범위로 보고(아래 4-1) |
| **4. 동일 업적 지표 동시 갱신** (같은 id, 값 11k~14k, 10라운드) | 최댓값 14,000 보존 **6/10 라운드**, 유실 4/10(11k·12k·13k 저장 — 더 낮은 값이 최댓값을 덮음) | 위 결함과 동일 원인(무락 read-modify-write 경합) |
| **5. 백업 생성 vs 일반 기록 저장 경합** (4페이지: 1페이지 로드 + 3페이지 제출, 5라운드) | 5/5 라운드: `.backup` = 원본 미지 항목 raw 그대로 · 최종 기록 `chrono:10000`+`gearknight:33000`+`void:44000`+`mirror:55000` · 락 안 쓰기 3·**무락 쓰기 0** · pending 해소 | **PASS** |

### 4-1. P3 신규 결함 판단과 처리
- **원인**: `achievements.ts` 의 `grantAchievement()` → `loadAchievements()`(localStorage 읽기) → `persist()`(쓰기) 가 기록 모듈과 달리 **Web Locks 직렬화 경로가 없다**. 독립 페이지 4개가 동시에 읽고 쓰면 마지막 쓰기가 나머지 페이지의 획득/개선을 덮어쓴다(10/10 라운드 유실, 지표 최댓값도 4/10 유실).
- **이번 CMD에서 수정하지 않은 이유**: GPT 지시 — “실제 `grantAchievement()`에는 기록 모듈과 같은 형태의 Web Locks 직렬화 경로가 확인되지 않았다 … `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING`으로 등록하고 실제 독립 페이지로 경계 검증 … 문제가 재현될 경우 원인과 원자료를 별도로 제출한다. **기존 기록 저장 구조 전체를 임의로 재설계하지 않는다**.” `grantAchievement()`는 동기 반환 계약(결과 화면 즉시 표시)이라 Web Locks(promise) 직렬화를 넣으려면 pending 큐·UI 상태 계약 변경이 필요해 P2 허용 범위(백업 무결성만)를 넘는다. 따라서 **미수정·증거 제출·별도 수정 CMD 제안**으로 처리했다.
- 제안(별도 수정 범위): `bestRecords`와 같은 이름/패턴의 Web Locks 직렬화(읽기→최신 재파싱→병합→쓰기, pendingOps·제한 backoff)를 업적 저장에 적용하거나, 최소안으로 `persist` 직전 재읽기+병합(완전 해소는 아님). 설계·계약은 GPT 판정 후 확정한다.
- 기록 Web Locks 미지원 폴백의 경합 유실도 같은 성격(기존 문서화된 best-effort 폴백)으로, 새 결함으로 분류하지 않고 실측만 보고한다.

---

## 5. P4 — 커밋·영구 회귀 테스트 분리

| 커밋 | 내용 | 파일 |
|---|---|---|
| A `7c48dd0` | 미러 G1 SFX 수정 + 전용 영구 회귀 37건 | `src/components/MirrorBattle.tsx` · `tests/mirrorSfxTiming.test.ts` · `package.json`(`test:mirror-sfx-timing`) |
| B `09345b6` | 기록·업적 백업 무결성 수정 + 전용 영구 회귀 41건 | `src/lib/bestRecords.ts` · `src/lib/achievements.ts` · `tests/recordsBackupIntegrity.test.ts` · `package.json`(`test:records-backup-cmd024`) |
| C `8bb86a8` | 하네스 5개 + 원자료(`docs/data/common-fixes-cmd024/`) | `scripts/commonFixesCmd024{G1Sfx.ts,RecordsEntry.ts,RecordsBackup.mjs,Browser.mjs,MultiTab.mjs}` |
| D | 이 보고서 | `docs/COMMON_SYSTEM_FIXES_CMD024_20261228.md` |
| E | GPT 검수 판정·다음 CMD 기록(검수 후) | `docs/GPT_TO_PICKLE.md` 하단 · 이 문서 §10 |

- `package.json` 변경은 **테스트 스크립트 2개 추가 + `test` 체인에 2개 추가뿐**(버전 `0.0.0`·의존성 불변). `src/` 변경은 위 3파일뿐 — `src/game/*`·다른 보스·`public/*` 0줄.
- 영구 회귀 테스트는 기존 테스트 소스를 수정하지 않고 신규 파일로만 추가했다. `test:mirror-sfx-timing` 은 `MirrorBattle.tsx` 소스에서 `mirrorFireEventKey` 를 추출·평가하고 루프 호출까지 확인하며, `test:records-backup-cmd024` 는 탭 번들을 복사·동적 import해 독립 모듈 상태로 검증 11항을 실행한다.

---

## 6. P5 — 종합 품질 게이트 15항 (`p5/gate.json`)

| # | 항목 | 결과 | 증거 |
|---|---|---|---|
| 1 | 수정 전 재현 결과 확보 | PASS — G1 76/278·202 지연, 백업 체크 22/41·19 실패 | `p0/g1-sfx-before.json` · `p0/records-backup-before.json` · `p0/preserved.json` |
| 2 | G1 278/278 정시 호출 | PASS — 278/278·지연 0 (브라우저 실제 컴포넌트도 18/18 등 전부 정시) | `p1/g1-sfx-after.json` · `browser/mirror-sfx-browser.json` |
| 3 | V1 중복 발사음 0 | PASS — 68활성→34이벤트, 동일 시작 중복 0 | `p1/g1-sfx-after.json` · 브라우저 V1 3/3 |
| 4 | 원본 백업·실패 시 안내 정확 | PASS — 검증 41/41 | `p2/records-backup-after.json` |
| 5 | 기존 백업·개인 기록·업적 유실 0 **(GPT 정정: 적용 범위 한정)** | **CMD-024 지정 수정 범위 한정 PASS** — records 89·recordsWebLocks 197·achievements 51 통과 · 4페이지 기록 Web Locks 3/3 유실 0·무락 쓰기 0 · 백업 경합 5/5. **단, 실제 업적 다중 탭 동시 지급 유실 10/10·동일 지표 최댓값 유실 4/10, Web Locks 미지원 기록 폴백 유실 5/5 확인 → 별도 후속 결함 등록·통합 릴리스 승인 보류**(§4·§10) | `p5/logs/` · `browser/multitab.json` |
| 6 | `typecheck` | PASS (exit 0) | `p5/logs/typecheck.log` |
| 7 | `eslint` 신규 오류·경고 0 | PASS — 0 errors, 기존 warning 1(`BossBattle.tsx:1237`, 무관) | `p5/logs/eslint.log` |
| 8 | 기존 23스위트 6,013건 + 추가 영구 회귀 전부 통과 | PASS — **25스위트 6,091건** (기존 23스위트 6,013 + 신규 78) | `p5/gate.json` suites · `p5/logs/test-*.log` |
| 9 | `frame-pacer` 64/64 | PASS | `p5/logs/frame-pacer.log` |
| 10 | `vite build` 성공 | PASS — env-less `index-BtkKwAWR.js` **274,410 B** SHA-256 `8253b114e429a69e…06d2` · `MirrorBattle-DLa6cZcT.js` 54,156 B · CSS 38,042 B | `p5/logs/build.log` · `p5/gate.json` |
| 11 | 4보스 교차 회귀 정상 | PASS — 크로노·기어 나이트·보이드·미러 각각 전투 진입·60f 진행·타이틀 복귀, 오류 0·DB 0 | `browser/mirror-sfx-browser.json` cross |
| 12 | 음원 5트랙 SHA-256 불변 | PASS — public=dist: title `280d1dba…fc06` · chrono `244c7506…3f0f` · gearknight `26bad07e…9bc7` · void `649d5956…334a` · mirror `dac87311…08dd` (CMD-023 기준과 동일) | `p5/gate.json` audio |
| 13 | 운영 DB 요청·쓰기 0 | PASS — 브라우저 전 시험 `/rest/v1/**` 요청 0·차단, env-less Supabase null | `browser/*.json` · `p5/gate.json` |
| 14 | 공격 밸런스·판정 불변 | PASS — `src/game`·`public` diff 0줄 · 45프로그램 digest 전후 동일 | `p5/gate.json` |
| 15 | Glitch·Root 변경 0 | PASS — dist glitch 파일 0·변경 파일 목록에 glitch/root 0 | `p5/gate.json` |

- 테스트 기준선: 기존 23스위트 **6,013건**(nickname 76·auth 67·chrono 404·achievements 51·void 545·void-fade 37·gear 81·playtest 91·gear-twin-room 1,398·gear-endless 205·gear-endless-812 485·void-dodge 51·void-endless 104·mirror 984·mirror-generator 255·mirror-render 56·mirror-battle 122·mirror-rampage 31·sound 139·records 89·records-weblocks 197·mirror-edge 490·gear-balance-640 55) + 신규 **mirror-sfx-timing 37·records-backup-cmd024 41** = **6,091건**. `mirror-generator` 는 단독 실행 약 203초 소요(통과).
- env-less 초기 JS 크기: 269,957 → **274,410 B(+4,453 B)** — `bestRecords.ts`·`achievements.ts` 백업 정책 코드(주석 제외 런타임 분량) 증가분이며 다른 원인 없음(src diff 3파일뿐). `MirrorBattle` 청크 53,981 → 54,156 B(+175 B).

---

## 7. 경계·미검증

- **경계 준수**: `origin/main` push/머지/배포 0 · Beta 6.4.1 버전 표기/패치노트 반영 0 · 운영 DB 0 · 외부 서비스 설정 0 · force push 0 · 기존 worktree(CMD-021/022/023 등) 수정 0 · `src/game/mirrorBoss.ts`·판정·시간표·렌더러·`sound.ts`·음원·저장 형식 0줄.
- **미검증(USER)**: 사람 직접 플레이·청취 0회(효과음 지연 제거는 프레임·가상 AudioContext 기준이며 실제 음향 품질·체감은 미검증), Android/iOS 실기기 0, 하드웨어 GPU 0, 물리 120/144Hz 0, Firefox/WebKit 0(Chromium 계열만 설치), 실제 Supabase 0, 10분 단일 자연 생존 미달.
- 브라우저 검증은 가상 rAF·가상 AudioContext(효과음 노이즈 버스트 호출 시각 관측)이며 사람 청취 판정이 아니다. P3 다중 탭은 Chromium 1개 브라우저의 독립 페이지 4개(같은 오리진) 기준이고 다른 브라우저·프로세스 격리 차이는 미검증.

## 8. Beta 6.4.1 패치노트 후보 검토

GPT CMD-024 제시 후보(「전투 효과음 및 기록 백업 안정성 개선」·`버그 수정`·4항)가 이번 수정 결과와 일치한다.
1. 미러 검격 공격의 효과음이 실제 검격 발동 시점보다 늦게 재생되던 문제를 개선했습니다. → G1 202지연 제거·278/278 정시로 확인.
2. 알 수 없는 기록과 업적을 제외할 때 기존 원본 데이터를 보존하는 백업 정책을 개선했습니다. → 원문 raw 보존·가치 있는 이전 백업 유지·반복 백업 금지.
3. 데이터 백업 실패 시 안내 문구가 실제 저장 결과와 일치하도록 개선했습니다. → 성공/실패/이전 백업 보존 분기·덮어쓰기 차단.
4. 기존 보스의 공격 패턴, 난이도, 판정 및 음원은 변경되지 않았습니다. → `src/game` 0줄·음원 SHA 불변·digest 동일.
- P3에서 확인된 업적 다중 탭 유실은 이번 커밋에 수정이 없으므로, Beta 6.4.1에 포함할지(별도 CMD 선행 여부)는 GPT 판정에 따른다.
- **GPT 검수 반영(§10)**: 패치노트 초안은 5항으로 갱신되었고(4항: 여러 탭에서 업적 동시 획득 시 일부 업적·최고 지표 유실 개선 — CMD-025 검수 합격 후에만 확정), Beta 6.4.1 통합 배포는 **보류**·다음 작업은 CMD-20261225-025(업적 다중 탭 저장 무결성 수정)이다. 권장 순서 CMD-024 완료 → CMD-025 → CMD-026(Beta 6.4.1 통합 최종 검증·배포).

## 9. 검토 요청 (GPT)

1. CMD-20261225-024 기술 검수 판정(커밋 A `7c48dd0`·B `09345b6`·C `8bb86a8`·D 문서, 게이트 15/15).
2. P3에서 **실제 독립 페이지 4개로 재현된 업적 동시 지급 유실**(서로 다른 업적 4개 중 1~2건만 유지 10/10, 동일 지표 최댓값 유실 4/10)과 Web Locks 미지원 기록 폴백 경합 유실(5/5)의 처분 — 별도 CMD 발행 여부·권장 수정 범위.
3. P2 백업 정책(가치 있는 이전 백업 = 현재 원본에 포함되지 않은 항목/손상 원문 보유; 백업 미확보 시 최고 기록 저장 보류)의 계약 적합성 확인.
4. 마스터 계획서와 지금까지의 작업을 확인해 **Beta 6.4.1 배포 검수·승인 여부** 및 다음 작업(`docs/NEXT_UPDATE_PLAN_20261228.md` 작성 포함 여부) 제시.

## 10. GPT 검수 결과 (2026-12-28 11:0x KST · ChatGPT 스레드 `https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 1m 42s 처리 · 원문 `docs/data/common-fixes-cmd024/gpt_review_cmd024.txt` 1,189줄 · `docs/GPT_TO_PICKLE.md` 하단 기록)

- **최종 판정**: **CMD-20261225-024 기술 검수 합격 · `COMPLETED`**. 커밋 A `7c48dd0` **채택 확정**(`CANDIDATE_ACCEPTED`) · 커밋 B `09345b6` **조건부 채택**(`CONDITIONALLY_ACCEPTED`) · C `8bb86a8` 합격·보존 · D `653d233` 합격·일부 판정 문구 정정. **Beta 6.4.1 통합 배포 `RELEASE_BLOCKED_PENDING_FIX`(보류)** — 업적 다중 탭 유실 결함 수정 전까지 미배포, 라이브 **Beta 6.4.0 `f8c1fd3` 유지**. 다음 작업 **`CMD-20261225-025` — 업적 다중 탭 저장 무결성 수정 및 Beta 6.4.1 후보 최종 보완(Tier 1, `READY_FOR_NEXT_CYCLE`)**. 이번 사이클은 기록·보고만 하고 CMD-025 착수는 다음 사이클.
- **커밋 A**: 추가 수정 없음. `MIRROR_G1_SFX_TIMING_CHECK_PENDING` → **`FIXED_LOCAL — RELEASE_PENDING`**. "278/278은 코드상 효과음 발동 요청의 정시성을 의미한다. 실제 스피커에서 들리는 시각이나 사람 청취 결과까지 검증했다는 표현은 사용하지 않는다."
- **커밋 B 조건부 채택 — CMD-025에서 보완 2건**: ① `isBackupSubsumedByCurrent` 가치 판정 보수화(수치가 좋아졌다는 이유만으로 과거 백업 정보 보존을 단정 금지; 미지 항목 원문 필드·동일 ID 다른 내용·인식 항목 내 미지원 추가 필드·최초 획득 시각 메타데이터·손상/미지원 스키마·원문 전용 추가 정보를 추가 검증, 불확실하면 기존 백업 유지) ② 저장 보류 상태 처리 검증(메모리 유지·반복 조회/타 탭 저장 이벤트로 소실 0·안전 시 병합·새로고침 전 미저장이면 정확한 안내·무한 재시도 0; 메모리와 실제 localStorage 구분).
- **P3 확정 결함**: 업적 동시 지급 10/10 유실·동일 지표 최상값 4/10 유실 → **`ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING` 재현 완료 · `P1_DATA_INTEGRITY` 신규 확정 · Tier 1 최우선**. Web Locks 미지원 기록 폴백 유실은 **`RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`** 별도 등록. "단순히 저장 직전에 데이터를 한 번 더 읽는 것으로는 충분하지 않다."
- **CMD-20261225-025 요지**: worktree `/workspace/BBS_achievement_integrity_cmd025` · 브랜치 `tmp/achievement-integrity-cmd025` · 기준 Beta 6.4.0 `f8c1fd3` + 통합 기준 CMD-024 후보 `653d233` · 로컬 격리 구현·검증·배포 금지. P0 Beta 6.4.0/CMD-024 후보 양쪽 재현·`grantAchievement()` 전수 조사 → P1 업적 전용 Web Lock(배타 락 후 최신 읽기·ID별 병합·`isBetterMetric` 유지·최초 획득 시각 보존·무락 우회 금지·기록 락과 중첩 금지·DB 금지, `achievements.ts` 중심 최소 호출부) → P2 획득 조건과 저장 성공 분리·결과 화면/전투 루프 지연 0·저장 대기/완료 구분·실패 시 성공 주장 금지·히든 업적 사전 노출 금지·정상 저장 후 복원 → P3 **실제 독립 페이지 4개 이상** 30/30/20/10/20/10/10라운드+탭 종료 경계, Web Locks 지원/락 실패·타임아웃/미지원 3환경 분리 → P4 위 백업 보완 → P5 25스위트 6,091건+신규 영구 회귀·frame-pacer 64/64·build·4보스 교차·G1 278/278·기록 Web Locks 유실 0·음원 SHA·DB 0·Glitch/Root 0·엔진 0. 결과물 `docs/ACHIEVEMENT_INTEGRITY_CMD025_20261228.md` · `docs/data/achievement-integrity-cmd025/` · **`docs/NEXT_UPDATE_PLAN_20261228.md` 초안 포함**.
- **Beta 6.4.1·계획서**: 배포 보류(권장 순서 CMD-024 완료 → CMD-025 → **CMD-026 Beta 6.4.1 통합 최종 검증·배포**). 패치노트 5항 초안(4항 업적 동시 획득 개선은 CMD-025 검수 합격 후에만 확정). 신규 업데이트 계획서는 CMD-025 보고 시 초안 제출(GPT 검수) — 우선순위 ①업적 무결성·6.4.1 ②Web Locks 미지원 기록 안전성 타당성 ③4보스 난이도 후보 종합 비교 ④실기기·브라우저·장시간 생존 ⑤Glitch v1 정합성 점검 ⑥사용자 플레이 피드백 ⑦Root·후속 보스 설계 문서.
- **정정 반영**: §6 제5항 및 요약의 P5 문구를 GPT 정정 문장(지정 수정 범위 합격·기록 Web Locks/백업 회귀 통과·업적 다중 탭/Web Locks 미지원 폴백 유실 확인·별도 후속 결함 등록·통합 릴리스 보류)으로 한정했다.
