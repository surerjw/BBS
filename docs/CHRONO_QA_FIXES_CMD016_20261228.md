# 크로노 무한모드 HUD·공격 전환 스필 수정 (CMD-20261225-016)

- 작성: 2026-12-28 KST · CLOCK TOWER 개발·QA 담당 피클 (실제 작업·기록일 2026-12-28 KST)
- 기준 라이브: **Beta 6.3.6 `46face7`** / 기준 main: **`dd0b226`** (`git fetch origin` → `origin/main` = `dd0b226` 확인, 2026-12-28 01:05 KST)
- 격리 worktree: `/workspace/BBS_chrono_fixes_cmd016` · 브랜치 `tmp/chrono-qa-fixes-cmd016`
  - `dd0b226` 위에 CMD-014·015 문서 로컬 커밋 4건을 **내용 변경 없이 그대로 반영**(cherry-pick): `2393827`(CMD-014 감사 문서·원자료) · `239c04f`(CMD-014 GPT 검수→CMD-015 수령) · `982851b`(CMD-015 QA `cc30a14` 동일 내용) · `9e44ae3`(CMD-015 보고·GPT 검수→CMD-016 수령·분모 12,996 정정 `90c637b` 동일 내용).
  - 기존 worktree `BBS_chrono_e2e_cmd015`(`cc30a14`·`90c637b`)는 **미수정 보존**.
- 수정 커밋(독립 2건): **A `534196b`** — 무한모드 HUD 도달 표기 / **B `85106ef`** — 900ms 전환 대기 중 이전 공격 진행·스폰·판정 차단. **C** — 이 문서·원자료 `docs/data/chrono-qa-fixes-cmd016/`·하네스.
- 작업 유형: 수정 대상은 확정 결함 2건뿐. **코드 변경은 `src/components/BossBattle.tsx` 1파일 5줄 추가·2줄 변경(+주석 3줄, 실코드 2곳)**. 탄환 수·속도·피해량·난이도·불능 4단계·폭주·검격 폭·무한 곡선·기록 산식/스키마·저장/DB·음원·버전 표기·패치노트(F12) 0줄 변경. `origin/main` push·라이브 배포 **0**. 기존 worktree 미수정.
- 원자료: `docs/data/chrono-qa-fixes-cmd016/` — `p0/`(수정 전 기준선) · `p1-hud/`(커밋 A 단독 검증) · `fixed/`(커밋 A+B 최종 검증).
- 신규 하네스: `scripts/chronoFixCmd016NodeQa.ts`(Node, `chronoE2eHarness.ts`의 `pendingGuard` 옵션 사용) · `scripts/chronoFixCmd016BrowserQa.mjs`(실제 컴포넌트 BossBattle, Playwright + 가상 rAF·가상 900ms 타이머).

---

## 0. 결론 요약

