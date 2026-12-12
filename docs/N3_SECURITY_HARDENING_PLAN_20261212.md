# N3 보안 보강 계획 — public_profiles / is_reserved_nickname

- 작성일: 2026-12-12 (Asia/Seoul)
- 대상 프로젝트: mzuqlnajrxugutqdvnoi
- 작업 브랜치: n3-client-integration-prep
- 상태: **검토·리허설 SQL 준비 단계 / 운영 DB 변경 미승인**
- 목적: Supabase Security Advisor의 security_definer_view ERROR 및 function_search_path_mutable WARN을 해소하되, 닉네임 제약 동작과 사용자 데이터는 보존한다.

> 이 문서는 실행 승인이 아니다. 작성 과정에서 수행한 DB 작업은 읽기 전용 조회뿐이다. ALTER VIEW, CREATE OR REPLACE FUNCTION, COMMIT, ROLLBACK을 포함한 변경 SQL은 운영 DB에 실행하지 않았다.

---

## 1. 읽기 전용으로 확인한 현재 상태

관측 시각: 2026-12-12 (Supabase Advisor 및 catalog 조회)

| 항목 | 확인 결과 |
| --- | --- |
| public.public_profiles | SELECT nickname, nickname_key FROM profiles |
| View option | reloptions IS NULL — 기본 SECURITY DEFINER 동작 |
| View SELECT 권한 | anon=true, authenticated=true |
| public.profiles | 기존 소유자 전용 RLS 정책이 적용된 테이블 |
| is_reserved_nickname(text) | SQL, IMMUTABLE, STRICT, proconfig IS NULL |
| 함수 로직 | lower(normalize(btrim(p_name), NFKC))를 예약어 목록과 비교 |
| 의존 제약 | profiles_nickname_reserved_check: CHECK (NOT is_reserved_nickname(nickname)) |
| 클라이언트 | 공개 뷰 중복 조회를 제거했으며 DB UNIQUE 제약을 최종 중복 판정으로 사용 |

Security Advisor 최신 조회:
- security_definer_view: ERROR 1건 — public.public_profiles
- function_search_path_mutable: WARN 1건 — public.is_reserved_nickname(text)
- authenticated_security_definer_function_executable: WARN 1건 — submit_best_record. authenticated 사용자 전용 RPC 실행은 설계 의도이며 별도 재검토 대상.
- 익명 접근 경고는 profiles / best-records의 authenticated 역할 정책을 가리킨다. Supabase 익명 Auth 사용자는 Postgres의 authenticated 역할을 사용하므로 현 정책과 설계가 일치한다.
- 백업 테이블 및 RPC 전용 수신 테이블의 RLS 무정책 INFO는 보호 목적의 현재 설계다.

## 2. 제안 변경

### 2-1. View를 SECURITY INVOKER로 전환

```sql
ALTER VIEW public.public_profiles
  SET (security_invoker = true);
```

이 변경은 뷰를 호출한 사용자의 권한과 RLS를 적용한다. 현재 profiles RLS는 소유자 전용이므로 타 사용자 프로필이 공개 목록처럼 노출되지 않는다. 익명 역할은 profiles 테이블의 SELECT 권한을 별도로 부여받지 않았으므로 이 뷰를 통한 열람이 허용되지 않아야 한다. authenticated 사용자도 본인 행 범위로 제한되어야 한다.

중요:
- GRANT SELECT ON public.profiles TO anon 또는 공개 조회 정책을 추가하지 않는다.
- public_profiles를 전체 닉네임 공개 디렉터리로 사용하지 않는다.
- 현재 클라이언트는 이 뷰를 중복 검사에 사용하지 않는다. 닉네임 중복은 UNIQUE 제약과 저장 오류 코드로 처리한다.
- 기존 View SELECT grant는 유지하되, underlying table privilege + RLS가 최종 접근 경계를 결정하게 한다. 역할별 실검증에서 예상과 다르면 변경을 중단한다.

### 2-2. 함수 search_path 고정

제안 정의:

```sql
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
```

- lower, normalize, btrim, text는 pg_catalog로 한정한다.
- 스키마 한정 함수 호출에서는 정규화 형식을 문자열 'NFKC'로 전달한다. 운영 DB의 읽기 전용 SELECT로 pg_catalog.normalize(text,text) 호출을 확인했다.
- 기존 함수의 입력/출력 시그니처, IMMUTABLE·STRICT 속성, 예약어 목록은 유지한다.
- CHECK 제약 profiles_nickname_reserved_check는 제거하거나 재생성하지 않는다.
- CREATE OR REPLACE는 동일 시그니처를 유지하므로 의존 제약을 유지해야 한다. 적용 전후 제약 정의와 함수 속성을 비교한다.

## 3. 읽기 전용 표현식 동등성 검사

