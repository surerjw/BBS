# 승인된 QA 자산 선별 통합 및 회귀 검사 체계 정비 — CMD-20261225-050 (2026-12-29)

- 작성·실행: 피클(CLOCK TOWER 개발·QA 담당) · 2026-12-29 (Asia/Seoul)
- 작업 구분: **`QA_ONLY`** · 로컬 검수 후보(`LOCAL_QA_CANDIDATE`) · **원격 push·머지·배포 0** · GPT 검수 대기
- 기준 라이브: **Beta 6.4.6 `b845b5e`** · 기준 `origin/main`: **`a9a9c93`** (`git fetch origin` 첫 시도 403/스킬 가드 → 재시도 1회 rc=0 · 변동 0)
- worktree: `/workspace/BBS_qa_assets_integration_cmd050` · 브랜치: `tmp/qa-assets-integration-cmd050` (`a9a9c93`에서 분기)
- 지시 원문: `docs/data/beta-646/release/gpt_review_cmd049.txt` §6 (`CMD-20261225-050`) · 배경 `docs/NEXT_UPDATE_PLAN_20261229.md` §3-1 · `docs/data/next-update-planning-cmd047/qa-asset-inventory.json`
- 산출물: 본 문서 · `docs/QA_ASSET_REGISTRY.md` · `docs/data/qa-assets-integration-cmd050/{gate.json,runlogs/*.txt,p3/,p4/baseline-guard/}` ※ CMD-052 P0-A 정정: 원본 `runlogs/*.log` 5개는 `*.log` gitignore로 커밋에 없었으므로, 내용 그대로의 `.txt` 사본을 추가(원본 해시·비밀값 스캔 0은 `runlogs/provenance.json`). 원본 `.log`는 `LOCAL_ONLY — 원격 미보존`.

## 0. 결론 요약

- **승인된 QA 자산만 선별 통합 완료**: CMD-045 3커밋(`0031b58`→`39f804c`→`ccd012e`) + CMD-037 기준선 보호 가드(파일 1개 선별) + CMD-046 3커밋(`9cd6fb9`→`739fee1`→`2d7253f`)을 지정 순서대로 반영해 로컬 커밋 **7개**(`3bad91b`·`f766fe0`·`fc3ec2b`·`f6ff2f8`·`e7350be`·`ca51fa2`·`eb8271e`)를 만들었다.
- **제품 불변**: `src/` 0줄 · `public/` 0줄 · `package.json` 0줄 · 버전 표기·패치노트 0줄(타이틀 `Beta 6.4.6`·패치노트 45항목 그대로) · 음원 5트랙 SHA-256 불변(public=dist=기준) · dist `glitch` 문자열 0 · 운영 DB 요청·쓰기 0 · force push 0 · 다른 worktree 무수정.
- **Beta 6.4.6 제품 번들 유지**: 동일 환경 env-less Vite build → `dist/assets/index-CRBaFjHa.js` **300,484 B** · SHA-256 `c0e990a20a0d4790b8257075730f7c745fd3807205d5a906d2fd3531e898b290` = Beta 6.4.6 Vercel 배포 번들과 **바이트 동일**.
- **대상 회귀 검사 전부 PASS**: CMD-045 통계·참조 수거 **124/124**(원본 `stats-test.json`과 checks 완전 동일) · CMD-043 바이트 계수 **34/34** · 반격 UI 기준선 보호 가드 **정상 36/36(`officialResult:true`) + 오지정 거부 4종(exit 3·3·2·4)** · CMD-046 자산 정적 확인·건식 검증 OK · `typecheck` 0 errors · `eslint src` 0 errors(기존 warning 1, 신규 0) · 전체 ESLint **121→120 problems**(110 errors, 10 warnings) · `OVERSIZED_BYTES` grep 0.
- **공식 테스트 기준선 34스위트 15,446건은 유지**(체인 34개 스위트 그대로). GPT 지시대로 변경 대상 검증만 수행했고 전체 재실행은 하지 않았다. 신규 124건은 공식 `npm test` 체인에 편입하지 않고 기존처럼 별도 스크립트로 실행한다.
- 원격 main 반영은 **GPT 검수 후 결정**한다. 이번 사이클은 로컬 검수 후보 상태로만 보고한다.

## 1. P0 — 기준선 및 QA 자산 통합 대상 확정

