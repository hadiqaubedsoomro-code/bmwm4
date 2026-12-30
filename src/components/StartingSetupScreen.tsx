import { ChevronDown, ChevronUp, SlidersHorizontal, Video } from 'lucide-react';
import { useState } from 'react';
import {
  ALPINE_TIMES,
  BMW_PAINTS,
  CALIPER_FINISHES,
  M4_VARIANTS,
  WHEEL_FINISHES,
  type CarBuildConfig,
} from '../types';

interface StartingSetupScreenProps {
  build: CarBuildConfig;
  onChangeBuild: (next: CarBuildConfig) => void;
  onConfirmBuild: () => void;
  onStartAutoVideoRun: () => void;
}

/**
 * Translucent M Studio Configurator Rail (Desktop left rail) & Collapsible Bottom Drawer (Mobile/Tablet).
 * Keeps 72%+ of desktop viewport and upper 55%+ of mobile screens open to inspect the 3D M4 G82 LCI live.
 * Strictly honors the BMW Logo color palette (#000000, #FFFFFF, #1C69D4, #0066B1, #C4C9CF).
 */
export function StartingSetupScreen({
  build,
  onChangeBuild,
  onConfirmBuild,
  onStartAutoVideoRun,
}: StartingSetupScreenProps) {
  const [mobileMinimized, setMobileMinimized] = useState(false);

  const selectedPaint = BMW_PAINTS.find((p) => p.id === build.paintId) ?? BMW_PAINTS[0];
  const selectedVariant = M4_VARIANTS.find((v) => v.id === build.variant) ?? M4_VARIANTS[0];

  const update = (patch: Partial<CarBuildConfig>) => {
    onChangeBuild({ ...build, ...patch });
  };

  return (
    <aside
      aria-label="BMW M4 Starting Setup Studio"
      className={`fixed z-30 left-3 right-3 bottom-3 lg:right-auto lg:top-20 lg:bottom-4 lg:left-4 lg:w-[356px] flex flex-col bg-[#080a0d]/88 border border-white/14 rounded-xl shadow-[0_24px_72px_rgba(0,0,0,0.88)] overflow-hidden transition-all duration-300 ${
        mobileMinimized ? 'max-h-[54px] lg:max-h-none' : 'max-h-[48dvh] lg:max-h-none'
      }`}
    >
      {/* Top 2px Bavarian precision accent bar */}
      <div
        className="h-[2px] w-full shrink-0 bg-gradient-to-r from-[#1c69d4] via-white/80 to-[#0066b1]"
        aria-hidden="true"
      />

      {/* Studio Header Bar (Includes mobile collapse/expand button) */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#4d90e8] shrink-0" />
            <span className="font-mono-bmw text-[10px] tracking-[0.2em] text-[#4d90e8] uppercase">
              M Studio Configurator
            </span>
          </div>
          <h2 className="font-display-bmw text-xl lg:text-2xl font-bold tracking-wide text-white leading-tight mt-0.5 truncate">
            {selectedVariant.label} · {selectedVariant.powerHp} HP
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setMobileMinimized((v) => !v)}
          className="lg:hidden flex items-center gap-1 px-2.5 py-1 rounded border border-white/15 bg-black/50 text-[11px] font-medium text-[#c4c9cf] hover:text-white shrink-0 cursor-pointer"
          aria-label={mobileMinimized ? 'Expand build options' : 'Minimize build options'}
        >
          <span>{mobileMinimized ? 'Customize' : 'View Car'}</span>
          {mobileMinimized ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Scrollable Configuration Sections */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {/* 1. Variant Aero & Powertrain */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-mono-bmw text-[10px] tracking-[0.16em] text-[#8a9199] uppercase">
              Specification
            </span>
            <span className="text-[11px] text-[#c4c9cf] truncate ml-2">{selectedVariant.aeroNote}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {M4_VARIANTS.map((v) => {
              const active = build.variant === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => update({ variant: v.id })}
                  className={`px-2 py-2 rounded-md border text-center transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1c69d4]/22 border-[#4d90e8] text-white'
                      : 'bg-black/45 border-white/10 text-[#c4c9cf] hover:border-white/30 hover:text-white'
                  }`}
                >
                  <div className="text-xs font-semibold leading-none">
                    {v.id === 'competition' ? 'Competition' : v.id === 'cs' ? 'M4 CS' : 'GT Aero'}
                  </div>
                  <div className="font-mono-bmw text-[10px] text-[#8a9199] mt-1">{v.powerHp} HP</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Live Custom License Plate Name */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="custom-plate-input"
              className="font-mono-bmw text-[10px] tracking-[0.16em] text-[#8a9199] uppercase"
            >
              Rear Number Plate Name
            </label>
            <span className="font-mono-bmw text-[10px] text-[#4d90e8]">Live 3D Sync</span>
          </div>
          <div className="flex items-center gap-2">
            {/* Live miniature DIN plate badge */}
            <div className="flex items-center h-9 rounded border border-white/25 overflow-hidden bg-[#edf2f7] shrink-0">
              <div className="w-4 h-full bg-[#1c69d4] flex items-end justify-center pb-1 text-[9px] font-bold text-white">
                D
              </div>
              <div className="px-2 font-display-bmw text-sm font-bold tracking-wider text-[#0a0d12] min-w-[78px] text-center">
                {(build.plateText || 'M · M4 G82').toUpperCase()}
              </div>
            </div>

            <input
              id="custom-plate-input"
              type="text"
              maxLength={11}
              value={build.plateText}
              onChange={(e) => update({ plateText: e.target.value.toUpperCase() })}
              placeholder="TYPE PLATE..."
              className="w-full h-9 px-2.5 rounded bg-black/70 border border-white/15 focus:border-[#1c69d4] focus:outline-none font-mono-bmw text-xs uppercase tracking-[0.14em] text-white placeholder:text-[#7c848e]"
            />
          </div>
        </div>

        {/* 3. Exterior Paint Finish */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono-bmw text-[10px] tracking-[0.16em] text-[#8a9199] uppercase">
              BMW Individual Paint
            </span>
            <span className="text-xs font-medium text-white">
              {selectedPaint.name} · <span className="text-[#8a9199]">{selectedPaint.finishType}</span>
            </span>
          </div>
          <div className="grid grid-cols-8 gap-2">
            {BMW_PAINTS.map((p) => {
              const active = build.paintId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => update({ paintId: p.id })}
                  title={`${p.name} (${p.finishType})`}
                  aria-label={`Select ${p.name}`}
                  className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer mx-auto ${
                    active
                      ? 'scale-110 ring-2 ring-[#1c69d4] ring-offset-2 ring-offset-[#080a0d]'
                      : 'opacity-85 hover:opacity-100 hover:scale-105'
                  }`}
                  style={{ backgroundColor: p.hex, borderColor: p.swatchBorder }}
                />
              );
            })}
          </div>
        </div>

        {/* 4. Wheels & Calipers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
          <div>
            <span className="block font-mono-bmw text-[10px] tracking-[0.16em] text-[#8a9199] uppercase mb-1.5">
              Forged 826M Wheels
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {WHEEL_FINISHES.map((w) => {
                const active = build.wheelFinish === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => update({ wheelFinish: w.id })}
                    className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1c69d4]/22 border-[#4d90e8] text-white'
                        : 'bg-black/45 border-white/10 text-[#c4c9cf] hover:border-white/30'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/35 shrink-0"
                      style={{ backgroundColor: w.hex }}
                    />
                    <span className="truncate">{w.label.replace(' 826M', '')}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block font-mono-bmw text-[10px] tracking-[0.16em] text-[#8a9199] uppercase mb-1.5">
              M Compound Calipers
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {CALIPER_FINISHES.map((c) => {
                const active = build.caliperFinish === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => update({ caliperFinish: c.id })}
                    className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1c69d4]/22 border-[#4d90e8] text-white'
                        : 'bg-black/45 border-white/10 text-[#c4c9cf] hover:border-white/30'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/35 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span className="truncate">
                      {c.id === 'bavarian_blue' ? 'Blue' : c.id === 'stealth_black' ? 'Black' : 'Silver'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 5. Alpine Time of Day & Driving Setup */}
        <div className="space-y-2.5">
          <div>
            <span className="block font-mono-bmw text-[10px] tracking-[0.16em] text-[#8a9199] uppercase mb-1.5">
              Alpine Lighting
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {ALPINE_TIMES.map((t) => {
                const active = build.timeOfDay === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => update({ timeOfDay: t.id })}
                    className={`py-1.5 px-2 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1c69d4] border-[#4d90e8] text-white'
                        : 'bg-black/45 border-white/10 text-[#c4c9cf] hover:border-white/30'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                update({ driveMode: build.driveMode === '2wd_drift' ? '4wd_sport' : '2wd_drift' })
              }
              className={`py-1.5 px-2.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                build.driveMode === '2wd_drift'
                  ? 'bg-white/10 border-[#4d90e8]/70 text-white'
                  : 'bg-black/45 border-white/10 text-[#c4c9cf] hover:text-white'
              }`}
            >
              M xDrive: {build.driveMode === '4wd_sport' ? '4WD Sport' : '2WD Drift'}
            </button>
            <button
              type="button"
              onClick={() => update({ exhaustOpen: !build.exhaustOpen })}
              className={`py-1.5 px-2.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                build.exhaustOpen
                  ? 'bg-white/10 border-[#4d90e8]/70 text-white'
                  : 'bg-black/45 border-white/10 text-[#c4c9cf] hover:text-white'
              }`}
            >
              M Sound: {build.exhaustOpen ? 'Open Valve' : 'Comfort'}
            </button>
          </div>
        </div>
      </div>

      {/* Sticky Studio CTA Footer */}
      <div className="p-3.5 border-t border-white/10 bg-black/75 space-y-2 shrink-0">
        <button
          type="button"
          onClick={onConfirmBuild}
          className="w-full py-2.5 px-4 rounded-md bg-[#1c69d4] hover:bg-[#0066b1] text-white text-xs sm:text-sm font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
        >
          Confirm Build & Enter Cockpit
        </button>
        <button
          type="button"
          onClick={onStartAutoVideoRun}
          className="w-full py-2 px-3 rounded-md border border-white/18 hover:border-[#4d90e8] bg-white/[0.04] hover:bg-white/[0.08] text-[#e6eaef] hover:text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Video className="w-3.5 h-3.5 text-[#4d90e8]" />
          <span>Record & Download Launch-to-Drift Video</span>
        </button>
      </div>
    </aside>
  );
}
