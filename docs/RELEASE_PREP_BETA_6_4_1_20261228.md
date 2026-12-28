# Beta 6.4.1 릴리스 준비·배포·양쪽 라이브 검증 — 전투 효과음 및 기록·업적 저장 안정성 개선

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-28 (Asia/Seoul)
- 기준 라이브(직전 정상·롤백 기준): **Beta 6.4.0 `f8c1fd3`** · 배포 직전 `origin/main` **`3e743f0`** (`git fetch origin` 재시도 성공 · 변동 0)
- 작업 격리: worktree **`/workspace/BBS_beta_641_release_cmd026`** · 브랜치 **`tmp/beta-641-release-cmd026`** (`tmp/achievement-integrity-cmd025` **`dc7b965`** 기준 — 기존 CMD-024·025 worktree/커밋 무수정)
- 지시: GPT **`CMD-20261225-026`** (`docs/GPT_TO_PICKLE.md` 하단 · `docs/data/achievement-integrity-cmd025/gpt_review_cmd025.txt`) · 승찬님 자율 배포 위임(`memory/AUTONOMY.md` CLOCK TOWER 예외 — 검증·GPT 검수 통과·롤백 커밋 명시 조건)
- 통합 후보: CMD-024 A `7c48dd0`(미러 G1 SFX 정시) · B `09345b6`(기록·업적 백업 무결성) + CMD-025 A `da8dcfb`(업적 전용 Web Lock·저장 상태 UI) · B `67f86e7`(백업 가치 판정 보수화) + **CMD-026 P0 `80ecf77`**(읽기 경로 백업 락 보호) + 회귀·하네스·문서
- 상태: **P0 통과 → P1 통합 확인 → P2 게이트 17항 → P3 자율 배포 → P4 양쪽 라이브 스모크 → P5 문서·GPT 최종 검수**

---

## 0. 한 장 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0 배리어 경계 검증** | 수정 전(`dc7b965`)은 배리어로 의도 재현한 경쟁 순서에서 **가치 있는 백업 유실** 재현(업적·기록). 수정 후(`80ecf77`) 같은 경쟁 순서를 락 게이트로 재현해 **백업 유실 0·무락 백업 쓰기 0·요청 폭주 0·조건 2①/② 확인** — Node 32/32 + 실브라우저 11/11 + UI/구독 10/10 | `p0-backup-boundary.json` · `p0-backup-browser.json` · `ui-conditions.json` |
| **P1 최종 후보 통합** | `origin/main` `3e743f0`..릴리스 `de66fec` 소스 변경 = 허용 8파일뿐(`MirrorBattle`·`achievements`·`bestRecords`·`BossBattle`·`VoidBattle`·`GearKnightBattle`·`TitleScreen`·`PatchNotesModal`) · **`src/game/`·`public/` 0줄** · 음원 5트랙 SHA public=dist 불변 | `preserved.json` |
| **P2 릴리스 게이트** | typecheck 0 · eslint 0 errors · **27스위트 6,253건**(기존 26스위트 6,212 + 신규 41) · frame-pacer 64/64 · **G1 278/278 정시** · 업적 4페이지 다중 탭 `allPass` · p2-ui `allPass` · env-less build `index-BTZ5q8md.js` **288,566 B** · dist glitch 0 · DB 요청·쓰기 0 | `gate.json` · `runlogs/` · `browser/` |
| **P3 자율 배포** | 일반 fast-forward push `3e743f0..de66fec`(force 0, 12:17:07 KST) · Actions `Deploy to GitHub Pages` run **`52215706514` success**(completed 12:18:08 KST) | §3 |
| **P4 양쪽 라이브 스모크** | **Pages·Vercel 모두 `ok:true` 41/41** + 미러 G1 SFX 가상 rAF/AudioContext 프로브 **`allPass:true`** × 양쪽 · 스크린숏 각 8장 | `live/live-qa.json`·`live/vercel/live-qa.json` · `live/mirror-sfx-live.json`·`live/vercel/mirror-sfx-live.json` |
| **패치노트** | `Beta 6.4.1` · `PATCH` · `버그 수정` · `Wrench` · 「전투 효과음 및 기록·업적 저장 안정성 개선」 · `2026.12.28 12:04 KST` · GPT 확정 5항 원문 · 기존 39항목 유지 → **총 40항목** | §1-2 |
| **롤백 기준** | **Beta 6.4.0 `f8c1fd3`** / 배포 직전 `origin/main` **`3e743f0`** — 정확 절차 §5 | §5 |

