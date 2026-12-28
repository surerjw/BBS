/**
 * CMD-20261225-040 영구 회귀 테스트 — 반격 라벨 텍스트 스프라이트 캐시 일시적 변환 실패 처리(후보 A).
 *
 * 대상: `src/game/counterTextSpriteCache.ts` (identity / transformed / unavailable 3상태 구분)
 * 실행: npm run test:counter-transform-cache-cmd040
 *
 * 14개 경계(CMD-040 P2 원문):
 *  T1  정상 최초 호출 — 빌드 1회, 이후 재사용
 *  T2  최초 1프레임 흔들림 — 복귀 직후 캐시 정상 생성
 *  T3  최초 5프레임 흔들림 — 지속 폴백 0
 *  T4  장시간 비항등 변환 — 캐시 생성 시도 폭주 0
 *  T5  일반 라벨('반격 타이밍') 최초 흔들림 — 정상 복귀 후 스프라이트 사용
 *  T6  완벽 라벨('지금이다!') 최초 흔들림 — 정상 복귀 후 스프라이트 사용(+ 라벨 전환)
 *  T7  정상 캐시 후 흔들림 — 기존 항목 보존 및 재사용
 *  T8  실제 캔버스 생성 실패 — 기존 실패 키 계약 유지(+ 측정 실패)
 *  T9  getContext() 실패 — 예외 전파·재시도 폭주 0
 *  T10 getTransform() 예외 — 안전한 폴백 유지(항등으로 간주하지 않음)
 *  T11 drawImage() 예외 — 상태 복원 및 캐시 정리(bytes/entries 정확)
 *  T12 실제 실패 키의 후속 변환 — 실패 키 임의 삭제 0
 *  T13 여러 보스 사용 — 다른 키에 영향 0
 *  T14 캐시 상한·퇴출 — 기존 상한과 정상 퇴출 유지(+ 실패 키 상한 32)
 */
import {
  COUNTER_LABEL_CACHE_MAX_BYTES,
  COUNTER_LABEL_CACHE_MAX_ENTRIES,
  counterLabelTextCache,
  counterTimeTextCache,
  type CounterCachedTextOptions,
} from '../src/game/counterTextSpriteCache';
import { drawCounterTiming, type CounterAccent } from '../src/game/counter';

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

// ── 가짜 캔버스 세계 ──────────────────────────────────────────────────────────
type Mat = { a: number; b: number; c: number; d: number; e: number; f: number };
const IDENTITY: Mat = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const CTX_PROPS = [
  'font', 'textAlign', 'textBaseline', 'fillStyle', 'strokeStyle', 'shadowColor', 'shadowBlur',
  'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin',
] as const;

type Metrics = { width: number; actualBoundingBoxLeft: number; actualBoundingBoxRight: number; actualBoundingBoxAscent: number; actualBoundingBoxDescent: number };
const METRICS: Metrics = { width: 60, actualBoundingBoxLeft: 30, actualBoundingBoxRight: 30, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 };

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

  readonly main = makeMainCtx(this);

  makeDoc(): { createElement: (tag: string) => unknown } {
    return {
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
            canvas: cv,
            font: '',
            textAlign: '',
            textBaseline: '',
            fillStyle: '',
            shadowColor: '',
            shadowBlur: 0,
            fillText: () => {},
            drawImage: () => { this.offscreenDrawImageCalls += 1; },
          };
        };
        return cv;
      },
    };
  }

  use(): void {
    (globalThis as unknown as { document: unknown }).document = this.makeDoc();
  }

}