| 항목 | 결과 |
|---|---|
| **P0 수정 전 재현** | 무한모드 HUD "도달"이 2사이클부터 항상 "N사이클 **4단계** · **구 기준**"(2-2 "2사이클 4단계 · 구 기준", 13-1 "13사이클 4단계 · 구 기준") — 실제 컴포넌트 화면·텍스트·스크린숏 5장면 + 구 기록(v1) 유지. 전환 스필은 60Hz(53대기 스텝)에서 easy/normal/hard **patternTick 481 · hands 4/5/7발**, impossible **577 · mixed 13발**이 대기 중 스폰되어 다음 단계 시작 필드에 **4/5/7/13발 잔존**, 30Hz(26스텝)에서는 0건 → 프레임 의존 재현. Node 하네스 기준선도 동일(481/577·4/5/7/13). |
| **P1 커밋 A (HUD)** | `BossBattle.tsx:1366` `formatReach('chrono', progress.cycle, progress.stageNo, 2)` 한 줄. 1-1 "도달 1사이클 1단계" · 2-2 "도달 2사이클 2단계" · 4-3 "도달 4사이클 3단계" · 12-4 "도달 12사이클 4단계" · 13-1 "도달 13사이클 1단계" 확인. 과거 v1(및 reachVersion 없는 구 기록)은 "최고 5사이클 4단계 · 구 기준"/"최고 3사이클 4단계 · 구 기준" **그대로 유지**, v2 기록 "최고 12사이클 4단계". 저장 스키마·산식·`bestRecord.reachVersion` 변경 0. |
| **P2 커밋 B (전환 스필)** | 메인 루프 bossTurn 분기 `else` → `else if (nextAttackRef.current == null)`. **30/60/120/144Hz 가상 rAF + 불규칙 프레임 × 4난이도 20시나리오 전부 전환 대기 중 신규 공격 생성 0건**, 다음 단계 시작 잔존 탄 0발. 900ms 타이머(지연 900ms·발동 시각)와 새 단계 첫 공격 조건(patternTick 1, 4f 페이즈 히트스톱 뒤)은 기준선과 동일. 일반 반격·미스 즉시 재공격·중복 입력·대기 중 탭 숨김/재개(잔여 시간 복원)·타이틀 복귀/재입장·다시 도전·불능 폭주 진입/최종 반격/승리·무한 홀드(54f/42f) 전부 기준선과 동일, 스필 0. |
| **P3 동등성** | 대기 프레임(수정 구간)을 제외한 **30Hz 4난이도 전 구간 tick-for-tick digest 동일**(easy/normal/hard 2,532프레임·impossible 4,339프레임, firstDiff 없음). **무한모드 8,000프레임 digest 동일**. 60Hz 이벤트 타임라인(단계 시작 684/1372/2060·반격 630/1318/2006/2694·승리 2694·폭주 진입 2871·최종 반격 4498·승리 4499) 동일, 스폰 수만 스필 1웨이브 감소(28→27 / 40→39). |
| **정적·단위·빌드** | typecheck 0 · eslint src **0 errors**(기존 warning 1 `BossBattle.tsx:1237` 행 이동) · `npm test` **22스위트 5,958검사 통과** · frame-pacer **64/64** · `vite build` 성공 · 초기 JS **269,957 B**(gzip 82.55 kB, sha256 `e288aa35…`) · BossBattle 청크 35,141→35,165 B(+24 B) · 음원 5트랙 SHA-256 불변 · dist glitch 0 · 운영 DB 요청/쓰기 0. |
| **기존 회귀 재실행** | `chronoCounterBoundaryQa` 5/5 · `chronoPauseQa` 12/12 · `chronoCounterConsumeQa` 20건 통과 후 Glitch TimeoutError(**N/A**, 미출시) · `inputStuckQa` 31건 통과 후 Glitch TimeoutError(**N/A**). |
| **CMD-015 정정 확인** | 분모 12,996 정정(§3-2·§3-3·§9) 반영 확인 — 불능 S3 213/12,996=1.64% · S4 92/12,996=0.71% · hard S4 60=0.46% · normal S4 112=0.86% · easy S1 hands 6,011=46.25% (`verify.json.fixedSafeFine.gridPoints=12996`). |

---

## 1. P0 — 수정 전 재현·기준선 보존 (기준선 빌드 `dd0b226` 소스, env-less dist)

기준선 빌드 해시: `docs/data/chrono-qa-fixes-cmd016/p0/baseline-build.json` — `index-D5lbuya3.js` 269,957 B sha256 `0b29bd94…d17d244`(CMD-015·6.3.6 문서와 동일) · BossBattle `BossBattle-DrwPfFMP.js` 35,141 B · 음원 5트랙 public=dist 일치.

### 1-1. 무한모드 HUD "도달" 오표기 — 실제 컴포넌트 재현 (`p0/browser/hud.json`·`hud-*.png`)

자연 진행(무피격 강제·자동 반격, 가상 rAF 60Hz, Chromium 1280×900)으로 1→13사이클을 진행하며 해당 사이클·단계 도달 장면을 캡처했다.

| 장면 | 실제 진행 | 수정 전 HUD `도달` 표기 | 기대 | 스크린숏 |
|---|---|---|---|---|
| 1사이클 1단계 | cycle 1 · stage 1 | `도달 1사이클 1단계` | `도달 1사이클 1단계` | `p0/browser/hud-1-1.png` |
| 2사이클 2단계 | cycle 2 · stage 2 | **`도달 2사이클 4단계 · 구 기준`** (오표기) | `도달 2사이클 2단계` | `p0/browser/hud-2-2.png` |
| 4사이클 3단계 | cycle 4 · stage 3 | **`도달 4사이클 4단계 · 구 기준`** (오표기) | `도달 4사이클 3단계` | `p0/browser/hud-4-3.png` |
| 12사이클 4단계 | cycle 12 · stage 4 | `도달 12사이클 4단계 · 구 기준` (우연히 단계 일치) | `도달 12사이클 4단계` | `p0/browser/hud-12-4.png` |
| 13사이클 1단계 | cycle 13 · stage 1 | **`도달 13사이클 4단계 · 구 기준`** (오표기) | `도달 13사이클 1단계` | `p0/browser/hud-13-1.png` |

- 패배 화면 HUD도 같은 오표기: 2사이클 1단계 패배(tick 2587) 화면에 `도달 2사이클 4단계 · 구 기준` — 결과 문구·저장 기록(`reachVersion: 2`, cycle 2·stage 1)은 정상.
- 구 기준(v1) 기록 표시는 정상 유지(기준선): `최고 5사이클 4단계 · 구 기준`(reachVersion 1) · `최고 3사이클 4단계 · 구 기준`(reachVersion 필드 없음) · `최고 12사이클 4단계`(reachVersion 2).

