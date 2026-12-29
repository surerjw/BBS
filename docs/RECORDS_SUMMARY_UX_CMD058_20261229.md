# RC-01 타이틀 보스별 기록·업적 통합 조회 및 접근성 개선 — CMD-20261225-058 (2026-12-29)

- 작성: 2026-12-29 KST · CLOCK TOWER 개발·QA 담당 피클
- 기준 라이브: **Beta 6.5.0 `1d2855d`** (변경 0 · 배포 0) · 기준 `origin/main`: **`db61d1f`** (`git fetch origin` 1차 403 → 재시도 rc=0 · 변동 0 · `db61d1fb9a51ddf9054a50bd2eb1c71200eaec9b`)
- 격리 worktree: `/workspace/BBS_records_summary_ux_cmd058` · 브랜치 **`tmp/records-summary-ux-cmd058`**
- 작업 유형: **`LOCAL_PRODUCT_CANDIDATE`** (RC-01) — 로컬 커밋 **`0227dba`** (RC-01 독립 커밋 · 원격 push·머지·배포 0 · 버전/패치노트 변경 0)
- 선행 후보 반영: RC-03 승인 제품 커밋 `36edbc9` → cherry-pick `24393d9` (트리 동일: `git diff 36edbc9^{tree} 24393d9^{tree}` 0), CMD-057 보고·검수 문서 `73d33f5`→`2f0ef97`, `9f6fd36`→`b2e7c16` (둘 다 트리 동일) — 기존 실험 브랜치 통째 merge 0
- 산출물: 이 문서 · `docs/data/records-summary-ux-cmd058/`(`baseline/`, `candidate-comparison.json`, `records-summary-qa.json`, `navigation-qa.json`, `storage-regression.json`, `storage-regression-state-matrix.json`, `bundle.json`, `perf/lowend-focus.json`, `regression/`, `gate.json`, `shots/` 95장) · 스크립트 `scripts/recordsSummaryUxCmd058{StorageQa,Qa,Nav,Bundle,Perf,Regression}.mjs` · 영구 회귀 `tests/recordsSummaryUxCmd058.test.ts`(55건)

---

## 0. 결론 요약

| 영역 | 결과 |
|---|---|
| **P0 격리·선별 반영** | `origin/main` `db61d1f` 변동 0 · RC-03 제품 `36edbc9` 를 새 브랜치에 cherry-pick(`24393d9`, 트리 동일) · CMD-057 문서 2건도 cherry-pick(`2f0ef97`·`b2e7c16`, 트리 동일) · **RC-01 은 독립 커밋 `0227dba`** (RC-03 과 분리) |
| **P1 통합 카드** | 타이틀 `최고 생존 기록 · 무한모드` → **`나의 전투 기록 · 무한모드`** · 4보스 통합 카드(보스 순서 **크로노→기어 나이트→보이드→미러** 통일) · 보스명(h3)·무한모드 최고 생존(`formatDuration`)·도달(`formatReach`, 크로노 구 기준 유지)·**획득 업적(획득분만)**·저장 상태 안내 유지 · 기존 구독 데이터 재사용(신규 조회·구독·저장 0) |
| **중복 제거·비노출** | 기존 히든 업적 칩 목록 제거(통합 카드와 중복 표시 0) · **기존 획득 총계 `히든 업적 N/4` 보존** · 미획득 업적 이름·ID·조건·분모 DOM/접근성 속성 **0**(0종·1종·4종 실측) |
| **P2 모바일·접근성** | **후보 A1 채택 · A2 미채택**(실측 비교: A2 링크 2동작 vs A1 PageDown 1~2회, 320·20px 줄바꿈으로 기록 영역 +52/+54px·320 PageDown 2→3 악화, 도전 Tab 10→11·초기 JS +763 B) · 시맨틱 `ul/li/h3` · 기록·업적 영역 고정 11px/10px **7+1곳 rem 전환**(20px root: 11→13.75px·업적 줄 15px) · Tab 순서·포커스 가림 0 · 키보드 보스전 도전/패턴 연습 정상 |
| **P3 통합 검증** | CMD-057 54검증 재사용 **54/54 PASS**(헤딩 선택자·출력 경로만 변경) · RC-01 신규 **42/42 PASS**(매트릭스 15·보완 경계 6+모의 서버·레이아웃 6 화면 조건·글꼴) · 접근성·동선 **24/24 PASS** · `dbRequests 0`·`pageErrors 0`·`consoleErrors 0`(모의 503 기대 로그 1 분리) |
| **P4 게이트** | **20/20 PASS** — 공식 **39스위트 16,163건**(기존 38스위트 16,108건 스위트별 동일 + 신규 55건) · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)·전체 120 = 기준선 120 · build 성공 · **RC-01 초기 JS +14 B(303,647→303,661 B · 목표 +1.5KB 이내)** · **누적 +819 B(+0.27%)** · 음원 5 SHA 불변 · Glitch/Root 0 · DB 0 · revert 0파일 |
| **성능** | 저사양 12회 교대(RC-03 대비): 타이틀 128.1→124.5ms(paired −0.6ms) · 패턴 연습 진입 506.4→510.1ms(paired −3.2ms) — 회귀 없음 |

