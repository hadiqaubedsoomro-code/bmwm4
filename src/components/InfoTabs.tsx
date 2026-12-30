import { M4_VARIANT_SPECS, ZF_8HP76_RATIOS } from '../data/bmwM4Data';
import type { AppTab } from '../types';

interface InfoTabProps {
  onSwitchTab: (tab: AppTab) => void;
}

/** Strict BMW Logo palette Chassis Engineering & Aerodynamics Tab */
export function ChassisTab({ onSwitchTab }: InfoTabProps) {
  return (
    <div className="min-h-screen bg-[#02050a] text-white pt-28 pb-24 px-6 md:px-14">
      <div className="max-w-5xl mx-auto">
        <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.18em] mb-3">
          Chassis &amp; Structural Blueprint
        </p>
        <h1 className="font-display-bmw text-5xl md:text-6xl font-semibold tracking-tight leading-[0.98]">
          50:50 Balance Cast in Carbon &amp; Aluminum
        </h1>
        <p className="mt-4 text-sm md:text-base text-[#c4c9cf] max-w-2xl leading-relaxed">
          Every strut tower brace, aluminum subframe, and carbon-fiber roof panel works together
          to maximize torsional rigidity while trimming unsprung mass for crisp hairpin turn-in
          and controlled drift transitions through mountain traffic.
        </p>

        {/* Inline BMW Chassis Blueprint Schematic SVG */}
        <div className="mt-10 bg-[#040a14] border border-[#1c69d4]/35 rounded-lg p-6 md:p-10">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display-bmw text-2xl font-semibold text-white">
                Top-Down Structural Load Path
              </h2>
              <p className="text-xs text-[#8a9199] mt-0.5">
                Wheelbase 2,857 mm · Track Width 1,617 mm Front / 1,605 mm Rear
              </p>
            </div>
            <div className="font-mono-bmw text-xs text-[#4d90e8]">
              50.2% Front · 49.8% Rear
            </div>
          </div>

          <svg viewBox="0 0 800 320" className="w-full h-auto" role="img" aria-label="BMW M4 chassis top-down blueprint diagram">
            <defs>
              <pattern id="chassisGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(28,105,212,0.16)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="800" height="320" fill="url(#chassisGrid)" rx="6" />
            <path
              d="M115 95 Q160 65 255 62 L575 62 Q675 68 705 110 L705 210 Q675 252 575 258 L255 258 Q160 255 115 225 Z"
              fill="rgba(28,105,212,0.08)"
              stroke="#4d90e8"
              strokeWidth="2"
            />
            <rect x="330" y="92" width="190" height="136" rx="18" fill="rgba(255,255,255,0.06)" stroke="#c4c9cf" strokeWidth="1.6" strokeDasharray="6 4" />
            <path d="M180 96 L285 160 L180 224" fill="none" stroke="#ffffff" strokeWidth="2.5" />
            <rect x="195" y="132" width="98" height="56" rx="6" fill="rgba(28,105,212,0.28)" stroke="#4d90e8" strokeWidth="1.5" />
            <line x1="293" y1="160" x2="615" y2="160" stroke="#4d90e8" strokeWidth="5" />
            <rect x="598" y="142" width="38" height="36" rx="5" fill="#1c69d4" />
            {[
              { x: 185, y: 46 }, { x: 185, y: 248 },
              { x: 582, y: 46 }, { x: 582, y: 248 },
            ].map((w, idx) => (
              <rect key={idx} x={w.x} y={w.y} width="72" height="26" rx="6" fill="#0d121a" stroke="#ffffff" strokeWidth="1.8" />
            ))}
            <line x1="221" y1="72" x2="221" y2="248" stroke="#c4c9cf" strokeWidth="2" />
            <line x1="618" y1="72" x2="618" y2="248" stroke="#c4c9cf" strokeWidth="2" />
            <text x="244" y="164" fill="#ffffff" fontSize="11" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">S58</text>
            <text x="425" y="154" fill="#c4c9cf" fontSize="11" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">CFRP ROOF</text>
            <text x="425" y="172" fill="#4d90e8" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">−5.4 kg vs Steel</text>
            <text x="617" y="128" fill="#ffffff" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">M DIFF</text>
          </svg>
        </div>

        {/* 4 Key Chassis Systems (verified G82 LCI figures) */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            {
              kicker: '01. Suspension Geometry',
              title: 'Double-Joint Spring Strut & 5-Link Rear',
              body: 'Forged aluminum control arms trim unsprung weight while electronically controlled Adaptive M dampers recalculate damping force continuously across alpine undulations.',
              stat: 'Adaptive M Kinematics',
            },
            {
              kicker: '02. Torque Vectoring',
              title: 'Active M Differential (0–100% Lock)',
              body: 'Electronically controlled locking plate shifts torque seamlessly across the rear axle, maintaining progressive slip angles through cliffside hairpins.',
              stat: '100% Variable Lock',
            },
            {
              kicker: '03. Braking Hardware',
              title: 'M Compound & Optional Carbon Ceramic',
              body: '380 mm front / 370 mm rear ventilated M Compound discs come standard. Optional 6-piston M Carbon Ceramic rotors upgrade to 400 mm front / 380 mm rear.',
              stat: '380/370 mm · Opt. 400/380 mm',
            },
            {
              kicker: '04. Aero Balance',
              title: 'Flat Underbody, Splitter & Ducktail Lip',
              body: 'Functional side air curtains, rear diffuser strakes, and trunk lip spoiler direct turbulent wake cleanly away from the staggered 19″/20″ forged wheels.',
              stat: '275/35 ZR19 F · 285/30 ZR20 R',
            },
          ].map((item) => (
            <div key={item.title} className="bg-[#080a0d] border border-white/12 p-7 rounded-lg flex flex-col justify-between">
              <div>
                <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.12em] mb-2">{item.kicker}</p>
                <h3 className="font-display-bmw text-2xl font-semibold text-white">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#c4c9cf]">{item.body}</p>
              </div>
              <div className="mt-5 pt-4 border-t border-white/10 font-mono-bmw text-xs text-white tabular-nums">
                {item.stat}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onSwitchTab('engine')}
            className="px-5 py-2.5 text-xs font-semibold bg-[#1c69d4] hover:bg-[#0066b1] text-white rounded-md transition-colors cursor-pointer"
          >
            Inspect 3D Engine Blueprint
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab('overview')}
            className="px-5 py-2.5 text-xs font-medium border border-white/20 hover:border-white text-white rounded-md transition-colors cursor-pointer"
          >
            Return to 3D Drive
          </button>
        </div>
      </div>
    </div>
  );
}

