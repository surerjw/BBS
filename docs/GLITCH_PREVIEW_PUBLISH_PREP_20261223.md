# Glitch 통합 후보(Beta 6.2.1 동기화) 최종 게시 준비 — 보호 Preview 게시 전 패키지·게이트·체크리스트 (CMD-20261223-009 P1·P2)

- 작성: 2026-12-23 (Asia/Seoul) · CLOCK TOWER 개발·QA 담당 피클
- 상태: **`LOCAL_DEVELOPMENT_COMPLETE` / `TECHNICAL_QA_COMPLETE` / `PREVIEW_PUBLISH_APPROVAL_PENDING` / `USER_PLAYTEST_PENDING`** — GPT CMD-20261223-011 최종 검수 합격으로 **Glitch v1 최종 로컬 후보 확정(최종 코드 `8a9f8e0` · 최종 문서·증거 `3abf025`)** · 기술 개발·로컬 QA 종료(CMD-20261223-012). **새 보호 Preview 게시는 승찬님 별도 승인 대기**(이번 사이클 게시·push 0회). 기존 후보 C(`73ae4ef`/코드 `c7e41f3`)는 보존 변경 0. Glitch 정식 출시 미승인.
- 대상 worktree: `/workspace/BBS_candidate_c_621` · 브랜치 `tmp/candidate-c-glitch-621-sync-20261223` · **코드 커밋 `8a9f8e0`** (Beta 6.2.1 동기화 `e3601c8` + CMD-20261223-011 기록 표시 보완; 기준 `origin/main` **`a6d159f`** = Beta 6.2.1 릴리스 `62178a2` + 릴리스 문서·Web Locks `ec6b43e` 포함) + 문서 커밋(이 문서 포함).
- 문서 성격: 이번 P1은 **Glitch 관련 변경만** Beta 6.2.1 기준 새 격리 후보로 동기화한 것이며 Glitch 공격·난이도·밸런스 0줄 변경. P2는 게시 전 게이트와 사용자 체크리스트 갱신이다. 실제 플레이 결과 전 밸런스·난이도 수정 금지.
- 함께 보는 문서: `docs/CANDIDATE_C_GLITCH_621_SYNC_20261223.md`(동기화 상세·diff·검증), `docs/GLITCH_V1_SOUND_DESIGN_20261223.md`, `docs/GLITCH_V1_USER_CHECKLIST.md`, `docs/GLITCH_V1_DEEP_QA_20261221.md`, `docs/GLITCH_V1_IMPLEMENTATION_20261221.md`, `docs/GLITCH_V1_PREVIEW_QA_20261221.md`
- Beta 6.2.1 릴리스 기준 문서: `docs/RELEASE_PACKAGE_BETA_6_2_1_20261223.md`(상태 `DEPLOYED_VERIFIED`), `docs/RELEASE_CANDIDATE_WEBLOCKS_20261223.md`

---

## 1. 최종 패키지 자산 및 SHA-256

빌드 기준: 코드 커밋 **`8a9f8e0`**. `dist/`는 2026-12-23 23:29 KST `npm run build`로 생성했으며, CMD-20261223-011 표시 보완 후의 최종 빌드다(동기화 `e3601c8` 빌드는 `index-C3_vY3rG.js` 545,150B `95867787…ffa0` · html `8da5a1f1…527c`였고 CMD-010 스모크는 그 빌드에서 수행).

| 파일 | 크기 | SHA-256 |
| --- | --- | --- |
| `public/audio/glitch.mp3` (= `dist/audio/glitch.mp3`) | 1,655,579 bytes · 103.400s · 44.1kHz stereo 128kbps CBR | `60f6547b3101a8613612c16b224c4b97d968cecba929d8afd22cf6df96c19087` |
| `dist/assets/index-CQQpcCcj.js` | 545,533 bytes (545.53kB) | `fb53ae98959458137db3532d50ad4a765f9ab849fc0416fe3ea4bc0f7417effc` |
| `dist/assets/index-FYW27JFp.css` | 38,248 bytes (38.25kB, gzip 6.97kB) | `8f4cd3fa0b7581dd8c8bca4ffb685b6f764f33eb45737b3970fc0144c74d443a` |
| `dist/index.html` | 1,745 bytes | `033c649c8c5b16411884ede6d09f962cca388aebe8e074c612be1ecd8300e859` |

