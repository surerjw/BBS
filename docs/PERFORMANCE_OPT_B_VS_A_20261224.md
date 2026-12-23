# Beta 6.2.2 선택 보스 사전 로딩 후보 B — 후보 A 비교·오디오 계측·BossPortrait 분석 (CMD-20261224-004, 로컬)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 지시: GPT **`CMD-20261224-004`** (후보 A `89b023e` 보존 · 후보 B 로컬 격리 실험 · A/B 비교 · 오디오 계측 · BossPortrait 분석만)
- 기준: `origin/main` **`e1e5748`** (`Beta 6.2.2` 라이브) → 후보 A `f510f95` + `f1c445b` + `89b023e`
- 작업 위치: 격리 worktree `/workspace/BBS_perf_opt_622_b` · 브랜치 **`tmp/performance-optimization-622-b`** (`89b023e`에서 분기)
- 상태: **로컬 후보만 — `origin/main` 머지·푸시·라이브 배포 0.** 실제 반영은 GPT 재검수와 승찬님 승인 이후. 최종 채택 시 권장 버전 `Beta 6.2.3`.
- 변경하지 않은 것: 공격 판정·밸런스·게임 수치·탄환/이펙트·60Hz 페이서·Web Locks·BGM/SFX·`src/game/sound.ts`·`public/audio/*`(승인된 `mirror.mp3` 재압축 0)·DB/Vercel env·Glitch/Root·후보 A worktree. `manualChunks` 0. `BossPortrait` 실제 리팩터링 0(분석만).

## 1. 변경 파일 (후보 A `89b023e` 대비)

| 파일 | 내용 |
| --- | --- |
| `src/App.tsx` | 선택 보스 1종 사전 로딩(유휴+200ms 디바운스), 보스별 로딩 Promise 캐시(사전 로딩·실제 진입 공유), 실패 시 후보 A 복구 경로 유지 |
| `src/components/TitleScreen.tsx` | `onBossSelect?: (boss: BossId) => void` prop + 선택 보스 변화 알림 `useEffect` 1개 (게임 동작 영향 0) |
| `scripts/perfOpt622bCompare.mjs` | 후보 A/B 비교 계측(8 시나리오 × 환경 2종 × 5회, 회차별 저장·`--resume`) |
| `scripts/perfOpt622bAudioProbe.mjs` | P2 오디오 최초 로딩 병목 계측(`single` / `rapidAudio` / `reenterLoading`) |
| `scripts/perfOpt622bValidationQa.mjs` | P0 사전 로딩 안전장치 Playwright 검증 27항목 |
| `scripts/perfOpt622bChunkAnalysis.mjs` | source-map 귀속 + esbuild 정적 import graph로 BossPortrait/mirrorBattleFlow 용량·절감 추정 |
| `docs/PERFORMANCE_OPT_B_VS_A_20261224.md` | 이 문서 |
| `docs/GPT_TO_PICKLE.md` | GPT 보고·검수 기록 |
| `docs/data/perf-opt-622-b/**` | 계측 원본 `compare/`·`audio/`·`analysis/`, 검증 `validation/result.json`+스크린숏, 정적 검증 `logs/` |

`src` 변경은 위 2파일뿐(`git diff 89b023e -- src`: +105/-18). 게임 엔진·판정·수치·음원 0줄. `src/game/sound.ts`·`public/audio/*`는 Beta 6.2.2(`e1e5748`) 대비 변경 0.

## 2. 후보 B 구현 요약 (`src/App.tsx`)

1. **보스별 로딩 Promise 캐시** — `battleLoadRef: Record<BossId, Promise<{default: BattleComponent}>>`. `startBattleLoad(boss)`가 `BATTLE_LOADERS[boss]()`(기존 리터럴 동적 import 4종 그대로)을 한 번만 실행하고 Promise를 저장한다. 실패하면 캐시에서 지우고 `extractChunkUrl`로 기저 URL을 찾아 `chunkFallbackRef[boss] = { baseUrl, nonce: 0 }`에 기록한다(후보 A 로직 유지).
2. **타이틀 조작 가능 뒤 선택 보스 1종 사전 로딩** — `TitleScreen`이 `onBossSelect(selectedBoss)`로 현재 선택 보스를 알려 주고(초기값 `initialBoss`), App은 `screen === 'title'`일 때만:
   - 첫 타이틀 진입: `requestIdleCallback(..., { timeout: 600 })`로 조작 가능(첫 페인트) 뒤 유휴 시점을 예약 → **200ms 디바운스** 타이머 → `startBattleLoad(titleBoss)`.
   - 보스 변경: `titleBoss`가 바뀌면 이전 예약/타이머를 정리(cleanup)하고 **200ms 디바운스** 뒤 현재 선택 보스만 `startBattleLoad`.
   - 이미 로드됐거나(`battleLoadRef`) 사전 로딩이 한 번 실패한 보스(`preloadFailedRef`)는 다시 예약하지 않는다. 전투 화면으로 가면 cleanup이 타이머/유휴 콜백을 취소한다.
   - 사전 로딩은 **모듈 import만** 한다. 전투 컴포넌트를 마운트하지 않으므로 캔버스·`전투 시작`·공격·기록·DB·BGM 전환은 일어나지 않는다(§5 검증).
3. **동일 Promise 재사용(중복 다운로드 0)** — 실제 진입 시 `lazy()` 로더는 `startBattleLoad(activeBoss)`가 돌려준 **같은 Promise**를 쓴다. 사전 로딩이 진행 중이면 그 Promise를 기다리고, 끝났으면 즉시 resolve된다. 네트워크 요청은 1회뿐(§3·§5 실측).
4. **실패 시 후보 A 복구 절차 유지** —
   - 사전 로딩 실패는 타이틀에 아무 UI도 띄우지 않고 게임 진행을 막지 않는다(콘솔에 브라우저 리소스 오류 1건만 남음, 페이지 오류 0).
   - 이후 실제 진입: 실패한 보스는 `chunkFallbackRef`가 있으므로 후보 A와 같은 **캐시 회피 쿼리 `?retry=N`** 동적 import를 바로 사용한다. 첫 abort가 사전 로딩에서 났다면 사용자가 보는 에러 화면 없이 진입이 자동 복구되고(§4 abort), 404라면 에러 화면 → `다시 시도`/`타이틀로 돌아가기`/`페이지 새로고침` → 2회 이상 실패 시 새로고침 안내가 후보 A 그대로 동작한다.
   - 재시도(`?retry=N`)로 성공한 모듈은 Promise를 캐시에 남겨, 같은 보스 재입장에서 `?retry` URL을 다시 받지 않는다(후보 A의 작은 재요청 여지도 제거).
