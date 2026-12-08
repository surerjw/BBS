/*
# Create clock tower clear records table (single-tenant, no auth)

1. New Tables
- `clock_tower_records`
  - `id` (uuid, primary key)
  - `result` (text, not null) - 'victory' or 'defeat'
  - `maze_seconds` (integer, not null) - seconds survived / battle duration
  - `hp_left` (integer, not null) - player HP remaining at the end
  - `created_at` (timestamptz, default now())
2. Security
- Enable RLS on `clock_tower_records`.
- Grant SELECT, INSERT to anon + authenticated.
- Policies allow anon + authenticated to read and insert records (shared data, no sign-in).
*/

CREATE TABLE IF NOT EXISTS clock_tower_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  result text NOT NULL CHECK (result IN ('victory', 'defeat')),
  maze_seconds integer NOT NULL DEFAULT 0,
  hp_left integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE clock_tower_records ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON clock_tower_records TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read records" ON clock_tower_records;
CREATE POLICY "Anyone can read records"
ON clock_tower_records FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can insert records" ON clock_tower_records;
CREATE POLICY "Anyone can insert records"
ON clock_tower_records FOR INSERT
TO anon, authenticated
WITH CHECK (result IN ('victory', 'defeat'));
