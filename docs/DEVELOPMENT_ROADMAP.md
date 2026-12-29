# CLOCK TOWER 개발 로드맵

- 작성일: 2026-12-11 (Asia/Seoul) · 목표 3 1차 준비(N3-01~03) 반영 갱신
- 작성: CLOCK TOWER 개발·QA 담당 피클
- 저장소: `surerjw/BBS` (2026-12-11 `BBS_chrono` → `BBS` 이름 변경, 공개)
- 기준선: 2026-12-11 판정 경계·회전기어 통로·무한모덬 곡선 `11d99ce`(UI `Beta 4.2.0`). 직전 기준선은 전투 전환 일시정지·Void 안전 통로 정합 `1917def`/문서 `8917d76`(UI `Beta 4.1.2`), 그 이전은 CMD-010 탄환·검격 연출 `536842d`(UI `Beta 4.1.1`), 크로노 무한모드 사이클·히든 업적 `bb2bfd4`/문서 `207d823`(UI `Beta 4.1.0`). 이후 문서 전용 커밋은 앱 버전을 바꾸지 않는다.
- 문서 목적: 최우선 목표 1·2·3을 세부 작업으로 나누고, 선행 관계·테스트 항목·현재 상태를 한 곳에서 관리한다.

> **2026-12-30 갱신(9) — Beta 6.5.1 라이브 배포 완료(CMD-20261225-057·058·059 채택 통합 + CMD-20261225-060 최종 검증·자율 배포, 승찬님 `#8171`·`#8182`·`#8202`·`#8238`·`memory/AUTONOMY.md` 위임).** `origin/main` `db61d1f` → **`c0cd587`** fast-forward 일반 push(force 0 · 태그 0 · 01:13:56–01:14:02 KST). **릴리스 `c0cd587`** — 타이틀 `Beta 6.5.1` · 패치노트 최상단 **Beta 6.5.1** 「기록·업적 화면 개선과 전투 성장 확인」·`사용성 개선`·`Sparkles`·**`2026.12.30 01:15 KST`**·GPT 승인 5항 원문·기존 47항목 보존 **총 48항목**. 코드: `24393d9`(RC-03 저장 상태·오류 안내) · `0227dba`(RC-01 통합 기록 카드) · `428853c`(P4 상위 스키마 빈 기록 문구) · `6502fce`(RC-02·LC-04 성장 확인) · **`9d1ba0f`**(CMD-060 P0-A — `previousReadable` 제출 전 스냅숏 확정 + 확인 불가 이전 기록 `이번 전투 기록`/`기존 기록과 비교할 수 없습니다.` + 영구 회귀 38). **P0-B** 실제 submitRun 경쟁 9/9 · 릴리스 보완 36/36 · MirrorBattle 해시 가드 범위 확인 · 결과 61·다중 탭 8·저장 54·요약 42·동선 24·연습 674·미러 125·경계 217·반격 343. **P0-C** Lowend 6× 12회 교대 타이틀 +1.7%(+2.2 ms·paired +3.5 ms)·연습 0%(paired +10.3 ms)·Desktop/Mobile/Lowend 3~5회 교대 반복 중대 회귀 없음 · 초기 JS +1,238 B(+0.41% · 목표 +1.5 KB 이내)·지연 공유 청크 +3,942 B·재입장/결과/연습 추가 0. **P2 게이트 24/24** — 41스위트 16,299건(기존 40스위트 16,261 보존 + 38) · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors/전체 120=기준 · build `index-DU0MFv0r.js` 304,080 B · 음원 5 SHA 불변 · DB 0 · **전체 역순 revert 0줄**. **P3** Actions `52561203943` success(01:14:52 KST) → Pages `index-B2z8xK_C.js` 428,602 B / Vercel `index-DU0MFv0r.js` 304,080 B(env-less 빌드 동일) · 게시 시작 `2026.12.30 01:15 KST`. **P4 라이브 117/117 ×양쪽**(`scripts/beta651LiveQa.mjs` — 기존 100 계약 보존 + 신규 17항 101~117 · DB 쓰기 0 · Pages GET 60 읽기만 / Vercel 0 · Vercel F-07 새 안내 문구 확인). **롤백 기준 `db61d1f`**(Beta 6.5.0 `1d2855d`) — `git revert --no-commit c0cd587 9d1ba0f 6502fce 428853c 0227dba 24393d9` → 0줄 → 일반 ff push. 상세 `docs/RELEASE_PREP_BETA_6_5_1_20261230.md` · `docs/data/beta-651/`. 미검증 유지: 사람 플레이·청취·실기기·Firefox/WebKit·HW GPU·120/144Hz·Web Locks 미지원 리스크·미러 밸런스 동결·Glitch/Root 보류. **GPT 최종 검수 합격(2026-12-30 KST · 원문 `docs/data/beta-651/release/gpt_review_cmd060.txt`)**: `LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`CMD-20261225-060: COMPLETED` — Beta 6.5.1 `c0cd587` 라이브 유지 승인·롤백 필요성 없음·`P0-A FIXED_LIVE`·`RC-01·02·03`·`LC-04` `IMPLEMENTED_LIVE` · 경미한 보고서 보완 2건 문서 반영 · **다음 작업 `CMD-20261225-061` LC-01 4보스 무한모드 12사이클 숙련 목표 및 업적 지급 계약 상세 설계(`QUEUED — NOT_STARTED` · 기록만·미착수)**.
>
> **2026-12-28 갱신(8) — Beta 6.4.0 라이브 배포 완료(CMD-20261225-019 채택 후보 A `1a4480e`+C `514ba93` · CMD-20261225-020 자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임).** `origin/main` `1d5b050` → **`de4d931`**(P1/P2 하네스·영구 회귀 6계약·원자료) → **`f8c1fd3`** fast-forward 일반 push(force 0 · 06:31:54 KST). **릴리스 `f8c1fd3`**(`TitleScreen.tsx` `Beta 6.3.7`→**`Beta 6.4.0`** 1줄 · `PatchNotesModal.tsx` 최상단 **Beta 6.4.0** 「기어 나이트 난이도 곡선 개선」 확정 4항 · `밸런스 조정` · **`2026.12.28 06:22 KST`** · 기존 38항목 유지 → 총 39항목). 코드 변경은 `GearKnightBattle.tsx` **+22/−2**(후보 A: 쉬움·보통 S3 `['rotor']` 단독(1/2대)·S4 회전 제외 `throw+slash+chain` / 후보 C: 불능 S3 `IMPOSSIBLE_STAGE3_PHASE_TICK=270` 2부 시간표 `rotor+throw` → `throw+slash+chain`, 회전+검격 동시 0)뿐 — **후보 B `574debe` 미채택·잔존 0**, 수치·판정·속도·예고·통로·어려움·불능 S4·폭주·무한 곡선·다른 3보스·음원·기록 0줄. **P1 13항**(`scripts/beta640BoundaryQa.mjs` 실제 컴포넌트 가상 rAF, `docs/data/beta-640/release/p1/`): 전환 정확히 1회(269/270/271) · 30/60/120/144Hz·불규칙 같은 게임 프레임 · 회전기어·잔존 투척 위 유령 판정 0 · 검격 예고 36+12i·발사 `306/318/330/342`·잔류 45f·450 재가동 `486/498/510/522` · **회전기어 내부 310표본 정지 첫 피격 최소 22f(0.37초)·15f 이내 0**·봇 평균 피격 0.89~1.04회 ≤ 기존 불능 S2 1.07~1.09회 · 269/270/271f 일시정지 재개 누락·중복 0 · 히트스톱·전환 전 피격 정상 · 입력 고착 0 · 모바일 메시지 2/3줄 넘침 0 · S3 반격 진입·미스 재시도 전반부 재실행 · S4·폭주 5구간·**승리 4,497** · 신규 연출 0. **P2 영구 회귀 6계약** `tests/gearBalance640.test.ts` 55건(`npm test` 체인 포함) · node digest 무한 6,000f `e67f886f`·폭주 1,447f `1ecb6076`·불능 S4 540f `46aa93b9` 기준=후보 동일 · 분포 4,000회 불변. **최종 게이트 12항**: typecheck 0 · eslint src 0 errors(기존 warning 1) · `npm test` **23/23 스위트 6,013건** · frame-pacer 64/64 · vite build(`index-C2b72Xnh.js` 269,957 B·`PatchNotesModal-BgKicrrN.js` 47,447 B·`GearKnightBattle-CKrUUuqT.js` 33,138 B) · 전투·곡선 청크 7종 CMD-019 A+C 빌드와 정규화 바이트 동일 · 음원 5트랙 SHA 불변 · DB 0 · glitch 0. Actions **`52174587020` success**(build 06:32:06–06:32:36 · deploy 06:32:44–06:32:52 KST) → Pages `index-Dcp8haa_.js` 394,478 B · Vercel `index-C2b72Xnh.js` 269,957 B(env-less 빌드 동일). **양쪽 라이브 스모크 16항목**: 실시간 **33/33 × Pages·Vercel**(`scripts/beta640LiveQa.mjs`, `docs/data/beta-640/live/`+`vercel/`, 스크린숏 각 7장) + 가상 rAF 전부 통과(`scripts/beta640GearLiveVirtualQa.mjs`, `live/virtual/`·`live/vercel/virtual/`, 스크린숏 각 3장) · DB 쓰기 0 · Glitch 0. **롤백 기준 Beta 6.3.7 `af38d23`(배포 직전 main `1d5b050`)** — `git revert --no-commit f8c1fd3 514ba93 574debe 1a4480e`(C→B→A 순서로 후보 B 잔존 0 유지) + `git rm tests/gearBalance640.test.ts`·`git checkout 1d5b050 -- package.json` → `git diff 1d5b050 HEAD -- src public package.json` 0줄 확인 → 일반 ff push. 미검증 유지: 사람 플레이·청취·실기기·Firefox/WebKit·GPU 가속·물리 120/144Hz·10분 단일 자연 생존. 상세 `docs/RELEASE_PREP_BETA_6_4_0_20261228.md`. **다음 작업: 보이드 전수 QA 예정(CMD-020 배포·최종 검수 이후).** **GPT 배포 후 최종 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-28 06:4x KST) — Pages 33/33·Vercel 33/33·6,013/6,013·frame-pacer 64/64·영구 회귀 55/55·DB 쓰기 0 독립 대조 · 기준선 공식 갱신 22스위트 5,958→23스위트 6,013검사 · CMD-20261225-020 종료 · **다음 작업 `CMD-20261225-021` 보이드 전수 QA(`READY_FOR_NEXT_CYCLE` · 기준 Beta 6.4.0 `f8c1fd3` · worktree `/workspace/BBS_void_e2e_cmd021` · 브랜치 `tmp/void-e2e-qa-cmd021` · 로컬 QA·분석 전용·게임 코드 변경 금지·배포 없음) — 기록·보고만, 착수는 다음 사이클**.
>
> **2026-12-28 갱신(7) — Beta 6.3.7 라이브 배포 완료(CMD-20261225-016 커밋 A `534196b`·B `85106ef` · CMD-20261225-017 자율 배포, 승찬님 `#8182`·`memory/AUTONOMY.md` 위임).** `origin/main` `dd0b226` → **`af38d23`** fast-forward 일반 push(force 0). 문서 **`348497d`**(P0·P1 검증·게이트·원자료·하네스) → **릴리스 `af38d23`**(`TitleScreen.tsx` `Beta 6.3.6`→**`Beta 6.3.7`** 1줄 · `PatchNotesModal.tsx` 최상단 **Beta 6.3.7** 「크로노 전투 진행 및 기록 표시 개선」 승인 4항 · `버그 수정` · **`2026.12.28 02:43 KST`** · 기존 37개 유지). 코드 변경은 `BossBattle.tsx` +5/−2(무한모드 HUD `formatReach(..., 2)` 1줄 + 900ms 전환 대기 `nextAttackRef.current == null` 가드)뿐. **P1 검증**: typecheck 0 · eslint src 0 errors(기존 warning 1) · `npm test` **22스위트 5,958건** · frame-pacer 64/64 · vite build(`index-BJK1EeVz.js` 269,957 B·`PatchNotesModal-D7yA7oGv.js` 46,647 B) · dist glitch 0 · 음원 5트랙 SHA 불변 · 릴리스 dist 재검증 HUD 1-1/2-2/4-3/12-4/13-1 정확 · 전환 스필 **20/20 0건** · modes/pause/lifecycle 정상 · 회귀 boundary 5/5·consume 20/20·pause 12/12·input-stuck 31/31. Actions **`52151537732` success**(build 03:20:50–03:21:22 · deploy 03:21:30–03:21:39 KST) → Pages `index-BcituMq1.js` 394,478 B · Vercel `index-BJK1EeVz.js` 269,957 B(env-less 빌드 동일). **라이브 스모크 36/36 체크 × Pages·Vercel**(`scripts/beta637LiveQa.mjs`, `docs/data/beta-637/live/`+`vercel/`, 스크린숏 각 23장) + 가상 rAF HUD·spill 20/20·modes·pause × 양쪽(`scripts/beta637ChronoLiveVirtualQa.mjs`) · DB 쓰기 0 · Glitch 0. **롤백 기준 Beta 6.3.6 `46face7`(배포 직전 main `dd0b226`)**. 미검증 유지: 사람 플레이·실기기·Firefox/WebKit·GPU 가속·물리 120/144Hz. 상세 `docs/RELEASE_PREP_BETA_6_3_7_20261228.md`.
>
> **2026-12-25 갱신(6) — Beta 6.3.6 라이브 배포 완료(CMD-20261225-012 후보 A 단독 · CMD-20261225-013 자율 배포, 승찬님 `#8182` 위임).** `origin/main` `ef05f05` → **`46face7`** fast-forward 일반 push(force 0). 릴리스 **`46face7`**(타이틀 **`Beta 6.3.6`** · 패치노트 최상단 `Beta 6.3.6` 「반격 타이밍 UI 렌더링 최적화」 승인 5항 · `성능` · **`2026.12.25 11:42 KST`**), 코드 커밋 **`f98404c`**(반격 텍스트 스프라이트 캐시 유틸 = `9cdbb98`) + **`d4a9656`**(후보 A = `3f0b5f9`: `drawCounterTiming()` 안내 문구 `반격 타이밍`·`지금이다!` 제한적 이미지 캐시 · 절대 좌표 1:1 복사 DPR 보정 · 비항등 변환/실패 시 fillText 폴백). **후보 B `b8132f9`·A+B 미채택·미포함**. 판정·피해·기록·게이지·남은 시간 0줄 변경, B 미사용(builds/hits/misses 0). **P0 A 단독 검증**: 릴리스 빌드 = `dist-a` 10파일 바이트 동일 · 경계 QA **36/36** · 캐시 QA **19/19** · 동등성 digest **33/33**·PNG 110쌍 최대 5/255·Δ>8 0·박스 밖 0px · 실게임 호출 프로브 5/5(4보스 라벨 전부 스프라이트 drawImage) · 성능 같은 세션 5회 중앙값 `fillText` −89~−90%·`dur` desktop −44.5%/mobile −36.7%/lowend −33.0%·드랍 0. 검증: typecheck·eslint 0 errors·`npm test` **22스위트 5,958건**·frame-pacer 64/64·build(초기 JS 269,957 B 불변) · 음원 5트랙 SHA 불변 · dist glitch 0. Actions **`51713216052` success**(build 11:57:51–11:58:28 · deploy 11:58:37–11:58:47 KST) → Pages `index-fGJ46CCY.js` 394,478 B · Vercel `index-D5lbuya3.js` 269,957 B(env-less 빌드 동일). 라이브 스모크 **15항목 32/32 체크 × Pages·Vercel**(`scripts/beta636LiveQa.mjs`, `docs/data/beta-636/live/` + `vercel/`, 스크린숏 각 20장 — 4보스 반격 UI·완벽 전환·성공/실패·캐시 유지·모바일 터치 포함). **롤백 기준 `4b0d263`(Beta 6.3.5) / 배포 직전 main `ef05f05`**. 미검증 유지: 사람 플레이·실기기·Firefox/WebKit·GPU 가속·물리 120/144Hz. 상세 `docs/RELEASE_PREP_BETA_6_3_6_20261225.md`. **GPT 배포 후 최종 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`**(2026-12-25 12:15 KST · Actions `51713216052`·`51714923462` 성공 확인 · 경로 외 alpha/composite·늦은 웹폰트 한계 조건부 수용·후속 회귀 기준 등록 · 소스 주석 정정·후보 B "렌더 경로 미채택" 표현 정정 관찰) → **다음 작업 `CMD-20261225-014` 공통 성능 개선 효과 및 시각 안정성 종합 검증**(기준 Beta 6.3.6 `46face7` · main `fa8049f` · 비교 기준선 Beta 6.3.2 `3523ce2` · worktree `/workspace/BBS_common_perf_final_cmd014` · 브랜치 `tmp/common-performance-final-cmd014` · 결과 `docs/COMMON_PERFORMANCE_FINAL_AUDIT_CMD014_20261225.md` · 원자료 `docs/data/common-perf-final-cmd014/` · 계측·회귀·안정성 감사 전용·신규 배포 없음·엔진/렌더링 코드·밸런스·음원·DB·푸시/배포 금지 · P0 버전별 누적 성능 6.3.2~6.3.6 · P1 4보스 대표 전투 · P2 캐시/메모리 생명주기(합계 1,209,664 B ≈1.15MiB 이론 픽셀 저장량) · P3 `VISUAL_FLICKER_FOLLOWUP_PENDING` 재포함 시각 안정성 · P4 최적화 단계 종료 10조건) — **기록만 완료, 착수는 다음 사이클**. 미검증 유지: 사람 플레이·실기기·Firefox/WebKit·하드웨어 가속 GPU·물리 120/144Hz.
>
> **2026-12-25 갱신(5) — Beta 6.3.5 라이브 배포 완료(CMD-20261225-010·011 자율 배포, 승찬님 `#8182` 위임).** `origin/main` `d436d00` → **`4b0d263`** fast-forward 일반 push(force 0). 릴리스 **`4b0d263`**(타이틀 **`Beta 6.3.5`** · 패치노트 최상단 `Beta 6.3.5` 「기어 나이트 렌더링 최적화 2차」 승인 5항 · `성능` · **`2026.12.25 09:25 KST`**), 코드 커밋 **`2fa5876`**(후보 A — 던져지는 기어 고정 외형 제한적 래스터 캐시: 2× 슈퍼샘플 스프라이트 1회 생성·위치/회전 실시간·잔상/유령/복귀 점선 링 실시간·키 3종·상한 8개·2MiB·실패 시 벡터 폴백) + **`bdde4e9`**(후보 B — `drawRotor()` 한 호출 안 wedge·band 그라디언트 1회 생성 재사용, 픽셀 100% 일치). **GPT 검수: CMD-010 조건부 합격 · 최종 후보 A+B 채택** → `CMD-20261225-011` **P0 가독성 최종 검증 합격**(대표 24쌍+대각 12건+시퀀스 70프레임: 중심 Δ≤0.14px·고체 실루엣 동일·톱니 8/7 위상 0°·복귀 링 비악화·예고 띠 가림 180:180·전이 ≥12회 6,577→6,097 감소) · **P1 캐시/브라우저 경계 19/19**. 성능 mobile 38.61→**51.49 FPS**(+33.3%)·lowend 25.66→**32.71**(+27.5%)·Paint 19.73→**14.54 ms**(−26.3%). 검증: typecheck·eslint 0 errors·`npm test` **22스위트 5,958건**·frame-pacer 64/64·build·음원 5트랙 SHA 불변·회귀 25/25. Actions **`51694612233` success**(build 09:32:57–09:33:01 · deploy 09:33:16–09:33:22 KST) → Pages `index-B3aTiMg1.js` 394,478 B · Vercel `index-ZXeRNZFc.js` 269,957 B. 라이브 스모크 **37/37 체크 × Pages·Vercel**(`scripts/beta635LiveQa.mjs`, `docs/data/beta-635/live/` + `vercel/`, 스크린숏 각 16장 · 기어 패턴 연습 던진/복귀/회전기어 포함). **롤백 기준 `85a062b`(Beta 6.3.4) / 배포 직전 main `d436d00`**. 미검증 유지: 사람 플레이·실기기·Firefox/WebKit·GPU 가속·물리 120/144Hz. **GPT 배포 후 최종 검수 합격 `LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`COMPLETED`** → 다음 작업 **`CMD-20261225-012` 공통 반격 타이밍 UI 렌더링 최적화**(기준 Beta 6.3.5 `4b0d263` · 예정 Beta 6.3.6, 기록만·착수는 다음 사이클; P0-A 가독성 문서 회전 빈도 계산 정정 포함). 상세 `docs/RELEASE_PREP_BETA_6_3_5_20261225.md` · `docs/GEARKNIGHT_RASTER_CMD011_READABILITY_20261225.md`.
>
> **2026-12-25 갱신(4) — Beta 6.3.4 라이브 배포 완료(CMD-20261225-008·009 자율 배포, 승찬님 `#8182` 위임).** `origin/main` `ceefd94` → **`85a062b`** fast-forward 일반 push(force 0). 릴리스 **`85a062b`**(타이틀 **`Beta 6.3.4`** · 패치노트 최상단 `Beta 6.3.4` 「기어 나이트 전투 배경 렌더링 최적화」 승인 5항 · `성능` · **`2026.12.25 07:49 KST`**), 코드 커밋 **`5c21776`**(`GearKnightBattle.tsx` +4/−2: 기어 나이트 아레나 정적 하단 레이어에 공용 `drawArenaCached` 재사용). **GPT 검수: CMD-008 기술 합격 · 최종 채택 B 단독**(A 보류·A+B 미채택, 로컬 보존) → `CMD-20261225-009` Beta 6.3.4 B 단독 자율 배포. 동등성 152/152·524·digest 22/22·타이틀 초상 14/14(0 diff). 성능 mobile 31.8→**38.9 FPS**(+22.3%)·lowend 21.3→**25.0**(+17.4%)·Paint 24.18→**21.09 ms**(−12.8%)·desktop 60 유지. 검증: typecheck·eslint 0 errors·`npm test` **22스위트 5,958건**·frame-pacer 64/64·build·음원 5트랙 SHA 불변·회귀 25/25·캐시 공유 순서 7/7·폴백 7/7·최종 빌드 mobile 38.58/lowend 25.00 FPS. Actions **`51682609437` success**(build 08:00:20–08:00:44 · deploy 08:00:52–08:01:02 KST) → Pages `index-DpA3FrzT.js` 394,478 B · Vercel `index-BsunqwDV.js` 269,957 B. 라이브 스모크 **34/34 체크 × Pages·Vercel**(`scripts/beta634LiveQa.mjs`, `docs/data/beta-634/live/` + `vercel/`, 스크린숏 각 14장). **롤백 기준 `bd22a39`(Beta 6.3.3) / 배포 직전 main `ceefd94`**. 미검증 유지: 사람 플레이·실기기·Firefox/WebKit·물리 120/144Hz. 상세 `docs/RELEASE_PREP_BETA_6_3_4_20261225.md` · `docs/GEARKNIGHT_RENDER_OPT_CMD008_20261225.md` §8~§9.
>
> **2026-12-25 갱신(3) — Beta 6.3.3 라이브 배포 완료(CMD-20261225-006·007 자율 배포, 승찬님 `#8182` 위임).** `origin/main` `72310e8` → **`bd22a39`** fast-forward 일반 push(force 0). 릴리스 **`bd22a39`**(타이틀 **`Beta 6.3.3`** · 패치노트 최상단 `Beta 6.3.3` 「크로노 전투 배경 렌더링 최적화」 승인 5항 · `성능` · **`2026.12.25 06:19 KST`**), 코드 커밋 **`38f365a`**(`src/game/render.ts`·`BossBattle.tsx` 2파일: 크로노 아레나 하단 정적 레이어를 비표시 480×480 캔버스 1개에 1회 캐시 후 `drawImage`, 분침·초침·상단은 실시간 그대로, 기어 나이트는 기존 경로 0 diff). 초기 JS env-less **269,957 B 동일**(+516 B는 지연 청크 `RotateNotice-C7TSWcuP.js`), `PatchNotesModal-DCMN746p.js` 43,662 B. **동등성 136/136 SHA-256 픽셀 완전 일치·digest 17/17**, 성능 모바일 모사 48.9→**56.8 FPS**(steps 48.5→56.2)·저사양 31.3→**38.9 FPS**(steps 31.0→38.6)·Paint 16.40→**12.56 ms**(−23.2%)·콜 −374/프레임(−9~−11%)·콜드 +1.2/+5.2 ms 1회·캐시 0.92 MB 고정. 검증: typecheck·eslint 0 errors·`npm test` **22스위트 5,958건**·frame-pacer 64/64·build·음원 5트랙 SHA 불변·회귀 QA 24/24·폴백 실동작 7/7. GPT: `TECH_QA_ACCEPTED / CANDIDATE_A_ADOPTED` → `CMD-20261225-007` 자율 배포 → Actions **`51669655417` success**(build 06:25:05–06:25:35 · deploy 06:25:50–06:26:01 KST) → Pages `index-BskMHbVu.js` 394,478 B · Vercel `index-ed4maNxK.js` 269,957 B. 라이브 스모크 **34/34 체크 × Pages·Vercel**(`scripts/beta633LiveQa.mjs`, `docs/data/beta-633/live/` + `vercel/`, 스크린숏 각 14장). **롤백 기준 `3523ce2`(Beta 6.3.2) / 배포 직전 main `72310e8`**. 미검증 유지: 사람 플레이·실기기·Firefox/WebKit·물리 120/144Hz. 상세 `docs/RELEASE_PREP_BETA_6_3_3_20261225.md`. **GPT 배포 후 최종 검수 합격 `LIVE_VERIFIED / RELEASE_ACCEPTED / COMPLETED`** → `CMD-20261225-007` 종료 · **다음 작업 `CMD-20261225-008` 기어 나이트 렌더링 구조 최적화 1차 — 반복 기하 경로 캐시**(기준 Beta 6.3.3 `bd22a39` · 브랜치 `tmp/gearknight-render-opt-cmd008` · worktree `/workspace/BBS_gearknight_render_cmd008` · 후보 A Path2D 경로 재사용 1순위 · 후보 B 제한적 오프스크린 이미지 캐시 독립 실험 · 모바일 4× 33.0→36.3·저사양 6× 22.4→24.6 FPS 권장 목표 · 채택 시 Beta 6.3.4 후보) — **기록·보고만, 착수는 다음 사이클**.
>
> **2026-12-25 갱신(2) — Beta 6.3.2 라이브 배포 완료(CMD-20261225-002·003 자율 배포, 승찬님 `#8182` 위임).** `origin/main` `09541c5` → **`3523ce2`** fast-forward 일반 push(force 0). 릴리스 `b45e52a`(타이틀 **`Beta 6.3.2`** · 패치노트 최상단 `Beta 6.3.2` 「패치노트 로딩 최적화」 5항 · `성능` · **`2026.12.25 02:01 KST`**) → 날짜 구분자 수정 `3523ce2`(`2026-12-25`→`2026.12.25`, 같은 분). 포함: `PatchNotesModal` `React.lazy` 동적 로딩(`d283b41`) + CMD-003 P0 접근성 경계(포커스 가둠·복원 `bbce4d4`) + 문서·원자료(`5928eaa`·`0f905dc`·`6f5be85`). `src/` 최종 3파일(`PatchNotesModalLoader.tsx` 신규·`TitleScreen.tsx`·`PatchNotesModal.tsx`), 전투·음원·기록·`SettingsModal`·`NicknamePreviewModal` 0바이트 diff. 초기 JS env-less **303,510→269,957 B(−33,553 B, −11.06%)**, gzip 95,029→82,378(−13.31%); 지연 청크 `PatchNotesModal-XxLzQxIL.js` 42,958 B. QA **11/11**(10종+최종 접근성 경계), `npm test` **22스위트 5,958검사**, frame-pacer 64/64, typecheck·eslint 0 errors, build·glitch 0·음원 5트랙 SHA 불변. GPT 검수: `TECH_QA_ACCEPTED`(P1~P4) → `CMD-20261225-003` P0 접근성 경계 통과 후 자율 배포. Actions **`51630244157` success**(build 02:01:51–02:02:12 · deploy 02:02:21–02:02:31 KST) → Pages `index--goH7TvZ.js` 394,478 B(6.3.1 428,031 B 대비 −33,553 B) · Vercel `index-DCL-jhDU.js` 269,957 B. 라이브 스모크 11항목 Pages·Vercel **모두 통과**(`scripts/beta632LiveQa.mjs`, `docs/data/beta-632/live/` + `vercel/`, 스크린숏 각 9장: 버전·KST 시각·33개 항목·미열기 청크 0·첫 열기 1/재열기 1·4보스·초상화·mirror.mp3 59.35 s 재입장 2회·오류 0·DB 쓰기 0·Glitch 0). **롤백 기준 `e89dc0e`(문서 `09541c5`)**. 미검증 유지: 사람 플레이·실기기·Firefox/WebKit·물리 120/144Hz. 상세 `docs/RELEASE_PREP_BETA_6_3_2_20261225.md`. 다음 작업: GPT 배포 후 검수·다음 CMD(우선 SettingsModal 경량화 검토 후보).
>
> **2026-12-25 갱신 — Beta 6.3.1 라이브 배포 완료(승찬님 00:41 KST 명시 승인) · GPT 배포 후 최종 검수 요청.** `origin/main` `6d0208e` → **`e89dc0e`** fast-forward 일반 push(force push 없음). 릴리스 커밋 **`e89dc0e`** — 타이틀 `Beta 6.3.0`→**`Beta 6.3.1`** · 패치노트 최상단 `Beta 6.3.1` 「타이틀 화면 및 전투 로딩 최적화」(2026.12.25·`성능`·확정 5항, 임의 수치 없음). 포함: 초상화 경량 렌더러 `ccdc522` · 타이틀 의존성 분리 `889358e` · 진입 의도 사전 로딩 `48b1bd1` + 문서. 로컬: typecheck · eslint 0 errors · **22스위트 5,958검사** · frame-pacer 64/64 · build `index-C6oN6tTk.js` **303,510 B**(gzip 95.20 kB, 6.3.0 382,515 B 대비 −20.65%) · dist glitch 0 · 음원 5트랙 SHA 불변. GitHub Actions **`51618656546` success** → Pages 라이브 `index-CUydJTH2.js` 428,031 B decoded(6.3.0 507,018 B 대비 −15.58%) · Vercel `index-C6oN6tTk.js` 303,510 B = env-less 빌드 동일. 라이브 검증(`scripts/beta631LiveQa.mjs`, `docs/data/beta-631/live/` + `vercel/`, 스크린숏 각 8장): GPT CMD-20261224-016 필수 9항목 Pages·Vercel 모두 통과(버전·패치노트 5항·초상 4보스+타이틀·콜드 보스 청크 0→유휴 후 1종·빠른 변경 101 ms 최종만·중복 0·미러 불가능/연습 정상·mirror.mp3 200·950,482 B·59.350204 s·재입장 재생 2회·콘솔/실패 0·DB 쓰기 0 GET 8·Glitch 0). **롤백 기준 `6d0208e`**(Beta 6.3.0). **미검증 유지**: 사람 직접 플레이·청취·실기기·Firefox/WebKit·물리 120/144Hz. 상세 `docs/RELEASE_PREP_BETA_6_3_1_20261224.md` §9. **승찬님 새 운영 지시 `#8171`·`#8182`·`#8202`·`#8238`(2026-12-25 00:44~00:54 KST)를 GPT 스레드에 전달** — ① 작업마다 GPT에게 다음 작업 문의(없으면 기존 보스 테스트·버그 수정 → 다음 보스 구상), 전 과정을 계획서로 먼저 만들어 GPT 검수 후 실행, 멈추지 않음 ② 검증+GPT 검수 합격+롤백 커밋 명시된 변경은 승인 없이 `origin/main` 라이브 배포까지 바로 진행(DB·외부 서비스 설정은 승인 경계 유지) ③ 승인 필요한 항목은 보류 기록만 하고 다른 독립 작업을 계속 진행, 승인 없이는 다른 어떤 작업도 불가할 때만 확인 요청 ④ GPT가 계획서 확인·분석 후 다음 작업 제시, 계획서 작업이 끝나면 향후 업데이트 계획서 작성·제시. 마스터 자율 실행 계획서(`docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`)는 주 에이전트가 작성 → GPT 검수. **GPT 최종 검수(`CMD-20261225-001`)**: Beta 6.3.1 배포 검수 **합격 · `LIVE_VERIFIED`** · 새 운영 지시 4건 인지·적용 확정 · 마스터 계획서 검수 기준(3-1 절차 · 3-2 필수 12장 · 3-3 자율 배포 게이트 10항 · 3-4 보류 목록) 지정. **다음 작업 `CMD-20261225-002 — PatchNotesModal 동적 로딩 최적화`**(Beta 6.3.2 · 기준 `e89dc0e` · 권장 브랜치 `tmp/performance-patchnotes-cmd002` · 목표 278.51 kB) → P0 마스터 계획서 작성·GPT 검수 → P1~P5. `#8259` 패치노트 날짜+시각 KST 표기 규칙은 다음 갱신부터 적용.
>
> **2026-12-24 갱신 — Beta 6.2.2 라이브 배포 완료(승찬님 #7685 명시 승인) · 무게/성능 실측 · CMD-20261224-003 성능 최적화 착수 대기.** `origin/main` `a6d159f` → **`a7cdcd7`** fast-forward 일반 push(force push 없음). 릴리스 커밋 `a7cdcd7` — `public/audio/mirror.mp3` 192,827B(16.0초) → **950,482B(59.350204초)** SHA-256 `dac87311…2d08dd`(128 kbps CBR 44.1kHz stereo, ebur128 I −14.9 LUFS·TP −1.4 dBFS) · `TitleScreen.tsx` `Beta 6.2.1` → **`Beta 6.2.2`** · `PatchNotesModal.tsx` 최상단 `Beta 6.2.2` 「미러 보스 BGM 확장」 3항. 변경 3파일뿐·게임 코드/판정/밸런스/Web Locks/Glitch/Root/DB/Vercel env 변경 0, 기존 4트랙 SHA-256 불변. GitHub Actions **`51379366006` success**(Pages, 라이브 번들 `index-DT2WVp8L.js` 606,128B). 로컬 검증: typecheck · eslint 0 errors(기존 warning 1) · **21스위트 5,644검사** · build `index-DtPNZUPs.js` 511,101B(gzip 150.70 kB) SHA-256 `99c3a506…`, css `136a91c8…`(동일) · dist glitch/글리치 0·오디오 5트랙만. 라이브 Playwright 검증(`docs/data/beta-622/live/` + `vercel/`, 스크린숏 각 6장): Pages·Vercel 모두 HTTP 200 · 타이틀 `Beta 6.2.2` · 패치노트 최상단 「미러 보스 BGM 확장」 · 4보스 로스터(Glitch 0) · 미러 진입 → mirror.mp3 200·950,482B·디코드 59.3502초 · 4보스 진입 · 콘솔 오류 0·실패 요청 0·DB 쓰기 0(Pages 읽기 GET 5회). **무게/성능 실측(`docs/PERFORMANCE_622_WEIGHT_PERF_20261224.md`)**: 오디오 5트랙 7.28 MB(mirror +0.76 MB/전체 +11.6%), 프리로드 없음·트랙별 온디맨드·1곡만 보관, 디코드 PCM mirror 19.97 MiB(16초 5.38 MiB → +14.59 MiB), JS 511 kB 단일 청크·전투 컴포넌트 4종 정적 import(코드 스플리팅 없음), 미러 전투 30초 60 fps·p99 16.8 ms·25 ms 초과 0회·JS heap 4.26–6.04 MiB 추세 없음(headless 참고값). **미검증 유지**: 사람 청취·직접 플레이·실기기·Firefox/WebKit·물리 120/144Hz. 롤백 `a6d159f`. **GPT 최종 검수(CMD-20261224-003): "Beta 6.2.2 최종 검수 및 최적화 계획 / Beta 6.2.2 배포 검수 합격"** — 미러 BGM 59.4초 현재 음원 그대로 유지(재압축 금지), PCM 단위 정정(5.38→19.97 MiB = +14.59 MiB). **다음 작업 CMD-20261224-003 게임 성능 최적화(로컬 구현 진행, main 반영·배포는 재검수와 승찬님 승인 이후)**: P0 Beta 6.2.2 기준 독립 로컬 후보(`tmp/performance-optimization-622`)에서 서버 60fps + CPU·네트워크 제한 모바일 모사 환경 최소 5회 기준선 비교 / P1 `React.lazy`+동적 import 보스별 코드 스플리팅 우선 구현(초기 JS 전송량 20% 이상 감소는 목표, 판정·게임 수치 0줄 변경, 불필요 보스 청크 요청 0, 콘솔·페이지 오류 0, 운영 DB 요청 0). 다른 후보: 선택 보스 제한적 사전 로딩=필요 시 실험 / BGM 다운로드·디코드 경쟁=계측 우선 / Canvas 렌더링=문제 발견 시 / 비트레이트 감소=보류 / 미러 BGM 재압축·탄환·이펙트 감소·프레임·속도 변경=금지 / 오디오 스트리밍 전환=보류. 다음 순서: ① 코드 스플리팅 최적화 ② Mirror 난이도·새 BGM 사용자 평가 ③ Glitch 직접 플레이·사운드 평가 ④ Glitch 전용 BGM 이용 조건 확인 ⑤ Glitch 후속 콘텐츠. Glitch 보호 Preview의 Beta 6.2.2 미러 BGM 동기화는 별도 승인 후.
>
> **2026-12-23 갱신(3) — Beta 6.2.1 라이브 배포 완료(승찬님 #7438 명시 승인).** `tmp/release-weblocks-cmd005-20261223`를 `origin/main`에 반영: `0995204..62178a2` fast-forward 일반 push(force push 없음). 릴리스 커밋 `62178a2` — 타이틀 `Beta 6.2.0`→**`Beta 6.2.1`**, 패치노트 최상단 `Beta 6.2.1` 「기록 저장 안정성 개선」(GPT 권장 문구 5항) 반영, 배포 대상 Web Locks 코드 `ec6b43e` 유지·코드 변경 2파일뿐. GitHub Actions **`51349871226` success**(Pages, 빌드 `index-iClr89Ol.js` 605,864B). 라이브 Playwright 검증(`docs/data/beta-621/live/`): https://surerjw.github.io/BBS/ · https://bbs-chrono.vercel.app/ 모두 HTTP 200 · 타이틀 `Beta 6.2.1` · 패치노트 최상단 · 4보스 로스터(글리치 0) · 미러·기존 3보스 진입 · 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0(Pages 읽기 GET 6회만). 로컬 검증: typecheck · eslint 0 errors(기존 warning 1) · **21스위트 5,644검사** · frame-pacer 64/64 · build `index-Bq4d2dgI.js` 510.60kB(gzip 150.58kB) SHA-256 `65cf907c…e7f2`. Glitch·음원·Root·밸런스·DB·Vercel env 변경 0. **미검증 유지**: 사람 직접 플레이·실기기·Firefox/WebKit·사운드 청취·물리 120/144Hz. 롤백 기준 `36e5be1`(무손실). 상세 `docs/RELEASE_PACKAGE_BETA_6_2_1_20261223.md` (§8 배포 기록, 상태 `DEPLOYED_VERIFIED`). **GPT 최종 검수(CMD-20261223-009)**: "Beta 6.2.1 라이브 배포 최종 검수 합격" — 커밋·Actions 직접 조회 확인, Web Locks 개발·QA·배포 완료. 다음 작업은 CMD-20261223-009: P0 릴리스 종료 처리(이 문서·CHANGELOG·GPT_TO_PICKLE·패키지 상태) / P1 Glitch 통합 후보를 Beta 6.2.1 기준 새 로컬 격리 후보로 동기화(기존 후보 보존) / P2 Glitch 사용자 플레이 준비. Mirror 밸런스 동결·Root 착수 금지·추가 배포/DB 변경 별도 승인 유지.
>
> **2026-12-23 갱신(2) — CMD-20261223-007 Beta 6.2.1 독립 배포 준비 패키지 완료(문서 전용, 코드 0줄) · `RELEASE_APPROVAL_PENDING`.** 이 워크트리 `/workspace/BBS_release_weblocks_cmd005` 배포 대상 코드 `ec6b43e`·빌드 `index-DbrMjbru.js` SHA-256 `032a1e4e…51df`(css `136a91c8…0ee6`·html `c01af7e3…5503`) 유지, `src/` 0줄·QA 재실행 0·원격 쓰기 0. 신규 `docs/RELEASE_PACKAGE_BETA_6_2_1_20261223.md` — 배포 대상 커밋·최종 해시·CMD-005/006 검수 증거·GPT 최종 검수 인용·Beta 6.2.1 패치노트 초안·기존 탭 새로고침 안내·승인 후 배포 절차(`origin/main` 머지·푸시·Pages 배포·라이브 스모크)·롤백(`36e5be1` 무손실)·4보스 불변 체크리스트·승인 옵션(1줄 추천: Beta 6.2.1 독립 배포 먼저). `docs/RELEASE_CANDIDATE_WEBLOCKS_20261223.md` §7 추가. 상태 통일: 독립 후보 **`RELEASE_APPROVAL_PENDING`** / Glitch 통합 후보 C(`73ae4ef`, 코드 `c7e41f3`) **`PREVIEW_PUBLISH_PREP_COMPLETE`** — cap 48 정정값(실효 **12키**·Glitch 1차 포함 **15키**, 상한 48 유지·정리 0). **승찬님 승인 대기**(Beta 6.2.1 독립 배포 권장; Glitch Preview는 음악 생성 도구 이용 조건·Preview DB 무연결 게이트). **GPT CMD-20261223-007 최종 검수: 모든 로컬 준비 완료·승찬님 승인/직접 플레이 대기 최종 확정 — CMD-20261223-008 최종 대기 지시(`LOCAL_PREPARATION_COMPLETE` / `USER_APPROVAL_PENDING`, 추가 로컬 개발 작업 없음·후보 보존·코드 리팩터링/QA 반복·main 머지·푸시·배포·DB·Vercel 변경·Preview 덮어쓰기 금지).**
>
> **2026-12-23 갱신 — Web Locks 독립 릴리스 후보 최종 호환성 검수(CMD-20261223-006) 완료 · `RELEASE_APPROVAL_PENDING`.** 후보 `/workspace/BBS_release_weblocks_cmd005` `ec6b43e`(코드 유지, `src/` 변경 0·build `index-DbrMjbru.js` SHA-256 `032a1e4e…51df` 불변). P0① 락 획득 직전 pendingOps 교체 경계(정상·늦은 grant) 단위 §17 · P0② 두 탭 quota 동시 복구(단위 §18 + Chromium S6) · P0③ 락 점유 탭 종료 후 대기 탭 저장(Chromium S7, 소진 후 자연 이벤트 S7b) · P1 구버전(Beta 6.2.0)·신버전 공존(S8, 새로고침 후 정상·업데이트 안내 문구) · P1 cap 48 재검토: 실제 도달 **12키**(크로노 1·기어 1·보이드 5·미러 5, `survival`만·`clearTime` 0), Glitch 1차 포함 15키 → 48 유지·정리 정책 변경 0 · P2 Firefox/WebKit 바이너리 없음 → 미검증 기록. 검증: `npm test` **21스위트 5,644검사**(recordsWebLocks 197) · frame-pacer 64/64 · `webLocksCompatQa` **37/37** · 기존 45/45 재사용(같은 dist). `origin/main` 머지/푸시/배포 0. **GPT 최종 검수: Web Locks 기술 개발 종료·`RELEASE_APPROVAL_PENDING` 승인**(중대 신규 결함 없음, cap 48 유지·`clearTime` 신규 경로 금지 확정). **승찬님 승인 대기**(Beta 6.2.1 독립 배포 권장). **다음 작업 CMD-20261223-007**(Glitch 사용자 플레이 준비·출시 준비 전환: P0 Beta 6.2.1 배포 준비 문서·패치노트 초안·롤백 절차, P1 Glitch 통합 후보 게시 준비 문서·사용자 체크리스트, P2 문서 정합성). 상세 `docs/RELEASE_CANDIDATE_WEBLOCKS_20261223.md` §6~§6.9, `docs/GPT_TO_PICKLE.md` 하단.
>
> > **2026-12-22 갱신 — Beta 6.2.0 라이브 배포 완료(승찬님 명시 승인).** 후보 B(`tmp/candidate-b-mirror-620-stability-20261222`)를 `origin/main`에 반영: `d1b2a71..36e5be1`(릴리스 `36e5be1`, 최신 `origin/main` 문서 이력 `a196e16` 병합 보존, force push 없음). 포함: Mirror Beta 6.2.0 난이도 상향·불가능 1·2 보완 + 공통 60Hz 고정 페이싱·P0-A 3보스 고주파 점멸/공용 무적 12f·P0-B Chrono 반격 단일 소비·P1-A 입력 고착 해제·P1-B 사운드 RNG 분리·경계① repeat 가드(4보스)·`vercel.json` rewrite·Supabase 무효 env 가드·localStorage 기록 복구. Glitch v1·Root·DB·Vercel env/보호 변경 0. GitHub Pages Actions **`51023535606` success**. 라이브 https://surerjw.github.io/BBS/ Playwright 검증: 타이틀·패치노트 `Beta 6.2.0`(매 반격 창마다 새 유효 입력 필요·키 자동 반복 무시 안내 포함), 4보스 로스터만(Glitch 0), 미러 보통 전투·연습 C1/M1·기존 3보스 진입, 콘솔 오류 0·실패 요청 0·운영 DB 쓰기 0(`docs/data/mirror-620/live/` 스크린숏 16장). `https://bbs-chrono.vercel.app/`은 흰 화면 해소(타이틀 Beta 6.2.0 정상 렌더, Supabase env 미설정 안내만 표시). 전체 5,447검사+framePacer 64검사 통과, build `index-B_Wf5fTG.js` 499.87kB. **사람 플레이·물리 120/144Hz·안드로이드 실기기·사운드 청취는 미검증** — Mirror 완료 판정은 승찬님 직접 플레이로만.
>
> **2026-12-21 갱신(5) — Glitch 1차 Vercel Preview 배포·검증 완료(미출시 후보).** `origin/glitch-v1` → https://bbs-chrono-git-glitch-v1-surerjw.vercel.app/ **Ready** (Vercel Authentication 보호, Vercel 계정 로그인 필요). Preview 흰 화면 원인(`base:/BBS/` → Vercel 루트 자산 404)은 `vercel.json` rewrite(`cc50678`)로 수정. Playwright 검증 실행: `cc50678`·deployment `5pkUyKSyf21gMyEew1FeuR28D9bF`·10:14:02–10:14:47Z(`result.json` durationMs 34411) — 타이틀 Beta 6.1.0 · 글리치 선택·난이도 3종 · PC 보통 카드 R2/R4/R3 · 반격 4회 34.4초 승리 · 60fps · 모바일 일시정지/복귀 · 원시 콘솔 404 2건은 모두 미구현 BGM glitch.mp3(미러 폴백, PC·모바일 각 1회), 이를 제외한 JS/페이지 오류 0 · DB 쓰기 0. 스크린숏 `docs/data/glitch-preview-20261221/` 13장. **사람 플레이·실기기·사운드는 미검증.**
>
> **2026-12-21 갱신(4) — Mirror Beta 6.1.0 라이브 배포 완료(승찬님 승인).** `mirror-rework` → `origin/main` `9aca583..3a92a1c`, GitHub Pages `50776283218` success. 라이브 https://surerjw.github.io/BBS/ 에서 타이틀·패치노트 `Beta 6.1.0`, 미러 보통 전투(C1)·연습 C1·연습 M1(방사형) · 기존 3보스 진입 · 콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0 검증(스크린숏 `docs/data/mirror-610/live/` 15장). 전체 4,855검사 · build 490.63kB/gzip 143.55kB. **사람 플레이·안드로이드 실기기·사운드 청취는 미검증** — Mirror 완료 판정은 승찬님 직접 플레이로만.
>
> **2026-12-21 갱신(3) — 작업 규칙 추가(승찬님 직접 지시, #6597) · Mirror Beta 6.1.0 로컬 후보 정리.** ① **보스 완료 기준은 승찬님이 직접 플레이해 보고 정한다. 한 보스를 완료하기 전까지는 다음 보스(Root 등)로 넘어가지 않으며, 할 작업을 모두 완료했다고 판단되면 GPT에게 다시 한 번 전체 검토와 개선점을 요청해 반영·재검증하는 사이클을 이어간다.** ② Mirror `mirror-rework` = C1 수명 수정(`92ed739`) + M1 균열 다양화(`afa5754`) + 후속 검증 → **Beta 6.1.0 로컬 후보**(미배포, `docs/MIRROR_6_1_0_CANDIDATE.md`). 전체 4,844검사 · M1 후속(교차·분기점 렌더/판정 일치, 중앙선·양쪽 판정 회피 경로) 완료. ③ Glitch `glitch-v1` 심화 QA(카드-적용 시점 일치·중첩/회피 경로·정지/이동/자동 회피 비교·기존 보스 회귀) 진행.

> **2026-12-21 갱신(2) — Mirror M1 균열 다양화(CMD-20261221-001, 로컬 `mirror-rework`).** 평행 3줄 → 형태 5종(불규칙·방사·분기·교차 + 평행 비교 기준), 난이도별 대표 형태, 883검사·40px 통로·브라우저 QA 22+8장. `docs/MIRROR_M1_CRACK_FORMS_20261221.md`.

> **2026-12-21 갱신 — Mirror QA·C1 수정(Beta 6.0.1 후보, 로컬) + 다음 보스 Glitch 선정.** 1단계 점검·직접 조작 QA 결과 `docs/MIRROR_QA_20261221.md`. C1 탄 수명을 원본 소멸 조건(화면 밖 ±60px)으로 복원하고 `qa:mirror-battle`을 승리·패배 시나리오로 재구성했다(로컬, push·배포 0). 다음 보스 7기준 비교로 **Glitch** 선정(GPT 승인), 1차 구현 진행 중(아래 「2026-12-21」 절).

> **2026-12-14 갱신 — Mirror 전면 개편(Beta 6.0.0).** 승찬님 지시로 미러 로스터를 C1(크로노 원형 탄막)·G1(기어 검격)·V1(보이드 특이점)·M1(고유 「깨진 거울」)로 교체했다. 원본 수치 대조·공정성 16/16·M1 40px 통로·전체 테스트 통과 · 기존 3보스 0줄 변경. 설계·구현 기록은 `docs/MIRROR_REWORK_6_0_DESIGN.md`. **사람 플레이·실기기·사운드는 여전히 미검증**이며, 난이도 세부 조정은 승찬님 실플레이 피드백 뒤로 넘겼다.

## 0. 진행 상태 표기

| 표기 | 의미 |
| --- | --- |
| ⬜ 대기 | 아직 착수하지 않음 |
| 🔄 진행 중 | 일부 구현되어 있으나 요건을 모두 만족하지 못함 |
| ✅ 완료 | 구현 + 빌드 + 실플레이 + (해당 시) PC·모바일 검증까지 마침 |
| ⚠️ 문제 발생 | 착수했으나 버그·차단 요인이 확인되어 조치가 필요함 |
| ⏸️ 중단 또는 보류 | 사용자 지시·권한·외부 요인으로 멈춤 |

원칙: **실제로 검증하지 않은 작업은 완료로 표시하지 않는다.** 검증하지 못한 항목은 상태와 함께 "미확인" 근거를 적는다.

## 0-1. 버전 규칙 (2026-12-11 사용자 확정)

CLOCK TOWER의 버전은 `MAJOR.MINOR.PATCH` 세 자리로 관리한다(사용자·GPT 확정, 2026-12-11).

| 자리 | 올리는 기준 | 예시 |
| --- | --- | --- |
| MAJOR(첫째) | 신규 보스 제작 | 3.x.x → **4.0.0**(Void) |
| MINOR(둘째) | 난이도 추가·난이도별 밸런스 조정 등 주요 콘텐츠 패치 | 4.1.0 |
| PATCH(셋째) | 자잘한 수정·버그 수정·UI·시스템 호환성 개선 | 4.0.1 → 4.0.2 |

- MAJOR가 오르면 MINOR·PATCH는 0으로 초기화하고, MINOR가 오르면 PATCH를 0으로 초기화한다.
- 버전을 올릴 때 `CHANGELOG.md`·이 로드맵·타이틀 표기·패치노트 모달의 버전을 함께 맞춘다.
- 이번 Void 배포는 신규 보스이므로 `Beta 3.13.1` → **`Beta 4.0.0`**. 2026-12-11 궤도 탄막 수정은 `Beta 4.0.1`, DB 보스 ID 확장성 개선은 **`Beta 4.0.2`**, 전환 이탈·타이머 정리는 **`Beta 4.0.3`**, 크로노 무한모드 사이클·히든 업적은 MINOR로 **`Beta 4.1.0`**, 탄환·검격 연출은 PATCH로 **`Beta 4.1.1`**, 전투 전환 일시정지·Void 안전 통로 정합은 **`Beta 4.1.2`**, 판정 경계·회전기어 통로·무한모드 곡선은 MINOR로 **`Beta 4.2.0`**.

---

## 1. 1단계 현황 조사 결과 (2026-12-11 기준, 실제 확인분)

### 1-1. 프로젝트·배포 상태

| 항목 | 확인 결과 | 근거 |
| --- | --- | --- |
| 저장소 | `surerjw/BBS` (공개), 기본 브랜치 `main` — 2026-12-11 `BBS_chrono`에서 이름 변경(1-8) | GitHub Settings 리네임, `gh repo view surerjw/BBS` |
| 로컬 체크아웃 | `/workspace/BBS_chrono`(폴더명은 그대로), `main`, 작업 트리 깨끗함, `origin` = `https://github.com/surerjw/BBS.git` | `git status`, `git remote -v`, `git pull --ff-only`(Already up to date) |
| 최신 커밋 | 게임 기준 `fc32351 Make CLOCK TOWER link preview art and copy boss-agnostic`, 문서 `a7e4d88 Add development roadmap and changelog for stage 1 survey` | `git log` |
| 주요 선행 커밋 | `df1e907`(OG 이미지·파비콘), `edb5802`, `128c9c7`, `d3bc62a`, `4e16dd6`(QA 훅 제거) | `git log -n 12` |
| 배포 | GitHub Pages `https://surerjw.github.io/BBS/` (이름 변경 후 html_url 자동 전환), https 강제, build_type=workflow | `gh api repos/surerjw/BBS/pages` |
| 최근 배포 러닝 | 2026-12-10 러닝 8건 모두 success (최신 48572141855 = fc32351) | `gh run list` |
| 배포본 = 저장소 HEAD | 타이틀 `Beta 3.11.1`, OG 태그, 무한/불가능 버튼, Supabase 기록 로드까지 일치 | 라이브 페이지 확인 |
| 기술 스택 | React 18 + TypeScript 5.5 + Vite 7 + Tailwind 3 + Canvas 2D, `@supabase/supabase-js` 2.57 | `package.json` |

### 1-2. 코드 구조 (7,279줄)

| 영역 | 파일 | 역할 |
| --- | --- | --- |
| 진입/라우팅 | `src/App.tsx`(32), `src/main.tsx` | 화면 전환(title/chrono/gearknight), BGM 전환, 난이도 전달 |
| 타이틀 | `src/components/TitleScreen.tsx`(316) | 보스 선택, 난이도 5종, 패턴 연습, 최근 기록, 설정 진입 |
| 크로노 전투 | `src/components/BossBattle.tsx`(885) | 턴제 탄막 + 반격, 4단계, 불가능 폭주, 무한모드 |
| 기어 나이트 전투 | `src/components/GearKnightBattle.tsx`(1,075) | 턴제 근접 패턴 + 반격, 4단계, 불가능 폭주, 무한모드(생존), 연습 |
| 기어 나이트 로직 | `src/game/gearKnight.ts`(446) | 4패턴(투척·회전기어·검격·톱니) 생성·진행·충돌 |
| 기어 나이트 렌더 | `src/game/gearKnightRender.ts`(1,056) | 보스·구조물 드로잉, 폭주 시 붉은 색조 |
| 크로노 로직/렌더 | `src/game/bullets.ts`(404), `render.ts`(1,048), `effects.ts`(131), `counter.ts`(156) | 탄환, 아레나·플레이어·보스, 화면 연출, 반격 타이밍 |
| 사운드 | `src/game/sound.ts`(825) | BGM 3곡 크로스페이드, 효과음, 음량/음소거 localStorage |
| 설정 | `src/lib/settings.ts`(65), `SettingsModal.tsx`(284), `SoundControls.tsx`(60) | 조이스틱 표시(auto/always/off), 화면 연출 on/off, 사운드 |
| 입력 | `src/lib/useTouchControls.ts`(56), `TouchJoystick.tsx`(63) | 터치 기기 판별, 포인터 기반 조이스틱 |
| 데이터 | `src/lib/supabaseClient.ts`(10), `src/lib/records.ts`(32) | Supabase 클라이언트, 기록 insert/select(최근 8건) |
| Void 전투 | `src/components/VoidBattle.tsx` | 중력·공간 전투, 4모드(일반·불가능·무한·연습), 판정·기록 |
| Void 로직 | `src/game/voidBoss.ts` | 특이점 중력장, 4패턴, 단계·무한 표, 폭주 시간표 |
| Void 렌더 | `src/game/voidRender.ts` | 보이드 아레나·코어·중력장·예고·탄환 |
| 닉네임 규칙 | `src/lib/nickname.ts` | 2~16자·한글/영문/숫자 규칙, NFKC 정규화, 비교키, 금칙어(서버와 동일 목록) |
| 인증 준비 | `src/lib/auth.ts` | 익명 로그인·프로필·최고 기록 동기화 준비 모듈. `AUTH_ENABLED=false`·`BEST_SYNC_ENABLED=false`로 현재 호출 없음 |
| 닉네임 UI | `src/components/NicknamePreviewModal.tsx` | 설정 창의 닉네임 미리보기(로컬 임시 저장만, 서버 저장 없음) |
| 닉네임 테스트 | `tests/nickname.test.ts` | `npm run test:nickname`으로 실행하는 단위 테스트(76건) |
| DB | Supabase migrations | `clock_tower_records` 생성, `boss_id` 확장 및 공통 ID 형식 검증(적용 완료) |

### 1-3. 이미 구현된 기능 (확인됨)

- **크로노**: 4패턴(시곗바늘·방사형·모래시계·검격), HP 기반 4단계, 반격 4회로 승리, 불가능(4단계 후 22초 폭주), 무한모드(1~3단계 반격 + 4단계 시간 역행 반복, 생존 시간 표시)
- **기어 나이트**: 4패턴(기어 던지기·회전기어·검격·기어 톱니), 4단계, 반격 4회로 승리, 불가능 폭주, 무한모드(반격 없이 4단계 순환 + 사이클마다 압박 상승), 패턴 연습(기본형/강화형)
- **공통**: 480×480 아레나, 방향키/WASD 이동, Space/클릭 반격, PC·터치 조이스틱, 화면 연출 토글, 사운드 설정 저장, 최근 전투 기록 8건 표시, OG 미리보기·파비콘, GitHub Actions 자동 배포

### 1-4. 아직 구현되지 않은 기능 (확인됨)

- 무한모드 최고 기록의 저장·표시(로컬·서버 모두 없음)
- 무한모드 기록과 일반 전투 기록의 구분(모드 컬럼 없음, 라벨 동일)
- 무한모드 종료가 `clock_tower_records`에 `defeat`로 저장되어 타이틀 목록에 "패배 · 전투 N초"로 표시(B-14)
- Void(및 Mirror/Glitch/Root) 보스 — 관련 코드 0줄, 보스 슬롯 2개는 "추가 준비 중" 자리표시자
- 닉네임 설정·중복 검사·로그인·세션 유지 — `auth` 호출, `profiles` 테이블, 닉네임 관련 코드 전무
- 자동 테스트(테스트 러너·테스트 파일 0개), typecheck/lint의 CI 연동

### 1-5. 발견한 버그·위험 요소

| 번호 | 내용 | 등급 | 근거 |
| --- | --- | --- | --- |
| B-01 | **생존 시간이 벽시계 기준**인데 게임 시간은 프레임 기준. 프레임레이트가 낮거나 탭이 백그라운드면 기록이 왜곡·조작됨 (실측: 백그라운드 13초 동안 생존 0→16초, 공격 타이머 8→7초) | 높음 | 실플레이 + 코드(`startedAtRef`, `Date.now()`) |
| B-02 | 무한모드 생존 초와 일반 전투 시간이 같은 테이블·같은 `전투 N초` 라벨로 섞임 | 중간 | 라이브 기록 목록 |
| B-03 | 최고 기록 저장·표시 없음 | 중간 | 코드 전체 검색 |
| B-04 | 무한모드에서 타이틀 복귀 시 난이도가 '보통'으로 초기화 | 낮음 | 실플레이 |
| B-05 | 헤더 단계 표시가 전환 연출(0.9초) 동안 이전 단계로 남음(메시지는 다음 단계) | 낮음 | 스크린샷 |
| B-06 | 생존 표시(내림 44초)와 패배 메시지(반올림 45초) 불일치 | 낮음 | 실플레이 |
| B-07 | `Difficulty` 타입에 `infinite`가 없어 `difficulty as Difficulty` 캐스팅으로 우회 | 중간(유지보수) | `TitleScreen.tsx` |
| B-08 | 기록 insert RLS가 `result` 값만 검사 → 익명 누구나 임의 초·하트 기록 삽입 가능 | 중간 | 마이그레이션 SQL |
| B-09 | `boss_id` CHECK 제약이 `('chrono','gearknight')`로 고정 → Void 추가 시 마이그레이션 없이는 insert 실패 | 중간(목표 2 선행) | 마이그레이션 SQL — **2026-12-11 해소**: 형식 정규식 제약(`allow_future_boss_ids_by_format`)으로 전환, 이후 보스는 추가 마이그레이션 불필요 |
| B-10 | 이 작업 환경에 node/npm이 없어 로컬 빌드·타입체크 불가, CI도 `vite build`만 수행 | 중간(검증) | `npm` 없음, `deploy.yml` |
| B-11 | 무한모드는 구조상 승리 기록이 생길 수 없음(반격 없음). 크로노 무한모드(1~3단계 반격)와 규칙 불일치 | 낮음(→ G1-01에서 확정: 기어=생존 전용, 크로노=기존 규칙 유지) | 코드 |
| B-12 | 크로노는 반격 직후 0.9초 동안 이전 공격 패턴이 재개되고 이동 속도가 2.6으로 떨어진다(기어 나이트는 `transition` 오버레이로 차단) | 중간(공정성) | `BossBattle.tsx` `attackBoss`→`dealDamageToBoss`(setTimeout 900ms) + 루프 bossTurn 분기 |
| B-13 | 무한모드 진행 표기가 보스별로 달라(기어 `사이클 N · M단계` / 크로노 `4단계 · 반복 N`) 기록 스키마의 공통 필드 기준이 없음 | 낮음(설계) | 두 HUD |
| B-14 | 무한모드 종료가 `clock_tower_records`에 `defeat`로 insert되어 타이틀 목록에서 승/패 의미가 왜곡되고 일반 전투와 섞임(B-02의 실제 증상) | 중간 | 두 `damagePlayer`의 `saveRecord` |
| B-15 | 무한모드 중도 이탈 시 기록 규칙이 코드·문서에 없음 | 낮음 | 코드·문서 |

### 1-6. 권한·연결 상태

| 대상 | 상태 | 근거 |
| --- | --- | --- |
| GitHub 저장소 읽기/쓰기/푸시 | **가능** (viewerPermission=ADMIN), `git pull`/`gh` 정상 | `gh repo view`, 실제 pull |
| GitHub Pages 배포 | **가능** — workflow 기반, 최근 배포 전부 success | `gh api .../pages`, `gh run list` |
| Actions secrets 목록 조회 | **불가(403)** — GitHub App 권한 범위 밖. 단 배포 성공 + 라이브 DB 조회로 `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` **설정됨을 추정** | `gh api .../actions/secrets` |
| Supabase 대시보드 세션 | **가능** — org `cheksjxornllrnusafra` → 프로젝트 `mzuqlnajrxugutqdvnoi`(ap-northeast-1, nano, Free, DB 27MB) Table Editor·SQL Editor·Auth 메뉴 접근됨. 이번 단계는 조회만 함 | 브라우저 접속 |
| Supabase 익명 API | SELECT·INSERT 동작(플레이 기록 저장·표시 확인) | 라이브 페이지 |
| 실제 플레이 테스트(PC) | **가능** — 키보드 이동 확인(플레이어 x 좌표 변화 실측 완료) | 실플레이 |
| 모바일 뷰포트/터치 기기 | **불가(부분)** — 이 브라우저에 뷰포트 에뮬레이션 없음. 조이스틱을 '항상 표시'로 두고 포인터 입력으로 이동 반영까지만 확인 | 실측 |
| 로컬 빌드/타입체크 | **가능(2026-12-11 변경)** — node 22를 `/workspace/.node`에 내려받아 설치. `npm run typecheck`·`eslint`·`vite build` 모두 실행 확인 | 셸 실측 |

> **B-01·B-03·B-04·B-06·B-07·B-10·B-14 상태 갱신(2026-12-11 S0~S4)**: B-01은 프레임 기반 게임 시간으로 측정을 교체(탭 전환 일시정지는 미검증), B-03은 로컬 최고 기록으로 완료(서버는 N3 이후), B-04는 타이틀이 직전 난이도 선택을 복원하도록 수정, B-06은 `formatDuration` 단일화로 해소, B-07은 `BattleLaunch` 도입으로 해소, B-10은 CI typecheck 추가로 해소, B-14는 무한 런의 전투 기록 쓰기 차단으로 해소. B-02·B-05·B-08·B-09·B-11·B-15는 남아 있다(B-02는 로컬 화면 분리 표시로 완화).
>
> **B-09 상태 갱신(2026-12-11 Void 1차)**: 제약 확장 계획서 `docs/DB_MIGRATION_PLAN.md`(개정 3판)와 실행 SQL을 저장소에 올렸고, 앱은 `VOID_DB_ENABLED=false`로 Void DB 저장을 차단(로컬 기록 폴백). **제약 자체는 아직 그대로**이며 승찬님 승인 후에만 실행한다.

### 1-7. 저장소 문서 상태

`docs/` 디렉터리는 이번에 새로 만들었다. 기존에는 진행표·변경 기록 문서가 없었고, 프로젝트 메모는 `.bolt/memory.md`에만 있었다.

### 1-8. 저장소 이름 변경 (2026-12-11)

| 항목 | 결과 | 근거 |
| --- | --- | --- |
| 변경 | `surerjw/BBS_chrono` → `surerjw/BBS` (공개 유지) | GitHub Settings → General → Rename |
| API 리네임 | `gh repo rename`·`PATCH repos/...` 모두 `403 Resource not accessible by integration`(GitHub App 토큰에 저장소 설정 변경 권한 없음) → 브라우저의 사용자 GitHub 세션으로 실행 | `gh` 출력 |
| 옛 주소 | `surerjw/BBS_chrono`는 GitHub이 새 이름으로 리다이렉트 | `gh api repos/surerjw/BBS_chrono` → `surerjw/BBS` |
| remote | `origin` = `https://github.com/surerjw/BBS.git`, `git pull --ff-only` Already up to date | `git remote -v`, `git pull` |
| Pages | html_url `https://surerjw.github.io/BBS/`로 자동 전환, build_type=workflow 유지 | `gh api repos/surerjw/BBS/pages` |
| 코드 반영 | `vite.config.ts` base `/BBS/`, `index.html`의 og:url·og:image·twitter:image를 `/BBS/` 기준으로 수정 | 이 커밋 |
| 남은 것 | 저장소 About의 Website 링크가 아직 `bbs-chrono.vercel.app`(Vercel 배포) | 저장소 About |

### 1-9. S0~S4 구현·검증 기록 (2026-12-11, UI `Beta 3.12.0`)

| 단계 | 구현 | 상태 |
| --- | --- | --- |
| S0 | `.github/workflows/deploy.yml`에 `npm run typecheck`를 `vite build` 앞에 추가 | ✅ 완료 |
| S1 | `src/game/modes.ts`(BossId·RunMode·BattleLaunch·modeRules·formatDuration·toLaunch/toOption), `BossId`를 `src/game/types.ts`로 이동, `App.tsx` launch 단일 상태, `TitleScreen`이 `BattleLaunch`를 넘김, 두 전투 컴포넌트가 `launch` prop 사용 | ✅ 완료 |
| S2 | `src/lib/gameClock.ts`(프레임 계측·일시정지), 두 전투에 `advance(inPlay && !frozen)`, `visibilitychange` 자동 일시정지 + `paused` 오버레이 + 재개 시 90프레임 무적, `formatDuration` 단일 표기 | ✅ 완료(탭 전환만 미검증) |
| S3 | `src/lib/bestRecords.ts`(봉투·엔트리·비교·손상 대응·메모리 폴백·sync 필드), 단위 테스트 10건 | ✅ 완료 |
| S4 | 무한 종료 시 `submitRun`, 일반·불가능만 `clock_tower_records` 저장, 연습 미저장, 타이틀·보스 선택·HUD·결과 표시, 무한 중도 이탈 2단계 확인 | ✅ 완료 |

- **커밋**: `59c0a43`(S1~S4 게임 코드), `b010642`(CI typecheck, GitHub 웹 커밋 — App 토큰 `workflows` 권한 없음)
- **CI**: 러닝 48664575401 — Typecheck ✅ → Build ✅ → Pages Deploy ✅
- **로컬 검증**: node 22를 내려받아 설치 후 `npm run typecheck`·`npx eslint src`(오류 0)·`vite build` 통과. 타입 오류를 일부러 넣어 `tsc` exit 2가 되는 것도 확인
- **라이브 검증**(원격 Chrome, 약 30fps): 기어 무한 39초·2사이클 2단계 / 크로노 무한 26초·반복 1 저장·새로고침 유지, 무한 런의 `clock_tower_records` INSERT 0건, 일반 패배 1건 `전투 12초` 저장, 불가능 1단계 창 9초, 연습 저장 없음, 이탈 2단계 확인, 콘솔 오류 0건
- **미검증**: 실제 탭 전환 시 자동 일시정지(원격 브라우저가 `visible` 유지), 불가능 최종 폭주, 모바일 실기기
- **GPT 검수**: S0~S4 핵심 통과, 시간 계측은 프레임 기준 설계 유지 승인, P1(백그라운드)·불가능 폭주는 미검증으로 이관, S5 진행 승인, "게임 진행 프레임 기준(60fps 환산)" 표기 제안 수용

### 1-10. G1-03~G1-06 구현·검증 기록 (2026-12-11, UI `Beta 3.13.1`)

| 단계 | 구현 | 상태 |
| --- | --- | --- |
| G1-03 | `src/game/gearKnightCurve.ts` 신규(1~12사이클 표·상한·13+ 재사용·10사이클 이후 구성 회전), 던진 기어 동시 16개 상한 | ✅ 완료(표·라이브 사이클 1 적용 확인) |
| G1-04 | `gearCycleBurst`·`drawCycleBanner`·`drawCycleAura`·`gearCycle` 효과음·사이클 5색, B-05 전환 시작 시 헤더 갱신 | 🔄 CYCLE 1·B-05 라이브 확인, CYCLE 2+ 미검증 |
| G1-05 | 변형 4종(역방향 회전기어·2방향 교차 투척·검격 2연타·곡선 귀환) + 사이클별 배치·단계 구성 회전 | 🔄 엔진·공정성 단위 검증, 인게임 미검증 |
| G1-06 | `CYCLE N` 칩·단계 4칸·생존/최고·최고 대비 바·도달/최고 도달·돌파 알림(3.2초)·결과 화면 최고 도달 | 🔄 데스크톱 라이브 확인, 좁은 화면 미검증 |

- **커밋**: `7d17d01`(G1-03~06 구현), `0ff6e41`(GPT 검수 반영 — 검격 2연타 경고 구분, 기어 동시 수 상한, HUD 돌파 알림 1회 표시)
- **CI**: 러닝 48668150770(`7d17d01`)·48670776030(`0ff6e41`) 모두 Typecheck ✅ → Build ✅ → Pages Deploy ✅
- **로컬 검증**: `/workspace/.node`의 node 22로 `npm run typecheck`·`npx eslint src`(오류 0, 기존 BossBattle 경고 1건 유지)·`vite build` 통과. `src/game` 모듈을 esbuild로 번들해 헤드리스 단위 테스트 **17건** 통과(`/workspace/tmp-test/gearknight-curve.test.mjs`): 표 상한·단조·13+ 재사용, rotor+slash 동시 금지(1~40사이클), 회전기어 시 변형 차단, 4단계 구성 회전, 역방향 스윕, 안전 통로 41도, 교차 투척 정면 간격, 검격 2연타 발사·`echo` 표식, 곡선 귀환 편차·복귀, 투척 수 상한.
- **라이브 검증**(`https://surerjw.github.io/BBS/?v=6`, Beta 3.13.1): `CYCLE 1` 배너·사이클 색 테두리·상단 눈금 렌더 확인, HUD 스트립(칩·단계 칸·생존/최고·`최고 대비` 바·도달/최고 도달) 확인, 전환 시 헤더·메시지 동시 갱신(B-05) 확인, 패배 결과 화면의 생존·도달·최고 기록·최고 도달 표시 확인. 무한 런 4회 모두 19~21초(1사이클 3단계)에서 종료 — **사이클 2 미도달**.
- **미검증으로 남긴 이유**: 이 원격 QA 브라우저는 키를 누르고 있을 수 없고 1회 입력이 게임 2프레임(약 5.5px)만 이동시켜 실제 플레이 속도의 약 15%다. 게임 난이도 문제가 아니라 입력 환경 제약이며, 스크립트로 키 이벤트를 주입하는 우회는 도구가 차단한다. 따라서 `CYCLE 2` 이상 전환 연출·변형 패턴의 인게임 회피 가능성·후반 밸런스는 **미검증**이다.
- **GPT 검수**(`배치 검수 의견` 스레드): **Beta 3.13.0 조건부 승인, 다음 배치 진행 가능**. ① (c) 미검증 유지 후 진행 권고 ② 상한값(1.20/1.16/70f/630f/추가 투척 3) 승인 ③ 10사이클 이후 구성 회전 적극 찬성 ④ 변형 진입 시점(2·3·4·7사이클) 승인 ⑤ 검격 2연타는 피해·간격 유지하고 **경고를 시각적으로 구분**할 것(P0) ⑥ HUD 진행 바는 '최고 대비'임을 명시하고 돌파 표시는 1회·짧게. P0·HUD 지적은 `0ff6e41`에서 반영(두 번째 검격 장미색 점선·갈매기 표식·발사 직전 재강조, 기어 동시 수 상한 16, 돌파 알림 3.2초 1회).
- **GPT 지적 반영 확인(P1)**: ① '한 단계에 새 변형 하나만' — 변형 첫 등장을 사이클×단계로 전수 검사한 결과 `twinThrow`(2사이클 1단계) → `slashEcho`(3사이클 2단계) → `rotorReverse`(3사이클 4단계) → `curvedReturn`(4사이클 1단계)로 각각 다른 단계에서만 처음 등장한다(같은 단계에 새 변형 2개 없음). ② 전환 대기 하한 — 표의 최소값이 740ms로 '0.74초 이하 금지'를 지킨다. ③ 변형은 모두 기존 4패턴의 변형이며 새 공격 종류를 추가하지 않았다.
- **남은 것**: 사이클 2~4 실플레이(전환 연출·변형 회피·밸런스), 모바일 좁은 화면 HUD, 불가능 최종 폭주, 탭 전환 일시정지.

---

### 1-11. Void 1차 구현·검증 기록 (2026-12-11, UI `Beta 4.0.0`)

| 단계 | 구현 | 상태 |
| --- | --- | --- |
| V2-01 | 설계 확정(4패턴·중력 상한·압축 수치·폭주 5구간·무한 곡선). GPT 검토: 핵심 콘셉트·4패턴 **승인**, 중력 조건부 승인(속도 누적 금지·최소 거리), 압축 수치 조정, 무한은 13사이클 이후 상한+조합 회전 | ✅ 완료 |
| V2-02 | `BossId`에 `void` 추가(`types.ts`), 타이틀 보스 카드 `신규` 태그·보스 선택 3번째 자리, `BossPortrait`가 `drawVoidCore`로 초상 렌더, 패턴 연습(4패턴), 패치노트 항목. **DB 제약은 미적용** — `VOID_DB_ENABLED=false` 가드 + `saveRecord()` 내부 이중 차단 | 🔄 진행 중(DB 승인 대기) |
| V2-03 | `src/game/voidBoss.ts` — 특이점 중력장(프레임당 변위, `(200/max(d,48))²` 정규화, 벡터 상한 1.2px/f), 중력 반전 척력, 탄환 장(curving), 안전 영역 계산 | 🔄 진행 중 |
| V2-04 | 4패턴: 특이점 붕괴(2초 예고·4방향 안전 통로·예고 반경=판정), 중력 반전(1.2초 예고 후 2.5초), 궤도 탄막(이동 코어·2바퀴 후 접선 발사), 공간 압축(수축 3.2초·유예 0.9초·확장 1.2초, **판정=플레이어 중심점**) | 🔄 진행 중 |
| V2-05 | 불가능 4단계 후 22.9초 폭주(Beta 4.2.6) — 5구간(붕괴+반전 → 궤도 폭풍 → 예고 30f + 압축 414f 완결 → 전 패턴 → 마지막 붕괴), **1·4·5구간 붕괴 폭발 복구(재발동 하한 121f)**, 종료 시 섬광·효과음 예고 후 마지막 반격 | 🔄 진행 중(실플레이 미검증) |
| V2-06 | 무한: 반격 없이 4단계 순환, 1~12 사이클 표(공격 창 450→594f, 흡인 1.0→1.06, 탄환 +4 상한, 압축 0.34→0.5, cadence 1.0→0.85), 13+는 12행 재사용 + 패턴 조합 회전, 생존 시간·도달은 `bestRecords` | 🔄 진행 중(1사이클 라이브) |
| V2-07 | `src/game/voidRender.ts` — 별·방사 격자 아레나, 강착 원반·렌즈 아크 코어, 중력장 등심선, 예고 갈매기(테두리), 안전 영역 마스크, 색수차는 코어 주변에만. 전용 SFX 9종 + BGM `public/audio/void.mp3`(89초) | 🔄 진행 중 |
| V2-09 | 헤드리스 엔진 테스트 **93건** 통과, 라이브에서 보통·무한·연습(공간 압축) 플레이 | 🔄 진행 중 |

- **커밋**: `6629fa2`(Void 구현 일체), `84193ff`(중력 반전 예고 갈매기), `a7e45fb`(무한 탄환 +4 상한·13사이클 조합 회전), `8922b41`·`5fbca55`(DB 계획서 3판), 문서 커밋.
- **CI**: 러닝 48673976869 등 Typecheck ✅ → Build ✅ → Pages Deploy ✅
- **로컬 검증**: node 22로 `npm run typecheck`·`npx eslint src`(오류 0, 기존 `BossBattle.tsx` 경고 1건 유지)·`vite build` 통과.
- **엔진 단위 테스트 93건**(esbuild로 `src/game` 번들 후 node 실행, 저장소에는 미포함): 난이도별 중력 상한(최대 1.2)·플레이어 속도 2.6 미만, 코어 근접 포화, 붕괴 4방향 통로 유지, 탄환 위치 판정·12px 이탈 무피해, 궤도 회전 후 접선 발사, 압축 수축 폭(최소 가로 190px)·유예 54프레임·영역 안 무피해, 무한 표 단조·13+ 재사용·흡인 1.06 이하·탄환 +4 이하, 폭주 1320프레임·구간 1~2패턴, 2000프레임×4난이도 예외 0·탄환 상한.
- **라이브 검증**(`https://surerjw.github.io/BBS/?v=void1`, Beta 4.0.0): 보스 선택에 `보이드 신규` 카드, 초상 렌더, 난이도 5종. 보통 1판 — 1단계 붕괴+반전 동시 발동, 중력에 플레이어가 실제로 끌림, 반격 후 2단계 궤도+붕괴 전환, 패배 시 로컬 기록 생성. 무한 1판 — `CYCLE 1` 배너·HUD(생존/최고·도달) 동작, 패배 후 `11초·1사이클 2단계` 최고 기록 저장·타이틀 표시. 연습(공간 압축) — 안전 영역 수축·모서리 브래킷·바깥 마스크 렌더. **DB에는 void 행 0건**(가드 확인, 총 134건 유지).
- **미검증**: ① 4단계 조합과 불가능 폭주 실플레이(원격 QA 브라우저는 키를 계속 누를 수 없어 1~2단계에서 사망) ② 2사이클 이상 무한 ③ 모바일 실기기 조작·좁은 화면 ④ 실기기 사운드(효과음·BGM 밸런스) ⑤ 마이그레이션 SQL 실제 실행(승인 전).
- **DB 계획서**: `docs/DB_MIGRATION_PLAN.md`(개정 3판) — 7항목·승인 표시란, 실제 제약 이름 `clock_tower_records_boss_id_check`, 134건 현황, Free 플랜 자동 백업 없음 → 수동 스냅숏+파일 백업, 전제조건·사후검증 DO 블록, 잠금 기반 롤백. GPT 검토 1·2차 지적 반영, **실행 승인은 승찬님 대기**.

---

### 1-12. Chrono 무한모드 사이클 · 히든 업적 구현·검증 기록 (2026-12-11, UI `Beta 4.1.0`)

| 단계 | 구현 | 상태 |
| --- | --- | --- |
| CMD-008 D1 | 사이클당 반격 1회(C안). 3단계 공격 창 종료 후 반격 270프레임, 4단계는 반격 없이 역행 | ✅ 완료(라이브 확인) |
| CMD-008 D2·D3 | 사이클 표 창 길이 450→630프레임, 웨이브 간격 96→78, 탄속 배율 1.00 고정 | ✅ 완료(라이브 1·2사이클) |
| CMD-008 D4 | 1~6사이클 기존 조합, 7사이클부터 신규 조합 4종, 12사이클 4단계 ABCD | ✅ 완료(단위 테스트) |
| CMD-008 D5 | 12사이클 4단계 창 종료 직후 12클리어 이벤트 1회 | ✅ 완료(단위 테스트, 라이브 실획득 미검증) |
| CMD-008 D6 | `reachVersion` 기록 호환(`N사이클 M단계` / `구 기준`) | ✅ 완료(단위 테스트·라이브 표시) |
| CMD-007 A1~A3 | 기어 나이트 내부 원반(103px) 누적 10.0초, 피해 이후 구간만 무효 | ✅ 구현·단위 테스트 |
| CMD-007 A4·A5 | 보이드 120~170px·7.5초·어려움 전용·무피격 | ✅ 구현·단위 테스트 |
| CMD-007 A6 | 신규 localStorage 키 전용 저장, DB·기존 기록 무접촉 | ✅ 완료 |
| 히든 업적 표시 | 결과 패널 한 줄, 타이틀 해금 목록(획득 전 미노출) | 🔄 구현 완료 / 라이브 획득 미검증 |

- **구현 파일**: `src/game/chronoCurve.ts`, `src/game/achievementTrackers.ts`, `src/lib/achievements.ts`, `BossBattle.tsx`, `GearKnightBattle.tsx`, `VoidBattle.tsx`, `gearKnight.ts`(`gearRotorAt`), `bullets.ts`(명시 조합 인자), `modes.ts`(`formatReach` 4번째 인자), `bestRecords.ts`(`reachVersion`).
- **테스트**: `npm run test:chrono` 404건·`npm run test:achievements` 51건·닉네임 76건 통과. typecheck 통과, eslint 오류 0(기존 경고 1건), build 성공.
- **라이브 검증**(`https://surerjw.github.io/BBS/`, Beta 4.1.0): CYCLE 1 배너·1→2→3단계·반격 창·4단계 창(9초)·시간 역행·`2사이클 · 1단계` 진입·패배 결과 `생존 42초 · 2사이클 1단계`·최고 기록 갱신. 콘솔 오류 0건.
- **미검증**: 11→12·12→13 라이브 전환과 12사이클 풀런(약 8.9분), 12클리어 업적 실획득, 히든 업적 3종 실획득·타이틀 목록 표시, 실제 모바일 실기기(터치·좁은 화면).
- **CI**: 커밋 `a7e4a6f` run 48735477772 Typecheck·Build·Pages Deploy 성공, 후속 문구·HUD 정리 `bb2bfd4` run 48736192780.
- **GPT 검수(2026-12-11)**: 4단계 사이클 구조·반격 1회·탄속 1.00 유지 승인. 웨이브 78프레임은 실플레이 후 필요 시 84로 완화(12사이클 4단계만), 업적 임계값 10.0/7.5초는 유지 후 실획득 확인, 구 기록 표기 유지. 후속으로 12클리어 업적의 결과 유형(`victory` → `milestone` 분리) 정리 권장.

---

### 1-13. Chrono 탄환 · Gear Knight 검격 연출 기록 (2026-12-11, UI `Beta 4.1.1`)

- 지시: `CMD-20261211-010`(렌더링/시각 연출 전용). 공격 판정·hitbox·공격 시간표·피해량·밸런스 변경 금지.
- 구현 커밋 `536842d`, Actions run 48739534182(Typecheck·Build·Pages Deploy success). 라이브 `Beta 4.1.1`.
- **불변 검증**: `git diff 207d823 536842d`에서 `bullets.ts`·`gearKnight.ts`·`types.ts`·`gearKnightCurve.ts`·`chronoCurve.ts`·`BossBattle.tsx`·`VoidBattle.tsx` 변경 0줄. `bullets.ts`·`gearKnight.ts`는 blob 해시까지 동일.
- **Chrono 탄환**(`src/game/render.ts` `drawBullets`): kind별 도형을 분리(`drawHandBullet`/`drawGearBullet`/`drawHeavyBullet`/`drawSandBullet`)하고 공통 `bulletHalo`를 둔다. 실루엣 최대 반경은 기존과 같거나 작게 유지(hand 1.5r, gear r+3.5, heavy 1.04r, sand 1.02r). 탄환별 gradient·shadowBlur 제거 → 200발 기준 소프트웨어 렌더러 13.889→11.319ms.
- **검격 연출**(`src/game/gearKnightRender.ts`): `SlashAttack` 폭(`width`)과 같은 두께의 칼날을 띠 안에 그린다. 예고는 빛의 검(외곽·첫날 모서리·금장 척추·기어 문장·가드), 발사는 강철 날 + 5프레임 wipe + 쓸고 간 앞단의 흰 절단면·스파크. `residue`가 끝날 때까지 전폭 발광과 ±`width/2` 경계선을 유지한다(경계선이 사라지지 않음).
- **2연타 구분**: `echo` 검격은 칼 대신 세워진 톱니 행렬(`drawUprightGearRow`)이 띠 폭을 채우고 칼자국을 따라 굴러간다. 첫 검격이 끝나는 `windup<=54`부터 밝아진다. `drawGearStructures`는 (예고 칼→예고 톱니→발사 칼→발사 톱니) 순으로 그린다.
- **기사 자세**: `drawGearKnightBoss`에 선택 인자 `slashes`를 추가해 windup 마지막 24프레임에 검을 들어 올리고 발사 후 18프레임에 내리친다(금빛 궤적 포함). `BossPortrait` 호출은 인자를 넘기지 않아 기존과 동일.
- **GPT 상의**(「게임 연출 설계 조언 (9)」): 세 방향 승인, 지적 사항(전폭 경계 유지·이동은 장식·gradient/shadow 제거)을 그대로 반영.
- **미검증**: `slashEcho` 2연타의 라이브 스크린숏(무한모드 5사이클 이후에만 등장 — 오프라인 동일 상태 렌더로 대체), 실제 모바일 실기기·발열.
- 증거: `handoffs/✨-chrono-탄환-gear-knight-검격-연출-개선/evidence/`(before-after, 프레임별 렌더, 라이브 스크린숏).
- **후속(GPT 최종 검수 권장, 다음 PATCH)**: 강화 2타 톱니 반경을 약 10% 줄여(`half*0.72` → `half*0.65` 수준) 띠 경계선과 여백을 둔다. 경계선·띠 자체 발광은 유지하고 이동·회전·발사 타이밍은 건드리지 않는다(`Beta 4.1.1`은 배포 상태 유지).

## 2. 목표 1 — Gear Knight 무한모드 완성

**목표 정의**: 생존 시간 기록, 점진적 난이도 상승, 기존 패턴 조합·강화·변형, 4단계 반복의 독자 연출, 단계·반복 횟수 표시, 공정한 난이도 곡선, 최고 기록 표시·저장, 장시간 생존 검증.

**현재 구현 상태(요약)**: 생존 시간 측정·사이클 순환·사이클별 압박 파라미터·단계/사이클 표시는 구현되어 있으나, **기록 정확성(B-01)·기록 구분(B-02)·최고 기록(B-03)·독자 연출·장시간 검증**이 빠져 있다.

### G1-01. 무한모드 규칙·기록 데이터 모델 확정

- **작업 목적**: 코드를 더 고치기 전에 "무한모드의 승리/종료/기록" 정의를 확정해 이후 작업이 흔들리지 않게 한다.
- **구현 내용**:
  - 무한모드 종료 조건(하트 0 = 종료), 반격·승리 여부(현재는 반격 없음 → 유지/추가 결정), 크로노 무한모드와 규칙 통일 여부 결정
  - 기록 스키마 설계: `mode`(normal/impossible/endless/practice), `survival_seconds`, `cycle`, `stage`, `version` 등 컬럼 추가안과 기존 `maze_seconds` 호환(기존 행은 normal로 간주)
  - 최고 기록 정의(보스·모드별 best survival_seconds) 및 노출 위치(타이틀/전투 HUD/결과 화면)
- **확정 내용(2026-12-11 사용자 확정)**: ① 기어 나이트 무한모드 = 생존 전용 유지(반격·승리 없음, 생존 시간 + 도달 사이클·단계 기록) ② 크로노 무한모드 = 기존 반격 규칙 유지(1~3단계 반격, 4단계 역행 반복으로 승리 불가) ③ 최고 기록 = 1차 localStorage·보스/모드별·재접속 유지, 로그인 후 서버 확장 가능한 구조 ④ DB 변경 = 사전 승인제
- **설계 요약(2026-12-11)**: 모드 4종 `normal`/`impossible`/`endless`/`practice`(난이도와 분리, `BattleLaunch` 하나로 전달) · 무한모드 종료는 하트 0뿐이고 무한/연습은 `clock_tower_records`에 쓰지 않고 `bestRecords`에만 기록 · `localStorage` 키 `clocktower.records.best.v1`, 봉투 `{schemaVersion, updatedAt, records[]}`, 엔트리 `{bossId, mode, difficulty, metric, survivalMs, survivalSeconds, cycle, stage, hpLeft, outcome, achievedAt, updatedAt, schemaVersion, synced, syncId, syncedAt}` · 비교는 `survivalMs` → `cycle` → `stage` 순, 동률이면 기존 유지(새 `syncId` 미발급) · 손상 JSON은 `.backup` 보존 후 재시작, 상위 `schemaVersion`은 읽기 전용 · 서버 확장은 `syncId` 유니크 + 멱등 업로드 후 같은 비교 함수로 병합
- **선행 작업**: 없음 (1단계 조사 완료 상태에서 바로 착수)
- **테스트 항목**: 확정안 문서화(완료), 기존 기록이 새 스키마에서 손실 없이 읽히는지(코드 반영 후 리허설)
- **현재 상태**: ✅ 완료 (S1·S3·S4로 구현·배포·라이브 검증. 기록은 보스·모드·난이도 키로 분리, 손상 대응·비교 규칙 단위 테스트 10건 통과)
- **완료 여부**: 완료 (2026-12-11, 커밋 `59c0a43`, UI `Beta 3.12.0`)

### G1-02. 생존 시간 측정을 게임 시간 기준으로 정정

- **작업 목적**: 기기 성능·탭 전환으로 기록이 왜곡되는 문제(B-01)를 없애 기록의 공정성을 확보한다.
- **구현 내용**:
  - `Date.now()` 차분 대신 **게임 루프가 진행한 프레임 수**(또는 일시정지 시 멈추는 누적 시간)를 생존 시간으로 사용
  - 탭 비활성/`visibilitychange` 시 게임 시간 정지 규칙 정의(일시정지 UI 또는 자동 정지)
  - 표시(내림)와 결과 메시지(반올림)의 기준 통일(B-06)
  - 프레임레이트 변동 시에도 난이도 곡선이 시간 기준으로 일관되게 유지되는지 확인
- **설계(2026-12-11)**: `frames × 1000/60` 누적 clock(히트스톱·전환·일시정지 프레임 제외, 판정이 모두 프레임 기준이므로 기기 간 공정) · `visibilitychange` 자동 일시정지 후 수동 재개 · HUD·결과·저장이 모두 `formatDuration(ms)` 하나를 사용
- **선행 작업**: G1-01
- **테스트 항목**: 60fps·30fps 환경에서 같은 조작으로 유사한 기록이 나오는지 / 백그라운드 10초 후 복귀 시 생존 시간이 증가하지 않는지 / 결과 메시지와 HUD 숫자 일치
- **현재 상태**: 🔄 진행 중 (S2로 프레임 기반 계측·`formatDuration` 통일·`visibilitychange` 일시정지 구현·배포. 실제 탭 전환에서 hidden 이벤트가 발생하는 환경이 없어 **자동 일시정지·재개 90프레임 무적은 미검증**. 백그라운드 10초 동안 게임 시간 +1초로 왜곡은 없음 확인)
- **완료 여부**: 미완료 (탭 전환·모바일 실기기 검증 필요)

### G1-03. 난이도 곡선 파라미터 표화 및 상한 정리

- **작업 목적**: 사이클별 상승폭을 한 곳에서 조절할 수 있게 하고, 갑작스러운 난이도 점프를 없앤다.
- **구현 내용**:
  - 현재 흩어져 있는 값(`endlessMods`, `endlessThrowInterval`, `attackDurationFor`, `enhancedSlash` 진입 사이클)을 **사이클별 파라미터 표**로 통합
  - 사이클별 목표치 명시(투척 수, 톱니 수, 이동/회전 속도, 공격 창 길이, 강화 검격 진입 시점)
  - 상한(현재 speedScale 1.2, rotorSpinScale 1.16, throwInterval 70 등)을 근거와 함께 재검토
- **실측(2026-12-11)**: 코드에서 계산한 사이클 1~13 표를 확보. 9사이클에서 속도 1.20·회전 1.16·투척 간격 70f·공격 창 630f·추가 투척 3에 모두 도달한 뒤 완전 정체하고, 4단계 구성은 전 사이클 `['rotor','throw']` 고정 → 수치만으로는 새로움이 없다(→ G1-05)
- **선행 작업**: G1-02
- **테스트 항목**: 사이클 1→6 구간의 파라미터 표와 실제 인게임 수치 일치, 급격한 변화 구간 없는지 육안·로그 확인
- **구현(2026-12-11, Beta 3.13.0)**: `src/game/gearKnightCurve.ts` 신규 — `EndlessCycleRow`(cycle, attackDuration, throwInterval, transitionMs, speedScale, rotorSpinScale, extraThrows, extraChain, extraChainShots, enhancedSlash, stage2Patterns, variants, label)로 1~12사이클 명시 표, 13+는 12행 재사용. `endlessMods`·`endlessThrowInterval`·`attackDurationFor`·강화 검격 진입이 표 하나로 통합됨. 상한: speedScale 1.20 · rotorSpinScale 1.16 · throwInterval 70f · attackDuration 630f · extraThrows 3(근거를 파일 주석에 기재). 10사이클 이후 정체 방지: 2단계 동시 패턴 2→3, 전환 대기 900→740ms, 4단계 구성 3종 회전. 화면에 남은 던진 기어가 16개를 넘으면 추가 투척을 멈추는 상한 추가(GPT 검수 후속).
- **테스트 결과**: 헤드리스 단위 테스트로 1~12 표·13+ 재사용·상한·단조 증가·10사이클 이후 수치 정지 확인. 라이브에서는 사이클 1 구간이 표 값(공격 창 450f = 단계 7.5초)으로 동작함을 확인. **사이클 2+ 값은 인게임 미검증**(단위 테스트만).
- **현재 상태**: ✅ 완료 (표 통합·빌드·라이브 사이클 1 적용 확인)
- **완료 여부**: 완료 (2026-12-11, 커밋 `7d17d01`·`0ff6e41`, UI `Beta 3.13.1`)

### G1-04. 4단계 반복의 독자 연출

- **작업 목적**: "단순 반복"처럼 보이지 않게 사이클 전환을 플레이어가 인지할 수 있게 한다.
- **구현 내용**:
  - 사이클 시작 연출(전용 배너/사이클 번호 대형 표시, 색조·배경 변화, 전용 효과음)
  - 단계 전환 연출과 사이클 전환 연출의 구분(현재는 동일한 `gearPhaseBurst`)
  - 보스 외형·아레나 장식이 사이클에 따라 변하는 단계적 변화(예: 폭주 색조의 단계적 상승)
  - 전환 중 헤더 표기 지연(B-05) 해소
- **설계(2026-12-11)**: 사이클 전용 `gearCycleBurst`(대형 `CYCLE N` 배너 + 색조 단계 변화 + 전용 효과음)를 단계 전환과 분기, `cycleTint`는 그리기에만 적용(충돌 판정 불변), B-05는 전환 시작 시점에 `setStageNo`/`setCycle` 호출로 해소, 크로노에도 `REPEAT N` 연출 추가
- **선행 작업**: G1-03
- **테스트 항목**: 사이클 2·3 전환에서 연출이 실제로 구분되어 보이는지, 전환 중 조작·피격 판정이 멈추는지, 연출이 모바일에서 프레임 저하를 일으키지 않는지
- **구현(2026-12-11)**: `gearCycleBurst`(사이클 색 3중 충격파·프리즈), `drawCycleBanner`(화면 중앙 `CYCLE N` 띠·색선·서브라벨, 78프레임), `drawCycleAura`(사이클 색 테두리·모서리 브래킷·상단 12칸 눈금), 사이클별 5색 순환(`cycleAccent`), 전용 효과음 `gearCycle`(상승 2음+금속 여운, 900ms 쿨다운) 신규. 단계 전환은 기존 `gearPhaseBurst`/`gearPhase` 유지로 구분. B-05는 `advanceEndless`·`dealDamageToBoss`에서 전환 시작 시점에 `setStageNo`/`setCycle` 호출로 해소.
- **테스트 결과**: 라이브에서 `CYCLE 1` 배너·사이클 색 테두리·HUD 칩 렌더 확인(스크린숏). B-05는 전환 메시지(`3단계 — …`)와 헤더(`사이클 1 · 3단계`)가 같은 화면 스냅샷에서 일치함을 확인. **`CYCLE 2` 이후 전환은 라이브 미도달**(아래 1-10 참고), 코드·단위 테스트로만 확인.
- **현재 상태**: 🔄 진행 중 (연출·B-05 구현·사이클 1 라이브 확인, 사이클 2+ 전환 미검증)
- **완료 여부**: 미완료 (사이클 2 이상 실플레이 1회 필요)

### G1-05. 무한모드 전용 강화·변형 패턴

- **작업 목적**: 기존 4패턴의 조합만으로는 후반 사이클의 새로움이 부족하므로, 무한모드에서만 나타나는 변형을 추가한다.
- **구현 내용**:
  - 변형 후보(공정성 검토 후 채택): 역회전 회전기어, 2방향 교차 투척, 톱니-회전기어 연동(톱니가 회전기어 안전 통로를 지나감), 검격 잔상 2연타, 투척 기어 귀환 궤도 변화
  - 변형별 등장 사이클·조건 정의 및 `GearMods` 확장
  - 회전기어와 검격 동시 사용 금지 규칙(`withRotorFairness`) 유지 확인
- **선행 작업**: G1-03, G1-04
- **테스트 항목**: 변형 패턴마다 예고-공격 일치, 회피 공간 확보, 겹침 시 생존 가능성, 모바일 판정 여유
- **구현(2026-12-11)**: 변형 4종을 `GearMods` 플래그로 엔진에 추가 — `rotorReverse`(회전기어 오른쪽→왼쪽 역방향 스윕), `rotorSpinReverse`(역회전), `twinThrow`(2방향 교차 투척), `slashEcho`(같은 자리 0.9초 뒤 재발사), `curvedReturn`(S자 귀환). 배치: 2사이클=교차 투척, 3사이클=역회전+검격 2연타, 4사이클=곡선 귀환, 7사이클=조합. 단계 구성도 사이클에 따라 회전(2단계 3종 짝, 4단계 3종 조합). 공정성: 회전기어+검격 동시 금지 유지, 회전기어가 있으면 `twinThrow`/`slashEcho`를 끄고 `forceThrows`≤3.
- **테스트 결과(헤드리스 17건)**: 1~40사이클×4단계에서 rotor+slash 동시 출현 0건, 회전기어 시 변형 차단, 4단계 구성 3종 회전, 역방향 스윕·정리, 회전기어 안전 통로 최대 41도(7px 판정), 교차 투척 정면 간격 25px 이상, 검격 2연타 같은 위치 2회(`echo` 표식), 곡선 귀환 편차 25px 이상·복귀, 동시 투척 수 ≤16.
- **현재 상태**: 🔄 진행 중 (엔진·배치·공정성 규칙 구현과 단위 검증 완료, **인게임 회피 가능성·밸런스는 미검증**)
- **완료 여부**: 미완료 (사이클 2~4 실플레이 필요)

### G1-06. 무한모드 HUD 정리

- **작업 목적**: 진행 단계·반복 횟수·생존 시간·최고 기록을 한눈에 읽히게 한다.
- **구현 내용**:
  - `사이클 N · M단계` 표기를 전투 화면과 결과 화면에 일관되게 표시, 전환 시점 즉시 갱신
  - 생존 시간·최고 기록 동시 표시, 하트/진행 바 정리(무한모드에서 보스 HP 바 숨김 유지)
  - 결과 화면에 도달 사이클·단계·생존 시간·최고 기록 갱신 여부 표시
- **선행 작업**: G1-02 (G1-07과 병행 가능)
- **테스트 항목**: 전투/결과/타이틀의 숫자 일치, 좁은 화면에서 겹침 없음, 값 갱신 지연 없음
- **구현(2026-12-11)**: 전투 HUD에 `CYCLE N` 칩+4칸 단계 표시, 생존/최고 생존, `최고 대비` 진행 바(최고 기록이 있을 때만), 도달/최고 도달, 최고 생존을 실제로 넘어선 순간 3.2초만 뜨는 `최고 기록 돌파!` 알림. 결과 화면에 `최고 도달 …` 줄 추가. B-05 해소로 전환 즉시 갱신.
- **테스트 결과**: 라이브에서 CYCLE 1 칩·단계 칸·생존/최고·진행 바·도달/최고 도달·결과 화면(생존·도달·최고 기록·최고 도달) 표시 일치 확인.
- **현재 상태**: 🔄 진행 중 (B-05 해소·데스크톱 폭 라이브 확인, **좁은 화면(모바일) 겹침은 미검증**)
- **완료 여부**: 미완료 (모바일 실기기 확인 필요)

### G1-07. 최고 기록 저장·표시

- **작업 목적**: 요건 중 유일하게 전혀 없는 항목(B-03)을 채운다. 재접속 후에도 유지되어야 한다.
- **구현 내용**:
  - 로컬 최고 기록(localStorage, 보스·모드별) + 서버 최고 기록 조회(현재 닉네임이 없으므로 1차는 로컬, 서버 best는 목표 3 이후 사용자 단위로 승격)
  - 무한모드 기록을 일반 전투 기록과 분리 저장·표시(B-02) — G1-01 스키마 사용
  - 타이틀 기록 목록을 보스·모드별로 구분하고, 무한모드는 "생존 N초 · 최고 기록"으로 표기
- **선행 작업**: G1-01, G1-06
- **테스트 항목**: 새로고침·재접속·다른 브라우저에서 로컬 기록 유지/서버 기록 조회, 최고 기록 갱신 시에만 갱신 표시, 기존 기록 손실 없음
- **현재 상태**: 🔄 진행 중 (로컬 최고 기록 저장·표시 완료. 서버 best는 로그인 N3 이후)
- **완료 여부**: 미완료 (서버 기록 미구현)

### G1-08. 공정성·밸런스 검증과 수치 조정

- **작업 목적**: 난이도 상승이 "불공정하지 않은가"를 실제 플레이로 판정한다.
- **구현 내용**:
  - 사이클 구간별(1~2, 3~4, 5~6, 7+)로 피할 수 있는지 체크리스트 점검: 예고 일치, 회피 공간, 겹침 시 생존, 이동 속도 체감
  - 하트 5개·무적 90프레임 기준으로 "한 번의 실수"가 즉사로 이어지지 않는지 확인
  - 조정 결과를 G1-03 파라미터 표에 반영
- **선행 작업**: G1-05
- **테스트 항목**: 구간별 3회 이상 반복 플레이, 사망 원인 기록, 조정 후 재플레이
- **진행(2026-12-11)**: 사이클 1~9 파라미터 상한과 변형 배치를 수치·기하 단위 테스트로 점검(안전 통로·정면 간격·동시 투척 수·검격 2연타 간격). 실제 플레이에서의 구간별 사망 원인·체감은 **미검증**.
- **세션 설계(2026-12-11)**: 8·10·12사이클 관찰 항목·밀집도·안전 공간 눈금·피격 기록 형식을 `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md`로 확정(CMD-20261211-023 ①). 실제 플레이는 여전히 미실시.
- **미검증 정리(2026-12-12)**: `docs/GEAR_KNIGHT_UNVERIFIED_ITEMS_CMD025.md` — 사람 판정이 필요한 P1 8건(H-01~H-06·D-01·D-02)과 합격 기준(8-a~12-c, D0~D4, S0~S3)을 한 문서로 묶었다. 엔진 재실행에서 5~7사이클 자동 피격이 **5 > 6 > 7**로 비단조임을 확인(사람 체감 확인 항목 H-06).
- **현재 상태**: 🔄 진행 중 (설계·단위 검증만, 실플레이 판정 없음)
- **완료 여부**: 미완료

### G1-09. 장시간 생존 실플레이 검증

- **작업 목적**: 요건 "장시간 생존이 가능한지 검증"을 실제로 충족한다.
- **구현 내용**: 사이클 2·4·6 도달 플레이 기록, 장시간(3분 이상) 구간 프레임 저하·메모리 증가 여부 확인
- **선행 작업**: G1-08
- **테스트 항목**: 사이클 2 이상 도달 성공, 3분 이상 생존 시 fps 유지, 사망 시 기록 저장 정상
- **현재 상태**: ⬜ 대기 — **미검증**. 2026-12-11 배치에서 원격 QA 브라우저로 4회 플레이했으나 최고 21초(1사이클 3단계). 이 환경은 키를 누르고 있을 수 없어 1회 입력이 게임 2프레임(약 5.5px)만 이동해 실제 플레이 속도의 약 15%였고, 사이클 2 진입(약 33초)에 도달하지 못했다. 게임 난이도 문제가 아니라 입력 환경 제약이다.
- **세션 설계(2026-12-11)**: `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md` — 8사이클 4:30·10사이클 5:59·12사이클 7:28, 세션 25분·하루 2세션·중단 규칙 4개, 기록 격리(T1 격리 프로필 우선). 실플레이 결과가 들어오기 전까지 이 항목은 완료가 아니다.
- **미검증 정리(2026-12-12)**: 같은 문서 `CMD025`의 **블록 A(정식 1판)**가 이 항목의 최소 증거다. 3분 이상 생존·프레임 체감·패배 원인 기록 양식이 준비되어 있고, **사람 0판**이라 여전히 대기다.
- **완료 여부**: 미완료 (사용자 실기기 1회 플레이로 대체 검증 필요)

### G1-10. PC·모바일 입력/화면 검증

- **작업 목적**: 무한모드 장시간 플레이에서 조작·화면 문제를 확인한다.
- **구현 내용**: 키보드(방향키/WASD), 터치 조이스틱, 소형 화면 레이아웃, UI 겹침, 입력 지연 점검
- **선행 작업**: G1-06 (테스트는 G1-09와 병행)
- **테스트 항목**: 실제 휴대폰에서 조이스틱 이동·반격, 세로 화면 480px 이하 레이아웃, 장시간 터치 시 성능
- **미검증 정리(2026-12-12)**: `docs/GEAR_KNIGHT_UNVERIFIED_ITEMS_CMD025.md`의 **D-01**(조이스틱·아레나 304px·44px 버튼·세로 수용·회전)·**D-02**(실기기 사운드)·**L-03**(앱 전환 일시정지)·**U-01**(아레나 304px vs 조이스틱 축소)이 이 항목의 체크리스트다. 브라우저 뷰포트 에뮬레이션(4.2.10, 105개 상태)은 실기기 검증으로 치지 않는다.
- **현재 상태**: ⏸️ 보류 — 이 작업 환경에 모바일 뷰포트·실기기 접근이 없어 **사용자 실기기 테스트 필요**
- **완료 여부**: 미완료

### G1-11. 배포 및 문서 갱신

- **작업 목적**: 검증된 변경만 배포하고 진행표·변경 기록을 남긴다.
- **구현 내용**: 빌드 성공 확인 → Pages 배포 성공 확인 → `DEVELOPMENT_ROADMAP.md` 상태 갱신 → `CHANGELOG.md` 기록
- **선행 작업**: G1-09, G1-10
- **테스트 항목**: 배포 후 라이브에서 무한모드 진입·기록 저장 재확인, 기존 모드 회귀 없음
- **현재 상태**: ⬜ 대기
- **완료 여부**: 미완료

---

## 3. 목표 2 — Void 보스 모든 모드 완성

**목표 정의**: 쉬움·보통·어려움·불가능·무한모드 전부, 기존 패턴 재활용이 아닌 중력·공간 조작 고유 시스템. 불가능은 4단계 후 최종 폭주, 무한은 생존 시간 기록.

> **갱신(2026-12-12 CMD-028 · GPT 검수 승인)**: 코드는 구현 완료(Void 4패턴·폭주·무한·렌더), 남은 것은 **사람 실플레이 검증**이다. 6개 미검증 항목을 엔진/자동/사람/라이브 4구분으로 정리한 문서는 `docs/VOID_UNVERIFIED_ITEMS_CMD028.md`. GPT 판정: 엔진·자동 승인 / 사람 미완료(0판) / 라이브 부분 승인. **Void 완성 판정은 사람 플레이 후로 보류**, 그다음 Mirror 재개 검토. 다음 로드맵은 **Gear Knight T1 사람 검증 병행 유지**(`CMD-20261212-029`, H-01→H-02→H-03와 병행). DB CHECK 제약 확장은 여전히 승인 대기(B-09).

### V2-01. Void 전투 설계 확정

- **작업 목적**: 구현 전에 중력·공간 규칙과 5개 모드의 차이를 문서로 고정한다.
- **구현 내용**: 블랙홀/중력장 파라미터(영향 반경, 세기, 지속), 플레이어 이동 벡터 변형 방식, 탄환 궤도 왜곡 방식, 위치 선정형 공격 설계, 4단계 구성, 불가능 폭주 시간표, 무한모드 상승 곡선
- **선행 작업**: G1-01(기록 스키마), G1-03(난이도 표 방식)
- **테스트 항목**: 설계 문서 리뷰, 모드별 차이 표 작성
- **현재 상태**: ✅ 완료 (GPT 검토: 핵심 콘셉트·4패턴 승인, 수치 조건부 승인, 1-11에 확정 내용)
- **완료 여부**: 미완료

### V2-02. 보스 등록·데이터 확장

- **작업 목적**: Void를 선택·기록 가능한 보스로 만든다.
- **구현 내용**: `BossId`에 `void` 추가, `BossPortrait` 아트, 타이틀 보스 카드/슬롯 교체, **`boss_id` CHECK 제약 마이그레이션**(기존 행 보존), 기록 조회에서 Void 표기
- **선행 작업**: V2-01, G1-01
- **테스트 항목**: 마이그레이션 전후 기존 행 유지, Void 승/패 기록 저장·표시, 보스 선택/복귀 동작
- **현재 상태**: 🔄 진행 중 (코드·타이틀·연습·초상 연결 완료. **DB 제약 확장은 승찬님 승인 대기** — 계획서 `docs/DB_MIGRATION_PLAN.md`, 코드 가드 `VOID_DB_ENABLED=false`)
- **완료 여부**: 미완료

### V2-03. 중력·블랙홀 코어 엔진

- **작업 목적**: Void 전투의 기반이 되는 물리 계층을 만든다.
- **구현 내용**: 플레이어 이동에 작용하는 중력장(끌어당김/밀어냄/방향 전환), 탄환 속도 벡터 왜곡, 안전지대 계산, 프레임 독립적 갱신
- **선행 작업**: V2-02
- **테스트 항목**: 중력 세기별 조작감, 경계 밖 이탈 방지, 프레임 저하 시 거동, 조이스틱과 충돌 없음
- **현재 상태**: 🔄 진행 중 (엔진 구현·단위 검증 완료. 프레임당 변위 방식·상한 1.2px/f·최소 거리 48px. 실기기 조작감 미검증)
- **완료 여부**: 미완료

### V2-04. Void 고유 패턴 1~4

- **작업 목적**: 기존 보스와 전투 감각이 다른 패턴을 완성한다.
- **구현 내용**: 특이점 붕괴(수축 후 폭발), 중력 반전(상하/좌우), 궤도 탄막(블랙홀 주위를 도는 탄환), 공간 압축(아레나 축소·안전지대 이동) — 각 패턴 예고·판정·회피 공간 정의
- **선행 작업**: V2-03
- **테스트 항목**: 예고-공격 일치, 판정과 표시 일치, 회피 공간 충분, 패턴 간 상호작용 시 생존 가능
- **현재 상태**: 🔄 진행 중 (4패턴 구현·단위 검증. 라이브에서 1~2단계·공간 압축 연습 확인, 3~4단계 조합은 미검증)
- **궤도 파동 계측(CMD-027, 42실행 21,132f · 시드 1~6)**: 활성 궤도 파동 3 상한은 42/42 지켜지지만 **방출탄을 포함한 공격 파동은 최대 4개**(불가능 2·3단계 각 29프레임)다. 120px 내 동시 파동 최대 4, 방출탄 2파동 동시 존재 0/42·동시 압박 0f/42(방출까지 196~471f). 정리 후 궤도탄은 78/75/84발로 유지(정리는 밀도 감소가 아니라 누적 방지). → **앞으로 공정성은 "활성 파동 수"가 아니라 "플레이어가 동시에 대응해야 하는 공격 파동 수와 지속 시간"으로 평가한다**(GPT 지시).
- **겹침 계측(CMD-028, 8조건 × 시드 6)**: 공격 파동 최대 **4개** 재확인. 궤도 계열과 일반 탄환이 **120px 안에 동시에 있는 프레임은 77~80%**(링 76/98px이라 구조적)지만, **48px 밀착 겹침은 불가능 2단계 11.3% · 4단계 5.1%(시드 1개 149f=27.6%) · 무한 12-2 0.5% · 12-4 1.0%**로 국소적이다. 3단계는 일반 탄환이 0발이라 겹침 0. 사람이 이 48px 이중 압박을 읽을 수 있는지가 H-03의 질문이다.
- **완료 여부**: 미완료

### V2-05. 불가능 — 4단계 후 최종 폭주

- **작업 목적**: 요건대로 4단계 이후 폭주 페이즈를 만든다.
- **구현 내용**: 폭주 예열 연출, 시간표 기반 패턴 전환, 폭주 종료 후 반격 기회
- **선행 작업**: V2-04
- **테스트 항목**: 폭주 시간표·표시 타이머 일치, 폭주 중 생존 가능성, 종료 후 승리 판정
- **현재 상태**: 🔄 진행 중 (5구간 22.9초 폭주 구현. 3구간은 예고 30f + 압축 414f로 한 주기 완결·구간 경계 점프 0 — Beta 4.2.5. 1·4·5구간에 붕괴 폭발이 실제로 나가도록 재발동 하한 121f 적용 — Beta 4.2.6. **실플레이 미검증**)
- **CMD-027 조사 결과(2026-12-12, 코드 무변경)**: 1구간 240f는 최초 구현(`6629fa2`)부터 "0~4초 붕괴 연쇄"로 설계된 값(설계 문서 VQ-I03 일치). **폭발 1회는 설계값이 아니라 4.2.6 하한 121f의 부작용** — 2차 폭발은 241f로 구간 끝 240f보다 1f 늦고, 240f 시점 차지 링이 99.2%까지 닫혀 있다. GPT 결정: **현상 유지**(240f·폭발 1회·cadence 0.55·하한 121f 유지, 262f 미채택).
- **후속 과제(보류·차지 링 페이드)**: 구간 종료 시 거의 닫힌 차지 링이 폭발 없이 사라지는 시각적 허점은 **연출 개선 과제**다. GPT 검수(CMD-028)에서 **보류** — "시각적 허점이지 전투 진행을 방해하는 버그로 확인된 것은 아니다". 코드 변경이므로 착수에는 별도 승인·버전 증가가 필요하다.
- **압박 균형 계측(CMD-028, 5구간 × 시드 6, 같은 잣대)**: **1구간=짧고 밀착**(최대 26발이 전부 120px 내, 48px 밀착 23.3%, 표면 여유 8.1px), **2구간=길고 광범위**(최대 84발, 91.7% 프레임이 120px 내 5발 이상, 표면 여유 45.5px). **4구간이 실질 최대 압박**(최대 120px 내 50발·48px 25.2%)이고 3구간은 탄환 0발(휴식). 두 구간은 약함/강함이 아니라 형태 차이 → 코드 변경 없음, 사람 체감(H-02·H-06)으로 확정.
- **완료 여부**: 미완료

### V2-06. 무한모드(생존 시간)

- **작업 목적**: 목표 1에서 확정한 생존 기록 방식을 Void에 적용한다.
- **구현 내용**: G1-02의 게임 시간 기반 측정 재사용, Void 전용 상승 곡선, 최고 기록 표시
- **선행 작업**: V2-04, G1-02, G1-07
- **테스트 항목**: 기록 정확성, 사이클 상승, 최고 기록 갱신
- **현재 상태**: 🔄 진행 중 (생존 계측·사이클 곡선·최고 기록 로컬 저장 동작. 2026-12-11 하네스로 **9~12사이클 × 1~4단계 × 시드 1~6**을 계측: 9~12는 **평탄**(12-4 최대 143발 = 9-4 143발), 상승은 1→6에 집중, 적용 pull 1.05→1.20·압축 4단계는 1사이클부터 0.6 포화. **사람 실플레이 2사이클 이상은 여전히 미검증**)
- **CMD-028 재확인(2026-12-12)**: 9~12사이클 32케이스 18,096f — 피격 3·4·3·4회, 최대 탄환 115·115·115·116발, 패배 0·0px 여유 0. 같은 잣대(2·4단계, 시드 2)에서도 최대 탄환 114~126·5발 이상 84~95%로 **단조 상승 없음**. 공격 창만 538→594f(+10.4%). 시드 간 차이가 사이클 간 차이보다 크다. 사람 체감은 H-04(P2).
- **완료 여부**: 미완료

### V2-07. 렌더러·연출

- **작업 목적**: 공간 왜곡이 화면에서 읽히게 한다.
- **구현 내용**: 중력장 시각화, 공간 뒤틀림·색수차, 블랙홀 코어 아트, 폭주 색조, 연출 토글(화면 연출 off) 준수
- **선행 작업**: V2-03
- **테스트 항목**: 연출 on/off 양쪽 동작, 성능 저하 없음, 예고선 가독성
- **현재 상태**: 🔄 진행 중 (아레나·코어·중력장·예고·안전 영역·전용 BGM/효과음 구현, 라이브 렌더 확인. 실기기 성능·음색 미검증)
- **완료 여부**: 미완료

### V2-08. 모바일 조작·충돌 판정 검증

- **작업 목적**: 중력이 조작에 개입하는 만큼 모바일 판정을 집중 검증한다.
- **구현 내용**: 조이스틱 이동과 중력 합성, 손가락 입력 지연, 충돌 판정 여유
- **선행 작업**: V2-04
- **테스트 항목**: 실기기 조이스틱으로 회피 가능, 판정-표시 일치
- **현재 상태**: ⏸️ 보류 — 실기기 접근 필요
- **CMD-028 뷰포트 검증(2026-12-12, 배포본)**: 360×640 캔버스 **304×304**·390×844 **358×358**, 조이스틱 **112×112**, 넘침·글자 잘림 0·탭 44px·콘솔 오류 0. 조이스틱 포인터 드래그로 노브가 움직이고 **플레이어가 드래그 방향으로 실제 이동**(360: −195px→+98px, 390: −59px→+84px), 놓으면 중앙 복귀. DB 쓰기 0·localStorage 불변. **뷰포트 에뮬레이션이며 실기기 검증이 아니다 → H-05(P2).**
- **완료 여부**: 미완료

### V2-09. 밸런스·공정성 검증 및 실플레이

- **작업 목적**: 모드 5종을 실제로 플레이해 난이도를 확정한다.
- **선행 작업**: V2-05, V2-06, V2-08
- **테스트 항목**: 모드별 3회 이상 플레이, 사망 원인 분석, 조정 후 재검증
- **현재 상태**: ⬜ 대기 — **사람 검증 항목표는 `docs/VOID_UNVERIFIED_ITEMS_CMD028.md` §3**에 있다(H-01~H-08, P1/P2/P3·합격 기준·예상 시간·T1 절차). 자동 계측(엔진·자동 회피·라이브 뷰포트)은 완료됐고 **사람 플레이 0판**이다. GPT 검수(CMD-028): **H-01→H-02→H-03 순서 승인**, 실제 플레이 전 완료 처리 금지, 자동 결과를 공정성 근거로 쓰지 않음. 다음 작업은 `CMD-20261212-029`(H-01~H-03 + Gear Knight T1 병행, `NEW`).
- **완료 여부**: 미완료

### V2-10. 배포·문서 갱신

- **선행 작업**: V2-09
- **현재 상태**: ⬜ 대기
- **완료 여부**: 미완료

---

## 4. 목표 3 — 닉네임 설정 및 로그인 시스템

**목표 정의**: 최초 접속 시 닉네임 설정, 중복 불가(서버 검사+UNIQUE), 재접속 시 로그인 유지, PC·모바일 동작, 기존 전투 기록·사용자 데이터 보존.

**현재 상태**: 인증·닉네임 코드 전무. `clock_tower_records`는 단일 테넌트(모든 방문자 공용) 구조이고 RLS가 익명 insert를 전면 허용(B-08).

> **착수 조건(2026-12-12 GPT 검수)**: N3는 **정의·의존성 확인 전 착수 금지**. 이 문서 §4에 N3-01~N3-04 정의는 있으나, DB 승인·GPT 재검수 대기 상태이므로 별도 승인 없이 시작하지 않는다.
>
> **정의·의존성 확인 완료(2026-12-12, `CMD-20261212-030`)**: 정의·의존성·완료 게이트와 승인 없이 가능한 범위를 `docs/N3_AUTH_DEFINITION_DEPENDENCIES.md`로 확정했다(4-2). 실제 서버 동작은 여전히 승찬님 승인(G0·G1·G2) 대기다.

### N3-01. 인증 방식 결정

- **작업 목적**: 닉네임만으로 식별할지, 실제 로그인을 붙일지 확정한다.
- **구현 내용**: 후보 비교 — ①익명 세션(Supabase anonymous sign-in)+닉네임, ②이메일 매직링크, ③OAuth(Google/Kakao). 기기 교체·재설치 시 기록 복구 가능성, 16세 사용자·개인정보 최소수집 관점, 무료 플랜 한도(MAU 5만) 고려
- **선행 작업**: 없음 (목표 1 완료 후 착수)
- **테스트 항목**: 후보별 세션 유지 시간·기기 간 동작 확인(문서 조사)
- **현재 상태**: ✅ 완료 — 2026-12-11 GPT와 인증·닉네임·기록 연동 설계 확정(4-1)
- **완료 여부**: 설계 확정 완료 · 구현은 N3-02~04

### N3-02. DB 마이그레이션 설계

- **작업 목적**: 기존 기록을 잃지 않으면서 사용자 개념을 도입한다.
- **구현 내용**: `profiles`(id, nickname, nickname_normalized UNIQUE, created_at) 설계, `clock_tower_records.user_id` 추가(기존 행은 NULL 허용 후 정책 결정), 닉네임 정규화 규칙(대소문자·공백·금지어·길이), 마이그레이션 순서와 롤백안
- **선행 작업**: N3-01
- **테스트 항목**: 스테이징에서 기존 행 8건 + 신규 행 보존 확인, 중복 닉네임 삽입 차단
- **현재 상태**: 🔄 진행 중 — 계획서 `docs/DB_MIGRATION_PLAN_AUTH.md` 개정 4판 작성, GPT 재검수·승찬님 승인 대기(4-1)
- **완료 여부**: 미완료(설계만 완료, **DB 적용 0건**)

### N3-03. 닉네임 설정 화면·중복 검사

- **작업 목적**: 최초 접속 흐름을 만든다.
- **구현 내용**: 최초 접속 시 닉네임 입력 화면, 실시간 중복 검사(서버 RPC 또는 UNIQUE 인덱스 + 사전 조회), 오류 문구, 확정 후 타이틀 진입, 중복 검사는 서버에서 최종 판정
- **선행 작업**: N3-02
- **테스트 항목**: 중복 닉네임 거부(동시 입력 포함), 공백/대소문자 처리, 네트워크 실패 시 재시도
- **현재 상태**: 🔄 진행 중 — 닉네임 규칙·검증·미리보기 완료 + 인증 클라이언트 단위 검증 67건(`tests/auth.test.ts`), 중복 검사는 DB 승인 후 서버 판정으로 전환(4-1·4-2)
- **완료 여부**: 미완료

### N3-04. 세션 유지

- **작업 목적**: 재접속 시 로그인 상태를 유지한다.
- **구현 내용**: Supabase 세션 지속(`persistSession`), 만료·갱신 처리, 로그아웃/닉네임 변경 경로
- **선행 작업**: N3-03
- **테스트 항목**: 새로고침·브라우저 재시작·기기 재부팅 후 유지, 만료 후 자동 갱신, PC·모바일 동일 동작
- **현재 상태**: ⬜ 대기
- **완료 여부**: 미완료

### N3-05. 기록 연동·이전

- **작업 목적**: 기록을 사용자 단위로 보여주고 기존 데이터를 보존한다.
- **구현 내용**: 내 기록/최고 기록/모드별 필터, 기존 NULL 소유 기록의 표시 정책(공용 기록으로 유지), 목표 1·2의 최고 기록과 연결
- **선행 작업**: N3-04, G1-07
- **테스트 항목**: 사용자별 기록 분리, 기존 기록 손실 없음, 최고 기록 정확성
- **현재 상태**: ⬜ 대기
- **완료 여부**: 미완료

### N3-06. RLS·보안 재설계

- **작업 목적**: 닉네임 도입 후 기록 위조·도용을 막는다.
- **구현 내용**: insert를 `auth.uid() = user_id`로 제한, select 범위 정책, 서버 검증(초·결과 값 범위), 익명 전면 insert 정책 제거
- **선행 작업**: N3-05
- **테스트 항목**: 타 사용자 기록 수정·삽입 차단, 정상 저장 유지
- **현재 상태**: ⬜ 대기
- **완료 여부**: 미완료

### N3-07. 예외 처리·품질

- **작업 목적**: 실패 상황에서도 게임이 멈추지 않게 한다.
- **구현 내용**: Supabase 미설정/오프라인 시 로컬 폴백, 닉네임 검사 실패 안내, 재시도, 오류 로그
- **선행 작업**: N3-03
- **테스트 항목**: 네트워크 차단 상태에서 게임 진행·기록 보류 후 재전송
- **현재 상태**: ⬜ 대기
- **완료 여부**: 미완료

### N3-08. 데이터 보존 검증·배포

- **작업 목적**: 요건 "기존 전투 기록과 사용자 데이터 유지"를 증명하고 배포한다.
- **구현 내용**: 배포 전후 행 수·내용 비교표, 롤백 계획, 문서 갱신
- **선행 작업**: N3-06, N3-07
- **테스트 항목**: 배포 전후 데이터 동일, 신규 가입 흐름 정상
- **현재 상태**: ⬜ 대기
- **완료 여부**: 미완료

### 4-1. 목표 3 1차 준비 기록 (2026-12-11, UI `Beta 4.0.0` 유지)

| 단계 | 내용 | 상태 |
| --- | --- | --- |
| N3-01 | GPT와 인증·닉네임·기록 연동 설계 확정(스레드 “인증 연동 설계 확정”, https://chatgpt.com/c/6b1b3cbe-38c0-83ee-a812-60164f018a50). Supabase 익명 로그인 + `profiles`, 기기 간 공유는 이메일 계정 연결(후속 N3-04), 닉네임 2~16자·한글/영문/숫자·대소문자 무시·금칙어 서버 검증, 기존 134건은 `user_id NULL` 레거시로 보존, 로컬 최고 기록은 `syncId` 멱등으로 이전 | ✅ 완료 |
| N3-02 | 승인용 계획서 `docs/DB_MIGRATION_PLAN_AUTH.md` **개정 4판**. 새 테이블 `profiles`·`clock_tower_best_records`·`clock_tower_best_sync_receipts`, `public_profiles` 뷰, `submit_best_record()` RPC, RLS 재설계, 백업·롤백·리허설·검증 7항목 + 승인 표시란(익명 로그인/A단계/B단계 분리) | 🔄 진행 중 (GPT 검토 1~3차 P0 14건 반영, 재검수 대기, **실제 DB 변경 0건·승인 대기**) |
| N3-03 | `src/lib/nickname.ts`(규칙·정규화·금칙어), `src/lib/auth.ts`(익명 세션·프로필·최고 기록 동기화 준비, 플래그 꺼짐), 설정 창 “계정 · 닉네임 미리보기”(로컬 임시 저장만), 단위 테스트 76건 | 🔄 진행 중 (화면은 DB 승인 후 실제 저장으로 전환) |

- **커밋**: `8d9f81c`(닉네임 규칙·인증 준비·미리보기·계획서 4판·문서), `cd653f1`(배포 기록). 버전 표기는 동시에 진행된 궤도 탄막 코어 수정 커밋 `aa9ee10`이 `Beta 4.0.1`로 올렸다(그 커밋은 이 작업 범위 밖)
- **배포**: GitHub Actions `48680330451` success. 라이브에서 설정 「계정」·닉네임 미리보기(통과/금칙어/임시 저장·새로고침 유지) 확인, 타이틀·최근 기록 정상
- **로컬 검증**: node 22에서 `npm run typecheck`, `npx eslint src`(오류 0, 기존 `BossBattle.tsx` 경고 1건 유지), `npm run test:nickname`(76건 통과), `npm run build` 통과
- **미검증**: ① 설정 창 닉네임 미리보기의 모바일 화면 배치 ② DB 승인 후 익명 로그인·닉네임 저장·최고 기록 동기화(서버 동작 자체가 아직 꺼져 있음) ③ PC·휴대폰 두 익명 계정의 병합(N3-05) ④ 이번 배포 후 전투 1판 실플레이(원격 QA 브라우저에서는 조작 지속이 어려워 생략)
- **DB**: 스키마·데이터 변경 없음. `clock_tower_records` 134건 유지. 계획서는 승인 전까지 실행하지 않는다.

### 4-2. 목표 3 정의·의존성 확정 + 클라이언트 검증 기반 (2026-12-12, UI `Beta 4.2.11` 유지)

- **산출물**: `docs/N3_AUTH_DEFINITION_DEPENDENCIES.md`(신규 — 요건 R-1~R-5, 단계별 완료 게이트, 승인 게이트 G0~G2, 승인 후 서버 QA 시나리오 S-1~S-10, N3-07 예외 요구사항 E-01~E-07, 모바일 뷰포트 계획 M-1~M-4, 데이터 보존 기준).
- **클라이언트 검증**: `tests/auth.test.ts` 67검사 · `tests/fakeSupabase.ts`(esbuild alias로 `@supabase/supabase-js` 대체, 접근 시 throw · `fetch` 차단). `src/lib/auth.ts`는 순수 함수 분리만(+47/−13, 동작 불변) — `nicknameSaveError()`, `partitionSyncAttempts()`, `authStateFrom(user, enabled = AUTH_ENABLED)`.
- **의존성 결론**: 직렬 구간 G0 → G1 → N3-03 → N3-04 → N3-05 → N3-06 → N3-08, N3-07은 병렬. G0·G1·G2 모두 승찬님 명시적 최종 승인 항목이며 현재 전부 대기. N3가 Void·Gear Knight 작업을 막지 않는다.
- **검증**: typecheck · eslint 오류 0(경고 1 기존) · 전체 테스트 **3,467건**(직전 3,400 + 67) · build **421.56kB / gzip 123.18kB**(직전과 동일) · 번들 해시 교체 없음 → 배포 없음.
- **미검증**: 실제 서버 동작(익명 로그인·profiles·UNIQUE·RLS·세션·동기화·보존 검증) 전부, 실기기, 닉네임 미리보기 모바일 뷰포트, `persistSession` 실측, 현재 `clock_tower_records` 행 수 재확인.
- **DB**: 변경 0건. `AUTH_ENABLED=false`·`BEST_SYNC_ENABLED=false` 유지. 승인 전 실행 금지 항목은 문서 §5에 고정.

---

### 1-13. 기존 보스 3종 잔여 작업 — 테스트 진입·차지 링 페이드·탭 전환 실측 (2026-12-12, UI Beta 4.2.11 유지)

- 지시: 승찬님 "기존 보스 3종이 완벽하게 작업이 끝났다고 판단되면 나한테 말을 하고 미러로 넘어가" → GPT 승인 **B → C → A → D** (`CMD-20261212-038`).
- 작업 위치: `boss-polish` worktree(`origin/main` `b0d7b01`). 푸시·배포·DB 변경 0건, N3 worktree 무변경.
- | 항목 | 내용 | 상태 |
  | --- | --- | --- |
  | B | Gear Knight `?playtest=8|10|12` — 사이클 1단계 즉시 진입, TEST 상시, 기록·최고기록·업적·통계 차단 | ✅ 기술 완료 (사람 H-02~H-04 미검증) |
  | C | Void `?playtest=rampage` — 4단계 미통과 처리, `startRampage`만 실행, TEST·기록 차단 | ✅ 기술 완료 (사람 H-02·H-06 미검증) |
  | A | Void V2-05 차지 링 페이드 — 12f 알파 감쇠, 렌더 전용 | ✅ 기술 완료 (눈 확인·3~5구간 캡처 미검증) |
  | D | Chrono 탭 전환 자동 일시정지 실측 — hidden→visible 재현 | ✅ 실측 완료 (실기기 미검증) |
- 산출물: `docs/PLAYTEST_ENTRY_QA.md`, `docs/VOID_COLLAPSE_FADE_QA.md`, `docs/CHRONO_PAUSE_QA.md`, `tests/playtest.test.ts`(91건), `tests/voidCollapseFade.test.ts`(31건), `scripts/playtestQa.mjs`(41검사), `scripts/voidFadeQa.mjs`, `scripts/chronoPauseQa.mjs`(12검사)
- 검증: 전체 테스트 **3,589건** · typecheck · eslint 오류 0 · build 424.81kB/gzip 124.72kB
- 남은 것: **사람 플레이**(Gear H-01~H-04, Void H-01~H-08), 실기기(HUD·입력·발열), 폭주 3~5구간 화면, 차지 링 페이드 눈 확인. 배포 시 PATCH(4.2.12)와 테스트 진입 기능의 배포 포함 여부 결정 필요.

### 1-13-1. 공정성·설계 문서 정정 (2026-12-12, GPT 승인)

- **기어 검격 65px 최소 간격**: 모든 난이도에 적용되는 보편 규칙이 **아니다.** 판정 반폭 `width/2 + 7` 기준으로 어려움·불가능(폭 39 → 반폭 26.5)에서 도출한 값이라 그 두 난이도에서만 두 위험 대역 사이 12px가 남는다(보통 2px, 쉬움은 이론상 최대 12px 겹침). 20,000회 감사에서 실제 중심 간격은 쉬움 104.5 · 보통 86.2 · 어려움 75.5로 더 넓었고, 쉬움은 겹침 24.44%에도 조준 창 빈 틈 중앙값 35px·위험 점유율 42%로 회피 공간이 남는다. **난이도별 간격 파라미터화는 사람 플레이 결과 후 판단**, 지금은 코드·밸런스 무변경. 근거 문서 `docs/GEAR_SLASH_GAP_AUDIT.md`.
- **크로노 `mixed`(복합 공격) 해금 사다리** — 코드 동작을 문서로 확정한다(밸런스 변경 없음): **쉬움 없음 / 보통 4단계 / 어려움 3단계부터 / 불가능 항상**. `pickAttack()`이 `level`·`stage` 두 축으로 일관되게 적용한다. 근거 문서 `docs/CHRONO_MIXED_INTENT.md`.
- **세 보스 1단계 기술적 완료 판정 (GPT 검수)**: Chrono·Gear Knight·Void 모두 **1단계 기술적 완료**. 단 이는 코드·자동화·테스트 전용 검증 기준이며, 사람 플레이 · 실기기 · 90f 무적 직접 입증 · Void 폭주 3~5구간 캡처 · 배포는 **각각 별도의 미완료 단계**다.

### 1-13-2. Mirror 보스 구상서 v0 (2026-12-12, 구상 전용 · 구현 금지)

- 지시: 승찬님 **"미러보스는 구상부터 하고 있어봐 지피티랑"**(세 보스 1단계 기술 완료 보고 직후) → GPT **구상 방향 승인 + 조건 4건**(`CMD-20261212-039`).
- 작업 위치: `mirror-design` 브랜치(`boss-polish` `dc6d422` 분기). 게임 코드 0줄 · 에셋 0건 · DB 무접촉 · `Beta 4.2.11` 유지 · 푸시·배포 없음.
- 산출물: `docs/MIRROR_BOSS_CONCEPT_20261212.md`(구상서 v0). `docs/MIRROR_BOSS_DESIGN.md`는 **개정 2판 유지** + 구상서 링크만 추가(3판은 구상 승인 후).
- 핵심: Mirror의 무기는 자기 것이 아니다. **차용 3**(B1 되돌아온 검=크로노 검격 / B2 되쏜 톱니=기어 투척 / B3 되도는 궤도=Void 궤도) + **고유 2**(B4 마주 본 거울=거울 조각 2개 반사 2단 / B5 그림자 돌진=다른 각도에서 오는 두 번째) + **무한 변형 B6 역상**. Void 압축은 로스터에서 제외(2판 §3-4·§8-4 충돌 해소).
- GPT 조건 반영: B4는 **두 경로 동시 예고**(18f는 실행 시차, 예고 대체 불가) / B5는 어려움 2단계 **단독** 소개 + F-2 검산(회피 이동 15.4f < 30f) / 무한 4사이클 분신 2 허용(총 3개체) / `mirror.mp3`는 오리지널 2성부 캐논 **사양서만**.
- 결과: **구상 확정 승인(`CMD-20261212-043`)** → `docs/MIRROR_BOSS_DESIGN.md` **개정 3판**(2판 본문 유지 + §19에 로스터 B1~B6·L1~L4·조합표·불가능 7열 시간표·V-1~V-4·ME-16~21). 구현·에셋·DB·배포는 **미승인 유지**.
- **1차 검수 반영(v1)**: 난이도 **자유 선택**(`TitleScreen.tsx` 잠금·해금 게이팅 없음) 확인 → 학습 순서 **L1~L4** 신설(차용 3종은 난이도별 재교육 없음/고유 2종은 첫 등장 단독/불가능은 시험 난이도/직접 진입은 연습 모드 안내). 보통 3단계 B3 단독, 어려움 2·3단계 B5·B4 단독, 어려움 1단계 B1→B2→B3 순차, 불가능 4단계 Δ24 고정 + 프레임 시간표, B3 r32(T_w 34f), ME-19 확장, 바닥 반사 대비 R-1~R-5, 폭주에서 B4·B5 제외.
- **2차 검수 반영(v2, `CMD-20261212-040`)**: 불가능 2·3단계 **B5·B4 단독**(자유 선택이므로 상위 난이도도 예외 없음) · B4 예고를 **꺾인 폴리라인 1도형**으로 정의해 2판 P2를 그대로 유지 · 불가능 4단계 전 행에 발사·판정 활성 구간 추가(3개 동시 0건) · 어려움 1단계 순차 도입 **프레임 표** · L1-a~c 신설(복제 오프셋은 한 번에 하나).

## 5. 진행 순서와 단계별 테스트 방법

1. **목표 1** (G1-01 → G1-11) — 기록 모델과 시간 측정을 먼저 바로잡고, 연출·패턴·최고 기록을 올린 뒤 장시간 검증과 배포
2. **목표 2** (V2-01 → V2-10) — 목표 1의 기록·난이도 표 구조를 재사용해 Void 구현
3. **목표 3** (N3-01 → N3-08) — 인증 방식 결정 후 마이그레이션 → 화면 → 보안 → 데이터 보존 검증

### 각 단계 공통 테스트 방법

| 구분 | 방법 |
| --- | --- |
| 빌드 | `npm run build` + `npm run typecheck` + `npm run lint` (로컬 실행 불가 시 CI에 typecheck 단계 추가 후 확인) |
| 실행 | `npm run dev` 로컬 또는 배포 URL에서 직접 플레이 |
| 패턴 | 예고-공격 일치, 판정-표시 일치, 회피 공간, 겹침 시 생존, 패턴 연결 자연스러움, 압박감 |
| 난이도 | 쉬움·보통·어려움·불가능·무한 각 1회 이상, 사망 원인 기록 |
| 기록 | 정상 저장, 최고 기록 갱신, 새로고침 후 유지, 기존 기록 손실 없음 |
| PC | 방향키/WASD, Space/클릭, 화면 크기·UI 겹침 |
| 모바일 | 터치 조이스틱, 세로 화면 레이아웃, 입력 지연, 장시간 성능 |
| 회귀 | 크로노 4모드·기어 나이트 4모드·연습모드·설정·사운드 정상 동작 |
| 배포 | Actions 빌드/배포 success, 라이브에서 신규 기능·기존 기능 확인 |

---

## 6. 요약 진행표

| 번호 | 작업명 | 선행 | 상태 |
| --- | --- | --- | --- |
| G1-01 | 무한모드 규칙·기록 데이터 모델 확정 | - | ✅ 완료 (S1·S3·S4 구현·배포) |
| G1-02 | 생존 시간 측정 정정 | G1-01 | 🔄 진행 중 (구현·배포, 탭 전환 미검증) |
| G1-03 | 난이도 곡선 파라미터 표화 | G1-02 | ✅ 완료 (표 통합·라이브 사이클 1 확인) |
| G1-04 | 4단계 반복 독자 연출 | G1-03 | 🔄 진행 중 (CYCLE 1·B-05 라이브, CYCLE 2+ 미검증) |
| G1-05 | 무한모드 전용 강화·변형 패턴 | G1-03, G1-04 | 🔄 진행 중 (구현·단위 검증, 인게임 미검증) |
| G1-06 | 무한모드 HUD 정리 | G1-02 | 🔄 진행 중 (B-05 해소, 모바일 좁은 화면 미검증) |
| G1-07 | 최고 기록 저장·표시 | G1-01, G1-06 | 🔄 진행 중 (로컬 완료, 서버는 N3) |
| G1-08 | 공정성·밸런스 검증 | G1-05 | 🔄 진행 중 (엔진·자동만 — 사람 0판) |
| G1-09 | 장시간 생존 실플레이 검증 | G1-08 | ⬜ 대기 (체크리스트·T1 절차 확정, 사람 0판) |
| G1-10 | PC·모바일 입력/화면 검증 | G1-06 | ⏸️ 보류(실기기 필요 — D-01·D-02) |
| G1-11 | 배포·문서 갱신 | G1-09, G1-10 | ⬜ 대기 |
| V2-01 | Void 전투 설계 확정 | G1-01, G1-03 | ✅ 완료 (GPT 승인, 1-11) |
| V2-02 | 보스 등록·데이터 확장 | V2-01, G1-01 | ✅ 완료 (DB 제약이 2026-12-11 형식 정규식으로 전환돼 Void·이후 보스 모두 추가 마이그레이션 불필요, `VOID_DB_ENABLED=true`) |
| V2-03 | 중력·블랙홀 코어 엔진 | V2-02 | 🔄 진행 중 (구현·단위 검증, 조작감 미검증) |
| V2-04 | Void 고유 패턴 1~4 | V2-03 | 🔄 진행 중 (1~2단계 라이브, 3~4단계 미검증) |
| V2-05 | 불가능 최종 폭주 | V2-04 | 🔄 진행 중 (구현·붕괴 폭발 복구·차지 링 페이드(1-13 A), 실플레이 미검증) |
| V2-06 | Void 무한모드 | V2-04, G1-02, G1-07 | 🔄 진행 중 (1사이클 라이브, 2사이클+ 미검증) |
| V2-07 | 렌더러·연출 | V2-03 | 🔄 진행 중 (라이브 확인, 실기기 성능 미검증) |
| V2-08 | 모바일 조작·충돌 검증 | V2-04 | ⏸️ 보류(실기기 필요) |
| V2-09 | 밸런스·실플레이 검증 | V2-05, V2-06, V2-08 | 🔄 진행 중 (수치·기하 단위 검증만) |
| V2-10 | 배포·문서 갱신 | V2-09 | 🔄 진행 중 (Beta 4.0.1 배포·문서 갱신 완료, 폭주 테스트 진입(1-13 C) 추가, 남은 QA 후 마감) |
| N3-01 | 인증 방식 결정 | - | ✅ 완료 (GPT 확정 설계, 2026-12-11) |
| N3-02 | DB 마이그레이션 설계 | N3-01 | 🔄 진행 중 (계획서 4판, GPT 재검수·승찬님 승인 대기) |
| N3-03 | 닉네임 설정·중복 검사 | N3-02 | 🔄 진행 중 (규칙·검증·미리보기 + 클라이언트 검증 67건, 서버 저장은 승인 후) |
| N3-04 | 세션 유지 | N3-03 | ⬜ 대기 |
| N3-05 | 기록 연동·이전 | N3-04, G1-07 | ⬜ 대기 |
| N3-06 | RLS·보안 재설계 | N3-05 | ⬜ 대기 |
| N3-07 | 예외 처리·품질 | N3-03 | ⬜ 대기 |
| N3-08 | 데이터 보존 검증·배포 | N3-06, N3-07 | ⬜ 대기 |

---

## 7. 다음 착수 작업

**2026-12-11 기준:** Void 1차 및 목표 3 1차 준비가 배포되었다. Void DB 마이그레이션과 목표 3 인증 DB 마이그레이션은 각각 별도 계획서에 따라 사용자 최종 승인 대기 상태다. **DB 승인 대기 때문에 독립적인 게임 개발·QA를 멈추지 않는다.**

**GPT 확정 순서**: Mirror 보스 설계 문서(**완료** 2026-12-11, `docs/MIRROR_BOSS_DESIGN.md`) → **Mirror 설계 검수(확정 완료 — 개정 2판 최종 확정)** → **Gear Knight 미검증 항목 정리(완료** 2026-12-12, `docs/GEAR_KNIGHT_UNVERIFIED_ITEMS_CMD025.md`**) → Void 실제 플레이 QA·밸런스 검증(승인 요청 중)**.

**2026-12-12 추가**: Gear Knight의 남은 판정은 **사람 플레이**뿐이다(엔진·자동 회피·라이브 기준선 확인 완료). 순서는 ① 정식 1판(H-01) ② T1 격리 창에서 8→10→12(H-02~H-04) ③ 실기기(D-01·D-02). 각 블록의 합격 기준·기록 양식은 `GEAR_KNIGHT_UNVERIFIED_ITEMS_CMD025.md` §5·§9에 있다. 사람 결과가 없으면 난이도·공정성 완료 판정을 하지 않는다.

**2026-12-12 N3 준비(사람 플레이 대기 중)**: 승찬님이 CMD-029 사람 플레이를 나중에 진행하기로 해, 대기하는 동안 **N3 정의·의존성과 클라이언트 검증 기반**을 먼저 구축했다(`CMD-20261212-030` → `docs/N3_AUTH_DEFINITION_DEPENDENCIES.md`, `tests/auth.test.ts` 67검사). N3의 실제 서버 동작(익명 로그인·profiles·RLS·세션·동기화)은 승찬님 승인(G0·G1·G2) 전까지 실행하지 않는다.

### 7-1. 승인 대기 중 즉시 진행할 작업

1. **기어 나이트 무한모드 QA (최우선)**: 사이클 2~4의 변형 패턴, 패턴 조합, 난이도 상승, 생존 가능성을 실제 플레이로 확인한다. 사이클별 플레이 결과와 사망 원인을 기록하고 필요한 조정 후 재검증한다. **8~12사이클 세션 설계는 2026-12-11 확정** — `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md`의 절차·기록지로 실플레이만 남았다(격리 프로필 사용, `?playtest` 구현은 승인 후).
2. **Void 실플레이 QA**: 어려움 난이도 1~4단계, 불가능 난이도 4단계 이후 최종 폭주(22.4초), 무한모드 2사이클 이상을 실제 플레이로 검증한다. 패턴 조합의 회피 가능성과 사망 원인을 기록한다.
3. **기존 QA 마무리**: 모바일 HUD의 좁은 화면 배치, 탭 전환 일시정지, 조작·충돌 판정, 크로노·기어 나이트·Void 회귀 테스트를 진행한다. 실제 기기가 필요한 검증은 PC 테스트로 대체 완료 처리하지 말고 미검증으로 표시한다.
4. **배포·문서 정리**: QA 결과에 따라 수정하고 typecheck·lint·test·build 및 배포 확인을 수행한다. 실제 플레이 검증 결과와 남은 위험을 로드맵에 기록한다.

### 7-2. 승인 대기 항목 (게임 QA와 병행)

0-1. **Mirror Beta 5.1.0 난이도 상향 — 완료(2026-12-13, 자동 검증)**: B2~B5 사거리·조준·유도, 예고·Δ 단축, 밀도 상향. 규칙 위반 0·최소 통로 197px 이상·시작 5곳 생존·전체 4,947검사·`qa:mirror-battle` 통과. **사람 플레이 검증은 미실시** — 정지 상태로는 4단계를 버티지 못하므로 실제 회피 가능성은 사람이 확인해야 한다.
0. **Mirror S5 — 완료(2026-12-13)**: 승찬님 *"전부 승인할게"*로 S5-A(운영 DB 읽기 전용 검증: `boss_id` CHECK 정규식·`convalidated=true`·mirror 0행)와 S5-B(`MIRROR_DB_ENABLED=true`·`main` 머지·GitHub Pages 배포·`Beta 5.0.0`)를 실행했다. 실행·라이브 기록은 `docs/MIRROR_S5_APPROVAL.md` §9. **사람 플레이·실기기·청취는 미완료 유지**(`UNVERIFIED_ITEMS_ALL_BOSSES.md`).
1. **Void DB 마이그레이션**: `docs/DB_MIGRATION_PLAN.md`의 사용자 최종 실행 승인 대기. 계획서 검토 승인 및 ROLLBACK 리허설 허가는 실제 적용 승인이 아니다.
2. **목표 3 인증 DB 마이그레이션**: `docs/DB_MIGRATION_PLAN_AUTH.md`의 별도 검토·승인 절차를 따른다. Void DB 승인과 서로 대체되지 않는다.
3. **승인 확인 원칙**: 계획서의 승인란과 사용자의 명시적 최종 승인 메시지로 확인한다. 정기적인 승인 확인이 설정되어 있어도 개발·QA는 계속하며, 승인을 추정하지 않는다.

### 7-3. DB 변경 금지선

사용자의 해당 계획서별 명시적 최종 승인 전에는 SQL 마이그레이션, DDL/DML, `COMMIT`, `VOID_DB_ENABLED=true` 또는 인증 기능 플래그 활성화를 하지 않는다. 백업·ROLLBACK 리허설 허가는 실제 DB 적용 권한을 포함하지 않는다.

**작업 기록 원칙:** 실제 플레이한 횟수·모드·사이클·결과·수정 커밋·재검증 결과를 남긴다. 플레이하지 않은 항목, 실기기에서 확인하지 않은 항목은 완료로 표시하지 않는다.

---

## 8. 사용자 확인 사항

### 확정(2026-12-11)

1. **기어 나이트 무한모드**: 생존 전용 유지. 반격·승리 없음. 생존 시간과 도달 사이클·단계를 기록
2. **크로노 무한모드**: 기존 반격 규칙 유지. 기어 나이트와 전투 규칙을 무리하게 통일하지 않음
3. **최고 기록**: 1차는 localStorage, 보스·모드별 구분, 새로고침·재접속 후 유지. 로그인 완성 후 서버(사용자별)로 확장하고 기존 로컬 기록을 이전할 수 있는 구조
4. **DB 변경**: 조건부 승인. 적용 전 7종 자료(현재 구조 / 변경 테이블·컬럼 / 기존 데이터 영향 / 백업 방법·확인 결과 / 마이그레이션 SQL / 롤백 / 적용 후 검증)를 제출하고 최종 승인 후에만 실행

### 아직 정하지 않은 것

1. 무한모드 중도 이탈(타이틀 복귀) 시 기록: 설계 권장안은 "기록하지 않음 + 안내 문구"
2. 9사이클 이후 완전 정체: 설계 권장안은 "수치 상한 유지 + G1-05에서 사이클 10+ 구성 변화로 새로움 부여"
3. 크로노 무한모드에도 `REPEAT N` 전용 연출 추가 여부(권장: 추가)
4. 모바일 실기기 테스트: 사용자 폰에서만 가능


> GPT가 먼저 전달하는 비동기 업무 지시는 [`docs/GPT_TO_PICKLE.md`](./GPT_TO_PICKLE.md) 업무 전달함을 확인한다. Pickle은 작업 중 약 5분마다 새 지시를 확인하되, 확인 때문에 개발·QA를 중단하지 않는다. 이 문서의 지시는 별도 승인 없이 DB 변경 권한을 부여하지 않는다.


## 2026-12-11 GPT 독립 검토 — Void QA 준비

- GPT가 `src/game/voidBoss.ts`, `src/components/VoidBattle.tsx`, `src/lib/records.ts`, `src/lib/gameClock.ts`를 정적으로 검토하고, 피클의 실제 플레이 QA를 위한 `docs/VOID_QA_MATRIX.md`를 추가했다.
- 검토는 코드 읽기와 테스트 설계이며, 게임 실행·실플레이·모바일 실기기 QA를 수행한 것이 아니다.
- 코드에서 확인한 구조: 궤도 코어는 프레임당 1회 이동, Void DB 가드는 false, 게임 시간은 프레임 기반, hidden 탭에서 일시정지 핸들러 연결, 불가능 폭주는 120f 예열 + 1,320f 진행 시간표.
- **상태 변경 없음:** V2-03~V2-09의 실플레이·실기기 미검증 표시는 그대로 유지한다. 실제 테스트 결과가 생기기 전 완료로 승격하지 않는다.
- 피클 재활성화 시 `docs/VOID_QA_MATRIX.md`를 참고해 기존 CMD-20261211-001의 QA를 실행하고 결과를 이 로드맵의 V2-09 및 관련 작업에 기록한다.


### GPT 정적 코드 검토 후속 항목 (2026-12-11)

- `docs/VOID_QA_MATRIX.md` 10장에 Void 전투 화면 전환 중 타이틀 이탈 시 예약 타이머가 남을 수 있다는 **P2 후보 가설**을 기록했다.
- `docs/GPT_TO_PICKLE.md`의 `CMD-20261211-002`로 실제 재현을 요청했다.
- 아직 런타임 재현 전이므로 확정 버그로 세지 않으며, 코드 수정도 하지 않았다. 피클은 재현되는 경우에만 수정하고 동일 조건으로 재검증한다.


## 2026-12-11 GPT 독립 검토 — Gear Knight QA 준비

- `src/game/gearKnightCurve.ts`, `src/game/gearKnight.ts`, `src/components/GearKnightBattle.tsx`를 정적으로 확인하고, 최우선 미완료 QA인 무한모드 사이클 2~4용 `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`를 추가했다.
- 사이클 2 교차 투척, 사이클 3 역방향 회전기어·검격 2연타, 사이클 4 교차 투척·곡선 귀환의 실제 발생 여부와 공정성 확인 항목을 정리했다.
- 기존 `CMD-20261211-001`에 Gear Knight 및 Void QA 매트릭스 링크를 추가했다.
- **상태 변경 없음:** 사이클 2~4 실플레이, G1-04~G1-09는 실제 플레이 증거가 없으므로 미완료로 유지한다.


### GPT 정적 검토 후속 — Gear Knight 무한모드 이탈 확인 (2026-12-11)

- `GearKnightBattle.tsx`의 무한모드 `requestExit`가 진행 중 상태로 `bossTurn/playerTurn/paused`만 검사하고 `transition`을 제외하는 점을 확인했다. `advanceEndless`는 단계·사이클 전환 동안 `transition` 상태를 사용한다.
- 전환 중 타이틀 버튼을 첫 클릭했을 때 확인 없이 즉시 이탈할 가능성이 있어 `docs/GPT_TO_PICKLE.md`에 `CMD-20261211-003` 재현 테스트를 추가했다.
- 아직 런타임 재현 전이며 코드 수정은 하지 않았다. 무한모드 QA 완료 판정 및 기존 상태는 변경하지 않는다.


## GPT 독립 작업 및 Pickle 인수인계 경계 (2026-12-11)

- 작업 분담 기준을 docs/GPT_PICKLE_WORK_SPLIT.md에 신설했다.
- GPT 수행 가능: 저장소 문서 교차검토·갱신, 코드 정적 분석, 상태 전이/충돌식/렌더 정합성 검토, 테스트 설계, 명확한 국소 코드 수정(단, 실행·빌드 증거 없이는 완료로 표시하지 않음).
- Pickle 수행 필요: 실제 게임 플레이, 패턴 회피 가능성·난이도·충돌 경계 체감, PC/모바일 조작감, 탭 전환·실기기 QA, 라이브 배포 UI/오디오 확인.
- 승인 대기: DB migration/DDL/DML/COMMIT/RLS/권한/인증·기능 플래그 변경은 별도 사용자 최종 승인 전 금지.
- Gear Knight 충돌 정적 검토: gearKnightHitTest에서 플레이어 반지름 7이 기어·회전기어에는 반영되지만 검격 띠에는 반영되지 않는 차이를 확인했다. 검격 경계에서 시각적 겹침과 피격 판정이 어긋날 가능성이 있어 docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md 9장 및 CMD-20261211-004에 Pickle 재현·수정 판단을 요청했다.
- 상태: 정적 분석/문서화만 완료. 실제 플레이·경계 피격·복합 패턴 회피·수정 후 회귀는 Pickle 실행 대기. Gear Knight의 무한모드 QA 완료 상태는 변경하지 않는다.


### Gear Knight 회전기어 안전 통로 정적 검토 (2026-12-11)

- src/game/gearKnight.ts 및 src/game/gearKnightRender.ts의 gapDeg 계산을 확인했다. 주석상 안전 통로 폭인 gapDeg가 gapHalf와 toothHalf 계산에서 두 번 절반으로 적용되어, 인접 이빨 사이 실제 각도 폭은 gapDeg / 2가 된다.
- 예: 어려움 63° → 약 31.5°, 불가능 75° → 약 37.5°. 렌더링과 hitTest는 동일한 절반 폭을 사용하므로 표시-판정 불일치는 아니다.
- 설정값의 의미가 전체 폭인지 반각인지 확인이 필요해 docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md 11장과 CMD-20261211-005에 Pickle의 설계 의도 확인·실플레이를 요청했다.
- 상태: GPT 정적 계산 완료, 실제 화면·실플레이 및 의도 확인 대기. 코드 수정 없음, Gear Knight QA 완료 상태 변경 없음.


### Gear Knight 후반 사이클 투사체 누적·강화 검격 중첩 검토 (2026-12-11)

- 사이클 9 3단계 및 사이클 10~12 2·3단계의 throw+slash+chain 동시 구성을 정적으로 추적했다.
- 후반 수치(extraChain=1, extraChainShots=2)에서 chain은 톱니 5개 × 톱니당 탄환 7개 = 한 묶음 35개를 생성한다. 이 생성 경로는 spawnThrowWave의 SOFT_CAP=16 검사를 거치지 않으며, 150프레임 재시작 주기와 화면 밖 이탈 전 잔류로 여러 묶음이 겹칠 수 있다. 실제 동시 잔류량·성능은 미검증이다.
- 같은 구간에서 enhancedSlash와 slashEcho가 함께 켜져 강화 검격 호출 2회에 각각 기본 3개+echo 3개가 생성되는 구조(최대 12개 일정)를 확인했다. 의도된 후반 압박인지 실플레이 확인이 필요하다.
- 상세 테스트는 docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md 12장 및 CMD-20261211-006에 기록했다.
- 상태: GPT 정적 검토만 완료. 실플레이·프레임 성능·가독성·회피 가능성은 Pickle 실행 대기. 앱 코드·버전·DB 변경 없음.


## 히든 업적 설계 — 구현 보스 3종 (2026-12-11)

- 사용자 요청에 따라 크로노·기어 나이트·보이드의 히든 업적 조건을 설계 문서 `docs/ACHIEVEMENT_DESIGN.md`에 정리했다.
- 크로노 「시간의 틈새」: 불가능 난이도에서 HP 1인 상태로 폭주 패턴에 진입한 뒤 클리어.
- 기어 나이트 「완벽한 톱니바퀴」: 불가능 난이도에서 회전기어 내부에 HP 소모 없이 머문 유효 시간을 여러 회전기어 패턴 구간에 걸쳐 누적 합산하고, 기준 시간 이상 달성한 뒤 클리어. 임계값과 피해 발생 시 누적 보존 정책은 구현 전 확인 필요.
- 보이드 「사건의 지평선」: 본체와의 거리 밴드를 일정 시간 이상 유지하고 전체 전투 무피격 클리어. 공간 압축 패턴의 좌표 갱신 순서·거리 판정 시점을 반드시 검증. 거리·시간 임계값과 최종 난이도 범위는 구현 전 제안/확인 필요.
- Pickle 후속 지시: `CMD-20261211-007` (NEW). 실제 구현·빌드·플레이·배포는 수행하지 않았다.
- 미러·글리치의 히든 업적은 해당 보스의 공격 패턴 제작 완료 후 별도 설계한다.
- 상태: 문서 설계만 완료 / 코드 구현 대기. 앱 코드·버전·DB·기능 플래그 변경 없음.


## Chrono 무한모드 사이클 구조 전환 계획 (2026-12-11)

- 사용자 방향: Chrono 무한모드를 Gear Knight처럼 4단계 사이클로 진행하고, 12사이클을 최종 강화 기준으로 삼는다. 13사이클 이후는 12사이클 강화 상한을 유지하며 생존을 계속한다.
- 현재 코드 정적 확인: `BossBattle.tsx`는 현재 1~3단계 반격 흐름과 4단계 시간 역행 반복을 사용하며, `infiniteLoop`와 `반복 N` 표기가 남아 있다. Gear Knight와 같은 사이클별 4단계 패턴 곡선은 아직 없다.
- 상세 설계 및 QA 기준: `docs/CHRONO_ENDLESS_CYCLE_PLAN.md`.
- Pickle 지시: `CMD-20261211-008` (NEW). 패턴 조합표, 반격 유지 여부, 수치 곡선, 시간 역행 상태 전이, 기존 기록 호환안을 먼저 제출하고 사용자 확인 후 구현한다.
- 현재 상태: 정적 코드 확인 및 문서 설계만 완료. 코드·버전·DB·기능 플래그 변경 없음. 빌드·실플레이·배포 미수행.


## 2026-12-11 — Pickle 미완료 업무 통합 인수인계

- `docs/PICKLE_MASTER_TASKS.md`를 신설해 기존 Pickle 업무 지시 CMD-001~008, Gear Knight/Void QA, Chrono 무한 사이클 개편, 업적, 인증 준비, DB 승인 경계 및 외부 JSON 백업 검증 대기 항목을 통합 정리했다.
- `docs/GPT_TO_PICKLE.md`에 `CMD-20261211-009`를 추가했다. Pickle은 통합 목록과 기존 상세 문서를 대조하고 업무별 실제 상태를 직접 갱신한다.
- 외부 JSON 백업 파일은 사용자가 업로드한 뒤 실제 파일 재읽기·무결성 검증을 해야 한다. 아직 파일 내용은 확인하지 않았으며 검증 완료로 간주하지 않는다.
- 기존 CMD 상태는 자동 변경하지 않았다. DB 적용 최종 승인 전 SQL 변경·COMMIT·권한/RLS 변경·기능 플래그 활성화는 계속 금지한다.


## 2026-12-11 — Chrono·Gear Knight 전투 연출 개선 요청

- 사용자 요청 3건을 `docs/PICKLE_MASTER_TASKS.md` 12장에 추가했다: Chrono 탄환 일러스트 개선, Gear Knight 기본 검격의 칼 베기 연출, Gear Knight 강화 검격(2연)의 1차 칼 베기 + 2차 톱니 추격 연출.
- `docs/GPT_TO_PICKLE.md`에 `CMD-20261211-010` 등록.
- 세 작업 모두 렌더링/시각 효과만 변경하며 기존 충돌 판정·hitbox·공격 타이밍·공격 범위·피해량은 유지한다. 실제 플레이 및 PC/모바일 가독성 확인 전 완료 처리하지 않는다.
- 문서 전용 변경. 앱 코드·버전·DB·기능 플래그·배포 변경 없음.


## 2026-12-11 — Gear Knight 검격 연출 요구사항 명확화

- `CMD-20261211-010`의 Gear Knight 연출을 사용자 재확인에 따라 구체화했다.
- 기본 검격 및 강화 검격 2연의 첫 번째 공격은 칼 오브젝트 자체를 새로 만드는 것이 아니라, 칼을 휘둘러 베어내는 참격 궤적/잔상으로 표현한다.
- 강화 검격 2연의 두 번째 공격에서 뒤따르는 톱니는 눕힌 자세가 아니라 세운 자세로 표현한다.
- 충돌 판정·hitbox·공격 시점·범위·톱니의 실제 위치/속도·피해량은 변경하지 않는다. 문서 요구사항만 명확화했으며 코드·버전·배포 변경은 없다.


## 전투 타이머 수명주기·탭 전환 정적 검토 (2026-12-11)

- 검토 대상: src/components/BossBattle.tsx, GearKnightBattle.tsx, VoidBattle.tsx.
- 세 컴포넌트의 pauseIfPlaying은 bossTurn/playerTurn만 처리하고 transition은 제외한다. Gear Knight/Void의 사이클 전환 타이머, 세 보스의 반격 후 전환 타이머, Gear Knight/Void의 3200ms 최고 기록 돌파 알림 타이머가 확인됐다. 확인한 타이머 ID는 언마운트 cleanup을 위해 별도 보관하지 않는다.
- 전환 중 탭 비활성화 또는 타이틀 이탈 시 예약 콜백이 남을 수 있다는 위험 가설을 세웠다. 실제 재현 여부는 아직 확인하지 않았다.
- 재현 테스트와 완료 기준은 docs/BATTLE_TIMER_LIFECYCLE_QA.md TL-01~TL-07에 기록했다.
- Pickle 업무 지시 CMD-20261211-011(P1, NEW)을 추가했다. 기존 CMD-002(Void), CMD-003(Gear Knight), CMD-001(탭 전환 QA)을 대체하지 않는다.
- GPT는 정적 검토만 수행했으며 코드 수정·빌드·실플레이·배포는 하지 않았다. 확정 버그로 분류하지 않는다.


## 1-12. Gear Knight 완료 판정 및 Void 착수 게이트 (2026-12-11)

사용자 확정 작업 순서: **Gear Knight를 먼저 충분히 완성한 뒤 Void로 이동한다.** 기존 Void 구현과 QA 계획은 유지하되 Gear Knight 완료 전에는 본격적인 Void 수정 배치로 넘어가지 않는다.

Gear Knight 완료에는 코드 구현뿐 아니라 다음 실증이 포함된다.
- 일반 난이도 및 불가능 난이도 전체 단계·복합 패턴·최종 폭주 플레이 검증
- 무한모드 사이클 2~4, 변형 패턴, 후반 9~12사이클, 13+ 상한 재사용 검증
- 후반 chain 탄환 누적량·SOFT_CAP 우회·프레임 성능·강화 검격/echo 중첩의 실제 회피 가능성 확인
- 검격 충돌 경계·회전기어 안전 통로·전환 중 이탈·타이머 수명주기 확인
- HUD와 PC/실제 모바일 조작·성능 검증
- CMD-010의 참격/톱니 시각 연출이 기존 충돌 판정·공격 타이밍을 바꾸지 않았는지 확인
- typecheck/test/build, 수정 후 동일 조건 회귀, 배포본 확인 및 기록 보존

세부 체크리스트는 docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md 14장, 통합 인수인계는 docs/PICKLE_MASTER_TASKS.md 13장을 기준으로 한다. 실플레이 증거가 없는 항목은 미완료로 유지한다.

**Void 전환 게이트**: Gear Knight 필수 항목 통과 또는 잔여 미검증 항목에 대한 명시적 사용자 승인 전에는 Void 본격 수정 작업으로 넘어가지 않는다. Void 관련 기존 CMD와 docs/VOID_QA_MATRIX.md는 취소하지 않고 대기시킨다.


## 1-13. Gear Knight chain 탄환 수명·누적 정적 검토 보강 (2026-12-11)

CMD-006 보강 검토에서 후반 chain 패턴의 탄환 수명과 단계 경계를 추가 확인했다.
- 9~12사이클의 3패턴 공격 창은 630프레임이며 chain 재시작 간격은 150프레임이다.
- 후반 chain 한 묶음은 톱니 5개 × 7발 = 최대 35발이다. 탄환은 `outFrames=9999`, `returning=false`로 생성되어 화면 경계 밖으로 나갈 때까지 잔류하고, 일반 투척 SOFT_CAP=16 경로를 우회한다.
- 따라서 공격 창 내부에서 여러 묶음이 겹칠 수 있다. 반면 `advanceEndless()`는 단계 전환 시작 시 `createGearKnightState()`로 상태를 초기화하므로 다음 단계까지 잔류한다고 단정하지 않는다.
- QA에서 공격 창 내 최대 잔류량·chain 재시작 횟수·프레임/입력 지연·실제 회피 공간을 기록하고, 단계 경계 초기화도 따로 검증하도록 했다.
- 상태: 정적 분석만 완료. 코드 변경·밸런스 조정·실플레이·빌드·배포 없음. CMD-006은 기존 NEW 상태 유지.


## 1-14. Gear Knight chain 재시작·잔류 계측 보강 (2026-12-11)

최신 코드 재확인으로 CMD-006의 계측 조건을 구체화했다. 후반 endlessMods는 extraChain=1, extraChainShots=2, speedScale=1.20이므로 기본 4개에 1개가 추가된 chain 기어 5개, 기어당 7발로 묶음당 최대 35발이다. 실제 이동 속도는 gearDifficulty에 따라 hard 5.5 또는 impossible 5.0 기본값에 1.20을 곱하므로 적용 난이도를 함께 기록해야 한다.

기어 초기 x=-30/65/160/255/350, engageAt=18/36/54/72/90. 630프레임 공격 창에서 150/300/450/600프레임 검사 때 chainGear가 모두 비활성화되어 있으면 재시작한다. 조건부로 최초 포함 최대 5묶음·175발 생성이 가능한 정적 상한 추정이며, 실제 동시 잔류량은 아니다. chain 탄환은 1.8px/frame으로 이동하며 화면 경계를 벗어나야 thrown에서 제거된다.

또한 비활성 chainGear는 배열에서 즉시 제거되지 않는다. Pickle은 chainGears 배열 길이/active 개수, thrown 최대 길이, 화면 내/밖 탄환 수, 묶음별 시작 tick과 발사량, 프레임/입력 지연 및 무피격 회피 가능성을 계측한다. 객체 배열 잔류 자체를 성능 버그로 단정하지 않는다. 실측 전 코드 수정 금지.


## 1-15. 12사이클 무피격 완주 검증 기준 (2026-12-11)

Gear Knight 무한모드의 숙련도 목표를 검증 가능하게 구체화했다. 사이클 1-1부터 사이클 12-4 종료 후 13-1 진입까지 HP 손실 0으로 통과 가능한지 확인한다. 13사이클은 종료가 아니므로 테스트 완료 지점은 12사이클 전체 통과 및 13-1 진입이다.

성공 시 연속 영상/캡처, 기기·브라우저·입력 방식, 사이클/단계별 HP와 피격 로그를 남긴다. 실패 시 실패 횟수만으로 불가능 판정하지 않고, 피격 시점의 패턴 조합·좌표·충돌 원인·대체 회피 경로를 기록해 강제 피격과 조작/경로 선택 문제를 분리한다. 실플레이 증거 없이 무피격 완주 가능/불가능을 확정하지 않는다.



## 1-16. Gear Knight chain 발사량 정정 및 전환 경계 정적 확인 (2026-12-11)

- 기존 CMD-006 보충에 기재된 5묶음·175발은 마지막 600f 재시작 묶음의 발사 대기 시간을 반영하지 않아 정정했다.
- Arena 폭 480px, chain 속도 6px/frame, 초기 위치 및 engageAt, 630f 공격 창을 적용하면 첫 묶음과 150/300/450f 재시작 묶음은 각 최대 35발, 600f 마지막 묶음은 첫 기어의 7발만 공격 창 안에서 생성 가능하다. 따라서 정적 생성량 상한 추정은 147발(35×4+7)이다. 실제 실행 로그/동시 잔류량이 아니므로 Pickle의 계측 전까지 확정 실측치로 쓰지 않는다.
- advanceEndless()는 전환 시 createGearKnightState()로 상태를 교체해 이전 단계 구조물을 초기화한다. 단계 간 탄환 이월과 한 공격 창 내부 누적을 구분한다.
- requestExit()의 endless 진행 판정에서 transition 누락을 확인했다. 전환 중 즉시 이탈 분기와 타이머 ID 미보관 문제를 CMD-003/CMD-011에 연결했다.
- 코드·앱 버전·DB·기능 플래그·배포 변경 없음. 정적 검토 및 문서 수정만 수행했고, 빌드·실플레이·모바일 QA는 미수행이다.



## 1-17. Gear Knight 사이클 10~12 복합 패턴 정적 구성 검토 (2026-12-11)

- endlessSequence()와 endlessMods()를 확인했다. 10~12사이클 2·3단계는 throw+slash+chain이며 enhancedSlash와 slashEcho가 활성화된다. 한 공격 창에서 검격 일정은 최대 12개가 생성될 수 있다.
- rotor+slash는 fairSequence()에서 slash를 제외하지만 chain+slash+throw는 허용된다. 따라서 후반 난이도 검증은 이 조합을 중심으로 진행한다.
- 검격 예고·발사 순서, 연쇄 기어와 투척 탄환의 교차, 안전 공간, 모바일 조작 가능성을 CMD-006 QA 체크리스트에 추가했다.
- 이는 정적 패턴 구성 확인이다. 실제 회피 가능성·무피격 완주·강제 피격 여부는 Pickle 실플레이 대기이며, 코드 수정·빌드·배포는 하지 않았다.



## 1-18. Gear Knight 강화 검격 재시작 시간 기준 오류 발견 (2026-12-11)

- maintainPatterns()의 재시작 경로가 enhancedSlashSecondWaveStarted를 false로 초기화하지만, 2차 검격 실행 조건은 전역 segmentTick >= 138을 사용한다. 150f 이후 재시작 시 새 묶음의 대기 없이 같은 프레임에 2차 묶음이 생성될 수 있다.
- 사이클 10~12의 630f 공격 창에서 300f·600f 재시작 조건이 충족되면 공격 창 누적 최대 36개 SlashAttack 객체가 생성될 수 있다는 정적 추정(초기 12 + 재시작별 12×2)을 QA 문서에 추가했다. 이는 동시 활성 수가 아닌 생성 객체 수이며, 런타임 계측이 필요하다.
- CMD-006에서 재현 로그, 묶음별 시작 tick 기준 수정, 전 난이도/사이클 회귀 테스트를 우선 수행하도록 했다.
- 코드 수정·빌드·실플레이·배포는 아직 하지 않았다.

## 1-19. Gear Knight 8~12사이클 실플레이 세션 설계 확정 (2026-12-11, CMD-20261211-023 ①)

- 설계 문서: `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md`(신규). 문서 전용이며 게임 코드 `src/`·기록 시스템·저장 구조·DB·인증·버전·배포 무변경(`Beta 4.2.10` 유지, 번들 417.69kB 동일).
- **진입**: 지금은 자연 진입만 가능하며 60fps 기준 **8사이클 4:30 / 10사이클 5:59 / 12사이클 7:28**이 걸린다. 하트는 사이클이 올라도 회복되지 않으므로 자연 진입 8사이클은 "하트 5"가 아니라 "1~7사이클에서 잃은 하트를 안은 상태"다.
- **테스트 진입**: `?playtest=N` 전용 모드(약 60~90줄, 4파일)를 설계만 했다. `modeRules`를 `recordTarget:'none'`으로 두어 기록을 쓰지 않고, URL 파라미터가 없으면 경로 자체가 열리지 않는다. 연습 모드 확장(GPT 원안)은 단일 패턴·450f·전환 없음 때문에 부적합으로 판단해 보류 권고.
- **기록 분리**: 코드 확인 결과 무한모드는 DB에 쓰지 않고(`saveRecord`는 normal/impossible 전용) 위험은 `localStorage` 최고 기록 1건뿐이다. 테스트 8사이클은 패배 시 기존 최고 기록을 덮어쓰므로 T1(격리 프로필·시크릿 창, 코드 0줄)을 1차 세션 표준으로 정했고, 사후 확인 3줄(격리 창 최고 `—`, 평소 프로필 값 동일, DB 최근 기록 동일)을 요구한다.
- **관찰**: 8·10·12사이클 × 4단계 12개 체크포인트, 밀집도 D0~D4, 안전 공간 S0~S3, 피격 이벤트 11필드·원인 코드 8종·반복 판정 규칙, 세션 25분·중단 규칙 4개, `[엔진]/[자동]/[사람]/[라이브]` 4구분 태그.
- **검증 상태**: 엔진 기준값은 현재 트리에서 36케이스 재실행(상한 초과 0·최대 16·톱니 최대 55발). **사람 플레이·라이브·실기기는 미실시** — G1-08·G1-09는 여전히 미완료다.
- **승인 필요**: `?playtest` 구현 — **GPT 보류**(재요청 기준 5개: `recordTarget:'none'` 보장·정식 기록 불변·업적/해금/통계 미반영·TEST 배지 상시·8·10·12 외 거부). 테스트 모드 보상 제외 원칙은 **확정**, 연습 모드 변경은 **하지 않기로 확정**.
- **GPT 검수(2026-12-11)**: E 설계 **승인**. T1 1차 표준·별도 테스트 모드 판단·8-3·12-4 우선 관찰 모두 승인(`1.4px`·`-7.3px`는 엔진·자동 값이며 사람 증거 아님). `?playtest`는 보류. **다음: Mirror 보스 설계 문서(8개 항목, 구현 금지) — `CMD-20261211-024` 착수 승인.**

## 1-20. Gear Knight 미검증 항목 정리 (2026-12-12, CMD-20261211-025)

- 산출물: `docs/GEAR_KNIGHT_UNVERIFIED_ITEMS_CMD025.md`(신규). 문서·검증 계획 전용이며 게임 코드 `src/` 0줄·기록 구조·DB·인증·버전·배포 무변경(`Beta 4.2.10` 유지, 번들 417.69kB / gzip 121.96kB 동일).
- **4구분 실시/미실시**: 엔진 **실시(재실행)** · 자동 회피 **실시(하네스 내장)** · 사람 플레이 **미실시(0판)** · 라이브 **부분**(배포 번들 문자열 검사만). 네 구분이 서로 대체되지 않는다는 원칙을 문서 전체에 적용했다.
- **엔진 재실행(커밋 `6358a61`)**: 2~4사이클 36케이스+안전경로 6(피격 19회, 상한 초과 0) · **5~7사이클 36케이스 최초 계측**(피격 5사이클 15 > 6사이클 13 > 7사이클 8, **비단조**, 5사이클 피격 15회 중 14회가 투척 기어) · 8~12사이클 84케이스(초과 0·최대 16·톱니 최대 55발·8-3 1.4px·12-4 −7.3px로 직전 기록과 **동일**).
- **미검증 목록**: P1 8건(정식 1판·8사이클 4단계·10사이클·12사이클/12-4·2~4 체감·5~7 체감·안드로이드 실기기·실기기 사운드), P2 9건(라이브 장시간·콘솔·탭 전환·중도 이탈, 17개 밀집 시인성, 배너 색 구분, 아레나 304px·가로 모드·`?playtest` 결정), P3 5건. 항목마다 검증 방법·합격 기준·필요 협조·예상 시간을 붙였다.
- **T1 절차**: 6단계(스냅숏 → 시크릿 창 → 진입 전 `무한모드 기록 없음`·`최고 —` 확인 → 세션 → 사후 값·해시 동일 → DB 8건 동일)와 기록 보호 확인 3줄, 실기기 대체 규칙(A만·T0 금지)을 공식 절차로 정리.
- **게이트**: `QA_MATRIX` 14장 A~C 항목별 상태(충족/부분/미충족)를 근거와 함께 매핑. **체크박스는 하나도 체크하지 않았다** — 사람 플레이 증거가 없으므로 G1-08·G1-09·G1-10은 미완료 유지.
- **다음**: 사람 검증 순서(A 정식 1판 → B T1 3판 → C 실기기) 확정, **Void 실플레이 QA·밸런스 착수 승인 요청**.

 
## 2026-12-11 — 사용자 순서 변경 및 Void 정적 검토

### 진행 순서 결정
- 사용자의 명시적 결정에 따라 Gear Knight 완료 게이트의 미검증 항목을 완료 처리하지 않고 Void 작업을 먼저 진행한다.
- Gear Knight의 실플레이·모바일·성능·전환 타이머 QA는 기존 CMD와 QA 매트릭스에 남겨 Pickle이 후속 수행한다.
- 이 순서 변경은 Gear Knight의 완성/QA 통과 선언이 아니다.

### Void 정적 검토 결과 (CMD-20261211-012)
- `src/components/VoidBattle.tsx`에서 endless/impossible은 `voidDifficulty='impossible'`로 시작한다.
- `src/game/voidBoss.ts`의 `voidPullMax()`는 불가능 기본값 1.05×1.2×무한 1사이클 배율 1.0=1.26을 계산하고 1.2 상한에 포화시킨다. 따라서 무한모드 1~12사이클 흡인 곡선이 현재 계산식에서 작동하지 않는다.
- 공간 압축은 불가능 기본 0.54에 무한 1사이클 행 0.34를 더해 0.88이 되고, stage 배율 적용 전부터 0.6 상한을 넘는다. 압축 깊이 사이클 곡선도 조기 포화된다.
- 수치 표의 값이 난이도 기본값에 대한 배율인지 최종값인지 설계 의도가 불명확하므로 GPT는 공식을 변경하지 않았다.
- Pickle은 1·6·12사이클 적용값 계측, 설계 의도 확인, 수치표·공식 제안, 사용자 확인, 회귀/실플레이 검증을 수행한다.
- 기존 CMD-20261211-001/002 Void 실플레이·전환 타이머 QA를 유지한다.
- **검증 상태**: GitHub 코드 정적 검토만 완료. 코드 수정·typecheck·test·build·실플레이·배포 없음.

 
## 2026-12-11 — 사용자 업로드 DB 백업 CSV 대조 검증

- `clock_tower_records_rows.csv` 139행을 실제 열어 검사: 6개 컬럼, 빈값·중복 ID·중복 행 없음.
- CSV와 Supabase `clock_tower_records_backup_20261211`의 정규화 canonical MD5가 모두 `16595083dafdbd4408a11c40024a73d3`로 일치해 전체 행 필드 내용이 동일함을 확인했다.
- 현재 원본 테이블 146행 중 백업 139행은 모두 보존되고 값 변경 0건, 스냅숏 이후 추가된 행 7건을 확인했다. 추가 행은 chrono/gearknight 기록이며 그대로 보존한다.
- 현재 CHECK 제약은 여전히 chrono/gearknight만 허용하고 Void 행은 0건. DB 변경/COMMIT/기능 플래그 활성화 없음.
- 업로드 파일은 CSV이며, 계획서에 기록된 JSON 사본과 동일 형식이라고 주장하지 않는다. 기존 JSON 저장·재읽기 기록은 DB 계획서 4-4에 별도로 유지한다.
- 상세: `docs/DB_MIGRATION_PLAN.md` 9장.

 
### Void 무한모드 탄환 상한 정적 검토 (CMD-20261211-012 보강)
- `voidCycleRow()` 주석은 화면당 90발 상한을 명시하지만 `pushBullet()`/ `stepBullets()`에는 전투 전체 탄환 수 제한이 없다. 궤도 파동별 `Math.min(28,count)`는 단일 파동 제한일 뿐이다.
- 사이클 12 4단계에서 26발씩 약 162프레임 간격으로 궤도 파동이 재생성되고 life 520f가 유지되어, 486f 무렵 궤도탄 4묶음 104발이 겹칠 수 있다는 조건부 정적 추정을 기록했다. 런타임 관측값은 아니다.
- Pickle은 실제 최대 배열 길이·종류별 탄환 수·FPS를 계측하고 90발 cap의 의도를 확인한다. 사용자 승인 전 임의 cap/탄환 제거 로직을 추가하지 않는다.
- 상세: `docs/VOID_QA_MATRIX.md` 14장.

 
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

 
#### CMD-20261211-012 계산표 — 실제 공식에 대입한 사이클 1·6·12 값
`voidBase('impossible')` 기준값과 `voidCycleRow()`를 현재 코드 공식에 대입한 정적 계산이다.

| 사이클 | pull raw | 적용 pullMax | compress raw (stage 1) | 적용 compress depth | speed multiplier | cadence multiplier | bulletBonus 합계 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 1.05×1.2×1.0 = 1.26 | 1.2 | (0.54+0.34)×1.03 = 0.9064 | 0.6 | 1.18×1.0 = 1.18 | 0.84×1.0 = 0.84 | 10 |
| 6 | 1.05×1.2×1.025 = 1.2915 | 1.2 | (0.54+0.44)×1.03 = 1.0094 | 0.6 | 1.18×1.05 = 1.239 | 0.84×0.93 = 0.7812 | 13 |
| 12 | 1.05×1.2×1.06 = 1.3356 | 1.2 | (0.54+0.50)×1.03 = 1.0712 | 0.6 | 1.18×1.1 = 1.298 | 0.84×0.85 = 0.714 | 14 |

- 따라서 현재 표에서 실제 증가하는 항목은 공격 시간·탄환 보정·속도 배율·패턴 간격이다. 흡인 최대치와 압축 깊이는 상한에 조기 포화된다.
- 압축 raw 값은 stage 1 기준이며 stage 4에서는 `(1+4×0.03)=1.12` 배율이 적용되므로 역시 0.6에 포화된다.
- 이 표는 계산 검증용이며 밸런스 목표값이나 수정 승인값이 아니다.

 
### Void 특이점 붕괴 안전 통로 각도 검토 (CMD-20261211-013)
- `blastWave()` 탄환 제외 각도는 ±15° 미만이지만 `drawVoidCollapse()` 파란 안전 통로 표시는 ±16°다.
- easy 18발 및 hard 24발 구성에서 정확히 15° 경계 탄환이 제외되지 않고 생성되면서 시각적 안전 영역 안쪽에 나타날 수 있다.
- Pickle이 실제 재현 후 렌더/판정 공통 각도 상수 적용안을 검토하고 난이도별 회귀 및 모바일 가독성을 확인한다.
- GPT는 정적 분석만 수행했고 코드 변경/실플레이는 하지 않았다.


## DB 마이그레이션 완료 (2026-12-11)
- 승인 후 `allow_void_boss_records_preserve_live_rows` 적용: `boss_id` CHECK에 void 허용.
- 운영 146행(chrono 82 / gearknight 64 / void 0), 백업 139행, 추가 7행 보존. 백업 누락/기존 값 변경 0.
- `convalidated=true` 확인. Void INSERT 및 앱 기능 활성화는 별도 단계이며 `VOID_DB_ENABLED=false` 유지.


## G1-01 후속 — Void DB 저장 기능 활성화
- DB CHECK 제약에 void 허용 완료, 기존 운영 146행 및 백업 139행 보존 검증 완료.
- `src/lib/records.ts`의 `VOID_DB_ENABLED=true` 활성화 완료. GitHub Actions Typecheck/Build/Deploy 성공(run 368).
- Void 일반/불가능 승리 및 비연습 패배 저장 호출을 활성화했다. 연습/무한모드 정책은 기존대로 유지.
- 실플레이를 통한 실제 DB 저장/조회 검증은 Pickle 후속 QA(CMD-20261211-014)로 남아 있다. 운영 QA용 임의 INSERT 및 기존 기록 변경/삭제는 별도 승인 전 금지.


## Gear Knight·Void QA 실행 결과 (2026-12-11, CMD-20261211-001~006)

- 실행: 2026-12-11 16:00~17:00 KST / 기준 `97e13ad`(`Beta 4.0.2`) → 수정 `3824107`(`Beta 4.0.3`) 배포 완료(Actions run 48735047129 성공, 라이브 표기 확인)
- 도구: 실제 게임 모듈 헤드리스 계측, 실제 컴포넌트를 jsdom에 마운트한 고정 프레임 실행(자동 회피 봇 포함), 라이브 배포본 PC 플레이
- 상세 표·수치는 `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 22장, `docs/VOID_QA_MATRIX.md` 16장에 있다.

### 완료 (수정·재시험까지)

| 항목 | 결과 |
| --- | --- |
| CMD-20261211-003 기어 나이트 전환 중 이탈 | 재현 → `transition`을 진행 중 판정에 포함 → 1차 클릭 확인·2차 클릭 이탈로 재시험 통과 |
| CMD-20261211-002 보이드 전환 중 이탈·타이머 | 재현 → 진행 중 판정 수정 + 예약 타이머 정리 → 언마운트 후 콜백 실행 0건으로 재시험 통과 |

### 계측 완료 · 승인 대기 (판정·난이도가 바뀌어 임의 수정하지 않음)

1. **검격 판정에 플레이어 반지름 미반영(CMD-004)** — 검격은 중심점만 비교해 중심이 띠 밖 0.5~6.9px인 구간이 무피격(기어·회전기어는 반지름 7 반영). `width/2 + 7`로 고치면 강화 검격 판정 폭 40→54px(35% 확대).
2. **회전기어 이빨 최근접점 계산 오류(CMD-005)** — 이빨 각도 밖에서는 실제 각도차가 아닌 이빨 끝 각도의 현 거리를 쓴다. 그려진 통로가 최대 3.84°까지 더 넓게 통과되고, 불가능 4단계(`rotorGapDeg:88`)에서는 그려진 통로가 호 반경 112~132px 구간에서 모든 각도에 피격이다(안전 반경은 111px 이하·133px 이상). 최근접점을 `max(0,|diff|-toothHalf)`로 고치면 75° 통로가 41.3°→약 18.8°로 좁아진다. `gapDeg`를 전체 폭으로 재정의하는 안은 통로가 2배가 된다.
3. **강화 검격 2차 묶음 재시작 타이밍(CMD-006)** — 전역 `segmentTick>=138` 기준 탓에 300f·600f 재시작과 같은 프레임에 2차 묶음이 생성된다. 묶음 시작 tick 기준으로 바꾸면 창당 SlashAttack 생성이 36→30개.

### 측정 결과 요약

- chain 탄환: 630f 창에서 5묶음 시작(tick 0/150/300/450/600), 실제 발사 141~144발, `thrown` 최대 51개(화면 안 41개), `chainGears` 배열 최대 25개. SOFT_CAP=16 우회는 사실이나 동시 잔류가 51개 수준이라 성능 문제는 아니다.
- 엔진 프레임 비용 평균 0.006~0.015ms, 최대 0.82ms. 원격 브라우저는 30fps 상한이라 라이브 FPS는 성능 근거로 쓰지 않았다.
- 실플레이: 기어 나이트 무한 2사이클 2단계(라이브 41초) / 8사이클 4단계(자동 17,399f), 보이드 무한 1사이클 2단계(라이브 11초) / 3사이클 3단계(자동 4,819f), 보이드 불가능 4단계→폭주(1,447f)→승리(자동), 크로노 보통 회귀(라이브). 콘솔 오류 0건.

### 미검증 (완료로 표시하지 않음)

- 실제 모바일 실기기 터치 조이스틱·HUD 배치·발열 (CMD-001, VQ-M01~M03)
- 실제 탭 전환 일시정지·복귀 무적: 원격 브라우저에서 탭을 바꿔도 정지 오버레이가 뜨지 않아 환경 한계로 판정 불가. jsdom에서 visibilitychange 이벤트를 직접 발생시켰을 때는 `paused` 전환이 정상 동작
- 기어 나이트 사이클 9~12 실플레이(자동 플레이 최고 8-4), 보이드 2사이클 이상 라이브
- 전환 상태의 일시정지·재개 설계(CMD-20261211-011 범위)


## 2026-12-11 — 전투 전환 일시정지·Void 안전 통로 정합 (CMD-20261211-011·013, Beta 4.1.2)

- 범위: 타이머 수명주기(CMD-011), 특이점 붕괴 안전 통로 각도(CMD-013) 구현·검증·배포. CMD-004·005·006·012는 GPT 상의 결과 **사용자 승인 대기**로 코드 불변.

### 완료 (수정·재시험·배포)

| 항목 | 결과 |
| --- | --- |
| CMD-011 타이머 수명주기 | Chrono 일반·불가능 900ms 대기를 `pendingTimersRef` + `scheduleNextAttack()`으로 관리, 일시정지 시 보류·재개 시 남은 시간(892ms)으로 복원, 언마운트 시 정리. Gear Knight·Void는 `transition`도 일시정지 대상에 포함하고 전환 continuation·남은 시간(899ms)을 보존 |
| CMD-013 안전 통로 각도 | `COLLAPSE_GAP_HALF_DEG = 15` 공통 상수화(생성·판정 불변, 표시만 16°→15°). `npm run test:void` 60건 |

### 계측 완료 · 승인 대기 (코드 불변)

- CMD-004 검격 `half+pr`(강화 검격 판정 40→54px), CMD-005 회전기어 최근접점 수정(75° 통로 41.3°→18.8°), CMD-006 강화 검격 2차 묶음(창당 36→30개), CMD-012 Void 흡인·압축 곡선(1사이클부터 상한 포화, 1사이클 압축 0.6 vs 불가능 단독 0.556).
- 상세: `docs/GPT_TO_PICKLE.md`(GPT 상의 결과·승인 요청 자료), `docs/BATTLE_TIMER_LIFECYCLE_QA.md` 6장, `docs/VOID_QA_MATRIX.md` 17·18장, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 23장.

### 측정 요약

- Chrono 일반 900ms: 숨김 중 다음 공격 시작 0건, 복귀 후 남은 시간만 대기, 3회 반복에도 공격 1회·타이머 누적 0.
- Gear Knight/Void 전환: 숨김→`paused`, 숨김 중 사운드 0건, 복귀 후 재예약. Void 무한 5,000f에서 전환 10회(1-2→3-3) 반복에도 단계·사이클 중복 0건, 최대 예약 타이머 1개.
- Void 붕괴: 8개 난이도·사이클 조합에서 통로 안쪽 탄환 0발(생성 수 불변: easy 10·normal 13·hard 12·impossible 20).
- Void 동시 탄환: 전체 최대 168발(7-2), 12-4 155~160발 — 90발은 강제 상한이 아니어서 주석만 정정.
- Void DB: 저장 호출 경로 실측(일반·불가능 승리/패배 호출, 무한·연습 미호출), 운영 DB read-only 147행(chrono 82 / gearknight 64 / void 1).

### 미검증 (완료로 표시하지 않음)

- 실제 모바일 실기기 탭 전환·홈 이동 후 복귀, 실제 브라우저 탭 전환(원격 브라우저에서 정지 오버레이 미표시)
- Void 일반·불가능 승리의 자연 발생 기록이 운영 DB에 쌓이는지(패배 1건만 확인)
- 1° 통로 각도 차이의 사람 눈 시인성

### 배포·라이브 확인

- 커밋 `1917def`(본 수정) → Actions run `48739669439` Typecheck·Build·Pages Deploy 성공, `01559c2`(패치노트 순서) run `48739833922` 성공. 라이브 `https://surerjw.github.io/BBS/?v=4`에서 `Beta 4.1.2` 표기와 패치노트 순서 확인.
- 라이브 플레이: 보이드 일반 — 특이점 붕괴 예고 링·4개 안전 통로 정상 표시, 회피 카운트다운 진행(중도 이탈, 기록 생성 없음). 크로노 보통 — 1단계 → 반격 창 → 공격 성공 → 900ms 뒤 2단계 패턴 시작(새 타이머 경로) 확인 후 중도 이탈.
- 같은 시각 다른 배치가 CMD-010 연출 개선을 `Beta 4.1.1`로 먼저 배포해, 이 배치는 `Beta 4.1.2`로 번호를 올려 병합했다(패치노트 두 항목 모두 유지).


## 2026-12-11 — 판정 경계·회전기어 통로·무한모드 곡선 수정 (CMD-004·005·006·012·010 후속, Beta 4.2.0)

- 범위: 사용자가 "버그나 난이도 조절 등은 그냥 바꿔"(2026-12-11)로 수정 권한을 일임 → GPT 상의로 수치·공식 확정 후 **Beta 4.1.2에서 보류했던 네 항목을 실제 반영**. CMD-010 후속 톱니 축소 PATCH 포함.
- 기준선 `90ce0e4` → 수정 커밋 `11d99ce`, Actions run `48743487305`(Typecheck·Build·Pages Deploy 성공).

### 완료 (수정·검증·배포)

| 항목 | 결과 |
| --- | --- |
| CMD-004 검격 판정 | 판정에 플레이어 반지름(+7) 반영, 띠 폭 7px 축소(63/49/39/33). 판정 반폭 38.5/31.5/26.5/23.5px (현행 +3.5px) |
| CMD-005 회전기어 | 최근접점 `max(0,\|diff\|-toothHalf)`로 수정, `gapDeg`=전체 통로 폭(60/50/39/45/50). 통과 폭 39.5/30.5/20.3/26.3/**31.3**(불가능 4단계, 수정 전 0°) |
| CMD-006 강화 검격 | 2차 묶음을 `slashStartTick + 138f` 기준으로 수정. 630f 창 묶음 0/138/300/438/600, 생성 30개(수정 전 36) |
| CMD-012 Void 곡선 | `s=(cycle-1)/11`. 흡인 1.05→1.20, 압축 1단계 0.5562→0.6000, 13+ 재사용. 4단계 압축은 전 사이클 상한 |
| CMD-010 후속 | 강화 2연타 톱니 그리기 반경 0.9배(판정·타이밍 불변) |

### 검증

- `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), `npm run test:gear` 신규 42건, `test:void` 64건, 전체 637건 통과(닉네임 76·chrono 404·achievements 51), `npm run build` 성공.
- 라이브 `https://surerjw.github.io/BBS/?v=5`(`Beta 4.2.0`): 회전기어 연습에서 넓어진 통로 렌더 확인, 강화 검격 예고·발사 확인, 패치노트 최상단 4.2.0 표시, 콘솔 오류 0건.

### 미검증 (완료로 표시하지 않음)

- 불가능 4단계 회전기어 통로를 **사람이 실제로 통과**하는 것(기하·단위 테스트만).
- 무한모드 12사이클 풀런·후반 사이클 chain/강화 검격 실플레이, `slashEcho` 톱니 축소의 라이브 스크린숏.
- Void 무한모드 새 곡선의 체감 난이도(1·6·12사이클), 실제 모바일 실기기.
- Gear Knight 완료 게이트(1-12)는 그대로 유지보류.

### 다음

- 사용자 플레이 피드백으로 통로 폭·검격 폭 추가 조정 여부 판단.
- GPT가 24장(검격 연출 재설계: 칼 본체 대신 세워진 검의 직선 참격 흔적)을 새 렌더 전용 지시로 전달 → 별도 PATCH로 진행.


## 2026-12-11 — 기어 나이트 검격 연출 재설계 (직선 참격 흔적, Beta 4.2.1)

- 범위: 사용자가 GPT와 확정한 검격 연출 방향(칼 본체 대신 세워진 검이 지나간 직선 참격 흔적, 2연타 후속타는 세워진 톱니가 검흔을 따라 진행)을 **렌더링 전용**으로 구현. 지시 문서: `docs/GPT_TO_PICKLE.md` "사용자 추가 지시" 2건, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 24·24-1장.
- 커밋 `40d79aa`(본 구현)·`2cf1d30`(띠 채움·중심선 대비 조정), Actions run `48744849955`·`48745164540` 성공, 라이브 `Beta 4.2.1`.

### 완료

| 항목 | 결과 |
| --- | --- |
| 칼 오브젝트 제거 | 검신 그라디언트·날 경계·풀러·금장 척추·반사선·가드·기어 문장·`giantBladePath`/`drawBladeGearMark` 제거 |
| 참격 흔적 | 판정 띠 중심축에 은백색 2.6px + 흰 심 1px, 청백 잔광 ±3~7px, 4프레임 섬광 + 14프레임 입자 |
| 예고 | 지나갈 참격선 + 참격선 위 진행 금지표만(칼 들어올림 연출은 기사 스프라이트만) |
| 위험 폭 표시 | 띠 채움(발사 0.42→0.31, 예고 0.30→0.19)·±half 경계선 유지 — 4.2.0 폭 표시 규칙 그대로(판정은 ±width/2+플레이어 반지름 7) |
| 2연타 후속타 | 세워진 톱니 행렬이 검흔 축을 따라 진행(CMD-010 10% 축소 유지) |
| 불변 검증 | 변경 파일은 `gearKnightRender.ts`·`TitleScreen.tsx`·`PatchNotesModal.tsx`뿐. `gearKnight.ts`·`GearKnightBattle.tsx` 0줄 |
| 검증 | typecheck·eslint(오류 0)·전체 637건·build 통과, 라이브 검격 연습 기본형 예고/발사 스크린숏, 콘솔 오류 0건 |

### 미검증

- `slashEcho` 후속타 라이브 화면(무한 3사이클 이상 필요), 실제 모바일 화면·발열, 연출 체감(사용자 판단).
- 게임에는 검격 연출 on/off 설정이 없어 "연출 on/off" 항목은 해당 없음으로 기록.


## 2026-12-11 — Pickle 작업 순환·다음 작업 갱신 규칙

### 운영 절차 (상시 적용)

1. Pickle은 현재 작업을 마치면 이 문서와 관련 QA 문서를 확인하고, 완료/미완료/차단 항목을 갱신한다.
2. 다음 작업은 **Pickle이 실제로 보고한 계획·실측 결과·미해결 이슈**를 근거로 선정한다. 추정으로 Pickle의 약속이나 승인된 작업을 만들어내지 않는다.
3. 다음 작업 후보, 목적, 관련 파일/문서, 위험 범위, 검증 방법을 GPT에게 먼저 보고한다.
4. GPT와 사용자의 협의가 끝난 뒤 구현한다. 판정·난이도·공격량·DB·저장 구조 등 동작 변경은 기존 승인 규칙을 따른다. 렌더링 전용·문서·테스트 등 안전한 작업도 영향 범위를 먼저 명시한다.
5. 구현 후 Pickle은 커밋, Actions, 테스트, 라이브 확인, 실제 플레이 QA, 미검증 사항을 보고하고 문서를 갱신한다. 이후 1번으로 반복한다.
6. 실플레이·모바일·자연 발생 DB 기록처럼 아직 증거가 없는 항목은 완료로 표시하지 않는다. 사용자 체감 확인이 필요한 항목은 Pickle의 QA와 분리해 사용자 확인 대기로 둔다.

### Beta 4.2.1 이후 기준선

- 최신 배포: **Beta 4.2.1**, 커밋 `2cf1d30`, Actions run `48745164540` 성공.
- Gear Knight 검격 기본형의 라이브 예고/발사는 확인됐으나, `slashEcho` 후속타 실제 화면·모바일 실기기·검격 연출의 사용자 체감은 미검증이다. 이 항목은 QA 대기열에 남기며, 사용자가 직접 확인해야 하는 체감 평가는 Pickle 단독 완료 처리하지 않는다.
- 기존 로드맵의 미검증 항목(모바일 탭 전환/복귀, Void 일반·불가능 승리 기록의 자연 발생 확인, 1° 통로 각도 차이 시인성, Gear Knight 불가능 4단계 실통과, 무한모드 후반 실플레이, Void 무한 곡선 체감)은 각각 증거가 확보될 때까지 미완료로 유지한다.
- 다음 개발 우선순위는 Pickle의 최신 작업 종료 보고와 미해결 이슈를 받은 뒤 확정한다. Void의 공간 압축·특이점 붕괴 후속 탄막·궤도 탄막은 과거 QA에서 제기된 점검 후보지만, 현재 시점의 Pickle 확정 작업으로 간주하지 않는다. Pickle은 재현·현재 코드 상태·실측을 확인해 다음 작업 제안으로 올린다.

## 2026-12-11 — 기어 나이트 검흔 발광·두께(타격감) · 2연타 유성 (Beta 4.2.2)

- 범위: 사용자가 `Beta 4.2.1`을 직접 확인하고 준 피드백("직선 검흔이 경고선하고 똑같아서 타격감이 없어. 발광하는 연출에 검흔이 두꺼워졌다가 사그라드는 연출")과 추가 지시(경고선에 톱니 금지, 세운 톱니, 유성 꼬리)를 **렌더링 전용**으로 반영. 지시 문서: `docs/GPT_TO_PICKLE.md` "사용자 피드백 — 검흔 발광·두께감 / 2연타 유성 톱니", `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 27장.
- 커밋 `ec1f2bb`(검흔)·`7794a07`(2연타), Actions run `48749109244`·`48750115525` 성공, 라이브 `Beta 4.2.2`.

| 항목 | 결과 |
| --- | --- |
| 예고 | 점선 1px(금빛/장미색) — 발사 검흔과 확실히 구분 |
| 발사 검흔 | 렌즈형 4겹(광륜·몸통·심·띠) + 테, 3프레임 팽창 → 감쇠, 3프레임 섬광 |
| 두께 곡선 | age 3~6 35px(띠 49px의 71%) → 14: 26 → 26: 14 → 34: 4 → 44: 0 |
| 공간 프로파일 | 아레나 중앙 쪽(u≈0.42) 최대, 양 끝 0 |
| 2연타 예고 | 톱니 없음(점선만) |
| 2연타 발사 | 세운 바퀴형 톱니 12개, 선두 밀집 + 유성 꼬리(간격·크기·밝기 감소, 흰 심·스파크) |
| 경계 준수 | 띠 밖 침범 0(경계선 제외, half 31.5/24.5/19.5/16.5 → 28/21/16/13px) |
| 불변 검증 | 변경 파일 `gearKnightRender.ts`+버전/패치노트뿐. `gearKnight.ts`·`GearKnightBattle.tsx`·`types.ts` 0줄 |
| 검증 | typecheck·eslint(오류 0)·637건·build 통과, 라이브 가로/세로 검격 캡처 |

### 미검증

- `slashEcho` 라이브 화면(무한 3사이클 이상 필요), 실제 모바일 화면·발열, 타격감 체감(사용자 판단).
- 브라우저 콘솔 로그를 읽는 수단이 없어 콘솔 오류 0건은 도구로 확인하지 못함(플레이·렌더 정상).

## 2026-12-11 — Gear Knight 검흔·2연타 유성 Beta 4.2.2 검수 및 Void 조사 착수 제안

### Beta 4.2.2 보고 결과
- 루나 보고 기준: 커밋 `ec1f2bb`(검흔)·`7794a07`(2연타), Actions run `48749109244`·`48750115525` 성공, 라이브 `https://surerjw.github.io/BBS/?v=8`에서 Beta 4.2.2 확인.
- 렌더 전용 수정. `gearKnight.ts`·`GearKnightBattle.tsx`·`types.ts` 0줄 변경. typecheck/eslint(오류 0, 기존 경고 1)/전체 637건/build 통과.
- 실측: 일반 검흔 두께 age 3~6에서 35px(49px 띠의 71%), age 44에서 0. 네 가지 반폭에서 경계선 안쪽 유지. 예고는 1px 점선으로 분리. 2연타는 예고에서 제거되고 세운 톱니 유성 꼬리로 후속 표시.
- **구현·자동 검증·배포 완료. 최종 연출 QA는 진행 중**: `slashEcho` 라이브 화면, 모바일 실기기/발열, 사용자 타격감·유성 체감은 미검증. 콘솔 로그는 확인 수단이 없어 오류 0건으로 단정하지 않는다.

### 다음 작업 협의 — Void 불가능 공간 압축 조사
- Pickle/Luna 제안: 우선순위 1번으로 Void 불가능 공간 압축을 조사하되, 이번 단계는 코드 불변으로 제한.
- 조사 산출물: (a) 단계별·사이클별 실제 압축 적용값 표, (b) 좁아지는 구간 재현 증거, (c) 회피 가능 공간 계산, (d) 수정안 후보 2~3개와 각 후보의 난이도·판정·시각 표시 영향.
- **이번 단계에서 수치 변경·코드 수정·배포 금지.** 현재 공식/상수/실측값을 분리하고, 수정안은 제안으로만 보고한다. 이후 실제 회피 공간이나 난이도 변경이 필요한 안은 사용자 협의·승인 후 진행.
- 관련 기준: `docs/VOID_QA_MATRIX.md` 18~20장 및 후속 조사 항목.

### 2연타 연습 티어 — 승인 대기
- GPT 권고: 기존 검격 연습 구성은 보존하고 별도 **「2연타」 티어**를 추가하는 방향.
- 목적: 무한모드 3사이클 이후에만 나타나는 `slashEcho`를 라이브에서 직접 재현해 사용자 체감·모바일 QA를 가능하게 한다.
- 동작 조건: 실제 무한모드의 동일 렌더 경로/순서/간격을 재사용하며 연습 전용 판정·피해·속도 변경 금지. 기존 연습 티어와 구성을 유지.
- 연습 모드 구성 변경이므로 **사용자 명시 승인 전 구현 금지**. 승인 전에는 문서·조사만 진행한다.

## 2026-12-11 — Void 불가능 공간 압축 F-1 수정 결정 (후보 C)

- Luna의 코드 변경 0 정밀 조사 보고를 검토했다. 기준선 보고는 Beta 4.2.2 / `b8da8fb`. 압축 재발동 간격이 384f 패턴 길이보다 짧아 확장 중 재발동하는 F-1을 확정했다.
- **결정: 후보 C로 진행.** 재발동 주기를 최소 420f로 보장해 수축 192f + 유지 120f + 확장 72f + 휴지 36f를 복원한다.
- 구현 범위는 재발동 타이머 규칙 한 곳으로 제한한다. 압축 깊이·판정·피해·탄환·단계 구성은 유지한다. D(불가능 깊이 상한 0.50)는 제외한다.
- F-3(폭주 3구간의 압축 유지 56f)와 F-4(압축 예고 부족)는 별도 후속 조사로 남긴다. 이번 수정에서 구간 길이·구성·예고 시간을 임의 변경하지 않는다.
- 구현 후 모든 난이도·단계·사이클에서 ≥420f, expand 72f 완주, 프레임당 `halfW` 변화 ≤2.5px를 자동 검사하고 기존 Void 회귀·typecheck·eslint·build·Actions를 수행한다. 무한모드 후반 체감과 모바일 시인성은 실플레이 미검증으로 유지한다.
- 상세 근거·후보 비교·테스트 기준: `docs/VOID_QA_MATRIX.md` 21장 및 `docs/VOID_COMPRESS_ANALYSIS_20261211.md`(보고 문서가 기본 브랜치에서 확인되면 연결 상태 재확인).

## 2026-12-11 — Void 공간 압축 후보 C 구현·검증 (Beta 4.2.3)

- 범위: `docs/VOID_QA_MATRIX.md` 21장 GPT 결정(GPT 스레드 `/c/6b1bbe92-e278-83ee-b0ee-b1c89897c098`)에 따라 F-1(압축 재발동이 expand 도중 발생)을 **재발동 규칙 한 곳**으로 복원. 조사 원자료는 `docs/VOID_COMPRESS_ANALYSIS_20261211.md`.
- 구현 3곳: `voidPatternDue()`(압축은 `phase === 'idle'`일 때만 재발동), `VoidBattle.tsx` `maintainPatterns()` 1줄 치환, `stepVoid()`의 `compressEnd` 시 타이머 하한(`VOID_COMPRESS_REST_FRAMES + 1`). 실효 주기 **420f = 수축 192 + 유지 120 + 확장 72 + 휴지 36**.
- 불변: 압축 깊이 공식·상한 0.6, 판정 기준·54f 유예·피해량, 탄환 생성/속도/수, 단계별 패턴 구성·공격 창 길이, 폭주 시간표, DB·인증. F-3(폭주 3구간 압축 유지 56f)·F-4(압축 예고 없음)는 분리 유지.

| 항목 | 결과 |
| --- | --- |
| 재발동 간격 | 불가능 3단계 353→**420f**, 4단계 325→**420f**, 폭주 3구간 247→**창 안 재발동 0회**, 무한 1~13사이클 300~353→**420f**, 어려움 386→**420f**, 연습 420f(변화 0) |
| expand | 전 시나리오 **72f 완주**(변경 전 42/14/0f 절단) |
| halfW 프레임당 변화 | 최대 **2.0px**(변경 전 최대 143.3px 튐). 2.5px 상한 이내 |
| 압축 깊이·최소 halfW | 불가능 3단계 98.71px, 4단계·무한 4단계 96.0px, 연습 146.1px — **모두 불변** |
| 테스트 | `void` 64 → **423건**(신규 359). 4난이도×4단계, 무한 1~13사이클×3·4단계 실측 검사 |
| 변이 검증 | 게이트·휴지 보정 제거 시 신규 테스트가 F-1(353/325/300f, 42/14/0f, 117.3px)을 검출 |
| 빌드 | typecheck 통과, eslint 오류 0(기존 BossBattle 경고 1), 전체 996건 통과, build 성공 |
| 배포 | 커밋 `e1bd8e6`, Actions run `48755060530` build·deploy 성공, 라이브 `https://surerjw.github.io/BBS/?v=9`에서 `Beta 4.2.3` |
| 라이브 실측 | 연습(공간 압축·기본형) 캔버스 계측: 확장 **72f**, 휴지 **36f**(테두리 미표시), 수축 0.49px/f·확장 1.30px/f, 143px 급점프 0건 |

### 미검증

- 실기기·실플레이: 수축–유지–확장–휴지 리듬의 시각적 구분, 무한 9~12사이클 압박 체감(압축 발동 빈도가 420f로 고정되어 후반 cadence가 압축을 더 빠르게 하지 않는다), 모바일 시인성.
- 콘솔 로그를 읽는 수단이 없어 콘솔 오류 0건은 도구로 확인하지 않았다.
- 폭주 3구간은 4.2.3으로 최대 압축 유지가 **120f(설계값)로 회복**됐다(4.2.2까지 56f였던 것은 F-1의 결과였다). 남은 문제는 창(360f)이 확장 도중(49f)에 끝나 안전 영역 반폭이 192에서 끊기고, 다음 구간 엔진이 새로 만들어지며 240으로 48px 점프하는 **구간 경계**다(다음 작업 제안: 360f → 384f).


## 2026-12-11 — Void Beta 4.2.3 검수 및 다음 작업 결정

### 완료 기준선
- Void 공간 압축 후보 C는 Beta 4.2.3으로 구현·자동 검증·배포 완료: 커밋 `e1bd8e6`, 문서 커밋 `f313d16`·`7c426d0`, Actions run `48755060530` 성공.
- 회귀 테스트 총 996건 통과(그중 Void 423건), typecheck/build 통과, eslint 오류 0(기존 경고 1).
- 라이브 타이틀·패치노트와 연습 모드의 확장 72f·휴지 36f를 읽기 전용 캔버스 계측으로 확인했다.
- 무한 9~12사이클 압박 체감, 모바일 실기기, 실제 실플레이 리듬은 미검증. 브라우저 콘솔 오류 0건도 확인하지 않았다.
- 상세 실측은 `docs/VOID_QA_MATRIX.md` 23장 및 `docs/VOID_COMPRESS_ANALYSIS_20261211.md` 참조.

### 다음 구현 우선순위 — 폭주 3구간 384f 완결
- **결정: A안.** 폭주 3구간 duration을 360f에서 384f로 늘려 수축 192f + 유지 120f + 확장 72f를 구간 안에서 완결한다.
- 폭주 총 길이는 1,320f(22초)에서 1,344f(22.4초)로 24f 증가한다. 다른 구간·패턴·공격 수치·판정·피해량은 불변.
- 관련 QA 및 필수 검증은 `docs/VOID_QA_MATRIX.md` 24장. F-4 압축 예고는 별도 후속 이슈다.
- 일반적인 소규모 시간표 복원 수정으로 별도 사용자 소승인 없이 구현한다. DB·인증·저장 구조 변경은 이 범위에 포함하지 않는다.
- 완료 보고 전까지 상태는 **결정 완료 / 구현 대기**이며, 코드 수정이나 배포 완료로 간주하지 않는다.

## 2026-12-11 — Void 폭주 3구간 A안 구현·검증 (Beta 4.2.4)

### 구현·검증 결과
| 항목 | 결과 |
| --- | --- |
| 3구간 duration | 360f → **384f**(수축 192 + 유지 120 + 확장 72) |
| 폭주 총 길이 | 1,320f(22초) → **1,344f(22.4초)** — `VOID_RAMPAGE_DURATION`을 구간 합에서 산출하도록 변경 |
| 구간 시작 | 0 / 240 / 600 / **984** / **1164** |
| 3구간 창 마지막 halfW | 192px → **240px**(확장 완주) |
| 3구간 경계 점프 | 48.00px → **0.00px** |
| 프레임당 최대 halfW 변화 | 48.00px → **2.00px** |
| 회귀 테스트 | void **453건**(기존 423 + 신규 30), 전체 **1,026건** 통과 |
| 배포 | 커밋 `d6999bf`, Actions run `48757038519` build·deploy 성공, 라이브 `https://surerjw.github.io/BBS/?v=10`에서 `Beta 4.2.4`·패치노트·불가능 안내 문구 확인 |

- 불변: 구간 1·2·4·5 길이와 각 구간 패턴·mods, 압축 깊이·유예·피해량·탄환·단계 구성, 예고 120f, 4.2.3 후보 C 규칙. DB·인증 무접촉.
- **미검증**: 라이브 실플레이로 폭주 3구간 경계를 직접 보지 못했다(불가능 1~4단계 통과 수단 없음). 실제 엔진 루프·실제 렌더 함수(`drawVoidStructures`)·배포 번들 세 경로로만 검증. 22.4초 체감·모바일 시인성·콘솔 오류 0건은 미확인.
- 상세는 `docs/VOID_QA_MATRIX.md` 25장, 실측 원자료는 `handoffs/⚡-void-폭주-3구간-a안-구현-검증-배포-beta-4-2-4/evidence/`.
- 남은 이슈: **F-4 압축 예고 없음**(공정성 관찰 항목). 폭주 3구간이 다시 압축을 쓰는 구성이 되면 휴지 36f 포함 420f가 필요.

## 2026-12-11 — Void Beta 4.2.4 검수 및 F-4 후속 결정

### Beta 4.2.4 검수
- Luna 보고 기준: 커밋 d6999bf, Actions run 48757038519 성공, 라이브 Beta 4.2.4 및 패치노트·22.4초 안내 확인.
- 헤드리스 실측: 폭주 3구간 384f에서 shrink 192 / hold 120 / expand 72 완결, halfW 240px 복귀, 경계 점프 0px, 최대 프레임 변화 2.0px.
- 자동 테스트 1,026건 통과(Void 453), typecheck/build 통과, eslint 오류 0(기존 경고 1).
- 라이브 실플레이 폭주 구간 캡처, 22.4초 체감, 모바일 시인성, 콘솔 오류는 미검증으로 유지한다.

### 다음 우선 작업 — F-4 압축 예고
- **30f 예고를 추가**하고, 폭주 3구간은 **384f→414f**로 조정한다.
- 구간 구성: 예고 30 + 수축 192 + 유지 120 + 확장 72 = 414f. 폭주 총 길이 1,344f(22.4초)→**1,374f(22.9초)**.
- 420f까지 늘리지 않는다. 36f 휴지는 반복 압축 주기에 필요한 값이며, 단일 폭주 구간의 예고·압축 사이클을 완결하는 데 추가할 필요가 없다.
- 예고 중 halfW와 판정 영역은 변하지 않아야 하며, 실제 수축은 예고 종료 후 시작한다. 기존 압축 깊이·판정·피해·탄환·나머지 구간 패턴은 불변.
- 검증·구현 제한은 VOID_QA_MATRIX.md 26장. 폭주 HUD 카운트다운이 예고 포함 시간인지 공격 시간인지 의미를 분리해 표시한다.
- 일반 게임 공정성 개선이므로 별도 사용자 소승인 없이 구현한다. DB·인증·스키마·저장 구조 변경은 금지.
- 이후 우선순위: (1) 자동 회피/계측 하네스 설계·구현(게임 코드와 분리), (2) Gear Knight Endless 2~4사이클 QA, (3) 모바일 HUD 좁은 화면 QA, (4) Mirror 설계 문서. Mirror 구현은 별도 설계 검토 후 진행.

## 2026-12-11 — Void F-4 압축 30f 예고 구현·검증 (Beta 4.2.5)

### 구현·검증 결과
| 항목 | 결과 |
| --- | --- |
| 예고 단계 | `VoidCompress.phase`에 `warn` 추가 — 정확히 **30f(0.5초)**, 그동안 `halfW/halfH = 240px` 불변·피해 0·벽 이동 0 |
| 압축 1회 | 384f → **414f**(예고 30 + 수축 192 + 유지 120 + 확장 72) |
| 재발동 주기 | 420f → **450f**(예고 30f 추가, 휴지 36f 유지). 쉬움 525f는 쿨다운이 지배해 불변 |
| 폭주 3구간 | 384f → **414f**, 총 1,344f(22.4초) → **1,374f(22.9초)**, STARTS `[0,240,600,1014,1194]` |
| 구간 경계 점프 | 0.00px(600f도 예고 첫 프레임이라 0.00px), 프레임당 최대 변화 2.00px |
| 렌더 | 호박색 점선 예고 테두리 + 네 방향 안쪽 화살표 + "공간 압축 예고" 라벨(수축의 보라 테두리와 구분) |
| HUD | 예열 120f는 `폭주 준비 Ns`, 공격 구간은 `폭주 Ns`로 분리. 불가능 안내 "2초 예고 뒤 22.9초…" |
| 회귀 테스트 | void **482건**(기존 453 + 신규 29), 전체 **1,055건** 통과, typecheck·eslint(오류 0)·build 통과 |
| 배포 | `d3c4ee5`(run 48759668226), `d8d5606`(run 48760698601) — 둘 다 success |
| 라이브 | `?v=12`에서 `Beta 4.2.5`·패치노트·22.9초 안내, 연습(공간 압축·기본형) 30f 예고 화면 캡처 확인 |

- 불변: 압축 깊이·수축/유지/확장 시간·판정·54f 유예·피해량·탄환·단계 구성·폭주 나머지 4구간. DB·인증 무접촉.
- **미검증**: 폭주 3구간 예고의 실플레이(불가능 1~4단계 통과 수단 없음), 22.9초 전체 체감, 모바일 실기기 시인성·발열, 콘솔 오류 0건.
- 상세: `docs/VOID_QA_MATRIX.md` 27장, 원자료 `handoffs/⚠️-void-공간압축-30f-예고-구현-배포-beta-4-2-5/evidence/`.
- 남은 이슈: 재발동 주기 7.0→7.5초를 확정할지 GPT 검토 필요(휴지를 6f로 줄이면 420f 유지 가능) → **27-8·아래 검수 결정에서 450f(A안)로 확정.** 다음 후보 — 자동 회피·계측 하네스, Mirror 설계 문서, Gear Knight Endless 2~4사이클 QA, 모바일 HUD 좁은 화면 QA.


## 2026-12-11 — Beta 4.2.5 검수 결정 및 다음 작업

- Beta 4.2.5 보고 기준 검수 통과. 예고 30f, 폭주 3구간 414f, 총 1,374f(22.9초), 라이브 연습 모드 예고 캡처를 확인했다. 폭주 3구간 자체의 실플레이는 미검증으로 유지한다.
- **재발동 주기 A안 확정: 450f(7.5초).** 30+192+120+72+36=450f이며, 휴지 36f를 보존한다. B안(휴지 6f, 420f)은 채택하지 않는다. 420f 대비 주기 길이 약 7.1% 증가, 압축 빈도 약 6.7% 감소는 의도된 완화다. 쉬움 525f는 불변.
- **다음 작업: 자동 회피·계측 하네스**(게임 코드와 분리, DB 무변경). 실제 엔진/전투 루프를 재사용하고 플레이어 이동 및 탄환 충돌 반경을 반영한다. 불가능 4단계와 폭주 전체를 우선 대상으로 안전 경로·회피 불가 프레임을 측정한다. 시뮬레이션 결과를 실플레이 성공으로 과장하지 않고 가정·한계를 문서화한다.
- 후속 순서: Void 무한 9~12사이클 압박 계측 → Gear Knight Endless 2~4사이클 QA → 모바일 HUD 좁은 화면 QA → Mirror 설계 문서(구현 아님).


## 2026-12-11 — Void 자동 회피·계측 하네스 구축·실측 (도구 전용, UI `Beta 4.2.5` 유지)

### 만든 것
- `tests/voidDodgeHarness.ts` — 실제 `voidBoss.ts` 엔진 함수와 `VoidBattle.tsx` bossTurn 프레임 순서를 재사용하는 헤드리스 하네스(플레이어 2.6px/f·피격 반지름 7·HP 5·무적 90f·압축 54f 유예·중력/반전/붕괴 부스트/압축 반영, 시드 결정론).
- `tests/voidDodge.test.ts` — 회귀 **49건**(`npm run test:void-dodge`, `npm test`에 포함).
- `scripts/voidDodgeReport.ts` — 실측 리포트 생성기(`npm run report:void-dodge`).
- `docs/VOID_DODGE_HARNESS.md` — 구조·정의·가정·한계. 상세 결과는 `docs/VOID_QA_MATRIX.md` 28장.
- 게임 코드·프로덕션 번들·DB·버전 **무변경**(`src/` 0줄, `Beta 4.2.5`).

### 실측 요약 (시드 1~6)
| 항목 | 결과 |
| --- | --- |
| 불가능 4단계 + 폭주 전체(3,654f) 생존 | **6/6판** |
| 완전 무피격 / 총 피격 | 1/6판 / 7회(판당 1.17회) · 폭주 구간 피격 **0회** |
| 최소 여유 거리 | 0.73 / -0.41 / -1.26 / -2.52 / -3.28 / -9.75px |
| 0px 여유(이론상 회피 불가) | 분석 8,802프레임 **0건**, 압축 안전 영역 강제 이탈 **0건** |
| 폭주 3구간 | 예고 30 → 수축 192 → 유지 120 → 확장 72, 최소 halfW 96px, 4구간 경계 점프 0px |
| 기준선(1단계 피격 합계) | 정지 21 · 탐욕 1 · 예고 미인지 4 · 예고 인지 **0** |

### 계측으로 확인된 결함 (수정 안 함)
- 폭주 1·4·5구간의 붕괴 재발동 간격 97~106f가 차지 120f보다 짧아 `collapseBlast`가 발생하지 않는다.
  1구간은 반전만, 4구간은 궤도만, **5구간("마지막 붕괴")은 공격 0발**. 불가능 단독 1~4단계는 정상(178~193f).
- 이번 범위는 계측이므로 코드를 고치지 않았다. 수정은 GPT·사용자 결정 사항.

### 미검증
- 실제 브라우저 실플레이(폭주 3구간 예고 캡처), 모바일 실기기 시인성·발열, 22.9초 체감, 콘솔 오류 0건.
- 하네스는 반격 창·900ms 전환·히트스톱·파티클·렌더링을 생략하고, 입력은 8방향 이산·매 프레임 재계획이다.

### 다음 작업 제안 (GPT 결정 대기)
1. **폭주 붕괴 미발동 수정** — 재발동 간격 하한(차지 120f + 여유) 또는 구간 cadence 조정. 난이도가 크게 오르므로 GPT·사용자 승인 필요.
2. Void 무한 9~12사이클 압박 계측(하네스 재사용).
3. Gear Knight Endless 2~4사이클 QA.
4. 모바일 HUD 좁은 화면 QA.
5. Mirror 설계 문서(구현 아님).


## 2026-12-11 — Void 하네스 실측 검토 및 폭주 붕괴 결함 우선 수정

- 하네스 기준 커밋 9efdf29, 도구 커밋 f3b0641. 게임 코드·프로덕션 번들·DB 무변경. 전체 1,104건 테스트, typecheck/build 성공 보고 확인.
- 불가능 4단계+폭주 3,654f를 시드 1~6에서 6/6 완주, 총 피격 7회(전부 1~4단계), 폭주 중 피격 0회. 8,802프레임의 0px 여유 판정 0건. 이는 시뮬레이션 결과이며 실제 브라우저 실플레이와 구분한다.
- 새로 발견된 결함: 폭주 1·4·5구간의 붕괴 쿨다운 97~106f가 차지 120f보다 짧아 재차지가 차지를 덮어쓴다. 세 구간 collapseBlast 0회, 특히 5구간은 공격이 없다.
- **다음 작업은 이 결함 수정·검증으로 확정**한다. 방식은 A안(붕괴 재발동 간격 하한)으로, 차지 120f는 유지하고 재발동 간격을 최소 121f 이상으로 만든다. 실제 maintainPatterns → stepVoid 프레임 순서에서 off-by-one을 테스트해 필요 시 122f로 보정한다.
- 폭주 1·4·5구간의 차지/폭발 발생 시점과 탄환 수, 시드 1~6 피격·완주율을 재측정한다. 1·4·5구간 길이와 다른 패턴·mods·탄환 속성은 불변. B안(공통 cadenceScale 변경)과 C안(차지 단축)은 채택하지 않는다.
- 이후 Void 무한 9~12사이클 압박 계측 → Gear Knight Endless 2~4사이클 QA → 모바일 HUD 좁은 화면 QA → Mirror 설계 문서(구현 아님).


## 2026-12-11 — Void 폭주 붕괴 재발동 하한 121f 구현·검증 (Beta 4.2.6)

### 구현·검증 결과
| 항목 | 결과 |
| --- | --- |
| 원인 | 폭주 `cadenceScale`(0.55/0.55/0.5)로 붕괴 재발동 간격이 106·106·97f < 차지 120f → `collapseBlast` 0회(5구간은 공격 0발) |
| 수정 | `VOID_COLLAPSE_MIN_INTERVAL_FRAMES = 121`(차지 120 + 1) · 재발동 타이머 `max(round(230 × cadence), 121)` |
| 폭주 1구간 | charge 0·106·212 / blast 0회 → **charge 0·121 / blast 119f 1회**, 탄환 0 → 26발 |
| 폭주 4구간 | charge 1014·1120 / blast 0회 → **charge 1014·1135 / blast 1133f 1회**, 최대 탄환 84 → 118발 |
| 폭주 5구간 | charge 1194·1291 / blast 0회 → **charge 1194·1315 / blast 1313f 1회**, 탄환 0 → 32발 |
| 불가능 1~4단계 | charge/blast 프레임 **한 프레임도 불변**(193/178f 간격, 차지→폭발 119f) |
| 하네스 시드 1~6 | 완주 6/6(불변) · 총 피격 7회(불변, 전부 1~4단계) · 폭주 피격 0회(불변) · 폭주 단독 최대 탄환 112→118 · 최소 여유 29→10px(양수) · 0px 여유 0건 |
| 회귀 테스트 | void **523건**(482 + 신규 41), void-dodge **51건**(5장 교체), 전체 **1,147건** 통과 · typecheck·eslint(오류 0)·build 통과 |
| 배포 | 커밋 `e5a061e`, Actions run `48771084366`, 라이브 `https://surerjw.github.io/BBS/?v=13`에서 `Beta 4.2.6`·패치노트 확인 |

- 난이도 급등 여부: 완주율·피격 수·피격 프레임이 전과 같고 폭주 피격 0이 유지되어 **급등은 관측되지 않았다**. 1구간이 가장 빡빡해졌다(최소 여유 2.48px, 6판 합산). 시뮬레이션 근거이며 사람 체감은 별도.
- 불변: 차지 120f, 폭발 탄환·속도·안전 통로, 구간 길이·mods·예열, 단계 구성, DB·인증·저장 구조.
- **미검증**: 폭주 1·4·5구간 폭발의 실브라우저 플레이(불가능 1~4단계 통과 수단 없음), 모바일 시인성·발열, 콘솔 오류 0건, 22.9초 체감.
- 상세: `docs/VOID_QA_MATRIX.md` 29장, 원자료 `handoffs/💥-void-폭주-붕괴-하한-122f-수정-재계측-beta-4-2-6/evidence/`.
- 다음 후보(GPT 결정 대기): Void 무한 9~12사이클 압박 계측 → Gear Knight Endless 2~4사이클 QA → 모바일 HUD 좁은 화면 QA → Mirror 설계 문서(구현 아님).


## 2026-12-11 — Beta 4.2.6 검수 및 다음 작업: Void 무한 9~12사이클 계측

- Beta 4.2.6 보고 검수: 폭주 1·4·5구간에서 collapseBlast가 각각 1회 복구됐고, 차지 120f·재발동 하한 121f 및 불가능 1~4단계 타이밍은 보존됐다. 하네스 시드 1~6에서 기존과 동일하게 6/6 완주·총 7회 피격·폭주 피격 0회였다.
- 회귀 변이 검증에서 하한 제거 시 기존 결함(charge 0·106, blast 없음)이 재검출됐다. 테스트 1,147건·typecheck·eslint(오류 0)·build 및 두 Actions 배포 성공을 보고받았다.
- 배포 라이브 Beta 4.2.6 및 패치노트 확인. 폭주 실제 브라우저 실플레이, 모바일 실기기, 22.9초 체감, 콘솔 오류 0건은 미검증으로 유지한다.
- **다음 작업 승인: Void 무한모드 9~12사이클 압박 계측.** 9~12사이클 × 1~4단계 × 시드 1~6을 기존 엔진 재사용 하네스로 측정한다. 동일 시드 1·6·12사이클 비교, 13·14사이클 상한 재사용/패턴 회전도 확인한다.
- 기록 항목: 종류별 최대 동시 탄환·패턴 발동 횟수·실제 적용 pullMax/compress depth·피격 및 완주·최소 여유·0px 여유·압축 강제 이탈. `analyzeEvery`와 샘플 간격을 명시한다.
- **범위 제한**: 하네스·리포트·테스트·문서만 변경. 게임 로직·난이도 수치·판정·DB·인증·저장 구조는 변경하지 않는다. 0px 여유 검사는 특정 프레임에 안전 위치가 있는지의 표본 검사이지 연속 이동 경로의 증명이 아니다.
- 난이도 급등/적정 판정은 계측 후 별도 분석한다. 수정이 필요해도 이번 작업에서 구현하지 말고 후보안·수치 영향만 보고한다.
- 이후 순서는 Gear Knight Endless 2~4사이클 QA → 모바일 HUD 좁은 화면 QA → Mirror 설계 문서(구현 아님). Void 실플레이·모바일 미검증 항목은 별도 추적한다.

## 2026-12-11 — Void 무한모드 9~12사이클 압박 계측 (도구 전용, UI Beta 4.2.6 유지)

### 범위·재현
| 항목 | 결과 |
| --- | --- |
| 케이스 | 무한 1·6·9·10·11·12·13·14사이클 × 1~4단계 × 시드 1~6 = **192** |
| 실행 | 총 **105,408f**(1,756.8초), `analyzeEvery=1`(매 프레임 8px 격자, 0px는 1px 재확인) |
| 도구 | `tests/voidDodgeHarness.ts`(무한모드 확장) · `tests/voidEndless.test.ts`(104건) · `scripts/voidEndlessReport.ts` |
| 재현 | `npm run test:void-endless` · `npm run report:void-endless` |
| 무변경 | `src/` 0줄, DB·인증·기능 플래그·버전(`Beta 4.2.6`)·배포 무접촉 |

### 결과
| 항목 | 결과 |
| --- | --- |
| 12-4 최대 동시 탄환 | **143발**(궤도 104 + 파동 28 + 파편 12) — 14장 정적 추정 "궤도 104" 실측 확인 |
| 4단계 최대 탄환 1·6·9·10·11·12 | 94 / 142 / 143 / 141 / 144 / 143 |
| 24판 총 피격 1·6·9·10·11·12 | 3 / 9 / 10 / 10 / 6 / 5 |
| 적용 pullMax | 1.0500 → 1.2000(상한), 13+ 재사용 |
| 적용 compress.depth | 1단계 0.5562→0.6000, 2단계 9사이클·3단계 6사이클·4단계 1사이클부터 0.6000 포화 |
| 13·14 | 파라미터 7항목 전부 12행 동일(실행값). `cycle>=13` 이진 회전이라 13=14, 2단계 +flip·3단계 +collapse |
| 13-3 vs 12-3 | 최소 여유 중위 2.69 vs 31.01px, 피격 2 vs 0회 → 조합 회전이 실제로 무겁게 만든다 |
| 0px 여유 / 강제 이탈 | **0건 / 0건** (105,408f 전수 분석) |
| 같은 프레임 생성탄 피격 | 9~12 피격 31건 중 13건(42%) — 궤도 파동이 플레이어 링 위에 예고 없이 생성 |

- **해석**: 9~12사이클은 **평탄**하고 12-4의 계단식 급등은 없다. 큰 상승은 **1→6**(4단계 탄환 94→142, 총 피격 3→9). 사이클 상승분은 창 +32%·cadence −15%·속도 +10%·탄환 +4로 나타나고, 흡인은 상한 안, 압축 4단계는 1사이클부터 포화다.
- **후보안(구현 안 함)**: A 현상 유지 / B 4단계 압축 상한의 사이클 분리 / C 13+ 회전을 사이클마다 순환 / D 궤도 파동 생성 예고. 모두 승인 후에만 다룬다.
- **검증**: typecheck 통과, `eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`), 전체 테스트 **1,251건**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 42 · void-dodge 51 · void-endless 104) 통과, `npm run build` 성공.
- **도구 계층 발견**: 발동 횟수가 단계 시작 패턴을 빠뜨려 "붕괴 폭발 > 차지"가 되는 계수 결함을 찾아 수정(`pendingEvents`)하고 회귀 테스트로 고정했다.
- **미검증**: 9~12사이클 사람 체감, 모바일 실기기, 콘솔 오류 0건, 반격 실패·히트스톱·HP 이월 흐름.
- 상세: `docs/VOID_ENDLESS_CYCLES_9_14_20261211.md`, `docs/VOID_QA_MATRIX.md` 31장.
- 다음 후보(GPT 결정 대기): Gear Knight Endless 2~4사이클 QA → 모바일 HUD 좁은 화면 QA → Mirror 설계 문서(구현 아님).


## 2026-12-11 — Void Endless 9~12 계측 완료 / 다음 작업 지정

- 기준선 Beta 4.2.6(`e5a061e`), 계측 도구 커밋 `b76244a`. 192케이스·105,408f 전수 계측, 테스트 1,251건·typecheck·eslint 오류 0·build 성공 보고.
- 12-4 최대 143발(궤도104+파동28+파편12). 4단계 최대 탄환은 1/6/9/10/11/12사이클 94/142/143/141/144/143. 9~12는 평탄하며 12-4 계단식 급등 없음.
- 4단계 24판 총 피격 1/6/12사이클 3/9/5, 9/10/11/12사이클 10/10/6/5. 1→6 상승이 집중되고 6→12는 평탄/완만.
- 실제 흡인 1.05→1.20 상한. 압축 4단계는 1사이클부터, 3단계 6사이클부터, 2단계 9사이클부터 0.60 포화. 13·14사이클 파라미터 7항목은 12와 동일하고 회전 조합만 일부 다름.
- 105,408f에서 0px 여유·압축 강제 이탈 0건(표본 프레임의 안전 위치 존재 검사일 뿐 경로 증명 아님).
- 같은 프레임 생성탄 피격은 9~12 총 31건 중 13건(42%). 공정성 이슈 후보로 추적하되 실브라우저 재현 전 변경하지 않는다.
- **난이도 방향 판단**: 의도한 점진 상승/12사이클 한계 시험과 비교하면 상승이 1→6에 집중되고 9→12가 평탄하다. 수치 변경은 보류하되 향후 별도 실험은 1~6 완화보다 **9~12 강화**를 우선 검토한다.
- **다음 작업 지정: Gear Knight Endless 2~4사이클 QA.** 게임 코드 변경 없이 slashEcho·변형 패턴 조합을 계측하고, 가능하면 라이브 1~2사이클 실플레이를 수행한다. 모바일 HUD QA와 Mirror 설계는 그 다음이다.


## 2026-12-11 — Gear Knight 무한모드 2~4사이클 QA (도구 전용, UI Beta 4.2.6 유지)

### 범위·재현
| 항목 | 결과 |
| --- | --- |
| 기준선 | `ed41711` (게임 `e5a061e`, 배포 `Beta 4.2.6`) |
| 케이스 | 무한 2·3·4사이클 × 1~4단계 × 시드 1~3 = **36케이스** + 안전 경로 격자 분석 6케이스 |
| 도구 | `tests/gearEndlessHarness.ts` · `tests/gearEndless.test.ts`(184건) · `scripts/gearEndlessReport.ts` |
| 재현 | `npm run test:gear-endless` · `npm run report:gear-endless` (36케이스+분석 약 90초) |
| 무변경 | `src/` 0줄, 버전·패치노트·DB·인증·기능 플래그·배포 무접촉 |

### 결과
| 항목 | 결과 |
| --- | --- |
| 표 조합 대조 | 12개(2·3·4사이클 × 1~4단계) **전부 일치**. 회전기어 단계는 검격 제외 + 교차 투척·2연타·추가 투척 차단 |
| `slashEcho` | 3사이클 **2·3단계에서만** 실제 발생(창당 8개), 1차 발사 **54f 뒤** 같은 위치·폭(48/48), 판정 공백 9f. 3-1 0개(검격 없음), 3-4 꺼짐, 2·4사이클 없음 |
| 검격 예고/판정 | `width/2+7` 판정 = `width/2` 띠 + 플레이어 반지름, 경계 0.01px 일치. 예고 중 피해 0. 발사 순서 위치 오름차순 `36+12i` |
| 회전기어 | 최대 동시 1개, 통로 45° = 96.6px, 안전 셀 소멸·도달 불가 **0프레임**, 4단계 3사이클 모두 자동 정책 사망 0 |
| 교차 투척 | 웨이브당 6기어, 동시 15~16(상한 16), 24px 이내 겹침 최대 13쌍 |
| 곡선 귀환 | 측면 이탈 평균 26.9px(최대 29.2), 회수 88.9f → 96.4f, 복귀 304/304 |
| 자동 회피 | 36케이스 피격 32회(검격 26·투척 6), 평균 피해 1.58/5 |
| 실제 컴포넌트(jsdom) | 40,000f(11분) 주행, 2~4사이클 완주·**17사이클 4단계**까지 생존(피격 2회), 창 진입 68회 HUD 일치 |
| 라이브 | `?v=gearqa3` `Beta 4.2.6`에서 무한 1사이클 1~3단계 전환·배너·패배·기록 확인. **지속 입력 불가로 1~2사이클 플레이 미완** |

- **발견 이슈(수정 안 함)**: ① 검격 4웨이브 위치 간격 65px 규칙이 53%에서 깨짐(대역 겹침 49%, 빈 구간 최소 20.2px) ② 톱니 탄환이 SOFT_CAP 16을 차지해 복합 단계 투척이 최대 6회 억제 ③ 4사이클 1·2단계 교차 투척 상한 붙박이·밀집 ④ `twinThrow`가 `room` 무시 → SOFT_CAP 초과 이론 가능(관측 0).
- **검증**: typecheck 통과, `eslint src` 오류 0(경고 1, 기존), 전체 테스트 **1,435건**(신규 184 포함), build 성공.
- **미검증**: 사람 체감 난이도·4-2 밀집 시인성, 1~2사이클 지속 라이브 플레이, 모바일 실기기·HUD, 콘솔 오류 0건, 렌더링(fake canvas).
- 상세: `docs/GEAR_KNIGHT_ENDLESS_QA_2_4.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 28장. 캡처: `/workspace/gear-qa-shots/`.
- 다음 후보(GPT 결정 대기): **모바일 HUD 좁은 화면 QA** → 발견 버그 수정(② SOFT_CAP 우선) → 검격 배치 규칙 개선 → Mirror 설계 문서(구현 아님) → 8사이클 이후 교차 투척 상한 관찰.


## 2026-12-11 — GPT 검수: Gear Knight 2~4사이클 QA 통과, 다음 작업 SOFT_CAP 수정

- 새 GPT 스레드: https://chatgpt.com/c/6b1be9b7-7458-83ee-8033-55e6f289c4ef (기존 스레드 컨텍스트 한계 후속).
- 검수 결론: **발견 버그 수정(2번) 우선**, 이슈 2(SOFT_CAP)와 이슈 1(검격 배치)은 **분리 작업**. 기준은 "난이도 설계와 실제 패턴 구현의 일치".
- **다음 작업 지정: SOFT_CAP 수정(PATCH)** — `spawnThrowWave` 개체 수 계산에서 톱니 탄환 제외, 실제 투척 기어만 상한 반영. 톱니 탄환 생성·충돌·피해·수명 불변. 수정 전 기준선 보존 → 수정 후 1,435건+회귀 + 투척 억제 해소 수치 비교 → 보고.
- 그 다음: 검격 배치 개선(별도 커밋·별도 QA, 난이도 영향 검토 후 버전 변경 별도 보고) → 모바일 HUD QA → Mirror 설계 문서(구현 금지) → 8~12사이클 재계측.
- 이후 큰 순서: Gear Knight 마무리 → **Void 실제 플레이 QA·밸런스 검증** → Mirror.


## 2026-12-11 — Gear Knight 복합 단계 투척 복구, SOFT_CAP에서 톱니 탄환 제외 (Beta 4.2.7)

### 범위·재현
| 항목 | 결과 |
| --- | --- |
| 기준선 | 수정 전 `7266500`(게임 `e5a061e`, 배포 `Beta 4.2.6`) / 수정 후 `Beta 4.2.7` |
| 근거 | `docs/GPT_TO_PICKLE.md` GPT 결정(Gear Knight 2~4사이클 QA 검수) 1순위. 이슈 1(검격 배치)은 분리 작업이라 무접촉 |
| 재현 | `npm run test:gear-endless`(205건) · `npm run report:gear-endless`(36케이스 + 안전경로 6케이스) — 수정 전후 같은 시드 1~3 |
| 변경 | `src/game/gearKnight.ts`: `CHAIN_BULLET_RADIUS` 상수, `countThrownGears()` 헬퍼, `spawnThrowWave`의 SOFT_CAP 1줄. 톱니 탄환 생성 줄은 상수 참조로만 교체 |

### 결과 — 투척 억제 해소
| 항목 | 수정 전 | 수정 후 |
| --- | --- | --- |
| 투척 시도 / 실제 생성 기어 / 억제 | 208 / 465 / **93** | 208 / **867** / **0** |
| 최대 동시 투척 기어 | 16 | 17 |
| chain 발사 탄환 | 1,920 | 1,920(불변) |
| 자동 회피 피격(36케이스) | 20 (투척 7·검격 13) | 22 (투척 6·검격 16) |

- 사이클-단계별 창당 기어(시드 1~3 평균): 2-2 4.0→24.0, 2-3 4.0→24.0, 3-1 5.0→30.0, 3-3 5.0→30.0, 3-4 2.0→12.0, 4-3 6.0→40.0. 톱니가 없는 2-1·2-4·4-1·4-2·4-4는 변화 없음(24/12/36/36/21).
- 톱니가 있는 단계에서 최대 동시 투척 기어가 4~6 → 12(상한)로 올라가, "투척+톱니 복합"이 설계대로 나온다.
- chain 생성·발사 수가 완전히 동일해 톱니 경로가 그대로임을 확인했다(1,920발).

### 부작용·후속
- 복합 단계 압박이 세져 자동 정책 피격 20→22회, 평균 피해 0.86→1.00 HP. **사람 체감은 미검증** — 사용자 플레이 확인이 필요하다.
- 이슈 4-4(`twinThrow`가 `room` 무시)가 이제 실제로 **1건** 관측된다: 4-3에서 동시 투척 기어 17개(상한 16 초과 1). 이번 범위를 넘으므로 수정하지 않고 후속 후보로 남긴다.
- 검격 4웨이브 배치(이슈 4-1)는 무접촉. 배치 개선은 별도 작업·별도 커밋·별도 QA.

### 검증
- `npm run typecheck` 통과 · `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`) · 전체 테스트 **1,456건**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 42 · gear-endless 205 · void-dodge 51 · void-endless 104) · `npm run build` 성공(405.24kB / gzip 118.11kB).
- 상세: `docs/GEAR_KNIGHT_ENDLESS_QA_2_4.md` 4-2(수정 완료 표시), `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 29장, `docs/CHANGELOG.md`.
- **GPT 검수(2026-12-11, 같은 스레드)**: SOFT_CAP 수정을 완료로 판정, **`Beta 4.2.7`을 새 기준선으로 확정**. 다만 자동 회피 피격 20→22회는 사람 실플레이 전까지 난이도 판정을 확정하지 않는다. 다음 작업은 **검격 4웨이브 배치 개선(별도 작업, 착수 승인)**, twinThrow 상한 초과는 **8~12사이클 재계측 후 별도 수정**으로 보류. 상세: `docs/GPT_TO_PICKLE.md` "GPT 결정 — Beta 4.2.7 검수" 절.


## 2026-12-11 — Gear Knight 검격 4웨이브 배치 개선, 구간 분할로 65px 간격 보장 (Beta 4.2.8)

### 범위·재현
| 항목 | 결과 |
| --- | --- |
| 기준선 | `Beta 4.2.7`(`3c8c624`, 게임 `ecca015`) / 수정 후 **`Beta 4.2.8`** |
| 근거 | `docs/GPT_TO_PICKLE.md` GPT 결정(Beta 4.2.7 검수) — "검격 4웨이브 배치 개선 별도 작업 착수 승인" |
| 재현 | `npm run report:slash-placement`(4,000회 표본 + 1차원 회피 1,000회) · `npm run test:gear`(81건) · `npm run report:gear-endless`(36케이스) · `npm run test:gear-endless`(205건) |
| 변경 | `src/game/gearKnight.ts`: `SLASH_WAVE_MIN_GAP`·`SLASH_WAVE_ENHANCED_MIN_GAP`·`SLASH_AIM_SPAN` 상수와 `planSlashPositions()`. 검격 위치 루프를 이 함수 호출로 교체 |

### 결과 — 65px 간격 보장
| 항목 | 수정 전 | 수정 후 |
| --- | --- | --- |
| 간격 < 65px (수평 4W) | 52.7% | **0.0%** |
| 간격 < 65px (수직 4W, 플레이어 x 무작위) | **85.0%** | **0.0%** |
| 대역 겹침(<53px) 수평 / 수직(무작위) | 48.5% / 82.4% | **0.0% / 0.0%** |
| 가장 넓은 빈 구간 p50 (수평 / 수직 무작위) | 56.2 / 147.3px | **41.5 / 66.2px** |
| 강화 3W 간격 < 85px (수평 / 수직 무작위) | 25.5% / 66.3% | **0.0% / 0.0%** |

- 수직은 조준 창(300px)을 유지하되 중심을 `[210, 270]`으로 제한해, 플레이어가 벽에 붙어도 창이 줄지 않는다(예전에는 97px까지 줄어 85%가 위반).
- 배치 다양성: 슬롯 위치 σ 12.5~31px, 같은 간격 패턴 점유율 11~15%. 균등 셀+고정 지터(σ 6~12px)는 "패턴이 외워진다"는 이유로 채택하지 않았다.

### 난이도 차이
| 항목 | `Beta 4.2.7` | `Beta 4.2.8` |
| --- | --- | --- |
| 자동 회피 피격(36케이스) | 22 (투척 6·검격 16) | **19 (투척 4·검격 15)** |
| 4-1·4-2 피격 / 최소 여유(시드 평균) | 1.67 / −15.1px | **0.67 / +2.7px** |
| 케이스 평균 피해량 | 1.00 HP | **0.94 HP** |
| 1차원 회피 모델 무피격 비율(수평 4W) | 97.5% (이동 299.7px) | **100.0%** (이동 364.0px) |

- **난수열 주의**: 검격 배치가 소비하는 난수 개수가 달라져 같은 시드에서도 투척 각도·비행 시간이 갈린다(창당 투척 기어 3-3 30→20, 4-3 40→38, 억제 0회 유지). 위 증감은 배치 + 난수열 변화가 함께 반영된 값이고, 배치만의 효과는 1차원 회피 모델(수정 전 2~5% 판에서 회피 불가 → 수정 후 0%)로 분리했다.
- **판정**: 난이도가 낮아졌다기보다 "피할 수 없는 판"이 사라졌다. 수평은 필요 이동 거리가 늘어 더 고르게 깔린다. 사람 체감은 미검증.

### 불변·검증
- 불변: 판정(`width/2 + 7`), 폭(63/49/39/33), 발사 순서(위치 오름차순 `36 + 12i`), 예고 24f, 잔류 30/45f, `slashEcho`, 투척·톱니(`twinThrow`)·회전기어, 난이도 표, DB·인증·저장 구조.
- 검증: `npm run typecheck` · `npx eslint src` 오류 0(경고 1 기존) · 전체 테스트 **1,495건**(gear 81 — 신규 39건) · `npm run build` 성공(407.89kB / gzip 119.11kB).
- 상세: `docs/GEAR_KNIGHT_SLASH_PLACEMENT_QA.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 30장, `docs/CHANGELOG.md`.

### 다음 작업
- **GPT 검수(2026-12-11, 같은 스레드)**: 검격 배치 개선을 **기술적 검증 기준 충족**으로 판정, **`Beta 4.2.8`을 새 기준선으로 확정**(버전 유지). 사람 체감은 미검증이라 최종 밸런스 완료 판정은 보류.
- **다음 작업 착수 승인: `Beta 4.2.8` 기준 Gear Knight 무한모드 8~12사이클 재계측**(게임 코드 변경 금지, 최소 3개 고정 시드, 사이클·단계·시드별 분리, twinThrow 초과는 발생 조건까지 추적). twinThrow 수정은 재계측 보고 후 재승인 전까지 금지하고 계획서만 갱신.
- 이후: twinThrow room 수정(별도 커밋) → 모바일 HUD QA → Mirror 설계 문서(구현 금지) → Void 실플레이 QA.
- 보고 형식: 엔진 검증 / 자동 회피 검증 / 사람 플레이 검증 / 라이브 검증 네 구분 필수.
- 미검증 유지: 사람 체감 난이도, 지속 라이브 플레이(원격 브라우저 입력 1회 = 1프레임), 모바일 실기기·HUD, 콘솔 오류 0건, `slashEcho` 라이브 화면.

## 2026-12-11 — Gear Knight 무한모드 8~12사이클 재계측·`twinThrow` 상한 추적 (도구 전용, UI `Beta 4.2.8` 유지)

### 범위·재현
| 항목 | 결과 |
| --- | --- |
| 기준선 | `Beta 4.2.8`(게임 `d371172`, 문서 `bb77df5`) — **게임 코드 `src/` 0줄**, 버전·패치노트·DB·인증 무변경, 프로덕션 번들 동일(407.89kB / gzip 119.11kB) → 배포 없음 |
| 근거 | `docs/GPT_TO_PICKLE.md` "GPT 결정 — Beta 4.2.8 검수, 다음 작업: 8~12사이클 재계측" |
| 재현 | `npm run report:gear-endless-812`(84케이스) · `npm run test:gear-endless-812`(397건) · `npm run report:slash-draws` · `npm run report:gear-endless-812-compare`(4.2.7·4.2.8 JSON 필요) |
| 도구 | `tests/gearEndlessHarness.ts`에 `ThrowWaveRecord`(웨이브별 room·n·perSide·생성량·초과분) 추가, `tests/gearEndless812.test.ts` 신규, `scripts/gearEndless812Report.ts`·`gearEndless812Compare.ts`·`gearSlashDrawProbe.ts` 신규 |
| 상세 | `docs/GEAR_KNIGHT_ENDLESS_QA_8_12.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 31장, `docs/CHANGELOG.md` |

### 결과 — `twinThrow`의 상한 무시는 예외가 아니라 구조
| 항목 | 8~12사이클(60케이스) | 대조군 포함 84케이스 |
| --- | --- | --- |
| twinThrow 웨이브 / 생성 기어 | 378 / 2,068 | 441 / 2,412 |
| SOFT_CAP(16) 초과 웨이브 | **65 (17.2%)** | **66 (15.0%)** |
| 최대 동시 투척 기어 | 17 | 17 |
| 16 초과 유지 프레임 | 76f / 37,800f (0.2%) | 85f / 49,680f (0.2%) |
| 자동 정책 피격 / 사망 | 38회 / 0건 | 48회(검격 20·투척 28) / 0건 |

- **발생 조건**: `perSide = max(2, min(3, ceil(n/2)))` × 좌우 2벌을 `room`과 무관하게 낸다 → **`room ∈ {1,2,3,5}`에서만 초과**(room 0 억제, 4·6~16 정상). 이론 최대 19(+3). 이전 문서의 "이론 21"은 계산 오류.
- **타이밍**: 1번째 웨이브(tick 0, room 16) 0% → 4번째 5.9% → **6번째(350f) 35.3%** → 9번째 16.7%. `throwInterval 70f`와 기어 왕복 시간이 맞물려 room이 4~6에 머문다.
- **후반 압박**: 최대 동시 투척 기어는 4·8·9·11사이클 17, 10·12사이클 16으로 **12사이클 급등 구간이 없다**. 전체 개체 58→68, chain 탄환 최대 44→54, 창당 투척 생성 33.9→43.4로 점진 상승. 9·12사이클 피격 11회는 2·3단계 `throw+slash+chain`(10사이클부터 `stage2Patterns 3`) 중첩 영향.

### `4.2.7` ↔ `4.2.8` — 검격 난수열 분리
- 4.2.7(`3c8c624`, 게임 `ecca015`)을 별도 worktree에 체크아웃해 같은 하네스·같은 시드로 8~12 60케이스를 재계측했다(게임 코드 읽기만).
- **검격이 없는 24케이스는 두 버전이 완전히 동일**(웨이브 기록·생성량·피격 tick 24/24) → 투척·톱니·회전기어 경로 불변.
- 검격 1회당 `Math.random` 소비 **19.88 → 8.33회**(4웨이브 9회·강화 3웨이브 7회 고정), 창당 그룹 3개 → 난수열 약 **34.6회분** 이동. 첫 발산은 첫 검격 그룹(tick 0) 뒤 투척 웨이브(예: 8-1-s1 490f, room 6→5).
- 초과율 14.0%↔17.2%(95% CI 10.8~18.0 / 13.7~21.3), 630f 완주 53건만 보면 15.6%↔14.0% → **차이는 난수열 변동**이며 배치 효과가 아니다. 4.2.7의 웨이브 28개 부족은 시드 3의 7개 창이 348f에서 사망한 결과.

### 보고 4구분 (이번 작업부터 필수)
| 구분 | 결과 |
| --- | --- |
| 엔진 검증 | **실시** — 실제 함수·표, 84케이스 49,680f, 웨이브 603건, 모델-실제 불일치 0건 |
| 자동 회피 검증 | **실시** — 8~12 60케이스 전부 630f 완주, 피격 38회 |
| 사람 플레이 검증 | **미실시(미검증)** — 17개 밀집·상한 초과의 체감 |
| 라이브 검증 | **미실시(미검증)** — 8~12사이클 약 8분 생존 필요, 원격 입력 1회=1프레임 |

### 검증
- `npm run typecheck` · `npx eslint src` 오류 0(경고 1 기존 `BossBattle.tsx`) · 전체 테스트 **1,892건**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 81 · gear-endless 205 · **gear-endless-812 397** · void-dodge 51 · void-endless 104) · `npm run build` 성공.

### 다음 작업
- **`twinThrow` `room` 수정(후보 A)** — room 안에서 좌우 배분, room<2면 단방향. 적용 시 초과 66→0, 최대 17→16, 총 생성 −66개(−2.7%). **별도 커밋·별도 회귀**(CMD-20261211-020).
- **GPT 승인(2026-12-11, 보고 직후)**: 후보 A 승인(조건 — room 0 억제 / 1 단방향 1개 / 2~3은 room 범위 / 4 이상은 총량 room 이하, `SOFT_CAP 16` 유지, 회전기어·톱니·검격 무변경, 수정 후 8~12 60케이스 재실행·초과 0회 확인). 예상치(66→0, 17→16, 2,412→2,346·−2.7%)를 회귀 기준으로 삼고 차이가 나면 원인 분석. **17개 밀집 시인성 비교는 같은 작업에 포함**(수정 전 결과 보존, 개체 수 감소만으로 개선 판정 금지).
- **8~12 실플레이 세션 설계 승인**(연습 모드 8·10·12사이클 진입, 설계·테스트 계획까지). **연습 모드 실제 변경은 별도 보고 후.**
- 다음 순서 확정: ① 후보 A 수정 → ② 시인성 비교 → ③ 모바일 HUD QA → ④ 실플레이 세션 설계 → ⑤ Mirror 설계 문서(구현 금지). Gear Knight 마무리 후 Void QA는 유지.
- 미검증 유지: 사람 체감 난이도(17개 밀집 시인성), 지속 라이브 플레이, 모바일 실기기·HUD, 콘솔 오류 0건, `slashEcho` 라이브 화면.

## 2026-12-11 — Gear Knight `twinThrow` room 준수 수정 (Beta 4.2.9)

| 항목 | 내용 |
| --- | --- |
| 기준선 | `Beta 4.2.8`(게임 `d371172`, 문서 `1ddbb48`) |
| 근거 | `docs/GPT_TO_PICKLE.md` `CMD-20261211-020`(후보 A 승인) — CMD-019 8~12사이클 재계측 결과 |
| 수정 | `src/game/gearKnight.ts` — `planTwinThrowWave(room, n, playerOnRight)` 신규, `spawnThrowWave`의 `twinThrow` 분기가 좌우 합계를 `min(room, perSide×2)`로 자름 |
| 산출물 | `tests/gearVisibility.ts`(신규), `tests/gearTwinThrowRoom.test.ts`(신규 1,398건), `tests/gearEndless812.test.ts`(485건), `tests/gearEndlessHarness.ts`(시인성 표본·좌우 배분), `scripts/twinThrowVisibility.ts`·`twinThrowCompare.ts`·`twinPeakPng.ts`(신규), `docs/data/twinthrow-visibility-{before,after}.json`·`dense-17-vs-16.png` |
| 재현 | `npm run report:twin-visibility` · `npm run report:twin-compare` · `npm run report:twin-peak-png` · `npm run test:gear-twin-room` · `npm run test:gear-endless-812` |

### 수정 전후 (84케이스 = 8~12사이클 60 + 대조군 1·4사이클 24, 1~4단계 × 시드 1~3)

| 항목 | `4.2.8` | `4.2.9` | 차이 |
| --- | --- | --- | --- |
| 상한(16) 초과 웨이브 | 66 | **0** | −66 |
| 최대 동시 투척 기어 | 17 | **16** | −1 |
| 16 초과 유지 프레임 | 85f / 49,680f | 0f | −85f |
| twinThrow 생성 기어 | 2,412 | 2,393 | −19 (−0.8%) |
| 전체 생성 기어 | 2,928 | 2,909 | −19 (−0.6%) |
| 자동 정책 피격 / 잃은 HP | 48 / 68 | 35 / 55 | −13 / −13 |

- **규칙**: `room = max(0, 16 - countThrownGears)` → `n = min(room, 목표)` → `planTwinThrowWave`가 `total = min(room, perSide×2)`를 좌우로 나눔(`room 1`은 플레이어 쪽 1개, 2~3은 room 안에서 분배, 4 이상은 양방향). `added = min(room, 6)`이므로 초과 구조적으로 0. 회전기어·톱니·검격·난이도 표·DB·인증 무변경, `SOFT_CAP = 16` 유지.
- **GPT 예상과 차이**: 예상 2,346(−66)은 room 수열 고정 가정이다. 실제로는 덜 낸 1개가 다음 웨이브 room을 키워(room 3: 19→7, room 7: 15→32) 뒤 웨이브가 더 내므로 총량은 2,393(−19)로 수렴한다.
- **시인성**: 기록 17개 케이스 10건 → 0건. 같은 시드 8-2-s3에서 24px 이내 겹침 쌍 8→5, 최소 중심 거리 1.59→12.22px, 실루엣 덩어리 10→12, 최대 덩어리 기어 5→3. 나머지 케이스(room ≥ 6)는 동일해 전역 밀도는 불변(투척 24px 쌍 합 41,099→39,953).
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,378건** · build 409.69kB / gzip 119.78kB.
- **미검증**: 사람 체감(17개 밀집·상한 초과 1개의 시인성), 8~12 지속 라이브 플레이, 모바일 실기기·HUD, 콘솔 오류 0건.
- **다음 순서(GPT 승인 대기)**: ① 모바일 HUD QA → ② 8~12 실플레이 세션 설계 → ③ Mirror 설계 문서.

## 2026-12-11 — 모바일 HUD QA: 4개 뷰포트 계측·검증 (Beta 4.2.9 유지)

| 항목 | 내용 |
| --- | --- |
| 기준선 | `Beta 4.2.9`(게임 `b7feed7`, 문서 `41ef0b2`, 라이브 배포 `41ef0b2`) |
| 근거 | `docs/GPT_TO_PICKLE.md` `CMD-20261211-021` 1순위 — 뷰포트 360×640 / 375×667 / 390×844 / 640×360, 6개 확인 항목, 결과 3구분 보고 |
| 유형 | 검증 전용 — 게임 코드 `src/` 0줄, 난이도·버전·패치노트·DB·인증 무변경(프로덕션 번들 무변경 → 배포 없음) |
| 산출물 | `docs/MOBILE_HUD_QA_20261211.md`(신규), `scripts/mobileHudQa.mjs`(신규 계측 하네스), `docs/data/mobile-hud-20261211/`(스크린숍 16장·`measurements-20261211.json`) |
| 재현 | `npm i --no-save playwright && npx playwright install chromium` → `node scripts/mobileHudQa.mjs` (`QA_VIEWPORTS=360x640`, `QA_OUT=…`) |

### 계측 범위
- 라이브 배포본을 Playwright Chromium 131(뷰포트 에뮬레이션, `isMobile`+`hasTouch`)으로 열어 뷰포트 4 × 상태 9 = 36 + 데스크톱 조이스틱 2 = **38개 상태** 계측. 타이틀 / 기어 나이트 무한·보통 / 크로노 무한·보통 / 보이드 무한 / 기어 무한의 `기록 없이 나가기` 1단계.
- 최고 기록 localStorage 시드로 `최고 대비` 바·`도달/최고` 행까지 렌더. 조이스틱은 `auto`(터치) / `always`(세밀 포인터 강제) / `off` 3가지 분리.
- 측정: `getBoundingClientRect`, 부모 패딩 박스 대비 자식 넘침, 형제 rect 교차(포함관계 제외), `scrollWidth vs clientWidth`, 글자 크기·WCAG 대비(배경 합성), 탭 영역.

### 정상 확인 (수정 불필요)
| 항목 | 값 |
| --- | --- |
| 캔버스 비율 | 4개 뷰포트 전부 오차 **0.00%**(480×480 정사각 유지, 가로 축소 시 비율 보존) |
| CYCLE↔타이머 간격 | **51 / 66 / 81 / 243px** — `CYCLE 12` 최악 표기에서도 35px 이상 여유 |
| 텍스트 잘림 | `scrollWidth > clientWidth` **0건** |
| 체력바 | 16px, 헤더·캔버스 각 12px, 캔버스 폭 일치(1.000, 640×360만 1.083) |
| 대비 | 전 텍스트 5.55:1 이상(타이틀 10px 버전 표기 3.07:1만 예외) |
| 조이스틱 간섭 | 캔버스와 12px 간격, 겹침 **0px**(`always` 강제도 동일) |
| 콘솔 오류 / DB | **0건** / 신규 insert **0건**(최근 전투 기록 8건 작업 전후 동일) |

### 발견 이슈 (수정하지 않음 — 다음 승인 대상)
| ID | 심각도 | 증상 | 원인(코드) |
| --- | --- | --- | --- |
| MH-01 | 높음 | 640×360 가로: 캔버스 480×480이 위 56px·아래 176px 잘리고 HUD 전부 화면 밖(문서 846, 초과 486 / 크로노 405) | 480 고정 + `max-w-full`(폭 기준만), 높이 제약·가로 레이아웃 없음 — `GearKnightBattle` 1180~1214 · `BossBattle` 1150~1184 · `VoidBattle` 1034~1080 |
| MH-02 | 높음 | 360×640·375×667 세로: 문서 723/738, 메시지 상자 y650~706(360)로 화면 밖. 조이스틱 `off`면 정확히 640 | 조이스틱 112px+라벨 16.5px가 초과분의 직접 원인 |
| MH-03 | 중간 | 헤더 3분할 간격 기어 0/0(360·375·390), 크로노 0.6/8.1px — 제목·`타이틀로`·`사이클 N단계` 동시 2줄로 붙어 읽힘 | `flex justify-between` 3자식 + h1에 `truncate`/`min-w-0` 없음 |
| MH-04 | 중간 | 크로노 무한 메시지 폭 56.7(360·375)·63.5(390)px → 5줄, `회피 중`이 상자 밖 22.1/7.1px | 타이머(178px)가 CYCLE 패널이 아니라 메시지 상자 안(`BossBattle` 1210~1231) |
| MH-05 | 낮음 | 터치 타깃 미달: 사운드 28×28, `공격!` 62.7×32, `타이틀로` 높이 20, `패치노트/설정` 34 | — |
| MH-06 | 낮음 | 타이틀 고정 버튼이 초상 94×22px 덮음, 제목 `크/로노` 단어 중간 줄바꿈, 버전 10px 대비 3.07:1 | `TitleScreen` 165~200·300~306·420~455 |

### 보고 3구분
| 구분 | 결과 |
| --- | --- |
| 브라우저 뷰포트 검증 | **완료** — 38개 상태, 6개 항목 전수 |
| 실제 모바일 기기 검증 | **미실시** — 실기기·iOS 세이프에어리어·글꼴 차이 |
| 사용자 확인 필요 | **3건** — 헤더 2줄 체감 / 가로 모드 사용 여부 / 11~12px·조이스틱 112px 체감 |

### 검증
- `npm run typecheck` · `npx eslint src` 오류 0(경고 1 기존 `BossBattle.tsx`) · 전체 테스트 **3,378건** · `npm run build` 409.69kB / gzip 119.78kB(직전과 동일 → 게임 코드 무변경 확인). 하네스 재실행으로 문서 수치 재현 확인.

### 다음 작업(승인 요청)
- **A** 헤더 재배치(MH-03) · **B** 크로노 메시지 상자(MH-04) · **C** 가로 모드 대응(MH-01) · **D** 터치 타깃·세로 여백(MH-02·MH-05) · **E** 8~12 실플레이 세션 설계(CMD-021 2순위, 문서).
- 루나 추천: A → D → B → C → E. A~D는 모두 게임 코드 수정이라 **별도 승인·별도 커밋·3,378건 회귀**가 필요하다.
- 미검증 유지: 실기기 HUD·조작감, 실기기 가로 모드, 사람 플레이 체감, 8~12 지속 라이브 플레이, 콘솔 오류 0건(Void 포함).
- **GPT 결정(2026-12-11, 보고 직후, `CMD-20261211-022`)**: **A~D 구현 승인 · E 문서 승인**, 순서 **A → B → C → D**(E 병행). C는 '가로 완전 지원'이 아니라 **세로 모드 안내 방식**(통과 조건 6개: 가로에서 잘린 채 전투 금지·안내/복귀 문구 화면 내 표시·세로 복귀 시 정상 복귀·조작·전투 상태 비정상 초기화 금지·데스크톱 레이아웃 무영향·가로에서도 안내 화면 수용). MH-05·MH-06도 이번 수정에 포함하고 **MH-07은 무변경**. D는 조이스틱 112px 우선 보존(라벨·여백 조정 먼저). 버전은 A~D 완료 후 PATCH 1회(통합 배포 시), E는 버전 증가 없음. A~D 별도 커밋·각 결과 검수 후 다음, 마지막에 3,378건 이상 회귀+typecheck+eslint+build. 다음 보고는 4개 뷰포트+조이스틱 auto/always/off+영향 상태 재검증+수정 전후 스크린숍·bbox 비교를 포함해야 한다.

## 2026-12-11 — 모바일 HUD A~D 수정·재계측·통합 배포 (Beta 4.2.10)

| 항목 | 내용 |
| --- | --- |
| 근거 | `docs/GPT_TO_PICKLE.md` `CMD-20261211-022`(A~D 구현 승인 · C는 세로 모드 안내 방식, MH-07 무변경) |
| 기준선 | `Beta 4.2.9`(게임 `b7feed7`, 문서 `9a6166e`) / 결과 **`Beta 4.2.10`** |
| 커밋 | `a44ab2e` A · `2d08cf6` B · `0bb69d9` C · `b03994d` D · `5a9e783` 데스크톱 보정 · `027603a` 패치노트 |
| 문서 | `docs/MOBILE_HUD_FIXES_4_2_10.md`(신규), `docs/data/mobile-hud-20261211/`(스크린숍 10장 + `measurements-4.2.10.json` + `compare-4.2.9-vs-4.2.10.json` + `rotation-4.2.10.json`) |
| 재현 | `node scripts/mobileHudQa.mjs` (`QA_VIEWPORTS`·`QA_MODES`·`QA_URL`·`QA_OUT` 지원) |

### 수정 결과 (라이브 재계측, 조이스틱 auto 기준)

| 뷰포트 | 문서 높이 | 초과 | 아레나 | 메시지 폭/줄 | 헤더 줄 | 비고 |
| --- | --- | --- | --- | --- | --- | --- |
| 360×640 | 723 → **640** | 83 → **0** | 328 → 304 | 223.6/2 → 231.6/2 (크로노 56.7/5 → 231.6/2) | 2/2 → **1/1** | 조이스틱 112 유지 |
| 375×667 | 738 → **667** | 71 → **0** | 343 → 331 | 238.6/2 → 246.6/2 (크로노 56.7/5 → 246.6/2) | 2/2 → **1/1** | 〃 |
| 390×844 | 844 → 844 | 0 → 0 | 358 → 358 | 253.6/2 → 261.6/2 (크로노 63.5/5 → 261.6/1) | 2/2 → **1/1** | 〃 |
| 640×360 | 846 → **360** | 486 → **0** | 480 → — | — | 1/1 | **세로 안내**(전투 정지) |

- 조이스틱 `auto`·`always` 좌표 동일(표시 여부만 다름), `off`면 360에서 아레나 328·375에서 343.
- 터치 타깃: 사운드 44×44 · `타이틀로` 52×44 · `공격!` 62.7×44 · `패치노트` 94×44 · `설정` 72×44 (전부 충족).
- 타이틀: 초상 가림 0px, 360 제목 1줄(30px), 버전 대비 3.07:1 → 7.87:1.
- 가로 안내 6조건: ① 가로에서 전투 정지(3초 후 타이머 2초 그대로) ② 문구 화면 내 ③ 세로 복귀 정상(2→3→5초 진행) ④ 하트 5 유지·재개 무적 90f ⑤ 데스크톱 3해상도 무영향 ⑥ 안내 스크롤 0 — **전부 충족**.
- 부작용(의도): 무한모드 360 아레나 328 → 304px(-7.3%). 조이스틱 112·44px 버튼·CYCLE 패널을 동시에 넣은 결과.

### 검증
- `npm run typecheck` · `npx eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,378건** · `npm run build` **417.69kB / gzip 121.96kB**.
- 라이브 **4개 뷰포트 × 조이스틱 3모드 = 105개 상태**: 상자 밖 넘침 0 · 텍스트 잘림 0 · 콘솔 오류 0.
- Actions: `48813807967`(027603a) success · `48816833508`(5a9e783) 워크플로 오류로 작업 0개 생성 → **재실행 success** · 라이브 번들 `index-k1tUbtD3.js`에 4.2.10 확인.

### 미검증 / 다음
- **실기기 미실시**: 안드로이드 실기기 화면·글꼴·세이프에어리어, 실제 기기 회전, 사람 플레이 체감(아레나 304px·44px 버튼).
- 사용자 확인 2건: ① 360 아레나 328→304px 체감(조이스틱 유지 vs 축소) ② 가로 플레이 의향(현재는 세로 안내만).
- **GPT 최종 검수(2026-12-11, 새 스레드 `6b1c1e1d`)**: A~D 브라우저 뷰포트 기준 **통과**, 아레나 304px 트레이드오프 수용, `Beta 4.2.10` 기준선 확정. **E 1순위 착수 승인**, Mirror는 E 검수 후 2순위(`CMD-20261211-023`). 실기기 미검증은 별도 미완료 항목으로 유지.
- 다음: **E(8~12사이클 실플레이 세션 설계)** → E 검수 → Mirror 설계 → Gear Knight 남은 미검증 정리 → Void 실플레이 QA.

---

## 2026-12-11 — Mirror 보스 설계 문서 (구현 금지, `CMD-20261211-024`)

- **문서**: `docs/MIRROR_BOSS_DESIGN.md`(신규, 17장 + 부록 2). **문서 전용**이며 게임 코드 `src/` 0줄 · DB·인증·저장 구조 무변경 · 버전 `Beta 4.2.10` 유지 · 번들 **417.69kB / gzip 121.96kB**(직전과 동일) → 배포 없음.
- **정체성**: Mirror는 “방금 공격한 것을 반 박자 늦게 한 번 더 보여 주는” 보스다. 플레이어가 하는 판단은 3개뿐 — J1 원본/분신 구분, J2 두 번째 예고의 위치, J3 반격은 본체에. 판단이 4개 이상이면 그건 복합 패턴이 아니라 판독 시험이다.
- **복제 불변 규칙 M-R1~M-R8**: 본체가 방금 시전한 패턴만 복제(새 패턴 금지) / 예고 단계부터 복제 / 위치·각도 오프셋 택1 / 복사본은 Δf 뒤 시작 / 지속 시간 동일 / 기본 2개체(무한 10+ 3개체, 4개체 금지) / 복사본도 화면 안에서 예고 / 동일 위치·각도 복제 금지.
- **① 복제 가능/불가**: 판독(C1·예고가 화면 안)·시간(C2·Δ+예고 ≥ 48f)·판정 가시성(C3)을 모두 통과한 공격만 복제. 금지 — 화면 전체 판정, 무작위 스폰, 입력 조작, 순간이동 즉발, 분신의 분신, 피격 즉발 반사, 사운드만 다른 패턴, 예고 없는 암전. 검격+회전 동시는 기존 `fairSequence()` 규칙 상속으로 금지.
- **② 지연**: Easy 60f / Normal 42f / Hard 30f / Impossible 24f, 무한 4~7사이클 21f, 8사이클+ **18f 하한 고정**. 하한 근거는 반응 예산 15f(250ms) + 3f이며, 18f 미만이면 두 번째 예고가 첫 번째와 한 사건으로 묶여 지각된다. 지연은 **프레임 기반**이라 일시정지·탭 전환·프레임 드랍에서 늘어나도 줄지 않는다(`difficultySpeed`는 Δ에 적용하지 않음).
- **③ 예고**: **하한 30f 고정**(크로노 검격 4단계 30f·Void 압축 30f와 동일선). 필요 예고 `T_w ≥ 15f + D/2.6` — D 40px→30f, 80px→46f, 120px→62f, 160px→77f. 규칙 W-6: 이 최소값을 못 채우는 공격은 그 단계에 배치하지 않는다. 폭주에서도 예고를 줄이지 않고 개수·길이만 늘린다(Void 폭주 원칙 계승).
- **④ 시각 구분**: 색 단독 구분 금지. 형태(실선/점선+화살촉, 안쪽 수축/바깥 확장)·색(은백 `#e2e8f0` / 자홍 `#f472b6`)·잔상·사운드 음정 4중 인코딩. 본체는 완전한 거울 판, 분신은 오른쪽 1/4이 깨진 판. 대비 본체 ≥4.5:1·분신 ≥3:1·예고선 상호 ≥3:1, 색각 3종(적록·청황) 시뮬레이션에서 형태 단서만으로 100% 구분.
- **⑤ 화면 가림**: 플래시 6f·알파 0.45·1회/2초, 흔들림 3px/8f, 밝기 ±30%, 비네트 ≤0.25, 파티클 ≤120(동시 예고 3개면 60), 잔상 알파 ≤0.35. 금지 — 색반전·모션블러·예고선 위 오버레이·화면 회전. **레이어는 배경→개체→투사체→파티클→잔상→예고선(최상위)→HUD** 고정, 어떤 이펙트도 예고선 픽셀 30% 이상을 덮지 않는다. 304px 아레나에서 예고선 2px 미만 금지.
- **⑥ Impossible 복합 원칙 P1~P7**: 새 공격 0(재배열·복제·압축만) / 한 시점에 새로 읽을 정보 1개 / 안전 이동 ≤80px·30f / 복제본은 다른 축 하나 / **금지 조합 3종**(회전+검격, 화면 압축+복제, 코너 조준+전체 예고선) / 새 패턴은 3단계까지 한 번 이상 등장 / 예고는 줄이지 않고 개수만 증가. 3개체는 “2 공격 + 1 대기”만.
- **⑦ 공정성 F-1~F-12**: 안전 통로 ≥40px, 위험 도달 30f 내, 예고 30f·지연 18f 하한, 동시 예고 상한(Easy 1/Normal 2/Hard 3/Imp 4), 가장자리 30px 스폰 금지, 코너 압박 금지, 반격 창 중 새 예고 0, 피격 무적 90f 중 새 예고 0, 동일 위치 복제 금지, 개체 상한. 충돌 시 우선순위 F-1 > F-2 > F-4 > P2 > 압박. 강제 피격은 자동 회피 하네스가 “최적 경로로도 피격”을 3회 중 2회 재현할 때만 확정.
- **⑧ 난이도**: 쉬움=“복제가 온다”(겹침 0, Δ60f) / 보통=“복제를 읽는다”(12f 겹침) / 어려움=“복제를 이용한다”(18f 겹침) / 불가능=“겹침을 견딘다”(24f 겹침, 단 새 정보는 1개). 어려움에서 익힌 패턴이 불가능에서 낯선 공격으로 바뀌지 않는다(P1).
- **모드**: 기존 구조 정합(하트 5·`BOSS_MAX_HP 16`·4타 ·공격 창 450/540f·반격 `COUNTER_WINDOW 270`·폭주 120f+22초). 무한 1~3=1분신/24f, 4~5=2분신/21f, 6~7=역순 복제, 8~9=18f/동시 4, 10+=3개체. 폭주 22초 4구간(단일 연쇄→교차→3개체→전 패턴+마지막 반격 창). 연습 4종은 설계만, **기존 연습 모드 무변경**. 기록은 `modeRules` 그대로(일반·불가능 DB, 무한 localStorage, 연습 none)이며 테스트 모드 보상 제외 원칙 상속.
- **차별점**: 크로노=언제, 기어 나이트=어디로, Void=공간이 어떻게, **Mirror=무엇이 먼저**. 실패 이유가 “예고 순서를 잘못 읽었다”이다.
- **QA·계측**: 4구분(`[엔진]/[자동]/[사람]/[라이브]`) + 엔진 계측 12항목(ME-01~12: 지연 오차 0, 예고 하한 위반 0, 동시 예고 상한, 개체 상한, 안전 폭 ≥40px, 동일 위치 복제 0, 반격 창 중 예고 0 …) + 자동 회피 하네스(최대 240케이스, 공격 창 1회 단위) + 사람 세션(읽기·구분·지연 체감·피로·반격) + 게이트 G1~G5. **G4는 사람 플레이 없이는 통과 불가.**
- **구현 착수 시(승인 후)**: 예상 2,400~2,800줄 + `public/audio/mirror.mp3` 신규 에셋. `BossId`에 `'mirror'` 추가는 전투 코드 전체에 영향을 주므로 기존 3보스 회귀 테스트로 고정. **DB `boss_id` CHECK(`'chrono','gearknight','void'`)에 `'mirror'`를 넣는 것은 별도 마이그레이션·사용자 최종 승인 대상**이며, 그전에는 DB 저장만 생략하는 플래그 방식을 제안. 새 보스는 **MINOR** 버전(예: `Beta 4.3.0`) — 이번 문서 작업은 버전 무변경.
- **검증**: `npm run typecheck` 통과 · `npx eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,378건** · `npm run build` **417.69kB / gzip 121.96kB**(직전과 동일).
- **미검증**: 사람 플레이·엔진 계측(ME-01~12)·자동 회피·색각/대비·라이브·실기기 전부 미실시(문서 단계).
- **승인 요청(Q1~Q8)**: 지연 하한 18f / 예고 하한 30f / 분신 실제 피해 / 반격 본체만 / 무한 역순 복제 / BGM 에셋 / DB CHECK 확장 / 개체 수 정의.
- **GPT 검수(2026-12-11, 1판)**: **방향 승인, Q8 개체 수 모순으로 최종 확정 보류.** 지적 — “M-R6 3개체 / 무한 8~9 동시 4 / 분신 수 상한 3”이 동시에 있어 단위가 추돌. GPT 제안 본체 1 + 분신 최대 2 = 전체 3.
- **개정 2판(2026-12-11)**: ① §2-5 신설 — **개체(최대 3)·동시 공격(≤2)·동시 예고(≤4)·새 예고(≤1)** 네 단위 분리, “무한 8~9 동시 4”는 **예고 도형 4개이며 개체 4개가 아님** ② M-R6·F-11·§11-2 표를 **전체 개체 열 추가·10사이클+ 분신 3→2** 로 정정 ③ 겹침 정의 `max(0, 30f − Δ)` 도입 — **겹침은 Easy·Normal·Hard 0f, Impossible 6f, 무한 8+ 12f**. 1판의 “Hard 18f 겹침”은 오기였고 실제로는 **여유 0f** ④ T_w **올림 규칙 W-7**(40px→31f) ⑤ ME-13(4단위 분리 계측)·ME-14(304px 예고선 2px)·ME-15(겹침 시 최대 피해) 신설 ⑥ BGM 제작 조건·반경 창 본체 단서 유지·Q4 오사 원인 기록 반영.
- **다음**: GPT 재검수(Q8 정정본) → Gear Knight 미검증 항목 정리 → Void 실플레이 QA.
- **GPT 재검수(2026-12-11, 개정 2판) — 최종 확정**: “개정 2판을 최종 확정해도 좋겠어. 1판에서 남았던 핵심 모순이 해소됐고, 수치와 용어도 일관되게 정리됐어.” 통과 10항. 단 “설계상 시간 관계이지 사람이 충분히 대응할 수 있다는 검증 결과는 아니다(ME-14·ME-15는 구현 이후)”. **확정 범위** — 문서 개정 2판=설계 기준 확정 / **Mirror 구현·`mirror.mp3`·DB CHECK·마이그레이션은 미승인** / `Beta 4.2.10` 유지·배포 불필요.
- **다음 작업 확정**: `CMD-20261211-025` — **Gear Knight 미검증 항목 정리**(문서·검증 계획만). 조건: 기존 8~12사이클 엔진·자동 회피 결과를 **최신 커밋 기준 재확인**해 엔진/자동 회피/사람/라이브로 분리, 사람 플레이·장시간 라이브·실기기 미검증 체크리스트, **T1 격리 프로필** 공식 절차와 기록 보호 확인, **테스트 모드·임시 진입 추가 금지**, 기존 결과를 새 테스트처럼 표현 금지, CHANGELOG·ROADMAP·GPT_TO_PICKLE 상태 일치.

## 2026-12-12 — Void 실플레이 QA·밸런스 1차 계측 (`CMD-20261211-026`, 계측·도구 전용)

- **문서**: `docs/VOID_QA_CMD026_20261212.md`(신규). **게임 코드 `src/` 0줄** · DB·인증·저장 구조 무변경 · 버전 **`Beta 4.2.10` 유지** · 번들 **417.69kB / gzip 121.96kB**(직전과 동일) → 배포 없음.
- **도구**: `scripts/voidQa026.ts`(`npm run report:void-qa-026 -- issues|matrix`), `scripts/voidLiveQa026.mjs`(배포본 관찰, 연습 모드만). 원자료 `docs/data/void-qa-20261212/`.
- **4구분**: 엔진 **실시** / 자동 회피 **실시(102케이스 · 70,724f)** / 사람 **미실시(0판)** / 라이브 **실시**(배포본 4패턴, 콘솔 오류 0, DB 쓰기 0). 실기기 미실시.
- **I-1 공간 압축 — 재현 안 됨**: 재발동 점프 0회, 최악 위치(구석) 여유 +31.3~+39.0f, 자동 압축 피해 0, 강제 이탈 0f. 4.2.3(재발동 게이트)·4.2.5(예고 30f) 수정 유효 → **현상 유지**. 사람 반응 제외 실질 여유 16f(0.27초)만 관찰 항목.
- **I-2 폭주 붕괴 — 부분 재현**: "탄막 0발"은 재현 안 됨(폭발당 파동 20/28/26발+파편 6). **중심 정위치 무피해 재현** — 생성 반경 18px 때문에 중심 반지름 6~8px 안전 구멍, 중력 보정 입력으로 중심 유지 시 5구간 전부 피해 0. 폭주 1구간은 두 번째 폭발이 242f로 구간(240f) 밖 → 폭발 1회.
- **I-3 궤도 — 재현**: 예고 없이 링 위 22~28발 생성 + **재발동 누적**(3파동 66발), 링76 점유율 53%→**100%**, 폭주 2구간 5파동 140발·링87 93.3%. 원인은 "무작위"가 아니라 **"예고 없는 누적 생성"**.
- **자동 회피**: 피격 28회(붕괴 파동 12 · 파편 7 · 궤도 방출 9), 같은 프레임 생성탄 피격 13회(46%), 0px 여유 0. 궤도 생성 피격 0회는 에이전트가 링을 피하도록 설계된 결과다.
- **수정 후보(미구현)**: V-2 궤도 파동 0.3초 예고 / V-3 파동 재발동 시 궤도탄 정리·상한 / V-1 폭발 내부 구멍 제거 / V-4 폭주 1구간 2차 폭발 포함. 제안 순서 **V-2 → V-3 → (사람 플레이 후) V-1 → V-4**.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 테스트 **3,378건** · build 동일.
- **다음**: GPT 보고(7항) 후 수정 승인 여부 결정. 사람 플레이는 G1-08~10·Void 체감 항목과 함께 병행(미완료 유지).

## 2026-12-12 — 보이드 궤도 탄막 예고·동시 파동 제한 (`CMD-20261211-026` 후속, **Beta 4.2.11**)

- **배경**: Void QA 1차 계측(`docs/VOID_QA_CMD026_20261212.md`)에서 궤도 파동이 **예고 없이** 링 위에 22~28발을 만들고 재발동마다 누적돼 3파동째 링76 점유율 100%(임의 위치 즉시 피격)임을 실측. GPT 승인 "V-2·V-3 구현 승인, V-1 보류, V-4 현상 유지".
- **V-2(예고)**: `VOID_ORBIT_WARN_FRAMES = 30`. 패턴은 `orbitWarn`만 걸고 30f 뒤 `stepVoid`가 파동 생성(`orbitWave`). 예고는 **실제 생성 좌표**(코어를 결정적으로 30f 전개한 위치)에 점선 링·유령 탄환·카운트다운 호·`궤도 예고` 라벨. 좌표 오차 <0.001px(테스트 고정).
- **V-3(상한)**: `VOID_ORBIT_MAX_WAVES = 3`. 4번째 파동에서 가장 오래된 파동의 궤도 중 탄환만 정리(방출탄 유지) + 12f 잔상. 폭주 2구간 최대 동시 탄환 **112/140 → 84**, 무한 12-2 **142 → 116**, 102케이스 최대 **164 → 144**.
- **불변**: 압축 깊이·halfW·압축 주기, 붕괴 차지 120·재발동 121·폭발 119·폭발당 탄환 20/28/26, 난이도 표, 판정 반지름, 기록·DB. **V-1(중심 구멍)·V-4(폭주 1구간 2차 폭발)는 미승인 유지**.
- **검증**: typecheck · `eslint src` 오류 0(경고 1 기존) · 전체 **3,400건**(voidBoss 545, +22) · build **421.56kB / gzip 123.18kB** · 로컬 프리뷰 4패턴·콘솔 오류 0·60fps · 예고 화면 캡처 `docs/data/void-qa-20261212/orbit-warn-warning.png`.
- **자동 회피 재계측(102케이스 70,724f)**: 피격 28→31(예고 30f로 `Math.random` 소비 순서가 바뀌어 케이스 난수열이 달라짐 — 악화로 단정하지 않음), 같은 프레임 생성탄 피격 13→11, 0px 여유 0·압축 강제 이탈 0·패배 0.
- **미검증**: 사람 플레이(예고가 읽히는지, 3파동 밀도가 재미있는지), 실기기, 장시간 라이브.
- **다음**: V-1은 사람 플레이 결과 후 판단, V-4는 설계 의도(폭발 횟수·240f 근거) 문서 확인 후 보고. Gear Knight 사람 검증(T1)과 병행.

## 2026-12-12 — Mirror 보스 업데이트 계획서 수립 (S0~S5, `CMD-20261212-045`)

- **문서**: `docs/MIRROR_UPDATE_PLAN.md`(신규). 게임 코드·버전·배포 무변경(`Beta 4.2.11`, 로컬 `mirror-design` `658e9f2`).
- **목적**: Mirror 업데이트의 단계·검수 기준·보류 조건을 한곳에 모아, 단계마다 GPT 검수와 승찬님 승인 경계를 확인하며 이어가기 위한 계획서.
- **단계**: S0 엔진·판정·오프스크린 렌더(**완료**, GPT 승인) → **S1 시간표 생성기·무한 사다리·공정성 필터(승인·착수)** → S2 렌더 확정(304px·ME-14·대비 R-1~R-5·V-4 흑백 사람 판독) → S3 전투·타이틀 연동(`MirrorBattle`·`BossId`·`BgmTrack`·HUD·ME-10, **승찬님 플레이 확인 후**) → S4 사운드·연습모드(`mirror.mp3` 사양 → 제작 별도 승인) → S5 DB `boss_id` CHECK·마이그레이션·푸시·배포·라이브·사람 실플레이(**승인 대기**).
- **공통 검수 기준**: 4구분 보고(엔진/자동/사람/라이브) · typecheck·eslint·전체 테스트·build · 결정론(`Math.random` 0) · S3 전까지 번들 Mirror 코드 0건 · 설계 표기 변경은 별도 승인 · 미검증을 완료로 표기하지 않음.
- **보류 조건**: 설계 규칙 충돌 / 필터 실패가 설계 수정 없이 해결 불가 / 사람·실기기·라이브 대체 불가 / 푸시·배포·DB·음원 제작·버전 변경 지점 / GPT 스레드 한도(새 스레드 이어가기).
- **S0 미검증 이관**: ME-10·ME-14(S2/S3), V-4 흑백 판독·B4·B3 겹침·420f 25px 단면(S2), F-1 사람 검증·사람 플레이·실기기·라이브(S5).
- **다음**: 계획서를 GPT에 공유하고 S1 구현·검증 착수.

## 2026-12-12 — Mirror S1 생성기·무한 사다리·공정성 필터 (`CMD-20261212-046`)

- **문서**: `docs/MIRROR_S1_IMPLEMENTATION.md`(신규). **게임 코드 `src/game/mirrorBoss.ts`·`mirrorRender.ts` 0줄**, 신규 패턴·`BossId`·`BgmTrack`·`App`·DB 무접촉 · 버전 **`Beta 4.2.11` 유지** · 번들 424.87kB/gzip 124.74kB(S0 동일, Mirror 코드 0건) → 배포 없음.
- **산출물**: `src/game/mirrorGenerator.ts`(단계 계획 16 · 스케줄러 · 무한 계획 · 공정성 필터 12항목 · 표 대조), `tests/mirrorGenerator.test.ts`(291검사), `scripts/mirrorGeneratorReport.ts`, `docs/data/mirror-s1/`(JSON 6), `package.json` 스크립트 2개.
- **생성기 구조**: 프레임을 저장하지 않는다. 입력 = 단계 구성(§19-3) + 블록 `rest`(직전 판정 종료→다음 예고 시작) + Δ + 로스터 예고. 블록 시작 = max(직전 판정 종료+rest, 직전 새 예고+최소 간격), 개체 i = 시작+iΔ. 위반 시 **완화 없이 블록 제거·사유 기록**(F-12).
- **결과**: 16개 표 생성 실패 0 · **S0 공식 표와 프레임 차이 0행**(전 유닛 예고·발사·판정 동일) · 설계 표 차이는 **불가능 4단계 B3 예고 시작 +2f 두 행**(264→266·288→290)뿐, 나머지 9행 일치.
- **보존**: B4·B3 겹침 266~274 · B5분신2·B1본체 384~386 · B4 논리 1/렌더 최대 3(290~292f) · 동시 공격 2·3중 0 · 새 예고 11개·최소 24f.
- **무한 사다리 1~20**: Δ 24/21/20/18 · 분신 1/2 · 예고 상한 2/3/3/4 · 역상 6~7 · 동시예고 ≤2 · 동시공격 ≤2 · 새 예고 ≥18f. **공식 표와 20사이클 전부 차이 0** · 필터 20/20.
- **공정성 필터**: 12항목(F-3·W-1b·P2·F-4·동시공격·M-R6·F-5·ME-01·F-10·F-8·창 종료·B4 V-1). 16표+20사이클 통과 · **고장 주입 8/8 검출**. F-1·F-7·F-9는 기하·상태 의존으로 제외(필터 통과 ≠ F-1 통과).
- **실패·생성 불가**: 과밀 B2 6블록 1/6(동시 공격 3) · B1 12블록 5/12(반격 마감) · 무한 12사이클 창 300f 2/4. 남은 표는 필터 재통과. **16개 설계 표·무한 1~20은 실패 0**.
- **결정론**: 16표 SHA `18716c79eba02d48` · 무한 1~20 `b399c5f370ed8af1` 동일 · `Math.random` 호출 0.
- **검증**: typecheck · eslint 오류 0(경고 1 기존) · 전체 **4,284건**(3,993+291) · build 동일.
- **4구분**: 생성 성공 16/16 · 규칙 통과 16/16 · 공정성 통과 16/16+20/20 · **사람 검증 미실시(0판)**.
- **미검증**: 사람 플레이·실기기·라이브 · F-1 전체 조합(표본 16×5) · ME-10·ME-14 · **생성 표 런타임 채택 미승인**.
- **다음**: GPT 검수 후 다음 작업(S2 렌더 확정 또는 지정 작업) 확인. 계획서 `docs/MIRROR_UPDATE_PLAN.md`에 S1 재현 테스트·실패 처리·S2 안전 여유 분리·S3 번들/회귀·S5 DB 선행 조건 반영.

## 2026-12-12 — Mirror S2 렌더 확정: 304px 두께·대비·색각 (`CMD-20261212-047`)

- **문서**: `docs/MIRROR_S2_RENDER.md`(신규). 엔진·시간표·패턴 **0줄**, `BossId`·`BgmTrack`·`App`·DB·사운드 무접촉 · **`Beta 4.2.11` 유지** · 번들 424.87kB/gzip 124.74kB(S1 동일, Mirror 코드 0건) → 배포 없음.
- **산출물**: `src/game/mirrorRender.ts` 옵션 3개(`scale`·`lineScale`·`reflectionAlpha`) + 대비·색각 유틸, `scripts/mirrorS2Harness.*`(18패널)·`mirrorS2Qa.mjs`, `tests/mirrorRender.test.ts` 22검사, `docs/data/mirror-s2/`(스크린숏 18·measurements.json).
- **ME-14**: 480 2.42px · **304 보정 2.59px(run 3)** · **보정 없음 0.86px(run 1)** → 보정 없이는 1.9 device px로 2px 미달. `lineScale=480/304`로 좌표는 480 그대로, 선만 3 device px 유지.
- **R-1/R-4**: α0.10 13.62:1 · α0.12 13.60:1 · α0.05 13.69:1(목표 3.0). α0.12→0.05 판정 변화 0.09로 없음.
- **R-3/R-5**: 예고 화소 2,002→2,002(가림 0%) · fx 끄기에서 반사 알파 미설정·반사 평균 70.59→69.50. 해시 차이는 예고 알파 0.95의 5% 비침 때문(가림 아님).
- **색각 3종**: 대비 13.14~13.89 · 본체/분신 색 거리 132.7→94.5/87.1/118.3. 형태 단서(실선/점선·완전/깨진 판)가 1차.
- **304 안전 여유 분리**: 게임 40px/14px 불변(기계 판정 S0 동일), 장치 환산 25.33px/8.87px. 판독성과 별도 항목.
- **V-4·B4/B3 겹침**: 캡처 6장 + 구조 계측만, **사람 판독 미실시**.
- **검증**: typecheck · eslint 오류 0(경고 1 기존) · 전체 **4,306건**(4,284+22) · build 동일 · 하네스 콘솔 오류 0.
- **4구분**: 엔진·렌더 계측 실시 / 자동화 검증 실시 / 사람 판독·실제 플레이 미실시(0판) / 실기기·라이브 미실시.
- **다음**: GPT S2 검수 후 S3(전투·타이틀 연동) 착수 여부 확인. S3은 승찬님 플레이 확인 + 별도 승인 경계.

## 2026-12-12 — Mirror S2 사람 판독 패키지 + B2·B3 형태 단서 발견 (`CMD-20261212-048`)

- **문서**: `docs/MIRROR_S2_HUMAN_CHECK.md`(질문 Q1~Q9) · 자료 `docs/data/mirror-s2/human/` 5장. 렌더 추가 변경 0건 · `Beta 4.2.11` 유지 · 배포 없음.
- **자료**: 480/304 × 컬러/흑백, 본체/분신 정지, B4 단독 vs B3 단독, **B4/B3 겹침 연속 17프레임**(240~304f), 색각 3종.
- **발견**: B2 왕복선·B3 궤도 링/코어가 **본체·분신 모두 점선** → §6-1 1차 단서(형태) 미적용. B1·B4만 적용됨. 색각·흑백에서 색과 130px 위치차로만 구분.
- **수정 제안(미적용)**: `isClone ? 점선 : 실선` — 그리기만, 판정·시간표·피해·기하 불변. GPT 승인 전 적용 금지.
- **검증**: 시트 콘솔 오류 0 · 전체 테스트 4,306건 유지 · build 동일.
- **다음**: 승찬님 판독 답 → 반영 → S2 최종 검수. S2 완료 전 S3 착수 금지.

## 2026-12-12 — Mirror B2·B3 형태 단서 보완 + S2 재계측 (`CMD-20261212-049`)

- **문서**: `docs/MIRROR_S2_RENDER.md` §14 · `docs/MIRROR_S2_HUMAN_CHECK.md` 갱신 · 사람 판독 자료 7장(03b·03c 추가).
- **변경(렌더만)**: B2 본체 실선/분신 점선 `[12,12]`+butt, B3 링 `[10,8]`·코어 `[6,5]` 본체 실선/분신 점선. 판정·시간표·기하·피해·엔진 0줄.
- **구현 확인**: B2 예고는 throw가 아니라 2점 폴리라인 → 폴리라인 경로에서 B2/B4 구분. 둥근 캡이 두꺼운 점선 간격을 메우던 문제를 butt+간격 확대로 해결.
- **재계측**: ME-14 2.59px 유지 · R-1 13.62 유지 · R-5 화소 2,002/2,002 · 색각 13.1:1 이상.
- **점선 식별(304)**: B2 분신 6조각·주기 11.48px·최대 간격 7.6px · B3 분신 33조각·평균 간격 4.91px · FWHM 3.48~5.54px.
- **검증**: typecheck · eslint 오류 0(경고 1 기존) · 전체 **4,313건** · build 동일 · 번들 Mirror 0건.
- **미검증**: 사람 판독 Q1~Q9, 304 실기기, 사람 플레이·라이브. **S2 완료·S3 착수는 GPT 재검수 전 보류**.

## 2026-12-12 — Mirror S2 기술 검수 승인(GPT) · 사람 판독 대기 (`CMD-20261212-050`)

- GPT 판정: **S2 기술 검수 승인**(B2·B3 보완, ME-14, R-1·R-4·R-5, 색각 자동, 304 점선 식별, 테스트·빌드 통과).
- 남은 항목: **V-4 흑백·B4/B3 겹침·색각 사람 판독, 304 실기기** — 전부 미검증. **S2 전체 완료 보류, S3 착수 금지 유지.**
- 사람 판독 자료: `docs/data/mirror-s2/human/` 7장(480/304 컬러·흑백, 본체/분신, B2·B3 실선/점선, B4/B3 단독, 겹침 17프레임, 색각 3종). 질문 `docs/MIRROR_S2_HUMAN_CHECK.md` Q1~Q9.
- 다음: 승찬님 판독 답 → 반영 → GPT 최종 검수 → S3.

## 2026-12-13 — Mirror S3 전투 연동 · S4 연습/사운드 · S3-B 최종 폭주 · M0 마감 (로컬, Beta 4.2.11, 푸시·배포·DB 0건)

- **작업 위치**: `mirror-design`(로컬). `BBS_preview_fix`(N3)·`BBS_chrono` 무접촉. `origin/main` 푸시 0 · PR 0 · 배포 0 · 운영 DB SQL 0.

### S3 — 전투·타이틀 연동 (`CMD-20261212-051/052`)
- `MirrorBattle.tsx` + `mirrorBattleFlow.ts`(순수 흐름). 하트 5 · HP 16 · 유효 반격 4회(본체만) · 창 450/540/600f · 무적 90f · 피해 본체 2/분신 1.
- 브라우저 실전투: 보통 승리 / 방치 패배(♥5→3→1→0) / 무한 HUD / 데스크톱. **ME-10 평균 16.67ms·p95 16.9ms·33ms 초과 0(60fps)** · 콘솔 오류 0 · DB 쓰기 0 · `mirror.mp3` 404→chrono 폴백.
- 일시정지·탭 전환: 3초 정지 동안 게임 프레임 **1→1**(표시 8s→7s는 갱신 오차), 재개 무적 90f 추가 피해 0, 가로 안내·복귀, 새로고침 기록 복원.
- 회귀: 전체 4,559건 → 이후 단계 포함 **4,670건** · typecheck · eslint 오류 0.

### S4 — 연습 모드·사운드
- **S4-A**: 패턴 B1~B5 · 단계 1~4 · 무한 1/4/6/8/10사이클 · 반격 타이밍만 · **최종 폭주 연습** · 패턴 다시 · 일시정지/+1f. 연습은 기록 미저장.
- **S4-B/C**: 사양서 + 효과음 4종(본체 예고 1,040Hz / 분신 780Hz+에코 / 발사 / 복제). 기술 통과, **기기 청취 미검증**.
- **S4-D**: `public/audio/mirror.mp3` — 96BPM D단조 2성부 캐논, 16.000초 루프(192.8KB). 적용 완료, 청취·밸런스 미검증.

### S3-B — 불가능 최종 폭주 (`CMD-20261213` 승인 → 구현 → `CMD-20261213-2` 검수 승인)
- `mirrorRampageProgram()`: 예열 120f + 본편 1,320f = **1,440f(24초)**, B1~B3 21유닛, Δ24, 새 예고 마감 1,350f, 마지막 판정 1,376f, 폭주 중 반격 없음, 종료 후 마지막 반격 1회 → 성공 시 4번째 격파.
- 검증: 폭주 85검사 · 공정성 12규칙 · 최소 통로 197~207px · 대표 시작 5/5 생존 · 프레임별 40px 미만 0 · 결정론 바이트 동일 · Playwright 진입→일시정지(144→144)→마지막 반격→승리 · 기록 0.
- 발견·수정: 벽 코너 조준 시 경로 26px → **조준점 60px 클램프**(판정·시간표 불변)로 40px 확보. GPT가 이 수정과 "마지막 반격 실패 시 일반 창 복귀"를 긍정 평가.
- **GPT 판정**: S3-B 기술 검수 승인(10/10 항목), 추가 코드 수정 지시 없음. **Mirror 전체 완성·S5 진입은 보류.**

### M0 — 마감 정리 (문서 전용)
- `docs/MIRROR_S5_APPROVAL.md` 신규(승인 요청서) · `MIRROR_UPDATE_PLAN`·`MIRROR_S3B_IMPLEMENTATION`·`MIRROR_S3_BATTLE_INTEGRATION`·`CHANGELOG`· 이 로드맵 갱신 · `MIRROR_PLAYTEST_AND_REVIEW_GUIDE.md` → **`MIRROR_PLAYTEST_GUIDE.md`** 이름 변경.
- **S5 DB 변경 없음 확정**: `boss_id` CHECK가 형식 정규식이 되어 `'mirror'`는 이미 허용. 남은 것은 읽기 전용 확인 + 플래그 + 배포.

### 남은 미검증 (이 날짜 기준)
- 사람 플레이 **0판**(본체/분신 판독·피해 2 체감·폭주 24초 피로·조준점 클램프 자연스러움 포함) · 안드로이드 실기기 **0회** · 라이브 **0회** · BGM/SFX 청취 · S2 사람 판독 Q1~Q9(`post-check pending`).
- 통합 목록: `docs/UNVERIFIED_ITEMS_ALL_BOSSES.md`, 승인 판단: `docs/MIRROR_S5_APPROVAL.md`.


## 2026-12-13 — Glitch 보스 구상서 v0 (구상 전용 · 구현 금지)

- **승인**: GPT `CMD-20261213-3` — M1·M2 승인 + **Glitch 구상서 v0 진행 승인**(설계 문서만, 구현 시작 금지). *"Mirror의 실제 플레이 결과를 Glitch 설계의 난이도 기준으로 활용"*.
- **문서**: `docs/GLITCH_BOSS_CONCEPT_20261213.md`(신규). 게임 코드·에셋·DB 0건 · `Beta 4.2.11` 유지 · 푸시·배포 없음.
- **핵심**: 글리치는 **공격을 복제하지 않고 전투의 규칙을 바꾼다**. 창 시작에 **규칙 카드 1장**(12자 이내)이 45f 뜨고, 그 창 동안만 규칙이 달라진다(탄 튕김·왕복·지연 생성·타일 점멸 등). 크로노=언제, 기어=어디로, Void=공간, 미러=무엇이 먼저, **글리치=규칙이 어떻게 달라지나**.
- **왜곡 정책(확정)**: 시각 왜곡은 배경·보스 실루엣·HUD 테두리에만. **탄환·플레이어·예고 도형은 왜곡 금지**, 화면 전체 가리기·입력 지연/반전·프레임 드랍 연출 금지. 깜빡임 3Hz 미만, 전체 플래시 2f 이하.
- **패턴 6개**: G1 깨진 신호(끊겨 그려지는 띠, 판정은 최종 위치) · G2 되감기 탄(60% 갔다 12f 멈추고 복귀) · G3 글리치 타일(3×3 중 2~4칸 30f 점멸→60f 폭발) · G4 드롭 프레임(12f 소멸→3곳 중 한 곳 재등장 방사) · G5 패킷 손실(90px 떨어진 지점 20f 예고 후 생성) · G6 규칙 충돌(불가능 4단계 전용, 카드 2장).
- **공정성 상한**: 예고 ≥30f · 동시 예고 ≤4 · 동시 공격 ≤2 · 새 예고 간격 ≥24f · 안전 통로 ≥40px · 이동 속도 저하 최대 −15% · `Math.random` 0.
- **미정**: 불가능 마무리(별도 폭주 / 4단계 규칙 충돌 확장 / 압축 구간), 카드 중 전투 정지 여부, 이동 속도 규칙 사용 여부, 무한 13사이클 상한, 한국어 별칭, 전용 BGM 제작 승인.

## 2026-12-13 — Mirror **Beta 5.1.0 전체 난이도 상향** (난이도·밸런스 MINOR)

- **지시**: 승찬님이 라이브 `Beta 5.0.0` 직접 플레이 후 *"모든 패턴 중에서 실질적으로 위협이 되는 패턴이 되돌아온 검 패턴밖에 없는데?"* · *"난이도를 전체적으로 올려"* · *"5.1.0으로 해 난이도 조절이잖아"* → **`Beta 5.1.0`**(MINOR, 0-1 버전 규칙의 "난이도별 밸런스 조정").
- **진단(엔진 측정)**: B2 사거리 156px·B5 150px이 보스(y=120)에서 y≈290·284에서 끝나 아래쪽에 서면 맞을 수 없었고, B2·B5 분신은 본체 조준각+고정 오프셋으로 발사해 플레이어를 향하지 않았다. B3·B4는 고정 위치·얇은 도형이라 코너가 사거리 밖. → B1(전폭 띠 + 추적)만 실질 위협.
- **변경**: B2 사거리 156→330·속도 5.0·r15 / B3 r104·코어 38·회전 0.035·판정 66f·**중심 유도** / B4 폭 20·2단 14f·**법선 유도** / B5 돌진 320·속도 5.6·폭 26 / B2·B5 **분신 재조준**(≥20°) / 예고·Δ 단축(52/36/26/24) / 16개 시간표 밀도 상향. **B1 판정·폭 불변, 기존 3보스 0줄 변경, 운영 DB 0건.**
- **검증**: 규칙 위반 0 · 동시 공격 ≤2 · 최소 통로 197~307px · 시작 5곳 생존 · 생성기 재현 차이 0 · 폭주 위반 0 · **전체 4,947검사** · build 484.61kB/gzip 140.72kB · `qa:mirror-battle` 통과(콘솔 0·DB 쓰기 0).
- **QA 조건 변경(중요)**: 난이도 상향으로 **가만히 서 있는 플레이어는 4단계를 버티지 못한다**(보통 1단계 하트 5→1, 2단계 0). 정지 상태 4연속 반격 승리는 자동 QA로 재현할 수 없어, 통과 조건을 "반격 전환·피해·패배·기록·콘솔/DB 무오염"으로 바꿨다. **승리 경로는 사람 플레이 검증 항목으로 넘겼다(미검증).**
- **배포**: `origin/main` `6c27fbb` → `533da25` · Deploy to GitHub Pages `49093607665` success · 라이브 **`Beta 5.1.0`**·미러 전투 진입·연습 되쏜 톱니·기존 3보스 진입 정상·콘솔 0·DB 쓰기 0(`docs/data/mirror-510/live/`).
- **미검증 유지**: 사람 플레이 0판 · 안드로이드 실기기 · 사운드 청취 · S2 사람 판독.
- 설계 기록: `docs/MIRROR_BOSS_DESIGN.md` §20(개정 4판).

## 2026-12-13 — Mirror S5-A·S5-B 실행 · **Beta 5.0.0 배포** (신규 보스 MAJOR)

- **승인**: 승찬님 *"전부 승인할게"* — `MIRROR_S5_APPROVAL.md` §7의 A(게임 코드 배포)·B(미러 기록 DB 저장)·C(`Beta 5.0.0`)·S5-A·S5-B 전부.
- **S5-A(읽기 전용 SELECT)**: `boss_id` CHECK = `^[a-z][a-z0-9_]{0,31}$` · `convalidated=true` · 행 수 chrono 82 / gearknight 64 / void 2 / mirror 0 / NULL 0 = 148행. 운영 DB 쓰기 0건.
- **S5-B(코드)**: `MIRROR_DB_ENABLED=true` · `MirrorBattle`의 DB 호출에 Supabase 설정 존재 조건 추가(로컬 QA 콘솔 0 유지) · `mirrorRecordPlan()` S5-B 정책 반영 · 타이틀·패치노트 **`Beta 5.0.0`**.
- **검증**: typecheck · `eslint src` 오류 0 · **4,672검사** · build 480.47kB/gzip 139.33kB · `qa:mirror-battle` 9실행 통과(콘솔 0·실패 요청 0).
- **미검증 유지**: 사람 플레이 0판 · 안드로이드 실기기 0회 · BGM/SFX 청취 · S2 사람 판독 — 자동 검증으로 대체하지 않는다.

---

## 2026-12-21 — Mirror 잔여 QA · C1 수명 수정(Beta 6.0.1 후보, 로컬) · 다음 보스 Glitch 선정

- **1단계 점검**: `mirror-rework`=`origin/main`=`effb3bb`(Beta 6.0.0 라이브) · 전체 4,388검사 · Supabase health 200·162행(읽기 전용) · gh 정상. 상세 `docs/MIRROR_QA_20261221.md`.
- **Mirror QA(M1-1)**: `scripts/mirrorDirectPlayQa.mjs`(PC 키보드 1280×900·모바일 390×844 터치 조이스틱) · `mirrorInputProbe.mjs`(입력 실측 ±126/132px) · `mirrorIdleProbe.mjs`. 콘솔 0·DB 0·60fps. **사람 플레이 아님(Playwright 조작)**.
- **수정(M1-2, Beta 6.0.1 후보)**: `src/game/mirrorBoss.ts` C1 화면 밖 ±60px 소멸 조건·수명 계산(229~404f)·1단계 C1 블록 1개·다음 블록/창 종료 시 정리. 테스트 472검사(+24). `scripts/mirrorBattleQa.mjs` 15항목 통과(exit 0). **전체 4,412검사** · build 486.68kB/gzip 141.94kB. push·배포 0(승인 대기).
- **폭주 재계측(M1-3)**: 방치 시 폭주 피해 3회(5→4→2→1), 종료 후 패배 31.5초. 수치 조정은 승찬님 피드백 후(보류).
- **다음 보스 선정(M2)**: 7기준 비교로 **Glitch** 선정(Root 다음 후보 보류). 비교표·이유는 `docs/GLITCH_V1_IMPLEMENTATION_20261221.md`.
- **Glitch 1차 구현(M3)**: `docs/GLITCH_V1_IMPLEMENTATION_20261221.md` 참조(쉬움·보통·어려움, G1·G2·G3·G5 + 규칙 카드 R3·R4·R7, 불가능 시간표는 준비만).

### 2026-12-21 작업 규칙 추가 및 Mirror Beta 6.1.0 로컬 후보 정리

- **작업 규칙(승찬님 직접 지시, 2026-12-21)**: *"한 보스를 완료한다는 것의 기준은 내가 플레이 해보고 정할거고 한 보스를 완료하기 전까지는 다음보스로 넘어가지 마. 할 작업을 모두 완료했다고 생각되면 지피티한테 다시 한번 검토하고 개선할 점을 알려 달라고 해."*
  1. **보스 완료 판정은 승찬님의 직접 플레이로만** 한다(자동 테스트·GPT 검수 통과는 완료 판정이 아니다).
  2. 완료 전에는 **다음 보스(Root 등) 선정·설계·구현을 시작하지 않는다.** 현재 보스(Mirror·Glitch)의 완성도를 높이는 작업만 한다.
  3. 할 작업을 모두 완료했다고 판단되면 **GPT에게 다시 전체 검토·개선점을 요청**하고, 지적된 개선점을 반영·재검증하는 사이클을 이어간다.
- **Mirror Beta 6.1.0 로컬 후보**(`docs/MIRROR_6_1_0_CANDIDATE.md`): C1 수명 수정 + M1 균열 다양화 통합. 후속 검증으로 M1 교차·분기점 렌더/판정 일치(테스트 +127 → mirrorBoss 883), 중앙선·양쪽 판정 회피 경로 계측(`extra-measurements.json`: 40px 통로 15/15, 최소 빈 원 225.0~320.0px, 중앙선 포함 11곳 여유 20px 생존). 전체 4,844검사 · build 489.41kB/gzip 143.16kB. **미배포·승인 대기.**
- **Glitch(`glitch-v1`)**: 다음은 1차 공정성·회귀 심화 QA(카드-적용 시점 일치·중첩/회피 경로·정지/이동/자동 회피 비교·기존 보스 회귀). 사람 플레이·실기기 미검증 유지.

### 2026-12-21 Mirror Beta 6.1.0 후보 — 사용자 검증 자료·체크리스트 (CMD-20261221-005)

- GPT 재검수: C1 수명 수정·M1 균열 다양화·C1+M1 통합·중앙선 대표 위치 계측 기술 검수 통과(보고 기준), 사용자 실플레이·모바일 실기기·사운드·최종 완료 판정은 승찬님 대기.
- 보완: 변형 0~3 미리보기 45장(`variants/`), 모서리·벽 분리 기록(`corner-and-wall.json`: 공격 여유 19/19·벽+공격 11/19, 30px 위치 벽 여유 16<20 유지 기록), 반격 정상/완벽 경계 테스트 11건(mirrorBoss 894·전체 4,855), 사용자 체크리스트 `docs/MIRROR_6_1_0_USER_CHECKLIST.md`.
- 상태: 로컬 후보 완료·미배포. **승인 요청 = main 머지·Beta 6.1.0 배포.** 사람 플레이·실기기·사운드는 미검증 유지.

### 2026-12-21 Mirror Beta 6.1.0 — 릴리스 승인 요청 정리 (CMD-20261221-006)

- `docs/MIRROR_6_1_0_RELEASE_APPROVAL.md`: 릴리스 범위·버전 표기 Beta 6.1.0·패치노트 초안·미배포 후보 확인 방법·승인 요청(Mirror 배포 / Glitch 플레이 경로 / 피드백 조정 / DB·다음 보스 보류). 코드 미변경(현재 표기 Beta 6.0.0 유지).
- GPT 기술 검수 통과(보고 기준) · 사람 플레이·실기기·사운드 미검증 · 완료 판정은 승찬님.

### 2026-12-21 Mirror Beta 6.1.0 라이브 배포 완료 (승찬님 승인)

- 승인: 승찬님이 추천안대로 **"진행해"** 승인 → `docs/MIRROR_6_1_0_RELEASE_APPROVAL.md` 승인 범위만 실행(버전 표기 `Beta 6.1.0`·패치노트 반영·main 머지·Push·Pages 배포).
- 커밋: 릴리스 `3a92a1c` (`9aca583..3a92a1c` fast-forward, `origin/main`). 승인 범위 외 코드 변경 0줄(기존 3보스 0줄).
- 검증(로컬): typecheck · eslint `src` 오류 0(경고 1) · 전체 **4,855검사** · build **490.63kB/gzip 143.55kB**.
- 검증(라이브, Playwright `scripts/mirrorLiveQa610.mjs`): GitHub Actions Pages `50776283218` success 후 https://surerjw.github.io/BBS/ — 타이틀 `Beta 6.1.0`·패치노트 최상단 `Beta 6.1.0` · 미러 보통 전투 진입(C1) · 연습 C1·M1(방사형 균열→반전 예고→파괴) · 기존 3보스 진입 · 콘솔 오류 0·실패 요청 0·운영 DB 쓰기 0. 스크린숏 `docs/data/mirror-610/live/`(15장).
- 미검증 유지: 사람 플레이 0판 · 안드로이드 실기기 0회 · 사운드 청취. **Mirror 완료 판정은 승찬님 직접 플레이로만.**

### 2026-12-21 Glitch 1차 Vercel Preview 배포·검증 (승인 범위 · 미출시 후보)

- `glitch-v1`에 최신 `origin/main` 머지(`592ebb6`, 문서 충돌 양쪽 보존·Glitch 코드 0줄) 후 `origin/glitch-v1` 푸시 → Vercel Preview 생성. `vercel.json` `/BBS/* → /*` rewrite(`cc50678`)로 흰 화면(자산 404) 수정.
- Preview: https://bbs-chrono-git-glitch-v1-surerjw.vercel.app/ (Vercel Ready · Vercel Authentication 보호 — Vercel 계정 로그인 필요).
- **검증 실행 단위**: 커밋 `cc50678` · deployment `5pkUyKSyf21gMyEew1FeuR28D9bF` · `startedAt` 2026-12-21T10:14:02Z / `finishedAt` 10:14:47Z · `docs/data/glitch-preview-20261221/result.json`(durationMs **34411**) · 스크린숏 13장. (canonical URL은 이후 문서·QA 스크립트만 추가한 커밋 `3e9d476`을 가리킨다 — 게임 코드·앱 번들 동일.)
- 결과: 타이틀 `Beta 6.1.0` · 글리치 선택·난이도 3종(불가능·무한 없음)·연습 숨김 · PC 보통 1→4단계 카드 R2→R4→R3 · 반격 4회 **34.4초 승리** · 60fps · 모바일 390×844 넘침 0·일시정지·복귀 · **DB 쓰기 0**(GET 4회만).
- 오류 구분: 원시 콘솔 오류 2건 = 미구현 BGM `glitch.mp3` HTTP 404 2건(PC 보통·모바일 각 1회, `mirror.mp3` 폴백으로 설계) + 예상 HEAD 취소 1건. 이를 제외한 게임/JS 오류 0 · 페이지 오류 0 · 실패 요청 0.
- 미검증: 사람 플레이 0판 · 안드로이드 실기기 0회 · 사운드 청취(미러 트랙 폴백). Glitch 검증은 자동 조작이다. 체크리스트 `glitch-v1`의 `docs/GLITCH_V1_USER_CHECKLIST.md`, 상세 `docs/GLITCH_V1_PREVIEW_QA_20261221.md`.

## 2026-12-27 — CMD-20261225-014 공통 성능·시각 안정성 종합 검증 완료(GPT 합격·최적화 단계 종료) · CMD-015 크로노 전수 QA 수령

- 승찬님 `#8769` "작업재개해"(21:22 KST)로 착수 → 같은 날 23:11 KST GPT 스레드 보고, 23:13 KST 검수 수령. 계측·감사 전용(`src/`·`public/`·`package.json` 0줄 · push/배포 0 · 로컬 `0a46499`).
- **P0 6.3.2→6.3.6 누적 성능(동일 세션 3환경×5회 중앙값)**: mobile 4× 크로노 55.12→59.32 FPS(+7.6%)·기어 37.60→55.52(+47.7%)·보이드 59.82→59.87·미러 59.91→59.89 / lowend 6× 크로노 36.37→44.99(+23.7%)·기어 24.48→37.90(+54.8%, >50ms 14→2·콜 −31.8%)·보이드 53.45→54.84·미러 59.47→59.52 / desktop 4보스 60 FPS 유지(기어 콜 −33.6%). 중간 버전 분리: 6.3.3 크로노, 6.3.4 기어 아레나, 6.3.5 기어 래스터, 6.3.6 반격 UI.
- 진입·로딩: 초기 JS 전송 +1,819 B(+1.6%)·조작 가능 시각 44/893/930→44/891/933ms·재입장 신규 JS 0B·±10ms 이내. 반격 `dur` −34~−41%·`fillText` −87%대·문구 전환(2회·216/217f+68f) 동일. 오디오 시작 지연·정리 6.3.2와 동일.
- **P1**: 6.3.2 vs 6.3.6 가상 60Hz 동일 tick 상태 digest 18/18 일치 · 6.3.4 vs 6.3.6 180tick 5/5 일치 · 6.3.6 프로파일 4보스 정상.
- **P2**: 이론 RGBA 픽셀 1,209,664 B(≈1.15MiB — 아레나 921,600+기어 163,456+반격 라벨 124,608) · 캐시 QA 18/18·19/19·호출 5/5 · 왕복 64회(desktop 40+mobile 12+lowend 12)+반복 8+5+8 → 3환경 16/16, heap 평탄, 자원 잔존 0, 입력 고착 0.
- **P3**: 180프레임 합성에서 70f 7단일픽셀 정확 재현 + 신규 지속 고정 위치 r12외출 2·복귀 5·r9 3·혼합 13·밀집 35px(전부 ≤5px·반경 5~17px 허브/링·주기 5~6f=톱니 통과 주파수·이동 경계 대비 0.15~0.57%) → 국소 변화 지속·원인 분석 완료·`VISUAL_FLICKER_FOLLOWUP_PENDING` 추적 유지 · 실게임 180tick 5종 신규 지속 0px · 가독성 저하 증거 없음.
- **P4 10/10 PASS**(자동 계측 기준·저사양 60FPS 보장 아님) · typecheck 0·eslint src 0 errors(기존 warning 1)·단위 22스위트 5,958건·frame-pacer 64/64·vite build 5버전·음원 5트랙 SHA 불변·glitch 0·DB 0.
- **GPT 검수**: 기술 검수 합격 `COMPLETED` · 공통 성능 최적화 단계 종료 승인 · Beta 6.3.6 `LIVE_VERIFIED` 유지 · Beta 6.3.7 배포 불필요 · 주석 정정 필요 유지·`counterTimeTextCache` 인스턴스 잔존 수용. **다음 작업 `CMD-20261225-015` 크로노 전수 QA**(난이도·공정성·패턴 완성도, 게임 코드 수정·배포 금지, worktree `/workspace/BBS_chrono_e2e_cmd015`, 문서 `docs/CHRONO_FULL_QA_CMD015_20261227.md`, 원자료 `docs/data/chrono-e2e-cmd015/`) — 기록만, 착수 안 함.
- 상세 `docs/COMMON_PERFORMANCE_FINAL_AUDIT_CMD014_20261225.md` · `docs/data/common-perf-final-cmd014/` · `docs/GPT_TO_PICKLE.md` 하단.

## 2026-12-28 — CMD-20261225-016 크로노 무한모드 HUD·공격 전환 스필 수정(로컬 후보·GPT 검수 대기)

- 기준 라이브 Beta 6.3.6 `46face7` · 기준 main `dd0b226` · worktree `/workspace/BBS_chrono_fixes_cmd016` · 브랜치 `tmp/chrono-qa-fixes-cmd016` · **push/배포 0** · 예정 버전 Beta 6.3.7. `dd0b226` 위에 CMD-014·015 문서 로컬 커밋 4건을 내용 변경 없이 반영(`2393827`·`239c04f`·`982851b`·`9e44ae3`).
- **커밋 A `534196b` — 무한모드 HUD 도달 표기**: `BossBattle.tsx:1366` `formatReach('chrono', progress.cycle, progress.stageNo, 2)` 한 줄. 1-1 "도달 1사이클 1단계" · 2-2 "도달 2사이클 2단계" · 4-3 "도달 4사이클 3단계" · 12-4 "도달 12사이클 4단계" · 13-1 "도달 13사이클 1단계" 확인. 과거 v1 기록은 "최고 5사이클 4단계 · 구 기준" 유지, v2 "최고 12사이클 4단계". 저장 스키마·산식·`bestRecord.reachVersion` 변경 0.
- **커밋 B `85106ef` — 900ms 전환 대기 스필 제거**: 메인 루프 bossTurn 공격 진행 블록을 `else if (nextAttackRef.current == null)`로 제한. 대기 중 이전 공격의 attackTimer/patternTick·스폰·검격/탄환 판정 중지, `inPlay`·이동·게임 시계·연출·900ms 타이머·첫 공격 조건은 유지. 30/60/120/144Hz 가상 rAF + 불규칙 × 4난이도 20시나리오 **전환 대기 중 신규 공격 생성 0건**(수정 전 60/120/144/불규칙: easy 4·normal 5·hard 7발 @patternTick 481, impossible 13발 @577 → 다음 단계 시작 잔존). 일시정지/재개(남은 시간 복원)·대기 중 타이틀 복귀/재입장·다시 도전·불능 폭주 진입(2871)/최종 반격(4498)/승리(4499)·무한 홀드(성공 54f+7·미스 42f) 기준선과 동일.
- **커밋 C — 문서·원자료·하네스**: `docs/CHRONO_QA_FIXES_CMD016_20261228.md` · `docs/data/chrono-qa-fixes-cmd016/{p0,p1-hud,fixed}/` · `scripts/chronoFixCmd016{NodeQa.ts,BrowserQa.mjs}` · `chronoE2eHarness.ts` `pendingGuard` 옵션(기본 true=수정 후 컴포넌트 미러, false=CMD-015 기준선 재현). Beta 6.3.7 패치노트 초안 「크로노 전투 진행 및 기록 표시 개선」 4항 첨부(실제 배포 시 date는 `YYYY.MM.DD HH:MM KST` 게시 시작 시각).
- **검증**: 동등성 — 30Hz 대기 프레임 제외 전 구간 digest 동일(easy/normal/hard 2,532f·impossible 4,339f) · 무한 8,000프레임 digest 동일 · 60Hz 타임라인(단계 시작 684/1372/2060·반격 630/1318/2006/2694·승리 2694) 동일·스폰 수만 스필 1웨이브 감소(28→27 / 40→39). 정적 — typecheck 0 · eslint 0 errors(기존 warning 1) · 단위 22스위트 **5,958검사** · frame-pacer 64/64 · build index `index-7LTdPtUD.js` 269,957 B · BossBattle 35,165 B(+24) · 음원 5트랙 SHA 불변 · glitch 0 · DB 요청/쓰기 0. 기존 QA 재실행 — `chronoCounterBoundaryQa` 5/5 · `chronoPauseQa` 12/12 · `chronoCounterConsumeQa` 20건+N/A(Glitch 미출시) · `inputStuckQa` 31건+N/A.
- **CMD-015 정정 확인**: 4px 고정 안전지대 분모 12,996(불능 S3 1.64%·S4 0.71%·hard S4 0.46%·normal S4 0.86%·easy S1 hands 46.25%) 반영 확인.
- **상태**: **GPT 기술 검수 합격(2026-12-28 02:2x KST)** — A `534196b`·B `85106ef` 최종 채택 확정 · 전환 스필 20/20 합격 · 비회귀 12항 합격 · 난수열 변화는 허용 가능한 의도된 변화로 판정 · 고정 안전지대 분모 12,996 수용 · Glitch N/A 분리 확인 · Beta 6.3.7 패치노트 4항(제목 크로노 전투 진행 및 기록 표시 개선·태그 버그 수정·아이콘 Wrench·날짜 실제 게시 시작 시각 `YYYY.MM.DD HH:MM KST`) 승인 · 자동 배포 게이트 충족 시 배포 승인. 로컬 커밋 A `534196b`·B `85106ef`·C `1c88c69`·D `dd52f3c`·E(GPT 검수 기록) · push/배포 0.
- **다음 작업: `CMD-20261225-017` 크로노 전투 진행 및 기록 표시 수정 배포 (Beta 6.3.7 · 다음 사이클 착수, 이번 사이클은 기록만)** — 기준 Beta 6.3.6 `46face7` · 후보 A `534196b`·B `85106ef` · 롤백 `46face7` · P0 최종 릴리스 준비·P1 릴리스 검증 13항·P2 자율 배포(게이트 10항)·P3 라이브 스모크 15항목 · 기록 `docs/RELEASE_PREP_BETA_6_3_7_20261228.md`·`docs/data/beta-637/{release,live,live/vercel}/`. 배포 검수 후 `CMD-20261225-018` 기어 나이트 전수 QA(회전기어 내부 충돌·회전 속도·통로·`VISUAL_FLICKER_FOLLOWUP_PENDING`·검격 2연속·무한 1~12·13 전환·장시간·기록/조작성) 예고. 상세 `docs/CHRONO_QA_FIXES_CMD016_20261228.md` · `docs/data/chrono-qa-fixes-cmd016/` · `docs/GPT_TO_PICKLE.md` 하단.

## 2026-12-28 — CMD-20261225-017 Beta 6.3.7 자율 배포·양쪽 라이브 검증·GPT 최종 검수 합격(COMPLETED) · CMD-20261225-018 기어 나이트 전수 QA 수령(READY_FOR_NEXT_CYCLE)

- 승찬님 자율 운영·배포 위임(`memory/AUTONOMY.md` — `#8171`·`#8182`·`#8202`·`#8238`·`#8259`·`#8769`)에 따라 **Beta 6.3.7** 최종 릴리스 검증·자율 배포·양쪽 라이브 스모크 수행. worktree `/workspace/BBS_beta_637_release_cmd017` · 브랜치 `tmp/beta-637-release-cmd017` (기준 후보 `a60fd27` = `tmp/chrono-qa-fixes-cmd016`).
- **릴리스 `af38d23`** — `TitleScreen.tsx` `Beta 6.3.7` 1줄 · `PatchNotesModal.tsx` +13줄(최상단 Beta 6.3.7 「크로노 전투 진행 및 기록 표시 개선」·태그 `버그 수정`·`Wrench`·**`2026.12.28 02:43 KST`**·GPT 승인 4항·기존 37항목 유지). 게임 코드는 CMD-016 합격 커밋 A `534196b`(무한모드 HUD 도달 표기) + B `85106ef`(900ms 전환 스필 차단). `dd0b226` → `af38d23` 일반 ff push(force 0). **롤백 기준 Beta 6.3.6 `46face7`** — GPT 보완 지시에 따라 전체 기능 롤백은 `git revert af38d23 85106ef 534196b`.
- **검증**: typecheck 0 · eslint src 0 errors(기존 warning 1) · `npm test` 22/22 스위트 5,958건 · frame-pacer 64/64 · env-less build `index-BJK1EeVz.js` 269,957 B · `PatchNotesModal-D7yA7oGv.js` 46,647 B · dist glitch 0 · 음원 5트랙 SHA-256 불변 · 릴리스 dist 재검증(HUD 1-1·2-2·4-3·12-4·13-1 정확 · spill 20/20 · modes/pause/lifecycle · 회귀 boundary 5/5 · consume 20/20 · pause 12/12 · input-stuck 31/31).
- **배포·라이브**: Actions **`52151537732` success**(release) · 문서 `aae5283` → Actions **`52153813934` success** · Pages `index-BcituMq1.js` 394,478 B / Vercel `index-BJK1EeVz.js` 269,957 B(env-less 동일). **실시간 라이브 스모크 36/36 × Pages·Vercel**(스크린숏 각 23장 · DB 쓰기 0 · 콘솔/페이지 오류 0 · 실패 요청 0) + **가상 rAF HUD·spill 20/20·modes·pause × 양쪽**. 1차 Pages 실행의 `page.reload()` GET `ERR_ABORTED`(읽기 전용)는 재실행 0건으로 통과, 가상 rAF Pages의 기록 GET 차단 로그는 의도된 차단으로 구분 유지.
- **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** — 게이트 10항 PASS · A·B 수정 완료 · 예외 2건(리로드 GET 취소·가상 Pages 차단 로그) 불합격 사유 아님 · **롤백 절차 보완 지시**(`af38d23`+`85106ef`+`534196b`) · §2-1 문서 정리 지시(반영) · CMD-20261225-017 종료.
- **다음 작업 `CMD-20261225-018` 기어 나이트 전수 QA — `READY_FOR_NEXT_CYCLE`**(기준 Beta 6.3.7 · 로컬 QA·분석 전용 · 게임 코드 변경·push·배포 금지 · worktree `/workspace/BBS_gearknight_e2e_cmd018` · 브랜치 `tmp/gearknight-e2e-qa-cmd018` · 문서 `docs/GEARKNIGHT_FULL_QA_CMD018_YYYYMMDD.md` · 원자료 `docs/data/gearknight-e2e-cmd018/`). P0 설계표 → P1 4패턴(최우선 회전기어·검격) → P2 4난이도×4단계 16구간·불능 폭주 → P3 무한 1~13+(8·10·12·12→13) → P4 `VISUAL_FLICKER_FOLLOWUP_PENDING`·성능 → P5 크로노 두 결함의 기어 나이트 존재 여부 확인·반격·조작·기록 → P6 결함 우선순위·보고. **기록·보고만, 이번 사이클에서는 착수하지 않음.**
- 상세 `docs/RELEASE_PREP_BETA_6_3_7_20261228.md` · `docs/data/beta-637/` · `docs/GPT_TO_PICKLE.md` 하단(「GPT 검수 — CMD-20261225-017」) · `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md` §2-1·§3-1·§7-2·§13.


## 2026-12-28 — CMD-20261225-018 기어 나이트 전수 QA 완료(GPT 기술 검수 합격·COMPLETED) · CMD-20261225-019 기어 나이트 난이도·공격 조합 개선 후보 검증 수령

- 기준 라이브 Beta 6.3.7 `af38d23` · 기준 main `1d5b050` · worktree `/workspace/BBS_gearknight_e2e_cmd018` · 브랜치 `tmp/gearknight-e2e-qa-cmd018` · **로컬 커밋 `27a54ee`**(push/배포 0 · src/public/package.json 0줄 · 운영 DB 0 · 음원 불변 · Beta 6.3.8/Glitch/Root 0). 문서 `docs/GEARKNIGHT_FULL_QA_CMD018_20261228.md` · 원자료 `docs/data/gearknight-e2e-cmd018/{p1,p2,p3,p4,p5,p6,browser}/` · 신규 하네스 `scripts/gearE2e*.{ts,mjs}`·`gearE2eP4Analyze.py`·`gearE2eP4Capture.mjs`·`gearE2eBrowserVirtualQa.mjs`.
- **P0**: 6.3.4(85a062b)→1d5b050 기어 변경은 `gearKnightRender.ts`(+174/−26: 래스터 캐시 A·그라디언트 재사용 B)뿐, `gearKnight.ts`·`gearKnightCurve.ts`·`GearKnightBattle.tsx` 0줄 → 기존 `gearEndless*`·`GEAR_*_QA`·`twin*`·CMD-008/010/011/014 자료 재사용·대조. 설계 기준표(플레이어·4패턴·검격·회전기어·톱니·폭주·무한 ROWS 1~12·업적·`formatReach`) §1.
- **P1 4패턴**: 던지기(5~6웨이브·최대 도달 361~414.8px·귀환 4.0px/f·조기 소멸 0·SOFT_CAP 초과 0). **회전기어 6항**: ① falseSafe 0(보수 여유 ±9.3~10.2°/측) ② 중앙 피해 0·안전 경계 83/93/103px ③ 실효 통로 64.98/56.64/42.13/54.15/63.96px ④ 접선 0.121~0.246px/f(4.7~9.5%)·훑기 77~102%(무한 c12 2.652px/f) ⑤ 2px 시간연속 외부→내부→이탈 경로 전 난이도 존재·매 프레임 개방 ⑤ 중첩 6조합 차단 0프레임·최소 개방 31.58~66.26px·봇 생존. 검격 판정 반폭 width/2+7 정확·간격 위반 0/10,500·easy 띠 겹침 24.8%·강화 2차 138f 반대 방향·echo +54. 톱니 18+18i·4/5발·1.8px/f r9·90°/72°. 비보이는 피해 0·연출 OFF 타임라인 동일.
- **P2 16구간+폭주**(동일 격자 8px 3,249점·시드 9101/9202·봇 7101/7202·반응 0~30·24px 통로): 회피 불가 0·최소 통로 115.6~960px·봇 실패 1/396·정지 클리어 easy 2/30(6.7%)·normal 0/30·hard 0/30·불능 0/20·4px 12,996점(불능 S2 1.2%·S4 3.2%·폭주 3.2%·hard S4 rotor+slash 0.11%·rotor+chain 0)·전체 판 봇 easy 4/4·normal 4/4·hard 1/4·불능 3/6·전환 스필 0. 크로노 비교표 §3-2. **P2 후보 4건**: 불능 S3(11.7%·봇0)·S4(20.2%·봇10) 역전 / easy·normal S3=S4 동일 / easy·normal S3·S4 회전기어+2종 중첩(75%) 규칙 이탈 / hard S4 회전+검격(1/3·공정). 폭주 1,447f·5구간·위협 13.4%(비검격)+45.6%(검격 프레임)·통로 191.4px·고정안전 3.4%·봇 2/2 생존(2발).
- **P3 무한**: ghost 1→16사이클 38,087f=634.8s(10.58분)·60단계 불일치 0·전환 54→44f·최대 thrown70/톱니탄54/rotors1/chainGears5/slashes8(누적 0) · 52창 회피 불가 0·고정 안전 0 c8s2 하나·최소 통로 84.4px(c10s3)·최대 유닛 78·최고 검격프레임 58.4%(c4s3)·봇 312/312 · 12→13 정상·13+ 12행 수치 재사용·S4 3조합 회전 · 8/10/12 전용 연출·HUD 없음·12사이클 업적 없음 · 자연 자동 8판 최고 201.5s·6-4로 **10분 단일 자연 판 미달성**(`LONG_RUN_NATURAL_SURVIVAL_PENDING`).
- **P4 시각·성능**: 6.3.4 vs 6.3.7 11장면(상태 digest 11/11 일치)·**신규 지속 고정 위치 0px**(밀집 12-4·피격+회전기어·연출 OFF·모바일 390/320 포함)·회전기어/강화검격 픽셀 동일·Canvas 호출 −25~−56%·`VISUAL_FLICKER_FOLLOWUP_PENDING` 유지(광과민 안전 보증 아님).
- **P5**: 크로노 2결함 **기어 나이트에 없음**(HUD `formatReach` 버전 무시로 8/10/12·13-1 정확·구 기준 0 / 전환 시작에서 `gk=createGearKnightState()`·루프 정지로 30/60/120/144Hz+불규칙·무한 대기 중 유닛 0·스폰 0·피격 0). 완벽 경계 121/122/54/53·repeat 0소비·2연타 1회·미스 후 같은 단계 재공격·이동/대각/조이스틱 390·320/가로 일시정지/탭 숨김(공격 타이머 고정)/패배→재도전→타이틀·기록 1건·최고 복원·DB 0·`inputStuckQa` 31/31(Glitch N/A).
- **P6 기준선**: typecheck 0·eslint src 0 errors(기존 warning 1 `BossBattle.tsx:1237`)·`npm test` 22스위트 5,958건·frame-pacer 64/64·env-less build `index-BJK1EeVz.js` 269,957 B(sha256 3e50142d… 동일)·음원 5트랙 SHA 불변·dist glitch 0·DB 0·게임 코드 0줄.
- **GPT 검수**: **기술 검수 합격·`COMPLETED`**(2026-12-28 04:4x KST) — P0~P6 합격·회전기어 공정성 수용(보수적 여유는 가독성 개선 후보 보존)·P2 처분(불능 3단계 역전 개선 후보·easy/normal S3=S4 개선 후보·회전 중첩 **최우선 개선 대상 확정**·hard S4 회전+검격 현행 유지·추적)·P3 처분(280/800ms 타이머 소유자 다음 검증 확인·8/10/12 연출·12사이클 업적은 후보)·Beta 6.3.7 `LIVE_VERIFIED` 유지·`git fetch origin 403` 미해결 기록. **다음 작업 `CMD-20261225-019` 기어 나이트 난이도 곡선 및 공격 조합 개선 후보 검증**(Tier 1·격리된 로컬 후보·배포 금지·`READY_FOR_NEXT_CYCLE`·기준 `af38d23`/`1d5b050`·worktree `/workspace/BBS_gearknight_balance_cmd019`·브랜치 `tmp/gearknight-balance-cmd019`; P0 기준선 분리 → P1 쉬움·보통 조합(후보 A 회전 단독 3단계 학습 / 시간 분할 B는 부족 시 설계안) → P2 불능 3단계 압박(후보 B rotor+throw+chain·C 제한적 시간표) → P3 A/B 동일 조건 검증 → P4 원자료 품질 보완(폭주 정지 피해 1,172 단위·SOFT_CAP 집계·6조합 vs 전체 구간·타이머 소유자) 및 회귀 → P5 채택 보고(미채택 정상 완료·채택 시 Beta 6.4.0 후보)) — **기록만, 착수 안 함**.
- 상세 `docs/GEARKNIGHT_FULL_QA_CMD018_20261228.md` · `docs/data/gearknight-e2e-cmd018/` · `docs/GPT_TO_PICKLE.md` 하단.


## 2026-12-28 — CMD-20261225-019 기어 나이트 난이도 곡선·공격 조합 개선 후보 검증 보고 완료(로컬 커밋만·push/배포 0·GPT 검수 대기)

- 기준 라이브 Beta 6.3.7 `af38d23` · 기준 main `1d5b050`(`git fetch origin` 재시도 성공 · origin/main 동일) · worktree `/workspace/BBS_gearknight_balance_cmd019` · 브랜치 `tmp/gearknight-balance-cmd019` · 로컬 커밋 **후보 A `1a4480e`·후보 B `574debe`·후보 C `514ba93`**(현재 트리 A+C) · 게임 코드 `GearKnightBattle.tsx` +22/−2만 · `origin/main` push·머지·배포 0 · 버전 `Beta 6.3.7` 유지·음원 5트랙 SHA 불변·운영 DB 0·다른 보스/렌더/커브 0줄.
- **P0**: CMD-018 기준선 고정·하네스 확장(`setBalanceExperiment` 기본 null 동일)·기준선 스팟 체크 2행 CMD-018 저장 row 전 필드 일치. 과거 설계 요청 vs 규칙 대조표.
- **P1 후보 A(채택 추천)**: easy/normal S3 `['rotor']`·S4 `['throw','slash','chain']`. 중첩 0/4,000·S3≠S4 4,000/4,000·hard/impossible 불변. easy S3 위협 6.1%·통로 489.1px·고정 53.1%·정지 피해 중앙값 0·봇 0 / easy S4 검격 39.2%·통로 309.8px·고정 16.4%·봇 0 / normal S3 2대 13.5%·통로 372.3px·고정 16.8%·봇 0 / normal S4 검격 51.2%·통로 243.2px·고정 9.1%·봇 8/16/12/20. 4px 고정 7,014/1,617/2,174/296·정지 클리어 easy 2/30→4/30·normal 0/30·전체 판 봇 4/4·4/4. 후보 B(시간 분할)는 설계 메모만.
- **P2 후보 B(`574debe`, 미채택 제안)·C(`514ba93`, 채택 추천)**: 기준 불능 S3 rotor+throw(11유닛·11.7%·441.8px·고정 22%·봇 0). B0 rotor+throw+chain = 21.3%·204.2px·고정 3.4%·봇 16.67(S4 초과·집합 동일; B1~B4도 10~13.33/동일). **C phase270 2부 시간표(0~270f 회전+투척 → 270f 구조 초기화 후 throw+slash+chain, 450f 재가동)** = 검격 프레임 **55.0%**(S2 55.3%·어려움 S3 55.6% 동급)·유닛 42·통로 143.8px·고정 5.4%·정지 피해 20·봇 **6.67/60s**(전 지연 2/2 생존)·4px 775(6.0%)·전체 판 봇 5/6(기준 3/6). 3→4 상승(0→6.67→10) 복원, 불능 S2(16.67~23.9) 격차는 부분 잔존(S2·S4 0줄). 회전+검격 동시 0프레임(실컴포넌트 확인).
- **P3**: 회전기어 6항 — falseSafe 0/30,960·중앙 피해 0/29,880~37,080·실효 통로 42.13~64.93px·접선 0.121~0.246(무한 c12 2.652만 초과)·2px 다중 회전기어 연속 경로 6시나리오 존재(내부 114~130f·이탈 148~162f·매 프레임 개방 55.34~68.26px)·중첩 0프레임 6시나리오. 회피 불가 0·봇 전원 생존·정지 클리어 불능 0/20(기준/B/C)·무한 6,000f·폭주 1,447f·S4 540f digest 기준=후보 동일.
- **P4**: ① 1,172 = 폭주 `idleSurvivePoints`(시드 9202) — 피해량 아님, 동일 산식 정지 피해 12.44/60s(최악 점 29.85) ② easy S1 고정 안전 86.2%·정지 생존 94.2%·정지 피해 중앙값 0은 다른 지표, idleHits==0=fixedSafe 직접 일치 ③ `SOFT_CAP=16`(r12만·웨이브≤6·twin≤room/6·r9 무관), 무한 45,000f 최대 thrown 70=r12 16+r9 54·r12 초과 0프레임 ④ 6조합(대표 6·원호 chord) vs 전체 구간(33집합 24px·52창) 범위 구분 ⑤ 280/800ms = `sound.ts scheduleRelease`(playerHit 0.20s·defeat 0.72s, 60f 후 소멸·누수 아님, bestRecords 아님). 정적: typecheck 0·eslint 0 errors(warning 1)·`npm test` 22스위트 5,958건·frame-pacer 64/64·build `index-BtIfVaj8.js` 269,957 B·`GearKnightBattle-hqMqkznL.js` 33,138 B(기준 32,777+361)·A/B 별도 빌드 성공·음원 5트랙 SHA 불변·glitch 0·DB 0. 브라우저: 후보 컴포넌트 QA(easy/normal A·불능 C 전환·회전+검격 0·폭주→승리 4,497f)·4보스 진입 4/4·CMD-018 가상 QA t1~t4 재실행·inputStuckQa 31/31(+Glitch N/A).
- **P5**: **후보 A + 후보 C 채택 추천·후보 B 미채택 제안**(채택 시 MINOR Beta 6.4.0 후보, 현 표기 Beta 6.3.7 유지). Beta 6.4.0 후보 패치노트 초안 4항(제목 「기어 나이트 난이도 곡선 개선」·`밸런스 조정`). 미검증: 사람 플레이 0·실기기·Firefox/WebKit·GPU·120/144Hz·청취·광과민 보증 아님·2부 전환 전용 연출 없음. **보고 완료·GPT 검수 대기(착수·배포 안 함)**. 상세 `docs/GEARKNIGHT_BALANCE_CMD019_20261228.md` · `docs/data/gearknight-balance-cmd019/` · `docs/GPT_TO_PICKLE.md` 하단.


## 2026-12-28 — CMD-20261225-019 GPT 기술 검수 합격·COMPLETED(RELEASE_CANDIDATE_ACCEPTED · 후보 A+C 채택·B 미채택) · CMD-20261225-020 Beta 6.4.0 최종 릴리스 검증·자율 배포 수령(READY_FOR_NEXT_CYCLE·기록만)

- 2026-12-28 05:57 KST GPT 답변(25s 처리): **CLOCK TOWER — CMD-20261225-019 최종 기술 검수 / 기술 검수 합격 / `COMPLETED` / `RELEASE_CANDIDATE_ACCEPTED` / 최종 릴리스 후보 A+C(현재 라이브 Beta 6.3.7 · 차기 릴리스 Beta 6.4.0 후보)**. 근거: GitHub `1d5b050` 기준 마스터 계획서 §9·공격 선택·폭주 전환 코드·투척 상한 구현 대조 + 피클 보고. 미게시 A+C 소스 독립 실행 검수 아님.
- **판정**: 후보 A `1a4480e` **채택**(보통 3단계 회전기어 **2대 유지**·1대 감도는 쉬움과 차별성 약화 / 보통 2→3 봇 피해 10.67→0 학습 구간 수용 / 쉬움 정지 클리어 2/30→4/30 추적 항목) · 후보 B `574debe` **미채택**(4단계보다 높은 역전·공격 종류 중복, 이력 보존) · 후보 C `514ba93` **채택**(2부 시간표·회전+검격 동시 0·3→4 상승 복원). 불능 S2 잔여 격차는 이번 범위에서 S2·S4 추가 조정 없음 — `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING` 기록, 승찬님 직접 플레이에서 실제 문제 확인 시 재조정. 전체 판 자동 클리어 3/6→5/6은 표본 적음(클리어율 상승 단정 금지).
- **표현 정정**: 후보 C 고정 안전 5.4%는 S2(2.1%)·S4(4.5%) 사이 값이 아니라 **두 단계보다 높은 값**(기준선 22.0% 대비 크게 개선) — 보고서 §3-4 두 곳 정정 완료.
- **P4 5항목 합격**(1,172=정지 생존 위치 수·지표 분리·SOFT_CAP 16·6조합/전체 구간 구분·280/330/800ms=사운드 보이스 해제 일회성 타이머·이전 bestRecords 추정 정정 인정). 표기 기준: 90f 무적 실제 피해 이벤트 수·가상 피격 누적량·HP 감소량 혼용 금지, 폭주 12→29.85 환산값과 HP5 생존점 지표 별도 정의.
- **Beta 6.4.0 패치노트 최종 확정(MINOR · 「기어 나이트 난이도 곡선 개선」 · `밸런스 조정` · `YYYY.MM.DD HH:MM KST`=실제 릴리스 게시 시작 시각)**: ① 쉬움·보통 3단계를 회전기어 단독 학습 구간으로 변경하고 4단계는 기어 던지기·검격·기어 톱니 조합 구간으로 구분했습니다. ② 불가능 3단계는 전반부 회전기어와 기어 던지기에서 후반부 기어 던지기·검격·기어 톱니로 이어지는 복합 공격으로 개선했습니다. ③ 기존 공격 속도·피해량·판정 범위·플레이어 이동 속도와 어려움 난이도, 불가능 4단계 및 최종 폭주, 무한모드 난이도 곡선은 변경되지 않았습니다. ④ 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.
- **다음 작업 `CMD-20261225-020` Beta 6.4.0 최종 릴리스 검증 및 자율 배포 — `READY_FOR_NEXT_CYCLE`**(Tier 1 · 채택 A+C · 미채택 B · 직전 정상 Beta 6.3.7 `af38d23` · **최종 게이트 통과 조건부 자율 배포** · 신규 worktree `/workspace/BBS_beta_640_release_cmd020` · 브랜치 `tmp/beta-640-release-cmd020` · 롤백 기준 Beta 6.3.7 `af38d23`·공격 조합 변경 코드 커밋까지 되돌리는 절차). P0 최종 릴리스 후보 분리(최신 origin/main 재확인·A+C 일치·B 잔존 0·C는 B 대체 커밋이므로 독립 cherry-pick 가정 금지) → P1 불능 3단계 270f 전환 최종 경계 13항+내부 플레이어 시작 위치 분포·예고/판정/효과음 일치·신규 반복 점멸 → P2 영구 회귀 테스트 6계약+최종 품질 게이트 12항 → P3 자율 배포(게이트 10항·fast-forward push·Actions success·Pages·Vercel) → P4 양쪽 라이브 스모크 16항 → P5 릴리스 보고·롤백(`docs/RELEASE_PREP_BETA_6_4_0_20261228.md`·`docs/data/beta-640/{release,live,live/vercel}/`·CHANGELOG·로드맵·마스터 계획·GPT_TO_PICKLE). 이후 보이드 전수 QA 예정(기어 나이트 중대 신규 결함 없으면).
- **이번 사이클은 기록·보고만 완료 — CMD-020 착수·push·배포 0.** 상세 `docs/GPT_TO_PICKLE.md` 하단 · `docs/GEARKNIGHT_BALANCE_CMD019_20261228.md` §9.


## 2026-12-28 — CMD-20261225-024 완료(미러 G1 SFX·기록/업적 백업 무결성) · CMD-20261225-025 업적 다중 탭 저장 무결성 수정 로컬 완료 · 신규 업데이트 계획 초안

- 기준 라이브 **Beta 6.4.0 `f8c1fd3`** · 기준 `origin/main` `3e743f0` · 통합 기준 CMD-024 후보 `6a70804`(`653d233`→`6a70804` 차이는 docs 3파일뿐).
- **CMD-024 (완료·검수 합격)**: 커밋 A `7c48dd0` 미러 G1 발사음 278/278 정시·지연 202 제거 · B `09345b6` 기록·업적 원문 백업 무결성(41/41) · P3에서 업적 다중 탭 유실 `P1_DATA_INTEGRITY` 확정 → Beta 6.4.1 배포 보류. `docs/COMMON_SYSTEM_FIXES_CMD024_20261228.md`.
- **CMD-025 (로컬 완료·GPT 검수 대기)**: worktree `/workspace/BBS_achievement_integrity_cmd025` · 브랜치 `tmp/achievement-integrity-cmd025` · 커밋 A `da8dcfb`(업적 전용 Web Lock `clocktower.achievements.v1` 배타 락·최신 원문 재읽기→ID별 병합·`isBetterMetric` 유지·`firstUnlockedAt` 보존·보류 큐·`saveState(saved|pending|memory)`·3전투/타이틀 저장 상태 최소 UI) · B `67f86e7`(기록·업적 `isBackupSubsumedByCurrent` `deepContains` 보수화) · C `6feea75`(영구 회귀 `tests/achievementIntegrity.test.ts` 121건·하네스 `scripts/commonFixesCmd025*`·원자료 `docs/data/achievement-integrity-cmd025/`).
- **P0 재현**: Beta 6.4.0·CMD-024 양쪽 4페이지 실제 브라우저 — 서로 다른 업적 4개 동시 지급 10/10 유실 · 동일 지표 경쟁 3/10·4/10 유실 (`p0/ach-repro-before.json`).
- **P3 실제 독립 페이지 4개 (`browser/multitab.json` allPass)**: 서로 다른 업적 30/30 · 최고 지표 경쟁 30/30 · 복수·반복 혼합 20/20 · 최초 획득 시각 10/10 · 백업 vs 지급 20/20 · 백업 실패 복구 10/10(거짓 성공 안내 0) · 기록 병행 10/10 · 락 대기 중 탭 종료 5/5·새로고침 3/3(기존 데이터 손실 0) · 락 거부/타임아웃 무락 쓰기 0·복구 커밋 · Web Locks 미지원은 동기 폴백 계약만(동시 유지 [1,2,1,1,1] 실측·완전 안전 주장 안 함).
- **P2 실제 컴포넌트 UI (`browser/p2-ui.json` allPass)**: 결과 화면 `히든 업적 · 완벽한 톱니바퀴` + `업적 저장 대기 중`/`업적을 이 탭에만 보관 중` 구분·정상 커밋 후 해제·타이틀 복원·미획득 히든 업적 사전 노출 0·락 보류/거부/용량 실패에서 쓰기 0·DB 0·오류 0.
- **P5 게이트 (`p5/gate.json`)**: typecheck 0 · eslint 0 errors(기존 warning 1) · **26스위트 6,212건**(기존 25스위트 6,091 + 신규 121) · frame-pacer 64/64 · env-less build `index-CbRlQi0n.js` 283,513 B(+9,103 B·+3.32%) · 4보스 교차 PASS · G1 278/278 정시 · 기록 Web Locks 197건·유실 0 · 음원 5트랙 SHA 불변 · DB 0 · `src/game`·`public` 0줄 · Glitch/Root 0.
- **문서**: `docs/ACHIEVEMENT_INTEGRITY_CMD025_20261228.md` · 신규 업데이트 계획 초안 `docs/NEXT_UPDATE_PLAN_20261228.md`(① Beta 6.4.1 통합 배포 ② Web Locks 미지원 기록 안전성 타당성 ③ 4보스 난이도 후보 종합 비교 ④ 실기기·브라우저·장시간 생존 ⑤ Glitch v1 정합성 점검(로컬·미출시) ⑥ 사용자 플레이 피드백 최우선 ⑦ Root 설계 문서 한정).
- **다음**: GPT 기술 검수 → `CMD-026` Beta 6.4.1 통합 최종 검증·배포(롤백 기준 Beta 6.4.0 `f8c1fd3`, fast-forward push, 패치노트 5항 확정). push·배포 0.


## 2026-12-28 — CMD-20261225-025 GPT 기술 검수 합격·COMPLETED · Beta 6.4.1(PATCH) 조건부 승인 · NEXT_UPDATE_PLAN APPROVED · CMD-20261225-026 수령(기록만)

- 2026-12-28 11:4x KST GPT 답변(37s 처리): **CLOCK TOWER — CMD-20261225-025 기술 검수 합격 / `COMPLETED`** · 커밋 A `da8dcfb`·B `67f86e7`·C `6feea75`·D `5d4cf56` 합격 · 업적 다중 탭 저장 직렬화·저장 상태 UI·백업 가치 판정 보수화 채택 · **동기 백업 읽기 경로 최종 보완 필요**(잠재적 실행 순서: 탭 A 읽기→백업 판정 후 쓰기 사이 탭 B 상태 변경 — 실제 유실 확인된 신규 결함 아님, CMD-026 P0 배포 직전 필수 게이트) · Beta 6.4.1 조건부 승인 · 총 138라운드 인정 · 공식 테스트 기준선 **26스위트 6,212건** · 초기 JS +9,103 B(+3.32%) 수용.
- **패치노트 확정**: Beta 6.4.1(PATCH·`버그 수정`·`Wrench`·「전투 효과음 및 기록·업적 저장 안정성 개선」·기존 39 유지 총 40항목·확정 5항) — 구현 최종 배포 게이트 통과 후 반영.
- **NEXT_UPDATE_PLAN_20261228.md**: 차기 운영 계획서 채택 — 보완 5건(PATCH 정정·CMD-026 선행 게이트 추가·P2 범위 확대(기록+업적)·작성 담당자 피클 정정·기술/콘텐츠 완료 구분) 반영 후 **`APPROVED`**. 승인 로드맵 ① Beta 6.4.1 통합 배포(CMD-026) ② Web Locks 미지원 기록·업적 저장 안전성 조사(차기 우선) ③ 4보스 난이도·게임성 종합 비교 ④ 브라우저 호환성·모바일·장시간 ⑤ Glitch v1 정합성 점검(비교만) ⑥ 승찬님 피드백 최우선 ⑦ Root 설계 문서 한정.
- **추적 항목**: `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING`→`FIXED_LOCAL — RELEASE_PENDING`(Web Locks 지원 경로) · `ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` 신규 등록(5라운드 보존 `[1,2,1,1,1]`) · `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` 유지 · `MIRROR_G1_SFX_TIMING_CHECK_PENDING`→`FIXED_LOCAL — RELEASE_PENDING` · `RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING`(CMD-026 최종 경계 검증 대기).
- **다음 작업 `CMD-20261225-026` — Beta 6.4.1 통합 최종 검증·백업 경계 보완 및 자율 배포**(Tier 1 · 기준 라이브 Beta 6.4.0 `f8c1fd3` · 통합 후보 `5d4cf56`+검수 기록 HEAD · worktree `/workspace/BBS_beta_641_release_cmd026` · 브랜치 `tmp/beta-641-release-cmd026` · P0 배리어 기반 백업 동기 읽기 경로 경계 검증 → P1 통합 확인 → P2 릴리스 최종 검증 → P3 자율 배포(fast-forward·Actions success·Pages/Vercel) → P4 양쪽 라이브 스모크(업적 저장 상태·다중 탭·G1 SFX·패치노트 0→1→재열기 등) → 결과물 `docs/RELEASE_PREP_BETA_6_4_1_20261228.md`·`docs/data/beta-641/`). **이번 사이클은 검수 결과·CMD-026 지시 기록·보고만 — CMD-026 착수·push·배포 0.** 상세 `docs/ACHIEVEMENT_INTEGRITY_CMD025_20261228.md` §10 · `docs/GPT_TO_PICKLE.md` 하단.


## 2026-12-28 — Beta 6.4.1 릴리스 완료(CMD-20261225-026) · 4보스 완성도·후속 로드맵 실행 단계

- **릴리스**: Beta 6.4.1(`de66fec`) 라이브 — 미러 G1 SFX 정시 · 업적 다중 탭 저장 직렬화(Web Lock) · 백업 가치 판정 보수화 · **P0 읽기 경로 백업 락 보호** · 저장 상태/탭 종료 한계 안내. 게이트 17항 · 27스위트 6,253건 · G1 278/278 · Actions `52215706514` success · Pages/Vercel 라이브 41/41 + G1 프로브 allPass. 상세 `docs/RELEASE_PREP_BETA_6_4_1_20261228.md`.
- **추적 항목**: `ACHIEVEMENT_MULTITAB_CONCURRENCY_CHECK_PENDING` → 라이브 반영(Beta 6.4.1) · `MIRROR_G1_SFX_TIMING_CHECK_PENDING` → 라이브 반영(Beta 6.4.1) · `RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING` → P0 경계 검증·수정·라이브 검증 완료(GPT 최종 검수 대기) · `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` 차기 우선 작업 유지.
- **다음 실행 로드맵**: `docs/NEXT_UPDATE_PLAN_20261228.md`(APPROVED) 기준 ① Beta 6.4.1 통합 배포 **완료** ② Web Locks 미지원 기록·업적 저장 안전성 조사(차기 우선) ③ 기존 4보스 난이도·게임성 종합 비교(분석 우선) ④ 브라우저 호환성·모바일·장시간 안정성 ⑤ Glitch v1 정합성 점검(비교만) ⑥ 승찬님 직접 플레이 피드백 최우선 ⑦ Root 설계 문서 한정.
- **미검증 유지**: 사람 직접 플레이·청취·Android/iOS 실기기·Firefox/WebKit·하드웨어 GPU·물리 120/144Hz·10분 단일 자연 생존·혼합 버전 경합·Web Locks 미지원 동시 저장 완전 안전성.


## 2026-12-28 — CMD-20261225-028 Web Locks 미지원 환경 기록·업적 저장 안내 및 상태 표시 개선 로컬 후보 완료(Beta 6.4.2 로컬 후보 · GPT 검수 대기)

- 기준 라이브 **Beta 6.4.1 `de66fec`** · 기준 `origin/main` `7dc8b22`(fetch 첫 403→재시도 성공·변동 0) · worktree `/workspace/BBS_storage_notice_cmd028` · 브랜치 `tmp/storage-fallback-notice-cmd028` · 로컬 커밋 **`ca40ece`** · push/배포 0.
- **P0**: `lockEnvironment()` 902자 동일 복제 확인(`bestRecords.ts`·`achievements.ts`)→ 공용 `src/lib/storageLockEnvironment.ts` 단일화. 미지원=동기 폴백 / unclear·거부·타임아웃=fail-closed 유지. 동기 API 불변·판별 부작용 0. 기존 저장 상태·백업 안내 문구 목록 작성.
- **P1**: 정상 지원 기존 UI(경고 0) / **명확히 미지원은 다중 탭 감지 여부와 무관하게 한계 안내**(`StorageLimitNotice` — 타이틀 기록 영역 + 4보스 결과 화면, 연습·TEST 제외, 권장 문구 원문 그대로) / 락 거부·타임아웃·불명확 기존 안내 유지. 새 localStorage 키·별도 DB·사용자 추적·리스/heartbeat/담당 탭 선출 0·저장 경로 0줄.
- **P2**: 실브라우저 QA 12항목 **64/64 PASS** (`docs/data/storage-fallback-cmd028/p2-browser-qa.json`·`shots/` 26장) — 불필요 경고 0·미지원 단일/4페이지 안내·혼합 계약·락 거부/타임아웃 무락 쓰기 0·용량 부족 거짓 성공 0·손상/상위 스키마·복원/히든·4보스 결과/재도전/타이틀·320/390px·구독자/리스너/타이머 잔존 0.
- **P3**: typecheck 0 · `eslint src` 0 errors(기존 warning 1) · **28스위트 6,303건**(기존 27스위트 6,253 + 신규 50) · frame-pacer 64/64 · G1 278/278 · env-less build 288,947 B(+381 B·+0.132%) · 음원 SHA 불변 · DB 0 · Glitch 0.
- **추적**: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` → **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING`**(완화 조치, 저장 안전성 자체 해결 아님·`FIXED_LIVE` 금지) · `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 유지.
- 상세 `docs/STORAGE_FALLBACK_NOTICE_CMD028_20261228.md` · `docs/data/storage-fallback-cmd028/` · `docs/GPT_TO_PICKLE.md` 하단. **GPT 기술 검수·Beta 6.4.2 채택 판정 대기.**


## 2026-12-28 — CMD-20261225-028 GPT 기술 검수 합격 `COMPLETED` · Beta 6.4.2 릴리스 후보 채택 · `CMD-20261225-029` 확정(기록만 · 착수·push·배포 0)

- 원문 `docs/data/storage-fallback-cmd028/gpt_review_cmd028.txt`(ChatGPT 스레드 `6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 32s) · 상세는 `docs/GPT_TO_PICKLE.md` 하단 「GPT 검수 — CMD-20261225-028」.
- **판정**: CMD-028 기술 검수 합격·`COMPLETED` · **Beta 6.4.2 릴리스 후보 채택**(PATCH · 초기 JS +381 B·+0.132% · 공식 테스트 기준선 **28스위트 6,303건**) · 패치노트 4항 확정(「기록 및 업적 저장 안내 개선」) · 배포 전 추가 경계: 환경 판별 getter 예외 경계(CMD-029 P0).
- **추적**: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` → **`RISK_DISCLOSED_LOCAL — TECHNICAL_FIX_PENDING`**(Beta 6.4.2 배포·최종 검수 후 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`) · `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 유지.
- **다음 작업 `CMD-20261225-029`**: Beta 6.4.2 저장 안내 개선 최종 검증 및 자율 배포(worktree `/workspace/BBS_beta_642_release_cmd029` · 브랜치 `tmp/beta-642-release-cmd029` · 후보 `ca40ece`·`0811c04` · 롤백 Beta 6.4.1 `de66fec`/배포 직전 정상 main) · 이후 **`CMD-20261225-030`** 4보스 난이도·게임성 종합 비교 예정(분석·설계 전용). 이번 사이클 착수·push·배포 0.


## 2026-12-28 — Beta 6.4.2 릴리스 완료(CMD-20261225-029) · 저장 위험 안내 개선 라이브

- **릴리스**: Beta 6.4.2(`7198bc0`) 라이브 — Web Locks 미지원 환경 기록·업적 저장 한계 안내(타이틀 기록 영역 + 4보스 결과 동일 정책 · 정상 지원/불명확 환경 미표시) + CMD-029 P0 `storageLockEnvironment` getter 예외 경계(`561a6de`). 게이트 16항 · 29스위트 6,343건(기존 28스위트 6,303 + P0 40) · 저장 안내 QA 64/64 · G1 278/278 · Actions `52229613804` success · Pages/Vercel 라이브 53/53 ×양쪽. 상세 `docs/RELEASE_PREP_BETA_6_4_2_20261228.md`.
- **추적 상태**: `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` = **`RISK_DISCLOSED — TECHNICAL_FIX_PENDING` 확정**(2026-12-28 GPT CMD-029 최종 검수 합격 · 저장 안전성 자체의 해결 아님 · `FIXED_LIVE` 금지) · `MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 유지 · `FIXED_LIVE` 3건 유지.
- **다음 실행 로드맵**: `docs/NEXT_UPDATE_PLAN_20261228.md`(APPROVED) 기준 ① Beta 6.4.1 완료 ② Beta 6.4.2(저장 안내 안정성 PATCH) **배포 완료** ③ `CMD-20261225-030` 기존 4보스 난이도·게임성 종합 비교(분석·설계 전용) ④ 실기기·브라우저 호환성·장시간 검증 ⑤ Glitch v1 정합성 점검(로컬 한정) ⑥ 승찬님 직접 플레이 피드백 최우선 ⑦ Root 설계 문서 한정.
- **미검증 유지**: 사람 직접 플레이·청취·Android/iOS 실기기·Firefox/WebKit·하드웨어 GPU·물리 120/144Hz·10분 단일 자연 생존·혼합 버전 경합·Web Locks 미지원 동시 저장(완화 안내만 — 기술적 미해결).
- **GPT 최종 검수 합격(2026-12-28 14:3x KST · 41s · `docs/data/beta-642/release/gpt_review_cmd029.txt`)**: **`LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** — Beta 6.4.2 `7198bc0` 최종 합격 · P0 `561a6de` 승인 · 공식 기준선 **29스위트 6,343건 + frame-pacer 64/64** · 추적 `RECORDS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING`·`ACHIEVEMENTS_NO_WEBLOCKS_MULTITAB_FOLLOWUP_PENDING` = `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` 확정(기술적 미해결 유지 · `FIXED_LIVE` 금지) · **다음 작업 `CMD-20261225-030` 기존 4보스 난이도·게임성 종합 비교 확정**(`READY_FOR_NEXT_CYCLE` · 분석·설계 전용 · 배포 금지 · worktree `/workspace/BBS_boss_balance_review_cmd030` · 브랜치 `tmp/boss-balance-review-cmd030` · 이번 사이클 착수 안 함).


## 2026-12-28 — CMD-20261225-030 GPT 최종 검수 합격 `COMPLETED`(14/14) · BAL-01 채택 → `CMD-20261225-031` 확정(기록만 · 착수·push·배포 0)

- 원문 `docs/data/cross-boss-balance-cmd030/gpt_review_cmd030.txt`(ChatGPT 스레드 `6b1fcada-cb04-83e8-9c81-6d29bca0c854` · 2m 1s) · 상세는 `docs/GPT_TO_PICKLE.md` 하단 「GPT 검수 — CMD-20261225-030」 · 보고 전문 `docs/CROSS_BOSS_BALANCE_REVIEW_CMD030_20261228.md`(커밋 `0e96044` · worktree `/workspace/BBS_boss_balance_review_cmd030` · 브랜치 `tmp/boss-balance-review-cmd030` · 기준 라이브 Beta 6.4.2 `7198bc0` · 기준 main `152c6c6` · 게임 소스 0줄 · DB 0 · push/배포 0).
- **판정**: `CMD-20261225-030` **최종 검수 합격 `COMPLETED`** · `BALANCE_REVIEW_GATE: 14/14` · 64구간·10지표 정규화·현행 기어 A+C 반영 적절 · 보스별 고유 회피·설계 의도 구분 · 단독 공격 창과 전체 전투 난이도 구분 · BAL-01~09 우선순위·보류 적절 · 밸런스 개선 방향 근거로 승인(보스별 난이도 순위 확정 자료로는 사용 금지) · 자동 계측과 사람 체감 분리 유지.
- **정정 승인 3건(게임 결함 아님)**: 미러 hard-1 봇 평균 피해 0.67(5.33/60s) · 크로노 무한 고정 안전점 0 창 19/52 · 기어 폭주 비검격 위협 13.5%. 문서 보완(CMD-031 시 정리): 검격 표시 함수 `src/game/render.ts drawBlades()` / 판정 `BossBattle.tsx` · 19px 엄격 미만(19px는 판정 밖) · 보이드 폭주 1,494f 프레임 합산 표현 구분 · 미러 폭주 99.96% 정의 명시.
- **후보 최종 처분**: BAL-01 **채택·구현 검증**(B안 우선 — 기존 26px 중심 띠 + 양쪽 6px 위험 여유 표시, `l.width` 변경 금지·렌더링 전용 표시 폭 분리 · A안 대안 · C안 미채택 · 판정 0줄) · BAL-02/03/04 **체감 대기** · BAL-05 **후보 보존** · BAL-06 **가독성 후보**(BAL-01 후 독립 CMD 검토) · BAL-07 **현행 유지 확정**(미러 추가 상향·패턴 재설계 미승인 · 체크리스트 6항 승인 · `MIRROR_BALANCE: FROZEN_PENDING_USER_FEEDBACK`) · BAL-08 **장기 후보** · BAL-09 **콘텐츠 후보**.
- **다음 작업 `CMD-20261225-031`**: 크로노 검격 위험 범위 시각화 및 판정 정합성 개선 — 로컬 구현 승인 · 배포 미승인 · BAL-01 단독 · 기준 Beta 6.4.2 `7198bc0` · 기준 main `152c6c6`(착수 시 최신 정상 main 재확인) · worktree `/workspace/BBS_chrono_blade_visibility_cmd031` · 브랜치 `tmp/chrono-blade-visibility-cmd031` · 출시 후보 **Beta 6.4.3 (PATCH)** · 문서 `docs/CHRONO_BLADE_VISIBILITY_CMD031_20261228.md`·`docs/data/chrono-blade-visibility-cmd031/` · P0~P3(합격 기준 15항) · 실제 버전 표기·패치노트는 CMD-031 검수 후 별도 릴리스. **이번 사이클은 기록·보고만 — 착수·push·배포 0.**
- **후속 순서**: ① CMD-030 완료 ② CMD-031 ③ Beta 6.4.3 최종 검증·출시(CMD-031 합격 시) ④ 브라우저·모바일·장시간 안정성 확대 ⑤ 기어 회전기어 가독성 재검토(판정·난이도 변경 없음) ⑥ Glitch 기존 후보 정합성 검토(로컬 한정) ⑦ 사용자 피드백 기반 밸런스·후속 콘텐츠. Glitch·Root 신규 개발 미승인 유지.
- **추적**: BAL-01 `LOCAL_FIX_APPROVED` · `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING`·`VOID_STAGE3_DIFFICULTY_FOLLOWUP_PENDING`·`VOID_ENDLESS_LATE_CYCLE_FOLLOWUP_PENDING`·`VOID_ORBIT_CORE_EXPIRY_FOLLOWUP_PENDING`·`MIRROR_DIFFICULTY_FOLLOWUP_PENDING`·`MIRROR_C1_LATE_WINDOW_REACH_FOLLOWUP_PENDING`·`LONG_RUN_NATURAL_SURVIVAL_PENDING`·`VISUAL_FLICKER_FOLLOWUP_PENDING` 유지 · `RISK_DISCLOSED — TECHNICAL_FIX_PENDING`·`MIXED_VERSION_STORAGE_CONCURRENCY_FOLLOWUP_PENDING` 유지.

## 2026-12-28 — CMD-20261225-031 완료 · GPT 기술 검수 합격 `COMPLETED`(15/15) · 후보 B 채택 · Beta 6.4.3 릴리스 후보 승인 → `CMD-20261225-032` 확정 (기록만 · 착수·push·배포 0)

- **작업**: 크로노 검격 위험 범위 시각화 및 판정 정합성 개선(BAL-01 단독 · 로컬 Beta 6.4.3 후보 · worktree `/workspace/BBS_chrono_blade_visibility_cmd031` · 브랜치 `tmp/chrono-blade-visibility-cmd031` · 기준 라이브 Beta 6.4.2 `7198bc0` · origin/main `152c6c6`(git fetch 변동 0) · 로컬 커밋 `143b43f`(CMD-030 문서 보완 4건)·`f620db8`(하네스)·`ef22345`(후보 A 비교안 보존)·`5854e09`(후보 B 채택·영구 회귀 277건)·`c444ef5`(문서·원자료) · `src/game/render.ts drawBlades()` 경고 분기만 `+36 −1`줄 · `BossBattle.tsx`·`bullets.ts`·`types.ts`·`public/` 0줄 · `l.width` 26 유지 · 충돌 판정 0줄 · 버전/패치노트 0 · DB 0 · 음원 5트랙 SHA 불변 · Glitch/Root 0 · push/배포 0).
- **P0**: 4방향(h·v·d1·d2) 표시 반폭 13px(26px) vs 판정 반폭 19px(38px, `BossBattle.tsx stepBlades` `half = l.width/2+6` · 엄격 미만 `<`) · 실제 BossBattle 피해 검증 12.99/13/13.01/18.99px = 피격(hp 5→3·피해 2), 19/19.01px = 판정 밖(hp 5 유지 · d2는 19 이상 최소 표현값 19.000000000000032로 판정 밖 확인) · 발사 1f(onStrike 1회) · 잔광 14f(timer 0..−13) · −14부터 미표시 · 무적 피해 0 · 히트스톱 5f 정지 후 발사 · CMD-030 문서 보완 4건 정리(drawBlades·BossBattle 역할 · 엄격 미만 · 보이드 폭주 설계 1,494f vs 관측 표본 1,494(예열 119+본편 1,374+tick 0·히트스톱 시 1,501) · 미러 99.96%=1,440f 창 누적 100−fixedSafe 0.04%·순간 최대 아님).
- **P1**: 후보 A(전체 26→38px 렌더링만) / 후보 B(기존 26px 중심 띠 유지 + 양쪽 6px 저강도 여유 띠 alpha 0.18 + ±19px 경계선 1px alpha 0.6 `#fde68a`) 동일 tick 비교 → **B안 자가 추천·채택**(중심 띠 기준선 픽셀 동일 · stability 14f 변동 0 · A는 면적·중량 증가). C안 미실시.
- **P2/P3**: 19시나리오 **79캡처**(4난이도·불능 폭주·무한 초/후기 13사이클 30,127 tick·검격 연습·4방향·4선 중첩·가장자리·연출 ON/OFF·PC 1280×800·모바일 320×568/390×844 뷰 스크린숏·피격/무적/흔들림/히트스톱·stability·perf·다른 3보스) — 게임 상태 JSON 79/79 일치 · digest 19/19 일치 · 경고 표시 영역(±19px+AA 2px) 밖 픽셀 변화 0 · 발사/잔광 diff 0 · 다른 3보스 픽셀 diff 0 · 모바일 넘침 0. 합격 기준 15항 충족: **30스위트 6,620건**(기존 29스위트 6,343 + 신규 `tests/chronoBladeVisibilityCmd031.test.ts` 277) · frame-pacer 64/64 · typecheck 0 · `eslint src` 0 errors(기존 warning 1) · 전체 eslint 120 problems(기준선 동일) · env-less build `index-CUeTyVM7.js` 288,995 B / `BossBattle-CPbzVbCi.js` 35,766 B · 음원 5트랙 SHA 불변 · DB 0 · push/배포 0.
- **P4 산출물**: `docs/CHRONO_BLADE_VISIBILITY_CMD031_20261228.md` · `docs/data/chrono-blade-visibility-cmd031/{p0,capture/{baseline,a,b},compare,ab,gate.json}` · 스크립트 4개 · 회귀 277건 · A/B 분리 커밋 보존 · 롤백 일반 revert.
- **GPT 검수(2026-12-28 16:0x KST · 26s · 원문 `docs/data/chrono-blade-visibility-cmd031/gpt_review_cmd031.txt`)**: **기술 검수 합격 `COMPLETED`** · `REPORTED_QA_GATE: 15/15` · P0~P4 전 항목 PASS · CMD-030 문서 보완 4건 전부 인정 · 후보 B 최종 채택(중심 띠 26px·alpha 0.5 / 여유 띠 6px·alpha 0.18 / 경계선 ±19px·1px·`#fde68a` / 판정 폭 38px 변경 없음 · 경계선 1px·AA 시각적 끝 오차는 시각 안내 허용 오차 · A는 비교 이력 보존·C 미채택) · **Beta 6.4.3 릴리스 후보 채택(`RELEASE_CANDIDATE_ACCEPTED`)** · 패치노트 4항 확정(「크로노 검격 위험 범위 표시 개선」·`시인성 개선`·`YYYY.MM.DD HH:MM KST`·기존 41항목 보존 총 42항목·과장 표현 금지) · **CMD-032 배포 직전 P0 게이트 3항**(실제 rAF 모바일 CPU 4×·6× 성능 / 복수 경고 띠 중첩·생성·소멸 가독성 / 최종 후보·롤백 검증 — A 잔존 여부).
- **다음 작업 `CMD-20261225-032` — Beta 6.4.3 크로노 검격 위험 범위 표시 개선 최종 검증 및 자율 배포**(릴리스 후보 승인 · 게이트 충족 후 자율 배포 · 기준 라이브 Beta 6.4.2 `7198bc0` · 기준 main `152c6c6` 또는 착수 시 최신 정상 main · 채택 후보 B `5854e09` · 문서 후보 `c444ef5` · worktree `/workspace/BBS_beta_643_release_cmd032` · 브랜치 `tmp/beta-643-release-cmd032` · 롤백 기준 Beta 6.4.2 `7198bc0`/배포 직전 정상 main · **B만 revert 시 A(`ef22345`) 재적용 위험 — B·A 역순 revert 또는 기준선 `render.ts` 독립 롤백 커밋** · P0~P5 · **이번 사이클은 기록·보고만 — 착수·push·배포 0**).
- **추적**: `CMD-031` `COMPLETED` · 후보 B `5854e09` `ACCEPTED` · `BAL-01 크로노 검격 표시 개선` **`VERIFIED_LOCAL — RELEASE_PENDING`** · `Beta 6.4.3` **`RELEASE_CANDIDATE_ACCEPTED`** · BAL-02~05 보류 유지 · BAL-06 회전기어 판독성 후보 유지 · 미러 추가 난이도 조정 사용자 체감 대기 · `LONG_RUN_NATURAL_SURVIVAL_PENDING`·`VISUAL_FLICKER_FOLLOWUP_PENDING` 유지 · Web Locks 미지원 다중 탭 경합 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` 유지 · Glitch 신규 구현·Root 제작 미승인.
- **최종 코드**: `CMD-20261225-031: COMPLETED / TECHNICAL_REVIEW: PASS / REPORTED_QA_GATE: 15/15 / CANDIDATE_A: NOT_SELECTED / CANDIDATE_B: ACCEPTED / RELEASE_VERSION: Beta 6.4.3 / PATCH_NOTES: APPROVED (4 ITEMS) / NEXT_CMD: CMD-20261225-032 / AUTONOMOUS_DEPLOYMENT: ALLOWED_AFTER_GATE_PASS / CURRENT_LIVE: Beta 6.4.2 (7198bc0) / CURRENT_CYCLE: RECORD_AND_REPORT_ONLY`.

## 2026-12-28 — Beta 6.4.3 릴리스 완료(CMD-20261225-032): 크로노 검격 위험 범위 표시 개선 라이브

- **릴리스**: Beta 6.4.3(`c8e4cc4`) 라이브 — 크로노 검격 경고선에 26px 중심 띠 유지 + ±6px 저강도 여유 띠 + ±19px 경계선(렌더링 전용 · `l.width` 26·충돌 판정 0줄 · 피해량·타이밍·난이도·다른 3보스·저장·음원 0줄). 후보 B 독립 커밋 `fb214bf` · 문서 `074523f` · 릴리스 `c8e4cc4` · 기준 라이브 Beta 6.4.2 `7198bc0` · 배포 직전 main `152c6c6`.
- **P0**: 실제 rAF 성능(Desktop 1280×800/모바일 390×844 CPU 4×/저사양 320×568 CPU 6× × 연습 기본형·강화형·불능 폭주 검격 밀집 × 5회 중앙값) FPS −2.45%~+1.97%·p95 악화 0·50ms 초과 0(lowend practice-basic −2.45%는 반복 재측정 +1.23% 변동 확인) · 시각 경계 19시나리오 79캡처 상태 79/79·digest 19/19·마스크 밖 0·다른 3보스 0·stability 14f 고정·모바일 320/390 넘침 0 · 롤백 단일 `fb214bf` revert 시 `render.ts` 바이트 동일(26px 복귀).
- **P2**: typecheck 0 · eslint src 0 errors(기존 warning 1) · **30스위트 6,620건**(6,343+277) · frame-pacer 64/64 · G1 278/278 · 저장 안내 QA 64/64 · UI 조건 10/10 · build `index-K6FjVhk-.js` 288,995 B(±0 B) · 음원 5트랙 SHA 불변 · DB 0 · Glitch 0.
- **P3/P4**: `152c6c6..c8e4cc4` 일반 ff push 16:47:10–16:47:12 KST · Actions `52250770064` success 16:48:07 KST · Pages/Vercel 라이브 스모크 **59/59 ×양쪽**(기존 53 + 검격 표시 6종) · DB 쓰기 0 · 스크린숏 14장 · `docs/RELEASE_PREP_BETA_6_4_3_20261228.md` · `docs/data/beta-643/`.
- **추적**: `BAL-01 크로노 검격 표시 개선` `VERIFIED_LOCAL — RELEASE_PENDING` → Beta 6.4.3 라이브 반영 완료(GPT 최종 검수 대기 · 배포 후 GPT 최종 검수 합격까지 `FIXED_LIVE` 표기 금지) · 미러·보이드·기어 후보 보류 유지 · `LONG_RUN_NATURAL_SURVIVAL_PENDING`·`VISUAL_FLICKER_FOLLOWUP_PENDING` 유지 · Web Locks 미지원 다중 탭 경합 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` 유지 · Glitch 신규·Root 제작 미승인.
- **다음**: GPT 최종 배포 검수(`LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`COMPLETED`) 및 다음 CMD — 차기 순서 ④ P4 브라우저·모바일·장시간 안정성 확대 ⑤ BAL-06 회전기어 판독성 검토 ⑥ Glitch 기존 후보 정합성 점검(로컬) ⑦ 사용자 직접 플레이 피드백(최우선) ⑧ Root 구상(보류).

## 2026-12-28 — CMD-20261225-032 GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` · `BAL-01` `FIXED_LIVE` · 다음 `CMD-20261225-033` 확정(기록만 · 착수·push·배포 0)

- **GPT 최종 검수(17:16 KST · 35s · 원문 `docs/data/beta-643/release/gpt_review_cmd032.txt` · `docs/GPT_TO_PICKLE.md` 하단)**: **최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** — Beta 6.4.3 `c8e4cc4` · 채택 코드 `fb214bf` · P0~P5 전 항목 PASS · 최종 배포 게이트 **16/16** · 6,620건 · Pages 59/59 · Vercel 59/59 · 79/79 · 충돌 판정 0줄 · `ROLLBACK_REQUIRED: NO` · **`BAL-01: FIXED_LIVE`**(검격 위험 범위 시각화 개선의 라이브 정상 반영 의미로 한정 — 전체 크로노 난이도·사람 시각 안전성 검증 완료 아님) · 자율 배포 절차는 승찬님 `#8171`·`#8182`·`#8202`·`#8238` 운영 지침에 부합.
- **P0 검수**: P0-A 실제 rAF 성능 지정 5% 회귀 기준 충족(저사양 기본형 1차 −2.45%·재측정 +1.23% 차이는 환경 변동 가능성 · +1.23%를 성능 향상 증거로 해석하지 않음 · Canvas 호출 +1.3~1.9% 예상 비용 수용 · 추가 렌더링 최적화 없이 현행 유지) · P0-B 상태 79/79·digest 19/19·±19px+AA 마스크 밖 0·다른 3보스 0·stability 14f·발사 1f·잔광 14f·피해량 2·무적·히트스톱 유지 · P0-C 독립 B 커밋 revert로 코드 복원 확인.
- **문서 보완(릴리스 결함 아님)**: 라이브 실측 `R+148` 등은 **적색 채널 변화량**(전체 휘도·광과민 안전성 지표 혼용 금지) · 롤백 구분 **검격 표시 코드만=`fb214bf` revert** / **Beta 6.4.2 전체 복원=`c8e4cc4`→`fb214bf` 역순 revert**(역사 문서·검증 증거·사용자 저장 데이터 보존 · 현재 롤백 불필요) · P0-C `release worktree HEAD`는 **버전 커밋 적용 전 후보 HEAD** 기준 명시 · Vercel env-less 예상 DB 거부 5건(`expectedEnvlessDbErrors: 5`) 결함 아님 · `BAL-01 FIXED_LIVE` 한정 의미.
- **다음 작업 `CMD-20261225-033` — 4보스 브라우저 호환성·모바일 환경·장시간 안정성 확대 QA**(로컬 QA 승인 · 제품 코드 변경 금지 · 배포 금지 · 기준 라이브 Beta 6.4.3 · 기준 코드 `c8e4cc4` · 기준 main 착수 시 최신 정상 main 확인 · worktree `/workspace/BBS_cross_platform_qa_cmd033` · 브랜치 `tmp/cross-platform-qa-cmd033` · 작업 유형 분석·계측·자동 QA · 버전 변경 없음 · **이번 사이클 기록·보고만 — 착수 안 함**): **P0** 실행 환경 조사(Chromium·Firefox·WebKit·Android Chrome·iOS Safari·하드웨어 GPU·120/144Hz — 실행 가능한 경우만 실제 엔진 검증 · 불가 시 `ENVIRONMENT_UNAVAILABLE`/`NOT_TESTED` · UA 변경 대체 금지) · **P1** 브라우저 엔진별 필수 호환성 15항(초기 실행·코드 스플리팅·패치노트·보스 초상화·전투·크로노 검격·기어 캐시·보이드 압축·미러·오디오·입력·일시정지·저장·Web Locks·자원 정리 — 엔진 간 PNG 바이트 일치 요구 금지) · **P2** 모바일·태블릿 6종 뷰포트(320×568·360×640·390×844·430×932·768×1024·1024×768 — 전부 모바일 모사 · 실기기 대체 아님 · 조이스틱·터치·회전·일시정지·안내·경계 공간·넘침·접근성·가림) · **P3** 장시간 안정성 3분리(A 실제 rAF 10분 이상 연속 세션 · B 단일 자연 자동 생존 최대 5시드 — 무적·회복·피해 무효화·공격 삭제·판 합산 금지 · **10분 달성은 CMD-033 전체 필수 합격 조건 아님** · C 가상 rAF 후기 구조 검증 — B와 별도 표) · **P4** Web Locks·저장 안전성 교차 확인(지원·미지원·거부·타임아웃·불명확 getter 예외 fail-closed·손상 백업·상위 스키마 — 저장 구조 변경 범위 제외) · **P5** 합격 기준 15항(공식 **30스위트 6,620건** 유지 · frame-pacer 64/64 · typecheck·eslint src·build · 음원 5트랙 SHA-256 불변 · 제품 코드·버전·저장 정책 변경 0 · 운영 DB·push·배포 0 · 억지 PASS 금지 · 결함 임의 수정 금지) · 산출물 `docs/CROSS_PLATFORM_LONG_RUN_QA_CMD033_20261228.md` · `docs/data/cross-platform-qa-cmd033/{environment,browser,mobile,long-run,storage,summary.json}`.
- **추적 확정**: `BAL-01 크로노 검격 위험 범위 표시` **`FIXED_LIVE`** · `LONG_RUN_NATURAL_SURVIVAL_PENDING`·`VISUAL_FLICKER_FOLLOWUP_PENDING` 유지 · Firefox/WebKit·실기기 검증 미검증 유지 · BAL-02~05 사용자 체감 대기 · BAL-06 후보 보존 · `MIRROR_DIFFICULTY_FOLLOWUP_PENDING` 유지(현행 밸런스 동결) · Web Locks 미지원 기록·업적 경합 `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 혼합 버전 저장 경합 유지 · Glitch 신규 개발·출시 미승인 · Root 실제 제작 미승인.
- **후속 순서**: CMD-030 완료 → CMD-031·032 완료(Beta 6.4.3 최종 검수 합격) → **CMD-033 브라우저·모바일·장시간 안정성 확대 QA(다음 작업)** → 확대 QA 발견 결함 처리 → BAL-06 기어 회전기어 판독성 → Glitch 기존 후보 정합성 점검(로컬) → 사용자 피드백·후속 콘텐츠.
- **최종 코드**: `CMD-20261225-032: COMPLETED / LIVE_VERSION: Beta 6.4.3 / RELEASE_COMMIT: c8e4cc4 / ACCEPTED_CODE: fb214bf / FINAL_TECHNICAL_REVIEW: PASS / LIVE_VERIFIED: TRUE / RELEASE_ACCEPTED: TRUE / LIVE_QA_PAGES: 59/59 / LIVE_QA_VERCEL: 59/59 / ROLLBACK_REQUIRED: NO / BAL-01: FIXED_LIVE / NEXT_CMD: CMD-20261225-033 / NEXT_TASK: CROSS_PLATFORM_LONG_RUN_QA / PRODUCT_CODE_CHANGE: NOT_AUTHORIZED / DEPLOYMENT: NOT_AUTHORIZED / CURRENT_CYCLE: RECORD_AND_REPORT_ONLY`.

## 2026-12-29 — Beta 6.4.4 릴리스 완료(CMD-20261225-041): 반격 UI 렌더링 안정성 개선 라이브

- **릴리스**: Beta 6.4.4(`5b5ce6a`) 라이브 — 화면 흔들림으로 반격 안내 문구 스프라이트 캐시의 실패 키가 등록되던 문제를 `identity / transformed / unavailable` 3상태로 구분해 수정(`src/game/counterTextSpriteCache.ts` 1파일 +61/−31 · `transformed`는 현재 프레임만 벡터 폴백·실패 키 미등록 · 기존 캐시 항목 보존·복귀 후 재사용 · `transientFallbacks` 통계 · 판정·타이밍·난이도·다른 3보스·저장·음원 0줄). 커밋 `789d57e`(후보 A `f4133f2` 독립 cherry-pick)·`7980fd2`(회귀 40건·하네스 `e8817b9`)·`5b5ce6a`(릴리스: 타이틀 `Beta 6.4.4`·패치노트 4항·`안정성`·`ShieldCheck`·`2026.12.29 09:42 KST`·총 43항목). CMD-040 보고·검수 문서 보존.
- **P0**: 정상 경로 F_normal vs A_normal 3환경×5장면×5회 교대 FPS **−0.83%~+2.56%**(<5%)·p95 동일·>50ms 증가 0·steps/s 동일·A_normal 지속 폴백 0 · A_recovered 첫 복구 90회 >33ms 0·>50ms 0(최대 17.3ms) · F/A 경계 비교 7/7 동일(실패 키 재시도·상한 32·적중 중 getTransform 예외 보존·drawImage 예외 계수·실패 키 흔들림 보존) · 기존 기준선 경계 1건(B4a 미저장 과대 스프라이트 drawImage 예외 시 bytes 음수 · F·A 동일 · 별도 보고·미수정) · 제품 코드 단독 revert 바이트 동일(`3080f439…`)·3커밋 역순 revert 시 `2950c36`과 0줄 차이.
- **P2**: typecheck 0 · eslint src 0 errors(기존 warning 1) · 전체 120 problems 동일 · **31스위트 6,660건**(6,620+40) · frame-pacer 64/64 · 경계 36/36 · 캐시 19/19 · 호출자 5/5 · 상태 digest 19/19·218/218 · 기어 12/12 · 래스터 19/19 · G1 278/278 · 저장 안내 64/64 · build `index-DB5VdAhq.js` 288,995 B(±0 B)·`PatchNotesModal-Bcm6kojx.js` 50,225 B(+586 B) · 음원 5트랙 SHA 불변 · DB 0 · Glitch 0.
- **P3/P4**: `2950c36..5b5ce6a` 일반 ff push 09:42:58–09:43:00 KST · Actions `52419151057` success 09:43:47 KST · Pages `index-CMPwZdDt.js` 413,524 B / Vercel `index-DB5VdAhq.js` 288,995 B(로컬 빌드와 SHA 동일) · 양쪽 라이브 스모크 **67/67 ×양쪽**(기존 59 + 라벨 캐시 8종) · DB 쓰기 0 · 스크린숏 18장 · `docs/RELEASE_PREP_BETA_6_4_4_20261229.md` · `docs/data/beta-644/`.
- **추적**: `COUNTER_UI_TRANSIENT_TRANSFORM_CACHE_FOLLOWUP_PENDING` 로컬 수정·라이브 배포 완료(GPT 최종 검수 대기 · 합격 전 `FIXED_LIVE` 표기 금지) · 기존 추적 항목 유지(LONG_RUN_POST_GC_HEAP_GROWTH_FOLLOWUP_PENDING 조사 대기 · LONG_RUN_NATURAL_SURVIVAL_PENDING 미달성 · VISUAL_FLICKER_FOLLOWUP_PENDING · BAL-06 DEFERRED · Web Locks 미지원 RISK_DISCLOSED) · Glitch·Root 미승인 유지.
- **다음**: GPT 최종 배포 검수 및 다음 CMD(`CMD-042` 예정 — GC 이후 heap 증가 원인 분리, 기어 나이트 우선).


### 2026-12-29 CMD-041 GPT 최종 검수 확정
- **Beta 6.4.4 라이브 확정**: `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` · 릴리스 커밋 `5b5ce6a` · 최종 배포 게이트 20/20 · 6,660/6,660 · Pages 67/67 · Vercel 67/67 · Actions `52419151057` success · 롤백 필요 NO(`git revert --no-commit 5b5ce6a 7980fd2 789d57e`).
- **추적**: `COUNTER_UI_TRANSIENT_TRANSFORM_CACHE_FOLLOWUP_PENDING` → `FIXED_LIVE` · 신규 `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING`(`CONFIRMED_BASELINE_EDGE · LOW · FIX_REQUIRED YES · RELEASE_BLOCKER NO` — B4a 기존 캐시 바이트 계수, `stats.bytes`는 상한·LRU 판단에도 사용) · 나머지 유지.
- **다음 작업**: `CMD-20261225-042` GC 후 heap 증가 원인 분리 및 장시간 자원 안정성 검증(`READY_FOR_NEXT_CYCLE` · 로컬 QA 전용 · 기어 나이트 우선 · 기록·보고만).

## 2026-12-29 — Beta 6.4.5 릴리스 완료(CMD-20261225-044): 반격 UI 캐시 관리 안정성 개선 라이브

- **릴리스**: Beta 6.4.5(`44132bb`) 라이브 — 캐시에 저장하지 않은 이미지의 그리기 실패가 기존 캐시 바이트 계수를 음수로 만들어 상한 검사를 무력화하던 B4a(기존 기준선 경계)를 `removeStoredEntry()` 로 구조적으로 수정(`src/game/counterTextSpriteCache.ts` 1파일 +12/−11 · `store()` 퇴출·`drawImage` 예외 catch·`setMaxEntries`·`setMaxBytes` 4곳에서 실제 저장 항목 제거 시에만 차감 · `Math.max(0, bytes)` 미사용 · 상한 8개·512 KiB·실패 키 32·일시적 변환·항목 보존 계약 불변 · 전투 로직·판정·음원·저장 0줄). 커밋 `7429c6a`(제품 `dd526b7` 독립 cherry-pick)·`e328789`(회귀 34건·체인 `e1daf7f`)·`b62068b`·`351fa81`(CMD-043 문서·원자료 보존)·`44132bb`(릴리스: 타이틀 `Beta 6.4.5`·패치노트 4항·`안정성`·`ShieldCheck`·`2026.12.29 12:17 KST`·총 44항목).
- **P0**: B4a R1 −16,192→0 B·R2 보존·R5 상한 위반→준수·경계 6항 pre==post·34/34·혼합 20,000회 음수 0·불일치 0(수정 전 4,416·5,906)·주입 3,145 = 3,089(733+2,356)+56 · 정상 경로 3환경 5~6회 교대 FPS 최대 −0.42%(<5%)·>50ms 0·지속 폴백 0·첫 복구 32표본 >33ms 0(최대 13.5ms, Lowend chrono 우선) · 제품 단독 revert 바이트 동일·전체 revert 0줄.
- **P2**: typecheck 0 · eslint src 0 errors(기존 warning 1·신규 0) · **32스위트 6,694건** · frame-pacer 64/64 · 경계 36/36 · 캐시 19/19 · 호출자 5/5 · CMD-040 40/40 · 고립 63/63 · 실제 219/219(digest 19/19·PNG 123/123 diff 0) · 기어 12/12 · 래스터 19/19 · G1 SFX 278/278 · 저장 안내 64/64 · build `index-CdMpLPqR.js` 288,995 B(±0) · 음원 SHA 불변 · Glitch/Root 0 · DB 0.
- **P3/P4**: `96f96d6..44132bb` 일반 ff push 12:21:16–12:21:19 KST · Actions `52440265034` success 12:22:12 KST · Pages `index-C6s_3Dhl.js` 413,524 B / Vercel `index-CdMpLPqR.js` 288,995 B(로컬 빌드와 SHA 동일) · 양쪽 라이브 스모크 **72/72 ×양쪽**(기존 67 + B4a 5항 · DB 쓰기 0 · 오류 0 · 스크린숏 19장 ×양쪽).
- **추적**: `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING` 로컬 수정(`FIXED_LOCAL — RELEASE_PENDING`)·라이브 배포 완료 → **GPT 최종 배포 검수 합격 `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` → `FIXED_LIVE`** (2026-12-29 KST · 원문 `docs/data/beta-645/release/gpt_review_cmd044.txt`) · 기존 추적 항목 유지(`COUNTER_UI_TRANSIENT_TRANSFORM_CACHE` FIXED_LIVE · `ANALYZED_BOUNDED_WARMUP` · QA_ONLY FOLLOWUP · `INCOMPLETE_ENVIRONMENT_LIMIT` · `PENDING` · Web Locks `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 미러 `FROZEN_PENDING_USER_FEEDBACK`).
- **다음**: GPT 최종 배포 검수 및 다음 CMD(`CMD-045` 예정 — QA 하네스 계측 정확성 개선, QA 전용).

### 2026-12-29 CMD-044 GPT 최종 검수 확정 (`docs/data/beta-645/release/gpt_review_cmd044.txt`)

- **판정**: **최종 배포 검수 합격** — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` · 최종 배포 게이트 20/20 · 공식 자동 테스트 6,694/6,694 · Pages 72/72 · Vercel 72/72(합계 144/144) · 롤백 필요 NO · 문서 커밋 `6aa267d` push 후 Actions run `52442376327` success(12:38:10 KST).
- **P0 수용**: P0-A R1~R6·34/34·혼합 20,000회 음수 0·불일치 0·주입 56회 분류(3,145 = 3,089 + 56) 원자료 일치(CMD-043 보완 해결) · P0-B 최대 FPS 하락 0.42%·p95 16.8ms·33ms 초과 11→7·50ms 초과 2→0·지속 폴백 0·복구 32표본 최대 13.5ms PASS(Lowend 크로노 p99 25.1→33.3 단일 프레임은 기록 유지) · P0-C 제품 단독 revert 바이트 동일·전체 revert 0줄, 현재 롤백 불필요.
- **추적**: `COUNTER_UI_CACHE_BYTE_ACCOUNTING_FOLLOWUP_PENDING` **`FIXED_LIVE`**(RELEASE Beta 6.4.5 `44132bb` · PRODUCT `7429c6a` · CMD-20261225-044 · LIVE_QA 144/144) · 신규 `COUNTER_CACHE_TEST_UNUSED_CONST_FOLLOWUP_PENDING`(`TYPE: QA_MAINTENANCE · PRIORITY: LOW · RELEASE_BLOCKER: NO` — 전체 ESLint 121건 중 신규 테스트 미사용 상수 `OVERSIZED_BYTES` 1건, CMD-045 P5에서 선언만 제거) · 나머지 추적 유지(BAL-06 현행 F · Web Locks `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 미러 `FROZEN_PENDING_USER_FEEDBACK` · Glitch/Root 보류).
- **다음 작업 `CMD-20261225-045` — 장시간 QA 하네스 계측 메모리 및 통계 정확성 개선**(`READY_FOR_NEXT_CYCLE` · `QA_ONLY` · 기준 라이브 Beta 6.4.5 `44132bb` · worktree `/workspace/BBS_long_run_qa_instrumentation_cmd045` · 브랜치 `tmp/long-run-qa-instrumentation-cmd045` · 제품 코드 변경·버전·push·배포 금지 · 합격 기준 18항 · P0 하네스 계약 조사 · P1 온라인 누적 통계+고정 크기 링 버퍼(전체/최근 구간 p95/p99 분리) · P2 `instanceRef` WeakRef·해제 · P3 결정론적 통계 검증 · P4 실제 브라우저 A/B/C 비교(기어 우선·약 235초) · P5 `OVERSIZED_BYTES` 선언 제거(34/34·6,694건 유지·ESLint 121→120) · P6 18항 · P7 산출물 4커밋, Beta 6.4.6 표기·패치노트 미작성). **이번 사이클은 기록·보고만(미착수).**
- **로드맵 메모**: CMD-045와 잔여 QA 정리 이후에는 작은 성능 개선 반복보다 실제 게임성·콘텐츠 완성도 개선 중심으로 전환 권고 · 승찬님 직접 플레이 피드백 최우선 · 미검증(사람 플레이·청취·실기기·HW GPU·120/144Hz·Firefox/WebKit·600초 연속·10분 자연 생존) 유지.

## 2026-12-29 — Beta 6.4.6 릴리스 완료(CMD-20261225-049): 패턴 연습 화면 및 이용 편의성 개선 라이브

- **릴리스**: Beta 6.4.6(`b845b5e`) 라이브 — CMD-048 채택 후보(PC-05 모바일 연습 선택 화면·PC-01 16개 회피 안내·PC-06 강화형 실제 차이 안내 문구만·PC-02 연습 상태 바·PC-08 크로노 `연습 시작` 통일) + **P0 문구 보완**(기어 강화형 투척 정정·보이드 공통 강화 설정/패턴별 실제 효과 구분) + **DEF-01 미러 선택값 경합 수정**(단일 선택 상태 `nextMirrorPracticeSelection`·`aria-pressed` 단일 출처 `mirrorPracticeOptionPressed`·방어적 우선순위 보존). 커밋 `7561779`·`c25ba07`·`8e2f915`·`2617d43`·`0296b2b`·`8067ead`·`b8af758`(CMD-048 cherry-pick diff 0) · `2af30a0` · `d61ba4b` · `373ffd8`(회귀 8,219건) · **`b845b5e`**(릴리스: 타이틀 `Beta 6.4.6`·패치노트 5항·`편의성 개선`·`Sparkles`·`2026.12.29 15:48 KST`·총 45항목). 공격·판정·난이도·음원·저장 0줄.
- **P0/P1**: DEF-01 브라우저 QA 612/0(전이 쌍 169·트리플 60·4보스 시작 헤더 8·320/390/768 레이아웃) · 초기 로딩 5환경 5회 교대 — JS +11,489 B(+3.98%), 타이틀 Δ desktop +0.7%·mobile −2.0%·lowend −11.7%·tablet +6.6%(+2.7ms)·largefont −0.7%, 연습 진입 −9.7~−19.0%, FPS Δ 0.00%, 레이아웃 54/54.
- **P2**: typecheck 0 · eslint src 0 errors(기존 warning 1·신규 0) · **34스위트 15,446건**(기존 33스위트 7,227 + DEF-01 8,219 · pre·post 2회) · frame-pacer 64/64 · 엔진 digest 54/54 · 연습 세션 QA 752/0 · build `index-CRBaFjHa.js` 300,484 B · 음원 5트랙 SHA 불변 · Glitch/Root 0 · DB 0 · 전체 역순 revert 0줄.
- **P3/P4**: `21c7c73..b845b5e` 일반 ff push 15:59:31–15:59:34 KST · Actions `52468900402` success 16:00:22 KST · Pages `index-nsATOgKH.js` 425,008 B / Vercel `index-CRBaFjHa.js` 300,484 B(로컬 빌드와 SHA 동일) · 양쪽 라이브 스모크 **82/82 ×양쪽**(기존 72 + 신규 10항 73~82 · DB 쓰기 0 · 오류 0 · 스크린숏 Pages 24장·Vercel 19장).
- **추적**: `PRACTICE_MIRROR_SELECTION_CONFLICT_FOLLOWUP_PENDING` 수정·라이브 반영(DEF-01) · 기존 추적 유지(BAL-06 현행 F · Web Locks `RISK_DISCLOSED — TECHNICAL_FIX_PENDING` · 미러 `FROZEN_PENDING_USER_FEEDBACK` · Glitch/Root 보류 · 600초 `INCOMPLETE_ENVIRONMENT_LIMIT` · 10분 자연 생존 `PENDING`).
- **다음**: GPT 최종 배포 검수 및 다음 CMD(승인된 QA 자산 통합·미사용 상수 정리 → PC-03·04 연습모드 UX 2차 → PC-07 → 기록·업적 화면 → LC-01~06 → 환경 QA) · `docs/RELEASE_PREP_BETA_6_4_6_20261229.md` · `docs/NEXT_UPDATE_PLAN_20261229.md`.

### 2026-12-29 CMD-049 GPT 최종 검수 확정 (`docs/data/beta-646/release/gpt_review_cmd049.txt`)

- **판정**: **최종 배포 검수 합격** — `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED` · `CURRENT_LIVE: Beta 6.4.6` · `RELEASE_COMMIT: b845b5e` · `ROLLBACK_REQUIRED: NO` · Pages 82/82 · Vercel 82/82 · 34스위트 15,446건 · 엔진 54/54 · Actions `52468900402`·`52470766740` 성공 확인 · 문서 커밋 `61823e2` Actions `52470766740` success(16:13:38 KST).
- **추적**: `PRACTICE_MIRROR_SELECTION_CONFLICT_FOLLOWUP_PENDING` → **`FIXED_LIVE`** · **`DEF-01: CLOSED`**(수정 `d61ba4b` · 릴리스 `b845b5e`) · 신규 **`PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING`**(`P3 표시 일관성 · CONFIRMED_FOLLOWUP` — PC-03·04에서 함께 검증, 필요 시 `practiceTierApplies`와 실제 적용 티어 표시 일치).
- **P1**: 합격 — 5% 표시 2건(Desktop DCL/load +0.9ms·Tablet 타이틀 +2.7ms)은 현재 측정 범위에서 중대 회귀 아님 · 연습 진입 개선율 `−9.7~−19.0%`는 Desktop·Mobile·Lowend 3환경 한정 · 초기 JS +11,489 B(+3.98%) 수용.
- **다음 작업 `CMD-20261225-050` — 승인된 QA 자산 선별 통합 및 회귀 검사 체계 정비**(`QA_ONLY` · `QUEUED` · 기준 Beta 6.4.6 `b845b5e` · main `61823e2` · worktree `/workspace/BBS_qa_assets_integration_cmd050` · 브랜치 `tmp/qa-assets-integration-cmd050` · 제품 코드·버전·push 금지 · CMD-045 `0031b58`·`39f804c`·`ccd012e` 통합 · CMD-046·047·037 선별 · `OVERSIZED_BYTES` 제거(ESLint 121→120) · 124/124·34/34·15,446건 유지 · `docs/QA_ASSET_INTEGRATION_CMD050_20261229.md`·`docs/QA_ASSET_REGISTRY.md` · 로컬 검수 후보로만 보고). **이번 사이클은 기록·보고만 — 착수 금지.**

### CMD-20261225-045·046 통합 기록 (CMD-050 선별 반영 · 원본 커밋 739fee1 · 과거 시점 기록)
## 2026-12-29 — CMD-20261225-045 완료(장시간 QA 하네스 계측 개선 · 로컬) · CMD-20261225-046 잔여 환경·게임성 개선 검토 완료

- **CMD-20261225-045**: `tmp/long-run-qa-instrumentation-cmd045` 로컬 브랜치(head `f5752b3`) · GPT 기술 검수 합격 `COMPLETED`(18/18 · 124/124 · 6,694/6,694 · 89/89 · 후보 A `ACCEPTED`) · 채택 커밋 `0031b58`·`39f804c`·`ccd012e`(main 미반영·QA_ONLY) · 고정 계측 구조(링 3,600=28,800 B + 히스토그램 1,101=4,404 B = 33,204 B · WeakRef 20틱 자동 해제) · Beta 6.4.5 유지.
- **CMD-20261225-046**(`QA / DESIGN_ONLY` · worktree `/workspace/BBS_remaining_qa_gameplay_cmd046` · branch `tmp/remaining-qa-gameplay-cmd046` · `origin/main` `21c7c73` · 제품 코드 0줄 · 로컬 커밋만):
  - **P0**: 환경 변화 없음(`changedSinceCmd033: false`) — Chromium 131(headless·SwiftShader)만 가용 · Firefox/WebKit/실기기/HW GPU/120·144Hz `ENVIRONMENT_UNAVAILABLE` · 600초 `INCOMPLETE_ENVIRONMENT_LIMIT` → **P1 보류 · 235초 재반복 0** · CMD-045 하네스 미적용(추적만).
  - **P2**: BAL-01~09 재평가 · BAL-04 학습 난이도 재평가(쉬움 유지·보통/어려움 체감 후보) · **BAL-05 크로노 폭주 91f 공백** = `patternTick % interval === 1` 그리드 정렬 부산물(의도 상수 없음) · C/A1/A2/A3/B 비교(유지 C · A1 오프닝 1개 추가 → 13스폰·후반 불변 · A2 elapsed 그리드 → 13스폰 · A3 12스폰 유지 대신 250f 간격 · B 후반 3→2) · **결함 확정 아님 · 변경 0 · 체감 후 독립 후보 CMD**.
  - **P3**: 4보스+공통 19항목 직접 플레이 체크리스트(`p3/play-checklist.json`).
  - **P4**: 16/16 PASS — 32스위트 6,694건 · frame-pacer 64/64 · typecheck 0 · eslint src 0 errors(기존 warning 1) · build `index-CdMpLPqR.js` 288,995 B · 음원 5트랙 SHA 불변 · 제품 diff 0줄 · DB 0 · push/배포 0.
  - 산출물: `docs/REMAINING_QA_GAMEPLAY_REVIEW_CMD046_20261229.md` · `docs/data/remaining-qa-gameplay-cmd046/`. **GPT 검수·다음 CMD 대기.**

### CMD-20261225-046 GPT 검수 확정 및 CMD-20261225-047 지시 (2026-12-29 KST · 원문 `docs/data/remaining-qa-gameplay-cmd046/gpt_review_cmd046.txt`)

- **판정**: CMD-20261225-046 **기술 검수 합격 `COMPLETED`** — 16/16 · 6,694/6,694 · frame-pacer 64/64 · 체크리스트 19항목 채택 · 신규 제품 결함 0건 · Beta 6.4.5 유지 · P1 환경 제한 보류 · BAL-05 `ANALYZED_PENDING_USER_FEEDBACK`(A1 1순위·A4 추가 설계 후보)·보고서 §4-1 시간 열 정정 완료 · 19항목 중 우선 핵심 질문 5개(미러 최우선) · MR-3 G1 통과 폭 문구는 CMD-022 원자료 재대조 후 확정.
- **기존 계획 종료**: `docs/NEXT_UPDATE_PLAN_20261228.md` 자율 실행 가능 항목 사실상 소진 → 역사 기록으로 유지(신규 계획서 `docs/NEXT_UPDATE_PLAN_20261229.md`는 CMD-047에서 작성).
- **다음 작업 `CMD-20261225-047` — 차기 업데이트 계획서 수립 및 기존 보스 플레이 경험 개선 과제 발굴**(`READY_FOR_NEXT_CYCLE` · `PLANNING / QA_ONLY` · 기준 Beta 6.4.5 · 제품 코드 변경·push·배포 금지 · worktree `/workspace/BBS_next_update_plan_cmd047` · branch `tmp/next-update-plan-cmd047` · P0 CMD-001~046 상태 정리·QA 자산 통합 · P1 `NEXT_UPDATE_PLAN_20261229.md` 8개 축 · P2 4보스 연습모드 사용성 감사 · P3 BAL-08/09 장기 콘텐츠 후보 · P4 대기·중단 방지 규칙 · P5 산출물·합격 기준 12항). **이번 사이클은 기록·보고만, CMD-047 미착수.**

## 2026-12-29 — Beta 6.4.7 릴리스 완료(CMD-20261225-052): 패턴 반복 연습 및 재도전 편의성 개선 라이브

- **릴리스**: Beta 6.4.7(`6c603ce`) 라이브 — CMD-051 채택 후보(`3f288fa`: PC-03 `패턴 다시`·`일시정지/재개`(크로노·기어 나이트·보이드) · PC-04 연습 패배 3버튼 `같은 패턴 다시`·`패턴 선택으로`·`타이틀로` + 보스·패턴·티어·미러 옵션 복원 · 보이드 공간 압축 강화형 미적용 표시 정정) + 릴리스 커밋 `6c603ce`(타이틀 `Beta 6.4.7`·패치노트 5항·`편의성 개선`·`Sparkles`·`2026.12.29 18:08 KST`·총 46항목). 공격·판정·난이도·음원·저장 0줄.
- **P0**: 미러 고급 옵션 실제 브라우저 복원 6종 **125/125**(2·4단계·무한 4·10사이클·반격·폭주, aria-pressed 중복 0·실제 실행 불일치 0) · 일시정지·환경 경계 + 비연습 4보스×3모드 **217/217** · CMD-050 `.log`→`.txt` 보존·`provenance.json` · 보이드 `halfW` 실제 최소 **146.064px**(수축 종료 f=221) 정정.
- **P1**: Lowend 6회·Tablet 5회 교대 — Tablet 비회귀(−8.5%~+0.1%·FPS 60) · Lowend 연습 진입 +0.7%·전투 인트로 +2.9%·일반 전투 진입 0.0%·FPS Δ≤+0.6%·>50ms 6=6·레이아웃 11/11 · 타이틀 조작 가능만 +16.2%(+18.3ms·6회)/+5.4%(+6.6ms·집중 12회)/+6.7%(18회 합산) 공개 → 1프레임 경계·중대 회귀 아님 판단.
- **P2 게이트 22/22**: 35스위트 **15,597건 전부 rc=0** · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120=기준 · build `index-APvVfEN7.js` 301,695 B(+0.40%) · 기존 브라우저 QA 674 재실행 PASS · 음원 5 SHA 불변 · Glitch/Root 0 · DB 0 · 전체 역순 revert → `477e5e3`과 0줄.
- **배포**: ff push `477e5e3..6c603ce`(18:08:45–18:08:47 KST) · Actions `52488092778` success(18:09:46 KST) · Pages `index-ZWuOT9pj.js` 426,217 B / Vercel `index-APvVfEN7.js` 301,695 B(=로컬 빌드) · 양쪽 라이브 스모크 **89/89 ×2** (`scripts/beta647LiveQa.mjs` = 기존 82 계약 + 신규 7항 83~89 · 79번 3버튼 계약 갱신).
- **GPT 최종 배포 검수 합격(2026-12-29 KST · `docs/data/beta-647/release/gpt_review_cmd052.txt`)**: `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `CMD-20261225-052: COMPLETED` — Beta 6.4.7 `6c603ce` 라이브 유지 승인 · 22/22 · 15,597/15,597 · Pages/Vercel 89/89 · 미러 고급 125/125 · 경계 217/217 · Actions `52488092778`·`52489234625` success 확인.
- **추적**: `PRACTICE_VOID_COMPRESS_TIER_LABEL_FOLLOWUP_PENDING → RESOLVED_LOCAL_CANDIDATE → FIXED_LIVE`(GPT 검수 확정) · CMD-050 로그 보존 `RESOLVED_QA_ONLY` · PC-03·PC-04 `LIVE_COMPLETED` · 신규 `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING` = `OBSERVED_MINOR_REGRESSION — MONITOR_NEXT_RELEASE`(현행 릴리스 유지 · 즉시 최적화 CMD 불필요 · 다음 제품 릴리스에서 동일 조건 교대 재측정) · 미러 밸런스 동결·BAL-06 보류·Web Locks `RISK_DISCLOSED` — Glitch/Root 보류 유지.
- **다음**: **`CMD-20261225-053` — 4보스 공통 반격 타이밍 전용 연습 타당성 검증(PC-07)** `QUEUED — NOT_STARTED`(기준 라이브 Beta 6.4.7 `6c603ce` · 기준 main `36e3967` · 로컬 분석·설계·타당성 검증만 · 브랜치 `tmp/counter-practice-cmd053` · 보고서 `docs/COUNTER_PRACTICE_CMD053_20261229.md` · 원자료 `docs/data/counter-practice-cmd053/` · 원격 push·배포·버전 변경 금지) — 대기열 등록만·미착수 · 새 업데이트 계획서 불필요(`NEXT_UPDATE_PLAN_20261229.md` 계속 사용) · 이후: 기록·업적 UX·LC-04 → LC-01~06 → 확대 QA → Glitch·Root 보류.

## 2026-12-29 — Beta 6.5.0 릴리스 완료(CMD-20261225-055): 반격 타이밍 전용 연습 라이브

- **릴리스**: Beta 6.5.0(`1d2855d`) 라이브(MINOR · 콘텐츠 추가) — CMD-054 채택 후보 B 코드 5커밋(`0a035aa`·`b312228`·`3799d6d`·`39ab867`·`90869d8`: 3보스 `반격 타이밍만 연습` · 270틱 창 · 실전 `isPerfectTiming` 판정 · 창당 1회 소비 · 54 활성 틱 홀드 · 다시 시작·일시정지/재개·연습 선택으로 · 기록/업적 0 · 미러 무변경) + **`0e8f593`**(P0-A 키보드 포커스 접근성 + 영구 회귀 87) + 릴리스 `1d2855d`(타이틀 `Beta 6.5.0`·패치노트 5항·`콘텐츠 추가`·`GraduationCap`·`2026.12.29 20:51 KST`·총 47항목).
- **P0-A**: 포커스 버튼 Space/Enter 활성화(양보 조건 `practiceCounterOnly` 단일) · `공격!` 키보드 click(`detail 0`)만 반격 · Canvas 포인터 시 버튼 포커스 해제 · 비연습·미러·전역 입력 변경 0 → 영구 87 · 가상 307 · 포커스 127 · 실제 343 · 674.
- **P0-B**: Lowend 6회(타이틀 −0.5%·패턴 연습 진입 −0.9%·전투 −13.6%·FPS 유지·레이아웃 11/11) · 집중 12회(타이틀 −4.9%·패턴 연습 진입 +1.0%/+5.5ms) → CMD-054 +6.5%/+33.5ms 재현 안 됨(원인 분리: 요청 동일·click→rAF 동일·프레임 분포 동일·DOM +5) · 신규 반격 연습 진입 127.9ms·FPS 58.8·p95 16.8ms.
- **P2 게이트 33/33**: **37스위트 15,985건 전부 rc=0** · frame-pacer 64/64 · typecheck 0 · ESLint src 0 errors(기존 warning 1)/전체 120=기준 · build `index-DEuNESwI.js` 302,842 B(+1,147 B · +0.38%) · 공용 청크 +1,083 B 별도 · 기존 QA 674 재실행 · 순수 125·가상 307·포커스 127·실제 343·미러 125·경계 217·소비 20·경계 5·캐시 40+34 · 음원 5 SHA 불변 · Glitch/Root 0 · DB 0 · 역순 revert → `32a66ac`과 0줄.
- **배포**: ff push `32a66ac..1d2855d` 20:50:13–20:50:15 KST → Actions `52514399399` success 20:51:30 KST → Pages `index-C3pYXtoH.js` 427,364 B / Vercel `index-DEuNESwI.js` 302,842 B(env-less 동일) · 게시 `2026.12.29 20:51 KST` · 양쪽 라이브 스모크 **100/100 ×양쪽**(기존 89 + PC-07 11) · `docs/RELEASE_PREP_BETA_6_5_0_20261229.md`·`docs/data/beta-650/`.
- **다음**: 기록·업적 화면 사용성 개선 + LC-04 통합 설계(GPT 검수 지시 확인 후) · 미러 밸런스 동결·신규 보스 승인 경계 유지.
- **GPT 최종 검수 합격(2026-12-29 21:1x KST · 원문 `docs/data/beta-650/release/gpt_review_cmd055.txt`)**: `LIVE_VERIFIED`/`RELEASE_ACCEPTED`/`CMD-20261225-055: COMPLETED` — Beta 6.5.0 `1d2855d` 배포 승인 · Actions `52514399399`·`52516927369` success · Pages/Vercel 100/100 · 37스위트 15,985 · 게이트 33/33 · P0-A `0e8f593` 승인 · P0-B 12회 집중 타이틀 −4.9%·연습 진입 +1.0%/+5.5ms(+33.5ms 재현 안 됨) · `PC-07: IMPLEMENTED_LIVE` · `LOWEND_PRACTICE_ENTRY_LATENCY_FOLLOWUP_PENDING → CLOSED_NOT_REPRODUCED` · `LOWEND_TITLE_INTERACTIVE_LATENCY_FOLLOWUP_PENDING → MONITOR_NEXT_RELEASE` 유지 · 문서 정정 4건 반영 · **다음 작업 `CMD-20261225-056` 기록·업적 화면 사용성 감사 및 성장 확인 기능 통합 설계**(`PLANNING / QA_ONLY` · 기록만·착수 금지).