- `glitch.mp3`는 기존 후보 C와 **바이트 동일**(`60f6547b…9087`), `index-FYW27JFp.css`도 기존 후보 C와 바이트 동일. JS는 Beta 6.2.1 표기·패치노트 반영(`543,840B → 545,150B`) 뒤 CMD-011 Glitch 기록 표시 보완으로 `index-CQQpcCcj.js`(545,533B)가 됐다.
- 기존 5트랙(변경 없음, Beta 6.2.1 라이브와 동일 해시): `chrono` 1,393,101 bytes `244c7506dcecbdba246987e489c21ddba729146ab21e52fd2fa3a809e5cb3f0f` · `gearknight` 1,393,101 bytes `26bad07eebf03fa167e090926fd44a2a2007cecbb3f8c619eab58ca0d1f99bc7` · `mirror` 192,827 bytes `6f21a8cb55dbe7d4bd937e58c2dd22bd502b1610c21382592766168142fdc32a` · `title` 1,393,101 bytes `280d1dba31dd433e830372094cb8b717633e318423fcb2c26df9b53e5d31fc06` · `void` 2,148,765 bytes `649d59566076ba9baa84ae062b76b8fcef57004b01a2d36b6d47d47c2969334a`.
- 기타 동일 자산: `favicon.svg` `40ca1dc21a85c75022ad9932d68213aeaedd426a1632a20dc6b08eddfa6efc30` · `og-image.png` 1,080,910 bytes `8fcd500557ff74bdda91cd1152bba828b55eb356022d67c8d7767ae21b7818bc`.
- 번들 위생(현물 검사): `supabase.co` 0 · `createClient` 0 · `VITE_SUPABASE` 0 · `service_role` 0 (env 없는 로컬 빌드). 문자열 `Beta 6.2.1` 5 · `Beta 6.2.0` 1(6.2.0 패치노트 항목) · `Glitch v1 Preview` 3 · `glitch.mp3` 2. (동기화 e3601c8 빌드와 동일하게 `Beta 6.2.1 — Glitch v1 Preview` 항목·각 1.)
- 표기: 타이틀 우하단 **`Beta 6.2.1`** + 작은 식별줄 **`Glitch v1 Preview · 테스트 후보`**(정식 7.0.0 아님·라이브 정식 번호와 혼동 금지). 보스 카드 태그 `Preview`, 글리치 선택 시 `Glitch v1 Preview · 테스트 후보 (미출시 · 기록은 로컬 저장만)`. 패치노트 최상단 **`Beta 6.2.1 — Glitch v1 Preview`** 테스트 후보 항목 + 바로 아래 라이브 **`Beta 6.2.1`** 「기록 저장 안정성 개선」 항목 + Beta 6.2.0 이하 이력(미러 문구 로컬 정정 유지). Glitch 난이도는 **쉬움·보통·어려움 3종만**(불가능·무한·연습 없음).
- 코드 상태 요약: **Beta 6.2.1 라이브**(Web Locks 기록 직렬화 `ec6b43e`·6.2.1 패치노트·60Hz 페이싱·안정성) + Glitch v1(공격 G1·G2·G3·G5, 규칙 카드 R2·R3·R4·R7, 난이도 3종) + 전용 BGM·SFX 7종 + `GLITCH_DB_ENABLED=false`. **Web Locks는 main 판본 단일 경로**(중복 구현 0; `src/lib/bestRecords.ts`는 `a6d159f`와 비교해 Glitch ID 허용 1줄·주석만 다름). **CMD-20261223-011 기록 표시 보완**: ① `TitleScreen.tsx` `bestFor(id)`가 Glitch에 다른 보스(`bestGear`) 기록을 폴백하던 오류 제거(glitch → `null`) + 글리치 보스 카드의 무한모드 기록 영역 숨김, ② `GlitchBattle.tsx` 결과 화면(승리·패배)에 `생존 시간 N초`·`최고 기록 갱신!`/`최고 기록 X`·pending 라벨 표시(Mirror/Void와 같은 `outcomeFromSubmit`·`reconcileBestOutcome`·`subscribeBestRecords` 구조 재사용). 공격·난이도·밸런스·BGM/SFX 0줄 변경.
- `origin/main`(`a6d159f`) 대비 `src/` 차이 = **11파일**(공용 8 + Glitch 신규 3): `src/App.tsx`, `src/components/BossPortrait.tsx`, `src/components/PatchNotesModal.tsx`, `src/components/TitleScreen.tsx`, `src/game/sound.ts`, `src/game/types.ts`, `src/lib/bestRecords.ts`, `src/lib/records.ts` + 신규 `src/components/GlitchBattle.tsx`, `src/game/glitchBoss.ts`, `src/game/glitchRender.ts`. 기존 4보스 전투·보스·렌더 파일(`BossBattle`·`GearKnightBattle`·`VoidBattle`·`MirrorBattle`, `chronoBoss`·`gearKnightBoss`·`voidBoss`·`mirrorBoss`, `framePacer` 등)은 `a6d159f`와 바이트 동일. 상세 `docs/CANDIDATE_C_GLITCH_621_SYNC_20261223.md`.
- 검증(동기화 `e3601c8` 빌드): `npm run typecheck` 통과 · `npx eslint src` **0 errors**(기존 warning 1 `BossBattle.tsx:1234`) · `npm test` **24스위트 7,267검사 전체 통과**(glitchBoss 627 · soundBgm 129 · glitchDraft 862 · recordsIntegrity 91 · recordsWebLocks 200 · mirrorEdge 490 등) · `npm run test:frame-pacer` **64/64** · `npm run build` 성공 · `scripts/candidateCSyncIdQa.mjs` **32/32**(외부 도메인 0·`/rest/v1` 0·콘솔/실패 요청 0, 스크린숏 6장) · `scripts/webLocksRecordsQa.mjs` **45/45**(Chromium 다중 탭, 외부 도메인 0·DB 요청 0) · **CMD-010 최종 통합 스모크**: `recordsIntegrityQa[glitch]` **12/12**(보통 자동 완주 30.8초 victory·로컬 기록 저장·새로고침 복원·재도전 중복 0·DB 0) · `battleLifecycleQa[glitch]` **34/34**(재도전 초기화·pause/resume·입력·BGM 전환) · `soundBgmQa` **44/44**(`glitch.mp3` 200·디코드 103.4s·loop·기존 5트랙 전환).
- 검증(최종 `8a9f8e0` 빌드): typecheck 통과 · eslint `src` **0 errors**(기존 warning 1) · build 성공 · `test:records` 91검사·`test:records-weblocks` 200검사 통과(기록 모듈·정책 변경 0) · **`scripts/glitchRecordDisplayQa.mjs`** — 수정 전 재현(`QA_PHASE=prefix`, e3601c8 빌드: 기어 기록만 시드 시 글리치 카드에 `최고 생존 1:11 · 3사이클 2단계` 표시 7/7) → 수정 후(`QA_PHASE=verify`) **47/47**: 타이틀 5시나리오(기록 없음/기어만/글리치만/둘 다/4보스 각자 — 글리치 카드 기록 영역 숨김·다른 보스 기록 폴백 0·4보스 표시 유지), 결과 화면 신규 최고(`생존 시간 30초`·`최고 기록 갱신!`·pending 해소, 기록 30,817ms), 기존 최고(10:00) 미달 시 `최고 기록 10:00` 유지·덮어쓰기 0, 다른 난이도(쉬움) 혼동 0, 저장 지연 중 `저장 대기 중` 표시→다른 탭 우수 기록(15:00) storage 이벤트로 결과 화면 수렴·정착, quota 오류 `이 탭에만 보관 중` 표시(저장 완료 표현 0), 320px 모바일 넘침·버튼 밀림 0, 외부 도메인 0·DB 요청 0·콘솔/실패 요청 0 · `candidateCSyncIdQa` **32/32**·`recordsIntegrityQa[glitch]` **12/12**·`battleLifecycleQa[glitch]` **34/34** 재통과(최종 빌드). 증거 `docs/data/candidate-c-621-sync-20261223/{identify,weblocks,final-smoke-records,final-smoke-lifecycle,final-smoke-sound,cmd011-prefix,cmd011-verify,post-cmd011}/`.

