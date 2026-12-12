/**
 * 인증 준비 모듈 (목표 3 · N3-01 GPT 확정 설계).
 *
 * **중요: DB 승인 전에는 어떤 네트워크 호출도 하지 않는다.**
 * `AUTH_ENABLED = false`인 동안 이 모듈의 함수는 세션을 만들지 않고 즉시 null/실패를 돌려준다.
 * 그래서 지금 라이브 게임은 예전과 똑같이 "게스트 + 로컬 기록"으로 동작한다.
 *
 * 켜는 순서(계획서 8장):
 *   1) Supabase 대시보드에서 익명 로그인 활성화
 *   2) A단계 마이그레이션 적용 (profiles · user_id · best_records)
 *   3) 이 파일의 AUTH_ENABLED를 true로 바꿔 배포
 *   4) 검증 후 BEST_SYNC_ENABLED를 true로 바꿔 최고 기록 업로드 시작
 *
 * 클라이언트 규칙(확정 설계):
 * - 로그인은 게임 시작의 필수 조건이 아니다. 실패해도 게임은 그대로 시작한다.
 * - 닉네임은 인증 정보가 아니라 프로필 정보다.
 * - 기록 소유권은 언제나 `auth.uid()`로 판정하고, 클라이언트가 보낸 user_id를 신뢰하지 않는다.
 */

import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import { pendingSyncEntries, markSynced } from './bestRecords';
import { validateNickname, type NicknameErrorCode } from './nickname';

/** 대시보드 익명 로그인 + A단계 마이그레이션 승인 전에는 false. */
export const AUTH_ENABLED = false;
/** `submit_best_record` RPC 배포·검증 전에는 false. */
export const BEST_SYNC_ENABLED = false;

export type AuthState = 'disabled' | 'unavailable' | 'signed-out' | 'anonymous' | 'linked';

export interface Profile {
  id: string;
  nickname: string;
  nicknameKey: string;
  createdAt: string;
  updatedAt: string;
}

export type SaveNicknameResult =
  | { ok: true; profile: Profile }
  | { ok: false; code: NicknameErrorCode | 'taken' | 'notSignedIn' | 'unavailable' | 'unknown'; message: string };

export type SyncResult = { uploaded: number; failed: number };

/** 닉네임 저장 실패 표시(순수 함수 결과). */
export type NicknameSaveError = { code: NicknameErrorCode | 'taken' | 'unavailable' | 'unknown'; message: string };

/** 동기화 1건의 시도 결과. `at`은 시도한 시각(성공 시 `syncedAt`으로 쓰인다). */
export interface SyncAttempt {
  syncId: string;
  ok: boolean;
  at: string;
}

/**
 * DB 오류 코드 → 사용자 문구. 네트워크 없는 순수 함수다.
 * 23505 = UNIQUE 위반(닉네임 중복), 23514 = CHECK 위반(길이·문자·금칙어).
 * 그 밖의 코드는 null을 돌려주고 호출한 쪽이 일반 실패 문구로 처리한다.
 */
export function nicknameSaveError(code: string | undefined): NicknameSaveError | null {
  if (code === '23505') return { code: 'taken', message: TAKEN_MESSAGE };
  if (code === '23514') return { code: 'invalidChars', message: INVALID_MESSAGE };
  return null;
}

/**
 * 동기화 시도 결과를 성공 목록·실패 수로 나눈다. 순수 함수다.
 * 성공한 항목만 `markSynced()`에 넘기고, 실패한 항목은 로컬에 그대로 남긴다.
 */
export function partitionSyncAttempts(attempts: SyncAttempt[]): {
  synced: { syncId: string; syncedAt: string }[];
  failed: number;
} {
  const synced = attempts.filter((attempt) => attempt.ok).map((attempt) => ({ syncId: attempt.syncId, syncedAt: attempt.at }));
  return { synced, failed: attempts.length - synced.length };
}