---

## 1. P0 — 작업 격리 및 선행 후보 보존

- `git fetch origin` 1차 403 → 재시도 rc=0 · `origin/main` `db61d1f` 변동 0.
- 새 worktree `/workspace/BBS_records_summary_ux_cmd058` · 브랜치 `tmp/records-summary-ux-cmd058` (`db61d1f` 기준).
- 선별 반영(브랜치 통째 merge 0):
  - `36edbc9` (RC-03 승인 제품) → **`24393d9`** — `git diff 36edbc9^{tree} 24393d9^{tree}` **0줄**.
  - `73d33f5` (CMD-057 보고·QA 원자료) → **`2f0ef97`** · `9f6fd36` (CMD-057 GPT 검수·CMD-058 원문) → **`b2e7c16`** — 각 트리 diff **0줄**.
- RC-01 변경은 **`0227dba`** 단일 독립 커밋(RC-03 과 분리) — 4파일 +278/−35 (`src/components/TitleScreen.tsx` · `src/lib/records.ts` · `tests/recordsSummaryUxCmd058.test.ts` · `package.json`).
- 기준선 (`baseline/dist-baselines.json`):

| 기준선 | 빌드 | index JS | CSS |
|---|---|---|---|
| 라이브 Beta 6.5.0 (`db61d1f` env-less = Vercel 번들) | `index-DEuNESwI.js` | **302,842 B** | 41,438 B |
| RC-03 승인 로컬 후보 (`36edbc9` 빌드) | `index-CziPlJmy.js` | **303,647 B** | 41,400 B |
| RC-01 후보 (`0227dba` 빌드) | `index-BGl-BWG6.js` | **303,661 B** | 41,453 B |

---

## 2. P1 — 기록·업적 통합 카드 구현

### 2-1 타이틀 정보 구조 개선 내용 (`src/components/TitleScreen.tsx`)

- 섹션 제목: `최고 생존 기록 · 무한모드` → **`나의 전투 기록 · 무한모드`** (기존 섹션 위치·스타일 유지, 새 블록·모달 0).
- 4보스 카드(기존 grid 재구성 · `<div>` → 시맨틱 **`<ul>`/`<li>`** · 보스명 **`<h3>`**):

```
크로노
3:04 · 5사이클 3단계
획득 업적 · 시간의 틈새 · 영원의 지배자     ← 획득분이 있을 때만(없으면 줄 자체 생략)

기어 나이트
3:21 · 6사이클 4단계
획득 업적 · 완벽한 톱니바퀴

보이드
5:36 · 11사이클 4단계
획득 업적 · 사건의 지평선

미러
5:00 · 7사이클 2단계
```

- **보스 순서 통일**: 기존 `gearknight → chrono → void → mirror` → **`chrono → gearknight → void → mirror`**(보스 선택·난이도 선택과 동일).
- **데이터 출처(기존 데이터·기존 함수만)**: `bestFor(id)`(기존 `getBestRecord` 4회 그대로) · `formatDuration(best.survivalMs)` · `formatReach(id, best.cycle, best.stage, best.reachVersion)`(크로노 v1 **`구 기준`** 표기 그대로 · v1 cycle1 `1사이클 N단계`) · `bestEmptyMessage`(기존 `bestEmptyRecordMessage(file)` 두 곳 유지) · `hiddenUnlocks`(기존 `unlockedAchievements()`)을 **보스별 `filter`** · `achievementName(unlock.id)` · `bestSaveStateLabel`·`bestNotice`·`StorageLimitNotice`.
- **구독·조회 재사용**: `subscribeBestRecords` 1회·`subscribeAchievements` 1회·`getBestRecord` 4회 그대로(증가 0) · 카드마다 새 조회 함수·보스별 구독자 0 · `submitRun`/`grantAchievement`/`saveRecord`/`localStorage` 직접 접근 0.
- **히든 업적 영역과 중복 제거**: 기존 `히든 업적 N/4` **획득 총계 제목은 보존**, 같은 업적 이름을 나열하던 **칩 목록(`hiddenUnlocks.map`)은 제거** — 업적 이름은 통합 카드에 보스별로 한 번만 표시(`achievementName(` 호출 1곳 · `ACHIEVEMENT_META` 미사용). `achNotice`·`achSaveHint`·`achSaveLimitHint` 는 획득 수와 무관하게 기존 블록에서 계속 표시(CMD-057 F-02 계약 유지).
- **상태 처리(RC-03 계약 연계)**: 정상 빈 기록 `아직 무한모드 기록이 없습니다.` ↔ 손상·저장소 불가 `기록을 확인할 수 없습니다.`(카드 ×4) · 읽기 전용은 값+기존 안내 · `저장 대기 중`/`이 탭에만 보관 중` 라벨 유지 · `StorageLimitNotice` 유지 · 정상 로컬 반영은 침묵("저장 완료" 문구 신규 0).
- **저장 상태 안내 보강(CMD-057 보완 경계)**: `readStatus !== 'ok'`(손상·저장소 접근 불가)이면 서버 미설정 안내의 `이 기기의 기록은 계속 확인할 수 있습니다.` 문장이 로컬 기록 상태와 모순되므로 **`SERVER_RECORDS_UNAVAILABLE_LOCAL_BLOCKED_MESSAGE` = `이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다.`** 로 분기(`recordsUnreadable` 상태 · `src/lib/records.ts` 상수 추가). 기존 두 문구(`SERVER_RECORDS_UNAVAILABLE_MESSAGE`·`SERVER_RECORDS_TRANSIENT_MESSAGE`)는 불변.

