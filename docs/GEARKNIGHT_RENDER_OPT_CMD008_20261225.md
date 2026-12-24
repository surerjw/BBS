# 기어 나이트 렌더링 구조 최적화 1차 — 반복 기하 경로 캐시 (CMD-20261225-008)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-25 (Asia/Seoul)
- 기준 라이브: `origin/main` **`ceefd94`** · 릴리스 코드 **`bd22a39`** · **Beta 6.3.3** (2026-12-25 06:19 KST 게시 시작 · GPT 최종 배포 검수 합격)
- 작업 격리: worktree **`/workspace/BBS_gearknight_render_cmd008`** · 브랜치 **`tmp/gearknight-render-opt-cmd008`** (`ceefd94` 분기 · 로컬 전용 · push/배포 0)
- 지시: GPT **`CMD-20261225-008`** (`docs/GPT_TO_PICKLE.md` 하단) + 마스터 자율 실행 계획서(`docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`)

> **요약 (결론 먼저)**
> 1. **P0 원인**: 기어 나이트 프레임은 **소프트웨어 래스터(Paint) 지배적**(모바일 4× CDP Trace Paint 24.18ms vs JS FireAnimationFrame 4.11ms). Canvas 호출은 보스 본체 계열 `drawGearKnightBoss` 409 + `gearShape` 306 + `drawGear` 95 + 아레나 `paintArena` 407 = **약 1,217콜/프레임이 항상 고정**이고, 여기에 패턴별로 던진 기어 `drawThrownGear` 243~1,205·`gearToothPath` 121~787, 검격 `slashCutLens` 324~637·`drawSlashWindup` 160~496, 회전기어 `drawRotor` 234, 연쇄 기어 `drawChainGear` 226이 더해짐(총 1,632~3,845콜/프레임).
> 2. **후보 A — `Path2D` 경로 재사용(1순위)**: `gearToothPath`·`gearShape`·단일 원/호/직선·회전기어 쐐기/호/홈/경계 마커·검격 예고 눈금·던진 기어 스포크/리벳을 **형상 결정값 키의 `Path2D` 캐시**로 재사용(회전·이동·스케일은 기존 `ctx.rotate/translate` 실시간 그대로, 색·알파·선 굵기·그림자·`shadowBlur` 유지). `Path2D` 미지원·실패 시 기존 ctx 경로로 1회 폴백. **같은 tick 480×480 픽셀 100% 일치**(합성 524/524 + 실게임 152/152 + 타이틀 초상 14/14). 동일 tick Canvas 콜 **−31~−51%**.
> 3. **후보 B — 제한적 오프스크린 이미지 캐시(독립 실험)**: 기어 나이트 전투의 **아레나 정적 하단 레이어**에 기존 크로노 캐시(`drawArenaCached` · 비표시 480×480 `<canvas>` 1개, 1회 생성·페이지 수명 공유)를 그대로 재사용(코드 2줄 — import·호출 1줄 교체). 분침·초침·상단·흔들림 계약 동일, **픽셀 100% 일치**. 보스 본체·회전기어·검격·기본형 기어는 벡터 그대로(이미지 캐시 안 함).
> 4. **성능(각 5회 중앙값, headless Chromium 131 · 소프트웨어 래스터 · 모바일 모사는 CPU 스로틀)** — `gearknight-playtest-12`(무한 12사이클) 9초 창:
>    - **A 단독**: mobile 4× **31.8→34.2 FPS(+7.5%)** · lowend 6× **21.3→22.5(+5.6%)** · Paint 24.18→24.07ms · JS 4.11→3.62ms · 콜 −31.9%.
>    - **B 단독**: mobile **31.8→38.9(+22.3%)** · lowend **21.3→25.0(+17.4%)** · Paint **24.18→21.09ms(−12.8%)** · 콜 −7.5%.
>    - **A+B**: mobile **31.8→38.4(+20.8%)** · lowend **21.3→25.4(+19.2%)** · Paint **24.18→20.90ms(−13.6%)** · JS 4.11→3.76ms · 콜 **5,014→3,035(−39.5%)** · work avg desktop 1.15→1.02ms · mobile 5.03→3.95ms(−21.5%) · lowend 7.34→6.56ms(−10.6%).
>    - 권장 목표(mobile 36.3+ / lowend 24.6+)를 **A+B·B 단독 달성**. A 단독은 미달. **A+B 채택 제안**(B와 mobile 동등 범위, lowend·콜·work 최우수).
> 5. **정적·단위·회귀**: typecheck 0 · eslint src 0 errors(기존 warning 1) · `npm test` **22스위트 5,958건 전부 통과** · frame-pacer **64/64** · vite build(env-less) 성공 · 음원 5트랙 SHA-256 불변 · Glitch 0 · 4보스 회귀 QA **25/25** · 콘솔/페이지 오류 0 · DB 요청/쓰기 0.
> 6. **상태**: 로컬 후보 · **Beta 6.3.4 후보(미배포)** · GPT 기술 검수 대기. 합격 시 Beta 6.3.4 자율 배포(롤백 기준 **Beta 6.3.3 `bd22a39`**).

---

## 0. 변경 범위·커밋

| 구분 | 내용 |
|---|---|
| 후보 A 코드 커밋 | **`b937c3e`** `perf(gearknight): 반복 기하 Path2D 경로 캐시 후보 A (CMD-20261225-008)` — `src/game/gearKnightRender.ts` · `src/game/bossPortraitRender.ts` |
| 후보 B 코드 커밋 | **`731acdc`** `perf(gearknight): 아레나 정적 하단 오프스크린 캐시 재사용 후보 B (CMD-20261225-008)` — `src/components/GearKnightBattle.tsx` (+4/−2, import `drawArena`→`drawArenaCached`, 호출 1줄 교체 + 주석) |
| 소스 diff(전체 A+B) | `src/game/gearKnightRender.ts` +534/−154 · `src/game/bossPortraitRender.ts` +176/−… · `src/components/GearKnightBattle.tsx` +4/−2 (총 3파일, `git diff ceefd94 --stat -- src`: 560 insertions / 156 deletions) |
| 변경 0 | `src/game/render.ts`(크로노 캐시 6.3.3 그대로) · `gearKnight.ts`·`gearKnightCurve.ts`·`bossPortraitRender.ts`의 크로노/보이드/미러 그리기 함수 · `BossBattle.tsx`·`VoidBattle.tsx`·`MirrorBattle.tsx`·`App.tsx`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·`effects.ts`·`counter.ts`·`bullets.ts`·`TitleScreen.tsx`·`PatchNotesModal.tsx`·`public/audio/*`·`package.json`·`tests/` — **0줄** |
| B 단독 실험 | 기준선(`ceefd94`) 소스 + `GearKnightBattle.tsx` 아레나 캐시 2줄만 적용해 별도 빌드(`dist-b`)로 독립 측정 — A와 한 커밋에 섞지 않음 |
| 번들(env-less) | 기준선 초기 JS `index-ed4maNxK.js` **269,957 B**(gzip 82.55 kB) → A+B `index-Buu_k-7u.js` **271,298 B**(gzip 83.01 kB, **+1,341 B/+460 B gzip** — `bossPortraitRender.ts` 공용 Path2D 캐시 헬퍼, 타이틀 초상과 전투 공용) · `GearKnightBattle` 청크 32,777 B 동일 · 공용 `achievementTrackers` 24,450→28,277 B(+3,827, 기어 나이트 렌더 캐시 코드) · 공용 `RotateNotice` 22,236→22,197 B(−39) · CSS 38,042 B 동일 |
| 환경 보호 | `origin/main` push·배포 0 · DB/Supabase/Vercel env 변경 0 · Glitch/Root 0 · `public/audio/*` 5트랙 SHA-256 불변 |

