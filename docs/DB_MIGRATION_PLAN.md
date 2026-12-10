# CLOCK TOWER — DB 마이그레이션 계획서 (Void 보스 `boss_id` 확장)

- 작성일: 2026-12-11 (Asia/Seoul)
- 작성: CLOCK TOWER 개발·QA 담당 피클
- 대상: Supabase 프로젝트 `mzuqlnajrxugutqdvnoi` (ap-northeast-1, Free 플랜) / 테이블 `public.clock_tower_records`
- 목적: 3번 보스 **Void**의 전투 기록을 저장할 수 있도록 `boss_id` CHECK 제약을 `'chrono', 'gearknight'` → `'chrono', 'gearknight', 'void'`로 확장
- 근거: 사용자(승찬) 확정 사항 — "DB 변경은 백업 및 마이그레이션 계획 확인 후 승인" (2026-12-11, `docs/DEVELOPMENT_ROADMAP.md` G1-01 확정 내용)
- **이 문서는 계획서입니다. 아래 승인란에 체크가 되기 전까지 실제 DB는 어떤 것도 변경하지 않습니다.**

---

## ✅ 승인 표시란 (승찬님 직접 확인용)

| 항목 | 상태 |
| --- | --- |
| 계획서 검토 | ⬜ 검토 전 / ⬜ 검토함 |
| 최종 승인 | **⬜ 대기 중** (승인 시 체크) |
| 실제 DB 적용 | ⬜ 미적용 (승인 전) / ⬜ 적용 완료 |
| 적용일 | ____년 __월 __일 |
| 적용자 | ________________ |

- [ ] **승인함 (작성자 확인 완료)** — 위 7개 항목(현재 구조·변경 내용·데이터 영향·백업·마이그레이션 SQL·롤백·적용 후 검증)을 모두 확인했고, 5장 SQL을 실행해도 된다.
- [ ] 보류 — 아래에 이유를 적어 주세요: ______________________________

> 승인 전까지 앱은 Void 전투 기록을 **로컬 최고 기록 저장소(`localStorage`)에만** 저장하고, DB 저장은 시도하지 않습니다(4-3 참고). 승인 체크는 이 문서의 해당 줄을 편집해 `[x]`로 바꾸면 됩니다.

---

## 1. 현재 DB 구조 (실제 확인)

확인 방법: Supabase 대시보드 → Table Editor → `clock_tower_records` → **Definition**(2026-12-11 08:27 KST 조회), 같은 테이블 Data 화면(총 **134 records**), 그리고 Data API 읽기 조회.

```sql
create table public.clock_tower_records (
  id uuid not null default gen_random_uuid (),
  result text not null,
  maze_seconds integer not null default 0,
  hp_left integer not null default 0,
  created_at timestamp with time zone not null default now(),
  boss_id text not null default 'chrono'::text,
  constraint clock_tower_records_pkey primary key (id),
  constraint clock_tower_records_boss_id_check check (
    (boss_id = any (array['chrono'::text, 'gearknight'::text]))
  ),
  constraint clock_tower_records_result_check check (
    (result = any (array['victory'::text, 'defeat'::text]))
  )
) TABLESPACE pg_default;
```

| 항목 | 확인된 내용 |
| --- | --- |
| 컬럼 | `id` uuid PK / `result` text NOT NULL / `maze_seconds` integer NOT NULL 기본 0 / `hp_left` integer NOT NULL 기본 0 / `created_at` timestamptz NOT NULL 기본 `now()` / `boss_id` text NOT NULL 기본 `'chrono'` |
| 제약 이름(실제) | `clock_tower_records_pkey`, **`clock_tower_records_boss_id_check`**, `clock_tower_records_result_check` |
| 인덱스 | PK(`id`) 외 없음 (Table Editor 정의에 추가 인덱스 없음) |
| RLS | **활성화됨**. 정책 2개 (Table Editor의 `RLS policies 2` 표시로 확인) — ① `Anyone can read records` (SELECT, anon·authenticated, `USING (true)`) ② `Anyone can insert records` (INSERT, anon·authenticated, `WITH CHECK (result IN ('victory','defeat'))`) |
| 권한 | `anon`, `authenticated` 에 SELECT·INSERT 부여 (초기 마이그레이션 SQL) |
| 행 수 | **134건** (Data 화면 기준, 2026-12-11 08:27 KST) |
| 데이터 분포 | chrono 패배 52 / chrono 승리 24 / gearknight 승리 30 / gearknight 패배 28 — **`boss_id`가 'chrono'·'gearknight' 외인 행 0건, NULL 0건** |
| 생성 시각 범위 | 2026-12-09 10:54 UTC ~ 2026-12-10 23:07 UTC |
| 값 범위 | `maze_seconds` 12 ~ 14,587 (14,587은 벽시계 측정 시절의 비정상 기록, 수정 전 데이터) / `hp_left` 0,1,2,4,5 |
| 저장소 마이그레이션 파일 | `supabase/migrations/20261207055252_create_clock_tower_records.sql`, `supabase/migrations/20261210000100_add_boss_id_to_records.sql` — 위 실제 정의와 일치 |

