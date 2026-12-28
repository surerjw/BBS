# 크로노 검격 위험 범위 시각화 및 판정 정합성 개선 — CMD-20261225-031 (P0~P4)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 작성일: 2026-12-28 (Asia/Seoul)
- 기준: 라이브 **Beta 6.4.2 `7198bc0`** · `origin/main` **`152c6c6`** (`git fetch origin` 변동 0) · 로컬 브랜치 `tmp/chrono-blade-visibility-cmd031`(CMD-030 로컬 문서 커밋 `4be6780`까지 포합) · worktree `/workspace/BBS_chrono_blade_visibility_cmd031`
- 작업 대상: **BAL-01 단독** — 크로노 검격 위험 범위 시각화(렌더링 전용) · **출시 후보 Beta 6.4.3 (PATCH) · 버전 표기/패치노트 미반영 · 로컬 커밋만(원격 push/머지/배포 0)**
- 지시: GPT `CMD-20261225-031` (`docs/GPT_TO_PICKLE.md` 하단 · 원문 `docs/data/cross-boss-balance-cmd030/gpt_review_cmd030.txt`)
- 산출물:
  - 문서 `docs/CHRONO_BLADE_VISIBILITY_CMD031_20261228.md`
  - 원자료 `docs/data/chrono-blade-visibility-cmd031/` — `p0/baseline-p0.json` · `capture/{baseline,a,b}/` · `compare/baseline-vs-{a,b}.json` · `ab/`(A/B 합성·diff 히트맵·모바일 뷰 비교) · `gate.json`
  - 하네스 `scripts/chronoBladeVisibilityCmd031P0.ts` · `scripts/chronoBladeCmd031Capture.mjs` · `scripts/chronoBladeCmd031Compare.mjs` · `scripts/chronoBladeCmd031Compose.mjs`
  - 영구 회귀 `tests/chronoBladeVisibilityCmd031.test.ts` (277건 · `npm run test:chrono-blade-cmd031`, `npm test` 체인에 추가)

> **요약 (결론 먼저)**
> 1. **채택 후보 = B안**: 기존 **26px 중심 띠는 기준선과 픽셀 동일**하게 유지하고, 양쪽 **±13~±19px(6px)**에 저강도 금빛 여유 띠(고정 알파 0.18)와 **±19px 경계선**(1px · 알파 0.6 · `#fde68a`)을 렌더링 전용으로 추가. **`l.width`(26)는 그대로, `BossBattle.tsx` 충돌 판정 0줄 변경**. A안(전체 26→38px)도 명확했으나 영역·중량이 커지고 기존 26px 정체성을 바꾸므로 B안을 자가 추천·채택.
> 2. **P0 기준선 재현 통과**: 경고선 표시 반폭 **13px** vs 판정 반폭 **19px**. 중심선 수직 거리 **12.99/13/13.01/18.99px=피격, 정확히 19px=판정 밖(엄격 미만 `<`)**, 19.01px=판정 밖(4방향 h·v·d1·d2 · 실제 BossBattle `damagePlayerRef` 피해 2 확인). 경고 T프레임 → 발사 1f(onStrike 1회) → 잔광 **14f**(timer 0..−13, −14부터 미표시).
> 3. **동일 시드·동일 tick 비회귀**: 19개 시나리오 **79캡처**에서 기준선 vs B **게임 상태 JSON 100% 일치 · 시나리오 상태 digest 100% 일치(19/19)** · 표시 영역(미발사 경고 띠 ±19px+AA 2px) **밖 픽셀 변화 0** · 발사/잔광/지연 프레임 픽셀 변화 0. 다른 3보스(기어·보이드·미러) 캡처는 **바이트 단위 픽셀 변화 0**. A안도 4시나리오 24캡처에서 상태·digest 일치·영역 밖 0.
> 4. **게이트 통과**: **30스위트 6,620건**(기존 29스위트 6,343 + 신규 277) · `frame-pacer` 64/64 · typecheck 0 · `eslint src` 0 errors(기존 warning 1) · 전체 eslint 120 problems(기준선 동일) · env-less build `index-CUeTyVM7.js` 288,995 B / 지연 청크 `BossBattle-CPbzVbCi.js` 35,766 B(기준선과 같은 바이트 수) · 음원 5트랙 SHA 불변 · DB 요청/쓰기 0 · 원격 push/머지/배포 0 · Glitch/Root 0.
> 5. **자동 검증 한계**: headless Chromium 소프트웨어 래스터 기준이다. 광과민 안전성·사람의 실가독성·실기기·Firefox/WebKit·하드웨어 GPU는 **보장/미검증**이며 사람 직접 플레이 확인 항목으로 남긴다.

---

## 0. 방법·범위·경계

