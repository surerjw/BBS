import { useRef, useState } from 'react';

type TouchJoystickProps = {
  onMove: (x: number, y: number) => void;
};

export default function TouchJoystick({ onMove }: TouchJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const [stick, setStick] = useState({ x: 0, y: 0 });

  const update = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const radius = 42;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    const scale = distance > radius ? radius / distance : 1;
    const x = (dx * scale) / radius;
    const y = (dy * scale) / radius;
    setStick({ x, y });
    onMove(x, y);
  };

  const release = () => {
    setStick({ x: 0, y: 0 });
    onMove(0, 0);
  };

  // MH-02: 세로 공간을 112px로 유지하려고 라벨을 조이스틱 아래가 아니라 오른쪽에 둔다(기존 132.5px → 112px).
  return (
    <div className="flex select-none items-center gap-2">
      <div
        ref={baseRef}
        className="relative h-28 w-28 shrink-0 rounded-full border-2 border-slate-500/70 bg-slate-800/75 shadow-inner"
        style={{ touchAction: 'none' }}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          update(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.preventDefault();
            update(event.clientX, event.clientY);
          }
        }}
        onPointerUp={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
          release();
        }}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <div className="absolute left-1/2 top-1/2 h-11 w-11 rounded-full border-2 border-amber-200 bg-amber-500/90 shadow-lg"
          style={{ transform: `translate(calc(-50% + ${stick.x * 42}px), calc(-50% + ${stick.y * 42}px))` }}
        />
      </div>
      <span className="text-[11px] text-slate-400">이동 조이스틱</span>
    </div>
  );
}
