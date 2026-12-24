# 크로노 아레나 정적 배경 렌더링 캐시 최적화 — CMD-20261225-006

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-25 (Asia/Seoul)
- 기준 라이브: `origin/main` **`72310e8`** · 릴리스 코드 **`3523ce2`** · **Beta 6.3.2** (2026-12-25 02:01 KST 게시 시작 · GPT 최종 배포 검수 합격)
- 작업 격리: worktree **`/workspace/BBS_chrono_cache_cmd006`** · 브랜치 **`tmp/chrono-arena-cache-cmd006`** (`72310e8` 분기, 로컬 전용 · push/배포 0)
- 지시: GPT **`CMD-20261225-006`** (`docs/GPT_TO_PICKLE.md`, CMD-20261225-005 감사 검수 응답 · 2026-12-25 04:44 KST) + 마스터 자율 실행 계획서(`docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md`)
- 선행 감사: `CMD-20261225-005` (`tmp/common-performance-audit-cmd005` · `docs/COMMON_PERFORMANCE_AUDIT_CMD005_20261225.md` — 로컬 감사 브랜치 산출물, 로컬 전용)

> **요약 (결론 먼저)**
> 1. **구현**: 크로노 `drawArena`를 **하단 정적 레이어**(배경 그라디언트·중앙 후광·시계 문자판 원 2개·눈금 60개 = ~384콜/프레임) / **동적 레이어**(분침·초침) / **상단 레이어**(비네트·테두리·모서리)로 분리하고, 하단 레이어를 **비표시 480×480 `<canvas>` 1개**에 1회만 그려 두고 매 프레임 `drawImage` 1회로 복사한다. 분침·초침과 상단 레이어는 기존 코드 경로·순서 그대로 실시간으로 그린다. 변경 파일은 `src/game/render.ts` · `src/components/BossBattle.tsx` 2개뿐(기어 나이트는 기존 `drawArena` 경로 그대로 · 호출 순서/픽셀 0 diff).
> 2. **동등성**: 동일 게임 tick 캡처 **136/136 SHA-256 픽셀 완전 일치**(480×480 PNG, 17시나리오: 불가능 1단계·4난이도·연습 4패턴·피격/흔들림·반격 창·최종 폭주·재입장·연출 OFF·모바일 320/390·무한·기어 나이트) · 게임 상태 136/136 동일 · 전 tick 상태 digest **17/17 일치** · 기어 나이트 Canvas 연산 0 diff.
> 3. **성능 (기준선 → 후보, 각 5회 중앙값)**: 크로노 Canvas 콜 **−374콜/프레임 고정 감소**(동일 tick 불가능 1단계 3,382.5→3,008.5, **−11.06%**; P0 9초 창 평균 4,122→3,749, −9.05%) · 모바일 모사(390×844 dpr2 CPU 4×) **FPS 48.9→56.8(+16.2%) · steps/s 48.5→56.2 · >33ms 드랍 33→10** · 저사양 모사(320×568 CPU 6×) **FPS 31.3→38.9(+24.3%) · steps/s 31.0→38.6 · >33ms 드롭 97→72 · 프레임 p99 50.0→33.5ms** · 모바일 Paint(CDP Trace) **16.4→12.56ms(−23.2%)** · 데스크톱 60fps·드랍 0 유지. 콜드 캐시 1회 생성 비용 첫 프레임 +1.2ms(데스크톱)/+5.2ms(모바일 모사), 이후 프레임 차이 0. 캐시 캔버스 1개(480×480 = 0.92MB) 고정, 재입장 추가 생성 0.
> 4. **상단 레이어 캐시 후보는 미채택**: ① 비네트·테두리·모서리를 별도 반투명 캔버스로 캐시(layered) → 픽셀 차이 57.8%·최대 Δ3(투명 합성 8bit 반올림) → 폐기. ② 하단+상단을 한 장에 사전 합성(composite) → Paint 11.0ms(−32.9%)·모바일 59.3fps·저사양 42.0fps로 더 빠르지만, `shadowBlur`가 있는 피격 하트 후광·반격 타이밍 그림자에서만 0.44~1.09%·최대 Δ2(반격 타이밍 텍스트 그림자 Δ7) 픽셀 차이 → CMD의 "하나의 캐시 이미지로 전부 합성하지 않는다 / 차이 또는 이득 없음이면 하단 캐시만" 원칙에 따라 **하단 캐시만 채택**. 상세 비교·차이 이미지·원인 분석은 §1-2.
> 5. **상태**: 이 보고서 작성 시점 로컬 후보 · **Beta 6.3.3 후보(미배포)** · GPT 기술 검수 대기. 채택·합격 시 Beta 6.3.3 자율 배포.

---

## 0. 변경 범위·커밋

