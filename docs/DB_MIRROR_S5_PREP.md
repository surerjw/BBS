# Mirror S5 선행 준비 — DB·배포 절차와 격리 드라이런

- 작성: 2026-12-13 (Asia/Seoul) · CLOCK TOWER 개발·QA 담당 루나
- 승인: GPT `CMD-20261213-2`(M1) — **운영 DB를 건드리지 않는 범위**에서 마이그레이션 계획 갱신·구조 비교·백업/복구·롤백·로컬 SQL 정적 검증·격리 환경 드라이런·배포 순서 작성
- 금지(유지): 운영 Supabase 접속 및 SQL 실행 / 실제 마이그레이션 / Push·PR·Merge·배포 / 기존 기록 데이터 변경
- 결론 먼저: **Mirror를 위해 DB를 바꿀 필요가 없다.** 필요한 것은 ① 읽기 전용 확인 1회 ② 코드 플래그 1줄 ③ 배포. 아래 근거와 드라이런 결과를 남긴다.

---

## 0. 한 줄

2026-12-11에 `boss_id` CHECK를 **보스 이름 나열 → 공통 ID 형식 정규식**으로 바꿔 두었기 때문에 `'mirror'`는 **이미 저장 가능한 값**이다. Mirror 계획서 초기의 "DB CHECK에 mirror 추가 + 백업 + 마이그레이션 + 롤백" 절차는 **형식 전환 이전 기준**이며, 지금은 **스키마 변경 0건**으로 S5를 진행할 수 있다.

---

## 1. 현재 DB 제약과 변경 예정 구조 비교

| 항목 | 2026-12-11 이전 | **현재(적용 완료)** | Mirror 때문에 바뀌는 것 |
| --- | --- | --- | --- |
| `boss_id` CHECK | `boss_id in ('chrono','gearknight','void')` | `boss_id ~ '^[a-z][a-z0-9_]{0,31}$'` | **없음** |
| 적용 경로 | — | Supabase migration `allow_future_boss_ids_by_format` (적용 성공 기록) | — |
| 검증 상태 | — | `convalidated = true` | — |
| 기존 행 | 139 → 146행(2026-12-11 기준) | UPDATE/DELETE/INSERT 없이 제약만 교체 | **없음** |
| RLS·정책·권한 | INSERT(anon·authenticated)·SELECT 정책 존재 | **변경 없음** | **없음** |
| 테이블·컬럼 | `result`·`boss_id`·`maze_seconds`·`hp_left`·`created_at` | **변경 없음** | **없음** |

- 근거: `docs/DB_MIGRATION_PLAN.md` §16(보스 ID 확장형 CHECK 전환) · `docs/CHANGELOG.md` 2026-12-11 항목(마이그레이션 적용) · `docs/DEVELOPMENT_ROADMAP.md` 1-1 표(공통 ID 형식 검증, 적용 완료).
- **주의**: 위 표의 "현재"는 **문서에 기록된 적용 결과**다. 이번 작업에서 운영 DB를 열어 확인하지 않았다(접촉 금지). S5 승인 후 **읽기 전용 SELECT 1회**로 제약 정의를 확인하는 항목을 절차에 넣었다(§5-1).

---

## 2. 격리 환경 드라이런 (운영 DB 무접촉)

로컬 메모리 PostgreSQL(WASM 빌드, `@electric-sql/pglite`)에서 **제약 전환 전/후를 그대로 재현**했다. 스크립트: `scripts/db/mirrorS5DryRun.mjs` · 결과 원자료: `docs/data/mirror-s5/dryrun.json`

| 단계 | 결과 |
| --- | --- |
| 나열 제약(`chrono/gearknight/void`)에 `'mirror'` INSERT | **거부** (violates check constraint) — 형식 전환 전에는 실패하는 것이 정상 |
| 제약을 형식 정규식으로 교체 | 성공, 기존 행 수 **보존**(전 2 → 후 2) |
| 형식 제약에 `'chrono'·'gearknight'·'void'·'mirror'` INSERT | **전부 성공** |
| `'Mirror'·'mirror-1'·'mirror!'·'1mirror'·'_mirror'·''·33자` INSERT | **전부 거부** (7/7) |
| 제약 정의 확인 | `CHECK ((boss_id ~ '^[a-z][a-z0-9_]{0,31}$'::text))`, `convalidated = true` |
| 판정 요약 | `legacyRejectsMirror: true` · `formatAcceptsMirror: true` · `invalidIdsRejected: true` · `rowsPreserved: true` |

