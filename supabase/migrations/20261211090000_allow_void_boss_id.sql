-- CLOCK TOWER: clock_tower_records.boss_id CHECK 확장 ('void' 추가)
--
-- 상태: 승인 대기. 이 파일은 계획서(docs/DB_MIGRATION_PLAN.md, 개정 7판) 5장의 SQL과 같다.
-- 사용자(승찬) 최종 승인 전에는 Supabase SQL Editor에서 실행하지 않는다.
-- 자동 적용 경로는 없다(.github/workflows 는 빌드·배포만 수행).
-- 실행 전 계획서 4-2(데이터 스냅숏 + 권한 회수)를 먼저 수행하고, 5-1 리허설(commit→rollback)은 별도 허가 후에만.

-- ============================================================
-- CLOCK TOWER: clock_tower_records.boss_id CHECK 확장 ('void')
-- 전제조건을 하나라도 만족하지 못하면 예외로 중단한다.
-- ============================================================
begin;
set local lock_timeout = '5s';

-- ⓪ 트랜잭션 시작 즉시 원본 테이블을 잠근다(사전 검사·DDL·사후 검사 동안 동시 쓰기 차단).
--    ALTER TABLE이 걸어 주는 잠금에 의존하지 않는다.
lock table public.clock_tower_records in access exclusive mode;

-- 기준 행 수를 보관한다(사후 검증은 이 값과 비교하며, 134 같은 날짜 고정값을 쓰지 않는다).
create temp table if not exists _void_migration_ctx (rows_before int) on commit drop;
delete from _void_migration_ctx;
insert into _void_migration_ctx select count(*) from public.clock_tower_records;

do $$
declare
  live_rows int;
  backup_rows int;
  live_md5 text;
  backup_md5 text;
  void_rows int;
  def text;
  validated boolean;
  allowed text[];
  cols text[];
  normalized text;
  expected text;
