## [2026-12-11] Gear Knight 복합 단계 투척 복구 — SOFT_CAP에서 톱니 탄환 제외 (UI Beta 4.2.7)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md`의 GPT 결정(Gear Knight 2~4사이클 QA 검수). 1순위 지시 — `spawnThrowWave`의 개체 수 계산에서 톱니(chain) 탄환을 제외하고 실제 투척 기어만 SOFT_CAP에 반영한다. 이슈 1(검격 4웨이브 배치)은 **별도 작업**이라 손대지 않았다.
- **버전**: `Beta 4.2.6` → **`Beta 4.2.7`** (PATCH: 설계 의도와 화면이 다르던 버그 수정)
- **원인**: `spawnThrowWave`의 `SOFT_CAP = 16`이 `state.thrown.length`를 셌다. 톱니 패턴이 발사한 탄환(`r = 9`)도 같은 배열에 쌓이므로, 톱니 한 묶음(25~30발)만으로 상한이 차 `room === 0`이 되어 투척 웨이브가 통째로 반환됐다.
- **수정**: `countThrownGears()`(톱니 탄환 제외 카운트)와 `CHAIN_BULLET_RADIUS = 9` 상수를 `gearKnight.ts`에 추가하고, SOFT_CAP 판정을 그 함수로 바꿨다. 톱니 탄환 생성 코드는 상수 참조로만 바뀌었다(값·속도·수명·판정 불가).
- **변경 파일**: `src/game/gearKnight.ts`(게임 로직 3부분 — 상수·카운터·SOFT_CAP 1줄), `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`, `tests/gearEndlessHarness.ts`(투척 기어 최대 동시 수 계측·상한 초과 판정 정합), `tests/gearEndless.test.ts`(+21건), `scripts/gearEndlessReport.ts`, 이 문서·로드맵·QA 매트릭스
- **수치 비교** (동일 하네스·동일 시드 1~3, 2·3·4사이클 × 1~4단계 36케이스)

| 항목 | 수정 전 (`7266500`) | 수정 후 (`Beta 4.2.7`) |
| --- | --- | --- |
| 투척 시도 | 208 | 208 |
| 실제 생성 투척 기어 | 465 | **867** |
| SOFT_CAP 억제(웨이브) | **93** | **0** |
| 최대 동시 투척 기어 | 16 | 17 |
| chain 발사 탄환 | 1,920 | 1,920 (**불변**) |
| 자동 회피 피격 | 20 (투척 7·검격 13) | 22 (투척 6·검격 16) |

| 사이클-단계 | 창당 기어 전 → 후 | 최대 동시 투척 기어 전 → 후 |
| --- | --- | --- |
| 2-1(투척) | 24.0 → 24.0 | 12 → 12 |
| 2-2(투척+톱니) | 4.0 → **24.0** | 4 → 12 |
| 2-3(투척+검격+톱니) | 4.0 → **24.0** | 4 → 12 |
| 2-4(회전+투척) | 12.0 → 12.0 | 4 → 4 |
| 3-1(투척+톱니) | 5.0 → **30.0** | 5 → 12 |
| 3-2(검격+톱니) | 0 → 0 | 0 → 0 |
| 3-3(투척+검격+톱니) | 5.0 → **30.0** | 5 → 12 |
| 3-4(회전+투척+톱니) | 2.0 → **12.0** | 2 → 5 |
| 4-1·4-2(투척+검격) | 36.0 → 36.0 | 16 → 16 |
| 4-3(투척+검격+톱니) | 6.0 → **40.0** | 6 → 17 |
| 4-4(회전+투척) | 21.0 → 21.0 | 9 → 9 |

- **불변 확인**: 톱니 생성·충돌·피해·수명(창당 chain 발사 수 1,920발 동일), 검격 배치·판정 폭·발사 순서·예고, 회전기어, 난이도 표, DB·인증·저장 구조. `git diff`에서 `src/` 변경은 위 3부분뿐이다.
- **부작용**: 복합 단계 압박이 설계값으로 돌아오면서 자동 회피 피격이 20→22회, 평균 피해 0.86→1.00 HP로 올랐다. 또 `twinThrow`가 `room`을 무시하는 이슈(4-4)가 이제 실제로 **1건** 관측된다 — 4-3에서 동시 투척 기어 17개(상한 16 초과 1). 이번 범위를 넘으므로 수정하지 않았다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`), 전체 테스트 **1,456건 통과**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 42 · **gear-endless 205** · void-dodge 51 · void-endless 104), `npm run build` 성공(405.24kB / gzip 118.11kB).
- **미검증**: 사람 체감 난이도(특히 2-3·3-3 복합 압박), 지속 라이브 플레이(원격 브라우저 입력 1회 = 1프레임), 모바일 실기기·좁은 화면 HUD, 콘솔 오류 0건.

## [2026-12-11] Gear Knight 무한모드 2~4사이클 QA (도구 전용 · UI Beta 4.2.6 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/GPT_TO_PICKLE.md`의 GPT 결정(다음 작업: Gear Knight Endless 2~4사이클 QA). 게임 코드·난이도 수치·버전·패치노트·DB·인증·저장 구조를 바꾸지 않고 2·3·4사이클을 계측한다.
- **버전**: 올리지 않는다. **게임 코드 `src/` 0줄**·프로덕션 번들 무변경이므로 UI는 **`Beta 4.2.6`** 그대로다.
- **추가한 파일**: `tests/gearEndlessHarness.ts`(컴포넌트 무한모드 보스 턴 루프 재현 하네스 — 실제 엔진 함수 4개·표 3개 호출, 시드 고정), `tests/gearEndless.test.ts`(회귀 184건), `scripts/gearEndlessReport.ts`(리포트), `docs/GEAR_KNIGHT_ENDLESS_QA_2_4.md`(상세), `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md` 28장, `docs/DEVELOPMENT_ROADMAP.md`, `package.json`(`test:gear-endless`·`report:gear-endless`, `npm test` 포함)
- **계측 조건**: 2·3·4사이클 × 1~4단계 × 시드 1~3 = **36케이스**(창 480~540f) + 안전 경로 격자 분석 6케이스. 난이도는 무한모드 고정 `impossible`. 회피 정책은 룩어헤드 빔(20f·beam 14·9방향).
- **핵심 결과**

| 항목 | 결과 |
| --- | --- |
| 표 조합 대조 | 12개(2·3·4사이클 × 1~4단계) 전부 일치. 회전기어 단계는 검격 제외·교차 투척/2연타/추가 투척 차단 |
| `slashEcho` | **3사이클 2·3단계에서만 실제 발생**, 창당 8개, 1차 발사 **54f 뒤** 같은 위치·폭(48/48 일치), 1차 잔류 45f → **판정 공백 9f**. 3-1은 검격 없음(0개), 3-4는 공정성 규칙으로 꺼짐, 2·4사이클 없음 |
| 검격 예고/판정 | 판정 `width/2+7` = 그려진 띠 `width/2` + 플레이어 반지름, 경계 0.01px 일치. 예고 중 피해 0, 발사 순서 위치 오름차순 `36+12i` |
| 회전기어 | 최대 동시 1개, 통로 45° = 96.6px(호 반경 123px), 안전 셀 소멸·도달 불가 **0프레임**, 2·3·4사이클 4단계 자동 정책 사망 0 |
| 교차 투척(2·4사이클) | 웨이브당 6기어, 동시 15~16기어(상한 16), 24px 이내 겹침 쌍 최대 13 |
| 곡선 귀환(4사이클) | 측면 이탈 평균 26.9px(최대 29.2px), 회수 시간 88.9f → 96.4f, 회수 304/304 복귀 |
| 자동 회피 결과 | 36케이스 총 피격 32회(검격 26·투척 6), 평균 피해 1.58/5. 실제 컴포넌트 40,000f 주행에서 2~4사이클 완주·17사이클 4단계 생존(피격 2회), 창 진입 68회 HUD 일치 |
| **발견 이슈(수정 안 함)** | ① 검격 4웨이브 위치 간격 65px 규칙이 53%에서 깨짐(대역 겹침 49%, 빈 구간 최소 20.2px) ② 톱니 탄환이 SOFT_CAP 16을 차지해 복합 단계 투척이 최대 6회 억제 ③ 4사이클 1·2단계 교차 투척 상한 붙박이·밀집 ④ `twinThrow`가 `room` 무시 → SOFT_CAP 초과 이론 가능(관측 0) |

- **해석**: 2~4사이클은 **구조적으로 설계대로 동작**한다(조합·공정성 규칙·예고/판정·회전기어 통로·회수). 문제는 수치가 아니라 **배치·상한의 상호작용**이다. 검격 배치는 의도한 65px 간격을 못 지켜 판마다 위험 배치가 크게 흔들리고, 톱니 탄환이 투척 상한을 잡아먹어 "투척+톱니 복합" 단계가 톱니 단일 압박이 된다.
- **후보안(구현하지 않음)**: A 현상 유지 / B 검격 위치를 65px 보장 구간에서 분할 배치 / C SOFT_CAP을 일반 투척만 세도록 수정 / D `twinThrow`에서도 `room` 재확인. 모두 승인 후에만 다룬다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`), 전체 테스트 **1,435건 통과**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 42 · **gear-endless 184** · void-dodge 51 · void-endless 104), `npm run build` 성공(405.17kB / gzip 118.08kB). 배포는 프로덕션 번들 무변경이라 수행하지 않았다.
- **미검증**: 사람 체감 난이도(특히 4-2 밀집 시인성), 1~2사이클 **지속 라이브 플레이**(원격 브라우저는 입력 1회 = 1프레임), 모바일 실기기·좁은 화면 HUD, 콘솔 오류 0건, 렌더링(하네스는 fake canvas).

## [2026-12-11] Void 무한모드 9~12사이클 압박 계측 (도구 전용 · UI Beta 4.2.6 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 30장·`docs/GPT_TO_PICKLE.md`의 GPT 승인 — 무한모드 9·10·11·12사이클 × 1~4단계 × 시드 1~6을 기존 자동 회피 하네스로 계측하고, 1·6·12 비교와 13·14사이클 상한 재사용·패턴 회전을 확인한다.
- **버전**: 올리지 않는다. **게임 코드 `src/` 0줄**·프로덕션 번들·DB·기능 플래그 무변경이므로 UI는 **`Beta 4.2.6`** 그대로다.
- **추가·변경한 파일**: `tests/voidDodgeHarness.ts`(무한모드 `scenario:'endless'`·`cycle`·`stage`·`singleStage`, 탄환 생성시점 종류별 집계, 패턴 발동 계수, 적용 파라미터 기록), `tests/voidEndless.test.ts`(회귀 104건), `scripts/voidEndlessReport.ts`(리포트, 수집/출력 2단계), `docs/VOID_ENDLESS_CYCLES_9_14_20261211.md`(원자료), `docs/VOID_QA_MATRIX.md` 31장, `docs/VOID_DODGE_HARNESS.md`, `package.json`(`test:void-endless`·`report:void-endless`, `npm test` 포함)
- **계측 조건**: 192케이스(사이클 8 × 단계 4 × 시드 6) · 총 **105,408f**(1,756.8초) 실행 · `analyzeEvery=1`(매 프레임 8px 격자, 0px만 1px 재확인) · lookahead 32f·빔 20·붕괴 예고 인지 · 초기 (240, 396)
- **핵심 결과**

| 항목 | 결과 |
| --- | --- |
| 12-4 최대 동시 탄환 | **143발**(궤도 104 + 파동 28 + 파편 12) — 14장의 정적 추정 "궤도 104발" 실측 확인 |
| 4단계 최대 탄환 1·6·9·10·11·12 | 94 / 142 / **143·141·144·143** (1→6에서 상승, 6→12는 평탄) |
| 24판 총 피격 1·6·9·10·11·12 | 3 / 9 / 10 / 10 / 6 / 5 (12사이클이 가장 적다) |
| 적용 `pullMax` | 1.0500 → 1.2000(+13.3%), 12사이클에 상한 도달, 13+ 재사용 |
| 적용 `compress.depth` | 1단계 0.5562→0.6000, **2단계 9사이클·3단계 6사이클·4단계 1사이클부터 0.6000 포화** |
| 13·14사이클 | 7개 파라미터 전부 12행과 동일(실행값 확인). 회전은 `cycle>=13` 이진 조건이라 13=14이며 2단계 +flip·3단계 +collapse만 다르다 |
| 13-3 vs 12-3 | 같은 수치에서 13-3 최소 여유 중위 2.69px·피격 2회 vs 12-3 31.01px·0회 → 회전이 실제로 무겁게 만든다 |
| 0px 여유·압축 강제 이탈 | 분석 105,408f에서 **0건·0건**(가장 좁은 프레임도 맞지 않는 표본 81.3%) |
| 같은 프레임 생성탄 피격 | 9~12사이클 피격 31건 중 **13건(42%)** — 궤도 파동이 플레이어 링 위에 예고 없이 생성 |

- **해석**: 9~12사이클은 **평탄**이고 12-4가 급등하지 않았다. 큰 상승은 **1→6사이클**(4단계 탄환 94→142, 총 피격 3→9)이다. 사이클 상승분은 창 +32%·cadence −15%·속도 +10%·탄환 +4로 나타나며, 흡인은 상한 안, 압축 4단계는 1사이클부터 포화다.
- **후보안(구현하지 않음)**: A 현상 유지 / B 4단계 압축 상한의 사이클 분리 / C 13+ 회전을 사이클마다 순환 / D 궤도 파동 생성 예고 추가. 모두 승인 후에만 다룬다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(경고 1, 기존 `BossBattle.tsx`), 전체 테스트 **1,251건 통과**(nickname 76 · chrono 404 · achievements 51 · void 523 · gear 42 · void-dodge 51 · **void-endless 104**), `npm run build` 성공.
- **발견·수정(도구 계층)**: 하네스의 발동 횟수가 **단계 시작 패턴을 세지 않아** "붕괴 폭발 > 차지"(6-1 12/18) 같은 불가능한 값이 나왔다. `pendingEvents`로 시작 이벤트를 합산하고 회귀 테스트로 고정했다(수정 후 18/18). 31-8 참고.
- **미검증**: 9~12사이클의 사람 체감(12-4의 실제 빡빡함, 6→12 완만한 상승의 체감), 모바일 실기기 시인성·발열, 콘솔 오류 0건, 반려(반격 실패) 흐름·히트스톱·HP 이월.

## [2026-12-11] 보이드 최종 폭주 — 특이점 붕괴 폭발 복구 (UI Beta 4.2.6)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 28-7의 GPT 결정(**A안**). 자동 회피 하네스가 폭주 1·4·5구간에서 `collapseCharge`만 반복되고 `collapseBlast`가 0회임을 실측했다. 5구간("마지막 붕괴")은 공격이 전혀 없었다. 원인은 붕괴 재발동 간격 `round(230 × cadenceScale)`이 폭주 `cadenceScale`(0.55/0.55/0.5) 때문에 106·106·97f로 줄어 차지 120f보다 짧아진 것이다.
- **변경한 파일**: `src/game/voidBoss.ts`(상수 2개 + `startVoidPattern('collapse')` 1줄), `tests/voidBoss.test.ts`(신규 41건), `tests/voidDodge.test.ts`(5장 교체 5건), `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, 문서 3종
- **구현**: `VOID_COLLAPSE_CHARGE_FRAMES = 120`(차지 시간, 값 불변)과 `VOID_COLLAPSE_MIN_INTERVAL_FRAMES = 121`(재발동 하한)을 추가하고, 재발동 타이머를 `Math.max(Math.round(230 × cadence), 121)`로 계산한다. 차지 리터럴 120 두 곳(`c.charge`, 붕괴 흡인 부스트 비율)은 같은 값을 쓰는 상수로 교체했다(동작 동일).
- **왜 121f인가**: 실측 프레임 순서(`maintainPatterns` → `stepVoid`)에서 차지는 시작 프레임을 0으로 둘 때 **119프레임째에 폭발**하고, 재발동은 **간격번째 프레임**에 일어난다. 간격 121f면 폭발(119f) 뒤 2프레임 뒤에 다음 차지가 시작한다. 간격 120f는 폭발한 바로 그 다음 프레임에 재시작해 폭발 연출이 1프레임으로 잘리고, 119f 이하는 폭발 자체가 나지 않는다(원래 결함).
- **불변(0줄)**: 차지 120f, 폭발 탄환 수·속도·안전 통로 15°, 폭주 구간 길이 240/360/414/180/180f(총 1,374f), 다른 패턴 mods, 예열 120f, 1~4단계 타이밍, DB·인증·기능 플래그·저장 구조.
- **실측(헤드리스, 실제 `voidBoss.ts` + `VoidBattle.tsx` 루프 순서 재현, 시드 1, 플레이어 중앙 고정)**

| 항목 | Beta 4.2.5 | Beta 4.2.6 |
| --- | --- | --- |
| 폭주 1구간 charge / blast | 0·106·212 / **0회** | 0·121 / **119f 1회** |
| 폭주 4구간 charge / blast | 1014·1120 / **0회** | 1014·1135 / **1133f 1회** |
| 폭주 5구간 charge / blast | 1194·1291 / **0회** | 1194·1315 / **1313f 1회** |
| 폭발 1회 탄환(파동+파편) | — | 1구간 26 · 4구간 34 · 5구간 32 |
| 구간 최대 동시 탄환 | 0 / 84 / 0 | **26 / 118 / 32** |
| 불가능 1단계 charge / blast | 0·193·386 / 119·312·505 | **동일** |
| 불가능 4단계 charge / blast | 0·178·356·534 / 119·297·475 | **동일** |
| 재발동 타이머 | 106 / 106 / 97 | **121 / 121 / 121**(불가능 193/178, 무한 12사이클 164, 어려움 212, 보통 230, 쉬움 288은 불변) |

- **난이도 영향(하네스 시드 1~6, `npm run report:void-dodge`)**

| 항목 | Beta 4.2.5 | Beta 4.2.6 |
| --- | --- | --- |
| 불가능 4단계+폭주 완주 | 6/6 | **6/6** |
| 총 피격(전부 1~4단계) | 7회 | **7회**(같은 시드·같은 프레임) |
| 폭주 구간 피격 | 0회 | **0회** |
| 폭주 단독 완주/피격 | 6/6 · 0회 | **6/6 · 0회** |
| 폭주 단독 최소 여유 | 23.78~29.08px | **6.48~10.22px**(양수 유지) |
| 폭주 단독 최대 동시 탄환 | 112발 | **118발**(4구간) |
| 0px 여유(이론상 회피 불가) | 0건 / 8,802프레임 | **0건 / 8,802프레임** |

