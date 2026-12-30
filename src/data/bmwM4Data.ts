/**
 * Verified 2025 BMW M4 Competition Coupé (G82 LCI) & S58B30T0 factory specifications.
 * Sources: BMW Group Technical Data, BMW M Official Documentation, ZF 8HP76 ratios.
 */

export interface DynoPoint {
  rpm: number;
  hp: number;
  nm: number;
}

/** Authentic S58B30T0 (Competition M xDrive 523 hp / 650 Nm) torque & power curve */
export const S58_DYNO_CURVE: DynoPoint[] = [
  { rpm: 1000, hp: 58, nm: 410 },
  { rpm: 1500, hp: 96, nm: 455 },
  { rpm: 2000, hp: 148, nm: 528 },
  { rpm: 2500, hp: 215, nm: 615 },
  { rpm: 2750, hp: 251, nm: 650 },
  { rpm: 3250, hp: 297, nm: 650 },
  { rpm: 3750, hp: 342, nm: 650 },
  { rpm: 4250, hp: 388, nm: 650 },
  { rpm: 4750, hp: 434, nm: 650 },
  { rpm: 5250, hp: 479, nm: 650 },
  { rpm: 5730, hp: 523, nm: 650 },
  { rpm: 6000, hp: 523, nm: 621 },
  { rpm: 6250, hp: 523, nm: 596 },
  { rpm: 6500, hp: 516, nm: 566 },
  { rpm: 6800, hp: 500, nm: 524 },
  { rpm: 7000, hp: 486, nm: 495 },
  { rpm: 7200, hp: 468, nm: 463 },
];

export const ZF_8HP76_RATIOS = [
  { gear: '1st', ratio: 5.0, maxKmh: 62 },
  { gear: '2nd', ratio: 3.2, maxKmh: 97 },
  { gear: '3rd', ratio: 2.143, maxKmh: 145 },
  { gear: '4th', ratio: 1.72, maxKmh: 180 },
  { gear: '5th', ratio: 1.313, maxKmh: 236 },
  { gear: '6th', ratio: 1.0, maxKmh: 290 },
  { gear: '7th', ratio: 0.822, maxKmh: 290 },
  { gear: '8th', ratio: 0.64, maxKmh: 290 },
];

export const S58_FIRING_ORDER = [1, 5, 3, 6, 2, 4] as const;

export const M4_OVERVIEW_SPECS = [
  { label: 'Engine Code', value: 'BMW S58B30T0 Inline-6 (2,993 cc)' },
  { label: 'Forced Induction', value: 'Twin Mono-Scroll Turbos (1.7 bar)' },
  { label: 'Peak Output', value: '523 hp @ 6,250 rpm (xDrive) · 503 hp (RWD)' },
  { label: 'Peak Torque', value: '650 Nm @ 2,750–5,730 rpm' },
  { label: 'Bore × Stroke', value: '84.0 mm × 90.0 mm · 9.3:1 Comp.' },
  { label: 'Transmission', value: '8-Speed M Steptronic (ZF 8HP76)' },
  { label: '0–100 km/h', value: '3.5 s (xDrive) · 3.9 s (RWD)' },
  { label: 'Top Speed', value: '290 km/h (M Driver’s Package)' },
];

export const M4_VARIANT_SPECS = [
  {
    title: 'Powertrain — S58B30T0 (G82 LCI)',
    rows: [
      ['Architecture', '3.0L Inline-6, Closed-Deck AlSi7Mg Block', '3.0L Inline-6, Closed-Deck AlSi7Mg Block'],
      ['Displacement', '2,993 cc (182.6 cu in)', '2,993 cc (182.6 cu in)'],
      ['Bore × Stroke / Compression', '84.0 mm × 90.0 mm · 9.3:1', '84.0 mm × 90.0 mm · 9.3:1'],
      ['Peak Horsepower', '503 hp (375 kW) @ 6,250 rpm', '523 hp (390 kW) @ 6,250 rpm'],
      ['Peak Torque', '650 Nm (479 lb-ft) @ 2,750–5,500 rpm', '650 Nm (479 lb-ft) @ 2,750–5,730 rpm'],
      ['Fuel System & Firing Order', '350-bar Direct Injection · 1-5-3-6-2-4', '350-bar Direct Injection · 1-5-3-6-2-4'],
      ['Redline', '7,200 rpm', '7,200 rpm'],
      ['0–100 km/h', '3.9 s', '3.5 s'],
    ],
  },
  {
    title: 'Drivetrain, Chassis & Brakes',
    rows: [
      ['Transmission', '8-Speed M Steptronic (ZF 8HP76)', '8-Speed M Steptronic (ZF 8HP76)'],
      ['Drive System', 'Rear-Wheel Drive (RWD)', 'M xDrive (4WD / 4WD Sport / 2WD Drift)'],
      ['Final Drive Ratio', '3.15 : 1', '3.15 : 1'],
      ['Rear Differential', 'Active M LSD (0–100% Lock)', 'Active M LSD (0–100% Lock)'],
      ['Standard Brakes', '380 mm F / 370 mm R M Compound', '380 mm F / 370 mm R M Compound'],
      ['Optional Brakes', '400 mm F / 380 mm R Carbon Ceramic', '400 mm F / 380 mm R Carbon Ceramic'],
      ['Wheels & Tires', '275/35 ZR19 F · 285/30 ZR20 R', '275/35 ZR19 F · 285/30 ZR20 R'],
    ],
  },
  {
    title: 'Dimensions & Mass (2025 G82 LCI)',
    rows: [
      ['Length × Width × Height', '4,801 × 1,887 × 1,398 mm', '4,801 × 1,887 × 1,398 mm'],
      ['Wheelbase', '2,857 mm (112.5 in)', '2,857 mm (112.5 in)'],
      ['Track Width (Front / Rear)', '1,617 mm / 1,605 mm', '1,617 mm / 1,605 mm'],
      ['Ground Clearance', '121 mm (4.8 in)', '121 mm (4.8 in)'],
      ['Curb Weight', '1,760 kg (3,880 lbs)', '1,850 kg (4,079 lbs)'],
      ['Weight Distribution', '50.2% Front / 49.8% Rear', '50.2% Front / 49.8% Rear'],
    ],
  },
];
