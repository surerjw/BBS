/**
 * CMD-20261225-029 P0 — 저장 잠금 환경 판별 예외 경계 영구 회귀 테스트.
 * 실행: npm run test:storage-lock-boundary-cmd029
 *
 * 검증 계약 (CMD-20261225-029 P0·GPT CMD-028 검수 배포 전 추가 확인 경계)
 *  A. `navigator` 자체 접근 예외 → `unclear`(명확한 미지원으로 오판해 무락 쓰기를 허용하지 않는다).
 *  B. `navigator.locks` getter 예외 → `unclear`.
 *  C. `navigator.locks.request` getter 예외 → 예외 전파 0 · `unclear`.
 *  D. `navigator.locks` 없음(`undefined`) → `unsupported` + 미지원 한계 안내 표시(기존 계약).
 *  E. Node의 `navigator` 부재 → 기존 정상 동기 폴백 계약 유지.
 *  F. 요청 거부·동기 예외 → 기존 fail-closed 유지(무락 쓰기 0).
 *  G. `unclear`·거부 환경에서 기록·업적 저장은 무락 쓰기 0·보류(pending)·미지원 안내 미표시.
 *  H. 안내 컴포넌트 렌더링(react-dom/server) — 예외 전파 0·흰 화면 0·React 렌더링 오류 0.
 *  I. 구조 회귀 — 공용 판별 모듈은 부작용 API(`localStorage`·타이머·실제 락 요청) 0,
 *     기록·업적은 공용 판별을 재사용(중복 판별 0).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import StorageLimitNotice from '../src/components/StorageLimitNotice';
import {
  isLegacySyncAllowed,
  lockEnvironment,
  storageLimitNotice,
  STORAGE_LIMIT_NOTICE_BODY,
  STORAGE_LIMIT_NOTICE_TITLE,
} from '../src/lib/storageLockEnvironment';
import {
  BEST_RECORDS_KEY,
  bestSaveStateLabel,
  loadBestRecords,
  submitRun,
} from '../src/lib/bestRecords';
import {
  ACHIEVEMENTS_KEY,
  achievementSaveStateLabel,
  grantAchievement,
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

/** 저장소 가용성 프로브 키(기존 storage 헬퍼가 setItem→removeItem으로 남기지 않는 값)는 데이터 쓰기에서 제외한다. */
const STORAGE_PROBE_KEYS = new Set(['__clocktower_probe__', '__clocktower_ach_probe__']);
class CountingStorage implements Storage {
  data = new Map<string, string>();
  gets = 0;
  sets = 0;
  removes = 0;
  /** 프로브 키를 제외한 실제 데이터 쓰기(setItem) 횟수. */
  dataSets = 0;
  get length(): number { return this.data.size; }
  clear(): void { this.data.clear(); }
  getItem(key: string): string | null { this.gets += 1; return this.data.has(key) ? (this.data.get(key) as string) : null; }
  key(i: number): string | null { return Array.from(this.data.keys())[i] ?? null; }
  removeItem(key: string): void { this.removes += 1; this.data.delete(key); }
  setItem(key: string, value: string): void { this.sets += 1; if (!STORAGE_PROBE_KEYS.has(key)) this.dataSets += 1; this.data.set(key, value); }
  raw(key: string): string | null { return this.data.has(key) ? (this.data.get(key) as string) : null; }
}