---

## 2. AI 생성 음악(`music` CLI) 게임 배포·공유 이용 조건 확인 결과

### 2-1. 확인한 사실

| 항목 | 확인 결과 | 근거 |
| --- | --- | --- |
| BGM 생성 도구 | Pickle 미디어 생성 CLI `music` (프롬프트 기반, 2026-12-23 1회 실행, 출력 105.216s) → ffmpeg 후처리로 103.400s | `docs/GLITCH_V1_SOUND_DESIGN_20261223.md` §4-1 |
| 생성물 성격 | 이 프로젝트를 위해 새로 만든 **오리지널 연주곡(보컬 없음)**. 외부 음원 다운로드·구매·기존 게임 음악 모방 0 | 같은 문서 §4-1 |
| 도구 모델명·제공자·버전 | **미확인** — `music` CLI가 모델명·버전을 노출하지 않음 | CMD-20261223-003/004 기록 |
| CLI 사용 설명서 내용 | `skills/media-generation/references/music.md`에는 명령 형식(`music <prompt> [--out <save-path>]`), 인자·출력 경로·길이 동작만 설명. **라이선스·저작권 귀속·상업적 이용·재배포·게임 포함 배포에 관한 조항은 없음** | 로컬 문서 직접 확인 |
| CLI 출력·로컬 산출물의 약관/라이선스 파일 | 없음 — 생성 실행 결과에 라이선스·출처 메타데이터가 제공되지 않음 | 생성 기록·로컬 파일 확인 |
| SFX 7종 | 외부 자산 아님 — `src/game/sound.ts` WebAudio 코드 합성(오리지널) | `docs/GLITCH_V1_SOUND_DESIGN_20261223.md` §4-2 |

### 2-2. 결론 — 확인 불가 항목 = 게시 전 필수 게이트

- **AI 생성 음악(`glitch.mp3`)의 게임 배포·공유 이용 조건은 로컬에서 확인할 수 없다.** 도구 설명서·CLI 출력 어디에도 허용 범위(게임 내 포함, 공개 배포, 온라인 공유, 상업적 이용, 저작자 표시 의무 등)가 적혀 있지 않고, 제공자·모델도 노출되지 않는다.
- 추측으로 "가능하다"고 판단하지 않는다. GPT CMD-20261223-004도 **"음악 생성 도구 결과물의 게임 배포 이용 조건 확인은 Preview 게시 전 필수 조건(미확인이면 음원 포함 게시 보류)"**으로 못박았고, CMD-20261223-007/008/009도 이 게이트를 유지했다.
- **게이트: `승찬님/운영자 확인 필요`**
  - 확인할 내용: Pickle 미디어 생성 도구(`music`) 결과물을 사용자 게임(비상업 개인 프로젝트 포함)에 포함해 Vercel Preview·GitHub Pages 등으로 **공개 배포·공유**해도 되는지, 상업적 이용·2차 수정(ffmpeg 트리밍·게인·재인코딩)이 허용되는지, 출처 표시 의무가 있는지.
  - 확인 주체: 승찬님(계정 소유자) 또는 Pickle 운영자/지원 채널. 확인 결과는 이 문서에 기록을 남긴다.
  - 확인 전 처리: **음원(`glitch.mp3`)을 포함한 보호 Preview 게시는 보류**한다. (음원 제외 빌드로 대체하려면 별도 코드 변경·별도 승인이 필요하며 이번 문서 범위 밖.)
  - 참고: SFX 7종은 코드 합성이라 이 게이트 대상이 아니다.

---

## 3. 보호 Preview 게시 시 운영 DB 무연결 조건

### 3-1. 코드·현재 빌드에서 확인된 사실

