# Web Locks 미지원 환경 기록·업적 저장 안내 및 상태 표시 개선 (CMD-20261225-028)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-28 (Asia/Seoul)
- 기준 라이브: **Beta 6.4.1 `de66fec`** · 기준 `origin/main`: **`7dc8b22`** (`git fetch origin` 첫 시도 403 → 재시도 1회 성공 · `origin/main` 변동 0)
- 작업 격리: worktree **`/workspace/BBS_storage_notice_cmd028`** · 브랜치 **`tmp/storage-fallback-notice-cmd028`** (`7dc8b22` 기준) — 기존 worktree·커밋 무수정
- 지시: GPT **`CMD-20261225-028`** (`docs/GPT_TO_PICKLE.md` 하단 · `docs/data/storage-fallback-cmd027/gpt_review_cmd027.txt` 6장 · `docs/NEXT_UPDATE_PLAN_20261228.md` P2) · 승찬님 자율 운영 지시(`#8171`·`#8182`·`#8202`·`#8238`)
- 후보 버전: **`Beta 6.4.2` 로컬 후보** — 버전 표기(`Beta 6.4.1`)·패치노트 실제 반영 **0**
- 상태: **기술 검수 합격 `COMPLETED` (2026-12-28 GPT 검수) · `Beta 6.4.2` 릴리스 후보 채택 · 다음 작업 `CMD-20261225-029`(최종 검증·자율 배포) 확정 · `origin/main` push·머지·라이브 배포 0**
- **추적 상태(과장 금지)**: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` · `ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` → **`RISK_DISCLOSED_LOCAL — TECHNICAL_FIX_PENDING`**(GPT 검수 확정 · Beta 6.4.2 배포 후 최종 검수 통과 시 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`). 이번 변경은 **완화 조치(안내 표시)**이며 저장 안전성 자체의 해결이 아니다. `FIXED_LIVE` 금지.
- 변경 커밋(로컬): **`ca40ece`** `feat(storage): CMD-20261225-028 Web Locks 미지원 환경 기록·업적 저장 한계 안내 — 공용 잠금 환경 판별·타이틀/4보스 결과 동일 안내·영구 회귀 50건 (로컬 후보·미배포)` · 문서·원자료 커밋은 이어지는 로컬 커밋 참조.

---

## 0. 한 장 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0 기준선·계약** | CMD-027 커밋 `feb230d`·`c3127f6`·원자료 보존 확인(로컬 브랜치 `tmp/storage-fallback-audit-cmd027`·worktree `/workspace/BBS_storage_fallback_cmd027`). Beta 6.4.1 `lockEnvironment()` 원문이 `bestRecords.ts`·`achievements.ts`에 **902자 완전 동일 복제**임을 확인 → `storageLockEnvironment.ts` 공용 모듈로 단일화(코드 의미 동일). 미지원(`unsupported`)만 레거시 동기 폴백, `unclear`·락 거부·타임아웃은 fail-closed 유지. 동기 조회 API(`loadBestRecords(): BestRecordsFile`·`loadAchievements(): AchievementsFile`) 불변. 판별은 락 요청·저장 0 | 본 문서 §1 · `gate.json` · `tests/storageNoticeCmd028.test.ts` |
| **P1 최소 구현** | 4환경 구분: **정상 지원** 기존 UI 유지(안내 0) / **명확히 미지원(`unsupported`)** 다중 탭 감지 여부와 무관하게 한계 안내 / **락 거부·타임아웃** 기존 보류 안내 유지 / **불명확(`unclear`)** 기존 fail-closed·보류 안내 유지. 공용 판정 `lockEnvironment()`·`storageLimitNotice()` + 공용 컴포넌트 `StorageLimitNotice`를 **타이틀 기록 영역 + 4보스 결과 화면**에 동일 클래스·문구로 배치(연습·TEST 모드 제외). 새 `localStorage` 키·별도 DB·사용자 추적·리스/heartbeat/담당 탭 선출 **0**. 저장 스키마·산식·읽기 경로 백업 락 보호·업적 병합 **0줄** | `src/lib/storageLockEnvironment.ts` · `src/components/StorageLimitNotice.tsx` · 커밋 `ca40ece` |
| **P2 필수 회귀 QA 12항목** | 실브라우저(가상 rAF·dist 후보·`/rest/v1/**` 차단) **64/64 PASS** — 항목별 §3 표. 미지원 단일 탭·4페이지 안내, 지원 환경 불필요 경고 0, 혼합 계약 유지, 락 거부·타임아웃 무락 쓰기 0, 용량 부족 거짓 성공 0, 손상/상위 스키마 계약 유지, 복원·미획득 히든 비노출 유지, 4보스 결과/재도전/타이틀, 320/390px 가로 넘침·버튼 가림 0, 구독자/리스너/타이머 잔존 0 | `p2-browser-qa.json` · `shots/` · `logs/browser-qa.log` |
| **P3 종합 게이트** | typecheck 0 · `eslint src` 0 errors(기존 warning 1·신규 0) · 전체 eslint 문제 수 기준선과 동일(120 = 신규 0) · **28스위트 6,303건**(기존 27스위트 6,253 + 신규 영구 회귀 50) 전부 통과 · frame-pacer **64/64** · G1 SFX **278/278** 정시 `allPass` · env-less `vite build` 성공 · 기록 Web Locks **197**·백업 41·업적 121·경계 41 유지 · 음원 5트랙 SHA-256 불변 · DB 쓰기 0 · Glitch 0 · `src/game`·`public` 0줄 · 타이틀 초기 JS **288,947 B(+381 B, +0.132%)** ≤ +1 kB | `gate.json` · `logs/` |
| **P4 문서·원자료** | 본 문서 · `docs/data/storage-fallback-cmd028/`(스크린숏 26장·JSON 3종·로그 10종) · 계획서·로드맵·추적·`GPT_TO_PICKLE.md` 갱신 · 로컬 커밋만(push/배포 0) | 본 문서 §5 |

