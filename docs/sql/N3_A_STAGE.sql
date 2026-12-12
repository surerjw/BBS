-- CLOCK TOWER N3 — A단계 마이그레이션 실행 SQL
-- 기준: docs/DB_MIGRATION_PLAN_AUTH.md 개정 5판
-- 실제 운영 실행은 별도 승인 전 금지. 리허설은 마지막 COMMIT을 ROLLBACK으로 교체한다.

begin;
set local lock_timeout = '5s';

-- ⓪ 사전 조건: 테이블 잠금 + 현재 구조 검사
lock table public.clock_tower_records in access exclusive mode;

create temp table if not exists _auth_migration_ctx (
  rows_before int,
  fingerprint_before text
) on commit drop;
delete from _auth_migration_ctx;

insert into _auth_migration_ctx
select count(*),
       md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                      hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id))
  from public.clock_tower_records;

do $$
declare
  c_ctx record;
  c_policy_names text;
  c_policy_count int;
begin
  -- ① user_id 컬럼이 아직 없어야 한다(재실행 방지)
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'clock_tower_records' and column_name = 'user_id'
  ) then
    raise exception '중단: clock_tower_records.user_id가 이미 있습니다. 이 마이그레이션은 1회만 실행합니다.';
  end if;

  -- ② 대상 테이블 존재, 신규 객체 부재(존재하지 않는 이름은 to_regclass로 검사)
  if pg_catalog.to_regclass('public.clock_tower_records') is null then
    raise exception '중단: public.clock_tower_records가 없습니다.';
  end if;

-- 운영 DB의 기존 boss_id CHECK가 예상과 다르면 중단한다.
do $
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.clock_tower_records'::regclass
       and conname = 'clock_tower_records_boss_id_check'
       and pg_get_constraintdef(oid) = 'CHECK ((boss_id ~ ''^[a-z][a-z0-9_]{0,31}  if pg_catalog.to_regclass('public.profiles') is not null
     or pg_catalog.to_regclass('public.clock_tower_best_records') is not null
     or pg_catalog.to_regclass('public.clock_tower_best_sync_receipts') is not null
     or pg_catalog.to_regclass('public.public_profiles') is not null then
    raise exception '중단: 신규 테이블·뷰가 이미 있습니다.';
  end if;

  -- ③ 기존 정책 이름·개수가 문서와 일치해야 한다(추측해서 DROP하지 않는다)
  select count(*), string_agg(policyname, ', ' order by policyname)
    into c_policy_count, c_policy_names
    from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if c_policy_count <> 2
     or c_policy_names is distinct from 'Anyone can insert records, Anyone can read records' then
    raise exception '중단: 기존 정책이 문서와 다릅니다(현재 %개: %).', c_policy_count, coalesce(c_policy_names, '없음');
  end if;

  select c.rows_before into c_ctx from _auth_migration_ctx as c;
  raise notice '실행 전 행 수: %', c_ctx.rows_before;
end $$;

-- ① 전투 기록에 소유자 컬럼(기존 행은 NULL 유지)
alter table public.clock_tower_records
  add column user_id uuid references auth.users (id) on delete cascade;
create index clock_tower_records_user_id_idx
  on public.clock_tower_records (user_id);

-- ② 금칙어 함수 + 프로필 테이블
create or replace function public.is_reserved_nickname(p_name text)
returns boolean language sql immutable strict as $$
  select lower(normalize(btrim(p_name), NFKC)) = any (array[
    'admin','administrator','system','official','developer','moderator',
    'owner','staff','operator','clocktower','clock_tower','pickle',
    '관리자','운영자','공식','시스템','개발자','제작자','피클','클락타워','시계탑'
  ]::text[]);
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null,
  nickname_key text generated always as (lower(normalize(nickname, NFKC))) stored,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint profiles_nickname_length_check check (char_length(nickname) between 2 and 16),
  constraint profiles_nickname_charset_check check (nickname ~ '^[가-힣A-Za-z0-9]+$'),
  constraint profiles_nickname_reserved_check check (not public.is_reserved_nickname(nickname))
);
create unique index profiles_nickname_key_uidx on public.profiles (nickname_key);

-- ③ 공개 닉네임 뷰
create view public.public_profiles as
  select nickname, nickname_key from public.profiles;

