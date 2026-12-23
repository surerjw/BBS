/**
 * BGM 로딩·Glitch 사운드 단위 테스트 (2026-12-22 P0-2 → 2026-12-23 Glitch 전용 BGM/SFX → 2026-12-23 음원 제외 테스트 Preview).
 * 실행: npm run test:sound
 *
 * 검증 범위
 * - Glitch 음원 제외 임시 폴백: `BGM_TEMP_ASSET.glitch = 'mirror'` — mirror.mp3 직접 요청 1건 · 디코딩 · loop 재생(glitch.mp3 요청 0)
 * - 논리 트랙 ID(glitch)·desired·token 유지, 기존 4보스·타이틀 5트랙 회귀(각 실제 파일 우선 요청)
 * - 오류 폴백: mirror.mp3 실패 시 chrono.mp3 폴백 / glitch(임시 매핑 mirror)도 mirror→chrono 2건 뒤 무음(재시도 없음)
 * - 디코드 실패 안전 처리(무한 재시도 없음)
 * - 빠른 화면 전환(A→B→A)에서 진행 중 요청 공유 — 원하는 트랙이 누락 없이 재생, 오래된 응답은 미재생
 * - 음소거·음량·저장 설정 보존
 * - Glitch 전용 SFX 7종(카드 등장·규칙 적용·G2 방향 전환·G3 충전/발동·G5 생성 직전 신호·반격):
 *   결정적 합성 · 450~2,600Hz 중고역 정보음 포함 · 게임 Math.random 미소비 · 쿨다운 · 음소거 준수
 */
import {
  BGM_FALLBACK,
  BGM_TEMP_ASSET,
  SoundEngine,
  sfx,
  type BgmTrack,
} from '../src/game/sound';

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
type FakeSource = {
  buffer: { url: string } | null;
  loop: boolean;
  started: boolean;
  stopped: boolean;
  connect: () => void;
  disconnect: () => void;
  start: () => void;
  stop: () => void;
  playbackRate: { value: number };
};

function param() {
  return {
    value: 0,
    setValueAtTime: () => {},
    setTargetAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    cancelScheduledValues: () => {},
  };
}

const BASE = '/BBS/audio/';
const TRACK_URLS: Record<BgmTrack, string> = {
  title: `${BASE}title.mp3`,
  chrono: `${BASE}chrono.mp3`,
  gearknight: `${BASE}gearknight.mp3`,
  void: `${BASE}void.mp3`,
  mirror: `${BASE}mirror.mp3`,
  glitch: `${BASE}glitch.mp3`,
};

type Env = {
  fetchLog: string[];
  decoded: string[];
  sources: FakeSource[];
  storage: Map<string, string>;
  setAvailable: (urls: string[]) => void;
  setResponder: (fn: (url: string) => Promise<FakeResponse> | FakeResponse) => void;
  setDecodeFail: (v: boolean) => void;
  response: (url: string, ok: boolean) => FakeResponse;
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

function setupEnv(): Env {
  const fetchLog: string[] = [];
  const decoded: string[] = [];
  const sources: FakeSource[] = [];
  const storage = new Map<string, string>();
  let available = new Set<string>();
  let decodeFail = false;
  let responder: (url: string) => Promise<FakeResponse> | FakeResponse = (url) =>
    available.has(url) ? okResponse(url) : notFound();

  const makeCtx = () => {
    const ctx = {
      currentTime: 0,
      sampleRate: 44100,
      state: 'running',
      destination: {},
      resume: () => Promise.resolve(),
      createDynamicsCompressor: () => ({
        threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
        connect: () => {}, disconnect: () => {},
      }),
      createGain: () => ({ gain: param(), connect: () => {}, disconnect: () => {} }),
      createBuffer: (_ch: number, len: number, rate: number) => ({
        duration: len / rate,
        getChannelData: () => new Float32Array(len),
      }),
      createBufferSource: () => {
        const source: FakeSource = {
          buffer: null,
          loop: false,
          started: false,
          stopped: false,
          playbackRate: { value: 0 },
          connect: () => {},
          disconnect: () => {},
          start: () => { source.started = true; },
          stop: () => { source.stopped = true; },
        };
        sources.push(source);
        return source;
      },
      createBiquadFilter: () => ({
        type: '', frequency: param(), Q: param(), connect: () => {}, disconnect: () => {},
      }),
      decodeAudioData: async (data: ArrayBuffer & { url?: string }) => {
        if (decodeFail) throw new Error('decode fail');
        decoded.push(data.url ?? '');
        return { url: data.url, duration: 1 } as unknown as AudioBuffer;
      },
    };
    return ctx;
  };

  const win = {
    AudioContext: function () { return makeCtx(); },
    setTimeout: () => 0,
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
  (globalThis as unknown as { fetch: unknown }).fetch = (input: unknown) => {
    const url = String(input);
    fetchLog.push(url);
    return Promise.resolve(responder(url));
  };

  return {
    fetchLog, decoded, sources, storage,
    setAvailable: (urls: string[]) => { available = new Set(urls); responder = (url) => (available.has(url) ? okResponse(url) : notFound()); },
    setResponder: (fn) => { responder = fn; },
    setDecodeFail: (v: boolean) => { decodeFail = v; },
    response: (url: string, ok: boolean) => (ok ? okResponse(url) : notFound()),
  };
}

const flush = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));