const TAKEN_MESSAGE = '이미 사용 중인 닉네임이에요. 다른 이름을 선택해 주세요.';
const UNAVAILABLE_MESSAGE = '닉네임을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
const INVALID_MESSAGE = '사용할 수 없는 닉네임이에요.';

// App 시작·기록 저장·닉네임 저장이 동시에 세션을 요청해도 익명 계정을 중복 생성하지 않는다.
let sessionPromise: Promise<Session | null> | null = null;

/** 인증 기능을 실제로 쓸 수 있는 상태인지(플래그 + Supabase 설정). */
export function isAuthAvailable(): boolean {
  return AUTH_ENABLED && supabase !== null;
}

/**
 * 사용자 객체 → 화면 상태. `enabled`는 테스트에서 플래그를 주입하기 위한 인자이며
 * 생략하면 실제 플래그(`AUTH_ENABLED`)를 쓴다(동작 동일). 순수 함수.
 */
export function authStateFrom(user: User | null | undefined, enabled: boolean = AUTH_ENABLED): AuthState {
  if (!enabled) return 'disabled';
  if (!supabase) return 'unavailable';
  if (!user) return 'signed-out';
  return user.is_anonymous ? 'anonymous' : 'linked';
}

/** 화면에 보여 줄 한 줄 상태 설명. */
export function authStateLabel(state: AuthState): string {
  switch (state) {
    case 'disabled':
      return '게스트 (로그인은 DB 승인 후 켜집니다)';
    case 'unavailable':
      return '게스트 (서버 연결 없음)';
    case 'signed-out':
      return '게스트 (익명 로그인 준비 중)';
    case 'anonymous':
      return '익명 계정으로 플레이 중';
    case 'linked':
      return '계정 연결됨';
    default:
      return '게스트';
  }
}

/**
 * 저장된 세션을 쓰거나, 없으면 익명 세션을 만든다.
 * 플래그가 꺼져 있거나 실패하면 null을 돌려주고 게임은 계속된다(던지지 않는다).
 */
export async function ensureSession(): Promise<Session | null> {
  if (!isAuthAvailable() || !supabase) return null;
  if (sessionPromise) return sessionPromise;

  sessionPromise = (async () => {
    try {
      const { data: current, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        console.warn(`[auth] 저장된 세션 확인 실패: ${sessionError.message}`);
        return null;
      }
      if (current.session) return current.session;

      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) {
        console.warn(`[auth] 익명 로그인 실패: ${error.message}`);
        return null;
      }
      return data.session;
    } catch (error) {
      console.warn('[auth] 세션 준비 실패', error);
      return null;
    }
  })();

  try {
    return await sessionPromise;
  } finally {
    sessionPromise = null;
  }
}

