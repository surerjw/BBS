# CLOCK TOWER — DB 마이그레이션 계획서 (목표 3: 닉네임·익명 로그인·기록 연동)

- 작성일: 2026-12-11 (Asia/Seoul) · **개정 5판 (2026-12-12 운영 DB 기준선·백업·A단계 SQL 정합성 반영)**
- 작성: CLOCK TOWER 개발·QA 담당 피클
- 대상: Supabase 프로젝트 `mzuqlnajrxugutqdvnoi` (ap-northeast-1, Free 플랜)
- 목적: 목표 3(닉네임 설정 및 로그인 시스템)에 필요한 **`profiles` 테이블 신설**, **`clock_tower_records.user_id` 컬럼 추가**, **`clock_tower_best_records` / `clock_tower_best_sync_receipts` 테이블 신설**, **RLS 정책 재설계**를 승인 가능한 형태로 확정
- 근거: N3-01 GPT 확정 설계(2026-12-11, 스레드 “인증 연동 설계 확정” https://chatgpt.com/c/6b1b3cbe-38c0-83ee-a812-60164f018a50), `docs/DEVELOPMENT_ROADMAP.md` 4장(목표 3), 사용자 확정 사항 “DB 변경은 7종 자료 제출 후 최종 승인”(같은 문서 8장)
- **이 문서는 계획서입니다. 아래 승인 표시란에 체크가 되기 전까지 실제 DB는 어떤 것도 변경하지 않습니다.**
- **이 문서는 Void 보스 `boss_id` 확장 계획서(`docs/DB_MIGRATION_PLAN.md`, 승인 대기)와 별개의 문서입니다.** 두 문서의 SQL은 서로를 포함하지 않으며, 이 문서는 `clock_tower_records.boss_id` CHECK 제약을 건드리지 않습니다.

## 개정 2판에서 고친 것 (GPT 1차 검토 반영)

1판 판정은 **“수정 필요 — 그대로 승인하면 안 된다”**였고, 아래 P0 9건을 모두 반영했다.

| # | 1판의 문제 | 2판의 수정 |
| --- | --- | --- |
| P0-1 | A단계에서 기존 open INSERT를 유지하면, 새 소유자 정책이 OR로 결합되어 **타인 UUID로 INSERT**할 수 있음 | `records_insert_owner_guard`를 **`AS RESTRICTIVE`**로 추가(AND 결합). 통과 조건은 `(세션 없음 그리고 user_id IS NULL)` 또는 `user_id = auth.uid()` — 3판에서 세션 없는 NULL만 허용하도록 좁혔다. 정책 수 A=4 / B=3 |
| P0-2 | 최고 기록 행이 **없을 때** `SELECT FOR UPDATE`가 잠그지 못해 동시 업로드에서 더 나쁜 기록이 덮어쓸 수 있음 | `pg_advisory_xact_lock(hashtextextended(uid:boss:mode:difficulty:metric))`를 **조회·비교·저장 전체 앞**에 추가 |
| P0-3 | `SET search_path = public, pg_catalog`는 public 객체 이름 가로채기 위험 | **`SET search_path = ''`** + 모든 객체를 스키마까지 명시(`auth.uid()`, `public.*`, `pg_catalog.*`) |
| P0-4 | 최고 기록 행이 교체되면 이전 `sync_id`가 사라져 재전송을 식별하지 못하고, 다른 항목에서 같은 `sync_id`를 쓰면 UNIQUE 충돌 | **`clock_tower_best_sync_receipts`** 테이블(PK `user_id, sync_id`) 추가. “이미 받은 sync_id면 이전 결과 반환”을 실제로 보장 |
| P0-5 | 1판 문서의 비교식 요약이 실제 `isBetter()`와 달라 보였음 | 실제 코드(`src/lib/bestRecords.ts`)를 기준으로 **비교 순서 표**를 넣고 RPC를 한 줄씩 일치시킴. 코드에 없는 ‘승리 우선’ 규칙은 **넣지 않음** |
| P0-6 | 7-1 제약 테스트가 `gen_random_uuid()`를 써서 **FK에서 먼저 실패** → CHECK를 검증하지 못함 | 실제 `auth.users`에 존재하고 `profiles`가 없는 UUID를 골라 테스트. FK 실패를 성공으로 오인하지 않게 실패 시 `RAISE` |
| P0-7 | PostgREST 스키마 캐시 갱신 누락(새 RPC를 못 찾는 `PGRST202` 위험) | A단계 사후 검증 성공 후 **`NOTIFY pgrst, 'reload schema';`** 를 COMMIT 직전에 추가 |
| P0-8 | `REVOKE ... FROM anon, authenticated`에 **PUBLIC**이 빠짐 | 모든 직접 권한 회수에 `PUBLIC` 포함 |
| P0-9 | B단계가 캐시된 구버전 클라이언트의 INSERT 실패 처리를 확인하지 않음 | 기존 배포본의 `saveRecord()`가 전부 `.catch(() => {})`임을 **코드로 확인**해 기록(7-0). B단계 전 실기기 체크리스트 필수화 |

추가로 P1 일부를 반영했다: `profiles` 공개 범위를 VIEW로 제한(P1-1), RPC 입력값 검증(P1-2), sync 수신 기록 보존 기간 문서화(P1-3), 금칙어 함수 변경 절차(P1-4), B단계 실행 조건 강화(P1-5), MAU 모니터링(P1-6).

### 개정 3판에서 고친 것 (GPT 2차 검토 반영)

2판 판정은 **“추가 수정 필요 — 통과 보류”**였고, 아래 P0 4건과 P1 1건을 반영했다.

| # | 2판의 문제 | 3판의 수정 |
| --- | --- | --- |
| P0-A | RESTRICTIVE 보호 조건 `user_id IS NULL`이 **인증 사용자에게도** 열려, 로그인 사용자가 공개 레거시 행을 임의로 추가할 수 있음 | `((select auth.uid()) IS NULL AND user_id IS NULL) OR user_id = (select auth.uid())` 로 수정. 2-7 허용표에 “인증 사용자 + NULL = 거부” 행 추가 |
| P0-B | advisory lock이 기록 항목 기준이라, **같은 sync_id를 서로 다른 항목으로 동시에** 보내면 수신 기록 충돌 뒤에도 두 요청이 진행될 수 있음 | `(user_id, sync_id)` 전역 잠금 → 수신 기록 확인 → 기록 항목 잠금 순서로 변경(교착 방지 위해 순서 고정). 중복 분기의 반환값 설명도 “이전 응답 재현”이 아니라 “현재 최고 기록 행 반환”으로 정정 |
| P0-C | A단계 사전 검사 `'public.profiles'::regclass`가 객체가 없을 때 **변환 오류로 중단**되어 정상 최초 실행이 실패 | `pg_catalog.to_regclass('public.profiles') is null` 방식으로 교체(테이블·뷰 전부) |
| P0-D | 7-1 길이 테스트가 `UPDATE`를 쓰는데, 앞선 금칙어 INSERT가 실패해 대상 행이 없어 **0행 갱신 → CHECK 미검증** | 잘못된 길이를 `INSERT`로 시도하는 방식으로 교체하고 17자·공백·특수문자 테스트 추가 |
| P1 | A단계 롤백(6-1) 뒤 PostgREST 캐시가 옛 스키마를 들고 있을 수 있음 | 6-1 검증 성공 후 `notify pgrst, 'reload schema'` 추가 |

### 개정 4판에서 고친 것 (GPT 3차 검토 반영)

3판 판정은 **“P0 1건 남음”**이었다. 수신 기록이 있는 `sync_id`로 **다른 내용**(다른 보스·모드·난이도·metric)의 요청이 오면, 내용 일치를 확인하지 않고 조용히 건너뛰는 문제를 고쳤다.

| # | 3판의 문제 | 4판의 수정 |
| --- | --- | --- |
| P0-E | 같은 `sync_id`가 다른 요청 내용으로 재사용되면, 중복으로 판단해 **다른 기록 저장을 조용히 건너뜀** | 수신 기록의 `boss_id·mode·difficulty·metric`을 **원래 요청과 비교**한다. 같으면 기존처럼 현재 최고 기록을 반환하고, 다르면 `22023` 오류(`이미 다른 기록에 사용된 sync_id입니다.`)로 명시적으로 거부 |

---

## ✅ 승인 표시란 (승찬님 직접 확인용)

이번 변경은 **세 덩어리**로 나뉘며, 각각 따로 승인합니다. 1번만으로는 라이브 동작이 바뀌지 않습니다.

| # | 단계 | 내용 | DB 변경 | 상태 |
| --- | --- | --- | --- | --- |
| 1 | 대시보드 설정 | Supabase Auth에서 **익명 로그인(Anonymous sign-ins) 켜기** | 없음(프로젝트 설정) | ☑ 사용자 확인 완료(2026-12-12) |
| 2 | **A단계 마이그레이션** | `user_id`·`profiles`·`best_records`·`sync_receipts` 추가, 조회/저장 정책 교체, RESTRICTIVE 보호 정책. **기존 open INSERT는 유지**(구버전 브라우저 보호) | 있음 | ⬜ 리허설 후 실제 COMMIT 승인 대기 |
| 3 | **B단계 마이그레이션** | 새 클라이언트 배포·검증 후 **기존 open INSERT 정책 제거** | 있음 | ⬜ G2 별도 승인 대기 |

| 항목 | 상태 |
| --- | --- |
| 계획서 검토 | ⬜ 검토 전 / ⬜ 검토함 (**4판**) |
| 1) 익명 로그인 켜기 | **☑ 사용자 확인 완료** (사용자 진술 기준, 독립 조회 미확인) |
| 2) A단계 실행 | **⬜ 실제 COMMIT 승인 대기** (G1은 사전 준비·리허설 범위) |
| 3) B단계 실행 | **⬜ G2 별도 승인 대기** |
| 적용일 | ____년 __월 __일 |
| 적용자 | ________________ |

- [ ] **승인함 (작성자 확인 완료)** — 아래 7개 항목(현재 구조 / 변경 테이블·컬럼 / 기존 데이터 영향 / 백업 / 마이그레이션 SQL / 롤백 / 적용 후 검증)을 확인했다.
- [ ] **1) 대시보드에서 익명 로그인 켜기 허가** — `Authentication → Sign In / Providers → Anonymous sign-ins` 활성화. DB 테이블·데이터는 바뀌지 않지만, 이후 방문자마다 `auth.users`에 익명 사용자 행이 생긴다(무료 MAU 5만에 포함).
- [ ] **2) A단계 실행 승인** — 4장 백업과 5-0 사전 검증을 통과한 뒤 5-1 SQL을 `COMMIT`까지 실행해도 된다.
- [ ] **3) B단계 실행 승인** — 새 클라이언트 배포·검증(7-2) 후 5-2 SQL로 open INSERT 정책을 제거해도 된다.
- [ ] 보류 — 이유: ______________________________

> 승인 전까지 앱은 인증을 호출하지 않고(`AUTH_ENABLED=false`), 지금과 똑같이 게스트로 플레이하며 기록은 로컬(`localStorage`)에만 쌓입니다. 승인은 이 문서의 해당 줄을 `[x]`로 바꾸면 됩니다.

**현재 상태**: 설계 확정(GPT) · 계획서 4판(GPT 검토 1~3차 P0 14건 반영, 4차 조건부 통과) · 원본 records 구조·행 변경 0건 (보호 스냅숏 테이블 1개 생성 완료) · 기존 147행 그대로 · `AUTH_ENABLED=false` · `BEST_SYNC_ENABLED=false`

---

## 0. 이번 변경의 요약

| 구분 | 내용 |
| --- | --- |
| 사용자 흐름 | 접속 → (백그라운드 익명 로그인) → 바로 플레이 → 원할 때 설정에서 닉네임 → 원할 때 이메일 연결로 기기 간 공유 |
| 새 테이블 | `public.profiles`(닉네임), `public.clock_tower_best_records`(사용자별 최고 기록), `public.clock_tower_best_sync_receipts`(동기화 멱등 기록) |
| 새 뷰 | `public.public_profiles`(닉네임 공개용, id·타임스탬프 제외) |
| 바뀌는 컬럼 | `public.clock_tower_records.user_id uuid`(NULL 허용, 기존 147행은 NULL 유지) |
| 바뀌는 정책 | 전투 기록 SELECT “전체 공개” → “레거시 + 본인”, INSERT “누구나” → “본인 UUID만” + **RESTRICTIVE 보호**, open INSERT는 B단계에서 제거 |
| 안 바뀌는 것 | `clock_tower_records.boss_id` CHECK, `result` CHECK, 기존 행 데이터, 테이블명, GitHub Actions 워크플로 |
| 신규 RPC | `public.submit_best_record(...)` — 잠금·멱등 확인·비교·저장을 원자적으로 수행(직접 INSERT/UPDATE 차단) |
| 신규 함수 | `public.is_reserved_nickname(text)` — 금칙어 서버 검증용(불변 함수) |

### 0-1. GPT 확정 설계와 이 계획서의 대응

| GPT 확정 항목 | 이 계획서에서의 구현 |
| --- | --- |
| Supabase 익명 로그인 + profiles | 2-1 `profiles`, 대시보드 설정 1단계, 클라이언트 `src/lib/auth.ts`(플래그 뒤) |
| 이메일 연결을 복구 수단으로(1순위), Google 링킹은 추후 | DB 변경 없음 — `updateUser({ email })`만 사용. 이 계획서 범위 밖(N3-04) |
| 닉네임 2~16자·한글/영문/숫자·대소문자 무시·금칙어 서버 검증 | 2-1 CHECK 3종 + 생성 컬럼 `nickname_key` + UNIQUE 인덱스 + `is_reserved_nickname()` |
| 기존 147건 `user_id = NULL` 유지, 레거시 표시 | 3장, 5-1 `add column`(NULL 허용, 기본값 없음) |
| 로컬 bestRecords는 `syncId` 멱등으로 이전 | 2-3 RPC + 2-2 `sync_receipts`, 7-2 시나리오 |
| 최고 기록 전용 테이블 + 검증 RPC | 2-2 `clock_tower_best_records`, 2-3 RPC |
| RLS: profiles 공개/본인, records 레거시+본인, best 본인 | 2-4 정책표, 5-1 SQL |
| open INSERT는 새 클라이언트 검증 후 제거 | 5-1(A, 유지) / 5-2(B, 제거) 분리, 8장 순서 |
| 익명 사용자도 `authenticated` 역할, `is_anonymous`는 구분용 | 2-4 공통 원칙. 기록 저장을 `is_anonymous`로 막지 않음 |

### 0-2. 이번 계획에서 **하지 않는** 것 (범위 밖)

- Void 전투 기록의 DB 저장 (`VOID_DB_ENABLED=false` 유지, `docs/DB_MIGRATION_PLAN.md` 별도 승인)
- **PC·휴대폰의 서로 다른 익명 계정 자동 병합** — 이메일 연결 전에는 두 계정이 별개다. 병합 UI·서버 병합 로직은 N3-05에서 다룬다(3-3에 한계 명시)
- 익명 사용자 자동 정리(cron) — 초기 미도입(2-7)
- 이메일 발송 설정(매직링크 템플릿·SMTP) — N3-04
- 랭킹·전체 공개 기록 — 개인정보 최소화를 위해 별도 승인 후

---

## 1. 현재 DB 구조 (확인된 사실)

확인 기준일: 2026-12-12 (Asia/Seoul). 확인 근거: `docs/DB_MIGRATION_PLAN.md` 1장에 기록된 2026-12-11 08:27 KST Supabase 대시보드 Definition·Data 조회, 저장소 `supabase/migrations/*.sql`, 그리고 이번 작업에서 읽은 클라이언트 코드. 2026-12-12 운영 DB를 read-only로 재확인했다. 아래는 현재 확인값이며, 5장 SQL은 실행 직전에 실제 구조를 다시 검사해 다르면 중단한다.

### 1-1. `public.clock_tower_records`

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
    (boss_id ~ '^[a-z][a-z0-9_]{0,31}
  ),
  constraint clock_tower_records_result_check check (
    (result = any (array['victory'::text, 'defeat'::text]))
  )
) tablespace pg_default;
```

| 항목 | 현재 값 |
| --- | --- |
| 행 수 | **147건** (전부 소유자 없음) |
| 소유자 컬럼 | **없음** |
| 저장 경로 | `saveRecord({result, boss_id, maze_seconds, hp_left})` → anon 키로 INSERT. **호출부 5곳 모두 `.catch(() => {})`** |
| 조회 경로 | `fetchRecords(limit=8)` → 최근 8건을 모든 방문자가 같은 목록으로 봄. 실패 시 화면에 오류 문구만 표시 |
| 인덱스 | PK(`id`)만 |

### 1-2. 현재 RLS 정책 (정확한 이름)

| 정책 이름 | 명령 | 대상 역할 | 조건 |
| --- | --- | --- | --- |
| `Anyone can read records` | SELECT | anon, authenticated | `USING (true)` |
| `Anyone can insert records` | INSERT | anon, authenticated | `WITH CHECK (result IN ('victory','defeat'))` |

- 두 정책 모두 **permissive**라 OR로 결합된다. 새 정책을 추가하는 것만으로는 기존 공개 정책을 좁힐 수 없으므로 **교체(DROP 후 재생성)**가 필요하다.
- 이 구조가 B-08(익명 임의 INSERT) 문제의 원인이다.

### 1-3. 클라이언트 저장 구조 (`src/lib/bestRecords.ts`, 코드 확인)

| 항목 | 값 |
| --- | --- |
| 저장 위치 | `localStorage['clocktower.records.best.v1']` (+ 손상 시 `.backup`) |
| 상한 | 36개(보스 3 × 모드 3 × 난이도 4) |
| 키 | `${bossId}:${mode}:${difficulty}:${metric}` |
| 필드 | `survivalMs, cycle, stage, hpLeft, outcome, achievedAt, updatedAt, schemaVersion=1, synced, syncId, syncedAt` |
| 이미 있는 동기화 준비 | `pendingSyncEntries()`, `markSynced()`, `syncId`, `schemaVersion`, 읽기전용 처리 |
| 현재 인증 | 없음. `createClient(url, anonKey)` 기본값(`persistSession: true`)만 사용 |

**`isBetter(candidate, current)`의 실제 비교 순서** (이 표가 서버 RPC의 기준이다)

| metric | 1순위 | 2순위 | 3순위 | 완전 동률 |
| --- | --- | --- | --- | --- |
| `survival` | `survivalMs` **클수록** | `cycle` 클수록 | `stage` 클수록 | 기존 기록 유지 |
| `clearTime` | `survivalMs` **작을수록** | `hpLeft` 클수록 | — | 기존 기록 유지 |

- `outcome`(승리/패배)은 **비교에 쓰지 않는다.** 1판에서 “승리 우선”을 넣자는 제안이 있었지만, 코드에 없는 규칙을 서버에만 넣으면 로컬과 서버가 다른 기록을 고르므로 넣지 않는다(N3-05에서 양쪽을 함께 바꿀 때 다룬다).

### 1-4. 인증 현황

- 코드에 `auth`, `signIn`, `auth.uid()` 사용처 **0건**.
- Supabase Auth의 익명 로그인은 사용자가 2026-12-12 대시보드에서 활성화했다고 확인했다. 관리 도구로 설정값을 독립 조회하지는 못했다.
- `AUTH_ENABLED=false` 유지 중이며 앱의 익명 로그인 호출·테스트 사용자 생성은 0건이다.

---

## 2. 변경할 테이블·컬럼·제약조건

### 2-1. 신규 `public.profiles`

```sql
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
```

| 결정 | 이유 |
| --- | --- |
| `id`가 곧 `auth.users.id` | 닉네임은 인증 정보가 아니라 프로필. 소유권은 항상 `auth.uid()`로 판정 |
| `nickname_key` 생성 컬럼 + UNIQUE | `Player`/`player`/`PLAYER`를 같은 이름으로 취급. 클라이언트 검사와 무관하게 DB가 최종 판정 |
| 길이·문자 CHECK를 DB에 둠 | 브라우저 코드는 누구나 고칠 수 있으므로 서버가 다시 검증 |
| `is_reserved_nickname()` CHECK | 금칙어를 클라이언트에만 두지 않기 위해. 대상 행 없이 상수 배열만 보는 불변 함수 |
| `on delete cascade` | 계정 삭제 시 프로필·개인 기록도 함께 정리(개인정보 최소 보관). 익명 사용자는 자동 삭제하지 않으므로 지금은 발생하지 않음 |

**문자 규칙의 의도(명시)**: `^[가-힣A-Za-z0-9]+$`는 완성형 한글·ASCII 영문·숫자만 허용한다. 자모 단독(`ㄱ`, `ㅏ`)과 호환 문자(`Ａ`, `①`)는 거부된다. 클라이언트가 NFKC로 먼저 정규화하므로 사용자가 전각으로 입력해도 `ABC`로 저장된다. 이 규칙을 바꾸려면 CHECK와 클라이언트 `src/lib/nickname.ts`를 함께 바꾼다.

> `nickname`에는 **NFKC 정규화 + 소문자** 비교키만 두고, 표시용 원문은 사용자가 입력한 그대로 저장한다(대소문자 표시 보존).

### 2-2. 신규 `public.clock_tower_best_records`

```sql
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
  constraint best_boss_id_check check (boss_id in ('chrono', 'gearknight', 'void')),
  constraint best_mode_check check (mode in ('normal', 'impossible', 'endless')),
  constraint best_difficulty_check check (difficulty in ('easy', 'normal', 'hard', 'impossible')),
  constraint best_metric_check check (metric in ('survival', 'clearTime')),
  constraint best_outcome_check check (outcome in ('victory', 'defeat')),
  constraint best_survival_ms_check check (survival_ms >= 0 and survival_ms <= 86400000),
  constraint best_cycle_check check (cycle between 1 and 999),
  constraint best_stage_check check (stage between 1 and 4),
  constraint best_hp_left_check check (hp_left between 0 and 5)
);

create index clock_tower_best_records_user_updated_idx
  on public.clock_tower_best_records (user_id, updated_at desc);
