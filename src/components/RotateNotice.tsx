import { Smartphone } from 'lucide-react';

/**
 * MH-01: 가로·저높이 화면 안내 화면.
 * 판정은 `useLandscapeGate`(src/lib/useLandscapeGate.ts)가 맡는다.
 */

export default function RotateNotice({ tone = 'amber' }: { tone?: 'amber' | 'violet' }) {
  const accent = tone === 'violet' ? 'text-violet-200' : 'text-amber-200';
  const icon = tone === 'violet' ? 'text-violet-300' : 'text-amber-300';
  const body = tone === 'violet' ? 'text-violet-100/75' : 'text-amber-100/75';
  const bg = tone === 'violet' ? 'bg-[#05030f]' : 'bg-slate-950';

  return (
    <div
      role="alertdialog"
      aria-label="세로 화면 안내"
      className={`fixed inset-0 z-50 flex touch-none flex-col items-center justify-center overflow-hidden px-6 text-center ${bg}`}
    >
      <Smartphone className={`h-10 w-10 rotate-90 ${icon}`} aria-hidden />
      <h2 className={`mt-3 text-xl font-black break-keep ${accent}`}>세로 화면으로 돌려 주세요</h2>
      <p className={`mt-2 max-w-[22rem] text-sm leading-relaxed break-keep ${body}`}>
        CLOCK TOWER는 세로 화면에 맞춰져 있어요.
        <br />
        세로로 돌리면 멈춘 그 자리에서 전투가 바로 이어집니다.
      </p>
      <p className={`mt-4 text-xs ${body}`}>가로 화면에서는 전투가 진행되지 않습니다.</p>
    </div>
  );
}
