import * as THREE from 'three';
import { createCarbonFiberTexture } from './textures';

/**
 * High-detail procedural BMW S58B30T0 3.0L M TwinPower Turbo Inline-6 Engine.
 * Supports smooth scroll-driven exploded blueprint disassembly across 9
 * layered sub-assemblies (carbon shroud, intake plenum/charge cooler, twin
 * mono-scroll turbos, valve cover & coils, dual camshafts, 3D-printed core head,
 * 6 forged pistons/rods, closed-deck block, forged crankshaft, and oil pan),
 * plus Blueprint wireframe X-ray mode and live 1-5-3-6-2-4 reciprocating internals!
 */
export interface ExplodableAssembly {
  id: string;
  label: string;
  group: THREE.Group;
  restOffset: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  startAt: number; // Scroll progress 0..1 when layer starts opening
  endAt: number; // Scroll progress 0..1 when layer reaches full exploded offset
}

export interface S58EngineRig {
  root: THREE.Group;
  assemblies: ExplodableAssembly[];
  crankshaft: THREE.Group;
  camshafts: THREE.Group[];
  pistons: THREE.Group[];
  turboWheels: THREE.Mesh[];
  leaderLines: THREE.LineSegments;
  setExplodeProgress: (progress01: number, dt: number) => void;
  setBlueprintMode: (enabled: boolean) => void;
  animateInternals: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

export function buildS58Engine(): S58EngineRig {
  const root = new THREE.Group();
  root.name = 'bmw_s58_inline6_engine';

  const { map: carbonMap, bumpMap: carbonBump } = createCarbonFiberTexture();

  // --- Shared PBR & Blueprint Materials (Strict BMW Logo Palette) ---
  const aluminumBlockMat = new THREE.MeshStandardMaterial({
    color: 0xc2c9d2,
    metalness: 0.88,
    roughness: 0.34,
  });

  const machinedAluMat = new THREE.MeshStandardMaterial({
    color: 0xe4e9ef,
    metalness: 0.96,
    roughness: 0.16,
  });

  const forgedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x8e96a0,
    metalness: 0.94,
    roughness: 0.24,
  });

  const darkCastMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e25,
    metalness: 0.72,
    roughness: 0.48,
  });

  const inconelMat = new THREE.MeshStandardMaterial({
    color: 0x626b77,
    metalness: 0.95,
    roughness: 0.28,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: carbonMap,
    bumpMap: carbonBump,
    bumpScale: 0.008,
    metalness: 0.38,
    roughness: 0.26,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });

  const bmwBlueAnodizedMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c69d4,
    metalness: 0.78,
    roughness: 0.2,
    clearcoat: 0.95,
  });

  const solidMaterials: THREE.Material[] = [
    aluminumBlockMat,
    machinedAluMat,
    forgedSteelMat,
    darkCastMat,
    inconelMat,
    carbonMat,
    bmwBlueAnodizedMat,
  ];

  // Blueprint hybrid wireframe overlay materials (added cleanly per mesh)
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x4d90e8,
    transparent: true,
    opacity: 0.35,
  });
  const wireOverlays: THREE.LineSegments[] = [];

  const registerWireframe = (mesh: THREE.Mesh, threshold = 22) => {
    const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
    const lines = new THREE.LineSegments(edges, wireMat);
    lines.visible = false;
    mesh.add(lines);
    wireOverlays.push(lines);
  };

  const makePart = (geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot?: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    registerWireframe(m);
    return m;
  };

  const cylSpacing = 0.34;
  const cylZ = (i: number) => (i - 2.5) * cylSpacing;

  // =========================================================================
  // 1. CLOSED-DECK ALUMINUM ENGINE BLOCK (Anchor Core)
  // =========================================================================
  const blockGroup = new THREE.Group();
  root.add(blockGroup);

  const mainBlock = makePart(new THREE.BoxGeometry(0.92, 0.76, 2.28), aluminumBlockMat, [0, 0, 0]);
  blockGroup.add(mainBlock);

  // Cooling fins & stiffening ribs along left/right flanks
  for (let i = 0; i < 6; i++) {
    const z = cylZ(i);
    blockGroup.add(makePart(new THREE.CylinderGeometry(0.135, 0.135, 0.78, 20), forgedSteelMat, [0, 0.02, z]));
    blockGroup.add(makePart(new THREE.BoxGeometry(0.99, 0.06, 0.09), aluminumBlockMat, [0, -0.14, z]));
    blockGroup.add(makePart(new THREE.BoxGeometry(0.97, 0.05, 0.09), aluminumBlockMat, [0, 0.16, z]));
  }
  // Front timing housing flange, harmonic damper & serpentine belt accessory pulleys
  blockGroup.add(makePart(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 24), darkCastMat, [0, -0.26, -1.2], [Math.PI / 2, 0, 0]));
  blockGroup.add(makePart(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 20), bmwBlueAnodizedMat, [0, -0.26, -1.24], [Math.PI / 2, 0, 0]));
  // Accessory idler & water-pump pulleys + belt loop
  blockGroup.add(makePart(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 18), machinedAluMat, [-0.28, 0.12, -1.21], [Math.PI / 2, 0, 0]));
  blockGroup.add(makePart(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 18), machinedAluMat, [0.26, 0.04, -1.21], [Math.PI / 2, 0, 0]));
  blockGroup.add(makePart(new THREE.BoxGeometry(0.04, 0.44, 0.025), darkCastMat, [-0.14, -0.05, -1.22], [0, 0, 0.58]));
  blockGroup.add(makePart(new THREE.BoxGeometry(0.04, 0.42, 0.025), darkCastMat, [0.14, -0.09, -1.22], [0, 0, -0.58]));
  blockGroup.add(makePart(new THREE.BoxGeometry(0.54, 0.032, 0.025), darkCastMat, [-0.01, 0.12, -1.22], [0, 0, -0.14]));

  // =========================================================================
  // 2. FORGED CRANKSHAFT (Bottom rotating assembly)
  // =========================================================================
  const crankGroup = new THREE.Group();
  const crankshaft = new THREE.Group();
  crankGroup.add(crankshaft);
  root.add(crankGroup);

  // Main shaft journal
  crankshaft.add(makePart(new THREE.CylinderGeometry(0.065, 0.065, 2.46, 20), forgedSteelMat, [0, 0, 0], [Math.PI / 2, 0, 0]));
  // Counterweights & crank throws (120° inline-6 firing intervals)
  for (let i = 0; i < 6; i++) {
    const ang = ((i % 3) * Math.PI * 2) / 3;
    const z = cylZ(i);
    const web = new THREE.Group();
    web.position.set(0, 0, z);
    web.rotation.z = ang;
    web.add(makePart(new THREE.BoxGeometry(0.14, 0.34, 0.055), forgedSteelMat, [0, -0.05, -0.07]));
    web.add(makePart(new THREE.BoxGeometry(0.14, 0.34, 0.055), forgedSteelMat, [0, -0.05, 0.07]));
    web.add(makePart(new THREE.CylinderGeometry(0.042, 0.042, 0.12, 16), machinedAluMat, [0, 0.11, 0], [Math.PI / 2, 0, 0]));
    crankshaft.add(web);
  }
  // Flywheel disc at rear
  crankshaft.add(makePart(new THREE.CylinderGeometry(0.32, 0.32, 0.065, 32), darkCastMat, [0, 0, 1.24], [Math.PI / 2, 0, 0]));

  // =========================================================================
  // 3. 6 FORGED ALUMINUM PISTONS & TITANIUM CONNECTING RODS
  // =========================================================================
  const pistonsGroup = new THREE.Group();
  const pistons: THREE.Group[] = [];
  root.add(pistonsGroup);

  for (let i = 0; i < 6; i++) {
    const pGroup = new THREE.Group();
    pGroup.position.set(0, 0.12, cylZ(i));
    // Forged piston crown with ring lands
    pGroup.add(makePart(new THREE.CylinderGeometry(0.125, 0.125, 0.14, 24), machinedAluMat, [0, 0.24, 0]));
    pGroup.add(makePart(new THREE.TorusGeometry(0.126, 0.008, 8, 24), bmwBlueAnodizedMat, [0, 0.27, 0], [Math.PI / 2, 0, 0]));
    pGroup.add(makePart(new THREE.TorusGeometry(0.126, 0.008, 8, 24), darkCastMat, [0, 0.23, 0], [Math.PI / 2, 0, 0]));
    // Forged H-beam connecting rod
    pGroup.add(makePart(new THREE.BoxGeometry(0.048, 0.36, 0.036), forgedSteelMat, [0, 0.04, 0]));
    pGroup.add(makePart(new THREE.TorusGeometry(0.056, 0.016, 10, 20), forgedSteelMat, [0, -0.14, 0]));
    pistonsGroup.add(pGroup);
    pistons.push(pGroup);
  }

  // =========================================================================
  // 4. CAST MAGNESIUM OIL PAN & BAFFLED SUMP (Bottom Drop)
  // =========================================================================
  const sumpGroup = new THREE.Group();
  root.add(sumpGroup);
  sumpGroup.add(makePart(new THREE.BoxGeometry(0.96, 0.22, 2.24), darkCastMat, [0, -0.52, 0]));
  sumpGroup.add(makePart(new THREE.BoxGeometry(0.92, 0.14, 1.38), darkCastMat, [0, -0.68, 0.32]));
  for (let f = -3; f <= 3; f++) {
    sumpGroup.add(makePart(new THREE.BoxGeometry(0.025, 0.06, 1.3), machinedAluMat, [f * 0.11, -0.77, 0.32]));
  }

  // =========================================================================
  // 5. 24-VALVE AlSi10Mg ALUMINUM CYLINDER HEAD
  // =========================================================================
  const headGroup = new THREE.Group();
  root.add(headGroup);
  headGroup.add(makePart(new THREE.BoxGeometry(0.96, 0.38, 2.3), machinedAluMat, [0, 0.57, 0]));
  // 24 valves visible underneath when exploded
  for (let i = 0; i < 6; i++) {
    const z = cylZ(i);
    for (const vx of [-0.14, 0.14]) {
      for (const vz of [-0.06, 0.06]) {
        headGroup.add(makePart(new THREE.CylinderGeometry(0.032, 0.042, 0.09, 12), forgedSteelMat, [vx, 0.36, z + vz]));
      }
    }
  }

  // =========================================================================
  // 6. DUAL OVERHEAD CAMSHAFTS (Intake & Exhaust with VALVETRONIC Lobes)
  // =========================================================================
  const camGroup = new THREE.Group();
  const camshafts: THREE.Group[] = [];
  root.add(camGroup);

  for (const cx of [-0.24, 0.24]) {
    const shaft = new THREE.Group();
    shaft.position.set(cx, 0.85, 0);
    shaft.add(makePart(new THREE.CylinderGeometry(0.036, 0.036, 2.18, 16), forgedSteelMat, [0, 0, 0], [Math.PI / 2, 0, 0]));
    // Precision cam sprocket gear at front
    shaft.add(makePart(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20), bmwBlueAnodizedMat, [0, 0, -1.11], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 6; i++) {
      const z = cylZ(i);
      for (const lobeOff of [-0.065, 0.065]) {
        const lobe = makePart(new THREE.CylinderGeometry(0.068, 0.068, 0.032, 12), machinedAluMat, [0, 0.02, z + lobeOff], [Math.PI / 2, 0, 0]);
        lobe.scale.set(1, 1, 1.38);
        shaft.add(lobe);
      }
    }
    camGroup.add(shaft);
    camshafts.push(shaft);
  }

  // =========================================================================
  // 7. VALVE COVER & 6 BMW IGNITION COIL PACKS
  // =========================================================================
  const valveCoverGroup = new THREE.Group();
  root.add(valveCoverGroup);
  valveCoverGroup.add(makePart(new THREE.BoxGeometry(0.84, 0.22, 2.24), darkCastMat, [0, 1.02, 0]));
  // Blue M anodized oil filler cap
  valveCoverGroup.add(makePart(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 16), bmwBlueAnodizedMat, [-0.24, 1.15, -0.82]));
  for (let i = 0; i < 6; i++) {
    valveCoverGroup.add(makePart(new THREE.BoxGeometry(0.12, 0.1, 0.14), bmwBlueAnodizedMat, [0, 1.15, cylZ(i)]));
    valveCoverGroup.add(makePart(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 12), machinedAluMat, [0, 1.18, cylZ(i)]));
    // 350-bar direct fuel injectors angled under intake flank
    valveCoverGroup.add(makePart(new THREE.CylinderGeometry(0.02, 0.015, 0.16, 10), machinedAluMat, [-0.24, 1.06, cylZ(i)], [0, 0, 0.35]));
  }
  // 350-bar High-Pressure Direct Injection Fuel Rail
  valveCoverGroup.add(makePart(new THREE.CylinderGeometry(0.024, 0.024, 1.92, 14), bmwBlueAnodizedMat, [-0.30, 1.08, 0], [Math.PI / 2, 0, 0]));

  // =========================================================================
  // 8. CARBON FIBER ENGINE SHROUD & ACOUSTIC COVER
  // =========================================================================
  const coverGroup = new THREE.Group();
  root.add(coverGroup);
  coverGroup.add(makePart(new THREE.BoxGeometry(0.92, 0.12, 2.02), carbonMat, [0, 1.24, -0.02]));
  // Crisp BMW tri-accent silver/blue top bars
  coverGroup.add(makePart(new THREE.BoxGeometry(0.06, 0.132, 1.68), bmwBlueAnodizedMat, [-0.28, 1.245, -0.04]));
  coverGroup.add(makePart(new THREE.BoxGeometry(0.06, 0.132, 1.68), machinedAluMat, [-0.2, 1.245, -0.04]));
  coverGroup.add(makePart(new THREE.BoxGeometry(0.24, 0.132, 0.06), bmwBlueAnodizedMat, [0.16, 1.245, -0.8]));

  // =========================================================================
  // 9. TWIN MONO-SCROLL TURBOCHARGERS & EXHAUST MANIFOLD (Right Flank)
  // =========================================================================
  const turboGroup = new THREE.Group();
  const turboWheels: THREE.Mesh[] = [];
  root.add(turboGroup);

  for (const tz of [-0.52, 0.52]) {
    // Cast tubular exhaust manifold runners (3 cylinders per mono-scroll bank)
    for (let r = -1; r <= 1; r++) {
      turboGroup.add(makePart(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 12), inconelMat, [0.58, 0.44, tz + r * 0.2], [0, 0, Math.PI / 2 - 0.25]));
    }
    // Compressor housing (cast aluminum snail)
    turboGroup.add(makePart(new THREE.TorusGeometry(0.18, 0.09, 14, 24), machinedAluMat, [0.84, 0.36, tz], [0, Math.PI / 2, 0]));
    // Turbine housing (Inconel high-temp dark steel)
    turboGroup.add(makePart(new THREE.TorusGeometry(0.16, 0.075, 14, 24), inconelMat, [0.84, 0.36, tz + 0.16], [0, Math.PI / 2, 0]));
    // Braided steel oil feed & return lines linking center housing to crankcase
    turboGroup.add(makePart(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 10), bmwBlueAnodizedMat, [0.64, 0.16, tz + 0.08], [0, 0, -0.58]));
    turboGroup.add(makePart(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 10), forgedSteelMat, [0.72, 0.08, tz + 0.08], [0, 0, 0.42]));
    // Spinning billet compressor impeller wheel
    const wheel = makePart(new THREE.CylinderGeometry(0.11, 0.05, 0.09, 10), bmwBlueAnodizedMat, [0.84, 0.36, tz - 0.09], [Math.PI / 2, 0, 0]);
    turboGroup.add(wheel);
    turboWheels.push(wheel);
  }

  // =========================================================================
  // 10. AIR-TO-WATER CHARGE COOLER & CARBON INTAKE PLENUM (Left Flank)
  // =========================================================================
  const intakeGroup = new THREE.Group();
  root.add(intakeGroup);
  intakeGroup.add(makePart(new THREE.BoxGeometry(0.46, 0.34, 1.98), aluminumBlockMat, [-0.68, 0.72, 0]));
  intakeGroup.add(makePart(new THREE.CylinderGeometry(0.12, 0.12, 0.72, 16), bmwBlueAnodizedMat, [-0.68, 0.92, -0.82], [0.4, 0, 0]));
  for (let i = 0; i < 6; i++) {
    intakeGroup.add(makePart(new THREE.CylinderGeometry(0.068, 0.068, 0.34, 14), machinedAluMat, [-0.46, 0.62, cylZ(i)], [0, 0, Math.PI / 2]));
  }

  // =========================================================================
  // EXPLODED BLUEPRINT LAYER SCHEDULE (Scroll-driven 0..1)
  // =========================================================================
  const assemblies: ExplodableAssembly[] = [
    {
      id: 'cover',
      label: 'Carbon Shroud',
      group: coverGroup,
      restOffset: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(0, 1.65, 0),
      startAt: 0.04,
      endAt: 0.34,
    },
    {
      id: 'valve_cover',
      label: 'Valve Cover & Coils',
      group: valveCoverGroup,
      restOffset: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(0, 1.12, 0),
      startAt: 0.16,
      endAt: 0.48,
    },
    {
      id: 'camshafts',
      label: 'DOHC Camshafts',
      group: camGroup,
      restOffset: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(0, 0.76, 0),
      startAt: 0.28,
      endAt: 0.6,
    },
    {
      id: 'intake',
      label: 'Charge Cooler & Plenum',
      group: intakeGroup,
      restOffset: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(-1.18, 0.28, 0),
      startAt: 0.22,
      endAt: 0.58,
    },
    {
      id: 'turbos',
      label: 'Twin Mono-Scroll Turbos',
      group: turboGroup,
      restOffset: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(1.18, 0.16, 0),
      startAt: 0.26,
      endAt: 0.64,
    },
    {
      id: 'head',
      label: '24-Valve Head',
      group: headGroup,
      restOffset: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(0, 0.44, 0),
      startAt: 0.4,
      endAt: 0.72,
    },
    {
      id: 'pistons',
      label: 'Forged Pistons',
      group: pistonsGroup,
      restOffset: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(0, -0.45, 0),
      startAt: 0.52,
      endAt: 0.85,
    },
    {
      id: 'crankshaft',
      label: 'Forged Crankshaft',
      group: crankGroup,
      restOffset: new THREE.Vector3(0, -0.26, 0),
      explodeOffset: new THREE.Vector3(0, -1.08, 0),
      startAt: 0.58,
      endAt: 0.9,
    },
    {
      id: 'sump',
      label: 'Magnesium Oil Pan',
      group: sumpGroup,
      restOffset: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(0, -1.28, 0),
      startAt: 0.5,
      endAt: 0.88,
    },
  ];

  // Crisp blueprint dashed-feeling vertical axis guide lines connecting exploded layers
  const linePos = new Float32Array([
    0, -1.9, 0, 0, 2.8, 0,
    -1.7, 0.7, 0, 1.9, 0.4, 0,
    0, -1.9, -0.85, 0, 2.4, -0.85,
    0, -1.9, 0.85, 0, 2.4, 0.85,
  ]);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const leaderMat = new THREE.LineBasicMaterial({
    color: 0x4d90e8,
    transparent: true,
    opacity: 0.0,
  });
  const leaderLines = new THREE.LineSegments(lineGeo, leaderMat);
  root.add(leaderLines);

  // Set initial resting offsets
  for (const a of assemblies) {
    a.group.position.copy(a.restOffset);
  }

  const setExplodeProgress = (progress01: number, dt: number) => {
    const p = THREE.MathUtils.clamp(progress01, 0, 1);
    const lambda = 7.5;
    for (const a of assemblies) {
      const local = THREE.MathUtils.clamp((p - a.startAt) / Math.max(0.01, a.endAt - a.startAt), 0, 1);
      const eased = local * local * (3 - 2 * local);
      const tx = THREE.MathUtils.lerp(a.restOffset.x, a.restOffset.x + a.explodeOffset.x, eased);
      const ty = THREE.MathUtils.lerp(a.restOffset.y, a.restOffset.y + a.explodeOffset.y, eased);
      const tz = THREE.MathUtils.lerp(a.restOffset.z, a.restOffset.z + a.explodeOffset.z, eased);
      a.group.position.x = THREE.MathUtils.damp(a.group.position.x, tx, lambda, dt);
      a.group.position.y = THREE.MathUtils.damp(a.group.position.y, ty, lambda, dt);
      a.group.position.z = THREE.MathUtils.damp(a.group.position.z, tz, lambda, dt);
    }
    leaderMat.opacity = THREE.MathUtils.clamp(p * 0.68, 0, 0.55);
  };

  const setBlueprintMode = (enabled: boolean) => {
    for (const w of wireOverlays) {
      w.visible = enabled;
    }
    for (const m of solidMaterials) {
      const std = m as THREE.MeshStandardMaterial;
      if (enabled) {
        std.transparent = true;
        std.opacity = 0.34;
        std.depthWrite = false;
      } else {
        std.transparent = false;
        std.opacity = 1.0;
        std.depthWrite = true;
      }
      std.needsUpdate = true;
    }
  };

  const animateInternals = (elapsed: number, dt: number) => {
    // Rotate crankshaft, camshafts (half speed!), and turbo compressor wheels
    const crankAngle = elapsed * 4.2;
    crankshaft.rotation.z = crankAngle;
    for (const c of camshafts) {
      c.rotation.z = crankAngle * 0.5;
    }
    for (const tw of turboWheels) {
      tw.rotation.y += dt * 16;
    }
    // Reciprocate 6 inline-6 pistons at realistic 120° phase firing order (1-5-3-6-2-4)
    const phases = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3, (4 * Math.PI) / 3, (2 * Math.PI) / 3, 0];
    for (let i = 0; i < 6; i++) {
      pistons[i].position.y = 0.12 + Math.sin(crankAngle + phases[i]) * 0.11;
    }
  };

  const dispose = () => {
    carbonMap.dispose();
    carbonBump.dispose();
    wireMat.dispose();
    leaderMat.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    assemblies,
    crankshaft,
    camshafts,
    pistons,
    turboWheels,
    leaderLines,
    setExplodeProgress,
    setBlueprintMode,
    animateInternals,
    dispose,
  };
}
