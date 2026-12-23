# Glitch 통합 후보 — Beta 6.2.1 라이브 동기화 (CMD-20261223-009 P1·P2, 로컬 격리·미배포)

- 작성: 2026-12-23 (Asia/Seoul) · CLOCK TOWER 개발·QA 담당 피클
- worktree: `/workspace/BBS_candidate_c_621` · 브랜치 **`tmp/candidate-c-glitch-621-sync-20261223`**
- 기준: `origin/main` **`a6d159f`** (= Beta 6.2.1 릴리스 `62178a2` + 릴리스 문서, Web Locks `ec6b43e` 포함, GPT 최종 검수 합격)
- 커밋: **`e3601c8`** `feat(glitch-sync)` → **`70d35fe`** 문서 → **`8a9f8e0`** `fix(glitch)` CMD-20261223-011 기록 표시 정합성(GlitchBattle.tsx·TitleScreen.tsx·`scripts/glitchRecordDisplayQa.mjs`) → 문서 커밋(이 문서). **최종 코드 커밋 `8a9f8e0`**.
- **보존(변경 0)**: 기존 Glitch 통합 후보 `/workspace/BBS_candidate_c_weblocks`(`tmp/candidate-c-weblocks-20261223`, HEAD `be3c893`, 코드 `c7e41f3`), `/workspace/BBS_candidate_c_sound` `ce60b77`, `/workspace/BBS_candidate_c_sync` `d370cdd`, `/workspace/BBS_candidate_c` `2d286c9`, 독립 Beta 6.2.1 후보 `/workspace/BBS_release_weblocks_cmd005`(`a6d159f`)
- **원격 미변경**: `origin/main`·`origin/glitch-v1`·기존 보호 Preview·Vercel env/보호·Supabase 운영 DB·과거 기록 **변경 0**. main 머지·푸시·배포·Preview 게시 0.

## 1. 동기화 방식 — Beta 6.2.1 위에 Glitch 변경만 적용 (Web Locks 중복 0)

기존 후보 C(`be3c893`)는 Beta 6.2.0(`36e5be1`) 기반에 자체 Web Locks `c7e41f3`를 포함했다. Beta 6.2.1(`a6d159f`)은 같은 Web Locks(`ec6b43e`, `c7e41f3`와 기능 동일 + CMD-006 경계 보강·197검사)를 이미 라이브에 포함하므로, **후보 C를 통째로 병합하지 않고 `a6d159f`에서 새 브랜치를 만들어 Glitch 관련 파일만 적용**했다.

