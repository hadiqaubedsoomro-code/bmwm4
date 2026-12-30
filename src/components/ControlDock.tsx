import { ChevronDown, ChevronUp, Gauge, Lightbulb, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { BMW_PAINTS, type BmwPaintId, type CameraPreset, type TelemetrySnapshot } from '../types';

interface ControlDockProps {
  telemetry: TelemetrySnapshot;
  selectedPaint: BmwPaintId;
  muted: boolean;
  onSelectPreset: (preset: CameraPreset) => void;
  onSelectPaint: (id: BmwPaintId) => void;
  onToggleSlowMo: () => void;
  onToggleLights: () => void;
  onToggleMute: () => void;
  onRev: () => void;
  onReplay: () => void;
}

const CAMERA_TABS: Array<{ id: CameraPreset; label: string; key: string }> = [
  { id: 'cockpit', label: 'Cockpit', key: '1' },
  { id: 'chase', label: 'Chase', key: '2' },
  { id: 'drift', label: 'Drift', key: '3' },
  { id: 'orbit', label: '360° Orbit', key: '4' },
];

/**
 * Single unified collapsible bottom control dock strictly adhering to BMW Logo colors
 * (Black, White, Bavarian Blue, Chrome Silver). Includes live paint swatches so no
 * duplicate configurator box is needed elsewhere.
 */
export function ControlDock({
  telemetry,
  selectedPaint,
  muted,
  onSelectPreset,
  onSelectPaint,
  onToggleSlowMo,
  onToggleLights,
  onToggleMute,
  onRev,
  onReplay,
}: ControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (telemetry.phase === 'landing' || telemetry.phase === 'inserting') {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center max-w-[96vw] transition-transform duration-300 ease-out"
      style={{
        transform: collapsed
          ? 'translate(-50%, calc(100% - 34px))'
          : 'translate(-50%, 0)',
      }}
    >
      {/* Collapse / Expand tab attached to top edge of dock */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-label={collapsed ? 'Show controls' : 'Hide controls'}
        className="flex items-center gap-1.5 px-3.5 py-1 bg-[#080a0d]/95 border border-b-0 border-white/15 rounded-t-md text-[11px] font-medium text-[#c4c9cf] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {/* Main horizontal dock bar */}
      <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-[#080a0d]/94 border border-white/15 rounded-lg shadow-[0_18px_48px_rgba(0,0,0,0.85)] overflow-x-auto max-w-full">
        {/* Camera viewpoint segmented tabs */}
        <div className="flex items-center gap-0.5 bg-black/70 p-0.5 rounded-md border border-white/10 shrink-0">
          {CAMERA_TABS.map((tab) => {
            const active = telemetry.cameraPreset === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectPreset(tab.id)}
                title={`${tab.label} (${tab.key})`}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1c69d4] text-white'
                    : 'text-[#c4c9cf] hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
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
                title={p.name}
                aria-label={`Paint: ${p.name}`}
                className={`w-5 h-5 rounded-full transition-transform cursor-pointer border-2 ${
                  active ? 'scale-110 ring-2 ring-[#1c69d4] ring-offset-1 ring-offset-black' : 'hover:scale-105 opacity-85 hover:opacity-100'
                }`}
                style={{ backgroundColor: p.hex, borderColor: p.swatchBorder }}
              />
            );
          })}
        </div>

        <div className="h-5 w-[1px] bg-white/15 shrink-0" aria-hidden="true" />

        {/* Slow Motion toggle */}
        <button
          type="button"
          onClick={onToggleSlowMo}
          title="Slow motion (S)"
          className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            telemetry.isSlowMo
              ? 'bg-[#1c69d4] border-[#4d90e8] text-white'
              : 'bg-transparent border-white/15 text-[#c4c9cf] hover:text-white hover:border-white/35'
          }`}
        >
          Slow-Mo
        </button>

        {/* Rev Engine button */}
        <button
          type="button"
          onClick={onRev}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md border border-white/15 text-[#c4c9cf] hover:text-white hover:border-[#1c69d4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Rev S58 inline-6 engine (R)"
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>Rev</span>
        </button>

        {/* Headlights toggle */}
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

        {/* Audio mute toggle */}
        <button
          type="button"
          onClick={onToggleMute}
          className="p-1.5 rounded-md border border-white/15 text-[#c4c9cf] hover:text-white hover:border-white/35 transition-colors cursor-pointer shrink-0"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute sound (M)' : 'Mute sound (M)'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* Replay cinematic sequence */}
        <button
          type="button"
          onClick={onReplay}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md border border-white/15 text-white hover:bg-[#1c69d4] hover:border-[#1c69d4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Replay full ignition & traffic drift"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Replay</span>
        </button>
      </div>
    </div>
  );
}
