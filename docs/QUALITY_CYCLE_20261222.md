# CLOCK TOWER 품질 개선 2차 사이클 (CMD-20261222-001) — `mirror-rework` 로컬

- 실행일: 2026-12-22 (Asia/Seoul) · 브랜치: `mirror-rework` (로컬 전용, `origin/main` 머지·푸시·배포 0건)
- 범위: GPT(`CMD-20261222-001`) P0-1 · P1 4건 · P2-1. **Root 등 다음 보스 착수 0 · 난이도/형태/밀도/시간표 수치 변경 0.**
- 승인 경계: `origin/main` 푸시·배포, Vercel 환경변수/보호 변경, 운영 DB 변경·접근 전부 보류. 실제 키 조회·공개 0.
- 버전 표기: `Beta 6.1.0` 유지 (로컬).

## 항목별 결과 요약

| 항목 | 기준선 | 변경 파일 | 커밋 | 검증 결과(자동) | 미검증 |
|---|---|---|---|---|---|
| P0-1 Vercel 흰 화면 | `main`에 `/BBS/(.*)` rewrite 없음 → `/BBS/assets/*` 404 | `vercel.json` | `8667784` | `vercelRewriteQa`: vercel/pages 두 모형 200·MIME 정상·404 0·콘솔 0·오디오 200·배틀 진입·새로고침 (`docs/data/p01-vercel-20261222/`) | 실제 Vercel prod 배포 |
| P0-1 env 무효값 가드 | `VITE_SUPABASE_URL=not-a-url` 시 모듈 평가 중 흰 화면 | `src/lib/supabaseClient.ts` | `5e96dbd` | env 3종(누락·무효·더미 유효): 앱 정상 표시·누락/무효 요청 0·콘솔 0, 더미는 GET 1회 후 오류 표시 (`docs/data/p01-vercel-20261222/`) | 실제 prod env |
| P1-1 일시정지·생명주기 | blur/hidden 시 입력 고착, QA 훅 필드 부족 | `MirrorBattle.tsx` | `34d94de` | `battleLifecycleQa` Mirror **38/38**: pause 3상태 동결·복귀, blur/touchCancel 입력 초기화, 3회 왕복, 무한 pause·기록 없이 나가기 2단계·폭주 연습 pause (`docs/data/p11-lifecycle-20261222-mirror/`) | 안드로이드 실기기 |
| P1-2 소형 모바일 | 연습 툴바 393px 확장·40px 버튼, 320×568 조이스틱/intro 겹침, 패치노트 닫기 38px | `MirrorBattle.tsx`·`PatchNotesModal.tsx` | `8ad3f0b` | `smallMobileQa` Mirror **421/421**: 6 세로 뷰포트(DPR 1/2/3)·가로 2종, 넘침/잘림/겹침 0, 주요 터치 44×44, 캔버스 480² (`docs/data/p12-mobile-20261222-mirror/`) | 실기기 터치감 |
| P1-3 시인성·점멸 합성 | 미측정 | 없음(검증 전용) `scripts/visibilityFlashQa.mjs` | `3c43cb7` | M1 균열선 실측 대비 **16.9:1**·셀 최대 주기 2.41Hz(<3Hz)·큰 변화 0.2회/s·1프레임 최대 ΔL 0.0437(단발 피격/전환)·흑백/색각 모사 4종 (`docs/data/p13-visibility-20261222-mirror/`) | 색맹 사람 판독·의학적 안전 보증 |
| P1-4 로컬 기록 무결성 | quota 후 메모리 기록 유실 | `src/lib/bestRecords.ts`·`tests/recordsIntegrity.test.ts`·`scripts/recordsIntegrityQa.mjs` | `752ae4d` | 단위 **53검사**·브라우저 **15/15**(독립 프로필·supabase 차단·시드 보존·결과 1건·재도전/종료 0·무한 기록없이 나가기 0·연습 0·테스트 0·새로고침 유지·손상 백업·DB 0) (`docs/data/p14-records-20261222-mirror/`) | 사용자 실제 브라우저 저장소 |
| P2-1 Mirror 엣지 케이스 | 기존 하네스에 미검증 경계 | `tests/mirrorEdge.test.ts` | `4fad1a7` | **490검사**: 16표+연습 창 종료 잔존 판정/예고 0·C1 ±60 경계 포함/제외·M1 5형태 예고→판정 첫 프레임 일치·hard+ 2차·무한 8/10/12/13/20 파라미터·검증·동시공격 ≤2·14사이클 흐름·폭주 120/1320/1440/90 경계·단계 전환/실패 반격/연습 HP carryover·기록 정책 | — (순수 함수) |