5. **유지된 것** — `screenRef` 이중 시작 방지, 로딩 화면(`role=status`, 취소 시 타이틀 복귀·선택 유지), 에러 바운더리(`role=alert`), BGM 전환 정책(`screen`별 `useEffect` 그대로), `?playtest=…` 직접 진입, 보스별 청크 격리.

### 빌드 산출 (env 없는 `vite build`, 후보 B)

| 파일 | raw | Vite gzip | 비고 |
| --- | ---: | ---: | --- |
| `index-CcQXxFZK.js` | 377,604 B | 117.44 kB | 초기 JS. SHA-256 `bdc51dd28cd024aec9f730d04d1bb2f5a6e20e1c4388cf7824f4aa0b6f939fd3` |
| `index-kwkn_4ya.css` | 37,947 B | 6.93 kB | 후보 A와 동일 |
| `BossBattle-CqQaL91h.js` | 35,141 B | 11.76 kB | 크로노 |
| `GearKnightBattle-Ns_vozTq.js` | 32,777 B | 11.22 kB | 기어 나이트 |
| `VoidBattle-CcSzrXGL.js` | 30,400 B | 10.66 kB | 보이드 |
| `MirrorBattle-D94-omeh.js` | 25,694 B | 8.99 kB | 미러 |
| `RotateNotice-B2EzeN4R.js` | 12,856 B | 5.52 kB | 공유 |
| `gearKnightCurve-CaP2730I.js` | 4,480 B | 1.18 kB | 크로노·기어 나이트 공유 |
| `achievementTrackers-Cd48iBQc.js` | 1,194 B | 0.54 kB | 3보스 공유 |

후보 A `index-BaIvZXS2.js` 376,629 B(gzip 117.09 kB) 대비 **+975 B(+0.26%) raw / +0.35 kB gzip** — 사전 로딩 로직·prop 추가분. Beta 6.2.2 Before(`index-DtPNZUPs.js` 511,101 B / Vite gzip 150.70 kB) 대비 raw **-26.1%**, gzip **-22.0%**(Resource Timing transferSize 실측 150,998 → 117,741 B, -22.0%).

## 3. P1 — 후보 A vs 후보 B 비교 계측

### 방법
- 빌드: `VITE_SUPABASE_*` 없는 `vite build`(Supabase 미연결 → 운영 DB 요청 경로 없음). 후보 A는 `/workspace/BBS_perf_opt_622/dist`(SHA-256 `297958a2…`, `index-BaIvZXS2.js`), B는 `/workspace/BBS_perf_opt_622_b/dist`.
- 서빙: 스크립트 내 로컬 정적 서버 `/BBS/` — 텍스트 gzip, `assets/*` `max-age=600`, `index.html` `no-cache`(이전 CMD와 동일).
- 환경 2종 × 후보 2종 × **각 5회**: `desktop`(1280×800, 제한 없음) / `mobile-4x-fast3g`(390×844 isMobile, CDP CPU 4×, 1.6 Mbps / 750 kbps / RTT 150 ms — Fast 3G 계열 모사). 매 시나리오 새 BrowserContext(빈 캐시).
- 페이지 내부 계측(`scripts/perfOpt622bCompare.mjs`): 클릭 캡처 리스너·rAF 스캔으로 `보스전 도전` 클릭 시각, `전투 시작` 버튼 표시(=전투 인트로 마운트) 시각, 그 버튼이 사라지고 캔버스가 남은 순간(=전투 진행)을 기록. Resource Timing으로 청크 시작 시각·바이트, 요청 이벤트로 네트워크 요청 목록, CDP `Network.emulateNetworkConditions`/`setCPUThrottlingRate`.
  - `entryMs` = `보스전 도전` 클릭 → `전투 시작` 버튼 표시(인트로).
  - `totalToControlMs` = 내비게이션 시작(performance.now() 0) → `전투 시작` 클릭 후 전투 진행 화면(버튼 소멸).
  - `selectionToControlMs` = 보스 카드 선택 클릭 직후 → 전투 진행 화면.
- 시나리오 8종: `immediate`(접속 직후 즉시 기본 크로노 진입) / `delay500`·`delay1000`·`delay2000`(타이틀에서 1.5초 기다려 기본 크로노 사전 로딩을 끝낸 뒤 미러 선택 → 0.5·1·2초 뒤 진입; `delay2000`은 전투 10초 rAF 프레임 계측 포함) / `rapidSwitch`(미러→보이드→기어 나이트→미러 빠른 연속 변경 → 0.9초 뒤 진입) / `reentry`(미러 진입·전투 시작 → 타이틀 → 같은 미러 재입장) / `unstableAbort`(첫 MirrorBattle 요청 1회 abort) / `stale404`(MirrorBattle 404 → 에러 → 타이틀 복귀 → 2회째 → 새로고침 후 복귀).
- 원본: `docs/data/perf-opt-622-b/compare/{a,b}-{desktop,mobile-4x-fast3g}.json` (전 4파일 × 5회 모두 오류 없음).

### 결과 표 (모두 5회 중앙값, 괄호는 최악/최대)

