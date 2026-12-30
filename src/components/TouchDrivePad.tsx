import type { AccelMode } from '../types';

interface TouchDrivePadProps {
  visible: boolean;
  accelMode: AccelMode;
  onVirtualKey: (key: string, pressed: boolean) => void;
}

/**
 * Responsive touch-screen driving pedals & steering controls shown during Endless Drive.
 * Positioned above the collapsible ControlDock with zero HUD collision.
 */
export function TouchDrivePad({ visible, accelMode, onVirtualKey }: TouchDrivePadProps) {
  if (!visible) return null;

  const bindKey = (key: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onVirtualKey(key, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onVirtualKey(key, false);
    },
    onPointerCancel: () => onVirtualKey(key, false),
    onPointerLeave: () => onVirtualKey(key, false),
  });

  const forwardLabel = accelMode === 'auto' ? 'BOOST' : 'GAS';
  const forwardHint = accelMode === 'auto' ? '▲/W Boost' : '▲/W Gas';

  return (
    <div
      className="fixed bottom-24 sm:bottom-28 inset-x-3 sm:inset-x-6 z-20 pointer-events-none flex items-end justify-between gap-4"
      aria-label="Endless drive controls"
    >
      {/* Left steering arrow cluster (Mobile/Tablet) */}
      <div className="flex items-center gap-2 pointer-events-auto lg:hidden">
        <button
          type="button"
          aria-label="Steer left"
          {...bindKey('a')}
          className="w-13 h-13 rounded-lg bg-[#080a0d]/85 border border-white/18 active:border-[#4d90e8] active:bg-[#1c69d4]/30 text-white font-display-bmw text-xl font-bold select-none touch-none"
        >
          ◀
        </button>
        <button
          type="button"
          aria-label="Steer right"
          {...bindKey('d')}
          className="w-13 h-13 rounded-lg bg-[#080a0d]/85 border border-white/18 active:border-[#4d90e8] active:bg-[#1c69d4]/30 text-white font-display-bmw text-xl font-bold select-none touch-none"
        >
          ▶
        </button>
      </div>

      {/* Desktop crisp hint badge */}
      <div className="hidden lg:flex items-center gap-2.5 px-3.5 py-2 rounded-md bg-[#080a0d]/84 border border-white/12 font-mono-bmw text-[11px] text-[#c4c9cf]">
        <span className="text-[#4d90e8] font-semibold">ENDLESS DRIVE</span>
        <span aria-hidden="true">·</span>
        <span className="text-white font-medium">
          {accelMode === 'auto' ? 'AUTO CRUISE' : 'MANUAL GAS'}
        </span>
        <span aria-hidden="true">·</span>
        <span>◀/▶ Steer</span>
        <span aria-hidden="true">·</span>
        <span>{forwardHint}</span>
        <span aria-hidden="true">·</span>
        <span>▼/S Back</span>
        <span aria-hidden="true">·</span>
        <span>Space Brake</span>
        <span aria-hidden="true">·</span>
        <span>C Cam</span>
      </div>

      {/* Right pedal cluster (Mobile/Tablet) */}
      <div className="flex items-center gap-2 pointer-events-auto lg:hidden">
        <button
          type="button"
          aria-label="Back or Reverse"
          {...bindKey('s')}
          className="px-3 h-13 rounded-lg bg-[#080a0d]/85 border border-white/18 active:border-[#4d90e8] active:bg-white/15 text-[#c4c9cf] font-mono-bmw text-[11px] font-semibold select-none touch-none"
        >
          BACK
        </button>
        <button
          type="button"
          aria-label="Brake"
          {...bindKey(' ')}
          className="px-3 h-13 rounded-lg bg-[#080a0d]/85 border border-white/18 active:border-[#4d90e8] active:bg-[#1c69d4]/35 text-white font-mono-bmw text-[11px] font-semibold select-none touch-none"
        >
          BRAKE
        </button>
        <button
          type="button"
          aria-label={accelMode === 'auto' ? 'Boost' : 'Accelerate'}
          {...bindKey('w')}
          className="px-3.5 h-13 rounded-lg bg-[#1c69d4]/88 border border-[#4d90e8] active:bg-[#0066b1] text-white font-mono-bmw text-[11px] font-bold select-none touch-none"
        >
          {forwardLabel}
        </button>
      </div>
    </div>
  );
}