### 1-2. 전환 스필 — 정확한 tick·탄 수·다음 공격 시각 (`p0/browser/spill-*.json`·`spill-summary.json`, `p0/node-baseline.json`)

실제 컴포넌트(BossBattle)를 가상 rAF로 실행하고, 900ms 타이머는 **가상 시계**에서 900ms 경과 시 발동하도록 가로채 측정했다(60Hz=54프레임·30Hz=27프레임·120Hz=108·144Hz=130). 각 난이도 첫 반격(완벽, timer≤90에서 Space 주입) → 다음 단계 시작까지 프레임별 스냅샷.

| 난이도(60Hz) | 반격 입력 pump/tick | timer 지연·발동 | 대기 중 진행 스텝 | 스필 스폰 (pump · patternTick · 종류 · 탄) | 다음 단계 시작 pump(잔존 탄) | 새 단계 첫 공격 pump · patternTick · 종류 |
|---|---|---|---|---|---|---|
| 쉬움 easy | 630/630 | 900ms · pump 684 | 53 | **668 · 481 · hands · 4발** | 684 (**4발**) | 688 · 1 · radial |
| 보통 normal | 630/630 | 900ms · pump 684 | 53 | **668 · 481 · hands · 5발** | 684 (**5발**) | 688 · 1 · blades |
| 어려움 hard | 630/630 | 900ms · pump 684 | 53 | **668 · 481 · hands · 7발** | 684 (**7발**) | 688 · 1 · hourglass |
| 불가능 impossible | 720/720 | 900ms · pump 774 | 53 | **764 · 577 · mixed · 13발** | 774 (**13발**) | 778 · 1 · mixed |

- 원인(코드): 반격 적중 후 `dealDamageToBoss`가 `scheduleNextAttack(kind, 900)`으로 900ms 예약만 걸고 `overlay='bossTurn'`·`attackKind`(이전 공격)를 둔 채 메인 루프가 `attackTimer`·`patternTick`을 계속 진행 → 대기 중 `patternTick % interval === 1`(easy/normal/hard 481=80×6+1, impossible 577=96×6+1)에 **이전 공격 종류가 새 단계의 강도·간격으로** 스폰되고, `startBossTurn`이 `patternTick`만 0으로 되돌리고 필드의 탄환을 비우지 않아 다음 단계 시작 필드에 잔존한다.
- 30Hz(27프레임 상당, 진행 26스텝): patternTick 476까지만 도달 → **스필 0**(프레임 의존 확인, CMD-015 §3-6과 일치). 120/144Hz·불규칙60Hz도 60Hz와 같은 53~54게임 스텝 → 동일 스필 1웨이브.
- Node 하네스(기준선, `pendingGuard:false`, ghost·자동 완벽 반격, seed 8201): waitFrames **54**에서 easy `hands@481 ×4`·normal `×5`·hard `×7`·impossible `mixed@577 ×13`, 다음 단계 시작 잔존 4/5/7/13발, **27**·**0**에서 스필 0. 총 스폰 easy/normal/hard 28(스필 1 포함) · impossible 40.

---

## 2. P1 — 커밋 A `534196b`: 무한모드 HUD 도달 표기 수정

```diff
- {/* BossBattle.tsx:1366 */} <span className="text-amber-100/60">도달 {formatReach('chrono', progress.cycle, progress.stageNo)}</span>
+ <span className="text-amber-100/60">도달 {formatReach('chrono', progress.cycle, progress.stageNo, 2)}</span>
```

- 승인된 한 줄 수정만 수행. `formatReach` 기본값(1=구 기준)과 `bestRecord.reachVersion` 분기, `bestRecords.ts` 저장 스키마·산식은 **변경 0** (`git diff dd0b226 HEAD -- src/lib src/game` 0줄).
- 커밋 A 단독 빌드 검증 (`p1-hud/hud.json`·`hud-*.png`, `fixed/hud.json`·`hud-*.png` 동일 결과):

| 장면 | 수정 후 HUD `도달` |
|---|---|
| 1사이클 1단계 | `도달 1사이클 1단계` ✅ |
| 2사이클 2단계 | `도달 2사이클 2단계` ✅ |
| 4사이클 3단계 | `도달 4사이클 3단계` ✅ |
| 12사이클 4단계 | `도달 12사이클 4단계` ✅ |
| 13사이클 1단계 | `도달 13사이클 1단계` ✅ |

| 저장된 최고 기록(사전 주입) | HUD `최고` 표기 (수정 후) |
|---|---|
| v1 (reachVersion 1, cycle 5 stage 4) | `최고 5사이클 4단계 · 구 기준` — **구 기록 표기 유지** ✅ |
| 구 기록 (reachVersion 필드 없음, cycle 3 stage 4) | `최고 3사이클 4단계 · 구 기준` — 유지 ✅ |
| v2 (reachVersion 2, cycle 12 stage 4) | `최고 12사이클 4단계` ✅ |
| 무한 1사이클 패배 화면(실제 저장) | HUD `도달 2사이클 1단계`·`최고 2사이클 1단계`, 결과 `생존 43초 · 2사이클 1단계`, 저장 `{reachVersion:2, cycle:2, stage:1, survivalMs:43050}` ✅ |

