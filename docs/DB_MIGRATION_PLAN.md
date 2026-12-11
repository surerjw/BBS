# CLOCK TOWER — DB 마이그레이션 계획서 (Void 보스 `boss_id` 확장)

- 작성일: 2026-12-11 (Asia/Seoul) · 개정 8판 (실행 결과 및 현재 DB 상태 반영)
- 작성: CLOCK TOWER 개발·QA 담당 피클
- 대상: Supabase 프로젝트 `mzuqlnajrxugutqdvnoi` (ap-northeast-1, Free 플랜) / 테이블 `public.clock_tower_records`
- 목적: 3번 보스 **Void**의 전투 기록을 저장할 수 있도록 `boss_id` CHECK 제약을 `'chrono', 'gearknight'` → `'chrono', 'gearknight', 'void'`로 확장
- 근거: 사용자(승찬) 확정 사항 — "DB 변경은 백업 및 마이그레이션 계획 확인 후 승인" (`docs/DEVELOPMENT_ROADMAP.md` G1-01)
- **이 문서는 계획서입니다. 아래 승인란에 체크가 되기 전까지 실제 DB는 어떤 것도 변경하지 않습니다.**
- **검토 이력(2026-12-11)**: GPT 검토 1~6차 지적을 반영한 7판 이후, 2026-12-11 사용자 허가에 따라 DB 스냅숏 백업과 ROLLBACK 리허설을 수행했다. 현재 원본은 139행이며, 결과를 8판에 반영한다. 실제 COMMIT 적용은 여전히 승인 전이다.

## 개정 7판까지 고친 것 (GPT 검토 지적 반영)

| 지적 | 반영 |
| --- | --- |
| ① 롤백 시 Void 행을 134행 백업 테이블에 섞어 원본 백업의 의미가 변함 | 백업 테이블은 **불변 스냅숏**으로 유지. 롤백 시 Void 행은 **별도 보관 테이블**로 옮기고, 건수·지문을 확인한 뒤에만 원본에서 제거 |
| ② CTAS는 PK·제약·기본값·RLS를 복제하지 않음 | "데이터 + 스키마 복사" 표현 삭제 → **데이터 스냅숏 테이블**로 정정. 구조 복구용 백업이 아님을 명시 |
| ③ 백업 테이블이 anon·authenticated에 노출될 수 있음 | 백업·보관 테이블 모두 **RLS 켜고 정책 0개 + anon/authenticated 권한 회수**(기본 거부) |
| ④ `DROP CONSTRAINT IF EXISTS`만으로는 전제조건을 검사하지 못함 | 실행 SQL에 **DO 블록 전제조건 검사**(테이블·제약 존재, 제약 정의, Void 행 0건, 백업 건수·지문 일치) 추가. 하나라도 다르면 `RAISE EXCEPTION`으로 중단 |
| ⑤ 지문 비교를 명확히, 파일 백업은 재확인 | 지문 결과를 캡처해 기록, 불일치 시 진행 금지. 내려받은 JSON은 저장소 밖 보관 위치를 정하고 다시 읽어 134행인지 확인 |
| Void 설계: 중력은 속도 누적 금지·최소 거리 | 중력은 **프레임당 변위(px/frame)로 직접 더하는 방식**, 누적 없음, d<48px 포화, 벡터 크기 상한 1.2px/frame |
| Void 설계: 압축 수축 3.2초·유예 0.9초·복구 애니메이션 | 수축 192프레임, 영역 밖 유예 54프레임, 확장 72프레임으로 반영 |
| Void 설계: 무한모드는 중력을 계속 올리지 말 것 | 13사이클 상한에서 흡인은 1.06배까지만, 이후 난이도는 탄환·조합·압축 속도로 |
| Void 설계: 색수차가 판정을 가리면 안 됨 | 색수차는 배경·코어 주변에만. 탄환·플레이어에는 적용하지 않음 |
| 3판(GPT 2차 검토 지적): 롤백의 삭제 방지가 주석으로만 되어 있음 | 6-1을 `DO` 블록으로 바꿔 건수·지문 불일치 시 `RAISE EXCEPTION`으로 중단. 5·6단계가 실행되지 않는다 |
| 3판: 복사~삭제 사이 동시 INSERT 가능 | 롤백 트랜잭션 시작 시 `lock table ... in access exclusive mode` + `lock_timeout 5s`로 원본을 잠그고 복사·검증·삭제·제약 교체를 한 잠금 안에서 수행 |
| 3판: 사후 검증이 134 고정값에 의존 | 실행 전 `rows_before`를 임시 테이블에 보관하고 `rows_after = rows_before`로 비교(날짜·행 수에 의존하지 않음) |
| 4판(GPT 3차 검토): 롤백 검증이 보관 테이블 전체 건수를 세어 이전 잔여 행에 취약 | 원본 Void 행 **각각**을 같은 ID·같은 값으로 보관 테이블과 대조(`not exists` 불일치 건수 0) |
| 4판: `select rows_before into rows_before from _void_migration_ctx` 변수·컬럼 모호성 | `from _void_migration_ctx as c` 별칭 + `c.rows_before` 명시 |
| 4판: 마이그레이션 잠금 시점이 ALTER TABLE에 의존 | 트랜잭션 시작 직후 `lock table ... in access exclusive mode`로 직접 잠금 |
| 4판: `CREATE TABLE IF NOT EXISTS`가 기존 테이블의 RLS·권한을 초기화하지 않음 | 백업·보관 테이블 모두 RLS on·권한 회수를 다시 실행하고, `relrowsecurity`·`has_table_privilege('anon', ...)`로 실제 상태 검증 |
| 5판(GPT 4차 검토): 정책·`authenticated` 권한까지 검사하지 않음 | `pg_policies` 정책 0개 확인 + `anon`·`authenticated`의 SELECT/INSERT/UPDATE/DELETE 전부 미보유 확인 + `revoke ... from public` 추가. 실패 시 중단 |
| 5판: 문자열 집합만 보고 CHECK 논리 구조는 확인하지 않음 | `conkey`로 실제 `boss_id` 컬럼에만 걸린 제약인지 확인 + 정의가 `boss_id IN (...)`/`= ANY (ARRAY[...])` 형태인지 확인 + 기존·새 제약 모두 `convalidated = true` 확인 |
| 5판: 리허설 허가와 실제 적용 승인이 구분되지 않음 | 승인 표시란에 **리허설 실행 허가**와 **최종 실행 승인** 체크를 분리하고 5-1에 명시 |
| 6판(GPT 5차 검토): 새 제약 사후 검사에 논리 구조 검사가 빠짐 | 사후 검사에도 전체 정의 검사 추가 |
| 6판: 문자열 포함 검사로는 `OR true` 같은 추가 조건을 잡지 못함 | 공백 제거 후 **정의 전체**를 검사(기존·신규 모두). 다른 논리식이 붙으면 중단 |
| 7판(GPT 6차 검토): 앵커드 정규식이 실제 `pg_get_constraintdef()` 출력(배열의 `[`는 한 번, 닫는 `]`)과 맞지 않아 정상 정의도 거부할 수 있음 | 정규식을 버리고, 공백 제거·소문자화한 정의를 **기대 문자열과 정확히 비교**. 기대값: 기존 `check((boss_id=any(array['chrono'::text,'gearknight'::text])))`, 신규는 `...'void'::text...` 포함 |

---

## ✅ 승인 표시란 (승찬님 직접 확인용)