## 1. P0 — 기어 나이트 함수별 렌더링 비용 재분석

- 하네스: `scripts/gearRenderP0Probe.mjs` — 비압축 빌드(`vite build --minify false`, `dist-p0`)에서 Canvas 2D 메서드/속성 setter를 감싸 **`Error.stack` 최상단 JS 함수별로 호출 귀속**(desktop 1280×800, 무스로틀, 시나리오당 4초), CDP V8 Profiler(200µs 샘플)로 JS self time, CDP Trace로 Paint/FireAnimationFrame 분해. 원자료 `docs/data/gearknight-render-cmd008/p0/*.json`.
- 대표 시나리오(연습=강화형, 스테이지=진입 직후 관찰, 무한=playtest 8·12): 원자료 JSON에 함수별 콜/연산·상태 샘플 포함.

### 1-1. 같은 tick·같은 조건의 함수별 Canvas 호출 (콜/프레임, desktop)

| 시나리오 | 총 콜/프레임 | drawGearKnightBoss | gearShape | drawGear | paintArena(아레나) | drawThrownGear | gearToothPath | drawRotor | drawChainGear | slashCutLens | drawSlashWindup | 기타 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| easy-stage1 (던지기 기본) | 1,632 | 409 | 307 | 96 | 407 | 243 | 121 | – | – | – | – | drawPlayer 23, strokeArenaNeedles 12 |
| throw-enhanced (강화형) | 1,959 | 409 | 306 | 96 | 407 | 448 | 222 | – | – | – | – | drawParticles 18, drawPlayer 23 |
| hard-stage1 | 1,994 | 409 | 306 | 95 | 407 | 482 | 242 | – | – | – | – | drawPlayer 23 |
| impossible-stage1 | 3,540 | 407 | 305 | 95 | 405 | **1,205** | **787** | – | 227 | – | – | drawParticles 31, drawPlayer 23 |
| rotor-enhanced | 1,501 | 409 | 307 | 96 | 407 | – | – | **234** | – | – | – | drawPlayer 23 |
| slash-basic | 1,837 | 413 | 306 | 96 | 407 | – | – | – | – | **324** | **160** | drawSlashStrike 29, drawSlashWarningLine 20, drawDangerBand 13 |
| slash-enhanced | 1,918 | 414 | 306 | 96 | 407 | – | – | – | – | **384** | **169** | drawSlashStrike 33 |
| chain-enhanced | 3,109 | 408 | 306 | 95 | 406 | **931** | **642** | – | 226 | – | – | drawParticles 27, drawPlayer 23 |
| endless8 (playtest=8) | 3,845 | 413 | 305 | 95 | 405 | 649 | 334 | – | – | **637** | **488** | drawStandingGear 132, drawCycleAura 69, drawSlashStrike 54, drawEchoGearComet 27, drawCycleBanner 16 |
| endless12 (playtest=12) | 3,802 | 413 | 305 | 95 | 405 | 643 | 331 | – | – | **629** | **496** | drawStandingGear 103, drawCycleAura 69, drawSlashStrike 54 |

- **고정 비용 1,217콜/프레임**: `drawGearKnightBoss` 409(직접 호출: 그라디언트 생성·fill/stroke/save/restore·색 setter·원호 등) + `gearShape` 306(매 프레임 톱니 외곽선 6개: 등 뒤 큰 기어 31/12·작은 기어 13/8·어깨 15/10×2·검 기어 19/10·코어 9/8, 각 ~50콜) + `drawGear` 96 + 아레나 `paintArena` 407(시계 바늘 2개 제외 하단 그라디언트/원 2/눈금 60=360콜 + 상단 비네트/테두리/모서리 33콜). 기어 나이트 전투 **모든 프레임**에 존재.
- **패턴별 가변 비용**: 최고 부하는 `endless12`(3,802)와 `impossible-stage1`(3,540). 이 중 `drawThrownGear`(던진 기어·톱니 탄환)와 `slashCutLens`/`drawSlashWindup`(검격)이 절반 이상.
- **프레임당 연산(rotor-enhanced 예)**: `lineTo` 395 · `arc` 105 · `moveTo` 142 · `beginPath` 184 · `stroke` 163 · `fill` 46 · `createRadialGradient` 14 · `createLinearGradient` 8. `endless12`: `lineTo` 1,412 · `arc` 208 · `moveTo` 327 · `beginPath` 373 · `stroke` 303 · 그라디언트 44. `impossible-stage1`: `lineTo` 1,034 · `arc` 371 · 그라디언트 66. `gearShape`+`gearToothPath`의 `lineTo`/`arc`/`moveTo`만으로 `lineTo`의 50~75%.
- **Paint vs JS**: 모바일 모사(390×844 dpr2 CPU 4×) `gearknight-playtest-12` CDP Trace 2초 창 3회 — **Paint 24.18ms/프레임**(기준선) vs **FireAnimationFrame(게임 JS) 4.11ms**, rAF 간격 p50 33.3ms. V8 Profiler 6초(rotor-enhanced mobile 4×): `(program)`(네이티브 캔버스 래스터·렌더링) **76.5%** · idle 11.7% · JS self는 나머지(~12%: `set strokeStyle` 52ms·`stroke` 43.7·`fill` 43.4·`save` 43.2·`addColorStop` 31.4·`loop` 29.9·`drawGearKnightBoss` 27.8·`paintArena` 20.8·`createRadialGradient` 18.6·`lineTo` 17.5 등).
- **해석**: 기어 나이트는 **래스터 바운드**(그라디언트 스트로크·그림자·긁은 톱니 호 다수)라 경로 생성(JS)만 줄이는 A는 FPS 상승이 제한적이고, **아레나 정적 하단(눈금 60·그라디언트·원)을 이미지 캐시로 대체하는 B**가 Paint를 직접 줄인다. 두 축이 독립적으로 작용하므로 A·B를 각각 실험하고 조합을 비교했다.

## 2. 후보 A/B 설계·구현

### 2-1. 후보 A — 반복 기하 `Path2D` 경로 캐시 (`b937c3e`)

