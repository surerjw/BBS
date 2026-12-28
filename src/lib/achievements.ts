/**
 * 히든 업적 저장소 (CMD-20261211-007 A6 · CMD-20261225-025 Web Locks 직렬화).
 *
 * 기존 두 저장소는 **읽지도 쓰지도 않는다**.
 * - `clock_tower_records`(Supabase): 전투 기록
 * - `clocktower.records.best.v1`(localStorage): 최고 기록
 *
 * 업적은 여러 개가 동시에 쌓이는 목록이라 위 두 구조에 맞지 않는다. 그래서 신규 키 하나를 쓴다.
 * 서버 동기화는 하지 않는다(DB·마이그레이션·RLS·기능 플래그 무접촉).
 *
 * CMD-20261225-025:
 * - 여러 탭이 동시에 업적을 지급해도 유실되지 않도록 **업적 전용 Web Lock**(`ACHIEVEMENTS_LOCK_NAME`)으로
 *   읽기→최신값 재파싱→업적 ID별 병합→쓰기를 직렬화한다. 기록 저장 락(`clocktower.records.best.v1`)과는
 *   서로 다른 이름이며 중첩해서 얻지 않는다.
 * - 락을 얻지 못하면(타임아웃·거부·상태 불명확) **잠금 없이 쓰지 않는다**(fail-closed). 보류한 지급은
 *   이 탭 메모리에서 즉시 조회 가능하고, 제한적 backoff 뒤 자연 이벤트(load·storage·focus·visibility)로 재시도한다.
 * - Web Locks 미지원 환경(구형 브라우저·Node)만 기존 동기 read-merge-write 폴백을 유지한다(best-effort).
 * - 획득 조건(`granted`)과 저장 성공(`saveState`)을 분리한다. 저장 전에는 성공을 주장하지 않는다.
 */

import type { BossId, Difficulty } from '../game/types';

export const ACHIEVEMENTS_KEY = 'clocktower.achievements.v1';
export const ACHIEVEMENTS_BACKUP_KEY = 'clocktower.achievements.v1.backup';
export const ACHIEVEMENTS_SCHEMA_VERSION = 1 as const;

/**
 * 업적 저장 직렬화용 Web Lock 이름.
 * 같은 오리진의 모든 탭이 같은 이름의 배타 락 안에서 읽기→최신값 재파싱→ID별 병합→쓰기를 수행한다.
 * 기록 저장 락(`clocktower.records.best.v1`)과는 별개이며 중첩 획득하지 않는다.
 */
export const ACHIEVEMENTS_LOCK_NAME = 'clocktower.achievements.v1';
/** 잠금 대기 상한(ms). 넘기면 요청을 취소하고 잠금 없이 쓰지 않는다(pending 유지 + 제한적 backoff). */
export const ACHIEVEMENTS_LOCK_TIMEOUT_MS = 1000;
/** 락 획득 실패 후 자동 재요청 간격(ms). 이 배열 길이만큼(총 5회) 실패하면 자동 재시도를 멈춘다(무한 busy retry 금지). */
export const ACHIEVEMENTS_RETRY_DELAYS_MS = [100, 200, 400, 800, 1600] as const;
/** 자동 재시도를 모두 소진한 뒤 loadAchievements 호출로 다시 깨울 때의 최소 간격(ms). */
export const ACHIEVEMENTS_NATURAL_RETRY_COOLDOWN_MS = 1500;

/** 저장 대기 사유: 'lock' = 락 대기·타임아웃·거부·상태 불명확, 'storage' = 용량 초과·저장소 접근 실패·백업 미확보 */
export type AchievementPendingReason = 'lock' | 'storage';
/**
 * 저장 상태. `saved` = localStorage 반영 완료, `pending` = 락 대기·재시도 중(아직 영구 저장 전),
 * `memory` = 이 탭 메모리에만 보관(용량 초과·사생활 모드·백업 미확보로 영구 저장 실패).
 */
export type AchievementSaveState = 'saved' | 'pending' | 'memory';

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
  /** 아직 영구 저장소에 커밋되지 않은 지급(pendingOps)이 남아 있으면 true. */
  pendingSave: boolean;
  /** 저장 대기 사유. pendingSave가 false면 null */
  pendingReason: AchievementPendingReason | null;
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

/**
 * Web Locks 를 쓸 수 있는 환경에서, 아직 저장소에 반영되지 않은 지급의 큐.
 * 각 항목은 자기 완결적 변경(업적 1건 지급)이라 잠금 안에서 최신 저장소 파일에 다시 적용해도 안전하다(멱등).
 */
type PendingGrantOp = { id: number; type: 'grant'; at: string; input: AchievementGrantInput };
type CommitStatus = 'written' | 'memory' | 'error';

let memoryFile: AchievementsFile | null = null;
let warned = false;
let pendingOps: PendingGrantOp[] = [];
let opSeq = 0;
let draining = false;
let pendingReason: AchievementPendingReason | null = null;
let retryAttempts = 0;
let retryExhausted = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let lastDrainEndedAt = 0;
let notifying = false;
let lastNotifiedSnapshot = '';
const localListeners = new Set<(file: AchievementsFile) => void>();
let naturalTriggersInstalled = false;

function warnOnce(message: string): void {
  if (warned) return;
  warned = true;
  console.warn(`[achievements] ${message}`);
}

function nowIso(): string {
  return new Date().toISOString();
}

function unrefTimer(timer: ReturnType<typeof setTimeout> | null): void {
  if (timer === null) return;
  const maybe = timer as unknown as { unref?: () => void };
  if (typeof maybe.unref === 'function') maybe.unref();
}

function pendingFields(): { pendingSave: boolean; pendingReason: AchievementPendingReason | null } {
  if (pendingOps.length === 0) return { pendingSave: false, pendingReason: null };
  return { pendingSave: true, pendingReason: pendingReason ?? 'lock' };
}

/** 화면에 보여 줄 저장 상태 한 줄. 영구 저장 전에는 '저장 완료'로 표시하지 않도록 이 함수만 쓴다. */
export function achievementSaveStateLabel(file: { storage: 'local' | 'memory'; pendingSave?: boolean }): string | null {
  if (file.storage === 'memory') return '업적을 이 탭에만 보관 중';
  if (file.pendingSave) return '업적 저장 대기 중';
  return null;
}

/**
 * 아직 영구 저장되지 않은 업적의 한계 안내(CMD-20261225-026 조건 2①).
 * 업적을 획득한 탭을 닫기 전에 저장이 완료되지 않으면 그 요청은 이후 복원되지 않을 수 있다.
 * 저장 상태 라벨(`achievementSaveStateLabel`)과 함께 표시해 영구 저장 전에는 완료로 읽히지 않게 한다.
 */
