# 타이틀 화면 추가 경량화 — BossPortrait · mirrorBattleFlow 분리 (CMD-20261224-013, 로컬 격리 후보 Beta 6.3.1)

- 지시: GPT **`CMD-20261224-013`** (스레드 <https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854>, 2026-12-24 20:06 KST 응답) — 승찬님 `[#8074] "계속 다음 작업해"` → GPT가 (A) BossPortrait 경량화를 1순위로 지정.
- 기준: 최신 라이브 `origin/main` **`6d0208e`** (`Beta 6.3.0`, 릴리스 코드 `f4b255a`, 롤백 `08a1d56`/`9ec3934`).
- 작업 격리: 새 worktree **`/workspace/BBS_portrait_opt_cmd013`** · 브랜치 **`tmp/performance-portrait-cmd013`** (기준 `6d0208e`).
- **경계 준수**: `origin/main` 머지·푸시·배포 0 · 원격 push 0 · Vercel env/운영 DB 변경 0 · Glitch/Root·추가 난이도·미러 공격 재설계 0 · `public/audio/*` 5트랙 변경 0 · `App.tsx`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·3보스 코드 0줄 변경 · `TitleScreen.tsx` 변경은 미러 상수 import 경로 1줄뿐(버전 표기 `Beta 6.3.0` 유지, 패치노트 모달 미수정 — 정식 버전 표기 `Beta 6.3.1`은 재검수·승인 단계 사항).

## 0. 커밋 (로컬 전용)

| 단계 | SHA | 내용 | 초기 JS (`index-*.js`) |
|---|---|---|---|
| 기준 | `6d0208e` | Beta 6.3.0 라이브 | `index-C01was3r.js` 382,515 B (gzip 118,786 B) |
| **P1** | **`ccdc522`** | BossPortrait 전용 경량 렌더러 분리 | `index-BBAAEPr6.js` **322,740 B** (gzip 101,968 B) — **−59,775 B (−15.63%)**, gzip −16,818 B (−14.16%) |
| **P3** | **`889358e`** | mirrorBattleFlow 타이틀 의존성 분리 | `index-BNbli7zz.js` **302,575 B** (gzip 94,927 B) — **−79,940 B (−20.90%)**, gzip −23,859 B (−20.09%) |
| 증거·문서 | (이 문서 커밋) | 문서·스크립트·`docs/data/portrait-opt-cmd013/*` | 변경 0 (문서 전용) |

- 기준선 `index-C01was3r.js` SHA-256 `9b90b01893c1bc63f73eda46789fecca0920b506f8e530b437fe65a7b8defc98` = 라이브 Beta 6.3.0 배포 번들과 동일.
- P1 `index-BBAAEPr6.js` SHA-256 `04b357d59a8ff47692c95db8db781b401aa9bd866edf7a05ec5a5a7e7d84a4a0` · P3 `index-BNbli7zz.js` SHA-256 `15ec5ec0e796c2f5da48c85fee3531d535c087e50bd3d28d787e050af9a7ac1a`.
- 원자료: `docs/data/portrait-opt-cmd013/bundle.json` · P1·P3는 각각 독자 커밋이며 P3 수치는 P1 커밋 위에서 추가로 측정한 값이다(P1→P3 −20,165 B / −6.25%, gzip −7,041 B / −6.90%).

## 1. P0 — Beta 6.3.0 기준선 의존성 재분석

수단: `scripts/portraitOpt013DepsAnalysis.mjs` (소스맵 귀속 + esbuild metafile 정적 import graph) · 원자료 `docs/data/portrait-opt-cmd013/analysis/baseline-deps.json`, `p1-deps.json`, `p3-deps.json`, `baseline-lazy-chunks.json`, `p3-lazy-chunks.json`.

- Beta 6.3.0에서 `TitleScreen → BossPortrait`·`TitleScreen → mirrorBattleFlow` 두 정적 엣지를 끊는다고 가정하면(이전 Beta 6.2.2 분석치 102,566 B에서 변경):
  | 가정 | 빠지는 모듈 | 생성 바이트 | 원본 대비 |
  |---|---|---|---|
  | BossPortrait만 끊음 | BossPortrait·render·gearKnightRender·voidRender·mirrorRender·voidBoss·gearKnight·effects | 83,349 B | −21.8% (gzip −19.8%) |
  | mirrorBattleFlow만 끊음 | mirrorBattleFlow | 3,916 B | −1.0% |
  | 둘 다 끊음 | 위 + mirrorBoss·mirrorBattleFlow·types | 103,845 B | −27.1% (gzip −25.7%) |
- 실제 index 정적 클로저의 앱 모듈(기준선 → P3): 제거 `gearKnightRender` 25,492 → `bossPortraitRender`·`mirrorEntityPrimitives`에 초상화 그리기 코드로 **재배치(21,436 + 1,487)**. 나머지가 실제 절감분이다.