> 참고: 이번 작업 중 DB에 대해 실행한 것은 **읽기(SELECT)뿐**입니다. 스키마·데이터 변경 0건.

## 2. 변경할 테이블과 컬럼/제약조건

| 대상 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 테이블 `public.clock_tower_records` | — | 변경 없음(테이블 자체 유지) |
| 컬럼 | 변경 없음 (새 컬럼 추가 없음) | 변경 없음 |
| 제약 `clock_tower_records_boss_id_check` | `check (boss_id in ('chrono','gearknight'))` | `check (boss_id in ('chrono','gearknight','void'))` |
| 그 외 제약·인덱스·RLS·권한 | — | 변경 없음 |

- 방식: 기존 CHECK 제약을 **DROP 후 같은 이름으로 재생성**합니다(PostgreSQL은 CHECK 조건만 바꾸는 `ALTER CONSTRAINT`를 지원하지 않음).
- 새 컬럼(`mode`, `survival_seconds` 등) 추가는 **이번 마이그레이션에 포함하지 않습니다.** 무한모드 기록은 현재 로컬 `bestRecords`가 담당하고, 서버 기록 확장은 로그인(N3) 설계와 함께 별도 계획서로 다룹니다. → 이번 변경을 최소화하는 이유입니다.

## 3. 기존 데이터에 미치는 영향

| 영향 | 판정 | 근거 |
| --- | --- | --- |
| 기존 행 무효화 | **없음(0건)** | 새 조건은 기존 조건의 상위 집합이다. 기존 134행은 모두 `'chrono'` 또는 `'gearknight'`이므로 새 제약을 모두 만족한다(1장 분포 확인). |
| 데이터 변경·삭제 | **없음** | DDL만 수행하며 DML은 실행하지 않는다. |
| 쓰기 중단 시간 | **거의 없음** | 134행 규모의 CHECK 검증 + 짧은 `ACCESS EXCLUSIVE` 락. SQL Editor에서 1초 이내로 끝나는 작업이며, 그 사이 INSERT는 대기 후 정상 처리된다. |
| 앱 동작 | **개선** | 마이그레이션 후 Void 전투 기록이 `clock_tower_records`에 저장되고 타이틀 "최근 전투 기록"에 표시된다. 마이그레이션 전에는 void INSERT가 `23514`(check violation)로 거부되므로 앱이 이를 감지해 로컬 저장으로 대체한다(4-3). |
| RLS 보안 | **변경 없음** | 정책은 `result` 값만 검사하므로 void 확장과 무관하다. (B-08: 익명 임의 insert 가능 문제는 이번 변경으로 악화되지도 개선되지도 않음 — N3에서 다룸) |

## 4. 백업 방법과 백업 확인 방법

### 4-1. 먼저 확인된 사실: 현재 플랜에는 자동 백업이 없다

- Supabase 대시보드 → Database → Backups 화면에 **"Free Plan does not include project backups."** 경고가 표시된다(2026-12-11 조회).
- 따라서 **수동 백업 2중화**로 진행한다. (Pro 플랜의 7일 백업/PITR에 의존하지 않는다.)

### 4-2. 백업 절차 (승인 후, 마이그레이션 직전에 실행)

**B-1. DB 내 스냅숏 테이블(주 백업)**

```sql
-- 1) 스냅숏 테이블 생성 (데이터 + 스키마 복사)
create table public.clock_tower_records_backup_20261211 as
select * from public.clock_tower_records;

-- 2) 확인: 건수가 134와 같아야 한다
select
  (select count(*) from public.clock_tower_records)                    as live_rows,
  (select count(*) from public.clock_tower_records_backup_20261211)    as backup_rows;

-- 3) 확인: 내용 지문(fingerprint)이 같아야 한다 (정렬 후 md5)
select md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                      hp_left || '|' || created_at::text || '|' || boss_id,
                      ',' order by created_at, id)) as live_md5
from public.clock_tower_records;

select md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                      hp_left || '|' || created_at::text || '|' || boss_id,
                      ',' order by created_at, id)) as backup_md5
from public.clock_tower_records_backup_20261211;
```