| 항목 | 상태 |
| --- | --- |
| 계획서 검토 | ☑ 검토함 (2026-12-11, 사용자 확인) |
| 최종 승인 | **⬜ 대기 중** (승인 시 체크) |
| 실제 DB 적용 | ⬜ 미적용 (승인 전) / ⬜ 적용 완료 |
| 적용일 | ____년 __월 __일 |
| 적용자 | ________________ |

- [x] **승인함 (계획서 확인 완료)** — 사용자가 계획서 내용을 확인하고 계획서를 승인했다. 이 체크는 계획서 승인만 의미하며, 리허설 실행 허가나 실제 DB 적용 승인은 포함하지 않는다.
- [x] **리허설 실행 허가** — 2026-12-11 사용자 허가에 따라 운영 DB에서 5-1의 `ROLLBACK` 리허설을 실행했고, 사후 검증을 통과했다.
- [ ] **최종 실행 승인** — 리허설 결과를 확인한 뒤 5장 SQL을 `COMMIT`까지 실행해도 된다. (리허설 허가와 별개)
- [ ] 보류 — 이유: ______________________________

> 승인 전까지 앱은 Void 전투 기록의 DB 저장을 호출하지 않고 **로컬 최고 기록 저장소(`localStorage`)에만** 저장합니다(4-5). 승인은 이 문서의 해당 줄을 `[x]`로 바꾸면 됩니다.

**현재 검토 상태(2026-12-11 10:02 KST)**: 계획서 승인 완료 · 백업/리허설 실행 허가 완료 · DB 내부 스냅숏 139행 생성 및 무결성·접근 통제 검증 통과 · ROLLBACK 리허설 통과(트랜잭션 내부 상태까지 확인) · 실제 DB 변경 0건 · Void 행 0건 · DB 외부 JSON 사본 139행 저장·재읽기·지문 일치 완료 · 최종 COMMIT 승인 대기 · `VOID_DB_ENABLED=false`.


## 승인 대기 중 병행 작업 지시 (2026-12-11 추가)

**이 계획서의 최종 실행 승인이 대기 중이어도 CLOCK TOWER의 다른 개발·QA 작업은 계속 진행한다.** 승인 확인만 반복하며 전체 개발을 멈추지 않는다.

### 피클의 진행 지시

1. **DB 작업은 동결 유지**: 이 계획서의 최종 실행 승인이 사용자에게서 명시적으로 확인되기 전까지 마이그레이션 SQL 실행, DDL/DML, `COMMIT`, `VOID_DB_ENABLED=true` 전환을 하지 않는다. 백업·리허설 허가를 실제 적용 승인으로 해석하지 않는다.
2. **기어 나이트 무한모드 QA**: 우선 사이클 2~4의 패턴 구성·난이도 상승·생존 가능성을 실제 플레이로 검증한다. 실패 원인과 재현 조건을 기록하고, 수정 후 재검증한다.
3. **Void 실플레이 QA**: 어려움 난이도, 불가능 난이도 4단계 및 최종 폭주, 무한모드 2사이클 이상을 검증한다. 이미 수정된 궤도 탄막 코어 이동 버그는 회귀 여부만 확인하고, 탄막 회전 속도와 혼동하지 않는다.
4. **기존 QA 마무리**: 모바일 HUD, 탭 전환 시 일시정지, 조작·충돌 판정 및 기존 보스 회귀 테스트를 진행한다. 실기기가 필요한 항목은 미검증으로 남기고 사용자 실기기 확인을 요청한다.
5. **검증 기록**: 실제 플레이 횟수, 난이도·사이클, 관찰 결과, 발견한 버그, 수정 커밋, 재검증 결과를 `docs/DEVELOPMENT_ROADMAP.md`에 반영한다. 플레이하지 않은 항목은 완료 처리하지 않는다.
6. **승인 확인 방식**: 승인 여부는 계획서의 최종 승인란과 사용자의 명시적 메시지로 확인한다. 정기 확인이 설정되어 있더라도 확인을 위해 개발·QA를 중단하거나 승인된 것으로 추정하지 않는다.

### 현재 우선순위

- P1: 기어 나이트 무한모드 사이클 2~4 실플레이 QA
- P2: Void 어려움·불가능·무한모드 실플레이 QA
- P3: 모바일 HUD·탭 전환 일시정지·기존 보스 회귀 QA
- 별도 차단 항목: Void DB 마이그레이션은 사용자 최종 승인 대기

> 이 지시는 DB 마이그레이션의 승인 상태나 승인란을 변경하지 않는다.

---

## 1. 현재 DB 구조 (실제 확인)

확인 방법: Supabase 대시보드 → Table Editor → `clock_tower_records` → **Definition** (2026-12-11 08:27 KST 조회), 같은 테이블 Data 화면(08:27 KST 당시 **134 records**), Data API 읽기 조회(2026-12-11 10:03 KST **139건**). 아래 표의 139건이 최신 값이다.

```sql
create table public.clock_tower_records (
  id uuid not null default gen_random_uuid (),
  result text not null,
  maze_seconds integer not null default 0,
  hp_left integer not null default 0,
  created_at timestamp with time zone not null default now(),
  boss_id text not null default 'chrono'::text,
  constraint clock_tower_records_pkey primary key (id),
  constraint clock_tower_records_boss_id_check check (
    (boss_id = any (array['chrono'::text, 'gearknight'::text]))
  ),
  constraint clock_tower_records_result_check check (
    (result = any (array['victory'::text, 'defeat'::text]))
  )
) TABLESPACE pg_default;
```

| 항목 | 확인된 내용 |
| --- | --- |
| 컬럼 | `id` uuid PK / `result` text NN / `maze_seconds` int NN 기본 0 / `hp_left` int NN 기본 0 / `created_at` timestamptz NN 기본 `now()` / `boss_id` text NN 기본 `'chrono'` |
| 제약 이름(실제) | `clock_tower_records_pkey`, **`clock_tower_records_boss_id_check`**, `clock_tower_records_result_check` |
| 인덱스 | PK(`id`) 외 없음 |
| RLS | 활성. 정책 2개 — ① `Anyone can read records`(SELECT, anon·authenticated, `USING (true)`) ② `Anyone can insert records`(INSERT, anon·authenticated, `WITH CHECK (result IN ('victory','defeat'))`) |
| 권한 | `anon`, `authenticated` 에 SELECT·INSERT 부여 |
| 행 수 | **139건** (2026-12-11 최신 확인) |
| 분포 | chrono 78 / gearknight 61 — 두 값 외 0건, NULL 0건 |
| 생성 시각 | 2026-12-09 10:54:50.981484 UTC ~ 2026-12-11 00:36:36.627765 UTC |
| 값 범위 | `maze_seconds` 12 ~ 14,587(벽시계 측정 시절 비정상 기록) / `hp_left` 0,1,2,4,5 |
| 저장소 마이그레이션 파일 | `supabase/migrations/2026...create_clock_tower_records.sql`, `...add_boss_id_to_records.sql` — 실제 정의와 일치 |

> 이번 작업 중 DB에 실행한 것은 **읽기(SELECT)뿐**입니다. 스키마·데이터 변경 0건.

## 2. 변경할 테이블과 컬럼/제약조건

| 대상 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 테이블 `public.clock_tower_records` | — | 유지(테이블 자체 변경 없음) |
| 컬럼 | 변경 없음 (새 컬럼 없음) | 변경 없음 |
| 제약 `clock_tower_records_boss_id_check` | `check (boss_id in ('chrono','gearknight'))` | `check (boss_id in ('chrono','gearknight','void'))` |
| 그 외 제약·인덱스·RLS·권한 | — | 변경 없음 |

