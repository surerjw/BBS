# RC-03 기록·업적 저장 상태 표시 및 오류 안내 정합성 개선 — CMD-20261225-057 (2026-12-29)

- 작성: 2026-12-29 KST · CLOCK TOWER 개발·QA 담당 피클
- 기준 라이브: **Beta 6.5.0 `1d2855d`** (변경 0 · 배포 0) · 기준 `origin/main`: **`db61d1f`** (`git fetch origin` 1차 403 → 재시도 1회 rc=0 · 변동 0 · `db61d1fb9a51ddf9054a50bd2eb1c71200eaec9b`)
- 격리 worktree: `/workspace/BBS_storage_status_ux_cmd057` · 브랜치 **`tmp/storage-status-ux-cmd057`** (`db61d1f` 기준)
- 작업 유형: **`LOCAL_PRODUCT_CANDIDATE`** (RC-03) — 수정 커밋 **`36edbc9`** (로컬 전용 · 원격 push·머지·배포 0 · 버전/패치노트 변경 0)
- 산출물: 이 문서 · `docs/data/records-storage-status-ux-cmd057/`(`baseline/`, `storage-state-matrix.json`, `browser-qa.json`, `bundle.json`, `regression/`, `perf/`, `gate.json`, `shots/` 64장) · 스크립트 `scripts/storageStatusUxCmd057{Baseline,Qa,Regression,Perf,Bundle}.mjs` · 영구 회귀 `tests/storageStatusUxCmd057.test.ts`

---

## 0. 결론 요약

| 영역 | 결과 |
|---|---|
| **P0 수정 전 재현** | 기준 `db61d1f` env-less 빌드(`index-DEuNESwI.js` 302,842 B)에서 F-01·F-02(2형태)·F-03·F-07 **5/5 재현** → `baseline/browser-baseline.json` · `baseline/shots/` 7장 |
| **P1 결과 화면 저장 상태** | 4보스 결과 라벨을 `pendingSave` 단독이 아니라 `bestSaveStateLabel(runOutcome)` 로 표시 · `BestRecordOutcome.readOnly` 를 `outcomeFromSubmit`·`reconcileBestOutcome` 모두에서 최신 파일 상태로 반영 · 읽기 전용 안내 · **"저장 완료" 문구 신규 0** |
| **P2 타이틀 기록·업적 안내** | 업적 상태·손상 안내를 획득 수와 무관하게 표시(`achFile.notice` 경로, 미획득 업적 비노출 유지) · 정상 빈 기록과 손상·읽기 실패를 `readStatus` 상태 필드로 구분(한글 notice 문자열 판별 0) · 읽기 전용 값·안내 유지 · Web Locks 미지원 안내 유지 · 서버 오류 사용자 문구(env-less / 일시 실패) 구분 |
| **P3 브라우저 QA** | **54/54 PASS** — 상태 11종 + 서버 오류 · 4보스 무한 패배 정상/메모리 8/8 · 승리 결과 업적 저장 상태 3/3(강제 상태 주입) · 타이틀 복귀·저장 상태 갱신 · 업적 0/일부/전체 · 연습·반격 전용·플레이테스트 · 320/390/768/20px · 저장 무결성 · DB 0 · pageErrors 0 · consoleErrors 0 |
| **P4 게이트** | **28/28 PASS** — 공식 **38스위트 16,108건**(기존 37스위트 **15,985건 스위트별 건수 동일 보존** + 신규 **123건**) · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)·전체 120 = 기준선 · build 성공 · 초기 JS **302,842 → 303,647 B(+805 B · +0.27%, 목표 +1.5KB 이내)** · 음원 5 SHA 불변 · Glitch/Root 0 · DB 0 · revert 0줄 · 저사양 12회 교대(타이틀 +0.6%) |
| **미검증·한계** | §9 참조 — 사람 직접 플레이·실기기 0 · 승리·패배 결과는 QA fiber 강제 상태(자연 플레이 아님) · env-less 일시 실패 분기는 영구 테스트로만 검증 · 과거 3개 연습 브라우저 QA(674)는 CMD-057 P4 필수 목록 아님으로 미재실행 |

---

## 1. P0 — 수정 전 재현 및 격리

원자료: `docs/data/records-storage-status-ux-cmd057/baseline/browser-baseline.json` · `baseline/shots/` · 스크립트 `scripts/storageStatusUxCmd057Baseline.mjs`

- CMD-056 원자료(`/workspace/BBS_records_ux_audit_cmd056/docs/data/records-ux-audit-cmd056/*`)는 읽기 전용으로만 참조.
- 수정 전 `db61d1f` env-less 빌드를 `.tmp-test/baseline-dist` 에 보존해 baseline QA 와 perf 기준으로 사용(빌드 `index-DEuNESwI.js` 302,842 B = Beta 6.5.0 Vercel env-less 번들과 동일).
- baseline QA: headless Chromium · `/rest/v1/**` 차단(`dbRequests 0`) · pageErrors 0.