| 모듈(생성 바이트) | 기준선 | P1 | P3 | 처리 |
|---|---:|---:|---:|---|
| `src/game/gearKnightRender.ts` | 25,492 | 0 | 0 | 보스 본체만 `bossPortraitRender.ts`로 추출, 전투 일러스트는 지연 청크로 |
| `src/game/render.ts` | 18,478 | 0 | 0 | `drawBoss`·`drawChronoFace`·기어 헬퍼만 추출, 탄환/아레나/플레이어는 지연 청크로 |
| `src/game/mirrorBoss.ts` | 16,406 | 16,370 | 0 | P3에서 타이틀 의존 제거(지연 청크로) |
| `src/game/voidBoss.ts` | 11,261 | 0 | 0 | 보이드 전투 전용 |
| `src/game/mirrorRender.ts` | 10,106 | 0 | 0 | 개체 판은 공용 프리미티브로 추출, 경고·판정 일러스트는 지연 청크로 |
| `src/game/voidRender.ts` | 9,198 | 0 | 0 | `drawVoidCore`만 추출 |
| `src/game/gearKnight.ts` | 6,141 | 0 | 0 | 기어 나이트 엔진(전투 전용) |
| `src/game/mirrorBattleFlow.ts` | 3,916 | 3,916 | 0 | P3에서 타이틀 상수를 분리 |
| `src/game/effects.ts` | 1,488 | 0 | 0 | voidRender 전용 |
| `src/game/bossPortraitRender.ts` (신규) | — | 21,412 | 21,436 | 초상·전투 공용 본체 그리기 |
| `src/game/mirrorEntityPrimitives.ts` (신규) | — | 1,487 | 1,487 | 미러 개체 판·색·좌표 공용 |
| `src/game/mirrorTitleMeta.ts` (신규) | — | — | 436 | 미러 타이틀 상수 |
| 나머지(index 잔존 앱 모듈) | 272,148 | 275,542 | 275,559 | PatchNotesModal 40,829·sound 25,907·TitleScreen 21,102·bestRecords 13,450 등 불변 |

- **남은 초기 모듈**: `PatchNotesModal` 40,829 B(모달 렌더 코드 정적 포함), `sound` 25,907 B, `bossPortraitRender` 21,436 B, `TitleScreen` 21,102 B, `bestRecords` 13,450 B, `SettingsModal` 6,770 B, `NicknamePreviewModal` 4,575 B 등. `bossPortraitRender` 21,436 B(초상 원본 그림 자체)와 `mirrorEntityPrimitives` 1,487 B는 외형·애니메이션을 유지하는 데 반드시 필요한 코드이며, 나머지(모달류 52 KB 등)는 이번 CMD 범위 밖이다(§8 남은 최적화).

## 2. P1 — BossPortrait 전용 경량 모듈 분리 (`ccdc522`)

- 신규 **`src/game/bossPortraitRender.ts`** (전투 일러스트·전투 엔진 의존 0):
  - `render.ts`에서 **그대로 이동**: `parseHex`·`mix`·`alpha`·`gearPath`·`drawOrbitGear`·`drawChronoFace`·`drawBoss` (시그니처·연산·수치 동일).
  - `gearKnightRender.ts`에서 **그대로 이동**: `gearShape`·`drawGear`·`drawGearKnightBoss`·`swordSwingPose`(검 자세 연출 전용, `slashFireTotals`·`slashFireAge` 공유).
  - `voidRender.ts`에서 **그대로 이동**: `CORE_RADIUS`·`drawVoidCore`.
  - 미러 초상: `drawMirrorPortrait(ctx)` — 아레나의 본체·분신1 판만 그린다. 기존 `BossPortrait`가 `mirrorProgram('normal', 1)`(전체 시간표·판정 데이터)을 만든 뒤 `drawMirrorScene(..., -5, {background:false, showHazards:false, fx:true})`로 그리던 결과와 **연산 순서·값을 그대로** 재현(공용 `drawMirrorEntity` 사용). 전투 시간표·프로그램·판정 코드 의존 제거.
- 신규 **`src/game/mirrorEntityPrimitives.ts`**: `MIRROR_COLORS`·`MIRROR_BODY`·`MIRROR_CLONE_ANCHORS`·`MirrorEntityId`·`drawMirrorEntity` — `mirrorRender.ts`의 `drawEntities`와 타이틀 미러 초상이 같은 단일출처를 쓴다(렌더러 복제 0).
- 기존 모듈은 **export API 유지**: `render.ts`는 `drawBoss`를, `gearKnightRender.ts`는 `drawGearKnightBoss`·`slashFireAge`·`slashFireTotals`를, `voidRender.ts`는 `CORE_RADIUS`·`drawVoidCore`를 재-export하고, 전투 전용 코드만 남긴다. `mirrorRender.ts`는 `MIRROR_COLORS` 재-export·`drawEntities`를 공용 프리미티브 호출로 대체(연산 동일).
- `BossPortrait.tsx`: `bossPortraitRender` 1개 모듈에서 4보스 그리기 함수를 import. 미러 분기에서 `mirrorProgram('normal', 1)` 생성·`mirrorScene` 로직 제거.
- **동적 청크로 단순 이동하지 않은 이유**(GPT 지침): 초상은 첫 화면부터 그리므로 동적 청크로 옮기면 엔진 모듈이 청크로 따라가 첫 페인트 후 비동기 로드될 뿐 다운로드가 줄지 않는다. 그래서 초상화에 필요한 최소 그리기 코드만 공용 경량 모듈로 남기고, 전투 전용 코드·엔진은 기존 보스별 동적 import에만 남겼다.
- P1 독립 효과: 초기 JS **382,515 → 322,740 B (−59,775 B, −15.63%)** · gzip **118,786 → 101,968 B (−16,818 B, −14.16%)**. 이 시점에 `render.ts`·`gearKnightRender.ts`·`voidRender.ts`·`mirrorRender.ts`·`voidBoss.ts`·`gearKnight.ts`·`effects.ts`가 index에서 빠지고, 지연 청크(`RotateNotice`·`achievementTrackers`·`VoidBattle` 등)로 이동했다.

