# Beta 6.3.2 출시·라이브 배포 기록 — CMD-20261225-002 / CMD-20261225-003 (2026-12-25, 자율 배포)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 지시: `CMD-20261225-002`(P0~P4 PatchNotesModal 동적 로딩) → GPT 기술 검수 `TECH_QA_ACCEPTED` → `CMD-20261225-003` P0 최종 접근성 경계 확인 → **자율 배포**(승찬님 `#8182` 위임, 추가 승인 없이 진행)
- 기준 라이브(직전 정상 롤백 기준): `origin/main` **`09541c5`** · 릴리스 코드 **`e89dc0e`** · **Beta 6.3.1**
- 배포 결과: **Beta 6.3.2 라이브 배포 완료** — GitHub Pages·Vercel 라이브 스모크 **11항목 전부 통과**(`result.json` 20개 체크 true)
- 🕒 **릴리스 게시 시작 시각(게임 내 패치노트 표기, KST)**: **`2026.12.25 02:01 KST`** (`#8259` 확정 규칙: `YYYY.MM.DD HH:MM KST` · 실제 릴리스 게시 시작 시각 · Beta 6.3.2부터)

## 0. 커밋 체인·배포

| 순서 | 커밋 | 내용 |
|---|---|---|
| 기준 | `09541c5` | `origin/main` Beta 6.3.1 문서(릴리스 코드 `e89dc0e`) |
| P0 | `73423ac` | `docs/AUTONOMOUS_EXECUTION_MASTER_PLAN_20261225.md` (12장) |
| P0 | `b806356` | GPT P0 검수 보완 5건·`#8259` 확정 규칙·보고/검수 기록 |
| P1~P4 | `d283b41` | PatchNotesModal `React.lazy` 동적 로딩 분리(단독) — 초기 JS 303.5→268.9 kB |
| P1~P4 | `5928eaa` | 10종 QA·성능 실측 원자료·패치노트 초안 문서 |
| CMD-003 P0 | `bbce4d4` | 최종 접근성 경계: 모달 내부 포커스 가둠·닫힘 후 패치노트 버튼 포커스 복원 |
| CMD-003 P0 | `0f905dc` | QA 11/11·최종 성능 재실측 원자료 |
| 보고 | `6f5be85` | P1~P4 보고·GPT 검수(`TECH_QA_ACCEPTED`)·CMD-003 P0 보강 보고·최종 수치 |
| **릴리스** | **`b45e52a`** | 타이틀 `Beta 6.3.2` 표기 + 패치노트 최상단 Beta 6.3.2 5항(KST 시각) — 최초 커밋에서 날짜 구분자가 `2026-12-25`로 잘못 들어감 |
| **수정(최종 배포)** | **`3523ce2a3262e23ffeca4bf8f1b8642c487eba96`** | KST 날짜 구분자 수정 `2026-12-25 02:01 KST` → **`2026.12.25 02:01 KST`** (#8259 형식), 같은 분(02:01 KST) 유지. 이후 이 커밋이 최종 라이브 |

- push: `09541c5..b45e52a..3523ce2` **일반 fast-forward push**(force push 0, 태그 삭제 0). `b45e52a` push의 Actions run `51630193879`는 후속 push로 **cancelled**(17:01:45Z), 최종 `3523ce2` run **`51630244157` success**.
- **GitHub Actions `Deploy to GitHub Pages` run `51630244157`** (`3523ce2`) — **build success 17:01:51–17:02:12Z(02:01:51–02:02:12 KST) · deploy success 17:02:21–17:02:31Z(02:02:21–02:02:31 KST)**.
- GitHub Pages 라이브: `index--goH7TvZ.js` decoded 394,478 B / encoded 117,369 B / transfer 117,669 B (Beta 6.3.1 428,031 B 대비 **−33,553 B**, Supabase env 포함 Actions 빌드) · 패치노트 청크 `PatchNotesModal-Dxc6hwHB.js`.
- Vercel 라이브: `index-DCL-jhDU.js` **269,957 B** decoded / encoded 85,312 B (env-less 로컬 빌드와 바이트 동일) · 패치노트 청크 `PatchNotesModal-XxLzQxIL.js` · 응답 last-modified `2026-12-24 17:04:09 GMT`(02:04:09 KST).
- 포함 범위: `src/` 최종 변경 3파일(`PatchNotesModalLoader.tsx` 신규 · `TitleScreen.tsx` · `PatchNotesModal.tsx` 패치노트 항목 추가분 포함). `App.tsx`·전투 4종·`BossPortrait`·`sound`·`bestRecords`·`framePacer`·`SettingsModal`·`NicknamePreviewModal`·`public/audio/*`·`package.json` 0바이트 diff. DB·Vercel env·Glitch·Root 변경 0.

### 0-1. 릴리스 빌드(env-less, `3523ce2`)
- `dist/assets/index-DCL-jhDU.js` **269,957 B** / gzip(level 9) 82,378 B / SHA-256 `233976bcc9ec119df1df8e0ef2d78fbba94b0cf7bd340483e722443383306448`
- `dist/assets/PatchNotesModal-XxLzQxIL.js` **42,958 B** / gzip 15,312 B / SHA-256 `fd03aa6d58aade9dd4dd555ab521c43251a18dfd1841e2b34bf9eedad3b857af`
- `dist/assets/index-BjZgWNhR.css` 38,042 B / gzip 6,894 B / SHA-256 `cc8a09ff…5ab96` · `dist/index.html` 1,745 B
- `dist/` glitch/글리치 문자열 0 · `dist/audio` 5트랙 SHA-256 = `public/audio` 불변(mirror `dac87311…2d08dd` 950,482 B)

## 1. 최종 검증 (릴리스 전후)

| 검증 | 결과 |
|---|---|
| 최종 후보(`bbce4d4`+`6f5be85`) typecheck / eslint | 통과 / 0 errors(기존 warning 1 `BossBattle.tsx:1234`) |
| `npm test` 22스위트 5,958검사 | **전부 통과** — 21스위트 5,703 + `mirror-generator` 255(공식 테스트 소스 수정 없이 최상위 블록 경계로 210+45 분할 합산, 셸 300초 제한, 누락·중복 0) |
| `npm run test:frame-pacer` | 64/64 |
| 릴리스 커밋(`b45e52a`·`3523ce2`) typecheck / eslint / build | 통과 / 0 errors / 성공(위 빌드) |
| QA 11/11 (접근성·UX 10종 + 최종 접근성 경계) | 통과 (`docs/data/patchnotes-cmd002/qa/result.json`) |
| 성능 (env-less, Desktop·Mobile 5회) | 초기 JS **303,510 → 269,957 B(−33,553 B, −11.06%)** · gzip 95,029 → 82,378 B(−13.31%) · 미열기 청크 0 · 청크 1/1 · 콘솔/페이지 오류 0·DB 0 (`docs/data/patchnotes-cmd002/perf/summary.json`) |
| 배포 게이트 10항 | 충족 — 최신 `origin/main`(`09541c5`) 기준·fast-forward, 범위·목적 명확, 객관적 개선 근거, 정적·단위 검증, 기존 기능 비회귀, DB 쓰기 0, GPT 검수 합격(`TECH_QA_ACCEPTED`)+CMD-003 P0 접근성 경계 3항목 통과, 버전·패치노트 KST 시각, 롤백 기준 `e89dc0e` 기록, 라이브 스모크 계획 |

- 참고: `npm test` 전체 실행은 릴리스 커밋 직전 최종 후보(`bbce4d4`)에서 수행했다. 릴리스 커밋은 `TitleScreen.tsx` 버전 문자열 1줄과 `PatchNotesModal.tsx` 데이터 항목 추가뿐이며, 릴리스 커밋에서 typecheck·eslint·build를 재실행하고 라이브 스모크로 실제 동작을 검증했다.

## 2. 라이브 스모크 (GPT CMD-20261225-003 필수 11항목) — Pages·Vercel 모두 통과

`scripts/beta632LiveQa.mjs` → `docs/data/beta-632/live/result.json` · `docs/data/beta-632/live/vercel/result.json` (각 `ok: true`, 20 checks 전부 true, 시작~종료: Pages 02:03:44–02:04:05 KST · Vercel 02:04:08–02:04:28 KST)

| # | 항목 | GitHub Pages `https://surerjw.github.io/BBS/` | Vercel `https://bbs-chrono.vercel.app/` |
|---|---|---|---|
| — | HTTP | 200 | 200 |
| 1 | **Beta 6.3.2 버전·패치노트 KST 시각** | 타이틀 **`Beta 6.3.2`** · 패치노트 최상단 **`Beta 6.3.2`** 「패치노트 로딩 최적화」 태그 `성능` · 날짜 **`2026.12.25 02:01 KST`** · 승인 5항 전부 일치 · 임의 수치 없음 · `Beta 6.3.1`(2026.12.25, 시각 없음 — 소급 없음)·`Beta 3.11.1`(2026.12.10)까지 **33개 항목** 유지 · 번들에 `Beta 6.3.2` 포함 | 동일 |
| 2 | **패치노트 미열기 청크 요청 0** | 콜드(보스·지연 청크 0) → 유휴 후 기본 보스 `BossBattle`+의존 3종만 · `PatchNotesModal-*.js` 요청 **0** | 동일 |
| 3 | **최초 열기 정상 로드** | 클릭 후 청크 **1회**(`PatchNotesModal-Dxc6hwHB.js`, 본문 22,965자·`패치노트 로딩 최적화` 포함·글리치 0) → 패치노트 다이얼로그 정상 표시 | 동일(`PatchNotesModal-XxLzQxIL.js`) |
| 4 | **닫기·재열기 중복 청크 0** | 닫힘 → 재열기 → 청크 요청 누적 **1 유지**, 동일 33개 항목 표시 | 동일 |
| 5 | **기존 32개 + 신규 1개 = 33개** | 33개(최상단 Beta 6.3.2 ~ 최하단 Beta 3.11.1), Beta 6.3.1 날짜 `2026.12.25` 그대로 | 동일 |
| 6 | **4보스 로스터·전투 진입** | 로스터 4보스뿐(크로노·기어 나이트·보이드·미러) · 빠른 변경(기어→보이드→미러 70 ms) 후 `MirrorBattle` 1회만 · 미러 불가능 진입→타이틀→재입장 · 크로노·기어 나이트·보이드 진입 정상 | 동일(48 ms) |
| 7 | **기존 초상화 정상** | 타이틀 초상화 260×184(비어 있지 않은 표본 1,876) · 로스터 4장 캔버스 96×88(크로노 479·기어 나이트 211·보이드 497·미러 110) | 동일 |
| 8 | **미러 BGM 재입장** | `mirror.mp3` GET 200·950,482 B·디코드 ≈59.35 s · 첫 진입 1회+재입장 1회=누적 2회 재생 · 재입장 후 `bgm=mirror`·AudioContext running · 재입장 요청 200·950,482 B | 동일 |
| 9 | **오류 0** | 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 | 동일 |
| 10 | **운영 DB 쓰기 0** | 쓰기 0 · 읽기 GET 7회만 | 쓰기 0 · GET 0(Supabase env 미설정 안내만, 기존과 동일) |
| 11 | **Glitch 미포함** | 로스터 4보스뿐 · 글리치/Glitch 텍스트 0 · `__glitchBattle` 없음 · index·패치노트 청크 glitch 0 | 동일 |

- 추가 확인: 패치노트 연습(미러 「되받은 검격」 강화형) 정상(`연습 · 되받은 검격`, clock 91 — Pages·Vercel 동일).
- 스크린숏(각 9장): `docs/data/beta-632/live/` — `01-title-beta632.png` · `01b-title-beta632-version.png` · `02-patch-notes-beta632.png` · `02b-patch-notes-reopen-beta632.png` · `03-boss-roster-beta632.png` · `04-mirror-battle-beta632.png` · `05-mirror-reentry-beta632.png` · `06-back-to-title-beta632.png` · `07-mirror-practice-beta632.png` (+ `docs/data/beta-632/live/vercel/` 동일 9장).

## 3. 배포 시각 기록 (KST, `#8259` 규칙: 게임 내 표기 = 릴리스 게시 시작 시각, 문서 = 실제 배포 완료·검증 시각)

| 구분 | 시각(KST) |
|---|---|
| 게임 내 패치노트 표기(릴리스 게시 시작) | **2026.12.25 02:01 KST** |
| 첫 push(`b45e52a`) Actions run 생성 → 후속 push로 cancelled | 02:01:19 → 02:01:45 |
| 최종 push(`3523ce2`) Actions run `51630244157` 생성 | 02:01:37 |
| GitHub Pages build 성공 | 02:01:51 – 02:02:12 |
| GitHub Pages deploy 성공 | 02:02:21 – 02:02:31 (Pages 응답 last-modified 02:02:25) |
| GitHub Pages 라이브 검증 | 02:03:44 – 02:04:05 |
| Vercel 새 빌드 확인(응답 last-modified) | 02:04:09 |
| Vercel 라이브 검증 | 02:04:08 – 02:04:28 |

## 4. 패치노트 확정 내용 (Beta 6.3.2 — GPT 승인 문구)

- **Beta 6.3.2** · `성능` · `2026.12.25 02:01 KST` · **패치노트 로딩 최적화**
  1. 패치노트 화면을 필요할 때만 불러오도록 로딩 구조를 개선했습니다.
  2. 초기 게임 실행에 필요한 데이터 용량을 줄였습니다.
  3. 패치노트를 처음 열 때 로딩 표시가 나타나며, 불러오지 못하면 다시 시도하거나 페이지를 새로고침할 수 있습니다.
  4. 기존 보스의 공격 패턴, 난이도 및 기록 저장 방식은 변경되지 않았습니다.
  5. 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.
- 기존 Beta 6.3.1 이하 32개 항목·디자인·순서 변경 없음.

## 5. 롤백 기준

- **직전 정상 라이브: Beta 6.3.1** — 코드 `e89dc0e` · 문서 `09541c5`.
- Beta 6.3.2 변경만 되돌리기: `git revert 3523ce2 b45e52a` + 코드 `bbce4d4 d283b41`(또는 기능 단위 revert) 후 일반 push(force push 없음). 문서 커밋(`73423ac`·`b806356`·`5928eaa`·`0f905dc`·`6f5be85` 등)은 필요 시 함께 판단하되, **복구 범위에 Beta 6.3.2 버전 표기와 신규 패치노트를 포함**해 정상 동작을 보장한다. 문서 커밋만 무조건 되돌리거나 무관한 정상 작업을 삭제하지 않는다.
- 장애(흰 화면·전투 진입 불가·기록 유실·판정 오류) 시 후속 작업보다 복구 우선, 일반 revert → 재배포 → 라이브 스모크.

## 6. 미검증 유지

- 사람 직접 플레이·클릭 체감 0회 · Android/iOS 실기기 0회 · Firefox/WebKit 0회 · 물리 120/144Hz.
- 모바일 모사 첫 패치노트 열기 +228.7 ms(중앙값, 로딩 UI 28.6 ms 표시) 트레이드오프는 GPT 검수에서 수용됨.
- GPT 배포 후 최종 검수·다음 CMD는 `docs/GPT_TO_PICKLE.md` 하단 참조.