function makeMainCtx(world: World): CanvasRenderingContext2D {
    const state: Record<string, unknown> = {
      font: '10px sans-serif',
      textAlign: 'start',
      textBaseline: 'alphabetic',
      fillStyle: '#000000',
      strokeStyle: '#000000',
      shadowColor: 'rgba(0, 0, 0, 0)',
      shadowBlur: 0,
      globalAlpha: 1,
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
    };
    let m: Mat = { ...IDENTITY };
    const stack: Array<{ props: Record<string, unknown>; m: Mat }> = [];
    const ctx: Record<string, unknown> = {
      canvas: { width: 480, height: 480 },
      save() {
        const props: Record<string, unknown> = {};
        for (const k of CTX_PROPS) props[k] = state[k];
        stack.push({ props, m: { ...m } });
      },
      restore() {
        const top = stack.pop();
        if (!top) return;
        for (const k of CTX_PROPS) state[k] = top.props[k];
        m = top.m;
      },
      translate(x: number, y: number) {
        m = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.a * x + m.c * y + m.e, f: m.b * x + m.d * y + m.f };
      },
      rotate(rad: number) {
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        m = {
          a: m.a * cos + m.c * sin,
          b: m.b * cos + m.d * sin,
          c: -m.a * sin + m.c * cos,
          d: -m.b * sin + m.d * cos,
          e: m.e,
          f: m.f,
        };
      },
      scale(sx: number, sy: number) {
        m = { a: m.a * sx, b: m.b * sx, c: m.c * sy, d: m.d * sy, e: m.e, f: m.f };
      },
      setTransform(a: number, b: number, c: number, d: number, e: number, f: number) {
        m = { a, b, c, d, e, f };
      },
      getTransform() {
        world.getTransformCalls += 1;
        if (world.failGetTransform) throw new Error('inject: getTransform throw');
        return { ...m };
      },
      measureText() {
        world.measureTextCalls += 1;
        if (world.nonFiniteMetrics) return { ...METRICS, actualBoundingBoxLeft: Number.NaN };
        return { ...METRICS };
      },
      fillText(text: string) {
        world.fillTextCalls.push(String(text));
      },
      drawImage() {
        world.mainDrawImageCalls += 1;
        if (world.failMainDrawImage) {
          world.mainDrawImageThrows += 1;
          throw new Error('inject: main drawImage throw');
        }
      },
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      arcTo() {},
      rect() {},
      fill() {},
      stroke() {},
      fillRect() {},
      strokeRect() {},
      clearRect() {},
      setLineDash() {},
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
    };
    for (const k of CTX_PROPS) {
      Object.defineProperty(ctx, k, {
        enumerable: true,
        get() { return state[k]; },
        set(v: unknown) { state[k] = v; },
      });
    }
    return ctx as unknown as CanvasRenderingContext2D;
}

const FONT = 'bold 12px ui-sans-serif, system-ui, sans-serif';
const SHADOW = 'rgba(2, 6, 23, 0.9)';

function options(over: Partial<CounterCachedTextOptions> = {}): CounterCachedTextOptions {
  return {
    text: '반격 타이밍',
    color: '#fde68a',
    x: 240,
    y: 432,
    font: FONT,
    align: 'center',
    shadowColor: SHADOW,
    shadowBlur: 6,
    ...over,
  };
}

const ACCENT: CounterAccent = { line: 'rgba(251, 191, 36, 0.9)', perfect: '#fef08a', label: '#fde68a' };
const TARGET = { x: 240, y: 108, radius: 52 };

function timing(ctx: CanvasRenderingContext2D, timer: number, tick: number, accent: CounterAccent = ACCENT): void {
  drawCounterTiming(ctx, { timer, tick, target: TARGET, accent });
}

function labelFills(world: World, text: string): number {
  return world.fillTextCalls.filter((t) => t === text).length;
}

function labelFillsTotal(world: World): number {
  return world.fillTextCalls.filter((t) => t === '반격 타이밍' || t === '지금이다!').length;
}

function fresh(): { world: World; ctx: CanvasRenderingContext2D } {
  counterLabelTextCache.reset();
  counterLabelTextCache.setMaxEntries(COUNTER_LABEL_CACHE_MAX_ENTRIES);
  counterLabelTextCache.setMaxBytes(COUNTER_LABEL_CACHE_MAX_BYTES);
  const world = new World();
  world.use();
  return { world, ctx: world.main };
}

function shake(ctx: CanvasRenderingContext2D): void {
  ctx.translate(6, -4);
}

function unshake(ctx: CanvasRenderingContext2D): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// ── T1. 정상 최초 호출 ────────────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.draw(ctx, options());
  const s1 = counterLabelTextCache.stats();
  equal('T1 최초 호출 빌드 1회', s1.builds, 1);
  equal('T1 최초 호출 drawImage 1회', world.mainDrawImageCalls, 1);
  equal('T1 최초 호출 라벨 fillText 0', labelFillsTotal(world), 0);
  equal('T1 최초 호출 entries 1', s1.entries, 1);
  check('T1 최초 호출 bytes 양수·peakBytes=bytes·failures 0', s1.bytes > 0 && s1.peakBytes === s1.bytes && s1.failures === 0, s1);
  for (let i = 0; i < 4; i += 1) counterLabelTextCache.draw(ctx, options());
  const s2 = counterLabelTextCache.stats();
  check('T1 이후 4회 재사용: builds 1·hits 4·misses 1·drawImage 5·fillText 0', s2.builds === 1 && s2.hits === 4 && s2.misses === 1 && world.mainDrawImageCalls === 5 && labelFillsTotal(world) === 0 && s2.transientFallbacks === 0 && s2.fallbacks === 0, { s2, draws: world.mainDrawImageCalls });
}

