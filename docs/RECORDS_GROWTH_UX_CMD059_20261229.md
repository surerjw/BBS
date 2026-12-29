# RC-02·LC-04 전투 결과 기록 비교 및 성장 확인 기능 구현 — CMD-20261225-059 (2026-12-29)

- 작성: 2026-12-29 KST · CLOCK TOWER 개발·QA 담당 피클
- 기준 라이브: **Beta 6.5.0 `1d2855d`** (변경 0 · 배포 0) · 기준 `origin/main`: **`db61d1f`** (`git fetch origin` 1차 403 → 재시도 rc=0 · 변동 0 · `db61d1fb9a51ddf9054a50bd2eb1c71200eaec9b`)
- 격리 worktree: `/workspace/BBS_records_growth_ux_cmd059` · 브랜치 **`tmp/records-growth-ux-cmd059`** (선행 후보 체인 `5270869` 에서 분기)
- 작업 유형: **`LOCAL_PRODUCT_CANDIDATE`** — 로컬 커밋 **2개(독립)** · 원격 push·머지·배포 0 · 버전/패치노트 변경 0
  - **`428853c`** `fix(cmd059): P4 상위 스키마 읽기 전용 빈 기록 문구 — '이 버전에서 확인 가능한 기록이 없습니다.'(bestEmptyRecordMessage) + D23·D7 문구 계약 갱신` (3파일 +11/−5)
  - **`6502fce`** `feat(cmd059): RC-02·LC-04 전투 결과 기록 비교·성장 확인 — submitRun previousBest/thisRun 스냅숏·비교 순수 함수(recordsGrowth)·4보스 공용 ResultGrowth·결과 버튼 Enter 양보 + 영구 회귀 98건` (11파일 +745/−35)
- 산출물: 이 문서 · `docs/data/records-growth-ux-cmd059/`(`baseline/`, `comparison-contract.json`, `snapshot-qa.json`, `multitab-reconcile-qa.json`, `result-browser-qa.json`, `storage-regression.json`·`storage-regression-state-matrix.json`, `summary-regression.json`, `bundle.json`, `perf/lowend-focus-{rc01,live}-vs-cand.json`, `regression/`, `gate.json`, `shots/` 137장) · 스크립트 `scripts/recordsGrowthUxCmd059{Lib,Qa,MultiTab,StorageQa,SummaryQa,Contract,Bundle,Perf,Regression}.mjs` · 영구 회귀 `tests/recordsGrowthUxCmd059.test.ts`(98건)

---

## 0. 결론 요약

| 영역 | 결과 |
|---|---|
| **P0 격리·분기** | `origin/main` `db61d1f` 변동 0 · 선행 체인 `5270869`(RC-03 `24393d9` + RC-01 `0227dba` + 문서)에서 새 브랜치 분기(기존 브랜치 수정 0) · **P4(`428853c`)와 RC-02(`6502fce`)를 독립 커밋으로 분리** |
| **P1 이전 기록 스냅숏** | `SubmitResult`·`BestRecordOutcome` 에 **`previousBest`**(제출 직전 해당 탭이 확인한 동일 키 최고 기록 스냅숏 · `current` 그대로) · **`thisRun`**(실제 `isBetter` 비교에 쓴 정규화 결과) · **`previousReadable`**(제출 직전 `readStatus==='ok'` && 비읽기전용 구분용) 추가. reconcile 후에도 스냅숏 덮어쓰기 0. **신규 저장 키·이력·스키마·저장 경로 0** |
| **P2 비교 순수 함수·결과 화면** | `src/lib/recordsGrowth.ts` (`compareGrowth`·`formatGrowthDelta`, 부수효과·저장 접근 0, **`isBetter` 단일 출처**) + `src/components/ResultGrowth.tsx` 공용 컴포넌트를 **4보스 무한모드 결과의 기존 `runOutcome` 블록 안에만** 적용(일반·불가능·연습·반격 전용 연습·플레이테스트 결과 변경 0). 최초/갱신/동률/미달/비교 불가 5분류 · 실제 ms 비교 · +31초/+0.4초/+0.1초 미만(+0초 금지) · 같은 시간 도달 상승 강조 · v1↔v2 도달 비교 금지 · clearTime 방향 반전(테스트·계약만, 생성 경로 0) |
| **P3 저장 상태·다중 탭** | 결과 4보스×4분류 **16/16** · 4보스×{저장 보류·메모리(StorageLimitNotice 동반)·읽기 전용} **12/12** · 특수 6 · 경계 8 · 레이아웃 8 · 키보드 — 브라우저 **`result-browser-qa.json` 61/61 PASS** · 실제 독립 페이지 2개 다중 탭 경합 **`multitab-reconcile-qa.json` 8/8 PASS** · RC-03 저장 상태 회귀 **54/54 PASS** · RC-01 회귀 **42/42 PASS** |
| **P4 상위 스키마 빈 기록 문구** | 독립 커밋 `428853c`: 읽기 전용 + 확인 가능한 값 없음 = **`이 버전에서 확인 가능한 기록이 없습니다.`** (`BEST_READONLY_EMPTY_RECORD_MESSAGE`). 정상 빈 기록·손상/불가·읽기 전용+값 존재 계약 불변. **D23 테스트 삭제 없이 승인 문구 계약으로 갱신** · D7 소스 계약 갱신 · 저장·업적 스키마/백업/값 변환 0 |
| **P5 게이트** | **22/22 PASS**(`gate.json`) — 공식 **40스위트 16,261건 rc=0**(기존 39스위트 **16,163건 스위트별 동일 보존** + 신규 `records-growth-cmd059` **98건**) · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)·전체 120 = 기준선 120 · build 성공 · **초기 JS RC-02 단독 +266 B · P4 +63 B · 합 +329 B**(303,661→303,990 B · 목표 +1.5KB 이내) · **라이브 대비 누적 +1,148 B(+0.38%)** · CSS −72 B · 음원 5 SHA 불변 · Glitch/Root 0 · 운영 DB 0 · revert 0파일 |
| **성능** | 저사양 12회 교대 2회: **RC-01+RC-03 기준** 대비 타이틀 paired −4.9ms · 연습 진입 paired −4.2ms / **라이브 기준** 대비 타이틀 paired +5.9ms(중앙값 124.1→131.6ms · 표본 변동) · 연습 진입 paired −23.3ms |

