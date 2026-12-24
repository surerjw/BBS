# CMD-20261224-006 — BGM 최종 안전성(700ms 취소 유예 경계) + 후보 B × BGM P0+P1 통합 검증

- 작성: 2026-12-24 (로컬 격리 worktree, **미배포**)
- 지시: GPT `CMD-20261224-006` (CMD-005 검수 응답, 스레드 `6b1fcada-cb04-83e8-9c81-6d29bca0c854`)
- 상태: **통합 검증 통과 — `Beta 6.2.4`(순차 기준) / 통합 `Beta 6.2.3` 최종 후보(로컬)**. GPT 최종 검수: 통합 후보 합격·통합 Beta 6.2.3 직접 배포 권장(§8).

## 1. 기준·경계

| 항목 | 내용 |
|---|---|
| 보존(무변경) | `origin/main` `e1e5748`(Beta 6.2.2) · 후보 A `/workspace/BBS_perf_opt_622`(`89b023e`) · 후보 B `/workspace/BBS_perf_opt_622_b`(`e69d475`, Beta 6.2.3 후보) · BGM 단독 `/workspace/BBS_bgm_fix_cmd005`(`42b6169`) |
| 통합 worktree | `/workspace/BBS_beta_624_integration` · 브랜치 **`tmp/beta-624-integration-cmd006`** (`e69d475`에서 분기) |
| 커밋 | `a03b4d7` P0(`3c726c9` cherry-pick) → `c25721c` P1(`292cddc` cherry-pick, 충돌 0) → **`fff9f0d`** 테스트·QA 스크립트·증거 → 문서 커밋(본 문서·`GPT_TO_PICKLE.md`) |
| `src/` 변경 | `App.tsx`·`TitleScreen.tsx` = 후보 B와 **바이트 동일**, `src/game/sound.ts` = BGM P1(`292cddc`)과 **바이트 동일** · **추가 `sound.ts` 수정 0**(7조건 결함 미발견) |
| 금지 확인 | `origin/main` 머지/푸시/배포 0 · 원격 push 0 · Glitch 후보/Preview/DB/Vercel env 변경 0 · `public/audio/*` 수정 0(SHA-256 불변) · 게임 RNG·판정·밸런스·기록·60Hz 페이서·Web Locks·`BossPortrait` 변경 0 · `manualChunks` 0 |

## 2. 통합 빌드 (env-less `vite build`, 2026-12-24)

| 파일 | bytes | SHA-256 |
|---|---:|---|
| `index-CsX1a_6B.js` | 378,635 (gzip 117.78 kB) | `aaae8c880287711f25d9a25a20394ad7f1040b24a68b5f8e8c89e1e215a5ea96` |
| `index-kwkn_4ya.css` | 37,947 (gzip 6.93 kB) | `0564718f94ef09ff8dd18b9fe68a6d6d9fb526adde7391a8ae7b1fb0a47a34da` |
| `index.html` | 1,745 | `5a42408abe220fcec8bdf4f1bb576bc6ced57831c942539a92a3c56b71961506` |
| `BossBattle-CLk0D8--.js` | 35,141 | `23a1656f2ebe766fec8498cd7eefa66f097191e906f197b60b48a2f9b27c6d05` |
| `GearKnightBattle-C5BvtFs2.js` | 32,777 | `1fcf4ae06c0bd37cae4bf1a3b51c738864ff8c5455f37274e70556e27bc1d46a` |
| `VoidBattle-BPVV3zsf.js` | 30,400 | `5b1bcb39367fd7d6314b5960a4ba710382511f9ee6f685261b5045bd10533e71` |
| `MirrorBattle-CG93XU4u.js` | 25,694 | `c8335bc17a6ab450a28a766aca2cd9a80d319e862471c59adf0edf6f1d57ed6e` |
| `RotateNotice-Dts-CnQP.js` | 12,856 | (asset) |
| `gearKnightCurve-CaP2730I.js` | 4,480 | (asset) |
| `achievementTrackers-Cd48iBQc.js` | 1,194 | (asset) |

