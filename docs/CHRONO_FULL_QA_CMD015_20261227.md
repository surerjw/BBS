# 크로노 전수 QA — 난이도·공정성·패턴 완성도 검증 (CMD-20261225-015)

- 작성: 2026-12-27 KST · CLOCK TOWER 개발·QA 담당 피클 (실제 기록일·검증 시각 2026-12-27 KST 기준, 일부 검증은 2026-12-27 23:xx ~ 2026-12-28 00:xx KST 진행)
- 기준 라이브: **Beta 6.3.6 `46face7`** / 기준 main: **`dd0b226`** (`git fetch origin` 후 `origin/main` = `dd0b226` 확인, 2026-12-27 23:2x KST)
- 격리 worktree: `/workspace/BBS_chrono_e2e_cmd015` · 브랜치 `tmp/chrono-e2e-qa-cmd015` (기준 `dd0b226`)
- 작업 유형: **전수 테스트·계측·결함 분류 전용. 게임 코드 0줄 변경** (`src/`·`public/`·`package.json`·버전 표기·음원 diff 0), DB/Supabase/Vercel/GitHub 설정·env 변경 0, **`origin/main` push·라이브 배포 0**, 기존 worktree 미수정.
- 산출물: 이 문서 · 원자료 `docs/data/chrono-e2e-cmd015/` (`p1/`·`p2/`·`p3/`·`p4/`·`browser/`·`p5/`·`p6/`) · 신규 하네스 `scripts/chronoE2e*.{ts,mjs}` (하단 §7).

---

## 0. 결론 요약

| 영역 | 결과 |
|---|---|
| **P0 설계 기준표** | `BossBattle.tsx`·`bullets.ts`·`chronoCurve.ts`·`counter.ts`·`render.ts`·`achievementTrackers.ts`·`achievements.ts`·`bestRecords.ts`·`modes.ts`에서 정리(§1). 설계값과 코드 차이는 아래 P3-1(HUD 표기) 1건 외에는 의도된 값으로 확인. |
| **P1 4패턴 완성도·공정성** | 시곗바늘·모래시계·방사형·검격 모두 예고·판정 위치 일치, 보이지 않는 공격 피해 0/13피격, 연출 OFF에서도 스폰 타임라인 완전 동일, 정상 이동으로 회피 경로 존재(§2). 검격 판정 폭이 표시선보다 ±6px 넓음(P3-3). |
| **P2 16구간 계측** | 4난이도×4단계 52개 (난이도·단계·패턴) 조합 × 정적 2시드 × 봇 6반응지연×2시드 = 정적 104런·봇 624런(§3). **회피 불가(0px 여유) 프레임 0** — 16구간 전부 최소 회피 통로 ≥ 85px(24px 격자 표본). 난이도 역전은 impossible 4단계 단독 창 1건(P2-2, 폭주가 뒤따라 실질 난이도는 최상). **이동 없이(정지+완벽 반격) 전체 판 클리어: 쉬움 13/30(43%)·보통 6/30(20%)·어려움 1/30(3.3%)·불가능 0/20**(§3.5, P2-1). |
| **P3 불가능 최종 폭주** | 예고 120f(공격 스폰 0) · 본 공격 1,320f · 총 1,440f(+시작 히트스톱 7f = 1,447프레임) · 마지막 반격 → 승리 4/4 반격, 자연 자동 플레이 6판 중 5승(1패는 HP1 폭주 중 피격). HP1 히든 업적: 폭주 진입 HP 1 강제 시 승리 2/2에서 `chrono.hp1RampageClear` 지급·표시·저장 확인, HP 2 강제 3승에서는 미지급(§4). |
| **P4 무한모드** | 무피격 가속 1→15사이클: 12사이클 표·13+ 회전·역행 180f·12클리어 1회 지급 모두 일치(N=15사이클 40,571f = 676.2s 게임시간). **실제 시간(실 rAF) 자동 플레이 3구간×280초 = 840초(14분)** — 59.7~59.9 FPS, 자연 3판(4~5사이클, 최고 183.9s), 배열·힙·DOM 상한 유지, DB 요청 0. 실제 컴포넌트 가상 rAF로 1→13 전이 tick 일치(§5). |
| **P5 반격·모바일** | 기존 증거(`chronoCounterBoundaryQa` 5/5·`chronoCounterConsumeQa` 20/20(크로노+회귀)·`chronoPauseQa` 12/12·`inputStuckQa` 31/31) 6.3.6 빌드에서 재확인 + 부족분(이동 속도·대각선·WASD·반격 경계 121/122/54·미스 후 재개·조이스틱 드래그/해제/겹침·가로 전환·320/390 HUD) 신규 시험 통과(§6). |
| **P6 결함** | **P0·P1 없음.** P2 게임성 후보 2~3건, P3 표시·일관성 4건, USER(사람 체감) 대기(§7). 정적 기준선 typecheck 0·eslint 0 errors(기존 경고 1)·단위 22스위트 **5,958검사**·frame-pacer 64/64·빌드 성공·음원 SHA 불변·glitch 0·DB 0. |

---

## 1. P0 — 크로노 현재 설계 기준표 (코드 사실)

### 1-1. 플레이어 (`BossBattle.tsx`)

| 항목 | 값 | 근거 |
|---|---|---|
| 최대 HP | 5 (`PLAYER_MAX_HP`) | `BossBattle.tsx:81` |
| 이동 속도 | 보스 턴 **2.6 px/f** · 반격 턴 **4.2 px/f** · 입력 벡터 정규화(대각선 이득 없음, 8방향+정지) | `BossBattle.tsx:1063-1080` |
| 충돌 판정 반지름 | **7 px** (`hitsPlayer(b, x, y, 7)`) | `BossBattle.tsx:978` |
| 피격 무적 | **90f**(피격 프레임에 90 설정 후 같은 프레임 -1 → 다음 89프레임 무적) | `damagePlayer` |
| 피해량 | 일반 탄 1 · `heavy`(혼합 조준탄) 2 · 검격 2 | `BossBattle.tsx:979, 964` |
| 이동 클램프 | 14 ~ 466 (480 아레나) | `BossBattle.tsx:1078-1079` |
| 시작 위치 | (240, 410) · 보스 (240, 110) | `BossBattle.tsx:194, 196` |
| 탭 숨김·blur·가로 전환 | 자동 일시정지 + 잔여 입력 0, 복귀(계속하기/세로 복귀) 시 **무적 90f** | `pauseIfPlaying`/`resumeRun` |

### 1-2. 개별 탄환 (`bullets.ts` `spawnAttack` · `stepBullets`)

`sp = stageSpeed(stage) × difficultySpeed(difficulty)` = `(1 + (stage-1)×0.12) × {easy 0.8, normal 1.0, hard 1.2, impossible 1.25}` (무한모드는 difficulty=`impossible`, stage=표의 `intensity` 1~4).

| 탄환 | 종류/색 | 반지름 | 생성 위치 | 속도(×sp) | 수명/제거 | 비고 |
|---|---|---|---|---|---|---|
| 시곗바늘 `hands` | `hand` 금색 | 8 | x=-20 또는 500, y=rand(40,440) | vx 1.9~2.6, vy=sin(패턴tick×0.05+i)×1.2 **상수** | ±60 화면 밖 | 수가 난이도·단계별(§1-4). 교차 쌍(2발): 어려움 3단계+·보통 4단계+·불가능 전 단계, 80tick마다 기울기 반전, vx 2.05 / vy ±1.15 |
| 모래시계 `hourglass` | `sand` 보라 | 9 | 불가능은 항상 위(y=-20), 그 외 progress<0.5 위 / ≥0.5 아래 | 1.8(불가능 1.85), vx 불가능 ±0.15·그 외 ±0.6 | `bounces`: 불가능 1·3단계+ 2 / 그 외 1 → 벽 반사 후 화면 밖 제거 | 추적(homing) 없음(`homing:0`) |
| 방사형 `radial` | `gear` 청록/적/금 | 7~8 | 보스 (240,110) | 링0 1.7(불가능 1.55)·링1 1.25(1.2)·불가능 링2 0.92·링3 1.32 | ±60 | 홈 없음. 불가능·어려움 3단계+: 반대 회전 다중 링(불가능 4단계 3링) |
| 검격 `blades` | 경고선 → 발사 | 띠 `width 26`, 판정 반폭 **19**(=26/2+6) | h: y=pos, v: x=pos (대각 d1 `y=x`, d2 `x+y=480`) | 즉발(타이머 0 시 1프레임 판정, 이후 14f 잔광) | `fired` 후 재판정 없음, 14f 뒤 미표시 | 위치·각도는 예고선과 동일, 판정 띠만 ±6px 넓음(P3-3) |
| 혼합 조준탄 `mixed`(비불가능) | `heavy` 진홍 | 10 | 보스 | 2.8×sp, 발사 순간 플레이어 조준 | ±60 | 피해 2 |