-- ④ 최고 기록 테이블 + 동기화 수신 기록
create table public.clock_tower_best_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  boss_id text not null,
  mode text not null,
  difficulty text not null,
  metric text not null,
  survival_ms bigint not null,
  cycle integer not null,
  stage integer not null,
  hp_left integer not null,
  outcome text not null,
  achieved_at timestamp with time zone not null,
  updated_at timestamp with time zone not null default now(),
  schema_version integer not null default 1,
  sync_id uuid not null,
  primary key (user_id, boss_id, mode, difficulty, metric),
  constraint best_boss_id_check check (boss_id in ('chrono','gearknight','void')),
  constraint best_mode_check check (mode in ('normal','impossible','endless')),
  constraint best_difficulty_check check (difficulty in ('easy','normal','hard','impossible')),
  constraint best_metric_check check (metric in ('survival','clearTime')),
  constraint best_outcome_check check (outcome in ('victory','defeat')),
  constraint best_survival_ms_check check (survival_ms >= 0 and survival_ms <= 86400000),
  constraint best_cycle_check check (cycle between 1 and 999),
  constraint best_stage_check check (stage between 1 and 4),
  constraint best_hp_left_check check (hp_left between 0 and 5)
);
create index clock_tower_best_records_user_updated_idx
  on public.clock_tower_best_records (user_id, updated_at desc);

create table public.clock_tower_best_sync_receipts (
  user_id uuid not null references auth.users (id) on delete cascade,
  sync_id uuid not null,
  boss_id text not null,
  mode text not null,
  difficulty text not null,
  metric text not null,
  applied boolean not null,
  received_at timestamp with time zone not null default now(),
  primary key (user_id, sync_id)
);
create index clock_tower_best_sync_receipts_received_idx
  on public.clock_tower_best_sync_receipts (received_at);

-- ⑤ 최고 기록 RPC (2-6 전체 함수 정의)
create or replace function public.submit_best_record(
  p_boss_id text,
  p_mode text,
  p_difficulty text,
  p_metric text,
  p_survival_ms bigint,
  p_cycle integer,
  p_stage integer,
  p_hp_left integer,
  p_outcome text,
  p_achieved_at timestamp with time zone,
  p_sync_id uuid,
  p_schema_version integer default 1
)
returns public.clock_tower_best_records
language plpgsql
security definer
set search_path = ''
as $
declare
  v_uid uuid := auth.uid();
  v_row public.clock_tower_best_records;
  v_receipt public.clock_tower_best_sync_receipts;
  v_better boolean := false;
  v_lock_key bigint;
