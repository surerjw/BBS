# 기어 나이트 렌더링 최적화 2차 — 래스터 비용 절감 (CMD-20261225-010)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-25 (Asia/Seoul)
- 기준 라이브: `origin/main` **`d436d00`** · 릴리스 코드 **`85a062b`** · **Beta 6.3.4** (2026-12-25 07:49 KST 게시 시작 · GPT 최종 검수 합격 `LIVE_VERIFIED / RELEASE_ACCEPTED / COMPLETED`)
- 작업 격리: worktree **`/workspace/BBS_gearknight_raster_cmd010`** · 브랜치 **`tmp/gearknight-raster-opt-cmd010`** (`d436d00` 분기 · 로컬 전용 · push/배포 0)
- 지시: GPT **`CMD-20261225-010`** (`docs/GPT_TO_PICKLE.md` 하단) + 마스터 자율 실행 계획서(`docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`)
- 커밋(별도 커밋·별도 빌드로 독립 실험):
  - **후보 A** `2fa5876` `perf(gearknight): 던져지는 기어 고정 외형 제한적 래스터 캐시 후보 A (CMD-20261225-010)` — `src/game/gearKnightRender.ts` (+161/−16)
  - **후보 B** `bdde4e9` `perf(gearknight): 회전기어 그라디언트 중복 생성 감소 후보 B (CMD-20261225-010)` — `src/game/gearKnightRender.ts` (+13/−10)
  - 이전 미채택 Path2D 후보(`b937c3e` 등) 일괄 재적용 **0** · 기존 worktree(`BBS_gearknight_render_cmd008` 등) 미수정

> **요약 (결론 먼저)**
> 1. **P0 남은 래스터 병목**: 던져지는 기어 비용의 **62~67%가 회전 몸통**(톱니 외곽·금속 몸통 방사형 그라디언트·그림자·fill/stroke)이고, 그중 **그림자만 외출(blur 5) 26.5% · 복귀(blur 14) 41.4%**. 잔상+유령 19~15%, 내부 링·스포크·허브·리벳 합계 22~15%(외출 기준). 회전기어는 **안전 통로 wedge 그라디언트가 44.9%**, 금속 띠 그라디언트 16.7%, 허브 16.7%. 강화 검격 후속 기어(혜성)는 혜성 전체가 56.8% 중 **세로로 세운 톱니 12개(drawStandingGear)가 44.8%**.
> 2. **후보 A — 던져지는 기어 고정 외형 제한적 래스터 캐시**: 톱니 외곽·금속 몸통·그림자·안쪽 링·스포크·허브·축 구멍·리벳(회전 0 기준)을 **2× 슈퍼샘플 오프스크린 스프라이트**로 1회 캐시, 위치·회전각(`ctx.rotate(g.spin)`)·잔상·유령·복귀 점선 링은 기존 실시간 경로 그대로. 캐시 키는 `r|heavy|returning`뿐(회전각·위치·tick 금지), 상한 8개·2MiB, 실패·미지원 시 기존 벡터 경로 1회 폴백(폴백 픽셀 = 기준선 벡터 SHA 완전 일치). 실제 등장 외형은 r12 외출/복귀·r9 톱니 탄환 3종 → **총 163,456 B(0.156 MiB)**.
> 3. **후보 B — 회전기어 그라디언트 중복 생성 감소**: `drawRotor()` 한 호출 안(같은 변환 행렬)에서 wedge·band 그라디언트를 이빨마다 만들지 않고 1회 생성. 회전기어 연습에서 `createRadialGradient` **5,089→2,079회(−59.1%)**, **픽셀 100% 일치**(합성 66/66 · 실게임 152/152). 다만 대상 P0 시나리오(`playtest-12`) 9초 창에는 회전기어가 등장하지 않아(`peaks.rotors 0`) FPS·Paint 변화는 없음.
> 4. **성능(각 5회 중앙값 · headless Chromium 131 소프트웨어 래스터 · 모바일 모사는 CPU 스로틀)** — `gearknight-playtest-12` 9초 창:
>    - **기준선 Beta 6.3.4**: mobile 4× **38.61 FPS** · lowend 6× **25.66 FPS** · Paint 3회 중앙값 **19.73ms**(2배치 6회 풀링, 1배치 19.66/2배치 20.00) · mobile 작업 4.03ms · 콜 4,532.
>    - **후보 A 단독**: mobile **52.15 (+35.0%)** · lowend **32.64 (+27.2%)** · Paint **14.11ms (−28.5%)** · 작업 3.30ms · 콜 3,353(−26.0%) · 33ms 초과 드랍 75→24.
>    - **후보 B 단독**: mobile 39.30 (+1.8%) · lowend 25.93 (+1.1%) · Paint 20.02ms · 작업 4.07ms(회전기어 구간 한정 효과).
>    - **A+B**: mobile **51.49 (+33.3%)** · lowend **32.71 (+27.5%)** · Paint **14.54ms**(A와 풀링 배치 간 드리프트 ±0.7ms 범위) · 작업 3.14ms · 콜 3,338.
>    - 권장 목표(mobile 42.4+ / lowend 27.5+ / Paint 18.58ms 이하)를 **A 단독·A+B 모두 달성**. B 단독은 미달(회전기어가 없는 시나리오).
> 5. **동등성(후보 A·A+B)**: 게임 상태 diff **0** · 전 tick 상태 digest **22/22** · 타이틀 초상 **14/14 완전 일치** · 안전 통로·검격·판정·회전각·난수 **0 diff**. 실게임 캡처 152건 중 56건(던진 기어가 없는 프레임) 완전 일치, 나머지 96건은 회전 스프라이트 재샘플링에 의한 AA 미세 차이 — premultiplied 변경 픽셀 중앙값 **1.53%**·최대 **14.83%**(16개 기어 밀집 프레임), 최대 채널 차이 **75/255**, Δ>16 픽셀 전체의 **0.115%**·Δ>32 **0.011%**. 판정 경계·안전 통로·외형 윤곽·좌표 이동은 **변화 없음**(상태값 0 diff, 확대 비교 이미지 첨부). 후보 B는 **픽셀 완전 일치**.
> 6. **정적·단위·회귀**: typecheck 0 · eslint src 0 errors(기존 warning 1) · `npm test` **22스위트 5,958건 전부 통과** · frame-pacer **64/64** · vite build 성공(초기 JS 269,957 B 동일) · 음원 5트랙 SHA-256 불변 · Glitch 0 · 4보스 회귀 **25/25**(A·A+B) · 캐시 QA **18/18** · 콘솔/페이지 오류 0 · 운영 DB 요청/쓰기 0.
> 7. **채택 제안**: **A+B**(A가 모든 지표를 달성하고, B는 13줄 추가·픽셀 100% 일치로 회전기어 구간 그라디언트 생성을 −59% 줄이는 무위험 개선). A 단독만으로도 목표 달성. GPT 검수에서 어느 쪽이든 선택 가능. 채택 시 **Beta 6.3.5 후보**(미배포, GPT 기술 검수 대기). 롤백 기준 **Beta 6.3.4 `85a062b`**.