/** Strict BMW Logo palette Interior Craftsmanship Tab */
export function InteriorTab({ onSwitchTab }: InfoTabProps) {
  return (
    <div className="min-h-screen bg-[#02050a] text-white pt-28 pb-24 px-6 md:px-14">
      <div className="max-w-5xl mx-auto">
        <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.18em] mb-3">
          Cockpit Architecture &amp; Materials
        </p>
        <h1 className="font-display-bmw text-5xl md:text-6xl font-semibold tracking-tight leading-[0.98]">
          Driver-Oriented Luxury in Carbon &amp; Merino
        </h1>
        <p className="mt-4 text-sm md:text-base text-[#c4c9cf] max-w-2xl leading-relaxed">
          From the thick-rimmed M Sport steering wheel crowned with the BMW roundel to the curved
          live iDrive OLED display and glowing Bavarian blue ambient lighting, every control falls
          naturally to hand.
        </p>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              title: 'Curved Dual Display',
              spec: '12.3″ + 14.9″ OLED',
              detail: 'Anti-reflective frameless curved panel angled directly toward the driver with live shift lights, drift angle, and gear telemetry.',
            },
            {
              title: 'M Carbon Bucket Seats',
              spec: 'CFRP Shell · −9.6 kg',
              detail: 'Exposed structural twill carbon backs paired with Merino leather bolsters shaped for high lateral cornering load.',
            },
            {
              title: 'M Sport Steering Wheel',
              spec: 'Flat-Bottom LCI Rim',
              detail: 'Perforated leather rim, brushed aluminum shift paddles, central BMW roundel hub, blue 12-o’clock marker, and M1/M2 buttons.',
            },
          ].map((card) => (
            <div key={card.title} className="bg-[#080a0d] border border-white/12 p-6 rounded-lg">
              <p className="font-mono-bmw text-[11px] text-[#4d90e8] mb-2">{card.spec}</p>
              <h3 className="font-display-bmw text-2xl font-semibold text-white">{card.title}</h3>
              <p className="mt-3 text-sm text-[#c4c9cf] leading-relaxed">{card.detail}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 bg-[#080a0d] border border-white/12 rounded-lg p-7">
          <h2 className="font-display-bmw text-2xl font-semibold text-white mb-4">
            Cabin Trim &amp; Acoustic Material Layering
          </h2>
          <dl className="divide-y divide-white/10 text-sm">
            {[
              ['Dashboard & Console Trim', 'Autoclave Twill Carbon Fiber (Gloss Clearcoat)'],
              ['Primary Upholstery', 'Full Merino Leather with Perforated Bolsters'],
              ['Switchgear & Paddles', 'CNC Brushed Anodized Aluminum'],
              ['Ambient Illumination', 'BMW Bavarian Blue LED Light Pipes (#1C69D4)'],
              ['Glazing', 'Laminated Acoustic Heat-Shield Windshield'],
              ['Headliner', 'Anthracite Alcantara / Microfiber Weave'],
            ].map(([k, v]) => (
              <div key={k} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-[#8a9199]">{k}</dt>
                <dd className="font-mono-bmw text-white text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onSwitchTab('overview')}
            className="px-5 py-2.5 text-xs font-semibold bg-[#1c69d4] hover:bg-[#0066b1] text-white rounded-md transition-colors cursor-pointer"
          >
            Enter Live 3D Cockpit
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab('specs')}
            className="px-5 py-2.5 text-xs font-medium border border-white/20 hover:border-white text-white rounded-md transition-colors cursor-pointer"
          >
            Compare Factory Specs
          </button>
        </div>
      </div>
    </div>
  );
}

/** Deduplicated Official 2025 BMW M4 Competition (G82 LCI) RWD vs M xDrive Specs + ZF 8HP76 Ratios */
export function SpecsTab({ onSwitchTab }: InfoTabProps) {
  return (
    <div className="min-h-screen bg-[#02050a] text-white pt-28 pb-24 px-6 md:px-14">
      <div className="max-w-5xl mx-auto">
        <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.18em] mb-3">
          Official Factory Data · 2025 G82 LCI
        </p>
        <h1 className="font-display-bmw text-5xl md:text-6xl font-semibold tracking-tight leading-[0.98]">
          BMW M4 Competition Coupé Dossier
        </h1>

        <div className="mt-10 space-y-6">
          {M4_VARIANT_SPECS.map((sec) => (
            <div key={sec.title} className="bg-[#080a0d] border border-white/12 p-7 rounded-lg overflow-x-auto">
              <h2 className="font-display-bmw text-2xl font-semibold text-white mb-4">{sec.title}</h2>
              <table className="w-full text-sm text-left border-collapse min-w-[520px]">
                <thead>
                  <tr className="border-b border-white/15 text-xs text-[#8a9199]">
                    <th className="py-2 pr-4 font-medium w-[38%]">Specification</th>
                    <th className="py-2 px-4 font-medium w-[31%]">Competition RWD</th>
                    <th className="py-2 pl-4 font-medium text-[#4d90e8] w-[31%]">Competition M xDrive</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {sec.rows.map(([label, rwd, xdrive]) => (
                    <tr key={label}>
                      <td className="py-3 pr-4 text-[#8a9199]">{label}</td>
                      <td className="py-3 px-4 font-mono-bmw text-[#c4c9cf] tabular-nums">{rwd}</td>
                      <td className="py-3 pl-4 font-mono-bmw text-white tabular-nums">{xdrive}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          {/* Real ZF 8HP76 8-Speed M Steptronic Gear Ratio Chart */}
          <div className="bg-[#080a0d] border border-white/12 p-7 rounded-lg">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
              <div>
                <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.14em] mb-1">
                  Transmission Architecture
                </p>
                <h2 className="font-display-bmw text-2xl font-semibold text-white">
                  ZF 8HP76 8-Speed Gear Ratios (Final Drive 3.15 : 1)
                </h2>
              </div>
              <span className="font-mono-bmw text-xs text-[#8a9199]">Reverse 3.456 : 1</span>
            </div>

            <div className="space-y-2.5">
              {ZF_8HP76_RATIOS.map((g) => (
                <div key={g.gear} className="grid grid-cols-[44px_1fr_118px] items-center gap-3 text-xs">
                  <span className="font-mono-bmw text-white">{g.gear}</span>
                  <div className="h-3 bg-white/8 rounded overflow-hidden">
                    <div
                      className="h-full bg-[#1c69d4] rounded"
                      style={{ width: `${(g.ratio / 5.0) * 100}%` }}
                    />
                  </div>
                  <span className="font-mono-bmw text-[#c4c9cf] text-right tabular-nums">
                    {g.ratio.toFixed(3)} · {g.maxKmh} km/h
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-7 pt-5 border-t border-white/10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onSwitchTab('engine')}
                className="px-5 py-2.5 text-xs font-semibold bg-[#1c69d4] hover:bg-[#0066b1] text-white rounded-md transition-colors cursor-pointer"
              >
                Open 3D Engine Blueprint
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('overview')}
                className="px-5 py-2.5 text-xs font-medium border border-white/20 hover:border-white text-white rounded-md transition-colors cursor-pointer"
              >
                Return to 3D Drive
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