begin
  -- ① 인증 확인 (익명 사용자도 허용. is_anonymous로 막지 않는다)
  if v_uid is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;

  -- ② 입력값 검증(브라우저 입력을 신뢰하지 않는다)
  if p_sync_id is null then
    raise exception 'sync_id가 필요합니다.' using errcode = '22023';
  end if;
  if p_schema_version is null or p_schema_version < 1 or p_schema_version > 100 then
    raise exception '지원하지 않는 schema_version입니다.' using errcode = '22023';
  end if;
  if p_achieved_at is null
     or p_achieved_at > pg_catalog.now() + interval '1 day'
     or p_achieved_at < pg_catalog.now() - interval '10 years' then
    raise exception 'achieved_at 값이 올바르지 않습니다.' using errcode = '22023';
  end if;
  if p_metric = 'clearTime' and p_outcome <> 'victory' then
    raise exception '클리어 타임은 승리 기록에만 저장할 수 있습니다.' using errcode = '22023';
  end if;
  if p_mode = 'endless' and p_outcome <> 'defeat' then
    raise exception '무한모드는 승리 기록이 없습니다.' using errcode = '22023';
  end if;

  -- ③ sync_id 전역 잠금 → 수신 기록 확인 → 기록 항목 잠금 순서로 직렬화한다.
  --    (1) 같은 sync_id가 서로 다른 항목으로 동시에 들어와도 한 번만 처리되게 하고,
  --    (2) 아직 행이 없을 때 SELECT FOR UPDATE가 잠그지 못하는 경쟁을 막는다.
  --    잠금 순서는 항상 sync_id → 기록 항목으로 고정해 교착을 피한다.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text || ':sync:' || p_sync_id::text, 0));

  -- ④ 이미 받은 sync_id면 중복 적용을 막고 그 항목의 현재 최고 기록을 돌려준다.
  --    (이전 응답을 그대로 재현하지는 않는다. applied 값까지 재현하려면 별도 저장이 필요하다.)
  --    같은 sync_id를 다른 내용으로 재사용하면 조용히 건너뛰지 않고 오류로 알린다.
  select * into v_receipt
    from public.clock_tower_best_sync_receipts r
   where r.user_id = v_uid and r.sync_id = p_sync_id;
  if found then
    -- IS DISTINCT FROM: 비교 대상이 NULL이어도 확실히 판별한다(수신 기록 컬럼은 모두 NOT NULL이지만 방어적).
    if v_receipt.boss_id is distinct from p_boss_id
       or v_receipt.mode is distinct from p_mode
       or v_receipt.difficulty is distinct from p_difficulty
       or v_receipt.metric is distinct from p_metric then
      raise exception '이미 다른 기록에 사용된 sync_id입니다.' using errcode = '22023';
    end if;
    select * into v_row from public.clock_tower_best_records b
     where b.user_id = v_uid and b.boss_id = p_boss_id and b.mode = p_mode
       and b.difficulty = p_difficulty and b.metric = p_metric;
    return v_row;
  end if;

  -- ⑤ 같은 사용자·같은 기록 항목 잠금(첫 업로드 경쟁 방지)
  v_lock_key := pg_catalog.hashtextextended(
    v_uid::text || ':' || p_boss_id || ':' || p_mode || ':' || p_difficulty || ':' || p_metric, 0);
  perform pg_catalog.pg_advisory_xact_lock(v_lock_key);

  -- ⑤ 현재 최고 기록 잠금 + 비교 (src/lib/bestRecords.ts의 isBetter와 같은 순서)
  select * into v_row
    from public.clock_tower_best_records b
   where b.user_id = v_uid and b.boss_id = p_boss_id and b.mode = p_mode
     and b.difficulty = p_difficulty and b.metric = p_metric
   for update;

  if not found then
    v_better := true;
  elsif p_metric = 'clearTime' then
    v_better := (p_survival_ms < v_row.survival_ms)
             or (p_survival_ms = v_row.survival_ms and p_hp_left > v_row.hp_left);
  else
    v_better := (p_survival_ms > v_row.survival_ms)
             or (p_survival_ms = v_row.survival_ms and p_cycle > v_row.cycle)
             or (p_survival_ms = v_row.survival_ms and p_cycle = v_row.cycle and p_stage > v_row.stage);
  end if;

  -- ⑥ 수신 기록은 “비교 전에” 남긴다. 같은 트랜잭션이므로 실패하면 함께 사라진다.
  --    sync_id 전역 잠금을 이미 잡고 있으므로 여기서 충돌은 발생하지 않는다(방어적 do nothing).
  insert into public.clock_tower_best_sync_receipts
    (user_id, sync_id, boss_id, mode, difficulty, metric, applied)
  values (v_uid, p_sync_id, p_boss_id, p_mode, p_difficulty, p_metric, v_better)
  on conflict (user_id, sync_id) do nothing;

  if v_better then
    insert into public.clock_tower_best_records as t (
      user_id, boss_id, mode, difficulty, metric,
      survival_ms, cycle, stage, hp_left, outcome,
      achieved_at, updated_at, schema_version, sync_id
    ) values (
      v_uid, p_boss_id, p_mode, p_difficulty, p_metric,
      p_survival_ms, p_cycle, p_stage, p_hp_left, p_outcome,
      p_achieved_at, pg_catalog.now(), p_schema_version, p_sync_id
    )
    on conflict (user_id, boss_id, mode, difficulty, metric) do update
      set survival_ms = excluded.survival_ms,
          cycle = excluded.cycle,
          stage = excluded.stage,
          hp_left = excluded.hp_left,
          outcome = excluded.outcome,
          achieved_at = excluded.achieved_at,
          updated_at = pg_catalog.now(),
          schema_version = excluded.schema_version,
          sync_id = excluded.sync_id
    returning * into v_row;
  end if;

  return v_row;
end;
$;

revoke all on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) from public, anon;
grant execute on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) to authenticated;

-- ⑥ RLS 켜기 + 정책 교체
alter table public.profiles enable row level security;
alter table public.clock_tower_best_records enable row level security;
alter table public.clock_tower_best_sync_receipts enable row level security;
-- clock_tower_records는 이미 RLS 활성. 다시 켜도 무해.
alter table public.clock_tower_records enable row level security;

drop policy "Anyone can read records" on public.clock_tower_records;

create policy "records_select_legacy_or_owner"
  on public.clock_tower_records for select to anon, authenticated
  using (user_id is null or user_id = (select auth.uid()));

create policy "records_insert_owner"
  on public.clock_tower_records for insert to authenticated
  with check (user_id = (select auth.uid()) and result in ('victory','defeat'));

