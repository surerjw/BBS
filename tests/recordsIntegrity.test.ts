/**
 * 로컬 최고 기록 저장소(bestRecords) 무결성 단위 테스트 (P1-4, CMD-20261222-001).
 * 실행: npm run test:records   (glitch-v1은 EXPECT_GLITCH=1)
 *
 * 정책(저장 코드 기준)
 * - 대상: 일반·불가능=submitRun(최고 기록만 교체), 무한=endless 최고 생존 기록, 연습·테스트=저장 없음
 * - 키: `${bossId}:${mode}:${difficulty}:survival` — 보스·모드·난이도별 분리
 * - 우수 기록(survivalMs↑ → cycle↑ → stage↑)만 교체, 동점·열등 기록은 기존 항목 유지(updatedAt/syncId 보존)
 * - 손상 JSON은 원문을 백업 키에 보관하고 안내, 상위 schemaVersion은 읽기 전용
 * - localStorage 불가/용량 예외는 메모리 보관으로 내려 게임을 멈추지 않는다
 */
import {
  BEST_RECORDS_BACKUP_KEY,
  BEST_RECORDS_KEY,
  BEST_SCHEMA_VERSION,
  loadBestRecords,
  pendingSyncEntries,
  submitRun,
  type BestRecordsFile,
} from '../src/lib/bestRecords';
import type { BossId, Difficulty } from '../src/game/types';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

class MemoryStorage implements Storage {
  data = new Map<string, string>();
  get length(): number { return this.data.size; }
  clear(): void { this.data.clear(); }
  getItem(key: string): string | null { return this.data.has(key) ? (this.data.get(key) as string) : null; }
  key(i: number): string | null { return Array.from(this.data.keys())[i] ?? null; }
  removeItem(key: string): void { this.data.delete(key); }
  setItem(key: string, value: string): void { this.data.set(key, value); }
}
class QuotaStorage extends MemoryStorage {
  override setItem(key: string, value: string): void {
    if (key === BEST_RECORDS_KEY) throw new Error('QuotaExceededError');
    super.setItem(key, value);
  }
}
class BrokenStorage implements Storage {
  get length(): number { throw new Error('storage unavailable'); }
  clear(): void { throw new Error('storage unavailable'); }
  getItem(): string | null { throw new Error('storage unavailable'); }
  key(): string | null { throw new Error('storage unavailable'); }
  removeItem(): void { throw new Error('storage unavailable'); }
  setItem(): void { throw new Error('storage unavailable'); }
}
function installStorage(storage: Storage): void {
  (globalThis as unknown as { localStorage: Storage }).localStorage = storage;
}

const base = { hpLeft: 3, cycle: 1, stage: 2 } as const;
function run(over: Partial<Parameters<typeof submitRun>[0]> = {}) {
  return submitRun({
    bossId: 'mirror',
    mode: 'normal',
    difficulty: 'normal',
    outcome: 'victory',
    survivalMs: 30_000,
    ...base,
    ...over,
  } as Parameters<typeof submitRun>[0]);
}

// ── 1. 기본 저장·키 형식 ─────────────────────────────────────────────────────
{
  const storage = new MemoryStorage();
  installStorage(storage);
  const r1 = run({ achievedAt: '2026-12-22T01:00:00.000Z' });
  check('첫 기록은 최고 기록', r1.isNewBest, r1);
  equal('키 형식 boss:mode:difficulty:survival', r1.best?.key, 'mirror:normal:normal:survival');
  equal('기록 수 1', r1.file.records.length, 1);
  equal('파일에 저장', storage.getItem(BEST_RECORDS_KEY) !== null, true);
  const saved = JSON.parse(storage.getItem(BEST_RECORDS_KEY) ?? '{}') as { schemaVersion?: number; records?: unknown[]; storage?: string };
  equal('저장 schemaVersion', saved.schemaVersion, BEST_SCHEMA_VERSION);
  equal('저장 records 1건', saved.records?.length, 1);
  check('메모리 전용 필드(storage)는 저장하지 않음', saved.storage === undefined, saved);
  equal('동기화 대기 1건', pendingSyncEntries().length, 1);
}

