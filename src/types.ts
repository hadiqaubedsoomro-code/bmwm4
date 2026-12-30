export type AppTab = 'overview' | 'engine' | 'chassis' | 'interior' | 'specs';

export type ExperiencePhase =
  | 'setup'
  | 'landing'
  | 'inserting'
  | 'ignition'
  | 'cockpit_sprint'
  | 'chase_sprint'
  | 'hairpin_drift'
  | 'explore';

export type CameraPreset =
  | 'cockpit'
  | 'chase'
  | 'hood'
  | 'wheel'
  | 'bumper'
  | 'drift'
  | 'helicopter'
  | 'orbit';

export const CAMERA_PRESETS: Array<{
  id: CameraPreset;
  label: string;
  shortLabel: string;
  key: string;
}> = [
  { id: 'cockpit', label: 'Cockpit POV', shortLabel: 'Cockpit', key: '1' },
  { id: 'chase', label: 'Low Chase', shortLabel: 'Chase', key: '2' },
  { id: 'hood', label: 'Hood Slam', shortLabel: 'Hood', key: '3' },
  { id: 'wheel', label: '826M Wheel', shortLabel: 'Wheel', key: '4' },
  { id: 'bumper', label: 'Quad Exhaust', shortLabel: 'Exhaust', key: '5' },
  { id: 'drift', label: 'FPV Drone', shortLabel: 'Drone', key: '6' },
  { id: 'helicopter', label: 'Alpine Heli', shortLabel: 'Heli', key: '7' },
  { id: 'orbit', label: '360° Orbit', shortLabel: 'Orbit', key: '8' },
];

export type DriveMode = '4wd_sport' | '2wd_drift';

export type AccelMode = 'auto' | 'manual';

export type M4VariantId = 'competition' | 'cs' | 'gt_aero';

export type WheelFinishId = 'bicolor' | 'jet_black' | 'frozen_silver';

export type CaliperFinishId = 'bavarian_blue' | 'stealth_black' | 'chrome_silver';

export type AlpineTimeOfDay = 'midday' | 'golden_hour' | 'night';

export type BmwPaintId =
  | 'bavarian_blue'
  | 'frozen_blue'
  | 'jet_black'
  | 'frozen_black'
  | 'alpine_white'
  | 'frozen_white'
  | 'silverstone_silver'
  | 'chrome_silver';