| # | 결함 | 재현 조건 | 수정 전 관찰 |
|---|---|---|---|
| **F-01** | 결과 화면 메모리 보관 라벨 누락 | Web Locks 미지원 + 저장 용량 초과(`setItem` 실패) → `storage='memory'`·`pendingSave=false` | 결과 오버레이 `최고 기록 갱신!` 만 표시(`이 탭에만 보관 중` 없음 · `저장 대기 중` 없음) · 영구 저장 1000 유지 · 타이틀 복귀 후에는 `이 탭에만 보관 중` 표시(불일치) |
| **F-02a** | 업적 손상 안내 누락(0종) | 업적 원문 `{oops` + 기록 정상 | 타이틀 본문에 `업적을 읽지 못했습니다` 0건 · 히든 업적 섹션 없음 |
| **F-02b** | 업적 저장 상태 누락(0종) | localStorage 접근 불가(기록·업적 memory 보관) | 기록 영역에는 `이 탭에만 보관 중` 표시, 업적 상태(`업적을 이 탭에만 보관 중`·한계 안내)는 0건 |
| **F-03** | 손상 원문을 기록 없음으로 표시 | 기록 원문 `{broken json` | 최고 생존 기록 카드 `무한모드 기록 없음` ×4 + 손상 notice · 보스 선택 카드도 `무한모드 기록 없음` ×4 · 원본은 백업에 보관 |
| **F-07** | 서버 오류 내부 문자열 노출 | env-less 빌드 | 최근 전투 기록 `기록을 불러올 수 없습니다. / 오류 상세: Supabase environment variables are not configured.` (CMD-056 라이브 Vercel 실측 동일 문구) |

대표 스크린숏: `baseline/shots/F01-result-390x844-memory-missing-label.png` · `F01-title-after-390x844.png` · `F02-title-390x844-ach-corrupt.png` · `F02-title-390x844-storage-blocked.png` · `F03-title-390x844-corrupt-raw.png` · `F03-boss-select-390x844-corrupt-raw.png` · `F07-title-390x844-server-error.png`.

---

## 2. P1 — 결과 화면 저장 상태 표시 수정

### 2-1 변경 내용 (`src/lib/bestRecords.ts` · 4보스 결과 화면)

- **`BestRecordOutcome.readOnly: boolean` 추가** — `outcomeFromSubmit()` 은 `result.file.readOnly`, `reconcileBestOutcome()` 은 최신 `file.readOnly` 를 반영한다. 4보스의 구독 갱신 비교에 `next.readOnly === prev.readOnly` 를 추가해 다른 탭/상태 변화 시 결과 화면이 즉시 수렴한다.
- **라벨 게이트 교체(4보스 공통)** — `{runOutcome.pendingSave && …}` → `{bestSaveStateLabel(runOutcome) && <p>…</p>}`. `bestSaveStateLabel` 이 이미 읽기 전용(null)·메모리 보관(`이 탭에만 보관 중`)·대기(`저장 대기 중`)·정상(null)을 구분하므로 `pendingSave` 단독 제어가 사라진다(레거시 미지원+용량초과 `pendingSave=false·storage='memory'` 도 표시).
- **읽기 전용 안내** — `{runOutcome.readOnly && <p>기록 읽기 전용 — 새 기록을 저장하지 않습니다</p>}` (`BEST_RECORD_READ_ONLY_MESSAGE` 상수). 읽기 전용은 기존 최고 값을 `최고 기록 X` 로 그대로 보여 주고 `갱신!` 을 표시하지 않는다.
- **연습·플레이테스트** — 기존 계약 그대로(결과 `연습 모드 · 기록 미저장` · 기어 플레이테스트 합성 outcome 에 `readOnly:false` 추가만).
- **"저장 완료/저장되었습니다" 문구 신규 도입 0** — 정상 로컬 반영은 계속 침묵(라벨 null).

### 2-2 기존 저장 경로 무변경 근거

- `submitRun`·`persist`·Web Locks 직렬화·pendingOps·백업 보호·`loadBestRecords` 읽기 경로 연산 **0줄 변경** — 바뀐 것은 (a) `BestRecordsFile` 의 **비영속 표시용 필드** `readStatus` 추가(파싱/분기만, 저장 JSON 미포함), (b) `BestRecordOutcome.readOnly` 전달, (c) 결과 화면 렌더 조건 1곳.
- 저장 파일 실측: `bundle.json`/`browser-qa.json` — 저장 최상위 키 `records,schemaVersion,updatedAt` 유지, `readStatus`·`readOnly` 미저장(영구 테스트 S33).
- 저장 키·락 이름·스키마 버전·MAX 48·백업 정책·fail-closed·`isLegacySyncAllowed` 판별 변경 0 (SHA·소스 계약: `tests/storageStatusUxCmd057.test.ts` S20·S30·S31, 기존 records·achievement·backup 스위트 전부 rc=0).
- 신규 제출·업적 지급 경로 0: TitleScreen `submitRun(`·`grantAchievement(`·`saveRecord(` 0회(S27), 4보스 호출 횟수 base 와 동일(아래 §2-3), 구독자 증가 0(TitleScreen `subscribeBestRecords`/`subscribeAchievements` 각 1회, 보스별 각 1회 — S8·S28).
- DB·환경변수·설정 변경 0: `/rest/v1/**` 차단 `dbRequests 0`, Supabase/Vercel 설정 미접촉.