function deferred(): { promise: Promise<FakeResponse>; resolve: (r: FakeResponse) => void } {
  let resolve!: (r: FakeResponse) => void;
  const promise = new Promise<FakeResponse>((res) => { resolve = res; });
  return { promise, resolve };
}

// ── SFX 계측용 가짜 AudioContext ───────────────────────────────────────────────
type OscRec = { type: string; first: number; ramp: number | null; started: boolean };
type SfxEnv = { oscs: OscRec[]; noises: number; gains: number };

function setupSfxEnv(): SfxEnv {
  const storage = new Map<string, string>();
  const oscs: OscRec[] = [];
  const env: SfxEnv = { oscs, noises: 0, gains: 0 };

  const recParam = (rec: { first?: number; ramp?: number | null }) => ({
    value: 0,
    setValueAtTime: (v: number) => { rec.first = v; },
    exponentialRampToValueAtTime: (v: number) => { rec.ramp = v; },
    setTargetAtTime: () => {},
    cancelScheduledValues: () => {},
  });

  const makeCtx = () => ({
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: {},
    resume: () => Promise.resolve(),
    createDynamicsCompressor: () => ({
      threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
      connect: () => {}, disconnect: () => {},
    }),
    createGain: () => { env.gains += 1; return { gain: recParam({}), connect: () => {}, disconnect: () => {} }; },
    createBuffer: (_ch: number, len: number, rate: number) => ({
      duration: len / rate,
      getChannelData: () => new Float32Array(len),
    }),
    createOscillator: () => {
      const rec: OscRec = { type: '', first: 0, ramp: null, started: false };
      oscs.push(rec);
      const osc: Record<string, unknown> = {
        frequency: recParam(rec),
        connect: () => {},
        disconnect: () => {},
        start: () => { rec.started = true; },
        stop: () => {},
        onended: null,
      };
      Object.defineProperty(osc, 'type', { get: () => rec.type, set: (v: string) => { rec.type = v; } });
      return osc;
    },
    createBufferSource: () => {
      env.noises += 1;
      return {
        buffer: null, loop: false, playbackRate: { value: 0 },
        connect: () => {}, disconnect: () => {},
        start: () => {}, stop: () => {},
      };
    },
    createBiquadFilter: () => ({
      type: '', frequency: recParam({}), Q: { value: 0 }, connect: () => {}, disconnect: () => {},
    }),
    decodeAudioData: async () => ({} as AudioBuffer),
  });

  const win = {
    AudioContext: function () { return makeCtx(); },
    // 즉시 실행: scheduleRelease가 바로 보이스 카운트를 돌려준다(테스트 목적).
    setTimeout: (fn: () => void) => { fn(); return 0; },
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
  (globalThis as unknown as { fetch: unknown }).fetch = () => Promise.resolve(notFound());
  return env;
}

const GLITCH_SFX = [
  'glitchCard',
  'glitchRule',
  'glitchRewindFlip',
  'glitchTileCharge',
  'glitchTileBlast',
  'glitchPacketSignal',
  'glitchCounter',
] as const;

async function main(): Promise<void> {
  // ── 1. 매핑 상수 ────────────────────────────────────────────────────────────
  equal('BGM_TEMP_ASSET.glitch = mirror(음원 제외 임시 매핑)', BGM_TEMP_ASSET.glitch, 'mirror');
  equal('BGM_TEMP_ASSET 항목 1(glitch만 임시 매핑)', Object.keys(BGM_TEMP_ASSET).length, 1);
  equal('BGM_FALLBACK.mirror = chrono(오류 폴백 유지)', BGM_FALLBACK.mirror, 'chrono');
  equal('BGM_FALLBACK.glitch 없음(glitch 전용 오류 폴백 항목 없음)', BGM_FALLBACK.glitch, undefined);

  // ── 2. Glitch: 임시 매핑으로 mirror.mp3 요청 1건 · 디코드 · loop(glitch.mp3 요청 0) ──
  {
    const env = setupEnv();
    env.setAvailable([TRACK_URLS.mirror, TRACK_URLS.chrono]);
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('glitch');
    await flush();
    equal('glitch 임시 매핑 요청 1건', env.fetchLog.length, 1);
    equal('glitch 첫 요청 = mirror.mp3(임시 폴백)', env.fetchLog[0], TRACK_URLS.mirror);
    check('glitch.mp3 요청 0건', !env.fetchLog.includes(TRACK_URLS.glitch), env.fetchLog);
    equal('mirror.mp3 디코딩 1건', env.decoded.length, 1);
    equal('디코딩 대상 mirror.mp3', env.decoded[0], TRACK_URLS.mirror);
    equal('loop 소스 1개', env.sources.length, 1);
    check('loop 소스 재생 시작', env.sources[0]?.started === true);
    equal('loop = true', env.sources[0]?.loop, true);
    equal('재생 버퍼 = mirror.mp3', env.sources[0]?.buffer?.url, TRACK_URLS.mirror);
    equal('논리 트랙 ID 유지(glitch)', engine.getCurrentBgm(), 'glitch');
    equal('AudioContext running', engine.getAudioState(), 'running');
  }

  // ── 3. 타이틀·기존 4보스 트랙 회귀: 각 실제 파일을 먼저 요청 ──────────────────
  for (const track of ['title', 'chrono', 'gearknight', 'void', 'mirror'] as BgmTrack[]) {
    const env = setupEnv();
    env.setAvailable(Object.values(TRACK_URLS));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm(track);
    await flush();
    equal(`${track}: 요청 1건`, env.fetchLog.length, 1);
    equal(`${track}: 실제 파일 우선 요청`, env.fetchLog[0], TRACK_URLS[track]);
    equal(`${track}: 소스 1개 재생`, env.sources.length, 1);
    equal(`${track}: 버퍼`, env.sources[0]?.buffer?.url, TRACK_URLS[track]);
    equal(`${track}: desired`, engine.getCurrentBgm(), track);
  }

  // ── 4. 오류 폴백: mirror.mp3 실패 → chrono.mp3 ────────────────────────────────
  {
    const env = setupEnv();
    env.setAvailable([TRACK_URLS.chrono]);
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    await flush();
    equal('mirror 실패 시 요청 2건(mirror→chrono)', env.fetchLog.join(','), `${TRACK_URLS.mirror},${TRACK_URLS.chrono}`);
    equal('chrono 폴백 재생', env.sources[0]?.buffer?.url, TRACK_URLS.chrono);
  }

  // ── 5. 모두 실패: glitch(임시 매핑 mirror)는 mirror→chrono 2건 뒤 무음 · 무한 재시도 0 ──
  {
    const env = setupEnv();
    env.setAvailable([]);
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('glitch');
    await flush();
    equal('glitch 실패 요청 = mirror→chrono 2건(glitch.mp3 요청 없음)', env.fetchLog.join(','), `${TRACK_URLS.mirror},${TRACK_URLS.chrono}`);
    check('glitch 실패 시 glitch.mp3 요청 0', !env.fetchLog.includes(TRACK_URLS.glitch), env.fetchLog);
    equal('실패 시 소스 0', env.sources.length, 0);
    await flush(120);
    equal('120ms 뒤에도 재시도 없음(요청 2건 유지)', env.fetchLog.length, 2);
  }
  {
    const env = setupEnv();
    env.setAvailable([]);
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('mirror');
    await flush();
    equal('mirror·chrono 모두 실패 시 요청 2건', env.fetchLog.join(','), `${TRACK_URLS.mirror},${TRACK_URLS.chrono}`);
    equal('모두 실패 시 소스 0', env.sources.length, 0);
    await flush(120);
    equal('모두 실패 뒤 재시도 없음(요청 2건 유지)', env.fetchLog.length, 2);
  }

  // ── 6. 디코드 실패: 안전 종료 · 재시도 없음 ──────────────────────────────────
  {
    const env = setupEnv();
    env.setAvailable([TRACK_URLS.mirror]);
    env.setDecodeFail(true);
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('glitch');
    await flush();
    equal('디코드 실패 시 요청 1건(mirror.mp3)', env.fetchLog.join(','), TRACK_URLS.mirror);
    equal('디코드 실패 시 소스 0', env.sources.length, 0);
    await flush(120);
    equal('디코드 실패 뒤 재시도 없음', env.fetchLog.length, 1);
  }

  // ── 7. A→B→A: 진행 중 요청 공유 — 원하는 트랙이 누락 없이 재생 ────────────────
  {
    const env = setupEnv();
    const dTitle = deferred();
    const dGlitch = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? dTitle.promise : url === TRACK_URLS.mirror ? dGlitch.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('glitch');
    engine.setBgm('title');
    equal('A→B→A 중복 요청 없음: title·glitch(mirror.mp3) 각 1건', env.fetchLog.join(','), `${TRACK_URLS.title},${TRACK_URLS.mirror}`);
    // 먼저 시작된 glitch(mirror.mp3)가 나중에 끝나도 새 전환(token)의 제목이 재생돼야 한다.
    dGlitch.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('오래된 glitch 응답은 미재생', env.sources.length, 0);
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('되돌아온 title 재생 1건', env.sources.length, 1);
    equal('재생 트랙 title', env.sources[0]?.buffer?.url, TRACK_URLS.title);
    equal('desired title 유지', engine.getCurrentBgm(), 'title');
  }

  // ── 8. A→B→A(반대 순서): title이 먼저 끝나고 오래된 glitch가 뒤늦게 끝남 ──────
  {
    const env = setupEnv();
    const dTitle = deferred();
    const dGlitch = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? dTitle.promise : url === TRACK_URLS.mirror ? dGlitch.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('glitch');
    engine.setBgm('title');
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('title 먼저 재생', env.sources[0]?.buffer?.url, TRACK_URLS.title);
    dGlitch.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('뒤늦은 오래된 glitch 응답 추가 재생 0', env.sources.length, 1);
  }

  // ── 9. A→B(전환): 오래된 A 응답은 재생되지 않고 B만 재생 ─────────────────────
  {
    const env = setupEnv();
    const dTitle = deferred();
    const dGlitch = deferred();
    env.setResponder((url) => (url === TRACK_URLS.title ? dTitle.promise : url === TRACK_URLS.mirror ? dGlitch.promise : notFound()));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    engine.setBgm('glitch');
    dGlitch.resolve(okResponse(TRACK_URLS.mirror));
    await flush();
    equal('B(mirror.mp3·glitch 임시 폴백)만 재생', env.sources.length, 1);
    equal('재생 버퍼 mirror.mp3', env.sources[0]?.buffer?.url, TRACK_URLS.mirror);
    dTitle.resolve(okResponse(TRACK_URLS.title));
    await flush();
    equal('뒤늦은 A(title) 응답 미재생', env.sources.length, 1);
  }

  // ── 10. 트랙 전환 크로스페이드: 새 소스 1개만 추가되고 이전 소스는 페이드 종료 ──
  {
    const env = setupEnv();
    env.setAvailable(Object.values(TRACK_URLS));
    const engine = new SoundEngine();
    engine.init();
    engine.setBgm('title');
    await flush();
    engine.setBgm('glitch');
    await flush();
    equal('전환 후 소스 2개(이전+새 소스)', env.sources.length, 2);
    equal('새 소스 = mirror.mp3(glitch 임시 폴백)', env.sources[1]?.buffer?.url, TRACK_URLS.mirror);
    equal('새 소스 loop', env.sources[1]?.loop, true);
    equal('요청: title→mirror(glitch)', env.fetchLog.join(','), `${TRACK_URLS.title},${TRACK_URLS.mirror}`);
    equal('desired glitch', engine.getCurrentBgm(), 'glitch');
  }

  // ── 11. 음소거·음량·저장 설정 보존 ────────────────────────────────────────────
  {
    const env = setupEnv();
    env.setAvailable(Object.values(TRACK_URLS));
    const engine = new SoundEngine();
    engine.setBgmVolume(0.3);
    engine.setMuted(true);
    engine.setBgmEnabled(false);
    const saved = JSON.parse(env.storage.get('clocktower.audio.v2') ?? '{}');
    equal('저장: muted', saved.muted, true);
    equal('저장: bgmEnabled', saved.bgmEnabled, false);
    equal('저장: bgmVolume', saved.bgmVolume, 0.3);
    // 새 엔진이 저장 설정을 그대로 읽는다(음소거/음량 보존).
    const next = new SoundEngine();
    const s = next.getSettings();
    equal('복원: muted', s.muted, true);
    equal('복원: bgmEnabled', s.bgmEnabled, false);
    equal('복원: bgmVolume', s.bgmVolume, 0.3);
    // 음소거 상태에서도 BGM 로딩·desired는 유지된다(버스 게인만 0).
    next.init();
    next.setBgm('glitch');
    await flush();
    equal('음소거 중에도 glitch→mirror.mp3 요청 1건', env.fetchLog.join(','), TRACK_URLS.mirror);
    equal('음소거 중 desired glitch', next.getCurrentBgm(), 'glitch');
  }

  // ── 12. Glitch 전용 SFX 7종: 결정적 합성 · 중고역 가청성 · 게임 RNG 미소비 ─────
  {
    const signatures: string[] = [];
    for (const name of GLITCH_SFX) {
      const env = setupSfxEnv();
      const engine = new SoundEngine();
      engine.init();
      const realRandom = Math.random;
      let randomCalls = 0;
      Math.random = () => { randomCalls += 1; return realRandom(); };
      let threw: unknown = null;
      try { engine.play(name); } catch (e) { threw = e; } finally { Math.random = realRandom; }
      check(`${name}: 예외 없이 재생`, threw === null, String(threw));
      check(`${name}: 오디오 노드 생성(오실레이터+노이즈 > 0)`, env.oscs.length + env.noises > 0, { oscs: env.oscs.length, noises: env.noises });
      check(`${name}: 게임 Math.random 미소비(오디오 전용 난수원만 사용)`, randomCalls === 0, randomCalls);
      check(`${name}: 오실레이터 전부 시작됨`, env.oscs.every((o) => o.started), env.oscs);
      const overlaps = (o: OscRec) => {
        const lo = Math.min(o.first, o.ramp ?? o.first);
        const hiV = Math.max(o.first, o.ramp ?? o.first);
        return hiV >= 450 && lo <= 2600;
      };
      check(`${name}: 450~2,600Hz 중고역 정보음(오실레이터 또는 노이즈) 포함`, env.oscs.some(overlaps) || env.noises > 0, env.oscs);
      check(`${name}: 톤이 가시음역(20Hz~8kHz) 안`, env.oscs.every((o) => o.first >= 40 && o.first <= 8000 && (o.ramp === null || (o.ramp >= 40 && o.ramp <= 8000))), env.oscs);
      signatures.push(env.oscs.map((o) => `${o.type}:${o.first}${o.ramp === null ? '' : `>${o.ramp}`}`).join('|'));
    }
    check('Glitch SFX 7종 음향 지문이 서로 다름(구분 가능)', new Set(signatures).size === GLITCH_SFX.length, signatures);
  }

  // ── 13. Glitch SFX: 쿨다운 · 음소거 · 겹침 예산 ───────────────────────────────
  {
    // 같은 효과를 같은 그룹 쿨다운 안에 두 번 요청하면 두 번째는 재생되지 않는다.
    const env = setupSfxEnv();
    const engine = new SoundEngine();
    engine.init();
    engine.play('glitchCard');
    const firstNodes = env.oscs.length + env.noises;
    engine.play('glitchCard');
    equal('glitchCard 연속 2회 중 두 번째는 쿨다운으로 차단', env.oscs.length + env.noises, firstNodes);
  }
  {
    // 음소거 상태에서는 노드를 만들지 않는다(즉시 반영).
    const env = setupSfxEnv();
    const engine = new SoundEngine();
    engine.setMuted(true);
    engine.init();
    engine.play('glitchTileBlast');
    equal('음소거 중 Glitch SFX 노드 0', env.oscs.length + env.noises, 0);
    engine.setMuted(false);
    engine.play('glitchTileBlast');
    check('음소거 해제 직후 Glitch SFX 재생', env.oscs.length + env.noises > 0);
  }
  {
    // 여러 Glitch 효과음이 연달아 겹쳐도 예외 없이 모두 발음 예산 안에서 처리된다.
    const env = setupSfxEnv();
    const engine = new SoundEngine();
    engine.init();
    const realRandom = Math.random;
    let randomCalls = 0;
    Math.random = () => { randomCalls += 1; return realRandom(); };
    try { for (const name of GLITCH_SFX) engine.play(name); } finally { Math.random = realRandom; }
    check('Glitch SFX 7종 연속 재생 모두 노드 생성', env.oscs.length + env.noises >= 15, { oscs: env.oscs.length, noises: env.noises });
    equal('Glitch SFX 7종 연속 재생 중 게임 Math.random 0', randomCalls, 0);
  }
  {
    // sfx 헬퍼가 Glitch 7종을 모두 노출한다.
    for (const name of GLITCH_SFX) check(`sfx.${name} 헬퍼 존재`, typeof (sfx as Record<string, unknown>)[name] === 'function');
  }

  if (failures.length > 0) {
    console.error(`✗ soundBgm ${failures.length}건 실패 / ${passed}건 통과`);
    for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`✓ soundBgm 테스트 ${passed}건 모두 통과`);
}

void main();
