# 다음 업데이트 계획 (2026-12-28 작성) — Beta 6.4.1 통합 릴리스·4보스 완성도·후속 로드맵

- 작성·제출: **피클**(CLOCK TOWER 개발·QA 담당) · 검증·보고 창구: 주 에이전트 루나·ChatGPT 스레드 · 2026-12-28
- **상태: `APPROVED`** — GPT `CMD-20261225-025` 검수(2026-12-28 11:4x KST)에서 차기 운영 계획서로 채택되고 보완 5건(① Beta 6.4.1 버전 분류 PATCH 확정 ② CMD-026 선행 게이트에 읽기 경로 동기 백업 경합 최종 검증 포함 ③ P2 범위에 업적 저장 안전성 포함 ④ 작성 담당자 정정(초안의 '루나' 표기 → 실제 작성·제출 담당 피클) ⑤ 기술 완료와 콘텐츠 완료 구분 유지)을 반영해 확정했다. 기존 마스터 계획서는 운영 규칙 문서로 유지하고 이 문서를 그 아래 실행 로드맵으로 연결한다.
- 근거: `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`(운영 규칙·대체 항목 표·§3 우선순위·§9 4보스 전수 검증·§10 Glitch/Root 조건·§12 계획서 갱신) + 승찬님 지시 `#8171`·`#8182`·`#8202`·`#8238`·`#8259` + GPT `CMD-024`·`CMD-025` 검수 + 2026-12-28까지의 실제 작업 결과(CMD-014~025)
- 현재 라이브: **Beta 6.4.1 `de66fec`** (2026.12.28 12:04 KST 게시 · Pages 12:18:08 KST 배포 완료 · CMD-20261225-026 최종 검수 합격 `LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`COMPLETED`) · 롤백 기준 Beta 6.4.0 `f8c1fd3` / 배포 직전 main `3e743f0` · 공식 자동 테스트 기준선 **27스위트 6,253건** · **다음 작업 `CMD-20261225-027`**(Web Locks 미지원 환경 기록·업적 저장 안전성 개선 타당성 검증 — `READY_FOR_NEXT_CYCLE`, 착수는 다음 사이클)
- 이 문서는 확정된 차기 계획서이며, 항목별 착수·배포는 각 CMD 지시와 마스터 계획서의 경계를 따른다. 기존 마스터 계획서·과거 계획서(`NEXT_UPDATE_PLAN_20261213.md` 등)·역사 기록은 삭제하지 않는다.

## 0. 한 장 요약

| 순서 | 항목 | 상태 | 성격 | 선행·경계 |
|---|---|---|---|---|
| **P1** | **Beta 6.4.1 통합 최종 검증·배포** (CMD-026) | **완료** — `de66fec` 라이브 배포(2026.12.28 12:04 KST 게시) · GPT 최종 검수 합격(2026-12-28) · 게이트 17항·27스위트 6,253건·Pages/Vercel 41/41·G1 프로브 allPass | 릴리스(PATCH) | 종료 · 롤백 Beta 6.4.0 `f8c1fd3` / `3e743f0` |
| **P2** | Web Locks 미지원 기록·업적 저장 안전성 개선 **타당성** | **다음 작업 `CMD-20261225-027` 확정(`READY_FOR_NEXT_CYCLE`)** · 추적 항목 `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` | 조사·설계·실험(로컬) → 별도 구현 CMD | worktree `/workspace/BBS_storage_fallback_cmd027` · 브랜치 `tmp/storage-fallback-audit-cmd027` · 기준 Beta 6.4.1 `de66fec` · 게임 소스 수정·배포 금지 · 저장 구조 전면 변경은 별도 CMD 검수 후 |
| **P3** | 기존 4보스 난이도 개선 후보 **종합 비교** | 분석 대기(개별 QA·기어 나이트 곡선 완료) | 분석·설계 우선(코드 변경 없음) | 사람 직접 플레이 피드백은 언제든 최우선 |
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

## P2. Web Locks 미지원 기록·업적 저장 안전성 개선 타당성 (확정 CMD: `CMD-20261225-027` — `READY_FOR_NEXT_CYCLE`)

- **CMD-027 (2026-12-28 GPT 확정·기록만·착수 안 함)**: worktree `/workspace/BBS_storage_fallback_cmd027` · 브랜치 `tmp/storage-fallback-audit-cmd027` · 기준 라이브 Beta 6.4.1 `de66fec` · 문서 커밋 `a8254d8` · 로컬 조사·설계·실험 · **게임 소스 수정·Beta 6.4.2 표기·원격 push·배포·운영 DB 접근·외부 서비스 설정 변경 금지**. P0 환경 3분류(Web Locks 사용 가능/거부·타임아웃/미지원)·공식 호환성 자료 기록·사용자 비율 임의 추정 금지 → P1 폴백 결함 재현(서로 다른 키·동일 키 최고값·서로 다른 업적·동일 업적 최고 지표·백업 경쟁·탭 종료/새로고침·용량 부족·미지원 스키마·지원/미지원 탭 혼합·구버전 탭과 Beta 6.4.1 혼합) → P2 후보 비교 A IndexedDB 트랜잭션(우선 비교 권장) / B 단일 저장 담당 탭 / C BroadcastChannel / D localStorage 락 리스 / E 보수적 저장 보류 / F 기존 폴백 유지 → P3 별도 하네스 실험(기록 4페이지 30·동일 ID 30·업적 4페이지 30·동일 업적 30·백업·원본 20·담당 탭 종료 승계 20·실패 복원 10 + 결정론적 배리어) → P4 10개 평가 기준 → P5 채택/미채택 권고(`docs/STORAGE_FALLBACK_AUDIT_CMD027_20261228.md` · `docs/data/storage-fallback-cmd027/`). 원문 전문 `docs/data/beta-641/release/gpt_review_cmd026.txt`.
- **공통 추적**: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` 유지·CMD-027. 구버전 탭과 신버전 탭이 공존할 때의 저장 경합도 CMD-027 검토 대상에 추가.
- **배경**: CMD-024 P3에서 `navigator.locks` 미지원 환경의 기록 동기 폴백이 4페이지 동시 제출 5/5 라운드에서 유실을 보였다(기존 best-effort 계약 한계, 신규 결함 아님으로 등록). CMD-025에서도 Web Locks 미지원 업적 폴백의 4개 업적 동시 지급 5라운드 보존 개수가 **`[1,2,1,1,1]`** 로 기록됐다(`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` 신규 등록).

- **배경**: CMD-024 P3에서 `navigator.locks` 미지원 환경의 기록 동기 폴백이 4페이지 동시 제출 5/5 라운드에서 유실을 보였다(기존 best-effort 계약 한계, 신규 결함 아님으로 등록). CMD-025에서도 Web Locks 미지원 업적 폴백의 4개 업적 동시 지급 5라운드 보존 개수가 **`[1,2,1,1,1]`** 로 기록됐다(`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` 신규 등록). Beta 6.4.1 배포 후 **기록·업적 공통 분석을 하나의 분석 CMD로 묶는 것을 권장**(GPT CMD-025 검수).
- **할 일(로컬 조사·설계 우선)**: ① 미지원 환경 점유율·영향 범위 추정(구형 브라우저·임베디드 WebView) ② 대안 비교 — **IndexedDB 트랜잭션 · 단일 탭 쓰기 위임 · 브라우저 간 메시지 전달** 등(단순 `localStorage` 락 리스나 `BroadcastChannel`만으로 완전한 배타 저장이 보장된다고 가정하지 않는다) ③ 각 대안의 지연·복잡도·기존 계약(동기 반환·낙관 뷰·기록 197건·백업 41건·업적 121건) 영향 ④ 채택 권고(또는 현행 유지 권고)와 별도 구현 CMD 제안.
- **경계**: 이 항목 자체는 설계·분석만(코드 변경은 별도 CMD). **저장 구조 전면 변경은 별도 CMD 검수 후 진행**하고 성급하게 전면 교체하지 않는다.

## P3. 기존 4보스 난이도 개선 후보 종합 비교

- **배경**: 2026-12-28까지 보이드 전수 QA(CMD-021)·미러 전수 QA(CMD-022)·4보스 공통 시스템 종합 QA(CMD-023)·기어 나이트 전수 QA 및 곡선 개선(CMD-018~020, Beta 6.4.0)·크로노 전수 QA(CMD-015~017, Beta 6.3.7) 완료.
- **할 일**: 각 보스 QA에서 남은 개선 후보를 한 표에서 비교 — 기어 나이트(`GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING`: 불능 S2 vs S3·S4 격차) · 보이드(CMD-021 후보) · 미러(CMD-022 후보, 승찬님 피드백 반영분 이후) · 크로노(잔여 후보) · 공통(반응 지연·모바일 320/390·고정 안전지대·회피 불가 0 기준). 우선순위·비용·위험·기대 효과와 **수치 변경 없는 후보 목록**을 먼저 제출하고, GPT 검수 후 선택된 것만 격리 후보 CMD로 검증.
- **경계**: 이 단계는 **분석·설계 문서**(코드 변경·밸런스 수정 금지). 승찬님 직접 플레이 피드백이 오면 그 항목이 최우선이며 이 비교보다 먼저 처리.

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

- 다음 릴리스: **Beta 6.4.1(PATCH 확정)** — CMD-024+CMD-025 통합, 「전투 효과음 및 기록·업적 저장 안정성 개선」·`버그 수정`·`Wrench`·확정 5항(총 40항목, 기존 39개 유지). 게시 시각은 실제 배포 시작 시각 `YYYY.MM.DD HH:MM KST`(마스터 §1-5).
- 이후 기능 릴리스 후보는 P3(난이도 개선 후보 비교)에서 채택된 항목이 있을 때만; 없으면 PATCH 안정화·검증 항목(P2·P4·P5) 중심.
- Glitch·Root 관련 버전은 조건(음원 라이선스·미러 완료 판정·승인) 충족 전까지 계획하지 않는다.

## 2. 지금 당장 할 수 있는 것 / 기다려야 하는 것

- **지금(로컬·승인 불필요)**: P1(CMD-026 승인 시 최종 검증·자율 배포) · P2 타당성 조사 · P3 후보 종합 비교 · P5 정합성 점검 · P4 자동화 가능분.
- **기다림**: 승찬님 직접 플레이 피드백(P6, 오면 최우선) · 실기기/사람 청취/실브라우저(P4) · Glitch 음원 라이선스·공개 조건 · Root 제작 승인.
- 확인 필요 항목이 걸려도 대기하지 않고 다른 독립 항목을 진행한다(마스터 §1-3·§8).

## 3. 해결 처리 금지(유지) 항목과 추적 목록

- `LONG_RUN_NATURAL_SURVIVAL_PENDING` — 10분 단일 자연 생존 미달성(판당 합산 보고 금지)
- `VISUAL_FLICKER_FOLLOWUP_PENDING` — 시각 픽셀 변화 후속(광과민 안전 보증 아님)
- `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING` — 불능 S2 vs S3·S4 격차
- `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` — Web Locks 미지원 기록 폴백 경합
- `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING` — **`FIXED_LOCAL — RELEASE_PENDING`**(Web Locks 지원 경로 · CMD-025 로컬 수정 완료)
- `ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` — 신규 등록(Web Locks 미지원 업적 저장 안전성 · 5라운드 보존 `[1,2,1,1,1]`)
- `RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING` — CMD-026 최종 경계 검증 대기(읽기 경로 동기 백업 경합)
- `MIRROR_G1_SFX_TIMING_CHECK_PENDING` — CMD-024 A로 `FIXED_LOCAL — RELEASE_PENDING`(Beta 6.4.1 배포 대기)
- 크로노·보이드·미러 밸런스 개선 후보(분석 대기) · 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · 하드웨어 GPU · 물리 120/144Hz · Glitch 음원 라이선스·공개 배포 조건 · 미러 콘텐츠 최종 완료 판정

## 4. 이 계획에서 지키는 선

- 한 보스 완료 판정은 승찬님 직접 플레이로만 · 다음 보스 실제 구현·출시는 완료 조건·승찬님 지시 확인 후.
- 자율 배포는 마스터 §6-2 게이트 10항 + GPT 검수 합격 + 직전 정상 롤백 커밋 명시 시에만(fast-forward push만, force push 금지).
- DB 삭제·대규모 스키마 변경, 외부 서비스(Vercel/Supabase/GitHub) 설정·권한·환경변수·결제, 비밀값, 배포 권리 불명확 AI 음원 게시는 승찬님 승인 경계(마스터 §6-4).
- 작업 완료마다 GPT에 보고·다음 작업 문의 → `docs/GPT_TO_PICKLE.md` 기록 → 승찬님께는 결과만 보고(중간 확인 질문으로 멈추지 않음).