- **격리 worktree·로컬 구현만**: `/workspace/BBS_chrono_blade_visibility_cmd031` · 브랜치 `tmp/chrono-blade-visibility-cmd031`. 기존 worktree 무수정. `origin/main` push·머지·배포 0. 버전 표기(`Beta 6.4.3`)·패치노트 반영 0.
- **변경 범위**: `src/game/render.ts` `drawBlades()`의 **경고(`!l.fired`) 분기만** `+36 −1`줄. `src/components/BossBattle.tsx` **0줄**(충돌 판정 무변경), `src/game/bullets.ts`·`types.ts` 0줄, `public/` 0줄. `package.json`은 테스트/리포트 스크립트 2개 추가·`test` 체인 append만.
- **판정 무변경 원칙**: `l.width`(전부 26)를 26→38로 바꾸지 않았다. 렌더링 전용 상수 `BLADE_HIT_MARGIN = 6`을 더한 `centerWidth / 2 + margin`(19px)을 그리기에만 사용한다. 충돌은 기존 `const half = l.width / 2 + 6`(19px) · 엄격 미만 `< half` 그대로다.
- **동일 tick 비교 방법**: env-less 빌드 3종(기준선 `152c6c6`·후보 A·후보 B)을 각각 정적 서버로 제공하고, 가상 rAF 60Hz + 가상 시계(`setTimeout`/`Date.now`) + 고정 시드 `Math.random`으로 같은 시드·같은 tick을 캡처했다(`scripts/chronoBladeCmd031Capture.mjs`). 캔버스는 480×480 PNG `toDataURL` + RGBA SHA-256, 상태는 원시 `stateRef` 스냅샷·프레임별 압축 상태 해시(digest)다. `/rest/v1/**` 요청은 기록·차단(운영 DB 요청 0·쓰기 0).
- **픽셀 차이 정의**: premultiplied 채널 차(색×alpha/255·alpha) 최댓값. **허용 마스크** = 그 시점 미발사 경고 검격의 중심선 수직 거리 `≤ (19 + 2)px`(판정 반폭 19 + AA 여유 2px, 대각선 포함). 발사·잔광 검격은 허용 마스크에 넣지 않았다(변경 0이어야 함).
- **근거 한계**: 자동 픽셀·상태 계측은 **사람 시각·광과민 안전 보장이 아니며**, 가상 rAF 캡처는 실기기 실프레임 측정이 아니다.

---

## 1. P0 — 기존 검격 경계 재현 (수정 전 기준선)

원자료 `docs/data/chrono-blade-visibility-cmd031/p0/baseline-p0.json` (기준선 소스에서 `drawBlades`·`stepBlades`·`spawnAttack` 실제 실행 · 브라우저 실제 `BossBattle` 피해 검증은 `capture/{baseline,b}/result.json`의 `boundary-real`·`hit-invuln-shake`).

### 1-1. 4방향 표시·판정 좌표 (수정 전)

| 방향 | 표시 선분 좌표(480×480) | 표시 경고 띠 | 판정 반폭 | 비고 |
|---|---|---|---|---|
| 수평 `h` | `(0, pos)→(480, pos)` (`pos` 예: 240) | `lineWidth 26`(반폭 **13px**, 알파 0.5 `#fbbf24`) | **19px**(전체 38px) | `Math.abs(y − pos) < half` |
| 수직 `v` | `(pos, 0)→(pos, 480)` | 동일 | 19px | `Math.abs(x − pos) < half` |
| 대각 `d1` | `(0,0)→(480,480)` | 동일 | 19px | `Math.abs(y − x) / √2 < half` |
| 대각 `d2` | `(480,0)→(0,480)` | 동일 | 19px | `Math.abs(x + y − 480) / √2 < half` |

- 표시는 `src/game/render.ts`의 `drawBlades()`(파일 437행 · 기준선), 충돌 판정은 `BossBattle.tsx`의 `stepBlades(s.boss.blades, ...)` 콜백(1030~1045행 · `const half = l.width / 2 + 6;` 1034행). **CMD-030 문서 보완 ① 반영.**
- 표시 좌표·방향·길이는 예고선과 판정 중심선이 정확히 일치한다(위치 오류 없음). 차이는 **폭(반폭 13 vs 19px = ±6px)**뿐이다.

### 1-2. 중심선 수직 거리별 판정 (엄격 미만 비교)

기준선 P0(Node 공식 계산)과 **실제 `BossBattle` 피해 검증**(`boundary-real` — 실제 `stepBlades` onStrike → `damagePlayerRef.current(2)` 실행, hp 5→3이면 피격)이 모두 일치했다.

| 중심선 거리 | 12.99px | 13px | 13.01px | 18.99px | **19px** | 19.01px |
|---|---|---|---|---|---|---|
| 공식 기대(h·v·d1·d2) | 피격 | 피격 | 피격 | 피격 | **판정 밖** | 판정 밖 |
| 실제 BossBattle hp(5→) | 3 | 3 | 3 | 3 | **5(무피해)** | 5(무피해) |
| 실제 피해(피격 시) | 2 · invuln 89 | 2 | 2 | 2 | 0 | 0 |

- 충돌 판정은 `Math.abs(...) < half` **엄격 미만**이므로 수학적으로 19.0 이상은 판정 밖이다. **CMD-030 문서 보완 ② 반영.**
- `h`·`v`·`d1`은 19.0이 이진 부동소수로 정확히 표현되어 **19px→false(판정 밖)**가 그대로 재현된다. `d2`는 `|x+y−480|/√2`에서 480 뺄셈 정밀도로 19.0 정확히 표현할 수 없어, **19 이상 최소 표현값 19.000000000000032→판정 밖(false)**, 그 바로 아래 표현값 18.999999999999993은 피격(true)임을 기록했다(양쪽 부호 동일).
- **무적 구분**: 같은 중심선 피격 조건에서 `invuln=90`이면 hp 5 유지(피해 0)이고 invuln만 감소했다(invulnProbe: hpBefore 5→hpAfter 5 · invulnAfter 89).
- **히트스톱 구분**: `fx.freeze=5` 주입 시 5프레임 동안 검격 timer가 2에 정지하고 피해 0, freeze가 0이 된 다음 프레임에 timer 2→1, 그다음 프레임에 timer 0 발사 → hp 5→3. 즉 히트스톱은 판정 자체가 아니라 시간 진행을 멈춘다.

### 1-3. 타임라인(경고 → 발사 1f → 잔광 14f)