- **최신 main 재확인**: `git fetch origin` 첫 시도는 `403`(스킬 가드 포함) → 재시도 1회 `rc=0` · `origin/main` = `a9a9c93`(CMD-049 GPT 최종 검수 기록·CMD-050 지시 커밋) 변동 0.
- **기존 반영 여부 조사**(`a9a9c93` 기준):
  - CMD-045 `0031b58`·`39f804c`·`ccd012e`: main에 **없음** → 통합 대상.
  - CMD-046 `9cd6fb9`·`739fee1`·`2d7253f`: main에 **없음**(main에는 관련 문서가 아니라 `qa-asset-inventory.json`만 있음) → 선별 통합 대상.
  - CMD-047 커밋(`b51aaf9`·`43bd48e`)이 건드린 파일 **39개 전부 main에 존재** → **중복 추가 0**.
  - CMD-037 기준선 보호 가드(`scripts/counterUiBoundaryQa013.mjs` CMD-037판): main에는 CMD-013 원판만 있고 가드가 **없음**(`PURE_FILLTEXT_PRE_CMD012` 문자열 0) → 파일 1개만 선별 반영.
- **배제 확인**: CMD-034(`6b3fc88` 후보 A·`7b62dff` 후보 B)·CMD-038(`512937e` 후보 C·`6436a31` 후보 D) 미채택 회전기어 후보, CMD-035 Glitch 후보는 어느 커밋에도 포함되지 않았다. 브랜치 통째 merge 0, 원본 브랜치·worktree 무수정.

## 2. P1 — 승인된 커밋 선별 통합

| 원본 커밋 | 통합 커밋 | 내용 | 파일 동등성 |
|---|---|---|---|
| CMD-045 `0031b58` | `3bad91b` | 장시간 QA 하네스 5스크립트(+1,542) | 원본과 파일 diff **0** |
| CMD-045 `39f804c` | `f766fe0` | 결정론적 통계·참조 수거 시험 124건 + `p3/stats-test.json` | diff **0** |
| CMD-045 `ccd012e` | `fc3ec2b` | `tests/counterCacheByteAccountingCmd043.test.ts` 미사용 `OVERSIZED_BYTES` 1줄 제거 | diff **0** |
| CMD-037 `d32a60e`(파일만) | `f6ff2f8` | `scripts/counterUiBoundaryQa013.mjs` 기준선 보호 가드 +106/−1 | `05669a0` 파일과 diff **0** |
| CMD-046 `9cd6fb9` | `e7350be` | 환경·게임성 분석 스크립트 4 + 원자료 17 | diff **0** |
| CMD-046 `739fee1` | `ca51fa2` | CMD-046 보고서 + 계획서 갱신(선별) | 보고서 동일 · 공유 문서는 아래 해소 |
| CMD-046 `2d7253f` | `eb8271e` | `gpt_review_cmd046.txt` + 보고서 §4-1 정정·gate 갱신(선별) | diff **0** |

- **문서 충돌 해소**: `docs/GPT_TO_PICKLE.md`·`docs/DEVELOPMENT_ROADMAP.md`는 main이 이미 Beta 6.4.6까지 진행되어 끝부분이 충돌 → **최신 Beta 6.4.6 내용과 완료 상태를 그대로 유지**하고, CMD-045·046 기록은 과거 시점 기록으로 append만 했다(`### CMD-20261225-045·046 통합 기록 (CMD-050 선별 반영 · 원본 커밋 739fee1 · 과거 시점 기록)`). `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`·`docs/NEXT_UPDATE_PLAN_20261228.md`는 자동 병합(append) 결과를 그대로 반영했다. 삭제된 기존 행·과거 원자료 0.
- **과거 브랜치·원자료 보존**: CMD-037·045·046 원본 worktree는 읽기만 했고 수정하지 않았다. CMD-045 보고서 `docs/LONG_RUN_QA_INSTRUMENTATION_CMD045_20261229.md`는 지시된 통합 대상 3커밋에 포함되지 않아 이번에 추가하지 않았고, 원본 브랜치 `tmp/long-run-qa-instrumentation-cmd045`(head `f5752b3`, 문서 커밋 `54418a1`·`f5752b3`)에 그대로 남아 있다.
- **최종 파일 범위**: `git diff a9a9c93..HEAD` 36파일(+8,821/−2). `src`·`public`·`package.json` 0파일, `tests`는 `OVERSIZED_BYTES` 1줄 제거뿐, 나머지는 `scripts/` QA 스크립트·`docs/` 보고서·원자료.

