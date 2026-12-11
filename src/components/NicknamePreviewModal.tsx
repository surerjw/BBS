import { useEffect, useRef, useState } from 'react';
import { UserRound, X, Check, AlertCircle } from 'lucide-react';
import { nicknameHint, validateNickname, NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH } from '../lib/nickname';

/**
 * 닉네임 설정 UI 프로토타입 (목표 3 · N3-03 일부).
 *
 * DB 승인 전에는 서버에 아무것도 저장하지 않는다. 입력값 검증과 정규화 결과만 보여 주고,
 * 이름을 `localStorage`에 임시 보관한다(이 브라우저에만). 서버 저장은 DB 승인 후
 * `src/lib/auth.ts`의 `AUTH_ENABLED`를 켜고 이 화면을 실제 저장 흐름으로 바꾸면 된다.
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

  const close = () => onRequestClose();

  const result = validateNickname(value);
  const hint = nicknameHint(value);
  const normalized = result.nickname;
  const changed = normalized !== saved;

  const submit = () => {
    if (!result.ok) return;
    saveDraft(result.nickname);
    setSaved(result.nickname);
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
          disabled={!result.ok || !changed}
          onClick={submit}
          className={`w-full rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
            !result.ok || !changed
              ? 'cursor-not-allowed border-slate-800 bg-slate-800/40 text-slate-500'
              : 'border-amber-500/50 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
          }`}
        >
          이 브라우저에 임시 저장
        </button>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
          <p className="text-xs font-bold text-amber-200">서버 저장은 아직 꺼져 있습니다</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            닉네임·최고 기록의 서버 저장은 Supabase DB 변경(목표 3) 승인 후 켜집니다. 지금 저장하는 이름은 이
            브라우저에만 남고, 게임 플레이와 기록에는 영향을 주지 않습니다.
          </p>
          {saved && (
            <p className="mt-2 text-[11px] text-slate-300">
              임시 저장된 이름: <span className="font-bold text-amber-100">{saved}</span>
            </p>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 border-t border-amber-500/15 bg-slate-900/95 px-5 py-3 text-[11px] text-slate-500 backdrop-blur">
        DB 승인 전 미리보기 화면입니다 · ESC로 닫기
      </div>
    </dialog>
  );
}
