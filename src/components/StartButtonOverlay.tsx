import { SlidersHorizontal, Video } from 'lucide-react';
import type { ExperiencePhase } from '../types';

interface StartButtonOverlayProps {
  phase: ExperiencePhase;
  plateText: string;
  socketScreenX: number;
  socketScreenY: number;
  onStart: () => void;
  onStartAutoVideoRun: () => void;
  onBackToSetup: () => void;
  onSkipToExplore: () => void;
}

/**
 * Tactile, HDR-styled BMW Engine Start/Stop button presented on cockpit arrival.
 * Responsive across small mobile viewports and large monitors without overlapping headers.
 */
export function StartButtonOverlay({
  phase,
  plateText,
  socketScreenX,
  socketScreenY,
  onStart,
  onStartAutoVideoRun,
  onBackToSetup,
  onSkipToExplore,
}: StartButtonOverlayProps) {
  if (phase !== 'landing' && phase !== 'inserting') return null;

  const isInserting = phase === 'inserting';

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const originX = vw * 0.5;
  const originY = vh * (vh < 720 ? 0.58 : 0.61);

  const safeSocketX = Math.max(40, Math.min(vw - 40, socketScreenX));
  const safeSocketY = Math.max(84, Math.min(vh - 40, socketScreenY));
  const deltaX = safeSocketX - originX;
  const deltaY = safeSocketY - originY;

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
      {/* Top headline safely below navbar */}
      <div
        className="w-full pt-20 sm:pt-24 md:pt-28 px-4 sm:px-6 text-center transition-opacity duration-500"
        style={{ opacity: isInserting ? 0 : 1 }}
      >
        <p className="font-mono-bmw text-[10px] sm:text-xs tracking-[0.2em] text-[#c4c9cf] uppercase mb-2">
          BMW M4 · Plate: {plateText || 'M · M4 G82'}
        </p>
        <h1 className="font-display-bmw text-3xl sm:text-5xl md:text-6xl font-semibold tracking-tight text-white [text-wrap:balance] leading-[0.98]">
          Press Start to Enter the Cockpit
        </h1>
        <p className="mt-2.5 text-xs sm:text-sm text-[#c4c9cf] max-w-md mx-auto">
          Engage the engine button to mount it on the center console and launch up the mountain pass.
        </p>
      </div>

      {/* Tactile BMW Engine Start/Stop Button */}
      <div
        className="fixed left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
        style={{ top: vh < 720 ? '58%' : '61%', ...flyStyle }}
      >
        <div className="bmw-start-bezel relative w-32 h-32 sm:w-44 sm:h-44 rounded-full p-2.5 sm:p-3 flex items-center justify-center">
          <div className="absolute inset-[6px] sm:inset-[7px] rounded-full border border-[#4d90e8]/55 pointer-events-none" />

          <button
            type="button"
            onClick={onStart}
            disabled={isInserting}
            aria-label="Start BMW engine"
            className="bmw-start-cap relative w-full h-full rounded-full flex flex-col items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-black transition-transform duration-150"
          >
            <span className="font-display-bmw text-2xl sm:text-[34px] font-bold tracking-[0.14em] text-white leading-none">
              START
            </span>
            <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.22em] text-white/90 mt-1 leading-none">
              ENGINE
            </span>
            <span className="w-8 sm:w-10 h-[1px] bg-white/50 my-1.5 sm:my-2" aria-hidden="true" />
            <span className="font-display-bmw text-sm sm:text-base font-semibold tracking-[0.2em] text-white/95 leading-none">
              STOP
            </span>
          </button>
        </div>
      </div>

      {/* Responsive bottom action strip */}
      <div
        className="w-full pb-6 sm:pb-10 px-4 flex flex-col items-center gap-2.5 transition-opacity duration-300"
        style={{ opacity: isInserting ? 0 : 1 }}
      >
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 text-xs text-[#c4c9cf] pointer-events-auto">
          <button
            type="button"
            onClick={onBackToSetup}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#080a0d]/85 border border-white/15 text-[#c4c9cf] hover:text-white hover:border-white/35 transition-colors cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#4d90e8]" />
            <span>Edit Build</span>
          </button>

          <button
            type="button"
            onClick={onStartAutoVideoRun}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#080a0d]/85 border border-[#4d90e8]/55 text-white hover:bg-[#1c69d4] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Video className="w-3.5 h-3.5" />
            <span>Record & Download Video</span>
          </button>

          <button
            type="button"
            onClick={onSkipToExplore}
            className="px-2 py-1 text-white/90 hover:text-[#4d90e8] underline underline-offset-4 decoration-white/35 hover:decoration-[#4d90e8] transition-colors cursor-pointer whitespace-nowrap"
          >
            Skip to 3D Explorer
          </button>
        </div>
      </div>
    </div>
  );
}