---

## 3. P2 — 커밋 B `85106ef`: 900ms 전환 대기 중 이전 공격 진행·스폰·판정 차단

```diff
         if (s.timeReverseTimer > 0) {
           s.timeReverseTimer -= 1;
           s.boss.attackTimer = s.timeReverseTimer;
           if (s.timeReverseTimer === 0) completeReversalRef.current();
-        } else {
+        } else if (nextAttackRef.current == null) {
+        // CMD-20261225-016: 반격 성공 후 다음 공격이 예약된 900ms 전환 대기(nextAttackRef) 동안에는
+        // 이전 공격 창의 타이머·패턴 진행·스폰·판정(검격/탄환)을 진행하지 않는다.
+        // inPlay·이동·게임 시계·연출은 그대로 두고 공격 진행 경로만 제한한다.
         s.boss.attackTimer -= 1;
         s.boss.patternTick += 1;
```

- `nextAttackRef`는 `scheduleNextAttack`이 예약한 직후부터 타이머 발동 전까지 non-null이다(일시정지 시 `holdNextAttack`은 타이머만 지우고 entry 유지 → 재개 시 `resumeNextAttack`이 남은 시간으로 재예약 → 재개 대기 중에도 가드 유지). 평소·무한모드·미스 즉시 재공격·전환 완료 후에는 null이라 기존 경로 그대로다.
- `inPlay`(overlay bossTurn/playerTurn)·`clockRef.advance`·`player` 이동·`damagePlayer`(무적 외)·연출(`stepFx`/`beginPlayerTurn` 등)·900ms 예약 타이머·`startBossTurn` 첫 공격 조건은 **변경 0**. 대기 동안 멈추는 것은 공격 진행 블록(attackTimer 감소·patternTick 증가·웨이브 스폰·stepBlades/stepBullets/충돌·창 종료 판정)뿐.

### 3-1. 프레임레이트 스윕 — 전환 대기 중 신규 공격 생성 (실제 컴포넌트, `fixed/spill-summary.json`·`spill-compare.json`)

| 시나리오 | 대기 pump 수 | 수정 전 스필 | 수정 후 스필 | 수정 후 시작 잔존 탄 | 다음 공격 timer | 새 단계 첫 공격 pump·patternTick·종류 (수정 전=후) |
|---|---|---|---|---|---|---|
| easy 30Hz | 26 | 0 | **0** | 0 | 900ms | 661 · 1 · radial |
| easy 60Hz | 53 | 1 (481×4) | **0** | 0 | 900ms | 688 · 1 · radial |
| easy 120Hz | 107 | 1 (481×4) | **0** | 0 | 900ms | 1375 · 1 · hourglass |
| easy 144Hz | 129 | 1 (481×4) | **0** | 0 | 900ms | 1650 · 1 · hourglass |
| easy 불규칙60 | 50 | 1 (481×4) | **0** | 0 | 900ms | 700 · 1 · blades |
| normal 30Hz | 26 | 0 | **0** | 0 | 900ms | 661 · 1 · blades |
| normal 60Hz | 53 | 1 (481×5) | **0** | 0 | 900ms | 688 · 1 · blades |
| normal 120Hz | 107 | 1 (481×5) | **0** | 0 | 900ms | 1375 · 1 · hourglass |
| normal 144Hz | 129 | 1 (481×5) | **0** | 0 | 900ms | 1650 · 1 · hourglass |
| normal 불규칙60 | 50 | 1 (481×5) | **0** | 0 | 900ms | 700 · 1 · hourglass |
| hard 30Hz | 26 | 0 | **0** | 0 | 900ms | 661 · 1 · hourglass |
| hard 60Hz | 53 | 1 (481×7) | **0** | 0 | 900ms | 688 · 1 · hourglass |
| hard 120Hz | 107 | 1 (481×7) | **0** | 0 | 900ms | 1375 · 1 · hourglass |
| hard 144Hz | 129 | 1 (481×7) | **0** | 0 | 900ms | 1650 · 1 · hourglass |
| hard 불규칙60 | 50 | 1 (481×7) | **0** | 0 | 900ms | 700 · 1 · hourglass |
| impossible 30Hz | 26 | 0 | **0** | 0 | 900ms | 751 · 1 · mixed |
| impossible 60Hz | 53 | 1 (577×13) | **0** | 0 | 900ms | 778 · 1 · mixed |
| impossible 120Hz | 107 | 1 (577×13) | **0** | 0 | 900ms | 1555 · 1 · mixed |
| impossible 144Hz | 129 | 1 (577×13) | **0** | 0 | 900ms | 1866 · 1 · mixed |
| impossible 불규칙60 | 47 | 1 (577×13) | **0** | 0 | 900ms | 790 · 1 · mixed |