---

## 1. P0 — 읽기 경로 동기 백업 쓰기 최종 경계 검증 (`80ecf77` 코드 · `a59c37c` 회귀)

### 1-1. 문제·권장 흐름 (GPT CMD-025 검수 §3)
`loadAchievements()`·`loadBestRecords()`는 동기 반환 API를 유지하되, 읽기 과정의 **백업 보존 쓰기**를 Web Locks 지원 환경에서 같은 배타 락 안에서만 수행하도록 보완했다. 백업 확보 전에는 성공 안내를 내지 않고(`확인 중`), 락 안에서 최신 원문·기존 백업을 재확인한 뒤에만 안전하게 백업을 쓴다.

- **수정 전 결함 재현(배리어)**: `scripts/beta641BackupBoundary.mjs`가 `dc7b965`의 `achievements.ts`·`bestRecords.ts`를 그대로 번들하고, `MockStorage.getItem` 훅(배리어)으로 "탭 A가 백업 키를 읽은 직후 ~ 쓰기 직전"에 탭 B의 저장 경로(미지 원문 raw Z 백업 + 정상 원문 Y 커밋)를 의도적으로 끼워 넣었다. 결과: A가 오래된 판정(raw X)으로 `BACKUP`을 덮어 써 **raw Z의 미지 정보(BETA-INFO / REC-BETA)가 KEY·BACKUP 어디서도 복구 불가**로 유실됨을 업적·기록 양쪽에서 재현.
- **수정 후 동작(`80ecf77`)**:
  - Web Locks 지원 환경: 읽기 경로는 동기 뷰 반환 + 백업 필요 시 **원문별 1회** 락 안 비동기 작업 예약(in-flight 1개·원문이 바뀌면 재예약). 락 안에서 최신 `KEY` 원문을 다시 읽어 백업 필요 여부를 재판정하고, 기존 `.backup` 가치 판정(`deepContains` 보수화 유지)을 다시 거쳐 안전할 때만 쓴다.
  - 락 거부·타임아웃(1000ms AbortSignal)·상태 불명확 → **무락 쓰기 0(fail-closed)**, 뷰 상태 `lock-failed`(성공 안내 금지), 반복 조회에도 추가 락 요청 0.
  - 이미 락을 보유한 저장 함수(`commitBatchInner`)는 같은 락을 다시 요청하지 않고 기존 동기 백업 확보만 쓴다(중첩 0).
  - `notifyLocal`이 보류 ops가 없을 때 최신 뷰를 다시 계산 → 백업 완료 안내가 구독자(타이틀 등)에게 정확히 전달. 대기열이 비면 타이머 잔존 0.
  - Web Locks 미지원(구형·Node) 환경만 기존 동기 백업 유지(기존 계약 보존).
  - 동일 보호를 `bestRecords.ts`에도 적용(대칭). `achievements.ts`·`bestRecords.ts` 외 저장 구조·스키마·키 변경 0.
- **조건 2①(탭 종료 한계 안내)**: `achievementSaveLimitHint()` 추가 — 결과 화면(3개 보스)·타이틀의 기존 저장 상태 라벨 아래에 한계 안내 한 줄.
  - `pending`: 「탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.」
  - `memory`: 「이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.」
  - 영구 저장 완료(`saved`) 상태에서는 표시하지 않음. 기존 라벨 문자열(`업적 저장 대기 중` / `업적을 이 탭에만 보관 중`)은 변경 0.
