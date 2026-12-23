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

---

## 6. CMD-20261223-006 최종 호환성 검수 — 결과 (2026-12-23, 로컬 격리·미배포)

- **상태: `RELEASE_APPROVAL_PENDING`** — 이번 사이클에서 중대 신규 결함 없음. Web Locks 기술 개발 종료, `origin/main` 머지·푸시·라이브 배포는 **승찬님 명시 승인 대기**. 승인 시 이 독립 후보를 **Beta 6.2.1 후보**로 권장(코드 `ec6b43e`, CMD-006은 테스트·QA·문서만 추가해 `src/`·빌드 해시 불변).
- **코드 변경 0**: `src/` 0줄. `ec6b43e`의 빌드(`dist/assets/index-DbrMjbru.js` SHA-256 `032a1e4e…51df`, css `136a91c8…0ee6`, `dist/index.html` `c01af7e3…5503`)가 CMD-005 때와 **바이트 동일**임을 확인(재빌드 해시 일치). 추가한 것은 `tests/recordsWebLocks.test.ts` 확장(155→197검사), `scripts/webLocksCompatQa.mjs`(신규 37검사), 증거 `docs/data/weblocks-20261223-cmd006-release/result.json`, 문서뿐이다.
- **승인 경계 준수**: `origin/main` 머지/푸시/배포 0, `origin/glitch-v1` 0, 보호 Preview 게시 0, Supabase 운영 DB 접근 0, Vercel env 변경 0, 48 상한·정리 정책 변경 0, 강제 새로고침·강제 탭 종료·기록 초기화 구현 0, Glitch/음원/BGM·SFX/Mirror 밸런스/Root 코드 0. 통합 후보 `c7e41f3`·`73ae4ef`, `ce60b77`, `d370cdd` 무변경.

### 6.1 P0 — 락 재시도 경계·탭 종료 (합격 기준: 유실 0·중복 커밋 0·무락 저장 0·신규 대기 작업 잘못된 제거 0)

**① 락 획득 직전 같은 키 새 최고 기록이 `pendingOps`를 교체할 때 이전 콜백(늦은 grant 포함)이 신규 기록을 제거하지 않음 — 단위 통과**
- 구현 근거(`src/lib/bestRecords.ts`): `submitRun`이 같은 키의 미커밋 대기 op를 새 후보로 교체(`:963`)하고 새 `id`를 발급. `drainLoop`은 요청 전 `batch = pendingOps.slice()`(`:766`)로 배치를 고정하고, 커밋 성공 시 `removePendingByIds(batch)`가 **그 배치의 op id만** 제거(`:683-686`). 타임아웃 뒤 늦은 grant 콜백도 자기 `batch`만 제거하는 같은 경로(`:635-655`)를 쓴다.
- 단위 `tests/recordsWebLocks.test.ts` §17: (a) `GateLockManager`로 op1(40,000) 콜백을 붙잡은 사이 같은 키 op2(50,000) 제출 → op1 콜백 커밋 후에도 `pendingSave=true`·낙관 뷰 50,000 유지 → 다음 락에서 50,000 커밋. 쓰기 순서 `40,000→50,000` 각 1회, 락 요청 2회, 시드 보존. (b) `LateGrantOnceLockManager`로 **실제 1,000ms 타임아웃 반환 뒤 5ms 뒤 늦은 grant 콜백**이 실행되는 경로: 늦은 콜백은 op1(40,000)만 커밋·제거하고 교체된 op2(50,000)는 큐에 유지 → 다음 재시도가 50,000 커밋·pending 해소. 이중 커밋 0·무락 쓰기 0.

