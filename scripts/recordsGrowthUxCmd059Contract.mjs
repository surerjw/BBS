/**
 * CMD-20261225-059 P1·P2 — 비교 계약(comparison-contract.json) · 스냅숏 계약(snapshot-qa.json) 원자료 생성.
 *  - 순수 함수 recordsGrowth.compareGrowth / formatGrowthDelta 를 실제 모듈로 실행한 결과를 그대로 기록한다(수기 표 아님).
 *  - submitRun·outcomeFromSubmit·reconcileBestOutcome 은 케이스마다 새 모듈 인스턴스 + 메모리 저장소로 실행한다.
 * 실행: PATH=/workspace/tools/node20/bin:$PATH node scripts/recordsGrowthUxCmd059Contract.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT_DIR = join('docs', 'data', 'records-growth-ux-cmd059');
mkdirSync(OUT_DIR, { recursive: true });
for (const [entry, out] of [['src/lib/bestRecords.ts', '.tmp-test/g059Best.mjs'], ['src/lib/recordsGrowth.ts', '.tmp-test/g059Growth.mjs'], ['src/game/modes.ts', '.tmp-test/g059Modes.mjs']]) {
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [entry, '--bundle', '--platform=node', '--format=esm', '--outfile=' + out, '--log-level=error'], { cwd: process.cwd(), stdio: 'pipe' });
}
const bestUrl = pathToFileURL(join(process.cwd(), '.tmp-test/g059Best.mjs')).href;
const growthUrl = pathToFileURL(join(process.cwd(), '.tmp-test/g059Growth.mjs')).href;
const modesUrl = pathToFileURL(join(process.cwd(), '.tmp-test/g059Modes.mjs')).href;
const growth = await import(growthUrl);
const modes = await import(modesUrl);
const T0 = '2026-12-29T00:00:00.000Z';
const KEY = 'chrono:endless:impossible:survival';

class MemoryStorage {
  data = new Map();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(k) { return this.data.has(k) ? this.data.get(k) : null; }
  key(i) { return Array.from(this.data.keys())[i] ?? null; }
  removeItem(k) { this.data.delete(k); }
  setItem(k, v) { this.data.set(k, v); }
  rawSet(k, v) { this.data.set(k, v); }
}
const installStorage = (storage) => Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
const setLocksNone = () => Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true, writable: true });

function entry(o) {
  return {
    key: o.metric === 'clearTime' ? 'chrono:endless:impossible:clearTime' : KEY, bossId: 'chrono', mode: 'endless', difficulty: 'impossible',
    metric: o.metric ?? 'survival', survivalMs: o.ms, survivalSeconds: Math.floor(o.ms / 1000),
    cycle: o.cycle ?? 1, stage: o.stage ?? 1, reachVersion: o.reachVersion ?? 2, hpLeft: o.hpLeft ?? 0, outcome: 'defeat',
    achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: false, syncId: o.syncId ?? `seed-${o.ms}`, syncedAt: null,
  };
}

// ── 1. comparison-contract.json ─────────────────────────────────────────────
const base = { previousReadable: true, readOnly: false };
const contractCases = [
  { id: 'first', desc: '정상 조회 + 이전 기록 없음 + 갱신', input: { previousBest: null, thisRun: entry({ ms: 102000 }), isNewBest: true, best: entry({ ms: 102000 }) } },
  { id: 'improved-survival', desc: '생존 시간 향상 2:41 → 3:12, 도달 4사이클 3단계 → 5사이클 3단계', input: { previousBest: entry({ ms: 161000, cycle: 4, stage: 3 }), thisRun: entry({ ms: 192000, cycle: 5, stage: 3 }), isNewBest: true, best: entry({ ms: 192000, cycle: 5, stage: 3 }) } },
  { id: 'tie', desc: '완전 동률(같은 ms·cycle·stage)', input: { previousBest: entry({ ms: 192000, cycle: 5, stage: 3 }), thisRun: entry({ ms: 192000, cycle: 5, stage: 3 }), isNewBest: false, best: entry({ ms: 192000, cycle: 5, stage: 3 }) } },
  { id: 'subsecond-400', desc: '1초 미만 향상 400ms(초 표시 동일 3:12)', input: { previousBest: entry({ ms: 192000, cycle: 5, stage: 3 }), thisRun: entry({ ms: 192400, cycle: 5, stage: 3 }), isNewBest: true, best: entry({ ms: 192400, cycle: 5, stage: 3 }) } },
  { id: 'subsecond-40', desc: '1초 미만 향상 40ms — +0.1초 미만', input: { previousBest: entry({ ms: 192000, cycle: 5, stage: 3 }), thisRun: entry({ ms: 192040, cycle: 5, stage: 3 }), isNewBest: true, best: entry({ ms: 192040, cycle: 5, stage: 3 }) } },
  { id: 'same-time-reach-up', desc: '같은 생존 시간 + 도달 상승(4사이클 3단계 → 5사이클 3단계)', input: { previousBest: entry({ ms: 192000, cycle: 4, stage: 3 }), thisRun: entry({ ms: 192000, cycle: 5, stage: 3 }), isNewBest: true, best: entry({ ms: 192000, cycle: 5, stage: 3 }) } },
  { id: 'same-time-reach-down', desc: '같은 생존 시간 + 도달 하락 → 미달(상승 표현 금지)', input: { previousBest: entry({ ms: 192000, cycle: 4, stage: 3 }), thisRun: entry({ ms: 192000, cycle: 3, stage: 4 }), isNewBest: false, best: entry({ ms: 192000, cycle: 4, stage: 3 }) } },
  { id: 'missed', desc: '기존 최고 미달(2:41 vs 최고 3:12)', input: { previousBest: entry({ ms: 192000, cycle: 5, stage: 3 }), thisRun: entry({ ms: 161000, cycle: 4, stage: 3 }), isNewBest: false, best: entry({ ms: 192000, cycle: 5, stage: 3 }) } },
  { id: 'chrono-v1-to-v2', desc: '크로노 구(v1) 최고 → 신(v2) 갱신: 도달 비교 금지', input: { previousBest: entry({ ms: 155000, cycle: 3, stage: 4, reachVersion: 1 }), thisRun: entry({ ms: 192000, cycle: 4, stage: 1, reachVersion: 2 }), isNewBest: true, best: entry({ ms: 192000, cycle: 4, stage: 1, reachVersion: 2 }) } },
  { id: 'chrono-v2-to-v1', desc: '크로노 신(v2) 최고 → 구(v1): 도달 비교 금지', input: { previousBest: entry({ ms: 192000, cycle: 4, stage: 1, reachVersion: 2 }), thisRun: entry({ ms: 200000, cycle: 5, stage: 3, reachVersion: 1 }), isNewBest: true, best: entry({ ms: 200000, cycle: 5, stage: 3, reachVersion: 1 }) } },
  { id: 'cleartime-faster', desc: 'clearTime(미래 호환): 짧을수록 우수 — 3:12 → 2:41', input: { previousBest: entry({ ms: 192000, hpLeft: 2, metric: 'clearTime' }), thisRun: entry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }), isNewBest: true, best: entry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }) } },
  { id: 'cleartime-slower', desc: 'clearTime: 길어지면 미달', input: { previousBest: entry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }), thisRun: entry({ ms: 192000, hpLeft: 5, metric: 'clearTime' }), isNewBest: false, best: entry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }) } },
  { id: 'cleartime-hp-tiebreak', desc: 'clearTime: 같은 시간 + hpLeft 높음 → 갱신', input: { previousBest: entry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }), thisRun: entry({ ms: 161000, hpLeft: 4, metric: 'clearTime' }), isNewBest: true, best: entry({ ms: 161000, hpLeft: 4, metric: 'clearTime' }) } },
  { id: 'cleartime-tie', desc: 'clearTime: 같은 시간 + 같은 hpLeft → 동률', input: { previousBest: entry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }), thisRun: entry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }), isNewBest: false, best: entry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }) } },
  { id: 'readonly', desc: '읽기 전용 → 비교 불가', input: { ...base, readOnly: true, previousBest: entry({ ms: 161000 }), thisRun: entry({ ms: 192000 }), isNewBest: false, best: entry({ ms: 161000 }) } },
  { id: 'unreadable-not-first', desc: '조회 불가(previousReadable=false) → 최초 기록으로 분류하지 않음', input: { previousReadable: false, readOnly: false, previousBest: null, thisRun: entry({ ms: 192000 }), isNewBest: true, best: entry({ ms: 192000 }) } },
  { id: 'withdrawn-other-tab-higher', desc: '다른 탭 더 높은 기록 → 성장 주장 철회·최신 최고 기준 미달', input: { ...base, previousBest: entry({ ms: 161000, cycle: 4, stage: 3 }), thisRun: entry({ ms: 192000, cycle: 5, stage: 3 }), isNewBest: false, best: entry({ ms: 200000, cycle: 6, stage: 1, syncId: 'other-tab' }) } },
  { id: 'withdrawn-other-tab-tie', desc: '다른 탭 동률 기록 → 동률(갱신 아님)', input: { ...base, previousBest: entry({ ms: 161000, cycle: 4, stage: 3 }), thisRun: entry({ ms: 192000, cycle: 5, stage: 3 }), isNewBest: false, best: entry({ ms: 192000, cycle: 5, stage: 3, syncId: 'other-tab-tie' }) } },
];
const contractRows = contractCases.map((c) => {
  const g = growth.compareGrowth({ ...base, ...c.input });
  const row = { id: c.id, desc: c.desc, kind: g.kind };
  if (g.kind === 'improved') {
    Object.assign(row, {
      elapsedDeltaMs: g.elapsedDeltaMs, deltaLabel: g.elapsedDeltaMs === 0 ? null : growth.formatGrowthDelta(g.elapsedDeltaMs),
      deltaDisplay: g.elapsedDeltaMs === 0 ? '이전 최고 {A} → 이번 {B} (생존 시간 동일)' : '이전 최고 {A} → 이번 {B} (' + growth.formatGrowthDelta(g.elapsedDeltaMs) + ')',
      timeImproved: g.timeImproved,
      reachComparable: g.reachComparable, reachImproved: g.reachImproved, hpLeftImproved: g.hpLeftImproved,
      previousLabel: `${modes.formatDuration(g.previousBest.survivalMs)} · ${modes.formatReach('chrono', g.previousBest.cycle, g.previousBest.stage, g.previousBest.reachVersion)}`,
      thisLabel: `${modes.formatDuration(g.thisRun.survivalMs)} · ${modes.formatReach('chrono', g.thisRun.cycle, g.thisRun.stage, g.thisRun.reachVersion)}`,
    });
  } else if (g.kind === 'missed') {
    Object.assign(row, { elapsedDeltaMs: g.elapsedDeltaMs, deltaLabel: g.elapsedDeltaMs === 0 ? null : growth.formatGrowthDelta(g.elapsedDeltaMs), deltaDisplay: g.elapsedDeltaMs === 0 ? '생존 시간은 최고와 같습니다 · 최고 도달 {bestReach}' : '기존 최고 대비 ' + growth.formatGrowthDelta(g.elapsedDeltaMs), reachComparable: g.reachComparable, bestMs: g.best.survivalMs, thisMs: g.thisRun.survivalMs });
  } else if (g.kind === 'tie') {
    Object.assign(row, { bestMs: g.best.survivalMs, thisMs: g.thisRun.survivalMs });
  } else if (g.kind === 'first') {
    Object.assign(row, { thisMs: g.thisRun.survivalMs });
  }
  return row;
});
const deltaSamples = [1, 40, 100, 400, 999, 1000, 31000, 60000, 65000, -400, -31000, -67000].map((ms) => ({ ms, label: growth.formatGrowthDelta(ms) }));
const contract = {
  cmd: 'CMD-20261225-059', at: new Date().toISOString(),
  source: 'src/lib/recordsGrowth.ts (compareGrowth·formatGrowthDelta) · src/lib/bestRecords.ts (isBetter 단일 출처) · src/game/modes.ts (formatDuration·formatReach)',
  labels: {
    first: growth.GROWTH_FIRST_LABEL, firstDetail: growth.GROWTH_FIRST_DETAIL, newBest: growth.GROWTH_NEW_BEST_LABEL, tie: growth.GROWTH_TIE_LABEL,
    readOnlyNotice: '기록 읽기 전용 — 새 기록을 저장하지 않습니다', bestPrefix: '최고 기록 ',
    deltaPrefixImproved: '이전 최고 {A} → 이번 {B} ({Δ})', deltaPrefixMissed: '기존 최고 대비 {Δ}',
    reachImproved: '도달 {prevReach} → {thisReach}', reachSame: '도달 동일 · {thisReach}', reachNoCompare: '도달 비교 없음 — 이전 최고 {prevReach} · 이번 {thisReach}',
    sameTime: '이전 최고 {A} → 이번 {B} (생존 시간 동일)',
  },
  rules: [
    '판정 단일 출처: isBetter() — 동률 = metric 동일 && !isBetter(a,b) && !isBetter(b,a)',
    '실제 ms 비교 — 초 단위 표시가 같아도 값이 다르면 동률 아님',
    '1초 미만 향상: 100ms 이상 0.1초 단위 · 100ms 미만 "+0.1초 미만" (+0초 금지)',
    'reachVersion(v1 구 기준 / v2)이 다르면 도달 증가량·화살표 없음(reachComparable=false), 각 기록 표기 보존',
    'clearTime: survivalMs 짧을수록 우수 · 같으면 hpLeft 큰 쪽(미래 호환, 실제 생성 경로 0)',
    '읽기 전용·조회 불가(previousReadable=false)·thisRun=null → unavailable(최초 기록으로 오인 금지)',
    'reconcile 로 isNewBest=false 가 되면 스냅숏 성장 주장 철회 — 최신 best 기준 동률/미달로 재분류',
  ],
  cases: contractRows,
  deltaSamples,
};
writeFileSync(join(OUT_DIR, 'comparison-contract.json'), JSON.stringify(contract, null, 2));

// ── 2. snapshot-qa.json — submitRun/outcome/reconcile 스냅숏 계약 실행 결과 ──────
setLocksNone();
const freshBest = async (tag) => import(`${bestUrl}?snap=${tag}`);
const snapshot = { cmd: 'CMD-20261225-059', at: new Date().toISOString(), engine: 'src/lib/bestRecords.ts (노드 스크립트 실행 · 맵미지원 동기 저장 경로)', scenarios: {} };
const brief = (r) => ({
  isNewBest: r.isNewBest,
  previousBestMs: r.previousBest ? r.previousBest.survivalMs : null,
  thisRunMs: r.thisRun ? r.thisRun.survivalMs : null,
  storedMs: r.file.records.find((x) => x.key === r.best?.key)?.survivalMs ?? null,
});
let seq = 0;
const next = async () => { seq += 1; const s = new MemoryStorage(); installStorage(s); return { mod: await freshBest(seq), storage: s }; };

{
  const { mod } = await next();
  const steps = [];
  const run = (label, args) => {
    const r = mod.submitRun(args);
    const o = mod.outcomeFromSubmit(r, KEY);
    const g = growth.compareGrowth(o);
    steps.push({ label, submit: brief(r), outcome: { isNewBest: o.isNewBest, previousBestMs: o.previousBest?.survivalMs ?? null, thisRunMs: o.thisRun?.survivalMs ?? null, previousReadable: o.previousReadable, readOnly: o.readOnly, submittedSyncIdPresent: o.submittedSyncId !== null }, comparison: { kind: g.kind, elapsedDeltaMs: g.elapsedDeltaMs ?? null, deltaLabel: (g.kind === 'improved' || g.kind === 'missed') && g.elapsedDeltaMs !== 0 ? growth.formatGrowthDelta(g.elapsedDeltaMs) : null, reachImproved: g.reachImproved ?? null, timeImproved: g.timeImproved ?? null } });
    return { r, o, g };
  };
  run('1 최초 102000', { bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 102000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
  run('2 갱신 133000', { bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
  run('3 동률 133000', { bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
  run('4 미달 120000', { bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 120000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
  run('5 같은 시간+도달 상승 133000 2사이클 1단계', { bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133000, hpLeft: 0, cycle: 2, stage: 1, reachVersion: 2 });
  run('6 1ms 향상 133001', { bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133001, hpLeft: 0, cycle: 2, stage: 1, reachVersion: 2 });
  const bad = run('7 유효하지 않은 제출(glitch)', { bossId: 'glitch', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 999999, hpLeft: 0, cycle: 1, stage: 1 });
  snapshot.scenarios.sequence = { steps, invalidOutcome: { previousReadable: bad.o.previousReadable, kind: bad.g.kind } };
}
{
  const { mod } = await next();
  const r1 = mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 102000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
  const o1 = mod.outcomeFromSubmit(r1, KEY);
  const otherHigher = { schemaVersion: 1, updatedAt: T0, records: [entry({ ms: 200000, cycle: 6, stage: 1, syncId: 'other-tab-higher' })], readOnly: false, storage: 'local', pendingSave: false, pendingReason: null, notice: null, readStatus: 'ok' };
  const recWithdraw = mod.reconcileBestOutcome(o1, otherHigher);
  const gW = growth.compareGrowth(recWithdraw);
  const otherTie = { ...otherHigher, records: [entry({ ms: 102000, cycle: 1, stage: 1, syncId: 'other-tab-tie' })] };
  const recTie = mod.reconcileBestOutcome(o1, otherTie);
  const gT = growth.compareGrowth(recTie);
  const recReadOnly = mod.reconcileBestOutcome(o1, { ...otherHigher, records: o1.best ? [o1.best] : [], readOnly: true });
  const gRO = growth.compareGrowth(recReadOnly);
  snapshot.scenarios.reconcile = {
    submitted: brief(r1),
    otherTabHigher: { isNewBest: recWithdraw.isNewBest, bestMs: recWithdraw.best?.survivalMs, previousBestSnapshotMs: recWithdraw.previousBest?.survivalMs, thisRunMs: recWithdraw.thisRun?.survivalMs, comparison: gW.kind, elapsedDeltaMs: gW.elapsedDeltaMs },
    otherTabTie: { isNewBest: recTie.isNewBest, bestMs: recTie.best?.survivalMs, bestSyncId: recTie.best?.syncId, comparison: gT.kind },
    normalToReadOnly: { readOnly: recReadOnly.readOnly, isNewBest: recReadOnly.isNewBest, comparison: gRO.kind, note: '읽기 전용 전이 시 비교 unavailable — UI 는 확정 갱신 표시 금지(ResultGrowth readOnly 가드)' },
  };
}
{
  const { mod, storage } = await next();
  storage.rawSet('clocktower.records.best.v1', JSON.stringify({ schemaVersion: 2, updatedAt: T0, records: [entry({ ms: 184000, cycle: 5, stage: 3 })] }));
  const r = mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 200000, hpLeft: 0, cycle: 6, stage: 1, reachVersion: 2 });
  const o = mod.outcomeFromSubmit(r, KEY);
  const g = growth.compareGrowth(o);
  snapshot.scenarios.readOnlyUpperSchema = { submit: brief(r), readOnly: o.readOnly, previousReadable: o.previousReadable, comparison: g.kind, emptyMessage: mod.bestEmptyRecordMessage(r.file), storedSchema: JSON.parse(storage.getItem('clocktower.records.best.v1')).schemaVersion, storedMs: JSON.parse(storage.getItem('clocktower.records.best.v1')).records[0].survivalMs };
}
{
  const { mod, storage } = await next();
  storage.rawSet('clocktower.records.best.v1', '{broken json');
  const r = mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 100000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
  const o = mod.outcomeFromSubmit(r, KEY);
  const g = growth.compareGrowth(o);
  snapshot.scenarios.corruptRaw = { submit: brief(r), previousReadable: o.previousReadable, comparison: g.kind, backupPreserved: storage.getItem('clocktower.records.best.v1.backup') === '{broken json' };
}
{
  const { mod } = await next();
  const r = mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 100000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
  const o = mod.outcomeFromSubmit(r, KEY);
  const g = growth.compareGrowth(o);
  snapshot.scenarios.storageUnavailable = { submit: brief(r), storage: o.storage, previousReadable: o.previousReadable, comparison: g.kind, saveLabel: mod.bestSaveStateLabel(o) };
}
{
  const { mod, storage } = await next();
  storage.rawSet('clocktower.records.best.v1', JSON.stringify({ schemaVersion: 1, updatedAt: T0, records: [entry({ ms: 155000, cycle: 3, stage: 4, reachVersion: 1, syncId: 'legacy-v1' })] }));
  const r = mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 192000, hpLeft: 0, cycle: 4, stage: 1, reachVersion: 2 });
  const o = mod.outcomeFromSubmit(r, KEY);
  const g = growth.compareGrowth(o);
  const stored = JSON.parse(storage.getItem('clocktower.records.best.v1'));
  snapshot.scenarios.chronoV1ToV2 = { submit: brief(r), previousReachVersion: o.previousBest?.reachVersion, thisReachVersion: o.thisRun?.reachVersion, comparison: g.kind, elapsedDeltaMs: g.elapsedDeltaMs, reachComparable: g.reachComparable, reachImproved: g.reachImproved, storedReachVersion: stored.records[0].reachVersion, storedTopLevelKeys: Object.keys(stored).sort() };
}
writeFileSync(join(OUT_DIR, 'snapshot-qa.json'), JSON.stringify(snapshot, null, 2));
console.log(JSON.stringify({ contractCases: contractRows.length, kinds: contractRows.reduce((m, r) => { m[r.kind] = (m[r.kind] ?? 0) + 1; return m; }, {}), snapshotScenarios: Object.keys(snapshot.scenarios) }, null, 2));
