var Pre = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // <stdin>
  var stdin_exports = {};
  __export(stdin_exports, {
    COUNTER_WINDOW: () => COUNTER_WINDOW,
    PERFECT_FROM: () => PERFECT_FROM,
    PERFECT_TO: () => PERFECT_TO,
    counterLabelTextCache: () => counterLabelTextCache,
    counterProgress: () => counterProgress,
    counterTimeTextCache: () => counterTimeTextCache,
    drawCounterTiming: () => drawCounterTiming,
    isPerfectTiming: () => isPerfectTiming
  });

  // ../BBS_beta_644_release_cmd041/src/game/types.ts
  var ARENA = { w: 480, h: 480 };

  // ../BBS_beta_644_release_cmd041/src/game/counterTextSpriteCache.ts
  var COUNTER_LABEL_CACHE_MAX_ENTRIES = 8;
  var COUNTER_LABEL_CACHE_MAX_BYTES = 512 * 1024;
  var COUNTER_TIME_CACHE_MAX_ENTRIES = 1;
  var COUNTER_TIME_CACHE_MAX_BYTES = 128 * 1024;
  var SHADOW_PAD = 16;
  var FAILED_KEY_CAP = 32;
  function cacheKey(options) {
    return `${options.font}|${options.align}|${options.color}|${options.shadowColor}|${options.shadowBlur}|${options.x}|${options.y}|${options.text}`;
  }
  function transformState(ctx) {
    try {
      const m = ctx.getTransform();
      const identity = Math.abs(m.a - 1) < 1e-6 && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && Math.abs(m.d - 1) < 1e-6 && Math.abs(m.e) < 1e-6 && Math.abs(m.f) < 1e-6;
      return identity ? "identity" : "transformed";
    } catch {
      return "unavailable";
    }
  }
  function buildSprite(ctx, options) {
    try {
      const ts = transformState(ctx);
      if (ts === "transformed") return { sprite: null, transient: true };
      if (ts === "unavailable") return { sprite: null, transient: false };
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
      const full = document.createElement("canvas");
      full.width = canvasW;
      full.height = canvasH;
      const fo = full.getContext("2d");
      if (!fo) return { sprite: null, transient: false };
      fo.font = options.font;
      fo.textAlign = options.align;
      fo.textBaseline = "alphabetic";
      fo.fillStyle = options.color;
      fo.shadowColor = options.shadowColor;
      fo.shadowBlur = options.shadowBlur;
      fo.fillText(options.text, options.x, options.y);
      const canvas = document.createElement("canvas");
      canvas.width = sw;
      canvas.height = sh;
      const so = canvas.getContext("2d");
      if (!so) return { sprite: null, transient: false };
      so.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
      return { sprite: { canvas, x: sx, y: sy, bytes: sw * sh * 4 }, transient: false };
    } catch {
      return { sprite: null, transient: false };
    }
  }
  function touch(cache, key, sprite) {
    cache.entries.delete(key);
    cache.entries.set(key, sprite);
  }
  function store(cache, key, sprite) {
    if (sprite.bytes > cache.stats.maxBytes) return;
    while (cache.entries.size >= cache.stats.maxEntries || cache.stats.bytes + sprite.bytes > cache.stats.maxBytes) {
      const oldest = cache.entries.keys().next().value;
      if (oldest === void 0) break;
      const evicted = cache.entries.get(oldest);
      cache.entries.delete(oldest);
      cache.stats.evictions += 1;
      if (evicted) cache.stats.bytes -= evicted.bytes;
    }
    cache.entries.set(key, sprite);
    cache.stats.bytes += sprite.bytes;
    if (cache.stats.bytes > cache.stats.peakBytes) cache.stats.peakBytes = cache.stats.bytes;
  }
  function draw(cache, ctx, options) {
    const key = cacheKey(options);
    ctx.font = options.font;
    ctx.textAlign = options.align;
    ctx.fillStyle = options.color;
    ctx.shadowColor = options.shadowColor;
    ctx.shadowBlur = options.shadowBlur;
    let sprite = cache.entries.get(key);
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
      if (ts === "identity") {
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
      } else if (ts === "transformed") {
        cache.stats.transientFallbacks += 1;
      }
    }
    ctx.fillText(options.text, options.x, options.y);
  }
  function createCounterTextCache(maxEntries, maxBytes) {
    const cache = {
      entries: /* @__PURE__ */ new Map(),
      failedKeys: /* @__PURE__ */ new Set(),
      stats: { entries: 0, maxEntries, bytes: 0, peakBytes: 0, maxBytes, builds: 0, hits: 0, misses: 0, evictions: 0, failures: 0, fallbacks: 0, transientFallbacks: 0 }
    };
    return {
      draw: (ctx, options) => draw(cache, ctx, options),
      stats: () => ({ ...cache.stats, entries: cache.entries.size }),
      reset: () => {
        cache.entries.clear();
        cache.failedKeys.clear();
        cache.stats = {
          entries: 0,
          maxEntries: cache.stats.maxEntries,
          bytes: 0,
          peakBytes: 0,
          maxBytes: cache.stats.maxBytes,
          builds: 0,
          hits: 0,
          misses: 0,
          evictions: 0,
          failures: 0,
          fallbacks: 0,
          transientFallbacks: 0
        };
      },
      setMaxEntries: (value) => {
        const max = Math.max(1, Math.floor(value));
        cache.stats.maxEntries = max;
        while (cache.entries.size > max) {
          const oldest = cache.entries.keys().next().value;
          if (oldest === void 0) break;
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
          const oldest = cache.entries.keys().next().value;
          if (oldest === void 0) break;
          const evicted = cache.entries.get(oldest);
          cache.entries.delete(oldest);
          cache.stats.evictions += 1;
          if (evicted) cache.stats.bytes -= evicted.bytes;
        }
      }
    };
  }
  var counterLabelTextCache = createCounterTextCache(COUNTER_LABEL_CACHE_MAX_ENTRIES, COUNTER_LABEL_CACHE_MAX_BYTES);
  var counterTimeTextCache = createCounterTextCache(COUNTER_TIME_CACHE_MAX_ENTRIES, COUNTER_TIME_CACHE_MAX_BYTES);

  // ../BBS_beta_644_release_cmd041/src/game/counter.ts
  var COUNTER_WINDOW = 270;
  var PERFECT_FROM = 0.55;
  var PERFECT_TO = 0.8;
  function counterProgress(timer, window = COUNTER_WINDOW) {
    const span = window > 0 ? window : COUNTER_WINDOW;
    return Math.min(1, Math.max(0, 1 - timer / span));
  }
  function isPerfectTiming(timer, window = COUNTER_WINDOW) {
    const progress = counterProgress(timer, window);
    return progress >= PERFECT_FROM && progress <= PERFECT_TO;
  }
  function roundRect(ctx, x, y, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawCounterTiming(ctx, options) {
    const { timer, tick, target, accent } = options;
    const window = options.window && options.window > 0 ? options.window : COUNTER_WINDOW;
    const progress = counterProgress(timer, window);
    const perfect = isPerfectTiming(timer, window);
    const glow = perfect ? accent.perfect : accent.line;
    ctx.save();
    ctx.translate(target.x, target.y);
    const pulse = 1 + Math.sin(tick * 0.18) * 0.045;
    const radius = target.radius * pulse;
    ctx.rotate(tick * 0.02);
    ctx.strokeStyle = glow;
    ctx.lineWidth = perfect ? 3.5 : 2.5;
    ctx.shadowColor = glow;
    ctx.shadowBlur = perfect ? 18 : 10;
    for (let i = 0; i < 4; i++) {
      const start = i * Math.PI / 2 + 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, radius, start, start + 0.5);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * (radius + 4), Math.sin(angle) * (radius + 4));
      ctx.lineTo(Math.cos(angle) * (radius + 14), Math.sin(angle) * (radius + 14));
      ctx.stroke();
    }
    ctx.restore();
    const barW = 260;
    const barH = 16;
    const bx = (ARENA.w - barW) / 2;
    const by = ARENA.h - 40;
    ctx.save();
    counterLabelTextCache.draw(ctx, {
      text: perfect ? "\uC9C0\uAE08\uC774\uB2E4!" : "\uBC18\uACA9 \uD0C0\uC774\uBC0D",
      color: perfect ? accent.perfect : accent.label,
      x: ARENA.w / 2,
      y: by - 8,
      font: "bold 12px ui-sans-serif, system-ui, sans-serif",
      align: "center",
      shadowColor: "rgba(2, 6, 23, 0.9)",
      shadowBlur: 6
    });
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
    roundRect(ctx, bx, by, barW, barH, barH / 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    const bandX = bx + 2 + (barW - 4) * PERFECT_FROM;
    const bandW = (barW - 4) * (PERFECT_TO - PERFECT_FROM);
    ctx.globalAlpha = perfect ? 0.95 : 0.5;
    ctx.fillStyle = accent.perfect;
    roundRect(ctx, bandX, by + 3, bandW, barH - 6, (barH - 6) / 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    const innerW = (barW - 4) * progress;
    if (innerW > 0.5) {
      const gradient = ctx.createLinearGradient(bx, 0, bx + barW, 0);
      gradient.addColorStop(0, accent.line);
      gradient.addColorStop(1, accent.perfect);
      ctx.fillStyle = gradient;
      ctx.globalAlpha = 0.85;
      roundRect(ctx, bx + 2, by + 3, Math.max(innerW, 4), barH - 6, (barH - 6) / 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const markerX = bx + 2 + (barW - 4) * progress;
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(markerX, by - 2);
    ctx.lineTo(markerX, by + barH + 2);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.font = "bold 11px ui-sans-serif, system-ui, sans-serif";
    ctx.fillStyle = accent.label;
    ctx.shadowColor = "rgba(2, 6, 23, 0.9)";
    ctx.shadowBlur = 6;
    ctx.fillText(`${(Math.max(0, timer) / 60).toFixed(1)}s`, bx + barW + 10, by + barH - 3);
    ctx.restore();
  }
  return __toCommonJS(stdin_exports);
})();
