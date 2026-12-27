# 기어 나이트 난이도 곡선·공격 조합 개선 후보 검증 (CMD-20261225-019)

- 작성: 2026-12-28 KST · CLOCK TOWER 개발·QA 담당 피클 (검증 시각 2026-12-28 04:5x ~ 06:2x KST)
- 기준 라이브: **Beta 6.3.7 `af38d23`** / 기준 로컬 main: **`1d5b050`**
  - `git fetch origin` — 착수 직전 첫 시도 403(자격/네트워크 일시 오류) → skill 확인 후 재시도 **성공(rc=0, 04:54 KST)**. `origin/main = 1d5b0507c80f0481d00f0f4cc021af1e022d0154`(로컬 main과 동일, 새 커밋 없음).
- 격리 worktree: `/workspace/BBS_gearknight_balance_cmd019` · 브랜치 **`tmp/gearknight-balance-cmd019`** (`1d5b050` 기준, `27a54ee`·`3d1d7dd` QA 문서·하네스 체리픽으로 보존)
- 로컬 커밋(모두 로컬 브랜치에만, **`origin/main` push·머지·배포 0**):
  - `549a9b2`·`10c2b4b` — CMD-018 문서·원자료·하네스 체리픽(기준선 보존)
  - **`1a4480e` 후보 A** — 쉬움·보통 3단계 `['rotor']` / 4단계 `['throw','slash','chain']` (`GearKnightBattle.tsx pickGearSequence`)
  - **`574debe` 후보 B** — 불가능 3단계 `['rotor','throw','chain']` (`pickGearSequence`, mods 변경 없음)
  - **`514ba93` 후보 C** — 불가능 3단계 제한적 2부 시간표(270f에 구조 초기화 후 `['throw','slash','chain']`), 후보 B 대체. **현재 트리 = 후보 A + 후보 C.**
  - 최종 문서 커밋은 하단 「커밋 기록」 참조.
- 산출물: 이 문서 · 원자료 `docs/data/gearknight-balance-cmd019/` (`p1/`·`p2/`·`p3/`·`p4/`·`browser/`) · 신규 하네스 `scripts/gearBalanceCmd019*.{ts,mjs}`
- 경계 준수: **격리 로컬 후보 검증 전용** — 라이브 배포·`origin/main` push·버전 표기(현 `Beta 6.3.7` 유지)·패치노트·운영 DB·외부 서비스·음원 5트랙·크로노/보이드/미러·Glitch/Root·force push·기존 worktree 수정 **전부 0**. 게임 코드 변경은 `src/components/GearKnightBattle.tsx`만(+22/−2, 기준 `1d5b050` 대비). `gearKnight.ts`·`gearKnightCurve.ts`·`gearKnightRender.ts`·다른 보스 파일 0줄.

---

## 0. 결론 요약

| 영역 | 결과 |
|---|---|
| **P0 기준선 분리** | CMD-018 16구간표·원자료를 기준선으로 고정하고 하네스 기본값(null) 충실도를 **스팟 체크 2행 전 필드 완전 일치**(easy S3 `rotor+slash+chain`·normal S4 `throw+rotor+slash`, 정적·봇 r0/r12/r24/r30)로 확인. 과거 설계 요청(쉬움·보통·어려움 1~3 회전기어 불필요 중첩 금지 / 어려움 4 회전+1종 / 불능 강화 복합 / 무한 `fairSequence` 회전+검격 금지) 대조표 §1-3. 후보별 독립 커밋 `1a4480e`(A)·`574debe`(B)·`514ba93`(C, B 대체). |
| **P1 쉬움·보통 후보 A** | **채택 추천.** 쉬움: S3 `['rotor']` 1대(위협 6.1%·통로 489px·고정 안전 53.1%·정지 피해 중앙값 0·봇 피해 0) / S4 `['throw','slash','chain']`(검격 프레임 39.2%·통로 310px·고정 16.4%·봇 0). 보통: S3 `['rotor']` **2대**(위협 13.5%·통로 372px·고정 16.8%·정지 피해 중앙값 1·봇 0) / S4 `['throw','slash','chain']`(검격 51.2%·통로 243px·고정 9.1%·봇 r0/r12/r24/r30 = 8/16/12/20). **쉬움·보통 1~3단계 회전기어+다른 공격 중첩 0**(4,000표본), **3단계≠4단계 4,000/4,000**, 어려움·불가능 분포 불변. 후보 B(시간 분할)는 불필요 — 설계 메모만 §2-4. |
| **P2 불가능 3단계 후보 B/C** | 기준선 `rotor+throw`(유닛 11·위협 11.7%·통로 441.8px·고정 22.0%·봇 0/60s, CMD-018 동일 재현). **후보 B `rotor+throw+chain`(mods 없음)은 미채택 제안**: 위협 21.3%·통로 204.2px·고정 3.4%·봇 **16.67/60s**로 4단계(20.2%·299.3px·4.5%·10/60s)보다 오히려 강해져 **역전이 방향만 바뀜** + 패턴 집합이 4단계와 동일(차별화 없음). B 변형(B1 force3=기본 4단계와 동일, B2/B3 13.33/60s, B4=S4 동일)도 모두 4단계 이상. **후보 C 2부 시간표(270f 전환) 채택 추천**: 위협 11.7%→유지(비검격)이나 **검격 프레임 55.0%**(기준선 0%, S2 55.3%, 어려움 S3 55.6%와 동등)·유닛 42·통로 **143.8px**·고정 안전 5.4%·봇 **6.67/60s**(전 반응 지연 동일, 2/2 생존) — 기준선 0 → 후보 C 6.67 → 4단계 10.0으로 **3→4단계 상승 복원**, S2(16.67~23.9)와의 격차는 0→6.67로 절반 이하로 축소(완전 해소는 아님, §4-3). 회전기어 제거 후 검격 시작으로 **회전기어+검격 동시 0프레임**. |
| **P3 동일 조건 검증** | CMD-018과 동일 격자(8px 3,249점 + 4px 12,996점)·시드(9101/9202·7101/7202)·산식·반응 지연(0/6/12/18/24/30f) 재사용. **회피 불가(0px) 0행**, 전 후보 봇 전원 생존(실패 0). **회전기어 6항 재확인**: falseSafe **0**(30,960표본×6설정)·중앙 피해 **0/29,880~37,080**·실효 통로 42.13~64.93px·추종 접선 0.121~0.246px/f·2px 연속 경로 **전 시나리오 존재**(내부 도달 114~130f·이탈 148~162f, 매 회전기어 프레임 통로 개방 55.34~68.26px)·중첩 통로 차단 **0프레임**(다중 회전기어 대응판: easy/normal S3·불능 기준선/B/C·S4 기준, min chord 55.34~68.26px). 4px 고정 안전: easy A S3 7,014(54.0%)·easy A S4 1,617(12.4%)·normal A S3 2,174(16.7%)·normal A S4 296(2.3% = CMD-018 동일)·불능 S3 기준 2,467(19.0%)·B 399(3.1%)·C 775(6.0%)·S4 421(3.2% = CMD-018 동일). 정지 클리어: easy 기준 2/30(6.7%)→A 4/30(13.3%), normal 0/30→0/30, impossible 0/20→B 0/20·C 0/20. 전체 판 봇: easy A 4/4·normal A 4/4·impossible C 5/6(기준선 3/6, B 1/2 표본). 무한 6,000f·폭주 1,447f·불능 S4 540f **digest 기준선=후보 완전 동일**. |
| **P4 원자료 품질·회귀** | ① `1,172` = 폭주 `idleSurvivePoints`(시드 9202, 8px 3,249점 중 정지 생존 점 수)이며 피해량 아님. 동일 산식 정지 피해/60s = 중앙값 **12.44회/60s**(5×3600/1,447)·최악 점 29.85. §3-1 표의 "–"는 rampage가 stageSummaries(16구간) 밖이라서임(0 아님). ② easy S1: 고정 안전 86.2%(2,801/3,249)·정지 생존 94.2%(3,061)·정지 피해/60s 중앙값 0은 서로 다른 지표이며 **idleHits==0 집합 = fixedSafe 집합** 직접 재계산 일치(true)·fixedSafe⊂idleSurvive. ③ `SOFT_CAP`은 `gearKnight.ts spawnThrowWave` 지역 상수 16(심볼명 `GEAR_THROW_SOFT_CAP` 없음, 테스트 `THROW_SOFT_CAP`) — r12만 세어 동시 활성 ≤16; 웨이브 1회 ≤min(6,room); twin은 wantPerSide=max(2,min(3,ceil(n/2)))로 좌우 합계 ≤min(room,6)·한쪽 ≤3(204조합 위반 0); 단일 웨이브 80조합 위반 0; 무한 45,000f(18사이클 3단계까지) 최대 `state.thrown` **70 = r12 16 + r9 54**(프레임 36,651, 15-2), r12 상한 초과 프레임 **0**. ④ 6조합(check6)은 대표 6시나리오 원호 chord 시드 1개, 전체 구간은 33집합 24px 격자·52창 무한의 별도 지표 — 표본·지표 구분 기록. **잔여 타이머 280/800ms = `sound.ts scheduleRelease` SFX 보이스 해제 타이머**(playerHit tail 0.20s=280ms, defeat tail 0.72s=800ms; `bestRecords` 재시도 타이머 아님), 60프레임(1초 가상) 후 전부 소멸·타이머 맵 0, 일회성 자동 만료라 누수 아님. 정적: typecheck 0·eslint 0 errors(기존 warning 1)·`npm test` **22스위트 5,958건**·frame-pacer 64/64·vite build 성공·음원 5트랙 SHA 불변·dist glitch 0·DB 요청/쓰기 0·4보스 진입 스모크 4/4·inputStuckQa 31/31(+Glitch N/A)·CMD-018 가상 QA t1~t4 재실행 통과. |
| **P5 채택 제안** | **후보 A + 후보 C 채택 추천, 후보 B 미채택**(근거·한계·Beta 6.4.0 후보 패치노트 초안 §7). 실기기·GPU·Firefox/WebKit·사람 플레이/청취·광과민 안전 보증 아님. 미검증 유지. |

