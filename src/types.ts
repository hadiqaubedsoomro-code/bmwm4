export type AppTab = 'overview' | 'engine' | 'chassis' | 'interior' | 'specs';

export type ExperiencePhase =
  | 'landing'
  | 'inserting'
  | 'ignition'
  | 'cockpit_sprint'
  | 'chase_sprint'
  | 'hairpin_drift'
  | 'explore';

export type CameraPreset = 'cockpit' | 'chase' | 'drift' | 'orbit';

export type BmwPaintId = 'bavarian_blue' | 'jet_black' | 'alpine_white' | 'chrome_silver';

export interface BmwPaintFinish {
  id: BmwPaintId;
  name: string;
  hex: string;
  swatchBorder: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

/** Strict BMW Logo palette finishes only */
export const BMW_PAINTS: BmwPaintFinish[] = [
  {
    id: 'bavarian_blue',
    name: 'Bavarian Blue',
    hex: '#1c69d4',
    swatchBorder: '#4d90e8',
    metalness: 0.78,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  },
  {
    id: 'jet_black',
    name: 'Sapphire Black',
    hex: '#0b0d10',
    swatchBorder: '#505762',
    metalness: 0.65,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  },
  {
    id: 'alpine_white',
    name: 'Alpine White',
    hex: '#f1f4f8',
    swatchBorder: '#b8c0c9',
    metalness: 0.18,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  },
  {
    id: 'chrome_silver',
    name: 'Chrome Silver',
    hex: '#adb4bd',
    swatchBorder: '#dce1e8',
    metalness: 0.9,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  },
];

export interface TelemetrySnapshot {
  phase: ExperiencePhase;
  cameraPreset: CameraPreset;
  speedKmh: number;
  rpm: number;
  gearLabel: string;
  driftDeg: number;
  timeScale: number;
  isSlowMo: boolean;
  engineOn: boolean;
  headlightsOn: boolean;
  sequenceProgress: number;
  /** Screen-space NDC -> pixel coordinates of the 3D console button socket for dock-in flight */
  socketScreenX: number;
  socketScreenY: number;
}
