# Beta 6.4.0 릴리스 준비·배포·라이브 검증 — 기어 나이트 난이도 곡선 개선

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-28 (Asia/Seoul)
- 기준 라이브(직전 정상·롤백 기준): **Beta 6.3.7 `af38d23`** · 배포 직전 `origin/main` **`1d5b050`**
- 작업 격리: worktree **`/workspace/BBS_beta_640_release_cmd020`** · 브랜치 **`tmp/beta-640-release-cmd020`** (`tmp/gearknight-balance-cmd019` **`8d31de0`** 기준 — 후보 A+C 트리, 기존 worktree 무수정)
- 지시: GPT **`CMD-20261225-020`** (`docs/GPT_TO_PICKLE.md` 하단) · 승찬님 자율 배포 위임(`memory/AUTONOMY.md` — `#8171/#8182/#8202/#8238`, `#8259`, `"작업재개해"` `#8769`)
- 최종 후보: **후보 A `1a4480e` + 후보 C `514ba93`** (CMD-20261225-019 GPT 기술 검수 `RELEASE_CANDIDATE_ACCEPTED` · 후보 B `574debe` 미채택·이력 보존)
- 상태: **P0 → P1 13항 → P2 6계약·게이트 12항 → P3 자율 배포 → P4 양쪽 라이브 스모크 16항 → P5 문서·GPT 최종 검수** (결과 누적)

---

## P0 — 최종 릴리스 후보 분리 (2026-12-28 05:59~06:01 KST)

### 0-1. 기준·격리

| 구분 | 내용 |
|---|---|
| 최신 `origin/main` | `git fetch origin` 첫 시도 403 → 재시도 **성공(rc=0, 05:59 KST)** · **`origin/main = 1d5b0507c80f0481d00f0f4cc021af1e022d0154`**(Beta 6.3.7 `af38d23` + 문서 `aae5283`·`1d5b050`, 원격 새 커밋 없음) |
| worktree·브랜치 | **`/workspace/BBS_beta_640_release_cmd020`** · **`tmp/beta-640-release-cmd020`** = `8d31de0`(`tmp/gearknight-balance-cmd019`)에서 분기, `1d5b050`의 후속(ff 가능). 기존 worktree(`BBS_gearknight_balance_cmd019`·`BBS_gearknight_e2e_cmd018`) 무수정 |
| 게임 코드 diff (`1d5b050..8d31de0`) | **`src/components/GearKnightBattle.tsx` +22/−2 뿐** — 후보 A(easy/normal `pickGearSequence`: `if (stage === 3) return ['rotor']; return shuffle(three);`) + 후보 C(`IMPOSSIBLE_STAGE3_PHASE_TICK = 270` 상수 + `maintainPatterns`의 270f 전환 블록). `public/`·`package.json`·`vite.config.ts`·다른 보스·`gearKnight.ts`·`gearKnightCurve.ts`·`gearKnightRender.ts` **0줄** |
| **후보 B 잔존 0** | 최종 트리의 불능 3단계 분기는 기준선과 같은 `if (stage === 3) return ['rotor', 'throw'];` — `574debe`(B)의 `['rotor','throw','chain']` 반환 분기 **0**(`tests/gearBalance640.test.ts` ③이 소스에서 직접 확인). C(`514ba93`)가 B를 대체한 커밋이므로 독립 cherry-pick 가정 금지 — 실제 트리 diff로 검증 |
| CMD-018·019 문서·원자료 보존 | `docs/GEARKNIGHT_FULL_QA_CMD018_20261228.md`·`docs/data/gearknight-e2e-cmd018/` · `docs/GEARKNIGHT_BALANCE_CMD019_20261228.md`·`docs/data/gearknight-balance-cmd019/`·`scripts/gear*Cmd019*`·`scripts/gearE2e*` 전부 그대로 포함 |
| 후보 A+C 동등성 | 릴리스 트리 env-less 빌드의 전투·곡선 청크 7종(`GearKnightBattle`·`BossBattle`·`VoidBattle`·`MirrorBattle`·`RotateNotice`·`gearKnightCurve`·`achievementTrackers`)이 CMD-019 최종 후보 빌드(`/workspace/BBS_gearknight_balance_cmd019/dist`)와 **청크 해시 참조 정규화 후 바이트 동일**. `GearKnightBattle` 청크 33,138 B(기준 `1d5b050` 32,777 → +361 B, CMD-019 보고와 동일) |
| changed files (8d31de0→f8c1fd3) | 게임 코드 `GearKnightBattle.tsx`(+22/−2, `8d31de0`에 포함) 외에 이번 릴리스 편집: `TitleScreen.tsx` 1줄 · `PatchNotesModal.tsx` +13줄 · P1/P2 하네스·테스트·원자료(`de4d931`) |

### 0-2. 버전 표기·패치노트 적용 (GPT 확정 4항)

- `TitleScreen.tsx`: `Beta 6.3.7` → **`Beta 6.4.0`**
- `PatchNotesModal.tsx` 최상단:
  - `version: 'Beta 6.4.0'` · `date: '2026.12.28 06:22 KST'`(**릴리스 게시 시작 시각** = 버전·패치노트 편집 시점 `TZ=Asia/Seoul date`, `#8259` `YYYY.MM.DD HH:MM KST`, 하이픈 없음)
  - `title: '기어 나이트 난이도 곡선 개선'` · `tag: '밸런스 조정'` · `icon: Sparkles`
  - changes 4항(GPT 확정 원문 그대로):
    1. 쉬움·보통 난이도의 3단계를 회전기어 단독 학습 구간으로 변경하고, 4단계는 기어 던지기·검격·기어 톱니를 조합하는 구간으로 구분했습니다.
    2. 불가능 난이도의 3단계는 전반부 회전기어와 기어 던지기에서 후반부 기어 던지기·검격·기어 톱니로 이어지는 복합 공격으로 개선했습니다.
    3. 기존 공격 속도·피해량·판정 범위·플레이어 이동 속도와 어려움 난이도, 불가능 4단계 및 최종 폭주, 무한모드 난이도 곡선은 변경되지 않았습니다.
    4. 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.
  - 기존 38항목(Beta 6.3.7 `2026.12.28 02:43 KST` 이하) **소급 수정 0** → 총 **39항목**.