### 1-3. 공격 구간·전이 (`BossBattle.tsx`)

| 항목 | 값 |
|---|---|
| 일반(easy/normal/hard) 공격 창 | **450f**(7.5s) × 4단계, 단계 사이 반격(270f) |
| 불가능 공격 창 | **540f**(9s) × 4단계 → 4단계 종료 후 **최종 폭주 120f 예고 + 1,320f 본 공격(총 1,440f)** → 마지막 반격 |
| 웨이브 간격(비무한) | `round(max(96 − 단계×8, 64) × (불가능 540/450))` → 일반 88/80/72/64f, 불가능 106/96/86/77f. 스폰 조건 `patternTick % interval === 1` (patternTick 1부터) |
| 패턴 선택 `pickAttack` | 불가능=항상 `mixed`. 그 외 1단계 `[hands,radial,hourglass]`, 2단계+ `blades` 추가, `mixed`는 어려움 3단계+·보통 4단계+(직전 패턴 제외 균등) |
| 불가능 `mixed` 조합 | 1단계 hands+radial · 2단계 hands+hourglass · 3단계 radial+hourglass+blades · 4단계 hands+hourglass+blades |
| 비불가능 `mixed` | `hands/radial/hourglass`를 tick%3으로 교대 + 3단계+ & floor(tick/64)%2===0이면 blades + 매 웨이브 heavy |
| 반격 후 900ms 전환 | `scheduleNextAttack(…, 900ms)` — 그동안 overlay는 `bossTurn`(ref 직접 대입), `patternTick`·`attackTimer` 계속 진행(§7 P3-2 전환 스필) |
| 반격 기회(반격 턴) | `COUNTER_WINDOW=270f`(4.5s). `progress = 1 − timer/270`, **완벽 구간 progress 0.55~0.80 → timer 54~121 포함(68f)** · timer 122~270 정상 · timer 0 타임아웃(미스). 타임아웃 시 일반 모드는 곧바로 보스 재공격(같은 단계), 무한모드는 42f 뒤 4단계 |
| 승리 | 반격 적중 4회(`BOSS_HITS_TO_WIN=4`, bossHits 1→2→3→4단계, HP 16→12→8→4→0) |
| 히트스톱(freeze) | 화면 연출 ON일 때만: 페이즈 전환 4f, 폭주 시작 7f, 완벽 반격 7f. OFF면 freeze 없음(스폰 타임라인은 동일 — §2.5) |

### 1-4. 난이도·단계별 탄 수 (`spawnAttack` 원문 계산)

| 난이도 | hands n | radial count / rings | hourglass n | blades |
|---|---|---|---|---|
| easy(0.8) | 2+stage | 5+stage / 1링(3단계+ 2링) | 1+stage | min(stage,2)개, timer=max(60−8×stage,30) |
| normal(1.0) | 3+stage | 7+stage / 1→2→3링(2/3/4단계) | 2+stage | min(1+stage,3)개, +4단계 대각 1 |
| hard(1.2) | 5+stage | 6+stage / 2링(3단계+), 3링(4단계) | 3+stage | min(1+stage,3)개, +3단계+ 대각 1 |
| impossible(1.25) | 4+stage (+교차 2) | 8+stage × 2~3링 | 3+stage (4단계 5) | 3단계+: 48f(4단계 36f) 주기 h+v(+확률 3번째), 대각 3/4단계 삽입 |

### 1-5. 폭주 (`rampage`)

- 시작: 불가능 4단계 창 종료(`attackTimer<=0`) & `!rampageStarted` → `startRampage()`: **기존 탄환·경고선 비움**, `attackDuration=1440`, `patternTick=0`, 히트스톱 7f, 히든 업적 트래커에 진입 HP 1회 캡처.
- 예고: `patternTick 1~120`(2초) — 스폰 없음, 수축 링·눈금 24개·붉은 테두리. **첫 스폰은 patternTick 211(예고 종료 91f 뒤 = 시작 3.52초)**.
- 본 공격: `attackTimer` 1440까지. 스폰 `patternTick % interval === 1`, interval = elapsed<1020 ? 105 : 110 (`elapsed = patternTick−120`). 조합: elapsed<300 hands+radial(2웨이브) → <600 hourglass(3) → <1080 blades(4) → 이후 4종 전부(3).
- 종료: `attackTimer<=0` → `beginPlayerTurn()`(270f 반격) → 적중 시 `bossHits=4` **승리**. 적중 시 `evaluateChronoAchievement(hpAtRampageEntry===1 && difficulty impossible && victory)` → `chrono.hp1RampageClear`「시간의 틈새」.

### 1-6. 무한모드 (`chronoCurve.ts`)

- 1~12사이클 명시 표(조합 A=hands·B=radial·C=hourglass·D=blades / 창 길이 450→630f / 강도(intensity) 1~4 / 웨이브 간격 96→78f). 13+는 12사이클 수치(630/78/4) + `POST12_ROTATION=[AB, BCD, ACD]`를 `(cycle−13+단계−1)%3`로 회전, 4단계는 ABCD 고정. 탄속 배율 1.00 고정.
- 흐름: 1·2단계 종료 → 즉시 다음 단계(필드 유지) · 3단계 종료 → 반격 1회(사이클당 1회, 성공·미스 모두 4단계, 홀드 54f/42f) · 4단계 종료 → `endCycle`(탄·경고선 비움, 역행 180f, `reversalArmed`) → `completeReversal`에서만 cycle+1·stage 1(중복 증가 잠금).
- **12사이클 4단계 창 종료 순간** `chrono.cycle12.cleared`「영원의 지배자」1회 지급(metric `cycle12SurvivalMs`, threshold 12), `cycle12ClearedRef`로 중복 방지.
- 무한모드 승리 없음, 패배 시 `submitRun({bossId:'chrono', mode:'endless', difficulty:'impossible', outcome:'defeat', survivalMs, hpLeft:0, cycle, stage, reachVersion:2})`(로컬 최고 기록만, DB 미사용). `formatReach` 신규 표기 `${cycle}사이클 ${stage}단계`.

### 1-7. 기록·업적

| 항목 | 내용 |
|---|---|
| 생존 시간 | 게임 루프가 실제 진행한 프레임(`clockRef`, inPlay && !frozen만) × 1000/60 ms. 폭주/전환(고정) 프레임·히트스톱·일시정지 제외. |
| 일반·불가능 | 승리·패배 시 `saveRecord`(Supabase `clock_tower_records`) 호출 — **env-less 빌드에서는 supabase=null로 네트워크 요청 자체가 없음**(QA에서 `**/rest/v1/**` 차단·0건 확인). |
| 무한 | `bestRecords` 키 `chrono:endless:impossible:survival`(localStorage `clocktower.records.best.v1`), Web Locks로 다중 탭 직렬화. 결과 화면·타이틀「최고 생존 기록 · 무한모드」에 표시. |
| 업적 | `clocktower.achievements.v1` (localStorage). `chrono.hp1RampageClear`(불가능·폭주 진입 HP 정확히 1·승리·연습 제외), `chrono.cycle12.cleared`(무한 12사이클 4단계 종료, 1회). 재획득 시 지표가 좋을 때만 갱신. |
| 설계값-코드 차이 | ① HUD 「도달」이 `formatReach(..., reachVersion 미전달)` → 2사이클부터 "N사이클 4단계 · 구 기준"로 오표기(**P3-1, 실제 결함**). ② 검격 판정 반폭 19 vs 표시 13(의도 여부 확인 필요, P3-3). ③ 그 외 수치·전이는 문서(`CHRONO_ENDLESS_CYCLE_DESIGN_20261211.md` D1~D6)와 코드 일치. |