- 방식: 기존 CHECK를 **DROP 후 같은 이름으로 재생성**(PostgreSQL은 CHECK 조건만 바꾸는 `ALTER CONSTRAINT` 미지원).
- `mode`·`survival_seconds` 등 컬럼 추가는 **이번에 포함하지 않습니다.** 무한모드 기록은 로컬 `bestRecords`가 담당하고, 서버 기록 확장은 로그인(N3) 설계와 함께 별도 계획서로 다룹니다.

## 3. 기존 데이터에 미치는 영향

| 영향 | 판정 | 근거 |
| --- | --- | --- |
| 기존 행 무효화 | **없음(0건)** | 새 조건은 기존 조건의 상위 집합. 기존 139행은 모두 `chrono`·`gearknight`이므로 통과 |
| 데이터 변경·삭제 | **없음** | DDL만 수행, DML 없음 |
| 잠금·중단 | **거의 없음** | 현재 139행 CHECK 검증 + 짧은 `ACCESS EXCLUSIVE`. `lock_timeout`을 5초로 두어 대기 시 실패하게 함 |
| 앱 동작 | **개선** | 승인 후 Void 기록이 DB에 저장되고 타이틀 기록 목록에 표시. 승인 전에는 void INSERT가 `23514`로 거부되므로 앱이 DB 저장을 시도하지 않고 로컬 저장 |
| RLS 보안 | **변경 없음** | 정책은 `result`만 검사. B-08(익명 임의 insert) 문제는 이번 변경으로 악화·개선되지 않음 — N3에서 다룸 |
| 백업 테이블 | **신규 2개** | `public` 스키마에 만들되 RLS on + 정책 0개 + anon/authenticated 권한 회수로 API에서 읽을 수 없게 함(4-3) |

## 4. 백업 방법과 백업 확인 방법

### 4-1. 확인된 사실: 현재 플랜에는 자동 백업이 없다

- Supabase 대시보드 → Database → Backups에 **"Free Plan does not include project backups."** 표시(2026-12-11 조회).
- 따라서 **수동 백업 2중화**로 진행하고, Pro 플랜 백업/PITR에 의존하지 않는다.

### 4-2. 백업 절차 (승인 후, 마이그레이션 직전)

**B-1. 데이터 스냅숏 테이블(주 백업)**

CTAS(`CREATE TABLE ... AS SELECT`)는 **행 데이터와 컬럼만** 복사한다. PK·CHECK·기본값·RLS·권한은 복제되지 않으므로 **"데이터 스냅숏"**이며, 구조 복구용 백업이 아니다(구조는 이 문서 1장과 저장소 마이그레이션 파일이 기준이다).

```sql
-- 1) 스냅숏 (이후 절대 수정하지 않는다 — 불변 스냅숏)
create table public.clock_tower_records_backup_20261211 as
select * from public.clock_tower_records;

-- 2) API 노출 차단: RLS 켜기 + 정책 0개 + 익명/인증 권한 회수
alter table public.clock_tower_records_backup_20261211 enable row level security;
revoke all on public.clock_tower_records_backup_20261211 from anon, authenticated;

-- 3) 보안 설정이 실제로 적용됐는지 확인(이미 존재하던 테이블이어도 강제)
alter table public.clock_tower_records_backup_20261211 enable row level security;
revoke all on public.clock_tower_records_backup_20261211 from anon, authenticated;
revoke all on public.clock_tower_records_backup_20261211 from public;
do $$
declare
  policy_count int;
  priv text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.clock_tower_records_backup_20261211'::regclass) then
    raise exception '중단: 백업 테이블 RLS가 꺼져 있습니다.';
  end if;
  select count(*) into policy_count from pg_policies
  where schemaname = 'public' and tablename = 'clock_tower_records_backup_20261211';
  if policy_count <> 0 then
    raise exception '중단: 백업 테이블에 정책이 %개 남아 있습니다.', policy_count;
  end if;
  foreach priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
    if has_table_privilege('anon', 'public.clock_tower_records_backup_20261211', priv)
       or has_table_privilege('authenticated', 'public.clock_tower_records_backup_20261211', priv) then
      raise exception '중단: 백업 테이블에 % 권한이 남아 있습니다.', priv;
    end if;
  end loop;
end $$;

-- 4) 건수·지문 확인 (아래 값이 같아야 한다)
select
  (select count(*) from public.clock_tower_records) as live_rows,
  (select count(*) from public.clock_tower_records_backup_20261211) as backup_rows;

select md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                      hp_left || '|' || created_at::text || '|' || boss_id,
                      ',' order by created_at, id)) as live_md5
from public.clock_tower_records;

select md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' ||
                      hp_left || '|' || created_at::text || '|' || boss_id,
                      ',' order by created_at, id)) as backup_md5
from public.clock_tower_records_backup_20261211;
```

**B-2. DB 밖 파일 백업(보조 백업)**

```sql
select * from public.clock_tower_records order by created_at;
```
- SQL Editor 결과 또는 Data API(SELECT)로 JSON을 내려받아 `downloads/db-backup/`에 저장한다. **2026-12-11 10:03 KST에 Data API로 139행을 내려받아 `downloads/db-backup/clock_tower_records_20261211T1003.json`으로 저장했고, 다시 읽어 139행·`boss_id` NULL 0건을 확인했다.** 같은 행으로 지문을 재계산해 DB 값과 일치하는 것도 확인했다(4-4).
- 보관 위치: **`downloads/db-backup/clock_tower_records_20261211T1003.json`**(139행). 08:48에 받아 둔 `clock_tower_records_20261211.json`은 134행 시점의 이전 사본이라 지우지 않고 그대로 둔다. 파일 사본은 공개 저장소에 커밋하지 않는다.
- 파일 사본은 공개 저장소에 커밋하지 않는다.

**B-3. 백업 확인 기준 (모두 통과해야 5장으로 진행)**

| 확인 | 통과 기준 |
| --- | --- |
| 건수 | `live_rows` = `backup_rows` = **139** (2026-12-11 실제 백업 결과) |
| 지문 | `live_md5` = `backup_md5` (값을 캡처해 작업 기록에 남긴다) |
| 시간 범위 | 최소 `2026-12-09 10:54:50+00`, 최대 `2026-12-11 00:36:36+00` |
| 보스 분포 | chrono 78 / gearknight 61 (합 139) |
| 접근 차단 | `anon` 롤로 `select * from clock_tower_records_backup_20261211` 이 **0행 또는 권한 오류** |
| 파일 사본 | JSON 파일로 저장 후 다시 읽었을 때 139행, `boss_id` NULL 0 — **2026-12-11 10:03 KST 통과** |



### 4-4. 2026-12-11 실제 백업 실행 기록

- 원본 테이블 행 수: **139** (chrono 78 / gearknight 61 / void 0 / NULL 0)
- 스냅숏 테이블: `public.clock_tower_records_backup_20261211` 생성 완료
- 원본 MD5 = 백업 MD5: `b97f882ea4162e7dfc9a6c9b1e26c360`
- 백업 테이블 RLS 활성화, 정책 0개, anon/authenticated 권한 차단 확인
- DB 외부 JSON 파일: **완료** — 2026-12-11 10:03 KST에 Data API로 139행을 내려받아 `downloads/db-backup/clock_tower_records_20261211T1003.json`으로 저장하고, 다시 읽어 139행·`boss_id` NULL 0건을 확인했다. 내려받은 행으로 지문을 재계산한 값이 원본·백업 지문 `b97f882ea4162e7dfc9a6c9b1e26c360`과 일치해 이중 백업이 성립한다. (같은 항목을 10:00 KST 커밋에서 네트워크 DNS 실패로 미완료라고 적었으나, 이번 실행에서 저장·재읽기에 성공해 완료로 정정한다.)