### 0-3. 롤백 기준 (Beta 6.3.7 `af38d23` / 배포 직전 main `1d5b050`)

- 직전 정상 **Beta 6.3.7** — 릴리스 `af38d23`(버전·패치노트) · 코드 커밋 A `534196b`·B `85106ef` · 문서 `348497d`·`aae5283`·`1d5b050`. 배포 직전 `origin/main` **`1d5b050`**.
- **이번 로그의 롤백은 공격 조합 변경 코드 커밋(A `1a4480e` + C `514ba93`)까지 되돌려야 한다.** C가 후보 B(`574debe`)를 대체한 커밋이라 **`git revert f8c1fd3 514ba93 1a4480e`만 하면 C를 되돌리는 과정에서 B(`rotor+throw+chain`)가 되살아나 최종 트리에 후보 B가 남는다.** 정확한 절차:

```bash
# 0) main 최신(f8c1fd3 + 문서 커밋)에서 시작, force push 금지
git fetch origin && git switch -c revert/beta-640-to-637 origin/main
# 1) 역변경(릴리스 → C → B → A 순서가 핵심: C 되돌림이 되살리는 B 분기를 이어서 되돌린다)
git revert --no-commit f8c1fd3 514ba93 574debe 1a4480e
# 2) A+C 전제의 신규 회귀 계약·스크립트 체인 정리(증거 데이터 docs/data/beta-640/·scripts/beta640* 는 역사로 보존)
git rm tests/gearBalance640.test.ts
git checkout 1d5b050 -- package.json
git commit -m "revert: Beta 6.4.0 -> Beta 6.3.7 (f8c1fd3·514ba93·574debe·1a4480e 역변경)"
# 3) 검증: 게임 코드가 Beta 6.3.7과 바이트 동일 + 후보 B 잔존 0
git diff 1d5b050 HEAD -- src public package.json   # 출력 0줄
# 4) 일반 fast-forward push → Actions success → Pages·Vercel Beta 6.3.7 확인
git push origin HEAD:main
```
- 충돌 시에도 순서를 지킨다(각 단계는 이전 되돌림이 만든 트리 위에서 적용). 장애 시 격리 브랜치에서 위 절차 검증 → Beta 6.3.7 코드 대조 → 일반 ff push 복구. QA 문서·배포 기록은 역사적 증거로 보존.
- **GPT 최종 검수 보완(2026-12-28 06:4x KST)**: 위 역변경 절차와 신규 테스트·테스트 실행 체인 복구 포함을 적절한 보완으로 확인했다. 단, **이후 다른 업데이트가 추가된 시점에서 부분 롤백할 때는 `package.json` 전체를 과거 버전으로 복원하여 관련 없는 변경까지 제거하지 않도록 주의**한다(그 시점 기준으로 `test:gear-balance-640` 항목만 수동 제거). 현재는 실제 롤백하지 않는다.

---

## P1 — 불가능 3단계 270f 전환 최종 경계 검증 13항 · 원자료 `docs/data/beta-640/release/p1/`

- 하네스: `scripts/beta640BoundaryQa.mjs`(실제 배포 컴포넌트를 가상 rAF·가상 시계로 구동 · `/rest/v1/**` 차단·계수 0 · 시드 `0x9e3779b9`) → `boundary-qa.json`(tests: natural·ghost-rotor·ghost-thrown·multiHz·pause·hitstopAt270·hitBeforeSwitch·input·mobile·retry, 전부 `allOk:true`) · `summary.json` · 스크린숏 `mobile-390x844-switch-message.png`·`mobile-320x568-switch-message.png`.
- 보완 하네스(분포·불변): `scripts/beta640NodeQa.ts` → `docs/data/beta-640/release/node/{boundary-positions,digest-invariance,distribution,summary}.json`.