- **프레임 속도와 관계없이 수정 후 전환 대기 중 신규 공격 생성 0건(20/20)**. 모든 시나리오에서 page error 0 · vt error 0 · DB 요청 0.
- 900ms 유지: 타이머 지연 900ms, 발동 시각(pump)은 수정 전후 동일(예: 60Hz 630→684, impossible 720→774). 새 단계 첫 공격은 4프레임 페이즈 히트스톱(`chronoPhaseBurst` addFreeze 4) 뒤 `patternTick 1`에서 기준선과 같은 pump·같은 공격 종류로 시작한다.
- 불규칙 프레임: 프레임 간격 0.55~1.45×(60Hz 기준), 41프레임마다 52ms 스톨, 97프레임마다 1.9× 간격.

### 3-2. 반격 정책·중복 입력·미스 (`fixed/modes.json` vs `p0/browser/modes.json`)

| 항목 | 결과 (수정 후) | 기준선 대비 |
|---|---|---|
| 일반 반격(timer 210, 정상 구간) | 강타!(floats `강타!`), bossHits 1, 900ms 타이머 1건·발동 1건, **스필 0**, 첫 공격 pump 568 · pt 1 · hourglass | 기준선은 동일 흐름에서 스필 1(5발) |
| 같은 프레임 중복 입력(Space+repeat+Space) + 대기 중 Space 3회 | bossHits 정확히 **1** · 타이머 1건 · 발동 1건 · 추가 적중·추가 스폰 0 | 동일(추가 소비 0) |
| 미스(타임아웃) | `타이밍 놓침`, 900ms 타이머 **0건**(`timersAfterMiss 0`), 같은 단계에서 즉시 새 공격(pump 720 · radial · pt 0 · at 450) 재개 | 동일 |
| 미스 후 다음 반격(완벽) | 900ms → 스필 **0**, 첫 공격 1408 · pt 1 · blades | 기준선 스필 1 |

### 3-3. 대기 중 일시정지·재개 (`fixed/pause.json` vs `p0/browser/pause.json`)

- 대기 10프레임 후 탭 숨김(visibilitychange hidden): `paused`, patternTick·attackTimer 동결(수정 후 450/450 유지, 기준선은 453/447까지 진행), 예약 타이머 `cleared:true`(1건). 일시정지 중 5프레임 동안 patternTick·attackTimer 변화 0.
- `계속하기`: overlay `bossTurn` 복원, `resumeNextAttack`이 **남은 시간(실측 788ms)** 으로 재예약 → 가상 시계 800ms 뒤 발동(기준선 783ms 재예약·800ms 발동과 동일한 복원 방식). 재개 대기 중 스필 **0**, 첫 공격 pump 697 · pt 1 · radial, 시작 잔존 탄 0. 기준선은 같은 지점에서 481 스필 1(5발).

### 3-4. 무한모드 홀드 영향 0 (`fixed/modes.json`)

- 반격 성공: press pump 1560 → `counterHold 54`(완벽 반격 히트스톱 7f 포함 홀드 행 60) → 4단계 첫 공격 pump **1622**(press+62) · mixed · attackTimer 539/540 · pt 1. 기준선과 **전 필드 동일**.
- 반격 미스: pump 1650(counterHold 42, 홀드 행 40) → 4단계 첫 공격 pump **1692**. 기준선과 동일.
- 무한모드에서는 900ms 예약 타이머(`scheduleNextAttack`) 자체가 생성되지 않음(가로챈 타이머는 사운드 보이스 해제 780ms뿐). 가드의 영향 0. Node 무한 8,000프레임 digest도 완전 동일(§4-1).

### 3-5. 타이틀 복귀·재입장, 승리·폭주, 다시 도전 (`fixed/lifecycle.json` vs `p0/browser/lifecycle.json`)

| 시나리오 | 결과 |
|---|---|
| 900ms 대기 중 `타이틀로` | 컴포넌트 언마운트 시 예약 타이머 정리(`cleared:true`, `fired:false`), 타이틀 표시(전투 HUD 없음). 재입장 후 첫 반격(pump 1272·tick 630) → 900ms → **스필 0** → 첫 공격 pump 1330 · pt 1 · hourglass(기준선 스필 1). 이전 타이머의 유령 발동 0. |
| 불가능 전체(60Hz, 무피격 강제·자동 완벽) | 반격 720/1497/2274/4498 → 폭주 진입 pump 2871(탄 0·경고 0) → 폭주 종료 4318(patternTick 1440) → 최종 반격 4498 → **승리 tick 4499** — 기준선과 동일. 3회 전환 스필 **0/0/0**, 첫 공격 778/1555/2332 · pt 1 · attackTimer 539/540. |
| 승리 후 `다시 도전`→`전투 시작` | intro·tick 2·bossHits 0·hp 5 초기화. 첫 반격 pump 5222 → 900ms → **스필 0** → 첫 공격 pump 5280 · pt 1 · mixed. |

