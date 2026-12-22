import type { BossId, Difficulty } from '../game/types';
import type { RunMode } from '../game/modes';

/**
 * 최고 기록 저장소 (S3, G1-01 설계 4장).
 *
 * 1차는 localStorage만 쓴다. 로그인(N3) 이후 서버로 그대로 올릴 수 있도록
 * `synced` / `syncId` / `schemaVersion`을 지금부터 넣어 둔다.
 * `clock_tower_records`(전투 기록, Supabase)와는 완전히 분리된 저장소다.
 */

export const BEST_RECORDS_KEY = 'clocktower.records.best.v1';
export const BEST_RECORDS_BACKUP_KEY = 'clocktower.records.best.v1.backup';
export const BEST_SCHEMA_VERSION = 1;
/** 4보스 × 3모드 × 4난이도 상한(여유 포함) */
const MAX_RECORDS = 48;

export type BestMetric = 'survival' | 'clearTime';
export type BestRecordMode = 'normal' | 'impossible' | 'endless';

export interface BestEntry {
  key: string;
  bossId: BossId;
  mode: BestRecordMode;
  difficulty: Difficulty;
  metric: BestMetric;
  survivalMs: number;
  survivalSeconds: number;
  cycle: number;
  stage: 1 | 2 | 3 | 4;
  /** 도달 표기 규칙. 1(또는 없음) = 크로노 구 `반복 N` 기준, 2 = 사이클/단계 기준 */
  reachVersion: 1 | 2;
  hpLeft: number;
  outcome: 'victory' | 'defeat';
  achievedAt: string;
  updatedAt: string;
  schemaVersion: number;
  synced: boolean;
  syncId: string;
  syncedAt: string | null;
}

export interface BestRecordsFile {
  schemaVersion: number;
  updatedAt: string;
  records: BestEntry[];
  /** 상위 schemaVersion을 만나면 쓰지 않고 읽기 전용으로 둔다. */
  readOnly: boolean;
  storage: 'local' | 'memory';
  /** 화면에 한 줄로 보여 줄 안내(손상 복구 등). 없으면 null */
  notice: string | null;
}

export interface RunResult {
  bossId: BossId;
  mode: RunMode;
  difficulty: Difficulty;
  outcome: 'victory' | 'defeat';
  /** 게임 시간(프레임 누적) 기준, 정수 ms */
  survivalMs: number;
  hpLeft: number;
  cycle: number;
  stage: 1 | 2 | 3 | 4;
  /** 크로노 무한모드 사이클 구조(CMD-008)로 저장된 기록은 2. 없으면 1 */
  reachVersion?: 1 | 2;
  achievedAt?: string;
}

export interface SubmitResult {
  file: BestRecordsFile;
  best: BestEntry | null;
  isNewBest: boolean;
}

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const MODES: BestRecordMode[] = ['normal', 'impossible', 'endless'];

/** 이 버전이 기록을 저장·복원할 수 있는 보스인지(모르는 id는 저장하지 않고 복원 시 제외). */
function isKnownBossId(value: unknown): value is BossId {
  return value === 'chrono' || value === 'gearknight' || value === 'void' || value === 'mirror';
}

let memoryFile: BestRecordsFile | null = null;
let warned = false;

function warnOnce(message: string): void {
  if (warned) return;
  warned = true;
  // 저장 실패를 조용히 넘기지 않는다(개발 콘솔 1회 경고).
  console.warn(`[bestRecords] ${message}`);
}

function emptyFile(storage: 'local' | 'memory' = 'local', notice: string | null = null): BestRecordsFile {
  return {
    schemaVersion: BEST_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    records: [],
    readOnly: false,
    storage,
    notice,
  };
}

function getStorage(): Storage | null {
  try {
    const scoped = globalThis as unknown as { localStorage?: Storage };
    const storage = scoped.localStorage;
    if (!storage) return null;
    // 사생활 모드 등에서 접근 자체가 던지는 경우를 여기서 잡는다.
    const probe = '__clocktower_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export function bestKey(bossId: BossId, mode: BestRecordMode, difficulty: Difficulty, metric: BestMetric = 'survival'): string {
  return `${bossId}:${mode}:${difficulty}:${metric}`;
}

function clampStage(value: unknown): 1 | 2 | 3 | 4 {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n <= 1) return 1;
  if (n === 2) return 2;
  if (n === 3) return 3;
  return 4;
}