- **Glitch 기록 DB 저장 차단(이중)**: `src/lib/records.ts:29` `export const GLITCH_DB_ENABLED = false;` · 같은 파일 `:49` `if (record.boss_id === 'glitch' && !GLITCH_DB_ENABLED) return;`. `GlitchBattle.tsx`는 `submitRun`(localStorage 최고 기록)만 호출하고 `saveRecord`(DB)를 호출하지 않는다.
- **그러나 기존 4보스 경로는 env가 있으면 운영 DB에 접근한다**: `TitleScreen.tsx:164` `fetchRecords()`(타이틀 최근 기록, GET) · `BossBattle.tsx:721/761` · `GearKnightBattle.tsx:747/807` · `VoidBattle.tsx:701/766` · `MirrorBattle.tsx:378`의 `saveRecord`(쓰기 POST). `src/lib/supabaseClient.ts`는 `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`가 있을 때만 `createClient`를 만들고, 없으면 `supabase = null`로 모든 DB 경로가 null 가드에서 중단된다.
- **현재 로컬 `dist`(이 문서의 SHA-256 표)**: env 없이 빌드됨 → 번들에 `supabase.co`·`createClient`·`VITE_SUPABASE` **0건**, supabase-js 코드 미포함. `candidateCSyncIdQa`의 전체 host 기록은 `127.0.0.1:4791` 23건뿐·외부 도메인 0·`/rest/v1` 0(`restBlocked` 0). `webLocksRecordsQa` host 기록도 `127.0.0.1:4481` 40건뿐·외부 도메인 0·DB 요청 0.
- **2026-12-21 기존 Preview 사실**: `origin/glitch-v1` 보호 Preview QA에서 DB 쓰기는 0건이었으나 **읽기 GET이 4회(`clock_tower_records`, 200, 타이틀 최근 기록 8건)** 있었다(`docs/GLITCH_V1_PREVIEW_QA_20261221.md` §2). 즉 당시 **Preview 빌드에는 Supabase env가 설정되어 있었고**, 타이틀 기록 읽기 수준에서는 DB에 접근했다. 반면 Vercel 운영환경(`bbs-chrono.vercel.app`)에는 Supabase env가 없어 기록 자리에 env 미설정 안내가 표시됐다(`docs/CHANGELOG.md` 2026-12-22 항목, Beta 6.2.1 라이브 QA에서도 동일). Vercel env·보호 설정은 이번 사이클에서 접근·변경하지 않았으므로 현재 Preview scope의 실제 env 값은 **미검증**이다.
- **결론**: "Preview 환경은 DB와 무연결"이라고 가정할 수 없다. **Preview scope env에 운영 Supabase 프로젝트 값이 들어 있으면**, `GLITCH_DB_ENABLED=false`여도 타이틀 GET과 기존 4보스 저장 POST가 운영 DB로 갈 수 있다. 따라서 게시 전 env 분리 확인·차단 확인이 필수다.

### 3-2. 운영 DB 무연결 조건 (게시 승인 시 지켜야 할 조건)

1. **`GLITCH_DB_ENABLED=false` 유지** — `src/lib/records.ts` 값 변경 0, `GlitchBattle`의 `saveRecord` 호출 0. (현재 충족)
2. **게시 빌드에 운영 Supabase env를 넣지 않는다(env 분리)**. 둘 중 하나를 만족해야 한다.
   - (a) Preview 빌드를 `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` **없이** 빌드 → `supabase = null` → 타이틀 기록 안내만 표시, 모든 DB 요청 0. (현재 로컬 dist가 이 상태)
   - (b) 운영 프로젝트가 아닌 **별도 테스트 프로젝트**를 가리키게 한다(운영 DB 무연결).
   - Vercel Preview scope env가 운영 프로젝트를 가리키고 있고 env 변경이 필요하다면, **Vercel env 변경은 별도 승인 사항**이므로 이 게이트에서 승찬님/운영자 확인 또는 별도 승인을 받는다. (코드로 우회 불가 — 이번 사이클 env 변경 0)
3. **게시 전 로컬 확인**: 게시와 동일한 env 조건으로 빌드해 ① 번들에서 `supabase.co`·`createClient`·`VITE_SUPABASE` 0건(또는 테스트 프로젝트 ref만 존재) ② 호스트 전체 로그 + `/rest/v1/**` 차단 상태 Playwright 스모크에서 외부 도메인 요청 0·`supabase.co` 요청 0·콘솔/페이지 오류 0을 확인한다. env 없이 빌드했다면 타이틀 최근 기록 자리에 "기록을 불러올 수 없습니다(Supabase environment variables are not configured)" 계열 안내가 보이는지 확인한다.
4. **게시 후 보호 Preview 스모크(승인·게시 시점)**: 기존처럼 Vercel Authentication 로그인 세션으로(쿠키 파일은 저장소·문서에 남기지 않고 검증 후 삭제) ① 타이틀 `Beta 6.2.1` + `Glitch v1 Preview · 테스트 후보`·Glitch 3난이도·5보스 로스터 ② Glitch 1판 진행·`glitch.mp3` 200 ③ 전체 요청 host 기록에서 `*.supabase.co`/`/rest/v1/**` 요청 0(쓰기·읽기 모두) ④ 콘솔 오류 0·실패 요청 0 ⑤ Glitch 승패 후 로컬 기록만 저장되는지 확인한다. Preview 빌드에 Supabase env가 남아 있다면 여기서 즉시 중단·롤백한다.
5. **보호 유지**: Vercel Deployment Protection(Vercel Authentication)을 해제·변경하지 않는다. 링크만으로는 로그인 화면이 떠야 한다.
6. **기존 보호 Preview 덮어쓰기 금지**: `origin/glitch-v1`과 그 Preview URL은 건드리지 않는다(§4).

---

## 4. 기존 `origin/glitch-v1`(`6b28a00`) vs 최신 Beta 6.2.1 동기화 후보(`8a9f8e0`) 차이 및 롤백 계획

### 4-1. 기존 보호 Preview (2026-12-21 배포, 유지)

- 브랜치 `origin/glitch-v1` **`6b28a00`** (커밋 메시지: CMD-20261221-007 정합성 보정). 기준: `origin/main` Beta 6.1.0을 병합한 Glitch 1차 구현 + 품질 이식.
- Preview URL: https://bbs-chrono-git-glitch-v1-surerjw.vercel.app/ · Vercel Deployment Protection(Vercel Authentication) 보호 · 검증 배포 `5pkUyKSyf21gMyEew1FeuR28D9bF`(커밋 `cc50678`; canonical URL은 문서 커밋 `3e9d476`을 가리킴) · 상태 Ready.
- 확인된 상태: 타이틀 `Beta 6.1.0` · 글리치 선택·난이도 3종 · PC 보통 34.4초 승리 · 모바일 일시정지/복귀 · 원시 404 2건(미구현 `glitch.mp3` → `mirror.mp3` 폴백) · DB 쓰기 0·읽기 GET 4회(타이틀 최근 기록) · 사람 플레이·실기기·청취 미검증.

