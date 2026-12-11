import { Volume2, VolumeX } from 'lucide-react';
import { sfx, sound } from '../game/sound';
import { useSoundSettings } from '../lib/useSoundSettings';

/**
 * 게임 소리(효과음+배경음악) 마스터 토글.
 * - 기본형: 음소거 버튼 + 효과음 음량 슬라이더
 * - compact: 아이콘 버튼만 (전투 HUD)
 */
export default function SoundControls({ compact = false }: { compact?: boolean }) {
  const { muted, volume, sfxEnabled } = useSoundSettings();
  const silent = muted || !sfxEnabled;

  const toggle = () => {
    sound.init();
    const nextMuted = sound.toggleMuted();
    if (!nextMuted) sfx.uiClick();
  };

  const label = muted ? '게임 소리 켜기' : '게임 소리 끄기';

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={!muted}
        aria-label={label}
        title={label}
        className={`inline-flex items-center justify-center rounded-lg border transition-colors ${
          compact ? 'h-11 w-11' : 'h-8 w-8'
        } ${
          silent
            ? 'border-slate-700 bg-slate-900/80 text-slate-500 hover:text-slate-300'
            : 'border-amber-500/40 bg-slate-900/80 text-amber-300 hover:text-amber-200'
        }`}
      >
        {silent ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
      {!compact && (
        <>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(volume * 100)}
            onChange={(event) => sound.setVolume(Number(event.target.value) / 100)}
            aria-label="효과음 음량"
            className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-slate-700 accent-amber-400 disabled:opacity-40"
            disabled={muted || !sfxEnabled}
          />
          <span className={`w-8 text-[10px] tabular-nums ${silent ? 'text-slate-600' : 'text-amber-200/60'}`}>
            {silent ? 'OFF' : `${Math.round(volume * 100)}%`}
          </span>
        </>
      )}
    </div>
  );
}