```

- 허용값은 **현재 게임 코드의 상수와 일치**한다(`src/game/types.ts`의 `BossId`·`Difficulty`, `src/lib/bestRecords.ts`의 `BestRecordMode`·`BestMetric`).
- `boss_id`에 `void`를 포함하는 이유: 신규 테이블이라 기존 제약과 충돌이 없고, 로컬 `bestRecords`는 이미 void 최고 기록을 저장한다. void **전투 기록**의 DB 저장은 여전히 B-09 승인 대기(`VOID_DB_ENABLED=false`)이며 이 계획서는 그 제약을 바꾸지 않는다.
- PK가 `(user_id, boss_id, mode, difficulty, metric)`이므로 **사용자·보스·모드·난이도·기준당 1행**만 존재한다. 로컬 36개 상한과 같은 의미다.
- `sync_id`는 “이 행을 마지막으로 갱신한 로컬 항목의 ID”로 남긴다. **재전송 식별은 2-2의 수신 기록 테이블이 담당**한다(아래).

### 2-3. 신규 `public.clock_tower_best_sync_receipts`

```sql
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
```

| 결정 | 이유 |
| --- | --- |
| 최고 기록 행과 분리 | 최고 기록이 갱신되면 `sync_id`가 바뀌므로, 한 행의 `sync_id`만으로는 **과거 요청의 재전송**을 식별할 수 없다 |
| PK `(user_id, sync_id)` | 같은 요청은 한 번만 처리된다. 서로 다른 항목에서 같은 `sync_id`를 써도 충돌하지 않는다 |
| `applied` | 요청이 “기록을 갱신했는지”를 남겨 진단에 쓴다(값 자체는 신뢰 판단에 쓰지 않음) |
| RLS + 정책 0개 + 권한 회수 | 클라이언트가 직접 읽거나 쓸 이유가 없다. RPC(소유자 권한)만 접근 |

**보존 기간**: 로컬 업로드는 브라우저당 최고 36건 + 갱신 때마다 1건이라 행 수가 작다. 초기에는 자동 삭제를 두지 않고, 180일이 지난 수신 기록을 지우는 선택 SQL을 운영 메모(8-1)에 둔다. 필요하면 별도 승인으로 cron을 붙인다.

### 2-4. 신규 뷰 `public.public_profiles`

```sql
create view public.public_profiles as
  select nickname, nickname_key from public.profiles;
```

- 닉네임 중복 사전 검사에 필요한 `nickname_key`만 공개한다. **UUID·생성/수정 시각은 노출하지 않는다.**
- 뷰는 기본값(`security_invoker = false`)으로 소유자 권한으로 실행되므로, `profiles`의 RLS(본인만 조회)와 별개로 “닉네임 목록”만 읽힌다. 이 노출은 의도된 것이다.
- 본인 프로필 조회(`loadMyProfile`)는 `profiles` 테이블을 직접 읽는다(아래 SELECT 정책이 본인 행만 허용).

### 2-5. `clock_tower_records` 변경

```sql
alter table public.clock_tower_records
  add column user_id uuid references auth.users (id) on delete cascade;

create index clock_tower_records_user_id_idx
  on public.clock_tower_records (user_id);
```

| 대상 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 컬럼 | 없음 | `user_id uuid` (NULL 허용, 기본값 없음) |
| 기존 147행 | — | `user_id = NULL` 유지 |
| 제약 | — | FK `clock_tower_records_user_id_fkey` |
| `boss_id`·`result` CHECK | — | **변경 없음** (현재 boss_id는 소문자 slug 정규식 검사) |
| 인덱스 | PK만 | `user_id` 인덱스 추가 |

### 2-6. 신규 함수·RPC

#### `public.is_reserved_nickname(text)`

```sql
create or replace function public.is_reserved_nickname(p_name text)
returns boolean
language sql
immutable
strict
as $$
  select lower(normalize(btrim(p_name), NFKC)) = any (array[
    -- 영문
    'admin', 'administrator', 'system', 'official', 'developer', 'moderator',
    'owner', 'staff', 'operator', 'clocktower', 'clock_tower', 'pickle',
    -- 한글
    '관리자', '운영자', '공식', '시스템', '개발자', '제작자', '피클', '클락타워', '시계탑'
  ]::text[]);
$$;
```

- **`nickname_key`와 같은 정규화(NFKC + lower)** 를 쓴다. 1판은 `lower(btrim())`만 써서 전각 문자(`ＰＩＣＫＬＥ`)를 다른 이름으로 볼 수 있었다.
- 완전 일치만 막는다(`피클맛` 같은 정상 닉네임을 막지 않기 위해). 사칭 변형은 7-2의 클라이언트 검사와 운영 중 신고로 보완한다.
- 테이블을 읽지 않는 순수 함수라 CHECK 제약에서 안전하게 쓸 수 있다.
- **금칙어 목록을 바꾸는 절차(반드시 지킬 것)**: PostgreSQL은 CHECK에 쓴 함수가 항상 같은 결과를 낸다고 가정하고 기존 행을 재검증하지 않는다. 따라서 ① `profiles_nickname_reserved_check` 제거 → ② 함수 수정 → ③ CHECK 재생성 → ④ 기존 행 재검증(`select ... where public.is_reserved_nickname(nickname)`) 순서로 한다.

#### `public.submit_best_record(...)`

```sql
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
as $$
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
$$;

revoke all on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) from public, anon;
grant execute on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) to authenticated;
```

| 결정 | 이유 |
| --- | --- |
| `security definer` + `search_path = ''` | RLS 우회 지점을 이 함수 하나로 좁히고, public 객체 이름 가로채기를 막는다. 모든 객체를 스키마까지 명시 |
| advisory **transaction** 잠금 2단 | “행이 없을 때”의 동시 업로드 경쟁과, 같은 sync_id가 다른 항목으로 동시에 오는 경우를 모두 막는다. 항상 sync_id → 기록 항목 순서로 잡아 교착을 피한다 |
| 수신 기록 선확인 + 선기록 | 응답 유실 후 재전송을 실제로 한 번만 적용하고, 같은 sync_id를 다른 내용으로 재사용하면 오류로 거부한다(P0-4, P0-E) |
| `user_id`를 인자로 받지 않음 | 클라이언트가 남의 UUID를 넣을 수 없게 `auth.uid()`만 사용 |
| `authenticated`에만 실행 권한, `public`·`anon` 회수 | 로그인 없는 호출 차단 |
| 의미 검증(clearTime→승리, endless→패배) | 게임 규칙과 어긋난 조합을 서버가 거부 |

### 2-7. RLS 정책 재설계 (전/후)

| 테이블 | 명령 | 변경 전 | 변경 후(A단계) | 대상 역할 | 결합 |
| --- | --- | --- | --- | --- | --- |
| profiles | SELECT | (테이블 없음) | `id = (select auth.uid())` | authenticated | permissive |
| profiles | INSERT | — | `with check (id = (select auth.uid()))` | authenticated | permissive |
| profiles | UPDATE | — | `using·with check (id = (select auth.uid()))` | authenticated | permissive |
| profiles | DELETE | — | 정책 없음(거부) | — | — |
| records | SELECT | `Anyone can read records` `using (true)` | `records_select_legacy_or_owner` `using (user_id is null or user_id = (select auth.uid()))` | anon, authenticated | permissive |
| records | INSERT | `Anyone can insert records` `with check (result in ...)` | `records_insert_owner` `with check (user_id = (select auth.uid()) and result in ('victory','defeat'))` **+ 기존 정책 유지(A단계)** | authenticated | permissive |
| records | INSERT | — | **`records_insert_owner_guard` `with check (((select auth.uid()) is null and user_id is null) or user_id = (select auth.uid()))`** | anon, authenticated | **RESTRICTIVE** |
| records | UPDATE·DELETE | 정책 없음 | 정책 없음(계속 거부) | — | — |
| best_records | SELECT | — | `user_id = (select auth.uid())` | authenticated | permissive |
| best_records | INSERT·UPDATE·DELETE | — | 정책 없음 → **RPC로만** | — | — |
| sync_receipts | 전체 | — | 정책 없음 → **RPC로만** | — | — |

**A단계 INSERT가 실제로 허용하는 조합** (permissive OR × restrictive AND)

| 요청자 | `user_id` 값 | 결과 |
| --- | --- | --- |
| 구버전 anon (세션 없음) | NULL | **허용** — 기존 정책(`result` 검사) + 보호 정책의 `auth.uid() IS NULL AND user_id IS NULL` |
| 익명 로그인 사용자 | 본인 UUID | **허용** — 새 소유자 정책 + 보호 정책 |
| 영구(이메일 연결) 사용자 | 본인 UUID | **허용** |
| 인증 사용자 | NULL | **거부** — 보호 정책 위반(공개 레거시 행을 임의로 만들 수 없음) |
| 인증 사용자 | 타인 UUID | **거부** — 보호 정책 위반 |
| anon | 임의 UUID | **거부** — 보호 정책 위반 |

**공통 원칙**

- Supabase 익명 로그인 사용자는 PostgreSQL **`anon` 역할이 아니라 `authenticated` 역할**로 접속하며 JWT에 `is_anonymous: true`가 붙는다. 정책은 역할만 보고, `is_anonymous`로 기록 저장을 막지 않는다.
- `auth.uid()`는 `(select auth.uid())`로 감싸 행마다 재평가되지 않게 한다(Supabase 권장 성능 패턴).
- permissive 정책은 OR 결합이므로, 기존 `using (true)` SELECT 정책을 **반드시 DROP**해야 개인 기록이 다른 사람에게 보이지 않는다.
- `profiles`에는 이메일·전화번호 등 개인정보를 저장하지 않는다. 닉네임만 공개 정보로 둔다.

### 2-8. 권한(GRANT) 최소화

```sql
-- profiles: 본인 행만 직접 조회. 공개 닉네임 조회는 public_profiles 뷰로.
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

-- 공개 닉네임 뷰
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated;

-- records: 읽기·추가만. 수정·삭제 권한은 회수.
revoke all on public.clock_tower_records from public, anon, authenticated;
grant select, insert on public.clock_tower_records to anon, authenticated;

-- best_records: 직접 쓰기 금지. 조회만.
revoke all on public.clock_tower_best_records from public, anon, authenticated;
grant select on public.clock_tower_best_records to authenticated;