**핵심 문구(권장 문구 그대로 채택)**: 「기록 및 업적 저장 안내 — 이 브라우저에서는 게임을 여러 탭에서 동시에 실행하면 기록이나 업적이 유실될 수 있습니다. 원활한 저장을 위해 게임을 한 탭에서만 이용해 주세요.」 — 제목과 본문 두 줄로 표시. 저장 성공·완전 보호·해결을 주장하는 표현 0.

---

## 1. P0 — 기준선 및 기존 계약 확인

### 1-1. CMD-027 보존 확인
- 로컬 브랜치 `tmp/storage-fallback-audit-cmd027` · worktree `/workspace/BBS_storage_fallback_cmd027`: `feb230d`(감사·하네스·원자료) → `c3127f6`(검수 결과 기록) 보존, `docs/STORAGE_FALLBACK_AUDIT_CMD027_20261228.md`(285행)·`docs/data/storage-fallback-cmd027/` 6파일 보존. 본 CMD는 `7dc8b22`에서 독립 worktree로 수행(기존 worktree 무수정).

### 1-2. Beta 6.4.1 저장 지원 여부 판별 경로 (`7dc8b22`)
- 원문 확인: `bestRecords.ts` 760~793행 · `achievements.ts` 797~829행의 `lockEnvironment()`+`isLegacySyncAllowed()` 블록이 **문자열 902자 완전 동일**(자동 대조 `identical=True`). 차이는 주석의 저장 키 이름뿐.
- 분류: `available`(navigator.locks.request 함수) / `unsupported`(locks 접근 불가·`undefined`·`null`, navigator 접근 예외 포함) / `unclear`(locks getter 예외·request 비함수).
- **미지원과 락 실패 구분**: `isLegacySyncAllowed() === (kind === 'unsupported')`만 동기 RMW 폴백. 락 거부·타임아웃·`unclear`는 무락 쓰기 0·보류(pending)·제한 backoff. 락 실패가 미지원 폴백으로 자동 진입하는 경로 **없음**(변경 후에도 동일).

