/**
 * CMD-20261224-005 — BGM 로딩 경쟁/무음 버그(P0) 단위 테스트.
 * 실행: npm run test:sound
 *
 * 검증 범위(합격 시나리오 8종의 엔진 단위 대응)
 *  S1 같은 곡 로딩 중 재요청(A→B→A): 진행 중 Promise 재사용, 원하는 곡을 정확히 1회 재생
 *  S2 빠른 전환(A→B→C): 마지막 곡만 1회 재생, 오래된 곡의 늦은 완료는 미재생
 *  S3 동일 곡 중복 요청: 다운로드·디코드·재생 중복 0 (init 재호출 중복 재생 가드 포함)
 *  S4 로딩 중 음소거: 버스 게인 0 유지, 소스 페이드 커브 유지, 해제 시 음량 적용
 *  S5 로딩 중 전투 종료/타이틀 복귀: 떠난 곡 미재생, 돌아온 곡 정상 재생
 *  S6 실패 복구: fetch 실패·디코드 실패 시 무한 재시도 없음·재시도 가능, mirror 404→chrono 폴백 유지
 *  S7 설정 불변: 음량·반복(loop)·크로스페이드(페이드 인/아웃·이전 소스 정지)·설정 저장
 *  S8 RNG 격리: BGM 로딩·재생·SFX 경로에서 게임 Math.random 소비 0
 */
import { SoundEngine, sfx, type BgmTrack } from '../src/game/sound';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

type FakeResponse = { ok: boolean; status: number; arrayBuffer: () => Promise<ArrayBuffer> };
type GainRec = { calls: { fn: string; args: unknown[] }[]; value: number };
type FakeSource = {
  buffer: { url: string; duration: number } | null;
  loop: boolean;
  started: boolean;
  stopped: boolean;
  connect: () => void;
  disconnect: () => void;
  start: () => void;
  stop: () => void;
  playbackRate: { value: number };
};

const BASE = '/BBS/audio/';
const TRACK_URLS: Record<BgmTrack, string> = {
  title: `${BASE}title.mp3`,
  chrono: `${BASE}chrono.mp3`,
  gearknight: `${BASE}gearknight.mp3`,
  void: `${BASE}void.mp3`,
  mirror: `${BASE}mirror.mp3`,
};
const DURATION: Record<BgmTrack, number> = { title: 87.0, chrono: 87.0, gearknight: 87.0, void: 89.208, mirror: 59.35 };

type FakeTimer = { at: number; delay: number; fn: () => void };
type Env = {
  fetchLog: string[];
  aborted: string[];
  decoded: string[];
  sources: FakeSource[];
  gains: GainRec[];
  timers: Map<number, FakeTimer>;
  storage: Map<string, string>;
  setAvailable: (urls: string[]) => void;
  setResponder: (fn: (url: string) => Promise<FakeResponse> | FakeResponse) => void;
  setDecodeFail: (v: boolean) => void;
  /** 디코드 지연 제어(CMD-20261224-006 P0 경계): 훅이 Promise를 돌려주면 그 Promise로 디코드를 대기시킨다. */
  setDecodeHook: (fn: ((url: string, callIndex: number) => Promise<unknown> | null) | null) => void;
  /** 가짜 시계를 ms만큼 진행하고, 그 시각까지 예약된 타이머를 due 순서대로 실행한다. */
  advance: (ms: number) => void;
  /** 남은 타이머 수(유예·페이드 정리 타이머 누적 확인용). */
  pendingTimers: (delay?: number) => number;
  flushTimers: () => void;
};

/** 디코드 결과로 쓸 가짜 AudioBuffer — test-env 기본 decodeAudioData와 같은 모양. */
function bufOf(track: BgmTrack): AudioBuffer {
  return { url: TRACK_URLS[track], duration: DURATION[track] } as unknown as AudioBuffer;
}

function okResponse(url: string): FakeResponse {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => {
      const ab = new ArrayBuffer(8) as ArrayBuffer & { url?: string };
      ab.url = url;
      return ab;
    },
  };
}
function notFound(): FakeResponse {
  return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
}

function paramRec(rec: GainRec) {
  return {
    get value() { return rec.value; },
    set value(v: number) { rec.value = v; },
    setValueAtTime: (v: number) => rec.calls.push({ fn: 'setValueAtTime', args: [v] }),
    exponentialRampToValueAtTime: (v: number) => rec.calls.push({ fn: 'exponentialRampToValueAtTime', args: [v] }),
    setTargetAtTime: (v: number) => rec.calls.push({ fn: 'setTargetAtTime', args: [v] }),
    cancelScheduledValues: () => rec.calls.push({ fn: 'cancelScheduledValues', args: [] }),
  };
}

