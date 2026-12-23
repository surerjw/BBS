/**
 * 사운드 이펙트 합성기 — Web Audio API.
 *
 * 외부 mp3/wav 파일을 쓰지 않고 오실레이터·노이즈·필터로 모든 효과음을 만든다.
 * GitHub Pages처럼 정적 호스팅에서도 추가 자산 로딩 없이 동작하고,
 * 모바일 Safari/Chrome의 자동재생 정책은 첫 사용자 제스처에서 AudioContext를
 * 깨우는 방식으로 처리한다.
 *
 * 설계 기준(ChatGPT 상의안 반영):
 * - 크로노: 중·고음, Sine/Square, 짧고 날카로운 시계 소리
 * - 기어 나이트: 저·중음의 묵직함 + 1~2.6kHz 금속 배음. 휴대폰 스피커에서도 들리도록
 *   저역만 남기지 않고 중·고역 금속음을 함께 겹친다.
 * - 공용: 짧고 명확한 피드백, 일반 반격과 완벽한 반격은 음높이/길이로 구분
 * - 겹침 방지: 그룹별 쿨다운·동시 발음 한도 + 전역 14발음 + 마스터 컴프레서
 * - 배경음악: public/audio/*.mp3를 디코딩해 loop 재생. 화면별 크로스페이드, 설정은 localStorage.
 */

export type SfxName =
  | 'uiClick'
  | 'bossSelect'
  | 'battleStart'
  | 'playerHit'
  | 'counterReady'
  | 'counterHit'
  | 'perfectCounter'
  | 'victory'
  | 'defeat'
  | 'miss'
  | 'chronoHand'
  | 'chronoRadial'
  | 'chronoHourglass'
  | 'hourglassFlip'
  | 'chronoBladeWarn'
  | 'chronoLaser'
  | 'chronoPhase'
  | 'chronoRampage'
  | 'timeReverse'
  | 'gearThrow'
  | 'gearReturn'
  | 'gearChain'
  | 'rotorStart'
  | 'rotorLoop'
  | 'slashWarn'
  | 'slashHit'
  | 'gearPhase'
  | 'gearCycle'
  | 'gearRampage'
  | 'voidPull'
  | 'voidCollapseWarn'
  | 'voidCollapseBlast'
  | 'voidFlip'
  | 'voidOrbit'
  | 'voidCompress'
  | 'voidPhase'
  | 'voidCycle'
  | 'voidRampage'
  | 'mirrorWarnBody'
  | 'mirrorWarnClone'
  | 'mirrorFire'
  | 'mirrorFireClone'
  | 'mirrorClone'
  | 'mirrorPhase';

type ToneSpec = {
  type: OscillatorType;
  from: number;
  to?: number;
  duration: number;
  attack?: number;
  gain?: number;
  filterType?: BiquadFilterType;
  filterFrom?: number;
  filterTo?: number;
  q?: number;
  delay?: number;
};

type NoiseSpec = {
  duration: number;
  attack?: number;
  gain?: number;
  filterType?: BiquadFilterType;
  filterFrom?: number;
  filterTo?: number;
  q?: number;
  delay?: number;
  rate?: number;
};

type VoiceToken = { name: SfxName; released: boolean };

export type BgmTrack = 'title' | 'chrono' | 'gearknight' | 'void' | 'mirror';

type SoundSettings = {
  /** 효과음과 배경음악을 함께 끄는 마스터 음소거 */
  muted: boolean;
  /** 효과음 사용 여부 */
  sfxEnabled: boolean;
  /** 효과음 음량 (0~1) */
  volume: number;
  /** 배경음악 사용 여부 */
  bgmEnabled: boolean;
  /** 배경음악 음량 (0~1) */
  bgmVolume: number;
};

const SETTINGS_KEY = 'clocktower.audio.v2';
const MUTE_KEY = 'clocktower.sfx.muted';
const VOLUME_KEY = 'clocktower.sfx.volume';
const DEFAULT_VOLUME = 0.7;
const DEFAULT_BGM_VOLUME = 0.45;

/**
 * CMD-20261222-006 P1-B: 사운드 전용 난수원.
 *
 * 노이즈 버퍼 생성(1.5s×sampleRate ≈ 66,150회)·버스트 재생 오프셋이 게임의 `Math.random`을
 * 소비하면 오디오 ON/OFF·해금·로딩 순서에 따라 게임 난수 수열(패턴·탄도)이 달라진다.
 * 오디오 쪽은 이 독립 난수원만 쓴다 — 시드는 매 로드마다 새 엔트로피(crypto.getRandomValues,
 * 없으면 시간 기반)이며 **고정 시드가 아니다**. 게임 RNG API·확률·수치는 바꾸지 않는다.
 */