- **급등 판정**: 완주율·피격 수가 전과 같고 폭주 구간 피격이 0으로 유지되어 **급등은 관측되지 않았다**. 다만 1구간은 탄환이 0→26발이 되어 폭주 단독 최소 여유가 29px→10px로 줄었다(여전히 양수). 새로 생긴 탄환은 120f(2초) 예고 뒤 조준점에서 나가고 4개 안전 통로가 그대로다.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건), 전체 테스트 **1,147건 통과**(nickname 76 · chrono 404 · achievements 51 · **void 523**(482 + 신규 41) · gear 42 · **void-dodge 51**), `npm run build` 성공.
- **회귀 테스트가 실제로 잡는다**: 하한을 제거한 빌드에서 신규 검사가 `폭주 1구간 charge [0,106]`·`blast []`·`타이머 106/106/97`을 그대로 검출했다(복원 후 523건 전부 통과).
- **배포·라이브**: 커밋 `e5a061e`, Actions run `48771084366` — build·deploy **success**. 라이브 `https://surerjw.github.io/BBS/?v=13`: 타이틀 하단 **`Beta 4.2.6`**, 패치노트 최상단 "보이드 최종 폭주 — 특이점 붕괴 폭발 복구"(4개 항목) 노출. 배포 번들(`assets/index-fH6PAIOB.js`)에서 `td=120,t2=td+1`과 `timers.collapse=Math.max(Math.round(230*p),t2)`를 직접 확인했다.
- **미검증**: 폭주 1·4·5구간 폭발의 실제 브라우저 실플레이(이 환경에서 불가능 1~4단계를 키 입력으로 통과할 수 없음), 모바일 시인성, 콘솔 오류 0건.
- **버전**: `Beta 4.2.5` → **`Beta 4.2.6`** (PATCH: 버그 수정 — 폭주 붕괴 폭발 복구)

## [2026-12-11] Void 자동 회피·계측 하네스 (도구 전용 · UI Beta 4.2.5 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 27-8의 GPT 결정 — 불가능 4단계와 최종 폭주에서 "회피 가능 경로"와 "이론상 회피 불가 프레임"을 분리해 계측하는 자동 회피 하네스를 게임 코드 밖에 만든다.
- **버전**: 올리지 않는다. 게임 코드·프로덕션 번들·DB 무변경(도구·테스트 계층만 추가)이므로 UI는 **`Beta 4.2.5`** 그대로다.
- **추가한 파일**: `tests/voidDodgeHarness.ts`(하네스 본체), `tests/voidDodge.test.ts`(회귀 49건), `scripts/voidDodgeReport.ts`(실측 리포트), `docs/VOID_DODGE_HARNESS.md`(구조·정의·한계), `package.json`(`test:void-dodge`·`report:void-dodge`, `npm test`에 포함)
- **변경 0줄**: `src/**` 전체(엔진·컴포넌트·렌더), Supabase·기능 플래그·저장 구조.
- **구조**: `src/game/voidBoss.ts`의 실제 함수(`createVoidEngine`·`startVoidPattern`·`stepVoid`·`voidHitTest`·`voidPlayerGravity`·`voidPatternDue`·`voidStagePatterns`)를 그대로 호출하고, `VoidBattle.tsx` bossTurn 순서(패턴 유지 → `stepVoid` → 이동 전 좌표로 피격 판정 → 피해/무적 → 중력+입력 이동)를 재현한다. 플레이어 2.6px/f·피격 반지름 7·HP 5·무적 90f·압축 54f 유예를 반영하고, 시드 난수로 실행을 결정론적으로 만든다.
- **에이전트**: lookahead 32f·빔 20·8방향+정지. 붕괴 예고(폭발점·남은 프레임·4개 안전 통로)와 궤도 코어 링, 압축 안전 영역 이탈을 위험으로 계산한다. 예고 판독을 끈 대조군도 지원한다.
- **0px 여유 판정**: 그 프레임의 피격 판정 탄환에 대해 아레나를 8px 격자로 훑어 "맞지 않는 위치"가 있는지 확인하고, 0px로 나오면 1px로 재확인한다. 압축 중에는 안전 영역 안만 제한한 판정도 함께 본다.
- **실측 결과**

| 항목 | 결과 |
| --- | --- |
| 불가능 4단계 + 폭주 전체(3,654f) 생존 | **6/6판**(시드 1~6, 전부 폭주 종료까지) |
| 완전 무피격 | 1/6판 · 총 피격 7회(판당 1.17회) · 폭주 구간 피격 **0회** |
| 최소 여유 거리 | 0.73 / -0.41 / -1.26 / -2.52 / -3.28 / -9.75px (시드 1~6) |
| 0px 여유(이론상 회피 불가) | 분석 8,802프레임에서 **0건** |
| 압축 안전 영역 안 강제 이탈 | **0건** |
| 폭주 3구간 | 예고 30f → 수축 192f → 유지 120f → 확장 72f, 최소 halfW 96px, 4구간 경계 점프 0px |
| 기준선(1단계 피격 합계, 시드 1~6) | 정지 21 · 탐욕 1 · 예고 미인지 4 · 예고 인지 **0** |

- **계측으로 확인된 결함(수정 안 함)**: 폭주 1·4·5구간의 붕괴 재발동 간격(97~106f)이 차지(120f)보다 짧아 `collapseBlast`가 한 번도 나오지 않는다. 1구간은 반전만, 4구간은 궤도만, **5구간("마지막 붕괴")은 공격이 없다.** 코드를 바꾸지 않고 기록만 남겼다(수정은 별도 결정).
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건), 전체 테스트 **1,104건 통과**(nickname 76 · chrono 404 · achievements 51 · void 482 · gear 42 · **void-dodge 49**), `npm run build` 성공.
- **미검증**: 실제 브라우저 실플레이(폭주 3구간 예고 캡처)·모바일 실기기·22.9초 체감·콘솔 오류 0건은 그대로 미검증이다. 하네스는 반격 창·히트스톱·파티클·렌더링을 생략하고 입력이 8방향 이산이다.

## [2026-12-11] 보이드 공간 압축 — 30f 예고 추가 · 폭주 1,374f (UI Beta 4.2.5)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 26장에서 GPT가 결정한 **F-4**. 압축은 붕괴(120f 예고)·반전(72f 예고)과 달리 예고 없이 창 시작과 동시에 벽이 다가왔다(경계가 곧 판정). 30f(0.5초) 예고 단계를 추가하고, 폭주 3구간을 384f → **414f**(예고 30 + 수축 192 + 유지 120 + 확장 72)로 조정했다.
- **변경한 파일**: `src/game/voidBoss.ts`(warn phase·상수·stepVoid·폭주 3구간 414f), `src/game/voidRender.ts`(`drawVoidCompressWarn`), `src/components/VoidBattle.tsx`(폭주 HUD 라벨 분리·안내 문구 상수화), `tests/voidBoss.test.ts`(신규 29건), `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, 문서 3종
- **구현**: `VoidCompress.phase`에 `warn`을 추가했다. `startVoidPattern('compress')`는 `warn`으로 시작하고 `stepVoid()`가 정확히 30f 뒤 `shrink`로 넘긴다. 예고 중에는 `halfW/halfH = base(240px)`가 그대로이고 영역 밖 판정·피해·벽 이동이 없다(피해 조건은 기존처럼 `shrink | hold`). 상수는 `VOID_COMPRESS_WARN_FRAMES=30`, `VOID_COMPRESS_PATTERN_FRAMES=414`, `VOID_COMPRESS_REST_FRAMES=36`, `VOID_COMPRESS_CYCLE_FRAMES=450`으로 분리하고 `stepVoid`의 192/120/72 리터럴을 상수로 바꿨다.
- **렌더**: 예고 30f 동안 ① 아레나 가장자리를 따라 안쪽으로 말려드는 호박색 점선 테두리(진행도만큼 dash offset) ② 네 방향에서 안쪽으로 밀려오는 화살표(위쪽은 라벨과 겹치지 않게 좌우로 비켜 둠) ③ 상단 "공간 압축 예고" 라벨을 그린다. 수축 중의 보라 점선 테두리·바깥 어둠 오버레이와 색·형태로 구분된다.
- **HUD**: 폭주 예열 120f(2초)는 `폭주 준비 Ns`(호박색), 공격 구간은 `폭주 Ns`(로즈색)로 나눠 표시한다. 불가능 안내 문구는 상수에서 산출한 "2초 예고 뒤 22.9초 공격을 버티면…"으로 바뀌었다.
- **불변(0줄)**: 압축 깊이 `min(0.6, (base+mods)×(1+stage×0.03))`, 수축 192f·유지 120f·확장 72f, 판정 기준(플레이어 중심점)·영역 밖 54f 유예·피해량 1, 탄환 생성·속도·수, 단계별 패턴 구성, 폭주 나머지 4구간의 duration·patterns·mods, 예열 120f. DB·인증·기능 플래그·저장 구조 무접촉.
- **실측(헤드리스, 실제 `voidBoss.ts` + `VoidBattle.tsx` 루프 순서 재현)**

| 항목 | Beta 4.2.4 | Beta 4.2.5 |
| --- | --- | --- |
| 압축 1회 | 384f(수축 192 / 유지 120 / 확장 72) | **414f(예고 30 / 수축 192 / 유지 120 / 확장 72)** |
| 예고 중 halfW | — (예고 없음) | **240px 고정, 변화 0px** |
| 예고 30f 피해(코너 고정) | — | **0**, outTimer 0 |
| 재발동 주기 | 420f(7.0초) | **450f(7.5초)** — 예고 30f가 더해짐(쉬움 525f는 쿨다운이 지배해 불변) |
| 폭주 3구간 | 384f | **414f** |
| 폭주 총 길이 | 1,344f(22.4초) | **1,374f(22.9초)** |
| 폭주 구간 시작 | 0 / 240 / 600 / 984 / 1164 | **0 / 240 / 600 / 1014 / 1194** |
| 3구간 경계 점프 | 0.00px | **0.00px**(600f도 예고라 0.00px) |
| 프레임당 최대 halfW 변화 | 2.00px | **2.00px** |
| 3구간 최소 halfW | 96px | 96px(깊이 0.6 불변) |

- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건), 전체 테스트 **1,055건 통과**(nickname 76 · chrono 404 · achievements 51 · **void 482**(기존 453 + 신규 29) · gear 42), `npm run build` 성공.
- **회귀 테스트가 실제로 잡는다**: 예고를 0f로 되돌리거나(수축 즉시 시작) 3구간을 384f로 되돌리면 각각 "예고 29f 시점 phase warn 유지", "폭주 3구간 414f 창", "경계(1014f)" 검사가 실패한다.
- **배포**: 구현 커밋 `d3c4ee5`(run `48759668226`), 라벨 겹침 수정 `d8d5606`(run `48760698601`) — 둘 다 build·deploy **success**.
- **라이브 확인** `https://surerjw.github.io/BBS/?v=12`: 타이틀 하단 **`Beta 4.2.5`**, 패치노트 최상단 신규 항목, 보이드 → 불가능 진입 안내 **"2초 예고 뒤 22.9초 공격을 버티면…"**, 보이드 패턴 연습 → 공간 압축 → 기본형에서 **호박색 예고 테두리·안쪽 화살표·"공간 압축 예고" 라벨** 스크린숏 확인. 배포 번들(`assets/index-DRBhbjD3.js`)에서 `duration:414,patterns:["compress","flip"]`, `폭주 준비`, `공간 압축 예고` 문자열 확인.
- **미검증**: 최종 폭주 3구간의 예고를 실플레이로 보지 못했다(이 환경에서 불가능 1~4단계를 키 입력으로 통과할 수 없음 — 엔진·렌더·배포 번들로만 검증). 22.9초 전체 체감, 모바일 실기기 시인성·발열, 콘솔 오류 0건은 미확인.
- **버전**: `Beta 4.2.4` → **`Beta 4.2.5`** (PATCH: 공정성 개선 — 예고 단계 추가)


## [2026-12-11] 보이드 최종 폭주 3구간 완결 — A안 384f (UI Beta 4.2.4)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 24장에서 GPT가 결정한 **A안**. 4.2.3에서 F-1(재발동)이 사라진 뒤 남은 문제는 폭주 3구간 창(360f)이 압축 한 주기(수축 192 + 유지 120 + 확장 72 = 384f)보다 짧아 확장이 48f에서 잘리고, 다음 구간 엔진이 새로 시작하며 `halfW`가 192 → 240으로 48px 점프하는 구간 경계였다.
- **변경한 파일**: `src/game/voidBoss.ts`(3구간 duration·폭주 총 길이 산출·주석), `src/components/VoidBattle.tsx`(안내 문구 1곳), `tests/voidBoss.test.ts`(폭주 회귀 30건 추가, 기존 3구간 창 검사 360f→384f), `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/VOID_QA_MATRIX.md`(25장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **구현**: `VOID_RAMPAGE_PHASES[2].duration` 360 → **384**. 폭주 총 길이는 고정 리터럴 `22 * 60` 대신 **구간 duration 합에서 산출**(`VOID_RAMPAGE_DURATION = reduce(...)` → 1,344f = 22.4초)하도록 바꿔 시간표와 총 길이가 어긋날 수 없게 했다. `VOID_RAMPAGE_STARTS`는 기존처럼 자동 산출 → **[0, 240, 600, 984, 1164]**. 폭주 시간표 주석의 초 단위 구간(0~4 / 4~10 / 10~16.4 / 16.4~19.4 / 19.4~22.4초)과 `VoidBattle.tsx` 안내 문구 "22초를 버티면" → "22.4초를 버티면"을 맞췄다.
- **불변(0줄)**: 구간 1·2·4·5의 길이(240/360/180/180f), 각 구간 `patterns`·`mods`, 압축 깊이 `min(0.6, (base+mods)×(1+stage×0.03))`, 판정(플레이어 중심점)·54f 유예·피해량 1, 탄환 생성·속도·수, 단계별 패턴 구성, 예고 120f. DB·인증·기능 플래그·저장 구조 무접촉.
- **실측(헤드리스, 실제 `voidBoss.ts` + `VoidBattle.tsx` `stepRampage()` 순서 재현)**

| 항목 | Beta 4.2.3(360f) | Beta 4.2.4(384f) |
| --- | --- | --- |
| 폭주 총 길이 | 1,320f(22.0초) | **1,344f(22.4초)** |
| 구간 시작 | 0 / 240 / 600 / 960 / 1140 | **0 / 240 / 600 / 984 / 1164** |
| 3구간 창 | 360f(확장 48f에서 절단) | **384f — 수축 192f / 유지 120f / 확장 72f / idle 0f** |
| 3구간 창 마지막 프레임 halfW | 192px(끊김) | **240px(전체 열림)** |
| 3구간 경계(960/984f) 점프 | **48.00px** | **0.00px** |
| 프레임당 최대 halfW 변화 | 48.00px | **2.00px**(확장 이론값) |
| 4·5구간 진입 halfW | — | **240px / 240px** |
| 3구간 최소 halfW | 96px | 96px(깊이 0.6 불변) |

- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건), 전체 테스트 **1,026건 통과**(nickname 76 · chrono 404 · achievements 51 · **void 453**(기존 423 + 신규 30) · gear 42), `npm run build` 성공.
- **회귀 테스트가 실제로 잡는다**: 3구간 duration을 360f로 되돌린 변이 빌드에서 신규 검사 8건이 실패하며 `maxJump 48.00px (run 960)`, `확장 48f`, `창 마지막 halfW 192`를 그대로 검출했다(복원 후 453건 전부 통과).
- **배포**: 커밋 `d6999bf`, Actions run `48757038519` — build·deploy 성공. 라이브 `https://surerjw.github.io/BBS/?v=10`에서 타이틀 **`Beta 4.2.4`**, 패치노트 최상단 신규 항목, 보이드 불가능 진입 안내 **"22.4초를 버티면…"** 확인. 배포 번들(`assets/index-Cwk4bIkj.js`)에서 `duration:384,patterns:["compress","flip"]` 직접 확인.
- **미검증**: 실기기·실플레이에서 폭주 3구간 경계를 직접 관찰하지는 못했다(이 환경에 지속 키 입력·자동회피 없음 — 불가능 1~4단계 통과 불가). 대신 실제 엔진 루프 재현·실제 `drawVoidStructures()` 오프스크린 호출로 프레임 단위 검증했다. 실플레이 체감과 모바일 시인성, 콘솔 오류 0건은 미확인. F-4(압축 예고 없음)는 별도 후속 이슈로 남아 있다.
- **버전**: `Beta 4.2.3` → **`Beta 4.2.4`** (PATCH: 시간표 복원 버그 수정)