**B-2. 파일 내보내기(보조 백업, DB 밖)**

```sql
-- SQL Editor에서 실행 후 결과를 CSV로 저장 (또는 Table Editor 우측 상단 Export)
select * from public.clock_tower_records order by created_at;
```
- 이번 계획 단계에서도 같은 내용을 Data API(SELECT)로 이미 내려받아 두었다: 워크스페이스 `tmp-void/rows.json`(**134행**, 2026-12-11 08:26 KST). DB 밖 사본이므로 마이그레이션 SQL이 실패해도 이 파일로 복원 가능하다.
- 파일 사본은 저장소에 커밋하지 않는다(공개 저장소).

### 4-3. 백업 확인 기준 (모두 통과해야 다음 단계로 진행)

| 확인 항목 | 통과 기준 |
| --- | --- |
| 건수 | `live_rows` = `backup_rows` = **134** |
| 지문 | `live_md5` = `backup_md5` |
| 시간 범위 | 최소 `created_at` = `2026-12-09 10:54:50+00`, 최대 = `2026-12-10 23:07:21+00` |
| 보스 분포 | chrono 76 / gearknight 58 (합 134) |
| 파일 사본 | `rows.json` 파싱 성공, 134개, `boss_id` NULL 0 |

### 4-4. 앱 쪽 안전장치(승인 전/실패 시에도 게임이 깨지지 않게)

- 마이그레이션 승인 전까지 앱은 **Void 런의 DB 저장을 호출하지 않는다**(`VOID_DB_ENABLED = false` 상수).
- 만약 승인 후에도 제약 때문에 INSERT가 실패하면 `saveRecord` 오류를 잡아 **로컬 `bestRecords`만 저장**하고 화면에는 아무 오류도 띄우지 않는다(기존 `.catch(() => {})` 경로 + void 전용 가드).
- 즉 DB 변경이 실패하거나 늦어져도 Void 플레이는 정상 동작하고, 기록은 기기 로컬에 남는다.

## 5. 마이그레이션 SQL (실행 전 상태)

> 실행 위치: Supabase 대시보드 → SQL Editor (postgres 롤). **아래 블록을 그대로 실행한다.** 실행 전 상태 = 1장의 정의(제약 `clock_tower_records_boss_id_check`가 `'chrono','gearknight'`만 허용).

```sql
-- ============================================================
-- CLOCK TOWER: clock_tower_records.boss_id CHECK 확장 (void 추가)
-- 실행 전 확인: 제약 이름이 clock_tower_records_boss_id_check 인지
-- ============================================================
begin;

-- 0) 실행 전 상태 기록 (결과를 캡처해 두세요)
select count(*) as rows_before,
       count(*) filter (where boss_id = 'void') as void_rows_before
from public.clock_tower_records;

select conname, pg_get_constraintdef(oid) as def_before
from pg_constraint
where conrelid = 'public.clock_tower_records'::regclass
  and conname = 'clock_tower_records_boss_id_check';

-- 1) 기존 제약 제거 (이름 고정, IF EXISTS로 멱등하게)
alter table public.clock_tower_records
  drop constraint if exists clock_tower_records_boss_id_check;

-- 2) 같은 이름으로 확장 재생성
alter table public.clock_tower_records
  add constraint clock_tower_records_boss_id_check
  check (boss_id in ('chrono', 'gearknight', 'void'));

-- 3) 실행 후 상태 기록
select conname, pg_get_constraintdef(oid) as def_after
from pg_constraint
where conrelid = 'public.clock_tower_records'::regclass
  and conname = 'clock_tower_records_boss_id_check';

select count(*) as rows_after
from public.clock_tower_records;

commit;
```

- 이 SQL은 **테이블·컬럼·데이터를 건드리지 않고, RLS·권한·워크플로 파일도 건드리지 않는다.**
- `NOT VALID`를 쓰지 않는 이유: 기존 134행이 모두 새 조건을 만족함을 1장에서 확인했고, 검증 비용이 무시할 수준이기 때문이다. (만약 행 수가 수십만 건으로 늘어나면 `NOT VALID` + `VALIDATE CONSTRAINT` 2단계로 바꾼다.)
- 실행이 끝나면 `supabase/migrations/20261211090000_allow_void_boss_id.sql` 파일로 저장소에 기록을 남긴다(이미 이 계획 커밋에 동봉).

## 6. 실패 시 롤백 방법

### 6-1. 즉시 롤백 (제약만 원상복구)

