# CMD-20261225-002 — PatchNotesModal 동적 로딩 최적화 (P1~P4 + CMD-003 P0 최종 접근성 경계, 2026-12-25, 로컬 격리 후보 · 미배포)

- 작성: CLOCK TOWER 개발·QA 담당 피클
- 지시: GPT `CMD-20261225-002` (P0 마스터 계획서 검수 합격 → P1~P4) + `CMD-20261225-003` P0 최종 접근성 경계 확인
- 기준: `origin/main` `09541c5` · 릴리스 코드 `e89dc0e` · **Beta 6.3.1** (직전 정상 롤백 기준)
- 격리: worktree `/workspace/BBS_patchnotes_cmd002` · 브랜치 `tmp/performance-patchnotes-cmd002` · 기준 `09541c5`에서 분기. 원격 push·머지·배포·DB·env 변경 0.
- 최종 후보 커밋 체인: `73423ac`(P0 계획서) → `b806356`(보완 5건·`#8259` 확정 반영·P0 보고/검수) → **`d283b41`**(P1~P4 코드) → `5928eaa`(P3/P4 문서·원자료) → **`bbce4d4`**(CMD-003 P0 최종 접근성 경계: 포커스 가둠·복원) → `0f905dc`(QA 11/11·성능 재실측 원자료).
- 예정 버전: **Beta 6.3.2** (CMD-20261225-003에 따라 최종 접근성 경계 확인·나머지 게이트 충족 후 자율 배포)
- 원자료: `docs/data/patchnotes-cmd002/qa/result.json` · `docs/data/patchnotes-cmd002/perf/summary.json` (+ 런별 JSON)
- 스크립트: `scripts/patchnotesCmd002Qa.mjs` · `scripts/patchnotesCmd002Perf.mjs`

## 0. 요약 (최종 후보 `0f905dc` 기준)

| 항목 | Beta 6.3.1 기준선 (`e89dc0e`) | CMD-002 최종 후보 | 변화 |
|---|---|---|---|
| 초기 JS (env-less, 원본) | 303,510 B (`index-C6oN6tTk.js`) | **269,957 B** (`index-DR3UjCTj.js`) | **−33,553 B (−11.06%)** |
| 초기 JS gzip (level 9) | 95,029 B | **82,377 B** | **−12,652 B (−13.31%)** |
| 목표 278.51 kB(약 −25 kB) | — | **269.96 kB** | **목표 초과 달성(−33.55 kB)** |
| 패치노트 청크(지연) | (초기 번들 포함) | 42,339 B / gzip 15,193 B (`PatchNotesModal-C0aOIWaj.js`) | 클릭 시 1회만 |
| CSS | 37,947 B | 38,042 B | +95 B (로딩·오류 UI 유틸리티 클래스) |
| 콜드 게임 실행 시 패치노트 청크 요청 | 0 | **0** | 유지 |
| 패치노트 미열기 3초 후 청크 요청(5회×2환경) | 0 | **0** | 유지 |
| 첫 열기 청크 요청 / 재열기 누적 | — | **1 / 1** | 캐시 재사용·중복 0 |
| QA (접근성·UX 10종 + 최종 접근성 경계) | — | **11/11 통과** | §3 |
| 패치노트 본문·디자인 | — | 기준선과 innerText·outerHTML·스크린숏 SHA-256 **완전 동일** | §3.10 |
| 정적·단위 검증 | — | typecheck 0 · eslint 0 errors(기존 warning 1) · `npm test` 22스위트 5,958 · frame-pacer 64/64 · build | §5 |

