# Glitch 음원 제외·DB 무연결 보호 Preview 준비 (로컬 격리·미배포 · CMD-20261223-013 반영)

- 작성: 2026-12-23~24 (Asia/Seoul) · CLOCK TOWER 개발·QA 담당 피클
- 지시: 승찬님 `#7532` — "AI 음원 게이트 통과 전까지 glitch.mp3만 제외한 DB 무연결 Glitch 보호 Preview 게시를 준비해 주세요."
- 상태: **`LOCAL_PREP_COMPLETE` / `TECHNICAL_SMOKE_PASS` / `GPT_REVIEW_PASSED`(CMD-20261223-013 최종 검수 게시 준비 합격) / `PUBLISH_APPROVAL_REQUEST_READY`(CMD-20261224-001)** — 원격 push·Preview 게시·Vercel env 변경·Supabase 접근 0회. GPT 최종 판정: *"승찬님께 보호 Preview 게시에 대한 1회 승인 요청을 올려도 돼. 추가 필수 로컬 코드 수정은 요구하지 않을게. 다만 실제 push 직전에는 신규 Preview에도 보호 설정이 적용되는지 확인해야 해."*
- worktree: `/workspace/BBS_preview_glitch_noaudio` · 브랜치 **`glitch-preview-20261223`**
- 기준: **`origin/main` `a6d159f`**(Beta 6.2.1 라이브) 에서 새로 시작한 깨끗한 게시 전용 브랜치 — 코드 커밋 **`beabe57`** + 문서·증거 커밋(이 문서 포함). **`glitch.mp3`를 포함했던 이력(구 6e327b2·c0fa943 계보)은 병합하지 않았다** — 구 이력은 로컬 `tmp/glitch-preview-oldhistory-20261223`(6e327b2 → 48ca68a)에만 보존, 원격 전송 대상 아님.
- 보존(변경 0): `/workspace/BBS_candidate_c_621` (`c0fa943`, 최종 코드 `8a9f8e0`), 다른 후보 워크트리, `origin/main`, `origin/glitch-v1`, 기존 보호 Preview, Vercel env/보호, Supabase 운영 DB·과거 기록.

---

## 1. CMD-20261223-013 반영 — 게시 전 필수 안전성 보완

### 1-1. P0-A. Git 이력에서도 미승인 음원 완전 제외 (깨끗한 게시 전용 브랜치)
- 이전 보고(6e327b2)는 `glitch.mp3`가 포함된 c0fa943에서 분기해 삭제한 방식이라, push 시 이전 커밋의 음원 객체가 원격으로 전송될 수 있었다 → **폐기(로컬 보존만)**.
- 새 `glitch-preview-20261223`는 **`origin/main` `a6d159f`에서 새로 생성**하고, 음원 제외 최종 트리(코드·테스트·스크립트·문서)만 **단일 코드 커밋 `beabe57`**으로 올렸다. 부모는 `a6d159f`뿐이며 구 후보 커밋은 조상에 없다.
- **Git 객체 감사(최종 — 문서 커밋 포함, 브랜치 `glitch-preview-20261223` HEAD 기준)**:
  - `origin/main`(`a6d159f`)..브랜치 = 커밋 **2개**(코드 `beabe57` + 문서·증거 커밋) · `origin/main` 대비 신규 Git 객체 **124개** · `glitch.mp3` 경로 **0** · 알려진 blob 도달 **0** · 신규 `.mp3`·압축 객체 **0**.
  - `git log --oneline origin/main..glitch-preview-20261223` = `beabe57` 1개.
  - `git merge-base --is-ancestor 6e327b2 glitch-preview-20261223` = **NO**.
  - `git rev-list --objects glitch-preview-20261223 --not origin/main | grep -i glitch.mp3` = **0건**.
  - 알려진 `glitch.mp3` Git blob ID `028e9296bc3f1b6453015b8611a97c6df9197391`(원본 1,655,579B, SHA-256 `60f6547b…9087`)이 브랜치 도달 이력에 **0건**.
  - 브랜치 새 객체에 `.mp3` 신규 객체 **0건** — 트리 내 mp3는 `origin/main`에 이미 있는 `chrono`·`gearknight`·`mirror`·`title`·`void` 5트랙뿐.
  - (참고: blob `028e9296…`는 로컬 구 이력 브랜치 `tmp/glitch-preview-oldhistory-20261223`에만 남아 있으며, 게시 대상 브랜치에서 도달 불가 → push 대상 아님.)