## 3. P2 — 초상화 외형·애니메이션 동등성 검증

수단: `scripts/portraitOpt013Capture.mjs` · `scripts/portraitOpt013BattleCapture.mjs` (env-less `vite build` 결과를 로컬 `/BBS/` 정적 서버로 서빙, `requestAnimationFrame`을 가상 큐로 바꿔 프레임 수를 고정). 프레임 표기: **1f = 최초 페인트(tick=1)**, 이후 tick = rAF 펌프 횟수.

- 환경: **PC 1280×800 (dpr 1)** · **일반 모바일 390×844 (dpr 2, isMobile)** · **소형 모바일 320×568 (dpr 2, isMobile)**.
- 4보스 × 프레임: 공통 `1·30·60·120·300f` + 보스 고유 주기 대표 시점 **크로노 314f**(공전 기어0 주기 2π/0.02) · **기어 나이트 105f**(호흡 주기 2π/0.06≈104.7) · **보이드 209f**(촉수 주기 2π/0.03≈209.4) · 미러는 정지 장면(전투 시간표가 없는 초상)으로 1/30/60/120/300f.
- 결과(타이틀 메인 초상 캔버스 260×184 논리, `canvas.toDataURL('image/png')`):

| 항목 | 결과 | 증거 |
|---|---|---|
| 외형·애니메이션 픽셀 비교 | **69/69 캡처 PNG SHA-256 완전 일치 · 픽셀 차이 0** (3 환경 × 4보스 × 5~6프레임) | `docs/data/portrait-opt-cmd013/portraits/{baseline,after}/result.json` + PNG 69+69장 |
| 프레임별 해상도·투명도 | 모두 캔버스 크기 일치(PC 260×184, 모바일 520×368), 비투명 픽셀 최소 9,864(>0, 실제로 그려짐) | 위 `result.json`의 `nonTransparentPixels`·`sumRGB` |
| 반복 보스 선택 | 미러→크로노 재선택 30f 캡처가 첫 크로노 30f와 **3/3 환경 SHA-256 일치** | `repeatChecks` |
| rAF·리스너 해제 | 타이틀 최초 큐 1 → 보스 선택 후 1 → 보스 선택 그리드(카드 4 + 메인 해제) 4 → 재선택 후 1 (환경 3곳 동일, 잔여 0) | `viewports.*.queueSizes` |
| 콘솔·페이지·요청·DB | 콘솔 0 · 페이지 0 · 실패 요청 0 · DB 요청 0 | `result.json` |
| **전투 장면 동일 프레임** (공용 함수 추출분) | PC 1280×800 · 4보스 보통 전투 `전투 시작` 후 **30·120·180회 rAF 펌프** 캔버스 480×480 PNG — **12/12 SHA-256 완전 일치** (기준선 재실행 자기일치도 12/12) | `docs/data/portrait-opt-cmd013/battle/{baseline,baseline2,after}/result.json` + PNG 12장씩 |
| 호출 순서 교차검증 | 미러 초상 `drawMirrorScene(t=-5)` 연산 트레이스(51 ops: save→본체 판→분신1 판→restore)와 `drawMirrorPortrait` 동일 | `drawMirrorPortrait` 구현·§2 |

- 공용 추출로 전투 렌더러 결과도 바뀌지 않았음: `drawBoss`·`drawGearKnightBoss`·`drawVoidCore`·`drawMirrorEntity`를 실제 전투에서 같은 프레임에 비교해 바이트 일치.
- 캡처 이미지는 같은 파일명으로 `portraits/baseline/<환경>/<보스>-<프레임>f.png` ↔ `portraits/after/...` 비교하면 된다(예: `portraits/after/pc-1280x800/mirror-030f.png`).

## 4. P3 — mirrorBattleFlow 타이틀 의존성 분리 (`889358e`)

- `TitleScreen.tsx`가 쓰던 항목 목록: `MIRROR_PRACTICE_PATTERNS`·`MIRROR_ATTACK_LABEL`(런타임), `MirrorAttackId`(타입). `mirrorBattleFlow`는 `mirrorBoss`(C1·G1·V1·M1 공격 수치·시간표·생성기)를 정적 import하므로 타이틀 정적 클로저에 미러 엔진 16,370 B가 포함됐다.
- 신규 **`src/game/mirrorTitleMeta.ts`**: `MirrorAttackId`·`MIRROR_ATTACK_IDS`·`MIRROR_PRACTICE_PATTERNS`·`MIRROR_ATTACK_LABEL`의 **단일출처**(엔진 의존 0, 436 B).
  - `mirrorBoss.ts`: `MirrorAttackId`·`MIRROR_ATTACK_IDS`를 import하고 그대로 재-export(기존 소비자·테스트·스크립트 API 유지). **공격 수치·프로그램·판정·생성기 코드 변경 0줄** — 제거된 것은 타입 별칭 1줄·배열 상수 1줄과 그 재-export뿐.
  - `mirrorBattleFlow.ts`: `MIRROR_PRACTICE_PATTERNS`·`MIRROR_ATTACK_LABEL`을 재-export(기존 import 경로 유지). `MirrorBattle.tsx`는 계속 `mirrorBattleFlow`에서 라벨을 읽는다(지연 청크).
  - `TitleScreen.tsx`: `import { MIRROR_ATTACK_LABEL, MIRROR_PRACTICE_PATTERNS, type MirrorAttackId } from '../game/mirrorTitleMeta'` (1줄 교체, 공격 데이터 복제 0).
