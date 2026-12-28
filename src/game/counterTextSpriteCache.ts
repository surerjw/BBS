/**
 * 반격 타이밍 UI 짧은 문구의 제한적 텍스트 스프라이트 캐시 — CMD-20261225-012 공통 기반.
 *
 * - 기준선 `drawCounterTiming()`의 fillText(글꼴·정렬·색·그림자)를 **같은 크기의 오프스크린 캔버스에서 같은 절대 좌표로**
 *   1회 렌더해 글자 영역만 잘라 두고, 같은 조합이면 drawImage로 재사용한다.
 *   → 절대 좌표로 그린 뒤 1:1 픽셀 복사·복원하므로 DPR 1/2 컨텍스트 모두에서 메인 캔버스 fillText와 같은 서브픽셀 배치를 유지한다
 *     (오프스크린에서 글꼴·그림자가 기준선과 다르게 렌더되면 빌드를 거부하고 fillText로 폴백한다).
 * - 캐시 키는 (글꼴·정렬·색·그림자·문구·절대 좌표)뿐 — tick·진행도·남은 시간 숫자를 넣지 않는다
 *   (남은 시간은 표시 문자열 자체가 키라 0.1초 단위로 바뀐다).
 * - 상한(항목 수·바이트)을 넘으면 가장 오래 쓰지 않은 항목부터 퇴출한다.
 * - 변환 상태를 `identity` / `transformed` / `unavailable` 3상태로 구분한다(CMD-20261225-040 후보 A).
 *   - `identity`: 기존 캐시 생성·재사용.
 *   - `transformed`(화면 흔들림 translate 등 일시적 비항등 변환): 현재 프레임만 벡터 fillText로 폴백하고
 *     실패 키로 등록하지 않는다. 항등 상태로 돌아오면 최초 스프라이트를 생성·재사용한다(기존 항목은 보존).
 *   - `unavailable`(getTransform 예외)·캔버스 생성 실패·2D 컨텍스트 없음·drawImage 예외·텍스트 측정 실패:
 *     기존처럼 실패 키로 등록하고 fillText로 폴백한다(실패 키는 재시도하지 않음).
 * - 통계 의미: `hits`는 캐시 항목이 있어 재사용 경로에 들어간 호출 수(비항등 변환으로 이번 프레임 fillText로 그린 경우도 항목이
 *   보존되므로 포함). `fallbacks`는 캐시 미스/실패 경로에서 벡터 fillText로 끝난 호출 수(실패 키·일시적 비항등 변환 미스 포함).
 *   `failures`는 실제 생성·복사 실패 및 getTransform 예외(unavailable)로 실패 키가 된 횟수(일시적 비항등 변환은 제외).
 *   `transientFallbacks`는 일시적 비항등 변환 때문에 이번 프레임 스프라이트를 쓰지 못한 호출 수(적중·미스 모두).
 *
 * 인스턴스 두 개를 쓴다.
 *  - `counterLabelTextCache`: '반격 타이밍' / '지금이다!' (후보 A)
 *  - `counterTimeTextCache` : 남은 시간 문자열 `x.xs` (후보 B)
 */
export const COUNTER_LABEL_CACHE_MAX_ENTRIES = 8;
export const COUNTER_LABEL_CACHE_MAX_BYTES = 512 * 1024;
/** 남은 시간 텍스트: 기본은 '현재 표시 문자열이 같은 동안 재사용'(단일 슬롯). */
export const COUNTER_TIME_CACHE_MAX_ENTRIES = 1;
export const COUNTER_TIME_CACHE_MAX_BYTES = 128 * 1024;

/** 글자 잉크·그림자(blur 6) 바깥 여유(px). */
const SHADOW_PAD = 16;
const FAILED_KEY_CAP = 32;

export type CounterTextSpriteCacheStats = {
  entries: number;
  maxEntries: number;
  bytes: number;
  peakBytes: number;
  maxBytes: number;
  builds: number;
  hits: number;
  misses: number;
  evictions: number;
  failures: number;
  fallbacks: number;
  transientFallbacks: number;
};

type Sprite = { canvas: HTMLCanvasElement; x: number; y: number; bytes: number };

export type CounterCachedTextOptions = {
  text: string;
  color: string;
  x: number;
  y: number;
  font: string;
  align: 'center' | 'left';
  shadowColor: string;
  shadowBlur: number;
};

export type CounterTextCacheApi = {
  draw: (ctx: CanvasRenderingContext2D, options: CounterCachedTextOptions) => void;
  stats: () => CounterTextSpriteCacheStats;
  /** QA 전용 — 캐시를 비우고 통계를 초기화한다. */
  reset: () => void;
  /** QA 전용 — 항목 수 상한 변경(① 단일 슬롯 ↔ ② 최근 문자열 캐시 비교). */
  setMaxEntries: (maxEntries: number) => void;
  /** QA 전용 — 바이트 상한 변경. */
  setMaxBytes: (maxBytes: number) => void;
};

