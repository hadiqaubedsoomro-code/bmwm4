import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { S58_DYNO_CURVE, S58_FIRING_ORDER } from '../data/bmwM4Data';
import { buildS58Engine, type S58EngineRig } from '../three/s58Engine';

interface EngineBlueprintViewProps {
  onBackToDrive: () => void;
}

interface BlueprintChapter {
  rangeLabel: string;
  scrollTarget: number;
  title: string;
  material: string;
  tempLimit: string;
  mass: string;
  align: 'left' | 'right';
  description: string;
}

const BLUEPRINT_CHAPTERS: BlueprintChapter[] = [
  {
    rangeLabel: '01. Assembled Core',
    scrollTarget: 0.0,
    title: 'S58B30T0 3.0L Inline-6 Core',
    material: 'Closed-Deck AlSi7Mg Block',
    tempLimit: '110 °C Coolant',
    mass: '2,993 cc · 84×90 mm',
    align: 'left',
    description:
      'Built on a rigid closed-deck aluminum crankcase with wire-arc-sprayed iron cylinder liners, the S58 produces 523 hp (xDrive) / 503 hp (RWD) at 6,250 rpm and 650 Nm across 2,750–5,730 rpm.',
  },
  {
    rangeLabel: '02. Upper Shroud · 15%',
    scrollTarget: 0.24,
    title: 'Carbon Shroud, Coils & 350-Bar Rail',
    material: 'Twill CFRP + Anodized Billet',
    tempLimit: '350 bar Injection',
    mass: '6 Direct Injectors',
    align: 'right',
    description:
      'Scrolling lifts the carbon top shroud, revealing six direct-ignition pencil coils, the high-pressure 350-bar direct injection fuel rail, and anodized Bavarian blue filler cap.',
  },
  {
    rangeLabel: '03. Forced Induction · 42%',
    scrollTarget: 0.48,
    title: 'Twin Mono-Scroll Turbos & Cooler',
    material: 'Inconel 713C / Cast Aluminum',
    tempLimit: '980 °C Exhaust Gas',
    mass: '1.7 bar Peak Boost',
    align: 'left',
    description:
      'Two mono-scroll turbochargers mounted along the right flank feed three cylinders each with braided oil cooling lines. On the left, an indirect air-to-water charge cooler chills intake air inside the plenum.',
  },
  {
    rangeLabel: '04. Valvetrain · 65%',
    scrollTarget: 0.68,
    title: 'DOHC Dual Camshafts & 24-Valve Head',
    material: '3D-Printed Core AlSi10Mg Head',
    tempLimit: '260 °C Deck Face',
    mass: '21.6 kg Machined',
    align: 'right',
    description:
      'Using additive-manufactured sand cores for intricate water jackets, the cylinder head houses forged dual camshafts with Double-VANOS variable timing and VALVETRONIC stepless intake lift.',
  },
  {
    rangeLabel: '05. Rotating Assembly · 92%',
    scrollTarget: 0.94,
    title: 'Forged Pistons, Crankshaft & Sump',
    material: '42CrMo4 Steel / Cast Magnesium',
    tempLimit: '310 °C Crown Peak',
    mass: '29.2 kg Rotating',
    align: 'left',
    description:
      'Six forged aluminum pistons reciprocate at 120-degree firing intervals (1-5-3-6-2-4) above a single-piece forged chrome-moly crankshaft and baffled magnesium oil pan engineered for 1.3 G cornering.',
  },
];