- P3 독립 효과(P1 위에서): 초기 JS **322,740 → 302,575 B (−20,165 B, −6.25%)** · gzip **101,968 → 94,927 B (−7,041 B, −6.90%)**. index에서 `mirrorBoss` 16,370→0, `mirrorBattleFlow` 3,916→0, 대신 `mirrorTitleMeta` 436 추가.
- 최종: 초기 JS **382,515 → 302,575 B (−79,940 B, −20.90%)** · gzip **118,786 → 94,927 B (−23,859 B, −20.09%)**.

### 최적화 합격 목표 대비

| 지표 | Beta 6.3.0 | 최소 합격 목표(−15%) | 권장 목표(−25%) | 최종(P3) | 판정 |
|---|---:|---:|---:|---:|---|
| 초기 JS raw | 382,515 B (382.52 kB) | ≤ 325,138 B (325.14 kB) | ≤ 286,886 B (286.89 kB) | **302,575 B (302.58 kB)** | 최소 **달성(−20.90%)** · 권장 미달 |
| 초기 JS gzip | 118,786 B (118.79 kB) | ≤ 100,968 B (100.97 kB) | ≤ 89,090 B (89.09 kB) | **94,927 B (94.93 kB)** | 최소 **달성(−20.09%)** · 권장 미달 |
| 기존 MP3 용량 | 5트랙 | 불변 | 불변 | 불변(§6) | 충족 |
| 외형·게임성 | 기준 | 변경 0 | 변경 0 | 초상 69/69·전투 12/12 바이트 일치 | 충족 |

- 권장 −25%에 못 미친 이유: 초상 원본 그림을 유지하려면 `bossPortraitRender` 21,436 B + `mirrorEntityPrimitives` 1,487 B가 초기 클로저에 남아야 한다(이전 분석의 103,845 B에는 `BossPortrait`·모듈 전체 제거를 가정했으나 실제로는 초상화 그리기 코드가 필요). 남은 큰 초기 모듈(`PatchNotesModal` 40,829 B·`sound` 25,907 B·`bestRecords` 13,450 B 등)은 이번 CMD 범위 밖이며, GPT 지침("외형과 안정성을 훼손해야만 달성할 수 있다면 무리하게 강제하지 말고 실제 절감량과 원인을 보고")에 따라 추가 축소는 하지 않았다.
- "코드를 다른 청크로 옮겨 초기 번들만 작아 보이게" 한 것이 아님을 §5의 전체 JS 누적 다운로드(타이틀 조작 가능·+1s·+3s·사전 로딩 완료·전투 조작 가능)로 확인했다. 사전 로딩 완료 시점 누적 JS도 기준선보다 줄고(모바일 transfer 139,282→125,224 B, −10.1%), 첫 미러 전투 조작 가능 시점 누적 JS도 줄었다(160,089→154,581 B, −3.4%). 단, 지연 청크로 옮겨진 미러 엔진의 첫 미러 진입 파싱 비용은 §5.3 참고.

## 5. P4 — 성능·전송량·비회귀 검증

### 5.1 전/후 성능 (각 5회, 중앙값) — `scripts/portraitOpt013Measure.mjs`

원자료: `docs/data/portrait-opt-cmd013/perf/{baseline,after}/{desktop,mobile-4x-fast3g}.json`, 요약 `perf/comparison.json`.
환경: Desktop Chromium 1280×800 / Mobile 390×844 isMobile · **CDP CPU 4× 제한 · 1.6 Mbps·750 kbps·RTT 150 ms(Fast 3G 모사)** · headless(서버) 측정이며 실제 실기기 값이 아님. 10회(5+5) 모두 유효 실행, 오류 0.

