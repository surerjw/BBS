# 주사율 공정성 감사 — P0-A (CMD-20261222-002, 2026-12-22)

**결론: 코드 변경 0 · 기존 기록 수정 0 · 제안만.** 현재 5개 전투 루프(Mirror `MirrorBattle.tsx`, Chrono `BossBattle.tsx`, 기어 나이트 `GearKnightBattle.tsx`, 보이드 `VoidBattle.tsx`, Glitch `GlitchBattle.tsx`)는 모두 **rAF 콜백 1회 = 게임 프레임 정확히 1스텝**이며 타임스탬프·델타·상한이 없다. 따라서 게임 프레임 기준 기록(공격 450f·반격 270f·전환 54f·이동 2.6px/f, 기록 단위 '게임 프레임×16.667ms')은 Hz와 무관하게 공정하지만, **실시간 속도는 화면 Hz에 비례**해 120Hz에서 2.0배, 144Hz에서 2.4배 빨라진다.

## 1. 읽기 전용 코드 확인
- 공통 `src/lib/gameClock.ts`: `TICK_MS=1000/60`, `elapsedMs=Math.round(frames*TICK_MS)`.
- Mirror: `MirrorBattle.tsx` 루프 685(clock+=1), 693/697, 729 전환, 738 반격, 754 이동(보스 턴 2.6px/f·플레이어 턴 4.2px/f), 775 무적(90f), rAF 834. `createGameClock()`만 사용.
- Chrono: `BossBattle.tsx` 루프 849, `attackTimer -= 1` 873, 반격 카운터 983, rAF 1151/1154. `GearKnightBattle.tsx` 1014(1025/1036/1049/1181), `VoidBattle.tsx` 906(915/922/935/1079) 동일 구조.
- Glitch: `GlitchBattle.tsx` 루프 349, `clockRef.advance(live)` 354, `s.clock += 1` 357, 전환 374, 반격 380, 속도 393, 무적 408, rAF 432/434, visibility 277/289.
- 탭 숨김: `pauseIfPlaying`이 시계를 멈추고 오버레이 `paused`; visible 복귀만으로 자동 재개되지 않음(계속하기 버튼).

## 2. 가상 rAF 계측 (`scripts/refreshRateQa.mjs`)
Playwright `addInitScript`로 `requestAnimationFrame`을 가상 스케줄러 `window.__vt {hz, vt, pump(frames, stallMs)}`로 교체, 실제 로컬 브라우저+`dist/`에서 30/60/90/120/144Hz를 모사(물리 디스플레이 실측 아님).

| 항목 | 30Hz | 60Hz | 90Hz | 120Hz | 144Hz |
|---|---|---|---|---|---|
| 공격 창 450f 가상 실시간 | 15,000ms | 7,500ms | 5,000ms | **3,750ms (2.0배 속도)** | 3,125ms (2.4배) |
| 이동 px/가상초 | — | 156.0 | — | 312.0 (2.0배) | — |
| 공격 450f·반격 270f·전환 54f·이동 2.6px/f | 프레임 기준 불변 | 불변 | 불변 | 불변 | 불변 |
| 기록 단위 7,500ms(60Hz×450f) | 불변 | 불변 | 불변 | 불변 | 불변 |

- 300ms stall 후 다음 1스텝만 진행(몰아서 진행 없음), 탭 숨김→paused·120프레임 동결, visible 복귀만으로 자동 재개 없음, `계속하기` 후 10프레임 진행(일시정지 시간 기록 제외), 페이지 오류 0.
- Mirror 무한 정지 플레이: 60Hz·120Hz 모두 `total 2,197f · inPlay 2,035f · survivalMs=33,917` 동일(=inPlay×16.667, 기록 공정). 가상 실시간만 36.6s vs 18.3s(2배).
- 통과: Mirror **60/60**, Glitch **56/56**. 무적 90f 간격은 보통 1단계 정지 450f 내 연속 피격 미관측 → 코드 상수·기존 테스트 근거로 기재(상세 `docs/data/p0a-refresh-20261222-{mirror,glitch}/result.json`).
- **파생 위험(120Hz)**: 게임 프레임 2배 속도로 Glitch G1/G3 25f 점멸 2.4Hz→**4.8Hz(>3Hz, F-7 위반)**, 배경 파편 20f 3Hz→6Hz, 카드 테두리 0.76→1.53Hz. P1-B 원본 픽셀 실측(`docs/P1B_PERF_FLICKER_AUDIT_20261222.md`)에서 60Hz 2.5Hz(4~6Hz 점멸 픽셀 0) → 120Hz 모사 5.0Hz(4~6Hz 점멸 픽셀 79) 확인.

## 3. 제안 (구현 금지 — 승찬님 검토 필요)
- **A1 (권장·최소 변경): 전 보스 공통 고정 60 업데이트/s 상한.** rAF 콜백에서 `Δt` 누적, 16.667ms마다 최대 1게임 스텝; backlog clamp로 몰아서/건너뛰기 금지. 60/90/120/144Hz → 실시간 60 updates/s(현재 60Hz와 동일), 30Hz는 현재처럼 0.5배 느림 유지. 기록 단위·프레임 로직 무변경, Glitch 점멸 4.8→2.4Hz 복귀. 영향: 전 보스 5루프 + 공통 `gameClock` 1곳, 기존 테스트 대부분 프레임 기반이라 유지, 가상 rAF QA로 30/60/90/120/144 회귀 검증 필요.
- **B (대안·큰 변경): 60Hz 시뮬레이션 + 렌더 보간 분리.** 120Hz에서 부드러운 렌더 가능하나 전투 렌더러 5곳·이펙트·예고 표시 전면 수정, 보간 중 피격 표시 불일치 위험 큼. 즉시 채택 비권장.
- 테스트 계획: 주사율별 실시간 배율(120Hz에서 60Hz와 동일 실시간), stall·hidden·paused 복귀, 기록·무적·점멸 주파수, 5개 보스 smoke.
- 사람 120Hz 실기기 실측·실플레이 체감은 미검증 유지.
