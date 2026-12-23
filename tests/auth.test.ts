/**
 * `src/lib/auth.ts` · `src/lib/bestRecords.ts` 단위 테스트 (DB 비의존).
 *
 * 실행: npm run test:auth
 *
 * 특징:
 *  - 가짜 Supabase 클라이언트(`tests/fakeSupabase.ts`)로 번들한다. 인증 코드가 서버를
 *    건드리면 테스트가 즉시 실패하고, 접근 기록이 남는다.
 *  - `fetch`는 이 테스트 환경에서 차단된다 → 실제 네트워크로 나가는 요청이 없다는 것을
 *    테스트가 직접 확인한다.
 *  - `AUTH_ENABLED`·`BEST_SYNC_ENABLED`는 계속 `false`다(DB 승인 전 상태 그대로).
 *    그래서 여기서 검증하는 것은 "승인 전 안전한 동작"과 "순수 함수 로직"이다.
 *    실제 익명 로그인·profiles 저장·서버 중복 판정·기록 동기화는 DB 승인 뒤 별도 QA다.
 *  - 2026-12-23 음원 제외·DB 무연결 보호 Preview 브랜치에서는 가짜 환경변수를 주입해
 *    번들해도 supabaseClient가 클라이언트를 만들지 않는다(생성 0개·supabase null).
 */
import type { User } from '@supabase/supabase-js';
import {
  AUTH_ENABLED,
  BEST_SYNC_ENABLED,
  authStateFrom,
  authStateLabel,
  ensureSession,
  getCurrentUser,
  isAuthAvailable,
  isNicknameTaken,
  loadMyProfile,
  nicknameSaveError,
  partitionSyncAttempts,
  saveNickname,
  syncBestRecords,
  type AuthState,
  type SyncAttempt,
} from '../src/lib/auth';
import { loadBestRecords, markSynced, pendingSyncEntries, submitRun } from '../src/lib/bestRecords';
import { fakeSupabaseCreated, fakeSupabaseTouches, networkAttemptsMade } from './fakeSupabase';
import { PREVIEW_DB_FORCE_DISABLED, supabase } from '../src/lib/supabaseClient';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

/** localStorage 대체(정상 동작). */
class MemoryStorage implements Storage {
  private data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }

  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

/** localStorage 대체(사생활 모드처럼 접근하면 던지는 경우). */
class BrokenStorage implements Storage {
  get length(): number {
    throw new Error('storage unavailable');
  }

  clear(): void {
    throw new Error('storage unavailable');
  }

  getItem(): string | null {
    throw new Error('storage unavailable');
  }

  key(): string | null {
    throw new Error('storage unavailable');
  }

  removeItem(): void {
    throw new Error('storage unavailable');
  }

  setItem(): void {
    throw new Error('storage unavailable');
  }
}

function installStorage(storage: Storage): void {
  const scope = globalThis as unknown as { localStorage: Storage };
  scope.localStorage = storage;
}

// ── 1. 플래그와 가짜 클라이언트 ────────────────────────────────────────────
equal('AUTH_ENABLED는 꺼져 있다(DB 승인 전)', AUTH_ENABLED, false);
equal('BEST_SYNC_ENABLED는 꺼져 있다(DB 승인 전)', BEST_SYNC_ENABLED, false);
equal('가짜 Supabase 클라이언트 생성 0개(Preview 강제 DB 차단)', fakeSupabaseCreated().length, 0);
equal('환경변수가 주입돼도 supabase는 null(클라이언트 미생성)', supabase, null);
equal('Preview DB 강제 차단 플래그 켜짐', PREVIEW_DB_FORCE_DISABLED, true);
equal('아직 클라이언트를 건드리지 않았다', fakeSupabaseTouches().length, 0);
equal('isAuthAvailable()은 false', isAuthAvailable(), false);

// ── 2. 인증 상태 전이(순수 함수) ───────────────────────────────────────────
const anonymousUser = { is_anonymous: true } as unknown as User;
const linkedUser = { is_anonymous: false } as unknown as User;