function isSoftwareWebGL(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export function EngineBlueprintView({ onBackToDrive }: EngineBlueprintViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<S58EngineRig | null>(null);
  const scrollTargetRef = useRef(0);
  const blueprintRef = useRef(true);
  const playingRef = useRef(true);

  const [explodePct, setExplodePct] = useState(0);
  const [blueprintMode, setBlueprintMode] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [activeCylIdx, setActiveCylIdx] = useState(0);

  // Subtle live firing-order step indicator (1-5-3-6-2-4) synchronized when engine runs
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setActiveCylIdx((prev) => (prev + 1) % S58_FIRING_ORDER.length);
    }, 320);
    return () => window.clearInterval(id);
  }, [playing]);

  // Keep refs synced without re-mounting WebGL
  useEffect(() => {
    blueprintRef.current = blueprintMode;
    rigRef.current?.setBlueprintMode(blueprintMode);
  }, [blueprintMode]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  // Mount dedicated 3D S58 Blueprint Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = isSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020711');
    scene.fog = new THREE.FogExp2('#020711', 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(3.8, 2.35, 4.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.enableZoom = false; // Keep vertical scroll dedicated to exploded blueprint disassembly!
    controls.minDistance = 3.2;
    controls.maxDistance = 9.0;
    controls.target.set(0, 0.2, 0);
    controls.update();

    // Precision studio/blueprint 3-point lighting
    scene.add(new THREE.HemisphereLight('#8cb8f5', '#0b1422', 1.1));
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.4);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#1c69d4', 2.2);
    rimLight.position.set(-6, 3, -5);
    scene.add(rimLight);

    // Subtle crisp BMW blueprint floor drafting grid
    const grid = new THREE.GridHelper(18, 24, 0x1c69d4, 0x0d213d);
    grid.position.y = -2.15;
    scene.add(grid);

    const rig = buildS58Engine();
    rig.setBlueprintMode(true);
    rigRef.current = rig;
    scene.add(rig.root);

    let rafId = 0;
    let disposed = false;
    let lastTs = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (playingRef.current) {
        elapsed += dt;
        rig.animateInternals(elapsed, dt);
      }

      // Smoothly disassemble engine layers based on scroll progress (0..1)
      rig.setExplodeProgress(scrollTargetRef.current, dt);

      // Gentle slow turntable angle hint when not dragging
      rig.root.rotation.y = THREE.MathUtils.damp(
        rig.root.rotation.y,
        scrollTargetRef.current * 0.52 - 0.18,
        2.5,
        dt
      );

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            rafId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            rafId = window.setTimeout(() => tick(performance.now()), 80);
          }
        };
        rafId = window.setTimeout(poll, 5);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);
    rafId = isSoftwareGl ? window.setTimeout(() => tick(performance.now()), 30) : requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      rig.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rigRef.current = null;
    };
  }, []);

  // Scroll listener drives exploded blueprint factor (0 -> 1)
  useEffect(() => {
    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      scrollTargetRef.current = p;
      setExplodePct(Math.round(p * 100));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSliderChange = (value01: number) => {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: value01 * maxScroll, behavior: 'auto' });
    scrollTargetRef.current = value01;
    setExplodePct(Math.round(value01 * 100));
  };

  return (
    <div className="relative min-h-screen bg-[#020711] text-white">
      {/* Subtle architectural blueprint background drafting grid */}
      <div
        className="fixed inset-0 z-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(28,105,212,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(28,105,212,0.22) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Dedicated Isolated 3D Engine Viewport */}
      <div ref={mountRef} className="fixed inset-0 z-0 w-full h-full" aria-label="3D BMW S58 inline-6 blueprint viewport" />

      {/* Header metadata bar below top nav with live firing order */}
      <div className="fixed top-20 left-5 md:left-10 z-20 pointer-events-none">
        <p className="font-mono-bmw text-[11px] tracking-[0.18em] text-[#4d90e8]">
          BLUEPRINT · S58B30T0 (9.3:1)
        </p>
        <div className="flex items-center gap-1.5 mt-1.5">
          <span className="font-mono-bmw text-[10px] text-[#7c848e] mr-1">Firing</span>
          {S58_FIRING_ORDER.map((cyl, idx) => (
            <span
              key={cyl}
              className={`w-5 h-5 flex items-center justify-center rounded text-[10px] font-mono-bmw border transition-colors ${
                idx === activeCylIdx
                  ? 'bg-[#1c69d4] border-[#4d90e8] text-white'
                  : 'bg-[#020711]/80 border-white/15 text-[#8a9199]'
              }`}
            >
              {cyl}
            </span>
          ))}
        </div>
      </div>

      {/* Right vertical disassembly progress readout */}
      <div className="fixed top-20 right-5 md:right-10 z-20 pointer-events-none text-right bg-[#020711]/82 border border-[#1c69d4]/35 px-3.5 py-2 rounded-md">
        <div className="font-display-bmw text-3xl font-bold text-white leading-none tabular-nums">
          {String(explodePct).padStart(2, '0')}%
        </div>
        <div className="font-mono-bmw text-[10px] tracking-[0.14em] text-[#4d90e8] mt-0.5">
          EXPLODED
        </div>
      </div>

      {/* Scroll-choreographed Blueprint Material & Engineering Chapters */}
      <div className="relative z-10 pointer-events-none">
        {BLUEPRINT_CHAPTERS.map((ch) => (
          <section
            key={ch.rangeLabel}
            className={`min-h-screen flex items-end md:items-center px-6 md:px-14 pb-28 pt-28 ${
              ch.align === 'right' ? 'justify-end' : 'justify-start'
            }`}
          >
            <div className="max-w-md pointer-events-auto bg-[#030914]/88 border border-[#1c69d4]/40 p-7 rounded-lg">
              <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.14em] mb-2">
                {ch.rangeLabel}
              </p>
              <h2 className="font-display-bmw text-3xl md:text-4xl font-semibold text-white tracking-tight leading-[1.04]">
                {ch.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#c4c9cf]">
                {ch.description}
              </p>

              {/* Unboxed crisp tabular material metadata */}
              <dl className="mt-5 pt-4 border-t border-white/12 grid grid-cols-1 gap-2 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#7c848e]">Primary Material</dt>
                  <dd className="font-mono-bmw text-white text-right">{ch.material}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#7c848e]">Thermal Rating</dt>
                  <dd className="font-mono-bmw text-[#4d90e8] text-right">{ch.tempLimit}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#7c848e]">Component Mass</dt>
                  <dd className="font-mono-bmw text-white text-right tabular-nums">{ch.mass}</dd>
                </div>
              </dl>
            </div>
          </section>
        ))}

        {/* Real S58B30T0 Dyno Power & Torque Curve SVG Chart */}
        <section className="px-6 md:px-14 pb-10 pt-4">
          <div className="max-w-4xl mx-auto pointer-events-auto bg-[#030914]/92 border border-[#1c69d4]/40 p-7 md:p-8 rounded-lg">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
              <div>
                <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.14em] mb-1">
                  Factory Dyno Output (M xDrive LCI)
                </p>
                <h2 className="font-display-bmw text-3xl font-semibold text-white">
                  523 HP &amp; 650 Nm Flat Torque Plateau
                </h2>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono-bmw">
                <span className="flex items-center gap-1.5 text-white">
                  <span className="w-3 h-[2px] bg-[#ffffff] inline-block" /> Power (hp)
                </span>
                <span className="flex items-center gap-1.5 text-[#4d90e8]">
                  <span className="w-3 h-[2px] bg-[#1c69d4] inline-block" /> Torque (Nm)
                </span>
              </div>
            </div>

            {(() => {
              const W = 720;
              const H = 240;
              const padL = 46;
              const padR = 46;
              const padT = 18;
              const padB = 34;
              const xFor = (rpm: number) => padL + ((rpm - 1000) / 6200) * (W - padL - padR);
              const yHp = (hp: number) => H - padB - (hp / 600) * (H - padT - padB);
              const yNm = (nm: number) => H - padB - (nm / 720) * (H - padT - padB);
              const hpPath = S58_DYNO_CURVE.map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(p.rpm).toFixed(1)},${yHp(p.hp).toFixed(1)}`).join(' ');
              const nmPath = S58_DYNO_CURVE.map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(p.rpm).toFixed(1)},${yNm(p.nm).toFixed(1)}`).join(' ');
              return (
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="BMW S58B30T0 horsepower and torque curve">
                  {[0, 150, 300, 450, 600].map((v) => (
                    <g key={v}>
                      <line x1={padL} y1={yHp(v)} x2={W - padR} y2={yHp(v)} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                      <text x={padL - 8} y={yHp(v) + 4} fill="#8a9199" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">{v}</text>
                    </g>
                  ))}
                  {[1000, 2000, 3000, 4000, 5000, 6000, 7200].map((rpm) => (
                    <text key={rpm} x={xFor(rpm)} y={H - 12} fill="#8a9199" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">{rpm}</text>
                  ))}
                  <path d={nmPath} fill="none" stroke="#1c69d4" strokeWidth="2.8" />
                  <path d={hpPath} fill="none" stroke="#ffffff" strokeWidth="2.8" />
                  <circle cx={xFor(6250)} cy={yHp(523)} r="4" fill="#ffffff" />
                  <text x={xFor(6250) - 8} y={yHp(523) - 10} fill="#ffffff" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="end">523 hp @ 6,250</text>
                  <circle cx={xFor(4250)} cy={yNm(650)} r="4" fill="#1c69d4" />
                  <text x={xFor(4250)} y={yNm(650) - 10} fill="#4d90e8" fontSize="10" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">650 Nm (2,750–5,730)</text>
                </svg>
              );
            })()}
          </div>
        </section>

        {/* Final Materials Summary Matrix */}
        <section className="px-6 md:px-14 pb-32 pt-4">
          <div className="max-w-4xl mx-auto pointer-events-auto bg-[#030914]/92 border border-[#1c69d4]/40 p-8 rounded-lg">
            <p className="font-mono-bmw text-xs text-[#4d90e8] tracking-[0.14em] mb-2">
              Metallurgy &amp; Manufacturing
            </p>
            <h2 className="font-display-bmw text-3xl md:text-4xl font-semibold text-white mb-6">
              S58B30T0 Material Bill of Assemblies
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-white/15 text-xs text-[#8a9199]">
                    <th className="py-2.5 pr-4 font-medium">Assembly</th>
                    <th className="py-2.5 pr-4 font-medium">Alloy / Composite</th>
                    <th className="py-2.5 pr-4 font-medium">Process</th>
                    <th className="py-2.5 text-right font-medium">Peak Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  <tr>
                    <td className="py-3 pr-4 text-white">Crankcase Block</td>
                    <td className="py-3 pr-4 font-mono-bmw text-[#c4c9cf]">AlSi7Mg + LDS Iron</td>
                    <td className="py-3 pr-4 text-[#c4c9cf]">Low-Pressure Cast</td>
                    <td className="py-3 text-right font-mono-bmw text-[#4d90e8]">110 °C</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-white">Cylinder Head</td>
                    <td className="py-3 pr-4 font-mono-bmw text-[#c4c9cf]">AlSi10Mg Aluminum</td>
                    <td className="py-3 pr-4 text-[#c4c9cf]">3D-Printed Sand Core</td>
                    <td className="py-3 text-right font-mono-bmw text-[#4d90e8]">260 °C</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-white">Crankshaft &amp; Rods</td>
                    <td className="py-3 pr-4 font-mono-bmw text-[#c4c9cf]">42CrMo4 Chrome-Moly</td>
                    <td className="py-3 pr-4 text-[#c4c9cf]">Single-Piece Forged</td>
                    <td className="py-3 text-right font-mono-bmw text-[#4d90e8]">7,200 rpm</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-white">Mono-Scroll Turbos</td>
                    <td className="py-3 pr-4 font-mono-bmw text-[#c4c9cf]">Inconel 713C / Billet</td>
                    <td className="py-3 pr-4 text-[#c4c9cf]">5-Axis CNC + Invest.</td>
                    <td className="py-3 text-right font-mono-bmw text-[#4d90e8]">980 °C</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-white">Fuel Injection Rail</td>
                    <td className="py-3 pr-4 font-mono-bmw text-[#c4c9cf]">High-Strength Stainless</td>
                    <td className="py-3 pr-4 text-[#c4c9cf]">Direct High-Precision</td>
                    <td className="py-3 text-right font-mono-bmw text-[#4d90e8]">350 bar</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-white">Oil Pan &amp; Sump</td>
                    <td className="py-3 pr-4 font-mono-bmw text-[#c4c9cf]">AZ91D Magnesium</td>
                    <td className="py-3 pr-4 text-[#c4c9cf]">High-Pressure Die Cast</td>
                    <td className="py-3 text-right font-mono-bmw text-[#4d90e8]">1.3 G</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mt-6 pt-5 border-t border-white/12 flex items-center justify-between">
              <span className="text-xs text-[#7c848e]">Return to Alpine Mountain Drive</span>
              <button
                type="button"
                onClick={onBackToDrive}
                className="px-4 py-2 text-xs font-medium bg-[#1c69d4] hover:bg-[#0066b1] text-white rounded-md transition-colors cursor-pointer"
              >
                Launch Driving Experience
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Blueprint Control Dock */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 bg-[#030914]/94 border border-[#1c69d4]/45 rounded-lg shadow-[0_18px_48px_rgba(0,0,0,0.85)] max-w-[96vw] overflow-x-auto">
        <div className="flex items-center gap-1 bg-black/60 p-0.5 rounded border border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setBlueprintMode(true)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              blueprintMode ? 'bg-[#1c69d4] text-white' : 'text-[#c4c9cf] hover:text-white'
            }`}
          >
            Blueprint X-Ray
          </button>
          <button
            type="button"
            onClick={() => setBlueprintMode(false)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              !blueprintMode ? 'bg-[#1c69d4] text-white' : 'text-[#c4c9cf] hover:text-white'
            }`}
          >
            Solid Metallic
          </button>
        </div>

        <div className="h-5 w-[1px] bg-white/15 shrink-0" aria-hidden="true" />

        <label className="flex items-center gap-2.5 text-xs text-[#c4c9cf] shrink-0">
          <span className="whitespace-nowrap">Explode</span>
          <input
            type="range"
            min={0}
            max={100}
            value={explodePct}
            onChange={(e) => handleSliderChange(Number(e.target.value) / 100)}
            className="w-28 sm:w-40 accent-[#1c69d4] cursor-pointer"
          />
          <span className="font-mono-bmw text-white w-9 text-right tabular-nums">{explodePct}%</span>
        </label>

        <div className="h-5 w-[1px] bg-white/15 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="px-3 py-1.5 text-xs font-medium border border-white/15 rounded text-white hover:border-[#1c69d4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {playing ? 'Pause Motion' : 'Run Engine'}
        </button>
      </div>
    </div>
  );
}