### 1-3. 기존 저장 상태·백업 안내 문구 목록 (변경 0·그대로 유지)
| 출처 | 문구 |
|---|---|
| `bestSaveStateLabel` (`bestRecords.ts`) | `이 탭에만 보관 중` · `저장 대기 중` |
| 기록 읽기 전용 (`parseFile`) | `더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.` |
| `recordsDroppedNotice` (5종) | `알 수 없는 기록 N건을 제외했습니다(원본은 백업에 보관).` / `…이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.` / `…원본 백업을 확인 중입니다.` / `…원본 백업을 확인하지 못했습니다(저장 잠금 대기 실패).` / `…원본 백업에 실패했습니다.` |
| `recordsCorruptNotice` (5종) | `기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.` / `…이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.` / `…원본 백업을 확인 중입니다.` / `…원본 백업을 확인하지 못했습니다(저장 잠금 대기 실패).` / `…원본 백업에도 실패했습니다.` |
| `achievementSaveStateLabel` (`achievements.ts`) | `업적을 이 탭에만 보관 중` · `업적 저장 대기 중` |
| `achievementSaveLimitHint` (CMD-026 조건 2①) | `이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.` · `탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.` |
| `achievementDroppedNotice` / `achievementCorruptNotice` (각 5종) | 기록과 같은 형식의 `알 수 없는 업적 N건…` / `업적을 읽지 못했습니다…` |
| 타이틀·결과 UI | `개인 최고 기록은 이 기기에 저장되며, 서버의 최근 전투 기록과 별도로 표시됩니다.` · `생존 시간은 게임 진행 프레임 기준(60fps 환산)입니다.` · `연습 모드 · 기록 미저장` · `TEST 모드 · 기록 미저장` · `이번 판 기록은 저장되지 않습니다. 한 번 더 누르면 기록 없이 나갑니다.` · `기록 없이 나가기` · `기록을 불러올 수 없습니다.` |
| 개발자 콘솔(`console.warn` 1회) | `[bestRecords]`·`[achievements]` 저장 실패·락 보류·백업 실패 경고 — UI 문구 아님(변경 0) |

새 안내는 위 문구를 대체·수정하지 않고 **추가만** 한다(미지원 환경에서 미지원 한계 안내 1개).

### 1-4. 동기 API 유지·불필요 락·저장 0
- `loadBestRecords(): BestRecordsFile` · `loadAchievements(): AchievementsFile` 시그니처·동기 반환·내부 동작 불변(두 파일 diff는 import 1줄 + 중복 판별 제거 + 주석뿐, **70줄 삭제/4줄 추가**).
- 새 판별·안내는 `navigator.locks` 접근과 `request` 함수 여부만 확인 — **락 요청 0·localStorage 읽기/쓰기 0·타이머 0·리스너 0**(정적 검사 F3·F4 + 런타임 QA1-2·QA12·D1~D3).

---

## 2. P1 — 저장 안내 및 상태 표시 최소 구현 (`ca40ece`)

### 2-1. 4환경 구분과 표시 정책
| 환경 (`lockEnvironment().kind`) | 판정 | 저장 경로(불변) | 새 한계 안내 (`storageLimitNotice()`) | 기존 상태 안내 |
|---|---|---|---|---|
| **정상 지원** `available` | `navigator.locks.request` 함수 | Web Locks 배타 락 안에서만 쓰기(기존) | **null — 미표시(불필요 경고 0)** | 기존 저장 상태 라벨·한계 안내 그대로 |
| **명확히 미지원** `unsupported` | `locks` 없음/접근 불가 | 기존 동기 RMW 폴백(기존) | **표시 — 다중 탭 감지 여부·저장 이력과 무관** | 저장 상태 라벨·손상/백업 안내 그대로 공존 |
| **락 요청 거부·타임아웃** `available` + 요청 실패 | request 존재 | 무락 쓰기 0·보류(기존) | **null** | 기존 보류 안내(`저장 대기 중`·`업적 저장 대기 중`·탭 종료 한계) 유지 |
| **지원 여부 불명확** `unclear` | getter 예외·request 비함수 | 무락 쓰기 0·fail-closed(기존) | **null** | 기존 fail-closed·보류 안내 유지 |