---

## 1. P0 — 기준선 분리·규칙 대조

### 1-1. 기준선 고정 (CMD-018 `docs/data/gearknight-e2e-cmd018/p2/segments.json`)

| 구간 | 패턴 집합 | 유닛 | 위협(비검격) | 검격 프레임 | 최소 통로 | 고정 안전(8px, 최악) | 정지 피해/60s(중앙값 최악) | 봇 r0/r12/r24/r30 (피해/60s) |
|---|---|---|---|---|---|---|---|---|
| 쉬움 S1 | throw | 4 | 2.5% | – | 960px | 86.2% | 0 | 0/0/0/0 |
| 쉬움 S2 | 회전 제외 2종(3쌍) | 21 | 9.6% | 40.4% | 147.7px | 47.3% | 16 | 1.33/1.33/1.33/1.33 |
| 쉬움 S3 | 4종 중 3종(4) | 21 | 14.4% | 39.2% | 147.7px | 27.6% | 16 | 1.0/1.0/2.0/2.0 |
| 쉬움 S4 | 4종 중 3종(4) | 21 | 14.4% | 39.2% | 147.7px | 27.6% | 16 | 1.0/1.0/2.0/2.0 |
| 보통 S1 | throw | 6 | 3.4% | – | 960px | 79.6% | 0 | 4.0/4.0/4.0/4.0 |
| 보통 S2 | 2종(3쌍) | 40 | 15.4% | 49.9% | 137.2px | 29.2% | 24 | 10.67/10.67/9.33/9.33 |
| 보통 S3 | 4종 중 3종(4) | 43 | 24.0% | 53.9% | 141.5px | 9.1% | 24 | 7.0/9.0/8.0/10.0 |
| 보통 S4 | 4종 중 3종(4) | 43 | 24.0% | 53.9% | 141.5px | 9.1% | 24 | 7.0/9.0/8.0/10.0 |
| 어려움 S3 | throw+slash+chain | 47 | 10.3% | 55.6% | 166.1px | 3.3% | 24 | 24.0/24.0/24.0/24.0 |
| 어려움 S4 | rotor+1종(3조합) | 35 | 29.9% | 57.3% | 115.6px | 0.2% | 24 | 10.67/9.33/9.33/10.67 |
| 불가능 S1 | throw+chain | 43 | 17.1% | – | 379.0px | 8.2% | 20 | 10.0/10.0/10.0/10.0 |
| 불가능 S2 | throw+slash+chain | 48 | 11.7% | 55.3% | 132.3px | 2.1% | 26.67 | 16.67/20.0/23.33/23.9 |
| **불가능 S3** | **rotor+throw** | **11** | **11.7%** | – | **441.8px** | **22.0%** | **13.33** | **0/0/0/0** |
| 불가능 S4 | rotor+throw+chain (mods forceThrows3·gap50) | 43 | 20.2% | – | 299.3px | 4.5% | 20 | 10.0/10.0/10.0/10.0 |
| 불가능 폭주 | 5구간(1,447f) | 28 | 13.4% | 45.6% | 191.4px | 3.4%(112점) | (12.44 — §5-1) | 4.98(전 지연 동일) |

(어려움·불가능 S3/S4 값은 `docs/data/gearknight-balance-cmd019/p2/impossible-s3.json`의 `baselineReference`에도 저장. 어려움 S1/S2·쉬움/보통/어려움 S1/S2는 CMD-018 원문 §3-1 그대로.)

### 1-2. 하네스 충실도(기준선 재현) — **완전 일치**

하네스 `scripts/gearE2eHarness.ts`에 후보 분기(`setBalanceExperiment`)만 추가하고 기본(null)은 기준선과 동일하게 두었다. 같은 격자·시드로 기준선 2행을 재실행해 CMD-018 저장 row와 대조:

| 스팟 체크 행 | 대조 필드 | 결과 |
|---|---|---|
| easy S3 `rotor+slash+chain` | maxThrown 12·maxChainShots 12·maxRotors 1·maxChainGearsActive 3·maxSlashes 2·maxAttackUnits 18·threatMax 0.124·threatCombinedMax 0.392·threatSlashFrameMax 0.392·corridorMinPx 147.676·corridorMeanPx 566.424·fixedSafePoints 527·fixedSafeRatio 0.162·idleSurvivePoints 2773·medianIdleHits 2·zeroCorridor false·봇 r0/r12/r24/r30 4/4/8/8 | **전부 true** |
| normal S4 `throw+rotor+slash` | maxThrown 6·maxRotors 2·maxSlashes 3·maxAttackUnits 11·threatMax 0.15·threatCombinedMax 0.511·threatSlashFrameMax 0.511·corridorMinPx 228.307·fixedSafePoints 158(0.049)·idleSurvivePoints 2225·medianIdleHits 2·봇 r0/r12/r24/r30 4/4/4/4 | **전부 true** |

추가: 불가능 S3·S2·S4 기준선 재실행이 CMD-018 stage summary와 일치(0·16.67/20/23.33/23.9·10, 4px S4 421 동일, easy S1 정지 생존 2/30 동일). 구현: `scripts/gearBalanceCmd019Segments.ts`.

### 1-3. 과거 설계 요청 vs 최신 공격 선택 규칙 vs 후보

| 요청·규칙(출처) | 현재 코드(기준선) | 후보 A(easy/normal) | 후보 B/C(불능 S3) |
|---|---|---|---|
| 과거 승찬님 설계 요청(CMD-018 P2 대조항): 쉬움·보통 및 어려움 1~3단계 **회전기어 불필요 중첩 금지** · 어려움 4단계 회전기어+다른 패턴 1종 · 불능 강화 복합 | 어려움 1~3 준수·어려움 4 준수. **쉬움·보통 S3/S4는 4종 중 3종 무작위로 75% 회전+2종**(위반) | **중첩 0**: S3 회전 단독(1대 easy·2대 normal), S4 회전 없음. 어려움·불능 불변 | 해당 없음(불능 3단계만) |
| GPT CMD-018 P2 처분 ②: 1 throw 학습 / 2 복수 패턴 / 3 새 회피·강화 조합 / 4 종합 평가, 단순 속도·탄 수 증가 금지 | S3≡S4 완전 동일(같은 무작위 3종·같은 수치) | S3 회전기어 단독 학습 → S4 회전 제외 3종 복합. **수치·속도·피해 변경 0** | – |
| GPT CMD-018 P2 처분 ①: 불가능 3단계 압박 부족, 패턴 조합·공격 지속성 우선, 회전기어 조합 시 내부 안전 통로 유지, 4단계·폭주 곡선 함께 평가, 속도/피해 일괄 상승·통로 일괄 축소 금지 | S3 `rotor+throw`(11유닛·11.7%·441.8px·봇 0) < S2(16.67) < S4(10)? S3 0이 최저 | – | **C: 회전 구간 0~270f 유지 → 270f 구조 초기화 후 throw+slash+chain(검격은 회전 제거 후 시작, 회전+검격 동시 0). 수치·속도·예고·통로 불변.** |
| 무한 `fairSequence` 규칙: 회전기어+검격 동시 금지(`BBS` 코드 주석, 무한 전용) | 무한 52창 `rotor+slash` 0건(준수). 일반 어려움 S4 `rotor+slash` 1/3 존재(현행 유지·추적, GPT 처분 ④) | easy/normal S4 회전 제거로 `rotor+slash` 0 | C: 불능 S3도 회전 중 검격 0(구조 초기화 후 검격) — `rotor+slash` 동시 0 |
| 어려움 1~4·무한 곡선 현행 유지 | – | **분포 동일 확인**(hard/impossible 500표본 digest 동일) | 무한 `endlessSequence` 0줄·6,000f digest 동일 |

---

## 2. P1 — 쉬움·보통 후보 A (커밋 `1a4480e`)

원자료: `docs/data/gearknight-balance-cmd019/p1/candidate-a.json` (스크립트 `gearBalanceCmd019Segments.ts`)

### 2-1. 코드 변경 (`GearKnightBattle.tsx pickGearSequence`, easy/normal만)

```ts
// CMD-20261225-019 후보 A(격리 실험): 쉬움·보통은 3단계에서 회전기어를 단독으로 익히고,
// 4단계에서는 회전기어 없이 남은 세 패턴(던지기·검격·톱니)을 모두 조합한다.
if (stage === 3) return ['rotor'];
return shuffle(three);
```
- S1 `['throw']`·S2 `shuffle(three).slice(0,2)`(회전 제외 2종)는 기존 그대로. 어려움 분기(`stage<=3` → S2 2종/S3 3종, S4 rotor+1종)·불가능 분기·무한·연습 불변.
- 시퀀스 분포(4,000회/구간): easy/normal **S3 `rotor` 100%**, **S4 `throw+slash+chain` 100%**(순서만 순열). **S3≠S4 4,000/4,000**. **S1~S3 회전기어+다른 패턴 0/4,000**. hard/impossible 분포 기준선과 동일(`hardImpossibleUnchanged: true`).
- 어려움 S4는 기존 3조합 유지(`rotor+throw` 0.325·`rotor+slash` 0.343·`rotor+chain` 0.333).