---

## 2. P1 — 기본 4패턴 완성도·공정성

원자료: `docs/data/chrono-e2e-cmd015/p1/patterns.json` (스크립트 `scripts/chronoE2eP1Patterns.ts`)

### 2-1. 패턴별 측정 (ghost 필드 전개, 8px 격자)

| 패턴 | 측정 | 결과 |
|---|---|---|
| **시곗바늘** | 도달 범위·간격·안전 공간 | easy S1: vy ±0.95, 최대 수직 표류 277px, 450f 동안 탄이 스친 격자 비율 **51.6%**, 가장자리 띠(≤38px) 피격 비율 1.1~2.2%. hard S4: vx ±4.24·vy ±1.94, 표류 312px, **97.6%** 커버. 불가능 S4: vx ±4.42, 표류 330px, 96.8% 커버. → 상·하·좌·우 가장자리에도 탄이 도달(상수 vy 표류), easy에서는 가장자리 띠가 상대적으로 안전. |
| **모래시계** | 하강/상승 전환 시점·충돌 반경 | easy S1: 위 6/아래 6발(웨이브 progress 0.002→0.98, 0.5 기준 전환), 반사 4회. normal S2: 12/12, 반사 12. hard S4: 28/28, 반사 49. **불가능**: 전부 위에서(아래 0발) — 1단계 24발 반사 24(1회), 3단계 28발 반사 36(2회: 아래→위→아래), 4단계 40발 반사 55. 반지름 9 일정. 회피 가능성: 전 구간 봇 생존(§3). |
| **방사형** | 확산 범위·중앙/가장자리 압박 | easy S1 36발(최대 동시 19, 링 간 최소 각도 간격 60°) → normal S2 108발(53, 20°) → hard S4 240발(95, 0.12°) → 불가능 S3 154발(52, 0.88°)/S4 288발(94). 피격 표본 중 중앙(보스 100px 이내) 비중 44%→33%, 가장자리 56%→67%. **ever-hit 비율**: easy 43% → 불가능 93~99.6%(중앙 100%). → 단계가 오를수록 링 간격이 겹쳐 전장을 덮음. |
| **검격** | 예고 위치=판정 일치·대각선·연속 간격 | 4방향(h/v/d1/d2) 모두 **경계 판정 정확**: 반폭 19.0 미만 true / 19.01 이상 false(x·y·대각 위치 모두). 표시선 `lineWidth 26`(반폭 13) 기준으론 18.99 샘플이 `drawnInside=false` → **판정이 표시선보다 반폭 6px 넓음**. 경고 지속: easy S2 첫 타이머 43f, normal/hard S4 29~33f, 불가능 S1 53~125f·S3 39~55f·S4 37~58f. 동시 경고 최대 4개. 창 종료 시 미발사 경고는 정리(반격 턴 진입 시 비움). |

### 2-2. 공정성 기준 판정

| 기준 | 결과 | 근거 |
|---|---|---|
| 예고 위치=판정 일치 | **PASS**(위치·방향 완전 일치, 폭만 +6px) | 2-1 검격, `BossBattle.tsx:959-964` |
| 화면에 안 보이는 공격으로 피해 없음 | **PASS** | 비회피 드리프트 6런에서 실제 피격 13건 모두 피격 직전 탄환 중심이 아레나+반지름 안, 검격은 모두 발사 전 경고선 존재(최소 29f 이상 표시). `invisible=0`. |
| 정상 이동으로 회피 경로 존재 | **PASS**(자동 회피 기준) | §3 봇: 전 16구간 창 생존, 불가능 자연 전체 판 6판 중 5승. ※ 사람 회피 가능성 판단 아님. |
| 이전 공격 잔존 중 다음 공격이 공간을 완전 차단하지 않음 | **PASS** | 모든 창에서 최대 여유 > 0(최소 회피 통로 24px 표본 ≥ 85px). 무한모드 단계 전환(필드 유지) 창 포함 §5.3. |
| 시작/종료/정리 프레임 일관 | **부분**(P3-2 전환 스필) | 창 종료 시 반격 턴/역행/폭주 시작에서 탄·경고선 비움 확인(폭주 진입 시 bullets 0·blades 0). 단, 비무한에서 반격 후 900ms 대기 중 옛 패턴 1웨이브가 스폰되어 다음 단계 시작 필드에 남음(60fps에서만). |
| 연출 OFF에서도 회피 정보 보존 | **PASS** | `fxFreeze=false`에서도 불가능 S3 창 540f 스폰 patternTick `[1,87,173,259,345,431,517]`·탄/경고 수 완전 동일. `fxEnabled()`는 흔들림·플래시·충격파·히트스톱만 끄고 탄환·경고선·반격 게이지·폭주 예열 링/눈금은 그리기 경로에 그대로 존재(코드 확인). |

---

## 3. P2 — 4난이도 × 4단계 = 16구간 계측

원자료: `segments.json`(52 패턴행·16 구간요약·68 findings) · `static-raw.json`(시드별 스폰 타임라인) · `verify.json`(정지 전체 판 30시드·전환 스필·4px 재확인). 스크립트 `chronoE2eP2Report.ts`·`chronoE2eP2Verify.ts`.

**방법**: ① 정적(ghost: 피격·탄 제거 없음) — 8px 격자(3,249점)에서 매 프레임 탄환 위협(플레이어 반지름 7 포함)과 최소 회피 통로(24px 격자 완전 탐색 `coarseMaxClearance×2`), 고정 안전지대(전 창 무피격 격자점), 정지 피격 수(90f 무적·HP5 규칙 적용). 시드 9101·9202. ② 봇 — 빔 탐색 lookahead(h18·beam14·cap24·wallWeight0.5, 반응 지연 0/6/12/18/24/30f = 새 탄환·경고선을 인식하기까지의 프레임; 경고선은 인식 즉시 띠 밖으로 이동; 미래 스폰 예지 없음). 시드 7101·7202. **봇 성공률은 사람 클리어 확률이 아니다.**

### 3-1. 16구간 요약 (난이도·단계별, 패턴 풀 전체 집계)