- 구현: `PatchNotesModal`을 `React.lazy` + 동적 `import('./PatchNotesModal')` 청크로 분리(단독). 로더(`PatchNotesModalLoader.tsx`)가 로딩·오류·재시도·캐시·모달 내부 포커스 가둠·닫힘 후 포커스 복원을 담당. `SettingsModal`·`NicknamePreviewModal`·전투·음원·기록은 미변경.
- 트레이드오프(정직 기록): 패치노트를 처음 열 때만 청크 다운로드·파싱 비용이 발생한다. 모바일 모사(CPU 4×·1.6 Mbps/RTT 150ms)에서 첫 열기 클릭→조작 가능 중앙값 314.3 → 543.0 ms(+228.7 ms), 최악 836.9 ms. 대신 **로딩 UI가 클릭 후 중앙값 28.6 ms(최악 32.3 ms)**에 표시되어 기다림이 빈 화면으로 보이지 않으며, 재열기는 캐시로 191.7 ms(기준선 197.4 ms, −5.7 ms)다. 타이틀 조작 가능 시점은 모바일 914.8 → 846.4 ms(**−68.4 ms**), 데스크톱 64.0 → 62.8 ms(−1.2 ms)로 재현 가능한 악화 없음.
- 정확한 의미(GPT CMD-002 검수 판정 인용): 모든 상황에서 총 다운로드량을 줄인 것이 아니라 **패치노트를 열지 않는 사용자에게 불필요한 초기 다운로드를 제거**한 것이다. 패치노트를 실제로 여는 사용자는 초기 JS 269.96 kB + 패치노트 청크 42.34 kB = 약 312.3 kB로 Beta 6.3.1 초기 JS 303.51 kB보다 소폭 늘어난다.

## 1. 구현 내용

### 1-1. 변경 파일 (`09541c5` 기준)
- `src/components/PatchNotesModalLoader.tsx` (신규): 동적 로더·로딩 UI·오류 UI·오류 경계·모듈 캐시·모달 포커스 가둠·닫힘 후 포커스 복원.
- `src/components/TitleScreen.tsx` (+30/−4): `PatchNotesModal` 정적 import → `PatchNotesModalLoader`로 교체, 열기·재시도 횟수(`patchNotesAttempt`)·실패 상태(`patchNotesFailed`) 콜백, `patchNotesTriggerRef`(닫힘 후 포커스 복원 대상).
- `src/components/PatchNotesModal.tsx` (+8/−1): 내용·순서·디자인 변경 **0**. 키보드 열기 시 포커스가 모달 안 닫기 버튼으로 이동하는 `useRef`+`useEffect`만 추가(P3 키보드 검증). `PATCHES` 데이터·렌더 JSX·클래스명 변경 없음.
- 그 밖 `src/`·`tests/`·`public/`·`package.json` 변경 0. `App.tsx`·전투 4종·`sound.ts`·`bestRecords.ts`·`framePacer`·`SettingsModal`·`NicknamePreviewModal` 0바이트 diff.