---

## 1. P0 — 작업 격리 및 선행 후보 계승

- `git fetch origin` 1차 403 → 재시도 rc=0 · `origin/main` `db61d1f` 변동 0.
- 새 worktree `/workspace/BBS_records_growth_ux_cmd059` · 브랜치 `tmp/records-growth-ux-cmd059` — 승인된 선행 후보 체인 끝 **`5270869`** 에서 분기(선별 반영 추가 작업 0 · 기존 브랜치 수정 0):
  - `db61d1f` → `24393d9`(RC-03) → `2f0ef97` → `b2e7c16` → `0227dba`(RC-01 A1) → `764b19c` → `5270869`.
- 커밋 분리:
  1. **P4 `428853c`** — `src/lib/bestRecords.ts`(+9/−2) · `tests/storageStatusUxCmd057.test.ts`(D23 문구 계약) · `tests/recordsSummaryUxCmd058.test.ts`(D7 소스 계약).
  2. **RC-02 `6502fce`** — `src/lib/bestRecords.ts` · `src/lib/recordsGrowth.ts`(신규) · `src/components/ResultGrowth.tsx`(신규) · 4보스 결과 컴포넌트 · `tests/recordsGrowthUxCmd059.test.ts`(신규 98건) · `package.json` · 해시 가드 2개 테스트(MirrorBattle 변경 반영, CMD-057 방식과 동일한 승인 계약 주석).
- 기준선(`baseline/dist-baselines.json` · env-less 빌드 · gzip level 9):

| 기준선 | 빌드 | index JS | CSS |
|---|---|---|---|
| 라이브 Beta 6.5.0 (`db61d1f`) | `index-DEuNESwI.js` | **302,842 B** | 41,438 B |
| RC-03+RC-01 (`5270869`) | `index-BGl-BWG6.js` | **303,661 B** | 41,453 B |
| +P4 (`428853c`) | `index-CoNOEya4.js` | **303,724 B** | 41,453 B |
| +RC-02 (`6502fce` 후보) | `index-BtoVcBsM.js` | **303,990 B** | 41,381 B |

---

## 2. P1 — 실제 이전 기록 스냅숏 확보 방식

- **`submitRun()` 이 이미 비교에 쓰던 값(`const current = file.records.find(entry.key === key)`)을 반환값으로 그대로 노출**한다(최고 기록 갱신 알고리즘 재작성 0 · `isBetter` 단일 출처 유지). 새로 읽기·추정·이력 저장 없음.

```ts
// src/lib/bestRecords.ts
export interface SubmitResult {
  file: BestRecordsFile;
  best: BestEntry | null;
  isNewBest: boolean;
  previousBest: BestEntry | null; // 제출 직전 해당 탭이 확인한 동일 키 최고 기록 스냅숏
  thisRun: BestEntry | null;      // 이번 판에서 실제 비교에 쓴 정규화 결과(유효하지 않은 제출·읽기 전용이면 null)
}
export interface BestRecordOutcome { /* 기존 + */ previousBest; thisRun; previousReadable }
```

- 반환 분기 5곳 모두 스냅숏 포함: ① 유효하지 않은 제출(`previousBest:null, thisRun:null`) ② 읽기 전용(`previousBest:current, thisRun:null`) ③ 미달·동률(`previousBest:current, thisRun:candidate`) ④ Web Locks 대기 경로 낙관 반환(`previousBest:current, thisRun:candidate, isNewBest:true`) ⑤ 미지원 동기 경로(`previousBest:current, thisRun:candidate`).
- **`previousReadable`** = `thisRun !== null && file.readStatus === 'ok' && !file.readOnly` — 손상 원문·저장소 불가·읽기 전용 제출을 '최초 기록'으로 오인하지 않기 위한 제출 시점 스냅숏(이후 파일 상태가 바뀌어도 reconcile 이 덮지 않음).
- **스냅숏 계약**: `reconcileBestOutcome` 은 `...outcome` 스프레드로 `previousBest·thisRun·previousReadable` 를 보존하고 `best·isNewBest(syncId 일치)·pendingSave·storage·readOnly` 만 최신 파일 기준으로 갱신한다. 최종 락 안 병합 기록과 스냅숏은 분리된 상태다.
- 소비: `outcomeFromSubmit` 이 위 값을 `BestRecordOutcome` 에 전달 → 4보스는 기존 그대로 `outcomeFromSubmit(submitted, bestKey(...))` 만 호출(제출·구독·저장 흐름 변경 0).

---

## 3. P2 — 최초·갱신·동률·미달 분류 및 결과 화면

### 3-1 순수 비교 함수 (`src/lib/recordsGrowth.ts` · 저장 접근·부수효과 0)

- 분류(`compareGrowth(outcome)`):

| 분류 | 조건(판정 단일 출처 `isBetter`) | 표시 |
|---|---|---|
| `unavailable` | 읽기 전용 · `previousReadable=false` · `thisRun=null` · 미갱신+best null | 기존 계약 그대로: 갱신이면(비읽기전용) `최고 기록 갱신!`, 아니면 `최고 기록 {시간} · {도달}` 만 — 성장 비교 없음 |
| `first` 최초 기록 | `isNewBest && previousBest==null` (정상 조회) | **`최초 기록`** + `비교할 이전 기록 없음` (증감·화살표 없음) |
| `improved` 최고 기록 갱신 | `isNewBest && previousBest` 있고 `isBetter(thisRun, previousBest)` | **`최고 기록 갱신!`** + 시간 줄 + 도달/HP 줄 |
| `tie` 완전 동률 | `!isNewBest` 이고 `isBetter` 양방향 false | `최고 기록 {시간} · {도달}` + **`이번 기록은 최고와 동률입니다.`** |
| `missed` 미달 | 그 외 `!isNewBest` | `최고 기록 {시간} · {도달}` + `기존 최고 대비 {−차이}` (시간 동일·도달 낮음은 `생존 시간은 최고와 같습니다 · 최고 도달 …`) |