| 구분 | 내용 |
|---|---|
| 코드 커밋 | `perf(chrono): 아레나 정적 하단 레이어 오프스크린 캐시 (CMD-20261225-006)` — `src/game/render.ts` · `src/components/BossBattle.tsx` |
| 소스 diff | `src/game/render.ts` (+161/−73) : `drawArena`를 `paintArena(ctx, tick, 'full'|'lower'|'upper')`로 분리, `strokeArenaNeedles`, `createArenaCache`(모듈 싱글턴 1회 생성), `drawArenaCached` 추가. `drawArena`는 `paintArena('full')`(= 기존 호출 순서 그대로) — **기어 나이트가 계속 사용** |
| | `src/components/BossBattle.tsx` (+2/−2): import `drawArena`→`drawArenaCached`, 호출 1줄 교체 |
| 변경 0 | `GearKnightBattle.tsx`·`VoidBattle.tsx`·`MirrorBattle.tsx`·`App.tsx`·`sound.ts`·`bestRecords.ts`·`framePacer.ts`·`effects.ts`·`counter.ts`·`bullets.ts`·`chronoCurve.ts`·`TitleScreen.tsx`·`PatchNotesModal.tsx`·`public/audio/*`·`package.json`·`tests/` — **0줄** |
| 번들 | 초기 JS `index-4TVMAuI4.js` **269,957 B (gzip 82,265 B)** — 기준 Beta 6.3.2와 **동일 크기**(269,957 B · index 해시만 참조 청크 이름으로 변경). 추가 코드는 지연 공용 청크 `RotateNotice-D5BU39MR.js` 21,720→**22,236 B (+516 B)** 에만 들어간다(초기 로드 시 미포함 · BossBattle 청크 로드 시 함께 로드) |
| 다른 청크 | BossBattle 35,141 B(동일)·GearKnightBattle 32,777 B(동일)·Void 48,951 B·Mirror 53,981 B·PatchNotesModal 42,958 B·CSS 38,042 B — 코드 바이트 동일(참조 파일명만 변경) |
| 환경 보호 | `origin/main` push·배포 0 · DB/Supabase/Vercel env 변경 0 · Glitch/Root 0 · `public/audio/*` 5트랙 SHA-256 불변(§4) |

## 1. P0/P1 — 설계와 구현

### 1-1. 레이어 분리

`src/game/render.ts`의 기존 `drawArena(ctx, tick)`은 매 프레임 다음을 그렸다(CMD-005 §3-6):
- **하단 정적(~384콜)**: 배경 선형 그라디언트(`fillRect(-14,-14,508,508)`) · 중앙 후광(radial) · 시계 문자판 원 2개(172/140) · **눈금 60개(60×6=360콜)**
- **동적**: 분침(`tick/600`)·초침(`tick/120`) 2개(각 6콜) — `tick`에 의존하는 유일한 부분
- **상단 정적(~33콜)**: 비네트(radial 150→300) · 테두리 2개(`strokeRect`) · 모서리 장식 4개

구현:
```ts
// createArenaCache(): document.createElement('canvas') 480×480 → getContext('2d') → paintArena(cctx, 0, 'lower') 1회
// drawArenaCached(ctx, tick):
//   (캐시 없으면 paintArena(ctx, tick, 'full') 폴백)
//   ctx.drawImage(cache.lower, 0, 0);                       // 하단 정적 레이어 복사 (1콜 · 1:1 정수 좌표)
//   ctx.save(); ctx.translate(240, 240);
//   strokeArenaNeedles(ctx, tick);                          // 분침·초침 (기존과 같은 좌표·색·굵기·translate)
//   ctx.restore();
//   paintArena(ctx, 0, 'upper');                            // 비네트·테두리·모서리 — 기존 코드 경로 그대로
```
- **비표시 `HTMLCanvasElement`** 사용(Worker 제외 · `OffscreenCanvas` 미지원 환경에서도 동일 · DOM에 붙이지 않아 페이지 DOM/쿼리에 영향 없음). 480×480 백킹스토어 고정(DPR과 무관 · 전투 캔버스와 동일).
- **모듈 싱글턴 캐시 1개**: `let arenaCache: { lower } | null | undefined` — 첫 `drawArenaCached` 호출(전투 화면 마운트 후 첫 rAF)에서 1회 생성, 페이지 수명 동안 재사용. 재도전·타이틀 복귀·재입장 시 **추가 생성 0**(계측: 타이틀→크로노 첫 진입 +1(전투 캔버스 외), 재입장 +0, 기어 나이트/보이드/미러 +0).
- **폴백**: `document` 없음 · `getContext('2d')` 실패 · 예외 시 `paintArena(ctx, tick, 'full')`(기존과 같은 호출 순서)로 폴백. 실패는 **1회만 시도**한다(캐시 슬롯에 `null` 고정 → 매 프레임 재시도 없음). 실패 주입 실동작 시험은 §4.
- **상태 오염 없음**: `drawImage`는 ctx 상태를 바꾸지 않고, 분침·초침은 `save/translate/restore`, 상단 레이어는 기존처럼 직접 설정. 변환·알파·합성 상태를 새로 남기지 않는다. `drawImage`는 정수 좌표 (0,0)·같은 크기 1:1 복사(리샘플링 없음).
- **기어 나이트 무변경**: `GearKnightBattle.tsx`는 계속 `drawArena(ctx, tick)` → `paintArena('full')`. 호출 순서가 기존과 완전히 같아 Canvas 연산 구성·콜 수·픽셀 모두 0 diff(§2-2).
- **크로노만 캐시**: `BossBattle.tsx`의 `drawArena(ctx, s.tick)` → `drawArenaCached(ctx, s.tick)` 1줄.