- **캐시 키 = 형상 결정값만** (tick·회전각·알파·색·그림자 제외): `r|teeth|depth`, `radius|teeth|depth|phase`, `circle|r`, `rotor geometry(teeth|toothSweep|gapHalf|toothHalf|safeCore|arcRadius|innerEdge|outerEdge)`, `throwTrail|r|trailLen`, `throwSpoke|r|i`, `throwRivet|r|i`, `chainSpoke|r|i`, `dangerBand|length|half`, `warnLine|length`, `windupTick|length|count|i`, `shoulderArc|21`, `spoke|radius|i`.
- **유한 캐시**: `TOOTH 48 · SHAPE 192 · CIRCLE 64 · GEAR_SHAPE 48 · CIRCLE 64 · ROTOR_GEOMETRY 16` (Map 삽입 순 오래된 키 제거). 실제 게임에서 생성되는 형상 종류는 10여 개(던진 기어 r12/r9, 연쇄 기어 24, 회전기어 4난이도 변형 4종, 보스 기어 6종).
- **회전·이동·스케일 실시간**: 모든 `ctx.save/translate/rotate/restore`, `ctx.globalAlpha`, `ctx.shadowBlur`, `fillStyle`/`strokeStyle`, `lineWidth`, `setLineDash`는 기존 코드 순서·값 그대로. `Path2D`는 원점 기준 도형만 담아 기존 변환 안에서 `ctx.fill(path)`/`ctx.stroke(path)`로 그린다.
- **단일 컬러(단일 외곽선) 원칙**: 여러 도형을 한 `Path2D`에 합쳐 한 번에 fill/stroke하면 Chromium Skia에서 AA가 ±1~6 달라지는 것을 실험으로 확인(`docs/data/gearknight-render-cmd008/equiv-synth/a/result.json` 이전 시도 기록) → **원래 `beginPath`로 그리던 단위 그대로 각각 단일 컬러 `Path2D`로 캐시**하고 호출 순서를 유지해 픽셀 완전 일치를 확보. (회전기어 쐐기·이빨 호·홈·경계 마커·검격 눈금·던진 기어 스포크/리벳 등)
- **폴백**: `typeof Path2D !== 'function'` 또는 생성 예외 시 `path2dSupported=false`로 이후 전부 기존 ctx 경로 함수로 폴백(1회만 시도, 재시도 루프 없음). `gearToothPath`·`gearShape` 원본 함수는 폴백용으로 보존.
- **공유 범위**: `gearShape`/`drawGear`/`drawGearKnightBoss`는 타이틀 초상(`BossPortrait.tsx`)과 전투가 공유 → 초상도 같은 캐시 헬퍼 사용(외형·애니메이션 동등성 별도 검증, 결과 동일).
- **손대지 않은 것**: `drawSlashCut`(검흔 렌즈: front/volume이 매 프레임 변해 캐시 이득 없음), `drawStandingGear`/`drawEchoGearComet`(바퀴 rx/ry·회전이 매 프레임 변함), `drawCycleAura/Banner`, 그라디언트 객체(캐시하지 않음 — A를 경로 캐시로 한정), `shadowBlur`·검격 예고선·안전 통로·폭주 색상.

### 2-2. 후보 B — 제한적 오프스크린 이미지 캐시 (`731acdc`)

- `GearKnightBattle.tsx`: `import { drawArena → drawArenaCached }` + 호출 1줄 교체. 기존 6.3.3 크로노 캐시(`render.ts`의 `drawArenaCached` — 비표시 480×480 `<canvas>` 1개, 하단 정적 레이어 1회 렌더 후 `drawImage` 1콜, 실패 시 `paintArena('full')` 폴백)를 **그대로 재사용**한다.
- 캐시 범위는 **아레나 정적 하단 레이어뿐**(배경 그라디언트·후광·시계 문자판 원 2개·눈금 60개). 분침·초침·상단 비네트/테두리/모서리는 기존 실시간 경로 그대로. **보스 본체·기어·회전기어·검격·연쇄 기어는 벡터 드로우 유지** — CMD의 금지 항목(본체 단일 이미지, 안전 통로/예고선 생략, 회전각 양자화, 그림자/피격/폭주 제거) 해당 없음.
- 캐시 캔버스: **페이지당 1개 · 480×480 RGBA = 921,600 B(0.92MB = 0.88MiB 이론적 픽셀 저장량)**, 모듈 싱글턴을 크로노 전투와 공유(같은 페이지에서 먼저 진입한 보스가 1회 생성, 이후 추가 생성 0). 재입장 추가 생성 0(§4-3).
- 콜드 캐시 비용(첫 게임 프레임, `scripts/gearRenderColdStart.mjs`, 5회 중앙값): desktop 0.5→0.5ms(콜 1,266→530), mobile 4× 1.9→1.6ms(콜 1,266→530) — **추가 지연 없음**. 안정 구간 평균 작업시간 desktop 0.822→0.827ms, mobile 3.374→3.081ms.

## 3. P3 — 외형·로직 동등성 (동일 tick)

### 3-1. 렌더러 합성 상태 픽셀 비교 (`scripts/gearRenderEquivalence.mjs`)

기준선(`ceefd94` 소스)과 후보의 `gearKnightRender`/`bossPortraitRender`를 각각 esbuild 번들로 묶어, 같은 합성 상태를 480×480 Canvas에 그려 **RGBA 픽셀 SHA-256**을 비교. `docs/data/gearknight-render-cmd008/equiv-synth/{a,ab}/result.json`.

| 그룹 | 상태 수 | A | A+B | 내용 |
|---|---:|---:|---:|---|
| boss | 120 | 120/120 | 120/120 | tick 6종 × hurtFlash 0/8 × rage 0·0.34·0.36·0.75·1 × 배경 투명/어두운 단색 |
| sword-pose | 19 | 19/19 | 19/19 | 검격 windup→fired residue 전 구간 검 자세(`swordSwingPose`) + echo(칼 재휘두름 없음) |
| thrown | 6 | 6/6 | 6/6 | r12 던진 기어(외출·귀환·returnAngle·그림자·잔상)·r9 톱니 탄환·리벳·스포크 |
| rotor | 66 | 66/66 | 66/66 | 4난이도 형상(outerR 112/124/136·teeth 4/5/6·gapDeg 60/50/45/39·armWidth 22/24/26) × 각도 4 × tick 2 × 배경 2 + 다중 3대 |
| chain | 8 | 8/8 | 8/8 | 비맞물림 카운트다운 링(engageAt 18/7)·맞물림 금빛 그림자/잔상·비활성 |
| slash-windup | 108 | 108/108 | 108/108 | 수평/수직 × 일반 39·강화 33·echo 33 × windup 9단계 × 배경 2 (예고선·눈금·앞단) |
| slash-strike | 157 | 157/157 | 157/157 | 발사 residue 12단계(섬광·팽창·수축·잔광·톱니 혜성) + 강화 2연 겹침 13단계 |
| cycle-aura | 20 | 20/20 | 20/20 | 무한 1·4·8·10·12사이클 × tick 2 × 배경 2 |
| cycle-banner | 5 | 5/5 | 5/5 | 배너 life 58·40·22·10·1 |
| title-portrait | 15 | 15/15 | 15/15 | `BossPortrait.tsx`와 같은 400×320(dpr2 · 200×160 CSS) · scale 0.6 · rage 0/0.36/1 × tick 1·2·30·120·300 |
| **합계** | **524** | **524/524** | **524/524** | 차이 픽셀 0 |