`dist/audio` 5트랙만. 후보 B(`377,604B`) 대비 초기 JS +1,031B — `sound.ts`의 커밋된 P0+P1 코드가 index에 들어간 차이.

## 3. P0 — 700ms 취소 유예 경계 7조건

### 3.1 결정론 단위 테스트 (`tests/soundBgm.test.ts`, 71 → **139건** 통과)

가짜 시계: `window.setTimeout`을 due 시각 기반으로 기록하고 `advance(ms)`가 1ms 단위로 due 타이머를 실행(`clearTimeout`은 취소로 표시). 디코드 지연 훅(`setDecodeHook`)으로 "이미 디코딩 중" 상태를 결정론적으로 만든다. `src/game/sound.ts` 수정 0.

| # | 검증 조건 | 테스트(신규 68건) | 결과 |
|---|---|---|---|
| 1 | 유예 종료 직전(**699ms**) 같은 곡 재선택 → 진행 중 다운로드 재사용(취소 0·재다운로드 0) | `P0-1` 9건: 699ms 취소 0 → `clearTimeout`으로 예약 거둠 → 701ms 경과에도 취소 0 → 요청 1회·디코드 1회·title 1회 재생, 재선택 뒤에는 mirror만 취소 | 통과 |
| 2 | 유예 종료 직후(**701ms**) 재선택 → 이전 요청 취소 후 새 다운로드 정상 시작 | `P0-2` 6건: 700ms에 title AbortError → 701ms 재선택 시 새 AbortController·요청 2회 → 새 요청으로 1회 재생, 떠난 곡 미재생 | 통과 |
| 3 | 취소와 다운로드 완료가 동시 발생 → 잘못된 곡 재생 0 | `P0-3a` 5건(디코드 도중 취소·같은 시점 디코드 완료) + `P0-3b` 3건(응답·취소 같은 턴): title 재생 0·캐시 0, mirror만 1회 재생·캐시 | 통과 |
| 4 | **취소된 이전 Promise의 늦은 종료(cleanup)가 같은 곡의 새 Promise 캐시를 삭제하지 않음** (GPT 특별 강조) | `P0-4` 9건: 1차 title을 디코드 중 취소 → 2차 title 요청 등록 → 1차 디코드 완료로 `finally` cleanup 실행 → `bgmLoading`/`bgmAbort`의 새 항목 **identity 유지**·이전 곡 재생/캐시 0 → 2차 완료 시 정상 1회 재생·캐시 재사용 | 통과 |
| 5 | 이미 디코딩 중인 이전 곡의 완료 → 현재 곡 재생·캐시 덮어쓰기 0 | `P0-5a` 4건(유예 중 완료: 캐시·재생 0, mirror만 재생·캐시) + `P0-5b` 5건(취소 뒤 mirror 재생·캐시 상태에서 늦은 완료: 재생/캐시 변화 0) | 통과 |
| 6 | 미러 폴백(`mirror→chrono`)과 다운로드 취소 겹침 → 최신 재생 의도 유지 | `P0-6a` 7건(폴백 중 타이틀 복귀: 폴백까지 취소, title만 재생, 재선택 미러는 새 폴백으로 재생) + `P0-6b` 6건(폴백 중 chrono 직접 선택: 자체 요청이 이기고 폴백만 취소, 캐시 덮어쓰기 0) | 통과 |
| 7 | 반복 타이틀·보스 전환 → 재생 누락·무한 재시도 0 | `P0-7a` 7건(순차 10회: 매 전환 1회 재생·요청 5/5·종료 후 타이머/로딩·취소·유예 타이머 맵 0·이전 소스 9개 stop) + `P0-7b` 5건(로딩 중 30회 왕복: 곡당 요청 1회·마지막 곡 1회 재생·무한 재시도 0·잔여 0) + `P0-7c` 2건(취소된 곡 재선택 시 새 요청·정상 재생) | 통과 |