**② 두 탭 모두 quota 오류 → 동시 복구 시 병합·영구 저장 — 단위 + 실제 Chromium 모두 통과**
- 단위 §18: `src/lib/bestRecords.ts`를 esbuild로 두 개의 독립 모듈 인스턴스(탭 A·B)로 번들해 같은 `localStorage`·`navigator.locks`를 공유시켰다(모듈 상태 `pendingOps`·`memoryFile`은 분리). 공유 `ToggleStorage` quota 실패 중 A는 미러 50,000, B는 미러 40,000 + void 60,000을 낙관 보관(`storage=memory`·'이 탭에만 보관 중'·영구 파일은 시드만·성공 쓰기 0) → 동시 복구 → 배타 락 직렬화(`maxActive=1`)로 최종 파일 = 시드 + 미러 **50,000(최댓값 1건)** + void 60,000. 성공 쓰기 정확히 2회(탭마다 1회). 실패 시도는 성공 쓰기로 계수 0.
- Chromium `scripts/webLocksCompatQa.mjs` **S6**: 두 탭에 `BEST_RECORDS_KEY` quota 예외를 주입(다른 키 프로브는 통과) 후 두 탭이 미러 무한을 병렬 플레이 → 결과 화면 둘 다 **"이 탭에만 보관 중"**, 영구 저장소는 시드만, 두 탭 성공 쓰기 0(실패 시도만) → 쿼터 해제+탭 복귀 focus를 두 탭에 연속 적용(실측 복구 쓰기 간격 15ms) → 탭마다 정확히 1회 성공 쓰기(총 2회), 최종 파일 `chrono:normal:easy=12,345` + `mirror:endless:impossible=42,383` 1건, 두 탭 `저장 대기/이 탭에만 보관` 표시 해소. 저장 포맷 최상위 3키 유지.

**③ 실제 락 점유 탭 종료(`page.close`) 후 대기 탭 저장 완료 — Chromium 통과**
- `webLocksCompatQa.mjs` **S7**: 탭 H가 `navigator.locks.request('clocktower.records.best.v1', {mode:'exclusive'}, …)`로 실제 락을 점유한 채, 탭 T가 미러 무한 완료 → 결과 화면 "최고 기록 갱신"+"저장 대기 중", 첫 락 요청 1,000ms 후 `AbortSignal` 취소, **종료 전 T 무락 쓰기 0**·저장소 시드만 → `H.page.close()`(브라우저가 락 해제, 종료 완료 시각 기록) → T가 backoff 재시도로 재획득해 **종료 시각 이후에만** 1회 커밋(42,383)·pending 표시 해소·시드 보존·락 요청 총 2회(상한 6 이하)·오류 0.
- **S7b(한계 경계 명시)**: 대기 탭의 자동 재시도(초기 1 + backoff 5회 = 6요청, 각 1,000ms 타임아웃)를 모두 소진하면 추가 자동 요청 0(무한 재시도 금지) → 점유 탭 종료만으로는 자동 재개하지 않음(`autoAfterClose=false` 관측) → 탭 복귀 자연 이벤트(`focus`)에서 재개되어 저장 완료. 즉 **점유 탭이 재시도 창(약 9초) 안에 종료되면 S7처럼 즉시 저장**되고, 그보다 늦게 종료되면 **대기 탭으로 돌아오는 사용자 이벤트(focus/visibilityChange)가 재개 신호**가 된다. 신규 새로고침/종료/크래시 시 메모리 pending 소멸 한계는 그대로(종료 시 무락 동기 쓰기 금지 정책 유지).

### 6.2 P1 — 구버전(Beta 6.2.0)·신버전 탭 동시 사용 (`webLocksCompatQa.mjs` S8)