function setupEnv(preset?: Record<string, unknown>): Env {
  const fetchLog: string[] = [];
  const aborted: string[] = [];
  const decoded: string[] = [];
  const sources: FakeSource[] = [];
  const gains: GainRec[] = [];
  const timers = new Map<number, FakeTimer>();
  let nextTimerId = 1;
  let now = 0;
  let decodeHook: ((url: string, callIndex: number) => Promise<unknown> | null) | null = null;
  let decodeCalls = 0;
  const storage = new Map<string, string>();
  if (preset) storage.set('clocktower.audio.v2', JSON.stringify(preset));
  let available = new Set<string>();
  let decodeFail = false;
  let responder: (url: string) => Promise<FakeResponse> | FakeResponse = (url) =>
    available.has(url) ? okResponse(url) : notFound();

  const trackOf = (url: string): BgmTrack | null => {
    for (const [k, v] of Object.entries(TRACK_URLS)) if (v === url) return k as BgmTrack;
    return null;
  };

  const makeCtx = () => ({
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: {},
    resume: () => Promise.resolve(),
    createDynamicsCompressor: () => ({
      threshold: paramRec({ calls: [], value: 0 }), knee: paramRec({ calls: [], value: 0 }),
      ratio: paramRec({ calls: [], value: 0 }), attack: paramRec({ calls: [], value: 0 }),
      release: paramRec({ calls: [], value: 0 }), connect: () => {}, disconnect: () => {},
    }),
    createGain: () => {
      const rec: GainRec = { calls: [], value: 0 };
      gains.push(rec);
      return { gain: paramRec(rec), connect: () => {}, disconnect: () => {} };
    },
    createBuffer: (_ch: number, len: number, rate: number) => ({
      duration: len / rate,
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => {
      const source: FakeSource = {
        buffer: null, loop: false, started: false, stopped: false, playbackRate: { value: 0 },
        connect: () => {}, disconnect: () => {},
        start: () => { source.started = true; },
        stop: () => { source.stopped = true; },
      };
      sources.push(source);
      return source;
    },
    createBiquadFilter: () => ({
      type: '', frequency: paramRec({ calls: [], value: 0 }), Q: paramRec({ calls: [], value: 0 }), connect: () => {}, disconnect: () => {},
    }),
    createOscillator: () => ({
      type: 'sine', frequency: paramRec({ calls: [], value: 0 }),
      connect: () => {}, disconnect: () => {}, start: () => {}, stop: () => {}, onended: null as null | (() => void),
    }),
    decodeAudioData: async (data: ArrayBuffer & { url?: string }) => {
      if (decodeFail) throw new Error('decode fail');
      const url = data.url ?? '';
      decoded.push(url);
      decodeCalls += 1;
      if (decodeHook) {
        const hooked = decodeHook(url, decodeCalls);
        if (hooked) return (await hooked) as AudioBuffer;
      }
      const track = trackOf(url);
      return { url, duration: track ? DURATION[track] : 1 } as unknown as AudioBuffer;
    },
  });

  const win = {
    AudioContext: function () { return makeCtx(); },
    setTimeout: (fn: () => void, delay?: number) => {
      const id = nextTimerId;
      nextTimerId += 1;
      const d = typeof delay === 'number' && Number.isFinite(delay) ? Math.max(0, delay) : 0;
      timers.set(id, { at: now + d, delay: d, fn });
      return id;
    },
    clearTimeout: (id: number) => { timers.delete(id); },
    addEventListener: () => {},
    localStorage: {
      getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
      setItem: (k: string, v: string) => { storage.set(k, v); },
      removeItem: (k: string) => { storage.delete(k); },
    },
  };
  const doc = { visibilityState: 'visible', addEventListener: () => {} };

  (globalThis as unknown as { window: unknown }).window = win;
  (globalThis as unknown as { document: unknown }).document = doc;
  (globalThis as unknown as { fetch: unknown }).fetch = (input: unknown, init?: { signal?: AbortSignal }) => {
    const url = String(input);
    fetchLog.push(url);
    const signal = init?.signal;
    return new Promise<FakeResponse>((resolve, reject) => {
      if (signal?.aborted) { aborted.push(url); reject(new Error('AbortError')); return; }
      const onAbort = () => { aborted.push(url); reject(new Error('AbortError')); };
      signal?.addEventListener('abort', onAbort, { once: true });
      let result: Promise<FakeResponse> | FakeResponse;
      try { result = responder(url); } catch (err) { signal?.removeEventListener('abort', onAbort); reject(err); return; }
      Promise.resolve(result).then(
        (res) => { signal?.removeEventListener('abort', onAbort); if (signal?.aborted) { reject(new Error('AbortError')); return; } resolve(res); },
        (err) => { signal?.removeEventListener('abort', onAbort); reject(err); },
      );
    });
  };

  /** due 시각이 target 이하인 타이머를 예약 시각 순(동시각이면 먼저 예약한 순)으로 실행한다. */
  const runDue = (target: number, inclusive: boolean): void => {
    for (;;) {
      let pickId = -1;
      let pickAt = Infinity;
      for (const [id, t] of timers) {
        if ((inclusive ? t.at <= target : t.at < target) && (t.at < pickAt || (t.at === pickAt && (pickId === -1 || id < pickId)))) {
          pickId = id;
          pickAt = t.at;
        }
      }
      if (pickId === -1) break;
      const t = timers.get(pickId)!;
      timers.delete(pickId);
      if (t.at > now) now = t.at;
      t.fn();
    }
  };

  return {
    fetchLog, aborted, decoded, sources, gains, timers, storage,
    setAvailable: (urls: string[]) => { available = new Set(urls); responder = (url) => (available.has(url) ? okResponse(url) : notFound()); },
    setResponder: (fn) => { responder = fn; },
    setDecodeFail: (v: boolean) => { decodeFail = v; },
    setDecodeHook: (fn) => { decodeHook = fn; },
    advance: (ms: number) => { const target = now + Math.max(0, ms); runDue(target, true); if (target > now) now = target; },
    pendingTimers: (delay?: number) => {
      let n = 0;
      for (const t of timers.values()) if (delay === undefined || t.delay === delay) n += 1;
      return n;
    },
    flushTimers: () => {
      for (;;) {
        if (timers.size === 0) break;
        let maxAt = -Infinity;
        for (const t of timers.values()) if (t.at > maxAt) maxAt = t.at;
        runDue(maxAt, true);
      }
      if (now < 0) now = 0;
    },
  };
}

const flush = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));