### 1-2. P0-B. Preview 전용 **DB 강제 비활성화** (환경변수 주입과 무관)
- `src/lib/supabaseClient.ts`를 게시 전용 브랜치에서 최소 수정:
  - `PREVIEW_DB_FORCE_DISABLED = true` · `PREVIEW_DB_NOTICE = '테스트 Preview · 기록은 이 기기에만 저장됩니다'`.
  - `export const supabase: SupabaseClient | null = null;` — **`@supabase/supabase-js`는 타입 전용 import만 남기고 `createClient`를 아예 호출하지 않는다.** `import.meta.env.VITE_SUPABASE_*`도 읽지 않는다.
  - 모든 DB 경로(`records.ts` `saveRecord`/`fetchRecords`, `auth.ts` `ensureSession`/`getCurrentUser`/`loadMyProfile`/`saveNickname`/`syncBestRecords`, `MirrorBattle.tsx` 저장)는 `supabase === null` 가드에서 멈춘다 → Supabase 클라이언트 생성 0회 · 타이틀 기록 조회 0 · 5보스 결과 저장 DB 요청 0 · 인증·세션·동기화 요청 0.
  - 환경변수 주입만으로 해제되지 않으며, 이 브랜치의 코드를 되돌려야만 풀린다(라이브 `origin/main`에는 이 차단이 없다).
- `src/components/TitleScreen.tsx`: DB 미연결로 서버 기록을 못 불러온 자리에 **`테스트 Preview · 기록은 이 기기에만 저장됩니다.`** 안내와 `서버 전투 기록 조회는 이 Preview에서 꺼져 있습니다(DB 무연결).` 문구를 표시(기존 오류 상세 노출 제거).
- `tests/auth.test.ts`: 가짜 env를 주입해 번들해도 **가짜 클라이언트 생성 0개 · `supabase === null` · 강제 차단 플래그 true**를 확인하도록 갱신(67→**68검사**), `authStateFrom(..., true)`는 이 브랜치에서 `unavailable`로 수렴함을 명시.
- `GLITCH_DB_ENABLED = false`(`src/lib/records.ts:29`·`:49`)와 Glitch 전투 코드는 `c0fa943`과 동일 — Glitch 패턴·난이도·밸런스 0줄, 기존 4보스·Mirror 밸런스·Web Locks·기록 산식/형식 0줄.

### 1-3. 음원 제외·식별 문구·SFX (이전 보고 유지)
- `public/audio/` — `glitch.mp3` **없음**(트리에 존재한 적 없음). 기존 5트랙만.
- `src/game/sound.ts` — `BGM_TEMP_ASSET = { glitch: 'mirror' }`: Glitch BGM을 첫 요청부터 `mirror.mp3`로 임시 매핑(논리 트랙 ID `glitch`·desired·token·설정 유지, `glitch.mp3` 요청 0·404 0). **전용 WebAudio SFX 7종은 코드 합성 그대로 유지(0줄 변경).**
- `TitleScreen.tsx`·`PatchNotesModal.tsx` — 타이틀 우하단·글리치 선택 배지·패치노트 최상단 사운드 항목에 **`음원 제외 테스트 Preview (임시 BGM 폴백)`** 식별 문구. 기존 `Beta 6.2.1` + `Glitch v1 Preview · 테스트 후보` 표기 유지.
- `tests/soundBgm.test.ts` — 음원 제외 기대값(129→**130검사**), `scripts/candidateCSyncIdQa.mjs` 문구 갱신(33검사), 신규 `scripts/glitchPreviewNoAudioQa.mjs`(**27검사**).
- `src/`의 `origin/main`(`a6d159f`) 대비 차이 = Glitch v1 관련 11파일 + `supabaseClient.ts` 1파일 = **12파일** (`App.tsx`, `BossPortrait.tsx`, `PatchNotesModal.tsx`, `TitleScreen.tsx`, `sound.ts`, `types.ts`, `bestRecords.ts`, `records.ts`, `supabaseClient.ts` + 신규 `GlitchBattle.tsx`, `glitchBoss.ts`, `glitchRender.ts`). 기존 4보스 전투·보스·렌더 파일은 `a6d159f`와 바이트 동일.