**테스트 민감도 확인**: `loadBgm`의 `pending.finally`에서 identity 조건을 제거(무조건 delete)하는 변이를 넣으면 `P0-4` 2건이 실패 — 이 테스트가 GPT가 강조한 결함(늦은 cleanup이 새 Promise 캐시를 삭제)을 실제로 잡는다. 변이 되돌린 뒤 139/139 재확인.

### 3.2 실제 브라우저 대표 검증 (`scripts/bgmIntegrationCmd006Qa.mjs --only p0`, `docs/data/bgm-integration-cmd006/integration.json` §p0Boundary)

로컬 정적 서버가 `title.mp3`·`mirror.mp3` 응답을 **붙잡은** 상태에서, 보스전 도전(재생 대상 mirror) → 계획된 지연 뒤 `타이틀로` 클릭(title 재선택)을 실행. 유예 700ms 타이머 **예약 시각 대비 재선택 시각**을 in-page `window.setTimeout/clearTimeout` 기록으로 0.1ms 단위 측정(첫 시도 만에 대역 도달).

| 경로 | 실측 재선택 간격 | 관측 결과 | 판정 |
|---|---:|---|---|
| 유예 안 (≤699ms) | **653.4ms** | `clearTimeout`으로 title 취소 예약 거둠 · title.mp3 요청 **1회**(`ok`, 본문 수신 완료)·디코드 1회·재생 1회(2,402.6ms) · mirror.mp3는 유예 뒤 취소(`AbortError`)·디코드 0·재생 0 · desired=title·running·오디오 타이머 잔여 0 · 콘솔/페이지 오류 0·DB 0 | 통과 |
| 유예 직후 (≥701ms) | **718.3ms** | 1차 title 요청이 700ms에 취소(`AbortError` 1,781ms) → 2차 새 title 요청 시작(1,799.1ms, 200·본문 ok)·디코드 1회·재생 **1회**(2,134ms) · 이전 취소 요청 재생 0 · mirror 취소·디코드/재생 0 · desired=title·타이머 잔여 0 · 오류 0·DB 0 | 통과 |

(699/701ms 결정론 경계 자체는 §3.1 단위 테스트가 1ms 정확히 고정하고, 브라우저 검증은 대표 간격 653·718ms로 같은 두 경로를 실제 fetch abort·본문 중단·원본 요청 재사용까지 확인한 것이다.)

## 4. P1 — 후보 B × BGM P0+P1 통합 검증 (8항목)

통합 빌드에서 새 스크립트 26/26 + CMD-005 8종 재실행 61/61 + 기록·Web Locks QA. 실행 환경: `desktop`(1280×800) / `slowNet`(CPU 1×, 1.2Mbps·RTT 120ms) / `mobile-4x-fast3g`(390×844 isMobile, CPU 4×, 1.6Mbps·RTT 150ms), 로컬 정적 서버 `/BBS/`, 운영 DB·외부 도메인 없음.