- 재현 환경: 같은 오리진(127.0.0.1)에서 신버전 후보 dist `/BBS/`와 **Beta 6.2.0(commit `36e5be1`) 로컬 빌드**(env 없는 빌드, 같은 기록 코드·동기 RMW·Web Locks 미참여) `/old/`를 동시에 열어 같은 `localStorage`를 공유시켰다. 구버전 dist: `index-B_Wf5fTG.js` SHA-256 `25425ea6…8958`, `index.html` `51276597…eb9f`(로컬 빌드, 저장소 미커밋, `/workspace/tmp-old620-dist`).
- 결과 37/37 포함 S8 전 항목 통과:
  1. **구버전 탭 저장 호환**: Beta 6.2.0 탭이 미러 무한 완료 후 동기 RMW로 저장(성공 쓰기 1회, **Web Locks 호출 0**). 저장 파일 최상위 키 `schemaVersion·updatedAt·records`·`schemaVersion 1`·시드 키 보존 — 신버전과 동일 키·포맷.
  2. **구버전 탭의 무락 커밋을 신버전 탭이 보존**: 신버전 탭 N의 락 요청 콜백을 게이트로 붙잡은 사이 구버전 페이지의 `localStorage.setItem` 경로(같은 Beta 6.2.0 무락 저장 경로)로 더 높은 기록 77,777을 커밋 → 게이트 해제 → N이 락 안에서 최신 파일 재읽기·병합해 **77,777 보존**(N의 낮은 42,383이 덮지 않음, 락 안 성공 쓰기 1회, 시드 보존, 결과 화면이 확정값 `최고 기록 1:17`로 수렴, pending 해소).
  3. **모든 탭 새로고침 후 정상 동작**: 구버전·신버전 두 탭 모두 새로고침 → 같은 파일 로드·기록 보존·두 탭 모두 타이틀에 `최고 생존 … 1:17` 표시(구버전 앱도 신버전이 쓴 파일을 그대로 읽음)·페이지 예외/콘솔 오류 0. 새로고침 후 신버전 탭의 플레이·저장 동작은 S6·S7에서 reload 후 저장까지 검증.
- **호환성 한계(구현 결함 아님)**: Beta 6.2.0 탭은 Web Locks에 참여하지 않으므로, 그 탭의 read→write가 같은 동기 호출 안에서 일어나는 사이 다른 맥락의 쓰기가 끼어드는 좁은 stale-write 창은 이론적으로 남는다(결정론 재현 불가). 구버전 탭이 열려 있는 동안 구버전 탭끼리의 경합도 같은 한계다. 모든 탭을 새로고침하면 신버전끼리만 동작해 보장 범위 안으로 돌아온다. 강제 새로고침·강제 탭 종료·기록 초기화는 구현하지 않는다.

### 6.3 P1 — 기록 상한 48 실효 키 개수 재검토 (조사·설계만, 상한·정리 정책 변경 0)

- **타이틀 난이도 선택 → (mode, difficulty)**: `src/game/modes.ts:84-95` `toLaunch` — `easy/normal/hard` → `mode:'normal'`, 같은 difficulty / `impossible` → `mode:'impossible', difficulty:'impossible'` / `endless` → `mode:'endless', difficulty:'impossible'`. 타이틀 카드(`TitleScreen.tsx` `CHRONO/GEAR/VOID/MIRROR_DIFFICULTIES`)도 5개 선택. 즉 유효 조합은 보스당 **5개**: `normal:easy`, `normal:normal`, `normal:hard`, `impossible:impossible`, `endless:impossible`.
- **실제 `submitRun` 저장 호출부(코드 근거)**:

| 보스 | 일반(easy·normal·hard) | 불가능(impossible) | 무한(endless) | 도달 키 |
|---|---|---|---|---|
| 크로노 | 0 — 승리 `BossBattle.tsx:719-721`·패배 `:749-760`은 DB 전투 기록만 | 0(같음) | 패배 `:753` → 1 | **1** |
| 기어 나이트 | 0 — 승리 `GearKnightBattle.tsx:745-747`·패배 `:805-807`은 DB 기록만 | 0(같음) | 패배 `:798` → 1 | **1** |
| 보이드 | 승리 `VoidBattle.tsx:690`·패배 `:755`(같은 키) → 3 | 승리·패배 → 1 | 패배 `:745` → 1 | **5** |
| 미러 | `MirrorBattle.tsx:365`(writeRecords, 승리·패배) → 3 | `:346`/`:365` → 1 | `:346` → 1 | **5** |

