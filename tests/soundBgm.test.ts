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

type Env = {
  fetchLog: string[];
  aborted: string[];
  decoded: string[];
  sources: FakeSource[];
  gains: GainRec[];
  timers: Map<number, () => void>;
  storage: Map<string, string>;
  setAvailable: (urls: string[]) => void;
  setResponder: (fn: (url: string) => Promise<FakeResponse> | FakeResponse) => void;
  setDecodeFail: (v: boolean) => void;
  flushTimers: () => void;
};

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
  const timers = new Map<number, () => void>();
  let nextTimerId = 1;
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
      const track = trackOf(url);
      return { url, duration: track ? DURATION[track] : 1 } as unknown as AudioBuffer;
    },
  });

  const win = {
    AudioContext: function () { return makeCtx(); },
    setTimeout: (fn: () => void) => { const id = nextTimerId; nextTimerId += 1; timers.set(id, fn); return id; },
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

  return {
    fetchLog, aborted, decoded, sources, gains, timers, storage,
    setAvailable: (urls: string[]) => { available = new Set(urls); responder = (url) => (available.has(url) ? okResponse(url) : notFound()); },
    setResponder: (fn) => { responder = fn; },
    setDecodeFail: (v: boolean) => { decodeFail = v; },
    flushTimers: () => { const list = [...timers.entries()]; timers.clear(); for (const [, fn] of list) fn(); },
  };
}

const flush = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));

function deferred(): { promise: Promise<FakeResponse>; resolve: (r: FakeResponse) => void } {
  let resolve!: (r: FakeResponse) => void;
  const promise = new Promise<FakeResponse>((res) => { resolve = res; });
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

  if (failures.length > 0) {
    console.error(`✗ soundBgm ${failures.length}건 실패 / ${passed}건 통과`);
    for (const f of failures.slice(0, 30)) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`✓ soundBgm 테스트 ${passed}건 모두 통과`);
}

void main();
