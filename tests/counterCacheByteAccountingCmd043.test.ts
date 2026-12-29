/**
 * CMD-20261225-043 영구 회귀 테스트 — 반격 라벨 텍스트 스프라이트 캐시 바이트 계수 무결성(B4a).
 *
 * 대상: `src/game/counterTextSpriteCache.ts`
 * 실행: npm run test:counter-cache-byte-cmd043
 *
 * 16항 (CMD-043 P2 원문):
 *  T1  초기 빈 캐시 — 0 B
 *  T2  정상 스프라이트 저장 — 실제 크기만 증가
 *  T3  과대 스프라이트 정상 복사 — 미저장·계수 불변
 *  T4  과대 스프라이트 복사 실패 — 계수 0 B 유지(음수 금지)
 *  T5  기존 항목 보유 중 미저장 실패 — 기존 바이트 보존
 *  T6  신규 저장 항목 복사 실패 — 해당 크기만 차감
 *  T7  캐시 적중 항목 복사 실패 — 해당 크기만 차감
 *  T8  실패 키 재호출 — 중복 차감 없음
 *  T9  동일 키 제거 반복 — 추가 차감 없음
 *  T10 LRU 항목 퇴출 — 실제 제거 크기와 일치
 *  T11 바이트 상한 축소 — 올바른 퇴출·상한 준수
 *  T12 항목 수 상한 축소 — 기존 계약 유지
 *  T13 상한과 정확히 같은 크기 저장 — 정상
 *  T14 실패 이후 새로운 정상 항목 삽입 — 상한 검사 정상
 *  T15 캐시 초기화 — 바이트·항목 수 0
 *  T16 일시적 변환 후 복구 — CMD-040 계약 유지
 *  +  결정론적 혼합 연산 불변조건(stats.bytes >= 0 · stats.bytes == sum(stored) · stats.bytes <= maxBytes ·
 *     entries.size <= maxEntries · peakBytes >= stats.bytes)
 */
import {
  COUNTER_LABEL_CACHE_MAX_BYTES,
  COUNTER_LABEL_CACHE_MAX_ENTRIES,
  counterLabelTextCache,
  counterTimeTextCache,
  type CounterCachedTextOptions,
} from '../src/game/counterTextSpriteCache';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

// ── 가짜 캔버스 세계 (CMD-040 회귀 테스트와 동일 + metricsScale 확장) ───────────
type Mat = { a: number; b: number; c: number; d: number; e: number; f: number };
const IDENTITY: Mat = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const CTX_PROPS = [
  'font', 'textAlign', 'textBaseline', 'fillStyle', 'strokeStyle', 'shadowColor', 'shadowBlur',
  'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin',
] as const;

const BASE_METRICS = { width: 60, actualBoundingBoxLeft: 30, actualBoundingBoxRight: 30, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 };
const SHADOW_PAD = 16;

function spriteBytesForMetrics(scale: number, x = 240, y = 432): number {
  const left = BASE_METRICS.actualBoundingBoxLeft * scale;
  const right = BASE_METRICS.actualBoundingBoxRight * scale;
  const ascent = BASE_METRICS.actualBoundingBoxAscent * scale;
  const descent = BASE_METRICS.actualBoundingBoxDescent * scale;
  const sx = Math.max(0, Math.floor(x - left - SHADOW_PAD));
  const sy = Math.max(0, Math.floor(y - ascent - SHADOW_PAD));
  const ex = Math.min(480, Math.ceil(x + right + SHADOW_PAD));
  const ey = Math.min(480, Math.ceil(y + descent + SHADOW_PAD));
  return (ex - sx) * (ey - sy) * 4;
}
const SPRITE_BYTES = spriteBytesForMetrics(1); // 92×44×4 = 16,192 B
const OVERSIZED_BYTES = spriteBytesForMetrics(2); // 152×56×4 = 34,048 B

class World {
  createCanvasCalls = 0;
  offscreenCtxCalls = 0;
  offscreenDrawImageCalls = 0;
  mainDrawImageCalls = 0;
  mainDrawImageThrows = 0;
  getTransformCalls = 0;
  measureTextCalls = 0;
  fillTextCalls: string[] = [];
  failCreateCanvas = false;
  offscreenCtxMode: 'ok' | 'null' | 'throw' = 'ok';
  failGetTransform = false;
  failMainDrawImage = false;
  nonFiniteMetrics = false;
  metricsScale = 1;
  readonly main = makeMainCtx(this);

  use(): void {
    (globalThis as unknown as { document: unknown }).document = {
      createElement: (tag: string) => {
        if (tag !== 'canvas') throw new Error(`unexpected createElement(${tag})`);
        this.createCanvasCalls += 1;
        if (this.failCreateCanvas) throw new Error('inject: createElement canvas');
        const cv: Record<string, unknown> = { width: 0, height: 0, isOffscreen: true };
        cv.getContext = (type: string) => {
          if (type !== '2d') return null;
          this.offscreenCtxCalls += 1;
          if (this.offscreenCtxMode === 'throw') throw new Error('inject: offscreen getContext throw');
          if (this.offscreenCtxMode === 'null') return null;
          return {
            canvas: cv, font: '', textAlign: '', textBaseline: '', fillStyle: '', shadowColor: '', shadowBlur: 0,
            fillText: () => {},
            drawImage: () => { this.offscreenDrawImageCalls += 1; },
          };
        };
        return cv;
      },
    };
  }
}