-- sync_receipts: 클라이언트 접근 전면 차단
revoke all on public.clock_tower_best_sync_receipts from public, anon, authenticated;
```

- B단계에서 records의 anon INSERT 권한을 회수한다(`revoke insert on public.clock_tower_records from anon`). A단계에서는 구버전 브라우저가 계속 저장할 수 있도록 남긴다.
- `public.is_reserved_nickname(text)`의 실행 권한은 **회수하지 않는다.** CHECK 제약이 INSERT 시점에 그 사용자 권한으로 함수를 호출하므로, 회수하면 닉네임 저장이 실패한다. 이 함수는 테이블을 읽지 않는 순수 함수라 `/rpc` 노출 위험이 없다(운영 메모 8-1).

### 2-9. 익명 사용자 운영 방침 (CASCADE와 정리)

- 익명 사용자는 `auth.users`에 영구 행으로 남고 자동 삭제되지 않는다. **삭제 cron은 초기 도입하지 않는다.**
- `on delete cascade`를 쓰기 때문에, 향후 익명 사용자 정리 기능을 넣으면 그 사용자의 **개인 전투 기록·최고 기록·수신 기록도 함께 삭제**된다. 이 점을 고려해 정리 기능은 별도 계획서로 승인받는다.
- `set null`을 쓰지 않는 이유: 삭제된 사용자의 개인 기록이 `user_id IS NULL`이 되어 **모든 방문자에게 공개(레거시)로 바뀌기** 때문이다.
- 무료 플랜 MAU 5만에 포함된다. 같은 사용자 ID는 월 1회로 계산되고, PC·휴대폰은 서로 다른 사용자로 각각 계산된다. 접속 1회당 `signInAnonymously()`를 한 번만 호출한다.
- 익명 로그인은 IP당 시간당 30회 제한(대시보드에서 조정 가능)이 있다.

---

## 3. 기존 데이터에 미치는 영향

### 3-1. `clock_tower_records` 147행

| 구분 | 처리 | 결과 |
| --- | --- | --- |
| 기존 147행 | `add column user_id`(NULL 허용, 기본값 없음)만 수행 — **UPDATE·DELETE 없음** | 값·건수 그대로 |
| 신규 행(로그인 전/구버전) | `user_id` 없이 INSERT | `user_id = NULL` → 레거시와 같이 동작(A단계까지) |
| 신규 행(익명 세션) | `user_id = auth.uid()`로 INSERT | 본인 기록으로 조회됨 |

- **기존 147행을 특정 사용자에게 귀속시키는 것은 불가능하다.** 현재 DB에 작성자 정보가 없기 때문이며, 임의 추정·배정하지 않는다.
- 컬럼 추가만으로는 기존 행의 값·지문이 변하지 않는다. 7-1에서 실행 전후 지문을 비교한다.

### 3-2. 화면 동작 변화

| 화면 | 현재 | A단계 이후 |
| --- | --- | --- |
| 최근 전투 기록(8건) | 모든 방문자의 최신 8건 | **내 기록 + 레거시(NULL) 기록** 중 최신 8건 |
| 레거시 표시 | 구분 없음 | `user_id IS NULL` 행에 “공용” 표시(코드 N3-05) |
| 다른 사람 기록 | 보임 | **보이지 않음** |

- “전체 최근 기록”은 사라지고 “내 기록 + 지난 공용 기록”이 된다. 개인정보 최소화를 위한 의도된 변화이며, 전체 랭킹은 별도 승인 후 만든다.
- A단계는 정책 교체만 하므로 구버전 클라이언트도 **오류 없이** 동작한다(조회 결과만 달라짐). `fetchRecords()` 실패 시에도 화면은 오류 문구만 표시하고 게임 진행은 막지 않는다.

### 3-3. 로컬 `bestRecords`와 기기 간 한계

- 로컬 기록은 **삭제하지 않는다.** 첫 로그인 후 `pendingSyncEntries()` → RPC 업로드 → 성공한 항목만 `markSynced()`.
- 업로드 실패 시 로컬은 그대로 두고 `synced=false`를 유지한다(재시도).
- **한계(명시)**: PC 브라우저 A와 휴대폰 브라우저 B는 서로 다른 익명 계정이다. 이메일 연결 전에는 두 계정의 기록이 자동으로 합쳐지지 않는다. 이메일을 연결해도 **이미 만들어진 다른 기기의 익명 계정과 자동 병합되지는 않는다**(병합은 N3-05 후속). 초기 사용자 안내 문구에 이 점을 적는다.

---

## 4. 백업 방법과 확인 결과

### 4-1. 원칙

1. Free 플랜은 **자동 백업이 없다.** 그래서 스냅숏 테이블 + 파일 내려받기를 둘 다 한다.
2. 스냅숏은 **불변**으로 유지한다. 롤백·복구에 쓰더라도 원본처럼 수정하지 않는다.
3. 스냅숏 테이블은 API에 노출하지 않는다(RLS 켜고 정책 0개 + 권한 회수).
4. 파일 내려받기는 저장소 밖(로컬 `downloads/db-backup/`)에 보관하고, **다시 읽어 건수를 확인**한 뒤에만 진행한다.
5. 지문(md5)은 **변경 감지용**으로만 쓴다(인증·보안 용도 아님).

### 4-2. 스냅숏 테이블 (2026-12-12 생성 완료)

A단계 사전 백업으로 다음 스냅숏을 **이미 생성**했다. 재생성하거나 덮어쓰지 않는다.

- 테이블: `public.clock_tower_records_backup_auth_20261212`
- 생성 시점: 2026-12-12 (KST)
- 원본 행 수: 147
- 백업 행 수: 147
- 원본·백업 지문: `fb79f40620544dde217528db26d2e708`
- RLS: 활성화 / 정책 0개 / anon SELECT false / authenticated SELECT false

```sql
-- 읽기 전용 재검증
select 'live' as source, count(*) as rows, md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' || hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id)) as fingerprint from public.clock_tower_records
union all
select 'backup' as source, count(*) as rows, md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' || hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id)) as fingerprint from public.clock_tower_records_backup_auth_20261212;
```

### 4-3. 파일 백업

- 사용자가 업로드한 `clock_tower_records_rows.csv`: 147행 × 6열, NULL 0건, 중복 ID 0건.
- 보스별 행 수: Chrono 82, Gear Knight 64, Void 1.
- 파일의 로컬 보관 위치는 사용자 측에서 관리한다. 확인하지 못한 로컬 경로는 기재하지 않는다.
- 이 CSV는 보조 백업이며, 데이터 복구 시에는 보호 스냅숏을 우선 사용한다.
- `docs/DB_MIGRATION_PLAN.md`의 Void용 백업과 이번 스냅숏은 별개 시점·목적.

### 4-4. 신규 객체 백업

- `profiles`·`clock_tower_best_records`·`clock_tower_best_sync_receipts`·`public_profiles`는 신규라 기존 데이터가 없다. 이 문서의 DDL(2-1~2-6)이 원본이므로 저장소 커밋으로 이력이 남는다.
- A단계 실행 직후 세 테이블·뷰·함수 정의를 다시 확인해 7-1 결과에 붙인다.

### 4-5. 앱 폴백 (데이터 손실 방지)

- 인증이 꺼져 있거나 실패하면: 서버 저장을 시도하지 않고 **로컬 `bestRecords`만** 사용한다(현재와 동일).
- 서버 INSERT가 실패하면: 전투 기록 화면에 안내만 하고 게임은 계속된다. 로컬 최고 기록은 유지된다.
- **구버전 클라이언트의 실제 처리(코드 확인, 2026-12-11)**: `saveRecord()` 호출 5곳(크로노·기어 나이트·보이드)이 모두 `.catch(() => {})`이고, `fetchRecords()` 실패는 화면 오류 문구만 표시한다. 따라서 B단계로 INSERT가 거부되어도 **게임 진행은 멈추지 않는다**(다만 그 기록은 서버에 남지 않는다).
- 위 코드 확인은 “게임이 멈추지 않는다”는 근거이며, “기록이 저장된다”는 근거가 아니다. B단계 전 실기기 확인(7-0)을 생략하지 않는다.

---

## 5. 마이그레이션 SQL

> 아래 SQL은 **승인 후에만** 실행한다. 실행 전 4-2 백업과 5-0 사전 검증, 5-3 리허설을 먼저 한다.

### 5-0. 사전 검증 (DB 버전·생성 컬럼 가능 여부)

```sql
show server_version;       -- 기대: 13 이상 (normalize() 함수 필요)
show server_encoding;      -- 기대: UTF8
```

- 두 값이 기대와 다르면 **A단계를 중단**한다. 버전·인코딩은 자동 판정하지 않고 눈으로 확인한다(체크리스트).

```sql
-- 생성 컬럼 표현식이 이 DB에서 실제로 만들어지는지 확인(데이터는 남지 않는다)
begin;
create temp table nickname_probe (
  nickname text,
  nickname_key text generated always as (lower(normalize(nickname, NFKC))) stored
);
insert into nickname_probe (nickname) values ('Player');
select nickname, nickname_key from nickname_probe;  -- 기대: Player / player
rollback;
```

- 위 테스트가 실패하면 **A단계를 중단**하고 `nickname_key`를 생성 컬럼 대신 “클라이언트가 계산해 넣고 BEFORE 트리거로 강제”하는 방식으로 3판을 쓴다.
- 여기서 실패해도 DB에는 아무것도 남지 않는다.

### 5-1. A단계 — 구조 확장 + 정책 교체 (open INSERT 유지)

```sql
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
  if pg_catalog.to_regclass('public.profiles') is not null
     or pg_catalog.to_regclass('public.clock_tower_best_records') is not null
     or pg_catalog.to_regclass('public.clock_tower_best_sync_receipts') is not null
     or pg_catalog.to_regclass('public.public_profiles') is not null then
    raise exception '중단: 신규 테이블·뷰가 이미 있습니다.';
  end if;

  -- 현재 운영 DB의 boss_id CHECK는 slug 정규식이다. A단계는 이를 변경하지 않는다.
  if not exists (select 1 from pg_constraint where conrelid = 'public.clock_tower_records'::regclass and conname = 'clock_tower_records_boss_id_check' and pg_get_constraintdef(oid) = $CHECK ((boss_id ~ '^[a-z][a-z0-9_]{0,31}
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

-- ⑤ 최고 기록 RPC (2-6과 동일한 전체 정의)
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
as $$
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
$$;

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
  -- 기존 147행 보존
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
```

> ⑤의 RPC 정의는 2-6과 동일한 전체 SQL이다. 실행·리허설 시 별도 수동 붙여넣기가 필요하지 않다.

### 5-2. B단계 — 기존 open INSERT 정책 제거

전제: 새 클라이언트가 배포되어 `user_id`가 채워진 행이 실제로 쌓였고, 7-0의 실기기 체크리스트를 통과했을 것.

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

do $$
declare
  v_owned int;
  v_policy int;
begin
  -- ① 새 클라이언트가 실제로 소유자 기록을 쓰고 있는지
  select count(*) into v_owned from public.clock_tower_records where user_id is not null;
  if v_owned = 0 then
    raise exception '중단: user_id가 채워진 기록이 0건입니다. 새 클라이언트 배포·검증 후 실행하세요.';
  end if;

  -- ② 제거 대상 정책이 정확히 1개 존재
  select count(*) into v_policy from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records'
     and policyname = 'Anyone can insert records' and cmd = 'INSERT';
  if v_policy <> 1 then
    raise exception '중단: Anyone can insert records 정책을 찾지 못했습니다(%).', v_policy;
  end if;

  raise notice 'B단계 사전 확인: 소유자 기록 %건', v_owned;
end $$;

drop policy "Anyone can insert records" on public.clock_tower_records;
revoke insert on public.clock_tower_records from anon;

do $$
declare
  v_policies int;
begin
  -- B단계는 3개(select 1 + insert permissive 1 + insert restrictive 1)
  select count(*) into v_policies from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policies <> 3 then
    raise exception '실패: 정책 수가 3개가 아닙니다(%개).', v_policies;
  end if;
  if exists (select 1 from pg_policies
              where schemaname = 'public' and tablename = 'clock_tower_records'
                and policyname = 'Anyone can insert records') then
    raise exception '실패: 기존 INSERT 정책이 남아 있습니다.';
  end if;
  if has_table_privilege('anon', 'public.clock_tower_records', 'INSERT') then
    raise exception '실패: anon에 INSERT 권한이 남아 있습니다.';
  end if;
  raise notice 'B단계 완료: open INSERT 제거';
end $$;

commit;
```

### 5-3. 실행 전 리허설

Supabase 운영 PostgreSQL 17.12에서 리허설을 수행할 수 있다. 2026-12-12 현재 UTF8 및 NFKC 생성 컬럼 테스트와 백업 대조를 통과했다. A단계는 트랜잭션 끝을 ROLLBACK으로 바꿔 실제 변경 없이 구문·사전조건·사후검증을 확인한다.

1. **백업 먼저(4-2, 4-3)** — 리허설도 테이블 잠금과 DDL을 발생시키므로 백업 없이 하지 않는다.
2. **5-0 사전 검증** — 서버 버전·인코딩·생성 컬럼 테스트. 실패하면 중단하고 3판.
3. **A단계 리허설** — 5-1 SQL의 마지막 `commit;`을 `rollback;`으로 바꿔 실행한다. 오류 없이 `NOTICE`까지 나오면 구문·사전조건·사후검증이 동작한 것이다.
   - 실행 후 확인: `user_id` 없음, 신규 테이블·뷰 없음, 정책 2개(`Anyone can ...`), 행 수·지문 실행 전과 동일.
4. **B단계 리허설** — 현재 실행 불가. A단계 적용, 새 클라이언트 배포, 소유자 기록 1건 이상 및 실기기 체크리스트 통과 후 별도 G2 승인 절차에서 수행한다.
5. **실제 적용** — 리허설 성공은 실제 적용 승인이 아니다. A단계 COMMIT 직전에 별도 명시 승인을 받는다. G2/B단계는 별도 승인 전 실행하지 않는다.

---

## 6. 실패 시 롤백 방법

### 6-1. A단계 롤백 (구조 + 정책)

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

-- ① 새 정책 3개 제거, 기존 SELECT 정책 복원
drop policy if exists "records_select_legacy_or_owner" on public.clock_tower_records;
drop policy if exists "records_insert_owner" on public.clock_tower_records;
drop policy if exists "records_insert_owner_guard" on public.clock_tower_records;
create policy "Anyone can read records"
  on public.clock_tower_records for select to anon, authenticated using (true);

-- ② 신규 객체 제거 (의존 순서)
drop function if exists public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer);
drop view if exists public.public_profiles;
drop table if exists public.clock_tower_best_sync_receipts;
drop table if exists public.clock_tower_best_records;
drop table if exists public.profiles;
drop function if exists public.is_reserved_nickname(text);

-- ③ 소유자 컬럼 제거 (행은 그대로, user_id 값만 사라진다)
alter table public.clock_tower_records drop column if exists user_id;

-- ④ 검증: 행이 줄지 않았는지, 정책이 2개로 돌아왔는지
do $$
declare
  v_rows int;
  v_policies int;
begin
  select count(*) into v_rows from public.clock_tower_records;
  if v_rows < 147 then
    raise exception '중단: 롤백 후 행이 %건입니다(147건 이상이어야 함).', v_rows;
  end if;
  select count(*) into v_policies from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policies <> 2 then
    raise exception '중단: 롤백 후 정책이 %개입니다(2개여야 함).', v_policies;
  end if;
  raise notice 'A단계 롤백 완료: %행, 정책 2개', v_rows;
end $$;

-- ⑤ PostgREST 스키마 캐시 갱신(테이블·뷰·함수 제거 반영)
notify pgrst, 'reload schema';

commit;
```

- `user_id` 컬럼을 지우면 **A단계 이후 쌓인 소유자 기록은 레거시(NULL) 기록처럼 남는다**(행 자체는 삭제되지 않음). 데이터 손실 없이 “소유자 정보만” 사라진다.
- 닉네임·최고 기록 서버 데이터는 `profiles`·`best_records`·`sync_receipts`가 사라지므로 없어진다. **롤백 전에 필요하면 별도 스냅숏**을 뜬다.

### 6-2. B단계 롤백

```sql
begin;
lock table public.clock_tower_records in access exclusive mode;
create policy "Anyone can insert records"
  on public.clock_tower_records for insert to anon, authenticated
  with check (result in ('victory','defeat'));
grant insert on public.clock_tower_records to anon;
commit;
```

- B단계 롤백은 게임 기록 저장 장애에 대한 **임시 복구 수단**이다. 보안 취약점(B-08)이 다시 활성화되므로 장기간 유지하지 않고, 원인을 고친 뒤 B단계를 재적용한다.

### 6-3. 데이터 복구가 필요할 때

- 기존 147행은 DDL로 변하지 않으므로(3-1) 통상 6-1만으로 충분하다.
- 원본 테이블이 손상된 경우에만 스냅숏에서 되돌린다.

```sql
insert into public.clock_tower_records (id, result, maze_seconds, hp_left, created_at, boss_id)
select b.id, b.result, b.maze_seconds, b.hp_left, b.created_at, b.boss_id
  from public.clock_tower_records_backup_auth_20261212 b
 where not exists (select 1 from public.clock_tower_records l where l.id = b.id);
```

- 최악의 경우 4-3 파일 사본을 사용한다.
- 롤백 후 앱은 `AUTH_ENABLED=false`(현재 값)로 두면 승인 전 동작(게스트 + 로컬 기록)으로 즉시 돌아간다. 코드 수정 불필요.

---

## 7. 적용 후 검증 방법

### 7-0. B단계 전 실기기 체크리스트 (수동, 생략 불가)

B단계는 “구버전 호환성 종료” 선언이므로, SQL 조건(소유자 기록 ≥ 1)만으로 실행하지 않는다.

- [ ] PC 새로고침 후 게임 1판 → 전투 기록이 `user_id`와 함께 저장됨
- [ ] 휴대폰 브라우저에서 1판 → 동일하게 저장됨
- [ ] 익명 세션 유지(새로고침·브라우저 재시작 후에도 같은 user_id)
- [ ] 닉네임 설정·조회 성공, 중복 닉네임 거부
- [ ] 레거시(공용) 기록이 계속 조회됨
- [ ] 로컬 최고 기록 동기화 성공(`pendingSyncEntries` → 0건)
- [ ] **구버전 캐시**(이전 배포본)로 게임 진행 → 오류 없이 끝까지 플레이(기록은 서버에 안 남아도 됨)
- [ ] 다른 계정의 개인 기록이 조회되지 않음
- [ ] 익명 로그인 실패(네트워크 차단) 상태에서 게임이 정상 진행됨

### 7-1. SQL 검증 (A단계 직후)

| # | 확인 | 기대 |
| --- | --- | --- |
| 1 | `select count(*) from public.clock_tower_records;` | 실행 전과 동일(이번 계획 시점 147) |
| 2 | `select count(*) from public.clock_tower_records where user_id is null;` | 1번과 동일 |
| 3 | `select count(*) from public.clock_tower_records where user_id is not null;` | A단계 직후 0 |
| 4 | `select policyname, cmd, permissive from pg_policies where tablename='clock_tower_records' order by policyname;` | 4행: `Anyone can insert records`(INSERT, true), `records_insert_owner`(INSERT, true), `records_insert_owner_guard`(INSERT, **false**), `records_select_legacy_or_owner`(SELECT, true) |
| 5 | `select relrowsecurity from pg_class where oid in ('public.profiles'::regclass,'public.clock_tower_best_records'::regclass,'public.clock_tower_best_sync_receipts'::regclass);` | 모두 `true` |
| 6 | `select has_table_privilege('anon','public.clock_tower_best_sync_receipts','SELECT');` | `false` |
| 7 | `select proname, prosecdef, proconfig from pg_proc where proname='submit_best_record';` | `prosecdef=true`, `proconfig={search_path=""}` |
| 5-0 서버 버전·인코딩 | (5-0에서 확인) `server_version` 13 이상·`server_encoding` UTF8, 생성 컬럼 테스트가 `player` 반환 |
| 8 | `select * from public.public_profiles limit 1;` | 오류 없음(A단계 직후 0행). **권한 검증은 anon·authenticated 클라이언트에서 각각** 수행: `profiles` 직접 조회는 anon 거부·인증 사용자는 본인 행만, 뷰는 둘 다 조회 가능 |
| 9 | 필요 시 테이블·뷰·함수 정의 백업 | `pg_dump`/`\df+` 결과를 10장에 보관 |

**제약·함수 동작 테스트** (모두 `begin; … rollback;` 안에서 실행 — 실제 데이터를 남기지 않는다)

```sql
begin;

-- ① 실제 auth.users에 있고 profiles가 없는 사용자를 골라 CHECK를 검증한다.
--    (gen_random_uuid()를 쓰면 FK에서 먼저 실패해 CHECK를 검증하지 못한다)
do $$
declare
  v_uid uuid;
begin
  select u.id into v_uid
    from auth.users u
    left join public.profiles p on p.id = u.id
   where p.id is null
   limit 1;

  if v_uid is null then
    raise exception '테스트 불가: profiles가 없는 auth.users가 없습니다. 익명 로그인을 먼저 켜고 1회 접속하세요.';
  end if;

  -- 금칙어: CHECK 위반이어야 한다
  begin
    insert into public.profiles (id, nickname) values (v_uid, '피클');
    raise exception '테스트 실패: 금칙어가 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 금칙어 거부(%)', sqlerrm;
  end;

  -- 길이: CHECK 위반이어야 한다(앞선 INSERT가 실패해 행이 없으므로 UPDATE가 아니라 INSERT로 검사)
  begin
    insert into public.profiles (id, nickname) values (v_uid, 'A');
    raise exception '테스트 실패: 1자 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 1자 거부(%)', sqlerrm;
  end;

  begin
    insert into public.profiles (id, nickname) values (v_uid, repeat('가', 17));
    raise exception '테스트 실패: 17자 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 17자 거부(%)', sqlerrm;
  end;

  begin
    insert into public.profiles (id, nickname) values (v_uid, 'Player 123');
    raise exception '테스트 실패: 공백 포함 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 공백 거부(%)', sqlerrm;
  end;

  -- 정상 닉네임: 통과해야 한다
  insert into public.profiles (id, nickname) values (v_uid, '테스트기사');
  raise notice 'OK: 정상 닉네임 저장';
end $$;

-- ② 금칙어 함수 정규화
select public.is_reserved_nickname('피클')      as reserved_kr,      -- true
       public.is_reserved_nickname('ＰＩＣＫＬＥ') as reserved_fullwidth, -- true (NFKC)
       public.is_reserved_nickname('피클맛')     as allowed_partial;  -- false

-- ③ 닉네임 키 동등성
select lower(normalize('Player', NFKC)) = lower(normalize('PLAYER', NFKC));  -- true

rollback;
```

> 익명 사용자로 실제 INSERT·RPC를 검증하려면 대시보드에서 익명 로그인을 켠 뒤 앱에서 세션을 만든 상태로 확인한다(7-2).

### 7-2. 클라이언트 시나리오 (A단계 + 클라이언트 배포 후)

| # | 시나리오 | 기대 |
| --- | --- | --- |
| 1 | 닉네임 없이 접속 → 1판 플레이 | 게임 정상, 전투 기록이 `user_id`와 함께 저장 |
| 2 | 설정에서 닉네임 `크로노기사` 저장 | `profiles` 1행, `nickname_key='크로노기사'` |
| 3 | 다른 브라우저에서 `크로노기사` 저장 시도 | “이미 사용 중인 닉네임이에요” (23505) |
| 4 | `ＣＲＯＮＯ`/`crono` 등 전각·대소문자 변형 | 같은 키로 판정되어 거부 |
| 5 | `피클`, `admin` | “사용할 수 없는 닉네임이에요” |
| 6 | 1자 / 17자 / 공백 / `!` | 각 오류 문구 |
| 7 | 로컬 최고 기록 3개 보유 → 첫 로그인 | `clock_tower_best_records` 3행, `sync_receipts` 3행, `synced=true` |
| 8 | 같은 `syncId` 재전송 | `sync_receipts` 행 수 그대로(멱등), 오류 없음 |
| 9 | 휴대폰에서 7보다 좋은 기록 | 서버 1행이 더 좋은 값으로 갱신, 나쁜 기록은 무시 |
| 10 | 동시 업로드(PC 100초·휴대폰 80초) | 최종 100초 유지(advisory lock) |
| 11 | 다른 계정으로 조회 | 7~10의 기록이 보이지 않음 |
| 12 | 네트워크 차단 후 플레이 | 게임 정상, 로컬 저장, `synced=false` 유지 |
| 13 | 새로고침·브라우저 재시작 | 로그인 유지(세션 지속) |
| 14 | PC/휴대폰 익명 계정 | 서로 다른 사용자임을 안내 문구로 표시(자동 병합 없음) |

### 7-3. 데이터 보존 비교표 (배포 전/후)

| 항목 | 배포 전 | 배포 후(A) | 배포 후(B) |
| --- | --- | --- | --- |
| 총 행 수 | 147 | 147 + 신규 | 동일 |
| `user_id IS NULL` | 해당 없음(컬럼 없음) | 147 | 147 |
| 소유자 기록 | — | ≥ 0 (화면 검증 후 ≥ 1) | ≥ 1 |
| 레거시 지문(md5) | 4-2 값 | 동일해야 함 | 동일해야 함 |
| records 정책 수 | 2 | **4** | **3** |
| 신규 테이블 | — | profiles / best_records / sync_receipts | 동일 |

---

## 8. 배포·적용 순서 (무중단)

| 순서 | 작업 | DB 변경 | 되돌리기 |
| --- | --- | --- | --- |
| 0 | 이 계획서 승인(6장까지 읽고 체크) | 없음 | — |
| 1 | 대시보드에서 익명 로그인 켜기 | 없음(설정) | 끄기 |
| 2 | 4-2·4-3 백업, 5-0 사전 검증, 5-3 A단계 리허설 | 리허설만 | 자동 롤백 |
| 3 | **A단계 실행**(5-1) | 있음 | 6-1 |
| 4 | 클라이언트 배포: `AUTH_ENABLED=true` → 익명 세션 + 닉네임 UI + 최고 기록 동기화(`BEST_SYNC_ENABLED=true`) | 없음 | 플래그 `false` 재배포 |
| 5 | 7-2 시나리오 + **7-0 실기기 체크리스트** | 없음 | — |
| 6 | **B단계 실행**(5-2) — 7-0 통과 후 | 있음 | 6-2 |
| 7 | 7-1·7-2 재확인, 로드맵·CHANGELOG 갱신 | 없음 | — |

- 4단계의 클라이언트는 **A단계 이전에 배포하면 안 된다**(`user_id` 컬럼이 없어 INSERT가 실패).
- 6단계는 7-0 체크리스트를 통과한 뒤에만 한다. “하루 지났다”는 이유로 실행하지 않는다.
- GitHub Pages는 배포가 즉시 전파되지 않을 수 있으므로, 캐시된 구버전이 남아 있는지 실제로 확인한다.

### 8-1. 운영 메모

| 항목 | 내용 |
| --- | --- |
| PostgREST 캐시 | A단계에서 `notify pgrst, 'reload schema'` 실행. 새 RPC 호출이 `PGRST202`로 실패하면 이 알림을 다시 보낸다 |
| RPC 노출 | `submit_best_record`는 `authenticated`만 실행 가능. `is_reserved_nickname`은 CHECK 때문에 실행 권한을 유지하며, 테이블을 읽지 않는 순수 함수다 |
| sync 수신 기록 정리(선택) | `delete from public.clock_tower_best_sync_receipts where received_at < now() - interval '180 days';` — 초기에는 자동화하지 않는다 |
| MAU | 대시보드 → Usage에서 익명 사용자 증가를 월 1회 확인. 5만에 가까워지면 익명 로그인 남용 방지(Turnstile 등)를 별도 승인 |
| 계정 정리 | 익명 사용자 삭제 cron은 도입하지 않는다(2-9). 도입 시 CASCADE로 개인 기록도 삭제됨을 전제로 별도 승인 |

---

## 9. 이 계획서에서 확정하지 않은 것 (승인 전 확인 필요)

1. **익명 로그인 악용 방지**: Turnstile/CAPTCHA를 켤지. 켜면 게임 접속에 추가 단계가 생기므로 초기에는 끄고, IP당 30회/시간 제한만 두는 것을 권장.
2. **닉네임 변경 횟수 제한**: 초기에는 제한 없음(악용 사례 확인 후).
3. **계정 병합(N3-05)**: PC·휴대폰의 서로 다른 익명 계정을 합치는 절차·UI. 이번 범위 밖.
4. **익명 사용자 정리 정책**: 삭제 기준(예: 180일 미접속)과 cron. 초기 미도입.
5. **전체 랭킹 공개**: 닉네임·기록 공개 범위. 개인정보 최소화 원칙상 별도 승인 필요.
6. **매직링크 이메일 설정**(SMTP·템플릿): N3-04에서 다룬다.

---

## 10. 실행 기록 (승인 후 채움)

| 항목 | 값 |
| --- | --- |
| 5-0 서버 버전·인코딩·생성 컬럼 테스트 | PostgreSQL 17.12 / UTF8 / NFKC `Player` → `player` 통과 (2026-12-12) |
| 백업 스냅숏 행 수·지문 | 147행 / `fb79f40620544dde217528db26d2e708` (원본과 일치) |
| 파일 백업 경로·행 수 | `clock_tower_records_rows.csv` / 147행·6열·NULL 0·중복 ID 0 (로컬 경로는 사용자 보관) |
| A단계 실행 시각·결과 | ______________________________ |
| A단계 후 총 행 수 / 레거시 / 소유자 / 정책 수 | ______ / ______ / ______ / ______ |
| 7-0 체크리스트 통과일 | ______________________________ |
| B단계 실행 시각·결과 | ______________________________ |
| 특이사항 | ______________________________ |

---

## 11. 검수 이력

| 차수 | 판정 | 주요 지적 | 반영 |
| --- | --- | --- | --- |
| 1차 (2026-12-11, 1판) | **수정 필요(승인 보류)** | P0 9건: RESTRICTIVE 보호, RPC 동시성, search_path, syncId 멱등, isBetter 일치, FK 테스트, PostgREST 캐시, PUBLIC 권한, B단계 구버전 검증 | 2판에서 전부 반영 |
| 2차 (2026-12-11, 2판) | **추가 수정 필요(통과 보류)** | P0 4건: 보호 정책의 인증 사용자 NULL 허용, 같은 sync_id의 항목 간 경쟁, `::regclass` 사전 검사 오류, 7-1 UPDATE 테스트 미검증. P1: 롤백 후 캐시 갱신 | 3판에서 전부 반영 |
| 3차 (2026-12-11, 3판) | **P0 1건 남음** | 같은 sync_id가 다른 요청 내용으로 재사용되면 내용 일치 검증 없이 조용히 건너뜀 | 4판에서 반영 |
| 4차 (2026-12-11, 4판) | **조건부 통과** — “수신 기록 네 컬럼이 모두 NOT NULL이면 4판 통과 가능, 아니면 `IS DISTINCT FROM` 사용 권장” | 비교를 `IS DISTINCT FROM`으로 바꿔 조건 없이 통과하도록 반영(컬럼은 NOT NULL). 남은 P0 없음 | 4판에 반영 완료 |

- 검토 스레드: https://chatgpt.com/c/6b1b3cbe-38c0-83ee-a812-60164f018a50
::text)
  ),
  constraint clock_tower_records_result_check check (
    (result = any (array['victory'::text, 'defeat'::text]))
  )
) tablespace pg_default;
```

| 항목 | 현재 값 |
| --- | --- |
| 행 수 | **147건** (전부 소유자 없음) |
| 소유자 컬럼 | **없음** |
| 저장 경로 | `saveRecord({result, boss_id, maze_seconds, hp_left})` → anon 키로 INSERT. **호출부 5곳 모두 `.catch(() => {})`** |
| 조회 경로 | `fetchRecords(limit=8)` → 최근 8건을 모든 방문자가 같은 목록으로 봄. 실패 시 화면에 오류 문구만 표시 |
| 인덱스 | PK(`id`)만 |

### 1-2. 현재 RLS 정책 (정확한 이름)

| 정책 이름 | 명령 | 대상 역할 | 조건 |
| --- | --- | --- | --- |
| `Anyone can read records` | SELECT | anon, authenticated | `USING (true)` |
| `Anyone can insert records` | INSERT | anon, authenticated | `WITH CHECK (result IN ('victory','defeat'))` |

- 두 정책 모두 **permissive**라 OR로 결합된다. 새 정책을 추가하는 것만으로는 기존 공개 정책을 좁힐 수 없으므로 **교체(DROP 후 재생성)**가 필요하다.
- 이 구조가 B-08(익명 임의 INSERT) 문제의 원인이다.

### 1-3. 클라이언트 저장 구조 (`src/lib/bestRecords.ts`, 코드 확인)

| 항목 | 값 |
| --- | --- |
| 저장 위치 | `localStorage['clocktower.records.best.v1']` (+ 손상 시 `.backup`) |
| 상한 | 36개(보스 3 × 모드 3 × 난이도 4) |
| 키 | `${bossId}:${mode}:${difficulty}:${metric}` |
| 필드 | `survivalMs, cycle, stage, hpLeft, outcome, achievedAt, updatedAt, schemaVersion=1, synced, syncId, syncedAt` |
| 이미 있는 동기화 준비 | `pendingSyncEntries()`, `markSynced()`, `syncId`, `schemaVersion`, 읽기전용 처리 |
| 현재 인증 | 없음. `createClient(url, anonKey)` 기본값(`persistSession: true`)만 사용 |

**`isBetter(candidate, current)`의 실제 비교 순서** (이 표가 서버 RPC의 기준이다)

| metric | 1순위 | 2순위 | 3순위 | 완전 동률 |
| --- | --- | --- | --- | --- |
| `survival` | `survivalMs` **클수록** | `cycle` 클수록 | `stage` 클수록 | 기존 기록 유지 |
| `clearTime` | `survivalMs` **작을수록** | `hpLeft` 클수록 | — | 기존 기록 유지 |

- `outcome`(승리/패배)은 **비교에 쓰지 않는다.** 1판에서 “승리 우선”을 넣자는 제안이 있었지만, 코드에 없는 규칙을 서버에만 넣으면 로컬과 서버가 다른 기록을 고르므로 넣지 않는다(N3-05에서 양쪽을 함께 바꿀 때 다룬다).

### 1-4. 인증 현황

- 코드에 `auth`, `signIn`, `auth.uid()` 사용처 **0건**.
- Supabase Auth의 익명 로그인은 **아직 켜져 있지 않다**(이번 계획의 1단계에서 켠다).
- 따라서 지금은 모든 요청이 `anon` 역할이며 `auth.uid()`는 항상 NULL이다.

---

## 2. 변경할 테이블·컬럼·제약조건

### 2-1. 신규 `public.profiles`

```sql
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
```

| 결정 | 이유 |
| --- | --- |
| `id`가 곧 `auth.users.id` | 닉네임은 인증 정보가 아니라 프로필. 소유권은 항상 `auth.uid()`로 판정 |
| `nickname_key` 생성 컬럼 + UNIQUE | `Player`/`player`/`PLAYER`를 같은 이름으로 취급. 클라이언트 검사와 무관하게 DB가 최종 판정 |
| 길이·문자 CHECK를 DB에 둠 | 브라우저 코드는 누구나 고칠 수 있으므로 서버가 다시 검증 |
| `is_reserved_nickname()` CHECK | 금칙어를 클라이언트에만 두지 않기 위해. 대상 행 없이 상수 배열만 보는 불변 함수 |
| `on delete cascade` | 계정 삭제 시 프로필·개인 기록도 함께 정리(개인정보 최소 보관). 익명 사용자는 자동 삭제하지 않으므로 지금은 발생하지 않음 |

**문자 규칙의 의도(명시)**: `^[가-힣A-Za-z0-9]+$`는 완성형 한글·ASCII 영문·숫자만 허용한다. 자모 단독(`ㄱ`, `ㅏ`)과 호환 문자(`Ａ`, `①`)는 거부된다. 클라이언트가 NFKC로 먼저 정규화하므로 사용자가 전각으로 입력해도 `ABC`로 저장된다. 이 규칙을 바꾸려면 CHECK와 클라이언트 `src/lib/nickname.ts`를 함께 바꾼다.

> `nickname`에는 **NFKC 정규화 + 소문자** 비교키만 두고, 표시용 원문은 사용자가 입력한 그대로 저장한다(대소문자 표시 보존).

### 2-2. 신규 `public.clock_tower_best_records`

```sql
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
  constraint best_boss_id_check check (boss_id in ('chrono', 'gearknight', 'void')),
  constraint best_mode_check check (mode in ('normal', 'impossible', 'endless')),
  constraint best_difficulty_check check (difficulty in ('easy', 'normal', 'hard', 'impossible')),
  constraint best_metric_check check (metric in ('survival', 'clearTime')),
  constraint best_outcome_check check (outcome in ('victory', 'defeat')),
  constraint best_survival_ms_check check (survival_ms >= 0 and survival_ms <= 86400000),
  constraint best_cycle_check check (cycle between 1 and 999),
  constraint best_stage_check check (stage between 1 and 4),
  constraint best_hp_left_check check (hp_left between 0 and 5)
);

create index clock_tower_best_records_user_updated_idx
  on public.clock_tower_best_records (user_id, updated_at desc);
```

- 허용값은 **현재 게임 코드의 상수와 일치**한다(`src/game/types.ts`의 `BossId`·`Difficulty`, `src/lib/bestRecords.ts`의 `BestRecordMode`·`BestMetric`).
- `boss_id`에 `void`를 포함하는 이유: 신규 테이블이라 기존 제약과 충돌이 없고, 로컬 `bestRecords`는 이미 void 최고 기록을 저장한다. void **전투 기록**의 DB 저장은 여전히 B-09 승인 대기(`VOID_DB_ENABLED=false`)이며 이 계획서는 그 제약을 바꾸지 않는다.
- PK가 `(user_id, boss_id, mode, difficulty, metric)`이므로 **사용자·보스·모드·난이도·기준당 1행**만 존재한다. 로컬 36개 상한과 같은 의미다.
- `sync_id`는 “이 행을 마지막으로 갱신한 로컬 항목의 ID”로 남긴다. **재전송 식별은 2-2의 수신 기록 테이블이 담당**한다(아래).

### 2-3. 신규 `public.clock_tower_best_sync_receipts`

```sql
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
```

| 결정 | 이유 |
| --- | --- |
| 최고 기록 행과 분리 | 최고 기록이 갱신되면 `sync_id`가 바뀌므로, 한 행의 `sync_id`만으로는 **과거 요청의 재전송**을 식별할 수 없다 |
| PK `(user_id, sync_id)` | 같은 요청은 한 번만 처리된다. 서로 다른 항목에서 같은 `sync_id`를 써도 충돌하지 않는다 |
| `applied` | 요청이 “기록을 갱신했는지”를 남겨 진단에 쓴다(값 자체는 신뢰 판단에 쓰지 않음) |
| RLS + 정책 0개 + 권한 회수 | 클라이언트가 직접 읽거나 쓸 이유가 없다. RPC(소유자 권한)만 접근 |

**보존 기간**: 로컬 업로드는 브라우저당 최고 36건 + 갱신 때마다 1건이라 행 수가 작다. 초기에는 자동 삭제를 두지 않고, 180일이 지난 수신 기록을 지우는 선택 SQL을 운영 메모(8-1)에 둔다. 필요하면 별도 승인으로 cron을 붙인다.

### 2-4. 신규 뷰 `public.public_profiles`

```sql
create view public.public_profiles as
  select nickname, nickname_key from public.profiles;
```

- 닉네임 중복 사전 검사에 필요한 `nickname_key`만 공개한다. **UUID·생성/수정 시각은 노출하지 않는다.**
- 뷰는 기본값(`security_invoker = false`)으로 소유자 권한으로 실행되므로, `profiles`의 RLS(본인만 조회)와 별개로 “닉네임 목록”만 읽힌다. 이 노출은 의도된 것이다.
- 본인 프로필 조회(`loadMyProfile`)는 `profiles` 테이블을 직접 읽는다(아래 SELECT 정책이 본인 행만 허용).

### 2-5. `clock_tower_records` 변경

```sql
alter table public.clock_tower_records
  add column user_id uuid references auth.users (id) on delete cascade;

create index clock_tower_records_user_id_idx
  on public.clock_tower_records (user_id);
```

| 대상 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 컬럼 | 없음 | `user_id uuid` (NULL 허용, 기본값 없음) |
| 기존 147행 | — | `user_id = NULL` 유지 |
| 제약 | — | FK `clock_tower_records_user_id_fkey` |
| `boss_id`·`result` CHECK | — | **변경 없음** |
| 인덱스 | PK만 | `user_id` 인덱스 추가 |

### 2-6. 신규 함수·RPC

#### `public.is_reserved_nickname(text)`

```sql
create or replace function public.is_reserved_nickname(p_name text)
returns boolean
language sql
immutable
strict
as $$
  select lower(normalize(btrim(p_name), NFKC)) = any (array[
    -- 영문
    'admin', 'administrator', 'system', 'official', 'developer', 'moderator',
    'owner', 'staff', 'operator', 'clocktower', 'clock_tower', 'pickle',
    -- 한글
    '관리자', '운영자', '공식', '시스템', '개발자', '제작자', '피클', '클락타워', '시계탑'
  ]::text[]);
$$;
```

- **`nickname_key`와 같은 정규화(NFKC + lower)** 를 쓴다. 1판은 `lower(btrim())`만 써서 전각 문자(`ＰＩＣＫＬＥ`)를 다른 이름으로 볼 수 있었다.
- 완전 일치만 막는다(`피클맛` 같은 정상 닉네임을 막지 않기 위해). 사칭 변형은 7-2의 클라이언트 검사와 운영 중 신고로 보완한다.
- 테이블을 읽지 않는 순수 함수라 CHECK 제약에서 안전하게 쓸 수 있다.
- **금칙어 목록을 바꾸는 절차(반드시 지킬 것)**: PostgreSQL은 CHECK에 쓴 함수가 항상 같은 결과를 낸다고 가정하고 기존 행을 재검증하지 않는다. 따라서 ① `profiles_nickname_reserved_check` 제거 → ② 함수 수정 → ③ CHECK 재생성 → ④ 기존 행 재검증(`select ... where public.is_reserved_nickname(nickname)`) 순서로 한다.

#### `public.submit_best_record(...)`

```sql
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
as $$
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
$$;

revoke all on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) from public, anon;
grant execute on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) to authenticated;
```

| 결정 | 이유 |
| --- | --- |
| `security definer` + `search_path = ''` | RLS 우회 지점을 이 함수 하나로 좁히고, public 객체 이름 가로채기를 막는다. 모든 객체를 스키마까지 명시 |
| advisory **transaction** 잠금 2단 | “행이 없을 때”의 동시 업로드 경쟁과, 같은 sync_id가 다른 항목으로 동시에 오는 경우를 모두 막는다. 항상 sync_id → 기록 항목 순서로 잡아 교착을 피한다 |
| 수신 기록 선확인 + 선기록 | 응답 유실 후 재전송을 실제로 한 번만 적용하고, 같은 sync_id를 다른 내용으로 재사용하면 오류로 거부한다(P0-4, P0-E) |
| `user_id`를 인자로 받지 않음 | 클라이언트가 남의 UUID를 넣을 수 없게 `auth.uid()`만 사용 |
| `authenticated`에만 실행 권한, `public`·`anon` 회수 | 로그인 없는 호출 차단 |
| 의미 검증(clearTime→승리, endless→패배) | 게임 규칙과 어긋난 조합을 서버가 거부 |

### 2-7. RLS 정책 재설계 (전/후)

| 테이블 | 명령 | 변경 전 | 변경 후(A단계) | 대상 역할 | 결합 |
| --- | --- | --- | --- | --- | --- |
| profiles | SELECT | (테이블 없음) | `id = (select auth.uid())` | authenticated | permissive |
| profiles | INSERT | — | `with check (id = (select auth.uid()))` | authenticated | permissive |
| profiles | UPDATE | — | `using·with check (id = (select auth.uid()))` | authenticated | permissive |
| profiles | DELETE | — | 정책 없음(거부) | — | — |
| records | SELECT | `Anyone can read records` `using (true)` | `records_select_legacy_or_owner` `using (user_id is null or user_id = (select auth.uid()))` | anon, authenticated | permissive |
| records | INSERT | `Anyone can insert records` `with check (result in ...)` | `records_insert_owner` `with check (user_id = (select auth.uid()) and result in ('victory','defeat'))` **+ 기존 정책 유지(A단계)** | authenticated | permissive |
| records | INSERT | — | **`records_insert_owner_guard` `with check (((select auth.uid()) is null and user_id is null) or user_id = (select auth.uid()))`** | anon, authenticated | **RESTRICTIVE** |
| records | UPDATE·DELETE | 정책 없음 | 정책 없음(계속 거부) | — | — |
| best_records | SELECT | — | `user_id = (select auth.uid())` | authenticated | permissive |
| best_records | INSERT·UPDATE·DELETE | — | 정책 없음 → **RPC로만** | — | — |
| sync_receipts | 전체 | — | 정책 없음 → **RPC로만** | — | — |

**A단계 INSERT가 실제로 허용하는 조합** (permissive OR × restrictive AND)

| 요청자 | `user_id` 값 | 결과 |
| --- | --- | --- |
| 구버전 anon (세션 없음) | NULL | **허용** — 기존 정책(`result` 검사) + 보호 정책의 `auth.uid() IS NULL AND user_id IS NULL` |
| 익명 로그인 사용자 | 본인 UUID | **허용** — 새 소유자 정책 + 보호 정책 |
| 영구(이메일 연결) 사용자 | 본인 UUID | **허용** |
| 인증 사용자 | NULL | **거부** — 보호 정책 위반(공개 레거시 행을 임의로 만들 수 없음) |
| 인증 사용자 | 타인 UUID | **거부** — 보호 정책 위반 |
| anon | 임의 UUID | **거부** — 보호 정책 위반 |

**공통 원칙**

- Supabase 익명 로그인 사용자는 PostgreSQL **`anon` 역할이 아니라 `authenticated` 역할**로 접속하며 JWT에 `is_anonymous: true`가 붙는다. 정책은 역할만 보고, `is_anonymous`로 기록 저장을 막지 않는다.
- `auth.uid()`는 `(select auth.uid())`로 감싸 행마다 재평가되지 않게 한다(Supabase 권장 성능 패턴).
- permissive 정책은 OR 결합이므로, 기존 `using (true)` SELECT 정책을 **반드시 DROP**해야 개인 기록이 다른 사람에게 보이지 않는다.
- `profiles`에는 이메일·전화번호 등 개인정보를 저장하지 않는다. 닉네임만 공개 정보로 둔다.

### 2-8. 권한(GRANT) 최소화

```sql
-- profiles: 본인 행만 직접 조회. 공개 닉네임 조회는 public_profiles 뷰로.
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

-- 공개 닉네임 뷰
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated;

-- records: 읽기·추가만. 수정·삭제 권한은 회수.
revoke all on public.clock_tower_records from public, anon, authenticated;
grant select, insert on public.clock_tower_records to anon, authenticated;

-- best_records: 직접 쓰기 금지. 조회만.
revoke all on public.clock_tower_best_records from public, anon, authenticated;
grant select on public.clock_tower_best_records to authenticated;

-- sync_receipts: 클라이언트 접근 전면 차단
revoke all on public.clock_tower_best_sync_receipts from public, anon, authenticated;
```

- B단계에서 records의 anon INSERT 권한을 회수한다(`revoke insert on public.clock_tower_records from anon`). A단계에서는 구버전 브라우저가 계속 저장할 수 있도록 남긴다.
- `public.is_reserved_nickname(text)`의 실행 권한은 **회수하지 않는다.** CHECK 제약이 INSERT 시점에 그 사용자 권한으로 함수를 호출하므로, 회수하면 닉네임 저장이 실패한다. 이 함수는 테이블을 읽지 않는 순수 함수라 `/rpc` 노출 위험이 없다(운영 메모 8-1).

### 2-9. 익명 사용자 운영 방침 (CASCADE와 정리)

- 익명 사용자는 `auth.users`에 영구 행으로 남고 자동 삭제되지 않는다. **삭제 cron은 초기 도입하지 않는다.**
- `on delete cascade`를 쓰기 때문에, 향후 익명 사용자 정리 기능을 넣으면 그 사용자의 **개인 전투 기록·최고 기록·수신 기록도 함께 삭제**된다. 이 점을 고려해 정리 기능은 별도 계획서로 승인받는다.
- `set null`을 쓰지 않는 이유: 삭제된 사용자의 개인 기록이 `user_id IS NULL`이 되어 **모든 방문자에게 공개(레거시)로 바뀌기** 때문이다.
- 무료 플랜 MAU 5만에 포함된다. 같은 사용자 ID는 월 1회로 계산되고, PC·휴대폰은 서로 다른 사용자로 각각 계산된다. 접속 1회당 `signInAnonymously()`를 한 번만 호출한다.
- 익명 로그인은 IP당 시간당 30회 제한(대시보드에서 조정 가능)이 있다.

---

## 3. 기존 데이터에 미치는 영향

### 3-1. `clock_tower_records` 147행

| 구분 | 처리 | 결과 |
| --- | --- | --- |
| 기존 147행 | `add column user_id`(NULL 허용, 기본값 없음)만 수행 — **UPDATE·DELETE 없음** | 값·건수 그대로 |
| 신규 행(로그인 전/구버전) | `user_id` 없이 INSERT | `user_id = NULL` → 레거시와 같이 동작(A단계까지) |
| 신규 행(익명 세션) | `user_id = auth.uid()`로 INSERT | 본인 기록으로 조회됨 |

- **기존 147행을 특정 사용자에게 귀속시키는 것은 불가능하다.** 현재 DB에 작성자 정보가 없기 때문이며, 임의 추정·배정하지 않는다.
- 컬럼 추가만으로는 기존 행의 값·지문이 변하지 않는다. 7-1에서 실행 전후 지문을 비교한다.

### 3-2. 화면 동작 변화

| 화면 | 현재 | A단계 이후 |
| --- | --- | --- |
| 최근 전투 기록(8건) | 모든 방문자의 최신 8건 | **내 기록 + 레거시(NULL) 기록** 중 최신 8건 |
| 레거시 표시 | 구분 없음 | `user_id IS NULL` 행에 “공용” 표시(코드 N3-05) |
| 다른 사람 기록 | 보임 | **보이지 않음** |

- “전체 최근 기록”은 사라지고 “내 기록 + 지난 공용 기록”이 된다. 개인정보 최소화를 위한 의도된 변화이며, 전체 랭킹은 별도 승인 후 만든다.
- A단계는 정책 교체만 하므로 구버전 클라이언트도 **오류 없이** 동작한다(조회 결과만 달라짐). `fetchRecords()` 실패 시에도 화면은 오류 문구만 표시하고 게임 진행은 막지 않는다.

### 3-3. 로컬 `bestRecords`와 기기 간 한계

- 로컬 기록은 **삭제하지 않는다.** 첫 로그인 후 `pendingSyncEntries()` → RPC 업로드 → 성공한 항목만 `markSynced()`.
- 업로드 실패 시 로컬은 그대로 두고 `synced=false`를 유지한다(재시도).
- **한계(명시)**: PC 브라우저 A와 휴대폰 브라우저 B는 서로 다른 익명 계정이다. 이메일 연결 전에는 두 계정의 기록이 자동으로 합쳐지지 않는다. 이메일을 연결해도 **이미 만들어진 다른 기기의 익명 계정과 자동 병합되지는 않는다**(병합은 N3-05 후속). 초기 사용자 안내 문구에 이 점을 적는다.

---

## 4. 백업 방법과 확인 결과

### 4-1. 원칙

1. Free 플랜은 **자동 백업이 없다.** 그래서 스냅숏 테이블 + 파일 내려받기를 둘 다 한다.
2. 스냅숏은 **불변**으로 유지한다. 롤백·복구에 쓰더라도 원본처럼 수정하지 않는다.
3. 스냅숏 테이블은 API에 노출하지 않는다(RLS 켜고 정책 0개 + 권한 회수).
4. 파일 내려받기는 저장소 밖(로컬 `downloads/db-backup/`)에 보관하고, **다시 읽어 건수를 확인**한 뒤에만 진행한다.
5. 지문(md5)은 **변경 감지용**으로만 쓴다(인증·보안 용도 아님).

### 4-2. 스냅숏 테이블 (2026-12-12 생성 완료)

A단계 사전 백업으로 다음 스냅숏을 **이미 생성**했다. 재생성하거나 덮어쓰지 않는다.

- 테이블: `public.clock_tower_records_backup_auth_20261212`
- 생성 시점: 2026-12-12 (KST)
- 원본 행 수: 147
- 백업 행 수: 147
- 원본·백업 지문: `fb79f40620544dde217528db26d2e708`
- RLS: 활성화 / 정책 0개 / anon SELECT false / authenticated SELECT false

```sql
-- 읽기 전용 재검증
select 'live' as source, count(*) as rows, md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' || hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id)) as fingerprint from public.clock_tower_records
union all
select 'backup' as source, count(*) as rows, md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' || hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id)) as fingerprint from public.clock_tower_records_backup_auth_20261212;
```

### 4-3. 파일 백업

- 사용자가 업로드한 `clock_tower_records_rows.csv`: 147행 × 6열, NULL 0건, 중복 ID 0건.
- 보스별 행 수: Chrono 82, Gear Knight 64, Void 1.
- 파일의 로컬 보관 위치는 사용자 측에서 관리한다. 확인하지 못한 로컬 경로는 기재하지 않는다.
- 이 CSV는 보조 백업이며, 데이터 복구 시에는 보호 스냅숏을 우선 사용한다.
- `docs/DB_MIGRATION_PLAN.md`의 Void용 백업과 이번 스냅숏은 별개 시점·목적.

### 4-4. 신규 객체 백업

- `profiles`·`clock_tower_best_records`·`clock_tower_best_sync_receipts`·`public_profiles`는 신규라 기존 데이터가 없다. 이 문서의 DDL(2-1~2-6)이 원본이므로 저장소 커밋으로 이력이 남는다.
- A단계 실행 직후 세 테이블·뷰·함수 정의를 다시 확인해 7-1 결과에 붙인다.

### 4-5. 앱 폴백 (데이터 손실 방지)

- 인증이 꺼져 있거나 실패하면: 서버 저장을 시도하지 않고 **로컬 `bestRecords`만** 사용한다(현재와 동일).
- 서버 INSERT가 실패하면: 전투 기록 화면에 안내만 하고 게임은 계속된다. 로컬 최고 기록은 유지된다.
- **구버전 클라이언트의 실제 처리(코드 확인, 2026-12-11)**: `saveRecord()` 호출 5곳(크로노·기어 나이트·보이드)이 모두 `.catch(() => {})`이고, `fetchRecords()` 실패는 화면 오류 문구만 표시한다. 따라서 B단계로 INSERT가 거부되어도 **게임 진행은 멈추지 않는다**(다만 그 기록은 서버에 남지 않는다).
- 위 코드 확인은 “게임이 멈추지 않는다”는 근거이며, “기록이 저장된다”는 근거가 아니다. B단계 전 실기기 확인(7-0)을 생략하지 않는다.

---

## 5. 마이그레이션 SQL

> 아래 SQL은 **승인 후에만** 실행한다. 실행 전 4-2 백업과 5-0 사전 검증, 5-3 리허설을 먼저 한다.

### 5-0. 사전 검증 (DB 버전·생성 컬럼 가능 여부)

```sql
show server_version;       -- 기대: 13 이상 (normalize() 함수 필요)
show server_encoding;      -- 기대: UTF8
```

- 두 값이 기대와 다르면 **A단계를 중단**한다. 버전·인코딩은 자동 판정하지 않고 눈으로 확인한다(체크리스트).

```sql
-- 생성 컬럼 표현식이 이 DB에서 실제로 만들어지는지 확인(데이터는 남지 않는다)
begin;
create temp table nickname_probe (
  nickname text,
  nickname_key text generated always as (lower(normalize(nickname, NFKC))) stored
);
insert into nickname_probe (nickname) values ('Player');
select nickname, nickname_key from nickname_probe;  -- 기대: Player / player
rollback;
```

- 위 테스트가 실패하면 **A단계를 중단**하고 `nickname_key`를 생성 컬럼 대신 “클라이언트가 계산해 넣고 BEFORE 트리거로 강제”하는 방식으로 3판을 쓴다.
- 여기서 실패해도 DB에는 아무것도 남지 않는다.

### 5-1. A단계 — 구조 확장 + 정책 교체 (open INSERT 유지)

```sql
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

-- ⑤ 최고 기록 RPC (2-6의 submit_best_record 정의를 그대로 실행)
--    ... submit_best_record 본문 ...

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
  -- 기존 147행 보존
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
```

> ⑤의 RPC 본문은 2-6의 `create or replace function public.submit_best_record(...)`와 `revoke`/`grant`를 **그대로 붙여넣는다**(문서 중복을 피하려고 여기서는 생략 표기).

### 5-2. B단계 — 기존 open INSERT 정책 제거

전제: 새 클라이언트가 배포되어 `user_id`가 채워진 행이 실제로 쌓였고, 7-0의 실기기 체크리스트를 통과했을 것.

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

do $$
declare
  v_owned int;
  v_policy int;
begin
  -- ① 새 클라이언트가 실제로 소유자 기록을 쓰고 있는지
  select count(*) into v_owned from public.clock_tower_records where user_id is not null;
  if v_owned = 0 then
    raise exception '중단: user_id가 채워진 기록이 0건입니다. 새 클라이언트 배포·검증 후 실행하세요.';
  end if;

  -- ② 제거 대상 정책이 정확히 1개 존재
  select count(*) into v_policy from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records'
     and policyname = 'Anyone can insert records' and cmd = 'INSERT';
  if v_policy <> 1 then
    raise exception '중단: Anyone can insert records 정책을 찾지 못했습니다(%).', v_policy;
  end if;

  raise notice 'B단계 사전 확인: 소유자 기록 %건', v_owned;
end $$;

drop policy "Anyone can insert records" on public.clock_tower_records;
revoke insert on public.clock_tower_records from anon;

do $$
declare
  v_policies int;
begin
  -- B단계는 3개(select 1 + insert permissive 1 + insert restrictive 1)
  select count(*) into v_policies from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policies <> 3 then
    raise exception '실패: 정책 수가 3개가 아닙니다(%개).', v_policies;
  end if;
  if exists (select 1 from pg_policies
              where schemaname = 'public' and tablename = 'clock_tower_records'
                and policyname = 'Anyone can insert records') then
    raise exception '실패: 기존 INSERT 정책이 남아 있습니다.';
  end if;
  if has_table_privilege('anon', 'public.clock_tower_records', 'INSERT') then
    raise exception '실패: anon에 INSERT 권한이 남아 있습니다.';
  end if;
  raise notice 'B단계 완료: open INSERT 제거';
end $$;

commit;
```

### 5-3. 실행 전 리허설

이 환경에는 PostgreSQL 서버가 없어 SQL을 실제로 파싱·실행해 보지 못했다. 운영 DB에 바로 적용하지 않고, 승인 후 아래 순서로 리허설한다.

1. **백업 먼저(4-2, 4-3)** — 리허설도 테이블 잠금과 DDL을 발생시키므로 백업 없이 하지 않는다.
2. **5-0 사전 검증** — 서버 버전·인코딩·생성 컬럼 테스트. 실패하면 중단하고 3판.
3. **A단계 리허설** — 5-1 SQL의 마지막 `commit;`을 `rollback;`으로 바꿔 실행한다. 오류 없이 `NOTICE`까지 나오면 구문·사전조건·사후검증이 동작한 것이다.
   - 실행 후 확인: `user_id` 없음, 신규 테이블·뷰 없음, 정책 2개(`Anyone can ...`), 행 수·지문 실행 전과 동일.
4. **B단계 리허설** — A단계 적용 후 소유자 기록이 1건 이상 생긴 상태에서 5-2의 `commit;`을 `rollback;`으로 실행한다.
5. **실제 적용** — 리허설 성공은 적용 승인이 아니다. 결과를 확인한 뒤 승찬님이 승인란을 체크하면 그대로 실행한다.

---

## 6. 실패 시 롤백 방법

### 6-1. A단계 롤백 (구조 + 정책)

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

-- ① 새 정책 3개 제거, 기존 SELECT 정책 복원
drop policy if exists "records_select_legacy_or_owner" on public.clock_tower_records;
drop policy if exists "records_insert_owner" on public.clock_tower_records;
drop policy if exists "records_insert_owner_guard" on public.clock_tower_records;
create policy "Anyone can read records"
  on public.clock_tower_records for select to anon, authenticated using (true);

-- ② 신규 객체 제거 (의존 순서)
drop function if exists public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer);
drop view if exists public.public_profiles;
drop table if exists public.clock_tower_best_sync_receipts;
drop table if exists public.clock_tower_best_records;
drop table if exists public.profiles;
drop function if exists public.is_reserved_nickname(text);

-- ③ 소유자 컬럼 제거 (행은 그대로, user_id 값만 사라진다)
alter table public.clock_tower_records drop column if exists user_id;

-- ④ 검증: 행이 줄지 않았는지, 정책이 2개로 돌아왔는지
do $$
declare
  v_rows int;
  v_policies int;
begin
  select count(*) into v_rows from public.clock_tower_records;
  if v_rows < 147 then
    raise exception '중단: 롤백 후 행이 %건입니다(147건 이상이어야 함).', v_rows;
  end if;
  select count(*) into v_policies from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policies <> 2 then
    raise exception '중단: 롤백 후 정책이 %개입니다(2개여야 함).', v_policies;
  end if;
  raise notice 'A단계 롤백 완료: %행, 정책 2개', v_rows;
end $$;

-- ⑤ PostgREST 스키마 캐시 갱신(테이블·뷰·함수 제거 반영)
notify pgrst, 'reload schema';

commit;
```

- `user_id` 컬럼을 지우면 **A단계 이후 쌓인 소유자 기록은 레거시(NULL) 기록처럼 남는다**(행 자체는 삭제되지 않음). 데이터 손실 없이 “소유자 정보만” 사라진다.
- 닉네임·최고 기록 서버 데이터는 `profiles`·`best_records`·`sync_receipts`가 사라지므로 없어진다. **롤백 전에 필요하면 별도 스냅숏**을 뜬다.

### 6-2. B단계 롤백

```sql
begin;
lock table public.clock_tower_records in access exclusive mode;
create policy "Anyone can insert records"
  on public.clock_tower_records for insert to anon, authenticated
  with check (result in ('victory','defeat'));
grant insert on public.clock_tower_records to anon;
commit;
```

- B단계 롤백은 게임 기록 저장 장애에 대한 **임시 복구 수단**이다. 보안 취약점(B-08)이 다시 활성화되므로 장기간 유지하지 않고, 원인을 고친 뒤 B단계를 재적용한다.

### 6-3. 데이터 복구가 필요할 때

- 기존 147행은 DDL로 변하지 않으므로(3-1) 통상 6-1만으로 충분하다.
- 원본 테이블이 손상된 경우에만 스냅숏에서 되돌린다.

```sql
insert into public.clock_tower_records (id, result, maze_seconds, hp_left, created_at, boss_id)
select b.id, b.result, b.maze_seconds, b.hp_left, b.created_at, b.boss_id
  from public.clock_tower_records_backup_auth_20261212 b
 where not exists (select 1 from public.clock_tower_records l where l.id = b.id);
```

- 최악의 경우 4-3 파일 사본을 사용한다.
- 롤백 후 앱은 `AUTH_ENABLED=false`(현재 값)로 두면 승인 전 동작(게스트 + 로컬 기록)으로 즉시 돌아간다. 코드 수정 불필요.

---

## 7. 적용 후 검증 방법

### 7-0. B단계 전 실기기 체크리스트 (수동, 생략 불가)

B단계는 “구버전 호환성 종료” 선언이므로, SQL 조건(소유자 기록 ≥ 1)만으로 실행하지 않는다.

- [ ] PC 새로고침 후 게임 1판 → 전투 기록이 `user_id`와 함께 저장됨
- [ ] 휴대폰 브라우저에서 1판 → 동일하게 저장됨
- [ ] 익명 세션 유지(새로고침·브라우저 재시작 후에도 같은 user_id)
- [ ] 닉네임 설정·조회 성공, 중복 닉네임 거부
- [ ] 레거시(공용) 기록이 계속 조회됨
- [ ] 로컬 최고 기록 동기화 성공(`pendingSyncEntries` → 0건)
- [ ] **구버전 캐시**(이전 배포본)로 게임 진행 → 오류 없이 끝까지 플레이(기록은 서버에 안 남아도 됨)
- [ ] 다른 계정의 개인 기록이 조회되지 않음
- [ ] 익명 로그인 실패(네트워크 차단) 상태에서 게임이 정상 진행됨

### 7-1. SQL 검증 (A단계 직후)

| # | 확인 | 기대 |
| --- | --- | --- |
| 1 | `select count(*) from public.clock_tower_records;` | 실행 전과 동일(이번 계획 시점 147) |
| 2 | `select count(*) from public.clock_tower_records where user_id is null;` | 1번과 동일 |
| 3 | `select count(*) from public.clock_tower_records where user_id is not null;` | A단계 직후 0 |
| 4 | `select policyname, cmd, permissive from pg_policies where tablename='clock_tower_records' order by policyname;` | 4행: `Anyone can insert records`(INSERT, true), `records_insert_owner`(INSERT, true), `records_insert_owner_guard`(INSERT, **false**), `records_select_legacy_or_owner`(SELECT, true) |
| 5 | `select relrowsecurity from pg_class where oid in ('public.profiles'::regclass,'public.clock_tower_best_records'::regclass,'public.clock_tower_best_sync_receipts'::regclass);` | 모두 `true` |
| 6 | `select has_table_privilege('anon','public.clock_tower_best_sync_receipts','SELECT');` | `false` |
| 7 | `select proname, prosecdef, proconfig from pg_proc where proname='submit_best_record';` | `prosecdef=true`, `proconfig={search_path=""}` |
| 5-0 서버 버전·인코딩 | (5-0에서 확인) `server_version` 13 이상·`server_encoding` UTF8, 생성 컬럼 테스트가 `player` 반환 |
| 8 | `select * from public.public_profiles limit 1;` | 오류 없음(A단계 직후 0행). **권한 검증은 anon·authenticated 클라이언트에서 각각** 수행: `profiles` 직접 조회는 anon 거부·인증 사용자는 본인 행만, 뷰는 둘 다 조회 가능 |
| 9 | 필요 시 테이블·뷰·함수 정의 백업 | `pg_dump`/`\df+` 결과를 10장에 보관 |

**제약·함수 동작 테스트** (모두 `begin; … rollback;` 안에서 실행 — 실제 데이터를 남기지 않는다)

```sql
begin;

-- ① 실제 auth.users에 있고 profiles가 없는 사용자를 골라 CHECK를 검증한다.
--    (gen_random_uuid()를 쓰면 FK에서 먼저 실패해 CHECK를 검증하지 못한다)
do $$
declare
  v_uid uuid;
begin
  select u.id into v_uid
    from auth.users u
    left join public.profiles p on p.id = u.id
   where p.id is null
   limit 1;

  if v_uid is null then
    raise exception '테스트 불가: profiles가 없는 auth.users가 없습니다. 익명 로그인을 먼저 켜고 1회 접속하세요.';
  end if;

  -- 금칙어: CHECK 위반이어야 한다
  begin
    insert into public.profiles (id, nickname) values (v_uid, '피클');
    raise exception '테스트 실패: 금칙어가 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 금칙어 거부(%)', sqlerrm;
  end;

  -- 길이: CHECK 위반이어야 한다(앞선 INSERT가 실패해 행이 없으므로 UPDATE가 아니라 INSERT로 검사)
  begin
    insert into public.profiles (id, nickname) values (v_uid, 'A');
    raise exception '테스트 실패: 1자 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 1자 거부(%)', sqlerrm;
  end;

  begin
    insert into public.profiles (id, nickname) values (v_uid, repeat('가', 17));
    raise exception '테스트 실패: 17자 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 17자 거부(%)', sqlerrm;
  end;

  begin
    insert into public.profiles (id, nickname) values (v_uid, 'Player 123');
    raise exception '테스트 실패: 공백 포함 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 공백 거부(%)', sqlerrm;
  end;

  -- 정상 닉네임: 통과해야 한다
  insert into public.profiles (id, nickname) values (v_uid, '테스트기사');
  raise notice 'OK: 정상 닉네임 저장';
end $$;

-- ② 금칙어 함수 정규화
select public.is_reserved_nickname('피클')      as reserved_kr,      -- true
       public.is_reserved_nickname('ＰＩＣＫＬＥ') as reserved_fullwidth, -- true (NFKC)
       public.is_reserved_nickname('피클맛')     as allowed_partial;  -- false

-- ③ 닉네임 키 동등성
select lower(normalize('Player', NFKC)) = lower(normalize('PLAYER', NFKC));  -- true

rollback;
```

> 익명 사용자로 실제 INSERT·RPC를 검증하려면 대시보드에서 익명 로그인을 켠 뒤 앱에서 세션을 만든 상태로 확인한다(7-2).

### 7-2. 클라이언트 시나리오 (A단계 + 클라이언트 배포 후)

| # | 시나리오 | 기대 |
| --- | --- | --- |
| 1 | 닉네임 없이 접속 → 1판 플레이 | 게임 정상, 전투 기록이 `user_id`와 함께 저장 |
| 2 | 설정에서 닉네임 `크로노기사` 저장 | `profiles` 1행, `nickname_key='크로노기사'` |
| 3 | 다른 브라우저에서 `크로노기사` 저장 시도 | “이미 사용 중인 닉네임이에요” (23505) |
| 4 | `ＣＲＯＮＯ`/`crono` 등 전각·대소문자 변형 | 같은 키로 판정되어 거부 |
| 5 | `피클`, `admin` | “사용할 수 없는 닉네임이에요” |
| 6 | 1자 / 17자 / 공백 / `!` | 각 오류 문구 |
| 7 | 로컬 최고 기록 3개 보유 → 첫 로그인 | `clock_tower_best_records` 3행, `sync_receipts` 3행, `synced=true` |
| 8 | 같은 `syncId` 재전송 | `sync_receipts` 행 수 그대로(멱등), 오류 없음 |
| 9 | 휴대폰에서 7보다 좋은 기록 | 서버 1행이 더 좋은 값으로 갱신, 나쁜 기록은 무시 |
| 10 | 동시 업로드(PC 100초·휴대폰 80초) | 최종 100초 유지(advisory lock) |
| 11 | 다른 계정으로 조회 | 7~10의 기록이 보이지 않음 |
| 12 | 네트워크 차단 후 플레이 | 게임 정상, 로컬 저장, `synced=false` 유지 |
| 13 | 새로고침·브라우저 재시작 | 로그인 유지(세션 지속) |
| 14 | PC/휴대폰 익명 계정 | 서로 다른 사용자임을 안내 문구로 표시(자동 병합 없음) |

### 7-3. 데이터 보존 비교표 (배포 전/후)

| 항목 | 배포 전 | 배포 후(A) | 배포 후(B) |
| --- | --- | --- | --- |
| 총 행 수 | 147 | 147 + 신규 | 동일 |
| `user_id IS NULL` | 해당 없음(컬럼 없음) | 147 | 147 |
| 소유자 기록 | — | ≥ 0 (화면 검증 후 ≥ 1) | ≥ 1 |
| 레거시 지문(md5) | 4-2 값 | 동일해야 함 | 동일해야 함 |
| records 정책 수 | 2 | **4** | **3** |
| 신규 테이블 | — | profiles / best_records / sync_receipts | 동일 |

---

## 8. 배포·적용 순서 (무중단)

| 순서 | 작업 | DB 변경 | 되돌리기 |
| --- | --- | --- | --- |
| 0 | 이 계획서 승인(6장까지 읽고 체크) | 없음 | — |
| 1 | 대시보드에서 익명 로그인 켜기 | 없음(설정) | 끄기 |
| 2 | 4-2·4-3 백업, 5-0 사전 검증, 5-3 A단계 리허설 | 리허설만 | 자동 롤백 |
| 3 | **A단계 실행**(5-1) | 있음 | 6-1 |
| 4 | 클라이언트 배포: `AUTH_ENABLED=true` → 익명 세션 + 닉네임 UI + 최고 기록 동기화(`BEST_SYNC_ENABLED=true`) | 없음 | 플래그 `false` 재배포 |
| 5 | 7-2 시나리오 + **7-0 실기기 체크리스트** | 없음 | — |
| 6 | **B단계 실행**(5-2) — 7-0 통과 후 | 있음 | 6-2 |
| 7 | 7-1·7-2 재확인, 로드맵·CHANGELOG 갱신 | 없음 | — |

- 4단계의 클라이언트는 **A단계 이전에 배포하면 안 된다**(`user_id` 컬럼이 없어 INSERT가 실패).
- 6단계는 7-0 체크리스트를 통과한 뒤에만 한다. “하루 지났다”는 이유로 실행하지 않는다.
- GitHub Pages는 배포가 즉시 전파되지 않을 수 있으므로, 캐시된 구버전이 남아 있는지 실제로 확인한다.

### 8-1. 운영 메모

| 항목 | 내용 |
| --- | --- |
| PostgREST 캐시 | A단계에서 `notify pgrst, 'reload schema'` 실행. 새 RPC 호출이 `PGRST202`로 실패하면 이 알림을 다시 보낸다 |
| RPC 노출 | `submit_best_record`는 `authenticated`만 실행 가능. `is_reserved_nickname`은 CHECK 때문에 실행 권한을 유지하며, 테이블을 읽지 않는 순수 함수다 |
| sync 수신 기록 정리(선택) | `delete from public.clock_tower_best_sync_receipts where received_at < now() - interval '180 days';` — 초기에는 자동화하지 않는다 |
| MAU | 대시보드 → Usage에서 익명 사용자 증가를 월 1회 확인. 5만에 가까워지면 익명 로그인 남용 방지(Turnstile 등)를 별도 승인 |
| 계정 정리 | 익명 사용자 삭제 cron은 도입하지 않는다(2-9). 도입 시 CASCADE로 개인 기록도 삭제됨을 전제로 별도 승인 |

---

## 9. 이 계획서에서 확정하지 않은 것 (승인 전 확인 필요)

1. **익명 로그인 악용 방지**: Turnstile/CAPTCHA를 켤지. 켜면 게임 접속에 추가 단계가 생기므로 초기에는 끄고, IP당 30회/시간 제한만 두는 것을 권장.
2. **닉네임 변경 횟수 제한**: 초기에는 제한 없음(악용 사례 확인 후).
3. **계정 병합(N3-05)**: PC·휴대폰의 서로 다른 익명 계정을 합치는 절차·UI. 이번 범위 밖.
4. **익명 사용자 정리 정책**: 삭제 기준(예: 180일 미접속)과 cron. 초기 미도입.
5. **전체 랭킹 공개**: 닉네임·기록 공개 범위. 개인정보 최소화 원칙상 별도 승인 필요.
6. **매직링크 이메일 설정**(SMTP·템플릿): N3-04에서 다룬다.

---

## 10. 실행 기록 (승인 후 채움)

| 항목 | 값 |
| --- | --- |
| 5-0 서버 버전·인코딩·생성 컬럼 테스트 | ______________________________ |
| 백업 스냅숏 행 수·지문 | ______________________________ |
| 파일 백업 경로·행 수 | ______________________________ |
| A단계 실행 시각·결과 | ______________________________ |
| A단계 후 총 행 수 / 레거시 / 소유자 / 정책 수 | ______ / ______ / ______ / ______ |
| 7-0 체크리스트 통과일 | ______________________________ |
| B단계 실행 시각·결과 | ______________________________ |
| 특이사항 | ______________________________ |

---

## 11. 검수 이력

| 차수 | 판정 | 주요 지적 | 반영 |
| --- | --- | --- | --- |
| 1차 (2026-12-11, 1판) | **수정 필요(승인 보류)** | P0 9건: RESTRICTIVE 보호, RPC 동시성, search_path, syncId 멱등, isBetter 일치, FK 테스트, PostgREST 캐시, PUBLIC 권한, B단계 구버전 검증 | 2판에서 전부 반영 |
| 2차 (2026-12-11, 2판) | **추가 수정 필요(통과 보류)** | P0 4건: 보호 정책의 인증 사용자 NULL 허용, 같은 sync_id의 항목 간 경쟁, `::regclass` 사전 검사 오류, 7-1 UPDATE 테스트 미검증. P1: 롤백 후 캐시 갱신 | 3판에서 전부 반영 |
| 3차 (2026-12-11, 3판) | **P0 1건 남음** | 같은 sync_id가 다른 요청 내용으로 재사용되면 내용 일치 검증 없이 조용히 건너뜀 | 4판에서 반영 |
| 4차 (2026-12-11, 4판) | **조건부 통과** — “수신 기록 네 컬럼이 모두 NOT NULL이면 4판 통과 가능, 아니면 `IS DISTINCT FROM` 사용 권장” | 비교를 `IS DISTINCT FROM`으로 바꿔 조건 없이 통과하도록 반영(컬럼은 NOT NULL). 남은 P0 없음 | 4판에 반영 완료 |

- 검토 스레드: https://chatgpt.com/c/6b1b3cbe-38c0-83ee-a812-60164f018a50
::text))$) then
    raise exception '중단: 현재 boss_id CHECK가 확인된 slug 정규식과 다릅니다.';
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