| # | 검증 항목 | 결과(실측) |
|---|---|---|
| 1 | **269/270/271f 전환 정확히 1회** | 불능 자연 진행(10,000f 강제 무적·자동 완벽 반격): S3 bossTurn 진행 539프레임 + 종료 전환 1프레임. 표시 `segmentTick 269`=`['rotor','throw']`·회전기어 1대·검격0·연쇄0·tick 1822 / `270`=`['rotor','throw']`·회전기어 1대·잔존 투척 6발(tick 1823) / `271`=`['throw','slash','chain']`·회전기어 **0**·투척 **4발(신규)**·검격 4(예고 35/47/59/71·폭 39·미발사)·톱니 4기(engageAt 17/35/53/71·shots 5·미발사). 시퀀스 변화 **정확히 1회**(271 진입) |
| 2 | **30·60·120·144Hz·불규칙 rAF 같은 게임 프레임 전환** | 5모드 모두 전환 1회·경계 상태(269/270/271/272·271 detail) **완전 동일**. 30Hz는 기존 페이서 정책상 게임 스텝이 30/s(펌프 1,768·tick 1770)로 느려지지만 같은 `segmentTick 271`에서 전환, 60/120/144Hz는 tick 1824 동일, 불규칙(9~31ms 순환) tick 1821·전환 1회·상태 동일 |
| 3 | **전환 직전 잔존 회전기어 정리·판정 제거** | 270f 회전기어 `cx 435.06 cy 153.6 outerR 136 arm 26`·이빨 호 위 점 `(365.06, 256.33)`(이전 상태 판정식이면 피격: 이빨 중심 원호 거리 0 ≤ 판정 반경 20). 플레이어를 그 점에 두고(무적 0) 전환 프레임 진행 → **피해 0**(HP 5 유지), `rotors 0`, 이후 10프레임 피해 0(신규 투척 도달 예상 45f 이전). 전환 후 페이즈 내 회전기어 프레임 0 |
| 4 | **전환 직전 잔존 탄환·연쇄 정리·유령 판정 0** | 270f 표시 잔존 투척 기어 `(264.09, 451.15)`(r12·보스에서 342px) 위에 플레이어를 두고 전환 → **전환 프레임 피해 0**·이후 10f 피해 0(신규 투척 도달 예상 84f). 전환 프레임 `thrown`은 4발 모두 새 웨이브(보스 240,110 원점·age 1·귀환 아님·hitCooldown 0), r9(톱니 탄환) 0발. 1부에는 연쇄 공격이 없어(0기) 정리 대상 연쇄 0, 2부 연쇄 탄환은 첫 기어 발동(표시 288) 전까지 0 |
| 5 | **후반부 검격 기존 예고 시간 확보** | 전환 프레임 생성 시 windup `36/48/60/72`(기존 `36+12i` 그대로, 1스텝 경과 후 표시 35/47/59/71)·폭 39(불능 기본). 발사 표시 tick `306/318/330/342`(전환 표시 271 +35/-) — 예고 36~72f(0.6~1.2초) 확보, 잔류 45f(표시 306 발사 → 351 제거, `1,13,25,37`→`21,33,45`→`33,45`→`45`→0). 450f 재가동 후 2차 검격 발사 `486/498/510/522` |
| 6 | **후반부 첫 투척 플레이어 위치별 즉시 피격 가능성·실제 시작 위치 분포** | 전환 프레임에 보스(240,110)에서 플레이어 조준 4발(3.8px/f). **실제 시작 위치 분포**: 전환 직전(270f) 회전기어 내부 원반(중심 435.06,153.6·안전 반경 103px) 12px 격자 **310표본(2시드)**: 정지 플레이어 첫 피격 **최소 22f(0.37초)**·p10 30f·중앙값 48f·p90 137f·15f 이내 피격 **0**·전환 프레임 피격 0. 무대 전역 24px 격자 323표본: 15f 이내 피격 32표본은 전부 **보스 중심 22.5px 이내**(보스와 겹쳐 서있는 위치 — 투척이 보스 위치에서 생성되는 기존 구조, 전환 전용 결함 아님). **자동 회피 봇(룩어헤드 18·beam 14)**: 회전기어 내부 57표본×반응 0/12/24f — 평균 피격 0.89/1.02/1.04회·0피격 19/18/16·60초 환산 11.93/13.57/13.80회. **기존 불능 2단계(throw+slash+chain, 같은 270f) 동일 조건**: 내부 57표본 평균 1.09/1.09/1.07회·60초 환산 14.50/14.50/14.27 → **새 2부 시작이 기존 불능 S2보다 어렵지 않음**(`botPhase2NoHarderThanS2:true`). 무대 격자 23표본도 13.33~16.81 vs S2 15.65~19.71 |
| 7 | **270f 직전·직후 일시정지 재개 — 누락·중복 0** | 269·270·271f 각각 탭 숨김 → `paused`·40펌프 동안 `segmentTick/attackTimer/patternTick/투척 수` 고정(전환·타이머 정지) → `계속하기` → 269·270은 재개 후 전환 **1회**(271 상태 동일), 271은 전환 **0회**(중복 없음). 표시 271 windups 35/47/59/71·engageAt 17/35/53/71 동일 |
| 8 | **전환 중 피격·히트스톱 — 타이머·상태 정상** | (a) 270f에 `fx.freeze=3` 주입(히트스톱): 3프레임 동안 `segmentTick 270·attackTimer 270·patternTick 270` 고정 → 해제 직후 전환 1회(`d271·atk269·rot0·sl4·cg4`) → 계속 정상. (b) 전환 직전 프레임(표시 270, pre-tick 269)에 잔존 투척에 피격: HP 5→4·invuln 89·그 프레임은 1부 상태 그대로(`atk 270·pt 270·rotor+throw`) → 다음 프레임 전환 **1회** 정상(`d271·atk269·rot0·sl4·cg4·t12 4`)·전환 프레임 추가 피해 0 |
| 9 | **전환 전후 입력 고착·누락 0** | 전환 전 9게임프레임 ArrowRight 이동 23.4px(2.6px/f) · 전환 경계 10펌프 26.0px(전환 프레임 포함 누락 0) · 키 누름 유지(`keys 1`) · 키업 후 이동 0·`keys 0` · ArrowLeft 10프레임 −26.0px · 일시정지 중 키 입력은 pause 시 비워지고 재개 후 자동 이동 0(`keys 0·drift 0`) |
| 10 | **전환 메시지 모바일 가독성 유지** | 메시지 `기어 나이트가 검격과 톱니로 공세를 바꾼다! 경고선을 읽어라!` DOM 확인. 390×844: `font-size 14px`·2줄(높이 39px)·좌우/상하 넘침 0·뷰포트 내(`x29 y695 w259`)·문서 scrollWidth 390=innerWidth. 320×568: 3줄(58px)·넘침 0·문서 320. 스크린숏 `p1/mobile-390x844-switch-message.png`·`p1/mobile-320x568-switch-message.png` |
| 11 | **S3 종료 기존 반격 진입 정상** | 표시 540 프레임에서 공격 창 종료 → `overlay playerTurn`·`counterTimer 269`(270에서 1 감소)·`bossHits 2`(S1·S2 반격 후)·`stageNo 3` → Space(완벽 구간) → `transition` → 54f 후 stage 4 시작 |
| 12 | **반격 미스·재시도 S3 전반부부터 다시 정상 실행** | S3 반격 창 입력 없이 미스 → 메시지 `반격 타이밍을 놓쳤다! 기어 나이트가 다시 움직인다.` → 같은 3단계 `['rotor','throw']`(전반부)부터 재시작: 1..270 **270프레임** 후 전환 **1회**·`d271 ['throw','slash','chain']`·rot0·t12 4·windups 35/47/59/71·engageAt 17/35/53/71 (1차와 동일) |
| 13 | **S4·폭주·승리 기존 타임라인 유지** | S4 `['rotor','throw','chain']`·비폭주 구간 검격 0·회전/던지기/톱니 유지·543행(4f 히트스톱+539 스텝, 창 540프레임)·폭주 시작 rt0·예열 120f·5구간 rt `120/330/720/1050/1290`·시퀀스 `throw+chain / rotor+throw / slash+chain / throw+chain / slash`·**승리 tick 4,497**·bossHits 4 (CMD-019 후보 C 실측 4,497과 동일) |
| + | **전환 프레임 예고·판정·효과음 일치·신규 연출 없음** | 전환 블록은 기존 `sfx.slashWarn()`·`sfx.gearChain()` 2개만 호출(소스 확인·`tests` ④)·`addFlash/addShake/addWave/addFreeze` 없음 · 전환 전후 `fx {freeze 0, flash 0, shake 0, waves 0}` · 메시지 1회 · 검격 발사 프레임은 `stepGearKnight`의 기존 `slashFire→sfx.slashHit` 경로 그대로(코드 0줄 변경) |
| + | (보완) **회전+검격 동시 0·분포 불변** | 불능 3단계 회전기어+검격 동시 프레임 0 · 4,000회 분포: 쉬움·보통 S3 `rotor` 100%·S4 `throw+slash+chain` 100%·S3≠S4 4,000/4,000·S1~S3 회전+다른 공격 0 · 어려움·불가능 기준선과 동일 |