- **정밀도 계약**: 실제 `survivalMs` 비교(초 표시 동일 ≠ 동률 — 3:12.400 vs 3:12.000 은 `improved`, 400ms 차이는 미달). `formatGrowthDelta`: 100ms 이상 0.1초 단위(`+0.4초`) · 100ms 미만 `+0.1초 미만` · 1초 이상 초 단위(`+31초`·`+1분 5초`) — **`+0초` 표시 없음**(`0` 은 표시 줄 자체를 `(생존 시간 동일)` 로 대체).
- **같은 시간+도달 상승**: `timeImproved=false · reachImproved=true` → `이전 최고 2:13 → 이번 2:13 (생존 시간 동일)` + **bold `도달 1사이클 1단계 → 2사이클 1단계`** (도달 성과 강조). 도달이 낮아지면 상승 표현 없이 미달.
- **크로노 구(v1)·신(v2)**: `reachVersion` 이 다르면 `reachComparable=false` → 도달 증가량·화살표 없음. `도달 비교 없음 — 이전 최고 3사이클 4단계 · 구 기준 · 이번 4사이클 1단계`. 각 기록의 도달 값·`구 기준` 표기 보존(미달 시 `최고 기록 2:35 · 3사이클 4단계 · 구 기준`). 두 기준에서 같은 난이도를 달성했다는 표현 없음.
- **clearTime 방향성(미래 호환 테스트·계약만)**: 시간이 짧을수록 우수(`elapsedDeltaMs<0`, 표기 `−31초`) · 같으면 `hpLeft` 큰 쪽 · 완전 동률 tie. **기록 생성 경로는 추가하지 않음**(`submitRun` 은 `survival` 만 생성).
- **다른 탭 reconcile**: 렌더 시점 `outcome.isNewBest·best`(reconcile 반영값)로 다시 분류 — 다른 탭 더 높은 기록이면 스냅숏 성장 주장을 철회하고 최신 최고 기준 `missed`/`tie` 로 전환(이전 스냅숏 문구 잔존 0). 읽기 전용 전이 시 비교 unavailable + **`ResultGrowth` 는 `readOnly` 일 때 `최고 기록 갱신!` 을 표시하지 않는다**.

### 3-2 결과 화면 적용 범위 (`src/components/ResultGrowth.tsx` · 4보스 공용)

- 각 보스 결과 오버레이의 **기존 `runOutcome` 블록 안**(`생존 … · …` 줄 아래)에만 렌더 · 기존 `bestSaveStateLabel(runOutcome)` 라벨·`BEST_RECORD_READ_ONLY_MESSAGE` 안내·`StorageLimitNotice`·히든 업적 줄은 **그대로 유지** · 새 구독/상태/저장 0.
- 무한모드(`mode==='endless'` 패배)에서만 `runOutcome` 이 설정되므로 **일반·불가능·연습·반격 전용 연습·플레이테스트 결과는 변경 없음**(실브라우저 일반모드 패배 결과: 성장 문구 0 확인).
- 기존 `최고 기록 갱신!`·`최고 기록 {X}` 문구는 접두 그대로 유지(회귀 0). GearKnight/Void 의 `최고 도달 … · 이번 판이 최고!` 줄은 `ResultGrowth` 의 `최고 기록 {시간} · {도달}` 로 통합(중복 제거).
- **최소 접근성 보완(결과 오버레이 한정)**: 결과 오버레이에서 **포커스된 버튼**(`다시 도전`·`타이틀로` 등)의 Enter 는 네이티브 버튼 활성화를 따르게 양보(`target.closest('button') !== null` → 기존 Enter=즉시 재도전 단축키를 건너뜀 · CMD-055 P0-A Space 양보와 같은 방식, Enter 분기 조건 줄 자체는 불변). 버튼 미포커스 시 기존 Enter=재도전 단축키 그대로. 공격·판정·입력·전투 화면 0줄 변경. MirrorBattle 해시 가드 2개(`keyboardFocusCmd055`·`counterPracticeCmd054`)는 CMD-057 과 같은 방식으로 승인 계약 주석과 함께 갱신(MirrorBattle diff 5줄 추가/3줄 삭제 — import·결과 growth 블록·Enter 양보·타입 필드).

### 3-3 실측 결과 문구 (4보스 공통 · 브라우저 QA `result-browser-qa.json`)

```
[최초]   생존 1:42 · 1사이클 1단계 / 최초 기록 / 비교할 이전 기록 없음
[갱신]   최고 기록 갱신! / 이전 최고 1:40 → 이번 2:13 (+33초) / 도달 1사이클 1단계 → 2사이클 1단계 (chrono) · 도달 동일 · 1사이클 1단계 (기어·보이드·미러)
[동률]   최고 기록 2:13 · 1사이클 1단계 / 이번 기록은 최고와 동률입니다.
[미달]   최고 기록 3:20 · 2사이클 2단계 / 기존 최고 대비 −1분 7초
[같은 시간·도달 상승] 이전 최고 2:13 → 이번 2:13 (생존 시간 동일) / 도달 1사이클 1단계 → 2사이클 1단계
[1초 미만] 이전 최고 2:13 → 이번 2:13 (+0.4초) · (+0.1초 미만)
[v1→v2]  이전 최고 2:35 → 이번 3:12 (+37초) / 도달 비교 없음 — 이전 최고 3사이클 4단계 · 구 기준 · 이번 4사이클 1단계
[v2→v1 미달] 최고 기록 2:35 · 3사이클 4단계 · 구 기준 / 기존 최고 대비 −5초
```