| # | 항목 | 증거 | 결과 |
|---|---|---|---|
| 1 | 콜드 로딩 시 불필요한 BGM·보스 청크 요청 0 | `integration.json` P1-1: 조작 가능 시점 보스 청크 `{chrono:0, gearknight:0, void:0, mirror:0}` → 유휴+200ms 사전 로딩 후 `{chrono:1, 나머지 0}` · mp3 요청 0·리소스 타이밍 mp3 0·AudioContext `none`·BGM 재생 시작 0 · 오류 0·DB 0 | 통과 |
| 2 | 보스 코드 사전 로딩만으로 음악 변경 0 | P1-2: 타이틀 BGM 재생 중 미러 선택 → MirrorBattle 청크 1(미러1·보이드0), mp3 요청은 `title.mp3` 1뿐·desired `title`·재생 title 1; 보이드 선택·사전 로딩 뒤에도 `void.mp3` 0·title 유지 | 통과 |
| 3 | 전투 진입 청크 로딩 중 취소 → 타이틀 음악 정상 복귀 | P1-3(mobile-4x-fast3g): 로딩 화면 `취소하고 타이틀로` 경로, 진입→복귀 **195ms**. 유예 안 재선택이라 `title.mp3` 요청 1회 재사용·디코드 1·재생 1(9,393ms) · `mirror.mp3`는 2,850ms `AbortError`로 본문 중단(디코드 0·재생 0) · 미러 청크는 백그라운드 완료 · 타이머 잔여 0·오류 0·DB 0 | 통과 |
| 4 | 진입 청크 실패·재시도(`?retry=1`) 후 해당 보스 BGM 정상 재생 | P1-4(slowNet): 1차 MirrorBattle 청크 abort → 오류 화면(`role=alert`, 다시 시도·타이틀로 돌아가기·페이지 새로고침, 흰 화면 아님) → **다시 시도** → `…MirrorBattle-CG93XU4u.js?retry=1` 200 → 인트로 → 전투 시작 → 캔버스 마운트 → `mirror.mp3` 1요청·재생 1(9,225ms)·desired mirror. 콘솔은 의도된 실패(`ERR_FAILED`·동적 import TypeError·`[battle-load]` 기록)만, 그 외 오류 0·페이지 오류 0·DB 0 | 통과 |
| 5 | 빠른 보스 변경 시 마지막 보스 음악만 정상 재생 | P1-5(mobile-4x-fast3g, 미러→보이드 30ms 간격): 마지막 보이드 청크 1·중간 미러 청크 0 · 선택 단계 mp3는 title뿐·desired title · 진입 후 `void.mp3` 1요청·재생 1(15,477ms)·mirror/gear/title 재생 0·desired void · 오류 0·DB 0 | 통과 |
| 6 | 미러→타이틀→미러 재입장 BGM 무음 재현 0 | `bgm-scenarios.json`(CMD-005 8종 QA를 이 통합 빌드에 재실행 **61/61**): S1 미러→타이틀→미러 재입장 미러 1회 재생·`mirror.mp3` 1요청 재사용·디코드 1; S2~S8 포함 · S8 RNG 격리 `audioRngIsolationQa` 18/0 | 통과 |
| 7 | 기존 로컬 기록 저장·Web Locks 정상 | `npm test` records 89·recordsWebLocks 197 통과 · `weblocks/result.json` webLocksRecordsQa **45/45**(외부 도메인 0·`/rest/v1/**` 0) · `multitab/result.json` multiTabRecordsQa **8/8** — 모두 이 통합 빌드에서 실행 | 통과 |
| 8 | `public/audio/*` 음원 SHA-256 불변(특히 `mirror.mp3` `dac87311…`) | P1-8 (`public`·`dist` 동일): title `280d1dba…1fc06`, chrono `244c7506…cb3f0f`, gearknight `26bad07e…9bc7`, void `649d5956…4a`, mirror **`dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd`**(950,482B) = Beta 6.2.2 기준선 | 통과 |

**8항목 통과 → `Beta 6.2.4` 최종 후보(후보 B + BGM P0+P1) 확정.**

## 5. P2 — 장시간 오디오 상태 (desktop, 타이틀↔미러 인트로 **25회 왕복**, `integration.json` §p2)

| 항목 | 측정 | 판정 |
|---|---|---|
| 재생 누락 | mirror 25회·title 26회 시작(50회 전환 모두), 회차 중앙값 458ms·최대 585ms | 통과 |
| 다운로드/취소/재시도 타이머 | 종료 후 잔여 0 · 추적 타이머 50개(페이드 정리 1050ms) 전부 실행·미종료/미취소 0 · 피크 5(진행 중 페이드만) · 정착 후 전환만이라 700ms 유예 타이머는 P0/P1에서 검증 | 통과 |
| `AudioBufferSourceNode` 정리 | 시작 51 · stop 50 · **disconnect 50** · 활성 1 · stop 뒤 disconnect 미완 **0** | 통과 |
| 활성 오디오 노드 | 5·12·25회차 모두 **4개**(gain 3 = master·bgmBus·현재 페이드 / bufferSource 1 = 현재 곡)로 고정(누적 0) | 통과 |
| 이전 곡 버퍼 보유 | 디코드 51회 → 강제 GC 후 `FinalizationRegistry` 회수 50 → 보유 **1**(현재 곡; 정책상 의도된 "현재 곡 1개" 캐시만) | 통과 |
| 힙 | CDP GC 후 3.34MB → 5회 3.99 → 12회 4.39 → 25회 4.46MB(+1.09MiB, 12회차 이후 평탄) | 통과 |
| 음소거 토글 | 설정 모달 '전체 소리 끄기/켜기': muted true→false · running·desired title 유지 · 추가 재생 0 | 통과 |
| 탭 숨김·복귀 | headless Chromium에서 `bringToFront`로 실제 `hidden`이 되지 않아 **`visibilityState` 재정의 + `visibilitychange` 이벤트로 모사**(한계): 복귀 시 `init()` 실행에도 추가 재생 0·desired title·running·타이머 잔여 0 | 통과(모사) |
| 기타 | 미러 청크 재요청 0(모듈 캐시) · 콘솔/페이지 오류 0 · DB 0 | 통과 |

