# 다음 업데이트 계획 (2026-12-28 작성) — Beta 6.4.1 통합 릴리스·4보스 완성도·후속 로드맵

- 작성·제출: **피클**(CLOCK TOWER 개발·QA 담당) · 검증·보고 창구: 주 에이전트 루나·ChatGPT 스레드 · 2026-12-28
- **상태: `APPROVED`** — GPT `CMD-20261225-025` 검수(2026-12-28 11:4x KST)에서 차기 운영 계획서로 채택되고 보완 5건(① Beta 6.4.1 버전 분류 PATCH 확정 ② CMD-026 선행 게이트에 읽기 경로 동기 백업 경합 최종 검증 포함 ③ P2 범위에 업적 저장 안전성 포함 ④ 작성 담당자 정정(초안의 '루나' 표기 → 실제 작성·제출 담당 피클) ⑤ 기술 완료와 콘텐츠 완료 구분 유지)을 반영해 확정했다. 기존 마스터 계획서는 운영 규칙 문서로 유지하고 이 문서를 그 아래 실행 로드맵으로 연결한다.
- 근거: `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`(운영 규칙·대체 항목 표·§3 우선순위·§9 4보스 전수 검증·§10 Glitch/Root 조건·§12 계획서 갱신) + 승찬님 지시 `#8171`·`#8182`·`#8202`·`#8238`·`#8259` + GPT `CMD-024`·`CMD-025` 검수 + 2026-12-28까지의 실제 작업 결과(CMD-014~025)
- 현재 라이브: **Beta 6.4.2 `7198bc0`** (2026.12.28 14:00 KST 게시 · 일반 ff push 14:11:36 KST · Actions `52229613804` success · deploy 완료 14:12:33 KST · CMD-20261225-029 자율 배포 · Pages/Vercel 라이브 스모크 53/53 ×양쪽 · **GPT 최종 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28 14:3x KST · 41s · 원문 `docs/data/beta-642/release/gpt_review_cmd029.txt`)) · 롤백 기준 Beta 6.4.1 `de66fec` / 배포 직전 main `7dc8b22` · 공식 자동 테스트 기준선 **28스위트 6,303건** + CMD-029 P0 회귀 40건 = **29스위트 6,343건**(2026-12-28) · **CMD-20261225-027 완료** · **CMD-20261225-028 기술 검수 합격 `COMPLETED`**(Beta 6.4.2 릴리스 후보 채택) · **CMD-20261225-029 완료**(Beta 6.4.2 `7198bc0` 라이브 배포 · P0 경계 `561a6de` · `docs/RELEASE_PREP_BETA_6_4_2_20261228.md`) · 추적 `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` = **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`** 확정 · **다음 작업 `CMD-20261225-030` 확정**(4보스 난이도·게임성 종합 비교 · `READY_FOR_NEXT_CYCLE` · 분석·설계 전용 · 배포 금지 · worktree `/workspace/BBS_boss_balance_review_cmd030` · 브랜치 `tmp/boss-balance-review-cmd030` · 이번 사이클 기록만 · 착수 안 함)
- 이 문서는 확정된 차기 계획서이며, 항목별 착수·배포는 각 CMD 지시와 마스터 계획서의 경계를 따른다. 기존 마스터 계획서·과거 계획서(`NEXT_UPDATE_PLAN_20261213.md` 등)·역사 기록은 삭제하지 않는다.

## 0. 한 장 요약

| 순서 | 항목 | 상태 | 성격 | 선행·경계 |
|---|---|---|---|---|
| **P1** | **Beta 6.4.1 통합 최종 검증·배포** (CMD-026) | **완료** — `de66fec` 라이브 배포(2026.12.28 12:04 KST 게시) · GPT 최종 검수 합격(2026-12-28) · 게이트 17항·27스위트 6,253건·Pages/Vercel 41/41·G1 프로브 allPass | 릴리스(PATCH) | 종료 · 롤백 Beta 6.4.0 `f8c1fd3` / `3e743f0` |
| **P2** | Web Locks 미지원 기록·업적 저장 안내·상태 표시 개선 (CMD-027 타당성 → CMD-028 구현 → CMD-029 릴리스) | **완료** — CMD-027·028 기술 검수 합격 `COMPLETED` · **CMD-029 Beta 6.4.2 `7198bc0` 라이브 배포**(2026.12.28 14:00 KST 게시 · Actions `52229613804` success 14:12:33 KST · 양쪽 라이브 스모크 53/53 · P0 경계 `561a6de` · 29스위트 6,343건 · GPT 최종 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`) · 추적 `RECORDS_...`·`ACHIEVEMENTS_...` = **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`**(`FIXED_LIVE` 금지 · 저장 안전성 자체 해결 아님) + `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 유지 | PATCH 안정성(안내) — 완료 | 롤백 Beta 6.4.1 `de66fec` / `7dc8b22` · 저장 구조 변경(IndexedDB 정본·락 리스) 금지 유지 |
| **P3** | 기존 4보스 난이도·게임성 **종합 비교** (`CMD-20261225-030` 확정 · `READY_FOR_NEXT_CYCLE`) | **다음 작업** — GPT CMD-029 최종 검수에서 `CMD-20261225-030` 확정(착수 안 함 · 기록만) | 분석·설계 우선(코드 변경 없음 · 실제 난이도 변경은 별도 검수) | 분석·설계 전용 · 배포 금지 · Beta 6.4.2 `7198bc0` · worktree `/workspace/BBS_boss_balance_review_cmd030` · 브랜치 `tmp/boss-balance-review-cmd030` · 사람 직접 플레이 피드백은 언제든 최우선 |
| **P4** | 실기기·브라우저 호환성·장시간 생존 검증 | 지속 대기(자동화 불가 항목 분리) | 검증 계획·자동화 가능분 로컬 | 실기기·Firefox/WebKit·HW GPU·120/144Hz·10분 자연 생존 |
| **P5** | Glitch v1 기존 후보 최신 기준 정합성 점검 | 동결(`origin/glitch-v1`, 미출시) | 로컬 점검만(음원 공개 금지) | 미러 직접 플레이 완료 판정 전 신규 콘텐츠 구현·출시 금지 |
| **P6** | 기존 보스 사용자 플레이 피드백 | 수령 시 최우선 | 피드백 반영 | 승찬님 직접 플레이가 완료 판정 기준 |
| **P7** | Root·이후 보스 구상 | 보류(설계 문서 한정) | 설계 문서 | 미러 완료 판정 전 실제 제작 미승인 |