### 2-3 삽입 호출 횟수 비교(기준 db61d1f → 수정 후)

| 파일 | submitRun | grantAchievement | saveRecord | subscribeBestRecords | subscribeAchievements |
|---|---|---|---|---|---|
| TitleScreen.tsx | 0→0 | 0→0 | 0→0 | 1→1 | 1→1 |
| BossBattle.tsx | 1→1 | 2→2 | 2→2 | 1→1 | 1→1 |
| GearKnightBattle.tsx | 1→1 | 1→1 | 2→2 | 1→1 | 1→1 |
| VoidBattle.tsx | 3→3 | 1→1 | 2→2 | 1→1 | 1→1 |
| MirrorBattle.tsx | 2→2 | 0→0 | 1→1 | 1→1 | 0→0 |

---

## 3. P2 — 타이틀 기록·업적 안내 수정

### 3-1 F-02 — 업적 상태·손상 안내 독립 표시

- `refreshBest()` 가 `achFile.notice` 를 `achNotice` 상태로 보관하고, 히든 업적 블록을 `(hiddenUnlocks.length > 0 || achNotice || achSaveHint || achSaveLimitHint)` 조건으로 바꿔 **획득 업적 수와 무관하게** `achNotice` · `achSaveHint` · `achSaveLimitHint` 를 표시한다.
- 칩 목록은 기존처럼 `unlockedAchievements()` 순 획득분만(`achievementName(unlock.id)`) 렌더 · `ACHIEVEMENT_META` 등 미획득 정보 접근 0 · 이름은 획득 목록 1곳에서만 사용(S14·S15).
- 실브라우저: 업적 손상 원문·0종 → `업적을 읽지 못했습니다. 원본은 백업에 보관했습니다.` 표시·히든 업적 섹션 없음·이름 4종 DOM 0(T4) / localStorage 차단·0종 → `업적을 이 탭에만 보관 중` + `이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.`(T5) / 승리 후 타이틀 복귀 1/4 + `업적 저장 대기 중` + 한계 안내(V1).

### 3-2 F-03 — 정상 빈 기록 · 손상 · 읽기 전용 구분(최소 조건 표시만)

- `bestRecords.ts` 에 **비영속 표시용 상태** `BestRecordsFile.readStatus: 'ok' | 'corrupt' | 'unavailable'` 추가:
  - `parseFile` 성공 → `'ok'` (미지 항목 제외도 읽기 성공이므로 `'ok'` + 기존 제외 안내)
  - 손상 원문 파싱 실패 → `emptyFile('local', recordsCorruptNotice(status), 'corrupt')`
  - 저장소 접근 불가(`getStorage` null·`getItem` throw) → `emptyFile('memory', null, 'unavailable')`
- `bestEmptyRecordMessage(file)` 헬퍼: `readOnly` → `아직 무한모드 기록이 없습니다.` · `corrupt`/`unavailable` → `기록을 확인할 수 없습니다.` · 그 외 `ok` → `아직 무한모드 기록이 없습니다.` — **한글 백업 notice 문자열로 판별하지 않는다(S20)**.
- 타이틀 최고 생존 기록 카드와 보스 선택 카드의 하드코딩 `무한모드 기록 없음` 을 `bestEmptyMessage` 로 교체(두 곳, S18).
- 읽기 전용(상위 schemaVersion)은 값 + 기존 안내(`더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.`) 유지, 다른 보스 빈 카드는 정상 빈 문구(D23·S10).
- **RC-01 범위 미포함**: 카드 재구성·보스 순서 변경·px 11px 큰 글꼴·기록 영역 이동 등은 하지 않는다(반경 최소 수정).

### 3-3 F-07 — 서버 기록 오류 사용자 문구

- `src/lib/records.ts`: `ServerRecordsUnavailableError`(env-less 표식, 기존 메시지 동일 유지) · `isServerRecordsUnavailable()` · `SERVER_RECORDS_UNAVAILABLE_MESSAGE` = `이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.` · `SERVER_RECORDS_TRANSIENT_MESSAGE` = `서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.` · `fetchRecords`/`saveRecord` env-less 시 표식 오류 throw(이중 가드 유지).
- `TitleScreen.tsx`: 실패 시 `isServerRecordsUnavailable(error)` 로 두 문구를 분기해 사용자 문구만 표시 · `오류 상세`·`loadError`·`errorObject.details`·내부 env 문자열 화면 코드 제거 · 기술 정보는 `console.warn('[clocktower] 서버 전투 기록 조회 실패…')` 로 코드·메시지만 최소 기록(전체 오류 응답·비밀값 출력 0).
- 실브라우저 env-less: `이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.` 표시 · 내부 env 문자열/`오류 상세` 0. 일시 실패 분기는 env-less 브라우저에서 Supabase 가 null 이라 재현 불가 → 영구 테스트(E1~E6·S22~S25)로 검증(§9).

