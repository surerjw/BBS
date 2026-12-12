import { supabase } from './supabaseClient';
import { AUTH_ENABLED, ensureSession, getCurrentUser } from './auth';
import type { BossId } from '../game/types';

/**
 * Void 기록의 DB 저장 스위치.
 *
 * clock_tower_records.boss_id CHECK 제약이 chrono/gearknight/void를 허용하도록
 * 확장되었고, 2026-12-11 마이그레이션 및 기존 데이터 보존 검증이 완료되었다.
 * 일반/불가능 난이도의 Void 승리·패배 기록은 DB에 저장한다.
 * 무한 모드 및 연습 모드의 기록 정책은 기존 로컬 기록 흐름을 유지한다.
 */
export const VOID_DB_ENABLED = true;

export interface TowerRecord {
  result: 'victory' | 'defeat';
  boss_id: BossId;
  maze_seconds: number;
  hp_left: number;
  created_at: string;
}

export async function saveRecord(record: {
  result: 'victory' | 'defeat';
  boss_id: BossId;
  maze_seconds: number;
  hp_left: number;
}): Promise<void> {
  // 이중 안전장치: Void 저장은 명시적으로 활성화된 경우에만 허용한다.
  if (record.boss_id === 'void' && !VOID_DB_ENABLED) return;
  if (!supabase) throw new Error('Supabase environment variables are not configured.');

  // 인증을 켠 새 클라이언트는 본인 세션이 확인된 경우에만 소유자 기록을 저장한다.
  // 인증 플래그가 꺼진 구버전 동작은 user_id 없이 INSERT하여 A단계 호환성을 유지한다.
  let payload: typeof record & { user_id?: string };
  if (AUTH_ENABLED) {
    const session = await ensureSession();
    if (!session) throw new Error('Authenticated session is unavailable; record was not uploaded.');
    const user = await getCurrentUser();
    if (!user || user.id !== session.user.id) {
      throw new Error('Authenticated user could not be verified; record was not uploaded.');
    }
    payload = { ...record, user_id: user.id };
  } else {
    payload = record;
  }

  const { error } = await supabase.from('clock_tower_records').insert(payload);
  if (error) throw error;
}

export async function fetchRecords(limit = 8): Promise<TowerRecord[]> {
  if (!supabase) throw new Error('Supabase environment variables are not configured.');
  const { data, error } = await supabase
    .from('clock_tower_records')
    .select('result, boss_id, maze_seconds, hp_left, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as TowerRecord[];
}
