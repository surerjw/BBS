import { useEffect, useRef, useState } from 'react';
import { UserRound, X, Check, AlertCircle } from 'lucide-react';
import { nicknameHint, validateNickname, NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH } from '../lib/nickname';
import { AUTH_ENABLED, ensureSession, loadMyProfile, saveNickname } from '../lib/auth';

/**
 * 닉네임 설정 UI 프로토타입 (목표 3 · N3-03 일부).
 *
 * AUTH_ENABLED가 꺼져 있으면 기존처럼 입력값만 검증하고 이 브라우저에 임시 저장한다.
 * 플래그가 켜진 배포에서는 익명 세션을 확인한 뒤 profiles에 닉네임을 저장한다.
 * 서버 중복 판정은 DB UNIQUE 제약이 최종 책임을 지며 공개 프로필 뷰에 의존하지 않는다.
 */

const DRAFT_KEY = 'clocktower.nickname.draft.v1';

type NicknamePreviewModalProps = {
  open: boolean;
  onRequestClose: () => void;
};

function loadDraft(): string {
  try {
    return window.localStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveDraft(nickname: string): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, nickname);
  } catch {
    // 저장이 막힌 브라우저에서는 이번 세션에만 유지한다.
  }
}

export default function NicknamePreviewModal({ open, onRequestClose }: NicknamePreviewModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [value, setValue] = useState(() => loadDraft());
  const [saved, setSaved] = useState(() => loadDraft());
  const [busy, setBusy] = useState(false);
  const [serverMessage, setServerMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open || !AUTH_ENABLED) return;
    let active = true;
    setBusy(true);
    setServerMessage(null);
    void (async () => {
      try {
        const session = await ensureSession();
        if (!session) throw new Error('계정 연결을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.');
        const profile = await loadMyProfile();
        if (!active) return;
        if (profile) {
          setValue(profile.nickname);
          setSaved(profile.nickname);
        } else {
          setSaved('');
        }
      } catch (error) {
        if (active) setServerMessage(error instanceof Error ? error.message : '프로필을 불러오지 못했어요.');
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [open]);

  const close = () => onRequestClose();

  const result = validateNickname(value);
  const hint = nicknameHint(value);
  const normalized = result.nickname;
  const changed = normalized !== saved;

  const submit = async () => {
    if (!result.ok || busy) return;
    if (!AUTH_ENABLED) {
      saveDraft(result.nickname);
      setSaved(result.nickname);
      setServerMessage('이 기기에 임시 저장했어요.');
      return;
    }

    setBusy(true);
    setServerMessage(null);
    try {
      const response = await saveNickname(result.nickname);
      if (!response.ok) {
        setServerMessage(response.message);
        return;
      }
      setValue(response.profile.nickname);
      setSaved(response.profile.nickname);
      setServerMessage('닉네임을 서버에 저장했어요.');
    } catch {
      setServerMessage('저장에 실패했어요. 네트워크 상태를 확인하고 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="nickname-title"
      onClose={close}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
      className="m-auto w-[min(92vw,24rem)] max-h-[88vh] overflow-y-auto rounded-2xl border border-amber-500/30 bg-slate-900 p-0 text-amber-50 shadow-[0_25px_80px_rgba(0,0,0,0.65)]"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-amber-500/15 bg-slate-900/95 px-5 py-4 backdrop-blur">
        <div className="flex items-center gap-2">
          <UserRound className="h-4 w-4 text-amber-400" />
          <h2 id="nickname-title" className="text-sm font-black tracking-[0.25em] text-amber-200">
            NICKNAME
          </h2>
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={close}
          aria-label="닉네임 화면 닫기"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-400 transition-colors hover:border-amber-500/50 hover:text-amber-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-4 px-5 py-5">
        <div>
          <label htmlFor="nickname-input" className="text-sm font-bold text-amber-100">
            사용할 닉네임
          </label>
          <p className="mt-0.5 text-xs leading-snug text-slate-400">
            {NICKNAME_MIN_LENGTH}~{NICKNAME_MAX_LENGTH}자, 한글·영문·숫자만. 대소문자는 구분하지 않습니다.
          </p>
          <input
            ref={inputRef}
            id="nickname-input"
            type="text"
            value={value}
            autoComplete="off"
            spellCheck={false}
            maxLength={NICKNAME_MAX_LENGTH + 8}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                submit();
              }
            }}
            placeholder="예: 크로노기사"
            aria-invalid={!result.ok && result.error !== 'empty'}
            aria-describedby="nickname-hint"
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-amber-50 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
          />
          <p
            id="nickname-hint"
            className={`mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug ${
              hint ? 'text-rose-300' : result.ok ? 'text-emerald-300/90' : 'text-slate-500'
            }`}
          >
            {hint ? <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" /> : result.ok ? <Check className="mt-0.5 h-3 w-3 shrink-0" /> : null}
            <span>
              {hint ?? (result.ok ? '사용할 수 있는 형식입니다.' : '닉네임을 입력하면 바로 확인합니다.')}
            </span>
          </p>
        </div>

        {result.ok && (
          <div className="rounded-xl border border-slate-700/70 bg-slate-950/50 p-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300/80">PREVIEW</p>
            <p className="mt-1.5 text-lg font-black text-amber-100">{normalized}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              중복 비교 키: <span className="text-slate-300">{result.key}</span> · 길이 {result.length}자
            </p>
          </div>
        )}

        <button
          type="button"
          disabled={!result.ok || !changed || busy}
          onClick={() => void submit()}
          className={`w-full rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
            !result.ok || !changed
              ? 'cursor-not-allowed border-slate-800 bg-slate-800/40 text-slate-500'
              : 'border-amber-500/50 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
          }`}
        >
          {busy ? '저장 중…' : AUTH_ENABLED ? '서버에 닉네임 저장' : '이 브라우저에 임시 저장'}
        </button>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
          <p className="text-xs font-bold text-amber-200">
            {AUTH_ENABLED ? '서버 닉네임 저장' : '서버 저장은 아직 꺼져 있습니다'}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            {AUTH_ENABLED
              ? '닉네임은 서버에 저장되며, 중복 여부는 데이터베이스가 최종 확인합니다.'
              : '지금 저장하는 이름은 이 브라우저에만 남고, 게임 플레이와 기록에는 영향을 주지 않습니다.'}
          </p>
          {serverMessage && (
            <p role="status" className="mt-2 text-[11px] text-slate-300">{serverMessage}</p>
          )}
          {saved && (
            <p className="mt-2 text-[11px] text-slate-300">
              {AUTH_ENABLED ? '저장된 닉네임:' : '임시 저장된 이름:'}{' '}
              <span className="font-bold text-amber-100">{saved}</span>
            </p>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 border-t border-amber-500/15 bg-slate-900/95 px-5 py-3 text-[11px] text-slate-500 backdrop-blur">
        {AUTH_ENABLED ? '서버 프로필 설정 · ESC로 닫기' : '로컬 미리보기 · ESC로 닫기'}
      </div>
    </dialog>
  );
}
