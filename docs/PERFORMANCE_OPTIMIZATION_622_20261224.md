# Beta 6.2.2 전투 코드 스플리팅 최적화 (CMD-20261224-003, 로컬 후보)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 지시: 승찬님 `#7701` *"추가로 게임이 너무 무겁다 느껴지면 최적화도 해봐"* + GPT **`CMD-20261224-003`**
- 기준: `origin/main` **`e1e5748`** (`Beta 6.2.2` 라이브)
- 작업 위치: 격리 worktree `/workspace/BBS_perf_opt_622` · 브랜치 **`tmp/performance-optimization-622`**
- 상태: **로컬 후보만 — `origin/main` 머지·푸시·라이브 배포 0.** 실제 반영은 GPT 재검수와 승찬님 승인 이후.
- 범위: `src/App.tsx` 전투 컴포넌트 4종 `React.lazy` + `Suspense` 분리, 로딩/에러/재시도 안전장치, P0/P2 계측·검증.
- 변경하지 않은 것: 공격 판정·게임 수치·탄환/이펙트·60Hz 페이서·Web Locks·BGM/SFX·`public/audio/*`(승인된 `mirror.mp3` 재압축 0)·DB/Vercel env·Glitch/Root. 수동 `manualChunks` 0.

## 1. 변경 파일

| 파일 | 내용 |
| --- | --- |
| `src/App.tsx` | 전투 컴포넌트 4종 동적 import(`React.lazy`), `Suspense` 로딩 화면, 에러 바운더리, 캐시 회피 재시도, 이중 시작 방지 |
| `scripts/perfOpt622Measure.mjs` | P0/P2 Before·After 계측 스크립트(로컬 정적 서버 + Playwright) |
| `scripts/perfOpt622ValidationQa.mjs` | P2 안전장치 Playwright 검증 스크립트 |
| `docs/PERFORMANCE_OPTIMIZATION_622_20261224.md` | 이 문서 |
| `docs/GPT_TO_PICKLE.md` | GPT 보고·검수 기록 |
| `docs/data/perf-opt-622/**` | 원본 계측 JSON(`before/`, `after/`, `comparison.json`), 검증 결과·스크린숏(`validation/`) |

게임 로직·판정·수치·음원·엔진 모듈(`src/game/*`, `src/lib/*`, 나머지 `src/components/*`)은 **0줄 변경**. `git diff --stat`: `src/App.tsx`만 변경.

## 2. 구현 요약 (`src/App.tsx`)

- **보스별 동적 import**: `BATTLE_LOADERS`가 `import('./components/BossBattle')` · `GearKnightBattle` · `VoidBattle` · `MirrorBattle`을 리터럴로 두어 Vite가 보스별 청크를 만든다. 타이틀 번들에는 4개 전투 컴포넌트가 포함되지 않는다.
- **로딩 화면**: `Suspense fallback=<BattleLoading>` — `role="status"`로 "○○ 전투 준비 중 / 전투 화면을 불러오고 있습니다 / 취소하고 타이틀로". 전투 컴포넌트가 아직 **마운트되지 않으므로** 로딩 시간은 전투 시계·생존 기록에 들어가지 않고, 로딩 중에는 캔버스·공격 입력·`전투 시작` 버튼이 없다. 취소 버튼으로 타이틀 복귀(선택 보스·난이도 유지).
- **에러 바운더리**: `BattleErrorBoundary`가 동적 import 실패·렌더 오류를 잡아 `role="alert"` 에러 화면 표시(흰 화면 0). `다시 시도` · `타이틀로 돌아가기` · `페이지 새로고침` 제공. 같은 보스가 2회 이상 실패하면 "여러 번 실패했다면 페이지를 새로고침해 최신 버전을 받아 주세요" 안내.
- **캐시된 실패 import 재시도**: React.lazy는 한 컴포넌트의 거부된 약속을 캐시하므로 재시도 때 `(보스, 시도)`마다 새 `lazy()` 컴포넌트를 만든다. 또한 Chrome은 실패한 모듈 URL을 모듈 맵에 남겨 같은 URL의 `import()`를 네트워크 요청 없이 즉시 거부하므로(실측 확인), 실패한 보스는 **캐시 회피 쿼리**(`?retry=N`)를 붙인 URL로 다시 내려받는다. URL은 오류 메시지(Chrome/Firefox) 또는 Resource Timing 실패 항목에서 찾는다. 그래도 실패하면 새로고침 버튼으로 새 HTML을 받는다(오래된 HTML이 삭제된 청크를 가리키는 404 포함).
- **이중 시작·전환 방지**: `screenRef`로 타이틀에서만 출발하게 막고, `goTitle()`이 `lazyCacheRef`를 비운다. 로딩 중 취소 후 다른 보스를 시작하면 늦게 도착한 이전 청크는 마운트되지 않는다.
- **기존 동작 유지**: `option`/`launch` 선택 정보 유지, 화면별 BGM 전환 `useEffect` 그대로, `?playtest=8|10|12`·`?playtest=mirror-rampage` 직접 진입도 동일하게 동작.

