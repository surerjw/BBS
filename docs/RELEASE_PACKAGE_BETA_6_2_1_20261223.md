# Beta 6.2.1 독립 배포 준비 패키지 — Web Locks 기록 저장 안정성 (CMD-20261223-007 P0)

- 작성: 2026-12-23 (Asia/Seoul) · CLOCK TOWER 개발·QA 담당 피클
- 상태: **`DEPLOYED_VERIFIED`** — 2026-12-23 승찬님 #7438 명시 승인으로 `origin/main` 배포·GitHub Pages Actions 성공·라이브 2곳 스모크 검증 완료, GPT 최종 검수 합격(CMD-20261223-009 P0). 배포 기록은 §8 참조.
- 대상 worktree: `/workspace/BBS_release_weblocks_cmd005` · 브랜치 `tmp/release-weblocks-cmd005-20261223`
- 문서 성격: **문서·패키지 정리 전용**. 이번 사이클에서 `src/` 코드 수정 0줄, 자동 QA 재실행 0회, 원격 쓰기·배포·Preview 게시 0회.
- 근거 기록: `docs/RELEASE_CANDIDATE_WEBLOCKS_20261223.md` §1~§6.9, `docs/GPT_TO_PICKLE.md` 하단, `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md`

---

## 1. 배포 패키지 식별

### 1-1. 커밋

| 항목 | 값 | 비고 |
| --- | --- | --- |
| 기준 `origin/main` | `0995204` | Beta 6.2.0 코드 `36e5be1` + 이후 문서 커밋. 이 후보는 여기서 분기 |
| **배포 대상 코드 커밋** | **`ec6b43e`** | `rehearsal(release): 최신 origin/main(0995204) 위 Web Locks 변경만 독립 릴리스 후보` — CMD-005 P2에서 생성. 이후 `src/` 변경 0 |
| 기술 검수·증거 커밋 | `7fc7820` (CMD-006 단위 §17~§19·`scripts/webLocksCompatQa.mjs`·증거) · `7159667` (CMD-006 문서) · `090fc8b` (GPT 최종 검수·CMD-007 기록) | 테스트·스크립트·문서만. 코드·빌드 산출물 불변 |
| CMD-007 문서 | 이 문서를 포함한 로컬 문서 커밋 | 문서 전용(코드·빌드 0줄). 배포 대상 코드는 `ec6b43e` 그대로 |

- `ec6b43e`의 `src/` 변경 범위(기준 `0995204` 대비): **6파일**
  - `src/lib/bestRecords.ts` (Web Locks fail-closed 기록 직렬화·낙관 뷰·pendingOps·동일 탭 알림·syncId 경계)
  - `src/components/BossBattle.tsx` · `GearKnightBattle.tsx` · `VoidBattle.tsx` · `MirrorBattle.tsx` (무한 결과 화면의 '저장 대기 중/이 탭에만 보관 중' 표시 + 구독 수렴)
  - `src/components/TitleScreen.tsx` (최고 생존 기록 아래 저장 상태 한 줄)
  - 그 외 `src/game/**`(보스·렌더·페이서·사운드)·`src/App.tsx`·`src/lib/records.ts`·`src/lib/supabaseClient.ts`·`index.html`·`vite.config.ts`·`vercel.json`은 **변경 0**
- 테스트·스크립트: `tests/recordsWebLocks.test.ts`(197검사), `scripts/webLocksRecordsQa.mjs`(45검사), `scripts/webLocksCompatQa.mjs`(37검사), `package.json`의 `test:records-weblocks` 추가·`npm test` 체인 포함.
- **의도적 제외(혼입 0)**: Glitch(코드·UI·음원·스크립트·문자열), 전용 BGM/SFX, 새 모드·난이도, Root, Mirror 밸런스 변경, DB 스키마/데이터, IndexedDB/저널, 강제 새로고침·강제 탭 종료·기록 초기화.

### 1-2. 최종 빌드 산출물 SHA-256 (재빌드 없이 현물 검증)

