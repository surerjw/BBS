# N3 Stage 1 Preview 검증 절차와 자동화 (CMD-20261212-032)

- 작성일: 2026-12-12 (Asia/Seoul)
- 기준 브랜치: `n3-client-integration-prep` (HEAD `73cdc55`)
- 기준선 버전: UI **Beta 4.2.11** (게임 코드·밸런스·패턴·DB·`BEST_SYNC_ENABLED=false` 무변경)
- 관련 승인: CMD-20261212-031(로컬 클라이언트 연결) · CMD-20261212-032(GPT 결정 "A. Stage 1 Preview 검증 자동화·절차 준비")
- 이 문서는 **승인 문서가 아니다.** 실제 닉네임 저장·DB 쓰기·배포는 아래 승인 경계를 따른다.

## 1. 목적

배포 한도 때문에 Stage 1 Preview를 지금 띄울 수 없으므로, 한도가 풀려 새 Preview가 준비되는 즉시 **사람 손 없이 같은 순서로 검증**할 수 있게 자동화 스크립트와 절차를 미리 고정한다. 스크립트는 로컬 빌드에서 이미 전 단계 통과를 확인했고, 배포 후에는 `QA_URL`만 바꿔 같은 스크립트를 그대로 실행한다.

## 2. 승인 경계 (2026-12-12 GPT 결정 그대로)

| 구분 | 이번 작업 | 비고 |
| --- | --- | --- |
| 로컬 코드·스크립트·테스트·문서 | 허용 | 이번 산출물 |
| 브랜치 push·재배포 | **금지** (2026-12-13 17:45 한도 해제 전) | Vercel 일일 배포 한도 |
| 닉네임 실제 저장(profiles INSERT) | **금지** | 별도 DB 쓰기 승인 전까지 기본값은 저장 버튼 미클릭 |
| `profiles` 행 생성·삭제 | **금지** | 승인 시에도 삭제하지 않고 기록만 남김 |
| 테스트 닉네임 사전 예약 | **금지** | 임의 이름을 미리 쓰지 않음 |
| 중복 닉네임(23505) DB 검증 | **보류** | 실제 프로필 없이 오류 경로를 검증하는 설계만 준비 |
| 기록 INSERT·RPC·DDL/DML | 금지 | 스크립트는 읽기 조회만 수행 |
| `BEST_SYNC_ENABLED` | `false` 유지 | 기록 동기화 실행 금지 |
| `main` 병합·GitHub Pages 배포 | 금지 | 운영 무변경 |

## 3. 산출물

- `scripts/n3Stage1Check.mjs` — Playwright 검증 스크립트(로컬·Preview 공용)
- `package.json` — `qa:n3-stage1` (별도 의존성 추가 없음. Playwright는 실행 환경에서 제공)
- `qa:n3-stage1` 실행 결과: `docs/data/n3-stage1-qa/<QA_LABEL>/result.json`·`console.log`·`01-title.png`~`05-after-reload.png`

## 4. 검증 단계와 통과 기준

| 단계 | 확인 내용 | 통과 기준 |
| --- | --- | --- |
| S1 타이틀 렌더 | `보스전 도전` CTA 표시, canvas 생성 | CTA 표시 + canvas 1개 이상 |
| S2 최근 전투 기록 | `clock_tower_records` 조회와 목록 렌더 | 행 1건 이상 표시, `기록을 불러올 수 없습니다.` 없음. 서버 응답 상태·`content-range`·행 수를 함께 기록 |
| S3 설정 → 계정 | 설정 모달의 계정 상태 문구 | `익명 계정으로 플레이 중`(또는 게스트/계정 연결됨) 표시, `닉네임 설정` 버튼 존재 |
| S4 닉네임 화면 | 닉네임 입력·미리보기·저장 버튼 | 짧은 값 문구, 금칙어 문구, `중복 비교 키` 미리보기, 저장 버튼 활성 상태 확인. **저장 버튼은 누르지 않음** |
| S5 세션 유지 | 새로고침 후 익명 세션 | `sb-<ref>-auth-token` 키가 새로고침 전후 모두 존재 |