- **조건 2②(구독 중복 등록)**: `getAchievementSubscriberCount()`·`getBestRecordsSubscriberCount()`(진단용)를 추가하고, 실제 App 컴포넌트를 esbuild 진단 번들(`scripts/beta641SubDiagEntry.tsx`)로 마운트해 타이틀↔전투↔결과↔`다시 도전` 2회×3사이클 반복·재입장에서 **구독자 최대 1**임을 실측했다. 결과 화면 `useEffect(..., [])`·타이틀 `useEffect(..., [refreshBest])`(refreshBest는 `useCallback([])`) 모두 구독 해제 함수를 반환한다.

### 1-2. P0 필수 검증 8항 — 배리어 기반 경쟁 순서 의도 재현 (`docs/data/beta-641/release/p0-backup-boundary.json`)

`scripts/beta641BackupBoundary.mjs` (Node, MockStorage+MockLocks Web Locks 지원 환경, 탭 모듈 복사본 독립 import): **32/32 통과**. 수정 전 재현은 `prefix`, 수정 후는 `postfix`로 분리 기록.

| # | 필수 검증 | 합격 기준 | 결과(실측) |
|---|---|---|---|
| G1 | 오래된 원문 판정 이후 백업 쓰기 경쟁 | 가치 있는 백업 유실 0 | 락 게이트(배리어): A 대기(X) → KEY=Z·B 대기 → A 락 안 최신 Z 재확인·백업 → B present(쓰기 0). **BETA-INFO 보존·백업 쓰기 1회·초기 `확인 중`(성공 주장 0) → 완료 후 정확 안내·무락 0·중첩 0** |
| G2 | 서로 다른 보존 대상 원문 경쟁 | 복구 가능 정보 유실 0 | (a) 가치 있는 이전 백업 V 유지(쓰기 0·`이전 백업이 보존되어` 안내·원문 불변) (b) 대기 중 원문이 정상 Y로 바뀜 → 락 안 백업 불필요·쓰기 0·백업 V 유지·안내 null (c) 미지 원문 X·Z 경쟁 → 최신 Z 백업 보존·유실 0 |
| G3 | 락 보유 중 다른 탭 조회 | 무락 백업 교체 0 | 보유 중 대기만(백업 null·무락 0·`확인 중`) → 해제 후 백업 1회·무락 0 |
| G4 | 기존 백업 유지 상태에서 신규 저장 | 원문 무단 덮어쓰기 0 | KEY 불변·백업 V 유지(쓰기 0)·지급 보류(`array storage=memory·pendingSave=true`)·라벨 `업적을 이 탭에만 보관 중`·한계 안내 표시·무락 0 |
| G5 | 백업 작업 중 락 거부·타임아웃 | 무락 우회 0 | 거부: 백업 null·무락 0·성공 안내 금지·`실패` 안내·반복 조회 추가 요청 0. 타임아웃: **1004ms** 종료·AbortSignal 사용·무락 0·실패 안내 |
| G6 | 반복 조회·구독 알림 | 백업 요청 폭주 0 | 50회 연속 조회 → **락 요청 1·백업 쓰기 1**·구독 알림 1회·완료 후 추가 50회 → 추가 요청 0·추가 쓰기 0·**잔존 타이머 0** |
| G7 | 실패 후 복구 | 보류 데이터 정상 병합 | 백업 실패 → 원본 유지·보류 → 복구 후 백업 저장 + 보류 업적 병합 커밋·유한 재시도(4회)·무락 0·중첩 0 |
| G8/R5 | 상위 스키마 | 원문 변경 0 | 기록 schemaVersion 2: readOnly·안내 유지·원문 불변·백업 null·락 요청 0·쓰기 0·제출 거부 |
| +R1~R6 | 기록 대칭 경계 | — | R1 게이트 경쟁 Z 보존·쓰기 1 · R2 락 보유/해제 · R3 거부·타임아웃(1001ms) · R4 반복 50회 요청 1 · R5 상위 스키마 · R6 기존 백업 유지 중 제출 |