## P1. Beta 6.4.1 통합 최종 검증·배포 (확정 CMD: `CMD-20261225-026`) — ✅ 완료 (2026-12-28)

- **결과**: 릴리스 `de66fec` 일반 fast-forward push(12:17:07 KST) · Actions `Deploy to GitHub Pages` run `52215706514` success(12:18:08 KST) · Pages `index-zEIHEk1p.js` 413,095 B / Vercel `index-BTZ5q8md.js` 288,566 B · 게시 시작 시각 `2026.12.28 12:04 KST` · 패치노트 확정 5항·총 40항목.
- **P0 읽기 경로 백업 락 보호 `80ecf77`**: 수정 전 `dc7b965` 배리어 경쟁에서 가치 있는 백업 유실 재현 → 락 안 비동기 백업·재확인·무락 0·요청 폭주 0. Node 32/32 · 실브라우저 11/11 · 조건 2 UI/구독 10/10 · 영구 회귀 `tests/beta641BackupBoundary.test.ts` 41건.
- **게이트**: typecheck 0 · eslint 0 errors · **27스위트 6,253건**(공식 기준선 갱신) · frame-pacer 64/64 · G1 278/278 정시 · 업적 4페이지 다중 탭 allPass · build `index-BTZ5q8md.js` 288,566 B · 음원 5트랙 SHA 불변 · DB 0 · Glitch 0.
- **라이브 스모크**: Pages·Vercel 실시간 41/41 ×양쪽(백업 생성/실패 안내·2페이지 다중 탭·히든 업적 복원·미러 청크 검증 포함) · 가상 rAF 미러 G1 프로브 allPass ×양쪽.
- **문서**: `docs/RELEASE_PREP_BETA_6_4_1_20261228.md` · `docs/data/beta-641/{release,live,live/vercel}/` · `docs/data/beta-641/release/gpt_review_cmd026.txt` · CHANGELOG·ROADMAP·MASTER_PLAN·GPT_TO_PICKLE 갱신.
- **GPT 최종 검수(2026-12-28)**: **합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** — CMD-024 미러 효과음·백업 무결성, CMD-025 업적 다중 탭 직렬화, CMD-026 읽기 경로 백업 락 보호 최종 합격. 롤백 문서 §6 `git diff --cached 3e743f0` 정정 반영. 추적 항목: `MIRROR_G1_SFX_TIMING_CHECK_PENDING`→`FIXED_LIVE`, `RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING`→`FIXED_LIVE`, `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING`→`FIXED_LIVE`(Web Locks 지원 환경 한정). 미러 콘텐츠 완료 판정은 승찬님 직접 플레이 대기.