`stepBlades` 실제 실행 + `drawBlades` 기록 컨텍스트로 측정(기준선·후보 B 동일).

| 시작 timer T | 발사 step | onStrike 횟수 | 경고 그리기 | 발사 후 그리기 | 첫 무표시 step | 발사 후 표시 timer |
|---|---:|---:|---:|---:|---:|---|
| 54 | 54 | 1 | 53f | **14f** | 68 | 0, −1, …, −13 |
| 46 | 46 | 1 | 45f | 14f | 60 | 0..−13 |
| 38 | 38 | 1 | 37f | 14f | 52 | 0..−13 |
| 30 | 30 | 1 | 29f | 14f | 44 | 0..−13 |

- 게임 루프에서는 스폰 프레임에 같은 프레임 `stepBlades`가 1회 감소하므로, 스폰 프레임부터 발사 프레임까지 T프레임이다.
- 실제 공격 판정은 **발사 프레임 1f**(onStrike 1회, 피해 2)뿐이고, 발사 후 `timer > −14`인 **14프레임(timer 0..−13)**은 잔광 표시만 있고 추가 판정이 없다. `timer ≤ −14`부터 `drawBlades`는 아무것도 그리지 않는다(기준선·후보 픽셀 변화 0).

### 1-4. 난이도·단계별 spawnAttack('blades') 표본(고정 시드)