자동으로 함께 기록하는 항목(GPT 요구 6종): 콘솔 오류 수 · 실패 네트워크 요청 수 · 단계별 성공·실패 · 단계별 스크린숏 · 검증 환경(URL·뷰포트·시각) · 실제 DB 변경 여부(조회 전후 행 수, REST 쓰기·RPC·signup 건수).

## 5. 실행 방법

### 5-1. 로컬 빌드(지금 가능)

```bash
# 1) 빌드: Vercel과 같은 루트 base + Stage 1 플래그 + 실제 Supabase 값
VERCEL=1 VITE_AUTH_ENABLED=true \
VITE_SUPABASE_URL=<프로젝트 URL> VITE_SUPABASE_ANON_KEY=<publishable 키> \
npm run build

# 2) 서빙: base '/' 로 고정해야 루트에서 열린다
VERCEL=1 npx vite preview --port 4173 --strictPort --host 127.0.0.1

# 3) 검증
PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
QA_URL=http://127.0.0.1:4173/ QA_LABEL=local-auth-on \
QA_SUPABASE_URL=<프로젝트 URL> QA_SUPABASE_ANON_KEY=<publishable 키> \
node scripts/n3Stage1Check.mjs
```

- 실행 저장소의 `node_modules/playwright`가 없으면 Playwright가 설치된 경로를 링크하거나 `npm i -D playwright` 후 실행한다(이번에는 `/workspace/tmp-mobile-qa/node_modules/playwright`를 링크해 사용, 저장소 파일 변경 없음).
- `QA_MOBILE=1`이면 390×844 뷰포트로 같은 검증을 한다.
- `QA_ALLOW_NICKNAME_SAVE=1`은 **별도 DB 쓰기 승인 후에만** 쓴다. 기본값은 0이며, 이 값으로 실행하면 S4에서 저장 버튼을 누르고 `profiles`에 1행이 생긴다.

### 5-2. Preview(2026-12-13 17:45 이후)

```bash
QA_URL=https://bbs-chrono-git-n3-client-integration-prep-surerjw.vercel.app/ \
QA_LABEL=preview-73cdc55 \
QA_SUPABASE_URL=<프로젝트 URL> QA_SUPABASE_ANON_KEY=<publishable 키> \
node scripts/n3Stage1Check.mjs
```

1. Vercel 대시보드에서 `n3-client-integration-prep`의 새 배포가 **READY**인지, 커밋이 `73cdc55` 이후인지 확인한다.
2. Preview는 SSO 보호가 켜져 있으므로 Vercel 팀 로그인이 필요하다. 이 브라우저 세션이 이미 로그인돼 있으면 그대로 진행한다.
3. 스크립트 실행 후 `result.json`과 스크린숏 5장을 확인하고, GPT 보고 형식으로 정리한다.
4. 결과가 통과하면 승찬이 휴대폰에서 최종 확인한다(실기기 항목은 별도).

## 6. 2026-12-12 로컬 실행 결과

`2026-12-12 18:00 KST` · 로컬 빌드(`VERCEL=1` + `VITE_AUTH_ENABLED=true` + 실제 Supabase 값) · `127.0.0.1:4173`

| 실행 | 뷰포트 | 결과 | 기록 표시 | 콘솔 오류 | 실패 요청 | 4xx/5xx | signup | REST 쓰기 | RPC | records |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `local-auth-on` | 1280×800 | 전 단계 통과 | 8건(`0-7/*`) | 0 | 0 | 0 | 0 | 0 | 0 | 147 → 147 |
| `local-auth-on-repeat-desktop` | 1280×800 | 전 단계 통과 | 8건 | 0 | 0 | 0 | 0 | 0 | 0 | 147 → 147 |
| `local-auth-on-mobile` | 390×844 | 전 단계 통과 | 8건 | 0 | 0 | 0 | 0 | 0 | 0 | 147 → 147 |