### 4-2. 최신 Beta 6.2.1 동기화 후보 (`8a9f8e0`) 차이

- 기준: `origin/glitch-v1`(`6b28a00`, Beta 6.1.0 계보)과 공통 조상 이후 이력이 갈라져 있고, 새 후보는 **`origin/main` `a6d159f`(Beta 6.2.1) + 동기화 커밋 `e3601c8` + 기록 표시 보완 `8a9f8e0`**. `git diff origin/glitch-v1..8a9f8e0` = 348파일 안팎, 그중 `src` 16파일대. `origin/main` 대비 `src`는 Glitch 관련 11파일뿐.
- 주요 기능 차이:

| 영역 | 기존 `origin/glitch-v1` (`6b28a00`) | Beta 6.2.1 동기화+표시 보완 후보 (`8a9f8e0`) |
| --- | --- | --- |
| 베이스 | Beta 6.1.0 | **Beta 6.2.1 라이브(`a6d159f`)** — Beta 6.2.0 Mirror 난이도 상향·불가능 1·2 보완, 60Hz 고정 페이싱, P0-A/P0-B/P1-A/P1-B, 경계① repeat 가드, `vercel.json` rewrite, Supabase 무효 env 가드, localStorage 기록 복구 + **Beta 6.2.1 기록 저장 안정성(Web Locks `ec6b43e`)** |
| Glitch 전투 | v1 (G1·G2·G3·G5, R2·R3·R4·R7, 쉬움·보통·어려움) | 동일 (전투 수치·시간표·공격·난이도·밸런스 **0줄 변경** — 기존 후보 C와 바이트 동일) |
| Glitch 사운드 | 전용 음원 없음 — `glitch→mirror.mp3` 임시 매핑(요청 404 1건 후 폴백) | **전용 BGM `glitch.mp3` 직접 요청(103.4s·1,655,579 bytes) + 전용 SFX 7종**(`glitchCard`·`glitchRule`·`glitchRewindFlip`·`glitchTileCharge`·`glitchTileBlast`·`glitchPacketSignal`·`glitchCounter`). 임시 매핑 제거, `glitch.mp3` 해시 기존 후보 C와 동일 |
| 기록 저장 | Beta 6.1.0 동기 localStorage RMW | **Beta 6.2.1 Web Locks fail-closed 기록 직렬화(main `ec6b43e` 판본 단일 경로, 중복 구현 0)** — 락 안 재읽기·병합, 타임아웃/거부 시 무락 쓰기 금지·pending 유지, '저장 대기 중/이 탭에만 보관 중' 표시, 동일 탭 알림·syncId 경계, 197→200검사(Glitch 3키 포함 전 197검사 유지) |
| 표기 | `Beta 6.1.0` + 글리치 1차 | 우하단 **`Beta 6.2.1`** + **`Glitch v1 Preview · 테스트 후보`** 식별줄, 보스 카드 태그 `Preview`, 선택 시 미리보기 배지. 패치노트 최상단 **`Beta 6.2.1 — Glitch v1 Preview`** 테스트 후보 항목 + 라이브 **`Beta 6.2.1`** 「기록 저장 안정성 개선」 항목 + Beta 6.2.0 이하(미러 문구 로컬 정정 유지). 글리치 보스 카드는 무한모드 기록 영역 숨김(다른 보스 기록 폴백 0). 결과 화면에 생존 시간·`최고 기록 갱신!`/`최고 기록 X`·pending 라벨 표시. |
| DB | `GLITCH_DB_ENABLED=false` (Glitch DB 저장 0, 타이틀 GET은 env 있으면 호출) | 동일 (`GLITCH_DB_ENABLED=false` 유지, `records.ts:29/49`) |
| 4보스 경로 | Beta 6.1.0 | **Beta 6.2.1(`a6d159f`)과 같은 코드**. `origin/main` 대비 다른 `src`는 Glitch 관련 11파일(공용 8 + Glitch 전용 신규 3)뿐 |
| 빌드 | Beta 6.1.0 시절 빌드 | `index-CQQpcCcj.js` `fb53ae98…effc` · css `8f4cd3fa…443a` · html `033c649c…e859` |

- 두 후보 모두 **미출시 후보**이며 Glitch 난이도는 쉬움·보통·어려움 3종만, 불가능·무한·연습 없음, `GLITCH_DB_ENABLED=false`다.
- Beta 6.2.1 동기화 후보가 기존 Preview보다 나은 점: 최신 라이브 Beta 6.2.1과 코드 정합(드리프트 0), 전용 사운드 포함, Web Locks 기록 안정성 포함, `glitch.mp3` 404 0. 다만 **사람 플레이·청취는 여전히 미검증**이다.

### 4-3. 게시 계획 (승인 후에만 실행) 및 롤백

