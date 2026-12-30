import { Square, Video } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock';
import { EngineBlueprintView } from './components/EngineBlueprintView';
import { HomepageSections } from './components/HomepageSections';
import { ChassisTab, InteriorTab, SpecsTab } from './components/InfoTabs';
import { StartButtonOverlay } from './components/StartButtonOverlay';
import { StartingSetupScreen } from './components/StartingSetupScreen';
import { TouchDrivePad } from './components/TouchDrivePad';
import { BmwExperienceEngine } from './three/engine';
import {
  CAMERA_PRESETS,
  DEFAULT_BUILD_CONFIG,
  type AccelMode,
  type AlpineTimeOfDay,
  type AppTab,
  type BmwPaintId,
  type CameraPreset,
  type CarBuildConfig,
  type TelemetrySnapshot,
} from './types';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  phase: 'setup',
  cameraPreset: 'orbit',
  driveMode: DEFAULT_BUILD_CONFIG.driveMode,
  accelMode: DEFAULT_BUILD_CONFIG.accelMode,
  timeOfDay: DEFAULT_BUILD_CONFIG.timeOfDay,
  exhaustOpen: DEFAULT_BUILD_CONFIG.exhaustOpen,
  manualDrive: false,
  variant: DEFAULT_BUILD_CONFIG.variant,
  plateText: DEFAULT_BUILD_CONFIG.plateText,
  speedKmh: 0,
  rpm: 850,
  gearLabel: 'P',
  driftDeg: 0,
  distanceKm: 0,
  overtakes: 0,
  gameScore: 0,
  timeScale: 1,
  isSlowMo: false,
  engineOn: false,
  headlightsOn: true,
  isRecordingVideo: false,
  recordingDurationSec: 0,
  isAutoRecordingRun: false,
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
  setup: 'M Studio Setup',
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

function formatRecElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BmwExperienceEngine | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [ready, setReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [buildConfig, setBuildConfig] = useState<CarBuildConfig>(DEFAULT_BUILD_CONFIG);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [muted, setMuted] = useState(false);

  const manualDriveRef = useRef(false);
  manualDriveRef.current = telemetry.manualDrive;

  // Mount the main 3D Driving Engine ONLY when on Overview tab (single clean WebGL context!)
  useEffect(() => {
    if (activeTab !== 'overview') return;
    const el = mountRef.current;
    if (!el) return;

    setReady(false);
    setContextLost(false);

    const engine = new BmwExperienceEngine(
      el,
      {
        onReady: () => setReady(true),
        onContextLost: () => setContextLost(true),
        onTelemetry: (snap) => setTelemetry(snap),
      },
      buildConfig
    );
    engine.setMuted(muted);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Sync smooth window scroll progress to 3D engine camera choreography in explore mode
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

  // Pro keyboard shortcuts (1-8 cameras, C cycle, V record video, P snapshot; protects text inputs & WASD manual driving)
  useEffect(() => {
    if (activeTab !== 'overview') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      const idxNum = Number(k);
      if (idxNum >= 1 && idxNum <= CAMERA_PRESETS.length) {
        handleSelectPreset(CAMERA_PRESETS[idxNum - 1].id);
        return;
      }
      if (k === 'c') {
        engineRef.current?.cycleCameraPreset();
        return;
      }
      if (k === 'v') {
        engineRef.current?.toggleVideoRecording(telemetry.phase === 'setup' || telemetry.phase === 'landing');
        return;
      }
      if (k === 'p') {
        engineRef.current?.captureSnapshot();
        return;
      }
      if (k === 'f') {
        engineRef.current?.toggleManualDrive();
        return;
      }
      // Disable S/D shortcuts during manual WASD driving because W/A/S/D steer & brake the car!
      if (manualDriveRef.current) return;

      if (k === 's') engineRef.current?.toggleSlowMo();
      else if (k === 'd') engineRef.current?.toggleDriveMode();
      else if (k === 'e') engineRef.current?.toggleExhaustValves();
      else if (k === 'r') engineRef.current?.triggerRev();
      else if (k === 'l') engineRef.current?.toggleHeadlights();
      else if (k === 'm') handleToggleMute();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, telemetry.phase]);

  const handleSwitchTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleChangeBuild = (next: CarBuildConfig) => {
    setBuildConfig(next);
    engineRef.current?.setBuildConfig(next);
  };

  const handleConfirmBuild = () => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    engineRef.current?.confirmSetupAndEnterCockpit();
  };

  const handleStartAutoVideoRun = () => {
    if (activeTab !== 'overview') {
      setActiveTab('overview');
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    engineRef.current?.toggleVideoRecording(true);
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
    const next = { ...buildConfig, paintId: id };
    setBuildConfig(next);
    engineRef.current?.setPaintFinish(id);
  };

  const handleSelectTimeOfDay = (timeOfDay: AlpineTimeOfDay) => {
    const next = { ...buildConfig, timeOfDay };
    setBuildConfig(next);
    engineRef.current?.setTimeOfDay(timeOfDay);
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  };

  const handleToggleAccelMode = () => {
    const next: AccelMode = telemetry.accelMode === 'auto' ? 'manual' : 'auto';
    setBuildConfig((prev) => ({ ...prev, accelMode: next }));
    engineRef.current?.setAccelMode(next);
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

  const activeCameraMeta =
    CAMERA_PRESETS.find((p) => p.id === telemetry.cameraPreset) ?? CAMERA_PRESETS[0];

  const showDrivingReadout =
    activeTab === 'overview' &&
    (telemetry.phase === 'ignition' ||
      telemetry.phase === 'cockpit_sprint' ||
      telemetry.phase === 'chase_sprint' ||
      telemetry.phase === 'hairpin_drift' ||
      telemetry.manualDrive);

  const isExplore = activeTab === 'overview' && telemetry.phase === 'explore' && !telemetry.manualDrive;

  const headerCtaLabel =
    activeTab !== 'overview'
      ? '3D Showcase'
      : telemetry.phase === 'setup'
        ? 'Enter Cockpit'
        : telemetry.phase === 'landing'
          ? 'Start Engine'
          : 'Replay Drive';

  const handleHeaderCta = () => {
    if (activeTab !== 'overview') {
      handleSwitchTab('overview');
    } else if (telemetry.phase === 'setup') {
      handleConfirmBuild();
    } else if (telemetry.phase === 'landing') {
      handleStart();
    } else {
      handleReplay();
    }
  };

  return (
    <div className="relative min-h-[100dvh] bg-black text-white">
      {/* Strict 3-Zone Responsive Top Navigation Bar (BMW Logo Colors Only) */}
      <header className="fixed top-0 left-0 right-0 z-40 h-14 sm:h-16 px-3 sm:px-6 md:px-10 flex items-center justify-between gap-3 md:gap-8 bg-black/88 border-b border-white/10">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => handleSwitchTab('overview')}
          className="flex items-center gap-2 sm:gap-2.5 text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c69d4] rounded"
        >
          <BmwRoundelMark size={24} />
          <span className="font-display-bmw text-lg sm:text-xl font-bold tracking-[0.12em]">
            BMW M4
          </span>
        </button>

        {/* Zone 2: Clean single-line scrollable text tab links */}
        <nav
          className="flex items-center gap-3.5 sm:gap-6 text-xs font-medium tracking-[0.06em] overflow-x-auto no-scrollbar"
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
                    className="absolute left-0 right-0 -bottom-[17px] sm:-bottom-[21px] h-[2px] bg-[#1c69d4]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Top Auto/Manual Acceleration Switch + Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          {activeTab === 'overview' && (
            <button
              type="button"
              onClick={handleToggleAccelMode}
              title="Switch acceleration between Auto Cruise and Manual Gas pedal"
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] font-mono-bmw font-semibold tracking-[0.06em] rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                telemetry.accelMode === 'auto'
                  ? 'bg-[#1c69d4]/22 border-[#4d90e8] text-white'
                  : 'bg-white/6 border-white/22 text-[#c4c9cf] hover:text-white hover:border-white/40'
              }`}
            >
              <span className="text-[#8a9199] hidden md:inline">ACCEL</span>
              <span className={telemetry.accelMode === 'auto' ? 'text-[#4d90e8]' : 'text-white'}>
                {telemetry.accelMode === 'auto' ? 'AUTO' : 'MANUAL'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleHeaderCta}
            className="hidden sm:inline-flex px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold tracking-[0.06em] bg-[#1c69d4] hover:bg-[#0066b1] text-white rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {headerCtaLabel}
          </button>
        </div>
      </header>

      {/* ACTIVE TAB 1: OVERVIEW (Full HDR 3D Alpine Studio, Multi-Cam Launch, Manual Drive & Video Export) */}
      {activeTab === 'overview' && (
        <>
          <div
            ref={mountRef}
            className="fixed inset-0 z-0 w-full h-[100dvh] bg-black"
            aria-label="Interactive 3D BMW M4 Alpine Drive viewport"
          />

          {!ready && (
            <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center gap-4">
              <BmwRoundelMark size={44} />
              <p className="font-mono-bmw text-xs tracking-[0.22em] text-[#c4c9cf]">
                Preparing Alpine HDR Studio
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

          {/* Starting Setup Studio Screen (Adaptive Left Rail on Desktop / Bottom Sheet on Mobile) */}
          {telemetry.phase === 'setup' && ready && (
            <StartingSetupScreen
              build={buildConfig}
              onChangeBuild={handleChangeBuild}
              onConfirmBuild={handleConfirmBuild}
              onStartAutoVideoRun={handleStartAutoVideoRun}
            />
          )}

          <StartButtonOverlay
            phase={telemetry.phase}
            plateText={telemetry.plateText}
            socketScreenX={telemetry.socketScreenX}
            socketScreenY={telemetry.socketScreenY}
            onStart={handleStart}
            onStartAutoVideoRun={handleStartAutoVideoRun}
            onBackToSetup={() => engineRef.current?.openSetupScreen()}
            onSkipToExplore={handleSkipToExplore}
          />

          {/* Active Video Capture Banner (appears ONLY when recording is running — zero pulsing dots) */}
          {telemetry.isRecordingVideo && (
            <div className="fixed top-16 sm:top-20 left-3 sm:left-6 z-30 flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#080a0d]/90 border border-[#4d90e8] shadow-lg">
              <Video className="w-3.5 h-3.5 text-[#4d90e8]" />
              <span className="font-mono-bmw text-[11px] font-semibold tracking-wider text-white">
                REC {formatRecElapsed(telemetry.recordingDurationSec)}
              </span>
              <button
                type="button"
                onClick={() => engineRef.current?.stopVideoRecording()}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#1c69d4] hover:bg-[#0066b1] text-[10px] font-semibold text-white cursor-pointer"
              >
                <Square className="w-2.5 h-2.5 fill-white" />
                <span>Stop & Save</span>
              </button>
            </div>
          )}

          {/* Responsive Motorsport Telemetry Readout */}
          {showDrivingReadout && (
            <div className="fixed top-16 sm:top-20 right-3 sm:right-6 md:right-10 z-20 pointer-events-none flex flex-col items-end gap-1.5 scale-90 sm:scale-100 origin-top-right">
              <div className="bg-[#080a0d]/84 border border-white/14 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-md">
                <div className="flex items-baseline gap-3">
                  <div className="text-right">
                    <div className="font-display-bmw text-3xl sm:text-4xl font-bold leading-none text-white tabular-nums">
                      {String(telemetry.speedKmh).padStart(3, '0')}
                    </div>
                    <div className="font-mono-bmw text-[9px] sm:text-[10px] tracking-[0.16em] text-[#8a9199] mt-0.5">
                      KM/H
                    </div>
                  </div>
                  <div className="w-[1px] h-8 sm:h-9 bg-white/15" aria-hidden="true" />
                  <div className="text-center min-w-[32px]">
                    <div className="font-display-bmw text-2xl sm:text-3xl font-bold leading-none text-[#4d90e8] tabular-nums">
                      {telemetry.gearLabel}
                    </div>
                    <div className="font-mono-bmw text-[9px] sm:text-[10px] tracking-[0.14em] text-[#8a9199] mt-0.5">
                      GEAR
                    </div>
                  </div>
                </div>
                {/* 10-segment BMW Logo RPM Shift-Light Bar */}
                <div className="mt-2 flex items-center gap-1" aria-label="Engine RPM shift lights">
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const thresh = 2200 + idx * 500;
                    const lit = telemetry.rpm >= thresh;
                    const high = idx >= 7;
                    return (
                      <span
                        key={idx}
                        className={`h-1 w-2.5 sm:w-3 rounded-[1px] transition-colors duration-75 ${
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

              <div className="font-mono-bmw text-[10px] sm:text-[11px] tracking-[0.1em] text-[#c4c9cf] bg-[#080a0d]/82 border border-white/10 px-2.5 py-1 rounded">
                <span>
                  {telemetry.manualDrive ? 'Endless Drive' : PHASE_CAPTIONS[telemetry.phase]}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="text-[#4d90e8]">{activeCameraMeta.label}</span>
                {telemetry.manualDrive && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-white tabular-nums">
                      {telemetry.distanceKm.toFixed(1)} km
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#7aaef5] tabular-nums">
                      {telemetry.overtakes} Pass
                    </span>
                  </>
                )}
                {telemetry.isSlowMo && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-white">0.22× Slow-Mo</span>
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

          {/* Mobile Touch Pedals & Desktop Keyboard Hints when Endless Drive is Active */}
          <TouchDrivePad
            visible={telemetry.manualDrive}
            accelMode={telemetry.accelMode}
            onVirtualKey={(k, pressed) => engineRef.current?.setVirtualKey(k, pressed)}
          />

          <ControlDock
            telemetry={telemetry}
            selectedPaint={buildConfig.paintId}
            muted={muted}
            onSelectPreset={handleSelectPreset}
            onCycleCamera={() => engineRef.current?.cycleCameraPreset()}
            onSelectPaint={handleSelectPaint}
            onSelectTimeOfDay={handleSelectTimeOfDay}
            onToggleSlowMo={() => engineRef.current?.toggleSlowMo()}
            onToggleDriveMode={() => engineRef.current?.toggleDriveMode()}
            onToggleExhaustValves={() => engineRef.current?.toggleExhaustValves()}
            onToggleManualDrive={() => engineRef.current?.toggleManualDrive()}
            onToggleLights={() => engineRef.current?.toggleHeadlights()}
            onToggleMute={handleToggleMute}
            onRev={() => engineRef.current?.triggerRev()}
            onSnapshot={() => engineRef.current?.captureSnapshot()}
            onToggleVideoRecord={() =>
              engineRef.current?.toggleVideoRecording(
                telemetry.phase === 'landing' || telemetry.phase === 'setup'
              )
            }
            onOpenSetup={() => engineRef.current?.openSetupScreen()}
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