export interface BmwPaintFinish {
  id: BmwPaintId;
  name: string;
  finishType: 'Metallic' | 'Gloss' | 'Frozen Matte';
  hex: string;
  swatchBorder: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

export interface CarBuildConfig {
  variant: M4VariantId;
  paintId: BmwPaintId;
  wheelFinish: WheelFinishId;
  caliperFinish: CaliperFinishId;
  plateText: string;
  timeOfDay: AlpineTimeOfDay;
  driveMode: DriveMode;
  accelMode: AccelMode;
  exhaustOpen: boolean;
}

export const M4_VARIANTS: Array<{
  id: M4VariantId;
  label: string;
  powerHp: number;
  aeroNote: string;
}> = [
  { id: 'competition', label: 'M4 Competition', powerHp: 523, aeroNote: 'Carbon ducktail & M Sport splitter' },
  { id: 'cs', label: 'M4 CS', powerHp: 543, aeroNote: 'Carbon front canards & blue/white LCI DRLs' },
  { id: 'gt_aero', label: 'M4 GT Aero', powerHp: 543, aeroNote: 'Swan-neck carbon GT wing & dive planes' },
];

export const WHEEL_FINISHES: Array<{ id: WheelFinishId; label: string; hex: string }> = [
  { id: 'bicolor', label: 'Bicolor 826M', hex: '#b6bec8' },
  { id: 'jet_black', label: 'Jet Black', hex: '#14171c' },
  { id: 'frozen_silver', label: 'Forged Silver', hex: '#e2e6ec' },
];

export const CALIPER_FINISHES: Array<{ id: CaliperFinishId; label: string; hex: string }> = [
  { id: 'bavarian_blue', label: 'Bavarian Blue', hex: '#1c69d4' },
  { id: 'stealth_black', label: 'M Compound Black', hex: '#181c24' },
  { id: 'chrome_silver', label: 'Anodized Silver', hex: '#cfd6de' },
];

export const ALPINE_TIMES: Array<{ id: AlpineTimeOfDay; label: string }> = [
  { id: 'midday', label: 'Midday' },
  { id: 'golden_hour', label: 'Golden Hour' },
  { id: 'night', label: 'Night' },
];

/** Realistic automotive clearcoat & frozen matte finishes strictly within BMW Logo palette */
export const BMW_PAINTS: BmwPaintFinish[] = [
  {
    id: 'bavarian_blue',
    name: 'Bavarian Blue',
    finishType: 'Metallic',
    hex: '#1c69d4',
    swatchBorder: '#4d90e8',
    metalness: 0.30,
    roughness: 0.34,
    clearcoat: 0.72,
    clearcoatRoughness: 0.10,
  },
  {
    id: 'frozen_blue',
    name: 'Frozen Portimao',
    finishType: 'Frozen Matte',
    hex: '#1754ab',
    swatchBorder: '#4d90e8',
    metalness: 0.38,
    roughness: 0.56,
    clearcoat: 0.18,
    clearcoatRoughness: 0.36,
  },
  {
    id: 'jet_black',
    name: 'Sapphire Black',
    finishType: 'Metallic',
    hex: '#0b0d10',
    swatchBorder: '#505762',
    metalness: 0.24,
    roughness: 0.30,
    clearcoat: 0.74,
    clearcoatRoughness: 0.09,
  },
  {
    id: 'frozen_black',
    name: 'Frozen Black',
    finishType: 'Frozen Matte',
    hex: '#14171c',
    swatchBorder: '#606875',
    metalness: 0.32,
    roughness: 0.58,
    clearcoat: 0.14,
    clearcoatRoughness: 0.40,
  },
  {
    id: 'alpine_white',
    name: 'Alpine White',
    finishType: 'Gloss',
    hex: '#eef2f6',
    swatchBorder: '#b8c0c9',
    metalness: 0.08,
    roughness: 0.36,
    clearcoat: 0.66,
    clearcoatRoughness: 0.11,
  },
  {
    id: 'frozen_white',
    name: 'Frozen Pure White',
    finishType: 'Frozen Matte',
    hex: '#dde3ea',
    swatchBorder: '#a8b1bc',
    metalness: 0.14,
    roughness: 0.54,
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
  },
  {
    id: 'silverstone_silver',
    name: 'Silverstone Slate',
    finishType: 'Metallic',
    hex: '#7c8694',
    swatchBorder: '#bcc4ce',
    metalness: 0.48,
    roughness: 0.32,
    clearcoat: 0.68,
    clearcoatRoughness: 0.10,
  },
  {
    id: 'chrome_silver',
    name: 'Skyscraper Silver',
    finishType: 'Metallic',
    hex: '#b6bdc7',
    swatchBorder: '#e6eaef',
    metalness: 0.56,
    roughness: 0.29,
    clearcoat: 0.66,
    clearcoatRoughness: 0.11,
  },
];

export const DEFAULT_BUILD_CONFIG: CarBuildConfig = {
  variant: 'competition',
  paintId: 'bavarian_blue',
  wheelFinish: 'bicolor',
  caliperFinish: 'bavarian_blue',
  plateText: 'M · M4 G82',
  timeOfDay: 'midday',
  driveMode: '2wd_drift',
  accelMode: 'auto',
  exhaustOpen: true,
};

export interface TelemetrySnapshot {
  phase: ExperiencePhase;
  cameraPreset: CameraPreset;
  driveMode: DriveMode;
  accelMode: AccelMode;
  timeOfDay: AlpineTimeOfDay;
  exhaustOpen: boolean;
  manualDrive: boolean;
  variant: M4VariantId;
  plateText: string;
  speedKmh: number;
  rpm: number;
  gearLabel: string;
  driftDeg: number;
  distanceKm: number;
  overtakes: number;
  gameScore: number;
  timeScale: number;
  isSlowMo: boolean;
  engineOn: boolean;
  headlightsOn: boolean;
  isRecordingVideo: boolean;
  recordingDurationSec: number;
  isAutoRecordingRun: boolean;
  sequenceProgress: number;
  /** Screen-space NDC -> pixel coordinates of the 3D console button socket for dock-in flight */
  socketScreenX: number;
  socketScreenY: number;
}