### 3-6. Node 하네스 가드 스윕 (`fixed/node-check.json`, `pendingGuard:true`)

- 4난이도 × waitSteps 27/54/0: 가드 모드 스필 **전부 0**, 대기 종료 후 시작 잔존 탄 0. 기준선 대비 스폰 수: easy/normal/hard **28→27**(hands 1웨이브 4/5/7발 제거), impossible **40→39**(mixed 13발 제거). 그 외 스폰 patternTick 수열(각 단계 1, 1+interval, …)과 승리 프레임(2694/4501) 동일.

---

## 4. P3 — 독립성·동등성·최종 검증

### 4-1. 수정 구간 밖 동등성

- **30Hz(대기 27스텝) 4난이도**: 대기 프레임(각 전환 27×3=81프레임)을 양쪽 모두 제외하고 비교한 전 프레임 상태 digest(탄·검격·플레이어·bossHits·반격 타이머·해제·rampage·freeze 포함) **동일** — easy/normal/hard 2,532프레임, impossible 4,339프레임, `identical:true`, firstDiff 없음, outcome victory(기준선 스필이 0이던 조건이므로 수정 전후가 완전히 같아야 하는 구간).
- **무한모드**: 8,000프레임 per-tick digest **동일**(`3a9ea3df…`), 기준선=가드. `nextAttackRef`를 쓰지 않는 모드라 전 필드 동일.
- **60Hz 이벤트 타임라인**(ghost·자동 완벽): 단계 시작 frame 684·1372·2060 / 반격 적중 frame 630·1318·2006·2694 / 승리 frame 2694 / attackDuration / 불능 폭주 진입 2874·최종 반격 4501·승리 4501 모두 **수정 전후 동일**; 다른 점은 의도된 스필 1웨이브 제거뿐(총 스폰 28→27, 40→39; 다음 단계 첫 공격 시점의 필드 탄 4/5/7/13→0).
- **난수열 변화 기록**: 제거된 스필 스폰이 `Math.random`(hands y 등)을 소비하지 않게 되어, 2번째 전환의 `pickAttack`(easy/normal/hard, 확률 분포 동일)과 이후 탄 위치 난수열이 기준선과 달라진다. 그래서 easy/normal/hard의 60Hz 3·4단계 공격 종류는 기준선과 다르게 뽑힌다(예: easy 3단계 hands→hourglass). **첫 전환의 새 단계 공격 종류는 20/20 시나리오에서 기준선과 동일**하고, 불가능(항상 mixed)은 전 단계 공격 종류·타임라인 모두 동일하다. 이는 동작 결함이 아니라 스폰 제거에 따른 난수 소비 차이다.

### 4-2. CMD-015 수치 정정 포함 확인

- `docs/CHRONO_FULL_QA_CMD015_20261227.md` §3-2·§3-3·§9: 4px 격자 총 **12,996점** 기준으로 정정 확인 — 불가능 S3 213/12,996=**1.64%**, S4 92=**0.71%**, 어려움 S4 60=**0.46%**, 보통 S4 112=**0.86%**, 쉬움 S1 hands 6,011=**46.25%**. `docs/data/chrono-e2e-cmd015/p2/verify.json.fixedSafeFine.gridPoints=12996`·`ratio`와 일치. Glitch TimeoutError는 현행 로스터 PASS·미출시 Glitch **N/A**로 분리 표기 확인. 변경 0.

### 4-3. 정적·단위·빌드 (`fixed/build-hashes.json`, `fixed/runlogs/`)