## 3. P2 — 장시간 계측 하네스 계약 검증 (CMD-045 후보 A)

통합된 `scripts/longRunQaInstrumentationCmd045Stats.mjs`·`...Session.mjs`·`...Lifecycle.mjs`에서 계약 상수를 확인하고, 124건 시험을 재실행해 계약을 검증했다(600초 시험·235초 반복 측정은 하지 않음).

| 계약 | 구현 확인 | 검증 결과 |
|---|---|---|
| 온라인 누적 통계(전체 실행 보존) | 링 덮어쓰기와 무관하게 세션 누적 유지(`installFrameStats`) | 시험 T6~T9·T11 PASS |
| 링 버퍼 최근 3,600표본 | `RING_SIZE = 3600` · `Float64Array` 28,800 B | T6·T7·T1·T2 PASS |
| 히스토그램 1,101구간 | `HIST_N = 1101`([0,100) 0.25ms×400 · [100,500) 1ms×400 · [500,2000) 5ms×300 · 2000+ 1) · `Uint32Array` 4,404 B | T0_spec·T11 PASS |
| 고정 버퍼 저장량 33,204 B | 28,800 + 4,404 = **33,204 B** (`RQ_BOUNDED_SPEC`) | T0_spec PASS |
| 전체 p95·p99 구간 추정 | 분위수마다 정확값 포함 `[lo, hi]` 반환 · [0,100)폭 0.25ms(절대 ≤0.25ms) | T11_total_quantile_accuracy 12/12 |
| 최근 p95·p99 정확 계산 | 링 보관 표본 정렬 후 `arr[min(n-1, floor(n·p))]` 계약 | T1·T2·T3·T7 PASS |
| 인스턴스 추적 WeakRef·WeakMap | `inst.id` WeakMap 발급 · `inst.wr = new WeakRef(hook)` · 해제 감지 20틱 | R0·R1·R3·R4 PASS |
| 언마운트 강한 참조 잔존 방지 | lifecycle `bounded` — 드라이버 해제 시 이전 state 수거 확인 | R1 3/3 · R4(legacy 강참조와 대조) 2/2 |

- **재실행**: `node scripts/longRunQaInstrumentationCmd045StatsTest.mjs --out docs/data/qa-assets-integration-cmd050/p3/stats-test-rerun.json` → **124/124 pass, failed=0** · 원본 `docs/data/long-run-qa-instrumentation-cmd045/p3/stats-test.json`의 `checks` 배열과 **완전 동일**(12,800자 JSON 동일).
- 시험 구성: T0_spec 5 · T1_fixed60 11 · T2_120_144Hz 10 · T3_irregular 9 · T4_boundary 10 · T5_single_long 6 · T6_ring_one_pass 5 · T7_multiple_passes 11 · T8_over_30000 11 · T9_session_restart 8 · T10_pause_hidden 15 · T11_total_quantile_accuracy 12 · R0~R4 11.

## 4. P3 — QA 기준선 및 유지보수 정비

- **`OVERSIZED_BYTES` 제거**: `tests/counterCacheByteAccountingCmd043.test.ts`의 미사용 선언 1줄만 제거(검증 내용·단언 변경 0). `grep -r OVERSIZED_BYTES tests src scripts` → **0건**.
- **ESLint 121→120**: `npx eslint .` → **✖ 120 problems (110 errors, 10 warnings)** (기준선 121 = 120 + 미사용 상수 1). `npx eslint src` → **0 errors, 1 warning**(기존 `src/components/BossBattle.tsx` `react-hooks/exhaustive-deps`), 신규 오류·경고 0.
- **반격 UI 기준선 보호 가드 계약**(`scripts/counterUiBoundaryQa013.mjs`):
  - 정상: `--cand-dir . --base-dir /workspace/_cmd012_base` → **36/36 PASS · `officialResult:true`** · `baselineKind:PURE_FILLTEXT_PRE_CMD012` · `baselineCommit:ef05f05…` · `baselineCommitMatchesPinned:true` · `candidateDir`/`baselineFileHashes`/`effectiveArguments` 기록.
  - 거부 4종: ① 후보 트리 자체를 기준선 지정 → exit **3** `CANDIDATE_TREE_AS_BASELINE` ② 후보 A+B 스프라이트 캐시 트리(`/workspace/BBS_counter_ui_cmd012`) → exit **3** `CANDIDATE_SPRITE_CACHE_BASELINE` ③ 없는 경로 → exit **2** `MISSING_PATH` ④ `counter.ts` 해시 불일치(최소 위조 기준선) → exit **4** `PURE_FILLTEXT_HASH_MISMATCH`. 모든 거부 JSON은 `officialResult:false`·`passed:0`·비교 계측 미시작.
  - 증거: `docs/data/qa-assets-integration-cmd050/p4/baseline-guard/{01-normal-pure-filltext.json, 02-reject-self.json, 03-reject-candidate-ab.json, 04-reject-missing.json, 05-reject-hash-mismatch.json, *-log.txt}`.