## [2026-12-11] 보이드 공간 압축 재발동 규칙 복원 — 후보 C (UI Beta 4.2.3)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **배경**: `docs/VOID_QA_MATRIX.md` 21장에서 GPT가 승인한 **후보 C**(재발동 phase 게이트 + 압축 종료 시 최소 36f 휴지) 구현. F-1(압축 재발동 타이머가 패턴 길이보다 짧아 expand 도중 재발동) 해소가 목적이며, 조사 원자료는 `docs/VOID_COMPRESS_ANALYSIS_20261211.md`.
- **변경한 파일**: `src/game/voidBoss.ts`, `src/components/VoidBattle.tsx`(1줄), `tests/voidBoss.test.ts`(회귀 359건 추가), `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/VOID_QA_MATRIX.md`(23장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **구현(3곳)**: ① `voidPatternDue()` 신규 — 압축은 `compress.phase === 'idle'`일 때만 재발동(게이트). ② `VoidBattle.tsx` `maintainPatterns()`가 `timers[pattern] > 0` 대신 이 판정을 쓴다(1줄). ③ `stepVoid()`의 expand 완료(`compressEnd`) 시 `timers.compress = max(남은 값, 36 + 1)` — 같은 프레임 끝에 타이머가 한 번 감소하므로 +1을 더해 다음 프레임 기준 정확히 36f 휴지를 남긴다.
- **실효 주기**: 420f(7.0초) = 수축 192 + 유지 120 + 확장 72 + 휴지 36. 쿨다운이 더 긴 경우(쉬움 525f)는 기존 값 유지 → 실효 간격 = `max(round(420 × cadence), 420)`.
- **불변**: 압축 깊이(`min(0.6, (base + mods) × (1 + stage × 0.03))`), 영역 밖 54f 유예·피해량 1, 판정 기준(플레이어 중심점), 탄환 생성·속도·수, 단계별 패턴 구성·공격 창 길이·폭주 시간표 0줄. DB·인증·기능 플래그 무접촉.
- **실측(헤드리스, 실제 `voidBoss.ts` + `VoidBattle.tsx` 루프 순서 재현)**

| 시나리오 | 변경 전 재발동 간격 | 변경 후 | expand | 최대 halfW 점프 | 최소 halfW |
| --- | ---: | ---: | --- | ---: | ---: |
| 불가능 3단계 | 353f | **420f** | 72f 완주 | 60.1px → **2.0px** | 98.71px(불변) |
| 불가능 4단계 | 325f | **420f** | 72f 완주 | 117.3px → **2.0px** | 96.0px(불변) |
| 불가능 폭주 3구간(360f 창) | 247f(창 안 재발동) | **재발동 0회** | 창 밖에서 72f | 143.3px → **≤2.0px** | 96.0px(불변) |
| 무한 1~13사이클 3·4단계 | 300~353f | **420f** | 72f 완주 | 최대 143.3px → **≤2.0px** | 96.0px(불변) |
| 연습(공간 압축·기본) | 420f | 420f(변화 0) | 72f 완주 | 1.3px | 146.1px(변화 0) |

- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), 전체 테스트 통과(`nickname` 76 · `chrono` 404 · `achievements` 51 · `void` 423(기존 64 + 신규 359) · `gear` 42), `npm run build` 성공(399.50KB, gzip 116.06KB).
- **회귀 테스트가 실제로 F-1을 잡아낸다**: 게이트·휴지 보정을 일시 제거한 변이 빌드에서 353/325/300f 간격과 expand 42/14/0f, 117.3px 튐을 그대로 검출했다(복원 후 423건 전부 통과).
- **미검증**: 실기기·실플레이에서 수축–유지–확장–휴지 리듬과 무한모드 후반(9~12사이클)의 압박 체감, 모바일 시인성은 확인하지 않았다(이 환경에 실기기·지속 키 입력 없음). 폭주 3구간은 4.2.3으로 최대 압축 유지가 다시 120f(설계값)로 회복됐고(그동안 56f), 남은 것은 창(360f)이 확장 도중에 끝나 경계가 halfW 192에서 끊기고 다음 구간 시작과 함께 240으로 48px 점프하는 구간 경계 문제다. 압축 예고 부족(F-4)도 그대로 남아 있다.
- **버전**: `Beta 4.2.2` → **`Beta 4.2.3`** (PATCH: 의도 복원 버그 수정)
- **배포**: 커밋 `e1bd8e6`, Actions run `48755060530` — Typecheck·Build·Pages Deploy 성공.
- **라이브 확인(https://surerjw.github.io/BBS/?v=9)**: `Beta 4.2.3` 표기·패치노트 신규 항목 확인. 보이드 연습(공간 압축·기본형)에서 캔버스를 읽어 실측 — 확장 **72f**, 휴지 **36f**(그동안 안전 영역 테두리 미표시 = idle), 수출 0.49px/f·확장 1.30px/f(이론값 일치), 143px 급점프 0건.



- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **사용자 피드백**: 승찬(`Beta 4.2.1` 직접 확인) — *"직선 검흔이 경고선하고 똑같아서 타격감이 없어. 발광하는 연출에 검흔이 두꺼워졌다가 사그라드는 연출이 있으면 좋겠어."* 추가 지시 — *"톱니가 경고선에는 안보이고 검격이 지나간 후에 후속으로 지나가는 느낌으로 해줘. 앞 부분에 많이 지나가고 뒷부분은 꼬리가 남아 길게 이어지는 느낌. 유성처럼. 그리고 톱니를 세운모습으로 하라니까? 눕힌모습이 아니라."*
- **변경한 파일**: `src/game/gearKnightRender.ts`, `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`(27장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`, `docs/GPT_TO_PICKLE.md`
- **원인**: 4.2.1은 예고와 발사가 같은 `drawSlashTrace()`로 같은 은백 2.6px 실선을 그려, 발사 순간에도 화면이 경고선과 구분되지 않았다.
- **예고**: `drawSlashWarningLine()` 신규 — 금빛(2연타는 장미색) 점선 6·9, 두께 1px. 위험 띠 채움과 ±`width/2` 경계선은 그대로.
- **발사**: `drawSlashCut()` 신규 — 두께 프로파일(u≈0.42 최대, 양 끝 0)을 따라 그리는 렌즈형 검흔을 4겹으로 쌓는다(청백 광륜 → 은백 몸통 그라디언트 → 고휘도 심 → 평행 발광 띠 2줄 + 청백 테). **3프레임 만에 최대 팽창 → 7프레임 유지 → residue 앞부분에서 선형 감쇠**, 3프레임 화이트 섬광, 8프레임 뒤로 밀린 잔상 1겹, 쓸고 가는 흰 절단면·스파크, 14프레임 빛 입자.
- **2연타**: 예고에서 톱니를 완전히 제거. `drawUprightGearRow()`(정면 원판) 삭제 → `drawStandingGear()`(진행축으로 좁은 세로 타원 바퀴 + 바깥 법선 방향 이빨 + 금속 테두리·스포크·축 + 회전 홈) + `drawEchoGearComet()`(선두 12개 밀집, 뒤로 갈수록 간격 `4+i^1.9*3.4`, 크기 0.48배까지·밝기 0.28배까지 감소, 흰 심·스파크·꼬리 빛줄기·선두 불꽃)로 다시 그렸다.
- **판정 불변**: 판정식·폭·좌표·방향·예고/발사 타이밍·공격 수·피해량 0줄. 띠 채움만 0.13+0.18 → 0.10+0.16(표시 전용).
- **실측(오프스크린, 실제 `drawGearStructures` 호출)**: 보통(half 24.5, 띠 49px) 흰 몸통 두께 — age 3~6 **35px(띠의 71%)** → 8: 34 → 14: 26 → 20: 21 → 26: 14 → 34: 4 → 44: 0. 띠 밖 침범(경계선 제외)은 half 31.5/24.5/19.5/16.5에서 각각 28/21/16/13px로 모두 안쪽. 예고 점선은 같은 임계에서 두께 0~1px. 2연타 톱니·꼬리는 반폭 16.5에서 최대 13px.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), 전체 637건 통과, `npm run build` 성공.
- **라이브 확인(https://surerjw.github.io/BBS/?v=8)**: `Beta 4.2.2` 표기, 배포 번들에 신규 코드 마커(`rgba(214, 150, 66,`·`rgba(255, 236, 238,` 등) 확인, 기어 나이트 검격 연습을 실제 플레이해 **가로·세로 모두** 얇은 점선 예고 대비 두꺼운 은백 검흔을 캡처.
- **미검증**: `slashEcho` 2연타의 라이브 화면(무한모드 3사이클 이후에만 등장 — 같은 `drawGearStructures` 경로의 오프스크린 캡처만 확보), 실제 모바일 실기기·발열, 타격감 체감(사용자 플레이 판단). 브라우저 콘솔 로그를 직접 읽는 수단이 없어 "콘솔 오류 0건"은 도구로 확인하지 못했다(플레이·렌더·에셋 로드는 정상).
- **버전**: `Beta 4.2.1` → **`Beta 4.2.2`** (PATCH: 렌더링 전용)
- **배포**: 커밋 `ec1f2bb`(검흔 발광·두께) run `48749109244`, `7794a07`(2연타 유성) run `48750115525` — Typecheck·Build·Pages Deploy 성공.

## [2026-12-11] 기어 나이트 검격 연출 재설계 — 직선 참격 흔적 (UI Beta 4.2.1)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 사용자·GPT 확정 검격 연출 재설계(칼 본체 제거 → 세워진 검이 지나간 직선 참격 흔적, 2연타 후속타는 세워진 톱니가 검흔을 따라 진행). 렌더링 전용.
- **변경한 파일**: `src/game/gearKnightRender.ts`, `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/GPT_TO_PICKLE.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`(26장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **제거**: 검신 그라디언트·날 경계·풀러(홈)·금장 척추·금속 반사선·칼자루 가드·기어 문장과 `giantBladePath`·`drawBladeGearMark` 함수. 화면에 칼 오브젝트가 남지 않는다.
- **추가**: `drawSlashTrace()`. 판정 띠 중심축(y=0) 위에 은백색 중심 참격선(2.6px)+흰 심(1px), 중심선 ±3~7px의 절제된 청백 잔광, 발동 4프레임 섬광, 14프레임 입자 잔상. 예고는 지나갈 참격선과 참격선 위 진행 금지표(26px 간격)만 보여 준다.
- **유지**: 위험 띠 채움(발사 띠 alpha 0.42→0.31, 예고 띠 0.30→0.19로 낮춰 중심선 가독성 확보)과 ±`width/2` 경계선은 위험 구역을 보여 주는 장치라 그대로. 폭 표시 규칙(판정은 ±`width/2`+플레이어 반지름 7)도 4.2.0 그대로다. 2연타 후속타의 세워진 톱니 행렬과 CMD-010의 10% 축소도 유지.
- **불변 검증**: 이번 커밋 변경 파일은 위 3개 소스뿐. `gearKnight.ts`(판정식·폭·좌표)·`GearKnightBattle.tsx`(공격 개수·간격)·`voidBoss.ts` 0줄 — 공격 방향·위치·폭·판정·타이밍·개수·피해량 불변.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), 전체 637건 통과, `npm run build` 성공.
- **라이브 확인(원격 Chrome, `https://surerjw.github.io/BBS/?v=7`)**: `Beta 4.2.1` 표기, 기어 나이트 검격 연습(기본형) 예고 — 금빛 위험 띠 위 은백색 참격선·진행 금지표, 발사 — 참격선이 띠 축을 따라 유지되고 칼 실루엣 없음, 콘솔 오류 0건.
- **미검증**: `slashEcho` 2연타 후속타의 라이브 화면(무한 3사이클 이상 필요, 렌더 경로는 기본 검격과 같은 함수), 실제 모바일 실기기, "세워진 검이 지나간" 체감(사용자 플레이 판단). 검격 연출 on/off 설정은 게임에 없어 해당 없음.
- **버전**: `Beta 4.2.0` → **`Beta 4.2.1`** (PATCH: 렌더링 전용)
- **배포**: 커밋 `40d79aa`(본 구현) run `48744849955`, `2cf1d30`(대비 조정) run `48745164540` Typecheck·Build·Pages Deploy 성공.

## [2026-12-11] 판정 경계 정합 · 회전기어 통로 · 무한모드 곡선 (UI Beta 4.2.0)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: CMD-20261211-004(검격 판정 반지름), CMD-20261211-005(회전기어 통로·판정 기하), CMD-20261211-006(강화 검격 2차 묶음), CMD-20261211-012(Void 무한모드 흡인·압축 곡선), CMD-010 후속(강화 2연타 톱니 10% 축소)
- **변경한 파일**: `src/game/gearKnight.ts`, `src/game/gearKnightRender.ts`, `src/components/GearKnightBattle.tsx`, `src/game/voidBoss.ts`, `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`, `tests/gearKnight.test.ts`(신규), `tests/voidBoss.test.ts`, `package.json`, `docs/GPT_TO_PICKLE.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`(25장), `docs/VOID_QA_MATRIX.md`(19장), `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **배경**: 사용자가 "내가 나중에 플레이 해볼테니까 버그나 난이도 조절 등은 그냥 바꿔"(2026-12-11)로 수정 권한을 일임. 직전 배포(Beta 4.1.2)에서 승인 대기로 보류했던 네 항목을 GPT 상의로 수치·공식을 확정해 반영했다.
- **CMD-004**: 검격만 플레이어 반지름(7)을 더하지 않아 중심이 위험 띠 밖 0.5~6.9px인 구간이 무피격이던 모델 불일치를 고쳤다(`sl.width/2 + pr`). 동시에 띠 폭을 7px 줄여(쉬움 70→63, 보통 56→49, 어려움·불가능 46→39, 강화·echo 40→33) 판정 반폭 증가를 +3.5px(38.5/31.5/26.5/23.5px)로 묶었다. 이동·방향·발사 타이밍·피해량 불변.
- **CMD-005**: 이빨 최근접점 계산을 `clamp(diff, ±toothHalf)` → `max(0, |diff| - toothHalf)`로 고쳤다. 이 결함 때문에 그려진 이빨 안쪽 3.84°가 무피격이었고, 불가능 4단계(`rotorGapDeg 88`)는 호 반경 112~132px가 전 구간 피격(통과 0°)이었다. `gapDeg`를 **통로 전체 폭**으로 정의하고 값 재조정(쉬움 60/보통 50/어려움 39/불가능 45/불가능 4단계 50, 이빨 수 불변). 그리기와 판정이 `rotorAngles()`를 공유한다. 실제 통과 폭 39.5/30.5/20.3/26.3/31.3°, **불가능 4단계가 통과 가능해짐**.
- **CMD-006**: 2차 묶음 조건을 전역 `segmentTick >= 138` → `segmentTick >= slashStartTick + 138`로 바꾸고 재시작마다 `slashStartTick`을 갱신한다. 300f·600f 재시작 프레임에 12개가 몰려 나오던 것이 없어져 630f 창 묶음이 0/138/300/438/600, 생성 36→30개가 됐다. 동시 활성 6개·방향 교대·138f 간격 유지.
- **CMD-012**: 무한모드 흡인·압축이 1사이클부터 상한(1.2 / 0.6)에 붙어 곡선이 작동하지 않던 것을, 진행도 `s=(cycle-1)/11` 기반 공식으로 바꿨다. 흡인 `min(1.2, 1.05(1+s/7))` = 1.05→1.20, 압축 `min(0.6, (0.54+k·s)(1+stage×0.03))`, `k=0.6/1.03-0.54`. 1·6·12사이클 = 흡인 1.0500/1.1182/1.2000, 압축 1단계 0.5562/0.5761/0.6000, 13사이클 이후 12사이클 값 재사용. **4단계 압축은 단계 배율 때문에 1~12사이클 모두 0.6**. 90발 상한은 이번에도 미구현(GPT 결정).
- **CMD-010 후속**: 강화 검격 2연타의 톱니 행렬 그리기 반경만 0.9배로 줄여 띠 경계선과 여백을 두었다. 이동·회전·발사 타이밍·판정·톱니 수 불변.
- **검증**: `npm run test:gear` 신규 42건(검격 5종 0.1px 경계 스캔, 띠 밖 3px 피격, 회전기어 난이도별 통로 폭·이빨 안쪽 피격·불가능 4단계 통과, 강화 검격 창 시뮬레이션 30개), `test:void` 64건(1~12사이클 단조 증가·12=13·4단계 상한·표=공식), 전체 637건 통과. `typecheck` 통과, `eslint` 오류 0(기존 BossBattle 경고 1건), `npm run build` 성공.
- **라이브 확인(원격 Chrome, `https://surerjw.github.io/BBS/?v=5`)**: `Beta 4.2.0` 표기·패치노트 최상단 4.2.0, 기어 나이트 패턴 연습(회전기어)에서 넓어진 통로 렌더, 검격 강화형 예고·발사(좁아진 띠 두께) 확인, 콘솔 오류 0건.
- **미검증**: 사람이 불가능 4단계 회전기어 통로를 직접 통과하는 것, 무한모드 12사이클 풀런, `slashEcho` 톱니 축소의 라이브 화면, Void 새 곡선의 체감 난이도, 실제 모바일 실기기.
- **버전**: `Beta 4.1.2` → **`Beta 4.2.0`** (MINOR: 난이도·판정 밸런스 변경)
- **배포**: 커밋 `11d99ce`, Actions run `48743487305` Typecheck·Build·Pages Deploy 성공.

## [2026-12-11] 전투 전환 일시정지·안전 통로 표시 정합 (UI Beta 4.1.2)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: CMD-20261211-011(3종 보스 전투 타이머 수명주기·탭 전환), CMD-20261211-013(특이점 붕괴 안전 통로 각도)
- **변경한 파일**: `src/components/BossBattle.tsx`, `src/components/GearKnightBattle.tsx`, `src/components/VoidBattle.tsx`, `src/game/voidBoss.ts`, `src/game/voidRender.ts`, `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `tests/voidBoss.test.ts`(신규), `package.json`(test:void), `eslint.config.js`(.tmp-test 무시), `docs/GPT_TO_PICKLE.md`, `docs/BATTLE_TIMER_LIFECYCLE_QA.md`, `docs/VOID_QA_MATRIX.md`, `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **원인 1(CMD-011)**: Chrono 일반·불가능 모드의 반격 후 900ms `window.setTimeout`이 ID 미보관이라, 대기 중 탭을 떠나면 일시정지 중에도 콜백이 다음 보스 턴을 시작해 정지 화면과 game clock이 어긋났다(생존 시간 손상). 타이틀 이탈 후 언마운트에서도 콜백이 실행됐다. Gear Knight·Void는 `pauseIfPlaying`이 `transition`을 제외해 전환 900/780ms 중 탭 숨김에 정지가 걸리지 않았고, 숨김 중 다음 공격이 시작됐다.
- **원인 2(CMD-013)**: 붕괴 탄환 생성 제외 반각은 15°, 예고 렌더 안전 통로는 16°로 서로 달라, 화면에 안전하다고 그려진 1° 구간에 탄환이 생길 수 있는 구조였다(현재 count에서는 부동소수 오차로 우연히 발생하지 않음).
- **수정**:
  - 세 컴포넌트의 `pauseIfPlaying`이 `transition`을 포함한다. 일시정지 시 전환 예약 타이머를 취소하고 **continuation과 남은 시간을 ref에 보존**, 재개 시 남은 시간으로 재예약하며, 예약 세대 비교로 중복 발동을 막고 언마운트 시 모두 정리한다.
  - Chrono는 `pendingTimersRef`·`scheduleNextAttack()`을 도입해 일시정지 중 발동을 보류하고 `resumeRun`에서 복원한다. 콜백은 발동 직전 `overlay === 'bossTurn'`을 확인한다. transition 오버레이 신설·900ms 템포 변경은 하지 않았다. 무한모드의 프레임 기반 전환(`counterHold`·시간 역행)은 그대로다.
  - `voidBoss.ts`에 `COLLAPSE_GAP_HALF_DEG = 15`·`COLLAPSE_GAP_HALF_RAD`를 export하고 `blastWave()`와 `drawVoidCollapse()`가 같은 상수를 쓴다. **탄환 생성·충돌 판정·탄환 수·난이도는 불변**이고 표시만 정합화했다.
  - 사이클 표 주석의 "화면당 90발"을 실측 최대 168발·상한 없음으로 정정(런타임 로직 불변).
- **검증**: `npm run test:void` 60건 신규 추가(8개 난이도·사이클에서 통로 안쪽 탄환 0발, 렌더 4개 통로 중심·반각이 공통 상수와 일치, CMD-012 적용값 고정). 기존 닉네임 76건·chrono 404건·achievements 51건 통과. `typecheck` 통과, `eslint` 오류 0(기존 BossBattle 경고 1건), `npm run build` 성공.
- **jsdom 재시험(실제 컴포넌트·고정 프레임)**: Chrono 일반 900ms 대기 중 숨김 → 다음 공격 미시작, 복귀 후 892ms만 대기, 3회 반복해도 공격 1회·타이머 누적 0. 언마운트 후 타이머 0개·사운드 0건. Gear Knight·Void 전환 숨김 → `paused`, 숨김 중 사운드 0건, 복귀 후 899ms 재예약 → 다음 공격 시작. Void 무한 5,000f에서 전환 10회(1-2→3-3)마다 숨김/복귀 반복에도 단계·사이클 중복 0건, 최대 예약 타이머 1개.
- **Void DB 흐름(CMD-014)**: 저장 호출 경로 실측 — 일반·불가능 승리/패배는 `saveRecord` 호출, 무한 패배·연습 승/패는 미호출(로컬 기록만). 운영 DB read-only 147행(chrono 82 / gearknight 64 / void 1), void 1건은 실제 플레이 패배 기록(13초, 2026-12-11T06:02:01Z). 운영 DB 쓰기 0건.
- **GPT 상의(2026-12-11, chatgpt.com)**: 011은 A안(타이머 취소 + 남은 시간 보존), 013은 15° 공통 상수 확정. 004(검격 `half+pr`)·005(회전기어 최근접점)·006(강화 검격 2차 묶음)·012(Void 흡인·압축 곡선)는 **실제 회피 공간·피격 범위·공격량·난이도를 바꾸므로 사용자 승인 전 적용 금지**로 확정, 실측표와 승인 요청 자료만 남겼다.
- **미검증**: 실제 모바일 실기기 탭 전환·복귀, 실제 브라우저 탭 전환(원격 브라우저에서 정지 오버레이가 뜨지 않아 합성 이벤트로만 검증), Void 승리 기록의 자연 발생 DB 반영, 1° 각도 차이의 사람 눈 시인성.
- **라이브 확인(원격 Chrome, `https://surerjw.github.io/BBS/?v=4`)**: `Beta 4.1.2` 표기, 패치노트에 4.1.2가 4.1.1보다 위에 표시. 보이드 일반 전투에서 특이점 붕괴 예고 링과 4개 안전 통로가 정상 표시되고 회피 카운트다운이 진행됨(중도 타이틀 복귀 → 기록 생성 없음). 크로노 보통에서 1단계 → 반격 창 → 공격 성공 → **900ms 뒤 2단계 패턴 시작**(새 타이머 경로 실동작) 확인 후 중도 이탈. 화면 오류 표시·동작 이상 없음(브라우저 콘솔 자체는 수집하지 않았다).
- **버전**: `Beta 4.1.1`(CMD-010 연출, 동시 배포) → **`Beta 4.1.2`** (PATCH)
- **배포**: 커밋 `1917def`(본 수정) Actions run `48739669439` Typecheck·Build·Pages Deploy 성공, 패치노트 순서 정리 커밋 `01559c2` run `48739833922` 성공.
## [2026-12-11] 크로노 탄환 · 기어 나이트 검격 연출 개선 (UI Beta 4.1.1)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: CMD-20261211-010 — Chrono 탄환 일러스트 / Gear Knight 기본·강화(2연) 검격 시각 연출
- **변경한 파일**: `src/game/render.ts`, `src/game/gearKnightRender.ts`, `src/components/GearKnightBattle.tsx`(렌더 호출 1줄), `src/components/TitleScreen.tsx`(버전), `src/components/PatchNotesModal.tsx`(패치노트), `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/GPT_TO_PICKLE.md`, `docs/PICKLE_MASTER_TASKS.md`
- **불변 검증**: `git diff 207d823 536842d`에서 `src/game/bullets.ts`·`src/game/gearKnight.ts`·`src/game/types.ts`·`gearKnightCurve.ts`·`chronoCurve.ts`·`BossBattle.tsx`·`VoidBattle.tsx` **변경 0줄**. `bullets.ts`(md5 `6f4a1616…`)·`gearKnight.ts`(md5 `03516aaf…`)는 배포본과 파일 해시까지 동일하다. 즉 이동·속도·충돌 반경·`gearKnightHitTest`·피해량·공격 시간표·패턴 수치는 한 줄도 바뀌지 않았다.
- **Chrono 탄환**: 4종을 서로 구분되는 실루엣으로 다시 그렸다.
  - `hand`: 좁고 긴 금빛 시곗바늘 + 축 핀 + 짧은 꼬리(실루엣 최대 반경은 기존과 같은 `1.5r`).
  - `gear`: 색(`hue`)을 그대로 쓰는 톱니 원판 — 이빨 최대 `r+3.5`(기존과 동일), 판·테·허브 3단.
  - `heavy`: 진홍 구슬 + 회전 표적 고리(최대 `1.04r`).
  - `sand`: 진행 방향으로 뾰족한 보랏빛 결정 + 흐려지는 모래 꼬리(최대 `1.02r`).
  - 탄환마다 어두운 테(`1.06r`, alpha 0.55)와 옅은 빛무리(`1.55r`, alpha 0.14)를 깔아 밝은 경계·다른 탄환과 겹칠 때도 실루엣이 읽힌다.
  - 판정(`hitsPlayer`: `dist < b.r + 7`)은 그대로이며, 그린 도형의 최대 반경은 이전 실루엣 범위를 넘지 않는다.
  - 탄환별 gradient·`shadowBlur`를 모두 제거(개별 발광 → 반투명 후광). 소프트웨어 렌더러 실측: 60발 4.348→3.181ms(-26.8%), 200발 13.889→11.319ms(-18.5%).
- **Gear Knight 기본 검격**: 판정 폭(`sl.width`)과 **같은 두께**의 칼날을 띠 안에 그린다(예고 = 빛의 검, 발사 = 강철 날). 예고에서 띠 전체와 위·아래 경계선을 그대로 보여 주고, 발사 순간 5프레임 동안 시작단→끝단으로 쓸고 지나간 뒤 `residue`가 끝날 때까지 전폭 발광과 경계선을 유지한다. 기사 스프라이트도 windup 마지막 24프레임에 검을 들어 올리고 발사에 내리친다(렌더 전용 각도 오프셋 + 금빛 궤적, `drawGearKnightBoss`의 선택 인자).
- **Gear Knight 강화 검격(2연)**: 두 번째(`echo`) 공격은 칼이 아니라 **세워진 톱니** 행렬이 칼자국을 따라 굴러 지나가는 연출로 바꿨다. 눕힌 타원 없이 정면 원판 + 이빨이며, 톱니가 띠 폭을 가득 채우고 띠 자체 발광은 유지해 대역 전체가 위험함을 계속 보여 준다. 첫 검격이 끝나는 시점(`windup<=54`)부터 톱니가 깨어나 밝아진다.
- **깊이 순서**: 같은 자리에 겹치는 검격은 (예고 칼 → 예고 톱니 → 발사 칼 → 발사 톱니) 순으로 그려 두 번째 연출이 위에 남는다.
- **GPT 상의**(`chatgpt.com` 「게임 연출 설계 조언 (9)」, "나는 CLOCK TOWER 프로젝트의 개발 및 QA 담당 루나야."로 시작): 세 방향 모두 승인. ① 2타 톱니 행렬은 띠 전체 밝은 경계선·톱니 사이 발광 유지, 이동은 장식 ② 예고에서 전체 폭·위치를 먼저 보여 주고 애니메이션이 판정을 바꾸지 않게 ③ 탄환별 gradient·`shadowBlur` 제거 권장 → 그대로 반영.
- **검증**: `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건 유지), `test:nickname` 76건·`test:chrono` 404건·`test:achievements` 51건 통과, `npm run build` 성공. 라이브 `https://surerjw.github.io/BBS/`(`Beta 4.1.1`)에서 크로노 시곗바늘/방사형 탄, 기어 나이트 검격 예고·발사, 강화형 예고·발사 스크린숏 확인.
- **미검증**: ① 무한모드 5사이클 이후에만 나오는 `slashEcho` 2연타의 **라이브** 스크린숏(5사이클 생존 필요) — 실제 코드 경로를 같은 상태로 오프라인 렌더해 확인 ② 실제 모바일 실기기 ③ 실기기 발열·프레임(측정은 데스크톱 원격 Chrome/소프트웨어 렌더러 기준).
- **버전**: `Beta 4.1.0` → **`Beta 4.1.1`** (PATCH: 연출·UI 개선)
- **배포**: 커밋 `536842d`, Actions run 48739534182 Typecheck·Build·Pages Deploy success.

---

## [2026-12-11] 크로노 무한모드 사이클 · 히든 업적 3종 (UI Beta 4.1.0)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: CMD-20261211-008(크로노 무한모드 4단계 사이클 전환), CMD-20261211-007(구현 보스 3종 히든 업적)
- **변경한 파일**: `src/game/chronoCurve.ts`(신규), `src/game/achievementTrackers.ts`(신규), `src/lib/achievements.ts`(신규), `src/components/BossBattle.tsx`, `src/components/GearKnightBattle.tsx`, `src/components/VoidBattle.tsx`, `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, `src/game/gearKnight.ts`, `src/game/bullets.ts`, `src/game/modes.ts`, `src/lib/bestRecords.ts`, `tests/chronoCurve.test.ts`(신규), `tests/achievements.test.ts`(신규), `package.json`, `docs/CHRONO_ENDLESS_CYCLE_DESIGN_20261211.md`(신규), `docs/ACHIEVEMENT_NUMERIC_PROPOSAL_20261211.md`(신규), `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **CMD-008 구현**: 승인안 D1~D6 그대로 적용.
  - `chronoCurve.ts`: 1~12사이클 × 4단계 표(조합·창 450/480/510/540/570/600/630프레임·강도 1~4·웨이브 간격 96~78)와 13사이클 이후 12사이클 수치 재사용 + 단계 구성 회전, 순수 전이 함수(`onAttackWindowEnd`/`onCounterResolved`/`onReversalEnd`).
  - `BossBattle.tsx`: `stateRef`에 `cycle/stageNo/reversalArmed/cycleBanner` 명시 상태 추가, 무한모드에서 `hpToStage` 의존 제거, 공격 창 종료 전이는 `chronoCurve` 순수 함수가 결정, 사이클 증가는 역행 종료(`completeReversal`) 한 곳에서만(`reversalArmed` 잠금), 사이클당 반격 1회(3단계 후, C안)와 `counterHold` 프레임 잠금(일시정지·탭 비활성에서 안전), CYCLE N 배너(기어 나이트 `drawCycleBanner`/`cycleAccent` 재사용), 무한모드 승리 판정 제거.
  - 반격 성공/실패는 보스 HP가 아니라 연출·문구·효과음으로만 피드백하며, 놓쳐도 3단계를 반복하지 않고 곧바로 4단계로 간다.
  - 12사이클 4단계 창 종료 직후(13진입 직전) `chrono.cycle12.cleared` 업적 이벤트를 1회 발행.
- **CMD-007 구현**: 승인 수치(A1~A6) 적용. 회전기어 내부 판정은 기존 hitTest의 안전 반경식(`outerR-armWidth-pr`)과 동일한 `gearRotorAt()`으로 분리(기존 hitTest·상수 불변), 피해 프레임부터 그 회전기어 구간만 무효, 보이드 120~170px·7.5초·어려움 전용·무피격 복구 불가, 크로노 폭주 진입 HP 1회 캡처. 저장은 신규 localStorage 키 `clocktower.achievements.v1`만 사용(DB·기존 전투 기록·최고 기록 무접촉, 손상 시 `.backup` 보관). 결과 화면과 타이틀에 해금된 업적만 표시.
- **기록 호환**: `BestEntry.reachVersion` 추가(기본 1). 새 크로노 기록은 2로 저장되어 `N사이클 M단계`, 구 기록은 `1사이클 S단계` / `N사이클 4단계 · 구 기준`으로 표시하며 생존 시간·등수 기준은 그대로다.
- **테스트**: `npm run test:chrono` 404건, `npm run test:achievements` 51건, 기존 닉네임 76건 통과. `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 BossBattle 경고 1건), `npm run build` 성공.
- **라이브 실플레이(원격 Chrome, 라이브 `https://surerjw.github.io/BBS/`)**: CYCLE 1 배너(`1사이클 · 첫 고리`), 1→2→3단계 전환, 3단계 후 반격 창(2.6초 잔여 표시), 반격 후 4단계 창(9초), 시간 역행 연출과 `시간 역행 중...`, `2사이클 · 1단계` 진입과 배너, 패배 결과 `생존 42초 · 2사이클 1단계`·최고 기록 갱신까지 확인. 콘솔 오류·미처리 예외 0건.
- **미검증**: 11→12·12→13 라이브 전환과 12사이클 풀런(약 8.9분), 12클리어 업적 실획득, 세 히든 업적의 실제 획득 연출·타이틀 목록 표시(획득 데이터를 실플레이로 만들지 못해 단위 테스트로만 확인), 실제 모바일 실기기.
- **GPT 검수(2026-12-11, chatgpt.com)**: 설계 방향과 구조 승인. ① 12사이클 4단계 웨이브 78프레임은 유지하고 실플레이 결과를 본 뒤 필요하면 84프레임(12사이클 4단계만)으로 완화 ② 반격 1회·놓쳐도 4단계 직행 유지(반격은 생존 관문이 아니라 리듬·성취 요소) ③ 업적 임계값 10.0초·7.5초은 완화하지 말고 실획득 테스트 우선 ④ 구 기록 `구 기준` 표기 유지.
- **후속 과제(GPT 지적, 현재 동작 오류 아님)**: ① 12클리어 업적의 `AchievementRun.outcome`을 `'victory'`로 저장하고 있어 실제 전투 승리와 사건이 섞인다 — 추후 `milestone` 같은 별도 결과 유형 도입 검토 ② 타이틀 `히든 업적 N/4`는 히든 업적 3종 + 12클리어 업적 1종을 합친 의도된 표시이며, 문서에서는 두 종류를 구분해 기록한다.
- **버전**: `Beta 4.0.3` → **`Beta 4.1.0`** (MINOR: 주요 콘텐츠 패치)
- **배포**: 커밋 `a7e4a6f`(본 구현) Actions run 48735477772 Typecheck·Build·Pages Deploy 성공, 후속 문구·HUD 정리 커밋 `bb2bfd4` run 48736192780. 라이브에서 `Beta 4.1.0` 표기·새 무한모드 확인.

---

## [2026-12-11] 전투 전환 중 이탈 처리·예약 타이머 정리 (UI Beta 4.0.3)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 기어 나이트·보이드의 단계/사이클 전환 중 타이틀 이탈 확인, 전환·알림 예약 타이머 수명주기
- **변경한 파일**: `src/components/GearKnightBattle.tsx`, `src/components/VoidBattle.tsx`, `src/components/TitleScreen.tsx`(버전 표기), `src/components/PatchNotesModal.tsx`(패치노트), `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`, `docs/VOID_QA_MATRIX.md`, `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **원인 1**: `requestExit()`의 무한모드 진행 중 판정이 `bossTurn/playerTurn/paused`만 포함하고 `transition`을 빼서, 전환 연출 중 첫 클릭이 기록 안내 없이 즉시 이탈했다.
- **원인 2**: 전환·알림 예약 `window.setTimeout`의 ID를 보관하지 않아, 타이틀로 나간 뒤에도 콜백이 실행되며 다음 단계 공격 생성과 효과음이 남았다.
- **수정**: 두 컴포넌트에 `pendingTimersRef` + `scheduleTimer()`를 두고 언마운트 시 `clearTimeout`으로 정리. `requestExit()` 진행 중 판정에 `transition` 추가. 전투 규칙·판정·난이도·패턴 수치는 변경하지 않았다.
- **검증(jsdom, 실제 컴포넌트·고정 프레임)**: 전환 상태(overlay=transition, stage 2)에서 수정 전 1차 클릭 `onExit` 1회 → 수정 후 1차 클릭 `onExit` 0회+확인 문구, 2차 클릭 1회. 언마운트 후 1.2초에 수정 전 `gearThrow·slashWarn`/`voidOrbit·voidCollapseWarn·voidPull` 실행 → 수정 후 실행 0건·남은 타이머 0개. 대조군(bossTurn 이탈·일시정지) 동작 불변.
- **회귀**: typecheck 통과, eslint 오류 0(기존 BossBattle 경고 1건), 닉네임 테스트 76건 통과, `vite build` 성공. 컴포넌트를 계속 돌린 자동 플레이에서 기어 나이트 무한 8사이클 4단계, 보이드 무한 3사이클 3단계, 보이드 불가능 4단계→폭주→승리까지 전환·기록 흐름 유지 확인.
- **미검증**: 실제 모바일 실기기(터치·HUD), 실제 탭 전환 일시정지(원격 브라우저 탭 전환에서 정지 오버레이가 뜨지 않아 확인 불가), 기어 나이트 사이클 9~12 실플레이.
- **버전**: `Beta 4.0.2` → **`Beta 4.0.3`** (PATCH)
- **배포**: 커밋 `3824107`, GitHub Actions "Deploy to GitHub Pages" run 48735047129 성공. 라이브 https://surerjw.github.io/BBS/ 에서 `Beta 4.0.3` 표기와 패치노트 반영 확인.

---

## [2026-12-11] 보스 ID DB 확장성 개선 (UI Beta 4.0.2)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 신규 보스 추가 시 DB CHECK 제약조건을 매번 수정해야 했던 구조를 공통 ID 형식 검증 방식으로 전환
- **변경한 파일**: Supabase migration `allow_future_boss_ids_by_format`(적용), `src/game/types.ts`, `src/components/TitleScreen.tsx`, `src/components/PatchNotesModal.tsx`, `docs/DB_MIGRATION_PLAN.md`, `docs/VOID_QA_MATRIX.md`, `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md`
- **DB 변경**: 기존 `chrono/gearknight/void` 고정 목록 CHECK를 `^[a-z][a-z0-9_]{0,31}$` 형식 검사로 교체. 신규 보스 ID는 형식에 맞으면 DB 제약 수정 없이 저장 가능.
- **데이터 보존**: 기존 기록 147건(chrono 82 / gearknight 64 / void 1) 유지, 형식 오류 0건. 기존 행 INSERT/UPDATE/DELETE 없음.
- **보안 범위**: RLS 활성 상태 및 기존 2개 정책 유지. 이번 변경에서 정책·권한·인증은 수정하지 않음. DB 형식 검사는 앱의 보스 등록을 대체하지 않으며, 미등록 ID도 형식이 맞으면 DB 제약 자체는 허용함.
- **버전**: UI `Beta 4.0.1` → `Beta 4.0.2` (PATCH 증가: 시스템·DB 호환성 개선).
- **테스트 결과**: DB 제약 `convalidated=true`, 기존 행 수·보스별 건수·잘못된 ID 0건 확인. GitHub Actions run 383에서 Typecheck 및 Build 성공.
- **배포 여부**: run 383의 Pages Deploy 단계 완료 여부는 별도 확인 필요. 배포 성공으로 간주하지 않음.

---

## [2026-12-11] Chrono 무한모드 사이클 구조 전환 계획

- 수정 날짜: 2026-12-11 (KST)
- 수정한 기능: Chrono 무한모드를 Gear Knight와 같은 4단계 사이클 구조로 전환하기 위한 설계·인수인계 문서 추가
- 변경한 파일: docs/CHRONO_ENDLESS_CYCLE_PLAN.md(신규), docs/GPT_TO_PICKLE.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 사용자 확정 방향: 4단계마다 다음 사이클로 진입, 12사이클을 최종 강화 기준으로 삼고 13사이클 이후는 12사이클 수치 상한을 유지하며 생존을 계속한다.
- 정적 확인: 현재 Chrono endless는 1~3단계 반격과 4단계 시간 역행 반복 구조이며, Gear Knight와 같은 사이클별 4단계 패턴 곡선은 없다.
- 구현 전 확인 항목: 1~12사이클 패턴 조합표, 반격 유지 여부, 공격 수치 곡선, 시간 역행 상태 전이, 기존 생존 기록 호환. 사용자 확인 전 대규모 구현 보류.
- 테스트 결과: 코드 정적 확인 및 문서화만 수행. typecheck/build/실플레이 미수행.
- 배포 여부: 문서 전용 변경. 앱 코드·버전·DB·기능 플래그 변경 없음. 앱 배포 없음.
- Pickle 지시: CMD-20261211-008 (NEW).

---

## [2026-12-11] 구현 보스 3종 히든 업적 조건 설계

- 수정 날짜: 2026-12-11 (Asia/Seoul)
- 수정한 기능: 크로노·기어 나이트·보이드의 히든 업적 조건과 구현/검증 기준 문서화, Pickle 후속 업무 지시 등록
- 변경한 파일: docs/ACHIEVEMENT_DESIGN.md(신규), docs/GPT_TO_PICKLE.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 사용자 확정 조건:
  - 크로노 「시간의 틈새」: 불가능 난이도에서 HP 1로 폭주 패턴에 진입한 뒤 클리어.
  - 기어 나이트 「완벽한 톱니바퀴」: 불가능 난이도에서 회전기어 내부 무피해 체류 시간의 합이 기준 이상이면 클리어 시 획득. 여러 회전기어 패턴 구간의 시간을 합산.
  - 보이드 「사건의 지평선」: 본체와의 거리 범위를 일정 시간 이상 유지하고 무피격 클리어. 공간 압축 패턴을 거리 판정 설계에 반영.
- 미확정 수치/정책: 기어 나이트 누적 시간 임계값 및 피해 발생 후 이전 누적분 유지 여부, 보이드 거리 밴드·유지 시간·최종 난이도 범위. 임의로 확정하지 않고 Pickle이 코드/실플레이 근거를 제시한 뒤 확인받도록 했다.
- 테스트 결과: 문서 작성만 수행. 코드 분석·수정·typecheck·build·실플레이는 수행하지 않았다.
- 배포 여부: 문서 전용 변경. 앱 코드·버전·DB·기능 플래그 변경 없음. 앱 배포 없음.
- 남은 작업: CMD-20261211-007에 따라 Pickle이 조건 판정 구조를 구현하고, 임계값 확인·경계 테스트·실플레이 증거를 기록한다. 미러·글리치 업적은 해당 보스 패턴 제작 후 별도 설계.

---

## [2026-12-11] Gear Knight 후반 사이클 투사체 누적·강화 검격 정적 검토

- 수정 날짜: 2026-12-11 (Asia/Seoul)
- 수정한 기능: Gear Knight 무한모드 후반 사이클의 chain 탄환 생성 상한 우회 가능성과 강화 검격·echo 중첩 구조를 정적으로 검토하고 Pickle QA 지시 등록
- 변경한 파일: docs/GPT_TO_PICKLE.md, docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 정적 검토 결과: 사이클 9 3단계 및 사이클 10~12 2·3단계에서 chain은 톱니 5개 × 7발 = 35개 탄환 묶음을 만든다. chain 탄환은 SOFT_CAP=16이 적용되는 spawnThrowWave 경로를 우회한다. 강화 검격과 slashEcho 조합은 두 차례 호출에서 최대 12개 SlashAttack 일정을 생성한다.
- 테스트 결과: 저장소 코드 정적 분석만 수행. 실제 동시 잔류량·프레임 성능·가독성·회피 가능성·typecheck/build 미수행. 확정 버그로 단정하지 않고 CMD-20261211-006으로 Pickle 검증 요청.
- 배포 여부: 문서 전용 변경. 앱 코드·버전·DB·기능 플래그 변경 없음. 앱 배포 없음.
- 남은 작업: Pickle이 사이클 9~12의 실제 탄환 잔류량·프레임·강화 검격 타이밍을 확인하고 필요 시 한 요소씩 조정 후 동일 조건 재시험.

---

## [2026-12-11] Gear Knight 회전기어 안전 통로 각도 정적 검토

- 수정 날짜: 2026-12-11 (Asia/Seoul)
- 수정한 기능: 회전기어 안전 통로 각도 설정과 실제 렌더·충돌 계산의 정적 일관성 검토
- 변경한 파일: docs/GPT_TO_PICKLE.md, docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 정적 검토 결과: gapDeg 설정값의 절반이 인접 이빨 사이 실제 각도 폭으로 사용됨. 어려움 63°는 약 31.5°, 불가능 75°는 약 37.5°. 렌더와 hitTest는 서로 일치하나 주석상 의미와 차이가 있을 수 있음.
- 테스트 결과: 코드 정적 계산만 수행. 실플레이·설계 의도 확인·typecheck/build 미수행. 확정 버그가 아니며 CMD-20261211-005로 Pickle 검증을 요청.
- 배포 여부: 문서 전용 변경. 앱 코드·DB·기능 플래그·버전 변경 없음. 앱 배포 없음.
- 남은 작업: Pickle이 설정 의도와 실제 통로를 확인하고, 필요할 때만 양쪽 계산을 함께 수정한 뒤 동일 조건 회귀 테스트.

---

## [2026-12-11] GPT·Pickle 작업 분담 및 Gear Knight 충돌 경계 검토

- 수정 날짜: 2026-12-11 (Asia/Seoul)
- 수정한 기능: GPT가 수행할 정적 분석·문서 작업과 Pickle이 수행할 실플레이·실기기·배포 검증을 구분하는 인수인계 문서 추가. Gear Knight 충돌 판정의 패턴별 반지름 반영 차이를 정적으로 기록.
- 변경한 파일: docs/GPT_PICKLE_WORK_SPLIT.md(신규), docs/GPT_TO_PICKLE.md, docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md, docs/DEVELOPMENT_ROADMAP.md, docs/CHANGELOG.md
- 정적 검토 결과: gearKnightHitTest에서 기어·회전기어는 플레이어 반지름을 반영하지만 검격은 중심점 거리만 확인한다. 검격 경계에서 최대 플레이어 반지름만큼 판정 차이가 날 수 있는 후보로 분류.
- 테스트 결과: 저장소 코드 정적 검토 및 문서 갱신만 수행. 실제 플레이·실기기 QA·typecheck/build는 수행하지 않음. 확정 버그로 단정하지 않고 CMD-20261211-004로 Pickle의 재현 및 수정 판단을 요청.
- 배포 여부: 문서 전용 변경. 앱 코드·앱 버전·DB·기능 플래그 변경 없음. 앱 배포 없음.
- 남은 작업: Pickle 복귀 후 CMD-004의 경계 테스트, 복합 패턴 회피 확인, 필요 시 최소 수정 및 typecheck/build·동일 조건 재시험.

---

## [2026-12-11] Gear Knight 무한모드 전환 중 이탈 확인 검토

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 무한모드 단계·사이클 전환 중 타이틀 이탈 확인 절차의 정적 검토 및 재현 요청
- **변경한 파일**: `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`, `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`
- **수정 이유**: `requestExit`의 진행 중 판정에서 `transition` 상태가 누락되어 확인 절차를 건너뛸 가능성을 검증하기 위해
- **테스트 결과**: 코드 정적 검토만 수행. 런타임 재현 전이며 확정 버그가 아님. 앱 코드 변경 없음.
- **배포 여부**: 문서 전용 변경, 앱 배포 없음.
- **발생한 문제·남은 것**: CMD-20261211-003 실제 UI 재현 및 필요 시 수정·재검증 대기.

---

## [2026-12-11] Gear Knight 무한모드 사이클 2~4 QA 매트릭스 추가

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: Gear Knight 무한모드 사이클 2~4 실제 플레이 QA 시나리오와 통과 기준 작성
- **변경한 파일**: `docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md`, `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **수정 이유**: 로드맵 최우선 QA 항목의 사이클별 변형·패턴 조합·회피 공간을 실제 플레이에서 빠짐없이 검증하기 위해
- **테스트 결과**: 코드 정적 검토와 문서 작성만 수행. 실플레이·모바일 실기기 검증은 수행하지 않았으며 G1-04~G1-09 상태 변경 없음.
- **배포 여부**: 문서 전용 변경, 앱 배포 없음.
- **발생한 문제·남은 것**: 피클이 CMD-20261211-001에 따라 실제 플레이를 수행해야 함.

---

## [2026-12-11] 개발 로드맵 기준 버전 정합성 수정

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 개발 로드맵 상단 기준 버전과 V2-10 배포 기록을 실제 최신 앱 UI `Beta 4.0.1`에 맞춤
- **변경한 파일**: `docs/DEVELOPMENT_ROADMAP.md`
- **수정 이유**: Void 4.0.1 패치 배포 이후에도 로드맵 일부가 4.0.0으로 남아 있던 문서 불일치를 해소
- **테스트 결과**: GitHub 문서 내용 대조. 앱 코드·빌드·배포 변경 없음.
- **배포 여부**: 문서 전용 변경, 앱 배포 없음.
- **발생한 문제·남은 것**: 과거 시점의 4.0.0 구현 기록은 역사적 기록이므로 유지.

---

## [2026-12-11] Void 전투 전환 타이머 정적 검토 메모 추가

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: Void 전투 화면 전환 중 타이틀 이탈 시 예약 타이머 정리 여부에 대한 재현 요청 기록
- **변경한 파일**: `docs/VOID_QA_MATRIX.md`, `docs/GPT_TO_PICKLE.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`
- **수정 이유**: 정적 코드 검토에서 발견한 잠재 위험을 런타임 재현으로 확인하기 위해
- **테스트 결과**: 정적 코드만 확인. 런타임 재현 전이며 확정 버그가 아님. 코드 수정 없음.
- **배포 여부**: 문서만 변경, 앱 배포 없음.
- **발생한 문제·남은 것**: 피클이 CMD-20261211-002로 재현 여부를 확인해야 함.

---

## [2026-12-11] Void QA 실행 매트릭스 추가 (문서 작업)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: Void 쉬움·보통·어려움·불가능·무한모드의 실제 플레이 QA를 위한 테스트 매트릭스 작성
- **변경한 파일**: `docs/VOID_QA_MATRIX.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/GPT_TO_PICKLE.md`, `docs/CHANGELOG.md`
- **수정 이유**: 피클이 재활성화됐을 때 V2-03~V2-09의 미검증 항목을 동일 기준으로 테스트하고, 실제 플레이 증거 없이 완료 처리하는 일을 방지하기 위해
- **테스트 결과**: 문서 검토만 수행. 게임 실행·실플레이·모바일 실기기 테스트는 수행하지 않음. V2-03~V2-09 상태 변경 없음.
- **배포 여부**: 앱 코드 변경 없음. GitHub Pages 배포 대상 아님.
- **발생한 문제·남은 것**: 실제 QA는 피클의 게임 실행 환경에서 수행해야 함. Void DB 최종 승인 대기 및 기능 플래그 off 유지.

---

## [2026-12-11] Void DB 마이그레이션 ROLLBACK 리허설 실행·검증 (DB 변경 0건)

- **수정 날짜**: 2026-12-11 10:02 KST (Asia/Seoul)
- **수정한 기능**: 게임 코드 변경 없음 — `docs/DB_MIGRATION_PLAN.md` 5장 마이그레이션 SQL의 **ROLLBACK 리허설**과 4장 백업 검증
- **변경한 파일**:
  - `docs/DB_MIGRATION_PLAN.md` — 5-1-1(재실행·검증 기록), 4-4(백업 실행 기록), B-2/B-3(파일 사본 완료), 현재 검토 상태 갱신
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 승찬님이 `리허설 실행 허가`를 체크해, 실제 `COMMIT` 없이 운영 DB에서 마이그레이션 SQL이 구문·전제조건·제약 교체·사후 검증까지 동작하는지 확인하고 제약조건이 그대로인지 검증하기 위해
- **테스트 결과**:
  - **리허설 통과·변경 0건.** 사전: 139행(chrono 78 / gearknight 61) · Void 0행 · 지문 `b97f882ea4162e7dfc9a6c9b1e26c360` · 제약 `CHECK ((boss_id = ANY (ARRAY['chrono'::text, 'gearknight'::text])))` · `convalidated=true`
  - 트랜잭션 내부(rollback 직전): 제약이 `...'void'::text])))`로 교체되고 `convalidated=true`, 139행 유지(rows_before 139와 동일), Void 0행, 지문 불변 → ⑤·⑥ 단계까지 예외 없이 통과
  - 사후(커밋된 상태): 139행 · Void 0행 · 지문 동일 · 제약 정의 원래대로 · `convalidated=true` · `result` CHECK 불변 · 예상 밖 `boss_id` 0건 · 백업 테이블 139행 유지 → **스키마·제약·데이터 변경 0건**
  - 백업: 스냅숏 테이블 `clock_tower_records_backup_20261211` 139행·동일 지문·RLS on·정책 0개·`anon`/`authenticated` 권한 0 확인. DB 밖 사본은 Data API로 139행을 `downloads/db-backup/clock_tower_records_20261211T1003.json`에 저장하고 재읽기(139행, NULL 0)와 지문 재계산 일치까지 확인
  - 증거: `browser/supabase-post-rehearsal-state-2026-12-11-100249.png`(사후 상태 쿼리 결과)
- **배포 여부**: 해당 없음 — 기록·문서 변경만이며 앱 코드는 바뀌지 않았다. `VOID_DB_ENABLED=false` 유지
- **GPT 검수**: **리허설 통과 확정**(스레드 `chatgpt.com/c/6b1b465d-e078-83ee-b9d2-235ca03af2f6`, 원 계획서 스레드 `6b1b34d2-...`는 컨텍스트가 차서 이어지는 스레드에 보고). 근거: 트랜잭션 내부 제약 교체·`convalidated=true`·ROLLBACK 복구·139행 지문 불변·내부/외부 백업 일치. 단 "최종 COMMIT 승인은 아니며 승인 전까지 DB는 그대로 둔다"고 명시. 권고를 계획서에 반영: 6-1에 되돌린 CHECK 정의 정확 검사, 7-1의 `mirror` 거부 시험을 `check_violation`을 잡는 DO 블록으로 교체 + 시험 후 Void 0건 재확인, 7-2에 실기기 항목, 1장·5-1/5-1-1·7-3 문구 역할 구분
- **발생한 문제·남은 것**:
  - 리허설 중 SQL Editor가 "destructive operation / RLS 없는 테이블 생성" 경고를 띄웠다. 지적 대상은 트랜잭션 안에서만 쓰고 `on commit drop`으로 사라지는 임시 테이블 `_void_migration_ctx`여서 "Run without RLS"로 진행했다
  - **미검증**: 6-1 롤백 SQL의 실제 삭제 동작(Void 행이 있어야 의미가 있어 최종 적용 후 별도 확인), 실제 `COMMIT` 적용(최종 실행 승인 대기), 7-2 앱·실기기 라이브 저장 검증

---

## [2026-12-11] 게임 내 패치노트 창 추가

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 타이틀 화면에서 최근 업데이트 내역을 열람하는 패치노트 UI 추가
- **변경한 파일**:
  - `src/components/PatchNotesModal.tsx` (신규) — 최신 업데이트가 위에 표시되는 스크롤형 패치노트 모달, 버전·날짜·변경 내용 표시, 바깥 영역 클릭 및 ESC로 닫기
  - `src/components/TitleScreen.tsx` — 설정 버튼 옆 패치노트 버튼과 모달 연결
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 플레이어가 게임 안에서 최근 게임 수정 내역을 확인할 수 있도록 하기 위해
- **패치노트에 포함한 내역**: 저장소 커밋·기존 변경 기록으로 확인 가능한 Beta 3.13.0 기어 나이트 무한모드 개선, Beta 3.12.0 무한모드 기록 시스템, Beta 3.11.1 기어 나이트 전투 연출 개선
- **테스트 결과**: 미확인 — GitHub Actions 빌드 및 실제 게임 화면에서 모달 열기·닫기 테스트 필요
- **배포 여부**: 미확인 — 자동 배포 실행 결과 확인 필요
- **발생한 문제·남은 것**: 실제 모바일 화면에서 버튼 간격과 모달 스크롤을 확인해야 함

---

## [2026-12-11] 보이드 궤도 탄막 중심점 속도 폭주 수정 (UI Beta 4.0.1)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 커밋 `8d9f81c`, UI 표기 `Beta 4.0.0`
- **수정한 기능**: 보이드 「궤도 탄막(orbit)」 패턴의 중심점(코어) 비정상 고속 이동·벽 반사
- **플레이어 신고(승찬님 원문)**: "궤도 탄막 패턴중 중심 주변으로 탄막이 감싸고 그 중심이 계속 벽을 튕겨다니면서 공격하는 패턴의 속도가 비정상 적으로 빨라."
- **원인(코드)**: `src/game/voidBoss.ts` `stepBullets()`의 탄환 루프 안에서 공유 코어를 이동시키고 있었다.
  - `o.core.x += o.core.vx; o.core.y += o.core.vy;` 가 **궤도 탄환마다 한 번씩** 실행되어, 코어가 한 프레임에 탄환 수만큼 이동했다(코어는 1개인데 탄환 15~25발이 각각 이동).
  - 벽 반사도 `if (o.core.x < 60 || o.core.x > ARENA.w - 60) o.core.vx *= -1;` 처럼 위치 클램프 없이 탄환마다 검사해, 한 프레임에 여러 번 반사되며 방향이 흔들렸다.
  - 계측값(수정 전, 헤드리스): 코어 설계 속력 0.652px/frame(초당 39px) → **보통 3.18px/frame(초당 191px), 폭주 궤도 폭풍 12.64px/frame(초당 759px), 프레임 최대 16.3px**. 480px 아레나를 0.6초에 가로질렀다.
- **변경한 파일**:
  - `src/game/voidBoss.ts` — `stepOrbitCore()` 신규(코어 이동·반사를 **프레임당 1회**로 분리, 반사 시 위치를 `VOID_ORBIT_MARGIN`(60px) 안으로 클램프, 속력은 `Math.abs()`로 부호만 반전해 누적 없음). `stepBullets()`은 코어를 움직이지 않고 각도·위치만 갱신. `stepVoid()`의 궤도 블록에서 코어 수명 감소와 함께 호출. `VOID_ORBIT_MARGIN` 상수 export
  - `src/components/PatchNotesModal.tsx`, `src/components/TitleScreen.tsx` — UI 표기 `Beta 4.0.1`, 패치노트 항목 추가
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 플레이어가 피할 수 있는 속도여야 하는데 코어와 궤도 탄막 전체가 초당 759px로 튀어 회피가 불가능했다. 회전 속도·풀려나는 방식·피격 판정·탄환 수는 그대로 두고 **중심점 이동과 반사만** 고쳤다.
- **테스트 결과**:
  - 헤드리스 Void 엔진 테스트 93건 통과(`/workspace/tmp-test/void-engine.test.mjs`, 수정 전과 동일한 93건)
  - 신규 궤도 코어 회귀 테스트 23건 통과(`/workspace/tmp-test/void-orbit.test.mjs`): 프레임당 1회 이동·탄환 수 무관 경로 일치·4000프레임 경계 이탈 0·속력 불변(누적 없음)·한 프레임 다중 반사 0·큰 속도에서도 클램프·탄환 반경/회전량 불변·풀려난 탄환 접선 속도 유지
  - 수정 후 계측: 코어 이동 **0.652px/frame(초당 39.1px)**, 600프레임 경계 이탈 0, 방향 반전 2회(정상 반사)
  - 로컬 `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건 유지), `npm run build` 성공
  - **미검증**: 실기기(모바일) 프레임레이트에서의 체감, 무한모드 13사이클 이후 궤도 비중
- **배포 여부**: 배포 완료 — 커밋 `aa9ee10`(2026-12-11 09:19 KST), 러닝 48680513168 Typecheck ✅ → Build ✅ → Pages Deploy ✅. 라이브 `https://surerjw.github.io/BBS/` UI `Beta 4.0.1` 표기 확인
- **GPT 검수**: **승인 가능(수정 방향 승인·기술 검증 통과)** — 스레드 `chatgpt.com/c/6b1b3cbe-38c0-83ee-a812-60164f018a50`(승찬님이 버그를 남긴 스레드). 판정 요지: ① 원인을 속도값이 아니라 "공유 코어 이동이 탄환 루프 안에서 반복 실행되는 구조 오류"로 바로잡은 점과 stepVoid/stepOrbitCore/stepBullets 책임 분리가 적절 ② 반사는 위치 클램프+부호 반전으로 충분하며 현재 속도(0.63px/frame)에서는 반사 잔여 거리 보존 sub-step이 불필요(추후 속도를 크게 올리거나 저프레임·다중 반사 상황이면 검토) ③ 93건+23건·typecheck·lint·build·배포 모두 적합 ④ 미검증 3항목은 별도 QA 미완료 항목으로 진행표에 남길 것. 전달 사항: "현재 수정된 중심점 이동 속도를 기준값으로 유지하고, 다음 밸런스 조정에서 탄환 회전 속도와 코어 이동 속도를 혼동하지 말 것"
- **미검증 항목(다음 배치 QA)**: ⓵ 실기기 60fps에서 코어 속도·회전이 일정한지 ⓶ 무한모드 13사이클 이후 궤도 비중 증가 시 이동 오류·회피 난도 ⓷ 불가능 폭주 2구간(궤도 폭풍)에서 다른 패턴과 겹쳤을 때 회피 공간이 남는지(코어 속도만이 아니라 밀집도까지)
- **발생한 문제·남은 것**: 궤도 이외 패턴의 동작·수치는 변경 없음. *(참고: 이번 수정과 무관한 기존 사실 — `blastWave`가 반지름 18px 링에서 탄환을 생성해 붕괴 중심점 정확히 위에 서 있으면 피해를 받지 않는다. 어려움·불가능은 플레이어 머리 위를 조준하므로 제자리 정지 시 무피해 구간이 생길 수 있음. 이번 범위 밖이라 손대지 않았고 승찬님 확인 후 다룰 것)*

---

형식: 날짜 · 수정한 기능 · 변경한 파일 · 수정 이유 · 테스트 결과 · 배포 여부 · 발생한 문제
원칙: 실제로 확인한 사실만 적는다. 검증하지 못한 항목은 "미확인"으로 남긴다.

---

## [2026-12-11] G1-03~G1-06 무한모드 난이도 표·사이클 연출·변형 패턴·HUD (UI Beta 3.13.1)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 커밋 `7d17d01`(G1-03~06 구현)·`0ff6e41`(GPT 검수 반영), UI 표기 `Beta 3.13.1`
- **수정한 기능**: 기어 나이트 무한모드의 ① 사이클별 난이도 파라미터 표화와 상한 정리(G1-03) ② 사이클 전환 전용 연출과 B-05 해소(G1-04) ③ 사이클별 변형·조합 패턴(G1-05) ④ 전투·결과 HUD 정리(G1-06)
- **변경한 파일**:
  - `src/game/gearKnightCurve.ts` (신규) — `EndlessCycleRow` 1~12사이클 명시 표(13+는 12행 재사용), `endlessCycleRow`/`endlessMods`/`endlessSequence`/`cycleVariants`/`cycleHeadline`/`cycleAccent`/`fairSequence`. 상한: speedScale 1.20, rotorSpinScale 1.16, throwInterval 70f, attackDuration 630f, extraThrows 3. 10사이클 이후 2단계 동시 패턴 3개·전환 대기 740ms·4단계 구성 3종 회전
  - `src/game/gearKnight.ts` — `GearMods`에 `rotorReverse`/`rotorSpinReverse`/`twinThrow`/`slashEcho`/`curvedReturn` 추가, 회전기어 역방향 스윕·역회전, 2방향 교차 투척(정면 간격 유지), 검격 2연타(`echo` 표식 포함), S자 귀환, 던진 기어 동시 16개 상한
  - `src/game/gearKnightRender.ts` — `drawCycleBanner`(CYCLE N 배너)·`drawCycleAura`(사이클 색 테두리·모서리·12칸 눈금), 검격 2연타 경고를 장미색 점선·갈매기 표식·발사 직전 재강조로 첫 검격과 구분
  - `src/game/sound.ts` — 전용 효과음 `gearCycle` 추가(상승 2음+금속 여운)
  - `src/components/GearKnightBattle.tsx` — 사이클 곡선표 사용, `gearCycleBurst`·`CYCLE 1` 시작 배너, 전환 시작 시 `setStageNo`/`setCycle`(B-05), HUD 스트립(CYCLE 칩·단계 4칸·생존/최고·최고 대비 바·도달/최고 도달·돌파 3.2초 알림), 결과 화면 최고 도달
  - `src/components/TitleScreen.tsx` — 버전 표기 `Beta 3.13.1`
  - `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md` — 1-10 배치 기록과 이 항목
- **수정 이유**: 9사이클에서 수치가 모두 상한에 도달한 뒤에도 단순 반복처럼 느껴지지 않게 하고(정체 구간 해소), 4단계 순환을 플레이어가 인지할 수 있게 하며, 장시간 플레이의 재미를 패턴 변형으로 확보하기 위해. 사이클 전환 중 헤더가 이전 단계로 남던 B-05도 함께 해소
- **테스트 결과**:
  - 로컬 `npm run typecheck`·`npx eslint src`(오류 0, 기존 BossBattle 경고 1건)·`vite build` 통과
  - 헤드리스 단위 테스트 17건 통과(`/workspace/tmp-test/gearknight-curve.test.mjs`): 표 상한·단조·13+ 재사용, rotor+slash 동시 금지(1~40사이클×4단계), 회전기어 시 변형 차단, 4단계 구성 회전, 역방향 스윕·정리, 안전 통로 41도(7px 판정), 교차 투척 정면 간격 25px 이상, 검격 2연타 같은 위치 2회+`echo` 표식, 곡선 귀환 편차·복귀, 투척 수 상한 16
  - 라이브(`surerjw.github.io/BBS`, Beta 3.13.1): `CYCLE 1` 배너·사이클 색 테두리·HUD 스트립·결과 화면(생존/도달/최고/최고 도달) 확인, 전환 메시지와 헤더가 같은 시점에 새 단계로 일치(B-05) 확인
  - **미검증**: `CYCLE 2` 이상 전환 연출·변형 패턴의 인게임 회피 가능성·후반 밸런스(원격 QA 브라우저가 키를 누를 수 없어 4회 모두 19~21초에서 종료), 모바일 좁은 화면, 콘솔 로그(원격 브라우저에서 접근 불가)
- **배포 여부**: 배포 완료 — 러닝 48668150770(`7d17d01`)·48670776030(`0ff6e41`) Typecheck ✅ → Build ✅ → Pages Deploy ✅
- **GPT 검수**: `배치 검수 의견` 스레드 — **Beta 3.13.0 조건부 승인, 다음 배치 진행 가능**. 미검증 유지 후 진행 권고, 상한값·구성 회전·변형 진입 시점 승인. P0(검격 2연타 경고 시각 구분)와 HUD(최고 대비 표기·돌파 1회 표시) 지적을 `0ff6e41`에서 반영
- **발생한 문제·남은 것**: 사이클 2~4 실플레이 검증(전환 연출·변형 회피·밸런스), 모바일 좁은 화면 HUD, 불가능 최종 폭주, 탭 전환 일시정지

---

## [2026-12-11] S0~S4 구현·라이브 QA·GPT 검수 (UI Beta 3.12.0)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 커밋 `59c0a43`(S1~S4 게임 코드) · `b010642`(CI typecheck) · `60d1d1e`(표기 보강·버전), UI 표기 `Beta 3.12.0`
- **수정한 기능**: 1차 구현 배치 S0~S4 — CI 타입체크, 모드·실행 타입 정규화, 게임 시간 기반 생존 시간, 최고 기록 localStorage 저장·표시, 전투 기록 테이블과의 분리
- **변경한 파일**:
  - `.github/workflows/deploy.yml` — `Install dependencies` 다음에 `Typecheck`(`npm run typecheck`) 단계 추가 (S0)
  - `src/game/modes.ts` (신규) — `BossId`, `RunMode`(normal/impossible/endless/practice), `PracticeConfig`, `BattleLaunch`, `ModeRules`, `modeRules()`, `RUN_MODE_LABEL`, `toLaunch()`, `toOption()`, `formatDuration()`, `formatReach()`
  - `src/lib/gameClock.ts` (신규) — 프레임 누적 게임 시간(`TICK_MS = 1000/60`), `start/advance/pause/resume/reset`
  - `src/lib/bestRecords.ts` (신규) — 키 `clocktower.records.best.v1`, 봉투·엔트리 스키마, `isBetter()`(survivalMs→cycle→stage), 손상 JSON `.backup` 보존, 상위 `schemaVersion` 읽기 전용, 메모리 폴백, `submitRun`/`markSynced`/`pendingSyncEntries`/`subscribeBestRecords`
  - `src/game/types.ts` — `BossId` 이동
  - `src/App.tsx` — `launch: BattleLaunch` 단일 상태, 직전 난이도 선택 유지
  - `src/components/TitleScreen.tsx` — `BattleLaunch` 전달, 무한모드 값 `'endless'`, 최고 생존 기록 블록(게임 프레임 기준 안내 포함), 보스 카드별 최고 기록, `Beta 3.12.0`
  - `src/components/BossBattle.tsx` / `GearKnightBattle.tsx` — `launch` prop, `difficulty === 'infinite'` 제거, `gameClock` 계측, `visibilitychange` 자동 일시정지 + `paused` 오버레이 + 재개 90프레임 무적, 무한 종료 시 `submitRun`, 일반·불가능만 `saveRecord`, 무한 중도 이탈 2단계 확인, HUD·결과 `formatDuration`/`formatReach`
  - `src/lib/records.ts`, `src/components/BossPortrait.tsx` — `BossId` import 경로 변경(동작 변화 없음)
  - `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md` — 이 항목과 1-9 절
- **수정 이유**: 로드맵 목표 1의 선행 조건(기록 모델·시간 계측·최고 기록)을 먼저 끝내고, 이후 난이도 곡선·연출·Void 작업이 같은 기록 모델을 쓰게 하기 위해. 무한모드 종료가 전투 기록 테이블에 `defeat`로 쌓이던 B-14, 벽시계 측정 B-01, `as Difficulty` 캐스팅 B-07, 표기 불일치 B-06, 난이도 초기화 B-04, 타입 오류가 배포까지 통과하던 B-10을 함께 해소했다
- **테스트 결과**:
  - **로컬** (node 22를 `/workspace/.node`에 내려받아 설치): `npm run typecheck` 통과, `npx eslint src` 오류 0건(경고 1건: 기존 루프 effect 의존성), `npm run build` 성공. 타입 오류를 넣으면 `tsc` exit 2가 되는 것도 확인
  - **단위 테스트**(esbuild로 번들 후 node 실행, 10건 통과): 최초 실행 빈 봉투 / 첫 제출 저장·조회 / 더 짧은 기록 무시(동기화 ID 유지) / 같은 ms에서 cycle→stage 동점 처리 / 보스별 분리 / 손상 JSON `.backup` 보존 후 재시작 / 상위 `schemaVersion` 읽기 전용 / 쓰기 실패 시 메모리 폴백 / 손상 엔트리만 제외 / `markSynced`
  - **라이브 QA** (`https://surerjw.github.io/BBS/`, 원격 Chrome 약 30fps):
    - 기어 나이트 무한: 39초 · 2사이클 2단계에서 사망 → 결과 `생존 39초 · 2사이클 2단계 / 최고 기록 갱신!`, 새로고침 후 유지
    - 크로노 무한: 26초 · 반복 1에서 사망 → 저장·표시 확인. 무한 인트로에 "승리 없이 생존 시간만 겨룹니다" 표기
    - 두 무한 런의 `clock_tower_records` INSERT 요청 0건(타이틀 SELECT 2건뿐) — B-14 해소
    - 일반(크로노·기어): 반격 턴 → `1/4` → `2단계 패턴` 전환 정상. 일반 패배 1건이 `전투 12초`로 저장(게임 시간 기준)
    - 불가능: 1단계 창 9초, 헤더 `1단계 · 불가능` 확인(최종 폭주는 미검증)
    - 연습: `연습모드 · 기어 던지기 기본형` 정상, 기록 저장 없음
    - 무한 진행 중 `타이틀로` 1회 → `기록 없이 나가기`로 바뀌고 안내, 2회째 이탈. 최고 기록은 갱신되지 않음
    - 콘솔 `error`·`unhandledrejection` 0건
    - 기존 전투 기록 8건은 그대로 로드(변경 전후 동일)
- **배포 여부**: `59c0a43` 러닝 [48664238567](https://github.com/surerjw/BBS/actions/runs/48664238567) success(이전 워크플로) → `b010642` 러닝 [48664575401](https://github.com/surerjw/BBS/actions/runs/48664575401) Typecheck·Build·Deploy 전 단계 success → `60d1d1e` 러닝 [48666682287](https://github.com/surerjw/BBS/actions/runs/48666682287) success. 라이브에서 `Beta 3.12.0`·최고 생존 기록 블록·기록 문구 확인
- **GPT 검수**: `chatgpt.com` 새 스레드(제목 `배치 검수 의견`, https://chatgpt.com/c/6b1b2c5a-fa5c-83e8-9eb3-b81fb9b84eed)로 보고·검수
  - 판정: **S0~S4 핵심 기능 통과**(CI 타입 검사·모드 구조·최고 기록·DB 분리·일반·연습·이탈 보호), 시간 계측은 조건부 → 설명 후 **프레임 기준 설계 유지 승인**, 백그라운드 일시정지·불가능 최종 폭주는 **미검증으로 이관**, S5 진행 승인
  - 지적 1: "프레임×1/60은 고정 60Hz일 때만 정확하다, 30·60·20fps에서 벽시계 60초와 비교하라" → 이 게임은 rAF 콜백 1회 = 게임 1프레임이고 시뮬레이션도 같은 프레임으로 돌아 시뮬레이션과 완전히 일치함을 설명. GPT가 판단을 수정해 설계 유지에 동의
  - 지적 2: `39초`가 현실 시간으로 오해되지 않도록 "게임 진행 프레임 기준(60fps 환산)"을 명시하라 → 타이틀 최고 기록 블록에 안내 문구, 무한 HUD에 툴팁 추가(커밋 `60d1d1e`)
  - 지적 3: 손상 JSON·상위 스키마·동률 시 재전송 방지 확인 → 단위 테스트 10건으로 확인
- **발생한 문제·남은 것**:
  - GitHub App 토큰에 `workflows` 권한이 없어 워크플로 파일 변경이 `git push`·Contents API 모두 `403`으로 거부됨 → 사용자 GitHub 웹 세션의 파일 업로드 UI로 `b010642` 커밋(저장소 소유자 권한). 같은 이유로 이후 워크플로 변경도 웹 경로가 필요
  - 원격 브라우저는 탭을 바꿔도 `document.visibilityState`가 `visible`로 남아 `visibilitychange`가 발생하지 않음 → 자동 일시정지·계속하기 오버레이·재개 90프레임 무적은 **미검증**. 대신 10초 백그라운드 동안 게임 시간이 +1초만 증가(벽시계라면 +10초)해 왜곡이 사라진 것은 확인
  - 불가능 최종 폭주(4단계 후 22초)와 모바일 실기기는 이번에 미검증
  - QA 중 일반 모드 패배 1건이 `clock_tower_records`에 추가됨(패배 · 기어 나이트 · 전투 12초). DB 스키마·기존 행은 변경하지 않음
  - 게임 루프가 rAF 프레임 기반이라 저FPS 기기에서는 같은 공격 창이 현실 시간으로 더 길어진다(기록은 동일). 성능 QA 항목으로 남긴다

---

## [2026-12-11] 저장소 이름 변경(BBS) 및 G1-01 설계 확정

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 게임 커밋 `fc32351`, 문서 커밋 `a7e4d88`, UI 표기 `Beta 3.11.1`
- **수정한 기능**: 게임 기능 변경 없음. 저장소 이름 변경에 따른 배포 경로(`base`)·링크 메타 태그 수정과 문서 갱신만 수행
- **변경한 파일**:
  - `vite.config.ts` — `base: '/BBS_chrono/'` → `'/BBS/'`
  - `index.html` — `og:url`, `og:image`, `twitter:image`를 `https://surerjw.github.io/BBS/…` 기준으로 수정
  - `docs/DEVELOPMENT_ROADMAP.md` — 저장소 정보·1-8 이름 변경 이력 추가, 버그 B-12~B-15 추가, G1-01 확정 내용·설계 요약 기재, G1-01~04 상태 정정(G1-02·03·04 `🔄` → `⬜`), 7·8장을 확정·구현 순서로 교체
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 사용자가 `surerjw/BBS_chrono` → `surerjw/BBS` 이름 변경을 승인·요청(“너가 바로 바꿔줘”). GitHub Pages 경로가 저장소 이름을 따르므로 `base`를 바꾸지 않으면 새 주소에서 스크립트·이미지가 404가 된다
- **저장소 이름 변경**: `gh repo rename`·`PATCH repos/surerjw/BBS_chrono` 모두 `403 Resource not accessible by integration`(GitHub App 토큰에 저장소 설정 변경 권한 없음) → 브라우저의 사용자 GitHub 세션(Settings → General → Rename)으로 `BBS` 변경. `gh repo view surerjw/BBS` → name `BBS`, `gh api repos/surerjw/BBS_chrono` → `surerjw/BBS`(옛 주소 리다이렉트), Pages `html_url` = `https://surerjw.github.io/BBS/`
- **로컬 반영**: `git remote set-url origin https://github.com/surerjw/BBS.git`, `git fetch`·`git pull --ff-only` → Already up to date, 작업 트리 깨끗함
- **테스트 결과**: 푸시 후 자동 배포와 라이브 확인 결과를 이 항목에 이어서 기록한다(아래 ‘배포 확인’)
- **배포 여부**: 아래 ‘배포 확인’ 참조
- **발생한 문제·남은 것**:
  - GitHub App 토큰으로는 저장소 설정(이름) 변경이 불가능해 브라우저 사용자 세션이 필요했다(권한 사실 기록)
  - 저장소 About의 Website 링크는 아직 `bbs-chrono.vercel.app`(Vercel). 이번 요청 범위가 아니어서 바꾸지 않았다
  - G1-02·G1-03·G1-04는 코드 확인 결과 G1 작업으로 추진한 부분이 없어 상태를 `⬜`로 정정했다(기존 동작은 G1 이전 구현)

### 배포 확인

- **푸시**: `a7e4d88..1f23adf` → `main`
- **자동 배포**: `Deploy to GitHub Pages` 러닝 [48662440362](https://github.com/surerjw/BBS/actions/runs/48662440362) **success** (2026-12-11 07:26:52~07:27:25 KST, build 단계 16초). Pages deployment id `8456013871`, sha `1f23adf`, environment `github-pages`
- **라이브 확인** (`https://surerjw.github.io/BBS/`, 2026-12-11 07:28 KST):
  - 응답 200. `index.html`이 `/BBS/assets/index-Dj8gqU62.js`·`/BBS/assets/index-DFZQcDo7.css`를 참조하고 둘 다 200, `favicon.svg`·`og-image.png`·`audio/title.mp3` 모두 200, `link[rel=icon]` = `https://surerjw.github.io/BBS/favicon.svg`
  - OG 메타: `og:url` = `https://surerjw.github.io/BBS/`, `og:image`·`twitter:image` = `https://surerjw.github.io/BBS/og-image.png?v=2`
  - 화면: 타이틀·`Beta 3.11.1`, 보스 변경(크로노·기어 나이트 카드 + 추가 보스 2슬롯), 난이도 5종·패턴 연습, 최근 전투 기록 8건(Supabase) 정상 표시
  - 기어 나이트 무한 진입: 인트로 문구·`사이클 1 · 1단계`·`생존 Ns`·`회피 중... Ns` 정상, 캔버스 렌더(보스·던진 기어·하트) 확인
  - 크로노 보통 진입: 1단계 탄막 → 반격 턴(`공격!`) → 공격 후 `2단계 패턴` 전환까지 정상
  - 런타임 오류: `error`·`unhandledrejection` 리스너 기준 0건(위 플레이 구간), 페이지가 띄운 자원 4건 모두 200
- **깨진 링크**: 옛 Pages 주소 `https://surerjw.github.io/BBS_chrono/`는 404(저장소 주소 `github.com/surerjw/BBS_chrono`는 301로 새 이름 리다이렉트). 이전에 공유한 링크·미리보기 카드는 새 주소로 바꿔야 한다
- **미확인**: 모바일 실기기(이 환경 불가), 실제 소리 재생(자동재생 정책), 옛 주소 리다이렉트 제공(Pages는 불가 — 필요하면 별도 저장소 필요)

---

## [2026-12-11] 1단계 현황 조사 및 개발 문서 신설

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 배포 커밋 `fc32351`("Make CLOCK TOWER link preview art and copy boss-agnostic"), UI 표기 `Beta 3.11.1`, OG 이미지 커밋 `df1e907`
- **수정한 기능**: 게임 기능 변경 없음. 개발·QA 관리 문서 신설만 수행(코드·DB 변경 없음)
- **변경한 파일**:
  - `docs/DEVELOPMENT_ROADMAP.md` (신규) — 목표 1·2·3 세부 작업 29개(G1-01~11, V2-01~10, N3-01~08), 선행 관계, 테스트 항목, 현재 상태, 진행 순서
  - `docs/CHANGELOG.md` (신규) — 이 문서
- **수정 이유**: 통합 개발·운영 지침 4항 "진행표 작성은 개발을 시작하기 전에 가장 먼저 해야 할 일" 및 11항 첫 번째 작업 지시(현황 조사 후 진행표·변경 기록 작성) 이행
- **테스트 결과**:
  - 코드·DB 변경이 없어 빌드 산출물 변화 없음. 이 환경에는 node/npm이 없어 `npm run build`·`typecheck`·`lint`를 로컬 실행하지 못했고, CI(Actions) 성공 기록(`fc32351`, 러닝 48572141855)으로 기준선 빌드를 확인했다.
  - 배포본 직접 확인: `https://surerjw.github.io/BBS_chrono/` 접속 정상, 타이틀 `Beta 3.11.1`, 최근 전투 기록 8건 로드, 보스 선택·무한모드 진입 정상
  - 실플레이 테스트(기어 나이트 무한모드, PC 키보드): 3회 시도 모두 45초/30초/24초에 사망(사이클 1). 사이클 2 이상 및 장시간 생존은 미검증
  - 조이스틱 표시를 "항상"으로 두고 포인터 입력으로 이동 반영 확인(플레이어 x 240→216). 실제 모바일 뷰포트·실기기 검증은 미수행
- **배포 여부**: 이번 커밋(docs 2개 파일)만 푸시 → GitHub Actions `Deploy to GitHub Pages` 자동 실행. 게임 산출물에는 영향 없음
- **발생한 문제(이번 단계에서 확인된 기존 결함)**:
  - B-01: 생존 시간이 벽시계(`Date.now`) 기준이라 프레임레이트·백그라운드 전환에 따라 기록이 왜곡됨. 실측 환경 31fps, 탭 백그라운드 13초 동안 생존 0→16초 · 공격 타이머 8→7초
  - B-02: 무한모드 생존 초가 일반 전투 시간과 같은 `전투 N초` 라벨로 같은 목록에 표시됨
  - B-03: 최고 기록 저장·표시 기능 없음
  - B-04: 무한모드에서 타이틀 복귀 시 난이도가 '보통'으로 초기화됨
  - B-05: 헤더 단계 표시가 전환 연출(0.9초) 동안 이전 단계로 남음
  - B-06: 생존 시간 표시(내림)와 패배 메시지(반올림) 불일치
  - B-07: `Difficulty` 타입에 `infinite` 미포함, `as Difficulty` 캐스팅으로 우회
  - B-08: 기록 insert RLS가 결과 값만 검사해 익명 임의 기록 삽입 가능
  - B-09: `boss_id` CHECK 제약이 2보스로 고정되어 Void 추가 시 마이그레이션 필요
  - B-10: 로컬 빌드/타입체크 불가 환경, CI는 `vite build`만 수행
  - B-11: 무한모드에 승리 개념 없음(크로노 무한모드와 규칙 불일치)
  - 참고: 위 조사 과정의 플레이 테스트로 `clock_tower_records`에 기어 나이트 패배 기록 4행(45초·30초·24초·30초)이 생성되었다. 데이터 보호 지침에 따라 삭제하지 않았다.

---

## 기준선 이력 (참고, 저장소 커밋 기준)

| 커밋 | 내용 |
| --- | --- |
| `60d1d1e` | 최고 기록 표기에 "게임 진행 프레임 기준(60fps 환산)" 안내, UI `Beta 3.12.0` (현재 배포 기준) |
| `b010642` | 배포 워크플로에 `npm run typecheck` 단계 추가 (GitHub 웹 커밋) |
| `59c0a43` | S1~S4 — 모드/난이도 분리, 게임 프레임 시간 계측·일시정지, 최고 기록 localStorage, 기록 저장 경로 분리 |
| `1f23adf` | 저장소 `BBS` 전환 반영(`base` `/BBS/`, OG URL)·로드맵 상태 정정 |
| `a7e4d88` | 1단계 현황 조사·로드맵·체인지로그 문서 신설 (게임 코드 변경 없음) |
| `fc32351` | CLOCK TOWER 링크 미리보기 아트·문구를 보스 비종속으로 정리 (현재 배포 기준) |
| `df1e907` | 링크 미리보기 아트, 시계 태엽 파비콘, OG 메타 태그 추가 |
| `edb5802` | 기어 나이트 탄환·회전자·검격 다듬기 |
| `128c9c7` | 기어 나이트 대검 가독성 개선 |
| `d3bc62a` | 짧은 화면에서 설정 버튼 유지 |
| `4e16dd6` | QA 폭주 훅 제거 |
| `f1f6655` | 크로노 폭주 경고 링 제거(화면 내 유지) |
| `2c1612e`, `3d544e7`, `984410b` | 보스 실루엣·크로노 망토·무기 다듬기 |
| `f65edc7` | 설정 모달, BGM, 크로노 연출, 보스 아트 갱신 |

---

## [2026-12-11] 보이드 보스 추가 (UI Beta 4.0.0)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 세 번째 보스 「공허의 지배자 보이드」 추가 — 중력·공간 조작 전투
- **버전**: `Beta 3.13.1` → **`Beta 4.0.0`** (신규 보스 = MAJOR, 2026-12-11 확정한 3자리 버전 규칙 적용)
- **변경한 파일**:
  - `src/game/voidBoss.ts` (신규) — 특이점 중력장(프레임당 변위, 최대 1.2px/f, 최소 거리 48px), 4패턴(특이점 붕괴·중력 반전·궤도 탄막·공간 압축), 1~4단계 구성, 22초 폭주 5구간, 1~12 무한 곡선표 + 13사이클 이후 조합 회전
  - `src/game/voidRender.ts` (신규) — 별·방사 격자 아레나, 강착 원반·렌즈 아크 코어, 중력장 등심선, 예고 링/갈매기, 안전 영역 마스크, 탄환 아트
  - `src/components/VoidBattle.tsx` (신규) — 일반·불가능·무한·연습 모드, 반격 창, 일시정지, 생존 기록
  - `src/components/BossPortrait.tsx`, `TitleScreen.tsx`, `PatchNotesModal.tsx` — 보이드 초상·카드·연습·패치노트·버전 표기
  - `src/App.tsx` — 보이드 화면 라우팅과 전용 BGM 전환
  - `src/game/sound.ts` — 보이드 효과음 9종(`voidPull`·`voidCollapseWarn`·`voidCollapseBlast`·`voidFlip`·`voidOrbit`·`voidCompress`·`voidPhase`·`voidCycle`·`voidRampage`)과 BGM 트랙
  - `public/audio/void.mp3` (신규, 89초)
  - `src/game/types.ts`, `src/game/modes.ts`, `src/lib/bestRecords.ts`, `src/lib/records.ts` — `BossId`에 `void`, 연습 패턴 타입, 기록 상한 36, `VOID_DB_ENABLED` 가드
  - `docs/DB_MIGRATION_PLAN.md`, `supabase/migrations/20261211090000_allow_void_boss_id.sql` (신규) — DB 제약 확장 계획서·실행 SQL(**승인 대기**)
- **수정 이유**: 로드맵 목표 2(Void 보스 모든 모드 완성) 1차 작업. 크로노(시간)·기어 나이트(기계)와 겹치지 않는 "전투 공간의 규칙을 바꾸는" 보스
- **설계 확정(GPT 협의)**: 중력은 입력 이동에 더하는 별도 변위로만 작용(속도 누적 없음) → 어떤 상황에서도 입력으로 이탈 가능. 압축은 수축 3.2초·유예 0.9초·확장 1.2초, 판정은 플레이어 중심점. 무한은 13사이클 이후 수치 상한 + 조합 회전. 폭주는 5구간으로 나눠 예고가 겹치지 않게 구성
- **테스트 결과**:
  - 로컬 `npm run typecheck`·`npx eslint src`(오류 0, 기존 `BossBattle.tsx` 경고 1건 유지)·`vite build` 통과
  - 헤드리스 엔진 테스트 93건 통과(중력 상한·통로 유지·궤도 발사·압축 유예·무한 표·폭주 시간표·2000프레임 안정성)
  - 라이브 `https://surerjw.github.io/BBS/` Beta 4.0.0: 보통 1판(1→2단계 전환·중력 작동·로컬 기록 생성), 무한 1판(CYCLE 1 배너·HUD·최고 기록 저장), 연습(공간 압축) 렌더 확인, DB `void` 행 0건(가드)
  - 미검증: 4단계·불가능 폭주 실플레이, 2사이클 이상 무한, 모바일 실기기, 실기기 사운드
- **배포 여부**: 완료 — GitHub Actions Typecheck → Build → Pages Deploy success, 라이브 버전 `Beta 4.0.0`
- **DB**: 스키마·데이터 변경 없음. `clock_tower_records` 134건 유지. Void 기록은 승인 전까지 로컬 저장만(`VOID_DB_ENABLED=false`), 계획서 승인 후 마이그레이션·전환

## [2026-12-11] 목표 3 준비 — 닉네임 규칙·인증 준비 모듈·DB 계획서 (버전 표기 유지)

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **수정한 기능**: 목표 3(닉네임 설정 및 로그인)의 1차 준비 — 인증 설계 확정, 승인용 DB 계획서, DB 비의존 닉네임 규칙·검증, 설정 창의 닉네임 미리보기
- **버전**: **이 커밋에서는 변경 없음(`Beta 4.0.0` 유지)** — 같은 시각에 궤도 탄막 코어 이동 수정 배치가 진행 중이어서 버전 표기·패치노트는 그 배치에 맡겼다. 바로 다음 커밋 `aa9ee10`(궤도 코어 1프레임 1회 이동)이 `Beta 4.0.1`로 표기했다. 이번 커밋은 게임 규칙·콘텐츠·기존 흐름을 바꾸지 않는다
- **변경한 파일**:
  - `src/lib/nickname.ts` (신규) — 2~16자, 한글·영문·숫자만, 앞뒤 공백 제거, NFKC 정규화, 대소문자 무시 비교키, 금칙어(서버 `is_reserved_nickname`과 같은 목록), 오류 문구
  - `src/lib/auth.ts` (신규) — 익명 로그인·프로필·닉네임 저장·최고 기록 동기화 준비 모듈. `AUTH_ENABLED=false`, `BEST_SYNC_ENABLED=false`라 **현재 네트워크 호출 0건**
  - `src/components/NicknamePreviewModal.tsx` (신규) — 닉네임 입력·실시간 검증·정규화 결과 미리보기. 서버 저장 없이 이 브라우저에만 임시 저장
  - `src/components/SettingsModal.tsx` — 「계정」 항목과 닉네임 미리보기 진입 버튼 추가
  - `tests/nickname.test.ts` (신규), `package.json`, `.gitignore` — `npm run test:nickname` 단위 테스트(esbuild 번들 + node 실행, `.tmp-test` 무시)
  - `docs/DB_MIGRATION_PLAN_AUTH.md` (신규) — 목표 3 승인용 DB 계획서(개정 4판). GPT 검토 1~3차 P0 14건 반영
  - `docs/DEVELOPMENT_ROADMAP.md` — 4-1 기록, N3-01~03 상태, 코드 구조, 다음 착수 작업
- **수정 이유**: 목표 3의 인증 방식을 먼저 확정하고, DB 승인 전에 안전하게 준비할 수 있는 클라이언트 부분(규칙·검증·UI)을 먼저 갖추기 위해. 실제 DB 스키마·데이터는 승인 전이라 **한 건도 변경하지 않았다**
- **설계 확정(GPT 협의, 스레드 “인증 연동 설계 확정”)**:
  - Supabase 익명 로그인(`signInAnonymously`) + `profiles` 테이블. 게임은 로그인 없이 바로 시작하고, 닉네임은 인증이 아니라 프로필 정보
  - 익명 세션은 브라우저에 묶이므로 PC·휴대폰은 서로 다른 계정 → 기기 간 공유는 이메일 계정 연결(후속 N3-04), 자동 병합은 N3-05
  - 닉네임: 2~16자·한글/영문/숫자, 대소문자 무시(`lower(normalize(NFKC))` UNIQUE), 금칙어는 서버 CHECK로도 검증
  - 기존 134건은 `user_id NULL` 레거시로 보존하고 “공용”으로 표시. 개인 기록은 본인만 조회
  - 로컬 최고 기록은 기존 `syncId`·`synced` 구조 그대로 업로드, 서버 비교는 로컬 `isBetter()`와 같은 순서(생존=길수록, 클리어타임=짧을수록, 동률은 cycle→stage / hpLeft)
- **DB 계획서 요약**(`docs/DB_MIGRATION_PLAN_AUTH.md`, 승인 대기): 3단계 승인(대시보드 익명 로그인 / A단계 구조·정책 / B단계 open INSERT 제거), `profiles`·`clock_tower_best_records`·`clock_tower_best_sync_receipts`·`public_profiles` 뷰, `submit_best_record()` RPC(advisory lock·sync_id 멱등·입력 검증), RESTRICTIVE INSERT 보호 정책, 134행 지문 백업·잠금 기반 롤백·리허설·검증 7항목
- **테스트 결과**:
  - `npm run typecheck` 통과, `npx eslint src` 오류 0(기존 `BossBattle.tsx` 경고 1건 유지), `npm run build` 통과
  - `npm run test:nickname` **76건 통과** — 길이 경계(1·2·16·17자), 공백·특수문자·이모지 거부, 전각/호환 문자 NFKC, 자모 합성, 대소문자 무시 키, 금칙어 완전 일치(`피클맛`은 허용), 빈 값·입력 중 안내
  - 미검증: 설정 창 닉네임 미리보기의 모바일 화면 배치, 익명 로그인·서버 저장·최고 기록 동기화(기능이 꺼져 있어 실제 동작 없음)
- **배포 여부**: 완료 — GitHub Actions `48680330451`(커밋 `8d9f81c`) Typecheck → Build → Pages Deploy success
  - 라이브 `https://surerjw.github.io/BBS/`에서 확인: 설정 → 「계정」 항목 표시, 닉네임 미리보기 열기, `크로노기사`(형식 통과·미리보기·길이 5자), `피클`(금칙어 거부·버튼 비활성), `시간지기` 임시 저장 후 **새로고침해도 유지**
  - 타이틀 화면·최근 전투 기록 8건·보이드/무한 최고 기록 표시 정상(기존 흐름 유지 확인). 전투 1판 실플레이는 이번 배포에서 하지 않음
- **DB**: **스키마·데이터 변경 0건.** `clock_tower_records` 134건 유지, `user_id` 컬럼 없음, `VOID_DB_ENABLED=false` 유지, 익명 로그인 미활성. 계획서 승인 전에는 어떤 SQL도 실행하지 않는다
- **발생한 문제·남은 것**: 같은 날 실플레이에서 “Void 궤도 탄막 중심점이 벽에 튕기며 이동하는 속도가 비정상적으로 빠르다”는 피드백이 있어 다음 작업 후보로 로드맵 7장에 기록했다(이번 커밋에서 수정하지 않음)



## [2026-12-11] Pickle 미완료 업무 통합 문서 추가

- `docs/PICKLE_MASTER_TASKS.md`를 신설해 현재까지 확정된 Pickle의 미완료 개발·QA·업적·Chrono 사이클·인증 준비·DB 백업/승인 경계를 한곳에 정리했다.
- `docs/GPT_TO_PICKLE.md`에 `CMD-20261211-009`를 추가해 통합 목록 확인 및 외부 JSON 백업 파일 업로드 후 실제 재읽기/무결성 검증을 요청했다.
- 기존 CMD 상태와 DB 승인 상태는 변경하지 않았다. 외부 JSON 파일은 아직 수령·검증되지 않은 것으로 기록한다.
- 문서 전용 변경이며 앱 코드·버전·DB·기능 플래그·배포 산출물 변경은 없다.


## [2026-12-11] Chrono·Gear Knight 전투 연출 개선 업무 추가

- Chrono 탄환 일러스트, Gear Knight 기본 검격의 칼 베기 연출, 강화 검격(2연)의 1차 칼 베기·2차 톱니 추격 연출을 Pickle 업무에 추가했다.
- 충돌 판정·hitbox·공격 타이밍·범위·피해량은 변경하지 않는 시각 연출 전용 작업으로 명시했다.
- `CMD-20261211-010`을 업무 전달함에 등록했다. 코드 변경·빌드·실플레이·배포는 수행하지 않았다.


## [2026-12-11] Gear Knight 검격 연출 요구사항 명확화

- 사용자 재확인에 따라 `CMD-20261211-010`의 검격 연출을 구체화했다. 칼 오브젝트를 새로 만드는 것이 아니라 칼로 베어내는 동작이 보이는 참격 궤적/잔상 연출이 필요하다.
- 강화 검격 2연의 두 번째 공격에서 뒤따르는 톱니는 눕힌 자세가 아닌 세운 자세로 표현해야 한다.
- 충돌 판정·hitbox·공격 시간표·공격 범위·톱니 위치/속도·피해량은 그대로 유지한다. 문서 전용 변경이며 앱 코드·버전·DB·배포 변경은 없다.


## [2026-12-11] 3종 보스 전투 타이머 수명주기 QA 추가

- Chrono·Gear Knight·Void의 전환 중 탭 비활성화 및 타이틀 이탈 시 예약 타이머/콜백이 남을 수 있는지 정적 검토했다.
- pauseIfPlaying의 transition 누락과 전환/반격/돌파 알림 setTimeout cleanup 여부를 재현 검증 대상으로 정리했다.
- docs/BATTLE_TIMER_LIFECYCLE_QA.md와 CMD-20261211-011(P1)을 추가하고 통합 업무 목록 및 로드맵에 반영했다.
- 정적 위험 가설이며 확정 버그가 아니다. 앱 코드·버전·DB·기능 플래그·배포 변경은 없다.


## [2026-12-11] Gear Knight 완료 게이트 및 Void 작업 순서 확정

- 사용자 요청에 따라 개발 우선순위를 **Gear Knight 충분한 완성 → 완료 판정 → Void 본격 수정/QA** 순서로 명확히 했다.
- 변경한 문서: docs/GEAR_KNIGHT_ENDLESS_QA_MATRIX.md 14장, docs/PICKLE_MASTER_TASKS.md 13장, docs/DEVELOPMENT_ROADMAP.md 1-12.
- 완료 게이트에는 일반·불가능·최종 폭주, 무한 사이클 2~12 및 13+ 상한, 후반 투사체 누적·검격 중첩, 충돌 경계·회전기어 통로, 전환 타이머, PC/모바일 실기기, CMD-010 시각 연출 불변 검증, 수정 후 회귀·배포 확인을 포함했다.
- 기존 Void 업무 지시와 QA 매트릭스는 삭제·취소하지 않고 Gear Knight 완료까지 대기시킨다.
- 테스트/배포: 문서만 수정. 앱 코드·버전·DB·기능 플래그·배포 변경 없음. 실제 플레이 및 실기기 QA 미수행.
- 상태: 완료 게이트 문서화 / Pickle 실증 검증 대기.


## [2026-12-11] Gear Knight chain 탄환 수명·누적 QA 보강

- CMD-006에 후반 chain 탄환의 수명, 150프레임 재시작, 공격 창 내부 복수 묶음 잔류 측정 항목을 추가했다.
- 후반 chain 한 묶음은 최대 35발이며 일반 투척 SOFT_CAP=16 경로를 우회한다. 실제 동시 잔류량과 회피 가능성은 런타임 검증 전까지 미확정으로 둔다.
- 단계 전환 시 `createGearKnightState()`로 초기화되는 점을 확인해 단계 내부 누적과 단계 간 잔류를 구분했다.
- 변경 범위: 문서만. 게임 코드·밸런스·버전·DB·배포 변경 없음. CMD-006 상태 유지.


## [2026-12-11] Gear Knight chain 재시작·잔류 계측 보강

- CMD-006에 후반 chain의 실제 설정과 검증 방법을 추가했다: 기어 5개 × 7발 = 최대 35발/묶음, 630프레임 공격 창, 150프레임 재시작 검사.
- 조건 충족 시 최초 포함 최대 5묶음·175발 생성 가능성은 정적 상한 추정이며, 실제 동시 잔류량은 아니다. gearDifficulty, chain 시작 tick, thrown 최대 길이, 화면 내/밖 잔류량을 실측한다.
- 비활성 chainGear 배열 잔류도 별도 계측 대상으로 추가했다. 성능 결함으로 단정하지 않으며 실제 측정 후 개선 여부를 결정한다.
- 문서 변경만 수행. 앱 코드·버전·DB·기능 플래그·배포 변경 없음. 실제 플레이/실기기 QA 미수행.


## [2026-12-11] Gear Knight 12사이클 무피격 완주 검증 기준 추가

- Gear Knight 무한모드에서 사이클 1-1부터 12-4 종료 후 13-1 진입까지 HP 손실 0인 완주 가능성을 CMD-006 및 완료 게이트에 추가했다.
- 성공 증거와 실패 시 강제 피격/경로 선택 실패를 구분하는 기록 항목을 명시했다. 실패 횟수만으로 불가능 판정하지 않는다.
- 문서 변경만 수행. 코드·버전·DB·배포 변경 없음. 실제 플레이 검증은 미수행.



## [2026-12-11] Gear Knight chain 생성량 추정 및 전환 수명주기 정정

- 기존 175발 정적 추정은 600프레임 재시작 묶음의 발사 대기 시간을 고려하지 않아 147발(4개 완전 묶음×35발 + 마지막 부분 묶음 7발)로 정정했다. 실행 로그로 확인된 값이 아닌 정적 상한 추정으로 명시했다.
- 단계 전환 시 createGearKnightState() 호출로 이전 공격 구조물이 초기화되는 점을 확인했다.
- 전환 중 requestExit() 분기와 미보관 timeout 수명주기를 CMD-003/CMD-011의 QA 항목에 구체화했다.
- 문서만 변경. 게임 코드·버전·DB·배포 변경 및 실제 플레이 검증 없음.



## [2026-12-11] Gear Knight 후반 복합 패턴 QA 범위 보강

- 사이클 10~12의 2·3단계 throw+slash+chain 조합과 최대 12개 검격 일정 가능성을 정적으로 확인했다.
- rotor+slash는 fairSequence()에서 차단되지만 chain+slash+throw는 허용됨을 확인하고, 해당 조합의 예고·회피 공간·모바일 조작 검증을 CMD-006에 추가했다.
- 문서만 변경. 코드·앱 버전·DB·배포 변경 및 실제 플레이 검증 없음.



## [2026-12-11] Gear Knight 강화 검격 재시작 시간 기준 문제 발견

- 강화 검격 2차 묶음이 전역 segmentTick 기준으로 시작되고 재시작 시 플래그만 초기화되어, 150f 이후 재시작에서 두 묶음이 같은 프레임에 생성될 수 있는 정적 문제를 확인했다.
- 사이클 10~12 공격 창 누적 생성량 36개 객체 가능성(조건부 정적 추정)을 기록하고 CMD-006에 재현·수정·회귀 테스트를 추가했다.
- 문서만 변경. 게임 코드·버전·DB·배포 변경 및 실제 플레이 검증 없음.

 
## [2026-12-11] Void 무한모드 수치 곡선 정적 검토 및 작업 순서 변경

- 수정 날짜: 2026-12-11 (KST)
- 변경 내용: 사용자의 명시적 결정에 따라 Gear Knight의 미완료 실플레이 QA는 보존하고 Void 정적 검토를 선행한다.
- 정적 발견: 무한모드 흡인 강도는 불가능 기본값과 곱한 뒤 1.2 상한에 걸려 1사이클부터 포화된다. 공간 압축 깊이도 불가능 기본값과 무한모드 표 값을 더해 0.6 상한에 걸려 처음부터 포화되는 계산이다.
- 변경 파일: `docs/GPT_TO_PICKLE.md`, `docs/VOID_QA_MATRIX.md`, `docs/PICKLE_MASTER_TASKS.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`.
- Pickle 후속 업무: CMD-20261211-012. 설계 의도 확인, 실제 적용값 계측, 수치 공식 제안, 사용자 확인, 수정 후 회귀·실플레이 검증.
- 테스트 결과: GitHub 소스 정적 분석과 수치 계산만 수행. typecheck/test/build/실플레이/배포 미수행.
- 배포 여부: 문서 전용 변경. 앱 코드·버전·DB·기능 플래그 변경 없음.

 
## [2026-12-11] Void DB 백업 CSV 독립 대조 검증

- 사용자 업로드 `clock_tower_records_rows.csv` 139행을 직접 읽어 컬럼·필수값·중복·기본 데이터 범위를 검사했다.
- Supabase 내부 스냅숏 139행과 canonical MD5 `16595083dafdbd4408a11c40024a73d3`가 정확히 일치해 전체 필드 데이터 일치를 확인했다.
- 현재 원본 146행 중 스냅숏 139행 누락/변경 없음, 스냅숏 이후 신규 기록 7행 확인 및 보존.
- 변경 파일: `docs/DB_MIGRATION_PLAN.md`, `docs/GPT_TO_PICKLE.md`, `docs/PICKLE_MASTER_TASKS.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md`.
- DB는 read-only 조회만 수행. DB 변경·COMMIT·RLS/권한·기능 플래그 변경 없음. 앱 버전/배포 변경 없음.

 
## [2026-12-11] Void 무한모드 전체 탄환 상한 정적 검토

- `voidCycleRow()` 주석에 명시된 90발 상한이 `pushBullet()`/ `stepBullets()`에 구현되어 있지 않은 점을 확인했다.
- 사이클 12 4단계에서 궤도탄만 104발이 겹칠 수 있다는 조건부 정적 추정을 계산했다. 실제 런타임 최대치가 아니며 Pickle 계측 대기다.
- CMD-20261211-012와 `docs/VOID_QA_MATRIX.md` 14장에 실측·성능·안전한 제거 정책 확인을 추가했다.
- 문서 전용 변경. 게임 코드·버전·DB·배포 변경 없음.

 
#### 계산 정정 — 무한 12사이클 4단계 궤도 파동 간격 (2026-12-11)
- 앞서 기록한 162f는 `mods.cadenceScale=0.85`만 반영해 `voidBase('impossible').cadenceScale=0.84`를 누락한 계산이었다.
- 실제 `cadenceMul()`은 기본 0.84 × 사이클 배율 0.85 = 0.714이고, 궤도 재발동 간격은 round(190×0.714)=136f다.
- 생성 시점은 조건부로 0/136/272/408/544f다. life 520f이므로 408f 시점에는 네 묶음이 모두 살아 있어 4×26=104발이 겹친다. 544f에는 0f 묶음이 만료되어 136/272/408/544f의 네 묶음이 남아 다시 104발이 될 수 있다.
- 따라서 **104발 조건부 정적 하한 추정은 유지**하되, 기존 162f 및 0/162/324/486f 시점 표기는 잘못된 계산으로 정정한다. 런타임 실측은 여전히 Pickle 담당이다.

 
#### 추가 최악 조건 — 불가능 최종 폭주 궤도 폭풍
- 폭주 2구간은 360f이며 `patterns=['orbit']`, `mods.bulletBonus=10`, `mods.cadenceScale=0.6`이다.
- 불가능 기본 bulletBonus 10을 더하면 한 파동 생성 요청은 12+20=32발이며 `startOrbitWave()`의 단일 파동 cap 28로 28발 생성된다.
- 실제 재발동 간격은 기본 cadence 0.84 × 폭주 mods 0.6을 반영해 round(190×0.504)=96f다. 360f 구간 안에서 0/96/192/288f에 네 파동이 생길 수 있고, 탄환 life 520f이므로 구간 종료 전 네 묶음이 모두 살아 있어 4×28=112발이 겹칠 수 있다.
- 따라서 90발 주석 상한을 넘는 조건부 정적 사례는 endless 12사이클 4단계의 궤도탄 104발뿐 아니라 impossible 폭주 2구간의 궤도탄 112발도 있다. 둘 다 실제 관측값은 아니며 Pickle 실측 대상이다.

 
## [2026-12-11] Void 특이점 붕괴 안전 통로 각도 불일치 발견

- 탄환 제외 반각 ±15°와 파란 예고 표시 ±16°가 달라, easy 18발/hard 24발의 15° 경계 탄환이 표시된 안전 통로 안에 생성될 수 있는 정적 문제를 확인했다.
- CMD-20261211-013 및 `docs/VOID_QA_MATRIX.md` 15장에 Pickle 재현·수정·회귀 항목을 추가했다.
- 문서 전용 변경. 게임 코드·버전·DB·배포 변경 없음.


## [2026-12-11] Void DB boss_id 제약 확장 적용

- 사용자 승인 후 Supabase migration `allow_void_boss_records_preserve_live_rows` 적용.
- 기존 백업 139행과 스냅숏 이후 추가된 운영 기록 7행을 모두 보존한 채 CHECK 제약에 `void`를 추가했다.
- 적용 후 read-only 검증: 운영 146행(chrono 82 / gearknight 64 / void 0), 백업 누락 0, 값 변경 0, 제약 `convalidated=true`.
- Void 기록 INSERT 및 `VOID_DB_ENABLED=true` 전환·앱 배포는 아직 하지 않았다. 앱 기능 플래그는 false 유지.


## [2026-12-11] Void DB 저장 기능 활성화

- `VOID_DB_ENABLED`를 true로 전환해 Void 일반/불가능 승리 및 비연습 패배 기록의 DB 저장 호출을 활성화했다.
- GitHub Actions run 368에서 Typecheck, Build, GitHub Pages Deploy 모두 성공.
- 연습 모드 미저장 및 무한모드 로컬 기록 정책은 유지했다.
- 운영 DB에 QA용 임의 행을 넣지 않았으며, 실플레이 기반 저장 검증은 Pickle의 CMD-20261211-014로 남겼다.


## [2026-12-11] Void Beta 4.2.3 후보 C 검수 및 폭주 3구간 후속 결정

- Beta 4.2.3 후보 C 구현·검증·배포 보고 확인: 게임 커밋 `e1bd8e6`, Actions run `48755060530` 성공, 라이브 타이틀·패치노트 확인.
- 보고된 검증: 전체 996건 테스트 통과(Void 423건), typecheck/build 성공, eslint 오류 0(기존 경고 1). 연습 모드 라이브 캔버스 계측에서 확장 72f·휴지 36f 확인.
- 미검증: 무한 9~12사이클 실플레이 체감, 실제 모바일, 콘솔 로그.
- 다음 작업 결정: 폭주 3구간 duration을 360f→384f로 늘리는 A안 채택. 총 폭주 길이는 1,320f(22초)→1,344f(22.4초). 수축 192f + 유지 120f + 확장 72f를 구간 안에서 완결해 구간 경계의 48px `halfW` 점프를 제거한다.
- 이 결정은 구현 지시이며 아직 코드 변경·버전 증가·배포가 아니다. 구현 후 폭주 5구간 타임라인, 경계별 `halfW` 변화 ≤2.5px, Void 회귀·typecheck·eslint·build·Actions 및 라이브 확인이 필요하다.
- DB·인증·저장 구조 변경 없음. F-4 압축 예고는 별도 이슈로 유지.

## [2026-12-11] Void Beta 4.2.4 검수 및 F-4 후속 결정

- Beta 4.2.4 보고 기준: 커밋 d6999bf, Actions run 48757038519 성공, 라이브 Beta 4.2.4 확인.
- 보고된 검증: 전체 1,026건 통과(Void 453), typecheck/build 성공, eslint 오류 0(기존 경고 1). 헤드리스 및 렌더 프록시 실측에서 폭주 3구간 확장 완결·경계 점프 0px 확인.
- 라이브 실플레이 폭주 구간 캡처, 실플레이 체감, 모바일 시인성, 콘솔 오류는 미검증.
- 다음 작업 결정: F-4 압축 예고 30f 추가. 폭주 3구간은 384f에서 **414f**로 조정(예고 30 + 수축 192 + 유지 120 + 확장 72), 총 폭주 1,344f(22.4초)에서 **1,374f(22.9초)**로 변경한다.
- 예고 중 안전 영역은 줄어들지 않고, 예고 종료 후 수축을 시작해야 한다. 압축 깊이·판정·피해·탄환 및 다른 구간 구성은 불변. 420f로 되돌리지 않는다.
- 폭주 HUD 카운트다운은 예고 포함 총시간인지 공격시간인지 의미를 분리해 표시하도록 검토한다.
- 이 항목은 구현 지시이며 아직 코드 변경·버전 증가·배포가 아니다. 세부 QA는 VOID_QA_MATRIX.md 26장.


## [2026-12-11] Void Beta 4.2.5 검수 및 다음 작업 결정

- Beta 4.2.5 구현·검증·배포 보고 검수 통과. 예고 30f와 폭주 3구간 414f(폭주 총 1,374f/22.9초), 라이브 연습 모드 예고 화면을 확인했다. 폭주 3구간 실플레이는 미검증으로 유지한다.
- 재발동 주기 **A안 확정: 450f(7.5초)**. 예고 30 + 수축 192 + 유지 120 + 확장 72 + 휴지 36 = 450f. 휴지를 6f로 줄여 420f를 유지하는 B안은 채택하지 않는다. 압축 빈도 약 6.7% 감소는 의도된 완화이며 쉬움 525f는 불변.
- 다음 작업은 게임 코드와 분리된 **자동 회피·계측 하네스**. 불가능 4단계와 폭주 전체를 우선 검증하고, 실제 엔진/전투 루프·플레이어 이동·탄환 충돌 반경을 반영한다. 결과는 시뮬레이션 근거로만 표기한다.


## [2026-12-11] Void 자동 회피 하네스 실측 및 폭주 붕괴 결함 발견

- 도구 커밋 f3b0641 기준 하네스 구축·실측 보고 검수. 게임 코드·프로덕션 번들·DB 변경 없음. 전체 1,104건 테스트, typecheck/build 성공.
- 불가능 4단계+폭주 3,654f 시드 1~6: 6/6 완주, 총 피격 7회(폭주 중 0회), 완전 무피격 1/6. 8,802프레임에서 0px 여유 프레임 및 압축 강제 이탈 0건. 결과는 헤드리스 시뮬레이션으로 한정한다.
- 폭주 1·4·5구간에서 붕괴 재발동 간격(97~106f)이 차지(120f)보다 짧아 collapseBlast가 0회인 결함 발견. 5구간은 공격이 발생하지 않는다.
- 다음 수정 방향은 붕괴 재발동 간격 하한(A안)으로 결정. 차지 120f는 유지하고 쿨다운을 최소 121f 이상으로 보정하되, 프레임 순서 off-by-one을 회귀 테스트로 확인한다. 폭주 1·4·5구간 발동 횟수와 하네스 피격·완주율을 재측정한다. 다른 패턴·mods·차지 시간은 변경하지 않는다.


## [2026-12-11] Void Beta 4.2.6 검수 및 무한 9~12사이클 계측 승인

- 폭주 1·4·5구간의 특이점 붕괴가 각 1회씩 실제 엔진에서 발동하고, 차지 120f 및 재발동 하한 121f가 유지된 구현·검증 보고를 확인했다.
- 불가능 1~4단계의 charge/blast 타이밍은 Beta 4.2.5와 프레임 단위로 동일했다. 하네스 시드 1~6에서 6/6 완주, 총 피격 7회(전부 1~4단계), 폭주 피격 0회가 유지됐다.
- 회귀 1,147건, typecheck, eslint 오류 0, build 및 두 GitHub Actions 배포 성공을 보고받았다. 라이브 Beta 4.2.6 타이틀·패치노트·배포 번들 확인.
- 폭주 실제 브라우저 실플레이, 모바일 실기기 시인성·발열, 22.9초 체감, 콘솔 오류 0건은 미검증. 하네스 결과는 시뮬레이션 근거로만 취급한다.
- 다음 작업은 **Void 무한 9~12사이클 압박 계측**으로 확정. 9~12사이클 × 1~4단계 × 시드 1~6, 동일 시드 1·6·12사이클 비교, 13·14사이클의 12행 상한 재사용/패턴 회전을 확인한다.
- 종류별 최대 동시 탄환·패턴 발동 횟수·실제 pullMax/compress depth·피격·최소 여유·0px 여유·압축 강제 이탈을 기록한다. 분석 샘플 간격과 `analyzeEvery`도 보고한다.
- 도구·리포트·테스트·문서만 변경하고 게임 코드·난이도 수치·DB·인증·저장 구조는 변경하지 않는다. 난이도 판정은 계측 후 별도 분석하며, 수정 구현은 별도 협의한다.


## [2026-12-11] Void Endless 9~12사이클 계측 완료

- Beta 4.2.6(`e5a061e`) 기준, 하네스/테스트/리포트/문서만 추가한 계측 커밋 `b76244a`; 게임 `src/`, DB, 인증, 저장 구조, 버전은 변경하지 않았다.
- 192케이스·105,408f 분석. 12사이클 4단계 최대 동시 탄환 143(궤도104+붕괴 파동28+파편12). 9~12사이클의 4단계 최대 탄환은 143/141/144/143으로 평탄.
- 4단계 24판 총 피격은 1/6/12사이클 3/9/5회, 9/10/11/12사이클 10/10/6/5회. 상승은 1→6에 집중되고 9→12는 평탄한 시뮬레이션 결과.
- 흡인 1.20 상한, 압축 0.60 포화 시점을 확인. 13·14사이클은 12행 파라미터 7항목 재사용, 회전 조합은 일부 변경.
- 105,408f에서 0px 여유 및 압축 강제 이탈 0건. 같은 프레임 생성탄 피격 13/31건(42%)을 공정성 관찰사항으로 기록.
- 난이도 수치 변경은 보류. 향후 별도 실험은 1~6 완화보다 9~12 강화 방향을 우선 검토한다. 실제 브라우저·모바일 체감 및 공격 창 연결 플레이는 미검증.
- 다음 작업: Gear Knight Endless 2~4사이클 QA(우선 코드 변경 없는 계측 및 라이브 1~2사이클 실플레이).