| 구간 | 패턴 풀 | 최대 동시 탄환 | 위협 면적 최대 | 최소 회피 통로 | 봇 피해/60s (r0) | 봇 피해/60s (r12) | 봇 피해/60s (r24) | 정지 피해/60s 최악 | 고정 안전(무피격) |
|---|---|---|---|---|---|---|---|---|---|
| 쉬움 S1 | hands/radial/hourglass | 19 | 4.2% | 198px | 0 | 0 | 0 | 8 | 전 패턴 존재 |
| 쉬움 S2 | +blades | 23 | 6.8% | 191px | 0 | 0 | 0 | 8 | 전 패턴 존재 |
| 쉬움 S3 | +blades | 58 | 11.3% | 136px | 0 | 0 | 0 | 16 | 전 패턴 존재 |
| 쉬움 S4 | +blades | 66 | 12.9% | 133px | 0 | 0 | 1.0 | 24 | 전 패턴 존재 |
| 보통 S1 | hands/radial/hourglass | 24 | 5.6% | 203px | 0 | 0 | 0 | 8 | 전 패턴 존재 |
| 보통 S2 | +blades | 53 | 10.7% | 161px | 0 | 0 | 0 | 16 | 전 패턴 존재 |
| 보통 S3 | +blades | 61 | 11.6% | 138px | 0 | 0 | 1.0 | 16 | 전 패턴 존재 |
| 보통 S4 | +mixed | 106 | 17.4% | 85px | 4.0 | 4.0 | 4.8 | 24 | 전 패턴 존재 |
| 어려움 S1 | hands/radial/hourglass | 24 | 7.8% | 187px | 0 | 0 | 0 | 8 | 전 패턴 존재 |
| 어려움 S2 | +blades | 42 | 10.8% | 143px | 0 | 0 | 0 | 16 | 전 패턴 존재 |
| 어려움 S3 | +mixed | 53 | 13.6% | 145px | 4.0 | 4.0 | 4.0 | 16 | 전 패턴 존재 |
| 어려움 S4 | +mixed | 95 | 17.5% | 90px | 8.1(9/10생존) | 7.3 | 10.1(8/10) | 24 | 전 패턴 존재 |
| 불가능 S1 | mixed(hands+radial) | 60 | 13.1% | 133px | 3.3 | 3.3 | 3.3 | 24 | 존재 |
| 불가능 S2 | mixed(hands+hourglass) | 49 | 15.6% | 133px | 3.3 | 3.3 | 3.3 | 24 | 존재 |
| 불가능 S3 | mixed(radial+hourglass+blades) | 80 | **18.5%** | **113px** | **6.7** | 6.7 | 6.7 | **32** | 존재(1.6%, 4px) |
| 불가능 S4 | mixed(hands+hourglass+blades) | 64 | 17.5% | 132px | **0** | 0 | 0 | 32 | 존재(0.7%, 4px) |

- 위협 면적 = 창 내 최대 프레임에서 "탄환+플레이어 반지름 7 원"에 닿는 격자 비율. 검격은 발사 프레임에만 적용되는 별도 띠(최대: 보통/어려움 S2·S3·S4 26.3%, 보통 S4 mixed 34.3%, 어려움 S4 mixed 36.6%, 불가능 S3 27.4%·S4 26.3%) — 표의 "최대 동시 탄환"은 검격-only 패턴에선 0(탄환 없음).
- 봇 생존: 위 표의 피해/60s가 0이 아닌 구간을 제외하면 전부 2/2 생존. 어려움 S4 mixed는 r0 1/2·r24 0/2 실패(창 내 5발 이상 피격 → HP0)로 **비불가능 최난도**(heavy 17·sand 8 등).
- 피해 원인(봇 누적): 불가능 S1 `gear`(방사형) 6, S2 `hand` 6, S3 `sand` 12, S4 없음. 어려움 S4 mixed `heavy` 17·`sand` 8·`hand`·blade 등. 보통 S4 mixed `heavy` 9·`sand` 4·`blade` 5. → **불가능 S1~S3의 주된 피해원은 모래시계·방사형**, S4는 정지 기준 시간당 피해가 가장 높지만(32/60s) 회피 봇 피해는 0.

### 3-2. 난이도 역전·단계 하락 탐색 결과

| 검사 | 결과 |
|---|---|
| 같은 단계 impossible < hard? | S1~S3 정상(impossible > hard). **S4는 역전 플래그**: threat 17.5% vs 17.5%(동률), 봇 r0 0 vs 8.1/60s, r12 0 vs 7.3 → **불가능 4단계 단독 창이 어려움 4단계보다 쉽다**(P2-2). 단, 불가능은 이 창 직후 1,440f 폭주가 이어짐(§4: 위협 최대 30.6%·최소 통로 102.8px·봇 평균 1.5피해/폭주) → **폭주 포함 실질 난이도는 불가능 4단계가 최고**. |
| 단계 상승 곡선 | 쉬움·보통·어려움: 위협·봇 피해 모두 단조 상승(통로만 어려움 S2→S3 143→145px 미세 상승=사실상 동일). **불가능 S3→S4**: 위협 18.5→17.5%, 통로 113→132px, 봇 6.7→0, 정지 피해 동일 32/60s → 하락(위 P2-2와 동일 원인). |
| 회피 불가 중첩(0px) | **0건** (16구간 104 정적런·624 봇런; 최소 통로 85px=보통 S4 radial). |
| 고정 안전지대 | 모든 창에 "전 창 무피격" 격자점 존재(탄환 위협이 4~19%이므로 기하학적으로 당연). 4px 격자(총 **12,996점**) 재확인: **불가능 S3 213/12,996(1.6%, 예: x458~466·y74 부근), S4 92/12,996(0.7%, 모서리 (458,14)·좌벽 (14,50) 등), 어려움 S4 60/12,996(0.46%), 보통 S4 112/12,996(0.86%), 쉬움 S1 hands 6,011/12,996(46.3%, 상·하·좌·우 띠)** — 단일 시드 기준이며 시드마다 위치가 바뀐다. 정지 생존(HP5·90f 무적, 피격 0 아님) 위치는 더 많다: 불가능 S1 2,757/3,249(85%)·S2 2,695(83%)·S3 1,747(54%)·S4 1,762(54%). |

### 3-3. 4px 고정 안전지대 재확인 (`verify.json.fixedSafeFine`)

4px 격자 총점 12,996(40~466을 4px 간격) 기준. 불가능 S3: 213/12,996점(1.64%) — 우상단 (458~466, 74) 부근. 불가능 S4: 92/12,996점(0.71%) — (458,14) 모서리·좌벽 (14,50). 어려움 S4 mixed 60/12,996점(0.46%). 보통 S4 mixed 112/12,996점(0.86%). 쉬움 S1 hands 6,011/12,996점(46.25%). 모두 "창 하나·시드 하나"의 무피격 위치이며, 위치는 벽·모서리 쪽이다. (2026-12-28 GPT 검수 지적 반영: 초판에서 분모를 6,011로 잘못 적었음 — 6,011은 쉬움 S1 hands의 안전점 수이며 4px 격자 전체는 12,996점이다. 비율 1.6%/0.7%/0.5%/0.9%/46.3%는 12,996 기준으로 계산된 정확한 값.)

### 3-4. 반응 지연별 자동 회피 요약

- 반응 지연 0/6/12/18/24/30f에서 봇 피해는 대부분 동일(경고선·느린 탄이 주 위협이고, 0.5초 지연으로도 회피 가능한 여유). 지연의 영향은 **어려움 S4(mixed): r0 8.1 → r30 11.3/60s**, 보통 S4 4.0→8.2, 어려움 S3 4.0→5.6, 쉬움 S4 0→4.0에서만 나타남. 불가능 S1~S4는 r0~r30 동일(3.3/3.3/6.7/0) — 봇 실패가 지연이 아닌 밀집 구간(모래시계 다중 반사·방사형 링) 때문.
- 봇 경로 이동량(창 450~540f 평균): 쉬움 S1 radial 29px(거의 정지로 통과) ~ 어려움 S4 mixed 528px·불가능 S2 634px. → 단계·패턴에 따라 요구 이동량 편차 큼.

### 3-5. "이동하지 않아도 통과하는 고정 안전지대" — 정지 전체 판 시험 (`verify.json.idleByDiff`)

시작 위치 (240, 410)에서 **이동 입력 0**, 반격만 자동 완벽(타이머≤90)으로 전체 판(4단계+반격) 실행:

| 난이도 | 시드 수 | 승리 | 승률 | 평균 피격 수 |
|---|---|---|---|---|
| 쉬움 | 30 | **13** | **43.3%** | 3.7 |
| 보통 | 30 | **6** | **20.0%** | 3.57 |
| 어려움 | 30 | **1** | **3.3%** | 4.27 |
| 불가능 | 20 | 0 | 0% | 4.65 |