### 2-2. 구현(최소 변경)
- **`src/lib/storageLockEnvironment.ts` (신규, 63줄)**: `LockEnvironment` 타입 · `lockEnvironment()` · `isLegacySyncAllowed()`(두 파일의 동일 복제를 그대로 이동) + `STORAGE_LIMIT_NOTICE_TITLE`(`기록 및 업적 저장 안내`) · `STORAGE_LIMIT_NOTICE_BODY`(권장 문구 원문) · `storageLimitNotice()`(`kind === 'unsupported'`일 때만 `{title, body}`, 그 외 `null`). **부작용 0**.
- **`src/lib/bestRecords.ts` · `src/lib/achievements.ts`**: 로컬 `LockEnvironment`·`lockEnvironment`·`isLegacySyncAllowed` 정의 제거 → 공용 모듈 import. 저장 로직·병합·백업·락 경로 **0줄 변경**.
- **`src/components/StorageLimitNotice.tsx` (신규, 21줄)**: `storageLimitNotice()`가 null이면 아무것도 렌더하지 않고, 아니면 `role="note"` 작은 안내 상자(제목·본문)를 표시. 상태·이펙트·저장 접근 없음(순수 렌더).
- **`src/components/TitleScreen.tsx` (+3줄)**: 「최고 생존 기록 · 무한모드」 기록 영역의 기존 `bestNotice`·`bestSaveHint` 바로 아래 `<StorageLimitNotice className="mt-2" />`.
- **`src/components/{BossBattle,GearKnightBattle,VoidBattle,MirrorBattle}.tsx` (+3줄씩)**: 각 결과 오버레이의 저장 상태/히든 업적 안내 아래·버튼 위에 `{!isPractice … && <StorageLimitNotice className="mx-auto max-w-sm" />}`(기어·보이드는 `!isPlaytest` 포함). **4보스 모두 같은 컴포넌트·같은 문구·같은 클래스**.
- **`package.json`**: `test:storage-notice-cmd028` 추가 · `test` 체인 끝에 append(기존 체인 항목 변경 0, version 0.0.0 유지).
- **`tests/storageNoticeCmd028.test.ts` (신규, 50검사)**: 공용 판별 3분류·4환경 안내 정책·문구 계약·부작용 0·기록/업적 저장 계약 비회귀(미지원 동기·지원 락·불명확 fail-closed·손상 원문 백업)·구조 회귀(중복 판별 0·공용 컴포넌트 4보스 동일) 영구 회귀.

### 2-3. 금지 경계 준수
- IndexedDB 정본 전환 0 · 새 `localStorage` 키 0 · 별도 DB 0 · 사용자 추적 0 · 새 락 리스/heartbeat/담당 탭 선출/BroadcastChannel 0 · 저장 스키마·기록 산식 0줄 · 보스 공격·난이도·판정 0줄(`src/game/`·`public/` 0줄) · DB/외부 서비스 설정 0 · Glitch/Root 0 · 음원 SHA 불변 · 버전 표기·패치노트 실제 반영 0 · 원격 push/머지/배포 0 · force push 0 · 기존 worktree 수정 0.
- 기존 읽기 경로 백업 락 보호(`80ecf77`)·업적 ID별 병합·`firstUnlockedAt` 보존·`deepContains` 보수 판정 **변경 0**.

---

## 3. P2 — 필수 회귀 QA 12항목 (실브라우저 64/64 PASS)

- 하네스: `scripts/storageNoticeCmd028Browser.mjs` (Playwright headless Chromium · dist 후보 정적 서버 · 가상 rAF/타이머/AudioContext · `/rest/v1/**` 차단 · 페이지별 환경 주입: `unsupported`=navigator.locks undefined, `unclear`=locks {}, 락 거부/타임아웃/용량 실패 훅).
- 원자료: `docs/data/storage-fallback-cmd028/p2-browser-qa.json` · 스크린숏 `docs/data/storage-fallback-cmd028/shots/` · 로그 `logs/browser-qa.log`.