### 2-2. 후보 A 실측 (CMD-018과 동일 격자·시드·산식, `scripts/gearBalanceCmd019Segments.ts`)

| 행 | 유닛 | 위협(비검격) | 검격 프레임 | 최소 통로 | 고정 안전(8px) | 정지 생존 | 정지 피해/60s 중앙값 | 봇 r0/r12/r24/r30 (피해/60s, 생존) |
|---|---|---|---|---|---|---|---|---|
| easy **A** S3 `rotor`(1대) | 1 | 6.1% | – | 489.1px | 53.1%(1,724) | 3,249/3,249 | 0 | 0/0/0/0 (2/2 전 지연) |
| easy **A** S4 `throw+slash+chain` | 21 | 9.2% | 39.2% | 309.8px | 16.4%(533) | 2,539 | 2 | 0/0/0/0 (2/2 전 지연) |
| normal **A** S3 `rotor`(2대) | 2 | 13.5% | – | 372.3px | 16.8%(547) | 3,249/3,249 | 1 | 0/0/0/0 (2/2 전 지연) |
| normal **A** S3 감도: 1대(`extraRotors:-1`) | 1 | 6.8% | – | 465.3px | 48.0%(1,561) | 3,249 | 1 | 0/0/0/0 |
| normal **A** S4 `throw+slash+chain` | 43 | 14.9% | 51.2% | 243.2px | 9.1%(296) | 2,141 | 3 | 8/16/12/20 (2/2 전 지연) |
| (참고) 기준선 easy S3 `rotor+slash+chain` | 18 | 12.4% | 39.2% | 147.7px | 16.2%(527) | 2,773 | 2 | 4/4/8/8 |
| (참고) 기준선 normal S4 `throw+rotor+slash` | 11 | 15.0% | 51.1% | 228.3px | 4.9%(158) | 2,225 | 2 | 4/4/4/4 |

- **기준선 easy/normal S3·S4 요약(CMD-018)**: easy S3=S4 14.4%·검격 39.2%·통로 147.7px·고정 27.6%·봇 1.0~2.0 / normal S3=S4 24.0%·검격 53.9%·통로 141.5px·고정 9.1%·봇 7.0~10.0.
- **해석**:
  - 쉬움: **S3 회전기어 단독은 학습 단계**(단일 패턴·통로 489px·고정 53%·정지 피해 0·봇 0)로 가장 편하고, **S4는 회전 제외 3종 복합**(검격 프레임 39.2%·통로 310px·고정 16.4%·정지 피해 중앙값 2)으로 S3와 뚜렷이 다르다. 위협은 기준선 S3/S4(14.4%)보다 낮은 편이나 검격 프레임은 기준선과 동일(39.2%)하며, 기준선이 회전기어+2종을 무작위로 섞어 S3=S4였던 문제와 중첩 위반을 해소했다. easy S2(3쌍 평균 봇 1.33·정지 피해 16)와 비교하면 봇 피해는 낮고(0), 검격 프레임은 유사(36~40%) — **학습 난이도는 악화되지 않음(오히려 완화)**.
  - 보통: **S3 회전기어 단독(2대, 기존 `rotorCount` 그대로)**은 위협 13.5%·통로 372px·고정 16.8%·정지 피해 중앙값 1·봇 0으로, S2(15.4%·검격 49.9%·통로 137px·봇 10.67)보다 피해 압박이 낮은 **학습 구간**이 된다(GPT 예상 단점 그대로 — 단일 지표 단조 증가 강제 금지 원칙에 따라 결함 아님, §4-3에서 한계 명시). **S4는 검격 51.2%·봇 8/16/12/20**으로 기준선 normal S3/S4(53.9%·7/9/8/10)와 비슷하거나 반응 지연 구간에서 약간 높고, 정지 피해 중앙값 2→3, 고정 안전 9.1% 동일 — S3↔S4 차별화 확실(단일 회전 vs 3종 복합).
  - normal S3 1대 감도: 위협 6.8%·통로 465px·고정 48%로 더 가벼움. 후보 A 기본은 기존 `rotorCount`(normal S3+ = 2대)를 유지(코드 최소 변경)하며, 1대를 원하면 별도 결정 필요(제안: 현행 2대 유지 — S3 단독 학습으로도 봇 0·정지 생존 100%).
  - **4px 고정 안전**: easy A S3 7,014(54.0%)·easy A S4 1,617(12.4%)·normal A S3 2,174(16.7%)·normal A S4 296(2.3% = CMD-018 normal S4 TSC와 동치)·회피 불가 0. **정지 클리어(30시드)**: easy 기준 2/30(6.7%)→A **4/30(13.3%)**, normal 0/30→0/30. 전체 판 봇: easy A 4/4 승리(피격 1)·normal A 4/4 승리(피격 1~2) — 기준선과 동일하게 완주 가능.
  - **회전기어+다른 공격 중첩 0**: easy/normal S3는 패턴 배열이 `['rotor']` 하나뿐(유닛=회전기어만, thrown/slash/chain 0), S4는 회전기어 0. `rotorRule` 상 위반 0.

### 2-3. 후보 A 채택 판단

- P1 공통 조건 충족: ① 회전기어+다른 활성 공격 비중첩 우선 ✓(쉬움·보통 S3·S4 중첩 0) ② 회전기어 전체 제거 금지 ✓(쉬움·보통 모두 S3에 회전기어 유지, 단독 학습) ③ 3·4단계 게임성 차별화 ✓ ④ 공격 판정·피해량·이동 속도 불변 ✓(코드 diff는 `pickGearSequence` 분기만) ⑤ 어려움 1~4 현행 유지 ✓ ⑥ 학습 난이도 과도 악화 없음 ✓(오히려 완화; 회피 불가 0·봇 전원 생존·정지 클리어 easy 상승) ⑦ 단순 속도·탄 수 증가 0 ✓.
- 부작용/한계: 보통 S2→S3에서 봇 피해 10.67→0으로 하락 폭이 커짐(3단계가 단일 회전기어 학습 역할이므로 의도된 결과), 쉬움 S4 봇 피해 0(정지 피해 중앙값 2·검격 프레임 39.2%로 난이도 자체는 존재). 사람 체감은 승찬님 직접 플레이 영역.

### 2-4. 후보 B(시간 분할) — 설계 메모만(코드 없음)

후보 A가 요구 차별화(3≠4·중첩 0·학습 단계)를 이미 충족하므로 시간 분할 설계는 구현하지 않았다. 참고 설계안(미채택): 한 공격 창에서 `[0, T)` 회전기어 단독 구간(다른 공격 판정 비활성) → `[T, 창 끝)` 일반 복합 구간(`throw+slash` 또는 `throw+chain`)으로 나누는 방식. 구현하려면 `maintainPatterns`에 구간 전환(구조 초기화)이 필요하고, S3에 넣을 경우 "회전기어 단독 학습"의 단순함이 오히려 흐려지며, S4 복합 3종과의 차별화는 유지되나 전환 중 구조 소멸·메시지·사운드 정책이 추가로 필요하다. 현 범위에서는 불필요.

---

## 3. P2 — 불가능 3단계 압박 보강 후보 B/C (커밋 `574debe` / `514ba93`)

원자료: `docs/data/gearknight-balance-cmd019/p2/impossible-s3.json` (스크립트 `gearBalanceCmd019Segments.ts`)

### 3-1. 후보 B (`574debe`): `pickGearSequence` 불가능 3단계 → `['rotor','throw','chain']` (mods 변경 없음)

```ts
if (stage === 3) return ['rotor', 'throw', 'chain']; // 후보 B
```
- 변경 파일 1개·1줄(주석 포함). 4단계는 기존 `rotor+throw+chain` + mods `{forceThrows:3, rotorGapDeg:50}` 그대로 → **3단계와 4단계 패턴 집합 동일**, 차이는 mods뿐.
- 실측(같은 조건):

| 변형 | 위협(비검격) | 검격 프레임 | 최소 통로 | 고정 안전(8px) | 정지 생존 | 정지 피해/60s 중앙값 | 봇 r0/r12/r24/r30 (피해/60s) |
|---|---|---|---|---|---|---|---|
| 기준선 불능 S3 `rotor+throw` | 11.7% | – | 441.8px | 22.0%(714) | 2,667 | 13.33 | 0/0/0/0 |
| **B0 후보 B**(mods 없음, 커밋 `574debe`) | **21.3%** | – | 204.2px | 3.4%(109) | 2,478 | 20 | **16.67**/16.67/16.67/16.67 |
| B1 `forceThrows:3` | 21.1% | – | 299.3px | 3.9%(126) | 2,534 | 20 | 10/10/10/10 |
| B2 `forceThrows:2` | 19.5% | – | 204.6px | 7.1%(231) | 2,702 | 20 | 13.33/13.33/13.33/13.33 |
| B3 `forceThrows:2, rotorGapDeg:50` | 18.6% | – | 204.6px | 7.5%(245) | 2,726 | 20 | 13.33/… |
| B4 `forceThrows:3, rotorGapDeg:50` | 20.2% | – | 299.3px | 4.5%(146) | 2,561 | 20 | 10/10/10/10 |
| **불능 S4 기준선** | 20.2% | – | 299.3px | 4.5%(146) | 2,561 | 20 | 10/10/10/10 |