export async function getCurrentUser(): Promise<User | null> {
  if (!isAuthAvailable() || !supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

/** 내 프로필(닉네임). 없으면 null. */
export async function loadMyProfile(): Promise<Profile | null> {
  if (!isAuthAvailable() || !supabase) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, nickname, nickname_key, created_at, updated_at')
    .eq('id', user.id)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: data.id as string,
    nickname: data.nickname as string,
    nicknameKey: data.nickname_key as string,
    createdAt: data.created_at as string,
    updatedAt: data.updated_at as string,
  };
}

/**
 * 입력 중 중복 검사(편의 기능).
 * 공개 뷰 `public_profiles`를 쓴다 — `profiles`는 본인 행만 조회되기 때문이다.
 * 최종 판정은 저장 시 `profiles_nickname_key_uidx` UNIQUE 위반(23505)이다.
 */
export async function isNicknameTaken(raw: string): Promise<boolean> {
  if (!isAuthAvailable() || !supabase) return false;
  const check = validateNickname(raw);
  if (!check.ok) return false;
  const { data, error } = await supabase
    .from('public_profiles')
    .select('nickname_key')
    .eq('nickname_key', check.key)
    .limit(1);
  if (error) return false;
  return (data ?? []).length > 0;
}

/**
 * 닉네임 저장. 클라이언트 검증 → 서버 UNIQUE/CHECK가 최종 판정.
 * 이미 프로필이 있으면 UPDATE(닉네임 변경), 없으면 INSERT.
 */
export async function saveNickname(raw: string): Promise<SaveNicknameResult> {
  const check = validateNickname(raw);
  if (!check.ok) {
    return { ok: false, code: check.error ?? 'unknown', message: check.message ?? UNAVAILABLE_MESSAGE };
  }
  if (!isAuthAvailable() || !supabase) {
    return { ok: false, code: 'unavailable', message: UNAVAILABLE_MESSAGE };
  }
  const session = await ensureSession();
  if (!session) return { ok: false, code: 'notSignedIn', message: '로그인 상태가 아니에요. 잠시 후 다시 시도해 주세요.' };
  const user = await getCurrentUser();
  if (!user || user.id !== session.user.id) {
    return { ok: false, code: 'notSignedIn', message: '로그인 상태를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.' };
  }

  const existing = await loadMyProfile();
  const query = existing
    ? supabase
        .from('profiles')
        .update({ nickname: check.nickname, updated_at: new Date().toISOString() })
        .eq('id', user.id)
    : supabase.from('profiles').insert({ id: user.id, nickname: check.nickname });

  const { error } = await query;
  if (error) {
    const mapped = nicknameSaveError(error.code);
    if (mapped) return { ok: false, ...mapped };
    console.warn(`[auth] 닉네임 저장 실패: ${error.message}`);
    return { ok: false, code: 'unknown', message: UNAVAILABLE_MESSAGE };
  }

  const profile = await loadMyProfile();
  if (!profile) return { ok: false, code: 'unknown', message: UNAVAILABLE_MESSAGE };
  return { ok: true, profile };
}

/**
 * 아직 서버에 올리지 않은 로컬 최고 기록을 업로드한다.
 * 성공한 항목만 `markSynced()`로 표시하고, 실패한 항목은 로컬에 그대로 남긴다.
 */
export async function syncBestRecords(): Promise<SyncResult> {
  if (!BEST_SYNC_ENABLED || !isAuthAvailable() || !supabase) return { uploaded: 0, failed: 0 };

  const pending = pendingSyncEntries();
  if (pending.length === 0) return { uploaded: 0, failed: 0 };

  let user: User | null;
  try {
    user = await getCurrentUser();
  } catch (error) {
    console.warn('[auth] 동기화 계정 확인 실패', error);
    return { uploaded: 0, failed: pending.length };
  }
  if (!user) return { uploaded: 0, failed: pending.length };

  const attempts: SyncAttempt[] = [];
  for (const entry of pending) {
    let ok = false;
    try {
      const { error } = await supabase.rpc('submit_best_record', {
        p_boss_id: entry.bossId,
        p_mode: entry.mode,
        p_difficulty: entry.difficulty,
        p_metric: entry.metric,
        p_survival_ms: entry.survivalMs,
        p_cycle: entry.cycle,
        p_stage: entry.stage,
        p_hp_left: entry.hpLeft,
        p_outcome: entry.outcome,
        p_achieved_at: entry.achievedAt,
        p_sync_id: entry.syncId,
        p_schema_version: entry.schemaVersion,
      });
      ok = !error;
      if (error) console.warn(`[auth] 최고 기록 업로드 실패 (${entry.syncId}): ${error.message}`);
    } catch (error) {
      console.warn(`[auth] 최고 기록 업로드 요청 실패 (${entry.syncId})`, error);
    }
    attempts.push({ syncId: entry.syncId, ok, at: new Date().toISOString() });
  }

  const { synced, failed } = partitionSyncAttempts(attempts);
  if (synced.length > 0) markSynced(synced);
  return { uploaded: synced.length, failed };
}