export function achievementSaveLimitHint(file: { storage: 'local' | 'memory'; pendingSave?: boolean }): string | null {
  if (file.storage === 'memory') return '이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.';
  if (file.pendingSave) return '탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.';
  return null;
}

function emptyFile(storage: 'local' | 'memory' = 'local', notice: string | null = null): AchievementsFile {
  return {
    schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
    updatedAt: nowIso(),
    unlocks: [],
    storage,
    notice,
    pendingSave: false,
    pendingReason: null,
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

/** 원본 백업 결과. 안내문과 저장 차단 여부를 이 값으로 분기한다. */
type AchievementBackupStatus = 'saved' | 'present' | 'kept-existing' | 'failed';
/**
 * 읽기 경로 백업의 뷰 상태(CMD-20261225-026 P0).
 * - `pending`: Web Locks 지원 환경에서 락 안 백업 작업이 진행 중(아직 백업 확보 전 — 성공 안내 금지).
 * - `lock-failed`: 락 거부·타임아웃·상태 불명확으로 백업을 확보하지 못함(무락 쓰기 0).
 * - `none`: 락 안에서 최신 원문을 다시 확인했더니 백업이 필요 없음(원문이 정상으로 바뀜).
 */
type AchievementReadBackupStatus = AchievementBackupStatus | 'pending' | 'lock-failed' | 'none';

interface ParsedAchievementsFile {
  file: AchievementsFile;
  /** 유효하지 않아 제외한 업적 수. */
  dropped: number;
}

/**
 * `existing` 이 `current` 안에 정보 손실 없이 포함되는지 깊이 비교한다.
 * - 객체: existing 의 모든 키가 current 에 있고 재귀적으로 포함되어야 한다(current 에 추가 필드가 있는 것은 허용).
 * - 배열: 길이가 같고 같은 위치의 원소가 포함되어야 한다.
 * - 원시값: Object.is 로 같아야 한다(더 좋은 수치라도 다르면 정보가 다르다고 본다).
 */
function deepContains(existing: unknown, current: unknown): boolean {
  if (Object.is(existing, current)) return true;
  if (typeof existing !== 'object' || existing === null || typeof current !== 'object' || current === null) return false;
  if (Array.isArray(existing) || Array.isArray(current)) {
    if (!Array.isArray(existing) || !Array.isArray(current)) return false;
    if (existing.length !== current.length) return false;
    return existing.every((item, index) => deepContains(item, current[index]));
  }
  const ex = existing as Record<string, unknown>;
  const cur = current as Record<string, unknown>;
  for (const key of Object.keys(ex)) {
    if (!(key in cur)) return false;
    if (!deepContains(ex[key], cur[key])) return false;
  }
  return true;
}

/**
 * 기존 `.backup` 을 현재 원본으로 교체해도 잃는 정보가 없는지 — **보수적 가치 판정**(CMD-20261225-025 P4).
 * - 최고 지표 수치가 더 좋다·업적을 다시 얻었다는 사실만으로 과거 백업의 정보가 보존됐다고 판단하지 않는다.
 * - 파싱 불가(손상 원문)·형식 불명·최상위 메타데이터 차이(updatedAt 제외)·
 *   미지 업적·동일 ID의 다른 내용·인식 항목의 미지원 추가 필드·최초 획득 시각 변경·원문 전용 정보가
 *   하나라도 다르면 **가치 있는 백업으로 유지**한다(교체 거부).
 * - 교체(true)는 이전 항목 전부가 현재 원본에 **내용 그대로**(또는 더 많은 필드와 함께) 일대일로 존재할 때만 허용한다.
 */
function isAchievementBackupSubsumedByCurrent(existingRaw: string, currentRaw: string): boolean {
  if (existingRaw === currentRaw) return true;
  let existing: unknown;
  let current: unknown;
  try {
    existing = JSON.parse(existingRaw);
    current = JSON.parse(currentRaw);
  } catch {
    return false;
  }
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) return false;
  if (!current || typeof current !== 'object' || Array.isArray(current)) return false;
  const ex = existing as Record<string, unknown>;
  const cur = current as Record<string, unknown>;
  // 스키마 버전이 없거나 다르면(미지원 스키마 포함) 정보 보존을 단정할 수 없다.
  if (typeof ex.schemaVersion !== 'number' || ex.schemaVersion !== cur.schemaVersion) return false;
  const exUnlocks = ex.unlocks;
  const curUnlocks = cur.unlocks;
  if (!Array.isArray(exUnlocks) || !Array.isArray(curUnlocks)) return false;
  // 최상위 메타데이터: updatedAt 은 저장할 때마다 갱신되는 값이라 제외하고, 나머지는 모두 보존돼야 한다.
  for (const key of Object.keys(ex)) {
    if (key === 'updatedAt' || key === 'unlocks') continue;
    if (!(key in cur)) return false;
    if (!deepContains(ex[key], cur[key])) return false;
  }
  // 이전 항목마다 현재 원본의 **서로 다른** 항목 하나가 그 정보를 그대로 포함해야 한다(중복 항목 소실도 교체 거부).
  const used = new Set<number>();
  for (const rawEntry of exUnlocks) {
    let matched = false;
    for (let index = 0; index < curUnlocks.length; index += 1) {
      if (used.has(index)) continue;
      if (deepContains(rawEntry, curUnlocks[index])) {
        used.add(index);
        matched = true;
        break;
      }
    }
    if (!matched) return false;
  }
  return true;
}

/**
 * 원문(필터링·재직렬화 전 그대로)을 `.backup` 키에 보존한다.
 * - 기존 백업이 있으면 무조건 덮어쓰지 않는다: 가치 있는 이전 백업은 유지하고 `kept-existing`.
 * - 같은 원본이 이미 백업되어 있으면 다시 쓰지 않는다(`present`).
 * - 백업 쓰기 실패는 `failed`로 돌려준다(호출자가 성공 안내·덮어쓰기를 막는다).
 */
function ensureAchievementBackup(storage: Storage, raw: string): AchievementBackupStatus {
  try {
    const existing = storage.getItem(ACHIEVEMENTS_BACKUP_KEY);
    if (existing === raw) return 'present';
    if (existing !== null && existing !== '' && !isAchievementBackupSubsumedByCurrent(existing, raw)) return 'kept-existing';
    storage.setItem(ACHIEVEMENTS_BACKUP_KEY, raw);
    return 'saved';
  } catch {
    return 'failed';
  }
}

function achievementDroppedNotice(dropped: number, status: AchievementReadBackupStatus): string {
  if (status === 'saved' || status === 'present') return `알 수 없는 업적 ${dropped}건을 제외했습니다(원본은 백업에 보관).`;
  if (status === 'kept-existing') return `알 수 없는 업적 ${dropped}건을 제외했습니다. 이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.`;
  if (status === 'pending') return `알 수 없는 업적 ${dropped}건을 제외했습니다. 원본 백업을 확인 중입니다.`;
  if (status === 'lock-failed') return `알 수 없는 업적 ${dropped}건을 제외했습니다. 원본 백업을 확인하지 못했습니다(저장 잠금 대기 실패).`;
  return `알 수 없는 업적 ${dropped}건을 제외했습니다. 원본 백업에 실패했습니다.`;
}

function achievementCorruptNotice(status: AchievementReadBackupStatus): string {
  if (status === 'saved' || status === 'present') return '업적을 읽지 못했습니다. 원본은 백업에 보관했습니다.';
  if (status === 'kept-existing') return '업적을 읽지 못했습니다. 이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.';
  if (status === 'pending') return '업적을 읽지 못했습니다. 원본 백업을 확인 중입니다.';
  if (status === 'lock-failed') return '업적을 읽지 못했습니다. 원본 백업을 확인하지 못했습니다(저장 잠금 대기 실패).';
  return '업적을 읽지 못했습니다. 원본 백업에도 실패했습니다.';
}

function achievementBackupSecured(status: AchievementReadBackupStatus): boolean {
  return status === 'saved' || status === 'present';
}

// ── 읽기 경로 백업 보호(CMD-20261225-026 P0) ────────────────────────────────
// `loadAchievements()` 의 동기 반환 API는 유지하되, 읽기 과정의 백업 쓰기는 Web Locks 를 쓸 수 있는
// 환경에서 **업적 전용 배타 락 안에서만** 수행한다(GPT CMD-025 검수 §3-3 권장 흐름).
// - 조회 결과(뷰)는 즉시 반환하고, 백업 필요 여부만 비동기 작업으로 예약한다.
// - 락 안에서 최신 원문과 기존 백업을 다시 확인한 뒤 안전한 경우에만 백업을 쓴다(오래된 판정으로 덮지 않음).
// - 백업 확보 전에는 성공 안내를 내지 않는다(`pending` → 완료 후 정확한 안내로 갱신).
// - 반복 조회로 백업 요청이 누적되지 않는다(원문별 1회 요청·in-flight 1개·락 요청 폭주 0).
// - 이미 락을 보유한 저장 함수(commitBatchInner)는 같은 락을 다시 요청하지 않고 동기 ensureAchievementBackup 만 쓴다.
let readBackupResultRaw: string | null = null;
let readBackupResultStatus: AchievementReadBackupStatus | null = null;
let readBackupTarget: string | null = null;
let readBackupInFlight = false;
let readBackupGeneration = 0;

type BackupLockAttempt =
  | { kind: 'done'; status: AchievementBackupStatus | 'none-needed'; latestRaw: string | null }
  | { kind: 'timeout' }
  | { kind: 'rejected' };

/** 락 안에서 최신 원문을 다시 읽어 백업이 필요한지 재확인하고, 필요할 때만 안전하게 백업한다. */
function performLockedReadBackup(): { status: AchievementBackupStatus | 'none-needed'; latestRaw: string | null } {
  const storage = getStorage();
  if (!storage) return { status: 'failed', latestRaw: null };
  let latestRaw: string | null = null;
  try {
    latestRaw = storage.getItem(ACHIEVEMENTS_KEY);
  } catch {
    return { status: 'failed', latestRaw: null };
  }
  if (latestRaw === null || latestRaw === '') return { status: 'none-needed', latestRaw };
  const parsedResult = parseFile(latestRaw);
  if (!parsedResult) return { status: ensureAchievementBackup(storage, latestRaw), latestRaw };
  if (parsedResult.dropped > 0) return { status: ensureAchievementBackup(storage, latestRaw), latestRaw };
  return { status: 'none-needed', latestRaw };
}

/**
 * 읽기 경로 백업 작업용 배타 락 요청(대기 상한 AbortSignal·fail-closed).
 * 락을 얻지 못하면(타임아웃·거부·동기 예외) 어떤 경우에도 잠금 없이 백업을 쓰지 않는다.
 */
function requestBackupLock(locks: LockManager): Promise<BackupLockAttempt> {
  return new Promise<BackupLockAttempt>((resolve) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let granted = false;
    let done = false;
    let outcome: { status: AchievementBackupStatus | 'none-needed'; latestRaw: string | null } = { status: 'failed', latestRaw: null };

    const settle = (result: BackupLockAttempt): void => {
      if (done) return;
      done = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      resolve(result);
    };

    const onGranted = (): undefined => {
      granted = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      try {
        outcome = performLockedReadBackup();
      } catch {
        warnOnce('업적 백업 확인 중 예기치 않은 오류가 발생했습니다.');
        outcome = { status: 'failed', latestRaw: null };
      }
      if (done) {
        // 이미 타임아웃으로 반환한 뒤의 늦은 grant: 락 안 백업은 유효하다(무락 쓰기 아님). 갱신만 반영한다.
        applyReadBackupOutcome(outcome);
        scheduleNotify();
      }
      return undefined;
    };

    if (controller) {
      timer = setTimeout(() => {
        timer = null;
        if (!granted) controller.abort();
      }, ACHIEVEMENTS_LOCK_TIMEOUT_MS);
      unrefTimer(timer);
    }
    const options: LockOptions = controller ? { mode: 'exclusive', signal: controller.signal } : { mode: 'exclusive' };
    let promise: Promise<unknown>;
    try {
      promise = locks.request(ACHIEVEMENTS_LOCK_NAME, options, () => onGranted()) as Promise<unknown>;
    } catch (error) {
      settle(isAbortLike(error) ? { kind: 'timeout' } : { kind: 'rejected' });
      return;
    }
    Promise.resolve(promise).then(
      () => {
        if (granted) settle({ kind: 'done', ...outcome });
        else settle({ kind: 'rejected' });
      },
      (error) => {
        if (granted) settle({ kind: 'done', ...outcome });
        else settle(isAbortLike(error) ? { kind: 'timeout' } : { kind: 'rejected' });
      },
    );
  });
}