- **판정: 후보 B(및 B1~B4 변형) 미채택 제안.** 근거: ① B0은 위협 21.3%·봇 16.67/60s·고정 3.4%로 **4단계(20.2%·10/60s·4.5%)보다 강해져** 3→4 역전이 그대로(방향만 반대) ② B1/B4는 4단계와 수치까지 동일(구성 차별화 0) ③ B2/B3도 봇 13.33/60s로 4단계 10보다 높음 ④ 3단계와 4단계가 같은 패턴 집합(`rotor+throw+chain`)이라 "4단계와 구성 차별화" 요구를 만족하지 못함. 별도 수치 튜닝(3단계 전용 mods 신설)은 최소 변경 원칙과 어긋나고 C가 더 적은 위험으로 목표를 달성.

### 3-2. 후보 C (`514ba93`): 제한적 2부 시간표 — 270f 전환

```ts
const IMPOSSIBLE_STAGE3_PHASE_TICK = 270; // 4.5초
// maintainPatterns 안:
if (mode === 'impossible' && stage === 3 && s.segmentTick === IMPOSSIBLE_STAGE3_PHASE_TICK) {
  s.gk = createGearKnightState();
  s.attackSequence = ['throw', 'slash', 'chain'];
  s.enhancedSlashSecondWaveStarted = false;
  s.slashStartTick = s.segmentTick;
  startGearAttack(s.gk, 'slash', gearDifficulty, stage, s.player.x, false, undefined, s.mods);
  startGearAttack(s.gk, 'chain', gearDifficulty, stage, s.player.x, false, undefined, s.mods);
  sfx.slashWarn(); sfx.gearChain();
  setMessage('기어 나이트가 검격과 톱니로 공세를 바꾼다! 경고선을 읽어라!');
}
```
- 동작(실컴포넌트 가상 rAF `browser/candidate-component-qa.json` 실측): 불가능 3단계는 **0~270f `['rotor','throw']`(기준선과 동일)** → `segmentTick 270`(프레임 271, 표시 tick 1824)에서 구조 초기화(회전기어 1대 제거) 후 **`['throw','slash','chain']` 2부 시작** → 450f에서 `restartInterval 150` 규칙으로 검격·톱니 자동 재가동(실측 검격 재가동 1회, 표시 segmentTick 451) → 540f 창 종료 후 반격. 검격 예고는 기존 `windup 36+12i`·폭 39·잔류 45 그대로, 수치·속도·피해·통로 변경 0. **회전기어+검격 동시 활성 0프레임**(실측 `coexistRotorSlashFrames 0`, `rotorFramesAfterSwitch 0`). 4단계는 기존 `rotor+throw+chain`·폭주 5구간 그대로(실측 확인).
- 변경 파일 1개·+16/−1(커밋 `514ba93`; 후보 B의 S3 라인을 기준선으로 되돌리고 시간표 추가 → **현재 트리 = A+C**).

### 3-3. 후보 C 실측·감도 (같은 조건, CMD-018 시드·격자)

| 시나리오 | 유닛 | 위협(비검격) | 검격 프레임 | 최소 통로 | 고정 안전(8px) | 정지 생존 | 정지 피해/60s 중앙값 | 봇 r0/r12/r24/r30 (피해/60s, 생존) |
|---|---|---|---|---|---|---|---|---|
| 기준선 불능 S2 `throw+slash+chain` | 48 | 11.7% | **55.3%** | 132.3px | 2.1%(68) | 1,303 | 26.67 | 16.67/20/23.33/**23.9(1/2)** |
| 기준선 불능 S3 `rotor+throw` | 11 | 11.7% | – | 441.8px | 22.0%(714) | 2,667 | 13.33 | 0/0/0/0 |
| **후보 C `phase270→throw+slash+chain`** (커밋) | **42** | 11.7% | **55.0%** | **143.8px** | **5.4%(175)** | 2,133 | 20 | **6.67/6.67/6.67/6.67 (2/2 전 지연)** |
| C 감도: phase240 | 40 | 11.7% | 55.2% | 143.8px | 8.3%(269) | 2,116 | 20 | 3.33/6.67/6.67/6.67 |
| C 감도: phase300 | 44 | 11.7% | 54.2% | 180.1px | 8.0%(260) | 2,151 | 20 | 10/10/10/10 |
| C 감도: phase330 | 37 | 11.7% | 54.2% | 180.1px | 8.2%(265) | 2,127 | 20 | 6.67/6.67/6.67/6.67 |
| C 감도: chain@210 지연 합류(회전+투척 유지) | 32 | 17.9% | – | 299.9px | 10.1%(327) | 2,656 | 13.33 | 3.33/3.33/3.33/3.33 |
| C 감도: phase270→throw+slash | 14 | 11.7% | 50.6% | 143.8px | 12.5%(406) | 2,259 | 13.33 | 3.33/… |
| C 감도: phase270→throw+chain | 40 | 15.2% | – | 398.2px | 12.2%(395) | 2,608 | 13.33 | 10/10/10/10 |
| 기준선 불능 S4 `rotor+throw+chain` | 43 | 20.2% | – | 299.3px | 4.5%(146) | 2,561 | 20 | 10/10/10/10 |
| 기준선 어려움 S3 `throw+slash+chain` | 47 | 10.3% | **55.6%** | 166.1px | 3.3% | – | 24 | **24.0**/24/24/24 |
| 기준선 불능 폭주 | 28 | 13.4% | 45.6% | 191.4px | 3.4%(112) | 1,172 | (12.44) | 4.98(전 지연 동일) |

- 4px 고정 안전: 불능 S3 기준선 2,467(19.0%) → B 399(3.1%) → **C 775(6.0%)** → S4 421(3.2%). 회피 불가(0px) **0행**. 봇 전원 생존(2/2 × 6반응). 봇 피해원: C = chainGear 6·gear 6 (slash 피해 0 — 검격은 예고·잔류 45f·4웨이브 배치가 기존과 같아 봇이 예고를 보고 회피; 피해원이 기어·톱니 위주로 바뀐 점이 S2(gear 29·slash 2·chainGear 6)와 다름).
- 전체 판 봇: 불능 후보 C **5/6 승리**(패배 1: 37.667s·피격 5), 기준선 3/6(44.2/42.9s), 후보 B 1/2(37.7s) — 후보 C에서도 불능 완주 가능(자동 회피 기준). 정지 클리어 0/20(기준·B·C 동일 — 정지로는 불능 클리어 불가).
- 정지 피해/60s 중앙값 20(=medianIdleHits 3 × 3600/540) — S4 기준선과 동일(20), S2 26.67, 어려움 S3 24.

### 3-4. 후보 C 해석 — 2·4단계 압박 곡선(역전 해소 여부)

| 지표 | S2 | S3 기준선 | S3 후보 C | S4 | 어려움 S3 | 폭주 | 해소 여부 |
|---|---|---|---|---|---|---|---|
| 최대 동시 유닛 | 48 | 11 | **42** | 43 | 47 | 28 | 3→4 상승(11→42→43) |
| 위협(비검격) | 11.7% | 11.7% | 11.7% | 20.2% | 10.3% | 13.4% | S3 비검격은 그대로, 공격 축이 검격·톱니로 이동 |
| 검격 프레임 위협 | 55.3% | 0 | **55.0%** | 0 | 55.6% | 45.6% | **어려움 S3(55.6%)·불능 S2(55.3%)와 동등** |
| 최소 회피 통로 | 132.3px | 441.8px | **143.8px** | 299.3px | 166.1px | 191.4px | S3가 S2·S4보다 좁아짐(여전히 14px의 10배·안전) |
| 고정 안전(8px) | 2.1% | 22.0% | **5.4%** | 4.5% | 3.3% | 3.4% | S3 22.0%→5.4%(기준선 대비 크게 개선, S2 2.1%·S4 4.5%보다는 높음) |
| 봇 피해/60s r0 | 16.67 | 0 | **6.67** | 10 | 24.0 | 4.98 | **0 → 6.67 → 10 (3→4 상승 복원)** |
| 봇 피해/60s r30 | 23.9 | 0 | 6.67 | 10 | 24.0 | 4.98 | 반응 지연에도 동일(공격 예고가 길어 지연 무관) |

- **역전 해소 판정(부분 해소·정직 기록)**:
  - **해소**: ① S3가 "S2·S4보다 압박이 최저(0/11유닛/441px)"이던 문제 — 유닛 42·검격 프레임 55.0%(=S2·어려움 S3 수준)·고정 안전 5.4%(기준선 22.0%→5.4%로 크게 개선, S2 2.1%·S4 4.5%보다는 높음)·봇 피해 6.67로 **3→4단계 상승 곡선(0·6.67·10) 복원** ② "불능 3단계가 어려움 3단계보다 훨씬 약함" — 검격 프레임 55.0% vs 55.6%·고정 안전 5.4% vs 3.3%·통로 143.8 vs 166.1px로 **공간·프레임 위협은 동급**, 봇 피해는 6.67 vs 24.0로 여전히 낮음(3단계 2부 중 검격 구간이 창의 일부·4웨이브 1~2묶음이기 때문).
  - **남은 격차**: 불능 **S2(16.67~23.9/60s·고정 2.1%)는 S3(6.67·5.4%)·S4(10·4.5%)보다 여전히 높다** — S2의 검격 밀도(창 시작부터 4웨이브 반복)가 높기 때문이며, 이 CMD의 후보 범위는 S3 한정(S4·S2 변경은 범위 밖). 따라서 "불능 S2 > S4 ≥ S3"의 지표별 혼재는 완전히 사라지지 않았다. **다음 사이클에서 S4·S2 조정이 필요하면 별도 CMD로 판단**할 항목으로 남긴다(이번 사이클에서 S4·S2 수치 변경 0).
  - C 감도 중 phase300은 봇 피해 10(=S4와 동일)·위협 54.2%·통로 180px로 S4와 비슷해져 3·4단계 차별화가 약함. **phase270**이 3→4 상승(6.67<10)과 대칭 2부(270f/270f)로 가장 균형. phase240은 봇 3.33~6.67로 개선 폭이 작고, phase330은 6.67·통로 180px로 phase270보다 완만. "회전기어 구간 유지" 측면에서 phase270은 0~270f(50%)를 기존 그대로 유지, phase330은 61% 유지하나 전환 후 검격 재가동이 1회뿐(회전 유령시간 차이). **추천 C = phase270**.
  - 공정성 안전: 회전기어+검격 동시 활성 0(구조 초기화 후 검격), 회전기어 통로 55.34px(2px 연속 경로·매 프레임 개방, §4-1), 4px 고정 안전 775점, 봇 전원 생존. 검격 예고 단축 0·탄속/피해/통로 축소 0·폭주 재설계 0·무한 곡선 변경 0.