- **게시 방식(안)**: `origin/glitch-v1`을 덮어쓰지 않고, 후보 HEAD(또는 이 문서를 포함한 로컬 문서 커밋)를 **새 원격 브랜치**(예: `glitch-preview-20261223`, 이름은 승인 시 확정)로 push → Vercel이 해당 브랜치용 Preview를 새로 생성(URL 패턴 `bbs-chrono-git-<branch>-surerjw.vercel.app`). 기존 보호 설정(Vercel Authentication)은 그대로 두고 변경하지 않는다. push는 승인과 함께 1회만 한다.
- **게시 전 게이트**: §2 음악 이용 조건 확인, §3 운영 DB 무연결 확인(env 분리 포함). 둘 다 통과해야 게시한다.
- **게시 후**: §3-2 4항의 스모크와 함께 5보스 로스터·Glitch 3난이도·`Beta 6.2.1` + `Glitch v1 Preview · 테스트 후보` 표기·`glitch.mp3` 200·SFX 재생·기록 로컬만·`*.supabase.co` 요청 0·콘솔 0을 기록한다.
- **롤백 계획**:
  1. 게시 전/게시 안 함: 원격 무변경 — 로컬 브랜치/worktree만 폐기하면 원복.
  2. 게시 직후 문제 시: **새 원격 브랜치 삭제**(또는 Vercel 해당 Preview 배포 제거) → 해당 Preview만 사라지고 `origin/main`·라이브·운영 DB·기존 `origin/glitch-v1` Preview는 영향 없음. 기존 Preview(6.2.1 이전 `6b28a00`)는 그대로 유지된다.
  3. (별도 승인 후) 후보를 `origin/main`에 머지한 뒤 문제가 되면: 머지/기능 커밋 revert → Beta 6.2.1 기준선(`a6d159f`/릴리스 `62178a2`)으로 복귀. 기록 저장 키·포맷(`schemaVersion 1`, 최상위 3키 `schemaVersion`·`updatedAt`·`records`)이 동일해 데이터 손실·마이그레이션 없음. Glitch는 `GLITCH_DB_ENABLED=false`라 DB 행이 생기지 않아 DB 롤백 불필요.
- **보존 확인**: 기존 후보 워크트리 — `/workspace/BBS_candidate_c_weblocks`(`be3c893`/코드 `c7e41f3`), `/workspace/BBS_candidate_c_sound` `ce60b77`, `/workspace/BBS_candidate_c_sync` `d370cdd`, `/workspace/BBS_candidate_c` `2d286c9`, 독립 릴리스 후보 `/workspace/BBS_release_weblocks_cmd005`(`a6d159f`)는 수정하지 않는다.

---

## 5. 승찬님 직접 플레이·청취 통합 체크리스트

> 자동 QA(엔진·Playwright)는 사람의 체감을 대신하지 못한다. 현재 **사람 직접 플레이 0판 · 실기기 0회 · 청취 0회**이며 아래 항목은 모두 미검증이다. 항목별로 "괜찮음 / 부족함 / 과함"과 한 줄 메모를 남기면 난이도·사운드 조정 근거가 된다.

### 5-1. 규칙 카드 문구 이해 시간

- 규칙 카드는 창 시작 0f에 1장 표시, **45f(0.75초), 쉬움만 60f(1초)** 후 사라지고 「적용 중」 배지로 바뀐다. 첫 공격 예고는 카드가 사라진 뒤 시작한다(겹침 0%).
- 문구 4종(12자 이내): `R2 탄이 돌아온다` · `R3 탄이 늦게 생긴다` · `R4 바닥이 터진다` · `R7 예고가 길어진다`.
- [ ] 카드를 읽고 이해하기에 0.75초/1초가 충분한가? (특히 어려움 R3·R4)
- [ ] 문구와 실제로 일어나는 일이 바로 연결되는가?
- [ ] 카드가 사라진 뒤 규칙이 바뀐 것을 「적용 중」 배지로 알 수 있는가?

### 5-2. G1 / G2 / G3 / G5 예고–공격 구분

- **G1 띠**: 점멸 25f(2.4Hz) 띠가 경로를 예고 → 판정.
- **G2 왕복**: 가는 선은 실선, 오는 선은 점선 + 도달점 원. 도달 후 12f 정지 뒤 같은 경로로 복귀.
- **G3 타일**: 점선 예고 원(r60 = 폭발 반경) → 충전 링 → 폭발(타일 3×3 중 지정 칸).
- **G5 지연 생성**: 십자+원 예고 위치에서 30f 뒤 생성(예고 원 위치).
- [ ] 각 공격이 **예고만 보고** G1/G2/G3/G5 중 무엇인지 구분되는가?
- [ ] 예고–공격 타이밍이 부당하게 짧거나, 보이는데 맞는 느낌이 있는가?
- [ ] 겹치거나 빠른 연속 공격에서 어느 하나가 가려지지 않는가?

### 5-3. 쉬움·보통·어려움 적절성

| 난이도 | 카드 | 창 길이 | 구성(테스트 고정) | 창 끝 무공격 여유(표별) |
| --- | --- | --- | --- | --- |
| 쉬움 | 60f | 450f | G1·G3(R4) 중심 | 최대 314f(약 5.2초) |
| 보통 | 45f | 450f | 1단계 띠 → `R2 탄이 돌아온다`(G2) → `R4 바닥이 터진다` → `R3 탄이 늦게 생긴다`(G5) | 최대 314f(normal-1) · normal-3 193f |
| 어려움 | 45f | 480f | `R2`(G2 2발+띠 3) → `R3`(G5 3발+띠×2) → `R4`(타일 3칸+띠×2) → `R7`(띠 3개×3, 예고 +15f) | 최대 219f(hard-1) · 최소 85f(hard-2) |

- 반격 창: 보통 4.5초(쉬움 5초). 승리 후 다음 단계로.
- [ ] 쉬움은 패턴을 익히기에 적절한가?
- [ ] 보통의 공격 사이 대기(창 끝 여유 최대 약 5초)가 길게 느껴지지 않는가? 이동이 필요한가?
- [ ] 어려움 4단계 카드 4종을 각 한 번 경험했을 때 도전감이 적절한가?

### 5-4. 전용 BGM — 분위기·루프 이음매