function deferred<T = FakeResponse>(): { promise: Promise<T>; resolve: (r: T) => void } {
  let resolve!: (r: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

const busTarget = (env: Env) => {
  const calls = env.gains[1]?.calls ?? [];
  for (let i = calls.length - 1; i >= 0; i -= 1) if (calls[i].fn === 'setTargetAtTime') return calls[i].args[0];
  return undefined;
};
const masterTarget = (env: Env) => {
  const calls = env.gains[0]?.calls ?? [];
  for (let i = calls.length - 1; i >= 0; i -= 1) if (calls[i].fn === 'setTargetAtTime') return calls[i].args[0];
  return undefined;
};
const fadeGains = (env: Env) => env.gains.slice(2);
const startedUrls = (env: Env) => env.sources.filter((s) => s.started).map((s) => s.buffer?.url);

async function main(): Promise<void> {
  // ── S1. 같은 곡 로딩 중 재요청(A→B→A): 진행 중 Promise 재사용 · 원하는 곡 1회 재생 ─────────
  {
    const env = setupEnv();
    const dMirror = deferred();
    const dTitle = deferred();
    env.setResponder((url) => (url === TRACK_URLS.mirror ? dMirror.promise : url === TRACK_URLS.title ? dTitle.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror'); // 미러 인트로
    engine.setBgm('title'); // 타이틀 복귀
    engine.setBgm('mirror'); // 즉시 미러 재입장
    equal('S1: 곡별 요청은 1회씩(미러·타이틀)', env.fetchLog.join(','), `${TRACK_URLS.mirror},${TRACK_URLS.title}`);
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('S1: 타이틀(오래된 요청)은 미재생', env.sources.length, 0);
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('S1: 재입장 미러 BGM 정확히 1회 재생', env.sources.length, 1);
    equal('S1: 재생 버퍼 = mirror.mp3', env.sources[0]?.buffer?.url, TRACK_URLS.mirror);
    equal('S1: mirror 디코드 1회', env.decoded.filter((u) => u === TRACK_URLS.mirror).length, 1);
    equal('S1: desired = mirror', engine.getCurrentBgm(), 'mirror');
    await flush(60);
    equal('S1: 추가 재생 없음', env.sources.length, 1);
  }

  // ── S2. 빠른 전환(title→mirror→void): 마지막 곡만 재생, 오래된 곡 늦은 완료 미재생 ──────────
  {
    const env = setupEnv();
    const dTitle = deferred();
    const dMirror = deferred();
    const dVoid = deferred();
    env.setResponder((url) =>
      url === TRACK_URLS.title ? dTitle.promise : url === TRACK_URLS.mirror ? dMirror.promise : url === TRACK_URLS.void ? dVoid.promise : notFound());
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('mirror');
    engine.setBgm('void');
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('S2: 오래된 title·mirror 완료는 미재생', env.sources.length, 0);
    dVoid.resolve(okResponse(TRACK_URLS.void));
    await flush();
    equal('S2: 마지막 void만 1회 재생', env.sources.length, 1);
    equal('S2: 재생 버퍼 = void.mp3', env.sources[0]?.buffer?.url, TRACK_URLS.void);
    equal('S2: desired = void', engine.getCurrentBgm(), 'void');
  }

  // ── S3. 동일 곡 중복 요청: 다운로드·디코드·재생 중복 0 ───────────────────────────────────
  {
    const env = setupEnv();
    env.setAvailable([TRACK_URLS.mirror]);
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    engine.setBgm('mirror'); // 같은 곡 재지정 → 무시
    await flush();
    engine.init(); // 같은 토큰으로 init 재호출(제스처·가시성) → 중복 재생 금지
    engine.init();
    await flush();
    equal('S3: mirror 요청 1회', env.fetchLog.length, 1);
    equal('S3: mirror 디코드 1회', env.decoded.length, 1);
    equal('S3: mirror 재생 시작 1회(중복 재생 없음)', env.sources.length, 1);
    // setBgm(null) 후 같은 곡 재선택 → 캐시 버퍼 재사용(추가 다운로드/디코드 0)
    engine.setBgm(null);
    engine.setBgm('mirror');
    await flush();
    equal('S3: 캐시 재사용 시 추가 요청 0', env.fetchLog.length, 1);
    equal('S3: 캐시 재사용 시 추가 디코드 0', env.decoded.length, 1);
    equal('S3: 재선택 시 재생 시작은 1회 추가', env.sources.length, 2);
  }

  // ── S4. 로딩 중 음소거: 버스 게인 0 유지 · 페이드 커브 유지 · 해제 시 음량 적용 ─────────────
  {
    const env = setupEnv({ muted: true, sfxEnabled: true, volume: 0.7, bgmEnabled: true, bgmVolume: 0.45 });
    const dMirror = deferred();
    env.setResponder((url) => (url === TRACK_URLS.mirror ? dMirror.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    equal('S4: 로딩 중 음소거 — bgm 버스 게인 목표 0', busTarget(env), 0);
    check('S4: 로딩 중 음소거 — 마스터 게인 0(초기값 또는 목표 0)', (masterTarget(env) ?? env.gains[0]?.value) === 0, { target: masterTarget(env), value: env.gains[0]?.value });
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('S4: 음소거 중에도 로딩·재생 시작은 정상(1회)', env.sources.length, 1);
    equal('S4: 시작 직후 bgm 버스 게인 목표 0 유지', busTarget(env), 0);
    check('S4: 소스 페이드 인 커브(0.0001→1) 유지', fadeGains(env)[0]?.calls.some((c) => c.fn === 'exponentialRampToValueAtTime' && c.args[0] === 1), fadeGains(env)[0]?.calls);
    engine.setMuted(false);
    engine.init(); // 다음 사용자 제스처(pointerdown 등)에서 init()이 게인을 반영하는 기존 정책 그대로
    equal('S4: 음소거 해제 후 bgm 버스 게인 목표 = bgmVolume(0.45)', busTarget(env), 0.45);
    equal('S4: 음소거 해제 후 마스터 게인 목표 = volume(0.7)', masterTarget(env), 0.7);
    equal('S4: 설정 muted=false 반영', engine.getSettings().muted, false);
  }

  // ── S5. 로딩 중 전투 종료/타이틀 복귀: 떠난 곡 미재생 · 돌아온 곡 정상 재생 ────────────────
  {
    const env = setupEnv();
    const dMirror = deferred();
    const dTitle = deferred();
    env.setResponder((url) => (url === TRACK_URLS.mirror ? dMirror.promise : url === TRACK_URLS.title ? dTitle.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror'); // 미러 인트로 로딩
    engine.setBgm('title'); // 로딩 중 타이틀로 복귀
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('S5: 떠난 미러의 늦은 완료는 미재생', env.sources.length, 0);
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('S5: 돌아온 타이틀 BGM 정확히 1회 재생', env.sources.length, 1);
    equal('S5: 재생 버퍼 = title.mp3', env.sources[0]?.buffer?.url, TRACK_URLS.title);
    equal('S5: desired = title', engine.getCurrentBgm(), 'title');
    // 오래된 곡의 늦은 완료가 현재 곡 캐시를 덮어쓰지 않는다
    const cache = (engine as unknown as { bgmBuffers: Map<BgmTrack, unknown> }).bgmBuffers;
    equal('S5: 캐시는 현재 곡(title)만 보관', [...cache.keys()].join(','), 'title');
  }

  // ── S6a. fetch 실패: 무한 재시도 없음 · 재시도 가능 ──────────────────────────────────────
  {
    const env = setupEnv();
    let fail = true;
    env.setResponder((url) => {
      if (url !== TRACK_URLS.mirror) return notFound();
      return fail ? Promise.reject(new Error('network down')) : okResponse(url);
    });
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    await flush();
    equal('S6a: 실패 시 요청 1회', env.fetchLog.length, 1);
    equal('S6a: 실패 시 재생 0회', env.sources.length, 0);
    await flush(80);
    equal('S6a: 자동 무한 재시도 없음(요청 1회 유지)', env.fetchLog.length, 1);
    fail = false;
    engine.init(); // 다음 제스처/가시성에서 기존 복구 정책대로 재시도
    await flush();
    equal('S6a: 재시도 요청 2회', env.fetchLog.length, 2);
    equal('S6a: 재시도 성공 시 미러 BGM 1회 재생', env.sources.length, 1);
  }

  // ── S6b. 404 폴백(mirror.mp3 실패 → chrono.mp3): 기존 복구 정책 유지 ─────────────────────
  {
    const env = setupEnv();
    env.setAvailable([TRACK_URLS.chrono]);
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    await flush();
    equal('S6b: 요청 순서 mirror→chrono', env.fetchLog.join(','), `${TRACK_URLS.mirror},${TRACK_URLS.chrono}`);
    equal('S6b: chrono 폴백 재생 1회', env.sources.length, 1);
    equal('S6b: 재생 버퍼 = chrono.mp3', env.sources[0]?.buffer?.url, TRACK_URLS.chrono);
    equal('S6b: 논리 트랙 desired = mirror 유지', engine.getCurrentBgm(), 'mirror');
  }

  // ── S6c. 디코드 실패: 무한 재시도 없음 · 다른 곡 전환 후 재시도 가능 ──────────────────────
  {
    const env = setupEnv();
    env.setAvailable([TRACK_URLS.mirror, TRACK_URLS.title]);
    env.setDecodeFail(true);
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    await flush();
    equal('S6c: 디코드 실패 시 요청 1회', env.fetchLog.length, 1);
    equal('S6c: 디코드 실패 시 재생 0회', env.sources.length, 0);
    await flush(80);
    equal('S6c: 무한 재시도 없음', env.fetchLog.length, 1);
    env.setDecodeFail(false);
    engine.setBgm('title');
    await flush();
    engine.setBgm('mirror'); // 재요청 → 재시도
    await flush();
    equal('S6c: 재요청 시 mirror 요청 2회', env.fetchLog.filter((u) => u === TRACK_URLS.mirror).length, 2);
    equal('S6c: 재시도 성공 시 미러 BGM 1회 재생', env.sources.filter((s) => s.buffer?.url === TRACK_URLS.mirror).length, 1);
  }

  // ── S7. 기존 사운드 설정(음량·반복·크로스페이드) 불변 ───────────────────────────────────
  {
    const preset = { muted: false, sfxEnabled: true, volume: 0.7, bgmEnabled: true, bgmVolume: 0.3 };
    const env = setupEnv(preset);
    env.setAvailable(Object.values(TRACK_URLS));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    await flush();
    equal('S7: 타이틀 재생 1회 · loop=true', env.sources[0]?.loop, true);
    equal('S7: bgm 버스 게인 목표 = 저장된 음량 0.3', busTarget(env), 0.3);
    engine.setBgm('mirror');
    await flush();
    equal('S7: 전환 후 소스 2개(이전+새 소스)', env.sources.length, 2);
    check('S7: 새 소스 = mirror · loop=true', env.sources[1]?.buffer?.url === TRACK_URLS.mirror && env.sources[1]?.loop === true, {
      url: env.sources[1]?.buffer?.url, loop: env.sources[1]?.loop,
    });
    const titleFade = fadeGains(env)[0];
    const mirrorFade = fadeGains(env)[1];
    check('S7: 새 곡 페이드 인(→1) 커브', mirrorFade?.calls.some((c) => c.fn === 'exponentialRampToValueAtTime' && c.args[0] === 1), mirrorFade?.calls);
    check('S7: 이전 곡 페이드 아웃(→0.0001) 커브', titleFade?.calls.some((c) => c.fn === 'exponentialRampToValueAtTime' && typeof c.args[0] === 'number' && (c.args[0] as number) < 0.01), titleFade?.calls);
    env.flushTimers();
    equal('S7: 이전 소스 정지 예약 실행', env.sources[0]?.stopped, true);
    equal('S7: 새 소스는 정지되지 않음', env.sources[1]?.stopped, false);
    const saved = JSON.parse(env.storage.get('clocktower.audio.v2') ?? '{}');
    equal('S7: 사운드 설정값 불변(음량·BGM·효과음·음소거)', JSON.stringify(saved), JSON.stringify(preset));
  }

  // ── S8. 게임 RNG 격리: BGM 로딩·재생·SFX 경로에서 Math.random 소비 0 ────────────────────
  {
    const env = setupEnv();
    const dMirror = deferred();
    const dTitle = deferred();
    env.setResponder((url) => (url === TRACK_URLS.mirror ? dMirror.promise : url === TRACK_URLS.title ? dTitle.promise : notFound()));
    const engine = new SoundEngine();
    const realRandom = Math.random;
    let randomCalls = 0;
    Math.random = () => { randomCalls += 1; return realRandom(); };
    try {
      engine.init();
      engine.setBgm('mirror');
      engine.setBgm('title');
      engine.setBgm('mirror');
      dTitle.resolve(okResponse(TRACK_URLS.title));
      dMirror.resolve(okResponse(TRACK_URLS.mirror));
      await flush();
      engine.play('uiClick');
      engine.play('mirrorFire');
    } finally {
      Math.random = realRandom;
    }
    equal('S8: BGM 로딩·재생·SFX 경로에서 게임 Math.random 소비 0', randomCalls, 0);
    equal('S8: 미러 BGM은 정상 재생(1회)', env.sources.filter((s) => s.started && s.buffer?.url === TRACK_URLS.mirror).length, 1);
    check('S8: sfx 헬퍼는 기존 인터페이스 유지', typeof sfx.uiClick === 'function' && typeof sfx.mirrorPhase === 'function');
  }

  // ── P1-a. 최신 재생 대상 우선: 바뀐 뒤 유예(700ms) 지나면 이전 곡 다운로드 취소 ─────────────
  {
    const env = setupEnv();
    const dTitle = deferred();
    const dMirror = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? dTitle.promise : url === TRACK_URLS.mirror ? dMirror.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('mirror');
    equal('P1-a: 곡별 요청 1회씩', env.fetchLog.join(','), `${TRACK_URLS.title},${TRACK_URLS.mirror}`);
    equal('P1-a: 유예 전에는 취소 없음', env.aborted.length, 0);
    env.flushTimers(); // 700ms 유예 경과
    await flush();
    equal('P1-a: 유예 후 이전 곡(title) 다운로드 취소', env.aborted.join(','), TRACK_URLS.title);
    equal('P1-a: 취소돼도 새 곡(mirror) 요청은 유지·중복 없음', env.fetchLog.filter((u) => u === TRACK_URLS.mirror).length, 1);
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('P1-a: 최신 곡(mirror) 정상 재생 1회', env.sources.length, 1);
    equal('P1-a: 재생 버퍼 = mirror.mp3', env.sources[0]?.buffer?.url, TRACK_URLS.mirror);
  }

  // ── P1-b. 같은 곡 재선택(유예 안): 취소하지 않고 진행 중 다운로드 재사용 ──────────────────
  {
    const env = setupEnv();
    const dTitle = deferred();
    const dMirror = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? dTitle.promise : url === TRACK_URLS.mirror ? dMirror.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('mirror'); // title 취소 예약
    engine.setBgm('title'); // 유예 안 재선택 → 취소 거둠, mirror 취소 예약
    env.flushTimers();
    await flush();
    equal('P1-b: 유예 안 재선택된 title은 취소되지 않음', env.aborted.includes(TRACK_URLS.title), false);
    equal('P1-b: 더 이상 원하지 않는 mirror만 취소', env.aborted.join(','), TRACK_URLS.mirror);
    equal('P1-b: title 재다운로드 없음(요청 1회 유지)', env.fetchLog.filter((u) => u === TRACK_URLS.title).length, 1);
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('P1-b: 재선택된 title 정상 재생 1회', env.sources.length, 1);
    equal('P1-b: 재생 버퍼 = title.mp3', env.sources[0]?.buffer?.url, TRACK_URLS.title);
  }

  // ── P1-c. 취소된 곡을 다시 선택하면 새 요청으로 재시도·정상 재생 ─────────────────────────
  {
    const env = setupEnv();
    let titleCalls = 0;
    const dTitle1 = deferred();
    const dMirror = deferred();
    env.setResponder((url) => {
      if (url === TRACK_URLS.mirror) return dMirror.promise;
      if (url !== TRACK_URLS.title) return notFound();
      titleCalls += 1;
      return titleCalls === 1 ? dTitle1.promise : okResponse(url);
    });
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('mirror');
    env.flushTimers(); // title 취소
    await flush();
    equal('P1-c: title 취소됨', env.aborted.join(','), TRACK_URLS.title);
    engine.setBgm('title'); // 취소 뒤 다시 선택 → 새 요청
    await flush();
    equal('P1-c: 다시 선택 시 새 요청(총 2회)', env.fetchLog.filter((u) => u === TRACK_URLS.title).length, 2);
    equal('P1-c: 새 요청으로 title 정상 재생 1회', env.sources.filter((s) => s.buffer?.url === TRACK_URLS.title).length, 1);
    equal('P1-c: desired = title', engine.getCurrentBgm(), 'title');
  }

  // ══ CMD-20261224-006 P0 — 700ms 취소 유예 경계 7조건 (가짜 시계 1ms 단위) ═════════════════
  // 사설 필드 접근은 테스트 전용(엔진 캐시·로딩 맵·유예 타이머 확인).
  const priv = (engine: SoundEngine) => engine as unknown as {
    bgmBuffers: Map<BgmTrack, unknown>;
    bgmLoading: Map<BgmTrack, Promise<AudioBuffer | null>>;
    bgmAbort: Map<BgmTrack, AbortController>;
    bgmAbortTimers: Map<BgmTrack, number>;
  };
  const cacheKeys = (engine: SoundEngine) => [...priv(engine).bgmBuffers.keys()].sort().join(',');
  const fetchesOf = (env: Env, track: BgmTrack) => env.fetchLog.filter((u) => u === TRACK_URLS[track]).length;
  const abortedOf = (env: Env, track: BgmTrack) => env.aborted.filter((u) => u === TRACK_URLS[track]).length;
  const startsOf = (env: Env, track: BgmTrack) => env.sources.filter((s) => s.started && s.buffer?.url === TRACK_URLS[track]).length;

  // ── P0-1. 유예 종료 직전(699ms) 같은 곡 재선택 → 진행 중 다운로드 재사용(취소 0·재다운로드 0) ──
  {
    const env = setupEnv();
    const dTitle = deferred();
    const dMirror = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? dTitle.promise : url === TRACK_URLS.mirror ? dMirror.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('mirror'); // title 취소 예약(700ms)
    env.advance(699);
    equal('P0-1: 699ms 시점 취소 0', env.aborted.length, 0);
    engine.setBgm('title'); // 유예 종료 직전 같은 곡 재선택
    equal('P0-1: 재선택 시 진행 중 Promise 재사용(요청 1회 유지)', fetchesOf(env, 'title'), 1);
    equal('P0-1: title 취소 예약 거둠(유예 타이머 없음)', priv(engine).bgmAbortTimers.has('title'), false);
    env.advance(2); // 701ms — 원래 예약 시각 경과
    await flush();
    equal('P0-1: 701ms 지나도 title 취소 0', abortedOf(env, 'title'), 0);
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('P0-1: 재사용한 다운로드로 title 정확히 1회 재생', startsOf(env, 'title'), 1);
    equal('P0-1: title 재다운로드 0(요청)·디코드 1회', `${fetchesOf(env, 'title')}/${env.decoded.filter((u) => u === TRACK_URLS.title).length}`, '1/1');
    env.advance(700); // 재선택 시점+700 → 이제 mirror 취소
    await flush();
    equal('P0-1: 재선택 뒤에는 mirror만 취소', env.aborted.join(','), TRACK_URLS.mirror);
    equal('P0-1: 최종 재생은 title 1회뿐', `${env.sources.length}/${cacheKeys(engine)}`, '1/title');
    equal('P0-1: 남은 유예 타이머 0', env.pendingTimers(700), 0);
  }

  // ── P0-2. 유예 종료 직후(701ms) 재선택 → 이전 요청 취소 후 새 다운로드 정상 시작 ──────────────
  {
    const env = setupEnv();
    let titleCalls = 0;
    const dTitle1 = deferred();
    const dTitle2 = deferred();
    const dMirror = deferred();
    env.setResponder((url) => {
      if (url === TRACK_URLS.mirror) return dMirror.promise;
      if (url !== TRACK_URLS.title) return notFound();
      titleCalls += 1;
      return titleCalls === 1 ? dTitle1.promise : dTitle2.promise;
    });
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('mirror');
    env.advance(700); // 정확히 유예 만료
    await flush();
    equal('P0-2: 700ms에 이전 title 요청 취소', abortedOf(env, 'title'), 1);
    env.advance(1); // 701ms
    engine.setBgm('title');
    await flush();
    equal('P0-2: 701ms 재선택 → 새 다운로드 시작(요청 2회)', fetchesOf(env, 'title'), 2);
    check('P0-2: 새 AbortController·Promise 등록', priv(engine).bgmAbort.has('title') && priv(engine).bgmLoading.has('title'), {
      abort: [...priv(engine).bgmAbort.keys()], loading: [...priv(engine).bgmLoading.keys()],
    });
    dTitle2.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('P0-2: 새 다운로드로 title 정확히 1회 재생', `${startsOf(env, 'title')}/${env.sources.length}`, '1/1');
    dTitle1.resolve(okResponse(TRACK_URLS.title)); // 취소된 이전 요청(이미 거부) — 무해
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('P0-2: 취소·떠난 곡은 미재생(desired=title 유지)', `${env.sources.length}/${engine.getCurrentBgm()}`, '1/title');
    env.advance(2000);
    await flush();
    equal('P0-2: 남은 타이머 0', env.pendingTimers(), 0);
  }

  // ── P0-3. 취소와 다운로드 완료가 동시 발생 → 잘못된 곡 재생 0 ────────────────────────────
  {
    // (a) 디코드 도중 취소 → 취소와 같은 시점에 디코드 완료
    const env = setupEnv();
    const dDec = deferred<AudioBuffer>();
    let titleDecodeCalls = 0;
    env.setDecodeHook((url) => (url === TRACK_URLS.title && (titleDecodeCalls += 1) === 1 ? dDec.promise : null));
    const dMirror = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? okResponse(url) : url === TRACK_URLS.mirror ? dMirror.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    await flush(5); // title 응답 완료·디코드 대기 중
    equal('P0-3a: title 디코드 대기 진입', env.decoded.filter((u) => u === TRACK_URLS.title).length, 1);
    engine.setBgm('mirror'); // title 취소 예약
    env.advance(700); // 취소 발생
    dDec.resolve(bufOf('title')); // 취소와 같은 시점에 디코드 완료
    await flush();
    equal('P0-3a: 취소·완료 동시 — title 재생 0', startsOf(env, 'title'), 0);
    equal('P0-3a: 취소된 title 버퍼 캐시 0', cacheKeys(engine), '');
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('P0-3a: 현재 곡 mirror만 1회 재생', `${startsOf(env, 'mirror')}/${env.sources.length}`, '1/1');
    equal('P0-3a: 캐시는 mirror만', cacheKeys(engine), 'mirror');
  }
  {
    // (b) 응답 완료와 취소를 같은 턴에 몰아서 발생
    const env = setupEnv();
    const dTitle = deferred();
    const dMirror = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? dTitle.promise : url === TRACK_URLS.mirror ? dMirror.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('mirror');
    dTitle.resolve(okResponse(TRACK_URLS.title));
    env.advance(700);
    await flush();
    equal('P0-3b: 응답·취소 동시 — title 재생 0', startsOf(env, 'title'), 0);
    equal('P0-3b: 취소된 title 캐시 0', cacheKeys(engine), '');
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('P0-3b: 현재 곡 mirror만 1회 재생', `${startsOf(env, 'mirror')}/${env.sources.length}/${cacheKeys(engine)}`, '1/1/mirror');
  }

  // ── P0-4. 취소된 이전 Promise의 늦은 종료(cleanup)가 같은 곡의 새 Promise 캐시를 삭제하지 않음 ──
  {
    const env = setupEnv();
    const dDec1 = deferred<AudioBuffer>();
    const dTitle2 = deferred();
    let titleDecodeCalls = 0;
    let titleCalls = 0;
    env.setDecodeHook((url) => (url === TRACK_URLS.title && (titleDecodeCalls += 1) === 1 ? dDec1.promise : null));
    const dMirror = deferred();
    env.setResponder((url) => {
      if (url === TRACK_URLS.mirror) return dMirror.promise;
      if (url !== TRACK_URLS.title) return notFound();
      titleCalls += 1;
      return titleCalls === 1 ? okResponse(url) : dTitle2.promise;
    });
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    await flush(5); // 1차 title 응답 완료·디코드 1 대기
    engine.setBgm('mirror');
    env.advance(700); // 1차 title 취소 — 디코드가 끝나지 않아 Promise 미종료
    await flush();
    equal('P0-4: 취소 직후 title 로딩 항목 제거', priv(engine).bgmLoading.has('title'), false);
    engine.setBgm('title'); // 같은 곡 새 요청(2차)
    await flush();
    const newPending = priv(engine).bgmLoading.get('title');
    const newController = priv(engine).bgmAbort.get('title');
    check('P0-4: 새 title Promise·AbortController 등록(요청 2회)', !!newPending && !!newController && fetchesOf(env, 'title') === 2, {
      fetches: fetchesOf(env, 'title'), hasLoading: priv(engine).bgmLoading.has('title'), hasAbort: priv(engine).bgmAbort.has('title'),
    });
    // 취소된 1차 Promise가 늦게 종료된다(디코드 완료 → cleanup 실행).
    dDec1.resolve(bufOf('title'));
    await flush();
    check('P0-4: 이전 Promise 늦은 cleanup이 새 Promise 캐시를 삭제하지 않음', priv(engine).bgmLoading.get('title') === newPending && priv(engine).bgmLoading.has('title'), {
      has: priv(engine).bgmLoading.has('title'),
    });
    check('P0-4: 이전 controller 정리가 새 AbortController를 지우지 않음', priv(engine).bgmAbort.get('title') === newController && priv(engine).bgmAbort.has('title'), {
      has: priv(engine).bgmAbort.has('title'),
    });
    equal('P0-4: 이전 곡 늦은 종료로 재생 0', env.sources.length, 0);
    equal('P0-4: 이전 곡 버퍼 캐시 0', cacheKeys(engine), '');
    dTitle2.resolve(okResponse(TRACK_URLS.title)); // 2차 요청 완료
    await flush();
    equal('P0-4: 새 요청 완료 → title 정확히 1회 재생', `${startsOf(env, 'title')}/${env.sources.length}`, '1/1');
    equal('P0-4: 캐시 title', cacheKeys(engine), 'title');
    engine.setBgm('mirror');
    engine.setBgm('title'); // 캐시 재사용 확인
    await flush();
    equal('P0-4: 캐시 재사용 — 추가 title 요청 0', fetchesOf(env, 'title'), 2);
  }

  // ── P0-5. 이미 디코딩 중인 이전 곡의 완료 → 현재 곡 재생·캐시 덮어쓰기 0 ─────────────────────
  {
    // (a) 유예 중 완료: 현재 곡은 mirror(로딩 중), 오래된 title 디코드가 먼저 끝남
    const env = setupEnv();
    const dDecTitle = deferred<AudioBuffer>();
    let titleDecodeCalls = 0;
    env.setDecodeHook((url) => (url === TRACK_URLS.title && (titleDecodeCalls += 1) === 1 ? dDecTitle.promise : null));
    const dMirror = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? okResponse(url) : url === TRACK_URLS.mirror ? dMirror.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    await flush(5); // title 디코드 대기
    engine.setBgm('mirror');
    env.advance(300); // 유예 중
    dDecTitle.resolve(bufOf('title'));
    await flush();
    equal('P0-5a: 유예 중 이전 곡 완료 — 재생 0', env.sources.length, 0);
    equal('P0-5a: 이전 곡 buffer 캐시 0', cacheKeys(engine), '');
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('P0-5a: 현재 곡 mirror만 1회 재생·캐시', `${startsOf(env, 'mirror')}/${env.sources.length}/${cacheKeys(engine)}`, '1/1/mirror');
    env.advance(1000);
    await flush();
    equal('P0-5a: 최종 재생·캐시 변화 없음', `${env.sources.length}/${startsOf(env, 'title')}/${cacheKeys(engine)}`, '1/0/mirror');
  }
  {
    // (b) 취소 뒤 완료: 현재 곡 mirror가 이미 재생·캐시된 뒤 이전 title 디코드가 끝남
    const env = setupEnv();
    const dDecTitle = deferred<AudioBuffer>();
    let titleDecodeCalls = 0;
    env.setDecodeHook((url) => (url === TRACK_URLS.title && (titleDecodeCalls += 1) === 1 ? dDecTitle.promise : null));
    env.setResponder((url) => (url === TRACK_URLS.title || url === TRACK_URLS.mirror ? okResponse(url) : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    await flush(5);
    const titleController = priv(engine).bgmAbort.get('title');
    engine.setBgm('mirror');
    env.advance(700); // title 취소(디코드 대기 중 — fetch는 이미 응답 완료)
    await flush();
    check('P0-5b: title 취소됨(컨트롤러 abort·로딩 항목 제거)', titleController?.signal.aborted === true && !priv(engine).bgmLoading.has('title'), {
      aborted: titleController?.signal.aborted, hasLoading: priv(engine).bgmLoading.has('title'),
    });
    equal('P0-5b: 현재 곡 mirror 재생·캐시', `${startsOf(env, 'mirror')}/${cacheKeys(engine)}`, '1/mirror');
    dDecTitle.resolve(bufOf('title')); // 이전 곡 완료가 뒤늦게 도착
    await flush();
    equal('P0-5b: 이전 곡 완료 뒤에도 현재 곡 재생 유지(추가/대체 재생 0)', `${env.sources.length}/${startsOf(env, 'mirror')}/${startsOf(env, 'title')}`, '1/1/0');
    equal('P0-5b: 이전 곡 완료가 캐시를 덮어쓰지 않음', cacheKeys(engine), 'mirror');
    env.advance(1000);
    await flush();
    equal('P0-5b: 남은 타이머 0', env.pendingTimers(), 0);
  }

  // ── P0-6. 미러 폴백(mirror→chrono)과 다운로드 취소 겹침 → 최신 재생 의도 유지 ────────────────
  {
    // (a) 폴백 다운로드 중 타이틀 복귀: 폴백까지 취소되고 최신 의도(title)만 재생
    const env = setupEnv();
    const dChronoFb = deferred();
    const dTitle = deferred();
    let chronoCalls = 0;
    env.setResponder((url) => {
      if (url === TRACK_URLS.mirror) return notFound(); // 미러 음원 실패 → chrono 폴백
      if (url === TRACK_URLS.chrono) { chronoCalls += 1; return chronoCalls === 1 ? dChronoFb.promise : okResponse(url); }
      if (url === TRACK_URLS.title) return dTitle.promise;
      return notFound();
    });
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    await flush(5); // mirror 404 → chrono 폴백 요청 시작
    equal('P0-6a: 요청 순서 mirror→chrono 폴백', env.fetchLog.map((u) => u.split('/').pop()).join(','), 'mirror.mp3,chrono.mp3');
    engine.setBgm('title');
    env.advance(700);
    await flush();
    equal('P0-6a: 취소 시 mirror·폴백 chrono 모두 중단', `${abortedOf(env, 'mirror')}/${abortedOf(env, 'chrono')}`, '0/1');
    equal('P0-6a: 취소된 폴백은 미재생', env.sources.length, 0);
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('P0-6a: 최신 의도 title만 1회 재생', `${startsOf(env, 'title')}/${env.sources.length}/${engine.getCurrentBgm()}`, '1/1/title');
    engine.setBgm('mirror'); // 다시 미러 선택 → 새 폴백 요청
    await flush(5);
    equal('P0-6a: 재선택 시 새 폴백 요청(mirror 2회·chrono 2회)', `${fetchesOf(env, 'mirror')}/${fetchesOf(env, 'chrono')}`, '2/2');
    check('P0-6a: 재선택 미러는 폴백(chrono 버퍼)으로 1회 재생 · desired=mirror',
      env.sources.length === 2 && env.sources[1]?.buffer?.url === TRACK_URLS.chrono && engine.getCurrentBgm() === 'mirror',
      { sources: env.sources.map((s) => s.buffer?.url), desired: engine.getCurrentBgm() });
    env.advance(2000);
    await flush();
    equal('P0-6a: 남은 타이머 0', env.pendingTimers(), 0);
  }
  {
    // (b) 폴백 다운로드 중 chrono를 직접 선택: 최신 직접 요청이 이기고 폴백은 유예 뒤 취소
    const env = setupEnv();
    const dFb = deferred();
    const dOwn = deferred();
    let chronoCalls = 0;
    env.setResponder((url) => {
      if (url === TRACK_URLS.mirror) return notFound();
      if (url === TRACK_URLS.chrono) { chronoCalls += 1; return chronoCalls === 1 ? dFb.promise : dOwn.promise; }
      return notFound();
    });
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    await flush(5); // mirror 404 → chrono 폴백(1번째) 대기
    engine.setBgm('chrono'); // chrono 직접 선택
    await flush(5);
    equal('P0-6b: chrono 직접 요청 시작(요청 2회)', fetchesOf(env, 'chrono'), 2);
    dOwn.resolve(okResponse(TRACK_URLS.chrono));
    await flush();
    equal('P0-6b: 최신 의도 chrono 1회 재생', `${startsOf(env, 'chrono')}/${env.sources.length}`, '1/1');
    env.advance(700);
    await flush();
    equal('P0-6b: 유예 뒤 취소되는 것은 mirror 폴백(mirror 자체 요청은 404 완료로 취소 없음)', `${abortedOf(env, 'mirror')}/${env.aborted.length}`, '0/1');
    check('P0-6b: 취소된 폴백 요청은 디코드 전 중단(chrono 디코드 1회뿐)', env.aborted[0] === TRACK_URLS.chrono && env.decoded.filter((u) => u === TRACK_URLS.chrono).length === 1,
      { aborted: env.aborted, decoded: env.decoded });
    equal('P0-6b: 폴백 취소가 현재 곡 재생·캐시를 덮어쓰지 않음', `${env.sources.length}/${startsOf(env, 'chrono')}/${cacheKeys(engine)}/${engine.getCurrentBgm()}`, '1/1/chrono/chrono');
    env.advance(1000);
    await flush();
    equal('P0-6b: 남은 타이머 0', env.pendingTimers(), 0);
  }

  // ── P0-7. 반복 타이틀·보스 전환 → 재생 누락·무한 재시도 0 ─────────────────────────────────
  {
    // (a) 순차 전환 10회: 매 전환마다 정확히 1회 재생, 종료 후 타이머·로딩·취소 항목 0
    const env = setupEnv();
    env.setAvailable([TRACK_URLS.title, TRACK_URLS.mirror]);
    const engine = new SoundEngine();
    engine.init();
    const seq: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      engine.setBgm('title');
      await flush(5);
      seq.push(env.sources.length);
      engine.setBgm('mirror');
      await flush(5);
      seq.push(env.sources.length);
    }
    let sequentialOk = seq.length === 10 && seq[0] === 1;
    for (let n = 1; n < seq.length; n += 1) if (seq[n] !== seq[n - 1] + 1) sequentialOk = false;
    check('P0-7a: 10회 전환 모두 재생 누락·중복 0', sequentialOk, seq);
    equal('P0-7a: title 5회·mirror 5회 재생', `${startsOf(env, 'title')}/${startsOf(env, 'mirror')}`, '5/5');
    equal('P0-7a: 요청은 전환당 1회(무한 재시도 0)', `${fetchesOf(env, 'title')}/${fetchesOf(env, 'mirror')}`, '5/5');
    env.advance(2000);
    await flush();
    equal('P0-7a: 종료 후 남은 타이머 0', env.pendingTimers(), 0);
    equal('P0-7a: 로딩·취소·유예 타이머 맵 정리', `${priv(engine).bgmLoading.size}/${priv(engine).bgmAbort.size}/${priv(engine).bgmAbortTimers.size}`, '0/0/0');
    equal('P0-7a: 캐시는 현재 곡 1개만', cacheKeys(engine), 'mirror');
    equal('P0-7a: 이전 소스 9개 정지·현재 소스 1개만 재생 중', `${env.sources.filter((s) => s.started && s.stopped).length}/${env.sources.filter((s) => s.started && !s.stopped).length}`, '9/1');
  }
  {
    // (b) 로딩 중 빠른 30회 왕복: 요청은 곡당 1회로 수렴, 마지막 곡만 1회 재생, 무한 재시도 0
    const env = setupEnv();
    const dTitle = deferred();
    const dMirror = deferred();
    let titleCalls = 0;
    env.setResponder((url) => {
      if (url === TRACK_URLS.title) { titleCalls += 1; return titleCalls === 1 ? dTitle.promise : okResponse(url); }
      if (url === TRACK_URLS.mirror) return dMirror.promise;
      return notFound();
    });
    const engine = new SoundEngine();
    engine.init();
    for (let i = 0; i < 30; i += 1) engine.setBgm(i % 2 === 0 ? 'title' : 'mirror'); // 마지막 = mirror
    await flush();
    equal('P0-7b: 30회 왕복에도 곡별 요청 1회(중복 다운로드 0)', `${fetchesOf(env, 'title')}/${fetchesOf(env, 'mirror')}`, '1/1');
    env.advance(700);
    await flush();
    equal('P0-7b: 유예 뒤 title만 취소', `${abortedOf(env, 'title')}/${abortedOf(env, 'mirror')}`, '1/0');
    dMirror.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('P0-7b: 마지막 곡 mirror만 정확히 1회 재생', `${startsOf(env, 'mirror')}/${env.sources.length}`, '1/1');
    equal('P0-7b: 무한 재시도 없음(추가 요청 0)', `${fetchesOf(env, 'title')}/${fetchesOf(env, 'mirror')}`, '1/1');
    env.advance(2000);
    await flush();
    equal('P0-7b: 남은 타이머·로딩 항목 0', `${env.pendingTimers()}/${priv(engine).bgmLoading.size}/${priv(engine).bgmAbortTimers.size}`, '0/0/0');
    // (c) 취소된 곡을 다시 선택하면 새 요청으로 정상 재생(복구 누락 0)
    engine.setBgm('title');
    await flush();
    equal('P0-7c: 취소된 title 재선택 시 새 요청(2회)', fetchesOf(env, 'title'), 2);
    equal('P0-7c: title 정상 재생 1회 · desired=title', `${startsOf(env, 'title')}/${engine.getCurrentBgm()}`, '1/title');
  }

  if (failures.length > 0) {
    console.error(`✗ soundBgm ${failures.length}건 실패 / ${passed}건 통과`);
    for (const f of failures.slice(0, 30)) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`✓ soundBgm 테스트 ${passed}건 모두 통과`);
}

void main();