type Cache = {
  entries: Map<string, Sprite>;
  failedKeys: Set<string>;
  stats: CounterTextSpriteCacheStats;
};

function cacheKey(options: CounterCachedTextOptions): string {
  return `${options.font}|${options.align}|${options.color}|${options.shadowColor}|${options.shadowBlur}|${options.x}|${options.y}|${options.text}`;
}

/**
 * 캔버스 변환 상태 — 절대 좌표 스프라이트를 그대로 쓸 수 있는지 판단한다.
 *  - 'identity': 항등행렬 → 기존 캐시 생성·재사용.
 *  - 'transformed': 비항등(화면 흔들림 translate 등) → 이번 프레임만 벡터 폴백, 실패 키 미등록.
 *  - 'unavailable': getTransform 예외 → 정상 항등으로 간주하지 않고 기존 실패 처리.
 */
function transformState(ctx: CanvasRenderingContext2D): 'identity' | 'transformed' | 'unavailable' {
  try {
    const m = ctx.getTransform();
    const identity = Math.abs(m.a - 1) < 1e-6 && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && Math.abs(m.d - 1) < 1e-6 && Math.abs(m.e) < 1e-6 && Math.abs(m.f) < 1e-6;
    return identity ? 'identity' : 'transformed';
  } catch {
    return 'unavailable';
  }
}

type BuildOutcome = { sprite: Sprite | null; transient: boolean };

function buildSprite(ctx: CanvasRenderingContext2D, options: CounterCachedTextOptions): BuildOutcome {
  try {
    const ts = transformState(ctx);
    if (ts === 'transformed') return { sprite: null, transient: true };
    if (ts === 'unavailable') return { sprite: null, transient: false };
    const metrics = ctx.measureText(options.text);
    const left = metrics.actualBoundingBoxLeft;
    const right = metrics.actualBoundingBoxRight;
    const ascent = metrics.actualBoundingBoxAscent;
    const descent = metrics.actualBoundingBoxDescent;
    if (![left, right, ascent, descent].every((v) => Number.isFinite(v))) return { sprite: null, transient: false };
    const canvasW = ctx.canvas.width;
    const canvasH = ctx.canvas.height;
    const sx = Math.max(0, Math.floor(options.x - left - SHADOW_PAD));
    const sy = Math.max(0, Math.floor(options.y - ascent - SHADOW_PAD));
    const ex = Math.min(canvasW, Math.ceil(options.x + right + SHADOW_PAD));
    const ey = Math.min(canvasH, Math.ceil(options.y + descent + SHADOW_PAD));
    const sw = ex - sx;
    const sh = ey - sy;
    if (sw <= 0 || sh <= 0) return { sprite: null, transient: false };
    // 같은 크기·같은 절대 좌표의 오프스크린 캔버스에서 기준선과 같은 fillText를 그린다.
    const full = document.createElement('canvas');
    full.width = canvasW;
    full.height = canvasH;
    const fo = full.getContext('2d');
    if (!fo) return { sprite: null, transient: false };
    fo.font = options.font;
    fo.textAlign = options.align;
    fo.textBaseline = 'alphabetic';
    fo.fillStyle = options.color;
    fo.shadowColor = options.shadowColor;
    fo.shadowBlur = options.shadowBlur;
    fo.fillText(options.text, options.x, options.y);
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const so = canvas.getContext('2d');
    if (!so) return { sprite: null, transient: false };
    so.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
    return { sprite: { canvas, x: sx, y: sy, bytes: sw * sh * 4 }, transient: false };
  } catch {
    return { sprite: null, transient: false };
  }
}

function touch(cache: Cache, key: string, sprite: Sprite): void {
  cache.entries.delete(key);
  cache.entries.set(key, sprite);
}

function store(cache: Cache, key: string, sprite: Sprite): void {
  if (sprite.bytes > cache.stats.maxBytes) return; // 단일 스프라이트가 상한을 넘으면 캐시하지 않고 매번 그린다.
  while (cache.entries.size >= cache.stats.maxEntries || cache.stats.bytes + sprite.bytes > cache.stats.maxBytes) {
    const oldest = cache.entries.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    const evicted = cache.entries.get(oldest);
    cache.entries.delete(oldest);
    cache.stats.evictions += 1;
    if (evicted) cache.stats.bytes -= evicted.bytes;
  }
  cache.entries.set(key, sprite);
  cache.stats.bytes += sprite.bytes;
  if (cache.stats.bytes > cache.stats.peakBytes) cache.stats.peakBytes = cache.stats.bytes;
}