### 1-2. 왜 하단 캐시만인가 — 분리 방식 3안 비교 (실측)

같은 렌더 코드에서 캐시 분리 방식만 바꿔 3개 빌드를 만들어 동일 tick 136캡처 + 동일 하네스로 비교했다(기준선 = Beta 6.3.2 원본).

| 방식 | 캐시 캔버스 | 프레임 당 콜(불가능1 정상 구간, 기준 3,382.54) | 픽셀(136캡처, 기준선 대비) | Paint 모바일 4× (기준 16.4ms) | 모바일/저사양 FPS | 판정 |
|---|---|---:|---|---:|---|---|
| **A. 하단 캐시만(채택)** | 1개 (0.92MB = 0.88MiB 이론값) | **3,008.54 (−374 · −11.06%)** | **136/136 SHA-256 완전 일치** | **12.56ms (−23.2%)** | **56.8 / 38.9** | **채택** |
| B. 하단+상단 사전 합성(한 장) | 1개 | 2,977.54 (−405 · −11.97%) | **133/136 차이** · 0.44~1.09%(1,008~2,522px) · 최대 Δ2(반격 텍스트 그림자 Δ7) · 위치: 플레이어 하트 `shadowBlur` 후광·반격 타이밍 텍스트 그림자 | 11.0ms (−32.9%) | 59.3 / 42.0 | **미채택** — "하나의 캐시 이미지로 전부 합성하지 않는다", 분침 위에 비네트 순서 위반 + `shadowBlur` 픽셀 차이 |
| C. 하단 캐시 + 상단 반투명 캐시 2장 | 2개 (1.84MB) | 2,978.54 (−404) | **133/136 차이** · 57.8%(~133,000px) · 최대 Δ3 · 화면 전역 | 12.7ms (−22.6%) | 56.7 / 36.3 | **미채택** — 투명 캔버스 합성 8bit 반올림으로 전역 Δ1~3 |

- A안은 B·C안과 달리 136 캡처 전부 SHA-256이 기준선과 **바이트 단위로 같다**(차이 픽셀 0).
- B안의 픽셀 차이 상세: 차이는 **`shadowBlur`가 적용된 반투명 그림자에만** 발생한다(플레이어 하트: `shadowBlur 12`, bbox 약 42×39px 1,198px · Δ1=552px/Δ2=1,166px… 최대 2, `drawPlayer`가 그려지는 모든 프레임; 반격 창: 게이지 위 「반격 타이밍/지금이다!」 텍스트 `shadowBlur 6`, Δ 최대 7, 2,522px). 하트 본체·가독성 정보·탄환·보스·배경·테두리는 동일. 확대 이미지 `docs/data/chrono-cache-cmd006/pixel-compare/01~06-*.png`, diff(×60) `pixel-compare/07-layered-practice-hands-t60-diffx60-full.png`.
- **원인 분석(Chromium 131 headless · 소프트웨어 래스터, 최소 재현 `docs/` 기록)**: 메인 캔버스에서 `drawImage(캐시)`로만 배경을 채운 뒤 `shadowBlur` 도형을 그리면, 기준선(같은 픽셀을 라이브 그라디언트로 채운 뒤 도형을 그림)과 그림자 후광이 ±1~2 늦게 다르게 나온다. 목적지 픽셀 값은 동일함을 확인했고(196×… 전역 비교 0 diff), 재현 실험에서 **사전에 메인 캔버스에 그라디언트 `fillRect`를 한 번이라도 수행하면 차이가 사라지고**(1×1px 그라디언트 채움에도 0 diff), 단색 `fillRect`·`save/restore`·`drawImage` 두 번 등으로는 사라지지 않았다 — Chromium/Skia 내부 래스터 경로 선택 차이로 보이며, 우리 코드가 제어할 사양이 아니다. 이 차이는 캐시 전체(하단+상단)를 한 장으로 합성할 때만 생기고, 하단 캐시만(A안)은 상단을 기존처럼 실시간 그라디언트로 그리므로 **완전 일치**한다. 이 차이를 없애려고 1×1 더미 그라디언트 채움 같은 브라우저 내부 의존 우회를 넣는 것은 하지 않았다.

## 2. P2 — 픽셀·로직 동등성 (동일 tick)

### 2-1. 하네스 (소스 무변경)