function makeMainCtx(world: World): CanvasRenderingContext2D {
  const state: Record<string, unknown> = {
    font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', fillStyle: '#000000',
    strokeStyle: '#000000', shadowColor: 'rgba(0, 0, 0, 0)', shadowBlur: 0, globalAlpha: 1,
    lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
  };
  let m: Mat = { ...IDENTITY };
  const stack: Array<{ props: Record<string, unknown>; m: Mat }> = [];
  const ctx: Record<string, unknown> = {
    canvas: { width: 480, height: 480 },
    save() { const props: Record<string, unknown> = {}; for (const k of CTX_PROPS) props[k] = state[k]; stack.push({ props, m: { ...m } }); },
    restore() { const top = stack.pop(); if (!top) return; for (const k of CTX_PROPS) state[k] = top.props[k]; m = top.m; },
    translate(x: number, y: number) { m = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.a * x + m.c * y + m.e, f: m.b * x + m.d * y + m.f }; },
    rotate(rad: number) { const cos = Math.cos(rad); const sin = Math.sin(rad); m = { a: m.a * cos + m.c * sin, b: m.b * cos + m.d * sin, c: -m.a * sin + m.c * cos, d: -m.b * sin + m.d * cos, e: m.e, f: m.f }; },
    scale(sx: number, sy: number) { m = { a: m.a * sx, b: m.b * sx, c: m.c * sy, d: m.d * sy, e: m.e, f: m.f }; },
    setTransform(a: number, b: number, c: number, d: number, e: number, f: number) { m = { a, b, c, d, e, f }; },
    getTransform() { world.getTransformCalls += 1; if (world.failGetTransform) throw new Error('inject: getTransform throw'); return { ...m }; },
    measureText() {
      world.measureTextCalls += 1;
      const s = world.metricsScale;
      const metrics = {
        width: BASE_METRICS.width * s,
        actualBoundingBoxLeft: BASE_METRICS.actualBoundingBoxLeft * s,
        actualBoundingBoxRight: BASE_METRICS.actualBoundingBoxRight * s,
        actualBoundingBoxAscent: BASE_METRICS.actualBoundingBoxAscent * s,
        actualBoundingBoxDescent: BASE_METRICS.actualBoundingBoxDescent * s,
      };
      if (world.nonFiniteMetrics) return { ...metrics, actualBoundingBoxLeft: Number.NaN };
      return metrics;
    },
    fillText(text: string) { world.fillTextCalls.push(String(text)); },
    drawImage() { world.mainDrawImageCalls += 1; if (world.failMainDrawImage) { world.mainDrawImageThrows += 1; throw new Error('inject: main drawImage throw'); } },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, rect() {}, fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setLineDash() {},
    createLinearGradient() { return { addColorStop() {} }; }, createRadialGradient() { return { addColorStop() {} }; },
  };
  for (const k of CTX_PROPS) Object.defineProperty(ctx, k, { enumerable: true, get() { return state[k]; }, set(v: unknown) { state[k] = v; } });
  return ctx as unknown as CanvasRenderingContext2D;
}

const FONT = 'bold 12px ui-sans-serif, system-ui, sans-serif';
const SHADOW = 'rgba(2, 6, 23, 0.9)';
function options(over: Partial<CounterCachedTextOptions> = {}): CounterCachedTextOptions {
  return { text: '반격 타이밍', color: '#fde68a', x: 240, y: 432, font: FONT, align: 'center', shadowColor: SHADOW, shadowBlur: 6, ...over };
}
function colorOptions(i: number): CounterCachedTextOptions {
  return options({ color: `rgb(${20 + i * 7}, 160, ${80 + (i * 5) % 150})` });
}
function fresh(): { world: World; ctx: CanvasRenderingContext2D } {
  counterLabelTextCache.reset();
  counterLabelTextCache.setMaxEntries(COUNTER_LABEL_CACHE_MAX_ENTRIES);
  counterLabelTextCache.setMaxBytes(COUNTER_LABEL_CACHE_MAX_BYTES);
  const world = new World();
  world.use();
  return { world, ctx: world.main };
}
function shake(ctx: CanvasRenderingContext2D): void { ctx.translate(6, -4); }
function unshake(ctx: CanvasRenderingContext2D): void { ctx.setTransform(1, 0, 0, 1, 0, 0); }
function labelFills(world: World): number { return world.fillTextCalls.filter((t) => t === '반격 타이밍' || t === '지금이다!').length; }

