# 기록 저장 실패·복구 경계 감사 — P1-A (CMD-20261222-002, 2026-12-22)

**결함 3건을 Mirror(`190e7f2`)에서 수정·검증하고 Glitch(`1821891`)에 이식했다.**

## 1. 발견 결함과 수정 (`src/lib/bestRecords.ts`)
1. **quota 저장 실패 후 메모리 폴백이 새로고침/저장 복귀 시 유실**: quota로 저장 실패 → 메모리 기록(B)이 같은 탭 `loadBestRecords()`에서도 기존 영구본(A)으로 덮여 보이던 문제. 수정: `loadBestRecords`가 메모리 폴백을 읽을 때 키별 `isBetter` 병합(capRecords, storage 'memory') 후 `persist(merged)`로 저장 복귀 시 영구 반영 시도; 손상 시 백업 실패를 성공 문구로 표기하던 것도 분리('원본은 백업에 보관했습니다.' vs '원본 백업에도 실패했습니다.').
2. **무효 입력·키 위조**: `normalizeEntry`가 기존 key를 유지해 위조 키로 다른 기록 덮기 가능 / NaN·Infinity·음수·무효 bossId·mode·difficulty 저장 가능. 수정: `isKnownBossId`(4보스, glitch-v1은 glitch 포함), `clampStage` 유한성 검사(NaN→1), `normalizeEntry` 키 항상 `bestKey(...)` 재계산, `submitRun`에서 mode/difficulty/outcome/bossId 검증 및 survivalMs/cycle/hpLeft 유한값 정규화(무효면 저장 안 함).
3. **손상 백업 실패 정직성**: 백업 저장 실패 시에도 '보관했습니다'로 안내하던 문구 수정(위 1에 포함).

## 2. 검증
- Mirror: `tests/recordsIntegrity.test.ts` 53→**89검사**(quota→메모리→복귀→새로고침, 다른 키 병합, 백업 실패 문구, NaN/Infinity/음수/무효 입력 거부, 위조 키 재계산, 두 탭 교차 위험 기록) 통과. `scripts/dbFailureQa.mjs`(로컬 더미 env 빌드 `QA_DIST=/workspace/tmp-p1a-valid`, Supabase POST route mock): fail(500, 0.8s) **8/8**, delay(201, 1.5s) **8/8** — 결과 오버레이 선표시·유지, POST 1회, 로컬 기록 1건, 페이지 오류 0, fail 시 `[Mirror DB] 기록 저장 실패` 콘솔만(`docs/data/p1a-db-fail-20261222`, `p1a-db-delay-20261222`). 브라우저 `recordsIntegrityQa[mirror]` 15/15(밸런스 후 재실행 포함).
- Glitch 이식: `isKnownBossId`에 `glitch` 추가, 동일 테스트 **91검사**(EXPECT_GLITCH=1), `recordsIntegrityQa[glitch]` **12/12**, typecheck·build 통과. `dbFailureQa`는 Mirror 전용 Supabase 경로이며 Glitch는 `GLITCH_DB_ENABLED=false`로 DB 저장 비활성 → 이식 대상 아님.

## 3. 미검증·경계
- 실제 운영 Supabase·실기기·사생활 모드 실브라우저 미검증(로컬 mock·메모리 스토리지 단위 검증만).
- 품질 수정 커밋과 밸런스 커밋은 분리 유지(Mirror 밸런스 `651f7ed`).