-- 기존 open INSERT를 유지하는 동안 소유권 위조를 막는 AND 조건
--   세션이 없는 anon의 NULL INSERT만 허용하고, 로그인 사용자는 본인 UUID만 쓸 수 있다.
create policy "records_insert_owner_guard"
  on public.clock_tower_records as restrictive for insert to anon, authenticated
  with check (
    ((select auth.uid()) is null and user_id is null)
    or user_id = (select auth.uid())
  );

-- "Anyone can insert records"는 B단계까지 유지한다(구버전 브라우저 보호).

create policy "profiles_select_owner"
  on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_owner"
  on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_owner"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "best_select_owner"
  on public.clock_tower_best_records for select to authenticated
  using (user_id = (select auth.uid()));

-- ⑦ 권한 최소화 (2-8)
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated;
revoke all on public.clock_tower_records from public, anon, authenticated;
grant select, insert on public.clock_tower_records to anon, authenticated;
revoke all on public.clock_tower_best_records from public, anon, authenticated;
grant select on public.clock_tower_best_records to authenticated;
revoke all on public.clock_tower_best_sync_receipts from public, anon, authenticated;

-- ⑧ 사후 검증(하나라도 다르면 예외 → 전체 롤백)
do $$
declare
  c_ctx record;
  v_rows int;
  v_fp text;
  v_owned int;
  v_policy_count int;
  v_guard_permissive boolean;
begin
  -- 기존 134행 보존
  select count(*), md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                                 hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id))
    into v_rows, v_fp
    from public.clock_tower_records
   where user_id is null;
  select c.rows_before, c.fingerprint_before into c_ctx from _auth_migration_ctx as c;

  if v_rows is distinct from c_ctx.rows_before or v_fp is distinct from c_ctx.fingerprint_before then
    raise exception '실패: 기존 행이 변했습니다(전 % / 후 %, 지문 % / %).',
      c_ctx.rows_before, v_rows, c_ctx.fingerprint_before, v_fp;
  end if;

  select count(*) into v_owned from public.clock_tower_records where user_id is not null;
  if v_owned <> 0 then
    raise exception '실패: 마이그레이션 직후 소유자 지정 행이 %건입니다(0이어야 함).', v_owned;
  end if;

  -- 정책 상태: A단계는 4개(select 1 + insert permissive 2 + insert restrictive 1)
  select count(*) into v_policy_count from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policy_count <> 4 then
    raise exception '실패: records 정책이 4개가 아닙니다(%개).', v_policy_count;
  end if;
  if exists (select 1 from pg_policies
              where schemaname = 'public' and tablename = 'clock_tower_records'
                and policyname = 'Anyone can read records') then
    raise exception '실패: 기존 SELECT 정책이 남아 있습니다.';
  end if;
  select permissive into v_guard_permissive from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records'
     and policyname = 'records_insert_owner_guard';
  if v_guard_permissive is not false then
    raise exception '실패: records_insert_owner_guard가 RESTRICTIVE가 아닙니다.';
  end if;

  -- 컬럼·인덱스·뷰·함수
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'clock_tower_records'
                    and column_name = 'user_id' and is_nullable = 'YES') then
    raise exception '실패: user_id 컬럼이 없거나 NOT NULL입니다.';
  end if;
  if not exists (select 1 from pg_indexes
                  where schemaname = 'public' and tablename = 'clock_tower_records'
                    and indexname = 'clock_tower_records_user_id_idx') then
    raise exception '실패: user_id 인덱스가 없습니다.';
  end if;
  if not exists (select 1 from pg_indexes
                  where schemaname = 'public' and tablename = 'profiles'
                    and indexname = 'profiles_nickname_key_uidx') then
    raise exception '실패: 닉네임 UNIQUE 인덱스가 없습니다.';
  end if;
  if not exists (select 1 from pg_class where oid = 'public.public_profiles'::regclass) then
    raise exception '실패: public_profiles 뷰가 없습니다.';
  end if;
  if (select prosecdef from pg_proc
       where oid = 'public.submit_best_record(text,text,text,text,bigint,integer,integer,integer,text,timestamp with time zone,uuid,integer)'::regprocedure) is not true then
    raise exception '실패: submit_best_record가 security definer가 아닙니다.';
  end if;
  if (select proconfig from pg_proc
       where oid = 'public.submit_best_record(text,text,text,text,bigint,integer,integer,integer,text,timestamp with time zone,uuid,integer)'::regprocedure) is distinct from array['search_path=""'] then
    raise exception '실패: submit_best_record의 search_path가 비어 있지 않습니다.';
  end if;
  if has_table_privilege('anon', 'public.clock_tower_best_sync_receipts', 'SELECT')
     or has_table_privilege('authenticated', 'public.clock_tower_best_sync_receipts', 'SELECT') then
    raise exception '실패: sync_receipts에 클라이언트 권한이 남아 있습니다.';
  end if;

  raise notice 'A단계 완료: 기존 %행 보존, 정책 4개, 신규 테이블 3개·뷰 1개', v_rows;
