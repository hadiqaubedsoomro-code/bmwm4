import {
  Camera,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Gauge,
  Lightbulb,
  Moon,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Sun,
  Sunrise,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import {
  ALPINE_TIMES,
  BMW_PAINTS,
  CAMERA_PRESETS,
  type AlpineTimeOfDay,
  type BmwPaintId,
  type CameraPreset,
  type TelemetrySnapshot,
} from '../types';

interface ControlDockProps {
  telemetry: TelemetrySnapshot;
  selectedPaint: BmwPaintId;
  muted: boolean;
  onSelectPreset: (preset: CameraPreset) => void;
  onCycleCamera: () => void;
  onSelectPaint: (id: BmwPaintId) => void;
  onSelectTimeOfDay: (time: AlpineTimeOfDay) => void;
  onToggleSlowMo: () => void;
  onToggleDriveMode: () => void;
  onToggleExhaustValves: () => void;
  onToggleManualDrive: () => void;
  onToggleLights: () => void;
  onToggleMute: () => void;
  onRev: () => void;
  onSnapshot: () => void;
  onToggleVideoRecord: () => void;
  onOpenSetup: () => void;
  onReplay: () => void;
}

function formatRecTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

/**
 * Unified collapsible translucent bottom motorsport dock strictly honoring BMW Logo colors.
 * Houses all 8 cinema cameras, paint finishes, lighting, valves, Free Drive, snapshot, and video export.
 */
export function ControlDock({
  telemetry,
  selectedPaint,
  muted,
  onSelectPreset,
  onCycleCamera,
  onSelectPaint,
  onSelectTimeOfDay,
  onToggleSlowMo,
  onToggleDriveMode,
  onToggleExhaustValves,
  onToggleManualDrive,
  onToggleLights,
  onToggleMute,
  onRev,
  onSnapshot,
  onToggleVideoRecord,
  onOpenSetup,
  onReplay,
}: ControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (
    telemetry.phase === 'setup' ||
    telemetry.phase === 'landing' ||
    telemetry.phase === 'inserting'
  ) {
    return null;
  }

  const nextTimeOfDay = (): AlpineTimeOfDay => {
    const idx = ALPINE_TIMES.findIndex((t) => t.id === telemetry.timeOfDay);
    return ALPINE_TIMES[(idx + 1) % ALPINE_TIMES.length].id;
  };

  return (
    <div
      className="fixed bottom-3 sm:bottom-4 left-1/2 z-30 flex flex-col items-center max-w-[calc(100vw-16px)] transition-transform duration-300 ease-out"
      style={{
        transform: collapsed
          ? 'translate(-50%, calc(100% - 32px))'
          : 'translate(-50%, 0)',
      }}
    >
      {/* Collapse / Expand tab attached cleanly to top edge */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-label={collapsed ? 'Show controls' : 'Hide controls'}
        className="flex items-center gap-1.5 px-3.5 py-1 bg-[#080a0d]/92 border border-b-0 border-white/15 rounded-t-md text-[11px] font-medium text-[#c4c9cf] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {/* Main single-row scrollable translucent dock */}
      <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-[#080a0d]/90 border border-white/15 rounded-lg shadow-[0_18px_48px_rgba(0,0,0,0.85)] overflow-x-auto no-scrollbar max-w-full">
        {/* Camera viewpoint selector (All 8 Motorsport & Cinema Cameras + Cycle) */}
        <div className="flex items-center gap-0.5 bg-black/75 p-0.5 rounded-md border border-white/12 shrink-0">
          {CAMERA_PRESETS.map((tab) => {
            const active = telemetry.cameraPreset === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectPreset(tab.id)}
                title={`${tab.label} (Key ${tab.key})`}
                className={`px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1c69d4] text-white'
                    : 'text-[#c4c9cf] hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.shortLabel}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onCycleCamera}
            title="Cycle camera angle (C)"
            aria-label="Cycle camera angle"
            className="p-1.5 text-[#c4c9cf] hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="h-5 w-[1px] bg-white/15 shrink-0" aria-hidden="true" />

        {/* Live BMW Logo Palette Paint Swatches */}
        <div className="flex items-center gap-1.5 px-1 shrink-0" role="group" aria-label="Exterior paint finish">
          {BMW_PAINTS.map((p) => {
            const active = selectedPaint === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPaint(p.id)}
                title={`${p.name} (${p.finishType})`}
                aria-label={`Paint: ${p.name}`}
                className={`w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full transition-transform cursor-pointer border-2 shrink-0 ${
                  active ? 'scale-110 ring-2 ring-[#1c69d4] ring-offset-1 ring-offset-black' : 'hover:scale-105 opacity-85 hover:opacity-100'
                }`}
                style={{ backgroundColor: p.hex, borderColor: p.swatchBorder }}
              />
            );
          })}
        </div>

        <div className="h-5 w-[1px] bg-white/15 shrink-0" aria-hidden="true" />

        {/* Time of day cycle button */}
        <button
          type="button"
          onClick={() => onSelectTimeOfDay(nextTimeOfDay())}
          title="Switch alpine lighting (Midday / Golden Hour / Night)"
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border border-white/15 text-[#c4c9cf] hover:text-white hover:border-[#4d90e8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {telemetry.timeOfDay === 'night' ? (
            <Moon className="w-3.5 h-3.5 text-[#4d90e8]" />
          ) : telemetry.timeOfDay === 'golden_hour' ? (
            <Sunrise className="w-3.5 h-3.5 text-[#e6eaef]" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-white" />
          )}
          <span className="hidden sm:inline">
            {telemetry.timeOfDay === 'night' ? 'Night' : telemetry.timeOfDay === 'golden_hour' ? 'Golden' : 'Midday'}
          </span>
        </button>

        {/* M xDrive Mode */}
        <button
          type="button"
          onClick={onToggleDriveMode}
          title="Toggle M xDrive mode (D)"
          className={`px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            telemetry.driveMode === '4wd_sport'
              ? 'bg-[#1c69d4] border-[#4d90e8] text-white'
              : 'bg-transparent border-white/15 text-[#c4c9cf] hover:text-white hover:border-white/35'
          }`}
        >
          {telemetry.driveMode === '4wd_sport' ? '4WD Sport' : '2WD Drift'}
        </button>

        {/* M Sound Exhaust Valves */}
        <button
          type="button"
          onClick={onToggleExhaustValves}
          title="Toggle M Sound exhaust valves (E)"
          className={`px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            telemetry.exhaustOpen
              ? 'bg-white/10 border-[#4d90e8]/70 text-white'
              : 'bg-transparent border-white/15 text-[#8a9199] hover:text-white'
          }`}
        >
          {telemetry.exhaustOpen ? 'M Sound' : 'Comfort'}
        </button>

        {/* Slow Motion */}
        <button
          type="button"
          onClick={onToggleSlowMo}
          title="Slow motion (S)"
          className={`px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            telemetry.isSlowMo
              ? 'bg-[#1c69d4] border-[#4d90e8] text-white'
              : 'bg-transparent border-white/15 text-[#c4c9cf] hover:text-white hover:border-white/35'
          }`}
        >
          Slow-Mo
        </button>

        {/* Manual Free Drive (WASD / Touch) */}
        <button
          type="button"
          onClick={onToggleManualDrive}
          title="Drive manually with WASD or Touch Pedals (F)"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            telemetry.manualDrive
              ? 'bg-[#1c69d4] border-[#4d90e8] text-white'
              : 'bg-transparent border-white/15 text-[#c4c9cf] hover:text-white hover:border-white/35'
          }`}
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          <span>Drive</span>
        </button>

        {/* Rev S58 */}
        <button
          type="button"
          onClick={onRev}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border border-white/15 text-[#c4c9cf] hover:text-white hover:border-[#1c69d4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Rev S58 inline-6 engine (R)"
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>Rev</span>
        </button>

        {/* Video Record & Download Button */}
        <button
          type="button"
          onClick={onToggleVideoRecord}
          title={telemetry.isRecordingVideo ? 'Stop & Download Video (V)' : 'Record & Download Video (V)'}
          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            telemetry.isRecordingVideo
              ? 'bg-[#1c69d4] border-white text-white'
              : 'bg-white/[0.06] border-[#4d90e8]/55 text-white hover:bg-[#1c69d4]'
          }`}
        >
          {telemetry.isRecordingVideo ? (
            <>
              <Square className="w-3 h-3 fill-white" />
              <span className="font-mono-bmw">Save {formatRecTime(telemetry.recordingDurationSec)}</span>
            </>
          ) : (
            <>
              <Video className="w-3.5 h-3.5" />
              <span>Record Video</span>
            </>
          )}
        </button>

        {/* 4K Snapshot */}
        <button
          type="button"
          onClick={onSnapshot}
          className="p-1.5 rounded-md border border-white/15 text-[#c4c9cf] hover:text-white hover:border-[#4d90e8] transition-colors cursor-pointer shrink-0"
          aria-label="Download PNG Snapshot"
          title="Download PNG Snapshot (P)"
        >
          <Camera className="w-4 h-4" />
        </button>

        {/* Headlights */}
        <button
          type="button"
          onClick={onToggleLights}
          className={`p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
            telemetry.headlightsOn
              ? 'bg-white/12 border-[#4d90e8]/60 text-white'
              : 'bg-transparent border-white/15 text-[#7c848e] hover:text-white'
          }`}
          aria-label="Toggle Laser LED headlights"
          title="Toggle headlights (L)"
        >
          <Lightbulb className="w-4 h-4" />
        </button>

        {/* Audio Mute */}
        <button
          type="button"
          onClick={onToggleMute}
          className="p-1.5 rounded-md border border-white/15 text-[#c4c9cf] hover:text-white hover:border-white/35 transition-colors cursor-pointer shrink-0"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute sound (M)' : 'Mute sound (M)'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* Return to M Studio Setup */}
        <button
          type="button"
          onClick={onOpenSetup}
          className="p-1.5 rounded-md border border-white/15 text-[#c4c9cf] hover:text-white hover:border-[#4d90e8] transition-colors cursor-pointer shrink-0"
          aria-label="Open Studio Setup"
          title="Open Starting Setup Studio"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        {/* Replay cinematic sequence */}
        <button
          type="button"
          onClick={onReplay}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border border-white/15 text-white hover:bg-[#1c69d4] hover:border-[#1c69d4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Replay full ignition & traffic drift"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Replay</span>
        </button>
      </div>
    </div>
  );
}