- **실제 컴포넌트 교차 확인**(가상 rAF, `browser/t6-easy-idle-fullrun.json`): 쉬움에서 이동 없이 4시드 중 1승(tick 2692, 남은 HP 1, 피격 3회, 반격 4회 — "승리!" 오버레이 확인). → Node 하네스와 방향 일치.
- 해석: 쉬움은 "패턴 학습" 설계상 여유가 크므로 일부 의도 범위일 수 있으나, **보통 20%·어려움 3.3%**는 "이동 없이도 통과" 가능한 시드가 존재함을 뜻한다(P2-1). 게임 코드 변경 0, 수치 조정 없음 — GPT 검수에서 게임성 후보로 다룰지 결정 필요.

### 3-6. 전환 스필 — 반격 후 900ms 대기 중 잔여 스폰 (`verify.json.spill`·`spillCarry`)

- 원인: `attackBoss`가 `overlay='bossTurn'`·`attackTimer=450`으로 두고 900ms `setTimeout`을 예약하는 동안, 메인 루프가 `patternTick`을 이어서 올리며 **이전 공격 종류**로 스폰한다(새 단계의 `interval`·`stage`가 적용됨). `startBossTurn`은 `patternTick`만 0으로 되돌리고 필드의 탄환은 비우지 않는다.
- 측정(60fps=54대기프레임): easy/normal/hard **patternTick 481(대기 31프레임)에 hands 1웨이브(4/5/7발, stage 2 강도)**, 불가능 **patternTick 577(대기 37프레임)에 mixed 13발(stage 2 강도)**이 스폰되고, **다음 단계 시작 프레임에 그 탄환이 그대로 남아 있음**(bulletsAtStageStart 4/5/7/13). 30fps 상당(27프레임)·0프레임 대기에서는 **스폰 0** → 장치 프레임 수에 따라 달라지는 비결정적 동작.
- 대기 중 피격: 측정한 12런에서 0건. 불가능 후속 대기(2·3→다음 단계)는 간격상 60fps에서 스폰 없음(간격 86·77→다음 웨이브가 대기 창 밖).

---

## 4. P3 — 불가능 최종 폭주 검증

원자료: `docs/data/chrono-e2e-cmd015/p3/rampage.json`, 브라우저 `browser/t1-impossible-natural.json`·`t2-impossible-hp1-achievement.json`. 스크립트 `chronoE2eP3Rampage.ts`.

### 4-1. 폭주 타임라인 (ghost 격리 창, 시드 5101)

| 항목 | 값 |
|---|---|
| 창 길이 | 1,440f (예고 120 + 본 공격 1,320). 실제 전투에서는 시작 히트스톱 7f가 더해져 1,447프레임(브라우저 T1: rampageSpan **1447**) |
| 예고(1~120) | 스폰 **0** · 최대 탄환 0 · 위협 0 |
| 첫 공격 | patternTick **211** (elapsed 91 = 예고 종료 1.52초 뒤, 폭주 시작 3.52초 뒤) — hands+radial 46발 |
| 스폰 12회 | elapsed 91·196 (hands+radial 46발×2) → 301·406·511 (hourglass 5발×3) → 616·721·826·931 (**blades 3~4개×4**) → 1091·1201·1311 (**4종 51발+blades 3~4×3**) — interval 105→elapsed≥1020부터 110 |
| 구간별(격리) | early(0–5s) 최대 탄 85·위협 17.7%·통로 123.9px / mid1(5–10s) 50·9.9%·190.8px / mid2(10–18s) 15·19.4%·311.7px / late(18–22s) **120·30.6%·102.8px** · 고정 안전점 late 34(1%) |
| 종료 처리 | 4단계 창 종료 시 기존 탄환·경고선 **0으로 비움**(브라우저 T1: bulletsAtRampageEntry 0·unfiredBlades 0) → `beginPlayerTurn` → 마지막 반격 |

### 4-2. 폭주 자동 회피

| 조건 | 시드 | 결과 |
|---|---|---|
| HP 5, 반응 0/6/12/18/24/30f (각 4시드) | 5201~5204 | **전부 생존 16/16**, 평균 피격 1.5(최대 2) — mid2(blades 구간) 1, late 1, early 1 분포 |
| HP 1, 반응 0/12/24 (각 6시드) | 5201~5206 | 생존 **0/18** (평균 1발 이상 피격 → 즉시 패배) → HP1 폭주 통과는 사실상 무피격 요구 |
| 불가능 전체 경로 자연 자동 플레이 (HP5) | 5301~5306 | **5승 1패**. 승리 5판 모두 반격 4/4(전부 완벽), 폭주 진입 tick 2874, 폭주 진입 시 탄환 0, 폭주 종료 patternTick 1440(폭주 1,447f), 마지막 반격 tick 4501(폭주 종료+180f), **승리 즉시**. 패배 1판(5306)은 폭주 진입 HP1에서 late 피격 1회 |
| 브라우저 실제 컴포넌트 가상 rAF T1 | 0x9e3779b9 | **승리 tick 4499**, 반격 4회(121·122·54 등 경계 포함), 폭주 진입 2871, 첫 폭주 탄 3089(진입+218 = 히트스톱 7 + 예고 120 + 91), 폭주 종료 4318(스팬 1447), 마지막 반격 4498→승리 4499. 메시지 8종(페이즈·폭주 경고·시간 붕괴) 확인. Node 시뮬과 ±3tick 이내 일치. DB 0·오류 0. |
| 중복 진입 방지 | 전 런 | rampageEntries 길이 = 1 (전 런). `rampageStarted`로 재진입 없음 |
| 히든 업적(엔진) | 강제 HP1 8시드 | 승리 2판 모두 `hpAtRampageEntry=1→hp1Eligible=true`(폭주 피격 0). HP2 강제 4시드: 승리 3판 모두 `hp1Eligible=false`. 순수 함수 경계: hp1+승리+불가능 true / hp2 false / 패배 false / hard false / 연습 false / null false, 트래커 첫 캡처만 유지(1→3 입력 시 1). |
| 히든 업적(실제 컴포넌트, HP1 강제) | T2 시드 1회차 | **승리**: `clocktower.achievements.v1`에 `chrono.hp1RampageClear` {difficulty:'impossible', metric:{key:'hpAtRampageEntry', value:1, threshold:1}, run:{survivalMs:74300, cycle:1, stage:4, outcome:'victory'}} 저장, 결과 화면 "히든 업적 · 시간의 틈새" 표시, DB 요청 0·오류 0. |

---

## 5. P4 — 크로노 무한모드 장시간 검증

원자료: `docs/data/chrono-e2e-cmd015/p4/endless.json` · `realtime-natural-{1,2,3}.json`, 브라우저 `browser/t3-endless-cycle13.json`·`t4-endless-records.json`. 스크립트 `chronoE2eP4Endless.ts`, `chronoE2eBrowserVirtualQa.mjs`, `chronoE2eEndlessRealtime.mjs`.

### 5-1. 자연 진행(봇, 피격·무적 실제 적용, 가속)

| 봇 | 시드 | 결과 | 생존(게임시간) | 도달 | 반전 | 기록(제출 payload) |
|---|---|---|---|---|---|---|
| h18b14 | 6101~6104 | 패배 4/4 | 136.6~144.0s | 4사이클 3단계 | 3회(1→2 @f2341, 2→3 @f4716, 3→4 @f7181) | survivalMs 136600~144017 · cycle4 · stage3 · hpLeft0 · defeat |
| h24b18 | 6101~6102 | 패배 2/2 | 128.0~140.6s | 4사이클 2~3단계 | 3회 | 동일 형식 |

→ 자연 진행으로 1→13 전이는 봇 HP 한계(5HP·회복 없음, 사이클 3~4에서 5피격)로 미도달. **봇 13사이클 도달을 사람 클리어로 기록하지 않는다.**

### 5-2. 무피격(ghost) 가속 1→15사이클 — 전이·규칙·자원