### 4-5. 앱 쪽 안전장치(승인 전·실패 시에도 게임이 깨지지 않게)

- 승인 전까지 앱은 **Void 런의 DB 저장을 호출하지 않는다**(코드 상수 `VOID_DB_ENABLED = false`).
- 승인 후 제약 때문에 INSERT가 실패하더라도 `saveRecord` 오류를 잡아 **로컬 `bestRecords`만 저장**하고 화면에는 오류를 띄우지 않는다.
- 즉 DB 변경이 실패하거나 늦어져도 Void 플레이는 정상 동작하고 기록은 기기에 남는다.

## 5. 마이그레이션 SQL (실행 전 상태)

> 실행 위치: Supabase 대시보드 → SQL Editor(postgres 롤).
> 실행 전 상태 = 1장 정의(제약이 `'chrono','gearknight'`만 허용), Void 행 0건, 4-2 백업 완료.

```sql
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
```

- 테이블·컬럼·데이터·RLS·권한·워크플로 파일은 건드리지 않는다.
- `NOT VALID`를 쓰지 않는 이유: 현재 기존 139행이 모두 새 조건을 만족(3장)하고 검증 비용이 무시할 수준. 행이 수십만 건으로 늘면 `NOT VALID` + `VALIDATE CONSTRAINT` 2단계로 바꾼다.

## 5-1. 리허설 실행 결과 (요약)

> 이 절은 요약이고, 가장 최근에 직접 실행해 캡처한 상세 기록은 **5-1-1**에 있다.

운영 DB에서 사용자의 별도 리허설 허가를 받은 뒤 실제 migration SQL을 실행하되 마지막 `commit;`을 `rollback;`으로 바꿔 실행했다.

1. **DB 내부 백업 확인** — `clock_tower_records_backup_20261211`에 139행을 생성했다. 원본·백업 지문은 모두 `b97f882ea4162e7dfc9a6c9b1e26c360`으로 일치한다. 백업 RLS 활성화, 정책 0개, `anon`·`authenticated`의 SELECT/INSERT/UPDATE/DELETE 권한 없음 확인.
2. **마이그레이션 리허설** — 5장 SQL을 기준으로 마지막 `commit;`을 `rollback;`으로 바꿔 실행했다. 실행 결과 오류 없이 완료됐다.
   - Supabase 대시보드 상단에 예정된 점검 안내가 있다(2026-12-11 조회: **12월 15일 23:15 ~ 12월 16일 00:15**, 시간대 미표기). 이 시간대에는 리허설·적용을 피한다.
   - 성공(오류 없이 `NOTICE`까지 출력)이면 구문·전제조건·사후 검증이 모두 동작한 것이다.
   - 실행 후 확인: 제약 정의가 여전히 `chrono, gearknight`만 허용, 행 수·지문이 실행 전과 동일, 제약 `convalidated = true`.
3. **사후 확인** — 원본 139행, 백업 139행, Void 0행, 기존 CHECK 정의 유지, 원본·백업 지문 일치, 백업 테이블 유지 확인.
4. **실제 적용** — 리허설 성공은 실제 적용 승인이 아니다. 최종 실행 승인란은 체크되지 않았으며, 5장 SQL의 `COMMIT`은 실행하지 않는다.

### 5-1-1. 2026-12-11 10:02 KST 재실행·검증 기록(개발·QA 담당 피클)

Supabase 대시보드 SQL Editor(postgres 롤)에서 5장 SQL을 그대로 두고 마지막 `commit;`만 `rollback;`으로 바꿔 다시 실행하고, 트랜잭션 내부 상태까지 캡처해 확인했다. 실행 전 SQL의 마지막 줄이 `rollback;`인지 스크립트와 에디터 내용에서 **두 번** 확인했다(스크립트에 남은 `commit`은 `on commit drop`과 주석뿐).

| 단계 | 확인값 |
| --- | --- |
| 사전(실행 직전) | 139행(chrono 78 / gearknight 61) · Void 0행 · 지문 `b97f882ea4162e7dfc9a6c9b1e26c360` · 제약 `CHECK ((boss_id = ANY (ARRAY['chrono'::text, 'gearknight'::text])))` · `convalidated = true` · 백업 테이블 139행·동일 지문·RLS on·정책 0개·`anon`/`authenticated` 4개 권한 모두 0 |
| 트랜잭션 내부(rollback 직전) | 제약이 `CHECK ((boss_id = ANY (ARRAY['chrono'::text, 'gearknight'::text, 'void'::text])))`로 교체됨 · `convalidated = true` · 139행(rows_before 139와 동일) · Void 0행 · 지문 불변 `b97f882...` |
| 사후(커밋된 상태) | 139행 · Void 0행 · 지문 `b97f882...` 동일 · 제약이 다시 `chrono`/`gearknight`만 허용 · `convalidated = true` · `result` CHECK 불변 · 예상 밖 `boss_id` 0건 · 백업 테이블 139행 유지 → **스키마·제약·데이터 변경 0건** |

- 트랜잭션 안에서 ⓪ 잠금 → ①~④ 전제조건 DO 블록 → ⑤ 제약 교체 → ⑥ 사후 검증 DO 블록이 모두 예외 없이 통과한 다음, 확인용 `select` 결과를 남기고 `rollback;`으로 끝났다.
- 에디터가 "destructive operation / RLS 없는 테이블 생성" 경고를 띄웠다. 지적 대상은 트랜잭션 안에서만 쓰이고 `on commit drop`으로 사라지는 임시 테이블 `_void_migration_ctx`라서 "Run without RLS"로 진행했다(실제 테이블이 아니고 남지 않는다).
- DB 밖 파일 백업(B-2)도 같은 시각에 끝냈다: Data API로 139행을 받아 `downloads/db-backup/clock_tower_records_20261211T1003.json`으로 저장하고 다시 읽어 139행·NULL 0건을 확인했으며, 그 행으로 재계산한 지문이 DB 값과 일치했다.
- 증거 스크린숏(사후 상태 쿼리 결과): `browser/supabase-post-rehearsal-state-2026-12-11-100249.png`.
- **GPT 검수(2026-12-11, 스레드 `chatgpt.com/c/6b1b465d-e078-83ee-b9d2-235ca03af2f6`)**: **리허설 통과 확정**. 핵심 근거는 트랜잭션 내부 제약 교체·`convalidated=true`·`ROLLBACK` 복구·139행 지문 불변·내부/외부 백업 모두 일치. 단 "실제 DB 변경 승인이나 COMMIT 승인은 아니며, 최종 실행 승인 미체크와 `VOID_DB_ENABLED=false`를 유지해야 한다"고 명시. 권고 반영: ① 6-1에 되돌린 CHECK 정의 정확 일치 검사 추가 ② 7-1의 잘못된 값(`mirror`) 거부 시험을 `check_violation`을 잡는 DO 블록으로 바꾸고 시험 후 Void 0건 재확인 ③ 7-2에 실기기 항목 추가 ④ 1·5-1/5-1-1·7-3 문구 역할 구분.

> 리허설로 확인되는 것: SQL 구문, 전제조건 검사, 제약 교체, 사후 검증. 확인되지 않는 것: 롤백 6-1의 실제 삭제 동작(Void 행이 있는 환경에서 별도 확인 필요).

---

