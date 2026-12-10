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
 * - 기어 나이트: 저·중음, Sawtooth/Triangle, 금속 노이즈와 묵직한 충격
 * - 공용: 짧고 명확한 피드백, 일반 반격과 완벽한 반격은 음높이/길이로 구분
 * - 겹침 방지: 그룹별 쿨다운·동시 발음 한도 + 전역 14발음 + 마스터 컴프레서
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
  | 'gearRampage';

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

type SoundSettings = { muted: boolean; volume: number };

const MUTE_KEY = 'clocktower.sfx.muted';
const VOLUME_KEY = 'clocktower.sfx.volume';
const DEFAULT_VOLUME = 0.7;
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
  gearRampage: { cooldown: 900, voices: 1 },
};

function readStoredSettings(): SoundSettings {
  const fallback: SoundSettings = { muted: false, volume: DEFAULT_VOLUME };
  if (typeof window === 'undefined') return fallback;
  try {
    const muted = window.localStorage.getItem(MUTE_KEY);
    const rawVolume = window.localStorage.getItem(VOLUME_KEY);
    const volume = rawVolume === null ? DEFAULT_VOLUME : Number(rawVolume);
    return {
      muted: muted === 'true',
      volume: Number.isFinite(volume) && volume >= 0 && volume <= 1 ? volume : DEFAULT_VOLUME,
    };
  } catch {
    return fallback;
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private volume = DEFAULT_VOLUME;
  private readonly groups = new Map<SfxName, { last: number; voices: number }>();
  private globalVoices = 0;
  private readonly listeners = new Set<() => void>();
  private unlockBound = false;

  constructor() {
    const stored = readStoredSettings();
    this.muted = stored.muted;
    this.volume = stored.volume;
    this.bindUnlock();
  }

  /** 현재 설정 스냅샷. React 렌더에서 안전하게 쓸 수 있게 매번 새 객체를 돌려준다. */
  getSettings(): SoundSettings {
    return { muted: this.muted, volume: this.volume };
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
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.noise = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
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

  /** 효과음 재생. variant는 같은 효과의 음높이를 살짝 바꾸는 데 쓴다. */
  play(name: SfxName, variant = 0): void {
    if (this.muted) return;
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
        tone({ type: 'sawtooth', from: 250 * detune, to: 700 * detune, duration: 0.14, attack: 0.002, gain: 0.12, filterType: 'lowpass', filterFrom: 1800 });
        noise({ duration: 0.09, attack: 0.002, gain: 0.04, filterType: 'bandpass', filterFrom: 1600, q: 0.9 });
        break;
      case 'gearReturn':
        tone({ type: 'triangle', from: 700, to: 220, duration: 0.18, attack: 0.003, gain: 0.1, filterType: 'bandpass', filterFrom: 1200, q: 1.1 });
        noise({ duration: 0.1, attack: 0.003, gain: 0.03, filterType: 'bandpass', filterFrom: 1400, q: 1.2 });
        break;
      case 'gearChain':
        tone({ type: 'square', from: 180 * detune, to: 420 * detune, duration: 0.1, attack: 0.001, gain: 0.1, filterType: 'bandpass', filterFrom: 1500, q: 1.2 });
        noise({ duration: 0.07, attack: 0.001, gain: 0.045, filterType: 'bandpass', filterFrom: 1800, q: 1.4 });
        break;
      case 'rotorStart':
        tone({ type: 'sawtooth', from: 100, to: 250, duration: 0.45, attack: 0.03, gain: 0.13, filterType: 'lowpass', filterFrom: 900 });
        noise({ duration: 0.4, attack: 0.04, gain: 0.05, filterType: 'lowpass', filterFrom: 900, filterTo: 500 });
        break;
      case 'rotorLoop':
        tone({ type: 'sawtooth', from: 120, to: 180, duration: 0.15, attack: 0.01, gain: 0.05, filterType: 'lowpass', filterFrom: 700 });
        noise({ duration: 0.12, attack: 0.01, gain: 0.025, filterType: 'lowpass', filterFrom: 700 });
        break;
      case 'slashWarn':
        tone({ type: 'triangle', from: 100, to: 180, duration: 0.35, attack: 0.1, gain: 0.11, filterType: 'lowpass', filterFrom: 500 });
        break;
      case 'slashHit':
        tone({ type: 'sine', from: 90, to: 45, duration: 0.25, attack: 0.001, gain: 0.16 });
        tone({ type: 'square', from: 800, to: 500, duration: 0.12, attack: 0.001, gain: 0.05, filterType: 'bandpass', filterFrom: 900, q: 1.4 });
        noise({ duration: 0.22, attack: 0.001, gain: 0.09, filterType: 'lowpass', filterFrom: 1500, filterTo: 400 });
        break;
      case 'gearPhase':
        tone({ type: 'sawtooth', from: 100, to: 500, duration: 0.6, attack: 0.01, gain: 0.12, filterType: 'lowpass', filterFrom: 1800 });
        noise({ duration: 0.5, attack: 0.02, gain: 0.045, filterType: 'lowpass', filterFrom: 1800, filterTo: 700 });
        break;
      case 'gearRampage':
        tone({ type: 'sawtooth', from: 80, to: 900, duration: 0.7, attack: 0.002, gain: 0.14, filterType: 'bandpass', filterFrom: 300, filterTo: 1000, q: 1 });
        noise({ duration: 0.6, attack: 0.002, gain: 0.08, filterType: 'bandpass', filterFrom: 1000, filterTo: 1800, q: 1.1 });
        tone({ type: 'sine', from: 55, to: 38, duration: 0.5, attack: 0.002, gain: 0.12, delay: 0.15 });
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
    const offset = Math.random() * maxOffset;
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
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.master) return;
    const target = this.muted ? 0 : this.volume;
    try {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(target, now, 0.015);
    } catch {
      this.master.gain.value = target;
    }
  }

  private persist(): void {
    try {
      window.localStorage.setItem(MUTE_KEY, String(this.muted));
      window.localStorage.setItem(VOLUME_KEY, String(this.volume));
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
  gearRampage: () => sound.play('gearRampage'),
};