## 3. 청크 구성 (최종 빌드, env 없는 `vite build`)

| 파일 | raw | gzip (vite 보고) | 비고 |
| --- | ---: | ---: | --- |
| `index-BaIvZXS2.js` | 376,629 B | 117.09 kB | 타이틀 초기 JS(유일한 초기 JS) |
| `index-kwkn_4ya.css` | 37,947 B | 6.93 kB | 로딩·에러 화면 클래스 추가로 +541 B(+1.4%) |
| `BossBattle-BFheexl4.js` | 35,136 B | 11.76 kB | 크로노 |
| `GearKnightBattle-B8mDEJar.js` | 32,777 B | 11.22 kB | 기어 나이트 |
| `VoidBattle-yDu79TAw.js` | 30,400 B | 10.66 kB | 보이드 |
| `MirrorBattle-DHhyOMcS.js` | 25,694 B | 8.99 kB | 미러 |
| `RotateNotice-oZbnVvQh.js` | 12,856 B | 5.52 kB | 공유: `bullets`·`counter`·`TouchJoystick`·`framePacer`·`SoundControls`·`useTouchControls`·`gameClock`·`RotateNotice`·`useLandscapeGate` |
| `gearKnightCurve-CaP2730I.js` | 4,480 B | 1.18 kB | 크로노·기어 나이트 공유 |
| `achievementTrackers-Cd48iBQc.js` | 1,194 B | 0.54 kB | 크로노·기어 나이트·보이드 공유 |

빌드 `dist/assets/index-BaIvZXS2.js` SHA-256 `297958a2adc3bc7c9d44767f1bb23fdf512db0aa43d8ac923abf2bf8752810e0` (기준 Before `index-DtPNZUPs.js` SHA-256 `99c3a5068155667dccc81c91d341a8a28c483b41127fa4e1ff67e4663715a65e`). Vite 500 kB 경고는 사라졌지만 제거 자체가 목적은 아니다.

### 보스별 실제 요청 청크 (빌드 의존성 + 서버 요청 실측)

| 진입 | 요청 청크 | 요청하지 않는 보스 청크 |
| --- | --- | --- |
| 타이틀 콜드 로딩 | `index-*.js` 1개 (JS) | 4보스 청크 전부 0 |
| 크로노 첫 진입 | `BossBattle` + `RotateNotice` + `gearKnightCurve` + `achievementTrackers` | `GearKnightBattle` · `VoidBattle` · `MirrorBattle` 0 |
| 기어 나이트 첫 진입 | `GearKnightBattle` + `gearKnightCurve` + `RotateNotice` + `achievementTrackers` | `BossBattle` · `VoidBattle` · `MirrorBattle` 0 |
| 보이드 첫 진입 | `VoidBattle` + `RotateNotice` + `achievementTrackers` | `BossBattle` · `GearKnightBattle` · `MirrorBattle` 0 |
| 미러 첫 진입 | `MirrorBattle` + `RotateNotice` | `BossBattle` · `GearKnightBattle` · `VoidBattle` 0 |
| 같은 보스 재입장 | JS 청크 요청 0 (캐시) | — |

실측 근거: `docs/data/perf-opt-622/after/*.json`의 `integrity.*NewHits`(5회 모두 동일), `docs/data/perf-opt-622/validation/result.json`의 `bossChunks`. **불필요 보스 청크 요청 0건.**

### 공통 모듈 정적 참조로 남은 부분 (솔직한 한계)