---

## 2. 로컬 검증 결과 (2026-12-24 00:0x KST · 원격/DB 접근 0)

| 항목 | 결과 | 근거 |
| --- | --- | --- |
| `npm run typecheck` | 통과 | 작업 로그 |
| `npx eslint src` | **0 errors**, 기존 warning 1(`BossBattle.tsx:1234` exhaustive-deps) | 작업 로그 |
| `npm test` | **24스위트 7,269검사 전체 통과** — auth **68** · soundBgm **130** · glitchBoss 627 · glitchDraft 862 · recordsIntegrity 91 · recordsWebLocks 200 · mirrorEdge 490 등 | `/workspace/tmp-preview-noaudio-clean-test.log` |
| env 없는 빌드 | `env -u VITE_SUPABASE_URL -u VITE_SUPABASE_ANON_KEY npm run build` 성공 (vite 7.3.7 · 1674 modules) | `/workspace/tmp-preview-noaudio-build-envfree.log` |
| **가짜 env 주입 빌드** | `VITE_SUPABASE_URL=https://fake-preview.supabase.co VITE_SUPABASE_ANON_KEY=fake-anon-key npm run build` 성공 — **산출물이 env 없는 빌드와 바이트 동일**(`diff -rq` 차이 0) | `/workspace/tmp-preview-noaudio-build-fakeenv.log` |
| `dist/audio/` | `chrono.mp3`·`gearknight.mp3`·`mirror.mp3`·`title.mp3`·`void.mp3` 5트랙만 — **`glitch.mp3` 없음** | 현물 확인 |
| 번들 위생(env 없는 빌드·가짜 env 빌드 **둘 다**) | `supabase.co` 0 · `createClient` 0 · `VITE_SUPABASE` 0 · `service_role` 0 · `@supabase` 0 · `supabase-js` 0 · 가짜 값(`fake-preview`·`fake-anon-key`) 0 | `grep -o -F` 카운트 |
| 번들 문자열(공통) | `Beta 6.2.1` 5 · `Beta 6.2.0` 1 · `Glitch v1 Preview` 3 · `음원 제외 테스트 Preview (임시 BGM 폴백)` 3 · `테스트 Preview · 기록은 이 기기에만 저장됩니다` 1 · `glitch.mp3` 3(문자열만, 요청 0) · `mirror.mp3` 3 · SFX 7종 이름 각 5 | 같은 확인 |
| **Playwright 스모크** `scripts/glitchPreviewNoAudioQa.mjs` (env 없는 빌드) | **27/27 통과** | `docs/data/glitch-preview-noaudio-20261223/env-free/result.json` + 스크린숏 6장 |
| **Playwright 스모크** (가짜 env 주입 빌드) | **27/27 통과** — env 없는 빌드와 동일 결과 | `docs/data/glitch-preview-noaudio-20261223/fake-env/result.json` + 스크린숏 6장 |
| `scripts/candidateCSyncIdQa.mjs` (env 없는 빌드 / 가짜 env 빌드) | **33/33 · 33/33** — 타이틀·패치노트·5보스·기존 4보스 인트로·외부 도메인 0·`/rest/v1` 0·콘솔 0 | `docs/data/glitch-preview-noaudio-20261223/{identify-env-free,identify-fake-env}/` |

- 스모크 27검사 내용: 타이틀 `Beta 6.2.1` + `Glitch v1 Preview · 테스트 후보` + `음원 제외 테스트 Preview (임시 BGM 폴백)` + `테스트 Preview · 기록은 이 기기에만 저장됩니다` · 패치노트 음원 제외 항목·SFX 7종 코드 합성 명시 · 5보스 로스터 · 글리치 3난이도 · **Glitch 전투 진입·진행(clock 92, stage 1)** · BGM `title.mp3 → 200`, **`mirror.mp3 → 200`** · **`glitch.mp3` 요청 0** · audio 404 0 · **외부 도메인 0 · `*.supabase.co` 0 · `/rest/v1` 0** · 콘솔/페이지 오류 0 · 실패 요청 0 · **요청 host는 `127.0.0.1:PORT`뿐**.
- 스크린숏 확인: 타이틀·글리치 선택 배지 2종·최근 전투 기록 자리에 `테스트 Preview · 기록은 이 기기에만 저장됩니다.` 표시.