| 항목 | 결과 |
|---|---|
| `npm run typecheck` | 0 errors |
| `npx eslint src` | **0 errors** · 1 warning — `BossBattle.tsx:1237` `react-hooks/exhaustive-deps` (기존 warning 1, 주석 3줄 추가로 1234→1237 행 이동) |
| `npm test` | **22스위트 5,958검사 전부 통과** — nickname 76·auth 67·chronoCurve 404·achievements 51·voidBoss 545·voidFade 37·gear 81·playtest 91·twinRoom 1,398·gearEndless 205·gearEndless812 485·voidDodge 51·voidEndless 104·mirror 984·mirrorGenerator 255·mirrorRender 56·mirrorBattle 122·mirrorRampage 31·sound 139·records 89·webLocks 197·mirrorEdge 490. (셸 300초 제한으로 `npm test` 체인은 앞 14스위트 4,579건에서 절단 → `mirrorGenerator` 단독 255건 + 나머지 7스위트 1,124건을 각각 실행해 합산 5,958건 통과 확인) |
| `npm run test:frame-pacer` | **64/64** |
| `npm run build`(env-less) | 성공 · `index-7LTdPtUD.js` **269,957 B**(gzip 82.55 kB, sha256 `e288aa35…e219299396`) · `BossBattle-CnQnE_f_.js` 35,165 B(기준선 35,141 B, **+24 B**) · `index.html` sha256 `f19b6431…`(불변) |
| 음원 5트랙 SHA-256 | public=dist 5/5 일치 — chrono `244c7506…`·gearknight `26bad07e…`·mirror `dac87311…2d08dd`·title `280d1dba…`·void `649d5956…` (기준선과 동일) |
| dist glitch 문자열 | 0건 |
| 운영 DB | 모든 브라우저 시험 `**/rest/v1/**` 차단·기록 0건, env-less 빌드 요청 0. QA JSON 전체 `dbRequests` 비어 있음 · `pageErrors` 0. |
| 게임 코드 diff | `src/components/BossBattle.tsx`만 — 5 insertions(+주석 3줄 포함)·2 deletions. `src/lib`·`src/game`·`public`·`package.json` 0줄. |

### 4-4. 기존 회귀 QA 재실행 (수정 후 dist, `fixed/rerun-*/`)

| 스크립트 | 결과 |
|---|---|
| `chronoCounterBoundaryQa.mjs` | **5/5 통과** (120Hz Space held+repeat 미소비, 반격 직후 타이틀 이탈 시 900ms 타이머 정리, 전환 경계 겹침 입력 1회 소비, 타임아웃 직전 Space+버튼 1적중) |
| `chronoPauseQa.mjs` | **12/12 통과** (자동 일시정지·타이머 보존·재개 무적 90f·콘솔 오류 0) |
| `chronoCounterConsumeQa.mjs` | 크로노 17 + 4보스 회귀 3 = **20건 통과**, 이후 Glitch 회귀 구간은 6.3.6 로스터에 없어 TimeoutError(**N/A** — 테스트 전체 정상 종료로 표기하지 않음) |
| `inputStuckQa.mjs` | **31건 통과**(chrono·gearknight·void·3보스 공통), 이후 Glitch 회귀 구간 TimeoutError(**N/A**) |
| 단위 테스트 4보스 | `chronoCurve` 404 · `mirrorBoss` 984 · `mirrorGenerator` 255 · `mirrorRender` 56 · `mirrorBattle` 122 · `mirrorRampage` 31 · `mirrorEdge` 490 · `voidBoss` 545 · `voidEndless` 104 · `gearKnight` 81 · `gearEndless*` 690 등 전 통과 |

### 4-5. 독립성·롤백

- `git show 534196b -- src/components/BossBattle.tsx | git apply -R --check` → 통과(HUD 커밋 A만 독립 롤백 가능).
- `git show 85106ef -- src/components/BossBattle.tsx | git apply -R --check` → 통과(전환 스필 커밋 B만 제외 가능).
- 두 커밋은 `BossBattle.tsx`의 서로 다른 위치(1366행·948행)만 건드린다.

---

## 5. Beta 6.3.7 패치노트 초안 (GPT 제안 4항, 두 수정 모두 이번 커밋에 포함)

```ts
{
  version: 'Beta 6.3.7',
  date: 'YYYY.MM.DD HH:MM KST', // 실제 배포 시 게시 시작 시각(#8259) — 미배포 초안이라 미확정
  title: '크로노 전투 진행 및 기록 표시 개선',
  tag: '버그 수정',
  icon: Wrench,
  changes: [
    '크로노 무한모드에서 현재 도달한 사이클·단계가 잘못 표시되던 문제를 수정했습니다.',
    '반격 성공 후 다음 공격을 준비하는 동안 이전 공격이 의도치 않게 생성되던 문제를 수정했습니다.',
    '기존 공격 패턴 수치와 무한모드 난이도 구조는 변경되지 않았습니다.',
    '기존 음원과 저장된 최고 기록은 그대로 유지됩니다.',
  ],
}
```

- 범위 일치: 이번 로컬 후보(A+B)는 두 수정 모두 포함(GPT 초안의 "두 수정 모두 채택 시" 조건 충족). 버전 표기(`TitleScreen.tsx`)·`PatchNotesModal.tsx` 반영은 **기술 검수·배포 단계의 몫으로 이번 사이클에서는 미변경**.
- 문구는 GPT 제시 4항을 그대로 사용했고 임의 수치·과장 없음. 실제 배포 시 `date`는 게시 시작 시각(KST)으로 확정한다.

---

## 6. 산출물·재현 방법