## 6. 정적·전체 검증 (`fff9f0d`)

| 검사 | 결과 |
|---|---|
| `npm run typecheck` | 통과 |
| `npx eslint src` | 0 errors (기존 `BossBattle.tsx:1234` warning 1) |
| `npm test` | **22스위트 5,783검사 통과** (기존 5,644 + `soundBgm` **139**) |
| `npm run test:frame-pacer` | 64/64 |
| `vite build` | 성공(§2) |
| `audioRngIsolationQa` | 18/0 (+ mirror 6/0) — `audio-rng-isolation/result.json`, `audio-rng-isolation-mirror/result.json` |
| `scripts/bgmIntegrationCmd006Qa.mjs` | **48/48** — `integration.json` |
| `scripts/bgmLoadingFixQa.mjs` (CMD-005 8종) | **61/61** — `bgm-scenarios.json` |
| `scripts/webLocksRecordsQa.mjs` | 45/45 — `weblocks/result.json` |
| `scripts/multiTabRecordsQa.mjs` | 8/8 — `multitab/result.json` |

증거 경로: `docs/data/bgm-integration-cmd006/` (`integration.json`, `bgm-scenarios.json`, `audio-rng-isolation/`, `audio-rng-isolation-mirror/`, `weblocks/`, `multitab/`).

재현 명령(통합 worktree):

```bash
export PATH=/workspace/.node/node-v22.14.0-linux-x64/bin:$PATH
export PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers
export LD_LIBRARY_PATH=/workspace/syslibs/usr/lib/x86_64-linux-gnu:/workspace/syslibs/lib/x86_64-linux-gnu:/workspace/syslibs/usr/lib:/workspace/sysroot/lib:/workspace/sysroot/usr/lib/x86_64-linux-gnu
npm run build
node scripts/bgmIntegrationCmd006Qa.mjs --dir dist --out docs/data/bgm-integration-cmd006/integration.json
node scripts/bgmLoadingFixQa.mjs --dir dist --out docs/data/bgm-integration-cmd006/bgm-scenarios.json
QA_DIST=$PWD/dist QA_OUT=docs/data/bgm-integration-cmd006/weblocks QA_PORT=4641 node scripts/webLocksRecordsQa.mjs
QA_OUT=docs/data/bgm-integration-cmd006/multitab QA_PORT=4642 node scripts/multiTabRecordsQa.mjs
QA_OUT=docs/data/bgm-integration-cmd006/audio-rng-isolation QA_PORT=4631 node scripts/audioRngIsolationQa.mjs
QA_OUT=docs/data/bgm-integration-cmd006/audio-rng-isolation-mirror QA_PORT=4632 QA_BOSSES=mirror node scripts/audioRngIsolationQa.mjs
```

## 7. 미검증·한계