function createAudioRandom(): () => number {
  let state = 0x9e3779b9 >>> 0;
  try {
    const c = globalThis.crypto;
    if (c && typeof c.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      c.getRandomValues(buf);
      state = (buf[0] ^ (buf[0] >>> 16)) >>> 0 || 0x9e3779b9;
    } else {
      const now = typeof performance !== 'undefined' ? Math.floor(performance.now() * 1000) : 0;
      state = ((Date.now() & 0xffffffff) ^ Math.imul(now & 0xffffffff, 0x85ebca6b)) >>> 0 || 0x9e3779b9;
    }
  } catch {
    state = (Date.now() >>> 0) || 0x9e3779b9;
  }
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let audioRandom: (() => number) | null = null;
function nextAudioRandom(): number {
  if (!audioRandom) audioRandom = createAudioRandom();
  return audioRandom();
}

/** GitHub Pages 하위 경로에서도 찾을 수 있도록 Vite base를 붙인다. */
const BGM_BASE = `${import.meta.env.BASE_URL}audio/`;
const BGM_URLS: Record<BgmTrack, string> = {
  title: `${BGM_BASE}title.mp3`,
  chrono: `${BGM_BASE}chrono.mp3`,
  gearknight: `${BGM_BASE}gearknight.mp3`,
  void: `${BGM_BASE}void.mp3`,
  mirror: `${BGM_BASE}mirror.mp3`,
};
/**
 * 음원이 아직 없는 트랙의 **임시 폴백**.
 *
 * `mirror.mp3`(오리지널 2성부 캐논)는 S4-D에서 별도 승인 후 제작한다.
 * 그 전까지 미러 전투는 같은 시계탑 홀의 크로노 트랙을 빌려 쓴다 —
 * 파일이 없으면 `fetch`가 실패해 무음이 되므로, 폴백을 명시해 둔다.
 */
export const BGM_FALLBACK: Partial<Record<BgmTrack, BgmTrack>> = {
  mirror: 'chrono',
};
/**
 * CMD-20261224-005 P1: 재생 대상이 바뀐 뒤 이전 곡 다운로드를 취소하기까지의 유예(ms).
 * 같은 곡을 곧바로 다시 고르는 경우(예: 미러 → 타이틀 → 즉시 미러 재입장)에 취소·재다운로드를
 * 반복하지 않고 진행 중 다운로드를 그대로 재사용하게 한다.
 */
const BGM_ABORT_GRACE_MS = 700;
/** 전역 동시 발음 상한 — 폭주 구간에서도 오디오 스레드가 포화되지 않게 한다. */
const MAX_GLOBAL_VOICES = 14;

/** 그룹별 쿨다운(ms)과 동시 발음 한도. */
const SFX_LIMITS: Record<SfxName, { cooldown: number; voices: number }> = {
  uiClick: { cooldown: 40, voices: 3 },
  bossSelect: { cooldown: 120, voices: 2 },
  battleStart: { cooldown: 600, voices: 1 },
  playerHit: { cooldown: 250, voices: 1 },
  counterReady: { cooldown: 200, voices: 2 },
  counterHit: { cooldown: 100, voices: 2 },
  perfectCounter: { cooldown: 100, voices: 2 },
  victory: { cooldown: 1500, voices: 1 },
  defeat: { cooldown: 1500, voices: 1 },
  miss: { cooldown: 300, voices: 1 },
  chronoHand: { cooldown: 65, voices: 4 },
  chronoRadial: { cooldown: 180, voices: 3 },
  chronoHourglass: { cooldown: 320, voices: 2 },
  hourglassFlip: { cooldown: 240, voices: 2 },
  chronoBladeWarn: { cooldown: 300, voices: 3 },
  chronoLaser: { cooldown: 120, voices: 3 },
  chronoPhase: { cooldown: 500, voices: 1 },
  chronoRampage: { cooldown: 900, voices: 1 },
  timeReverse: { cooldown: 900, voices: 1 },
  gearThrow: { cooldown: 80, voices: 4 },
  gearReturn: { cooldown: 120, voices: 3 },
  gearChain: { cooldown: 90, voices: 3 },
  rotorStart: { cooldown: 400, voices: 1 },
  rotorLoop: { cooldown: 260, voices: 2 },
  slashWarn: { cooldown: 260, voices: 3 },
  slashHit: { cooldown: 140, voices: 3 },
  gearPhase: { cooldown: 500, voices: 1 },
  gearCycle: { cooldown: 900, voices: 1 },
  gearRampage: { cooldown: 900, voices: 1 },
  // Void: 낮은 흡인 저음 + 위로 솟는 긴장음. 휴대폰 스피커에서도 들리도록 900~2600Hz 성분을 겹친다.
  voidPull: { cooldown: 420, voices: 1 },
  voidCollapseWarn: { cooldown: 260, voices: 2 },
  voidCollapseBlast: { cooldown: 220, voices: 2 },
  voidFlip: { cooldown: 500, voices: 1 },
  voidOrbit: { cooldown: 150, voices: 3 },
  voidCompress: { cooldown: 600, voices: 1 },
  voidPhase: { cooldown: 500, voices: 1 },
  voidCycle: { cooldown: 900, voices: 1 },
  voidRampage: { cooldown: 900, voices: 1 },
  // Mirror: 예고음은 **1초 안에 같은 음을 두 번 내지 않는다**(중복 재생은 '한 사건'으로 들린다).
  mirrorWarnBody: { cooldown: 900, voices: 2 },
  mirrorWarnClone: { cooldown: 900, voices: 2 },
  mirrorFire: { cooldown: 90, voices: 3 },
  mirrorFireClone: { cooldown: 120, voices: 2 },
  mirrorClone: { cooldown: 420, voices: 1 },
  mirrorPhase: { cooldown: 500, voices: 1 },
};

function readStoredSettings(): SoundSettings {
  const fallback: SoundSettings = {
    muted: false,
    sfxEnabled: true,
    volume: DEFAULT_VOLUME,
    bgmEnabled: true,
    bgmVolume: DEFAULT_BGM_VOLUME,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<SoundSettings>;
      const volume = typeof saved.volume === 'number' && Number.isFinite(saved.volume) ? saved.volume : DEFAULT_VOLUME;
      const bgmVolume =
        typeof saved.bgmVolume === 'number' && Number.isFinite(saved.bgmVolume) ? saved.bgmVolume : DEFAULT_BGM_VOLUME;
      return {
        muted: saved.muted === true,
        sfxEnabled: saved.sfxEnabled !== false,
        volume: Math.min(1, Math.max(0, volume)),
        bgmEnabled: saved.bgmEnabled !== false,
        bgmVolume: Math.min(1, Math.max(0, bgmVolume)),
      };
    }
    // 이전 버전의 키(효과음 음소거/음량)에서 옮겨온다.
    const legacyMuted = window.localStorage.getItem(MUTE_KEY);
    const rawVolume = window.localStorage.getItem(VOLUME_KEY);
    const volume = rawVolume === null ? DEFAULT_VOLUME : Number(rawVolume);
    return {
      ...fallback,
      sfxEnabled: legacyMuted !== 'true',
      volume: Number.isFinite(volume) && volume >= 0 && volume <= 1 ? volume : DEFAULT_VOLUME,
    };
  } catch {
    return fallback;
  }
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private sfxEnabled = true;
  private volume = DEFAULT_VOLUME;
  private bgmEnabled = true;
  private bgmVolume = DEFAULT_BGM_VOLUME;
  private bgmBus: GainNode | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmFade: GainNode | null = null;
  private bgmBuffers = new Map<BgmTrack, AudioBuffer>();
  private bgmDesired: BgmTrack | null = null;
  private bgmToken = 0;
  /** 재생을 이미 시작한 토큰 — 같은 토큰으로 init()이 다시 불려도 중복 재생하지 않는다. */
  private bgmPlayedToken = -1;
  /** 곡별 진행 중 다운로드·디코드 Promise 재사용 — 같은 곡 중복 요청 시 다운로드/디코드 0. */
  private readonly bgmLoading = new Map<BgmTrack, Promise<AudioBuffer | null>>();
  /** P1: 곡별 다운로드 취소 제어와 유예 타이머 — 최신 재생 대상이 아닌 다운로드에 대역폭을 낭비하지 않는다. */
  private readonly bgmAbort = new Map<BgmTrack, AbortController>();
  private readonly bgmAbortTimers = new Map<BgmTrack, number>();
  private readonly groups = new Map<SfxName, { last: number; voices: number }>();
  private globalVoices = 0;
  private readonly listeners = new Set<() => void>();
  private unlockBound = false;

  constructor() {
    const stored = readStoredSettings();
    this.muted = stored.muted;
    this.sfxEnabled = stored.sfxEnabled;
    this.volume = stored.volume;
    this.bgmEnabled = stored.bgmEnabled;
    this.bgmVolume = stored.bgmVolume;
    this.bindUnlock();
  }

  /** 현재 설정 스냅샷. React 렌더에서 안전하게 쓸 수 있게 매번 새 객체를 돌려준다. */
  getSettings(): SoundSettings {
    return {
      muted: this.muted,
      sfxEnabled: this.sfxEnabled,
      volume: this.volume,
      bgmEnabled: this.bgmEnabled,
      bgmVolume: this.bgmVolume,
    };
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** 사용자 제스처 안에서 호출해야 한다. 이미 열려 있으면 resume만 한다. */
  init(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        this.ctx = new AudioCtor();
      } catch {
        return;
      }
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.15;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted || !this.sfxEnabled ? 0 : this.volume;
      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = 0;
      this.bgmBus.connect(this.compressor);

      this.noise = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
    this.applyBgmGain();
    if (this.bgmDesired && !this.bgmSource) void this.loadBgm(this.bgmDesired, this.bgmToken);
  }

  setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;
    this.persist();
    this.applyMasterGain();
    this.emit();
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setVolume(volume: number): void {
    const next = Math.min(1, Math.max(0, volume));
    if (Math.abs(next - this.volume) < 0.001) return;
    this.volume = next;
    this.persist();
    this.applyMasterGain();
    this.emit();
  }

  setSfxEnabled(enabled: boolean): void {
    if (this.sfxEnabled === enabled) return;
    this.sfxEnabled = enabled;
    this.persist();
    this.applyMasterGain();
    this.emit();
  }

  setBgmEnabled(enabled: boolean): void {
    if (this.bgmEnabled === enabled) return;
    this.bgmEnabled = enabled;
    this.persist();
    this.applyBgmGain();
    this.emit();
  }

  setBgmVolume(volume: number): void {
    const next = Math.min(1, Math.max(0, volume));
    if (Math.abs(next - this.bgmVolume) < 0.001) return;
    this.bgmVolume = next;
    this.persist();
    this.applyBgmGain();
    this.emit();
  }

  /**
   * 화면에 맞는 배경음악을 고른다. null이면 서서히 멈춘다.
   * 같은 곡을 다시 지정하면 아무 일도 하지 않는다.
   */
  setBgm(track: BgmTrack | null): void {
    if (this.bgmDesired === track) return;
    this.bgmDesired = track;
    this.bgmToken += 1;
    if (!track) {
      this.fadeOutBgm();
      this.scheduleStaleAborts(null);
      return;
    }
    // P1: 다시 선택된 곡은 취소 예약을 거두고, 더 이상 원하지 않는 곡들의 다운로드는 유예 뒤 취소한다.
    this.clearAbortTimer(track);
    this.scheduleStaleAborts(track);
    // AudioContext는 첫 사용자 제스처에서 init()이 만들고, 그때 이 곡을 불러온다.
    void this.loadBgm(track, this.bgmToken);
  }

  /**
   * 디코딩된 버퍼를 준비하고 이어서 재생한다. 한 번에 한 곡만 메모리에 둔다.
   *
   * CMD-20261224-005 P0: 재생 의도(현재 대상 트랙 `bgmDesired`·`bgmToken`)와 로딩 중 데이터
   * (`bgmLoading`의 곡별 Promise)를 분리한다. 같은 곡이 로딩 중 다시 요청되면(예: 미러 → 타이틀 →
   * 즉시 미러 재입장) 진행 중인 요청을 중복 생성하지 않고 그 Promise에 새 재생 의도를 연결한다.
   * 완료 순간 최신 토큰이고 원하는 곡일 때만 정확히 한 번 재생하며, 오래된 곡의 로딩 결과는
   * 현재 재생을 덮어쓰지 않는다.
   */
  private async loadBgm(track: BgmTrack, token: number): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    let buffer = this.bgmBuffers.get(track);
    if (!buffer) {
      let pending = this.bgmLoading.get(track);
      if (!pending) {
        const controller = new AbortController();
        pending = this.fetchBgmBuffer(track, ctx, controller.signal);
        this.bgmLoading.set(track, pending);
        this.bgmAbort.set(track, controller);
        const settled = pending;
        void pending.finally(() => {
          if (this.bgmLoading.get(track) === settled) this.bgmLoading.delete(track);
          if (this.bgmAbort.get(track) === controller) this.bgmAbort.delete(track);
        });
      }
      buffer = (await pending) ?? undefined;
      if (!buffer) return;
    }
    if (token !== this.bgmToken || this.bgmDesired !== track) return;
    if (this.bgmPlayedToken === token) return;
    this.bgmPlayedToken = token;
    this.startBuffer(buffer);
  }

  /** P1: 최신 재생 대상이 아닌 진행 중 다운로드에 유예 뒤 취소를 예약한다(유예 중 재선택되면 취소하지 않음). */
  private scheduleStaleAborts(keep: BgmTrack | null): void {
    for (const track of this.bgmLoading.keys()) {
      if (track === keep) continue;
      if (this.bgmAbortTimers.has(track)) continue;
      if (!this.bgmAbort.has(track)) continue;
      const timer = window.setTimeout(() => {
        this.bgmAbortTimers.delete(track);
        if (this.bgmDesired === track) return; // 유예 중 다시 선택됐으면 유지
        this.cancelBgmFetch(track);
      }, BGM_ABORT_GRACE_MS);
      this.bgmAbortTimers.set(track, timer);
    }
  }

  private clearAbortTimer(track: BgmTrack): void {
    const timer = this.bgmAbortTimers.get(track);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      this.bgmAbortTimers.delete(track);
    }
  }

  /** 진행 중 다운로드를 취소한다. 취소된 Promise는 null로 정리되고, 그 곡이 다시 선택되면 새 요청을 시작한다. */
  private cancelBgmFetch(track: BgmTrack): void {
    const controller = this.bgmAbort.get(track);
    if (!controller) return;
    this.bgmAbort.delete(track);
    // 매핑을 먼저 비워, 취소 직후 같은 곡이 다시 선택되면 취소될 Promise가 아니라 새 요청을 잡게 한다.
    this.bgmLoading.delete(track);
    controller.abort();
  }

  /**
   * 실제 파일 요청·디코딩(곡별 1회). 실패(취소 포함)하면 null을 돌려주고 재시도 루프를 만들지 않는다(기존 복구 정책 유지).
   * 성공한 버퍼는 지금 원하는 곡이고 취소되지 않았을 때만 최신 캐시로 보관해, 오래된 곡의 늦은 완료가
   * 현재 곡 캐시를 덮어쓰지 않게 한다.
   */
  private async fetchBgmBuffer(track: BgmTrack, ctx: AudioContext, signal: AbortSignal): Promise<AudioBuffer | null> {
    try {
      let response = await fetch(BGM_URLS[track], { signal });
      // 음원이 없는 트랙(예: S4-D 전의 mirror.mp3)은 폴백 트랙 파일로 대신한다.
      const fallback = BGM_FALLBACK[track];
      if (!response.ok && fallback) response = await fetch(BGM_URLS[fallback], { signal });
      if (!response.ok) return null;
      const data = await response.arrayBuffer();
      const buffer = await ctx.decodeAudioData(data);
      if (signal.aborted) return null;
      if (this.bgmDesired === track) {
        this.bgmBuffers.clear();
        this.bgmBuffers.set(track, buffer);
      }
      return buffer;
    } catch {
      return null;
    }
  }

  private startBuffer(buffer: AudioBuffer): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmBus) return;
    const now = ctx.currentTime;
    this.fadeOutBgm(0.8);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(1, now + 0.9);
    gain.connect(this.bgmBus);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start(now);
    this.bgmSource = source;
    this.bgmFade = gain;
  }

  private fadeOutBgm(duration = 0.55): void {
    const source = this.bgmSource;
    const gain = this.bgmFade;
    if (!source || !gain || !this.ctx) return;
    this.bgmSource = null;
    this.bgmFade = null;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    } catch {
      // 이미 종료된 노드는 무시한다.
    }
    window.setTimeout(() => {
      try {
        source.stop();
        source.disconnect();
        gain.disconnect();
      } catch {
        // 이미 해제된 노드는 무시한다.
      }
    }, (duration + 0.25) * 1000);
  }

  /** QA용: 현재 AudioContext 상태 ('running' 이어야 소리가 난다) */
  getAudioState(): string {
    return this.ctx ? this.ctx.state : 'none';
  }

  /** 현재 지정된 배경음악 트랙 */
  getCurrentBgm(): BgmTrack | null {
    return this.bgmDesired;
  }

  /** 효과음 재생. variant는 같은 효과의 음높이를 살짝 바꾸는 데 쓴다. */
  play(name: SfxName, variant = 0): void {
    if (this.muted || !this.sfxEnabled) return;
    if (!this.ready()) return;
    const token = this.beginVoice(name);
    if (!token) return;

    let tail = 0;
    const tone = (spec: ToneSpec) => { tail = Math.max(tail, this.tone(spec)); };
    const noise = (spec: NoiseSpec) => { tail = Math.max(tail, this.noiseBurst(spec)); };
    const detune = 1 + variant * 0.06;

    switch (name) {
      // ---------------- 공용 / UI ----------------
      case 'uiClick':
        tone({ type: 'sine', from: 900, to: 620, duration: 0.05, attack: 0.002, gain: 0.07, filterType: 'lowpass', filterFrom: 2500 });
        break;
      case 'bossSelect':
        tone({ type: 'triangle', from: 450 * detune, to: 850 * detune, duration: 0.12, attack: 0.003, gain: 0.1, filterType: 'lowpass', filterFrom: 2000 });
        break;
      case 'battleStart':
        tone({ type: 'sine', from: 200, to: 620, duration: 0.5, attack: 0.02, gain: 0.13, filterType: 'lowpass', filterFrom: 2400 });
        noise({ duration: 0.55, attack: 0.05, gain: 0.05, filterType: 'bandpass', filterFrom: 500, filterTo: 2400, q: 0.8 });
        tone({ type: 'triangle', from: 880, to: 1320, duration: 0.22, attack: 0.004, gain: 0.07, delay: 0.34, filterType: 'lowpass', filterFrom: 3200 });
        break;
      case 'playerHit':
        tone({ type: 'sawtooth', from: 220, to: 65, duration: 0.2, attack: 0.001, gain: 0.14, filterType: 'lowpass', filterFrom: 1000 });
        noise({ duration: 0.14, attack: 0.001, gain: 0.07, filterType: 'lowpass', filterFrom: 1100, filterTo: 500 });
        break;
      case 'counterReady':
        tone({ type: 'sine', from: 500, to: 1000, duration: 0.16, attack: 0.005, gain: 0.12, filterType: 'lowpass', filterFrom: 2200 });
        tone({ type: 'sine', from: 1000, to: 1500, duration: 0.12, attack: 0.004, gain: 0.06, delay: 0.09, filterType: 'lowpass', filterFrom: 2600 });
        break;
      case 'counterHit':
        tone({ type: 'triangle', from: 650, to: 950, duration: 0.13, attack: 0.001, gain: 0.15, filterType: 'lowpass', filterFrom: 3000 });
        noise({ duration: 0.08, attack: 0.001, gain: 0.05, filterType: 'lowpass', filterFrom: 2600 });
        break;
      case 'perfectCounter':
        tone({ type: 'sine', from: 700, to: 1400, duration: 0.3, attack: 0.002, gain: 0.19, filterType: 'lowpass', filterFrom: 4000 });
        tone({ type: 'sine', from: 1050, to: 2100, duration: 0.22, attack: 0.002, gain: 0.08, delay: 0.06, filterType: 'lowpass', filterFrom: 4800 });
        tone({ type: 'triangle', from: 2100, to: 3100, duration: 0.16, attack: 0.002, gain: 0.045, delay: 0.12, filterType: 'lowpass', filterFrom: 5200 });
        noise({ duration: 0.18, attack: 0.002, gain: 0.04, filterType: 'highpass', filterFrom: 3000, q: 0.7 });
        break;
      case 'victory':
        tone({ type: 'sine', from: 440, to: 440, duration: 0.45, attack: 0.02, gain: 0.15, filterType: 'lowpass', filterFrom: 3500 });
        tone({ type: 'sine', from: 554, to: 554, duration: 0.45, attack: 0.02, gain: 0.13, delay: 0.12, filterType: 'lowpass', filterFrom: 3500 });
        tone({ type: 'sine', from: 659, to: 659, duration: 0.45, attack: 0.02, gain: 0.13, delay: 0.24, filterType: 'lowpass', filterFrom: 3500 });
        tone({ type: 'sine', from: 880, to: 880, duration: 0.7, attack: 0.02, gain: 0.16, delay: 0.36, filterType: 'lowpass', filterFrom: 3800 });
        tone({ type: 'triangle', from: 1320, to: 1320, duration: 0.5, attack: 0.02, gain: 0.06, delay: 0.42, filterType: 'lowpass', filterFrom: 4200 });
        break;
      case 'defeat':
        tone({ type: 'triangle', from: 400, to: 180, duration: 0.42, attack: 0.01, gain: 0.14, filterType: 'lowpass', filterFrom: 900 });
        tone({ type: 'triangle', from: 180, to: 80, duration: 0.42, attack: 0.01, gain: 0.12, delay: 0.3, filterType: 'lowpass', filterFrom: 700 });
        noise({ duration: 0.5, attack: 0.05, gain: 0.045, filterType: 'lowpass', filterFrom: 700, filterTo: 300 });
        break;
      case 'miss':
        tone({ type: 'sine', from: 320, to: 180, duration: 0.12, attack: 0.002, gain: 0.055, filterType: 'lowpass', filterFrom: 900 });
        break;

      // ---------------- 크로노 (시계·시간·레이저) ----------------
      case 'chronoHand':
        tone({ type: 'square', from: 900 * detune, to: 350, duration: 0.09, attack: 0.002, gain: 0.1, filterType: 'highpass', filterFrom: 1800 });
        tone({ type: 'sine', from: 1800, to: 1200, duration: 0.05, attack: 0.001, gain: 0.035, filterType: 'highpass', filterFrom: 1500 });
        break;
      case 'chronoRadial':
        tone({ type: 'sine', from: 500, to: 1100, duration: 0.13, attack: 0.003, gain: 0.1, filterType: 'lowpass', filterFrom: 2500 });
        noise({ duration: 0.1, attack: 0.004, gain: 0.03, filterType: 'lowpass', filterFrom: 2500 });
        break;
      case 'chronoHourglass':
        tone({ type: 'sine', from: 1100, to: 300, duration: 0.35, attack: 0.02, gain: 0.1, filterType: 'bandpass', filterFrom: 900, filterTo: 600, q: 1.2 });
        noise({ duration: 0.3, attack: 0.04, gain: 0.045, filterType: 'bandpass', filterFrom: 900, filterTo: 700, q: 1.4 });
        break;
      case 'hourglassFlip':
        tone({ type: 'triangle', from: 350, to: 1200, duration: 0.16, attack: 0.002, gain: 0.09, filterType: 'lowpass', filterFrom: 3000 });
        break;
      case 'chronoBladeWarn':
        tone({ type: 'sine', from: 650, to: 1050, duration: 0.22, attack: 0.08, gain: 0.09, filterType: 'lowpass', filterFrom: 1800 });
        tone({ type: 'square', from: 1600, to: 1900, duration: 0.05, attack: 0.002, gain: 0.025, delay: 0.2, filterType: 'lowpass', filterFrom: 2400 });
        break;
      case 'chronoLaser':
        tone({ type: 'sawtooth', from: 1800, to: 120, duration: 0.18, attack: 0.001, gain: 0.12, filterType: 'highpass', filterFrom: 1200 });
        noise({ duration: 0.16, attack: 0.001, gain: 0.06, filterType: 'highpass', filterFrom: 1200, q: 0.7 });
        tone({ type: 'sine', from: 90, to: 60, duration: 0.16, attack: 0.001, gain: 0.08 });
        break;
      case 'chronoPhase':
        tone({ type: 'triangle', from: 220, to: 880, duration: 0.7, attack: 0.03, gain: 0.12, filterType: 'lowpass', filterFrom: 2200 });
        tone({ type: 'sine', from: 660, to: 440, duration: 0.5, attack: 0.02, gain: 0.06, delay: 0.18, filterType: 'lowpass', filterFrom: 2000 });
        noise({ duration: 0.6, attack: 0.06, gain: 0.04, filterType: 'lowpass', filterFrom: 2200, filterTo: 600 });
        break;
      case 'chronoRampage':
        tone({ type: 'sawtooth', from: 180, to: 1400, duration: 0.85, attack: 0.005, gain: 0.13, filterType: 'bandpass', filterFrom: 400, filterTo: 1200, q: 1 });
        noise({ duration: 0.7, attack: 0.005, gain: 0.07, filterType: 'bandpass', filterFrom: 1200, filterTo: 2400, q: 1.2 });
        tone({ type: 'sine', from: 60, to: 40, duration: 0.6, attack: 0.005, gain: 0.1, delay: 0.2 });
        break;
      case 'timeReverse':
        tone({ type: 'sine', from: 180, to: 1600, duration: 0.24, attack: 0.01, gain: 0.1, filterType: 'lowpass', filterFrom: 2000 });
        tone({ type: 'sine', from: 1600, to: 180, duration: 0.3, attack: 0.005, gain: 0.09, delay: 0.24, filterType: 'lowpass', filterFrom: 2000 });
        noise({ duration: 0.45, attack: 0.02, gain: 0.04, filterType: 'lowpass', filterFrom: 2000, filterTo: 400 });
        break;

      // ---------------- 기어 나이트 (금속·기계·검격) ----------------
      case 'gearThrow':
        // 금속 판이 스치는 소리: 저역 몸통 + 1~2.6kHz 금속 배음
        tone({ type: 'sawtooth', from: 300 * detune, to: 820 * detune, duration: 0.14, attack: 0.002, gain: 0.13, filterType: 'lowpass', filterFrom: 2600 });
        tone({ type: 'triangle', from: 1150 * detune, to: 620 * detune, duration: 0.1, attack: 0.002, gain: 0.06, filterType: 'bandpass', filterFrom: 1900, q: 1 });
        noise({ duration: 0.09, attack: 0.002, gain: 0.05, filterType: 'bandpass', filterFrom: 2300, q: 0.8 });
        break;
      case 'gearReturn':
        tone({ type: 'triangle', from: 880, to: 330, duration: 0.18, attack: 0.003, gain: 0.11, filterType: 'bandpass', filterFrom: 2300, q: 1.1 });
        tone({ type: 'square', from: 1800, to: 1250, duration: 0.1, attack: 0.002, gain: 0.04, filterType: 'bandpass', filterFrom: 2600, q: 1 });
        noise({ duration: 0.1, attack: 0.003, gain: 0.04, filterType: 'bandpass', filterFrom: 2600, q: 1.2 });
        break;
      case 'gearChain':
        tone({ type: 'square', from: 300 * detune, to: 760 * detune, duration: 0.1, attack: 0.001, gain: 0.11, filterType: 'bandpass', filterFrom: 2200, q: 1.1 });
        tone({ type: 'triangle', from: 1450 * detune, to: 1150 * detune, duration: 0.08, attack: 0.001, gain: 0.05, filterType: 'bandpass', filterFrom: 2500, q: 1.2 });
        noise({ duration: 0.07, attack: 0.001, gain: 0.05, filterType: 'bandpass', filterFrom: 2600, q: 1.4 });
        break;
      case 'rotorStart':
        // 낮은 웅웅거림 + 톱니가 물리는 상승 금속음
        tone({ type: 'sine', from: 95, to: 130, duration: 0.5, attack: 0.03, gain: 0.1 });
        tone({ type: 'sawtooth', from: 150, to: 360, duration: 0.45, attack: 0.03, gain: 0.12, filterType: 'lowpass', filterFrom: 1800 });
        tone({ type: 'square', from: 620, to: 1150, duration: 0.4, attack: 0.04, gain: 0.075, filterType: 'lowpass', filterFrom: 3000 });
        noise({ duration: 0.4, attack: 0.04, gain: 0.06, filterType: 'bandpass', filterFrom: 1400, filterTo: 2700, q: 0.9 });
        break;
      case 'rotorLoop':
        tone({ type: 'sawtooth', from: 190, to: 250, duration: 0.15, attack: 0.01, gain: 0.05, filterType: 'lowpass', filterFrom: 1500 });
        tone({ type: 'triangle', from: 900, to: 760, duration: 0.12, attack: 0.01, gain: 0.05, filterType: 'bandpass', filterFrom: 2100, q: 1.1 });
        noise({ duration: 0.12, attack: 0.01, gain: 0.03, filterType: 'bandpass', filterFrom: 1800, q: 1 });
        break;
      case 'slashWarn':
        // 칼날이 공기를 가르기 직전의 금속성 경고음
        tone({ type: 'triangle', from: 190, to: 340, duration: 0.35, attack: 0.1, gain: 0.08, filterType: 'lowpass', filterFrom: 1200 });
        tone({ type: 'square', from: 950, to: 1450, duration: 0.32, attack: 0.08, gain: 0.07, filterType: 'bandpass', filterFrom: 2400, q: 1.2 });
        noise({ duration: 0.3, attack: 0.1, gain: 0.03, filterType: 'highpass', filterFrom: 2200 });
        break;
      case 'slashHit':
        // 강철 충돌: 저역 타격 + 날카로운 금속 마찰음
        tone({ type: 'sine', from: 110, to: 52, duration: 0.25, attack: 0.001, gain: 0.16 });
        tone({ type: 'sawtooth', from: 1250, to: 620, duration: 0.16, attack: 0.001, gain: 0.11, filterType: 'bandpass', filterFrom: 1900, q: 1.1 });
        tone({ type: 'square', from: 2400, to: 1600, duration: 0.12, attack: 0.001, gain: 0.06, filterType: 'highpass', filterFrom: 2000 });
        noise({ duration: 0.22, attack: 0.001, gain: 0.1, filterType: 'lowpass', filterFrom: 3600, filterTo: 900 });
        break;
      case 'gearPhase':
        tone({ type: 'sawtooth', from: 150, to: 600, duration: 0.6, attack: 0.01, gain: 0.12, filterType: 'lowpass', filterFrom: 2600 });
        tone({ type: 'triangle', from: 1200, to: 1900, duration: 0.5, attack: 0.02, gain: 0.06, filterType: 'bandpass', filterFrom: 3000, q: 1 });
        noise({ duration: 0.5, attack: 0.02, gain: 0.06, filterType: 'bandpass', filterFrom: 1300, filterTo: 2800, q: 0.9 });
        break;
      case 'gearCycle':
        // 사이클 진입: 아래에서 위로 쌓이는 두 음과 긴 금속 여운. 단계 전환음과 구분된다.
        tone({ type: 'triangle', from: 392, to: 784, duration: 0.55, attack: 0.01, gain: 0.09, filterType: 'lowpass', filterFrom: 3200 });
        tone({ type: 'sine', from: 196, to: 294, duration: 0.7, attack: 0.02, gain: 0.11 });
        tone({ type: 'square', from: 1046, to: 1568, duration: 0.45, attack: 0.008, gain: 0.045, filterType: 'bandpass', filterFrom: 3000, q: 1.2, delay: 0.12 });
        noise({ duration: 0.6, attack: 0.05, gain: 0.05, filterType: 'bandpass', filterFrom: 900, filterTo: 2400, q: 0.8 });
        break;
      case 'gearRampage':
        tone({ type: 'sawtooth', from: 110, to: 1000, duration: 0.7, attack: 0.002, gain: 0.14, filterType: 'bandpass', filterFrom: 400, filterTo: 1900, q: 1 });
        tone({ type: 'square', from: 1500, to: 2300, duration: 0.5, attack: 0.002, gain: 0.06, filterType: 'bandpass', filterFrom: 2600, q: 1.1, delay: 0.08 });
        noise({ duration: 0.6, attack: 0.002, gain: 0.09, filterType: 'bandpass', filterFrom: 1500, filterTo: 3000, q: 1.1 });
        tone({ type: 'sine', from: 65, to: 42, duration: 0.5, attack: 0.002, gain: 0.1, delay: 0.15 });
        break;
      case 'voidRampage':
        tone({ type: 'sawtooth', from: 70, to: 1150, duration: 0.9, attack: 0.004, gain: 0.13, filterType: 'bandpass', filterFrom: 300, filterTo: 2100, q: 1.3 });
        tone({ type: 'sine', from: 55, to: 34, duration: 0.8, attack: 0.004, gain: 0.11, delay: 0.1 });
        noise({ duration: 0.8, attack: 0.004, gain: 0.07, filterType: 'bandpass', filterFrom: 1200, filterTo: 3200, q: 1.1 });
        break;

      // ---------------- 미러 (복제) ----------------
      // 예고 시작 — 본체는 C6(1040Hz), 분신은 G5(780Hz) 3% 디튠 + 60ms 에코.
      // 휴대폰 스피커 대역(450~2,600Hz) 안에서 두 음이 '다른 두 사건'으로 갈린다.
      case 'mirrorWarnBody':
        tone({ type: 'sine', from: 1040, to: 1040, duration: 0.16, attack: 0.004, gain: 0.085 });
        tone({ type: 'sine', from: 2080, to: 2080, duration: 0.1, attack: 0.004, gain: 0.03 });
        break;
      case 'mirrorWarnClone':
        tone({ type: 'sine', from: 780, to: 776, duration: 0.18, attack: 0.006, gain: 0.075 });
        tone({ type: 'sine', from: 780, to: 776, duration: 0.16, attack: 0.006, gain: 0.045, delay: 0.06 });
        break;
      // 발사 — 짧은 노이즈 버스트 40ms. 분신은 같은 버스트 + 60ms 에코로 공간감을 준다.
      case 'mirrorFire':
        noise({ duration: 0.05, attack: 0.001, gain: 0.075, filterType: 'bandpass', filterFrom: 1800, filterTo: 1200, q: 1.1 });
        break;
      case 'mirrorFireClone':
        noise({ duration: 0.05, attack: 0.001, gain: 0.06, filterType: 'bandpass', filterFrom: 1700, filterTo: 1100, q: 1.1 });
        noise({ duration: 0.06, attack: 0.001, gain: 0.035, filterType: 'bandpass', filterFrom: 1500, filterTo: 1000, q: 1.1, delay: 0.06 });
        break;
      // 복제 시작 — 올라가는 90ms 글라이드(한 번).
      case 'mirrorClone':
        tone({ type: 'triangle', from: 520, to: 1180, duration: 0.09, attack: 0.002, gain: 0.05, filterType: 'bandpass', filterFrom: 2000, q: 1.2 });
        break;
      // 단계·폭주 진입 — 유리판이 겹치는 듯한 두 음.
      case 'mirrorPhase':
        tone({ type: 'sine', from: 660, to: 990, duration: 0.28, attack: 0.01, gain: 0.06 });
        tone({ type: 'sine', from: 990, to: 1320, duration: 0.24, attack: 0.01, gain: 0.04, delay: 0.09 });
        break;

      // ---------------- 보이드 (중력·공간) ----------------
      case 'voidPull':
        // 낮은 지속 흡인음 + 위에서 내려오는 고역 (휴대폰에서도 들리게).
        tone({ type: 'sine', from: 62, to: 48, duration: 0.5, attack: 0.06, gain: 0.09 });
        tone({ type: 'triangle', from: 520, to: 300, duration: 0.45, attack: 0.05, gain: 0.05, filterType: 'bandpass', filterFrom: 1400, q: 1.2 });
        noise({ duration: 0.4, attack: 0.08, gain: 0.03, filterType: 'bandpass', filterFrom: 900, filterTo: 600, q: 1.4 });
        break;
      case 'voidCollapseWarn':
        // 점점 높아지는 긴장음: 2초 예고 동안 반복 재생된다.
        tone({ type: 'triangle', from: 320, to: 980, duration: 0.5, attack: 0.08, gain: 0.09, filterType: 'lowpass', filterFrom: 2600 });
        tone({ type: 'square', from: 1500, to: 2100, duration: 0.4, attack: 0.12, gain: 0.035, filterType: 'bandpass', filterFrom: 2600, q: 1.1 });
        break;
      case 'voidCollapseBlast':
        // 저음 충격 + 유리 갈라지는 중고역 파편.
        tone({ type: 'sine', from: 120, to: 40, duration: 0.4, attack: 0.001, gain: 0.17 });
        tone({ type: 'sawtooth', from: 1900, to: 700, duration: 0.25, attack: 0.001, gain: 0.1, filterType: 'bandpass', filterFrom: 2600, q: 1.2 });
        noise({ duration: 0.35, attack: 0.001, gain: 0.09, filterType: 'bandpass', filterFrom: 2400, filterTo: 900, q: 1 });
        break;
      case 'voidFlip':
        // 방향이 뒤집히는 듯한 상승 후 하강 스윕.
        tone({ type: 'sine', from: 240, to: 1600, duration: 0.24, attack: 0.01, gain: 0.1, filterType: 'lowpass', filterFrom: 2800 });
        tone({ type: 'triangle', from: 1600, to: 200, duration: 0.3, attack: 0.006, gain: 0.09, delay: 0.2, filterType: 'lowpass', filterFrom: 2800 });
        noise({ duration: 0.5, attack: 0.02, gain: 0.04, filterType: 'bandpass', filterFrom: 2100, filterTo: 700, q: 1 });
        break;
      case 'voidOrbit':
        // 탄환이 궤도를 벗어나 흩어지는 짧은 금속 고리.
        tone({ type: 'triangle', from: 1200 * detune, to: 760 * detune, duration: 0.14, attack: 0.002, gain: 0.07, filterType: 'bandpass', filterFrom: 2400, q: 1.2 });
        tone({ type: 'sine', from: 700 * detune, to: 1500 * detune, duration: 0.12, attack: 0.002, gain: 0.04, filterType: 'bandpass', filterFrom: 2600, q: 1 });
        break;
      case 'voidCompress':
        // 점차 좁아지는 고주파: 시작은 넓게, 끝은 날카롭게.
        tone({ type: 'sawtooth', from: 380, to: 1450, duration: 0.9, attack: 0.08, gain: 0.09, filterType: 'bandpass', filterFrom: 900, filterTo: 2900, q: 1.4 });
        noise({ duration: 0.9, attack: 0.1, gain: 0.045, filterType: 'bandpass', filterFrom: 800, filterTo: 2600, q: 1.2 });
        break;
      case 'voidPhase':
        tone({ type: 'triangle', from: 180, to: 720, duration: 0.7, attack: 0.03, gain: 0.11, filterType: 'lowpass', filterFrom: 2400 });
        tone({ type: 'sine', from: 80, to: 60, duration: 0.7, attack: 0.03, gain: 0.1 });
        noise({ duration: 0.6, attack: 0.06, gain: 0.05, filterType: 'bandpass', filterFrom: 700, filterTo: 1800, q: 0.9 });
        break;
      case 'voidCycle':
        // 사이클 진입: 아래에서 위로 쌓이는 두 음 + 긴 공간 잔향.
        tone({ type: 'triangle', from: 330, to: 660, duration: 0.6, attack: 0.01, gain: 0.09, filterType: 'lowpass', filterFrom: 3200 });
        tone({ type: 'sine', from: 165, to: 247, duration: 0.75, attack: 0.02, gain: 0.11 });
        tone({ type: 'square', from: 990, to: 1320, duration: 0.45, attack: 0.008, gain: 0.04, filterType: 'bandpass', filterFrom: 3000, q: 1.2, delay: 0.14 });
        noise({ duration: 0.7, attack: 0.05, gain: 0.05, filterType: 'bandpass', filterFrom: 600, filterTo: 2200, q: 0.8 });
        break;
    }

    this.scheduleRelease(token, tail);
    if (tail <= 0) this.releaseVoice(token);
  }

  // ------------------------------------------------------------------ internal

  private ready(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) this.init();
    if (!this.ctx) return false;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
      return false;
    }
    return true;
  }

  private beginVoice(name: SfxName): VoiceToken | null {
    const limit = SFX_LIMITS[name];
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let group = this.groups.get(name);
    if (!group) {
      group = { last: -Infinity, voices: 0 };
      this.groups.set(name, group);
    }
    if (now - group.last < limit.cooldown) return null;
    if (group.voices >= limit.voices) return null;
    if (this.globalVoices >= MAX_GLOBAL_VOICES) return null;
    group.last = now;
    group.voices += 1;
    this.globalVoices += 1;
    return { name, released: false };
  }

  private releaseVoice(token: VoiceToken): void {
    if (token.released) return;
    token.released = true;
    const group = this.groups.get(token.name);
    if (group && group.voices > 0) group.voices -= 1;
    if (this.globalVoices > 0) this.globalVoices -= 1;
  }

  private scheduleRelease(token: VoiceToken, seconds: number): void {
    const delay = Math.max(0.02, seconds) * 1000 + 80;
    window.setTimeout(() => this.releaseVoice(token), delay);
  }

  private tone(spec: ToneSpec): number {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return 0;

    const delay = spec.delay ?? 0;
    const start = ctx.currentTime + delay;
    const end = start + spec.duration;
    const attack = Math.min(spec.attack ?? 0.004, spec.duration * 0.5);
    const peak = Math.max(0.0005, spec.gain ?? 0.12);

    const osc = ctx.createOscillator();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(Math.max(1, spec.from), start);
    if (spec.to !== undefined && spec.to !== spec.from) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, spec.to), end);
    }

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(peak, start + Math.max(0.001, attack));
    amp.gain.exponentialRampToValueAtTime(0.0001, end);

    let last: AudioNode = osc;
    let filter: BiquadFilterNode | null = null;
    if (spec.filterType) {
      filter = ctx.createBiquadFilter();
      filter.type = spec.filterType;
      filter.frequency.setValueAtTime(Math.max(20, spec.filterFrom ?? 2000), start);
      if (spec.filterTo !== undefined) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(20, spec.filterTo), end);
      }
      filter.Q.value = spec.q ?? 0.9;
      osc.connect(filter);
      last = filter;
    }
    last.connect(amp);
    amp.connect(master);

    osc.start(start);
    osc.stop(end + 0.02);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter?.disconnect();
        amp.disconnect();
      } catch {
        // 이미 해제된 노드는 무시한다.
      }
    };
    return delay + spec.duration;
  }

  private noiseBurst(spec: NoiseSpec): number {
    const ctx = this.ctx;
    const master = this.master;
    const buffer = this.noise;
    if (!ctx || !master || !buffer) return 0;

    const delay = spec.delay ?? 0;
    const start = ctx.currentTime + delay;
    const end = start + spec.duration;
    const attack = Math.min(spec.attack ?? 0.004, spec.duration * 0.5);
    const peak = Math.max(0.0005, spec.gain ?? 0.05);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = spec.rate ?? 1;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(peak, start + Math.max(0.001, attack));
    amp.gain.exponentialRampToValueAtTime(0.0001, end);

    let filter: BiquadFilterNode | null = null;
    let last: AudioNode = src;
    if (spec.filterType) {
      filter = ctx.createBiquadFilter();
      filter.type = spec.filterType;
      filter.frequency.setValueAtTime(Math.max(20, spec.filterFrom ?? 2000), start);
      if (spec.filterTo !== undefined) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(20, spec.filterTo), end);
      }
      filter.Q.value = spec.q ?? 0.9;
      src.connect(filter);
      last = filter;
    }
    last.connect(amp);
    amp.connect(master);

    // 버퍼 안의 임의 지점부터 재생해 반복되는 느낌을 줄인다.
    const maxOffset = Math.max(0, buffer.duration - spec.duration - 0.05);
    const offset = nextAudioRandom() * maxOffset; // P1-B: 게임 Math.random 미소비
    src.start(start, offset, spec.duration);
    src.stop(end + 0.02);
    src.onended = () => {
      try {
        src.disconnect();
        filter?.disconnect();
        amp.disconnect();
      } catch {
        // 이미 해제된 노드는 무시한다.
      }
    };
    return delay + spec.duration;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = nextAudioRandom() * 2 - 1; // P1-B: 게임 Math.random 미소비
    }
    return buffer;
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.master) return;
    const target = this.muted || !this.sfxEnabled ? 0 : this.volume;
    try {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(target, now, 0.015);
    } catch {
      this.master.gain.value = target;
    }
  }

  private applyBgmGain(): void {
    if (!this.ctx || !this.bgmBus) return;
    const target = this.muted || !this.bgmEnabled ? 0 : this.bgmVolume;
    try {
      const now = this.ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setTargetAtTime(target, now, 0.05);
    } catch {
      this.bgmBus.gain.value = target;
    }
  }

  private persist(): void {
    try {
      window.localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({
          muted: this.muted,
          sfxEnabled: this.sfxEnabled,
          volume: this.volume,
          bgmEnabled: this.bgmEnabled,
          bgmVolume: this.bgmVolume,
        }),
      );
    } catch {
      // 저장이 막힌 브라우저(사생활 모드)에서는 이번 세션에만 적용한다.
    }
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  /** 첫 제스처에서 AudioContext를 연다. 모바일 자동재생 정책 대응. */
  private bindUnlock(): void {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const unlock = () => this.init();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.init();
    });
  }
}