## 6. 실패 시 롤백 방법

**원칙**
1. 139행 스냅숏 테이블(`clock_tower_records_backup_20261211`)은 **불변 스냅숏**으로 유지한다. Void 행을 여기에 섞지 않는다.
2. 롤백도 **한 트랜잭션**이며, 원본 테이블을 먼저 잠가 복사와 삭제 사이에 다른 클라이언트의 Void INSERT가 끼어들지 못하게 한다.
3. "건수·지문이 같을 때만 삭제"를 **주석이 아니라 SQL(DO 블록)로 강제**한다. 불일치하면 `RAISE EXCEPTION`으로 트랜잭션 전체가 롤백된다.

### 6-1. 제약 롤백 (Void 행이 이미 생긴 경우)

```sql
begin;
set local lock_timeout = '5s';

-- ① 원본 테이블 배타적 잠금: 복사·검증·삭제·제약 교체 동안 다른 INSERT를 막는다.
--    잠금을 5초 안에 얻지 못하면 이 트랜잭션은 실패하고 아무것도 바뀌지 않는다.
lock table public.clock_tower_records in access exclusive mode;

-- ② Void 전용 보관 테이블(처음 한 번만 생성). 백업 스냅숏과 분리한다.
create table if not exists public.clock_tower_records_void_archive_20261211
  (like public.clock_tower_records including defaults);
alter table public.clock_tower_records_void_archive_20261211 enable row level security;
revoke all on public.clock_tower_records_void_archive_20261211 from anon, authenticated;
-- 이미 존재하던 테이블이면 위 명령이 정책·권한을 되돌리지 않으므로 실제 상태를 검사한다.
revoke all on public.clock_tower_records_void_archive_20261211 from public;
do $$
declare
  policy_count int;
  priv text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.clock_tower_records_void_archive_20261211'::regclass) then
    raise exception '중단: 보관 테이블 RLS가 꺼져 있습니다.';
  end if;
  select count(*) into policy_count from pg_policies
  where schemaname = 'public' and tablename = 'clock_tower_records_void_archive_20261211';
  if policy_count <> 0 then
    raise exception '중단: 보관 테이블에 정책이 %개 남아 있습니다.', policy_count;
  end if;
  foreach priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
    if has_table_privilege('anon', 'public.clock_tower_records_void_archive_20261211', priv)
       or has_table_privilege('authenticated', 'public.clock_tower_records_void_archive_20261211', priv) then
      raise exception '중단: 보관 테이블에 % 권한이 남아 있습니다.', priv;
    end if;
  end loop;
end $$;

-- ③ Void 행 복사
insert into public.clock_tower_records_void_archive_20261211
select v.* from public.clock_tower_records v
where v.boss_id = 'void'
  and not exists (
    select 1 from public.clock_tower_records_void_archive_20261211 a where a.id = v.id
  );

-- ④ 복사 검증(원본 Void 행 ID별 데이터 대조). 불일치하면 예외로 중단 → ⑤는 실행되지 않는다.
do $$
declare
  live_void int;
  unmatched int;
begin
  -- 원본 Void 행 각각에 같은 ID·같은 데이터가 보관됐는지 확인한다.
  -- 보관 테이블에 이전 롤백의 잔여 행이 있어도 이번 검증을 방해하지 않는다.
  select count(*) into live_void from public.clock_tower_records where boss_id = 'void';

  select count(*) into unmatched
  from public.clock_tower_records v
  where v.boss_id = 'void'
    and not exists (
      select 1
      from public.clock_tower_records_void_archive_20261211 a
      where a.id = v.id
        and a.result = v.result
        and a.maze_seconds = v.maze_seconds
        and a.hp_left = v.hp_left
        and a.created_at = v.created_at
        and a.boss_id = v.boss_id
    );
  if unmatched > 0 then
    raise exception '중단: 보관되지 않은 Void 행 %건(원본 %)', unmatched, live_void;
  end if;

  raise notice '보관 확인 완료: 원본 Void %건 전부 보관됨', live_void;
end $$;

-- ⑤ 검증을 통과한 경우에만 삭제 + 제약 복구
delete from public.clock_tower_records where boss_id = 'void';

alter table public.clock_tower_records
  drop constraint clock_tower_records_boss_id_check;

alter table public.clock_tower_records
  add constraint clock_tower_records_boss_id_check
  check (boss_id in ('chrono', 'gearknight'));

-- ⑥ 되돌린 제약이 검증 완료 상태이고 정의가 정확히 원래대로인지 확인
do $$
declare
  def text;
  normalized text;
begin
  select pg_get_constraintdef(oid),
         lower(regexp_replace(pg_get_constraintdef(oid), '[[:space:]]', '', 'g'))
    into def, normalized
  from pg_constraint
  where conrelid = 'public.clock_tower_records'::regclass
    and conname = 'clock_tower_records_boss_id_check';
  if def is null then
    raise exception '실패: 되돌린 제약이 없습니다.';
  end if;
  if not (select convalidated from pg_constraint
          where conrelid = 'public.clock_tower_records'::regclass
            and conname = 'clock_tower_records_boss_id_check') then
    raise exception '실패: 되돌린 제약이 NOT VALID 상태입니다.';
  end if;
  if normalized is distinct from 'check((boss_id=any(array[''chrono''::text,''gearknight''::text])))' then
    raise exception '실패: 되돌린 제약 정의가 원래와 다릅니다(실제 %)', def;
  end if;
  raise notice '롤백 완료: 제약이 원래 정의로 복구됨 / %', def;
end $$;

commit;
```

- ①②③④⑤⑥이 모두 같은 트랜잭션이라, 어느 단계에서 실패해도 원본·보관·제약이 실행 전 상태로 돌아간다.
- `like ... including defaults`로 보관 테이블을 만들면 원본 컬럼 구조가 바뀌어도 따라간다(PK·CHECK는 복제하지 않으므로 좁은 제약과 충돌하지 않는다).

### 6-2. 데이터 복구가 필요할 때

- 기존 139행은 DDL로 변하지 않으므로(3장) 통상 6-1의 제약 복구만으로 충분하다.
- 원본 테이블이 손상된 경우: 스냅숏에서 **non-void 행만** 되돌린다(좁은 제약과 충돌하지 않게).

```sql
insert into public.clock_tower_records
select b.* from public.clock_tower_records_backup_20261211 b
where b.boss_id <> 'void'
  and not exists (select 1 from public.clock_tower_records l where l.id = b.id);
```

- Void 행 복구는 **제약을 다시 넓힌 뒤**(승인 후 재적용) 보관 테이블에서 되돌린다.

```sql
insert into public.clock_tower_records
select a.* from public.clock_tower_records_void_archive_20261211 a
where not exists (select 1 from public.clock_tower_records l where l.id = a.id);
```

- 최악의 경우 파일 사본(`downloads/db-backup/...json`)을 사용한다.
- 롤백 후 앱은 자동으로 승인 전 동작(Void 기록 로컬 저장)으로 돌아간다. 코드 수정 불필요.

## 7. 적용 후 검증 방법

### 7-1. DB 검증 (데이터를 남기지 않는 트랜잭션)