**수정 전(`dc7b965`) 재현 기록**: `prefix-ach`·`prefix-rec` — 배리어 1회 발화, B가 raw Z를 백업한 뒤 KEY가 정상 Y로 커밋된 상태에서 A가 stale 백업 상태로 raw X를 써서 **BETA-INFO/REC-BETA 유실(`valueLost:true`)**, 어느 키에서도 복구 불가.

### 1-3. 실브라우저(Chromium 독립 페이지) 검증 (`p0-backup-browser.json` · `scripts/beta641BackupBrowserP0.mjs`)
같은 컨텍스트의 독립 페이지들이 실제 `localStorage`·`navigator.locks`를 공유. **11/11 통과**.

- **A1 4페이지 동시 조회 5라운드**: 백업 원문 일치 5/5·KEY 불변 5/5·**백업 쓰기 총 1회(라운드별 [1,1,1,1,1])**·무락 백업 0·4페이지 모두 최종 성공 안내·운영 DB 요청 0.
- **A2 반복 조회 40회**: 락 요청 1·백업 쓰기 1·무락 0·최종 안내.
- **A3 다른 페이지가 락 보유 중 조회**: 대기만(백업 null·무락 0·`확인 중`) → 해제 후 백업 1회·최종 안내.
- **A4 락 거부**: 무락 백업 0·성공 안내 금지·실패 안내.
- **A5 상위 스키마(기록)**: 읽기 전용·원문 불변·백업 0·락 요청 0.
- **A6 기록용 — 수정 전 실브라우저 busy-wait 배리어 시도**: 배리어는 발화했으나 Chromium 같은 오리진 탭은 렌더러 메인 스레드를 공유해 busy-wait 중 다른 페이지 evaluate가 끼어들지 못함(`sawDone:false`, `browserBarrierAchieved:false`). 결정적 경쟁 순서 재현은 위 Node 배리어 하네스가 담당하고, 실브라우저에서는 락 직렬화(위 A1~A5)로 검증했다.

### 1-4. 조건 2 UI·구독·4보스·로딩 실브라우저 검증 (`ui-conditions.json` · `scripts/beta641UiConditions.mjs`, 최종 dist)
**10/10 통과**.

| 검증 | 결과 |
|---|---|
| 조건 2① 정상(기어 나이트 불가능 실제 승리 결과 화면) | `히든 업적 · 완벽한 톱니바퀴` 표시 · 커밋 후 대기 라벨/한계 문구 없음 · **업적 락 요청 1회**(읽기 경로 추가 락 0) · 오류 0 |
| 조건 2① 락 지연 | 즉시 `업적 저장 대기 중` + `탭을 닫기 전에 저장이 완료되어야 합니다…` · localStorage 쓰기 0 → 해제 후 커밋·두 문구 사라짐 |
| 조건 2① 락 거부 | `업적 저장 대기 중` + 한계 안내 · 쓰기 0 · 오류 0 |
| 조건 2① 용량 실패 | `업적을 이 탭에만 보관 중` + `이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.` · 쓰기 0 → 복구 후 커밋·문구 사라짐 |
| 조건 2② 실제 App 구독자 수 | 타이틀(ach 1·rec 1) → 전투(ach 1·rec 0: 결과 전까지 기록 구독 없음 — 설계) → 결과 → `다시 도전`×2 → 타이틀 복귀를 **3사이클** 반복: **ach 최대 1·rec 최대 1**(중복 등록 0) · 오류 0 |
| 4보스 × 재입장 2회 | 크로노·기어 나이트·보이드 `bossTurn`·미러 `거울의 수호자 미러`·캔버스 1·타이틀 복귀 8/8 · 오류 0·DB 0 |
| 타이틀 최초 조작 가능 시각(실시간) | 데스크톱 **58ms** · 저사양 모바일 모사(390×844·CPU 4x 스로틀) **259ms** · 오류 0·넘침 0 |
| 대기열 비어 있을 때 락 요청 | 정상 타이틀 로드에서 업적/기록 락 요청 **0**(양쪽 뷰포트) |
| Glitch 0·버전 | `Beta 6.4.1` · `glitch`/`글리치` 0 |