| # | 검증 항목 | 결과 | 실측 요지 (check) |
|---|---|---|---|
| 1 | 정상 지원 환경 — 불필요한 경고 0 | **PASS** | QA1-1~1-8: 타이틀 `role="note"` 0·안내 문구 0·락 요청 0·저장 키 0. 기어 나이트 불가능 승리 → `히든 업적 · 완벽한 톱니바퀴`·업적 락 저장·안내 0. 보이드 보통 승리 → 기록 락 요청·`void:normal:normal:survival` 저장·안내 0. 타이틀 복귀 후 안내 0 |
| 2 | 미지원 환경 단일 탭 — 첫 저장 이전 안내 표시 | **PASS** | QA2-1~2-3: `typeof navigator.locks === 'undefined'`·빈 저장소에서 안내 1개(제목+본문)·저장 키 0·오류 0. `title-unsupported-1280.png` |
| 3 | 미지원 환경 4개 독립 페이지 — 모든 페이지 안내 | **PASS** | QA3-1~3-2: 같은 컨텍스트 4페이지 모두 `hasNotice=true`·`noteCount=1`·저장 키 0(4/4). `title-unsupported-4pages-page1~4.png` |
| 4 | 지원·미지원 혼합 환경 — 환경 분류·기존 계약 유지 | **PASS** | QA4-1~4-5: 지원 탭 안내 0·미지원 탭 안내 1. 지원 탭 보이드 승리 → 기록 락 1회·기록 저장, 미지원 탭 락 요청 0·공유 저장소 기록 보존·새로고침 후에도 보존·안내 유지·오류 0 |
| 5 | 락 거부 — 무락 쓰기 0 | **PASS** | QA5-1~5-4: 기록·업적 키 모두 null·두 락 요청 시도 확인. 기존 보류 안내 유지(결과 `업적 저장 대기 중`+탭 종료 한계 문구, 타이틀 `업적 저장 대기 중`). 미지원 한계 안내 미표시·오류 0 |
| 6 | 락 타임아웃 — 무락 쓰기 0 | **PASS** | QA6-1~6-3: 가상 1000ms 경과(`AbortSignal`→`AbortError`) 후에도 기록·업적 키 null·두 락 요청 시도·기존 보류 안내 유지·미지원 안내 미표시·오류 0 |
| 7 | 저장 용량 부족 — 거짓 저장 성공 안내 0 | **PASS** | QA7-1~7-3: 업적 키 `QuotaExceededError` 주입 → `업적을 이 탭에만 보관 중`+`이 탭을 닫으면…` 표시·`저장 완료` 문구 0·업적 키 null·안내 0. 실패 해제 후 가상 백오프+focus → 락 커밋으로 `gear.rotorPerfect` 영구 저장·라벨/한계 안내 사라짐 |
| 8 | 손상·상위 스키마 데이터 — 기존 백업·덮어쓰기 방지 계약 | **PASS** | QA8-1~8-4: 미지원+손상 기록/업적 원문 → `.backup`에 원문 그대로 보존·원문 키 불변·기록 백업 안내 유지·미지원 안내 공존. 지원+`schemaVersion:2` → `더 새로운 버전에서…읽기만 합니다.`·원문 불변·락 요청 0·미지원 안내 0 |
| 9 | 기록·업적 복원 — 데이터·미획득 히든 노출 정책 | **PASS** | QA9-1~9-4: 시드 기록(`12초 · 2사이클 3단계`) 표시·`히든 업적 1/4`+획득 1건 이름만 표시·미획득 3건 이름 비노출·저장 키 2개 외 추가 0·안내 공존·오류 0 |
| 10 | 4보스 결과·재도전·타이틀 복귀 | **PASS** | QA10 ×4보스(크로노·기어 나이트·보이드·미러): 결과 오버레이에 `승리!`+공용 안내 표시. `다시 도전` → 인트로(`전투 시작`) 복귀, 두 번째 승리 → `타이틀로` → 타이틀 복귀(안내 유지)·오류 0. 기존 저장 경로: 보이드·미러는 미지원 동기 기록 저장(`keySaved`), 크로노·기어 나이트 비무한 승리는 기존처럼 로컬 최고 기록 미저장(env-less 빌드 DB 미설정) |
| 11 | PC·모바일 320/390px — 가로 넘침·중요 버튼 가림 0 | **PASS** | QA11: 320×568·390×844에서 타이틀(미지원/지원) 가로 넘침 0·`보스전 도전` 버튼 온전. 4보스 결과(미지원) 8조합 모두 가로 넘침 0·안내 상자 뷰포트 안·`다시 도전`/`타이틀로` 뷰포트 안·최상위(topmost) 클릭 가능. 스크린숏: `title-*-320/390.png`·`result-unsupported-<boss>-320/390.png`(총 20장) |
| 12 | 저장 요청·리스너·타이머 — 신규 중복 요청·잔존 자원 0 | **PASS** | QA12-1~12-4(진단 번들 `__subDiag`): 정상 지원 타이틀 구독자 1/1·미지원 타이틀 1/1. 가상 타이머 1=1·window 리스너 11=11(타입별 동일, 안내가 추가한 리스너/타이머 0). 미지원 타이틀 락 요청 0·저장 키 0·안내 1개. 타이틀→기어 결과→타이틀 왕복 후 구독자 1/1·추가 키 0·락 요청 0·안내 1개 |