### 3-4 상태별 사용자 표시 문구 (정본)

| 상태 | 타이틀 기록 영역 | 결과 화면 | 타이틀 업적 |
|---|---|---|---|
| 정상 로컬 반영 | 값 또는 `아직 무한모드 기록이 없습니다.` · 라벨 없음(성공 침묵) | 기존 정상 결과 · 라벨 없음 · `저장 완료` 없음 | 라벨 없음 |
| 저장 대기(락 대기·거부·타임아웃·명확 미지원 아님 불명확) | 기록 영역 아래 `저장 대기 중` | `저장 대기 중` | `업적 저장 대기 중` + `탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.` |
| 메모리 보관(Web Locks 지원 경로) | `이 탭에만 보관 중` | `이 탭에만 보관 중` | `업적을 이 탭에만 보관 중` + `이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.` |
| 메모리 보관(레거시: 미지원+용량초과, **F-01**) | `이 탭에만 보관 중` | **`이 탭에만 보관 중`**(수정) | 동일 |
| 읽기 전용(상위 스키마) | 값 표시 + `더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.` | `최고 기록 X`(또는 `—`) + `기록 읽기 전용 — 새 기록을 저장하지 않습니다` | — |
| 손상 원문 | 카드 `기록을 확인할 수 없습니다.` ×4 + `기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.`(백업 상태별 5변형 유지) | — | `업적을 읽지 못했습니다. …`(5변형, 0종도 표시) |
| 기존 백업 보존 | 카드 `기록을 확인할 수 없습니다.` ×4 + `…이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.` | — | 동일 형식 |
| 백업 실패 | 카드 `기록을 확인할 수 없습니다.` ×4 + `…원본 백업에도 실패했습니다.` | — | 동일 형식 |
| 미지 기록·업적 제외 | `알 수 없는 기록 N건을 제외했습니다…` + 유효 기록 표시 · 빈 보스는 `아직 무한모드 기록이 없습니다.` | — | `알 수 없는 업적 N건을 제외했습니다…` |
| Web Locks 명확 미지원 | `기록 및 업적 저장 안내` + 현행 본문(현행 유지·완화 0) | 동일 안내 | 공용 컴포넌트 |
| 서버 기록 오류 | env-less: `이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.` / 일시 실패: `서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.` | — | — |
| 연습·반격 전용·플레이테스트 | — | `연습 모드 · 기록 미저장` · 헤더 `연습 · 기록 미저장` · `TEST 모드 · 기록 미저장`(기존 계약) | — |

- 금지 문구(`저장 완료`·`저장되었습니다`)는 전 시나리오에서 0건(`successClaim=false`, S6·S32).

---

## 4. P3 — 브라우저 및 영구 회귀 검증

원자료: `docs/data/records-storage-status-ux-cmd057/browser-qa.json` · `storage-state-matrix.json` · `shots/` 64장 · 스크립트 `scripts/storageStatusUxCmd057Qa.mjs`

### 4-1 방법

- env-less 빌드 `dist`(**`index-CziPlJmy.js` 303,647 B**)를 `/BBS/` 로 정적 제공 · headless Chromium(Playwright) · 실제 rAF · 소리 없음 · `/rest/v1/**` 차단(`dbRequests 0`) · 5 화면 조건(320×568 · 390×844 · 768×1024 · 큰 글꼴 20px 390×844 · 데스크톱 1280×800).
- **강제 상태 주입 구분**: 무한모드 패배 결과는 기존 QA fiber 계측 `__qaForceDefeat`(생존 1.2~1.4초 후 강제 패배), 승리 결과는 트래커(`onRampageEntry`/`step`)·`bossHits=3`·`playerTurn`·Space 반격 1회를 QA fiber 로 주입했다 — **자연 플레이 아님**(보고서·JSON 에 `forcedDefeat`/`forcedStateInjection:true` 표기).
- `consoleErrors` 계측은 env-less 빌드의 보이드 승리 DB 저장 실패 로그(`[Void DB] 승리 기록 저장 실패: ServerRecordsUnavailableError…`, 기존 코드·기존 동작) 1건만 `expectedEnvLessConsoleErrors` 로 분리했고 그 외 콘솔 오류 0.

### 4-2 결과 — 점검 **54/54 PASS**

