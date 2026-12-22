# CMD-20261222-008 최종 증거 정리 — 후보 B 우선 플레이 선정·기술 QA 종료 게이트 (2026-12-22)

- 상태: **APPROVAL_PENDING** — 코드 변경 0, 게시·푸시·머지·배포·Preview 게시·운영 DB 접근 0. CMD-008은 기존 증거 정리와 없는 항목의 1회 확인만 수행한다.
- 대상: 후보 B `/workspace/BBS_candidate_b` `tmp/candidate-b-mirror-620-stability-20261222` (후보 C는 보조 기록).
- 원격 기준 정정 확인: 로컬 `git fetch origin`(read-only) 결과 `origin/main = f7ac9b6`. `12c99e0..origin/main` 변경은 `docs/GPT_TO_PICKLE.md` 1개(+85줄: `d721b94` CMD-006, `96f87c3` CMD-007, `f7ac9b6` CMD-008)뿐이며 **게임 코드 변경 0줄**. 기존 구현 검증은 그대로 유효하고 문서 이력은 보존한다.

## 1. 빌드 식별(최종 커밋·dist 해시)

### 후보 B (우선 플레이 후보)
- 브랜치 `tmp/candidate-b-mirror-620-stability-20261222` · 기준 `mirror-rework b2c2032`
- **출시 후보 코드 커밋: `6afafcf`** (`f49f856` 페이싱 → `c139a30` P0-A → `c8267b8` P0-B → `0ae088b` P1-A → `f2a9440` P1-B → `6afafcf` 경계①). 이후 커밋은 QA 스크립트·문서뿐(게임 코드 0줄, 문서 후속 HEAD).
- 최종 빌드(`npm run build`, 코드 커밋 `6afafcf` 상태):
  - `dist/assets/index-BAd_TVRJ.js` 497,497 bytes (497.50kB, gzip 145.59kB) — sha256 `9840929111835f3effca5d1a926908c9c5d78a412077f385ba341bc5ee432a61`
  - `dist/assets/index-DUogHkic.css` 37,406 bytes (37.41kB, gzip 6.79kB) — sha256 `136a91c8d59efac94cc096f0b7a3cf7ff1e047aa9c3c953b200ea3ffc05f0ee6`
  - `dist/index.html` 1.75kB — sha256 `18ca9adccff4e5cffad67d2b22f155a1dbf227ae468ecb802f55ee9e8391a13d`
- 번들 Glitch 검사: `dist/assets/*.js`에서 `glitch` 0건·`글리치` 0건, `dist/index.html` 0건. `src/game/glitch*`·`src/components/GlitchBattle.tsx` 없음(개념 문서만 기준선부터 존재, 번들 비포함).
- 빌드 비밀·훅 검사: `service_role`·`VITE_SUPABASE`·`supabase.co`·JWT 문자열 0건. dist 런타임 훅은 `__mirrorBattle`(읽기 전용 read)·`__clockTowerAudio`(SFX 재생)만 존재하고 `__glitchBattle` 없음 — 기존 `docs/QA_HOOK_RELEASE_AUDIT_20261222.md`의 읽기 전용 허용 정책과 일치(상태 변이 API 없음, 결과·HP·clock·기록 변경 경로 0).

### 후보 C (별도 승인 대기, 보조 기록)
- 브랜치 `tmp/candidate-c-mirror-620-stability-glitch-20261222` · 기준 `e14d1b4` + `29839b7`(경계① 전 5보스) + QA·문서. **출시 후보 코드 커밋 `29839b7`**, 이후 문서 후속 HEAD.
- 최종 빌드(코드 커밋 `29839b7` 상태): `dist/assets/index-BJzMsIzl.js` 525,629 bytes — sha256 `53a06212b38de553022dafcd6a5bbdef4ae4e88fed62d0873319d69c6cbaaa2f`; `dist/assets/index-D7I7bqtM.css` 37,961 bytes — sha256 `eee9e1d472c16efe0462a3e2f4c0ae2ef3090e31aeda1aae1dd2c8e01c2e5b13`; `dist/index.html` — sha256 `1c62a6554e2fd1b6e190449a30d5d34cdd4ab32250848f0c0e3cea2de49ae87d`. Glitch 포함(보호 Preview 후보), `GLITCH_DB_ENABLED=false`(`src/lib/records.ts:29`, `:49`).
- C의 실제 BGM·카드/지원 난이도/DB0 스모크는 C 게시 승인을 받는 경우에만 수행한다(이번에는 미실시).

## 2. 후보 B 최종 빌드 확인 결과