### 3-2. 실제 게임 동일 tick 캡처 (`scripts/gearRenderEquivalenceGame.mjs`)

기준선 빌드와 후보 빌드를 **가상 rAF 60Hz + 가상 시계 + 고정 시드 `Math.random`**으로 같은 pump 수만큼 진행시켜, 같은 tick의 전투 캔버스 480×480 PNG SHA-256 · 상태 스냅샷 · 전 tick 상태 digest · 프레임 Canvas 콜 수 · 타이틀 초상 캔버스를 비교. `docs/data/gearknight-render-cmd008/equiv-game/{baseline,a,b,ab}/result.json` · 비교 `compare-game-{a,b,ab}.json`.

| 시나리오(22개) | 캡처 수 | 내용 |
|---|---:|---|
| practice-throw-basic / enhanced | 7+7 | 기어 던지기 기본형·강화형(외출→귀환, 잔상·금빛 귀환 링) |
| practice-rotor-basic / enhanced | 7+7 | 회전기어 기본형·강화형(안전 통로·중심 안전지대·이동) |
| practice-slash-basic / enhanced | 10+14 | 검격 기본형·강화형(예고선→발동→잔류, 강화 2연 수직 후속·혜성 톱니) |
| practice-chain-basic / enhanced | 7+7 | 기어 톱니 기본형·강화형(맞물림 카운트다운→발광·탄환) |
| playtest-8 / 10 / 12 | 13+9+11 | 무한 8·10·12사이클(반복 기어·사이클 오라·배너) |
| diff-easy / normal / hard / impossible | 5×4 | 보스 선택 4난이도 진입 초반 |
| endless-mode | 9 | 정식 무한모드 진입 |
| hit-shake | 10 | 불가능 무입력 피격 전후(hurtFlash·화면 흔들림·무적 점멸) |
| reentry | 6 | 1차 진입 → 타이틀로 → 같은 페이지(S)에서 재진입 |
| mobile-320 / mobile-390 | 4+4 | 모바일 320×568·390×844 dpr2 |
| title-portrait-desktop / mobile390 | 7×2 | 타이틀에서 기어 나이트 선택 후 초상 캔버스 프레임 1·2·3·30·120·300·600 |

| 비교 | 픽셀 SHA 일치 | 상태 diff | 전 tick digest | 타이틀 초상 | 콘솔/페이지 오류 · DB |
|---|---:|---:|---:|---:|---|
| 기준선 → **A** (`compare-game-a.json`) | **152/152** | 0 | 22/22 | 14/14 | 0 · 0 |
| 기준선 → **B** (`compare-game-b.json`) | **152/152** | 0 | 22/22 | 14/14 | 0 · 0 |
| 기준선 → **A+B** (`compare-game-ab.json`) | **152/152** | 0 | 22/22 | 14/14 | 0 · 0 |

- 상태 digest에는 tick·overlay·플레이어 좌표/무적·hp·stage·cycle·currentKind·segmentTick·attackTimer·bossHits·rampage(Tick/Phase)·enhancedSlash/Throw·fx(shake/flash/freeze/waves)·thrown(x/y/vx/vy/r/spin/returning/returnAngle/age)·rotors(cx/cy/vx/outerR/teeth/angle/spinSpeed/gapDeg/armWidth)·slashes(orientation/pos/width/windup/residue/fired/echo)·chainGears(x/y/vx/r/angle/engaged/shotsFired/engageAt/shots/active)·particles·floats·cycleBanner가 포함되어 **판정·탄환·회전각·안전 통로·검격 타이밍·난수 소비 0 diff**를 확인.
- 같은 tick Canvas 콜 수(캡처 평균, 기준선→A+B): `practice-rotor-enhanced` 1,501→**657** · `practice-throw-enhanced` 1,912.6→**852.4** · `practice-slash-enhanced` 1,823.5→**1,031.9** · `practice-chain-enhanced` 3,140.9→**1,296.9** · `playtest-12` 4,188.7→**2,532.0(−39.6%)** · `diff-impossible` 4,023→**1,687.8(−58.0%)** · `endless-mode` 2,045.3→**929.8**.
- **배경 투명/어두운 단색 2종** 합성 캡처(524 중 절반), 모바일 320/390, 피격·폭주·타이틀 초상까지 전부 SHA 일치 — 안전 통로·예고선·회전·hurtFlash·rage·검격 자세 차이 **0**.
- 재입장 캡처(reentry-second)도 기준선과 픽셀·상태 동일(A+B)이며, `document.createElement('canvas')` 계측으로 아레나 캐시 추가 생성 0(전투 캔버스 1개만) 확인.

## 4. P4 — 성능 실측 (동일 조건 · 후보별 각 5회 중앙값)

- 하네스: `scripts/commonPerfAudit.mjs` (CMD-005 감사 하네스 동일 계측) — P0 `gearknight-playtest-12`(무한 12사이클, 9초 관측 창), `--runs 5`. 원자료 `docs/data/gearknight-render-cmd008/perf/{baseline,a,b,ab}/p0/{desktop,mobile,lowend}.json`. Paint는 `scripts/gearRenderTraceProbe.mjs`(모바일 390×844 dpr2 CPU 4×, CDP Trace 2초 창 × 3회 중앙값).
- 환경: desktop 1280×800 dpr1 무스로틀 · mobile 390×844 dpr2 isMobile CPU 4× · lowend 320×568 dpr2 CPU 6× (모바일·저사양은 1.6Mbps/93.75kbps/RTT 150ms, **headless Chromium 131 소프트웨어 래스터 · 실제 기기 GPU 대체 아님**).

### 4-1. FPS·steps/s·프레임 안정성