- 사이클 진입: 1→2 f2341, 2→3 f4716, 3→4 f7181, 4→5 f9676, 5→6 f12261, 6→7 f14876, 7→8 f17551, 8→9 f20286, 9→10 f23081, 10→11 f25906, 11→12 f28791, 12→13 **f31736**, 13→14 f34681, 14→15 f37626. 15사이클 총 40,571f = **676.2s** 게임시간(11.27분). 사이클 길이 2,341(1)→2,945f(12~15).
- **12→13 클리어**: `cycle12Cleared`는 12사이클 4단계 창 종료 순간(f31736) 1회만 true, unlock `{survivalMs:523800, cycle:12, stage:4}`. (15사이클까지 중복 지급 없음; 12사이클은 1회만 방문.)
- **13+ 규칙**: 13·14·15사이클 모두 4단계 창 길이 630f·간격 78f·강도 4, 조합 회전 일치(13: AB/BCD/ACD/ABCD, 14: BCD/ACD/AB/ABCD, 15: ACD/AB/BCD/ABCD). 발사 patternTick = `1 + i×78` 전부 일치, 스폰 수 = 기대값(9/9/9/9). **1~15사이클 전 60개 단계 창의 조합·간격·스폰 수 기대값 일치(ok true)**.
- 역행: 15회 모두 정확히 180f(연출 후 `completeReversal` 1회). 반격: 15회(사이클당 1회, 전부 완벽), 미스 0.
- **자원(배열)**: 사이클 내 최대 동시 탄환 46(1)→218(9)→212(12)→160~207(13~15), 검격 배열(`boss.blades`, 발사 후 잔광 포함) 최대 78, 미발사 경고 최대 7. 사이클마다 반격·역행에서 비워져 **누적 증가 없음**. `spawnEvents` 등 하네스 배열은 제외(게임 배열 아님).
- 순수 상태 함수(chronoCurve): nextStage→nextStage→counter(cNs3)→endCycle(cN, cleared= c12만)→reversal→c(N+1)s1 흐름을 코드로 확인.

### 5-3. 무한모드 창 계측(1~13사이클 × 4단계 = 52창, 정적 1시드·봇 2시드×3지연)

- 창 길이 450→630f, 간격 96→78f, 강도 1→4. 최대 동시 탄환 20→162(12사이클 2단계), 위협 면적 최대 **33.6%(12-2 hands+radial+hourglass)·32.7%(13-4 ABCD)·31.5%(11-2)·30.9%(12-4)**. **최소 회피 통로 69.9px(11-2)~960px(blades-only)** — 52창 전부 > 0(회피 불가 프레임 0).
- 고정 안전점(8px): 사이클 4-4·7-3·7-4·8-2·9-1·9-3·9-4·10-2·10-4·11-1·11-2·11-4·12-1·12-2·12-4·13-1~4 등 **18창에서 0** — 후반 3~4조합은 창 내내 한 점에 서서 무피격은 불가(단, 정지 생존 위치는 12-4 438점·13-4 481점 등 남아 있음: 90f 무적·5HP 덕분에 10.5초 창에서 일부 시드 통과).
- 봇(자동 회피) 생존: 52창×2시드×3지연=312런 전부 창 종료(창 단위 피격 0~11회/60s), 최고 피해/60s: 12-1·13-2 8.6(r24 11.4), 7-1 6.7, 12-2 5.7·12-4 5.7, 8-3 6.3, 11-1/11-2 6.0.
- 12사이클 클리어 업적: 실제 컴포넌트 가상 rAF(T3, 무피격 강제·봇 h18b14): **12→13 전이 tick 31736(무피격 Node 시뮬과 정확히 동일)**, unlock `cycle12SurvivalMs=523800·threshold 12·run cycle12/stage4/victory`, HUD "CYCLE 13", 메시지 "12사이클을 넘어섰다!…", 13사이클 메시지 4종(AB/BCD/ACD/ABCD) 확인, 13사이클 각 단계 tick: 31736(진입)→32370→33000→33871(4단계 창 시작; 3단계 630 + 반격 턴 180 + 홀드 54 + 완벽 반격 히트스톱 7). 최대 탄환 214·blades 배열 78·미발사 7, 오류 0·DB 0.

### 5-4. 실제 시간(실 rAF) 자동 플레이 — 3구간 × 280초 = 840초(14분)

shell 호출 상한 300초 때문에 **280초 구간 3회**로 나눠 실행(각 구간은 새 페이지에서 시작). 실 rAF(가상 rAF 아님), 봇 h18b14가 매 프레임 실제 방향키 keydown/keyup·Space를 보냄, 패배 시 '다시 도전'→'전투 시작' 자동 재도전.

| 구간 | 실제 시간 | 프레임/평균 FPS | 완료 판 | 현재 판(구간 종료) | 최고 기록 | 자원 상한 | 힙(시작→끝/최대) |
|---|---|---|---|---|---|---|---|
| 1 | 280.0s | 16,793f / 59.9 | 1판 패배: 183.9s · 5사이클 3단계 · 피격 5 | 3사이클 3단계 HP5 | 183.9s·5-3 | 탄 119·blades배열 22·미발사 4·파티클 14·waves 3 | 5.50→8.64 / 10.58 MB |
| 2 | 280.0s | 16,725f / 59.7 | 1판 패배: 141.1s · 4사이클 3단계 · 피격 5 | 4사이클 3단계 HP5 | 141.07s·4-3 | 탄 112·22·4·파티클 46·waves 3 | 5.56→8.72 / 10.24 MB |
| 3 | 280.0s | 16,793f / 59.9 | 1판 패배: 132.3s · 4사이클 2단계 · 피격 5 | 4사이클 3단계 HP2(피격 3) | 132.28s·4-2 | 탄 102·22·4·파티클 46·waves 1 | 6.37→9.16 / 10.59 MB |

- 합계 **840초(14분) · 50,311프레임 · 평균 59.8 FPS**. DOM 노드 72↔76(변동 없음), 페이지 오류 0·드라이버 오류 0·`**/rest/v1/**` 요청 0. 각 구간 완료 판은 5피격 패배, 도달 4~5사이클.
- 한계: 자연 단일 판이 10분을 넘지 못함(봇 수명 약 2.2~3.1분). 10분 이상은 **자동 재도전을 포함한 14분 연속 세션**으로 충족했고, 단일 판 1→13 전이는 가상 rAF(§5-3)·ghost 가속(§5-2)으로 검증했다. 실제 시간에서 13사이클 단일 판은 shell 300초 제약으로 미실행.

### 5-5. 기록·재도전·타이틀 (실제 컴포넌트 가상 rAF, T4)

- 자연 봇 1판: 패배 tick 8647(143.567s) · 4사이클 3단계 · 피격 4회. localStorage `clocktower.records.best.v1`에 `chrono:endless:impossible:survival` 1건 `{survivalMs:143567, cycle:4, stage:3, reachVersion:2, hpLeft:0, outcome:'defeat', synced:false, syncId}`. 결과 오버레이 "생존 2:23 · 4사이클 3단계 / 최고 기록 갱신!". **DB 요청 0**.
- '다시 도전': overlay intro · tick 2 · cycle 1 · stage 1 · HP 5 · bossHits 0으로 초기화, 최고 기록 유지. '전투 시작' 후 입력 없이 둔 2판: 19초 만에 1사이클 3단계 패배 → 결과 "최고 기록 2:23" 표시(갱신 없음), 저장 항목 여전히 1건(중복 없음).
- '타이틀로': 타이틀 「최고 생존 기록 · 무한모드」에 "크로노 2:23 · 4사이클 3단계" 표시(저장 시각 이후 변동 없음). 오류 0.

---

## 6. P5 — 반격·모바일 조작성

원자료: `docs/data/chrono-e2e-cmd015/p5/` (기존 QA 재실행) · `browser/t5-input-mobile.json`. 기존 증거와 대조해 이미 검증된 것은 6.3.6 빌드에서 재실행으로 확인하고, 부족분만 신규 시험.