-- ⑤ 최고 기록 RPC (2-6의 submit_best_record 정의를 그대로 실행)
--    ... submit_best_record 본문 ...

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
  -- 기존 147행 보존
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
```

> ⑤의 RPC 본문은 2-6의 `create or replace function public.submit_best_record(...)`와 `revoke`/`grant`를 **그대로 붙여넣는다**(문서 중복을 피하려고 여기서는 생략 표기).

### 5-2. B단계 — 기존 open INSERT 정책 제거

전제: 새 클라이언트가 배포되어 `user_id`가 채워진 행이 실제로 쌓였고, 7-0의 실기기 체크리스트를 통과했을 것.

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

do $$
declare
  v_owned int;
  v_policy int;
begin
  -- ① 새 클라이언트가 실제로 소유자 기록을 쓰고 있는지
  select count(*) into v_owned from public.clock_tower_records where user_id is not null;
  if v_owned = 0 then
    raise exception '중단: user_id가 채워진 기록이 0건입니다. 새 클라이언트 배포·검증 후 실행하세요.';
  end if;

  -- ② 제거 대상 정책이 정확히 1개 존재
  select count(*) into v_policy from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records'
     and policyname = 'Anyone can insert records' and cmd = 'INSERT';
  if v_policy <> 1 then
    raise exception '중단: Anyone can insert records 정책을 찾지 못했습니다(%).', v_policy;
  end if;

  raise notice 'B단계 사전 확인: 소유자 기록 %건', v_owned;
end $$;

drop policy "Anyone can insert records" on public.clock_tower_records;
revoke insert on public.clock_tower_records from anon;

do $$
declare
  v_policies int;
begin
  -- B단계는 3개(select 1 + insert permissive 1 + insert restrictive 1)
  select count(*) into v_policies from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policies <> 3 then
    raise exception '실패: 정책 수가 3개가 아닙니다(%개).', v_policies;
  end if;
  if exists (select 1 from pg_policies
              where schemaname = 'public' and tablename = 'clock_tower_records'
                and policyname = 'Anyone can insert records') then
    raise exception '실패: 기존 INSERT 정책이 남아 있습니다.';
  end if;
  if has_table_privilege('anon', 'public.clock_tower_records', 'INSERT') then
    raise exception '실패: anon에 INSERT 권한이 남아 있습니다.';
  end if;
  raise notice 'B단계 완료: open INSERT 제거';
end $$;

commit;
```

