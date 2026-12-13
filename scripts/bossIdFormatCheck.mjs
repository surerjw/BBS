// Mirror S5 — boss_id 형식 정적 검증
// 운영 DB의 CHECK 제약(2026-12-11 `allow_future_boss_ids_by_format`)과 앱의 BossId 유니온을
// 같은 정규식으로 대조한다. DB 접속 없음. `node scripts/bossIdFormatCheck.mjs`
import { readFileSync } from 'node:fs';

const DB_ID_PATTERN = /^[a-z][a-z0-9_]{0,31}$/; // DB 제약과 같은 식 (PostgreSQL `~`)

const types = readFileSync(new URL('../src/game/types.ts', import.meta.url), 'utf8');
const unionLine = types.match(/export type BossId =([^;]+);/);
if (!unionLine) {
  console.error('BossId 유니온을 찾지 못했습니다.');
  process.exit(1);
}
const bossIds = [...unionLine[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

// DB에 이미 있는 값(역사적 나열 제약 시절 + 이후 저장된 값)
const historical = ['chrono', 'gearknight', 'void'];

const rows = [];
let failed = 0;
for (const id of [...new Set([...bossIds, ...historical])]) {
  const ok = DB_ID_PATTERN.test(id);
  if (!ok) failed += 1;
  rows.push({
    id,
    length: id.length,
    regexPass: ok,
    inAppType: bossIds.includes(id),
    note: id === 'mirror' ? 'S5에서 처음 저장되는 값' : '',
  });
}

// 정규식이 의도대로 거부하는지(경계 확인)
const rejects = ['Mirror', 'mirror-1', 'mirror!', '1mirror', '_mirror', '', 'a'.repeat(32) + 'b'];
const rejectRows = rejects.map((id) => ({ id: id === '' ? '(빈 문자열)' : id, regexPass: DB_ID_PATTERN.test(id) }));

console.log('== 앱 BossId ∪ 기존 저장값 ==');
console.table(rows);
console.log('== 거부되어야 하는 예 ==');
console.table(rejectRows);
const badRejects = rejectRows.filter((r) => r.regexPass);
const summary = {
  checked: rows.length,
  allAppIdsPass: rows.filter((r) => r.inAppType).every((r) => r.regexPass),
  failed,
  rejectsBehaving: badRejects.length === 0,
  mirrorPass: rows.find((r) => r.id === 'mirror')?.regexPass === true,
};
console.log(summary);
if (summary.failed > 0 || !summary.rejectsBehaving || !summary.mirrorPass) {
  console.error('형식 검증 실패');
  process.exit(1);
}
