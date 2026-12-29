var Cand = (() => {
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
    drawGearStructures: () => drawGearStructures,
    getGearRasterCacheStats: () => getGearRasterCacheStats
  });

  // src/game/types.ts
  var ARENA = { w: 480, h: 480 };

  // src/game/gearKnight.ts
  var TAU = Math.PI * 2;
  function rotorAngles(rotor) {
    const toothSweep = TAU / rotor.teeth;
    const gapHalf = rotor.gapDeg * Math.PI / 180;
    return { toothSweep, gapHalf, toothHalf: toothSweep / 2 - gapHalf / 2 };
  }

  // src/game/bossPortraitRender.ts
  var TAU2 = Math.PI * 2;
  var slashFireTotals = /* @__PURE__ */ new WeakMap();
  function slashFireAge(sl) {
    if (!slashFireTotals.has(sl)) slashFireTotals.set(sl, Math.max(1, sl.residue));
    return Math.max(0, slashFireTotals.get(sl) - sl.residue);
  }

  // src/game/gearKnightRender.ts
  var TAU3 = Math.PI * 2;
  var STEEL_RIM = "rgba(226, 232, 240, 0.85)";
  var AMBER = "#f59e0b";
  var AMBER_LIGHT = "#fde68a";
  var AMBER_PALE = "#fef3c7";
  var slashWindupTotals = /* @__PURE__ */ new WeakMap();
  var chainEngageTotals = /* @__PURE__ */ new WeakMap();
  function gearToothPath(ctx, r, teeth, depth) {
    const step = TAU3 / teeth;
    const baseHalf = step * 0.24;
    const tipHalf = step * 0.13;
    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const a = i * step;
      const bx = Math.cos(a - baseHalf) * r;
      const by = Math.sin(a - baseHalf) * r;
      if (i === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
      ctx.lineTo(Math.cos(a - tipHalf) * (r + depth), Math.sin(a - tipHalf) * (r + depth));
      ctx.lineTo(Math.cos(a + tipHalf) * (r + depth), Math.sin(a + tipHalf) * (r + depth));
      ctx.lineTo(Math.cos(a + baseHalf) * r, Math.sin(a + baseHalf) * r);
      ctx.arc(0, 0, r, a + baseHalf, a + step - baseHalf);
    }
    ctx.closePath();
  }
  function drawThrownGear(ctx, g, tick) {
    const r = g.r;
    const heavy = r > 10;
    const teeth = heavy ? 8 : 7;
    const returning = g.returning && g.returnAngle !== void 0;
    const dir = returning ? g.returnAngle : Math.atan2(g.vy, g.vx);
    const trailLen = heavy ? 24 : 15;
    const rimColor = returning ? AMBER_LIGHT : STEEL_RIM;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.save();
    ctx.rotate(dir + Math.PI);
    const trail = ctx.createLinearGradient(0, 0, trailLen, 0);
    trail.addColorStop(0, returning ? "rgba(251, 191, 36, 0.5)" : "rgba(148, 163, 184, 0.42)");
    trail.addColorStop(0.55, returning ? "rgba(251, 191, 36, 0.14)" : "rgba(148, 163, 184, 0.12)");
    trail.addColorStop(1, "rgba(148, 163, 184, 0)");
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.7);
    ctx.quadraticCurveTo(trailLen * 0.6, -r * 0.4, trailLen, 0);
    ctx.quadraticCurveTo(trailLen * 0.6, r * 0.4, 0, r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.15;
    ctx.strokeStyle = returning ? AMBER : "#94a3b8";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(trailLen * 0.46, 0, r * 0.9, 0, TAU3);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
    ctx.save();
    ctx.rotate(g.spin);
    const sprite = getThrownGearSprite(r, heavy, returning, rimColor);
    if (sprite) {
      ctx.drawImage(sprite.canvas, -sprite.half, -sprite.half, sprite.half * 2, sprite.half * 2);
    } else {
      paintThrownGearBody(ctx, r, heavy, teeth, returning, rimColor, 1);
    }
    ctx.restore();
    if (returning) {
      const pulse = 0.45 + 0.3 * Math.sin(tick * 0.24);
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, TAU3);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  function paintThrownGearBody(ctx, r, heavy, teeth, returning, rimColor, shadowScale) {
    if (returning) {
      ctx.shadowColor = AMBER;
      ctx.shadowBlur = 14 * shadowScale;
    } else if (heavy) {
      ctx.shadowColor = "rgba(148, 163, 184, 0.75)";
      ctx.shadowBlur = 5 * shadowScale;
    }
    const body = ctx.createRadialGradient(-r * 0.4, -r * 0.4, r * 0.08, 0, 0, r * 1.05);
    body.addColorStop(0, "#e8eef5");
    body.addColorStop(0.36, "#93a3b4");
    body.addColorStop(0.74, "#4c5c6e");
    body.addColorStop(1, "#1e293b");
    ctx.fillStyle = body;
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.4;
    gearToothPath(ctx, r, teeth, heavy ? 4 : 3);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(15, 23, 42, 0.5)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.74, 0, TAU3);
    ctx.stroke();
    ctx.strokeStyle = "rgba(15, 23, 42, 0.42)";
    ctx.lineWidth = Math.max(1, r * 0.12);
    for (let i = 0; i < 4; i += 1) {
      const a = i / 4 * TAU3 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
      ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
      ctx.stroke();
    }
    const hub = ctx.createRadialGradient(-r * 0.14, -r * 0.14, r * 0.04, 0, 0, r * 0.44);
    hub.addColorStop(0, "#f8fafc");
    hub.addColorStop(0.55, "#94a3b8");
    hub.addColorStop(1, "#334155");
    ctx.fillStyle = hub;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, TAU3);
    ctx.fill();
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.2, r * 0.15), 0, TAU3);
    ctx.fill();
    ctx.fillStyle = returning ? AMBER_PALE : "rgba(226, 232, 240, 0.82)";
    for (let i = 0; i < 4; i += 1) {
      const a = i / 4 * TAU3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, Math.max(0.9, r * 0.07), 0, TAU3);
      ctx.fill();
    }
  }
  var THROWN_SPRITE_SUPERSAMPLE = 2;
  var THROWN_SPRITE_MAX_ENTRIES = 8;
  var THROWN_SPRITE_BUDGET_BYTES = 2 * 1024 * 1024;
  var THROWN_SPRITE_MIN_R = 4;
  var THROWN_SPRITE_MAX_R = 32;
  var thrownGearSprites = /* @__PURE__ */ new Map();
  var thrownGearSpriteBytes = 0;
  var thrownGearSpriteDisabled = false;
  var thrownGearSpriteStats = { builds: 0, hits: 0, misses: 0, evictions: 0, failures: 0 };
  function getThrownGearSprite(r, heavy, returning, rimColor) {
    if (thrownGearSpriteDisabled) return null;
    if (r < THROWN_SPRITE_MIN_R || r > THROWN_SPRITE_MAX_R) return null;
    const key = `${r}|${heavy ? 1 : 0}|${returning ? 1 : 0}`;
    const hit = thrownGearSprites.get(key);
    if (hit) {
      thrownGearSpriteStats.hits += 1;
      return hit;
    }
    thrownGearSpriteStats.misses += 1;
    try {
      if (typeof document === "undefined" || typeof document.createElement !== "function") {
        thrownGearSpriteDisabled = true;
        thrownGearSpriteStats.failures += 1;
        return null;
      }
      const teeth = heavy ? 8 : 7;
      const depth = heavy ? 4 : 3;
      const blur = returning ? 14 : heavy ? 5 : 0;
      const half = Math.ceil(r + depth + 0.7 + blur * 1.5 + 2);
      const ss = THROWN_SPRITE_SUPERSAMPLE;
      const size = half * 2 * ss;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const c2 = canvas.getContext("2d");
      if (!c2) {
        thrownGearSpriteDisabled = true;
        thrownGearSpriteStats.failures += 1;
        return null;
      }
      c2.setTransform(ss, 0, 0, ss, half * ss, half * ss);
      paintThrownGearBody(c2, r, heavy, teeth, returning, rimColor, ss);
      const bytes = size * size * 4;
      if (bytes > THROWN_SPRITE_BUDGET_BYTES) {
        thrownGearSpriteStats.failures += 1;
        return null;
      }
      while (thrownGearSprites.size > 0 && (thrownGearSprites.size >= THROWN_SPRITE_MAX_ENTRIES || thrownGearSpriteBytes + bytes > THROWN_SPRITE_BUDGET_BYTES)) {
        const oldestKey = thrownGearSprites.keys().next().value;
        const oldest = thrownGearSprites.get(oldestKey);
        thrownGearSprites.delete(oldestKey);
        if (oldest) thrownGearSpriteBytes -= oldest.bytes;
        thrownGearSpriteStats.evictions += 1;
      }
      const sprite = { canvas, half, bytes };
      thrownGearSprites.set(key, sprite);
      thrownGearSpriteBytes += bytes;
      thrownGearSpriteStats.builds += 1;
      return sprite;
    } catch {
      thrownGearSpriteDisabled = true;
      thrownGearSpriteStats.failures += 1;
      return null;
    }
  }
  function getGearRasterCacheStats() {
    return {
      enabled: !thrownGearSpriteDisabled,
      entries: thrownGearSprites.size,
      keys: [...thrownGearSprites.keys()],
      bytes: thrownGearSpriteBytes,
      budgetBytes: THROWN_SPRITE_BUDGET_BYTES,
      maxEntries: THROWN_SPRITE_MAX_ENTRIES,
      supersample: THROWN_SPRITE_SUPERSAMPLE,
      ...thrownGearSpriteStats
    };
  }
  function drawRotor(ctx, rotor, tick) {
    const { outerR, armWidth, teeth } = rotor;
    const arcRadius = outerR - armWidth / 2;
    const innerEdge = arcRadius - armWidth / 2;
    const outerEdge = arcRadius + armWidth / 2;
    const { toothSweep, gapHalf, toothHalf } = rotorAngles(rotor);
    const safeCore = 28;
    ctx.save();
    ctx.translate(rotor.cx, rotor.cy);
    ctx.rotate(rotor.angle);
    const wedge = ctx.createRadialGradient(0, 0, safeCore, 0, 0, outerEdge);
    wedge.addColorStop(0, "rgba(103, 232, 249, 0.02)");
    wedge.addColorStop(0.72, "rgba(103, 232, 249, 0.075)");
    wedge.addColorStop(1, "rgba(103, 232, 249, 0.015)");
    for (let t = 0; t < teeth; t += 1) {
      const center = t * toothSweep + toothSweep / 2;
      ctx.fillStyle = wedge;
      ctx.beginPath();
      ctx.moveTo(
        Math.cos(center - gapHalf / 2) * safeCore,
        Math.sin(center - gapHalf / 2) * safeCore
      );
      ctx.arc(0, 0, outerEdge, center - gapHalf / 2, center + gapHalf / 2);
      ctx.closePath();
      ctx.fill();
    }
    const band = ctx.createRadialGradient(0, 0, innerEdge, 0, 0, outerEdge);
    band.addColorStop(0, "#7c2d12");
    band.addColorStop(0.2, "#b45309");
    band.addColorStop(0.48, AMBER);
    band.addColorStop(0.7, "#fcd34d");
    band.addColorStop(1, "#92400e");
    for (let t = 0; t < teeth; t += 1) {
      const a0 = t * toothSweep;
      const from = a0 - toothHalf;
      const to = a0 + toothHalf;
      const shimmer = 0.5 + 0.5 * Math.sin(tick * 0.08 + t);
      ctx.strokeStyle = band;
      ctx.lineWidth = armWidth;
      ctx.beginPath();
      ctx.arc(0, 0, arcRadius, from, to);
      ctx.stroke();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = `rgba(254, 243, 199, ${0.45 + 0.2 * shimmer})`;
      ctx.beginPath();
      ctx.arc(0, 0, outerEdge - 0.8, from, to);
      ctx.stroke();
      ctx.strokeStyle = "rgba(69, 26, 3, 0.75)";
      ctx.beginPath();
      ctx.arc(0, 0, innerEdge + 0.8, from, to);
      ctx.stroke();
      ctx.strokeStyle = "rgba(69, 26, 3, 0.35)";
      ctx.lineWidth = 1;
      for (const k of [0.34, 0.66]) {
        const a = from + (to - from) * k;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (innerEdge + 2), Math.sin(a) * (innerEdge + 2));
        ctx.lineTo(Math.cos(a) * (outerEdge - 2), Math.sin(a) * (outerEdge - 2));
        ctx.stroke();
      }
      ctx.strokeStyle = AMBER_PALE;
      ctx.lineWidth = 2;
      for (const a of [from, to]) {
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (innerEdge + 1), Math.sin(a) * (innerEdge + 1));
        ctx.lineTo(Math.cos(a) * (outerEdge - 1), Math.sin(a) * (outerEdge - 1));
        ctx.stroke();
      }
    }
    const hub = ctx.createRadialGradient(-5, -5, 2, 0, 0, safeCore + 4);
    hub.addColorStop(0, "rgba(30, 41, 59, 0.72)");
    hub.addColorStop(0.65, "rgba(15, 23, 42, 0.55)");
    hub.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = hub;
    ctx.beginPath();
    ctx.arc(0, 0, safeCore + 4, 0, TAU3);
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, safeCore, 0, TAU3);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, TAU3);
    ctx.stroke();
    ctx.fillStyle = "rgba(245, 158, 11, 0.75)";
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, TAU3);
    ctx.fill();
    ctx.restore();
  }
  function slashWindupProgress(sl) {
    if (!slashWindupTotals.has(sl)) slashWindupTotals.set(sl, Math.max(1, sl.windup));
    const total = slashWindupTotals.get(sl);
    return Math.min(1, Math.max(0, 1 - sl.windup / total));
  }
  function drawDangerBand(ctx, length, half, main, pale, strength) {
    ctx.fillStyle = `rgba(${main}, ${0.06 + 0.13 * strength})`;
    ctx.fillRect(0, -half, length, half * 2);
    ctx.strokeStyle = `rgba(${pale}, ${0.45 + 0.35 * strength})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -half);
    ctx.lineTo(length, -half);
    ctx.moveTo(0, half);
    ctx.lineTo(length, half);
    ctx.stroke();
  }
  function slashCutProfile(u) {
    const t = Math.max(0, Math.min(1, u));
    const peak = 0.42;
    const rise = t < peak ? t / peak : (1 - t) / (1 - peak);
    return Math.pow(Math.max(0, rise), 0.55);
  }
  function slashCutLens(ctx, front, length, halfPeak) {
    const steps = Math.max(6, Math.min(40, Math.ceil(front / 12)));
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const x = front * i / steps;
      const y = halfPeak * slashCutProfile(x / length);
      if (i === 0) ctx.moveTo(x, -y);
      else ctx.lineTo(x, -y);
    }
    for (let i = steps; i >= 0; i -= 1) {
      const x = front * i / steps;
      ctx.lineTo(x, halfPeak * slashCutProfile(x / length));
    }
    ctx.closePath();
  }
  function drawSlashCut(ctx, length, front, half, volume, alpha, echo) {
    if (front <= 0.5 || alpha <= 0 || volume <= 0) return;
    const tint = echo ? "254, 205, 211" : "226, 232, 240";
    const cool = echo ? "244, 63, 94" : "186, 230, 253";
    const wide = Math.min(half, half * (0.72 + 0.26 * volume));
    const body = Math.min(half, half * 0.9 * volume);
    const bloom = ctx.createLinearGradient(0, -wide, 0, wide);
    bloom.addColorStop(0, `rgba(${cool}, 0)`);
    bloom.addColorStop(0.5, `rgba(${cool}, ${0.34 * alpha})`);
    bloom.addColorStop(1, `rgba(${cool}, 0)`);
    slashCutLens(ctx, front, length, wide);
    ctx.fillStyle = bloom;
    ctx.fill();
    if (body <= 0.3) return;
    const grad = ctx.createLinearGradient(0, -body, 0, body);
    grad.addColorStop(0, `rgba(${tint}, 0)`);
    grad.addColorStop(0.1, `rgba(${tint}, ${0.3 * alpha})`);
    grad.addColorStop(0.3, `rgba(${tint}, ${0.62 * alpha})`);
    grad.addColorStop(0.5, `rgba(255, 255, 255, ${0.7 * alpha})`);
    grad.addColorStop(0.7, `rgba(${tint}, ${0.62 * alpha})`);
    grad.addColorStop(0.9, `rgba(${tint}, ${0.3 * alpha})`);
    grad.addColorStop(1, `rgba(${tint}, 0)`);
    slashCutLens(ctx, front, length, body);
    ctx.fillStyle = grad;
    ctx.fill();
    slashCutLens(ctx, front, length, body);
    ctx.strokeStyle = `rgba(${cool}, ${0.55 * alpha})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const coreHalf = Math.max(0.9, half * 0.12 + body * 0.22);
    const core = ctx.createLinearGradient(0, -coreHalf, 0, coreHalf);
    core.addColorStop(0, `rgba(${tint}, 0)`);
    core.addColorStop(0.5, `rgba(255, 255, 255, ${0.9 * alpha})`);
    core.addColorStop(1, `rgba(${tint}, 0)`);
    slashCutLens(ctx, front, length, coreHalf);
    ctx.fillStyle = core;
    ctx.fill();
    ctx.strokeStyle = `rgba(${cool}, ${0.45 * alpha})`;
    ctx.lineWidth = 1;
    for (const factor of [0.62, 0.95]) {
      slashCutLens(ctx, front, length, body * factor);
      ctx.stroke();
    }
  }
  function drawSlashWarningLine(ctx, length, alpha, pale) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.setLineDash([6, 9]);
    ctx.strokeStyle = `rgba(${pale}, ${0.3 * alpha})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${pale}, ${0.7 * alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.stroke();
    ctx.restore();
  }
  function drawStandingGear(ctx, cx, cy, rx, ry, teeth, spin, alpha) {
    if (alpha <= 0.02 || ry < 1.2) return;
    const tooth = Math.max(1.9, ry * 0.34);
    const rim = Math.max(1, ry * 0.16);
    ctx.fillStyle = `rgba(26, 13, 6, ${0.85 * alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx + rx * 0.95, cy, rx, ry, 0, 0, TAU3);
    ctx.fill();
    const body = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
    body.addColorStop(0, `rgba(214, 150, 66, ${0.95 * alpha})`);
    body.addColorStop(0.16, `rgba(96, 56, 18, ${0.95 * alpha})`);
    body.addColorStop(0.5, `rgba(48, 24, 7, ${0.95 * alpha})`);
    body.addColorStop(0.84, `rgba(96, 56, 18, ${0.95 * alpha})`);
    body.addColorStop(1, `rgba(196, 128, 52, ${0.95 * alpha})`);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU3);
    ctx.fill();
    ctx.strokeStyle = `rgba(24, 12, 4, ${0.55 * alpha})`;
    ctx.lineWidth = Math.max(0.8, ry * 0.07);
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i += 1) {
      const a = spin * 1.3 + i / (teeth * 2) * TAU3;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.moveTo(cx + c * rx * 0.86, cy + s * ry * 0.9);
      ctx.lineTo(cx + c * rx * 0.86, cy + s * ry * 0.99);
    }
    ctx.stroke();
    ctx.strokeStyle = `rgba(245, 158, 11, ${0.98 * alpha})`;
    ctx.lineWidth = Math.max(1.4, rim * 0.95);
    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const a = spin + i / teeth * TAU3;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const px = cx + c * rx;
      const py = cy + s * ry;
      const nx = c / rx;
      const ny = s / ry;
      const nl = Math.hypot(nx, ny) || 1;
      ctx.moveTo(px, py);
      ctx.lineTo(px + nx / nl * tooth, py + ny / nl * tooth);
    }
    ctx.stroke();
    ctx.strokeStyle = `rgba(254, 243, 199, ${0.9 * alpha})`;
    ctx.lineWidth = rim;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU3);
    ctx.stroke();
    ctx.strokeStyle = `rgba(120, 72, 24, ${0.9 * alpha})`;
    ctx.lineWidth = Math.max(0.9, rim * 0.9);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.58, ry * 0.58, 0, 0, TAU3);
    ctx.stroke();
    ctx.strokeStyle = `rgba(254, 243, 199, ${0.55 * alpha})`;
    ctx.lineWidth = Math.max(0.8, rim * 0.8);
    ctx.beginPath();
    for (let k = 0; k < 4; k += 1) {
      const a = spin * 0.5 + k / 4 * TAU3 + Math.PI / 4;
      ctx.moveTo(cx + Math.cos(a) * rx * 0.16, cy + Math.sin(a) * ry * 0.16);
      ctx.lineTo(cx + Math.cos(a) * rx * 0.54, cy + Math.sin(a) * ry * 0.54);
    }
    ctx.stroke();
    ctx.fillStyle = `rgba(254, 240, 138, ${0.95 * alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx * 0.22), Math.max(1, ry * 0.22), 0, 0, TAU3);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.28, cy, rx * 0.62, ry * 0.86, 0, Math.PI * 0.62, Math.PI * 1.38);
    ctx.stroke();
  }
  function drawEchoGearComet(ctx, length, half, age, alpha, spinBase) {
    if (alpha <= 0.02) return;
    const ry = Math.max(5, half * 0.76 * 0.9);
    const headX = age * 21;
    const tailLen = length * 0.8;
    if (headX < -tailLen) return;
    const tail = ctx.createLinearGradient(headX, 0, headX - tailLen, 0);
    tail.addColorStop(0, `rgba(255, 236, 238, ${0.85 * alpha})`);
    tail.addColorStop(0.12, `rgba(255, 205, 211, ${0.5 * alpha})`);
    tail.addColorStop(0.45, `rgba(244, 63, 94, ${0.24 * alpha})`);
    tail.addColorStop(1, "rgba(244, 63, 94, 0)");
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(headX, -ry * 0.88);
    ctx.quadraticCurveTo(headX - tailLen * 0.34, -ry * 0.42, headX - tailLen, 0);
    ctx.quadraticCurveTo(headX - tailLen * 0.34, ry * 0.42, headX, ry * 0.88);
    ctx.closePath();
    ctx.fill();
    const flare = ctx.createRadialGradient(headX, 0, 1, headX, 0, ry * 1.05);
    flare.addColorStop(0, `rgba(255, 255, 255, ${0.9 * alpha})`);
    flare.addColorStop(0.35, `rgba(255, 228, 230, ${0.45 * alpha})`);
    flare.addColorStop(1, "rgba(244, 63, 94, 0)");
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.ellipse(headX, 0, ry * 1.05, ry * 0.95, 0, 0, TAU3);
    ctx.fill();
    const core = ctx.createLinearGradient(headX, 0, headX - tailLen * 0.55, 0);
    core.addColorStop(0, `rgba(255, 255, 255, ${0.85 * alpha})`);
    core.addColorStop(0.35, `rgba(255, 228, 230, ${0.4 * alpha})`);
    core.addColorStop(1, "rgba(255, 228, 230, 0)");
    ctx.strokeStyle = core;
    ctx.lineWidth = Math.max(1.2, ry * 0.16);
    ctx.beginPath();
    ctx.moveTo(headX, 0);
    ctx.lineTo(headX - tailLen * 0.55, 0);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 241, 242, ${0.8 * alpha})`;
    for (let i = 0; i < 34; i += 1) {
      const t = i / 33;
      const x = headX - tailLen * Math.pow(t, 0.8);
      const off = Math.sin(i * 2.7 + spinBase * 3) * ry * 0.55 * (0.4 + 0.6 * t);
      const size = (3 - 2.1 * t) * (1 + 0.35 * Math.sin(i * 1.9));
      ctx.globalAlpha = (1 - t) * (1 - t) * alpha;
      ctx.fillRect(x, off - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    const count = 12;
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const back = i === 0 ? 0 : 4 + Math.pow(i, 1.9) * 3.4;
      const x = headX - back;
      if (x < -ry * 2 || x > length + ry * 2) continue;
      const scale = 1 - 0.52 * t;
      const a = alpha * (1 - 0.72 * t);
      const rx = Math.max(1.4, ry * 0.36 * scale);
      const rry = ry * scale;
      const smear = ctx.createLinearGradient(x, 0, x - rry * 2.6, 0);
      smear.addColorStop(0, `rgba(255, 228, 230, ${0.35 * a})`);
      smear.addColorStop(1, "rgba(244, 63, 94, 0)");
      ctx.fillStyle = smear;
      ctx.beginPath();
      ctx.moveTo(x, -rry * 0.5);
      ctx.lineTo(x - rry * 2.6, 0);
      ctx.lineTo(x, rry * 0.5);
      ctx.closePath();
      ctx.fill();
      drawStandingGear(ctx, x, 0, rx, rry, 9, spinBase + x / Math.max(4, rry) * 2, a);
    }
    if (headX > 0 && headX < length + ry) {
      ctx.strokeStyle = `rgba(255, 245, 245, ${0.55 * alpha})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(headX, -half * 0.72);
      ctx.lineTo(headX, half * 0.72);
      ctx.stroke();
    }
  }
  function drawSlashWindup(ctx, sl, length, half) {
    const echo = sl.echo === true;
    const progress = slashWindupProgress(sl);
    const reemphasis = echo && sl.windup <= 18;
    const main = echo ? "244, 63, 94" : "251, 191, 36";
    const pale = echo ? "254, 205, 211" : "254, 230, 138";
    const strength = 0.45 * (reemphasis ? 1.35 : 1) + progress * 0.25;
    drawDangerBand(ctx, length, half, main, pale, strength);
    drawSlashWarningLine(ctx, length, 0.55 + progress * 0.45, pale);
    const stepPx = 26;
    const count = Math.max(1, Math.floor(length / stepPx));
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      const x = length * t;
      const lit = t <= progress;
      ctx.strokeStyle = lit ? `rgba(${pale}, 0.85)` : `rgba(${main}, 0.16)`;
      ctx.lineWidth = lit ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, -3.4);
      ctx.lineTo(x, 3.4);
      ctx.stroke();
    }
    const headX = length * progress;
    ctx.strokeStyle = `rgba(${pale}, 0.9)`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(headX, -7);
    ctx.lineTo(headX, 7);
    ctx.stroke();
  }
  function drawSlashStrike(ctx, sl, length, half) {
    const echo = sl.echo === true;
    const age = slashFireAge(sl);
    const total = slashFireTotals.get(sl);
    const fade = Math.min(1, sl.residue / 10);
    const main = echo ? "244, 63, 94" : "251, 191, 36";
    const pale = echo ? "254, 205, 211" : "254, 230, 138";
    const intensity = Math.max(0.35, Math.min(1, sl.residue / Math.max(1, total * 0.6)));
    const swept = length * Math.min(1, age / 5);
    ctx.fillStyle = `rgba(${main}, ${0.1 + 0.16 * intensity})`;
    ctx.fillRect(0, -half, length, half * 2);
    const inflate = Math.min(1, age / 3);
    const deflate = age <= 7 ? 1 : Math.max(0, 1 - (age - 7) / Math.max(6, total * 0.62));
    const volume = inflate * deflate;
    if (!echo) {
      if (age < 3) {
        const boom = ctx.createLinearGradient(0, -half, 0, half);
        boom.addColorStop(0, "rgba(255, 255, 255, 0)");
        boom.addColorStop(0.5, `rgba(255, 255, 255, ${0.5 * (1 - age / 3)})`);
        boom.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = boom;
        ctx.fillRect(0, -half, length, half * 2);
      }
      if (age < 8) {
        ctx.save();
        ctx.translate(-22 * (1 - age / 8), 0);
        drawSlashCut(ctx, length, swept, half, volume * 0.8, 0.3 * (1 - age / 8), false);
        ctx.restore();
      }
      drawSlashCut(
        ctx,
        length,
        swept,
        half,
        volume,
        (0.55 + 0.45 * fade) * (0.72 + 0.28 * intensity),
        false
      );
      if (age < 14) {
        const life = 1 - age / 14;
        ctx.fillStyle = `rgba(226, 232, 240, ${0.5 * life})`;
        for (let i = 0; i < 10; i += 1) {
          const x = length / 10 * (i + 0.5) + Math.sin(i * 2.1 + age * 0.2) * 10;
          if (x > swept) break;
          const off = Math.sin(i * 1.7 + age * 0.35) * half * 0.62;
          ctx.fillRect(x, off - 1, 2.6 * life + 1, 1.6);
        }
      }
      if (swept < length) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(swept, -half);
        ctx.lineTo(swept, half);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${pale}, 0.85)`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 7; i += 1) {
          const y = -half + i / 6 * half * 2;
          const len = 6 + i % 3 * 4;
          ctx.moveTo(swept - len, y - 2);
          ctx.lineTo(swept + 1, y + 2);
        }
        ctx.stroke();
      }
    } else {
      drawSlashCut(ctx, length, length, half, volume * 0.38, 0.34 * (0.4 + 0.6 * fade), true);
      drawEchoGearComet(ctx, length, half, age, Math.min(1, 0.6 + age * 0.12) * (0.45 + 0.55 * fade), age * 0.12);
    }
    ctx.strokeStyle = `rgba(${pale}, ${0.5 + 0.4 * fade})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -half);
    ctx.lineTo(length, -half);
    ctx.moveTo(0, half);
    ctx.lineTo(length, half);
    ctx.stroke();
    if (swept >= length) {
      ctx.strokeStyle = `rgba(203, 213, 225, ${0.22 * fade})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const x = length / 10 * (i + 0.5);
        const off = Math.sin(i * 1.7 + age * 0.06) * Math.max(1.5, half * 0.34);
        ctx.moveTo(x - 10, off);
        ctx.lineTo(x + 12, off);
      }
      ctx.stroke();
    }
  }
  function drawSlashAttack(ctx, sl) {
    const half = sl.width / 2;
    const horizontal = sl.orientation === "h";
    ctx.save();
    if (horizontal) ctx.translate(0, sl.pos);
    else {
      ctx.translate(sl.pos, 0);
      ctx.rotate(Math.PI / 2);
    }
    const length = horizontal ? ARENA.w : ARENA.h;
    if (!sl.fired) drawSlashWindup(ctx, sl, length, half);
    else drawSlashStrike(ctx, sl, length, half);
    ctx.restore();
  }
  function drawChainGear(ctx, g, tick) {
    const r = g.r;
    ctx.save();
    ctx.translate(g.x, g.y);
    if (g.engaged) {
      const trail = ctx.createLinearGradient(0, 0, -30, 0);
      trail.addColorStop(0, "rgba(251, 191, 36, 0.32)");
      trail.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = trail;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.6);
      ctx.quadraticCurveTo(-18, -r * 0.3, -30, 0);
      ctx.quadraticCurveTo(-18, r * 0.3, 0, r * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    if (!g.engaged) {
      if (!chainEngageTotals.has(g)) chainEngageTotals.set(g, Math.max(1, g.engageAt));
      const total = chainEngageTotals.get(g);
      const progress = Math.min(1, Math.max(0, 1 - g.engageAt / total));
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = "rgba(251, 191, 36, 0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, TAU3);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + TAU3 * progress);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.rotate(g.angle);
    if (g.engaged) {
      ctx.shadowColor = AMBER;
      ctx.shadowBlur = 12;
    }
    const body = ctx.createRadialGradient(-r * 0.36, -r * 0.36, r * 0.08, 0, 0, r * 1.05);
    if (g.engaged) {
      body.addColorStop(0, "#fde68a");
      body.addColorStop(0.42, "#b45309");
      body.addColorStop(0.8, "#7c2d12");
      body.addColorStop(1, "#451a03");
    } else {
      body.addColorStop(0, "#94a3b8");
      body.addColorStop(0.42, "#4c5c6e");
      body.addColorStop(0.8, "#334155");
      body.addColorStop(1, "#0f172a");
    }
    ctx.fillStyle = body;
    ctx.strokeStyle = g.engaged ? AMBER_LIGHT : "rgba(148, 163, 184, 0.8)";
    ctx.lineWidth = 2;
    gearToothPath(ctx, r, 10, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = g.engaged ? "rgba(254, 243, 199, 0.55)" : "rgba(15, 23, 42, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.6, 0, TAU3);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const a = i / 5 * TAU3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
      ctx.lineTo(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
      ctx.stroke();
    }
    const hub = ctx.createRadialGradient(-r * 0.1, -r * 0.1, 1, 0, 0, r * 0.34);
    hub.addColorStop(0, g.engaged ? "#fff7ed" : "#cbd5e1");
    hub.addColorStop(1, g.engaged ? "#92400e" : "#334155");
    ctx.fillStyle = hub;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, TAU3);
    ctx.fill();
    ctx.fillStyle = g.engaged ? `rgba(254, 240, 138, ${0.7 + 0.3 * Math.sin(tick * 0.2)})` : "rgba(148, 163, 184, 0.6)";
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.4, r * 0.09), 0, TAU3);
    ctx.fill();
    ctx.restore();
  }
  function drawGearStructures(ctx, state, tick = 0) {
    for (const sl of state.slashes) {
      if (!sl.fired && !sl.echo) drawSlashAttack(ctx, sl);
    }
    for (const sl of state.slashes) {
      if (!sl.fired && sl.echo) drawSlashAttack(ctx, sl);
    }
    for (const rotor of state.rotors) drawRotor(ctx, rotor, tick);
    for (const g of state.thrown) drawThrownGear(ctx, g, tick);
    for (const g of state.chainGears) {
      if (g.active) drawChainGear(ctx, g, tick);
    }
    for (const sl of state.slashes) {
      if (sl.fired && !sl.echo) drawSlashAttack(ctx, sl);
    }
    for (const sl of state.slashes) {
      if (sl.fired && sl.echo) drawSlashAttack(ctx, sl);
    }
  }
  return __toCommonJS(stdin_exports);
})();
