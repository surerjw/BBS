# 독립 릴리스 후보 리허설 — Web Locks 기록 직렬화·fail-closed (CMD-20261223-005 P2, 2026-12-23)

- 목적: 통합 후보 C(Glitch·전용 음원·미승인 모드 포함)가 아닌, **최신 라이브 main 위에 Web Locks 기록 변경만** 올린 독립 릴리스 후보를 격리 worktree에서 리허설한다.
- 기준: `origin/main` **`0995204`** (코드 베이스는 Beta 6.2.0 `36e5be1`, 이후 문서 커밋만 추가된 상태. `git fetch origin` 읽기 전용, 원격 쓰기 0)
- 격리 worktree: `/workspace/BBS_release_weblocks_cmd005` · 브랜치 `tmp/release-weblocks-cmd005-20261223` (origin/main에서 분기)
- 기존 통합 후보 보존: `/workspace/BBS_candidate_c_weblocks` `tmp/candidate-c-weblocks-20261223` (`c7e41f3` — CMD-005 P0/P1 코드), `/workspace/BBS_candidate_c_sound` `ce60b77`, `/workspace/BBS_candidate_c_sync` `d370cdd` 무변경.
- **금지 준수**: `origin/main` 커밋/푸시/라이브 배포 0, `origin/glitch-v1` 변경 0, 보호 Preview 게시 0, Vercel env 0, Supabase 운영 DB 접근/변경 0, Glitch/음원/BGM·SFX/Mirror 밸런스/Root 코드 0.

## 1. 후보에 포함된 변경 (origin/main 대비)

| 파일 | 변경 | 비고 |
|---|---|---|
| `src/lib/bestRecords.ts` | +670/−? (Web Locks v1 + CMD-005 P0/P1) | 락 이름 `clocktower.records.best.v1`·`mode:'exclusive'` 유지, 저장 키·포맷·산식·cap 48 유지(마이그레이션 0) |
| `src/components/BossBattle.tsx` | +24/−? | 크로노 무한 결과 화면 '저장 대기 중/이 탭에만 보관 중' 표시 + 구독 수렴 |
| `src/components/GearKnightBattle.tsx` | +26/−? | 기어 나이트 무한 결과 화면 동일 |
| `src/components/VoidBattle.tsx` | +24/−? | 보이드 무한 결과 화면 동일 |
| `src/components/MirrorBattle.tsx` | +29/−? | 미러 무한 결과 화면 동일 |
| `src/components/TitleScreen.tsx` | +6/−? | 최고 생존 기록 아래 저장 상태 한 줄(`bestSaveStateLabel`) |
| `tests/recordsWebLocks.test.ts` | 신규 155검사 | CMD-005 P0/P1 결정론 단위 테스트(4보스 로스터 기준 조정) |
| `scripts/webLocksRecordsQa.mjs` | 신규 (45검사) | 실제 Chromium 두 탭: stale 병합·타임아웃 fail-closed·복구·폴백 |
| `package.json` | `test:records-weblocks` 추가, `npm test` 체인에 포함 | 다른 스크립트/의존성 변경 0 |

- **의도적 제외(혼입 0)**: `GlitchBattle.tsx`·`glitchBoss.ts`·`glitchRender.ts`·`public/audio/glitch.mp3`·`tests/glitch*.test.ts`·Glitch 관련 패키지 스크립트·PatchNotes Glitch 항목·음원/SFX 변경 전부 없음. `bestRecords.ts`의 `isKnownBossId`는 라이브 main과 같은 **4보스(chrono·gearknight·void·mirror)** 만 허용(통합 후보 C의 `glitch` 지원 ID 차이는 의도된 차이).
- `dist/`에서 `glitch`/`글리치`/`glitch.mp3` 문자열 **0건**, `supabase.co`/`createClient`/`VITE_SUPABASE`/`service_role` **0건**, `dist/audio/`는 기존 5트랙(chrono·gearknight·mirror·title·void)만 존재.

