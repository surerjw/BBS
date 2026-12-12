-- N3 SECURITY HARDENING APPLY
-- STATUS: PREPARED ONLY. NOT EXECUTED.
-- REQUIRES A SEPARATE, EXPLICIT USER APPROVAL BEFORE RUNNING AGAINST SUPABASE.
-- This transaction permanently applies the reviewed hardening when COMMIT is reached.
-- Scope: close unused public_profiles access, pin nickname validator search_path.
-- No data rows, Auth users, or RLS policies are changed.

BEGIN;

-- Fail closed if the live catalog no longer matches the reviewed baseline.
DO $preflight$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname='public_profiles'
    AND c.relkind='v' AND c.reloptions IS NULL;
  IF v_count <> 1
     OR NOT has_table_privilege('anon','public.public_profiles','SELECT')
     OR NOT has_table_privilege('authenticated','public.public_profiles','SELECT') THEN
    RAISE EXCEPTION 'public_profiles baseline changed; stop and re-review';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_proc p
  WHERE p.oid='public.is_reserved_nickname(text)'::regprocedure
    AND p.proconfig IS NULL AND p.provolatile='i' AND p.proisstrict;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'is_reserved_nickname baseline changed; stop and re-review';
  END IF;

  IF has_table_privilege('anon','public.profiles','SELECT') THEN
    RAISE EXCEPTION 'anon unexpectedly has profiles SELECT; stop and re-review';
  END IF;
  IF NOT has_table_privilege('authenticated','public.profiles','SELECT') THEN
    RAISE EXCEPTION 'authenticated profiles SELECT baseline changed; stop and re-review';
  END IF;
END
$preflight$;

ALTER VIEW public.public_profiles
  SET (security_invoker = true);

REVOKE SELECT ON public.public_profiles FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_reserved_nickname(p_name text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = ''
AS $function$
  SELECT pg_catalog.lower(
    pg_catalog.normalize(pg_catalog.btrim(p_name), 'NFKC')
  ) = ANY (ARRAY[
    'admin','administrator','system','official','developer','moderator',
    'owner','staff','operator','clocktower','clock_tower','pickle',
    '관리자','운영자','공식','시스템','개발자','제작자','피클','클락타워','시계탑'
  ]::pg_catalog.text[]);
$function$;

DO $assert$
DECLARE v_count integer; v_bad integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname='public_profiles'
    AND c.reloptions @> ARRAY['security_invoker=true'];
  IF v_count <> 1 THEN RAISE EXCEPTION 'public_profiles is not security_invoker'; END IF;

  IF has_table_privilege('anon','public.public_profiles','SELECT')
     OR has_table_privilege('authenticated','public.public_profiles','SELECT') THEN
    RAISE EXCEPTION 'public_profiles SELECT is still available to anon/authenticated';
  END IF;
  IF has_table_privilege('anon','public.profiles','SELECT') THEN
    RAISE EXCEPTION 'anon profiles SELECT was unexpectedly granted';
  END IF;
  IF NOT has_table_privilege('authenticated','public.profiles','SELECT') THEN
    RAISE EXCEPTION 'authenticated profiles SELECT changed unexpectedly';
  END IF;

  SELECT count(*) INTO v_count FROM pg_policies
  WHERE schemaname='public' AND tablename='profiles'
    AND policyname='profiles_select_owner' AND cmd='SELECT';
  IF v_count <> 1 THEN RAISE EXCEPTION 'profiles owner SELECT policy changed'; END IF;

  SELECT count(*) INTO v_count FROM pg_constraint
  WHERE conname='profiles_nickname_reserved_check'
    AND conrelid='public.profiles'::regclass
    AND pg_get_constraintdef(oid)='CHECK ((NOT is_reserved_nickname(nickname)))';
  IF v_count <> 1 THEN RAISE EXCEPTION 'nickname CHECK constraint changed'; END IF;

  SELECT count(*) INTO v_count FROM pg_proc p
  WHERE p.oid='public.is_reserved_nickname(text)'::regprocedure
    AND p.provolatile='i' AND p.proisstrict
    AND p.proconfig @> ARRAY['search_path=""'];
  IF v_count <> 1 THEN RAISE EXCEPTION 'function attributes/search_path mismatch'; END IF;

  WITH samples(input) AS (VALUES
    ('admin'::text),(' Admin '),('ADMIN'),('clock_tower'),('피클'),
    ('ＣＬＯＣＫＴＯＷＥＲ'),('player_one'),('한글닉네임'),('')
  ), compared AS (
    SELECT input,
      public.is_reserved_nickname(input) AS actual,
      (pg_catalog.lower(pg_catalog.normalize(pg_catalog.btrim(input),'NFKC'))
       = ANY(ARRAY[
        'admin','administrator','system','official','developer','moderator',
        'owner','staff','operator','clocktower','clock_tower','pickle',
        '관리자','운영자','공식','시스템','개발자','제작자','피클','클락타워','시계탑'
      ]::pg_catalog.text[])) AS expected
    FROM samples
  )
  SELECT count(*) INTO v_bad FROM compared WHERE actual IS DISTINCT FROM expected;
  IF v_bad <> 0 THEN RAISE EXCEPTION 'nickname normalization mismatch: %',v_bad; END IF;
END
$assert$;

-- Audit rows returned before COMMIT.
SELECT c.relname,c.reloptions,c.relacl
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname='public_profiles';

SELECT p.oid::regprocedure::text AS signature,p.proconfig,p.provolatile,p.proisstrict
FROM pg_proc p WHERE p.oid='public.is_reserved_nickname(text)'::regprocedure;

SELECT conname,pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conname='profiles_nickname_reserved_check'
  AND conrelid='public.profiles'::regclass;

-- COMMIT is intentional for the approved permanent apply.
-- Do not run this file until the user explicitly approves this exact operation.
COMMIT;