| 항목 | 결과 | 증거 |
|---|---|---|
| Mirror 실제 전투·반격·승패·기록·모드 (`scripts/mirrorBattleQa.mjs`, B 최종 dist) | **통과(exit 0)** — easy-mobile-victory `victory:true`·로컬 기록 `normal/victory/stage4/hpLeft5`; pause-landscape 일시정지·가로 게이트·복귀; normal-defeat-and-counter-miss 패배 기록 `normal/defeat/stage2`; rampage-playtest; endless-mobile HUD; impossible-record `impossible/defeat/stage1`; practice-pattern/entries; desktop-1280. 스크린숏 30장. `consoleErrors []`·`failedRequests []`·`dbWriteRequests []` | `docs/data/candidate-b-qa-20261222/result.json` |
| 4보스 로스터·Glitch 진입 불가(최종 dist 브라우저 확인) | 타이틀·보스 선택 DOM에 `글리치`/`Glitch` 텍스트 **false**, Glitch 버튼 **0**, 보스 버튼은 크로노·기어 나이트·보이드·미러 4개뿐. 미러 보통 진입 시 전투 화면·캔버스 1개 정상, 페이지 오류 0, DB 요청 0 | 본 문서 기록(최종 dist 18:25, `page.route('/rest/v1/**')` 차단·계수) |
| 60/120Hz 대표 페이싱(최종 빌드) | `audioRngIsolationQa`의 `on60` vs `on120`이 4보스(Chrono·Gear·Void·Mirror) 모두 420틱 동안 상태 궤적 해시·호출 수·finalTick 완전 동일(해시 1323319265 / 3543161317 / 4092471058 / 4076076695). `flickerLocalQa` 7씬 60/120Hz 같은 게임 스텝 구간·같은 프레임 수. `test:frame-pacer` 64/64 | `docs/data/audio-rng-isolation-20261222/result.json`, `docs/data/flicker-local-20261222/result.json` |
| 반격·입력 경계 | `chronoCounterConsumeQa` 20/20(Glitch 제외 4보스), `chronoCounterBoundaryQa` 5/5(held/repeat·재시작 타이머·전환 경계·타임아웃), `inputStuckQa` 31/31 | `docs/data/chrono-counter-20261222`, `chrono-counter-boundary-20261222`, `input-stuck-20261222` |
| 기록(로컬 저장·실패·복구) | `npm test` recordsIntegrity 89건 통과, mirrorBattleQa 로컬 기록 저장 확인. 기준선 품질 artifact `p11-records-20261222-mirror` 15/15·`p11-lifecycle-20261222-mirror` 38/38·`p1a-db-fail-20261222`·`p1a-db-delay-20261222` 그대로 유효(해당 UI·기록 코드는 후보 B에서 변경 없음). 운영 DB 요청 0 | B 저장소 `docs/data/p11-*`, `p1a-db-*` |
| PC/모바일 UI | 기준선 `docs/data/p12-mobile-20261222-mirror` — 기존 결과 파일의 `checks` 배열은 **423개 전부 `ok:true`(미실행·건너뜀·실패 0)**이며, 상위 `passed` 카운터만 421로 적힌 구 QA 스크립트 집계 특성이다(GPT 지적에 따라 로그로 명확히 표기, 전체 재실행 안 함). 320×568~390×844·DPR 1/2/3·가로 게이트, mirrorBattleQa desktop-1280·mobile 포함. P0-A/P1-A는 그리기·입력 정리만 변경 | `docs/data/p12-mobile-20261222-mirror/result.json` |
| 점멸 | `flickerLegacyBossQa` 35/35(100px 이상 in-phase), `flickerLocalQa` 42/42(진폭≥4gray·100px 미만 포함·≥2px 동기화·지속≥1초 반복 0), `invulnReadabilityQa` 10/10 | `docs/data/flicker-legacy-20261222`, `flicker-local-20261222`, `invuln-readability-20261222` |
| 정적·단위 | typecheck 0, eslint 0 errors(기존 warning 1), build 성공, `npm test` 20 스위트, framePacer 64/64 | `docs/CANDIDATE_B_MIRROR_620_STABILITY_20261222.md` |

## 3. 점멸 — 1초 미만 반복·위상차·비동기 다중 국소 영역 1회 대조