### 5-3. 실행 전 리허설

이 환경에는 PostgreSQL 서버가 없어 SQL을 실제로 파싱·실행해 보지 못했다. 운영 DB에 바로 적용하지 않고, 승인 후 아래 순서로 리허설한다.

1. **백업 먼저(4-2, 4-3)** — 리허설도 테이블 잠금과 DDL을 발생시키므로 백업 없이 하지 않는다.
2. **5-0 사전 검증** — 서버 버전·인코딩·생성 컬럼 테스트. 실패하면 중단하고 3판.
3. **A단계 리허설** — 5-1 SQL의 마지막 `commit;`을 `rollback;`으로 바꿔 실행한다. 오류 없이 `NOTICE`까지 나오면 구문·사전조건·사후검증이 동작한 것이다.
   - 실행 후 확인: `user_id` 없음, 신규 테이블·뷰 없음, 정책 2개(`Anyone can ...`), 행 수·지문 실행 전과 동일.
4. **B단계 리허설** — A단계 적용 후 소유자 기록이 1건 이상 생긴 상태에서 5-2의 `commit;`을 `rollback;`으로 실행한다.
5. **실제 적용** — 리허설 성공은 적용 승인이 아니다. 결과를 확인한 뒤 승찬님이 승인란을 체크하면 그대로 실행한다.

