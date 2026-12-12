/**
 * Void V2-05 차지 링 페이드 회귀 테스트 (연출 전용, GPT 승인 CMD "A").
 *
 * 실행: npm run test:void-fade
 *
 * 무엇을 고정하는가
 * 1. 페이드 스냅숏이 **차지 중에만** 생기고, `drawVoidCollapse`의 charge 분기와 같은 반경 공식을 쓴다.
 * 2. 스냅숏이 엔진 상태를 **전혀 바꾸지 않는다**(판정·타이머·탄환·통로 각도 불변).
 * 3. `drawVoidCollapseFade`가 12f 동안 알파를 1 → 0으로 줄이고, 링·안전 통로 4곳·점선을 함께 그린다.
 * 4. 차지→폭발 프레임과 탄환 생성 수가 알려진 값 그대로다(페이드가 판정에 새지 않았는지).
 * 5. 안전 통로 각도 상수(15도)와 통로 개수(4)가 그대로다.
 */
import {
  COLLAPSE_GAP_HALF_DEG,
  nextCollapseFade,
  COLLAPSE_GAP_HALF_RAD,
  VOID_COLLAPSE_CHARGE_FRAMES,
  VOID_COLLAPSE_FADE_FRAMES,
  createVoidEngine,
  snapshotVoidCollapseCharge,
  startVoidPattern,
  stepVoid,
  type VoidEngine,
} from '../src/game/voidBoss';
import { drawVoidCollapseFade } from '../src/game/voidRender';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function eq<T>(name: string, actual: T, expected: T): void {
  check(name, actual === expected, { actual, expected });
}

const PLAYER = { x: 240, y: 380 };

/** 차지를 시작한 엔진을 n프레임 진행한다(폭발 전까지만). */
function chargeEngine(frames: number): VoidEngine {
  const engine = createVoidEngine();
  startVoidPattern(engine, 'collapse', 'impossible', 1, PLAYER, {});
  for (let i = 0; i < frames; i += 1) stepVoid(engine, 'impossible', PLAYER, {});
  return engine;
}

/** 렌더 호출만 기록하는 가짜 2D 컨텍스트. */
function fakeCtx() {
  const calls: { op: string; args: unknown[] }[] = [];
  const ctx = {
    globalAlpha: 1,
    strokeStyle: '',
    lineWidth: 0,
    save() { calls.push({ op: 'save', args: [] }); },
    restore() { calls.push({ op: 'restore', args: [] }); },
    beginPath() { calls.push({ op: 'beginPath', args: [] }); },
    stroke() { calls.push({ op: 'stroke', args: [ctx.globalAlpha, ctx.strokeStyle, ctx.lineWidth] }); },
    arc(...args: unknown[]) { calls.push({ op: 'arc', args }); },
    setLineDash(dash: number[]) { calls.push({ op: 'setLineDash', args: [dash] }); },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, raw: ctx };
}

/* ── 1. 상수 ─────────────────────────────────────────────── */
eq('페이드 길이 12f', VOID_COLLAPSE_FADE_FRAMES, 12);
eq('차지 길이 120f 유지', VOID_COLLAPSE_CHARGE_FRAMES, 120);
eq('안전 통로 반각 15도 유지', COLLAPSE_GAP_HALF_DEG, 15);

/* ── 2. 차지 중이 아니면 스냅숏 없음 ─────────────────────── */
eq('idle 엔진은 스냅숏 null', snapshotVoidCollapseCharge(createVoidEngine()), null);

/* ── 3. 스냅숏 내용이 그리기 공식과 같다 ─────────────────── */
{
  const engine = chargeEngine(60); // 차지 60f 진행 → progress 0.5
  const c = engine.collapse;
  eq('스냅숏 시점 phase는 charge', c.phase, 'charge');
  const snap = snapshotVoidCollapseCharge(engine);
  check('차지 중이면 스냅숏이 생긴다', snap !== null);
  if (snap) {
    const progress = 1 - Math.max(0, c.charge) / VOID_COLLAPSE_CHARGE_FRAMES;
    const expectedRadius = c.startRadius - (c.startRadius - 42) * progress;
    eq('반경 공식이 drawVoidCollapse와 동일', snap.radius, expectedRadius);
    eq('중심 x 유지', snap.x, c.x);
    eq('중심 y 유지', snap.y, c.y);
    eq('안전 통로 4곳', snap.gaps.length, 4);
    eq('통로 각도 복사', snap.gaps.join(','), c.gaps.join(','));
    eq('타이머는 12f에서 시작', snap.timer, VOID_COLLAPSE_FADE_FRAMES);
    check('통로 배열은 복사본(원본과 다른 참조)', snap.gaps !== c.gaps);
  }
}

/* ── 4. 스냅숏은 엔진을 바꾸지 않는다 ────────────────────── */
{
  const engine = chargeEngine(90);
  const before = JSON.stringify(engine);
  const snap = snapshotVoidCollapseCharge(engine);
  const after = JSON.stringify(engine);
  check('엔진 상태가 스냅숏 전후 완전히 동일', before === after);
  check('차지 프레임·탄환 수 불변', engine.collapse.charge === JSON.parse(before).collapse.charge && engine.bullets.length === JSON.parse(before).bullets.length);
  if (snap) snap.timer = 0;
  check('스냅숏 타이머를 0으로 만들어도 엔진은 그대로', JSON.stringify(engine) === before);
}

