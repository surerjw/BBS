# N3 사후 보안 보강 및 클라이언트 QA 현황

- 기준일: 2026-12-12 (Asia/Seoul)
- 저장소: `surerjw/BBS`
- 브랜치: `n3-client-integration-prep`
- Supabase 프로젝트: `mzuqlnajrxugutqdvnoi`
- 범위: 영구 보안 보강의 독립 사후 검증과 클라이언트 코드 정적 QA
- 주의: 이 문서는 운영 DB 변경, 인증 호출, 사용자 생성, 배포 승인이 아니다.

## 1. 운영 DB 사후 검증

2026-12-12 16:57 KST 읽기 전용 SQL 조회 결과:

| 항목 | 결과 |
| --- | --- |
| `public.public_profiles.reloptions` | `{security_invoker=true}` |
| anon SELECT on `public_profiles` | false |
| authenticated SELECT on `public_profiles` | false |
| anon SELECT on `profiles` | false |
| authenticated SELECT on `profiles` | true |
| `is_reserved_nickname(text).proconfig` | `{search_path=""}` |
| 함수 IMMUTABLE / STRICT | true / true |
| `profiles_select_owner` 정책 | 1개 확인 |
| `profiles_nickname_reserved_check` | 기존 CHECK 정의 유지 |
| 닉네임 표본 9개 | 예상식과 불일치 0건 |
| `profiles` 행 | 0 |
| `clock_tower_records` 행 | 147 |
| 레거시 `user_id IS NULL` | 147 |
| `clock_tower_records_backup_auth_20261212` | 147 |

위 결과는 보안 보강 적용 상태를 확인한 것이다. 행 데이터, Auth 사용자, RLS 정책은 이 사후 조회에서 변경하지 않았다.

## 2. Security Advisor 현재 잔여 항목

기존 목표 두 항목은 조회 결과에서 사라졌다.
- `security_definer_view` ERROR — 해소 확인
- `function_search_path_mutable` WARN — 해소 확인

잔여:
- `submit_best_record`의 authenticated SECURITY DEFINER 실행 WARN 1건
- 익명 Auth 역할 정책 WARN: `profiles`, `clock_tower_best_records`
- RLS enabled/no policy INFO 4건: `boss_id`, `clock_tower_best_sync_receipts`, `clock_tower_records_backup_20261211`, `clock_tower_records_backup_auth_20261212`

잔여 항목은 별도 권한·정책 검토 전까지 변경하지 않는다. 특히 `submit_best_record`의 ACL을 임의로 변경하지 않는다.

## 3. 클라이언트 코드 정적 QA

검토 파일:
- `src/lib/auth.ts`
- `src/lib/records.ts`
- `src/lib/supabaseClient.ts`
- `src/lib/bestRecords.ts`
- `src/App.tsx`
- `src/components/SettingsModal.tsx`
- `src/components/NicknamePreviewModal.tsx`
- `tests/auth.test.ts`
- `tests/fakeSupabase.ts`

확인 사항:
1. `AUTH_ENABLED=false`, `BEST_SYNC_ENABLED=false`가 유지된다.
2. `ensureSession()`은 비활성 상태에서 즉시 null을 반환하고, 활성 상태에서는 동시 호출에 같은 Promise를 공유한다.
3. 닉네임 저장은 세션을 준비하고 `getUser()`로 현재 사용자와 세션 사용자 ID가 일치하는지 확인한다. 공개 `public_profiles` 조회에 의존하지 않으며 DB UNIQUE/CHECK 제약이 최종 판정한다.
4. `AUTH_ENABLED=true`일 때 전투 기록은 검증된 세션 사용자 ID를 포함하고, 검증 실패 시 INSERT하지 않는다. false일 때는 A단계의 구버전 호환 레거시 INSERT 경로를 유지한다.
5. `BEST_SYNC_ENABLED=false`이면 RPC를 호출하지 않는다. 활성화된 경우 업로드 실패 항목은 동기화 완료로 표시하지 않는다.
6. 인증 단위 테스트는 가짜 Supabase 클라이언트와 fetch 차단으로 네트워크 접근이 발생하지 않는지 확인하도록 작성되어 있다.

정적 검토 범위에서 즉시 수정이 필요한 권한 우회나 플래그 활성화는 발견하지 못했다. 단, 이는 실제 인증 세션·다중 계정·모바일 브라우저 동작을 검증했다는 뜻이 아니다.

## 4. CI 및 배포 상태

- 확인된 성공 CI: run `48949494849`, commit `3093124d9c715209de628a0c5b4d8525d1cf3bdc`, N3 Client Integration Checks, completed/success.
- 이후 브랜치에는 보안 보강 결과 및 QA 현황을 기록한 문서 커밋 3개가 추가되어 main 대비 28 commits ahead 상태다.
- 현재 사용 가능한 조회에서는 최신 브랜치 끝 커밋에 대응하는 별도 CI run을 확정하지 못했다. 따라서 최신 브랜치 HEAD CI 통과로 확대 해석하지 않는다.
- main 기준선은 `b0d7b01816b6225c97de93bf0d97dd3866bc68db`이며 PR/merge/Pages 배포는 수행하지 않았다.

## 5. 다음 QA 게이트

별도 승인 없이 진행 가능한 작업:
- 테스트 코드·문서의 정적 검토와 보완
- 비활성 플래그 상태의 게스트 흐름 회귀 테스트
- CI 결과 및 문서 간 불일치 정리

별도 승인 전 실행 금지:
- `AUTH_ENABLED=true` 또는 `BEST_SYNC_ENABLED=true`
- 익명 로그인, 사용자/프로필 생성, 실기록 업로드
- G2/B단계 SQL 실행(소유자 기록 1건 이상 및 7-0/7-2 선행 검증 필요)
- main 병합, PR 생성, GitHub Pages 배포

실기기 7-0 체크리스트는 실제 휴대폰/브라우저에서 사용자 조작이 필요하므로 자동 CI만으로 통과 처리하지 않는다. 인증·닉네임·기록 동기화 7-2는 해당 기능의 별도 승인 및 활성화 후에만 실행한다.

**판정:** 운영 DB 보안 보강은 사후 조회로 확인 완료. N3 클라이언트는 비활성 기본값과 모의 네트워크 테스트 경계를 유지한 상태에서 정적 검토 완료. 실제 인증·동기화·실기기 검증 및 B단계는 대기 상태다.