```sql
-- ① 제약 정의
select pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.clock_tower_records'::regclass
  and conname = 'clock_tower_records_boss_id_check';
-- 기대: CHECK ((boss_id = ANY (ARRAY['chrono'::text, 'gearknight'::text, 'void'::text])))

-- ② 기존 행 보존
select count(*) from public.clock_tower_records;   -- 기대: 마이그레이션 직전 값과 동일(현재 기준 139)
select boss_id, count(*) from public.clock_tower_records group by 1 order by 1;

-- ③ void 삽입 성공 확인 후 흔적 제거
begin;
insert into public.clock_tower_records (result, boss_id, maze_seconds, hp_left)
values ('defeat', 'void', 1, 0);
select boss_id, count(*) from public.clock_tower_records where boss_id = 'void';  -- 기대: 1
rollback;

-- ④ 잘못된 값은 여전히 거부(23514 기대) — 예상된 실패를 검증 결과로 처리
--    (별도 문장으로 그냥 실행하면 에러로 끝나므로, DO 블록 안에서 check_violation 만 잡는다)
do $$
begin
  begin
    insert into public.clock_tower_records (result, boss_id, maze_seconds, hp_left)
    values ('defeat', 'mirror', 1, 0);
  exception when check_violation then
    raise notice '정상: boss_id=mirror 는 SQLSTATE 23514 로 거부됨';
    return;
  end;
  raise exception '실패: boss_id=mirror 가 거부되지 않았습니다.';
end $$;

-- ⑤ 검증 뒤 테스트 INSERT 흔적이 남지 않았는지 확인(기대: void 0건, 총원 이전과 동일)
select count(*) filter (where boss_id = 'void') as void_rows_after_tests,
       count(*) as total_rows
from public.clock_tower_records;
```

### 7-2. 앱 검증 (라이브 `https://surerjw.github.io/BBS/`)

| 단계 | 확인 |
| --- | --- |
| 1 | `VOID_DB_ENABLED`를 `true`로 바꾼 커밋이 배포됨(GitHub Actions success) |
| 2 | 타이틀 → 보스 선택 → Void → 보통 한 판 → 결과 화면 |
| 3 | 타이틀 "최근 전투 기록"에 `승리/패배 · 보이드 — 전투 N초 · 남은 하트 M` 행 생성 |
| 4 | Table Editor에서 `boss_id='void'` 행 1건 확인 |
| 5 | 기존 139건 값 불변(테스트 행 1건 추가 시 총 140건), chrono·gearknight 값 변화 없음 |
| 6 | 콘솔 오류 0건, Void 무한/불가능은 DB insert 0건(로컬 기록만) |
| 7 | **실기기(휴대폰)** 에서 같은 플레이: 조이스틱 조작·결과 화면·타이틀 기록 저장이 PC와 동일하게 동작 |

### 7-3. 되돌리기 쉬운 순서

1. **최종 실행 직전 사전 확인** — 최종 실행 승인 체크 확인 · 원본 행 수·분포·지문 재확인 · 백업 테이블과 외부 JSON(`downloads/db-backup/clock_tower_records_20261211T1003.json`) 보존 확인 · 원본과 백업의 건수·지문이 다르면 중단 · 실행할 SQL이 5장과 동일한지 확인
2. DB 마이그레이션(5장) 실행 → 7-1 검증 통과(제약 정의·`convalidated`·139건 보존·Void 시험 INSERT 후 0건·`mirror` 23514 거부)
3. 7-1 통과를 확인한 뒤 코드 `VOID_DB_ENABLED = true` 커밋·배포 → 7-2(PC·실기기 라이브 저장 검증)
4. 기존 기능 회귀 확인 — chrono·gearknight 기록 표시·저장 정상, Void 무한·불가능은 DB insert 0건
5. 문제 시 코드만 `false`로 되돌리면 즉시 승인 전 상태(DB는 그대로여도 앱은 정상)

---

## 8. 이번 변경에 포함하지 않는 것

- `mode`·`survival_seconds`·`cycle`·`stage` 컬럼(무한모드 서버 기록) — N3 로그인 설계와 함께
- `profiles` 테이블·`user_id` 컬럼 — 목표 3
- RLS 정책 강화(B-08) — 목표 3
- 기존 134행 정리, 14,587초 비정상 행 수정 — 사용자 "일단 괜찮고" 판단(2026-12-10) 유지

 
## 9. 사용자 업로드 CSV와 현재 DB 대조 검증 (2026-12-11)

### 9-1. 업로드 파일 자체 검사
- 파일: 사용자 업로드 `clock_tower_records_rows.csv`
- 파일 크기: 12,434 bytes
- CSV 행 수: 139, 헤더 제외
- 컬럼 6개: `id, result, maze_seconds, hp_left, created_at, boss_id` — 백업 테이블 컬럼과 정확히 대응
- NULL/빈 필드 0, 중복 ID 0, 중복 행 0, 날짜 파싱 오류 0
- 허용 값 검사: result는 victory/defeat만, boss_id는 chrono/gearknight만. hp_left는 0~5, maze_seconds는 음수 없음. victory의 HP=0 및 defeat의 HP>0도 0건.
- 원본 파일 MD5: `515b76abb6fe6df5301bb078ff676377`
- 행을 ID순으로 정렬하고 타임스탬프를 UTC 마이크로초 형식으로 정규화한 canonical MD5: `16595083dafdbd4408a11c40024a73d3`

### 9-2. 내부 백업 테이블과의 정확 일치
- Supabase `public.clock_tower_records_backup_20261211`을 read-only SELECT로 재조회했다.
- DB 백업 테이블 행 수 139, CSV 행 수 139.
- 동일 정규화 규칙으로 DB 백업에서 계산한 canonical MD5도 `16595083dafdbd4408a11c40024a73d3`로 CSV와 일치.
- 따라서 행 수뿐 아니라 ID·result·maze_seconds·hp_left·created_at·boss_id의 전체 레코드 내용이 동일함을 확인했다.
- 양쪽 분포도 동일: chrono 78, gearknight 61, void 0.

### 9-3. 현재 원본 테이블과 비교
- 현재 `public.clock_tower_records`: 146행. 내부 백업 스냅숏: 139행.
- Full outer join 대조 결과: 백업 행 중 원본에서 누락 0, 양쪽에 존재하지만 값이 변경된 행 0, 현재 원본에만 존재하는 행 7.
- 추가 7행은 2026-12-11 02:05~05:32 UTC에 생성된 chrono/gearknight 기록이며 모두 스냅숏 이후 추가된 데이터다. 현재 원본의 146행을 139행으로 되돌리거나 추가 7행을 백업에 합치지 않는다.
- 현재 원본 `boss_id` CHECK는 여전히 chrono/gearknight만 허용하고, 현재 Void 행은 0이다. `VOID_DB_ENABLED=false` 유지.
- 본 검증은 read-only 조회만 수행했다. INSERT/UPDATE/DELETE/DDL/COMMIT 및 RLS/권한 변경 없음.

### 9-4. 백업 상태 구분
- 계획서 4-4에 기록된 외부 JSON 백업 저장·재읽기 검증은 기존 Pickle 실행 기록으로 유지한다.
- 이번 사용자 업로드는 JSON이 아니라 CSV 행 내보내기 파일이다. 이 CSV를 내부 스냅숏과 독립적으로 대조해 정확 일치를 추가 확인한 것이다. CSV 검증을 JSON 파일 자체의 재읽기 검증으로 바꾸어 표현하지 않는다.
- 결론: 내부 DB 스냅숏 139행과 사용자 제공 CSV 139행은 내용까지 일치하며, 현재 원본의 스냅숏 이후 추가된 7행도 보존되어 있다. 실제 DB 마이그레이션/COMMIT 최종 승인은 여전히 별도 사용자 승인 대기다.

 
### 9-5. 백업 접근 통제 및 기능 플래그 재확인
- `public.clock_tower_records_backup_20261211`: RLS 활성화, 정책 0개, `anon` SELECT false, `authenticated` SELECT false. 내부 백업 테이블의 기본 거부 상태를 read-only SQL로 재확인했다.
- `src/lib/records.ts` 현재 GitHub 파일에서 `VOID_DB_ENABLED = false` 확인.
- 현재 원본 `boss_id` CHECK는 `chrono/gearknight`만 허용. Void 행 0건.
- 위 항목은 조회 및 소스 확인만 수행했다. 권한·정책·제약·기능 플래그는 변경하지 않았다.