| 항목 | A desktop | B desktop | A mobile | B mobile |
| --- | ---: | ---: | ---: | ---: |
| 초기 JS raw (타이틀 조작 가능 시점) | 376,629 | 377,604 | 376,629 | 377,604 |
| 초기 JS gzip 전송 | 117,393 | 117,741 | 117,393 | 117,741 |
| 타이틀 텍스트 표시 | 49 | 61 | 1,096 | 1,104 |
| **타이틀 조작 가능** ms (max) | **49** (121) | **61** (102) | **1,096** (1,423) | **1,105** (1,356) |
| immediate entry ms (max) | 34 (38) | 39 (44) | 431 (466) | 438 (456) |
| immediate totalToControl ms (max) | 228 (403) | 233 (328) | 2,475 (3,029) | 2,461 (2,743) |
| immediate: 클릭 전 사전 로딩 청크 | 0 | 0 | 0 | 0 |
| delay500 entry ms (min~max) | 27 (18~28) | 19 (12~26) | **377** (371~383) | **80** (62~90) |
| delay500 selectionToControl ms | 597 | 618 | 1,461 | **794** |
| delay1000 entry ms (min~max) | 27 (16~28) | 17 (11~25) | **383** (372~388) | **62** (55~99) |
| delay1000 selectionToControl ms | 1,119 | 1,124 | 1,977 | **1,254** |
| delay2000 entry ms (min~max) | 17 (13~26) | 16 (13~19) | **377** (374~387) | **76** (54~86) |
| delay2000 selectionToControl ms | 2,104 | 2,112 | 2,979 | **2,272** |
| delay2000 totalToControl ms (max) | 3,838 (3,887) | 3,850 (3,887) | 6,328 (6,550) | **5,608** (5,744) |
| delay 시리즈: 사전 로딩 청크 med / 진입 시 청크 med | 0 / 1 | **1 / 0** | 0 / 1 | **1 / 0** |
| rapid: 선택 간격 ms (max) | 53 (55) | 59 (62) | 109 (152) | 124 (127) |
| rapid: 빠른 변경 중 요청된 보스 청크 | 없음 | **MirrorBattle 1** | 없음 | **MirrorBattle 1** |
| rapid: 불필요 보스 청크(void/gearknight 등) | 0 | **0** | 0 | **0** |
| rapid: 최종 MirrorBattle 요청 수 | 1 | 1 | 1 | 1 |
| rapid entry ms (max) | 25 (26) | 15 (26) | 376 (392) | **58** (68) |
| rapid totalToControl ms | 2,835 | 2,833 | 5,054 | **4,328** |
| reentry entry ms (max) | 12 (12) | 12 (12) | 32 (33) | **25** (31) |
| reentry 신규 JS 요청 / 보스 청크 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| FPS 평균 (최소) | 60.1 | 60.1 | 59.3 (58.9) | 59.0 (58.9) |
| FPS p95 / p99 med (max) | 16.7 / 16.8 (16.8) | 16.7 / 16.8 (16.8) | 16.8 / 16.8 (16.8) | 16.8 / 16.8 (16.8) |
| FPS max med (최악) | 16.8 (16.8) | 16.8 (16.8) | 133.4 (166.6) | 116.7 (166.6) |
| FPS >25ms / >50ms med | 0 / 0 | 0 / 0 | 2 / 1 | 2 / 2 |
| FPS 첫 3초 max med | 16.8 | 16.8 | 16.8 | 16.8 |
| 콘솔 오류(정상 시나리오) / 페이지 오류 / DB 요청 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| 콜드 로딩 MP3 요청 | 0 | 0 | 0 | 0 |

- `delay500/1000/2000`의 실제 `선택→도전 클릭` 간격은 두 후보 모두 약 537·1,039·2,037 ms(데스크톱), 552·1,059·2,053 ms(모바일)로 동일하게 측정됐다.
- B의 사전 로딩은 **모든 회차(5/5)에서 클릭 전에 완료**됐다(진입 시 MirrorBattle 청크 요청 0). 선택 전 기본 선택 보스인 크로노는 1회 사전 로딩됐다(B만). 그 크로노 청크(35.1 kB raw)를 제외하면 선택 이후 다른 보스 청크 요청은 0건이다.
- `immediate`는 rIC+200ms 예약 전에 클릭이 들어가 사전 로딩이 시작되지 않은 채 진입했고(클릭 전 청크 0), 요청·시간 모두 A와 동일했다(모바일 totalToControl 2,461 vs 2,475 ms).

### 불안정 네트워크 시나리오 상세

| 항목 | A desktop | B desktop | A mobile | B mobile |
| --- | --- | --- | --- | --- |
| **abort**(첫 MirrorBattle 요청 1회 abort) | | | | |
| 클릭 전 시도 횟수 | 0 | **1** (사전 로딩이 소비) | 0 | **1** |
| 진입 시 에러 화면 표시 | 5/5 | **0/5** | 5/5 | **0/5** |
| 수동 `다시 시도` | 5/5 | **0/5** | 5/5 | **0/5** |
| 총 시도 횟수 | 2 | 2 | 2 | 2 |
| 복구 후 entry ms (max) | 378 (385) | **27 (28)** | 778 (791) | **369** (383) |
| 콘솔 오류 / 페이지 오류 | 3 / 0 | 1 / 0 | 3 / 0 | 1 / 0 |
| **stale404**(삭제된 청크 404) | | | | |
| 클릭 전 시도 횟수(사전 로딩 404) | 0 | 1 | 0 | 1 |
| 첫 에러 화면까지 시도 횟수 | 1 | 2 (사전 404 + `?retry=1` 404) | 1 | 2 |
| 2회째 에러까지 시도 횟수 | 2 | 3 | 2 | 3 |
| 첫 에러 화면 문구/버튼 (다시 시도·타이틀로 돌아가기·페이지 새로고침) | 통과 | 통과 | 통과 | 통과 |
| 타이틀 복귀 시 보스·난이도 유지 | true | true | true | true |
| 2회째 새로고침 안내 | true | true | true | true |
| 새로고침 후 정상 진입 | true | true | true | true |
| 페이지 오류 | 0 | 0 | 0 | 0 |

- abort: B는 사전 로딩이 첫 abort를 **타이틀에서 조용히** 받고, 진입 시 `?retry=1`로 자동 복구해 에러 화면 없이 들어간다(A는 진입 시 에러 화면 → 수동 다시 시도). 페이지 오류(처리되지 않은 Promise 거부)는 두 후보 모두 0. 실패 모사 테스트의 콘솔 오류는 의도된 브라우저 리소스 오류 기록이다.
- stale404: B는 사전 로딩 404에서 조용히 실패하고, 실제 진입도 `?retry=1` 404로 에러 화면을 띄운 뒤, 타이틀 복귀·선택 유지·2회째 새로고침 안내·새로고침 후 복귀까지 후보 A와 동일하게 동작한다. 시도 횟수만 사전 로딩 1회 + 새로고침 후 사전 로딩 성공 1회가 더해진다.
- 정상 6시나리오(immediate·delay3·rapid·reentry) 콘솔 오류 0·페이지 오류 0·DB 요청 0(전 후보·전 환경·전 회차).

### 최초 타이틀 JS vs 타이틀 체류 중 사전 로딩 포함 총 JS (GPT 검수 지침 반영)

- **초기 JS 감소(-22.0% gzip)는 "최초 타이틀이 조작 가능해질 때까지" 전송되는 JS 기준**이다. 후보 B는 타이틀에 머무는 동안 현재 선택 보스(기본 크로노) 1종을 사전 로딩하므로, 오래 머무는 경우의 총 JS는 그만큼 더 늘어난다(그래도 Beta 6.2.2보다는 낮다).
- 실측(데스크톱 1280×800, 로컬 정적 서버 gzip, Resource Timing transferSize/decodedBodySize):

