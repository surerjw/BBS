/**
 * 히든 업적 저장소 (CMD-20261211-007 A6).
 *
 * 기존 두 저장소는 **읽지도 쓰지도 않는다**.
 * - `clock_tower_records`(Supabase): 전투 기록
 * - `clocktower.records.best.v1`(localStorage): 최고 기록
 *
 * 업적은 여러 개가 동시에 쌓이는 목록이라 위 두 구조에 맞지 않는다. 그래서 신규 키 하나를 쓴다.
 * 서버 동기화는 하지 않는다(DB·마이그레이션·RLS·기능 플래그 무접촉).
 */

import type { BossId, Difficulty } from '../game/types';

export const ACHIEVEMENTS_KEY = 'clocktower.achievements.v1';
export const ACHIEVEMENTS_BACKUP_KEY = 'clocktower.achievements.v1.backup';
export const ACHIEVEMENTS_SCHEMA_VERSION = 1 as const;

export type AchievementId =
  | 'chrono.hp1RampageClear'
  | 'gear.rotorPerfect'
  | 'void.eventHorizon'
  | 'chrono.cycle12.cleared';

export interface AchievementMetric {
  /** 'rotorInsideMs' | 'voidBandHoldMs' | 'hpAtRampageEntry' | 'cycle12SurvivalMs' */
  key: string;
  /** 이번 런에서 달성한 값 */
  value: number;
  /** 지급 당시 임계값(밸런스 변경 추적용) */
  threshold: number;
}

export interface AchievementRun {
  survivalMs: number;
  cycle: number;
  stage: 1 | 2 | 3 | 4;
  outcome: 'victory';
}

export interface AchievementUnlock {
  id: AchievementId;
  bossId: BossId;
  difficulty: Difficulty;
  unlockedAt: string;
  firstUnlockedAt: string;
  metric: AchievementMetric;
  run: AchievementRun;
  schemaVersion: 1;
}

export interface AchievementsFile {
  schemaVersion: 1;
  updatedAt: string;
  unlocks: AchievementUnlock[];
  storage: 'local' | 'memory';
  notice: string | null;
}

export interface AchievementGrantInput {
  id: AchievementId;
  bossId: BossId;
  difficulty: Difficulty;
  metric: AchievementMetric;
  run: AchievementRun;
}

export interface AchievementMeta {
  id: AchievementId;
  /** 획득 전에는 화면에 노출하지 않는다(이름·조건·힌트 금지). */
  name: string;
  bossId: BossId;
}

/** 이름은 획득 후에만 쓴다. 획득 전 UI는 이 표를 읽지 않는다. */
export const ACHIEVEMENT_META: Record<AchievementId, AchievementMeta> = {
  'chrono.hp1RampageClear': { id: 'chrono.hp1RampageClear', name: '시간의 틈새', bossId: 'chrono' },
  'gear.rotorPerfect': { id: 'gear.rotorPerfect', name: '완벽한 톱니바퀴', bossId: 'gearknight' },
  'void.eventHorizon': { id: 'void.eventHorizon', name: '사건의 지평선', bossId: 'void' },
  'chrono.cycle12.cleared': { id: 'chrono.cycle12.cleared', name: '영원의 지배자', bossId: 'chrono' },
};

export const ACHIEVEMENT_ORDER: AchievementId[] = [
  'gear.rotorPerfect',
  'void.eventHorizon',
  'chrono.hp1RampageClear',
  'chrono.cycle12.cleared',
];

/** 값이 클수록 좋은 지표인가. HP는 1이 목표라 작을수록 좋다. */
const HIGHER_IS_BETTER: Record<string, boolean> = {
  rotorInsideMs: true,
  voidBandHoldMs: true,
  hpAtRampageEntry: false,
  cycle12SurvivalMs: true,
};

let memoryFile: AchievementsFile | null = null;
let warned = false;

function warnOnce(message: string): void {
  if (warned) return;
  warned = true;
  console.warn(`[achievements] ${message}`);
}

function nowIso(): string {
  return new Date().toISOString();
}

function emptyFile(storage: 'local' | 'memory' = 'local', notice: string | null = null): AchievementsFile {
  return {
    schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
    updatedAt: nowIso(),
    unlocks: [],
    storage,
    notice,
  };
}

