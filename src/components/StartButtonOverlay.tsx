import type { ExperiencePhase } from '../types';

interface StartButtonOverlayProps {
  phase: ExperiencePhase;
  socketScreenX: number;
  socketScreenY: number;
  onStart: () => void;
  onSkipToExplore: () => void;
}

/**
 * Tactile, HDR-styled BMW Engine Start/Stop button presented on landing.
 * Pressing it physically flies and scales the button down into its exact
 * 3D center-console dashboard socket, locking in to trigger cockpit ignition.
 */
export function StartButtonOverlay({
  phase,
  socketScreenX,
  socketScreenY,
  onStart,
  onSkipToExplore,
}: StartButtonOverlayProps) {
  if (phase !== 'landing' && phase !== 'inserting') return null;

  const isInserting = phase === 'inserting';

  // Compute flight delta from viewport center-lower start position to projected 3D dashboard socket
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const originX = vw * 0.5;
  const originY = vh * 0.61;
  const deltaX = socketScreenX - originX;
  const deltaY = socketScreenY - originY;

  const flyStyle = isInserting
    ? {
        transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(0.24) perspective(600px) rotateX(28deg)`,
        opacity: 0.92,
        transition: 'transform 860ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease 720ms',
      }
    : {
        transform: 'translate3d(0, 0, 0) scale(1)',
        opacity: 1,
        transition: 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1)',
      };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between pointer-events-none"
      aria-label="BMW ignition start screen"
    >
      {/* Subtle dark top/bottom scrim strictly for legibility — center stays open to see BMW steering roundel */}
      <div
        className="w-full pt-24 md:pt-28 px-6 text-center transition-opacity duration-500"
        style={{ opacity: isInserting ? 0 : 1 }}
      >
        <p className="font-mono-bmw text-xs tracking-[0.22em] text-[#c4c9cf] uppercase mb-3">
          BMW M4 Competition · Alpine Pass
        </p>
        <h1 className="font-display-bmw text-4xl sm:text-6xl font-semibold tracking-tight text-white [text-wrap:balance] leading-[0.98]">
          Press Start to Enter the Cockpit
        </h1>
        <p className="mt-3 text-sm text-[#c4c9cf] max-w-md mx-auto">
          Engage the engine button to mount it on the center console and launch up the mountain pass.
        </p>
      </div>

      {/* Tactile BMW Engine Start/Stop Button anchored near center-lower viewport */}
      <div
        className="fixed left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
        style={{ top: '61%', ...flyStyle }}
      >
        {/* Outer brushed chrome dashboard bezel */}
        <div className="bmw-start-bezel relative w-40 h-40 sm:w-44 sm:h-44 rounded-full p-3 flex items-center justify-center">
          {/* Thin Bavarian Blue precision ring */}
          <div className="absolute inset-[7px] rounded-full border border-[#4d90e8]/55 pointer-events-none" />

          <button
            type="button"
            onClick={onStart}
            disabled={isInserting}
            aria-label="Start BMW engine"
            className="bmw-start-cap relative w-full h-full rounded-full flex flex-col items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-black transition-transform duration-150"
          >
            <span className="font-display-bmw text-3xl sm:text-[34px] font-bold tracking-[0.14em] text-white leading-none">
              START
            </span>
            <span className="text-[11px] font-semibold tracking-[0.24em] text-white/90 mt-1 leading-none">
              ENGINE
            </span>
            <span className="w-10 h-[1px] bg-white/50 my-2" aria-hidden="true" />
            <span className="font-display-bmw text-base font-semibold tracking-[0.2em] text-white/95 leading-none">
              STOP
            </span>
          </button>
        </div>
      </div>

      {/* Quiet bottom helper line + secondary skip affordance */}
      <div
        className="w-full pb-10 px-6 flex flex-col items-center gap-3 transition-opacity duration-300"
        style={{ opacity: isInserting ? 0 : 1 }}
      >
        <div className="flex items-center gap-3 text-xs text-[#c4c9cf]">
          <span>Interactive 3D Audio Enabled</span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onSkipToExplore}
            className="pointer-events-auto text-white hover:text-[#4d90e8] underline underline-offset-4 decoration-white/35 hover:decoration-[#4d90e8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Skip to 3D Explorer
          </button>
        </div>
      </div>
    </div>
  );
}