- Supabase 호출 구성(공통): `rest:clock_tower_records` 2(목록 조회) · `auth:user` 2 · `rest:profiles` 1(본인 프로필 단건 조회, 200·0행).
- S3 문구: `익명 계정으로 플레이 중` · S5: `sb-mzuqlnajrxugutqdvnoi-auth-token` 유지.
- S4 문구: 짧은 값 `닉네임은 2자 이상 입력해 주세요.` · 금칙어 `사용할 수 없는 닉네임이에요.` · 미리보기 `중복 비교 키: 테스트기사 · 길이 5자` · 버튼 `서버에 닉네임 저장`(활성) → **누르지 않음**.
- **Auth 사용자**: 최초 로컬 확인(같은 날 17:3x, 수정 전 스크립트)에서 익명 auth 사용자 **1개**가 생성됐다(Stage 1 Preview가 원래 하는 동작). 이후 실행은 저장된 세션 상태(storageState)를 재사용해 **signup 0건**이다. 이 상태 파일은 `.tmp-test/n3-stage1/storage.json`(gitignore)에만 있다.
- **DB 변경**: `clock_tower_records` 147 → 147(변화 0). `profiles`는 anon 키로 조회하면 401(권한 없음)이라 행 수를 읽지 않고, **쓰기 요청 0건**으로만 판정했다. DDL/DML·RPC 실행 0건.

## 7. 실패 시 대응

| 실패 지점 | 먼저 볼 것 | 판단 |
| --- | --- | --- |
| S1 타이틀 미표시 | `01-title.png`, 실패 요청 목록 | `/assets/...` 404면 base 문제(`vite.config.ts`), `Invalid supabaseUrl`이면 환경변수 문제 |
| S2 기록 0건 | `result.json`의 `recordsResponses`(상태·`content-range`) | 응답 200·0행이면 RLS/정책, 4xx면 키·권한. `httpErrors`에 `Invalid API key`가 있으면 Vercel Preview 키 수정이 반영되지 않은 빌드 |
| S3 계정 문구가 `계정 확인 중…` | `console.log`, `auth:signup`·`auth:token` 호출 | signup 4xx면 익명 로그인 설정, 네트워크 실패면 `게스트(서버 연결 없음)`으로 표시되는지 확인 |
| S4 닉네임 화면 미표시 | `04-nickname.png` | 플래그가 꺼진 빌드면 버튼 이름이 `닉네임 미리보기`가 된다(`VITE_AUTH_ENABLED` 반영 여부 확인) |
| S5 세션 키 없음 | `05-after-reload.png` | 쿠키·저장소 차단, 시크릿 창, `persistSession` 설정 확인 |

한 번 실패한 단계는 **같은 조건에서 재실행**해 재현성을 확인한 뒤 보고한다. 배포가 실패한 상태에서 재배포를 반복하지 않는다(한도).

## 8. 아직 검증하지 않은 것

- 실제 Vercel Preview에서의 실행(배포 한도로 미실시) — 2026-12-13 17:45 이후
- 닉네임 실제 저장과 새로고침 후 서버 값 유지(DB 쓰기 승인 대기)
- 중복 닉네임 23505 경로(실제 프로필 없이는 재현 불가, 승인 대기)
- 실제 휴대폰 기기·가로 모드·발열·사운드
- 기록 저장(전투 1판) 경로와 `user_id` 부여 — 게임 플레이가 필요해 이번 범위 밖

## 9. 다음 단계

1. (2026-12-13 17:45 이후) 한도 해제 확인 → 로컬·원격 차이와 `a2a8d04` diff 확인 → 푸시 → 해당 커밋 Preview가 READY 될 때까지 확인 → 5-2 절차로 검증 → 결과를 GPT에 보고. 한도가 안 풀렸으면 푸시하지 않고 보고한다.
2. GPT 승인 시 닉네임 저장 1회 실행(`QA_ALLOW_NICKNAME_SAVE=1`)과 그 결과 기록(행 삭제 없이 생성 시각·목적·결과만 문서화).
3. 승찬 휴대폰 최종 확인 후 N3-04 완료 게이트 판정.
4. 그 뒤 C(N3-05 `syncedAt` 의미 확정)·D(H1·H2 보강 SQL 실행 준비) 순서로 진행.

> 2026-12-12 GPT 검수: 자동화 준비는 **완료** 판정. 실제 Preview 검증과 닉네임 저장은 미완료. 내일은 `a2a8d04`를 푸시한 뒤 그 커밋 기준으로 배포·검증한다(푸시 전 diff 확인 필수).