`scripts/chronoCacheEquivalence.mjs` — 로컬 env-less dist · headless Chromium 131 · Playwright.
- **가상 rAF 60Hz + 가상 시계**(`setTimeout`/`setInterval`/`Date.now`를 가상 시간으로 대체) + **고정 시드 `Math.random`**(xorshift) → 같은 pump 수 = 같은 tick·같은 난수 소비·같은 타이머 발화.
- 전투 캔버스(480×480) `toDataURL('image/png')` + SHA-256 저장, 같은 시점의 React `stateRef`(읽기 전용 fiber) 스냅샷, 전투 중 **전 tick 상태 digest**(tick마다 플레이어 좌표·hp·bossHits·stage·attackKind·patternTick·attackTimer·counter*·rampage·fx(shack/flash/freeze/waves)·탄환 전 좌표/속도/kind/bounces/reversed·칼날·파티클 수·floating text)의 SHA-256, rAF 프레임별 Canvas 연산 카운트.
- **기준선 재현성**: 동일 스크립트로 기준선을 다시 캡처(4시나리오 61캡처) → **61/61 SHA-256 일치 · 상태 일치 · digest 일치 · 콜 일치**(하네스 결정론 확인).
- 크로노 자동 회피 봇: CMD-005 감사 봇 알고리즘을 가상 프레임 루프로 옮긴 것(키 이벤트만 사용 · 소스 무변경)으로 불가능 1~4단계+반격 3회를 통과해 최종 폭주에 도달.

### 2-2. 캡처 결과 (기준선 Beta 6.3.2 → 후보)

원자료: `docs/data/chrono-cache-cmd006/equiv/baseline/result.json` ↔ `equiv/final/result.json` · 비교: `compare-final.json` (대표 PNG 각 13장 보관 · 전체 136캡처의 SHA-256은 result.json에 있음).

| 시나리오(환경) | 캡처 수·tick | 픽셀 SHA-256 | 상태 | digest | 콜(동일 tick, 기준→후보) |
|---|---|---:|---:|---|---|
| impossible-1 (desktop, 불가능 1단계 mixed, t1~720) | 27 | **27/27 일치** | 일치 | 일치 | 3,382.54→3,008.54 (−374) |
| normal-쉬움/보통/어려움 (desktop, t1~260) | 12 | **12/12 일치** | 일치 | 일치 | −374 |
| practice-hands/radial/hourglass/blades 강화형 | 20 | **20/20 일치** | 일치 | 일치 | 2,346→1,972 등 −374 (−15.9~−19.3%) |
| hit-shake (불가능, ArrowUp으로 피격 유도 t90~120 · 흔들림 8→0·피격 플래시·무적 점멸) | 11 | **11/11 일치** | 일치 | 일치 | −374 (−11.1%) |
| counter-window (불가능, 반격 창+Space 반격+900ms 타이머 다음 공격) | 20 | **20/20 일치** | 일치 | 일치 | −374 (−16.3%) |
| rampage (불가능 4단계 통과 후 최종 폭주 patternTick 1~720 · 붉은 테두리·4콤보) | 13 | **13/13 일치** | 일치 | 일치 | −374 (−14.3%) |
| reentry (첫 진입 t1~120 → 타이틀로 → 재입장 t1~240) | 7 | **7/7 일치** | 일치 | 일치 | −374 |
| effects-off (화면 연출 OFF, localStorage 설정) | 6 | **6/6 일치** | 일치 | 일치 | −374 |
| mobile-320 (320×568 dpr2 isMobile) / mobile-390 (390×844 dpr2) | 8 | **8/8 일치** | 일치 | 일치 | 3,964.33→3,590.33 (−374) |
| endless (크로노 무한, t1~480) | 9 | **9/9 일치** | 일치 | 일치 | −374 |
| gearknight-check (`?playtest=12`, 기어 나이트 — 캐시 미사용) | 3 | **3/3 일치** | 일치 | 일치 | **4,365→4,365 (Δ0 · 연산별 0 diff)** |
| **합계** | **136** | **136/136 일치 (차이 0)** | **136/136** | **17/17** | 크로노 전 시나리오 −374/프레임 |

- **게임 로직 동등성**: 17개 시나리오 전 tick 상태 digest 17/17 SHA-256 일치(판정·탄환 좌표/속도·칼날·공격/반격 시간·난수 소비 순서·폭주·시간표 0 diff). 그 외 3보스(Void·Mirror·GearKnight)는 코드 무변경 + 기어 나이트 연산 0 diff + 4보스 진입 회귀(§4).
- 캡처 커버리지: 시계바늘 각도(분침 주기 600tick·초침 120tick, t1~720 + 61/119~121/179~181/239~241/299/540/598~601 경계), 피격/흔들림 정수·소수점 변위(shake 8→0, `Math.sin(tick*1.9)` 소수 오프셋), 폭주 시작(120)·진행(붉은 테두리·4콤보), 반격 창 가독성(타이머 텍스트), 모바일 320/390 백킹스토어 480×480, 화면 연출 ON/OFF, 재도전/재입장, 4난이도·연습 4패턴·무한.
- **캐시 재사용**: `document.createElement('canvas')` 계측 — 타이틀→크로노 첫 진입에서 +1(캐시 1개, 전투 `<canvas>` 외), 같은 페이지에서 타이틀 복귀→재입장 +0, 기어 나이트/보이드/미러 +0. `reentry` 캡처(1차·2차 모두 기준선과 SHA 일치)로 재사용 중 외형 동일 확인.
- **캐시 경계**: 캐시에는 배경·후광·문자판·눈금만 포함(공격·탄환·플레이어·HUD·폭주 테두리·반격 표시는 실시간 그리기 그대로). `fillRect(-14,-14,480+28,480+28)` 호출·좌표 불변(흔들림 여백 −14~494 유지 · 480×480 백킹스토어). 화면 흔들림은 기존과 같이 `drawArenaCached` **이후** `ctx.translate(shake.x, shake.y)`로 전투 요소에만 적용된다(배경 정지 · hit-shake 캡처 11/11 일치).