- 원자료 `docs/data/chrono-qa-fixes-cmd016/`:
  - `p0/baseline-build.json` — 기준선 빌드 해시·음원 SHA.
  - `p0/node-baseline.json` — Node 하네스 기준선(프레임 스윕·동등성·타임라인).
  - `p0/browser/` — 수정 전 실제 컴포넌트: `hud.json`·`hud-{1-1,2-2,4-3,12-4,13-1}.png` · `spill-summary.json`·`spill-<diff>-<rate>.json`(20) · `modes.json` · `pause.json` · `lifecycle.json`.
  - `p1-hud/` — 커밋 A 단독 빌드 HUD 검증(`hud.json`·스크린숏).
  - `fixed/` — 커밋 A+B 최종: `build-hashes.json` · `hud.json`·스크린숏 · `spill-summary.json`·`spill-compare.json`·`spill-*.json`(20) · `modes.json` · `pause.json` · `lifecycle.json` · `node-check.json` · `rerun-counter-boundary/` · `rerun-chrono-pause/` · `rerun-counter-consume/` · `rerun-input-stuck/` · `runlogs/`.
- 스크립트:
  - `scripts/chronoFixCmd016NodeQa.ts` — `chronoE2eHarness.ts`의 `pendingGuard` 옵션(기본 true=수정 후 컴포넌트 미러, false=CMD-015 기준선 재현)으로 프레임 스윕·동등성·타임라인.
  - `scripts/chronoFixCmd016BrowserQa.mjs` — 실제 컴포넌트 가상 rAF·가상 시계 900ms 타이머: `hud` · `spill` · `modes` · `pause` · `lifecycle`.
  - `scripts/chronoE2eHarness.ts` — CMD-016에서 `pendingGuard` 옵션만 추가(기본값 true로 변경, false로 기준선 재현 가능).
- 실행 예:
  - `npx esbuild scripts/chronoFixCmd016NodeQa.ts --bundle --platform=node --format=esm --outfile=.tmp-test/chronoFixCmd016NodeQa.mjs && CMD016_OUT=docs/data/chrono-qa-fixes-cmd016/fixed CMD016_FILE=node-check.json node .tmp-test/chronoFixCmd016NodeQa.mjs`
  - `PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu QA_PORT=4630 QA_OUT=docs/data/chrono-qa-fixes-cmd016/fixed node scripts/chronoFixCmd016BrowserQa.mjs hud spill modes pause lifecycle`
- 경계 준수: `origin/main` push·배포 0 · 버전/패치노트 반영 0 · DB/외부 서비스 0 · 기존 worktree 미수정 · 로컬 커밋은 `tmp/chrono-qa-fixes-cmd016`에만.

---

## 7. 미검증 한계

- **사람 직접 플레이·청취 0판** — 수정 후 체감·조작은 승찬님 직접 확인 영역.
- **Android/iOS 실기기 0회 · Firefox/WebKit 0 · 하드웨어 가속 GPU·물리 120/144Hz 0** — 30/60/120/144Hz·불규칙 프레임은 **가상 rAF** 자동 검증이며 실제 물리 주사율·기기 측정이 아니다.
- 900ms 타이머는 실제 벽시계 `setTimeout`이 아니라 **가상 시계**로 가로채 검증했다(지연 값 900ms·남은 시간 복원 계산은 실제 `Date.now()` 기준 코드 그대로). 실제 기기의 타이머 지연·드리프트 정밀도는 미측정.
- 수정 구간 밖 동등성은 Node 하네스(대기 프레임 제외·ghost·자동 완벽 반격)와 브라우저 이벤트 타임라인 기준이다. 피격·피해·기록을 포함한 전체 판 동등성은 기존 단위 테스트(5,958건)·QA 재실행으로 대체했다.
- 대기 중 일시정지·타이틀 이탈 시나리오는 가상 시간 위에서 1회씩만 실행했다.

---

## 8. GPT 검토 요청

1. **CMD-20261225-016 기술 검수 판정** — 커밋 A `534196b`(HUD 1줄)·B `85106ef`(전환 가드 1조건)·문서/원자료 커밋 C, 전환 대기 중 신규 공격 생성 0건(20/20 시나리오), 900ms·첫 공격 조건·일시정지 복원·무한 홀드 영향 0 유지 확인.
2. **CMD-015 수치 정정 확인** — 분모 12,996 및 Glitch N/A 표기 반영 확인(변경 0).
3. **Beta 6.3.7 패치노트 초안 4항 확정 및 배포 승인 여부** — 실제 배포·버전 표기·KST 게시 시작 시각 반영은 검수·승인 후 다음 단계에서 수행(이번 사이클은 기록·보고만).
4. **다음 작업 CMD** — 마스터 계획서 순서상 다음은 기어 나이트 전수 QA(`VISUAL_FLICKER_FOLLOWUP_PENDING`·회전기어 통로·검격 정합성·무한모드 장시간 생존 포함)로 이해.
5. 새 CMD·Beta 6.3.7 배포가 내려와도 이번 서브에이전트에서는 기록·보고만 하고 push/배포하지 않음.