- **metric(`survival`/`clearTime`) 저장 경로**: `submitRun`은 항상 `metric: 'survival'`로 후보를 만든다(`bestRecords.ts:938`), 반환 키도 `bestKey(..., 'survival')`. `clearTime`은 타입(`:43`)·`normalizeEntry`(`:239,249` — 이미 파일에 있는 항목만 해석)·`isBetter`(`:888-897` — 작을수록 좋음)·DB SQL 제약(`docs/sql/N3_A_STAGE.sql`)에만 있고, **앱에서 `clearTime` 키를 생성하는 호출부는 0개**(`grep -rn clearTime src/components src/lib src/game`). `normalizeEntry`는 형식상 4보스×3모드×4난이도×2metric=96 조합을 유효로 받아들이지만 앱이 만들어 내지 않는다.
- **확정 키 개수**:
  - 현행 코드 실제 도달 최대(4보스): `1+1+5+5 =` **12키**(모두 `survival`, 여유 48−12=**36**).
  - 모든 보스가 5조합을 모두 저장한다고 가정한 상한: 4×5=`20키`(여유 28) — 단위 §19로 고정.
  - 통합 후보 C(Glitch 1차: `GLITCH_DIFFICULTIES = easy/normal/hard`, `mode:'normal'`만, `GlitchBattle.tsx:168`)까지 포함: `12+3=`**15키**(여유 33). Glitch에 불가능·무한이 추가돼도 `+5 → 17키`(여유 31).
  - `survival` 원시 격자 4보스×3모드×4난이도=48은 CMD-005에서 상한과 숫자가 같다고 적었던 값으로, **실제 생성되는 키는 12개**뿐이다. CMD-005의 "글리치 포함 51조합→3건 정리" 추정도 형식 격자 기준이었으며, 실제 저장 경로 기준으로는 통합 후보 C도 15키(상한 가정 23키)로 48 미만이라 정리가 발생하지 않는다.
  - 참고(가정): 향후 승리 모드에 `clearTime` 지표가 도입되면 4보스×(normal 3+impossible 1)=+16 → 28키, Glitch 전 모드 포함 최대 38키로 여전히 <48.
- **결론·설계 제안**: **48 상한과 정리 정책 변경 없음(코드 0줄).** Glitch 정식 출시로 기존 최고 기록이 용량 제한으로 정리되는 상황은 없다. 새 모드/지표가 추가되어 도달 키가 48에 접근할 때에만 재검토하고, 변경이 필요하면 승찬님께 별도 승인을 요청한다. (단위 §16의 48조합 테스트는 원시 격자 용량 확인으로 유지, §19가 `toLaunch` 5조합·`survival` 단일 지표·20 상한·12 실제 도달 키를 고정한다.)

### 6.4 P2 — Firefox·WebKit 대표 호환성

- 로컬 Playwright 브라우저는 `/workspace/.pw-browsers`에 `chromium-1148`·`chromium_headless_shell-1148`·`ffmpeg-1010`만 설치돼 있고 **Firefox(`firefox-1466/firefox/firefox`)·WebKit(`webkit_ubuntu20.04_x64_special-2092/pw_run.sh`) 바이너리는 없다**(실행 파일 존재 확인 `ffInstalled=false`·`wkInstalled=false`, 실행 시도 안 함·반복 안 함).
- **미검증으로 기록**: Firefox(락 획득·타임아웃·저장 복구), WebKit(락 지원 여부·저장소 접근·UI), Web Locks 미지원 환경 폴백·게임 진행은 로컬 바이너리가 없어 이번 환경에서 수행하지 못했다(미지원 폴백은 기존 Chromium S3 및 Node 미지원 테스트가 담당). Android·iOS 실기기는 사용자 확인 대기.

### 6.5 검증 결과 (CMD-006 이후, `src/` 변경 0)