## 2. 검증 결과 (이 worktree, 이 후보 빌드)

| 명령 | 결과 |
|---|---|
| `npm run typecheck` | 통과 (오류 0) |
| `npx eslint src` | **0 errors**, 기존 warning 1(`BossBattle.tsx` exhaustive-deps — 변경 전부터 존재) |
| `npm test` | **21스위트 5,602검사** 통과 (기존 main 20스위트 5,447 + 신규 `recordsWebLocks` 155) |
| `npm run test:frame-pacer` | 64/64 |
| `npm run build` | 성공 `dist/assets/index-DbrMjbru.js` 509.33kB(gzip 150.20kB) SHA-256 `032a1e4e329a1faac37cefabef302ec39c626e7411a7b2fec8bbbf4acc3e51df`, css `index-DUogHkic.css` 37.41kB SHA-256 `136a91c8d59efac94cc096f0b7a3cf7ff1e047aa9c3c953b200ea3ffc05f0ee6`, `dist/index.html` SHA-256 `c01af7e3aa117531f687d015c232aa996e1829fecadbf8c1fe3274155cc25503` |
| `node scripts/bossIdFormatCheck.mjs` | 앱 BossId 유니온 4개(chrono·gearknight·void·mirror) 정규식 통과, 거부 예 7건 거부 확인 |
| `scripts/webLocksRecordsQa.mjs` (실제 로컬 dist, Chromium, `/rest/v1/**` 차단·host 전수 기록) | **45/45** — 증거 `docs/data/weblocks-20261223-cmd005-release/result.json` |
| `scripts/multiTabRecordsQa.mjs` 회귀 | **8/8** — 증거 `.../legacy-multitab/result.json` |
| `scripts/recordsIntegrityQa.mjs` `QA_TARGET=mirror` 회귀 | **15/15** — 증거 `.../records-integrity/result.json` |

### Web Locks 다중 탭 QA 45/45 요약 (독립 후보 dist)
- S1 결정론적 stale-write 창: 락 콜백 직전 다른 탭 기록(void 55,555) → 락 안 재읽기·병합으로 chrono 12,345 + void 55,555 + A 실제 기록 42,383 모두 보존, 저장 최상위 3키 유지.
- S2 실제 두 탭 동시 미러 무한 완료: 동률 규칙으로 한 탭만 저장, 최종 42,383·같은 키 1건·시드 보존.
- S3 `navigator.locks` 미지원(제거) 탭: 기존 동기 경로 저장·시드 보존·오류 0(폴백 stale 창 가능성은 한계로 기록).
- **S4 한 탭 락 보유 → 다른 탭 1,000ms 타임아웃**: B 락 요청 `aborted=true`(1000ms 후 AbortSignal), 락 점유 중 B의 `BEST_RECORDS_KEY` 쓰기 **0**, 저장소 시드만 유지, B 화면 "최고 기록 갱신! / 저장 대기 중" 표시. A가 같은 키 우수값 60,000 + 다른 키 void 55,555 커밋 후 락 해제 → B가 재획득해 락 안에서 1회만 쓰고 병합(60,000·55,555·시드 보존), B 화면은 "최고 기록 1:00"으로 수렴(낙관 갱신 표시 사라짐).
- **S5 한 탭 락 보유 → 타임아웃 → 타이틀 복귀**: 타임아웃 중 결과 화면과 **타이틀 화면 모두 '저장 대기 중'** 표시. A가 같은 키 열등값 30,000 + 다른 키 gearknight 66,000 커밋 후 해제 → B 재획득 후 B의 42,383이 최댓값으로 저장(시드·66,000 보존), 타이틀의 저장 대기 표시 해소. 락 해제 전 B 쓰기 0, 해제 후 락 안 쓰기 1회.
- 전체 요청 host `127.0.0.1:4481` 뿐(외부 도메인 0), `/rest/v1/**` 요청 0, 페이지 예외 0·콘솔 오류 0.

