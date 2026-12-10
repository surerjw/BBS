-- CLOCK TOWER: clock_tower_records.boss_id CHECK 확장 ('void' 추가)
--
-- 상태: 승인 대기. 이 파일은 계획서(docs/DB_MIGRATION_PLAN.md) 5장의 SQL과 같다.
-- 사용자(승찬) 최종 승인 전에는 Supabase SQL Editor에서 실행하지 않는다.
-- 자동 적용 경로는 없다(.github/workflows 는 빌드·배포만 수행).

begin;

-- 실행 전 상태
select count(*) as rows_before,
       count(*) filter (where boss_id = 'void') as void_rows_before
from public.clock_tower_records;

select conname, pg_get_constraintdef(oid) as def_before
from pg_constraint
where conrelid = 'public.clock_tower_records'::regclass
  and conname = 'clock_tower_records_boss_id_check';

-- 기존 제약 제거
alter table public.clock_tower_records
  drop constraint if exists clock_tower_records_boss_id_check;

-- 같은 이름으로 확장 재생성
alter table public.clock_tower_records
  add constraint clock_tower_records_boss_id_check
  check (boss_id in ('chrono', 'gearknight', 'void'));

-- 실행 후 상태
select conname, pg_get_constraintdef(oid) as def_after
from pg_constraint
where conrelid = 'public.clock_tower_records'::regclass
  and conname = 'clock_tower_records_boss_id_check';

select count(*) as rows_after
from public.clock_tower_records;

commit;