---

## P2 — 영구 회귀 테스트 6계약 · 최종 게이트 12항

### 2-1. 영구 회귀 테스트 6계약 — `tests/gearBalance640.test.ts` (`npm run test:gear-balance-640`, `npm test` 체인에 포함)

**55건 통과** (`docs/data/beta-640/release/runlogs/npm-test-gear-balance-640.log`). 컴포넌트 `GearKnightBattle.tsx`의 실제 소스에서 `pickGearSequence`·`shuffle`을 추출·평가해 동적 검증하고, 시간표는 컴포넌트와 같은 순서로 `src/game/gearKnight.ts` 실제 함수를 호출한다.

| 계약 | 내용 | 결과 |
|---|---|---|
| ① 쉬움·보통 S3 회전기어 단독 | `pickGearSequence(3,'easy'/'normal')===['rotor']` 600회×2 · S1 `throw`·S2 회전 제외 2종 3조합 불변 · S3 회전+다른 공격 0 · 소스 분기 확인 | 통과 |
| ② 쉬움·보통 S4 복합 3종 | S4 = `throw+slash+chain` 순열 1,000회×2(회전 0·3종 구분) · S3≠S4 1,000/1,000 | 통과 |
| ③ 어려움·불가능 불변 | 어려움 S1 `throw`·S2 2종 3조합(회전 0)·S3 3종·S4 `rotor`+1종 3조합 · 불가능 S1 `throw+chain`·S2 3종·S3 `['rotor','throw']`·S4 `['rotor','throw','chain']` · **후보 B 잔존 0**(소스) | 통과 |
| ④ 불능 S3 270f 경계 | 전환 1회(pre-tick 270)·전환 후 회전기어 0프레임·첫 투척 4발·검격 windup `36/48/60/72`·톱니 4기·발사 `305/317/329/341`·톱니 발동 `287/305/323/341`·450 재가동(검격 `36+12i`·발사 `485/497/509/521`)·투척 `270/360/450`·회전+검격 동시 0 · 소스: 상수 270·조건·구조 초기화·시퀀스·새 연출 0·효과음 2개만 | 통과 |
| ⑤ 회전기어와 검격 동시 활성 0 | 쉬움·보통·불가능 전 단계 시퀀스 0(200회×12구간) · 실행: easy S4 회전 0·검격>0 / normal S3 회전>0·검격 0 / 불능 3단계 0 · 무한 1~16사이클 64시퀀스 0 (참고: 어려움 S4 `rotor+slash` 1/3은 CMD-019 GPT 처분 ④ 현행 유지 — 범위 밖) | 통과 |
| ⑥ 무한·폭주 구조 불변 | 무한 곡선 표(1~13행) 동결 digest `86c6d968`·시퀀스 `70458a85`·mods `a1fd818c` · 폭주 상수 `120`·`22*60`·5구간 `210/390/330/240/150`·패턴·강화 1구간·전환 rt `120/330/720/1050/1290`·총 1,440f | 통과 |

보완 digest(`docs/data/beta-640/release/node/digest-invariance.json`, 기준선(null) vs 후보 A+C): **무한 6,000f digest `e67f886f` 동일**(전환 11·최대 투척 49·회전 1·검격 8·연쇄 20) · **폭주 1,447f `1ecb6076` 동일** · **불능 S4 540f `46aa93b9` 동일** · 전체 불능 판 봇(반응 12f·시드 6) 승리 기준선 3/6·후보 3/6.