- 그대로 `a6d159f` 위에 올린 것: `src/game/glitchBoss.ts`, `src/game/glitchRender.ts`(신규, 기존 후보 C와 바이트 동일), `public/audio/glitch.mp3`(바이트 동일), `src/game/sound.ts`(Glitch 전용 BGM·SFX 7종; `36e5be1`→`a6d159f` 사이 이 파일 변경이 없어 후보 C 판본 그대로), `src/App.tsx`·`src/components/BossPortrait.tsx`·`src/game/types.ts`·`src/lib/records.ts`(4파일 모두 `a6d159f`와 `36e5be1`이 동일해 후보 C diff 그대로), `tests/glitchBoss.test.ts`·`tests/glitchDraft.test.ts`·`tests/soundBgm.test.ts`, Glitch QA 스크립트(`scripts/glitch*.mjs`·`glitchDeepQa.ts`·`glitchSafeZoneReach.ts`·`soundBgmQa.mjs`), `scripts/chronoCounterConsumeQa.mjs`·`inputStuckQa.mjs`의 5보스 고정 목록 2줄.
- **`src/components/GlitchBattle.tsx`**: 후보 C 판본을 그대로 올린 뒤 **CMD-20261223-011**에서 결과 화면 최고 기록 표시만 추가(`생존 시간 N초`·`최고 기록 갱신!`/`최고 기록 X`·pending 라벨, `runOutcome` 상태에 `survivalMs` 포함; Mirror/Void와 같은 `outcomeFromSubmit`·`reconcileBestOutcome`·`subscribeBestRecords` 구조 재사용). 전투 공격·판정·난이도·렌더·사운드 코드 0줄 변경.
- **`src/lib/bestRecords.ts`**: `a6d159f`(197검사 Web Locks)를 기준으로 Glitch ID 허용 1줄(`isKnownBossId`)과 cap 48 주석(형식 격자 51조합·실제 UI 도달 15키)만 후보 C와 동일하게 적용. Web Locks 구현·수정은 **main 판본 단일**.
- **`src/components/TitleScreen.tsx`**: `a6d159f`(Beta 6.2.1 표기·Web Locks `bestSaveHint` 표시)에 후보 C의 Glitch 선택 UI hunk(글리치 난이도 3종·Preview 카드·미리보기 배지·패턴 연습 숨김)를 3-way 적용. 우하단 표기는 충돌 1건을 `Beta 6.2.1` + `Glitch v1 Preview · 테스트 후보` 2줄로 해소. **CMD-011**: `bestFor(id)`가 glitch에 `bestGear`를 반환하던 폴백 오류 제거(무한모드 미지원 보스는 `null`) + 글리치 보스 카드의 무한모드 기록 영역 숨김(기존 4보스 표시 방식 유지).
- **`src/components/PatchNotesModal.tsx`**: 충돌 1건 해소 — 최상단에 **`Beta 6.2.1 — Glitch v1 Preview`** 테스트 후보 항목(미출시·Beta 6.2.1 라이브 기준 명시·전용 BGM/SFX 7종 문구 유지), 그 아래 라이브 **`Beta 6.2.1`** 「기록 저장 안정성 개선」 항목(문구 그대로), Beta 6.2.0 이하(미러 문구 로컬 정정 유지).
- **`tests/recordsWebLocks.test.ts`**: `a6d159f`의 **197검사**를 기준으로 Glitch 관련 3검사만 갱신·추가(총 **200검사**) — §16 cap 48을 5보스(4보스 48 + 글리치 3 = 형식 격자 51조합, 상한 48 유지·가장 오래된 3개 정리, 글리치 3조합 보존)로, §19에 글리치 실제 도달 키 3개(`glitch:normal:easy/normal/hard:survival`)와 5보스 실제 도달 15키(여유 33) 검증 추가. 후보 C의 155검사 판본(§17~19·CMD-006 경계 누락)은 채택하지 않았다.
- **`package.json`**: `a6d159f` 기준에 후보 C의 Glitch 스크립트(`test:glitch`·`test:sound`·`test:glitch-draft`·`qa:glitch-battle`·`report:glitch-deep-qa`·`report:glitch-safezone`)와 `test` 체인(`test:glitch`·`test:sound`·`test:glitch-draft`), `test:records`의 `EXPECT_GLITCH=1` 추가.
- **`scripts/candidateCSyncIdQa.mjs`**: 기존 후보 C의 식별 QA를 Beta 6.2.1 기대값으로 갱신(타이틀 `Beta 6.2.1`, 패치노트 최상단 `Beta 6.2.1 — Glitch v1 Preview` + 라이브 `Beta 6.2.1` 「기록 저장 안정성 개선」 항목 보존 확인, 기본 출력 `docs/data/candidate-c-621-sync-20261223/identify`). **`scripts/glitchRecordDisplayQa.mjs`** 신규(CMD-011: `QA_PHASE=prefix` 수정 전 재현, `verify` 수정 후 47검사).

## 2. `origin/main`(`a6d159f`) 대비 `src/` 차이 — 11파일 (공용 8 + Glitch 신규 3)