// ── T2. 최초 1프레임 흔들림 ───────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  shake(ctx);
  counterLabelTextCache.draw(ctx, options());
  const sShake = counterLabelTextCache.stats();
  check('T2 흔들림 1프레임: 벡터 폴백 1·빌드 시도 0·failures 0·실패 키 미등록(entries 0)', labelFillsTotal(world) === 1 && world.createCanvasCalls === 0 && sShake.builds === 0 && sShake.failures === 0 && sShake.entries === 0 && sShake.misses === 1 && sShake.transientFallbacks === 1 && sShake.fallbacks === 1, { sShake, creates: world.createCanvasCalls });
  unshake(ctx);
  counterLabelTextCache.draw(ctx, options());
  const sRecover = counterLabelTextCache.stats();
  check('T2 복귀 직후 캐시 정상 생성: builds 1·entries 1·failures 0·fillText 추가 0', sRecover.builds === 1 && sRecover.entries === 1 && sRecover.failures === 0 && labelFillsTotal(world) === 1 && world.mainDrawImageCalls === 1, { sRecover, fills: labelFillsTotal(world) });
  for (let i = 0; i < 4; i += 1) counterLabelTextCache.draw(ctx, options());
  const sEnd = counterLabelTextCache.stats();
  check('T2 복귀 후 4프레임 재사용: hits 4·builds 1·drawImage 5·지속 폴백 0', sEnd.hits === 4 && sEnd.builds === 1 && world.mainDrawImageCalls === 5 && labelFillsTotal(world) === 1 && sEnd.transientFallbacks === 1, sEnd);
}

// ── T3. 최초 5프레임 흔들림 ───────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  shake(ctx);
  for (let i = 0; i < 5; i += 1) counterLabelTextCache.draw(ctx, options());
  const sShake = counterLabelTextCache.stats();
  check('T3 흔들림 5프레임: 폴백 5·생성 시도 0·failures 0·transientFallbacks 5', labelFillsTotal(world) === 5 && world.createCanvasCalls === 0 && sShake.builds === 0 && sShake.failures === 0 && sShake.transientFallbacks === 5 && sShake.entries === 0, sShake);
  unshake(ctx);
  const fillsBefore = labelFillsTotal(world);
  for (let i = 0; i < 10; i += 1) counterLabelTextCache.draw(ctx, options());
  const sEnd = counterLabelTextCache.stats();
  check('T3 복귀 후 10프레임: 첫 프레임 빌드 1·이후 9 히트·지속 폴백 0', sEnd.builds === 1 && sEnd.hits === 9 && sEnd.entries === 1 && sEnd.failures === 0 && labelFillsTotal(world) === fillsBefore && world.mainDrawImageCalls === 10, { sEnd, fillsAdded: labelFillsTotal(world) - fillsBefore });
}

// ── T4. 장시간 비항등 변환 ────────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  shake(ctx);
  for (let i = 0; i < 600; i += 1) counterLabelTextCache.draw(ctx, options());
  const sLong = counterLabelTextCache.stats();
  check('T4 장시간 비항등 600프레임: 오프스크린 생성 시도 0·빌드 0·failures 0·transientFallbacks 600', world.createCanvasCalls === 0 && sLong.builds === 0 && sLong.failures === 0 && sLong.entries === 0 && sLong.transientFallbacks === 600 && labelFillsTotal(world) === 600, { sLong, creates: world.createCanvasCalls });
  unshake(ctx);
  for (let i = 0; i < 4; i += 1) counterLabelTextCache.draw(ctx, options());
  const sEnd = counterLabelTextCache.stats();
  check('T4 복귀: 빌드 1·히트 3·drawImage 4·추가 폴백 0', sEnd.builds === 1 && sEnd.hits === 3 && sEnd.entries === 1 && world.mainDrawImageCalls === 4 && labelFillsTotal(world) === 600, sEnd);
}

// ── T5. 일반 라벨 최초 흔들림 ─────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  shake(ctx);
  timing(ctx, 260, 0); // progress 0.037 → 일반 라벨 '반격 타이밍'
  const sShake = counterLabelTextCache.stats();
  check('T5 일반 라벨 최초 등장이 흔들림: 반격 타이밍 fillText 1·지금이다! 0·빌드 0·failures 0', labelFills(world, '반격 타이밍') === 1 && labelFills(world, '지금이다!') === 0 && world.createCanvasCalls === 0 && sShake.builds === 0 && sShake.failures === 0 && sShake.transientFallbacks === 1, { sShake, fills: world.fillTextCalls });
  unshake(ctx);
  for (let tick = 1; tick <= 4; tick += 1) timing(ctx, 260, tick);
  const sEnd = counterLabelTextCache.stats();
  check('T5 정상 복귀 후 스프라이트 사용: builds 1·entries 1·drawImage 4·반격 타이밍 추가 fillText 0', sEnd.builds === 1 && sEnd.entries === 1 && sEnd.hits === 3 && sEnd.failures === 0 && world.mainDrawImageCalls === 4 && labelFills(world, '반격 타이밍') === 1, { sEnd, fills: labelFills(world, '반격 타이밍'), draws: world.mainDrawImageCalls });
}