| ENV | 지표 | 기준선 Beta 6.3.3 | A 단독 | B 단독 | **A+B** | A+B Δ |
|---|---|---:|---:|---:|---:|---:|
| **desktop** | FPS avg | 60.0 | 60.0 | 60.0 | 60.0 | 0 (드랍 >25ms 0 유지) |
| | 작업(업데이트+그리기) avg (ms) | 1.15 | 1.02 | 1.04 | **1.02** | −11.3% |
| | Canvas 콜 avg/프레임 | 5,014 | 3,414 | 4,639 | **3,035** | **−39.5%** |
| | 프레임 간격 p95/p99 (ms) | 16.8/16.8 | 16.7/16.8 | 16.7/16.8 | 16.8/16.8 | 동일 |
| **mobile** 4× | **FPS avg** | **31.8** | 34.2 (+7.5%) | 38.9 (+22.3%) | **38.4** | **+6.6 (+20.8%)** |
| | **steps/s** | 31.4 | 33.8 | 38.4 | **38.0** | +6.6 (+21.0%) |
| | 작업 avg / p99 (ms) | 5.03 / 8.6 | 4.13 / 6.8 | 4.09 / — | **3.95** | −21.5% |
| | 프레임 간격 p50/p95/p99 (ms) | 33.3/49.9/50.1 | 33.4/33.4/50.0 | 33.3/33.4/33.5 | 33.3/**33.4**/33.5 | p95 −16.5ms |
| | 드랍 >25 />33ms (9초) | 233 / 94 | 222 / 84 | 186 / 69 | **192 / 68** | >33 −27.7% |
| | Canvas 콜 avg/프레임 | 4,950 | 3,361 | 4,534 | **2,964** | −40.1% |
| **lowend** 6× | **FPS avg** | **21.3** | 22.5 (+5.6%) | 25.0 (+17.4%) | **25.4** | **+4.1 (+19.2%)** |
| | **steps/s** | 21.0 | 22.3 | 24.6 | **25.0** | +4.0 (+19.0%) |
| | 작업 avg / p99 (ms) | 7.34 / 13.2 | 6.47 / 12.4 | 6.69 / — | **6.56** | −10.6% |
| | 프레임 간격 p50/p95/p99 (ms) | 66.6/66.6/66.8 | 66.6/66.6/66.7 | 50.1/50.1/66.7 | 50.1/**50.1**/66.7 | p50 −16.5ms |
| | 드랍 >25 />33ms (9초) | 195 / 160 | 205 / 152 | 222 / 140 | **221 / 131** | >33 −18.1% |
| | Canvas 콜 avg/프레임 | 4,714 | 3,247 | 4,427 | **2,961** | −37.2% |

- 기준선 수치(31.8 / 21.3 FPS)는 CMD-005 감사(33.0 / 22.4)와 오차 범위 내 재현(동일 하네스·다른 실행 시각). 권장 목표 **mobile 33.0→36.3+ / lowend 22.4→24.6+** 를 **A+B와 B 단독이 달성**, A 단독은 미달.
- 후보별 5회 분포: mobile A `[35.1,34.3,34.2,33.9,34.0]` · B `[39.1,38.9,38.7,39.0,38.2]` · A+B `[39.8,39.2,38.4,38.0,37.9]` — B와 A+B는 분포가 겹치며, A+B는 작업 avg·콜·lowend에서 우수.
- FPS·steps/s 상승은 rAF가 60Hz에 가까워지며 60Hz 고정 페이서(정책 변경 0)가 더 많은 스텝을 허용한 결과. 페이서·기록 산식 0줄 변경. GC 후 heap 전→후: 기준선 3.63→4.60 / 3.80→4.39 / 3.77→4.31MB, A+B 3.82→4.45 범위 — 증가 없음(§ 원자료).

### 4-2. Paint 비용 (CDP Trace · 모바일 4× · 2초 창 × 3회 중앙값)

| 지표 | 기준선 | A 단독 | B 단독 | A+B |
|---|---:|---:|---:|---:|
| **Paint avg/프레임** (Canvas 소프트웨어 래스터 포함) | **24.18ms** | 24.07ms (−0.5%) | 21.09ms (−12.8%) | **20.90ms (−13.6%)** |
| Paint n (2초) | 67 | 67 | 72 | 73 |
| FireAnimationFrame(게임 JS) avg | 4.11ms | 3.62ms (−11.9%) | 4.12ms | 3.76ms (−8.5%) |
| rAF 간격 p50 / p95 | 33.3 / 33.4ms | 33.3 / 33.4 | 33.3 / 33.4 | 33.3 / 33.4 |

원자료 `perf/trace-{baseline,a,b,ab}.json`. A는 래스터 비용을 줄이지 못하고(경로 생성만 감소), B가 아레나 정적 하단(눈금 360콜+그라디언트)을 이미지 복사로 바꿔 Paint를 직접 줄인다. A+B는 JS와 Paint를 함께 줄인 조합.

### 4-3. 캐시 메모리·개수·콜드 비용

- 아레나 캐시: 비표시 `<canvas>` **480×480 1개 · 921,600 B = 0.92MB = 0.88MiB 이론적 픽셀 저장량**(총 메모리 아님). 모듈 싱글턴(크로노·기어 나이트 공유) — 같은 페이지 첫 전투에서 1회 생성, 재입장·보스 전환 추가 생성 0(회귀 QA `canvasCreate`: 기어 나이트 첫 진입 +2[전투 캔버스+아레나 캐시], 크로노 +2[새 페이지], 보이드/미러 +1, 기어 나이트 재입장 +1[전투 캔버스만]).
- Path2D 캐시: 작은 벡터 경로 객체(수~수십 KB) · 유한 한도(Map 크기 상한) · 페이지 수명 · 틱/회전각 비의존.
- 콜드 캐시(§2-2): 첫 게임 프레임 desktop 0.5→0.5ms · mobile 1.9→1.6ms — 추가 지연 없음.
- 재진입 후 캐시 재사용은 `reentry-second` 캡처 152/152 픽셀 일치로 확인.

## 5. P4 — 정적·단위·회귀 검증

| 항목 | 결과 |
|---|---|
| `npm run typecheck` | 통과 (0 errors) |
| `npx eslint src` | **0 errors** (기존 warning 1: `BossBattle.tsx:1234` react-hooks/exhaustive-deps — 기준선과 동일) |
| `npm test` (22스위트) | **22/22 · 5,958건 전부 통과** — nickname 76 · auth 67 · chrono 404 · achievements 51 · playtest 91 · void 545 · void-fade 37 · void-dodge 51 · void-endless 104 · gear 81 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · mirror 984 · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · mirror-edge 490 · sound 139 · records 89 · records-weblocks 197 · mirror-generator 255 (=5,958 · 기준선과 동일 건수 · 테스트 소스 수정 0) |
| `npm run test:frame-pacer` | **64/64** |
| `npx vite build` (env-less) | 성공 — 초기 JS 271,298 B(gzip 83.01 kB) · glitch/글리치 0 |
| 음원 5트랙 SHA-256 | `chrono` 244c7506…3f0f · `gearknight` 26bad07e…9bc7 · `mirror` dac87311…08dd(950,482 B) · `title` 280d1dba…3c06 · `void` 649d5956…934a — **public = dist-baseline = dist-ab 불변** |
| 다른 3보스 | `BossBattle`·`VoidBattle`·`MirrorBattle`·`render.ts`·보스별 렌더 함수 0줄 · 회귀 QA 진입·진행 정상 |
| 4보스 회귀 QA (`scripts/gearRenderRegressionQa.mjs` → `regression-ab.json`) | **25/25 통과** — Glitch 미포함 4보스 로스터 · 4보스 진입(tick 증가·480×480·BGM 각 mp3) · 아레나 캐시 생성 수 · 기어 나이트 4난이도+무한 · 기어 나이트 연습 4패턴 강화형 · 1차 진입→타이틀 복귀→재입장(SPA)·BGM 재요청·캐시 추가 생성 0 · 최고 기록 localStorage 복원(42초) · 타이틀 기어 나이트 초상 렌더(260×184·비투명 11,911px) · 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 · 운영 DB 요청/쓰기 0 · BGM 5트랙 요청 |
| 기록·저장 | `bestRecords.ts`·`records.ts`·Web Locks 0줄 변경 · records 89 + records-weblocks 197 통과 · 재입장 캡처 SHA 일치 |