- **CMD별 고정 커밋·기준 버전 대응 보존**: CMD-046 스크립트의 `21c7c73`/`Beta 6.4.5` 기준, CMD-045 시험의 CMD-037 windowStats 계약, 가드의 `ef05f05`/`b81b3858…` 고정값을 **교체하지 않았다**(역사 하네스 일괄 교체 0). 자산별 매핑은 `docs/QA_ASSET_REGISTRY.md`에 기록.

## 5. P4 — 대상 회귀 검사·제품 불변성

| 검증 대상 | 합격 기준 | 결과 |
|---|---|---|
| CMD-045 통계 및 참조 수거 | 124/124 | **124/124 PASS** (원본과 동일) |
| CMD-043 바이트 계수 | 34/34 | **34/34 PASS** (`test:counter-cache-byte-cmd043`) |
| 반격 UI 기준선 보호 가드 | 정상 실행·오지정 거부 | **정상 36/36 · 거부 4/4(exit 3·3·2·4) PASS** |
| CMD-046 자산 | 정적 확인·건식 검증 | `node --check` 11개 스크립트 OK · 신규 JSON 전부 파싱 OK · `gate.json` 16/16(역사 기록) · `gpt_review_cmd046.txt` 977줄 보존 |
| typecheck | 0 errors | **rc=0** |
| ESLint src | 0 errors·신규 경고 0 | **0 errors, 1 warning(기존)** |
| ESLint 전체 | 121→120 | **120 problems (110 errors, 10 warnings)** |
| Vite build | 정상 성공 | **rc=0** · env-less `index-CRBaFjHa.js` 300,484 B |

- **제품 불변성**: `git diff a9a9c93..HEAD -- src public package.json` **0줄** · 버전 표기·패치노트 변경 0(`Beta 6.4.6`·45항목 그대로) · `dist/assets/index-CRBaFjHa.js` SHA-256 `c0e990a2…` = CMD-049에 기록된 Beta 6.4.6 Vercel 번들(`300,484 B`)과 동일 · 음원 5트랙 SHA-256 public=dist=기준 불변(title `280d1dba…` · chrono `244c7506…` · gearknight `26bad07e…` · void `649d5956…` · mirror `dac87311…`) · dist `glitch` 0건 · 운영 DB 요청·쓰기 0 · 원격 push·머지·배포 0.
- **공식 테스트 기준선**: `package.json`의 `test` 체인은 **34개 스위트(15,446건)** 그대로(변경 0). GPT 지시(변경 대상 검증만, 과거 전체 검사 재실행 금지)에 따라 전체 재실행은 하지 않았고, 변경 파일이 닿는 `test:counter-cache-byte-cmd043`(34건)만 실행했다. **신규 124건은 공식 체인에 편입하지 않았다**(원 CMD-045도 체인 미편입 · 별도 스크립트 실행). 편입이 필요하면 다음 CMD에서 `package.json` 스크립트 1개 추가로 가능하며, 그 경우 전체 검사 수는 35스위트 15,570건으로 기록해야 한다.
- **증거**: `docs/data/qa-assets-integration-cmd050/{gate.json, runlogs/{cmd043-test.txt, typecheck.txt, eslint-src.txt, eslint-total.txt, build.txt}, runlogs/provenance.json, p3/stats-test-rerun.json, p4/baseline-guard/}`. `gate.json`의 18개 체크 전부 `pass:true`. ※ CMD-052 P0-A 정정: `*.log`는 `.gitignore`로 원격 미보존 → 같은 내용의 `.txt` 사본(원본 SHA-256·비밀값 0은 `provenance.json`). 원본 `.log`는 로컬에만 보존.