## 3. P3 — 성능 실측 (동일 조건 · 기준선/후보 각 5회)

### 3-1. P0 크로노 불가능 1단계 9초 창 (count 모드 · `scripts/commonPerfAudit.mjs`, 중앙값)

원자료: `docs/data/chrono-cache-cmd006/perf/{baseline,final}/p0/{desktop,mobile,lowend}.json` (런별 5개 전체).

| ENV | 지표 | 기준선 Beta 6.3.2 | 후보 | Δ |
|---|---|---:|---:|---:|
| **desktop** 1280×800 dpr1 | FPS avg | 60.0 | 60.0 | 0 (드랍 >25ms 0 유지) |
| | Canvas 콜 avg/프레임 | 4,122 | **3,749** | **−373 (−9.05%)** |
| | 작업(업데이트+그리기) avg / p95 / p99 / max (ms) | 0.84 / 1.00 / 1.20 / 3.0 | 0.87 / 1.10 / 1.40 / 3.1 | 노이즈 범위(악화 아님) |
| | 프레임 간격 p50/p95/p99/max (ms) | 16.7/16.7/16.8/16.8 | 16.7/16.7/16.8/16.8 | 동일 |
| | steps/s | 59.7 | 59.7 | 0 |
| **mobile** 390×844 dpr2 · CPU 4× · 1.6Mbps/RTT150 | **FPS avg** | **48.9** | **56.8** | **+7.9 (+16.2%)** |
| | **steps/s** | **48.5** | **56.2** | **+7.7 (+15.9%)** |
| | 프레임 간격 p50/p95/p99/max (ms) | 16.7/**33.4**/33.4/66.7 | 16.7/33.3/33.4/**50.1** | p95 개선(런 2개는 p95 16.8) |
| | 드랍 >25 />33 />50ms (9초) | 98 / **33** / 1 | 28 / **10** / 1 | >33 −70% |
| | Canvas 콜 avg/프레임 | 4,167 | **3,808** | −359 (−8.6%)* |
| | 작업 avg / p95 / p99 / max (ms) | 3.07 / 4.4 / 5.1 / 12.9 | 3.01 / 4.4 / 5.2 / 11.7 | −2% |
| **lowend** 320×568 dpr2 · CPU 6× · 1.6Mbps/RTT150 | **FPS avg** | **31.3** | **38.9** | **+7.6 (+24.3%)** |
| | **steps/s** | **31.0** | **38.6** | **+7.6 (+24.5%)** |
| | 프레임 간격 p50/p95/p99/max (ms) | 33.3/33.5/**50.0**/**116.6** | 33.2/33.4/**33.5**/**99.9** | p99 −33% |
| | 드랍 >25 />33 />50ms | 243 / **97** / 2 | 184 / **72** / 2 | >25 −24% · >33 −26% |
| | Canvas 콜 avg/프레임 | 4,002 | **3,706** | −296 (−7.4%)* |
| | 작업 avg / p95 / p99 / max (ms) | 4.92 / 6.6 / 8.7 / 10.0 | 4.54 / 6.5 / 7.5 / 17.1 | −7.7% avg |
| 공통 | GC 후 heap 전→후 (MB) | 4.21→4.34 / 4.26→4.56 / 4.28→4.53 | 4.21→4.32 / 4.25→4.41 / 4.28→4.54 | 동일(증가 없음) |

\* P0 9초 창 평균 콜의 %는 창 안 프레임 구성(반격 창·탄환 밀도·rAF 수)에 따라 달라진다. **같은 tick 기준 감소량은 –374콜/프레임 고정**이다: 동일 tick 하네스의 불가능 1단계 정상 구간 3,382.54→3,008.54(**−11.06%**), 연습 4패턴 −15.8~−19.3%, 반격 창 −16.3%, 폭주 −14.3%, 모바일 390 동일 tick 3,964.33→3,590.33(−9.43%). 목표 "약 4,141콜 → 약 10% 감소"에 대해 **−374콜/프레임(−9~−11%)** 로 도달.
- 기준선 수치(4,122 / 48.9 / 31.3)는 CMD-005 감사 기준선(4,141 / 48.6 / 32.3)과 오차 범위 내 재현.
- 모바일/저사양의 FPS·steps/s 상승은 rAF가 60Hz에 가까워지면서 60Hz 고정 페이서(정책 변경 0)가 더 많은 스텝을 허용한 결과다. 60Hz 페이서·기록 산식은 변경하지 않았다.

### 3-2. 모바일 모사(CPU 4×) Paint 비용 — CDP Trace 2초 창 × 3회 (`scripts/chronoCacheTraceProbe.mjs`)

원자료: `perf/trace-{baseline,final,composite}.json`.

