import type { AppTab, CameraPreset } from '../types';

interface HomepageSectionsProps {
  onJumpToPreset: (preset: CameraPreset) => void;
  onSwitchTab: (tab: AppTab) => void;
}

/**
 * Streamlined editorial homepage sections (zero duplicate spec tables or paint pickers!).
 * Keeps the 3D BMW M4 unobstructed and funnels smoothly into the Engine Blueprint & Specs tabs.
 */
export function HomepageSections({ onJumpToPreset, onSwitchTab }: HomepageSectionsProps) {
  return (
    <div className="relative z-10 pointer-events-none">
      {/* Chapter 01 — Exterior Presence */}
      <section className="min-h-screen flex items-end md:items-center px-6 md:px-14 pb-28 pt-28">
        <div className="max-w-md pointer-events-auto bg-[#080a0d]/84 border border-white/12 p-7 rounded-lg">
          <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.14em] mb-3">
            01. G82 LCI Exterior
          </p>
          <h2 className="font-display-bmw text-4xl md:text-5xl font-semibold text-white tracking-tight leading-[1.02]">
            Sculpted for Thin Alpine Air
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#c4c9cf]">
            Widebody arched rear haunches, twin hood power domes, frameless vertical kidney grilles,
            forged 826M Y-spoke wheels, and a double-bubble CFRP roof cut cleanly through mountain
            wind.
          </p>
          <div className="mt-6 pt-5 border-t border-white/12 flex items-center gap-6 text-xs">
            <button
              type="button"
              onClick={() => onJumpToPreset('orbit')}
              className="text-white hover:text-[#4d90e8] underline underline-offset-4 decoration-[#1c69d4] transition-colors cursor-pointer"
            >
              Inspect 360°
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('specs')}
              className="text-[#c4c9cf] hover:text-white transition-colors cursor-pointer"
            >
              Factory Specs
            </button>
          </div>
        </div>
      </section>

      {/* Chapter 02 — Cockpit & Controls */}
      <section className="min-h-screen flex items-end md:items-center justify-end px-6 md:px-14 pb-28 pt-24">
        <div className="max-w-md pointer-events-auto bg-[#080a0d]/84 border border-white/12 p-7 rounded-lg">
          <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.14em] mb-3">
            02. Driver Cockpit
          </p>
          <h2 className="font-display-bmw text-4xl md:text-5xl font-semibold text-white tracking-tight leading-[1.02]">
            Built Around One Pair of Hands
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#c4c9cf]">
            A thick-rimmed M Sport wheel crowned with the BMW roundel, live curved iDrive display,
            and console Start/Stop switch deliver instant feedback across all eight ZF 8HP76 ratios.
          </p>
          <div className="mt-6 pt-5 border-t border-white/12 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => onJumpToPreset('cockpit')}
              className="text-white hover:text-[#4d90e8] underline underline-offset-4 decoration-[#1c69d4] transition-colors cursor-pointer"
            >
              Enter Cockpit
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('interior')}
              className="text-[#c4c9cf] hover:text-white transition-colors cursor-pointer"
            >
              Cabin Details
            </button>
          </div>
        </div>
      </section>

      {/* Chapter 03 — Traffic Weave & Cliffside Slow-Mo Drift */}
      <section className="min-h-screen flex flex-col justify-end px-6 md:px-14 pb-28 pt-24">
        <div className="max-w-md pointer-events-auto bg-[#080a0d]/84 border border-white/12 p-7 rounded-lg">
          <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.14em] mb-3">
            03. Alpine Pass Dynamics
          </p>
          <h2 className="font-display-bmw text-4xl md:text-5xl font-semibold text-white tracking-tight leading-[1.02]">
            Carving Between Mountain Traffic
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#c4c9cf]">
            With 523 hp and 650 Nm on tap from the S58B30T0 inline-6, the M4 slices between alpine
            cruisers and pitches sideways in slow motion above the valley river.
          </p>
          <div className="mt-6 pt-5 border-t border-white/12 flex items-center gap-6 text-xs">
            <button
              type="button"
              onClick={() => onJumpToPreset('drift')}
              className="text-white hover:text-[#4d90e8] underline underline-offset-4 decoration-[#1c69d4] transition-colors cursor-pointer"
            >
              Replay Drift
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('engine')}
              className="text-[#c4c9cf] hover:text-white transition-colors cursor-pointer"
            >
              Open 3D Engine Blueprint
            </button>
          </div>
        </div>

        <footer className="w-full mt-12 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#7c848e] pointer-events-auto">
          <span>BMW M4 Competition (G82 LCI) · Alpine Drive</span>
          <span>Keys: 1–4 Camera · S Slow-Mo · R Rev · L Lights · M Mute</span>
        </footer>
      </section>
    </div>
  );
}
