var Base = (() => {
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
    counterProgress: () => counterProgress,
    drawCounterTiming: () => drawCounterTiming,
    isPerfectTiming: () => isPerfectTiming
  });

  // ../_cmd012_base/src/game/types.ts
  var ARENA = { w: 480, h: 480 };

  // ../_cmd012_base/src/game/counter.ts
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
    ctx.textAlign = "center";
    ctx.font = "bold 12px ui-sans-serif, system-ui, sans-serif";
    ctx.fillStyle = perfect ? accent.perfect : accent.label;
    ctx.shadowColor = "rgba(2, 6, 23, 0.9)";
    ctx.shadowBlur = 6;
    ctx.fillText(perfect ? "\uC9C0\uAE08\uC774\uB2E4!" : "\uBC18\uACA9 \uD0C0\uC774\uBC0D", ARENA.w / 2, by - 8);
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