### 1-5. 영구 회귀 테스트 (`tests/beta641BackupBoundary.test.ts` · `npm run test:beta641-backup-boundary`)
**41건 통과** — G1~G8·R1~R5·레거시 동기 폴백 계약·`achievementSaveLimitHint`(pending/memory/null)·subscribe/unsubscribe(중복 해제 안전·구독자 0·알림 폭주 0) 포함. 기존 CMD-024/025 테스트 41·121건은 **삭제·완화 0** — Web Locks 환경의 비동기 백업 완료를 `waitFor`/재조회로 기다리도록 같은 단언만 유지(`tests/recordsBackupIntegrity.test.ts`·`tests/achievementIntegrity.test.ts`·`tests/recordsWebLocks.test.ts`·`scripts/commonFixesCmd025AchievementMultiTab.mjs` A6).

---

## 2. P1 — 최종 후보 통합 확인 (`preserved.json`)

- 기준 `origin/main` **`3e743f0`** · 후보 `dc7b965` → 릴리스 `de66fec`. `git diff origin/main..de66fec --stat -- src`: **8파일뿐** — `MirrorBattle.tsx`(+33/−5: G1 SFX), `achievements.ts`, `bestRecords.ts`, `BossBattle.tsx`·`VoidBattle.tsx`·`GearKnightBattle.tsx`(저장 상태·한계 안내 최소 UI), `TitleScreen.tsx`(저장 상태·한계 안내·버전), `PatchNotesModal.tsx`(+14: Beta 6.4.1 항목).
- **`src/game/`·`public/` diff 0줄**(`preserved.json.gameAndPublicDiffLines=0`). 4보스 공격 패턴·판정·난이도·렌더러·BGM·60Hz 페이서 변경 0.
- 음원 5트랙 SHA-256(public=dist, CMD-025 기준선과 동일): title `280d1dba…fc06` · chrono `244c7506…3f0f` · gearknight `26bad07e…9bc7` · void `649d5956…334a` · mirror `dac87311…08dd`.
- dist `glitch|글리치` **0파일**. 운영 DB 요청·쓰기 0(전 하네스 `/rest/v1/**` 차단·기록 0).

---

## 3. P2 — 릴리스 최종 검증 (`gate.json` · `runlogs/`)