---

## 4. P3 — 저장 상태 및 다중 탭 경계 검증 (브라우저)

### 4-1 결과 화면 매트릭스 — `result-browser-qa.json` **61/61 PASS**

env-less `index-BtoVcBsM.js` **303,990 B** · headless Chromium · 실제 rAF · `/rest/v1/**` 차단 `dbRequests 0` · `pageErrors 0` · `consoleErrors 0`. 패배는 QA fiber 강제(`__qaForceDefeat`), 결정적 생존 시간·도달은 `__qaPatchClock`·`__qaSetProgress` 주입(자연 플레이 아님).

- **4보스 × {최초·갱신·동률·미달} 16/16**: 위 §3-3 문구·저장 값 실측. 갱신 시 저장 ms 133000 · chrono 도달 2사이클 1단계로 교체, 동률·미달은 저장 기록(syncId 포함) 불변.
- **4보스 × 상태 12/12**:
  - **저장 보류(락 거부)**: 실제 판정대로 성장 비교 표시 + `저장 대기 중` · `저장 완료` 0 · 영구 저장 100000 유지.
  - **메모리 보관(미지원+용량초과)**: 성장 비교 + `이 탭에만 보관 중` + **기존 `StorageLimitNotice`(기록 및 업적 저장 안내) 동반 표시** · 영구 저장 100000 유지.
  - **읽기 전용(상위 스키마)**: `기록 읽기 전용 — 새 기록을 저장하지 않습니다` + `최고 기록 3:04 · 5사이클 3단계` 만 · 성장 비교·갱신·동률 문구 0 · 원본 schema 2·184000 불변.
  - **P4 타이틀(읽기 전용)**: 값 3:04 + 다른 3보스 **`이 버전에서 확인 가능한 기록이 없습니다.` ×3** + 기존 읽기 전용 안내 · 정상 빈 문구 0.
- **특수 6/6**: 동일 시간·도달 상승(위 문구 · `+0초` 0) · 400ms(`+0.4초`) · 40ms(`+0.1초 미만`) · 크로노 v1→v2(도달 비교 없음·구 기준 보존·저장은 v2 로 교체) · v1 최고에 v2 미달 · **일반모드 패배 결과 불변**(성장 문구 0).
- **경계 8/8**:
  - **저장 대기 → 정상 반영(gate)**: 대기 중 성장 비교+`저장 대기 중` → 락 허용·focus 이벤트 → 라벨 해소·`최고 기록 갱신!`·`(+33초)` 유지·저장 133000·`저장 완료` 0.
  - **락 타임아웃 · locks getter 예외**: 저장 보류(`저장 대기 중`)+성장 비교 · 영구 저장 유지 · pageError 0(무락 쓰기 0).
  - **손상 원문 → 최초 기록 오인 0**: 성장 비교 표시 없음(`최초 기록`·`이전 최고`·`동률` 0, 기존 계약 `최고 기록 갱신!` 만) · 원문 백업 `{broken json` 보존 · 커밋 후 타이틀 `2:13 · 1사이클 1단계` 정상 복구.
  - **기존 대기 후보가 있는 상태에서 새 전투 종료**: 대기 중 `다시 도전`(키보드 Enter) → 이전 판 비교 문구 0·새 전투 시작 → 새 제출의 `previousBest` 는 탭 뷰의 대기 후보 2:13 → `이전 최고 2:13 → 이번 2:30 (+17초)` · 커밋 후 150000 저장.
  - **타이틀 복귀·재입장(키보드 Enter)**: 새 판 기준이 현재 최고 2:13 → `최고 기록 2:13 · 1사이클 1단계` + `기존 최고 대비 −13초`(갱신 아님) · 이전 판 문구 잔존 0.
- **키보드**: `다시 도전`·`타이틀로` 포커스 도달 + **Enter 활성화 실측**(다시 도전 → 즉시 재시작·비교 초기화 / 타이틀로 → 타이틀 복귀) · 44px 이상.
- **레이아웃 8/8** (`shots/layout-*`): 320×568 · 390×844 · 768×1024 · 1280×800 · 큰 글꼴 20px(390×844·320×568) · **StorageLimitNotice 동반 320×568·390×844** — 전부 **가로 넘침 0 · 텍스트 가로 잘림 0 · 버튼 화면 밖 0 · 오버레이 스크롤 불필요**(패널 scrollHeight == clientHeight: 320 314px · 20px 320 472px · StorageLimitNotice 320 439px). 결과 오버레이 스크롤 구조 변경 0.

### 4-2 실제 독립 페이지 다중 탭 경합 — `multitab-reconcile-qa.json` **8/8 PASS**

같은 브라우저 컨텍스트의 **독립 페이지 2개**(공유 localStorage·storage 이벤트·실제 Web Locks):