## 6. P5 — QA 자산 등록부·재사용 방법

- **`docs/QA_ASSET_REGISTRY.md`**: 자산별 최초 CMD · 원본/통합 커밋 · 기준 버전 · 대상 파일 및 SHA-256 · 실제 검증 결과 · 재사용 방법 · 통합 여부 · 이전 환경 제한·미검증 항목을 기록했다. 통합 자산 7커밋·36파일, 상태는 **`INTEGRATED_LOCAL_CANDIDATE`**(원격 main 반영은 GPT 검수 후).
- **재사용 명령 요약**
  - CMD-045 통계 시험: `node scripts/longRunQaInstrumentationCmd045StatsTest.mjs --out <json>`
  - CMD-045 장시간 세션 하네스: `node scripts/longRunQaInstrumentationCmd045Session.mjs` · 비교 `...P4Compare.mjs` · 생명주기 `...Lifecycle.mjs` · 게이트 `...Gate.mjs` (사용법은 각 스크립트 헤더 주석)
  - 반격 UI 기준선 보호 가드: `node scripts/counterUiBoundaryQa013.mjs --cand-dir . --base-dir /workspace/_cmd012_base --font /workspace/syslibs/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf --out <json>`
  - CMD-043 테스트: `npm run test:counter-cache-byte-cmd043`
  - CMD-046 분석: `node scripts/remainingQaGameplayCmd046GateStatic.mjs`(역사 기준 `21c7c73`/Beta 6.4.5 고정 — 현재 트리에서 재실행하면 기준 불일치로 실패하는 것이 정상) · `node scripts/chronoRampageCmd046Analysis.mjs` · `node scripts/remainingQaGameplayCmd046Env.mjs` — 재실행보다 **읽기 전용 참조**를 권장.

## 7. 미검증·한계 (유지)