- **무엇**: Beta 6.4.0 라이브 위에 CMD-024(커밋 A `7c48dd0` 미러 G1 SFX 정시·B `09345b6` 기록/업적 백업 무결성·C 하네스/원자료) + CMD-025(커밋 A `da8dcfb` 업적 전용 Web Lock·ID별 병합·저장 상태 분리·B `67f86e7` 백업 가치 판정 보수화·C `6feea75` 회귀 121건/원자료)를 하나의 **Beta 6.4.1(PATCH)** 로 묶어 최종 검증·자율 배포한다. 기준 라이브·롤백 기준 Beta 6.4.0 `f8c1fd3` · 통합 후보 기준 `5d4cf56` 또는 검수 기록 포함 후속 HEAD · worktree `/workspace/BBS_beta_641_release_cmd026` · 브랜치 `tmp/beta-641-release-cmd026`.
- **선행 게이트(CMD-026 P0 — 배포 전 필수)**: **읽기 경로 동기 백업 경합 최종 검증** — `loadAchievements()` 동기 반환 API는 유지하되 읽기 과정의 백업 쓰기를 Web Locks 지원 환경에서 해당 저장소의 동일 락으로 보호(최신 원문·백업 재확인·중첩 방지·반복 조회 폭주 방지·`bestRecords.ts` 동기 읽기 백업 경로도 확인)하는지 베리어로 경쟁 순서를 의도 재현해 검증. 동등한 보호 장치 증거가 있으면 현행 유지, 아니면 제한 범위 보완을 배포 전 통과(`RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING`). 저장 구조 추가 변경·계약 변경은 push 전 GPT 추가 검수.
- **포함 변경(로컬 후보)**: `src/components/MirrorBattle.tsx`(발사음 경로만) · `src/lib/achievements.ts` · `src/lib/bestRecords.ts` · `src/components/{BossBattle,VoidBattle,GearKnightBattle,TitleScreen}.tsx`(업적 저장 상태 표시 최소) · `package.json`(테스트 스크립트 3개 추가·체인 append, 버전 0.0.0) · `tests/{mirrorSfxTiming,recordsBackupIntegrity,achievementIntegrity}.test.ts` · 하네스·문서.
- **패치노트(초안 5항, CMD-025 §8)**: 제목 「전투 효과음 및 기록·업적 저장 안정성 개선」 · `버그 수정` · `YYYY.MM.DD HH:MM KST`(실제 릴리스 게시 시작 시각). 4항(업적 동시 획득·저장 상태 표시)은 CMD-025 검수 합격 후에만 확정, "모든 브라우저에서 완전 불가" 표현 금지.
- **게이트**: typecheck 0 · eslint 0 errors · 26스위트 6,212건 · frame-pacer 64/64 · env-less build · 4보스 교차 · G1 278/278 · 기록 197건·다중 탭 유실 0 · 업적 30/30/20/10/20/10/10라운드 · 음원 5트랙 SHA 불변 · 운영 DB 0 · `src/game` 0줄(업적/저장/UI·SFX 경로만) · Glitch/Root 0.
- **경계**: 배포 전 `origin/main` 최신 정상 커밋 재기록·롤백 기준 Beta 6.4.0 `f8c1fd3` · fast-forward push만 · 부분 롤백 시 `package.json` 전체 복원 금지(마스터 §7-2) · 대규모 DB/외부 설정 변경 없음.
- **완료 기준**: Actions success + Pages/Vercel 라이브 스모크 + GPT 최종 배포 검수(`LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`COMPLETED`).

## P2. Web Locks 미지원 기록·업적 저장 안내·상태 표시 개선 (CMD-027·028 완료 → CMD-029 Beta 6.4.2 배포 완료 · GPT 최종 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`)