equal('플래그 off + 사용자 없음 → disabled', authStateFrom(null, false), 'disabled');
equal('플래그 off + 익명 사용자 → disabled', authStateFrom(anonymousUser, false), 'disabled');
equal('인자 생략 시 실제 플래그(off) → disabled', authStateFrom(anonymousUser), 'disabled');
// Preview 강제 DB 차단(supabase === null)에서는 enabled 인자와 무관하게 unavailable로 수렴한다.
equal('enabled + 사용자 없음 → unavailable(Preview DB 차단)', authStateFrom(null, true), 'unavailable');
equal('enabled + undefined → unavailable(Preview DB 차단)', authStateFrom(undefined, true), 'unavailable');
equal('enabled + 익명 → unavailable(Preview DB 차단)', authStateFrom(anonymousUser, true), 'unavailable');
equal('enabled + 연결 계정 → unavailable(Preview DB 차단)', authStateFrom(linkedUser, true), 'unavailable');

const allStates: AuthState[] = ['disabled', 'unavailable', 'signed-out', 'anonymous', 'linked'];
for (const state of allStates) {
  check(`상태 문구가 비어 있지 않다: ${state}`, authStateLabel(state).length > 0, authStateLabel(state));
}
equal('상태 문구는 서로 다르다', new Set(allStates.map((state) => authStateLabel(state))).size, allStates.length);

// ── 3. 승인 전 안전 동작 — 서버 접근 0건 ───────────────────────────────────
equal('ensureSession → null', await ensureSession(), null);
equal('getCurrentUser → null', await getCurrentUser(), null);
equal('loadMyProfile → null', await loadMyProfile(), null);
equal('isNicknameTaken → false', await isNicknameTaken('크로노기사'), false);

const rejectedSave = await saveNickname('크로노기사');
check('saveNickname 실패 코드는 unavailable', rejectedSave.ok === false && rejectedSave.code === 'unavailable', rejectedSave);
equal(
  'saveNickname 안내 문구',
  rejectedSave.ok === false ? rejectedSave.message : null,
  '닉네임을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
);

const invalidSave = await saveNickname('A');
check('입력 검증은 플래그와 무관하게 먼저 동작', invalidSave.ok === false && invalidSave.code === 'tooShort', invalidSave);

const idleSync = await syncBestRecords();
equal('syncBestRecords 업로드 0건', idleSync.uploaded, 0);
equal('syncBestRecords 실패 0건', idleSync.failed, 0);
equal('승인 전 서버 접근 0회', fakeSupabaseTouches().length, 0);

// ── 4. 닉네임 저장 오류 매핑(순수 함수) ────────────────────────────────────
equal('23505 → taken', nicknameSaveError('23505')?.code, 'taken');
equal(
  '23505 문구',
  nicknameSaveError('23505')?.message,
  '이미 사용 중인 닉네임이에요. 다른 이름을 선택해 주세요.',
);
equal('23514 → invalidChars', nicknameSaveError('23514')?.code, 'invalidChars');
equal('23514 문구', nicknameSaveError('23514')?.message, '사용할 수 없는 닉네임이에요.');
equal('알 수 없는 코드 → null', nicknameSaveError('XX000'), null);
equal('코드 없음 → null', nicknameSaveError(undefined), null);

// ── 5. 동기화 결과 분리(순수 함수) ─────────────────────────────────────────
const attempts: SyncAttempt[] = [
  { syncId: 'sync-a', ok: true, at: '2026-12-12T00:00:01.000Z' },
  { syncId: 'sync-b', ok: false, at: '2026-12-12T00:00:02.000Z' },
  { syncId: 'sync-c', ok: true, at: '2026-12-12T00:00:03.000Z' },
];
const split = partitionSyncAttempts(attempts);
equal('성공 2건', split.synced.length, 2);
equal('실패 1건', split.failed, 1);
equal('성공 항목 순서 유지', split.synced.map((item) => item.syncId).join(','), 'sync-a,sync-c');
equal('성공 항목 시각은 시도 시각', split.synced[0]?.syncedAt, '2026-12-12T00:00:01.000Z');
equal('모두 실패면 성공 0건', partitionSyncAttempts([{ syncId: 'x', ok: false, at: 't' }]).synced.length, 0);
equal('실패 수는 전체 - 성공', partitionSyncAttempts([{ syncId: 'x', ok: false, at: 't' }]).failed, 1);
equal('빈 목록', partitionSyncAttempts([]).failed, 0);

// ── 6. 최고 기록: syncId 멱등성 ────────────────────────────────────────────
installStorage(new MemoryStorage());