```sql
begin;

-- void 행이 이미 생겼다면, 좁은 제약을 다시 걸기 전에 먼저 옮기거나 지워야 한다.
-- (지우기 전에 백업 테이블로 옮겨 데이터 손실을 막는다)
insert into public.clock_tower_records_backup_20261211
select * from public.clock_tower_records r
where r.boss_id = 'void'
  and not exists (select 1 from public.clock_tower_records_backup_20261211 b where b.id = r.id);

delete from public.clock_tower_records where boss_id = 'void';

alter table public.clock_tower_records
  drop constraint if exists clock_tower_records_boss_id_check;

alter table public.clock_tower_records
  add constraint clock_tower_records_boss_id_check
  check (boss_id in ('chrono', 'gearknight'));

commit;
```

### 6-2. 데이터까지 되돌려야 할 때

```sql
-- 스냅숏 시점 이후 새로 쌓인 정상 기록은 남기고, 손상/유실분만 되돌린다
insert into public.clock_tower_records
select * from public.clock_tower_records_backup_20261211 b
where not exists (select 1 from public.clock_tower_records l where l.id = b.id);
```

- 기존 134행은 DDL만으로는 변하지 않으므로(3장), 통상 롤백은 6-1의 제약 복구만으로 충분하다.
- 파일 사본(`tmp-void/rows.json`)은 스냅숏 테이블까지 사라진 최악의 경우를 위한 마지막 수단이다.
- 롤백 후 앱은 자동으로 승인 전 동작(Void 기록 로컬 저장)으로 돌아간다. 코드 수정은 필요 없다.

## 7. 적용 후 검증 방법

### 7-1. DB 검증 (SQL Editor, 데이터를 남기지 않는 트랜잭션)

```sql
-- ① 제약 정의가 확장되었는지
select pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.clock_tower_records'::regclass
  and conname = 'clock_tower_records_boss_id_check';
-- 기대: CHECK ((boss_id = ANY (ARRAY['chrono'::text, 'gearknight'::text, 'void'::text])))

-- ② 기존 행 보존 확인
select count(*) from public.clock_tower_records;   -- 기대: 134 (또는 마이그레이션 직전 값과 동일)

-- ③ void 삽입 성공 확인 — 반드시 롤백해서 흔적을 남기지 않는다
begin;
insert into public.clock_tower_records (result, boss_id, maze_seconds, hp_left)
values ('defeat', 'void', 1, 0);
select boss_id, count(*) from public.clock_tower_records where boss_id = 'void';  -- 기대: void 1
rollback;

-- ④ 잘못된 값은 여전히 거부되는지 (23514 check violation 이 나야 정상)
insert into public.clock_tower_records (result, boss_id, maze_seconds, hp_left)
values ('defeat', 'mirror', 1, 0);   -- 기대: ERROR 23514
```

### 7-2. 앱 검증 (라이브 `https://surerjw.github.io/BBS/`)

| 단계 | 확인 내용 |
| --- | --- |
| 1 | 코드에서 `VOID_DB_ENABLED`를 `true`로 바꾼 커밋이 배포되었는지 확인(GitHub Actions success) |
| 2 | 타이틀 → 보스 선택 → Void → 보통 한 판 플레이 → 결과 화면 표시 |
| 3 | 타이틀 "최근 전투 기록"에 `승리/패배 · 보이드 — 전투 N초 · 남은 하트 M` 행이 새로 생겼는지 |
| 4 | Supabase Table Editor에서 `boss_id = 'void'` 행이 실제로 1건 생겼는지 |
| 5 | 기존 기록 134건이 그대로인지(총 135건), chrono·gearknight 행의 값이 변하지 않았는지 |
| 6 | 콘솔 오류 0건, Void 무한/불가능 모드에서 DB insert가 발생하지 않는지(로컬 기록만) |

### 7-3. 승인 후 되돌리기 쉬운 순서

1. DB 마이그레이션(5장) → 7-1 검증
2. 코드에서 `VOID_DB_ENABLED = true` 커밋·배포 → 7-2 검증
3. 문제가 보이면 코드만 `false`로 되돌리면 즉시 승인 전 상태로 복귀(DB는 그대로 두어도 앱이 깨지지 않음)

---

## 8. 이번 변경에 포함하지 않는 것 (명시)

- `mode`·`survival_seconds`·`cycle`·`stage` 컬럼 추가 (무한모드 서버 기록) — N3 로그인 설계와 함께 별도 마이그레이션
- `profiles` 테이블·`user_id` 컬럼 — 목표 3
- RLS 정책 강화(B-08) — 목표 3
- 기존 134행 정리 또는 14,587초 비정상 행 수정 — 사용자 "일단 괜찮고" 판단(2026-12-10) 유지