| # | 게이트 | 결과 |
|---|---|---|
| 1 | typecheck | exit 0 |
| 2 | eslint `src` | 0 errors · 기존 warning 1(`BossBattle.tsx:1265` exhaustive-deps, 기준선 동일)·신규 0 |
| 3 | 단위 테스트 | **27/27 스위트 6,253건 통과** = 기존 26스위트 6,212 + 신규 41 (`npm-test.log`, rc 0) |
| 4 | frame-pacer | **64/64** |
| 5 | env-less `vite build` | 성공 — `index-BTZ5q8md.js` **288,566 B**(gzip 86.27 kB) · CMD-025 283,513 대비 **+5,053 B(+1.78%)** · Beta 6.4.0 269,957 대비 +18,609 B(+6.89%) · `PatchNotesModal-BZdTiBbU.js` 48,413 B(+966) · `GearKnightBattle-CMNwPqik.js` 33,659 · `BossBattle-BeJXOwW_.js` 35,713 · `VoidBattle-Cq2Yp9mX.js` 49,504 · `MirrorBattle-CLqiBdV8.js` 54,156 · CSS 38,042 B |
| 6 | 미러 G1 SFX 정시 (`g1-sfx.json`) | **G1 278/278 정시**·지연 0·누락 0·중복 0·maxLag 0 · V1 34/34·C1 90/90·M1 94/94·`allPass:true` |
| 7 | 업적 4페이지 다중 탭 재검증 (`browser/multitab.json`) | `allPass:true` — A1 30/30 · A2 30/30 · A3 20/20 · A4 10/10 · A5 20/20 · A6 10/10(거짓 성공 안내 0) · A7 10/10 · A8 종료 5·새로고침 3/3 · B1 락 거부 · B2 락 타임아웃 · C 미지원(기존 폴백 한계 [1,2,1,1,1] 실측 — 완전 안전 주장 안 함) |
| 8 | 기존 p2 UI (`browser/p2-ui.json`) | `allPass:true`(정상·락 지연·락 거부·용량 실패·타이틀 복원·미획득 히든 사전 노출 0·오류 0·DB 0) |
| 9 | 영구 회귀 유지 | 기록 Web Locks 197 · 백업 무결성 41 · 업적 무결성 121 · 신규 경계 41 — 전부 통과 |
| 10 | 4보스 교차·재입장 | `ui-conditions.json` 4보스×2사이클 PASS · 오류 0·DB 0 |
| 11 | 조건 2 UI/구독 | `ui-conditions.json` 10/10 |
| 12 | 타이틀 로딩·성능 | 데스크톱 58ms·저사양 모바일 모사 259ms·정상 로드 락 요청 0·대기열 idle 잔존 타이머 0(Node G6) |
| 13 | 음원 5트랙 SHA | public=dist 및 CMD-025 기준선과 동일 |
| 14 | 운영 DB 요청·쓰기 0 | 전 하네스 기록 0 |
| 15 | `src/game`·`public` 0줄 | `preserved.json` |
| 16 | dist Glitch 0 | 0파일 |
| 17 | 버전·패치노트 | `TitleScreen` `Beta 6.4.1` · `PatchNotesModal` 최상단 확정 5항·`2026.12.28 12:04 KST`·총 40항목 |

---

## 4. P3 — 자율 배포

- `git fetch origin` 재확인 → `origin/main` `3e743f0`(변동 0) · `git merge-base --is-ancestor origin/main HEAD` 성공(**fast-forward 가능**).
- push: `3e743f0..de66fec HEAD -> main` (**일반 fast-forward push**, force 0 · 태그 조작 0 · **12:17:07 KST**).
- GitHub Actions `Deploy to GitHub Pages` run **`52215706514`** — created 12:17:12 KST · build job success 12:17:18–12:17:42(Checkout·Node·Install·Typecheck·Build) · deploy 12:17:57–12:18:08 → **`success` / completed 12:18:08 KST**.
- Pages 배포본: `index-zEIHEk1p.js` **413,095 B**(Supabase env 빌드 · SHA-256 `2c62cae8…8ab4a` · `has641:true, has640:false`) · `PatchNotesModal-BaM2KhDW.js`.
- Vercel 배포본: `index-BTZ5q8md.js` **288,566 B**(로컬 env-less 빌드와 SHA-256 `e75047b2…88631` **바이트 동일**) · `PatchNotesModal-BZdTiBbU.js` · `MirrorBattle-CLqiBdV8.js`(로컬과 **바이트 동일**). Pages의 `MirrorBattle-DB5B9Sjz.js`는 사이트별 index 청크 해시 참조(`./index-zEIHEk1p.js` vs `./index-BTZ5q8md.js`)만 다른 **정규화 후 바이트 동일**.
- **릴리스 게시 시작 시각 `2026.12.28 12:04 KST`**(패치노트 최상단 = 버전·패치노트 편집 시점, `#8259` `YYYY.MM.DD HH:MM KST`).

---

## 5. P4 — 양쪽 라이브 스모크 (Pages & Vercel)

### 5-1. 실시간 라이브 QA — `scripts/beta641LiveQa.mjs` → `live/live-qa.json` · `live/vercel/live-qa.json`
**Pages `ok:true` 41/41 · DB 쓰기 0 · GET 8 · 오류 0 · 실패 요청 0 · 스크린숏 8장** / **Vercel `ok:true` 41/41 · DB 쓰기 0 · GET 0 · 오류 0 · 실패 요청 0 · 스크린숏 8장**.

