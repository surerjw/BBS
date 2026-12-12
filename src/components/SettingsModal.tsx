import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Settings, X, Volume2, Music, Gamepad2, Sparkles, UserRound } from 'lucide-react';
import { sfx, sound } from '../game/sound';
import { useSoundSettings } from '../lib/useSoundSettings';
import { useGameSettings, updateGameSettings, type JoystickMode } from '../lib/settings';
import NicknamePreviewModal from './NicknamePreviewModal';
import { AUTH_ENABLED, authStateFrom, authStateLabel, ensureSession, getCurrentUser } from '../lib/auth';

type SettingsModalProps = {
  open: boolean;
  onRequestClose: () => void;
};

function Switch({
  checked,
  onChange,
  label,
  description,
  labelledBy,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  labelledBy: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p id={labelledBy} className="text-sm font-bold text-amber-100">{label}</p>
        {description && <p className="mt-0.5 text-xs leading-snug text-slate-400">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelledBy}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors ${
          disabled
            ? 'cursor-not-allowed border-slate-800 bg-slate-800/60 opacity-50'
            : checked
              ? 'border-amber-400 bg-amber-500/80'
              : 'border-slate-600 bg-slate-700'
        }`}
      >
        <span
          className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-slate-100 shadow transition-all ${
            checked ? 'left-6' : 'left-1'
          }`}
        />
      </button>
    </div>
  );
}

function VolumeSlider({
  value,
  onChange,
  label,
  disabled,
  labelledBy,
}: {
  value: number;
  onChange: (next: number) => void;
  label: string;
  disabled?: boolean;
  labelledBy: string;
}) {
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between">
        <span id={labelledBy} className="text-xs font-medium text-slate-400">{label}</span>
        <span className={`text-[11px] tabular-nums ${disabled ? 'text-slate-600' : 'text-amber-200/70'}`}>
          {Math.round(value * 100)}%
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(value * 100)}
        aria-labelledby={labelledBy}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
        className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
      />
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Music;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300/80">
        <Icon className="h-3.5 w-3.5" />
        {title}
      </h3>
      <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-950/50 p-3.5">
        {children}
      </div>
    </section>
  );
}

const JOYSTICK_OPTIONS: { value: JoystickMode; label: string; hint: string }[] = [
  { value: 'auto', label: '자동', hint: '터치 기기에서만 표시' },
  { value: 'always', label: '항상', hint: 'PC에서도 표시' },
  { value: 'off', label: '끔', hint: '항상 숨김' },
];