| 지표 (중앙값) | Desktop 기준 | Desktop 후 | Δ | Mobile 기준 | Mobile 후 | Δ |
|---|---:|---:|---:|---:|---:|---:|
| 타이틀 최초 텍스트 | 57 ms | 52 ms | −8.8% | 1,099 ms | 1,001 ms | −8.9% |
| **타이틀 조작 가능** | 57 ms | 52 ms | −8.8% | **1,100 ms** | **1,002 ms** | **−8.9%** |
| **초상화 최초 표시** | 68 ms | 62 ms | −8.8% | **1,177 ms** | **1,080 ms** | **−8.2%** |
| 초기 JS raw | 382,515 B | 302,575 B | −20.9% | 382,515 B | 302,575 B | −20.9% |
| 초기 JS gzip(transfer) | 119,086 B | 95,227 B | −20.0% | 119,086 B | 95,227 B | −20.0% |
| JS 파싱(백그라운드) | 6.8 ms | 5.1 ms | −25.0% | 615.8 ms | 495.3 ms | −19.6% |
| JS 모듈 평가 | 4.2 ms | 3.9 ms | −7.1% | 19.2 ms | 20.0 ms | +4.2% |
| JS 함수 호출 | 37.4 ms | 18.9 ms | −49.5% | 166.1 ms | 165.7 ms | −0.2% |
| JS 컴파일 | 12.9 ms | 12.8 ms | −0.8% | 58.0 ms | 64.9 ms | +11.9% |
| 타이틀 ScriptDuration | 25.0 ms | 22.9 ms | −8.4% | 120.8 ms | 128.9 ms | +6.7% |
| 타이틀 TaskDuration(CPU) | 67.8 ms | 63.4 ms | −6.5% | 378.3 ms | 412.3 ms | +9.0% |
| 타이틀 JS heap | 3.20 MB | 3.09 MB | −3.5% | 3.14 MB | 3.07 MB | −2.1% |
| 보스 선택 그리드 열기 | 71 ms | 72 ms | +1.4% | 315 ms | 300 ms | −4.8% |
| 보스(기어 나이트) 선택 전환 | 77 ms | 81 ms | +5.2% | 292 ms | 232 ms | −20.5% |
| 미러 선택 전환 | 87 ms | 71 ms | −18.4% | 172 ms | 199 ms | +15.7% |
| 사전 로딩 완료 | 279 ms | 272 ms | −2.5% | 1,746 ms | 1,681 ms | −3.7% |
| 미러 첫 전투 진입(즉시 클릭)† | 62 ms | 47 ms | −24.2% | **415 ms** | **890 ms** | **+114.5%** |
| 미러 재입장 | 38 ms | 37 ms | −2.6% | 101 ms | 104 ms | +3.0% |
| 전투 시작(인트로 버튼 후) | 38 ms | 36 ms | −5.3% | 66 ms | 85 ms | +28.8% |
| 전투 10초 평균 FPS | 60.0 | 60.0 | 0% | 60.1 | 60.0 | −0.2% |
| 전투 p95 / p99 / max | 16.7 / 16.8 / 16.8 ms | 16.7 / 16.8 / 16.8 ms | 0% | 16.7 / 16.8 / 16.8 ms | 16.7 / 16.8 / 16.8 ms | 0% |
| 25ms 초과 프레임 | 0 | 0 | — | 0 | 0 | — |
| 전투 heap 시작 / 10초 Δ | 5.77 MB / −0.75 MB | 4.70 MB / −0.12 MB | — | 5.99 MB / −0.25 MB | 5.96 MB / −1.03 MB | — |

† 미러 첫 전투 진입은 "미러 카드 선택 직후(사전 로딩 200ms 디바운스 전) **즉시** `보스전 도전` 클릭" 시나리오다. **이 항목의 모바일 악화는 재현 가능하며 원인·완화 경로를 아래 5.3에 분리 기재한다.**

### 5.2 전체 JS 누적 다운로드 타임라인 (transfer, gzip 전송 기준 / 괄호 raw)

| 시점 | Desktop 기준 | Desktop 후 | Mobile 기준 | Mobile 후 |
|---|---:|---:|---:|---:|
| 타이틀 조작 가능 | 119,086 (382,515) | **95,227 (302,575)** −20.0% | 119,086 (382,515) | **95,227 (302,575)** −20.0% |
| 최초 진입 +1 s | 139,282 (436,186) | 125,224 (388,366) −10.1% | 139,282 (436,186) | 125,224 (388,366) −10.1% |
| 최초 진입 +3 s | 139,282 (436,186) | 125,224 (388,366) −10.1% | 139,282 (436,186) | 125,224 (388,366) −10.1% |
| 선택 보스(크로노) 사전 로딩 완료 | 139,282 (436,186) | 125,224 (388,366) −10.1% | 139,282 (436,186) | 125,224 (388,366) −10.1% |
| 첫 미러 전투 조작 가능 | 148,569 (461,880) | 143,069 (442,347) −3.7% | 160,089 (494,657) | 154,581 (475,124) −3.4% |

- 콜드 타이틀 시 보스 청크·mp3 요청 0(5/5회) → 유휴 후 사전 로딩은 선택 보스 `BossBattle` 청크 **1종만**(다른 3보스 청크 0, mp3 0). 기준선과 동일 동작.
- 사전 로딩 청크 구성 변화: 기준선 `BossBattle(35,141)+RotateNotice(12,856)+gearKnightCurve(4,480)+achievementTrackers(1,194)` → 후보 `BossBattle(35,141)+RotateNotice(21,720)+gearKnightCurve(4,480)+achievementTrackers(24,450)`. 공용 청크에 전투 렌더러·엔진 일부가 모였지만 총 전송은 139,282→125,224 B로 감소.

### 5.3 모바일 미러 첫 전투 진입 — 즉시 클릭 vs 사전 로딩 후 (재현성 분리)

`scripts/portraitOpt013EntryScenarioQa.mjs` · `docs/data/portrait-opt-cmd013/entry-scenario/*.json` (모바일 390×844·CPU 4×·1.6 Mbps/RTT 150 ms · 각 3회).

| 시나리오 | 기준선 (3회 / 중앙값) | 후보 P3 (3회 / 중앙값) | Δ |
|---|---:|---:|---:|
| **선택 직후 즉시 클릭** (사전 로딩 디바운스 200 ms 전) | 422 / 436 / 420 → **422 ms** | 891 / 904 / 895 → **895 ms** | **+473 ms (+112%)** |
| **선택 후 1 s 대기(사전 로딩 완료) 뒤 클릭** | 131 / 129 / 121 → **129 ms** | 125 / 138 / 156 → **138 ms** | **+9 ms (+7%, 사실상 동등)** |