function applyReadBackupOutcome(outcome: { status: AchievementBackupStatus | 'none-needed'; latestRaw: string | null }): void {
  const latestRaw = outcome.latestRaw;
  if (latestRaw === null || latestRaw === '') {
    readBackupResultRaw = latestRaw ?? '';
    readBackupResultStatus = 'none';
  } else if (outcome.status === 'none-needed') {
    readBackupResultRaw = latestRaw;
    readBackupResultStatus = 'none';
  } else {
    readBackupResultRaw = latestRaw;
    readBackupResultStatus = outcome.status;
  }
  if (readBackupTarget === readBackupResultRaw) readBackupTarget = null;
}

function setReadBackupLockFailed(raw: string): void {
  readBackupResultRaw = raw;
  readBackupResultStatus = 'lock-failed';
  if (readBackupTarget === raw) readBackupTarget = null;
}

/** 읽기 경로에서 백업이 필요할 때 호출한다. Web Locks 지원 환경에서는 락 안 비동기 작업을 예약하고 뷰 상태를 돌려준다. */
function handleReadBackup(storage: Storage, raw: string): AchievementReadBackupStatus {
  if (isLegacySyncAllowed()) return ensureAchievementBackup(storage, raw);
  if (readBackupResultRaw === raw && readBackupResultStatus !== null && readBackupResultStatus !== 'none') {
    return readBackupResultStatus;
  }
  if (lockEnvironment().kind !== 'available') {
    // API 상태 불명확: 락 없이 쓰지 않는다.
    if (readBackupResultRaw !== raw) setReadBackupLockFailed(raw);
    return 'lock-failed';
  }
  if (readBackupResultRaw !== raw || readBackupResultStatus !== 'pending') {
    readBackupResultRaw = raw;
    readBackupResultStatus = 'pending';
  }
  readBackupTarget = raw;
  void drainReadBackup();
  return 'pending';
}