### 2-2. 최종 게이트 12항 (릴리스 트리 `f8c1fd3`)

| # | 게이트 | 결과 |
|---|---|---|
| 1 | Typecheck 0 errors | `npm run typecheck` rc 0 (`runlogs/typecheck.log`) |
| 2 | ESLint 신규 오류 0 | `npx eslint src` **0 errors** · 기존 warning 1(`BossBattle.tsx:1237`, 기준선 동일) |
| 3 | 기존 22스위트 5,958검사 + 추가 회귀 전부 통과 | **23/23 스위트 6,013건 통과**(기존 5,958 + gearBalance640 55) — `runlogs/npm-test-*.log` |
| 4 | Frame-pacer 64/64 | `npm run test:frame-pacer` **64/64** |
| 5 | Vite build 성공 | env-less `npx vite build` rc 0 — `index-C2b72Xnh.js` **269,957 B**(gzip 82.55 kB) · `PatchNotesModal-BgKicrrN.js` **47,447 B**(+800 B) · `GearKnightBattle-CKrUUuqT.js` 33,138 B · CSS 38,042 B (`runlogs/vite-build.log`) |
| 6 | 후보 A+C 동등성 확인 | 전투·곡선 청크 7종 CMD-019 A+C 빌드와 **해시 참조 정규화 후 바이트 동일** · `GearKnightBattle` 33,138 B |
| 7 | 크로노·보이드·미러 전투 코드 변경 0 | `git diff 1d5b050..f8c1fd3 -- src` = `GearKnightBattle.tsx`(A+C +22/−2) · `TitleScreen.tsx` 1줄 · `PatchNotesModal.tsx` +13줄 뿐 |
| 8 | 음원 5트랙 SHA-256 불변 | public=dist: chrono `244c7506…`·gearknight `26bad07e…`·mirror `dac87311…2d08dd`·title `280d1dba…`·void `649d5956…` |
| 9 | 기록 스키마·비교 정책 불변 | `bestRecords`·`records`·`achievementTrackers`·`gearKnightCurve` 0줄(청크 정규화 동일) |
| 10 | 운영 DB 요청·쓰기 0 | 로컬 하네스 전부 `/rest/v1/**` 차단·계수 0(`p1/boundary-qa.json` dbRequests 전부 `[]`) · 노드 하네스 DB 0 |
| 11 | Glitch 포함 0 | `grep -rli 'glitch\|글리치' dist` **0파일** · 타이틀·로스터·번들 glitch 0 · `__glitchBattle` 없음 |
| 12 | 버전 표기·확정 패치노트 반영 | index에 `Beta 6.4.0` 1회·`Beta 6.3.7` 0회 · 패치 청크에 `Beta 6.4.0`·`2026.12.28 06:22 KST`·제목·`밸런스 조정`·4항 원문 포함(`release/static.json`) |

---

## P3 — 자율 배포 (2026-12-28 06:31~06:32 KST)

### 3-1. 커밋·push

- `8d31de0`(CMD-019 GPT 검수·CMD-020 수령) → **`de4d931`** `test(balance): CMD-20261225-020 P1 270f 전환 경계 13항 검증 하네스·영구 회귀 6계약·P1/P2 원자료 (실제 컴포넌트 가상 rAF·노드 하네스)` → **`f8c1fd3`** `release: Beta 6.4.0 — 기어 나이트 난이도 곡선 개선 (후보 A 1a4480e + C 514ba93, CMD-20261225-019 채택)`.
- 릴리스 커밋 `f8c1fd3` 변경: `TitleScreen.tsx` 1줄 + `PatchNotesModal.tsx` +13줄(2파일 +14/−1).
- `origin/main` **`1d5b050` → `f8c1fd3`** 일반 fast-forward push(force 0 · 태그 삭제 0 · **06:31:54 KST**).
- **릴리스 게시 시작 시각(게임 내 패치노트 표기): `2026.12.28 06:22 KST`** — 버전·패치노트 편집 시점(`TZ=Asia/Seoul date`). 실제 배포 완료·라이브 검증 시각은 아래 별도 기록.

### 3-2. 자율 배포 게이트 10항

| # | 게이트 | 근거 |
|---|---|---|
| 1 | 최신 `origin/main` 기준 | `git fetch origin` rc 0(05:59·06:31 KST) — `origin/main` `1d5b050` 유지·릴리스 브랜치 ff 가능 |
| 2 | 변경 범위·목적 명확 | 게임 로직 `GearKnightBattle.tsx` +22/−2(A 1a4480e+C 514ba93, CMD-019 검수 합격) · 릴리스 편집 2파일 +14/−1 · 그 외 0 |
| 3 | 객관적 개선 근거 | CMD-019 GPT 기술 검수 `RELEASE_CANDIDATE_ACCEPTED` + 이번 P1 13항·P2 6계약·node digest 재검증 |
| 4 | TypeScript·ESLint·회귀·빌드 | typecheck 0 · eslint src 0 errors · 23스위트 6,013건 · frame-pacer 64/64 · vite build 성공 |
| 5 | 기존 기능 무변경 | P1 13항·digest 3종 동일·음원 5트랙 SHA 불변·기록 스키마 0·다른 3보스 0줄·Glitch 0 |
| 6 | 운영 DB 쓰기 0 | 로컬 하네스 차단·계수 0 · 라이브 스모크 쓰기 차단·0건 |
| 7 | GPT 최종 변경 후보 검수 | CMD-20261225-019 GPT 기술 검수 합격(후보 A+C 채택·패치노트 4항 확정·자율 배포는 최종 경계 검증·게이트 통과 조건부 승인) |
| 8 | 버전·패치노트 | `Beta 6.3.7`→`Beta 6.4.0` · 「기어 나이트 난이도 곡선 개선」·`밸런스 조정`·`2026.12.28 06:22 KST`·확정 4항 원문 |
| 9 | 롤백 기준·절차 | **Beta 6.3.7 `af38d23`**/배포 직전 `1d5b050` · §0-3의 C→B→A 순서 역변경 절차(후보 B 잔존 0 검증 포함) |
| 10 | 배포 후 검증 계획 | `scripts/beta640LiveQa.mjs`(실시간) + `scripts/beta640GearLiveVirtualQa.mjs`(가상 rAF) → Pages·Vercel 16항·스크린숏 `docs/data/beta-640/live/`(+`vercel/`, `virtual/`) |