export const sound = new SoundEngine();

/** 이름으로 효과음을 재생하는 짧은 헬퍼 모음. */
export const sfx = {
  uiClick: () => sound.play('uiClick'),
  bossSelect: () => sound.play('bossSelect'),
  battleStart: () => sound.play('battleStart'),
  playerHit: () => sound.play('playerHit'),
  counterReady: () => sound.play('counterReady'),
  counterHit: () => sound.play('counterHit'),
  perfectCounter: () => sound.play('perfectCounter'),
  victory: () => sound.play('victory'),
  defeat: () => sound.play('defeat'),
  miss: () => sound.play('miss'),

  chronoHand: (variant = 0) => sound.play('chronoHand', variant),
  chronoRadial: () => sound.play('chronoRadial'),
  chronoHourglass: () => sound.play('chronoHourglass'),
  hourglassFlip: () => sound.play('hourglassFlip'),
  chronoBladeWarn: () => sound.play('chronoBladeWarn'),
  chronoLaser: () => sound.play('chronoLaser'),
  chronoPhase: () => sound.play('chronoPhase'),
  chronoRampage: () => sound.play('chronoRampage'),
  timeReverse: () => sound.play('timeReverse'),

  gearThrow: (variant = 0) => sound.play('gearThrow', variant),
  gearReturn: () => sound.play('gearReturn'),
  gearChain: (variant = 0) => sound.play('gearChain', variant),
  rotorStart: () => sound.play('rotorStart'),
  rotorLoop: () => sound.play('rotorLoop'),
  slashWarn: () => sound.play('slashWarn'),
  slashHit: () => sound.play('slashHit'),
  gearPhase: () => sound.play('gearPhase'),
  gearCycle: () => sound.play('gearCycle'),
  gearRampage: () => sound.play('gearRampage'),

  voidPull: () => sound.play('voidPull'),
  voidCollapseWarn: () => sound.play('voidCollapseWarn'),
  voidCollapseBlast: () => sound.play('voidCollapseBlast'),
  voidFlip: () => sound.play('voidFlip'),
  voidOrbit: (variant = 0) => sound.play('voidOrbit', variant),
  voidCompress: () => sound.play('voidCompress'),
  voidPhase: () => sound.play('voidPhase'),
  voidCycle: () => sound.play('voidCycle'),
  voidRampage: () => sound.play('voidRampage'),

  mirrorWarnBody: () => sound.play('mirrorWarnBody'),
  mirrorWarnClone: () => sound.play('mirrorWarnClone'),
  mirrorFire: (variant = 0) => sound.play('mirrorFire', variant),
  mirrorFireClone: () => sound.play('mirrorFireClone'),
  mirrorClone: () => sound.play('mirrorClone'),
  mirrorPhase: () => sound.play('mirrorPhase'),
};

// 자동재생·무음 문제를 라이브에서 점검할 수 있는 진단용 핸들. 게임 동작에는 영향이 없다.
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__clockTowerAudio = {
    state: () => sound.getAudioState(),
    settings: () => sound.getSettings(),
    bgm: () => sound.getCurrentBgm(),
    play: (name: SfxName) => sound.play(name),
  };
}