---

## 3. 최종 자산 SHA-256 (코드 커밋 `beabe57` · env 없는 빌드 = 가짜 env 빌드와 바이트 동일)

| 파일 | 크기 | SHA-256 |
| --- | --- | --- |
| `dist/assets/index-D-Ce4Npu.js` | 545,265 bytes | `627b11281620fea03eaf554d5fa7d34246d038b4ddd5461e7ffd644101ad0594` |
| `dist/assets/index-DTIuqY5J.css` | 38,329 bytes | `b114c86dd7b3aec547541f50eea677d01895f7bb165e166c67c9ec20de105926` |
| `dist/index.html` | 1,745 bytes | `fafe15f64c3195727af2a25c4f4aa32666548352bf337793c74c4d7c8732de35` |
| `dist/audio/chrono.mp3` | 1,393,101 bytes | `244c7506dcecbdba246987e489c21ddba729146ab21e52fd2fa3a809e5cb3f0f` |
| `dist/audio/gearknight.mp3` | 1,393,101 bytes | `26bad07eebf03fa167e090926fd44a2a2007cecbb3f8c619eab58ca0d1f99bc7` |
| `dist/audio/mirror.mp3` | 192,827 bytes | `6f21a8cb55dbe7d4bd937e58c2dd22bd502b1610c21382592766168142fdc32a` |
| `dist/audio/title.mp3` | 1,393,101 bytes | `280d1dba31dd433e830372094cb8b717633e318423fcb2c26df9b53e5d31fc06` |
| `dist/audio/void.mp3` | 2,148,765 bytes | `649d59566076ba9baa84ae062b76b8fcef57004b01a2d36b6d47d47c2969334a` |
| `dist/favicon.svg` | 2,753 bytes | `40ca1dc21a85c75022ad9932d68213aeaedd426a1632a20dc6b08eddfa6efc30` |
| `dist/og-image.png` | 1,080,910 bytes | `8fcd500557ff74bdda91cd1152bba828b55eb356022d67c8d7767ae21b7818bc` |

- `dist/audio/` 목록: `chrono.mp3`, `gearknight.mp3`, `mirror.mp3`, `title.mp3`, `void.mp3` — **`glitch.mp3` 0건**. 기존 5트랙 해시는 라이브 Beta 6.2.1과 동일.
- 빌드 시각 2026-12-24 00:02 KST. env 없는 빌드와 가짜 env 주입 빌드의 `dist/` 전체가 바이트 동일.

---

## 4. 운영 DB 무연결 — 코드 수준 강제 차단으로 보장

1. **`src/lib/supabaseClient.ts`**: `supabase = null` 고정(`PREVIEW_DB_FORCE_DISABLED = true`, `@supabase/supabase-js` 타입 전용 import, env 미참조) → 환경변수 유/무·가짜 값 모두 클라이언트 생성 0회.
2. **모든 DB 경로 null 가드 확인**: `records.ts`(`saveRecord`/`fetchRecords`), `auth.ts`(`isAuthAvailable` → `AUTH_ENABLED && supabase !== null` → false; 모든 함수 `if (!supabase) return`), `MirrorBattle.tsx`(`if (MIRROR_DB_ENABLED && supabase)`). 다른 파일에서 `supabase`/`createClient` 직접 사용 0건.
3. **`GLITCH_DB_ENABLED = false` 유지**(`records.ts:29`·`:49`), `GlitchBattle.tsx`는 `saveRecord` 미호출(로컬 `submitRun`만).
4. **검증**:
   - 단위: `tests/auth.test.ts`가 가짜 env(`VITE_SUPABASE_URL=https://fake.local`, `VITE_SUPABASE_ANON_KEY=fake`)를 주입해 번들해도 `fakeSupabaseCreated().length === 0`·`supabase === null` 확인. 나머지 `npm test` 24스위트 7,269검사 전체 통과(로컬 기록·Web Locks 정상).
   - 빌드: env 없는 빌드와 가짜 env 주입 빌드 **바이트 동일**, 번들에 `supabase.co`/`createClient`/`VITE_SUPABASE`/가짜 값 **0건**.
   - 런타임: 두 빌드 모두 Playwright 스모크 27/27 — 타이틀·글리치 전투·기존 4보스 인트로까지 요청 host `127.0.0.1`뿐, `*.supabase.co` 0·`/rest/v1` 0·콘솔 0.
   - 타이틀 기록 자리에 `테스트 Preview · 기록은 이 기기에만 저장됩니다.` 표시.