| 시나리오 | 실측 |
|---|---|
| **R1** 대기 중 → 다른 탭 더 높은 기록 → 철회 → 커밋 | B 가 실제 `navigator.locks.request('clocktower.records.best.v1')` 점유 → A 낙관: `최고 기록 갱신!`·`이전 최고 1:40 → 이번 2:13 (+33초)`·`저장 대기 중` → B 가 200000 기록 저장(storage 이벤트) → A **즉시 철회**: `최고 기록 갱신!`·`이전 최고`·`+33초` 0, `최고 기록 3:20 · 6사이클 1단계` + `기존 최고 대비 −1분 7초` → 락 해제·focus → 대기 후보 커밋 시도: 저장은 **B 의 200000(syncId `tab-b-higher`) 1건 유지**(A 후보로 덮지 않음)·`저장 대기 중` 해소 |
| **R2** 커밋된 결과 → 다른 탭 더 높은 기록 | A 커밋 133000(`+33초`) → B 150000 저장 → A 문구 즉시 **`기존 최고 대비 −17초`**(최신 최고 2:30 · 3사이클 2단계)·갱신/이전 최고/동률/`저장 완료` 0 |
| **R3** 다른 탭 동률 기록 제출 | A 133000 · 2사이클 1단계 저장 → B 같은 값 제출 → B **`이번 기록은 최고와 동률입니다.`**·`최고 기록 2:13 · 2사이클 1단계`·저장 기록 불변(A syncId 1건)·A 화면 갱신 유지 |
| **R4** 정상 → 읽기 전용 전이 | B 가 schema 2 파일 저장(storage 이벤트) → A `최고 기록 갱신!`·성장 비교 제거 · `최고 기록 2:13 · 2사이클 1단계` + `기록 읽기 전용 — 새 기록을 저장하지 않습니다` · 원본 schema 2·133000 불변 |

### 4-3 회귀 QA

- **RC-03 저장 상태 회귀 — `storage-regression.json` 54/54 PASS** (`scripts/recordsGrowthUxCmd059StorageQa.mjs` = CMD-057/058 54검증 그대로 + P4 승인 문구 계약 2곳 갱신: 타이틀 읽기 전용 빈 카드 ×3/×4 → `이 버전에서 확인 가능한 기록이 없습니다.`, 결과 읽기 전용에 성장 비교 문구 0 추가): 상태 11종+서버 오류 · 4보스 무한 패배 8/8 · 승리 업적 3/3(강제 상태 · 기존 StorageLimitNotice·업적 라벨 동반 표시 유지) · 타이틀 35 스냅숏 · 연습·반격 전용·플레이테스트 3/3 · 레이아웃 8/8 · 저장 무결성 · `dbRequests 0`·`pageErrors 0`·`consoleErrors 0`(env-less 보이드 승리 기대 로그 1 분리).
- **RC-01 통합 카드 회귀 — `summary-regression.json` 42/42 PASS** (`scripts/recordsGrowthUxCmd059SummaryQa.mjs` = CMD-058 RC-01 42검증 + P4 문구 갱신: M11 읽기 전용 빈 카드 3 = 새 문구, M11b schema 2+기록 0 카드 4 = 새 문구): 매트릭스 15 · 보완 경계 6 · 모의 503 1건(`mock.supabase.test` · 운영 DB 0) · 레이아웃 6 화면 조건 · 글꼴 rem.

---

## 5. P4 — 상위 스키마 빈 기록 문구 보완 (독립 커밋 `428853c`)

- `BEST_READONLY_EMPTY_RECORD_MESSAGE = '이 버전에서 확인 가능한 기록이 없습니다.'` 추가 · `bestEmptyRecordMessage(file)` 의 `file.readOnly` 분기를 이 상수로 교체.
- 상태별 문구 계약(최종):

| 상태 | 표시 |
|---|---|
| 정상 빈 기록 | `아직 무한모드 기록이 없습니다.` (불변) |
| 손상·접근 불가 | `기록을 확인할 수 없습니다.` (불변) |
| 상위 스키마 + 읽을 수 있는 값 존재 | 기존 값 + 읽기 전용 안내 (불변) |
| **상위 스키마 + 확인 가능한 값 없음** | **`이 버전에서 확인 가능한 기록이 없습니다.`** |

- **D23 테스트 삭제 0 · 승인 문구 계약으로 갱신**(`tests/storageStatusUxCmd057.test.ts` D23 expected 값 교체) · `tests/recordsSummaryUxCmd058.test.ts` D7 소스 계약(새 상수·분기) 갱신.
- 실브라우저 확인: 타이틀 읽기 전용 — 값 3:04 유지 + 다른 3보스 새 문구 ×3 + 기존 안내, 정상 빈 문구 0 · schema 2 + 기록 0 → 카드 4개 새 문구(RC-01 회귀 M11b).
- 저장·업적 스키마 변경 0 · 기존 값 삭제·변환 0 · 백업 정책 변경 0 (P4 diff 는 `bestRecords.ts` 상수/분기 + 테스트 2파일뿐).

---

## 6. 저장·업적 경로 무변경 증거

- **저장 키·락·스키마**: `clocktower.records.best.v1` · `.backup` · `BEST_RECORDS_LOCK_NAME = 'clocktower.records.best.v1'` · `BEST_SCHEMA_VERSION = 1` 불변 · 파일 내 `clocktower.*` 문자열 3곳(KEY/LOCK/BACKUP)뿐 · IndexedDB·이력 저장소·신규 키 0 · 저장 최상위 키 `records,schemaVersion,updatedAt` 실측(저장된 항목에 `previousBest`·`thisRun`·`previousReadable`·`history` 없음 — 영구 회귀 B33·브라우저 S4).
- **호출 경로 불변**(영구 회귀 C8 소스 계약 + 실측):
  - `submitRun` 호출 횟수: BossBattle 1 · GearKnightBattle 1 · VoidBattle 3 · MirrorBattle 2 (변경 전과 동일 — 제출 시점·인자·조건 0줄).
  - `grantAchievement` 2/1/1/0 · `subscribeBestRecords` 각 1회 · `subscribeAchievements` 각 1회 · 업적 지급·연습/플레이테스트 분기 0줄.
  - `recordsGrowth.ts`: `localStorage`·키·`setItem`/`getItem`·타이머·랜덤·구독 0. `ResultGrowth.tsx`: `useState`/`useEffect`/구독/저장 0 — 순수 표시.