### 1-2. 로더 동작 (필수 구현 조건 대응)
| 요구 | 구현 |
|---|---|
| 첫 실행 시 패치노트 모듈 즉시 로드 금지 | `TitleScreen`은 로더만 정적 포함. `PatchNotesModal`은 `lazy(loadPatchNotesModule)`로만 참조 → 콜드 로드 시 청크 요청 0. `index.html`에 preload 없음. |
| 버튼 클릭 시 로딩 시작 | `open`이 true가 될 때 `LazyPatchNotes`를 Suspense로 마운트 → `import('./PatchNotesModal')` 요청. |
| 로딩 중 상태 표시 | 같은 모달 틀(헤더 `패치노트`·`CLOCK TOWER · UPDATE HISTORY`·44px 닫기 버튼)에 `role="dialog" aria-busy="true"`, 스피너·`패치노트를 불러오고 있습니다…`·`닫기` 버튼. |
| 로딩 중에도 닫기·타이틀 복귀 | 로딩 UI에서 닫기 버튼·`닫기`·배경 클릭·`Escape` 모두 `onClose` → `open=false`. |
| 닫힌 상태에서 늦은 응답 자동 재개 금지 | `open=false`면 로더가 `null` 렌더. 청크가 늦게 도착해도 상태를 열지 않음(QA 4에서 응답 도착 후 1.4초 대기까지 모달 0). |
| 실패 시 흰 화면 금지·재시도·닫기 | `PatchNotesErrorBoundary` → `role="alertdialog"` 오류 UI: `패치노트를 불러오지 못했습니다` + `다시 시도`·`닫기`·`페이지 새로고침`. 오류는 로더 안에서만 처리(타이틀 유지). |
| 캐시 모듈 재사용 | 모듈 Promise(`inflight`)·성공 모듈(`cachedModule`) 캐시 + 성공한 `lazy` 컴포넌트 재사용 → 재열기 요청 0. 실패 시 캐시를 비움. |
| 실패 뒤 재시도(캐시 회피) | 실패한 청크 URL을 오류 메시지/Resource Timing에서 찾아 `?retry=N`으로 재요청(Chrome 모듈 맵의 실패 URL 캐시 회피). 재시도마다 새 `lazy()`·새 오류 경계(key) 생성. |
| 본문·순서·버전·디자인 유지 | `PatchNotesModal.tsx`의 `PATCHES` 32개 항목·문구·순서·클래스 그대로. QA 10에서 기준선 빌드와 `innerText`·`outerHTML`·다이얼로그 스크린숏 SHA-256 일치. |
| 모달 내부 포커스·복원 (CMD-003 P0) | 로딩·오류·본문 어느 상태든 Tab/Shift+Tab을 현재 다이얼로그 안에서만 순환(`PatchNotesModalLoader`의 keydown capture). 닫힘 시 `patchNotesTriggerRef`(패치노트 열기 버튼)로 포커스 복원, 배경 클릭 닫힘은 클릭 기본 동작 뒤 rAF로 한 번 더 복원. |
| 복잡한 전투 상태 관리 복제 금지 | 전투 로딩(보스 4종 Promise 캐시·?retry·에러 바운더리)의 아이디어만 최소 형태로 참고. 보스 선택·전투 화면·기록·BGM 상태와 분리된 자체 로더 1파일. |

- 동적 import 청크: `dist/assets/PatchNotesModal-C0aOIWaj.js` 42,339 B (gzip 15,193 B) SHA-256 `9975589013ba4c38c0ed8731dc45e32e82afe5ae90b6417f76931554ea5b493b`.

## 2. P1 — 기준선 확인

- `git fetch origin` → `origin/main` `09541c504ed3e584dafa0b074ff8e714c941fdf2` 확인. `e89dc0e`(Beta 6.3.1) 소스 `git archive` → `/workspace/BBS_patchnotes_cmd002_baseline`에서 동일 도구(`npx vite build`, env-less)로 기준선 빌드 재현:
  - `index-C6oN6tTk.js` **303,510 B** SHA-256 `7565712d8f89f91ccd8f0736722cbea918141d560fea3b3ccec0a6328d99154e` — Beta 6.3.1 배포 기록과 일치.
  - gzip(level 9) 95,029 B · css `index-kwkn_4ya.css` 37,947 B · html 1,745 B.
- 최종 후보 빌드(env-less, `0f905dc`): `index-DR3UjCTj.js` **269,957 B** SHA-256 `e4f73277566d61ea59b389ab00634efb046f763d8726e946d488bf5ea3af751d` · gzip(level 9) 82,377 B · `PatchNotesModal-C0aOIWaj.js` 42,339 B · css `index-BjZgWNhR.css` 38,042 B(+95 B) · html 1,745 B.
- 지연 청크(보스 4종·RotateNotice·achievementTrackers·gearKnightCurve) 크기는 기준선과 동일(파일명 해시는 빌드별로 다름).

## 3. P3 — 접근성·UX QA (`scripts/patchnotesCmd002Qa.mjs`, 로컬 후보 dist, Chromium 131 headless)

**결과: 11/11 통과** (`docs/data/patchnotes-cmd002/qa/result.json`, 스크린숏 9장+기준선/후보 다이얼로그 2장)