### 6-1. 기존 증거 재확인 (env-less 6.3.6 dist)

| 스크립트 | 결과 |
|---|---|
| `chronoCounterBoundaryQa.mjs` | **5/5 통과** (120Hz: Space held+repeat 자동 소비 0·새 입력만 1회, 반격 직후 이탈 타이머 정리, 전환 경계 겹침 1회 소비, 타임아웃 직전 1적중) |
| `chronoCounterConsumeQa.mjs` | 크로노 17 + 회귀 3 = **20/20 통과**(60/120/144Hz 같은 프레임 2연타 1적중·중복 SFX/타이머 0·버튼+Space·repeat·일시정지·타임아웃·승리·Enter 재시작·gearknight/void/mirror 회귀). 이후 Glitch 회귀 구간은 6.3.6 로스터에 Glitch가 없어 TimeoutError(기대된 미출시 보스 — 결함 아님). |
| `chronoPauseQa.mjs` | **12/12 통과** (hidden→일시정지·게임시계 정지·타이머 보존·재개 무적 90f·콘솔 오류 0) |
| `inputStuckQa.mjs` | **31/31 통과** (chrono·gearknight·void·3보스 공통: blur/hidden 시 잔여 키·조이스틱 0, 복귀 후 새 입력부터, 2.6px/스텝, 가로 잠금/세로 복귀, 조이스틱 cancel/lostcapture, 타이틀 왕복 리스너 누수 0, 패배→다시 도전) 후 Glitch 회귀에서 동일하게 TimeoutError(미출시 보스). |

### 6-2. 신규 시험 (실제 컴포넌트 가상 rAF, T5)

| 항목 | 결과 |
|---|---|
| 방향키·WASD 이동(보스 턴 10f) | ArrowRight +26.0px, ArrowLeft −26.0px, KeyD +26.0px (2.6px/f) |
| 대각선 | ArrowUp+ArrowRight (+18.38, −18.38) · ArrowDown+ArrowLeft (−18.38, +18.38) · KeyA+KeyS (−18.38, +18.38) → 합 26.0px(정규화, 이득 없음) |
| 중복·반대·겹침 | ArrowRight+KeyD +26.0(속도 그대로) · ArrowRight+KeyA 0 · ArrowUp+KeyS 0 |
| 반격 턴 속도 | timer 250 시점부터 ArrowRight 10f → **+42.0px(4.2px/f)** |
| 완벽/정상 경계(실제 컴포넌트) | timer **121** → "완벽한 반격!" · **122** → 일반("강타!"만) · **54** → "완벽한 반격!" · bossHits 1→2→3, overlay bossTurn 전환 |
| 미스 후 재개 | 270f 무입력 → "타이밍 놓침"·"반격 타이밍을 놓쳤다! 크로노가 다시 공격해 온다."·overlay bossTurn·bossHits 0·다음 패턴(hourglass) attackTimer 450으로 재개 |
| 모바일 조이스틱(CDP 터치, 390·320) | 드래그 40% → joy (1,0) · 10f **+26.0px** · 해제(touchEnd) → joy (0,0) · 추가 이동 0 |
| 조이스틱+방향키 겹침 | 조이스틱 오른쪽(1) + ArrowLeft(−1) → 합 0 → 이동 0 (입력은 합산·정규화; 반대 방향은 상쇄) |
| 가로 전환/복귀 | 390×844→844×390: 일시정지 + "가로 화면 — 세로로 돌리면…" 안내(RotateNotice) 표시, 전투 동결 · 세로 복귀: bossTurn 자동 재개·무적 89f 잔여 확인 |
| 320·390 HUD | 가로 넘침 없음, 버튼 전부 뷰포트 안(타이틀로 44×44+, 사운드 44px, 최소 높이 44), 캔버스 358×358(390)·281×281(320), 메시지 14px(320에서 2줄 39px), 라벨 12px·조이스틱 라벨 11px·하트 16px. 12-11 `MOBILE_HUD_QA_20261211.md`(4뷰포트·조이스틱 3모드) 이후 변경 점검과 함께 이상 없음. |

- 사람이 화면에서 공격을 읽고 제때 반응 가능한 구조인지(정성): 검격 경고 29~125f(0.5~2.1초), 폭주 예고 120f, 모래시계·방사형은 보스/상단에서 생성되며 반격 게이지에 "지금이다!" 문구·색 강조. **사람 시각 판독 검증은 미실시**(자동·구조 분석 한정).

---

## 7. P6 — 결함 우선순위·기준선·미검증

### 7-1. 결함·발견 목록 (수정 0 — 재현 자료만)

| # | 우선순위 | 분류 | 내용 | 재현/증거 |
|---|---|---|---|---|
| 1 | **P3** | 표시(라벨) — 실제 결함 | 무한모드 HUD "도달"이 `formatReach('chrono', cycle, stageNo)`를 **reachVersion 없이(기본 1)** 호출 → 2사이클부터 항상 "N사이클 **4단계** · **구 기준**"으로 표시(실제 단계와 무관). 결과 화면(`…,2)` 사용)·최고 기록·타이틀은 정상. | `BossBattle.tsx:1366` / T3·T4 텍스트: 13사이클 1단계에서 "도달 13사이클 4단계 · 구 기준", 4사이클 3단계에서 "도달 4사이클 4단계 · 구 기준". 수정안: `formatReach('chrono', progress.cycle, progress.stageNo, 2)`. |
| 2 | **P2** | 게임성 후보 | 이동 없이(정지+완벽 반격) 전체 판 클리어 가능: 쉬움 13/30(43%)·보통 6/30(20%)·어려움 1/30(3%)·불가능 0/20. 실컴포넌트 쉬움 1/4 확인. (쉬움=학습 취지 범위일 수 있으나 보통·어려움도 가능) | `verify.json.idleByDiff`, `browser/t6-easy-idle-fullrun.json`, §3-5 |
| 3 | **P2** | 게임성 후보(역전) | 불가능 4단계 단독 창이 3단계·어려움 4단계보다 약함(위협 18.5→17.5%, 통로 113→132px, 봇 6.7→0/60s). 실질 난이도는 직후 폭주(위협 30.6%·통로 102.8px·봇 1.5피해)가 담당 → "폭주 포함"이면 최고 난도. | `segments.json` findings `inversion-impossible-vs-hard-stage4`·`stage-drop-impossible-s3-to-s4` |
| 4 | **P3** | 일관성(관찰) | 반격 후 900ms 대기 중 옛 공격 종류가 새 단계 간격으로 1웨이브 스폰(easy 4·normal 5·hard 7·불가능 13발)되고 다음 단계 시작 필드에 잔존. 60fps(54f 대기)에서만, 30fps(27f)·0f에서는 미발생(프레임 수 의존). 대기 중 피격은 측정 0. | `verify.json.spill`·`spillCarry`; `BossBattle.tsx:452-456, 930-936` |
| 5 | **P3** | 공정성 미세(관찰) | 검격 판정 반폭 19px(=width/2+6) vs 그려지는 경고선 반폭 13px(lineWidth 26) → 표시선 바깥 6px도 피격. 위치·방향은 일치. | `patterns.json.bladeBand`; `BossBattle.tsx:959` |
| 6 | **P3** | 연출·리듬(관찰) | 폭주 예고 120f 뒤 첫 공격은 patternTick 211(시작 3.52초) — 예고 종료 후 91f 공백. 4종 전부 조합은 elapsed 1091(18.2초)부터 3웨이브(간격 110). | `p3/rampage.json` timeline |
| 7 | **P3** | 조작(관찰) | 무한모드 반격 결과 홀드(성공 54f·미스 42f) 동안 overlay는 `playerTurn`(ref)이라 이동 속도 4.2px/f·탄 없음 상태. 위치 선정 자유(피해 영향 없음). | `BossBattle.tsx:604-644, 1048-1052` |
| — | **USER** | 사람 체감 | 난이도 체감, 쉬움/보통 정지 클리어 허용 여부, 폭주 공백 리듬, 검격 판정 폭, 사람 시각 판독 | 승찬님 직접 플레이 대기 |