- Android/iOS 실기기·사람 청취 0회, Firefox/WebKit 미검증 — 모든 수치는 headless Chromium 서버 모사 참고값.
- P0-B 브라우저 검증은 대표 간격(653ms/718ms)이며 1ms 경계 자체는 단위 테스트(699/701)가 담당.
- P2 탭 숨김·복귀는 실제 탭 전환이 아니라 `visibilitychange` 이벤트 모사(headless에서 `bringToFront`로 `hidden` 미발생).
- P2 버퍼 회수는 `FinalizationRegistry` + 강제 GC 참고값(강제 GC 전 회수 지연 가능). 힙 수치는 V8 힙 기준이며 AudioBuffer PCM은 별도 영역일 수 있음.
- P2 25회 왕복은 비제한 desktop에서 수행(느린 망 5회 프로브 수치는 CMD-005 문서 참조).
- P1-4 콘솔 오류는 의도적으로 주입한 청크 실패(네트워크 abort)에 한정해 허용.

## 8. GPT 최종 검수 (스레드 `6b1fcada-cb04-83e8-9c81-6d29bca0c854`, 전문은 `docs/GPT_TO_PICKLE.md`)

- 판정: **CLOCK TOWER — CMD-20261224-006 최종 검수 / 통합 최종 후보 합격** — *"후보 B + BGM P0 + P1 통합 후보를 최종 배포 가능한 기술 후보로 확정할게."* 검수표 11항목 합격(700ms 취소 경계·취소 후 동일 곡 재요청·오래된 Promise의 신규 작업 삭제 방지·디코딩 완료와 취소 경쟁·BGM 폴백 및 재생 의도 유지·보스 사전 로딩과 BGM 분리·전투 청크 실패 및 복구·재입장 BGM 무음 해결·장시간 반복 전환 및 노드 정리·Web Locks·기존 기록 유지·기존 음원 보존) / 실제 모바일·사람 청취는 미검증 유지.
- identity 가드를 제거했을 때 단위 테스트가 실제로 실패한 점을 탐지력 증거로 평가. 오디오 메모리: 관측 범위에서 지속 누수 징후 없음(단, 강제 GC·FinalizationRegistry 결과만으로 모든 환경의 무누수를 보장하지는 말 것).
- **배포 방식 최종 결정: 통합 Beta 6.2.3 직접 배포 권장** — Beta 6.2.3 후보 B가 아직 라이브 미배포라는 전제에서 코드 최적화 + BGM P0+P1을 한 번에 **Beta 6.2.3**으로 배포 권장(1회 배포). *"기존 후보 B에 대한 배포 승인과 통합 후보에 대한 배포 승인은 범위가 다르므로 승찬님에게 통합 배포 범위를 다시 명시하고 승인받아야 해."* 순차 유지 시 기존 계획대로 6.2.3 → 6.2.4도 가능.
- **통합 Beta 6.2.3 권장 패치노트** 「Beta 6.2.3 — 게임 로딩 및 사운드 성능 개선」: 게임 성능 3항(필요한 보스 전투 코드만 단계적 로딩·선택 보스 전투 코드 사전 준비·불러오기 실패 복구) + 사운드 안정성 3항(재진입 BGM 무음 수정·불필요한 배경 음악 다운로드 감소·느린 네트워크 효율 개선) + 기존 콘텐츠 유지 "보스 공격 패턴, 난이도, 기존 음원 및 기록 저장 방식은 변경되지 않았습니다."
- **CMD-20261224-007 — BossPortrait 의존성 분리 최적화** 지시: 최종 배포 후보와 분리된 새 로컬 실험 브랜치. P0 타이틀-전투 엔진 의존성 분리(초상화 전용 그리기 함수 분리·공통 그리기 함수는 작은 공용 모듈·렌더러 복제 금지·외형/애니메이션 보존·판정 수치 불변), P1 `mirrorBattleFlow` 분리(별도 커밋·타이틀 필요 메타데이터만), P2 목표 초기 JS 15% 이상 추가 감소(약 276.1KB 추정)·PC 1280px/모바일 320px 동일 스크린숏 비교·실효 없으면 미채택.
- 최종 확정: 통합 후보 `fff9f0d` 기술 검수 합격. **승찬님 승인 시 통합 Beta 6.2.3 직접 배포 권장.** 다음 로컬 작업은 BossPortrait 및 타이틀 의존성 경량화.
