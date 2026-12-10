import { supabase } from './supabaseClient';
import type { BossId } from '../game/types';

/**
 * Void 기록의 DB 저장 스위치.
 *
 * `clock_tower_records.boss_id` CHECK 제약이 아직 'chrono','gearknight'만 허용하므로
 * (docs/DB_MIGRATION_PLAN.md, B-09) 승인 전에는 Void 기록을 DB에 쓰지 않는다.
 * 승인·마이그레이션·검증이 끝난 뒤 이 값을 true로 바꾸면 된다.
 * false인 동안 Void 기록은 로컬 bestRecords에만 남고, 게임 동작·화면에는 영향이 없다.
 */
export const VOID_DB_ENABLED = false;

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
  // 이중 안전장치: 호출부를 거르지 않고 여기서도 막는다.
  // 승인 전 Void 기록은 DB로 보내지 않는다(boss_id CHECK 미확장, B-09).
  if (record.boss_id === 'void' && !VOID_DB_ENABLED) return;
  if (!supabase) throw new Error('Supabase environment variables are not configured.');
  const { error } = await supabase.from('clock_tower_records').insert(record);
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
