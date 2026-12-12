# N3 보안 보강 계획 — public_profiles / is_reserved_nickname

- 작성일: 2026-12-12 (Asia/Seoul)
- 대상 프로젝트: mzuqlnajrxugutqdvnoi
- 작업 브랜치: n3-client-integration-prep
- 상태: **ROLLBACK 리허설 통과 / 접근권한 설계 보완 중 / 운영 DB 변경 미승인**
- 목적: Supabase Security Advisor의 security_definer_view ERROR 및 function_search_path_mutable WARN을 해소하되, 닉네임 제약 동작과 사용자 데이터는 보존한다.

> 이 문서는 실행 승인이 아니다. 별도 승인받은 트랜잭션 ROLLBACK 리허설은 실행했으나 최종 ROLLBACK 및 독립 재조회로 원상 복구를 확인했다. 영구 변경은 하지 않았다.

---

## 1. 읽기 전용으로 확인한 현재 상태

관측 시각: 2026-12-12 (Supabase Advisor 및 catalog 조회)

| 항목 | 확인 결과 |
| --- | --- |
| public.public_profiles | SELECT nickname, nickname_key FROM profiles |
| View option | reloptions IS NULL — 기본 SECURITY DEFINER 동작 |
| View ACL | anon/authenticated에 SELECT만 부여, PUBLIC에는 없음 |
| View 기반 테이블 권한 | anon은 profiles SELECT 없음, authenticated는 profiles 컬럼 SELECT 권한 있음 |
| profiles 컬럼 | id, nickname, nickname_key, created_at, updated_at |
| profiles RLS | authenticated SELECT는 id=auth.uid()인 본인 행만 허용 |
| 현재 클라이언트 | `public_profiles` 참조 없음. 본인 프로필은 `profiles`에서 auth.uid() 기준으로 조회 |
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

### 2-1. 사용하지 않는 공개 View의 접근을 닫고 SECURITY INVOKER로 전환

```sql
ALTER VIEW public.public_profiles
  SET (security_invoker = true);

REVOKE SELECT ON public.public_profiles FROM anon, authenticated;
```

추가 읽기 전용 조회에서 현재 클라이언트는 `public_profiles`를 호출하지 않고, 자기 프로필은 `profiles`에서 직접 조회한다는 점을 확인했다. 따라서 이 뷰를 공개 닉네임 디렉터리로 유지할 필요가 없다고 판단한다. `security_invoker=true`로 바꾸고 anon/authenticated의 뷰 SELECT 권한을 회수하는 것이 최소 권한 원칙에 맞는다. 이 방식은 기반 `profiles` 테이블에 공개 SELECT 권한이나 공개 RLS를 추가하지 않으며, 기존 앱의 자기 프로필 조회·저장 경로도 바꾸지 않는다. 단, 향후 공개 프로필 기능을 만들 경우 별도의 최소 컬럼 전용 공개 API/뷰 설계를 새로 승인받아야 한다.

중요:
- `profiles`에 anon SELECT 권한이나 공개 RLS 정책을 추가하지 않는다.
- `public_profiles`의 anon/authenticated SELECT 권한은 회수한다. 현재 코드에 해당 뷰 참조가 없으므로 앱 동작 경로에 영향이 없어야 한다.
- 닉네임 중복은 UNIQUE 제약과 저장 오류 코드로 처리한다.
- 뷰를 유지하되 비공개로 두어 스키마 호환성만 보존한다. 삭제는 이번 변경 범위에 포함하지 않는다.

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

2026-12-12 추가 읽기 전용 조회에서 확인한 현재 상태와 변경 후 기대 상태:

| 역할 | 현재 View SELECT 권한 | 변경 후 기대 | 근거 |
| --- | --- | --- | --- |
| anon | 있음 | 없음 | anon의 profiles SELECT 권한도 없고, 뷰 직접 접근도 불필요 |
| authenticated | 있음 | 없음 | 현재 앱은 뷰를 호출하지 않음. 자기 프로필은 profiles RLS로 직접 조회 |
| service_role | 없음 | 없음 | 뷰 접근을 새로 열 필요 없음 |
| postgres | 소유자 권한 | 유지 | 운영 관리자 경로 |