| # | 항목 | Pages | Vercel |
|---|---|---|---|
| 1 | HTTP 200 · 타이틀 `Beta 6.4.1`(이전 `Beta 6.4.0` 미표시) · 번들에 6.4.1 포함·6.4.0 없음 · Glitch 0 | PASS | PASS |
| 2 | 패치노트 최상단 `Beta 6.4.1`·「전투 효과음 및 기록·업적 저장 안정성 개선」·`버그 수정`·`2026.12.28 12:04 KST`·**확정 5항**·**총 40항목**(직전 39 유지·소급 0) | PASS | PASS |
| 3 | 패치노트 동적 로딩 **0 → 1 → 재열기 누적 1** | PASS | PASS |
| 4 | 4보스 로스터·초상·Glitch 0 | PASS | PASS |
| 5 | 기어 나이트 불가능 진입(S1 `throw+chain`·캔버스 480²)·보통 재입장 아레나 캐시 추가 0·패턴 연습 회전기어 | PASS | PASS |
| 6 | 모바일 390×844 넘침 0·캔버스 358²·전투 진입 | PASS | PASS |
| 7 | 음원 5트랙 크기·길이(`mirror.mp3` 950,482 B **59.35초**·gearknight 87초·chrono 87·title 87·void 89.21) | PASS | PASS |
| 8 | 로컬 최고 기록 복원(2사이클 3단계) · **히든 업적 복원**(`히든 업적 1/4 · 완벽한 톱니바퀴`) | PASS | PASS |
| 9 | **읽기 경로 백업(라이브)**: 미지 기록 원문 시드 → 타이틀에 `알 수 없는 기록 1건을 제외했습니다(원본은 백업에 보관).` 표시·`.backup` = 원문·원본 KEY 불변 | PASS | PASS |
| 10 | **백업 실패 안내(라이브)**: 백업 키 쓰기 예외 주입 → `알 수 없는 기록 1건을 제외했습니다. 원본 백업에 실패했습니다.`·성공 문구 0·백업 키 null | PASS | PASS |
| 11 | **실제 독립 다중 탭(라이브 번들 2페이지 동시)**: 미지 업적 원문 → `.backup` = 원문·KEY 불변·DB 쓰기 0·새 오류 0 | PASS | PASS |
| 12 | **미러 전투 진입** `거울의 수호자 미러`·Glitch 0 · **MirrorBattle 청크** = 로컬 릴리스 빌드와 정규화 바이트 동일(Vercel 원본 SHA 동일) | PASS | PASS |
| 13 | 콘솔·페이지 오류 0 · 실패 요청 0 · **운영 DB 쓰기 0**(실시간 GET 8 / 0 — 읽기만) | PASS | PASS |

### 5-2. 미러 G1 SFX 라이브 가상 rAF/AudioContext 프로브 — `scripts/beta641MirrorLiveProbe.mjs` → `live/mirror-sfx-live.json` · `live/vercel/mirror-sfx-live.json`
배포본을 가상 rAF·가상 AudioContext로 구동해 실제 미러 발사음 이벤트(`fired` 추가 프레임)와 활성 시작 프레임·노이즈 버스트를 대조. **양쪽 모두 `allPass:true`**.

| 시나리오 | 결과(Pages / Vercel 동일) |
|---|---|
| G1 보통 2단계(노이즈 버스트 28회 관측) | expected 18 · **onTime 18** · delayed 0·missed 0·duplicates 0 |
| G1 일시정지/복귀 | delayed 0·missed 0 |
| G1 히트스톱 | delayed 0·missed 0 |
| C1·V1·M1·재도전 초기화 | C1 5/5 · V1 3/3 · M1 10/10 · 재도전 18/18 · 지연·누락 0 |
| M1 어려움 4단계(2차 활성 포함) | 13/13 · 지연·누락 0 |

