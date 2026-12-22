# CMD-20261222-005 P2 — 기록 경합 설계 비교 · 10분 단일 생존 가능성 · 릴리스 체크리스트

- 로컬 `mirror-rework`·`glitch-v1`·격리 `tmp/refresh-pacing-20261222` 기준. **코드 변경 0, 새 동기화/저장 포맷 구현 0, DB/Vercel 변경 0, 배포 0.**
- 이 문서는 설계 비교·검증 가능성·릴리스 준비 문서이며 승인 전 어떤 배포에도 반영되지 않는다.

## 1. 다중 탭 동시 저장 경합 — 해결책 장단점 비교 (구현 금지, 검토만)
현황(004 P2 QA): 최고 기록은 localStorage `clocktower.records.best.v1` 단일 JSON. `submitRun` = 전체 파일 읽기(`loadBestRecords`) → `isBetter` 비교 → 전체 JSON `setItem`(read-modify-write, 잠금·버전 없음). 순차 완료·quota 실패→복귀 병합은 안전하지만 **동시 완료** 시 나중 쓰기가 앞선 탭 변경을 덮을 수 있음(저장소 수준으로 유실 재현, 실제 UI 자연 경합은 미재현).

| 방안 | 방식 | 장점 | 단점·위험 | 원자성 보장 |
|---|---|---|---|---|
| **A. Web Locks API** (`navigator.locks.request('clocktower.records', {mode:'exclusive'}, …)`) | 모든 writer 경로(submitRun·saveRecord·초기화/마이그레이션 등)가 같은 이름 락 안에서 load→merge→setItem | 모든 탭 직렬화·브라우저가 탭 종료/크래시 시 자동 해제·저장 포맷/키 무변경·코드 작음·대기 시간 무시 가능(쓰기 드묾) | 미지원 환경(구 Safari <15.4·구 WebView)은 기능 감지 후 폴백 필요·**모든 writer가 같은 락에 참여해야만 유효**(한 경로라도 우회하면 경합 남음)·async API(기존 저장 흐름 async화/qouta 예외가 락 안에서 빠져나와도 finally 해제)·락 안에서 `storage` 이벤트/메모리 최신화 순서 정의 필요 | **있음**(같은 오리진·락 참여 writer 전제) |
| B. 트랜잭션 저장(IndexedDB object store, 키별 레코드) | `readwrite` 트랜잭션으로 read-modify-write 원자 실행 | 트랜잭션 원자성·키 단위 경합 감소·용량 큼·브라우저 간 직렬화 | 기존 localStorage 포맷/마이그레이션 필요·`records.ts`·백업·quota 폴백·테스트 광범위 수정·이중 소스 기간 필요·Supabase 동기화와 별개 | **있음** |
| C. 낙관적 재확인(CAS 흉내: rev 기록 후 재읽기·불일치 시 병합 재시도) | 저장 후 재읽어 rev/updatedAt 불일치면 재시도 | 새 API 불필요·포맷 최소 변경 | localStorage에는 원자적 CAS가 없어 **두 탭이 같은 rev를 읽고 둘 다 쓰면 여전히 유실**·백오프 재시도는 확률적 완화일 뿐 보장 아님 | 없음(완화만) |
| D. 키별 저장 분할(`…v1:<boss>:<mode>:<diff>:<metric>`) | 레코드 키마다 localStorage 키 분리 | 다른 키 충돌 제거·구현 단순 | **같은 키 동시 경합은 그대로**·전체 파일 소비처/백업/마이그레이션 수정 필요 | 부분 |
| E. BroadcastChannel 리더 선출 | 한 탭만 쓰기 | 포맷 무변경 | 리더 탭 종료 시 승계 경쟁·hidden 탭 throttle·복잡도 | 조건부 |
| F. Supabase 기준 저장/RPC | 서버 트랜잭션·기기 간 | 기기 간 일관성 | 운영 DB/인증 변경(승인 경계)·비로그인/오프라인 동작 재설계·이번 출시 범위 밖 | 있음(서버) |

- **권장(승인 시)**: **A. Web Locks** + 미지원 시 현재 동작(또는 D+C)으로 저하, 저장 포맷·API·기록 산식 유지. `submitRun`·`saveRecord`·best 기록 재설정/마이그레이션 등 **모든 writer 경로**를 같은 락 이름으로 감싸고, quota 예외·락 대기 시간·탭 종료 시 자동 해제·콜백 반환값 전달을 테스트. 결정론적 검증: 독립 mock 프로필에서 두 쓰기 순서를 제어하는 storage 수준 테스트(이미 재현 하네스 있음) + `multiTabRecordsQa` 확장.
- 이 항목은 **선택적 별도 개선**이며 이번 출시 필수 아님(현재 단일 탭·순차 기록은 통과, 동시 경합만 미해결). 새 동기화/포맷 구현은 승인 전 금지.