/** 예약된 읽기 경로 백업 작업을 한 번에 하나씩(락 안에서) 처리한다. */
async function drainReadBackup(): Promise<void> {
  if (readBackupInFlight) return;
  readBackupInFlight = true;
  const generation = readBackupGeneration;
  try {
    while (readBackupTarget !== null) {
      const target = readBackupTarget;
      readBackupTarget = null;
      const env = lockEnvironment();
      if (env.kind !== 'available') {
        if (generation === readBackupGeneration) setReadBackupLockFailed(target);
        break;
      }
      const attempt = await requestBackupLock(env.locks);
      if (generation !== readBackupGeneration) break;
      if (attempt.kind === 'done') {
        applyReadBackupOutcome(attempt);
      } else {
        setReadBackupLockFailed(target);
        break;
      }
    }
  } catch {
    if (generation === readBackupGeneration && readBackupResultRaw !== null && readBackupResultStatus === 'pending') setReadBackupLockFailed(readBackupResultRaw);
  } finally {
    readBackupInFlight = false;
    notifyLocal(true);
  }
}

function parseFile(raw: string): ParsedAchievementsFile | null {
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
    file: {
      schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
      updatedAt: typeof envelope.updatedAt === 'string' ? envelope.updatedAt : nowIso(),
      unlocks: valid,
      storage: 'local',
      pendingSave: false,
      pendingReason: null,
      // 미지 업적 안내는 호출자가 원본 백업 결과를 확인한 뒤 정확한 문구로 채운다.
      notice: null,
    },
    dropped,
  };
}

function isBetterMetric(key: string, value: number, previous: number): boolean {
  return HIGHER_IS_BETTER[key] === false ? value < previous : value > previous;
}