export default function SettingsModal({ open, onRequestClose }: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const [nicknameOpen, setNicknameOpen] = useState(false);
  const [accountLabel, setAccountLabel] = useState(() => authStateLabel('disabled'));
  const { muted, sfxEnabled, volume, bgmEnabled, bgmVolume } = useSoundSettings();
  const { joystickMode, screenEffects } = useGameSettings();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      requestAnimationFrame(() => closeButtonRef.current?.focus());
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    if (!AUTH_ENABLED) {
      setAccountLabel(authStateLabel('disabled'));
      return () => {
        active = false;
      };
    }

    setAccountLabel('계정 확인 중…');
    void ensureSession()
      .then(async (session) => {
        if (!active) return;
        if (!session) {
          setAccountLabel(authStateLabel('signed-out'));
          return;
        }
        const user = await getCurrentUser();
        if (active) setAccountLabel(authStateLabel(authStateFrom(user)));
      })
      .catch(() => {
        if (active) setAccountLabel(authStateLabel('unavailable'));
      });
    return () => {
      active = false;
    };
  }, [open]);

  const close = () => onRequestClose();

  const toggleSound = () => {
    sound.init();
    const nextMuted = sound.toggleMuted();
    if (!nextMuted) sfx.uiClick();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-title"
      onClose={close}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
      className="m-auto w-[min(92vw,26rem)] max-h-[88vh] overflow-y-auto rounded-2xl border border-amber-500/30 bg-slate-900 p-0 text-amber-50 shadow-[0_25px_80px_rgba(0,0,0,0.65)]"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-amber-500/15 bg-slate-900/95 px-5 py-4 backdrop-blur">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-amber-400" />
          <h2 id="settings-title" className="text-sm font-black tracking-[0.25em] text-amber-200">SETTINGS</h2>
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={close}
          aria-label="설정 닫기"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-400 transition-colors hover:border-amber-500/50 hover:text-amber-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-5 px-5 py-5">
        <Section icon={Volume2} title="사운드">
          <Switch
            labelledBy="settings-sfx-label"
            label="효과음"
            description="공격·피격·반격 등 모든 게임 효과음"
            checked={sfxEnabled && !muted}
            onChange={(next) => {
              sound.init();
              if (muted) sound.setMuted(false);
              sound.setSfxEnabled(next);
              if (next) sfx.uiClick();
            }}
          />
          <VolumeSlider
            labelledBy="settings-sfx-volume"
            label="효과음 음량"
            value={volume}
            disabled={muted || !sfxEnabled}
            onChange={(next) => {
              sound.init();
              sound.setVolume(next);
              sfx.uiClick();
            }}
          />
          <div className="h-px bg-slate-700/60" />
          <Switch
            labelledBy="settings-bgm-label"
            label="배경음악"
            description="타이틀·보스전별 BGM"
            checked={bgmEnabled && !muted}
            onChange={(next) => {
              sound.init();
              if (muted) sound.setMuted(false);
              sound.setBgmEnabled(next);
            }}
          />
          <VolumeSlider
            labelledBy="settings-bgm-volume"
            label="배경음악 음량"
            value={bgmVolume}
            disabled={muted || !bgmEnabled}
            onChange={(next) => sound.setBgmVolume(next)}
          />
          <button
            type="button"
            onClick={toggleSound}
            className={`mt-1 w-full rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
              muted
                ? 'border-rose-400/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                : 'border-slate-700 text-slate-300 hover:border-amber-500/40 hover:text-amber-200'
            }`}
          >
            {muted ? '전체 소리 켜기' : '전체 소리 끄기'}
          </button>
        </Section>

        <Section icon={Gamepad2} title="조작">
          <div>
            <p id="settings-joystick-label" className="text-sm font-bold text-amber-100">모바일 조이스틱</p>
            <p className="mt-0.5 text-xs leading-snug text-slate-400">
              손가락으로 이동할 때 화면에 표시할지 정합니다.
            </p>
            <div
              role="group"
              aria-labelledby="settings-joystick-label"
              className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-950/70 p-1"
            >
              {JOYSTICK_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={joystickMode === option.value}
                  onClick={() => updateGameSettings({ joystickMode: option.value })}
                  className={`rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                    joystickMode === option.value
                      ? 'bg-amber-500/90 text-slate-950'
                      : 'text-slate-400 hover:bg-slate-800/80 hover:text-amber-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {JOYSTICK_OPTIONS.find((option) => option.value === joystickMode)?.hint}
            </p>
          </div>
        </Section>

        <Section icon={Sparkles} title="화면">
          <Switch
            labelledBy="settings-fx-label"
            label="화면 연출"
            description="화면 흔들림·플래시·테두리 맥동. 공격 예고선과 탄환은 그대로 표시됩니다."
            checked={screenEffects}
            onChange={(next) => updateGameSettings({ screenEffects: next })}
          />
        </Section>

        <Section icon={UserRound} title="계정">
          <div>
            <p className="text-sm font-bold text-amber-100">{accountLabel}</p>
            <p className="mt-0.5 text-xs leading-snug text-slate-400">
              {AUTH_ENABLED
                ? '계정 세션은 자동으로 준비됩니다. 최고 기록 동기화는 별도 기능 스위치와 검증을 거쳐 작동합니다.'
                : '지금은 기록이 이 브라우저에만 저장됩니다. 서버 계정 기능은 아직 비활성화되어 있습니다.'}
            </p>
            <button
              type="button"
              onClick={() => setNicknameOpen(true)}
              className="mt-2.5 w-full rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 transition-colors hover:border-amber-500/40 hover:text-amber-200"
            >
              {AUTH_ENABLED ? '닉네임 설정' : '닉네임 미리보기'}
            </button>
          </div>
        </Section>
      </div>

      <NicknamePreviewModal open={nicknameOpen} onRequestClose={() => setNicknameOpen(false)} />

      <div className="sticky bottom-0 border-t border-amber-500/15 bg-slate-900/95 px-5 py-3 text-[11px] text-slate-500 backdrop-blur">
        설정은 이 기기에 자동으로 저장됩니다 · ESC로 닫기
      </div>
    </dialog>
  );
}