// ── T6. 완벽 라벨 최초 흔들림 + 라벨 전환 ─────────────────────────────────────
{
  const { world, ctx } = fresh();
  // 먼저 일반 라벨을 항등 상태에서 캐시(전환 전).
  timing(ctx, 150, 0); // progress 0.444 → 일반
  shake(ctx);
  timing(ctx, 100, 1); // progress 0.630 → 완벽 라벨 '지금이다!' 최초 등장이 흔들림
  const sShake = counterLabelTextCache.stats();
  check('T6 완벽 라벨 최초 등장이 흔들림: 지금이다! fillText 1·빌드 0(신규 키)·failures 0·기존 키 보존(entries 1)', labelFills(world, '지금이다!') === 1 && sShake.builds === 1 && sShake.failures === 0 && sShake.entries === 1 && sShake.transientFallbacks === 1 && sShake.misses === 2, { sShake, perfectFills: labelFills(world, '지금이다!') });
  unshake(ctx);
  for (let tick = 2; tick <= 4; tick += 1) timing(ctx, 100, tick);
  const sEnd = counterLabelTextCache.stats();
  check('T6 정상 복귀 후 지금이다! 스프라이트 사용: builds 2·entries 2·drawImage 4(일반 1+복귀 3)·지금이다! 추가 fillText 0', sEnd.builds === 2 && sEnd.entries === 2 && sEnd.hits === 2 && sEnd.failures === 0 && world.mainDrawImageCalls === 4 && labelFills(world, '지금이다!') === 1, { sEnd, perfectFills: labelFills(world, '지금이다!'), draws: world.mainDrawImageCalls });
  // 라벨 전환 비키: 일반(키1)·완벽(키2)이 각각 캐시되어 번갈아도 재빌드 0.
  const buildsBefore = sEnd.builds;
  for (const [timer, tick] of [[150, 5], [100, 6], [150, 7], [100, 8], [150, 9], [100, 10]] as Array<[number, number]>) timing(ctx, timer, tick);
  const sSwitch = counterLabelTextCache.stats();
  check('T6 일반↔완벽 라벨 전환 6프레임: 재빌드 0·drawImage 10·hits 8·failures 0', sSwitch.builds === buildsBefore && sSwitch.failures === 0 && world.mainDrawImageCalls === 10 && sSwitch.hits === 8 && sSwitch.entries === 2, { sSwitch, draws: world.mainDrawImageCalls });
}

// ── T7. 정상 캐시 후 흔들림 ────────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.draw(ctx, options());
  const built = counterLabelTextCache.stats();
  const bytesBefore = built.bytes;
  shake(ctx);
  for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(ctx, options());
  const sShake = counterLabelTextCache.stats();
  check('T7 정상 캐시 후 흔들림 3프레임: 기존 항목 보존(entries 1·bytes 불변)·재빌드 0·failures 0·drawImage 추가 0·hits 3·fillText 3', sShake.entries === 1 && sShake.bytes === bytesBefore && sShake.builds === 1 && sShake.failures === 0 && sShake.hits === 3 && sShake.transientFallbacks === 3 && sShake.fallbacks === 0 && world.mainDrawImageCalls === 1 && labelFillsTotal(world) === 3, { sShake, bytesBefore, draws: world.mainDrawImageCalls });
  unshake(ctx);
  for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(ctx, options());
  const sEnd = counterLabelTextCache.stats();
  check('T7 항등 복귀 후 재사용: builds 1·hits 6·drawImage 4·entries 1·bytes 불변·evictions 0', sEnd.builds === 1 && sEnd.hits === 6 && sEnd.entries === 1 && sEnd.bytes === bytesBefore && sEnd.peakBytes === bytesBefore && sEnd.evictions === 0 && world.mainDrawImageCalls === 4 && labelFillsTotal(world) === 3, { sEnd, draws: world.mainDrawImageCalls });
}