## 10. 2026-12-11 최종 적용안 — 백업 이후 추가 7행 보존

### 10-1. 사전 확인 결과와 기존 5장 SQL의 변경 사유
- 실제 운영 DB 재조회 결과: 원본 146행, 스냅숏 139행, Void 0행.
- 스냅숏 139행 중 운영 테이블에서 누락된 행 0, 동일 ID의 필드 변경 0, 운영 테이블에만 존재하는 추가 행 7.
- 운영 테이블 지문: `2f9f8993e943b4f237e3d16ccf8815ca`; 백업 지문: `b97f882ea4162e7dfc9a6c9b1e26c360`.
- 기존 5장 SQL은 원본과 백업의 행 수·전체 지문이 같아야 한다고 요구하므로, 백업 이후 추가된 7행을 안전하게 보존하는 현재 상태에서는 의도적으로 중단된다.
- 수정 원칙: 백업 스냅숏 139행이 운영 테이블에 ID와 모든 필드 값까지 정확히 존재하는지만 검증한다. 운영 테이블에만 있는 7행은 삭제·수정·백업 테이블로 이동하지 않는다. 잠금 후 기준 행 수 146을 기록하고, DDL 전후 총 행 수가 동일한지 검증한다.

### 10-2. 최종 마이그레이션 SQL (운영 적용 승인 반영)
아래 SQL은 기존 5장 SQL을 대체한다. 실행 전제조건을 만족하지 않으면 예외로 중단한다. 운영 테이블을 트랜잭션 안에서 잠근 뒤 백업의 모든 행을 필드별로 대조하며, 백업에 없는 운영 추가 행은 그대로 둔다.

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

create temp table _void_migration_ctx (rows_before bigint) on commit drop;
insert into _void_migration_ctx
select count(*) from public.clock_tower_records;

do $$
declare
  live_rows bigint;
  backup_rows bigint;
  missing_rows bigint;
  changed_rows bigint;
  void_rows bigint;
  def text;
  normalized text;
  expected text;
  validated boolean;
  cols text[];
begin
  if to_regclass('public.clock_tower_records') is null then
    raise exception '중단: clock_tower_records 테이블이 없습니다.';
  end if;
  if to_regclass('public.clock_tower_records_backup_20261211') is null then
    raise exception '중단: 백업 테이블이 없습니다.';
  end if;

  select pg_get_constraintdef(oid), convalidated into def, validated
  from pg_constraint
  where conrelid = 'public.clock_tower_records'::regclass
    and conname = 'clock_tower_records_boss_id_check';
  if def is null or not validated then
    raise exception '중단: 기존 boss_id CHECK가 없거나 검증되지 않았습니다. 정의: %', def;
  end if;

  normalized := lower(regexp_replace(def, '[[:space:]]', '', 'g'));
  expected := 'check((boss_id=any(array[''chrono''::text,''gearknight''::text])))';
  if normalized is distinct from expected then
    raise exception '중단: 기존 제약 정의가 예상과 다릅니다. 실제: %', def;
  end if;

  select array_agg(a.attname order by a.attname) into cols
  from pg_constraint c
  cross join lateral unnest(c.conkey) as k(attnum)
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
  where c.conrelid = 'public.clock_tower_records'::regclass
    and c.conname = 'clock_tower_records_boss_id_check';
  if cols is distinct from array['boss_id']::text[] then
    raise exception '중단: 기존 제약이 boss_id 단일 컬럼에 적용되지 않았습니다: %', cols;
  end if;

  select count(*) into void_rows
  from public.clock_tower_records where boss_id = 'void';
  if void_rows <> 0 then
    raise exception '중단: 이미 Void 기록이 %건 있습니다.', void_rows;
  end if;

  select count(*) into live_rows from public.clock_tower_records;
  select count(*) into backup_rows from public.clock_tower_records_backup_20261211;
  if backup_rows <> 139 then
    raise exception '중단: 백업 행 수가 확인된 스냅숏 139와 다릅니다: %', backup_rows;
  end if;
  if live_rows < backup_rows then
    raise exception '중단: 운영 행 수가 백업보다 작습니다(live %, backup %).', live_rows, backup_rows;
  end if;

  select count(*) into missing_rows
  from public.clock_tower_records_backup_20261211 b
  where not exists (
    select 1 from public.clock_tower_records l
    where l.id = b.id
  );
  if missing_rows <> 0 then
    raise exception '중단: 백업 행 중 운영 테이블에 없는 ID가 %건 있습니다.', missing_rows;
  end if;

  select count(*) into changed_rows
  from public.clock_tower_records_backup_20261211 b
  join public.clock_tower_records l using (id)
  where (b.result, b.maze_seconds, b.hp_left, b.created_at, b.boss_id)
    is distinct from
        (l.result, l.maze_seconds, l.hp_left, l.created_at, l.boss_id);
  if changed_rows <> 0 then
    raise exception '중단: 백업과 값이 다른 기존 행이 %건 있습니다.', changed_rows;
  end if;

  raise notice '전제조건 통과: live %, backup %, live-only %, Void %',
    live_rows, backup_rows, live_rows - backup_rows, void_rows;
end $$;

alter table public.clock_tower_records
  drop constraint clock_tower_records_boss_id_check;

alter table public.clock_tower_records
  add constraint clock_tower_records_boss_id_check
  check (boss_id in ('chrono', 'gearknight', 'void'));

do $$
declare
  def text;
  normalized text;
  expected text;
  validated boolean;
  rows_before bigint;
  rows_after bigint;
  cols text[];
begin
  select pg_get_constraintdef(oid), convalidated into def, validated
  from pg_constraint
  where conrelid = 'public.clock_tower_records'::regclass
    and conname = 'clock_tower_records_boss_id_check';
  if def is null or not validated then
    raise exception '실패: 새 제약이 없거나 검증되지 않았습니다. 정의: %', def;
  end if;
  normalized := lower(regexp_replace(def, '[[:space:]]', '', 'g'));
  expected := 'check((boss_id=any(array[''chrono''::text,''gearknight''::text,''void''::text])))';
  if normalized is distinct from expected then
    raise exception '실패: 새 제약 정의가 예상과 다릅니다: %', def;
  end if;

  select array_agg(a.attname order by a.attname) into cols
  from pg_constraint c
  cross join lateral unnest(c.conkey) as k(attnum)
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
  where c.conrelid = 'public.clock_tower_records'::regclass
    and c.conname = 'clock_tower_records_boss_id_check';
  if cols is distinct from array['boss_id']::text[] then
    raise exception '실패: 새 제약이 boss_id 단일 컬럼에 적용되지 않았습니다: %', cols;
  end if;

  select c.rows_before into rows_before from _void_migration_ctx as c;
  select count(*) into rows_after from public.clock_tower_records;
  if rows_after is distinct from rows_before then
    raise exception '실패: 행 수 변경(live before %, after %).', rows_before, rows_after;
  end if;
  raise notice '적용 검증 통과: %, 전체 행 수 % 유지', def, rows_after;
end $$;