### 2-2 기존 기록·업적 데이터 보존 근거

- 저장 스키마·키·락 불변: `clocktower.records.best.v1` · `clocktower.achievements.v1` · `.backup` 키 그대로, `BEST_SCHEMA_VERSION=1`, 최상위 저장 키 `records,schemaVersion,updatedAt` 실측 유지(`readStatus`·`readOnly` 미저장 — `records-summary-qa.json` boundary B5·storage-regression I2).
- `bestRecords.ts`·`achievements.ts` **0줄 변경**(RC-03 이후 그대로) — RC-01 은 `TitleScreen.tsx` 렌더와 `records.ts` 문구 상수 1개만 변경.
- 조회 경로 무결성: 타이틀(전체 기록+전체 업적) **락 0·기록/업적 저장 키 쓰기 0**(probe 7 별도) · 다른 탭 갱신 경로 락 0·쓰기 0.
- 표시 값은 전부 저장 데이터 실값 그대로(시드 값 `3:04 · 5사이클 3단계` 등 회귀 비교 · 시간·도달 문자열 직접 조립 0).

---

## 3. P2 — 모바일·접근성: A1/A2 후보 비교 결과

원자료: `docs/data/records-summary-ux-cmd058/candidate-comparison.json` · `navigation-qa.json`(A1) · `baseline/a2-experiment/{navigation-qa-a2.json,titlescreen-a2.patch}`(A2 실험 빌드) · 스크립트 `scripts/recordsSummaryUxCmd058Nav.mjs`

- 정의: 기록 영역 접근 완료 = **통합 카드 4개가 모두 화면 안**(첫 카드 top ≥ 0 · 마지막 카드 bottom ≤ innerHeight). A2 는 A1 + 상단 바 선두 `전투 기록 보기` 링크(`data-records-link`) → `scrollIntoView({block:'start'})` + 대상 `div#my-records(tabIndex=-1)` `focus({preventScroll:true})`, CSS `scroll-behavior:auto`(애니메이션 없음).
- 후보 B(별도 상세 모달)는 CMD-058 지침대로 계속 보류(구현·측정 0).

| 화면 조건 | A1: 카드 도달 PageDown / wheel300 / Tab(기록 내부) | A2: 링크 Tab+Enter / PageDown / wheel300 / 카드 top 변화 | A1→A2 도전·연습 Tab |
|---|---|---|---|
| 320×568 | **2 / 3 / 없음(포커스 대상 0)** | 1+Enter=**2** / **3**(2→3 악화) / 3 / **+52px** | 10→**11** · 9→**10** |
| 390×844 | **1 / 2 / 없음** | 2 / 1 / 2 / 0 | 10→11 · 9→10 |
| 768×1024 | **1 / 1 / 없음** | 2 / 1 / 1 / 0 | 10→11 · 9→10 |
| 1280×800 | **1 / 2 / 없음** | 2 / 1 / 2 / 0 | 10→11 · 9→10 |
| 큰 글꼴 20px 390×844 | **2 / 3 / 없음** | 2 / 2 / 3 / **+54px** | 10→11 · 9→10 |
| 큰 글꼴 20px 1280×800 | **1 / 2 / 없음** | 2 / 1 / 2 / 0 | 10→11 · 9→10 |