| 파일 | 크기 | SHA-256 |
| --- | --- | --- |
| `dist/assets/index-DbrMjbru.js` | 509,325 bytes (509.33kB, gzip 150.20kB) | `032a1e4e329a1faac37cefabef302ec39c626e7411a7b2fec8bbbf4acc3e51df` |
| `dist/assets/index-DUogHkic.css` | 37,406 bytes (37.41kB) | `136a91c8d59efac94cc096f0b7a3cf7ff1e047aa9c3c953b200ea3ffc05f0ee6` |
| `dist/index.html` | 1,745 bytes | `c01af7e3aa117531f687d015c232aa996e1829fecadbf8c1fe3274155cc25503` |

- 이 해시는 CMD-005 최초 빌드(`ec6b43e`)와 **바이트 동일**이고, CMD-006에서 재빌드 시에도 동일함을 확인했으며, CMD-007에서도 `dist/` 현물을 직접 해시해 일치를 확인했다.
- `dist/audio/`에는 기존 5트랙(`chrono`·`gearknight`·`mirror`·`title`·`void`)만 있고 `glitch.mp3`는 없다.
  - `chrono` `244c7506…b3f0f` · `gearknight` `26bad07e…99bc7` · `mirror` `6f21a8cb…dc32a` · `title` `280d1dba…1fc06` · `void` `649d5956…334a` (모두 Beta 6.2.0 라이브와 동일 파일)
- `dist/` 정적 점검: `glitch`/`글리치` 문자열 0, `supabase.co`/`createClient`/`VITE_SUPABASE`/`service_role` 문자열 0, `Glitch v1 Preview` 0.
- 이 후보는 env 없는 로컬 빌드다(Supabase env 미포함, `/rest/v1/**` 차단 모의 QA만 수행). 운영 env 포함 빌드는 배포 시 GitHub Actions가 수행한다.

---

## 2. 기술 검수 증거 (CMD-20261223-005 / 006)

### 2-1. 검증 요약 (모두 이 후보 `ec6b43e` 빌드 기준)

| 검증 | 결과 | 증거 |
| --- | --- | --- |
| `npm run typecheck` | 통과(오류 0) | CMD-006 기록 |
| `npx eslint src` | **0 errors**, 기존 warning 1(`BossBattle.tsx` exhaustive-deps — 변경 전부터 존재) | CMD-006 기록 |
| `npm test` | **21스위트 5,644검사** 통과 (기준선 5,447 + 신규 `recordsWebLocks` 197; CMD-005 5,602 + CMD-006 42) | `docs/RELEASE_CANDIDATE_WEBLOCKS_20261223.md` §6.5 |
| `npm run test:frame-pacer` | 64/64 | CMD-006 기록 |
| `npm run build` | 성공 — §1-2 해시(CMD-005 빌드와 바이트 동일) | CMD-005/006 기록 |
| `node scripts/bossIdFormatCheck.mjs` | 앱 BossId 4개(chrono·gearknight·void·mirror) 통과, 거부 예 7건 거부 | CMD-005 기록 |
| `scripts/webLocksRecordsQa.mjs` (실제 Chromium 두 탭, S1~S5) | **45/45** — 결과의 dist SHA-256이 이번 빌드와 동일해 재사용 | `docs/data/weblocks-20261223-cmd005-release/result.json` |
| `scripts/webLocksCompatQa.mjs` (CMD-006 신규, S6~S8) | **37/37** (162.1s) | `docs/data/weblocks-20261223-cmd006-release/result.json` |
| `scripts/multiTabRecordsQa.mjs` 회귀 | 8/8 (같은 dist 재사용) | `docs/data/weblocks-20261223-cmd005-release/legacy-multitab/result.json` |
| `scripts/recordsIntegrityQa.mjs` `QA_TARGET=mirror` 회귀 | 15/15 (같은 dist 재사용) | `docs/data/weblocks-20261223-cmd005-release/records-integrity/result.json` |
| 요청 host·DB | QA 전 시나리오에서 외부 도메인 요청 0·`/rest/v1/**` 요청 0·페이지 예외 0·콘솔 오류 0 | 위 result.json들의 `externalRequests: []`, `dbRequests: 0` |

### 2-2. CMD-005 핵심 결과 (요약)

