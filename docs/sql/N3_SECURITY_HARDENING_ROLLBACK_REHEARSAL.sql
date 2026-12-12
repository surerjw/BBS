-- N3 security hardening rehearsal only.
-- Execute ONLY after explicit approval for a transactional DDL rehearsal.
-- This script MUST end in ROLLBACK. Never replace with COMMIT.
-- Target: public.public_profiles and public.is_reserved_nickname(text).

BEGIN;

-- 1) Convert the view to invoker security. No grants or policies are added.
ALTER VIEW public.public_profiles
  SET (security_invoker = true);

-- 2) Pin search_path while preserving the immutable/strict function contract.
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

-- 3) Assertions: preserve CHECK dependency, function attributes, and expression results.
DO $assert$
DECLARE
  v_count integer;
  v_bad integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM pg_constraint
  WHERE conname = 'profiles_nickname_reserved_check'
    AND conrelid = 'public.profiles'::regclass
    AND pg_get_constraintdef(oid) = 'CHECK ((NOT is_reserved_nickname(nickname)))';

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected profiles_nickname_reserved_check to remain unchanged';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_proc p
  WHERE p.oid = 'public.is_reserved_nickname(text)'::regprocedure
    AND p.provolatile = 'i'
    AND p.proisstrict
    AND p.proconfig @> ARRAY['search_path=""'];

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Function attributes or pinned search_path mismatch';
  END IF;

  WITH samples(input) AS (
    VALUES
      ('admin'::text), (' Admin '), ('ADMIN'), ('clock_tower'),
      ('피클'), ('ＣＬＯＣＫＴＯＷＥＲ'), ('player_one'),
      ('한글닉네임'), ('')
  ),
  compared AS (
    SELECT input,
      public.is_reserved_nickname(input) AS actual,
      (pg_catalog.lower(pg_catalog.normalize(pg_catalog.btrim(input), 'NFKC'))
        = ANY (ARRAY[
          'admin','administrator','system','official','developer','moderator',
          'owner','staff','operator','clocktower','clock_tower','pickle',
          '관리자','운영자','공식','시스템','개발자','제작자','피클','클락타워','시계탑'
        ]::pg_catalog.text[])) AS expected
    FROM samples
  )
  SELECT count(*) INTO v_bad
  FROM compared
  WHERE actual IS DISTINCT FROM expected;

  IF v_bad <> 0 THEN
    RAISE EXCEPTION 'Nickname normalization regression: % mismatches', v_bad;
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'public_profiles'
    AND c.reloptions @> ARRAY['security_invoker=true'];

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'public_profiles is not configured as security_invoker';
  END IF;
END
$assert$;

-- 4) Capture the post-change state for the operator before rollback.
SELECT c.relname, c.reloptions
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'public_profiles';

SELECT p.oid::regprocedure::text AS signature, p.proconfig, p.provolatile, p.proisstrict
FROM pg_proc p
WHERE p.oid = 'public.is_reserved_nickname(text)'::regprocedure;

SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conname = 'profiles_nickname_reserved_check';

-- 5) Mandatory rollback: this rehearsal must leave no persistent schema change.
ROLLBACK;