function draw(cache: Cache, ctx: CanvasRenderingContext2D, options: CounterCachedTextOptions): void {
  const key = cacheKey(options);
  // 기준선 fillText 직전과 같은 컨텍스트 상태로 맞춘다.
  ctx.font = options.font;
  ctx.textAlign = options.align;
  ctx.fillStyle = options.color;
  ctx.shadowColor = options.shadowColor;
  ctx.shadowBlur = options.shadowBlur;

  let sprite: Sprite | null | undefined = cache.entries.get(key);
  if (sprite) {
    touch(cache, key, sprite);
    cache.stats.hits += 1;
  } else if (cache.failedKeys.has(key)) {
    cache.stats.fallbacks += 1;
  } else {
    cache.stats.misses += 1;
    const built = buildSprite(ctx, options);
    sprite = built.sprite;
    if (sprite) {
      cache.stats.builds += 1;
      store(cache, key, sprite);
    } else if (built.transient) {
      // 일시적 비항등 변환 — 이번 프레임만 벡터 폴백, 실패 키로 등록하지 않는다.
      cache.stats.transientFallbacks += 1;
      cache.stats.fallbacks += 1;
    } else {
      cache.stats.failures += 1;
      if (cache.failedKeys.size < FAILED_KEY_CAP) cache.failedKeys.add(key);
      cache.stats.fallbacks += 1;
    }
  }

  if (sprite) {
    const ts = transformState(ctx);
    if (ts === 'identity') {
      const prevBlur = ctx.shadowBlur;
      ctx.shadowBlur = 0;
      try {
        ctx.drawImage(sprite.canvas, sprite.x, sprite.y);
        ctx.shadowBlur = prevBlur;
        return;
      } catch {
        ctx.shadowBlur = prevBlur;
        cache.stats.failures += 1;
        cache.stats.fallbacks += 1;
        if (cache.failedKeys.size < FAILED_KEY_CAP) cache.failedKeys.add(key);
        cache.entries.delete(key);
        cache.stats.bytes -= sprite.bytes;
      }
    } else if (ts === 'transformed') {
      // 항목은 있으나 현재 프레임이 비항등 변환 — 이번 프레임만 벡터 폴백(항목·실패 키 상태 보존).
      cache.stats.transientFallbacks += 1;
    }
  }
  // 폴백: 기준선과 같은 fillText.
  ctx.fillText(options.text, options.x, options.y);
}

function createCounterTextCache(maxEntries: number, maxBytes: number): CounterTextCacheApi {
  const cache: Cache = {
    entries: new Map(),
    failedKeys: new Set(),
    stats: { entries: 0, maxEntries, bytes: 0, peakBytes: 0, maxBytes, builds: 0, hits: 0, misses: 0, evictions: 0, failures: 0, fallbacks: 0, transientFallbacks: 0 },
  };
  return {
    draw: (ctx, options) => draw(cache, ctx, options),
    stats: () => ({ ...cache.stats, entries: cache.entries.size }),
    reset: () => {
      cache.entries.clear();
      cache.failedKeys.clear();
      cache.stats = {
        entries: 0, maxEntries: cache.stats.maxEntries, bytes: 0, peakBytes: 0, maxBytes: cache.stats.maxBytes,
        builds: 0, hits: 0, misses: 0, evictions: 0, failures: 0, fallbacks: 0, transientFallbacks: 0,
      };
    },
    setMaxEntries: (value) => {
      const max = Math.max(1, Math.floor(value));
      cache.stats.maxEntries = max;
      while (cache.entries.size > max) {
        const oldest = cache.entries.keys().next().value as string | undefined;
        if (oldest === undefined) break;
        const evicted = cache.entries.get(oldest);
        cache.entries.delete(oldest);
        cache.stats.evictions += 1;
        if (evicted) cache.stats.bytes -= evicted.bytes;
      }
    },
    setMaxBytes: (value) => {
      const max = Math.max(0, Math.floor(value));
      cache.stats.maxBytes = max;
      while (cache.stats.bytes > max && cache.entries.size > 0) {
        const oldest = cache.entries.keys().next().value as string | undefined;
        if (oldest === undefined) break;
        const evicted = cache.entries.get(oldest);
        cache.entries.delete(oldest);
        cache.stats.evictions += 1;
        if (evicted) cache.stats.bytes -= evicted.bytes;
      }
    },
  };
}

export const counterLabelTextCache: CounterTextCacheApi = createCounterTextCache(COUNTER_LABEL_CACHE_MAX_ENTRIES, COUNTER_LABEL_CACHE_MAX_BYTES);
export const counterTimeTextCache: CounterTextCacheApi = createCounterTextCache(COUNTER_TIME_CACHE_MAX_ENTRIES, COUNTER_TIME_CACHE_MAX_BYTES);