- 락 이름 `clocktower.records.best.v1`·`mode:'exclusive'` 유지, 락 콜백 안에서 최신 파일 재읽기→키별 `isBetter` 병합→`capRecords(48)`→기존과 같은 최상위 3키(`schemaVersion`·`updatedAt`·`records`)로 저장. 저장 키·포맷·산식·과거 기록 **마이그레이션 0**.
- **fail-closed**: `navigator.locks`가 있거나 상태 불명확한데 락을 얻지 못하면(1,000ms 타임아웃 `AbortSignal`·거부·getter 예외) **무락 영구 `setItem` 0**. pendingOps·낙관 뷰를 메모리에 유지하고 `pendingSave`/`pendingReason` 표시. 미지원(locks 없음) 환경만 기존 동기 폴백(한계 문서화).
- 제한적 backoff `100·200·400·800·1,600ms`(초기 1 + 최대 5회, 1회 in-flight) 후 자동 재시도 정지, `loadBestRecords`(소진 후 1,500ms 쿨다운)·`submitRun`·`markSynced`·`storage`·`focus`·`pageshow`·`online`·`visibility` 이벤트로 재개.
- pending UX: `bestSaveStateLabel` — `memory` → "이 탭에만 보관 중", `local`+pending → "저장 대기 중", 확정/읽기 전용 → 표시 없음. 영구 커밋 전 "저장 완료" 표기 없음. 동일 탭 알림·타 탭 우수값 수렴·`markSynced` syncId 경계·구버전 누락 syncId 안정 ID 포함.
- Chromium 두 탭 QA 45/45: stale 창 병합(chrono 12,345 + void 55,555 + A 42,383 보존), 동시 완료 동률 규칙, locks 제거 폴백, **A 락 보유→B 타임아웃(`aborted=true`)→B `BEST_RECORDS_KEY` 쓰기 0·'저장 대기 중'→A 해제→B 재획득 병합**, 열등 값 A 해제 후 B 최댓값 확정·타이틀 pending 해소.

### 2-3. CMD-006 핵심 결과 (요약)

- **P0① pendingOps 교체 경계 — 단위 §17 통과**: 같은 키 새 최고 기록이 대기 op를 교체해도 이전 콜백(정상 grant·1,000ms 타임아웃 뒤 늦은 grant)은 자기 배치(`batch = pendingOps.slice()`)의 id만 제거한다. 커밋 순서 40,000→50,000 각 1회, 이중 커밋 0·무락 쓰기 0, 교체된 신규 대기 작업 잘못 제거 0.
- **P0② 두 탭 quota 오류→동시 복구 — 단위 §18 + Chromium S6 통과**: 두 탭 모두 '이 탭에만 보관 중'·성공 쓰기 0 → 동시 복구 → 락 직렬화(maxActive=1)·탭마다 정확히 1회 성공 쓰기(총 2회)·최댓값 42,383 1건·시드 보존.
- **P0③ 락 점유 탭 종료 — Chromium S7 통과, S7b 한계 명시**: H가 배타 락 점유 → T 타임아웃·'저장 대기 중'·종료 전 무락 쓰기 0 → `H.page.close()` → T가 backoff 재시도로 재획득, 종료 시각 이후에만 1회 커밋(42,383)·pending 해소. 자동 재시도 6회(약 9초) 소진 뒤에는 종료만으로 자동 재개하지 않고 탭 복귀 `focus`에서 재개(관측).
- **P1 구버전(Beta 6.2.0 `36e5be1` 로컬 빌드)·신버전 공존 — Chromium S8 통과**: 구버전 탭은 같은 키·포맷(`schemaVersion 1`, 최상위 3키)에 동기 RMW 저장(락 호출 0) / 구버전 탭이 무락으로 커밋한 77,777을 신버전 탭이 락 안 재읽기·병합으로 보존(덮어쓰기 0) / 두 탭 모두 새로고침 후 같은 파일 로드·타이틀 `최고 생존 1:17` 표시·오류 0. 구버전 탭의 좁은 stale 창·구버전끼리의 경합은 **호환성 한계**로 기록.
- **P1 cap 48 재검토 — 조사·설계만, 정책 변경 0**: 유효 `(mode,difficulty)`는 보스당 5개(`normal`×easy/normal/hard, `impossible`×impossible, `endless`×impossible). 실제 `submitRun` 도달 키는 크로노 1 + 기어 나이트 1 + 보이드 5 + 미러 5 = **12키**(모두 `survival`; `clearTime` 생성 경로 0). 전 보스 5조합 가정 20키, Glitch 1차(normal 3난이도) 포함 **15키**(불가능·무한 추가 가정 17키) → **48 미만, Glitch 출시 시 기록 정리 0**. (CMD-005의 "48조합·글리치 51조합→3건 정리"는 형식 격자 기준 추정이었고 CMD-006에서 정정.)
- **P2 Firefox·WebKit**: 로컬 Playwright 바이너리가 chromium만 있어 **미검증 기록**, 실행 시도·반복 안 함.
- **GPT 최종 검수(CMD-20261223-006)**: *"Web Locks 기록 경합 방지 기능의 기술 개발 종료와 `RELEASE_APPROVAL_PENDING` 상태 전환을 승인할게."* *"보고된 검증 범위에서는 추가 코드 수정을 요구할 만한 중대한 신규 결함이 발견되지 않았어."* (기술 개발 종료는 라이브 배포 승인·보스 완료 판정과 별개)
- GPT 확정 사항: **상한 48 유지 · 기존 저장 키·파일 구조 유지 · `clearTime` 신규 저장 경로 추가 금지 · 기존 기록 정리·마이그레이션 불필요 · 향후 보스·지표가 실제 추가될 때 재검토.** 한계를 이유로 IndexedDB 전환·새 저장 저널·기존 기록 구조 변경 착수 금지.

