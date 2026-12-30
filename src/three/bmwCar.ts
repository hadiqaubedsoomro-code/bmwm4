import * as THREE from 'three';
import type { BmwPaintFinish } from '../types';
import {
  CockpitClusterCanvas,
  createBmwLogoTexture,
  createBrakeRotorTexture,
  createCarbonFiberTexture,
  createCarPaintFlakeTexture,
  createContactShadowTexture,
  createLeatherTexture,
  createStartButtonFaceTexture,
  createTireTreadTexture,
} from './textures';

/**
 * Pro-grade lofted procedural BMW M4 Competition (G82) Coupe.
 * Built from continuous compound-curved BufferGeometry cross-section stations
 * with verified outward-facing normals and watertight bumper fascias:
 *  - Widebody coke-bottle sculpted fenders with arched wheel-well cutouts & dark liners
 *  - Sharp BMW shoulder swage line & twin M4 hood power domes
 *  - Compound-curved front & rear bumper fascias (no protruding boxes!)
 *  - Iconic tall vertical G82 frameless twin kidney grille with horizontal M slats
 *  - Sleek curved double-bubble carbon fiber roof, swept A/B/C pillars & Hofmeister kink
 *  - Curved windshield, rear fastback glass & exact pillar-matched side windows
 *  - Swept-back Laser LED headlights with twin fiber-optic DRL blades & projector optics
 *  - 3D sculpted rear OLED blade taillights, carbon diffuser & staggered quad 100mm exhausts
 *  - LatheGeometry curved-sidewall tires & deep-concave open-barrel forged 826M Y-spoke rims
 *  - Detailed modern BMW cockpit with prominent steering wheel roundel, live curved iDrive
 *    screen, and recessed center-console Start/Stop engine switch socket.
 *
 * Coordinate convention: Forward = -Z, Rear = +Z, Driver (LHD) = -X, Ground = Y=0.
 */
export interface BmwCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  steeringWheel: THREE.Group;
  startButtonMesh: THREE.Group;
  startSocketAnchor: THREE.Object3D;
  cockpitCameraAnchor: THREE.Object3D;
  cockpitLookAnchor: THREE.Object3D;
  frontWheelPivots: THREE.Group[];
  wheelsSpin: THREE.Group[];
  rearWheelAnchors: THREE.Object3D[];
  exhaustAnchors: THREE.Object3D[];
  exhaustFlashes: THREE.Mesh[];
  headlightSpots: THREE.SpotLight[];
  drlMaterials: THREE.MeshStandardMaterial[];
  taillightMaterials: THREE.MeshStandardMaterial[];
  ambientLedMaterials: THREE.MeshStandardMaterial[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  clusterCanvas: CockpitClusterCanvas;
  setPaintFinish: (finish: BmwPaintFinish) => void;
  setHeadlights: (on: boolean) => void;
  setStartButtonProgress: (inserted01: number, pressed01: number, glow01: number) => void;
  setExhaustFlash: (intensity01: number) => void;
  setWheelSpinAndSteer: (spinDelta: number, steerRad: number) => void;
  setAmbientGlow: (intensity01: number) => void;
  setBrakeGlow: (intensity01: number) => void;
  dispose: () => void;
}

/** Smooth Gaussian bell helper for organic fender flares & power domes */
function bell(x: number, center: number, width: number): number {
  const d = (x - center) / width;
  return Math.exp(-d * d);
}