| 명령 | 결과 |
|---|---|
| `npm run typecheck` | 통과(오류 0) |
| `npx eslint src` | **0 errors**, 기존 warning 1(`BossBattle.tsx` exhaustive-deps) |
| `npm test` | **21스위트 5,644검사** 통과(CMD-005 5,602 + `recordsWebLocks` 42 신규: 155→**197**) |
| `npm run test:frame-pacer` | 64/64 |
| `npm run build` | 성공 — `dist/assets/index-DbrMjbru.js` 509.33kB(gzip 150.20kB) SHA-256 `032a1e4e329a1faac37cefabef302ec39c626e7411a7b2fec8bbbf4acc3e51df`, css `index-DUogHkic.css` SHA-256 `136a91c8d59efac94cc096f0b7a3cf7ff1e047aa9c3c953b200ea3ffc05f0ee6`, `dist/index.html` SHA-256 `c01af7e3aa117531f687d015c232aa996e1829fecadbf8c1fe3274155cc25503` — `ec6b43e`와 **동일**(바이트 불변) |
| `node scripts/bossIdFormatCheck.mjs` | 4보스 통과 |
| `scripts/webLocksCompatQa.mjs`(신규) | **37/37** — `docs/data/weblocks-20261223-cmd006-release/result.json`(162.1s), 외부 도메인 요청 0·`/rest/v1/**` 0 |
| `scripts/webLocksRecordsQa.mjs` | **45/45 재사용** — 결과의 dist SHA-256이 이번 빌드와 동일(`032a1e4e…51df`)해 같은 빌드 증거로 유효(`docs/data/weblocks-20261223-cmd005-release/result.json`) |
| `scripts/multiTabRecordsQa.mjs` / `recordsIntegrityQa.mjs` `QA_TARGET=mirror` | 8/8 · 15/15 재사용(같은 dist) |
| dist 정적 점검 | `glitch`/`글리치`/`supabase.co`/`VITE_SUPABASE` 문자열 0, `dist/audio` 기존 5트랙만 |

### 6.6 최종 체크리스트·롤백 (승인 판단용)

- [x] 독립 후보 = 최신 `origin/main`(`0995204`, Beta 6.2.0 `36e5be1`) + Web Locks 기록 변경만(Glitch·음원·미승인 모드 0)
- [x] 저장 키·포맷·산식·cap 48 유지(마이그레이션 0), 4보스 로스터(`bossIdFormatCheck`) 통과
- [x] P0 합격 기준(유실 0·중복 커밋 0·무락 저장 0·신규 대기 작업 잘못 제거 0) — 단위 197·Chromium 37/37·기존 45/45
- [x] P1 구버전 공존·새로고침 후 정상 동작·업데이트 안내 문구 정리(강제 새로고침·초기화 0)
- [x] P1 cap 48 재검토(실효 최대 12키·Glitch 포함 15키·상한 48 유지, 정책 변경 0)
- [x] P2 Firefox·WebKit 설치 여부 확인 → 없음 → 미검증 기록(반복 시도 안 함)
- [x] 운영 DB·Vercel env·보호 Preview·원격 push·`origin/main` 변경 0
- [ ] **승찬님 승인**: `origin/main` 머지·푸시·GitHub Pages 라이브 배포(Beta 6.2.1 후보) — 대기
- [ ] (별건, 미승인) 통합 후보 C·Glitch 음원 보호 Preview 게시 — CMD-004 음원 이용 조건 게이트 유지

**롤백 단위**: 후보 브랜치/worktree 폐기만으로 원복(라이브·DB·원격 무변경). 라이브 적용 후 문제 시 코드 커밋(`feat(records)` Web Locks+UI, `ec6b43e`의 `src/` 변경) revert → Beta 6.2.0 동기 localStorage 경로로 복귀하며 저장 포맷(`schemaVersion 1`, 최상위 3키) 동일로 데이터 손실·마이그레이션 없음. 라이브 베이스 복귀 기준 `36e5be1`. CMD-006 커밋은 테스트·QA·문서뿐이라 롤백 대상 코드가 없다.

### 6.7 업데이트 안내 문구 (안내용으로 정리, 앱 강제 동작 0)

> **저장 방식이 바뀌었어요.** 새 버전을 받은 뒤에는 **열려 있던 CLOCK TOWER 탭을 한 번 새로고침(또는 닫았다가 다시 열기)** 해 주세요. 예전 버전(Beta 6.2.0) 탭을 새 버전 탭과 함께 계속 열어 두면 예전 탭의 저장이 새 잠금 장치를 쓰지 않아 드물게 기록이 겹칠 수 있어요. 기록은 삭제·초기화되지 않으며, 모든 탭을 새로고침하면 새 버전끼리는 항상 안전하게 합쳐집니다.

- 강제 새로고침·강제 탭 종료·기록 초기화는 구현하지 않는다. 패치노트/릴리스 노트에 위 문구를 넣는 것은 배포 승인 시 함께 결정한다(현재 코드 0줄).

### 6.8 미검증·한계 (CMD-006 기준 갱신)