| 난이도 | S1 | S2 | S3 | S4 |
|---|---|---|---|---|
| 쉬움 | n1 · timer 52 · v | n2 · 44 · v | n2 · 36 · h/v | n2 · 30 · v/h |
| 보통 | n2 · 52 · h | n3 · 44 · h/v | n3 · 36 · v/h | n4 · 30·34 · v/h/**d1** |
| 어려움 | n2 · 52 · v/h | n3 · 44 · v/h | n4 · 36·42 · h/v/**d1** | n4 · 30·34 · v/h/**d1** |
| 불가능 | n3 · 54/90/126 · h/v/**d1** | n3 · 54/90/126 · h/v/d1 | S3+ 연속 2~3선(대각은 웨이브에 따라) | 연속 3선+대각(홀수 웨이브) |

- 모든 스폰의 `width=26` 유지. 경고 지속은 스테이지·난이도에 따라 30~126f(실제 관측 최소 30). 최대 동시 경고 4선(불가능 폭주·무한 후기 3~4선).
- 연출 ON/OFF: `clocktower.settings.v1.screenEffects=false` 컨텍스트에서 블레이드·UI·상태가 동일하게 진행됨을 `effect-off` 시나리오로 확인(피격 흔들림·플래시만 미발생). 흔들림 구간은 `hit-invuln-shake`(피격 frame: fx.shake 8 / flash 5 → 2·4·8프레임 뒤 감소)에서 캡처. 복수 검격 중첩은 `endless-early`(동시 3선)·`diff-impossible` rampage(4선 중첩)·`edge-corner`(h·v·d1·d2 4선)에서 확인.

### 1-5. CMD-030 문서 보완 4건 정리 (같은 브랜치에서 `docs/CROSS_BOSS_BALANCE_REVIEW_CMD030_20261228.md` 수정)

1. **검격 표시 함수 위치**: 표시는 `src/game/render.ts drawBlades()`, 충돌 판정은 `BossBattle.tsx` `stepBlades` 콜백(§2-1 #2·§5-2·§1-6 #5).
2. **엄격 미만 비교**: 19px 정확히는 판정 밖(18.99/19/19.01 · d2 1-ulp 보정 포함, §1-6 #6).
3. **보이드 폭주 1,494f**: 설계 = 예열 120 + 본편 1,374 = 1,494f. 실제 실행 관측(`rampageTimeline`) = 예열 관측 119f + 본편 1,374f = 1,493 진행 + 초기 표본 tick 0 = `totalFrames 1,494` 표본 · 히트스톱 7f 포함 `withHitstopFrames 1,501`. 원 보고의 “119 + 1,374 = 1,494” 산술 불일치를 구분 기록(§1-2·§3-2·§1-6 #7).
4. **미러 폭주 99.96% 정의**: `100 − fixedSafePct(0.04%)`이며 fixedSafePct는 **창 전체 1,440f 동안 한 번도 피해 격자(2.6px 셀)에 닿지 않은 셀 비율** → 99.96%는 **창 전체 누적(합집합) 위협**이고 순간 최대 위협이 아니다. 순간 압박은 순간 최소 빈 원 72px·40px 지속 통로 5/5 별도(§1-2·§3-2·§4-1·§1-6 #8).

---

## 2. P1 — 렌더링 후보 A/B 동일 tick 비교 및 채택

### 2-1. 구현(렌더링 전용 · `l.width` 불변 · 충돌 0줄)

- **후보 A** (`commit ef22345`에 보존): 경고 띠 `lineWidth`를 렌더링에서만 `l.width / 2 × 2` → **38px**로 확대(알파 0.5·`#fbbf24`·점선·눈금 유지). 발사·잔광 분기 무변경.
- **후보 B(채택)** (`commit 5854e09`): 경고 띠 그리기 순서를 다음처럼 추가·유지한다.
  1. **양쪽 6px 여유 띠**: 폭 6px · 오프셋 ±16px(±13~±19px 구간) · `#fbbf24` · **고정 알파 0.18** (두 평행선).
  2. **±19px 경계선**: 폭 1px · 오프셋 ±19px · `#fde68a` · **고정 알파 0.6** (두 평행선).
  3. **기존 26px 중심 띠**: 폭 26px · 알파 0.5 · `#fbbf24` — **기준선과 같은 값·같은 순서**.
  4. 기존 점선 중심선(대시 10,8·폭 2·알파 0.9)과 진행 눈금(±9px 끝 길이 2px) 유지.
- 추가 점멸·시간에 따른 투명도 변화·고휘도 그림자(shadowBlur)·잔광으로 오해할 표시는 넣지 않았다. 경고 분기 `shadowBlur=0`, 알파·폭은 타이머와 무관하게 고정(§3-2 stability).

### 2-2. 동일 tick 비교 이미지·diff (A/B 보존)

- 3패널 합성(기준선 | A | B): `docs/data/chrono-blade-visibility-cmd031/ab/ab-*.png` (practice-basic spawn/mid/prefire · endless-early spawn-3lines/prefire-diag · edge-corner 4방향 · mobile-320 spawn)
- 기준선→B diff 히트맵(5배 강조): `docs/data/chrono-blade-visibility-cmd031/ab/diff-b-*.png` — 변경 픽셀은 **경고 띠 ±13~±19px 여유 띠와 ±19px 경계선에만** 분포.
- 모바일 뷰 비교(320/390 · 기준선 vs B): `ab/view-baseline-vs-b-mobile-320-{spawn,strike}.png`, `view-baseline-vs-b-mobile-390-{spawn,strike}.png` · 후보 B 단독 뷰 스크린숏 `capture/b/mobile-320-*-view.png` · `capture/b/mobile-390-*-view.png`.

### 2-3. 후보별 장점·단점·성능·판독

| 항목 | 후보 A (전체 38px) | 후보 B (26px 중심 + ±6px 여유 + ±19px 경계) |
|---|---|---|
| ±19px 위험 경계 판독 | 전체 띠가 두꺼워 한눈에 들어옴 | 중심 띠 바깥 **얇은 경계선(1px·0.6)** + 저강도 여유 띠로 경계가 또렷 |
| 기존 외형·정체성 | 26px→38px로 중심 띠 자체가 바뀜 | **기존 26px 중심 띠 기준선과 픽셀 동일**(stability center 픽셀 133,106,35 동일) |
| 화면 점유·탄막 가림 | 경고 면적 약 46% 증가(26→38px) | 증가분은 ±6px 여유 띠(알파 0.18)뿐 |
| 모바일 320/390 | 매우 굵게 보임 | 축소 표시에서도 경계선 판독 가능(뷰 비교 이미지) |
| 동일 tick diff(기준선 대비) | practice-basic 3경고 캡처 합 50,134px · maxΔ 180 | 55,259px · maxΔ 197 (모두 허용 마스크 내, 영역 밖 0) |
| 렌더 성능(소프트웨어 Chromium) | 기준선 대비 호출 소폭 증가 | practice 1.90ms/f(기준 1.92) · dense 0.26ms/f(기준 0.26) · 프레임 캔버스 호출 1,633→1,669(+2.2%) |
| 단점 | 기존 시인성·색면·탄환 대비를 과하게 바꿈, 여유보다 통짜 확대 | 여유 띠(0.18)는 A보다 옅어 “저강도”로 보임 — 경계선이 경계를 보완 |

- **자가 추천·채택: B안.** CMD-031 원문의 우선 권장(B안)과 일치하며, “기존 경고 애니메이션·색상 정체성 유지 + 실제 위험 경계 명확 판독”을 동시에 만족한다. A안은 더 명확하다고 보긴 어려웠다(중심 띠 변경·면적 증가·모바일에서 두꺼움). C안(판정 19→13px 축소)은 미채택(지시대로 미실시).
- **시각 안정성**: `stability` 시나리오 — 경고 14연속 프레임에서 표본 픽셀(중심·여유 ±16px·경계 ±19px) 모두 **고유값 1개(프레임 간 변동 0)**. 기준선 margin 표본 RGB `14,21,35` → B `57,52,35`(여유 띠), 경계 표본은 B에서 금빛 상승(AA 포함). **신규 점멸·반복 전환 0**(알파·폭 고정, shadowBlur 0).
- **한계**: 저강도 여유 띠(알파 0.18)는 사람 눈·모니터·야외 시인성에 따라 정도 차이가 있을 수 있다. 자동 픽셀 계측은 사람 가독성·광과민 안전을 보장하지 않는다.

---

## 3. P2 — 외형·판정·게임성 비회귀 검증

### 3-1. 동일 시드·동일 tick 캡처 매트릭스 (기준선 vs B · `compare/baseline-vs-b.json`)

| 시나리오 | 범위 | 캡처 | 상태 일치 | 영역 밖 변화 | diff 픽셀 합계 | maxΔ | 비고 |
|---|---|---:|---:|---:|---:|---:|---|
| practice-basic | 검격 연습(보통·기본형) | 8 | 8/8 | 0 | 55,259 | 197 | h·v · spawn→발사→잔광→소멸→2번째 웨이브 |
| practice-enhanced | 검격 연습(어려움·강화형) | 4 | 4/4 | 0 | 28,272 | 188 | d |
| diff-easy | 쉬움 일반(2단계+) | 5 | 5/5 | 0 | 43,166 | 138 | 자동 반격으로 도달 |
| diff-normal | 보통 일반(4단계 대각) | 4 | 4/4 | 0 | 69,146 | 151 | mixed d1 대각 |
| diff-hard | 어려움 일반(3단계 대각) | 4 | 4/4 | 0 | 68,363 | 132 | h/v/d1 |
| diff-impossible | 불가능 3·4단계 + 최종 폭주 + 최종 조합 | 12 | 12/12 | 0 | 199,740 | 194 | rampage-start/spawn/mid/strike/overlap/final-combo |
| endless-early | 무한 1사이클 4단계 (동시 3선) | 9 | 9/9 | 0 | 116,073 | 137 | h·v·d1 동시 예고→순차 발사 |
| endless-late | 무한 13사이클 2단계 [B,C,D] | 5 | 5/5 | 0 | 95,214 | 206 | 30,127 tick 도달(자동 반격+무적 강제) |
| effect-off | 화면 연출 OFF | 5 | 5/5 | 0 | 41,084 | 190 | screenEffects=false |
| hit-invuln-shake | 피격·무적·히트스톱·흔들림 | 7 | 7/7 | 0 | 14,152 | 188 | 피격 8/5 → 감소, 무적 무피해, freeze 5f |
| edge-corner | 아레나 가장자리·모서리·4방향 중첩 | 1 | 1/1 | 0 | 25,111 | 185 | 합성 4선 주입(실제 렌더 파이프라인) |
| mobile-320 | 320×568 dpr2 (캔버스 288×288 CSS) | 6 | 6/6 | 0 | 49,558 | 190 | 캔버스 4 + 뷰 스크린숏 2 |
| mobile-390 | 390×844 dpr2 (캔버스 358×358 CSS) | 6 | 6/6 | 0 | 63,306 | 188 | 캔버스 4 + 뷰 스크린숏 2 |
| cross-gearknight | 기어 나이트 보통 진입 90f | 1 | 1/1 | 0 | **0** | **0** | 바이트 동일 |
| cross-void | 보이드 보통 진입 90f | 1 | 1/1 | 0 | **0** | **0** | 바이트 동일 |
| cross-mirror | 미러 보통 진입 90f | 1 | 1/1 | 0 | **0** | **0** | 바이트 동일 |
| boundary-real | 실제 BossBattle 경계·무적·히트스톱 | 0(데이터) | 동일 | 0 | — | — | 4방향×거리×양측 56회 프로브 + 무적·히트스톱 |
| stability | 경고 14연속 프레임 픽셀 안정성 | 0(데이터) | 동일 | 0 | — | — | 표본 전부 변동 0 |
| perf | 렌더링 성능 | 0(데이터) | 동일 | — | — | — | 기준 1.92→B 1.90ms/f |
| **합계** | **19 시나리오** | **79** | **79/79** | **0** | — | — | **digest 19/19 일치** |

- **게임 상태 digest**: 모든 시나리오의 최종 프레임 상태 해시(`frames:chars:rolling:sha256`)가 기준선과 B에서 **19/19 완전 일치**. 캡처별 상태 JSON도 79/79 일치(불릿 좌표·속도·검격·카운터·연출·사이클/단계 포함).
- **픽셀 변화 위치**: 모든 비-뷰 캡처에서 diff 픽셀은 허용 마스크(미발사 경고 검격 ±19px+AA 2px) 안에만 존재(**영역 밖 0**). **발사·잔광·소멸 프레임 diff 0**(예: practice-basic strike/fade/last-visible/expired · diff-easy strike/fade · endless-early strike-diag/last-visible · hit-invuln-shake 전 픽셀 0 · 모바일 뷰 strike 0).
- **복수·중첩**: `endless-early` 동시 3선(h·v·d1), `diff-impossible` rampage overlap 4선(h·v·h·d2), `edge-corner` h·v·d1·d2 4선 모두 영역 밖 0·상태 일치.
- **가장자리·모서리**: `edge-corner` — h pos=14(상단 14px), v pos=466(우측 가장자리)와 대각 2종이 화면 끝에서 잘림. 기준선/B 모두 동일한 클리핑, 영역 밖 변화 0.
- **무한 초/후기**: 초기(1사이클 4단계 동시 3선)와 후기(13사이클 2단계, 30,127 tick) 모두 동일 digest·영역 밖 0. 무한 후기는 자동 반격 + 매 프레임 무적 강제로 도달한 **장면 재현용** 실행이며 자연 생존 검증이 아니다.
- **모바일 320/390**: 뷰포트 `scrollWidth == innerWidth`(320/390) · 세로 넘침 0 · 캔버스 CSS 288×288(320) / 358×358(390) · dpr 2 · 콘솔/페이지 오류 0. 뷰 스크린숏에서 ±19px 경계선이 축소 후에도 구분됨(사람 판독은 아래 미검증).
- **4보스 교차**: `drawBlades`는 `BossBattle.tsx`에서만 호출(다른 3보스 파일 미사용) · 다른 3보스 보통 진입 90프레임 캡처 픽셀 diff 0·digest 일치 · 전체 단위 30스위트 통과.
- **A안 비교**: 기준선 vs A — 4시나리오 24캡처 상태 24/24·digest 4/4 일치·영역 밖 0·maxΔ 186(`compare/baseline-vs-a.json`).

### 3-2. 판정·타이밍·난이도 변경 0 확인

- `git diff 152c6c6 -- src`: `src/game/render.ts`만 `+36 −1`(drawBlades 경고 분기). `BossBattle.tsx`·`bullets.ts`·`types.ts` diff **0줄**. `public/` 0줄.
- 실제 BossBattle `boundary-real` 프로브가 기준선·B에서 **동일한 피격/무피해 결과**(4방향×양측·거리 0~19.01)와 동일 히트스톱 프레임(5f 정지→발사→피해 2)을 기록.
- `hit-invuln-shake`: 피격 hp 5→3·invuln 89·shake 8·flash 5, 무적 hp 5 유지·invuln 39, 히트스톱 5프레임 정지 후 발사. 기준선과 완전 동일.
- 탄환·피해량·난이도·스폰·예고 시간·발사 시점·잔광 조건 변경 0(테스트 277건이 `l.width=26`·`half + 6`·발사/잔광 알파·타임라인을 고정).

### 3-3. 성능 (소프트웨어 Chromium · 가상 rAF · `perf` 시나리오)

| 측정 | 기준선 | 후보 B | 차이 |
|---|---:|---:|---:|
| practice 검격 120f ×6 중앙값 | 1.9246 ms/f | 1.8954 ms/f | −1.5%(동등 이내) |
| 합성 6선 밀집 60f ×4 중앙값 | 0.2592 ms/f | 0.2600 ms/f | +0.3% |
| 프레임 캔버스 호출 수(practice 경고) | 1,633 | 1,669 | +36회(+2.2%, 경고 1선당 stroke 2회 추가) |
| 프레임 캔버스 호출 수(6선 밀집) | 1,585 | 1,693 | +108회 |

- 중대 악화 없음. 실제 하드웨어 GPU·실기기 프레임 시간은 미검증.

---

## 4. P3 — 합격 기준 15항

| # | 항목 | 결과 | 증거 |
|---|---|---|---|
| 1 | 경고 위험 범위 — 중심선 ±19px 판정 경계 표현 | **통과** | 후보 B 중심 띠(26px) + 여유 띠(±13~19px) + 경계선(±19px). 4방향 합성·실게임 캡처 |
| 2 | 충돌 판정 — 기준선과 100% 동일 | **통과** | `BossBattle.tsx` 0줄 · `boundary-real` 56프로브 기준선/B 동일 · 상태 digest 79/79 일치 |
| 3 | 공격 타이밍 — 예고·발사·잔광 변경 0 | **통과** | 타임라인 4종 동일(strike=T, onStrike 1회, 잔광 14f) · 발사/잔광 프레임 픽셀 diff 0 |
| 4 | 공격 구조 — 탄환·피해량·난이도 변경 0 | **통과** | `bullets.ts`·`types.ts` 0줄 · 실제 피해 2·hp 5→3 · 상태 digest 일치 |
| 5 | 게임 상태 digest — 동일 시드·동일 tick 일치 | **통과** | 19/19 시나리오 digest 일치 · 79/79 캡처 상태 JSON 일치 |
| 6 | 방향별 정합성 — 수평·수직·대각 2종 | **통과** | P0 4방향 좌표·거리 검사 · practice/diff/endless/impossible 캡처에 h·v·d1·d2 모두 포함 |
| 7 | 모바일 시인성 — 320·390 경계 구분·넘침 없음 | **통과(자동)** | 뷰 스크린숏 320/390 · scrollWidth=viewport · 경계선 캡처 확인(사람 판독은 미검증) |
| 8 | 시각 안정성 — 신규 반복 점멸·가독성 저하 없음 | **통과(자동)** | stability 14f 표본 변동 0 · 경고 shadowBlur 0 · 고정 알파 · A/B·기준선 비교 |
| 9 | 렌더링 성능 — 데스크톱·모바일 모사 중대 악화 없음 | **통과** | 1.92→1.90 ms/f · dense 0.259→0.260 ms/f · 호출 +2.2% |
| 10 | 4보스 교차 회귀 — 모두 통과 | **통과** | 다른 3보스 캡처 픽셀 diff 0·digest 일치 · 30스위트 통과 · drawBlades 호출처 1곳 |
| 11 | 기존 단위 테스트 — 29스위트 6,343건 유지 + 신규 회귀 | **통과** | 30스위트 6,620건 = 기존 29스위트 6,343 + 신규 277 (분할 실행 누락 0) |
| 12 | frame-pacer — 64/64 | **통과** | `npm run test:frame-pacer` 64건 통과 |
| 13 | 정적 검사·빌드 — typecheck·eslint 0 errors·build | **통과** | typecheck 0 · `eslint src` 0 errors(기존 warning 1) · 전체 120 problems(기준선 동일) · env-less build 성공 |
| 14 | 음원 및 데이터 — 음원 5트랙 SHA 불변·DB 0 | **통과** | 5트랙 public=dist SHA = CMD-030 기준선과 동일 · 하네스 `/rest/v1` 기록 0·쓰기 0 |
| 15 | 출시 격리 — 원격 push·머지·배포 0 | **통과** | 로컬 브랜치 커밋만 · `origin/main` 무변경(152c6c6) · 버전/패치노트 미반영 |

- 자동 검증 통과는 **광과민 안전성·사람의 실제 가독성을 보장하지 않는다**.

---

## 5. P4 — 산출물·커밋·롤백

### 5-1. 로컬 커밋 (`tmp/chrono-blade-visibility-cmd031` · push 0)

| 커밋 | 내용 |
|---|---|
| `4be6780` | (기준 포함) CMD-030 GPT 검수·완료 기록 로컬 커밋 — `152c6c6`에서 fast-forward |
| `143b43f` | `docs(cmd030)` CMD-030 문서 보완 4건 정리 |
| `f620db8` | `tools(cmd031)` P0 기준선 재현·캡처/비교/합성 하네스 · P0 원자료 |
| `ef22345` | `feat(cmd031)` **후보 A** — 경고 띠 전체 26→38px(비교안 보존) + A 캡처/비교 |
| `5854e09` | `feat(cmd031)` **후보 B 채택** — 26px 중심 + ±6px 여유 + ±19px 경계 · 영구 회귀 277건 · 스크립트 |
| (다음 커밋) | `docs(cmd031)` 보고서·원자료(capture/compare/ab/gate) · GPT 검수 기록 |

- **채택 후보와 비교안 분리 보존**: A는 `ef22345` 커밋에, B는 `5854e09` 커밋에 분리되어 있다. A를 배포 후보로 쓰려면 `ef22345`의 `render.ts` 변경을 B 위에 적용하면 되고, 비교 이미지·캡처(`capture/a/`·`ab/`)도 보존되어 있다.

### 5-2. 롤백 기준

- **코드 롤백**: 채택 후보 B 커밋 `5854e09`(및 필요 시 A `ef22345`)를 일반 `git revert`(force 금지). `render.ts`는 `143b43f`/`f620db8` 시점(기준선 `152c6c6`의 `src`와 동일)으로 복원된다. `package.json`은 `5854e09`의 스크립트 추가·`test` 체인 append만 되돌리면 된다(다른 변경 없음).
- **배포 전 상태**: 실제 버전 표기(`Beta 6.4.3`)·패치노트는 아직 반영하지 않았다. CMD-031 GPT 검수 합격 후 별도 릴리스 단계에서 버전·패치노트·게이트를 진행해야 한다.
- **롤백 영향 범위**: `src/game/render.ts` 경고 표시만 원복되며 판정·타이밍·탄환·난이도·저장 스키마·음원·DB는 애초에 변경이 없다.

### 5-3. 파일 목록

- 원자료:
  - `docs/data/chrono-blade-visibility-cmd031/p0/baseline-p0.json` — P0 4방향·거리표·타임라인·스폰 표본·충돌 소스 스니펫
  - `docs/data/chrono-blade-visibility-cmd031/capture/baseline/` (79캡처) · `capture/b/` (79캡처) · `capture/a/` (24캡처 · 보존)
  - `docs/data/chrono-blade-visibility-cmd031/compare/baseline-vs-b.json` · `baseline-vs-a.json`
  - `docs/data/chrono-blade-visibility-cmd031/ab/` — 3패널 A/B 합성 7장 · diff 히트맵 7장 · 모바일 뷰 비교 4장
  - `docs/data/chrono-blade-visibility-cmd031/gate.json` — 게이트·경계·성능·모바일·교차 요약
- 스크립트: `scripts/chronoBladeVisibilityCmd031P0.ts` · `scripts/chronoBladeCmd031Capture.mjs` · `scripts/chronoBladeCmd031Compare.mjs` · `scripts/chronoBladeCmd031Compose.mjs`
  - 재현 예: `npm run report:chrono-blade-cmd031-p0`(기준선 소스에서 실행해야 P0 기준선 재현) · 캡처 `node scripts/chronoBladeCmd031Capture.mjs --dir <dist> --label <label> --out <dir> --scenarios ...` · 비교 `node scripts/chronoBladeCmd031Compare.mjs --base <dir> --cand <dir> --out <json>` · 합성 `node scripts/chronoBladeCmd031Compose.mjs ...`
- 회귀 테스트: `tests/chronoBladeVisibilityCmd031.test.ts` — 277건

### 5-4. 게이트 세부(`gate.json`)

- **테스트**: 30스위트 **6,620건** 전부 통과(기존 29스위트 6,343건 그대로 + 신규 277건). 실행은 shell 300초 상한 때문에 분할 실행 후 전 로그 합산(누락 0).
- **정적 검사**: `npm run typecheck` 0 · `npx eslint src` 0 errors / 1 warning(`BossBattle.tsx:1266` 기존) · `npx eslint .` 120 problems(110 errors·10 warnings, 기준선과 동일 — 신규 TS 파일 경고 0).
- **frame-pacer**: 64/64.
- **빌드**: env-less `npm run build` 성공 · `index-CUeTyVM7.js` 288,995 B(gzip 86,342 B, SHA-256 `4aada014…`) · `BossBattle-CPbzVbCi.js` 35,766 B(gzip 11,796 B, SHA-256 `046379d5…`). 기준선 빌드는 `index-BCrRUHSN.js` 288,995 B(SHA-256 `b9abd258…`) · `BossBattle-Zq64-Zbv.js` 35,766 B(`7094aad4…`). 메인 index 바이트 수 동일, 지연 청크 내용 변경·같은 바이트 수.
- **음원 5트랙 SHA-256**(public=dist, 기준선과 동일): title `280d1dba…` · chrono `244c7506…` · gearknight `26bad07e…` · void `649d5956…` · mirror `dac87311…`.
- **DB**: 모든 시나리오에서 `/rest/v1` 요청 기록 0·쓰기 0. 코드의 DB 관련 부분 0줄.
- **Glitch/Root**: 미사용·미변경(dist index glitch 문자열 0).

---

## 6. 미검증 항목 · 주의

- **자동 검증은 광과민 안전성·사람의 실제 가독성(모니터·휴대폰·야외 시인성)을 보장하지 않는다.** `stability`·`mobile` 캡처는 자동 픽셀 계측이며 사람 판독·의학적 검증이 아니다.
- **실기기·실브라우저 미검증**: Android/iOS 실기기, Firefox/WebKit(미설치), 하드웨어 가속 GPU, 물리 120/144Hz 실프레임. 이번 캡처는 headless Chromium **소프트웨어 래스터** + 가상 rAF다.
- **사람 직접 플레이 미검증**: 후보 B의 실제 체감(여유 띠 0.18의 저강도가 충분히 보이는지, 경계선이 불필요하게 강조되지 않는지), 미러/기어/보이드 완료 판정 등은 승찬님 직접 플레이 영역이다.
- **무한 후기(`endless-late`) 도달**은 자동 반격 + 매 프레임 무적 강제로 13사이클 2단계를 재현한 장면 캡처다. 자연 생존·클리어 확률·난이도 순위 자료가 아니다.
- **d2 대각 19px 경계**는 이진 부동소수에서 19.0을 정확히 표현할 수 없어 1-ulp 위 값(19.000000000000032)으로 판정 밖을 확인했다(수식은 엄격 미만).
- **구 API·브라우저별 캔버스 AA 차이**로 실제 브라우저·GPU에서 픽셀 값이 달라질 수 있다(구조·알파·폭 계약은 테스트로 고정).

---

## 7. 다음 단계

- 이 보고와 원자료를 ChatGPT 스레드(`6b1fcada-cb04-83e8-9c81-6d29bca0c854`)에 전송해 **CMD-031 기술 검수 판정**과 **후보 B 채택 여부 · 다음 CMD(Beta 6.4.3 릴리스 등)**를 받는다.
- GPT 응답은 `docs/GPT_TO_PICKLE.md` 하단에 기록하고, 새 CMD는 착수하지 않고 기록·보고만 한다. 버전 표기·패치노트는 검수 합격 후 별도 릴리스 단계에서 진행한다.

## 8. GPT 검수 결과 (2026-12-28 16:0x KST · 26s · 원문 `docs/data/chrono-blade-visibility-cmd031/gpt_review_cmd031.txt`)

- **판정**: `CMD-20261225-031` **기술 검수 합격 `COMPLETED`** · `TECHNICAL_REVIEW: PASS` · `REPORTED_QA_GATE: 15/15` · 검수 대상 후보 B `5854e09` · 문서 `c444ef5`.
- **P0~P4**: 전 항목 PASS — 실제 BossBattle 피해 검증·엄격 미만 경계 확인(12.99/13.00/13.01/18.99px hp 5→3, 19.00/19.01px hp 5→5, d2 표현값 검사 적절, epsilon·비교 연산자 변경 불필요) · 렌더링 전용 개선·후보 B 선택 적절 · 79/79 상태 일치·19/19 digest 일치 · 보고된 자동 검증 기준 수용 · 독립 비교안·증거 보존 적절. CMD-030 문서 보완 4건 전부 인정.
- **후보 B 최종 채택**: 중심 띠 26px·alpha 0.5 / 양쪽 여유 띠 6px·alpha 0.18 / 경계선 ±19px·1px·`#fde68a` / 판정 폭 38px 변경 없음 · 경계선 1px 두께·AA로 시각적 끝이 수학적 판정 경계보다 약간 바깥에 나타날 수 있음은 시각 안내 허용 오차로 수용 · A안은 비교 이력으로 보존, C안 계속 미채택.
- **Beta 6.4.3 릴리스 후보 승인(`RELEASE_CANDIDATE_ACCEPTED`)** · 패치노트 4항 확정(제목 「크로노 검격 위험 범위 표시 개선」·태그 `시인성 개선`(미지원 시 `수정`)·`YYYY.MM.DD HH:MM KST`·기존 41항목 보존 총 42항목·과장 표현 금지).
- **다음 확정 작업 `CMD-20261225-032` — Beta 6.4.3 최종 검증 및 자율 배포**(게이트 충족 후 배포 · 기준 라이브 Beta 6.4.2 `7198bc0` · 기준 main `152c6c6` · 채택 후보 B `5854e09` · 문서 `c444ef5` · worktree `/workspace/BBS_beta_643_release_cmd032` · 브랜치 `tmp/beta-643-release-cmd032` · 롤백 기준 Beta 6.4.2 `7198bc0`/배포 직전 정상 main): **P0 배포 직전 게이트 3항** — ① 실제 rAF 모바일 CPU 4×·6× 성능 회귀(Desktop 1280×800·Mobile 390×844 CPU 4×·Lowend 320×568 CPU 6×·각 5회 중앙값·FPS/steps/s/p95/p99/33·50ms 초과/작업 시간) ② 복수 경고 띠 중첩·경고 생성→발사→잔광→소멸·탄환/플레이어 겹침·모바일 경계·연출 ON/OFF·신규 점멸/고휘도/잔상 여부 ③ 최종 후보·롤백 검증(**B만 revert 시 A안이 다시 살아날 수 있음** — A `ef22345` 위에 B `5854e09` 구조이므로 B·A 역순 일반 revert 또는 기준선 `render.ts` 독립 롤백 커밋, 테스트 worktree에서 기존 26px 표시 복귀 확인) · **P1** 릴리스 후보 구성(타이틀 Beta 6.4.3·패치노트 4항·게시 시각 KST·A 38px 경로 잔존 0) · **P2** 최종 자율 배포 게이트(30스위트 6,620건 이상·신규 회귀 277/277·frame-pacer 64/64·상태 동등성 유지·G1 SFX 278/278·음원 SHA 불변·DB 0 등) · **P3** 자율 배포(P0~P2 충족 시 일반 ff push·Actions 성공·Pages/Vercel 반영·라이브 검증 — 승찬님 #8182 위임) · **P4** 양쪽 라이브 스모크(기존 53/53 + 6종) · **P5** `docs/RELEASE_PREP_BETA_6_4_3_20261228.md`·`docs/data/beta-643/`.
- **추적**: `CMD-031` `COMPLETED` · 후보 B `ACCEPTED` · `BAL-01` `VERIFIED_LOCAL — RELEASE_PENDING` · `Beta 6.4.3` `RELEASE_CANDIDATE_ACCEPTED`.
- **이번 사이클은 기록·보고만** — CMD-032 착수·push·배포 0.