### 3-3. GitHub Actions · 라이브 자산

- **`Deploy to GitHub Pages` run `52174587020` success** — queued/created **06:31:59 KST** · build 06:32:06–06:32:36 KST(typecheck 06:32:22–26·build 06:32:26–30·upload 06:32:31–33) · deploy 06:32:44–06:32:52 KST · completed **06:32:52 KST**.
- GitHub Pages(`https://surerjw.github.io/BBS/`) HTTP 200 · `index-Dcp8haa_.js` **394,478 B**(Supabase env 빌드 · SHA-256 `3e95338c…` · `Beta 6.4.0` 1회·`Beta 6.3.7` 0회) · `PatchNotesModal-CdMp3DoJ.js` **47,447 B**(`Beta 6.4.0`·`2026.12.28 06:22 KST` 포함) · `GearKnightBattle-Do7g-sr-.js` 33,138 B.
- Vercel(`https://bbs-chrono.vercel.app/`) HTTP 200 · 자동 배포 반영 · `index-C2b72Xnh.js` **269,957 B**(SHA-256 `88461b7c…` — 로컬 env-less 빌드와 **바이트 동일**) · `PatchNotesModal-BgKicrrN.js` **47,447 B**(SHA-256 `26fd0993…` — 로컬 빌드와 바이트 동일).

---

## P4 — 양쪽 라이브 스모크 16항 (2026-12-28 06:33~06:38 KST)

### 4-1. 실행 요약

- 실시간: `QA_SITE=pages node scripts/beta640LiveQa.mjs` → `docs/data/beta-640/live/`(06:33~06:35 KST · 스크린숏 7장) · `QA_SITE=vercel …` → `docs/data/beta-640/live/vercel/`(06:34~06:35 KST · 7장). **Pages·Vercel 모두 `ok:true` · 33/33 체크**.
- 가상 rAF(배포 번들 대상 · `scripts/beta640GearLiveVirtualQa.mjs`): `docs/data/beta-640/live/virtual/`·`live/vercel/virtual/` — `virtual-qa.json` · 스크린숏 3장. **양쪽 모두 `impossible`·`shots`·`easyNormal(easy/normal)`·`hard`·`endless` 전부 `allOk:true`**.
- DB: 실시간 Pages GET 6(읽기만)·Vercel GET 0 · **쓰기 0**(POST/PATCH/PUT/DELETE 차단·계수 0). 가상 rAF는 `/rest/v1/**` 차단: Pages 차단 GET 6(기록 조회 시도 → `blockedDbConsole 6`, 실패 요청 아님으로 분리 기록)·Vercel 0 · **쓰기 0**.

### 4-2. 16항목 결과 (Pages · Vercel)