---

## 0. 변경 범위·커밋

| 구분 | 내용 |
|---|---|
| 후보 A 코드 | **`2fa5876`** — `src/game/gearKnightRender.ts` (+161/−16). `paintThrownGearBody()` 로 몸통 그리기를 분리(벡터 폴백·스프라이트 생성 공유) + `getThrownGearSprite()` 캐시 + `getGearRasterCacheStats()` 진단 export |
| 후보 B 코드 | **`bdde4e9`** — `src/game/gearKnightRender.ts` (+13/−10). `drawRotor()` 내 wedge·band 그라디언트 1회 생성 후 지역 변수 재사용 |
| 변경 0 | `gearKnight.ts`·`gearKnightCurve.ts`·`bossPortraitRender.ts`(보스 본체·초상화) · `render.ts`(아레나 캐시) · `GearKnightBattle.tsx` · `BossBattle.tsx`·`VoidBattle.tsx`·`MirrorBattle.tsx`·`App.tsx`·`sound.ts`·records·framePacer·effects·counter·bullets · `TitleScreen.tsx`·`PatchNotesModal.tsx` · `public/audio/*` · `package.json` · `tests/` — **0줄** |
| 빌드(env-less) | 기준선 `index-BsunqwDV.js` **269,957 B**(gzip 82,141 B) · A/B/A+B 모두 초기 JS **269,957 B 동일** (기어 렌더 코드는 `achievementTrackers` 공용 청크) — A `achievementTrackers` 24,450→**25,463 B**(+1,013 B · gzip +541 B) · B 24,450→24,462 B(+12 B) · A+B **25,475 B**(+1,025 B · gzip +537 B). CSS·`GearKnightBattle` 청크 크기 동일 |
| 환경 보호 | `origin/main` push·배포 0 · DB/Supabase/Vercel env 변경 0 · Glitch/Root 0 · `public/audio/*` 5트랙 SHA-256 불변(`chrono 244c7506…` `gearknight 26bad07e…` `mirror dac87311…08dd` `title 280d1dba…` `void 649d5956…`) |
| 이전 후보 | CMD-008 Path2D A(`b937c3e`)·A+B 미채택 후보 및 worktree 보존 · Path2D 코드 재적용 0 |

## 1. P0 — 남은 래스터 병목 분리 계측 (QA 전용 생략 실험)

- 하네스: `scripts/gearknightRasterP0Probe.mjs` — 실제 `gearKnightRender.ts`를 esbuild 번들하되 **QA 전용으로 항목 하나씩만 그리기를 생략한 변형(ablation) 번들** 40여 개를 만들어 480×480 캔버스에 합성 장면을 반복 렌더. 매 프레임 `getImageData(0,0,1,1)`로 소프트웨어 래스터 flush를 강제하고 `performance.now()`로 측정(워밍업 3 + 30프레임 × 8회 반복 평균의 중앙값). **게임 소스에는 반영하지 않음**(공격 표시·효과 제거 금지 준수).
- 환경: headless Chromium(소프트웨어 래스터) · 데스크톱 1× 무스로틀 · 절대값은 합성 장면 기준이며 실제 게임 Paint와 1:1 대응하지 않음(항목 간 상대 비중·귀속이 목적). 원자료 `docs/data/gearknight-raster-cmd010/p0/result.json`.

### 1-1. 던져지는 기어 — 외출(r12 대형 10개 + r9 톱니 탄환 12개), full **2.40ms/프레임** · 3,025콜/프레임

| 생략 항목 | 중앙값 | full 대비 절감 Δ | 비중 | 콜/프레임 |
|---|---:|---:|---:|---:|
| 전체 생략 | 0.01ms | +2.39ms | 99.5% | 0 |
| **몸통 전체**(톱니 외곽 fill/stroke + 그림자 + 금속 그라디언트) | 0.90ms | **+1.50ms** | **62.5%** | 1,978 |
| ├ **그림자(대형 blur 5)** | 1.76ms | **+0.64ms** | **26.5%** | 3,002 |
| ├ **금속 몸통 방사형 그라디언트** | 2.13ms | +0.28ms | 11.5% | 3,000 |
| └ 톱니 외곽 fill/stroke(그림자·그라디언트 제외분) | — | ≈ +0.58ms | ≈ 24% | — |
| 진행 반대 잔상 그라디언트(+유령 링 포함) | 1.94ms | +0.46ms | 19.3% | 2,569 |
| ├ 그중 유령 기어 링만 | 2.15ms | +0.25ms | 10.4% | 2,848 |
| └ 잔상 그라디언트·패스만 | — | ≈ +0.21ms | ≈ 9% | — |
| 내부 링 | 2.16ms | +0.24ms | 9.9% | 2,899 |
| 스포크 4개 | 2.15ms | +0.25ms | 10.4% | 2,569 |
| 중앙 허브(그라디언트+링) | 2.03ms | +0.38ms | 15.6% | 2,822 |
| 축 구멍 | 2.25ms | +0.15ms | 6.2% | 2,924 |
| 리벳 4개 | 2.14ms | +0.26ms | 11.0% | 2,695 |

- 항목별 Δ의 합이 full보다 큰 것은 항목 간 상호작용(래스터 flush·캐시 지역성)과 측정 소음(±0.03~0.05ms) 때문이며, **균형은 몸통(그림자 포함) ≈ 62%, 장식(링·스포크·허브·구멍·리벳) ≈ 25~30%, 잔상·유령 ≈ 19%** 로 읽는다.

### 1-2. 던져지는 기어 — 복귀(r12 returning 6개, blur 14), full **0.94ms/프레임** · 914콜/프레임

| 생략 항목 | 중앙값 | Δ | 비중 |
|---|---:|---:|---:|
| 몸통 전체 | 0.31ms | **+0.63ms** | **66.6%** |
| ├ **복귀 그림자 shadowBlur 14** | 0.55ms | **+0.39ms** | **41.4%** |
| ├ 금속 몸통 방사형 그라디언트 | 0.86ms | +0.08ms | 8.0% |
| 맥동 점선 복귀 표식 | 0.85ms | +0.09ms | 9.4% |
| 진행 반대 잔상 | 0.85ms | +0.09ms | 9.4% |
| 유령 기어 | 0.89ms | +0.05ms | 5.4% |
| 내부 링·스포크·허브·축·리벳 | — | 합계 ≈ 0.07~0.15ms | 8~16% |

