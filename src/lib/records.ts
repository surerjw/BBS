import { supabase } from './supabaseClient';
import type { BossId } from '../game/types';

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