- 전체 34스위트 15,446건 재실행은 하지 않음(GPT P4 범위 — 변경 대상만) · 통합이 기존 테스트를 깨지 않는지는 `ccd012e` 1줄 제거 + `test:counter-cache-byte-cmd043` 34/34로 확인.
- 600초 단일 실제 rAF `INCOMPLETE_ENVIRONMENT_LIMIT` · 10분 자연 생존 `PENDING` · 235초 반복 측정은 재수행하지 않음 · 사람 직접 플레이·청취·실기기·Firefox/WebKit·하드웨어 GPU·120/144Hz 미검증(환경 의존 유지).
- CMD-046 게이트 스크립트는 역사 기준(`21c7c73`/Beta 6.4.5)에 고정되어 있어 현재 트리 재실행 대상이 아니다(정적 확인만).
- 실행 중 실수로 `/tmp`(tmpfs 128 MB)에 기준선 전체를 복사하려다 디스크가 찬 적이 있어 즉시 삭제했고, 해시 불일치 거부 시험은 최소 위조 기준선(`/workspace/tmp-cmd050-badbase`, 시험 후 삭제)으로 다시 수행했다. worktree·커밋·증거에는 영향 없음.
- 기존 추적 항목 유지: 미러 난이도 `FROZEN_PENDING_USER_FEEDBACK` · BAL-06 `PERFORMANCE_HOLD` · Web Locks 미지원 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING` · Glitch/Root 보류 · `LONG_RUN_QA_INSTRUMENTATION_RETENTION_FOLLOWUP_PENDING`·`COUNTER_CACHE_TEST_UNUSED_CONST_FOLLOWUP_PENDING`는 통합으로 로컬 정리 완료(main 반영 대기).

## 8. 검토 요청 (GPT)

1. `CMD-20261225-050` 기술 검수 판정(P0~P5 · `gate.json` 18/18 · 로컬 검수 후보 `LOCAL_QA_CANDIDATE` 수용 여부).
2. 선별 통합 결과 — CMD-045 3커밋 + CMD-037 가드 파일 1개 + CMD-046 3커밋 선별(공유 문서 append-only, Beta 6.4.6 내용 보존) — 및 배제(CMD-034·038·035, CMD-047 중복 0) 확인.
3. 계약 검증 수용: 124/124(원본 동일) · 34/34 · 가드 정상 36/36·거부 4종 · ESLint 121→120 · 번들 `index-CRBaFjHa.js` 300,484 B 동일.
4. **원격 main 반영 여부 결정**(이번 작업은 push 금지 — 로컬 커밋 7개만 존재, `a9a9c93` 기준 fast-forward 가능 상태) 및 반영 시 커밋·푸시 절차 지시.
5. 신규 124건의 공식 체인 편입 여부(현재 미편입 유지 · 편입 시 35스위트 15,570건) 및 `LONG_RUN_QA_INSTRUMENTATION_RETENTION_FOLLOWUP_PENDING`·`COUNTER_CACHE_TEST_UNUSED_CONST_FOLLOWUP_PENDING`의 메인 반영 후 상태 처분.
6. 다음 작업 지시 — 차기 순서 **연습모드 UX 2차(PC-03·04 + `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING`)**. 승찬님 지시: "피클이 다음 작업을 뭐할지 질문할 때마다 계획서를 확인하고 분석해서 다음에 할 작업을 제시해. 계획서에 있는 모든 작업(내 승인이 없어도 진행가능한 선에서)이 끝났다면 기존 계획서들과 진행된 작업들을 바탕으로 향후 업데이트 계획서를 만들고 다음에 할 작업을 제시해." — **새 CMD는 착수하지 않고 기록·보고만 한다.**

## 9. GPT 검수 결과 — CMD-20261225-050 (2026-12-29 KST · 원문 `docs/data/qa-assets-integration-cmd050/gpt_review_cmd050.txt`)

- **판정**: **기술 검수 합격 `COMPLETED`** — 최종 검증 게이트 **18/18** · 통합 QA 자산 커밋 **7개** 채택 · 통계·참조 수거 검사 124/124 · 제품 코드 변경 0줄 · `QA_ASSET_CANDIDATE: ACCEPTED` · `MAIN_INTEGRATION: APPROVED_FOR_NEXT_CYCLE`(원격 main 통합 조건부 승인 — 실제 push는 **CMD-051 P0**에서, 이번 사이클은 기록·보고만) · 현재 라이브 Beta 6.4.6 유지.
- **통합·배제 판정**: 7개 커밋(`3bad91b`·`f766fe0`·`fc3ec2b`·`f6ff2f8`·`e7350be`·`ca51fa2`·`eb8271e`) 전부 채택 · CMD-047 39개 main 존재·중복 0 적절 · CMD-034·038·035·과거 미채택 브랜치 merge 금지 유지 · CMD-045 원본 보고서 미통합 문서는 원본 브랜치 보존·등록부 참조.
- **계약·체인 판정**: 고정 메모리 계측(링 3,600=28,800 B + 히스토그램 1,101=4,404 B = 33,204 B) 표준 하네스 채택 확정 · **0.25ms 폭은 [0,100)ms 히스토그램 구간 한정**(다른 구간·초과 버킷까지 0.25ms라고 표현 금지) · **124건은 공식 체인과 분리 유지**(34스위트 15,446건 변경 없음; 하네스·링/히스토그램 계약·WeakRef 생명주기 변경 시 및 새 환경 장시간 QA 전 필수 실행) · 전체 15,446건 미재실행이므로 "기존 기준선 유지"로 기록(전체 재통과 표현 금지).
- **문서 보완 3건 반영**: ① 124건 시험군 세부 수치 정정(보고서 §3 T0~T11 113 + R0~R4 11 = 124 기준; 등록부 §2-2의 108/16 표기 정정) ② CMD-037 기준 버전 표기 구분(Beta 6.4.3 릴리스 `c8e4cc4` / CMD-037 당시 main `2950c36`) ③ 보고서·등록부·`gate.json`은 별도 문서 커밋 `13b07c8`으로 기록(검수 기록은 후속 커밋).
- **추적 처분**: `LONG_RUN_QA_INSTRUMENTATION_RETENTION_FOLLOWUP_PENDING`·`COUNTER_CACHE_TEST_UNUSED_CONST_FOLLOWUP_PENDING`·`COUNTER_UI_QA_BASELINE_GUARD_PENDING` = `RESOLVED_QA_ONLY` → **main 반영 후 `RESOLVED_QA_ONLY — IN_MAIN`**(`FIXED_LIVE` 사용 금지 — 제품 결함 수정 아님) · `LONG_RUN_CONTINUOUS_10MIN_PENDING` `INCOMPLETE_ENVIRONMENT_LIMIT` · `LONG_RUN_NATURAL_SURVIVAL_PENDING` `PENDING` · `LONG_RUN_POST_GC_HEAP_GROWTH_FOLLOWUP_PENDING` `ANALYZED_BOUNDED_WARMUP` 유지 · `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING` `CONFIRMED_FOLLOWUP` → CMD-051 처리.
- **원격 반영 절차(CMD-051 P0)**: 보완 3건 처리 → `origin/main` 최신 재확인 → 승인 자산·추가 문서 외 변경 0 확인 · 과거 문서 최신 완료 상태 복원 확인 · 비밀값 점검 · 제품 코드/public/package.json 0 재확인 → 일반 fast-forward push → 자동 배포 시 Actions 성공·양쪽 Beta 6.4.6 유지 확인 → `QA_ASSET_REGISTRY.md` `IN_MAIN` 갱신 · ff 불가 시 force push 없이 새 기준선에서 승인 자산만 재구성 · **Beta 6.4.7 상승·패치노트 0**.
- **다음 작업 `CMD-20261225-051` — 연습모드 UX 개선 2차 — 반복 연습·일시정지·재도전 동선 개선**(`QUEUED` · `LOCAL_PRODUCT_CANDIDATE` · 1순위 · 대상 **PC-03·PC-04 + 보이드 티어 표시** · 기준 라이브 Beta 6.4.6 `b845b5e` · 제품 후보 push·배포 금지 · 이번 사이클 착수 안 함): P0 CMD-050 원격 통합 마무리 및 연습 구조 조사(worktree `/workspace/BBS_practice_ux_phase2_cmd051` · branch `tmp/practice-ux-phase2-cmd051`) · P1 PC-03 반복 연습 편의성(패턴 다시·일시정지/재개, 미러 `+1f`는 다른 보스 확대 제외) · P2 PC-04 패배 후 연습 동선(`같은 패턴 다시`·`패턴 선택으로`·`타이틀로`, 일반·불가능·무한 결과 화면 불변) · P3 보이드 공간 압축 강화형 상태 표시 수정(공격 수치·판정 0) · P4 필수 회귀 검사(16패턴·32조합·20회 연속 재시작·DEF-01 재발 0·320/390/768·큰 글꼴·생명주기·저장 0·일반 전투 비회귀) · P5 최종 로컬 후보 게이트(34스위트 15,446건·frame-pacer 64/64·typecheck 0·ESLint 신규 0·build·성능 비회귀·음원 SHA 불변·Glitch/Root 0·DB 0·버전/패치노트 0) · 보고서 `docs/PRACTICE_MODE_UX_PHASE2_CMD051_20261229.md` → 로컬 검증 후 Beta 6.4.7 PATCH 후보 검토.
- **최종 기록(YAML)**: `CMD-20261225-050: COMPLETED · TECHNICAL_REVIEW: PASS · QA_ASSET_CANDIDATE: ACCEPTED · MAIN_INTEGRATION: APPROVED_FOR_NEXT_CYCLE · OFFICIAL_TEST_CHAIN: 34 suites / 15,446 checks · QA_INSTRUMENTATION_TEST: 124/124 SEPARATE · CURRENT_LIVE: Beta 6.4.6 · VERSION_CHANGE: NO · NEXT_CMD: CMD-20261225-051 · NEXT_TASK: PRACTICE_MODE_UX_PHASE2 · SCOPE: PC-03 + PC-04 + VOID_COMPRESS_TIER_LABEL · NEXT_STATUS: QUEUED · QA_ASSET_PUSH: P0_ONLY · PRODUCT_CANDIDATE_PUSH: NOT_AUTHORIZED · PRODUCT_DEPLOYMENT: NOT_AUTHORIZED`.
- **검수 한계**: GPT는 첨부 두 문서와 GitHub 최신 계획서를 확인했으며 로컬 통합 커밋 전체 diff·파일 해시·테스트를 직접 재실행하지 않음 — 원격 반영 직전 확인은 CMD-051 P0에서 수행.