- 재현:
  ```bash
  cd /workspace/tmp-mirror-db            # 저장소 밖 임시 디렉터리
  npm i @electric-sql/pglite             # 저장소 package.json은 건드리지 않음
  node /workspace/BBS_boss_work/scripts/db/mirrorS5DryRun.mjs
  ```
- 한계: 실제 Supabase가 아니라 같은 PostgreSQL 엔진의 WASM 빌드다. 확인한 것은 **CHECK 식의 동작**이고, 운영 DB의 실제 제약 정의·권한·RLS는 §5-1의 읽기 전용 확인으로만 확정된다.

---

## 3. 로컬 SQL 정적 검증 — 앱이 보내는 값이 제약을 통과하는가

`scripts/bossIdFormatCheck.mjs`로 앱의 `BossId` 유니온과 기존 저장값을 같은 정규식에 대조했다. 결과:

| id | 길이 | 정규식 통과 | 앱 타입에 존재 |
| --- | --- | --- | --- |
| `chrono` | 6 | ✅ | ✅ |
| `gearknight` | 10 | ✅ | ✅ |
| `void` | 4 | ✅ | ✅ |
| `mirror` | 6 | ✅ | ✅ |

- 거부 예 7종(`Mirror`·`mirror-1`·`mirror!`·`1mirror`·`_mirror`·빈 문자열·33자) 모두 **거부** 확인.
- 즉 **앱이 실제로 보내는 `boss_id` 값은 전부 DB 제약을 통과**한다. 저장 실패로 기록이 유실될 경로는 이 검사에서 없다.
- 한계: DB에 직접 질의한 것이 아니라 같은 식을 로컬에서 재현한 검사다. 운영 제약이 문서와 다르면 §5-1 확인에서 잡힌다.

---

## 4. 백업·복구 (스키마 변경이 없으므로 범위 축소)

> **GPT 검수(`CMD-20261213-3`) 지적 반영**: "DB 스키마 변경이 불필요하다"와 "S5에서 DB 검증이 불필요하다"는 **다른 문제**다. 아래 §4-1에 S5에서 실제로 확인할 DB 항목을 따로 두었다.
> 또한 **`MIRROR_DB_ENABLED=false`는 앱 기능 비활성화 수단이며 DB 자체의 롤백이 아니다.** 이미 저장된 미러 행은 그 플래그로 사라지지 않는다.

| 항목 | 이번 S5에서 |
| --- | --- |
| 스키마 백업 | **불필요** — DDL 0건 |
| 데이터 백업 | **불필요** — 기존 행을 수정·삭제하지 않는다. 새 행(미러 기록)만 추가된다 |
| 복구 계획 | 미러 기록이 문제를 일으키면 **`MIRROR_DB_ENABLED=false` + 재배포**로 **저장을 즉시 멈춘다**(= 앱 수준 비활성화). 이미 저장된 미러 행은 그대로 남으며, 지우려면 별도 승인이 필요하다 |
| 미러 행 정리(필요해질 때) | 별도 승인 후 `delete from clock_tower_records where boss_id = 'mirror' and created_at >= '<배포 시각>'` — **행 단위 확인 후 실행**, 다른 보스 행은 건드리지 않는다 |
| 기존 3보스 기록 | **변경 0건** (읽기·쓰기 모두 `boss_id`로 구분) |

> 참고: 2026-12-11 Void 마이그레이션 때는 실제 DDL이 있었으므로 백업·스냅숏·ROLLBACK 리허설을 했다(`DB_MIGRATION_PLAN.md` §10). **이번에는 그 절차가 필요 없다.** 필요한 경우를 대비해 절차 자체는 그 문서에 남아 있다.

### 4-1. S5에서 실제로 확인해야 하는 DB 항목 (스키마 변경과 별개)