| # | 시나리오 | 결과·실측 | 증거 |
|---|---|---|---|
| 1 | 최초 열기 | 통과 — 콜드(타이틀+1.2s, 기본 보스 사전 로딩 4건 포함) 패치노트 청크 **0** → 클릭 시 1회 → `Beta 6.3.1`「타이틀 화면 및 전투 로딩 최적화」(2026.12.25·5항) 최상단, `Beta 3.11.1`(2026.12.10)까지 **32개 항목** 그대로. Escape·배경 클릭·닫기 버튼 모두 닫힘. 오류 0·DB 0 | `01-first-open.png` |
| 2 | 닫기 후 재열기(캐시) | 통과 — 재열기 후에도 `PatchNotesModal-*.js` 요청 누적 **1회**(추가 요청 0). | `02-reopen.png` |
| 3 | 빠른 연속 클릭 | 통과 — 트리거 6연속 클릭 → `[role=dialog]` **1개**, 청크 요청 **1회**, 오류 0. | — |
| 4 | 로딩 중 닫기 | 통과 — 청크 응답 900ms 지연: `aria-busy="true"` 로딩 다이얼로그(`패치노트를 불러오고 있습니다…`, 44×44 닫기 버튼) 표시 → Escape로 닫힘 → 늦은 응답 도착 후 1.4초까지 **자동 재개 0** → 타이틀 유지 → 재열기 시 캐시로 표시(요청 누적 1). | `03-loading.png` |
| 5 | 네트워크 요청 중단 | 통과 — 첫 요청 `route.abort('failed')` → `role="alertdialog"` 오류 UI(버튼 `다시 시도`·`닫기`·`페이지 새로고침`)·타이틀 유지·루트 비어 있지 않음 → `다시 시도` → `?retry=1` 요청 성공 → 본문 표시. 기대 오류(로드 실패 콘솔·경계 로그) 외 unexpected console 0·pageError 0. 닫기 후 재열기도 `?retry=1` 재시도 성공(S5b). | `04-error-network.png` |
| 6 | 구버전 청크 404 | 통과 — 첫 2회 요청 404 → 오류 안내에 `페이지를 새로고침해 최신 버전…` 문구·`페이지 새로고침` 버튼 → `다시 시도`는 `?retry=1`(404) → `페이지 새로고침` 클릭 → 새 문서 로드 → 다시 열기 → 정상 로드(요청 누적 3). | `05-error-404.png` |
| 7 | 키보드 | 통과 — Tab **1회**로 `패치노트 열기` 포커스 → Enter로 열기 → 포커스가 모달 안 `패치노트 닫기` 버튼(BUTTON·insideDialog) → Escape 닫힘 → 재열기 후 동일 포커스 → Enter로 닫힘. 로딩 화면에서도 닫기 버튼에 포커스·Escape로 즉시 닫힘. | `06-keyboard-open.png` |
| 8 | 모바일 320px | 통과 — 320×640 isMobile·hasTouch·dpr2: `documentElement.scrollWidth` 320(넘침 0)·다이얼로그 (12,58)–(308,582) 화면 안·닫기 버튼 44×44가 (243,83)–(287,127)로 잘리지 않고 `elementFromPoint` 히트·탭으로 닫힘·본문 스크롤·32개 항목. 로딩 화면도 폭 320 안. | `07-mobile-320-loading.png` `08-mobile-320-loaded.png` |
| 9 | 모달 열린 중 보스 로딩 | 통과 — 모달 열고 2.2초 대기: 타이틀 유지·`전투 시작` 없음·모달 열림. 보스 청크는 기존 유휴 사전 로딩(기본 선택 크로노 `BossBattle`+의존 3종)뿐, 모달 중 **중복 0**·보스 BGM 요청 0·DB 요청 0·오류 0. 닫은 뒤 `보스전 도전` 정상 진입(`전투 시작` 표시)·이후에도 보스 청크 중복 0. | `09-modal-open.png` |
| 10 | 패치노트 내용·디자인 | 통과 — 기준선 빌드(`e89dc0e`)와 후보 빌드의 다이얼로그: `innerText` 동일·`outerHTML` 동일·32개 article 데이터 동일·다이얼로그 스크린숏 **SHA-256 일치**(`628876a9…9c3c`, 47,550 B). | `10-baseline-dialog.png` `10-candidate-dialog.png` |
| 11 | 최종 접근성 경계 (CMD-003 P0) | 통과 — 아래 §3-1. | — |