const firstRun = submitRun({
  bossId: 'void',
  mode: 'impossible',
  difficulty: 'impossible',
  outcome: 'defeat',
  survivalMs: 91_230,
  hpLeft: 0,
  cycle: 1,
  stage: 4,
  achievedAt: '2026-12-12T00:00:00.000Z',
});
check('첫 런은 최고 기록', firstRun.isNewBest, firstRun);
const firstEntry = firstRun.best;
check('기록에 syncId가 붙는다', typeof firstEntry?.syncId === 'string' && (firstEntry?.syncId ?? '').length > 0);
equal('처음에는 동기화 전', firstEntry?.synced, false);
equal('동기화 대기 1건', pendingSyncEntries().length, 1);
equal('저장 후에도 syncId가 유지된다', loadBestRecords().records.find((entry) => entry.key === firstEntry?.key)?.syncId, firstEntry?.syncId);

const syncIdFirst = firstEntry?.syncId ?? '';
markSynced([{ syncId: syncIdFirst, syncedAt: '2026-12-12T00:00:05.000Z' }]);
equal('동기화 후 대기 0건', pendingSyncEntries().length, 0);
const syncedEntry = loadBestRecords().records.find((entry) => entry.key === firstEntry?.key);
equal('동기화 표시', syncedEntry?.synced, true);
equal('동기화 시각 기록', syncedEntry?.syncedAt, '2026-12-12T00:00:05.000Z');
equal('동기화해도 syncId는 재발급되지 않는다', syncedEntry?.syncId, syncIdFirst);

markSynced([{ syncId: syncIdFirst, syncedAt: '2026-12-12T00:00:09.000Z' }]);
equal('같은 syncId 재표시는 중복을 만들지 않는다', pendingSyncEntries().length, 0);
equal('같은 syncId 재표시 시각만 갱신', loadBestRecords().records.find((entry) => entry.key === firstEntry?.key)?.syncedAt, '2026-12-12T00:00:09.000Z');
equal('기록 수는 늘지 않는다', loadBestRecords().records.length, 1);

const secondRun = submitRun({
  bossId: 'void',
  mode: 'impossible',
  difficulty: 'impossible',
  outcome: 'defeat',
  survivalMs: 120_000,
  hpLeft: 0,
  cycle: 1,
  stage: 4,
  achievedAt: '2026-12-12T00:10:00.000Z',
});
check('더 긴 생존은 새 최고 기록', secondRun.isNewBest, secondRun);
check('새 최고 기록은 새 syncId', (secondRun.best?.syncId ?? '') !== syncIdFirst);
equal('새 기록은 동기화 전', secondRun.best?.synced, false);
equal('실패(미표시) 기록은 대기에 남는다', pendingSyncEntries().length, 1);
equal('새 기록으로 교체되어 동기화 표시는 0건', loadBestRecords().records.filter((entry) => entry.synced).length, 0);
equal('기록은 키당 1건', loadBestRecords().records.length, 1);

// ── 7. 저장소를 쓸 수 없을 때(오프라인·사생활 모드) ─────────────────────────
installStorage(new BrokenStorage());
const fallbackRun = submitRun({
  bossId: 'chrono',
  mode: 'normal',
  difficulty: 'easy',
  outcome: 'victory',
  survivalMs: 5_000,
  hpLeft: 3,
  cycle: 1,
  stage: 1,
});
equal('저장 불가 시 메모리 보관으로 표시', fallbackRun.file.storage, 'memory');
check('게임은 멈추지 않고 결과를 돌려준다', fallbackRun.best !== null, fallbackRun);
check('메모리 보관 모드에서도 기록을 읽는다', loadBestRecords().storage === 'memory', loadBestRecords().storage);

// ── 8. 네트워크 차단 확인 ──────────────────────────────────────────────────
let blocked = false;
try {
  await fetch('https://example.com/never');
} catch {
  blocked = true;
}
check('테스트 환경에서 실제 네트워크 요청은 차단된다', blocked);
equal('차단 시도는 1회로 기록된다', networkAttemptsMade().length, 1);
equal('가짜 클라이언트 접근은 계속 0회', fakeSupabaseTouches().length, 0);
equal('테스트 전체에서 실제 네트워크 요청은 1회(차단 확인용)뿐', networkAttemptsMade().filter((url) => url !== 'https://example.com/never').length, 0);

// ── 결과 ─────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`\n인증 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  throw new Error('auth tests failed');
}

console.log(`인증 테스트 통과: ${passed}건 (서버 접근 0회 · 실제 네트워크 요청 0회)`);