### 기존 기록 정책 회귀(요약)
- `recordsIntegrityQa[mirror]` 15/15: 정상 승리 1회 저장·기존 시드 2건 보존·새로고침 유지·연습/테스트/기록 없이 나가기 저장 0·손상 JSON 원문 백업+안내·Supabase 요청 0·오류 0.
- `multiTabRecordsQa` 8/8: quota 실패 탭 A(메모리만)→탭 B 저장→A 복귀 저장 시 최종 최댓값 유지·서로 다른 키 보존·storage 이벤트 수신·열등 기록 미덮음.

## 3. 롤백 단위

- 후보 전체 폐기: 이 브랜치/worktree 삭제만 하면 됨(라이브 main·보호 Preview·DB 무변경, 원격 push 없음).
- 라이브 적용 후 문제 시 롤백 단위: (1) 단일 커밋 되돌리기 — 이 후보의 코드 커밋 1개(`feat(records)` Web Locks+UI) revert 시 기록 저장은 Beta 6.2.0 이전의 동기 localStorage 경로로 복귀하며 저장 키·포맷은 동일해 데이터 손실/마이그레이션 없음. (2) 라이브 베이스 복귀는 `36e5be1`(Beta 6.2.0). `BEST_RECORDS_KEY` 파일 포맷(schemaVersion 1, 최상위 3키)은 후보 전후 동일하므로 구버전 앱도 그대로 읽는다.

## 4. 두 후보의 승인 범위 구분

| 후보 | 브랜치/worktree | 포함 범위 | 승인 상태 |
|---|---|---|---|
| **통합 후보 C + Web Locks**(`tmp/candidate-c-weblocks-20261223`, `c7e41f3`) | `/workspace/BBS_candidate_c_weblocks` | Glitch v1 + 전용 BGM/SFX + 6.2.0 동기화(DB syncId 등) + Web Locks P0/P1 + Glitch 결과 화면 pending 표시 | Glitch·음원 Preview 게시는 **미승인**. Glitch 음원 배포 이용 조건(CMD-20261223-004) 미확인 → 음원 포함 Preview 게시 전 필수 게이트 |
| **독립 Web Locks 릴리스 후보**(`tmp/release-weblocks-cmd005-20261223`, 이 문서) | `/workspace/BBS_release_weblocks_cmd005` | 최신 라이브 main(0995204) + Web Locks 기록 변경만 | `origin/main` 머지·푸시·배포는 **명시 승인 대기**. Glitch/음원/신규 모드 0이므로 Glitch 음원 이용 조건 게이트와 무관 |

## 5. 미검증·한계 (완료 표기 안 함)

- 실기기 Android/iOS 브라우저, Safari(구버전 포함), Firefox, WebKit, 물리 120/144Hz에서의 다중 탭 동작 미검증(headless Chromium 로컬 dist만).
- 운영 도메인·운영 DB env 포함 빌드에서의 스모크 미검증(이 후보는 로컬 env 없는 빌드, `/rest/v1/**` 차단 모의만).
- 미지원 환경(`navigator.locks` 없음)의 기존 동기 폴백은 동시 완료 시 좁은 stale-write 유실 창이 남는다(best-effort, 이번 보완 범위 밖).
- 락 대기 타임아웃·거부·상태 불명확 시에는 **락 없이 쓰지 않고** pendingOps·낙관 뷰를 메모리에 유지한다. 그 사이 탭 새로고침/종료/크래시 시 미커밋 변경이 사라질 수 있다(종료 시 무락 동기 쓰기 금지 정책, 숨기지 않음).
- 자동 backoff는 100·200·400·800·1,600ms(총 5회) 후 자동 재시도를 멈추고 load/submit/storage/focus/visibility/online 이벤트로 재개한다. 소진 후 loadBestRecords 자연 재개에는 1,500ms 쿨다운이 있다.
- 사람 직접 플레이(새 기록 갱신 체감·저장 대기 표시 확인) 미실시.
