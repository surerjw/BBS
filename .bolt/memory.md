# Project memory

## Product intent & audience

- Turn-based bullet hell boss battle game vs Chronos (시계탑 관리자), built in Vite + React.
- Korean-speaking user; responses/UI in Korean.
- Scope decision: maze game removed — boss battle only (user explicitly said "미로 게임은 없어도 돼").

## Brand personality & voice

- Clock-themed fantasy boss aesthetic: gold clock-face face, deep teal cape, rotating clock-hand weapon, orbiting gears.
- Korean game copy with a dramatic/lore-flavored tone (e.g., "시계탑의 관리자 크로노").

## Visual design & UX direction

- Square battle arena; player controls a heart via arrow keys / WASD (Touhou/undertale-style bullet hell feel).
- Title screen: game intro, recent battle records (persisted to database), controls guide, difficulty selection buttons (쉬움 / 보통 / 어려움).
- Heart count UI decrements on hit; damage indicators via heart loss.
- Warning-line telegraphs before strong sword slash attacks.

## Decisions, constraints & rationale

- Core loop: dodge during boss attack phase → 1 counterattack chance; 3 successful counters = win; 5 normal hits = loss.
- Red special bullets and warning-line long swords deal double damage.
- 4 attack patterns: clock-hand needles from sides, radial spread bullets, hourglass bullets, telegraphed slash.
- Hourglass bullets reworked per user feedback: split-phase (first half falls top→down, second half stops then rises bottom→up); homing reduced to a barely noticeable drift from stage 2+; bullet count reduced.
- Difficulty scales in 3 stages as boss takes damage (bullet speed + count); final stage adds a mixed "rage" attack.
- Prior global tuning ("아주 조금 낮추고 공격 시간 1.5배"): attack phase duration ×1.5, slightly reduced bullet speed, reduced bullet counts. Keep tuning conservative — user wants slight, not drastic, changes.
- Latest tuning: radial spread pattern speed raised very slightly (user requested "정말 살짝").
- Difficulty selection implemented as title-screen buttons only: 쉬움 (bullets 20% slower) / 보통 / 어려움 (20% faster); selected difficulty is passed into the battle. Buttons only — no deeper difficulty system changes.
- Battle records stored via database (migration applied after a failed earlier attempt).
- Battle engine separated from screen components, record saving, and title screen; unused scaffold code removed.
- Fixed a potential crash on screen transition immediately after victory.
- Stack per `.bolt/prompt`: React + Tailwind + lucide-react icons, `@/` path alias.

## Open questions & assumptions

- Exact database schema/table for battle records not yet confirmed in memory; verify persistence across sessions.
- Whether selected difficulty persists across sessions or defaults each visit — unclear.
- Whether the difficulty percentages also affect bullet counts or only speed — assumed speed only.
- Mobile/touch controls unaddressed (keyboard-only currently).