- **상태 11종 + 서버 오류**: 명확한 Web Locks 지원(S01) · 명확한 미지원(S02) · getter 예외(불명확, S03) · 락 거부(S04) · 락 타임아웃(S05) · 용량 초과 지원(S06a) · 용량 초과 미지원 레거시(F-01, S06b) · 손상 원문(S07) · 기존 백업 보존(S08) · 백업 실패(S09) · 상위 스키마 읽기 전용(S10) · 오류 복구 후 정상화(S11: gate 거부→`저장 대기 중`→락 허용·focus 후 커밋 완료 1433ms·타이틀 라벨 해소) · env-less 서버 오류(F07).
- **4보스 무한모드 패배 결과 8/8**: 크로노·기어 나이트·보이드·미러 각각 ⓐ 정상 지원(`최고 기록 갱신!`·라벨 없음·영구 저장) ⓑ 미지원+용량초과(`이 탭에만 보관 중`·영구 저장 1000 유지). 미러는 자연 탄환 충돌로 패배 성립.
- **기존 업적 획득 경로 승리 결과 3/3**(강제 상태 주입):
  - 크로노 불가능 승리 + 「시간의 틈새」 · 락 거부 → `히든 업적 · 시간의 틈새` + `업적 저장 대기 중` + 한계 안내 · 타이틀 복귀 1/4 + 업적 상태 표시.
  - 기어 나이트 불가능 승리 + 「완벽한 톱니바퀴」 · 정상 지원 → 커밋 후 업적 저장 라벨 해소 · 영구 저장(`gear.rotorPerfect`) · `저장 완료` 0.
  - 보이드 어려움 승리 + 「사건의 지평선」 · 락 거부 → `업적 저장 대기 중` + 한계 안내.
- **타이틀 매트릭스 35 스냅숏**(5 화면 조건 × 7 시드): 신규·일부·전체·손상 원문·업적 손상·읽기 전용·저장소 차단 — 가로 넘침 0·`저장 완료` 문구 0·업적 비노출 계약 유지(0종 DOM 0·1종만·4/4).
- **연습·반격 전용·플레이테스트 3/3**: 패턴 연습 `연습 모드 · 기록 미저장`(localStorage 불변) · 크로노 반격 전용 연습 헤더/상태 바 `기록 미저장`·저장 라벨 0·localStorage 불변 · `?playtest=8` `TEST 모드 · 기록 미저장`·기록 키 생성 0.
- **레이아웃 8/8**: 320×568·390×844·768×1024·20px 각각 메모리 보관 라벨 결과(한계 안내 동반)·읽기 전용 결과 — 가로 넘침 0·텍스트 가로 잘림 0·버튼 화면 밖 0(20px root 20px 확인).
- **저장 무결성 계측**:
  - 정상 타이틀 조회(시드 full): 락 요청 **0** · 기록/업적 저장 키 쓰기 **0** · `__clocktower_*` probe 쓰기 **7** (probe 와 실제 저장 키 구분 계수).
  - 손상 원문 조회: 기록 락 **1회**(이름 `clocktower.records.best.v1`) · `.backup` 쓰기 **1회** · 원문 보존(기존 보호 경로 유지).
  - 저장 파일 최상위 키 `records,schemaVersion,updatedAt` — `readStatus` 미저장.
  - `dbRequests 0` · `pageErrors 0` · `consoleErrors 0`(기대 env-less 로그 1 분리).

### 4-3 영구 회귀 테스트 — **`tests/storageStatusUxCmd057.test.ts` 123건**

- `package.json` `test` 체인 편입(`npm run test:storage-status-cmd057`).
- 계약: A 저장 상태 라벨(10) · D 정상 빈 기록/손상/기존 백업/미지 제외/읽기 전용/저장소 불가(readStatus 33+) · B Web Locks 락 거부 pending + **F-01 레거시 메모리 보관**(pendingSave=false 인데 라벨 non-null) · F reconcile·outcome readOnly 전달 · C 업적 손상 notice·메모리 보관 라벨(0종) · E F-07 env-less 표식 오류·문구 계약 · S 소스 계약(4보스 라벨 게이트·readOnly 안내·`BEST_RECORD_READ_ONLY_MESSAGE` import·reconcile 비교·`저장 완료` 0·StorageLimitNotice 유지·업적 상태 독립 표시·비노출·F-03 상태 필드·F-07 분기·저장 키/스키마 불변·호출 횟수) · 저장 JSON 스키마 불변.
- 기존 테스트 갱신 2건: `tests/keyboardFocusCmd055.test.ts`·`tests/counterPracticeCmd054.test.ts` 의 `MirrorBattle.tsx` 불변 해시 가드 — CMD-057 이 **4보스 결과 화면 모두**의 표시 수정을 요구하므로 해시값만 갱신하고 “결과 오버레이 3줄·reconcile 비교·상수 import 외 키보드 포커스·반격 계약 변경 0”을 주석으로 명시(해당 테스트의 다른 검사 전부 그대로 통과).

---

## 5. P4 — 성능 및 최종 게이트 (`gate.json` 28/28 PASS)

### 5-1 공식 회귀 테스트·정적 게이트