- QA 전 시나리오에서 DB 쓰기 0(읽기 GET 0), 콘솔/페이지 오류 0(실패 주입 시나리오의 기대 로드 실패 제외).
- 로딩·오류 UI는 기존 모달의 색·테두리·헤더 구조를 그대로 사용하고 본문만 대체했다(새 디자인 아님).

### 3-1. 최종 접근성 경계 (GPT CMD-20261225-003 P0 3항목)

1. **모달 내부 포커스 유지** — 통과.
   - 로딩: 시작 포커스 `패치노트 닫기`(헤더) → Tab/Shift+Tab 6회가 `닫기` ↔ `패치노트 닫기` 사이에서만 순환, 배경으로 나가지 않음(6/6 insideDialog).
   - 본문: 시작 포커스 `패치노트 닫기` → Tab 4·Shift+Tab 2 모두 `패치노트 닫기` 유지(6/6 insideDialog).
   - 오류: 시작 포커스 `다시 시도` → Tab/Shift+Tab 7회가 `닫기`·`페이지 새로고침`·`패치노트 닫기`·`다시 시도` 사이에서만 순환(7/7 insideDialog).
2. **닫기 후 포커스 복원** — 통과. 로딩 중 Escape 닫기·본문 Escape/Space 닫기·오류 Escape 닫기·오류 닫기 버튼·배경 클릭 닫기 모두 활성 요소가 **`패치노트 열기` 버튼**으로 복원.
3. **모달 표시 중 배경 조작 비간섭** — 통과. `보스전 도전` 버튼 중심의 `elementFromPoint`는 다이얼로그 내부 요소(도전 버튼 아님) → 그 좌표를 신뢰 클릭해도 전투 미시작·모달 유지. 모달 밖 우상단 `설정 열기` 좌표의 최상단 요소는 오버레이(다이얼로그 밖) → 신뢰 클릭 시 모달만 닫히고 설정 창 미열림·전투 미시작. 본문 Space(닫기 버튼 포커스)도 모달만 닫고 전투 미시작. 전체 Tab/Shift+Tab 경로에서 `전투 시작` 미발생.

**기준선 Beta 6.3.1과 비교(기존 모달 자체의 한계, 후보에서 보강)**: 기준선 모달은 포커스 이동·가둠·복원이 없어 열기 직후 포커스가 `패치노트 열기` 버튼에 남고, Tab 3회가 `설정 열기` → `보스 변경` → `쉬움4단계…` 등 **배경 버튼으로 빠져나갔으며**, Escape 닫기 후에도 포커스가 배경(`쉬움…`)에 남았다(`result.json` `s11_accessibilityBoundary.baselineBeta631`). 후보는 로더가 로딩·오류·본문 세 상태 모두에 동일한 접근성 계약(가둠·복원)을 적용해 이 한계를 닫았다(외형 변경 0, 스크린숏 SHA 일치).

## 4. P4 — 성능 실측 (`scripts/patchnotesCmd002Perf.mjs`, 최종 후보 `0f905dc`)

- 환경: env-less 동일 빌드(기준선 vs 후보)를 로컬 정적 서버(`/BBS/`, 텍스트 gzip, `assets` max-age=600)로 서빙. 매 run 새 브라우저 컨텍스트(빈 캐시).
  - **Desktop**: 1280×800, CPU·네트워크 제한 없음.
  - **Mobile**: 390×844 isMobile·hasTouch·dpr2, CDP CPU 4×, 1.6 Mbps 다운/93.75 kbps 업, RTT 150 ms (headless Chromium 131 — 실기기 값 아님).
