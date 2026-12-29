## [2026-12-30] **Beta 6.5.1 라이브 배포** — 기록·업적 화면 개선과 전투 성장 확인 (CMD-20261225-057·058·059 채택 통합 + CMD-20261225-060 최종 검증·자율 배포, 승찬님 `#8171`·`#8182`·`#8202`·`#8238`·`#8259`·`memory/AUTONOMY.md` 위임)

- `origin/main` `db61d1f` → **`c0cd587`** fast-forward 일반 push(force 0 · 태그 조작 0 · 01:13:56–01:14:02 KST). 커밋 구성: 통합 후보 체인 `24393d9`(RC-03 저장 상태·오류 안내) · `0227dba`(RC-01 통합 기록 카드) · `428853c`(P4 상위 스키마 빈 기록 문구) · `6502fce`(RC-02·LC-04 성장 확인) + 문서(`5270869`·`764b19c`·`020740e`·`b785c8b`) → **`9d1ba0f`**(CMD-060 P0-A 필수 보완 2건 + 영구 회귀 38) → 릴리스 **`c0cd587`**(타이틀 `Beta 6.5.1` · 패치노트 최상단 `Beta 6.5.1` 「기록·업적 화면 개선과 전투 성장 확인」·`사용성 개선`·`Sparkles`·`2026.12.30 01:15 KST`·GPT 승인 5항 원문·기존 47항목 보존 **총 48항목** · 게임 로직 변경 0).
- **변경 내용(통합)**: ① **RC-01** 타이틀 「나의 전투 기록 · 무한모드」 — 보스 순서(크로노→기어 나이트→보이드→미러) 통합 카드에 무한모드 최고 생존 시간·도달·획득 업적(획득분만·미획득 히든 비노출)·저장 상태 안내 ② **RC-02·LC-04** 무한모드 결과 화면 성장 비교 — `submitRun` 제출 직전 스냅숏(`previousBest`·`thisRun`·`previousReadable`) 기반 `compareGrowth` 순수 함수(실제 ms 비교 — 400ms `+0.4초`·40ms `+0.1초 미만`·`+0초` 금지 · 같은 시간 도달 상승 강조 · 크로노 v1↔v2 도달 비교 금지 · clearTime 방향 계약만) + 4보스 공용 `ResultGrowth`(최초·갱신·동률·미달·비교 불가, 다른 탭 높은 기록 시 갱신 주장 철회) · 적용은 무한모드 한정 ③ **RC-03** 저장 대기·메모리 보관·읽기 전용·확인 불가 안내 정합성(F-01·F-02·F-03·F-07, `readStatus` 비영속 상태 필드) ④ **P4** 상위 스키마 읽기 전용 빈 기록 `이 버전에서 확인 가능한 기록이 없습니다.` ⑤ 결과 오버레이 포커스 버튼 Enter 양보(다시 도전·타이틀로·같은 패턴 다시) · 기록·업적 영역 글꼴 크기 대응 ⑥ 기존 전투 난이도·패턴·판정·음원·기록·업적 저장 방식 불변.
- **P0-A 필수 보완(`9d1ba0f`)**: ① `previousReadable` 을 **제출 전** 상태(`readStatus 'ok' && !readOnly`)로 `submitRun` 에서 확정(반환 5경로) → `outcomeFromSubmit` 전달·`reconcileBestOutcome` 스프레드 보존 — 손상 원문 복구·저장 성공·reconcile(제출 후 정상화)로 불변 ② 확인 불가 이전 기록은 `최고 기록 갱신!`/`최초 기록` 대신 **unconfirmed** — **`이번 전투 기록`** + **`기존 기록과 비교할 수 없습니다.`** (읽기 전용·유효하지 않은 제출은 unavailable 유지). **영구 회귀 38/38**(`tests/recordsGrowthReleaseCmd060.test.ts`).
- **추가 검증**: 두 독립 페이지 실제 `submitRun` 경쟁 **9/9**(2:00 vs 2:30·동률·저장 보존·열세 페이지 철회) · 릴리스 보완 브라우저 QA **36/36**(4보스 손상 unconfirmed·저장소 불가·결과 버튼 Enter/Space 일반·불가능·연습·`chrono.cycle12.cleared` 표시·미획득 비노출) · MirrorBattle 해시 가드 범위(결과 표시·Enter 양보·readOnly reconcile 외 0) · 결과 61/61 · 다중 탭 8/8 · RC-03 54/54 · RC-01 42/42 · 접근성·동선 24/24 · 연습 674/674 · 미러 고급 옵션 125/125 · 일시정지 경계 217/217 · 반격 전용 연습 실제 rAF 343/343.
- **성능(`perf/`)**: Lowend 6× **12회 교대** 타이틀 129.9→132.1 ms(**+1.7%**·paired +3.5 ms) · 패턴 연습 진입 544.5→544.5 ms(0%·paired +10.3 ms) · Desktop·Mobile 4×·Lowend 6× 3~5회 교대 타이틀 −2.7%/−16.1%/+0.15% · 연습 진입 0%/−0.95%/−16.7% · 4보스 최초 진입·재입장·결과 진입 ±수십 ms(3회↔5회 방향 반전) → **반복되는 중대 회귀 없음**. 재입장·결과 화면·연습 전환 신규 로드 자산 0 B.
- **번들**: 초기 `index` **302,842 → 304,080 B(+1,238 B · +0.41% · gzip +559 B)**(목표 +1.5 KB 이내) · CSS −57 B · 공유 지연 청크 `RotateNotice` 26,275→30,217(**+3,942 B**, 첫 전투 진입 1회·초기 index 미포함) · 보스별 +93/−13/−78/+95(합 +97 B) · 타이틀→첫 보스 총합 +5,216 B 분리.
- **P2 최종 게이트 24/24**(`release/gate.json`): 공식 **41스위트 16,299건 전부 rc=0**(기존 40스위트 16,261 스위트별 보존 + 신규 38 · `mirror-generator` 255/197.0s) · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120=기준 · build `index-DU0MFv0r.js` 304,080 B · 음원 5 SHA 불변 · Glitch/Root 0 · DB 쓰기 0 · **전체 역순 revert `c0cd587`·`9d1ba0f`·`6502fce`·`428853c`·`0227dba`·`24393d9` → `db61d1f`과 0줄**.
- **P3 배포**: `git push origin HEAD:main` **`db61d1f..c0cd587`**(01:13:56–01:14:02 KST) → Actions `Deploy to GitHub Pages` **run `52561203943` success**(updated **01:14:52 KST**) → **Pages `index-B2z8xK_C.js` 428,602 B(`54ac214f…`) / Vercel `index-DU0MFv0r.js` 304,080 B(`06ac5ff3…` = 로컬 env-less 빌드와 바이트 동일)** · 게시 시작 `2026.12.30 01:15 KST`.
- **P4 양쪽 라이브 스모크 117/117**(`scripts/beta651LiveQa.mjs` = 기존 100 계약 보존 + 신규 17항 101~117): **Pages 117/117 · Vercel 117/117 `ok:true`** · DB 쓰기 0(Pages GET 60 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 Pages 40장·Vercel 20장 → `docs/data/beta-651/live[/vercel]/`. 신규: 타이틀 통합 카드·보스 순서·획득 업적 / 최초·갱신(+33초·도달)·밀리초(+0.4초)·동률·미달 / v1↔v2 도달 비교 없음 / 저장 대기·메모리·읽기 전용·손상 unconfirmed / 상위 스키마 빈 문구 / 다른 탭 높은 기록 철회 / 결과 버튼 키보드 / 모바일 320·390·큰 글꼴 / 연습·일반·불가능·플레이테스트 비회귀 / **Vercel F-07 내부 env 문구 0·새 안내 문구**.
- **문서 정정**: CMD-059 보고서 §7-3 "CMD-058 라이브 대비 −0.6 ms" → RC-03 기준 vs RC-01 후보 paired 값 · §12 "무한모드 업적 0" → 크로노 `chrono.cycle12.cleared`(「영원의 지배자」) 존재(기존 지급·저장 경로 유지·신규 업적 0).
- **롤백 기준 `db61d1f`**(Beta 6.5.0 `1d2855d`) — `docs/RELEASE_PREP_BETA_6_5_1_20261230.md` §9: `git revert --no-commit c0cd587 9d1ba0f 6502fce 428853c 0227dba 24393d9` → `git diff --cached db61d1f -- src public package.json tests index.html` 0줄 → 일반 ff push.
- 미검증 유지: 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 실제 Supabase 쓰기 · 600초 단일 실제 rAF·10분 자연 생존 · Web Locks 미지원(`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING: MONITOR_NEXT_RELEASE` · 미러 밸런스 동결·BAL-06 성능 보류 · Glitch/Root 보류.

- **GPT 최종 검수 합격(2026-12-30 KST · 원문 `docs/data/beta-651/release/gpt_review_cmd060.txt`)**: `LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`CMD-20261225-060: COMPLETED` — Beta 6.5.1 `c0cd587` 라이브 유지 승인·롤백 필요성 없음 · `RC-01·02·03`·`LC-04` `IMPLEMENTED_LIVE` · `P0-A 필수 보완` `FIXED_LIVE` · Actions `52561203943`·`52564886097` success · Pages/Vercel 117/117 ×양쪽 · 게이트 24/24 · 경미한 보고서 보완 2건 문서 반영(Pages 자동 38+대표 추가 3=41장·Vercel 자동 20+대표 추가 1=21장 구분 · Vercel `expectedEnvlessDbErrors: 5` 별도 유지) · 성능 추적 유지 · 현행 계획서 유지 · **다음 작업 `CMD-20261225-061` LC-01 4보스 무한모드 12사이클 숙련 목표 및 업적 지급 계약 상세 설계(`PLANNING / QA_ONLY / DESIGN_ONLY` · `QUEUED — NOT_STARTED` · 기록만·미착수).**

## [2026-12-29] **Beta 6.5.0 라이브 배포** — 반격 타이밍 전용 연습 (CMD-20261225-054 채택 후보 B + CMD-20261225-055 최종 검증·자율 배포, 승찬님 `#8171`·`#8182`·`#8202`·`#8238`·`#8259`·`memory/AUTONOMY.md` 위임)

- `origin/main` `32a66ac` → **`1d2855d`** fast-forward 일반 push(force 0 · 태그 조작 0 · 20:50:13–20:50:15 KST). 커밋 구성: CMD-054 채택 코드 5커밋 cherry-pick `0a035aa`(공통 `counterPractice.ts`·`modes.counterOnly`·`practiceUi`·영구 테스트 301) · `b312228`(선택 화면 `반격 타이밍만 연습` 토글·aria-pressed·복원) · `3799d6d`(크로노) · `39ab867`(기어 나이트) · `90869d8`(보이드) → **`0e8f593`** (CMD-055 P0-A 키보드 포커스 접근성 + 영구 회귀 87, 별도 커밋) → 릴리스 **`1d2855d`**(타이틀 `Beta 6.5.0` · 패치노트 최상단 `Beta 6.5.0` 「반격 타이밍 전용 연습」·`콘텐츠 추가`·`GraduationCap`·`2026.12.29 20:51 KST`·확정 5항·기존 46항목 보존 **총 47항목** · 게임 로직 변경 0).
- **변경 내용**: 크로노·기어 나이트·보이드 패턴 연습에 **`반격 타이밍만 연습`**(`추가 연습 옵션 · {보스}` 토글 · `aria-pressed` 단일 상태 · 요약/시작 바 `반격 타이밍`·`기본형/강화형 미적용` · `연습 선택으로` 복원 시 `counterOnly` 보존) — 공격 패턴 없이 **270틱(4.5초) 반격 창 반복** · 실전과 같은 `isPerfectTiming` 판정(완벽 54..121 · 정상 그 외 1..270) · 창당 입력 1회 소비 · 결과 뒤 **54 활성 틱 홀드**(완벽 7f 히트스톱 포함 61틱 · 연출 OFF 54틱) · `다시 시작`(새 창 270·windowIndex 1·tick 0, rAF 재사용) · `일시정지/재개`(홀드 중에도 정지, 탭 숨김·회전 보호) · `연습 선택으로` · 보스 피해·단계·승리·기록·업적·DB 경로 0 · 미러 무변경(기존 반격 전용 연습 유지).
- **P0-A 키보드 포커스 접근성(`0e8f593`)**: 반격 전용 연습 한정 최소 수정 — 포커스된 버튼의 Space는 전역 가로채기를 양보해 버튼 활성화(`isCounterPracticeButtonSpace`) · `공격!` 버튼은 `onPointerDown` 유지 + 키보드 활성화 click(`detail 0`)만 `attackBoss`(`isCounterPracticeKeyboardClick`) · Canvas 포인터 입력 시 버튼 포커스 해제(다음 Space가 전투 영역 입력) · 비연습·미러·전역 입력 시스템 변경 0(불변 해시 8파일 · 의존성 4/14). **영구 회귀 87/87**(`tests/keyboardFocusCmd055.test.ts`) · 가상 rAF **307/307**(기존 301 계약, 포커스 2검사 승인 계약 갱신 + 신규 6) · 키보드 포커스 QA **127/127**(Tab 순환·Shift+Tab·Space/Enter 버튼별·홀드 소비 0·repeat 0·중복 1회 소비) · 실제 rAF 343/343 · 674/674.
- **P0-B 저사양 성능 재확인·원인 분리**(`perf/` · `release/perf-summary.json`): **6회 교대** 타이틀 −0.5%(132.6→132.0ms) · 기존 패턴 연습 진입 −0.9%(522.3→517.5ms) · 전투 진입 −13.6% · FPS 유지 · 레이아웃 11/11 · flags 0. **집중 12회 교대** 타이틀 −4.9%(133.5→127.0ms) · 패턴 연습 진입 **+1.0%(+5.5ms · 525.7→531.2ms · paired 중앙값 +9.3ms)** — **CMD-054의 +6.5%/+33.5ms는 재현되지 않음**. 원인 분리: 진입 중 네트워크 요청 집합 동일 · click→첫 rAF 0.6→0.1ms · 프레임 분포 동일(over33 31=31 · over50 16=16) · longtask 6 vs 9(최대 63/70ms) · DOM +5노드(195→200) · 공용 청크 지연 로딩 방식 동일 → 선택 UI·지연 청크 원인 아님, 측정 변동 대역. 신규 반격 전용 연습 진입 **127.9ms**(인트로 84.5+시작 44.2) · FPS 58.8 · p95 16.8ms · >50ms 1회/6초.
- **번들**: 초기 `index` **301,695 → 302,842 B(+1,147 B · +0.38% · gzip +280 B)** · CSS 41,438 불변 · 공용 지연 청크 `achievementTrackers`(25,475) → `counterPractice`(26,558) **+1,083 B 별도 회계**(초기 index 미포함, load 이후 script 요청 — 6.4.7과 동일 방식) · BossBattle +2,651 · GearKnightBattle +2,564 · VoidBattle +2,536 · PatchNotesModal +1,271 · MirrorBattle 바이트 동일.
- **P2 최종 게이트 33/33**(`release/gate.json` · `gate/runlogs/`): 공식 **37스위트 15,985건 전부 rc=0**(기존 36스위트 15,898 + 신규 87 · `mirror-generator` 255/197.6s) · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120=기준 · build `index-DEuNESwI.js` 302,842 B · 기존 브라우저 QA **674 재실행 PASS**(455+115+104) · 순수 125 · 가상 307 · 포커스 127 · 실제 rAF 343 · 미러 고급 옵션 125 · 환경·일시정지 경계 217 · 반격 소비 20(`QA_OTHER_BOSSES=gearknight,void,mirror`) · 반격 경계 5 · 반격 UI 캐시 40+34 · 음원 5 SHA 불변 · 공격·판정 0 · 기록·업적 0 · Glitch/Root 0 · DB 0 · **전체 역순 revert `1d2855d`·`0e8f593`·코드 5커밋 → `32a66ac`과 0줄**.
- **P3 배포**: `git push origin HEAD:main` **`32a66ac..1d2855d`**(20:50:13–20:50:15 KST) → Actions `Deploy to GitHub Pages` **run `52514399399` success**(created 20:50:17 · updated **20:51:30 KST**) → **Pages `index-C3pYXtoH.js` 427,364 B(`a9c35d4f…`) / Vercel `index-DEuNESwI.js` 302,842 B(`22aedd24…` = 로컬 env-less 빌드와 바이트 동일)** · 게시 시작 `2026.12.29 20:51 KST`.
- **P4 양쪽 라이브 스모크 100/100**(`scripts/beta650LiveQa.mjs` = 기존 89 계약 보존 + PC-07 신규 11항 90~100): **Pages 100/100 · Vercel 100/100 `ok:true`** · DB 쓰기 0(Pages GET 60 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 Pages 35장·Vercel 19장 → `docs/data/beta-650/live[/vercel]/`. 신규: 세 보스 옵션 선택·진입 / 첫 창 270·게이지 / 정상·완벽·미스 구분 / 54활성 틱 홀드·재개 / 중복·repeat 차단 / 다시 시작·단일 rAF·오디오 중복 0 / 일시정지·홀드 정지·탭/회전 보호 / 연습 선택 복귀·옵션 복원 / 모바일 320·390·키보드 포커스 / 기록·업적 오지급 0·공격 진행 0 / 미러 기존 반격 연습·고급 옵션 유지.
- **롤백 기준 `32a66ac`**(배포 직전 main) / Beta 6.4.7 `6c603ce` — `docs/RELEASE_PREP_BETA_6_5_0_20261229.md` §8: `git revert --no-commit 1d2855d 0e8f593 90869d8 39ab867 3799d6d b312228 0a035aa` → `git diff --cached 32a66ac -- src public package.json tests index.html` 0줄 → 일반 ff push.
- 미검증 유지: 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 실제 Supabase 쓰기 · 600초 단일 실제 rAF·10분 자연 생존 · Web Locks 미지원(`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING: MONITOR_NEXT_RELEASE` · 미러 밸런스 동결·BAL-06 성능 보류 · Glitch/Root 보류.

- **GPT 최종 검수 합격(2026-12-29 21:1x KST · 원문 `docs/data/beta-650/release/gpt_review_cmd055.txt`)**: `LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`CMD-20261225-055: COMPLETED` — Beta 6.5.0 `1d2855d` 배포 승인·롤백 필요성 없음 · Actions `52514399399`·`52516927369` success · Pages/Vercel 100/100 · 37스위트 15,985 · 게이트 33/33 · P0-A 키보드 포커스 `0e8f593` 승인 · P0-B 저사양 12회 집중 타이틀 −4.9%·연습 진입 +1.0%/+5.5ms(CMD-054 +33.5ms 재현 안 됨) · `PC-07 IMPLEMENTED_LIVE` · 반격 연습 키보드 포커스 결함 `FIXED_LIVE` · `LOWEND_PRACTICE_ENTRY_LATENCY_FOLLOWUP_PENDING → CLOSED_NOT_REPRODUCED` · `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING → MONITOR_NEXT_RELEASE` 유지 · 문서 정정 4건(§2-4 MirrorBattle 크기 동일·SHA 상이·정규화 바이트 동일, gzip 90,009 B / §5 Glitch 정적 스캔 hits=4=전부 주석·미출시 노출 0 / §7 Pages 1차 99/100 경위). **다음 작업 `CMD-20261225-056` 기록·업적 화면 사용성 감사 및 성장 확인 기능 통합 설계(기록만·착수 대기).**

## [2026-12-29] **Beta 6.4.7 라이브 배포** — 패턴 반복 연습 및 재도전 편의성 개선 (CMD-20261225-051 채택 후보 + CMD-20261225-052 최종 검증·자율 배포, 승찬님 `#8171`·`#8182`·`#8202`·`#8238`·`#8259`·`memory/AUTONOMY.md` 위임)

- `origin/main` `477e5e3` → **`6c603ce`** fast-forward 일반 push(force 0 · 태그 조작 0 · 18:08:45–18:08:47 KST). 커밋 구성: 후보 `61c5866`(CMD-050 QA 자산 IN_MAIN 등록부) · **`3f288fa`**(제품 코드·테스트·QA 스크립트 — PC-03·PC-04·보이드 압축 표시) · `58457aa`(CMD-051 GPT 검수 기록) + 릴리스 **`6c603ce`**(타이틀 `Beta 6.4.7` · 패치노트 최상단 `Beta 6.4.7` 「패턴 반복 연습 및 재도전 편의성 개선」·`편의성 개선`·`Sparkles`·`2026.12.29 18:08 KST`·확정 5항·기존 45항목 보존 **총 46항목** · 게임 로직 변경 0).
- **변경 내용**: ① 크로노·기어 나이트·보이드 패턴 연습에 **`패턴 다시`**(같은 보스·패턴·티어, HP 최대 5 복구·위치·무적 0·탄환/구조물/예고선·예약 타이머 초기화, 인트로 생략, rAF(gameKey) 재사용, 기록·업적 저장 0) + **`일시정지/재개`**(수동 일시정지는 회전 자동 재개 플래그 미사용 → 탭 가시성 회복·회전 복귀로 자동 재개 0) ② 4보스 연습 패배 후 **`같은 패턴 다시` / `패턴 선택으로` / `타이틀로`** 3버튼 + Enter=연습 같은 패턴 다시(비연습 결과 화면 불변) · `패턴 선택으로`는 보스·패턴·티어·미러 옵션 복원 + 직전 티어 `최근 선택` ③ 탭 전환과 모바일 회전이 겹칠 때 **숨김 상태에서 자동 재개 0**(4보스 공통) ④ 보이드 공간 압축 **`practiceTierApplies(void, compress)=false`** — 표시 `강화형 미적용(기본형과 동일)`·`차이가 없습니다` 통일(공격 수치·판정 0) ⑤ 기존 공격 패턴·난이도·판정·음원·저장 최고 기록 불변. 미러 `+1f`는 미러 전용 유지.
- **P0-A 기록 정합성**: CMD-050 `runlogs/*.log` 5개를 내용 그대로 **`.txt` 사본**으로 `docs/data/qa-assets-integration-cmd050/runlogs/`에 보존(원본 SHA-256·비밀값 0 → `provenance.json`) · CMD-050 보고서 경로 정정(원본 `.log` `LOCAL_ONLY`) · **보이드 `halfW` 정정**(CMD-051의 230.215px는 프레임 1399 shrink t=20 표본 · 실제 최소 반폭 **146.064px** = 240×(1−0.3914), 수축 종료 f=221·유지 f221–340 → `precheck/void-compress-halfw.json`) · 15,446+1+150=15,597 확인.
- **P0-B 미러 고급 옵션 브라우저 복원 125/125**(`precheck/mirror-advanced.json`): 2단계·4단계(강화)·무한 4·10사이클·반격 타이밍·최종 폭주 6종 — 모드 선택 → 연습 시작 → 연습 종료(QA 상태 주입 패배) → 패턴 선택으로 → summary `현재:`·aria-pressed 정확히 1개·최근 선택 티어 → 재시작 → 실제 program(stage·cycle·window·difficulty·delta·units) 일치. 중복 0·불일치 0·최근 티어 오류 0.
- **P0-C 일시정지·환경 경계 217/217**(`precheck/pause-boundary.json`): 연습 3보스 수동 정지→숨김/회전 유지 · 회전 정지→숨김 중 세로 복귀 재개 0 · 정상 회전 복귀 자동 재개 · 재시작 중 연속 클릭 20회+Enter 12회 → 단일 루프·AudioContext/BGM 추가 0 · 정지·재시작 중 타이틀 복귀 잔존 0 · **비연습 4보스×일반·불가능·무한 12세션** 재검증.
- **P1 성능**(`perf/` · `release/perf-summary.json`): Lowend 6회·Tablet 5회 교대. Tablet 전 항목 −8.5%~+0.1%·FPS 60·>50ms 0. Lowend 연습 진입 +0.7%·연습 전투 인트로 +2.9%·일반 전투 진입 0.0%·FPS Δ≤+0.6%·>50ms 6=6·레이아웃 11/11·**연습 시작 21.3ms·패턴 다시 지연 7.9ms(42표본)**. 저사양 타이틀 조작 가능 시각만 6회 +16.2%(+18.3ms·한 프레임 전후 — GPT 검수 정정)·집중 12회 +5.4%(+6.6ms)·18회 합산 +6.7%(120.5→128.6ms) — 분포 겹침·DCL/load 감소·JS +0.40%·CSS +2.18% → **중대 회귀 아님·채택 유지**(공개 리스크, GPT: 배포 유지·성능 회귀가 전혀 없다는 판정은 보류).
- **P2 최종 게이트 22/22**(`release/gate.json` · `gate/runlogs/`): 공식 **35스위트 15,597건 전부 rc=0**(릴리스 커밋 코드 · `mirror-generator` 255/193.6s) · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120=기준 · build `index-APvVfEN7.js` 301,695 B(+1,211 B +0.40%)·`PatchNotesModal-GBq_3lLG.js` 52,452 B · 기존 브라우저 QA **674 재실행 PASS**(455+115+104) · 미러 고급 옵션 복원 PASS · 4보스 공격·판정·난이도 비회귀(`src/game` 변경 `practiceUi.ts` 표시 함수만) · 연습 기록·업적 오지급 0 · 음원 5 SHA 불변 · Glitch/Root 0 · DB 0 · **전체 역순 revert `6c603ce`+`3f288fa` → `477e5e3`과 0줄**(QA_ONLY 자산·문서 보존).
- **P3 배포**: `git push origin HEAD:main` **`477e5e3..6c603ce`**(18:08:45–18:08:47 KST) → Actions `Deploy to GitHub Pages` **run `52488092778` success**(build·deploy success · 18:09:46 KST) → **Pages `index-ZWuOT9pj.js` 426,217 B(`0efc7ad7…`) / Vercel `index-APvVfEN7.js` 301,695 B(`2bea3329…` = 로컬 env-less 빌드와 바이트 동일)** · 게시 시작 `2026.12.29 18:08 KST`.
- **P4 양쪽 라이브 스모크 89/89**(`scripts/beta647LiveQa.mjs` = 기존 Beta 6.4.6 82 계약 보존 + 신규 7항 83~89): **Pages 89/89 · Vercel 89/89 `ok:true`** · DB 쓰기 0(Pages GET 44 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 Pages 30장·Vercel 19장 → `docs/data/beta-647/live[/vercel]/`. 신규: 4보스 연습 재시작 / 3보스 일시정지·재개 / 보이드 공간 압축 강화형 표시 일관성 / 모바일 320·390 제어 / 회전·탭 숨김 보호 / 연습 기록·미저장(실시간) / 미러 고급 옵션 복원(가상 rAF·상태 주입).
- **롤백 기준 `477e5e3`**(Beta 6.4.6 + CMD-050 QA_ONLY 자산) — `docs/RELEASE_PREP_BETA_6_4_7_20261229.md` §8: `git revert --no-commit 6c603ce 3f288fa` → 문서 충돌 HEAD 유지 → `git diff --cached 477e5e3 -- src public package.json tests index.html` 0줄 → 일반 ff push.
- **GPT 최종 배포 검수 합격(2026-12-29 KST · `docs/data/beta-647/release/gpt_review_cmd052.txt`)**: `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `CMD-20261225-052: COMPLETED` — Beta 6.4.7(`6c603ce`) 라이브 유지 승인 · 22/22 · 15,597/15,597 · Pages·Vercel 89/89 · 미러 고급 125/125 · 경계 217/217 · Actions `52488092778`·`52489234625` success 확인 · `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING → FIXED_LIVE` · 신규 `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING` = `OBSERVED_MINOR_REGRESSION — MONITOR_NEXT_RELEASE`(현행 유지·즉시 최적화 CMD 불필요·다음 제품 릴리스에서 교대 재측정) · CMD-050 로그 보존 `RESOLVED_QA_ONLY` · 롤백 절차 승인(`6c603ce`+`3f288fa` revert → `477e5e3` 비교) · 다음 작업 `CMD-20261225-053`(PC-07 반격 타이밍 전용 연습 타당성 검증) `QUEUED` 기록만(미착수).
- 미검증 유지: 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 실제 Supabase 쓰기 · 600초 단일 실제 rAF·10분 자연 생존 · Web Locks 미지원(`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · 미러 밸런스 동결·BAL-06 성능 보류 · Glitch/Root 보류.

## [2026-12-29] **Beta 6.4.6 라이브 배포** — 패턴 연습 화면 및 이용 편의성 개선 (CMD-20261225-048 채택 후보 + CMD-20261225-049 P0 보완·DEF-01 수정·자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임)

- `origin/main` `21c7c73` → **`b845b5e`** fast-forward 일반 push(force 0 · 태그 조작 0 · 15:59:31–15:59:34 KST). 커밋: CMD-048 채택 후보 cherry-pick `7561779`(PC-05)·`c25ba07`(PC-01)·`8e2f915`(PC-06)·`2617d43`(PC-02)·`0296b2b`(PC-08)·`8067ead`(테스트 533건·문서·원자료)·`b8af758`(GPT 검수 기록) — 각 원본과 diff 0줄 · **`2af30a0`** P0 문구 보완 · **`d61ba4b`** DEF-01 미러 선택값 경합 수정 · **`373ffd8`** DEF-01 영구 회귀 8,219건 · **`b845b5e`** 릴리스(타이틀 `Beta 6.4.6` · 패치노트 최상단 `Beta 6.4.6` 「패턴 연습 화면 및 이용 편의성 개선」·`편의성 개선`·`Sparkles`·`2026.12.29 15:48 KST`·확정 5항·기존 44항목 보존 **총 45항목**).
- **변경 내용**: ① 모바일 패턴 연습 선택 화면 개선(44px 터치·뒤로가기 1줄·스크롤 초기화·하단 sticky 시작 바·미러 옵션 13개 `<details>` 유지·포커스 가림 0·큰 글꼴) ② 4보스 16개 패턴 공격 특징·회피 안내(선택 패턴 1개만 표시) ③ 연습 중 헤더 `연습 · {패턴}` + 상태 바(현재 패턴·실제 적용 기본형/강화형·기록 미저장) ④ 기본형·강화형 실제 차이 안내(문구만 — 새 강화 공격 0 · 기어 강화형 투척 정정 “첫 투척 0.8초 후 교차 방향 1회 더, 3초 주기 반복” · 보이드 공통 강화 설정과 패턴별 실제 효과 구분) ⑤ 크로노 연습 버튼 `연습 시작` 통일 ⑥ **DEF-01** 미러 연습 모드 선택값 상호 배타 수정(단일 선택 상태 `nextMirrorPracticeSelection` · `aria-pressed` 단일 출처 `mirrorPracticeOptionPressed` · 방어적 우선순위 `mirrorPracticeKind` 보존). 공격 프로그램·판정·난이도·음원·저장 0줄.
- **P0 보완(`docs/data/beta-646/release/p0/selection-qa.json`)**: DEF-01 전이 쌍 169 전수·트리플 표본 60·시작→헤더/상태 바 8시나리오·보이드 4패턴 강화 안내 320/390/768 레이아웃 **612/0** · Node 영구 회귀 **8,219건** · 보고 수치 정정 `800조합`→**960조합** · 롤백 계약 정정.
- **P1 초기 로딩·접근성(`docs/data/beta-646/release/p1/`)**: Beta 6.4.5 vs Beta 6.4.6 같은 세션 5회 교대(Desktop·Mobile 4×·Lowend 6×·Tablet·LargeFont) — 초기 JS 288,995→300,484 B(+11,489 B · +3.98%) · 타이틀 조작 가능 Δ desktop +0.7%·mobile −2.0%·lowend −11.7%·tablet +6.6%(+2.7ms)·largefont −0.7% · 연습 진입 −9.7~−19.0% · 전투 진입 −4.9~+0.0% · FPS Δ 0.00% · 레이아웃 **54/54**. 5% 표시 2건(절대 +0.9ms·+2.7ms, 분포 겹침) 검토 → 중대 회귀 아님.
- **P2 최종 게이트(`docs/data/beta-646/release/gate.json`)**: **34스위트 15,446건 전부 rc=0**(기존 33스위트 7,227 + DEF-01 8,219 · pre·post 2회 · `mirror-generator` 255/255) · frame-pacer 64/64 · typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0) · 전체 121 problems 기준선 동일 · 엔진 digest **54/54** · 연습 세션 QA **752/0**(기록·업적 미저장·비연습 HUD 12) · build `index-CRBaFjHa.js` 300,484 B · 음원 5트랙 SHA 불변 · Glitch/Root 0 · DB 0 · **전체 역순 revert → `21c7c73`과 0줄**.
- **배포**: Actions `Deploy to GitHub Pages` **run `52468900402` success**(build 15:59:43–16:00:06 · deploy 16:00:13–**16:00:22 KST**) → **Pages** `index-nsATOgKH.js` 425,008 B(`0d51c32b…`) / **Vercel** `index-CRBaFjHa.js` 300,484 B(`c0e990a2…` — 로컬 env-less 빌드와 바이트 동일) · 게시 시작 `2026.12.29 15:48 KST`.
- **양쪽 라이브 스모크 82/82(`scripts/beta646LiveQa.mjs` = 기존 72 + 신규 10항 73~82)**: **Pages·Vercel 모두 `ok:true` 82/82** · DB 쓰기 0(Pages GET 20 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 Pages 24장·Vercel 19장 → `docs/data/beta-646/live[/vercel]/`. 신규: Beta 6.4.6 버전·패치노트 / 4보스 연습 선택 / 강화 안내 정정 / 16패턴 설명 / 미러 선택 경합 해소 / 4보스 연습 진입·상태 표시 / 연습 패배·재도전·타이틀 / 모바일 버튼·스크롤 / 기록·업적 미저장 / 일반 전투 비회귀.
- **롤백 기준 Beta 6.4.5 `44132bb` / 배포 직전 `origin/main` `21c7c73`** — `docs/RELEASE_PREP_BETA_6_4_6_20261229.md` §6: `git revert --no-commit b845b5e 373ffd8 d61ba4b 2af30a0 b8af758 8067ead 0296b2b 2617d43 8e2f915 c25ba07 7561779` 역순 → `src public package.json tests` `21c7c73`과 0줄 → 일반 ff push.
- 미검증 유지: 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 실제 Supabase 쓰기 · 600초 단일 연속·10분 자연 생존 · Web Locks 미지원 다중 탭(`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · 미러 난이도 `FROZEN_PENDING_USER_FEEDBACK` · Glitch/Root 보류.
- **GPT 최종 배포 검수 합격(2026-12-29 16:2x KST · `docs/data/beta-646/release/gpt_review_cmd049.txt`)**: `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` · Beta 6.4.6 정상 라이브 기준선 확정 · `DEF-01: CLOSED` · `PRACTICE_MIRROR_SELECTION_CONFLICT_FOLLOWUP_PENDING → FIXED_LIVE` · 신규 `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING`(CONFIRMED_FOLLOWUP, PC-03·04에서 검증). 다음 작업 `CMD-20261225-050`(승인된 QA 자산 선별 통합·QA_ONLY)은 기록만.

## [2026-12-29] **Beta 6.4.5 라이브 배포** — 반격 UI 캐시 관리 안정성 개선 (CMD-20261225-043 채택 + CMD-20261225-044 P0 재검증·자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임)

- `origin/main` `96f96d6` → **`44132bb`** fast-forward 일반 push(force 0 · 태그 삭제 0 · 12:21:16–12:21:19 KST). 커밋: **`7429c6a`**(제품 코드 독립 cherry-pick — `dd526b7`와 diff 0 · `src/game/counterTextSpriteCache.ts` 1파일 +12/−11) · **`e328789`**(회귀 테스트 34건·`package.json` 체인 — `e1daf7f`와 diff 0) · `b62068b`·`351fa81`(CMD-043 문서·원자료·GPT 검수 원문 보존) · **`44132bb`**(릴리스: 타이틀 `Beta 6.4.5` · 패치노트 최상단 4항·`안정성`·`ShieldCheck`·`2026.12.29 12:17 KST` · 기존 43항목 보존 **총 44항목**).
- **변경 내용**: `removeStoredEntry(cache, key)` 헬퍼 — 실제 캐시에서 제거된 항목의 바이트만 차감(`store()` LRU 퇴출 · `drawImage` 예외 catch · `setMaxEntries` · `setMaxBytes` 4곳). 캐시에 저장하지 않은(과대 스프라이트) 이미지의 그리기 실패가 기존 캐시 바이트 계수를 음수로 만들어 상한 검사를 무력화하던 문제를 수정(`Math.max(0, bytes)` 미사용 · 상한 8개·512 KiB·실패 키 32·항목 보존·일시적 변환 계약 불변 · 전투 로직·판정·음원·저장 0줄).
- **P0-A 무결성 재확인(`docs/data/beta-645/release/p0/`)**: R1 빈 캐시 과대 실패 −16,192→**0 B** · R2 기존 16,192 B 보존 · R5 상한 위반(−1,664)→**16,192 B 준수** · 기타 경계 6항 pre==post · 영구 회귀 **34/34** · 혼합 **20,000회** 음수 4,416→**0**·불일치 5,906→**0** · 복사 실패 주입 **3,145 = 3,089(과대 733 + 저장 2,356) + 56**(failedKeys 기등록으로 drawImage 미시도).
- **P0-B 정상 경로 성능 재확인(저사양 크로노 우선 · Desktop·Mobile 4× 5회 · Lowend 6× 6회 교대)**: 정상 FPS Δ Desktop **0.00%** · Mobile **0.00%** · Lowend chrono **−0.42%**(59.75→59.50)·gearknight +0.41% → 최대 하락 **−0.42%(<5%)** · p95 16.7~16.8ms · **>50ms 증가 0** · Lowend chrono p99 25.1→33.3(단일 프레임, over33Total 11→7·over50Total 2→0) · 반격 UI ms/f 0.058→0.067 · **지속 폴백 0** · 첫 복구 32표본 >33ms 0·>50ms 0(최대 13.5ms).
- **P0-C 롤백 검증**: 제품 코드 단독 revert → `counterTextSpriteCache.ts` `96f96d6`과 **바이트 동일**(`d11d9f8f…`, 신규 테스트 rc=1 음수 420·불일치 563·위반 983) · 전체 revert(`44132bb`→`e328789`→`7429c6a` 역순) → `src`·`tests`·`package.json`·`public` `96f96d6`과 **0줄 차이**.
- **최종 게이트 20항(`docs/data/beta-645/release/gate.json`)**: typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0 · 전체 121 problems = 기준선 120 + CMD-043 채택 테스트 unused const 1, src 밖) · **32스위트 6,694건**(6,660+34 · `mirror-generator` 255/255) · frame-pacer 64/64 · 경계 36/36 · 캐시 19/19 · 호출자 5/5 · CMD-040 40/40 · 고립 63/63 · 실제 컴포넌트 219/219(digest 19/19 · PNG 123/123 diff 0) · 기어 12/12 · 래스터 19/19 · G1 SFX 278/278 · 저장 안내 64/64 · env-less build `index-CdMpLPqR.js` **288,995 B(±0)**·`PatchNotesModal-mPyZBy73.js` 50,815 B(+590) · 음원 5트랙 SHA 불변 · Glitch/Root 0 · DB 0 · 롤백 확인.
- **배포**: Actions `Deploy to GitHub Pages` run **`52440265034` success**(build 12:21:28–12:21:55 · deploy 12:22:02–**12:22:12 KST**) → Pages `index-C6s_3Dhl.js` 413,524 B(`10b90b8e…`·`PatchNotesModal-BtOIJRDE.js` 50,815 B) / Vercel `index-CdMpLPqR.js` 288,995 B(`9f31a177…` — 로컬 env-less 빌드와 바이트 동일·`PatchNotesModal-mPyZBy73.js` 동일).
- **양쪽 라이브 스모크 72/72(`scripts/beta645LiveQa.mjs` = 기존 67 + B4a 5항 68~72)**: **Pages·Vercel 모두 `ok:true` 72/72** · DB 쓰기 0(Pages GET 7 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 19장 ×양쪽. B4a 68~71 은 배포 청크(`RotateNotice-*.js`)에서 추출한 캐시 모듈을 격리 페이지에서 실 Canvas·강제 `drawImage` 실패로 `stats.bytes` 무결성 검증(음수 0·기존 보존·정확 제거·실패 후 저장/퇴출/상한), 72 는 주입 없는 실제 앱에서 정상 반격 UI·재도전·재입장·복구 확인.
- **롤백 기준 Beta 6.4.4 `5b5ce6a` / 배포 직전 `origin/main` `96f96d6`** — `docs/RELEASE_PREP_BETA_6_4_5_20261229.md` §6: `git revert --no-commit 44132bb e328789 7429c6a` 역순(제품 코드만 되돌리면 신규 테스트 실패) → 일반 fast-forward push. 문서·증거·사용자 저장 데이터 보존.
- 미검증 유지: 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 실제 Supabase 쓰기 · 600초 단일 연속·10분 단일 자연 생존 · Web Locks 미지원 다중 탭 유실(`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · 미러 난이도 `FROZEN_PENDING_USER_FEEDBACK` · Glitch/Root 보류.

- **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-29 KST · 원문 `docs/data/beta-645/release/gpt_review_cmd044.txt`) — Beta 6.4.5 `44132bb` 정상 운영 버전 승인 · 20/20 · 6,694/6,694 · Pages·Vercel **72/72 ×양쪽(144/144)** · 롤백 필요 NO · `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING → FIXED_LIVE` · 주입 분류 `RESOLVED — 3145 = 3089 + 56` · 신규 추적 `COUNTER_CACHE_TEST_UNUSED_CONST_FOLLOWUP_PENDING`(QA_MAINTENANCE·LOW·RELEASE_BLOCKER NO · 전체 ESLint 121건 중 신규 테스트 `OVERSIZED_BYTES` 1건) · 다음 작업 `CMD-20261225-045` 장시간 QA 하네스 계측 메모리·통계 정확성 개선(QA_ONLY · 기록만·미착수).

## [2026-12-29] **Beta 6.4.4 라이브 배포** — 반격 UI 렌더링 안정성 개선 (CMD-20261225-040 후보 A + CMD-20261225-041 P0 경계 검증·자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임)

- `origin/main` `2950c36` → **`5b5ce6a`** fast-forward 일반 push(force 0 · 태그 삭제 0 · 09:42:58–09:43:00 KST). 커밋: **`789d57e`**(후보 A 제품 코드 독립 cherry-pick — `f4133f2`와 diff 0 · `src/game/counterTextSpriteCache.ts` 1파일 +61/−31) · **`7980fd2`**(영구 회귀 40건·QA 하네스 6종·`package.json` 테스트 스크립트/체인 — `e8817b9`와 diff 0) · **릴리스 `5b5ce6a`**(타이틀 `Beta 6.4.3`→**`Beta 6.4.4`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.4.4`** 「반격 UI 렌더링 안정성 개선」 GPT 확정 4항 · 태그 `안정성` · 아이콘 `ShieldCheck` · 날짜 **`2026.12.29 09:42 KST`** · 기존 42항목 보존 **총 43항목**). CMD-040 보고서·원자료·GPT 검수 문서(`docs/COUNTER_UI_TRANSFORM_CACHE_FIX_CMD040_20261229.md`·`docs/data/counter-ui-transform-fix-cmd040/`)도 `fa149f5`에서 보존.
- **변경 내용(소스 `src/game/counterTextSpriteCache.ts` 1파일만 · 후보 A)**: `transformState()` **`identity / transformed / unavailable`** 3상태 구분 — `transformed`(화면 흔들림 translate 등 비항등 변환)는 **현재 프레임만** 벡터 fillText 폴백·**실패 키 미등록**·오프스크린 생성 시도 0, `unavailable`(`getTransform` 예외)·실제 생성/복사 실패는 기존 실패 키 계약 유지(재시도 0·실패 키 상한 32) · 기존 캐시 항목은 흔들림 중 보존·복귀 후 같은 스프라이트 재사용 · `transientFallbacks` 통계 추가. `counter.ts` 렌더 구조·반격 게이지·완벽 판정·270f/300f 계약·4보스 컴포넌트·공격/판정/난이도·기록/업적/저장·음원 0줄.
- **P0 배포 직전 경계 검증 3항(`docs/RELEASE_PREP_BETA_6_4_4_20261229.md` §1 · `docs/data/beta-644/release/p0/`)**: ① **정상 경로 직접 성능 F_normal vs A_normal**(Desktop 1280×800 · Mobile 390×844 CPU 4× · Lowend 320×568 CPU 6× × 5장면(4보스 반격 창·최초 피격+두 번째 창) × 5회 교대): FPS 변화 **−0.83%~+2.56%(정상 경로 반복 하락 5% 미만)** · p95 프레임 간격 악화 0(16.7~16.8ms) · >50ms 프레임 증가 0 · steps/s 동일 · A_normal 지속 폴백 0 · A_recovered 첫 복구 프레임 90회 중 >33ms **0**·>50ms **0**(최대 17.3ms) ② **실패 키·메모리 상한 경계 재확인**(F `2950c36` vs A 동일 입력 7항 전부 동일): 실제 실패 키 재시도 제한 유지 · 실패 키 상한 32 경계(1·32 등록/33·40 미등록) 동작 동일 · 적중 중 `getTransform` 예외 시 기존 캐시 보존·복구 후 재사용 · 저장 스프라이트 `drawImage` 예외 bytes 0 · 실제 실패 키 후속 흔들림 삭제 0 · **기존 기준선 경계 1건**(B4a: maxBytes 초과 미저장 스프라이트 `drawImage` 예외 시 `stats.bytes` 음수 — F·A 동일, 신규 회귀 아님·범위 밖 수정 금지 별도 보고) ③ **독립 롤백 검증**: 제품 코드 커밋 `789d57e`만 revert → `counterTextSpriteCache.ts` **`2950c36`과 바이트 동일**(SHA-256 `3080f439…`) · 릴리스+테스트+제품 역순 revert → `src`·`tests`·`package.json`·`public` `2950c36`과 0줄 차이(체인 30 복귀).
- **최종 게이트 20항(`docs/data/beta-644/release/gate.json`)**: typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0) · 전체 120 problems 기준선 동일 · **31스위트 6,660건**(기존 30스위트 6,620 + CMD-040 40) · frame-pacer 64/64 · 반격 UI 경계 36/36 · 캐시 19/19 · 호출자 5/5 · 게임 상태 동등성 **19/19 digest·218/218** · 기어 캐시 계약 12/12 · 래스터 경계 19/19 · 미러 G1 **278/278** 정시 · 저장 안내 64/64 · env-less build `index-DB5VdAhq.js` **288,995 B(±0 B)** · `RotateNotice-C0WZoRST.js` 26,404 B(+484 B) · `PatchNotesModal-Bcm6kojx.js` 50,225 B(+586 B) · 음원 5트랙 SHA 불변 · Glitch 0 · DB 0.
- **배포**: Actions `Deploy to GitHub Pages` run **`52419151057` success**(created 09:43:02 · build 09:43:09–09:43:29 · deploy 09:43:37–**09:43:47 KST**) → Pages `index-CMPwZdDt.js` 413,524 B(`6d43596f…`·`PatchNotesModal-CBlJV6_y.js` 50,225 B) / Vercel `index-DB5VdAhq.js` 288,995 B(로컬 env-less 빌드와 SHA-256 `271dd505…` **바이트 동일**·`PatchNotesModal-Bcm6kojx.js` 50,225 B `56a5ab46…` 동일) · 게시 시작 시각 `2026.12.29 09:42 KST`.
- **양쪽 라이브 스모크 67/67(`scripts/beta644LiveQa.mjs` = 기존 59 + 반격 UI 라벨 캐시 8종)**: **Pages·Vercel 모두 `ok:true` 67/67** · DB 쓰기 0(Pages GET 7 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 각 18장 → `docs/data/beta-644/live[/vercel]/`: 타이틀 `Beta 6.4.4` · 패치노트 4항·43항목·`2026.12.29 09:42 KST`·기존 42 보존 · 검격 표시 회귀 6종 유지 · **추가 8종(가상 rAF·강제 반격 창)**: 60 정상 반격 창 캐시 생성(생성 2·drawImage 1)·19프레임 재사용(fillText 0) / 61 최초 1f 흔들림 → 복귀 빌드·재사용 / 62 최초 5f 흔들림 → 복귀 / 63 기존 캐시 흔들림 중 보존·재빌드 0 / 64 일반(`반격 타이밍` 폭 94)↔완벽(`지금이다!` 폭 83) 전환 16프레임 전부 스프라이트 / 65 패배→`다시 도전`·`타이틀로` 재입장 후 지속 폴백 0 / 66 모바일 320/390 복구·넘침 0 / 67 `getContext` null 1회 주입 → 항등 fillText 폴백·재시도 0·예외 0.
- **롤백 기준 Beta 6.4.3 `c8e4cc4` / 배포 직전 `origin/main` `2950c36`** — `docs/RELEASE_PREP_BETA_6_4_4_20261229.md` §6: `git revert --no-commit 5b5ce6a 7980fd2 789d57e` 역순(제품 코드만 되돌리면 회귀 테스트가 `transientFallbacks`를 기대해 실패 — 제품 코드·테스트·package.json 체인 함께 revert) → `git diff --cached 2950c36 -- src public package.json tests` 0줄 확인 → 일반 ff push.
- 미검증 유지: 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 실제 Supabase 쓰기 · 10분 단일 자연 생존 · Web Locks 미지원 다중 탭 유실(`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · 혼합 버전 경합.

## [2026-12-28] **Beta 6.4.3 라이브 배포** — 크로노 검격 위험 범위 표시 개선 (CMD-20261225-031 후보 B + CMD-20261225-032 P0 검증·자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임)

- `origin/main` `152c6c6` → **`c8e4cc4`** fast-forward 일반 push(force 0 · 태그 삭제 0 · 16:47:10–16:47:12 KST). 커밋: **`fb214bf`**(후보 B 독립 커밋 — `152c6c6` 직접 분기 · `5854e09` 최종 `render.ts`와 바이트 동일 · 후보 A `ef22345` 이력 미포함) · `074523f`(CMD-030·031 문서·원자료) · **릴리스 `c8e4cc4`**(타이틀 `Beta 6.4.2`→**`Beta 6.4.3`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.4.3`** 「크로노 검격 위험 범위 표시 개선」 GPT 확정 4항 · 태그 `시인성 개선` · 아이콘 `Sparkles` · 날짜 **`2026.12.28 16:35 KST`** · 기존 41항목 보존 **총 42항목**).
- **변경 내용(소스 `src/game/render.ts drawBlades()` 경고 분기 +36 −1만)**: 기존 **26px 중심 띠**(alpha 0.5·`#fbbf24`) 유지 + 양쪽 **±6px(±13~±19px) 저강도 여유 띠**(alpha 0.18) + **±19px 경계선**(1px·alpha 0.6·`#fde68a`) — 렌더링 전용 `BLADE_HIT_MARGIN = 6` · **`l.width`(26) 불변 · `BossBattle.tsx` 충돌 판정 0줄 · 엄격 미만 `<` · 피해량·공격 타이밍·난이도·탄환·다른 3보스·저장·음원 0줄**. 영구 회귀 `tests/chronoBladeVisibilityCmd031.test.ts` **277건**(`npm run test:chrono-blade-cmd031`).
- **P0 배포 직전 게이트 3항(`docs/RELEASE_PREP_BETA_6_4_3_20261228.md` §1 · `docs/data/beta-643/release/p0/`)**: ① **실제 rAF 성능**(Desktop 1280×800 · Mobile 390×844 CPU 4× · Lowend 320×568 CPU 6× × 연습 기본형/강화형/불능 폭주 검격 밀집 × 5회 중앙값): FPS 중앙값 변화 −2.45%~+1.97%(전부 5% 미만) · p95 악화 0(전부 16.7~33.4ms 동일) · 50ms 초과 0 · lowend practice-basic −2.45%는 반복 재측정 **+1.23%**로 변동 확인 ② **복수 검격·시각 경계**: 동일 tick 19시나리오 **79캡처** 상태 79/79·digest 19/19 일치 · ±19px+AA 마스크 밖 픽셀 변화 **0** · 미발사 경고 없는 캡처 픽셀 변화 0 · 다른 3보스 0 · stability 14f 고정(점멸 없음) · 여유/경계 휘도 < 중심 띠 · 모바일 320/390 넘침 0 · 18.99px 피격/19px 판정 밖 · 발사 1f·잔광 14f ③ **롤백 검증**: 임시 worktree에서 단일 `fb214bf` revert → `src/game/render.ts` **`152c6c6`과 바이트 동일**(26px 복귀) · 비문서 diff 0줄.
- **최종 게이트 16항(`docs/data/beta-643/release/gate.json`)**: typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0) · 전체 120 problems 기준선 동일 · **30스위트 6,620건**(기존 29스위트 6,343 + 신규 277) · frame-pacer 64/64 · 상태 동등성 19/19·79/79 · 4보스 교차 · G1 **278/278** 정시 · 저장 안내 QA 64/64 · UI 조건 10/10 · env-less build `index-K6FjVhk-.js` **288,995 B**(Beta 6.4.2와 ±0 B · `BossBattle-192g22uO.js` 35,766 B = 후보 빌드와 바이트 동일) · 음원 5트랙 SHA 불변 · DB 0 · Glitch 0.
- **배포**: Actions `Deploy to GitHub Pages` run **`52250770064` success**(created 16:47:14 · build 16:47:22–16:47:50 · deploy 16:47:58–**16:48:07 KST**) → Pages `index-BbSduEOx.js` 413,524 B(Supabase env 빌드) / Vercel `index-K6FjVhk-.js` 288,995 B(로컬 env-less 빌드와 SHA-256 `2ee75cf3…` 바이트 동일) · 게시 시작 시각 `2026.12.28 16:35 KST`.
- **양쪽 라이브 스모크 59/59(`scripts/beta643LiveQa.mjs` = 기존 53 + 검격 표시 6종)**: **Pages·Vercel 모두 `ok:true` 59/59** · DB 쓰기 0(Pages GET 7 읽기만 / Vercel 0) · 오류 0 · 실패 요청 0 · 스크린숏 각 14장 → `docs/data/beta-643/live[/vercel]/`: 타이틀 `Beta 6.4.3` · 패치노트 4항·42항목·`2026.12.28 16:35 KST`·기존 41 보존 · 청크 0→1→1 · 정상 지원 불필요 안내 0 · 미지원 안내·연습 미표시·320/390 넘침 0 · 락 거부/타임아웃 무락 쓰기 0 · 손상 백업·상위 스키마 읽기 전용 · 히든 1/4 · 4보스 진입·BGM·`mirror.mp3` 59.35초 · **검격 26px 중심 띠+여유 띠+±19px 경계선(픽셀 실측)** · 4방향 정합성 · 발사 1f·잔광 14f·18.99px 피격/19px 판정 밖 · 모바일 320/390 경계·넘침 0 · 일반/연습/불능 폭주 대표 장면 · 반격·기록 저장 비회귀.
- **롤백 기준 Beta 6.4.2 `7198bc0` / 배포 직전 `origin/main` `152c6c6`** — `docs/RELEASE_PREP_BETA_6_4_3_20261228.md` §6: 후보 B 독립 커밋 `fb214bf` + 릴리스 `c8e4cc4`만 역순 revert(후보 A 이력 없음 → 역순 A 처리 불필요) · `git diff --cached 152c6c6 -- src public package.json tests` 0줄 확인 · 문서·원자료·저장 데이터 보존 · 부분 롤백 시 `package.json` 전체 복원 금지(`test:chrono-blade-cmd031` 항목만 수동 제거).
- 미검증 유지: 사람 직접 플레이·청취 · 실기기 · Firefox/WebKit · HW GPU · 120/144Hz · 광과민/실가독성 보증 아님 · 실제 Supabase 쓰기 · 10분 단일 자연 생존 · Web Locks 미지원 다중 탭 유실(기술적 미해결 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · 혼합 버전 경합.
- **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28 17:16 KST · 35s 처리 · 원문 `docs/data/beta-643/release/gpt_review_cmd032.txt`) — Beta 6.4.3 최종 검수 합격 · P0~P5 전 항목 PASS · 최종 배포 게이트 **16/16** · 6,620건 · Pages 59/59 · Vercel 59/59 · 79/79 · 충돌 판정 0줄 · **`RELEASE_COMMIT: c8e4cc4` · `ACCEPTED_CODE: fb214bf` · `ROLLBACK_REQUIRED: NO`** · **`BAL-01: FIXED_LIVE`**(검격 위험 범위 시각화 개선의 라이브 정상 반영 의미로 한정 — 전체 크로노 난이도·사람 시각 안전성 검증 완료 아님) · 문서 보완: 라이브 실측 `R+148` 등은 적색 채널 변화량(전체 휘도·광과민 안전성 지표 혼용 금지) · 롤백 구분(검격 표시 코드만=`fb214bf` / Beta 6.4.2 전체 복원=`c8e4cc4`→`fb214bf` · 역사 문서·검증 증거·사용자 저장 데이터 보존) · P0-C `release worktree HEAD`는 버전 커밋 적용 전 후보 HEAD 기준 · **다음 작업 `CMD-20261225-033` — 4보스 브라우저 호환성·모바일 환경·장시간 안정성 확대 QA**(로컬 QA 승인 · 제품 코드 변경 금지 · 배포 금지 · 기준 Beta 6.4.3 `c8e4cc4` · worktree `/workspace/BBS_cross_platform_qa_cmd033` · 브랜치 `tmp/cross-platform-qa-cmd033` · `docs/CROSS_PLATFORM_LONG_RUN_QA_CMD033_20261228.md`·`docs/data/cross-platform-qa-cmd033/`) — **이번 사이클은 기록만, 착수 안 함.**

## [2026-12-28] **Beta 6.4.2 라이브 배포** — 기록 및 업적 저장 안내 개선 (CMD-20261225-028 후보 + CMD-20261225-029 P0 경계·자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임)

- `origin/main` `7dc8b22` → **`7198bc0`** fast-forward 일반 push(force 0 · 태그 삭제 0 · 14:11:33~14:11:36 KST). 커밋: `ca40ece`·`0811c04`·`b0c46e0`(CMD-028 후보) · **`561a6de`**(CMD-029 P0 환경 판별 getter 예외 경계) · **릴리스 `7198bc0`**(타이틀 `Beta 6.4.1`→**`Beta 6.4.2`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.4.2`** 「기록 및 업적 저장 안내 개선」 GPT 확정 4항 · 태그 `안정성` · 아이콘 `ShieldCheck` · 날짜 **`2026.12.28 14:00 KST`** `#8259` 형식 · 기존 40항목 소급 0 → **총 41항목**).
- **변경 내용(소스 14파일 · `src/game/`·`public/` 0줄)**: ① **공용 저장 잠금 환경 판별**(`src/lib/storageLockEnvironment.ts` — `bestRecords.ts`·`achievements.ts` 중복 판별 902자 단일화 · `available`/`unsupported`/`unclear` · 부작용 0) ② **CPD-029 P0 경계 수정** — `navigator` 접근 예외 `unsupported`→`unclear`(fail-closed)·`navigator.locks.request` 속성 getter 예외 전파 0·`unclear` ③ **공용 안내 컴포넌트**(`StorageLimitNotice` · `role="note"` · 정상 지원·불명확 환경 미표시 · 명확한 미지원 환경만 다중 탭 감지 여부와 무관하게 한계 안내) — 타이틀 기록 영역 + 4보스 결과 화면 동일 정책(연습·TEST 제외) ④ 기존 저장 방식·상태 안내·손상 백업·업적 병합·읽기 경로 백업 락 보호 **변경 0**.
- **P0 환경 판별 getter 예외 경계(`docs/RELEASE_PREP_BETA_6_4_2_20261228.md` §1 · `docs/data/beta-642/release/p0-lock-boundary.json`)**: 수정 전 `b0c46e0`에서 `navigator.locks.request` getter 예외 전파(`SecurityError: request getter`)·`navigator` 접근 예외 `unsupported` 오판(무락 쓰기 허용) 재현 → 공용 판별 함수만 최소 수정(`561a6de`) → **`tests/storageLockBoundaryCmd029.test.ts` 40건**(Node + react-dom/server UI 렌더 5검사: 예외 전파 0·불명확 분류·무락 쓰기 0·흰 화면 0·Node navigator 부재 기존 폴백 계약 유지).
- **최종 게이트(`docs/data/beta-642/release/gate.json`)**: typecheck 0 · eslint `src` 0 errors(기존 warning 1·신규 0)·전체 120 problems 기준선 동일 · **29스위트 6,343건**(기존 28스위트 6,303 + P0 신규 40) · frame-pacer 64/64 · 저장 안내 브라우저 QA 64/64 · 기록 Web Locks 197·백업 41·업적 121·경계 41 유지 · G1 278/278 정시 · env-less build `index-BCrRUHSN.js` **288,995 B**(Beta 6.4.1 288,566 B 대비 +429 B·+0.149%) · 타이틀 최초 조작 60ms/모바일 4x 230ms · 음원 5트랙 SHA 불변 · DB 요청·쓰기 0 · dist glitch 0.
- **배포**: Actions `Deploy to GitHub Pages` run **`52229613804` success**(created 14:11:38 · build 14:11:46–14:12:14 · deploy 14:12:22–**14:12:33 KST**) → Pages `index-BPgrgHjZ.js` 413,524 B(Supabase env 빌드) / Vercel `index-BCrRUHSN.js` 288,995 B(로컬 env-less 빌드와 SHA-256 `b9abd258…` 바이트 동일) · 게시 시작 시각 `2026.12.28 14:00 KST`.
- **양쪽 라이브 스모크 15항(`scripts/beta642LiveQa.mjs`)**: **Pages·Vercel 모두 `ok:true` 53/53** · DB 쓰기 0(Pages GET 7 읽기만 / Vercel 0) · 콘솔·페이지 오류 0 · 실패 요청 0 · 스크린숏 각 9장 → `docs/data/beta-642/live[/vercel]/`: 타이틀 `Beta 6.4.2` · 패치노트 최상단 `2026.12.28 14:00 KST`·확정 4항·총 41항목·기존 40 보존 · 청크 0→1→재열기 1 · 정상 지원 불필요 안내 0 · 미지원 타이틀/4보스 결과 안내·연습 미표시·320/390 넘침 0·버튼 접근성 · 락 거부/타임아웃 무락 쓰기 0·보류 안내 · 손상 백업·상위 스키마 읽기 전용 · 히든 업적 1/4만 노출 · 4보스 전투 진입·BGM·`mirror.mp3` 59.35초·5트랙 정상 · Glitch 0.
- **롤백 기준 Beta 6.4.1 `de66fec` / 배포 직전 `origin/main` `7dc8b22`** — `docs/RELEASE_PREP_BETA_6_4_2_20261228.md` §6(부분 롤백 시 `package.json` 전체 복원 금지 · 이번 CMD `test:storage-lock-boundary-cmd029` 항목만 수동 제거). 미해결 유지: Web Locks 미지원 다중 탭 유실(기술적 미해결 — 안내 완화 · **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING` 확정**(GPT 최종 검수 합격)) · 사람 직접 플레이·청취·실기기·Firefox/WebKit·HW GPU·120/144Hz·실제 Supabase 쓰기·혼합 버전 경합.

- **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28 14:3x KST · 41s 처리 · `docs/data/beta-642/release/gpt_review_cmd029.txt`) — Beta 6.4.2 최종 검수 합격 · P0 `561a6de` 승인 · 양쪽 라이브 53/53×2·게이트 16항·29스위트 6,343건 확인 · 추가 재배포·롤백 불필요. 문서 표현 정정 반영(무락 쓰기 0=기록·업적 실제 데이터 키 기준(가용성 프로브 제외) · TEST 모드 미표시는 소스 조건부 렌더링 확인만 · 롤백 시 이후 업데이트 보존·Beta 6.4.1 롤백 시 P0 환경 판별 예외 보호도 제거 명시). 추적 `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` → **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`** 확정(기술적 미해결 유지·`FIXED_LIVE` 금지). **다음 작업 `CMD-20261225-030`**(기존 4보스 난이도·게임성 종합 비교 — `READY_FOR_NEXT_CYCLE`·분석·설계 전용·배포 금지·worktree `/workspace/BBS_boss_balance_review_cmd030`·브랜치 `tmp/boss-balance-review-cmd030`) — 기록·보고만, 착수 안 함. 원문 요약 `docs/GPT_TO_PICKLE.md` 하단.

## [2026-12-28] **Beta 6.4.1 라이브 배포** — 전투 효과음 및 기록·업적 저장 안정성 개선 (CMD-024 A·B + CMD-025 A·B + CMD-026 P0 통합 · CMD-20261225-026 자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임)

- `origin/main` `3e743f0` → **`de66fec`** fast-forward 일반 push(force 0 · 태그 삭제 0 · 12:17:07 KST). 커밋: `7c48dd0`·`09345b6`(CMD-024) · `da8dcfb`·`67f86e7`(CMD-025) · `80ecf77`(CMD-026 P0 읽기 백업 락 보호·저장 전 한계 안내) · `a59c37c`·`08535c3`(회귀·하네스·원자료) · **릴리스 `de66fec`**(타이틀 `Beta 6.4.0`→**`Beta 6.4.1`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.4.1`** 「전투 효과음 및 기록·업적 저장 안정성 개선」 GPT 확정 5항 · 태그 `버그 수정` · 아이콘 `Wrench` · 날짜 **`2026.12.28 12:04 KST`** `#8259` 형식 · 기존 39항목 소급 0 → **총 40항목**).
- **변경 내용(소스 8파일 · `src/game/`·`public/` 0줄)**: ① **미러 G1 SFX 정시**(`MirrorBattle.tsx` — 활성 시작 프레임에 발사음 1회, G1 278/278 정시·지연 202→0, V1/C1/M1 계약 유지) ② **업적 다중 탭 저장 직렬화**(`achievements.ts` — 업적 전용 Web Lock `clocktower.achievements.v1` 배타 락·타임아웃 1000ms fail-closed·기록 락과 비중첩·락 안 최신 원문 재읽기→ID별 병합·`firstUnlockedAt` 보존·보류 큐·유한 backoff·`saveState(saved|pending|memory)`·`subscribeAchievements`) ③ **백업 가치 판정 보수화**(`deepContains` — 수치가 좋아졌다는 이유만으로 이전 백업 교체 금지, 미지원 필드·최초 시각·최상위 정보·상위 스키마·손상·중복 소실 시 기존 백업 유지, `bestRecords.ts`·`achievements.ts` 동일) ④ **CMD-026 P0 읽기 경로 백업 락 보호** — `loadAchievements`·`loadBestRecords` 동기 반환 유지 + 백업 보존 쓰기를 같은 배타 락 안 비동기 작업으로 이동(락 안 최신 원문·기존 백업 재확인·무락 쓰기 0·반복 조회 락 요청 0·백업 확보 전 `확인 중` 안내 후 정확한 최종 안내) ⑤ **저장 상태 UI·탭 종료 한계 안내**(`BossBattle`·`VoidBattle`·`GearKnightBattle`·`TitleScreen` — 결과/타이틀 저장 상태 한 줄 + `achievementSaveLimitHint`「탭을 닫기 전에 저장이 완료되어야 합니다…」/「이 탭을 닫으면…」, 구독 중복 0).
- **P0 배리어 경계 검증(`docs/RELEASE_PREP_BETA_6_4_1_20261228.md` §1 · 원자료 `docs/data/beta-641/release/{p0-backup-boundary,p0-backup-browser,ui-conditions}.json`)**: 수정 전 `dc7b965`는 `MockStorage.getItem` 배리어로 의도 재현한 경쟁 순서에서 가치 있는 백업(raw Z) 유실 재현(업적·기록) → 수정 후 락 게이트 재현으로 **백업 유실 0·무락 백업 쓰기 0·요청 폭주 0**: Node 32/32(필수 8항+기록 대칭) · 실브라우저 4페이지 동시 조회 5라운드 백업 쓰기 총 1회·무락 0·11/11 · UI/구독 10/10(조건 2① 한계 안내 4모드·조건 2② 구독자 최대 1·4보스 재입장 8/8·타이틀 조작 가능 58ms/모바일 259ms·정상 로드 락 요청 0).
- **영구 회귀(`tests/beta641BackupBoundary.test.ts` 41건 · `npm test` 체인 포함)**: 필수 8항·기록 대칭·레거시 폴백·한계 안내·구독 계약. 기존 CMD-024 41·CMD-025 121건 삭제·완화 0(비동기 백업 완료 대기만 추가).
- **최종 게이트 17항(`docs/data/beta-641/release/gate.json`)**: typecheck 0 · eslint 0 errors(기존 warning 1) · **27/27 스위트 6,253건**(기존 26스위트 6,212+신규 41) · frame-pacer 64/64 · **G1 278/278 정시** · 업적 4페이지 다중 탭 `allPass`(A1~A8·B1·B2) · p2-ui `allPass` · env-less build `index-BTZ5q8md.js` **288,566 B**(CMD-025 283,513 +5,053 B·+1.78%) · 음원 5트랙 SHA public=dist 불변 · `src/game`·`public` 0줄 · dist glitch 0 · 운영 DB 요청·쓰기 0.
- **배포**: Actions `Deploy to GitHub Pages` run **`52215706514` success**(created 12:17:12 · build 12:17:18–12:17:42 · deploy 12:17:57–12:18:08 · completed **12:18:08 KST**) → Pages `index-zEIHEk1p.js` 413,095 B(Supabase env 빌드 · Beta 6.4.1) / Vercel `index-BTZ5q8md.js` 288,566 B(로컬 env-less 빌드와 SHA-256 `e75047b2…` 바이트 동일) · `MirrorBattle` Vercel=로컬 동일·Pages는 index 해시 참조만 달라 정규화 바이트 동일.
- **양쪽 라이브 스모크**(실시간 `scripts/beta641LiveQa.mjs` **Pages·Vercel 모두 `ok:true` 41/41** · DB 쓰기 0·GET 8/0·오류 0·스크린숏 각 8장 → `docs/data/beta-641/live[/vercel]/live-qa.json` · 가상 rAF `scripts/beta641MirrorLiveProbe.mjs` **`allPass:true` × 양쪽** → `mirror-sfx-live.json`): 타이틀 `Beta 6.4.1` · 패치노트 최상단 `2026.12.28 12:04 KST`·확정 5항·**총 40항목**·기존 39 소급 0 · 청크 0→1→재열기 누적 1 · 4보스 로스터·초상·Glitch 0 · 기어 나이트 불능 진입·캐시 재입장 0·연습 회전기어 · 모바일 390×844 넘침 0·캔버스 358² · `mirror.mp3` 59.35초·5트랙 정상 · 로컬 기록(2사이클 3단계)·**히든 업적 복원(1/4)** · **라이브 읽기 경로 백업 생성·정확 안내·원본 불변** · **백업 실패 안내(거짓 성공 0)** · **라이브 2페이지 다중 탭 백업 경합(DB 쓰기 0·오류 0)** · 미러 전투(`거울의 수호자 미러`) · G1 보통 2단계 18/18·일시정지/복귀·히트스톱·C1 5/5·V1 3/3·M1 10/10·재도전 18/18·M1 어려움 4단계 13/13 전부 정시(지연·누락 0·노이즈 버스트 28회).
- **롤백 기준 Beta 6.4.0 `f8c1fd3` / 배포 직전 `origin/main` `3e743f0`** — `git log --oneline 3e743f0..origin/main` 목록을 역순 `git revert --no-commit` → `git diff 3e743f0 HEAD -- src public package.json` 0줄 확인 → 일반 ff push(force 0). 이후 추가 업데이트 뒤 부분 롤백 시 `package.json` 전체 복원 금지(이번 CMD `test:*` 항목만 수동 제거). 문서·원자료 보존. 상세 `docs/RELEASE_PREP_BETA_6_4_1_20261228.md` §6 · `docs/GPT_TO_PICKLE.md` 하단.
- 미검증 유지: 사람 직접 플레이·청취 · Android/iOS 실기기 · Firefox/WebKit · 하드웨어 GPU · 물리 120/144Hz · 실제 Supabase 쓰기 · 10분 단일 자연 생존 · Web Locks 미지원 동시 저장(기존 best-effort 한계) · 혼합 버전 경합.

- **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28, 59s 처리 · `docs/data/beta-641/release/gpt_review_cmd026.txt`) — 공개 릴리스 소스·Actions `52215706514`·양쪽 라이브 QA JSON·미러 G1 자료 대조 후 Beta 6.4.1 최종 합격, CMD-026 읽기 경로 백업 락 보호(`80ecf77`) 최종 승인, 양쪽 라이브 스모크 82/82·게이트 17항 합격, 즉각 롤백 불필요. **신규 공식 기준선 27스위트 6,253건**. 롤백 절차 문서 정정 반영(`git diff --cached 3e743f0 -- src public package.json tests`·포함 커밋 전체 확정·후속 변경 보존·`localStorage` 삭제 금지·Beta 6.4.0 롤백 시 다중 탭 업적 경합 재노출 명시). 추적 항목 `MIRROR_G1_SFX_TIMING_CHECK_PENDING`→`FIXED_LIVE`·`RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING`→`FIXED_LIVE`·`ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING`→`FIXED_LIVE`(Web Locks 지원 환경 한정)·미지원 후속 2건 유지·CMD-027. **다음 작업 `CMD-20261225-027`**(Web Locks 미지원 환경 기록·업적 저장 안전성 개선 타당성 검증 — `READY_FOR_NEXT_CYCLE`·기준 Beta 6.4.1 `de66fec`·worktree `/workspace/BBS_storage_fallback_cmd027`·게임 소스 변경·push·배포 금지) — 기록·보고만, 착수 안 함. 원문 요약 `docs/GPT_TO_PICKLE.md` 하단.
## [2026-12-28] **Beta 6.4.0 라이브 배포** — 기어 나이트 난이도 곡선 개선 (CMD-20261225-019 채택 후보 A `1a4480e` + C `514ba93` · CMD-20261225-020 자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임)

- `origin/main` `1d5b050` → **`de4d931`**(P1/P2 하네스·영구 회귀 6계약·원자료) → **`f8c1fd3`** fast-forward 일반 push(force 0 · 태그 삭제 0 · 06:31:54 KST). **릴리스 `f8c1fd3`** = 타이틀 `Beta 6.3.7`→**`Beta 6.4.0`** 1줄 · `PatchNotesModal.tsx` 최상단 **`Beta 6.4.0`** 「기어 나이트 난이도 곡선 개선」 GPT 확정 4항 · 태그 `밸런스 조정` · 아이콘 `Sparkles` · 날짜 **`2026.12.28 06:22 KST`** `#8259` 형식(2파일 +14/−1 · 기존 38항목 소급 0 → 총 39항목).
- **변경 내용(게임 코드 `src/components/GearKnightBattle.tsx` +22/−2 — CMD-019 GPT 기술 검수 합격 후보 A+C)**: ① **후보 A** `pickGearSequence` 쉬움·보통 — 3단계 `['rotor']` 회전기어 단독 학습(쉬움 1대·보통 2대 유지) / 4단계 `shuffle(three)` = 기어 던지기·검격·기어 톱니 3종 조합(회전기어 없음). 회전기어+다른 공격 불필요 중첩 0(4,000표본)·3단계≠4단계 4,000/4,000. ② **후보 C** 불능 3단계 제한적 2부 시간표 — `IMPOSSIBLE_STAGE3_PHASE_TICK = 270`(4.5초)에서 `gk` 구조 초기화 후 `['throw','slash','chain']`(전반 0~270f `rotor+throw` 기준선 동일 → 후반 270~540f 던지기+검격+톱니, 450f 재가동·검격 예고 `36+12i`·회전기어 제거 후 검격 시작으로 **회전+검격 동시 0프레임**). **공격 수치·속도·피해·판정 범위·검격 예고·이동 속도 0줄**, 어려움 난이도·불능 4단계·최종 폭주·무한모드 난이도 곡선·다른 3보스·기록 스키마·음원 0줄. **후보 B `574debe`(`rotor+throw+chain`) 미채택·최종 트리 잔존 0**(이력 보존).
- **P1 불능 3단계 270f 전환 최종 경계 13항(`docs/RELEASE_PREP_BETA_6_4_0_20261228.md` §P1 · 원자료 `docs/data/beta-640/release/p1/boundary-qa.json` · `scripts/beta640BoundaryQa.mjs` 실제 컴포넌트 가상 rAF)**: 전환 **정확히 1회**(269 `rotor+throw`·회전 1대 → 270 전환 직전 → 271 `throw+slash+chain`·회전 0·새 투척 4발·검격 4(예고 35/47/59/71·폭 39)·톱니 4기(17/35/53/71, shots 5)) · 30/60/120/144Hz·불규칙 rAF **같은 게임 프레임 271·경계 상태 완전 동일** · 회전기어 이빨 위 점(365.06,256.33)·잔존 투척 위 점(264.09,451.15)에 플레이어를 둔 전환 프레임 **유령 판정 0**(이전 상태면 피격) · 검격 발사 `306/318/330/342`·잔류 45f·450f 재가동 `486/498/510/522` · **시작 위치 분포**: 전환 직전 회전기어 내부 12px 격자 **310표본** 정지 첫 피격 최소 **22f(0.37초)**·중앙값 48f·15f 이내 0 · 자동 회피 봇(내부 57표본×반응 0/12/24f) 평균 피격 0.89/1.02/1.04회(60초 환산 11.93/13.57/13.80) ≤ 기존 불능 2단계 동일 조건 1.09/1.09/1.07(14.50/14.50/14.27) · 269·270·271f 일시정지 재개 전환 누락·중복 0 · 히트스톱 3f 주입 시 타이머 고정 후 전환 1회 · 전환 직전 피격(HP 5→4) 후 전환 1회 정상 · 입력 이동 23.4px(9f)·26.0px(10f) 고착·누락 0 · 전환 메시지 모바일 390 2줄/320 3줄·넘침 0 · S3 종료 `playerTurn`·`counterTimer 269` → S4 → 폭주 5구간(rt 120/330/720/1050/1290) → **승리 tick 4,497** · 미스 재시도 S3 전반부 270f부터 재전환 1회 · 전환 블록 신규 시각 연출 0(fx freeze/flash/shake/waves 0·효과음 `slashWarn`·`gearChain`만).
- **P2 영구 회귀 6계약 — `tests/gearBalance640.test.ts` (`npm test` 체인 포함, 55건)**: ① 쉬움·보통 S3 회전 단독 ② S4 복합 3종·3≠4 ③ 어려움·불가능 불변·후보 B 잔존 0 ④ 불능 S3 270f 경계 ⑤ 회전+검격 동시 활성 0(쉬움·보통·불가능 전 단계+무한 64시퀀스) ⑥ 무한·폭주 구조 불변(동결 digest `86c6d968`/`70458a85`/`a1fd818c`·폭주 5구간 1,440f). 보완 node digest(`docs/data/beta-640/release/node/`): 무한 6,000f `e67f886f`·폭주 1,447f `1ecb6076`·불능 S4 540f `46aa93b9` 기준선=후보 동일 · 분포 4,000회(쉬움·보통 S3 `rotor` 100%·S4 3종 100%·중첩 0·어려움·불가능 불변).
- **최종 게이트 12항(릴리스 트리 `f8c1fd3`)**: typecheck 0 · eslint src **0 errors**(기존 warning 1 `BossBattle.tsx:1237`) · `npm test` **23/23 스위트 6,013건 통과**(기존 5,958 + gearBalance640 55) · frame-pacer **64/64** · env-less `vite build` 성공(`index-C2b72Xnh.js` **269,957 B**·`PatchNotesModal-BgKicrrN.js` **47,447 B** +800 · `GearKnightBattle-CKrUUuqT.js` 33,138 B) · 전투·곡선 청크 7종 CMD-019 A+C 빌드와 **해시 참조 정규화 후 바이트 동일** · 크로노·보이드·미러 0줄 · 음원 5트랙 SHA-256 불변(`chrono 244c7506…`·`gearknight 26bad07e…`·`mirror dac87311…`·`title 280d1dba…`·`void 649d5956…`) · 기록 스키마 0 · DB 요청·쓰기 0 · dist glitch 0 · 버전·패치노트 반영.
- **배포**: Actions `Deploy to GitHub Pages` run **`52174587020` success**(created 06:31:59 · build 06:32:06–06:32:36 · deploy 06:32:44–06:32:52 · completed **06:32:52 KST**) → Pages `index-Dcp8haa_.js` 394,478 B(Supabase env 빌드 · Beta 6.4.0) · `PatchNotesModal-CdMp3DoJ.js` 47,447 B · `GearKnightBattle-Do7g-sr-.js` 33,138 B / Vercel `index-C2b72Xnh.js` 269,957 B(로컬 env-less 빌드와 SHA-256 `88461b7c…` 바이트 동일)·`PatchNotesModal-BgKicrrN.js` 47,447 B(SHA `26fd0993…`). **릴리스 게시 시작 시각 `2026.12.28 06:22 KST`**.
- **양쪽 라이브 스모크 16항목**(`scripts/beta640LiveQa.mjs` 실시간 **Pages·Vercel 모두 `ok:true` 33/33** → `docs/data/beta-640/live/live-qa.json`·`live/vercel/live-qa.json`, 06:33~06:35 KST · 스크린숏 각 7장 / `scripts/beta640GearLiveVirtualQa.mjs` 가상 rAF `impossible`·`shots`·`easyNormal`·`hard`·`endless` 전부 `allOk:true` → `live/virtual/`·`live/vercel/virtual/` · 스크린숏 각 3장): 타이틀 `Beta 6.4.0` · 패치노트 최상단 `2026.12.28 06:22 KST`·확정 4항·**총 39항목**·기존 38 소급 0 · 청크 0→1→재열기 1 · 4보스 로스터·Glitch 0 · 쉬움 S3 회전 1대/보통 S3 회전 2대/쉬움·보통 S4 회전 제외 3종 · 어려움 S3 3종·S4 회전+1종 · 불능 S3 270f 전환 1회·발사 8회·재가동 · 회전+검격 동시 0 · S4·폭주·승리 4,497 · 무한 cycle1 시퀀스·HUD `도달 1사이클 1단계`→`도달 2사이클 1단계` · 패턴 연습(회전기어)·모바일 390×844 넘침 0·캔버스 358²·불능 진입 · `mirror.mp3` 950,482 B·59.35초·`gearknight.mp3` 87초·5트랙 크기 · 기어 아레나 캐시 재입장 추가 0 · 로컬 기록(2사이클 3단계) 복원 · 콘솔/페이지 오류 0·실패 요청 0 · **DB 쓰기 0**(실시간 Pages GET 6·Vercel GET 0 · 가상 rAF `/rest/v1/**` 차단 Pages GET 6은 `blockedDbConsole` 분리·Vercel 0) · Glitch 0. **대표 스크린숏**: `docs/data/beta-640/live/01-title-beta640.png` · `02-patch-notes-beta640.png` · `live/virtual/virt-gearknight-impossible-s3-transition-271.png`(+`live/vercel/…`).
- **롤백 기준 Beta 6.3.7 `af38d23`(배포 직전 main `1d5b050`)** — 이번 롤백은 공격 조합 변경 코드 커밋까지 되돌려야 한다: `git revert --no-commit f8c1fd3 514ba93 574debe 1a4480e`(릴리스 → C → B → A 순서 — C 되돌림이 되살리는 후보 B 분기를 이어서 되돌려 **후보 B 잔존 0** 유지) + `git rm tests/gearBalance640.test.ts`·`git checkout 1d5b050 -- package.json` → 커밋 → `git diff 1d5b050 HEAD -- src public package.json` 0줄 확인 → 일반 ff push(force 0). 문서·원자료(`docs/data/beta-640/`·`scripts/beta640*`)는 역사 증거로 보존. 미검증 유지: 사람 직접 플레이·청취·Android/iOS 실기기·Firefox/WebKit·하드웨어 가속 GPU·물리 120/144Hz·10분 단일 자연 생존. 상세 `docs/RELEASE_PREP_BETA_6_4_0_20261228.md` · `docs/GPT_TO_PICKLE.md` 하단.
- **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28 06:4x KST) — GitHub 게시 문서·양쪽 라이브 JSON·전환 경계 원자료·배포 소스·Actions `#52174587020` 대조 후 "Beta 6.4.0을 정식 라이브 버전으로 최종 승인·롤백이나 추가 긴급 수정 불필요". 지표: Pages 33/33·Vercel 33/33·단위 테스트 **6,013/6,013**·frame-pacer 64/64·영구 회귀 55/55·DB 쓰기 0. **기준선 공식 갱신 22스위트 5,958 → 23스위트 6,013검사**. 보완: 하네스 310표본 최소 22f 결과를 모든 자연 경로로 확대 해석 금지·전체 불능 자동 플레이 3/6 vs 3/6이므로 클리어율 개선으로 표현 금지 · 롤백 시 이후 업데이트가 추가된 시점의 부분 롤백은 `package.json` 전체 복원 주의. CMD-20261225-020 종료. **다음 작업 `CMD-20261225-021` 보이드 전수 QA(`READY_FOR_NEXT_CYCLE`, 기준 Beta 6.4.0 `f8c1fd3` · worktree `/workspace/BBS_void_e2e_cmd021` · 브랜치 `tmp/void-e2e-qa-cmd021` · 로컬 QA·분석 전용·게임 코드 변경 금지·배포 없음) — 기록·보고만, 착수 안 함**. 원문 요약 `docs/GPT_TO_PICKLE.md` 하단.

## [2026-12-28] **Beta 6.3.7 라이브 배포** — 크로노 전투 진행 및 기록 표시 개선 (CMD-20261225-016 커밋 A `534196b`·B `85106ef` · CMD-20261225-017 자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임)

- `origin/main` `dd0b226` → **`af38d23`** fast-forward 일반 push(force push 0 · 태그 삭제 0). 문서 **`348497d`**(P0·P1 릴리스 준비 검증·자율 배포 게이트 10항·원자료 `docs/data/beta-637/release/`·QA 하네스 `scripts/beta637LiveQa.mjs`·`scripts/beta637ChronoLiveVirtualQa.mjs`) → **릴리스 `af38d23`**(타이틀 `Beta 6.3.6`→**`Beta 6.3.7`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.7`** 「크로노 전투 진행 및 기록 표시 개선」 GPT 승인 4항 · 태그 `버그 수정` · 아이콘 `Wrench` · 날짜 **`2026.12.28 02:43 KST`** `#8259` 형식). 릴리스 커밋 변경 2파일 +14/−1(`TitleScreen.tsx` 1줄 · `PatchNotesModal.tsx` +13줄)뿐.
- **변경 내용(게임 코드 `src/components/BossBattle.tsx` +5/−2 — CMD-016 검수 합격)**: ① 무한모드 HUD `도달` 표기에 `formatReach('chrono', progress.cycle, progress.stageNo, 2)`로 `reachVersion 2` 전달 — 2사이클부터 항상 "N사이클 4단계 · 구 기준"으로 오표기되던 문제 수정(`bestRecord.reachVersion`·과거 기록 표시·저장 산식 0줄 변경). ② 반격 성공 후 900ms 전환 대기(`nextAttackRef.current != null`) 동안 이전 공격 창의 타이머·패턴 진행·스폰·판정(검격/탄환)을 진행하지 않도록 `else if (nextAttackRef.current == null)` 가드 — 60fps에서 대기 중 옛 패턴이 1웨이브 스폰돼 다음 단계에 잔존하던 프레임 의존 스필 수정. **유지: 공격 선택 규칙·패턴별 선택 확률·탄환 수치·속도·피해량·생성 조건·무한모드 난이도 구조·다른 3보스 코드** / **의도된 변화: 불필요한 웨이브 제거 및 그에 따른 후속 난수열 변화**. `inPlay`·이동·게임 시계·연출 0줄 변경.
- **P1 검증(`docs/RELEASE_PREP_BETA_6_3_7_20261228.md` · 원자료 `docs/data/beta-637/release/`)**: `npm run typecheck` 0 errors · `npx eslint src` **0 errors**(기존 warning 1 `BossBattle.tsx:1237`) · `npm test` **22/22 스위트 5,958건 통과** · frame-pacer **64/64** · env-less `vite build` 성공(`index-BJK1EeVz.js` **269,957 B** gzip 82,268 · `PatchNotesModal-D7yA7oGv.js` **46,647 B** 6.3.6 46,080 +567 · `BossBattle-BOqV35o8.js` 35,165 B · CSS 38,042 B) · dist `glitch|글리치` **0** · 음원 5트랙 SHA-256 public=dist 불변 · 전투 청크 7종 CMD-016 빌드와 해시 참조 정규화 후 바이트 동일. **릴리스 dist 재검증**(CMD-016 하네스 · `/rest/v1/**` 차단·계수 0): HUD 자연 진행 **1-1 `도달 1사이클 1단계`·2-2 `도달 2사이클 2단계`·4-3 `도달 4사이클 3단계`·12-4 `도달 12사이클 4단계`·13-1 `도달 13사이클 1단계`**(구 기준 오표기 0) · 과거 v1/버전 없음 `· 구 기준` 유지·v2 정상 · 패배 저장 `reachVersion 2` · **전환 스필 20/20**(4난이도×30/60/120/144Hz/불규칙) 대기 중 신규 공격 0·새 단계 시작 탄 0·다음 공격 `patternTick 1` · modes/pause/lifecycle 정상(불능 폭주 진입 2871→마지막 반격 4498→승리 4499·재입장 spill 0) · 회귀 `chronoCounterBoundaryQa` 5/5 · `chronoCounterConsumeQa` 크로노 17+회귀 3=20/20(Glitch N/A) · `chronoPauseQa` 12/12 · `inputStuckQa` 31/31(Glitch N/A).
- **배포**: Actions `Deploy to GitHub Pages` run **`52151537732` success**(created 03:20:35 · build 03:20:50–03:21:22 · deploy 03:21:30–03:21:39 · completed 03:21:39 KST) → Pages `index-BcituMq1.js` 394,478 B(Supabase env 빌드 · Beta 6.3.7)·`PatchNotesModal-DYIrrLrx.js` 46,647 B / Vercel `index-BJK1EeVz.js` 269,957 B(env-less 로컬 빌드와 SHA-256 `3e50142d…` 바이트 동일)·`PatchNotesModal-D7yA7oGv.js` 46,647 B. **릴리스 게시 시작 시각 `2026.12.28 02:43 KST`**.
- **라이브 스모크 15항목 · 36/36 체크 × Pages·Vercel 모두 `ok:true`**(`scripts/beta637LiveQa.mjs` → `docs/data/beta-637/live/result.json`·`live/vercel/result.json`, 03:24:07–03:26:57 KST · 스크린숏 각 23장): 타이틀 `Beta 6.3.7` · 패치노트 최상단·`2026.12.28 02:43 KST`·승인 4항·총 38항목(직전 37 유지) · 청크 0→1→재열기 1 · 4보스 로스터·초상화·Glitch 0 · 무한모드 HUD 실시간 v2 `도달 1사이클 1단계`·`최고 2사이클 3단계` · v1 기록 `8:43 · 5사이클 4단계 · 구 기준` 구분 · **실시간 반격 후 전환**: 보통(완벽 timer 115/114 → bossHits 1·bossHp 16→12) 대기 표본 64~65개 최대 탄환 0·검격 0·patternTick 450 고정·다음 공격 903/902ms(`radial`/`hourglass`, 450/450) / 불가능 최대 탄환 0·patternTick 540 고정·다음 공격 914/907ms(`mixed`, 540/540) · 4보스 반격 UI·캐시·터치·설정·기록·`mirror.mp3` 950,482 B·59.35초·`gearknight.mp3` 87초·5트랙 크기 · 콘솔/페이지 오류 0·실패 요청 0 · **DB 쓰기 0**(Pages GET 16 읽기만·Vercel GET 0)·Glitch 0. **가상 rAF(`scripts/beta637ChronoLiveVirtualQa.mjs` → `live/virtual/`·`live/vercel/virtual/`)**: HUD 1-1→13-1 정확·v1/버전 없음/ v2 기록 구분·**spill 20/20**·modes(중복 1회 소비·미스 재공격·무한 홀드 54f/41f)·pause(대기 중 일시정지 복원·남은 ~792ms·spill 0) × 양쪽.
- **롤백 기준 Beta 6.3.6 `46face7`(배포 직전 main `dd0b226`)** — GPT 2026-12-28 최종 검수 보완 지시 반영: 전체 기능 롤백은 **`git revert af38d23 85106ef 534196b`** 후 일반 push(force 0) — `af38d23`(버전·패치노트) + `85106ef`(전환 스필 수정 B) + `534196b`(무한모드 HUD 수정 A). 문서 커밋 `348497d`만 되돌리면 게임 코드가 남으므로 불완전. 장애 시 격리 브랜치에서 역변경 검증 → Beta 6.3.6 코드 대조 → 일반 ff push 복구 · QA 문서·배포 기록은 역사 증거로 보존. 미검증 유지: 사람 직접 플레이·청취·Android/iOS 실기기·Firefox/WebKit·하드웨어 가속 GPU·물리 120/144Hz·장시간 생존.
- **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28 03:5x KST) — 게이트 10항 PASS · A·B 수정 완료 · 첫 Pages 리로드 GET 취소·가상 rAF Pages 기록 GET 차단 로그 = 불합격 사유 아님(실시간 최종 결과와 차단된 가상 검증 결과 구분 유지) · CMD-20261225-017 종료. **다음 작업 `CMD-20261225-018` 기어 나이트 전수 QA(`READY_FOR_NEXT_CYCLE`, 기준 Beta 6.3.7 `af38d23`, 로컬 QA·분석 전용·착수는 다음 사이클)**. 상세 `docs/RELEASE_PREP_BETA_6_3_7_20261228.md` · `docs/GPT_TO_PICKLE.md` 하단.

## [2026-12-25] **Beta 6.3.6 라이브 배포** — 반격 타이밍 UI 렌더링 최적화 (CMD-20261225-012 후보 A 단독 · CMD-20261225-013 자율 배포, 승찬님 #8182 위임)

- `origin/main` `ef05f05` → **`46face7`** fast-forward 일반 push(force push 0 · 태그 삭제 0). 커밋: 유틸 **`f98404c`**(=CMD-012 `9cdbb98` 체리픽) · 후보 A **`d4a9656`**(=`3f0b5f9` 체리픽) · P0 검증 **`c39e65f`** · 릴리스 **`46face7`**(타이틀 `Beta 6.3.5`→**`Beta 6.3.6`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.6`** 「반격 타이밍 UI 렌더링 최적화」 GPT 승인 5항 · 태그 `성능` · 날짜 **`2026.12.25 11:42 KST`** `#8259` 형식). **후보 B(`b8132f9`)·A+B는 미포함**(실험 브랜치 `tmp/counter-ui-opt-cmd012` 보존).
- **변경 내용(코드 2파일 +253/−6)**: `src/game/counterTextSpriteCache.ts` 신규 242줄 — 반격 안내 문구의 제한적 텍스트 스프라이트 캐시(키 = 글꼴·정렬·색·그림자·절대 좌표·문구, tick·진행도 키 없음 · LRU 상한 8개·512KiB · canvas 생성/2D 컨텍스트/drawImage 실패·비항등 변환 시 `fillText` 폴백, 실패 키 재시도 없음 · 같은 크기·같은 절대 좌표의 오프스크린에 기준선과 같은 `fillText`로 그려 글자 영역만 1:1 복사 → DPR1/2 모두 서브픽셀 배치 유지). `src/game/counter.ts` +11/−6 — `drawCounterTiming()`의 `반격 타이밍`/`지금이다!` 안내 문구 한 곳만 `counterLabelTextCache.draw(...)`로 교체. **`counterProgress`·`isPerfectTiming`·`PERFECT_FROM 0.55`·`PERFECT_TO 0.80`·`COUNTER_WINDOW 270`·남은 시간·게이지·조준 표시·판정/피해/기록 산식·보스별 색·그림자·표시 프레임·모바일 배치 0줄 변경**. 다른 소스·테스트·`public/audio/*`·`package.json` 0바이트 diff. 공통 유틸의 `counterTimeTextCache`(후보 B용 인스턴스)는 정의만 있고 A 단독 경로에서 builds/hits/misses 0.
- **P0 A 단독 릴리스 후보 검증(`docs/RELEASE_PREP_BETA_6_3_6_20261225.md` §0 · `docs/data/beta-636/release/`)**: 릴리스 트리 env-less 빌드 산출 `dist/assets/*` **10파일 SHA-256 = CMD-012 A 실험 빌드 `dist-a`와 바이트 동일**. **경계 QA 36/36**(`scripts/counterUiBoundaryQa013.mjs`): ① 글꼴 생성 전후 일치(오프스크린 fillText가 기준선과 같은 글꼴·색·그림자·좌표·480×480 · build/hit 픽셀 완전 동일 · `document.fonts.ready` 전후 `loaded`·size 0·재빌드 0) ② DPR 1/1.25/1.5/2/3 fresh·세션 중 DPR 변경·뷰포트/CSS 크기 변화 모두 최대 3/255·Δ>8 0 ③ 호출자 transform·globalAlpha·globalCompositeOperation 상태 14종 기준선 동일(비항등 변환은 fillText 폴백 diff 0; 경로 외 alpha0.5 최대 16/255·multiply 59/255는 기록 — 실게임 호출 경로는 alpha 1·source-over·항등) ④ 다른 글꼴 옵션은 새 키로 재생성·호출자 ctx.font 오염 무시(늦은 커스텀 웹폰트는 범위 외 한계 기록 — 앱은 @font-face 0) · **캐시 QA 19/19**(`scripts/counterUiCacheQa013.mjs`, A 단독 변형: 실패 폴백 3종 기준선 diff 0px·시간 인스턴스 전 구간 0) · **동등성 33/33 digest 일치 · PNG 110쌍 최대 5/255·Δ>8 0·라벨 박스 밖 0px·상태 불일치 0** · **실게임 호출 프로브 5/5**(4보스 메인 라벨 호출 265~268회 전부 스프라이트 `94×44`/`83×44` drawImage·alpha 1·source-over·항등) · **성능 같은 세션 5회 중앙값**: `fillText` desktop 0.351→**0.035 ms/f(−90.0%)**·mobile 1.013→**0.111(−89.0%)**·lowend 1.582→**0.163(−89.7%)** · `dur` 0.663→**0.368(−44.5%)** / 1.880→**1.190(−36.7%)** / 2.879→**1.930(−33.0%)** · >33ms 드랍 0.
- **검증(릴리스 커밋 `46face7`)**: typecheck 0 · eslint src **0 errors**(기존 warning 1) · `npm test` **22스위트 5,958건 통과** · frame-pacer **64/64** · vite build 성공 · 초기 JS `index-D5lbuya3.js` **269,957 B**(불변) · `PatchNotesModal-CnWOvQfq.js` 46,080 B(6.3.5 45,423 +657 B) · `RotateNotice-CwRN_knm.js` 25,542 B · dist glitch 0 · 음원 5트랙 SHA-256 불변.
- **배포**: Actions `Deploy to GitHub Pages` run **`51713216052` success**(build 11:57:51–11:58:28 KST · deploy 11:58:37–11:58:47 KST · completed 11:58:48 KST) → Pages `index-fGJ46CCY.js` 394,478 B decoded · Vercel `index-D5lbuya3.js` 269,957 B(env-less 빌드와 바이트 동일) · 패치 청크 `PatchNotesModal-*.js` 24,469 B. **릴리스 게시 시작 시각 `2026.12.25 11:42 KST`**.
- **라이브 스모크 15항목 · 32체크 × Pages·Vercel 모두 `ok:true`**(`scripts/beta636LiveQa.mjs` → `docs/data/beta-636/live/result.json`·`live/vercel/result.json`, 12:05:13–12:07:26 KST · 스크린숏 각 **20장**): 타이틀 `Beta 6.3.6` · 패치노트 최상단·`2026.12.25 11:42 KST`·5항·37개 항목(직전 36 유지) · 미열기 청크 0→열기 1→재열기 1 · 4보스 로스터·초상화 · **4보스 반격 UI**(크로노 `94×44` 148·`83×44` 7 / 기어 148·7 / 보이드 201·68 / 미러 145·7, 전부 alpha 1·source-over·항등) · 완벽 전환 시 게이지 밴드 283~334→**750** · 크로노·기어 나이트 완벽 반격 성공(`bossHits+1`·`bossHp 16→12`·floats `완벽한 반격!`·`강타!`) · 미러 연습 완벽 성공(`완벽한 반격!`·`유효타!`) · 보이드 miss 전환 · 크로노·기어 나이트 렌더링 캐시 유지(기어 첫 진입 비표시 3개→재입장 0·크로노 공유 0) · 모바일 390×844 넘침 0·캔버스 358×358·터치 pointerdown 완벽 성공 · 설정/기록 `0:42` 복원 · mirror.mp3 950,482 B·59.35초·재생 / gearknight.mp3 1,393,101 B·87초 재생 · 5트랙 크기 일치 · 콘솔/페이지 오류 0·실패 요청 0 · **DB 쓰기 0**(Pages GET 13·Vercel GET 0) · Glitch 0.
- **롤백 기준 Beta 6.3.5 `4b0d263`(배포 직전 main `ef05f05`)** — `git revert 46face7 c39e65f d4a9656 f98404c` 후 일반 push(force 0). 미검증 유지: 사람 직접 플레이·청취·Android/iOS 실기기·Firefox/WebKit·하드웨어 가속 GPU·물리 120/144Hz. 상세 `docs/RELEASE_PREP_BETA_6_3_6_20261225.md`.

## [2026-12-25] **Beta 6.3.5 라이브 배포** — 기어 나이트 렌더링 최적화 2차 (CMD-20261225-010 · CMD-20261225-011 자율 배포, 승찬님 #8182 위임)

- `origin/main` `d436d00` → **`4b0d263`** fast-forward 일반 push(force push 0 · 태그 삭제 0). 릴리스 커밋 **`4b0d263`** (타이틀 `Beta 6.3.4`→**`Beta 6.3.5`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.5`** 「기어 나이트 렌더링 최적화 2차」 승인 5항 · 태그 `성능` · 날짜 **`2026.12.25 09:25 KST`** `#8259` 형식).
- **GPT 검수(CMD-20261225-010)**: 기술 검수 **조건부 합격** · 최종 후보 **A+B 채택**(`2fa5876` + `bdde4e9`). 래스터 외형 차이는 "허용 가능한 재샘플링 차이 후보"로 인정, **P0 공격 가독성 최종 검증 + P1 캐시/브라우저 경계 통과 시에만 Beta 6.3.5 배포**하라는 `CMD-20261225-011` 지시.
- **변경 내용(CMD-20261225-010 후보 A+B · 코드 커밋 `2fa5876`·`bdde4e9`)**: `src/game/gearKnightRender.ts`(+161/−16 · +13/−10) — **A** 던져지는 기어의 고정 외형(톱니 외곽·금속 몸통 방사형 그라디언트·그림자·안쪽 링·스포크·허브·축 구멍·리벳)을 2× 슈퍼샘플 오프스크린 스프라이트로 1회 캐시 후 위치·회전각(`ctx.rotate(g.spin)` 양자화 없음)·잔상·유령·복귀 점선 링은 실시간 유지(키는 r|heavy|returning 뿐, 상한 8개·2MiB(이론적 픽셀 저장량), 실패·미지원 시 기존 벡터 1회 폴백, 실제 최대 3개·163,456 B=0.156 MiB) · **B** `drawRotor()` 한 호출 안(같은 좌표계)에서 wedge·band 그라디언트를 이빨마다 새로 만들지 않고 1회 생성해 재사용. 다른 소스·음원·테스트·`package.json` 0바이트 diff.
- **성능(기준선 Beta 6.3.4 → A+B · 각 5회 중앙값 · headless Chromium 131 소프트웨어 래스터·모바일 모사 CPU 스로틀)**: `gearknight-playtest-12` 9초 창 — mobile 4× FPS 38.61→**51.49(+33.3%)** · lowend 6× 25.66→**32.71(+27.5%)** · Paint 모바일 4× 19.73→**14.54 ms(−26.3%)** · mobile 작업 4.03→3.14 ms · 콜 4,532→3,338(−26.3%) · `createRadialGradient` 10,425→1,808(−82.7%) · 33ms 초과 드랍 75→27. 목표(mobile 42.4+·lowend 27.5+·Paint 18.58 이하) 달성. 회전기어 연습 구간 `createRadialGradient` −59.1%(B · 픽셀 100% 일치).
- **동등성**: 렌더러 합성 524건 중 A+B 518/524(비-thrown 전부 일치, thrown 6건은 회전 재샘플링 통계로 대체) · 실게임 152캡처 56/152 완전 일치(나머지 96건=던진 기어 있는 프레임, 변경 픽셀 중앙값 1.53%·최대 14.83%, 최대 채널 차 75/255, Δ>16 0.115%·Δ>32 0.011%) · **게임 상태 diff 0 · 전 tick 상태 digest 22/22 · 타이틀 초상 14/14 완전 일치**.
- **P0 가독성 최종 검증 합격(`CMD-20261225-011`, `docs/GEARKNIGHT_RASTER_CMD011_READABILITY_20261225.md`)**: 대표 장면 24쌍(playtest-8 t180·playtest-12 t150·hit-shake t84·diff-impossible t90/t240·endless t180/t240·practice-throw 강화 t180·throw-basic t80/t180·mobile-320/390 기어 던지기 강화형)+대각 45/135/225/315° 12건+게임 70프레임·합성 회전 70프레임. 고립 기어 40개 중심 Δ≤0.138px·외곽 Δ≤0.5px(대각 0.00px)·**고체 실루엣 반경 동일** · 톱니 FFT 지배 주파수 r12=8·r9=7 rank 1 100%·위상 이동 0.00°·상관 ≥0.987·회전 방향 유지 · 외출/복귀 금빛 지수 +21~+45 vs −25~−28(차 ±1.3 이내) · 복귀 점선 링 밝기 비율 최소 0.9978·평균 1.0076 · 검격 예고 띠 Δ>16 180:180 대칭(가림 편향 0)·플레이어 심장 Δ>32 0px · 10% 상대 휘도 전이 ≥8/≥12회 18,539/6,577→18,029/6,097(감소)·방향 반전 329→326. 복귀 후광 흐린 꼬리(alpha≥1)만 +0.22~0.26px(대각). 새 의도치 않은 점멸 증거 없음(자동 픽셀 계측 기준, 사람 시각 검증 아님).
- **P1 캐시·브라우저 경계 19/19 통과(`qa/p1-boundary.json`)**: imageSmoothingEnabled/Quality 비오염·빌드 시점 설정 미반영 · 실패 폴백 3종(createElement throw·getContext null·setTransform throw) SHA=기준선 벡터 완전 일치 · 일반→복귀→일반 선택 정상(새 빌드 0) · 키 51회 추가·퇴출 상한 위반 0(이론 최대 8×230,400=1,843,200 B<2MiB). Firefox/WebKit 미설치·GPU SwiftShader → 미검증 유지.
- **검증(릴리스 커밋 `4b0d263`)**: typecheck 0 · eslint src **0 errors**(기존 warning 1) · `npm test` **22스위트 5,958건 전부 통과** · frame-pacer **64/64** · vite build 성공 · 초기 JS `index-ZXeRNZFc.js` **269,957 B**(동일)·`PatchNotesModal-4FyLh_0W.js` 45,423 B · `achievementTrackers-90Fd1XjP.js` 25,475 B(+1,025 B) · dist glitch 0 · 음원 5트랙 SHA-256 불변 · **4보스 회귀 QA 25/25**(`docs/data/beta-635/release/regression-635.json`).
- **배포**: Actions `Deploy to GitHub Pages` run **`51694612233` success**(build 09:32:57–09:33:01 KST · deploy 09:33:16–09:33:22 KST · completed 09:33:25 KST) → Pages `index-B3aTiMg1.js` 394,478 B decoded · Vercel `index-ZXeRNZFc.js` 269,957 B(env-less 빌드와 동일). **릴리스 게시 시작 시각 `2026.12.25 09:25 KST`**.
- **라이브 스모크 12항목 · 37체크**(`scripts/beta635LiveQa.mjs` → `docs/data/beta-635/live/result.json`·`live/vercel/result.json`, 스크린숏 각 **16장**) — **Pages·Vercel 모두 ok:true**: 버전·패치노트 5항·36개 항목·KST 시각·기어 나이트 전투(아레나 20,946·링 3,084/18,864)·첫 진입 캔버스 +4(전투+아레나 캐시 1+스프라이트 2종)→재입장 캐시 추가 0·모바일 358×358·크로노/보이드/미러 캐시 공유·설정/기록 42초·mirror.mp3 950,482 B·59.35초·5트랙·**기어 패턴 연습 던진 기어(675)·복귀 기어 금빛(128/114)·회전기어(314/330)**·오류 0·실패 요청 0·DB 쓰기 0(Pages GET 12)·Glitch 0.
- **GPT 배포 후 최종 검수(CMD-20261225-011)**: **합격** — Beta 6.3.5 배포 `LIVE_VERIFIED` · `RELEASE_ACCEPTED` · `COMPLETED`(A+B 확정, 추가 배포·즉각 롤백 불필요, Pages·Vercel 37/37·캐시 경계 19/19·Actions `51694612233`·`51695553252` 성공 확인). 지적 1건: 가독성 문서의 "회전 주기 → 톱니 통과 ~1.3Hz, 3Hz 미만" 계산 오류 → 기어 회전 1.43Hz·톱니 통과 11.46Hz(8개)/10.03Hz(7개)로 정정, 합성 복귀 기어 국소 반복 전이 887→895 증가를 전체 감소와 구분 기록, 고정 위치 반복 휘도 vs 이동 경계 통과 구분 재확인은 다음 CMD P0-A로. **다음 CMD `CMD-20261225-012` 공통 반격 타이밍 UI 렌더링 최적화 수령(기록만, 착수 안 함, 예정 Beta 6.3.6)**.
- **롤백 기준 Beta 6.3.4 `85a062b`(배포 직전 main `d436d00`)** — `git revert 4b0d263 a74f709 a4e609f 1d0a41f def0d93 bdde4e9 2fa5876` 후 일반 push. 미검증 유지: 사람 직접 플레이·청취·Android/iOS 실기기·Firefox/WebKit·하드웨어 가속 GPU·물리 120/144Hz·장시간 생존. 상세 `docs/RELEASE_PREP_BETA_6_3_5_20261225.md`.

## [2026-12-25] **Beta 6.3.4 라이브 배포** — 기어 나이트 전투 배경 렌더링 최적화 (CMD-20261225-008 · CMD-20261225-009 자율 배포, 승찬님 #8182 위임)

- `origin/main` `ceefd94` → **`85a062b`** fast-forward 일반 push(force push 0 · 태그 삭제 0). 릴리스 커밋 **`85a062b`** (타이틀 `Beta 6.3.3`→**`Beta 6.3.4`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.4`** 「기어 나이트 전투 배경 렌더링 최적화」 승인 5항 · 태그 `성능` · 날짜 **`2026.12.25 07:49 KST`** `#8259` 형식).
- **GPT 검수(CMD-20261225-008)**: 기술 검수 **합격**. 최종 채택은 피클 권장 A+B가 아니라 **B 단독**(A 단독 **보류**·A+B **이번 배포 미채택** — 로컬 코드·증거 보존). 이유: Paint 기준 A+B 추가 이득 0.19ms(21.09→20.90) · mobile 38.9 vs 38.4 · lowend 25.4 vs 25.0 · 저사양 >33ms 140 vs 131 — 새 Path2D 캐시 구조를 유지할 만큼 충분한 차이가 아니며 B 단독은 6.3.3에 이미 검증·배포된 아레나 캐시 재사용으로 변경 범위가 매우 작고 안전.
- **변경 내용(CMD-20261225-008 후보 B · 릴리스 코드 커밋 `5c21776` = `731acdc` cherry-pick)**: `src/components/GearKnightBattle.tsx`(+4/−2) — 기어 나이트 전투의 아레나 정적 하단 레이어에 기존 공용 `drawArenaCached`(비표시 480×480 `<canvas>` 1개 · 페이지 수명 · 0.92MB=0.88MiB 이론값 · 크로노와 공유)를 그대로 재사용(import·호출 1줄 교체). 분침·초침·상단·흔들림 계약 동일, 보스 본체·기어·회전기어·검격·기본형 기어는 벡터 유지. **A(Path2D 경로 캐시 `b937c3e`)는 미포함**. 다른 소스·음원·테스트·`package.json` 0바이트 diff.
- **초기 JS(env-less)**: `index-BsunqwDV.js` **269,957 B**(gzip 82.55 kB) — 6.3.3과 동일 크기. `PatchNotesModal-CytVoTkB.js` 44,391 B(6.3.3 43,662 + 729 B) · `GearKnightBattle-cqyFgZpW.js` 32,777 B(동일 크기) · CSS 38,042 B 동일.
- **동등성(B 단독)**: 렌더러 합성 524건(A·A+B, B 해당분 전부 일치) · 실게임 22시나리오 **152/152 SHA-256 완전 일치**(480×480) · 상태 diff 0 · 전 tick 상태 digest 22/22 · **타이틀 초상 14/14** · 안전 통로·검격 예고·판정 0 diff (`docs/GEARKNIGHT_RENDER_OPT_CMD008_20261225.md`).
- **성능(기준선 → B · 각 5회 중앙값 · headless Chromium 소프트웨어 래스터·모바일 모사)**: mobile 4× FPS 31.8→**38.9**(+22.3%) · lowend 6× 21.3→**25.0**(+17.4%) · mobile Paint 24.18→**21.09 ms**(−12.8%) · 콜 4,950→4,534 · 작업 5.03→4.09 ms · p95 49.9→33.4 ms · 드랍>33ms 94→69 · desktop 60.0 유지. 권장 목표(mobile 36.3+·lowend 24.6+) 달성. (A: 34.2/22.5, A+B: 38.4/25.4).
- **검증(릴리스 커밋 `85a062b`)**: typecheck 0 · eslint src **0 errors**(기존 warning 1) · `npm test` **22스위트 5,958건 전부 통과** · frame-pacer **64/64** · vite build 성공 · dist glitch 0 · 음원 5트랙 SHA-256 불변 · 회귀 QA **25/25** · 캐시 공유/순서 QA **7/7**(양방향 재입장 델타 [2,1,1,1]) · 캐시 실패 폴백 **7/7** · 최종 빌드 성능 회귀 mobile 38.58/lowend 25.00 FPS·Paint 20.64ms.
- **배포**: Actions `Deploy to GitHub Pages` run **`51682609437` success**(build 08:00:20–08:00:44 KST · deploy 08:00:52–08:01:02 KST) → Pages `index-DpA3FrzT.js` 394,478 B decoded · Vercel `index-BsunqwDV.js` 269,957 B(env-less 빌드와 동일). **릴리스 게시 시작 시각 `2026.12.25 07:49 KST`**.
- **라이브 스모크 12항목 · 34체크**(`scripts/beta634LiveQa.mjs` → `docs/data/beta-634/live/result.json` · `live/vercel/result.json`, 스크린숏 각 14장) — **Pages·Vercel 모두 통과**: 버전·패치노트 5항·35개 항목·기어 나이트 전투·아레나 배경·재입장 캐시 +0·모바일·크로노/보이드/미러 캐시 공유·설정/기록·mirror.mp3 59.35초·5트랙·오류 0·DB 쓰기 0·Glitch 0.
- **롤백 기준 Beta 6.3.3 `bd22a39`(배포 직전 main `ceefd94`)** — `git revert 85a062b 0c95f4b 7f5532e 5c21776` 후 일반 push. 미검증 유지: 사람 직접 플레이·청취·Android/iOS 실기기·Firefox/WebKit·물리 120/144Hz·장시간 생존. 상세 `docs/RELEASE_PREP_BETA_6_3_4_20261225.md`.

## [2026-12-25] **Beta 6.3.3 라이브 배포** — 크로노 전투 배경 렌더링 최적화 (CMD-20261225-006 · CMD-20261225-007 자율 배포, 승찬님 #8182 위임)

- `origin/main` `72310e8` → **`bd22a39`** fast-forward 일반 push(force push 0 · 태그 삭제 0). 릴리스 커밋 **`bd22a39`** (타이틀 `Beta 6.3.2`→**`Beta 6.3.3`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.3`** 「크로노 전투 배경 렌더링 최적화」 승인 5항 · 태그 `성능` · 날짜 **`2026.12.25 06:19 KST`** `#8259` 형식).
- **변경 내용(CMD-20261225-006 · 코드 커밋 `38f365a`)**: `src/game/render.ts`(+161/−73) — `drawArena`를 `paintArena(ctx, tick, 'full'|'lower'|'upper')`로 분리, 하단 정적 레이어(배경 그라디언트·중앙 후광·시계 문자판 원 2개·눈금 60개 ~384콜/프레임)를 **비표시 480×480 `<canvas>` 1개**(모듈 싱글턴 · 0.92MB=0.88MiB 이론값 · 페이지 수명 재사용 · 폴백 시 1회만 시도)에 1회 생성 후 매 프레임 `drawImage` 1콜 복사. 분침·초침(동적)과 상단(비네트·테두리·모서리)은 기존 코드 경로·순서 그대로 실시간. `src/components/BossBattle.tsx`(+2/−2) — 크로노만 `drawArenaCached(ctx, s.tick)` 1줄. **기어 나이트는 기존 `drawArena` 경로 그대로**(`paintArena('full')` · 호출 순서/픽셀/연산 0 diff). 상단 레이어 캐시 후보(하단+상단 합성·2장)는 픽셀 차이·순서 제약으로 미채택. 변경 소스 2파일뿐(기타 보스·`sound`·`bestRecords`·`framePacer`·`effects`·`counter`·`public/audio/*`·`package.json` 0바이트 diff).
- **초기 JS(env-less)**: `index-ed4maNxK.js` **269,957 B**(gzip 82,268 B) — Beta 6.3.2와 동일 크기(추가 +516 B는 지연 공용 청크 `RotateNotice-C7TSWcuP.js` 21,720→22,236 B에만, 초기 로드 시 미포함). `PatchNotesModal-DCMN746p.js` 43,662 B(6.3.2 42,958 B + 신규 항목 704 B). CSS 38,042 B·index.html 1,745 B 동일.
- **동등성**: 동일 게임 tick 캡처 **136/136 SHA-256 픽셀 완전 일치**(480×480 PNG · 17시나리오: 불가능 1단계 t1~720·4난이도·연습 4패턴·피격/흔들림·반격 창·최종 폭주·재입장·화면 연출 OFF·모바일 320/390·무한·기어 나이트 3/3) · 게임 상태 136/136 · 전 tick 상태 digest 17/17 · 기어 나이트 Canvas 연산 0 diff. 캐시 분리 3안 비교(A 하단만 채택 · B 합성 133/136 차이 0.44~1.09% maxΔ2/반격 텍스트 그림자 Δ7 · C 반투명 2장 57.8% maxΔ3) `docs/CHRONO_ARENA_CACHE_CMD006_20261225.md` §1-2.
- **성능(기준선 → 후보 · 각 5회 중앙값 · headless Chromium)**: 크로노 Canvas 콜 **−374콜/프레임 고정 감소**(동일 tick 불가능 1단계 3,382.54→3,008.54 · **−11.06%**; P0 9초 창 4,122→3,749 −9.05%) · 모바일 모사(390×844 dpr2 CPU 4×) **FPS 48.9→56.8(+16.2%) · steps/s 48.5→56.2 · >33ms 드랍 33→10** · 저사양 모사(320×568 dpr2 CPU 6×) **FPS 31.3→38.9(+24.3%) · steps/s 31.0→38.6 · 프레임 p99 50.0→33.5ms** · 모바일 모사 Paint(CDP Trace) **16.40→12.56ms(−23.2%)** · 데스크톱 60fps·드랍 0 유지 · 콜드 캐시 생성 첫 프레임 +1.2ms(데스크톱)/+5.2ms(모바일 모사) 1회 · 캐시 1개(480×480 = 921,600 B = 0.92MB = 0.88MiB 이론적 픽셀 저장량) 고정·재입장 추가 생성 0·GC 후 heap 증가 없음.
- **검증(릴리스 커밋 `bd22a39`)**: typecheck 0 · eslint src **0 errors**(기존 warning 1) · `npm test` **22스위트 5,958건 전부 통과** · frame-pacer **64/64** · vite build 성공 · dist glitch 0 · 음원 5트랙 SHA-256 불변(mirror `dac87311…2d08dd`) · 회귀 QA **24/24**(`scripts/chronoCacheRegressionQa.mjs`) · 폴백 실패 주입 4시나리오 **7/7**(`fallback-qa.json`: `paintArena('full')` 복귀·흰 화면/오류 0·재시도 루프 없음) · 동등성 136/136.
- **GPT 검수**: `CMD-20261225-006` **`TECH_QA_ACCEPTED / CANDIDATE_A_ADOPTED / RELEASE_AUTHORIZED_AFTER_FINAL_GATES`**(A안 채택 · 패치노트 최종 5항 승인 · 배포 직전 확인 3종: 흔들림 계약 명시·폴백 실동작·메모리/모사 표현 → 처리 후 반영) → `CMD-20261225-007` Beta 6.3.3 최종 릴리스·라이브 검증 자율 배포.
- **배포**: Actions `Deploy to GitHub Pages` run **`51669655417` success**(build 06:25:05–06:25:35 KST · deploy 06:25:50–06:26:01 KST · completed 06:26:02) → Pages `index-BskMHbVu.js` 394,478 B decoded(6.3.2와 동일 크기 · `PatchNotesModal-CzahrMdY.js`) · Vercel `index-ed4maNxK.js` **269,957 B** = env-less 빌드 동일(`PatchNotesModal-DCMN746p.js`). **릴리스 게시 시작 시각(게임 내 표기) `2026.12.25 06:19 KST`**; 배포 완료 06:26:01 KST · 검증 시각은 `docs/RELEASE_PREP_BETA_6_3_3_20261225.md` §3.
- **라이브 스모크 12항목 · 34체크**(`scripts/beta633LiveQa.mjs` → `docs/data/beta-633/live/result.json` · `live/vercel/result.json`, 스크린숏 각 14장, Pages 06:29:14–06:29:37 · Vercel 06:29:41–06:30:04 KST) — **Pages·Vercel 모두 통과**: ① 타이틀 `Beta 6.3.3` · 패치노트 최상단 Beta 6.3.3 「크로노 전투 배경 렌더링 최적화」 `성능`·`2026.12.25 06:19 KST`·승인 5항·34개 항목(6.3.2 `02:01 KST` 소급 없음) ② 패치노트 미열기 청크 0·최초 열기 1·재열기 누적 1 ③ 기존 3보스 진입·진행·캐시 생성 0 ④ 크로노 불가능 진입·진행(tick 63→95) ⑤ 배경 눈금 링 금색 픽셀 1,177/18,864 · 테두리 금색 · 모서리 장식 · 프레임 변화(시곗바늘 이동) ⑥ 크로노 1차 진입 비표시 캔버스 +1 → 재입장 +0 ⑦ 모바일 390 scrollWidth 390·캔버스 358×358 뷰포트 내 ⑧ 설정 열기/닫기·최고기록 `42초` 복원 ⑨ mirror.mp3 200·950,482 B·59.350204초·5트랙 크기 유지 ⑩ 콘솔/페이지 오류 0·실패 요청 0 ⑪ DB 쓰기 0(Pages GET 9·Vercel GET 0) ⑫ Glitch 0.
- **롤백 기준 Beta 6.3.2 `3523ce2`(배포 직전 main `72310e8`)** — `git revert bd22a39 38f365a` 후 일반 push(force 없음). 미검증 유지: 사람 직접 플레이·청취·Android/iOS 실기기(모바일 모사는 headless 소프트웨어 래스터)·Firefox/WebKit·물리 120/144Hz·장시간 생존. 상세 `docs/RELEASE_PREP_BETA_6_3_3_20261225.md`.

## [2026-12-25] **Beta 6.3.2 라이브 배포** — 패치노트 로딩 최적화 (CMD-20261225-002 · CMD-20261225-003 자율 배포, 승찬님 #8182 위임)

- `origin/main` `09541c5` → **`3523ce2`** fast-forward 일반 push(force push 0 · 태그 삭제 0). 릴리스 커밋 **`b45e52a`** (타이틀 `Beta 6.3.1`→**`Beta 6.3.2`** · `PatchNotesModal.tsx` 최상단 **`Beta 6.3.2`** 「패치노트 로딩 최적화」 5항 · 태그 `성능` · 날짜 **`2026.12.25 02:01 KST`** — 실수로 `2026-12-25` 구분자로 들어간 것을 같은 분 **`3523ce2`**에서 `2026.12.25 02:01 KST`로 수정(#8259 형식 `YYYY.MM.DD HH:MM KST`) → 최종 라이브 `3523ce2`).
- **변경 내용(CMD-20261225-002)**: `PatchNotesModal`을 `React.lazy` + 동적 `import()` 청크로 분리(단독). 신규 `PatchNotesModalLoader.tsx`(로딩 UI · 오류 UI/ErrorBoundary · Promise/모듈 캐시 · 실패 URL `?retry=N` 복구 · 모달 내부 포커스 가둠 · 닫힘 후 패치노트 버튼 포커스 복원) · `TitleScreen.tsx`(로더 연결·트리거 ref) · `PatchNotesModal.tsx`(키보드 열기 시 닫기 버튼 포커스 + Beta 6.3.2 항목; 본문·순서·디자인 0). `SettingsModal`·`NicknamePreviewModal`·전투 4종·`App.tsx`·`sound`·`bestRecords`·`framePacer`·`public/audio/*` 0바이트 diff. `package.json` 미수정.
- **초기 JS(env-less)**: Beta 6.3.1 `index-C6oN6tTk.js` 303,510 B(gzip 95,029) → Beta 6.3.2 `index-DCL-jhDU.js` **269,957 B**(gzip 82,378, **−33,553 B / −11.06%**, gzip −13.31%). 지연 청크 `PatchNotesModal-XxLzQxIL.js` 42,958 B(gzip 15,312 B, 클릭 시 1회). 목표 278.51 kB 초과 달성. 미열기 사용자 패치노트 청크 요청 0 · 첫 열기 1회 · 재열기 누적 1(중복 0). 패치노트를 여는 사용자는 초기 JS+청크 약 312.3 kB(정확한 의미: 패치노트를 열지 않는 사용자의 불필요한 초기 다운로드 제거 — GPT 검수 판정).
- **검증**: typecheck 0 · eslint src 0 errors(기존 warning 1) · `npm test` **22스위트 5,958검사 전부 통과**(21스위트 5,703 + mirror-generator 255를 공식 테스트 소스 수정 없이 210+45 분할 합산) · frame-pacer 64/64 · build 성공 · dist glitch 0 · `public/audio` 5트랙 SHA-256 불변(mirror `dac87311…2d08dd` 950,482 B) · QA **11/11**(접근성·UX 10종 + 최종 접근성 경계 3항목: 로딩/오류/본문 포커스 가둠·닫힘 후 `패치노트 열기` 버튼 복원·배경 조작으로 전투 미시작; 패치노트 다이얼로그 innerText·outerHTML·스크린숏 SHA-256 기준선과 일치) · 성능 Desktop·Mobile 5회(모바일 타이틀 조작 914.8→846.4 ms −68.4 · 로딩 UI 표시 7.7/28.6 ms · 첫 열기 69.2→112.9 / 314.3→543.0 ms(+228.7, 최악 836.9) · 재열기 54.1→47.7 / 197.4→191.7 ms · 오류 0·DB 0).
- **GPT 검수**: `CMD-20261225-002` P1~P4 **`TECH_QA_ACCEPTED / AUTONOMOUS_RELEASE_READY_AFTER_FINAL_GATE`**(최적화 성과 합격 · 패치노트 5항·KST 시각 표기 승인 · 모바일 첫 열기 지연 수용) → `CMD-20261225-003` P0 접근성 경계 3항목 통과(후보 `bbce4d4` — 기준선 Beta 6.3.1 모달은 Tab이 배경 버튼으로 빠져나가던 기존 한계, 후보에서 보강) → 자율 배포.
- **배포**: Actions `Deploy to GitHub Pages` run **`51630244157` success**(build 02:01:51–02:02:12 KST · deploy 02:02:21–02:02:31 KST; 첫 push `b45e52a`의 run `51630193879`는 후속 push로 cancelled). Pages 라이브 `index--goH7TvZ.js` 394,478 B decoded(6.3.1 428,031 B 대비 −33,553 B) · Vercel `index-DCL-jhDU.js` **269,957 B** = env-less 빌드 동일. **릴리스 게시 시작 시각(게임 내 표기) `2026.12.25 02:01 KST`**; 실제 배포 완료·검증 시각은 `docs/RELEASE_PREP_BETA_6_3_2_20261225.md` §3.
- **라이브 스모크 11항목**(`scripts/beta632LiveQa.mjs` → `docs/data/beta-632/live/result.json` · `live/vercel/result.json`, 스크린숏 각 9장, Pages 02:03:44–02:04:05 · Vercel 02:04:08–02:04:28 KST) — **Pages·Vercel 모두 통과**: ① 타이틀 `Beta 6.3.2` · 패치노트 최상단 Beta 6.3.2 「패치노트 로딩 최적화」 태그 `성능`·날짜 `2026.12.25 02:01 KST`·5항 일치·33개 항목(Beta 6.3.1은 `2026.12.25` 그대로) ② 미열기 패치노트 청크 0 ③ 최초 열기 정상(청크 1회) ④ 닫기·재열기 누적 1(중복 0) ⑤ 33개 항목 유지 ⑥ 4보스 로스터·빠른 변경 후 최종 보스 1회·미러 불가능/재입장·3보스 진입 정상 ⑦ 초상화 정상 ⑧ `mirror.mp3` 200·950,482 B·59.35 s·재입장 재생 2회 ⑨ 콘솔/페이지 오류 0·실패 요청 0 ⑩ 운영 DB 쓰기 0(Pages GET 7·Vercel GET 0) ⑪ Glitch 0.
- **롤백 기준 Beta 6.3.1 `e89dc0e`(문서 `09541c5`)** — `3523ce2`·`b45e52a`와 경량화 코드(`bbce4d4`·`d283b41`) revert 후 일반 push(force 없음). 배포 후 롤백 시 Beta 6.3.2 버전 표기·신규 패치노트까지 포함해 복구 범위를 결정한다. 미검증 유지: 사람 직접 플레이·청취·실기기·Firefox/WebKit·물리 120/144Hz. 상세 `docs/RELEASE_PREP_BETA_6_3_2_20261225.md`.

- **GPT 배포 후 최종 검수: 합격 — `LIVE_VERIFIED / RELEASE_ACCEPTED / COMPLETED`** (Actions build·deploy·릴리스 `bd22a39` 변경 파일·Pages/Vercel 34/34 원자료 직접 확인 · 자율 배포 게이트 10항·배포 직전 보완 3종 합격 · 추가 수정·재배포 불필요). `CMD-20261225-007` 종료 → **다음 작업 `CMD-20261225-008` 기어 나이트 렌더링 구조 최적화 1차 — 반복 기하 경로 캐시**(기준 Beta 6.3.3 `bd22a39` · 브랜치 `tmp/gearknight-render-opt-cmd008` · worktree `/workspace/BBS_gearknight_render_cmd008` · 후보 A Path2D 우선·B 오프스크린 독립 실험 · 채택 시 Beta 6.3.4 후보) — **기록·보고만, 착수는 다음 사이클**.

## [2026-12-25] **Beta 6.3.1 라이브 배포** — 타이틀 화면 및 전투 로딩 최적화 (승찬님 00:41 KST 명시 승인)

- 승찬님 승인(**"Beta 6.3.1(48b1bd1)에 버전 표기·패치노트를 반영해 origin/main 라이브에 배포해 주세요."**)으로 `tmp/performance-entry-cmd014`를 `origin/main`에 반영: `6d0208e..e89dc0e` fast-forward 일반 push(force push 없음). 시작 전 `git fetch origin main`으로 기준 `origin/main` **`6d0208e`**(Beta 6.3.0) 유지 확인 후 진행.
- 릴리스 커밋 **`e89dc0ebb634b55f98352d6cfd83f3db12b68d5e`** — `src/components/TitleScreen.tsx` 버전 표기 `Beta 6.3.0` → **`Beta 6.3.1`**, `src/components/PatchNotesModal.tsx` 최상단에 **`Beta 6.3.1`** 「타이틀 화면 및 전투 로딩 최적화」 항목 추가(날짜 2026.12.25, 태그 `성능`, 확정 패치노트 5항: 보스 초상화 렌더링 경량화로 초기 로딩 데이터 용량 축소 · 전투에 필요한 코드 추가 분리 후 필요한 시점 로드 · 도전 버튼 입력 시 전투 준비 앞당김 · 기존 보스 외형·애니메이션·공격 패턴·난이도 불변 · 기존 음원·저장 최고 기록 유지 — "30% 단축" 등 임의 수치 없음). `src/` 변경은 이 2파일뿐(+15/−1, 로직 0), `package.json` 미수정.
- 포함 커밋: 초상화 경량 렌더러 분리 P1 `ccdc522` · 타이틀 의존성 분리 P3 `889358e` · 진입 의도 기반 사전 로딩 실험 A `48b1bd1` · 문서·증거 `fd5d242`·`5b8f135`·`e3e21f4`·`017e3ad` · 릴리스 `e89dc0e`. 보존(무변경): 기존 3보스·미러 공격/판정/밸런스/외형 · `public/audio/*` 5트랙 SHA-256 · `sound.ts`·`bestRecords.ts`·`framePacer` · Web Locks · PatchNotesModal 동적 로딩(미적용) · Glitch/Root · DB/Supabase/Vercel env.
- 로컬 검증(릴리스 커밋 `e89dc0e`): `npm run typecheck` 통과 · `npx eslint src` **0 errors**(기존 warning 1 `BossBattle.tsx:1234`) · `npm test` **22스위트 5,958검사 통과**(21스위트 5,703 일괄 + `mirror-generator` 255) · `npm run test:frame-pacer` **64/64** · `vite build` 성공 — `dist/assets/index-C6oN6tTk.js` **303,510 B**(gzip 95.20 kB) SHA-256 `7565712d8f89f91ccd8f0736722cbea918141d560fea3b3ccec0a6328d99154e`(Beta 6.3.0 382,515 B 대비 −20.65%), `index-kwkn_4ya.css` 37,947 B `0564718f…34da`, `index.html` 1,745 B `86824813…8d3a` · 지연 청크 `MirrorBattle-SLylNgzi` 53,981 B · `VoidBattle-C-ECMC5H` 48,951 B · `BossBattle-itHGBHw9` 35,141 B · `GearKnightBattle-BP8hyMbK` 32,777 B · `achievementTrackers-CmZT6tUM` 24,450 B · `RotateNotice-BRH16HTh` 21,720 B · `gearKnightCurve-CaP2730I` 4,480 B · `dist/` glitch/글리치 문자열 0 · `dist/audio` 5트랙 SHA-256 = `public/audio` 불변(mirror `dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd`, 950,482 B).
- GitHub Actions `Deploy to GitHub Pages` **`51618656546` success**(build 15:51:04–15:51:28Z · deploy 15:51:47–15:51:58Z) → https://surerjw.github.io/BBS/ 라이브 번들 **`index-CUydJTH2.js`** (decodedBodySize 428,031 B · encoded 129,800 B · transfer 130,100 B; Beta 6.3.0 라이브 `index-CniFwB-V.js` 507,018 B 대비 −15.58%, Actions 빌드는 Supabase env 포함으로 env-less 303,510 B 대비 +약 124.5 kB 공통). Vercel https://bbs-chrono.vercel.app/ 반영 확인(**`index-C6oN6tTk.js`** 303,510 B = 로컬 env-less 빌드와 바이트 동일).
- 라이브 Playwright 검증(`scripts/beta631LiveQa.mjs` → `docs/data/beta-631/live/result.json` · `docs/data/beta-631/live/vercel/result.json`, 스크린숏 각 8장) — GPT `CMD-20261224-016` 필수 9항목:
  - ① 타이틀 **`Beta 6.3.1`** · 패치노트 최상단 `Beta 6.3.1` 「타이틀 화면 및 전투 로딩 최적화」 태그 `성능`·날짜 2026.12.25·5항 문구 전부 확인 · 임의 수치 없음 ② 4보스 초상화 정상(타이틀 260×184, 로스터 카드 96×88 4장 모두 비어 있지 않은 픽셀) ③ 초기 청크 분리(콜드 742 ms 시점 보스·지연 청크 0·mp3 0 → 유휴 후 기본 선택 `BossBattle` 1종 + 의존 3종만) ④ 빠른 보스 변경(기어 나이트→보이드→미러 101 ms, 최종 `MirrorBattle` 1회만·중간 보스 0·전체 4보스 청크 각 1회·중복 0) ⑤ 미러 불가능 전투(clock 134)·패턴 연습 되받은 검격 강화형(clock 91)·기존 3보스 진입 정상 ⑥ `mirror.mp3` GET 200·950,482 B·디코드 59.350204초(2ch 44.1 kHz)·첫 진입 1회 + 재입장 1회 = 누적 2회 재생·재입장 후 `bgm=mirror`·AudioContext `running` ⑦ 콘솔 오류 0·페이지 오류 0·실패 요청 0 ⑧ 운영 DB 쓰기 0(Pages 읽기 GET 8회만, Vercel GET 0) ⑨ 로스터 4보스뿐·글리치 텍스트/번들/`__glitchBattle` 0.
  - Vercel: HTTP 200 · `Beta 6.3.1` · 패치노트 동일 · 4보스 로스터(글리치 0) · 미러 전투·재입장 BGM 2회·연습 정상 · 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0(Supabase env 미설정 안내만, 기존과 동일).
  - 스크린숏: `docs/data/beta-631/live/` 8장(`01-title-beta631` · `01b-title-beta631-version` · `02-patch-notes-beta631` · `03-boss-roster-beta631` · `04-mirror-battle-beta631` · `05-mirror-reentry-beta631` · `06-back-to-title-beta631` · `07-mirror-practice-beta631`) + `live/vercel/` 8장.
- **롤백 기준 `6d0208e`**(Beta 6.3.0, 직전 정상 라이브) / 부분 롤백 `git revert 48b1bd1 889358e ccdc522`, 릴리스 표기만 되돌리려면 `e89dc0e` revert 후 일반 push(force push 없음). 미검증 유지: 사람 직접 플레이·청취 0회 · Android/iOS 실기기 0회 · Firefox/WebKit · 물리 120/144Hz. GPT 배포 후 최종 검수 결과는 `docs/RELEASE_PREP_BETA_6_3_1_20261224.md` §9·`docs/GPT_TO_PICKLE.md` 하단 참조.
- **GPT 배포 후 최종 검수(`CMD-20261225-001`): "Beta 6.3.1 배포 검수 합격 · `LIVE_VERIFIED`"** — 릴리스 커밋 `e89dc0e`·변경 범위(타이틀·패치노트 2파일)·Actions `51618656546`·두 사이트 QA 원본을 GPT가 GitHub 연결로 직접 확인, 검수표 전 항목 합격(버전·패치노트 5항·4보스 진입·초상화·청크 분리·빠른 변경·미러 BGM 재입장·오류 0·DB 쓰기 0·Glitch 미포함). 성능 303.51 kB(−20.65%, 6.2.2 대비 −40.62%), Pages 507,018→428,031 B(−15.58%). 승찬님 새 운영 지시 #8171·#8182·#8202·#8238 **인지·적용 확정**, 마스터 자율 실행 계획서 검수 기준(12장·자율 배포 필수 게이트 10항·보류 목록·롤백) 지정. **다음 작업 `CMD-20261225-002 — PatchNotesModal 동적 로딩 최적화`(예정 버전 Beta 6.3.2, 기준 `e89dc0e`, 권장 브랜치 `tmp/performance-patchnotes-cmd002`, 초기 JS 목표 278.51 kB) — 주 에이전트 인계, 이 작업에서는 미착수.** `#8259`(패치노트 날짜+업데이트 시각 KST 표기)는 다음 패치노트 갱신부터 적용·GPT 다음 보고 시 전달 예정(Beta 6.3.1 소급 적용·재배포 안 함).
- 상세: `docs/RELEASE_PREP_BETA_6_3_1_20261224.md` §9·§10.

## [2026-12-24] **Beta 6.3.0 라이브 배포** — 거울의 수호자 미러 공격 개선 (P0~P3) (승찬님 #8007 명시 승인)

- 승찬님 승인(**"Beta 6.3.0(75fbc58)에 버전 표기·패치노트를 반영해 origin/main 라이브에 배포해 주세요."**)으로 출시 준비 브랜치 `tmp/beta-630-release-prep-cmd010`을 `origin/main`에 반영: `08a1d56..f4b255a` fast-forward 일반 push(force push 없음). 시작 전 `git fetch origin`으로 기준 `origin/main` **`08a1d56`**(Beta 6.2.3 문서) / 코드 `9ec3934` 확인 후 진행.
- 릴리스 커밋 **`f4b255ae016a6d11908e7acad98406c448ec9593`** — `src/components/TitleScreen.tsx` 버전 표기 `Beta 6.2.3` → **`Beta 6.3.0`**, `src/components/PatchNotesModal.tsx` 최상단에 **`Beta 6.3.0`** 「거울의 수호자 미러 공격 개선」 항목 추가(날짜 2026.12.24, 태그 `밸런스·수정`, 확정 패치노트 6항: 되감긴 시계(원형 탄막) 조기 소멸 개선 · 원형 탄막 지속·도달 범위 개선(탄 수·속도 증가 없음) · 되받은 검격 분할 창 300→340px(통과 폭 22→32px) · 미표시 검격 띠 수정 · 되삼킨 특이점 최대 수명(폭발탄 420f·파편 300f)과 시간표 기반 실제 지속 시간 · 다른 보스·기존 음원·기록 저장 방식 불변). `src/` 변경은 이 2파일뿐(로직 0), `package.json` 미수정.
- 포함 커밋: P0 `1489f44`(G1 렌더-판정 불일치 수정) · P1 `bc73b8e`(G1 분할 창 340px) · P2 `428f2da`(C1 수명 복원) · P3 `83f8d2b`(V1-A blast 420·shard 300 상한 복원) · 통합·게이트 문서 `eb5ecc3`·`75fbc58` · 릴리스 `f4b255a`. 보존(무변경): `public/audio/*` 5트랙 SHA-256 · 3보스 코드 · `App.tsx`/`sound.ts`/`bestRecords.ts`/60Hz 페이서 · Glitch/Preview · DB/Supabase · Vercel env · `BossPortrait` · 추가 난이도 조정 없음.
- 로컬 검증(릴리스 커밋 `f4b255a`): `npm run typecheck` 통과 · `npx eslint src` **0 errors**(기존 warning 1 `BossBattle.tsx:1234`) · `npm test` **22스위트 5,958검사 통과 — 셸 300초 제한에 따른 분할 실행을 포함한 합산 결과**(mirror-generator 255건은 공식 테스트 소스 `tests/mirrorGenerator.test.ts`를 211+44 두 조각으로 나눠 실행해 합산, 나머지 21스위트는 일괄/개별 통과; 테스트 파일 수정 없음) · `npm run test:frame-pacer` **64/64** · `vite build` 성공 — `dist/assets/index-C01was3r.js` 382.52 kB(gzip 118.79 kB) SHA-256 `9b90b01893c1bc63f73eda46789fecca0920b506f8e530b437fe65a7b8defc98`, `index-kwkn_4ya.css` 37.95 kB `0564718f…34da`, `index.html` `45583759…6e23` · 전투 청크 `BossBattle-BEnBCl_x` 35.14 kB · `GearKnightBattle-CZvKtQ1s` 32.78 kB · `VoidBattle-DaEhdBt6` 30.40 kB · `MirrorBattle-C0G_bvXl` 25.69 kB · `RotateNotice-RRL9sCzl` 12.86 kB · `gearKnightCurve-CaP2730I` 4.48 kB · `achievementTrackers-Cd48iBQc` 1.19 kB · `dist/` glitch/글리치/비밀 문자열 0 · `dist/audio` 5트랙 SHA-256 불변(mirror `dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd`, 950,482B).
- GitHub Actions `Deploy to GitHub Pages` **`51553173994` success**(build 09:13:48–09:14:14Z · deploy 09:14:22–09:14:32Z) → https://surerjw.github.io/BBS/ 라이브 번들 `index-CniFwB-V.js` 507,018B(Resource Timing decodedBodySize와 일치, last-modified 09:14:29Z, Supabase env 포함; `result.json`의 `bundle.bytes` 482,872는 문자열 길이 기준으로 측정 기준이 다름). Vercel https://bbs-chrono.vercel.app/ 반영 확인(HTTP 200 · `assets/index-C01was3r.js` SHA-256 = 로컬 env-less 빌드 `9b90b018…efc98`과 바이트 동일 · last-modified 09:16:39Z).
- 라이브 Playwright 검증(`scripts/beta630LiveQa.mjs` → `docs/data/beta-630/live/result.json` · `docs/data/beta-630/live/vercel/result.json`, 스크린숏 각 7장):
  - GitHub Pages: HTTP 200 · 타이틀 **`Beta 6.3.0`** · 패치노트 최상단 `Beta 6.3.0` 「거울의 수호자 미러 공격 개선」 태그 `밸런스·수정`·날짜 2026.12.24·6항 문구 전부 확인 · 4보스 로스터만(글리치/Glitch 0·`__glitchBattle` 없음) · **미러 불가능 전투 진입**(1단계·불가능) → 타이틀 → **미러 재입장 정상**(`mirror.mp3` GET 200 · content-length 950,482B · 본문 950,482B · 디코드 59.3502초 2ch 44.1kHz; 미러 BGM 버퍼 첫 진입 1회 + 재입장 1회 = 누적 2회, 재입장 후 `bgm=mirror`·AudioContext `running`, 재입장 시 `mirror.mp3` 200·950,482B) · 크로노·기어 나이트·보이드 진입 후 기록 없이 나가기 · **콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0**(읽기 GET 6회만) · 미러 전투 12초 60.0 fps·p95 16.7ms·25ms 초과 0.
  - Vercel `https://bbs-chrono.vercel.app/`: HTTP 200 · `Beta 6.3.0` · 패치노트 동일(6항) · 4보스 로스터(글리치 0) · 미러 불가능 진입→타이틀→재입장 BGM 2회 시작·`mirror.mp3` 200·950,482B·디코드 59.3502초 · 4보스 진입 · 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0(DB 요청 0). Supabase env 미설정으로 타이틀에 "기록을 불러올 수 없습니다." 안내만 표시(기존과 동일, 게임 정상).
  - 스크린숏: `docs/data/beta-630/live/` 7장 + `live/vercel/` 7장(`01-title-beta630` · `01b-title-beta630-version` · `02-patch-notes-beta630` · `03-boss-roster-beta630` · `04-mirror-impossible-beta630` · `05-mirror-reentry-beta630` · `06-back-to-title-beta630`).
- **롤백 기준 `08a1d56`**(Beta 6.2.3 문서) / **`9ec3934`**(Beta 6.2.3 릴리스 코드) — revert 후 일반 push(force push 없음). 미러 밸런스만 되돌릴 때는 P3→P2→P1→P0 순 revert + 릴리스 커밋 revert. 미검증 유지: 사람 직접 플레이·청취 0회 · Android/iOS 실기기 0회 · Firefox/WebKit · 물리 120/144Hz. 폭주 V1 복제 20f는 현재 설계상 허용된 한계로 유지(추가 재설계 보류).
- **GPT 배포 후 최종 검수(`CMD-20261224-012`): "Beta 6.3.0 최종 배포 검수 — 라이브 배포 완료 · 최종 기술 검수 합격"** — *"피클, Beta 6.3.0 라이브 배포를 최종 합격으로 판정한다. 롤백이나 긴급 수정이 필요한 중대한 결함은 현재 보고 및 확인한 증거에서 발견되지 않았다."* GPT가 GitHub 커밋 비교(`75fbc58`↔`f4b255a` 변경은 `TitleScreen.tsx`·`PatchNotesModal.tsx`뿐)·Actions 빌드/배포 성공(`f4b255a`·`c78a141`)·두 사이트 라이브 QA 원본 JSON을 직접 확인. 검수표 전 항목 합격(승인 범위·버전 표기·패치노트 6항·TypeScript·ESLint·5,958검사 보고·프레임 페이서 64/64·기존 3보스·음원 5트랙·운영 DB 쓰기 0·Glitch/Root 미포함). 성능: 초기 JS 로컬 빌드 511.10(Beta 6.2.2) → 379.53(6.2.3) → **382.52 kB(6.3.0)**, 최적화 이전 대비 약 25.2% 감소 유지. 남은 확인 사항(문서 유지, 별도 코드 수정·재배포 불필요): 5,958검사 분할 실행 합산 명시 · Pages 507,018B는 decodedBodySize 기준(`bundle.bytes`와 구분) · 폭주 V1 복제 20f 허용 한계 유지 · 사람 플레이·청취·실기기·Firefox/WebKit·120/144Hz 미완료. **다음 작업 `CMD-20261224-012`**: 미러 난이도 임의 추가 상향 금지, 승찬님 직접 플레이 피드백 기준으로 C1 하단 도달·G1 검격 간격·V1 위협·M1 균열·복합 공격·전체 난이도·불가능/폭주·최적화 확인 후 추가 조정 결정. 우선순위: Beta 6.3.0 배포·기술 검수 완료 → 미러 사용자 플레이 검수(피드백 대기) → 미러 추가 밸런스 조정(피드백 후) → BossPortrait 경량화 보류 → Glitch 밸런스·콘텐츠 개발.

## [2026-12-24] **Beta 6.2.3 라이브 배포** — 통합(후보 B 코드 스플리팅+선택 보스 사전 로딩 + BGM P0 재입장 무음 수정·P1 다운로드 경쟁 개선) (승찬님 #7888 명시 승인)

- 승찬님 승인(**"후보 B + BGM P0+P1 통합 후보(4bae6ce)를 Beta 6.2.3으로 origin/main 라이브에 배포해 주세요."**)로 통합 후보 `4bae6ce`를 `origin/main`에 반영: `e1e5748..9ec3934` fast-forward 일반 push(force push 없음). 릴리스 커밋 **`9ec3934811e3c1db311e3b6973b085517f0993eb`** — `src/components/TitleScreen.tsx` 버전 표기 `Beta 6.2.2` → **`Beta 6.2.3`**, `src/components/PatchNotesModal.tsx` 최상단에 **`Beta 6.2.3`** 「게임 로딩 및 사운드 성능 개선」 항목 추가(날짜 2026.12.24, 태그 `성능·안정성`). GPT 권장 패치노트 7항 그대로: 게임 성능(필요한 보스의 전투 코드만 불러오도록 개선 · 선택한 보스의 전투 코드를 미리 준비하여 전투 진입 대기 시간 단축 · 네트워크 문제로 불러오지 못했을 때 복구) + 사운드 안정성(전투 재진입 시 BGM 무음 문제 수정 · 사용하지 않는 배경 음악 불필요한 다운로드 감소 · 느린 네트워크에서 더 효율적으로 불러오기) + 기존 콘텐츠 유지(보스 공격 패턴, 난이도, 기존 음원 및 기록 저장 방식 변경 없음). `src/` 변경은 이 2파일뿐(로직 0).
- 포함 커밋(후보 B → 통합): `f510f95`(후보 A `React.lazy` 전투 4종 분리)·`060ed82`(후보 B 선택 보스 1종 사전 로딩)·`a03b4d7`(BGM P0 재입장 무음 수정)·`c25721c`(BGM P1 700ms 유예 취소·다운로드 경쟁 개선)·`fff9f0d`(테스트 139건·통합 QA)·`4bae6ce`(문서). 보존(무변경): 후보 A `89b023e` · 후보 B `e69d475` · BGM 단독 `42b6169` · Glitch 후보/Preview · `public/audio/*` 5트랙 · DB/Supabase · Vercel env · 보스 공격 패턴·난이도·기록/Web Locks·60Hz 페이서·`BossPortrait`. `CMD-20261224-007`(`BossPortrait` 분리)은 이번 배포에 섞지 않음.
- 로컬 검증(릴리스 커밋 `9ec3934`): `npm run typecheck` 통과 · `npx eslint src` **0 errors**(기존 warning 1 `BossBattle.tsx:1234`) · `npm test` **22스위트 5,783검사 통과** · `npm run test:frame-pacer` **64/64** · `vite build` 성공 — `dist/assets/index-B2F-Q13C.js` 379.53 kB(gzip 118.05 kB) SHA-256 `01d27f392965324e78dfdcb569202c82c0c86c3a49516ae0f5e4c3be6cfaa82b`, `index-kwkn_4ya.css` 37.95 kB `0564718f…a34da`, `index.html` `d0ac0c96…bfe` · 전투 청크 `BossBattle-DdgSMIdt` 35.14 kB · `GearKnightBattle-B5snWLnQ` 32.78 kB · `VoidBattle-BEoBhdua` 30.40 kB · `MirrorBattle-DswpLgRp` 25.69 kB · `RotateNotice-Bawga-xs` 12.86 kB · `gearKnightCurve-CaP2730I` 4.48 kB · `achievementTrackers-Cd48iBQc` 1.19 kB · `dist/` glitch/글리치/비밀 문자열 0 · `dist/audio` 5트랙 SHA-256 Beta 6.2.2 기준선 불변(mirror `dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd`, 950,482B).
- GitHub Actions `Deploy to GitHub Pages` **`51517256620` success**(build 05:24:10Z·deploy 05:24:26Z) → https://surerjw.github.io/BBS/ 라이브 번들 `index-CKrsKUWu.js` 480,804B. Vercel https://bbs-chrono.vercel.app/ 반영 확인(HTTP 200 · last-modified 05:24:41Z · `index-B2F-Q13C.js` = 로컬 env-less 빌드와 동일).
- 라이브 Playwright 검증(`scripts/beta623LiveQa.mjs` → `docs/data/beta-623/live/result.json` · `docs/data/beta-623/live/vercel/result.json`, 스크린숏 각 7장):
  - GitHub Pages: HTTP 200 · 타이틀 **`Beta 6.2.3`** · 패치노트 최상단 `Beta 6.2.3` 「게임 로딩 및 사운드 성능 개선」 7항+날짜 2026.12.24 확인 · 4보스 로스터만(글리치/Glitch 0·`__glitchBattle` 없음) · **미러 진입 → 타이틀 → 미러 재입장 정상**(`mirror.mp3` GET 200·content-length 950,482B·본문 950,482B·디코드 59.3502초 2ch 44.1kHz; 미러 BGM 버퍼 시작 첫 진입 1회 + 재입장 1회 = 2회, 재입장 후 `bgm=mirror`·AudioContext `running`, 재입장 시 `mirror.mp3` 200·950,482B) · 미러·크로노·기어 나이트·보이드 진입 후 기록 없이 나가기 · **콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0**(읽기 GET 6회만) · 미러 전투 12초 60.1 fps·p95 16.7ms·25ms 초과 0.
  - Vercel `https://bbs-chrono.vercel.app/`: HTTP 200 · `Beta 6.2.3` · 패치노트 동일 · 4보스 로스터(글리치 0) · 미러 1차 진입→타이틀→재입장 BGM 2회 시작·`mirror.mp3` 200·950,482B·디코드 59.35초 · 4보스 진입 · 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0(DB 요청 0).
  - 스크린숏: `docs/data/beta-623/live/` 7장 + `live/vercel/` 7장(`01-title-beta623` · `01b-title-beta623-version` · `02-patch-notes-beta623` · `03-boss-roster-beta623` · `04-mirror-beta623` · `05-mirror-reentry-beta623` · `06-back-to-title-beta623`).
- **롤백 기준 `e1e5748`**(Beta 6.2.2) — revert 후 일반 push(force push 없음). 미검증 유지: 사람 직접 플레이·청취 0회 · Android/iOS 실기기 0회 · Firefox/WebKit · 물리 120/144Hz.
- **GPT 배포 후 최종 검수(CMD-20261224-009): "Beta 6.2.3 통합 배포 최종 검수 — 라이브 배포 최종 합격"** — GPT가 GitHub에서 변경 파일(`App.tsx`·`TitleScreen.tsx`·`PatchNotesModal.tsx`·`sound.ts`)·fast-forward·Actions `51517256620` Build·Deploy 성공을 직접 확인, *"통합 성능 최적화 및 BGM 안정성 패치의 개발·검수·배포 완료를 인정할게."* 검수표: 사용자 승인 범위 일치·코드 스플리팅 및 선택 보스 사전 로딩·BGM 재입장 정상 재생·미러 BGM 59.4초 유지·기존 4보스 및 전투 판정 유지·Web Locks 및 기록 정책 유지·Glitch·Root 미포함·BossPortrait 후속 최적화 미포함 합격 / 사람 직접 플레이 및 청취 미검증. *"기존에 계획했던 Beta 6.2.4 BGM 개선 작업은 Beta 6.2.3에 통합하여 배포했으므로 별도의 추가 배포가 필요하지 않아."* **최종 결정: Beta 6.2.3 배포 합격 및 완료 처리.** 다음 작업 CMD-20261224-009: Mirror Beta 6.3.0 난이도 개선(기준 `9ec3934`, Beta 6.2.3 코드 스플리팅·BGM 개선 유지, G1 렌더-판정 정합·G1 간격 340px·C1 수명 복원 등, Beta 6.3.0 후보·배포는 재검수와 승찬님 별도 승인 후) — BossPortrait 경량화는 일시 보류.

## [2026-12-24] **Beta 6.2.2 라이브 배포** — 미러 보스 BGM 59.4초 풀버전 교체 (승찬님 #7685 명시 승인)

- 승찬님 승인(**"오 바로 이 느낌이야 높고 가볍지만 보스전 답게 뭔가 섬뜩한 느낌. 이걸로 일단 바꾸자"**)으로 `downloads/mirror-original-full.mp3`(2026-12-13 원본의 59.35초 풀버전)로 `public/audio/mirror.mp3`를 교체해 `origin/main`에 반영: `a6d159f..a7cdcd7` fast-forward 일반 push(force push 없음). 릴리스 커밋 `a7cdcd7` — `src/components/TitleScreen.tsx` 버전 표기 `Beta 6.2.1` → **`Beta 6.2.2`**, `src/components/PatchNotesModal.tsx` 최상단에 `Beta 6.2.2` 「미러 보스 BGM 확장」 항목 추가(기존 16초 루프를 59.4초 원본 풀버전으로 교체 · 다른 보스 BGM·전투·판정·난이도 무변경 · 기록 저장 구조 유지). 변경은 이 3파일뿐이며 게임 코드·판정·밸런스·Web Locks·Glitch·Root·DB·Vercel env 변경 0.
- **mirror.mp3**: 192,827B(16.0초) → **950,482B(59.350204초)** · SHA-256 `dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd` · 128 kbps CBR 44.1kHz stereo · ebur128 I −14.9 LUFS · true peak −1.4 dBFS. 기존 4트랙(chrono·gearknight·title 1,393,101B, void 2,148,765B) SHA-256 불변.
- 로컬 검증(릴리스 커밋 `a7cdcd7`): typecheck 통과 · eslint `src` 0 errors(기존 warning 1) · `npm test` **21스위트 5,644검사** 통과 · build 성공 — `dist/assets/index-DtPNZUPs.js` 511,101B(gzip 150.70 kB) SHA-256 `99c3a5068155667dccc81c91d341a8a28c483b41127fa4e1ff67e4663715a65e`, `dist/assets/index-DUogHkic.css` `136a91c8…0ee6`(동일), `dist/index.html` 1,745B `93d67d53…fc96` · `dist/` glitch/글리치/비밀 문자열 0 · `dist/audio` 5트랙만 · dist mirror.mp3 59.350초.
- GitHub Actions `Deploy to GitHub Pages` **`51379366006` success**(build·deploy 모두 success) → https://surerjw.github.io/BBS/ (라이브 번들 `index-DT2WVp8L.js` 606,128B).
- 라이브 Playwright 검증(`scripts/beta622LiveQa.mjs` → `docs/data/beta-622/live/result.json`·`vercel/result.json`, 스크린숏 각 6장):
  - GitHub Pages: HTTP 200 · 타이틀 **`Beta 6.2.2`** · 패치노트 최상단 `Beta 6.2.2` 「미러 보스 BGM 확장」 · 4보스 로스터만(글리치/Glitch 0·`__glitchBattle` 없음) · **미러 진입 → `mirror.mp3` GET 200 · content-length 950,482B · 본문 950,482B · 디코드 59.3502초(2ch 44.1kHz)** · 4보스 진입 · **콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0**(읽기 GET 5회만).
  - Vercel `https://bbs-chrono.vercel.app/`: HTTP 200 · `Beta 6.2.2` · 패치노트 동일 · 4보스 로스터 · mirror.mp3 200·950,482B·디코드 59.3502초 · 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0(Supabase env 미설정 안내만, 기존과 동일).
  - 스크린숏: `docs/data/beta-622/live/` 6장 + `vercel/` 6장(`01-title-beta622` ~ `05-back-to-title-beta622`).
- **무게/성능 실측(승찬님 #7701 지시, 코드 변경 0)** — 상세 `docs/PERFORMANCE_622_WEIGHT_PERF_20261224.md`, 증거 `docs/data/beta-622/weight/result.json`: 오디오 5트랙 **7,278,550B(7.28 MB)**, mirror +757,655B(오디오 전체 +11.6%) · 프리로드 없음(콜드 로딩 오디오 요청 0), 첫 제스처 후 트랙별 온디맨드·1곡만 보관 · 디코드 PCM mirror **19.97 MiB**(16초 5.38 MiB → **+14.59 MiB**), void 30.01 MiB, title/chrono/gearknight 29.27 MiB · JS `index-DtPNZUPs.js` 511,101B(gzip 150.70 kB) 단일 청크·전투 컴포넌트 4종 정적 import(코드 스플리팅 없음) · 라이브 미러 전투 30초 **60 fps**·p99 16.8 ms·25 ms 초과 0회·CDP JS heap 4.26–6.04 MiB 추세 없음(headless Chromium 참고값). 판단: mirror 교체 부담은 작고(미러 진입 시에만 로드, 다른 트랙보다 작음), 실제 개선 여지는 초기 JS 코드 스플리팅.
- 미검증 유지: 사람 청취·직접 플레이 0회 · Android/iOS 실기기 0회 · Firefox/WebKit · 물리 120/144Hz. 롤백 기준 `a6d159f`(Beta 6.2.1, revert 후 push·force push 없음; 이전 mirror.mp3는 `62178a2` 시점 16초 192,827B).
- **GPT 최종 검수(CMD-20261224-003): "Beta 6.2.2 최종 검수 및 최적화 계획 / Beta 6.2.2 배포 검수 합격"** — GitHub 변경 파일·Actions 결과·`App.tsx` 정적 import 구조 직접 확인, *"승찬님이 승인한 미러 BGM을 그대로 적용했으므로 이번 배포는 합격으로 처리할게."* 미러 BGM 59.4초 현재 음원 그대로 유지(재압축 금지). 단위 정정: PCM 5.38→19.97 MiB = +14.59 MiB. **다음 작업 CMD-20261224-003 — 게임 성능 최적화(로컬 구현 진행)**: P0 Beta 6.2.2 기준 독립 로컬 후보(`tmp/performance-optimization-622`)에서 서버 60fps+CPU·네트워크 제한 모바일 모사 환경 최소 5회 기준선 비교 / P1 `React.lazy`+동적 import 보스별 코드 스플리팅(우선 구현, 초기 JS 전송량 20% 이상 감소는 목표, 판정·게임 수치 0줄 변경, 불필요 보스 청크 요청 0, 콘솔·페이지 오류 0, 운영 DB 요청 0, 실제 main 반영·배포는 재검수와 승찬님 승인 이후). 다음 작업 순서: ① 초기 로딩·코드 스플리팅 최적화 ② Mirror 난이도·새 BGM 사용자 평가 ③ Glitch 직접 플레이·사운드 평가 ④ Glitch 전용 BGM 이용 조건 확인 ⑤ Glitch 후속 콘텐츠. Glitch 보호 Preview 동기화는 별도 승인 후.

## [2026-12-23] **Beta 6.2.1 라이브 배포** — Web Locks 기록 저장 안정성 (승찬님 #7438 명시 승인)

- 승찬님 승인(**"Beta 6.2.1 독립 배포 후보를 origin/main 라이브에 배포해 주세요."**)으로 `tmp/release-weblocks-cmd005-20261223`를 `origin/main`에 반영: `0995204..62178a2` fast-forward 일반 push(force push 없음). 릴리스 커밋 `62178a2` — `src/components/TitleScreen.tsx` 버전 표기 `Beta 6.2.0` → **`Beta 6.2.1`**, `src/components/PatchNotesModal.tsx` 최상단에 `Beta 6.2.1` 「기록 저장 안정성 개선」 항목 추가(GPT 권장 문구: 여러 탭 동시 플레이 최고 기록 저장 경합 개선 · 저장 지연/임시 보관 상태 표시 · 기존 최고 기록과 저장 형식 유지 · 업데이트 이전에 열어 둔 게임 탭 새로고침 권장). 코드 변경은 이 2파일뿐이며 배포 대상 Web Locks 코드 `ec6b43e` 유지.
- 포함: Web Locks fail-closed 기록 직렬화(`src/lib/bestRecords.ts`), 4보스 결과 화면·타이틀의 `저장 대기 중`/`이 탭에만 보관 중` 표시, `tests/recordsWebLocks.test.ts`(197검사), `scripts/webLocksRecordsQa.mjs`(45/45), `scripts/webLocksCompatQa.mjs`(37/37), 라이브 검증 `scripts/beta621LiveQa.mjs`. Glitch·전용 음원·Root·Mirror 밸런스·DB·Vercel env 변경 0.
- 로컬 검증(릴리스 커밋 `62178a2`): typecheck 통과 · eslint `src` 0 errors(기존 warning 1) · `npm test` **21스위트 5,644검사** · `npm run test:frame-pacer` 64/64 · build 성공 — `dist/assets/index-Bq4d2dgI.js` 510,603B(gzip 150.58kB) SHA-256 `65cf907c6e1d43ebc67608c74cc6f0adcdefd15efa8972ee86385274d0d0e7f2`, `dist/assets/index-DUogHkic.css` `136a91c8…0ee6`(동일), `dist/index.html` `f8c78938545d9595b005ba74a897f52042370d7b2af9ac55ace682d3530ec1da` · `dist/` glitch/글리치/비밀 문자열 0 · `dist/audio` 기존 5트랙만(`glitch.mp3` 없음).
- GitHub Actions `Deploy to GitHub Pages` **`51349871226` success**(build·deploy 모두 success) → 라이브 https://surerjw.github.io/BBS/ (Actions 빌드 `index-iClr89Ol.js` 605,864B, Supabase env 포함).
- 라이브 Playwright 검증(`scripts/beta621LiveQa.mjs` → `docs/data/beta-621/live/result.json` · `docs/data/beta-621/live/vercel/result.json`, 스크린숏 각 6장):
  - GitHub Pages: HTTP 200 · 타이틀 **`Beta 6.2.1`** · 패치노트 최상단 `Beta 6.2.1` 「기록 저장 안정성 개선」(GPT 권장 문구 5항 확인) · 4보스 로스터만(크로노·기어 나이트·보이드·미러, `글리치`/`Glitch` 텍스트 0 · `__glitchBattle` 없음) · 미러·크로노·기어 나이트·보이드 전투 진입 후 기록 없이 나가기 · **콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0**(읽기 GET 6회만) · 라이브 번들에 `Beta 6.2.1` · `clocktower.records.best.v1` · `이 탭에만 보관 중` · `저장 대기 중` 포함 · glitch 0.
  - Vercel `https://bbs-chrono.vercel.app/`: HTTP 200 · 타이틀 `Beta 6.2.1` · 패치노트 동일 · 4보스 로스터(글리치 0) · 4보스 진입 · 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0. Supabase env 미설정으로 타이틀에 "기록을 불러올 수 없습니다." 안내만 표시(기존과 동일, 게임 정상).
- 미검증 유지: 사람 직접 플레이 0판 · Android/iOS 실기기 · Firefox/WebKit · 사운드 청취 · 물리 120/144Hz. 롤백 기준 `36e5be1`(Beta 6.2.0) — 저장 키·포맷 동일로 무손실 복귀(revert 후 push, force push 없음).
- **GPT 최종 검수(CMD-20261223-009): "Beta 6.2.1 라이브 배포 최종 검수 합격"** — 커밋 `62178a2`·Actions `51349871226`을 GPT가 GitHub에서 직접 조회해 확인, "Web Locks 개발 및 배포 작업은 완료 처리해도 좋아." 남은 주의 사항(미지원 환경 경합 가능·메모리 대기 기록 소멸 가능·롤백 시 구버전 경합 재발 가능·Vercel 운영 DB 미연결은 패치 범위 아님)은 문서 유지. 릴리스 패키지 상태 `DEPLOYED_VERIFIED`(`docs/RELEASE_PACKAGE_BETA_6_2_1_20261223.md` §8). 다음 작업 CMD-20261223-009: P0 릴리스 종료 처리 / P1 Glitch 통합 후보 Beta 6.2.1 기준 동기화 / P2 Glitch 사용자 플레이 준비.

## [2026-12-23] CMD-20261223-007 — **Beta 6.2.1 독립 배포 준비 패키지** (문서 전용 · 코드 0줄 · `RELEASE_APPROVAL_PENDING`)

- 독립 후보 `tmp/release-weblocks-cmd005-20261223` / `/workspace/BBS_release_weblocks_cmd005` — 배포 대상 코드 `ec6b43e` 유지, `src/` 0줄·자동 QA 재실행 0·원격 쓰기·배포 0. 현물 빌드 해시 재확인: `dist/assets/index-DbrMjbru.js` 509,325 bytes SHA-256 `032a1e4e329a1faac37cefabef302ec39c626e7411a7b2fec8bbbf4acc3e51df` · css `index-DUogHkic.css` `136a91c8d59efac94cc096f0b7a3cf7ff1e047aa9c3c953b200ea3ffc05f0ee6` · `dist/index.html` `c01af7e3aa117531f687d015c232aa996e1829fecadbf8c1fe3274155cc25503` (CMD-005/006과 바이트 동일). `dist/audio/` 기존 5트랙만·glitch/비밀 문자열 0.
- 신규 문서 `docs/RELEASE_PACKAGE_BETA_6_2_1_20261223.md`: 배포 대상 코드 `ec6b43e`·최종 빌드 SHA-256·CMD-005/006 기술 검수 증거(단위 197·Chromium 45/45·호환성 37/37·전체 5,644검사·frame-pacer 64/64)·GPT 최종 검수 인용·**Beta 6.2.1 패치노트 초안**(GPT 권장 문구) ·기존 탭 새로고침 안내·승인 후 배포 절차(`origin/main` 머지·푸시·GitHub Pages 배포·라이브 스모크)·롤백 절차(`36e5be1` 무손실 복귀 — 저장 키·포맷 동일)·기존 4보스 로직·밸런스 불변 체크리스트·승인 옵션 요약(1줄 추천: Beta 6.2.1 독립 배포 먼저).
- 문서 정합성(버전·SHA·상태·cap 48): `docs/RELEASE_CANDIDATE_WEBLOCKS_20261223.md` §7 추가, `docs/DEVELOPMENT_ROADMAP.md` 맨 위 갱신, 이 항목. 버전 표기 후보 **`Beta 6.2.1`**(현재 코드 표기 `Beta 6.2.0`, 코드 반영은 승인 후), 상태 **`RELEASE_APPROVAL_PENDING`**(이 독립 후보) / **`PREVIEW_PUBLISH_PREP_COMPLETE`**(통합 후보 C `73ae4ef` — 후보 C 워크트리 `docs/GLITCH_PREVIEW_PUBLISH_PREP_20261223.md`), cap 48 정정값(실효 **12키**, Glitch 1차 포함 **15키**, 상한 48 유지·정리 0)으로 통일.
- 미변경: `origin/main`·`origin/glitch-v1`·보호 Preview·Vercel env·Supabase 운영 DB·과거 기록 0. 미검증: Firefox/WebKit·실기기·운영 env 빌드 스모크·사람 직접 플레이. **GPT 최종 검수(CMD-20261223-007): 모든 로컬 준비 완료·승찬님 승인/직접 플레이 대기 최종 확정(CMD-20261223-008, `LOCAL_PREPARATION_COMPLETE`/`USER_APPROVAL_PENDING`, 추가 로컬 개발 작업 없음·후보 보존).** 음원 이용 조건=확인 필요, Preview 운영 DB 분리=게시 전 확인으로 유지.

## [2026-12-23] CMD-20261223-006 Web Locks 최종 호환성 검수 — 경계 테스트·구버전 공존·cap 48 재검토 (코드 변경 0 · 로컬 격리·미배포 · `RELEASE_APPROVAL_PENDING`)

- 후보: 독립 릴리스 후보 `tmp/release-weblocks-cmd005-20261223` / `/workspace/BBS_release_weblocks_cmd005` (`ec6b43e` 코드 유지). **`src/` 0줄** — 빌드 `index-DbrMjbru.js` SHA-256 `032a1e4e…51df`·css `136a91c8…0ee6`·`index.html` `c01af7e3…5503`가 CMD-005와 바이트 동일. 추가한 것은 테스트(`tests/recordsWebLocks.test.ts` 155→**197검사**), `scripts/webLocksCompatQa.mjs`(신규 37검사), 증거 `docs/data/weblocks-20261223-cmd006-release/result.json`, 문서뿐.
- **P0 락 재시도 경계·탭 종료(합격)**: ① 락 획득 직전 같은 키 새 최고 기록이 `pendingOps`를 교체해도 이전 콜백(정상 grant·1,000ms 타임아웃 뒤 늦은 grant)이 새 op를 제거하지 않음 — `batch = pendingOps.slice()`+id 기반 제거, 단위 §17 커밋 순서 40,000→50,000 각 1회·이중/무락 0. ② 두 탭 모두 quota 실패 → 동시 복구: 독립 모듈 인스턴스 2개 단위 §18 + Chromium S6(두 탭 "이 탭에만 보관 중"·영구 파일 시드만·성공 쓰기 0 → 복구 후 탭마다 1회 총 2회·최댓값 42,383 1건·시드 보존). ③ 실제 락 점유 탭 `page.close()` 종료 후 대기 탭이 재획득해 저장 완료(Chromium S7, 종료 전 무락 쓰기 0) / 자동 재시도 6회 소진 뒤에는 종료만으로 자동 재개하지 않고 탭 복귀 focus에서 재개되어 저장(S7b, 한계 명시).
- **P1 구버전(Beta 6.2.0 `36e5be1` 로컬 빌드)·신버전 공존(Chromium S8)**: 구버전 탭은 같은 키·포맷에 동기 RMW 저장(락 호출 0) / 구버전 탭의 무락 커밋 77,777을 신버전 탭이 락 안 재읽기·병합으로 보존(덮어쓰기 0·결과 화면 `최고 기록 1:17` 수렴) / 두 탭 모두 새로고침 후 같은 파일 로드·타이틀에 `최고 생존 1:17` 표시·오류 0. 구버전 탭 경합의 좁은 stale 창은 호환성 한계로 기록. 업데이트 안내 문구 정리(강제 새로고침·강제 종료·초기화 구현 0).
- **P1 cap 48 재검토(조사·설계만, 정책 변경 0)**: `toLaunch`상 유효 `(mode,difficulty)`는 보스당 5개(normal×easy/normal/hard, impossible×impossible, endless×impossible). `submitRun` 호출부 기준 실제 도달 키는 크로노 1 + 기어 나이트 1 + 보이드 5 + 미러 5 = **12키**(모두 `survival`; `clearTime` 생성 경로 0). 전 보스 5조합 가정 상한 20키, 통합 후보 C의 Glitch 1차(normal 3난이도) 포함 15키(전 모드 확장 시 17키) — **48 미만으로 Glitch 출시 시 기록 정리 0**. 상한·정리 정책 변경 없음.
- **P2 Firefox·WebKit**: 로컬 Playwright 바이너리 없음(chromium만 설치) → **미검증 기록**, 실행 시도·반복 안 함. 실기기 미검증 유지.
- 검증: typecheck 통과 · eslint `src` 0 errors(기존 warning 1) · `npm test` **21스위트 5,644검사** · frame-pacer 64/64 · build 해시 불변 · `bossIdFormatCheck` 4보스 · `webLocksCompatQa` **37/37**(162.1s, 외부 도메인/DB 요청 0) · 기존 `webLocksRecordsQa` 45/45·`multiTabRecordsQa` 8/8·`recordsIntegrityQa[mirror]` 15/15는 같은 dist 해시로 재사용.
- 상태: **`RELEASE_APPROVAL_PENDING`** — GPT 최종 검수에서 Web Locks 기술 개발 종료·`RELEASE_APPROVAL_PENDING` 전환 승인(중대 신규 결함 없음·cap 48 유지·`clearTime` 신규 경로 금지 확정). `origin/main` 머지·푸시·라이브 배포는 승찬님 명시 승인 대기(Beta 6.2.1 독립 배포 권장). 다음 작업 CMD-20261223-007은 `docs/GPT_TO_PICKLE.md` 하단. 상세 `docs/RELEASE_CANDIDATE_WEBLOCKS_20261223.md` §6~§6.9.

## [2026-12-23] 독립 릴리스 후보 리허설 — Web Locks 기록 직렬화·fail-closed (CMD-20261223-005 P2, 로컬 격리·미배포)

- 기준 `origin/main` `0995204`(Beta 6.2.0 코드 `36e5be1` + 문서) 위에 **Web Locks 기록 변경만** 올린 독립 후보. worktree `/workspace/BBS_release_weblocks_cmd005` · 브랜치 `tmp/release-weblocks-cmd005-20261223`. Glitch·전용 음원·미승인 모드/스크립트 혼입 0(`dist/` glitch 문자열 0, `dist/audio` 기존 5트랙만).
- 포함: `src/lib/bestRecords.ts`(락 안 read-merge-write, **타임아웃·거부·상태 불명확 시 무락 쓰기 금지**·pending 유지·제한적 backoff 5회·자연 이벤트 재시도, quota 보호, 상위 schemaVersion 읽기 전용, `markSynced` syncId 경계, 구버전 누락 syncId 안정 ID), 4보스 무한 결과 화면+TitleScreen의 **'저장 대기 중/이 탭에만 보관 중'** 최소 표시와 동일 탭 알림 수렴, `tests/recordsWebLocks.test.ts`(155검사), `scripts/webLocksRecordsQa.mjs`(45검사), `package.json` test 스크립트만. 저장 키·포맷·산식·cap 48 유지(마이그레이션 0), 4보스 외 id 거부 유지.
- 검증: typecheck 통과 · eslint `src` 오류 0(기존 경고 1) · **21스위트 5,602검사**(기존 main 5,447 + 155) · frame-pacer 64/64 · build `index-DbrMjbru.js` 509.33kB(gzip 150.20kB, SHA-256 `032a1e4e…51df`) · css `index-DUogHkic.css` SHA-256 `136a91c8…0ee6` · `bossIdFormatCheck` 4보스 통과 · `webLocksRecordsQa` **45/45**(락 보유/타임아웃/복구·무락 쓰기 0·최댓값 병합·타이틀 pending 해소·외부/DB 요청 0) · `multiTabRecordsQa` 8/8 · `recordsIntegrityQa[mirror]` 15/15. 증거 `docs/data/weblocks-20261223-cmd005-release/`.
- 미배포·`origin/main` 무변경. 승인 범위: 통합 후보 C(Glitch·음원 포함, `c7e41f3`)와 별개 후보. 상세 `docs/RELEASE_CANDIDATE_WEBLOCKS_20261223.md`.
- 미검증: 실기기·Firefox/WebKit/Safari·물리 120/144Hz·운영 env 포함 빌드 스모크·사람 직접 플레이. 타임아웃 중 새로고침/탭 종료 시 미커밋 pending 소멸 가능.

## [2026-12-22] **Beta 6.2.0 라이브 배포** — 후보 B(Mirror 난이도 상향 + 공통 안정성 5종 + 경계① repeat 가드) (승찬님 명시 승인)

- 승찬님 승인("후보 B를 origin/main 라이브에 바로 배포해 주세요.")으로 후보 B `tmp/candidate-b-mirror-620-stability-20261222`를 `origin/main`에 반영: `d1b2a71..36e5be1` (릴리스 커밋 `36e5be1`, 병합 커밋 `a196e16`에서 최신 `origin/main` `d1b2a71` 문서 이력 보존). force push 없음.
- 변경: `src/components/TitleScreen.tsx` 우하단 `Beta 6.1.0` → **`Beta 6.2.0`**, `src/components/PatchNotesModal.tsx` 최상단에 `Beta 6.2.0` 항목 추가("미러 난이도 상향 + 60Hz 고정 페이싱·안정성 개선", **매 반격 창마다 새 유효 입력 필요·키 자동 반복(repeat) 무시** 안내 포함), 라이브 검증 스크립트 `scripts/mirrorLiveQa620.mjs`·`docs/data/mirror-620/live/` 추가.
- 포함(후보 B): Mirror Beta 6.2.0(Chrono 기준 난이도 상향, 불가능 1·2 보완) · 공통 60Hz 고정 페이싱 · P0-A 3보스 고주파 점멸/공용 무적 12f·α0.55 · P0-B Chrono 반격 단일 소비 · P1-A 입력 고착 해제 · P1-B 사운드 RNG 분리 · 경계① repeat 가드(4보스) · `vercel.json` rewrite · Supabase 무효 env 가드 · localStorage 기록 복구. **Glitch v1·Root·DB 구조/데이터·Vercel env/보호 변경 0**.
- 로컬 검증(릴리스 커밋 `36e5be1`): typecheck 통과 · eslint `src` 오류 0(기존 경고 1) · 전체 **5,447검사**(20스위트) 통과 · `test:frame-pacer` **64검사** 통과 · build 성공 `dist/assets/index-B_Wf5fTG.js` 499.87kB(gzip 146.61kB) · `dist/`에서 `glitch`/`글리치` 0건·비밀 문자열 0건.
- GitHub Actions Pages **`51023535606` success**(build·deploy 모두 success) → 라이브 https://surerjw.github.io/BBS/ (Actions 빌드 `index-CdUM255t.js` 625.50kB/gzip 181.06kB — Supabase env 포함 빌드).
- 라이브 Playwright 검증(`scripts/mirrorLiveQa620.mjs` → `docs/data/mirror-620/live/result.json`, 스크린숏 16장): 타이틀 `Beta 6.2.0` · 패치노트 최상단 `Beta 6.2.0`("미러 난이도 상향 + 60Hz 고정 페이싱·안정성 개선", 새 유효 입력·자동 반복·60Hz·점멸·RNG 문구 확인) · 4보스 로스터만 존재(크로노·기어 나이트·보이드·미러, `글리치`/`Glitch` 텍스트 0·버튼 0·`__glitchBattle` 없음) · 미러 보통 전투 진입(clock 386) · 연습 C1(되감긴 시계)·M1(깨진 거울) 진입 · 기존 3보스 진입 · **콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0**(읽기 GET 7회만) · 라이브 번들에 `Beta 6.2.0` 포함·glitch 0건.
- `https://bbs-chrono.vercel.app/` 읽기 전용 확인: **흰 화면 해소** — HTTP 200, rewrite `/BBS/assets/*` 200, 브라우저에서 타이틀 `Beta 6.2.0`·4보스 로스터 정상 렌더(스크린숏 `docs/data/mirror-620/live/vercel-root-beta620.png`). Vercel 운영 환경에는 Supabase env가 없어 최근 기록 자리에 "기록을 불러올 수 없습니다(Supabase environment variables are not configured)" 안내가 표시된다(env 가드 동작, 게임 화면은 정상). Vercel env/보호 설정 변경 0.
- 미검증 유지: 사람 직접 플레이 0판 · 물리 120/144Hz 디스플레이 · Android/iOS 실기기 · Firefox/WebKit · 사운드 청취 · 10분 단일 생존. 자동 픽셀·RNG 검증은 사람 안전·전체 결정론 보증이 아니다.

## [2026-12-22] CMD-20261222-005 P1·P2 — Mirror 공정성·C1 정합성 재검증 · 기록 경합 설계 비교 · 릴리스 체크리스트 (로컬 `mirror-rework`, 미배포)

- **P1 Mirror(코드 변경 0, 현 보완 후보 `de4341a` 유지)**: `scripts/mirrorFairnessC1Audit.ts` → `docs/data/mirror-fairness-c1-20261222/audit.json`. 1f 2.6px 고해상도 재검증(공식 16px/4f 고정 안전 10.2%/5.36% vs 1f 11.04%/6.64%, 4f 위상 변동 ±0.26pp, 1f에서 위반된 공식 셀 2/1개, 16px이 놓친 안전 프레임 0, 얇은 고정 성분 31개는 가장자리). 강제 이탈 1f 정의 확정=이전 셀 tt−1 안전·머물면 tt 첫 피격 (imp-1 3곳·imp-2 2곳 전부 확인). 예고 후 지연 0/6/12/18f는 스폰·5개 시작점·warnStart 위치 모두 생존 가능(1f 정밀 강제 신규 조합 없음→완화 없음). 동시 공격 ≤2·maxClearance<20px 프레임 0(40px 통로 imp-1/20px imp-2는 G1 기하 예외, 중첩 전용 아님). C1 37유닛 정리 표시-충돌 계약 일관(불가능1 5/5·삭제 71발, 불가능2 2/2) + `scripts/mirrorC1CleanupQa.mjs` 60/120Hz 연속 렌더 캡처 7/7(clock 153→154 nextBlockStart: 2,477→439px, 539→540 windowEnd: 3,527→512px, 60=120Hz; `c1-frame-153/154.png`). 수명/페이드 변경은 제안만.
- **P2 (문서만)**: 다중 탭 기록 경합 해결책 6종 비교(Web Locks 권장·IDB 트랜잭션·CAS 흉내·키 분할·BroadcastChannel·Supabase, 구현 0). 10분 단일 생존은 300초 하드 타임아웃 + 백그라운드 프로세스 종료 확인으로 **불가능→미검증 유지**(재도전 반복 안 함). 브랜치 변경 목록·적용/롤백 순서·릴리스 QA 체크리스트 → `docs/MIRROR_FAIRNESS_C1_CMD005_20261222.md`, `docs/P2_RECORD_RACE_LONGRUN_RELEASE_20261222.md`. 페이싱 P0(페이서·점멸 보정)은 격리 `tmp/refresh-pacing-20261222`에만 있음(`452c183`·`0f6ad82`).

## [2026-12-22] CMD-20261222-004 P2 — Mirror 무한 장시간 · 다중 탭 기록 경쟁 QA (로컬 `mirror-rework`, 미배포)

- Mirror 무한 **한 페이지 연속 재도전 10회(237.0초=3분 57초)** 실측(`scripts/longRunPerfQa.mjs` QA_BUDGET_MS): p50 16.7/p99 16.8ms·stall 0·heap 9.5MB 고정·리스너 고정·종료 후 rAF/리스너 잔존 0·AudioContext 1·오류 0 → 7/7. 도구 300초 제한으로 10분 단일 생존은 미검증.
- 다중 탭(`scripts/multiTabRecordsQa.mjs` → `docs/data/p2-multitab-20261222/result.json`, **8/8**): quota 실패→B 저장→A 같은 세션 복귀 저장에서 최종 42,383ms·다른 키 보존, 같은 키 두 탭 순차 완료는 max 유지, storage 이벤트 수신 확인. **stale-write 경합은 storage 수준으로 유실 재현**(전체 파일 read-modify-write, 새 동기화 기능 미구현·해결안만 제시).
- 사용자 체크리스트 `docs/BETA_6_2_0_USER_CHECKLIST.md`(라이브 Beta 6.1.0 vs 로컬 Beta 6.2.0 보완 후보·페이싱 격리 후보, 로컬 후보 URL 없음 명시). 상세 `docs/P2_LONGRUN_MULTITAB_20261222.md`.

## [2026-12-22] Mirror Beta 6.2.0 보완 후보 — 불가능 1·2단계 고정 안전지역 (CMD-20261222-004 P1, 로컬 `mirror-rework`, 미배포)

- 변경(`src/game/mirrorBoss.ts` impossible-1/2 블록의 분신 발사체 배치·rest만): impossible-1 **고정 안전 23.3%→10.2%**(43.8%) · impossible-2 **14.5%→5.4%**(37.2%), 스폰 고정 안전 540f→358f/267f, 정지 완주 0px→최소 이동 3f(8px)/2f(5px). 공식 고정 안전은 Chrono 1.3%/1.7% 대비 잔여 격차 있음.
- 불변: C1/G1/V1 원본 수치·M1 교차형·Δ24·동시공격≤2·예고≥30f·새 예고≥24f·V1 단일·40px 통로 impossible-1 40px·impossible-2 기존 G1 예외 20px(악화 없음)·시작 5/5 · validator 위반 0. 나머지 14단계·폭주·무한 수치 동일.
- 계측 보강(`scripts/mirrorImpossibleAudit.ts` → `docs/data/mirror-impossible-20261222/audit.json`): 스폰/5개 시작점 도달 시간·최장 정지 가능 분포(784셀)·최소 이동/거리/방향 전환·강제 이탈 여유·C1 정리 원인별 수명/화면 내 삭제 탄 수(전체 37개: natural 0·nextBlockStart 26·windowEnd 11·삭제 434발)·reactive12 전지적 여부 분리(예고≥30f>지평12f).
- Chrono 하네스 교차 확인(`scripts/chronoHarnessCrosscheck.ts`·`chronoHarnessCrossCheckQa.mjs`): 실제 Chrono 불가능 1단계 웨이브 tick [1,107,213,319,425,531]·창 540·반격 270·무적 ≥90f 일치, 정지 피해 0(시드 200 범위 0~4) → **6/6**.
- 검증: mirrorBoss 907·mirrorGenerator 166·mirrorRender 47·mirrorBattle 122·mirrorRampage 31·mirrorEdge 490 · recordsIntegrityQa[mirror] 15/15 · battleLifecycleQa[mirror] 38/38 · typecheck·eslint 오류 0 · build 493.96kB. 미검증: 사람 플레이·실기기·사운드. 상세 `docs/MIRROR_IMPOSSIBLE_6_2_0_SUPPLEMENT.md`.

## [2026-12-22] 품질 개선 2차 사이클 — P0-A/P0-B/P1-A/P1-B 감사 (CMD-20261222-002, 로컬, 미배포)

- **P0-A 주사율 공정성**: 5개 전투 루프 모두 rAF 1회=게임 프레임 1스텝(타임스탬프/상한 없음). 가상 rAF 30/60/90/120/144Hz로 공격 450f·반격 270f·전환 54f·이동 2.6px/f은 불변, 실시간만 120Hz 2.0배·144Hz 2.4배(기록 survivalMs=inPlay×16.667 동일). 120Hz에서 Glitch 25f 점멸 2.4→4.8Hz 위험. **코드/기록 변경 0**, 고정 60 updates/s 상한(권장)·렌더 보간 대안 제안 → `docs/REFRESH_RATE_AUDIT_20261222.md`.
- **P0-B QA 훅·릴리스 무결성**: `__clockTowerAudio`(SFX만)·`__mirrorBattle.read`·`__glitchBattle.read`(읽기 전용)·`?playtest=…`(recordTarget none·TEST 배지) 인벤토리, 상태 변이/기록 우회 0, dist 비밀·QA 산출물 0 → 게임 코드 변경 0. QA 빌드 분리 제안·브랜치 차이·통합 리허설(충돌 3건 해소·typecheck/build/단위/브라우저 smoke 통과)·릴리스 체크리스트 → `docs/QA_HOOK_RELEASE_AUDIT_20261222.md`.
- **P1-A 기록 경계**: Mirror `190e7f2`(quota→메모리 병합·복귀 저장·손상 백업 정직 표기·무효 입력/키 위조 거부, tests 89·dbFailureQa fail/delay 8/8·records QA 15/15). Glitch `1821891` 이식(tests 91·records QA 12/12, dbFailureQa는 Mirror 전용) → `docs/P1_RECORDS_RECOVERY_AUDIT_20261222.md`.
- **P1-B 성능·점멸**: `longRunPerfQa.mjs` Glitch 15회(easy/normal/hard 각 5회, 400.6s) p50 16.7/p99 16.8ms·stall 0·heap 9.5MB·리스너 고정·종료 후 잔존 0, Mirror 무한 3회(71s). `flickerHighRiskQa.mjs`(glitch-v1) 원본 픽셀 60Hz 2.5Hz(4~6Hz 픽셀 0) → 120Hz 모사 5.0Hz(4~6Hz 픽셀 79). 미검증: 사람 플레이·실기기·Firefox/WebKit·물리 120Hz → `docs/P1B_PERF_FLICKER_AUDIT_20261222.md`.

## [2026-12-22] Mirror 난이도 상향 **Beta 6.2.0 후보** (CMD-20261222-003 · 승찬님 실플레이 피드백 · 로컬 `mirror-rework`, 미배포)

- 피드백: *"미러 보스의 난이도가 너무 쉬운 것 같아. 전체적인 난이도의 기준을 크로노 보스랑 맞추는게 좋을 것 같아."* — 60 업데이트/s 동일 조건 B0 비교(`scripts/balanceCompareReport.ts` → `docs/data/balance-20261222/b0-before.json`·`b2-after.json`): Mirror 활성 37~73%·최장 무공격 10~208f vs Chrono 75~100%·0~9f.
- B1 변경(패턴 수치·Chrono·3보스·Glitch 0줄, `mirrorBoss.ts` 단계 표·무한·폭주 블록의 반복/간격만): **쉬움** 학습 패턴 반복으로 대기 감소 · **보통** 학습 반복+4단계 혼합 강화 · **어려움** 조합·반복 압박 강화 · **불가능** 1~4단계 중첩 + 폭주 M1/V1 추가 압박 · **무한** 5사이클+ V1·M1·C1·G1 반복/중첩.
- 결과: 활성% easy 56~93 · normal 70~93 · hard 63~93 · impossible 73~90 · 폭주 72.7→78.7(정지 4→8 사망) · 무한 44.5~66.5→71.8~83.7. 동시 공격≤2·예고≥30f·새 예고≥24f·V1 단일·복제 Δ·40px 통로(기존 G1 예외 37/22px 유지) 전부 통과. 시작 5/5 전 프로그램.
- 검증: mirrorBoss **905**·mirrorGenerator 166·mirrorBattle 122·mirrorEdge 490·mirrorRampage 31·mirrorRender 47 · `battleLifecycleQa[mirror]` 38/38 · `recordsIntegrityQa[mirror]` 15/15 · typecheck·eslint 오류 0 · build 493.93kB(gzip 144.40kB). 상세 `docs/MIRROR_BALANCE_6_2_0_CANDIDATE.md`.
- 미검증/남은 위험: 사람 플레이 0판(난이도 확정은 승찬님 피드백)·실기기·사운드 · 불가능 1·2단계 스폰 고정 안전지역 잔존 · 자동 반응 회피 0피해(Chrono 0~2). `Beta 6.2.0` 표기 확정·main 반영·배포는 승인 대기.

## [2026-12-22] 품질 개선 2차 사이클 (CMD-20261222-001, `mirror-rework` 로컬)

- **P0-1 Vercel 흰 화면**(`8667784`): `vercel.json` `/BBS/(.*)` → `/$1` rewrite 이식 — vercel/pages 두 모형 로컬 검증 200·404 0·콘솔 0(`docs/data/p01-vercel-20261222/`).
- **P0-1 env 가드**(`5e96dbd`): `supabaseClient` 무효 URL 가드 — env 3종(누락·무효·더미) 앱 정상·콘솔 0.
- **P1-1 생명주기**(`34d94de`): blur/hidden 입력 초기화·QA 훅 · `battleLifecycleQa` Mirror 38/38(`docs/data/p11-lifecycle-20261222-mirror/`).
- **P1-2 소형 모바일**(`8ad3f0b`): 연습 툴바 wrap/44px·조이스틱 shrink-0·320×568 intro 축소·패치노트 닫기 44px · `smallMobileQa` Mirror 421/421(`docs/data/p12-mobile-20261222-mirror/`).
- **P1-3 시인성·점멸**(`3c43cb7`): M1 대비 16.9:1·셀 최대 주기 2.41Hz(<3Hz)·색각 모사(`docs/data/p13-visibility-20261222-mirror/`), 코드 변경 0줄.
- **P1-4 기록 무결성**(`752ae4d`): `bestRecords` quota 메모리 폴백 유지 수정 · 단위 53·브라우저 15/15(`docs/data/p14-records-20261222-mirror/`) · DB 쓰기 0.
- **P2-1 엣지 케이스**(`4fad1a7`): `tests/mirrorEdge.test.ts` 490검사(잔존 0·C1 ±60·M1 예고/판정·무한 8/10/12/13/20·폭주 120/1320/1440·HP carryover) — 재현 결함 0·코드 변경 0줄.
- **전체**: typecheck·eslint 오류 0(build `index-CcBR9ACE.js` 492.00kB/gzip 143.91kB) · 테스트 **5,398검사** 통과. 미검증: 사람 플레이·안드로이드 실기기·사운드 청취·색맹 판독 · `origin/main` 반영/배포 승인 대기. 상세 `docs/QUALITY_CYCLE_20261222.md`.

## [2026-12-21] Glitch 1차 **Vercel Preview 배포·검증** (`glitch-v1`, 승인 범위 · 미출시 후보)

- **브랜치**: `origin/glitch-v1` 생성·푸시. 최신 `origin/main`(Beta 6.1.0)을 `glitch-v1`에 머지(`592ebb6`) — 문서·`package.json` 충돌은 양쪽 내용 보존, Glitch 코드 0줄 변경 · `GLITCH_DB_ENABLED=false` 유지 · 운영 DB 변경 0 · `main`·`n3-client-integration-prep` 무영향.
- **Preview 흰 화면 수정**(`cc50678`): `vite.config.ts` `base: '/BBS/'`(GitHub Pages) 때문에 Vercel 루트에서 `/BBS/assets/*.js`·`.css`가 404 → `vercel.json` rewrite `/BBS/(.*)` → `/$1` 추가. 빌드 설정·게임 코드 무변경, GitHub Pages 무영향.
- **Preview URL**: https://bbs-chrono-git-glitch-v1-surerjw.vercel.app/ — Vercel **Ready**. **Vercel Authentication 보호** — Vercel 계정 로그인(이메일 코드) 필요. Glitch는 라이브 미출시 후보이며 이 Preview에서만 볼 수 있다.
- **Playwright 검증 실행 단위**(`scripts/glitchPreviewQa.mjs` → `docs/data/glitch-preview-20261221/result.json`, 스크린숏 13장): 커밋 `cc50678` · Vercel deployment `5pkUyKSyf21gMyEew1FeuR28D9bF` · `startedAt` 2026-12-21T10:14:02Z / `finishedAt` 10:14:47Z · 결과는 이 실행의 원시 기록만 사용한다. (canonical URL은 이후 문서·QA 스크립트만 추가한 커밋 `3e9d476`을 가리킨다 — 게임 코드·앱 번들 동일.)
- **검증 결과**: 타이틀 `Beta 6.1.0` · 글리치 선택·난이도 **쉬움·보통·어려움 3종**·패턴 연습 숨김 · PC 보통 1→2→3→4단계 카드 `R2`→`R4`→`R3` · 반격 4회 성공 **34.4초(34,411ms) 승리** · 60fps · 모바일 390×844 넘침 0(canvas 372px)·일시정지(clock 정지)·복귀 · **DB 쓰기 0**(`clock_tower_records` GET 4회 200만).
- **오류 구분**: 원시 콘솔 오류 2건은 전부 미구현 BGM `glitch.mp3` HTTP 404 2건(PC 보통·모바일 각 1회, `mirror.mp3` 폴백으로 설계) · 예상 HEAD 취소 1건. 이를 제외한 게임/JS 오류 0 · 페이지 오류 0 · 실패 요청 0. (HTTP 404는 BGM 2건 발생 — 후속 수정에서 폴백 음원 직접 선택 권장.)
- 미검증 유지: 사람 플레이 0판 · 안드로이드 실기기 0회 · 사운드 청취(미러 폴백). 상세 `glitch-v1`의 `docs/GLITCH_V1_PREVIEW_QA_20261221.md`·`docs/GLITCH_V1_USER_CHECKLIST.md`.

## [2026-12-21] **Mirror Beta 6.1.0 라이브 배포** — C1 탄환 수명 복원 + M1 균열 다양화 (승찬님 승인)

- 승찬님 승인("추천안대로 진행해")으로 `mirror-rework` → `origin/main` 머지·푸시: `9aca583..3a92a1c` (릴리스 커밋 `3a92a1c`).
- 변경: `src/components/TitleScreen.tsx` 우하단 `Beta 6.0.0` → **`Beta 6.1.0`**, `src/components/PatchNotesModal.tsx` 최상단에 `Beta 6.1.0` 항목 추가(승인 초안 그대로), 라이브 검증 스크립트 `scripts/mirrorLiveQa610.mjs`.
- 검증(릴리스 커밋): typecheck 통과 · eslint `src` 오류 0(기존 경고 1) · 전체 **4,855검사** 통과 · build **490.63kB / gzip 143.55kB** (`index-Ds3NrlLx.js`).
- GitHub Actions Pages 배포 **`50776283218` success** → 라이브 https://surerjw.github.io/BBS/ 에서 Playwright 검증: 타이틀 `Beta 6.1.0` · 패치노트 최상단 `Beta 6.1.0`(미러 — 되감긴 시계 수명 복원 + 깨진 거울 균열 다양화) · 미러 보통 전투 진입(C1) · 연습 C1(되감긴 시계)·M1(깨진 거울 방사형: 균열 → 반전 점선 예고 → 파괴) · 기존 3보스(크로노·기어 나이트·보이드) 진입 · **콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0**.
- 라이브 스크린숏 15장: `docs/data/mirror-610/live/` (`01-title-beta610.png` · `01b-title-beta610-version.png` · `02-patch-notes-beta610.png` · `03~06` 미러 보통 · `07~10` 연습 C1 · `11~13` 연습 M1 · `14` 기존 3보스 복귀). 결과 JSON: `docs/data/mirror-610/live/result.json`.
- 미검증 유지(완료 표기 금지): 사람 플레이 0판 · 안드로이드 실기기 0회 · 사운드 청취.

## [2026-12-21] Mirror Beta 6.1.0 후보 — 릴리스 승인 요청 정리 (CMD-20261221-006, 로컬)

- **신규 문서**: `docs/MIRROR_6_1_0_RELEASE_APPROVAL.md` — 릴리스 범위(C1 수명 수정 + M1 균열 다양화 = Beta 6.1.0 MINOR), 승인 시 적용할 버전 표기(`TitleScreen.tsx` Beta 6.1.0)·패치노트 초안(`PatchNotesModal.tsx`), 미배포 후보 확인 방법, 승인 요청 4항목(Mirror 배포 · Glitch 플레이 경로 · 피드백 후 조정 · DB/다음 보스 보류).
- 체크리스트 문구 정정: 반격 경계 단위 테스트는 판정 경계만 증명하며 전체 승리·실패·저장 경로의 증거가 아님을 명시(그 경로는 `qa:mirror-battle` 15항목·직접 조작 증거).
- 코드 변경 0줄 · 미배포 · build 489.41kB/gzip 143.16kB 유지.

## [2026-12-21] Mirror Beta 6.1.0 후보 — CMD-20261221-005 사용자 검증 자료·체크리스트 보완 (로컬 `mirror-rework`)

- **변형 0~3 미리보기 45장**: `scripts/mirrorM1VariantsQa.mjs`(`qa:mirror-m1-variants`) → `docs/data/mirror-m1-forms-20261221/variants/` (5형태 × 변형 0~3 × 38f/80f + 위쪽 반쪽 5장, 콘솔 0).
- **모서리·벽 분리 기록**: `scripts/mirrorM1CornerRecord.ts`(`report:mirror-m1-corner`) → `corner-and-wall.json` — 벽 클램프 14px로 30px 위치 벽 여유 16px(<20). 공격 여유 20px 기준 19/19 통과, 벽+공격 11/19(실패 8곳은 30px 모서리·벽뿐, 기록 유지).
- **반격 경계 테스트 +11**: `isPerfectTiming` 창 270/300f·progress 0.55~0.80 경계 → mirrorBoss **894검사**(전체 **4,855검사**).
- **신규 문서**: `docs/MIRROR_6_1_0_USER_CHECKLIST.md`(사용자 판독 자료·직접 확인 순서·자동/사람 구분 회귀 체크리스트·승인 요청). 코드 동작 변경 0줄 · build 489.41kB/gzip 143.16kB 동일 · 미배포.

## [2026-12-21] Mirror **Beta 6.1.0 로컬 후보** — C1 수명 복원 + M1 균열 다양화 통합 정리 (미배포)

- **구성**: C1 탄환 수명 수정(`92ed739`, 원래 Beta 6.0.1 후보) + M1 균열 다양화(`afa5754`)를 묶어 MINOR 규칙상 **Beta 6.1.0 후보**로 정리(GPT CMD-20261221-003). 코드 표기는 `Beta 6.0.0` 유지 — 라이브·main 반영 0건, 배포는 승찬님 승인 후.
- **후속 검증(CMD-003)**: M1 교차·분기점·충격점 렌더/판정 일치(모든 꼭짓점·중점 피해 2, 예고 도형 수 일치, 중앙선 고정) 테스트 +127(mirrorBoss **883검사**) · `scripts/mirrorM1ExtraMeasure.ts` → `docs/data/mirror-m1-forms-20261221/extra-measurements.json`(15 프로그램: 40px 지속 통로 15/15 · 대표 시작 5/5 · 프레임 최소 빈 원 225.0~320.0px · 중앙선·상단·하단 11곳 여유 20px 생존 · 모서리 2곳은 벽 클램프 14px 때문에 계측 여유 20px 미달, 공격 통로 아님).
- **C1 회귀**: M1 커밋에서 C1 코드 0줄 변경 확인. 전체 **4,844검사** 통과(typecheck · eslint `src` 오류 0 · build 489.41kB/gzip 143.16kB). 기존 3보스 코드 0줄 · 운영 DB 0건.
- **신규 문서**: `docs/MIRROR_6_1_0_CANDIDATE.md`(릴리스 범위·검증·승찬님 확인 자료·승인 경계·미검증). 미검증 유지: 사람 플레이 0판·안드로이드 실기기·사운드·S2 판독.

## [2026-12-21] Mirror M1 「깨진 거울」 **균열 다양화**(로컬, CMD-20261221-001)

- **사용자 원문**: *"미러 보스 고유 패턴을 그냥 평행 3줄 보다는 좀더 다채롭게 바뀌었으면 좋겠어."* · GPT_TO_PICKLE `CMD-20261221-001`.
- **변경**: M1 균열을 평행 3줄 고정 → **형태 5종**(평행=비교 기준, 불규칙·방사·분기·교차 신규)의 결정론 템플릿 + 변형 0~3. 분할 y=240·반전 y'=480−y·반쪽 고정·타임라인(72f 예고→34f 판정·피해 2·hard+ 12f 뒤 2차)·40px 통로 기준 **불변**. 난이도 대표 형태: 쉬움 불규칙 / 보통 방사 / 어려움 분기 / 불가능 교차 · 연습 M1 기본=방사·강화=분기 · 무한 3~6사이클 순환 후 변형 +1 · 폭주 교차 v1·방사 v1.
- **파일**: `src/game/mirrorBoss.ts`(템플릿·`makeM1(opts)`·검증기 M1-형태/균열/여백) · `src/game/mirrorRender.ts`(형태 라벨·충격점 고리·파괴 섬광) · `tests/mirrorBoss.test.ts`(+284→756)·`mirrorGenerator.test.ts`(+형태별 40px)·`mirrorRender.test.ts` · 신규 `scripts/mirrorM1FormsQa.mjs`·`mirrorM1PreviewEntry.ts` · 문서 `docs/MIRROR_M1_CRACK_FORMS_20261221.md` · 증거 `docs/data/mirror-m1-forms-20261221/`(22 미리보기 + 실제 전투 PC/모바일 캡처).
- **검증**: mirrorBoss 756 · generator 166 · render 47 · battle 122 · rampage 31 모두 통과 · typecheck·eslint `src` 오류 0 · build 489.41kB/gzip 143.16kB · 단독 M1 5형태×변형 40px 지속 통로·시작 5/5 · 4단계 혼합 4난이도·무한 3~13사이클·폭주 위반 0·동시 공격 ≤2 · `qa:mirror-m1-forms` ok(콘솔 0·DB 0).
- **미검증**: 사람 플레이 0판(형태별 판독성·난이도) · 안드로이드 실기기 · 사운드 변화 없음. 난이도별 다형태 동시 노출(보통 방사+분기)은 미구현(제안은 초안).
- **배포**: 로컬 `mirror-rework` 커밋만 · main 반영·배포 0건(승인 대기).

## [2026-12-21] Mirror **Beta 6.0.1 후보(로컬)** — C1 탄환 수명 복원 + QA 시나리오 갱신

- **배경**: Beta 6.0.0 잔여 QA에서 ① `qa:mirror-battle` 통과 조건(`runs.some(defeat)`)이 6.0.0 동작과 맞지 않아 exit 1 ② C1(크로노 원형 탄막) 탄 수명 고정 110f 때문에 impossible에서도 도달 172px < 스폰 거리 276px → 1단계 C1이 아래쪽 정지 플레이어에게 피해 0. GPT 검수(`6b1fcada…`, 2026-12-21): A 즉시 진행 · B 우선 수정(Beta 6.0.1 후보) · C 폭주 보류.
- **수정 파일**: `src/game/mirrorBoss.ts`(C1 화면 밖 ±60px 소멸 조건 `mirrorBulletOffscreen`·수명 계산 `mirrorC1LifeFrames`·`mirrorRingBullets` 화면 밖 제외·`scheduleMirrorPlan`의 C1 판정 길이 연장(다음 블록/창 종료 시 정리)·1단계 C1 블록 1개), `tests/mirrorBoss.test.ts`(+24 → 472검사), `scripts/mirrorBattleQa.mjs`(승리·패배·피해·반격 누락·초기화·기록 시나리오 15항목), 신규 QA 스크립트 `scripts/mirrorDirectPlayQa.mjs`·`mirrorInputProbe.mjs`·`mirrorIdleProbe.mjs`, 문서 `docs/MIRROR_QA_20261221.md`·`UNVERIFIED_ITEMS_ALL_BOSSES.md`·로드맵·GPT_TO_PICKLE·증거 `docs/data/mirror-6121/`.
- **불변**: 탄 수·발사 각도·속도·충돌 반지름·피해·예고 30f 그대로. 기존 3보스 0줄 변경 · 운영 DB 0건 · **버전 표기 코드 변경 없음(타이틀·패치노트는 Beta 6.0.0 유지)** · push·배포 0건.
- **검증**: typecheck · eslint `src` 오류 0(기존 경고 1) · 전체 **4,412검사** 통과(mirror 472·생성기 146·렌더 46·전투 122·폭주 31) · build 486.68kB/gzip 141.94kB · 공정성 16표+무한+폭주 위반 0 · `qa:mirror-battle` exit 0(15/15) · 직접 조작(PC 키보드/모바일 조이스틱) 보통·어려움 4실행 콘솔 0·DB 0·60fps, 1단계 C1 실제 피해 확인.
- **폭주 재계측(방치)**: 24초 폭주 피해 5→4→2→1(하트 1 생존), 종료 후 반격 누락 → 일반 4단계 → 31.5초 패배. **수치 조정 보류**(GPT 지시 — 승찬님 피드백 후).
- **미검증 유지**: 사람 플레이 체감·난이도(0판) · 안드로이드 실기기 · 사운드 청취 · S2 시각 판독.
- **다음**: 승찬님 승인 시 `origin/main` 머지·Beta 6.0.1 배포. 승인 전까지 로컬 유지.

## [2026-12-14] Mirror **Beta 6.0.0 — 전면 개편: 앞 보스 3종 공격을 원본 그대로 + 고유 「깨진 거울」**

- **지시(원문)**: 승찬님 *"미러보스를 갈아 엎자. 공격 패턴을 앞의 보스를 따라한다는 컨셉은 좋은데 너무 이상하게 따라하고 있어. 앞의 보스들의 공격 방식을 거의 똑같이 가져와야 해. 난이도도 비슷하게. … 크로노한테는 원형 탄막, 기어나이트한테는 검격, 보이드한테는 특이점을 가져와. 미러 고유 패턴으로는 화면을 반으로 나누고 플레이어의 반대편 화면에 거울이 깨지고 잠시후 플레이어가 있는 화면에 반대편 거울의 금을 따라 위아래 반전으로 깨지면서 공격."* + 후속 *"일단 만들고 내가 구상한대로 됐는지 확인한 다음 피드백하면서 난이도 조절해."*
- **GPT 검수**: 새 스레드 <https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854> — 방향 승인 + 조건(C1만 30f 예고, G1 원본 windup, V1 원본 120f 차지, M1 y=240 수평 분할·플레이어 반쪽 고정·평행 3줄·hard+ 양쪽 판정, 복제 유지, 버전 후보 6.0.0). 설계·구현 기록 `docs/MIRROR_REWORK_6_0_DESIGN.md`.
- **로스터 교체**: B1~B5(띠·왕복 톱니·궤도·반사 폴리라인·돌진) 폐기 → **C1·G1·V1·M1**.
  - **C1 「되감긴 시계」** = 크로노 radial. 발수 easy `5+stage`…impossible `8+stage`, 링 수·속도(`1.7/1.25`·`[1.55,1.2,0.92]`)·탄 r7·피해 1이 원본과 같고, 분신이 Δ 뒤 같은 링을 자기 위치에서 쏜다. 원본에 없는 발사 예고 30f만 추가.
  - **G1 「되받은 검격」** = 기어 검격. 웨이브 2/3/4 · 폭 63/49/39 · windup 36+12i · 잔류 30/45f · 피해 2 그대로. 분신은 **같은 띠 위치**를 Δ 뒤 반복(기존 F-10 각도 벌림 폐기).
  - **V1 「되삼킨 특이점」** = 보이드 collapse. 차지 120f(170→42 링) · 4방향 ±15° 통로 · 폭발탄 18+bonus발 · 파편 6 · 피해 1~2 그대로. 동시 특이점 1개.
  - **M1 「깨진 거울」**(고유): 화면 수평 분할(y=240) → 플레이어 반대편 거울 면에 균열 3줄(간격 86·진폭 ±5·폭 16) → **잠시 뒤 내 쪽에 `y′=480−y`로 위아래 반전한 균열**이 점선 예고 → 72f 뒤 34f 판정(피해 2). hard·impossible은 12f 뒤 거울 반쪽도 34f 판정. **40px 지속 통로 실측 통과**.
- **단계**: 1 C1 → 2 G1 → 3 V1 → 4 M1+혼합(보통·어려움·불가능은 4종 전부). 창 450f(불가능 540f)·예고 30f 하한·동시 공격 ≤2 유지. 연습 모드 4패턴 교체, 폭주·무한 재배열.
- **검증**: typecheck · eslint `src` 오류 0 · **전체 통과(미러 793검사: 엔진 448·생성기 146·렌더 46·전투 122·폭주 31)** · 원본 함수 호출 대조 전부 일치 · 공정성 16/16 · 엔진 표 차이 0 · 결정론 동일 · **M1 4난이도 40px 통로 O** · 순간 빈 원 86~227px · 시작 5곳 16/16 5/5 · build **486.10kB/gzip 141.62kB** · **기존 3보스 0줄 변경 · 운영 DB 0건** · 렌더 스크린숏 `docs/data/mirror-600/shots/`.
- **남긴 것**: G1 단계의 40px "지속" 통로는 원본 띠 간격 때문에 성립하지 않음. 후속 조사(`docs/MIRROR_G1_CORRIDOR_INVESTIGATION.md`) — 121개 시작 중 여유 20px 경로는 normal 99/121·hard 88/121, 그러나 **121/121이 20px 통로로 450f 생존**하고 보수적 이동 경로도 복원됨 → 원본 수치 유지를 위한 의도적 예외(수정안 A~D는 문서에만 기록, 미적용). 사람 플레이 0판·실기기 0회·사운드 미실시(미검증 유지).
- **배포**: `origin/main` `71d36ba` → **`d3d3391`** · GitHub Actions **Deploy to GitHub Pages `49282727343` success** · 라이브 <https://surerjw.github.io/BBS/>.
- **라이브 검증**(`scripts/mirrorLiveQa600.mjs`, 기록 없이 나가는 경로만): 타이틀 **`Beta 6.0.0`** · 패치노트 최상단 **`Beta 6.0.0 — 미러 — 앞 보스 3종 공격을 원본 그대로`** · 미러 보통 전투 진입(clock 388f) · 연습 4패턴 라벨(되감긴 시계·되받은 검격·되삼킨 특이점·깨진 거울) 노출 · 연습 M1 장면(거울 균열 → 위아래 반전 점선 → 내 쪽 깨짐) 스크린숏 · 크로노·기어 나이트·보이드 진입 정상 · **콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0** · 스크린숏 `docs/data/mirror-600/live/` 14장.
- **버전**: 타이틀·패치노트 **`Beta 6.0.0`**(전면 개편 릴리스 — MAJOR 규칙의 예외로 GPT가 명시).
- **GPT 최종 검수**: 구현·원본 대조 **통과**, G1 40px 미달은 **원본 기하 보존을 위한 예외 승인 권장**(normal 37px·hard 22px 물리 여유, 121/121 시작 20px 통로 생존). 수정안 A~C는 적용하지 않고 D(유지+실플레이 피드백) 채택.

## [2026-12-13] Mirror **Beta 5.1.0 — 전체 난이도 상향** (B2~B5 사거리·조준·유도, 예고·Δ 단축, 밀도)

- **지시**: 승찬님이 라이브 `Beta 5.0.0`을 직접 플레이한 뒤 *"모든 패턴 중에서 실질적으로 위협이 되는 패턴이 되돌아온 검 패턴밖에 없는데?"* · *"난이도를 전체적으로 올려"* · *"5.1.0으로 해 난이도 조절이잖아"*(버전 **`Beta 5.1.0`**, MINOR).
- **진단(5.0.0 엔진 측정, 4px 격자·본체 1기)**: B1 정지 피격률 12.8%·최하단 y 464 / **B2 3.3%·y 290** / B3 6.6% / B4 5.1% / **B5 2.5%·y 284**. 원인 셋 — ① B2 156px·B5 150px 사거리가 보스(y=120)에서 아래쪽에 닿지 않음 ② B2·B5 분신이 "본체 조준각+고정 오프셋"을 자기 위치에서 발사해 플레이어를 향하지 않음 ③ B3·B4 고정 위치·얇은 도형(코너가 사거리 밖).
- **변경(`src/game/mirrorBoss.ts`)**: B2 사거리 156→**330**·속도 3.0→**5.0**·r12→**15** / B3 반지름 96→**104**·코어 32→**38**·회전 0.02→**0.035**·판정 60→**66f**·**중심 유도** / B4 폭 12→**20**·2단 시차 18→**14f**·**법선 유도** / B5 돌진 150→**320**·속도 3.2→**5.6**·폭 18→**26** / **B2·B5 분신 재조준**(자기 위치→플레이어, 본체선과 ≥20°, F-10 유지) / 예고 **B1 34/32/30/30 · B2 32/30/30/30 · B3 34/32/30/30 · B4 36/34/32/30 · B5 34/32/30/30** / Δ **52/36/26/24** / 16개 단계 시간표 재작성(2·3단계 70f 간격, 어려움·불가능 4단계 4~5종 패턴).
- **B1은 판정·폭 그대로**(예고만 단축). **기존 3보스(크로노·기어 나이트·보이드) 엔진·판정·밸런스·기록 0줄 변경.** 운영 DB 0건.
- **유도 규칙(결정론·예고=판정)**: B3는 `C = P + R·u`로 **링이 예고 시점 플레이어를 정확히 지난다**(클램프 금지, 16방향 결정론 탐색, 중심 경계 30px 안쪽). B4는 법선 `n = normalize(d−r)`(이등분선)로 **반사 경로가 플레이어를 지난다**(퇴화 시 고정 법선 대체). 둘 다 예고·판정이 **같은 기하 데이터**를 쓴다. 거울 판 연출은 살아 있는 예고의 법선으로 회전(개체·판정 아님).
- **생성기(`mirrorGenerator.ts`)**: `MIRROR_STAGE_PLANS` 16개 `rest` 재계산 — **생성 표 ↔ 엔진 표 프레임 단위 차이 0**.
- **폭주(S3-B)**: 22초 시간표 재배치(긴 B2 132f에 맞춰 구간 블록 재구성) — 위반 0·동시 공격 ≤2·새 예고 ≥24f 유지. 유닛 21개·구간 경계 120/360/780/1140/1440은 그대로.
- **검증**: `validateMirrorProgram` 16개 위반 **0** · 동시 공격 **≤2** · 동시 예고 상한 이내 · 새 예고 ≥24f · **최소 순간 통로 197~307px** · 여유 20px 지속 경로 시작 5곳 **전부 통과** · B3 유도 9위치×3/ B4 유도 9위치×2 / B2·B5 조준 9위치 전부 성립 · 결정론 유지 · typecheck 통과 · `eslint src` 오류 0(기존 경고 1) · **전체 4,947검사 통과**(미러 670·생성기 294·전투 274·폭주 85·렌더 29) · build **484.61kB / gzip 140.72kB**.
- **`qa:mirror-battle`**: 통과(콘솔 0·실패 요청 0·DB 쓰기 0). **단, 가만히 서 있는 플레이어는 이제 4단계를 버티지 못한다**(보통 1단계 5→1, 2단계 0). 정지 상태 4연속 반격 승리는 자동 QA로 재현 불가 → QA 통과 조건을 "반격 전환·피해·패배·기록·콘솔/DB 무오염"으로 바꾸고 **승리 경로는 사람 플레이 검증 항목으로 넘겼다(미검증)**.
- **버전**: 타이틀 우하단 **`Beta 5.1.0`** · 패치노트 **`Beta 5.1.0 — 미러 전체 난이도 상향`**(밸런스).
- **배포**: `origin/main` `6c27fbb` → **`533da25`**(3커밋) · GitHub Actions **Deploy to GitHub Pages `49093607665` success**.
- **라이브 검증**(`scripts/mirrorLiveQa510.mjs`, 운영 DB 행을 늘리지 않도록 **기록 없이 나가는 경로**만 사용): 타이틀 **`Beta 5.1.0`** · 패치노트 최상단 **`Beta 5.1.0 — 미러 전체 난이도 상향`** · 미러 보통 전투 진입(clock 388f) · 연습 `되쏜 톱니` 진입(톱니가 화면 아래 플레이어 자리까지 도달) · 크로노·기어 나이트·보이드 진입 정상 · **콘솔 오류 0 · 실패 요청 0 · DB 쓰기 요청 0** · 스크린숏 `docs/data/mirror-510/live/` 9장.
- **패치노트 표기 정리**: `**강조**`가 글자 그대로 보이던 문제를 모달에서 굵게 렌더하도록 고쳤다(기존 항목에도 함께 적용).
- **미검증 유지**: 사람 플레이(0판) · 안드로이드 실기기 · 사운드 청취 · S2 사람 판독 — 자동 계측으로 대체 표기하지 않았다.

## [2026-12-13] Mirror S5-A·S5-B — 운영 DB 읽기 전용 검증 · 활성화 · **Beta 5.0.0 배포** (게임 코드·DB 저장 켜짐)

- **승인**: 승찬님 *"전부 승인할게"* (2026-12-13) — `MIRROR_S5_APPROVAL.md` §7의 A(게임 코드 배포)·B(미러 기록 DB 저장)·C(`Beta 5.0.0` 표기)·S5-A·S5-B 전부.
- **S5-A(읽기 전용 SELECT만, 쓰기 0건)**: ① `clock_tower_records_boss_id_check` = `CHECK ((boss_id ~ '^[a-z][a-z0-9_]{0,31}$'::text))`, `convalidated = true` — 합격 ② `boss_id`별 행 수 **chrono 82 / gearknight 64 / void 2 / mirror 0 / NULL 0 = 148행** ③ 앱 저장 경로 재확인 — `records.ts` 플래그 1줄 + `saveRecord()` 이중 가드 + `MirrorBattle` 호출부 게이트, 플래그 외 변경 없음.
- **S5-B(코드)**: `MIRROR_DB_ENABLED = true`(주석에 승인 근거·되돌리는 법) · `MirrorBattle`은 Supabase 설정이 없는 로컬 빌드에서 호출하지 않도록 `supabase` 존재까지 확인(로컬 QA 콘솔 오류 0 유지) · `mirrorRecordPlan()`을 S5-B 정책으로 갱신(일반·불가능 DB 저장 / 무한·연습 미저장, 플래그를 끄면 전부 미저장).
- **버전**: 타이틀 우하단 **`Beta 5.0.0`** · 패치노트 **`Beta 5.0.0`**(예정 표기 제거, 미러 BGM `mirror.mp3`·기록 저장 문구 반영).
- **검증**: typecheck 통과 · `eslint src` 오류 0(기존 경고 1건, `eslint .`의 테스트 파일 오류는 기존 그대로) · **전체 4,672검사 통과**(미러 전투 272→274: DB 정책 검사 3건 추가) · build **480.47kB / gzip 139.33kB** · `qa:mirror-battle` **9실행 통과, 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 요청 0**(로컬 빌드에 Supabase 설정 없음).
- **남은 것(미검증 유지)**: 사람 플레이·실기기·사운드 청취·S2 사람 판독 — `UNVERIFIED_ITEMS_ALL_BOSSES.md` 그대로.
- **배포**: `origin/main` `b0d7b01` → **`fbf6573`**(42커밋 fast-forward) · GitHub Actions **Deploy to GitHub Pages 실행 `49080458876` success** · 라이브 https://surerjw.github.io/BBS/ 에서 타이틀·패치노트 `Beta 5.0.0` 확인.
- **라이브 검증**(Playwright, `scripts/mirrorLiveQa500.mjs`): 미러 보통 1판(방치 패배) → `POST /rest/v1/clock_tower_records` **201**, 타이틀 최근 기록에 `패배 · 미러` 표시 · 크로노·기어 나이트·보이드 진입 정상(DB 쓰기 0) · 콘솔 오류 0·실패 요청 0. 저장 후 운영 DB 재확인: chrono 82 / gearknight 64 / void 2 / **mirror 2**(테스트 2판) / NULL 0 = 150행, 제약 정의 불변. 스크린숏 `docs/data/mirror-s5/live/`.
- **테스트 기록 2행(남김)**: `6591e58f-459d-470d-bad5-a9c56a3c391b`(07:14:03Z) · `42a2c78c-211e-4e88-8da5-11041a42daf3`(07:15:37Z), 둘 다 미러 보통 defeat 28초·hp 0. 삭제하지 않고 GPT 지시(`CMD-20261213-6`)대로 식별·영향 범위를 `MIRROR_S5_APPROVAL.md` §9-5에 기록 — **최고 기록·업적·리더보드·통계 영향 없음**(타이틀 최근 기록 목록 표시만).

## [2026-12-13] Glitch G0~G3 검수 승인 반영 + 사람 플레이 준비·기록 체계 (문서만)

- **승인**: GPT `CMD-20261213-5` — **G0~G3 설계 검수 승인**(Glitch 구현은 미승인). G6는 하네스 별도 검증, distortion은 런타임 테스트까지, 13사이클 종료·기록 처리 별도 테스트.
- **G0**: 카드 표시 프레임(45/60f)과 **적용 중 표시**(아레나 테두리) 구분, `CARD_SHOW_FRAMES` 단일 상수, 표시/적용 혼용 0 검사 추가.
- **G1**: **G6 자동 회피 하네스 테스트 명세** 신설 — 허용 쌍 9×시드 3=27프로그램, 시작 5곳, 4px 격자, H-1~H-8, 실패 시 쌍 제거·3쌍 이상이면 G6 제외 보고.
- **G2**: 13사이클 이후 종료·기록 처리 테스트 4항목 추가.
- **G3**: distortion 런타임 테스트(왜곡 on/off 렌더 픽셀 해시 동일) 추가.
- **사람 플레이 준비**: `MIRROR_PLAYTEST_GUIDE.md` — 보통 1판 10단계 절차 · 폭주 24초 체감·피로 기록란(조준점 클램프 시각 확인 포함) · 승리/패배/재도전 기록 양식.
- **순서 조정(GPT)**: U1 사람 플레이 → U2 S5-A → U3 S5-B → U4 실기기 → U5 피드백 → U6 Glitch v1 → U7 3보스 → U8 Glitch S0. `NEXT_UPDATE_PLAN_20261213.md` 반영.
- **검증**: 문서 전용 — typecheck · eslint 오류 0 · 전체 4,670검사 · build 변동 0. 푸시·배포·DB 0건 · Glitch 코드 0줄.

## [2026-12-13] Glitch G0~G3 설계 검증 문서 + S5-A/B 분리 + 다음 업데이트 계획 (문서만, 구현 금지)

- **승인**: GPT `CMD-20261213-4` — Glitch v0 **설계 승인** + 보강 4건 + **G0~G3 문서 작업 지시**. Mirror S5는 S5-A(읽기 전용 검증)·S5-B(활성화·배포)로 분리.
- **신규**: `docs/GLITCH_G0_RULE_CARDS.md`(카드 7장 명세·1:1 대응 검사·충돌 우선순위·G6 허용 9쌍) · `docs/GLITCH_G1_FAIRNESS.md`(패턴별 예고·동시 공격·통로·시작 5곳·프레임 위험) · `docs/GLITCH_G2_TIMETABLE.md`(난이도×단계 16창·첫 등장 공정성·무한 표) · `docs/GLITCH_G3_IMPLEMENTATION_PLAN.md`(독립 모듈·테스트 계획·브랜치 전략) · `docs/NEXT_UPDATE_PLAN_20261213.md`(U1~U8).
- **설계 오류 수정(v0.1)**: G4 예고 12f → **30f**, G5 20f → **30f**(F-1 위반) · G3 **인접 타일 동시 폭발 금지**(통로 0 방지) · G1 3띠 **8f 시차**(동시 공격 상한 2) · G4 재등장 지점 **플레이어 60px 이상**.
- **S5 분리**: S5-A(읽기 전용 SELECT: 제약 정의·boss_id 분포) / S5-B(플래그·푸시·배포·Beta 5.0.0·실플레이) — 승인 경계 각각. `MIRROR_S5_APPROVAL.md`·`MIRROR_UPDATE_PLAN.md` 반영.
- **문서 보강**: `MIRROR_PLAYTEST_GUIDE.md` 9항목 **P1~P3 우선순위·예상 시간**, `UNVERIFIED_ITEMS_ALL_BOSSES.md` **확인 기록란**(완료·확인자·날짜).
- **검증**: 문서 전용 — typecheck · eslint 오류 0 · 전체 4,670검사 · build 480.46kB 변동 0. 푸시·배포·DB 0건 · `Beta 4.2.11` 유지 · Glitch 코드 0줄.

## [2026-12-13] Glitch 구상서 v0 + M1·M2 보강 (문서 전용, 구현 금지, Beta 4.2.11 유지)

- **승인**: GPT `CMD-20261213-3` — M0·M1·M2 승인, **DB 스키마 변경 불필요 조건부 승인**, **Glitch 구상서 v0 진행 승인(설계만)**.
- **신규**: `docs/GLITCH_BOSS_CONCEPT_20261213.md` — 정체성(깨진 신호의 수호자)·규칙 카드 콘셉트·패턴 6개(G1 깨진 신호·G2 되감기 탄·G3 글리치 타일·G4 드롭 프레임·G5 패킷 손실·G6 규칙 충돌)·난이도 4단 차이·불가능 3안·무한 상한·공정성 F-1~F-10·예고 체계·자동 검증 계획·차별성·열린 질문 6개. **게임 코드·에셋 0건.**
- **확정 원칙**: 글리치의 화면 왜곡은 **배경·보스 실루엣·HUD 테두리에만**. 탄환·플레이어·예고 도형은 왜곡 금지, 화면 전체 가리기·입력 왜곡·프레임 드랍 연출 금지. "속이는 글리치"가 아니라 "규칙이 바뀌는 글리치".
- **M1 보강**: `DB_MIRROR_S5_PREP.md` — GPT 지적 반영. ① DB 스키마 변경 불필요 ≠ S5 DB 검증 불필요 → **DB-1~DB-5**(읽기 전용 확인·미러 저장·3보스 회귀·중복·오염·플래그 on/off) 신설 ② **`MIRROR_DB_ENABLED=false`는 앱 비활성화이지 DB 롤백이 아님**을 명시.
- **M0 보강**: `MIRROR_S5_APPROVAL.md` — 승인 경계를 **A(게임 코드 배포)·B(DB 기능 활성화)·C(버전)**로 분리, 격리 드라이런 근거 표(§5-3), **S5 진입·완료 조건** 추가. `MIRROR_UPDATE_PLAN.md` §4-5-1 진입·완료 조건 표. `MIRROR_PLAYTEST_GUIDE.md` §3-1 사람 플레이 최소 코스·결과 기록법.
- **검증**: 문서 전용 — typecheck · eslint 오류 0 · 전체 **4,670검사** · build **480.46kB / gzip 139.34kB**(변화 0). 푸시·배포·운영 DB 0건.

## [2026-12-13] Mirror M0~M2 — 마감 정리·S5 선행 준비·미검증 통합 (문서·검사 스크립트, 게임 코드 0줄, Beta 4.2.11 유지)

- **배경**: GPT 검수(`CMD-20261213-2`, 스레드 `6b1d7323…`) — S3-B **기술 검수 승인**, 다음 순서 **M0(Mirror 마감 정리) → M1(S5 선행 준비) → M2(미검증 통합)** 지정. Glitch 구상은 M0~M2 뒤로 보류.
- **신규**: `docs/MIRROR_S5_APPROVAL.md` — 승찬님이 한 번에 판단하는 승인 요청서. S0~S4·S3-B 완료 내역 / 커밋 3개(`4c6d79c`·`b279513`·`4d07741`)와 범위 / 자동 검증(4,670검사·브라우저 8실행) / 사람 플레이 9항목·실기기 6항목 미검증 / **S5에서 필요한 일과 승인 체크란**.
- **중요 정정 — S5에 DB 스키마 변경은 없다**: 2026-12-11 마이그레이션 `allow_future_boss_ids_by_format`으로 `boss_id` CHECK가 형식 정규식(`^[a-z][a-z0-9_]{0,31}$`)이 되어 `'mirror'`가 이미 허용된다(`DB_MIGRATION_PLAN.md` §16). 초기 계획의 "CHECK에 mirror 추가·백업·마이그레이션"은 폐기. S5는 **읽기 전용 확인 1회 + `MIRROR_DB_ENABLED=true` + 배포**뿐.
- **갱신**: `MIRROR_UPDATE_PLAN.md`(S3·S4·S3-B·S5 상태표, M0~M2 절 신설) · `MIRROR_S3B_IMPLEMENTATION.md`(GPT 검수 승인 §4-2, 조준점 클램프 사람 확인 항목·빌드 수치 480.46kB) · `MIRROR_S3_BATTLE_INTEGRATION.md`(폭주·`mirror.mp3` 항목을 현재 상태로 정정) · `MIRROR_S2_HUMAN_CHECK.md`(문서명) · 로드맵(2026-12-13 항목).
- **파일명 변경**: `docs/MIRROR_PLAYTEST_AND_REVIEW_GUIDE.md` → **`docs/MIRROR_PLAYTEST_GUIDE.md`**(GPT가 지목한 3대 핵심 문서명에 맞춤. 내용 동일 + 폭주·S5 상태 갱신).
- **M1(신규)**: `docs/DB_MIRROR_S5_PREP.md` + `scripts/bossIdFormatCheck.mjs` + `scripts/db/mirrorS5DryRun.mjs` + `docs/data/mirror-s5/dryrun.json`.
  - 격리 환경(WASM PostgreSQL, `@electric-sql/pglite`, 저장소 `package.json` 무변경): 나열 제약에서는 `'mirror'` 삽입 거부 · 형식 제약으로 교체 후 **mirror 포함 4개 값 전부 성공** · 오형식 7종 **전부 거부** · 교체 전후 **행 수 보존** · `convalidated=true`.
  - 정적 검사: 앱 `BossId`(chrono/gearknight/void/mirror)가 모두 DB 정규식을 통과함을 확인(거부 예 7종 대조).
  - **운영 Supabase 접속·SQL 0건**, 배포 순서·롤백(플래그 되돌리기) 문서화.
- **M2(신규)**: `docs/UNVERIFIED_ITEMS_ALL_BOSSES.md` — 미러 8·크로노 3·기어 3·Void 4(사람) + 실기기 7 + 청취 3 + 판독 4, **자동 검증 완료 항목은 중복 등록 금지**로 분리.
- **검증**: typecheck 통과 · eslint 오류 0(경고 1 기존) · 전체 **4,670검사** 유지 · build **480.46kB / gzip 139.34kB**(변화 0) · 형식 검사 스크립트 통과 · 격리 드라이런 통과. 푸시·배포·DB 0건.
- **미검증**: 사람 플레이 0판, 실기기 0회, 라이브 0회 — 그대로.

## [2026-12-13] Mirror S3-B — 불가능 최종 폭주 구현 (로컬 전용, Beta 4.2.11 유지)

- **승인**: `CMD-20261213`(새 스레드 `6b1d7323…`) — B안(Δ24) 설계 채택 + S3-B 구현 승인, 순서 S3-B-1~5.
- **구현**: `src/game/mirrorBoss.ts` `mirrorRampageProgram()`(예열 120f + 본편 1,320f = 1,440f, Δ24, B1~B3만 21유닛, 마지막 90f 새 예고 금지) · `mirrorBattleFlow.ts` `rampage: pending/running/done` 전이 · `MirrorBattle.tsx` 폭주 연출·HUD(폭주 준비/폭주 Ns)·`?playtest=mirror-rampage` 테스트 진입(TEST 배지, 기록 미저장).
- **수정 중 발견**: 벽에 붙은 플레이어를 그대로 조준하면 실행 가능 경로가 **26px**까지 좁아짐 → 폭주 조준점만 벽에서 60px 안쪽 클램프(판정·시간표 불변) → 두 위치 × 4구간 모두 **40px 통로** 확보.
- **검증**: `tests/mirrorRampage.test.ts` **85검사**(시간 구조·구성·결정론 바이트 동일·엔진 위반 0·공정성 12규칙·구간×위치 F-1·흐름 전이) · 공정성 지표 새 예고 24f·동시 예고 3·동시 공격 2 · 경계 1,338≤1,350 · 1,376≤1,440 · **Playwright**: `?playtest=mirror-rampage`에서 진입→예열→본편→일시정지(프레임 144→144)→마지막 반격→**승리**, 기록 0건, 콘솔 오류 0.
- **회귀**: typecheck · eslint 오류 0(경고 1 기존) · 전체 **4,644건** · build **479.42kB / gzip 138.98kB**. → **갱신**: 후속 `b279513`(최종 폭주 연습 +26검사) 반영 후 **4,670건 · 480.46kB / gzip 139.34kB**.
- **미검증**: 사람 플레이(24초 폭주 체감·피로), 실기기, 일반 진입 전체 클리어, S2 사람·실기기(`post-check pending`).
- 문서: `docs/MIRROR_S3B_IMPLEMENTATION.md`(신규), `docs/MIRROR_S3B_RAMPAGE_DESIGN.md`(검증 자료), 계획서·리뷰 가이드 갱신.

## [2026-12-13] Mirror S3 — 전투·타이틀 연동 (로컬 전용, 푸시·배포·DB 0건, UI Beta 4.2.11 유지)

- **지시·승인**: 승찬님 *"나한테 말하지 말고 계속 만들면서 문서로 정리해놓고 내가 원할 때 볼 수 있게"* + *"작업을 멈추지 마라"* → GPT `CMD-20261212-051` **S3 착수 승인**(S3 중 `Beta 4.2.11` 유지, 이후 순서 S4-A → S4-B → S4-C → S4-D → 잔여 QA → S5).
- **신규**: `src/components/MirrorBattle.tsx`(전투) · `src/game/mirrorBattleFlow.ts`(순수 흐름: 단계·반격·승패·기록 정책·연습 프로그램) · `tests/mirrorBattle.test.ts` **246검사** · `scripts/mirrorBattleQa.mjs`(정적 서버 + Playwright 4실행) · `docs/MIRROR_S3_BATTLE_INTEGRATION.md` · `docs/MIRROR_PLAYTEST_AND_REVIEW_GUIDE.md` · `docs/data/mirror-s3/`(스크린숏 14장·`result.json`).
- **수정**: `types.ts`(`BossId+'mirror'`) · `modes.ts`(연습 패턴 타입) · `sound.ts`(`BgmTrack+'mirror'`·`BGM_FALLBACK.mirror='chrono'`) · `counter.ts`(반격 게이지 창 길이 선택 인자, 기본 270f 유지) · `mirrorRender.ts`(`skipWarnings`·`background` 옵션) · `lib/records.ts`(`MIRROR_DB_ENABLED=false`+이중 차단) · `lib/bestRecords.ts`(mirror 허용·상한 48) · `App.tsx` · `TitleScreen.tsx` · `BossPortrait.tsx` · `PatchNotesModal.tsx` · `package.json`.
- **엔진·시간표·판정 0줄 변경**. 전투 값: 하트 5 · HP 16 · 유효 반격 4회 · 창 450f(불가능 540·무한 600) · 반격 창 300f(쉬움)/270f · 무적 90f · 피해 본체 2/분신 1 · 반격 본체만 · 단계 `hpToStage(16−4hits)`.
- **실전투 검증(390×844·1280×900, headless Chromium)**: 보통 4단계→**승리**, 방치→하트 5→3→1→0 **패배**, 무한 CYCLE HUD, 데스크톱 레이아웃. **ME-10 평균 16.67ms·p95 16.9ms·33ms 초과 0(60fps)**. 콘솔 오류 0 · 실패 요청 0 · `clock_tower_records` 쓰기 **0**(가드) · localStorage에 `bossId:'mirror'` 승리·패배 기록 · BGM `mirror` 지정 + `mirror.mp3` 404→`chrono.mp3` 폴백 재생(`AudioContext running`).
- **회귀**: typecheck 통과 · eslint 오류 0(경고 1 기존) · 전체 테스트 **4,559건**(직전 4,313 + 246) · build **466.35kB / gzip 135.47kB**(직전 424.87/124.74, +41.48kB/+10.73kB).
- **미완료·미검증**: **불가능 최종 폭주(§11-3) 미구현**(불가능은 4단계·반격 4회로 끝남 — S3-B 후보) · 사람 플레이 **0판** · 실기기·세로 화면 · S2 사람 판독(사후 확인 대기) · `mirror.mp3` 없음 · 연습 모드 UI(S4-A) · DB 저장(S5).

## [2026-12-12] Void 차지 링 페이드 보완 — 중첩 시 하드컷 방지 + 시각 검증 하네스 (렌더 전용, UI Beta 4.2.11 유지)

- **배경**: GPT 검수(스레드 `V4 조사 및 계측 (5)`) — A 조건부 승인. ① 테스트 전용 캔버스 하네스로 페이드 전/중/후 스크린숏 ② 단일 nullable 페이드 필드의 덮어쓰기(중첩) 동작 확인.
- **중첩 규칙 분리**: `nextCollapseFade(current, engine)` 추가 — 새 차지가 있으면 새 링으로 교체(타이머 12f), **없으면 진행 중인 페이드 유지**(중간에 지워져 α 0.5~0.9에서 하드컷 되는 것을 막음). `resetGame`은 그대로 null. 현재 시간표(전환 간격 180f+)에서는 도달 불가였던 이론적 경로를 닫았다.
- **하네스**: `scripts/voidFadeHarness.html`·`scripts/voidFadeHarness.ts`(테스트 전용, 게임 진입 미포함), `scripts/voidFadeHarnessQa.mjs`. 실제 `drawVoidCollapse`/`drawVoidCollapseFade`와 실제 엔진(차지 113/120) 사용. 패널 5장 밝기 합 **2,245,045 → 2,160,548 → 2,099,650 → 2,070,000**(=배경), 콘솔 오류 0.
- **검증**: 페이드 테스트 **37건**(+6: 중첩 교체·유지, 하네스는 별도 7검사) · Void 545건 · typecheck · eslint 오류 0 · build 424.87kB / gzip 124.74kB · 전체 **3,595건**.
- **미검증**: 사람 눈 확인(실플레이), 폭주 3~5구간 경계, 실기기. 배포 포함 시 PATCH(4.2.12) 대상.

## [2026-12-12] Chrono 탭 전환 자동 일시정지 실측 D — hidden→visible 재현 (검증 전용, 코드 변경 0줄, UI Beta 4.2.11 유지)

- **수정 날짜**: 2026-12-12 저녁 (Asia/Seoul)
- **배경**: GPT 승인 순서 B → C → A → **D**. 원격 QA 브라우저가 항상 `visible`이라 지금까지 못 재던 `visibilitychange` 경로를 Playwright에서 속성 덮어쓰기로 재현.
- **변경 파일**: `scripts/chronoPauseQa.mjs`(신규), `docs/CHRONO_PAUSE_QA.md`(신규), `package.json`(`qa:chrono-pause`·`qa:void-fade`), 이 문서. **게임 코드 0줄.**
- **결과(2회 반복, 각 12검사 전부 통과)**: ① `hidden` → 일시정지 오버레이 ② 3초 정지 동안 생존 시간이 늘지 않음(1→2, 1초 단위 내림 오차) · HP 감소 0 · 재개 0.8초 뒤 멈춘 지점에서 다시 흐름 · 카운트다운 6s→5s · 같은 단계 유지 ③ 재개 후 1.4초(90f) 피격 0 · 콘솔 오류 0.
- **한계**: `visibilitychange`를 속성 덮어쓰기로 재현(실제 OS 탭 전환·스로틀링은 실기기 필요), 공격 타이머의 밀리초 단위 보존은 1초 표시 한계로 화면에서 판정 불가, 무적 이후 피격 대조는 판 상황에 따라 두 번 다 나타나지 않아 관찰 기록으로만 남김.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,589건** · `npm run build` 424.81kB / gzip 124.72kB(A와 동일 — 게임 코드 무변경).

## [2026-12-12] Void V2-05 차지 링 페이드 A — 구간 경계에서 닫힌 링을 12f 알파 감쇠로 지움 (렌더 전용, UI Beta 4.2.11 유지)

- **수정 날짜**: 2026-12-12 저녁 (Asia/Seoul)
- **배경**: GPT 승인 순서 B → C → **A** → D. `VOID_QA_CMD027` V-4 / `VOID_UNVERIFIED_ITEMS_CMD028` — 폭주 1·5구간이 차지(120f) 중에 끝나 링이 99.2% 닫힌 채 폭발 없이 사라지던 시각적 허점.
- **버전**: **변경 없음**(`Beta 4.2.11` 유지, 배포 없음). 판정·패턴·수치·시간표 무변경(렌더 전용).
- **변경 파일**: `src/game/voidBoss.ts`(`VOID_COLLAPSE_FADE_FRAMES`·`VoidCollapseFade`·`snapshotVoidCollapseCharge`), `src/game/voidRender.ts`(`drawVoidCollapseFade`), `src/components/VoidBattle.tsx`(엔진 재생성 7곳 직전 스냅숏·그리기 단계에서만 타이머 감소·reset 시 초기화), `tests/voidCollapseFade.test.ts`(신규 31건), `scripts/voidFadeQa.mjs`(신규), `docs/VOID_COLLAPSE_FADE_QA.md`(신규), 이 문서.
- **동작**: 구간 전환·턴 종료·폭주 종료로 엔진이 새로 만들어질 때, 직전 차지 링(링·안전 통로 4곳·안쪽 점선)을 12프레임 동안 `globalAlpha = timer/12`로 감쇠한다. 차지 중이 아니면 아무 것도 남기지 않는다(`null`) → 기존 동작 동일.
- **판정 무변경 증명(단위)**: 스냅숏이 엔진을 바꾸지 않음(JSON 전후 동일), 차지→폭발 **120f**, 파동 **20발**(요청 28 − 통로 4곳 30°), 잔해 **6발**, `COLLAPSE_GAP_HALF_DEG = 15`·통로 4곳 유지, 폭주 시간표(예고 120f·5구간·1,374f) 불변.
- **브라우저 실측**: `?playtest=rampage` 1→2구간 경계 전후 캔버스 60fps 캡처에서 링 화소가 **319 → 208 → 86 → 0**(3프레임 단계 감소, 단일 프레임 하드컷 아님), 콘솔 오류 0. 단 이 경계의 링은 코어와 겹칠 만큼 작아 화소 분리가 불완전하고, 수정 전 빌드 비교는 시작 시각 지터로 결론을 내지 못했다(자료 삭제) — **눈으로 보는 스크린숏은 미확보**.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,589건**(직전 3,558 + 31) · `npm run build` **424.81kB / gzip 124.72kB**.
- **미검증**: 사람 눈 확인, 폭주 3~5구간 경계 캡처(서 있는 플레이는 1~2구간에서 사망), 실기기·세로 화면, 실제 배포 경로. 배포 포함 시 PATCH(4.2.12) 대상.

## [2026-12-12] 테스트 진입 C — Void 최종 폭주 관찰 모드 (?playtest=rampage, 테스트 전용, UI Beta 4.2.11 유지)

- **수정 날짜**: 2026-12-12 저녁 (Asia/Seoul)
- **배경**: GPT 승인 순서 B → **C** → A → D. C = `docs/VOID_UNVERIFIED_ITEMS_CMD028.md` §3의 H-02·H-06(폭주 1·2구간 압박)을 **불가능 4단계 통과 없이** 관찰하기 위한 테스트 진입.
- **버전**: **변경 없음**(`Beta 4.2.11` 유지, 배포 없음). 일반 플레이·패턴·시간표·판정 무변경.
- **변경 파일**: `src/game/playtest.ts`(`rampage` 값·`VOID_RAMPAGE_PLAYTEST_VALUE`), `src/game/modes.ts`(`PlaytestConfig`를 유니온으로), `src/components/VoidBattle.tsx`(`beginRun` 테스트 진입·TEST 배지·저장·업적 차단), `tests/playtest.test.ts`(+23검사 → 91건), `scripts/playtestQa.mjs`(폭주 17검사·재도전), 이 문서.
- **동작**: `?playtest=rampage`만 타이틀을 건너뛰고 보이드 인트로 → 시작 시 `startRampage` 직접 호출(예고 120f=2.0초 + 5구간 1,374f=22.9초, 엔진 상수 그대로). 헤더 `[TEST] 최종 폭주` + TEST 배지, 결과 화면 `TEST 모드 · 기록 미저장`.
- **4단계 미통과 처리**: `bossHits = 0`·`stageNo = 4`만 두고 폭주를 호출한다. 스테이지 클리어 판정·보스 피격·클리어 기록 없음.
- **차단 경로**: `submitRun`(승리·패배 모두)·`saveRecord`(VOID_DB_ENABLED)·`evaluateVoidAchievement` 호출을 `isPlaytestVoid`로 막고, 최고 기록을 읽지도 않는다.
- **브라우저 실측(로컬 프로덕션 빌드 · Playwright · 41/41 통과)**: 인트로 `[TEST]`·4단계 미통과·2.0/22.9초 문구, 시작 직후 `[TEST] 최종 폭주`·폭주 시작 메시지·카운트다운, 예고 후 1구간(붕괴+반전)·2구간(궤도 폭풍) 진행, 폭주 중 패배 → 결과 `TEST 모드 · 기록 미저장`, `다시 도전`도 테스트 모드 재시작, 저장소 전후 동일·업적 쓰기 0·Supabase 요청 0·콘솔 오류 0, `?playtest=Rampage`는 기존 타이틀.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,558건**(직전 3,535 + 23) · `npm run build` **423.79kB / gzip 124.65kB**.
- **미검증**: 사람 플레이 0판, 폭주 3~5구간 화면 캡처(서 있는 플레이가 1~2구간에서 사망), 실기기·세로 화면, 실제 배포 경로. 배포 포함 시 PATCH(4.2.12) 대상.

## [2026-12-12] 테스트 진입(?playtest=8|10|12) — Gear Knight 8·10·12사이클 관찰 모드 (테스트 전용 경로, UI Beta 4.2.11 유지)

- **수정 날짜**: 2026-12-12 저녁 (Asia/Seoul)
- **배경**: 승찬님 새 지시("기존 보스 3종이 완벽하게 작업이 끝났다고 판단되면 나한테 말을 하고 미러 보스로 넘어가") → GPT 스레드 `V4 조사 및 계측 (4)`가 **B → C → A → D** 순서로 승인. B = `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md` §4의 테스트 진입을 재요청 기준 5개로 구현.
- **버전**: **변경 없음**(`Beta 4.2.11` 유지, 배포 없음). 일반 플레이 경로·난이도·패턴·기록 규칙 무변경, 무한모드 시작 사이클 기본값도 1.
- **변경 파일**: `src/game/playtest.ts`(신규 — 파싱 계약), `src/game/modes.ts`(`PlaytestConfig`), `src/App.tsx`(URL 진입), `src/components/GearKnightBattle.tsx`(시작 사이클·TEST 표시·저장 차단), `tests/playtest.test.ts`(신규 68건), `scripts/playtestQa.mjs`(신규 Playwright 23검사), `package.json`(`test:playtest`·`qa:playtest`), `docs/PLAYTEST_ENTRY_QA.md`(신규), 이 문서.
- **동작**: `?playtest=8|10|12`만 타이틀을 건너뛰고 해당 사이클 1단계로 시작. 헤더 `[TEST] 사이클 N · 단계`, HUD `TEST` 칩·`TEST · 기록 미저장`. 허용값 밖(9·13·08·abc·중복·빈 값)은 `null`로 버려 기존 타이틀과 완전히 동일하게 동작한다.
- **안전 계약 5기준**: ① `submitRun` 호출 차단(recordTarget none) ② 최고 기록 읽기·비교·갱신 0 ③ 업적 평가·`saveRecord` 경로 차단 ④ TEST 상시 표시 ⑤ 허용값만·무파라미터 무영향.
- **브라우저 실측(로컬 프로덕션 빌드 · Playwright · 23/23 통과)**: 8사이클 진입·TEST·`CYCLE 8` 유지, 가만히 둔 판이 패배까지 도달해 결과 경로 실행, 결과 화면 `TEST 모드 · 기록 미저장`·`최고 기록 갱신!` 없음, **최고 기록 저장소 전후 바이트 동일**, 업적 저장소 키 없음(쓰기 0), Supabase/기록 네트워크 요청 0, 콘솔 오류 0, 12사이클 진입, 거부 경로 3종은 기존 타이틀.
- **검증**: `npm run typecheck` 통과 · `npx eslint src` 오류 0(경고 1 기존 `BossBattle.tsx`) · 전체 테스트 **3,535건**(직전 3,467 + 68) · `npm run build` **422.61kB / gzip 124.34kB**(직전 421.56kB, +1.05kB).
- **미검증**: 사람 플레이 0판(이 모드는 관찰 도구이며 H-02~H-04 판정이 아니다), 실기기·세로 화면, 실제 배포 사이트 경로. 배포 번들에 포함되면 PATCH 증가(4.2.12) 대상.

## [2026-12-12] 목표 3(N3) 정의·의존성 확정 + 인증 클라이언트 테스트 기반 (문서·테스트 전용, UI Beta 4.2.11 유지)

- **수정 날짜**: 2026-12-12 오전 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261212-030` — 승찬님이 CMD-029(사람 플레이)를 나중에 하겠다고 하고 다른 작업을 계속하라고 지시 → GPT와 상의해 **A안(N3 정의·의존성 문서 + 클라이언트/테스트 범위)** 승인.
- **버전**: **변경 없음**(`Beta 4.2.11` 유지). 게임 로직·밸런스·패턴·DB·인증 플래그(`AUTH_ENABLED=false`·`BEST_SYNC_ENABLED=false`) 무변경. `src/lib/auth.ts`는 **순수 함수 분리만**(+47/−13, 동작 불변) → 번들 **421.56kB / gzip 123.18kB**(직전과 동일) → **배포 없음**. 라이브 `index-BK33UfnF.js` 불변.
- **변경 파일**: `docs/N3_AUTH_DEFINITION_DEPENDENCIES.md`(신규), `tests/auth.test.ts`(신규 67검사), `tests/fakeSupabase.ts`(신규 — esbuild alias로 `@supabase/supabase-js` 대체), `src/lib/auth.ts`(`nicknameSaveError()`·`partitionSyncAttempts()` 분리, `authStateFrom(user, enabled)` 기본 인자), `package.json`(`test:auth` 추가·`test`에 편입), 이 문서·`docs/DEVELOPMENT_ROADMAP.md`·`docs/GPT_TO_PICKLE.md`·`docs/PICKLE_MASTER_TASKS.md`.
- **N3 정의·의존성**: R-1~R-5 요건 → N3-01~N3-08 단계별 완료 게이트. 차단 사슬 G0(익명 로그인) → G1(A단계) → N3-03 → N3-04 → N3-05 → N3-06 → N3-08, N3-07 병렬. G0·G1·G2 모두 **승찬님 명시적 최종 승인** 항목이며 현재 전부 대기.
- **클라이언트 검증(신규 67검사)**: 플래그·클라이언트 생성 5 / 인증 상태 전이 12 / 승인 전 안전 동작 11 / 닉네임 오류 매핑 6 / 동기화 결과 분리 7 / `syncId` 멱등 17 / 저장소 불가 폴백 3 / 네트워크 차단 4. 가짜 클라이언트는 접근 시 즉시 throw, `fetch`는 테스트 환경에서 차단 → **서버 접근 0회·실제 네트워크 요청 0건**을 검사로 확인.
- **증명하는 것**: 승인 전 인증 모듈이 서버를 건드리지 않음, 오류 코드→문구 매핑, 동기화 성공/실패 분리, `syncId` 멱등, 저장소 불가 시 메모리 폴백. **증명하지 않는 것**: 실제 익명 로그인·`profiles` 저장·서버 UNIQUE·경합·RLS·세션 유지·실제 동기화·실기기·모바일 뷰포트.
- **검증**: `npm run typecheck` 통과 · `npx eslint src` 오류 0(경고 1 기존 `BossBattle.tsx`) · 전체 테스트 **3,467건**(직전 3,400 + 인증 67) · `npm run build` **421.56kB / gzip 123.18kB**(직전과 동일).
- **미검증**: 서버 동작 전체(DB 승인 전), 실기기, 닉네임 미리보기 모바일 뷰포트, 세션 유지(`persistSession`) 실측, `clock_tower_records` 현재 행 수 재확인.
- **금지 유지**: DB DDL/DML·COMMIT·RLS 변경 0건, 익명 로그인·profiles 저장·서버 중복 판정·기록 동기화 실행 0건, 게임 밸런스·패턴 변경 0건.
- **GPT 검수(2026-12-12, `6b1c48d4`)**: 구현·테스트 **승인**(인증 67건·전체 3,467건·typecheck·eslint·build·번들 MD5 동일). 단, 활성 인증 경로는 검증 완료로 처리하지 않음. 문서 **정정 3건** 반영 — ① N3-02 완료 게이트에서 G2(B단계) 제거, G2는 N3-06 이후 별도 승인 ② 134행(계획 당시 레거시 기준)과 146행(2026-12-11 운영 확인) 구분, 실행 직전 재조회 ③ §11 승인 문구를 G0→G1→G2 **순차 별도 승인**으로 분리. 후속 등록: `partitionSyncAttempts()`의 `syncedAt`은 시도 시각이며 서버 완료 시각이 아님 → `BEST_SYNC_ENABLED` 활성화 전 의미 확정(N3-05 선행 점검), 이번에 동기화 로직 변경 없음.

## [2026-12-12] Void 남은 미검증 항목 정리 — 4구분 정리·폭주 압박 균형·겹침 계측 (계측·문서·도구 전용, UI Beta 4.2.11 유지)

- **수정 날짜**: 2026-12-12 04:5x (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261212-028` — "불가능 전체 패턴 회피 가능성 / 폭주 1·2구간 압박 균형 / 궤도 파동과 일반 탄환 겹침 / 무한 9~12사이클 / 모바일 조작 / 기존 버그 재발 여부를 엔진·자동·사람·라이브 4구분으로 정리하고, 사람 검증 항목을 별도 표시".
- **버전**: **변경 없음**(`Beta 4.2.11` 유지). 게임 코드 `src/` **0줄**, DB(`clock_tower_records`)·인증·저장 구조 무변경 → 번들 **421.56kB / gzip 123.18kB**(직전과 동일) → **배포 없음**. 라이브 번들 `index-BK33UfnF.js`·Actions `48857657236` success 그대로.
- **변경 파일**: `docs/VOID_UNVERIFIED_ITEMS_CMD028.md`(신규), `scripts/voidQa028.ts`(신규 계측)·`scripts/voidMobileInput028.mjs`(조이스틱 포인터 실측), `package.json`(`report:void-qa-028`), `docs/data/void-qa-20261212/cmd028/`(리포트·원자료·스크린숍) 및 `raw-*cmd028-*`(재실행 태그), 이 문서·`docs/DEVELOPMENT_ROADMAP.md`·`docs/GPT_TO_PICKLE.md`.
- **① 불가능 전체 [재실행]**: 6케이스 21,924f(매 프레임 0px 여유 분석) — 자동 피격 **7회**·0px 여유 **0**·압축 강제 이탈 **0f**·패배 0·폭주 완주 6/6. CMD-026 기준선(피격 7·0px 0)과 **동일**. 패턴별 격리(시드 6): 붕괴 최대 48발·표면 여유 2.9px, 궤도 최대 78발·45.5px(링 회피 편향), 압축·반전은 탄환 0발(위치 계측: 구석 여유 +31.3~+39.0f 재확인).
- **② 폭주 1·2구간 [신규]**: 같은 잣대(120/80/48px·표면 여유) 5구간×시드 6. **1구간=짧고 밀착**(최대 26발이 전부 120px 내, 48px 23.3%, 표면 여유 8.1px), **2구간=길고 광범위**(최대 84발, 91.7% 프레임이 120px 내 5발 이상, 표면 여유 45.5px). **4구간이 실질 최대**(최대 120px 내 50발·48px 25.2%). 3구간 탄환 0발(휴식).
- **③ 궤도+일반 겹침 [신규]**: 8조건×시드 6. **공격 파동 최대 4개 재확인**(불가능 2·3단계). 120px 겹침은 77~80%로 구조적(링 76/98px)이므로 밀착 48px 기준이 유효 — 불가능 2단계 11.3%, **4단계 5.1%(시드 1개 149f=27.6%)**, 무한 12-2 0.5%, 12-4 1.0%. 3단계는 일반 탄환 0발이라 겹침 0.
- **④ 무한 9~12 [재실행]**: 32케이스 18,096f — 피격 3·4·3·4회, 최대 탄환 115·115·115·116발, 0px 0·패배 0·궤도 생성 피격 0(V-2). 같은 잣대(2·4단계): 최대 탄환 114~126, 5발 이상 84~95%, 창 538→594f(+10.4%) — **단조 상승 없음(9~12 평탄)** 재확인.
- **⑤ 모바일 [신규/실기기 미실시]**: 뷰포트 360×640 캔버스 **304×304**·390×844 **358×358**, 조이스틱 **112×112**, 넘침·글자 잘림 0, 탭 44px, 콘솔 오류 0. 조이스틱 40px 포인터 드래그로 노브 이동·**플레이어 실제 이동**(360: −195px→+98px, 390: −59px→+84px), 놓으면 중앙 복귀, DB 쓰기 0·localStorage 불변. **실기기·가로·발열은 미실시**.
- **⑥ 버그 재발 [재실행]**: I-1 재현 안 됨(재발동 점프 0·여유 31.3~39.0f) / I-2 탄막 부족 재현 안 됨(폭발당 20/28/26+6) / I-2′ 중심 8px 무피해 **유지(V-1 보류)** / I-3 예고 없는 생성 **해소**(모든 파동 30f 예고) / 누적 **해소**(활성 파동 3, 폭주 2구간 최대 112→84, 4구간 111→90) / 링 점유 100%는 3파동에서 잔존(예고로 완화).
- **사람 검증 목록**: P1 H-01 불가능 1~4단계 1판(30~50분) · H-02 V-1 체크리스트(20~30분) · H-03 4번째 파동 잔상 라이브(20~40분), P2 H-04 무한 9~12 체감(60~90분) · H-05 실기기 조작(15~20분) · H-06 폭주 1·2구간 체감(10~15분), P3 H-07·H-08. T1 격리 6단계 절차를 문서 §3-1에 고정. **사람 플레이 0판**.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존 `BossBattle.tsx`) · 전체 테스트 **3,400건** · `npm run build` **421.56kB / gzip 123.18kB**(직전과 동일).
- **미검증**: 사람 플레이 0판(H-01~H-08), 실기기·가로·발열, 잔상 라이브(연습 모드 구조적 불가 → H-03).

## [2026-12-12] Void 후속 QA — V-4 설계 의도·궤도 밀도 계측·잔상 렌더 검증 (계측·문서·도구 전용, UI Beta 4.2.11 유지)

- **수정 날짜**: 2026-12-12 04:0x (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261212-027` — "폭주 1구간(V-4) 240f·폭발 1회가 의도된 값인지 설계 문서·커밋 기록을 조사해 보고 / V-1 사람 플레이 체크리스트 / 4번째 파동 정리 잔상 라이브 확인(테스트 진입·게임 코드 변경 없이) / 궤도 밀도·공정성 추가 계측(활성 파동·방출탄 포함 공격 파동·정리 후 잔여 탄환·동시 압박 프레임, 시드 고정 또는 여러 독립 시드)".
- **버전**: **변경 없음**(`Beta 4.2.11` 유지). 게임 코드 `src/` **0줄**, DB(`clock_tower_records`)·인증·저장 구조 무변경 → 번들 **421.56kB / gzip 123.18kB**(직전과 동일) → **배포 없음**.
- **변경 파일**: `docs/VOID_QA_CMD027_20261212.md`(신규), `scripts/voidQa027.ts`·`scripts/voidDissolveHarness.ts`·`scripts/voidDissolveShots.mjs`·`scripts/voidOrbitLive027.mjs`, `package.json`(`report:void-qa-027`), `docs/data/void-qa-20261212/cmd027/`(원자료 2·메타 2·스크린숍 23장), 이 문서·`docs/DEVELOPMENT_ROADMAP.md`·`docs/GPT_TO_PICKLE.md`.
- **V-4 판정**: 240f는 **의도된 값**(최초 구현 `6629fa2`부터 "0~4초 붕괴 연쇄" 주석·`duration: 240`·총 22초 1,320f, `VOID_QA_MATRIX` §3 VQ-I03 "0~4초" 3중 일치). **폭발 1회는 설계값이 아니라 `Beta 4.2.6` 재발동 하한 121f의 부작용**이다 — 차지 0f·122f 시작, 폭발 120f 1회, 2차 폭발은 **241f**로 구간 끝 240f보다 1f 늘고, 240f 시점 차지 잔량 **1f(예고 링 99.2%)**. 구간 문구 "연속으로 붕괴"와 동작이 어긋난다.
- **2차 폭발 영향(모델 재실행)**: 242f=폭발 2회지만 2차 탄환이 경계에서 즉시 소멸(수명 1f) / 250f 9f / 262f 21f·총 1,396f(23.27초) / 300f 59f·1,434f. **cadence 0.55→0.50은 하한 121f 때문에 실효 없음**(실측 폭발 프레임 동일). 탄환 0발 구간은 3구간(6.9초)뿐이고 1·4·5구간은 붕괴가 구간의 99%를 점유 → 2차 폭발은 가장 빽빽한 구간에만 압박을 더한다. **GPT 결정: 권고 A(현상 유지) 수용, 262f 미채택, 차지 링 페이드 연출은 별도 과제.**
- **추가 계측(42실행 · 조건 7 × 시드 1~6 · 21,132f)**: 활성 궤도 파동 3 상한 **42/42 준수**. 그러나 **방출탄 포함 공격 파동은 최대 4**(불가능 2·3단계 각 29프레임, 6/6 시드) — "활성 파동 ≤3"이 공격 전체 밀도의 상한이 아니다. 120px 내 동시 파동 최대 4(궤도 3 + 방출 1). **방출탄 2파동 동시 존재 0/42, 120px 내 방출 2파동 압박 0f/42** — 방출까지 196~471f(첫 방출 380f)가 걸리고 파동 간격이 96~230f여서 창 후반 1회 방출 뒤 곧 정리된다.
- **정리 후 잔여 탄환**: 26발 제거 + 26발 생성으로 궤도탄 **78/75/84발 유지** → 정리는 "무한 누적 방지"이지 밀도 감소가 아니다. 정리된 파동의 방출탄 잔존은 0(정리 시점이 방출보다 이름). 정리 발생: 불가능 4단계 472f·무한 6사이클 475f·무한 12사이클 439f·575f·폭주 2구간 678f. 불가능 2·3단계·무한 2사이클은 창 안에서 4파동 미도달로 정리 없음.
- **잔상**: 상수 12f인데 실제 렌더는 **11f**(생성 프레임에 `life−1`). 무한 12사이클은 정리 2회로 22f.
- **라이브**: 배포본 `Beta 4.2.11`(`index-BK33UfnF.js`) 연습 모드(궤도) 12초 관찰 — 연습 창 450f·normal 간격 190f라 파동은 30/220/410f, **4번째는 600f로 구조적으로 불가**. 창 종료(7.5초)마다 엔진 재생성·새 예고 확인. 콘솔 오류·경고·pageerror **0**, DB 쓰기 **0**(GET 2), localStorage 전후 동일. **잔상 라이브 확인은 미실시**(GPT: A 사람 직접 플레이 승인, `?playtest`·전용 진입 미승인).
- **렌더 하네스(게임 코드 무변경)**: 실제 `voidRender.ts`+`voidBoss.ts`를 esbuild로 묶어 Playwright Chromium 캔버스에서 실행 — 정리 **472f**, 잔상 **26개**, **11프레임 렌더**, 잔상 유/무 픽셀 차이 **1,614→4,361px**, 최대 채널 차 247→47, 콘솔 오류 0. **라이브(배포본) 검증과 구분해 기록**한다.
- **V-1 사람 체크리스트**: 불가능 1단계(붕괴가 이미 플레이어 조준)에서 붕괴 5회 이상, V1-A~F(발견 회차·유지 안정성·이탈 대응·시간 이득·겹침·재미 판단), 판정 규칙 사전 고정. 연습 모드는 normal이라 조준이 코어 → **중심 전략 재현 불가**(실측). 생성 반경·판정 변경 없음.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존 `BossBattle.tsx`) · 전체 테스트 **3,400건** · `npm run build` **421.56kB / gzip 123.18kB**(직전과 동일).
- **미검증**: 사람 플레이 0판(V-1 세 판단·V-4 체감), 잔상 라이브, 실기기·가로 모드·발열.

## [2026-12-12] 보이드 궤도 탄막 — 30f 예고·동시 파동 3개 제한 (Beta 4.2.11)

- **수정 날짜**: 2026-12-12 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-026` 계측 결과에 대한 GPT 승인 — "V-2와 V-3 구현 승인, V-1 보류, V-4 현상 유지". 구현 조건: 예고 30f(0.5초) 고정·예고 위치와 생성 위치 일치·기존 공격 정보 가림 금지·파동별 소속 구분·동시 활성 파동 3개·예고 없는 생성 0·기존 패턴 회귀·엔진/자동 분리·PATCH 1 증가.
- **버전**: **`Beta 4.2.11`**(게임 코드 수정 → PATCH +1). 번들 **421.56kB / gzip 123.18kB**(직전 417.69kB / 121.96kB, +3.87kB / +1.22kB).
- **변경 파일**: `src/game/voidBoss.ts`(예고·상한·예측), `src/game/voidRender.ts`(예고·잔상 렌더), `src/components/PatchNotesModal.tsx`·`TitleScreen.tsx`(버전), `tests/voidBoss.test.ts`(+22), `tests/voidDodge.test.ts`(폭주 2구간 기대값), `scripts/voidQa026.ts`·`scripts/voidOrbitWarnShots.mjs`, 문서 4종.
- **V-2 예고**: 궤도 파동이 즉시 생성되지 않고 `orbitWarn` 30f 뒤 생성된다. 예고 동안 **실제 생성될 좌표**(코어 이동을 결정적으로 전개한 위치)에 점선 링 2개(76/98px)·유령 탄환·남은 시간 호·`궤도 예고` 라벨을 그린다. 예고 좌표-생성 좌표 오차 **<0.001px**(테스트 고정), 재발동 포함 모든 파동 30f(첫 파동은 패턴 시작 프레임을 그리지 않아 31f).
- **V-3 상한**: 동시 활성 파동 **최대 3**. 4번째 파동에서 가장 오래된 파동의 **궤도 중 탄환만** 정리하고 방출된 탄환은 유지, 12f 잔상으로 사라짐을 알린다. 폭주 2구간 최대 동시 탄환 **112/140 → 84**, 무한 12-2 **142 → 116**, 102케이스 최대 **164 → 144**.
- **효과**: 세 번째 파동에서 링76 점유율 100%(임의 위치 즉시 피격)였던 구조가, 예고 30f로 "보고 비키는" 패턴이 됐다. 링 점유율 자체는 3파동에서 100%까지 오르지만 반응 시간이 생겼다.
- **회귀**: 공간 압축(8조건)·특이점 붕괴(5구간) 수치 불변 — 압축 깊이·halfW·붕괴 차지 120/폭발 119·폭발당 탄환 20/28/26 동일. 자동 회피 102케이스 70,724f: 피격 28→31(난수열 변화 포함), 같은 프레임 생성탄 피격 13→11, 0px 여유 0·압축 강제 이탈 0·패배 0.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,400건**(voidBoss 545) · build 성공 · 로컬 프리뷰에서 4패턴 정상·콘솔 오류 0·60fps.
- **미검증**: 사람 플레이(예고 인지·새 밀도 체감), 실기기, 장시간 라이브. V-1(붕괴 중심 구멍)·V-4(폭주 1구간 2차 폭발)는 **미승인·현상 유지**.

## [2026-12-12] Void 실플레이 QA·밸런스 1차 계측 (계측·도구 전용, UI Beta 4.2.10 유지)

- **수정 날짜**: 2026-12-12 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-026` — "Void 실플레이 QA·밸런스 착수 승인. 엔진·자동 회피·패턴별 안전경로 계측·라이브 관찰부터. 밸런스 조정은 근거 먼저. 기존 이슈 3건이 현재 코드에서 여전히 재현되는지부터 확인하고, 이미 수정된 항목을 다시 수정하지 않는다."
- **버전**: **변경 없음**(`Beta 4.2.10` 유지). 게임 코드 `src/` **0줄**, DB(`clock_tower_records`)·인증·저장 구조 무변경 → 번들 **417.69kB / gzip 121.96kB**(직전과 동일) → **배포 없음**(문서·도구만).
- **변경 파일**: `docs/VOID_QA_CMD026_20261212.md`(신규), `scripts/voidQa026.ts`(계측), `scripts/voidLiveQa026.mjs`(라이브 관찰), `package.json`(`report:void-qa-026`), `docs/data/void-qa-20261212/`(원자료·스크린숍 9장), 이 문서·`docs/DEVELOPMENT_ROADMAP.md`·`docs/VOID_QA_MATRIX.md`·`docs/GPT_TO_PICKLE.md`.
- **4구분**: 엔진 **실시**(압축 8조건 4,146f · 폭주 5구간 + 중심 12offset×5 + 중심유지 5 · 궤도 5조건 2,000f) / 자동 회피 **실시**(**102케이스 70,724f**, 0px 여유 분석 27,988프레임) / 사람 플레이 **미실시(0판)** / 라이브 **실시**(배포본 4패턴 관찰, 콘솔 오류 0, DB 쓰기 0, localStorage 무변경) — 실기기 미실시.
- **이슈 1 공간 압축 — 재현 안 됨(수정 유효)**: 재발동 점프 **0회**(이전 결함 143px), halfW 최대 변화 2.0px은 확장 단계 정상값, 최악 위치(구석) 여유 **+31.3~+39.0f**, 자동 회피 압축 피해 **0회**, 안전 영역 강제 이탈 **0f**. 사람 반응(15f) 제외 실질 여유 16f(0.27초)는 관찰 항목.
- **이슈 2 폭주 붕괴 — 부분 재현**: "탄막 0발" 결함은 **재현 안 됨**(4.2.6 유효, 폭발당 파동 20/28/26발+파편 6발). **"중심 정위치 무피해"는 재현** — 탄환 생성 반경 18px 때문에 폭발 중심에 반지름 6~8px의 안전 구멍이 있고, 중력 보정 입력으로 중심에 머물면 5구간 전부 **피해 0회**(중심은 조준점보다 40px 위 → 이동 15f, 예고 120f). 부수: 폭주 1구간(240f)은 첫 차지 폭발이 120f, 두 번째 차지 폭발이 242f로 **구간 끝을 2f 넘겨 잘려 폭발 1회**.
- **이슈 3 궤도 — 재현**: 파동은 예고 없이 링(76/98px) 위에 22~28발을 한 프레임에 생성하고 **재발동마다 누적**(2단계 3파동 66발). 링76 점유율 53%→**100%** (불가능 2단계 3파동·무한 12-2 2파동), 폭주 2구간은 5파동 140발로 링87까지 93.3%. 생성 각도는 결정적이므로 "무작위"가 아니라 **"예고 없는 누적 생성"** 이 정확한 원인.
- **자동 회피**: 102케이스 · 70,724f · 패배 0 · 피격 28회(붕괴 파동 12 · 붕괴 파편 7 · 궤도 방출 9 · 궤도 생성 0 · 압축 0), 그중 **같은 프레임 생성탄 피격 13회(46%)**. 0px 여유 0케이스. 궤도 생성 피격 0회는 에이전트가 링을 회피하도록 설계된 결과이며 사람의 안전을 뜻하지 않는다.
- **라이브**: `Beta 4.2.10`(`index-k1tUbtD3.js`, Actions `48832410765`) 4패턴 관찰, 캔버스 480·**60fps**, 콘솔 오류·경고·pageerror 0, supabase **쓰기 0**(GET 5), localStorage 전후 동일. 연습 모드만 사용해 기록·업적·최고 기록 무접촉.
- **수정 후보(구현 안 함)**: V-2 궤도 파동 예고(0.3초) / V-3 파동 재발동 시 궤도탄 정리·상한 / V-1 폭발 내부 구멍 제거 / V-4 폭주 1구간 2차 폭발 포함. 우선순위 제안 **V-2 → V-3 → (사람 후) V-1 → V-4**, 압축은 현상 유지.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,378건** · build 동일(417.69kB / gzip 121.96kB).
- **미검증**: 사람 플레이 0판, 실기기·가로 모드·발열, 장시간 라이브, V-1~V-4 구현·회귀(승인 전).

## [2026-12-12] Gear Knight 미검증 항목 정리 (문서·검증 계획 전용, UI Beta 4.2.10 유지)

- **수정 날짜**: 2026-12-12 02:10 (Asia/Seoul) — 지시는 2026-12-11 등록
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-025` — "기존 Gear Knight 8~12사이클 엔진 검증과 자동 회피 결과를 최신 커밋 기준으로 재확인 / 엔진·자동 회피·사람 플레이·라이브로 분리 / 사람 플레이·장시간 라이브·실제 모바일 기기 등 미검증 항목을 구체적 체크리스트로 / **T1 격리 프로필** 공식 절차 포함 / 테스트 모드·임시 진입 추가 금지 / 기존 결과를 새 테스트처럼 표현 금지".
- **버전**: **변경 없음**(`Beta 4.2.10` 유지). 게임 코드 `src/` **0줄**(`git diff 5a9e783..HEAD -- src/ tests/ scripts/` = 0), DB(`clock_tower_records`)·인증·저장 구조·난이도 표·패턴·판정 무변경 → 번들 **417.69kB / gzip 121.96kB**(직전과 동일)이므로 **배포 없음**.
- **변경 파일**: `docs/GEAR_KNIGHT_UNVERIFIED_ITEMS_CMD025.md`(신규), 이 문서·`docs/DEVELOPMENT_ROADMAP.md`·`docs/GPT_TO_PICKLE.md`.
- **엔진 검증(이번 재실행, 커밋 `6358a61`)**: ① 2~4사이클 36케이스 + 안전 경로 6 — 상한 초과 0, 최대 동시 투척 16, 자동 피격 19회(투척 4·검격 15), 3-3 최소 여유 −18.2px ② **5~7사이클 36케이스 최초 계측** — 초과 0, 최대 16, 자동 피격 5사이클 15회(투척 14)·6사이클 13회·7사이클 8회, **비단조**(5사이클이 가장 많음) ③ 8~12사이클 84케이스 — 초과 0, 최대 16, twinThrow 441웨이브·2,393기어, 모델-실제 불일치 0, 톱니 최대 55발(8-3), 8-3 최소 여유 1.4px·12-4 −7.3px로 **직전 기록과 동일**.
- **4구분 실시/미실시**: 엔진 **실시(재실행)** · 자동 회피 **실시(엔진 하네스 내장)** · 사람 플레이 **미실시(0판)** · 라이브 **부분**(배포 번들이 현재 트리 코드와 일치하는지 문자열 검사만. 8~12 장시간 전투·실기기 미실시).
- **라이브 기준선 확인**: 내려받은 `index-k1tUbtD3.js`에 `Beta 4.2.10` 문자열과 `5a9e783`의 아레나 높이 상한 코드(`style:{maxHeight:…}`, 3곳)가 포함 → 배포본은 현재 트리 UI 코드와 일치. 로컬 번들 파일명 해시는 달랐다(`index-BFcS5u_q.js`, 빌드 환경 차이로 보임) — 화면·전투 검증으로 대체하지 않는다.
- **미검증 목록**: P1 8건(H-01 정식 1판 · H-02 8사이클 4단계 · H-03 10사이클 · H-04 12사이클/12-4 · H-05 2~4 체감 · H-06 5~7 체감 · D-01 안드로이드 실기기 · D-02 실기기 사운드), P2 9건(라이브 장시간·콘솔·탭 전환·중도 이탈, 17개 밀집 시인성, 배너 색 구분, 아레나 304px·가로 모드·`?playtest` 결정), P3 5건. 각 항목에 **검증 방법·합격 기준·필요 협조·예상 시간**을 붙였다.
- **T1 격리 프로필 공식 절차**: 6단계 — ① 평소 프로필 최고 기록·`localStorage` 스냅숏 ② 시크릿 창으로 라이브 접속 ③ 진입 전 타이틀 `무한모드 기록 없음`·인게임 `최고 —`·`첫 기록에 도전 중` 확인 ④ 세션 ⑤ 창 닫은 뒤 평소 프로필 값·해시 동일 확인 ⑥ DB 최근 기록 8건 동일 확인. 기록 보호 확인은 **3줄 증거**로 남긴다. 실기기에서 격리가 어려우면 A(자연 진입)만 하고 T0(평소 프로필 테스트 진입)는 금지.
- **완료 게이트 매핑**: `QA_MATRIX` 14장 A~C 항목별 상태(충족/부분/미충족)를 근거와 함께 정리. 체크박스는 증거가 없으므로 **하나도 체크하지 않았다** — 사람 플레이 증거가 비어 있어 Gear Knight는 아직 완료가 아니다.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,378건** · build **417.69kB / gzip 121.96kB**(직전과 동일) · 엔진 재실행 1~4·5~7·8~12.
- **다음**: Gear Knight 남은 사람 검증 순서(A 정식 1판 → B T1 3판 → C 실기기) 확정, **Void 실플레이 QA·밸런스 착수 승인 요청**.
- **GPT 검수(2026-12-12, 같은 스레드)**: 문서 작업 **승인** + **Void QA 착수 승인**. ① Void 엔진·자동 회피·라이브 관찰부터(밸런스 조정은 근거 먼저, 난이도 완료 판정은 사람 이후) ② Gear Knight 사람 검증과 **병행 승인**(G1-08~10·게이트 미완료 유지) ③ `?playtest`는 T1 세션 2회 후 재요청(이번 미구현) ④ 304px·가로 모드는 실기기 후 결정.
- **필수 정정 반영**: H-01을 "평소 프로필"로 적은 것이 기록 보호 결정과 충돌한다는 지적 → **H-01도 T1 격리 창에서 자연 진입**으로 수정(평소 프로필은 전후 기록 보존 확인에만, T0 계속 금지, 기록 보호 증거 없으면 시작 안 함). 문서 §5-1·§6-1·§7·§9·§12에 반영. 문서만 수정했고 **버전·배포 변화 없음**(`Beta 4.2.10`). **GPT가 정정을 재검수해 승인**(`1ce5ed0`).
- **Void 승인 기록**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-026`(NEW — 다음 실행에서 착수).

## [2026-12-11] Mirror 보스 설계 문서 (문서 전용·구현 금지, UI Beta 4.2.10 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-024` — "E 설계가 완료됐으므로 이제 2순위인 Mirror 설계 문서로 넘어가도 좋아. … **구현은 금지**야." 8개 필수 항목 1:1 대응.
- **버전**: **변경 없음**(`Beta 4.2.10` 유지). 게임 코드 `src/` **0줄**, DB(`clock_tower_records`)·인증·저장 구조·난이도 표·패턴·판정 무변경 → 프로덕션 번들 **417.69kB / gzip 121.96kB**(직전과 동일)이므로 배포 없음.
- **변경 파일**: `docs/MIRROR_BOSS_DESIGN.md`(신규, 17장 + 부록 2), 이 문서·`docs/DEVELOPMENT_ROADMAP.md`·`docs/GPT_TO_PICKLE.md`.
- **8개 항목 대응**: ① 복제 가능/불가 행동 — 판독·시간·판정 가시성 3기준 통과분만 복제, 전체화면 판정·무작위 스폰·입력 조작·2차 복제 금지(§3) ② 지연 — **Easy 60f / Normal 42f / Hard 30f / Impossible 24f, 하한 18f 고정**(§4) ③ 예고 — **하한 30f**(기존 크로노 검격 4단계·Void 압축과 동일), 필요 예고 `T_w ≥ 15f + D/2.6` 식으로 공격별 강제(§5) ④ 시각 구분 — **색 단독 금지**, 실선/점선·수축/확장·은백/자홍 3중 인코딩, 대비 4.5:1, 색각 3종 검증(§6) ⑤ 화면 가림 — 플래시 6f·흔들림 3px/8f·밝기 ±30%, 색반전·모션블러·예고선 위 오버레이 금지, 예고선 최상위 레이어(§7) ⑥ Impossible 복합 — P1~P7(**새 공격 0**, 한 시점 새 정보 1개, 금지 조합 3종, 예고는 줄이지 않고 개수만 증가)(§8) ⑦ 공정성 — **F-1~F-12**(안전 통로 ≥40px·30f 도달·동시 예고 상한·반격 창 중 공격 금지·강제 피격 0건)(§9) ⑧ 난이도 — 쉬움 "복제가 온다" / 보통 "복제를 읽는다" / 어려움 "복제를 이용한다" / 불가능 "겹침을 견딘다"(§10).
- **핵심 판단 4개**: ⓐ 가짜 분신 금지 — **분신 공격도 실제 피해**(1, 본체 2). 시행착오 강요는 불공정 ⓑ 복제는 "방금 본 것"의 복사(M-R1), 새 패턴 추가 금지 ⓒ 지연(Δ)과 예고는 같은 반응 예산을 나눠 쓰므로 **난이도·사이클에서 분리해 하한 고정** ⓓ 공정성은 감각이 아니라 하네스 계측으로 판정.
- **모드 구성**: 기존 구조 정합(하트 5·`BOSS_MAX_HP 16`·`BOSS_HITS_TO_WIN 4`·공격 창 450/540f·반격 `COUNTER_WINDOW 270`·폭주 예열 120f+22초). 무한은 지연 24f→18f(8사이클 하한), 분신 1→2(4사이클)→3(10사이클), 6사이클부터 **역순 복제**(새 공격 아님). 연습 4종은 설계만.
- **차별점**: 크로노=언제, 기어 나이트=어디로, Void=공간이 어떻게, **Mirror=무엇이 먼저**. 색 은백+자홍 `#f472b6`, BGM `mirror.mp3`(미제작·에셋 승인 필요).
- **구현 착수 시 영향(승인 후)**: 예상 2,400~2,800줄 + 에셋 1건, S0~S4 단계. **DB `boss_id` CHECK에 `'mirror'` 추가는 별도 마이그레이션·사용자 최종 승인 대상**(현재 제약 "chrono/gearknight/void").
- **검증**: `npm run typecheck` 통과 · `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`) · 전체 테스트 **3,378건** 통과(76+404+51+523+81+1,398+205+485+51+104) · `npm run build` **417.69kB / gzip 121.96kB**(직전과 동일, 게임 코드 무변경 확인).
- **미검증**: 사람 플레이·엔진 계측(ME-01~12)·자동 회피·색각/대비·라이브·실기기 — 전부 **미실시**(설계 문서이며 구현 후 대상).
- **승인 필요(Q1~Q8)**: 지연 하한 18f / 예고 하한 30f / 분신 실제 피해 / 반격 본체만 / 무한 역순 복제 / BGM 에셋 / DB CHECK 확장 / 분신 수 상한 3.
- **GPT 검수(1판, 같은 날)**: **방향 승인 · Q8 개체 수 정의 모순으로 최종 확정 보류.** Q1 조건부 승인(15f 반응 예산은 설계 가정) · Q2 승인+올림 · Q3 승인(겹침 피해 별도 검증) · Q4 승인+조건 4개 · Q5 승인 · Q6 방향 승인(제작은 구현 승인 후) · **Q7 보류(DB·CHECK·마이그레이션·운영 DB 접속 금지)** · Q8 모순 지적.
- **개정 2판(같은 날)**: §2-5 용어 정의 신설 — **개체(최대 3 = 본체1+분신2)·동시 공격(≤2)·동시 예고(≤4)·새 예고(≤1)** 분리. M-R6·F-11·§11-2 표 정정(10사이클+ 분신 3→2). 겹침 정의(`max(0, 30f−Δ)`) 도입으로 **Hard 18f 겹침 표기는 오류(실제 여유 0f)** 로 판명·정정, Impossible 6f·무한 8+ 12f만 겹침. T_w 올림 규칙(W-7, 40px→31f)·ME-13·14·15 신설. 게임 코드 0줄·번들 동일로 배포 없음. 커밋 `0ec8eed`.
- **GPT 재검수(개정 2판)**: **최종 확정**. 통과 10항(Q8 개체수·동시 공격 2·동시 예고 4·새 예고 1·겹침 12f·올림 31f·피해 1/2·반경 창 본체 식별·음악/DB 제한·304px 2px). 단 설계상 시간 관계이며 사람 대응 검증 결과는 아님 → 구현 후 별도. **확정 범위**: 문서 개정 2판=설계 기준 확정 / Mirror 구현·`mirror.mp3`·DB CHECK·마이그레이션 **미승인** / `Beta 4.2.10` 유지·배포 불필요.
- **다음 작업 지시**: `CMD-20261211-025` — Gear Knight 미검증 항목 정리(문서·검증 계획만, 테스트 모드·임시 진입 추가 금지, 엔진/자동/사람/라이브 분리, T1 격리 프로필 절차 포함).

## [2026-12-11] Gear Knight 무한모드 8~12사이클 실플레이 세션 설계 (문서 전용, UI Beta 4.2.10 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-023` 1순위(E) — "Gear Knight Endless 8~12사이클 실플레이 세션 설계(문서만)". 필수 6항목: ① 8·10·12사이클 진입 방식과 HUD ② 테스트 전용 진입과 정식 기록의 구분 ③ 사이클별 압박·탄막 밀도·안전 공간 ④ 피격 시점·원인·반복 실패 패턴 ⑤ 피로도·장시간 플레이 ⑥ 사람 플레이와 자동 회피 결과의 별도 기록.
- **버전**: **변경 없음**(`Beta 4.2.10` 유지). 게임 코드 `src/` **0줄**, 기록 시스템(`bestRecords.ts`·`records.ts`)·저장 구조·DB·인증·난이도 표·패턴·판정 무변경 → 프로덕션 번들 **417.69kB / gzip 121.96kB**(직전과 동일)이므로 배포 없음.
- **변경 파일**: `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md`(신규), 이 문서·`docs/DEVELOPMENT_ROADMAP.md`·`docs/GPT_TO_PICKLE.md`.
- **진입 시간(계산)**: 60fps·무패배·무일시정지 가정에서 **8사이클 1단계 4:30**, **10사이클 5:59**, **12사이클 7:28**, 13사이클 8:12. 하트는 사이클이 올라도 회복되지 않는다(`advanceEndless`는 보스 HP만 리셋).
- **진입 방식 3안**: A 자연 진입(코드 0줄·정식 기록 정당·최고 대표성) / B 테스트 전용 진입 `?playtest=8`(약 60~90줄·기록 없음·**승인 후 구현**, 4파일 변경 설계) / C 연습 모드 확장(**부적합** — 단일 패턴·450f·전환 없음). 권고: 정식 판정은 A, 반복 관찰은 B. GPT 원안(연습 모드 티어)과 다른 이유를 문서에 적었다.
- **기록 분리**: 코드 확인 결과 무한모드는 **DB에 쓰지 않고**(`saveRecord`는 normal/impossible에서만 호출), 위험은 `localStorage` 최고 기록 1건뿐이다. 8사이클 테스트는 시작부터 4분 30초라 패배 시 기존 최고 기록을 **영구히 덮어쓴다**. 그래서 T0(무격리, 금지) / **T1 격리 프로필(시크릿 창, 오늘 코드 0줄)** / T2 테스트 모드 `recordTarget:'none'`(승인 후) / T3 백업·복원(비권장) 4등급으로 정리하고, T1 절차와 사후 확인 3줄(격리 창 최고 `—`, 평소 프로필 값 동일, DB 최근 기록 동일)을 명시했다.
- **관찰 설계**: 8·10·12사이클 × 4단계 **12개 체크포인트**, 밀집도 D0~D4(≤6 / 7~10 / 11~13 / 14~16 / 판독 불가), 안전 공간 S0~S3(30f 무피격 경로 폭 기준, 480px 아레나에서 24px≈5%), 패턴별 관찰 항목(투척 16 상한·역회전 10사이클부터·검격 2연타 0.9초·톱니 최대 55발).
- **피격 기록 형식**: 3계층(세션/시도/피격 이벤트), 11개 필드(`t`·`cycle-stage`·남은 창·원인·위치 9분할·직전 행동·회피 시도·재현성·증거·메모), 원인 코드 8종(TH/TW/CR/SL/SE/RO/CH/UN), 반복 판정(같은 사이클-단계 3회 중 2회 같은 원인·같은 위치대), 실패 횟수만으로 불가능 판정 금지.
- **피로·장시간**: 판당 4:30~7:28, 세션 **25분**·하루 2세션(60분 상한), 판 사이 5분 휴식, 중단 규칙 4개(같은 원인·위치 2연속, 1~2사이클 사망 3회, 어지럼, 3판 연속 불공정 감정), 12사이클은 세션 마지막에 단독 배치.
- **4구분 분리**: 모든 수치에 `[엔진]`·`[자동]`·`[사람]`·`[라이브]` 태그, 금지 문장 목록(자동 생존≠사람 통과, 엔진 16≠화면 판독, 테스트 HP5≠10사이클 난이도), 판정 가능 범위 표, 어긋날 때의 해석 4가지.
- **엔진 기준값 재실행**: 현재 트리에서 `npm run report:gear-endless-812`를 8·10·12사이클 × 4단계 × 시드 1~3 = 36케이스로 실행 — 상한(16) 초과 **0**, 최대 동시 투척 기어 **16**, 톱니 탄환 최대 **55발**(8-3), 전체 개체 최대 68, 8-3 자동 최소 여유 1.4px·12-4 −7.3px. 위 17개 시절과 달리 초과가 없음을 재확인했다.
- **검증**: `npm run typecheck` 통과 · `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`) · 전체 테스트 **3,378건** 통과(76+404+51+523+81+1,398+205+485+51+104) · `npm run build` **417.69kB / gzip 121.96kB**(직전과 동일, 게임 코드 무변경 확인).
- **미검증**: 사람 플레이 **미실시**(문서의 체크포인트는 전부 빈칸), 라이브 검증 미실시(원격 자동 입력은 1회=1프레임이라 8사이클 도달 불가), 실기기(안드로이드) 조이스틱·화면 배율 체감 미검증.
- **승인 필요**: `?playtest=N` 테스트 전용 진입(4파일 60~90줄) — **GPT가 보류 결정**, 재요청 시 기준 5개 충족 필요. 테스트 모드 보상·기록 제외 원칙은 **확정**. 연습 모드 변경은 **하지 않기로 확정**.
- **GPT 검수(같은 날)**: **E 설계 승인**("E 설계는 승인할게"). ㉠ 별도 테스트 모드 판단 "적절"·기존 연습 모드 무변경 ㉡ T1 격리 프로필 1차 표준 승인(격리 창 `—` 확인 → 테스트 → 평소 프로필 localStorage 불변 → 정식 기록 목록 불변 유지) ㉢ 8-3·12-4 우선 관찰 승인, 단 `1.4px`·`-7.3px`는 엔진·자동 모델 값이며 사람의 회피 가능성·강제 피격 증거가 아님 ㉣ 12개 체크포인트·D0~D4·S0~S3·피격 11필드·원인 8종·반복 판정·세션 시간·중단 규칙·4구분 승인. **`?playtest` 구현은 보류**(재요청 기준: `recordTarget:'none'` 보장·정식 기록 불변·업적/해금/통계 미반영·TEST 배지 상시·8·10·12 외 거부 및 파라미터 없을 때 영향 없음). **테스트 모드 보상 제외 원칙 확정**(업적·진행도·정식 Endless 기록·최고 기록·보스 클리어 통계·해금·보상 절대 미반영, 12사이클 업적도 동일). **Mirror 설계 문서 착수 승인** — `docs/GPT_TO_PICKLE.md` `CMD-20261211-024`(8개 항목, 구현 금지).

## [2026-12-11] 모바일 HUD A~D 수정·재계측·통합 배포 (UI Beta 4.2.10)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-022` — 모바일 HUD QA(`CMD-20261211-021` 1순위)에서 발견한 MH-01~06 중 A~D 구현 승인, C는 '가로 완전 지원'이 아니라 **세로 모드 안내** 방식, MH-07 무변경.
- **버전**: `Beta 4.2.9` → **`Beta 4.2.10`** (PATCH: UI 레이아웃 수정 4건, 통합 배포 1회)
- **커밋**: `a44ab2e`(A 헤더 2행) · `2d08cf6`(B 크로노 CYCLE 패널) · `0bb69d9`(C 가로 세로 안내) · `b03994d`(D 터치 타깃·세로 수용·타이틀) · `5a9e783`(데스크톱 아레나 래퍼 상한) · `027603a`(패치노트)
- **변경 파일**: `src/components/GearKnightBattle.tsx`·`BossBattle.tsx`·`VoidBattle.tsx`(헤더 2행·아레나 높이 맞춤·버튼 44px·간격 축소·가로 안내 렌더), `src/components/RotateNotice.tsx`(신규), `src/lib/useLandscapeGate.ts`(신규), `src/components/TouchJoystick.tsx`(라벨 오른쪽), `src/components/SoundControls.tsx`(compact 44×44), `src/components/TitleScreen.tsx`(고정 버튼→본문·제목 break-keep·버전 대비), `src/components/PatchNotesModal.tsx`(4.2.10 항목), `scripts/mobileHudQa.mjs`(4뷰포트×3모드·가로 안내 계측), `docs/MOBILE_HUD_FIXES_4_2_10.md`(신규), `docs/data/mobile-hud-20261211/`(스크린숍 10장·`measurements-4.2.10.json`·`compare-4.2.9-vs-4.2.10.json`·`rotation-4.2.10.json`), 이 문서·로드맵·`docs/GPT_TO_PICKLE.md`.
- **A 헤더(MH-03)**: 3개 전투 컴포넌트 헤더를 1행(`타이틀로`+사운드) / 2행(제목+`사이클·단계` 라벨)으로 분리. `min-w-0 flex-1 truncate`·`shrink-0 whitespace-nowrap`. 360·375·390에서 제목·라벨 모두 **1줄**, 3분할 간격 0px → 행 간 2px·제목↔라벨 8px.
- **B 크로노(MH-04)**: 생존·최고 타이머를 메시지 상자에서 CYCLE 패널로 이동(기어·보이드와 동일한 3행 구조 + `최고 대비`·`도달/최고` 행 추가). 360×640 메시지 폭 **56.7px(5줄) → 231.6px(2줄)**, `회피 중...` 상자 밖 넘침 **22.1px → 0px**.
- **C 가로(MH-01)**: `(orientation: landscape) and (max-height: 540px)`에서 전투를 `pauseIfPlaying('rotate')`로 멈추고 세로 전환 안내(`RotateNotice`)만 표시. 세로 복귀 시 `resumeRun()`으로 같은 판 재개(무적 90f). 검증: 640×360에서 3초 대기해도 타이머 `생존 2초` 고정, 세로 복귀 후 2→3→5초 진행·하트 5 유지, 안내 화면 640×360·844×390 모두 스크롤 없이 수용, 데스크톱(1280×900·1440×1000·1024×768) 무영향.
- **D 터치·여백·타이틀(MH-02·05·06)**: 아레나를 남는 높이에 맞춰 축소(ResizeObserver, 상한 480) + 루트 `100dvh` + 간격/패딩 축소 + 조이스틱 라벨을 오른쪽으로(112px 유지, 세로 132.5→112px). **360×640 문서 723→640, 375×667 738→667 (초과 0)**. 사운드 44×44·`타이틀로` 52×44·`공격!` 62.7×44·`패치노트` 94×44·`설정` 72×44. 타이틀 고정 버튼을 본문 첫 줄로 옮겨 초상 가림 **0px**, 제목 360에서 **1줄(30px)**, 버전 표기 대비 **3.07:1 → 7.87:1**.
- **부작용(의도된 트레이드오프)**: 무한모드에서 조이스틱·44px 버튼·CYCLE 패널을 모두 넣으면 360×640 아레나가 **328 → 304px**(정사각 유지, -7.3%). 일반 모드는 328 유지. `off` 모드는 328(360)·343(375).
- **검증**: `npm run typecheck` · `npx eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,378건** · `npm run build` **417.69kB / gzip 121.96kB** · 라이브 재계측 **4개 뷰포트 × 조이스틱 3모드 = 105개 상태**(넘침 0·잘림 0·콘솔 오류 0) · Actions `48813807967` success(027603a), `48816833508`(5a9e783)은 워크플로 오류로 작업 0개 생성 후 **재실행 success** · 라이브 번들 `index-k1tUbtD3.js`에 `Beta 4.2.10`·안내·ResizeObserver 포함.
- **미검증**: 안드로이드 실기기·iOS 세이프에어리어, 실제 기기 회전(에뮬레이션은 `setViewportSize`), 글꼴 차이로 인한 줄바꿈, 사람 플레이 체감(아레나 304px), 사람 손가락 조작감.
- **사용자 확인 필요 2건**: ① 360 화면에서 아레나 328→304px가 답답한지(조이스틱 유지 vs 축소) ② 가로 모드로 플레이하고 싶은지(현재는 세로 안내만).
- **GPT 최종 검수(같은 날, 새 스레드 `6b1c1e1d`)**: A~D **브라우저 뷰포트 기준 통과**. 아레나 328→304px 트레이드오프는 "수용 가능"으로 판정. 검증 범위는 엔진·자동 회피 해당 없음 / 사람 플레이 미실시 / 라이브 뷰포트 완료 / **실기기 미검증**으로 구분하고, 실기기 테스트는 별도 미완료 항목으로 유지. `Beta 4.2.10`을 새 기준선으로 확정하고 **E(8~12 실플레이 세션 설계) 1순위 착수 승인**, Mirror 설계는 E 검수 후 2순위 — `docs/GPT_TO_PICKLE.md` `CMD-20261211-023`.

## [2026-12-11] 모바일 HUD QA — 4개 뷰포트 계측·검증 (문서·도구 전용, UI Beta 4.2.9 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-021` 1순위(모바일 HUD 좁은 화면 QA 착수 승인 — "결과는 브라우저 뷰포트 검증 완료 / 실제 모바일 기기 검증 미실시 / 사용자 확인 필요로 분리").
- **버전**: **변경 없음**(`Beta 4.2.9` 유지). 게임 코드 `src/` **0줄**, 난이도·버전·패치노트·DB·인증 무변경 → 프로덕션 번들 무변경(409.69kB / gzip 119.78kB)이므로 배포 없음.
- **변경 파일**: `scripts/mobileHudQa.mjs`(신규 Playwright 계측 하네스, 의존성 추가 없음), `docs/MOBILE_HUD_QA_20261211.md`(신규), `docs/data/mobile-hud-20261211/`(스크린숍 16장 + `measurements-20261211.json`), 이 문서·로드맵·`docs/GPT_TO_PICKLE.md`.
- **범위**: 라이브 `https://surerjw.github.io/BBS/`(배포 `41ef0b2`, `Beta 4.2.9`)를 Playwright Chromium으로 **360×640 · 375×667 · 390×844 · 640×360**에서 열어 타이틀 / 기어 나이트 무한·보통 / 크로노 무한·보통 / 보이드 무한(+나가기 1단계) **38개 상태**(뷰포트 4 × 9 + 데스크톱 조이스틱 2)를 DOM bounding box로 계측. 조이스틱은 `auto`(터치) · `always` · `off`(`localStorage`) 3가지로 분리 측정.
- **정상 확인**: 캔버스 비율 오차 **0.00%**(4개 전부) · CYCLE↔타이머 간격 **51/66/81/243px**(CYCLE 12 최악에서도 35px 이상) · 체력바 16px·상하 12px·캔버스 폭 일치 · 텍스트 잘림(`scrollWidth>clientWidth`) **0건** · 대비 최저 5.55:1(버전 표기 제외) · 조이스틱↔캔버스↔HUD 겹침 **0px** · 콘솔 오류 **0건** · DB insert **0건**(최근 전투 기록 8건 작업 전후 동일).
- **발견 이슈 7건(수정하지 않음)**
  - **MH-01 [높음] 640×360 가로**: 캔버스 480×480이 높이 360에 안 들어가 위 56px·아래 176px 잘림, 하트·조이스틱·CYCLE 패널·메시지 상자가 전부 화면 밖(문서 높이 846, 초과 486 — 크로노 405). 높이 기준 축소 제약·가로 레이아웃 없음.
  - **MH-02 [높음] 360×640·375×667 세로**: 문서 높이 723/738로 하단 메시지 상자가 화면 밖(360에서 y650~706). 조이스틱 112px+라벨 16.5px가 초과분의 원인(조이스틱 `off`면 정확히 640).
  - **MH-03 [중간] 헤더 3분할 간격 0px**: 기어 나이트 360·375·390 모두 0/0, 크로노 0.6/8.1px. 제목·`타이틀로`·`사이클 N단계`가 동시에 2줄로 접혀 `타이틀로이트`처럼 붙어 읽힘.
  - **MH-04 [중간] 크로노 무한 메시지 상자**: 메시지 폭 56.7px(360·375)·63.5px(390) → 14px 글씨 5줄(96.3px), `회피 중...`이 상자 오른쪽 22.1px(360)·7.1px(375) 밖. 타이머(178px)가 CYCLE 패널이 아니라 메시지 상자에 있어 생기는 구조 차이.
  - **MH-05 [낮음]** 터치 타깃 44px 미달 4종(사운드 28×28, `공격!` 62.7×32, `타이틀로` 높이 20, `패치노트/설정` 34).
  - **MH-06 [낮음]** 타이틀: 고정 `패치노트/설정`이 초상 상단을 94×22px 덮음, 제목이 360에서 `크/로노`로 단어 중간 줄바꿈, 버전 표기 10px 대비 3.07:1(AA 미달).
  - **MH-07 [정보]** 간섭 없음(정상) — 조이스틱 `always` 강제·`off` 모두 동일 좌표, 캔버스와 12px 간격.
- **보고 3구분**: **브라우저 뷰포트 검증 완료**(38개 상태) / **실제 모바일 기기 검증 미실시**(안드로이드 실기기·iOS 세이프에어리어·글꼴 차이) / **사용자 확인 필요 3건**(헤더 2줄 체감, 가로 모드 사용 여부, 11~12px·조이스틱 112px 체감).
- **다음 후보 5개(승인 요청)**: A 헤더 재배치(MH-03) · B 크로노 메시지 상자(MH-04) · C 가로 모드 대응(MH-01) · D 터치 타깃·세로 여백(MH-02·05) · E 8~12 실플레이 세션 설계(CMD-021 2순위).
- **GPT 결정(같은 날)**: **A~D 구현 승인 · E 문서 승인**, 순서 A → B → C → D(E 병행). C는 '세로 모드 안내' 방식으로 확정. 상세·통과 조건은 `docs/GPT_TO_PICKLE.md` `CMD-20261211-022`.
- **검증**: `npm run typecheck` · `npx eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,378건** · `npm run build` 409.69kB / gzip 119.78kB(직전과 동일). 하네스 재실행으로 수치 재현 확인.
- **재현**: `npm i --no-save playwright && npx playwright install chromium` 후 `node scripts/mobileHudQa.mjs`(필요 시 `QA_VIEWPORTS=360x640`, `QA_OUT=…`).
- **미검증**: 실기기 화면·조작감, 실기기 가로 모드(주소창 포함 시 높이 360 미만), 글꼴 차이에 따른 줄바꿈, 사람 플레이 체감.

## [2026-12-11] Gear Knight `twinThrow` room 준수 수정 + 17개 밀집 시인성 비교 (UI Beta 4.2.9)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md` `CMD-20261211-020` — 8~12사이클 재계측(CMD-019)에서 확인된 구조적 결함("`twinThrow`가 `room`을 무시해 상한 16을 넘긴다")에 대한 GPT 후보 A 승인.
- **버전**: `Beta 4.2.8` → **`Beta 4.2.9`** (PATCH: 상한 규칙 미준수 버그 수정)
- **변경 파일**: `src/game/gearKnight.ts`(`planTwinThrowWave` 신규 + `spawnThrowWave`의 `twinThrow` 분기), `src/components/TitleScreen.tsx`·`src/components/PatchNotesModal.tsx`(버전·패치노트), `tests/gearVisibility.ts`(신규 시인성 계측), `tests/gearEndlessHarness.ts`(시인성 표본·좌우 배분 기록), `tests/gearTwinThrowRoom.test.ts`(신규 1,398건), `tests/gearEndless812.test.ts`(기존 66→0 기준으로 갱신 · 397→485건), `scripts/twinThrowVisibility.ts`·`scripts/twinThrowCompare.ts`·`scripts/twinPeakPng.ts`(신규), `scripts/gearEndless812Report.ts`(새 식으로 갱신), `package.json`(스크립트 3개), `docs/data/*`(계측 JSON·실루엣 PNG), 이 문서·로드맵·`docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 32장·`docs/GPT_TO_PICKLE.md`.
- **수정 내용**: `spawnThrowWave`의 `twinThrow` 분기가 `perSide = max(2, min(3, ceil(n/2)))` × 좌우 2벌을 `room`과 무관하게 내던 것을, 좌우 합계를 `min(room, perSide×2)`로 자르도록 바꿨다. `room 1`은 플레이어가 있는 쪽 1개, `room 2~3`은 그 안에서 분배(남는 1개는 플레이어 쪽), `room ≥ 4`는 양방향 유지하되 합계 `room` 이하. `SOFT_CAP = 16`·회전기어·톱니(`chain`)·검격 배치·판정·난이도 표·DB·인증은 무변경.

| 항목 | 수정 전 `4.2.8` | 수정 후 `4.2.9` | 차이 |
| --- | --- | --- | --- |
| 상한(16) 초과 웨이브 | 66 | **0** | −66 |
| 초과분 합 | 66 | 0 | −66 |
| 최대 동시 투척 기어 | 17 | **16** | −1 |
| 16 초과 유지 프레임 | 85f / 49,680f | **0f** | −85f |
| twinThrow 생성 기어 | 2,412 | 2,393 | −19 (−0.8%) |
| 전체 생성 기어 | 2,928 | 2,909 | −19 (−0.6%) |
| 하네스 모델-실제 불일치 | 66 | 0 | −66 |
| 자동 정책 피격 / 잃은 HP | 48회 / 68 | 35회 / 55 | −13 / −13 |

- **생성량 예상치와 다른 이유**: GPT 예상 2,346개(−66)는 **room 수열이 그대로일 때**의 값이다(초과 66웨이브가 각 1개씩 덜 냄). 실제로는 덜 낸 기어가 차지하던 자리가 다음 웨이브의 `room`을 키워(room 3: 19→7, room 7: 15→32) 뒤 웨이브가 그만큼 더 내므로 실측 총량은 2,393개(−19)로 수렴한다. 새 규칙에서 `added = min(room, 6)`이므로 초과분은 구조적으로 0이다.
- **17개 밀집 시인성 비교 (개체 수 감소만으로 판정하지 않음)**
  - 수정 전 최대 기록은 17개였지만 그중 1개는 보스 앞 생성 지점(80px) 안이라, 경기장 위 투척 기어는 최대 16개였다. 84케이스 중 기록 17개 케이스 10건 → 0건.
  - **유일하게 기록이 17→16으로 바뀐 케이스 8-2-s3**(같은 시드): 최밀집 프레임에서 24px 이내 겹침 쌍 **8 → 5**, 최소 중심 거리 **1.59px → 12.22px**, 실루엣 덩어리 수 **10 → 12**, 한 덩어리로 붙은 기어 **6 → 4**, 최대 덩어리 기어 **5 → 3**, 덮은 면적 3.12% → 3.40%. 즉 겹쳐 한 덩어리로 보이던 기어가 분리됐다(실루엣이 커진 것은 겹침이 풀려 이빨이 드러난 결과). 이미지: `docs/data/dense-17-vs-16.png`(왼쪽 4.2.8 / 오른쪽 4.2.9).
  - 나머지 케이스는 `room ≥ 6`이라 생성량·배치가 같아 시인성 수치도 동일하다(투척 24px 쌍 합 41,099→39,953, 프레임당 평균 1.88→1.89, 최대 14→13). **전역 밀도는 사실상 불변**이고, 개선은 상한을 넘긴 프레임(85f, 0.2%)에 국한된다.
  - 래스터는 게임 캔버스가 아니라 `gearToothPath` 기하를 옮긴 2px 격자 근사 실루엣이다(색·발광·잔상 미반영).
- **보고 4구분**: 엔진 검증 **실시**(84케이스 49,680f, 웨이브 603건, 모델-실제 불일치 0) / 자동 회피 검증 **실시**(84케이스 전부 630f·348f 완주, 피격 35회·패배 0) / 사람 플레이 검증 **미실시(미검증)** / 라이브 검증 **미실시(미검증, 배포 후 표기·패치노트만 확인)**.
- **검증**: `npm run typecheck` 통과 · `npx eslint src` 오류 0(경고 1 기존 `BossBattle.tsx`) · 전체 테스트 **3,378건**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 81 · **gear-twin-room 1,398** · gear-endless 205 · gear-endless-812 **485** · void-dodge 51 · void-endless 104) · `npm run build` 성공(409.69kB / gzip 119.78kB).
- **재현**: `npm run report:twin-visibility`(GEAR_LABEL·GEAR_OUT·GEAR_PNG) · `npm run report:twin-compare` · `npm run report:twin-peak-png` · `npm run test:gear-twin-room` · `npm run test:gear-endless-812`.
- **미검증**: 사람 체감(상한 초과 1개가 실제로 보였는지), 8~12사이클 지속 라이브 플레이(약 8분), 모바일 실기기·HUD, 콘솔 오류 0건.

## [2026-12-11] Gear Knight 무한모드 8~12사이클 재계측·`twinThrow` 상한 추적 (문서·도구 전용, UI Beta 4.2.8 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md`의 GPT 결정(Beta 4.2.8 검수) — 다음 작업으로 8~12사이클 재계측 착수 승인. "게임 코드 변경 금지", "최소 3개 고정 시드", "`twinThrow` 초과는 최대 개수만이 아니라 발생 조건을 추적", "`twinThrow` 수정은 재계측 보고 후 재승인 전 착수 금지".
- **버전**: **변경 없음**(`Beta 4.2.8` 유지). 프로덕션 번들 무변경(407.89kB / gzip 119.11kB)이므로 배포·패치노트 변경 없음.
- **변경 파일**: `tests/gearEndlessHarness.ts`(투척 웨이브 정밀 기록 `ThrowWaveRecord` 추가), `tests/gearEndless812.test.ts`(신규 397건), `scripts/gearEndless812Report.ts`·`scripts/gearEndless812Compare.ts`·`scripts/gearSlashDrawProbe.ts`(신규), `package.json`(스크립트 4개), 이 문서·로드맵·`docs/GEAR_KNIGHT_ENDLESS_QA_8_12.md`(신규)·`docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 31장·`docs/GPT_TO_PICKLE.md`. **게임 코드 `src/` 0줄.**
- **계측**: 8·9·10·11·12사이클 × 1~4단계 × 시드 1·2·3 = 60건 + 대조군 1·4사이클 24건 = 84건(49,680f). 난이도는 무한모드 고정 `impossible`, 회피 정책은 룩어헤드 빔(20f·14빔·9방향).
- **결과 — `twinThrow` 상한 무시는 구조적**

| 항목 | 8~12사이클(60케이스) | 대조군 포함 84케이스 |
| --- | --- | --- |
| twinThrow 웨이브 / 생성 기어 | 378 / 2,068 | 441 / 2,412 |
| SOFT_CAP(16) 초과 웨이브 | **65 (17.2%)** | **66 (15.0%)** |
| 최대 동시 투척 기어 | 17 | 17 |
| 16 초과 유지 프레임 | 76f (0.2%) | 85f (0.2%) |
| 억제(room 0) | 0 | 0 |

  - 발생 조건: `n = min(room, clamp(목표,6))`, `perSide = max(2, min(3, ceil(n/2)))`, 생성 `perSide×2` → **초과는 `room ∈ {1,2,3,5}`에서만**. room 0은 억제, room 4·6~16은 넘지 않는다. 이론 최대 **19개(+3)**(이전 문서의 "이론 21"은 계산 오류).
  - 타이밍: 1번째 웨이브(tick 0, room 16) 0% → 4번째 5.9% → **6번째(350f) 35.3%** → 9번째 16.7%. `throwInterval 70f`와 기어 왕복 시간이 맞물려 room이 4~6에 머문다. 2~4사이클(36케이스 관측 1건)과 달리 후반 사이클에서는 **매 창 반복**된다.
  - 최대 동시 기어는 4·8·9·11사이클 17, 10·12사이클 16 — **12사이클 급등 구간 없음**. 전체 개체 58→68, chain 탄환 44→54로 점진 상승.
- **`4.2.7` ↔ `4.2.8` 난수열 분리**: 검격이 없는 24케이스는 두 버전이 **완전히 동일**(24/24). 검격 1회당 `Math.random` 소비 19.88→8.33회(창당 약 34.6회분 이동)로 검격이 있는 36케이스만 첫 검격 그룹 뒤부터 갈린다. 초과율 14.0%↔17.2%(신뢰구간 겹침), 완주 53케이스만 보면 15.6%↔14.0% → **초과율 차이는 난수열 변동이며 배치 효과가 아니다.** 4.2.7의 웨이브 28개 부족은 시드 3의 7개 창이 348f에서 사망한 영향.
- **보고 4구분(이번부터 필수)**: 엔진 검증 **실시** / 자동 회피 검증 **실시**(8~12 60케이스 완주·피격 38회) / 사람 플레이 검증 **미실시** / 라이브 검증 **미실시**(8~12사이클 약 8분 생존 필요, 원격 입력 1회=1프레임).
- **검증**: `npm run typecheck` 통과 · `npx eslint src` 오류 0(경고 1 기존) · 전체 테스트 **1,892건**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 81 · gear-endless 205 · **gear-endless-812 397** · void-dodge 51 · void-endless 104) · `npm run build` 성공.
- **다음 작업**: `twinThrow` `room` 수정(후보 A 권고) — **GPT 재승인 후 별도 커밋**. 그 외 모바일 HUD QA, 8~12 실플레이 세션 설계, 웨이브 시인성 점검, Mirror 설계 문서.

## [2026-12-11] Gear Knight 검격 4웨이브 간격 보장 — 구간 분할 배치 (UI Beta 4.2.8)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md`의 GPT 결정(Beta 4.2.7 검수) — 다음 작업으로 검격 4웨이브 배치 개선 착수 승인. "65px 간격 보장은 기계적 공정성 기준"이며 판정·폭·발사 순서·예고는 변경 금지.
- **버전**: `Beta 4.2.7` → **`Beta 4.2.8`** (PATCH: 설계 의도와 실제 배치가 다르던 공정성 버그 수정)
- **원인**: `startGearAttack`이 웨이브 위치 후보를 12번만 뽑고, 모두 65px 간격을 어기면 **마지막 후보를 그대로** 썼다. 300px 범위에 4개를 65px씩 띄우면 네 번째 후보 허용 구간이 25px 남짓이라 실패가 흔했다. 수직 검격은 `playerX ± 150` 조준 창이 벽에서 97px까지 줄어 더 심했다.
- **수정**: `planSlashPositions()` 추가 — 조준 창을 `waves + 1` 조각(앞 여백·웨이브 사이·뒤 여백)으로 나누고 여유분을 균등 심플렉스로 분배, 각 웨이브를 자기 조각 안에서 무작위로 고른다. 다음 조각은 `앞 웨이브 + 최소 간격`에서 시작하므로 **간격 하한이 구성상 보장**된다. 수직 창 폭 300px은 유지하되 중심을 `[210, 270]`으로 제한해 벽에서도 창이 줄지 않는다.
- **변경 파일**: `src/game/gearKnight.ts`(상수 3개·`planSlashPositions`·검격 위치 루프 교체), `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, `tests/gearKnight.test.ts`(+39건), `tests/gearEndless.test.ts`(65px 위반 고정 검사 교체·스냅샷 2건), `scripts/slashPlacementReport.ts`(신규)·`package.json`, 이 문서·로드맵·QA 매트릭스 30장·`docs/GEAR_KNIGHT_SLASH_PLACEMENT_QA.md`(신규)
- **4,000회 표본 비교** (시드 20261211)

| 설정 | 간격 < 65px | 대역 겹침(<53px) | 최소 간격 p50 | 가장 넓은 빈 구간 p5 / p50 |
| --- | --- | --- | --- | --- |
| 수평 4웨이브(불가능) | 52.7% → **0.0%** | 48.5% → **0.0%** | 57.0 → **67.2** | 33.3 / 56.2 → **29.8 / 41.5** |
| 수직 4웨이브(x=240) | 52.6% → **0.0%** | 48.8% → **0.0%** | 56.0 → **67.3** | 42.3 / 65.7 → **44.3 / 66.8** |
| 수직 4웨이브(x 무작위) | **85.0% → 0.0%** | **82.4% → 0.0%** | 14.6 → **67.3** | 57.6 / 147.3 → **39.7 / 66.2** |
| 수평 3웨이브(강화, 85) | 25.5% → **0.0%** | 18.1% → **0.0%** | 92.2 → 90.7 | 51.8 / 79.8 → **50.2 / 67.6** |
| 수직 3웨이브(강화, 85, x 무작위) | 66.3% → **0.0%** | 56.5% → **0.0%** | 42.4 → **90.7** | 76.2 / 154.4 → **60.3 / 88.8** |

- **난이도 비교** (무한모드 하네스, 36케이스): 자동 회피 피격 22 → **19회**(투척 6→4·검격 16→15), 케이스 평균 피해 1.00→0.94 HP, 4-1·4-2 최소 여유 −15.1→**+2.7px**. 배치만의 효과는 1차원 회피 모델로 분리 측정: 수정 전 2~5%에서 완벽한 회피자도 맞았고, 수정 후 1,000판 전부 무피격. 수평은 필요 이동 거리가 300→364px로 늘었다(더 고르게 깔림).
- **패턴 암기 점검**: 슬롯 위치 σ 12.5~31px, 간격 패턴이 한 모양에 몰리는 비중 11~15%, 최대 4개 예고 띠가 36~72f 전에 동시에 보여 배치를 외우기보다 읽는다. 균등 셀+고정 지터(편차 6~12px)는 채택하지 않았다.
- **불변 확인**: 판정(`width/2 + 7`)·폭(63/49/39/33)·발사 순서(오름차순 `36 + 12i`)·예고 24f·잔류·`slashEcho`(같은 위치·1차+54f)·투척·톱니(`twinThrow` 포함)·회전기어·난이도 표·DB·인증·저장 구조 모두 무변경.
- **부작용·주의**: 검격 배치가 소비하는 난수 개수가 달라져 같은 시드에서도 투척 각도·비행 시간이 갈린다. 창당 투척 기어가 3-3에서 30→20, 4-3에서 40→38로 변했다(억제 0회 유지). 배치 규칙의 효과가 아니라 난수열 변화다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`), 전체 테스트 **1,495건**(nickname 76 · chrono 404 · achievements 51 · void 523 · **gear 81** · gear-endless 205 · void-dodge 51 · void-endless 104), `npm run build` 성공(407.89kB / gzip 119.11kB).
- **미검증**: 사람 체감 난이도(검격이 촘촘해진 느낌), 지속 라이브 플레이, 모바일 실기기·좁은 화면 HUD, 콘솔 오류 0건, `slashEcho` 라이브 화면.

## [2026-12-11] Gear Knight 복합 단계 투척 복구 — SOFT_CAP에서 톱니 탄환 제외 (UI Beta 4.2.7)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md`의 GPT 결정(Gear Knight 2~4사이클 QA 검수). 1순위 지시 — `spawnThrowWave`의 개체 수 계산에서 톱니(chain) 탄환을 제외하고 실제 투척 기어만 SOFT_CAP에 반영한다. 이슈 1(검격 4웨이브 배치)은 **별도 작업**이라 손대지 않았다.
- **버전**: `Beta 4.2.6` → **`Beta 4.2.7`** (PATCH: 설계 의도와 화면이 다르던 버그 수정)
- **원인**: `spawnThrowWave`의 `SOFT_CAP = 16`이 `state.thrown.length`를 셌다. 톱니 패턴이 발사한 탄환(`r = 9`)도 같은 배열에 쌓이므로, 톱니 한 묶음(25~30발)만으로 상한이 차 `room === 0`이 되어 투척 웨이브가 통째로 반환됐다.
- **수정**: `countThrownGears()`(톱니 탄환 제외 카운트)와 `CHAIN_BULLET_RADIUS = 9` 상수를 `gearKnight.ts`에 추가하고, SOFT_CAP 판정을 그 함수로 바꿨다. 톱니 탄환 생성 코드는 상수 참조로만 바뀌었다(값·속도·수명·판정 불가).
- **변경 파일**: `src/game/gearKnight.ts`(게임 로직 3부분 — 상수·카운터·SOFT_CAP 1줄), `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`, `tests/gearEndlessHarness.ts`(투척 기어 최대 동시 수 계측·상한 초과 판정 정합), `tests/gearEndless.test.ts`(+21건), `scripts/gearEndlessReport.ts`, 이 문서·로드맵·QA 매트릭스
- **수치 비교** (동일 하네스·동일 시드 1~3, 2·3·4사이클 × 1~4단계 36케이스)

| 항목 | 수정 전 (`7266500`) | 수정 후 (`Beta 4.2.7`) |
| --- | --- | --- |
| 투척 시도 | 208 | 208 |
| 실제 생성 투척 기어 | 465 | **867** |
| SOFT_CAP 억제(웨이브) | **93** | **0** |
| 최대 동시 투척 기어 | 16 | 17 |
| chain 발사 탄환 | 1,920 | 1,920 (**불변**) |
| 자동 회피 피격 | 20 (투척 7·검격 13) | 22 (투척 6·검격 16) |

| 사이클-단계 | 창당 기어 전 → 후 | 최대 동시 투척 기어 전 → 후 |
| --- | --- | --- |
| 2-1(투척) | 24.0 → 24.0 | 12 → 12 |
| 2-2(투척+톱니) | 4.0 → **24.0** | 4 → 12 |
| 2-3(투척+검격+톱니) | 4.0 → **24.0** | 4 → 12 |
| 2-4(회전+투척) | 12.0 → 12.0 | 4 → 4 |
| 3-1(투척+톱니) | 5.0 → **30.0** | 5 → 12 |
| 3-2(검격+톱니) | 0 → 0 | 0 → 0 |
| 3-3(투척+검격+톱니) | 5.0 → **30.0** | 5 → 12 |
| 3-4(회전+투척+톱니) | 2.0 → **12.0** | 2 → 5 |
| 4-1·4-2(투척+검격) | 36.0 → 36.0 | 16 → 16 |
| 4-3(투척+검격+톱니) | 6.0 → **40.0** | 6 → 17 |
| 4-4(회전+투척) | 21.0 → 21.0 | 9 → 9 |

- **불변 확인**: 톱니 생성·충돌·피해·수명(창당 chain 발사 수 1,920발 동일), 검격 배치·판정 폭·발사 순서·예고, 회전기어, 난이도 표, DB·인증·저장 구조. `git diff`에서 `src/` 변경은 위 3부분뿐이다.
- **부작용**: 복합 단계 압박이 설계값으로 돌아오면서 자동 회피 피격이 20→22회, 평균 피해 0.86→1.00 HP로 올랐다. 또 `twinThrow`가 `room`을 무시하는 이슈(4-4)가 이제 실제로 **1건** 관측된다 — 4-3에서 동시 투척 기어 17개(상한 16 초과 1). 이번 범위를 넘으므로 수정하지 않았다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`), 전체 테스트 **1,456건 통과**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 42 · **gear-endless 205** · void-dodge 51 · void-endless 104), `npm run build` 성공(405.24kB / gzip 118.11kB).
- **미검증**: 사람 체감 난이도(특히 2-3·3-3 복합 압박), 지속 라이브 플레이(원격 브라우저 입력 1회 = 1프레임), 모바일 실기기·좁은 화면 HUD, 콘솔 오류 0건.

## [2026-12-11] Gear Knight 무한모드 2~4사이클 QA (도구 전용 · UI Beta 4.2.6 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md`의 GPT 결정(다음 작업: Gear Knight Endless 2~4사이클 QA). 게임 코드·난이도 수치·버전·패치노트·DB·인증·저장 구조를 바꾸지 않고 2·3·4사이클을 계측한다.
- **버전**: 올리지 않는다. **게임 코드 `src/` 0줄**·프로덕션 번들 무변경이므로 UI는 **`Beta 4.2.6`** 그대로다.
- **추가한 파일**: `tests/gearEndlessHarness.ts`(컴포넌트 무한모드 보스 턴 루프 재현 하네스 — 실제 엔진 함수 4개·표 3개 호출, 시드 고정), `tests/gearEndless.test.ts`(회귀 184건), `scripts/gearEndlessReport.ts`(리포트), `docs/GEAR_KNIGHT_ENDLESS_QA_2_4.md`(상세), `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 28장, `docs/DEVELOPMENT_ROADMAP.md`, `package.json`(`test:gear-endless`·`report:gear-endless`, `npm test` 포함)
- **계측 조건**: 2·3·4사이클 × 1~4단계 × 시드 1~3 = **36케이스**(창 480~540f) + 안전 경로 격자 분석 6케이스. 난이도는 무한모드 고정 `impossible`. 회피 정책은 룩어헤드 빔(20f·beam 14·9방향).
- **핵심 결과**

| 항목 | 결과 |
| --- | --- |
| 표 조합 대조 | 12개(2·3·4사이클 × 1~4단계) 전부 일치. 회전기어 단계는 검격 제외·교차 투척/2연타/추가 투척 차단 |
| `slashEcho` | **3사이클 2·3단계에서만 실제 발생**, 창당 8개, 1차 발사 **54f 뒤** 같은 위치·폭(48/48 일치), 1차 잔류 45f → **판정 공백 9f**. 3-1은 검격 없음(0개), 3-4는 공정성 규칙으로 꺼짐, 2·4사이클 없음 |
| 검격 예고/판정 | 판정 `width/2+7` = 그려진 띠 `width/2` + 플레이어 반지름, 경계 0.01px 일치. 예고 중 피해 0, 발사 순서 위치 오름차순 `36+12i` |
| 회전기어 | 최대 동시 1개, 통로 45° = 96.6px(호 반경 123px), 안전 셀 소멸·도달 불가 **0프레임**, 2·3·4사이클 4단계 자동 정책 사망 0 |
| 교차 투척(2·4사이클) | 웨이브당 6기어, 동시 15~16기어(상한 16), 24px 이내 겹침 쌍 최대 13 |
| 곡선 귀환(4사이클) | 측면 이탈 평균 26.9px(최대 29.2px), 회수 시간 88.9f → 96.4f, 회수 304/304 복귀 |
| 자동 회피 결과 | 36케이스 총 피격 32회(검격 26·투척 6), 평균 피해 1.58/5. 실제 컴포넌트 40,000f 주행에서 2~4사이클 완주·17사이클 4단계 생존(피격 2회), 창 진입 68회 HUD 일치 |
| **발견 이슈(수정 안 함)** | ① 검격 4웨이브 위치 간격 65px 규칙이 53%에서 깨짐(대역 겹침 49%, 빈 구간 최소 20.2px) ② 톱니 탄환이 SOFT_CAP 16을 차지해 복합 단계 투척이 최대 6회 억제 ③ 4사이클 1·2단계 교차 투척 상한 붙박이·밀집 ④ `twinThrow`가 `room` 무시 → SOFT_CAP 초과 이론 가능(관측 0) |

- **해석**: 2~4사이클은 **구조적으로 설계대로 동작**한다(조합·공정성 규칙·예고/판정·회전기어 통로·회수). 문제는 수치가 아니라 **배치·상한의 상호작용**이다. 검격 배치는 의도한 65px 간격을 못 지켜 판마다 위험 배치가 크게 흔들리고, 톱니 탄환이 투척 상한을 잡아먹어 "투척+톱니 복합" 단계가 톱니 단일 압박이 된다.
- **후보안(구현하지 않음)**: A 현상 유지 / B 검격 위치를 65px 보장 구간에서 분할 배치 / C SOFT_CAP을 일반 투척만 세도록 수정 / D `twinThrow`에서도 `room` 재확인. 모두 승인 후에만 다룬다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`), 전체 테스트 **1,435건 통과**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 42 · **gear-endless 184** · void-dodge 51 · void-endless 104), `npm run build` 성공(405.17kB / gzip 118.08kB). 배포는 프로덕션 번들 무변경이라 수행하지 않았다.
- **미검증**: 사람 체감 난이도(특히 4-2 밀집 시인성), 1~2사이클 **지속 라이브 플레이**(원격 브라우저는 입력 1회 = 1프레임), 모바일 실기기·좁은 화면 HUD, 콘솔 오류 0건, 렌더링(하네스는 fake canvas).

## [2026-12-11] Void 무한모드 9~12사이클 압박 계측 (도구 전용 · UI Beta 4.2.6 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 30장·`docs/GPT_TO_PICKLE.md`의 GPT 승인 — 무한모드 9·10·11·12사이클 × 1~4단계 × 시드 1~6을 기존 자동 회피 하네스로 계측하고, 1·6·12 비교와 13·14사이클 상한 재사용·패턴 회전을 확인한다.
- **버전**: 올리지 않는다. **게임 코드 `src/` 0줄**·프로덕션 번들·DB·기능 플래그 무변경이므로 UI는 **`Beta 4.2.6`** 그대로다.
- **추가·변경한 파일**: `tests/voidDodgeHarness.ts`(무한모드 `scenario:'endless'`·`cycle`·`stage`·`singleStage`, 탄환 생성시점 종류별 집계, 패턴 발동 계수, 적용 파라미터 기록), `tests/voidEndless.test.ts`(회귀 104건), `scripts/voidEndlessReport.ts`(리포트, 수집/출력 2단계), `docs/VOID_ENDLESS_CYCLES_9_14_20261211.md`(원자료), `docs/VOID_QA_MATRIX.md` 31장, `docs/VOID_DODGE_HARNESS.md`, `package.json`(`test:void-endless`·`report:void-endless`, `npm test` 포함)
- **계측 조건**: 192케이스(사이클 8 × 단계 4 × 시드 6) · 총 **105,408f**(1,756.8초) 실행 · `analyzeEvery=1`(매 프레임 8px 격자, 0px만 1px 재확인) · lookahead 32f·빔 20·붕괴 예고 인지 · 초기 (240, 396)
- **핵심 결과**

| 항목 | 결과 |
| --- | --- |
| 12-4 최대 동시 탄환 | **143발**(궤도 104 + 파동 28 + 파편 12) — 14장의 정적 추정 "궤도 104발" 실측 확인 |
| 4단계 최대 탄환 1·6·9·10·11·12 | 94 / 142 / **143·141·144·143** (1→6에서 상승, 6→12는 평탄) |
| 24판 총 피격 1·6·9·10·11·12 | 3 / 9 / 10 / 10 / 6 / 5 (12사이클이 가장 적다) |
| 적용 `pullMax` | 1.0500 → 1.2000(+13.3%), 12사이클에 상한 도달, 13+ 재사용 |
| 적용 `compress.depth` | 1단계 0.5562→0.6000, **2단계 9사이클·3단계 6사이클·4단계 1사이클부터 0.6000 포화** |
| 13·14사이클 | 7개 파라미터 전부 12행과 동일(실행값 확인). 회전은 `cycle>=13` 이진 조건이라 13=14이며 2단계 +flip·3단계 +collapse만 다르다 |
| 13-3 vs 12-3 | 같은 수치에서 13-3 최소 여유 중위 2.69px·피격 2회 vs 12-3 31.01px·0회 → 회전이 실제로 무겁게 만든다 |
| 0px 여유·압축 강제 이탈 | 분석 105,408f에서 **0건·0건**(가장 좁은 프레임도 맞지 않는 표본 81.3%) |
| 같은 프레임 생성탄 피격 | 9~12사이클 피격 31건 중 **13건(42%)** — 궤도 파동이 플레이어 링 위에 예고 없이 생성 |

- **해석**: 9~12사이클은 **평탄**이고 12-4가 급등하지 않았다. 큰 상승은 **1→6사이클**(4단계 탄환 94→142, 총 피격 3→9)이다. 사이클 상승분은 창 +32%·cadence −15%·속도 +10%·탄환 +4로 나타나며, 흡인은 상한 안, 압축 4단계는 1사이클부터 포화다.
- **후보안(구현하지 않음)**: A 현상 유지 / B 4단계 압축 상한의 사이클 분리 / C 13+ 회전을 사이클마다 순환 / D 궤도 파동 생성 예고 추가. 모두 승인 후에만 다룬다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`), 전체 테스트 **1,251건 통과**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 42 · void-dodge 51 · **void-endless 104**), `npm run build` 성공.
- **발견·수정(도구 계층)**: 하네스의 발동 횟수가 **단계 시작 패턴을 세지 않아** "붕괴 폭발 > 차지"(6-1 12/18) 같은 불가능한 값이 나왔다. `pendingEvents`로 시작 이벤트를 합산하고 회귀 테스트로 고정했다(수정 후 18/18). 31-8 참고.
- **미검증**: 9~12사이클의 사람 체감(12-4의 실제 빡빡함, 6→12 완만한 상승의 체감), 모바일 실기기 시인성·발열, 콘솔 오류 0건, 반려(반격 실패) 흐름·히트스톱·HP 이월.

## [2026-12-11] 보이드 최종 폭주 — 특이점 붕괴 폭발 복구 (UI Beta 4.2.6)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 28-7의 GPT 결정(**A안**). 자동 회피 하네스가 폭주 1·4·5구간에서 `collapseCharge`만 반복되고 `collapseBlast`가 0회임을 실측했다. 5구간("마지막 붕괴")은 공격이 전혀 없었다. 원인은 붕괴 재발동 간격 `round(230 × cadenceScale)`이 폭주 `cadenceScale`(0.55/0.55/0.5) 때문에 106·106·97f로 줄어 차지 120f보다 짧아진 것이다.
- **변경한 파일**: `src/game/voidBoss.ts`(상수 2개 + `startVoidPattern('collapse')` 1줄), `tests/voidBoss.test.ts`(신규 41건), `tests/voidDodge.test.ts`(5장 교체 5건), `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, 문서 3종
- **구현**: `VOID_COLLAPSE_CHARGE_FRAMES = 120`(차지 시간, 값 불변)과 `VOID_COLLAPSE_MIN_INTERVAL_FRAMES = 121`(재발동 하한)을 추가하고, 재발동 타이머를 `Math.max(Math.round(230 × cadence), 121)`로 계산한다. 차지 리터럴 120 두 곳(`c.charge`, 붕괴 흡인 부스트 비율)은 같은 값을 쓰는 상수로 교체했다(동작 동일).
- **왜 121f인가**: 실측 프레임 순서(`maintainPatterns` → `stepVoid`)에서 차지는 시작 프레임을 0으로 둘 때 **119프레임째에 폭발**하고, 재발동은 **간격번째 프레임**에 일어난다. 간격 121f면 폭발(119f) 뒤 2프레임 뒤에 다음 차지가 시작한다. 간격 120f는 폭발한 바로 그 다음 프레임에 재시작해 폭발 연출이 1프레임으로 잘리고, 119f 이하는 폭발 자체가 나지 않는다(원래 결함).
- **불변(0줄)**: 차지 120f, 폭발 탄환 수·속도·안전 통로 15°, 폭주 구간 길이 240/360/414/180/180f(총 1,374f), 다른 패턴 mods, 예열 120f, 1~4단계 타이밍, DB·인증·기능 플래그·저장 구조.
- **실측(헤드리스, 실제 `voidBoss.ts` + `VoidBattle.tsx` 루프 순서 재현, 시드 1, 플레이어 중앙 고정)**

| 항목 | Beta 4.2.5 | Beta 4.2.6 |
| --- | --- | --- |
| 폭주 1구간 charge / blast | 0·106·212 / **0회** | 0·121 / **119f 1회** |
| 폭주 4구간 charge / blast | 1014·1120 / **0회** | 1014·1135 / **1133f 1회** |
| 폭주 5구간 charge / blast | 1194·1291 / **0회** | 1194·1315 / **1313f 1회** |
| 폭발 1회 탄환(파동+파편) | — | 1구간 26 · 4구간 34 · 5구간 32 |
| 구간 최대 동시 탄환 | 0 / 84 / 0 | **26 / 118 / 32** |
| 불가능 1단계 charge / blast | 0·193·386 / 119·312·505 | **동일** |
| 불가능 4단계 charge / blast | 0·178·356·534 / 119·297·475 | **동일** |
| 재발동 타이머 | 106 / 106 / 97 | **121 / 121 / 121**(불가능 193/178, 무한 12사이클 164, 어려움 212, 보통 230, 쉬움 288은 불변) |

- **난이도 영향(하네스 시드 1~6, `npm run report:void-dodge`)**

| 항목 | Beta 4.2.5 | Beta 4.2.6 |
| --- | --- | --- |
| 불가능 4단계+폭주 완주 | 6/6 | **6/6** |
| 총 피격(전부 1~4단계) | 7회 | **7회**(같은 시드·같은 프레임) |
| 폭주 구간 피격 | 0회 | **0회** |
| 폭주 단독 완주/피격 | 6/6 · 0회 | **6/6 · 0회** |
| 폭주 단독 최소 여유 | 23.78~29.08px | **6.48~10.22px**(양수 유지) |
| 폭주 단독 최대 동시 탄환 | 112발 | **118발**(4구간) |
| 0px 여유(이론상 회피 불가) | 0건 / 8,802프레임 | **0건 / 8,802프레임** |

- **급등 판정**: 완주율·피격 수가 전과 같고 폭주 구간 피격이 0으로 유지되어 **급등은 관측되지 않았다**. 다만 1구간은 탄환이 0→26발이 되어 폭주 단독 최소 여유가 29px→10px로 줄었다(여전히 양수). 새로 생긴 탄환은 120f(2초) 예고 뒤 조준점에서 나가고 4개 안전 통로가 그대로다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건), 전체 테스트 **1,147건 통과**(nickname 76 · chrono 404 · achievements 51 · **void 523**(482 + 신규 41) · gear 42 · **void-dodge 51**), `npm run build` 성공.
- **회귀 테스트가 실제로 잡는다**: 하한을 제거한 빌드에서 신규 검사가 `폭주 1구간 charge [0,106]`·`blast []`·`타이머 106/106/97`을 그대로 검출했다(복원 후 523건 전부 통과).
- **배포·라이브**: 커밋 `e5a061e`, Actions run `48771084366` — build·deploy **success**. 라이브 `https://surerjw.github.io/BBS/?v=13`: 타이틀 하단 **`Beta 4.2.6`**, 패치노트 최상단 "보이드 최종 폭주 — 특이점 붕괴 폭발 복구"(4개 항목) 노출. 배포 번들(`assets/index-fH6PAIOB.js`)에서 `td=120,t2=td+1`과 `timers.collapse=Math.max(Math.round(230*p),t2)`를 직접 확인했다.
- **미검증**: 폭주 1·4·5구간 폭발의 실제 브라우저 실플레이(이 환경에서 불가능 1~4단계를 키 입력으로 통과할 수 없음), 모바일 시인성, 콘솔 오류 0건.
- **버전**: `Beta 4.2.5` → **`Beta 4.2.6`** (PATCH: 버그 수정 — 폭주 붕괴 폭발 복구)

## [2026-12-11] Void 자동 회피·계측 하네스 (도구 전용 · UI Beta 4.2.5 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 27-8의 GPT 결정 — 불가능 4단계와 최종 폭주에서 "회피 가능 경로"와 "이론상 회피 불가 프레임"을 분리해 계측하는 자동 회피 하네스를 게임 코드 밖에 만든다.
- **버전**: 올리지 않는다. 게임 코드·프로덕션 번들·DB 무변경(도구·테스트 계층만 추가)이므로 UI는 **`Beta 4.2.5`** 그대로다.
- **추가한 파일**: `tests/voidDodgeHarness.ts`(하네스 본체), `tests/voidDodge.test.ts`(회귀 49건), `scripts/voidDodgeReport.ts`(실측 리포트), `docs/VOID_DODGE_HARNESS.md`(구조·정의·한계), `package.json`(`test:void-dodge`·`report:void-dodge`, `npm test`에 포함)
- **변경 0줄**: `src/**` 전체(엔진·컴포넌트·렌더), Supabase·기능 플래그·저장 구조.
- **구조**: `src/game/voidBoss.ts`의 실제 함수(`createVoidEngine`·`startVoidPattern`·`stepVoid`·`voidHitTest`·`voidPlayerGravity`·`voidPatternDue`·`voidStagePatterns`)를 그대로 호출하고, `VoidBattle.tsx` bossTurn 순서(패턴 유지 → `stepVoid` → 이동 전 좌표로 피격 판정 → 피해/무적 → 중력+입력 이동)를 재현한다. 플레이어 2.6px/f·피격 반지름 7·HP 5·무적 90f·압축 54f 유예를 반영하고, 시드 난수로 실행을 결정론적으로 만든다.
- **에이전트**: lookahead 32f·빔 20·8방향+정지. 붕괴 예고(폭발점·남은 프레임·4개 안전 통로)와 궤도 코어 링, 압축 안전 영역 이탈을 위험으로 계산한다. 예고 판독을 끈 대조군도 지원한다.
- **0px 여유 판정**: 그 프레임의 피격 판정 탄환에 대해 아레나를 8px 격자로 훑어 "맞지 않는 위치"가 있는지 확인하고, 0px로 나오면 1px로 재확인한다. 압축 중에는 안전 영역 안만 제한한 판정도 함께 본다.
- **실측 결과**

| 항목 | 결과 |
| --- | --- |
| 불가능 4단계 + 폭주 전체(3,654f) 생존 | **6/6판**(시드 1~6, 전부 폭주 종료까지) |
| 완전 무피격 | 1/6판 · 총 피격 7회(판당 1.17회) · 폭주 구간 피격 **0회** |
| 최소 여유 거리 | 0.73 / -0.41 / -1.26 / -2.52 / -3.28 / -9.75px (시드 1~6) |
| 0px 여유(이론상 회피 불가) | 분석 8,802프레임에서 **0건** |
| 압축 안전 영역 안 강제 이탈 | **0건** |
| 폭주 3구간 | 예고 30f → 수축 192f → 유지 120f → 확장 72f, 최소 halfW 96px, 4구간 경계 점프 0px |
| 기준선(1단계 피격 합계, 시드 1~6) | 정지 21 · 탐욕 1 · 예고 미인지 4 · 예고 인지 **0** |

- **계측으로 확인된 결함(수정 안 함)**: 폭주 1·4·5구간의 붕괴 재발동 간격(97~106f)이 차지(120f)보다 짧아 `collapseBlast`가 한 번도 나오지 않는다. 1구간은 반전만, 4구간은 궤도만, **5구간("마지막 붕괴")은 공격이 없다.** 코드를 바꾸지 않고 기록만 남겼다(수정은 별도 결정).
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건), 전체 테스트 **1,104건 통과**(nickname 76 · chrono 404 · achievements 51 · void 482 · gear 42 · **void-dodge 49**), `npm run build` 성공.
- **미검증**: 실제 브라우저 실플레이(폭주 3구간 예고 캡처)·모바일 실기기·22.9초 체감·콘솔 오류 0건은 그대로 미검증이다. 하네스는 반격 창·히트스톱·파티클·렌더링을 생략하고 입력이 8방향 이산이다.

## [2026-12-11] 보이드 공간 압축 — 30f 예고 추가 · 폭주 1,374f (UI Beta 4.2.5)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 26장에서 GPT가 결정한 **F-4**. 압축은 붕괴(120f 예고)·반전(72f 예고)과 달리 예고 없이 창 시작과 동시에 벽이 다가왔다(경계가 곧 판정). 30f(0.5초) 예고 단계를 추가하고, 폭주 3구간을 384f → **414f**(예고 30 + 수축 192 + 유지 120 + 확장 72)로 조정했다.
- **변경한 파일**: `src/game/voidBoss.ts`(warn phase·상수·stepVoid·폭주 3구간 414f), `src/game/voidRender.ts`(`drawVoidCompressWarn`), `src/components/VoidBattle.tsx`(폭주 HUD 라벨 분리·안내 문구 상수화), `tests/voidBoss.test.ts`(신규 29건), `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, 문서 3종
- **구현**: `VoidCompress.phase`에 `warn`을 추가했다. `startVoidPattern('compress')`는 `warn`으로 시작하고 `stepVoid()`가 정확히 30f 뒤 `shrink`로 넘긴다. 예고 중에는 `halfW/halfH = base(240px)`가 그대로이고 영역 밖 판정·피해·벽 이동이 없다(피해 조건은 기존처럼 `shrink | hold`). 상수는 `VOID_COMPRESS_WARN_FRAMES=30`, `VOID_COMPRESS_PATTERN_FRAMES=414`, `VOID_COMPRESS_REST_FRAMES=36`, `VOID_COMPRESS_CYCLE_FRAMES=450`으로 분리하고 `stepVoid`의 192/120/72 리터럴을 상수로 바꿨다.
- **렌더**: 예고 30f 동안 ① 아레나 가장자리를 따라 안쪽으로 말려드는 호박색 점선 테두리(진행도만큼 dash offset) ② 네 방향에서 안쪽으로 밀려오는 화살표(위쪽은 라벨과 겹치지 않게 좌우로 비켜 둠) ③ 상단 "공간 압축 예고" 라벨을 그린다. 수축 중의 보라 점선 테두리·바깥 어둠 오버레이와 색·형태로 구분된다.
- **HUD**: 폭주 예열 120f(2초)는 `폭주 준비 Ns`(호박색), 공격 구간은 `폭주 Ns`(로즈색)로 나눠 표시한다. 불가능 안내 문구는 상수에서 산출한 "2초 예고 뒤 22.9초 공격을 버티면…"으로 바뀌었다.
- **불변(0줄)**: 압축 깊이 `min(0.6, (base+mods)×(1+stage×0.03))`, 수축 192f·유지 120f·확장 72f, 판정 기준(플레이어 중심점)·영역 밖 54f 유예·피해량 1, 탄환 생성·속도·수, 단계별 패턴 구성, 폭주 나머지 4구간의 duration·patterns·mods, 예열 120f. DB·인증·기능 플래그·저장 구조 무접촉.
- **실측(헤드리스, 실제 `voidBoss.ts` + `VoidBattle.tsx` 루프 순서 재현)**

| 항목 | Beta 4.2.4 | Beta 4.2.5 |
| --- | --- | --- |
| 압축 1회 | 384f(수축 192 / 유지 120 / 확장 72) | **414f(예고 30 / 수축 192 / 유지 120 / 확장 72)** |
| 예고 중 halfW | — (예고 없음) | **240px 고정, 변화 0px** |
| 예고 30f 피해(코너 고정) | — | **0**, outTimer 0 |
| 재발동 주기 | 420f(7.0초) | **450f(7.5초)** — 예고 30f가 더해짐(쉬움 525f는 쿨다운이 지배해 불변) |
| 폭주 3구간 | 384f | **414f** |
| 폭주 총 길이 | 1,344f(22.4초) | **1,374f(22.9초)** |
| 폭주 구간 시작 | 0 / 240 / 600 / 984 / 1164 | **0 / 240 / 600 / 1014 / 1194** |
| 3구간 경계 점프 | 0.00px | **0.00px**(600f도 예고라 0.00px) |
| 프레임당 최대 halfW 변화 | 2.00px | **2.00px** |
| 3구간 최소 halfW | 96px | 96px(깊이 0.6 불변) |

- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건), 전체 테스트 **1,055건 통과**(nickname 76 · chrono 404 · achievements 51 · **void 482**(기존 453 + 신규 29) · gear 42), `npm run build` 성공.
- **회귀 테스트가 실제로 잡는다**: 예고를 0f로 되돌리거나(수축 즉시 시작) 3구간을 384f로 되돌리면 각각 "예고 29f 시점 phase warn 유지", "폭주 3구간 414f 창", "경계(1014f)" 검사가 실패한다.
- **배포**: 구현 커밋 `d3c4ee5`(run `48759668226`), 라벨 겹침 수정 `d8d5606`(run `48760698601`) — 둘 다 build·deploy **success**.
- **라이브 확인** `https://surerjw.github.io/BBS/?v=12`: 타이틀 하단 **`Beta 4.2.5`**, 패치노트 최상단 신규 항목, 보이드 → 불가능 진입 안내 **"2초 예고 뒤 22.9초 공격을 버티면…"**, 보이드 패턴 연습 → 공간 압축 → 기본형에서 **호박색 예고 테두리·안쪽 화살표·"공간 압축 예고" 라벨** 스크린숏 확인. 배포 번들(`assets/index-DRBhbjD3.js`)에서 `duration:414,patterns:["compress","flip"]`, `폭주 준비`, `공간 압축 예고` 문자열 확인.
- **미검증**: 최종 폭주 3구간의 예고를 실플레이로 보지 못했다(이 환경에서 불가능 1~4단계를 키 입력으로 통과할 수 없음 — 엔진·렌더·배포 번들로만 검증). 22.9초 전체 체감, 모바일 실기기 시인성·발열, 콘솔 오류 0건은 미확인.
- **버전**: `Beta 4.2.4` → **`Beta 4.2.5`** (PATCH: 공정성 개선 — 예고 단계 추가)


## [2026-12-11] 보이드 최종 폭주 3구간 완결 — A안 384f (UI Beta 4.2.4)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 24장에서 GPT가 결정한 **A안**. 4.2.3에서 F-1(재발동)이 사라진 뒤 남은 문제는 폭주 3구간 창(360f)이 압축 한 주기(수축 192 + 유지 120 + 확장 72 = 384f)보다 짧아 확장이 48f에서 잘리고, 다음 구간 엔진이 새로 시작하며 `halfW`가 192 → 240으로 48px 점프하는 구간 경계였다.
- **변경한 파일**: `src/game/voidBoss.ts`(3구간 duration·폭주 총 길이 산출·주석), `src/components/VoidBattle.tsx`(안내 문구 1곳), `tests/voidBoss.test.ts`(폭주 회귀 30건 추가, 기존 3구간 창 검사 360f→384f), `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/VOID_QA_MATRIX.md`(25장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **구현**: `VOID_RAMPAGE_PHASES[2].duration` 360 → **384**. 폭주 총 길이는 고정 리터럴 `22 * 60` 대신 **구간 duration 합에서 산출**(`VOID_RAMPAGE_DURATION = reduce(...)` → 1,344f = 22.4초)하도록 바꿔 시간표와 총 길이가 어긋날 수 없게 했다. `VOID_RAMPAGE_STARTS`는 기존처럼 자동 산출 → **[0, 240, 600, 984, 1164]**. 폭주 시간표 주석의 초 단위 구간(0~4 / 4~10 / 10~16.4 / 16.4~19.4 / 19.4~22.4초)과 `VoidBattle.tsx` 안내 문구 "22초를 버티면" → "22.4초를 버티면"을 맞췄다.
- **불변(0줄)**: 구간 1·2·4·5의 길이(240/360/180/180f), 각 구간 `patterns`·`mods`, 압축 깊이 `min(0.6, (base+mods)×(1+stage×0.03))`, 판정(플레이어 중심점)·54f 유예·피해량 1, 탄환 생성·속도·수, 단계별 패턴 구성, 예고 120f. DB·인증·기능 플래그·저장 구조 무접촉.
- **실측(헤드리스, 실제 `voidBoss.ts` + `VoidBattle.tsx` `stepRampage()` 순서 재현)**

| 항목 | Beta 4.2.3(360f) | Beta 4.2.4(384f) |
| --- | --- | --- |
| 폭주 총 길이 | 1,320f(22.0초) | **1,344f(22.4초)** |
| 구간 시작 | 0 / 240 / 600 / 960 / 1140 | **0 / 240 / 600 / 984 / 1164** |
| 3구간 창 | 360f(확장 48f에서 절단) | **384f — 수축 192f / 유지 120f / 확장 72f / idle 0f** |
| 3구간 창 마지막 프레임 halfW | 192px(끊김) | **240px(전체 열림)** |
| 3구간 경계(960/984f) 점프 | **48.00px** | **0.00px** |
| 프레임당 최대 halfW 변화 | 48.00px | **2.00px**(확장 이론값) |
| 4·5구간 진입 halfW | — | **240px / 240px** |
| 3구간 최소 halfW | 96px | 96px(깊이 0.6 불변) |

- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건), 전체 테스트 **1,026건 통과**(nickname 76 · chrono 404 · achievements 51 · **void 453**(기존 423 + 신규 30) · gear 42), `npm run build` 성공.
- **회귀 테스트가 실제로 잡는다**: 3구간 duration을 360f로 되돌린 변이 빌드에서 신규 검사 8건이 실패하며 `maxJump 48.00px (run 960)`, `확장 48f`, `창 마지막 halfW 192`를 그대로 검출했다(복원 후 453건 전부 통과).
- **배포**: 커밋 `d6999bf`, Actions run `48757038519` — build·deploy 성공. 라이브 `https://surerjw.github.io/BBS/?v=10`에서 타이틀 **`Beta 4.2.4`**, 패치노트 최상단 신규 항목, 보이드 불가능 진입 안내 **"22.4초를 버티면…"** 확인. 배포 번들(`assets/index-Cwk4bIkj.js`)에서 `duration:384,patterns:["compress","flip"]` 직접 확인.
- **미검증**: 실기기·실플레이에서 폭주 3구간 경계를 직접 관찰하지는 못했다(이 환경에 지속 키 입력·자동회피 없음 — 불가능 1~4단계 통과 불가). 대신 실제 엔진 루프 재현·실제 `drawVoidStructures()` 오프스크린 호출로 프레임 단위 검증했다. 실플레이 체감과 모바일 시인성, 콘솔 오류 0건은 미확인. F-4(압축 예고 없음)는 별도 후속 이슈로 남아 있다.
- **버전**: `Beta 4.2.3` → **`Beta 4.2.4`** (PATCH: 시간표 복원 버그 수정)


## [2026-12-11] 보이드 공간 압축 재발동 규칙 복원 — 후보 C (UI Beta 4.2.3)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 21장에서 GPT가 승인한 **후보 C**(재발동 phase 게이트 + 압축 종료 시 최소 36f 휴지) 구현. F-1(압축 재발동 타이머가 패턴 길이보다 짧아 expand 도중 재발동) 해소가 목적이며, 조사 원자료는 `docs/VOID_COMPRESS_ANALYSIS_20261211.md`.
- **변경한 파일**: `src/game/voidBoss.ts`, `src/components/VoidBattle.tsx`(1줄), `tests/voidBoss.test.ts`(회귀 359건 추가), `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/VOID_QA_MATRIX.md`(23장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **구현(3곳)**: ① `voidPatternDue()` 신규 — 압축은 `compress.phase === 'idle'`일 때만 재발동(게이트). ② `VoidBattle.tsx` `maintainPatterns()`가 `timers[pattern] > 0` 대신 이 판정을 쓴다(1줄). ③ `stepVoid()`의 expand 완료(`compressEnd`) 시 `timers.compress = max(남은 값, 36 + 1)` — 같은 프레임 끝에 타이머가 한 번 감소하므로 +1을 더해 다음 프레임 기준 정확히 36f 휴지를 남긴다.
- **실효 주기**: 420f(7.0초) = 수축 192 + 유지 120 + 확장 72 + 휴지 36. 쿨다운이 더 긴 경우(쉬움 525f)는 기존 값 유지 → 실효 간격 = `max(round(420 × cadence), 420)`.
- **불변**: 압축 깊이(`min(0.6, (base + mods) × (1 + stage × 0.03))`), 영역 밖 54f 유예·피해량 1, 판정 기준(플레이어 중심점), 탄환 생성·속도·수, 단계별 패턴 구성·공격 창 길이·폭주 시간표 0줄. DB·인증·기능 플래그 무접촉.
- **실측(헤드리스, 실제 `voidBoss.ts` + `VoidBattle.tsx` 루프 순서 재현)**

| 시나리오 | 변경 전 재발동 간격 | 변경 후 | expand | 최대 halfW 점프 | 최소 halfW |
| --- | ---: | ---: | --- | ---: | ---: |
| 불가능 3단계 | 353f | **420f** | 72f 완주 | 60.1px → **2.0px** | 98.71px(불변) |
| 불가능 4단계 | 325f | **420f** | 72f 완주 | 117.3px → **2.0px** | 96.0px(불변) |
| 불가능 폭주 3구간(360f 창) | 247f(창 안 재발동) | **재발동 0회** | 창 밖에서 72f | 143.3px → **≤2.0px** | 96.0px(불변) |
| 무한 1~13사이클 3·4단계 | 300~353f | **420f** | 72f 완주 | 최대 143.3px → **≤2.0px** | 96.0px(불변) |
| 연습(공간 압축·기본) | 420f | 420f(변화 0) | 72f 완주 | 1.3px | 146.1px(변화 0) |

- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), 전체 테스트 통과(`nickname` 76 · `chrono` 404 · `achievements` 51 · `void` 423(기존 64 + 신규 359) · `gear` 42), `npm run build` 성공(399.50KB, gzip 116.06KB).
- **회귀 테스트가 실제로 F-1을 잡아낸다**: 게이트·휴지 보정을 일시 제거한 변이 빌드에서 353/325/300f 간격과 expand 42/14/0f, 117.3px 튐을 그대로 검출했다(복원 후 423건 전부 통과).
- **미검증**: 실기기·실플레이에서 수축–유지–확장–휴지 리듬과 무한모드 후반(9~12사이클)의 압박 체감, 모바일 시인성은 확인하지 않았다(이 환경에 실기기·지속 키 입력 없음). 폭주 3구간은 4.2.3으로 최대 압축 유지가 다시 120f(설계값)로 회복됐고(그동안 56f), 남은 것은 창(360f)이 확장 도중에 끝나 경계가 halfW 192에서 끊기고 다음 구간 시작과 함께 240으로 48px 점프하는 구간 경계 문제다. 압축 예고 부족(F-4)도 그대로 남아 있다.
- **버전**: `Beta 4.2.2` → **`Beta 4.2.3`** (PATCH: 의도 복원 버그 수정)
- **배포**: 커밋 `e1bd8e6`, Actions run `48755060530` — Typecheck·Build·Pages Deploy 성공.
- **라이브 확인(https://surerjw.github.io/BBS/?v=9)**: `Beta 4.2.3` 표기·패치노트 신규 항목 확인. 보이드 연습(공간 압축·기본형)에서 캔버스를 읽어 실측 — 확장 **72f**, 휴지 **36f**(그동안 안전 영역 테두리 미표시 = idle), 수출 0.49px/f·확장 1.30px/f(이론값 일치), 143px 급점프 0건.



- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **사용자 피드백**: 승찬(`Beta 4.2.1` 직접 확인) — *"직선 검흔이 경고선하고 똑같아서 타격감이 없어. 발광하는 연출에 검흔이 두꺼워졌다가 사그라드는 연출이 있으면 좋겠어."* 추가 지시 — *"톱니가 경고선에는 안보이고 검격이 지나간 후에 후속으로 지나가는 느낌으로 해줘. 앞 부분에 많이 지나가고 뒷부분은 꼬리가 남아 길게 이어지는 느낌. 유성처럼. 그리고 톱니를 세운모습으로 하라니까? 눕힌모습이 아니라."*
- **변경한 파일**: `src/game/gearKnightRender.ts`, `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`(27장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`, `docs/GPT_TO_PICKLE.md`
- **원인**: 4.2.1은 예고와 발사가 같은 `drawSlashTrace()`로 같은 은백 2.6px 실선을 그려, 발사 순간에도 화면이 경고선과 구분되지 않았다.
- **예고**: `drawSlashWarningLine()` 신규 — 금빛(2연타는 장미색) 점선 6·9, 두께 1px. 위험 띠 채움과 ±`width/2` 경계선은 그대로.
- **발사**: `drawSlashCut()` 신규 — 두께 프로파일(u≈0.42 최대, 양 끝 0)을 따라 그리는 렌즈형 검흔을 4겹으로 쌓는다(청백 광륜 → 은백 몸통 그라디언트 → 고휘도 심 → 평행 발광 띠 2줄 + 청백 테). **3프레임 만에 최대 팽창 → 7프레임 유지 → residue 앞부분에서 선형 감쇠**, 3프레임 화이트 섬광, 8프레임 뒤로 밀린 잔상 1겹, 쓸고 가는 흰 절단면·스파크, 14프레임 빛 입자.
- **2연타**: 예고에서 톱니를 완전히 제거. `drawUprightGearRow()`(정면 원판) 삭제 → `drawStandingGear()`(진행축으로 좁은 세로 타원 바퀴 + 바깥 법선 방향 이빨 + 금속 테두리·스포크·축 + 회전 홈) + `drawEchoGearComet()`(선두 12개 밀집, 뒤로 갈수록 간격 `4+i^1.9*3.4`, 크기 0.48배까지·밝기 0.28배까지 감소, 흰 심·스파크·꼬리 빛줄기·선두 불꽃)로 다시 그렸다.
- **판정 불변**: 판정식·폭·좌표·방향·예고/발사 타이밍·공격 수·피해량 0줄. 띠 채움만 0.13+0.18 → 0.10+0.16(표시 전용).
- **실측(오프스크린, 실제 `drawGearStructures` 호출)**: 보통(half 24.5, 띠 49px) 흰 몸통 두께 — age 3~6 **35px(띠의 71%)** → 8: 34 → 14: 26 → 20: 21 → 26: 14 → 34: 4 → 44: 0. 띠 밖 침범(경계선 제외)은 half 31.5/24.5/19.5/16.5에서 각각 28/21/16/13px로 모두 안쪽. 예고 점선은 같은 임계에서 두께 0~1px. 2연타 톱니·꼬리는 반폭 16.5에서 최대 13px.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), 전체 637건 통과, `npm run build` 성공.
- **라이브 확인(https://surerjw.github.io/BBS/?v=8)**: `Beta 4.2.2` 표기, 배포 번들에 신규 코드 마커(`rgba(214, 150, 66,`·`rgba(255, 236, 238,` 등) 확인, 기어 나이트 검격 연습을 실제 플레이해 **가로·세로 모두** 얇은 점선 예고 대비 두꺼운 은백 검흔을 캡처.
- **미검증**: `slashEcho` 2연타의 라이브 화면(무한모드 3사이클 이후에만 등장 — 같은 `drawGearStructures` 경로의 오프스크린 캡처만 확보), 실제 모바일 실기기·발열, 타격감 체감(사용자 플레이 판단). 브라우저 콘솔 로그를 직접 읽는 수단이 없어 "콘솔 오류 0건"은 도구로 확인하지 못했다(플레이·렌더·에셋 로드는 정상).
- **버전**: `Beta 4.2.1` → **`Beta 4.2.2`** (PATCH: 렌더링 전용)
- **배포**: 커밋 `ec1f2bb`(검흔 발광·두께) run `48749109244`, `7794a07`(2연타 유성) run `48750115525` — Typecheck·Build·Pages Deploy 성공.

## [2026-12-11] 기어 나이트 검격 연출 재설계 — 직선 참격 흔적 (UI Beta 4.2.1)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 사용자·GPT 확정 검격 연출 재설계(칼 본체 제거 → 세워진 검이 지나간 직선 참격 흔적, 2연타 후속타는 세워진 톱니가 검흔을 따라 진행). 렌더링 전용.
- **변경한 파일**: `src/game/gearKnightRender.ts`, `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/GPT_TO_PICKLE.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`(26장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **제거**: 검신 그라디언트·날 경계·풀러(홈)·금장 척추·금속 반사선·칼자루 가드·기어 문장과 `giantBladePath`·`drawBladeGearMark` 함수. 화면에 칼 오브젝트가 남지 않는다.
- **추가**: `drawSlashTrace()`. 판정 띠 중심축(y=0) 위에 은백색 중심 참격선(2.6px)+흰 심(1px), 중심선 ±3~7px의 절제된 청백 잔광, 발동 4프레임 섬광, 14프레임 입자 잔상. 예고는 지나갈 참격선과 참격선 위 진행 금지표(26px 간격)만 보여 준다.
- **유지**: 위험 띠 채움(발사 띠 alpha 0.42→0.31, 예고 띠 0.30→0.19로 낮춰 중심선 가독성 확보)과 ±`width/2` 경계선은 위험 구역을 보여 주는 장치라 그대로. 폭 표시 규칙(판정은 ±`width/2`+플레이어 반지름 7)도 4.2.0 그대로다. 2연타 후속타의 세워진 톱니 행렬과 CMD-010의 10% 축소도 유지.
- **불변 검증**: 이번 커밋 변경 파일은 위 3개 소스뿐. `gearKnight.ts`(판정식·폭·좌표)·`GearKnightBattle.tsx`(공격 개수·간격)·`voidBoss.ts` 0줄 — 공격 방향·위치·폭·판정·타이밍·개수·피해량 불변.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), 전체 637건 통과, `npm run build` 성공.
- **라이브 확인(원격 Chrome, `https://surerjw.github.io/BBS/?v=7`)**: `Beta 4.2.1` 표기, 기어 나이트 검격 연습(기본형) 예고 — 금빛 위험 띠 위 은백색 참격선·진행 금지표, 발사 — 참격선이 띠 축을 따라 유지되고 칼 실루엣 없음, 콘솔 오류 0건.
- **미검증**: `slashEcho` 2연타 후속타의 라이브 화면(무한 3사이클 이상 필요, 렌더 경로는 기본 검격과 같은 함수), 실제 모바일 실기기, "세워진 검이 지나간" 체감(사용자 플레이 판단). 검격 연출 on/off 설정은 게임에 없어 해당 없음.
- **버전**: `Beta 4.2.0` → **`Beta 4.2.1`** (PATCH: 렌더링 전용)
- **배포**: 커밋 `40d79aa`(본 구현) run `48744849955`, `2cf1d30`(대비 조정) run `48745164540` Typecheck·Build·Pages Deploy 성공.

## [2026-12-11] 판정 경계 정합 · 회전기어 통로 · 무한모드 곡선 (UI Beta 4.2.0)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: CMD-20261211-004(검격 판정 반지름), CMD-20261211-005(회전기어 통로·판정 기하), CMD-20261211-006(강화 검격 2차 묶음), CMD-20261211-012(Void 무한모드 흡인·압축 곡선), CMD-010 후속(강화 2연타 톱니 10% 축소)
- **변경한 파일**: `src/game/gearKnight.ts`, `src/game/gearKnightRender.ts`, `src/components/GearKnightBattle.tsx`, `src/game/voidBoss.ts`, `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`, `tests/gearKnight.test.ts`(신규), `tests/voidBoss.test.ts`, `package.json`, `docs/GPT_TO_PICKLE.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`(25장), `docs/VOID_QA_MATRIX.md`(19장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **배경**: 사용자가 "내가 나중에 플레이 해볼테니까 버그나 난이도 조절 등은 그냥 바꿔"(2026-12-11)로 수정 권한을 일임. 직전 배포(Beta 4.1.2)에서 승인 대기로 보류했던 네 항목을 GPT 상의로 수치·공식을 확정해 반영했다.
- **CMD-004**: 검격만 플레이어 반지름(7)을 더하지 않아 중심이 위험 띠 밖 0.5~6.9px인 구간이 무피격이던 모델 불일치를 고쳤다(`sl.width/2 + pr`). 동시에 띠 폭을 7px 줄여(쉬움 70→63, 보통 56→49, 어려움·불가능 46→39, 강화·echo 40→33) 판정 반폭 증가를 +3.5px(38.5/31.5/26.5/23.5px)로 묶었다. 이동·방향·발사 타이밍·피해량 불변.
- **CMD-005**: 이빨 최근접점 계산을 `clamp(diff, ±toothHalf)` → `max(0, |diff| - toothHalf)`로 고쳤다. 이 결함 때문에 그려진 이빨 안쪽 3.84°가 무피격이었고, 불가능 4단계(`rotorGapDeg 88`)는 호 반경 112~132px가 전 구간 피격(통과 0°)이었다. `gapDeg`를 **통로 전체 폭**으로 정의하고 값 재조정(쉬움 60/보통 50/어려움 39/불가능 45/불가능 4단계 50, 이빨 수 불변). 그리기와 판정이 `rotorAngles()`를 공유한다. 실제 통과 폭 39.5/30.5/20.3/26.3/31.3°, **불가능 4단계가 통과 가능해짐**.
- **CMD-006**: 2차 묶음 조건을 전역 `segmentTick >= 138` → `segmentTick >= slashStartTick + 138`로 바꾸고 재시작마다 `slashStartTick`을 갱신한다. 300f·600f 재시작 프레임에 12개가 몰려 나오던 것이 없어져 630f 창 묶음이 0/138/300/438/600, 생성 36→30개가 됐다. 동시 활성 6개·방향 교대·138f 간격 유지.
- **CMD-012**: 무한모드 흡인·압축이 1사이클부터 상한(1.2 / 0.6)에 붙어 곡선이 작동하지 않던 것을, 진행도 `s=(cycle-1)/11` 기반 공식으로 바꿨다. 흡인 `min(1.2, 1.05(1+s/7))` = 1.05→1.20, 압축 `min(0.6, (0.54+k·s)(1+stage×0.03))`, `k=0.6/1.03-0.54`. 1·6·12사이클 = 흡인 1.0500/1.1182/1.2000, 압축 1단계 0.5562/0.5761/0.6000, 13사이클 이후 12사이클 값 재사용. **4단계 압축은 단계 배율 때문에 1~12사이클 모두 0.6**. 90발 상한은 이번에도 미구현(GPT 결정).
- **CMD-010 후속**: 강화 검격 2연타의 톱니 행렬 그리기 반경만 0.9배로 줄여 띠 경계선과 여백을 두었다. 이동·회전·발사 타이밍·판정·톱니 수 불변.
- **검증**: `npm run test:gear` 신규 42건(검격 5종 0.1px 경계 스캔, 띠 밖 3px 피격, 회전기어 난이도별 통로 폭·이빨 안쪽 피격·불가능 4단계 통과, 강화 검격 창 시뮬레이션 30개), `test:void` 64건(1~12사이클 단조 증가·12=13·4단계 상한·표=공식), 전체 637건 통과. `typecheck` 통과, `eslint` 오류 0(기존 BossBattle 경고 1건), `npm run build` 성공.
- **라이브 확인(원격 Chrome, `https://surerjw.github.io/BBS/?v=5`)**: `Beta 4.2.0` 표기·패치노트 최상단 4.2.0, 기어 나이트 패턴 연습(회전기어)에서 넓어진 통로 렌더, 검격 강화형 예고·발사(좁아진 띠 두께) 확인, 콘솔 오류 0건.
- **미검증**: 사람이 불가능 4단계 회전기어 통로를 직접 통과하는 것, 무한모드 12사이클 풀런, `slashEcho` 톱니 축소의 라이브 화면, Void 새 곡선의 체감 난이도, 실제 모바일 실기기.
- **버전**: `Beta 4.1.2` → **`Beta 4.2.0`** (MINOR: 난이도·판정 밸런스 변경)
- **배포**: 커밋 `11d99ce`, Actions run `48743487305` Typecheck·Build·Pages Deploy 성공.

## [2026-12-11] 전투 전환 일시정지·안전 통로 표시 정합 (UI Beta 4.1.2)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: CMD-20261211-011(3종 보스 전투 타이머 수명주기·탭 전환), CMD-20261211-013(특이점 붕괴 안전 통로 각도)
- **변경한 파일**: `src/components/BossBattle.tsx`, `src/components/GearKnightBattle.tsx`, `src/components/VoidBattle.tsx`, `src/game/voidBoss.ts`, `src/game/voidRender.ts`, `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `tests/voidBoss.test.ts`(신규), `package.json`(test:void), `eslint.config.js`(.tmp-test 무시), `docs/GPT_TO_PICKLE.md`, `docs/BATTLE_TIMER_LIFECYCLE_QA.md`, `docs/VOID_QA_MATRIX.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **원인 1(CMD-011)**: Chrono 일반·불가능 모드의 반격 후 900ms `window.setTimeout`이 ID 미보관이라, 대기 중 탭을 떠나면 일시정지 중에도 콜백이 다음 보스 턴을 시작해 정지 화면과 game clock이 어긋났다(생존 시간 손상). 타이틀 이탈 후 언마운트에서도 콜백이 실행됐다. Gear Knight·Void는 `pauseIfPlaying`이 `transition`을 제외해 전환 900/780ms 중 탭 숨김에 정지가 걸리지 않았고, 숨김 중 다음 공격이 시작됐다.
- **원인 2(CMD-013)**: 붕괴 탄환 생성 제외 반각은 15°, 예고 렌더 안전 통로는 16°로 서로 달라, 화면에 안전하다고 그려진 1° 구간에 탄환이 생길 수 있는 구조였다(현재 count에서는 부동소수 오차로 우연히 발생하지 않음).
- **수정**:
  - 세 컴포넌트의 `pauseIfPlaying`이 `transition`을 포함한다. 일시정지 시 전환 예약 타이머를 취소하고 **continuation과 남은 시간을 ref에 보존**, 재개 시 남은 시간으로 재예약하며, 예약 세대 비교로 중복 발동을 막고 언마운트 시 모두 정리한다.
  - Chrono는 `pendingTimersRef`·`scheduleNextAttack()`을 도입해 일시정지 중 발동을 보류하고 `resumeRun`에서 복원한다. 콜백은 발동 직전 `overlay === 'bossTurn'`을 확인한다. transition 오버레이 신설·900ms 템포 변경은 하지 않았다. 무한모드의 프레임 기반 전환(`counterHold`·시간 역행)은 그대로다.
  - `voidBoss.ts`에 `COLLAPSE_GAP_HALF_DEG = 15`·`COLLAPSE_GAP_HALF_RAD`를 export하고 `blastWave()`와 `drawVoidCollapse()`가 같은 상수를 쓴다. **탄환 생성·충돌 판정·탄환 수·난이도는 불변**이고 표시만 정합화했다.
  - 사이클 표 주석의 "화면당 90발"을 실측 최대 168발·상한 없음으로 정정(런타임 로직 불변).
- **검증**: `npm run test:void` 60건 신규 추가(8개 난이도·사이클에서 통로 안쪽 탄환 0발, 렌더 4개 통로 중심·반각이 공통 상수와 일치, CMD-012 적용값 고정). 기존 닉네임 76건·chrono 404건·achievements 51건 통과. `typecheck` 통과, `eslint` 오류 0(기존 BossBattle 경고 1건), `npm run build` 성공.
- **jsdom 재시험(실제 컴포넌트·고정 프레임)**: Chrono 일반 900ms 대기 중 숨김 → 다음 공격 미시작, 복귀 후 892ms만 대기, 3회 반복해도 공격 1회·타이머 누적 0. 언마운트 후 타이머 0개·사운드 0건. Gear Knight·Void 전환 숨김 → `paused`, 숨김 중 사운드 0건, 복귀 후 899ms 재예약 → 다음 공격 시작. Void 무한 5,000f에서 전환 10회(1-2→3-3)마다 숨김/복귀 반복에도 단계·사이클 중복 0건, 최대 예약 타이머 1개.
- **Void DB 흐름(CMD-014)**: 저장 호출 경로 실측 — 일반·불가능 승리/패배는 `saveRecord` 호출, 무한 패배·연습 승/패는 미호출(로컬 기록만). 운영 DB read-only 147행(chrono 82 / gearknight 64 / void 1), void 1건은 실제 플레이 패배 기록(13초, 2026-12-11T06:02:01Z). 운영 DB 쓰기 0건.
- **GPT 상의(2026-12-11, chatgpt.com)**: 011은 A안(타이머 취소 + 남은 시간 보존), 013은 15° 공통 상수 확정. 004(검격 `half+pr`)·005(회전기어 최근접점)·006(강화 검격 2차 묶음)·012(Void 흡인·압축 곡선)는 **실제 회피 공간·피격 범위·공격량·난이도를 바꾸므로 사용자 승인 전 적용 금지**로 확정, 실측표와 승인 요청 자료만 남겼다.
- **미검증**: 실제 모바일 실기기 탭 전환·복귀, 실제 브라우저 탭 전환(원격 브라우저에서 정지 오버레이가 뜨지 않아 합성 이벤트로만 검증), Void 승리 기록의 자연 발생 DB 반영, 1° 각도 차이의 사람 눈 시인성.
- **라이브 확인(원격 Chrome, `https://surerjw.github.io/BBS/?v=4`)**: `Beta 4.1.2` 표기, 패치노트에 4.1.2가 4.1.1보다 위에 표시. 보이드 일반 전투에서 특이점 붕괴 예고 링과 4개 안전 통로가 정상 표시되고 회피 카운트다운이 진행됨(중도 타이틀 복귀 → 기록 생성 없음). 크로노 보통에서 1단계 → 반격 창 → 공격 성공 → **900ms 뒤 2단계 패턴 시작**(새 타이머 경로 실동작) 확인 후 중도 이탈. 화면 오류 표시·동작 이상 없음(브라우저 콘솔 자체는 수집하지 않았다).
- **버전**: `Beta 4.1.1`(CMD-010 연출, 동시 배포) → **`Beta 4.1.2`** (PATCH)
- **배포**: 커밋 `1917def`(본 수정) Actions run `48739669439` Typecheck·Build·Pages Deploy 성공, 패치노트 순서 정리 커밋 `01559c2` run `48739833922` 성공.
## [2026-12-11] 크로노 탄환 · 기어 나이트 검격 연출 개선 (UI Beta 4.1.1)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: CMD-20261211-010 — Chrono 탄환 일러스트 / Gear Knight 기본·강화(2연) 검격 시각 연출
- **변경한 파일**: `src/game/render.ts`, `src/game/gearKnightRender.ts`, `src/components/GearKnightBattle.tsx`(렌더 호출 1줄), `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/GPT_TO_PICKLE.md`, `docs/PICKLE_MASTER_TASKS.md`
- **불변 검증**: `git diff 207d823 536842d`에서 `src/game/bullets.ts`·`src/game/gearKnight.ts`·`src/game/types.ts`·`gearKnightCurve.ts`·`chronoCurve.ts`·`BossBattle.tsx`·`VoidBattle.tsx` **변경 0줄**. `bullets.ts`(md5 `6f4a1616…`)·`gearKnight.ts`(md5 `03516aaf…`)는 배포본과 파일 해시까지 동일하다. 즉 이동·속도·충돌 반경·`gearKnightHitTest`·피해량·공격 시간표·패턴 수치는 한 줄도 바뀌지 않았다.
- **Chrono 탄환**: 4종을 서로 구분되는 실루엣으로 다시 그렸다.
  - `hand`: 좁고 긴 금빛 시곗바늘 + 축 핀 + 짧은 꼬리(실루엣 최대 반경은 기존과 같은 `1.5r`).
  - `gear`: 색(`hue`)을 그대로 쓰는 톱니 원판 — 이빨 최대 `r+3.5`(기존과 동일), 판·테·허브 3단.
  - `heavy`: 진홍 구슬 + 회전 표적 고리(최대 `1.04r`).
  - `sand`: 진행 방향으로 뾰족한 보랏빛 결정 + 흐려지는 모래 꼬리(최대 `1.02r`).
  - 탄환마다 어두운 테(`1.06r`, alpha 0.55)와 옅은 빛무리(`1.55r`, alpha 0.14)를 깔아 밝은 경계·다른 탄환과 겹칠 때도 실루엣이 읽힌다.
  - 판정(`hitsPlayer`: `dist < b.r + 7`)은 그대로이며, 그린 도형의 최대 반경은 이전 실루엣 범위를 넘지 않는다.
  - 탄환별 gradient·`shadowBlur`를 모두 제거(개별 발광 → 반투명 후광). 소프트웨어 렌더러 실측: 60발 4.348→3.181ms(-26.8%), 200발 13.889→11.319ms(-18.5%).
- **Gear Knight 기본 검격**: 판정 폭(`sl.width`)과 **같은 두께**의 칼날을 띠 안에 그린다(예고 = 빛의 검, 발사 = 강철 날). 예고에서 띠 전체와 위·아래 경계선을 그대로 보여 주고, 발사 순간 5프레임 동안 시작단→끝단으로 쓸고 지나간 뒤 `residue`가 끝날 때까지 전폭 발광과 경계선을 유지한다. 기사 스프라이트도 windup 마지막 24프레임에 검을 들어 올리고 발사에 내리친다(렌더 전용 각도 오프셋 + 금빛 궤적, `drawGearKnightBoss`의 선택 인자).
- **Gear Knight 강화 검격(2연)**: 두 번째(`echo`) 공격은 칼이 아니라 **세워진 톱니** 행렬이 칼자국을 따라 굴러 지나가는 연출로 바꿨다. 눕힌 타원 없이 정면 원판 + 이빨이며, 톱니가 띠 폭을 가득 채우고 띠 자체 발광은 유지해 대역 전체가 위험함을 계속 보여 준다. 첫 검격이 끝나는 시점(`windup<=54`)부터 톱니가 깨어나 밝아진다.
- **깊이 순서**: 같은 자리에 겹치는 검격은 (예고 칼 → 예고 톱니 → 발사 칼 → 발사 톱니) 순으로 그려 두 번째 연출이 위에 남는다.
- **GPT 상의**(`chatgpt.com` 「게임 연출 설계 조언 (9)」, "나는 CLOCK TOWER 프로젝트의 개발 및 QA 담당 루나야."로 시작): 세 방향 모두 승인. ① 2타 톱니 행렬은 띠 전체 밝은 경계선·톱니 사이 발광 유지, 이동은 장식 ② 예고에서 전체 폭·위치를 먼저 보여 주고 애니메이션이 판정을 바꾸지 않게 ③ 탄환별 gradient·`shadowBlur` 제거 권장 → 그대로 반영.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건 유지), `test:nickname` 76건·`test:chrono` 404건·`test:achievements` 51건 통과, `npm run build` 성공. 라이브 `https://surerjw.github.io/BBS/`(`Beta 4.1.1`)에서 크로노 시곗바늘/방사형 탄, 기어 나이트 검격 예고·발사, 강화형 예고·발사 스크린숏 확인.
- **미검증**: ① 무한모드 5사이클 이후에만 나오는 `slashEcho` 2연타의 **라이브** 스크린숏(5사이클 생존 필요) — 실제 코드 경로를 같은 상태로 오프라인 렌더해 확인 ② 실제 모바일 실기기 ③ 실기기 발열·프레임(측정은 데스크톱 원격 Chrome/소프트웨어 렌더러 기준).
- **버전**: `Beta 4.1.0` → **`Beta 4.1.1`** (PATCH: 연출·UI 개선)
- **배포**: 커밋 `536842d`, Actions run 48739534182 Typecheck·Build·Pages Deploy success.

---

## [2026-12-11] 크로노 무한모드 사이클 · 히든 업적 3종 (UI Beta 4.1.0)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: CMD-20261211-008(크로노 무한모드 4단계 사이클 전환), CMD-20261211-007(구현 보스 3종 히든 업적)
- **변경한 파일**: `src/game/chronoCurve.ts`(신규), `src/game/achievementTrackers.ts`(신규), `src/lib/achievements.ts`(신규), `src/components/BossBattle.tsx`, `src/components/GearKnightBattle.tsx`, `src/components/VoidBattle.tsx`, `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, `src/game/gearKnight.ts`, `src/game/bullets.ts`, `src/game/modes.ts`, `src/lib/bestRecords.ts`, `tests/chronoCurve.test.ts`(신규), `tests/achievements.test.ts`(신규), `package.json`, `docs/CHRONO_ENDLESS_CYCLE_DESIGN_20261211.md`(신규), `docs/ACHIEVEMENT_NUMERIC_PROPOSAL_20261211.md`(신규), `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **CMD-008 구현**: 승인안 D1~D6 그대로 적용.
  - `chronoCurve.ts`: 1~12사이클 × 4단계 표(조합·창 450/480/510/540/570/600/630프레임·강도 1~4·웨이브 간격 96~78)와 13사이클 이후 12사이클 수치 재사용 + 단계 구성 회전, 순수 전이 함수(`onAttackWindowEnd`/`onCounterResolved`/`onReversalEnd`).
  - `BossBattle.tsx`: `stateRef`에 `cycle/stageNo/reversalArmed/cycleBanner` 명시 상태 추가, 무한모드에서 `hpToStage` 의존 제거, 공격 창 종료 전이는 `chronoCurve` 순수 함수가 결정, 사이클 증가는 역행 종료(`completeReversal`) 한 곳에서만(`reversalArmed` 잠금), 사이클당 반격 1회(3단계 후, C안)와 `counterHold` 프레임 잠금(일시정지·탭 비활성에서 안전), CYCLE N 배너(기어 나이트 `drawCycleBanner`/`cycleAccent` 재사용), 무한모드 승리 판정 제거.
  - 반격 성공/실패는 보스 HP가 아니라 연출·문구·효과음으로만 피드백하며, 놓쳐도 3단계를 반복하지 않고 곧바로 4단계로 간다.
  - 12사이클 4단계 창 종료 직후(13진입 직전) `chrono.cycle12.cleared` 업적 이벤트를 1회 발행.
- **CMD-007 구현**: 승인 수치(A1~A6) 적용. 회전기어 내부 판정은 기존 hitTest의 안전 반경식(`outerR-armWidth-pr`)과 동일한 `gearRotorAt()`으로 분리(기존 hitTest·상수 불변), 피해 프레임부터 그 회전기어 구간만 무효, 보이드 120~170px·7.5초·어려움 전용·무피격 복구 불가, 크로노 폭주 진입 HP 1회 캡처. 저장은 신규 localStorage 키 `clocktower.achievements.v1`만 사용(DB·기존 전투 기록·최고 기록 무접촉, 손상 시 `.backup` 보관). 결과 화면과 타이틀에 해금된 업적만 표시.
- **기록 호환**: `BestEntry.reachVersion` 추가(기본 1). 새 크로노 기록은 2로 저장되어 `N사이클 M단계`, 구 기록은 `1사이클 S단계` / `N사이클 4단계 · 구 기준`으로 표시하며 생존 시간·등수 기준은 그대로다.
- **테스트**: `npm run test:chrono` 404건, `npm run test:achievements` 51건, 기존 닉네임 76건 통과. `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), `npm run build` 성공.
- **라이브 실플레이(원격 Chrome, 라이브 `https://surerjw.github.io/BBS/`)**: CYCLE 1 배너(`1사이클 · 첫 고리`), 1→2→3단계 전환, 3단계 후 반격 창(2.6초 잔여 표시), 반격 후 4단계 창(9초), 시간 역행 연출과 `시간 역행 중...`, `2사이클 · 1단계` 진입과 배너, 패배 결과 `생존 42초 · 2사이클 1단계`·최고 기록 갱신까지 확인. 콘솔 오류·미처리 예외 0건.
- **미검증**: 11→12·12→13 라이브 전환과 12사이클 풀런(약 8.9분), 12클리어 업적 실획득, 세 히든 업적의 실제 획득 연출·타이틀 목록 표시(획득 데이터를 실플레이로 만들지 못해 단위 테스트로만 확인), 실제 모바일 실기기.
- **GPT 검수(2026-12-11, chatgpt.com)**: 설계 방향과 구조 승인. ① 12사이클 4단계 웨이브 78프레임은 유지하고 실플레이 결과를 본 뒤 필요하면 84프레임(12사이클 4단계만)으로 완화 ② 반격 1회·놓쳐도 4단계 직행 유지(반격은 생존 관문이 아니라 리듬·성취 요소) ③ 업적 임계값 10.0초·7.5초은 완화하지 말고 실획득 테스트 우선 ④ 구 기록 `구 기준` 표기 유지.
- **후속 과제(GPT 지적, 현재 동작 오류 아님)**: ① 12클리어 업적의 `AchievementRun.outcome`을 `'victory'`로 저장하고 있어 실제 전투 승리와 사건이 섞인다 — 추후 `milestone` 같은 별도 결과 유형 도입 검토 ② 타이틀 `히든 업적 N/4`는 히든 업적 3종 + 12클리어 업적 1종을 합친 의도된 표시이며, 문서에서는 두 종류를 구분해 기록한다.
- **버전**: `Beta 4.0.3` → **`Beta 4.1.0`** (MINOR: 주요 콘텐츠 패치)
- **배포**: 커밋 `a7e4a6f`(본 구현) Actions run 48735477772 Typecheck·Build·Pages Deploy 성공, 후속 문구·HUD 정리 커밋 `bb2bfd4` run 48736192780. 라이브에서 `Beta 4.1.0` 표기·새 무한모드 확인.

---

## [2026-12-11] 전투 전환 중 이탈 처리·예약 타이머 정리 (UI Beta 4.0.3)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 기어 나이트·보이드의 단계/사이클 전환 중 타이틀 이탈 확인, 전환·알림 예약 타이머 수명주기
- **변경한 파일**: `src/components/GearKnightBattle.tsx`, `src/components/VoidBattle.tsx`, `src/components/TitleScreen.tsx`(버전 표기), `src/components/PatchNotesModal.tsx`(패치노트), `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`, `docs/VOID_QA_MATRIX.md`, `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **원인 1**: `requestExit()`의 무한모드 진행 중 판정이 `bossTurn/playerTurn/paused`만 포함하고 `transition`을 빼서, 전환 연출 중 첫 클릭이 기록 안내 없이 즉시 이탈했다.
- **원인 2**: 전환·알림 예약 `window.setTimeout`의 ID를 보관하지 않아, 타이틀로 나간 뒤에도 콜백이 실행되며 다음 단계 공격 생성과 효과음이 남았다.
- **수정**: 두 컴포넌트에 `pendingTimersRef` + `scheduleTimer()`를 두고 언마운트 시 `clearTimeout`으로 정리. `requestExit()` 진행 중 판정에 `transition` 추가. 전투 규칙·판정·난이도·패턴 수치는 변경하지 않았다.
- **검증(jsdom, 실제 컴포넌트·고정 프레임)**: 전환 상태(overlay=transition, stage 2)에서 수정 전 1차 클릭 `onExit` 1회 → 수정 후 1차 클릭 `onExit` 0회+확인 문구, 2차 클릭 1회. 언마운트 후 1.2초에 수정 전 `gearThrow·slashWarn`/`voidOrbit·voidCollapseWarn·voidPull` 실행 → 수정 후 실행 0건·남은 타이머 0개. 대조군(bossTurn 이탈·일시정지) 동작 불변.
- **회귀**: typecheck 통과, eslint 오류 0(기존 BossBattle 경고 1건), 닉네임 테스트 76건 통과, `vite build` 성공. 컴포넌트를 계속 돌린 자동 플레이에서 기어 나이트 무한 8사이클 4단계, 보이드 무한 3사이클 3단계, 보이드 불가능 4단계→폭주→승리까지 전환·기록 흐름 유지 확인.
- **미검증**: 실제 모바일 실기기(터치·HUD), 실제 탭 전환 일시정지(원격 브라우저 탭 전환에서 정지 오버레이가 뜨지 않아 확인 불가), 기어 나이트 사이클 9~12 실플레이.
- **버전**: `Beta 4.0.2` → **`Beta 4.0.3`** (PATCH)
- **배포**: 커밋 `3824107`, GitHub Actions "Deploy to GitHub Pages" run 48735047129 성공. 라이브 https://surerjw.github.io/BBS/ 에서 `Beta 4.0.3` 표기와 패치노트 반영 확인.

---

## [2026-12-11] 보스 ID DB 확장성 개선 (UI Beta 4.0.2)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 신규 보스 추가 시 DB CHECK 제약조건을 매번 수정해야 했던 구조를 공통 ID 형식 검증 방식으로 전환
- **변경한 파일**: Supabase migration `allow_future_boss_ids_by_format`(적용), `src/game/types.ts`, `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, `docs/DB_MIGRATION_PLAN.md`, `docs/VOID_QA_MATRIX.md`, `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md`
- **DB 변경**: 기존 `chrono/gearknight/void` 고정 목록 CHECK를 `^[a-z][a-z0-9_]{0,31}$` 형식 검사로 교체. 신규 보스 ID는 형식에 맞으면 DB 제약 수정 없이 저장 가능.
- **데이터 보존**: 기존 기록 147건(chrono 82 / gearknight 64 / void 1) 유지, 형식 오류 0건. 기존 행 INSERT/UPDATE/DELETE 없음.
- **보안 범위**: RLS 활성 상태 및 기존 2개 정책 유지. 이번 변경에서 정책·권한·인증은 수정하지 않음. DB 형식 검사는 앱의 보스 등록을 대체하지 않으며, 미등록 ID도 형식이 맞으면 DB 제약 자체는 허용함.
- **버전**: UI `Beta 4.0.1` → `Beta 4.0.2` (PATCH 증가: 시스템·DB 호환성 개선).
- **테스트 결과**: DB 제약 `convalidated=true`, 기존 행 수·보스별 건수·잘못된 ID 0건 확인. GitHub Actions run 383에서 Typecheck 및 Build 성공.
- **배포 여부**: run 383의 Pages Deploy 단계 완료 여부는 별도 확인 필요. 배포 성공으로 간주하지 않음.

---

## [2026-12-11] Chrono 무한모드 사이클 구조 전환 계획

- 수정 날짜: 2026-12-11 (KST)
- 수정한 기능: Chrono 무한모드를 Gear Knight와 같은 4단계 사이클 구조로 전환하기 위한 설계·인수인계 문서 추가
- 변경한 파일: docs/CHRONO_ENDLESS_CYCLE_PLAN.md(신규), docs/GPT_TO_PICKLE.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 사용자 확정 방향: 4단계마다 다음 사이클로 진입, 12사이클을 최종 강화 기준으로 삼고 13사이클 이후는 12사이클 수치 상한을 유지하며 생존을 계속한다.
- 정적 확인: 현재 Chrono endless는 1~3단계 반격과 4단계 시간 역행 반복 구조이며, Gear Knight와 같은 사이클별 4단계 패턴 곡선은 없다.
- 구현 전 확인 항목: 1~12사이클 패턴 조합표, 반격 유지 여부, 공격 수치 곡선, 시간 역행 상태 전이, 기존 생존 기록 호환. 사용자 확인 전 대규모 구현 보류.
- 테스트 결과: 코드 정적 확인 및 문서화만 수행. typecheck/build/실플레이 미수행.
- 배포 여부: 문서 전용 변경. 앱 코드·버전·DB·기능 플래그 변경 없음. 앱 배포 없음.
- Pickle 지시: CMD-20261211-008 (NEW).

---

## [2026-12-11] 구현 보스 3종 히든 업적 조건 설계

- 수정 날짜: 2026-12-11 (Asia/Seoul)
- 수정한 기능: 크로노·기어 나이트·보이드의 히든 업적 조건과 구현/검증 기준 문서화, Pickle 후속 업무 지시 등록
- 변경한 파일: docs/ACHIEVEMENT_DESIGN.md(신규), docs/GPT_TO_PICKLE.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 사용자 확정 조건:
  - 크로노 「시간의 틈새」: 불가능 난이도에서 HP 1로 폭주 패턴에 진입한 뒤 클리어.
  - 기어 나이트 「완벽한 톱니바퀴」: 불가능 난이도에서 회전기어 내부 무피해 체류 시간의 합이 기준 이상이면 클리어 시 획득. 여러 회전기어 패턴 구간의 시간을 합산.
  - 보이드 「사건의 지평선」: 본체와의 거리 범위를 일정 시간 이상 유지하고 무피격 클리어. 공간 압축 패턴을 거리 판정 설계에 반영.
- 미확정 수치/정책: 기어 나이트 누적 시간 임계값 및 피해 발생 후 이전 누적분 유지 여부, 보이드 거리 밴드·유지 시간·최종 난이도 범위. 임의로 확정하지 않고 Pickle이 코드/실플레이 근거를 제시한 뒤 확인받도록 했다.
- 테스트 결과: 문서 작성만 수행. 코드 분석·수정·typecheck·build·실플레이는 수행하지 않았다.
- 배포 여부: 문서 전용 변경. 앱 코드·버전·DB·기능 플래그 변경 없음. 앱 배포 없음.
- 남은 작업: CMD-20261211-007에 따라 Pickle이 조건 판정 구조를 구현하고, 임계값 확인·경계 테스트·실플레이 증거를 기록한다. 미러·글리치 업적은 해당 보스 패턴 제작 후 별도 설계.

---

## [2026-12-11] Gear Knight 후반 사이클 투사체 누적·강화 검격 정적 검토

- 수정 날짜: 2026-12-11 (Asia/Seoul)
- 수정한 기능: Gear Knight 무한모드 후반 사이클의 chain 탄환 생성 상한 우회 가능성과 강화 검격·echo 중첩 구조를 정적으로 검토하고 Pickle QA 지시 등록
- 변경한 파일: docs/GPT_TO_PICKLE.md, docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 정적 검토 결과: 사이클 9 3단계 및 사이클 10~12 2·3단계에서 chain은 톱니 5개 × 7발 = 35개 탄환 묶음을 만든다. chain 탄환은 SOFT_CAP=16이 적용되는 spawnThrowWave 경로를 우회한다. 강화 검격과 slashEcho 조합은 두 차례 호출에서 최대 12개 SlashAttack 일정을 생성한다.
- 테스트 결과: 저장소 코드 정적 분석만 수행. 실제 동시 잔류량·프레임 성능·가독성·회피 가능성·typecheck/build 미수행. 확정 버그로 단정하지 않고 CMD-20261211-006으로 Pickle 검증 요청.
- 배포 여부: 문서 전용 변경. 앱 코드·버전·DB·기능 플래그 변경 없음. 앱 배포 없음.
- 남은 작업: Pickle이 사이클 9~12의 실제 탄환 잔류량·프레임·강화 검격 타이밍을 확인하고 필요 시 한 요소씩 조정 후 동일 조건 재시험.

---

## [2026-12-11] Gear Knight 회전기어 안전 통로 각도 정적 검토

- 수정 날짜: 2026-12-11 (Asia/Seoul)
- 수정한 기능: 회전기어 안전 통로 각도 설정과 실제 렌더·충돌 계산의 정적 일관성 검토
- 변경한 파일: docs/GPT_TO_PICKLE.md, docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 정적 검토 결과: gapDeg 설정값의 절반이 인접 이빨 사이 실제 각도 폭으로 사용됨. 어려움 63°는 약 31.5°, 불가능 75°는 약 37.5°. 렌더와 hitTest는 서로 일치하나 주석상 의미와 차이가 있을 수 있음.
- 테스트 결과: 코드 정적 계산만 수행. 실플레이·설계 의도 확인·typecheck/build 미수행. 확정 버그가 아니며 CMD-20261211-005로 Pickle 검증을 요청.
- 배포 여부: 문서 전용 변경. 앱 코드·DB·기능 플래그·버전 변경 없음. 앱 배포 없음.
- 남은 작업: Pickle이 설정 의도와 실제 통로를 확인하고, 필요할 때만 양쪽 계산을 함께 수정한 뒤 동일 조건 회귀 테스트.

---

## [2026-12-11] GPT·Pickle 작업 분담 및 Gear Knight 충돌 경계 검토

- 수정 날짜: 2026-12-11 (Asia/Seoul)
- 수정한 기능: GPT가 수행할 정적 분석·문서 작업과 Pickle이 수행할 실플레이·실기기·배포 검증을 구분하는 인수인계 문서 추가. Gear Knight 충돌 판정의 패턴별 반지름 반영 차이를 정적으로 기록.
- 변경한 파일: docs/GPT_PICKLE_WORK_SPLIT.md(신규), docs/GPT_TO_PICKLE.md, docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 정적 검토 결과: gearKnightHitTest에서 기어·회전기어는 플레이어 반지름을 반영하지만 검격은 중심점 거리만 확인한다. 검격 경계에서 최대 플레이어 반지름만큼 판정 차이가 날 수 있는 후보로 분류.
- 테스트 결과: 저장소 코드 정적 검토 및 문서 갱신만 수행. 실제 플레이·실기기 QA·typecheck/build는 수행하지 않음. 확정 버그로 단정하지 않고 CMD-20261211-004로 Pickle의 재현 및 수정 판단을 요청.
- 배포 여부: 문서 전용 변경. 앱 코드·앱 버전·DB·기능 플래그 변경 없음. 앱 배포 없음.
- 남은 작업: Pickle 복귀 후 CMD-004의 경계 테스트, 복합 패턴 회피 확인, 필요 시 최소 수정 및 typecheck/build·동일 조건 재시험.

---

## [2026-12-11] Gear Knight 무한모드 전환 중 이탈 확인 검토

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 무한모드 단계·사이클 전환 중 타이틀 이탈 확인 절차의 정적 검토 및 재현 요청
- **변경한 파일**: `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`, `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`
- **수정 이유**: `requestExit`의 진행 중 판정에서 `transition` 상태가 누락되어 확인 절차를 건너뛸 가능성을 검증하기 위해
- **테스트 결과**: 코드 정적 검토만 수행. 런타임 재현 전이며 확정 버그가 아님. 앱 코드 변경 없음.
- **배포 여부**: 문서 전용 변경, 앱 배포 없음.
- **발생한 문제·남은 것**: CMD-20261211-003 실제 UI 재현 및 필요 시 수정·재검증 대기.

---

## [2026-12-11] Gear Knight 무한모드 사이클 2~4 QA 매트릭스 추가

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: Gear Knight 무한모드 사이클 2~4 실제 플레이 QA 시나리오와 통과 기준 작성
- **변경한 파일**: `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`, `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **수정 이유**: 로드맵 최우선 QA 항목의 사이클별 변형·패턴 조합·회피 공간을 실제 플레이에서 빠짐없이 검증하기 위해
- **테스트 결과**: 코드 정적 검토와 문서 작성만 수행. 실플레이·모바일 실기기 검증은 수행하지 않았으며 G1-04~G1-09 상태 변경 없음.
- **배포 여부**: 문서 전용 변경, 앱 배포 없음.
- **발생한 문제·남은 것**: 피클이 CMD-20261211-001에 따라 실제 플레이를 수행해야 함.

---

## [2026-12-11] 개발 로드맵 기준 버전 정합성 수정

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 개발 로드맵 상단 기준 버전과 V2-10 배포 기록을 실제 최신 앱 UI `Beta 4.0.1`에 맞춤
- **변경한 파일**: `docs/DEVELOPMENT_ROADMAP.md`
- **수정 이유**: Void 4.0.1 패치 배포 이후에도 로드맵 일부가 4.0.0으로 남아 있던 문서 불일치를 해소
- **테스트 결과**: GitHub 문서 내용 대조. 앱 코드·빌드·배포 변경 없음.
- **배포 여부**: 문서 전용 변경, 앱 배포 없음.
- **발생한 문제·남은 것**: 과거 시점의 4.0.0 구현 기록은 역사적 기록이므로 유지.

---

## [2026-12-11] Void 전투 전환 타이머 정적 검토 메모 추가

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: Void 전투 화면 전환 중 타이틀 이탈 시 예약 타이머 정리 여부에 대한 재현 요청 기록
- **변경한 파일**: `docs/VOID_QA_MATRIX.md`, `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **수정 이유**: 정적 코드 검토에서 발견한 잠재 위험을 런타임 재현으로 확인하기 위해
- **테스트 결과**: 정적 코드만 확인. 런타임 재현 전이며 확정 버그가 아님. 코드 수정 없음.
- **배포 여부**: 문서만 변경, 앱 배포 없음.
- **발생한 문제·남은 것**: 피클이 CMD-20261211-002로 재현 여부를 확인해야 함.

---

## [2026-12-11] Void QA 실행 매트릭스 추가 (문서 작업)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: Void 쉬움·보통·어려움·불가능·무한모드의 실제 플레이 QA를 위한 테스트 매트릭스 작성
- **변경한 파일**: `docs/VOID_QA_MATRIX.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/GPT_TO_PICKLE.md`, `docs/CHANGELOG.md`
- **수정 이유**: 피클이 재활성화됐을 때 V2-03~V2-09의 미검증 항목을 동일 기준으로 테스트하고, 실제 플레이 증거 없이 완료 처리하는 일을 방지하기 위해
- **테스트 결과**: 문서 검토만 수행. 게임 실행·실플레이·모바일 실기기 테스트는 수행하지 않음. V2-03~V2-09 상태 변경 없음.
- **배포 여부**: 앱 코드 변경 없음. GitHub Pages 배포 대상 아님.
- **발생한 문제·남은 것**: 실제 QA는 피클의 게임 실행 환경에서 수행해야 함. Void DB 최종 승인 대기 및 기능 플래그 off 유지.

---

## [2026-12-11] Void DB 마이그레이션 ROLLBACK 리허설 실행·검증 (DB 변경 0건)

- **수정 날짜**: 2026-12-11 10:02 KST (Asia/Seoul)
- **수정한 기능**: 게임 코드 변경 없음 — `docs/DB_MIGRATION_PLAN.md` 5장 마이그레이션 SQL의 **ROLLBACK 리허설**과 4장 백업 검증
- **변경한 파일**:
  - `docs/DB_MIGRATION_PLAN.md` — 5-1-1(재실행·검증 기록), 4-4(백업 실행 기록), B-2/B-3(파일 사본 완료), 현재 검토 상태 갱신
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 승찬님이 `리허설 실행 허가`를 체크해, 실제 `COMMIT` 없이 운영 DB에서 마이그레이션 SQL이 구문·전제조건·제약 교체·사후 검증까지 동작하는지 확인하고 제약조건이 그대로인지 검증하기 위해
- **테스트 결과**:
  - **리허설 통과·변경 0건.** 사전: 139행(chrono 78 / gearknight 61) · Void 0행 · 지문 `b97f882ea4162e7dfc9a6c9b1e26c360` · 제약 `CHECK ((boss_id = ANY (ARRAY['chrono'::text, 'gearknight'::text])))` · `convalidated=true`
  - 트랜잭션 내부(rollback 직전): 제약이 `...'void'::text])))`로 교체되고 `convalidated=true`, 139행 유지(rows_before 139와 동일), Void 0행, 지문 불변 → ⑤·⑥ 단계까지 예외 없이 통과
  - 사후(커밋된 상태): 139행 · Void 0행 · 지문 동일 · 제약 정의 원래대로 · `convalidated=true` · `result` CHECK 불변 · 예상 밖 `boss_id` 0건 · 백업 테이블 139행 유지 → **스키마·제약·데이터 변경 0건**
  - 백업: 스냅숏 테이블 `clock_tower_records_backup_20261211` 139행·동일 지문·RLS on·정책 0개·`anon`/`authenticated` 권한 0 확인. DB 밖 사본은 Data API로 139행을 `downloads/db-backup/clock_tower_records_20261211T1003.json`에 저장하고 재읽기(139행, NULL 0)와 지문 재계산 일치까지 확인
  - 증거: `browser/supabase-post-rehearsal-state-2026-12-11-100249.png`(사후 상태 쿼리 결과)
- **배포 여부**: 해당 없음 — 기록·문서 변경만이며 앱 코드는 바뀌지 않았다. `VOID_DB_ENABLED=false` 유지
- **GPT 검수**: **리허설 통과 확정**(스레드 `chatgpt.com/c/6b1b465d-e078-83ee-b9d2-235ca03af2f6`, 원 계획서 스레드 `6b1b34d2-...`는 컨텍스트가 차서 이어지는 스레드에 보고). 근거: 트랜잭션 내부 제약 교체·`convalidated=true`·ROLLBACK 복구·139행 지문 불변·내부/외부 백업 일치. 단 "최종 COMMIT 승인은 아니며 승인 전까지 DB는 그대로 둔다"고 명시. 권고를 계획서에 반영: 6-1에 되돌린 CHECK 정의 정확 검사, 7-1의 `mirror` 거부 시험을 `check_violation`을 잡는 DO 블록으로 교체 + 시험 후 Void 0건 재확인, 7-2에 실기기 항목, 1장·5-1/5-1-1·7-3 문구 역할 구분
- **발생한 문제·남은 것**:
  - 리허설 중 SQL Editor가 "destructive operation / RLS 없는 테이블 생성" 경고를 띄웠다. 지적 대상은 트랜잭션 안에서만 쓰고 `on commit drop`으로 사라지는 임시 테이블 `_void_migration_ctx`여서 "Run without RLS"로 진행했다
  - **미검증**: 6-1 롤백 SQL의 실제 삭제 동작(Void 행이 있어야 의미가 있어 최종 적용 후 별도 확인), 실제 `COMMIT` 적용(최종 실행 승인 대기), 7-2 앱·실기기 라이브 저장 검증

---

## [2026-12-11] 게임 내 패치노트 창 추가

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 타이틀 화면에서 최근 업데이트 내역을 열람하는 패치노트 UI 추가
- **변경한 파일**:
  - `src/components/PatchNotesModal.tsx` (신규) — 최신 업데이트가 위에 표시되는 스크롤형 패치노트 모달, 버전·날짜·변경 내용 표시, 바깥 영역 클릭 및 ESC로 닫기
  - `src/components/TitleScreen.tsx` — 설정 버튼 옆 패치노트 버튼과 모달 연결
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 플레이어가 게임 안에서 최근 게임 수정 내역을 확인할 수 있도록 하기 위해
- **패치노트에 포함한 내역**: 저장소 커밋·기존 변경 기록으로 확인 가능한 Beta 3.13.0 기어 나이트 무한모드 개선, Beta 3.12.0 무한모드 기록 시스템, Beta 3.11.1 기어 나이트 전투 연출 개선
- **테스트 결과**: 미확인 — GitHub Actions 빌드 및 실제 게임 화면에서 모달 열기·닫기 테스트 필요
- **배포 여부**: 미확인 — 자동 배포 실행 결과 확인 필요
- **발생한 문제·남은 것**: 실제 모바일 화면에서 버튼 간격과 모달 스크롤을 확인해야 함

---

## [2026-12-11] 보이드 궤도 탄막 중심점 속도 폭주 수정 (UI Beta 4.0.1)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 커밋 `8d9f81c`, UI 표기 `Beta 4.0.0`
- **수정한 기능**: 보이드 「궤도 탄막(orbit)」 패턴의 중심점(코어) 비정상 고속 이동·벽 반사
- **플레이어 신고(승찬님 원문)**: "궤도 탄막 패턴중 중심 주변으로 탄막이 감싸고 그 중심이 계속 벽을 튕겨다니면서 공격하는 패턴의 속도가 비정상 적으로 빨라."
- **원인(코드)**: `src/game/voidBoss.ts` `stepBullets()`의 탄환 루프 안에서 공유 코어를 이동시키고 있었다.
  - `o.core.x += o.core.vx; o.core.y += o.core.vy;` 가 **궤도 탄환마다 한 번씩** 실행되어, 코어가 한 프레임에 탄환 수만큼 이동했다(코어는 1개인데 탄환 15~25발이 각각 이동).
  - 벽 반사도 `if (o.core.x < 60 || o.core.x > ARENA.w - 60) o.core.vx *= -1;` 처럼 위치 클램프 없이 탄환마다 검사해, 한 프레임에 여러 번 반사되며 방향이 흔들렸다.
  - 계측값(수정 전, 헤드리스): 코어 설계 속력 0.652px/frame(초당 39px) → **보통 3.18px/frame(초당 191px), 폭주 궤도 폭풍 12.64px/frame(초당 759px), 프레임 최대 16.3px**. 480px 아레나를 0.6초에 가로질렀다.
- **변경한 파일**:
  - `src/game/voidBoss.ts` — `stepOrbitCore()` 신규(코어 이동·반사를 **프레임당 1회**로 분리, 반사 시 위치를 `VOID_ORBIT_MARGIN`(60px) 안으로 클램프, 속력은 `Math.abs()`로 부호만 반전해 누적 없음). `stepBullets()`은 코어를 움직이지 않고 각도·위치만 갱신. `stepVoid()`의 궤도 블록에서 코어 수명 감소와 함께 호출. `VOID_ORBIT_MARGIN` 상수 export
  - `src/components/PatchNotesModal.tsx`, `src/components/TitleScreen.tsx` — UI 표기 `Beta 4.0.1`, 패치노트 항목 추가
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 플레이어가 피할 수 있는 속도여야 하는데 코어와 궤도 탄막 전체가 초당 759px로 튀어 회피가 불가능했다. 회전 속도·풀려나는 방식·피격 판정·탄환 수는 그대로 두고 **중심점 이동과 반사만** 고쳤다.
- **테스트 결과**:
  - 헤드리스 Void 엔진 테스트 93건 통과(`/workspace/tmp-test/void-engine.test.mjs`, 수정 전과 동일한 93건)
  - 신규 궤도 코어 회귀 테스트 23건 통과(`/workspace/tmp-test/void-orbit.test.mjs`): 프레임당 1회 이동·탄환 수 무관 경로 일치·4000프레임 경계 이탈 0·속력 불변(누적 없음)·한 프레임 다중 반사 0·큰 속도에서도 클램프·탄환 반경/회전량 불변·풀려난 탄환 접선 속도 유지
  - 수정 후 계측: 코어 이동 **0.652px/frame(초당 39.1px)**, 600프레임 경계 이탈 0, 방향 반전 2회(정상 반사)
  - 로컬 `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건 유지), `npm run build` 성공
  - **미검증**: 실기기(모바일) 프레임레이트에서의 체감, 무한모드 13사이클 이후 궤도 비중
- **배포 여부**: 배포 완료 — 커밋 `aa9ee10`(2026-12-11 09:19 KST), 러닝 48680513168 Typecheck ✅ → Build ✅ → Pages Deploy ✅. 라이브 `https://surerjw.github.io/BBS/` UI `Beta 4.0.1` 표기 확인
- **GPT 검수**: **승인 가능(수정 방향 승인·기술 검증 통과)** — 스레드 `chatgpt.com/c/6b1b3cbe-38c0-83ee-a812-60164f018a50`(승찬님이 버그를 남긴 스레드). 판정 요지: ① 원인을 속도값이 아니라 "공유 코어 이동이 탄환 루프 안에서 반복 실행되는 구조 오류"로 바로잡은 점과 stepVoid/stepOrbitCore/stepBullets 책임 분리가 적절 ② 반사는 위치 클램프+부호 반전으로 충분하며 현재 속도(0.63px/frame)에서는 반사 잔여 거리 보존 sub-step이 불필요(추후 속도를 크게 올리거나 저프레임·다중 반사 상황이면 검토) ③ 93건+23건·typecheck·lint·build·배포 모두 적합 ④ 미검증 3항목은 별도 QA 미완료 항목으로 진행표에 남길 것. 전달 사항: "현재 수정된 중심점 이동 속도를 기준값으로 유지하고, 다음 밸런스 조정에서 탄환 회전 속도와 코어 이동 속도를 혼동하지 말 것"
- **미검증 항목(다음 배치 QA)**: ⓵ 실기기 60fps에서 코어 속도·회전이 일정한지 ⓶ 무한모드 13사이클 이후 궤도 비중 증가 시 이동 오류·회피 난도 ⓷ 불가능 폭주 2구간(궤도 폭풍)에서 다른 패턴과 겹쳤을 때 회피 공간이 남는지(코어 속도만이 아니라 밀집도까지)
- **발생한 문제·남은 것**: 궤도 이외 패턴의 동작·수치는 변경 없음. *(참고: 이번 수정과 무관한 기존 사실 — `blastWave`가 반지름 18px 링에서 탄환을 생성해 붕괴 중심점 정확히 위에 서 있으면 피해를 받지 않는다. 어려움·불가능은 플레이어 머리 위를 조준하므로 제자리 정지 시 무피해 구간이 생길 수 있음. 이번 범위 밖이라 손대지 않았고 승찬님 확인 후 다룰 것)*

---

형식: 날짜 · 수정한 기능 · 변경한 파일 · 수정 이유 · 테스트 결과 · 배포 여부 · 발생한 문제
원칙: 실제로 확인한 사실만 적는다. 검증하지 못한 항목은 "미확인"으로 남긴다.

---

## [2026-12-11] G1-03~G1-06 무한모드 난이도 표·사이클 연출·변형 패턴·HUD (UI Beta 3.13.1)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 커밋 `7d17d01`(G1-03~06 구현)·`0ff6e41`(GPT 검수 반영), UI 표기 `Beta 3.13.1`
- **수정한 기능**: 기어 나이트 무한모드의 ① 사이클별 난이도 파라미터 표화와 상한 정리(G1-03) ② 사이클 전환 전용 연출과 B-05 해소(G1-04) ③ 사이클별 변형·조합 패턴(G1-05) ④ 전투·결과 HUD 정리(G1-06)
- **변경한 파일**:
  - `src/game/gearKnightCurve.ts` (신규) — `EndlessCycleRow` 1~12사이클 명시 표(13+는 12행 재사용), `endlessCycleRow`/`endlessMods`/`endlessSequence`/`cycleVariants`/`cycleHeadline`/`cycleAccent`/`fairSequence`. 상한: speedScale 1.20, rotorSpinScale 1.16, throwInterval 70f, attackDuration 630f, extraThrows 3. 10사이클 이후 2단계 동시 패턴 3개·전환 대기 740ms·4단계 구성 3종 회전
  - `src/game/gearKnight.ts` — `GearMods`에 `rotorReverse`/`rotorSpinReverse`/`twinThrow`/`slashEcho`/`curvedReturn` 추가, 회전기어 역방향 스윕·역회전, 2방향 교차 투척(정면 간격 유지), 검격 2연타(`echo` 표식 포함), S자 귀환, 던진 기어 동시 16개 상한
  - `src/game/gearKnightRender.ts` — `drawCycleBanner`(CYCLE N 배너)·`drawCycleAura`(사이클 색 테두리·모서리·12칸 눈금), 검격 2연타 경고를 장미색 점선·갈매기 표식·발사 직전 재강조로 첫 검격과 구분
  - `src/game/sound.ts` — 전용 효과음 `gearCycle` 추가(상승 2음+금속 여운)
  - `src/components/GearKnightBattle.tsx` — 사이클 곡선표 사용, `gearCycleBurst`·`CYCLE 1` 시작 배너, 전환 시작 시 `setStageNo`/`setCycle`(B-05), HUD 스트립(CYCLE 칩·단계 4칸·생존/최고·최고 대비 바·도달/최고 도달·돌파 3.2초 알림), 결과 화면 최고 도달
  - `src/components/TitleScreen.tsx` — 버전 표기 `Beta 3.13.1`
  - `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md` — 1-10 배치 기록과 이 항목
- **수정 이유**: 9사이클에서 수치가 모두 상한에 도달한 뒤에도 단순 반복처럼 느껴지지 않게 하고(정체 구간 해소), 4단계 순환을 플레이어가 인지할 수 있게 하며, 장시간 플레이의 재미를 패턴 변형으로 확보하기 위해. 사이클 전환 중 헤더가 이전 단계로 남던 B-05도 함께 해소
- **테스트 결과**:
  - 로컬 `npm run typecheck`·`npx eslint src`(오류 0, 기존 BossBattle 경고 1건)·`vite build` 통과
  - 헤드리스 단위 테스트 17건 통과(`/workspace/tmp-test/gearknight-curve.test.mjs`): 표 상한·단조·13+ 재사용, rotor+slash 동시 금지(1~40사이클×4단계), 회전기어 시 변형 차단, 4단계 구성 회전, 역방향 스윕·정리, 안전 통로 41도(7px 판정), 교차 투척 정면 간격 25px 이상, 검격 2연타 같은 위치 2회+`echo` 표식, 곡선 귀환 편차·복귀, 투척 수 상한 16
  - 라이브(`surerjw.github.io/BBS`, Beta 3.13.1): `CYCLE 1` 배너·사이클 색 테두리·HUD 스트립·결과 화면(생존/도달/최고/최고 도달) 확인, 전환 메시지와 헤더가 같은 시점에 새 단계로 일치(B-05) 확인
  - **미검증**: `CYCLE 2` 이상 전환 연출·변형 패턴의 인게임 회피 가능성·후반 밸런스(원격 QA 브라우저가 키를 누를 수 없어 4회 모두 19~21초에서 종료), 모바일 좁은 화면, 콘솔 로그(원격 브라우저에서 접근 불가)
- **배포 여부**: 배포 완료 — 러닝 48668150770(`7d17d01`)·48670776030(`0ff6e41`) Typecheck ✅ → Build ✅ → Pages Deploy ✅
- **GPT 검수**: `배치 검수 의견` 스레드 — **Beta 3.13.0 조건부 승인, 다음 배치 진행 가능**. 미검증 유지 후 진행 권고, 상한값·구성 회전·변형 진입 시점 승인. P0(검격 2연타 경고 시각 구분)와 HUD(최고 대비 표기·돌파 1회 표시) 지적을 `0ff6e41`에서 반영
- **발생한 문제·남은 것**: 사이클 2~4 실플레이 검증(전환 연출·변형 회피·밸런스), 모바일 좁은 화면 HUD, 불가능 최종 폭주, 탭 전환 일시정지

---

## [2026-12-11] S0~S4 구현·라이브 QA·GPT 검수 (UI Beta 3.12.0)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 커밋 `59c0a43`(S1~S4 게임 코드) · `b010642`(CI typecheck) · `60d1d1e`(표기 보강·버전), UI 표기 `Beta 3.12.0`
- **수정한 기능**: 1차 구현 배치 S0~S4 — CI 타입체크, 모드·실행 타입 정규화, 게임 시간 기반 생존 시간, 최고 기록 localStorage 저장·표시, 전투 기록 테이블과의 분리
- **변경한 파일**:
  - `.github/workflows/deploy.yml` — `Install dependencies` 다음에 `Typecheck`(`npm run typecheck`) 단계 추가 (S0)
  - `src/game/modes.ts` (신규) — `BossId`, `RunMode`(normal/impossible/endless/practice), `PracticeConfig`, `BattleLaunch`, `ModeRules`, `modeRules()`, `RUN_MODE_LABEL`, `toLaunch()`, `toOption()`, `formatDuration()`, `formatReach()`
  - `src/lib/gameClock.ts` (신규) — 프레임 누적 게임 시간(`TICK_MS = 1000/60`), `start/advance/pause/resume/reset`
  - `src/lib/bestRecords.ts` (신규) — 키 `clocktower.records.best.v1`, 봉투·엔트리 스키마, `isBetter()`(survivalMs→cycle→stage), 손상 JSON `.backup` 보존, 상위 `schemaVersion` 읽기 전용, 메모리 폴백, `submitRun`/`markSynced`/`pendingSyncEntries`/`subscribeBestRecords`
  - `src/game/types.ts` — `BossId` 이동
  - `src/App.tsx` — `launch: BattleLaunch` 단일 상태, 직전 난이도 선택 유지
  - `src/components/TitleScreen.tsx` — `BattleLaunch` 전달, 무한모드 값 `'endless'`, 최고 생존 기록 블록(게임 프레임 기준 안내 포함), 보스 카드별 최고 기록, `Beta 3.12.0`
  - `src/components/BossBattle.tsx` / `GearKnightBattle.tsx` — `launch` prop, `difficulty === 'infinite'` 제거, `gameClock` 계측, `visibilitychange` 자동 일시정지 + `paused` 오버레이 + 재개 90프레임 무적, 무한 종료 시 `submitRun`, 일반·불가능만 `saveRecord`, 무한 중도 이탈 2단계 확인, HUD·결과 `formatDuration`/`formatReach`
  - `src/lib/records.ts`, `src/components/BossPortrait.tsx` — `BossId` import 경로 변경(동작 변화 없음)
  - `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md` — 이 항목과 1-9 절
- **수정 이유**: 로드맵 목표 1의 선행 조건(기록 모델·시간 계측·최고 기록)을 먼저 끝내고, 이후 난이도 곡선·연출·Void 작업이 같은 기록 모델을 쓰게 하기 위해. 무한모드 종료가 전투 기록 테이블에 `defeat`로 쌓이던 B-14, 벽시계 측정 B-01, `as Difficulty` 캐스팅 B-07, 표기 불일치 B-06, 난이도 초기화 B-04, 타입 오류가 배포까지 통과하던 B-10을 함께 해소했다
- **테스트 결과**:
  - **로컬** (node 22를 `/workspace/.node`에 내려받아 설치): `npm run typecheck` 통과, `npx eslint src` 오류 0건(경고 1건: 기존 루프 effect 의존성), `npm run build` 성공. 타입 오류를 넣으면 `tsc` exit 2가 되는 것도 확인
  - **단위 테스트**(esbuild로 번들 후 node 실행, 10건 통과): 최초 실행 빈 봉투 / 첫 제출 저장·조회 / 더 짧은 기록 무시(동기화 ID 유지) / 같은 ms에서 cycle→stage 동점 처리 / 보스별 분리 / 손상 JSON `.backup` 보존 후 재시작 / 상위 `schemaVersion` 읽기 전용 / 쓰기 실패 시 메모리 폴백 / 손상 엔트리만 제외 / `markSynced`
  - **라이브 QA** (`https://surerjw.github.io/BBS/`, 원격 Chrome 약 30fps):
    - 기어 나이트 무한: 39초 · 2사이클 2단계에서 사망 → 결과 `생존 39초 · 2사이클 2단계 / 최고 기록 갱신!`, 새로고침 후 유지
    - 크로노 무한: 26초 · 반복 1에서 사망 → 저장·표시 확인. 무한 인트로에 "승리 없이 생존 시간만 겨룹니다" 표기
    - 두 무한 런의 `clock_tower_records` INSERT 요청 0건(타이틀 SELECT 2건뿐) — B-14 해소
    - 일반(크로노·기어): 반격 턴 → `1/4` → `2단계 패턴` 전환 정상. 일반 패배 1건이 `전투 12초`로 저장(게임 시간 기준)
    - 불가능: 1단계 창 9초, 헤더 `1단계 · 불가능` 확인(최종 폭주는 미검증)
    - 연습: `연습모드 · 기어 던지기 기본형` 정상, 기록 저장 없음
    - 무한 진행 중 `타이틀로` 1회 → `기록 없이 나가기`로 바뀌고 안내, 2회째 이탈. 최고 기록은 갱신되지 않음
    - 콘솔 `error`·`unhandledrejection` 0건
    - 기존 전투 기록 8건은 그대로 로드(변경 전후 동일)
- **배포 여부**: `59c0a43` 러닝 [48664238567](https://github.com/surerjw/BBS/actions/runs/48664238567) success(이전 워크플로) → `b010642` 러닝 [48664575401](https://github.com/surerjw/BBS/actions/runs/48664575401) Typecheck·Build·Deploy 전 단계 success → `60d1d1e` 러닝 [48666682287](https://github.com/surerjw/BBS/actions/runs/48666682287) success. 라이브에서 `Beta 3.12.0`·최고 생존 기록 블록·기록 문구 확인
- **GPT 검수**: `chatgpt.com` 새 스레드(제목 `배치 검수 의견`, https://chatgpt.com/c/6b1b2c5a-fa5c-83e8-9eb3-b81fb9b84eed)로 보고·검수
  - 판정: **S0~S4 핵심 기능 통과**(CI 타입 검사·모드 구조·최고 기록·DB 분리·일반·연습·이탈 보호), 시간 계측은 조건부 → 설명 후 **프레임 기준 설계 유지 승인**, 백그라운드 일시정지·불가능 최종 폭주는 **미검증으로 이관**, S5 진행 승인
  - 지적 1: "프레임×1/60은 고정 60Hz일 때만 정확하다, 30·60·20fps에서 벽시계 60초와 비교하라" → 이 게임은 rAF 콜백 1회 = 게임 1프레임이고 시뮬레이션도 같은 프레임으로 돌아 시뮬레이션과 완전히 일치함을 설명. GPT가 판단을 수정해 설계 유지에 동의
  - 지적 2: `39초`가 현실 시간으로 오해되지 않도록 "게임 진행 프레임 기준(60fps 환산)"을 명시하라 → 타이틀 최고 기록 블록에 안내 문구, 무한 HUD에 툴팁 추가(커밋 `60d1d1e`)
  - 지적 3: 손상 JSON·상위 스키마·동률 시 재전송 방지 확인 → 단위 테스트 10건으로 확인
- **발생한 문제·남은 것**:
  - GitHub App 토큰에 `workflows` 권한이 없어 워크플로 파일 변경이 `git push`·Contents API 모두 `403`으로 거부됨 → 사용자 GitHub 웹 세션의 파일 업로드 UI로 `b010642` 커밋(저장소 소유자 권한). 같은 이유로 이후 워크플로 변경도 웹 경로가 필요
  - 원격 브라우저는 탭을 바꿔도 `document.visibilityState`가 `visible`로 남아 `visibilitychange`가 발생하지 않음 → 자동 일시정지·계속하기 오버레이·재개 90프레임 무적은 **미검증**. 대신 10초 백그라운드 동안 게임 시간이 +1초만 증가(벽시계라면 +10초)해 왜곡이 사라진 것은 확인
  - 불가능 최종 폭주(4단계 후 22초)와 모바일 실기기는 이번에 미검증
  - QA 중 일반 모드 패배 1건이 `clock_tower_records`에 추가됨(패배 · 기어 나이트 · 전투 12초). DB 스키마·기존 행은 변경하지 않음
  - 게임 루프가 rAF 프레임 기반이라 저FPS 기기에서는 같은 공격 창이 현실 시간으로 더 길어진다(기록은 동일). 성능 QA 항목으로 남긴다

---

## [2026-12-11] 저장소 이름 변경(BBS) 및 G1-01 설계 확정

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 게임 커밋 `fc32351`, 문서 커밋 `a7e4d88`, UI 표기 `Beta 3.11.1`
- **수정한 기능**: 게임 기능 변경 없음. 저장소 이름 변경에 따른 배포 경로(`base`)·링크 메타 태그 수정과 문서 갱신만 수행
- **변경한 파일**:
  - `vite.config.ts` — `base: '/BBS_chrono/'` → `'/BBS/'`
  - `index.html` — `og:url`, `og:image`, `twitter:image`를 `https://surerjw.github.io/BBS/…` 기준으로 수정
  - `docs/DEVELOPMENT_ROADMAP.md` — 저장소 정보·1-8 이름 변경 이력 추가, 버그 B-12~B-15 추가, G1-01 확정 내용·설계 요약 기재, G1-01~04 상태 정정(G1-02·03·04 `🔄` → `⬜`), 7·8장을 확정·구현 순서로 교체
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 사용자가 `surerjw/BBS_chrono` → `surerjw/BBS` 이름 변경을 승인·요청(“너가 바로 바꿔줘”). GitHub Pages 경로가 저장소 이름을 따르므로 `base`를 바꾸지 않으면 새 주소에서 스크립트·이미지가 404가 된다
- **저장소 이름 변경**: `gh repo rename`·`PATCH repos/surerjw/BBS_chrono` 모두 `403 Resource not accessible by integration`(GitHub App 토큰에 저장소 설정 변경 권한 없음) → 브라우저의 사용자 GitHub 세션(Settings → General → Rename)으로 `BBS` 변경. `gh repo view surerjw/BBS` → name `BBS`, `gh api repos/surerjw/BBS_chrono` → `surerjw/BBS`(옛 주소 리다이렉트), Pages `html_url` = `https://surerjw.github.io/BBS/`
- **로컬 반영**: `git remote set-url origin https://github.com/surerjw/BBS.git`, `git fetch`·`git pull --ff-only` → Already up to date, 작업 트리 깨끗함
- **테스트 결과**: 푸시 후 자동 배포와 라이브 확인 결과를 이 항목에 이어서 기록한다(아래 ‘배포 확인’)
- **배포 여부**: 아래 ‘배포 확인’ 참조
- **발생한 문제·남은 것**:
  - GitHub App 토큰으로는 저장소 설정(이름) 변경이 불가능해 브라우저 사용자 세션이 필요했다(권한 사실 기록)
  - 저장소 About의 Website 링크는 아직 `bbs-chrono.vercel.app`(Vercel). 이번 요청 범위가 아니어서 바꾸지 않았다
  - G1-02·G1-03·G1-04는 코드 확인 결과 G1 작업으로 추진한 부분이 없어 상태를 `⬜`로 정정했다(기존 동작은 G1 이전 구현)

### 배포 확인

- **푸시**: `a7e4d88..1f23adf` → `main`
- **자동 배포**: `Deploy to GitHub Pages` 러닝 [48662440362](https://github.com/surerjw/BBS/actions/runs/48662440362) **success** (2026-12-11 07:26:52~07:27:25 KST, build 단계 16초). Pages deployment id `8456013871`, sha `1f23adf`, environment `github-pages`
- **라이브 확인** (`https://surerjw.github.io/BBS/`, 2026-12-11 07:28 KST):
  - 응답 200. `index.html`이 `/BBS/assets/index-Dj8gqU62.js`·`/BBS/assets/index-DFZQcDo7.css`를 참조하고 둘 다 200, `favicon.svg`·`og-image.png`·`audio/title.mp3` 모두 200, `link[rel=icon]` = `https://surerjw.github.io/BBS/favicon.svg`
  - OG 메타: `og:url` = `https://surerjw.github.io/BBS/`, `og:image`·`twitter:image` = `https://surerjw.github.io/BBS/og-image.png?v=2`
  - 화면: 타이틀·`Beta 3.11.1`, 보스 변경(크로노·기어 나이트 카드 + 추가 보스 2슬롯), 난이도 5종·패턴 연습, 최근 전투 기록 8건(Supabase) 정상 표시
  - 기어 나이트 무한 진입: 인트로 문구·`사이클 1 · 1단계`·`생존 Ns`·`회피 중... Ns` 정상, 캔버스 렌더(보스·던진 기어·하트) 확인
  - 크로노 보통 진입: 1단계 탄막 → 반격 턴(`공격!`) → 공격 후 `2단계 패턴` 전환까지 정상
  - 런타임 오류: `error`·`unhandledrejection` 리스너 기준 0건(위 플레이 구간), 페이지가 띄운 자원 4건 모두 200
- **깨진 링크**: 옛 Pages 주소 `https://surerjw.github.io/BBS_chrono/`는 404(저장소 주소 `github.com/surerjw/BBS_chrono`는 301로 새 이름 리다이렉트). 이전에 공유한 링크·미리보기 카드는 새 주소로 바꿔야 한다
- **미확인**: 모바일 실기기(이 환경 불가), 실제 소리 재생(자동재생 정책), 옛 주소 리다이렉트 제공(Pages는 불가 — 필요하면 별도 저장소 필요)

---

## [2026-12-11] 1단계 현황 조사 및 개발 문서 신설

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 배포 커밋 `fc32351`("Make CLOCK TOWER link preview art and copy boss-agnostic"), UI 표기 `Beta 3.11.1`, OG 이미지 커밋 `df1e907`
- **수정한 기능**: 게임 기능 변경 없음. 개발·QA 관리 문서 신설만 수행(코드·DB 변경 없음)
- **변경한 파일**:
  - `docs/DEVELOPMENT_ROADMAP.md` (신규) — 목표 1·2·3 세부 작업 29개(G1-01~11, V2-01~10, N3-01~08), 선행 관계, 테스트 항목, 현재 상태, 진행 순서
  - `docs/CHANGELOG.md` (신규) — 이 문서
- **수정 이유**: 통합 개발·운영 지침 4항 "진행표 작성은 개발을 시작하기 전에 가장 먼저 해야 할 일" 및 11항 첫 번째 작업 지시(현황 조사 후 진행표·변경 기록 작성) 이행
- **테스트 결과**:
  - 코드·DB 변경이 없어 빌드 산출물 변화 없음. 이 환경에는 node/npm이 없어 `npm run build`·`typecheck`·`lint`를 로컬 실행하지 못했고, CI(Actions) 성공 기록(`fc32351`, 러닝 48572141855)으로 기준선 빌드를 확인했다.
  - 배포본 직접 확인: `https://surerjw.github.io/BBS_chrono/` 접속 정상, 타이틀 `Beta 3.11.1`, 최근 전투 기록 8건 로드, 보스 선택·무한모드 진입 정상
  - 실플레이 테스트(기어 나이트 무한모드, PC 키보드): 3회 시도 모두 45초/30초/24초에 사망(사이클 1). 사이클 2 이상 및 장시간 생존은 미검증
  - 조이스틱 표시를 "항상"으로 두고 포인터 입력으로 이동 반영 확인(플레이어 x 240→216). 실제 모바일 뷰포트·실기기 검증은 미수행
- **배포 여부**: 이번 커밋(docs 2개 파일)만 푸시 → GitHub Actions `Deploy to GitHub Pages` 자동 실행. 게임 산출물에는 영향 없음
- **발생한 문제(이번 단계에서 확인된 기존 결함)**:
  - B-01: 생존 시간이 벽시계(`Date.now`) 기준이라 프레임레이트·백그라운드 전환에 따라 기록이 왜곡됨. 실측 환경 31fps, 탭 백그라운드 13초 동안 생존 0→16초 · 공격 타이머 8→7초
  - B-02: 무한모드 생존 초가 일반 전투 시간과 같은 `전투 N초` 라벨로 같은 목록에 표시됨
  - B-03: 최고 기록 저장·표시 기능 없음
  - B-04: 무한모드에서 타이틀 복귀 시 난이도가 '보통'으로 초기화됨
  - B-05: 헤더 단계 표시가 전환 연출(0.9초) 동안 이전 단계로 남음
  - B-06: 생존 시간 표시(내림)와 패배 메시지(반올림) 불일치
  - B-07: `Difficulty` 타입에 `infinite` 미포함, `as Difficulty` 캐스팅으로 우회
  - B-08: 기록 insert RLS가 결과 값만 검사해 익명 임의 기록 삽입 가능
  - B-09: `boss_id` CHECK 제약이 2보스로 고정되어 Void 추가 시 마이그레이션 필요
  - B-10: 로컬 빌드/타입체크 불가 환경, CI는 `vite build`만 수행
  - B-11: 무한모드에 승리 개념 없음(크로노 무한모드와 규칙 불일치)
  - 참고: 위 조사 과정의 플레이 테스트로 `clock_tower_records`에 기어 나이트 패배 기록 4행(45초·30초·24초·30초)이 생성되었다. 데이터 보호 지침에 따라 삭제하지 않았다.

---

## 기준선 이력 (참고, 저장소 커밋 기준)

| 커밋 | 내용 |
| --- | --- |
| `60d1d1e` | 최고 기록 표기에 "게임 진행 프레임 기준(60fps 환산)" 안내, UI `Beta 3.12.0` (현재 배포 기준) |
| `b010642` | 배포 워크플로에 `npm run typecheck` 단계 추가 (GitHub 웹 커밋) |
| `59c0a43` | S1~S4 — 모드/난이도 분리, 게임 프레임 시간 계측·일시정지, 최고 기록 localStorage, 기록 저장 경로 분리 |
| `1f23adf` | 저장소 `BBS` 전환 반영(`base` `/BBS/`, OG URL)·로드맵 상태 정정 |
| `a7e4d88` | 1단계 현황 조사·로드맵·체인지로그 문서 신설 (게임 코드 변경 없음) |
| `fc32351` | CLOCK TOWER 링크 미리보기 아트·문구를 보스 비종속으로 정리 (현재 배포 기준) |
| `df1e907` | 링크 미리보기 아트, 시계 태엽 파비콘, OG 메타 태그 추가 |
| `edb5802` | 기어 나이트 탄환·회전자·검격 다듬기 |
| `128c9c7` | 기어 나이트 대검 가독성 개선 |
| `d3bc62a` | 짧은 화면에서 설정 버튼 유지 |
| `4e16dd6` | QA 폭주 훅 제거 |
| `f1f6655` | 크로노 폭주 경고 링 제거(화면 내 유지) |
| `2c1612e`, `3d544e7`, `984410b` | 보스 실루엣·크로노 망토·무기 다듬기 |
| `f65edc7` | 설정 모달, BGM, 크로노 연출, 보스 아트 갱신 |

---

## [2026-12-11] 보이드 보스 추가 (UI Beta 4.0.0)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 세 번째 보스 「공허의 지배자 보이드」 추가 — 중력·공간 조작 전투
- **버전**: `Beta 3.13.1` → **`Beta 4.0.0`** (신규 보스 = MAJOR, 2026-12-11 확정한 3자리 버전 규칙 적용)
- **변경한 파일**:
  - `src/game/voidBoss.ts` (신규) — 특이점 중력장(프레임당 변위, 최대 1.2px/f, 최소 거리 48px), 4패턴(특이점 붕괴·중력 반전·궤도 탄막·공간 압축), 1~4단계 구성, 22초 폭주 5구간, 1~12 무한 곡선표 + 13사이클 이후 조합 회전
  - `src/game/voidRender.ts` (신규) — 별·방사 격자 아레나, 강착 원반·렌즈 아크 코어, 중력장 등심선, 예고 링/갈매기, 안전 영역 마스크, 탄환 아트
  - `src/components/VoidBattle.tsx` (신규) — 일반·불가능·무한·연습 모드, 반격 창, 일시정지, 생존 기록
  - `src/components/BossPortrait.tsx`, `TitleScreen.tsx`, `PatchNotesModal.tsx` — 보이드 초상·카드·연습·패치노트·버전 표기
  - `src/App.tsx` — 보이드 화면 라우팅과 전용 BGM 전환
  - `src/game/sound.ts` — 보이드 효과음 9종(`voidPull`·`voidCollapseWarn`·`voidCollapseBlast`·`voidFlip`·`voidOrbit`·`voidCompress`·`voidPhase`·`voidCycle`·`voidRampage`)과 BGM 트랙
  - `public/audio/void.mp3` (신규, 89초)
  - `src/game/types.ts`, `src/game/modes.ts`, `src/lib/bestRecords.ts`, `src/lib/records.ts` — `BossId`에 `void`, 연습 패턴 타입, 기록 상한 36, `VOID_DB_ENABLED` 가드
  - `docs/DB_MIGRATION_PLAN.md`, `supabase/migrations/20261211090000_allow_void_boss_id.sql` (신규) — DB 제약 확장 계획서·실행 SQL(**승인 대기**)
- **수정 이유**: 로드맵 목표 2(Void 보스 모든 모드 완성) 1차 작업. 크로노(시간)·기어 나이트(기계)와 겹치지 않는 "전투 공간의 규칙을 바꾸는" 보스
- **설계 확정(GPT 협의)**: 중력은 입력 이동에 더하는 별도 변위로만 작용(속도 누적 없음) → 어떤 상황에서도 입력으로 이탈 가능. 압축은 수축 3.2초·유예 0.9초·확장 1.2초, 판정은 플레이어 중심점. 무한은 13사이클 이후 수치 상한 + 조합 회전. 폭주는 5구간으로 나눠 예고가 겹치지 않게 구성
- **테스트 결과**:
  - 로컬 `npm run typecheck`·`npx eslint src`(오류 0, 기존 `BossBattle.tsx` 경고 1건 유지)·`vite build` 통과
  - 헤드리스 엔진 테스트 93건 통과(중력 상한·통로 유지·궤도 발사·압축 유예·무한 표·폭주 시간표·2000프레임 안정성)
  - 라이브 `https://surerjw.github.io/BBS/` Beta 4.0.0: 보통 1판(1→2단계 전환·중력 작동·로컬 기록 생성), 무한 1판(CYCLE 1 배너·HUD·최고 기록 저장), 연습(공간 압축) 렌더 확인, DB `void` 행 0건(가드)
  - 미검증: 4단계·불가능 폭주 실플레이, 2사이클 이상 무한, 모바일 실기기, 실기기 사운드
- **배포 여부**: 완료 — GitHub Actions Typecheck → Build → Pages Deploy success, 라이브 버전 `Beta 4.0.0`
- **DB**: 스키마·데이터 변경 없음. `clock_tower_records` 134건 유지. Void 기록은 승인 전까지 로컬 저장만(`VOID_DB_ENABLED=false`), 계획서 승인 후 마이그레이션·전환

## [2026-12-11] 목표 3 준비 — 닉네임 규칙·인증 준비 모듈·DB 계획서 (버전 표기 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 목표 3(닉네임 설정 및 로그인)의 1차 준비 — 인증 설계 확정, 승인용 DB 계획서, DB 비의존 닉네임 규칙·검증, 설정 창의 닉네임 미리보기
- **버전**: **이 커밋에서는 변경 없음(`Beta 4.0.0` 유지)** — 같은 시각에 궤도 탄막 코어 이동 수정 배치가 진행 중이어서 버전 표기·패치노트는 그 배치에 맡겼다. 바로 다음 커밋 `aa9ee10`(궤도 코어 1프레임 1회 이동)이 `Beta 4.0.1`로 표기했다. 이번 커밋은 게임 규칙·콘텐츠·기존 흐름을 바꾸지 않는다
- **변경한 파일**:
  - `src/lib/nickname.ts` (신규) — 2~16자, 한글·영문·숫자만, 앞뒤 공백 제거, NFKC 정규화, 대소문자 무시 비교키, 금칙어(서버 `is_reserved_nickname`과 같은 목록), 오류 문구
  - `src/lib/auth.ts` (신규) — 익명 로그인·프로필·닉네임 저장·최고 기록 동기화 준비 모듈. `AUTH_ENABLED=false`, `BEST_SYNC_ENABLED=false`라 **현재 네트워크 호출 0건**
  - `src/components/NicknamePreviewModal.tsx` (신규) — 닉네임 입력·실시간 검증·정규화 결과 미리보기. 서버 저장 없이 이 브라우저에만 임시 저장
  - `src/components/SettingsModal.tsx` — 「계정」 항목과 닉네임 미리보기 진입 버튼 추가
  - `tests/nickname.test.ts` (신규), `package.json`, `.gitignore` — `npm run test:nickname` 단위 테스트(esbuild 번들 + node 실행, `.tmp-test` 무시)
  - `docs/DB_MIGRATION_PLAN_AUTH.md` (신규) — 목표 3 승인용 DB 계획서(개정 4판). GPT 검토 1~3차 P0 14건 반영
  - `docs/DEVELOPMENT_ROADMAP.md` — 4-1 기록, N3-01~03 상태, 코드 구조, 다음 착수 작업
- **수정 이유**: 목표 3의 인증 방식을 먼저 확정하고, DB 승인 전에 안전하게 준비할 수 있는 클라이언트 부분(규칙·검증·UI)을 먼저 갖추기 위해. 실제 DB 스키마·데이터는 승인 전이라 **한 건도 변경하지 않았다**
- **설계 확정(GPT 협의, 스레드 “인증 연동 설계 확정”)**:
  - Supabase 익명 로그인(`signInAnonymously`) + `profiles` 테이블. 게임은 로그인 없이 바로 시작하고, 닉네임은 인증이 아니라 프로필 정보
  - 익명 세션은 브라우저에 묶이므로 PC·휴대폰은 서로 다른 계정 → 기기 간 공유는 이메일 계정 연결(후속 N3-04), 자동 병합은 N3-05
  - 닉네임: 2~16자·한글/영문/숫자, 대소문자 무시(`lower(normalize(NFKC))` UNIQUE), 금칙어는 서버 CHECK로도 검증
  - 기존 134건은 `user_id NULL` 레거시로 보존하고 “공용”으로 표시. 개인 기록은 본인만 조회
  - 로컬 최고 기록은 기존 `syncId`·`synced` 구조 그대로 업로드, 서버 비교는 로컬 `isBetter()`와 같은 순서(생존=길수록, 클리어타임=짧을수록, 동률은 cycle→stage / hpLeft)
- **DB 계획서 요약**(`docs/DB_MIGRATION_PLAN_AUTH.md`, 승인 대기): 3단계 승인(대시보드 익명 로그인 / A단계 구조·정책 / B단계 open INSERT 제거), `profiles`·`clock_tower_best_records`·`clock_tower_best_sync_receipts`·`public_profiles` 뷰, `submit_best_record()` RPC(advisory lock·sync_id 멱등·입력 검증), RESTRICTIVE INSERT 보호 정책, 134행 지문 백업·잠금 기반 롤백·리허설·검증 7항목
- **테스트 결과**:
  - `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건 유지), `npm run build` 통과
  - `npm run test:nickname` **76건 통과** — 길이 경계(1·2·16·17자), 공백·특수문자·이모지 거부, 전각/호환 문자 NFKC, 자모 합성, 대소문자 무시 키, 금칙어 완전 일치(`피클맛`은 허용), 빈 값·입력 중 안내
  - 미검증: 설정 창 닉네임 미리보기의 모바일 화면 배치, 익명 로그인·서버 저장·최고 기록 동기화(기능이 꺼져 있어 실제 동작 없음)
- **배포 여부**: 완료 — GitHub Actions `48680330451`(커밋 `8d9f81c`) Typecheck → Build → Pages Deploy success
  - 라이브 `https://surerjw.github.io/BBS/`에서 확인: 설정 → 「계정」 항목 표시, 닉네임 미리보기 열기, `크로노기사`(형식 통과·미리보기·길이 5자), `피클`(금칙어 거부·버튼 비활성), `시간지기` 임시 저장 후 **새로고침해도 유지**
  - 타이틀 화면·최근 전투 기록 8건·보이드/무한 최고 기록 표시 정상(기존 흐름 유지 확인). 전투 1판 실플레이는 이번 배포에서 하지 않음
- **DB**: **스키마·데이터 변경 0건.** `clock_tower_records` 134건 유지, `user_id` 컬럼 없음, `VOID_DB_ENABLED=false` 유지, 익명 로그인 미활성. 계획서 승인 전에는 어떤 SQL도 실행하지 않는다
- **발생한 문제·남은 것**: 같은 날 실플레이에서 “Void 궤도 탄막 중심점이 벽에 튕기며 이동하는 속도가 비정상적으로 빠르다”는 피드백이 있어 다음 작업 후보로 로드맵 7장에 기록했다(이번 커밋에서 수정하지 않음)



## [2026-12-11] Pickle 미완료 업무 통합 문서 추가

- `docs/PICKLE_MASTER_TASKS.md`를 신설해 현재까지 확정된 Pickle의 미완료 개발·QA·업적·Chrono 사이클·인증 준비·DB 백업/승인 경계를 한곳에 정리했다.
- `docs/GPT_TO_PICKLE.md`에 `CMD-20261211-009`를 추가해 통합 목록 확인 및 외부 JSON 백업 파일 업로드 후 실제 재읽기/무결성 검증을 요청했다.
- 기존 CMD 상태와 DB 승인 상태는 변경하지 않았다. 외부 JSON 파일은 아직 수령·검증되지 않은 것으로 기록한다.
- 문서 전용 변경이며 앱 코드·버전·DB·기능 플래그·배포 산출물 변경은 없다.


## [2026-12-11] Chrono·Gear Knight 전투 연출 개선 업무 추가

- Chrono 탄환 일러스트, Gear Knight 기본 검격의 칼 베기 연출, 강화 검격(2연)의 1차 칼 베기·2차 톱니 추격 연출을 Pickle 업무에 추가했다.
- 충돌 판정·hitbox·공격 타이밍·범위·피해량은 변경하지 않는 시각 연출 전용 작업으로 명시했다.
- `CMD-20261211-010`을 업무 전달함에 등록했다. 코드 변경·빌드·실플레이·배포는 수행하지 않았다.


## [2026-12-11] Gear Knight 검격 연출 요구사항 명확화

- 사용자 재확인에 따라 `CMD-20261211-010`의 검격 연출을 구체화했다. 칼 오브젝트를 새로 만드는 것이 아니라 칼로 베어내는 동작이 보이는 참격 궤적/잔상 연출이 필요하다.
- 강화 검격 2연의 두 번째 공격에서 뒤따르는 톱니는 눕힌 자세가 아닌 세운 자세로 표현해야 한다.
- 충돌 판정·hitbox·공격 시간표·공격 범위·톱니 위치/속도·피해량은 그대로 유지한다. 문서 전용 변경이며 앱 코드·버전·DB·배포 변경은 없다.


## [2026-12-11] 3종 보스 전투 타이머 수명주기 QA 추가

- Chrono·Gear Knight·Void의 전환 중 탭 비활성화 및 타이틀 이탈 시 예약 타이머/콜백이 남을 수 있는지 정적 검토했다.
- pauseIfPlaying의 transition 누락과 전환/반격/돌파 알림 setTimeout cleanup 여부를 재현 검증 대상으로 정리했다.
- docs/BATTLE_TIMER_LIFECYCLE_QA.md와 CMD-20261211-011(P1)을 추가하고 통합 업무 목록 및 로드맵에 반영했다.
- 정적 위험 가설이며 확정 버그가 아니다. 앱 코드·버전·DB·기능 플래그·배포 변경은 없다.


## [2026-12-11] Gear Knight 완료 게이트 및 Void 작업 순서 확정

- 사용자 요청에 따라 개발 우선순위를 **Gear Knight 충분한 완성 → 완료 판정 → Void 본격 수정/QA** 순서로 명확히 했다.
- 변경한 문서: docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md 14장, docs/PICKLE_MASTER_TASKS.md 13장, docs/DEVELOPMENT_ROADMAP.md 1-12.
- 완료 게이트에는 일반·불가능·최종 폭주, 무한 사이클 2~12 및 13+ 상한, 후반 투사체 누적·검격 중첩, 충돌 경계·회전기어 통로, 전환 타이머, PC/모바일 실기기, CMD-010 시각 연출 불변 검증, 수정 후 회귀·배포 확인을 포함했다.
- 기존 Void 업무 지시와 QA 매트릭스는 삭제·취소하지 않고 Gear Knight 완료까지 대기시킨다.
- 테스트/배포: 문서만 수정. 앱 코드·버전·DB·기능 플래그·배포 변경 없음. 실제 플레이 및 실기기 QA 미수행.
- 상태: 완료 게이트 문서화 / Pickle 실증 검증 대기.


## [2026-12-11] Gear Knight chain 탄환 수명·누적 QA 보강

- CMD-006에 후반 chain 탄환의 수명, 150프레임 재시작, 공격 창 내부 복수 묶음 잔류 측정 항목을 추가했다.
- 후반 chain 한 묶음은 최대 35발이며 일반 투척 SOFT_CAP=16 경로를 우회한다. 실제 동시 잔류량과 회피 가능성은 런타임 검증 전까지 미확정으로 둔다.
- 단계 전환 시 `createGearKnightState()`로 초기화되는 점을 확인해 단계 내부 누적과 단계 간 잔류를 구분했다.
- 변경 범위: 문서만. 게임 코드·밸런스·버전·DB·배포 변경 없음. CMD-006 상태 유지.


## [2026-12-11] Gear Knight chain 재시작·잔류 계측 보강

- CMD-006에 후반 chain의 실제 설정과 검증 방법을 추가했다: 기어 5개 × 7발 = 최대 35발/묶음, 630프레임 공격 창, 150프레임 재시작 검사.
- 조건 충족 시 최초 포함 최대 5묶음·175발 생성 가능성은 정적 상한 추정이며, 실제 동시 잔류량은 아니다. gearDifficulty, chain 시작 tick, thrown 최대 길이, 화면 내/밖 잔류량을 실측한다.
- 비활성 chainGear 배열 잔류도 별도 계측 대상으로 추가했다. 성능 결함으로 단정하지 않으며 실제 측정 후 개선 여부를 결정한다.
- 문서 변경만 수행. 앱 코드·버전·DB·기능 플래그·배포 변경 없음. 실제 플레이/실기기 QA 미수행.


## [2026-12-11] Gear Knight 12사이클 무피격 완주 검증 기준 추가

- Gear Knight 무한모드에서 사이클 1-1부터 12-4 종료 후 13-1 진입까지 HP 손실 0인 완주 가능성을 CMD-006 및 완료 게이트에 추가했다.
- 성공 증거와 실패 시 강제 피격/경로 선택 실패를 구분하는 기록 항목을 명시했다. 실패 횟수만으로 불가능 판정하지 않는다.
- 문서 변경만 수행. 코드·버전·DB·배포 변경 없음. 실제 플레이 검증은 미수행.



## [2026-12-11] Gear Knight chain 생성량 추정 및 전환 수명주기 정정

- 기존 175발 정적 추정은 600프레임 재시작 묶음의 발사 대기 시간을 고려하지 않아 147발(4개 완전 묶음×35발 + 마지막 부분 묶음 7발)로 정정했다. 실행 로그로 확인된 값이 아닌 정적 상한 추정으로 명시했다.
- 단계 전환 시 createGearKnightState() 호출로 이전 공격 구조물이 초기화되는 점을 확인했다.
- 전환 중 requestExit() 분기와 미보관 timeout 수명주기를 CMD-003/CMD-011의 QA 항목에 구체화했다.
- 문서만 변경. 게임 코드·버전·DB·배포 변경 및 실제 플레이 검증 없음.



## [2026-12-11] Gear Knight 후반 복합 패턴 QA 범위 보강

- 사이클 10~12의 2·3단계 throw+slash+chain 조합과 최대 12개 검격 일정 가능성을 정적으로 확인했다.
- rotor+slash는 fairSequence()에서 차단되지만 chain+slash+throw는 허용됨을 확인하고, 해당 조합의 예고·회피 공간·모바일 조작 검증을 CMD-006에 추가했다.
- 문서만 변경. 코드·앱 버전·DB·배포 변경 및 실제 플레이 검증 없음.



## [2026-12-11] Gear Knight 강화 검격 재시작 시간 기준 문제 발견

- 강화 검격 2차 묶음이 전역 segmentTick 기준으로 시작되고 재시작 시 플래그만 초기화되어, 150f 이후 재시작에서 두 묶음이 같은 프레임에 생성될 수 있는 정적 문제를 확인했다.
- 사이클 10~12 공격 창 누적 생성량 36개 객체 가능성(조건부 정적 추정)을 기록하고 CMD-006에 재현·수정·회귀 테스트를 추가했다.
- 문서만 변경. 게임 코드·버전·DB·배포 변경 및 실제 플레이 검증 없음.

 
## [2026-12-11] Void 무한모드 수치 곡선 정적 검토 및 작업 순서 변경

- 수정 날짜: 2026-12-11 (KST)
- 변경 내용: 사용자의 명시적 결정에 따라 Gear Knight의 미완료 실플레이 QA는 보존하고 Void 정적 검토를 선행한다.
- 정적 발견: 무한모드 흡인 강도는 불가능 기본값과 곱한 뒤 1.2 상한에 걸려 1사이클부터 포화된다. 공간 압축 깊이도 불가능 기본값과 무한모드 표 값을 더해 0.6 상한에 걸려 처음부터 포화되는 계산이다.
- 변경 파일: `docs/GPT_TO_PICKLE.md`, `docs/VOID_QA_MATRIX.md`, `docs/PICKLE_MASTER_TASKS.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`.
- Pickle 후속 업무: CMD-20261211-012. 설계 의도 확인, 실제 적용값 계측, 수치 공식 제안, 사용자 확인, 수정 후 회귀·실플레이 검증.
- 테스트 결과: GitHub 소스 정적 분석과 수치 계산만 수행. typecheck/test/build/실플레이/배포 미수행.
- 배포 여부: 문서 전용 변경. 앱 코드·버전·DB·기능 플래그 변경 없음.

 
## [2026-12-11] Void DB 백업 CSV 독립 대조 검증

- 사용자 업로드 `clock_tower_records_rows.csv` 139행을 직접 읽어 컬럼·필수값·중복·기본 데이터 범위를 검사했다.
- Supabase 내부 스냅숏 139행과 canonical MD5 `16595083dafdbd4408a11c40024a73d3`가 정확히 일치해 전체 필드 데이터 일치를 확인했다.
- 현재 원본 146행 중 스냅숏 139행 누락/변경 없음, 스냅숏 이후 신규 기록 7행 확인 및 보존.
- 변경 파일: `docs/DB_MIGRATION_PLAN.md`, `docs/GPT_TO_PICKLE.md`, `docs/PICKLE_MASTER_TASKS.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`.
- DB는 read-only 조회만 수행. DB 변경·COMMIT·RLS/권한·기능 플래그 변경 없음. 앱 버전/배포 변경 없음.

 
## [2026-12-11] Void 무한모드 전체 탄환 상한 정적 검토

- `voidCycleRow()` 주석에 명시된 90발 상한이 `pushBullet()`/ `stepBullets()`에 구현되어 있지 않은 점을 확인했다.
- 사이클 12 4단계에서 궤도탄만 104발이 겹칠 수 있다는 조건부 정적 추정을 계산했다. 실제 런타임 최대치가 아니며 Pickle 계측 대기다.
- CMD-20261211-012와 `docs/VOID_QA_MATRIX.md` 14장에 실측·성능·안전한 제거 정책 확인을 추가했다.
- 문서 전용 변경. 게임 코드·버전·DB·배포 변경 없음.

 
#### 계산 정정 — 무한 12사이클 4단계 궤도 파동 간격 (2026-12-11)
- 앞서 기록한 162f는 `mods.cadenceScale=0.85`만 반영해 `voidBase('impossible').cadenceScale=0.84`를 누락한 계산이었다.
- 실제 `cadenceMul()`은 기본 0.84 × 사이클 배율 0.85 = 0.714이고, 궤도 재발동 간격은 round(190×0.714)=136f다.
- 생성 시점은 조건부로 0/136/272/408/544f다. life 520f이므로 408f 시점에는 네 묶음이 모두 살아 있어 4×26=104발이 겹친다. 544f에는 0f 묶음이 만료되어 136/272/408/544f의 네 묶음이 남아 다시 104발이 될 수 있다.
- 따라서 **104발 조건부 정적 하한 추정은 유지**하되, 기존 162f 및 0/162/324/486f 시점 표기는 잘못된 계산으로 정정한다. 런타임 실측은 여전히 Pickle 담당이다.

 
#### 추가 최악 조건 — 불가능 최종 폭주 궤도 폭풍
- 폭주 2구간은 360f이며 `patterns=['orbit']`, `mods.bulletBonus=10`, `mods.cadenceScale=0.6`이다.
- 불가능 기본 bulletBonus 10을 더하면 한 파동 생성 요청은 12+20=32발이며 `startOrbitWave()`의 단일 파동 cap 28로 28발 생성된다.
- 실제 재발동 간격은 기본 cadence 0.84 × 폭주 mods 0.6을 반영해 round(190×0.504)=96f다. 360f 구간 안에서 0/96/192/288f에 네 파동이 생길 수 있고, 탄환 life 520f이므로 구간 종료 전 네 묶음이 모두 살아 있어 4×28=112발이 겹칠 수 있다.
- 따라서 90발 주석 상한을 넘는 조건부 정적 사례는 endless 12사이클 4단계의 궤도탄 104발뿐 아니라 impossible 폭주 2구간의 궤도탄 112발도 있다. 둘 다 실제 관측값은 아니며 Pickle 실측 대상이다.

 
## [2026-12-11] Void 특이점 붕괴 안전 통로 각도 불일치 발견

- 탄환 제외 반각 ±15°와 파란 예고 표시 ±16°가 달라, easy 18발/hard 24발의 15° 경계 탄환이 표시된 안전 통로 안에 생성될 수 있는 정적 문제를 확인했다.
- CMD-20261211-013 및 `docs/VOID_QA_MATRIX.md` 15장에 Pickle 재현·수정·회귀 항목을 추가했다.
- 문서 전용 변경. 게임 코드·버전·DB·배포 변경 없음.


## [2026-12-11] Void DB boss_id 제약 확장 적용

- 사용자 승인 후 Supabase migration `allow_void_boss_records_preserve_live_rows` 적용.
- 기존 백업 139행과 스냅숏 이후 추가된 운영 기록 7행을 모두 보존한 채 CHECK 제약에 `void`를 추가했다.
- 적용 후 read-only 검증: 운영 146행(chrono 82 / gearknight 64 / void 0), 백업 누락 0, 값 변경 0, 제약 `convalidated=true`.
- Void 기록 INSERT 및 `VOID_DB_ENABLED=true` 전환·앱 배포는 아직 하지 않았다. 앱 기능 플래그는 false 유지.


## [2026-12-11] Void DB 저장 기능 활성화

- `VOID_DB_ENABLED`를 true로 전환해 Void 일반/불가능 승리 및 비연습 패배 기록의 DB 저장 호출을 활성화했다.
- GitHub Actions run 368에서 Typecheck, Build, GitHub Pages Deploy 모두 성공.
- 연습 모드 미저장 및 무한모드 로컬 기록 정책은 유지했다.
- 운영 DB에 QA용 임의 행을 넣지 않았으며, 실플레이 기반 저장 검증은 Pickle의 CMD-20261211-014로 남겼다.


## [2026-12-11] Void Beta 4.2.3 후보 C 검수 및 폭주 3구간 후속 결정

- Beta 4.2.3 후보 C 구현·검증·배포 보고 확인: 게임 커밋 `e1bd8e6`, Actions run `48755060530` 성공, 라이브 타이틀·패치노트 확인.
- 보고된 검증: 전체 996건 테스트 통과(Void 423건), typecheck/build 성공, eslint 오류 0(기존 경고 1). 연습 모드 라이브 캔버스 계측에서 확장 72f·휴지 36f 확인.
- 미검증: 무한 9~12사이클 실플레이 체감, 실제 모바일, 콘솔 로그.
- 다음 작업 결정: 폭주 3구간 duration을 360f→384f로 늘리는 A안 채택. 총 폭주 길이는 1,320f(22초)→1,344f(22.4초). 수축 192f + 유지 120f + 확장 72f를 구간 안에서 완결해 구간 경계의 48px `halfW` 점프를 제거한다.
- 이 결정은 구현 지시이며 아직 코드 변경·버전 증가·배포가 아니다. 구현 후 폭주 5구간 타임라인, 경계별 `halfW` 변화 ≤2.5px, Void 회귀·typecheck·eslint·build·Actions 및 라이브 확인이 필요하다.
- DB·인증·저장 구조 변경 없음. F-4 압축 예고는 별도 이슈로 유지.

## [2026-12-11] Void Beta 4.2.4 검수 및 F-4 후속 결정

- Beta 4.2.4 보고 기준: 커밋 d6999bf, Actions run 48757038519 성공, 라이브 Beta 4.2.4 확인.
- 보고된 검증: 전체 1,026건 통과(Void 453), typecheck/build 성공, eslint 오류 0(기존 경고 1). 헤드리스 및 렌더 프록시 실측에서 폭주 3구간 확장 완결·경계 점프 0px 확인.
- 라이브 실플레이 폭주 구간 캡처, 실플레이 체감, 모바일 시인성, 콘솔 오류는 미검증.
- 다음 작업 결정: F-4 압축 예고 30f 추가. 폭주 3구간은 384f에서 **414f**로 조정(예고 30 + 수축 192 + 유지 120 + 확장 72), 총 폭주 1,344f(22.4초)에서 **1,374f(22.9초)**로 변경한다.
- 예고 중 안전 영역은 줄어들지 않고, 예고 종료 후 수축을 시작해야 한다. 압축 깊이·판정·피해·탄환 및 다른 구간 구성은 불변. 420f로 되돌리지 않는다.
- 폭주 HUD 카운트다운은 예고 포함 총시간인지 공격시간인지 의미를 분리해 표시하도록 검토한다.
- 이 항목은 구현 지시이며 아직 코드 변경·버전 증가·배포가 아니다. 세부 QA는 VOID_QA_MATRIX.md 26장.


## [2026-12-11] Void Beta 4.2.5 검수 및 다음 작업 결정

- Beta 4.2.5 구현·검증·배포 보고 검수 통과. 예고 30f와 폭주 3구간 414f(폭주 총 1,374f/22.9초), 라이브 연습 모드 예고 화면을 확인했다. 폭주 3구간 실플레이는 미검증으로 유지한다.
- 재발동 주기 **A안 확정: 450f(7.5초)**. 예고 30 + 수축 192 + 유지 120 + 확장 72 + 휴지 36 = 450f. 휴지를 6f로 줄여 420f를 유지하는 B안은 채택하지 않는다. 압축 빈도 약 6.7% 감소는 의도된 완화이며 쉬움 525f는 불변.
- 다음 작업은 게임 코드와 분리된 **자동 회피·계측 하네스**. 불가능 4단계와 폭주 전체를 우선 검증하고, 실제 엔진/전투 루프·플레이어 이동·탄환 충돌 반경을 반영한다. 결과는 시뮬레이션 근거로만 표기한다.


## [2026-12-11] Void 자동 회피 하네스 실측 및 폭주 붕괴 결함 발견

- 도구 커밋 f3b0641 기준 하네스 구축·실측 보고 검수. 게임 코드·프로덕션 번들·DB 변경 없음. 전체 1,104건 테스트, typecheck/build 성공.
- 불가능 4단계+폭주 3,654f 시드 1~6: 6/6 완주, 총 피격 7회(폭주 중 0회), 완전 무피격 1/6. 8,802프레임에서 0px 여유 프레임 및 압축 강제 이탈 0건. 결과는 헤드리스 시뮬레이션으로 한정한다.
- 폭주 1·4·5구간에서 붕괴 재발동 간격(97~106f)이 차지(120f)보다 짧아 collapseBlast가 0회인 결함 발견. 5구간은 공격이 발생하지 않는다.
- 다음 수정 방향은 붕괴 재발동 간격 하한(A안)으로 결정. 차지 120f는 유지하고 쿨다운을 최소 121f 이상으로 보정하되, 프레임 순서 off-by-one을 회귀 테스트로 확인한다. 폭주 1·4·5구간 발동 횟수와 하네스 피격·완주율을 재측정한다. 다른 패턴·mods·차지 시간은 변경하지 않는다.


## [2026-12-11] Void Beta 4.2.6 검수 및 무한 9~12사이클 계측 승인

- 폭주 1·4·5구간의 특이점 붕괴가 각 1회씩 실제 엔진에서 발동하고, 차지 120f 및 재발동 하한 121f가 유지된 구현·검증 보고를 확인했다.
- 불가능 1~4단계의 charge/blast 타이밍은 Beta 4.2.5와 프레임 단위로 동일했다. 하네스 시드 1~6에서 6/6 완주, 총 피격 7회(전부 1~4단계), 폭주 피격 0회가 유지됐다.
- 회귀 1,147건, typecheck, eslint 오류 0, build 및 두 GitHub Actions 배포 성공을 보고받았다. 라이브 Beta 4.2.6 타이틀·패치노트·배포 번들 확인.
- 폭주 실제 브라우저 실플레이, 모바일 실기기 시인성·발열, 22.9초 체감, 콘솔 오류 0건은 미검증. 하네스 결과는 시뮬레이션 근거로만 취급한다.
- 다음 작업은 **Void 무한 9~12사이클 압박 계측**으로 확정. 9~12사이클 × 1~4단계 × 시드 1~6, 동일 시드 1·6·12사이클 비교, 13·14사이클의 12행 상한 재사용/패턴 회전을 확인한다.
- 종류별 최대 동시 탄환·패턴 발동 횟수·실제 pullMax/compress depth·피격·최소 여유·0px 여유·압축 강제 이탈을 기록한다. 분석 샘플 간격과 `analyzeEvery`도 보고한다.
- 도구·리포트·테스트·문서만 변경하고 게임 코드·난이도 수치·DB·인증·저장 구조는 변경하지 않는다. 난이도 판정은 계측 후 별도 분석하며, 수정 구현은 별도 협의한다.


## [2026-12-11] Void Endless 9~12사이클 계측 완료

- Beta 4.2.6(`e5a061e`) 기준, 하네스/테스트/리포트/문서만 추가한 계측 커밋 `b76244a`; 게임 `src/`, DB, 인증, 저장 구조, 버전은 변경하지 않았다.
- 192케이스·105,408f 분석. 12사이클 4단계 최대 동시 탄환 143(궤도104+붕괴 파동28+파편12). 9~12사이클의 4단계 최대 탄환은 143/141/144/143으로 평탄.
- 4단계 24판 총 피격은 1/6/12사이클 3/9/5회, 9/10/11/12사이클 10/10/6/5회. 상승은 1→6에 집중되고 9→12는 평탄한 시뮬레이션 결과.
- 흡인 1.20 상한, 압축 0.60 포화 시점을 확인. 13·14사이클은 12행 파라미터 7항목 재사용, 회전 조합은 일부 변경.
- 105,408f에서 0px 여유 및 압축 강제 이탈 0건. 같은 프레임 생성탄 피격 13/31건(42%)을 공정성 관찰사항으로 기록.
- 난이도 수치 변경은 보류. 향후 별도 실험은 1~6 완화보다 9~12 강화 방향을 우선 검토한다. 실제 브라우저·모바일 체감 및 공격 창 연결 플레이는 미검증.
- 다음 작업: Gear Knight Endless 2~4사이클 QA(우선 코드 변경 없는 계측 및 라이브 1~2사이클 실플레이).