| 파일 | `a6d159f` 대비 | 내용 |
| --- | --- | --- |
| `src/App.tsx` | +6/−1 | GlitchBattle 라우팅·보스 배경 매핑 |
| `src/components/BossPortrait.tsx` | +7 | 글리치 초상 렌더 |
| `src/components/GlitchBattle.tsx` | 신규 +582 | Glitch v1 전투·결과 화면(후보 C와 공격·판정·사운드 동일, CMD-011 결과 화면 최고 기록 표시 추가) |
| `src/components/PatchNotesModal.tsx` | +15/−1 | `Beta 6.2.1 — Glitch v1 Preview` 항목 추가 · Beta 6.2.0 미러 문구 로컬 정정 유지 |
| `src/components/TitleScreen.tsx` | +34/−9 | 글리치 선택·난이도 3종·Preview 배지 · 우하단 `Beta 6.2.1` + `Glitch v1 Preview · 테스트 후보` · CMD-011 `bestFor` glitch 폴백 제거·글리치 카드 무한 기록 영역 숨김 |
| `src/game/glitchBoss.ts` | 신규 +516 | Glitch v1 규칙·공격(바이트 동일) |
| `src/game/glitchRender.ts` | 신규 +403 | Glitch v1 렌더(바이트 동일) |
| `src/game/sound.ts` | +121/−26 | 전용 BGM `glitch.mp3` 직접 요청·임시 매핑 제거·전용 SFX 7종 |
| `src/game/types.ts` | +1/−1 | `BossId`에 `'glitch'` |
| `src/lib/bestRecords.ts` | +4/−3 | `isKnownBossId` Glitch 허용·cap 48 주석(main Web Locks 코드 변경 0) |
| `src/lib/records.ts` | +4 | `GLITCH_DB_ENABLED = false`·Glitch `saveRecord` 차단 |

- 변경 없음(바이트 동일 확인): `BossBattle.tsx`·`GearKnightBattle.tsx`·`VoidBattle.tsx`·`MirrorBattle.tsx`, `src/game/chronoBoss.ts`·`gearKnightBoss.ts`·`voidBoss.ts`·`mirrorBoss.ts`·`mirrorRender.ts`·`framePacer.ts` 등 Beta 6.2.1 라이브 코드 전부. **Glitch 공격·난이도·밸런스 0줄 변경**(`glitchBoss.ts`·`glitchRender.ts`·`sound.ts`·`glitch.mp3`는 후보 C와 바이트 동일; `GlitchBattle.tsx`는 CMD-011 결과 화면 표시만 추가), Mirror 밸런스·DB 구조·env 변경 0.
- `tests/` 차이: 신규 `glitchBoss.test.ts`·`glitchDraft.test.ts`·`soundBgm.test.ts` + `recordsWebLocks.test.ts` 197→200검사(실패 0). `recordsIntegrity.test.ts`는 `EXPECT_GLITCH=1`로 Glitch 기록 저장 2검사 추가(파일 변경 0, package.json에서 env 지정).
- `public/audio/`: 기존 5트랙 무변경 + `glitch.mp3` 신규 1,655,579B.
- 기타 `docs/data/` QA 증거: `docs/data/candidate-c-621-sync-20261223/{identify,weblocks,final-smoke-records,final-smoke-lifecycle,final-smoke-sound,cmd011-prefix,cmd011-verify,post-cmd011}/`.

## 3. 최종 빌드·자산 SHA-256 (코드 `8a9f8e0`, 2026-12-23 23:29 KST build)

| 파일 | 크기 | SHA-256 |
| --- | --- | --- |
| `public/audio/glitch.mp3` (= `dist/audio/glitch.mp3`) | 1,655,579 | `60f6547b3101a8613612c16b224c4b97d968cecba929d8afd22cf6df96c19087` |
| `dist/assets/index-CQQpcCcj.js` | 545,533 | `fb53ae98959458137db3532d50ad4a765f9ab849fc0416fe3ea4bc0f7417effc` |
| `dist/assets/index-FYW27JFp.css` | 38,248 | `8f4cd3fa0b7581dd8c8bca4ffb685b6f764f33eb45737b3970fc0144c74d443a` |
| `dist/index.html` | 1,745 | `033c649c8c5b16411884ede6d09f962cca388aebe8e074c612be1ecd8300e859` |

- 동기화 직후 `e3601c8` 빌드는 `index-C3_vY3rG.js` 545,150B `95867787d48bb807e08d640e7c71a7bc737700216795df08d3022ebdc11fffa0` · css `8f4cd3fa…443a` · html `8da5a1f1…527c`였고, CMD-010 스모크는 그 빌드에서 수행했다. CMD-011 표시 보완 후 JS·html 해시가 위 표로 바뀌었고 `glitch.mp3`·CSS·기존 5트랙은 동일하다.