// ── T8. 실제 캔버스 생성 실패 ─────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  world.failCreateCanvas = true;
  for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(ctx, options());
  const s1 = counterLabelTextCache.stats();
  check('T8 createElement 실패: 예외 전파 0·failures 1·생성 시도 1회뿐·builds 0·entries 0·폴백 3', s1.failures === 1 && s1.builds === 0 && s1.entries === 0 && s1.misses === 1 && s1.fallbacks === 3 && world.createCanvasCalls === 1 && labelFillsTotal(world) === 3 && s1.transientFallbacks === 0, { s1, creates: world.createCanvasCalls });
  world.failCreateCanvas = false;
  for (let i = 0; i < 2; i += 1) counterLabelTextCache.draw(ctx, options());
  const s2 = counterLabelTextCache.stats();
  check('T8 실패 키 재시도 0(복구 후에도): createCanvas 1회 유지·builds 0·failures 1·폴백 5', world.createCanvasCalls === 1 && s2.builds === 0 && s2.failures === 1 && s2.fallbacks === 5 && labelFillsTotal(world) === 5, { s2, creates: world.createCanvasCalls });
  // 측정 실패(non-finite metrics)도 같은 실패 키 계약.
  world.nonFiniteMetrics = true;
  counterLabelTextCache.draw(ctx, options({ color: '#a5f3fc' }));
  counterLabelTextCache.draw(ctx, options({ color: '#a5f3fc' }));
  world.nonFiniteMetrics = false;
  const s3 = counterLabelTextCache.stats();
  check('T8 measureText 비유한: 실패 1회 등록 후 재시도 0(다른 키 격리)', s3.failures === 2 && s3.builds === 0 && s3.entries === 0 && world.createCanvasCalls === 1 && s3.fallbacks === 7 && labelFillsTotal(world) === 7, { s3, creates: world.createCanvasCalls });
}

// ── T9. getContext() 실패 ─────────────────────────────────────────────────────
{
  // (a) 오프스크린 getContext null
  {
    const { world, ctx } = fresh();
    world.offscreenCtxMode = 'null';
    counterLabelTextCache.draw(ctx, options());
    for (let i = 0; i < 4; i += 1) counterLabelTextCache.draw(ctx, options());
    const s = counterLabelTextCache.stats();
    check('T9a 오프스크린 getContext null: 예외 0·실패 1회 등록·재시도 0(getContext 1회·createCanvas 1회)·폴백 5', s.failures === 1 && s.builds === 0 && s.entries === 0 && s.fallbacks === 5 && world.offscreenCtxCalls === 1 && world.createCanvasCalls === 1 && labelFillsTotal(world) === 5 && s.transientFallbacks === 0, { s, ctxCalls: world.offscreenCtxCalls, creates: world.createCanvasCalls });
  }
  // (b) 오프스크린 getContext throw
  {
    const { world, ctx } = fresh();
    world.offscreenCtxMode = 'throw';
    counterLabelTextCache.draw(ctx, options());
    for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(ctx, options());
    const s = counterLabelTextCache.stats();
    check('T9b 오프스크린 getContext throw: 예외 전파 0·실패 1회 등록·재시도 0(getContext 1회)·폴백 4', s.failures === 1 && s.builds === 0 && s.entries === 0 && s.fallbacks === 4 && world.offscreenCtxCalls === 1 && world.createCanvasCalls === 1 && labelFillsTotal(world) === 4, { s, ctxCalls: world.offscreenCtxCalls });
  }
}

// ── T10. getTransform() 예외 ──────────────────────────────────────────────────
{
  // (a) 최초 호출부터 예외 → 항등으로 간주하지 않고 실패 키 등록(재시도 0).
  {
    const { world, ctx } = fresh();
    world.failGetTransform = true;
    for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(ctx, options());
    world.failGetTransform = false; // API 복구 후에도 기존 실패 키 계약: 재시도 없음
    for (let i = 0; i < 2; i += 1) counterLabelTextCache.draw(ctx, options());
    const s = counterLabelTextCache.stats();
    check('T10a getTransform 예외: 예외 전파 0·failures 1·생성 시도 0·builds 0·entries 0·복구 후 재시도 0·폴백 5', s.failures === 1 && s.builds === 0 && s.entries === 0 && world.createCanvasCalls === 0 && world.getTransformCalls === 1 && s.fallbacks === 5 && labelFillsTotal(world) === 5 && s.transientFallbacks === 0, { s, getTransformCalls: world.getTransformCalls, creates: world.createCanvasCalls });
  }
  // (b) 캐시 적중 중 getTransform 예외 → drawImage 미사용·항목 보존·상태 유지, 복구 후 다시 drawImage.
  {
    const { world, ctx } = fresh();
    counterLabelTextCache.draw(ctx, options());
    world.failGetTransform = true;
    counterLabelTextCache.draw(ctx, options());
    const sMid = counterLabelTextCache.stats();
    check('T10b 적중 중 getTransform 예외: drawImage 미사용(1회 유지)·fillText 1·entries 1·failures 0·transientFallbacks 0', world.mainDrawImageCalls === 1 && labelFillsTotal(world) === 1 && sMid.entries === 1 && sMid.failures === 0 && sMid.builds === 1 && sMid.hits === 1 && sMid.transientFallbacks === 0, { sMid, draws: world.mainDrawImageCalls });
    world.failGetTransform = false;
    counterLabelTextCache.draw(ctx, options());
    const sEnd = counterLabelTextCache.stats();
    check('T10b API 복구 후 같은 항목으로 drawImage 재개: draws 2·hits 2·entries 1·failures 0', world.mainDrawImageCalls === 2 && sEnd.hits === 2 && sEnd.entries === 1 && sEnd.failures === 0 && labelFillsTotal(world) === 1, { sEnd, draws: world.mainDrawImageCalls });
  }
}