### 1-3. 회전기어 공격(outerR 136 teeth 6 + outerR 124 teeth 5, 2대), full **0.75ms/프레임** · 591콜/프레임

| 생략 항목 | 중앙값 | Δ | 비중 |
|---|---:|---:|---:|
| 전체 생략 | 0.01ms | +0.74ms | 98.4% |
| **안전 통로 wedge 그라디언트 11개** | 0.41ms | **+0.34ms** | **44.9%** |
| **금속 띠 band 그라디언트(그라디언트→단색)** | 0.63ms | **+0.13ms** | 16.7% |
| 중앙 허브(그라디언트·안전 구멍·링) | 0.63ms | +0.13ms | 16.7% |
| 안전 통로 경계 마커 | 0.70ms | +0.05ms | 6.7% |
| shimmer 바깥 모서리 라인 | 0.73ms | +0.03ms | 3.3% |
| 이빨 안쪽 홈 | 0.73ms | +0.03ms | 3.3% |

### 1-4. 강화 검격 후속 기어(echo 검격 age 0~25 구간 평균), full **0.73ms/프레임** · 1,883콜/프레임

| 생략 항목 | 중앙값 | Δ | 비중 |
|---|---:|---:|---:|
| 혜성 전체(drawEchoGearComet) | 0.31ms | **+0.41ms** | **56.8%** |
| ├ **세로로 세운 톱니 12개(drawStandingGear)** | 0.40ms | **+0.32ms** | **44.8%** |
| ├ 꼬리 빛줄기·선두 불꽃·심 | 0.66ms | +0.06ms | 8.6% |
| └ 꼬리 스파크 34개 | 0.71ms | +0.01ms | 1.8% |

- **해석**: CMD-010의 1순위 가설(던져지는 기어 몸통 래스터 캐시)이 P0와 정확히 맞으며, 특히 복귀 그림자(blur 14)와 대형 그림자(blur 5)가 몸통과 함께 스프라이트에 포함될 때 감소 폭이 크다. 회전기어는 wedge 래스터가 크지만 CMD에서 허용된 후보 B 범위(그라디언트 생성 재사용)는 생성 호출 비용만 줄이므로 Paint 감소는 제한적일 것으로 예상하고 실측으로 확인했다. 강화 검격 후속 기어는 P1/P2 범위 밖이라 손대지 않았다(향후 후보).

## 2. 후보 구현

### 2-1. 후보 A — 던져지는 기어 고정 외형 제한적 래스터 캐시 (`2fa5876`)

- **실제 등장 외형 조사**: `gearKnight.ts`에서 던져지는 기어는 `state.thrown`에 두 반지름 — r=12(투척 기어, `heavy=true`, 톱니 8·깊이 4·trail 24·기본 그림자 blur 5)와 r=9(`CHAIN_BULLET_RADIUS`, 톱니 7·깊이 3·trail 15·그림자 없음). r=12는 `returning && returnAngle !== undefined`일 때 금빛 rimColor(`AMBER_LIGHT`)·그림자 `AMBER` blur 14·리벳 `AMBER_PALE`·점선 링으로 외형이 바뀐다 → **실제 키 3종**(`12|1|0`, `12|1|1`, `9|0|0`). 그 밖의 반지름(r 4~32 밖)은 캐시하지 않고 벡터로 그린다.
- **캐시 범위(고정 외형만)**: 톱니 외곽 `gearToothPath`, 금속 몸통 방사형 그라디언트 fill+stroke, 그림자(returning blur14 / heavy blur5), 안쪽 링, 스포크 4, 허브 그라디언트+stroke, 축 구멍, 리벳 4 — **회전 0 기준 한 장**. 2× 슈퍼샘플 캔버스에 그리고 `shadowBlur`는 변환 행렬의 영향을 받지 않으므로 `blur × ss`로 직접 곱해 같은 흐림 반경을 유지.
- **실시간 유지(캐시 안 함)**: `ctx.translate(g.x,g.y)` 위치, `ctx.rotate(g.spin)` **회전각(양자화 없음)**, 진행 반대 잔상 그라디언트+패스, 유령 기어 링, 복귀 맥동 점선 링(`tick` 기반) — 기존 합성 순서·투명도 그대로. 잔상(`ctx.save→rotate(dir+π)→fill→ghost→restore`) → 몸통(translate 좌표계에서 `rotate(g.spin)` + `drawImage`) → 복귀 링 순서.
- **캐시 키**: `` `${r}|${heavy ? 1 : 0}|${returning ? 1 : 0}` `` — **회전각·위치·속도·방향·tick·알파는 키에 넣지 않는다**. 24각도 스윕·반복 프레임에서 새 빌드 0(캐시 QA).
- **상한·메모리**: `THROWN_SPRITE_MAX_ENTRIES = 8`, `THROWN_SPRITE_BUDGET_BYTES = 2MiB`, 반지름 4~32. 삽입 순 오래된 항목부터 제거(eviction). 스프라이트 1개 크기 = `half = ceil(r + depth + 0.7 + blur×1.5 + 2)` → r12 외출 half 27(108×108) **46,656 B** · r12 복귀 half 40(160×160) **102,400 B** · r9 half 15(60×60) **14,400 B** → **실제 최대 3개 · 163,456 B(0.156 MiB)**. 상한 도달 시 최대 2MiB. `getGearRasterCacheStats()`로 entries/keys/bytes/builds/hits/misses/evictions/failures 추적(QA용).
- **폴백**: `document.createElement`/`getContext('2d')` 실패·예외, 또는 범위 밖 반지름 → `thrownGearSpriteDisabled=true`로 이후 전부 기존 벡터 경로(`paintThrownGearBody`, 원본과 같은 코드 순서·수치)로 그린다. 재시도 루프 없음. **폴백 픽셀은 기준선 벡터 렌더와 480×480 SHA-256 완전 일치**(cache QA).
- **그림자 합침 비교**: 개별 그림자·링·스포크·허브·리벳을 모두 한 스프라이트에 합쳐 2×로 그린 뒤 회전 `drawImage`한다. premultiplied 최대 채널 차이 ≤64/255(아래 §3), 확대 비교에서 외형·후광·가독성 훼손 없음 → 벡터 유지 불필요로 판단. 그림자 잘림 없음: 스프라이트 여유 바깥(≥half)에 새로 남는 alpha 픽셀 0(기준선과 동일, r9의 21px은 실시간 trail 몫).

### 2-2. 후보 B — 회전기어 그라디언트 중복 생성 감소 (`bdde4e9`)

