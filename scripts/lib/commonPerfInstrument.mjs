/**
 * CMD-20261225-005 공통 성능 감사 — 페이지 내 계측 주입 스크립트 (소스 무변경, 하네스 전용).
 *
 * addInitScript 로 주입되어 다음을 계측한다:
 *  - rAF 콜백 실행 시간(게임 루프 1프레임 작업 시간) · 프레임 간격 · 가상 주사율 모드
 *  - CanvasRenderingContext2D 메서드/속성 호출 횟수 및 (profile 모드) 소요 시간
 *  - 전역 리스너 · 타이머 · 대기 rAF · AudioContext/오디오 노드/AudioBuffer · JS heap
 *  - React fiber 의 stateRef(읽기 전용) 로 전투 상태(탄환·파티클·블레이드 등) 샘플링
 *  - Math.random 시드 고정(선택) — P2 동등성 비교용
 *
 * window.__cp 로 조작한다: setMode / observe / takeFrames / snapshot / readState / setSeed
 */

export function commonPerfInstrument(cfg) {
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeCaf = window.cancelAnimationFrame.bind(window);
  const nativeSetTimeout = window.setTimeout.bind(window);
  const nativeClearTimeout = window.clearTimeout.bind(window);
  const nativeSetInterval = window.setInterval.bind(window);
  const nativeClearInterval = window.clearInterval.bind(window);
  const perfNow = performance.now.bind(performance);

  const CP = {
    virtual: cfg && cfg.virtualHz ? true : false,
    virtualHz: cfg && cfg.virtualHz ? cfg.virtualHz : 0,
    mode: 'count', // 'count' | 'profile'
    obs: false,
    frames: [],
    stateLog: [],
    windowMs: 0,
    windowDone: false,
    cur: null,
    vt: 1000,
    vt0: 0,
    lastCbEnd: 0,
    pendingRaf: new Map(),
    rafSeq: 1,
    steps: 0,
    samples: [],
    sampleTimer: null,
    sampleT0: 0,
    // listeners
    listeners: new Map(), // key -> count
    // timers
    timeouts: new Set(),
    intervals: new Set(),
    timerSeq: 1,
    // audio
    audio: {
      ctxCreated: 0,
      ctxStates: [],
      decoded: 0,
      decodedBytes: 0,
      decodedSec: [],
      buffersCollected: 0,
      createdByKind: {},
      activeSources: 0,
      activeOsc: 0,
      activeLoopSources: 0,
      startedSources: 0,
      startedOsc: 0,
    },
    // canvas size etc.
    dom: null,
    errors: [],
  };
  window.__cp = CP;
  CP.setMode = (m) => { CP.mode = m === 'profile' ? 'profile' : 'count'; };
  CP.setStopOnEnd = (v) => { CP.stopOnEnd = !!v; };
  CP.captureStates = false;
  CP.longTasks = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) CP.longTasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
    }).observe({ entryTypes: ['longtask'] });
  } catch { /* noop */ }

  // ---- Math.random 시드(선택) — P2 ON/OFF 동등성 비교에서만 사용 ----
  let rngState = null;
  CP.setSeed = (seed) => {
    rngState = seed >>> 0 || 1;
    Math.random = () => {
      rngState ^= rngState << 13; rngState >>>= 0;
      rngState ^= rngState >>> 17;
      rngState ^= rngState << 5; rngState >>>= 0;
      return rngState / 4294967296;
    };
  };
  if (cfg && cfg.seed) CP.setSeed(cfg.seed);

  // ---- rAF 계측 + (선택) 가상 주사율 ----
  const runCb = (cb, ts, virtual) => {
    let rec = null;
    const realStart = perfNow();
    if (CP.obs) {
      rec = { ts, realStart: +(realStart - CP.obsRealT0).toFixed(3), dur: 0, drawT: 0, calls: 0, op: {}, opT: CP.mode === 'profile' ? {} : null };
      CP.cur = rec;
    }
    try {
      cb(ts);
    } catch (e) {
      CP.errors.push(String(e && e.stack ? e.stack : e).slice(0, 300));
      throw e;
    } finally {
      if (rec) {
        rec.dur = +(perfNow() - realStart).toFixed(4);
        CP.cur = null;
        CP.frames.push(rec);
        if (CP.captureStates && rec.calls > 0) {
          try {
            const st = CP.readState();
            if (st) CP.stateLog.push([st.tick, st.overlay, st.hp, st.attackKind ?? null, st.patternTick ?? null, st.attackTimer ?? null, st.bullets ?? null, st.blades ?? null, st.particles ?? null, st.floats ?? null, st.px ?? null, st.py ?? null, st.clock ?? null, st.units ?? null, st.segmentTick ?? null, st.stage ?? null, st.cycle ?? null]);
          } catch { /* noop */ }
        }
      }
    }
  };

  if (CP.virtual) {
    // 가상 주사율: setTimeout 기반 고정 간격 rAF. 타임스탬프는 정확히 1000/virtualHz 씩 증가.
    const interval = 1000 / CP.virtualHz;
    let timerId = null;
    let inTick = false;
    let nextRealAt = 0;
    CP.ticks = [];
    const tick = () => {
      timerId = null;
      inTick = true;
      const late = perfNow() - nextRealAt; // 목표 시각 대비 늦게 실행된 정도(ms)
      const q = [...CP.pendingRaf.entries()];
      CP.pendingRaf.clear();
      CP.vt += interval;
      let maxDur = 0;
      for (const [, entry] of q) {
        const t0 = perfNow();
        runCb(entry.cb, CP.vt, true);
        maxDur = Math.max(maxDur, perfNow() - t0);
      }
      inTick = false;
      if (CP.obs) {
        CP.ticks.push({ late: +late.toFixed(2), n: q.length, maxDur: +maxDur.toFixed(3) });
        if (CP.vt - CP.vt0 >= CP.windowMs) CP.windowDone = true;
      }
      if (CP.pendingRaf.size > 0 && !CP.windowDone) {
        nextRealAt += interval; // 목표 주기 고정 — 못 따라가면 late 가 커진다
        if (nextRealAt < perfNow() - interval) nextRealAt = perfNow();
        timerId = nativeSetTimeout(tick, Math.max(0, nextRealAt - perfNow()));
      }
    };
    window.requestAnimationFrame = function (cb) {
      const id = CP.rafSeq++;
      CP.pendingRaf.set(id, { cb });
      if (timerId === null && !inTick && !CP.windowDone) {
        nextRealAt = perfNow() + interval;
        timerId = nativeSetTimeout(tick, interval);
      }
      return id;
    };
    window.cancelAnimationFrame = function (id) { CP.pendingRaf.delete(id); };
  } else {
    window.requestAnimationFrame = function (cb) {
      const id = CP.rafSeq++;
      const nativeId = nativeRaf((ts) => {
        CP.pendingRaf.delete(id);
        // 가상→실제 전환 뒤에는 ts 가 실제 performance.now 기준
        runCb(cb, ts, false);
        if (CP.obs && CP.windowMs > 0 && ts - CP.obsT0 >= CP.windowMs) CP.windowDone = true;
      });
      CP.pendingRaf.set(id, { nativeId });
      return id;
    };
    window.cancelAnimationFrame = function (id) {
      const entry = CP.pendingRaf.get(id);
      if (entry) { CP.pendingRaf.delete(id); if (entry.nativeId) nativeCaf(entry.nativeId); }
    };
  }

  // ---- 타이머 계측 ----
  window.setTimeout = function (fn, ms, ...a) {
    const id = nativeSetTimeout(() => {
      CP.timeouts.delete(id);
      if (typeof fn === 'function') fn(...a);
    }, ms);
    CP.timeouts.add(id);
    return id;
  };
  window.clearTimeout = function (id) { CP.timeouts.delete(id); return nativeClearTimeout(id); };
  window.setInterval = function (fn, ms, ...a) {
    const id = nativeSetInterval(fn, ms, ...a);
    CP.intervals.add(id);
    return id;
  };
  window.clearInterval = function (id) { CP.intervals.delete(id); return nativeClearInterval(id); };

  // ---- 리스너 계측 (window / document) ----
  const addEL = EventTarget.prototype.addEventListener;
  const remEL = EventTarget.prototype.removeEventListener;
  const keyOf = (target, type, fn) => {
    if (target !== window && target !== document) return null;
    const tag = target === window ? 'win' : 'doc';
    return tag + '|' + type;
  };
  const fnIds = new WeakMap();
  let fnSeq = 1;
  const idOf = (fn) => {
    if (!fn) return 0;
    let v = fnIds.get(fn);
    if (!v) { v = fnSeq++; fnIds.set(fn, v); }
    return v;
  };
  CP._listenerSet = new Set();
  EventTarget.prototype.addEventListener = function (type, fn, opt) {
    const k = keyOf(this, type, fn);
    if (k) CP._listenerSet.add(k + '|' + idOf(fn) + '|' + (typeof opt === 'boolean' ? (opt ? 'c' : '') : (opt && opt.capture ? 'c' : '')));
    return addEL.call(this, type, fn, opt);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, opt) {
    const k = keyOf(this, type, fn);
    if (k) CP._listenerSet.delete(k + '|' + idOf(fn) + '|' + (typeof opt === 'boolean' ? (opt ? 'c' : '') : (opt && opt.capture ? 'c' : '')));
    return remEL.call(this, type, fn, opt);
  };

  // ---- Canvas 2D 계측 ----
  const proto = CanvasRenderingContext2D.prototype;
  const FN_OPS = [
    'save', 'restore', 'translate', 'rotate', 'scale', 'transform', 'setTransform', 'resetTransform',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect',
    'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'clip',
    'fillText', 'strokeText', 'measureText', 'setLineDash',
    'createLinearGradient', 'createRadialGradient', 'createConicGradient', 'createPattern',
    'getImageData', 'putImageData', 'drawImage',
  ];
  const PROP_OPS = [
    'fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit',
    'shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY', 'font', 'textAlign', 'textBaseline',
    'globalCompositeOperation', 'filter', 'lineDashOffset', 'imageSmoothingEnabled',
  ];
  CP._wrapped = false;
  CP.installCanvas = () => {
    if (CP._wrapped) return;
    CP._wrapped = true;
    for (const name of FN_OPS) {
      const orig = proto[name];
      if (typeof orig !== 'function') continue;
      proto[name] = function (...args) {
        const cur = CP.cur;
        if (!cur) return orig.apply(this, args);
        if (CP.mode === 'profile') {
          const t0 = perfNow();
          const r = orig.apply(this, args);
          const dt = perfNow() - t0;
          cur.calls += 1; cur.op[name] = (cur.op[name] || 0) + 1; cur.opT[name] = (cur.opT[name] || 0) + dt; cur.drawT += dt;
          return r;
        }
        cur.calls += 1; cur.op[name] = (cur.op[name] || 0) + 1;
        return orig.apply(this, args);
      };
    }
    for (const prop of PROP_OPS) {
      const d = Object.getOwnPropertyDescriptor(proto, prop);
      if (!d || !d.get || !d.set) continue;
      Object.defineProperty(proto, prop, {
        configurable: true,
        enumerable: d.enumerable,
        get: d.get,
        set: function (v) {
          const cur = CP.cur;
          if (cur) {
            if (CP.mode === 'profile') {
              const t0 = perfNow();
              d.set.call(this, v);
              const dt = perfNow() - t0;
              cur.calls += 1; cur.op['set:' + prop] = (cur.op['set:' + prop] || 0) + 1; cur.opT['set:' + prop] = (cur.opT['set:' + prop] || 0) + dt; cur.drawT += dt;
              return;
            }
            cur.calls += 1; cur.op['set:' + prop] = (cur.op['set:' + prop] || 0) + 1;
          }
          return d.set.call(this, v);
        },
      });
    }
  };
  CP.installCanvas();

  // ---- 오디오 계측 ----
  const A = CP.audio;
  const wrapCtor = (name) => {
    const Orig = BaseAudioContext.prototype[name] || AudioContext.prototype[name];
    if (typeof Orig !== 'function') return;
    const wrapHost = BaseAudioContext.prototype;
    wrapHost[name] = function (...args) {
      const node = Orig.apply(this, args);
      A.createdByKind[name] = (A.createdByKind[name] || 0) + 1;
      try {
        if (name === 'createBufferSource' || name === 'createOscillator') {
          const isSource = name === 'createBufferSource';
          let started = false;
          let ended = false;
          const onEnd = () => {
            if (ended) return; ended = true;
            if (started) { if (isSource) { A.activeSources -= 1; if (node.loop) A.activeLoopSources -= 1; } else A.activeOsc -= 1; }
          };
          node.addEventListener('ended', onEnd);
          const origStart = node.start.bind(node);
          node.start = (...a) => {
            if (!started) {
              started = true;
              if (isSource) { A.activeSources += 1; A.startedSources += 1; if (node.loop) A.activeLoopSources += 1; }
              else { A.activeOsc += 1; A.startedOsc += 1; }
            }
            return origStart(...a);
          };
          const origStop = node.stop.bind(node);
          node.stop = (...a) => { try { return origStop(...a); } finally { onEnd(); } };
        }
      } catch { /* noop */ }
      return node;
    };
  };
  ['createBufferSource', 'createOscillator', 'createGain', 'createBiquadFilter', 'createStereoPanner', 'createAnalyser', 'createDynamicsCompressor', 'createWaveShaper', 'createDelay', 'createConvolver'].forEach(wrapCtor);

  const origDecode = BaseAudioContext.prototype.decodeAudioData;
  if (origDecode) {
    let finReg = null;
    try { finReg = new FinalizationRegistry(() => { A.buffersCollected += 1; }); } catch { /* noop */ }
    BaseAudioContext.prototype.decodeAudioData = function (...args) {
      const p = origDecode.apply(this, args);
      if (p && typeof p.then === 'function') {
        return p.then((buf) => {
          try {
            A.decoded += 1;
            A.decodedSec.push(+buf.duration.toFixed(3));
            A.decodedBytes += buf.length * buf.numberOfChannels * 4;
            if (finReg) finReg.register(buf, { d: 1 });
          } catch { /* noop */ }
          return buf;
        });
      }
      return p;
    };
  }

  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (OrigAC) {
    const Tracked = function (...a) {
      const ctx = new OrigAC(...a);
      A.ctxCreated += 1;
      A.ctxStates.push(ctx.state);
      return ctx;
    };
    Tracked.prototype = OrigAC.prototype;
    window.AudioContext = Tracked;
    if (window.webkitAudioContext) window.webkitAudioContext = Tracked;
  }

  // ---- React fiber 상태 읽기(읽기 전용) ----
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) {
      return {
        boss: 'chrono', tick: c.tick, overlay: c.overlay, hp: c.playerHp, stage: c.stageNo, cycle: c.cycle,
        attackKind: c.boss.attackKind, patternTick: c.boss.patternTick, attackTimer: c.boss.attackTimer,
        bullets: c.bullets.length, blades: c.boss.blades ? c.boss.blades.length : 0,
        particles: c.particles.length, floats: c.floats.length, waves: c.fx && c.fx.waves ? c.fx.waves.length : 0,
        rampage: !!c.rampageActive, px: Math.round(c.player.x), py: Math.round(c.player.y), keys: c.keys ? c.keys.size : null,
      };
    }
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) {
      const g = c.gk;
      return {
        boss: 'gearknight', tick: c.tick, overlay: c.overlay, hp: c.playerHp, stage: c.stageNo, cycle: c.cycle,
        attackKind: c.currentKind, segmentTick: c.segmentTick, attackDuration: c.attackDuration,
        bullets: (g.thrown ? g.thrown.length : 0) + (g.chainGears ? g.chainGears.length : 0),
        rotors: g.rotors ? g.rotors.length : 0, slashes: g.slashes ? g.slashes.length : 0,
        chainGears: g.chainGears ? g.chainGears.length : 0, thrown: g.thrown ? g.thrown.length : 0,
        particles: c.particles.length, floats: c.floats.length, waves: c.fx && c.fx.waves ? c.fx.waves.length : 0,
        rampage: !!c.rampageActive, enhancedSlash: !!c.enhancedSlash, enhancedThrow: !!c.enhancedThrow,
        px: Math.round(c.player.x), py: Math.round(c.player.y), keys: c.keys ? c.keys.size : null,
      };
    }
    if (c.engine && c.player && Array.isArray(c.patterns)) {
      const e = c.engine;
      return {
        boss: 'void', tick: c.tick, overlay: c.overlay, hp: c.playerHp, stage: c.stageNo, cycle: c.cycle,
        patterns: c.patterns.slice(), attackTimer: c.attackTimer, attackDuration: c.attackDuration,
        bullets: e.bullets ? e.bullets.length : 0, particles: c.particles.length, floats: c.floats.length,
        waves: c.fx && c.fx.waves ? c.fx.waves.length : 0,
        orbitWaves: e.orbit && e.orbit.activeWaves ? e.orbit.activeWaves.length : 0,
        dissolve: e.orbit && e.orbit.dissolve ? e.orbit.dissolve.length : 0,
        collapsePhase: e.collapse ? e.collapse.phase : null, compressPhase: e.compress ? e.compress.phase : null,
        rampage: !!c.rampageActive, px: Math.round(c.player.x), py: Math.round(c.player.y), keys: c.keys ? c.keys.size : null,
      };
    }
    if (c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk) {
      const read = window.__mirrorBattle && window.__mirrorBattle.read ? window.__mirrorBattle.read() : null;
      return {
        boss: 'mirror', tick: c.tick, clock: c.clock, window: c.program.window, overlay: read ? read.overlay : null,
        hp: read ? read.hp : null, stage: c.program.stage, cycle: c.program.cycle,
        units: c.program.units ? c.program.units.length : 0,
        bullets: 0, blades: 0, particles: c.particles.length, floats: c.floats.length,
        waves: c.fx && c.fx.waves ? c.fx.waves.length : 0, px: Math.round(c.player.x), py: Math.round(c.player.y), keys: c.keys ? c.keys.size : null,
      };
    }
    return null;
  };
  CP.findRaw = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const s = classify(ms.current);
          if (s) return { ref: ms.current, state: s, fiber: f };
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
  CP.readState = () => {
    const r = CP.findRaw();
    return r ? r.state : null;
  };

  // ---- DOM 스냅샷 ----
  CP.domSnapshot = () => {
    const els = document.querySelectorAll('*');
    const canvases = [...document.querySelectorAll('canvas')].map((c) => {
      const r = c.getBoundingClientRect();
      return { w: c.width, h: c.height, cssW: Math.round(r.width), cssH: Math.round(r.height), dpr: window.devicePixelRatio };
    });
    return {
      elements: els.length,
      canvases,
      dpr: window.devicePixelRatio,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      bodyText: (document.body ? document.body.innerText.length : 0),
    };
  };

  // ---- 스냅샷 ----
  CP.snapshot = () => {
    const heap = performance.memory ? {
      usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(2),
      totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(2),
    } : null;
    const byType = {};
    for (const k of CP._listenerSet) {
      const type = k.split('|')[1];
      byType[type] = (byType[type] || 0) + 1;
    }
    return {
      listeners: CP._listenerSet.size,
      listenerTypes: byType,
      timeouts: CP.timeouts.size,
      intervals: CP.intervals.size,
      pendingRaf: CP.pendingRaf.size,
      audio: { ...A, decodedSec: undefined },
      heap,
      dom: CP.domSnapshot(),
    };
  };

  // ---- 관측 ----
  CP.observe = (on, windowMs) => {
    if (on) {
      CP.frames = [];
      CP.samples = [];
      CP.stateLog = [];
      CP.ticks = [];
      CP.steps = 0;
      CP.windowDone = false;
      CP.windowMs = windowMs || 0;
      CP.obsT0 = CP.virtual ? CP.vt : perfNow();
      CP.obsRealT0 = perfNow();
      CP.vt0 = CP.vt;
      CP.obs = true;
      CP.sampleT0 = perfNow();
      CP.sampleTimer = nativeSetInterval(() => {
        try {
          const s = CP.readState();
          if (s) {
            CP.samples.push({ t: Math.round(perfNow() - CP.obsRealT0), ...s });
            if (CP.stopOnEnd && (s.overlay === 'victory' || s.overlay === 'defeat')) CP.windowDone = true;
          }
        } catch { /* noop */ }
      }, 40);
    } else {
      CP.obs = false;
      CP.cur = null;
      if (CP.sampleTimer) { nativeClearInterval(CP.sampleTimer); CP.sampleTimer = null; }
    }
  };

  CP.takeFrames = () => {
    const frames = CP.frames;
    const samples = CP.samples;
    CP.frames = [];
    CP.samples = [];
    const opTotals = {};
    const opTimeTotals = {};
    let callsTotal = 0;
    let drawTTotal = 0;
    let durTotal = 0;
    for (const f of frames) {
      callsTotal += f.calls;
      drawTTotal += f.drawT;
      durTotal += f.dur;
      for (const [k, v] of Object.entries(f.op)) opTotals[k] = (opTotals[k] || 0) + v;
      if (f.opT) for (const [k, v] of Object.entries(f.opT)) opTimeTotals[k] = (opTimeTotals[k] || 0) + v;
    }
    return {
      frames: frames.map((f) => ({ ts: +f.ts.toFixed(2), rs: f.realStart, dur: f.dur, drawT: f.drawT, calls: f.calls })),
      samples,
      ticks: CP.ticks.slice(),
      longTasks: CP.longTasks.slice(),
      stateLog: CP.stateLog.slice(),
      opTotals,
      opTimeTotals: Object.fromEntries(Object.entries(opTimeTotals).map(([k, v]) => [k, +v.toFixed(3)])),
      callsTotal,
      drawTTotal: +drawTTotal.toFixed(3),
      durTotal: +durTotal.toFixed(3),
      steps: CP.steps,
      vtElapsed: +(CP.vt - CP.vt0).toFixed(1),
      realElapsed: +(perfNow() - CP.obsRealT0).toFixed(1),
      mode: CP.mode,
      virtualHz: CP.virtualHz,
      audio: { ...A, decodedSec: undefined },
      dom: CP.domSnapshot(),
      errors: CP.errors.slice(0, 5),
    };
  };

  // 게임 스텝 계수: pacer 가 실제로 스텝한 횟수는 관측 프레임 중 '의미 있는 작업 프레임' 으로 근사하지 않고,
  // 프레임 레코드의 dur 가 아주 작은(스킵) 프레임이 아닌 수로 센다. 별도로 CP.steps 는 호출부가 갱신.
  return CP;
}