`TitleScreen`이 `BossPortrait`를 정적으로 쓰고, `BossPortrait`가 `drawBoss`·`drawGearKnightBoss`·`drawVoidCore`·`drawMirrorScene`·`mirrorProgram`을 정적 import한다. 또 `TitleScreen`이 `mirrorBattleFlow`(→ `mirrorBoss`)를 정적 import한다. 그 결과 **엔진·렌더 코어**(`mirrorBoss.ts` 61.6 KB, `gearKnightRender.ts` 50.8 KB, `render.ts` 33.1 KB, `voidBoss.ts` 33.2 KB, `mirrorRender.ts` 24.6 KB, `gearKnight.ts` 22.8 KB, `voidRender.ts` 19.0 KB 등, source-map 분석)는 지금도 `index-*.js`에 남아 있다. 이번 분리로 줄어든 것은 **4개 전투 컴포넌트와 전투 전용 보조 청크**이며, 그래서 초기 JS 감소가 26.3%에서 멈췄다(더 줄이려면 `BossPortrait`/타이틀 초상 로딩 구조를 바꿔야 하는데, 이번 CMD 범위를 넘어가므로 하지 않았다).

## 4. 계측 방법 (P0/P2)

- 빌드: `VITE_SUPABASE_*` 없는 `vite build` → `supabaseClient`가 `null`이라 운영 DB 요청 경로가 아예 없다(전 회차 `/rest/v1/` 요청 0 실측).
- 서빙: 스크립트 내 로컬 정적 서버 `http://127.0.0.1:<port>/BBS/` — 텍스트 자산 gzip, `assets/*`·`audio/*` `Cache-Control: public, max-age=600`, `index.html` `no-cache`(GitHub Pages와 같은 전송 조건).
- 환경 2종 × Before/After 각 **5회**(전 회차 오류 없음), 각 회차는 새 BrowserContext(빈 캐시·저장소):
  - `desktop`: headless Chromium 1280×800, CPU/네트워크 제한 없음.
  - `mobile-4x-fast3g`: 390×844, `isMobile`, dpr 2, CDP `Emulation.setCPUThrottlingRate(4)`, `Network.emulateNetworkConditions` offline=false·latency 150 ms·download 1.6 Mbps(200,000 B/s)·upload 750 kbps(93,750 B/s) — DevTools Fast 3G 계열 모사.
- 측정: 페이지 내부 `MutationObserver/rAF` mark(타이틀 텍스트·`보스전 도전` 버튼 표시), Resource Timing(전송/디코드 바이트·기간), CDP `Performance.getMetrics`(ScriptDuration·TaskDuration·JSHeapUsedSize 등), CDP Tracing(`devtools.timeline,v8,v8.execute,disabled-by-default-v8.compile` — 콜드 로딩 구간만)의 `v8.parseOnBackground`·`v8.evaluateModule`·`v8.callFunction`·`V8.CompileCode`, `AudioContext.prototype.decodeAudioData` 래핑(실제 디코드 시간), rAF 프레임 간격 10초(전투 중 좌우 이동 입력으로 활성 유지), 서버 요청 로그.
- 보스 진입 시간 = `보스전 도전` 클릭 → 전투 인트로 화면 `h1` 표시까지(After는 청크 다운로드·파싱·로딩 화면 경유 포함). 재입장 = 타이틀 복귀 후 같은 보스 재진입.
- 모든 수치는 **headless Chromium 서버 모사 참고값**이며 실제 Android/iOS 기기·모바일 GPU·물리 120/144Hz 측정값이 아니다.
- 원본: `docs/data/perf-opt-622/before/{desktop,mobile-4x-fast3g}.json`, `after/{...}.json`, 요약 `comparison.json`. 재현:
  ```bash
  node scripts/perfOpt622Measure.mjs --dir <dist> --label before|after --env desktop --runs 5 --out docs/data/perf-opt-622/<label>/desktop.json
  node scripts/perfOpt622Measure.mjs --dir <dist> --label before|after --env mobile-4x-fast3g --runs 5 --out docs/data/perf-opt-622/<label>/mobile-4x-fast3g.json
  node scripts/perfOpt622ValidationQa.mjs
  ```

## 5. Before / After 비교표 (중앙값, 괄호는 5회 최소~최대)

### 5-1. 데스크톱 (`desktop`, 5회)