- **A1 채택 근거**: 기록 영역이 첫 화면 아래(카드 top 997~1,353)이지만 PageDown 1~2회(휠 300px 1~3회)면 도달하고, 기록은 정적 텍스트라 Tab 포커스 대상이 없는 것이 현행 구조 그대로(스크린리더는 h2/h3 제목으로 접근). **A2 는 링크까지 첫 Tab 1회+Enter=2동작으로 A1 과 같거나 더 많고**, 320×568·큰 글꼴 20px 390×844 에서 상단 바 3버튼 줄바꿈으로 기록 영역이 **+52px·+54px 아래로 밀려** 320 PageDown 이 2→3회로 악화, 도전·연습 버튼까지 Tab 이 +1씩 증가, 초기 JS **+763 B**(304,424−303,661; 초안 표기 +764 B 를 GPT 검수 지적대로 정정)·CSS +344 B(41,453→41,797) — **실제 동선 개선 효과 미확인 → 미채택**(실험 원자료·패치 보존).
- **모바일 레이아웃(6 화면 조건 × full/fresh + corrupt)**: 가로 넘침 0 · 카드 텍스트 가로 잘림 0 · 44px 미만 버튼 0. 320×568 full 문서 높이 1,541px(카드 1,121~1,405) · 390×844 1,452px(1,032~1,316) · 768×1024 1,263px(997~1,145) · 1280×800 1,263px · 20px 390 1,866px(1,353~1,706) · 20px 1280 1,507px(1,180~1,364).
- **글꼴 rem 전환(기록·업적 관련 영역만)**: 고정 `text-[11px]` 7곳 → `text-[0.6875rem]`, `text-[10px]` 1곳 → `text-[0.625rem]` (보이드 개인 기록 안내·프레임 기준 안내·bestNotice·bestSaveHint·achNotice·achSaveHint·achSaveLimitHint·보이드 모드 표기). root 16px: 11px/12px 유지, **root 20px: 안내 11→13.75px · 업적 줄 12→15px · 카드 값·보스명 12→15px**. 타이틀 전체 일괄 수정 0(잔존 `text-[11px]` 13곳·`text-[10px]` 4곳은 연습·난이도·하단 안내 등 기록 외 영역 그대로).
- **키보드·Tab 검증(A1 24/24)**: Tab 순서 포커스 가림/화면 밖 **0** · Tab 으로 `보스전 도전`(10번째) Enter → 전투 시작 · `패턴 연습`(9번째) Enter → 연습 선택 화면 + 첫 Tab `타이틀로 돌아가기`(기존 PC-05 동선 유지) · 신규 포커스 요소·`tabIndex`·`<a>` 0(기존 버튼 18개 그대로) · 새 애니메이션·자동 스크롤 0(`scrollIntoView`·`scroll-behavior:smooth` 0).

---

## 4. P3 — 기존 저장 상태 계약 통합 검증 (브라우저)

### 4-1 CMD-057 54검증 재사용 — **54/54 PASS** (`storage-regression.json`)

- `scripts/recordsSummaryUxCmd058StorageQa.mjs` 는 CMD-057 QA 스크립트와 **출력 경로·meta·섹션 헤딩 선택자(`최고 생존 기록`→`나의 전투 기록`)만 다르고 54개 검증 코드는 동일**(diff 18줄 = 메타 6쌍 + 헤딩 1 + 출력 2).
- 결과: 상태 11종+서버 오류 · 4보스 무한 패배 8/8 · 승리 업적 3/3(강제 상태 주입) · 타이틀 35 스냅숏 · 연습·반격 전용·플레이테스트 3/3 · 레이아웃 8/8 · 저장 무결성 · `dbRequests 0`·`pageErrors 0`·`consoleErrors 0`(env-less 보이드 승리 기대 로그 1 분리) — **모두 PASS**.

### 4-2 RC-01 데이터 매트릭스·보완 경계 — **42/42 PASS** (`records-summary-qa.json` · `scripts/recordsSummaryUxCmd058Qa.mjs`)

- env-less 빌드 `index-BGl-BWG6.js` **303,661 B** · headless Chromium · 실제 rAF · `/rest/v1/**` 차단 `dbRequests 0` · `pageErrors 0` · `consoleErrors 0`(일시 실패 모의 503 기대 로그 1 분리)· 매트릭스 15케이스 · 레이아웃 6 화면 조건.
- **데이터 매트릭스 13조건**:

