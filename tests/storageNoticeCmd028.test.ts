/**
 * CMD-20261225-028 — Web Locks 미지원 환경 기록·업적 저장 안내 영구 회귀 테스트.
 * 실행: npm run test:storage-notice-cmd028
 *
 * 검증 계약
 *  A. 공용 환경 판별(`storageLockEnvironment.ts`) 3분류(available/unsupported/unclear)와
 *     `isLegacySyncAllowed()` 일관성, 판별이 락 요청·저장소 접근을 만들지 않음.
 *  B. 안내 정책 — 정상 지원·상태 불명확 환경은 null(불필요한 경고 0), **명확히 미지원(unsupported)**
 *     환경에서만 다중 탭 감지 여부와 무관하게 한계 안내 반환(저장 데이터 없이도, 첫 저장 이전에도).
 *  C. 안내 문구 계약 — GPT 승인 권장 문구 그대로, 해결·완전 보호 주장 표현 0.
 *  D. 안내가 저장 값·저장 키·락 요청·타이머를 바꾸지 않음.
 *  E. 저장 계약 비회귀 — 미지원 동기 폴백·지원 락 경로·불명확 fail-closed(보류 안내 유지),
 *     기록·업적의 기존 저장 상태 라벨/한계 안내 유지, 손상 원문 백업 계약 유지.
 *  F. 구조 회귀 — bestRecords.ts·achievements.ts 가 공용 판별을 재사용(중복 판별 0),
 *     타이틀·4보스 결과 화면이 같은 `StorageLimitNotice` 컴포넌트를 사용.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  isLegacySyncAllowed,
  lockEnvironment,
  storageLimitNotice,
  STORAGE_LIMIT_NOTICE_BODY,
  STORAGE_LIMIT_NOTICE_TITLE,
} from '../src/lib/storageLockEnvironment';
import {
  BEST_RECORDS_KEY,
  BEST_RECORDS_BACKUP_KEY,
  bestSaveStateLabel,
  loadBestRecords,
  submitRun,
} from '../src/lib/bestRecords';
import {
  ACHIEVEMENTS_KEY,
  ACHIEVEMENTS_BACKUP_KEY,
  achievementSaveLimitHint,
  achievementSaveStateLabel,
  grantAchievement,
  loadAchievements,
} from '../src/lib/achievements';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

class CountingStorage implements Storage {
  data = new Map<string, string>();
  gets = 0;
  sets = 0;
  removes = 0;
  get length(): number { return this.data.size; }
  clear(): void { this.data.clear(); }
  getItem(key: string): string | null { this.gets += 1; return this.data.has(key) ? (this.data.get(key) as string) : null; }
  key(i: number): string | null { return Array.from(this.data.keys())[i] ?? null; }
  removeItem(key: string): void { this.removes += 1; this.data.delete(key); }
  setItem(key: string, value: string): void { this.sets += 1; this.data.set(key, value); }
  rawSet(key: string, value: string): void { this.data.set(key, value); }
  raw(key: string): string | null { return this.data.has(key) ? (this.data.get(key) as string) : null; }
  touchCount(): number { return this.gets + this.sets + this.removes; }
}

function installStorage(storage: Storage): void {
  (globalThis as unknown as { localStorage: Storage }).localStorage = storage;
}
function setNavigator(value: unknown): void {
  Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
}
function setLocks(locks: unknown): void {
  setNavigator({ locks });
}

interface RawRecord { key?: string; survivalMs?: number }
interface RawUnlock { id?: string }
function parse(raw: string | null): { records?: RawRecord[]; unlocks?: RawUnlock[] } | null {
  if (raw === null) return null;
  return JSON.parse(raw) as { records?: RawRecord[]; unlocks?: RawUnlock[] };
}
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
async function settle(n = 6): Promise<void> { for (let i = 0; i < n; i += 1) await tick(); }

class SerialLockManager {
  calls: string[] = [];
  request(name: string, options: unknown, callback?: () => unknown): Promise<unknown> {
    this.calls.push(name);
    const cb = (typeof options === 'function' ? options : callback) as () => unknown;
    return Promise.resolve().then(() => cb());
  }
}

async function main(): Promise<void> {
  // ── A. 공용 환경 판별 ────────────────────────────────────────────────────
  {
    let requestCalls = 0;
    const locks = {
      request(name: string, options: unknown, callback?: () => unknown): Promise<unknown> {
        requestCalls += 1;
        const cb = (typeof options === 'function' ? options : callback) as () => unknown;
        return Promise.resolve().then(() => cb());
      },
    };
    setNavigator({ locks });
    const env = lockEnvironment();
    check('A1 available: locks.request 함수가 있으면 kind=available 이고 같은 locks 객체를 돌려준다',
      env.kind === 'available' && env.kind === 'available' && env.locks === (locks as unknown as LockManager), env.kind);
    equal('A2 available: isLegacySyncAllowed=false', isLegacySyncAllowed(), false);

    setNavigator({});
    equal('A3 unsupported: navigator.locks 가 undefined 이면 kind=unsupported', lockEnvironment().kind, 'unsupported');
    equal('A4 unsupported: isLegacySyncAllowed=true', isLegacySyncAllowed(), true);

    setNavigator(null);
    equal('A5 unsupported: navigator 가 null 이어도 kind=unsupported', lockEnvironment().kind, 'unsupported');

    Object.defineProperty(globalThis, 'navigator', { configurable: true, get() { throw new Error('denied'); } });
    // CMD-20261225-029 P0 경계 정정: navigator 접근 예외는 명확한 미지원이 아니므로 unclear(fail-closed).
    equal('A6 unclear: navigator 접근이 던지면 kind=unclear(무락 쓰기 허용 금지)', lockEnvironment().kind, 'unclear');

    setNavigator({ get locks(): unknown { throw new Error('SecurityError'); } });
    equal('A7 unclear: locks getter 가 던지면 kind=unclear', lockEnvironment().kind, 'unclear');
    equal('A8 unclear: isLegacySyncAllowed=false (동기 폴백 자동 진입 금지)', isLegacySyncAllowed(), false);

    setLocks({});
    equal('A9 unclear: locks.request 가 함수가 아니면 kind=unclear', lockEnvironment().kind, 'unclear');

    check('A10 판별은 locks.request 를 호출하지 않는다', requestCalls === 0, requestCalls);

    // ── B. 4환경 안내 정책 ────────────────────────────────────────────────
    setNavigator({ locks });
    equal('B1 정상 지원(available): 한계 안내 null — 불필요한 경고 0', storageLimitNotice(), null);
    equal('B2 정상 지원: 안내 판정이 락 요청 0', requestCalls, 0);

    setLocks(undefined);
    const unsupportedNotice = storageLimitNotice();
    check('B3 명확히 미지원(unsupported): 안내 객체 반환(다중 탭 감지·저장 데이터와 무관)',
      unsupportedNotice !== null && unsupportedNotice.title === STORAGE_LIMIT_NOTICE_TITLE && unsupportedNotice.body === STORAGE_LIMIT_NOTICE_BODY,
      unsupportedNotice);

    setNavigator({ get locks(): unknown { throw new Error('SecurityError'); } });
    equal('B4 상태 불명확(locks getter throw): 안내 null — 기존 fail-closed·보류 안내 유지', storageLimitNotice(), null);
    setLocks({});
    equal('B5 상태 불명확(locks.request 없음): 안내 null — 기존 fail-closed·보류 안내 유지', storageLimitNotice(), null);

    // ── C. 안내 문구 계약 ──────────────────────────────────────────────────
    equal('C1 안내 제목', STORAGE_LIMIT_NOTICE_TITLE, '기록 및 업적 저장 안내');
    equal('C2 안내 본문(GPT 승인 권장 문구 그대로)', STORAGE_LIMIT_NOTICE_BODY,
      '이 브라우저에서는 게임을 여러 탭에서 동시에 실행하면 기록이나 업적이 유실될 수 있습니다. 원활한 저장을 위해 게임을 한 탭에서만 이용해 주세요.');
    check('C3 본문은 다중 탭 유실 가능성과 한 탭 이용 안내를 담는다',
      STORAGE_LIMIT_NOTICE_BODY.includes('여러 탭') && STORAGE_LIMIT_NOTICE_BODY.includes('유실될 수 있습니다') && STORAGE_LIMIT_NOTICE_BODY.includes('한 탭에서만'), STORAGE_LIMIT_NOTICE_BODY);
    check('C4 해결·완전 보호·보장 주장 표현 0',
      !/(완전|해결|보장|FIXED|안전하게 저장|저장 완료)/.test(STORAGE_LIMIT_NOTICE_TITLE + STORAGE_LIMIT_NOTICE_BODY),
      STORAGE_LIMIT_NOTICE_TITLE + STORAGE_LIMIT_NOTICE_BODY);

    // ── D. 안내 판정의 부작용 0 ────────────────────────────────────────────
    {
      const storage = new CountingStorage();
      installStorage(storage);
      let timerCalls = 0;
      const realSetTimeout = globalThis.setTimeout;
      (globalThis as unknown as { setTimeout: typeof setTimeout }).setTimeout = ((...args: Parameters<typeof setTimeout>) => {
        timerCalls += 1;
        return realSetTimeout(...args);
      }) as typeof setTimeout;
      try {
        for (const locks of [null, undefined, {}, { request() { requestCalls += 1; } }]) {
          if (locks && typeof (locks as { request?: unknown }).request === 'function') setLocks(locks);
          else if (locks === undefined) setLocks(undefined);
          else setNavigator(locks === null ? null : { locks });
          storageLimitNotice();
        }
        storageLimitNotice();
      } finally {
        globalThis.setTimeout = realSetTimeout;
      }
      check('D1 안내 판정은 localStorage 읽기/쓰기/삭제 0', storage.touchCount() === 0, storage.touchCount());
      check('D2 안내 판정은 타이머 0', timerCalls === 0, timerCalls);
      check('D3 안내 판정은 새 저장 키 0', storage.length === 0, Array.from(storage.data.keys()));
    }

    // ── E. 저장 계약 비회귀 + 저장 값 불변 ────────────────────────────────
    {
      // E1~E4: 미지원 환경(동기 폴백) — 안내는 저장 값·키를 바꾸지 않는다.
      const storage = new CountingStorage();
      installStorage(storage);
      setLocks(undefined);
      const before = loadBestRecords();
      check('E1 미지원: 첫 저장 이전에도 안내가 존재하고 파일 notice 는 null', storageLimitNotice() !== null && before.notice === null && before.records.length === 0, { notice: before.notice });
      const submitted = submitRun({ bossId: 'chrono', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 12345, hpLeft: 2, cycle: 1, stage: 3, achievedAt: '2026-12-28T00:00:00.000Z' });
      const rawAfterSave = storage.raw(BEST_RECORDS_KEY);
      const after = loadBestRecords();
      check('E2 미지원: 기존 동기 저장 동작 유지(즉시 기록 저장·최고 기록 갱신)',
        submitted.isNewBest && rawAfterSave !== null && after.records.some((r) => r.key === 'chrono:normal:normal:survival' && r.survivalMs === 12345), rawAfterSave);
      equal('E3 미지원: 저장 직후 기존 상태 라벨 유지(null=저장 완료)', bestSaveStateLabel(after), null);
      check('E4 미지원: 안내 호출 뒤에도 저장 원문·키 불변(안내는 읽기 전용)',
        storage.raw(BEST_RECORDS_KEY) === rawAfterSave && storage.length === 1 && storageLimitNotice() !== null, { keys: Array.from(storage.data.keys()) });

      // E5~E7: 지원 환경(락 경로) — 안내 호출이 락 요청·쓰기를 늘리지 않는다.
      const lockStorage = new CountingStorage();
      installStorage(lockStorage);
      const lockManager = new SerialLockManager();
      setNavigator({ locks: lockManager });
      const lockSubmit = submitRun({ bossId: 'gearknight', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 22000, hpLeft: 3, cycle: 1, stage: 2, achievedAt: '2026-12-28T00:01:00.000Z' });
      check('E5 지원: submitRun 이 기록 락을 요청한다', lockSubmit.isNewBest && lockManager.calls.includes('clocktower.records.best.v1'), lockManager.calls);
      await settle();
      const lockRaw = lockStorage.raw(BEST_RECORDS_KEY);
      const lockCallsAfterCommit = lockManager.calls.length;
      const lockWritesAfterCommit = lockStorage.sets;
      for (let i = 0; i < 5; i += 1) storageLimitNotice();
      await settle(2);
      check('E6 지원: 락 안 커밋으로 저장되고 기록 값 불변',
        lockRaw !== null && (parse(lockRaw)?.records ?? []).some((r) => r.key === 'gearknight:normal:normal:survival' && r.survivalMs === 22000), lockRaw);
      check('E7 지원: 안내 호출은 추가 락 요청 0·추가 쓰기 0·안내 null',
        lockManager.calls.length === lockCallsAfterCommit && lockStorage.sets === lockWritesAfterCommit && storageLimitNotice() === null,
        { lockCallsAfterCommit, now: lockManager.calls.length, writes: lockStorage.sets });

      // E8~E10: 업적 — 미지원 저장·지원 락 저장 모두 기존 계약 유지, 안내 추가는 없음.
      const achStorage = new CountingStorage();
      installStorage(achStorage);
      setLocks(undefined);
      const legacyGrant = grantAchievement({
        id: 'chrono.hp1RampageClear', bossId: 'chrono', difficulty: 'impossible',
        metric: { key: 'hpAtRampageEntry', value: 1, threshold: 1 },
        run: { survivalMs: 30000, cycle: 1, stage: 4, outcome: 'victory' },
      });
      check('E8 미지원: 업적 동기 저장 유지(saved)·저장 상태/한계 라벨 null 유지',
        legacyGrant.granted && legacyGrant.saved && legacyGrant.saveState === 'saved'
        && achievementSaveStateLabel(legacyGrant) === null && achievementSaveLimitHint(legacyGrant) === null
        && (parse(achStorage.raw(ACHIEVEMENTS_KEY))?.unlocks ?? []).some((u) => u.id === 'chrono.hp1RampageClear'),
        { saveState: legacyGrant.saveState });
      check('E9 미지원: 업적 저장 후에도 안내 존재(별도 안내 추가 없이 공용 안내 하나)',
        storageLimitNotice() !== null && achStorage.raw(ACHIEVEMENTS_BACKUP_KEY) === null && achStorage.length === 1,
        Array.from(achStorage.data.keys()));

      const achLockStorage = new CountingStorage();
      installStorage(achLockStorage);
      const achLocks = new SerialLockManager();
      setNavigator({ locks: achLocks });
      const lockedGrant = grantAchievement({
        id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible',
        metric: { key: 'rotorInsideMs', value: 4200, threshold: 4000 },
        run: { survivalMs: 40000, cycle: 1, stage: 4, outcome: 'victory' },
      });
      check('E10 지원: 업적 지급은 즉시 pending·업적 전용 락 요청, 정상 환경 안내 null',
        lockedGrant.granted && lockedGrant.saveState === 'pending' && !lockedGrant.saved
        && achLocks.calls.includes('clocktower.achievements.v1') && storageLimitNotice() === null,
        { saveState: lockedGrant.saveState, calls: achLocks.calls });
      await settle();
      check('E11 지원: 업적 락 커밋 후 저장 상태 라벨/한계 안내 null(기존 완료 표시 규칙 유지)',
        achievementSaveStateLabel(loadAchievements()) === null && achievementSaveLimitHint(loadAchievements()) === null
        && (parse(achLockStorage.raw(ACHIEVEMENTS_KEY))?.unlocks ?? []).some((u) => u.id === 'gear.rotorPerfect'),
        achLockStorage.raw(ACHIEVEMENTS_KEY));

      // E12~E13: 손상 원문 백업 계약 유지(미지원) — 안내와 기존 백업 안내가 함께 공존한다.
      const corruptStorage = new CountingStorage();
      corruptStorage.rawSet(BEST_RECORDS_KEY, '{broken-json');
      installStorage(corruptStorage);
      setLocks(undefined);
      const corruptFile = loadBestRecords();
      check('E12 손상 원문(미지원): 원문 백업 보존·원문 불변·기존 백업 안내 유지',
        corruptStorage.raw(BEST_RECORDS_BACKUP_KEY) === '{broken-json' && corruptStorage.raw(BEST_RECORDS_KEY) === '{broken-json'
        && corruptFile.notice === '기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.',
        { notice: corruptFile.notice, backup: corruptStorage.raw(BEST_RECORDS_BACKUP_KEY) });
      check('E13 손상 원문(미지원): 손상 복구 안내와 미지원 한계 안내가 동시에 정상 반환',
        storageLimitNotice() !== null && corruptFile.notice !== null, corruptFile.notice);

      // E14~E16: 상태 불명확(unclear) — 기존 fail-closed·보류 안내 유지, 미지원 안내는 미표시.
      const unclearStorage = new CountingStorage();
      installStorage(unclearStorage);
      setLocks({});
      const unclearSubmit = submitRun({ bossId: 'void', mode: 'normal', difficulty: 'normal', outcome: 'defeat', survivalMs: 9000, hpLeft: 0, cycle: 1, stage: 2, achievedAt: '2026-12-28T00:02:00.000Z' });
      await settle(3);
      check('E14 불명확: 무락 쓰기 0(fail-closed)·보류 상태 유지',
        unclearFailClosed(unclearSubmit.file, unclearStorage) && bestSaveStateLabel(unclearSubmit.file) === '저장 대기 중',
        { notice: unclearSubmit.file.notice, pending: unclearSubmit.file.pendingSave, raw: unclearStorage.raw(BEST_RECORDS_KEY) });
      equal('E15 불명확: 미지원 한계 안내는 표시하지 않는다(기존 보류 안내만)', storageLimitNotice(), null);

      const achUnclearStorage = new CountingStorage();
      installStorage(achUnclearStorage);
      setLocks({});
      const achUnclear = grantAchievement({
        id: 'void.eventHorizon', bossId: 'void', difficulty: 'hard',
        metric: { key: 'voidBandHoldMs', value: 2500, threshold: 2400 },
        run: { survivalMs: 50000, cycle: 1, stage: 4, outcome: 'victory' },
      });
      await settle(3);
      check('E16 불명확(업적): 무락 쓰기 0·업적 저장 대기 안내와 탭 종료 한계 안내 유지·미지원 안내 미표시',
        achUnclearStorage.raw(ACHIEVEMENTS_KEY) === null
        && achievementSaveStateLabel(achUnclear) === '업적 저장 대기 중'
        && achievementSaveLimitHint(achUnclear) === '탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.'
        && storageLimitNotice() === null,
        { label: achievementSaveStateLabel(achUnclear), hint: achievementSaveLimitHint(achUnclear) });
    }

    // ── F. 구조 회귀(중복 판별 금지·공용 컴포넌트) ─────────────────────────
    {
      const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
      const recordsSrc = read('src/lib/bestRecords.ts');
      const achSrc = read('src/lib/achievements.ts');
      const envSrc = read('src/lib/storageLockEnvironment.ts');
      const noticeSrc = read('src/components/StorageLimitNotice.tsx');
      for (const [name, src] of [['bestRecords.ts', recordsSrc], ['achievements.ts', achSrc]] as const) {
        check(`F1 ${name}: 공용 판별 함수를 import 한다`, /from '\.\/storageLockEnvironment'/.test(src));
        check(`F2 ${name}: 중복 lockEnvironment/isLegacySyncAllowed 정의 0`,
          !/function lockEnvironment\s*\(/.test(src) && !/function isLegacySyncAllowed\s*\(/.test(src) && !/type LockEnvironment\s*=/.test(src));
      }
      check('F3 공용 판별 모듈은 락 요청·저장소·DB·이벤트·타이머를 쓰지 않는다',
        !/\.request\s*\(/.test(envSrc) && !/localStorage|sessionStorage|indexedDB|BroadcastChannel|addEventListener|setTimeout|setInterval/.test(envSrc));
      check('F4 안내 컴포넌트는 공용 판정 함수(storageLimitNotice)만 사용한다',
        /import \{ storageLimitNotice \} from '\.\.\/lib\/storageLockEnvironment'/.test(noticeSrc)
        && /storageLimitNotice\(\)/.test(noticeSrc)
        && !/localStorage|indexedDB|addEventListener|setTimeout|setInterval|\.request\s*\(/.test(noticeSrc)
        && /role="note"/.test(noticeSrc));
      check('F5 안내 컴포넌트는 미지원이 아니면 아무것도 그리지 않는다(null 조기 반환)',
        /if \(!notice\) return null;/.test(noticeSrc));
      const titleSrc = read('src/components/TitleScreen.tsx');
      check('F6 타이틀 기록 영역에 공용 안내 컴포넌트를 렌더한다',
        /import StorageLimitNotice from '\.\/StorageLimitNotice'/.test(titleSrc) && /<StorageLimitNotice className="mt-2" \/>/.test(titleSrc));
      for (const file of ['BossBattle.tsx', 'GearKnightBattle.tsx', 'VoidBattle.tsx', 'MirrorBattle.tsx']) {
        const src = read(`src/components/${file}`);
        check(`F7 ${file}: 공용 안내 컴포넌트를 결과 화면에 같은 클래스로 렌더(모든 보스 동일 정책)`,
          /import StorageLimitNotice from '\.\/StorageLimitNotice'/.test(src)
          && /<StorageLimitNotice className="mx-auto max-w-sm" \/>/.test(src)
          && /!isPractice && .*<StorageLimitNotice/.test(src));
      }
    }
  }

  function unclearFailClosed(file: { storage: 'local' | 'memory'; pendingSave: boolean; pendingReason: 'lock' | 'storage' | null }, storage: CountingStorage): boolean {
    return file.storage === 'local' && file.pendingSave === true && file.pendingReason === 'lock' && storage.raw(BEST_RECORDS_KEY) === null;
  }
}

try {
  await main();
} catch (error) {
  failures.push(`예외: ${String((error as Error)?.stack ?? error).slice(0, 400)}`);
}

setNavigator({ locks: undefined });
if (failures.length > 0) {
  console.error(`✗ storageNoticeCmd028 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const failure of failures.slice(0, 30)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ storageNoticeCmd028 테스트 ${passed}건 모두 통과`);