| 항목 | Before | After | 변화 |
| --- | ---: | ---: | ---: |
| 타이틀 텍스트 표시 | 78 ms (71~199) | 69 ms (62~192) | -11.5% |
| 타이틀 조작 가능(버튼 표시) | 78 ms (71~200) | 69 ms (62~193) | -11.5% |
| 초기 JS raw | 511,101 B | 376,629 B | **-26.3%** |
| 초기 JS 전송(gzip) | 150,998 B | 117,393 B | **-22.3%** |
| 초기 CSS raw / gzip | 37,406 / 7,094 B | 37,947 / 7,234 B | +1.4% / +2.0% |
| JS 실행 `ScriptDuration` | 31.5 ms (26.7~85.8) | 29.4 ms (26.2~86.4) | -6.7% |
| 태스크 `TaskDuration` | 89.6 ms (82.7~241.8) | 82.6 ms (77.5~234.3) | -7.8% |
| 백그라운드 파싱 `v8.parseOnBackground` | 10.5 ms (8.5~15.8) | 7.7 ms (7.4~13.2) | -26.7% |
| 모듈 평가 `v8.evaluateModule` | 5.6 ms (4.7~21.1) | 5.2 ms (4.9~34.6) | -7.1% |
| 함수 실행 `v8.callFunction` | 43.5 ms (20.5~114.7) | 24.9 ms (19.6~103.1) | -42.8% |
| 컴파일 `V8.CompileCode` | 15.7 ms (14.5~30.7) | 15.0 ms (13.7~27.1) | -4.5% |
| 타이틀 시점 JS heap | 3,291,740 B | 3,263,636 B | -0.9% |
| 미러 첫 진입 | 79 ms (60~99) | 73 ms (71~80) | -7.6% |
| 미러 재입장 | 51 ms (46~55) | 52 ms (48~62) | +2.0% |
| 크로노 첫 진입 | 53 ms (51~69) | 62 ms (58~76) | +17.0% (+9 ms) |
| 크로노 재입장 | 50 ms (40~62) | 57 ms (40~64) | +14.0% (+7 ms) |
| 미러 첫 진입 `ScriptDuration` 증분 | 8.3 ms | 8.9 ms | +0.6 ms |
| `전투 시작`→전투 시작 | 40 ms (33~51) | 39 ms (33~45) | -2.5% |
| 미러 전투 10초 평균 FPS | 60.1 (60~60.1) | 60.1 (60~60.1) | 0% |
| 프레임 p95 / p99 / max | 16.7 / 16.8 / 16.8 ms | 16.7 / 16.8 / 16.8 ms | 0% |
| 25 ms / 50 ms / 100 ms 초과 | 0 / 0 / 0 | 0 / 0 / 0 | — |
| 전투 시작 JS heap / 10초 증감 | 5,480,212 B / -1,105,004 B | 5,400,836 B / -987,060 B | -1.4% / GC 변동 |
| mirror.mp3 다운로드 / 디코드 | 8 ms / 96 ms | 5 ms / 90 ms | -37.5% / -6.3% |
| title.mp3 디코드(첫 디코드 실측) | 170 ms | 138 ms | -18.8% |

### 5-2. 모바일 모사 (`mobile-4x-fast3g`, CPU 4x · 1.6 Mbps · RTT 150 ms, 5회)

