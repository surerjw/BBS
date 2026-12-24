import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useRef,
  type ComponentType,
  type ErrorInfo,
  type LazyExoticComponent,
  type ReactNode,
  type RefObject,
} from 'react';
import { History, X } from 'lucide-react';

/**
 * PatchNotesModal 동적 로딩(CMD-20261225-002).
 *
 * - 첫 게임 실행 시 패치노트 본문 모듈(PATCHES 포함)은 내려받지 않는다.
 * - 패치노트 버튼을 눌러 모달이 열릴 때만 PatchNotesModal 청크를 요청한다.
 * - 로딩 중에는 같은 모달 틀의 로딩 화면을 보여 주고, 닫기·Escape·배경 클릭으로 타이틀 복귀가 가능하다.
 * - 모달이 닫힌 뒤 늦게 도착한 청크는 아무것도 자동으로 열지 않는다(open=false면 렌더하지 않음).
 * - 실패 시 흰 화면 대신 오류 안내·다시 시도·닫기·페이지 새로고침 경로를 제공한다.
 * - 성공한 모듈은 Promise·lazy 컴포넌트로 캐시해 재열기 때 중복 요청이 없다.
 */

export type PatchNotesModalProps = { open: boolean; onClose: () => void };
type PatchNotesModule = { default: ComponentType<PatchNotesModalProps> };

const CHUNK_PREFIX = '/assets/PatchNotesModal-';

/**
 * 동적 import 실패에서 청크 URL을 찾는다(전투 청크 복구 로직과 같은 방식의 최소 버전).
 * Chrome·Firefox는 오류 메시지에 URL을 담아 주고, 없으면 Resource Timing의 실패 항목에서 찾는다.
 */
function extractPatchNotesChunkUrl(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const patterns = [
    /Failed to fetch dynamically imported module:\s*(\S+)/,
    /error loading dynamically imported module:\s*(\S+)/,
    /Importing a module script failed[^:]*:\s*(\S+)/,
  ];
  for (const re of patterns) {
    const m = message.match(re);
    if (m && /^https?:\/\//.test(m[1])) return m[1].split('?')[0];
  }
  if (typeof performance !== 'undefined') {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const name = entries[i].name;
      if (name.includes(CHUNK_PREFIX) && /\.js(\?|$)/.test(name)) return name.split('?')[0];
    }
  }
  return null;
}

let cachedModule: PatchNotesModule | null = null;
let inflight: Promise<PatchNotesModule> | null = null;
let retryState: { baseUrl: string; nonce: number } | null = null;

/**
 * 패치노트 모듈을 한 번만 내려받도록 Promise를 캐시한다.
 * 실패하면 캐시에서 지워 재시도가 새로 요청하게 한다. 한 번 실패한 URL은 브라우저 모듈 맵에 남아
 * 같은 URL 재요청이 즉시 거부될 수 있어(Chrome), 실패를 본 뒤에는 `?retry=N`을 붙여 다시 내려받는다.
 */
function loadPatchNotesModule(): Promise<PatchNotesModule> {
  if (cachedModule) return Promise.resolve(cachedModule);
  if (inflight) return inflight;
  let request: Promise<PatchNotesModule>;
  if (retryState) {
    retryState.nonce += 1;
    const url = `${retryState.baseUrl}${retryState.baseUrl.includes('?') ? '&' : '?'}retry=${retryState.nonce}`;
    request = import(/* @vite-ignore */ url) as Promise<PatchNotesModule>;
  } else {
    request = import('./PatchNotesModal');
  }
  const promise: Promise<PatchNotesModule> = request.then(
    (mod) => {
      cachedModule = mod;
      if (inflight === promise) inflight = null;
      return mod;
    },
    (error: unknown) => {
      if (inflight === promise) inflight = null;
      const baseUrl = extractPatchNotesChunkUrl(error) ?? retryState?.baseUrl ?? null;
      if (baseUrl) retryState = { baseUrl, nonce: retryState?.nonce ?? 0 };
      throw error;
    },
  );
  inflight = promise;
  return promise;
}

function useEscapeToClose(onClose: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
}

/** 로딩 중 화면 — 기존 패치노트 모달의 틀(헤더·닫기 버튼·배경)을 그대로 쓰고 본문만 로딩 표시로 대체한다. */
function PatchNotesLoading({ onClose }: { onClose: () => void }) {
  useEscapeToClose(onClose);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="patch-notes-loading-title"
        aria-busy="true"
        className="flex max-h-[min(82vh,760px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-amber-400/30 bg-slate-900 shadow-[0_24px_80px_rgba(0,0,0,0.65)]"
      >
        <header className="flex items-center justify-between border-b border-amber-500/15 bg-slate-900/95 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/10">
              <History className="h-5 w-5 text-amber-300" />
            </div>
            <div className="text-left">
              <h2 id="patch-notes-loading-title" className="text-lg font-black tracking-wide text-amber-100">패치노트</h2>
              <p className="text-[11px] tracking-[0.16em] text-slate-500">CLOCK TOWER · UPDATE HISTORY</p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="패치노트 닫기"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-700 p-0 text-slate-400 transition-colors hover:border-amber-400/50 hover:text-amber-200"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 px-5 py-10 text-center">
          <div
            aria-hidden="true"
            className="h-8 w-8 rounded-full border-2 border-amber-300/25 border-t-amber-300 animate-spin"
          />
          <p className="text-sm font-bold text-amber-100">패치노트를 불러오고 있습니다…</p>
          <p className="text-xs leading-relaxed text-slate-400 break-keep">
            잠시만 기다려 주세요. 닫기를 누르면 타이틀로 돌아갑니다.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-2 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2 text-xs font-bold text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200"
          >
            닫기
          </button>
        </div>
      </section>
    </div>
  );
}