| 항목 | 결과 |
|---|---|
| 공식 테스트 | **38스위트 16,108건 전부 rc=0** — 기존 37스위트 **15,985건 스위트별 건수 동일** + 신규 `storage-status-cmd057` **123건** (`regression/tests-summary.json`·`runlogs/` 38개, `mirror-generator` 255건 194.9s 포함) |
| frame-pacer | 64/64 |
| typecheck | 0 errors |
| ESLint | src 0 errors(기존 warning 1: BossBattle.tsx 1485) · 전체 **120 problems = 기준선 120** |
| Vite build | 성공 · `index-CziPlJmy.js` **303,647 B** |
| 초기 JS 증가 | **+805 B(+0.27%)** · gzip(level 9) 90,371→90,798 B(+427 B) · 목표 +1.5KB(1,536 B) 이내 |
| 청크 | CSS 41,438→41,400(−38) · BossBattle +112 · GearKnightBattle +124 · VoidBattle +112 · MirrorBattle +112 · counterPractice 26,558 불변 · PatchNotesModal/RotateNotice/gearKnightCurve 불변 |
| 음원 5트랙 | SHA-256 불변(`chrono` 244c7506… · `gearknight` 26bad07e… · `mirror` dac87311… · `title` 280d1dba… · `void` 649d5956…) |
| Glitch/Root | 신규 노출 0(diff 추가 줄 0) · 의존성 4/14 유지 |
| DB | 운영 요청·쓰기 0 |
| 롤백 | 독립 수정 커밋 `36edbc9` revert → `db61d1f` 대비 `src public package.json tests index.html` **0줄** |

### 5-2 저사양 성능 회귀 측정 (동일 조건 12회 교대 · `perf/lowend-focus.json`)

320×568 dpr2 CPU 6× · 수정 전 `.tmp-test/baseline-dist` vs 수정 후 `dist` · CMD-055 `beta650FocusPerf` 하네스 그대로(`scripts/storageStatusUxCmd057Perf.mjs`).

| 지표 | 기준(db61d1f) 중앙값 | 수정 후 중앙값 | 변화 |
|---|---|---|---|
| 타이틀 조작 가능 | 131.6ms | 132.4ms | +0.8ms(+0.6%) · paired 중앙 +3.3ms · mean 129.7→127.2 · p95 140.1→138.6 |
| 기존 패턴 연습 진입 | 550.3ms | 565.2ms | **+14.9ms(+2.7%) · paired 중앙 +24.7ms — 관찰** |
| click→첫 rAF | 0.1ms | 0.2ms | +0.1ms |
| 진입 프레임 분포 | median 17.4 · over33 32 · over50 17 | median 18.2 · over33 26 · over50 15 | 동급 이하 |
| long task | 9회/최대 66ms | 11회/최대 79ms | 관찰 |
| 선택 화면 DOM | 노드 200 · 버튼 25 | 200 · 25 | 동일 |

- `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING(MONITOR_NEXT_RELEASE)` 관찰: 타이틀 +0.6%(+0.8ms) — CMD-055(−4.9%)·CMD-052(+16.2%) 이전 변동 대역 안, 뚜렷한 악화 없음.
- 패턴 연습 진입 +2.7%(+14.9ms)는 관찰값으로 기록(33ms 초과 프레임 32→26·50ms 초과 프레임 17→15로 감소, long task 횟수는 9→11회·최대 소요 66→79ms로 증가 — GPT 검수 지적에 따라 정정). 이번 변경은 TitleScreen 초기 경로에 bestEmptyRecordMessage 1회 호출·문구 상수만 더했고 연습 선택 렌더 로직 변경은 없다 — 원인 단정 없이 측정 변동 대역·통합 릴리스 관찰 항목으로 보고.

---

## 6. 변경 파일·커밋

- 로컬 커밋 **`36edbc9`** (`fix(cmd057): RC-03 기록·업적 저장 상태 표시·오류 안내 정합성 — F-01/F-02/F-03/F-07 + 영구 회귀 123건`, 11파일 +522/−50)
  - `src/lib/bestRecords.ts` (+35/−…) · `src/lib/records.ts` · `src/components/TitleScreen.tsx` · `src/components/{BossBattle,GearKnightBattle,VoidBattle,MirrorBattle}.tsx` · `tests/storageStatusUxCmd057.test.ts`(신규 123) · `tests/{keyboardFocusCmd055,counterPracticeCmd054}.test.ts`(해시 가드만) · `package.json`(test 체인 편입)
- `src` 변경 7파일뿐 · 공격 패턴·판정·난이도·Glitch·Root·버전·패치노트 0 · `App.tsx`·`counter.ts`·`counterPractice.ts`·`sound.ts`·미러 모듈 0줄.
- 문서·데이터·스크립트는 후속 로컬 커밋(이 문서 · `docs/data/records-storage-status-ux-cmd057/` · `scripts/storageStatusUxCmd057*` · `docs/GPT_TO_PICKLE.md` 검수 기록).

---

## 7. 롤백 기준

- 수정 커밋 **`36edbc9`** 1개 revert → `db61d1f` 대비 `src public package.json tests index.html` **0줄** (`regression/revert-check.json`, 임시 worktree 에서 `git revert --no-commit 36edbc9` 로 실측).
- 문서·데이터·스크립트 커밋은 제품 코드에 영향 0(문서 전용 revert 불요).

---

## 8. 후속 RC-01 구현 범위 (이번 CMD 미착수 — 다음 CMD 용)