// ── T1. 초기 빈 캐시 ──────────────────────────────────────────────────────────
{
  const { world } = fresh();
  const s = counterLabelTextCache.stats();
  check('T1 초기 빈 캐시: bytes 0·entries 0·peakBytes 0·상한 기본값(8개·512KiB)·음수 0', s.bytes === 0 && s.entries === 0 && s.peakBytes === 0 && s.maxEntries === 8 && s.maxBytes === 512 * 1024 && s.bytes >= 0 && world.mainDrawImageCalls === 0, s);
  equal('T1 스프라이트 기준 크기 16,192 B', SPRITE_BYTES, 16192);
}

// ── T2. 정상 스프라이트 저장 ──────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.draw(ctx, options());
  const s1 = counterLabelTextCache.stats();
  check('T2 정상 저장: bytes=16,192(실제 크기만)·entries 1·peakBytes=bytes·builds 1·failures 0·drawImage 1', s1.bytes === SPRITE_BYTES && s1.entries === 1 && s1.peakBytes === SPRITE_BYTES && s1.builds === 1 && s1.failures === 0 && world.mainDrawImageCalls === 1 && labelFills(world) === 0, s1);
  counterLabelTextCache.draw(ctx, options());
  const s2 = counterLabelTextCache.stats();
  check('T2 재사용: bytes 불변·hits 1·builds 1·peakBytes 불변', s2.bytes === SPRITE_BYTES && s2.hits === 1 && s2.builds === 1 && s2.peakBytes === SPRITE_BYTES && s2.entries === 1, s2);
}

// ── T3. 과대 스프라이트 정상 복사 ─────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.setMaxBytes(1000);
  counterLabelTextCache.draw(ctx, options());
  counterLabelTextCache.draw(ctx, options());
  const s = counterLabelTextCache.stats();
  check('T3 과대 스프라이트 정상 복사: 미저장(entries 0·bytes 0·peakBytes 0)·builds 2·failures 0·drawImage 2·fillText 0', s.entries === 0 && s.bytes === 0 && s.peakBytes === 0 && s.builds === 2 && s.failures === 0 && world.mainDrawImageCalls === 2 && labelFills(world) === 0, s);
}

// ── T4. 과대 스프라이트 복사 실패 ─────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.setMaxBytes(1000);
  world.failMainDrawImage = true;
  counterLabelTextCache.draw(ctx, options());
  const s = counterLabelTextCache.stats();
  check('T4 과대 스프라이트 복사 실패: 계수 0 B 유지(음수 0)·entries 0·peakBytes 0·failures 1·fallbacks 1·fillText 1', s.bytes === 0 && s.bytes >= 0 && s.entries === 0 && s.peakBytes === 0 && s.failures === 1 && s.fallbacks === 1 && s.builds === 1 && labelFills(world) === 1, s);
}

// ── T5. 기존 항목 보유 중 미저장 실패 ─────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.setMaxBytes(30000);
  counterLabelTextCache.draw(ctx, options({ color: '#fde68a' })); // 16,192 B 저장
  const before = counterLabelTextCache.stats();
  world.metricsScale = 2; // 34,048 B > 30,000 B → 미저장
  world.failMainDrawImage = true;
  counterLabelTextCache.draw(ctx, options({ color: '#a5f3fc' })); // 복사 실패
  const afterFail = counterLabelTextCache.stats();
  world.failMainDrawImage = false;
  world.metricsScale = 1;
  counterLabelTextCache.draw(ctx, options({ color: '#fde68a' })); // 기존 항목 재사용
  const afterHit = counterLabelTextCache.stats();
  check('T5 기존 항목 보유 중 미저장 실패: 기존 bytes 16,192 보존·entries 1·failures 1·음수 0', before.bytes === SPRITE_BYTES && afterFail.bytes === SPRITE_BYTES && afterFail.entries === 1 && afterFail.failures === 1 && afterFail.bytes >= 0, { before, afterFail });
  check('T5 실패 후 기존 항목 재사용 가능: hits 1·builds 2·기존 bytes 유지', afterHit.hits === 1 && afterHit.builds === 2 && afterHit.bytes === SPRITE_BYTES && afterHit.entries === 1, afterHit);
}

// ── T6. 신규 저장 항목 복사 실패 ──────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.draw(ctx, options({ color: '#fde68a' })); // A 저장 16,192 B
  const sA = counterLabelTextCache.stats();
  world.failMainDrawImage = true;
  counterLabelTextCache.draw(ctx, options({ color: '#a5f3fc' })); // B: store 후 복사 실패 → B만 제거
  const sFail = counterLabelTextCache.stats();
  world.failMainDrawImage = false;
  counterLabelTextCache.draw(ctx, options({ color: '#a5f3fc' })); // B 실패 키 → 폴백
  counterLabelTextCache.draw(ctx, options({ color: '#fde68a' })); // A 재사용
  const sEnd = counterLabelTextCache.stats();
  check('T6 신규 저장 항목 복사 실패: 해당 크기만 차감(A 16,192 유지·entries 1·peakBytes 32,384 보존)', sA.bytes === SPRITE_BYTES && sFail.bytes === SPRITE_BYTES && sFail.entries === 1 && sFail.peakBytes === 2 * SPRITE_BYTES && sFail.failures === 1, { sA, sFail });
  check('T6 이후 B는 실패 키 폴백·A는 재사용: builds 2·hits 1·bytes 16,192', sEnd.builds === 2 && sEnd.hits === 1 && sEnd.bytes === SPRITE_BYTES && sEnd.entries === 1 && labelFills(world) === 2, sEnd);
  // 빈 캐시에서 신규 저장 실패 → 0 B.
  const w2 = fresh();
  w2.world.failMainDrawImage = true;
  counterLabelTextCache.draw(w2.ctx, options());
  const sEmpty = counterLabelTextCache.stats();
  check('T6 빈 캐시 신규 저장 복사 실패: bytes 0·entries 0·peakBytes 16,192·failures 1', sEmpty.bytes === 0 && sEmpty.entries === 0 && sEmpty.peakBytes === SPRITE_BYTES && sEmpty.failures === 1, sEmpty);
}