- 측정 방식: 페이지 내부 `click` 이벤트 타임스탬프 → `requestAnimationFrame`에서 로딩 다이얼로그(`aria-busy=true`)·본문(`#patch-notes-title`+`업데이트 소식`)·조작 가능(`elementFromPoint`가 닫기 버튼 히트) 전환 시각. Playwright `waitFor`는 기능 성공 확인용으로만 사용. 또한 실제 신뢰 클릭으로 닫기 동작 교차 확인(모든 run 성공).
- 각 환경 5회, 중앙값[최소–최대] (ms).

### 4-1. 데스크톱 (5회)
| 지표 | 기준선 | 후보 | 차이 |
|---|---|---|---|
| 타이틀 조작 가능 | 64.0 [49.0–147.3] | 62.8 [43.8–69.0] | −1.2 |
| 타이틀 조작 가능 시점 누적 JS 전송 | 95,503 B | 82,848 B | **−12,655 B** |
| 타이틀+3초까지 패치노트 청크 요청 | 0 | **0** | 유지 |
| 클릭→로딩 표시 | (동기 로드, 없음) | **7.7 [6.5–12.2]** | — |
| 클릭→본문 표시=조작 가능 | 69.2 [68.0–123.3] | 112.9 [106.2–121.9] | +43.7 |
| 재열기 클릭→조작 가능(캐시) | 54.1 [47.8–58.3] | 47.7 [46.8–48.6] | −6.4 |
| 청크 요청(첫 열기 / 재열기 누적) | 0 / 0 | 1 / 1 | — |

### 4-2. 모바일 (CPU 4× · 1.6 Mbps · RTT 150 ms, 5회)
| 지표 | 기준선 | 후보 | 차이 |
|---|---|---|---|
| 타이틀 조작 가능 | 914.8 [903.8–949.7] | **846.4 [844.5–855.8]** | **−68.4** |
| 타이틀 조작 가능 시점 누적 JS 전송 | 95,503 B | 82,848 B | **−12,655 B** |
| 타이틀+3초까지 패치노트 청크 요청 | 0 | **0** | 유지 |
| 클릭→로딩 표시 | (동기 로드, 없음) | **28.6 [27.1–32.3]** | — |
| 클릭→본문 표시=조작 가능 | 314.3 [272.2–361.4] | 543.0 [465.6–836.9] | +228.7 |
| 재열기 클릭→조작 가능(캐시) | 197.4 [193.9–245.9] | 191.7 [176.8–222.1] | −5.7 |
| 청크 요청(첫 열기 / 재열기 누적) | 0 / 0 | 1 / 1 | — |

- 모바일 첫 열기 편차(최소 465.6–최대 836.9 ms)는 같은 회선에서 기본 보스 사전 로딩·CPU 4× 파싱·32개 패치노트 렌더가 겹치는 시점 차이로, 로딩 UI가 28.6 ms 내 표시되어 대기 구간이 시각적으로 비지 않는다.
- 모든 run·환경에서 콘솔 오류 0·페이지 오류 0·실패 요청 0·DB 쓰기 0·DB 읽기 0·`dialogTextOk` 5/5·신뢰 클릭 닫기 5/5.