### 2-4. 미검증·한계 (완료 표기 안 함)

- Firefox·WebKit·Safari(구버전)·Android/iOS 실기기·물리 120/144Hz 다중 탭: 미검증.
- 구버전(Beta 6.2.0) 탭 락 미참여로 인한 좁은 stale 창·구버전 탭끼리 경합: 호환성 한계(구현 결함 아님). 모든 탭을 새로고침하면 신버전끼리는 보장 범위.
- Web Locks 미지원 환경(`navigator.locks` 없음)은 기존 동기 폴백(best-effort, 좁은 경합 창 가능).
- 자동 재시도 소진(약 9초) 후 자연 이벤트(focus/visibility/storage/load) 전까지 pending은 메모리에만 유지 → 그 사이 새로고침/종료/크래시 시 미커밋 변경 소멸 가능(종료 시 무락 동기 쓰기 금지 정책, 숨기지 않음).
- 운영 도메인·운영 env 포함 빌드의 라이브 스모크, 사람 직접 플레이(새 기록 갱신·저장 대기 표시 체감) 미실시.

---

## 3. Beta 6.2.1 패치노트 초안 (승인 시 반영용)

GPT 권장 문구를 그대로 반영한 초안이다. **현재 코드의 버전 표기·패치노트는 Beta 6.2.0 그대로이며**, 버전 표기(`Beta 6.2.1`)·패치노트 항목 반영은 승찬님 승인 후 진행한다(이번 사이클 코드 수정 0).

> **Beta 6.2.1 — 기록 저장 안정성 개선**
> 여러 탭에서 동시에 플레이할 때 발생할 수 있는 최고 기록 저장 경합을 개선했습니다. 기록 저장이 지연되거나 임시 보관되는 상태를 화면에 표시합니다. 기존 최고 기록과 저장 형식을 유지합니다. 업데이트 이전에 열어 둔 게임 탭은 새로고침을 권장합니다.

- 변경 요약(내부용):
  - 여러 탭에서 동시에 최고 기록을 저장할 때 생길 수 있는 덮어쓰기 경합을 Web Locks 기반 직렬화(락 안 재읽기·병합)로 개선.
  - 기록 저장이 지연되거나 이 탭에만 임시 보관되는 상태를 결과 화면·타이틀에 표시("저장 대기 중"/"이 탭에만 보관 중").
  - 기존 최고 기록·저장 키·저장 형식(`clocktower.records.best.v1`, `schemaVersion 1`, 최상위 3키)·기록 상한 48 유지(마이그레이션·초기화 없음).
  - 이전 버전(Beta 6.2.0) 탭과 함께 열어 두면 드물게 기록이 겹칠 수 있어 모든 탭 새로고침 권장.