/** 업적 1건 지급을 목록에 적용한다. 기존 항목이 있으면 최초 획득 시각을 보존하고 지표가 더 좋을 때만 갱신한다. */
function applyGrant(unlocks: AchievementUnlock[], input: AchievementGrantInput, at: string): {
  unlocks: AchievementUnlock[];
  changed: boolean;
  granted: boolean;
  improved: boolean;
  unlock: AchievementUnlock;
} {
  const existing = unlocks.find((entry) => entry.id === input.id);
  if (existing) {
    const improved = isBetterMetric(input.metric.key, input.metric.value, existing.metric.value);
    const updated: AchievementUnlock = {
      ...existing,
      unlockedAt: at,
      difficulty: input.difficulty,
      metric: improved ? input.metric : existing.metric,
      run: input.run,
      firstUnlockedAt: existing.firstUnlockedAt,
    };
    if (!improved) return { unlocks, changed: false, granted: false, improved: false, unlock: updated };
    return {
      unlocks: unlocks.map((entry) => (entry.id === input.id ? updated : entry)),
      changed: true,
      granted: false,
      improved: true,
      unlock: updated,
    };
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
  return { unlocks: [...unlocks, unlock], changed: true, granted: true, improved: false, unlock };
}

/** 두 업적 목록을 ID별로 합친다. 같은 ID는 더 좋은 지표를 남기고 최초 획득 시각은 더 이른 쪽을 보존한다. */
function mergeUnlocks(base: AchievementUnlock[], incoming: AchievementUnlock[]): AchievementUnlock[] {
  const map = new Map(base.map((entry) => [entry.id, entry]));
  for (const entry of incoming) {
    const current = map.get(entry.id);
    if (!current) {
      map.set(entry.id, entry);
      continue;
    }
    const firstCandidates = [current.firstUnlockedAt, entry.firstUnlockedAt]
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
      .sort();
    const first = firstCandidates[0] ?? current.firstUnlockedAt;
    if (isBetterMetric(entry.metric.key, entry.metric.value, current.metric.value)) {
      map.set(entry.id, { ...entry, firstUnlockedAt: first });
    } else if (first !== current.firstUnlockedAt) {
      map.set(entry.id, { ...current, firstUnlockedAt: first });
    }
  }
  return Array.from(map.values());
}

/** 미반영 지급(pendingOps)을 파일에 적용한다. 변경이 없으면 changed=false. */
function applyOpsToFile(file: AchievementsFile, ops: PendingGrantOp[]): { file: AchievementsFile; changed: boolean } {
  let unlocks = file.unlocks;
  let updatedAt = file.updatedAt;
  let notice = file.notice;
  let changed = false;
  for (const op of ops) {
    const result = applyGrant(unlocks, op.input, op.at);
    if (result.changed) {
      unlocks = result.unlocks;
      if (op.at > updatedAt) updatedAt = op.at;
      notice = null;
      changed = true;
    }
  }
  return { file: { ...file, updatedAt, unlocks, notice }, changed };
}

function loadAchievementsBase(): AchievementsFile {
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
    // 용량 초과 등으로 방금 메모리에만 보관한 업적이 있거나 아직 커밋 대기 중인 변경이 있으면,
    // 저장 키가 비었다는 이유로 메모리 뷰를 지우지 않는다(pendingOps가 있으면 computeView가 다시 적용한다).
    if (memoryFile && (memoryFile.storage === 'memory' || pendingOps.length > 0)) return memoryFile;
    memoryFile = emptyFile('local');
    return memoryFile;
  }
  const parsedResult = parseFile(raw);
  if (!parsedResult) {
    const status = handleReadBackup(storage, raw);
    if (status === 'failed') warnOnce('손상된 업적 파일의 백업을 쓰지 못했습니다.');
    memoryFile = emptyFile('local', achievementCorruptNotice(status));
    return memoryFile;
  }
  const parsed = parsedResult.file;
  if (parsedResult.dropped > 0) {
    // 정상 JSON이어도 미지 업적을 제외했다면 필터링 전 원문을 백업에 보존한다.
    // (Web Locks 지원 환경에서는 락 안 비동기 작업이 최신 원문을 재확인한 뒤 백업한다.)
    const status = handleReadBackup(storage, raw);
    if (status === 'failed') warnOnce('알 수 없는 업적이 포함된 원본의 백업을 쓰지 못했습니다.');
    parsed.notice = achievementDroppedNotice(parsedResult.dropped, status);
  }
  if (memoryFile && memoryFile.storage === 'memory') {
    // Web Locks 를 쓸 수 있는(또는 상태 불명확) 환경에서는 미확정 변경을 pendingOps 로 병합하므로
    // 여기서 잠금 밖 동기 persist(ACHIEVEMENTS_KEY 쓰기)를 하지 않는다. 미지원 환경만 기존 동기 병합을 유지한다.
    if (!isLegacySyncAllowed() || pendingOps.length > 0) return parsed;
    const mergedUnlocks = mergeUnlocks(parsed.unlocks, memoryFile.unlocks);
    const hasMemoryOnly = mergedUnlocks.length !== parsed.unlocks.length
      || mergedUnlocks.some((entry, index) => entry !== parsed.unlocks[index]);
    if (hasMemoryOnly) {
      const merged: AchievementsFile = {
        ...parsed,
        unlocks: mergedUnlocks,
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

function computeView(allowNaturalRetry: boolean): AchievementsFile {
  const base = loadAchievementsBase();
  if (pendingOps.length === 0) return base;
  const { file: view } = applyOpsToFile(base, pendingOps);
  const stillMemory = base.storage === 'memory' || memoryFile?.storage === 'memory';
  const result: AchievementsFile = {
    ...view,
    storage: stillMemory ? 'memory' : view.storage,
    notice: view.notice ?? base.notice,
    ...pendingFields(),
  };
  memoryFile = result;
  if (allowNaturalRetry) requestNaturalRetry(false);
  return result;
}

export function loadAchievements(): AchievementsFile {
  return computeView(true);
}

/** 미지원 환경(동기 폴백) 전용으로만 호출한다. Web Locks 지원/불명확 환경에서는 호출 금지. */
function persist(file: AchievementsFile): AchievementsFile {
  const storage = getStorage();
  if (!storage) {
    memoryFile = { ...file, storage: 'memory', pendingSave: false, pendingReason: null };
    return memoryFile;
  }
  // 원본에 미지 업적이 있거나 손상돼 있고 아직 백업을 확보하지 못했으면 조용히 덮어쓰지 않는다.
  let rawNow: string | null = null;
  try {
    rawNow = storage.getItem(ACHIEVEMENTS_KEY);
  } catch {
    warnOnce('localStorage를 읽지 못해 이번 세션 동안만 업적을 유지합니다.');
    memoryFile = { ...file, storage: 'memory', pendingSave: false, pendingReason: null };
    return memoryFile;
  }
  if (rawNow !== null && rawNow !== '') {
    const parsedNow = parseFile(rawNow);
    if (!parsedNow) {
      const status = ensureAchievementBackup(storage, rawNow);
      if (!achievementBackupSecured(status)) {
        warnOnce('손상된 업적 파일의 백업을 확보할 때까지 새 저장을 보류합니다.');
        memoryFile = { ...file, storage: 'memory', pendingSave: false, pendingReason: null, notice: achievementCorruptNotice(status) };
        return memoryFile;
      }
    } else if (parsedNow.dropped > 0) {
      const status = ensureAchievementBackup(storage, rawNow);
      if (!achievementBackupSecured(status)) {
        warnOnce('알 수 없는 업적이 포함된 원본의 백업을 확보할 때까지 새 저장을 보류합니다.');
        memoryFile = { ...file, storage: 'memory', pendingSave: false, pendingReason: null, notice: achievementDroppedNotice(parsedNow.dropped, status) };
        return memoryFile;
      }
    }
  }
  try {
    storage.setItem(ACHIEVEMENTS_KEY, JSON.stringify({
      schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
      updatedAt: file.updatedAt,
      unlocks: file.unlocks,
    }));
    memoryFile = { ...file, storage: 'local', pendingSave: false, pendingReason: null };
    return memoryFile;
  } catch {
    warnOnce('업적을 저장하지 못했습니다(용량 초과 또는 사생활 모드).');
    memoryFile = { ...file, storage: 'memory', pendingSave: false, pendingReason: null };
    return memoryFile;
  }
}

// ── Web Locks 기반 직렬화(읽기→최신값 재파싱→ID별 병합→쓰기) ─────────────────

/**
 * navigator.locks 환경 분류.
 * - available: LockManager.request 를 쓸 수 있다 → 반드시 락 안에서만 ACHIEVEMENTS_KEY 를 쓴다.
 * - unsupported: navigator.locks 자체가 없다(구형 브라우저·Node) → 기존 동기 RMW 폴백(best-effort).
 * - unclear: API 객체는 있는데 접근이 던지거나 request 가 함수가 아니다 → **상태 불명확으로 보고 락 없이 쓰지 않는다**.
 */
type LockEnvironment =
  | { kind: 'available'; locks: LockManager }
  | { kind: 'unsupported' }
  | { kind: 'unclear' };

function lockEnvironment(): LockEnvironment {
  let nav: unknown;
  try {
    nav = (globalThis as unknown as { navigator?: unknown }).navigator;
  } catch {
    return { kind: 'unsupported' };
  }
  if (!nav || typeof nav !== 'object') return { kind: 'unsupported' };
  let locks: unknown;
  try {
    locks = (nav as { locks?: unknown }).locks;
  } catch {
    return { kind: 'unclear' };
  }
  if (locks === undefined || locks === null) return { kind: 'unsupported' };
  if (typeof (locks as { request?: unknown }).request !== 'function') return { kind: 'unclear' };
  return { kind: 'available', locks: locks as LockManager };
}

/** 미지원 환경(navigator.locks 없음)만 기존 동기 폴백을 허용한다. */
function isLegacySyncAllowed(): boolean {
  return lockEnvironment().kind === 'unsupported';
}

/** 락 안에서 실행할 배치: 최신 저장소를 다시 읽어 파싱→ID별 병합→저장 포맷 그대로 쓰기. */
function commitBatch(batch: PendingGrantOp[]): CommitStatus {
  try {
    return commitBatchInner(batch);
  } catch {
    warnOnce('업적 저장 중 예기치 않은 오류가 발생했습니다.');
    return 'error';
  }
}

function commitBatchInner(batch: PendingGrantOp[]): CommitStatus {
  const storage = getStorage();
  const fallbackToMemory = (): CommitStatus => {
    const fallback = memoryFile ?? emptyFile('memory');
    const { file: view } = applyOpsToFile({ ...fallback, storage: 'memory' }, batch);
    memoryFile = { ...view, storage: 'memory' };
    return 'memory';
  };
  if (!storage) {
    warnOnce('localStorage를 쓸 수 없어 이번 세션 동안만 업적을 유지합니다.');
    return fallbackToMemory();
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(ACHIEVEMENTS_KEY);
  } catch {
    warnOnce('localStorage를 읽지 못해 이번 세션 동안만 업적을 유지합니다.');
    return fallbackToMemory();
  }
  let base: AchievementsFile | null = null;
  if (raw !== null && raw !== '') {
    const parsedResult = parseFile(raw);
    if (!parsedResult) {
      // 손상: 덮어쓰기 전에 원문을 백업한다(loadAchievements와 같은 규칙).
      const status = ensureAchievementBackup(storage, raw);
      if (status === 'failed') warnOnce('손상된 업적 파일의 백업을 쓰지 못했습니다.');
      if (!achievementBackupSecured(status)) {
        // 백업을 확보하지 못한 채 손상 원문을 덮어쓰지 않는다(다음 재시도에서 다시 시도).
        memoryFile = { ...(memoryFile ?? emptyFile('memory')), storage: 'memory', notice: achievementCorruptNotice(status) };
        return 'memory';
      }
      base = emptyFile('local', achievementCorruptNotice(status));
    } else {
      base = parsedResult.file;
      if (parsedResult.dropped > 0) {
        // 정상 JSON이라도 미지 업적을 제외했으면 덮어쓰기 전에 필터링 전 원문을 백업한다.
        const status = ensureAchievementBackup(storage, raw);
        if (status === 'failed') warnOnce('알 수 없는 업적이 포함된 원본의 백업을 쓰지 못했습니다.');
        if (!achievementBackupSecured(status)) {
          // 백업을 확보하지 못한 채 미지 항목이 포함된 원본을 조용히 덮어쓰지 않는다.
          memoryFile = { ...base, storage: 'memory', notice: achievementDroppedNotice(parsedResult.dropped, status) };
          return 'memory';
        }
        base = { ...base, notice: achievementDroppedNotice(parsedResult.dropped, status) };
      }
    }
  }
  if (base) {
    // quota 등으로 메모리에만 있던 업적이 있으면 최신 영구 목록과 ID별로 합친다.
    if (memoryFile && memoryFile.storage === 'memory' && memoryFile.unlocks.length > 0) {
      base = { ...base, unlocks: mergeUnlocks(base.unlocks, memoryFile.unlocks) };
    }
  } else {
    base = { ...(memoryFile ?? emptyFile('local')), storage: 'local' };
  }
  const { file: merged } = applyOpsToFile(base, batch);
  const next: AchievementsFile = { ...merged, storage: 'local', pendingSave: false, pendingReason: null };
  try {
    storage.setItem(ACHIEVEMENTS_KEY, JSON.stringify({
      schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
      updatedAt: next.updatedAt,
      unlocks: next.unlocks,
    }));
    memoryFile = next;
    return 'written';
  } catch {
    warnOnce('업적을 저장하지 못했습니다(용량 초과 또는 사생활 모드).');
    memoryFile = { ...next, storage: 'memory' };
    return 'memory';
  }
}

function isAbortLike(error: unknown): boolean {
  if (!error) return false;
  const name = (error as { name?: unknown }).name;
  return name === 'AbortError' || name === 'TimeoutError';
}

type LockAttempt =
  | { kind: 'granted'; status: CommitStatus }
  | { kind: 'timeout' }
  | { kind: 'rejected' };

/**
 * 배타 락을 요청하고(대기 상한 AbortSignal) **락 안에서만** commitBatch를 실행한다.
 * 락을 얻지 못하면(타임아웃·거부·동기 예외) 어떤 경우에도 잠금 없이 쓰지 않고 실패를 돌려준다(fail-closed).
 * - 콜백은 동기 RMW만 한다(내부 await/DB/타이머 없음, 진입 시 타임아웃 타이머 해지).
 * - abort와 grant가 엇갈리는 경쟁에서도 이중 commit·큐 유실이 없도록, abort로 이미 반환한 뒤 늦게 grant된 콜백은
 *   락 안 커밋이 성공했을 때만 그 op id를 큐에서 제거한다(op 내용은 멱등).
 */
function requestLockCommit(locks: LockManager, batch: PendingGrantOp[]): Promise<LockAttempt> {
  return new Promise<LockAttempt>((resolve) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let granted = false;
    let done = false;
    let status: CommitStatus = 'error';

    const settle = (outcome: LockAttempt): void => {
      if (done) return;
      done = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      resolve(outcome);
    };

    const onGranted = (): CommitStatus => {
      granted = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      try {
        status = commitBatch(batch);
      } catch {
        warnOnce('업적 저장 중 예기치 않은 오류가 발생했습니다.');
        status = 'error';
      }
      if (done) {
        // 이미 타임아웃으로 실패 반환한 뒤의 늦은 grant: 락 안 커밋은 유효하다(무락 쓰기 아님).
        if (status === 'written') {
          removePendingByIds(batch);
          if (pendingOps.length === 0) {
            pendingReason = null;
            resetRetryState();
          } else {
            pendingReason = pendingReason ?? 'lock';
          }
          decorateMemory();
          scheduleNotify();
        } else if (status === 'memory') {
          pendingReason = 'storage';
          scheduleNotify();
        }
      }
      return status;
    };

    if (controller) {
      timer = setTimeout(() => {
        timer = null;
        if (!granted) controller.abort();
      }, ACHIEVEMENTS_LOCK_TIMEOUT_MS);
      unrefTimer(timer);
    }
    const options: LockOptions = controller ? { mode: 'exclusive', signal: controller.signal } : { mode: 'exclusive' };
    let promise: Promise<unknown>;
    try {
      promise = locks.request(ACHIEVEMENTS_LOCK_NAME, options, () => onGranted()) as Promise<unknown>;
    } catch (error) {
      settle(isAbortLike(error) ? { kind: 'timeout' } : { kind: 'rejected' });
      return;
    }
    Promise.resolve(promise).then(
      () => {
        if (granted) settle({ kind: 'granted', status });
        else settle({ kind: 'rejected' });
      },
      (error) => {
        if (granted) settle({ kind: 'granted', status });
        else settle(isAbortLike(error) ? { kind: 'timeout' } : { kind: 'rejected' });
      },
    );
  });
}

function removePendingByIds(batch: PendingGrantOp[]): void {
  if (batch.length === 0) return;
  const done = new Set(batch.map((op) => op.id));
  pendingOps = pendingOps.filter((op) => !done.has(op.id));
}

function resetRetryState(): void {
  retryAttempts = 0;
  retryExhausted = false;
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
}

/** memoryFile 캐시에 현재 저장 대기 상태를 반영한다(pendingOps가 남아 있으면 pending 표시). */
function decorateMemory(): void {
  if (!memoryFile) return;
  memoryFile = { ...memoryFile, ...pendingFields() };
}

/** 실패 후 제한적 backoff 재시도를 예약한다(1회 in-flight, 상한·소진 시 정지). */
function scheduleRetry(): void {
  if (pendingOps.length === 0 || draining) return;
  if (retryTimer !== null) return;
  if (retryExhausted) return;
  if (retryAttempts >= ACHIEVEMENTS_RETRY_DELAYS_MS.length) {
    // 자동 재시도 소진: 다음 자연 이벤트(load/submit/storage/focus/visible)까지 대기한다(무한 busy retry 금지).
    retryExhausted = true;
    return;
  }
  const delay = ACHIEVEMENTS_RETRY_DELAYS_MS[retryAttempts];
  retryAttempts += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    kickDrain();
  }, delay);
  unrefTimer(retryTimer);
}

/** 즉시 drain을 시작한다(이미 진행 중이면 아무것도 하지 않는다 — 동시 1회 in-flight). */
function kickDrain(): void {
  if (draining || pendingOps.length === 0) return;
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  void drainLoop();
}

/** 새 지급이 큐에 들어올 때: 재시도 예산을 초기화하고 지금 시도한다. */
function startDrainForWrite(): void {
  retryExhausted = false;
  retryAttempts = 0;
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  kickDrain();
}

/**
 * 자연 이벤트(storage·focus·visibility·online 또는 loadAchievements)에서 재시도한다.
 * - 이미 backoff 타이머가 예약돼 있으면 그 시각을 따른다(이벤트 폭주로 인한 연속 재요청 방지).
 * - 자동 재시도를 소진한 뒤에는, 실제 사용자 이벤트(force)만 즉시 깨우고
 *   loadAchievements 호출은 쿨다운 간격을 둔다(렌더/조회로 인한 무한 재시도 방지).
 */
function requestNaturalRetry(force: boolean): void {
  if (pendingOps.length === 0 || draining || retryTimer !== null) return;
  if (!retryExhausted) {
    kickDrain();
    return;
  }
  if (!force && Date.now() - lastDrainEndedAt < ACHIEVEMENTS_NATURAL_RETRY_COOLDOWN_MS) return;
  retryExhausted = false;
  retryAttempts = 0;
  kickDrain();
}

/**
 * 보류된 지급을 순서대로 락 안에서 커밋한다.
 * - navigator.locks 지원(또는 상태 불명확): 락을 얻었을 때만 쓴다. 타임아웃·거부·불명확 → 무락 쓰기 금지, pending 유지+backoff.
 * - 미지원(navigator.locks 없음)만: 기존 동기 RMW 폴백(best-effort, 동시 탭 경합 범위 밖).
 * - quota·백업 미확보로 저장하지 못하면 메모리 업적을 유지한 채 큐를 남겨 재시도한다.
 * 어떤 경우에도 예외를 밖으로 던져 앱을 멈추지 않는다.
 */
async function drainLoop(): Promise<void> {
  draining = true;
  let blocked: 'lock' | 'storage' | null = null;
  try {
    while (pendingOps.length > 0) {
      const batch = pendingOps.slice();
      const env = lockEnvironment();
      if (env.kind === 'unsupported') {
        // 미지원 환경(구형 브라우저·Node): 기존 동기 read-merge-write 그대로.
        const status = commitBatch(batch);
        if (status === 'written') { removePendingByIds(batch); continue; }
        blocked = 'storage';
        break;
      }
      if (env.kind === 'unclear') {
        // API 상태 불명확: 락 없이 영구 쓰기 금지.
        warnOnce('업적 저장 잠금 상태를 확인할 수 없어 저장을 보류합니다(다음에 다시 시도).');
        blocked = 'lock';
        break;
      }
      const attempt = await requestLockCommit(env.locks, batch);
      if (attempt.kind === 'granted') {
        if (attempt.status === 'written') { removePendingByIds(batch); continue; }
        if (attempt.status === 'memory') { blocked = 'storage'; break; }
        blocked = 'lock';
        break;
      }
      // timeout/rejected: 무락 영구 쓰기 금지. pending 유지.
      warnOnce(attempt.kind === 'timeout'
        ? '업적 저장 잠금 대기 시간이 초과되어 저장을 보류합니다(다음에 다시 시도).'
        : '업적 저장 잠금을 얻지 못해 저장을 보류합니다(다음에 다시 시도).');
      blocked = 'lock';
      break;
    }
  } catch {
    warnOnce('업적 저장 중 예기치 않은 오류가 발생했습니다.');
    if (pendingOps.length > 0) blocked = pendingReason ?? 'lock';
  } finally {
    draining = false;
    lastDrainEndedAt = Date.now();
    if (pendingOps.length > 0) {
      if (blocked !== null) pendingReason = blocked;
      decorateMemory();
      scheduleRetry();
    } else {
      pendingReason = null;
      resetRetryState();
      decorateMemory();
    }
    notifyLocal();
  }
}

function stateSnapshot(): string {
  const pf = pendingFields();
  const file = memoryFile;
  return [
    pf.pendingSave, pf.pendingReason, pendingOps.length, file?.storage ?? '', file?.updatedAt ?? '',
    file?.unlocks.map((u) => `${u.id}:${u.metric.value}:${u.firstUnlockedAt}:${u.unlockedAt}`).join('|') ?? '',
  ].join('~');
}

/**
 * 이 탭의 구독자에게 최신 뷰를 알린다(기본 storage 이벤트는 다른 탭에만 발화하므로 성공한 로컬 쓰기도 이 경로로 알린다).
 * 같은 상태를 반복 알리지 않고(스냅샷 비교), 알림 중 리스너가 다시 조회해도 재진입하지 않는다.
 */
function notifyLocal(force = false): void {
  if (localListeners.size === 0 || notifying) return;
  const snapshot = stateSnapshot();
  if (!force && snapshot === lastNotifiedSnapshot) return;
  lastNotifiedSnapshot = snapshot;
  notifying = true;
  try {
    // 보류 중인 지급이 없으면 백업 안내 등 최신 상태를 반영하기 위해 다시 계산한다(반복 조회 폭주 방지: handleReadBackup 는 원문별 1회만 요청).
    const view = pendingOps.length === 0 ? computeView(false) : (memoryFile ?? computeView(false));
    for (const listener of Array.from(localListeners)) {
      try {
        listener(view);
      } catch {
        // 리스너 예외가 저장 흐름을 막지 않는다.
      }
    }
  } finally {
    notifying = false;
  }
}

function scheduleNotify(): void {
  // 이미 알림 중이거나 콜백 바로 안에서 부른 경우를 대비해 마이크로태스크로 미룬다(락 보유 중 외부 작업 금지).
  queueMicrotask(() => {
    decorateMemory();
    notifyLocal();
  });
}

function installNaturalTriggers(): void {
  if (naturalTriggersInstalled) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  naturalTriggersInstalled = true;
  const wake = () => requestNaturalRetry(true);
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key !== null && event.key !== ACHIEVEMENTS_KEY) return;
    // 다른 탭의 커밋을 이 탭 뷰에 반영한다.
    computeView(false);
    wake();
    notifyLocal(true);
  });
  window.addEventListener('focus', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('online', wake);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) wake();
    });
  }
}