/** 로딩 실패 화면 — 타이틀을 유지한 채 오류 안내·다시 시도·닫기·새로고침 경로를 제공한다. */
function PatchNotesLoadError({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  useEscapeToClose(onClose);
  const retryButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    retryButtonRef.current?.focus();
  }, []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="patch-notes-error-title"
        className="flex max-h-[min(82vh,760px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-amber-400/30 bg-slate-900 shadow-[0_24px_80px_rgba(0,0,0,0.65)]"
      >
        <header className="flex items-center justify-between border-b border-amber-500/15 bg-slate-900/95 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/10">
              <History className="h-5 w-5 text-amber-300" />
            </div>
            <div className="text-left">
              <h2 id="patch-notes-error-title" className="text-lg font-black tracking-wide text-amber-100">패치노트</h2>
              <p className="text-[11px] tracking-[0.16em] text-slate-500">CLOCK TOWER · UPDATE HISTORY</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="패치노트 닫기"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-700 p-0 text-slate-400 transition-colors hover:border-amber-400/50 hover:text-amber-200"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="px-4 py-5 sm:px-5">
          <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/[0.08] px-4 py-4 text-left">
            <p className="text-sm font-bold text-rose-200">패치노트를 불러오지 못했습니다</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300 break-keep">
              패치노트 화면을 내려받는 중 문제가 발생했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.
              문제가 계속되면 페이지를 새로고침해 최신 버전을 받아 주세요.
            </p>
          </div>
          <div className="mt-4 flex w-full flex-col gap-2 sm:flex-row">
            <button
              ref={retryButtonRef}
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center rounded-xl border border-amber-400/60 bg-amber-500/15 px-4 py-2.5 text-sm font-bold text-amber-100 transition-colors hover:border-amber-300 hover:bg-amber-500/25"
            >
              다시 시도
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-sm font-bold text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200"
            >
              닫기
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-sm font-bold text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200"
            >
              페이지 새로고침
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

type PatchNotesErrorBoundaryProps = {
  onRetry: () => void;
  onClose: () => void;
  onFailure: () => void;
  children: ReactNode;
};
type PatchNotesErrorBoundaryState = { error: Error | null };

/** 동적 import 실패·패치노트 렌더 오류를 잡는다. 부모가 key를 바꾸면 새로 마운트된다. */
class PatchNotesErrorBoundary extends Component<PatchNotesErrorBoundaryProps, PatchNotesErrorBoundaryState> {
  state: PatchNotesErrorBoundaryState = { error: null };
  private reported = false;

  static getDerivedStateFromError(error: Error): PatchNotesErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (!this.reported) {
      this.reported = true;
      this.props.onFailure();
    }
    console.error('[patch-notes-load] 패치노트 화면 오류', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return <PatchNotesLoadError onRetry={this.props.onRetry} onClose={this.props.onClose} />;
    }
    return this.props.children;
  }
}

export default function PatchNotesModalLoader({
  open,
  attempt,
  onClose,
  onRetry,
  onFailure,
  returnFocusRef,
}: {
  open: boolean;
  /** 재시도마다 증가 — 실패한 lazy 컴포넌트를 새로 만들어 다시 요청하게 한다. */
  attempt: number;
  onClose: () => void;
  onRetry: () => void;
  onFailure: () => void;
  /** 닫힐 때 포커스를 돌려보낼 버튼(패치노트 열기 버튼). */
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const lazyRef = useRef<{ attempt: number; component: LazyExoticComponent<ComponentType<PatchNotesModalProps>> } | null>(null);
  if (!lazyRef.current || lazyRef.current.attempt !== attempt) {
    // React.lazy는 한 컴포넌트 인스턴스의 거부된 약속을 캐시하므로 재시도에는 새 lazy()가 필요하다.
    lazyRef.current = { attempt, component: lazy(loadPatchNotesModule) };
  }

  // 닫힘: 모달을 열었던 패치노트 버튼으로 포커스를 복원한다(로딩 중 닫기·오류 닫기 포함).
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const target = returnFocusRef?.current;
      if (target && target.isConnected) {
        target.focus();
        // 배경 클릭으로 닫힌 경우 클릭의 기본 포커스 동작이 끝난 뒤에도 버튼으로 복원되도록 한 프레임 뒤 다시 확인한다.
        requestAnimationFrame(() => {
          if (target.isConnected && !document.querySelector('[role="dialog"], [role="alertdialog"]')) target.focus();
        });
      }
    }
  }, [open, returnFocusRef]);

  // 모달 내부 포커스 유지: 로딩·오류·본문 어느 상태든 Tab/Shift+Tab이 배경 버튼으로 빠지지 않게 가둔다.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const dialog = document.querySelector<HTMLElement>('[role="alertdialog"], [role="dialog"]');
      if (!dialog) return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter((el) => el.getClientRects().length > 0);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        event.preventDefault();
        first.focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  if (!open) return null;
  const LazyPatchNotes = lazyRef.current.component;
  return (
    <PatchNotesErrorBoundary key={attempt} onRetry={onRetry} onClose={onClose} onFailure={onFailure}>
      <Suspense fallback={<PatchNotesLoading onClose={onClose} />}>
        <LazyPatchNotes open onClose={onClose} />
      </Suspense>
    </PatchNotesErrorBoundary>
  );
}