- 버전 규칙 메모: Beta 6.2.0 → Beta 6.2.1은 기능·안정성 패치(PATCH+1)에 해당한다. Glitch 정식 출시는 별건(MAJOR 후보 `Beta 7.0.0`, 별도 승인).

---

## 4. 기존 탭 새로고침 안내 문구

릴리스 노트/패치노트에 넣을 안내 문구(앱 강제 동작 0 — 강제 새로고침·강제 탭 종료·기록 초기화는 구현하지 않음):

> **저장 방식이 바뀌었어요.** 새 버전을 받은 뒤에는 **열려 있던 CLOCK TOWER 탭을 한 번 새로고침(또는 닫았다가 다시 열기)** 해 주세요. 예전 버전(Beta 6.2.0) 탭을 새 버전 탭과 함께 계속 열어 두면 예전 탭의 저장이 새 잠금 장치를 쓰지 않아 드물게 기록이 겹칠 수 있어요. 기록은 삭제·초기화되지 않으며, 모든 탭을 새로고침하면 새 버전끼리는 항상 안전하게 합쳐집니다.

- 짧은 안내: "업데이트 이전에 열어 둔 게임 탭은 한 번 새로고침해 주세요. 기존 최고 기록은 그대로 유지됩니다."

---

## 5. 승인 후 배포 절차 (승찬님 명시 승인 뒤에만 실행)

> 이 절차는 문서화만 한 것이다. 이번 사이클에서 `origin/main` 머지·푸시·Pages 배포·라이브 스모크는 **실행하지 않았다**. 또한 `.github/workflows/deploy.yml`은 main push 시 문서 변경만으로도 배포 워크플로가 실행될 수 있으므로, 원격 push는 반드시 배포 승인과 함께 한 번에 한다.

1. **승인 범위 확인**: Beta 6.2.1 독립 배포만 승인인지 확인한다(Glitch·음원·새 모드·Root는 별도 승인).
2. **버전 표기·패치노트 반영(승인 시 코드 소규모 변경)**: 승인 후 별도 로컬 커밋으로 `TitleScreen.tsx` 버전 표기 `Beta 6.2.0` → `Beta 6.2.1`, `PatchNotesModal.tsx` 최상단에 §3 패치노트 항목 추가. 이 코드 변경 후 최소 `typecheck`·`eslint src`·`npm test`·`npm run build`를 1회 확인해 빌드 해시를 새로 기록한다(기존 기록된 빌드 해시 `032a1e4e…51df`는 이 단계 전 코드 기준이다).
   - 버전 표기·패치노트를 넣지 않고 `ec6b43e`를 그대로 배포하는 선택도 가능하나, 그 경우 타이틀에는 `Beta 6.2.0`으로 표시된다 — 어느 쪽으로 할지 승인 시 확정한다(권장: 표기·패치노트 포함).