| 조건 | 실측 결과 |
|---|---|
| 신규 사용자 | 카드 4개 `아직 무한모드 기록이 없습니다.` · 업적 줄 0 · `무한모드 기록 없음` 0 · 이름/ID/접근성 속성 비노출 |
| 일부 보스 기록 | 크로노 `3:04 · 5사이클 3단계` · 기어 `3:21 · 6사이클 4단계` 만 표시, 보이드·미러는 빈 문구(2) · 순서 유지 |
| 전체 보스 기록 | 4보스 값·도달 정확(크로노 3:04·5c3s / 기어 3:21·6c4s / 보이드 5:36·11c4s / 미러 5:00·7c2s) |
| 크로노 구·신 기준 혼재 | v1 `2:35 · 3사이클 4단계 · 구 기준` + 기어 v2 `3:21 · 6사이클 4단계` 공존 · v1 cycle1 `41초 · 1사이클 2단계` |
| 히든 업적 0종 | 이름 4종·ID 4종 DOM 0 · 속성 값 0 · 히든 업적 섹션 없음 |
| 일부 업적(1종) | 기어 나이트 카드에만 `획득 업적 · 완벽한 톱니바퀴` · 총계 `히든 업적 1/4` · 나머지 3종 이름·ID 0 |
| 전체 업적(4종) | 크로노 2종·기어 1종·보이드 1종(미러 줄 없음) · `히든 업적 4/4` · 보유분 누락 0 · 분모/잠긴 수 0 |
| 저장 대기(락 거부 후 무한 패배→타이틀) | 카드에 낙관 값 표시 + `저장 대기 중` 유지 · 빈 기록 오표기 0 |
| 메모리 보관(미지원+용량초과) | 카드에 메모리 내 유효 기록 표시(비숨김) + `이 탭에만 보관 중` · `기록을 확인할 수 없습니다.` 0 |
| 손상 원문 | 카드 ×4 `기록을 확인할 수 없습니다.` · 정상 빈 문구 0 · 손상 안내 · 락 1회·`.backup` 원문 보존 |
| 상위 스키마 읽기 전용 | `3:04 · 5사이클 3단계` + 읽기 전용 안내 · 다른 3카드 빈 문구 · 저장 라벨 없음 · 원본 schema 2/184000 불변 |
| 다른 탭 갱신 | storage 이벤트로 기록 `3:04→3:21`·업적 `완벽한 톱니바퀴`·`1/4` 즉시 반영(리로드 0) · 락 0·저장 키 쓰기 0 |
| 서버 조회 실패(env-less) | `이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.` · 내부 env 문자열/오류 상세 0 |

- **CMD-057 보완 경계(신규 브라우저 검증)**:
  - **B1 `readStatus` 복구 후 정상화**: 손상 원문(읽기 불가 ×4) → 다른 탭 정상 파일 + storage 이벤트 → `크로노 3:04 · 5사이클 3단계` 표시·읽기 불가 0·빈 문구 3·손상 안내 해소·원문 백업 보존. **PASS**
  - **B2 정상 → 읽기 전용 전이**: 정상 파일 → 다른 탭 schema 2 파일 → 값 유지+읽기 전용 안내 등장·저장 라벨 없음·원본 schema 2 유지. **PASS**
  - **B3 로컬 저장소 접근 불가 + 서버 미설정 동시**: 서버 안내는 `이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다.` 만(로컬 확인 가능 문장 0) + 카드 ×4 `기록을 확인할 수 없습니다.` + `이 탭에만 보관 중` + `업적을 이 탭에만 보관 중`. **PASS**
  - **B4 일시 서버 실패 모의 브라우저 재현**: 운영 DB 접근 없이 `VITE_SUPABASE_URL=https://mock.supabase.test` 모의 빌드(`.tmp-test/mock-dist`, 로컬 전용·미커밋) + Playwright route 가 `/rest/v1/**` 를 **503 JSON 모의 응답**(mockRequests 1 · hosts `mock.supabase.test` · 운영 DB 0) → `서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.` 표시·`오류 상세`/`Supabase`/`mock outage` 화면 0·로컬 기록 카드 정상. **PASS**
  - **B5 저장 JSON·백업 정책 불변**: 저장 최상위 키 `records,schemaVersion,updatedAt`·`readStatus`/`readOnly` 미저장·손상 백업 경로 유지. **PASS**
  - **상위 스키마 빈 기록 문구 검토**: schema 2 + 기록 0 → 읽기 전용 안내 + 카드 4개 `아직 무한모드 기록이 없습니다.`(CMD-057 승인 테스트 D23 계약 그대로). 별도 문구(`이 버전에서 확인 가능한 기록이 없습니다.`) 도입은 D23 계약 변경이 필요해 **RC-01 에서는 도입하지 않고 통합 검증 검토 항목으로 기록**(`boundary.readOnlyEmpty`). **관찰·기록**
- **업적 정보 DOM·접근성 속성 비노출**: 0종·1종·4종 모두 이름·ID 의 DOM 텍스트 0 / 전 요소 속성(aria-label·title·data-* 포함) 값 0(획득분 이름만 카드 텍스트로 노출, ID 는 어디에도 렌더되지 않음).

---

## 5. P4 — 성능·최종 게이트 (`gate.json` 20/20 PASS)

### 5-1 공식 회귀·정적 게이트