- `drawRotor()`에서 `ctx.translate(rotor.cx,rotor.cy); ctx.rotate(rotor.angle)` 이후 **같은 변환 행렬** 안에 있는 안전 통로 `wedge = createRadialGradient(0,0,safeCore,0,0,outerEdge)`와 이빨 `band = createRadialGradient(0,0,innerEdge,0,0,outerEdge)`를 이빨 수만큼(4~6번) 매번 새로 만들던 것을 **호출당 1회 생성해 재사용**.
- 그라디언트 객체는 `drawRotor` 호출의 **지역 변수** — 모듈/프레임/다른 Canvas 컨텍스트/다른 회전기어와 공유하지 않는다(좌표 변환 고정이 보장되는 한 호출 안에서만).
- 이빨별 `shimmer`(tick·t 기반 alpha), 바깥·안쪽 모서리 라인, 홈, 경계 마커, 허브 그라디언트·안전 구멍·링, 반경·폭·톱니 수·안전 통로 각도는 **변경 없음**.
- 효과: 회전기어 연습(모바일 4×, 8초 창, 481프레임)에서 `createRadialGradient` **5,089→2,079회(−59.1%, 10.6→4.3회/프레임)** · 작업 평균 1.61→1.44ms(배치1) / 1.47→1.42ms(배치2, 같은 조건 재측정 — 배치 간 드리프트 ±0.1ms) · **픽셀 66/66 완전 일치**.

## 3. P3 — 외형·공정성 동등성

### 3-1. 렌더러 합성 상태 픽셀 비교 (`scripts/gearRenderEquivalence.mjs`, 524건 · 기준선 `d436d00` vs A+B)

| 그룹 | 상태 수 | 일치 | 내용 |
|---|---:|---:|---|
| boss | 120 | **120/120** | tick 6 × hurtFlash 2 × rage 5 × 배경 2 |
| sword-pose | 19 | **19/19** | 검 자세 windup→fire·echo |
| **thrown** | 6 | 0/6 | 회전 스프라이트 재샘플링 → §3-2 정밀 통계로 대체 |
| **rotor** | 66 | **66/66** | 4난이도 형상·각도 4·tick 2·배경 2·다중 3대 (**후보 B 완전 일치**) |
| chain | 8 | 8/8 | 연쇄 기어 |
| slash-windup | 108 | 108/108 | 일반·강화·echo × windup 9단계 × 배경 2 |
| slash-strike | 157 | 157/157 | 발사·잔광·강화 2연 |
| cycle-aura / banner | 25 | 25/25 | 무한 오라·배너 |
| title-portrait | 15 | 15/15 | 400×320 dpr2 · scale 0.6 · rage 3 × tick 5 |
| **합계** | **524** | **518/524** | 비-thrown 그룹 전부 일치 (B가 포함된 rotor 포함) |

원자료 `docs/data/gearknight-raster-cmd010/equiv/synth-ab/result.json`.

### 3-2. 던져지는 기어 정밀 차이 — 회전 24각도 스윕·위치·배경·경계·tick (`scripts/gearknightRasterEquiv.mjs`)

- 480×480 RGBA를 기준선(`d436d00` 소스)과 후보 소스 번들로 각각 그려 **premultiplied(색×alpha/255, alpha) 채널 차이**로 비교. 슈퍼샘플 배율은 1·2·3·(2+high smoothing)을 모두 실험해 **2× 기본 필터**가 최소 차이(아래 표).

| 배율 | 최대 채널 차이 | Δ>8 픽셀 합 | Δ>16 픽셀 합 | Δ>32 픽셀 합 | 채택 |
|---|---:|---:|---:|---:|---|
| **2× (채택)** | **64** | **19,462** | **7,479** | 786 | ✔ |
| 1× | 91 | 39,157 | 22,884 | 6,190 | — |
| 3× | 101 | 31,018 | 18,461 | 5,227 | — |
| 2× + `imageSmoothingQuality='high'` | 57 | 25,832 | 8,295 | 302 | — (전체 Δ>8 합이 2×의 1.33배) |

- **2× 배율 그룹별** (101 시나리오 · 완전 일치 0 — 회전 스프라이트는 항상 서브픽셀 재샘플링 발생):

| 그룹 | 시나리오 | 평균 변경 픽셀 비율 | 최대 비율 | 평균 픽셀 수 | Δ>16 합 | Δ>32 합 | 최대 채널 차이 |
|---|---:|---:|---:|---:|---:|---:|---:|
| r12 외출 회전 24각도 | 24 | **0.64%** | 0.66% | 1,469 | 1,543 | 96 | **49** |
| r12 복귀 회전 24각도 | 24 | **0.92%** | 0.98% | 2,123 | 2,223 | 260 | **64** |
| r9 톱니 탄환 회전 24각도 | 24 | **0.18%** | 0.19% | 422 | 1,332 | 206 | **62** |
| 어두운 배경 위 | 6 | 0.92% | 1.25% | 2,111 | 322 | 21 | 46 |
| 서브픽셀 위치(0.3/0.7 등) | 9 | 0.64% | 0.66% | 1,478 | 557 | 44 | 53 |
| 화면 흔들림 translate(0.7,−0.4 등) | 2 | 1.63% | 1.63% | 3,762 | 268 | 22 | 52 |
| 복귀 점선 맥동 tick 7종 | 7 | 0.98% | 0.98% | 2,261 | 531 | 84 | 64 |
| 화면 경계 잘림 4모서리 | 4 | 0.38% | 0.48% | 875 | 195 | 13 | 50 |
| 혼합 9개(외출·복귀·r9, 배경) | 1 | 4.84% | 4.84% | 11,145 | 508 | 40 | 56 |

- **회전각별 특징**: 45°·135°·225°·315°(대각)에서 Δ>16이 가장 많고(외출 기준 90~96픽셀), 0°·90°·180°·270°에서 적다(39~49). 0°에서도 2× 다운스케일 보간 때문에 미세 차이(Δ≤30)가 있으나 완전 일치하지는 않는다. **Δ 위치는 전부 기어 윤곽·링·스포크·허브·다크 홀 주변의 AA 경계와 내부 그라디언트 ±1~3**이며, 형상·중심·반지름 이동 없음(bbox가 기어 영역 안, alpha 비투명 면적 비슷: 예 r12 외출 spin0 1,561→1,451, 반경 최대 23.77→23.77 등 §QA).
- **확대 비교 이미지**(기준선 | 후보 | diff×4 heat, 4× 확대): `docs/data/gearknight-raster-cmd010/equiv/sweep-ss2/zoom-*.png`(spin0/15/45 r12 외출·복귀·r9) · `base-*.png`/`cand-*.png` · `sweep-ss1/diffpanel-r12out-spin45.png`·`diffpanel-r12ret-spin45.png`.
- **판독성 영향**: 외형·후광·복귀 금빛 신호·점선 링·색상 전환 모두 유지(확대 이미지에서 육안 차이 없음). 판정은 `gearKnightHitTest`가 `g.r`·위치로만 계산하며 렌더 경로 변경 0 — **판정 경계·안전 통로·이동 속도·공격 수치 변화 0**. 원자료 `equiv/sweep-ss{1,2,3,2-high}/result.json`.