begin
  -- ① 테이블 존재
  if to_regclass('public.clock_tower_records') is null then
    raise exception '중단: clock_tower_records 테이블이 없습니다.';
  end if;

  -- ② 기존 제약 존재 + 정의 확인
  --    문자열 포함 여부가 아니라 **허용 값 집합이 정확히 {chrono, gearknight}인지**와
  --    검증 완료 상태(convalidated)를 함께 본다.
  select pg_get_constraintdef(oid), convalidated into def, validated
  from pg_constraint
  where conrelid = 'public.clock_tower_records'::regclass
    and conname = 'clock_tower_records_boss_id_check';
  if def is null then
    raise exception '중단: clock_tower_records_boss_id_check 제약이 없습니다.';
  end if;
  if not validated then
    raise exception '중단: 기존 제약이 NOT VALID 상태입니다 → %', def;
  end if;

  -- ②-1 이 제약이 실제로 boss_id 컬럼에만 걸려 있는지(conkey)
  select array_agg(a.attname order by a.attname) into cols
  from pg_constraint c
  cross join lateral unnest(c.conkey) as k(attnum)
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
  where c.conrelid = 'public.clock_tower_records'::regclass
    and c.conname = 'clock_tower_records_boss_id_check';
  if cols is distinct from array['boss_id']::text[] then
    raise exception '중단: 제약이 boss_id 컬럼에만 걸려 있지 않습니다(%)', cols;
  end if;

  -- ②-2 정의 전체가 기대하는 단일 조건인지(논리 구조 전체 검사)
  --    공백을 모두 지운 소문자 문자열을 **기대 정의와 정확히 비교**한다.
  --    뒤에 `OR true` 같은 조건이 붙거나 다른 연산이 섞이면 실패한다.
  normalized := lower(regexp_replace(def, '[[:space:]]', '', 'g'));
  expected := 'check((boss_id=any(array[''chrono''::text,''gearknight''::text])))';
  if normalized is distinct from expected then
    raise exception '중단: 제약 정의가 기대와 다릅니다(기대 %, 실제 %)', expected, normalized;
  end if;
  select array_agg(m[1] order by m[1]) into allowed
  from regexp_matches(def, '''([a-z_]+)''::text', 'g') as m;
  if allowed is distinct from array['chrono', 'gearknight']::text[] then
    raise exception '중단: 허용 값 집합이 예상과 다릅니다(%)', allowed;
  end if;

  -- ③ Void 행이 이미 없어야 한다
  select count(*) into void_rows from public.clock_tower_records where boss_id = 'void';
  if void_rows <> 0 then
    raise exception '중단: 이미 void 행이 %건 있습니다.', void_rows;
  end if;

  -- ④ 백업 존재 + 건수·지문 일치
  if to_regclass('public.clock_tower_records_backup_20261211') is null then
    raise exception '중단: 백업 테이블이 없습니다. 4-2를 먼저 실행하세요.';
  end if;
  select count(*) into live_rows from public.clock_tower_records;
  select count(*) into backup_rows from public.clock_tower_records_backup_20261211;
  if live_rows <> backup_rows then
    raise exception '중단: 행 수 불일치(live %, backup %)', live_rows, backup_rows;
  end if;
  select md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                        hp_left || '|' || created_at::text || '|' || boss_id,
                        ',' order by created_at, id)) into live_md5
  from public.clock_tower_records;
  select md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                        hp_left || '|' || created_at::text || '|' || boss_id,
                        ',' order by created_at, id)) into backup_md5
  from public.clock_tower_records_backup_20261211;
  if live_md5 is distinct from backup_md5 then
    raise exception '중단: 지문 불일치(live %, backup %)', live_md5, backup_md5;
  end if;

  raise notice '전제조건 통과: %행, 지문 %', live_rows, live_md5;
end $$;

-- ⑤ 제약 교체
alter table public.clock_tower_records
  drop constraint clock_tower_records_boss_id_check;

alter table public.clock_tower_records
  add constraint clock_tower_records_boss_id_check
  check (boss_id in ('chrono', 'gearknight', 'void'));

-- ⑥ 결과 확인(void 포함 여부, 실행 전 행 수 유지)
do $$
declare
  def text;
  allowed text[];
  cols text[];
  normalized text;
  expected text;
  validated boolean;
  rows_before int;
  rows_after int;
begin
  select pg_get_constraintdef(oid), convalidated into def, validated
  from pg_constraint
  where conrelid = 'public.clock_tower_records'::regclass
    and conname = 'clock_tower_records_boss_id_check';
  if def is null then
    raise exception '실패: 새 제약이 없습니다.';
  end if;
  if not validated then
    raise exception '실패: 새 제약이 NOT VALID 상태입니다.';
  end if;
  -- 새 제약도 정의 전체를 기대값과 정확히 비교한다(허용 값 집합·conkey 검사와 별개).
  normalized := lower(regexp_replace(def, '[[:space:]]', '', 'g'));
  expected := 'check((boss_id=any(array[''chrono''::text,''gearknight''::text,''void''::text])))';
  if normalized is distinct from expected then
    raise exception '실패: 새 제약 정의가 기대와 다릅니다(기대 %, 실제 %)', expected, normalized;
  end if;
  select array_agg(a.attname order by a.attname) into cols
  from pg_constraint c
  cross join lateral unnest(c.conkey) as k(attnum)
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
  where c.conrelid = 'public.clock_tower_records'::regclass
    and c.conname = 'clock_tower_records_boss_id_check';
  if cols is distinct from array['boss_id']::text[] then
    raise exception '실패: 새 제약이 boss_id 컬럼에만 걸려 있지 않습니다(%)', cols;
  end if;
  select array_agg(m[1] order by m[1]) into allowed
  from regexp_matches(def, '''([a-z_]+)''::text', 'g') as m;
  if allowed is distinct from array['chrono', 'gearknight', 'void']::text[] then
    raise exception '실패: 새 제약의 허용 값 집합이 다릅니다(%)', allowed;
  end if;
  select c.rows_before into rows_before from _void_migration_ctx as c;
  select count(*) into rows_after from public.clock_tower_records;
  if rows_after is distinct from rows_before then
    raise exception '실패: 행 수가 실행 전과 다릅니다(전 %, 후 %)', rows_before, rows_after;
  end if;
  raise notice '적용 완료: % / %행(실행 전과 동일)', def, rows_after;
end $$;

commit;