5. **Vercel 원격 빌드**: 이 환경에 Vercel CLI·`.vercel/` 연결·토큰이 없어 Preview scope env 유무는 여전히 확인 불가하지만, 이 브랜치는 env가 주입돼도 코드가 클라이언트를 만들지 않으므로 **원격 Preview에서도 운영 DB 무연결이 코드 수준에서 보장된다**(Vercel env 변경 0).

---

## 5. 게시 절차(승인 후에만 실행) · 롤백

### 5-1. 승찬님 1탭 승인 요청 문구 — GPT CMD-20261224-001 확정 (요청 가능)
> **Glitch v1 보호 Preview 게시 승인 요청** (대상 코드 커밋: `beabe57`)
> - 게시 범위: Glitch 쉬움·보통·어려움 난이도 · 공격 패턴 4종·규칙 카드 4종 · 기존 Mirror BGM 임시 사용 · Glitch 전용 SFX 7종 · Web Locks·로컬 최고 기록 저장
> - 안전 조건: 미승인 `glitch.mp3` 및 해당 Git 객체 제외 · Supabase 운영 DB 연결 강제 차단 · 신규 브랜치와 신규 보호 Preview만 생성 · 기존 라이브 및 기존 Preview 변경 없음 · Vercel 환경변수·보호 설정 변경 없음 · 문제 발생 시 신규 배포 및 브랜치에 한해 철회.
> - 참고: GitHub 공개 브랜치의 소스 공개와 Vercel 게임 실행 페이지의 접근 보호는 서로 별개입니다. 신규 Preview가 자동으로 보호되는지 확인할 수 없다면 push를 보류하고 승찬님 또는 Vercel 프로젝트 관리자의 확인을 받겠습니다.
> 위 범위의 게시를 승인해 주세요.

### 5-2. 게시 명령 (예정 — 아직 실행 0)
1. 승인 후 최종 재확인: `git status`(clean) · `git log --oneline -3`(코드 `beabe57` + 문서 커밋) · `.env*` 없음 · `git rev-list --objects glitch-preview-20261223 | grep -i glitch.mp3` 0 · `git ls-remote --heads origin glitch-preview-20261223`(원격 브랜치 미존재 확인).
2. **신규 브랜치만 일반 push**: `git push -u origin glitch-preview-20261223` (force 없음, 태그 push 없음; `tmp/glitch-preview-oldhistory-20261223`는 push하지 않음). `origin/main`·`origin/glitch-v1` 변경 없음.
3. Vercel이 `glitch-preview-20261223`용 Preview를 자동 생성. **기존 Preview 보호 설정(Vercel Authentication)이 신규 배포에도 적용되는지** 배포 화면에서 확인(보호 설정 변경 0).
4. 배포 ID·커밋 SHA(`beabe57` + 문서 커밋)·빌드 자산(해시 `index-D-Ce4Npu.js` 등) 확인.
5. 보호 Preview 스모크(승인 세션, 쿠키 저장·커밋 금지): 타이틀 표기 4종(`Beta 6.2.1`·`Glitch v1 Preview · 테스트 후보`·`음원 제외 테스트 Preview (임시 BGM 폴백)`·`테스트 Preview · 기록은 이 기기에만 저장됩니다`) · 글리치 3난이도 · Glitch 1판 진행 · **`mirror.mp3` 200** · **`glitch.mp3` 요청 0** · **`*.supabase.co`/`/rest/v1` 요청 0** · 콘솔 오류 0.
6. 실제 배포 스모크에는 DB 요청 차단을 걸더라도 요청 시도 자체를 별도로 계측한다. 모든 검증이 정상일 때만 승찬님께 플레이 링크를 전달하고, 결과를 `docs/GLITCH_PREVIEW_NOAUDIO_PUBLISH_20261224.md`에 기록.
7. 신규 Preview가 자동으로 보호되는지 확인할 수 없다면 **push를 보류**하고 승찬님 또는 Vercel 프로젝트 관리자 확인을 받는다.