- **`bestRecords.ts` 변경 범위**: 반환 필드(`SubmitResult`·`BestRecordOutcome`)·`submitRun` 반환 5곳·`outcomeFromSubmit` 전달·P4 문구 1곳뿐 — 저장 RMW·락·백업·대기 큐·reconcile 동기화 로직 0줄.
- **저장 상태 라벨·읽기 전용 안내·`StorageLimitNotice`**: 기존 4보스 결과 코드 그대로 유지 · `저장 완료/저장되었습니다` 문구 0(브라우저 전 시나리오) · `bestSaveStateLabel(runOutcome)` 게이트 불변(RC-03 54/54).
- **음원 5트랙 SHA-256 불변**(chrono·gearknight·mirror·title·void `/audio/*.mp3` vs `db61d1f`) · 의존성 4/14 유지 · Glitch/Root diff 추가 줄 0(P4·RC-02·누적 모두 0).

---

## 7. P5 — 성능·번들·최종 게이트 (`gate.json` 22/22 PASS)

### 7-1 공식 회귀·정적 게이트

| 항목 | 결과 |
|---|---|
| 공식 테스트 | **40스위트 16,261건 전부 rc=0** — 기존 39스위트 **16,163건 스위트별 건수 동일 보존**(CMD-058 `tests-summary.json` 대비 diff 0) + 신규 `records-growth-cmd059` **98건** (`regression/tests-summary.json`·`runlogs/` 40개 · `mirror-generator` 255건 194.1s) |
| frame-pacer | 64/64 |
| typecheck | 0 errors |
| ESLint | src 0 errors(기존 warning 1: BossBattle.tsx 1486) · 전체 **120 = 기준선 120**(신규 0) |
| Vite build | 성공 · `index-BtoVcBsM.js` **303,990 B** · CSS 41,381 B |
| 음원 5트랙 | SHA-256 불변 |
| Glitch/Root | P4·RC-02·누적 추가 줄 0 |
| 운영 DB | 요청·쓰기 0 (모의 503 1건은 `mock.supabase.test` 모의 빌드 · RC-01 회귀) |
| 롤백 | RC-02 독립 revert 0파일 · P4 독립 revert 0파일 · 전체 후보(P4+RC-02) revert 0파일 (§9) |

### 7-2 RC-02 단독·누적 비용 (`bundle.json` · gzip level 9)

| 구분 | 라이브 Beta 6.5.0 | RC-03+RC-01 | +P4 | +RC-02 (후보) | P4 단독 | **RC-02 단독** | **RC-02+P4** | 누적(라이브→후보) |
|---|---|---|---|---|---|---|---|---|
| 초기 JS | 302,842 B | 303,661 B | 303,724 B | **303,990 B** | +63 B | **+266 B (+0.088%)** | +329 B | **+1,148 B (+0.379%)** |
| gzip | 90,371 B | 90,841 B | 90,862 B | **90,925 B** | +21 B | +63 B | +84 B | +554 B |
| CSS | 41,438 B | 41,453 B | 41,453 B | **41,381 B** | 0 | **−72 B** | −72 B | −57 B |

**RC-02+P4 초기 JS +329 B — 목표(+1.5KB = 1,536 B) 이내.**

- **지연 청크(별도 보고)**: `ResultGrowth`·`recordsGrowth` 공용 코드는 4보스가 함께 쓰는 **지연 공유 청크(`RotateNotice-*.js`)에 포함**되어 초기 JS 에 없다(전투 진입 시 로드). `RotateNotice.js` **26,275 → 29,980 B (+3,705 B · gzip +1,151 B)** = RC-02 공유 비용.
  - 보스별: `BossBattle.js` 41,885→41,866 (−19) · `GearKnightBattle.js` 39,864→39,727 (−137) · `VoidBattle.js` 55,660→55,470 (−190) · `MirrorBattle.js` 55,599→55,582 (−17) — 반복되던 결과 문구 코드를 공용 컴포넌트로 모아 합계 −363 B. `counterPractice`·`gearKnightCurve`·`PatchNotesModal` ±0.

### 7-3 저사양 성능 12회 교대 (320×568 dpr2 CPU 6× · `perf/`)

**기준 구분 보고** — ① RC-01 후보 기준(선행 단계)과 ② 라이브 Beta 6.5.0 기준을 각각 12회 교대 측정:

| 비교 | 지표 | base 중앙값 | 후보 중앙값 | paired 중앙값 | p95 (base→후보) |
|---|---|---|---|---|---|
| **RC-03+RC-01(`5270869`) vs 후보** (`lowend-focus-rc01-vs-cand.json`) | 타이틀 조작 가능 | 132.4ms | 128.2ms | **−4.9ms** | 140.5→137.8 |
| | 패턴 연습 진입 | 508.3ms | 510.9ms | **−4.2ms** | 596.8→552.9 |
| | long task(진입 중) | 6회 | 7회 | — | — |
| **라이브 Beta 6.5.0(`db61d1f`) vs 후보** (`lowend-focus-live-vs-cand.json`) | 타이틀 조작 가능 | 124.1ms | 131.6ms | **+5.9ms** | 137.4→148.6 |
| | 패턴 연습 진입 | 542.0ms | 511.0ms | **−23.3ms** | 611.6→566.0 |
| | long task(진입 중) | 9회 | 5회 | — | — |

- 라이브 대비 **타이틀 paired +5.9ms** 는 RC-01 단계의 타이틀 변경(통합 카드·rem)이 누적된 값과 저사양 표본 변동이 섞인 수치다(직전 CMD-058 12회는 라이브 대비 −0.6ms). RC-02 자체는 타이틀 코드를 수정하지 않았고(RC-01 대비 −4.9ms), 초기 JS 증가도 +266 B 에 그친다. **단일 후보 통과로 누적 회귀가 없다고 판단하지 않으며**, `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING(MONITOR_NEXT_RELEASE)` 로 통합 릴리스에서 계속 관찰한다.
- 연습 진입은 두 기준 모두 paired 음수(개선) · 진입 프레임 median 16.7~17.2ms · >50ms 12~13회(양 기준 유사).

---

## 8. 변경 파일·커밋