// ── T7. 캐시 적중 항목 복사 실패 ──────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.draw(ctx, options({ color: '#fde68a' })); // A
  counterLabelTextCache.draw(ctx, options({ color: '#a5f3fc' })); // B
  const both = counterLabelTextCache.stats();
  world.failMainDrawImage = true;
  counterLabelTextCache.draw(ctx, options({ color: '#fde68a' })); // A 적중 중 복사 실패 → A만 제거
  const after = counterLabelTextCache.stats();
  world.failMainDrawImage = false;
  counterLabelTextCache.draw(ctx, options({ color: '#a5f3fc' })); // B 적중 정상
  counterLabelTextCache.draw(ctx, options({ color: '#fde68a' })); // A 실패 키 폴백
  const end = counterLabelTextCache.stats();
  check('T7 캐시 적중 항목 복사 실패: A만 차감(entries 1·bytes 16,192·hits 1·failures 1·peakBytes 32,384)', both.bytes === 2 * SPRITE_BYTES && after.bytes === SPRITE_BYTES && after.entries === 1 && after.hits === 1 && after.failures === 1 && after.peakBytes === 2 * SPRITE_BYTES, { both, after });
  check('T7 이후 B는 재사용·A는 실패 키: entries 1·bytes 16,192·hits 2·builds 2·fillText 2(A 적중 실패 1+A 폴백 1)', end.entries === 1 && end.bytes === SPRITE_BYTES && end.hits === 2 && end.builds === 2 && end.fallbacks === 2 && labelFills(world) === 2, end);
}

// ── T8. 실패 키 재호출 중복 차감 없음 ─────────────────────────────────────────
{
  // (a) 과대 스프라이트 복사 실패 키 재호출 5회 — 계수 0 유지.
  const w1 = fresh();
  counterLabelTextCache.setMaxBytes(1000);
  w1.world.failMainDrawImage = true;
  counterLabelTextCache.draw(w1.ctx, options());
  const first = counterLabelTextCache.stats();
  w1.world.failMainDrawImage = false;
  for (let i = 0; i < 5; i += 1) counterLabelTextCache.draw(w1.ctx, options());
  const s1 = counterLabelTextCache.stats();
  check('T8 과대 실패 키 재호출 5회: bytes 0 유지·failures 1·fallbacks 6·builds 1(재시도 0)', first.bytes === 0 && s1.bytes === 0 && s1.failures === 1 && s1.fallbacks === 6 && s1.builds === 1 && s1.entries === 0, { first, s1 });
  // (b) 보관 항목이 있는 상태에서 적중 실패 키 재호출 3회 — 기존 바이트 불변.
  const w2 = fresh();
  counterLabelTextCache.draw(w2.ctx, options({ color: '#fde68a' }));
  counterLabelTextCache.draw(w2.ctx, options({ color: '#a5f3fc' }));
  w2.world.failMainDrawImage = true;
  counterLabelTextCache.draw(w2.ctx, options({ color: '#fde68a' })); // A 적중 실패 제거
  const afterFail = counterLabelTextCache.stats();
  w2.world.failMainDrawImage = false;
  for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(w2.ctx, options({ color: '#fde68a' }));
  const s2 = counterLabelTextCache.stats();
  check('T8 적중 실패 키 재호출 3회: bytes 16,192 유지·entries 1·failures 1·추가 차감 0', afterFail.bytes === SPRITE_BYTES && s2.bytes === SPRITE_BYTES && s2.entries === 1 && s2.failures === 1 && s2.fallbacks === 4, { afterFail, s2 });
}

// ── T9. 동일 키 제거 반복 추가 차감 없음 ──────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.draw(ctx, options());
  const built = counterLabelTextCache.stats();
  world.failMainDrawImage = true;
  counterLabelTextCache.draw(ctx, options()); // 적중 실패 → 제거(bytes 0)
  const removed = counterLabelTextCache.stats();
  // 실패 키로 재호출 반복 + drawImage 실패 상태 유지 — 실패 키 경로는 제거를 다시 수행하지 않는다.
  for (let i = 0; i < 4; i += 1) counterLabelTextCache.draw(ctx, options());
  world.failMainDrawImage = false;
  counterLabelTextCache.draw(ctx, options());
  const end = counterLabelTextCache.stats();
  check('T9 동일 키 제거 반복: 최초 제거 후 bytes 0·이후 호출에도 추가 차감 0(음수 0)·entries 0·failures 1', built.bytes === SPRITE_BYTES && removed.bytes === 0 && end.bytes === 0 && end.entries === 0 && end.failures === 1 && end.fallbacks === 6 && end.bytes >= 0, { built, removed, end });
}