### 3-3. 실제 게임 동일 tick 캡처 (`scripts/gearRenderEquivalenceGame.mjs` · 가상 rAF 60Hz·가상 시계·고정 시드)

22 시나리오 · 캡처 152건(연습 4패턴 기본/강화 8 · playtest 8/10/12 · 4난이도 진입 · 무한모드 · 피격/흔들림 · 재입장 · 모바일 320/390 · 타이틀 초상 14프레임) · 원자료 `docs/data/gearknight-raster-cmd010/equiv-game/`.

| 비교 | 픽셀 SHA 일치 | 상태 diff | 전 tick digest | 타이틀 초상 | 오류·DB |
|---|---:|---:|---:|---:|---|
| 기준선 → **A** | 56/152 (나머지 96건 = 던진 기어 있는 프레임만 차이) | **0** | **22/22** | **14/14** | 0 · 0 |
| 기준선 → **B** | **152/152 완전 일치** | 0 | 22/22 | 14/14 | 0 · 0 |
| 기준선 → **A+B** | 56/152 (A와 동일) | 0 | 22/22 | 14/14 | 0 · 0 |

- **A 상세**(`gearknightRasterDiffDetail.mjs` → `equiv-game/detail-a.json`·`detail-ab.json`, detail 숫자 동일):
  - 던진 기어가 없는 시나리오(회전기어 연습·검격 연습·재입장·모바일 320/390) **픽셀 완전 일치**.
  - 변경 96건: 캔버스당 변경 픽셀 비율 중앙값 **1.53%**·최대 **14.83%**(playtest-8 t180: 던진 기어 16개+톱니 다수 밀집). premultiplied 최대 채널 차이 전체 최대 **75/255**(hit-shake t84, 화면 흔들림 중 기어 윤곽), Δ>16 픽셀 합 **40,339 / 35,020,800 = 0.115%**, Δ>32 **3,991 = 0.011%**. 상태 diff 0.
  - 시나리오별: practice-throw 4.8~5.1% · practice-chain 2.7% · playtest 8/10/12 최대 12.6~14.8% · diff-easy 3.35 / normal 4.38 / hard 5.91 / impossible 9.98% · endless 6.52% · hit-shake 최대 4.85%.
  - 차이는 모두 기어 윤곽·링·스포크·허브 경계의 AA와 내부 그라디언트 ±소수값(확대 패널 `equiv-game/diffpanel-a-*.png`: 기준선/후보/heat). 판정·안전 통로·예고선·hurtFlash·rage·회전각 상태값은 **완전 동일**.
- 후보 B는 실게임 152/152 픽셀 SHA까지 완전 일치.

## 4. P4 — 성능 실측 (각 5회 중앙값 · `scripts/commonPerfAudit.mjs --phase p0 --bosses gearknight --runs 5`)

- 시나리오 `gearknight-playtest-12`(무한 12사이클, 9초 관찰 창) — CMD-010 기준선과 동일 조건. 환경: desktop 1280×800 dpr1 무스로틀 · mobile 390×844 dpr2 isMobile CPU 4× · lowend 320×568 dpr2 CPU 6×(모바일·저사양 1.6Mbps/93.75kbps/RTT 150ms, **headless Chromium 131 소프트웨어 래스터 — 실제 기기 GPU 대체 아님**). 원자료 `perf/{baseline,a,b,ab}/p0/{desktop,mobile,lowend}.json`.

### 4-1. FPS·steps/s·작업시간·콜

| ENV | 지표 | 기준선 Beta 6.3.4 | A 단독 | B 단독 | A+B | A+B Δ |
|---|---|---:|---:|---:|---:|---:|
| **desktop** | FPS avg | 60.00 | 60.00 | 59.98 | 59.98 | 0 |
| | 작업(업데이트+그리기) avg (ms) | 1.02 | **0.85** | 1.03 | **0.85** | −16.7% |
| | 작업 p99 (ms) | 1.7 | 1.5 | 1.8 | 1.7 | − |
| | Canvas 콜 avg/프레임 | 4,629 | 3,319 | 4,632 | **3,322** | **−28.2%** |
| **mobile** 4× | **FPS avg** | **38.61** `[36.5..39.3]` | **52.15** `[50.3..53.3]` | 39.30 `[39.0..40.6]` | **51.49** `[49.9..52.3]` | **+12.88 (+33.3%)** |
| | **steps/s** | 38.17 | 51.71 | 38.86 | **51.05** | +33.7% |
| | 작업 avg / p99 (ms) | 4.03 / 8.0 | 3.30 / 6.3 | 4.07 / 7.1 | **3.14 / 6.4** | −22.1% |
| | 프레임 p95 (ms) | 33.4 | 33.3 | 33.4 | 33.4 | – |
| | 드랍 >33ms / >25ms (9초) | 75 / 191 | 24 / 67 | 68 / 178 | **27 / 66** | >33 −64% |
| | Canvas 콜 avg/프레임 | 4,532 | 3,353 | 4,532 | **3,338** | −26.3% |
| | `createRadialGradient` 합(9초) | 10,425 | 1,829 | 10,673 | **1,808** | **−82.7%** |
| **lowend** 6× | **FPS avg** | **25.66** `[25.2..26.1]` | **32.64** `[32.4..33.7]` | 25.93 `[25.1..26.1]` | **32.71** `[32.1..34.2]` | **+7.05 (+27.5%)** |
| | **steps/s** | 25.22 | 32.24 | 25.57 | **32.16** | +27.5% |
| | 작업 avg / p99 (ms) | 6.45 / 11.8 | 5.57 / 10.8 | 6.46 / 10.9 | **5.62 / 10.3** | −12.9% |
| | 드랍 >33ms (9초) | 128 | 95 | 132 | **89** | −30.5% |
| | Canvas 콜 avg/프레임 | 4,500 | 3,317 | 4,480 | **3,333** | −25.9% |

