// Mirror S5 — 격리 환경(PGlite = WASM Postgres) 드라이런
// 운영 Supabase 접촉 0. 로컬 메모리 DB에서 제약 전환 전/후 동작만 확인한다.
import { PGlite } from '@electric-sql/pglite';

const LEGACY = "check (boss_id in ('chrono','gearknight','void'))";
// 문서(DB_MIGRATION_PLAN.md §16)에 기록된 적용 제약과 같은 식
const FORMAT = "check (boss_id ~ '^[a-z][a-z0-9_]{0,31}$')";

const out = [];
const log = (k, v) => { out.push({ step: k, ...v }); };

const db = new PGlite();

async function insert(label, bossId) {
  try {
    await db.query(
      "insert into clock_tower_records (result, boss_id, maze_seconds, hp_left) values ('victory', $1, 42, 3)",
      [bossId]
    );
    return { label, bossId, ok: true };
  } catch (e) {
    return { label, bossId, ok: false, error: String(e.message).split('\n')[0] };
  }
}

// 1) 제약 전환 이전 상태(역사적: 3개 나열) 재현
await db.exec(`
  create table clock_tower_records (
    id bigserial primary key,
    result text not null check (result in ('victory','defeat')),
    boss_id text not null,
    maze_seconds int not null,
    hp_left int not null,
    created_at timestamptz not null default now(),
    constraint clock_tower_records_boss_id_check ${LEGACY}
  );
`);
const legacyResults = [];
legacyResults.push(await insert('legacy', 'chrono'));
legacyResults.push(await insert('legacy', 'void'));
legacyResults.push(await insert('legacy', 'mirror')); // 나열 제약에서는 실패해야 함
log('legacy_constraint', { constraint: LEGACY, results: legacyResults });

const before = await db.query('select count(*)::int as n from clock_tower_records');
log('rows_before_format_change', { rows: before.rows[0].n });

// 2) 형식 정규식 제약으로 교체 (2026-12-11 운영에 적용된 것과 같은 식)
await db.exec(`
  alter table clock_tower_records drop constraint clock_tower_records_boss_id_check;
  alter table clock_tower_records add constraint clock_tower_records_boss_id_check ${FORMAT};
`);
const after = await db.query('select count(*)::int as n from clock_tower_records');
log('rows_after_format_change', { rows: after.rows[0].n });

const formatResults = [];
for (const id of ['mirror', 'chrono', 'gearknight', 'void']) formatResults.push(await insert('format', id));
for (const bad of ['Mirror', 'mirror-1', 'mirror!', '1mirror', '_mirror', '', 'a'.repeat(33)]) {
  formatResults.push(await insert('format', bad));
}
log('format_constraint', { constraint: FORMAT, results: formatResults });

const def = await db.query(`
  select pg_get_constraintdef(oid) as def, convalidated
  from pg_constraint where conname = 'clock_tower_records_boss_id_check'
`);
log('constraint_definition', def.rows[0]);

const counts = await db.query('select boss_id, count(*)::int as n from clock_tower_records group by boss_id order by boss_id');
log('final_rows', counts.rows);

// 3) 판정 요약
const legacyMirror = legacyResults.find((r) => r.label === 'legacy' && r.bossId === 'mirror');
const formatMirror = formatResults.find((r) => r.label === 'format' && r.bossId === 'mirror');
const summary = {
  legacyRejectsMirror: legacyMirror.ok === false,
  formatAcceptsMirror: formatMirror.ok === true,
  invalidIdsRejected: formatResults.filter((r) => r.label === 'format' && !['mirror', 'chrono', 'gearknight', 'void'].includes(r.bossId)).every((r) => r.ok === false),
  rowsPreserved: before.rows[0].n === after.rows[0].n,
};
log('summary', summary);

console.log(JSON.stringify(out, null, 2));
await db.close();
if (!summary.formatAcceptsMirror || !summary.invalidIdsRejected || !summary.rowsPreserved) {
  console.error('DRY RUN FAILED');
  process.exit(1);
}