| 항목 | Before | After | 변화 |
| --- | ---: | ---: | ---: |
| 타이틀 텍스트 표시 | 1,298 ms (1,266~1,694) | 1,115 ms (1,098~1,534) | -14.1% |
| 타이틀 조작 가능(버튼 표시) | 1,299 ms (1,267~1,698) | 1,115 ms (1,098~1,539) | **-14.2%** |
| 초기 JS raw | 511,101 B | 376,629 B | **-26.3%** |
| 초기 JS 전송(gzip) | 150,998 B | 117,393 B | **-22.3%** |
| JS 실행 `ScriptDuration` | 139.3 ms (121.2~346.9) | 131.8 ms (116.3~330.1) | -5.4% |
| 태스크 `TaskDuration` | 483.7 ms (440.3~1039.6) | 481.8 ms (433.0~1040.4) | -0.4% |
| 백그라운드 파싱 `v8.parseOnBackground` | 773.7 ms (772.4~774.2) | 607.7 ms (607.2~609.0) | **-21.5%** |
| 모듈 평가 `v8.evaluateModule` | 21.3 ms (20.2~68.0) | 22.1 ms (20.5~79.3) | +3.8% |
| 함수 실행 `v8.callFunction` | 182.5 ms (172.7~472.9) | 182.7 ms (161.0~445.1) | +0.1% |
| 컴파일 `V8.CompileCode` | 62.9 ms (58.8~123.2) | 63.7 ms (54.0~124.7) | +1.3% |
| 타이틀 시점 JS heap | 3,223,876 B | 3,113,804 B | -3.4% |
| **미러 첫 진입** | **170 ms (141~185)** | **873 ms (477~965)** | **+703 ms (로딩 화면 경유)** |
| 미러 재입장 | 151 ms (110~249) | 97 ms (96~119) | -35.8% |
| **크로노 첫 진입** | **297 ms (215~306)** | **1,024 ms (952~1,068)** | **+727 ms (로딩 화면 경유)** |
| 크로노 재입장 | 240 ms (166~274) | 228 ms (192~255) | -5.0% |
| 미러 첫 진입 `ScriptDuration` 증분 | 35.9 ms (34.0~47.1) | 70.5 ms (49.9~87.6) | +34.6 ms (청크 파싱·평가) |
| 크로노 첫 진입 `ScriptDuration` 증분 | 58.1 ms (44.8~66.4) | 107.3 ms (94.9~122.5) | +49.2 ms (청크 파싱·평가) |
| `전투 시작`→전투 시작 | 95 ms (90~113) | 94 ms (76~114) | -1.1% |
| 미러 전투 10초 평균 FPS | 59.9 (59.8~60.0) | 59.9 (59.8~60.0) | 0% |
| 프레임 p95 / p99 / max | 16.8 / 16.8 / 50.0 ms | 16.7 / 16.8 / 50.0 ms | 악화 없음 |
| 25 ms / 50 ms / 100 ms 초과(중앙값) | 1 / 0 / 0 (최대 50 ms 초과 1회) | 1 / 0 / 0 (50 ms 초과 0회) | 악화 없음 |
| 전투 시작 JS heap / 10초 증감 | 4,804,920 B / +454,812 B | 5,018,108 B / -808,628 B | +4.4% / GC 변동 |
| mirror.mp3 다운로드 / 디코드 | 9,656 ms / 143 ms | 9,737 ms / 139 ms | +0.8% / -2.8% |

### 5-3. 합격 기준 대조 (CMD-20261224-003)

| 기준 | 결과 |
| --- | --- |
| 초기 JS 전송량 20% 이상 감소(목표) | **달성** — raw -26.3%, gzip -22.3% |
| 초기 JS 파싱·실행 감소 확인 | `v8.parseOnBackground` -26.7%(데스크톱)·-21.5%(모바일), `ScriptDuration` -6.7%·-5.4%, `v8.callFunction` -42.8%·+0.1%. 실행 시간 감소는 제한적(타이틀에 남은 공유 엔진 코드 때문) |
| 최초 타이틀 표시 개선 또는 유의미한 악화 없음 | **개선** — 데스크톱 78→69 ms, 모바일 1,299→1,115 ms (-14.2%), 최악값 1,698→1,539 ms |
| 첫 보스 진입 과도한 지연 없음 | 데스크톱 73/62 ms(Before 79/53, +0~+9 ms) — 무시할 수준. 모바일 모사 873/1,024 ms(Before 170/297, +0.70~0.73 s) — 로딩 화면이 즉시 뜨고 총 1.1 s 미만이나 **체감 지연은 증가**. 아래 5-4 참고 |
| 반복 재입장 기존 동등 | 미러 52 ms(동일)·모바일 97 ms(개선), 크로노 57 ms·228 ms(오차 범위) — JS 청크 재요청 0 |
| 불필요 보스 청크 요청 0건 | **0건** — 5회 × 2환경 ÷ 4보스 실측 모두 해당 보스 청크만 요청 |
| 공격 판정·게임 수치 변경 0줄 | `src/App.tsx`만 변경, 게임 모듈 0줄 |
| 전투 성능 유의미한 악화 없음 | FPS·p95·p99·max·긴 프레임 Before/After 동일, heap 추세 이상 없음 |
| 콘솔·페이지 오류 0 | 정상 흐름 전 회차 0 (실패 모사 테스트에서만 의도된 오류 기록) |
| 운영 DB 요청 0 | 전 회차 0 (env-less 빌드 + 요청 감시) |
| Vite 500 kB 경고 제거는 목적 아님 | 참고: 376.6 kB로 경고 사라짐 |