function isEntryLike(value: unknown): value is BestEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.bossId === 'string' &&
    isKnownBossId(entry.bossId) &&
    typeof entry.mode === 'string' &&
    MODES.includes(entry.mode as BestRecordMode) &&
    typeof entry.difficulty === 'string' &&
    DIFFICULTIES.includes(entry.difficulty as Difficulty) &&
    typeof entry.survivalMs === 'number' &&
    Number.isFinite(entry.survivalMs) &&
    entry.survivalMs >= 0
  );
}

function normalizeEntry(value: BestEntry): BestEntry {
  const survivalMs = Math.max(0, Math.round(value.survivalMs));
  const achievedAt = typeof value.achievedAt === 'string' ? value.achievedAt : new Date().toISOString();
  return {
    // 키는 항목의 보스·모드·난이도·지표에서 항상 다시 계산한다(손상·위조 키로 다른 기록을 덮지 않는다).
    key: bestKey(value.bossId, value.mode, value.difficulty, value.metric === 'clearTime' ? 'clearTime' : 'survival'),
    bossId: value.bossId,
    mode: value.mode,
    difficulty: value.difficulty,
    metric: value.metric === 'clearTime' ? 'clearTime' : 'survival',
    survivalMs,
    survivalSeconds: Math.floor(survivalMs / 1000),
    cycle: Math.max(1, Math.round(Number(value.cycle) || 1)),
    stage: clampStage(value.stage),
    reachVersion: value.reachVersion === 2 ? 2 : 1,
    hpLeft: Math.min(5, Math.max(0, Math.round(Number(value.hpLeft) || 0))),
    outcome: value.outcome === 'victory' ? 'victory' : 'defeat',
    achievedAt,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : achievedAt,
    schemaVersion: typeof value.schemaVersion === 'number' ? value.schemaVersion : BEST_SCHEMA_VERSION,
    synced: value.synced === true,
    syncId: typeof value.syncId === 'string' && value.syncId.length > 0 ? value.syncId : newSyncId(),
    syncedAt: typeof value.syncedAt === 'string' ? value.syncedAt : null,
  };
}