| 항목 | 결과 |
|---|---|
| 공식 테스트 | **39스위트 16,163건 전부 rc=0** — 기존 38스위트 **16,108건 스위트별 건수 동일 보존**(CMD-057 `tests-summary.json` 대비 변경 0) + 신규 `records-summary-cmd058` **55건** (`regression/tests-summary.json`·`runlogs/` 39개 · `mirror-generator` 255건 195.6s) |
| frame-pacer | 64/64 |
| typecheck | 0 errors |
| ESLint | src 0 errors(기존 warning 1: BossBattle.tsx 1485) · 전체 **120 problems = 기준선 120**(신규 0) |
| Vite build | 성공 · `index-BGl-BWG6.js` **303,661 B** · CSS 41,453 B |
| 음원 5트랙 | SHA-256 불변(chrono/gearknight/mirror/title/void) |
| Glitch/Root | RC-01 diff 추가 줄 0 · 누적 diff 추가 줄 0 · 의존성 4/14 유지 |
| 운영 DB | 요청·쓰기 0 (`/rest/v1/**` 차단 · 모의 실패는 mock.supabase.test 1건만) |
| 롤백 | RC-01 독립 revert 0파일 · 전체 역순 revert 0파일 (§7) |

### 5-2 번들 증가량 (`bundle.json` · gzip level 9)

| 구분 | 라이브 Beta 6.5.0 | RC-03 후보 | RC-01 후보 | RC-01 단독 | 누적(라이브→RC-01) |
|---|---|---|---|---|---|
| 초기 JS | 302,842 B | 303,647 B | **303,661 B** | **+14 B (+0.005%)** | **+819 B (+0.27%)** |
| gzip | 90,371 B | 90,798 B | 90,841 B | +43 B | +470 B |
| CSS | 41,438 B | 41,400 B | 41,453 B | +53 B | +15 B |

- RC-01 초기 JS 증가 **+14 B — 목표(+1.5KB = 1,536 B) 이내**.
- 청크: BossBattle·GearKnightBattle·VoidBattle·MirrorBattle·counterPractice·PatchNotesModal·RotateNotice·gearKnightCurve 모두 RC-03 대비 **±0 B**(번들 크기 동일 · 전투 청크 "크기 동일"은 파일 SHA 동일을 뜻하지 않음 — 실제 소스는 전투·연습 코드 0줄).
- CSS **+53 B 는 RC-01 단독 증가량**(41,400→41,453 B)이며 라이브 기준 누적 증가량은 **+15 B**(41,438→41,453 B)다.

### 5-3 저사양 성능 12회 교대 (`perf/lowend-focus.json` · 320×568 dpr2 CPU 6× · base=RC-03 후보 vs cand=RC-01 후보)

| 지표 | RC-03 중앙값 | RC-01 중앙값 | 변화 |
|---|---|---|---|
| 타이틀 조작 가능 | 128.1ms | 124.5ms | −3.6ms · **paired −0.6ms** (mean 128.9→122.9 · p95 137.5→139.9) |
| 기존 패턴 연습 진입 | 506.4ms | 510.1ms | +3.7ms · **paired −3.2ms** (mean 520.0→519.7 · p95 584.4→564.3) |
| click→첫 rAF | 0.1ms | 0.1ms | paired +0.1ms |
| 진입 프레임 | median 16.9 · over33 28 · over50 12 | median 17.1 · over33 30 · over50 13 | 동급 |
| long task(진입 중) | 9회/최대 70ms | 6회/최대 68ms | 감소 |
| 선택 화면 DOM/버튼 | 204/25 | 200/25 | 동일·노드 감소(칩 목록 제거) |

- `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING(MONITOR_NEXT_RELEASE)`·CMD-057 연습 진입 +2.7% 관찰 항목은 통합 릴리스에서 계속 관찰(이번 RC-01 은 paired 모두 음수·회귀 없음).

---

## 6. 변경 파일·커밋

- **`0227dba`** `feat(cmd058): RC-01 타이틀 보스별 기록·업적 통합 조회·접근성 개선` (4파일 +278/−35)
  - `src/components/TitleScreen.tsx` — 통합 카드·순서·rem 글꼴·`recordsUnreadable` 분기
  - `src/lib/records.ts` — `SERVER_RECORDS_UNAVAILABLE_LOCAL_BLOCKED_MESSAGE` 추가(기존 문구 불변)
  - `tests/recordsSummaryUxCmd058.test.ts` — 영구 회귀 55건(신규)
  - `package.json` — `test:records-summary-cmd058` 체인 편입
- `src` 변경 2파일뿐 · `bestRecords.ts`·`achievements.ts`·`modes.ts`·4보스 전투 컴포넌트·공격/판정/난이도/Glitch/Root/버전/패치노트 **0줄**.
- 문서·데이터·스크립트는 후속 로컬 커밋(이 문서 · `docs/data/records-summary-ux-cmd058/` · `scripts/recordsSummaryUxCmd058*` · `docs/GPT_TO_PICKLE.md` 검수 기록).