- `glitch.mp3`: 2026-12-23 Pickle `music` CLI로 만든 오리지널 인스트루멘털(다크 아케이드 보스전, 비트크러시드 아르페지오·데이터 패킷 신호·서브 베이스 펄스·전자 드럼, 약 1분 45초), 후처리 후 **103.400초**, 루프 재생. 음량 −15.9 LUFS·True Peak −1.6 dBFS(다른 5트랙과 같은 범위).
- [ ] Glitch 전투 분위기와 맞는가? ("규칙이 바뀌는 보스" 느낌)
- [ ] 다른 보스 BGM과 음량·질감이 균형 있는가?
- [ ] 103.4초를 몇 번 반복해 들었을 때 루프 이음매(끝→처음, 약 0.2초 정적)에서 끊김·클릭·단절감이 느껴지는가? (필요 시 승인 후 구간·페이드만 조정)

### 5-5. 전용 SFX 7종 — 신호 구분·묻힘/거슬림

| # | SFX | 언제 | 소리 요약 |
| --- | --- | --- | --- |
| 1 | 규칙 카드 등장 `glitchCard` | 창 시작·카드 표시 | square 880 + triangle 1318Hz 두 번 상승 삑 |
| 2 | 규칙 적용 `glitchRule` | 카드 사라지고 「적용 중」 | 1480→1245→988Hz 3연 하강 + 스윕/노이즈 |
| 3 | G2 방향 전환 `glitchRewindFlip` | G2가 되돌아가는 순간 | 1560→760 + 760→1560Hz 되감기 |
| 4 | G3 충전 `glitchTileCharge` / 발동 `glitchTileBlast` | 타일 점멸 뒤 충전 링 / 폭발 순간 | 상승 triangle 520→1480Hz / 저역 몸통 + 1760→620Hz + 파편 |
| 5 | G5 생성 직전 `glitchPacketSignal` | G5 생성 6f 전 | 1480Hz 32ms 삑 두 번 |
| 6 | 반격 `glitchCounter` | 반격 성공 | 두 토막 뒤 659Hz·1318Hz 5도로 해소 |

- [ ] 7종이 서로 구분되는가? 특히 카드 등장/규칙 적용/G5 신호 / G3 충전/발동.
- [ ] BGM·다른 효과음에 묻혀서 안 들리는 신호가 있는가?
- [ ] 반복 청취 시 거슬리거나 소리가 큰 항목이 있는가?
- [ ] 스피커(특히 휴대폰)에서 들리는가? — 450~2,600Hz 중고역 중심이지만 실기기 확인 필요.
- [ ] 음소거·효과음 OFF·무음 모드에서도 게임에 문제없는가?

### 5-6. 모바일 조이스틱·버튼·화면 배치 (시각 신호만으로 회피 가능한지 포함)

- [ ] Android 실기기 세로(360×640·390×844 등)와 가로에서 카드·배지·캔버스·조이스틱·버튼이 잘리거나 겹치지 않는가?
- [ ] 조이스틱·반격 버튼 조작이 편한가? (손가락에 예고가 가려지지 않는가?)
- [ ] **소리를 끄고(시각 신호만으로)** G1·G2·G3·G5 예고를 확인하고 회피할 수 있는가? (오디오는 연출 전용 — 판정·예고 시간은 소리로 바뀌지 않는다)
- [ ] 2.4Hz 점멸(띠·타일)에서 어지럽거나 판독이 어려운가? (색맹 포함 — 문구·점선·도형만으로 구분되는가?)

### 5-7. 결과·기록 확인 (Beta 6.2.1 Web Locks 포함)

- [ ] 승리/패배 화면에 카드·배지·규칙 표시가 남지 않는가?
- [ ] Glitch 승패 후 기록이 로컬에만 저장되는가(DB 미연결)? 결과 화면에 생존 시간·`최고 기록 갱신!`/`최고 기록 X`·`저장 대기 중`/`이 탭에만 보관 중` 표시가 상황에 맞게 뜨는가?
- [ ] 새로고침 후 Glitch 최고 기록이 유지되는가? 기존 4보스 최고 기록·형식이 그대로인가? 글리치 보스 카드에 다른 보스 기록이 보이지 않는가?
- [ ] **패배 결과 화면**에서도 `생존 시간`·`최고 기록 X` 표시가 정상인가? (승리·패배 공통 오버레이 구조로 구현했으나 패배 화면은 자동 QA에서 독립 검증하지 않음 — CMD-012에서 사람 플레이 체크리스트 유지 요청)

---

## 6. 게시 전 체크리스트 (승인 게이트)