- 원인(원자료 `analysis/{baseline,p3}-lazy-chunks.json`): 기준선에서 index에 있던 `mirrorBoss.ts` 16,752 B·`mirrorRender.ts` 8,610 B·`mirrorBattleFlow.ts` 3,503 B가 지연 청크로 이동해 `MirrorBattle` 청크가 **25,694 → 53,981 B (gzip 9,287→17,845 B)**가 됐다. 즉시 클릭 시 이 청크를 그때 내려받고 V8 백그라운드 파싱(CPU 4×에서 110→222 ms)·모듈 평가·마운트를 그 시점에 지불한다. 사전 로딩이 끝난 뒤엔 청크가 캐시·평가되어 있어 진입 시간은 기준선과 같다.
- 동일한 구조적 이동이 `VoidBattle`(30,400→48,951 B, voidBoss·voidRender 포함)·`RotateNotice`·`achievementTrackers` 청크에도 생기나, 크로노·기어 나이트의 진입 청크 크기는 기준선과 동일(35,141 / 32,777 B)이고 공용 청크는 사전 로딩 단계에서 받는다.
- 이 트레이드오프는 P1(mirrorRender 이동)과 P3(mirrorBoss·mirrorBattleFlow 이동)를 합친 결과다. 완화안 후보와 부작용:
  1. **보스 선택 직후 사전 로딩 즉시 시작(디바운스 0)**: 사전 로딩 실험에서 즉시 클릭 진입 873→444 ms 수준으로 회복 확인했으나, 기존 Beta 6.2.3 검수 항목 `rapid-switch-debounce-only-final-boss`(빠른 연속 변경 시 중간 보스 청크 요청 0)를 깨뜨린다 → **미적용**.
  2. **미러 엔진을 초기 index에 유지**: 즉시 진입은 기준선 수준으로 돌아가지만 초기 JS가 322.9 kB(−15.6%, 최소 목표 간신히)로 늘고 P3 이득이 사라진다 → **미적용**.
  3. 현 상태 유지: 타이틀 최초 로딩·초상화 최초 표시·사전 로딩 후 진입·재입장·전투 FPS·전체 누적 전송량은 모두 개선/동등하고, 즉시 클릭 미러 첫 진입만 +473 ms다. **GPT 판정 대상**으로 남긴다.
- 참고: 즉시 클릭 경로에서도 "접속 → 미러 첫 전투 조작 가능" 총 시간은 기준선 1,100(타이틀)+... 대비 후보가 타이틀 −98 ms + 진입 +473 ms = 약 +375 ms다(타이틀 이득이 일부 상쇄). 사전 로딩 후 경로는 −89 ms 개선.

### 5.4 정적 검증·전체 자동 테스트

- `npm run typecheck` **통과**(0 errors).
- `npx eslint src` **0 errors** (기존 warning 1 `BossBattle.tsx:1234`만; 신규 warning 0 — GPT 체크리스트의 "신규 오류·경고 0" 충족).
- `npm test` **22스위트 5,958검사 전부 통과** — 21스위트 5,703검사 일괄 + `mirror-generator` 255검사 단독 실행(약 200초, 분할 없음). 스위트별: nickname 76 · auth 67 · chrono 404 · achievements 51 · void 545 · void-fade 37 · gear 81 · playtest 91 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · void-dodge 51 · void-endless 104 · mirror 984 · mirror-generator 255 · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · sound 139 · records 89 · records-weblocks 197 · mirror-edge 490.
- `npm run test:frame-pacer` **64/64**.
- `vite build` 성공. 최종 `dist/` 청크(gzip): `index-BNbli7zz.js` 302.58 kB(94.93) · `MirrorBattle-8iVE7fEA` 53.98(17.55) · `VoidBattle-DyzBTMjH` 48.95(16.55) · `BossBattle-BmL6CYBx` 35.14(11.75) · `GearKnightBattle-DBfWXHCt` 32.78(11.21) · `achievementTrackers-D4-My-k6` 24.45(8.01) · `RotateNotice-CN3XdUj3` 21.72(7.85) · `gearKnightCurve-CaP2730I` 4.48(1.18) · `index-kwkn_4ya.css` 37.95(6.93) · `index.html` 1.75 kB. `dist/assets/*.js`에 glitch/글리치/비밀 문자열 **0**. `dist/audio/*` 5트랙 = `public/audio/*` SHA-256 불변.

### 5.5 비회귀 체크리스트 (GPT CMD-013 §4)