function newSyncId(): string {
  const cryptoRef = (globalThis as unknown as { crypto?: Crypto }).crypto;
  if (cryptoRef && typeof cryptoRef.randomUUID === 'function') return cryptoRef.randomUUID();
  const random = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${random()}${random()}-${random()}-${random()}-${random()}-${random()}${random()}${random()}`;
}

function parseFile(raw: string): BestRecordsFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const envelope = parsed as Record<string, unknown>;
  const schemaVersion = typeof envelope.schemaVersion === 'number' ? envelope.schemaVersion : null;
  if (schemaVersion === null || !Array.isArray(envelope.records)) return null;

  const rawRecords = envelope.records as unknown[];
  const valid = rawRecords.filter(isEntryLike).map((entry) => normalizeEntry(entry as BestEntry));
  const dropped = rawRecords.length - valid.length;
  const updatedAt = typeof envelope.updatedAt === 'string' ? envelope.updatedAt : new Date().toISOString();
  const readOnly = schemaVersion > BEST_SCHEMA_VERSION;

  return {
    schemaVersion,
    updatedAt,
    records: valid,
    readOnly,
    storage: 'local',
    notice: readOnly
      ? '더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.'
      : dropped > 0
        ? `알 수 없는 기록 ${dropped}건을 제외했습니다(원본은 백업에 보관).`
        : null,
  };
}

export function loadBestRecords(): BestRecordsFile {
  const storage = getStorage();
  if (!storage) {
    if (!memoryFile) memoryFile = emptyFile('memory');
    return memoryFile;
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(BEST_RECORDS_KEY);
  } catch {
    warnOnce('localStorage를 읽지 못해 이번 세션 동안만 기록을 유지합니다.');
    if (!memoryFile) memoryFile = emptyFile('memory');
    return memoryFile;
  }
  if (raw === null || raw === '') {
    // 용량 초과 등으로 방금 메모리에만 보관한 기록이 있으면, 읽기가 가능해졌다는 이유로 지우지 않는다.
    if (memoryFile && memoryFile.storage === 'memory') return memoryFile;
    memoryFile = emptyFile('local');
    return memoryFile;
  }
  const parsed = parseFile(raw);
  if (!parsed) {
    // 손상: 덮어쓰기 전에 원문을 백업한다. 백업 실패를 "보관했습니다"로 표시하지 않는다.
    let backupSaved = false;
    try {
      storage.setItem(BEST_RECORDS_BACKUP_KEY, raw);
      backupSaved = true;
    } catch {
      warnOnce('손상된 기록의 백업을 쓰지 못했습니다.');
    }
    memoryFile = emptyFile('local', backupSaved
      ? '기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.'
      : '기록을 읽지 못했습니다. 원본 백업에도 실패했습니다.');
    return memoryFile;
  }
  if (parsed.readOnly) {
    memoryFile = parsed;
    return parsed;
  }
  // 같은 세션에서 quota 등으로 메모리에만 보관한 기록이 있으면, 영구 기록과 키별로 합쳐 더 좋은 쪽을 남긴다.
  if (memoryFile && memoryFile.storage === 'memory') {
    const map = new Map(parsed.records.map((entry) => [entry.key, entry]));
    let hasMemoryOnly = false;
    for (const entry of memoryFile.records) {
      const current = map.get(entry.key);
      if (!current) {
        map.set(entry.key, entry);
        hasMemoryOnly = true;
      } else if (isBetter(entry, current)) {
        map.set(entry.key, entry);
        hasMemoryOnly = true;
      }
    }
    if (hasMemoryOnly) {
      const merged: BestRecordsFile = {
        ...parsed,
        records: capRecords(Array.from(map.values())),
        storage: 'memory',
        notice: memoryFile.notice ?? parsed.notice,
      };
      // 저장이 다시 가능해졌으면 이 시점에 영구 반영을 시도한다(성공하면 storage local로 복귀).
      return persist(merged);
    }
  }
  memoryFile = parsed;
  return parsed;
}

function persist(file: BestRecordsFile): BestRecordsFile {
  const next: BestRecordsFile = { ...file, storage: 'local' };
  if (file.readOnly) return next;
  const storage = getStorage();
  if (!storage) {
    warnOnce('localStorage를 쓸 수 없어 이번 세션 동안만 기록을 유지합니다.');
    memoryFile = { ...next, storage: 'memory' };
    return memoryFile;
  }
  try {
    storage.setItem(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: file.schemaVersion,
      updatedAt: file.updatedAt,
      records: file.records,
    }));
    memoryFile = next;
    return next;
  } catch {
    warnOnce('기록을 저장하지 못했습니다(용량 초과 또는 사생활 모드).');
    memoryFile = { ...next, storage: 'memory' };
    return memoryFile;
  }
}

export function getBestRecord(
  bossId: BossId,
  mode: BestRecordMode,
  difficulty: Difficulty,
  metric: BestMetric = 'survival',
): BestEntry | null {
  const key = bestKey(bossId, mode, difficulty, metric);
  const file = memoryFile && memoryFile.storage === 'memory' ? memoryFile : loadBestRecords();
  return file.records.find((entry) => entry.key === key) ?? null;
}

/** 최고 기록 갱신 판정. survival은 길수록, clearTime은 짧을수록 좋다. */
export function isBetter(candidate: BestEntry, current?: BestEntry | null): boolean {
  if (!current) return true;
  if (candidate.metric !== 'clearTime') {
    if (candidate.survivalMs !== current.survivalMs) return candidate.survivalMs > current.survivalMs;
    if (candidate.cycle !== current.cycle) return candidate.cycle > current.cycle;
    if (candidate.stage !== current.stage) return candidate.stage > current.stage;
    return false; // 동률이면 기존 기록 유지(updatedAt 보존)
  }
  if (candidate.survivalMs !== current.survivalMs) return candidate.survivalMs < current.survivalMs;
  return candidate.hpLeft > current.hpLeft;
}

function capRecords(records: BestEntry[]): BestEntry[] {
  if (records.length <= MAX_RECORDS) return records;
  const sorted = [...records].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  const drop = sorted.slice(0, records.length - MAX_RECORDS).map((entry) => entry.key);
  return records.filter((entry) => !drop.includes(entry.key));
}

/**
 * 런 결과를 제출한다. 최고 기록일 때만 엔트리를 교체하고 새 `syncId`를 발급한다
 * (서버에 패배 런이 무한히 쌓이지 않도록).
 */
export function submitRun(result: RunResult): SubmitResult {
  const file = loadBestRecords();
  const mode: BestRecordMode = result.mode === 'endless' ? 'endless' : result.mode === 'impossible' ? 'impossible' : result.mode === 'normal' ? 'normal' : (null as unknown as BestRecordMode);
  const valid = isKnownBossId(result.bossId)
    && mode !== null
    && DIFFICULTIES.includes(result.difficulty)
    && (result.outcome === 'victory' || result.outcome === 'defeat');
  // 잘못된 보스/모드/난이도/결과는 저장하지 않는다(기존 기록은 그대로).
  if (!valid) {
    const best = file.records.find((entry) => entry.bossId === result.bossId && entry.mode === result.mode && entry.difficulty === result.difficulty) ?? null;
    return { file, best, isNewBest: false };
  }
  const key = bestKey(result.bossId, mode, result.difficulty, 'survival');
  const current = file.records.find((entry) => entry.key === key) ?? null;

  if (file.readOnly) return { file, best: current, isNewBest: false };

  const achievedAt = result.achievedAt ?? new Date().toISOString();
  const survivalMs = Number.isFinite(result.survivalMs) ? Math.max(0, Math.round(result.survivalMs)) : 0;
  const cycle = Number.isFinite(result.cycle) ? Math.max(1, Math.round(result.cycle)) : 1;
  const hpLeft = Number.isFinite(result.hpLeft) ? Math.min(5, Math.max(0, Math.round(result.hpLeft))) : 0;
  const candidate: BestEntry = {
    key,
    bossId: result.bossId,
    mode,
    difficulty: result.difficulty,
    metric: 'survival',
    survivalMs,
    survivalSeconds: Math.floor(survivalMs / 1000),
    cycle,
    stage: clampStage(result.stage),
    reachVersion: result.reachVersion === 2 ? 2 : 1,
    hpLeft,
    outcome: result.outcome,
    achievedAt,
    updatedAt: achievedAt,
    schemaVersion: BEST_SCHEMA_VERSION,
    synced: false,
    syncId: newSyncId(),
    syncedAt: null,
  };

  if (!isBetter(candidate, current)) {
    return { file, best: current, isNewBest: false };
  }

  const records = capRecords([...file.records.filter((entry) => entry.key !== key), candidate]);
  const next = persist({ ...file, updatedAt: candidate.updatedAt, records, notice: null });
  return { file: next, best: candidate, isNewBest: true };
}

/** 서버 업로드 완료 표시(로그인 이후 N3에서 사용). */
export function markSynced(entries: { syncId: string; syncedAt: string }[]): BestRecordsFile {
  const file = loadBestRecords();
  if (file.readOnly) return file;
  const byId = new Map(entries.map((entry) => [entry.syncId, entry.syncedAt]));
  const records = file.records.map((entry) => {
    const syncedAt = byId.get(entry.syncId);
    return syncedAt ? { ...entry, synced: true, syncedAt } : entry;
  });
  return persist({ ...file, records });
}

export function pendingSyncEntries(): BestEntry[] {
  return loadBestRecords().records.filter((entry) => !entry.synced);
}

/** 다른 탭이 기록을 바꾸면 메모리 사본을 다시 읽는다. */
export function subscribeBestRecords(listener: (file: BestRecordsFile) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: StorageEvent) => {
    if (event.key === null || event.key === BEST_RECORDS_KEY) listener(loadBestRecords());
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