| # | 항목 | 결과 |
|---|---|---|
| ① | **Beta 6.4.0 버전 표기** | 타이틀 `Beta 6.4.0`·`Beta 6.3.7` 없음 · index 번들 `Beta 6.4.0` 1회·`6.3.7` 0회 ✓ |
| ② | **패치노트 최상단(제목·태그·시각·4항·총 39항목)** | `Beta 6.4.0` · 「기어 나이트 난이도 곡선 개선」 · `밸런스 조정` · **`2026.12.28 06:22 KST`** · 확정 4항 원문 그대로 · 버전 라벨 **39개**(`6.4.0, 6.3.7, 6.3.6, 6.3.5, 6.3.4…`) · 6.3.7 `2026.12.28 02:43 KST`·6.3.6 `2026.12.25 11:42 KST` 소급 0 ✓ |
| ③ | **패치노트 지연 로딩** | 열기 전 청크 0 → 최초 열기 1(Pages `PatchNotesModal-CdMp3DoJ.js` / Vercel `PatchNotesModal-BgKicrrN.js`) → 닫기·재열기 누적 1 ✓ |
| ④ | **4보스 로스터·초상화·Glitch 0** | 크로노·기어 나이트·보이드·미러 4보스 표시·타이틀 초상 표시 · 글리치/Glitch 0 · `__glitchBattle` 없음 ✓ |
| ⑤ | **기어 나이트 쉬움 3단계 회전기어 단독 1대** | 가상 rAF: easy `S3 ['rotor']`·회전기어 최대 **1대**·던지기/검격 0 · S4 `throw+slash+chain`(회전 0) ✓ |
| ⑥ | **보통 3단계 회전기어 단독 2대** | normal `S3 ['rotor']`·회전기어 최대 **2대**·던지기/검격 0 · S4 3종(회전 0) ✓ |
| ⑦ | **쉬움·보통 4단계 회전기어 제외 복합** | 양 난이도 S4 집합 `chain+slash+throw`·회전 0·검격·던지기·톱니 활성(순서는 매 판 순열: easy `throw+chain+slash`/`chain+throw+slash`, normal `slash+chain+throw`/`slash+throw+chain` 등 관측) ✓ |
| ⑧ | **어려움 기존 공격 구성 유지** | 가상: hard S3 `chain+slash+throw`(회전 0)·S4 `rotor+1종`(Pages `rotor+throw` / Vercel `chain+rotor`) ✓ |
| ⑨ | **불능 3단계 전반부·후반부 전환** | 자연 진행: `d269/270 ['rotor','throw']`·전환 **1회**(271)·`d271 ['throw','slash','chain']`·회전 0·첫 투척 4·검격 windups 35/47/59/71·톱니 engageAt 17/35/53/71 · 검격 발사 `306/318/330/342/486/498/510/522` · 450 재가동 ✓ |
| ⑩ | **불능 3단계 회전+검격 동시 0** | 전환 후 회전기어 프레임 0 · 전 구간 회전+검격 동시 활성 0 · 정지 14px 통로 유지(하네스 P1) ✓ |
| ⑪ | **불능 4단계·폭주·최종 반격 정상** | S4 `['rotor','throw','chain']`·검격 0·543행(창 540f) · 폭주 rt `120/330/720/1050/1290` 5구간 `throw+chain/rotor+throw/slash+chain/throw+chain/slash` · **승리 tick 4,497**(bossHits 4) ✓ |
| ⑫ | **무한모드 HUD·기존 사이클 규칙 정상** | 타이틀 `도달 1사이클 1단계` · cycle 1 시퀀스 `throw` → `throw+slash`(2종) → `throw+slash+chain` → `rotor+throw` → cycle 2 stage 1 `throw` · HUD `도달 2사이클 1단계` · 회전+검격 동시 0 ✓ |
| ⑬ | **패턴 연습·모바일 조작 정상** | 실시간: 패턴 연습 → 기어 나이트 → 회전기어 → 기본형 → 연습 시작 → `seq ['rotor']`·회전기어 1대 ✓ · 모바일 390×844: 타이틀/로스터/전투 넘침 0(`scrollWidth 390`)·캔버스 **358×358**·기어 나이트 불능 S1 `throw+chain` 진입 ✓ |
| ⑭ | **음원·캐시·기존 로컬 기록 정상** | `mirror.mp3` 950,482 B·**59.35초** · `gearknight.mp3` 1,393,101 B·**87초** · 5트랙 크기 일치(chrono 1,393,101·title 1,393,101·void 2,148,765)·전부 200 · 기어 나이트 첫 진입 480×480 2D 컨텍스트 `[연결 1, 비표시(아레나 캐시) 1]` → **재입장은 연결 1만(비표시 캐시 추가 0)** · 시드 로컬 기록(기어 나이트 무한 `2사이클 3단계`·42초) 타이틀에서 복원 ✓ |
| ⑮ | **콘솔·페이지 오류 0 · 신규 실패 요청 0** | 실시간 Pages·Vercel 콘솔/페이지 오류 **0**·실패 요청 **0** · 가상 rAF 비차단 콘솔 오류 **0**(Pages 차단 DB GET 6건은 `blockedDbConsole`로 분리) ✓ |
| ⑯ | **운영 DB 쓰기 0 · Glitch 미포함** | DB 쓰기 **0**(차단·계수 0) · 타이틀/로스터/번들/패치 청크/전투 glitch·글리치 0 · `__glitchBattle` 없음 ✓ |

- **대표 스크린숏 3장**:
  - 타이틀 `Beta 6.4.0`: **`docs/data/beta-640/live/01-title-beta640.png`** (+ `live/vercel/01-title-beta640.png`)
  - 패치노트: **`docs/data/beta-640/live/02-patch-notes-beta640.png`** (+ `live/vercel/02-patch-notes-beta640.png`)
  - 기어 나이트 전투/불능 S3: **`docs/data/beta-640/live/virtual/virt-gearknight-impossible-s3-transition-271.png`** (S3 271f 전환 프레임 — 세로 검격 예고선 4줄·회전기어 제거·전환 메시지) (+ `live/vercel/virtual/…`, 보조: `virt-gearknight-impossible-s3-phase1-rotor.png`·`virt-gearknight-impossible-s3-slash-fired.png`·실시간 전투 `04-gearknight-impossible-battle.png`·모바일 `07-mobile-390-gearknight-impossible.png`)
- 미검증 유지: 사람 직접 플레이·청취 · Android/iOS 실기기 · Firefox/WebKit · 하드웨어 가속 GPU · 물리 120/144Hz · 장시간 생존(가상 rAF 항목은 결정론적 장면 재현·무피격 강제이며 사람 클리어 확률이 아님).

---

## P5 — 문서·GPT 최종 검수·다음 CMD

### 5-1. 결론 요약

- **Beta 6.4.0 라이브 배포 완료** — `origin/main` `1d5b050` → **`de4d931`(P1/P2 하네스·테스트·원자료) → `f8c1fd3`(릴리스)** · Actions **`52174587020` success** · Pages·Vercel 양쪽 33/33 실시간 + 가상 5종 전부 통과 · DB 쓰기 0 · Glitch 0.
- 변경 요약: 쉬움·보통 3단계 회전기어 단독(1대/2대)·4단계 회전 제외 3종 조합, 불능 3단계 270f(4.5초) 2부 시간표(전반 회전기어+던지기 → 후반 던지기+검격+톱니). 수치·판정·속도·예고·통로 0줄 변경, 어려움·불능 S4·폭주·무한 곡선·다른 3보스·음원·기록 0줄.
- 미검증·잔여: 사람 직접 플레이·청취, 실기기, Firefox/WebKit, HW GPU, 물리 120/144Hz, 10분 단일 자연 생존. `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING`(불능 S2가 S3·S4보다 봇 피해 높은 잔여 격차 — S2·S4 추가 조정 없음). `VISUAL_FLICKER_FOLLOWUP_PENDING`·`LONG_RUN_NATURAL_SURVIVAL_PENDING` 유지.
- **GPT 배포 후 최종 검수 판정·다음 CMD**: 아래 §5-3에 기록(스레드 `https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854`).