---

## 6. 실패 시 롤백 방법

### 6-1. A단계 롤백 (구조 + 정책)

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

-- ① 새 정책 3개 제거, 기존 SELECT 정책 복원
drop policy if exists "records_select_legacy_or_owner" on public.clock_tower_records;
drop policy if exists "records_insert_owner" on public.clock_tower_records;
drop policy if exists "records_insert_owner_guard" on public.clock_tower_records;
create policy "Anyone can read records"
  on public.clock_tower_records for select to anon, authenticated using (true);

-- ② 신규 객체 제거 (의존 순서)
drop function if exists public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer);
drop view if exists public.public_profiles;
drop table if exists public.clock_tower_best_sync_receipts;
drop table if exists public.clock_tower_best_records;
drop table if exists public.profiles;
drop function if exists public.is_reserved_nickname(text);

-- ③ 소유자 컬럼 제거 (행은 그대로, user_id 값만 사라진다)
alter table public.clock_tower_records drop column if exists user_id;

-- ④ 검증: 행이 줄지 않았는지, 정책이 2개로 돌아왔는지
do $$
declare
  v_rows int;
  v_policies int;
begin
  select count(*) into v_rows from public.clock_tower_records;
  if v_rows < 147 then
    raise exception '중단: 롤백 후 행이 %건입니다(147건 이상이어야 함).', v_rows;
  end if;
  select count(*) into v_policies from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policies <> 2 then
    raise exception '중단: 롤백 후 정책이 %개입니다(2개여야 함).', v_policies;
  end if;
  raise notice 'A단계 롤백 완료: %행, 정책 2개', v_rows;
end $$;

-- ⑤ PostgREST 스키마 캐시 갱신(테이블·뷰·함수 제거 반영)
notify pgrst, 'reload schema';

commit;
```

- `user_id` 컬럼을 지우면 **A단계 이후 쌓인 소유자 기록은 레거시(NULL) 기록처럼 남는다**(행 자체는 삭제되지 않음). 데이터 손실 없이 “소유자 정보만” 사라진다.
- 닉네임·최고 기록 서버 데이터는 `profiles`·`best_records`·`sync_receipts`가 사라지므로 없어진다. **롤백 전에 필요하면 별도 스냅숏**을 뜬다.

### 6-2. B단계 롤백

```sql
begin;
lock table public.clock_tower_records in access exclusive mode;
create policy "Anyone can insert records"
  on public.clock_tower_records for insert to anon, authenticated
  with check (result in ('victory','defeat'));
grant insert on public.clock_tower_records to anon;
commit;
```

- B단계 롤백은 게임 기록 저장 장애에 대한 **임시 복구 수단**이다. 보안 취약점(B-08)이 다시 활성화되므로 장기간 유지하지 않고, 원인을 고친 뒤 B단계를 재적용한다.

### 6-3. 데이터 복구가 필요할 때

- 기존 147행은 DDL로 변하지 않으므로(3-1) 통상 6-1만으로 충분하다.
- 원본 테이블이 손상된 경우에만 스냅숏에서 되돌린다.

```sql
insert into public.clock_tower_records (id, result, maze_seconds, hp_left, created_at, boss_id)
select b.id, b.result, b.maze_seconds, b.hp_left, b.created_at, b.boss_id
  from public.clock_tower_records_backup_auth_20261212 b
 where not exists (select 1 from public.clock_tower_records l where l.id = b.id);
```

- 최악의 경우 4-3 파일 사본을 사용한다.
- 롤백 후 앱은 `AUTH_ENABLED=false`(현재 값)로 두면 승인 전 동작(게스트 + 로컬 기록)으로 즉시 돌아간다. 코드 수정 불필요.

---

## 7. 적용 후 검증 방법

### 7-0. B단계 전 실기기 체크리스트 (수동, 생략 불가)

B단계는 “구버전 호환성 종료” 선언이므로, SQL 조건(소유자 기록 ≥ 1)만으로 실행하지 않는다.

- [ ] PC 새로고침 후 게임 1판 → 전투 기록이 `user_id`와 함께 저장됨
- [ ] 휴대폰 브라우저에서 1판 → 동일하게 저장됨
- [ ] 익명 세션 유지(새로고침·브라우저 재시작 후에도 같은 user_id)
- [ ] 닉네임 설정·조회 성공, 중복 닉네임 거부
- [ ] 레거시(공용) 기록이 계속 조회됨
- [ ] 로컬 최고 기록 동기화 성공(`pendingSyncEntries` → 0건)
- [ ] **구버전 캐시**(이전 배포본)로 게임 진행 → 오류 없이 끝까지 플레이(기록은 서버에 안 남아도 됨)
- [ ] 다른 계정의 개인 기록이 조회되지 않음
- [ ] 익명 로그인 실패(네트워크 차단) 상태에서 게임이 정상 진행됨

### 7-1. SQL 검증 (A단계 직후)

| # | 확인 | 기대 |
| --- | --- | --- |
| 1 | `select count(*) from public.clock_tower_records;` | 실행 전과 동일(이번 계획 시점 147) |
| 2 | `select count(*) from public.clock_tower_records where user_id is null;` | 1번과 동일 |
| 3 | `select count(*) from public.clock_tower_records where user_id is not null;` | A단계 직후 0 |
| 4 | `select policyname, cmd, permissive from pg_policies where tablename='clock_tower_records' order by policyname;` | 4행: `Anyone can insert records`(INSERT, true), `records_insert_owner`(INSERT, true), `records_insert_owner_guard`(INSERT, **false**), `records_select_legacy_or_owner`(SELECT, true) |
| 5 | `select relrowsecurity from pg_class where oid in ('public.profiles'::regclass,'public.clock_tower_best_records'::regclass,'public.clock_tower_best_sync_receipts'::regclass);` | 모두 `true` |
| 6 | `select has_table_privilege('anon','public.clock_tower_best_sync_receipts','SELECT');` | `false` |
| 7 | `select proname, prosecdef, proconfig from pg_proc where proname='submit_best_record';` | `prosecdef=true`, `proconfig={search_path=""}` |
| 5-0 서버 버전·인코딩 | (5-0에서 확인) `server_version` 13 이상·`server_encoding` UTF8, 생성 컬럼 테스트가 `player` 반환 |
| 8 | `select * from public.public_profiles limit 1;` | 오류 없음(A단계 직후 0행). **권한 검증은 anon·authenticated 클라이언트에서 각각** 수행: `profiles` 직접 조회는 anon 거부·인증 사용자는 본인 행만, 뷰는 둘 다 조회 가능 |
| 9 | 필요 시 테이블·뷰·함수 정의 백업 | `pg_dump`/`\df+` 결과를 10장에 보관 |

**제약·함수 동작 테스트** (모두 `begin; … rollback;` 안에서 실행 — 실제 데이터를 남기지 않는다)

```sql
begin;

-- ① 실제 auth.users에 있고 profiles가 없는 사용자를 골라 CHECK를 검증한다.
--    (gen_random_uuid()를 쓰면 FK에서 먼저 실패해 CHECK를 검증하지 못한다)
do $$
declare
  v_uid uuid;
begin
  select u.id into v_uid
    from auth.users u
    left join public.profiles p on p.id = u.id
   where p.id is null
   limit 1;

  if v_uid is null then
    raise exception '테스트 불가: profiles가 없는 auth.users가 없습니다. 익명 로그인을 먼저 켜고 1회 접속하세요.';
  end if;

  -- 금칙어: CHECK 위반이어야 한다
  begin
    insert into public.profiles (id, nickname) values (v_uid, '피클');
    raise exception '테스트 실패: 금칙어가 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 금칙어 거부(%)', sqlerrm;
  end;

  -- 길이: CHECK 위반이어야 한다(앞선 INSERT가 실패해 행이 없으므로 UPDATE가 아니라 INSERT로 검사)
  begin
    insert into public.profiles (id, nickname) values (v_uid, 'A');
    raise exception '테스트 실패: 1자 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 1자 거부(%)', sqlerrm;
  end;

  begin
    insert into public.profiles (id, nickname) values (v_uid, repeat('가', 17));
    raise exception '테스트 실패: 17자 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 17자 거부(%)', sqlerrm;
  end;

  begin
    insert into public.profiles (id, nickname) values (v_uid, 'Player 123');
    raise exception '테스트 실패: 공백 포함 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 공백 거부(%)', sqlerrm;
  end;

  -- 정상 닉네임: 통과해야 한다
  insert into public.profiles (id, nickname) values (v_uid, '테스트기사');
  raise notice 'OK: 정상 닉네임 저장';
end $$;

-- ② 금칙어 함수 정규화
select public.is_reserved_nickname('피클')      as reserved_kr,      -- true
       public.is_reserved_nickname('ＰＩＣＫＬＥ') as reserved_fullwidth, -- true (NFKC)
       public.is_reserved_nickname('피클맛')     as allowed_partial;  -- false

-- ③ 닉네임 키 동등성
select lower(normalize('Player', NFKC)) = lower(normalize('PLAYER', NFKC));  -- true

rollback;
```

> 익명 사용자로 실제 INSERT·RPC를 검증하려면 대시보드에서 익명 로그인을 켠 뒤 앱에서 세션을 만든 상태로 확인한다(7-2).

### 7-2. 클라이언트 시나리오 (A단계 + 클라이언트 배포 후)

| # | 시나리오 | 기대 |
| --- | --- | --- |
| 1 | 닉네임 없이 접속 → 1판 플레이 | 게임 정상, 전투 기록이 `user_id`와 함께 저장 |
| 2 | 설정에서 닉네임 `크로노기사` 저장 | `profiles` 1행, `nickname_key='크로노기사'` |
| 3 | 다른 브라우저에서 `크로노기사` 저장 시도 | “이미 사용 중인 닉네임이에요” (23505) |
| 4 | `ＣＲＯＮＯ`/`crono` 등 전각·대소문자 변형 | 같은 키로 판정되어 거부 |
| 5 | `피클`, `admin` | “사용할 수 없는 닉네임이에요” |
| 6 | 1자 / 17자 / 공백 / `!` | 각 오류 문구 |
| 7 | 로컬 최고 기록 3개 보유 → 첫 로그인 | `clock_tower_best_records` 3행, `sync_receipts` 3행, `synced=true` |
| 8 | 같은 `syncId` 재전송 | `sync_receipts` 행 수 그대로(멱등), 오류 없음 |
| 9 | 휴대폰에서 7보다 좋은 기록 | 서버 1행이 더 좋은 값으로 갱신, 나쁜 기록은 무시 |
| 10 | 동시 업로드(PC 100초·휴대폰 80초) | 최종 100초 유지(advisory lock) |
| 11 | 다른 계정으로 조회 | 7~10의 기록이 보이지 않음 |
| 12 | 네트워크 차단 후 플레이 | 게임 정상, 로컬 저장, `synced=false` 유지 |
| 13 | 새로고침·브라우저 재시작 | 로그인 유지(세션 지속) |
| 14 | PC/휴대폰 익명 계정 | 서로 다른 사용자임을 안내 문구로 표시(자동 병합 없음) |

### 7-3. 데이터 보존 비교표 (배포 전/후)

| 항목 | 배포 전 | 배포 후(A) | 배포 후(B) |
| --- | --- | --- | --- |
| 총 행 수 | 147 | 147 + 신규 | 동일 |
| `user_id IS NULL` | 해당 없음(컬럼 없음) | 147 | 147 |
| 소유자 기록 | — | ≥ 0 (화면 검증 후 ≥ 1) | ≥ 1 |
| 레거시 지문(md5) | 4-2 값 | 동일해야 함 | 동일해야 함 |
| records 정책 수 | 2 | **4** | **3** |
| 신규 테이블 | — | profiles / best_records / sync_receipts | 동일 |

---

## 8. 배포·적용 순서 (무중단)

| 순서 | 작업 | DB 변경 | 되돌리기 |
| --- | --- | --- | --- |
| 0 | 이 계획서 승인(6장까지 읽고 체크) | 없음 | — |
| 1 | 대시보드에서 익명 로그인 켜기 | 없음(설정) | 끄기 |
| 2 | 4-2·4-3 백업, 5-0 사전 검증, 5-3 A단계 리허설 | 리허설만 | 자동 롤백 |
| 3 | **A단계 실행**(5-1) | 있음 | 6-1 |
| 4 | 클라이언트 배포: `AUTH_ENABLED=true` → 익명 세션 + 닉네임 UI + 최고 기록 동기화(`BEST_SYNC_ENABLED=true`) | 없음 | 플래그 `false` 재배포 |
| 5 | 7-2 시나리오 + **7-0 실기기 체크리스트** | 없음 | — |
| 6 | **B단계 실행**(5-2) — 7-0 통과 후 | 있음 | 6-2 |
| 7 | 7-1·7-2 재확인, 로드맵·CHANGELOG 갱신 | 없음 | — |

- 4단계의 클라이언트는 **A단계 이전에 배포하면 안 된다**(`user_id` 컬럼이 없어 INSERT가 실패).
- 6단계는 7-0 체크리스트를 통과한 뒤에만 한다. “하루 지났다”는 이유로 실행하지 않는다.
- GitHub Pages는 배포가 즉시 전파되지 않을 수 있으므로, 캐시된 구버전이 남아 있는지 실제로 확인한다.

### 8-1. 운영 메모

| 항목 | 내용 |
| --- | --- |
| PostgREST 캐시 | A단계에서 `notify pgrst, 'reload schema'` 실행. 새 RPC 호출이 `PGRST202`로 실패하면 이 알림을 다시 보낸다 |
| RPC 노출 | `submit_best_record`는 `authenticated`만 실행 가능. `is_reserved_nickname`은 CHECK 때문에 실행 권한을 유지하며, 테이블을 읽지 않는 순수 함수다 |
| sync 수신 기록 정리(선택) | `delete from public.clock_tower_best_sync_receipts where received_at < now() - interval '180 days';` — 초기에는 자동화하지 않는다 |
| MAU | 대시보드 → Usage에서 익명 사용자 증가를 월 1회 확인. 5만에 가까워지면 익명 로그인 남용 방지(Turnstile 등)를 별도 승인 |
| 계정 정리 | 익명 사용자 삭제 cron은 도입하지 않는다(2-9). 도입 시 CASCADE로 개인 기록도 삭제됨을 전제로 별도 승인 |

---

## 9. 이 계획서에서 확정하지 않은 것 (승인 전 확인 필요)

1. **익명 로그인 악용 방지**: Turnstile/CAPTCHA를 켤지. 켜면 게임 접속에 추가 단계가 생기므로 초기에는 끄고, IP당 30회/시간 제한만 두는 것을 권장.
2. **닉네임 변경 횟수 제한**: 초기에는 제한 없음(악용 사례 확인 후).
3. **계정 병합(N3-05)**: PC·휴대폰의 서로 다른 익명 계정을 합치는 절차·UI. 이번 범위 밖.
4. **익명 사용자 정리 정책**: 삭제 기준(예: 180일 미접속)과 cron. 초기 미도입.
5. **전체 랭킹 공개**: 닉네임·기록 공개 범위. 개인정보 최소화 원칙상 별도 승인 필요.
6. **매직링크 이메일 설정**(SMTP·템플릿): N3-04에서 다룬다.

---

## 10. 실행 기록 (승인 후 채움)

| 항목 | 값 |
| --- | --- |
| 5-0 서버 버전·인코딩·생성 컬럼 테스트 | ______________________________ |
| 백업 스냅숏 행 수·지문 | ______________________________ |
| 파일 백업 경로·행 수 | ______________________________ |
| A단계 실행 시각·결과 | ______________________________ |
| A단계 후 총 행 수 / 레거시 / 소유자 / 정책 수 | ______ / ______ / ______ / ______ |
| 7-0 체크리스트 통과일 | ______________________________ |
| B단계 실행 시각·결과 | ______________________________ |
| 특이사항 | ______________________________ |

---

## 11. 검수 이력

| 차수 | 판정 | 주요 지적 | 반영 |
| --- | --- | --- | --- |
| 1차 (2026-12-11, 1판) | **수정 필요(승인 보류)** | P0 9건: RESTRICTIVE 보호, RPC 동시성, search_path, syncId 멱등, isBetter 일치, FK 테스트, PostgREST 캐시, PUBLIC 권한, B단계 구버전 검증 | 2판에서 전부 반영 |
| 2차 (2026-12-11, 2판) | **추가 수정 필요(통과 보류)** | P0 4건: 보호 정책의 인증 사용자 NULL 허용, 같은 sync_id의 항목 간 경쟁, `::regclass` 사전 검사 오류, 7-1 UPDATE 테스트 미검증. P1: 롤백 후 캐시 갱신 | 3판에서 전부 반영 |
| 3차 (2026-12-11, 3판) | **P0 1건 남음** | 같은 sync_id가 다른 요청 내용으로 재사용되면 내용 일치 검증 없이 조용히 건너뜀 | 4판에서 반영 |
| 4차 (2026-12-11, 4판) | **조건부 통과** — “수신 기록 네 컬럼이 모두 NOT NULL이면 4판 통과 가능, 아니면 `IS DISTINCT FROM` 사용 권장” | 비교를 `IS DISTINCT FROM`으로 바꿔 조건 없이 통과하도록 반영(컬럼은 NOT NULL). 남은 P0 없음 | 4판에 반영 완료 |

- 검토 스레드: https://chatgpt.com/c/6b1b3cbe-38c0-83ee-a812-60164f018a50
::text)
  ),
  constraint clock_tower_records_result_check check (
    (result = any (array['victory'::text, 'defeat'::text]))
  )
) tablespace pg_default;
```

| 항목 | 현재 값 |
| --- | --- |
| 행 수 | **147건** (전부 소유자 없음) |
| 소유자 컬럼 | **없음** |
| 저장 경로 | `saveRecord({result, boss_id, maze_seconds, hp_left})` → anon 키로 INSERT. **호출부 5곳 모두 `.catch(() => {})`** |
| 조회 경로 | `fetchRecords(limit=8)` → 최근 8건을 모든 방문자가 같은 목록으로 봄. 실패 시 화면에 오류 문구만 표시 |
| 인덱스 | PK(`id`)만 |

### 1-2. 현재 RLS 정책 (정확한 이름)

| 정책 이름 | 명령 | 대상 역할 | 조건 |
| --- | --- | --- | --- |
| `Anyone can read records` | SELECT | anon, authenticated | `USING (true)` |
| `Anyone can insert records` | INSERT | anon, authenticated | `WITH CHECK (result IN ('victory','defeat'))` |

- 두 정책 모두 **permissive**라 OR로 결합된다. 새 정책을 추가하는 것만으로는 기존 공개 정책을 좁힐 수 없으므로 **교체(DROP 후 재생성)**가 필요하다.
- 이 구조가 B-08(익명 임의 INSERT) 문제의 원인이다.

### 1-3. 클라이언트 저장 구조 (`src/lib/bestRecords.ts`, 코드 확인)

| 항목 | 값 |
| --- | --- |
| 저장 위치 | `localStorage['clocktower.records.best.v1']` (+ 손상 시 `.backup`) |
| 상한 | 36개(보스 3 × 모드 3 × 난이도 4) |
| 키 | `${bossId}:${mode}:${difficulty}:${metric}` |
| 필드 | `survivalMs, cycle, stage, hpLeft, outcome, achievedAt, updatedAt, schemaVersion=1, synced, syncId, syncedAt` |
| 이미 있는 동기화 준비 | `pendingSyncEntries()`, `markSynced()`, `syncId`, `schemaVersion`, 읽기전용 처리 |
| 현재 인증 | 없음. `createClient(url, anonKey)` 기본값(`persistSession: true`)만 사용 |

**`isBetter(candidate, current)`의 실제 비교 순서** (이 표가 서버 RPC의 기준이다)