### 5-3. 대표 스크린숏
- `docs/data/beta-641/live/01-title-beta641.png` — 타이틀 `Beta 6.4.1`
- `docs/data/beta-641/live/02-patch-notes-beta641.png` — 패치노트 `Beta 6.4.1`(확정 5항)
- `docs/data/beta-641/live/08-mirror-battle-beta641.png` — 미러 전투 화면(+`04-gearknight-impossible-battle.png`·`05-gearknight-practice-rotor.png`·`03-boss-roster-beta641.png`·모바일 2장)
- Vercel 동일 8장: `docs/data/beta-641/live/vercel/`

---

## 6. 롤백 기준·절차 (GPT CMD-20261225-026 최종 검수 정정 반영)

- **롤백 기준: Beta 6.4.0 `f8c1fd3` / 배포 직전 `origin/main` `3e743f0`**.
- Beta 6.4.1은 **단일 PATCH 릴리스**로, CMD-024 A/B + CMD-025 A/B + CMD-026 P0 코드 + 테스트·문서가 한 트리에 있다(커밋 `7c48dd0`·`09345b6`·`da8dcfb`·`67f86e7`·`80ecf77`·`a59c37c`·`08535c3`·`de66fec`·`a8254d8` 및 이 검수 기록 커밋). 전체 롤백은 **Beta 6.4.0과 동일한 `src`·`package.json`·테스트 체인**으로 되돌린다.

```bash
# 0) 최신 main에서 시작, force push 금지
git fetch origin && git switch -c revert/beta-641-to-640 origin/main
# 1) 실제 포함된 코드·테스트 커밋 목록을 모두 확정한다(일부만 되돌리지 말 것)
git log --oneline 3e743f0..origin/main
# 2) 이번 릴리스 범위 커밋을 시간 역순으로 revert 준비(충돌 시 해결)
git revert --no-commit <최신 커밋> ... <dc7b965 바로 다음 커밋>
# 3) revert 준비 이후 스테이징된 변경을 기준 커밋과 검증한다(아직 커밋 전이므로 --cached 사용)
git diff --cached 3e743f0 -- src public package.json tests   # 출력 0줄이어야 함
git diff -- src public package.json tests                    # 스테이징되지 않은 변경 0줄 확인
# 4) 커밋 → 일반 fast-forward push(force 0) → Actions success → Pages·Vercel Beta 6.4.0 확인
git commit -m "revert: Beta 6.4.1 -> Beta 6.4.0 (f8c1fd3 / 3e743f0 기준)"
git push origin HEAD:main
```
- **추가 조건(GPT 검수)**: ① 향후 다른 업데이트가 추가되었다면 해당 후속 변경은 보존한다 ② 역사 문서·QA 원자료(`docs/data/beta-641/`·`scripts/beta641*`)는 보존한다 ③ 테스트 스크립트와 `package.json`의 테스트 체인 정합성을 확인한다(이후 시점의 부분 롤백 시 `package.json` 전체 복원 금지 — 이번 CMD의 `test:*` 항목만 수동 제거) ④ 롤백을 위해 실제 사용자의 `localStorage`나 기존 업적을 삭제하지 않는다 ⑤ **Beta 6.4.0으로 롤백할 경우 이미 해결했던 다중 탭 업적 경합·읽기 경로 백업 경합이 다시 노출될 수 있음을 장애 대응 문서에 명시**한다.
- 현재 정상 운영 중이므로 실제 롤백은 진행하지 않는다.

## 7. 미검증 유지

사람 직접 플레이·청취 0 · Android/iOS 실기기 0 · Firefox/WebKit 0(Chromium만 설치) · 하드웨어 GPU 0 · 물리 120/144Hz 0 · 실제 Supabase 쓰기 0(읽기 GET만) · 10분 단일 자연 생존 미달 · Web Locks 미지원 환경의 동시 저장은 기존 best-effort 폴백 한계(완전 안전 주장 안 함, `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`) · 혼합 버전(구버전 탭 + 신버전 탭) 경합은 별도 범위로 기록만 함.