**미지원 다중 탭 유실 위험(숨김 금지)**: 이번 CMD는 저장 경로를 바꾸지 않았다. CMD-027에서 실측한 미지원 다중 탭 유실(실브라우저 4페이지 기록 5/5 라운드 유실·업적 동시 지급 `[1,1,1,1,1]`·지원/미지원 혼합 0/5·quota 복구 0/5·결정론 배리어 11/11)은 **그대로 남아 있다**. 안내 문구는 이를 숨기지 않고 사용자에게 알리는 완화 조치이며, 해결(`FIXED_LIVE`)로 표시하지 않는다. `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING`(구버전·신버전 탭 혼합)도 유지.

---

## 4. P3 — 종합 게이트 (`docs/data/storage-fallback-cmd028/gate.json`)

| 항목 | 결과 | 증거 |
|---|---|---|
| Typecheck | **오류 0** (`tsc --noEmit -p tsconfig.app.json` exit 0) | `logs/typecheck.log` |
| ESLint | `eslint src` **0 errors · 1 pre-existing warning**(`BossBattle.tsx:1266 react-hooks/exhaustive-deps`, `7dc8b22`에도 존재) · **신규 0**. 전체 `eslint .` 120 problems(110 errors 스크립트 기존·10 warnings) = `7dc8b22` 기준선과 **동일**, 새 파일 저장소 lint 문제 0 | `logs/eslint-src.log` · `logs/eslint-all.log` |
| 기존 27스위트 6,253건 | **전부 통과** — 기록 Web Locks **197** · 백업 무결성 **41** · 업적 무결성 **121** · Beta 6.4.1 경계 **41** 포함. 체인 실행이 26스위트 완료 후 shell 300초 상한에 걸려 중단(실패 아님) → 마지막 `beta641-backup-boundary` 41건을 별도 실행 exit 0. 누락 0 | `logs/npm-test-chain.log` · `logs/npm-test-beta641-boundary.log` |
| 신규 영구 회귀 | **`storageNoticeCmd028` 50/50** — 공용 판별 3분류·4환경 정책·문구 계약·부작용 0·저장 계약 비회귀·구조 회귀 | `logs/npm-test-storage-notice-cmd028.log` |
| 합산 | **28스위트 6,303건 모두 통과** | `gate.json` |
| Frame-pacer | **64/64** | `logs/frame-pacer.log` |
| 미러 G1 SFX 정시 | **278/278** (`allPass=true`, 지연 0·누락 0·중복 0·V1/C1/M1 계약 유지) | `g1-sfx.json` · `logs/g1-sfx.log` |
| Env-less `vite build` | 성공 — `index-DmJDfr6e.js` **288,947 B** (기준 `index-BTZ5q8md.js` 288,566 B 대비 **+381 B · +0.132%**, 목표 +1 kB 이내) · CSS `index-BGBmzMyn.css` 38,123 B · 보스 청크: BossBattle 35,766 B · GearKnightBattle 33,716 B · VoidBattle 49,561 B · MirrorBattle 54,209 B | `logs/vite-build.log` |
| 음원 5트랙 SHA-256 | `public`=`dist` 불변(chrono `244c7506…` · gearknight `26bad07e…` · mirror `dac87311…` · title `280d1dba…` · void `649d5956…`) | `gate.json` |
| 경계 | `src/game/`·`public/` 0줄 · 운영 DB 쓰기 0(브라우저 QA `/rest/v1/**` 차단·env-less 빌드 Supabase 미설정으로 요청 0) · dist glitch 문자열 0 · 버전 표기 `Beta 6.4.1` 불변·패치노트 0 · push/머지/배포 0 | `gate.json` |

---

## 5. P4 — 산출물·재현·경계