// ── T10. LRU 항목 퇴출 ────────────────────────────────────────────────────────
{
  const { ctx } = fresh();
  counterLabelTextCache.setMaxEntries(3);
  counterLabelTextCache.draw(ctx, colorOptions(0)); // A
  counterLabelTextCache.draw(ctx, colorOptions(1)); // B
  counterLabelTextCache.draw(ctx, colorOptions(2)); // C
  counterLabelTextCache.draw(ctx, colorOptions(0)); // A 적중 → 순서 B,C,A
  const s3 = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(3)); // D → B 퇴출
  const s4 = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(1)); // B 미스 → C 퇴출·B 재삽입
  const s5 = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(2)); // C 미스 → A 퇴출·C 재삽입
  const s6 = counterLabelTextCache.stats();
  // 지금 캐시: D,B,C (A 퇴출) — A는 미스, D는 적중이어야 한다.
  const buildsBefore = s6.builds;
  counterLabelTextCache.draw(ctx, colorOptions(3)); // D 적중
  const sHitD = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(0)); // A 미스(퇴출됨) → D 퇴출
  const sMissA = counterLabelTextCache.stats();
  check('T10 LRU 퇴출 실제 크기 일치: entries 3·bytes 48,576 유지·evictions 3(A·B·C 순서 확인)', s3.entries === 3 && s3.bytes === 3 * SPRITE_BYTES && s4.entries === 3 && s4.bytes === 3 * SPRITE_BYTES && s4.evictions === 1 && s5.entries === 3 && s5.bytes === 3 * SPRITE_BYTES && s5.evictions === 2 && s6.entries === 3 && s6.bytes === 3 * SPRITE_BYTES && s6.evictions === 3, { s3, s4, s5, s6 });
  check('T10 LRU 순서: D 적중(builds 불변·hits+1)·퇴출된 A 미스(builds+1·evictions 4·bytes 유지)', sHitD.builds === buildsBefore && sHitD.hits === s3.hits + 1 && sMissA.builds === buildsBefore + 1 && sMissA.evictions === 4 && sMissA.entries === 3 && sMissA.bytes === 3 * SPRITE_BYTES, { sHitD, sMissA });
}

// ── T11. 바이트 상한 축소 ─────────────────────────────────────────────────────
{
  const { ctx } = fresh();
  counterLabelTextCache.draw(ctx, colorOptions(0)); // A
  counterLabelTextCache.draw(ctx, colorOptions(1)); // B
  counterLabelTextCache.draw(ctx, colorOptions(2)); // C
  const before = counterLabelTextCache.stats();
  counterLabelTextCache.setMaxBytes(20000); // 48,576 → A·B 퇴출, C(16,192)만 유지
  const sShrink = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(3)); // D: C 퇴출 후 D 저장
  const sAfterD = counterLabelTextCache.stats();
  counterLabelTextCache.setMaxBytes(1000); // 16,192 → D 퇴출
  const sTiny = counterLabelTextCache.stats();
  check('T11 바이트 상한 축소: 20,000 B로 축소 시 entries 1·bytes 16,192·evictions +2·상한 준수', before.bytes === 3 * SPRITE_BYTES && sShrink.entries === 1 && sShrink.bytes === SPRITE_BYTES && sShrink.evictions === 2 && sShrink.bytes <= sShrink.maxBytes, { before, sShrink });
  check('T11 축소 후 삽입: C 퇴출·D 저장(entries 1·bytes 16,192·evictions 3)·1,000 B 축소 시 0 B(evictions 4)', sAfterD.entries === 1 && sAfterD.bytes === SPRITE_BYTES && sAfterD.evictions === 3 && sAfterD.bytes <= sAfterD.maxBytes && sTiny.entries === 0 && sTiny.bytes === 0 && sTiny.evictions === 4, { sAfterD, sTiny });
}

// ── T12. 항목 수 상한 축소 ────────────────────────────────────────────────────
{
  const { ctx } = fresh();
  for (let i = 0; i < 5; i += 1) counterLabelTextCache.draw(ctx, colorOptions(i)); // A~E
  const before = counterLabelTextCache.stats();
  counterLabelTextCache.setMaxEntries(2); // 최신 D·E만 유지
  const sShrink = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(1)); // B: 퇴출됨 → D 퇴출·B 삽입
  const sAfterB = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(4)); // E: 적중
  const sHitE = counterLabelTextCache.stats();
  check('T12 항목 수 상한 축소: 5→2 entries 2·bytes 32,384·evictions +3·maxEntries 2', before.entries === 5 && sShrink.entries === 2 && sShrink.bytes === 2 * SPRITE_BYTES && sShrink.evictions === before.evictions + 3 && sShrink.maxEntries === 2, { before, sShrink });
  check('T12 축소 후 계약 유지: B 삽입 시 D 퇴출(entries 2·bytes 32,384·evictions +4)·E 적중', sAfterB.entries === 2 && sAfterB.bytes === 2 * SPRITE_BYTES && sAfterB.evictions === before.evictions + 4 && sHitE.hits === sAfterB.hits + 1 && sHitE.entries === 2 && sHitE.bytes === 2 * SPRITE_BYTES, { sAfterB, sHitE });
}