- Firefox·WebKit·Safari(구버전)·Android/iOS 실기기·물리 120/144Hz 다중 탭: **미검증**(로컬 바이너리 없음/실기기 대기).
- 구버전 탭(무락) 경합의 좁은 stale 창과 구버전 탭끼리의 경합: 호환성 한계(구현 결함 아님).
- 자동 재시도 6회 소진(약 9초) 뒤에는 자연 이벤트(focus·visibility·storage·load) 전까지 pending이 메모리에만 유지된다. 그 사이 탭을 새로고침/종료하면 미커밋 변경이 사라질 수 있다(종료 시 무락 쓰기 금지, 숨기지 않음).
- 운영 도메인·운영 env 포함 빌드 스모크, 사람 직접 플레이: 미검증.

### 6.9 GPT 최종 검수 결과 (2026-12-23, GPT 스레드 응답 · 원격 커밋 없음)

- GPT 판정: **"Web Locks 기록 경합 방지 기능의 기술 개발 종료와 `RELEASE_APPROVAL_PENDING` 상태 전환을 승인할게."** "보고된 검증 범위에서는 추가 코드 수정을 요구할 만한 중대한 신규 결함이 발견되지 않았어. 특히 실제 기록 저장 가능 조합을 다시 조사해 기존 48개 상한에 대한 판단을 정정한 점도 적절해." 단 "기술 개발 종료는 라이브 배포 승인이나 보스 완료 판정과는 별개".
- 최종 QA 확인치: 전체 5,644검사(21스위트) · Web Locks 197/197(155+42) · 최종 호환성 QA 37/37 · 게임 코드 추가 변경 0줄 · 기존 빌드 해시 일치 · 독립 후보 코드 `ec6b43e` · 최종 문서 커밋 `7159667`.
- 판정표: 대기 중 신규 최고 기록 교체 합격 / 늦은 락 획득·중복 커밋 방지 합격 / 다중 탭 동시 quota 오류·복구 합격 / 락 점유 탭 종료 후 저장 합격 / 자동 재시도 소진 후 복구 정책 충족 / 구버전·신규 버전 공존 한계 명시 후 통과 / 기존 기록 저장 형식 유지 합격 / 기록 저장 개수 상한 변경 불필요 / Firefox·WebKit·실기기 미검증 / 라이브 환경 검증 배포 승인 대기.
- 상한 최종 판단: 상한 48 유지 · 기존 저장 키·파일 구조 유지 · `clearTime` 신규 저장 경로 추가 금지 · 기존 기록 정리·마이그레이션 불필요 · 향후 보스·지표가 실제 추가될 때 재검토(현재 4보스 12/48, Glitch v1 15/48, Glitch 불가능·무한 추가 가정 17/48, 5보스×5조합 가정 25/48. 형식상 유효한 외부·구형 기록까지 48 이하로 보장하지는 않음).
- 한계는 결함이 아닌 관리 항목으로 분류(구버전 탭 락 미참여 / 미지원 환경 경합 가능 / 자동 재시도 소진 후 자연 이벤트 대기 / 영구 저장 전 종료 시 메모리 소멸 / Chromium 외·실기기 미검증). "이러한 한계를 이유로 IndexedDB 전환, 새로운 저장 저널 설계, 기존 기록 구조 변경 등의 추가 개발을 시작하지 마."
- 다음 작업 **CMD-20261223-007**(Glitch 사용자 플레이 준비·전체 프로젝트 출시 준비로 전환): P0 Beta 6.2.1 독립 배포 준비(코드 수정·실제 배포 없이 배포 대상 `ec6b43e`·증거·최종 빌드 해시·패치노트 초안·기존 탭 새로고침 안내·승인 후 배포/롤백 절차·4보스 로직·밸런스 불변 확인) / P1 Glitch 통합 후보 최종 게시 준비(기능 추가 없이 음원 이용 조건 확인·자산 SHA-256·운영 DB 무연결 조건·Preview 차이·롤백·사용자 플레이·청취 체크리스트) / P2 전체 개발 문서 정합성 정리. 상세는 `docs/GPT_TO_PICKLE.md` 하단.
- 승찬님 승인 대기: ① Web Locks Beta 6.2.1 독립 배포(배포 권장, `origin/main` 머지·푸시·라이브 배포는 승인 후) ② 최신 Glitch 보호 Preview 게시(CMD-004 음원 이용 조건 확인 후 권장) ③ Glitch 정식 출시·Mirror 최종 완료 판정·Root 착수는 각각 별도.