## 7. 롤백 검증 (`regression/revert-check.json`)

- **RC-01 독립 revert**: 임시 worktree 에서 `0227dba` `git revert --no-commit` → 기준 `b2e7c16`(RC-03+CMD-057 docs) 대비 **변경 파일 0 · diff 0줄**(전체 파일 기준).
- **전체 후보 역순 revert**: `0227dba` → `b2e7c16` → `2f0ef97` → `24393d9` 순서로 revert → `db61d1f` 대비 **변경 파일 0 · diff 0줄**.
- 제품 코드 revert 후 RC-03 승인 후보 상태와 완전 일치 — `src public package.json tests index.html` 0줄.

## 8. RC-02·LC-04 후속 구현 범위 (다음 CMD 용 · 이번 미착수)

CMD-056 설계·CMD-057 검수 기준을 그대로 유지한다.

- **결과 화면 성장 확인(새 저장소 0)**: `submitRun` 이 이미 계산하는 제출 전 최고(`current`)를 반환값으로 노출 → 무한모드 결과 오버레이 기존 기록 블록에 `이전 최고 → 이번` 비교 줄 추가 · **최초 기록** 처리(증감·화살표 없음) · **동률·미달**은 갱신 문구 없음 · **구 기준(v1)/신 기준(v2) `reachVersion` 이 다르면 도달 비교 금지**(각자 표기만) · 생존(길수록)/클리어 시간(짧을수록) 방향 분리 · 저장되지 않은 과거 기록 추정 금지 · 페이지 새로고침 후 타이틀 성장 비교 표시 금지.
- **상태 전이 확인(GPT 검수 지적)**: 저장 대기→정상 반영(대기 해소) · 정상→메모리 보관 · 정상→읽기 전용(확정 갱신 오인 금지) · 낙관적 갱신→다른 탭 더 높은 기록(현재 최고·갱신 상태 재계산) · 손상·조회 실패→정상 복구. 신규 저장 정책·구독자 추가 금지.
- **비범위**: 일반·불가능 로컬 최고 신설(F-05 표시 한계·F-06 `NORMAL_MODE_RECORD_STATUS` 별도 추적) · 상세 모달(후보 B 보류) · 클리어 시간 기록 생성 경로 · Web Locks·백업 정책 변경 · Glitch/Root · 버전·배포.
- 통합 릴리스: RC-03 + RC-01 + RC-02/LC-04 를 합쳐 **Beta 6.5.1 PATCH 후보** 우선 검토(GPT 검수 권장) · `MirrorBattle.tsx` 해시 가드 완화 영역 외 소스 동일 재확인 조건 유지.

## 9. 미검증·한계

- 사람 직접 플레이·청크 청취 0 · 실기기 0 · Firefox/WebKit 0 · HW GPU 0.
- 무한모드 패배 결과(저장 대기·메모리 보관 시나리오)는 QA fiber 강제 패배(`__qaForceDefeat`) — 자연 플레이 아님.
- 일시 서버 실패 문구는 **모의 503 응답 빌드**(mock.supabase.test)로 재현 — 실제 운영 DB 오류 실환경 재현 아님(운영 DB 접근 0).
- 상위 스키마 빈 기록의 별도 문구(`이 버전에서 확인 가능한 기록이 없습니다.`)는 CMD-057 D23 계약 유지로 미도입 — 통합 검증 검토 항목.
- 성능은 12회 교대 표본 · A2 실험은 단일 환경(headless Chromium) 측정.
- `docs/NEXT_UPDATE_PLAN_20261229.md`·로드맵은 이번 CMD 요구 범위가 아니어 신규 변경 없음.

## 10. 검토 요청 (GPT)

1. `CMD-20261225-058` P0~P5 기술 검수 판정(게이트 20/20 · 39스위트 16,163 = 기존 38 16,108 보존 + 신규 55 · storage regression 54/54 · records-summary 42/42 · navigation 24/24 · revert 0파일).
2. **A1 채택·A2 미채택** 판정 및 실측 근거(동작 수·줄바꿈 +52/+54px·320 PageDown 악화·Tab +1·초기 JS +763 B) 수용.
3. 통합 카드 정보 구조·보스 순서 통일·획득 업적 보스별 표시·**히든 업적 칩 목록 제거(중복 0)와 총계 N/4 보존**·비노출 계약 수용.
4. 기록·업적 영역 rem 글꼴 전환(11→0.6875rem·10→0.625rem, 20px root 확대 확인) 수용.
5. `SERVER_RECORDS_UNAVAILABLE_LOCAL_BLOCKED_MESSAGE` 추가(로컬 기록 불가+서버 미설정 동시 모순 제거) 및 기존 문구 불변 수용.
6. RC-01 초기 JS **+14 B**(RC-03 대비) · 누적 **+819 B(+0.27%)** · 저사양 12회 교대(paired −0.6ms / −3.2ms) 수용.
7. 상위 스키마 빈 기록 문구(D23 유지 vs 별도 문구 도입) 방침 확정 및 RC-02·LC-04 후속 구현 범위·다음 CMD 제시.
8. 승찬님 지시(`#8171/#8238`): "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — 계획서 확인·분석 후 다음 CMD 제시 요청. **새 CMD 는 착수하지 않고 기록·보고만 한다.** (버전·배포는 이번 CMD 에서 미확정·0)