CMD-056 설계 기준, RC-03 결과를 전제로 한다.

- **타이틀 최고 생존 기록 섹션 재구성(후보 A)**: `나의 전투 기록 · 무한모드` · 4보스 통합 카드(`chrono → gearknight → void → mirror` 순서 통일) · 생존·도달(`formatReach`, 크로노 v1 `구 기준` 유지) · **획득 업적 칩만**(보스별 분모·잠긴 업적 비노출) · 시맨틱 목록(`ul/li`·제목) · rem 텍스트(11px 고정 문구 검토).
- **상태 처리 연계**: 이번에 추가한 `readStatus`·`bestEmptyRecordMessage` 를 카드 값 표시에 그대로 사용 — 손상 시 `—` 또는 `기록을 확인할 수 없습니다.`·읽기 전용 값+안내·저장 라벨 유지 · 기록 영역 접근 동선(상단 링크 후보) 비교는 RC-01 에서 검토.
- **F-08 용어 정비**: RC-03에서 문구 계약만 문서화(현행 라벨 유지) — RC-01 카드 문구와 함께 최종 정리.
- **비범위**: 일반·불가능 로컬 최고 신설(F-05 표시만·F-06 별도 추적) · 상세 모달(후보 B 보류) · 새 저장 키·이력 저장소·`clearTime` 생성 경로.
- 그다음 RC-02+LC-04(결과 성장 비교: `previousBest`·`thisRun` 스냅숏·reconcile 억제·v1/v2 비교 금지·clearTime 방향).

---

## 9. 미검증·한계

- 사람 직접 플레이·청취 0 · 실기기 0 · Firefox/WebKit 0 · HW GPU 0.
- 무한모드 패배 결과는 QA fiber 강제 패배, 승리 결과(업적 3경로)는 트래커·반격 QA fiber 강제 상태 — 자연 플레이로 업적을 실제 획득한 화면 캡처가 아니다.
- env-less 브라우저에서는 Supabase 가 null 이라 **일시 서버 오류 문구 분기**는 실브라우저로 재현하지 못했다 — 영구 테스트 E1~E6·S22~S25 로 계약 검증.
- 과거 3개 연습 브라우저 QA 스위트(674건)는 CMD-057 P4 필수 목록이 아니어서 재실행하지 않았다 — PC-01~08 은 영구 계약 테스트(practice-ux-cmd048 534 · practice-ux2-cmd051 150 · counter-practice-cmd054 301 · keyboard-focus-cmd055 87)와 이번 브라우저 QA 연습 3종으로 보존 확인.
- `MirrorBattle.tsx` 불변 해시 가드 2건은 결과 오버레이 저장 상태 수정 때문에 승인 계약 갱신했다(다른 변경 0 줄은 diff 로 확인).
- 성능은 12회 교대 표본 · 패턴 연습 진입 +2.7% 관찰값의 원인 분리는 하지 않았다.
- Vercel env-less 실환경은 CMD-056 실측(동일 env-less 번들)과 이번 env-less 로컬 빌드 근거이며, Vercel 재방문·설정 변경은 하지 않았다.

---

## 10. 검토 요청 (GPT)

1. `CMD-20261225-057` P0~P5 기술 검수 판정(게이트 28/28 · 38스위트 16,108 = 기존 15,985 보존 + 신규 123 · browser QA 54/54 · revert 0줄).
2. F-01·F-02·F-03·F-07 수정 범위와 문구 승인 — 특히 ⓐ `readStatus` 비영속 상태 필드 도입(한글 notice 문자열 판별 회피) ⓑ `기록을 확인할 수 없습니다.`·`아직 무한모드 기록이 없습니다.`·`기록 읽기 전용 — 새 기록을 저장하지 않습니다` ⓒ env-less/일시 실패 두 문구.
3. `BestRecordOutcome.readOnly` 의 `outcomeFromSubmit`·`reconcileBestOutcome` 반영과 4보스 구독 비교 `readOnly` 추가 수용.
4. 초기 JS +805 B(+0.27%) · 청크별 증가 · 저사양 12회 교대(타이틀 +0.6% · 연습 진입 +2.7% 관찰) 수용.
5. `MirrorBattle.tsx` 해시 가드 2건 승인 계약 갱신 수용(결과 오버레이 3줄·reconcile 비교·import만).
6. 후속 RC-01 구현 범위(§8) 승인 및 다음 CMD 제시.
7. 승찬님 지시(`#8171/#8238`): "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서 확인·분석 후 다음 CMD 제시 요청. **새 CMD 는 착수하지 않고 기록·보고만 한다.** (버전·배포는 이번 CMD 에서 미확정·0)

---

## 11. GPT 기술 검수 결과 (2026-12-29 KST · 원문 `docs/data/records-storage-status-ux-cmd057/gpt_review_cmd057.txt` · 전문 11,586자)