| metric | 1순위 | 2순위 | 3순위 | 완전 동률 |
| --- | --- | --- | --- | --- |
| `survival` | `survivalMs` **클수록** | `cycle` 클수록 | `stage` 클수록 | 기존 기록 유지 |
| `clearTime` | `survivalMs` **작을수록** | `hpLeft` 클수록 | — | 기존 기록 유지 |

- `outcome`(승리/패배)은 **비교에 쓰지 않는다.** 1판에서 “승리 우선”을 넣자는 제안이 있었지만, 코드에 없는 규칙을 서버에만 넣으면 로컬과 서버가 다른 기록을 고르므로 넣지 않는다(N3-05에서 양쪽을 함께 바꿀 때 다룬다).

### 1-4. 인증 현황

- 코드에 `auth`, `signIn`, `auth.uid()` 사용처 **0건**.
- Supabase Auth의 익명 로그인은 **아직 켜져 있지 않다**(이번 계획의 1단계에서 켠다).
- 따라서 지금은 모든 요청이 `anon` 역할이며 `auth.uid()`는 항상 NULL이다.

---

## 2. 변경할 테이블·컬럼·제약조건

### 2-1. 신규 `public.profiles`

```sql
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
```

| 결정 | 이유 |
| --- | --- |
| `id`가 곧 `auth.users.id` | 닉네임은 인증 정보가 아니라 프로필. 소유권은 항상 `auth.uid()`로 판정 |
| `nickname_key` 생성 컬럼 + UNIQUE | `Player`/`player`/`PLAYER`를 같은 이름으로 취급. 클라이언트 검사와 무관하게 DB가 최종 판정 |
| 길이·문자 CHECK를 DB에 둠 | 브라우저 코드는 누구나 고칠 수 있으므로 서버가 다시 검증 |
| `is_reserved_nickname()` CHECK | 금칙어를 클라이언트에만 두지 않기 위해. 대상 행 없이 상수 배열만 보는 불변 함수 |
| `on delete cascade` | 계정 삭제 시 프로필·개인 기록도 함께 정리(개인정보 최소 보관). 익명 사용자는 자동 삭제하지 않으므로 지금은 발생하지 않음 |

**문자 규칙의 의도(명시)**: `^[가-힣A-Za-z0-9]+$`는 완성형 한글·ASCII 영문·숫자만 허용한다. 자모 단독(`ㄱ`, `ㅏ`)과 호환 문자(`Ａ`, `①`)는 거부된다. 클라이언트가 NFKC로 먼저 정규화하므로 사용자가 전각으로 입력해도 `ABC`로 저장된다. 이 규칙을 바꾸려면 CHECK와 클라이언트 `src/lib/nickname.ts`를 함께 바꾼다.

> `nickname`에는 **NFKC 정규화 + 소문자** 비교키만 두고, 표시용 원문은 사용자가 입력한 그대로 저장한다(대소문자 표시 보존).

### 2-2. 신규 `public.clock_tower_best_records`

```sql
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
  constraint best_boss_id_check check (boss_id in ('chrono', 'gearknight', 'void')),
  constraint best_mode_check check (mode in ('normal', 'impossible', 'endless')),
  constraint best_difficulty_check check (difficulty in ('easy', 'normal', 'hard', 'impossible')),
  constraint best_metric_check check (metric in ('survival', 'clearTime')),
  constraint best_outcome_check check (outcome in ('victory', 'defeat')),
  constraint best_survival_ms_check check (survival_ms >= 0 and survival_ms <= 86400000),
  constraint best_cycle_check check (cycle between 1 and 999),
  constraint best_stage_check check (stage between 1 and 4),
  constraint best_hp_left_check check (hp_left between 0 and 5)
);

create index clock_tower_best_records_user_updated_idx
  on public.clock_tower_best_records (user_id, updated_at desc);
```

- 허용값은 **현재 게임 코드의 상수와 일치**한다(`src/game/types.ts`의 `BossId`·`Difficulty`, `src/lib/bestRecords.ts`의 `BestRecordMode`·`BestMetric`).
- `boss_id`에 `void`를 포함하는 이유: 신규 테이블이라 기존 제약과 충돌이 없고, 로컬 `bestRecords`는 이미 void 최고 기록을 저장한다. void **전투 기록**의 DB 저장은 여전히 B-09 승인 대기(`VOID_DB_ENABLED=false`)이며 이 계획서는 그 제약을 바꾸지 않는다.
- PK가 `(user_id, boss_id, mode, difficulty, metric)`이므로 **사용자·보스·모드·난이도·기준당 1행**만 존재한다. 로컬 36개 상한과 같은 의미다.
- `sync_id`는 “이 행을 마지막으로 갱신한 로컬 항목의 ID”로 남긴다. **재전송 식별은 2-2의 수신 기록 테이블이 담당**한다(아래).

### 2-3. 신규 `public.clock_tower_best_sync_receipts`

```sql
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
```

| 결정 | 이유 |
| --- | --- |
| 최고 기록 행과 분리 | 최고 기록이 갱신되면 `sync_id`가 바뀌므로, 한 행의 `sync_id`만으로는 **과거 요청의 재전송**을 식별할 수 없다 |
| PK `(user_id, sync_id)` | 같은 요청은 한 번만 처리된다. 서로 다른 항목에서 같은 `sync_id`를 써도 충돌하지 않는다 |
| `applied` | 요청이 “기록을 갱신했는지”를 남겨 진단에 쓴다(값 자체는 신뢰 판단에 쓰지 않음) |
| RLS + 정책 0개 + 권한 회수 | 클라이언트가 직접 읽거나 쓸 이유가 없다. RPC(소유자 권한)만 접근 |

**보존 기간**: 로컬 업로드는 브라우저당 최고 36건 + 갱신 때마다 1건이라 행 수가 작다. 초기에는 자동 삭제를 두지 않고, 180일이 지난 수신 기록을 지우는 선택 SQL을 운영 메모(8-1)에 둔다. 필요하면 별도 승인으로 cron을 붙인다.

### 2-4. 신규 뷰 `public.public_profiles`

```sql
create view public.public_profiles as
  select nickname, nickname_key from public.profiles;
```

- 닉네임 중복 사전 검사에 필요한 `nickname_key`만 공개한다. **UUID·생성/수정 시각은 노출하지 않는다.**
- 뷰는 기본값(`security_invoker = false`)으로 소유자 권한으로 실행되므로, `profiles`의 RLS(본인만 조회)와 별개로 “닉네임 목록”만 읽힌다. 이 노출은 의도된 것이다.
- 본인 프로필 조회(`loadMyProfile`)는 `profiles` 테이블을 직접 읽는다(아래 SELECT 정책이 본인 행만 허용).

### 2-5. `clock_tower_records` 변경

```sql
alter table public.clock_tower_records
  add column user_id uuid references auth.users (id) on delete cascade;

create index clock_tower_records_user_id_idx
  on public.clock_tower_records (user_id);
```

| 대상 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 컬럼 | 없음 | `user_id uuid` (NULL 허용, 기본값 없음) |
| 기존 147행 | — | `user_id = NULL` 유지 |
| 제약 | — | FK `clock_tower_records_user_id_fkey` |
| `boss_id`·`result` CHECK | — | **변경 없음** |
| 인덱스 | PK만 | `user_id` 인덱스 추가 |

### 2-6. 신규 함수·RPC

#### `public.is_reserved_nickname(text)`

```sql
create or replace function public.is_reserved_nickname(p_name text)
returns boolean
language sql
immutable
strict
as $$
  select lower(normalize(btrim(p_name), NFKC)) = any (array[
    -- 영문
    'admin', 'administrator', 'system', 'official', 'developer', 'moderator',
    'owner', 'staff', 'operator', 'clocktower', 'clock_tower', 'pickle',
    -- 한글
    '관리자', '운영자', '공식', '시스템', '개발자', '제작자', '피클', '클락타워', '시계탑'
  ]::text[]);
$$;
```

- **`nickname_key`와 같은 정규화(NFKC + lower)** 를 쓴다. 1판은 `lower(btrim())`만 써서 전각 문자(`ＰＩＣＫＬＥ`)를 다른 이름으로 볼 수 있었다.
- 완전 일치만 막는다(`피클맛` 같은 정상 닉네임을 막지 않기 위해). 사칭 변형은 7-2의 클라이언트 검사와 운영 중 신고로 보완한다.
- 테이블을 읽지 않는 순수 함수라 CHECK 제약에서 안전하게 쓸 수 있다.
- **금칙어 목록을 바꾸는 절차(반드시 지킬 것)**: PostgreSQL은 CHECK에 쓴 함수가 항상 같은 결과를 낸다고 가정하고 기존 행을 재검증하지 않는다. 따라서 ① `profiles_nickname_reserved_check` 제거 → ② 함수 수정 → ③ CHECK 재생성 → ④ 기존 행 재검증(`select ... where public.is_reserved_nickname(nickname)`) 순서로 한다.

#### `public.submit_best_record(...)`

```sql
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
as $$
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
$$;

revoke all on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) from public, anon;
grant execute on function public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer
) to authenticated;
```

| 결정 | 이유 |
| --- | --- |
| `security definer` + `search_path = ''` | RLS 우회 지점을 이 함수 하나로 좁히고, public 객체 이름 가로채기를 막는다. 모든 객체를 스키마까지 명시 |
| advisory **transaction** 잠금 2단 | “행이 없을 때”의 동시 업로드 경쟁과, 같은 sync_id가 다른 항목으로 동시에 오는 경우를 모두 막는다. 항상 sync_id → 기록 항목 순서로 잡아 교착을 피한다 |
| 수신 기록 선확인 + 선기록 | 응답 유실 후 재전송을 실제로 한 번만 적용하고, 같은 sync_id를 다른 내용으로 재사용하면 오류로 거부한다(P0-4, P0-E) |
| `user_id`를 인자로 받지 않음 | 클라이언트가 남의 UUID를 넣을 수 없게 `auth.uid()`만 사용 |
| `authenticated`에만 실행 권한, `public`·`anon` 회수 | 로그인 없는 호출 차단 |
| 의미 검증(clearTime→승리, endless→패배) | 게임 규칙과 어긋난 조합을 서버가 거부 |

### 2-7. RLS 정책 재설계 (전/후)

| 테이블 | 명령 | 변경 전 | 변경 후(A단계) | 대상 역할 | 결합 |
| --- | --- | --- | --- | --- | --- |
| profiles | SELECT | (테이블 없음) | `id = (select auth.uid())` | authenticated | permissive |
| profiles | INSERT | — | `with check (id = (select auth.uid()))` | authenticated | permissive |
| profiles | UPDATE | — | `using·with check (id = (select auth.uid()))` | authenticated | permissive |
| profiles | DELETE | — | 정책 없음(거부) | — | — |
| records | SELECT | `Anyone can read records` `using (true)` | `records_select_legacy_or_owner` `using (user_id is null or user_id = (select auth.uid()))` | anon, authenticated | permissive |
| records | INSERT | `Anyone can insert records` `with check (result in ...)` | `records_insert_owner` `with check (user_id = (select auth.uid()) and result in ('victory','defeat'))` **+ 기존 정책 유지(A단계)** | authenticated | permissive |
| records | INSERT | — | **`records_insert_owner_guard` `with check (((select auth.uid()) is null and user_id is null) or user_id = (select auth.uid()))`** | anon, authenticated | **RESTRICTIVE** |
| records | UPDATE·DELETE | 정책 없음 | 정책 없음(계속 거부) | — | — |
| best_records | SELECT | — | `user_id = (select auth.uid())` | authenticated | permissive |
| best_records | INSERT·UPDATE·DELETE | — | 정책 없음 → **RPC로만** | — | — |
| sync_receipts | 전체 | — | 정책 없음 → **RPC로만** | — | — |

**A단계 INSERT가 실제로 허용하는 조합** (permissive OR × restrictive AND)

| 요청자 | `user_id` 값 | 결과 |
| --- | --- | --- |
| 구버전 anon (세션 없음) | NULL | **허용** — 기존 정책(`result` 검사) + 보호 정책의 `auth.uid() IS NULL AND user_id IS NULL` |
| 익명 로그인 사용자 | 본인 UUID | **허용** — 새 소유자 정책 + 보호 정책 |
| 영구(이메일 연결) 사용자 | 본인 UUID | **허용** |
| 인증 사용자 | NULL | **거부** — 보호 정책 위반(공개 레거시 행을 임의로 만들 수 없음) |
| 인증 사용자 | 타인 UUID | **거부** — 보호 정책 위반 |
| anon | 임의 UUID | **거부** — 보호 정책 위반 |

**공통 원칙**

- Supabase 익명 로그인 사용자는 PostgreSQL **`anon` 역할이 아니라 `authenticated` 역할**로 접속하며 JWT에 `is_anonymous: true`가 붙는다. 정책은 역할만 보고, `is_anonymous`로 기록 저장을 막지 않는다.
- `auth.uid()`는 `(select auth.uid())`로 감싸 행마다 재평가되지 않게 한다(Supabase 권장 성능 패턴).
- permissive 정책은 OR 결합이므로, 기존 `using (true)` SELECT 정책을 **반드시 DROP**해야 개인 기록이 다른 사람에게 보이지 않는다.
- `profiles`에는 이메일·전화번호 등 개인정보를 저장하지 않는다. 닉네임만 공개 정보로 둔다.

### 2-8. 권한(GRANT) 최소화

```sql
-- profiles: 본인 행만 직접 조회. 공개 닉네임 조회는 public_profiles 뷰로.
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

-- 공개 닉네임 뷰
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated;

-- records: 읽기·추가만. 수정·삭제 권한은 회수.
revoke all on public.clock_tower_records from public, anon, authenticated;
grant select, insert on public.clock_tower_records to anon, authenticated;

-- best_records: 직접 쓰기 금지. 조회만.
revoke all on public.clock_tower_best_records from public, anon, authenticated;
grant select on public.clock_tower_best_records to authenticated;

-- sync_receipts: 클라이언트 접근 전면 차단
revoke all on public.clock_tower_best_sync_receipts from public, anon, authenticated;
```

- B단계에서 records의 anon INSERT 권한을 회수한다(`revoke insert on public.clock_tower_records from anon`). A단계에서는 구버전 브라우저가 계속 저장할 수 있도록 남긴다.
- `public.is_reserved_nickname(text)`의 실행 권한은 **회수하지 않는다.** CHECK 제약이 INSERT 시점에 그 사용자 권한으로 함수를 호출하므로, 회수하면 닉네임 저장이 실패한다. 이 함수는 테이블을 읽지 않는 순수 함수라 `/rpc` 노출 위험이 없다(운영 메모 8-1).

### 2-9. 익명 사용자 운영 방침 (CASCADE와 정리)

- 익명 사용자는 `auth.users`에 영구 행으로 남고 자동 삭제되지 않는다. **삭제 cron은 초기 도입하지 않는다.**
- `on delete cascade`를 쓰기 때문에, 향후 익명 사용자 정리 기능을 넣으면 그 사용자의 **개인 전투 기록·최고 기록·수신 기록도 함께 삭제**된다. 이 점을 고려해 정리 기능은 별도 계획서로 승인받는다.
- `set null`을 쓰지 않는 이유: 삭제된 사용자의 개인 기록이 `user_id IS NULL`이 되어 **모든 방문자에게 공개(레거시)로 바뀌기** 때문이다.
- 무료 플랜 MAU 5만에 포함된다. 같은 사용자 ID는 월 1회로 계산되고, PC·휴대폰은 서로 다른 사용자로 각각 계산된다. 접속 1회당 `signInAnonymously()`를 한 번만 호출한다.
- 익명 로그인은 IP당 시간당 30회 제한(대시보드에서 조정 가능)이 있다.

---

## 3. 기존 데이터에 미치는 영향

### 3-1. `clock_tower_records` 147행

| 구분 | 처리 | 결과 |
| --- | --- | --- |
| 기존 147행 | `add column user_id`(NULL 허용, 기본값 없음)만 수행 — **UPDATE·DELETE 없음** | 값·건수 그대로 |
| 신규 행(로그인 전/구버전) | `user_id` 없이 INSERT | `user_id = NULL` → 레거시와 같이 동작(A단계까지) |
| 신규 행(익명 세션) | `user_id = auth.uid()`로 INSERT | 본인 기록으로 조회됨 |

- **기존 147행을 특정 사용자에게 귀속시키는 것은 불가능하다.** 현재 DB에 작성자 정보가 없기 때문이며, 임의 추정·배정하지 않는다.
- 컬럼 추가만으로는 기존 행의 값·지문이 변하지 않는다. 7-1에서 실행 전후 지문을 비교한다.

### 3-2. 화면 동작 변화

| 화면 | 현재 | A단계 이후 |
| --- | --- | --- |
| 최근 전투 기록(8건) | 모든 방문자의 최신 8건 | **내 기록 + 레거시(NULL) 기록** 중 최신 8건 |
| 레거시 표시 | 구분 없음 | `user_id IS NULL` 행에 “공용” 표시(코드 N3-05) |
| 다른 사람 기록 | 보임 | **보이지 않음** |

- “전체 최근 기록”은 사라지고 “내 기록 + 지난 공용 기록”이 된다. 개인정보 최소화를 위한 의도된 변화이며, 전체 랭킹은 별도 승인 후 만든다.
- A단계는 정책 교체만 하므로 구버전 클라이언트도 **오류 없이** 동작한다(조회 결과만 달라짐). `fetchRecords()` 실패 시에도 화면은 오류 문구만 표시하고 게임 진행은 막지 않는다.

### 3-3. 로컬 `bestRecords`와 기기 간 한계

- 로컬 기록은 **삭제하지 않는다.** 첫 로그인 후 `pendingSyncEntries()` → RPC 업로드 → 성공한 항목만 `markSynced()`.
- 업로드 실패 시 로컬은 그대로 두고 `synced=false`를 유지한다(재시도).
- **한계(명시)**: PC 브라우저 A와 휴대폰 브라우저 B는 서로 다른 익명 계정이다. 이메일 연결 전에는 두 계정의 기록이 자동으로 합쳐지지 않는다. 이메일을 연결해도 **이미 만들어진 다른 기기의 익명 계정과 자동 병합되지는 않는다**(병합은 N3-05 후속). 초기 사용자 안내 문구에 이 점을 적는다.

---

## 4. 백업 방법과 확인 결과

### 4-1. 원칙

1. Free 플랜은 **자동 백업이 없다.** 그래서 스냅숏 테이블 + 파일 내려받기를 둘 다 한다.
2. 스냅숏은 **불변**으로 유지한다. 롤백·복구에 쓰더라도 원본처럼 수정하지 않는다.
3. 스냅숏 테이블은 API에 노출하지 않는다(RLS 켜고 정책 0개 + 권한 회수).
4. 파일 내려받기는 저장소 밖(로컬 `downloads/db-backup/`)에 보관하고, **다시 읽어 건수를 확인**한 뒤에만 진행한다.
5. 지문(md5)은 **변경 감지용**으로만 쓴다(인증·보안 용도 아님).

### 4-2. 스냅숏 테이블 (2026-12-12 생성 완료)

A단계 사전 백업으로 다음 스냅숏을 **이미 생성**했다. 재생성하거나 덮어쓰지 않는다.

- 테이블: `public.clock_tower_records_backup_auth_20261212`
- 생성 시점: 2026-12-12 (KST)
- 원본 행 수: 147
- 백업 행 수: 147
- 원본·백업 지문: `fb79f40620544dde217528db26d2e708`
- RLS: 활성화 / 정책 0개 / anon SELECT false / authenticated SELECT false

```sql
-- 읽기 전용 재검증
select 'live' as source, count(*) as rows, md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' || hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id)) as fingerprint from public.clock_tower_records
union all
select 'backup' as source, count(*) as rows, md5(string_agg(id::text || '|' || result || '|' || maze_seconds || '|' || hp_left || '|' || created_at::text || '|' || boss_id, ',' order by id)) as fingerprint from public.clock_tower_records_backup_auth_20261212;
```

### 4-3. 파일 백업

- 사용자가 업로드한 `clock_tower_records_rows.csv`: 147행 × 6열, NULL 0건, 중복 ID 0건.
- 보스별 행 수: Chrono 82, Gear Knight 64, Void 1.
- 파일의 로컬 보관 위치는 사용자 측에서 관리한다. 확인하지 못한 로컬 경로는 기재하지 않는다.
- 이 CSV는 보조 백업이며, 데이터 복구 시에는 보호 스냅숏을 우선 사용한다.
- `docs/DB_MIGRATION_PLAN.md`의 Void용 백업과 이번 스냅숏은 별개 시점·목적.

### 4-4. 신규 객체 백업

- `profiles`·`clock_tower_best_records`·`clock_tower_best_sync_receipts`·`public_profiles`는 신규라 기존 데이터가 없다. 이 문서의 DDL(2-1~2-6)이 원본이므로 저장소 커밋으로 이력이 남는다.
- A단계 실행 직후 세 테이블·뷰·함수 정의를 다시 확인해 7-1 결과에 붙인다.

### 4-5. 앱 폴백 (데이터 손실 방지)

- 인증이 꺼져 있거나 실패하면: 서버 저장을 시도하지 않고 **로컬 `bestRecords`만** 사용한다(현재와 동일).
- 서버 INSERT가 실패하면: 전투 기록 화면에 안내만 하고 게임은 계속된다. 로컬 최고 기록은 유지된다.
- **구버전 클라이언트의 실제 처리(코드 확인, 2026-12-11)**: `saveRecord()` 호출 5곳(크로노·기어 나이트·보이드)이 모두 `.catch(() => {})`이고, `fetchRecords()` 실패는 화면 오류 문구만 표시한다. 따라서 B단계로 INSERT가 거부되어도 **게임 진행은 멈추지 않는다**(다만 그 기록은 서버에 남지 않는다).
- 위 코드 확인은 “게임이 멈추지 않는다”는 근거이며, “기록이 저장된다”는 근거가 아니다. B단계 전 실기기 확인(7-0)을 생략하지 않는다.

---

## 5. 마이그레이션 SQL

> 아래 SQL은 **승인 후에만** 실행한다. 실행 전 4-2 백업과 5-0 사전 검증, 5-3 리허설을 먼저 한다.

### 5-0. 사전 검증 (DB 버전·생성 컬럼 가능 여부)

```sql
show server_version;       -- 기대: 13 이상 (normalize() 함수 필요)
show server_encoding;      -- 기대: UTF8
```