---

## 4. P3 — 동일 조건 A/B 비교 검증

### 4-1. 회전기어 특별 검증 6항 재확인 (`docs/data/gearknight-balance-cmd019/p3/rotor-special.json`)

①~④: `gearKnight.ts` 회전기어 기하·판정이 무변경(0줄)임을 CMD-018과 같은 6개 설정 재계산으로 대조 — 전 항목 일치(아래 표).

| 설정 | ① falseSafe / 표본 | ① 보수 여유(각도/측) | ② 중앙 피해 / 표본 | ② 안전 내부 경계 | ③ 실효 통로 최소 chord | ④ 접선(플레이어 대비) · 수평 훑기 |
|---|---|---|---|---|---|---|
| easy | **0** / 30,960 | +9.8°대 | **0** / 29,880 | 83px | 64.93px(arc 68.51, drawn 101.0) | 0.121px/f(4.7%) · 2.0 |
| normal | **0** / 30,960 | +10.2°대 | **0** / 33,480 | 93px | 56.68px(arc 59.15, drawn 94.67) | 0.179(6.9%) · 2.3 |
| hard | **0** / 30,960 | +10.2°대 | **0** / 37,080 | 103px | 42.13px(arc 43.55, drawn 82.12) | 0.246(9.5%) · 2.6 |
| impossible | **0** / 30,960 | +10.2°대 | **0** / 37,080 | 103px | 54.18px(arc 56.18, drawn 94.14) | 0.197(7.6%) · 2.21 |
| endless-c12 | **0** / 30,960 | +10.2°대 | **0** / 37,080 | 103px | 54.18px | 0.228(8.8%) · **2.652(102%, 초과)** |
| impossible-gap50(S4) | **0** / 30,960 | +10.2°대 | **0** / 37,080 | 103px | 63.99px(arc 66.60, drawn 103.96) | 0.197 · 2.21 |

(CMD-018 대비 check1/check2 완전 동치, check3 최소 chord ±0.05px 이내[샘플 각도 간격 차이], `geometryMatchesCmd018`에 저장. 표시 통로-판정 falseSafe 0·중앙 피해 0 재확인.)

⑤ 2px 시간연속 도달가능성 — **다중 회전기어 대응판**(모든 회전기어를 안전 마스크에 포함, 임의 회전기어 내부→모든 회전기어 밖 이탈 판정 / CMD-018의 단일 회전기어 `find` 한계 보완):

| 시나리오(후보) | 회전기어 프레임 | 최대 회전기어 | 내부 첫 도달 | 이탈 도달 | 연속 경로 | 통로 매 프레임 개방 | 최소 개방 chord(각 기어) |
|---|---|---|---|---|---|---|---|
| easy A S3 `rotor`(1대) | 381 | 1 | 130f | 162f | **존재** | 381/381 | 68.26px |
| normal A S3 `rotor`(2대, 0.32/0.68 레인) | 405 | 2 | 114f | 148f | **존재** | 405/405 | 58.92px |
| 불능 S3 기준선 `rotor+throw` | 457 | 1 | 123f | 157f | **존재** | 457/457 | 55.34px |
| 불능 S3 B `rotor+throw+chain` | 457 | 1 | 123f | 155f | **존재** | 457/457 | 55.34px |
| **불능 S3 C phase270** | **270** | 1 | 123f | 152f | **존재** | 270/270 | 55.34px |
| 불능 S4 기준선(대조) | 457 | 1 | 123f | 154f | **존재** | 457/457 | 65.74px |

- 후보 C는 전환 시점(270f)에 회전기어가 깔끔히 제거되어 그 이후 프레임은 회전기어 없음 → 회전기어 존재 프레임 270 전부에서 내부 진입·이탈 경로와 통로 ≥55.34px가 유지됨. normal A S3(2대)도 첫 회전기어 기준 내부→전체 회전기어 밖 이탈 경로 존재·두 기어 모두 매 프레임 통로 ≥58.92px.

⑥ 다른 공격 중첩 시 통로 확보 — 다중 회전기어 대응판(각 기어 원호 chord에서 모든 회전기어·던진 기어·연쇄 기어·잔류 검격 제외; 4px 격자 통로점 대조):

| 시나리오(후보) | 회전기어 프레임 | 통로 0 프레임(어느 기어든) | 각 기어 기준 0 프레임 | 최소 개방 chord(각 기어/최선) | 봇 r0/r12/r24 (생존/피해) |
|---|---|---|---|---|---|
| easy A S3 `rotor`만 | 381 | **0** | **0** | 68.26 / 68.26px | 0/0/0 피해, 생존 |
| normal A S3 `rotor` 2대만 | 405 | **0** | **0** | 58.92 / 58.92px | 0/0/0, 생존 |
| 불능 S3 기준선 `rotor+throw` | 457 | **0** | **0** | 55.34 / 55.34px | 0/0/0, 생존 |
| 불능 S3 B `rotor+throw+chain` | 457 | **0** | **0** | 55.34 / 55.34px | 4/4/4, 생존 |
| **불능 S3 C phase270** | 270 | **0** | **0** | 55.34 / 55.34px | 1/1/1, 생존 |
| 불능 S4 기준선(대조) | 457 | **0** | **0** | 65.74 / 65.74px | 2/2/2, 생존 |

### 4-2. 후보 A/B/C별 검증 체크리스트 (P3)

| 항목 | 기준선 | 후보 A | 후보 B | 후보 C |
|---|---|---|---|---|
| 쉬움·보통 1~3단계 회전기어 중첩 | 위반(S3/S4 75%) | **0**(4,000표본) | – | – |
| 3단계=4단계 동일 | easy/normal 동일 | **0/4,000 동일** | – | – |
| 불능 3단계 압박 부족 완화 | 위협 11.7%·봇 0 | – | 21.3%/16.67 (과함·역전) | **55.0% 검격·봇 6.67·고정 5.4%** |
| 불능 3→4 압박 곡선 | 0→10(상승)·S2 16.67 최고 | – | **16.67→10(역전 악화)** | **6.67→10(상승 복원)**·S2 16.67 여전히 높음(부분 해소) |
| 회피 불가(0px) | 0 | **0** | **0** | **0** |
| 자동 회피 실패 | 1/396(불능 S2 r30) | **0/48**(easy·normal 행) | 0 | 0 |
| 반응 지연별 변화 | – | easy/normal S3 0 전 지연, S4 normal 8/16/12/20 | B 전 지연 동일(16.67/10/13.33) | C 전 지연 6.67(예고 길어 지연 무관) |
| 정지 클리어 비율 | easy 2/30·normal 0/30·불능 0/20 | easy **4/30**·normal 0/30 | 불능 0/20 | 불능 0/20 |
| 4px 고정 안전 | – | 7,014/1,617/2,174/296 | 399 | **775** |
| 폭주·무한 불변 | – | endless/rampage/S4 digest 동일 | 동일(변경은 choose만) | endless 6,000f·rampage 1,447f·S4 540f **digest 동일** |
| 회전기어 6항 | 통과 | 통과(신규 시나리오) | 통과 | 통과 |
| 판정·수치·이동 불변 | – | ✓(diff pickGearSequence만) | ✓ | ✓(시간표만) |

- **피해량 증가만으로 합격 처리 금지**: C의 개선은 피해량/속도가 아니라 **공격 조성(검격·톱니 2부)과 지속성**에서 나왔고, 후보 B는 수치가 더 강해졌는데도 곡선·차별화 기준에서 미채택으로 판정. **단일 지표 완전 단조 증가 강제 금지**: easy/normal S2→S3 봇 피해 하락(학습 단계)·C의 검격 프레임↑/봇 피해 중간값은 서로 다른 지표로 공개 기록.
- `rule.candidateA`(verify.json): `rotorWithOtherInStages1to3: 0`, `sameSetS3S4: 0`, `hardImpossibleUnchanged: true`. `candidateC: rotorSlashSimultaneousFrames 0`(실측 컴포넌트 `coexistRotorSlashFrames 0`).

### 4-3. 한계·주의

- 보통 S3(회전 2대 단독)은 S2(봇 10.67)보다 봇 피해 0으로 낮은 "학습 구간" — GPT가 예상한 후보 A 단점. 정지 생존 3,249/3,249·고정 16.8%·위협 13.5%로 "쉬워도 배울 것은 있는" 수준이나, 사람이 느끼기에 S2→S3에서 긴장이 떨어진다는 체감 피드백이 있으면 후속 조정 대상(이번 사이클 수정 0).
- 불능 S2는 여전히 S3·S4보다 봇 피해·고정 안전에서 강하다(§3-4). S4는 이번 범위 밖이라 0줄 변경.
- 자동 회피·정적 격자는 ghost·시드 표본 근사이며 사람 클리어 확률이 아니다.

