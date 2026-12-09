-- Add the boss identity to shared battle records.
-- Existing rows are treated as Chrono records for backward compatibility.
ALTER TABLE public.clock_tower_records
ADD COLUMN IF NOT EXISTS boss_id text NOT NULL DEFAULT 'chrono'
CHECK (boss_id IN ('chrono', 'gearknight'));