/** Smooth piecewise linear interpolator for automotive silhouette curves */
function evalProfile(z: number, pts: Array<[number, number]>): number {
  if (z <= pts[0][0]) return pts[0][1];
  if (z >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [z0, v0] = pts[i];
    const [z1, v1] = pts[i + 1];
    if (z >= z0 && z <= z1) {
      const t = (z - z0) / (z1 - z0);
      const s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return pts[pts.length - 1][1];
}

// Shared silhouette profile tables so fenders, bumpers, hood, trunk, and glass align tightly
const BASE_WIDTH_PTS: Array<[number, number]> = [
  [-2.38, 0.44],
  [-2.26, 0.72],
  [-2.04, 0.87],
  [-1.70, 0.92],
  [-1.42, 0.93], // front axle
  [-0.96, 0.89],
  [-0.30, 0.86], // sculpted coke-bottle waist tuck
  [0.45, 0.875],
  [1.05, 0.94],
  [1.42, 0.965], // aggressive rear haunch
  [1.82, 0.935],
  [2.16, 0.84],
  [2.36, 0.66],
];

const TOP_HEIGHT_PTS: Array<[number, number]> = [
  [-2.38, 0.62],
  [-2.24, 0.70],
  [-1.92, 0.77],
  [-1.42, 0.83],
  [-0.84, 0.88], // base of windshield
  [-0.25, 0.90],
  [0.65, 0.925],
  [1.38, 0.965], // rear fender hip peak
  [1.88, 0.945],
  [2.20, 0.925],
  [2.32, 0.89],
  [2.36, 0.76],
];

const BOTTOM_PTS: Array<[number, number]> = [
  [-2.38, 0.21],
  [-2.05, 0.20],
  [-0.90, 0.195],
  [0.90, 0.195],
  [2.05, 0.215],
  [2.36, 0.26],
];

/**
 * Generates a smooth lofted automotive body side & deck surface (`x >= 0`),
 * then mirrors with flipped winding for the left half (`x <= 0`).
 * Winding verified: (b - a) points +Y, (c - a) points +Z => (b-a) x (c-a) points +X (outward!).
 */
function buildLoftedBodyShell(): THREE.BufferGeometry {
  const zMin = -2.38;
  const zMax = 2.36;
  const numZ = 60;
  const zStations: number[] = [];
  for (let i = 0; i <= numZ; i++) {
    zStations.push(zMin + (i / numZ) * (zMax - zMin));
  }

  const numV = 14;
  const wheelFrontZ = -1.42;
  const wheelRearZ = 1.42;
  const archRadius = 0.415;
  const wheelCenterY = 0.345;

  const buildSide = (sideSign: 1 | -1): THREE.BufferGeometry => {
    const pos: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= numZ; iz++) {
      const z = zStations[iz];
      const baseW = evalProfile(z, BASE_WIDTH_PTS);
      const topY = evalProfile(z, TOP_HEIGHT_PTS);
      const botY = evalProfile(z, BOTTOM_PTS);

      // Widebody arched flare over front & rear wheels
      const fFlare = bell(z, wheelFrontZ, 0.38) * 0.048;
      const rFlare = bell(z, wheelRearZ, 0.44) * 0.068;
      const archFlare = fFlare + rFlare;

      // Semicircular wheel-arch cutout lifts bottom sill smoothly over tires
      let archCutY = botY;
      let isInArch = false;
      const df = Math.abs(z - wheelFrontZ);
      const dr = Math.abs(z - wheelRearZ);
      if (df < archRadius) {
        const archH = wheelCenterY + Math.sqrt(Math.max(0, archRadius * archRadius - df * df));
        if (archH > archCutY) {
          archCutY = archH;
          isInArch = true;
        }
      }
      if (dr < archRadius) {
        const archH = wheelCenterY + Math.sqrt(Math.max(0, archRadius * archRadius - dr * dr));
        if (archH > archCutY) {
          archCutY = archH;
          isInArch = true;
        }
      }

      for (let iv = 0; iv <= numV; iv++) {
        const v = iv / numV;
        let x: number;
        let y: number;

        if (v < 0.14) {
          // Underbody tuck / crisp wheel-arch return lip -> side skirt edge
          const t = v / 0.14;
          const lipDepth = isInArch ? 0.075 : 0.14;
          x = THREE.MathUtils.lerp(baseW - lipDepth, baseW + archFlare * 0.68, t);
          y = archCutY + t * 0.018;
        } else if (v < 0.48) {
          // Curved sculpted lower door / widebody fender flare bulge
          const t = (v - 0.14) / 0.34;
          const bulge = Math.sin(t * Math.PI) * (0.042 + archFlare * 0.72);
          x = baseW + bulge - t * 0.018;
          const midY = Math.max(archCutY + 0.045, THREE.MathUtils.lerp(botY, topY, 0.60));
          y = THREE.MathUtils.lerp(archCutY + 0.018, midY, t);
        } else if (v < 0.68) {
          // Crisp iconic BMW sculpted waist shoulder line (Hofmeister swage crease)
          const t = (v - 0.48) / 0.20;
          const crease = Math.sin(t * Math.PI) * 0.025;
          x = baseW + crease + archFlare * (1 - t) * 0.56 - t * 0.05;
          const midY = Math.max(archCutY + 0.045, THREE.MathUtils.lerp(botY, topY, 0.60));
          y = THREE.MathUtils.lerp(midY, topY - 0.052, t);
        } else if (v < 0.88) {
          // Rounded tumblehome shoulder rolling seamlessly inward to top fender crown
          const t = (v - 0.68) / 0.20;
          const tuck = t * t * 0.155;
          x = baseW - 0.05 - tuck;
          y = THREE.MathUtils.lerp(topY - 0.052, topY, t);
        } else {
          // Flat inner fender lip / trunk/hood shoulder flange (leaves cabin open)
          const t = (v - 0.88) / 0.12;
          const innerTarget =
            z < -0.82 || z > 1.38
              ? baseW - 0.285
              : baseW - 0.225;
          x = THREE.MathUtils.lerp(baseW - 0.205, innerTarget, t);
          y = topY + Math.sin(t * Math.PI) * 0.005;
        }

        // Taper nose/tail inward cleanly near bumper corners
        const noseTuck = z < -2.18 ? Math.pow((-2.18 - z) / 0.20, 1.45) * 0.055 : 0;
        const tailTuck = z > 2.20 ? Math.pow((z - 2.20) / 0.16, 1.45) * 0.045 : 0;
        pos.push(sideSign * Math.max(0.02, x - noseTuck - tailTuck), y, z);
      }
    }

    const row = numV + 1;
    for (let iz = 0; iz < numZ; iz++) {
      for (let iv = 0; iv < numV; iv++) {
        const a = iz * row + iv;
        const b = a + 1;
        const c = (iz + 1) * row + iv;
        const d = c + 1;
        if (sideSign > 0) {
          // (b - a) x (c - a) = (+Y) x (+Z) = +X outward normal!
          indices.push(a, b, c, b, d, c);
        } else {
          // Mirror flips X => flip winding so normal points -X outward!
          indices.push(a, c, b, b, c, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  const rGeo = buildSide(1);
  const lGeo = buildSide(-1);
  const rPos = rGeo.attributes.position.array as Float32Array;
  const lPos = lGeo.attributes.position.array as Float32Array;
  const mergedPos = new Float32Array(rPos.length + lPos.length);
  mergedPos.set(rPos, 0);
  mergedPos.set(lPos, rPos.length);

  const rIdx = rGeo.index!.array;
  const lIdx = lGeo.index!.array;
  const offset = rPos.length / 3;
  const mergedIdx = new Uint32Array(rIdx.length + lIdx.length);
  mergedIdx.set(rIdx, 0);
  for (let i = 0; i < lIdx.length; i++) {
    mergedIdx[rIdx.length + i] = lIdx[i] + offset;
  }

  rGeo.dispose();
  lGeo.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  merged.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
  merged.computeVertexNormals();
  return merged;
}

/**
 * Compound-curved front bumper fascia wrapping smoothly around the nose
 * from left corner (-X) to right corner (+X). Normal faces -Z (forward)!
 */
function buildCurvedFrontFascia(): THREE.BufferGeometry {
  const segX = 28;
  const segY = 12;
  const pos: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 bottom (y=0.21) .. 1 top (y=0.65)
    for (let ix = 0; ix <= segX; ix++) {
      const u = (ix / segX) * 2 - 1; // -1 .. +1
      const au = Math.abs(u);

      // Width tapers slightly at bottom splitter vs mid bumper
      const maxX = THREE.MathUtils.lerp(0.84, 0.72, Math.pow(v, 1.3));
      const x = u * maxX;

      // Aggressive swept-back shark-nose plan curve matching lofted side corners
      const zCurve = -2.38 + Math.pow(au, 2.05) * 0.255;
      // Upper nose leans subtly back into the hood; lower jaw pushes aggressively forward
      const sharkLean = v * v * 0.075 - (1 - v) * 0.025;
      // Slight sculpted recess around flanking bumper intakes (au in 0.45..0.82)
      const intakeRecess = bell(au, 0.64, 0.14) * bell(v, 0.34, 0.22) * 0.045;
      // Subtle lower chin protrusion
      const z = zCurve + sharkLean + intakeRecess;

      const y = THREE.MathUtils.lerp(0.21, 0.655, v) + Math.pow(au, 2) * 0.015 * v;
      pos.push(x, y, z);
    }
  }

  const row = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * row + ix;
      const b = a + 1; // +X
      const c = (iy + 1) * row + ix; // +Y
      const d = c + 1;
      // (c - a) x (b - a) = (+Y) x (+X) = -Z (forward outward!)
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Compound-curved rear bumper fascia wrapping cleanly between the widebody rear haunches.
 * Normal faces +Z (rearward outward)!
 */
function buildCurvedRearFascia(): THREE.BufferGeometry {
  const segX = 28;
  const segY = 12;
  const pos: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 bottom (y=0.26) .. 1 top (y=0.89)
    for (let ix = 0; ix <= segX; ix++) {
      const u = (ix / segX) * 2 - 1;
      const au = Math.abs(u);

      const maxX = THREE.MathUtils.lerp(0.84, 0.72, Math.pow(v, 1.4));
      const x = u * maxX;

      const zCurve = 2.385 - Math.pow(au, 2.0) * 0.22;
      // Slight sculpted tuck under taillight belt & protruding muscular bumper shelf
      const shelf = bell(v, 0.42, 0.20) * 0.035 - Math.pow(v, 2.2) * 0.045;
      const z = zCurve + shelf;
      const y = THREE.MathUtils.lerp(0.26, 0.90, v);
      pos.push(x, y, z);
    }
  }

  const row = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * row + ix;
      const b = a + 1; // +X
      const c = (iy + 1) * row + ix; // +Y
      const d = c + 1;
      // (b - a) x (c - a) = (+X) x (+Y) = +Z (rearward outward!)
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth compound-curved front hood blending seamlessly into twin M4 power domes & nose brow */
function buildSculptedHood(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.48, 1.56, 28, 28);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -0.74 .. +0.74
    const zLocal = pos.getZ(i); // -0.78 (nose) .. +0.78 (cowl)
    const zWorld = zLocal - 1.58; // -2.36 .. -0.80
    const zNorm = THREE.MathUtils.clamp((zLocal + 0.78) / 1.56, 0, 1); // 0 nose .. 1 cowl

    // Taper front hood width tightly into aggressive nose fascia
    const widthScale = THREE.MathUtils.lerp(0.68, 1.0, Math.pow(zNorm, 0.52));
    const nx = x * widthScale;

    const baseEdgeY = evalProfile(zWorld, [
      [-2.36, 0.65],
      [-2.18, 0.72],
      [-1.85, 0.785],
      [-1.40, 0.84],
      [-0.80, 0.895],
    ]);

    const xNorm = THREE.MathUtils.clamp(Math.abs(x) / 0.74, 0, 1);
    const crown = (1 - xNorm * xNorm) * 0.044 * (0.65 + 0.35 * Math.sin(zNorm * Math.PI));
    // Signature twin sculpted G82 M4 power domes flanking center crease
    const powerDome =
      (bell(Math.abs(nx), 0.25, 0.13) * 0.036 - bell(Math.abs(nx), 0.105, 0.038) * 0.015) *
      Math.sin(Math.pow(zNorm, 0.68) * Math.PI);
    // Aggressive shark-nose forward dip right above the kidney grille
    const noseLipDrop = zNorm < 0.22 ? -Math.pow((0.22 - zNorm) / 0.22, 2) * 0.068 : 0;

    pos.setXYZ(i, nx, baseEdgeY + crown + powerDome + noseLipDrop, zWorld);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Smooth compound-curved rear decklid tapering into integrated aggressive ducktail lip spoiler */
function buildSculptedTrunk(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.44, 0.98, 22, 18);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const zLocal = pos.getZ(i); // -0.49 .. +0.49
    const zWorld = zLocal + 1.84; // 1.35 .. 2.33
    const zNorm = THREE.MathUtils.clamp((zLocal + 0.49) / 0.98, 0, 1);

    const widthScale = THREE.MathUtils.lerp(1.0, 0.76, Math.pow(zNorm, 1.35));
    const nx = x * widthScale;
    const xNorm = THREE.MathUtils.clamp(Math.abs(x) / 0.72, 0, 1);

    const crown = (1 - xNorm * xNorm) * 0.038;
    const ducktail = zNorm > 0.70 ? Math.pow((zNorm - 0.70) / 0.30, 1.75) * 0.072 * (1 - xNorm * 0.35) : 0;
    const baseEdgeY = THREE.MathUtils.lerp(0.952, 0.898, zNorm);

    pos.setXYZ(i, nx, baseEdgeY + crown + ducktail, zWorld);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Signature double-bubble BMW M carbon fiber roof panel */
function buildDoubleBubbleRoof(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.24, 1.56, 24, 20);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const zLocal = pos.getZ(i);
    const zWorld = zLocal + 0.24; // -0.54 (windshield top) .. +1.02 (rear glass top)
    const zNorm = THREE.MathUtils.clamp((zLocal + 0.78) / 1.56, 0, 1);

    const wScale = THREE.MathUtils.lerp(0.96, 0.92, zNorm);
    const nx = x * wScale;
    const xNorm = THREE.MathUtils.clamp(Math.abs(x) / 0.62, 0, 1);

    const archZ = Math.sin(zNorm * Math.PI) * 0.055 - (zNorm > 0.55 ? Math.pow((zNorm - 0.55) / 0.45, 2) * 0.072 : 0);
    const bubble = bell(Math.abs(nx), 0.28, 0.16) * 0.02 * Math.sin(zNorm * Math.PI);
    const sideDrop = -Math.pow(xNorm, 2.2) * 0.048;

    pos.setXYZ(i, nx, 1.335 + archZ + bubble + sideDrop, zWorld);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Curved windshield or rear fastback glass matching exact pillar sweep */
function buildCurvedGlass(widthTop: number, widthBot: number, zTop: number, yTop: number, zBot: number, yBot: number, bow: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 20, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) * 2; // -1 .. +1
    const v = pos.getY(i) + 0.5; // 0 (bottom) .. 1 (top)
    const w = THREE.MathUtils.lerp(widthBot, widthTop, v) * 0.5;
    const x = u * w;
    const zBase = THREE.MathUtils.lerp(zBot, zTop, v);
    const yBase = THREE.MathUtils.lerp(yBot, yTop, v);
    const curveZ = -(1 - u * u) * bow;
    pos.setXYZ(i, x, yBase + Math.sin(v * Math.PI) * 0.018, zBase + curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an exact pillar-to-sill side glass pane with curved tumblehome & Hofmeister kink
 * so side windows NEVER stick out past the beltline or leave rear quarter gaps!
 */
function buildExactSideWindow(sideSign: 1 | -1): THREE.BufferGeometry {
  const topCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sideSign * 0.59, 1.285, -0.50),
    new THREE.Vector3(sideSign * 0.58, 1.325, 0.24),
    new THREE.Vector3(sideSign * 0.585, 1.275, 0.96),
    new THREE.Vector3(sideSign * 0.685, 1.07, 1.34),
  ]);

  const botCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sideSign * 0.72, 0.895, -0.92),
    new THREE.Vector3(sideSign * 0.715, 0.905, 0.05),
    new THREE.Vector3(sideSign * 0.73, 0.925, 0.85),
    new THREE.Vector3(sideSign * 0.725, 0.945, 1.48),
  ]);

  const segU = 22;
  const segV = 8;
  const pos: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const bowOut = Math.sin(v * Math.PI) * 0.022;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const pBot = botCurve.getPoint(u);
      const pTop = topCurve.getPoint(u);
      const x = THREE.MathUtils.lerp(pBot.x, pTop.x, v) + sideSign * bowOut;
      const y = THREE.MathUtils.lerp(pBot.y, pTop.y, v);
      const z = THREE.MathUtils.lerp(pBot.z, pTop.z, v);
      pos.push(x, y, z);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = (iv + 1) * row + iu;
      const d = c + 1;
      if (sideSign > 0) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Low-profile realistic curved-sidewall sport tire built with LatheGeometry */
function buildSportTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const rimR = radius * 0.725;
  const hw = width * 0.5;
  const pts = [
    new THREE.Vector2(rimR, -hw * 0.92),
    new THREE.Vector2(rimR + 0.025, -hw * 0.99), // curved lower sidewall bulge
    new THREE.Vector2(radius - 0.028, -hw), // shoulder curve
    new THREE.Vector2(radius, -hw * 0.84), // outer tread edge
    new THREE.Vector2(radius, hw * 0.84),
    new THREE.Vector2(radius - 0.028, hw),
    new THREE.Vector2(rimR + 0.025, hw * 0.99),
    new THREE.Vector2(rimR, hw * 0.92),
  ];
  const geo = new THREE.LatheGeometry(pts, 44);
  geo.rotateZ(Math.PI / 2); // Align wheel axis along X
  geo.computeVertexNormals();
  return geo;
}

export function buildBmwCar(initialPaint: BmwPaintFinish): BmwCarRig {
  const root = new THREE.Group();
  root.name = 'bmw_m4_g82_root';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bmw_body_suspended';
  root.add(bodyGroup);

  // --- Textures ---
  const bmwLogoTex = createBmwLogoTexture(512);
  const startFaceTex = createStartButtonFaceTexture(512);
  const { map: carbonMap, bumpMap: carbonBump } = createCarbonFiberTexture();
  const { map: leatherMap, bumpMap: leatherBump } = createLeatherTexture();
  const paintFlakeTex = createCarPaintFlakeTexture();
  const brakeRotorTex = createBrakeRotorTexture();
  const tireTreadTex = createTireTreadTexture();
  const shadowTex = createContactShadowTexture();
  const clusterCanvas = new CockpitClusterCanvas();

  // --- Ultra-Realistic PBR Automotive Materials ---
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialPaint.hex),
    bumpMap: paintFlakeTex,
    bumpScale: 0.0012,
    metalness: initialPaint.metalness,
    roughness: initialPaint.roughness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.026,
    iridescence: 0.12,
    iridescenceIOR: 1.32,
    reflectivity: 1.0,
    envMapIntensity: 1.9,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: carbonMap,
    bumpMap: carbonBump,
    bumpScale: 0.009,
    metalness: 0.42,
    roughness: 0.24,
    clearcoat: 0.96,
    clearcoatRoughness: 0.06,
  });

  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x06080b,
    metalness: 0.56,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });

  const darkLinerMat = new THREE.MeshStandardMaterial({
    color: 0x07090c,
    metalness: 0.08,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });

  const satinSilverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.96,
    roughness: 0.16,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf6f9fc,
    metalness: 0.99,
    roughness: 0.05,
  });

  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x151921,
    metalness: 0.92,
    roughness: 0.22,
    side: THREE.DoubleSide,
  });

  const caliperBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c69d4,
    metalness: 0.78,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leatherMap,
    bumpMap: leatherBump,
    bumpScale: 0.006,
    metalness: 0.08,
    roughness: 0.66,
  });

  const leatherAccentMat = new THREE.MeshStandardMaterial({
    color: 0x1c212a,
    bumpMap: leatherBump,
    bumpScale: 0.004,
    metalness: 0.1,
    roughness: 0.58,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x08101c,
    metalness: 0.12,
    roughness: 0.04,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.95,
  });

  const windshieldMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c1624,
    metalness: 0.08,
    roughness: 0.03,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.75,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe6f2ff,
    emissiveIntensity: 3.8,
    roughness: 0.08,
  });

  const drlBlueMat = new THREE.MeshStandardMaterial({
    color: 0x5ca4ff,
    emissive: 0x1c69d4,
    emissiveIntensity: 3.0,
    roughness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdbe8ff,
    emissive: 0x1c69d4,
    emissiveIntensity: 2.1,
    roughness: 0.1,
  });

  const taillightCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 2.8,
    roughness: 0.08,
  });

  const ambientLedMat = new THREE.MeshStandardMaterial({
    color: 0x1c69d4,
    emissive: 0x1c69d4,
    emissiveIntensity: 0.18,
    roughness: 0.2,
  });

  const bmwLogoMat = new THREE.MeshPhysicalMaterial({
    map: bmwLogoTex,
    roughness: 0.14,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  // Soft ground contact shadow directly under car
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.68, 5.65),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // =========================================================================
  // 1. COMPOUND-CURVED LOFTED G82 BMW M4 BODY SHELL & WATERTIGHT FASCIAS
  // =========================================================================
  const bodyShell = new THREE.Mesh(buildLoftedBodyShell(), paintMaterial);
  bodyShell.castShadow = true;
  bodyShell.receiveShadow = true;
  bodyGroup.add(bodyShell);

  const hoodMesh = new THREE.Mesh(buildSculptedHood(), paintMaterial);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  bodyGroup.add(hoodMesh);

  const trunkMesh = new THREE.Mesh(buildSculptedTrunk(), paintMaterial);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  bodyGroup.add(trunkMesh);

  const frontFascia = new THREE.Mesh(buildCurvedFrontFascia(), paintMaterial);
  frontFascia.castShadow = true;
  frontFascia.receiveShadow = true;
  bodyGroup.add(frontFascia);

  const rearFascia = new THREE.Mesh(buildCurvedRearFascia(), paintMaterial);
  rearFascia.castShadow = true;
  rearFascia.receiveShadow = true;
  bodyGroup.add(rearFascia);

  // Dark inner flat underbody pan & properly oriented top-arching wheel-well liners
  const underPan = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.07, 4.38), darkLinerMat);
  underPan.position.set(0, 0.2, 0);
  underPan.castShadow = true;
  bodyGroup.add(underPan);

  const wheelLinerGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.36, 26, 1, true, 0, Math.PI);
  // rotateZ(PI/2) aligns cylinder axis along X and places the semicircular arc strictly over +Y (TOP of wheel)!
  wheelLinerGeo.rotateZ(Math.PI / 2);

  for (const wz of [-1.42, 1.42]) {
    for (const side of [-1, 1]) {
      const wellLiner = new THREE.Mesh(wheelLinerGeo, darkLinerMat);
      wellLiner.position.set(side * 0.78, 0.345, wz);
      bodyGroup.add(wellLiner);

      // Inner wheelhouse wall so you never see through the engine bay or trunk
      const wellBack = new THREE.Mesh(new THREE.CircleGeometry(0.41, 22), darkLinerMat);
      wellBack.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      wellBack.position.set(side * 0.60, 0.345, wz);
      bodyGroup.add(wellBack);
    }
  }

  // Sculpted subtle door seam cutlines & M4 front fender aero breather gills
  for (const side of [-1, 1]) {
    // Crisp door shutlines
    const frontSeam = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.56, 0.008), glossBlackMat);
    frontSeam.position.set(side * 0.892, 0.56, -0.78);
    bodyGroup.add(frontSeam);
    const rearSeam = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.58, 0.008), glossBlackMat);
    rearSeam.position.set(side * 0.898, 0.57, 0.52);
    bodyGroup.add(rearSeam);

    // Carbon side skirt aero blades + vertical rear winglet
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.036, 1.98), carbonMat);
    skirt.position.set(side * 0.905, 0.21, 0);
    skirt.castShadow = true;
    bodyGroup.add(skirt);

    const skirtWing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.16), carbonMat);
    skirtWing.position.set(side * 0.935, 0.245, 0.90);
    bodyGroup.add(skirtWing);

    // Side M fender aero breather gill with Bavarian blue accent blade
    const gillHousing = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.185, 0.15), glossBlackMat);
    gillHousing.position.set(side * 0.922, 0.57, -0.84);
    bodyGroup.add(gillHousing);
    const gillBlue = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.185, 0.016), caliperBlueMat);
    gillBlue.position.set(side * 0.924, 0.57, -0.875);
    bodyGroup.add(gillBlue);
  }

  // Curved aggressive front carbon splitter lip
  const splitterShape = new THREE.Shape();
  splitterShape.moveTo(-0.88, 0.15);
  splitterShape.quadraticCurveTo(-0.70, -0.15, 0, -0.20);
  splitterShape.quadraticCurveTo(0.70, -0.15, 0.88, 0.15);
  splitterShape.lineTo(0.82, 0.24);
  splitterShape.lineTo(-0.82, 0.24);
  splitterShape.closePath();
  const splitterGeo = new THREE.ExtrudeGeometry(splitterShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  splitterGeo.rotateX(Math.PI / 2);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.215, -2.26);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  // Sculpted multi-fin rear carbon diffuser
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.175, 0.16), carbonMat);
  diffuser.position.set(0, 0.30, 2.30);
  bodyGroup.add(diffuser);
  for (const fx of [-0.52, -0.22, 0.22, 0.52]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.165, 0.16), glossBlackMat);
    fin.position.set(fx, 0.295, 2.375);
    bodyGroup.add(fin);
  }

  // Rear license plate recess bar for authentic G82 silhouette
  const plateRecess = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.125, 0.02), glossBlackMat);
  plateRecess.position.set(0, 0.62, 2.405);
  bodyGroup.add(plateRecess);

  // Quad 100mm Double-Wall Chrome M Exhaust Tips + Upshift Backfire Flash
  const exhaustAnchors: THREE.Object3D[] = [];
  const exhaustFlashes: THREE.Mesh[] = [];
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xbfe3ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const ex of [-0.54, -0.395, 0.395, 0.54]) {
    const outerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.22, 24), chromeMat);
    outerPipe.rotation.x = Math.PI / 2;
    outerPipe.position.set(ex, 0.29, 2.385);
    bodyGroup.add(outerPipe);
    const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.23, 20), darkLinerMat);
    innerCore.rotation.x = Math.PI / 2;
    innerCore.position.set(ex, 0.29, 2.392);
    bodyGroup.add(innerCore);

    const anchor = new THREE.Object3D();
    anchor.position.set(ex, 0.29, 2.48);
    bodyGroup.add(anchor);
    exhaustAnchors.push(anchor);

    const flash = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.36, 12), flashMat);
    flash.rotation.x = Math.PI / 2;
    flash.position.set(ex, 0.29, 2.60);
    bodyGroup.add(flash);
    exhaustFlashes.push(flash);
  }

  // Aggressive Carbon Fiber Ducktail Lip Spoiler (rear edge tilted UP via -X rotation!)
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.044, 0.145), carbonMat);
  spoiler.position.set(0, 0.968, 2.265);
  spoiler.rotation.x = -0.30;
  spoiler.castShadow = true;
  bodyGroup.add(spoiler);

  // =========================================================================
  // 2. ICONIC TALL FRAMELESS G82 VERTICAL TWIN KIDNEY GRILLE & AIR CURTAINS
  // =========================================================================
  const grilleGroup = new THREE.Group();
  grilleGroup.position.set(0, 0.455, -2.375);
  grilleGroup.rotation.x = -0.10; // Swept subtly back along shark-nose plane
  bodyGroup.add(grilleGroup);

  for (const side of [-1, 1]) {
    // Tall vertical BMW kidney aperture frame
    const kShape = new THREE.Shape();
    kShape.moveTo(0.015, -0.215);
    kShape.lineTo(0.225, -0.195);
    kShape.quadraticCurveTo(0.305, 0, 0.27, 0.175);
    kShape.quadraticCurveTo(0.175, 0.23, 0.035, 0.20);
    kShape.closePath();

    const frameGeo = new THREE.ExtrudeGeometry(kShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 3,
    });
    if (side < 0) frameGeo.scale(-1, 1, 1);
    const frameMesh = new THREE.Mesh(frameGeo, glossBlackMat);
    frameMesh.position.set(side * 0.018, 0, -0.025);
    grilleGroup.add(frameMesh);

    // Bold horizontal M4 double-bar slats
    for (let s = -3; s <= 3; s++) {
      const slatW = s < -2 || s > 2 ? 0.205 : 0.248;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(slatW, 0.018, 0.042), darkAlloyMat);
      slat.position.set(side * 0.158, s * 0.052, 0.026);
      grilleGroup.add(slat);

      // Machined silver razor edge highlight for crisp HDR glint
      const glint = new THREE.Mesh(new THREE.BoxGeometry(slatW * 0.92, 0.004, 0.01), satinSilverMat);
      glint.position.set(side * 0.158, s * 0.052 + 0.009, 0.044);
      grilleGroup.add(glint);
    }

    // Deep curved bumper intake air curtains flanking the twin kidneys
    const airCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.27, 0.09), glossBlackMat);
    airCurtain.position.set(side * 0.56, -0.075, 0.088);
    airCurtain.rotation.y = side * 0.34;
    grilleGroup.add(airCurtain);

    const curtainBlade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.25, 0.105), carbonMat);
    curtainBlade.position.set(side * 0.52, -0.075, 0.082);
    curtainBlade.rotation.y = side * 0.34;
    grilleGroup.add(curtainBlade);

    // Thin horizontal splitter vane inside side intake
    const intakeVane = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.016, 0.085), darkAlloyMat);
    intakeVane.position.set(side * 0.56, -0.085, 0.076);
    intakeVane.rotation.y = side * 0.34;
    grilleGroup.add(intakeVane);
  }

  // Lower central front radiator mouth
  const lowerMouth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.075, 0.04), glossBlackMat);
  lowerMouth.position.set(0, 0.255, -2.385);
  bodyGroup.add(lowerMouth);

  // =========================================================================
  // 3. CURVED LASER LED ANGEL-EYE HEADLIGHTS & SCULPTED OLED TAILLIGHTS
  // =========================================================================
  const headlightSpots: THREE.SpotLight[] = [];
  for (const side of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.57, 0.67, -2.215);
    hlGroup.rotation.y = side * 0.36;
    hlGroup.rotation.x = 0.07;
    bodyGroup.add(hlGroup);

    // Recessed smoked housing
    hlGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.098, 0.15), glossBlackMat));

    // Twin sleek swept L-shaped fiber-optic Angel-Eye DRL blades + blue laser bars
    for (const off of [-0.10, 0.095]) {
      const horiz = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.017, 0.025), drlMat);
      horiz.position.set(off, -0.026, -0.074);
      hlGroup.add(horiz);

      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.058, 0.025), drlMat);
      hook.position.set(off + side * 0.068, 0.0, -0.074);
      hook.rotation.z = side * -0.18;
      hlGroup.add(hook);

      const laserAccent = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.016, 0.028), drlBlueMat);
      laserAccent.position.set(off - side * 0.015, 0.016, -0.070);
      hlGroup.add(laserAccent);

      const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.004, 10, 20), chromeMat);
      lensRing.position.set(off - side * 0.015, 0.008, -0.076);
      hlGroup.add(lensRing);
    }

    // Optical clear polycarbonate lens cover
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.455, 0.102, 0.016), windshieldMat);
    lens.position.set(0, 0, -0.08);
    hlGroup.add(lens);

    const spot = new THREE.SpotLight(0xdcebff, 26, 48, Math.PI / 5.0, 0.55, 1.35);
    spot.position.set(side * 0.60, 0.68, -2.35);
    const target = new THREE.Object3D();
    target.position.set(side * 0.85, -0.2, -28);
    bodyGroup.add(target);
    spot.target = target;
    bodyGroup.add(spot);
    headlightSpots.push(spot);
  }

  // Sculpted 3D OLED Rear Blade Taillights (strict BMW logo colors: icy white & Bavarian blue)
  for (const side of [-1, 1]) {
    const tlGroup = new THREE.Group();
    tlGroup.position.set(side * 0.54, 0.785, 2.30);
    tlGroup.rotation.y = -side * 0.24;
    bodyGroup.add(tlGroup);

    tlGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.11, 0.10), glossBlackMat));

    const lBottom = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.022, 0.028), taillightMat);
    lBottom.position.set(0, -0.022, 0.048);
    tlGroup.add(lBottom);
    const lHook = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.075, 0.028), taillightMat);
    lHook.position.set(side * 0.22, 0.012, 0.048);
    tlGroup.add(lHook);

    const innerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.013, 0.032), taillightCoreMat);
    innerBlade.position.set(side * 0.04, 0.014, 0.052);
    tlGroup.add(innerBlade);

    // Clear smoked outer tail cover
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.555, 0.114, 0.012), glassMat);
    cover.position.set(0, 0, 0.056);
    tlGroup.add(cover);
  }

  // BMW Roundel Emblems (Hood Nose tilted forward along shark-nose slope + Rear Trunk Deck)
  const hoodEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.012, 36), bmwLogoMat);
  hoodEmblem.position.set(0, 0.696, -2.23);
  hoodEmblem.rotation.x = -0.34;
  bodyGroup.add(hoodEmblem);

  const trunkEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 36), bmwLogoMat);
  trunkEmblem.position.set(0, 0.815, 2.382);
  trunkEmblem.rotation.x = Math.PI / 2 - 0.14;
  bodyGroup.add(trunkEmblem);

  // =========================================================================
  // 4. SEAMLESS DOUBLE-BUBBLE CARBON ROOF, SWEEPING PILLARS & CURVED GLASS
  // =========================================================================
  const roofPanel = new THREE.Mesh(buildDoubleBubbleRoof(), carbonMat);
  roofPanel.castShadow = true;
  roofPanel.receiveShadow = true;
  bodyGroup.add(roofPanel);

  // Sculpted shark-fin roof antenna
  const sharkFin = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 4), glossBlackMat);
  sharkFin.scale.set(0.52, 1, 2.2);
  sharkFin.rotation.x = -0.35;
  sharkFin.position.set(0, 1.355, 0.82);
  bodyGroup.add(sharkFin);

  // Curved compound front windshield & sweeping rear fastback glass
  const windshield = new THREE.Mesh(buildCurvedGlass(1.18, 1.42, -0.52, 1.29, -0.96, 0.89, 0.095), windshieldMat);
  windshield.renderOrder = 3;
  bodyGroup.add(windshield);

  const rearGlass = new THREE.Mesh(buildCurvedGlass(1.14, 1.36, 0.99, 1.28, 1.56, 0.945, -0.075), glassMat);
  rearGlass.renderOrder = 2;
  bodyGroup.add(rearGlass);

  // Sweeping A-Pillars, B-Pillars, Fastback C-Pillars (Hofmeister Kink!) & Teardrop M Mirrors
  for (const side of [-1, 1]) {
    // Sleek A-Pillar tube following windshield curve
    const aCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.72, 0.89, -0.94),
      new THREE.Vector3(side * 0.65, 1.12, -0.71),
      new THREE.Vector3(side * 0.59, 1.29, -0.50),
    ]);
    const aPillar = new THREE.Mesh(new THREE.TubeGeometry(aCurve, 16, 0.035, 8, false), glossBlackMat);
    aPillar.castShadow = true;
    bodyGroup.add(aPillar);

    // Flush gloss-black B-Pillar divider separating door glass from rear quarter glass
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.725, 0.915, 0.44),
      new THREE.Vector3(side * 0.655, 1.12, 0.47),
      new THREE.Vector3(side * 0.595, 1.315, 0.50),
    ]);
    const bPillar = new THREE.Mesh(new THREE.TubeGeometry(bCurve, 10, 0.022, 6, false), glossBlackMat);
    bodyGroup.add(bPillar);

    // Roof arch side rail running smoothly into fastback C-pillar
    const cCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.59, 1.29, -0.50),
      new THREE.Vector3(side * 0.58, 1.335, 0.25),
      new THREE.Vector3(side * 0.58, 1.285, 0.98),
      new THREE.Vector3(side * 0.70, 1.07, 1.36),
      new THREE.Vector3(side * 0.74, 0.94, 1.56),
    ]);
    const cPillar = new THREE.Mesh(new THREE.TubeGeometry(cCurve, 26, 0.044, 10, false), paintMaterial);
    cPillar.castShadow = true;
    bodyGroup.add(cPillar);

    // Lower black Shadowline window trim sill
    const sillCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.725, 0.895, -0.92),
      new THREE.Vector3(side * 0.725, 0.905, 0.05),
      new THREE.Vector3(side * 0.74, 0.925, 0.85),
      new THREE.Vector3(side * 0.735, 0.945, 1.52),
    ]);
    const sill = new THREE.Mesh(new THREE.TubeGeometry(sillCurve, 18, 0.015, 6, false), glossBlackMat);
    bodyGroup.add(sill);

    // Exact pillar-to-sill curved side window glass panel
    const sideWin = new THREE.Mesh(buildExactSideWindow(side as 1 | -1), glassMat);
    sideWin.renderOrder = 2;
    bodyGroup.add(sideWin);

    // Signature Twin-Stalk Aerodynamic M Carbon Side Mirror
    const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.055), glossBlackMat);
    mirrorStem.position.set(side * 0.84, 0.93, -0.62);
    bodyGroup.add(mirrorStem);
    const mirrorCap = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 14), carbonMat);
    mirrorCap.scale.set(1.38, 0.66, 0.94);
    mirrorCap.position.set(side * 0.955, 0.96, -0.59);
    mirrorCap.castShadow = true;
    bodyGroup.add(mirrorCap);

    // Flush sculpted door handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.175), glossBlackMat);
    handle.position.set(side * 0.892, 0.78, 0.24);
    bodyGroup.add(handle);
  }

  // =========================================================================
  // 5. LATHE-CURVED TIRES & DEEP CONCAVE OPEN-BARREL FORGED 826M WHEELS
  // =========================================================================
  const wheelRadius = 0.345;
  const wheelWidth = 0.275;
  const tireGeo = buildSportTireGeometry(wheelRadius, wheelWidth);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f1114,
    bumpMap: tireTreadTex,
    bumpScale: 0.028,
    metalness: 0.05,
    roughness: 0.86,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: brakeRotorTex,
    bumpMap: brakeRotorTex,
    bumpScale: 0.018,
    metalness: 0.94,
    roughness: 0.26,
  });

  const wheelPositions: Array<{ x: number; z: number; front: boolean }> = [
    { x: -0.84, z: -1.42, front: true },
    { x: 0.84, z: -1.42, front: true },
    { x: -0.87, z: 1.42, front: false },
    { x: 0.87, z: 1.42, front: false },
  ];

  const frontWheelPivots: THREE.Group[] = [];
  const wheelsSpin: THREE.Group[] = [];
  const rearWheelAnchors: THREE.Object3D[] = [];

  for (const wp of wheelPositions) {
    const outSign = wp.x > 0 ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelRadius, wp.z);
    root.add(pivot);
    if (wp.front) frontWheelPivots.push(pivot);

    // Massive sculpted curved 6-piston BMW Blue M Brake Caliper (inboard-mounted)
    const caliper = new THREE.Mesh(
      new THREE.TorusGeometry(wheelRadius * 0.56, 0.044, 10, 14, Math.PI * 0.36),
      caliperBlueMat
    );
    caliper.rotation.y = Math.PI / 2;
    caliper.rotation.x = wp.front ? Math.PI * 0.82 : Math.PI * 1.82;
    caliper.position.x = outSign * 0.052;
    pivot.add(caliper);

    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);
    wheelsSpin.push(spinGroup);

    // Curved-sidewall LatheGeometry tire
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinGroup.add(tire);

    // Outer forged machined rim flange
    const lip = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius * 0.725, 0.015, 14, 40), chromeMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = outSign * (wheelWidth * 0.45);
    spinGroup.add(lip);

    // OPEN-ENDED deep glossy-black inner barrel (reveals cross-drilled rotor & blue M caliper!)
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.71, wheelRadius * 0.71, wheelWidth * 0.86, 36, 1, true),
      darkAlloyMat
    );
    barrel.rotation.z = Math.PI / 2;
    spinGroup.add(barrel);

    // Cross-drilled floating steel brake rotor
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.58, wheelRadius * 0.58, 0.032, 32),
      rotorMat
    );
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = outSign * 0.035;
    spinGroup.add(rotor);

    // Concave Forged 826M Split-Y-Spoke Design (10 angled Y-branches sweeping outward)
    for (let s = 0; s < 10; s++) {
      const baseAngle = (s / 10) * Math.PI * 2;
      for (const branch of [-1, 1]) {
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(0.017, wheelRadius * 0.45, 0.018),
          s % 2 === 0 ? satinSilverMat : darkAlloyMat
        );
        const midR = wheelRadius * 0.46;
        const angle = baseAngle + branch * 0.095;
        spoke.position.set(
          outSign * (wheelWidth * 0.34 + 0.022),
          Math.cos(angle) * midR,
          Math.sin(angle) * midR
        );
        spoke.rotation.x = angle + branch * 0.22;
        spoke.rotation.z = -outSign * 0.14;
        spinGroup.add(spoke);
      }
    }

    // Center hub + BMW Roundel floating center cap
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.055, 24), darkAlloyMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.x = outSign * (wheelWidth * 0.28);
    spinGroup.add(hub);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 28), bmwLogoMat);
    cap.rotation.z = outSign > 0 ? -Math.PI / 2 : Math.PI / 2;
    cap.position.x = outSign * (wheelWidth * 0.315);
    spinGroup.add(cap);

    if (!wp.front) {
      const anchor = new THREE.Object3D();
      anchor.position.set(wp.x, 0.04, wp.z + 0.12);
      root.add(anchor);
      rearWheelAnchors.push(anchor);
    }
  }

  // =========================================================================
  // 6. DETAILED BMW MODERN INTERIOR COCKPIT (With Roundel Steering & Start Button)
  // =========================================================================
  const interior = new THREE.Group();
  interior.name = 'bmw_cockpit_interior';
  bodyGroup.add(interior);

  const dashMain = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.23, 0.56), leatherMat);
  dashMain.position.set(0, 0.84, -0.56);
  interior.add(dashMain);

  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.22, 0.34), leatherAccentMat);
  dashLower.position.set(0, 0.64, -0.48);
  interior.add(dashLower);

  const dashCarbon = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.068, 0.04), carbonMat);
  dashCarbon.position.set(0, 0.82, -0.27);
  interior.add(dashCarbon);

  const dashLed = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.011, 0.018), ambientLedMat);
  dashLed.position.set(0, 0.778, -0.26);
  interior.add(dashLed);

  for (const side of [-1, 1]) {
    const doorLed = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.92), ambientLedMat);
    doorLed.position.set(side * 0.66, 0.77, 0.14);
    interior.add(doorLed);
  }

  // Panoramic Curved BMW iDrive Dual Display Screen
  const displayFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.23, 0.025), glossBlackMat);
  displayFrame.position.set(-0.08, 0.97, -0.34);
  displayFrame.rotation.y = -0.1;
  displayFrame.rotation.x = -0.06;
  interior.add(displayFrame);

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.81, 0.205),
    new THREE.MeshBasicMaterial({ map: clusterCanvas.texture })
  );
  screenMesh.position.set(0, 0, 0.014);
  displayFrame.add(screenMesh);

  for (const vx of [-0.08, 0.08, -0.58, 0.56]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.042, 0.025), glossBlackMat);
    vent.position.set(vx, 0.82, -0.252);
    interior.add(vent);
    const ventTrim = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.008, 0.028), satinSilverMat);
    ventTrim.position.set(vx, 0.82, -0.248);
    interior.add(ventTrim);
  }

  // Center Console Tunnel & Crystal Gear Selector
  const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 1.18), leatherMat);
  consoleBase.position.set(0, 0.52, 0.16);
  interior.add(consoleBase);
  const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.96), carbonMat);
  consoleTop.position.set(0, 0.695, 0.08);
  interior.add(consoleTop);

  const gearStalk = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.085), glossBlackMat);
  gearStalk.position.set(0.03, 0.75, 0.04);
  gearStalk.rotation.x = 0.18;
  interior.add(gearStalk);
  const gearCrown = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.04, 0.07), chromeMat);
  gearCrown.position.set(0.03, 0.81, 0.055);
  interior.add(gearCrown);

  const iDriveRing = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.022, 24), satinSilverMat);
  iDriveRing.position.set(-0.045, 0.715, 0.17);
  interior.add(iDriveRing);
  const iDriveCap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.026, 24), glossBlackMat);
  iDriveCap.position.set(-0.045, 0.717, 0.17);
  interior.add(iDriveCap);

  const consoleLed = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.85), ambientLedMat);
  consoleLed.position.set(-0.145, 0.695, 0.08);
  interior.add(consoleLed);
  const consoleLedR = consoleLed.clone();
  consoleLedR.position.x = 0.145;
  interior.add(consoleLedR);

  // Recessed Start/Stop Button Socket & Animated 3D Start Button
  const socketGroup = new THREE.Group();
  socketGroup.position.set(-0.04, 0.735, -0.14);
  socketGroup.rotation.x = -0.58;
  interior.add(socketGroup);

  socketGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 12, 32), chromeMat));
  const socketWell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 0.025, 24),
    new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.9, metalness: 0.2 })
  );
  socketWell.rotation.x = Math.PI / 2;
  socketWell.position.z = -0.01;
  socketGroup.add(socketWell);

  const socketHaloMat = new THREE.MeshStandardMaterial({
    color: 0x4d90e8,
    emissive: 0x1c69d4,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const socketHalo = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.003, 10, 32), socketHaloMat);
  socketHalo.position.z = 0.004;
  socketGroup.add(socketHalo);

  const startSocketAnchor = new THREE.Object3D();
  startSocketAnchor.position.set(0, 0, 0.012);
  socketGroup.add(startSocketAnchor);

  const startButtonMesh = new THREE.Group();
  startButtonMesh.position.set(0, 0, 0.014);
  socketGroup.add(startButtonMesh);

  const btnCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.022, 32), chromeMat);
  btnCollar.rotation.x = Math.PI / 2;
  startButtonMesh.add(btnCollar);

  const btnCapMat = new THREE.MeshPhysicalMaterial({
    map: startFaceTex,
    emissiveMap: startFaceTex,
    emissive: new THREE.Color(0x1c69d4),
    emissiveIntensity: 0.85,
    metalness: 0.35,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const btnCap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.026, 32), btnCapMat);
  btnCap.rotation.x = Math.PI / 2;
  btnCap.position.z = 0.004;
  startButtonMesh.add(btnCap);
  startButtonMesh.visible = false;

  // M Sport Steering Wheel + Prominent BMW Roundel Logo
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.24, 16), leatherMat);
  steeringColumn.rotation.x = Math.PI / 2 - 0.18;
  steeringColumn.position.set(-0.35, 0.88, -0.24);
  interior.add(steeringColumn);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.35, 0.905, -0.105);
  steeringWheel.rotation.x = -0.22;
  interior.add(steeringWheel);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.024, 18, 48), leatherMat);
  rim.castShadow = true;
  steeringWheel.add(rim);

  const topStripe = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.0252, 12, 12, 0.16), caliperBlueMat);
  topStripe.rotation.z = Math.PI / 2 - 0.08;
  steeringWheel.add(topStripe);

  const leftSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.052, 0.024), leatherAccentMat);
  leftSpoke.position.set(-0.095, -0.008, -0.008);
  leftSpoke.rotation.z = 0.08;
  steeringWheel.add(leftSpoke);
  const rightSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.052, 0.024), leatherAccentMat);
  rightSpoke.position.set(0.095, -0.008, -0.008);
  rightSpoke.rotation.z = -0.08;
  steeringWheel.add(rightSpoke);
  const botSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.155, 0.026), satinSilverMat);
  botSpoke.position.set(0, -0.105, -0.008);
  steeringWheel.add(botSpoke);
  const botSpokeInset = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.028), glossBlackMat);
  botSpokeInset.position.set(0, -0.11, -0.006);
  steeringWheel.add(botSpokeInset);

  for (const sx of [-0.11, 0.11]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.036, 0.03), glossBlackMat);
    pad.position.set(sx, -0.006, 0.002);
    steeringWheel.add(pad);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.032), caliperBlueMat);
    accent.position.set(sx + (sx < 0 ? 0.022 : -0.022), 0.006, 0.003);
    steeringWheel.add(accent);
  }

  for (const px of [-0.12, 0.12]) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.01), satinSilverMat);
    paddle.position.set(px, 0.018, -0.048);
    paddle.rotation.z = px < 0 ? -0.15 : 0.15;
    steeringWheel.add(paddle);
  }

  const centerBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.044, 32), leatherMat);
  centerBoss.rotation.x = Math.PI / 2;
  centerBoss.position.set(0, -0.005, 0.006);
  steeringWheel.add(centerBoss);

  const bossChromeRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0035, 12, 32), chromeMat);
  bossChromeRing.position.set(0, -0.005, 0.029);
  steeringWheel.add(bossChromeRing);

  const steeringLogo = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.006, 36), bmwLogoMat);
  steeringLogo.rotation.x = Math.PI / 2;
  steeringLogo.position.set(0, -0.005, 0.029);
  steeringWheel.add(steeringLogo);

  for (const mx of [-0.078, 0.078]) {
    const mBtn = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.032, 0.016), caliperBlueMat);
    mBtn.position.set(mx, 0.055, -0.006);
    steeringWheel.add(mBtn);
  }

  // Rear-view mirror
  const rvmStem = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.09, 0.024), glossBlackMat);
  rvmStem.position.set(0, 1.26, -0.36);
  interior.add(rvmStem);
  const rvmHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.062, 0.028), glossBlackMat);
  rvmHousing.position.set(0, 1.205, -0.35);
  interior.add(rvmHousing);

  // M Carbon Bucket Seats
  for (const sx of [-0.36, 0.36]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.48), leatherMat);
    cushion.position.set(sx, 0.44, 0.38);
    interior.add(cushion);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.12), leatherMat);
    backrest.position.set(sx, 0.78, 0.62);
    backrest.rotation.x = -0.22;
    interior.add(backrest);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.09), leatherAccentMat);
    headrest.position.set(sx, 1.14, 0.69);
    headrest.rotation.x = -0.18;
    interior.add(headrest);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.125), caliperBlueMat);
    stripe.position.set(sx, 0.99, 0.66);
    stripe.rotation.x = -0.22;
    interior.add(stripe);
  }

  const cockpitCameraAnchor = new THREE.Object3D();
  cockpitCameraAnchor.position.set(-0.34, 1.07, 0.36);
  bodyGroup.add(cockpitCameraAnchor);

  const cockpitLookAnchor = new THREE.Object3D();
  cockpitLookAnchor.position.set(-0.24, 0.91, -1.6);
  bodyGroup.add(cockpitLookAnchor);

  // --- Controls ---
  const setPaintFinish = (finish: BmwPaintFinish) => {
    paintMaterial.color.set(finish.hex);
    paintMaterial.metalness = finish.metalness;
    paintMaterial.roughness = finish.roughness;
    paintMaterial.clearcoat = 1.0;
    paintMaterial.clearcoatRoughness = 0.026;
  };

  const setHeadlights = (on: boolean) => {
    drlMat.emissiveIntensity = on ? 4.0 : 0.45;
    drlBlueMat.emissiveIntensity = on ? 3.2 : 0.2;
    for (const s of headlightSpots) s.intensity = on ? 26 : 0;
  };

  const setStartButtonProgress = (inserted01: number, pressed01: number, glow01: number) => {
    startButtonMesh.visible = inserted01 > 0.02;
    startButtonMesh.position.z = 0.014 - pressed01 * 0.008;
    btnCapMat.emissiveIntensity = 0.35 + glow01 * 1.15;
    socketHaloMat.emissiveIntensity = inserted01 > 0.5 ? 0.5 + glow01 * 1.2 : 2.1;
  };

  const setExhaustFlash = (intensity01: number) => {
    flashMat.opacity = intensity01 * 0.9;
    for (const f of exhaustFlashes) {
      f.scale.set(0.75 + intensity01 * 0.55, 0.4 + intensity01 * 1.2, 0.75 + intensity01 * 0.55);
    }
  };

  const setWheelSpinAndSteer = (spinDelta: number, steerRad: number) => {
    for (const w of wheelsSpin) w.rotation.x -= spinDelta;
    for (const p of frontWheelPivots) p.rotation.y = steerRad;
    steeringWheel.rotation.z = steerRad * 3.1;
  };

  const setAmbientGlow = (intensity01: number) => {
    ambientLedMat.emissiveIntensity = 0.1 + intensity01 * 2.2;
  };

  const setBrakeGlow = (intensity01: number) => {
    taillightMat.emissiveIntensity = 1.6 + intensity01 * 2.5;
    taillightCoreMat.emissiveIntensity = 1.8 + intensity01 * 2.9;
  };

  const dispose = () => {
    bmwLogoTex.dispose();
    startFaceTex.dispose();
    carbonMap.dispose();
    carbonBump.dispose();
    leatherMap.dispose();
    leatherBump.dispose();
    paintFlakeTex.dispose();
    brakeRotorTex.dispose();
    tireTreadTex.dispose();
    shadowTex.dispose();
    clusterCanvas.texture.dispose();

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  };

  return {
    root,
    bodyGroup,
    steeringWheel,
    startButtonMesh,
    startSocketAnchor,
    cockpitCameraAnchor,
    cockpitLookAnchor,
    frontWheelPivots,
    wheelsSpin,
    rearWheelAnchors,
    exhaustAnchors,
    exhaustFlashes,
    headlightSpots,
    drlMaterials: [drlMat, drlBlueMat],
    taillightMaterials: [taillightMat, taillightCoreMat],
    ambientLedMaterials: [ambientLedMat],
    paintMaterial,
    clusterCanvas,
    setPaintFinish,
    setHeadlights,
    setStartButtonProgress,
    setExhaustFlash,
    setWheelSpinAndSteer,
    setAmbientGlow,
    setBrakeGlow,
    dispose,
  };
}