---

## 5. P4 — 원자료 품질 보완 4항목 + 회귀

원자료: `docs/data/gearknight-balance-cmd019/p4/raw-quality.json`·`timer-probe.json`·`regression.json`, `p4/input-stuck/inputstuck.log`, `browser/virtual-qa/`.

### 5-1. ① 폭주 정지 피해 `1,172` 단위·집계 재확인

- `1,172`는 **피해가 아니라 `idleSurvivePoints`** — 8px 격자 3,249점 중 정지 플레이어(입력 0, HP5·90f 무적)가 폭주 창 1,447f을 버티는 점 수(시드 9202; 시드 9101은 1,102, row는 `Math.max` = 1,172, 비율 36.1%). `fixedSafePoints` 112(3.4%, 시드 9202; 9101 43)와 구분.
- CMD-018 §3-1 표의 폭주 행: "정지 피해/60s 최악" 칸은 **`–`**(rampage는 `rows`에만 있고 `stageSummaries` 16구간에는 없어 집계에서 빠짐 — 0이라는 뜻이 아님), `1,172`는 "정지 생존 위치" 칸 값.
- 같은 산식(`medianIdleHits × 3600/frames`) 적용 시: row `medianIdleHits` 5(시드별 5·4의 평균 반올림), frames 1,447 → **12.44회/60s(중앙값)**, 최악 격자점 `maxIdleHits` 12 → 29.85회/60s. 시드별: 9101 5×2.488=12.44, 9202 4×2.488=9.95. (다른 구간 창 450~540f는 3600/frames = 6.67~8.0배.)
- 결론: 단위는 "점 수"이며 피해량 환산 시 12.44/60s가 맞다. 원자료에는 `idleSurvivePoints`·`fixedSafePoints`·`medianIdleHits`·`frames`가 모두 분리 저장돼 있어 값 자체 오류는 없고 표기 혼동만 정정 기록.

### 5-2. ② 일반 S1 고정 안전 비율 vs 정지 피해 0 기준

| 항목(정의) | easy S1 `throw` 실측(시드 9101/9202) |
|---|---|
| 고정 안전(fixedSafe): 창 전체에서 피해 판정이 한 번도 닿지 않은 격자점 비율 | 2,772/3,249 = 85.3% · 2,801/3,249 = **86.2%**(row 최대 = `fixedSafeRatioWorst`) |
| 정지 생존(idleSurvive): HP5·90f 무적으로 창 끝까지 HP>0인 점 비율 | 3,062 = 94.2% · 3,061 = 94.2% |
| 정지 피해/60s(중앙값): 격자점별 피격 수의 중앙값 × 3600/frames(450) | medianIdleHits 0·0 → **0** |
| 최악 격자점 피격 수 | maxIdleHits 5·5 (min 0) |
| idleHits==0인 점 집합 vs fixedSafe 집합 | **완전 일치(직접 재계산: 2,772=2,772·2,801=2,801, true)** |

- 즉 "고정 안전 86.2%"와 "정지 피해 0"은 **같은 기준이 아니라 서로 다른 두 지표**이며 모순이 아니다. `idleHits==0 ⇔ fixedSafe`(a점이 한 프레임이라도 위험이면 무적 0 상태에서 첫 피격이 발생하므로)이고 `fixedSafe ⊂ idleSurvive`(추가 8.1%p는 1~4회 피격했지만 90f 무적으로 생존). "정지 피해 0"은 **격자점 중앙값** 기준이라 13.8%의 점이 실제로는 최대 5회 피격된다.
- 명칭 주의: P2Report `stageSummaries`의 `*Worst` 필드(`fixedSafeRatioWorst`·`idleHitsPer60sWorst`)는 실제로는 시퀀스 집합·시드 **최댓값**을 취한다(가장 안전한/피해가 많은 쪽). easy S1은 단일 집합·2시드 중 최대 86.2%·정지 피해율 0.

### 5-3. ③ `SOFT_CAP` 집계 기준과 무한 최대 thrown 70

- 코드 사실(`src/game/gearKnight.ts`): `SOFT_CAP = 16`은 `spawnThrowWave` **지역 상수**(export 없음; `GEAR_THROW_SOFT_CAP`라는 심볼은 없고 테스트 하네스 `tests/gearEndlessHarness.ts`의 `THROW_SOFT_CAP = 16`). 상한 계산은 `countThrownGears(state.thrown)` — **반지름 9(톱니 탄환) 제외, r12 투척 기어만** 센다.
  - **단일 발사 제한**: `n = min(room, max(1, min(6, mods.forceThrows ?? baseCount + extraThrows)))`, `room = max(0, 16 − countThrownGears)`. room 0 → 발사 없음. 웨이브 1회 최대 6발(forceThrows 10이어도 6).
  - **twin 파생 수**: `planTwinThrowWave(room, n)`: `wantPerSide = max(2, min(3, ceil(n/2)))`, `total = max(0, min(room, wantPerSide×2))`, 좌우 합계 ≤ room & ≤ 6, 한쪽 ≤ 3. (수정 전 twin은 room 무시 17~19발 → Beta 4.2.7에서 `twinThrow room` 준수로 수정 완료, `tests/gearTwinThrowRoom.test.ts` 1,398건.)
  - probe: twin 204조합 위반 **0**(maxTotal 6·maxPerSide 3; room 0→0, 1→1, 2→1+1, 3→1+2, 4→2+2, 5→2+3, 6→3+3), 단일 웨이브 80조합(room별 k=0/14/15/16 × mods 5종 × 난이도 4) 위반 **0**, 톱니 r9 20발은 상한에 영향 없음(r9 20 유지).
- **무한 최대 thrown 70**: `state.thrown` 배열 전체 길이(r12+r9). 45,000프레임(18사이클 3단계까지) ghost 재측정: **maxTotal 70 = r12 16 + r9 54**(프레임 36,651, 15사이클 2단계), `maxR12CountThrownGears 16`, `maxR9ChainShots 54`, **r12>16 프레임 0** → `SOFT_CAP`는 무한 후기(extraThrows·extraChainShots 상승)에서도 지켜지며, 70은 상한 위반이 아니라 r12(≤16)와 r9(54)의 합산이다.

### 5-4. ④ 6조합 vs 전체 구간 회피 경로 분석 범위 구분

| 분석 | 무엇을 쟀나 | 표본 | 저장 |
|---|---|---|---|
| CMD-018 `check6_overlap` (6조합) | 회전기어 arcRadius 원 위 **개방 호 chord**(rotorOverlapProbe, 4px 격자 통로점) · 시드 1개/조합 | hard S4 rotor+throw/rotor+slash/rotor+chain, 불능 S4 rotor+throw+chain, 무한 c1 S4 rotor+throw, 무한 c12 S4 rotor+throw+chain = 6조합·seeds 4201~4206 | `docs/data/gearknight-e2e-cmd018/p1/patterns.json` |
| CMD-018 16구간 static/bot | 24px 격자 최대 여유×2("최소 회피 통로")·위협·고정 안전·봇 — 회전기어 원호 chord 아님 | 33집합 × 정적 2시드(9101/9202)+봇 6지연×2시드(7101/7202)=396런, `zeroCorridor` 0 | `.../p2/segments.json` |
| CMD-018 무한 windows | 24px 회피 통로·정적 위협·8px 고정 안전 | 52창(1~13사이클×4단계)·봇 312런 | `.../p3/windows-cycles*.json` |
| **CMD-019 P3 (신규)** | 원호 chord·2px 시간연속 경로(다중 회전기어 대응판)·4px 통로점 — 새 후보 시나리오 | easy/normal A S3, 불능 S3 기준선/B/C, 불능 S4 대조 = 6시나리오(⑤·⑥ 각각) | `docs/data/gearknight-balance-cmd019/p3/rotor-special.json` |

- 서로 다른 표본·지표이므로 "6조합 통로 차단 0"을 "전체 구간"으로 확대 해석하거나 합산하지 않는다. 전체 구간의 회피 가능성은 별도 지표(zeroCorridor 0·봇 생존)로만 주장한다.

### 5-5. ⑤ 잔여 가상 타이머 280ms·800ms 소유자·정리 확인 (`p4/timer-probe.json`)

- 실측 방법: `scripts/gearBalanceCmd019TimerProbe.mjs` — `gearE2eBrowserVirtualQa.mjs`와 같은 가상 rAF/타이머 환경에서 `window.setTimeout` 호출 스택을 기록, 기어 나이트 무한모드 패배(무입력 1판 1,320f)→다시 도전→2판 패배(1,371f)→타이틀로 복귀 후 남은 타이머 확인.
- 결과(타이틀 복귀 직후 잔여 3개): `330ms` = `slashHit` SFX, `280ms` = **`playerHit` SFX**, `800ms` = **`defeat` SFX** — 셋 다 `sound.ts`의 `scheduleRelease(token, tail)`(`delay = max(0.02, seconds)*1000 + 80` → `setTimeout(() => this.releaseVoice(token), delay)`)이며 호출 스택:
  - 280ms: `SoundEffects.scheduleRelease ← play ← playerHit ← GearKnightBattle` (tail 0.20s)
  - 800ms: `SoundEffects.scheduleRelease ← play ← defeat ← GearKnightBattle` (tail 0.72s)
  - 330ms: `sound.scheduleRelease ← play ← slashHit` (tail 0.25s)