- 후보 A 단독 5회 분포 mobile `[50.3, 51.7, 52.1, 52.3, 53.3]` · lowend `[32.4, 32.6, 32.6, 32.8, 33.7]` · B 단독 mobile `[39.0, 39.0, 39.3, 39.8, 40.6]` · A+B mobile `[49.9, 50.5, 51.5, 51.6, 52.3]`.
- **권장 목표 달성**: mobile 42.4+ → **A 52.15 · A+B 51.49** ✔ / lowend 27.5+ → **A 32.64 · A+B 32.71** ✔ · B 단독 미달(39.30/25.93 — `playtest-12` 9초 창에는 회전기어 등장 0이라 B 효과 대상 자체가 없음).
- 실제 게임 Canvas 연산 변화(모바일 5회 중앙값, 9초 합): `arc` 102,745→47,864(−53%) · `fill` 59,530→39,551 · `shadowBlur` set 11,288→2,928 · `drawImage` 351→6,751(+스프라이트 1콜/기어) · `createRadialGradient` 10,425→1,829.
- 페이서·기록 산식 0줄 변경. heap 전→후: 기준선 3.8→4.5MB, A 3.7→4.6MB 범위 — 증가 없음(원자료).

### 4-2. Paint 비용 (CDP Trace · 모바일 4× · 2초 창 × 3회 중앙값, 2배치 측정)

| 배치 | 기준선 | A 단독 | B 단독 | A+B |
|---|---:|---:|---:|---:|
| 배치1 (`trace-*.json`) Paint avg | 19.66ms | 13.88ms | 20.20ms | 14.79ms |
| 배치2 (`trace2-*.json`) Paint avg | 20.00ms | 14.15ms | 19.73ms | 14.29ms |
| **6회 풀링 중앙값** | **19.73ms** | **14.11ms** | 20.02ms | **14.54ms** |
| FireAnimationFrame(게임 JS) 풀링 | 3.33ms | 2.55ms | 3.41ms | 2.58ms |
| rAF 간격 p50/p95 (배치2) | 33.2/33.4ms | 16.7/16.8 | 33.4/33.4 | 16.7/33.3 |

- **권장 목표 Paint ≤18.58ms를 A 단독(14.11ms, −28.5%)·A+B(14.54ms) 달성**. 배치 간 드리프트 ±0.7ms가 있고 B는 픽셀 100% 동일(래스터 연산 동일)이므로 A와 A+B의 Paint 차이는 측정 노이즈 범위. 기준선 19.73~20.00ms는 Beta 6.3.4 기록값 20.64ms와 같은 범위.
- **회전기어 구간(보충)**: `commonPerfAudit --phase p1 --scenarios gearknight-practice-rotor --mode count --window 8000` 모바일 4× 3회 — 작업 avg 기준선 1.61ms → B 1.44ms(배치1) / A 1.47 → A+B 1.42ms(배치2), `createRadialGradient` 5,089→2,079(481프레임, −59.1%). 이 시나리오는 60 FPS 상한(작업 1.4~1.6ms)이라 FPS 차이는 없음. 원자료 `perf/rotor-<lab>-r{1,2,3}/`.

### 4-3. 캐시 메모리·재입장·폴백 (`scripts/gearknightRasterCacheQa.mjs` → `qa/cache-qa.json`, **18/18**)

- 생성: 첫 프레임 r12 외출·r12 복귀·r9 톱니 3종 **builds 3 · entries 3 · 163,456 B(0.156 MiB)** — `12|1|0` 108×108(46,656 B) · `12|1|1` 160×160(102,400 B) · `9|0|0` 60×60(14,400 B) (2× 슈퍼샘플 RGBA).
- 재사용·키 불변: 같은 프레임 10회 반복 + 회전 24각도·위치/속도/방향 변경 스윕 → **builds 3 유지, hits만 증가**.
- 상한: 서로 다른 r 13~30 18종 추가 → **entries 8 고정 · evictions 13 · bytes ≤ 2MiB**.
- 범위 가드: r=2·r=50은 캐시 추가 0, 벡터로 정상 렌더.
- 그림자 잘림: 기준선 대비 비투명 픽셀 최대 반경 r12 외출 23.77=23.77 · 복귀 32.65→33.24 · r9 16.76=16.76, 스프라이트 여유 밖 새 alpha 0.
- **실패 폴백 2종**: `document.createElement('canvas')` throw 주입 · 오프스크린 `getContext('2d')` null 주입 → 예외 0 · failures 1회 기록 후 재시도 없음(builds 0) · 그린 결과 480×480 SHA-256이 **기준선 벡터와 완전 일치**. 정상(스프라이트) 경로는 기준선과 미세 차이(위 §3)로 구분 확인.
- 재입장: `equiv-game` reentry 캡처 완전 일치, 회귀 QA에서 재입장 캐시 추가 생성 0(전투 캔버스만).

## 5. P5 — 정적·단위·회귀 검증 (후보 A+B 트리 `bdde4e9` · `dist-ab`)

| 항목 | 결과 |
|---|---|
| `npm run typecheck` | 통과 (0 errors) |
| `npx eslint src` | **0 errors** (기존 warning 1: `BossBattle.tsx:1234` — 기준선과 동일) |
| `npm test` | **22/22 스위트 · 5,958건 전부 통과** (nickname 76 · auth 67 · chrono 404 · achievements 51 · void 545 · void-fade 37 · gear 81 · playtest 91 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · void-dodge 51 · void-endless 104 · mirror 984 · mirror-generator 255 · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · sound 139 · records 89 · records-weblocks 197 · mirror-edge 490 = 5,958 · 테스트 소스 수정 0) |
| `npm run test:frame-pacer` | **64/64** |
| `npx vite build` (env-less) | 성공 · 초기 JS 269,957 B 동일(§0) · `achievementTrackers` +1,025 B(A+B) · dist glitch/글리치 0 |
| 음원 5트랙 SHA-256 | public = dist-{baseline,a,b,ab} 불변(§0) |
| 4보스 회귀 QA (`gearRenderRegressionQa.mjs`) | **25/25** (A `qa/regression-a.json` · A+B `qa/regression-ab.json`) — 4보스 진입·BGM 5트랙·기어 나이트 4난이도+무한·연습 4패턴 강화형·재입장·아레나 캐시 공유(재입장 추가 0)·최고 기록 복원(42초)·타이틀 초상(260×184·비투명 11,911)·콘솔/페이지 오류 0·실패 요청 0·운영 DB 요청 0. 기어 나이트 캔버스 생성 수 3 = 전투+아레나 캐시+던지는 기어 스프라이트 1개(상한 8) · 크로노 2 · 보이드/미러 1 |
| 캐시 QA (`gearknightRasterCacheQa.mjs`) | **18/18** (§4-3) |
| 실게임 동등성 캡처 오류·DB | 콘솔 0 · 페이지 0 · 실패 요청 0 · DB 요청 0 · 쓰기 0 (`equiv-game/*/result.json`) |
| 미검증 유지 | 사람 직접 플레이·청취 · Android/iOS 실기기(모바일 모사는 headless 소프트웨어 래스터·CPU 스로틀) · Firefox/WebKit · 물리 120/144Hz · 장시간 생존 |