- 기존 5트랙(Beta 6.2.1 라이브와 동일): `chrono` `244c7506…b3f0f` · `gearknight` `26bad07e…99bc7` · `mirror` `6f21a8cb…dc32a` · `title` `280d1dba…1fc06` · `void` `649d5956…334a` (전체 해시는 `docs/GLITCH_PREVIEW_PUBLISH_PREP_20261223.md` §1).
- `favicon.svg` `40ca1dc2…efc30` · `og-image.png` `8fcd5005…18bc` (라이브와 동일).
- 번들 위생: `supabase.co` 0 · `createClient` 0 · `VITE_SUPABASE` 0 · `service_role` 0. 문자열 `Beta 6.2.1` 5 · `Beta 6.2.0` 1 · `Glitch v1 Preview` 3 · `glitch.mp3` 2 · `Beta 6.2.1 — Glitch v1 Preview` 1.

## 4. 검증 결과 (최종 코드 `8a9f8e0`, 로컬 격리 · 원격/DB 접근 0)

| 항목 | 결과 | 근거 |
| --- | --- | --- |
| `npm run typecheck` | 통과(최종 `8a9f8e0`) | 작업 로그 |
| `npx eslint src` | **0 errors**, 기존 warning 1(`BossBattle.tsx:1234`) (최종 `8a9f8e0`) | 같은 |
| `npm test` (동기화 `e3601c8` 빌드) | **24스위트 7,267검사 전체 통과** (기존 후보 C 7,223 + Web Locks 156→200) | 같은 |
| `npm run test:frame-pacer` (동기화 빌드) | **64/64** | 같은 |
| `npm run build` | 최종 `8a9f8e0` 성공 — `index-CQQpcCcj.js` 545.53kB | 같은 |
| CMD-011 관련 단위(최종 빌드) | `test:records` 91검사 · `test:records-weblocks` 200검사 통과(기록 모듈·정책 변경 0) | 같은 |
| `scripts/candidateCSyncIdQa.mjs` | **32/32** (e3601c8 빌드 및 최종 빌드 8a9f8e0 재통과) — 타이틀 `Beta 6.2.1`+Preview 배지, 패치노트 최상단 Glitch Preview + 라이브 6.2.1·6.2.0 항목, 5보스 로스터·글리치 3난이도·연습 버튼 0·기존 4보스 인트로, 콘솔/실패 요청 0, **전체 host `127.0.0.1:4791` 23건뿐·외부 도메인 0·`/rest/v1` 0** | `docs/data/candidate-c-621-sync-20261223/identify/result.json`, `.../post-cmd011/identify/result.json` + 스크린숏 |
| `scripts/webLocksRecordsQa.mjs` | **45/45** (동기화 빌드 e3601c8; 기록 모듈 그대로) — Chromium 다중 탭 Web Locks 직렬화·타임아웃 fail-closed·quota 복구·미지원 폴백, **외부 도메인 0·DB 요청 0·콘솔/페이지 오류 0**(host `127.0.0.1:4481` 40건) | `docs/data/candidate-c-621-sync-20261223/weblocks/result.json` |
| CMD-010 통합 스모크 (빌드 e3601c8) | `recordsIntegrityQa[glitch]` **12/12**(Glitch 보통 자동 완주 30.8초 victory·stage 4·hits 4, `glitch:normal:normal:survival` 30,833ms 저장, 시드 보존, 재도전/중도 종료 중복 0, 새로고침 유지, Supabase 요청 0) · `battleLifecycleQa[glitch]` **34/34**(다시 도전 초기화 clock 0·hp 5·hits 0·stage 1, pause/resume·입력 고착 0·Space 2연타 hits 1회, 왕복 3회 BGM title 복귀, DB 쓰기 0) · `soundBgmQa` **44/44**(`glitch.mp3` 200 1건·mirror.mp3 0, 디코드 103.4s·44.1kHz·2ch·peak 0.741, loop, 기존 5트랙 전환·mute/volume 복원, 외부/DB 0) | `docs/data/candidate-c-621-sync-20261223/{final-smoke-records,final-smoke-lifecycle,final-smoke-sound}/result.json` |
| CMD-011 기록 표시 (최종 빌드 8a9f8e0) | 수정 전 재현 `QA_PHASE=prefix` **7/7**(e3601c8 빌드: 기어 나이트 무한 기록만 시드 시 글리치 카드에 `최고 생존 1:11 · 3사이클 2단계` 표시 확인) → 수정 후 `QA_PHASE=verify` **47/47**: 타이틀 5시나리오(기록 없음·기어만·글리치만·둘 다·4보스 각자; 글리치 카드 기록 영역 숨김·다른 보스 폴백 0·4보스 표시 유지), 결과 화면 신규 최고(`생존 시간 30초`·`최고 기록 갱신!`·pending 해소), 기존 최고 10:00 미달 시 `최고 기록 10:00` 유지·덮어쓰기 0, 다른 난이도(쉬움) 혼동 0, 저장 지연 `저장 대기 중`→다른 탭 우수 기록(15:00) storage 이벤트 수렴·정착, quota 오류 `이 탭에만 보관 중`(저장 완료 표현 0), 320px 모바일 넘침·버튼 밀림 0, 외부 도메인 0·DB 요청 0·콘솔/실패 요청 0 | `docs/data/candidate-c-621-sync-20261223/{cmd011-prefix,cmd011-verify}/result.json` |
| 최종 빌드 재검증(`8a9f8e0`) | `recordsIntegrityQa[glitch]` **12/12** · `battleLifecycleQa[glitch]` **34/34** | `docs/data/candidate-c-621-sync-20261223/post-cmd011/{records,lifecycle}/result.json` |