// ── T13. 상한과 정확히 같은 크기 저장 ─────────────────────────────────────────
{
  const { ctx } = fresh();
  counterLabelTextCache.setMaxBytes(SPRITE_BYTES);
  counterLabelTextCache.draw(ctx, colorOptions(0));
  const s1 = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(0));
  const sHit = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, colorOptions(1)); // 정확히 같아도 두 번째는 첫 항목 퇴출 후 저장
  const s2 = counterLabelTextCache.stats();
  counterLabelTextCache.setMaxBytes(2 * SPRITE_BYTES);
  counterLabelTextCache.draw(ctx, colorOptions(0));
  const s3 = counterLabelTextCache.stats();
  check('T13 상한과 정확히 같은 크기(16,192 B) 저장 정상: entries 1·bytes 16,192·peakBytes 16,192·failures 0', s1.entries === 1 && s1.bytes === SPRITE_BYTES && s1.peakBytes === SPRITE_BYTES && s1.failures === 0 && sHit.hits === 1 && sHit.bytes === SPRITE_BYTES, { s1, sHit });
  check('T13 같은 크기 새 키: 퇴출 후 저장(entries 1·bytes 16,192·evictions 1)·상한 2배(32,384)에서 2항목 저장', s2.entries === 1 && s2.bytes === SPRITE_BYTES && s2.evictions === 1 && s3.entries === 2 && s3.bytes === 2 * SPRITE_BYTES && s3.bytes <= s3.maxBytes && s3.failures === 0, { s2, s3 });
}

// ── T14. 실패 이후 새로운 정상 항목 삽입 ──────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.setMaxBytes(30000);
  counterLabelTextCache.draw(ctx, options({ color: '#fde68a' })); // A 16,192 저장
  world.metricsScale = 2; // 34,048 > 30,000 미저장
  world.failMainDrawImage = true;
  counterLabelTextCache.draw(ctx, options({ color: '#a5f3fc' })); // 과대 복사 실패 → bytes 16,192 유지
  const afterFail = counterLabelTextCache.stats();
  world.metricsScale = 1;
  world.failMainDrawImage = false;
  counterLabelTextCache.draw(ctx, options({ color: '#86efac' })); // B 16,192: 상한 검사 → A 퇴출 후 B 저장
  const afterB = counterLabelTextCache.stats();
  counterLabelTextCache.draw(ctx, options({ color: '#86efac' })); // B 적중
  const hitB = counterLabelTextCache.stats();
  check('T14 과대 실패 후 새 정상 항목: bytes 16,192→상한 검사 정상(A 퇴출·B 저장·entries 1·evictions 1·bytes 16,192)', afterFail.bytes === SPRITE_BYTES && afterFail.entries === 1 && afterB.entries === 1 && afterB.bytes === SPRITE_BYTES && afterB.evictions === 1 && afterB.bytes <= afterB.maxBytes, { afterFail, afterB });
  check('T14 B 정상 적중: hits 1·builds 3·bytes 16,192', hitB.hits === 1 && hitB.bytes === SPRITE_BYTES && hitB.entries === 1, hitB);
  // 과대 실패(0 B) 뒤 상한을 정상 크기 이상으로 되돌리면 정상 저장.
  const w2 = fresh();
  counterLabelTextCache.setMaxBytes(1000);
  w2.world.failMainDrawImage = true;
  counterLabelTextCache.draw(w2.ctx, options());
  const sFail = counterLabelTextCache.stats();
  w2.world.failMainDrawImage = false;
  counterLabelTextCache.setMaxBytes(20000);
  counterLabelTextCache.draw(w2.ctx, options({ color: '#86efac' }));
  const sOk = counterLabelTextCache.stats();
  check('T14 과대 실패(0 B) 후 상한 복원·정상 삽입: entries 1·bytes 16,192·failures 1 유지', sFail.bytes === 0 && sOk.entries === 1 && sOk.bytes === SPRITE_BYTES && sOk.failures === 1 && sOk.bytes <= sOk.maxBytes, { sFail, sOk });
}

// ── T15. 캐시 초기화 ──────────────────────────────────────────────────────────
{
  const { ctx } = fresh();
  counterLabelTextCache.setMaxBytes(4096);
  counterLabelTextCache.setMaxEntries(3);
  counterLabelTextCache.draw(ctx, colorOptions(0));
  counterLabelTextCache.setMaxBytes(30000);
  counterLabelTextCache.draw(ctx, colorOptions(1));
  counterLabelTextCache.reset();
  const s = counterLabelTextCache.stats();
  check('T15 캐시 초기화: bytes 0·entries 0·peakBytes 0·builds/hits/misses/evictions/failures/fallbacks/transientFallbacks 0·상한(3·30,000) 보존', s.bytes === 0 && s.entries === 0 && s.peakBytes === 0 && s.builds === 0 && s.hits === 0 && s.misses === 0 && s.evictions === 0 && s.failures === 0 && s.fallbacks === 0 && s.transientFallbacks === 0 && s.maxEntries === 3 && s.maxBytes === 30000, s);
}