### 5-4. 첫 보스 진입 증가 해석과 선택 보스 사전 로딩(후보 B)

- 모바일 모사에서 미러 첫 진입 +703 ms, 크로노 첫 진입 +727 ms는 **그 보스 청크(미러 9.0 + 5.5 kB gzip, 크로노 11.8 + 5.5 + 1.2 + 0.5 kB gzip)를 150 ms RTT·1.6 Mbps 회선에서 내려받고 CPU 4x로 파싱·평가**한 시간이다. 같은 시각 `title.mp3`/`mirror.mp3` 대용량 오디오 다운로드가 시작되어 회선을 공유한다. 데스크톱에서는 +0~9 ms로 사실상 차이 없다.
- 로딩 중에는 `Now Loading` 화면이 즉시 표시되고 취소·에러 처리도 가능하다. `전투 시작` 전투 시계는 로딩 완료 후 버튼을 눌러야 0에서 시작한다(검증 1·7).
- GPT 지침의 후보 B(*"첫 보스 진입이 많이 느려지면 무리하지 말고 선택 보스 사전 로딩 별도 실험"*)는 **이번 후보에 넣지 않았다.** 필요하면 타이틀에서 선택된 보스 청크만 유휴 시간에 미리 받는 실험을 별도 커밋으로 할 수 있다. 부작용: 타이틀 체류 시 초기 JS가 아닌 추가 청크 1개(12~16 kB gzip)를 미리 요청하게 되어 현재의 "타이틀 콜드 로딩 보스 청크 0"이 "선택 보스 1개"로 바뀐다.

## 6. Playwright 안전장치 검증 (P2)

스크립트 `scripts/perfOpt622ValidationQa.mjs` · 결과 `docs/data/perf-opt-622/validation/result.json` · 스크린숏 `docs/data/perf-opt-622/validation/*.png` — **21/21 통과**, 치명 오류 0, DB 요청 0. 정상 흐름 테스트 콘솔 오류 0(실패 모사 테스트에서만 의도된 네트워크/404 오류·바운더리 로그 기록).

| 검증 | 방법·결과 |
| --- | --- |
| 타이틀에 보스 청크 0 | 콜드 타이틀 요청은 `index-BaIvZXS2.js`뿐 |
| 로딩 화면 | `MirrorBattle` 청크 1.2 s 지연 → 즉시 `role=status` "미러 전투 준비 중", 캔버스 0·`전투 시작` 0·보스 `h1` 0. 청크 도착 후 인트로·캔버스 1 |
| 필요 청크만 요청 | 미러 진입: `MirrorBattle` 1 + `RotateNotice` 1, 다른 보스 0 |
| 전투 시작 전 입력·공격 금지 | 로딩 중 전투 UI 없음, 인트로에서 1.2 s 대기해도 `전투 시작` 유지, 누른 뒤에만 시작 |
| 로딩 중 취소 → 전환 | 미러 청크를 붙잡고 취소 → 타이틀에 미러 선택 유지 → 크로노 정상 진입 → 미러 청크 뒤늦게 풀어도 `h1`은 크로노뿐(미러 전투 시작 0) |
| 빠른 연속 클릭 | `보스전 도전`을 한 틱에 2회 클릭 → `GearKnightBattle` 요청 1회, 전투 화면 1개, 로딩/에러 0 |
| 네트워크 실패 → 재시도 | 미러 첫 청크 `abort('failed')` → 에러 화면(흰 화면 아님, 다시 시도·타이틀로·새로고침) → `다시 시도` → **재요청(`?retry=1`) 성공** → 미러 인트로·캔버스 1 (요청 2회 실측) |
| 삭제된 청크 404(오래된 HTML) | 미러 청크 404 → 에러 화면 → `타이틀로 돌아가기` → 타이틀에 미러·어려움 선택 유지. 다시 도전해 2회째 실패 → "여러 번 실패했다면…" 새로고침 안내. `페이지 새로고침` 후 정상 진입 |
| 보스 4종 청크 격리 | 보스마다 새 컨텍스트로 콜드 타이틀→진입: 크로노·기어 나이트·보이드·미러 각각 자기 청크 + 공유 청크만 요청, 타 보스 청크 0 |
| 모바일 로딩 UI | 390×844에서 로딩 화면 390×844 전체 표시 |
| `?playtest` 직접 진입 | `?playtest=8` → `GearKnightBattle` 청크 로드 후 기어 나이트 화면, `?playtest=mirror-rampage` → `MirrorBattle` 로드 후 미러 화면 |