- **CMD-027 완료(2026-12-28 · GPT 기술 검수 합격 `COMPLETED` · 로컬 커밋 `feb230d`·`c3127f6` · push/배포 0)**: `docs/STORAGE_FALLBACK_AUDIT_CMD027_20261228.md` · `docs/data/storage-fallback-cmd027/` 보존. P0 환경 3분류 확정(available / 거부·타임아웃 fail-closed / 미지원 동기 RMW / unclear fail-closed) · 공식 호환성 기록(MDN·caniuse; Safari <15.4는 Web Locks·BroadcastChannel 둘 다 없음 · 사용자 비율 추정 안 함) · P1 결함 재현(결정론 11/11 · 실브라우저 4페이지 기록 5/5 유실 · 업적 `[1,1,1,1,1]` · 혼합 0/5) · P2/P3 대안 6종 실험(A IndexedDB 30/30×4·20/20·20/20·10/10 등 · F 0/30·13/30·0/30·13/30·0/20·N/A·10/10) · P5 **현행 유지(F) + 제한적 경고·안내 정책 개선 권고**(A는 조건부 장기 후보 · B+C·D·E 미채택). **미지원 환경 데이터 유실은 미해결 유지.**
- **CMD-028 로컬 후보 완료(2026-12-28 · Beta 6.4.2 로컬 후보 · 커밋 `ca40ece` · GPT 검수 대기 · push/배포 0)**: `docs/STORAGE_FALLBACK_NOTICE_CMD028_20261228.md` · `docs/data/storage-fallback-cmd028/`. 공용 판별 `src/lib/storageLockEnvironment.ts`(기존 `bestRecords.ts`·`achievements.ts`의 동일 복제 902자 단일화) + 공용 컴포넌트 `StorageLimitNotice`를 **타이틀 기록 영역 + 4보스 결과 화면**에 동일 정책으로 배치. 4환경 구분: 정상 지원 기존 UI 유지(불필요 경고 0) / **명확히 미지원은 다중 탭 감지 여부와 무관하게 한계 안내**(권장 문구 원문 그대로) / 락 거부·타임아웃 기존 보류 안내 유지 / 불명확 기존 fail-closed 유지. 새 `localStorage` 키·별도 DB·사용자 추적·리스/heartbeat/담당 탭 선출 0 · 저장 스키마·산식·읽기 경로 백업 락 보호·업적 병합 0줄 · 버전 표기·패치노트 0. **P2 실브라우저 QA 12항목 64/64 PASS**(미지원 단일 탭·4페이지·혼합·락 거부/타임아웃 무락 쓰기 0·용량 부족 거짓 성공 0·손상/상위 스키마·복원/히든·4보스 결과/재도전/타이틀·320/390px 가로 넘침/버튼 가림 0·구독자/리스너/타이머 잔존 0) · **P3 게이트**: typecheck 0 · `eslint src` 0 errors(기존 warning 1) · **28스위트 6,303건**(기존 27스위트 6,253 + 신규 영구 회귀 50) · frame-pacer 64/64 · G1 278/278 · env-less build `index-DmJDfr6e.js` 288,947 B(+381 B·+0.132%, +1 kB 이내) · 음원 5트랙 SHA 불변 · DB 쓰기 0 · Glitch 0. **완화 조치이며 저장 안전성 자체 해결(`FIXED_LIVE`) 아님 — `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`.**
- **이전 CMD-027 확정 지시 기록(역사)**: worktree `/workspace/BBS_storage_fallback_cmd027` · 브랜치 `tmp/storage-fallback-audit-cmd027` · 기준 Beta 6.4.1 `de66fec` · 로컬 조사·설계·실험 전용.
- **추적(최종)**: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` → **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`**(2026-12-28 GPT CMD-029 최종 검수 확정 · 라이브 반영 완료 · 기술적 미해결 유지 · `FIXED_LIVE` 금지) · `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 유지.
- **배경(역사)**: CMD-024 P3에서 Web Locks 미지원 환경 기록 동기 폴백이 4페이지 동시 제출 5/5 라운드에서 유실을 보였다. CMD-025에서도 미지원 업적 폴백 4개 동시 지급 5라운드 보존 `[1,2,1,1,1]`이 기록됐고, CMD-027에서 실브라우저 4페이지 보존 `[1,1,1,1,1]`·결정론 배리어 11/11로 재현 후 대안 6종을 평가해 「현행 유지 + 제한적 안내 개선」을 권고·수용했다.
- **GPT 검수(2026-12-28 · 32s · 원문 `docs/data/storage-fallback-cmd028/gpt_review_cmd028.txt`)**: `CMD-20261225-028` **기술 검수 합격 `COMPLETED`** · **Beta 6.4.2 릴리스 후보 채택**(PATCH · 초기 JS +381 B·+0.132% · 공식 기준선 28스위트 6,303건) · 패치노트 4항 확정(제목 「기록 및 업적 저장 안내 개선」) · **배포 전 추가 경계(CMD-029 P0)**: 환경 판별 getter 예외(`navigator` 접근·`navigator.locks`·`navigator.locks.request`) 주입 검증(재현 시 공용 판별 함수만 최소 수정+영구 회귀 · CMD-028 신규 결함 확정 아님) · 추적 확정 `RISK_DISCLOSED_LOCAL — TECHNICAL_FIX_PENDING`(배포 후 최종 검수 통과 시 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · **다음 작업 `CMD-20261225-029` — Beta 6.4.2 저장 안내 개선 최종 검증 및 자율 배포**(worktree `/workspace/BBS_beta_642_release_cmd029` · 브랜치 `tmp/beta-642-release-cmd029` · 채택 후보 `ca40ece`·`0811c04` · 롤백 Beta 6.4.1 `de66fec`/배포 직전 정상 main · P0~P5 · 이번 사이클 착수·push·배포 0) · 이후 `CMD-20261225-030` 4보스 난이도·게임성 종합 비교 예정(분석·설계 전용).
- **다음 단계**: 다음 사이클에서 `CMD-20261225-029`로 Beta 6.4.2 버전·패치노트 4항 반영·최종 검증·자율 배포. 미지원 다중 탭 유실은 저장 구조 개선(IndexedDB A 조건부 후보 등) 별도 CMD 전까지 미해결로 남긴다.

- **CMD-029 완료(2026-12-28 · Beta 6.4.2 `7198bc0` 라이브 배포 · P0 `561a6de` · GPT 최종 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` 14:3x KST · 원문 `docs/data/beta-642/release/gpt_review_cmd029.txt`)**: `docs/RELEASE_PREP_BETA_6_4_2_20261228.md` · `docs/data/beta-642/{release,live,live/vercel}/`. P0 환경 판별 getter 예외 경계 재현 → 공용 판별 함수 최소 수정(navigator 접근 예외 `unclear`·request getter 예외 전파 0·`unclear`) → 영구 회귀 40건. P1 릴리스: `TitleScreen` `Beta 6.4.2` · `PatchNotesModal` 최상단 확정 4항(「기록 및 업적 저장 안내 개선」·`안정성`·`2026.12.28 14:00 KST`)·기존 40 보존 총 41항목. P2: typecheck 0·eslint 0 errors·**29스위트 6,343건**(기존 28스위트 6,303 + P0 40)·frame-pacer 64/64·저장 안내 QA 64/64·기록 Web Locks 197·백업 41·업적 121·경계 41·G1 278/278·build `index-BCrRUHSN.js` 288,995 B(+429 B·+0.149%)·타이틀 조작 60ms/230ms·음원 SHA 불변·DB 0·`src/game`·`public` 0줄·glitch 0. P3: `7dc8b22..7198bc0` 일반 ff push(14:11:36 KST)·Actions `52229613804` success(deploy 완료 14:12:33 KST)·Pages `index-BPgrgHjZ.js` 413,524 B/Vercel `index-BCrRUHSN.js` 288,995 B(로컬 env-less와 SHA 동일). P4: **Pages·Vercel 라이브 스모크 53/53 ×양쪽**(실시간+가상 rAF · 타이틀 6.4.2·패치노트 4항·41항목·청크 0→1→1·정상 지원 안내 0·미지원 타이틀/4보스 결과 안내·연습 미표시·320/390 넘침 0·락 거부/타임아웃 무락 쓰기 0·손상 백업·상위 스키마·히든 1/4·4보스 진입/BGM·mirror 59.35초·DB 쓰기 0·오류 0). 롤백 기준 Beta 6.4.1 `de66fec` / `7dc8b22`(§6 `package.json` 주의). 미지원 다중 탭 유실은 기술적 미해결 — 안내 완화 · **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`** 확정 · 롤백 문서 보완(이후 업데이트 시 `7dc8b22..origin/main` 전체 revert 금지·Beta 6.4.2 관련 커밋만 식별, Beta 6.4.1 롤백 시 P0 환경 판별 예외 보호도 제거됨 명시).

## P3. 기존 4보스 난이도·게임성 종합 비교 (`CMD-20261225-030` 확정 · `READY_FOR_NEXT_CYCLE` — 다음 작업 · 이번 사이클 착수 안 함)

- **배경**: 2026-12-28까지 보이드 전수 QA(CMD-021)·미러 전수 QA(CMD-022)·4보스 공통 시스템 종합 QA(CMD-023)·기어 나이트 전수 QA 및 곡선 개선(CMD-018~020, Beta 6.4.0)·크로노 전수 QA(CMD-015~017, Beta 6.3.7) 완료.
- **할 일**: 각 보스 QA에서 남은 개선 후보를 한 표에서 비교 — 기어 나이트(`GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING`: 불능 S2 vs S3·S4 격차) · 보이드(CMD-021 후보) · 미러(CMD-022 후보, 승찬님 피드백 반영분 이후) · 크로노(잔여 후보) · 공통(반응 지연·모바일 320/390·고정 안전지대·회피 불가 0 기준). 우선순위·비용·위험·기대 효과와 **수치 변경 없는 후보 목록**을 먼저 제출하고, GPT 검수 후 선택된 것만 격리 후보 CMD로 검증.
- **경계**: 이 단계는 **분석·설계 문서**(코드 변경·밸런스 수정 금지). 승찬님 직접 플레이 피드백이 오면 그 항목이 최우선이며 이 비교보다 먼저 처리.

- **CMD-20261225-030 확정(2026-12-28 · GPT CMD-029 최종 검수 · `READY_FOR_NEXT_CYCLE`)**: 기존 4보스 난이도·게임성 종합 비교 — **분석·설계 전용 · 배포 금지** · 기준 라이브 Beta 6.4.2 `7198bc0` · 문서 기준 커밋 `5f83eb1`(착수 시 최신 정상 main 재확인) · 격리 worktree `/workspace/BBS_boss_balance_review_cmd030` · 브랜치 `tmp/boss-balance-review-cmd030` · 산출물 `docs/CROSS_BOSS_BALANCE_REVIEW_CMD030_20261228.md`·`docs/data/cross-boss-balance-cmd030/`. P0 기존 증거 재사용(크로노 CMD-015·016·017 · 기어 나이트 CMD-018·019·020[Beta 6.4.0 A+C 반영 시간표 기준] · 보이드 CMD-021 · 미러 CMD-022 · 공통 CMD-023 · 성능·시각 CMD-014 · 라이브 비회귀 CMD-026·029 · 이미 수정한 HUD·전환 스필·G1 효과음 지연은 재현 시에만 결함) → P1 보스별 게임성 비교(크로노 시간·반복·타이밍 5항목 · 기어 나이트 회전 통로·경로 추종·복합 공격 5항목 · 보이드 중력·위치·공간 관리 5항목 · 미러 분신·복제·반전 6항목) → P2 공통 수치 재비교(정규 난이도 64구간 + 불가능 폭주 4구간 + 무한 대표 구간 · 지표 10종 정규화 · 계측 주의사항 7항) → P3 난이도별 역할 적합성 검토 → P4 개선 후보 우선순위(후보 ID·현행 문제·설계 의도·개선 방향·기대 효과·수정 비용·회귀 위험·사용자 체감 확인·권장 처분 · 잠정 우선순위 7항, 최종은 증거로 재결정) → P5 합격 기준 14항·산출물. **게임 소스 변경 0 · 운영 DB 접근·쓰기 0 · 원격 push·머지·라이브 배포 0 · 공식 29스위트 6,343건·frame-pacer 64/64·음원 5트랙 SHA-256 불변 유지.** *이번 사이클에는 착수하지 않고 기록·보고만 한다.*

## P4. 실기기·브라우저 호환성·장시간 생존 검증

- **미검증 유지 항목(해결 처리 금지, 자동화로 대체 불가한 것은 사용자 확인 항목으로 분리)**: 사람 직접 플레이·청취 · Android/iOS 실기기 · Firefox/WebKit · 하드웨어 GPU · 물리 120/144Hz · 10분 단일 자연 생존(`LONG_RUN_NATURAL_SURVIVAL_PENDING`) · 광과민 안전 보증 아님(`VISUAL_FLICKER_FOLLOWUP_PENDING`은 "신규 지속 고정 위치 0px" 외 미해결) · 실제 Supabase(N3 활성화는 승인 경계).
- **자동화 가능분(로컬)**: Chromium 계열 외 브라우저 엔진이 설치된 환경이면 Firefox/WebKit 스모크 시도, 저사양·장시간 가상/자연 생존 하네스 보강, 모바일 뷰포트 320/390 회귀, 메모리·배열 증가 감시. 실기기·사람 항목은 실행하지 못하면 미검증으로 정직하게 남긴다.
- **경계**: 실기기·실브라우저 설치·외부 서비스 설정 변경은 승인 경계.

## P5. Glitch v1 기존 후보 최신 기준 정합성 점검 (동결·로컬만)

- **현황**: `origin/glitch-v1` 로컬 후보·보호 Preview만 존재(`GLITCH_DB_ENABLED=false`), 전용 AI 음원 `glitch.mp3` 라이선스·공개 배포 조건 미확인 → **원격 공개 게시·음원 공개 금지** · 운영 DB 미연결.
- **할 일(로컬·미출시)**: 현재 라이브 코드(Beta 6.4.0/6.4.1 기준) 대비 Glitch v1 후보의 변경 파일 정합성·충돌·회귀 영향 점검 보고서만 작성(병합·배포·음원 게시 없음).
- **경계**: 미러 직접 플레이 완료 판정 전 Glitch 신규 콘텐츠 구현·출시·Root 실제 제작 미승인. 음원 라이선스·공개 배포 조건은 승찬님 승인 경계.

## P6. 기존 보스 사용자 플레이 피드백 (수령 시 최우선)

- 승찬님 직접 플레이(미러 포함 4보스) 피드백이 오면 어떤 자동 작업보다 우선한다. 피드백 → 재현·원인 → 격리 후보 → GPT 검수 → 배포 게이트 순서.
- 미러는 **완료 판정 없음**(2026-12-24 14:14 피드백 → Beta 6.3.0 반영 이후 판정 대기). "한 보스 완료" 기준은 승찬님 직접 플레이만으로 정한다(마스터 §5-2).

## P7. Root·이후 보스 구상 (보류·설계 문서 한정)

- Root는 구상 단계이며 착수 금지 상태(마스터 §10-2). 미러 완료 판정·Glitch 조건 정리 전까지는 **설계 문서 초안 이상 진행하지 않는다**. 필요 시 기존 보스 로스터·공통 시스템(반격·탄막·난이도 축)과의 차별점 정도만 문서로 남긴다.

## 1. 버전 계획

- **Beta 6.4.2(PATCH · 배포 완료 `7198bc0` · CMD-20261225-029)**: Web Locks 미지원 환경 기록·업적 저장 안내·상태 표시 개선 + P0 환경 판별 getter 예외 경계(`561a6de`). 2026-12-28 14:00 KST 게시 · Actions `52229613804` success · 양쪽 라이브 스모크 53/53 · 저장 구조 변경 없음 · 초기 JS 288,995 B(+429 B·+0.149%) · 공식 29스위트 6,343건(기존 28스위트 6,303 + P0 40). **GPT 최종 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28 14:3x KST · 원문 `docs/data/beta-642/release/gpt_review_cmd029.txt`).
- **Beta 6.4.2 후보(CMD-20261225-028 · 역사)**: 초기 JavaScript 288.566 kB → 288.947 kB(+381 B·+0.132%)·릴리스 후보 채택·패치노트 4항 확정 — 실제 버전·패치노트 반영·배포는 CMD-029에서 완료.
- **Beta 6.4.1(PATCH)** 은 2026-12-28 라이브 배포·최종 검수 합격 완료(`de66fec`).
- 이후 기능 릴리스 후보는 P3(난이도 개선 후보 비교)에서 채택된 항목이 있을 때만; 없으면 PATCH 안정화·검증 항목(P2·P4·P5) 중심.
- Glitch·Root 관련 버전은 조건(음원 라이선스·미러 완료 판정·승인) 충족 전까지 계획하지 않는다.

## 2. 지금 당장 할 수 있는 것 / 기다려야 하는 것

- **지금(로컬·승인 불필요)**: 이번 사이클은 **CMD-028 검수 결과·CMD-029 지시 기록·보고만**(추가 구현·push·배포 0) · 다음 사이클에서 `CMD-20261225-029` 착수 · P3 후보 종합 비교(`CMD-030` 예정) · P5 정합성 점검 · P4 자동화 가능분. (CMD-027 타당성 조사·CMD-028 기술 검수·P1 Beta 6.4.1 릴리스 완료)
- **기다림**: 승찬님 직접 플레이 피드백(P6, 오면 최우선) · 실기기/사람 청취/실브라우저(P4) · Glitch 음원 라이선스·공개 조건 · Root 제작 승인.
- 확인 필요 항목이 걸려도 대기하지 않고 다른 독립 항목을 진행한다(마스터 §1-3·§8).

## 3. 해결 처리 금지(유지) 항목과 추적 목록

- `LONG_RUN_NATURAL_SURVIVAL_PENDING` — 10분 단일 자연 생존 미달성(판당 합산 보고 금지)
- `VISUAL_FLICKER_FOLLOWUP_PENDING` — 시각 픽셀 변화 후속(광과민 안전 보증 아님)
- `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING` — 불능 S2 vs S3·S4 격차
- `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` — **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`**(2026-12-28 GPT CMD-029 최종 검수 확정 · CMD-027 재현 · CMD-028 검수 · Beta 6.4.2 `7198bc0` 라이브 배포 · 저장 안전성 자체 해결 아님 · `FIXED_LIVE` 금지)
- `ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` — **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`**(2026-12-28 GPT CMD-029 최종 검수 확정 · CMD-027 실브라우저 4페이지 동시 지급 보존 `[1,1,1,1,1]` · CMD-028 검수 · Beta 6.4.2 `7198bc0` 라이브 배포 · `FIXED_LIVE` 금지)
- `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` — **신규 등록(CMD-027 검수)**: 구버전·신버전 탭 혼합 저장 경쟁 · Web Locks 지원/미지원 쓰기 경로 공유 경쟁 · IndexedDB 도입 시 정본–미러 불일치 위험 · 결정론 모델 검증과 실제 구버전 빌드 브라우저 검증 구분
- `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING` — **`FIXED_LIVE`**(Web Locks 지원 및 동일 락 계약 준수 환경 한정 · Beta 6.4.1)
- `RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING` — **`FIXED_LIVE`**(Web Locks 보호 경로 한정 · Beta 6.4.1)
- `MIRROR_G1_SFX_TIMING_CHECK_PENDING` — **`FIXED_LIVE`**(Beta 6.4.1)
- 크로노·보이드·미러 밸런스 개선 후보(분석 대기) · 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · 하드웨어 GPU · 물리 120/144Hz · Glitch 음원 라이선스·공개 배포 조건 · 미러 콘텐츠 최종 완료 판정

## 4. 이 계획에서 지키는 선

- 한 보스 완료 판정은 승찬님 직접 플레이로만 · 다음 보스 실제 구현·출시는 완료 조건·승찬님 지시 확인 후.
- 자율 배포는 마스터 §6-2 게이트 10항 + GPT 검수 합격 + 직전 정상 롤백 커밋 명시 시에만(fast-forward push만, force push 금지).
- DB 삭제·대규모 스키마 변경, 외부 서비스(Vercel/Supabase/GitHub) 설정·권한·환경변수·결제, 비밀값, 배포 권리 불명확 AI 음원 게시는 승찬님 승인 경계(마스터 §6-4).
- 작업 완료마다 GPT에 보고·다음 작업 문의 → `docs/GPT_TO_PICKLE.md` 기록 → 승찬님께는 결과만 보고(중간 확인 질문으로 멈추지 않음).