// ── T16. 일시적 변환 후 복구 (CMD-040 계약 유지) ─────────────────────────────
{
  const { world, ctx } = fresh();
  shake(ctx);
  for (let i = 0; i < 5; i += 1) counterLabelTextCache.draw(ctx, options()); // 최초 5프레임 흔들림
  const sShake = counterLabelTextCache.stats();
  const createsDuringShake = world.createCanvasCalls;
  unshake(ctx);
  for (let i = 0; i < 10; i += 1) counterLabelTextCache.draw(ctx, options());
  const sRec = counterLabelTextCache.stats();
  check('T16 최초 5프레임 흔들림: 폴백 5·transientFallbacks 5·생성 0·failures 0·bytes 0', sShake.transientFallbacks === 5 && sShake.fallbacks === 5 && sShake.builds === 0 && sShake.failures === 0 && sShake.bytes === 0 && sShake.entries === 0 && createsDuringShake === 0, { sShake, createsDuringShake });
  check('T16 항등 복귀 후 10프레임: 빌드 1·히트 9·entries 1·bytes 16,192·지속 폴백 0', sRec.builds === 1 && sRec.hits === 9 && sRec.entries === 1 && sRec.bytes === SPRITE_BYTES && sRec.failures === 0 && sRec.fallbacks === 5 && labelFills(world) === 5 && world.mainDrawImageCalls === 10, { sRec, draws: world.mainDrawImageCalls });
  // 기존 캐시는 흔들림 중 보존, 복귀 후 재사용.
  const w2 = fresh();
  counterLabelTextCache.draw(w2.ctx, options());
  const cached = counterLabelTextCache.stats();
  shake(w2.ctx);
  for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(w2.ctx, options());
  const mid = counterLabelTextCache.stats();
  unshake(w2.ctx);
  counterLabelTextCache.draw(w2.ctx, options());
  const end = counterLabelTextCache.stats();
  check('T16 기존 캐시 흔들림 보존: bytes 16,192 유지·transientFallbacks 3·failures 0·복귀 후 히트', cached.bytes === SPRITE_BYTES && mid.bytes === SPRITE_BYTES && mid.entries === 1 && mid.transientFallbacks === 3 && mid.failures === 0 && end.hits === 4 && end.bytes === SPRITE_BYTES && end.builds === 1, { cached, mid, end });
}