3. **최신 `origin/main` 확인**: `git fetch origin`(읽기 전용)으로 `origin/main`을 확인한다. 현재 기준 `0995204`. 그 사이 새 커밋이 있으면 충돌·중복 없는지 확인한 뒤 진행한다.
4. **main 반영·푸시**: `tmp/release-weblocks-cmd005-20261223`의 배포 커밋을 `origin/main`에 병합(merge commit 또는 cherry-pick)하고 `git push origin main`(force push 금지). 문서 전용 커밋도 이 승인 push에 함께 포함한다.
5. **GitHub Pages 자동 배포 확인**: Actions `deploy.yml` 실행 결과 build·deploy success 확인. 빌드 산출물 파일명·해시·용량을 기록한다(운영 env 포함 빌드라 로컬 빌드와 크기가 다를 수 있음 — 예: Beta 6.2.0 라이브 `index-CdUM255t.js` 625.50kB vs 로컬 499.87kB).
6. **라이브 스모크 (https://surerjw.github.io/BBS/)**: Playwright로
   - [ ] 타이틀 버전 표기(§2에서 정한 대로 `Beta 6.2.1`)·패치노트 최상단 항목 확인
   - [ ] 보스 로스터 4보스만 표시(글리치·Glitch 텍스트/버튼 0, `__glitchBattle` 없음)
   - [ ] 기존 4보스 전투 진입 스모크(크로노·기어 나이트·보이드·미러 각 1회) · 미러 무한/실제 기록 흐름 확인
   - [ ] 다중 탭 빠른 확인: 두 탭에서 기록 제출 시 병합·'저장 대기 중' 표시 동작(자동 QA 증거는 이미 있음, 라이브 빌드에서 대표 1회)
   - [ ] 콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0(읽기 GET만)
   - [ ] 라이브 번들에 `clocktower.records.best.v1`·`bestSaveStateLabel` 문구 포함 확인
7. **기록**: 라이브 스모크 결과·스크린숏·Actions run ID를 `docs/CHANGELOG.md`·`docs/DEVELOPMENT_ROADMAP.md`에 남긴다.

### 5-1. 롤백 절차 (`36e5be1` 무손실 복귀)

- **원격 롤백**: 문제 확인 시 `main`에서 Web Locks 코드 변경을 `git revert`(merge commit 되돌리기 또는 `ec6b43e`의 `src/` 변경 revert) → `git push origin main` → GitHub Actions 자동 재배포 → 라이브가 Beta 6.2.0(`36e5be1`) 동작으로 돌아간다. force push·이력 삭제 금지.
- **무손실 근거**: `BEST_RECORDS_KEY`(`clocktower.records.best.v1`)·저장 포맷(`schemaVersion 1`, 최상위 3키 `schemaVersion`·`updatedAt`·`records`)·산식·cap 48이 Beta 6.2.0과 **동일**하다. Beta 6.2.1이 쓴 파일을 Beta 6.2.0이 그대로 읽고, Beta 6.2.0의 동기 저장 경로로 복귀해도 데이터 손실·마이그레이션이 없다(CMD-006 S8에서 구버전·신버전 파일 상호 호환 확인).
- **롤백 시 주의**: 타임아웃·거부 상태로 메모리에만 남은 미커밋 pending 기록은 롤백 전에 탭을 새로고침/종료하면 사라질 수 있다(기존 한계). 롤백 후에는 열린 탭을 새로고침하면 Beta 6.2.0 동기 경로로 정상 동작한다.
- **롤백 기준선**: 라이브 Beta 6.2.0 코드 `36e5be1` (`origin/main`의 Beta 6.2.0 배포 커밋).

---

## 6. 기존 4보스 로직·밸런스 불변 확인 체크리스트

- [x] `git diff 0995204 ec6b43e -- src` 파일은 6개뿐: `bestRecords.ts` + 4보스 전투 컴포넌트(결과 화면 UI·구독만) + `TitleScreen.tsx`(저장 상태 한 줄)
- [x] `src/game/**`(보스 패턴·곡선·렌더·페이서·사운드) 변경 **0파일** — 공격 수치·판정·히트박스·스테이지 시간표·난이도·RNG 소비·60Hz 페이싱 로직 불변
- [x] 4보스 전투 컴포넌트 diff는 import 교체·결과 화면 `runOutcome` 상태 확장·`subscribeBestRecords` 수렴 effect·`pendingSave` 안내 문구 추가뿐 — 전투 루프·입력·승패 판정·`submitRun` 호출 조건 변경 0
- [x] `TitleScreen.tsx` diff는 최고 생존 기록 아래 저장 상태 안내 한 줄뿐 — 보스 선택·난이도·모드 목록 불변
- [x] `src/lib/records.ts`(DB 저장 경로)·`src/lib/supabaseClient.ts`·`src/game/sound.ts`·`App.tsx`·`types.ts`·`BossPortrait.tsx`·`PatchNotesModal.tsx` 변경 0 — Glitch·음원·DB 정책 혼입 0
- [x] 4보스 로스터 검사(`bossIdFormatCheck`) 통과, `isKnownBossId`는 4보스만
- [x] 저장 키·포맷·산식·cap 48 불변(마이그레이션 0), `clearTime` 신규 저장 경로 0
- [x] 기존 기록 정책 회귀: `recordsIntegrityQa[mirror]` 15/15 · `multiTabRecordsQa` 8/8 (같은 dist 재사용)
- [x] 기존 4보스 UI·기록 흐름 회귀: `webLocksRecordsQa` 45/45·`webLocksCompatQa` 37/37 (미러 무한 결과 화면·타이틀 포함, 콘솔 0·외부/DB 요청 0)
- [x] `dist/`에 Glitch·글리치·전용 음원·비밀 문자열 0, `dist/audio/` 기존 5트랙만

---

## 7. 승찬님 승인 옵션 (현재 대기 상태)

| 옵션 | 내용 | 상태 |
| --- | --- | --- |
| ① **Beta 6.2.1 독립 배포** (권장) | `ec6b43e` 기반 Web Locks 기록 안정성 패치를 `origin/main` 머지·푸시·GitHub Pages 라이브 배포. Glitch·음원 미포함이라 Glitch 음원 이용 조건 게이트와 무관 | **배포 완료** (`DEPLOYED_VERIFIED`, §8) |
| ② 최신 Glitch 통합 후보 보호 Preview 게시 | 후보 C `73ae4ef`를 새 원격 브랜치로 올려 보호 Preview 게시. **음악 생성 도구 이용 조건 확인 + Preview 운영 DB 무연결 조건 확인**이 선행 게이트 (`docs/GLITCH_PREVIEW_PUBLISH_PREP_20261223.md`, 후보 C 워크트리) | 승인·게이트 대기 (`PREVIEW_PUBLISH_PREP_COMPLETE`) |
| ③ Glitch 정식 출시·main 머지 | 직접 플레이·청취 후 별도 승인. 버전 후보 `Beta 7.0.0` | 대기 |
| ④ Mirror 최종 완료 판정 / Root 착수 | 승찬님 직접 플레이 판정 후. Root는 기존 보스 완료 전 금지 | 대기 |

- **1줄 추천**: 지금은 **① Beta 6.2.1 독립 배포 승인**(Glitch와 무관한 안정성 패치)을 먼저 진행하고, Glitch Preview는 음원 이용 조건·Preview env 확인이 끝난 뒤 ②로 올리는 순서를 권장합니다.

---

## 8. 배포 완료 기록 — `DEPLOYED_VERIFIED` (2026-12-23)

- **승인**: 승찬님 #7438 — "Beta 6.2.1 독립 배포 후보를 origin/main 라이브에 배포해 주세요."
- **배포**: `origin/main` `0995204` → **`62178a2`** (fast-forward 일반 push, force push 없음). 릴리스 커밋 `62178a2`에서 `src/components/TitleScreen.tsx` 버전 표기 `Beta 6.2.0` → **`Beta 6.2.1`**, `src/components/PatchNotesModal.tsx` 최상단에 `Beta 6.2.1` 「기록 저장 안정성 개선」 항목(GPT 권장 문구 5항) 반영. 코드 변경은 이 2파일뿐이며 배포 대상 Web Locks 코드 `ec6b43e` 유지.
- **GitHub Actions**: `Deploy to GitHub Pages` run **`51349871226`** → build·deploy 모두 **success**. 라이브 번들 `/BBS/assets/index-iClr89Ol.js` 605,864B(Supabase env 포함 빌드).
- **로컬 검증(릴리스 커밋 `62178a2`)**: `npm run typecheck` 통과 · `npx eslint src` 0 errors(기존 warning 1) · `npm test` **21스위트 5,644검사** 통과 · `npm run test:frame-pacer` 64/64 · `npm run build` 성공 — `dist/assets/index-Bq4d2dgI.js` 510,603B(gzip 150.58kB) SHA-256 `65cf907c6e1d43ebc67608c74cc6f0adcdefd15efa8972ee86385274d0d0e7f2`, `dist/assets/index-DUogHkic.css` 37,406B SHA-256 `136a91c8d59efac94cc096f0b7a3cf7ff1e047aa9c3c953b200ea3ffc05f0ee6`(동일), `dist/index.html` 1,745B SHA-256 `f8c78938545d9595b005ba74a897f52042370d7b2af9ac55ace682d3530ec1da` · `dist/` glitch/글리치/비밀 문자열 0 · `dist/audio` 기존 5트랙만(`glitch.mp3` 없음).
- **라이브 스모크(Playwright Chromium, `scripts/beta621LiveQa.mjs` → `docs/data/beta-621/live/result.json` · `docs/data/beta-621/live/vercel/result.json`, 스크린숏 각 6장)**:
  - GitHub Pages https://surerjw.github.io/BBS/ — HTTP 200 · 타이틀 **`Beta 6.2.1`** · 패치노트 최상단 `Beta 6.2.1` 「기록 저장 안정성 개선」(권장 문구 확인) · 4보스 로스터만(크로노·기어 나이트·보이드·미러, 글리치/Glitch 0·`__glitchBattle` 없음) · 미러(clock 78)·크로노·기어 나이트·보이드 전투 진입 후 기록 없이 나가기 · **콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0**(읽기 GET 6회만) · 라이브 번들에 `Beta 6.2.1`·`clocktower.records.best.v1`·`이 탭에만 보관 중`·`저장 대기 중` 포함.
  - Vercel https://bbs-chrono.vercel.app/ — HTTP 200 · 타이틀 `Beta 6.2.1` · 패치노트 동일 · 4보스 로스터(글리치 0) · 4보스 진입 · 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0. Supabase env 미설정으로 타이틀에 "기록을 불러올 수 없습니다." 안내만 표시(기존과 동일, 게임 정상).
  - 스크린숏(`docs/data/beta-621/live/`): `01-title-beta621.png`, `01b-title-beta621-version.png`, `02-patch-notes-beta621.png`, `03-boss-roster-beta621.png`, `04-mirror-beta621.png`, `05-back-to-title-beta621.png` (+ `vercel/` 하위 동일 6장).
- **GPT 최종 검수(CMD-20261223-009)**: **"CLOCK TOWER — Beta 6.2.1 라이브 배포 최종 검수 / 최종 검수 합격 / Beta 6.2.1 기록 저장 안정성 개선 패치"** — "피클, 이번 배포를 정상적으로 완료한 것으로 판단해. GitHub 저장소의 실제 커밋, 변경 파일, Actions 실행 결과도 직접 조회하여 확인했어. Web Locks 개발 및 배포 작업은 완료 처리해도 좋아." 검수표: 릴리스 커밋 `62178a2`·일반 fast-forward 배포·Actions 빌드/배포 **합격(직접 확인)**, 버전 표기·패치노트 정합성 **합격**, 기존 4보스 진입·작동 **보고 기준 합격**, 기존 엔진·밸런스 유지 **합격**, Glitch·Root 미포함 **합격**, Android/iOS·사람 직접 플레이 **미검증**. 남은 주의 사항(문서 유지): Web Locks 미지원 환경 경합 가능·메모리 대기 기록 탭 종료 시 소멸 가능·롤백 시 구버전 경합 재발 가능·Vercel 운영 DB 미연결은 이번 패치 범위 아님. 추가 긴급 패치가 필요한 결함은 확인되지 않아, 새로운 결함이 보고되지 않는 한 이 패치의 추가 개선 작업은 종료. 다음 작업 **CMD-20261223-009**: P0 릴리스 종료 처리(이 기록) / P1 Glitch 통합 후보를 Beta 6.2.1 기준으로 새 로컬 격리 후보로 동기화 / P2 Glitch 사용자 플레이 준비.
- **롤백 기준**: `36e5be1`(Beta 6.2.0). 저장 키·포맷 동일로 무손실 복귀(revert 후 push, force push 없음).
- **미검증 유지**: 사람 직접 플레이 0판 · Android/iOS 실기기 · Firefox/WebKit · 사운드 청취 · 물리 120/144Hz.