## P1-3 / P2-1 추가 근거
- P1-3 합성 샘플은 실제 전투 캔버스를 rAF로 300프레임(5초) 샘플링한 8×8 셀 휘도 시계열이며, 3주기 이상 확인된 셀만 주기 점멸로 counted했다(Mirror M1은 렌더 코드상 점멸 효과 없음, 2.41Hz는 연속 경고/판정 전환과 단발 피격 피드백). 자동 검증은 사람 반응·의학적 안전 보증이 아니다.
- P2-1은 기존 `mirrorBoss` 894 · `mirrorGenerator` 166 · `mirrorRender` 47 · `mirrorBattle` 122 · `mirrorRampage` 31 검사를 재실행한 상태에서 490검사를 추가했다. 재현된 결함 0건 → 코드 변경 0줄.

## 전체 회귀 (mirror-rework, 2026-12-22)
- `npm run typecheck` 통과 · `npx eslint src` **오류 0**(기존 경고 1: `BossBattle.tsx:1156`).
- `npm run build`: `dist/assets/index-CcBR9ACE.js` 492.00kB(gzip 143.91kB) · `index-DUogHkic.css` 37.41kB(gzip 6.79kB).
- 전체 테스트 **5,398검사 통과**: nickname 76 · auth 67 · chronoCurve 404 · achievements 51 · voidBoss 545 · voidCollapseFade 37 · gearKnight 81 · playtest 91 · twinThrow 1398 · gearEndless 205 · gearEndless812 485 · voidDodge 51 · voidEndless 104 · mirrorBoss 894 · mirrorGenerator 166 · mirrorRender 47 · mirrorBattle 122 · mirrorRampage 31 · recordsIntegrity 53 · mirrorEdge 490.
  - 참고: `test:mirror-generator` 단독 183초로 일괄 실행이 300초 도구 제한에 걸려, 동일 스크립트를 구간별로 나눠 실행해 전부 exit 0을 확인했다(테스트 실패 아님).

## 변경 파일 목록 (이번 사이클, mirror-rework)
- `vercel.json` — `/BBS/(.*)` → `/$1` rewrite (GitHub Pages base `/BBS/` 유지, 빌드·게임 코드 무변경)
- `src/lib/supabaseClient.ts` — env 무효값 가드(`createSupabaseClient` try/catch → null)
- `src/components/MirrorBattle.tsx` — blur/hidden 입력 초기화·연습 툴바 wrap/44px/`shrink-0`·320×568 intro 스케일·QA 훅 필드
- `src/components/PatchNotesModal.tsx` — 닫기 버튼 44×44
- `src/lib/bestRecords.ts` — quota 메모리 폴백 유지
- `scripts/`: `vercelRewriteQa.mjs`·`battleLifecycleQa.mjs`·`smallMobileQa.mjs`·`visibilityFlashQa.mjs`·`recordsIntegrityQa.mjs`
- `tests/`: `recordsIntegrity.test.ts`·`mirrorEdge.test.ts`
- `docs/data/p01-*`·`p11-*`·`p12-*`·`p13-*`·`p14-*`

## 저장소·DB 접근
- Supabase/운영 DB 요청 **0건**(브라우저 QA에서 supabase.co 요청 abort·계수 0).
- localStorage는 Playwright 독립 프로필에서만 읽고 썼다(사용자 실제 브라우저 저장소 무변경).

## 미검증 (완료 표기 금지)
- 사람 직접 플레이 0판 · 안드로이드 실기기 0회 · 사운드 청취 0회 · 색맹/저시력 사람 판독 0회.
- `origin/main` 반영·Vercel 배포·Vercel 환경변수 설정: **승인 대기**(로컬 커밋만 존재). Glitch 사이클(별도 브랜치 `glitch-v1`)의 P0-2·P2-2는 이 브랜치에 포함되지 않는다.
