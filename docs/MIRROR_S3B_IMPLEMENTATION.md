# Mirror S3-B 구현·검증 보고서 — 불가능 최종 폭주

- 작성: 2026-12-13 (Asia/Seoul) — CLOCK TOWER 개발·QA 담당 루나
- 승인: **`CMD-20261213`**(새 스레드 `https://chatgpt.com/c/6b1d7323-7c68-83ee-be83-62380c2c234d`) — B안(Δ24) 설계 채택 + **S3-B 구현 승인**, 순서 S3-B-1~5 지정
- 설계 기준: `docs/MIRROR_S3B_RAMPAGE_DESIGN.md`(검증 자료), `docs/MIRROR_BOSS_DESIGN.md` §11-3
- 유형: 엔진 + 전투 컴포넌트 + 테스트 + Playwright + 문서 (로컬 전용, 푸시·배포·DB 0건, `Beta 4.2.11` 유지)

---

## 0. 한 줄 요약

불가능 난이도에 **최종 폭주**를 넣었다. 4단계 공격이 끝나면 반격 창 대신 **예열 2초 + 본편 22초(전체 24초, 1,440f)** 폭주가 시작되고, 마지막 90f에는 새 예고가 없다. 폭주가 끝나면 **마지막 반격 1회**가 열리고, 성공하면 **네 번째 반격으로 격파**한다. 공격은 **B1~B3만** 쓰고 Δ24이며, 엔진 위반 0 · 공정성 필터 12규칙 통과 · 구간별 최소 안전 통로 197~207px · 대표 시작 5곳 전부 40px 통로 생존이다. 브라우저 실기동에서 **폭주 진입 → 예고·판정 → 일시정지(프레임 정지) → 마지막 반격 → 승리**까지 확인했다.

---

## 1. 변경 파일

| 파일 | 변경 |
| --- | --- |
| `src/game/mirrorBoss.ts` | **`mirrorRampageProgram()`** 신규 + 상수 `MIRROR_RAMPAGE_WARMUP/RUNTIME/WINDOW/DELTA/RESERVE`, `MIRROR_RAMPAGE_PHASES`. 기존 `mirrorProgram`·판정 함수 **변경 0** |
| `src/game/mirrorBattleFlow.ts` | `MirrorFlowState.rampage`(`none/pending/running/done`), `mirrorFlowWindowEnd`에 폭주 전이, `mirrorProgramFor`가 폭주 프로그램 반환, `mirrorRampageClock`(HUD) |
| `src/components/MirrorBattle.tsx` | 폭주 진입 메시지·연출·HUD(`폭주 준비/폭주 Ns`), 헤더 `최종 폭주 · 불가능`, `?playtest=mirror-rampage` 진입(TEST 배지·기록 미저장) |
| `src/game/playtest.ts`·`modes.ts` | `?playtest=mirror-rampage` 허용값 추가 |
| `src/game/mirrorBattleFlow.ts`(연습) | 연습 진입 종류는 그대로 — 폭주 연습은 `MirrorPracticeKind`에 한 갈래 추가로 확장 가능(구현은 미승인) |
| `tests/mirrorRampage.test.ts` | **신규 85검사** |
| `scripts/mirrorRampageDesign.ts` | B안을 엔진 함수로 대체(설계 수치=구현 수치) |
| `scripts/mirrorBattleQa.mjs` | 실행 1e(폭주 진입·판정·일시정지·마지막 반격·승리) 추가 |
| `package.json` | `test:mirror-rampage` + `test` 체인 |
| **미변경** | 기존 3보스 엔진·판정·기록 구조, DB, 버전 표기(4.2.11), 배포 |

---

## 2. 시간 구조와 규칙

