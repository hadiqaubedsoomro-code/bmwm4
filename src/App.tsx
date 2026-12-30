import { useEffect, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock';
import { EngineBlueprintView } from './components/EngineBlueprintView';
import { HomepageSections } from './components/HomepageSections';
import { ChassisTab, InteriorTab, SpecsTab } from './components/InfoTabs';
import { StartButtonOverlay } from './components/StartButtonOverlay';
import { BmwExperienceEngine } from './three/engine';
import type { AppTab, BmwPaintId, CameraPreset, TelemetrySnapshot } from './types';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  phase: 'landing',
  cameraPreset: 'cockpit',
  speedKmh: 0,
  rpm: 850,
  gearLabel: 'P',
  driftDeg: 0,
  timeScale: 1,
  isSlowMo: false,
  engineOn: false,
  headlightsOn: true,
  sequenceProgress: 0,
  socketScreenX: 720,
  socketScreenY: 560,
};

/** Clean inline BMW Roundel SVG (pure logo colors: #000000, #FFFFFF, #1C69D4, #C4C9CF) */
function BmwRoundelMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="30.5" fill="#C4C9CF" />
      <circle cx="32" cy="32" r="28" fill="#000000" />
      <circle cx="32" cy="32" r="18.5" fill="#C4C9CF" />
      <path d="M32 32 L32 15 A17 17 0 0 0 15 32 Z" fill="#1C69D4" />
      <path d="M32 32 L49 32 A17 17 0 0 0 32 15 Z" fill="#FFFFFF" />
      <path d="M32 32 L32 49 A17 17 0 0 0 49 32 Z" fill="#1C69D4" />
      <path d="M32 32 L15 32 A17 17 0 0 0 32 49 Z" fill="#FFFFFF" />
      <line x1="15" y1="32" x2="49" y2="32" stroke="#C4C9CF" strokeWidth="1.2" />
      <line x1="32" y1="15" x2="32" y2="49" stroke="#C4C9CF" strokeWidth="1.2" />
    </svg>
  );
}

const PHASE_CAPTIONS: Record<TelemetrySnapshot['phase'], string> = {
  landing: 'Engine Off',
  inserting: 'Mounting Start Switch',
  ignition: 'Cold Start Ignition',
  cockpit_sprint: 'Cockpit Launch',
  chase_sprint: 'Alpine Pass Pursuit',
  hairpin_drift: 'Cliffside Hairpin Drift',
  explore: 'Explore Mode',
};