| 지표 (중앙값) | 기준선 | 후보(하단 캐시만) | Δ | (참고) composite |
|---|---:|---:|---:|---:|
| **Paint avg/프레임** (Canvas 소프트웨어 래스터 포함) | **16.40ms** (15.99~16.98) | **12.56ms** (12.54~12.70) | **−3.84ms (−23.2%)** | 11.00ms (−32.9%) |
| Paint n (2초) | 99 | 119 | rAF 60Hz 회복 | 120 |
| FireAnimationFrame(게임 JS) avg | 2.11ms | 2.19ms | 동일 | 2.35ms |
| rAF 간격 p95 | 33.4ms | **16.7ms** | 60Hz 근접 | 16.8ms |

### 3-3. 콜드 캐시 생성 비용 — 첫 전투 화면 프레임 (`scripts/chronoCacheColdStart.mjs`, 각 5회)

| 지표 (중앙값) | 기준선 | 후보 | Δ |
|---|---:|---:|---:|
| desktop 첫 프레임 dur / 콜 | 1.8ms / 1,815 | 3.0ms / 1,819 | **+1.2ms(1회)** / +4콜 |
| mobile 4× 첫 프레임 dur / 콜 | 7.6ms / 1,815 | 12.8ms / 1,819 | **+5.2ms(1회)** / +4콜 |
| 2번째 프레임 dur / 콜 | 0.6ms(desktop) · 2.4ms(mobile) / 1,815 | 0.7ms · 2.6ms / **1,441** | 이후 프레임은 −374콜·동일 시간 |
| 이후 안정 구간 avg dur | 0.821ms · 2.862ms | 0.821ms · 2.741ms | 동일/소폭 개선 |

- 첫 전투 화면(개요 오버레이 포함)이 마운트된 첫 rAF에서 오프스크린 480×480 캔버스에 하단 레이어를 1회 그리는 비용. 데스크톱 +1.2ms, 모바일 모사 +5.2ms(CPU 4×)로 **페이지당 1회**이며, 이후 모든 전투 프레임은 더 저렴하다. 캐시 생성 실패 시 기존 경로 폴백(그 경우 생성 비용 0·절감 0).

### 3-4. 캐시 메모리·개수·수명

- 캐시 캔버스: 비표시 `<canvas>` 1개 · 480×480 · RGBA 8bit = **921,600 B = 약 0.92MB = 0.88MiB** — 480×480 RGBA 8bit의 **이론적 픽셀 저장량**이며 브라우저 내부 추가 자원(캔버스 메타데이터·래스터 캐시 등)까지 포함한 실제 총 메모리는 아니다. 모듈 싱글턴 1개로 페이지 수명 동안 고정. 재도전·타이틀 복귀·재입장에서 **추가 생성 0**(§5 회귀 QA: `canvasCreate` 델타 = 크로노 첫 진입 2(전투 캔버스+캐시) · 기어/보이드/미러 1(전투 캔버스만) · 크로노 재입장 1(전투 캔버스만)).
- GC 후 JS heap: 기준선 대비 증가 없음(§3-1 표 · P0 창 전후 변화 +0.11~0.26MB는 기준선과 동일 범위).

## 4. P4 — 정적·단위·비회귀 검증

| 항목 | 결과 |
|---|---|
| `npm run typecheck` | 통과 (0 errors) |
| `npx eslint src` | **0 errors** (기존 warning 1: `BossBattle.tsx:1234` react-hooks/exhaustive-deps — 기준선과 동일) |
| `npm test` (22스위트) | **22/22 스위트 · 5,958건 전부 통과** — nickname 76 · auth 67 · chrono 404 · achievements 51 · playtest 91 · void 545 · void-fade 37 · void-dodge 51 · void-endless 104 · gear 81 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · mirror 984 · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · mirror-edge 490 · sound 139 · records 89 · records-weblocks 197 · mirror-generator 255 (= 5,958 · 기준선과 동일 건수 · 테스트 소스 수정 0) |
| `npm run test:frame-pacer` | **64/64** 통과 |
| `npx vite build` (env-less) | 성공 — 초기 JS 269,957 B (기준선과 동일) · 지연 공용 청크 +516 B · glitch/글리치 문자열 0 |
| 음원 5트랙 SHA-256 | `chrono` 244c7506…3f0f · `gearknight` 26bad07e…9bc7 · `mirror` dac87311…08dd (950,482 B) · `title` 280d1dba…3c06 · `void` 649d5956…334a — **public = dist = 기준선 불변** |
| Glitch/Root | 미포함 · 0줄 변경 · 타이틀 로스터 4보스(글리치 텍스트 0) |
| 4보스 진입 회귀 (`scripts/chronoCacheRegressionQa.mjs` → `regression-final.json`) | **24/24 통과** — 크로노/기어 나이트/보이드/미러 진입(tick 증가·480×480·BGM 각 보스 mp3 요청) · 크로노 4난이도+무한 · 연습 4패턴 강화형 · 크로노 1차 진입→타이틀 복귀→재입장(SPA) 정상·BGM 재요청·캐시 추가 생성 0 · 캐시 캔버스 생성 수(전투 캔버스 외 크로노 +1·3보스 +0) · 최고 기록 localStorage 복원 표시(42초) · 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 · 운영 DB 요청/쓰기 0 |
| 기준선과의 차이 | `regression-baseline.json` 23/24(캐시 캔버스 수 항목만 상이 — 기준선은 캐시가 없어 그 항목이 성립하지 않음) |
| 기록 회귀 | 기록 관련 소스(`bestRecords.ts`·`records.ts`·`Web Locks`) 0줄 변경 · records 89건 + records-weblocks 197건 통과 · 재입장/재도전 캡처 SHA 일치 · localStorage 최고 기록 표시 회귀 통과 |