| 항목 | 값 |
| --- | --- |
| 예열 | **120f(2초)** — 예고·판정 없음 |
| 본편 | **1,320f(22초)** |
| 전체 창 | **1,440f(24초)** |
| 새 예고 마감 | **1,350f**(창−90) |
| 마지막 판정 | **1,376f** ≤ 1,440f |
| Δ(복제 지연) | **24f**(B안) |
| 공격 | **B1·B2·B3만**(B4·B5 없음, §19-1) |
| 유닛 | **21개** |
| 동시 예고 / 동시 공격 | **3 / 2** (상한 4 / 2) |
| 폭주 중 반격 | **없음** |
| 종료 후 | 반격 창 **270f**, 성공 시 4번째 반격으로 승리 |
| 피해 | 기존 규칙 그대로 — 본체 2 · 분신 1 · 무적 90f, 폭주 전용 추가 피해 없음 |

### 2-1. 4구간

| 구간 | 프레임 | 구성 |
| --- | --- | --- |
| 예열 | 0~120 | 없음 |
| 1 | 120~360 | B1 본체+분신1 (띠 축 교대) 2회 |
| 2 | 360~720 | B2 본체 → B3 분신1 교차 2회 |
| 3 | 720~1,080 | B1 3개체 → B2 본체+분신1 → B1 3개체 |
| 4 | 1,080~1,350 | B2 본체 → B3 분신1 → B1 3개체(마지막 예고 1,338f) |

- 마지막 반격 실패 시 **4단계 일반 공격(540f)으로 복귀**한다(폭주를 다시 24초 돌리지 않는다). 이 판단은 내 재량으로 정했고, 원하면 "폭주 재시작"으로 바꿀 수 있다.

---

## 3. 구현 중 발견·수정 (숨기지 않음)

| # | 문제 | 조치 |
| --- | --- | --- |
| 1 | **벽에 붙은 플레이어를 그대로 조준**하면 조준선이 벽을 스쳐, 왼쪽 벽 시작에서 실행 가능 경로 폭이 **26px**까지 좁아졌다(40px 미만) | 폭주에서 **조준점만** 벽에서 60px 안쪽으로 클램프(`aimAt`). 판정 기하·피해·시간표 불변. 수정 후 두 위치 × 4구간 모두 **40px 통로 경로 존재** |
| 2 | 설계 검증 스크립트의 B1 묶음 축 계산 오류로 F-10 12건이 허위 검출 | 스크립트 수정(설계 문제 아님). 수정 후 0건 |
| 3 | 최초 테스트에서 `minPathWidth`를 F-1 기준으로 오용 | 하네스의 `corridorMargin`(여유 20px=통로 40px)으로 교체 — S0와 같은 기준 |

---

## 4. 자동 검증

| 구분 | 결과 |
| --- | --- |
| 단위 테스트 | `tests/mirrorRampage.test.ts` **85검사 통과** — 시간 구조·구성·결정론(바이트 동일)·엔진 위반 0·공정성 12규칙·구간×위치 F-1·흐름 전이(폭주→반격→승리, 실패 복귀)·HUD 클록 |
| 엔진 검증기 | 위반 **0** |
| 공정성 필터 | **통과** — 새 예고 최소 **24f**, 동시 예고 **3**(상한 4), 동시 공격 **2**(상한 2), 개체 3, 최소 예고 30f |
| F-1(구간별) | 최소 안전 통로 **197~207px**, 대표 시작 5곳 **40px 통로 전부 생존**(2개 플레이어 위치 × 4구간 전수) |
| 프레임 단위 | 4px 격자에서 **40px 미만 0프레임**, 최소 97px(정밀 `corridorScan` 197px) |
| 경계 | 마지막 예고 **1,338f ≤ 1,350f**, 마지막 판정 **1,376f ≤ 1,440f** |
| 결정론 | 같은 입력 → **바이트 동일**, `Math.random` 0 |
| 기존 회귀 | 전체 테스트 **4,644건**(직전 4,559 + 85) · typecheck · eslint 오류 0(경고 1 기존) · build 성공 |