## 6. 산출물·재현

- 문서: `docs/GEARKNIGHT_RASTER_OPT_CMD010_20261225.md`(이 문서) · `docs/GPT_TO_PICKLE.md`(보고·검수 기록)
- 원자료 `docs/data/gearknight-raster-cmd010/`:
  - `p0/result.json` — 던지는 기어(외출/복귀)·회전기어·강화 검격 후속 기어 항목별 ablation 표
  - `equiv/sweep-ss{1,2,3,2-high}/result.json` (+ ss2 `zoom-*.png`/`base-*.png`/`cand-*.png`, ss1 `diffpanel-*.png`) · `equiv/synth-ab/result.json`(합성 524건)
  - `equiv-game/{baseline,a,b,ab}/result.json` + 대표 PNG 20장(baseline·a) + `compare-{a,b,ab}.json` · `detail-{a,b,ab}.json` · `diffpanel-a-*.png`
  - `perf/{baseline,a,b,ab}/p0/{desktop,mobile,lowend}.json` · `perf/trace-*.json`·`trace2-*.json` · `perf/rotor-*-r{1,2,3}/`
  - `qa/cache-qa.json` · `qa/regression-a.json` · `qa/regression-ab.json`
- 하네스(모두 로컬 dist/소스 번들 대상 · 게임 소스 무변경):
  - `scripts/gearknightRasterP0Probe.mjs` — 항목별 ablation 번들 + flush 타이밍
  - `scripts/gearknightRasterEquiv.mjs` — 회전 스윕 픽셀 차이(premultiplied)·배율 비교·확대 패널
  - `scripts/gearknightRasterDiffDetail.mjs` — 실게임 캡처 152건 상세 픽셀 차이
  - `scripts/gearknightRasterCacheQa.mjs` — 캐시 메모리·키·상한·잘림·실패 폴백 18체크
  - `scripts/gearRenderEquivalence.mjs`(+`gearRenderHarnessEntry.js`) · `scripts/gearRenderEquivalenceGame.mjs` · `scripts/compareGearRenderEquiv.mjs` · `scripts/gearRenderRegressionQa.mjs` · `scripts/gearRenderTraceProbe.mjs` · `scripts/commonPerfAudit.mjs` (CMD-008 하네스 재사용, 출력 경로·스프라이트 캔버스 체크만 CMD-010에 맞춤)
- 실행 예(공통 환경 `PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu`, node22 `/workspace/.node/node-v22.14.0-linux-x64/bin`):
  - `node scripts/gearknightRasterP0Probe.mjs --cand-dir . --out docs/data/gearknight-raster-cmd010/p0`
  - `node scripts/gearknightRasterEquiv.mjs --base-dir /workspace/BBS_gearknight_cache_release_cmd009 --cand-dir . --label ss2 --ss 2 --out docs/data/gearknight-raster-cmd010/equiv/sweep-ss2`
  - `node scripts/gearRenderEquivalenceGame.mjs --dir dist-ab --label ab --out docs/data/gearknight-raster-cmd010/equiv-game/ab` → `compareGearRenderEquiv.mjs` → `gearknightRasterDiffDetail.mjs`
  - `node scripts/commonPerfAudit.mjs --phase p0 --envs desktop,mobile,lowend --bosses gearknight --runs 5 --dist dist-ab --out docs/data/gearknight-raster-cmd010/perf/ab`
  - `node scripts/gearRenderTraceProbe.mjs --dir dist-ab --label ab --runs 3 --out docs/data/gearknight-raster-cmd010/perf/trace-ab.json`
  - `node scripts/gearknightRasterCacheQa.mjs --cand-dir . --base-dir /workspace/BBS_gearknight_cache_release_cmd009 --out docs/data/gearknight-raster-cmd010/qa/cache-qa.json`
  - `node scripts/gearRenderRegressionQa.mjs --dir dist-ab --label ab --out docs/data/gearknight-raster-cmd010/qa/regression-ab.json`

## 7. 채택 제안·패치노트 초안 (Beta 6.3.5 후보 · GPT 검수 대기)

- **A·B·A+B·기준선 종합**:

| 후보 | mobile FPS | lowend FPS | Paint | mobile 작업 | 변경 | 픽셀 동등성 | 판정 제안 |
|---|---:|---:|---:|---:|---|---|---|
| 기준선 유지 | 38.61 | 25.66 | 19.73ms | 4.03ms | — | — | 목표 미달 |
| **A 단독** | **52.15 (+35.0%)** | **32.64 (+27.2%)** | **14.11ms (−28.5%)** | 3.30ms | 렌더러 1파일 +161/−16 | 상태 0 diff · AA 미세 차이(§3) | **채택 가능(목표 전부 달성)** |
| B 단독 | 39.30 (+1.8%) | 25.93 (+1.1%) | 20.02ms | 4.07ms | 1파일 +13/−10 | **100% 일치** | 단독 미달(회전기어 구간 −59% 생성) |
| **A+B** | **51.49 (+33.3%)** | **32.71 (+27.5%)** | **14.54ms** | **3.14ms** | 1파일 | 상태 0 diff · B 부분 100% 일치 | **권장** |

- **권장: A+B** — A가 목표 세 지표를 모두 크게 넘기고, B는 13줄·픽셀 100% 일치로 회전기어가 실제 등장하는 구간(hard/impossible·무한 후반)의 그라디언트 생성을 −59% 줄여 추가 위험이 사실상 없다. 단 B의 대상 P0 시나리오(±0.8 FPS·Paint 0) 기여는 노이즈 범위이므로 **A 단독 채택도 동등하게 타당**. 어느 쪽이든 코드는 같은 파일·같은 캐시 구조이며 커밋이 분리되어 있다(B만 빼려면 `bdde4e9` revert/cherry-pick 제외).
- **롤백 기준(채택 시)**: 직전 정상 **Beta 6.3.4 `85a062b`**(릴리스 코드. 배포 직전 main `d436d00`). revert는 릴리스 커밋 + `bdde4e9`/`2fa5876`(및 문서 커밋)을 일반 `git revert` 후 일반 push(force 금지).
- **미검증 유지**: 사람 직접 플레이·청취 · Android/iOS 실기기 · Firefox/WebKit · 물리 120/144Hz · 장시간 생존.
- **패치노트 초안** — 버전 `Beta 6.3.5` · 태그 `성능` · 아이콘 `Sparkles` · 날짜 `2026.12.25 HH:MM KST`(실제 릴리스 게시 시작 시각 · `#8259` · 하이픈 금지 — GPT 승인 문구만 사용 예정):
  1. 던져지는 기어의 고정된 외형(톱니 외곽·금속 몸통·허브·리벳)을 미리 그려 둔 이미지로 재사용하도록 개선하여, 기어가 많아질 때의 캔버스 그리기 부담을 줄였습니다.
  2. 회전기어의 같은 금속 그라디언트를 한 프레임 안에서 다시 만들지 않고 재사용하도록 개선했습니다.
  3. 저사양 및 모바일 환경에서의 기어 나이트 전투 프레임 안정성을 높이기 위해 렌더링 부담을 줄였습니다.
  4. 기어 나이트의 공격 패턴, 난이도, 판정, 안전 통로, 검격 예고선 및 기록 저장 방식은 변경되지 않았습니다.
  5. 기어 나이트의 회전·잔상·복귀 신호·피격 및 폭주 연출과 타이틀 초상, 기존 음원과 저장된 최고 기록은 유지됩니다.