installNaturalTriggers();

export interface GrantResult {
  /** 이번 호출로 획득 **조건**을 새로 충족했는가(결과 화면 표시용). 저장 성공 여부가 아니다. */
  granted: boolean;
  /** 이번 호출로 지표가 갱신됐는가 */
  improved: boolean;
  unlock: AchievementUnlock;
  /** 영구 저장(localStorage) 완료 여부. 저장 대기·메모리 보관 중에는 false다. */
  saved: boolean;
  /** 'saved' | 'pending' | 'memory' — 저장 대기/완료/실패를 구분한다. */
  saveState: AchievementSaveState;
  pendingSave: boolean;
  storage: 'local' | 'memory';
}

function saveStateOf(view: AchievementsFile): AchievementSaveState {
  if (view.storage === 'memory') return 'memory';
  if (view.pendingSave) return 'pending';
  return 'saved';
}

/**
 * 업적 지급. 해당 전투 클리어 직후 1회만 호출한다(패배·중도 이탈·연습 모드 제외).
 * - 최초 1회만 `firstUnlockedAt` 확정
 * - 재획득은 지표가 더 좋을 때만 `metric` 갱신
 * - Web Locks 지원 환경: 지급은 큐에 넣고 업적 전용 락 안에서 최신 저장소와 ID별 병합해 저장한다.
 *   반환은 즉시이며(전투 루프·결과 화면 지연 0) `saveState`로 저장 대기/완료/실패를 정확히 알린다.
 * - Web Locks 미지원 환경: 기존 동기 저장(폴백) 그대로.
 */