commit;
```

- 이 SQL의 적용 범위는 `clock_tower_records_boss_id_check` 제약 하나뿐이다.
- 기존 139행과 추가 7행 모두 삭제·수정하지 않는다. RLS, 권한, 정책, 테이블/컬럼, 앱 기능 플래그는 변경하지 않는다.
- 트랜잭션 안에서 오류가 발생하면 COMMIT하지 않고 전체 트랜잭션을 롤백한다. 실행 결과에서 사전 NOTICE 및 최종 NOTICE를 확인한다.
- Supabase 마이그레이션 도구를 사용해 DDL을 적용하고, 적용 직후 read-only 조회로 총 146행, Void 0행, 기존 7개 추가 행 보존, 새 CHECK의 `convalidated=true`를 확인한다.

### 10-3. DB 적용 후 데이터 무변경 검증
마이그레이션 성공 후 별도 read-only 쿼리로 아래를 확인한다.
- 총 행 수 146, `chrono=82`, `gearknight=64`, `void=0`.
- 백업 스냅숏 139행 전부가 원본에 동일 필드 값으로 존재.
- 운영 테이블의 백업 외 7행이 그대로 존재.
- 새 CHECK가 `chrono/gearknight/void`를 허용하고 `convalidated=true`.
- 테스트 INSERT는 아직 수행하지 않는다. 별도 승인·테스트 계획에 따라 트랜잭션 롤백 방식으로 수행한다.

### 10-4. 앱 기능 플래그는 별도 단계
- 이번 DB 마이그레이션 승인에는 `VOID_DB_ENABLED=true` 코드 변경·커밋·배포가 포함되지 않는다.
- DB 제약 변경 및 DB read-only 검증이 끝난 뒤 앱 코드 활성화와 라이브/실기기 저장 QA는 별도 단계로 진행한다.
- 현재 `VOID_DB_ENABLED=false`를 유지한다.


### 10-5. 실제 적용 결과 (2026-12-11)
- 사용자 승인 후 수정된 10-2 SQL을 Supabase migration `allow_void_boss_records_preserve_live_rows`로 적용했다. Supabase migration 기록 버전: `20261211054932`.
- 적용 직후 read-only 검증: 운영 146행, 백업 139행, chrono 82행, gearknight 64행, void 0행.
- 백업에 없는 운영 추가 7행 유지. 백업 행 누락 0, 기존 행 값 변경 0.
- CHECK 정의: `CHECK ((boss_id = ANY (ARRAY['chrono'::text, 'gearknight'::text, 'void'::text])))`; `convalidated=true`.
- 따라서 DB 스키마 변경은 완료됐으며 기존 기록은 그대로 보존됐다. Void 실제 기록 INSERT는 아직 수행하지 않았다.
- `src/lib/records.ts` 재조회 결과 `VOID_DB_ENABLED = false` 유지. 앱 코드·커밋·배포·RLS·권한·정책은 변경하지 않았다.


### 10-6. 앱 저장 기능 활성화 및 배포 결과 (2026-12-11)
- 사용자 후속 승인에 따라 `src/lib/records.ts`의 `VOID_DB_ENABLED`를 `true`로 전환했다. 커밋: `a985b113eee84e7ca993b3e350d5f4d83106c55b`.
- GitHub Actions 배포 실행 `48723975107` (run 368): Typecheck 성공, Build 성공, GitHub Pages Deploy 성공. 최종 workflow conclusion: `success`.
- VoidBattle의 기존 저장 조건을 유지한다. 일반/불가능 난이도에서 승리 또는 비연습 패배 시 기록을 저장한다. 연습 모드는 저장하지 않고, 무한모드는 기존 로컬 bestRecords 흐름을 유지한다.
- DB 제약과 앱 플래그 활성화는 완료했으나, 운영 DB에 인위적인 테스트 행을 INSERT하지 않았다. 실제 게임 결과에 따른 저장·조회 성공은 아직 실플레이로 확인하지 않았다.
- 후속 QA는 Pickle이 자연스러운 실제 게임 결과를 통해 검증하되, 테스트 행 생성·기존 행 수정/삭제·RLS/권한 변경은 별도 승인 없이 하지 않는다.
- 기존 DB 접근 정책은 변경하지 않았다. 현재 테이블은 RLS 활성화, INSERT 정책(anon/authenticated) 및 SELECT 정책이 존재함을 읽기 전용으로 확인했다. 이번 작업에서는 정책/권한을 수정하지 않았다.


## 10-7. 최신 현재 상태 요약 (2026-12-11)

- 10-2~10-5의 “승인 전/COMMIT 대기/플래그 false”는 마이그레이션 실행 이전의 역사적 기록이다. 실제 적용 결과는 10-5, 앱 활성화 결과는 10-6을 기준으로 한다.
- 현재 DB CHECK는 chrono/gearknight/void를 허용하며 검증 완료, 운영 146행 보존 확인.
- 현재 앱 플래그는 `VOID_DB_ENABLED=true`; 커밋 `a985b113eee84e7ca993b3e350d5f4d83106c55b`; GitHub Pages 배포 run `48723975107` 성공.
- 남은 작업은 Pickle의 실플레이 기반 자연 발생 기록 저장 QA(CMD-20261211-014)다. 임의 INSERT·기존 행 변경/삭제·RLS/권한/정책 변경은 별도 승인 없이 수행하지 않는다.


## 16. 보스 ID 확장형 CHECK 제약 전환 (2026-12-11)

### 목적
새 보스를 추가할 때마다 `boss_id` CHECK 제약을 다시 수정하는 일을 없앤다. 앱 코드는 `src/game/types.ts`의 `BossId` 유니온으로 실제 지원 보스 ID를 제한하고, DB는 ID 문자열의 공통 형식만 검사한다.

### DB 제약 변경
- 기존: `boss_id IN ('chrono', 'gearknight', 'void')`
- 변경: `boss_id ~ '^[a-z][a-z0-9_]{0,31}$'`
- 허용 형식: 소문자 영문자로 시작하고, 이후 소문자 영문자·숫자·밑줄을 사용하며 총 길이는 1~32자.
- 이 변경은 DB가 알파벳 형식에 맞는 ID를 받도록 할 뿐, 새 보스의 게임 구현·앱 등록을 자동 생성하지 않는다. 새 보스를 만들 때는 앱의 `BossId` 타입 및 관련 보스 선택·전투·기록 UI를 함께 추가해야 한다.
- DB 제약은 오타나 미등록 ID도 형식만 맞으면 허용한다. 공개 INSERT 정책의 권한/검증 구조는 이번 변경에서 손대지 않았으며, 별도 보안 작업으로 다룬다.

### 적용·검증 결과
- Supabase migration: `allow_future_boss_ids_by_format` 적용 성공.
- 기존 행은 UPDATE/DELETE/INSERT 없이 제약만 교체했다.
- 새 제약은 `convalidated=true`로 검증되어야 하며, RLS·정책·권한은 변경하지 않았다.
- 이전 섹션의 보스 ID CHECK가 세 값만 허용한다고 적힌 내용은 당시 상태를 기록한 역사적 설명이다. 현재 적용 상태는 본 16장을 기준으로 한다.

### 새 보스 추가 시 절차
1. `src/game/types.ts`의 `BossId`에 새 ID 추가.
2. 보스 구현, 화면/선택 메뉴, 기록 처리 및 QA를 추가.
3. DB CHECK 마이그레이션은 반복하지 않는다.
4. 새 ID가 정규식 형식에 맞는지 앱/DB 테스트로 확인한다.