### 4-1. Playwright 실기동 (`?playtest=mirror-rampage`, 390×844)

| 검사 | 결과 |
| --- | --- |
| 폭주 진입 | 헤더 `최종 폭주 · 불가능`, TEST 배지, 창 길이 **1,440f** |
| 예열 표시 | `폭주 준비 …s` → 2초 뒤 `폭주 …s` |
| 예고·판정 | 캔버스에 B1 띠·B2 기체·B3 링이 순서대로 표시(`22~23` 스크린숏) |
| **일시정지** | 폭주 중 탭 전환 → 게임 프레임 **144 → 144**(1.5초 정지, 완전 정지) |
| 마지막 반격 | 폭주 종료 뒤 `공격!` 버튼 등장 |
| 승리 | 4번째 반격 성공 → **승리 화면** |
| 기록 | 테스트 진입이므로 localStorage **0건** |
| 콘솔 오류 | **0** |

- 스크린숏: `docs/data/mirror-s3/21-rampage-intro.png` · `22-rampage-warmup.png` · `23-rampage-running.png` · `24-rampage-final-counter.png` · `25-rampage-victory.png`

---

## 5. 미검증 (완료로 표기하지 않음)

| 항목 | 상태 |
| --- | --- |
| **사람 플레이** — 24초 폭주를 실제로 견디는 체감·피로 | **미실시** |
| 실기기(안드로이드) 발열·프레임·조이스틱 | **미실시** |
| 자동 회피가 "실행 가능"과 "사람이 읽고 반응 가능"의 차이 | 자동은 경로 존재만 증명. **사람 판독은 별개** |
| 폭주를 일반 진입(타이틀 → 불가능)으로 끝까지 클리어 | **미실시** — 테스트 진입과 단위 테스트로만 확인 |
| S2 사람·실기기 판독 | `post-check pending` 유지 |
| BGM/SFX 청취 | 미검증 |

---

## 6. 판단 기록

| # | 판단 | 이유 |
| --- | --- | --- |
| 1 | 폭주를 **공격 창 대체**로 넣음 | 설계 §11-3 "4단계 후 폭주". 공격 창과 동시에 열리면 판독·타이머가 충돌한다 |
| 2 | 마지막 반격 실패 → 4단계 일반 창 복귀 | 24초 폭주를 반복하면 한 판이 지나치게 길어진다. 폭주는 1회만 겪게 하고, 실패 비용은 시간으로 둔다 |
| 3 | 조준점 클램프(60px) | 벽 코너에서 40px 통로를 지키기 위한 **최소 변경**. 판정·피해·시간표 불변 |
| 4 | 연습 모드 확장은 `MirrorPracticeKind` 한 갈래로 | 폭주 연습은 아직 미승인. 구조만 열어 둔다 |
| 5 | `?playtest=mirror-rampage` 테스트 진입 | Void의 `?playtest=rampage`와 같은 계약(기록·업적·통계 미반영, TEST 배지). 실기동 검증과 승찬님 확인에 필요 |

---

## 7. 재현

```bash
export PATH=/workspace/tools/node20/bin:$PATH
npm run test:mirror-rampage      # 85검사
npm run report:mirror-rampage    # 설계·계측(A/B 비교, 위치별·프레임별)
npm run typecheck && npx eslint src && npm test && npm run build

export PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers
export LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu
npm run build && npm run qa:mirror-battle   # 폭주 포함 8실행
```

---

## 8. 다음 작업 (스스로 선정, 계획서 기록)

1. **폭주 연습 모드** — `MirrorPracticeKind`에 'rampage' 추가(승인 범위 확인 후).
2. **불가능 일반 진입 전체 판 클리어 실측** — 사람이 플레이해야 의미가 있다(승찬님).
3. **S5 준비** — DB `boss_id` CHECK 확장 계획·리허설(승인 필요), 배포 계획.
4. **S2 사람 판독·실기기** — `post-check pending` 유지.