export function grantAchievement(input: AchievementGrantInput): GrantResult {
  const view = computeView(true);
  const at = nowIso();
  const existing = view.unlocks.find((entry) => entry.id === input.id);

  let granted = false;
  let improved = false;
  let unlock: AchievementUnlock;
  if (existing) {
    improved = isBetterMetric(input.metric.key, input.metric.value, existing.metric.value);
    unlock = {
      ...existing,
      unlockedAt: at,
      difficulty: input.difficulty,
      metric: improved ? input.metric : existing.metric,
      run: input.run,
      firstUnlockedAt: existing.firstUnlockedAt,
    };
    if (!improved) {
      const state = saveStateOf(view);
      return { granted: false, improved: false, unlock, saved: state === 'saved', saveState: state, pendingSave: view.pendingSave, storage: view.storage };
    }
  } else {
    granted = true;
    unlock = {
      id: input.id,
      bossId: input.bossId,
      difficulty: input.difficulty,
      unlockedAt: at,
      firstUnlockedAt: at,
      metric: input.metric,
      run: input.run,
      schemaVersion: ACHIEVEMENTS_SCHEMA_VERSION,
    };
  }

  // 미지원 환경(구형 브라우저·Node 등): 기존 동기 read-merge-write 동작을 그대로 유지한다.
  if (isLegacySyncAllowed()) {
    const op: PendingGrantOp = { id: 0, type: 'grant', at, input };
    const { file: updated } = applyOpsToFile(view, [op]);
    const next = persist({ ...updated, updatedAt: at });
    const state: AchievementSaveState = next.storage === 'local' ? 'saved' : 'memory';
    return { granted, improved, unlock, saved: state === 'saved', saveState: state, pendingSave: false, storage: next.storage };
  }

  // Web Locks 지원(또는 상태 불명확) 환경: 지급을 큐에 넣어 락 안에서 최신 저장소에 병합·저장한다.
  // 락을 못 얻으면 잠금 없이 쓰지 않고 보류한다(fail-closed). 반환값은 기다리지 않은 로컬 낙관 뷰다.
  const op: PendingGrantOp = { id: ++opSeq, type: 'grant', at, input };
  pendingOps.push(op);
  pendingReason = pendingReason ?? 'lock';
  const { file: optimistic } = applyOpsToFile(view, [op]);
  memoryFile = {
    ...optimistic,
    storage: view.storage === 'memory' ? 'memory' : 'local',
    ...pendingFields(),
  };
  startDrainForWrite();
  const state: AchievementSaveState = memoryFile.storage === 'memory' ? 'memory' : 'pending';
  return {
    granted,
    improved,
    unlock,
    saved: false,
    saveState: state,
    pendingSave: true,
    storage: memoryFile.storage,
  };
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

/**
 * 업적 저장 상태가 바뀌면(커밋 완료·보류·다른 탭 저장) 구독자에게 알린다.
 * 결과 화면의 저장 대기/완료 표시와 타이틀 화면 갱신에 쓴다.
 */
export function subscribeAchievements(listener: (file: AchievementsFile) => void): () => void {
  installNaturalTriggers();
  localListeners.add(listener);
  return () => {
    localListeners.delete(listener);
  };
}

/** 테스트·진단용: 현재 등록된 업적 구독자 수(구독 중복 등록 검증용). */
export function getAchievementSubscriberCount(): number {
  return localListeners.size;
}

/** 테스트·재시작용: 메모리 캐시와 보류 큐를 비운다(저장된 값은 건드리지 않는다). */
export function resetAchievementCache(): void {
  memoryFile = null;
  warned = false;
  pendingOps = [];
  pendingReason = null;
  draining = false;
  retryAttempts = 0;
  retryExhausted = false;
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  lastDrainEndedAt = 0;
  lastNotifiedSnapshot = '';
  readBackupGeneration += 1;
  readBackupResultRaw = null;
  readBackupResultStatus = null;
  readBackupTarget = null;
  readBackupInFlight = false;
}