## 6. 산출물·재현

- 문서: `docs/GEARKNIGHT_RENDER_OPT_CMD008_20261225.md`(이 문서) · `docs/GPT_TO_PICKLE.md`(보고·검수 기록)
- 원자료: `docs/data/gearknight-render-cmd008/`
  - `p0/*-desktop-count.json` (13 시나리오 함수별 콜/연산) · `p0/rotor-enhanced-mobile-profile.json` (V8 profiler)
  - `equiv-synth/{a,ab}/result.json` (합성 상태 524 픽셀 비교)
  - `equiv-game/{baseline,a,b,ab}/result.json` + 대표 PNG 20장씩(baseline·ab) · `compare-game-{a,b,ab}.json`
  - `perf/{baseline,a,b,ab}/p0/{desktop,mobile,lowend}.json` · `perf/trace-{baseline,a,b,ab}.json` · `perf/cold-{baseline,ab}.json`
  - `regression-ab.json`
- 하네스(모두 로컬 dist 대상 · 게임 소스 무변경):
  - `scripts/gearRenderP0Probe.mjs` — P0 함수별 콜 귀속·V8 profiler·Trace(비압축 dist-p0)
  - `scripts/gearRenderEquivalence.mjs` + `scripts/gearRenderHarnessEntry.js` — 합성 상태 렌더러 픽셀 비교(esbuild로 기준선/후보 소스 번들)
  - `scripts/gearRenderEquivalenceGame.mjs` — 가상 rAF·가상 시계·고정 시드 실게임 동일 tick 캡처(22 시나리오)
  - `scripts/compareGearRenderEquiv.mjs` — 캡처/상태/digest/초상/콜 비교
  - `scripts/gearRenderTraceProbe.mjs` — 모바일 4× CDP Trace(Paint/JS)
  - `scripts/gearRenderColdStart.mjs` — 첫 게임 프레임 콜드 캐시 비용
  - `scripts/gearRenderRegressionQa.mjs` — 4보스·기어 나이트 난이도·연습·재입장·기록·오류·DB 회귀
- 실행 예(공통 환경 `PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu`, node22):
  - `npx vite build --minify false --outDir dist-p0` → `node scripts/gearRenderP0Probe.mjs --dir dist-p0 --scenario rotor-enhanced --env desktop --ms 4000 --out .../p0/rotor-enhanced-desktop-count.json`
  - `node scripts/gearRenderEquivalence.mjs --base-dir /workspace/BBS_chrono_cache_cmd006 --cand-dir . --label ab --out .../equiv-synth/ab`
  - `node scripts/gearRenderEquivalenceGame.mjs --dir dist-ab --label ab --out .../equiv-game/ab` → `node scripts/compareGearRenderEquiv.mjs --base .../equiv-game/baseline --cand .../equiv-game/ab --out .../compare-game-ab.json`
  - `node scripts/commonPerfAudit.mjs --phase p0 --envs desktop,mobile,lowend --bosses gearknight --runs 5 --dist dist-ab --out .../perf/ab`
  - `node scripts/gearRenderTraceProbe.mjs --dir dist-ab --label ab --runs 3 --out .../perf/trace-ab.json`
  - `node scripts/gearRenderColdStart.mjs --dir dist-ab --label ab --runs 5 --out .../perf/cold-ab.json`
  - `node scripts/gearRenderRegressionQa.mjs --dir dist-ab --label ab --out .../regression-ab.json`

## 7. 채택 제안·패치노트 초안 (Beta 6.3.4 · GPT 검수에서 최종 조정됨 — §8)

> *아래 제안(A+B)은 GPT 검수에서 **B 단독 채택**으로 최종 결정됐다. 최종 승인 패치노트(5항)와 다음 작업은 §8을 따른다.*

- **채택 제안: A+B** (A `b937c3e` + B `731acdc`). 근거: ① 두 후보 모두 픽셀 100% 일치(합성 524/524 · 실게임 152/152 · 초상 14/14). ② A+B는 권장 목표 달성(mobile 38.4 ≥ 36.3 · lowend 25.4 ≥ 24.6), 콜 −39.5% · Paint −13.6% · JS −8.5% · 작업시간 −21.5%(mobile). ③ A 단독은 목표 미달(34.2/22.5)이라 단독 채택 보류, B 단독은 mobile 38.9로 A+B와 동등 범위지만 콜 4,534(>3,035)·work 4.09(>3.95)·lowend 25.0(<25.4)로 여지가 적음 → **A+B 채택 제안**.
- **롤백 기준**: Beta 6.3.3 **`bd22a39`**(코드 `38f365a`). Beta 6.3.4 배포 후 문제 시 릴리스 커밋(버전·패치노트 포함) + `731acdc`·`b937c3e`를 일반 `git revert` 후 일반 push(force 금지).
- **미검증 유지**: 사람 직접 플레이 체감 · Android/iOS 실기기(모바일 모사는 headless 소프트웨어 래스터·CPU 스로틀) · Firefox/WebKit · 물리 120/144Hz · 장시간 생존 · 사람 청취.
- **패치노트 초안** — 버전 `Beta 6.3.4` · 태그 `성능` · 아이콘 `Sparkles` · 제목 「기어 나이트 렌더링 최적화」 · 날짜 `2026.12.25 HH:MM KST`(실제 릴리스 게시 시작 시각 · `#8259` · 하이픈 금지):
  1. 기어 나이트 전투에서 반복해서 그리던 기어 톱니·회전기어·검격 예고선 등의 도형 경로를 미리 만들어 재사용하도록 개선하여, 전투 중 캔버스 그리기 작업을 줄였습니다.
  2. 기어 나이트 전투의 배경도 미리 그려 둔 이미지를 재사용하도록 하여, 전투 중 캔버스 그리기 부담을 낮췄습니다.
  3. 저사양 및 모바일 환경에서의 기어 나이트 전투 프레임 안정성을 높이기 위해 렌더링 부담을 줄였습니다.
  4. 기어 나이트의 공격 패턴, 난이도, 판정, 안전 통로, 검격 예고선 및 기록 저장 방식은 변경되지 않았습니다.
  5. 기어 나이트의 외형·회전·피격·폭주 연출과 타이틀 초상, 기존 음원과 저장된 최고 기록은 기존과 동일합니다.

## 8. GPT 검수 — CMD-20261225-008 (2026-12-25 07:2x KST · 스레드 https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854) → `CMD-20261225-009`