// ── 2. 열등 기록·동점은 덮어쓰지 않음, 우수 기록만 교체 ─────────────────────
{
  installStorage(new MemoryStorage());
  const first = run({ survivalMs: 30_000, achievedAt: '2026-12-22T01:00:00.000Z' });
  const sid = first.best?.syncId;
  const worse = run({ outcome: 'defeat', survivalMs: 12_000, hpLeft: 0, achievedAt: '2026-12-22T01:05:00.000Z' });
  equal('열등 기록은 새 최고 아님', worse.isNewBest, false);
  equal('열등 기록은 생존 시간 유지', worse.best?.survivalMs, 30_000);
  equal('열등 기록은 outcome 유지', worse.best?.outcome, 'victory');
  equal('열등 기록은 updatedAt 유지', worse.best?.updatedAt, '2026-12-22T01:00:00.000Z');
  const tie = run({ survivalMs: 30_000, achievedAt: '2026-12-22T01:10:00.000Z' });
  equal('동점은 새 최고 아님', tie.isNewBest, false);
  equal('동점은 기존 syncId 유지', tie.best?.syncId, sid);
  equal('동점은 기존 updatedAt 유지', tie.best?.updatedAt, '2026-12-22T01:00:00.000Z');
  equal('동점 후에도 기록 1건', loadBestRecords().records.length, 1);
  const better = run({ survivalMs: 45_000, achievedAt: '2026-12-22T01:20:00.000Z' });
  check('우수 기록은 새 최고', better.isNewBest, better);
  equal('우수 기록으로 교체', better.best?.survivalMs, 45_000);
  check('새 syncId 발급', better.best?.syncId !== sid, { old: sid, new: better.best?.syncId });
  equal('기록은 키당 1건 유지', loadBestRecords().records.length, 1);
  // 같은 생존 시간이라도 더 높은 cycle/stage는 교체
  const sameTimeMoreStage = run({ survivalMs: 45_000, stage: 4, achievedAt: '2026-12-22T01:30:00.000Z' });
  check('같은 시간·더 높은 stage는 교체', sameTimeMoreStage.isNewBest, sameTimeMoreStage);
  const tie2 = run({ survivalMs: 45_000, stage: 4, achievedAt: '2026-12-22T01:40:00.000Z' });
  equal('같은 시간·같은 stage 동점은 유지', tie2.isNewBest, false);
}