- **소유자 = 사운드 모듈의 SFX 보이스 해제(동시 발성 수 카운트 감소) 타이머**. `bestRecords`의 재시도 타이머(`BEST_RECORDS_RETRY_DELAYS_MS=[100,200,400,800,1600]`)와 값 800이 겹쳐 오인 가능했으나 스택상 아님. 전투 루프·전환 예약·기록 타이머 아님.
- **정리 여부**: `scheduleRelease`는 `clearTimeout`로 취소하지 않지만(의도된 일회성), 가상 60프레임(1초) 추가 진행 후 타이머 맵 **0개**(`after60f []`, `after180f []`)로 전부 발화·소멸. 콜백은 `releaseVoice(token)`로 사운드 모듈의 카운트만 감소(게임 상태·DOM·기록·DB 접근 0). 따라서 **누수 아님** — 컴포넌트 언마운트 후에도 1초 이내 자연 소멸하며 최대 동시 수는 SFX 보이스 상한으로 제한. 2판 동안 280ms 8회·800ms 2회 생성 모두 정상 발화.
- 운영 DB 요청/쓰기 0·페이지 오류 0. (참고: `setTimeout`은 오디오 노드 정리 `fadeOutBgm` `(duration+0.25)*1000`=800ms 같은 값도 있으나 이번 시나리오 잔여 타이머의 스택은 전부 `scheduleRelease`였다.)

### 5-6. 정적 회귀·브라우저 회귀

| 항목 | 결과 |
|---|---|
| `npm run typecheck` | **0 errors** (최종 트리·후보 A/B 빌드 트리 각각 rc 0) |
| `npx eslint src` | **0 errors** · 1 warning `BossBattle.tsx:1237`(기존 그대로) — 최종/A/B 동일 |
| `npm test` | **22스위트 5,958건 전부 통과**(닉네임76·인증67·chronoCurve404·achievements51·voidBoss545·voidFade37·gearKnight81·playtest91·gearTwinRoom1398·gearEndless205·gearEndless812485·voidDodge51·voidEndless104·mirrorBoss984·mirrorGenerator255·mirrorRender56·mirrorBattle122·mirrorRampage31·soundBgm139·recordsIntegrity89·recordsWebLocks197·mirrorEdge490). 신규 테스트 0(후보 검증 전용 사이클 — 기존 스위트로 회귀 확인, 하네스 스크립트·원자료로 후보 계측) |
| `npm run test:frame-pacer` | **64/64** |
| env-less `vite build` | 최종 트리(A+C): `index-BtIfVaj8.js` **269,957 B**(gzip 82,465 B, SHA-256 `5deaa595…`) · `GearKnightBattle-hqMqkznL.js` **33,138 B**(gzip 11,221 B, SHA-256 `6604c3c9…`, 기준선 32,777 B 대비 +361) · CSS 38,042 B · `PatchNotesModal-DfBnZ2_.js` 46,647 B. 후보 A 단독 `1a4480e`: chunk `GearKnightBattle-D97gtk1j.js` 32,750 B, index `index-DKMPIeG-.js` 269,957 B. 후보 B 단독 `574debe`: chunk `GearKnightBattle-KzYatG1P.js` 32,758 B, index `index-Db4yr1Dm.js` 269,957 B. 세 트리 모두 build rc 0·typecheck 0·eslint 0 errors |
| dist glitch | `glitch`/`글리치` **0파일** |
| 음원 5트랙 SHA-256 | public=dist 불변: chrono `244c7506…`·gearknight `26bad07e…`·mirror `dac87311…`·title `280d1dba…`·void `649d5956…` |
| 버전 표기 | `TitleScreen.tsx` **Beta 6.3.7 유지**·`package.json` 0.0.0 불변·패치노트 0줄 |
| 게임 코드 diff | `src/components/GearKnightBattle.tsx` +22/−2만(기준 `1d5b050` 대비). 다른 보스 파일·`gearKnight.ts`·`gearKnightCurve.ts`·`gearKnightRender.ts`·`public/` 0줄 |
| 운영 DB | 전 브라우저 시험 `**/rest/v1/**` 차단·요청/쓰기 **0** |
| 브라우저 회귀(후보 최종 트리 dist) | **후보 컴포넌트 QA** `browser/candidate-component-qa.json`: easy A S1 throw→S2 2종→S3 rotor(1대)→S4 throw+slash+chain(회전 0), 4회 반격 승리·오류 0 / normal A S3 rotor **2대**→S4 3종(회전 0)·승리 / 불능 C 3단계 전환(segmentTick 271 표시)·회전 제거·회전+검격 동시 0·검격 450f 재가동·S4 기준선·폭주→승리 4,497f / **4보스 진입 스모크 크로노·기어 나이트·보이드·미러 4/4**(canvas 480·전투 시작 버튼 소멸·오류 0·DB 0) · **CMD-018 가상 QA t1~t4 재실행** `browser/virtual-qa/`: t1 HUD 8/10/12·12→13 정확·`도달 13사이클 1단계`·구 기준 0, t2 전환 스필 5/5 `allZeroDuringWait true`(maxUnits 0), t3 반격 경계 121/122/120/54/53 정확, t4 입력(2.6/4.2px·대각 정규화·상쇄)·모바일 390/320 캔버스 358/231·넘침 0·조이스틱 26px·가로 일시정지·탭 숨김·기록 1건·최고 복원·`timerMsLeft [280,800]` / **inputStuckQa 31/31 통과 + Glitch N/A TimeoutError**(CMD-018과 동일) |

---

## 6. 미검증·한계

- **사람 직접 플레이 0판** — 후보 A·C의 체감(보통 S3 학습 단계의 긴장감, 불능 3단계 2부 전환의 읽기 난이도, S4와의 체감 차)은 승찬님 직접 플레이 영역. 자동 회피 성공률은 사람 클리어 확률이 아니다.
- 10분 이상 단일 자연 생존 미검증(CMD-018 유지 — 이번 사이클 무한은 6,000f digest·45,000f ghost 자원 추적만).
- Android/iOS 실기기 0회, Firefox/WebKit 0회, 하드웨어 가속 GPU·물리 120/144Hz 0회(가상 rAF·headless 소프트웨어 래스터).
- 사람 청취·BGM 밸런스 미검증(음원 불변만 확인).
- 광과민성·시각 안전 보증 없음(`VISUAL_FLICKER_FOLLOWUP_PENDING` 유지 — 이번 사이클 렌더링 코드 0줄 변경).
- 후보 C의 2부 전환은 시각/청각 연출이 메시지·`slashWarn`·`gearChain` 수준(전용 이펙트 없음) — 사람 체감 후 연출 보강 후보.
- 후보 B/C 감도 표본은 CMD-018과 동일한 시드 2개(정적)·2개(봇)×6지연이며, 확률적 분산이 있는 지표(봇 피해)는 표본 오차 가능. 단일 지표 단조 증가를 강제하지 않았다.
- 엔진 검증(하네스)·자동 회피(봇)·가상 rAF 컴포넌트·실기기 검증을 구분해 기록했다. 라이브 검증 없음(미배포).

---

## 7. P5 — 채택 제안·Beta 6.4.0 후보 패치노트 초안

### 7-1. 채택 제안

| 후보 | 커밋 | 제안 | 근거 |
|---|---|---|---|
| **후보 A** 쉬움·보통 `S3 ['rotor']` / `S4 ['throw','slash','chain']` | `1a4480e` | **채택 추천** | 회전기어 불필요 중첩 0(4,000표본)·3≠4(4,000/4,000)·S3 회전 단독 학습(통로 489/372px·고정 53%/17%·정지 피해 0/1·봇 0)·S4 회전 제외 3종 복합(검격 프레임 39%/51%·통로 310/243px·normal 봇 8~20)·회피 불가 0·봇 전원 생존·정지 클리어 easy 2/30→4/30·어려움/불가능/무한 불변·수치·판정 0줄 |
| **후보 C** 불능 3단계 2부 시간표(270f 전환) | `514ba93` | **채택 추천** | 위협 프레임 0→55.0%(S2 55.3%·어려움 S3 55.6% 동급)·유닛 11→42·통로 441.8→143.8px·고정 22→5.4%·봇 0→6.67(3→4 상승 6.67<10 복원)·회전+검격 동시 0·회전 6항 통과(내부 도달 123f·이탈 152f·매 프레임 ≥55.34px)·회피 불가 0·수치·속도·예고 불변·폭주/무한/S4 불변 |
| **후보 B** 불능 3단계 `rotor+throw+chain` | `574debe` (보존) | **미채택 제안** | B0 위협 21.3%·봇 16.67·고정 3.4%로 4단계(20.2%·10·4.5%) 초과 역전·패턴 집합이 4단계와 동일(차별화 0); B1~B4 변형 모두 4단계 이상 또는 동일 |
| 후보 B(시간 분할, P1) | – | 미채택·설계 메모만 | 후보 A로 차별화 충족, 추가 스케줄러 복잡성 불필요 |

- 최종 제안 조합: **`1a4480e`(A) + `514ba93`(C)** = 현재 브랜치 트리(`tmp/gearknight-balance-cmd019`, HEAD `514ba93` + 문서 커밋). 후보 B `574debe`는 이력 보존(채택 시 제외).
- **미채택도 정상 완료** 원칙에 따라, GPT 기술 검수가 후보 A/C의 밸런스 방향(특히 보통 S3 학습 구간의 S2 대비 하락, C의 S4 대비 검격 프레임 역전)을 부적절하다고 판정하면 후보 미채택·현행 유지로 종료 가능.
- 채택 시 제안: **MINOR `Beta 6.4.0` 후보**(현 표기 `Beta 6.3.7` 유지 — 이번 사이클 표기 변경 0). 릴리스 절차는 별도 CMD(최신 `origin/main` 확인·버전/패치노트·게이트 10항·라이브 스모크)로 진행.