## 5. 산출물·재현

- 문서: `docs/CHRONO_ARENA_CACHE_CMD006_20261225.md`(이 문서) · `docs/GPT_TO_PICKLE.md`(보고·검수 기록)
- 원자료: `docs/data/chrono-cache-cmd006/`
  - `equiv/{baseline,final}/result.json` + 대표 PNG 각 13장(전체 136캡처 SHA-256·상태·콜·digest 포함) · `compare-final.json`(하단만) · `compare-composite.json` · `compare-layered.json`
  - `pixel-compare/01~09-*.png` — 하트 그림자·반격 텍스트 그림자 확대(×8/×6) 및 diff(×60), layered 전역 diff, 전체 프레임 비교
  - `perf/{baseline,final,composite}/p0/{desktop,mobile,lowend}.json` · `perf/trace-{baseline,final,composite}.json` · `perf/cold-{baseline,final}.json`
  - `regression-{baseline,final}.json`
- 하네스(모두 로컬 dist 대상 · 게임 소스 무변경):
  - `scripts/chronoCacheEquivalence.mjs` — 동일 tick 픽셀·상태·콜 캡처(가상 rAF·가상 시계·시드·봇)
  - `scripts/compareChronoCacheEquiv.py` — 캡처 간 픽셀 diff(픽셀 수·비율·최대 Δ·bbox·히스토그램·위치)·상태 diff·콜 diff
  - `scripts/chronoCacheTraceProbe.mjs` — 모바일 4× CDP Trace(Paint/FireAnimationFrame/rAF)
  - `scripts/chronoCacheColdStart.mjs` — 첫 전투 화면 프레임(콜드 캐시 생성) 비용
  - `scripts/chronoCacheRegressionQa.mjs` — 4보스 진입·난이도·연습·BGM·재입장·캐시 수·기록·오류·DB 회귀
  - `scripts/commonPerfAudit.mjs` · `scripts/lib/commonPerfInstrument.mjs` — CMD-005 감사 P0 하네스 이식(동일 계측)
- 실행 예(공통 환경변수 `PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu`, node20):
  - `node scripts/chronoCacheEquivalence.mjs --dir dist --label final --out docs/data/chrono-cache-cmd006/equiv/final`
  - `python3 scripts/compareChronoCacheEquiv.py --base .../equiv/baseline --cand .../equiv/final --out .../compare-final.json`
  - `node scripts/commonPerfAudit.mjs --phase p0 --envs desktop,mobile,lowend --bosses chrono --runs 5 --dist dist --out docs/data/chrono-cache-cmd006/perf/final`
  - `node scripts/chronoCacheTraceProbe.mjs --dir dist --label final --runs 3 --out .../perf/trace-final.json`
  - `node scripts/chronoCacheColdStart.mjs --dir dist --label final --runs 5 --envs desktop,mobile --out .../perf/cold-final.json`
  - `node scripts/chronoCacheRegressionQa.mjs --dir dist --label final --out .../regression-final.json`

## 6. 패치노트 — GPT 승인 최종 문구 (Beta 6.3.3)

GPT 검수 응답(2026-12-25 06:13 KST)이 승인한 최종 5항. 실제 Android/iOS 실기기 미검증을 반영해 2번 문구가 초안에서 수정됐다.

- 버전: `Beta 6.3.3` · 태그: `성능` · 아이콘: `Sparkles` · 제목: **크로노 전투 배경 렌더링 최적화** · 날짜: `2026.12.25 HH:MM KST` (실제 릴리스 게시 시작 시각 KST · `#8259` 형식 `YYYY.MM.DD HH:MM KST` · 하이픈 금지)
1. 크로노 전투의 움직이지 않는 배경을 미리 그려 두고 재사용하도록 개선하여, 전투 중 캔버스 그리기 작업을 줄였습니다.
2. 저사양 및 모바일 환경에서의 프레임 안정성을 높이기 위해 크로노 전투의 렌더링 부담을 줄였습니다.
3. 기존 보스의 공격 패턴, 난이도, 판정 및 기록 저장 방식은 변경되지 않았습니다.
4. 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.
5. 크로노 배경의 외형과 시곗바늘 움직임은 기존과 동일합니다.

## 7. 판정·롤백