### 5-3. 롤백 (문제 발견 시)
- 링크 공유 중지 후 **신규 배포만 철회/삭제**(Vercel 대시보드의 해당 Deployment 삭제 — 브랜치 삭제만으로 모든 배포 산출물이 제거된다고 가정하지 않음) + **원격 브랜치 삭제** `git push origin --delete glitch-preview-20261223`.
- 기존 `origin/main`·라이브(GitHub Pages·`bbs-chrono.vercel.app`)·기존 `origin/glitch-v1` Preview·Vercel 프로젝트 설정·운영 DB는 영향 없음.
- Glitch는 DB 저장 0(`GLITCH_DB_ENABLED=false` + 클라이언트 null)이라 DB 행·롤백 불필요. 라이브 저장 형식·키 변경 0.
- 승찬님 승인 요청에는 "문제 시 신규 배포·브랜치에 한해서 철회 조치" 권한을 함께 명시한다.

---

## 6. 미검증·한계 (완료 표기 안 함)

- 사람 직접 플레이 0판 · 청취 0회(`glitch.mp3` 제외라 SFX 7종 코드 합성만) · Android/iOS 실기기 0회 · Firefox/WebKit 미검증.
- Vercel Preview scope의 Supabase env 실제 값·보호 설정 적용: 로컬 확인 불가(코드 강제 차단으로 env 주입 영향은 0임을 로컬에서 입증).
- 실제 Vercel Preview 게시·보호 Preview 스모크: 미실시(승인 후).
- Glitch 패배 결과 화면 최고 기록 표시 등 기존 미검증 항목은 `docs/GLITCH_PREVIEW_PUBLISH_PREP_20261223.md` §5~§7의 체크리스트 그대로 유지.
- AI 생성 음악(`glitch.mp3`) 배포 이용 조건 게이트는 이 Preview에서 음원을 제외해 우회했을 뿐 해결된 것이 아니다 — 음원 포함 정식 후보(`8a9f8e0`)의 게시 전 게이트는 그대로 유효.
- 기존 음원 포함 기준 QA 스크립트 3종(`soundBgmQa.mjs`·`glitchSoundLifecycleQa.mjs`·`glitchSoundMixQa.mjs`)은 과거 자산 그대로이며 이 브랜치에서 실행 대상이 아니다(원음원 후보 `BBS_candidate_c_621`에서 유효).

---

## 7. 변경 이력

- 2026-12-23: `#7532` 지시로 1차 로컬 준비(구 브랜치 6e327b2 — c0fa943 분기·glitch.mp3 삭제) → GPT CMD-20261223-013 사전 검수: 로컬 기능 검증 합격, **P0-A Git 이력 음원 제외·P0-B Preview DB 강제 비활성화** 보완 필요 판정.
- 2026-12-24: **GPT CMD-20261223-013 최종 검수 게시 준비 합격 · CMD-20261224-001 보호 Preview 게시 승인 요청 가능 판정**(추가 로컬 작업 없음).
- 2026-12-24: **CMD-20261223-013 반영** — `origin/main` `a6d159f` 기반 깨끗한 게시 전용 브랜치 `glitch-preview-20261223` 재구성(코드 커밋 `beabe57`·구 이력은 로컬 `tmp/glitch-preview-oldhistory-20261223` 보존), `supabaseClient.ts` 강제 DB 차단(`supabase = null`·`createClient` 0), 타이틀 DB 무연결 안내, auth 테스트 갱신(68검사). 전체 7,269검사·env-free/fake-env 빌드 바이트 동일·스모크 27/27×2·식별 QA 33/33×2 통과. Git 객체 감사: 새 이력에 `glitch.mp3` 경로·blob 0. 원격 push·게시 0.