### 7-2. Beta 6.4.0 후보 패치노트 초안 (승인 시 사용 · 실제 배포 시각 KST는 릴리스 시 확정)

> 버전 `Beta 6.4.0` · 제목 **「기어 나이트 난이도 곡선 개선」** · 태그 `밸런스 조정` · 날짜 `YYYY.MM.DD HH:MM KST`(게시 시작 시각)
> ① 쉬움·보통 난이도에서 3단계는 회전기어 단독 학습 구간, 4단계는 회전기어 없이 기어 던지기·검격·기어 톱니를 조합하는 구간으로 구분했습니다. (회전기어와 다른 공격이 불필요하게 겹치던 문제를 정리했습니다.)
> ② 불가능 난이도 3단계는 전반 4.5초 회전기어+기어 던지기, 후반 4.5초 기어 던지기+검격+기어 톱니로 이어지는 2단계 시간표로 압박을 보강했습니다. (회전기어가 지나간 뒤 검격이 시작됩니다.)
> ③ 공격 속도·피해량·판정 범위·이동 속도와 어려움 난이도, 4단계 불가능 폭주, 무한모드 난이도 곡선은 변경되지 않았습니다.
> ④ 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.

### 7-3. 다음 단계

- 이번 사이클은 **보고·기록만** — GPT 스레드 보고 후 판정·다음 CMD를 받아 `docs/GPT_TO_PICKLE.md` 하단에 기록. 새 CMD가 내려와도 착수·배포하지 않는다.
- GPT 처분에 따른 후속 순서(예정): CMD-019 검수 → 보이드 전수 QA → 미러 → 4보스 종합 → Glitch 후보 검토.

---

## 8. 산출물·재현·커밋 기록

- 문서: 이 문서(`docs/GEARKNIGHT_BALANCE_CMD019_20261228.md`)
- 원자료(`docs/data/gearknight-balance-cmd019/`):
  - `p1/candidate-a.json` — 후보 A 5행(4 후보 + normal 1대 감도) + 기준선 충실도 2행·시퀀스 분포 4,000회
  - `p2/impossible-s3.json` — 불능 15행(기준선 S2/S3/S4 재실행·B0~B4·C phase270/240/300/330·chain@210·phase270 TS/TC)·분포·기준선 참조
  - `p3/rotor-special.json` — 회전기어 ①~④ 재계산·CMD-018 일치, ⑤ 2px 다중 회전기어 도달성 6시나리오, ⑥ 중첩 통로 6시나리오
  - `p3/verify.json` — 정지 전체 판 7그룹, 4px 고정 안전 8시나리오, 전체 판 봇 22런, 무한/폭주/S4 불변, 규칙 확인, 하네스 충실도
  - `p4/raw-quality.json` — ①~④, `p4/timer-probe.json` — ⑤ 타이머 스택 실측, `p4/regression.json` — 정적·빌드 회귀, `p4/input-stuck/inputstuck.log`
  - `browser/candidate-component-qa.json`·`browser/virtual-qa/`(t1~t4 JSON·PNG)
- 신규 스크립트(`scripts/`): `gearBalanceCmd019Segments.ts` · `gearBalanceCmd019Rotor.ts` · `gearBalanceCmd019Verify.ts` · `gearBalanceCmd019P4.ts` · `gearBalanceCmd019BrowserQa.mjs` · `gearBalanceCmd019TimerProbe.mjs` · 하네스 확장 `gearE2eHarness.ts`(`setBalanceExperiment` — 기본 null 기준선 동일)
- 실행 예:
  - `npx esbuild scripts/gearBalanceCmd019Segments.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearBalanceCmd019Segments.mjs && node .tmp-test/gearBalanceCmd019Segments.mjs p1` (또는 `p2`)
  - `npx esbuild scripts/gearBalanceCmd019Rotor.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearBalanceCmd019Rotor.mjs && node .tmp-test/gearBalanceCmd019Rotor.mjs`
  - `npx esbuild scripts/gearBalanceCmd019Verify.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearBalanceCmd019Verify.mjs && node .tmp-test/gearBalanceCmd019Verify.mjs`
  - `npx esbuild scripts/gearBalanceCmd019P4.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearBalanceCmd019P4.mjs && node .tmp-test/gearBalanceCmd019P4.mjs`
  - `PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu QA_PORT=4642 QA_DIST=dist QA_OUT=docs/data/gearknight-balance-cmd019/browser node scripts/gearBalanceCmd019BrowserQa.mjs`
  - `… QA_PORT=4641 QA_DIST=dist QA_OUT=docs/data/gearknight-balance-cmd019/p4 node scripts/gearBalanceCmd019TimerProbe.mjs`
- 커밋(로컬 브랜치 `tmp/gearknight-balance-cmd019`만):
  - `1a4480e` 후보 A · `574debe` 후보 B · `514ba93` 후보 C(B 대체) · 이후 문서·원자료·하네스 커밋(하기 `git log`)
- 경계: 미배포·`origin/main` push 0·버전/패치노트 0·음원 0·운영 DB 0·기존 worktree 미수정.


---

## 9. GPT 기술 검수 결과 (2026-12-28 05:57 KST · `COMPLETED` · `RELEASE_CANDIDATE_ACCEPTED` · 다음 작업 `CMD-20261225-020` `READY_FOR_NEXT_CYCLE`)

- 원문 전문·CMD-020 원문은 `docs/GPT_TO_PICKLE.md` 하단 「GPT 검수 — CMD-20261225-019」에 기록.
- **판정**: 기술 검수 합격 · **후보 A `1a4480e` 채택 · 후보 B `574debe` 미채택(이력 보존) · 후보 C `514ba93` 채택 · 최종 릴리스 후보 A+C**. 보통 3단계 회전기어 **2대 유지**(1대 감도는 쉬움과 차별성 약화), 보통 2→3단계 봇 피해 하락은 학습 구간으로 수용, 쉬움 정지 클리어 2/30→4/30은 추적 항목.
- **불능 S2 잔여 격차**: 이번 범위에서 S2·S4 추가 조정 없음. `GEARKNIGHT_DIFFICULTY_CURVE_FOLLOWUP_PENDING`으로 기록, 승찬님 직접 플레이에서 실제 문제 확인 시 재조정. 전체 판 자동 클리어 3/6→5/6은 표본이 적어 실제 클리어율 상승으로 단정하지 않음.
- **표현 정정(GPT 지시 반영)**: 후보 C 고정 안전 5.4%는 S2(2.1%)·S4(4.5%) **사이 값이 아니라 두 단계보다 높은 값**(기준선 22.0% 대비 크게 개선). 본 문서 §3-4 두 곳 정정 완료.
- **P4 5항목 전부 합격**(1,172=정지 생존 위치 수 · 지표 분리 · SOFT_CAP 16 · 6조합/전체 구간 구분 · 280/330/800ms=사운드 보이스 해제 일회성 타이머 — 이전 bestRecords 추정 정정 인정). 표기 기준: 90f 무적 적용 실제 피해 이벤트 수·가상 피격 누적량·HP 감소량을 혼용하지 않고, 폭주 12→29.85 환산값과 HP5 생존점 지표를 별도 정의.
- **Beta 6.4.0 패치노트 확정(MINOR · 「기어 나이트 난이도 곡선 개선」 · `밸런스 조정` · `YYYY.MM.DD HH:MM KST`=실제 릴리스 게시 시작 시각)**:
  1. 쉬움·보통 난이도의 3단계를 회전기어 단독 학습 구간으로 변경하고, 4단계는 기어 던지기·검격·기어 톱니를 조합하는 구간으로 구분했습니다.
  2. 불가능 난이도의 3단계는 전반부 회전기어와 기어 던지기에서 후반부 기어 던지기·검격·기어 톱니로 이어지는 복합 공격으로 개선했습니다.
  3. 기존 공격 속도·피해량·판정 범위·플레이어 이동 속도와 어려움 난이도, 불가능 4단계 및 최종 폭주, 무한모드 난이도 곡선은 변경되지 않았습니다.
  4. 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.
- **다음 작업 `CMD-20261225-020` Beta 6.4.0 최종 릴리스 검증 및 자율 배포**: Tier 1 · 채택 A+C · 직전 정상 Beta 6.3.7 `af38d23` · 최종 게이트 통과 조건부 자율 배포 · `READY_FOR_NEXT_CYCLE`. 신규 worktree `/workspace/BBS_beta_640_release_cmd020` · 브랜치 `tmp/beta-640-release-cmd020`. P0 A+C 후보 분리(B 잔존 0·C는 B 대체 커밋이므로 독립 cherry-pick 가정 금지) → P1 269/270/271f 전환 경계·다중 주사율·일시정지·재시도·S4/폭주/승리 등 13항+내부 플레이어 시작 위치 분포 → P2 영구 회귀 테스트 6계약+최종 게이트 12항 → P3 자율 배포(게이트 10항) → P4 Pages·Vercel 라이브 스모크 16항 → P5 릴리스 보고·롤백(Beta 6.3.7 `af38d23`, 공격 조합 변경 코드 커밋까지 되돌리는 절차 포함)·산출물 `docs/RELEASE_PREP_BETA_6_4_0_20261228.md`·`docs/data/beta-640/{release,live,live/vercel}/`·CHANGELOG·로드맵·마스터 계획·GPT_TO_PICKLE. 이후 보이드 전수 QA 예정.
- **이번 사이클은 기록·보고만 완료 — CMD-020 착수·push·배포 0.**