// ── 결정론적 혼합 연산 불변조건 ───────────────────────────────────────────────
{
  counterLabelTextCache.reset();
  counterLabelTextCache.setMaxEntries(COUNTER_LABEL_CACHE_MAX_ENTRIES);
  counterLabelTextCache.setMaxBytes(COUNTER_LABEL_CACHE_MAX_BYTES);
  const world = new World();
  world.use();
  const ctx = world.main;
  const POOL = 14;
  const SCALES = [1, 1.4, 2];
  const MAX_BYTES_LIST = [1000, 20000, 30000, 65536, 524288];
  const MAX_ENTRIES_LIST = [1, 2, 3, 5, 8];

  // 독립 모델: "실제로 캐시에 저장된 항목"과 그 바이트 합을 문서화된 계약대로 추적한다.
  let model = new Map<string, number>();
  let modelFailed = new Set<string>();
  let modelMaxEntries = COUNTER_LABEL_CACHE_MAX_ENTRIES;
  let modelMaxBytes = COUNTER_LABEL_CACHE_MAX_BYTES;
  let peak = 0;
  let seed = 0x5eed043;
  const rand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const modelSum = (): number => { let s = 0; for (const v of model.values()) s += v; return s; };
  const modelEvictOldest = (): void => { const k = model.keys().next().value as string | undefined; if (k !== undefined) model.delete(k); };

  let violations = 0;
  let ops = 0;
  let negativeBytesSeen = 0;
  let mismatches = 0;
  const recordViolation = (step: number, kind: string, detail: unknown): void => {
    violations += 1;
    if (violations <= 8) failures.push(`MIXED ${kind} @op ${step} — ${JSON.stringify(detail)}`);
  };

  for (let step = 0; step < 3000; step += 1) {
    const r = rand();
    const keyIdx = Math.floor(rand() * POOL);
    const opts = colorOptions(keyIdx);
    const key = `${opts.font}|${opts.align}|${opts.color}|${opts.shadowColor}|${opts.shadowBlur}|${opts.x}|${opts.y}|${opts.text}`;
    ops += 1;

    if (r < 0.58) {
      // draw (miss/hit) — 25% 확률로 drawImage 복사 실패 주입, 15% 확률로 과대 metrics scale.
      const scale = rand() < 0.15 ? SCALES[Math.floor(rand() * SCALES.length)] : 1;
      world.metricsScale = scale;
      const bytes = spriteBytesForMetrics(scale);
      const failCopy = rand() < 0.25;
      world.failMainDrawImage = failCopy;
      const wasStored = model.has(key);
      const wasFailed = !wasStored && modelFailed.has(key);
      counterLabelTextCache.draw(ctx, opts);
      world.failMainDrawImage = false;
      if (wasStored) {
        // 적중: touch → 맨 뒤로 이동.
        const prev = model.get(key)!;
        model.delete(key);
        model.set(key, prev);
        if (failCopy) { model.delete(key); modelFailed.add(key); }
      } else if (!wasFailed) {
        if (bytes <= modelMaxBytes) {
          while (model.size >= modelMaxEntries || modelSum() + bytes > modelMaxBytes) {
            if (model.size === 0) break;
            modelEvictOldest();
          }
          model.set(key, bytes);
          const sumNow = modelSum();
          if (sumNow > peak) peak = sumNow;
          if (failCopy) { model.delete(key); if (modelFailed.size < 32) modelFailed.add(key); }
        } else if (failCopy) {
          if (modelFailed.size < 32) modelFailed.add(key);
        }
      }
    } else if (r < 0.72) {
      modelMaxBytes = MAX_BYTES_LIST[Math.floor(rand() * MAX_BYTES_LIST.length)];
      counterLabelTextCache.setMaxBytes(modelMaxBytes);
      while (modelSum() > modelMaxBytes && model.size > 0) modelEvictOldest();
    } else if (r < 0.82) {
      modelMaxEntries = MAX_ENTRIES_LIST[Math.floor(rand() * MAX_ENTRIES_LIST.length)];
      counterLabelTextCache.setMaxEntries(modelMaxEntries);
      while (model.size > modelMaxEntries) modelEvictOldest();
    } else if (r < 0.88) {
      counterLabelTextCache.reset();
      model = new Map();
      modelFailed = new Set();
      peak = 0;
    } else if (r < 0.94) {
      // 일시적 비항등 변환: 계수 변화 없음(항목·실패 키 보존).
      world.metricsScale = 1;
      ctx.translate(6, -4);
      counterLabelTextCache.draw(ctx, opts);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      // 성공 복사 draw (실패 주입 없음) — 상한 변동 후 삽입 검사.
      world.metricsScale = 1;
      world.failMainDrawImage = false;
      const bytes = SPRITE_BYTES;
      const wasStored = model.has(key);
      const wasFailed = !wasStored && modelFailed.has(key);
      counterLabelTextCache.draw(ctx, opts);
      if (wasStored) {
        const prev = model.get(key)!; model.delete(key); model.set(key, prev);
      } else if (!wasFailed) {
        if (bytes <= modelMaxBytes) {
          while (model.size >= modelMaxEntries || modelSum() + bytes > modelMaxBytes) {
            if (model.size === 0) break;
            modelEvictOldest();
          }
          model.set(key, bytes);
          if (modelSum() > peak) peak = modelSum();
        }
      }
    }

    const s = counterLabelTextCache.stats();
    if (s.bytes < 0) { negativeBytesSeen += 1; recordViolation(step, 'negative bytes', s); }
    if (s.bytes !== modelSum()) { mismatches += 1; recordViolation(step, 'bytes != sum(stored)', { statsBytes: s.bytes, modelSum: modelSum(), entries: s.entries, modelSize: model.size }); }
    if (s.bytes > s.maxBytes) recordViolation(step, 'bytes > maxBytes', { bytes: s.bytes, maxBytes: s.maxBytes });
    if (s.entries > s.maxEntries) recordViolation(step, 'entries > maxEntries', { entries: s.entries, maxEntries: s.maxEntries });
    if (s.peakBytes < s.bytes) recordViolation(step, 'peakBytes < bytes', { peak: s.peakBytes, bytes: s.bytes });
  }
  check('혼합 연산 3,000회 불변조건: 음수 계수 0·bytes==sum(stored) 불일치 0·상한/항목/peak 위반 0', violations === 0 && negativeBytesSeen === 0 && mismatches === 0, { ops, violations, negativeBytesSeen, mismatches });
  check('혼합 연산 모델 일치: entries == model size·maxBytes/maxEntries 반영', counterLabelTextCache.stats().entries === model.size && counterLabelTextCache.stats().maxBytes === modelMaxBytes && counterLabelTextCache.stats().maxEntries === modelMaxEntries, { stats: counterLabelTextCache.stats(), modelSize: model.size, modelMaxBytes, modelMaxEntries });
}

// ── 시간 인스턴스 독립 확인 ───────────────────────────────────────────────────
{
  counterTimeTextCache.reset();
  const s = counterTimeTextCache.stats();
  check('시간 인스턴스 독립(초기화 상태): 라벨 캐시와 무관·bytes 0', s.bytes === 0 && s.entries === 0 && s.maxEntries === 1, s);
}

// ── 결과 ─────────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ counterCacheByteAccountingCmd043 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ counterCacheByteAccountingCmd043 테스트 ${passed}건 모두 통과`);