- 스위트별: nickname 76 · auth 67 · chronoCurve 404 · achievements 51 · voidBoss 545 · voidCollapseFade 37 · gearKnight 81 · playtest 91 · gearTwinThrowRoom 1,398 · gearEndless 205 · gearEndless812 485 · voidDodge 51 · voidEndless 104 · mirrorBoss 907 · mirrorGenerator 166 · mirrorRender 47 · mirrorBattle 122 · mirrorRampage 31 · **glitchBoss 627** · **soundBgm 129** · recordsIntegrity 91(Glitch 포함) · **recordsWebLocks 200** · **glitchDraft 862** · mirrorEdge 490.
- 재사용 근거: Glitch 전투 엔진(`glitchBoss.ts`·`glitchRender.ts`)·전용 사운드(`sound.ts`·`glitch.mp3`)·`glitchBoss`/`glitchDraft`/`soundBgm` 테스트가 기존 후보 C(`be3c893`)와 **바이트 동일**이므로 CMD-20261223-001~004의 심화 QA 결과는 그대로 유효하다. `GlitchBattle.tsx`는 CMD-011에서 결과 화면 표시(생존 시간·최고 기록 문구)만 추가했고 공격·판정·난이도·사운드 호출 코드는 같다. 이번 빌드에서는 새로 합쳐진 표기·패치노트·5보스 로스터·Web Locks 다중 탭·기록 표시를 다시 실행했다.
- **미검증 유지**: 사람 직접 플레이 0판·청취 0회·Android/iOS 실기기·Firefox/WebKit·물리 120/144Hz·운영 env 포함 빌드 스모크·Vercel Preview env 실제 값.

## 5. 게이트·다음 단계

- 게시 전 필수 게이트 2개는 기존과 동일하게 유지: ① AI 생성 음악(`glitch.mp3`) 게임 배포·공유 이용 조건 확인(승찬님/운영자, 미확인이면 음원 포함 Preview 게시 보류) ② 보호 Preview 운영 DB 무연결(Preview env 분리 확인 — `GLITCH_DB_ENABLED=false`만으로는 기존 4보스·타이틀 DB 접근을 막지 못함).
- 게시는 승찬님 별도 승인 후 새 원격 브랜치로(기존 `origin/glitch-v1`·기존 Preview 덮어쓰기 금지). 상세 절차·롤백·사용자 체크리스트는 `docs/GLITCH_PREVIEW_PUBLISH_PREP_20261223.md`.
- 상태: **`LOCAL_DEVELOPMENT_COMPLETE` / `TECHNICAL_QA_COMPLETE` / `PREVIEW_PUBLISH_APPROVAL_PENDING` / `USER_PLAYTEST_PENDING`** — CMD-009 P1·P2 → CMD-010 스모크 → CMD-011 기록 표시 보완 → **GPT CMD-20261223-011 최종 검수 합격·최종 로컬 후보 확정(`8a9f8e0`, 문서·증거 `3abf025`)·CMD-20261223-012 최종 후보 보존 및 승인 대기**. 승인된 범위 내 개발·기술 QA 종료. Glitch 정식 출시 미승인.