// ── T11. drawImage() 예외 ─────────────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  counterLabelTextCache.draw(ctx, options());
  const built = counterLabelTextCache.stats();
  const bytes = built.bytes;
  world.failMainDrawImage = true;
  counterLabelTextCache.draw(ctx, options());
  const sAfter = counterLabelTextCache.stats();
  check('T11 메인 drawImage 예외: 상태 복원(shadowBlur 6)·예외 전파 0·실패 키 등록·항목 삭제(entries 0·bytes 0)·peakBytes 보존', ctx.shadowBlur === 6 && sAfter.failures === 1 && sAfter.entries === 0 && sAfter.bytes === 0 && sAfter.peakBytes === bytes && sAfter.hits === 1 && sAfter.fallbacks === 1 && sAfter.builds === 1 && world.mainDrawImageThrows === 1 && labelFillsTotal(world) === 1, { sAfter, shadowBlur: ctx.shadowBlur, bytes, throws: world.mainDrawImageThrows });
  world.failMainDrawImage = false;
  for (let i = 0; i < 2; i += 1) counterLabelTextCache.draw(ctx, options());
  const sEnd = counterLabelTextCache.stats();
  check('T11 이후 실패 키 폴백 2회: 재시도 0(drawImage 2회 유지)·entries 0·bytes 0·failures 1·폴백 3', world.mainDrawImageCalls === 2 && sEnd.builds === 1 && sEnd.failures === 1 && sEnd.entries === 0 && sEnd.bytes === 0 && sEnd.fallbacks === 3 && labelFillsTotal(world) === 3, { sEnd, draws: world.mainDrawImageCalls });
}

// ── T12. 실제 실패 키의 후속 변환 ─────────────────────────────────────────────
{
  const { world, ctx } = fresh();
  world.failCreateCanvas = true;
  counterLabelTextCache.draw(ctx, options());
  const sFail = counterLabelTextCache.stats();
  world.failCreateCanvas = false;
  shake(ctx);
  for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(ctx, options());
  unshake(ctx);
  for (let i = 0; i < 3; i += 1) counterLabelTextCache.draw(ctx, options());
  const sEnd = counterLabelTextCache.stats();
  check('T12 실제 실패 키는 흔들림·복귀 후에도 삭제 0: failures 1·builds 0·entries 0·생성 시도 1회·폴백 7', sFail.failures === 1 && sEnd.failures === 1 && sEnd.builds === 0 && sEnd.entries === 0 && world.createCanvasCalls === 1 && sEnd.fallbacks === 7 && labelFillsTotal(world) === 7 && sEnd.transientFallbacks === 0, { sFail, sEnd, creates: world.createCanvasCalls });
  // getTransform 예외로 등록된 실패 키도 흔들림에서 초기화되지 않는다.
  const w2 = fresh();
  w2.world.failGetTransform = true;
  counterLabelTextCache.draw(w2.ctx, options({ color: '#5eead4' }));
  w2.world.failGetTransform = false;
  shake(w2.ctx);
  counterLabelTextCache.draw(w2.ctx, options({ color: '#5eead4' }));
  unshake(w2.ctx);
  counterLabelTextCache.draw(w2.ctx, options({ color: '#5eead4' }));
  const s2 = counterLabelTextCache.stats();
  check('T12 unavailable 실패 키도 후속 흔들림에 삭제 0: failures 1·builds 0·entries 0·생성 시도 0', s2.failures === 1 && s2.builds === 0 && s2.entries === 0 && w2.world.createCanvasCalls === 0 && s2.fallbacks === 3 && s2.transientFallbacks === 0, s2);
}