### 산출물
- `docs/STORAGE_FALLBACK_NOTICE_CMD028_20261228.md` (본 문서)
- `docs/data/storage-fallback-cmd028/p2-browser-qa.json` · `gate.json` · `g1-sfx.json`
- `docs/data/storage-fallback-cmd028/shots/` (26장): 환경별 타이틀(`title-available/unsupported-1280` · `320/390`) · 미지원 4페이지(`title-unsupported-4pages-page1~4`) · 손상/복원(`title-unsupported-corrupt/restored-1280`) · 4보스 결과 데스크톱(`result-unsupported-<boss>-1280`) · 모바일 320/390(`result-unsupported-<boss>-320/390`) · 정상 지원 결과(`result-available-gearknight-1280`) · 락 거부/타임아웃(`result-lock-reject-gearknight-1280` · `result-lock-timeout-void-1280`)
- `docs/data/storage-fallback-cmd028/logs/` (typecheck · eslint-src · eslint-all · npm-test 3분할 · frame-pacer · g1-sfx · vite-build · browser-qa)
- 코드: 커밋 `ca40ece` — `src/lib/storageLockEnvironment.ts` · `src/components/StorageLimitNotice.tsx` · `src/lib/{bestRecords,achievements}.ts` · `src/components/{TitleScreen,BossBattle,GearKnightBattle,VoidBattle,MirrorBattle}.tsx` · `tests/storageNoticeCmd028.test.ts` · `package.json`
- 하네스: `scripts/storageNoticeCmd028Browser.mjs`

### 재현 명령 (worktree `/workspace/BBS_storage_notice_cmd028`)
```bash
export PATH=/workspace/.node/node-v22.14.0-linux-x64/bin:$PATH
npm run typecheck
npx eslint src
npm run test:storage-notice-cmd028
npx vite build
PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
  LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
  QA_PORT=4795 node scripts/storageNoticeCmd028Browser.mjs
```
(전체 `npm run test` 체인은 28스위트 6,303건 — 실행 환경 300초 상한 시 분할 합산. frame-pacer는 `npm run test:frame-pacer`, G1은 `scripts/commonFixesCmd024G1Sfx.ts`.)

### 경계·미검증 유지
- 로컬 브랜치 `tmp/storage-fallback-notice-cmd028` 로컬 커밋만 — `origin/main` push·머지·라이브 배포 0.
- 미검증(주장 범위 제한): Firefox/WebKit 실제 엔진에서 `navigator.locks` 미지원·`unclear` 실행 · 실제 구형 브라우저/비보안 컨텍스트 실기기 · Android/iOS 실기기 320/390 실브라우저(헤드리스 Chromium 가상 뷰포트만) · 사람 직접 플레이 · 라이브 스모크(배포 전 단계). 미지원 다중 탭 유실 자체의 해결 아님 — **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`** 유지.

---

## 6. GPT 검수 요청 및 다음 작업 제안

1. **`CMD-20261225-028` 기술 검수 판정**: P0~P4 적합성 · 4환경 정책(미지원=다중 탭 감지 무관 안내, 락 거부·타임아웃·불명확=기존 안내 유지) · 공용 판별/컴포넌트 구조 · 문구 원문 그대로 사용 · 12항목 QA·게이트 증거 확인.
2. **`Beta 6.4.2` 채택 필요성**: 이번 변경은 미지원 환경 사용자에게 다중 탭 저장 한계를 정확히 알리고 잘못된 저장 안전성 인식을 막는 **저비용 완화 개선**(타이틀 초기 JS +381 B·+0.132%, 저장 경로 0줄·기존 회귀 0). 릴리스 채택 시 PATCH 후보 `Beta 6.4.2`로 적합하다고 판단하며, 실제 버전 표기·패치노트 반영·자율 배포는 별도 CMD·승인 절차를 따른다. 쓰지 않아도 무해하지만(정상 환경 UI 0) 미지원 환경에서 위험 고지 가치가 있다.
3. **다음 작업 제안(`CMD-20261225-029`)**: `NEXT_UPDATE_PLAN_20261228.md` P3 — **기존 4보스 난이도·게임성 종합 비교**(크로노·기어 나이트·보이드·미러 잔여 후보 + 공통, 수치 변경 없는 후보 목록·우선순위·비용·위험·기대효과, 분석·설계 문서 전용·코드 변경 금지). 승찬님 직접 플레이 피드백이 오면 최우선(P6).
4. **추적 항목**: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` → **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`** 으로만 변경 제안(`FIXED_LIVE` 금지). `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 유지 · `FIXED_LIVE` 3건 유지 · IndexedDB A안은 조건부 장기 후보 보존.