---

## 7. CMD-20261223-007 — Beta 6.2.1 독립 배포 준비 패키지 (문서 전용, 2026-12-23)

- **상태: `RELEASE_APPROVAL_PENDING` 유지** — 코드 변경 0(`ec6b43e` 그대로), 자동 QA 재실행 0, 원격 쓰기·배포 0. 이 사이클은 `docs/RELEASE_PACKAGE_BETA_6_2_1_20261223.md` 작성과 문서 정합성 정리만 수행했다.
- 배포 패키지 문서: `docs/RELEASE_PACKAGE_BETA_6_2_1_20261223.md` — 배포 대상 코드 `ec6b43e`, 최종 빌드 SHA-256(`index-DbrMjbru.js` `032a1e4e…51df`·`index-DUogHkic.css` `136a91c8…0ee6`·`index.html` `c01af7e3…5503`), CMD-005/006 검수 증거, Beta 6.2.1 패치노트 초안, 기존 탭 새로고침 안내, 승인 후 배포 절차(`main` 머지·푸시·Pages 배포·라이브 스모크), 롤백 절차(`36e5be1` 무손실 복귀), 4보스 로직·밸런스 불변 체크리스트.
- 문서 정합성(버전·SHA·상태·cap 48): 버전 표기 후보 `Beta 6.2.1`(현재 코드 표기는 `Beta 6.2.0`, 반영은 승인 후), 코드 `ec6b43e`·빌드 해시 `032a1e4e…51df`(CMD-005/006/007 동일), 상태 `RELEASE_APPROVAL_PENDING`(이 독립 후보) / `PREVIEW_PUBLISH_PREP_COMPLETE`(통합 후보 C `73ae4ef` Glitch 게시 준비 — 후보 C 워크트리 `docs/GLITCH_PREVIEW_PUBLISH_PREP_20261223.md`), cap 48은 §6.3의 정정값(실효 12키, Glitch 1차 포함 15키, 상한 48 유지·정리 0)으로 통일.
- 통합 후보 C(`/workspace/BBS_candidate_c_weblocks` `73ae4ef`, 코드 `c7e41f3`)는 이번 사이클에서 코드·빌드 변경 0이며, 문서 정합성 갱신만 반영한다.
- 승인 옵션 요약: ① Beta 6.2.1 독립 배포(**권장** — Glitch·음원 미포함으로 음원 이용 조건 게이트와 무관) ② Glitch 통합 후보 보호 Preview 게시(음악 생성 도구 이용 조건 확인·Preview 운영 DB 무연결 조건 확인이 선행 게이트) ③ Glitch 정식 출시·main 머지(직접 플레이 후) ④ Mirror 완료 판정·Root 착수(별도).
- **GPT 최종 검수(CMD-20261223-007, 스레드 응답)**: *"모든 로컬 준비 완료 / 승찬님 승인 및 직접 플레이 대기 상태로 최종 확정."* — *"현재 승인된 작업 범위에서 추가로 진행해야 할 필수 로컬 개발 작업은 없어. 이제는 새로운 작업을 억지로 만들어 진행하기보다, 검증을 마친 후보를 그대로 보존하는 것이 적절해."* 음원 배포 이용 조건은 **확인 필요**, Preview 운영 DB 분리 확인은 **게시 전 확인**으로 유지. 신규 지시 **CMD-20261223-008** — 최종 대기 지시: 상태 **`LOCAL_PREPARATION_COMPLETE` / `USER_APPROVAL_PENDING`**, 추가 지시 전까지 코드 리팩터링·자동 QA 반복·Mirror 난이도 재조정·Glitch 신규 모드·Root·main 머지/푸시/배포·운영 DB/Vercel 변경·기존 Preview 덮어쓰기 금지. 상세는 `docs/GPT_TO_PICKLE.md` 하단.