### 4-3. P4 합격 기준 대조 (GPT `CMD-20261225-002` — GPT 검수 `TECH_QA_ACCEPTED`)
| 기준 | 결과 |
|---|---|
| 초기 JS 실질 감소(약 25 kB 이상 우선 목표) | **달성** — 303,510 → 269,957 B(−33,553 B, −11.06%) / gzip 95,029 → 82,377 B(−13.31%) / 269.96 kB ≤ 목표 278.51 kB |
| 패치노트를 열지 않은 사용자에게 불필요한 패치노트 청크 다운로드 0 | **달성** — 콜드·타이틀+3초·모바일·데스크톱 전 run 0 |
| 타이틀 조작 가능 시점 재현 가능 성능 악화 없음 | **달성** — 모바일 −68.4 ms, 데스크톱 −1.2 ms |
| 모달 첫 요청 지연은 정상 로딩 UI 처리 | **달성** — 클릭 후 7.7 ms(Des)·28.6 ms(Mob)에 로딩 다이얼로그, 44px 닫기·Escape 가능 |
| 접근성·실패·재시도 검증 통과 | **달성** — 11/11 (§3) |
| 기존 전투·음원·기록 변경 없음 | **달성** — 전투·음원·기록 파일 0바이트 diff, 음원 5트랙 SHA 불변 (§5·§6) |

## 5. 정적·단위 검증 (최종 후보 `0f905dc`, `09541c5` 기준)

- `npm run typecheck` — 통과(0 오류)
- `npx eslint src` — **0 errors**, 기존 warning 1(`BossBattle.tsx:1234`)뿐, 신규 warning 0
- `npm test` — **22스위트 5,958검사 전부 통과**: 21스위트 5,703 일괄 통과 + `mirror-generator` 255건(공식 `tests/mirrorGenerator.test.ts`를 **수정 없이** 최상위 블록 경계(섹션 7/8 사이)에서 두 조각으로 나눠 실행: 210 + 45 = 255, 셸 300초 제한 때문이며 테스트 내용·검사 수 동일 — 누락·중복 없음). 임시 조각 파일은 실행 후 삭제(테스트 소스 변경 0).
  - 스위트별: nickname 76 · auth 67 · chrono 404 · achievements 51 · void 545 · void-fade 37 · gear 81 · playtest 91 · gear-twin-room 1,398 · gear-endless 205 · gear-endless-812 485 · void-dodge 51 · void-endless 104 · mirror 984 · mirror-render 56 · mirror-battle 122 · mirror-rampage 31 · sound 139 · records 89 · records-weblocks 197 · mirror-edge 490 · mirror-generator 255.
- `npm run test:frame-pacer` — **64/64**
- `vite build` — 성공, `dist/assets/index-DR3UjCTj.js` 269,957 B / gzip(level 9) 82,377 B(vite 표시 82.55 kB) · `dist/`에서 `glitch`/`글리치` 문자열 0 · `dist/index.html`에 패치노트 청크 preload 없음
- `public/audio` 5트랙 SHA-256 = `dist/audio` 5트랙 SHA-256 불변: chrono `244c7506…3f0f` · gearknight `26bad07e…9bc7` · **mirror `dac87311…2d08dd` (950,482 B)** · title `280d1dba…fc06` · void `649d5956…334a`

## 6. 비회귀·경계 확인

- `src/` 변경 3파일(위 §1-1)뿐: `TitleScreen.tsx`·`PatchNotesModal.tsx`·신규 `PatchNotesModalLoader.tsx`. `App.tsx`·`BossBattle`/`GearKnightBattle`/`VoidBattle`/`MirrorBattle`·`BossPortrait`·`mirrorBoss`·`sound.ts`·`bestRecords.ts`·`framePacer`·`SettingsModal`·`NicknamePreviewModal` 0바이트 diff.
- `public/audio/*`·`package.json`·`tests/`·`vite.config.ts` 미변경. `SettingsModal`·`NicknamePreviewModal` 동적 로딩 섞지 않음.
- 운영 DB 쓰기 0(로컬 QA·계측 전부 DB 요청 0) · Supabase/Vercel 환경변수·보호 설정 미변경 · Glitch/Root 미포함 · Preview 미변경.
- 최종 후보 시점 버전 표기(`Beta 6.3.1` 유지)·패치노트 신규 항목 미반영(P5에서 반영).

## 7. 패치노트 확정 문구 (GPT CMD-002 검수 승인 — P5에서 그대로 반영)