end $$;

-- ⑨ PostgREST 스키마 캐시 갱신(COMMIT 시 전달). 사후 검증이 실패하면 NOTIFY도 전달되지 않는다.
notify pgrst, 'reload schema';

commit;'::text))'
  ) then
    raise exception '중단: 현재 boss_id CHECK가 확인된 slug 정규식과 다릅니다.';
  end if;
end $;
  if pg_catalog.to_regclass('public.profiles') is not null
     or pg_catalog.to_regclass('public.clock_tower_best_records') is not null
     or pg_catalog.to_regclass('public.clock_tower_best_sync_receipts') is not null
     or pg_catalog.to_regclass('public.public_profiles') is not null then
    raise exception '중단: 신규 테이블·뷰가 이미 있습니다.';
  end if;

  -- ③ 기존 정책 이름·개수가 문서와 일치해야 한다(추측해서 DROP하지 않는다)
  select count(*), string_agg(policyname, ', ' order by policyname)
    into c_policy_count, c_policy_names
    from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if c_policy_count <> 2
     or c_policy_names is distinct from 'Anyone can insert records, Anyone can read records' then
    raise exception '중단: 기존 정책이 문서와 다릅니다(현재 %개: %).', c_policy_count, coalesce(c_policy_names, '없음');
  end if;

  select c.rows_before into c_ctx from _auth_migration_ctx as c;
  raise notice '실행 전 행 수: %', c_ctx.rows_before;
end $$;

-- ① 전투 기록에 소유자 컬럼(기존 행은 NULL 유지)
alter table public.clock_tower_records
  add column user_id uuid references auth.users (id) on delete cascade;
create index clock_tower_records_user_id_idx
  on public.clock_tower_records (user_id);

-- ② 금칙어 함수 + 프로필 테이블
create or replace function public.is_reserved_nickname(p_name text)
returns boolean language sql immutable strict as $$
  select lower(normalize(btrim(p_name), NFKC)) = any (array[
    'admin','administrator','system','official','developer','moderator',
    'owner','staff','operator','clocktower','clock_tower','pickle',
    '관리자','운영자','공식','시스템','개발자','제작자','피클','클락타워','시계탑'
  ]::text[]);
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null,
  nickname_key text generated always as (lower(normalize(nickname, NFKC))) stored,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint profiles_nickname_length_check check (char_length(nickname) between 2 and 16),
  constraint profiles_nickname_charset_check check (nickname ~ '^[가-힣A-Za-z0-9]+$'),
  constraint profiles_nickname_reserved_check check (not public.is_reserved_nickname(nickname))
);
create unique index profiles_nickname_key_uidx on public.profiles (nickname_key);

-- ③ 공개 닉네임 뷰
create view public.public_profiles as
  select nickname, nickname_key from public.profiles;

-- ④ 최고 기록 테이블 + 동기화 수신 기록
create table public.clock_tower_best_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  boss_id text not null,
  mode text not null,
  difficulty text not null,
  metric text not null,
  survival_ms bigint not null,
  cycle integer not null,
  stage integer not null,
  hp_left integer not null,
  outcome text not null,
  achieved_at timestamp with time zone not null,
  updated_at timestamp with time zone not null default now(),
  schema_version integer not null default 1,
  sync_id uuid not null,
  primary key (user_id, boss_id, mode, difficulty, metric),
  constraint best_boss_id_check check (boss_id in ('chrono','gearknight','void')),
  constraint best_mode_check check (mode in ('normal','impossible','endless')),
  constraint best_difficulty_check check (difficulty in ('easy','normal','hard','impossible')),
  constraint best_metric_check check (metric in ('survival','clearTime')),
  constraint best_outcome_check check (outcome in ('victory','defeat')),
  constraint best_survival_ms_check check (survival_ms >= 0 and survival_ms <= 86400000),
  constraint best_cycle_check check (cycle between 1 and 999),
  constraint best_stage_check check (stage between 1 and 4),
  constraint best_hp_left_check check (hp_left between 0 and 5)
);
create index clock_tower_best_records_user_updated_idx
  on public.clock_tower_best_records (user_id, updated_at desc);