## 2. 10분 단일 생존 시도 가능성 — **불가능 → 미검증 유지**
- **도구 제약 확인**: 이 환경의 shell 호출은 비대화형·호출당 하드 타임아웃 **300초**이며, 호출 종료 시 자식 프로세스가 정리된다. 확인 시험: `nohup node .tmp-test/heartbeat.mjs &`로 12초 하트비트 프로세스를 백그라운드 실행 → 호출 반환 직후 1초에도 로그 없음, 다음 호출(4초 후)에도 프로세스·로그 없음(죽음). 즉 **같은 브라우저/전투를 여러 명령으로 나눠 관찰하는 방식은 실제 불가능**(분리된 Playwright 브라우저·CDP 프로세스도 동일하게 종료됨). 한 호출 300초 < 600초(10분)라 단일 호출로도 불가.
- 따라서 "10분 단일 생존"은 **미검증 유지**하고, 같은 목적의 재도전 반복 테스트는 추가하지 않는다. 기존 실측(237초 한 페이지 연속 재도전 10회, Glitch 15회 400.6s 등)은 "단일 생존"이 아닌 별도 지표로만 유지.
- 향후 실행 가능 환경이 생기면 필요한 조건(기록): ① 진입 조건: Mirror 무한(불가능) 등 생존 모드에서 한 판을 600초 연속, ② 캐릭터 입력: 기존 브라우저 QA는 Space 반격·`다시 도전` 클릭만 있고 이동 입력 정책이 없어 정지 시 ~23초 패배 — 10분 생존에는 프레임별 이동(방향키/터치 조이스틱) + 반격 Space 자동 정책이 필요하며, 엔진의 reactive12 자동회피는 테스트 하네스 전용이라 브라우저 입력 자동화(별도 QA 하네스/훅) 없이는 주입 불가, ③ 모니터링: rAF p50/p99, stall, heap, 리스너, 오류, 단일 생존 시간·사이클.

## 3. 변경 목록·적용/롤백 순서·릴리스 QA 체크리스트 (문서만)

### 3-1. 브랜치별 변경 목록 (origin/main `12c99e0` 기준)
- **`mirror-rework` (로컬, 미배포)** — Mirror Beta 6.2.0 후보 + 품질/문서:
  - 밸런스: `651f7ed`(Beta 6.2.0 상향) → `de4341a`(불가능 1·2 보완, 고정 안전 23.3→10.2%·14.5→5.4%)
  - 기록/안정성: `752ae4d`(로컬 기록 무결성 quota 폴백), `190e7f2`(저장 실패·복구 병합), `5e96dbd`(Supabase env 무효값 가드), `8667784`(Vercel rewrite), `34d94de`(일시정지·생명주기·blur/hidden 입력 해제), `8ad3f0b`(소형 모바일 레이아웃)
  - QA·문서: `3c43cb7`, `4fad1a7`, `3b5dd50`, `810df6b`, `5aea902`, `32c04ba`, `188622f`, `6f025cb`, + CMD-005 P1/P2(이번 커밋)
  - **코드 변경 0(이번 CMD-005 P1)**: `scripts/mirrorFairnessC1Audit.ts`, `scripts/mirrorC1CleanupQa.mjs`, `docs/data/mirror-fairness-c1-20261222/`, 문서 2개.
- **`glitch-v1` (로컬, 미배포)** — Glitch 보스 1차 구현 + 품질 이식: `f7c3c86`(감사 4종 sync), `1821891`(기록 복구), `511ebf9`(점멸/장시간 QA), `76f4676`(주사율 계측), `c47d8b9`(BGM 404), `889cc70`(생명주기), `9eeebcd`(모바일), `c6dadf3`, `51848cf`, `846cadf`, `e402a01`, Preview 보정 `cc50678`/`3e9d476`/`6b28a00` 등. (Glitch 난이도/신규모드 변경 없음)
- **격리 `tmp/refresh-pacing-20261222` (로컬, 미배포·미적용)** — `9b4b7df`(mirror-rework+glitch-v1 머지) 위:
  - `2da0065` 공통 60Hz 고정 스텝 페이서 + 5전투 루프(+9/-1줄씩, 게임 로직 0줄)
  - `eebf9b3` CMD-004 P0 QA·문서
  - `452c183` CMD-005 P0-2 최소 시각 보정(Glitch G3 충전 링 고정 꼭짓점 폴리라인 + `drawPlayer` 무적 점멸 12f) — **그리기 전용, 판정·난이도·기록 0줄**
  - `0f6ad82` CMD-005 QA·테스트·문서