function installStorage(storage: Storage): void {
  (globalThis as unknown as { localStorage: Storage }).localStorage = storage;
}
function setNavigator(value: unknown): void {
  Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
}
function throwOnNavigatorAccess(message = 'denied'): void {
  Object.defineProperty(globalThis, 'navigator', { configurable: true, get() { throw new Error(message); } });
}
function locksGetterThrows(): void {
  setNavigator({ get locks(): unknown { throw new Error('SecurityError: locks getter'); } });
}
function requestGetterThrows(): void {
  setNavigator({
    get locks(): unknown {
      return {
        get request(): unknown { throw new Error('SecurityError: request getter'); },
      };
    },
  });
}
function setLocks(locks: unknown): void {
  setNavigator({ locks });
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
async function settle(n = 6): Promise<void> { for (let i = 0; i < n; i += 1) await tick(); }

const RECORD_RUN = {
  bossId: 'void' as const,
  mode: 'normal' as const,
  difficulty: 'normal' as const,
  outcome: 'victory' as const,
  survivalMs: 43210,
  hpLeft: 2,
  cycle: 2,
  stage: 3,
  achievedAt: '2026-12-28T00:00:00.000Z',
};
const ACH_GRANT = {
  id: 'void.eventHorizon',
  bossId: 'void',
  difficulty: 'hard' as const,
  metric: { key: 'voidBandHoldMs', value: 3000, threshold: 2400 },
  run: { survivalMs: 50000, cycle: 1, stage: 4, outcome: 'victory' as const },
};
const ACH_GRANT_ROTOR = {
  id: 'gear.rotorPerfect',
  bossId: 'gearknight',
  difficulty: 'impossible' as const,
  metric: { key: 'rotorInsideMs', value: 4200, threshold: 4000 },
  run: { survivalMs: 40000, cycle: 1, stage: 4, outcome: 'victory' as const },
};
const ACH_GRANT_CHRONO = {
  id: 'chrono.hp1RampageClear',
  bossId: 'chrono',
  difficulty: 'impossible' as const,
  metric: { key: 'hpAtRampageEntry', value: 1, threshold: 1 },
  run: { survivalMs: 30000, cycle: 1, stage: 4, outcome: 'victory' as const },
};

async function main(): Promise<void> {
  // ── A~D. 환경 판별 예외 경계 (부작용 0·동기 분류) ─────────────────────────
  {
    setLocks(undefined);
    check('A1 navigator.locks 없음 → unsupported', lockEnvironment().kind === 'unsupported', lockEnvironment().kind);
    check('A2 navigator.locks 없음 → isLegacySyncAllowed=true(기존 동기 폴백 계약)', isLegacySyncAllowed() === true);
    const notice = storageLimitNotice();
    check('A3 navigator.locks 없음 → 미지원 한계 안내 반환(제목·본문·role 계약 값)',
      notice !== null && notice.title === STORAGE_LIMIT_NOTICE_TITLE && notice.body === STORAGE_LIMIT_NOTICE_BODY,
      notice);

    locksGetterThrows();
    let locksGetterResult: unknown = null;
    let locksGetterThrew = false;
    try { locksGetterResult = lockEnvironment(); } catch { locksGetterThrew = true; }
    check('B1 navigator.locks getter 예외 → 예외 전파 0·unclear',
      !locksGetterThrew && (locksGetterResult as { kind?: string } | null)?.kind === 'unclear', locksGetterResult);
    equal('B2 navigator.locks getter 예외 → isLegacySyncAllowed=false(무락 쓰기 허용 금지)', isLegacySyncAllowed(), false);
    equal('B3 navigator.locks getter 예외 → 미지원 안내 미표시(기존 fail-closed·보류 안내 유지)', storageLimitNotice(), null);

    requestGetterThrows();
    let requestGetterResult: unknown = null;
    let requestGetterThrew = false;
    try { requestGetterResult = lockEnvironment(); } catch { requestGetterThrew = true; }
    check('C1 navigator.locks.request getter 예외 → 예외 전파 0·unclear',
      !requestGetterThrew && (requestGetterResult as { kind?: string } | null)?.kind === 'unclear', requestGetterResult);
    equal('C2 navigator.locks.request getter 예외 → isLegacySyncAllowed=false', isLegacySyncAllowed(), false);
    let noticeThrew = false;
    let requestGetterNotice: unknown = 'unset';
    try { requestGetterNotice = storageLimitNotice(); } catch { noticeThrew = true; }
    check('C3 navigator.locks.request getter 예외 → 안내 판정 예외 0·null', !noticeThrew && requestGetterNotice === null, requestGetterNotice);

    throwOnNavigatorAccess();
    let navResult: unknown = null;
    let navThrew = false;
    try { navResult = lockEnvironment(); } catch { navThrew = true; }
    check('D1 navigator 자체 접근 예외 → 예외 전파 0·unclear(명확한 미지원으로 오판하지 않음)',
      !navThrew && (navResult as { kind?: string } | null)?.kind === 'unclear', navResult);
    equal('D2 navigator 자체 접근 예외 → isLegacySyncAllowed=false(무락 쓰기 허용 금지)', isLegacySyncAllowed(), false);
    let navNoticeThrew = false;
    let navNotice: unknown = 'unset';
    try { navNotice = storageLimitNotice(); } catch { navNoticeThrew = true; }
    check('D3 navigator 자체 접근 예외 → 안내 판정 예외 0·null', !navNoticeThrew && navNotice === null, navNotice);

    // E. Node navigator 부재 → 기존 정상 폴백 계약 유지
    setNavigator(undefined);
    equal('E1 navigator 부재 → unsupported', lockEnvironment().kind, 'unsupported');
    equal('E2 navigator 부재 → isLegacySyncAllowed=true', isLegacySyncAllowed(), true);
    check('E3 navigator 부재 → 미지원 안내 표시', storageLimitNotice() !== null);
    setNavigator(null);
    equal('E4 navigator null → unsupported(기존 계약)', lockEnvironment().kind, 'unsupported');

    // F. 정상 지원 환경 계약 유지(판별은 request 호출 0)
    let requestCalls = 0;
    const okLocks = {
      request(name: string, options: unknown, callback?: () => unknown): Promise<unknown> {
        requestCalls += 1;
        const cb = (typeof options === 'function' ? options : callback) as () => unknown;
        return Promise.resolve().then(() => cb());
      },
    };
    setNavigator({ locks: okLocks });
    const okEnv = lockEnvironment();
    check('F1 정상 지원 → available·같은 locks 객체·isLegacySyncAllowed=false·안내 null',
      okEnv.kind === 'available' && okEnv.locks === (okLocks as unknown as LockManager) && isLegacySyncAllowed() === false && storageLimitNotice() === null,
      okEnv.kind);
    check('F2 판별은 locks.request 를 호출하지 않는다(락 요청 0)', requestCalls === 0, requestCalls);
    setLocks({});
    equal('F3 locks.request 가 함수가 아니면 → unclear(기존 계약)', lockEnvironment().kind, 'unclear');
  }

  // ── G. 레거시 정상 폴백 계약(기존 저장 동작 유지) ─────────────────────────
  {
    const legacyStorage = new CountingStorage();
    installStorage(legacyStorage);
    setNavigator(undefined);
    const before = loadBestRecords();
    check('G1 navigator 부재(레거시): 첫 조회 notice null·기록 0', before.notice === null && before.records.length === 0, before.notice);
    const subm = submitRun(RECORD_RUN);
    await settle(3);
    check('G2 navigator 부재(레거시): 동기 저장 즉시 반영(기존 계약 유지)',
      subm.isNewBest && legacyStorage.raw(BEST_RECORDS_KEY) !== null
      && loadBestRecords().records.some((r) => r.key === 'void:normal:normal:survival' && r.survivalMs === 43210),
      legacyStorage.raw(BEST_RECORDS_KEY));
    equal('G3 navigator 부재(레거시): 저장 상태 라벨 null', bestSaveStateLabel(loadBestRecords()), null);
    check('G4 navigator 부재(레거시): 미지원 안내 공존(저장 값 불변)', storageLimitNotice() !== null && legacyStorage.length === 1, Array.from(legacyStorage.data.keys()));
  }

  // ── H. reason별 fail-closed — 무락 쓰기 0 (거부·동기 예외·getter 예외·navigator 예외) ─
  {
    // H1: locks.request 가 동기 예외를 던지는 거부 환경 → 무락 쓰기 0
    {
      const storage = new CountingStorage();
      installStorage(storage);
      setNavigator({ locks: { request(): never { throw new Error('NotAllowedError'); } } });
      const res = submitRun(RECORD_RUN);
      await settle(4);
      check('H1 락 요청 동기 예외(거부): 무락 쓰기 0·보류 유지·미지원 안내 미표시',
        storage.dataSets === 0 && storage.raw(BEST_RECORDS_KEY) === null
        && res.file.pendingSave === true && res.file.pendingReason === 'lock'
        && bestSaveStateLabel(res.file) === '저장 대기 중' && storageLimitNotice() === null,
        { dataSets: storage.dataSets, pendingReason: res.file.pendingReason, label: bestSaveStateLabel(res.file) });
    }
    // H2: locks.request 가 거부된 Promise 를 돌려주는 환경 → 무락 쓰기 0
    {
      const storage = new CountingStorage();
      installStorage(storage);
      setNavigator({ locks: { request(): Promise<never> { return Promise.reject(new Error('NotAllowedError')); } } });
      const res = submitRun(RECORD_RUN);
      await settle(6);
      check('H2 락 요청 거부(Promise reject): 무락 쓰기 0·보류 유지·미지원 안내 미표시',
        storage.dataSets === 0 && storage.raw(BEST_RECORDS_KEY) === null
        && res.file.pendingSave === true && res.file.pendingReason === 'lock'
        && storageLimitNotice() === null,
        { dataSets: storage.dataSets, pendingReason: res.file.pendingReason });
    }
    // H3~H4: navigator.locks.request getter 예외 → 기록·업적 모두 무락 쓰기 0
    {
      const recStorage = new CountingStorage();
      installStorage(recStorage);
      requestGetterThrows();
      let threw = false;
      let recRes: ReturnType<typeof submitRun> | null = null;
      try {
        recRes = submitRun(RECORD_RUN);
        await settle(4);
      } catch { threw = true; }
      check('H3 request getter 예외(기록): 예외 전파 0·무락 쓰기 0·보류 유지',
        !threw && recStorage.dataSets === 0 && recStorage.raw(BEST_RECORDS_KEY) === null
        && recRes !== null && recRes.file.pendingSave === true && recRes.file.pendingReason === 'lock'
        && bestSaveStateLabel(recRes.file) === '저장 대기 중',
        { threw, dataSets: recStorage.dataSets, pending: recRes?.file.pendingReason });

      const achStorage = new CountingStorage();
      installStorage(achStorage);
      requestGetterThrows();
      let achThrew = false;
      let achRes: ReturnType<typeof grantAchievement> | null = null;
      try {
        achRes = grantAchievement(ACH_GRANT);
        await settle(4);
      } catch { achThrew = true; }
      check('H4 request getter 예외(업적): 예외 전파 0·무락 쓰기 0·보류 유지',
        !achThrew && achStorage.dataSets === 0 && achStorage.raw(ACHIEVEMENTS_KEY) === null
        && achRes !== null && achRes.granted === true && achRes.saveState === 'pending'
        && achievementSaveStateLabel(achRes) === '업적 저장 대기 중',
        { threw: achThrew, dataSets: achStorage.dataSets, state: achRes?.saveState });
    }
    // H5~H6: navigator 자체 접근 예외 → 기록·업적 모두 무락 쓰기 0(unsupported 오판 금지)
    {
      const recStorage = new CountingStorage();
      installStorage(recStorage);
      throwOnNavigatorAccess();
      let threw = false;
      let recRes: ReturnType<typeof submitRun> | null = null;
      try {
        recRes = submitRun(RECORD_RUN);
        await settle(4);
      } catch { threw = true; }
      check('H5 navigator 접근 예외(기록): 예외 전파 0·무락 쓰기 0·보류 유지(동기 폴백 오판 0)',
        !threw && recStorage.dataSets === 0 && recStorage.raw(BEST_RECORDS_KEY) === null
        && recRes !== null && recRes.file.pendingSave === true && recRes.file.pendingReason === 'lock'
        && bestSaveStateLabel(recRes.file) === '저장 대기 중' && storageLimitNotice() === null,
        { threw, dataSets: recStorage.dataSets, raw: recStorage.raw(BEST_RECORDS_KEY) });

      const achStorage = new CountingStorage();
      installStorage(achStorage);
      throwOnNavigatorAccess();
      let achThrew = false;
      let achRes: ReturnType<typeof grantAchievement> | null = null;
      try {
        achRes = grantAchievement(ACH_GRANT_ROTOR);
        await settle(4);
      } catch { achThrew = true; }
      check('H6 navigator 접근 예외(업적): 예외 전파 0·무락 쓰기 0·보류 유지(동기 폴백 오판 0)',
        !achThrew && achStorage.dataSets === 0 && achStorage.raw(ACHIEVEMENTS_KEY) === null
        && achRes !== null && achRes.granted === true && achRes.saveState === 'pending'
        && achievementSaveStateLabel(achRes) === '업적 저장 대기 중' && storageLimitNotice() === null,
        { threw: achThrew, dataSets: achStorage.dataSets, raw: achStorage.raw(ACHIEVEMENTS_KEY), state: achRes?.saveState, granted: achRes?.granted, label: achRes ? achievementSaveStateLabel(achRes) : null, notice: storageLimitNotice() });
    }
    // H7~H8: navigator.locks getter 예외 → 기록·업적 모두 무락 쓰기 0
    {
      const recStorage = new CountingStorage();
      installStorage(recStorage);
      locksGetterThrows();
      let threw = false;
      let recRes: ReturnType<typeof submitRun> | null = null;
      try {
        recRes = submitRun(RECORD_RUN);
        await settle(4);
      } catch { threw = true; }
      check('H7 locks getter 예외(기록): 예외 전파 0·무락 쓰기 0·보류 유지',
        !threw && recStorage.dataSets === 0 && recStorage.raw(BEST_RECORDS_KEY) === null
        && recRes !== null && recRes.file.pendingSave === true && recRes.file.pendingReason === 'lock',
        { threw, dataSets: recStorage.dataSets });

      const achStorage = new CountingStorage();
      installStorage(achStorage);
      locksGetterThrows();
      let achThrew = false;
      let achRes: ReturnType<typeof grantAchievement> | null = null;
      try {
        achRes = grantAchievement(ACH_GRANT_CHRONO);
        await settle(4);
      } catch { achThrew = true; }
      check('H8 locks getter 예외(업적): 예외 전파 0·무락 쓰기 0·보류 유지',
        !achThrew && achStorage.dataSets === 0 && achStorage.raw(ACHIEVEMENTS_KEY) === null
        && achRes !== null && achRes.granted === true && achRes.saveState === 'pending',
        { threw: achThrew, dataSets: achStorage.dataSets, state: achRes?.saveState, granted: achRes?.granted, label: achRes ? achievementSaveStateLabel(achRes) : null, notice: storageLimitNotice() });
    }
  }

  // ── I. 안내 컴포넌트 UI 렌더(react-dom/server) — 흰 화면·렌더 오류 0 ─────────
  {
    const render = (): { ok: boolean; html: string } => {
      try {
        const html = renderToStaticMarkup(createElement(StorageLimitNotice, { className: 'mt-2' }));
        return { ok: true, html };
      } catch (error) {
        return { ok: false, html: String(error) };
      }
    };
    setNavigator({ locks: { request() { return Promise.resolve(); } } });
    const avail = render();
    check('I1 정상 지원 렌더: 렌더 오류 0·빈 출력(불필요 안내 0)', avail.ok && avail.html === '', avail.html.slice(0, 120));

    setLocks(undefined);
    const unsupported = render();
    check('I2 미지원 렌더: 렌더 오류 0·제목·본문·role="note"·전달 클래스 유지',
      unsupported.ok && unsupported.html.includes('role="note"')
      && unsupported.html.includes(STORAGE_LIMIT_NOTICE_TITLE) && unsupported.html.includes(STORAGE_LIMIT_NOTICE_BODY)
      && unsupported.html.includes('mt-2'),
      unsupported.html.slice(0, 200));

    locksGetterThrows();
    const lg = render();
    check('I3 locks getter 예외 렌더: 렌더 오류 0·빈 출력(기존 보류 안내만)', lg.ok && lg.html === '', lg.html.slice(0, 120));

    requestGetterThrows();
    const rg = render();
    check('I4 request getter 예외 렌더: 렌더 오류 0·빈 출력(예외 전파·흰 화면 0)', rg.ok && rg.html === '', rg.html.slice(0, 120));

    throwOnNavigatorAccess();
    const ng = render();
    check('I5 navigator 접근 예외 렌더: 렌더 오류 0·빈 출력(예외 전파·흰 화면 0)', ng.ok && ng.html === '', ng.html.slice(0, 120));
  }

  // ── J. 구조 회귀 ────────────────────────────────────────────────────────
  {
    const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
    const envSrc = read('src/lib/storageLockEnvironment.ts');
    const recordsSrc = read('src/lib/bestRecords.ts');
    const achSrc = read('src/lib/achievements.ts');
    check('J1 공용 판별 모듈은 저장소·DB·이벤트·타이머·실제 락 요청 API를 쓰지 않는다',
      !/\.request\s*\(/.test(envSrc) && !/localStorage|sessionStorage|indexedDB|BroadcastChannel|addEventListener|setTimeout|setInterval/.test(envSrc));
    check('J2 공용 판별 모듈은 navigator 접근과 locks·request getter 접근을 try/catch로 보호한다',
      (envSrc.match(/try\s*\{/g) ?? []).length >= 3,
      (envSrc.match(/try\s*\{/g) ?? []).length);
    for (const [name, src] of [['bestRecords.ts', recordsSrc], ['achievements.ts', achSrc]] as const) {
      check(`J3 ${name}: 공용 판별 함수를 import 하고 중복 판별 정의 0`,
        /from '\.\/storageLockEnvironment'/.test(src)
        && !/function lockEnvironment\s*\(/.test(src) && !/function isLegacySyncAllowed\s*\(/.test(src) && !/type LockEnvironment\s*=/.test(src));
    }
  }
}

try {
  await main();
} catch (error) {
  failures.push(`예외: ${String((error as Error)?.stack ?? error).slice(0, 400)}`);
}

setNavigator({ locks: undefined });
if (failures.length > 0) {
  console.error(`✗ storageLockBoundaryCmd029 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const failure of failures.slice(0, 30)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ storageLockBoundaryCmd029 테스트 ${passed}건 모두 통과`);