| 항목 | 결과 | 근거 |
|---|---|---|
| 기존 4보스 전투 진입 정상 | **통과** — 4보스 보통 전투 진입·전투 시작·180f 진행 | `battle/after/result.json` |
| 4보스 초상화 외형·애니메이션 유지 | **통과** — 69/69 PNG 바이트 일치 | `portraits/after/result.json` |
| 미러 일반·불가능·무한·연습 진입 정상 | **통과** — 4/4 진입(clock 60·bossTurn·캔버스 렌더), `__mirrorBattle.read()` 정상 | `mirror-modes/result.json`, `smoke/qa-capture.json`(불가능·연습 G1 강화·hard-4) |
| 미러 Beta 6.3.0 공격 프로그램 불변 | **통과** — `mirrorBoss.ts` 변경은 타입/상수 재-export뿐(수치·프로그램·판정 0줄), 관련 테스트 984+255+122+31+56+490 통과 | `git diff ccdc522..889358e -- src/game/mirrorBoss.ts`, `mirror*.test.ts` |
| 코드 스플리팅 및 선택 보스 사전 로딩 유지 | **통과** — 콜드 보스 청크 0·mp3 0, 유휴 후 `BossBattle` 1종만 | `perf/*/integrity`, `smoke/qa-capture.json` |
| 청크 로딩 중 취소·실패·재시도 정상 | **통과** — 사전 로딩 abort 자동 복구 `?retry=1`, 404 에러 화면·2회째 새로고침 안내·새로고침 후 복구, rapid-switch 디바운스, double-click 단일 시작 등 **27/27** | `validation/result.json` |
| BGM P0+P1 로딩 경쟁 방지 유지 | **통과** — `test:sound` 139검사, 미러 BGM 첫 진입 1회→재입장 +1회(누적 2) | `smoke/qa-capture.json` |
| 미러 BGM 59.35초 유지 | **통과** — `mirror.mp3` 200 · 950,482 B · 디코드 **59.350204 s** 2ch 44.1kHz | `smoke/qa-capture.json` |
| Web Locks 및 기존 로컬 기록 유지 | **통과** — `test:records-weblocks` 197 + `test:records` 89, `bestRecords.ts` 0줄 변경 | 테스트·`git diff --stat` |
| 60Hz 페이서 유지 | **통과** — `framePacer` 64/64, 파일 0줄 변경 | 테스트 |
| 기존 5트랙 SHA-256 불변 | **통과** — title `280d1dba…1fc06` · chrono `244c7506…3cb3f0f` · gearknight `26bad07e…9bc7` · void `649d5956…9334a` · mirror `dac87311…2d08dd`(950,482 B), `dist/audio` 동일 | `bundle.json`·sha256sum |
| TypeScript 오류 0건 | **통과** | `npm run typecheck` |
| ESLint 신규 오류·경고 0건 | **통과** — 0 errors, 기존 warning 1만 | `npx eslint src` |
| 전체 자동 테스트 통과 | **통과** — 22스위트 5,958검사 | §5.4 |
| 콘솔·페이지 오류 0건 | **통과** — 초상 캡처·전투 캡처·스모크·미러 모드·검증 QA 콘솔 0·페이지 0 | 각 `result.json` |
| DB 요청 없는 격리 QA | **통과** — 모든 QA 스크립트 DB 요청 0·쓰기 0 (성능 계측기도 DB 요청 0 재확인) | 각 `result.json` |

- 성능 계측기(모바일 5회)에서만 `GET /BBS/audio/title.mp3 · net::ERR_ABORTED` 1건/회가 잡혔고 **기준선·후보 모두 동일(5/5)** — 타이틀 BGM 요청이 보스 화면 전환 시 기존 BGM 로직에서 abort되는 기존 동작이며 신규 실패가 아니다. 콘솔 오류·페이지 오류·DB 요청은 0.

## 6. 음원·보존 확인

- `public/audio/*` 5트랙 SHA-256 기준선과 동일(위 표). `mirror.mp3` 950,482 B · 59.350204초 유지.
- 변경 파일(코드 커밋 합계): 신규 `src/game/bossPortraitRender.ts`·`mirrorEntityPrimitives.ts`·`mirrorTitleMeta.ts`, 수정 `BossPortrait.tsx`·`render.ts`·`gearKnightRender.ts`·`voidRender.ts`·`mirrorRender.ts`·`mirrorBoss.ts`·`mirrorBattleFlow.ts`, `TitleScreen.tsx`(import 1줄). 그 외 `App.tsx`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·`types.ts`·`modes.ts`·3보스 컴포넌트·`package.json`·`PatchNotesModal.tsx`·`public/audio/*` 변경 0.
- DB·Supabase·Vercel env·Glitch/Root 변경 0. 원격 push 0.

## 7. 스크립트와 재현 방법

| 스크립트 | 용도 | 출력 |
|---|---|---|
| `scripts/portraitOpt013DepsAnalysis.mjs` | 기준선/P1/P3 index 모듈 귀속·엣지 컷 추정 | `docs/data/portrait-opt-cmd013/analysis/*-deps.json` |
| `scripts/portraitOpt013LazyChunkAnalysis.mjs` | 지연 청크별 모듈 귀속(트레이드오프 근거) | `analysis/*-lazy-chunks.json` |
| `scripts/portraitOpt013Capture.mjs` | 초상 결정론 캡처(3환경 × 4보스 × 프레임) | `portraits/{baseline,after}/` |
| `scripts/portraitOpt013BattleCapture.mjs` | 전투 동일 프레임 캡처(4보스 × 30/120/180f) | `battle/{baseline,baseline2,after}/` |
| `scripts/portraitOpt013Measure.mjs` | 성능·전송량 전/후 5회 계측(desktop·mobile) | `perf/{baseline,after}/*.json` |
| `scripts/portraitOpt013EntryScenarioQa.mjs` | 모바일 미러 즉시/사전 로딩 후 진입 비교 | `entry-scenario/*.json` |
| `scripts/portraitOpt013ValidationQa.mjs` | 사전 로딩·청크 취소/실패/재시도 27항 | `validation/result.json` |
| `scripts/portraitOpt013MirrorModesQa.mjs` | 미러 일반·불가능·무한·연습(C1) 진입 | `mirror-modes/result.json` |
| `scripts/beta630SmokeQa.mjs` (기존) | Beta 6.3.0 통합 스모크(사전 로딩·BGM·연습 띠) | `smoke/qa-capture.json` |

예:
```bash
export PATH=/workspace/.node/node-v22.14.0-linux-x64/bin:$PATH
export PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers
export LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu
npx vite build                       # 또는 기준선: git checkout 6d0208e 후 build
node scripts/portraitOpt013Capture.mjs --dir dist --label after --out docs/data/portrait-opt-cmd013/portraits/after
node scripts/portraitOpt013Measure.mjs --dir dist --label after --env mobile-4x-fast3g --runs 5 --out docs/data/portrait-opt-cmd013/perf/after/mobile-4x-fast3g.json
```