- **판정: `CMD-20261225-008` 기술 검수 합격.** 다만 **최종 채택안은 A+B가 아니라 B 단독** — "최종 채택안은 피클이 권장한 A+B가 아니라 B 단독으로 결정할게." A 단독은 **보류**(로컬 코드·증거 보존), A+B는 **이번 배포 미채택**(로컬 실험 후보 보존).
- **B 단독 채택 이유(GPT)**: Paint 병목 기준 B에 A를 추가해도 Paint 21.09→20.90ms(**0.19ms**)에 그쳤고, mobile FPS 38.9 vs 38.4 · lowend 25.4 vs 25.0 · 저사양 >33ms 140 vs 131로 일부 지표는 조금 더 좋지만 새 Path2D 캐시 구조를 추가로 유지해야 할 만큼 충분한 차이가 아니라고 판단. B 단독은 Beta 6.3.3에서 이미 검증·배포한 아레나 캐시를 재사용해 변경 범위가 매우 작고 안전하다. A는 실패한 작업이 아니며 실제 하드웨어 가속 브라우저·다른 병목 해소 시 재검토 가치가 있다고 기록.
- **검수 인정 항목**: P0 함수별 병목 분석 · P1 Path2D 경로 캐시 구현(다중 도형 합치기의 AA 차이를 발견해 `beginPath` 단위로 분리한 접근 적절) · P2 정적 아레나 캐시 재사용 · 렌더러 픽셀 동등성 524/524 · 실게임 픽셀 동등성 152/152 · 게임 상태 digest 22/22 · 타이틀 초상화 동등성 · 안전 통로·검격·판정 보존 · 단위 테스트 5,958/5,958 · 4보스 기능 회귀 25/25 · 성능 개선 효과(B·A+B 목표 달성).
- **다음 작업 `CMD-20261225-009` — Beta 6.3.4 B 단독 최종 통합 및 자율 배포** (추가 사용자 승인 불필요):
  - **P0 독립 릴리스 후보 생성**: 기준 최신 `origin/main` Beta 6.3.3(`bd22a39`) · worktree `/workspace/BBS_gearknight_cache_release_cmd009` · 브랜치 `tmp/gearknight-cache-release-cmd009` · **B 커밋 `731acdc` 변경만 선택 적용, A `b937c3e` 포함 금지** · 기존 A·A+B 실험 worktree·커밋 보존. 최종 소스 변경은 원칙적으로 `GearKnightBattle.tsx` 아레나 캐시 호출 전환만(버전·패치노트는 별도 릴리스 커밋).
  - **P1 B 단독 최종 회귀 검증**(A+B 통과 결과로 대신하지 않고 B 단독 트리에서 실행): 기어 나이트 아레나 캐시 생성·재사용 / 크로노→기어 나이트 같은 캐시 재사용 / 기어 나이트→크로노 반대 순서에서도 추가 생성 0 / 두 보스 반복 재입장 캐시 페이지당 최대 1개 / 화면 흔들림(배경 잘림·외형 변화 0) / 캐시 생성 실패 시 기존 렌더링 폴백(기어 대표 실패 주입) / 회전기어 안전 통로·검격 예고·실제 판정 기준선 동일 / 무한·연습·폭주 기존 동작 유지 / 기존 3보스·타이틀 초상 변경 없음 / 기록·음원 SHA-256 유지. B 단독 최종 트리에서 전체 기능 회귀 25/25·전체 단위 테스트 실행. B 단독이 동일한 코드 구성이라는 증거가 확보되면 기존 성능 실측 재사용 가능하나, 최종 빌드에서 대표 mobile·lowend 회귀 확인 수행.
  - **P2 최종 패치노트 승인 문구**(Beta 6.3.4 · 태그 `성능` · 날짜 `2026.12.25 HH:MM KST` 실제 게시 시작 시각 · 하이픈 금지 · 제목 「기어 나이트 전투 배경 렌더링 최적화」):
    1. 기어 나이트 전투의 움직이지 않는 배경을 미리 그려 두고 재사용하도록 개선했습니다.
    2. 저사양 및 모바일 환경에서의 전투 프레임 안정성을 높이기 위해 캔버스 렌더링 부담을 줄였습니다.
    3. 기어 나이트의 공격 패턴, 난이도, 판정, 안전 통로 및 검격 예고선은 변경되지 않았습니다.
    4. 기어 나이트의 외형과 회전, 피격 및 폭주 연출을 기존과 동일하게 유지했습니다.
    5. 기존 보스의 전투 방식, 음원 및 저장된 최고 기록은 그대로 유지됩니다.
  - **P3 자율 배포**: B 단독 최종 후보가 위 검증과 마스터 계획서 배포 게이트 10항을 모두 통과하면 **Beta 6.3.4 자율 배포 허용** · 승찬님 개별 승인 불필요 · 롤백 기준 **Beta 6.3.3 `bd22a39`** · force push 금지 · typecheck·ESLint·전체 단위·frame-pacer·build → 최신 origin/main 재확인 → 일반 fast-forward push → Actions success → Pages/Vercel 라이브 스모크 → 문서·원자료 갱신 → GPT 최종 배포 확인 요청.

## 9. CMD-20261225-009 — Beta 6.3.4 B 단독 최종 통합·자율 배포 (2026-12-25)

- **독립 릴리스 후보**: 새 worktree `/workspace/BBS_gearknight_cache_release_cmd009` · 브랜치 `tmp/gearknight-cache-release-cmd009` · 기준 `origin/main` `ceefd94`(Beta 6.3.3) · **B 커밋 `731acdc`만 cherry-pick(`5c21776`, `GearKnightBattle.tsx` +4/−2) · A `b937c3e` 미포함** · 기존 A·A+B 작업(`/workspace/BBS_gearknight_render_cmd008`, `b937c3e`·`731acdc`·`7a0c4dc`·`b1132b1`) 보존.
- **B 단독 동일성 증거**: 릴리스 트리 env-less 빌드 `dist/assets/*` SHA-256 전체 = CMD-008 B 단독 실험 빌드(`dist-b`)와 바이트 동일 → B 실게임 동등성 152/152·상태 diff 0·digest 22/22·타이틀 초상 14/14·안전 통로/검격 예고/판정 0 diff 재사용 근거 확보.
- **커밋 체인**: `ceefd94` → `5c21776`(B 코드) → `7f5532e`(CMD-008 문서·원자료·GPT 검수 기록) → `0c95f4b`(CMD-009 B 단독 검증 원자료·하네스) → **`85a062b` 릴리스**(타이틀 `Beta 6.3.4` · 패치노트 최상단 Beta 6.3.4 「기어 나이트 전투 배경 렌더링 최적화」 승인 5항 · `성능` · `2026.12.25 07:49 KST`).
- **B 단독 최종 회귀 검증(릴리스 트리)**: 캐시 공유·순서 QA 7/7(`scripts/gearknightCacheReleaseQa.mjs` → `docs/data/beta-634/release/cache-share-qa.json`, 기어→크로노 / 크로노→기어 양방향 진입 델타 [2,1,1,1] = 캐시 페이지당 1개) · 캐시 실패 폴백 7/7(`gearknightCacheFallbackTest.mjs` → `fallback-gearknight.json`) · 기능 회귀 25/25(`gearRenderRegressionQa.mjs` → `regression-b-release.json`) · typecheck 0 · eslint 0 errors(기존 warning 1) · npm test 22스위트 5,958건 통과 · frame-pacer 64/64 · vite build · glitch 0 · 음원 5트랙 SHA-256 불변 · 최종 빌드 성능 회귀 mobile 38.58 FPS / lowend 25.00 FPS / Paint 20.64ms(pref-b-final·trace-b-final).
- **배포**: `git push origin HEAD:main` 일반 fast-forward `ceefd94..85a062b`(force 0) → Actions run `51682609437` **success**(build 08:00:20–08:00:44 KST · deploy 08:00:52–08:01:02 KST) → Pages `index-DpA3FrzT.js` 394,478 B · Vercel `index-BsunqwDV.js` 269,957 B · 라이브 스모크 **34/34 × Pages·Vercel**(`scripts/beta634LiveQa.mjs` → `docs/data/beta-634/live/result.json`·`live/vercel/result.json`, 스크린숏 각 14장) · 릴리스 기록 `docs/RELEASE_PREP_BETA_6_3_4_20261225.md`. 롤백 기준 **Beta 6.3.3 `bd22a39`**.
- GPT 배포 후 최종 검수 결과: *(아래 §10에 기록)*