- 기존 `flickerLegacyBossQa` after 결과(후보 B, 60/90/120/144Hz): in-phase ≥100px 고정 반복 0·WCAG in-phase 0·in-phase 단발 버스트 0. `rawRepeated`(그룹 크기 무관 원시 반복)와 `wcag.anyPixelsOver3`는 이동 탄환·미리보기·발사 순간 흔들림을 포함한 참고값이며(예: chrono raw 3,535px·WCAG any 3,485px, gear raw 11,227px), 같은 위치 고정 반복으로 분리되지 않는다.
- `flickerLocalQa`(후보 B·C): 전역 maxAmp 50% 문턱 없이 진폭 ≥4gray 모든 픽셀의 방향 반전을 픽셀별로(위상 무관) 검출 → **위상차가 있는 국소 효과도 픽셀마다 독립 집계**, 동기화된 영역만 signature 그룹으로 묶음(**비동기 다중 국소 영역도 각각 별도 그룹**). 지속 ≥1초 사슬(≥3Hz) 기준: 7씬 60/120Hz에서 동기화 ≥2px 그룹 0·최대 그룹 1px(단일 픽셀 참고값 chrono 164/150, gear 1053/989, orbit 219/226, flip 37/36, compress 38/37, outside 1/1, collapse 15/15). WCAG 10% 국소 동기화 0.
- **1회 제한 대조(같은 캡처·60Hz 7씬)**: 0.5초 이내 전이 ≥4회(2왕복 이상)인 짧은 클러스터를 픽셀별로 집계 — 원시 픽셀 19,294(chrono)·34,224(gear)·43,318(orbit)·6,021(flip)·14,498(compress)·11,396(outside)·9,723(collapse). 이 중 ≥2px 동기화 그룹의 상위: chrono 842px(bbox 3..476×43..288)·744px(3..476×163..188), gear 115px(310..357×115..136)·95px, orbit 21px, flip 3px, compress 39px(bbox 화면 전역 0..479), outside 313px(12..402×5..401), collapse 3px. 최대 클러스터는 전이 4~5회·`clusters:1`의 단발/이동 파동·충돌 이펙트 형태로, bbox가 탄환 파동 이동 궤적처럼 넓거나(chrono·compress·outside) 단발 충돌이다. **같은 위치에서 1초 이상 반복되는 정지성 국소 점멸은 확인되지 않았다.** 근거: `docs/data/cmd008-short-burst-probe-20261222/result.json`(제한 분석, 커밋된 QA 확장 아님).
- Glitch의 기존 `flickerCompositeQa` 51/51·`flickerPacingQa` 7/7(후보 C, 동일 코드): 전면 평균 휘도 Δ≥5gray 연속 최대 1f, 지속 ≥3Hz 사슬 0(최대 2.53Hz 무적 12f), 1초 창 ≥3Hz 버스트는 폭발 임팩트(45~46px)·G2 왕복 탄 이동 경계(793~795px)로 분리, G3 충전 링 최대 3.44→2.19Hz. **실질 미해결 반복으로 판단할 근거 없음 → 새 시각 보정 후보 없음.**
- 한계: 측정 씬·시간 구간 한정이며 모든 씬/위상 조합의 완전 열거가 아니다. 자동 픽셀 분석은 사람 광과민/WCAG 전 범위 적합성 보증이 아니고 사람에게 문제 점멸을 시험하지 않았다.

## 4. 승인 범위·포함/제외 목록

- **승인 대상(후보 B)**: `b2c2032`(Mirror Beta 6.2.0) 위 `f49f856`·`c139a30`·`c8267b8`·`0ae088b`·`f2a9440`·`6afafcf` 6개 독립 변경 + QA·문서 후속 HEAD.
  - 포함: Mirror 6.2.0 난이도 상향·품질 개선, 공통 60Hz 업데이트 상한(Chrono·Gear·Void·Mirror), 기존 3보스 고주파 점멸 개선+무적 12f 판독성, Chrono 반격 단일 소비, 경계① repeat 가드, 3보스 입력 고착 해소, 사운드/게임 RNG 분리, 같은 툴 문서·QA.
  - 제외: Glitch v1(후보 B에 코드·UI·자산·번들 텍스트 0), Root 등 다음 보스, Mirror 추가 난이도 조정, Glitch 난이도·신규 모드, Web Locks, 운영 DB·Vercel env/보호 설정 변경.
- **패치노트 명시 사항**: ① 60Hz 초과 기기(120/144Hz)는 게임 업데이트가 최대 60스텝/s로 고정되어 지금보다 느려짐(60Hz 기기 체감 동일). ② 30Hz 이하 저FPS·큰 지연에서는 기존 정책대로 rAF당 최대 1스텝이라 느려짐(저FPS 보정 없음). ③ **반격 기회마다 새 유효 입력(Space 새 keydown 또는 포인터 입력)이 필요** — Space를 누른 채 다음 창을 맞아도 자동 반격되지 않음(방향키 held 이동·정상 터치·단일 반격 피해·타이밍·기록 산식은 유지). ④ 기록은 localStorage 로컬 저장만(기존 형식·과거 기록 유지, 운영 DB 마이그레이션/삭제 없음, 테스트 Preview도 실제 운영 DB 접근 금지·모의/차단).
- **게시·배포 게이트**: B 플레이용 보호 Preview 게시 또는 비-main 브랜치 푸시는 승찬님 명시 승인 후만. 운영 DB 무접촉 조건을 충족할 수 없으면 게시하지 말고 보고. 기존 Glitch Preview 덮어쓰기 금지. main 머지·푸시는 자동 Pages 라이브 배포이므로 라이브 승인 별도. 후보 C·Web Locks·Root는 각각 별도 승인.
- **미검증 유지**: 물리 120/144Hz 디스플레이, Android/iOS 실기기, Firefox/WebKit, 사람 직접 플레이(0판)·사운드 청취, 10분 단일 생존. 자동 픽셀·RNG 검증은 사람 안전·전체 결정론 보증 아님.

## 5. 결론
- CMD-20261222-008 미결 증거 정리를 완료했고, 새로운 중대 결함은 발견되지 않았다. **기술 QA를 종료하고 승찬님의 후보 B 테스트 배포/직접 플레이 승인 대기 상태로 둔다.** 추가 난이도 조정·테스트 수 증가·회피 AI 조정은 하지 않는다.