| 구분 | Beta 6.2.2 (이전 CMD 실측) | 후보 A | 후보 B |
| --- | ---: | ---: | ---: |
| 타이틀 조작 가능까지 전송 JS (raw / gzip 전송) | 511,101 B / 150,998 B | 376,629 B / 117,393 B (-26.3% / -22.3%) | **377,604 B / 117,741 B (-26.1% / -22.0%)** |
| 타이틀에서 1.5초 체류(기본 선택 크로노 사전 로딩 완료 포함) 총 JS | 511,101 B / 150,998 B | 376,629 B / 117,393 B (-26.3% / -22.3%) | **431,275 B / 137,942 B (-15.6% / -8.6% vs Beta 6.2.2)** |
| └ 사전 로딩으로 추가된 JS (B) | — | 0 | +53,671 B raw / +20,201 B gzip (`BossBattle` 35,141 B·`RotateNotice` 12,856·`gearKnightCurve` 4,480·`achievementTrackers` 1,194) |
| 다른 보스(미러)까지 선택 후 진입까지 기다린 경우 총 JS (raw) | 511,101 B | 402,323 B | **456,969 B** (431,275 + `MirrorBattle` 25,694) |

- 즉 22% 감소는 모든 체류 시나리오에 그대로 적용되지 않는다: 기본 선택 크로노만 보고 나가는 경우 -15.6% raw/-8.6% gzip, 미러로 바꿔 기다리는 경우 -10.6% raw(Beta 6.2.2 대비)이며, 그 대신 선택 후 진입 대기가 모바일 -79~-84% 줄어든다(§3 표). 사전 로딩은 최대 현재 선택 보스 1종(기본 크로노 + 이후 바꾼 보스)까지로 제한되고 4보스 전체를 받지 않는다.

### 판정 (GPT 지침 기준)

| 지침 목표 | 결과 |
| --- | --- |
| 초기 타이틀 JS 감소 효과 유지 | **충족** — raw -26.1%·gzip -22.0% (Beta 6.2.2 대비), A와 +0.26% 차이 |
| 타이틀 표시 시점이 A보다 유의미하게 늦지 않음 | **충족** — 조작 가능 A 49/1,096 ms → B 61/1,105 ms(중앙값 +9~12 ms, 최악은 B가 더 낮음 102/1,356 vs 121/1,423). 유의미한 악화 아님 |
| 선택 후 1~2초 경과 시 최초 전투 진입이 A보다 개선 | **충족(모바일 뚜렷)** — entry 377~383 → 62~80 ms(-79~-84%), 선택→전투 조작 가능 -667~-723 ms, 접속→전투 조작 가능 -656~-792 ms. 0.5초에서도 5/5 사전 로딩 완료. 데스크톱은 청크가 20 ms 내라 차이 작음(17~27 → 16~19 ms) |
| 미리 로딩된 경우 Beta 6.2.2 진입 성능에 근접 | **사실상 충족** — B의 사전 로딩 진입 62~80 ms(모바일)는 A의 캐시 재입장 25~32 ms와 같은 수준대이고, 커버해야 할 청크 대기(약 300 ms+)가 사라짐. Beta 6.2.2의 같은 조건 수치는 이전 계측 스크립트가 달라 직접 수치 비교는 참고치(우측 한계 참조) |
| 전투 FPS·판정·기록·음원 동작 불변 | **충족** — 판정·수치 `src` 변경 0, FPS desktop 60.1 동일, mobile p95/p99 16.8 동일·첫 3초 max 16.8 동일, >50 ms 중앙값 2 vs 1(회차 범위 1~2, 최악 outlier 166.6 ms 양쪽 동일 — 노이즈 범위). 일시정지·기록·음원 코드 변경 0, `npm test`·`frame-pacer`·Playwright 통과 |
| 사전 로딩만으로 기록 저장·DB 요청 0 | **충족** — 전 시나리오 DB 요청 0, 사전 로딩만 한 타이틀에서 전투 UI·전투 `전투 시작`·추가 캔버스 0, AudioContext `none`, BGM `title` 유지, MP3 요청 0(§5) |
| 불필요 보스 청크 요청 감소 | **충족** — 선택 이후 다른 보스 청크 0, 연속 변경 시 최종 보스 1회만(중간 0·중복 0). 기본 선택 크로노 1종은 선택 전에 1회 내려받음(설계상 현재 선택 보스) |