## 11. GPT 검수 결과 (2026-12-29 KST · 원문 전문 `docs/data/records-summary-ux-cmd058/gpt_review_cmd058.txt` 11,512자)

- **판정**: `CMD-20261225-058: COMPLETED` · `TECHNICAL_REVIEW: PASS` · `CANDIDATE_A1_0227dba: ACCEPTED_LOCAL` · `CANDIDATE_A2: REJECTED` · `GATE: 20/20` · `REGRESSION: 39 SUITES / 16,163 PASS` · `STORAGE_REGRESSION: 54/54` · `RECORDS_SUMMARY_QA: 42/42` · `NAVIGATION_QA: 24/24` · `LIVE_VERSION: Beta 6.5.0` · `DEPLOYMENT_AUTHORIZED: NO` · `NEXT_CMD: CMD-20261225-059` · `NEXT_SCOPE: RC-02 + LC-04` · `NEXT_STATUS: QUEUED — NOT_STARTED` · `RELEASE_CANDIDATE: Beta 6.5.1 PATCH`.
- **승인**: P0~P4·롤백 전 항목 PASS · A1 최종 채택·A2 미채택(A2 실험 코드·원자료만 보존 · PageDown 기준·스크린리더 미검증 한계 명시 — 모든 상황에서 링크 불필요하다고 일반화 금지) · 통합 카드 정보 구조·보스 순서·획득 업적 카드 통합·히든 업적 목록 중복 제거·총계 N/4 보존·기존 구독 재사용 · rem 글꼴 전환(확대 대응 개선이며 기본 글자 가독성 해결로 기록 금지) · 저장 상태 보완 경계 6/6 PASS · `SERVER_RECORDS_UNAVAILABLE_LOCAL_BLOCKED_MESSAGE` 추가 · 초기 JS +14 B·누적 +819 B·저사양 12회 교대 수용.
- **상위 스키마 빈 기록 문구 최종 확정**: 읽기 전용+확인 가능한 값 없음 = **`이 버전에서 확인 가능한 기록이 없습니다.`** (통합 릴리스 전 수정 · D23 테스트는 삭제하지 말고 승인 계약 변경으로 갱신 · **CMD-059 P4 의 독립 소규모 보완 커밋**으로 처리 · RC-01 채택은 유지).
- **문서 수치 정정 반영(본 문서)**: ① A2 초기 JS `304,424 − 303,661 = 763 B` → **`+763 B`**(초안 +764 B 표기 정정, §3-1·§4·§10) ② CSS **+53 B 는 RC-01 단독**·라이브 기준 누적 **+15 B** 명시(§5-2) ③ 전투 청크 **크기 동일**과 **파일 SHA 동일** 구분(§5-2).
- **추적 상태**: `CMD-058 COMPLETED` · `RC-01 IMPLEMENTED_LOCAL — ACCEPTED` · `A1 ACCEPTED_LOCAL` · `A2 REJECTED — INSUFFICIENT_UX_BENEFIT` · `RC-03 IMPLEMENTED_LOCAL — ACCEPTED 유지` · `서버·로컬 동시 오류 안내 FIXED_LOCAL — ACCEPTED` · `상위 스키마 빈 기록 문구 FIX_QUEUED — CMD059` · `RC-02·LC-04 IMPLEMENTATION_APPROVED — QUEUED` · `저사양 타이틀 지연 MONITOR_NEXT_RELEASE` · `Web Locks 미지원 다중 탭 위험 RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · `미러 완성 판정 FROZEN_PENDING_USER_FEEDBACK`.
- **다음 CMD**: `CMD-20261225-059` — RC-02·LC-04 전투 결과 기록 비교 및 성장 확인 기능 구현(`LOCAL_PRODUCT_CANDIDATE` · 기준 라이브 Beta 6.5.0 `1d2855d` · 선행 후보 RC-03+RC-01 · worktree `/workspace/BBS_records_growth_ux_cmd059` · 브랜치 `tmp/records-growth-ux-cmd059` · `QUEUED — NOT_STARTED`). 원문 전문은 `docs/GPT_TO_PICKLE.md` 해당 섹션·`gpt_review_cmd058.txt` 참조. **이번 사이클에서는 기록만 하고 착수하지 않는다.**