- **P0 없음** (진행 불가·명백한 판정 오류·전투 중대 결함 0). **P1 없음** (회피 불가 중첩 0, 조작 결함 0 — 이동·반격·조이스틱·일시정지 전부 통과; 난이도 역전은 P2-3 구조 해석).
- `단계 점프·체력 강제` 시험(HP1 강제 폭주, 무피격 강제 1→13, ghost 1→15)은 자연 진행과 분리해 표기했다.

### 7-2. 정적·단위 기준선 (`baseline.json`)

| 항목 | 결과 |
|---|---|
| `npm run typecheck` | 0 errors |
| `npx eslint src` | 0 errors · 1 warning(BossBattle.tsx:1234 기존 exhaustive-deps) |
| `npm test` | **22스위트 5,958검사 전부 통과** (nickname 76·auth 67·chronoCurve 404·achievements 51·voidBoss 545·voidFade 37·gear 81·playtest 91·twinRoom 1,398·gearEndless 205·gearEndless812 485·voidDodge 51·voidEndless 104·mirror 984·mirrorGenerator 255·mirrorRender 56·mirrorBattle 122·mirrorRampage 31·sound 139·records 89·webLocks 197·mirrorEdge 490) |
| `npm run test:frame-pacer` | 64/64 |
| `npm run build`(env-less) | 성공 · `index-D5lbuya3.js` 269,957 B(gzip 82.55 kB) sha256 `0b29bd94…d17d244` · `index.html` 1,750 B sha256 `f19b6431…` — 6.3.6 문서와 동일 |
| 음원 5트랙 SHA-256 | `dist/audio` = `public/audio` 모두 일치(chrono `244c7506…`·gearknight `26bad07e…`·mirror `dac87311…2d08dd`·title `280d1dba…`·void `649d5956…`) |
| glitch 문자열 | dist 전체 `glitch`/`글리치` 0건(보스 4종 기준) |
| 운영 DB | 모든 브라우저 시험에서 `**/rest/v1/**` 차단·요청 0건(env-less 제출도 로컬만) |
| 게임 코드 diff | 0줄 (`src/`·`public/`·`package.json`·버전·음원 미변경) |

### 7-3. 미검증 한계

- **사람 플레이·사람 청취 0판**(체감 난이도·정지 클리어 허용 여부·폭주 리듬·검격 판정 폭 판단은 승찬님).
- **Android/iOS 실기기 0회** — 모바일 320·390·가로는 Chromium 뷰포트 에뮬레이션(터치는 CDP 터치 이벤트), 실기기 GPU·발열·터치 감도 미검증.
- **Firefox/WebKit 미검증**, 하드웨어 가속 GPU 외삽 없음(headless 소프트웨어 래스터), 물리 120/144Hz 디스플레이 미검증(페이서는 가상 60/120Hz로만).
- **실제 시간 10분 단일 자연 판 미달성**(봇 수명 2~3분) — 14분 세션(재도전 포함)과 가상 rAF 1→13으로 대체 검증. 실제 시간에서 13사이클 단일 판은 shell 300초 제한으로 미실행.
- 자동 회피 성공률은 사람 클리어 확률이 아니다. 정적 계측은 ghost·격자 표본(8px/4px/24px) 기반 근사다.
- 폭주·일반 판의 랜덤(난수)은 시드 고정 시뮬레이션/브라우저 랜덤이며, 시드 수는 각 표에 명시(정적 2/봇 2·정지 30·폭주 4~8).
- 광과민성·시각 안전 보증 없음(이번 QA 범위 밖, `VISUAL_FLICKER_FOLLOWUP_PENDING` 유지).

---

## 8. 산출물·재현 방법

- 원자료: `docs/data/chrono-e2e-cmd015/`
  - `p1/patterns.json` — 4패턴·검격 띠·비보이는 피격 감사·연출 OFF 비교·반격 경계·정지 10시드·업적 함수 경계
  - `p2/segments.json`·`static-raw.json`·`verify.json` — 16구간 52패턴행·정적 스폰 타임라인·정지 30시드·전환 스필·4px 재확인
  - `p3/rampage.json` — 폭주 타임라인·구간 통계·봇 반응별·자연 6판·HP1/HP2 강제
  - `p4/endless.json` — 자연 6판·ghost 1→15·52창 계측·검증 체크 / `realtime-natural-1~3.json` — 실시간 840초 세션
  - `browser/t1..t6-*.json` — 실제 컴포넌트 가상 rAF(불가능 자연/HP1 업적/무한 1→13/기록·재도전·타이틀/입력·모바일/쉬움 정지)
  - `p5/rerun-*/` — 기존 QA 재실행 결과·로그 / `p6/baseline.json` — 정적 기준선
- 스크립트(모두 `scripts/`):
  - `chronoE2eHarness.ts`(BossBattle 루프 미러·실제 `bullets.ts`/`chronoCurve.ts`/`counter.ts` 호출) · `chronoE2eBot.ts`(빔 탐색 봇·`planFromView`) · `chronoE2eBrowserBot.ts`(브라우저 인페이지 봇 번들)
  - Node: `chronoE2eP1Patterns.ts` · `chronoE2eP2Report.ts` · `chronoE2eP2Verify.ts` · `chronoE2eP3Rampage.ts` · `chronoE2eP4Endless.ts`
  - 브라우저: `chronoE2eBrowserVirtualQa.mjs`(t1~t6, 가상 rAF) · `chronoE2eEndlessRealtime.mjs`(실 rAF 280초 구간)
- 실행 예:
  - `npx esbuild scripts/chronoE2eP2Report.ts --bundle --platform=node --format=esm --outfile=.tmp-test/chronoE2eP2Report.mjs && node .tmp-test/chronoE2eP2Report.mjs`
  - `npx esbuild scripts/chronoE2eBrowserBot.ts --bundle --format=iife --global-name=ChronoE2EBot --outfile=.tmp-test/chronoE2eBrowserBot.js`
  - `PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu node scripts/chronoE2eBrowserVirtualQa.mjs t1 t2 t3 t4 t5 t6`
  - `… node scripts/chronoE2eEndlessRealtime.mjs --mode natural --seconds 280 --out docs/data/chrono-e2e-cmd015/p4/realtime-natural-1.json`
- 경계 준수: 게임 코드 0줄·새 테스트 소스 0줄·기존 worktree 미수정·운영 DB 0·`origin/main` push/배포 0. 로컬 커밋은 `tmp/chrono-e2e-qa-cmd015`에만.


---

## 9. GPT 검수 반영 정정 (2026-12-28 KST)

- **수치 정정(분모)**: §3-2·§3-3의 4px 고정 안전지대 비율 표기에서 분모를 6,011로 잘못 적었다. 4px 격자 전체는 **12,996점**이며, 6,011은 쉬움 S1 hands의 안전점 수다. 정정: 불가능 S3 213/12,996 = 1.64% · S4 92/12,996 = 0.71% · 어려움 S4 60/12,996 = 0.46% · 보통 S4 112/12,996 = 0.86% · 쉬움 S1 hands 6,011/12,996 = 46.25% (원자료 `p2/verify.json.fixedSafeFine`의 `gridPoints=12996`·`ratio`와 일치).
- **Glitch TimeoutError 표기**: `chronoCounterConsumeQa`·`inputStuckQa` 재실행에서 Glitch 회귀 구간은 6.3.6 로스터에 Glitch가 없어 발생한 TimeoutError이며, 현행 로스터 적용 항목은 PASS, 미출시 Glitch 항목은 **N/A**로 분리한다(테스트 전체 정상 종료로 표기하지 않음).
- GPT 검수 판정·처분·다음 CMD(`CMD-20261225-016`)는 `docs/GPT_TO_PICKLE.md` 하단에 기록.