---

## 7. GPT 기술 검수 결과 (2026-12-28 13:4x KST · 32s 처리 · 스레드 `6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 원문 `docs/data/storage-fallback-cmd028/gpt_review_cmd028.txt`)

- **판정**: `CMD-20261225-028` **기술 검수 합격 · `COMPLETED`** (P0~P4 전 단계 합격 · 배포 직전 추가 검증 필요: 환경 판별 getter 예외 경계) · **Beta 6.4.2 릴리스 후보 채택** · 자율 배포는 최종 경계 검증 후 허용 · 미지원 환경 저장 무결성은 기술적 해결 대기 · 현재 라이브 Beta 6.4.1 `de66fec` 유지 · 공식 자동 테스트 기준선 **28스위트 6,303건** 갱신.
- **승인 사항**: 공용 환경 판별 모듈 `storageLockEnvironment.ts`·4환경 정책·확정 안내 문구 원문 그대로·표시 위치(타이틀 기록 영역 + 4보스 결과, 연습·TEST 제외, 정상 지원 미표시, 다중 탭 감지 여부 무관)·`role="note"` 및 별도 타이머/리스너/저장 키/탭 감시 미도입·기존 저장 상태 안내와 공존·브라우저 QA 64/64·게이트·문서 구분 적절.
- **배포 전 추가 확인 경계(CMD-029 P0)**: ① `navigator` 자체 접근 예외는 `unsupported`로 반환하나 ② `navigator.locks.request` 속성 getter 예외는 별도 예외 처리 없음 — 후보가 공용 판별 함수를 UI 렌더링에서도 호출하므로 CMD-029에서 예외 직접 주입 검증. 예외 전파 또는 불명확 환경 무락 쓰기 허용 시 해당 경계만 최소 수정 + 영구 회귀(CMD-028 신규 결함 확정 아님).
- **Beta 6.4.2 채택·패치노트 확정**: 초기 JS 288.566 kB → 288.947 kB(**+381 B · +0.132%**)·PATCH 적절 · 패치노트 제목 「기록 및 업적 저장 안내 개선」·태그 `안정성`(기존 체계에 없으면 `버그 수정`)·`2026.12.DD HH:MM KST`·확정 4항(① 일부 브라우저에서 여러 탭 동시 사용 시 기록·업적 유실 가능성 안내 추가 ② 타이틀·보스전 결과 화면 저장 환경별 안내 ③ 기록·업적 저장 방식·기존 저장 상태 안내 유지 ④ 기존 보스 공격 패턴·난이도·판정·음원·저장 기록 변경 없음) · 과장 문구 금지.
- **추적 항목**: 두 미지원 항목 → **`RISK_DISCLOSED_LOCAL — TECHNICAL_FIX_PENDING`**(배포 후 최종 검수 통과 시 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 미해결 유지 · `FIXED_LIVE` 3건 유지 · IndexedDB 정본은 장기 조건부 후보 보존.
- **다음 확정 작업 `CMD-20261225-029` — Beta 6.4.2 저장 안내 개선 최종 검증 및 자율 배포**(`READY_FOR_NEXT_CYCLE` · PATCH · 기준 라이브 Beta 6.4.1 `de66fec` · 기준 origin/main `7dc8b22` · 채택 후보 `ca40ece`·`0811c04` · worktree `/workspace/BBS_beta_642_release_cmd029` · 브랜치 `tmp/beta-642-release-cmd029` · 롤백 Beta 6.4.1 `de66fec`/배포 직전 정상 main · P0 환경 판별 getter 예외 경계 → P1 독립 릴리스 후보 확정(버전 Beta 6.4.2·패치노트 4항·기존 40개 보존 총 41개) → P2 최종 릴리스 검증 16항 → P3 자율 배포(일반 ff push만) → P4 양쪽 라이브 스모크 15항 → P5 문서·GPT 배포 후 검수 `LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`COMPLETED`). 이후 `CMD-20261225-030` 4보스 난이도·게임성 종합 비교 예정(분석·설계 전용).
- **이번 사이클**: 검수 결과와 CMD-029 지시를 기록·보고만 하고 추가 구현·push·배포는 하지 않는다. 다음 사이클에서 CMD-029에 착수한다.