// ── T13. 여러 보스 사용 ───────────────────────────────────────────────────────
const BOSS_ACCENTS: Array<{ name: string; accent: CounterAccent; target: { x: number; y: number; radius: number } }> = [
  { name: 'chrono', accent: { line: 'rgba(251, 191, 36, 0.9)', perfect: '#fef08a', label: '#fde68a' }, target: { x: 240, y: 108, radius: 52 } },
  { name: 'gearknight', accent: { line: 'rgba(148, 163, 184, 0.95)', perfect: '#67e8f9', label: '#a5f3fc' }, target: { x: 240, y: 120, radius: 64 } },
  { name: 'void', accent: { line: 'rgba(148, 163, 184, 0.95)', perfect: '#c4b5fd', label: '#ddd6fe' }, target: { x: 240, y: 130, radius: 64 } },
  { name: 'mirror', accent: { line: 'rgba(148, 163, 184, 0.95)', perfect: '#5eead4', label: '#ccfbf1' }, target: { x: 240, y: 120, radius: 62 } },
];
function bossTiming(ctx: CanvasRenderingContext2D, bossIndex: number, timer: number, tick: number): void {
  const b = BOSS_ACCENTS[bossIndex];
  drawCounterTiming(ctx, { timer, tick, target: b.target, accent: b.accent });
}
{
  // (a) 한 보스의 최초 흔들림은 그 보스 키만 일시 폴백 → 복귀 후 4보스 8키 전부 정상 빌드·재사용.
  const { world, ctx } = fresh();
  shake(ctx);
  bossTiming(ctx, 1, 260, 0); // gearknight 일반 라벨 최초 흔들림
  unshake(ctx);
  for (let b = 0; b < 4; b += 1) {
    bossTiming(ctx, b, 260, 1);
    bossTiming(ctx, b, 100, 2);
    bossTiming(ctx, b, 260, 3);
    bossTiming(ctx, b, 100, 4);
  }
  const s = counterLabelTextCache.stats();
  check('T13a 4보스 8키 전부 빌드·재사용(builds 8·entries 8·failures 0·transientFallbacks 1·drawImage 16)', s.builds === 8 && s.entries === 8 && s.failures === 0 && s.transientFallbacks === 1 && s.hits === 8 && world.mainDrawImageCalls === 16 && labelFillsTotal(world) === 1, { s, draws: world.mainDrawImageCalls, fills: labelFillsTotal(world) });
  // (b) 크로노 일반 라벨만 실제 실패 → 다른 3보스 6키 + 크로노 완벽 라벨은 영향 0.
  const w2 = fresh();
  w2.world.failCreateCanvas = true;
  bossTiming(w2.ctx, 0, 260, 0); // chrono 일반 라벨 실패 등록
  w2.world.failCreateCanvas = false;
  for (let b = 0; b < 4; b += 1) {
    for (let k = 0; k < 3; k += 1) bossTiming(w2.ctx, b, 260, k + 1);
    for (let k = 0; k < 3; k += 1) bossTiming(w2.ctx, b, 100, k + 4);
  }
  const s2 = counterLabelTextCache.stats();
  check('T13b 크로노 일반 라벨 실패가 다른 키에 영향 0: builds 7·entries 7·failures 1·drawImage 21(7키×3)·폴백은 크로노 일반 4회뿐', s2.builds === 7 && s2.entries === 7 && s2.failures === 1 && s2.hits === 14 && w2.world.mainDrawImageCalls === 21 && labelFillsTotal(w2.world) === 4 && w2.world.createCanvasCalls === 15, { s2, draws: w2.world.mainDrawImageCalls, fills: labelFillsTotal(w2.world), creates: w2.world.createCanvasCalls });
}