- [x] Beta 6.2.1 동기화 후보 코드·빌드 동결(코드 `e3601c8` → CMD-011 `8a9f8e0`, `src/` diff 11파일·공격/난이도 0줄) 및 자산 SHA-256 정리(§1)
- [x] AI 생성 음악 이용 조건 확인 결과 정리(§2) — **미확인 = 게이트**
- [x] 운영 DB 무연결 조건·확인 절차 정리(§3) — **Preview env 분리 확인 = 게이트**
- [x] 기존 `origin/glitch-v1`(`6b28a00`) vs Beta 6.2.1 후보(`8a9f8e0`) 차이·롤백 계획 정리(§4)
- [x] 승찬님 직접 플레이·청취 통합 체크리스트 정리(§5)
- [x] 로컬 검증: typecheck·eslint 0 errors·24스위트 7,267검사·frame-pacer 64/64·build·`candidateCSyncIdQa` 32/32·`webLocksRecordsQa` 45/45 · CMD-010 스모크(12/12·34/34·44/44) · CMD-011 기록 표시 보완(prefix 재현 7/7 → verify 47/47) (§1)
- [x] GPT CMD-20261223-011 최종 검수 합격 · CMD-20261223-012 최종 후보(`8a9f8e0`) 확정 · `LOCAL_DEVELOPMENT_COMPLETE`/`TECHNICAL_QA_COMPLETE`/`PREVIEW_PUBLISH_APPROVAL_PENDING`/`USER_PLAYTEST_PENDING` 전환. 신규 결함·사용자 피드백 없는 한 추가 코드 수정·불필요 QA 반복 금지
- [ ] **승찬님 승인**: 최신 Glitch 통합 후보(Beta 6.2.1 동기화) 보호 Preview 게시(새 원격 브랜치 push)
- [ ] 음악 생성 도구(`music`) 결과물 게임 배포·공유 이용 조건 확인(승찬님/운영자) — 미확인이면 음원 포함 게시 보류
- [ ] Preview scope Supabase env 분리/무연결 확인(필요 시 Vercel env 변경 별도 승인)
- [ ] 게시 후 보호 Preview 스모크(5보스 로스터·Glitch 3난이도·`Beta 6.2.1` + Preview 배지·`glitch.mp3` 200·SFX·기록 로컬만·`*.supabase.co` 요청 0·콘솔 0) 및 결과 기록
- [ ] 미검증 표기 유지 — 보스 완료·정식 출시는 승찬님 직접 플레이 후 별도 판정

---

## 7. 미검증·한계 (완료 표기 안 함)

- 사람 직접 플레이 0판 · 청취 0회 · Android/iOS 실기기 0회 · Firefox/WebKit(로컬 바이너리 없음) · 물리 120/144Hz · 색맹 판독 · 복수 시각 효과 합성 광과민성 · 10분 단일 생존: **미검증**.
- 자동 검증(glitchBoss 627검사·glitchDraft 862검사·soundBgm 129검사·recordsWebLocks 200검사·Playwright QA 32/32·45/45)은 사람 플레이·청취·안전을 대신하지 않는다.
- 이번 P1 동기화에서 Glitch 전투 엔진·공격·난이도 코드는 기존 후보 C와 바이트 동일하므로 CMD-20261223-001~004의 Glitch 전투·사운드 심화 QA 결과를 근거로 재사용했고, 새 경계(타이틀·패치노트·5보스 로스터·Web Locks 다중 탭)만 이번 빌드에 대해 실행했다.
- 운영 env 포함 빌드의 스모크·실제 Vercel Preview 스모크: 미실시(게시 승인 후).
- Vercel Preview scope의 현재 env 설정·보호 설정: 접근·변경하지 않아 **미검증**(2026-12-21 Preview에서는 DB GET 4회가 관측됨).
- Glitch 패배 결과 화면의 최고 기록 표시는 승리·패배 공통 오버레이 구조로 구현했으나 자동 QA에서 패배 화면만 따로 독립 검증하지 않았다 → 사람 플레이 체크리스트(§5-7) 항목으로 유지.
- 음악 생성 도구의 모델·제공자·이용 약관: **미확인**.
- 자동 재시도 소진 후 자연 이벤트 전까지 Web Locks pending은 메모리에만 유지(새로고침/탭 종료 시 소멸 가능) — Beta 6.2.1 라이브와 동일 한계.

---

## 8. 변경 이력

- 2026-12-23: CMD-20261223-007 P1로 신규 작성(문서·패키지 정리만, 코드 0줄). 상태 `PREVIEW_PUBLISH_PREP_COMPLETE`(게시 승인·게이트 대기).
- 2026-12-23: **CMD-20261223-009 P1·P2** — Glitch 통합 후보를 Beta 6.2.1(`a6d159f`) 기준 새 격리 후보 `tmp/candidate-c-glitch-621-sync-20261223`(코드 `e3601c8`)로 동기화. 해시·`origin/main` 대비 차이(11파일)·검증 결과(7,267검사·32/32·45/45) 갱신, 게이트·체크리스트 유지. 기존 후보 C(`be3c893`) 보존 변경 0.
- 2026-12-23: **CMD-20261223-010 최종 통합 스모크 + CMD-20261223-011 기록 표시 정합성 보완** (코드 `8a9f8e0`). 같은 빌드에서 Glitch 보통 완주(30.8초 victory)·재도전 초기화·pause/resume·`glitch.mp3` 200/디코드/loop·로컬 기록 저장·새로고침 복원·DB 0 통과. GPT 판정에 따라 TitleScreen `bestFor` glitch 폴백 제거·글리치 카드 무한 기록 영역 숨김 + Glitch 결과 화면 생존 시간·최고 기록 표시를 추가(공격·난이도·밸런스·BGM/SFX 0줄). 수정 전 재현(prefix 7/7) → 수정 후 verify 47/47, 최종 해시 `index-CQQpcCcj.js` `fb53ae98…effc`·html `033c649c…e859`, 재검증 `candidateCSyncIdQa` 32/32·`recordsIntegrityQa[glitch]` 12/12·`battleLifecycleQa[glitch]` 34/34·`test:records` 91·`test:records-weblocks` 200.
- 2026-12-23: **GPT CMD-20261223-011 최종 검수 합격 · CMD-20261223-012 최종 후보 확정**(최종 코드 `8a9f8e0`, 최종 문서·증거 `3abf025`). 상태 `LOCAL_DEVELOPMENT_COMPLETE`/`TECHNICAL_QA_COMPLETE`/`PREVIEW_PUBLISH_APPROVAL_PENDING`/`USER_PLAYTEST_PENDING`로 전환, 승인된 범위 내 개발·기술 QA 종료. 최종 후보·빌드 해시·롤백 자료 보존, 신규 결함/피드백 없으면 추가 코드 수정·QA 반복 금지. 패배 결과 화면 표시는 사람 플레이 체크리스트 항목 유지(§5-7).