| # | 항목 | 방법 | 합격 기준 |
| --- | --- | --- | --- |
| DB-1 | **운영 DB 읽기 전용 확인** | SELECT 1회로 `pg_get_constraintdef` + `convalidated` | 형식 정규식·`true` (다르면 즉시 중단) |
| DB-2 | **미러 기록 저장 검증** | 플래그 전환 후 실제 1판 → insert 결과·조회 | `boss_id='mirror'` 1행 저장·조회 성공 |
| DB-3 | **기존 3보스 기록 회귀** | 크로노·기어·Void 각 1판, 목록 조회 | 기존 기록 손실·표시 이상 0 |
| DB-4 | **기록 중복·오염 검사** | 1판당 insert 1행인지, 중복 insert·빈 값 0인지 확인 | 중복 0 · 빈 값 0 · 다른 boss_id 값 없음 |
| DB-5 | **미러 활성화·비활성화 검증** | 플래그 on/off 각각 1판 | on=저장, off=저장 안 됨(이미 저장된 행은 유지) |

---

## 5. 배포 순서와 실패 시 복구

### 5-1. 실행 순서 (모두 승인 후)

| # | 단계 | 확인 방법 | 실패 시 |
| --- | --- | --- | --- |
| 0 | **읽기 전용 DB 확인 1회** — 제약 정의가 형식 정규식인지 | `select pg_get_constraintdef(oid), convalidated from pg_constraint where conname='clock_tower_records_boss_id_check';` (SELECT만) | 다르면 **즉시 중단**하고 이 문서 §1을 실제 상태로 정정, 이후 단계 진행 금지 |
| 1 | `MIRROR_DB_ENABLED = true` (코드 1줄) | `src/lib/records.ts` diff 1줄 | — |
| 2 | 로컬 개발 서버에서 미러 1판 → 기록 저장 | 네트워크 탭 `POST /rest/v1/clock_tower_records` **201**, 조회 시 `boss_id='mirror'` 1행 | 400/403이면 제약·RLS 확인. 2회 연속 같은 오류면 플래그를 되돌리고 원인 분석 보고 |
| 3 | typecheck·eslint·전체 테스트·build | 4,670검사 + 1줄 변경 | 실패 시 배포 중단 |
| 4 | `origin/main` 푸시 → PR → Merge | CI typecheck·build success | 실패 시 머지하지 않고 로컬 유지 |
| 5 | GitHub Pages 배포 | Actions success, 라이브 URL 타이틀 버전 **Beta 5.0.0** | 배포 실패 시 이전 배포 유지(롤백 커밋) |
| 6 | 라이브에서 미러 진입·1판 | 타이틀 → 미러 → 보통 → 승리/패배, 기록 1건 저장·조회 | 저장 실패 시 2번과 동일 대응 |
| 7 | 기존 3보스 회귀 | 크로노·기어·Void 각 1판 진입, 기록 조회 정상 | 이상 시 플래그 되돌리고 조사 |

- **버전 표기**: 신규 보스이므로 `Beta 4.2.11` → **`Beta 5.0.0`**. 타이틀·패치노트 모달·CHANGELOG·로드맵을 같은 커밋에서 맞춘다.
- **패치노트 문구 원칙**(GPT 지시): 미러 구현 내역은 기록하되 **정식 반영 전에는 "예정"으로 구분**한다. 지금 패치노트에 들어가 있는 폭주 항목도 이 원칙을 따른다.

### 5-2. 되돌리기(롤백) 요약

| 상황 | 조치 | 소요 |
| --- | --- | --- |
| 미러 기록 저장이 문제를 일으킴 | `MIRROR_DB_ENABLED=false` 커밋 → 재배포 | 배포 1회 |
| 라이브에서 미러 자체에 문제 | `main`을 직전 배포 커밋으로 되돌리는 커밋 → 재배포(강제 푸시 금지) | 배포 1회 |
| DB에 이상한 미러 행 | 별도 승인 후 행 단위 삭제(§4) | — |
| 버전 표기 문제 | PATCH로 내림(`Beta 5.0.1` 등) + 패치노트 정정 | 배포 1회 |

---

## 6. 이번 M1에서 하지 않은 것

- 운영 Supabase 접속·SQL 실행 **0건** (읽기 전용 확인도 승인 전이라 하지 않았다)
- 푸시·PR·Merge·배포 **0건**
- `MIRROR_DB_ENABLED` 전환 **없음** (`false` 유지)
- 실제 마이그레이션 **없음**(할 것도 없다)