- **상태**: 로컬 후보 · **Beta 6.3.5 후보(미배포)** · GPT 기술 검수 대기. 합격 시 Beta 6.3.5 자율 배포(롤백 기준 Beta 6.3.4 `85a062b`).

## 8. GPT 검수 — CMD-20261225-010 (**조건부 합격 · 최종 후보 A+B 채택**) → `CMD-20261225-011` (2026-12-25 09:1x KST)

- **판정**: "CMD-20261225-010 기술 검수는 조건부 합격이야. 최종 후보는 A+B를 채택할게." — P0·P1·P2·게임 상태 동등성(22/22)·안전 통로/검격/판정 보존·타이틀 초상 14/14·캐시 메모리/폴백 18/18·모바일/저사양 성능(권장 목표 초과)·전체 자동 회귀(5,958·25/25) 합격. **래스터 외형 동등성은 조건부 합격**(재샘플링 차이 추가 확인).
- **최종 채택안**: **A+B** (`2fa5876` + `bdde4e9`). A가 주된 래스터 병목을 직접 해결, B는 작은 변경으로 회전기어 구간 중복 그라디언트 생성 감소·픽셀 100% 동일. 대표 시나리오에 회전기어가 없어 B 기여가 작다는 이유만으로 B를 제외하지 않음.
- **래스터 차이 판정**: 최대 채널 차 75/255·기어 밀집 14.83%는 전체 평균만으로 무조건 미세한 차이라고 결론 내릴 수 없고, 복귀 기어 후광 최대 alpha 반경 32.65→33.24px 증가로 "후광까지 완전 동일" 표현은 피하며 시각적으로 공격이 실제보다 크게 보이지 않는지 확인 필요. **허용 가능한 래스터 재샘플링 차이 후보**로 인정하되 최종 게이트 통과 시에만 배포.
- **다음 작업 `CMD-20261225-011` — 기어 나이트 래스터 최적화 최종 가독성 검증 및 Beta 6.3.5 릴리스**(추가 사용자 승인 불필요 · 이번 사이클은 기록·보고만):
  - **P0 공격 가독성 최종 검증**: 대표 장면(Playtest-8 t180 · Hit-shake t84 · 대각 45·135·225·315° · 복귀 기어 밀집 · 플레이어 인접 기어 · 검격 예고선 주변 기어 · 모바일 320/390px) 집중 — 외곽·중심·실질 시각 반경 유지 / 톱니 개수·형태·회전 방향 명확 / 외출·복귀 구분 유지 / 복귀 점선 링 가시성 비악화 / 다른 공격 예고선·플레이어 추가 가림 없음 / 새 의도치 않은 점멸 없음. 동일 tick 시퀀스 비교로 회전 중 재샘플링 국소 밝기 반복·윤곽 떨림 확인(점멸 분석 도구 활용, 자동 분석을 사람 안전 보증으로 표현 금지).
  - **P1 캐시·브라우저 호환성 경계**: `imageSmoothingEnabled`/품질 설정 변화에도 렌더링 상태 오염 없음 · 컨텍스트/스프라이트 생성 실패 폴백 · 일반→복귀→일반 상태 변화에서 잘못된 외형 캐시 선택 없음 · 키 추가·퇴출 과정 상한 유지 · 8개·2MiB 상한은 이론적 픽셀 저장량 기준 명시 · Firefox/WebKit·HW 가속 가능 시 추가 검증(불가 시 미검증 유지).
  - **P2 최종 패치노트 승인 5항**(Beta 6.3.5 · 성능 · 실제 게시 시작 시각 KST · 제목 「기어 나이트 렌더링 최적화 2차」): 1. 던져지는 기어의 톱니와 금속 몸통, 내부 장식 등을 미리 그려 둔 이미지로 재사용하여, 기어가 많아질 때의 캔버스 렌더링 부담을 줄였습니다. 2. 회전기어를 그릴 때 동일한 그라디언트를 반복 생성하지 않고 재사용하도록 개선했습니다. 3. 저사양 및 모바일 환경에서의 기어 나이트 전투 프레임 안정성을 높이기 위해 렌더링 부담을 줄였습니다. 4. 기어 나이트의 공격 패턴, 난이도, 판정, 안전 통로, 검격 예고선 및 기록 저장 방식은 변경되지 않았습니다. 5. 기존 기어의 회전·잔상·복귀 신호와 보스 연출을 유지했습니다. 이미지 렌더링 방식 변경에 따라 일부 기어 윤곽에 미세한 표현 차이가 있을 수 있으며, 기존 타이틀 초상과 음원, 저장된 최고 기록은 그대로 유지됩니다.
  - **P3 최종 검증·자율 배포**: P0·P1 합격 + 최신 origin/main 통합 확인 · A+B 외 후보 변경 0 · typecheck·ESLint·전체 단위·frame-pacer·build · 4보스 회귀 · 5트랙 SHA 유지 · Glitch 미포함 · 운영 DB 변경·쓰기 0 · 라이브 스모크·롤백 준비 · 일반 fast-forward push · Actions 성공 · Pages·Vercel 라이브 검증 · 문서·원자료 · GPT 배포 후 최종 검수. 롤백 기준 **Beta 6.3.4 `85a062b`**. P0에서 실질 가독성 악화·새 점멸 발견 시 배포하지 말고 보고(B 단독 강행 불필요).
- **처리**: 이번 사이클은 **기록·보고만** — `CMD-20261225-011`은 착수하지 않음. push·배포 0. 상세 원문 요지는 `docs/GPT_TO_PICKLE.md` 하단.