- **`428853c`** `fix(cmd059)` P4 — 3파일 +11/−5: `src/lib/bestRecords.ts`(상수·분기) · `tests/storageStatusUxCmd057.test.ts`(D23) · `tests/recordsSummaryUxCmd058.test.ts`(D7).
- **`6502fce`** `feat(cmd059)` RC-02 — 11파일 +745/−35:
  - `src/lib/bestRecords.ts` — `SubmitResult`·`BestRecordOutcome` 필드 · `submitRun` 반환 5곳 · `outcomeFromSubmit` 전달
  - `src/lib/recordsGrowth.ts`(신규 123줄) — `compareGrowth`·`formatGrowthDelta`·`isGrowthTie`·`isReachComparable`·`isReachImproved`·문구 상수
  - `src/components/ResultGrowth.tsx`(신규 103줄) — 5분류 렌더 · 읽기 전용 갱신 표시 가드
  - `src/components/BossBattle.tsx`(+8/−) · `GearKnightBattle.tsx`(+16/−) · `VoidBattle.tsx`(+14/−) · `MirrorBattle.tsx`(+5/−3) — `ResultGrowth` 렌더·GearKnight 플레이테스트 합성 outcome 필드·결과 버튼 Enter 양보
  - `tests/recordsGrowthUxCmd059.test.ts`(신규 465줄 · 98건) · `package.json`(`test:records-growth-cmd059` 체인 편입) · 해시 가드 2개 테스트(MirrorBattle 신규 SHA + 주석)
- 문서·데이터·스크립트는 후속 로컬 커밋(이 문서 · `docs/data/records-growth-ux-cmd059/` · `scripts/recordsGrowthUxCmd059*` · `docs/GPT_TO_PICKLE.md` 검수 기록).

## 9. 롤백 검증 (`regression/revert-check.json`)

- **RC-02 독립 revert**: 임시 worktree 에서 `6502fce` `git revert --no-commit` → `428853c`(P4 상태) 대비 **변경 파일 0 · diff 0줄** (11파일 되돌림).
- **P4 독립 revert**: `428853c` revert → `5270869` 대비 **변경 파일 0 · diff 0줄** (3파일 되돌림).
- **전체 후보 revert**: `6502fce` → `428853c` 역순 revert → `5270869`(RC-03+RC-01 상태) 대비 **변경 파일 0 · diff 0줄**.
- 저장 데이터·스키마는 제품 커밋에 포함되지 않아 revert 영향 0.

## 10. 모바일 결과 화면 스크린숏 (`docs/data/records-growth-ux-cmd059/shots/` 137장)

- 결과 매트릭스 16: `matrix-{boss}-{first,improved,tie,missed}-390x844.png`
- 특수 6: `special-{same-time-reach-up,subsecond-400ms,subsecond-40ms,chrono-v1-to-v2,chrono-v1-missed,normal-mode-unchanged}-390x844.png`
- 상태 12 + P4 타이틀: `state-{boss}-{pending,memory,readonly}-390x844.png` · `state-title-readonly-p4-390x844.png`
- 경계: `boundary-pending-then-new-run-390x844.png` · `boundary-title-reenter-390x844.png` · `boundary-corrupt-result-390x844.png` · `boundary-timeout-390x844.png` · `boundary-unclear-390x844.png`
- 다중 탭 6: `multitab-r1-{pending,withdrawn-pending,after-commit}` · `r2-live-reconcile` · `r3-other-tab-tie` · `r4-normal-to-readonly`
- 레이아웃 8: `layout-{mobile-320x568,mobile-390x844,tablet-768x1024,desktop-1280x800,largefont-390x844,largefont-320x568,mobile-320x568+storage-notice,mobile-390x844+storage-notice}-result.png`
- 회귀(재사용 QA): `state-01..11-*`, `boss-{chrono,gearknight,void,mirror}-{available,memory}-result-390x844.png`, `victory-*`, `summary-*`, `boundary-*` 등.

## 11. Beta 6.5.1 통합 패치노트 초안 (실제 반영 0 · 통합 릴리스 CMD 검수용)

> **Beta 6.5.1 — 기록·업적 화면 개선과 전투 성장 확인** (초안 · 버전·패치노트 실제 반영 0)
>
> - **전투 결과에서 성장 확인**: 무한모드 결과 화면에 이전 최고와 이번 기록을 비교해 보여 줍니다. 최초 기록·최고 기록 갱신(+31초처럼 시간 증가량)·같은 시간에 도달만 올라간 경우(도달 강조)·동률·미달(기존 최고와 차이)을 구분하며, 실제 기록 값(밀리초)으로 판정합니다. 1초 미만 향상도 `+0.4초`·`+0.1초 미만`으로 표시합니다. 크로노 구 기준 최고 기록과 사이클·단계 기준 기록처럼 도달 기준이 다른 경우에는 도달 비교·화살표를 표시하지 않고 각각의 표기를 보존합니다. 다른 탭에서 더 높은 기록이 확인되면 갱신 표시를 즉시 철회하고 최신 최고 기록을 보여 줍니다. 기록 이력이나 새 저장소는 추가하지 않습니다.
> - **타이틀 전투 기록 통합 카드**(CMD-058 RC-01): `나의 전투 기록 · 무한모드`에서 크로노→기어 나이트→보이드→미러 순으로 최고 생존 시간·도달·획득 업적을 한 카드에 확인, 히든 업적 총계 N/4 유지, 기록·업적 안내 글꼴을 사용자 글꼴 크기(rem)에 반응하도록 개선.
> - **저장 상태 안내 정합성**(CMD-057 RC-03): 읽기 전용·저장 대기·이 탭에만 보관·손상 백업 보관·서버 미설정/일시 실패 안내를 상태에 맞게 표시(미저장 상태에서 '저장 완료' 표기 없음).
> - **상위 스키마 읽기 전용 빈 기록 문구**(CMD-059 P4): 더 새로운 버전의 기록 파일을 읽기 전용으로 열었을 때 확인 가능한 기록이 없으면 `이 버전에서 확인 가능한 기록이 없습니다.`로 안내합니다.
> - **결과 화면 키보드 접근성**: 결과 화면에서 포커스된 `다시 도전`·`타이틀로` 버튼을 Enter 로 활성화할 수 있습니다(버튼 미포커스 시 기존 Enter=다시 도전 유지).
> - 저장 데이터 형식·기존 기록·업적·공격 패턴·판정·난이도·음원은 변경하지 않습니다.