// ── T14. 캐시 상한·퇴출 ───────────────────────────────────────────────────────
{
  const { ctx } = fresh();
  let maxEntries = 0;
  let maxBytes = 0;
  let maxPeak = 0;
  for (let i = 0; i < 14; i += 1) {
    counterLabelTextCache.draw(ctx, options({ color: `rgb(${30 + i * 10}, 200, 120)` }));
    const s = counterLabelTextCache.stats();
    maxEntries = Math.max(maxEntries, s.entries);
    maxBytes = Math.max(maxBytes, s.bytes);
    maxPeak = Math.max(maxPeak, s.peakBytes);
  }
  const s14 = counterLabelTextCache.stats();
  check('T14a 합성 색 14종: entries 8(상한)·evictions 6·builds 14·maxEntries≤8·bytes/peak≤512KiB·failures 0', s14.entries === 8 && s14.evictions === 6 && s14.builds === 14 && maxEntries <= 8 && maxBytes <= COUNTER_LABEL_CACHE_MAX_BYTES && maxPeak <= COUNTER_LABEL_CACHE_MAX_BYTES && s14.failures === 0, { s14, maxEntries, maxBytes, maxPeak });
  // 퇴출된 첫 색 재호출 → 재빌드 1
  counterLabelTextCache.draw(ctx, options({ color: 'rgb(30, 200, 120)' }));
  const sRebuild = counterLabelTextCache.stats();
  check('T14b LRU 퇴출 항목 재사용 시 재빌드 1·entries 8 유지', sRebuild.builds === 15 && sRebuild.entries === 8 && sRebuild.evictions === 7, sRebuild);
  // 단일 스프라이트 > maxBytes: 캐시하지 않지만 실패 아님(매 호출 생성·drawImage 정상).
  const w2 = fresh();
  counterLabelTextCache.setMaxBytes(1000);
  counterLabelTextCache.draw(w2.ctx, options());
  counterLabelTextCache.draw(w2.ctx, options());
  const sTiny = counterLabelTextCache.stats();
  check('T14c 단일 스프라이트 > maxBytes: 캐시 미저장(entries 0·bytes 0)·builds 2·failures 0·drawImage 2·fillText 0', sTiny.entries === 0 && sTiny.bytes === 0 && sTiny.builds === 2 && sTiny.failures === 0 && w2.world.mainDrawImageCalls === 2 && labelFillsTotal(w2.world) === 0, { sTiny, draws: w2.world.mainDrawImageCalls });
  counterLabelTextCache.setMaxBytes(COUNTER_LABEL_CACHE_MAX_BYTES);
  // setMaxEntries 축소 시 즉시 퇴출.
  const w3 = fresh();
  for (let i = 0; i < 5; i += 1) counterLabelTextCache.draw(w3.ctx, options({ color: `rgb(${40 + i * 10}, 120, 220)` }));
  counterLabelTextCache.setMaxEntries(3);
  const sShrink = counterLabelTextCache.stats();
  check('T14d setMaxEntries(3): 즉시 entries 3·evictions +2·bytes 추적 정확(>0)', sShrink.entries === 3 && sShrink.evictions >= 2 && sShrink.bytes > 0, sShrink);
  counterLabelTextCache.setMaxEntries(COUNTER_LABEL_CACHE_MAX_ENTRIES);
  // 실패 키 상한 32: 40개 서로 다른 키 실패 후 33번째 키부터는 등록되지 않아 복구 후 재시도 가능.
  const w4 = fresh();
  w4.world.failCreateCanvas = true;
  for (let i = 0; i < 40; i += 1) counterLabelTextCache.draw(w4.ctx, options({ color: `rgb(${20 + i * 5}, 60, 90)` }));
  const s40 = counterLabelTextCache.stats();
  w4.world.failCreateCanvas = false;
  const createsAfter40 = w4.world.createCanvasCalls;
  counterLabelTextCache.draw(w4.ctx, options({ color: 'rgb(20, 60, 90)' })); // 1번 키(등록됨) → 폴백, 재시도 0
  const sAfterKey1 = counterLabelTextCache.stats();
  counterLabelTextCache.draw(w4.ctx, options({ color: 'rgb(215, 60, 90)' })); // 40번 키(미등록) → 빌드 성공
  const sAfterKey40 = counterLabelTextCache.stats();
  check('T14e 실패 키 상한 32: 40키 실패(failures 40)·상한 내 첫 키는 재시도 0·상한 밖 마지막 키는 복구 후 빌드 1', s40.failures === 40 && s40.builds === 0 && w4.world.createCanvasCalls === createsAfter40 + 2 && sAfterKey1.builds === 0 && sAfterKey40.builds === 1 && sAfterKey40.entries === 1 && sAfterKey40.failures === 40, { s40, sAfterKey1, sAfterKey40, createsBefore: createsAfter40, createsAfter: w4.world.createCanvasCalls });
}

// ── 시간 인스턴스 무영향 ──────────────────────────────────────────────────────
{
  counterTimeTextCache.reset();
  const s = counterTimeTextCache.stats();
  check('시간 인스턴스 통계 초기화(transientFallbacks 0 포함)·라벨 캐시와 독립', s.transientFallbacks === 0 && s.builds === 0 && s.entries === 0 && s.maxEntries === 1, s);
}

// ── 결과 ─────────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ counterTransformCacheCmd040 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ counterTransformCacheCmd040 테스트 ${passed}건 모두 통과`);