**종합**: 선택 후 0.5~2초 뒤 진입에서 모바일 체감 개선이 확실하고(전투 조작 가능까지 약 0.66~0.79 s 단축), 초기 JS 감소 유지·타이틀 시간 회귀 없음·전투 FPS 불변·사전 로딩 단독 부작용 0·실패 복구 유지가 모두 확인됐다. **후보 B를 `Beta 6.2.3` 채택 후보로 권장**한다. 데스크톱 이득은 작고, 선택 전 기본 보스 사전 로딩 1종({35.1 kB raw / 11.8 kB gzip + 공유)이 추가로 발생하는 점은 비용으로 남는다.

## 4. P2 — 오디오 최초 로딩 병목 계측 (코드 변경 0)

- 대상: 후보 B dist. `src/game/sound.ts`·`public/audio/*`는 Beta 6.2.2(`e1e5748`) 대비 0줄 변경(후보 A/B도 동일) — 아래는 현행 오디오 엔진의 특성이다.
- 계측: Resource Timing(`.mp3`), `BaseAudioContext.prototype.decodeAudioData` 래핑, `BaseAudioContext.prototype.createBufferSource`→`start` 래핑(BGM 시작 = 버퍼 길이 5초 초과 `start` 호출; 길이로 트랙 식별: title/chrono/gearknight 87.0 s, void 89.208 s, mirror 59.35 s). 원본 `docs/data/perf-opt-622-b/audio/`.
- 환경: `mobile-4x-fast3g` 5회(+ desktop 참고 5회).

### 4-1. 정상 흐름: 미러 선택 → 1초 → 도전 → 전투 시작 (`single`, mobile 5회)

| 항목 | 중앙값 (min~max) |
| --- | --- |
| 전투 시작 클릭 → 실제 미러 BGM 시작 | **9,669 ms** (9,583~9,744) |
| 도전 클릭 → 미러 BGM 시작 | 9,863 ms (9,840~9,911) |
| title.mp3 다운로드 (첫 제스처: 보스 변경 클릭 시 시작) | 11,925 ms (11,920~11,926), 1,393,101 B |
| mirror.mp3 다운로드 (도전 클릭 시 시작) | **9,657 ms** (9,657~9,658), 950,482 B |
| title ↔ mirror 동시 다운로드 겹침 | **9,658 ms** (9,657~9,658) — 두 곡이 1.6 Mbps 회선을 나눠 씀 |
| mirror.mp3 디코드 | 179 ms (155~219) |
| title.mp3 디코드(토큰이 이미 바뀐 늦은 디코드) | 247 ms (229~295) |
| BGM 로딩 중(전투 시작~BGM 시작, 약 9.5초) rAF 프레임 | 60.1 fps · p95 16.7 · max 16.8 ms · >25 ms **0회** |
| BGM 재생 시작 후 4초 rAF 프레임 | 58.0 fps · p95 16.7 · max 100 ms(83~133) · >50 ms 2회(1~2) |
| 콘솔/페이지 오류 · DB 요청 | 0 / 0 / 0 |

- **병목은 BGM 다운로드**다. 모바일 모사(Fast 3G)에서 미러 BGM은 전투 시작 후 약 **9.7초** 뒤에야 실제로 재생된다. 미러 선택 클릭(첫 제스처)이 타이틀 BGM(`title.mp3` 1.39 MB)을 먼저 받기 시작해 도전 클릭 시점에도 진행 중이고, `mirror.mp3`가 시작되면서 두 곡이 회선을 나눠 미러 단독(약 950 kB / 200 kB/s ≈ 4.8초+ RTT)보다 약 2배로 늘어났다.
- **BGM 로딩 중 조작·전투 루프는 정상** — 약 9.5초 로딩 구간 내내 60.1 fps·max 16.8 ms(>25 ms 0회). 디코드도 비동기로 처리되어 루프를 막지 않았다.
- 다만 미러 BGM이 시작된 뒤(약 0.6~1.0초 뒤) **이미 토큰이 바뀐 `title.mp3`가 뒤늦게 디코드(247 ms)**되고, 재생 시작 후 4초 구간의 100 ms 안팎 프레임 튐 2회(>50 ms)가 이 구간에 몰려 있다(디코드 경합 추정 — 인과는 추가 계측 필요).
- desktop 참고: title/mirror 다운로드 6/5 ms, mirror 디코드 87 ms, **전투 시작 클릭 → 미러 BGM 시작 51 ms**(42~53), 겹침 0. desktop에서는 타이틀 BGM(87 s)이 먼저 시작된 뒤 미러 선택 1초 대기 중 미러 진입 시 미러 BGM으로 정상 전환된다.

### 4-2. 빠른 전환: 미러 인트로 → 타이틀 → 보이드 진입 (`rapidAudio`, mobile 5회)

| 항목 | 결과 |
| --- | --- |
| 3곡 겹침 | title↔mirror 13.4 s · title↔void 12.5 s · mirror↔void 11.1 s (5회 모두, 보이드 진입 시점에 title·mirror 둘 다 다운로드 중) |
| void.mp3(2,148,765 B) 다운로드 | 약 18.9 s |
| 전투 시작 클릭 → 실제 void BGM 시작 | **18,987 ms** (18,851~19,207) |
| void BGM 재생 | 5/5 |
| 미러 BGM 재생 | 0/5 (중간에 떠나 토큰 무효) |
| 늦게 끝난 이전 곡 디코드 | mirror 183~196 ms, title 251~297 ms — 재생되지 않지만 끝까지 받고 디코드됨 |
| 콘솔/페이지 오류 · DB 요청 | 0 / 0 / 0 |

- 보스 두 번 전환(미러→보이드)으로 이전 곡과 신규 곡이 **3곡 동시 다운로드**가 되어 2.15 MB `void.mp3`가 약 19초 걸리고, 보이드 BGM도 전투 시작 후 약 **19초** 뒤에야 재생된다. 이전 곡들의 다운로드·디코드는 취소되지 않고 끝까지 진행된다(음원 버퍼는 마지막 곡만 보관하지만 다운로드·디코드 CPU/대역폭은 소모).

### 4-3. 같은 곡 로딩 중 빠른 재입장: 미러 인트로 → 타이틀 → 즉시 미러 재입장 (`reenterLoading`, mobile 5회)

| 항목 | 결과 |
| --- | --- |
| 재입장 후 미러 BGM 실제 시작 | **0/5 (40초 대기까지 `AudioBufferSourceNode.start` 0회)** |
| `__clockTowerAudio.bgm()` 값 | `'mirror'` (원하는 곡은 미러로 바뀌었지만 소리 없음) |
| mirror.mp3 | 다운로드 완료(약 9.66 s)·디코드 169~187 ms까지 수행, 재생 시작만 안 됨 |
| 페이지/콘솔 오류 · DB 요청 | 0 / 0 / 0 |

- **현행 오디오 엔진의 기존 문제(이번 CMD에서 변경 금지)**: `sound.ts`의 `loadBgm`은 그 곡이 이미 `bgmLoading`에 있으면 `return`하고(진행 중 로딩에 재결합하지 않음), 원래 로딩이 끝났을 때 토큰이 이미 바뀌어 있으면 재생을 건너뛴다. 그래서 느린 회선에서 미러 로딩 중 타이틀을 거쳐 곧바로 미러로 돌아오면 **원하는 곡이 미러로 지정됐는데도 소리가 영영 재생되지 않는다.** 같은 원리로 로딩 중 타이틀로 돌아가면 title BGM도 늦게 재생되지 않는다(§4-2에서 title 재생 0/5).
- 이번 후보 B 채택과는 별개 사안(사전 로딩은 JS만 하므로 무관). 오디오 엔진 수정은 승인 음원·오디오 엔진 변경 금지 지침에 따라 하지 않았고, 별도 승인 작업으로 다룰 것을 제안한다(P2 발견: `bgmLoading` 진행 중 Promise 재사용 + 토큰 최신화 시 재생 연결, 이전 곡 fetch `AbortController` 등).

## 5. P0 Playwright 검증 (`scripts/perfOpt622bValidationQa.mjs` → `docs/data/perf-opt-622-b/validation/result.json`)

**27/27 통과.** 정상 검증 테스트 콘솔 오류 0·페이지 오류 0·DB 요청 0(실패 모사 테스트 `preload-abort` 1건·`stale-404` 7건의 콘솔 오류만 의도된 것). 페이지 오류는 전 테스트 0.

| 검증 | 결과 요약 |
| --- | --- |
| `cold-no-boss-chunk-at-interactive` | 타이틀 조작 가능 시점 요청 JS는 `index-*.js` 1개뿐(보스 청크 0) |
| `preload-after-interactive` | 조작 가능 표시 후 **255 ms 뒤** 크로노 청크 1회(BossBattle 시작). 조작 가능 전 보스 청크 started 0 |
| `preload-no-battle-mount` | 사전 로딩 전후 캔버스 1(타이틀 초상 그대로)·h1 수 동일, `전투 시작` 버튼 0, `role=status` 0 |
| `preload-no-audio-or-mp3-before-gesture` | `__clockTowerAudio.state()` `none`, `bgm()` `title`, MP3 요청 0 |
| `entry-reuses-preload-promise-chrono` | 사전 로딩 1회 → 진입 후에도 BossBattle 요청 1회(중복 0), entry 132 ms |
| `select-mirror-preloads-only-mirror` | 크로노 1(기본) + 미러 1만, 보이드·기어 나이트 0, 진입 전 전투 UI 없음 |
| `entry-does-not-refetch-preloaded-chunk` | 진입 후 MirrorBattle 요청·리소스 각 1회 |
| `select-preload-battle-works-and-clean` | 전투 시작 → 정상 진행, 오류 0 |
| `boss-select-preload-isolation-{chrono,gearknight,void,mirror}` | 4보스 각각: 기본 크로노 1 + 선택 보스 1, 나머지 2보스 0, 진입 후에도 선택 보스 청크 1회 유지 |
| `rapid-switch-debounce-only-final-boss` | 미러→보이드→기어 나이트→미러(간격 57·44·60 ms): MirrorBattle 1회만, VoidBattle·GearKnightBattle 0 |
| `rapid-switch-entry-uses-preloaded` | 진입 후에도 MirrorBattle 1회 |
| `immediate-entry-no-duplicate-request` | 사전 로딩 전 즉시 진입: BossBattle 1회, 600 ms 뒤에도 추가 없음 |
| `double-click-single-start` | 같은 틱 2회 클릭: MirrorBattle 1회, 전투 인트로 1개, 버튼 1개, 오류 화면 0 |
| `preload-failure-silent-on-title` | 첫 abort를 사전 로딩이 받음(시도 1): 타이틀에 alert/로딩 없음, 페이지 오류 0 |
| `preload-failure-entry-auto-recovers-with-retry-query` | 진입 시 `MirrorBattle-…js?retry=1`로 자동 재요청(총 2회) → 에러 화면 없이 진입, 페이지 오류 0 |
| `stale-404-preload-fails-silently` | 404 사전 로딩: 타이틀에 alert 없음(시도 1) |
| `stale-404-shows-error-screen-not-white` | 진입 `?retry=1` 404(시도 2) → `role=alert` 에러 화면(흰 화면 0) + 다시 시도·타이틀로 돌아가기·페이지 새로고침 |
| `error-title-return-preserves-boss-and-difficulty` | 타이틀 복귀 시 미러·어려움 선택 유지 |
| `second-failure-shows-reload-guidance` | 2회째 실패 시 "여러 번 실패했다면 … 페이지를 새로고침" + 새로고침 버튼 |
| `page-reload-recovers-from-stale-chunk` | 새로고침 후 미러 사전 로딩 성공(시도 4) → 진입 추가 요청 0, 정상 인트로 |
| `playtest-direct-launch-?playtest=8` / `?playtest=mirror-rampage` | 직접 진입: 해당 보스 청크만 1회, 캔버스 1, 오류 0 |
| `mobile-preload-selected-boss-only` | 모바일 뷰포트: 조작 가능 시점 0 → 1.8초 뒤 크로노 1회만 |

스크린숏: `docs/data/perf-opt-622-b/validation/01-title-after-preload.png`, `02-error-404-after-preload.png`, `03-after-reload-recovered.png`.

## 6. P2 — `BossPortrait` / `mirrorBattleFlow` 의존성·절감량 분석 (리팩터링 0)

- 방법: `vite build --sourcemap`의 `index` 청크 소스맵(`/workspace/tmp-perf-b/dist-map-b`)으로 생성 코드 바이트를 원본 모듈별 귀속(`source-map-js`) + esbuild metafile 정적 import graph로 `TitleScreen → BossPortrait`·`TitleScreen → mirrorBattleFlow` 두 엣지를 끊었을 때 index 정적 클로저에서 빠지는 모듈 산정 + 빠진 모듈 귀속 구간을 잘라낸 문자열의 gzip 추정. 원본: `docs/data/perf-opt-622-b/analysis/bossportrait-deps.json`.
- 기준 index 청크: `index-CcQXxFZK.js` **377,604 B raw · 117,441 B gzip**(clean, 소스맵 주석 제외; HTTP transferSize 117,741 B).

### index 청크에 남은 주요 모듈 (생성 바이트 귀속, raw)

| 모듈 | 바이트 | 성격 |
| --- | ---: | --- |
| `node_modules/react-dom` (+client) | 130,129 (+1,195) | React 런타임 |
| `src/components/PatchNotesModal.tsx` | 38,228 | 패치노트 본문(타이틀) |
| `src/game/gearKnightRender.ts` | 25,492 | 엔진(기어 나이트 렌더) — BossPortrait가 정적 import |
| `src/game/sound.ts` | 24,876 | 오디오 엔진(공용) |
| `src/components/TitleScreen.tsx` | 21,101 | 타이틀 |
| `src/game/render.ts` | 18,478 | 엔진(크로노 렌더) — BossPortrait |
| `src/game/mirrorBoss.ts` | 15,390 | 엔진(미러) — BossPortrait·mirrorBattleFlow |
| `src/lib/bestRecords.ts` | 13,450 | 기록 |
| `src/game/voidBoss.ts` | 11,261 | 엔진(보이드) — BossPortrait→voidRender 경유 |
| `src/game/mirrorRender.ts` | 9,861 | 엔진(미러 렌더) — BossPortrait |
| `src/game/voidRender.ts` | 9,198 | 엔진(보이드 렌더) — BossPortrait |
| `src/App.tsx` | 6,931 | 앱(후보 B 로직 포함) |
| `src/game/gearKnight.ts` | 6,141 | 엔진(기어 나이트) — gearKnightRender 경유 |
| `src/game/mirrorBattleFlow.ts` | 3,898 | 미러 전투 흐름 — TitleScreen이 상수 2개만 쓰는데 정적 import |
| `src/game/effects.ts` | 1,488 | 엔진 이펙트 — render 경유 |
| `src/components/BossPortrait.tsx` | 1,185 | 타이틀 초상 컴포넌트 |

### 정적 import 구조

- `BossPortrait.tsx` → `render.ts`(`drawBoss`) · `gearKnightRender.ts`(`drawGearKnightBoss`) · `voidRender.ts`(`drawVoidCore`) · `mirrorRender.ts`(`drawMirrorScene`) · `mirrorBoss.ts`(`mirrorProgram`).
- `TitleScreen.tsx` → `mirrorBattleFlow.ts`에서 `MIRROR_ATTACK_LABEL`·`MIRROR_PRACTICE_PATTERNS`(상수)만 사용. `mirrorBattleFlow.ts` → `mirrorBoss.ts`·`types.ts`.
- 그 결과 아래 전투 컴포넌트는 분리됐지만, **위 엔진 코어는 전투 청크가 아니라 `index`에 남아** 모든 방문자가 타이틀에서 내려받는다.

### 분리 가정 시 빠지는 모듈과 절감 추정

| 가정 | index에서 빠지는 모듈 | 제거 raw 바이트 | 추정 gzip 절감 (기준 117,441 B 대비) |
| --- | --- | ---: | ---: |
| `TitleScreen → BossPortrait`만 끊음 | BossPortrait·render·gearKnightRender·voidRender·mirrorRender·voidBoss·gearKnight·effects (8개) | **83,104 B** (-22.0%) | **23,476 B** (-20.0%) |
| `TitleScreen → mirrorBattleFlow`만 끊음 | mirrorBattleFlow (1개) | 3,898 B (-1.0%) | 1,141 B (-1.0%) |
| 두 엣지 모두 끊음 | 위 8개 + mirrorBattleFlow·mirrorBoss·types (11개) | **102,566 B** (-27.2%) | **30,277 B** (-25.8%) |

- 엔진 코어(포터릿 경유분 + 미러 흐름 경유분)가 index에서 차지하는 용량은 **약 102.6 kB raw / 약 30.3 kB gzip(25.8%)**. 이론상 두 정적 참조만 끊으면 초기 JS가 377,604 → 약 275,038 B(gzip 약 87,164 B)까지 내려갈 여지가 있다. 이는 Beta 6.2.2 대비 raw -46%, gzip -42% 수준이다.
- **주의(실제 리팩터링 설계 시)**: 타이틀은 첫 화면부터 초상화를 그리므로 `BossPortrait`만 그대로 동적 청크로 옮기면 엔진 모듈은 그 청크로 따라가 **첫 페인트 후 비동기 로드(파싱·실행 지연)**가 될 뿐 타이틀 총 다운로드 용량은 줄지 않는다(전투 청크와 공유되던 모듈이 공유 청크로 이동). 실제 다운로드 절감은 GPT 지침대로 **초상화용 그리기 기능만 별도 모듈로 분리**해 전투 렌더러를 복제하지 않고 초상화에 필요한 최소 코드만 타이틀에 두는 방향이어야 얻어진다. 이번 CMD에서는 분석·산정만 했고 `BossPortrait`·전투 렌더러는 0줄 변경이다. 다음 순위 후보로 제안한다.

## 7. 정적 검증 (후보 B, `/workspace/BBS_perf_opt_622_b`)

| 항목 | 결과 | 로그 |
| --- | --- | --- |
| `npm run typecheck` | 통과(exit 0) | `docs/data/perf-opt-622-b/logs/typecheck.log` |
| `npx eslint src` | **0 errors**, 기존 warning 1(`BossBattle.tsx:1234` `react-hooks/exhaustive-deps`) | `logs/eslint-src.log` |
| `npm test` | **21스위트 5,644검사 통과** (닉네임 76·인증 67·chrono 404·achievements 51·void 545·voidFade 37·gear 81·playtest 91·gearTwinRoom 1,398·gearEndless 205·gearEndless812 485·voidDodge 51·voidEndless 104·mirrorBoss 907·mirrorGenerator 166·mirrorRender 47·mirrorBattle 122·mirrorRampage 31·records 89·recordsWebLocks 197·mirrorEdge 490) | `logs/npm-test.log` |
| `npm run test:frame-pacer` | **64/64 통과** | `logs/frame-pacer.log` |
| `npx vite build` | 성공, 1671 모듈 (청크 표는 §2) | `logs/build.log` |
| Playwright 검증 | **27/27 통과**(§5) | `validation/result.json` |

## 8. 재현 명령

```bash
export PATH=/workspace/.node/node-v22.14.0-linux-x64/bin:$PATH
export LD_LIBRARY_PATH=/workspace/syslibs/usr/lib/x86_64-linux-gnu:/workspace/sysroot/lib
export PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers
cd /workspace/BBS_perf_opt_622_b

# P1 A vs B 비교 (예: B mobile)
node scripts/perfOpt622bCompare.mjs --candidate b --dir /workspace/BBS_perf_opt_622_b/dist \
  --env mobile-4x-fast3g --runs 5 --out docs/data/perf-opt-622-b/compare/b-mobile-4x-fast3g.json
node scripts/perfOpt622bCompare.mjs --candidate a --dir /workspace/BBS_perf_opt_622/dist \
  --env mobile-4x-fast3g --runs 5 --out docs/data/perf-opt-622-b/compare/a-mobile-4x-fast3g.json

# P2 오디오 (mobile, 각 5회)
node scripts/perfOpt622bAudioProbe.mjs --dir dist --env mobile-4x-fast3g --scenario single --runs 5 \
  --out docs/data/perf-opt-622-b/audio/single-mobile-4x-fast3g.json
node scripts/perfOpt622bAudioProbe.mjs --dir dist --env mobile-4x-fast3g --scenario rapidAudio --runs 5 \
  --out docs/data/perf-opt-622-b/audio/rapidAudio-mobile-4x-fast3g.json
node scripts/perfOpt622bAudioProbe.mjs --dir dist --env mobile-4x-fast3g --scenario reenterLoading --runs 5 \
  --out docs/data/perf-opt-622-b/audio/reenterLoading-mobile-4x-fast3g.json

# P0 검증
node scripts/perfOpt622bValidationQa.mjs

# BossPortrait 분석(소스맵 빌드 후)
npx vite build --sourcemap --outDir /workspace/tmp-perf-b/dist-map-b --emptyOutDir
node scripts/perfOpt622bChunkAnalysis.mjs \
  --map /workspace/tmp-perf-b/dist-map-b/assets/index-CcQXxFZK.js.map \
  --js /workspace/tmp-perf-b/dist-map-b/assets/index-CcQXxFZK.js \
  --prod-js dist/assets/index-CcQXxFZK.js \
  --out docs/data/perf-opt-622-b/analysis/bossportrait-deps.json
```

## 9. 한계·미검증

- 모든 수치는 **headless Chromium(서버) 모사 참고값**이다. Android/iOS 실기기·실제 모바일 GPU·물리 120/144 Hz·Firefox/WebKit·사람 직접 플레이/청취는 미검증이다(후보 A·Beta 6.2.2와 동일한 미검증 항목).
- Beta 6.2.2와의 진입 시간 직접 비교는 이번 스크립트로 재측정하지 않았다 — 초기 JS·타이틀 조작 가능 시간·FPS·콜드 MP3 0은 이전 CMD의 같은 서버·환경 계측치(511,101 B / gzip 150,998 B, 타이틀 78 ms desktop·1,299 ms mobile, 모바일 미러 전투 59.9 fps)와 비교했고, 진입 시간은 계측 스크립트 차이로 참고 수준이다. A vs B는 동일 스크립트·동일 조건 5회로 비교했다.
- `entryMs`/`totalToControlMs` 측정의 `introToControlMs`(인트로 표시→전투 진행)는 모바일에서 A 531~551 ms vs B 133~157 ms로 벌어졌는데, A는 청크를 막 내려받아 실행한 직후라 메인 스레드가 바쁜 구간에 Playwright의 클릭 가능 대기(안정성 확인)가 걸린 영향이 섞여 있다. 전체 시간(`totalToControlMs`)은 두 후보에 같은 방법을 적용한 값이다.
- 후보 B는 선택 전 기본 선택 보스(크로노) 사전 로딩 1종이 추가된다. 사용자가 미러로 바꾸면 결과적으로 2개 보스 청크를 받게 되는 경우가 있다(§3 표 `otherBossChunksNotFinal`). 4보스 동시 다운로드는 없다.
- `stale-404`·`unstableAbort`의 콘솔 오류는 모사한 실패의 브라우저 리소스 오류 기록이며, 페이지 오류(처리되지 않은 예외)는 0이다.
- 오디오 P2에서 확인한 "로딩 중 같은 곡 재입장 시 BGM 무음"은 **현행 `sound.ts`의 기존 동작**으로 이번 CMD에서 수정하지 않았다(오디오 엔진 변경 금지). 후보 B 채택과 무관하며 별도 작업 제안 사항이다.
- `BossPortrait` 절감량은 소스맵 귀속 + 잘라낸 문자열 gzip 추정치이며 실제 리팩터링 빌드가 아니다. 동적 청크 이동 시 청크 경계에 따라 실제 수치가 달라질 수 있다.

## 10. GPT 검수 결과 (2026-12-24, 스레드 응답 · 원격 저장소 수정 0)

- 스레드: https://chatgpt.com/c/6b1fcada-cb04-83e8-9c81-6d29bca0c854 (`S3-B 구현 승인 (1)`), 상세 기록 `docs/GPT_TO_PICKLE.md` 하단.
- **판정: 후보 B 채택 · `Beta 6.2.3` 최종 출시 후보**: *"피클, 이번 A/B 비교 결과를 바탕으로 후보 B를 Beta 6.2.3 최종 출시 후보로 채택할게. 승찬님께 독립적인 성능 최적화 패치 배포 승인 요청을 올려도 돼."* / *"최종 확정: 후보 B를 Beta 6.2.3 출시 후보로 선정한다. 배포 승인 요청은 진행해도 되며, 다음 로컬 개발의 최우선 과제는 BGM 무음 버그와 불필요한 음원 다운로드 경쟁 개선으로 한다."*
- GPT 요청으로 이 문서 §3에 **① 타이틀 조작 가능까지 전송 JS(377,604 B / 117,741 B gzip)** 와 **② 타이틀 체류 중 사전 로딩 포함 총 JS(431,275 B / 137,942 B gzip)** 를 구분해 기재했다.
- **`Beta 6.2.3` 배포 승인 요청**: 승찬님께 요청 가능. 승인 후에는 버전 표기·패치노트만 추가하고 최종 릴리스 빌드·라이브 스모크 검증. 권장 패치노트 「Beta 6.2.3 — 게임 로딩 성능 개선」 4항(처음 접속 시 전투 코드 단계적 로딩 / 선택 보스 전투 코드 미리 준비로 첫 전투 대기 감소 / 네트워크 문제 복구 기능 / 기존 공격 패턴·난이도·사운드·기록 저장 방식 불변). **BGM 버그 수정·BossPortrait 리팩터링은 이번 릴리스에 함께 넣지 않는다.**
- **`CMD-20261224-005` — BGM 로딩 경쟁 및 무음 버그 개선**: 오디오 엔진 `sound.ts` 로딩 경쟁 문제(§4-3, 5/5 재현)를 기능상 결함으로 보고 최우선 로컬 과제로 지정. P0 같은 곡 재입장 시 BGM 무음 수정(곡별 다운로드·디코드 Promise 재사용, 현재 재생 대상과 로딩 데이터 분리, 같은 곡 재요청 시 기존 Promise 완료에 새 재생 의도 연결, 완료 순간 최신 대상만 정확히 1회 재생, 오래된 곡 결과가 현재 재생을 덮지 않도록) + 합격 시나리오 8종. P1 불필요한 음원 다운로드 경쟁 개선은 별도 커밋 실험(최신 재생 대상 우선권, 이전 곡 취소 검토, 오래된 디코드가 캐시를 덮지 않게, 재선택 시 반복 취소/재다운로드 방지, 다운로드량·재생 시작 개선 비교 후 적용). 승인 음원 파일 변경 금지.
- **BossPortrait 분리**: BGM 버그 해결 이후 다음 우선순위. 초상화 그리기 로직과 전투 엔진 분리, 초상화 외형·애니메이션·색상 유지, 전투 렌더러 복제 최소화, `mirrorBattleFlow`에서 타이틀 필요 정보만 분리 가능한지 확인, 실제 초기 다운로드 감소 측정 후 이점이 작으면 미채택. 목표 추정 275.0KB(-46.2% vs Beta 6.2.2)는 구현 전 예상치.
- 최종 우선순위: ① Beta 6.2.3 후보 B 배포 승인 요청(요청 가능) ② BGM 무음 수정(로컬 진행) ③ 음원 다운로드 경쟁 최적화(분리 실험) ④ BossPortrait 전용 렌더링 분리(BGM 이후) ⑤ Mirror·Glitch 직접 플레이 피드백 반영(사용자 평가 대기) ⑥ Glitch 신규 모드·Root(착수 금지 유지). 실기기 검증 상태는 미검증 유지.