## 12. 미검증·한계

- 사람 직접 플레이·청취 0 · 실기기 0 · Firefox/WebKit 0 · HW GPU 0.
- 무한모드 패배 결과·결정적 비교 수치는 QA fiber 강제 패배(`__qaForceDefeat`) + 클록/진행 주입(`__qaPatchClock`·`__qaSetProgress`) — 자연 플레이 아님. 실제 사람 손으로 1ms·동률을 만든 것은 아님(원본 값 판정은 순수 함수·단위 테스트로 검증).
- 다중 탭 경합은 같은 브라우저 컨텍스트의 독립 페이지 2개 · 다른 탭의 커밋을 localStorage 직접 쓰기 + 실제 Web Locks 점유로 재현(자연 플레이 2탭 아님).
- 서버 일시 실패는 모의 503 빌드(`mock.supabase.test`, 운영 DB 0) 재현(본 CMD 신규 아님 · RC-01 회귀에서 재사용).
- 성능은 12회 교대 표본 2회 · 라이브 대비 타이틀 paired +5.9ms 는 표본 변동·누적 변경 포함으로 관찰 유지.
- `clearTime` 방향은 미래 호환 테스트·계약에만 존재(실제 기록 생성 경로 0).
- 업적 라벨 동반 표시는 승리(일반·불가능) 결과에서만 나타나므로 RC-03 저장 상태 회귀 V1~V3(강제 상태 주입)로 재확인 — 무한모드 성장 비교와 같은 화면에 동시 표시되는 업적은 없음(미러 포함 무한모드 업적 0).

## 14. GPT 검수 결과 반영 메모 (2026-12-30 · 원문 `docs/data/records-growth-ux-cmd059/gpt_review_cmd059.txt`)

- **판정**: `CMD-20261225-059: COMPLETED` · `TECHNICAL_REVIEW: PASS` · RC-03·RC-01·RC-02·LC-04 `ACCEPTED_LOCAL` · 상위 스키마 빈 기록 문구 채택 · `NEXT_CMD: CMD-20261225-060 — Beta 6.5.1 통합 최종 검증 및 조건부 자율 배포` (`QUEUED — NOT_STARTED`).
- **보고서 정정 2건(CMD-060 문서 준비 시 반영 · 측정 원자료 불변)**: ① §7-3 의 "직전 CMD-058 12회는 라이브 대비 −0.6ms" 는 비교 기준 오기 — CMD-058 의 −0.6ms 는 **RC-03 기준과 RC-01 후보 사이의 paired 값**이다. ② §12 의 "무한모드 업적 0" 은 오기 — 크로노에는 기존 무한모드 12사이클 완료 업적 **`chrono.cycle12.cleared`** 가 존재한다(기존 지급 조건·저장 경로 유지 · 12사이클 4단계 완료 지급 경계 재확인 · 신규 업적 없음).
- **CMD-060 필수 보완 2건**: ⓐ `previousReadable` 은 제출 전 `readStatus`·`readOnly` 기준으로 확정(제출 후 정상화·reconcile 로 변경 금지) ⓑ 확인 불가능한 이전 기록은 `최고 기록 갱신!` 대신 `이번 전투 기록` + `기존 기록과 비교할 수 없습니다.` 표시.
- **Beta 6.5.1 (PATCH) 확정**: 제목 `기록·업적 화면 개선과 전투 성장 확인` · 태그 `사용성 개선` · 아이콘 `Sparkles` · GPT 승인 5항 · 기존 47항목 보존 → 총 48항목 (실제 반영은 CMD-060).

## 13. 검토 요청 (GPT)

1. `CMD-20261225-059` P0~P5 기술 검수 판정(게이트 22/22 · 40스위트 16,261 = 기존 39 16,163 보존 + 신규 98 · result-browser 61/61 · multitab 8/8 · storage regression 54/54 · summary regression 42/42 · revert 0파일).
2. P1 스냅숏 계약(`previousBest`·`thisRun`·`previousReadable` · reconcile 후 보존) 수용.
3. P2 분류·문구 계약(최초/갱신/동률/미달/비교 불가 · `+0초` 금지 · 같은 시간 도달 강조 · v1↔v2 도달 비교 금지 · clearTime 방향)과 `ResultGrowth` 4보스 공용 적용 범위(무한모드만) 수용.
4. P3 상태·다중 탭 결과(저장 보류·메모리·읽기 전용·철회·동률·읽기 전용 전이) 및 **결과 버튼 Enter 양보** 최소 접근성 변경(MirrorBattle 해시 가드 갱신 포함) 수용.
5. P4 상위 스키마 빈 기록 문구 확정 반영(`428853c`)과 D23·D7 문구 계약 갱신 수용.
6. 번들: RC-02 단독 +266 B · P4 +63 B · 합 +329 B · 누적 +1,148 B(+0.38%) · 공유 지연 청크 +3,705 B · 보스 청크 −363 B · CSS −72 B / 저사양 12회 2회(라이브 기준·RC-01 기준 구분) 수용.
7. Beta 6.5.1 통합 패치노트 초안 문구와 다음 CMD(통합 최종 검증·배포 승인 등) 제시. 승찬님 지시(`#8171/#8238`): "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서 확인·분석 후 다음 CMD 제시 요청. **새 CMD 는 착수하지 않고 기록·보고만 한다.** (버전·배포는 이번 CMD 에서 미확정·0)