create table public.clock_tower_best_sync_receipts (
  user_id uuid not null references auth.users (id) on delete cascade,
  sync_id uuid not null,
  boss_id text not null,
  mode text not null,
  difficulty text not null,
  metric text not null,
  applied boolean not null,
  received_at timestamp with time zone not null default now(),
  primary key (user_id, sync_id)
);
create index clock_tower_best_sync_receipts_received_idx
  on public.clock_tower_best_sync_receipts (received_at);

-- ⑤ 최고 기록 RPC (2-6 전체 함수 정의)
create or replace function public.submit_best_record(
  p_boss_id text,
  p_mode text,
  p_difficulty text,
  p_metric text,
  p_survival_ms bigint,
  p_cycle integer,
  p_stage integer,
  p_hp_left integer,
  p_outcome text,
  p_achieved_at timestamp with time zone,
  p_sync_id uuid,
  p_schema_version integer default 1
)
returns public.clock_tower_best_records
language plpgsql
security definer
set search_path = ''
as $
declare
  v_uid uuid := auth.uid();
  v_row public.clock_tower_best_records;
  v_receipt public.clock_tower_best_sync_receipts;
  v_better boolean := false;
  v_lock_key bigint;
begin
  -- ① 인증 확인 (익명 사용자도 허용. is_anonymous로 막지 않는다)
  if v_uid is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;

  -- ② 입력값 검증(브라우저 입력을 신뢰하지 않는다)
  if p_sync_id is null then
    raise exception 'sync_id가 필요합니다.' using errcode = '22023';
  end if;
  if p_schema_version is null or p_schema_version < 1 or p_schema_version > 100 then
    raise exception '지원하지 않는 schema_version입니다.' using errcode = '22023';
  end if;
  if p_achieved_at is null
     or p_achieved_at > pg_catalog.now() + interval '1 day'
     or p_achieved_at < pg_catalog.now() - interval '10 years' then
    raise exception 'achieved_at 값이 올바르지 않습니다.' using errcode = '22023';
  end if;
  if p_metric = 'clearTime' and p_outcome <> 'victory' then
    raise exception '클리어 타임은 승리 기록에만 저장할 수 있습니다.' using errcode = '22023';
  end if;
  if p_mode = 'endless' and p_outcome <> 'defeat' then
    raise exception '무한모드는 승리 기록이 없습니다.' using errcode = '22023';
  end if;

  -- ③ sync_id 전역 잠금 → 수신 기록 확인 → 기록 항목 잠금 순서로 직렬화한다.
  --    (1) 같은 sync_id가 서로 다른 항목으로 동시에 들어와도 한 번만 처리되게 하고,
  --    (2) 아직 행이 없을 때 SELECT FOR UPDATE가 잠그지 못하는 경쟁을 막는다.
  --    잠금 순서는 항상 sync_id → 기록 항목으로 고정해 교착을 피한다.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text || ':sync:' || p_sync_id::text, 0));

  -- ④ 이미 받은 sync_id면 중복 적용을 막고 그 항목의 현재 최고 기록을 돌려준다.
  --    (이전 응답을 그대로 재현하지는 않는다. applied 값까지 재현하려면 별도 저장이 필요하다.)
  --    같은 sync_id를 다른 내용으로 재사용하면 조용히 건너뛰지 않고 오류로 알린다.
  select * into v_receipt
    from public.clock_tower_best_sync_receipts r
   where r.user_id = v_uid and r.sync_id = p_sync_id;
  if found then
    -- IS DISTINCT FROM: 비교 대상이 NULL이어도 확실히 판별한다(수신 기록 컬럼은 모두 NOT NULL이지만 방어적).
    if v_receipt.boss_id is distinct from p_boss_id
       or v_receipt.mode is distinct from p_mode
       or v_receipt.difficulty is distinct from p_difficulty
       or v_receipt.metric is distinct from p_metric then
      raise exception '이미 다른 기록에 사용된 sync_id입니다.' using errcode = '22023';
    end if;
    select * into v_row from public.clock_tower_best_records b
     where b.user_id = v_uid and b.boss_id = p_boss_id and b.mode = p_mode
       and b.difficulty = p_difficulty and b.metric = p_metric;
    return v_row;
  end if;

  -- ⑤ 같은 사용자·같은 기록 항목 잠금(첫 업로드 경쟁 방지)
  v_lock_key := pg_catalog.hashtextextended(
    v_uid::text || ':' || p_boss_id || ':' || p_mode || ':' || p_difficulty || ':' || p_metric, 0);
  perform pg_catalog.pg_advisory_xact_lock(v_lock_key);

  -- ⑤ 현재 최고 기록 잠금 + 비교 (src/lib/bestRecords.ts의 isBetter와 같은 순서)
  select * into v_row
    from public.clock_tower_best_records b
   where b.user_id = v_uid and b.boss_id = p_boss_id and b.mode = p_mode
     and b.difficulty = p_difficulty and b.metric = p_metric
   for update;

  if not found then
    v_better := true;
  elsif p_metric = 'clearTime' then
    v_better := (p_survival_ms < v_row.survival_ms)
             or (p_survival_ms = v_row.survival_ms and p_hp_left > v_row.hp_left);
  else
    v_better := (p_survival_ms > v_row.survival_ms)
             or (p_survival_ms = v_row.survival_ms and p_cycle > v_row.cycle)
             or (p_survival_ms = v_row.survival_ms and p_cycle = v_row.cycle and p_stage > v_row.stage);
  end if;

  -- ⑥ 수신 기록은 “비교 전에” 남긴다. 같은 트랜잭션이므로 실패하면 함께 사라진다.
  --    sync_id 전역 잠금을 이미 잡고 있으므로 여기서 충돌은 발생하지 않는다(방어적 do nothing).
  insert into public.clock_tower_best_sync_receipts
    (user_id, sync_id, boss_id, mode, difficulty, metric, applied)
  values (v_uid, p_sync_id, p_boss_id, p_mode, p_difficulty, p_metric, v_better)
  on conflict (user_id, sync_id) do nothing;

  if v_better then
    insert into public.clock_tower_best_records as t (
      user_id, boss_id, mode, difficulty, metric,
      survival_ms, cycle, stage, hp_left, outcome,
      achieved_at, updated_at, schema_version, sync_id
    ) values (
      v_uid, p_boss_id, p_mode, p_difficulty, p_metric,
      p_survival_ms, p_cycle, p_stage, p_hp_left, p_outcome,
      p_achieved_at, pg_catalog.now(), p_schema_version, p_sync_id
    )
    on conflict (user_id, boss_id, mode, difficulty, metric) do update
      set survival_ms = excluded.survival_ms,
          cycle = excluded.cycle,
          stage = excluded.stage,
          hp_left = excluded.hp_left,
          outcome = excluded.outcome,
          achieved_at = excluded.achieved_at,
          updated_at = pg_catalog.now(),
          schema_version = excluded.schema_version,
          sync_id = excluded.sync_id
    returning * into v_row;
  end if;

  return v_row;