- **통합 리허설 `tmp/quality-integration-20261222` `b5793a6`**: mirror-rework+glitch-v1 머지(충돌 3건: package.json·CHANGELOG·QUALITY_CYCLE 문서 해소). 이후 커밋이 추가돼 **출시 전 재리허설 필요**.

### 3-2. 적용 순서 (각각 독립 승인 전제 — 코드 머지·푸시·배포는 명시 승인 전 금지)
1. 승인 범위 분리 확인: ① Mirror Beta 6.2.0(상향+보완+품질/문서) ② Glitch v1(신규 보스) ③ 공통 60Hz 업데이트 상한(페이서 + P0-2 점멸 최소 보정, 저FPS 정책·과거 기록 유지).
2. 격리 통합 리허설 새로 함(`mirror-rework`+`glitch-v1`+승인 시 페이싱 커밋 `2da0065`·`452c183` cherry-pick) → 충돌 해소 → 전체 테스트·빌드.
3. 승인된 범위만 `origin/main` PR로 머지·푸시(첫 배포는 ②/① 순 혹은 통합 릴리스 한 번) → Preview 스모크 → 승인 시 Production(라이브) 배포·확인. **라이브 배포 승인이 보스 완료 승인은 아님**(사람 플레이로만 완료 판정).
4. 페이싱은 승인 전까지 어떤 브랜치·배포에도 반영 금지. `452c183`은 `glitchRender.ts`와 공용 `render.ts drawPlayer`를 함께 바꾸므로 Glitch 외 보스(무적 점멸 표시) 영향 재검증 필요.

### 3-3. 롤백 순서 (마지막 적용부터 역순)
1. (적용 시) 페이싱 커밋 revert(`0f6ad82` 문서는 무관, `452c183`→`2da0065` 순 revert) 또는 페이싱만 제외한 이전 릴리스 커밋으로 복귀.
2. Glitch v1 revert/제외.
3. Mirror Beta 6.2.0 revert(상향 `651f7ed`·보완 `de4341a`·품질 수정 포함) → 이전 `origin/main` `12c99e0` 또는 라이브 Beta 6.1.0 상태로 복귀.
4. 호스팅 롤백: Vercel 이전 Production 배포로 즉시 롤백 + GitHub Pages는 revert 커밋 재배포. **localStorage 기록 스키마(`clocktower.records.best.v1`)·기록 산식·Supabase 테이블 변경 0**이라 롤백 시 데이터 마이그레이션 불필요, 기존 기록 보존.

### 3-4. Release QA 체크리스트 (승인 후 실행)
- [ ] 승인 범위·커밋 SHA 확정(① Mirror 6.2.0 ② Glitch v1 ③ 페이싱) 및 통합 리허설 브랜치 최신화
- [ ] `npm run typecheck` 0오류 · `npx eslint src` 0오류 · `npm run build` 성공
- [ ] 단위 전체: nickname·auth·chrono·achievements·void·void-fade·gear·playtest·gear-twin-room·gear-endless·gear-endless-812·void-dodge·void-endless·mirror·mirror-generator·mirror-render·mirror-battle·mirror-rampage·glitch·sound·records·glitch-draft·mirror-edge (+ 페이싱 시 `test:frame-pacer` 64)
- [ ] Mirror: `report:mirror-impossible-audit`, `report:mirror-fairness-c1`, `qa:mirror-c1-cleanup`(신규), `recordsIntegrityQa[mirror]`, `battleLifecycleQa[mirror]`, `report:balance-compare`
- [ ] Glitch: `glitchBattleQa`, `report:glitch-deep-qa`, `glitchPreviewQa`, `glitchDraftAccessQa`
- [ ] 페이싱(승인 시): `pacingQa`(general 270·modes 53), `pacingTimelineQa`(accumulation 60·timeline 7·boundary 30), `pacingInputQa` 55, `pacingBaselineCompareQa` 26, `flickerPacingQa` 7·`flickerCompositeQa` 51
- [ ] 기록/복구: `multiTabRecordsQa`(순차·quota 경로), `dbFailureQa`(로컬 mock, 운영 DB 요청 0)
- [ ] 산출물 위생: dist에 비밀·QA 데이터 0, 베이스 경로(GitHub Pages `/BBS/` vs Vercel rewrite) 확인
- [ ] 승인 후 Preview 스모크 → Production 배포 → 라이브에서 5보스 진입·기록 저장·콘솔 오류 0 확인(문서에 URL·시각·결과 기록)
- [ ] 사용자 직접 플레이 확인: Mirror 6.2.0 난이도·보완 체감, Glitch, 페이싱 고주사율 실기기 체감 — 확인 전 완료 표기 금지
- [ ] 미검증 유지 목록 최신화: 사람 플레이, 물리 120/144Hz 디스플레이, Android 실기기, 사운드 청취, Firefox/WebKit, 10분 단일 생존
