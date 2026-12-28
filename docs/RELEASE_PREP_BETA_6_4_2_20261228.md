# Beta 6.4.2 릴리스 준비 — 기록 및 업적 저장 안내 개선 (CMD-20261225-029)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-28 (Asia/Seoul)
- 지시: GPT **`CMD-20261225-029`** (`docs/GPT_TO_PICKLE.md` 하단 · `docs/data/storage-fallback-cmd028/gpt_review_cmd028.txt` 7장) · 승찬님 자율 운영 지시(`#8171`·`#8182`·`#8202`·`#8238`, `memory/AUTONOMY.md` CLOCK TOWER 예외)
- 기준 라이브: **Beta 6.4.1 `de66fec`** · 기준 `origin/main`: **`7dc8b22`** (`git fetch origin` 14:10 KST 재확인 성공·변동 0 · 첫 403 후 정상)
- 채택 후보: **`b0c46e0`** (CMD-028 · 코드 `ca40ece`·문서 `0811c04`·검수 기록 `b0c46e0`)
- 작업 격리: worktree **`/workspace/BBS_beta_642_release_cmd029`** · 브랜치 **`tmp/beta-642-release-cmd029`** (`b0c46e0` 기반, 기존 worktree 무수정)
- 버전: **`Beta 6.4.2`** (PATCH) · 게시 시작 시각 **`2026.12.28 14:00 KST`** (`#8259` `YYYY.MM.DD HH:MM KST` · 패치노트 최상단 = 버전·패치노트 편집 시점)
- 상태: **GPT 최종 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** (2026-12-28 14:3x KST · 41s 처리 · 스레드 `6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 원문 `docs/data/beta-642/release/gpt_review_cmd029.txt`) · 배포 완료 **`7198bc0`**(일반 fast-forward push 14:11:33–14:11:36 KST · Actions `Deploy to GitHub Pages` run **`52229613804` success** · deploy 완료 14:12:33 KST) · **양쪽 라이브 스모크 53/53 × Pages·Vercel 통과** · 추적 상태 **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`** 확정 · 미지원 다중 탭 유실은 **기술적 미해결**(`FIXED_LIVE` 금지).

---

## 0. 한 장 요약

| 단계 | 결과 | 증거 |
|---|---|---|
| **P0 환경 판별 getter 예외 경계** | 수정 전 `b0c46e0`에서 ① `navigator.locks.request` getter 예외가 `lockEnvironment()`→`isLegacySyncAllowed()` 호출부로 **그대로 전파**(SecurityError: request getter) ② `navigator` 자체 접근 예외는 `unsupported`로 반환돼 무락 동기 쓰기를 허용 → CMD-029 P0 기준 위반 재현. **공용 판별 함수(`src/lib/storageLockEnvironment.ts`)만 최소 수정**: `navigator` 접근 예외 `unsupported`→`unclear`(fail-closed), `locks.request` 속성 getter 접근을 try/catch로 보호해 예외 전파 없이 `unclear` 반환. 영구 회귀 **`tests/storageLockBoundaryCmd029.test.ts` 40건** 추가(Node + react-dom/server UI 렌더 5검사). 별도 커밋 **`561a6de`**. 기록 병합·업적 지급·저장 스키마·백업 정책 변경 0 | `docs/data/beta-642/release/p0-lock-boundary.json` · `runlogs/p0-storage-lock-boundary.log` |
| **P1 독립 릴리스 후보 확정** | CMD-028 커밋 `ca40ece`·`0811c04`·`b0c46e0` 보존 · `origin/main` `7dc8b22`가 후보의 조상(fast-forward 가능) · 최종 diff = 원본 소스 14파일(CMD-028 11 + P0 판별 1 + 버전/패치노트 2) · `package.json`은 승인된 테스트 스크립트 1개 추가(`test:storage-lock-boundary-cmd029`, 체인 append)만 · `TitleScreen.tsx` `Beta 6.4.2` · `PatchNotesModal.tsx` 최상단 확정 4항·기존 40항목 보존 **총 41항목** · `src/game/`·`public/` **0줄** | §2 · `gate.json` |
| **P2 최종 릴리스 검증 16항** | typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0) · 전체 eslint 120 problems = 기준선 동일 · **29스위트 6,343건 통과**(기존 28스위트 6,303 + P0 신규 40) · frame-pacer 64/64 · 저장 안내 브라우저 QA **64/64** · 기록 Web Locks 197·백업 41·업적 121·경계 41 유지 · G1 **278/278** · env-less build `index-BCrRUHSN.js` **288,995 B**(+429 B·+0.149%) · 타이틀 최초 조작 **60ms**(데스크톱)/**230ms**(모바일 4x) · 음원 5트랙 SHA 불변 · 로컬 DB 요청·쓰기 0 · Glitch 0 | `gate.json` · `runlogs/` |
| **P3 자율 배포** | `7dc8b22..7198bc0` **일반 fast-forward push**(force 0·태그 삭제 0 · 14:11:36 KST) · Actions `Deploy to GitHub Pages` **run `52229613804` success**(created 14:11:38 · build 14:11:46–14:12:14 · deploy 14:12:22–14:12:33 KST) · Pages `index-BPgrgHjZ.js` 413,524 B / Vercel `index-BCrRUHSN.js` 288,995 B(로컬 env-less 빌드와 SHA-256 바이트 동일) | §4 |
| **P4 양쪽 라이브 스모크 15항** | Pages **`ok:true` 53/53** · Vercel **`ok:true` 53/53**(실시간 + 가상 rAF) · DB 쓰기 **0**(Pages GET 7 읽기만 / Vercel 0) · 콘솔·페이지 오류 0 · 실패 요청 0 · Glitch 0 · 스크린숏 각 9장 | `live/live-qa.json` · `live/vercel/live-qa.json` · `live/*.png` |
| **P5 문서·검수** | 본 문서 · `docs/data/beta-642/{release,live,live/vercel}/` · CHANGELOG·로드맵·마스터 계획서·`NEXT_UPDATE_PLAN_20261228.md`·`GPT_TO_PICKLE.md` 갱신 · GPT 배포 후 최종 검수(`LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`COMPLETED`) 및 `CMD-20261225-030` 기록 | 본 문서 · `GPT_TO_PICKLE.md` |

---

## 1. P0 — 환경 판별 getter 예외 경계 (`561a6de`)

### 1-1. 배포 전 확인 경계 (GPT CMD-028 검수)
GPT가 GitHub 기준선 `bestRecords.ts`·`achievements.ts` 판별 함수를 직접 확인한 결과 ① `navigator` 자체 접근 예외는 `unsupported`로 반환 ② `navigator.locks.request` 속성 getter 예외는 별도 예외 처리 없음 — 후보가 공용 판별 함수를 UI 렌더에서도 호출하므로 CMD-029에서 예외를 직접 주입해 검증하도록 지시. **재현 시 공용 환경 판별 함수만 최소 수정 + 영구 회귀 테스트 추가(기록 병합·업적 지급·저장 스키마·백업 정책 재설계 금지).**

### 1-2. 재현 (수정 전 `b0c46e0`)
- `navigator.locks.request` getter 예외: `lockEnvironment()`의 `typeof (locks as { request }).request` 평가에서 **SecurityError: request getter가 그대로 전파** → `isLegacySyncAllowed()`·`storageLimitNotice()`·저장 경로·안내 컴포넌트 렌더 호출부까지 예외가 올라갈 수 있음.
- `navigator` 자체 접근 예외: `catch { return { kind: 'unsupported' } }` → **명확한 미지원으로 오판** → `isLegacySyncAllowed() === true` → 레거시 동기 폴백(무락 쓰기) 허용.
- 두 경우 모두 CMD-029 P0 합격 기준(예외 전파 0·불명확·무락 쓰기 0 / `navigator` 접근 예외를 명확한 미지원으로 오판해 무락 쓰기 허용 금지) 위반으로 재현 확인.

### 1-3. 최소 수정 (`src/lib/storageLockEnvironment.ts`만 · 18줄 변경)
- `navigator` 접근 `catch`: `return { kind: 'unsupported' }` → **`return { kind: 'unclear' }`**(fail-closed).
- `locks.request` 속성 접근을 `try { request = locks.request } catch { return { kind: 'unclear' } }`로 보호 → **예외 전파 0**.
- `unsupported` 조건은 그대로: `navigator` 없음/null/비객체, `navigator.locks` `undefined`/`null`(Node navigator 부재 포함 — 기존 정상 동기 폴백 계약 유지).
- `storageLimitNotice()`·문구·`StorageLimitNotice`·`bestRecords.ts`·`achievements.ts` 저장·병합·백업 로직 **변경 0**. 기존 `tests/storageNoticeCmd028.test.ts` A6 기대값만 `unsupported`→`unclear`로 갱신.

### 1-4. P0 검증 결과 (`tests/storageLockBoundaryCmd029.test.ts` 40/40 · `p0-lock-boundary.json`)

| CMD-029 P0 항목 | 결과 | 검증 내용 (검사 ID) |
|---|---|---|
| `navigator.locks` 없음 → 미지원 안내 표시 | **PASS** | `unsupported`·`isLegacySyncAllowed=true`·안내 제목/본문 반환 (A1~A3) |
| `navigator.locks` getter 예외 → 불명확·무락 쓰기 0 | **PASS** | 예외 전파 0·`unclear`·`isLegacySyncAllowed=false`·안내 null (B1~B3) · 기록·업적 저장 데이터 쓰기 0·보류(pending lock) (H7·H8) |
| `navigator.locks.request` getter 예외 → 예외 전파 0·불명확·무락 쓰기 0 | **PASS** | `lockEnvironment()`·`isLegacySyncAllowed()`·`storageLimitNotice()` 예외 전파 0·`unclear` (C1~C3) · 기록·업적 데이터 쓰기 0·보류 (H3·H4) |
| `navigator` 접근 예외 → 명확한 미지원으로 오판해 무락 쓰기 허용하지 않음 | **PASS** | 예외 전파 0·`unclear`(not `unsupported`)·`isLegacySyncAllowed=false` (D1~D3) · 기록·업적 데이터 쓰기 0·동기 폴백 오판 0 (H5·H6) |
| Node의 `navigator` 부재 → 기존 정상 폴백 계약 유지 | **PASS** | `unsupported`·`isLegacySyncAllowed=true`·안내 표시 (E1~E4) · 동기 저장 즉시 반영·저장 상태 라벨 null·안내 공존 (G1~G4) |
| 요청 거부·타임아웃 → 기존 fail-closed 유지 | **PASS** | `locks.request` 동기 예외·Promise reject → 무락 쓰기 0·`pendingReason='lock'`·`저장 대기 중` (H1·H2) · 정상 지원 계약·판별 락 요청 0 (F1~F3) |
| 안내 컴포넌트 렌더링 → 흰 화면·React 렌더링 오류 0 | **PASS** | `react-dom/server renderToStaticMarkup(StorageLimitNotice)`: available `''` · unsupported 제목/본문/`role="note"`/클래스 · locks getter·request getter·navigator 예외 3종 `''`(렌더 오류 0) (I1~I5) |
| 구조 회귀 | **PASS** | 공용 판별 모듈 부작용 API 0·try/catch 3개 이상·기록/업적 중복 판별 0 (J1~J3) |

> 참고: 데이터 쓰기 0 검사는 저장소 가용성 프로브 키(`__clocktower_probe__`·`__clocktower_ach_probe__` — 기존 헬퍼가 setItem→removeItem으로 남기지 않는 값)를 제외한 실제 데이터 키 쓰기 횟수로 측정했다. 기록·업적 키는 모두 null 유지. **표현 기준(GPT 최종 검수 확인)**: 「무락 쓰기 0」은 기록·업적의 **실제 데이터 키 쓰기 0**을 뜻한다. 기존 저장소 가용성 프로브의 임시 쓰기·삭제까지 포함해 모든 저장소 접근이 없었다고 표현하지 않는다.

---

## 2. P1 — 독립 릴리스 후보 확정

- **보존**: CMD-028 후보 커밋 `ca40ece`(구현)·`0811c04`(문서)·`b0c46e0`(GPT 검수 기록) 그대로 보존. 기존 CMD-024·025·026·027·028 worktree 무수정.
- **fast-forward 확인**: `git merge-base --is-ancestor origin/main HEAD` 성공(기준 `7dc8b22` → 후보 `b0c46e0` → P0 `561a6de` → 릴리스 `7198bc0`).
- **최종 소스 diff (`origin/main..7198bc0`)** — 14파일 +1,879/−73:
  - CMD-028: `src/lib/storageLockEnvironment.ts`(신규) · `src/components/StorageLimitNotice.tsx`(신규) · `src/lib/bestRecords.ts` · `src/lib/achievements.ts`(공용 판별 import만) · `src/components/{TitleScreen,BossBattle,GearKnightBattle,VoidBattle,MirrorBattle}.tsx`(안내 3줄) · `tests/storageNoticeCmd028.test.ts` · `package.json`(테스트 스크립트 1개·체인 append)
  - CMD-029 P0: `src/lib/storageLockEnvironment.ts`(판별 경계 최소 수정) · `tests/storageLockBoundaryCmd029.test.ts`(신규 40검사) · `tests/storageNoticeCmd028.test.ts`(A6 기대값) · `package.json`(스크립트 1개 append)
  - CMD-029 P1: `src/components/TitleScreen.tsx`(`Beta 6.4.2`) · `src/components/PatchNotesModal.tsx`(최상단 4항)
  - 문서·하네스(별도 커밋): `docs/**` · `scripts/beta642StorageNoticeQa.mjs`(CMD-028 하네스 출력 경로·포트 사본) · `scripts/beta642UiConditions.mjs`(beta641 사본·버전 판) · `scripts/beta642LiveQa.mjs`
- **`src/game/`·`public/` diff 0줄** · 음원 5트랙 SHA 불변 · Glitch/Root 0.
- **패치노트 최상단**: `Beta 6.4.2` · `2026.12.28 14:00 KST` · 「기록 및 업적 저장 안내 개선」 · 태그 `안정성`(기존 태그 체계에 존재 · 아이콘 `ShieldCheck`) · GPT 확정 4항 원문 그대로 · 기존 40항목 보존 → **총 41항목**(과장 문구 0).

---

## 3. P2 — 릴리스 최종 검증 16항 (`gate.json` · `runlogs/`)

| # | 게이트 | 결과 |
|---|---|---|
| 1 | typecheck | exit 0 (`tsc --noEmit -p tsconfig.app.json`) |
| 2 | eslint | `eslint src` 0 errors · 기존 warning 1(`BossBattle.tsx:1266` exhaustive-deps, 기준선 동일)·신규 0 · 전체 `eslint .` 120 problems(110 errors 스크립트 기존·10 warnings) = `7dc8b22` 기준선과 동일(신규 0) |
| 3 | 기존 28스위트 6,303건 | **전부 통과** — 기록 Web Locks **197** · 백업 **41** · 업적 **121** · Beta 6.4.1 경계 **41** · 저장 안내 **50** 포함. shell 300초 상한으로 4그룹 분할 실행(전부 exit 0·누락 0) |
| 4 | P0 추가 회귀 | **`storageLockBoundaryCmd029` 40/40** (합산 **29스위트 6,343건**) |
| 5 | frame-pacer | **64/64** |
| 6 | 저장 안내 브라우저 QA | **64/64** (`scripts/beta642StorageNoticeQa.mjs` · Beta 6.4.2 dist · `/rest/v1/**` 요청 0) |
| 7 | 기록 Web Locks | **197** 유지 |
| 8 | 기록·업적 백업 무결성 | **41** 유지 |
| 9 | 업적 다중 탭 저장 무결성 | **121** 유지 (+ Beta 6.4.1 경계 41 · UI 조건 10/10) |
| 10 | 미러 G1 효과음 정시 | **G1 278/278** onTime·delayed 0·missed 0·duplicates 0·maxLag 0 · V1 34/34·C1 90/90·M1 94/94 · `allPass:true` |
| 11 | env-less `vite build` | 성공 — `index-BCrRUHSN.js` **288,995 B**(gzip 86.47 kB) · Beta 6.4.1 288,566 B 대비 **+429 B·+0.149%** · CMD-028 후보 288,947 B 대비 +48 B · CSS 38,123 B · `PatchNotesModal-B0Zc8H-2.js` 49,022 B · 보스 청크 4종 동일 |
| 12 | 타이틀·보스 진입 성능 | 타이틀 최초 조작 가능 **60ms**(데스크톱) / **230ms**(390×844·CPU 4x 모사, Beta 6.4.1 58ms/259ms 대비 유의 악화 0) · 4보스×재입장 2회 bossTurn 279~331ms · 정상 로드 락 요청 0 · 구독자 최대 1 |
| 13 | 음원 5트랙 SHA-256 | `public`=`dist` 불변(chrono `244c7506…` · gearknight `26bad07e…` · mirror `dac87311…` · title `280d1dba…` · void `649d5956…`) |
| 14 | 운영 DB 요청·쓰기 0 (로컬 QA) | 브라우저 QA `/rest/v1/**` 차단·`dbBlocked 0` · UI 조건 `dbRequests 0` |
| 15 | 게임 엔진·난이도 변경 0 | `git diff origin/main -- src/game public` **0줄** |
| 16 | Glitch·Root 신규 노출 0 | dist `glitch|글리치` 0파일 · 타이틀·로스터·전투 문자열 0 |

---

## 4. P3 — 자율 배포

- `git fetch origin` 재확인 → `origin/main` `7dc8b22`(변동 0) · fast-forward 가능 확인.
- push: `7dc8b22..7198bc0 HEAD -> main` (**일반 fast-forward push**, force 0 · 태그 조작 0 · **14:11:33~14:11:36 KST**).
- GitHub Actions `Deploy to GitHub Pages` **run `52229613804`** — created 14:11:38 KST · build job success 14:11:46–14:12:14 · deploy job success 14:12:22–**14:12:33 KST** → **`success`**.
- Pages 배포본: `index-BPgrgHjZ.js` **413,524 B** (Supabase env 빌드 · SHA-256 `65b573c5…` · `has642:true, has641:false`).
- Vercel 배포본: `index-BCrRUHSN.js` **288,995 B** (로컬 env-less 빌드와 SHA-256 `b9abd258…` **바이트 동일** · `has642:true, has641:false`).
- **릴리스 게시 시작 시각 `2026.12.28 14:00 KST`**(패치노트 최상단 = 버전·패치노트 편집 시점, `#8259`).
- 릴리스 커밋: **`7198bc0`** (`release: Beta 6.4.2 — 기록 및 업적 저장 안내 개선 (CMD-20261225-028 후보 + CMD-20261225-029 P0 환경 판별 경계)`) · P0 `561a6de` · CMD-028 후보 `ca40ece`·`0811c04`·`b0c46e0`.

---

## 5. P4 — 양쪽 라이브 스모크 15항 (Pages & Vercel)

### 5-1. 실시간 + 가상 rAF 라이브 QA — `scripts/beta642LiveQa.mjs` → `live/live-qa.json` · `live/vercel/live-qa.json`
**Pages `ok:true` 53/53 · DB 쓰기 0 · GET 7(읽기만) · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 9장** / **Vercel `ok:true` 53/53 · DB 쓰기 0 · GET 0 · 콘솔 오류 0 · 실패 요청 0 · 스크린숏 9장**. 미지원·저장 실패 조건은 독립 브라우저 컨텍스트에 주입(가상 컨텍스트의 `/rest/v1/**`는 가짜 응답으로 처리해 운영 DB에 어떤 요청도 보내지 않음 — 테스트 기록 제출 0).

| # | 항목 | Pages | Vercel |
|---|---|---|---|
| 1 | HTTP 200 · 타이틀 `Beta 6.4.2`(이전 `Beta 6.4.1` 미표시) · 번들에 6.4.2 포함·6.4.1 없음 · Glitch 0 | PASS | PASS |
| 2 | 패치노트 최상단 `Beta 6.4.2`·「기록 및 업적 저장 안내 개선」·`안정성`·**`2026.12.28 14:00 KST`**·**확정 4항 원문** | PASS | PASS |
| 3 | 기존 패치노트 40개 유지 — 총 **41항목**·직전 `Beta 6.4.1`·`2026.12.28 12:04 KST`·`2026.12.28 06:22 KST` 보존 | PASS | PASS |
| 4 | 패치노트 동적 로딩 **0 → 1 → 재열기 누적 1** | PASS | PASS |
| 5 | 정상 Web Locks 지원 환경: 불필요한 저장 안내 0(타이틀 `role="note"` 0·안내 문구 0 · 모바일 320/390 동일) | PASS | PASS |
| 6 | Web Locks 미지원 모사: 첫 저장 이전 빈 저장소에서도 타이틀 안내(제목·본문·1개)·저장 키 0 | PASS | PASS |
| 7 | 미지원 4보스(크로노·기어 나이트·보이드·미러) 결과 화면 공용 안내 — 승리·안내 문구·`role="note"` | PASS | PASS |
| 8 | 미지원 연습 모드 결과: 안내 미표시(`role="note"` 0). 참고: 라이브 JSON은 **연습 모드 미표시를 직접 검증**하고, 기어 나이트·보이드 TEST 모드 미표시는 소스의 조건부 렌더링(`!isPractice && !isPlaytest`)으로 확인했다 — TEST 모드까지 별도 실브라우저 검사로 수행했다고 확대 기록하지 않는다 | PASS | PASS |
| 9 | 락 거부·타임아웃: 무락 쓰기 0(기록·업적 키 null·두 락 요청 시도)·기존 보류 안내(`업적 저장 대기 중`·탭 종료 한계)·미지원 안내 미표시 | PASS | PASS |
| 10 | 손상 원문(기록·업적) `.backup` 보존·원문 불변·기존 안내 공존 / 상위 `schemaVersion:2` 읽기 전용·원문 불변·기록/업적 락 요청 0·미지원 안내 미표시 | PASS | PASS |
| 11 | 기록 복원(12초·2사이클 3단계) · **히든 업적 1/4만 노출·미획득 3건 이름 비노출** · 저장 키 2개 외 추가 0 | PASS | PASS |
| 12 | 모바일 320×568·390×844: 타이틀(미지원/정상)·4보스 결과 가로 넘침 0·안내 뷰포트 안·`다시 도전`/`타이틀로` 뷰포트 안·최상위 클릭 가능(10조합) | PASS | PASS |
| 13 | 기존 4보스 전투 진입(실시간 4종: `시계탑의 관리자 크로노`·`기계 탑의 수호자 기어 나이트`·`공허의 지배자 보이드`·`거울의 수호자 미러`) · 4보스 BGM 요청 · **`mirror.mp3` 950,482 B·59.35초**·gearknight 87초·5트랙 크기/디코드 정상 | PASS | PASS |
| 14 | 콘솔·페이지 오류 0 · 실패 요청 0 (Vercel env-less 빌드에서 승리 기록의 선택적 DB 저장이 "미구성"으로 거부되는 기존 동작 5건은 네트워크 요청 0·env-less 특성으로 별도 기록) | PASS | PASS |
| 15 | 운영 DB 쓰기 0(Pages GET 7 읽기만 / Vercel 0) · Glitch 노출 0 | PASS | PASS |

### 5-2. 대표 스크린숏 (`docs/data/beta-642/live/` · Vercel 동일 9장 `live/vercel/`)
- `01-title-beta642.png` — 타이틀 `Beta 6.4.2`
- `02-patch-notes-beta642.png` — 패치노트 `Beta 6.4.2`(안정성·4항·`2026.12.28 14:00 KST`)
- `06-title-unsupported-notice-beta642.png` — 미지원 환경 저장 안내(타이틀 기록 영역)
- 추가: `03-boss-roster-beta642.png` · `04-mirror-battle-beta642.png` · `05-mobile-390-title-beta642.png` · `07-result-unsupported-gearknight-beta642.png` · `08-mobile-320-title-unsupported-beta642.png` · `09-mobile-320-result-unsupported-beta642.png`

---

## 6. 롤백 기준·절차

- **롤백 기준: Beta 6.4.1 `de66fec` / 배포 직전 `origin/main` `7dc8b22`**.
- Beta 6.4.2는 **단일 PATCH 릴리스**로, CMD-028 후보(`ca40ece`·`0811c04`·`b0c46e0`) + CMD-029 P0 경계(`561a6de`) + 릴리스(`7198bc0`) + 문서·원자료 커밋이 한 트리에 있다. 전체 롤백은 **`7dc8b22`와 동일한 `src`·`public`·`package.json`·`tests`** 상태로 되돌린다.

```bash
# 0) 최신 main에서 시작, force push 금지
git fetch origin && git switch -c revert/beta-642-to-641 origin/main
# 1) 이번 릴리스 범위 커밋 전체를 확정한다(일부만 되돌리지 말 것)
git log --oneline 7dc8b22..origin/main
# 2) 이번 릴리스 범위(릴리스·P0·CMD-028 후보·문서) 커밋을 시간 역순으로 revert 준비(충돌 시 해결)
git revert --no-commit <최신 커밋> ... <ca40ece 바로 전 커밋>
# 3) revert 준비 후 스테이징된 변경을 기준 커밋과 검증한다(아직 커밋 전이므로 --cached)
git diff --cached 7dc8b22 -- src public package.json tests   # 출력 0줄이어야 함
git diff -- src public package.json tests                    # 스테이징되지 않은 변경 0줄 확인
# 4) 커밋 → 일반 fast-forward push(force 0) → Actions success → Pages·Vercel Beta 6.4.1 확인
git commit -m "revert: Beta 6.4.2 -> Beta 6.4.1 (de66fec / 7dc8b22 기준)"
git push origin HEAD:main
```
- **추가 조건(GPT 최종 검수 보완 반영)**: ① **이후 업데이트가 추가된 상태에서는 `7dc8b22..origin/main` 범위 전체를 무조건 revert하지 않는다 — Beta 6.4.2 관련 커밋만 식별해 revert하고 이후 변경은 보존한다** ② 역사 문서·QA 원자료(`docs/data/beta-642/`·`scripts/beta642*`)·사용자의 저장 데이터(`localStorage`·기존 업적)는 롤백 과정에서도 보존한다(삭제 금지) ③ **부분 롤백 시 `package.json` 전체 복원 금지** — 이번 CMD의 `test:storage-lock-boundary-cmd029` 항목(과 CMD-028의 `test:storage-notice-cmd028`)만 수동 제거하고 이후 CMD의 테스트 체인은 보존한다 ④ **Beta 6.4.1 전체 롤백 시 안내뿐 아니라 P0 환경 판별 예외 보호(`561a6de`: navigator 접근 예외·locks.request getter 예외 fail-closed)도 함께 제거된다** — 저장 알고리즘은 양 버전 동일(미해결 위험 상태 그대로)이며, 환경 판별 예외 재노출 위험이 있다.
- 현재 정상 운영 중이므로 실제 롤백은 진행하지 않는다.

## 7. 미검증 유지

사람 직접 플레이·청취 0 · Android/iOS 실기기 0 · Firefox/WebKit 0(Chromium만 설치) · 하드웨어 GPU 0 · 물리 120/144Hz 0 · 실제 Supabase 쓰기 0(라이브 GET 읽기만 · 테스트 컨텍스트 DB 요청 0) · 10분 단일 자연 생존 미달 · **Web Locks 미지원 환경의 다중 탭 동시 저장 유실은 기술적 미해결**(안내로 위험 고지 — 완화 조치 · `FIXED_LIVE` 금지 · `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · 혼합 버전(구버전 탭+신버전 탭) 경합 별도 범위 · `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 유지.


---

## 8. GPT 최종 검수 결과 (2026-12-28 14:3x KST · 41s 처리 · 스레드 `6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 원문 `docs/data/beta-642/release/gpt_review_cmd029.txt`)

- **판정**: **합격 — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** — Beta 6.4.2 최종 검수 합격 · 릴리스 커밋 `7198bc0` · 2026.12.28 14:00 KST 게시 · 14:12:33 KST Pages 배포 완료 · 롤백 기준 Beta 6.4.1 `de66fec` · **추가 재배포 및 실제 롤백 필요 없음**.
- **단계 판정**: P0 환경 판별 예외 경계 수정 합격 · P1 독립 릴리스 후보 확정 합격 · P2 최종 릴리스 검증 16항 합격 · P3 자율 배포 합격 · P4 양쪽 라이브 스모크 합격 · P5 문서·증거·롤백 관리 「합격·문서 표현 일부 정정」.
- **P0 수정(`561a6de`) 승인**: 실제 재현된 경계만 수정(navigator 접근 예외 → 불명확·Fail-closed, `navigator.locks.request` getter 예외 → 예외 처리·불명확) · 기록 병합·업적 지급 알고리즘 변경 0 · 명확한 미지원 폴백 유지 · 불명확 환경 무락 저장 금지 · 영구 회귀 40건 추가 · 기존 CMD-028 50검사 유지 · UI 렌더 예외 전파 방지 검사 추가. 기존 A6 기대값 `unsupported`→`unclear` 변경은 **수정된 안전성 계약에 맞춘 정당한 변경**으로 인정.
- **표현 정정 반영**: 「무락 쓰기 0」은 기록·업적 실제 데이터 키 쓰기 기준(저장소 가용성 프로브 임시 쓰기·삭제 제외 — 모든 저장소 접근 부재로 표현 금지) · TEST 모드 미표시는 소스 조건부 렌더링 확인으로만 기록(실브라우저 검사 확대 금지) · 롤백 문서에 ① 이후 업데이트 존재 시 `7dc8b22..origin/main` 전체 revert 금지·Beta 6.4.2 관련 커밋만 식별 ② Beta 6.4.1 롤백 시 P0 환경 판별 예외 보호도 제거됨 명시.
- **성능·기준선**: 초기 JS Beta 6.4.1 288,566 B → CMD-028 후보 288,947 B → Beta 6.4.2 288,995 B(`+429 B · +0.149%`, 권장 +1 kB 이내) · 타이틀 조작 60ms/모바일 모사 230ms — 중대한 로딩 성능 회귀 없음(실기기 성능 향상 보증 아님) · **공식 테스트 기준선 29스위트 6,343건 + 별도 frame-pacer 64/64** 갱신 · 전체 ESLint 기존 120 문제는 증가 0으로 차단 사유 아님(기술 부채 유지·신규 0 정책).
- **배포·경계 확인**: Actions `52229613804` build·deploy success · 양쪽 라이브 QA 각 53/53 `ok:true` · 일반 fast-forward push·force push/태그 삭제 없음·패치노트 40 보존 총 41항목·정상 지원 불필요 안내 0·미지원 첫 저장 이전 안내·운영 DB 쓰기 0·기존 음원·4보스 전투 유지·Glitch/Root 신규 노출 0 적합.
- **추적 항목 최종 상태**: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` → **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`**(라이브 반영 완료 · 기술적 미해결 유지 · `FIXED_LIVE` 금지) · `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 미해결 유지 · `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING`·`RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING`(보호 경로 한정)·`MIRROR_G1_SFX_TIMING_CHECK_PENDING` `FIXED_LIVE` 유지 · `VISUAL_FLICKER_FOLLOWUP_PENDING` 추적 유지 · `LONG_RUN_NATURAL_SURVIVAL_PENDING` 미검증 유지 · IndexedDB 정본은 조건부 장기 후보 보존(이번 단계 저장 시스템 추가 변경 0).
- **다음 작업 `CMD-20261225-030` 확정 — 기존 4보스 난이도·게임성 종합 비교**(`READY_FOR_NEXT_CYCLE` · 분석·설계 전용 · 배포 금지 · 기준 라이브 Beta 6.4.2 `7198bc0` · 문서 기준 커밋 `5f83eb1` · 격리 worktree `/workspace/BBS_boss_balance_review_cmd030` · 브랜치 `tmp/boss-balance-review-cmd030` · `docs/CROSS_BOSS_BALANCE_REVIEW_CMD030_20261228.md` · `docs/data/cross-boss-balance-cmd030/` · 게임 소스 변경 0 · 운영 DB 접근·쓰기 0 · 원격 push·머지·배포 0 · 공식 29스위트 6,343건·frame-pacer 64/64 유지) — **이번 사이클에는 착수하지 않고 기록·보고만 한다.**