### 5-2. 피클 보고 요약(스레드 전송 · `docs/GPT_TO_PICKLE.md` 하단 기록)

릴리스/문서 커밋 해시, Actions run ID, P1 13항·P2 6계약·P4 양쪽 16항 결과, 롤백 기준(`af38d23`/`1d5b050` + C→B→A 순서 역변경 절차) 보고.

### 5-3. GPT 배포 후 최종 검수 (2026-12-28 06:4x KST ChatGPT 스레드 · 판정 수신)

- **최종 판정: 합격 · `LIVE_VERIFIED` / `RELEASE_ACCEPTED` / `COMPLETED`** — 2026-12-28 06:4x KST ChatGPT 스레드(`https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854`). 원문: "CLOCK TOWER — CMD-20261225-020 최종 배포 검수 / Beta 6.4.0 최종 검수 합격 / 릴리스 f8c1fd3 · 2026.12.28 06:32:52 KST 배포 완료" · "GitHub에 게시된 릴리스 검증 문서, 양쪽 라이브 검증 JSON, 공격 전환 경계 원자료, 실제 배포 소스 및 Actions 실행 결과까지 조회했다. Beta 6.4.0을 정식 라이브 버전으로 최종 승인한다. 롤백이나 추가 긴급 수정은 필요하지 않다. 기어 나이트의 이번 난이도 개선 작업을 종료하고, 마스터 계획서대로 보이드 전수 QA에 착수하도록 한다."
- 검수 요약(PASS): Pages 33/33 · Vercel 33/33 · 전체 단위 테스트 **6,013/6,013** · frame-pacer 64/64 · 신규 영구 회귀 55/55 · 운영 DB 쓰기 0건 · 후보 A+C 반영·후보 B 잔존 0·270f 전환 경계 13항·영구 회귀 6계약·무한/폭주/불능 S4 digest 일치·기존 3보스 코드 변경 없음·버전·패치노트(Beta 6.4.0·확정 4항·총 39항목). 독립 확인: Actions `#52174587020`(build·deploy success)·릴리스 검증 문서·Pages/Vercel 라이브 검증 원자료. **테스트 기준선 공식 갱신: 22스위트 5,958검사 → 23스위트 6,013검사(`npm test` 체인 포함 확인).**
- 지적·보완: ① 전환 경계 13항 수용 — "회전기어 내부 310표본 최소 22f 확보·동일 조건 자동 회피 피해량 ≤ 기존 불능 S2는 전환 공정성의 유효한 근거. 다만 하네스 배치 시작 위치이므로 모든 자연 플레이 경로로 확대 해석 금지, 보스 부근 빠른 피격은 기존 투척 구조로 신규 결함 아님. 최종 릴리스 검증의 전체 불능 자동 플레이 결과는 기준선·후보 모두 3/6 승리 — 실제 클리어율 개선으로 표현 금지." ② 롤백 절차에 "이후 다른 업데이트가 추가된 시점의 부분 롤백에서는 `package.json` 전체를 과거로 복원하여 관련 없는 변경까지 제거하지 말 것" 주의 추가 확인(§0-3). ③ 기어 나이트 추적 항목 유지: `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING`·`VISUAL_FLICKER_FOLLOWUP_PENDING`·`LONG_RUN_NATURAL_SURVIVAL_PENDING`·사용자 직접 플레이 평가 대기 — 기어 나이트 난이도 추가 조정·회전기어 속도 변경·통로 축소 작업 중단.
- **다음 작업 `CMD-20261225-021` 보이드 전수 QA (`READY_FOR_NEXT_CYCLE` · 기록·보고만, 착수 안 함)** — 기준 Beta 6.4.0 `f8c1fd3` · Tier 2 기존 보스 전수 검증 · 로컬 QA·분석 전용(게임 코드 변경 금지·라이브 배포 없음) · worktree `/workspace/BBS_void_e2e_cmd021` · 브랜치 `tmp/void-e2e-qa-cmd021`. P0 기준선·설계표(`voidBoss.ts`·`voidRender.ts`·`VoidBattle.tsx`·무한모드 곡선, `VOID_QA_MATRIX`·`voidDodge*`·`voidEndless*` 재사용, 기준 23스위트 6,013검사) · P1 공격 패턴 전수(궤도 탄막·공간 압축·특이점/붕괴·중력/공간 변형·난이도별 복합) · P1-A 궤도 탄막 공유 중심점 프레임당 1회 이동 등 특별 회귀 6항 · P1-B 공간 압축 공정성 최우선(압축 전후 크기·최소 안전 영역·표시 vs 판정 경계·충돌 반경 실효 영역·경계/플레이어 속도·연속 회피 경로·최소 압축 유지 시간·해제 후 잔류 판정·모바일 시인성) · P2 4난이도×4단계 지표(실제 보이드 물리 엔진 경로 우선, 고정 이동속도 하네스 금지) · P3 불능 최종 폭주·히든 업적 · P4 무한 1~13+ 사이클(9~12 집중, 10분 단일 자연 생존 합산 보고 금지) · P5 조작·반격·전환·기록·모바일·Web Locks·BGM/타이머 · P6 결과 분류 P0~P3/USER(수치 수정 금지·개선 후보 제출) · 산출물 `docs/VOID_FULL_QA_CMD021_20261228.md`·`docs/data/void-e2e-cmd021/`. 경계: `src/`·`public/`·`package.json`·`origin/main`·DB·음원·다른 보스·Glitch/Root 금지. 원문 요약 `docs/GPT_TO_PICKLE.md` 하단.