end;
$;

revoke all on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) from public, anon;
grant execute on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) to authenticated;

-- ⑥ RLS 켜기 + 정책 교체
alter table public.profiles enable row level security;
alter table public.clock_tower_best_records enable row level security;
alter table public.clock_tower_best_sync_receipts enable row level security;
-- clock_tower_records는 이미 RLS 활성. 다시 켜도 무해.
alter table public.clock_tower_records enable row level security;

drop policy "Anyone can read records" on public.clock_tower_records;

create policy "records_select_legacy_or_owner"
  on public.clock_tower_records for select to anon, authenticated
  using (user_id is null or user_id = (select auth.uid()));

create policy "records_insert_owner"
  on public.clock_tower_records for insert to authenticated
  with check (user_id = (select auth.uid()) and result in ('victory','defeat'));

-- 기존 open INSERT를 유지하는 동안 소유권 위조를 막는 AND 조건
--   세션이 없는 anon의 NULL INSERT만 허용하고, 로그인 사용자는 본인 UUID만 쓸 수 있다.
create policy "records_insert_owner_guard"
  on public.clock_tower_records as restrictive for insert to anon, authenticated
  with check (
    ((select auth.uid()) is null and user_id is null)
    or user_id = (select auth.uid())
  );

-- "Anyone can insert records"는 B단계까지 유지한다(구버전 브라우저 보호).

create policy "profiles_select_owner"
  on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_owner"
  on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_owner"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "best_select_owner"
  on public.clock_tower_best_records for select to authenticated
  using (user_id = (select auth.uid()));