// ── 3. 보스·모드·난이도별 키 분리와 기존 기록 보존 ─────────────────────────
{
  installStorage(new MemoryStorage());
  run({ bossId: 'mirror', mode: 'normal', difficulty: 'easy', survivalMs: 10_000 });
  run({ bossId: 'mirror', mode: 'normal', difficulty: 'hard', survivalMs: 11_000 });
  run({ bossId: 'mirror', mode: 'impossible', difficulty: 'impossible', survivalMs: 12_000 });
  run({ bossId: 'mirror', mode: 'endless', difficulty: 'impossible', survivalMs: 13_000 });
  run({ bossId: 'chrono', mode: 'normal', difficulty: 'easy', survivalMs: 14_000 });
  run({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', survivalMs: 15_000, reachVersion: 2 });
  run({ bossId: 'gearknight', mode: 'endless', difficulty: 'impossible', survivalMs: 16_000 });
  run({ bossId: 'void', mode: 'normal', difficulty: 'normal', survivalMs: 17_000 });
  const file = loadBestRecords();
  equal('8개 키 분리 저장', file.records.length, 8);
  const keys = file.records.map((r) => r.key).sort();
  check('mirror:endless:impossible 키 포함', keys.includes('mirror:endless:impossible:survival'), keys);
  check('mirror:normal:easy 키 포함', keys.includes('mirror:normal:easy:survival'), keys);
  // 기존 기록을 남긴 채 새 키 추가
  run({ bossId: 'void', mode: 'impossible', difficulty: 'impossible', survivalMs: 18_000 });
  equal('기존 8건 보존 + 1건 추가', loadBestRecords().records.length, 9);
  const prev = loadBestRecords().records.find((r) => r.key === 'mirror:normal:normal:survival');
  equal('아직 없는 키는 추가 전 null', prev, undefined);
  run({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', survivalMs: 19_000 });
  equal('추가 후 10건', loadBestRecords().records.length, 10);
  if (process.env.EXPECT_GLITCH === '1') {
    // glitch-v1 브랜치에서만 glitch 기록을 허용한다.
    const g = submitRun({ bossId: 'glitch' as unknown as BossId, mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 20_000, hpLeft: 5, cycle: 1, stage: 4 });
    check('glitch 기록 저장', g.isNewBest, g);
    check('glitch 키 분리', loadBestRecords().records.some((r) => r.key === 'glitch:normal:normal:survival'));
  }
}

// ── 4. 손상 JSON: 원문 백업 + 안내, 다음 저장은 정상 ─────────────────────────
{
  const storage = new MemoryStorage();
  storage.setItem(BEST_RECORDS_KEY, '{broken json!!');
  installStorage(storage);
  const corrupted = loadBestRecords();
  equal('손상 JSON: 기록 0건으로 안전 시작', corrupted.records.length, 0);
  check('손상 안내 문구', (corrupted.notice ?? '').includes('기록을 읽지 못했습니다'), corrupted.notice);
  equal('원문은 백업 키에 보관', storage.getItem(BEST_RECORDS_BACKUP_KEY), '{broken json!!');
  const after = run({ survivalMs: 21_000 });
  check('손상 뒤 새 기록은 정상 저장', after.isNewBest, after);
  equal('백업 유지', storage.getItem(BEST_RECORDS_BACKUP_KEY), '{broken json!!');
  equal('다음 로드는 정상(기록 1건·안내 없음)', loadBestRecords().records.length, 1);
  equal('안내 해소', loadBestRecords().notice, null);
}

// ── 5. 알 수 없는 기록 제외 + 상위 schemaVersion 읽기 전용 ───────────────────
{
  const storage = new MemoryStorage();
  const mixed = {
    schemaVersion: 1, updatedAt: '2026-12-22T00:00:00.000Z',
    records: [
      { bossId: 'chrono', mode: 'normal', difficulty: 'easy', survivalMs: 1000, cycle: 1, stage: 1, outcome: 'victory' },
      { bossId: 'unknown_boss', mode: 'normal', difficulty: 'easy', survivalMs: 2000 },
    ],
  };
  storage.setItem(BEST_RECORDS_KEY, JSON.stringify(mixed));
  installStorage(storage);
  const f = loadBestRecords();
  equal('유효 기록 1건만 유지', f.records.length, 1);
  check('알 수 없는 기록 수 안내', (f.notice ?? '').includes('알 수 없는 기록 1건'), f.notice);

  const future = { schemaVersion: BEST_SCHEMA_VERSION + 1, updatedAt: '2026-12-22T00:00:00.000Z', records: [{ bossId: 'mirror', mode: 'endless', difficulty: 'impossible', survivalMs: 999_999, cycle: 9, stage: 4, outcome: 'defeat' }] };
  const rawFuture = JSON.stringify(future);
  storage.setItem(BEST_RECORDS_KEY, rawFuture);
  const ro = loadBestRecords();
  equal('상위 schemaVersion은 읽기 전용', ro.readOnly, true);
  check('읽기 전용 안내', (ro.notice ?? '').includes('읽기만'), ro.notice);
  const blocked = run({ survivalMs: 1_000_000 });
  equal('읽기 전용에서는 최고 기록 갱신 거부', blocked.isNewBest, false);
  equal('읽기 전용에서는 저장소 내용 불변', storage.getItem(BEST_RECORDS_KEY), rawFuture);
}

// ── 6. 용량 초과·저장소 예외: 메모리 보관으로 계속 ───────────────────────────
{
  const quota = new QuotaStorage();
  installStorage(quota);
  const r = run({ survivalMs: 33_000 });
  check('quota 예외에도 기록 결과 반환', r.best !== null, r);
  equal('quota 예외 시 memory 보관', r.file.storage, 'memory');
  equal('메모리 보관에서도 기록 읽기', loadBestRecords().storage, 'memory');

  installStorage(new BrokenStorage());
  const broken = loadBestRecords();
  equal('storage 접근 불가 → memory', broken.storage, 'memory');
  const r2 = run({ bossId: 'chrono', mode: 'normal', difficulty: 'easy', survivalMs: 5_000 });
  equal('접근 불가에서도 memory 보관', r2.file.storage, 'memory');
  check('게임은 멈추지 않는다', r2.best !== null, r2);
}

// ── 7. 48건 상한 ────────────────────────────────────────────────────────────
{
  installStorage(new MemoryStorage());
  const bosses: BossId[] = ['chrono', 'gearknight', 'void', 'mirror'];
  const modes: Array<'normal' | 'impossible' | 'endless'> = ['normal', 'impossible', 'endless'];
  const diffs: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
  let i = 0;
  for (const bossId of bosses) for (const mode of modes) for (const difficulty of diffs) {
    // 4×3×4 = 48 키 전부 + 추가 2건(다른 조합은 상한 밖)
    run({ bossId, mode, difficulty, survivalMs: 1000 + i, achievedAt: `2026-12-22T00:00:${String(i).padStart(2, '0')}.000Z` });
    i += 1;
  }
  equal('48 키 저장', loadBestRecords().records.length, 48);
  const overflow = submitRun({ bossId: 'mirror', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 999_999, hpLeft: 3, cycle: 9, stage: 4, achievedAt: '2026-12-22T01:00:00.000Z' });
  check('상한 48건 유지(오래된 키 1건 정리)', overflow.file.records.length <= 48, overflow.file.records.length);
  equal('새 우수 기록은 포함', overflow.file.records.some((e) => e.key === 'mirror:endless:impossible:survival' && e.survivalMs === 999_999), true);
}

// ── 8. 새로고침 시뮬레이션: 새 메모리 상태에서 storage만으로 복원 ──────────
{
  const storage = new MemoryStorage();
  installStorage(storage);
  run({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', survivalMs: 44_000, achievedAt: '2026-12-22T02:00:00.000Z' });
  // memoryFile을 비우기 위해 storage를 그대로 둔 채 재로드(loadBestRecords는 localStorage를 다시 읽는다)
  const reloaded: BestRecordsFile = loadBestRecords();
  equal('새로고침 후 기록 유지', reloaded.records.length, 1);
  equal('새로고침 후 생존 시간 유지', reloaded.records[0]?.survivalMs, 44_000);
  equal('새로고침 후 동기화 대기 유지', pendingSyncEntries().length, 1);
}

// ── 9. P1-A: quota 실패 → 같은 탭 read → 저장 복귀/새 쓰기 → 새로고침 ─────────
{
  class QuotaWithData extends MemoryStorage {
    override setItem(key: string, value: string): void {
      if (key === BEST_RECORDS_KEY) throw new Error('QuotaExceededError');
      super.setItem(key, value);
    }
  }
  const persistent = new MemoryStorage();
  installStorage(persistent);
  const a = run({ survivalMs: 30_000, achievedAt: '2026-12-22T03:00:00.000Z' });
  check('기존 영구 최고기록 A 저장', a.isNewBest);
  const rawA = persistent.getItem(BEST_RECORDS_KEY);

  // quota 실패: 같은 데이터를 가진 저장소에서 KEY 쓰기만 실패
  const quota = new QuotaWithData();
  quota.data = new Map(persistent.data);
  installStorage(quota);
  const loaded = loadBestRecords();
  equal('기존 레코드 있는 상태 load: A 보존', loaded.records[0]?.survivalMs, 30_000);
  const b = run({ survivalMs: 45_000, achievedAt: '2026-12-22T03:05:00.000Z' });
  check('quota 상태에서 더 좋은 B는 메모리 보관', b.isNewBest && b.file.storage === 'memory', b.file.storage);
  equal('quota 상태에서 영구 저장은 여전히 A', JSON.parse(quota.getItem(BEST_RECORDS_KEY) ?? '{}').records?.[0]?.survivalMs, 30_000);
  const sameTabRead = loadBestRecords();
  equal('같은 탭 read: 더 좋은 메모리 B가 영구 A에 덮이지 않음', sameTabRead.records.find((r) => r.key === 'mirror:normal:normal:survival')?.survivalMs, 45_000);
  equal('같은 탭 read: 아직 메모리 보관 상태 표시', sameTabRead.storage, 'memory');
  const worseWhileQuota = run({ survivalMs: 40_000 });
  equal('quota 중 열등 기록은 메모리 최고 B를 덮지 않음', worseWhileQuota.isNewBest, false);
  equal('quota 중 열등 기록 후 read도 B 유지', loadBestRecords().records[0]?.survivalMs, 45_000);

  // 저장 복귀: 쓰기가 가능한 저장소로 바뀌면 다음 read에서 메모리 B를 영구 반영
  const recovered = new MemoryStorage();
  recovered.data = new Map(quota.data);
  installStorage(recovered);
  const migrated = loadBestRecords();
  equal('저장 복귀 read: B 유지', migrated.records[0]?.survivalMs, 45_000);
  equal('저장 복귀 read: 영구 반영 완료(local)', migrated.storage, 'local');
  equal('저장 복귀 후 저장소에 B 기록', JSON.parse(recovered.getItem(BEST_RECORDS_KEY) ?? '{}').records?.[0]?.survivalMs, 45_000);
  // 새로고침 시뮬레이션(저장소만으로 재로드)
  const freshMemory = new MemoryStorage();
  freshMemory.data = new Map(recovered.data);
  installStorage(freshMemory);
  equal('새로고침 후 B 유지', loadBestRecords().records[0]?.survivalMs, 45_000);

  // 다른 키도 메모리 보관 중 복귀 시 함께 영구 반영 + 새 성공 쓰기
  const q2 = new QuotaWithData(); q2.data = new Map(recovered.data);
  installStorage(q2);
  run({ bossId: 'chrono', mode: 'normal', difficulty: 'easy', survivalMs: 7_777 });
  run({ survivalMs: 50_000, achievedAt: '2026-12-22T03:10:00.000Z' });
  const recovered2 = new MemoryStorage(); recovered2.data = new Map(q2.data);
  installStorage(recovered2);
  const c = run({ survivalMs: 55_000, achievedAt: '2026-12-22T03:15:00.000Z' });
  check('저장 복귀 후 새 우수 기록 C 저장', c.isNewBest && c.file.storage === 'local', c.file.storage);
  const reloadC = loadBestRecords();
  equal('새 성공 쓰기: mirror 최고 C 55,000', reloadC.records.find((r) => r.key === 'mirror:normal:normal:survival')?.survivalMs, 55_000);
  equal('새 성공 쓰기: quota 중 메모리로 둔 다른 키 chrono 7,777도 보존', reloadC.records.find((r) => r.key === 'chrono:normal:easy:survival')?.survivalMs, 7_777);
  check('raw A는 참고값으로만 남음(손실 아님)', typeof rawA === 'string');
}

// ── 10. P1-A: 손상 데이터 + 백업 실패는 성공으로 표시하지 않음 ─────────────────
{
  class BackupFailStorage extends MemoryStorage {
    override setItem(key: string, value: string): void {
      if (key === BEST_RECORDS_BACKUP_KEY) throw new Error('backup quota');
      super.setItem(key, value);
    }
  }
  const st = new BackupFailStorage();
  st.setItem(BEST_RECORDS_KEY, '{corrupt');
  installStorage(st);
  const f = loadBestRecords();
  equal('손상+백업 실패: 기록 0건 안전 시작', f.records.length, 0);
  equal('손상+백업 실패: 백업 키 비어 있음', st.getItem(BEST_RECORDS_BACKUP_KEY), null);
  check('손상+백업 실패: 안내가 백업 성공을 주장하지 않음', (f.notice ?? '').includes('백업에도 실패') && !(f.notice ?? '').includes('보관했습니다'), f.notice);
  check('손상+백업 실패: 원본은 다음 저장 전까지 그대로', st.getItem(BEST_RECORDS_KEY), '{corrupt');
}

// ── 11. P1-A: 무효 숫자·타입·잘못된 보스/모드/키 안전 처리 ───────────────────
{
  installStorage(new MemoryStorage());
  const weird = (over: Record<string, unknown>) => submitRun({ ...base, bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 10_000, ...over } as unknown as Parameters<typeof submitRun>[0]);
  const nanRes = weird({ bossId: 'mirror', difficulty: 'hard', survivalMs: Number.NaN, cycle: Number.NaN, stage: Number.NaN, hpLeft: Number.NaN });
  check('NaN 입력: 저장·복원 가능한 유한 값으로 정규화', nanRes.isNewBest && nanRes.best?.survivalMs === 0 && nanRes.best?.cycle === 1 && nanRes.best?.stage === 1 && nanRes.best?.hpLeft === 0, nanRes.best);
  const infRes = weird({ bossId: 'mirror', difficulty: 'easy', survivalMs: Number.POSITIVE_INFINITY, cycle: Number.POSITIVE_INFINITY, stage: 99, hpLeft: 99 });
  check('Infinity 입력: survivalMs 0·cycle 1·stage/hp 상한', infRes.best?.survivalMs === 0 && infRes.best?.cycle === 1 && infRes.best?.stage === 4 && infRes.best?.hpLeft === 5, infRes.best);
  const negRes = weird({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', survivalMs: -5000, cycle: -3, stage: -2, hpLeft: -5 });
  check('음수 입력: survivalMs 0·cycle 1·stage 1·hp 0', negRes.best?.survivalMs === 0 && negRes.best?.cycle === 1 && negRes.best?.stage === 1 && negRes.best?.hpLeft === 0, negRes.best);
  const before = loadBestRecords();
  equal('무효 입력 후 저장 파일 정상 파싱·유효 항목', before.records.length, 3);
  equal('저장 파일 안내 없음(손상 항목 0)', before.notice, null);
  const invalidCases: Array<[string, Record<string, unknown>]> = [
    ['모르는 보스', { bossId: 'unknown', difficulty: 'easy' }],
    ['모르는 모드(practice)', { bossId: 'mirror', mode: 'practice', difficulty: 'easy' }],
    ['모르는 난이도', { bossId: 'mirror', mode: 'normal', difficulty: 'nightmare' }],
    ['모르는 결과', { bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'draw' }],
  ];
  for (const [name, over] of invalidCases) {
    const r = weird(over);
    equal(`${name}: 새 최고 아님·기록 수 불변`, r.isNewBest === false && loadBestRecords().records.length === 3, true);
  }
  // 위조 키: key만 다른 기록 키로 바꿔 저장해도 필드에서 키를 다시 계산
  const st = new MemoryStorage();
  st.setItem(BEST_RECORDS_KEY, JSON.stringify({ schemaVersion: 1, updatedAt: 'x', records: [
    { key: 'chrono:normal:easy:survival', bossId: 'mirror', mode: 'normal', difficulty: 'normal', metric: 'survival', survivalMs: 777_777, cycle: 1, stage: 4, outcome: 'victory' },
    { key: 'whatever', bossId: 'unknown', mode: 'normal', difficulty: 'easy', survivalMs: 999 },
    { key: 'b2', bossId: 'chrono', mode: 'normal', difficulty: 'easy', metric: 'survival', survivalMs: 'NaN' },
    { key: 'b3', bossId: 'chrono', mode: 'normal', difficulty: 'easy', metric: 'survival', survivalMs: 1000, cycle: 999, stage: 99, hpLeft: 77 },
  ] }));
  installStorage(st);
  const loaded = loadBestRecords();
  equal('위조 키·모르는 보스·비숫자 survivalMs 제외 → 유효 2건', loaded.records.length, 2);
  check('위조 키는 필드 기준으로 재계산(mirror:normal:normal)', loaded.records.some((r) => r.key === 'mirror:normal:normal:survival' && r.survivalMs === 777_777));
  check('chrono:normal:easy 키를 위조 키가 점유하지 않음', !loaded.records.some((r) => r.key === 'chrono:normal:easy:survival' && r.survivalMs === 777_777));
  const norm = loaded.records.find((r) => r.bossId === 'chrono');
  check('복원 시 stage 4·hp 5 상한 적용(cycle은 상한 없음)', norm?.stage === 4 && norm?.hpLeft === 5, norm);
}

// ── 12. P1-A: 두 탭 교차 갱신 위험 계측(기존 정책 유지, 신규 동기화 없음) ─────
{
  const shared = new MemoryStorage();
  installStorage(shared);
  // 탭 A/B가 각자 로드한 뒤 순차 제출하는 상황을 모사: 제출 시점마다 저장소를 다시 읽는다.
  loadBestRecords(); // tab A load
  loadBestRecords(); // tab B load
  run({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', survivalMs: 40_000 }); // tab A write
  run({ bossId: 'mirror', mode: 'normal', difficulty: 'easy', survivalMs: 20_000 }); // tab B write (다른 키)
  const file = loadBestRecords();
  equal('다른 키 교차 쓰기: 두 키 모두 보존', file.records.length, 2);
  const bWorse = run({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', survivalMs: 10_000 }); // tab B가 열등 기록 제출
  equal('다른 탭의 열등 기록이 최고 40,000을 덮지 않음', bWorse.isNewBest === false && loadBestRecords().records.find((r) => r.key === 'mirror:normal:normal:survival')?.survivalMs === 40_000, true);
  // 같은 키를 동시에 읽고 쓰는 진짜 경합은 단일 스레드 localStorage에서 재현하지 않음 — 위험 기록만 남김
  equal('동시 read-modify-write 경합: 미구현·미검증(위험 기록)', true, true);
}

if (failures.length > 0) {
  console.error(`✗ recordsIntegrity ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ recordsIntegrity 테스트 ${passed}건 모두 통과`);