- 기준선 빌드·캡처·계측 산출물은 `/workspace/cmd013-evidence/{baseline-dist,p1-dist,p3-dist,...}`(로컬 보존)에서 생성했고, 비교에 필요한 JSON·PNG는 `docs/data/portrait-opt-cmd013/`에 함께 커밋했다.

## 8. 남은 최적화 가능성·위험·미검증

- **남은 초기 축소 여지(범위 밖, 이번 CMD 미적용)**: `PatchNotesModal` 40,829 B(조건부 모달), `SettingsModal` 6,770 B, `NicknamePreviewModal` 4,575 B를 `React.lazy`로 지연하면 추가 −50 KB(약 −16%) 여지가 있으나, 첫 탭 지연·모달 로딩 UX·기존 검수 영향이 있어 별도 CMD·검토가 필요하다. `sound.ts` 25,907 B는 타이틀 SFX/BGM 제어에 실제 필요.
- **모바일 즉시 클릭 미러 첫 진입 +473 ms**: §5.3 참고(지연 청크 커진 대가). GPT 판정에 따라 ① 현 상태 수용 ② 즉시 사전 로딩(디바운스 조건 완화) ③ 미러 엔진 일부 초기 유지 중 선택이 필요하다.
- **미검증 유지**: 사람 직접 플레이·청취 0회 · Android/iOS 실기기 0회(Fast 3G·CPU 4× 모사는 서버 headless) · Firefox/WebKit · 물리 120/144Hz · CDP 스로틀 환경에서의 실기기 대표성. FPS·heap은 서버 headless 참고값이다.

## 9. GPT 검수 요청 항목

1. P1(`ccdc522`)·P3(`889358e`) 독립 커밋·절감량·기준선 적합성 판정.
2. 초상 69/69·전투 12/12 바이트 일치 및 rAF 해제·반복 선택 동등성 인정.
3. 최소 목표(−15%) 달성·권장 목표(−25%) 미달의 사유(초상 원본 그림 22.9 KB 유지·범위 밖 모듈) 수용 여부.
4. **모바일 즉시 클릭 미러 첫 진입 +473 ms**(§5.3)에 대한 판정: 수용 / P0 보완(어떤 방향이든) 지시 여부.
5. 남은 최적화(모달 lazy 등)·미검증 항목 범위 확인, Beta 6.3.1 배포 후보 채택 여부는 재검수 후.


## 10. GPT 재검수 결과 (2026-12-24, 스레드 응답)

- **판정: `CMD-20261224-013 — 타이틀 경량화 재검수` — 경량화 구현 합격 · 외형 동등성 합격 · 모바일 진입 성능 보완 필요 · Beta 6.3.1 조건부 후보 채택 · `OPTIMIZATION_ACCEPTED / ENTRY_LATENCY_REVIEW_PENDING`.**
- 검수표 전 항목 합격/달성: P1·P3 합격, 독립 커밋 합격, 초기 JS −20.90%·gzip −20.09% 최소 목표 달성, 권장 −25% 미달은 허용(*"기존 초상화의 품질을 유지하기 위해 필요한 렌더링 코드까지 제거하는 것은 올바른 최적화가 아니야"*), 누적 다운로드 감소 합격, 외형·애니메이션 동등성 인정·표준 검수 방식으로 제안, rAF 큐 정리 합격, 미러 공정성 게이트 38개 재실행 불필요.
- 모바일 미러 즉시 진입 +473 ms는 성능 회귀에 해당 → **VoidBattle 청크 증가(30.40→48.95 kB)분 보이드 즉시 진입 회귀도 확인 필요**. 완화안 중 디바운스 전면 제거·미러 엔진 초기 복귀 비권장, 현재 후보 유지 조건부 가능, **명확한 전투 진입 의도 기반 사전 로딩 실험 권장**.
- **다음 작업 `CMD-20261224-014` — 지연 청크 진입 성능 보완** (새 격리 브랜치 `tmp/performance-entry-cmd014`, CMD-013 후보 `5179c45` 보존, 기준 `6d0208e`, 라이브 Beta 6.3.0 유지): P0 4보스 × 7시나리오(즉시/100ms/200ms/500ms/1초 이상/빠른 변경/재입장, 미러·보이드 우선, 클릭 후 + 선택→전투 조작 가능 전체 시간), P1 실험 A(`pointerdown` 등 명확한 입력 시점 사전 로딩, 200ms 디바운스 유지, Promise 공유)·실험 B(선택 확정/임시 구분 가능 시 확정 보스만 빠르게), P2 합격 기준(초기 JS 절감 유지, 모바일 미러 즉시 진입 895 ms 대비 개선·가능하면 ≤700 ms, 일반 진입 동등 이상, 불필요 청크·중복 0, BGM 사전 다운로드 신규 0, 판정·밸런스 변경 0, 신규 오류 0; 미달·악화 시 변경 폐기·CMD-013 원본 유지 가능).
- **보류**: PatchNotesModal(40.83 kB) 동적 로딩은 후속 별도 CMD · Beta 6.3.1 라이브 배포 보류 · 미러 밸런스 승찬님 피드백 대기 · Glitch 신규/Root 착수 금지. 상세는 `docs/GPT_TO_PICKLE.md` 하단.