## 10. GPT 배포 후 최종 검수 — Beta 6.3.4 합격 (2026-12-25 08:1x KST) → `CMD-20261225-010`

- 응답 요지: **"Beta 6.3.4 라이브 배포 최종 검수 합격이야. B 단독 채택 지시와 배포 전 보완 사항이 정확하게 반영되었어."** — GitHub Actions 결과·릴리스 변경 파일·양쪽 사이트 라이브 검증 원자료·캐시 공유/실패 폴백 JSON·마스터 계획서 직접 확인. 자율 배포 게이트 10항 전부 합격(B 단독 변경 범위 준수·캐시 공유 검증 7/7·폴백 7/7·5,958/5,958·DB 쓰기/오류 0·Pages/Vercel 34/34). **최종 상태 `LIVE_VERIFIED / RELEASE_ACCEPTED / COMPLETED`**, 추가 수정·재배포 불필요. `CMD-20261225-009` 종료.
- GPT 평가: 기어 나이트 Paint 24.18→20.64ms(−14.6%)이나 60FPS 예산 16.67ms를 Paint만으로 초과 → 최적화 계속. 모바일 모사 38.6 FPS(기준선 31.8 대비 +21.3%)·저사양 25.0(+17.4%)으로 표기.
- **다음 작업 `CMD-20261225-010` — 기어 나이트 렌더링 최적화 2차: 래스터 비용 절감** (사용자 추가 승인 불요 · **이번 사이클은 기록·보고만, 구현 착수는 다음 사이클 — 본 작업에서는 착수하지 않음**):
  - **기준·격리**: Beta 6.3.4(`85a062b`) · 문서 `d16fd69` · 권장 브랜치 `tmp/gearknight-raster-opt-cmd010` · worktree `/workspace/BBS_gearknight_raster_cmd010` · 기존 A·A+B Path2D 실험 후보 보존 · **이전 미채택 Path2D 코드 일괄 재적용 금지** · 새 배포는 GPT 기술 검수 후.
  - **P0 남은 래스터 병목 분리 계측**: 던져지는 기어(진행 반대 방향 잔상 그라디언트 · 유령 기어 잔상 · 회전하는 톱니 몸통 · 금속 몸통 방사형 그라디언트 · 복귀 기어 `shadowBlur 14` · 대형 기어 `shadowBlur 5` · 내부 링·스포크·중앙 허브·리벳 · 복귀 기어 맥동 점선 표식) · 회전기어 공격(안전 통로·금속 띠·그라디언트) · 강화 검격 후속 기어(회전·잔상·합성). QA 전용 생략 실험은 가능하나 실제 게임 코드에서 공격 표시·효과 제거 금지.
  - **P1 후보 A(최우선) — 던져지는 기어 외형의 제한적 래스터 캐시**: 고정 기하 외곽·금속 몸통·내부 링·중앙 허브·리벳만 캐시 · 위치·회전각·진행/복귀 방향 실시간 유지 · 공격 판정·이동 속도·위험 표시·양자화 없는 회전각·복귀 신호 가독성 변경 금지 · 실제 등장 반지름·시각적 변형 조사 후 일반·대형·복귀 기어 외형 차이 유지 · 회전각/위치를 캐시 키로 사용 금지 · 전체 회전 프레임 이미지 대량 생성 금지 · 잔상·후광의 기존 합성 순서·투명도 유지 · 캐시 미지원/실패 시 벡터 복구 · 개별 그림자 효과 합칠 때 결과 비교(가독성·외형 훼손 시 벡터 유지).
  - **P2 후보 B — 회전기어 그라디언트 중복 생성 감소**(A와 별도 커밋·빌드): `drawRotor()` 한 프레임 내 동일 금속 그라디언트 재사용 · 좌표계/변환 행렬 동일할 때만 공유 · 이빨별 shimmer·경계 강조 실시간 유지 · 반경·폭·톱니 수·안전 통로 각도 변경 금지 · 프레임/Canvas 컨텍스트 다를 때 잘못 공유 금지.
  - **P3 외형·공정성 동등성**: 기본·회전·복귀(점선·후광·복귀 신호)·대형 기어 · 화면 경계(잘림·투명 여백) · 회전기어(안전 통로·중앙 안전지대) · 강화 검격(예고·판정·후속 기어) · 폭주·무한 · 모바일 320/390 · 난수·게임 상태 0 diff. 픽셀 완전 일치 목표, AA 차이 시 변경 픽셀 비율·최대 채널 차이·위치·판독성 영향·회전각별 차이·확대 이미지 보고, 판정 경계/안전 통로가 달라지는 최적화는 미채택.
  - **P4 성능(5회+)**: 기준 Beta 6.3.4 mobile 38.58 FPS → **42.4+** · lowend 25.00 → **27.5+** · mobile Paint 20.64ms → **약 18.58ms 이하** · 게임 상태 동등성 100% · 캐시 최대 사용량 명시. 후보 A 단독·B 단독·A+B·기준선 유지 종합 비교, 불충분 시 미채택 후 다음 작업.
  - **P5 최종 검증**: typecheck·ESLint 0·전체 단위·frame-pacer 64/64·vite build·기어 4난이도/무한/폭주/연습·무한 8·10·12 대표 검증·기존 3보스 회귀·초상화/설정 유지·캐시 메모리/재입장/실패 폴백·음원 5트랙 SHA-256·운영 DB 요청/쓰기 0. 채택 시 **Beta 6.3.5 후보**. 권장 문서 `docs/GEARKNIGHT_RASTER_OPT_CMD010_20261225.md` · `docs/data/gearknight-raster-cmd010/`.
  - **이후 우선순위(GPT)**: ① 크로노 정적 배경(완료) ② 기어 나이트 정적 배경(완료) ③ 기어 나이트 래스터 비용(다음 CMD) ④ 반격 UI 렌더링 최적화 ⑤ 전체 성능 개선 효과 종합 검증 ⑥ 크로노 전수 QA ⑦ 기어 나이트 전수 QA ⑧ 보이드 전수 QA ⑨ 미러 전수 QA ⑩ Glitch 최신 기준 정합성 검토 ⑪ 향후 업데이트 계획서 ⑫ 후속 보스 구상(조건부).
