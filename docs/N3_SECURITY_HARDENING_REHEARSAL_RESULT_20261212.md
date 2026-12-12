# N3 보안 보강 ROLLBACK 리허설 결과

- 실행일: 2026-12-12 (Asia/Seoul)
- 프로젝트: mzuqlnajrxugutqdvnoi
- 브랜치: n3-client-integration-prep
- 판정: **리허설 통과 / 영구 DB 변경 없음**

## 승인 및 범위

사용자가 N3 보안 보강의 트랜잭션 ROLLBACK 리허설을 명시 승인했다. 승인 범위는 아래 두 객체를 대상으로 한 단일 트랜잭션 리허설뿐이다.

- public.public_profiles: security_invoker=true 임시 설정
- public.is_reserved_nickname(text): search_path=''로 임시 교체

COMMIT, Auth 호출, 사용자 생성, 데이터 삽입/수정/삭제, 권한 확대, RLS 정책 변경은 하지 않았다.

## 실행 전 catalog 기준선

실행 직전 읽기 전용 조회 결과:

| 항목 | 기준선 |
| --- | --- |
| public_profiles.reloptions | NULL |
| is_reserved_nickname.proconfig | NULL |
| 함수 속성 | IMMUTABLE, STRICT |
| profiles_nickname_reserved_check | CHECK ((NOT is_reserved_nickname(nickname))) |

## 리허설 절차와 검사

1. BEGIN.
2. ALTER VIEW ... SET (security_invoker=true).
3. CREATE OR REPLACE FUNCTION ... SET search_path=''.
4. DO assertion으로 CHECK 제약 정의, 함수 IMMUTABLE/STRICT 및 search_path 고정, 닉네임 표본 9개 결과 동등성, 뷰 reloptions를 검사.
5. 검사 후 ROLLBACK.

실행 결과에서 예외가 발생하지 않았고 마지막 조회 결과에 기존 CHECK 제약 정의가 그대로 반환되었다. 스크립트는 ROLLBACK으로 종료했다.

## 실행 후 독립 재조회

ROLLBACK 후 별도 읽기 전용 SQL 조회 결과:

| 항목 | 실행 후 | 기준선과 일치 |
| --- | --- | --- |
| public_profiles.reloptions | NULL | 예 |
| is_reserved_nickname.proconfig | NULL | 예 |
| 함수 속성 | IMMUTABLE, STRICT | 예 |
| profiles_nickname_reserved_check | CHECK ((NOT is_reserved_nickname(nickname))) | 예 |

따라서 이번 리허설로 영구적인 스키마/함수 변경은 남지 않았다.

## Security Advisor 재조회

ROLLBACK 이후 Advisor에서 기존 상태가 다시 관측됐다.

- security_definer_view ERROR: public.public_profiles 1건
- function_search_path_mutable WARN: public.is_reserved_nickname(text) 1건
- authenticated_security_definer_function_executable WARN: public.submit_best_record 1건
- RLS 무정책 INFO: boss_id, clock_tower_best_sync_receipts 및 백업 테이블 3종
- 익명 접근 정책 WARN: profiles 및 clock_tower_best_records

첫 두 항목이 남아 있는 것은 리허설이 ROLLBACK 되었기 때문에 예상된 결과다. 실제 보강 적용을 의미하지 않는다. submit_best_record 경고는 의도된 authenticated 전용 SECURITY DEFINER RPC 여부를 별도로 재검토해야 하며, 이번 리허설 범위에서 변경하지 않았다. 익명 접근 정책 경고는 Supabase 익명 Auth 사용자가 Postgres authenticated 역할을 사용하는 설계와 관련되므로 실제 정책 조건과 앱의 인증 계획을 함께 검토해야 한다.

## 결론 및 다음 승인 경계

- [x] 실행 전 기준선 확인
- [x] 트랜잭션 DDL 리허설 실행
- [x] 제약조건 및 함수 속성 assertion 통과
- [x] ROLLBACK 실행
- [x] 별도 읽기 전용 재조회로 원상 복구 확인
- [x] Security Advisor 재조회
- [ ] 실제 보강 DDL 영구 적용 — **별도 명시 승인 필요**
- [ ] anon/authenticated 역할별 실제 뷰 접근 테스트 — 테스트 계정/세션 필요, 별도 승인 검토
- [ ] AUTH_ENABLED / BEST_SYNC_ENABLED 활성화 — 별도 승인 필요
- [ ] main 병합 및 Pages 배포 — 별도 승인 필요

**현재 상태:** 리허설은 성공했다. 운영 DB는 리허설 전 상태로 유지된다. 다음 단계는 역할별 접근 검증 방법과 실제 보강 적용 SQL을 최종 검토해 별도 승인받는 것이며, 이번 승인으로 영구 적용까지 승인된 것은 아니다.


## 2026-12-12 영구 적용 결과 (사용자 별도 승인 후)

- 승인: 사용자가 영구 보강 SQL의 운영 DB 적용을 명시 승인했다.
- 실행 파일: `docs/sql/N3_SECURITY_HARDENING_APPLY_REQUIRES_APPROVAL.sql`
- 적용 프로젝트: `mzuqlnajrxugutqdvnoi`
- 실행 결과: SQL transaction completed; 마지막 audit 결과에서 CHECK 제약 정의가 유지됨.
- 별도 읽기 전용 catalog 재조회:
  - `public_profiles.reloptions = {security_invoker=true}`
  - anon SELECT on `public_profiles` = false
  - authenticated SELECT on `public_profiles` = false
  - anon SELECT on `profiles` = false (유지)
  - authenticated SELECT on `profiles` = true (유지)
  - `is_reserved_nickname(text).proconfig = {search_path=""}`
  - 함수 IMMUTABLE / STRICT 유지
  - `profiles_nickname_reserved_check` 정의 유지
- 판정: **영구 보강 적용 및 catalog 검증 통과**.

### 적용 후 Security Advisor

최신 security issues 조회에서 기존 `security_definer_view` ERROR와 `function_search_path_mutable` WARN은 더 이상 반환되지 않았다. 남은 항목:
- 익명 접근 정책 WARN 2개: `clock_tower_best_records`, `profiles` (익명 Auth 역할 모델과 연관; 이번 변경 범위 외)
- authenticated SECURITY DEFINER 실행 WARN 1개: `submit_best_record` (별도 검토 대상)
- RLS enabled/no policy INFO 4개: `boss_id`, `clock_tower_best_sync_receipts`, 기존 백업 테이블 2종 (현 보안 설계 검토 항목)

이 결과는 Security Advisor 조회가 완료 상태로 반환한 현재 시점 결과다. 남은 경고의 의도성은 별도 검토가 필요하며 이번 승인 범위에서 추가 변경하지 않았다.

### 범위 확인

- DB 함수/뷰 메타데이터와 뷰 권한만 변경했다.
- 사용자 데이터 행, Auth 사용자, RLS 정책, 인증 플래그, 기록 동기화 플래그는 변경하지 않았다.
- Git main 병합, PR 생성, Pages 배포는 하지 않았다.