현재 `profiles`에는 anon 컬럼 SELECT 권한이 없고, authenticated에는 프로필 컬럼 SELECT 권한이 있으나 RLS가 `id=auth.uid()`인 행만 허용한다. 이 소유자 전용 정책은 변경하지 않는다. 사용자 A/B 실계정 검증은 사용자 생성 및 인증 세션이 필요하므로 별도 승인 전에는 하지 않는다. 이번 설계는 뷰의 권한을 회수하는 메타데이터 검사와 코드 참조 부재 확인으로 검증한다.

## 6. 영구 적용 시 복구 초안 (실행 금지)

실제 영구 적용 승인 후 문제가 발견되면 별도 복구 승인과 점검을 거쳐 아래 권한/옵션을 복원한다. 아래 SQL은 현재 실행하지 않는다.

```sql
-- 복구 계획 예시: 실행 전 별도 승인 필요
ALTER VIEW public.public_profiles
  RESET (security_invoker);
GRANT SELECT ON public.public_profiles TO anon, authenticated;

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

```

주의: 위 복구 SQL은 영구 적용 후의 복구 계획일 뿐이며 현재 운영 DB에서 실행하지 않았다. 현재 상태의 원상 복구 리허설은 별도 SQL 파일에서 완료했고, 그 리허설에서는 실제로 ROLLBACK 후 catalog 값이 기준선과 일치함을 확인했다.

## 7. 승인 경계 및 금지 사항

이 단계에서 허용:
- 코드/문서 검토, 읽기 전용 catalog 조회, 로컬 SQL 정적 검토.
- 테스트 입력표와 ROLLBACK 계획 작성.

별도 명시 승인 전 금지:
- 운영 DB에 위 변경 SQL 실행.
- public_profiles 권한 재부여, profiles 공개 RLS 추가.
- 익명 로그인 호출, 사용자 생성, 프로필 삽입.
- AUTH_ENABLED 또는 BEST_SYNC_ENABLED 활성화.
- main 병합 또는 Pages 배포.

## 8. 완료 조건

- [ ] 실제 catalog 기준으로 SQL 문법 및 함수 참조 검증
- [ ] 예약어·정규화 기준표의 변경 전후 결과 동일
- [x] View invoker 전환 ROLLBACK 리허설 통과 및 원상 복구 증거
- [x] catalog상 anon/authenticated의 profiles 기반 권한 및 RLS 경계 확인
- [x] 현재 클라이언트의 public_profiles 미사용 확인
- [ ] 영구 적용 SQL의 권한 회수 포함 정적 검토
- [ ] Advisor 재조회에서 해당 ERROR/WARN 해소 확인(실제 승인 적용 후)
- [ ] 사용자 명시 승인 및 별도 실행 기록

**현재 판정:** `public_profiles`를 계속 노출하는 설계는 현재 앱에서 필요하지 않으므로, SECURITY INVOKER 전환과 anon/authenticated SELECT 권한 회수를 묶어 최소 권한으로 닫는 방향으로 보완했다. 함수 search_path 고정은 기존 동작 동등성 및 ROLLBACK 리허설을 통과했다. 영구 적용은 아직 승인받지 않았으며, 실제 DB 변경은 보류한다.


## 9. 영구 적용 SQL 준비 상태 (미실행)

- 준비 파일: `docs/sql/N3_SECURITY_HARDENING_APPLY_REQUIRES_APPROVAL.sql`
- 적용 대상: `public.public_profiles`의 invoker 전환 + anon/authenticated SELECT 회수, `is_reserved_nickname(text)`의 search_path 고정.
- 파일은 실행 전 기준선이 바뀌면 예외로 중단하는 preflight를 포함한다.
- 적용 후에는 뷰 옵션, anon/authenticated 권한 회수, profiles 기존 권한/RLS 유지, 함수 IMMUTABLE/STRICT 및 search_path, 닉네임 CHECK 제약, 9개 표본 결과 동등성을 assertion으로 확인한다.
- 모든 assertion을 통과한 뒤에만 스크립트 마지막의 COMMIT에 도달한다.
- 이 SQL 파일은 저장소에 준비만 했으며 운영 DB에서 실행하지 않았다. 영구 적용은 별도 명시 승인을 받기 전까지 금지한다.
- `is_reserved_nickname(text)`의 EXECUTE ACL은 이번 변경에서 수정하지 않는다. 현재 ACL은 기본값(NULL, PUBLIC 기본 EXECUTE)이며, CHECK 제약의 실행 권한 호환성 검토 없이 권한 회수까지 함께 변경하지 않는다. 필요하면 별도 보안 검토 항목으로 분리한다.