function getStorage(): Storage | null {
  try {
    const scoped = globalThis as unknown as { localStorage?: Storage };
    const storage = scoped.localStorage;
    if (!storage) return null;
    const probe = '__clocktower_ach_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

function isUnlockLike(value: unknown): value is AchievementUnlock {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.id === 'string' && entry.id in ACHIEVEMENT_META;
}

function normalizeUnlock(value: AchievementUnlock): AchievementUnlock {
  const unlockedAt = typeof value.unlockedAt === 'string' ? value.unlockedAt : nowIso();
  const metric = value.metric && typeof value.metric === 'object'
    ? {
      key: typeof value.metric.key === 'string' ? value.metric.key : 'unknown',
      value: Number.isFinite(Number(value.metric.value)) ? Number(value.metric.value) : 0,
      threshold: Number.isFinite(Number(value.metric.threshold)) ? Number(value.metric.threshold) : 0,
    }
    : { key: 'unknown', value: 0, threshold: 0 };
  const run = value.run && typeof value.run === 'object'
    ? {
      survivalMs: Number.isFinite(Number(value.run.survivalMs)) ? Math.max(0, Math.round(Number(value.run.survivalMs))) : 0,
      cycle: Math.max(1, Math.round(Number(value.run.cycle) || 1)),
      stage: Math.min(4, Math.max(1, Math.round(Number(value.run.stage) || 1))) as 1 | 2 | 3 | 4,
      outcome: 'victory' as const,
    }
    : { survivalMs: 0, cycle: 1, stage: 1 as const, outcome: 'victory' as const };
  return {
    id: value.id,
    bossId: value.bossId,
    difficulty: value.difficulty,
    unlockedAt,
    firstUnlockedAt: typeof value.firstUnlockedAt === 'string' ? value.firstUnlockedAt : unlockedAt,
    metric,
    run,
    schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
  };
}

function parseFile(raw: string): AchievementsFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const envelope = parsed as Record<string, unknown>;
  if (!Array.isArray(envelope.unlocks)) return null;
  const rawUnlocks = envelope.unlocks as unknown[];
  const valid = rawUnlocks.filter(isUnlockLike).map((entry) => normalizeUnlock(entry as AchievementUnlock));
  const dropped = rawUnlocks.length - valid.length;
  return {
    schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
    updatedAt: typeof envelope.updatedAt === 'string' ? envelope.updatedAt : nowIso(),
    unlocks: valid,
    storage: 'local',
    notice: dropped > 0 ? `알 수 없는 업적 ${dropped}건을 제외했습니다(원본은 백업에 보관).` : null,
  };
}

export function loadAchievements(): AchievementsFile {
  const storage = getStorage();
  if (!storage) {
    if (!memoryFile || memoryFile.storage !== 'memory') {
      memoryFile = memoryFile ? { ...memoryFile, storage: 'memory' } : emptyFile('memory');
    }
    return memoryFile;
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(ACHIEVEMENTS_KEY);
  } catch {
    warnOnce('localStorage를 읽지 못해 이번 세션 동안만 업적을 유지합니다.');
    if (!memoryFile) memoryFile = emptyFile('memory');
    return memoryFile;
  }
  if (raw === null || raw === '') {
    memoryFile = memoryFile && memoryFile.storage === 'memory' ? memoryFile : emptyFile('local');
    return memoryFile;
  }
  const parsed = parseFile(raw);
  if (!parsed) {
    try {
      storage.setItem(ACHIEVEMENTS_BACKUP_KEY, raw);
    } catch {
      warnOnce('손상된 업적 파일의 백업을 쓰지 못했습니다.');
    }
    memoryFile = emptyFile('local', '업적을 읽지 못했습니다. 원본은 백업에 보관했습니다.');
    return memoryFile;
  }
  memoryFile = parsed;
  return parsed;
}

function persist(file: AchievementsFile): AchievementsFile {
  const storage = getStorage();
  if (!storage) {
    memoryFile = { ...file, storage: 'memory' };
    return memoryFile;
  }
  try {
    storage.setItem(ACHIEVEMENTS_KEY, JSON.stringify({
      schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
      updatedAt: file.updatedAt,
      unlocks: file.unlocks,
    }));
    memoryFile = { ...file, storage: 'local' };
    return memoryFile;
  } catch {
    warnOnce('업적을 저장하지 못했습니다(용량 초과 또는 사생활 모드).');
    memoryFile = { ...file, storage: 'memory' };
    return memoryFile;
  }
}

function isBetterMetric(key: string, value: number, previous: number): boolean {
  return HIGHER_IS_BETTER[key] === false ? value < previous : value > previous;
}

export interface GrantResult {
  /** 이번 호출로 새로 획득했는가(결과 화면 표시용) */
  granted: boolean;
  /** 이번 호출로 지표가 갱신됐는가 */
  improved: boolean;
  unlock: AchievementUnlock;
}

/**
 * 업적 지급. 해당 전투 클리어 직후 1회만 호출한다(패배·중도 이탈·연습 모드 제외).
 * - 최초 1회만 `firstUnlockedAt` 확정
 * - 재획득은 지표가 더 좋을 때만 `metric` 갱신
 */
export function grantAchievement(input: AchievementGrantInput): GrantResult {
  const file = loadAchievements();
  const at = nowIso();
  const existing = file.unlocks.find((entry) => entry.id === input.id);

  if (existing) {
    const improved = isBetterMetric(input.metric.key, input.metric.value, existing.metric.value);
    const updated: AchievementUnlock = {
      ...existing,
      unlockedAt: at,
      difficulty: input.difficulty,
      metric: improved ? input.metric : existing.metric,
      run: input.run,
    };
    const unlocks = file.unlocks.map((entry) => (entry.id === input.id ? updated : entry));
    if (improved) persist({ ...file, updatedAt: at, unlocks });
    return { granted: false, improved, unlock: updated };
  }

  const unlock: AchievementUnlock = {
    id: input.id,
    bossId: input.bossId,
    difficulty: input.difficulty,
    unlockedAt: at,
    firstUnlockedAt: at,
    metric: input.metric,
    run: input.run,
    schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
  };
  persist({ ...file, updatedAt: at, unlocks: [...file.unlocks, unlock] });
  return { granted: true, improved: false, unlock };
}

export function getAchievement(id: AchievementId): AchievementUnlock | null {
  return loadAchievements().unlocks.find((entry) => entry.id === id) ?? null;
}

export function isAchievementUnlocked(id: AchievementId): boolean {
  return getAchievement(id) !== null;
}

/** 획득한 히든 업적만, 표시 순서대로. */
export function unlockedAchievements(): AchievementUnlock[] {
  const unlocks = loadAchievements().unlocks;
  return ACHIEVEMENT_ORDER
    .map((id) => unlocks.find((entry) => entry.id === id))
    .filter((entry): entry is AchievementUnlock => Boolean(entry));
}

export function achievementName(id: AchievementId): string {
  return ACHIEVEMENT_META[id].name;
}

/** 테스트·재시작용: 메모리 캐시를 비운다(저장된 값은 건드리지 않는다). */
export function resetAchievementCache(): void {
  memoryFile = null;
  warned = false;
}