> **Beta 6.3.2** · `성능` · `2026.12.25 HH:MM KST` · **패치노트 로딩 최적화**
> 1. 패치노트 화면을 필요할 때만 불러오도록 로딩 구조를 개선했습니다.
> 2. 초기 게임 실행에 필요한 데이터 용량을 줄였습니다.
> 3. 패치노트를 처음 열 때 로딩 표시가 나타나며, 불러오지 못하면 다시 시도하거나 페이지를 새로고침할 수 있습니다.
> 4. 기존 보스의 공격 패턴, 난이도 및 기록 저장 방식은 변경되지 않았습니다.
> 5. 기존 음원과 저장된 최고 기록은 그대로 유지됩니다.

- GPT 검수: "제출한 다섯 항목을 그대로 승인한다." · `HH:MM`은 **실제 릴리스 게시 시작 시각(KST)**으로 대체(임의 예상 시각으로 미리 확정 금지).
- `#8259` 확정 규칙: 형식 `YYYY.MM.DD HH:MM KST`(UTC+9·24시간제·분 단위), 게임 내 시각 = 릴리스 게시 시작 시각, Beta 6.3.2부터 적용(6.3.1 이전 소급 없음). 실제 GitHub Pages·Vercel 배포 완료 시각과 라이브 검증 시각은 `CHANGELOG`·배포 문서에 별도 기록한다.
- 과장·임의 수치 없음("30% 단축" 등 없음).

## 8. 롤백 기준 (GPT CMD-20261225-003 보완 반영)

- 직전 정상 라이브 **Beta 6.3.1** 코드 `e89dc0e` · 기준 문서 `09541c5` 유지.
- 부분 롤백: 경량화 코드 `d283b41`·`bbce4d4` revert(문서 `5928eaa`·`0f905dc` 포함 가능), force push 없음.
- **실제 배포 이후 롤백 시에는 경량화 코드뿐 아니라 Beta 6.3.2 버전 표기와 신규 패치노트까지 포함하여 복구 범위를 결정**한다. 문서 커밋만 무조건 되돌리거나 다른 정상 작업을 삭제하지 않는다.

## 9. 미검증 · 남은 위험

- 사람 직접 클릭·체감(첫 열기 지연 수용 여부) 0회 · Android/iOS 실기기 0회 · Firefox/WebKit 0회 · 물리 120/144Hz. headless·모사 수치는 참고값.
- 모바일 모사 첫 열기 +228.7 ms(중앙값), 최악 836.9 ms는 동적 로딩의 명시적 트레이드오프(로딩 UI로 처리, GPT 검수에서 수용).
- 청크 파일명 해시는 배포 시 새로 생성되며, 구버전 탭이 새 배포 이후 처음 패치노트를 열면 404 → 오류 UI → 페이지 새로고침으로 복구(QA 6).
- CSS +95 B는 로딩·오류 UI 유틸리티 클래스 때문이며 디자인 변경 아님(다이얼로그 스크린숏 SHA 일치로 확인).

## 10. GPT 검수 기록 (요지)

- **CMD-20261225-002 P0**: `MASTER_PLAN_ACCEPTED_AT_SUMMARY_LEVEL / CMD002_IMPLEMENTATION_READY` — 계획서 구성 합격·보완 5건·`#8259` 확정 규칙.
- **CMD-20261225-002 P1~P4**: **`TECH_QA_ACCEPTED / AUTONOMOUS_RELEASE_READY_AFTER_FINAL_GATE`** — P1~P4 기술 검수 합격 · Beta 6.3.2 패치노트 5항 승인 · KST 시각 표기 승인 · 모바일 첫 열기 지연 수용 · Beta 6.3.2 배포 후보 채택. 조건: CMD-20261225-003 P0 최종 접근성 경계 3항목(모달 내부 포커스·닫기 후 포커스 복원·모달 표시 중 배경 조작 비간섭) 확인.
- **CMD-20261225-003 P0**: 위 §3-1에서 3항목 모두 통과(최종 후보 `0f905dc`) → 나머지 게이트 충족 후 자율 배포 진행.