/* ── 4-b. 중첩(덮어쓰기) 규칙 ─────────────────────────────── */
{
  // (a) 새 전환 시점에 새 엔진이 차지 중 → 새 링으로 교체되고 타이머가 12로 새로 시작한다.
  const running = snapshotVoidCollapseCharge(chargeEngine(40))!;
  const fading = { ...running, timer: 5 };
  const charged = chargeEngine(70);
  const replaced = nextCollapseFade(fading, charged);
  check('새 차지가 있으면 새 페이드로 교체', replaced !== null && replaced !== fading);
  if (replaced) {
    eq('교체된 페이드 타이머는 12f', replaced.timer, VOID_COLLAPSE_FADE_FRAMES);
    eq('교체된 반경은 새 엔진의 차지 반경', replaced.radius, snapshotVoidCollapseCharge(charged)!.radius);
  }

  // (b) 새 전환 시점에 새 엔진이 차지 아님 → 진행 중이던 페이드의 남은 시간이 보존된다.
  const idle = createVoidEngine();
  const kept = nextCollapseFade(fading, idle);
  check('새 차지가 없으면 기존 페이드 유지(참조 동일)', kept === fading);
  if (kept) eq('남은 시간 보존(5f)', kept.timer, 5);
  eq('페이드가 없고 새 차지도 없으면 null', nextCollapseFade(null, idle), null);
}

/* ── 5. 12f 알파 감쇠·모양 ───────────────────────────────── */
{
  const snap = snapshotVoidCollapseCharge(chargeEngine(60));
  if (!snap) throw new Error('스냅숏을 만들지 못했습니다');
  const alphas: number[] = [];
  for (let timer = VOID_COLLAPSE_FADE_FRAMES; timer > 0; timer -= 1) {
    const { ctx, calls, raw } = fakeCtx();
    drawVoidCollapseFade(ctx, { ...snap, timer }, 0);
    const strokes = calls.filter((call) => call.op === 'stroke');
    alphas.push(Number(raw.globalAlpha));
    if (timer === VOID_COLLAPSE_FADE_FRAMES) {
      eq('첫 프레임 알파 1', Number(raw.globalAlpha), 1);
      eq('링 1 + 통로 4 + 점선 1 = 선 6개', strokes.length, 6);
      check('통로 호가 4개 그려진다', calls.filter((call) => call.op === 'arc').length === 6);
      check('점선(setLineDash [6,8])이 쓰인다', JSON.stringify(calls.find((call) => call.op === 'setLineDash')?.args) === '[[6,8]]');
      eq('save/restore 짝', calls.filter((c) => c.op === 'save').length, 1);
    }
    if (timer === 6) check('6f 남았을 때 알파 0.5', Math.abs(Number(raw.globalAlpha) - 0.5) < 1e-9, raw.globalAlpha);
  }
  eq('알파 단계 수 12', alphas.length, 12);
  check('알파가 단조 감소', alphas.every((value, index) => index === 0 || value < alphas[index - 1]), alphas);
  check('마지막 알파 1/12', Math.abs(alphas[alphas.length - 1] - 1 / 12) < 1e-9, alphas[alphas.length - 1]);

  const { ctx, calls } = fakeCtx();
  drawVoidCollapseFade(ctx, { ...snap, timer: 0 }, 0);
  eq('타이머 0이면 아무것도 그리지 않는다', calls.length, 0);
}

/* ── 6. 판정 회귀: 차지→폭발 프레임·탄환 수 그대로 ───────── */
{
  const engine = createVoidEngine();
  startVoidPattern(engine, 'collapse', 'impossible', 1, PLAYER, {});
  let framesToBlast = 0;
  for (let i = 0; i < 400; i += 1) {
    stepVoid(engine, 'impossible', PLAYER, {});
    framesToBlast += 1;
    if (engine.collapse.phase === 'blast') break;
  }
  eq('차지 후 폭발까지 120f(문서·기존과 동일)', framesToBlast, 120);
  const waves = engine.bullets.filter((b) => b.kind === 'wave').length;
  const shards = engine.bullets.filter((b) => b.kind === 'shard').length;
  // 요청 28발(18 + 불가능 10) 중 통로 4곳(각 30도)에 걸리는 8발을 뺀 20발이 남는다.
  eq('파동 탄환 수 20 (요청 28 − 통로 4곳 제외)', waves, 20);
  eq('잔해 탄환 6발', shards, 6);
  eq('안전 통로 반각 라디안 유지', COLLAPSE_GAP_HALF_RAD, (15 * Math.PI) / 180);
  eq('폭발 중에도 통로 4곳 유지', engine.collapse.gaps.length, 4);
}

/* ── 결과 ───────────────────────────────────────────────── */
if (failures.length > 0) {
  console.log(`\n❌ 차지 링 페이드 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log(`✅ 차지 링 페이드 테스트 통과 ${passed}건`);