운영 DB에서 CREATE/ALTER 없이 기존 함수와 제안 표현식을 나란히 평가했다. 입력 9종 모두 결과가 일치했다: 빈 문자열, 앞뒤 공백 포함 예약어, 소문자/대문자 예약어, clock_tower, 한글 예약어 피클, 전각 영문 CLOCKTOWER(NFKC), 일반 영문 닉네임, 일반 한글 닉네임. 모든 행에서 equivalent=true였다. 또한 pg_catalog.normalize('ＣＬＯＣＫＴＯＷＥＲ', 'NFKC')가 CLOCKTOWER를 반환하는 것을 확인했다.

이 검사는 함수 정의를 교체하거나 CHECK 제약을 실제 갱신한 검증이 아니다. 함수 본문 표현식의 결과 동등성만 입증한다.

## 4. 실행 전 필수 사전검사

1. 최신 외부 JSON/CSV 백업과 기존 백업 테이블의 행 수·지문 확인.
2. profiles 행 수, public_profiles 정의/권한, RLS 정책, 함수 정의/속성, CHECK 제약 정의를 다시 읽기 전용 조회.
3. pg_catalog.normalize(text,text) 및 사용 함수가 실제 설치된 PostgreSQL 버전에서 해석되는지 확인.
4. 기존 함수의 입력별 결과 기준표를 만든다: NULL(STRICT), 빈 문자열, 앞뒤 공백, 대소문자 차이, NFKC 동등 문자열, 예약어 전체, 일반 닉네임.
5. 같은 기준표를 변경 전/후 함수에 적용해 결과가 완전히 일치하는지 확인.
6. 트랜잭션 내 ROLLBACK 리허설을 먼저 수행하고, 함수/뷰 옵션/권한/제약이 원상 복구되는지 재조회한다.
7. ROLLBACK 리허설이 완전히 통과한 뒤 별도 변경 승인 여부를 묻는다.

## 5. 역할별 접근 검증 기준

변경 후 별도 테스트 세션에서 확인한다.

| 실행 역할 | public_profiles 조회 예상 | 근거 |
| --- | --- | --- |
| anon | 거부 또는 0행(실제 privilege 결과에 따라 확정) | anon에 profiles SELECT 권한을 부여하지 않음 |
| authenticated 사용자 A | A 본인 프로필만 | profiles 소유자 SELECT RLS |
| authenticated 사용자 B | B 본인 프로필만 | profiles 소유자 SELECT RLS |
| 서비스/DB 관리자 | 운영자 권한 범위 내 조회 | 테스트 결과와 분리 |

사용자 A/B를 실제로 생성하는 테스트는 익명 로그인·사용자 생성 부작용을 수반하므로 별도 승인 전에는 하지 않는다. 현재 단계에서는 SQL 권한 메타데이터와 정책 정의만 확인하고, 실사용자 검증은 승인 후 QA 게이트로 둔다.

## 6. ROLLBACK 초안

동일 트랜잭션 안에서 실행하고 검증 후 반드시 ROLLBACK한다.

```sql
BEGIN;

ALTER VIEW public.public_profiles
  RESET (security_invoker);

ALTER FUNCTION public.is_reserved_nickname(text)
  RESET search_path;

SELECT c.relname, c.reloptions
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'public_profiles';

SELECT p.oid::regprocedure::text, p.proconfig, p.provolatile, p.proisstrict,
       pg_get_functiondef(p.oid)
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'is_reserved_nickname';

SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conname = 'profiles_nickname_reserved_check';

ROLLBACK;
```

주의: 위 ROLLBACK SQL은 변경을 포함한 리허설 스크립트 초안이며, 현재 운영 DB에서 실행하지 않았다. RESET (security_invoker)가 사용 중인 PostgreSQL 버전에서 기본 옵션으로 복귀하는지 사전 문법 확인을 먼저 한다. 필요하면 명시적으로 SET (security_invoker = false)를 사용한다.

## 7. 승인 경계 및 금지 사항

이 단계에서 허용:
- 코드/문서 검토, 읽기 전용 catalog 조회, 로컬 SQL 정적 검토.
- 테스트 입력표와 ROLLBACK 계획 작성.

별도 명시 승인 전 금지:
- 운영 DB에 위 변경 SQL 실행.
- public_profiles 권한 확대, profiles 공개 RLS 추가.
- 익명 로그인 호출, 사용자 생성, 프로필 삽입.
- AUTH_ENABLED 또는 BEST_SYNC_ENABLED 활성화.
- main 병합 또는 Pages 배포.

## 8. 완료 조건

- [ ] 실제 catalog 기준으로 SQL 문법 및 함수 참조 검증
- [ ] 예약어·정규화 기준표의 변경 전후 결과 동일
- [ ] View invoker 동작과 anon/authenticated 권한/RLS 경계 확인
- [ ] 트랜잭션 ROLLBACK 리허설 통과 및 원상 복구 증거
- [ ] Advisor 재조회에서 해당 ERROR/WARN 해소 확인(실제 승인 적용 후)
- [ ] 사용자 명시 승인 및 별도 실행 기록

**현재 판정:** 보강 방향은 합리적이나, 역할별 실제 실행 결과와 ROLLBACK 리허설이 아직 없다. 운영 DB 수정 승인 요청 단계가 아니며, SQL 적용은 보류한다.