- **판정**: `CMD-20261225-057: COMPLETED` · `TECHNICAL_REVIEW: PASS` · `CANDIDATE_36edbc9: ACCEPTED_LOCAL` · `RC-03: IMPLEMENTED_LOCAL — ACCEPTED` · `GATE: 28/28` · `BROWSER_QA: 54/54` · `REGRESSION: 38 SUITES / 16,108 PASS` · `LIVE_VERSION: Beta 6.5.0` · `DEPLOYMENT_AUTHORIZED: NO` · `NEXT_CMD: CMD-20261225-058` · `NEXT_SCOPE: RC-01` · `NEXT_STATUS: QUEUED — NOT_STARTED` · `RELEASE_STRATEGY: RC-03 + RC-01 + RC-02/LC-04 통합 검증 후 Beta 6.5.1 PATCH 후보 우선 검토`.
- **승인 내용**: P0 재현 5/5 · P1 결과 저장 상태 표시(`bestSaveStateLabel` 게이트·4보스 통일) · F-02 업적 상태 줄 독립(0종 포함·미획득 비노출 유지) · F-03 `readStatus` 비영속 상태 필드·문구(`아직 무한모드 기록이 없습니다.` / `기록을 확인할 수 없습니다.` / `기록 읽기 전용 — 새 기록을 저장하지 않습니다`) · F-07 두 안내 문구 분리 · `BestRecordOutcome.readOnly` 를 `outcomeFromSubmit`·`reconcileBestOutcome` 모두 반영 · 초기 JS +805 B(상한 1,536 B) · 저사양 12회 교대(타이틀 +0.6%·평균 −1.9%·p95 −1.1%, 연습 진입 +2.7%) · `MirrorBattle.tsx` 해시 가드 2건 승인 계약 갱신(해시 가드 삭제·동작 검사 완화 금지·허용 영역 외 소스 동일 확인 조건) · RC-01 구현 범위(§8) 승인.
- **문서 정정 요청 반영**: 보고서 §5-2 의 “느린 프레임·long task 수는 오히려 감소” 문장을 정정 — 느린 프레임 수는 감소(33ms 초과 32→26·50ms 초과 17→15)했지만 long task 횟수는 9→11회, 최대 소요 시간 66→79ms 로 증가. 연습 진입 paired 중앙값 +24.7ms 는 관찰 항목으로 보존.
- **성능 추적 처분**: `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING` = `MONITOR_NEXT_RELEASE` 유지(통합 릴리스에서 동일 조건 확인 후 처분·별도 성능 최적화 CMD 금지) · `LOWEND_PRACTICE_ENTRY_LATENCY_FOLLOWUP_PENDING` = `CLOSED_NOT_REPRODUCED` 유지 · `CMD-057 연습 진입 +2.7%` = 통합 릴리스 관찰 항목.
- **RC-01·통합 릴리스 추가 확인 경계**: 손상 원문 복구 후 `readStatus` 정상화 · 다른 탭 정상 파일 갱신 반영 · 메모리 내 유효 기록 비숨김 · `readStatus`/`readOnly` 의 저장 JSON·백업 정책 불변 · 상위 스키마 빈 기록 문구 “이 버전에서 확인 가능한 기록이 없습니다.” 검토 · 정상→읽기 전용 상태 전이 · 로컬 저장소 접근 불가와 서버 기능 미설정 동시 발생 시 서버·로컬 오류 안내 각각 정확히 표시 · 일시 서버 실패 문구는 운영 DB 접근 없는 모의 응답으로 실제 브라우저 표시 추가 검증 · 업적 정보 DOM·접근성 속성 비노출.
- **추적 상태**: `RECORDS_RESULT_MEMORY_LABEL_FOLLOWUP_PENDING` / `ACHIEVEMENTS_STATUS_NOTICE_FOLLOWUP_PENDING` / `RECORDS_CORRUPT_EMPTY_DISPLAY_FOLLOWUP_PENDING` / `SERVER_RECORDS_ERROR_MESSAGE_FOLLOWUP_PENDING` → **`FIXED_LOCAL — ACCEPTED`**(실제 배포·양쪽 라이브 검증 완료 후 `FIXED_LIVE`) · `NORMAL_MODE_RECORD_STATUS_FOLLOWUP_PENDING` = `DESIGN_PENDING` 유지 · `RC-03` = `IMPLEMENTED_LOCAL — ACCEPTED` · `RC-01` = `IMPLEMENTATION_APPROVED — QUEUED` · `RC-02·LC-04` = `DESIGN_ACCEPTED — QUEUED` · Web Locks 미지원 다중 탭 유실 위험은 기술적 미해결 유지.
- **다음 작업**: `CMD-20261225-058` — RC-01 타이틀 보스별 기록·업적 통합 조회 및 접근성 개선(`LOCAL_PRODUCT_CANDIDATE` · 기준 라이브 Beta 6.5.0 · 선행 후보 RC-03 `36edbc9` · worktree `/workspace/BBS_records_summary_ux_cmd058` · 브랜치 `tmp/records-summary-ux-cmd058` · 상태 `QUEUED — NOT_STARTED`). **이번 사이클은 기록·보고만 하고 착수하지 않는다.**