## 7. 정적 검증 (P2)

| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npx eslint src` | **0 errors**, 경고 1 (기존 `BossBattle.tsx:1234` react-hooks/exhaustive-deps — Before와 동일) |
| `npm test` | **21스위트 5,644검사 전부 통과** (기준선과 동일) |
| `npm run test:frame-pacer` | **64/64 통과** |
| `npm run build` (`vite build`) | 성공 — 3.07 s, 1671 modules, `index-BaIvZXS2.js` 376.63 kB(gzip 117.09 kB) · CSS 37.95 kB(gzip 6.93 kB) + 전투 청크 8개 |

## 8. 남은 한계·미검증

- **실기기·사람 검증 미실시**: Android/iOS 실기기 0회, 실제 모바일 GPU·물리 120/144Hz 0회, Firefox/WebKit 0회, 사람 직접 플레이·청취 0회. 본 문서 수치는 headless Chromium 서버·CPU 4x·Fast 3G 모사 참고값이다.
- **엔진 코어는 아직 초기 번들**: `BossPortrait`·`mirrorBattleFlow` 정적 참조 때문에 `mirrorBoss`·`gearKnightRender`·`voidBoss`·`render`·`mirrorRender`·`gearKnight`·`voidRender`가 `index`에 남는다(§3). 초기 JS를 더 줄이려면 타이틀 초상 렌더러 로딩 구조 변경이 별도 검토 대상.
- **모바일 모사 첫 진입 지연 +0.70~0.73 s**: 로딩 화면으로 대체되지만 체감 지연은 증가. 후보 B(선택 보스 사전 로딩)는 미구현·별도 실험 제안.
- **재시도 URL 추출**: Chrome/Firefox는 오류 메시지에 청크 URL이 있어 캐시 회피 재시도가 확실하다. URL이 없는 브라우저는 Resource Timing 이름으로 추정하며, 그마저 실패하면 `페이지 새로고침` 경로만 남는다.
- **오래된 HTML**: 청크 404 시 에러 화면·새로고침 안내까지는 검증했으나, 실제 GitHub Pages CDN 캐시로 구 HTML이 남아 있는 환경의 자동 복구까지 검증하지는 않았다.
- **첫 모바일 title.mp3 디코드**: 10초 전투 구간 동안 mirror.mp3(950,482 B) 디코드만 완료되어 표는 mirror.mp3 기준이다(Before/After 동일 조건).
- 운영 DB·Vercel·라이브 GitHub Pages·Glitch 후보·Preview는 일체 건드리지 않았다. `origin/main` 반영·배포는 GPT 재검수와 승찬님 승인 이후.

## 9. GPT 검수 결과 (2026-12-24, 스레드 `6b1fcada-…`)

- 판정: **"최적화 자체는 합격. 라이브 반영 전 후보 B 비교 실험 권장."** — 초기 JS 26.3% 감소·타이틀 개선·청크 격리·전투 FPS 유지·게임 수치 불변·취소/중복 방지·청크 실패 복구 **합격**, 모바일 모사 최초 전투 진입 시간만 **개선 권장**.
- 이 후보(후보 A, `f510f95d` + 문서 `f1c445ba`)는 기술 합격으로 **보존**한다. `origin/main` 반영·배포는 하지 않았고, GPT는 후보 A만으로도 배포 승인 요청이 불가능할 결함은 없지만 체감 성능 개선을 위해 **후보 B(선택 보스 사전 로딩)** 를 별도 로컬 브랜치에서 비교하라고 지시했다(`CMD-20261224-004`, 최종 채택 시 권장 버전 `Beta 6.2.3`).
- 후속 범위: P0 선택 보스 제한적 사전 로딩(디바운스·동일 로딩 Promise 재사용·마운트/BGM/기록 금지·실패 시 후보 A 복구) / P1 A·B 전체 시간(접속→전투 조작 가능) 비교(즉시·0.5/1/2초 선택·연속 변경·재입장·불안정 네트워크) / P2 오디오 최초 로딩 병목 계측(계측만) / `BossPortrait` 의존성 분석·절감 용량 산정(실제 리팩터링 보류). 전체 원문 요지는 `docs/GPT_TO_PICKLE.md` 하단에 기록.