-- ⑦ 권한 최소화 (2-8)
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated;
revoke all on public.clock_tower_records from public, anon, authenticated;
grant select, insert on public.clock_tower_records to anon, authenticated;
revoke all on public.clock_tower_best_records from public, anon, authenticated;
grant select on public.clock_tower_best_records to authenticated;
revoke all on public.clock_tower_best_sync_receipts from public, anon, authenticated;

-- ⑧ 사후 검증(하나라도 다르면 예외 → 전체 롤백)
do $$
declare
  c_ctx record;
  v_rows int;
  v_fp text;
  v_owned int;
  v_policy_count int;
  v_guard_permissive boolean;
begin
  -- 기존 134행 보존
  select count(*), md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                                 hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id))
    into v_rows, v_fp
    from public.clock_tower_records
   where user_id is null;
  select c.rows_before, c.fingerprint_before into c_ctx from _auth_migration_ctx as c;

  if v_rows is distinct from c_ctx.rows_before or v_fp is distinct from c_ctx.fingerprint_before then
    raise exception '실패: 기존 행이 변했습니다(전 % / 후 %, 지문 % / %).',
      c_ctx.rows_before, v_rows, c_ctx.fingerprint_before, v_fp;
  end if;

  select count(*) into v_owned from public.clock_tower_records where user_id is not null;
  if v_owned <> 0 then
    raise exception '실패: 마이그레이션 직후 소유자 지정 행이 %건입니다(0이어야 함).', v_owned;
  end if;

  -- 정책 상태: A단계는 4개(select 1 + insert permissive 2 + insert restrictive 1)
  select count(*) into v_policy_count from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policy_count <> 4 then
    raise exception '실패: records 정책이 4개가 아닙니다(%개).', v_policy_count;
  end if;
  if exists (select 1 from pg_policies
              where schemaname = 'public' and tablename = 'clock_tower_records'
                and policyname = 'Anyone can read records') then
    raise exception '실패: 기존 SELECT 정책이 남아 있습니다.';
  end if;
  select permissive into v_guard_permissive from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records'
     and policyname = 'records_insert_owner_guard';
  if v_guard_permissive is not false then
    raise exception '실패: records_insert_owner_guard가 RESTRICTIVE가 아닙니다.';
  end if;

  -- 컬럼·인덱스·뷰·함수
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'clock_tower_records'
                    and column_name = 'user_id' and is_nullable = 'YES') then
    raise exception '실패: user_id 컬럼이 없거나 NOT NULL입니다.';
  end if;
  if not exists (select 1 from pg_indexes
                  where schemaname = 'public' and tablename = 'clock_tower_records'
                    and indexname = 'clock_tower_records_user_id_idx') then
    raise exception '실패: user_id 인덱스가 없습니다.';
  end if;
  if not exists (select 1 from pg_indexes
                  where schemaname = 'public' and tablename = 'profiles'
                    and indexname = 'profiles_nickname_key_uidx') then
    raise exception '실패: 닉네임 UNIQUE 인덱스가 없습니다.';
  end if;
  if not exists (select 1 from pg_class where oid = 'public.public_profiles'::regclass) then
    raise exception '실패: public_profiles 뷰가 없습니다.';
  end if;
  if (select prosecdef from pg_proc
       where oid = 'public.submit_best_record(text,text,text,text,bigint,integer,integer,integer,text,timestamp with time zone,uuid,integer)'::regprocedure) is not true then
    raise exception '실패: submit_best_record가 security definer가 아닙니다.';
  end if;
  if (select proconfig from pg_proc
       where oid = 'public.submit_best_record(text,text,text,text,bigint,integer,integer,integer,text,timestamp with time zone,uuid,integer)'::regprocedure) is distinct from array['search_path=""'] then
    raise exception '실패: submit_best_record의 search_path가 비어 있지 않습니다.';
  end if;
  if has_table_privilege('anon', 'public.clock_tower_best_sync_receipts', 'SELECT')
     or has_table_privilege('authenticated', 'public.clock_tower_best_sync_receipts', 'SELECT') then
    raise exception '실패: sync_receipts에 클라이언트 권한이 남아 있습니다.';
  end if;

  raise notice 'A단계 완료: 기존 %행 보존, 정책 4개, 신규 테이블 3개·뷰 1개', v_rows;
end $$;

-- ⑨ PostgREST 스키마 캐시 갱신(COMMIT 시 전달). 사후 검증이 실패하면 NOTIFY도 전달되지 않는다.
notify pgrst, 'reload schema';

commit;