- **채택 상태**: GPT 기술 검수 **합격** · A안(하단 정적 캐시) 채택 확정(§8) → `CMD-20261225-007`에 따라 **Beta 6.3.3 라이브 배포 완료** · **GPT 배포 후 최종 검수 합격 `LIVE_VERIFIED / RELEASE_ACCEPTED / COMPLETED`**(Actions·34/34 원자료 확인, 추가 수정·재배포 불필요) — 릴리스 커밋 **`bd22a39`**(코드 `38f365a`) · `origin/main` `72310e8..bd22a39` fast-forward push · Actions **`51669655417` success**(build 06:25:05–06:25:35 · deploy 06:25:50–06:26:01 KST) · Pages `index-BskMHbVu.js` 394,478 B · Vercel `index-ed4maNxK.js` 269,957 B · 라이브 스모크 **34/34 체크 × Pages·Vercel**(`scripts/beta633LiveQa.mjs` → `docs/data/beta-633/live/result.json` · `live/vercel/result.json`, 스크린숏 각 14장). 상세 `docs/RELEASE_PREP_BETA_6_3_3_20261225.md`.
- **롤백 기준**: 직전 정상 라이브 **Beta 6.3.2** · 릴리스 코드 **`3523ce2`** · 문서 기준 `origin/main` **`72310e8`**. `git revert bd22a39 38f365a` 후 일반 push(force 금지)하면 Beta 6.3.2와 동일 상태로 돌아간다(별도 상태·DB·저장 데이터 변경 0).
- **미검증**: 사람 직접 플레이 체감·청취 · Android/iOS 실기기(가상 CPU 제한은 모바일 GPU 대체 아님 — 모바일 Paint 수치는 headless 소프트웨어 래스터 기준) · Firefox/WebKit · 물리 120/144Hz · 장시간(10분+) 생존.

## 8. GPT 검수 — CMD-20261225-006 (2026-12-25 06:13 KST · 스레드 https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854)

- **최종 판정: `TECH_QA_ACCEPTED / CANDIDATE_A_ADOPTED / RELEASE_AUTHORIZED_AFTER_FINAL_GATES`** — "CMD-20261225-006 기술 검수 합격이야. A안인 하단 정적 배경 캐시를 최종 채택하고 Beta 6.3.3 배포 후보로 확정할게."
- 검수 항목 합격: 정적·동적 레이어 분리 · 기존 렌더링 순서 보존 · 하단 캐시 구현 · 분침·초침 애니메이션 동등성 · 피격·화면 흔들림 동등성 · 캐시 메모리 제한 · 다른 3보스 비회귀 · 모바일 성능 개선 · 저사양 환경 성능 개선. `실기기 및 기타 브라우저: 미검증 유지`.
- 캐시 방식: **"피클의 A안 채택 판단에 동의"**. B안(하단+상단 합성)은 성능 수치만 보면 가장 우수하지만 기존 렌더링 순서 변경·시각적 차이로 목표에 부합하지 않고, C안(2장)은 픽셀 차이가 광범위·성능 이득도 A안보다 좋지 않음. Chromium 내부 래스터 원인 분석은 "타당한 가설"이지만 확정 규명은 아니므로 추정으로 기록, 더미 그라디언트 우회를 적용하지 않은 것도 적절.
- **배포 직전 확인 3종(모두 처리)**:
  - ① **화면 흔들림 여백 설명 정정** — 480×480 캐시에는 캔버스 밖 −14~494 영역 전체가 저장되지 않음(경계 밖은 잘림). `drawArena()`는 흔들림 변환 **이전**에 호출되므로 배경 자체가 흔들림에 포함되지 않는 계약을 문서에 명시, 136/136 픽셀 일치 증거 유지, 508×508 변경 불필요, 향후 아레나 전체 이동 변경 시 재검토. → §2-2 반영.
  - ② **캐시 실패 폴백 실동작 확인** — 실패 주입 4시나리오 7/7 통과(§4 · `fallback-qa.json`: getContext null/예외·createElement 예외 → `paintArena('full')` 복귀 · 흰 화면·오류 0 · 재시도 루프 없음).
  - ③ **메모리·성능 표현** — 921,600 B = 0.92MB = 0.88MiB 이론적 픽셀 저장량(총 메모리 아님), 56.8/38.9 FPS 등은 모바일 모사 측정값(실기기 보장 아님). → §3-1·§3-4 반영.
- **패치노트 문구 승인**: 최종 5항(§6 — 2번 문구 수정판). 시각은 실제 릴리스 게시 시작 시각 KST로 반영.
- **자율 배포 지시: `CMD-20261225-007 — Beta 6.3.3 최종 릴리스 및 라이브 검증`** — 승찬님 별도 승인 없이 배포 진행 가능(마스터 계획서 자율 배포 규칙) · 롤백 기준 Beta 6.3.2 `3523ce2` 및 배포 직전 정상 main · force push 금지 · 라이브 필수 검증 12항목(버전·패치노트 KST / 크로노 전투·배경 눈금·분침·초침·테두리 / 크로노 재입장 캐시 추가 생성 없음 / 모바일 가로 넘침·배경 잘림 없음 / 기존 3보스 / 패치노트 동적 로딩 / 설정·기록 / BGM 5트랙·미러 59.35초 / 콘솔·페이지 오류 0 / DB 쓰기 0 / Glitch 미포함) · 배포 후 기어 나이트 렌더링 최적화로 이어감(이번 배포에 섞지 않음).