- 두 값이 기대와 다르면 **A단계를 중단**한다. 버전·인코딩은 자동 판정하지 않고 눈으로 확인한다(체크리스트).

```sql
-- 생성 컬럼 표현식이 이 DB에서 실제로 만들어지는지 확인(데이터는 남지 않는다)
begin;
create temp table nickname_probe (
  nickname text,
  nickname_key text generated always as (lower(normalize(nickname, NFKC))) stored
);
insert into nickname_probe (nickname) values ('Player');
select nickname, nickname_key from nickname_probe;  -- 기대: Player / player
rollback;
```

- 위 테스트가 실패하면 **A단계를 중단**하고 `nickname_key`를 생성 컬럼 대신 “클라이언트가 계산해 넣고 BEFORE 트리거로 강제”하는 방식으로 3판을 쓴다.
- 여기서 실패해도 DB에는 아무것도 남지 않는다.

### 5-1. A단계 — 구조 확장 + 정책 교체 (open INSERT 유지)

```sql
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

-- ⑤ 최고 기록 RPC (2-6의 submit_best_record 정의를 그대로 실행)
--    ... submit_best_record 본문 ...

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
  -- 기존 147행 보존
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
```

> ⑤의 RPC 본문은 2-6의 `create or replace function public.submit_best_record(...)`와 `revoke`/`grant`를 **그대로 붙여넣는다**(문서 중복을 피하려고 여기서는 생략 표기).

### 5-2. B단계 — 기존 open INSERT 정책 제거

전제: 새 클라이언트가 배포되어 `user_id`가 채워진 행이 실제로 쌓였고, 7-0의 실기기 체크리스트를 통과했을 것.

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

do $$
declare
  v_owned int;
  v_policy int;
begin
  -- ① 새 클라이언트가 실제로 소유자 기록을 쓰고 있는지
  select count(*) into v_owned from public.clock_tower_records where user_id is not null;
  if v_owned = 0 then
    raise exception '중단: user_id가 채워진 기록이 0건입니다. 새 클라이언트 배포·검증 후 실행하세요.';
  end if;

  -- ② 제거 대상 정책이 정확히 1개 존재
  select count(*) into v_policy from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records'
     and policyname = 'Anyone can insert records' and cmd = 'INSERT';
  if v_policy <> 1 then
    raise exception '중단: Anyone can insert records 정책을 찾지 못했습니다(%).', v_policy;
  end if;

  raise notice 'B단계 사전 확인: 소유자 기록 %건', v_owned;
end $$;

drop policy "Anyone can insert records" on public.clock_tower_records;
revoke insert on public.clock_tower_records from anon;

do $$
declare
  v_policies int;
begin
  -- B단계는 3개(select 1 + insert permissive 1 + insert restrictive 1)
  select count(*) into v_policies from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policies <> 3 then
    raise exception '실패: 정책 수가 3개가 아닙니다(%개).', v_policies;
  end if;
  if exists (select 1 from pg_policies
              where schemaname = 'public' and tablename = 'clock_tower_records'
                and policyname = 'Anyone can insert records') then
    raise exception '실패: 기존 INSERT 정책이 남아 있습니다.';
  end if;
  if has_table_privilege('anon', 'public.clock_tower_records', 'INSERT') then
    raise exception '실패: anon에 INSERT 권한이 남아 있습니다.';
  end if;
  raise notice 'B단계 완료: open INSERT 제거';
end $$;

commit;
```

### 5-3. 실행 전 리허설

이 환경에는 PostgreSQL 서버가 없어 SQL을 실제로 파싱·실행해 보지 못했다. 운영 DB에 바로 적용하지 않고, 승인 후 아래 순서로 리허설한다.

1. **백업 먼저(4-2, 4-3)** — 리허설도 테이블 잠금과 DDL을 발생시키므로 백업 없이 하지 않는다.
2. **5-0 사전 검증** — 서버 버전·인코딩·생성 컬럼 테스트. 실패하면 중단하고 3판.
3. **A단계 리허설** — 5-1 SQL의 마지막 `commit;`을 `rollback;`으로 바꿔 실행한다. 오류 없이 `NOTICE`까지 나오면 구문·사전조건·사후검증이 동작한 것이다.
   - 실행 후 확인: `user_id` 없음, 신규 테이블·뷰 없음, 정책 2개(`Anyone can ...`), 행 수·지문 실행 전과 동일.
4. **B단계 리허설** — A단계 적용 후 소유자 기록이 1건 이상 생긴 상태에서 5-2의 `commit;`을 `rollback;`으로 실행한다.
5. **실제 적용** — 리허설 성공은 적용 승인이 아니다. 결과를 확인한 뒤 승찬님이 승인란을 체크하면 그대로 실행한다.

---

## 6. 실패 시 롤백 방법

### 6-1. A단계 롤백 (구조 + 정책)

```sql
begin;
set local lock_timeout = '5s';
lock table public.clock_tower_records in access exclusive mode;

-- ① 새 정책 3개 제거, 기존 SELECT 정책 복원
drop policy if exists "records_select_legacy_or_owner" on public.clock_tower_records;
drop policy if exists "records_insert_owner" on public.clock_tower_records;
drop policy if exists "records_insert_owner_guard" on public.clock_tower_records;
create policy "Anyone can read records"
  on public.clock_tower_records for select to anon, authenticated using (true);

-- ② 신규 객체 제거 (의존 순서)
drop function if exists public.submit_best_record(
  text, text, text, text, bigint, integer, integer, integer, text, timestamp with time zone, uuid, integer);
drop view if exists public.public_profiles;
drop table if exists public.clock_tower_best_sync_receipts;
drop table if exists public.clock_tower_best_records;
drop table if exists public.profiles;
drop function if exists public.is_reserved_nickname(text);

-- ③ 소유자 컬럼 제거 (행은 그대로, user_id 값만 사라진다)
alter table public.clock_tower_records drop column if exists user_id;

-- ④ 검증: 행이 줄지 않았는지, 정책이 2개로 돌아왔는지
do $$
declare
  v_rows int;
  v_policies int;
begin
  select count(*) into v_rows from public.clock_tower_records;
  if v_rows < 147 then
    raise exception '중단: 롤백 후 행이 %건입니다(147건 이상이어야 함).', v_rows;
  end if;
  select count(*) into v_policies from pg_policies
   where schemaname = 'public' and tablename = 'clock_tower_records';
  if v_policies <> 2 then
    raise exception '중단: 롤백 후 정책이 %개입니다(2개여야 함).', v_policies;
  end if;
  raise notice 'A단계 롤백 완료: %행, 정책 2개', v_rows;
end $$;

-- ⑤ PostgREST 스키마 캐시 갱신(테이블·뷰·함수 제거 반영)
notify pgrst, 'reload schema';

commit;
```

- `user_id` 컬럼을 지우면 **A단계 이후 쌓인 소유자 기록은 레거시(NULL) 기록처럼 남는다**(행 자체는 삭제되지 않음). 데이터 손실 없이 “소유자 정보만” 사라진다.
- 닉네임·최고 기록 서버 데이터는 `profiles`·`best_records`·`sync_receipts`가 사라지므로 없어진다. **롤백 전에 필요하면 별도 스냅숏**을 뜬다.

### 6-2. B단계 롤백

```sql
begin;
lock table public.clock_tower_records in access exclusive mode;
create policy "Anyone can insert records"
  on public.clock_tower_records for insert to anon, authenticated
  with check (result in ('victory','defeat'));
grant insert on public.clock_tower_records to anon;
commit;
```

- B단계 롤백은 게임 기록 저장 장애에 대한 **임시 복구 수단**이다. 보안 취약점(B-08)이 다시 활성화되므로 장기간 유지하지 않고, 원인을 고친 뒤 B단계를 재적용한다.

### 6-3. 데이터 복구가 필요할 때

- 기존 147행은 DDL로 변하지 않으므로(3-1) 통상 6-1만으로 충분하다.
- 원본 테이블이 손상된 경우에만 스냅숏에서 되돌린다.

```sql
insert into public.clock_tower_records (id, result, maze_seconds, hp_left, created_at, boss_id)
select b.id, b.result, b.maze_seconds, b.hp_left, b.created_at, b.boss_id
  from public.clock_tower_records_backup_auth_20261212 b
 where not exists (select 1 from public.clock_tower_records l where l.id = b.id);
```

- 최악의 경우 4-3 파일 사본을 사용한다.
- 롤백 후 앱은 `AUTH_ENABLED=false`(현재 값)로 두면 승인 전 동작(게스트 + 로컬 기록)으로 즉시 돌아간다. 코드 수정 불필요.

---

## 7. 적용 후 검증 방법

### 7-0. B단계 전 실기기 체크리스트 (수동, 생략 불가)

B단계는 “구버전 호환성 종료” 선언이므로, SQL 조건(소유자 기록 ≥ 1)만으로 실행하지 않는다.

- [ ] PC 새로고침 후 게임 1판 → 전투 기록이 `user_id`와 함께 저장됨
- [ ] 휴대폰 브라우저에서 1판 → 동일하게 저장됨
- [ ] 익명 세션 유지(새로고침·브라우저 재시작 후에도 같은 user_id)
- [ ] 닉네임 설정·조회 성공, 중복 닉네임 거부
- [ ] 레거시(공용) 기록이 계속 조회됨
- [ ] 로컬 최고 기록 동기화 성공(`pendingSyncEntries` → 0건)
- [ ] **구버전 캐시**(이전 배포본)로 게임 진행 → 오류 없이 끝까지 플레이(기록은 서버에 안 남아도 됨)
- [ ] 다른 계정의 개인 기록이 조회되지 않음
- [ ] 익명 로그인 실패(네트워크 차단) 상태에서 게임이 정상 진행됨

### 7-1. SQL 검증 (A단계 직후)

| # | 확인 | 기대 |
| --- | --- | --- |
| 1 | `select count(*) from public.clock_tower_records;` | 실행 전과 동일(이번 계획 시점 147) |
| 2 | `select count(*) from public.clock_tower_records where user_id is null;` | 1번과 동일 |
| 3 | `select count(*) from public.clock_tower_records where user_id is not null;` | A단계 직후 0 |
| 4 | `select policyname, cmd, permissive from pg_policies where tablename='clock_tower_records' order by policyname;` | 4행: `Anyone can insert records`(INSERT, true), `records_insert_owner`(INSERT, true), `records_insert_owner_guard`(INSERT, **false**), `records_select_legacy_or_owner`(SELECT, true) |
| 5 | `select relrowsecurity from pg_class where oid in ('public.profiles'::regclass,'public.clock_tower_best_records'::regclass,'public.clock_tower_best_sync_receipts'::regclass);` | 모두 `true` |
| 6 | `select has_table_privilege('anon','public.clock_tower_best_sync_receipts','SELECT');` | `false` |
| 7 | `select proname, prosecdef, proconfig from pg_proc where proname='submit_best_record';` | `prosecdef=true`, `proconfig={search_path=""}` |
| 5-0 서버 버전·인코딩 | (5-0에서 확인) `server_version` 13 이상·`server_encoding` UTF8, 생성 컬럼 테스트가 `player` 반환 |
| 8 | `select * from public.public_profiles limit 1;` | 오류 없음(A단계 직후 0행). **권한 검증은 anon·authenticated 클라이언트에서 각각** 수행: `profiles` 직접 조회는 anon 거부·인증 사용자는 본인 행만, 뷰는 둘 다 조회 가능 |
| 9 | 필요 시 테이블·뷰·함수 정의 백업 | `pg_dump`/`\df+` 결과를 10장에 보관 |

**제약·함수 동작 테스트** (모두 `begin; … rollback;` 안에서 실행 — 실제 데이터를 남기지 않는다)

```sql
begin;

-- ① 실제 auth.users에 있고 profiles가 없는 사용자를 골라 CHECK를 검증한다.
--    (gen_random_uuid()를 쓰면 FK에서 먼저 실패해 CHECK를 검증하지 못한다)
do $$
declare
  v_uid uuid;
begin
  select u.id into v_uid
    from auth.users u
    left join public.profiles p on p.id = u.id
   where p.id is null
   limit 1;

  if v_uid is null then
    raise exception '테스트 불가: profiles가 없는 auth.users가 없습니다. 익명 로그인을 먼저 켜고 1회 접속하세요.';
  end if;

  -- 금칙어: CHECK 위반이어야 한다
  begin
    insert into public.profiles (id, nickname) values (v_uid, '피클');
    raise exception '테스트 실패: 금칙어가 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 금칙어 거부(%)', sqlerrm;
  end;

  -- 길이: CHECK 위반이어야 한다(앞선 INSERT가 실패해 행이 없으므로 UPDATE가 아니라 INSERT로 검사)
  begin
    insert into public.profiles (id, nickname) values (v_uid, 'A');
    raise exception '테스트 실패: 1자 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 1자 거부(%)', sqlerrm;
  end;

  begin
    insert into public.profiles (id, nickname) values (v_uid, repeat('가', 17));
    raise exception '테스트 실패: 17자 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 17자 거부(%)', sqlerrm;
  end;

  begin
    insert into public.profiles (id, nickname) values (v_uid, 'Player 123');
    raise exception '테스트 실패: 공백 포함 닉네임이 통과했습니다.';
  exception
    when check_violation then raise notice 'OK: 공백 거부(%)', sqlerrm;
  end;

  -- 정상 닉네임: 통과해야 한다
  insert into public.profiles (id, nickname) values (v_uid, '테스트기사');
  raise notice 'OK: 정상 닉네임 저장';
end $$;

-- ② 금칙어 함수 정규화
select public.is_reserved_nickname('피클')      as reserved_kr,      -- true
       public.is_reserved_nickname('ＰＩＣＫＬＥ') as reserved_fullwidth, -- true (NFKC)
       public.is_reserved_nickname('피클맛')     as allowed_partial;  -- false

-- ③ 닉네임 키 동등성
select lower(normalize('Player', NFKC)) = lower(normalize('PLAYER', NFKC));  -- true

rollback;
```

> 익명 사용자로 실제 INSERT·RPC를 검증하려면 대시보드에서 익명 로그인을 켠 뒤 앱에서 세션을 만든 상태로 확인한다(7-2).

### 7-2. 클라이언트 시나리오 (A단계 + 클라이언트 배포 후)

| # | 시나리오 | 기대 |
| --- | --- | --- |
| 1 | 닉네임 없이 접속 → 1판 플레이 | 게임 정상, 전투 기록이 `user_id`와 함께 저장 |
| 2 | 설정에서 닉네임 `크로노기사` 저장 | `profiles` 1행, `nickname_key='크로노기사'` |
| 3 | 다른 브라우저에서 `크로노기사` 저장 시도 | “이미 사용 중인 닉네임이에요” (23505) |
| 4 | `ＣＲＯＮＯ`/`crono` 등 전각·대소문자 변형 | 같은 키로 판정되어 거부 |
| 5 | `피클`, `admin` | “사용할 수 없는 닉네임이에요” |
| 6 | 1자 / 17자 / 공백 / `!` | 각 오류 문구 |
| 7 | 로컬 최고 기록 3개 보유 → 첫 로그인 | `clock_tower_best_records` 3행, `sync_receipts` 3행, `synced=true` |
| 8 | 같은 `syncId` 재전송 | `sync_receipts` 행 수 그대로(멱등), 오류 없음 |
| 9 | 휴대폰에서 7보다 좋은 기록 | 서버 1행이 더 좋은 값으로 갱신, 나쁜 기록은 무시 |
| 10 | 동시 업로드(PC 100초·휴대폰 80초) | 최종 100초 유지(advisory lock) |
| 11 | 다른 계정으로 조회 | 7~10의 기록이 보이지 않음 |
| 12 | 네트워크 차단 후 플레이 | 게임 정상, 로컬 저장, `synced=false` 유지 |
| 13 | 새로고침·브라우저 재시작 | 로그인 유지(세션 지속) |
| 14 | PC/휴대폰 익명 계정 | 서로 다른 사용자임을 안내 문구로 표시(자동 병합 없음) |

### 7-3. 데이터 보존 비교표 (배포 전/후)

| 항목 | 배포 전 | 배포 후(A) | 배포 후(B) |
| --- | --- | --- | --- |
| 총 행 수 | 147 | 147 + 신규 | 동일 |
| `user_id IS NULL` | 해당 없음(컬럼 없음) | 147 | 147 |
| 소유자 기록 | — | ≥ 0 (화면 검증 후 ≥ 1) | ≥ 1 |
| 레거시 지문(md5) | 4-2 값 | 동일해야 함 | 동일해야 함 |
| records 정책 수 | 2 | **4** | **3** |
| 신규 테이블 | — | profiles / best_records / sync_receipts | 동일 |

---

## 8. 배포·적용 순서 (무중단)

| 순서 | 작업 | DB 변경 | 되돌리기 |
| --- | --- | --- | --- |
| 0 | 이 계획서 승인(6장까지 읽고 체크) | 없음 | — |
| 1 | 대시보드에서 익명 로그인 켜기 | 없음(설정) | 끄기 |
| 2 | 4-2·4-3 백업, 5-0 사전 검증, 5-3 A단계 리허설 | 리허설만 | 자동 롤백 |
| 3 | **A단계 실행**(5-1) | 있음 | 6-1 |
| 4 | 클라이언트 배포: `AUTH_ENABLED=true` → 익명 세션 + 닉네임 UI + 최고 기록 동기화(`BEST_SYNC_ENABLED=true`) | 없음 | 플래그 `false` 재배포 |
| 5 | 7-2 시나리오 + **7-0 실기기 체크리스트** | 없음 | — |
| 6 | **B단계 실행**(5-2) — 7-0 통과 후 | 있음 | 6-2 |
| 7 | 7-1·7-2 재확인, 로드맵·CHANGELOG 갱신 | 없음 | — |

- 4단계의 클라이언트는 **A단계 이전에 배포하면 안 된다**(`user_id` 컬럼이 없어 INSERT가 실패).
- 6단계는 7-0 체크리스트를 통과한 뒤에만 한다. “하루 지났다”는 이유로 실행하지 않는다.
- GitHub Pages는 배포가 즉시 전파되지 않을 수 있으므로, 캐시된 구버전이 남아 있는지 실제로 확인한다.

### 8-1. 운영 메모

| 항목 | 내용 |
| --- | --- |
| PostgREST 캐시 | A단계에서 `notify pgrst, 'reload schema'` 실행. 새 RPC 호출이 `PGRST202`로 실패하면 이 알림을 다시 보낸다 |
| RPC 노출 | `submit_best_record`는 `authenticated`만 실행 가능. `is_reserved_nickname`은 CHECK 때문에 실행 권한을 유지하며, 테이블을 읽지 않는 순수 함수다 |
| sync 수신 기록 정리(선택) | `delete from public.clock_tower_best_sync_receipts where received_at < now() - interval '180 days';` — 초기에는 자동화하지 않는다 |
| MAU | 대시보드 → Usage에서 익명 사용자 증가를 월 1회 확인. 5만에 가까워지면 익명 로그인 남용 방지(Turnstile 등)를 별도 승인 |
| 계정 정리 | 익명 사용자 삭제 cron은 도입하지 않는다(2-9). 도입 시 CASCADE로 개인 기록도 삭제됨을 전제로 별도 승인 |

---

## 9. 이 계획서에서 확정하지 않은 것 (승인 전 확인 필요)

1. **익명 로그인 악용 방지**: Turnstile/CAPTCHA를 켤지. 켜면 게임 접속에 추가 단계가 생기므로 초기에는 끄고, IP당 30회/시간 제한만 두는 것을 권장.
2. **닉네임 변경 횟수 제한**: 초기에는 제한 없음(악용 사례 확인 후).
3. **계정 병합(N3-05)**: PC·휴대폰의 서로 다른 익명 계정을 합치는 절차·UI. 이번 범위 밖.
4. **익명 사용자 정리 정책**: 삭제 기준(예: 180일 미접속)과 cron. 초기 미도입.
5. **전체 랭킹 공개**: 닉네임·기록 공개 범위. 개인정보 최소화 원칙상 별도 승인 필요.
6. **매직링크 이메일 설정**(SMTP·템플릿): N3-04에서 다룬다.

---

## 10. 실행 기록 (승인 후 채움)

| 항목 | 값 |
| --- | --- |
| 5-0 서버 버전·인코딩·생성 컬럼 테스트 | ______________________________ |
| 백업 스냅숏 행 수·지문 | ______________________________ |
| 파일 백업 경로·행 수 | ______________________________ |
| A단계 실행 시각·결과 | ______________________________ |
| A단계 후 총 행 수 / 레거시 / 소유자 / 정책 수 | ______ / ______ / ______ / ______ |
| 7-0 체크리스트 통과일 | ______________________________ |
| B단계 실행 시각·결과 | ______________________________ |
| 특이사항 | ______________________________ |

---

## 11. 검수 이력

| 차수 | 판정 | 주요 지적 | 반영 |
| --- | --- | --- | --- |
| 1차 (2026-12-11, 1판) | **수정 필요(승인 보류)** | P0 9건: RESTRICTIVE 보호, RPC 동시성, search_path, syncId 멱등, isBetter 일치, FK 테스트, PostgREST 캐시, PUBLIC 권한, B단계 구버전 검증 | 2판에서 전부 반영 |
| 2차 (2026-12-11, 2판) | **추가 수정 필요(통과 보류)** | P0 4건: 보호 정책의 인증 사용자 NULL 허용, 같은 sync_id의 항목 간 경쟁, `::regclass` 사전 검사 오류, 7-1 UPDATE 테스트 미검증. P1: 롤백 후 캐시 갱신 | 3판에서 전부 반영 |
| 3차 (2026-12-11, 3판) | **P0 1건 남음** | 같은 sync_id가 다른 요청 내용으로 재사용되면 내용 일치 검증 없이 조용히 건너뜀 | 4판에서 반영 |
| 4차 (2026-12-11, 4판) | **조건부 통과** — “수신 기록 네 컬럼이 모두 NOT NULL이면 4판 통과 가능, 아니면 `IS DISTINCT FROM` 사용 권장” | 비교를 `IS DISTINCT FROM`으로 바꿔 조건 없이 통과하도록 반영(컬럼은 NOT NULL). 남은 P0 없음 | 4판에 반영 완료 |

- 검토 스레드: https://chatgpt.com/c/6b1b3cbe-38c0-83ee-a812-60164f018a50