const NAV_TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'engine', label: 'Engine' },
  { id: 'chassis', label: 'Chassis' },
  { id: 'interior', label: 'Interior' },
  { id: 'specs', label: 'Specs' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BmwExperienceEngine | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [ready, setReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [muted, setMuted] = useState(false);
  const [selectedPaint, setSelectedPaint] = useState<BmwPaintId>('bavarian_blue');

  // Mount the main 3D Driving Engine ONLY when on Overview tab (single clean WebGL context!)
  useEffect(() => {
    if (activeTab !== 'overview') return;
    const el = mountRef.current;
    if (!el) return;

    setReady(false);
    setContextLost(false);

    const engine = new BmwExperienceEngine(el, {
      onReady: () => setReady(true),
      onContextLost: () => setContextLost(true),
      onTelemetry: (snap) => setTelemetry(snap),
    });
    engine.setPaintFinish(selectedPaint);
    engine.setMuted(muted);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Sync smooth window scroll progress to 3D engine camera choreography in overview explore mode
  useEffect(() => {
    if (activeTab !== 'overview') return;
    const handleScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      engineRef.current?.setScrollProgress(progress);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeTab]);

  // Pro keyboard shortcuts on Overview tab (1-4 cameras, S slow-mo, R rev, L lights, M mute)
  useEffect(() => {
    if (activeTab !== 'overview') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === '1') handleSelectPreset('cockpit');
      else if (k === '2') handleSelectPreset('chase');
      else if (k === '3') handleSelectPreset('drift');
      else if (k === '4') handleSelectPreset('orbit');
      else if (k === 's') engineRef.current?.toggleSlowMo();
      else if (k === 'r') engineRef.current?.triggerRev();
      else if (k === 'l') engineRef.current?.toggleHeadlights();
      else if (k === 'm') handleToggleMute();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleSwitchTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleStart = () => {
    if (activeTab !== 'overview') {
      setActiveTab('overview');
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    engineRef.current?.startIgnitionSequence();
  };

  const handleSkipToExplore = () => {
    engineRef.current?.jumpToPreset('orbit');
  };

  const handleSelectPreset = (preset: CameraPreset) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    engineRef.current?.jumpToPreset(preset);
  };

  const handleSelectPaint = (id: BmwPaintId) => {
    setSelectedPaint(id);
    engineRef.current?.setPaintFinish(id);
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  };

  const handleReplay = () => {
    if (activeTab !== 'overview') {
      setActiveTab('overview');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    engineRef.current?.replay();
  };

  const showDrivingReadout =
    activeTab === 'overview' &&
    (telemetry.phase === 'ignition' ||
      telemetry.phase === 'cockpit_sprint' ||
      telemetry.phase === 'chase_sprint' ||
      telemetry.phase === 'hairpin_drift');

  const isExplore = activeTab === 'overview' && telemetry.phase === 'explore';

  return (
    <div className="relative min-h-screen bg-black text-white">
      {/* Strict 3-Zone Top Navigation Bar (BMW Logo Colors Only) */}
      <header className="fixed top-0 left-0 right-0 z-40 h-16 px-4 md:px-10 flex items-center justify-between gap-4 md:gap-8 bg-black/88 border-b border-white/10">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => handleSwitchTab('overview')}
          className="flex items-center gap-2.5 text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c69d4] rounded"
        >
          <BmwRoundelMark size={26} />
          <span className="font-display-bmw text-xl font-bold tracking-[0.12em]">
            BMW M4
          </span>
        </button>

        {/* Zone 2: Clean single-line text tab links */}
        <nav
          className="flex items-center gap-4 sm:gap-7 text-xs font-medium tracking-[0.06em] overflow-x-auto"
          aria-label="Primary sections"
        >
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchTab(tab.id)}
                className={`relative py-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'text-white' : 'text-[#9aa1aa] hover:text-white'
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#1c69d4]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary CTA button */}
        <button
          type="button"
          onClick={activeTab === 'overview' && telemetry.phase === 'landing' ? handleStart : handleReplay}
          className="hidden sm:inline-flex px-4 py-2 text-xs font-semibold tracking-[0.06em] bg-[#1c69d4] hover:bg-[#0066b1] text-white rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {activeTab === 'overview' && telemetry.phase === 'landing' ? 'Start Engine' : 'Replay Drive'}
        </button>
      </header>

      {/* ACTIVE TAB 1: OVERVIEW (Full HDR 3D Alpine Drive, Ignition, Chase & Slow-Mo Drift) */}
      {activeTab === 'overview' && (
        <>
          <div
            ref={mountRef}
            className="fixed inset-0 z-0 w-full h-full bg-black"
            aria-label="Interactive 3D BMW M4 Alpine Drive viewport"
          />

          {!ready && (
            <div className="fixed inset-0 z-30 bg-black flex flex-col items-center justify-center gap-4">
              <BmwRoundelMark size={44} />
              <p className="font-mono-bmw text-xs tracking-[0.22em] text-[#c4c9cf]">
                Preparing Alpine HDR Scene
              </p>
            </div>
          )}

          {contextLost && (
            <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-6 text-center gap-4">
              <BmwRoundelMark size={40} />
              <h2 className="font-display-bmw text-2xl font-semibold text-white">
                WebGL Context Interrupted
              </h2>
              <p className="text-sm text-[#c4c9cf] max-w-sm">
                Reload the page to restore the 3D BMW M4 alpine driving experience.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 text-xs font-medium bg-[#1c69d4] hover:bg-[#0066b1] text-white rounded-md cursor-pointer"
              >
                Reload Viewport
              </button>
            </div>
          )}

          <StartButtonOverlay
            phase={telemetry.phase}
            socketScreenX={telemetry.socketScreenX}
            socketScreenY={telemetry.socketScreenY}
            onStart={handleStart}
            onSkipToExplore={handleSkipToExplore}
          />

          {showDrivingReadout && (
            <div className="fixed top-20 right-5 md:right-10 z-20 pointer-events-none flex flex-col items-end gap-1.5">
              <div className="bg-black/82 border border-white/12 px-4 py-2.5 rounded-md">
                <div className="flex items-baseline gap-3">
                  <div className="text-right">
                    <div className="font-display-bmw text-4xl font-bold leading-none text-white tabular-nums">
                      {String(telemetry.speedKmh).padStart(3, '0')}
                    </div>
                    <div className="font-mono-bmw text-[10px] tracking-[0.16em] text-[#8a9199] mt-0.5">
                      KM/H
                    </div>
                  </div>
                  <div className="w-[1px] h-9 bg-white/15" aria-hidden="true" />
                  <div className="text-center min-w-[34px]">
                    <div className="font-display-bmw text-3xl font-bold leading-none text-[#4d90e8] tabular-nums">
                      {telemetry.gearLabel}
                    </div>
                    <div className="font-mono-bmw text-[10px] tracking-[0.14em] text-[#8a9199] mt-0.5">
                      GEAR
                    </div>
                  </div>
                </div>
                {/* Sleek BMW Logo RPM Shift-Light Strip (7,200 rpm redline) */}
                <div className="mt-2 flex items-center gap-1" aria-label="Engine RPM shift lights">
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const thresh = 2200 + idx * 500;
                    const lit = telemetry.rpm >= thresh;
                    const high = idx >= 7;
                    return (
                      <span
                        key={idx}
                        className={`h-1 w-3 rounded-[1px] transition-colors duration-75 ${
                          lit
                            ? high
                              ? 'bg-white'
                              : idx >= 4
                                ? 'bg-[#1c69d4]'
                                : 'bg-[#7aaef5]'
                            : 'bg-white/12'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="font-mono-bmw text-[11px] tracking-[0.12em] text-[#c4c9cf] bg-black/72 px-2.5 py-1 rounded">
                <span>{PHASE_CAPTIONS[telemetry.phase]}</span>
                {telemetry.isSlowMo && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#4d90e8]">0.22× Slow-Mo</span>
                  </>
                )}
                {telemetry.driftDeg >= 6 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-white">{telemetry.driftDeg}° Drift</span>
                  </>
                )}
              </div>
            </div>
          )}

          <ControlDock
            telemetry={telemetry}
            selectedPaint={selectedPaint}
            muted={muted}
            onSelectPreset={handleSelectPreset}
            onSelectPaint={handleSelectPaint}
            onToggleSlowMo={() => engineRef.current?.toggleSlowMo()}
            onToggleLights={() => engineRef.current?.toggleHeadlights()}
            onToggleMute={handleToggleMute}
            onRev={() => engineRef.current?.triggerRev()}
            onReplay={handleReplay}
          />

          {isExplore && (
            <HomepageSections
              onJumpToPreset={handleSelectPreset}
              onSwitchTab={handleSwitchTab}
            />
          )}
        </>
      )}

      {/* ACTIVE TAB 2: ENGINE (Scroll-Based 3D S58B30T0 Blueprint Disassembly) */}
      {activeTab === 'engine' && (
        <EngineBlueprintView onBackToDrive={() => handleSwitchTab('overview')} />
      )}

      {/* ACTIVE TAB 3: CHASSIS */}
      {activeTab === 'chassis' && <ChassisTab onSwitchTab={handleSwitchTab} />}

      {/* ACTIVE TAB 4: INTERIOR */}
      {activeTab === 'interior' && <InteriorTab onSwitchTab={handleSwitchTab} />}

      {/* ACTIVE TAB 5: FULL SPECS */}
      {activeTab === 'specs' && <SpecsTab onSwitchTab={handleSwitchTab} />}
    </div>
  );
}
