import * as THREE from 'three';
import {
  BMW_PAINTS,
  type BmwPaintFinish,
  type CaliperFinishId,
  type CarBuildConfig,
  type M4VariantId,
  type WheelFinishId,
} from '../types';
import {
  CockpitClusterCanvas,
  createBmwLogoTexture,
  createBrakeRotorTexture,
  createCarbonFiberTexture,
  createCarPaintFlakeTexture,
  createContactShadowTexture,
  createLeatherTexture,
  createM4DeckBadgeTexture,
  createRadiatorGrilleTexture,
  createStartButtonFaceTexture,
  createTireTreadTexture,
  renderLicensePlateToCanvas,
} from './textures';

/**
 * Exact-Proportion Procedural 2025 BMW M4 Competition / CS / GT Aero (G82 LCI) Coupe.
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
  setBuildConfig: (config: CarBuildConfig) => void;
  setPlateText: (text: string) => void;
  setHeadlights: (on: boolean) => void;
  setStartButtonProgress: (inserted01: number, pressed01: number, glow01: number) => void;
  setExhaustFlash: (intensity01: number) => void;
  setWheelSpinAndSteer: (spinDelta: number, steerRad: number) => void;
  setAmbientGlow: (intensity01: number) => void;
  setBrakeGlow: (intensity01: number) => void;
  dispose: () => void;
}

function bell(x: number, center: number, width: number): number {
  const d = (x - center) / width;
  return Math.exp(-d * d);
}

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

// Exact G82 BMW M4 widebody half-width & height silhouette curves (4.794m length, 1.887m width, 2.857m wheelbase)
const BASE_WIDTH_PTS: Array<[number, number]> = [
  [-2.395, 0.46],
  [-2.27, 0.75],
  [-2.04, 0.885],
  [-1.70, 0.93],
  [-1.428, 0.942], // front axle
  [-0.96, 0.895],
  [-0.30, 0.862], // crisp coke-bottle waist tuck
  [0.45, 0.882],
  [1.05, 0.948],
  [1.428, 0.972], // muscular rear M4 widebody haunch
  [1.82, 0.94],
  [2.16, 0.845],
  [2.37, 0.67],
];

const TOP_HEIGHT_PTS: Array<[number, number]> = [
  [-2.395, 0.625],
  [-2.25, 0.705],
  [-1.92, 0.775],
  [-1.428, 0.835],
  [-0.84, 0.885], // base of windshield
  [-0.25, 0.905],
  [0.65, 0.93],
  [1.38, 0.968], // rear fender hip peak
  [1.88, 0.948],
  [2.20, 0.925],
  [2.32, 0.892],
  [2.37, 0.765],
];

const BOTTOM_PTS: Array<[number, number]> = [
  [-2.395, 0.205],
  [-2.05, 0.195],
  [-0.90, 0.19],
  [0.90, 0.19],
  [2.05, 0.21],
  [2.37, 0.26],
];

function buildLoftedBodyShell(): THREE.BufferGeometry {
  const zMin = -2.395;
  const zMax = 2.37;
  const numZ = 64;
  const zStations: number[] = [];
  for (let i = 0; i <= numZ; i++) {
    zStations.push(zMin + (i / numZ) * (zMax - zMin));
  }

  const numV = 15;
  const wheelFrontZ = -1.428;
  const wheelRearZ = 1.428;
  const archRadius = 0.418;
  const wheelCenterY = 0.345;

  const buildSide = (sideSign: 1 | -1): THREE.BufferGeometry => {
    const pos: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= numZ; iz++) {
      const z = zStations[iz];
      const baseW = evalProfile(z, BASE_WIDTH_PTS);
      const topY = evalProfile(z, TOP_HEIGHT_PTS);
      const botY = evalProfile(z, BOTTOM_PTS);

      const fFlare = bell(z, wheelFrontZ, 0.38) * 0.052;
      const rFlare = bell(z, wheelRearZ, 0.44) * 0.074;
      const archFlare = fFlare + rFlare;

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
          const t = v / 0.14;
          const lipDepth = isInArch ? 0.075 : 0.14;
          x = THREE.MathUtils.lerp(baseW - lipDepth, baseW + archFlare * 0.68, t);
          y = archCutY + t * 0.018;
        } else if (v < 0.46) {
          const t = (v - 0.14) / 0.32;
          const bulge = Math.sin(t * Math.PI) * (0.044 + archFlare * 0.72);
          // Lower door rocker undercut crease authentic to G82 M4
          const rockerCrease = z > -0.82 && z < 0.96 ? -Math.sin(t * Math.PI) * 0.024 : 0;
          x = baseW + bulge + rockerCrease - t * 0.018;
          const midY = Math.max(archCutY + 0.045, THREE.MathUtils.lerp(botY, topY, 0.58));
          y = THREE.MathUtils.lerp(archCutY + 0.018, midY, t);
        } else if (v < 0.68) {
          const t = (v - 0.46) / 0.22;
          const crease = Math.sin(t * Math.PI) * 0.026;
          x = baseW + crease + archFlare * (1 - t) * 0.56 - t * 0.05;
          const midY = Math.max(archCutY + 0.045, THREE.MathUtils.lerp(botY, topY, 0.58));
          y = THREE.MathUtils.lerp(midY, topY - 0.052, t);
        } else if (v < 0.88) {
          const t = (v - 0.68) / 0.20;
          const tuck = t * t * 0.155;
          x = baseW - 0.05 - tuck;
          y = THREE.MathUtils.lerp(topY - 0.052, topY, t);
        } else {
          const t = (v - 0.88) / 0.12;
          const innerTarget = z < -0.82 || z > 1.38 ? baseW - 0.285 : baseW - 0.225;
          x = THREE.MathUtils.lerp(baseW - 0.205, innerTarget, t);
          y = topY + Math.sin(t * Math.PI) * 0.005;
        }

        const noseTuck = z < -2.18 ? Math.pow((-2.18 - z) / 0.215, 1.45) * 0.056 : 0;
        const tailTuck = z > 2.20 ? Math.pow((z - 2.20) / 0.17, 1.45) * 0.045 : 0;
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
          indices.push(a, b, c, b, d, c);
        } else {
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

function buildCurvedFrontFascia(): THREE.BufferGeometry {
  const segX = 32;
  const segY = 14;
  const pos: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    for (let ix = 0; ix <= segX; ix++) {
      const u = (ix / segX) * 2 - 1;
      const au = Math.abs(u);

      const maxX = THREE.MathUtils.lerp(0.85, 0.73, Math.pow(v, 1.3));
      const x = u * maxX;

      const zCurve = -2.395 + Math.pow(au, 2.02) * 0.265;
      const sharkLean = v * v * 0.08 - (1 - v) * 0.028;
      // Deep sculpted vertical corner air curtains + twin kidney recess
      const intakeRecess = bell(au, 0.68, 0.12) * bell(v, 0.36, 0.25) * 0.055;
      const kidneyRecess = bell(au, 0.17, 0.11) * bell(v, 0.56, 0.30) * 0.025;
      const z = zCurve + sharkLean + intakeRecess + kidneyRecess;

      const y = THREE.MathUtils.lerp(0.205, 0.66, v) + Math.pow(au, 2) * 0.015 * v;
      pos.push(x, y, z);
    }
  }

  const row = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = (iy + 1) * row + ix;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedRearFascia(): THREE.BufferGeometry {
  const segX = 30;
  const segY = 14;
  const pos: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    for (let ix = 0; ix <= segX; ix++) {
      const u = (ix / segX) * 2 - 1;
      const au = Math.abs(u);

      const maxX = THREE.MathUtils.lerp(0.845, 0.725, Math.pow(v, 1.4));
      const x = u * maxX;

      const zCurve = 2.392 - Math.pow(au, 2.0) * 0.22;
      const shelf = bell(v, 0.42, 0.20) * 0.036 - Math.pow(v, 2.2) * 0.048;
      // Sculpted outer bumper vertical reflector vent crease
      const cornerVent = bell(au, 0.78, 0.09) * bell(v, 0.34, 0.18) * 0.024;
      const z = zCurve + shelf - cornerVent;
      const y = THREE.MathUtils.lerp(0.26, 0.905, v);
      pos.push(x, y, z);
    }
  }

  const row = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = (iy + 1) * row + ix;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedHood(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.48, 1.57, 30, 30);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const zLocal = pos.getZ(i);
    const zWorld = zLocal - 1.585;
    const zNorm = THREE.MathUtils.clamp((zLocal + 0.785) / 1.57, 0, 1);

    const widthScale = THREE.MathUtils.lerp(0.68, 1.0, Math.pow(zNorm, 0.52));
    const nx = x * widthScale;

    const baseEdgeY = evalProfile(zWorld, [
      [-2.37, 0.65],
      [-2.18, 0.725],
      [-1.85, 0.788],
      [-1.42, 0.842],
      [-0.80, 0.896],
    ]);

    const xNorm = THREE.MathUtils.clamp(Math.abs(x) / 0.74, 0, 1);
    const crown = (1 - xNorm * xNorm) * 0.045 * (0.65 + 0.35 * Math.sin(zNorm * Math.PI));
    // Crisp authentic G82 twin power domes & sculpted nostril intake indents near center crease
    const powerDome =
      (bell(Math.abs(nx), 0.255, 0.13) * 0.038 - bell(Math.abs(nx), 0.105, 0.038) * 0.017) *
      Math.sin(Math.pow(zNorm, 0.68) * Math.PI);
    const noseLipDrop = zNorm < 0.22 ? -Math.pow((0.22 - zNorm) / 0.22, 2) * 0.068 : 0;

    pos.setXYZ(i, nx, baseEdgeY + crown + powerDome + noseLipDrop, zWorld);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedTrunk(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.44, 0.99, 24, 18);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const zLocal = pos.getZ(i);
    const zWorld = zLocal + 1.845;
    const zNorm = THREE.MathUtils.clamp((zLocal + 0.495) / 0.99, 0, 1);

    const widthScale = THREE.MathUtils.lerp(1.0, 0.76, Math.pow(zNorm, 1.35));
    const nx = x * widthScale;
    const xNorm = THREE.MathUtils.clamp(Math.abs(x) / 0.72, 0, 1);

    const crown = (1 - xNorm * xNorm) * 0.038;
    const ducktail = zNorm > 0.70 ? Math.pow((zNorm - 0.70) / 0.30, 1.75) * 0.072 * (1 - xNorm * 0.35) : 0;
    const baseEdgeY = THREE.MathUtils.lerp(0.954, 0.90, zNorm);

    pos.setXYZ(i, nx, baseEdgeY + crown + ducktail, zWorld);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildDoubleBubbleRoof(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.24, 1.56, 24, 20);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const zLocal = pos.getZ(i);
    const zWorld = zLocal + 0.24;
    const zNorm = THREE.MathUtils.clamp((zLocal + 0.78) / 1.56, 0, 1);

    const wScale = THREE.MathUtils.lerp(0.96, 0.92, zNorm);
    const nx = x * wScale;
    const xNorm = THREE.MathUtils.clamp(Math.abs(x) / 0.62, 0, 1);

    const archZ = Math.sin(zNorm * Math.PI) * 0.055 - (zNorm > 0.55 ? Math.pow((zNorm - 0.55) / 0.45, 2) * 0.072 : 0);
    const bubble = bell(Math.abs(nx), 0.28, 0.16) * 0.022 * Math.sin(zNorm * Math.PI);
    const sideDrop = -Math.pow(xNorm, 2.2) * 0.048;

    pos.setXYZ(i, nx, 1.335 + archZ + bubble + sideDrop, zWorld);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedGlass(widthTop: number, widthBot: number, zTop: number, yTop: number, zBot: number, yBot: number, bow: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 20, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) * 2;
    const v = pos.getY(i) + 0.5;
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

function buildSportTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const rimR = radius * 0.725;
  const hw = width * 0.5;
  const pts = [
    new THREE.Vector2(rimR, -hw * 0.92),
    new THREE.Vector2(rimR + 0.026, -hw * 0.99),
    new THREE.Vector2(radius - 0.028, -hw),
    new THREE.Vector2(radius, -hw * 0.84),
    new THREE.Vector2(radius, hw * 0.84),
    new THREE.Vector2(radius - 0.028, hw),
    new THREE.Vector2(rimR + 0.026, hw * 0.99),
    new THREE.Vector2(rimR, hw * 0.92),
  ];
  const geo = new THREE.LatheGeometry(pts, 44);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted Style 826M concave Y-spoke branch built with ExtrudeGeometry for real forged wheel look */
function buildStyle826MSpokePairGeometry(wheelRadius: number): THREE.BufferGeometry {
  const rInner = 0.072;
  const rSplit = wheelRadius * 0.36;
  const rOuter = wheelRadius * 0.70;
  const shape = new THREE.Shape();
  // Y-spoke split profile in YZ rim plane
  shape.moveTo(-0.013, rInner);
  shape.lineTo(-0.015, rSplit);
  shape.lineTo(-0.058, rOuter);
  shape.lineTo(-0.040, rOuter);
  shape.lineTo(0, rSplit + 0.028);
  shape.lineTo(0.040, rOuter);
  shape.lineTo(0.058, rOuter);
  shape.lineTo(0.015, rSplit);
  shape.lineTo(0.013, rInner);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  // Rotate so spoke radiates along +Y / +Z plane and faces outward along X
  geo.rotateY(Math.PI / 2);
  return geo;
}

/** Sculpted aerodynamic M-horn side mirror cap geometry */
function buildMMirrorCapGeometry(sideSign: 1 | -1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, -0.025);
  shape.quadraticCurveTo(-0.09, 0.032, -0.02, 0.045);
  shape.quadraticCurveTo(0.06, 0.052, 0.085, 0.068); // Iconic top M mirror horn tip!
  shape.quadraticCurveTo(0.092, 0.045, 0.075, -0.02);
  shape.quadraticCurveTo(0, -0.035, -0.08, -0.025);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 3,
  });
  geo.center();
  if (sideSign < 0) geo.scale(-1, 1, 1);
  return geo;
}

export function buildBmwCar(initialPaint: BmwPaintFinish): BmwCarRig {
  const root = new THREE.Group();
  root.name = 'bmw_m4_g82_root';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bmw_body_suspended';
  root.add(bodyGroup);

  // --- Procedural High-Res Textures ---
  const bmwLogoTex = createBmwLogoTexture(512);
  const startFaceTex = createStartButtonFaceTexture(512);
  const { map: carbonMap, bumpMap: carbonBump } = createCarbonFiberTexture();
  const { map: leatherMap, bumpMap: leatherBump } = createLeatherTexture();
  const paintFlakeTex = createCarPaintFlakeTexture();
  const brakeRotorTex = createBrakeRotorTexture();
  const tireTreadTex = createTireTreadTexture();
  const radiatorTex = createRadiatorGrilleTexture();
  const deckBadgeTex = createM4DeckBadgeTexture();
  const shadowTex = createContactShadowTexture();
  const clusterCanvas = new CockpitClusterCanvas();

  // --- Realistic Calibrated PBR Materials ---
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialPaint.hex),
    bumpMap: paintFlakeTex,
    bumpScale: 0.001,
    metalness: initialPaint.metalness,
    roughness: initialPaint.roughness,
    clearcoat: initialPaint.clearcoat,
    clearcoatRoughness: initialPaint.clearcoatRoughness,
    reflectivity: 0.52,
    envMapIntensity: 0.68,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: carbonMap,
    bumpMap: carbonBump,
    bumpScale: 0.009,
    metalness: 0.14,
    roughness: 0.44,
    clearcoat: 0.48,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.58,
  });

  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x07090d,
    metalness: 0.16,
    roughness: 0.24,
    clearcoat: 0.60,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.62,
  });

  const darkLinerMat = new THREE.MeshStandardMaterial({
    color: 0x06080b,
    metalness: 0.06,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });

  const radiatorMat = new THREE.MeshStandardMaterial({
    map: radiatorTex,
    color: 0xffffff,
    metalness: 0.32,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });

  const wheelSpokePrimaryMat = new THREE.MeshStandardMaterial({
    color: 0xd5dce4,
    metalness: 0.80,
    roughness: 0.26,
    envMapIntensity: 0.78,
  });

  const wheelSpokeSecondaryMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    metalness: 0.72,
    roughness: 0.30,
    envMapIntensity: 0.72,
  });

  const satinSilverMat = new THREE.MeshStandardMaterial({
    color: 0xd5dce4,
    metalness: 0.78,
    roughness: 0.28,
    envMapIntensity: 0.78,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xedf2f7,
    metalness: 0.88,
    roughness: 0.16,
    envMapIntensity: 0.82,
  });

  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    metalness: 0.72,
    roughness: 0.30,
    envMapIntensity: 0.72,
    side: THREE.DoubleSide,
  });

  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c69d4,
    metalness: 0.45,
    roughness: 0.28,
    clearcoat: 0.70,
    clearcoatRoughness: 0.10,
    envMapIntensity: 0.75,
  });

  const accentBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c69d4,
    metalness: 0.45,
    roughness: 0.28,
    clearcoat: 0.70,
    clearcoatRoughness: 0.10,
    envMapIntensity: 0.75,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leatherMap,
    bumpMap: leatherBump,
    bumpScale: 0.006,
    metalness: 0.05,
    roughness: 0.72,
    envMapIntensity: 0.45,
  });

  const leatherAccentMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f28,
    bumpMap: leatherBump,
    bumpScale: 0.004,
    metalness: 0.08,
    roughness: 0.64,
    envMapIntensity: 0.45,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x050b14,
    metalness: 0.05,
    roughness: 0.08,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide,
    clearcoat: 0.48,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.65,
  });

  const windshieldMat = new THREE.MeshPhysicalMaterial({
    color: 0x08101c,
    metalness: 0.04,
    roughness: 0.06,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
    clearcoat: 0.45,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.62,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe6f2ff,
    emissiveIntensity: 3.6,
    roughness: 0.12,
  });

  const drlBlueMat = new THREE.MeshStandardMaterial({
    color: 0x5ca4ff,
    emissive: 0x1c69d4,
    emissiveIntensity: 2.8,
    roughness: 0.14,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdbe8ff,
    emissive: 0x1c69d4,
    emissiveIntensity: 2.1,
    roughness: 0.12,
  });

  const taillightCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 2.8,
    roughness: 0.10,
  });

  const ambientLedMat = new THREE.MeshStandardMaterial({
    color: 0x1c69d4,
    emissive: 0x1c69d4,
    emissiveIntensity: 0.18,
    roughness: 0.2,
  });

  const bmwLogoMat = new THREE.MeshPhysicalMaterial({
    map: bmwLogoTex,
    roughness: 0.20,
    metalness: 0.20,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.75,
  });

  // Soft ground contact shadow directly under car
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.68, 5.68),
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

  // Underbody pan & top-arching wheel-well liners + subtle widebody arch lip trim
  const underPan = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.07, 4.42), darkLinerMat);
  underPan.position.set(0, 0.2, 0);
  underPan.castShadow = true;
  bodyGroup.add(underPan);

  const wheelLinerGeo = new THREE.CylinderGeometry(0.412, 0.412, 0.36, 26, 1, true, 0, Math.PI);
  wheelLinerGeo.rotateZ(Math.PI / 2);

  for (const wz of [-1.428, 1.428]) {
    const isRear = wz > 0;
    for (const side of [-1, 1]) {
      const wellLiner = new THREE.Mesh(wheelLinerGeo, darkLinerMat);
      wellLiner.position.set(side * 0.78, 0.345, wz);
      bodyGroup.add(wellLiner);

      const wellBack = new THREE.Mesh(new THREE.CircleGeometry(0.412, 22), darkLinerMat);
      wellBack.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      wellBack.position.set(side * 0.60, 0.345, wz);
      bodyGroup.add(wellBack);

      // Subtle gloss-black inner wheel arch lip accent
      const archLip = new THREE.Mesh(new THREE.TorusGeometry(0.416, 0.014, 8, 28, Math.PI * 0.94), paintMaterial);
      archLip.rotation.y = Math.PI / 2;
      archLip.rotation.x = Math.PI * 0.03;
      archLip.position.set(side * (isRear ? 0.97 : 0.945), 0.345, wz);
      bodyGroup.add(archLip);
    }
  }

  // Door seam cutlines, rocker carbon blades, & M4 fender aero breather gills
  for (const side of [-1, 1]) {
    const frontSeam = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.56, 0.008), glossBlackMat);
    frontSeam.position.set(side * 0.896, 0.56, -0.78);
    bodyGroup.add(frontSeam);
    const rearSeam = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.58, 0.008), glossBlackMat);
    rearSeam.position.set(side * 0.902, 0.57, 0.52);
    bodyGroup.add(rearSeam);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.036, 1.98), carbonMat);
    skirt.position.set(side * 0.91, 0.205, 0);
    skirt.castShadow = true;
    bodyGroup.add(skirt);

    const skirtWing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.16), carbonMat);
    skirtWing.position.set(side * 0.94, 0.24, 0.90);
    bodyGroup.add(skirtWing);

    const gillHousing = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.19, 0.15), glossBlackMat);
    gillHousing.position.set(side * 0.926, 0.57, -0.84);
    bodyGroup.add(gillHousing);
    const gillAccent = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.19, 0.016), accentBlueMat);
    gillAccent.position.set(side * 0.928, 0.57, -0.875);
    bodyGroup.add(gillAccent);
  }

  // Curved aggressive front carbon splitter lip
  const splitterShape = new THREE.Shape();
  splitterShape.moveTo(-0.88, 0.15);
  splitterShape.quadraticCurveTo(-0.70, -0.15, 0, -0.205);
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
  splitter.position.set(0, 0.21, -2.27);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  // Sculpted multi-fin rear carbon diffuser + rear bumper side vent trims
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.165), carbonMat);
  diffuser.position.set(0, 0.30, 2.305);
  bodyGroup.add(diffuser);
  for (const fx of [-0.52, -0.22, 0, 0.22, 0.52]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.165, 0.17), glossBlackMat);
    fin.position.set(fx, 0.295, 2.382);
    bodyGroup.add(fin);
  }
  for (const side of [-1, 1]) {
    const rearReflectorVent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.17, 0.03), glossBlackMat);
    rearReflectorVent.position.set(side * 0.72, 0.48, 2.26);
    rearReflectorVent.rotation.y = -side * 0.32;
    bodyGroup.add(rearReflectorVent);
  }

  // Euro/German M4 Rear License Plate + M4 Competition Trunk Badge
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 512;
  plateCanvas.height = 112;
  renderLicensePlateToCanvas(plateCanvas, 'M · M4 G82');
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  plateTex.anisotropy = 8;
  const plateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.118),
    new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.42, metalness: 0.15 })
  );
  plateMesh.position.set(0, 0.62, 2.412);
  bodyGroup.add(plateMesh);
  const plateRecess = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.132, 0.02), glossBlackMat);
  plateRecess.position.set(0, 0.62, 2.40);
  bodyGroup.add(plateRecess);

  const deckBadgeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.20, 0.05),
    new THREE.MeshStandardMaterial({ map: deckBadgeTex, transparent: true, roughness: 0.25, metalness: 0.75 })
  );
  deckBadgeMesh.position.set(0.42, 0.875, 2.345);
  deckBadgeMesh.rotation.y = -0.14;
  bodyGroup.add(deckBadgeMesh);

  // Quad 100mm Double-Wall Slash-Cut Chrome M Exhaust Tips + Upshift Backfire Flash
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
    const outerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.055, 0.24, 24), chromeMat);
    outerPipe.rotation.x = Math.PI / 2 - 0.04;
    outerPipe.position.set(ex, 0.292, 2.392);
    bodyGroup.add(outerPipe);
    const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.25, 20), darkLinerMat);
    innerCore.rotation.x = Math.PI / 2 - 0.04;
    innerCore.position.set(ex, 0.292, 2.398);
    bodyGroup.add(innerCore);

    const anchor = new THREE.Object3D();
    anchor.position.set(ex, 0.292, 2.49);
    bodyGroup.add(anchor);
    exhaustAnchors.push(anchor);

    const flash = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.36, 12), flashMat);
    flash.rotation.x = Math.PI / 2;
    flash.position.set(ex, 0.292, 2.61);
    bodyGroup.add(flash);
    exhaustFlashes.push(flash);
  }

  // Carbon Ducktail Lip Spoiler (standard Competition/CS)
  const ducktailSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.044, 0.145), carbonMat);
  ducktailSpoiler.position.set(0, 0.97, 2.27);
  ducktailSpoiler.rotation.x = -0.30;
  ducktailSpoiler.castShadow = true;
  bodyGroup.add(ducktailSpoiler);

  // =========================================================================
  // 1B. VARIANT AERO PACKAGES (CS Canards / GT Aero Carbon Swan-Neck Wing)
  // =========================================================================
  const csAeroGroup = new THREE.Group();
  bodyGroup.add(csAeroGroup);
  for (const side of [-1, 1]) {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.22), carbonMat);
    canard.position.set(side * 0.85, 0.36, -2.14);
    canard.rotation.y = side * 0.35;
    canard.rotation.z = side * 0.14;
    csAeroGroup.add(canard);

    const csSplitterExt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.18), carbonMat);
    csSplitterExt.position.set(side * 0.72, 0.21, -2.35);
    csSplitterExt.rotation.y = side * 0.28;
    csAeroGroup.add(csSplitterExt);
  }
  csAeroGroup.visible = false;

  const gtWingGroup = new THREE.Group();
  bodyGroup.add(gtWingGroup);
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.032, 0.24), carbonMat);
  wingBlade.position.set(0, 1.22, 2.24);
  wingBlade.rotation.x = -0.14;
  wingBlade.castShadow = true;
  gtWingGroup.add(wingBlade);
  for (const side of [-1, 1]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, 0.29), carbonMat);
    endplate.position.set(side * 0.79, 1.205, 2.24);
    gtWingGroup.add(endplate);
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.28, 0.11), glossBlackMat);
    upright.position.set(side * 0.36, 1.07, 2.20);
    upright.rotation.x = 0.22;
    gtWingGroup.add(upright);
  }
  gtWingGroup.visible = false;

  // =========================================================================
  // 2. ICONIC TALL FRAMELESS G82 VERTICAL TWIN KIDNEY GRILLE & AIR CURTAINS
  // =========================================================================
  const grilleGroup = new THREE.Group();
  grilleGroup.position.set(0, 0.46, -2.392);
  grilleGroup.rotation.x = -0.11;
  bodyGroup.add(grilleGroup);

  for (const side of [-1, 1]) {
    const kShape = new THREE.Shape();
    kShape.moveTo(0.016, -0.218);
    kShape.lineTo(0.228, -0.195);
    kShape.quadraticCurveTo(0.308, 0, 0.272, 0.175);
    kShape.quadraticCurveTo(0.175, 0.232, 0.036, 0.202);
    kShape.closePath();

    // Honeycomb radiator backing mesh behind kidney grille slats
    const backingGeo = new THREE.ShapeGeometry(kShape, 18);
    if (side < 0) backingGeo.scale(-1, 1, 1);
    const radiatorBacking = new THREE.Mesh(backingGeo, radiatorMat);
    radiatorBacking.position.set(side * 0.018, 0, 0.012);
    grilleGroup.add(radiatorBacking);

    const frameGeo = new THREE.ExtrudeGeometry(kShape, {
      depth: 0.052,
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
      const slatW = s < -2 || s > 2 ? 0.205 : 0.252;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(slatW, 0.017, 0.044), darkAlloyMat);
      slat.position.set(side * 0.158, s * 0.052, 0.026);
      grilleGroup.add(slat);

      const glint = new THREE.Mesh(new THREE.BoxGeometry(slatW * 0.92, 0.004, 0.01), satinSilverMat);
      glint.position.set(side * 0.158, s * 0.052 + 0.009, 0.045);
      grilleGroup.add(glint);
    }

    // Sculpted trapezoidal side brake-cooling air curtain housing & carbon splitter blade
    const acShape = new THREE.Shape();
    acShape.moveTo(0, -0.14);
    acShape.lineTo(0.24, -0.12);
    acShape.lineTo(0.21, 0.14);
    acShape.lineTo(0.03, 0.12);
    acShape.closePath();
    const acGeo = new THREE.ExtrudeGeometry(acShape, { depth: 0.075, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 });
    acGeo.center();
    const airCurtain = new THREE.Mesh(acGeo, radiatorMat);
    airCurtain.position.set(side * 0.565, -0.072, 0.095);
    airCurtain.rotation.y = side * 0.36;
    grilleGroup.add(airCurtain);

    const curtainFrame = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.255, 0.105), carbonMat);
    curtainFrame.position.set(side * 0.48, -0.072, 0.078);
    curtainFrame.rotation.y = side * 0.36;
    grilleGroup.add(curtainFrame);
  }

  const lowerMouth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.078, 0.065), radiatorMat);
  lowerMouth.position.set(0, 0.255, -2.392);
  bodyGroup.add(lowerMouth);

  // =========================================================================
  // 3. EXACT 2025 G82 LCI SWEPT CHEVRON HEADLIGHTS & WRAP-AROUND OLED TAILLIGHTS
  // =========================================================================
  const headlightSpots: THREE.SpotLight[] = [];
  for (const side of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.575, 0.672, -2.215);
    hlGroup.rotation.y = side * 0.38;
    hlGroup.rotation.x = 0.08;
    bodyGroup.add(hlGroup);

    // Tapered sculpted LCI trapezoidal headlamp housing
    const hlShape = new THREE.Shape();
    hlShape.moveTo(-0.23, -0.045);
    hlShape.lineTo(0.22, -0.038);
    hlShape.lineTo(0.24, 0.032);
    hlShape.lineTo(-0.18, 0.046);
    hlShape.closePath();
    const hlHousingGeo = new THREE.ExtrudeGeometry(hlShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    hlHousingGeo.center();
    if (side < 0) hlHousingGeo.scale(-1, 1, 1);
    const housing = new THREE.Mesh(hlHousingGeo, darkLinerMat);
    hlGroup.add(housing);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.014, 0.145), glossBlackMat);
    brow.position.set(0, 0.045, -0.005);
    hlGroup.add(brow);

    // 2025 G82 LCI Twin Slanted Vertical Arrow/Chevron DRL Signatures + Optical Bi-LED Projectors
    for (const off of [-0.095, 0.095]) {
      const projBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.06, 22), darkAlloyMat);
      projBarrel.rotation.x = Math.PI / 2;
      projBarrel.position.set(off - side * 0.012, 0.004, -0.048);
      hlGroup.add(projBarrel);

      const projCore = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 18), drlMat);
      projCore.rotation.x = Math.PI / 2;
      projCore.position.set(off - side * 0.012, 0.004, -0.072);
      hlGroup.add(projCore);

      // Slanted LCI vertical arrow-blade DRL (upper + lower angled segments)
      const bladeLower = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.046, 0.02), drlMat);
      bladeLower.position.set(off + side * 0.045, -0.018, -0.074);
      bladeLower.rotation.z = side * 0.34;
      hlGroup.add(bladeLower);

      const bladeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.046, 0.02), drlMat);
      bladeUpper.position.set(off + side * 0.045, 0.016, -0.074);
      bladeUpper.rotation.z = -side * 0.34;
      hlGroup.add(bladeUpper);

      const laserAccent = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.012, 0.022), drlBlueMat);
      laserAccent.position.set(off - side * 0.018, 0.024, -0.068);
      hlGroup.add(laserAccent);

      const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0035, 10, 22), chromeMat);
      lensRing.position.set(off - side * 0.012, 0.004, -0.076);
      hlGroup.add(lensRing);
    }

    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.455, 0.088, 0.014), windshieldMat);
    lens.position.set(0, 0, -0.082);
    hlGroup.add(lens);

    const spot = new THREE.SpotLight(0xdcebff, 26, 62, Math.PI / 4.8, 0.52, 1.25);
    spot.position.set(side * 0.60, 0.68, -2.35);
    const target = new THREE.Object3D();
    target.position.set(side * 0.85, -0.2, -32);
    bodyGroup.add(target);
    spot.target = target;
    bodyGroup.add(spot);
    headlightSpots.push(spot);
  }

  // Sculpted 3D LCI Laser OLED Rear Blade Taillights (multi-ribbon precision crystal look)
  for (const side of [-1, 1]) {
    const tlGroup = new THREE.Group();
    tlGroup.position.set(side * 0.545, 0.788, 2.305);
    tlGroup.rotation.y = -side * 0.25;
    bodyGroup.add(tlGroup);

    const tlShape = new THREE.Shape();
    tlShape.moveTo(-0.27, -0.055);
    tlShape.lineTo(0.27, -0.048);
    tlShape.lineTo(0.25, 0.052);
    tlShape.lineTo(-0.22, 0.044);
    tlShape.closePath();
    const tlGeo = new THREE.ExtrudeGeometry(tlShape, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    tlGeo.center();
    if (side < 0) tlGeo.scale(-1, 1, 1);
    tlGroup.add(new THREE.Mesh(tlGeo, glossBlackMat));

    const lBottom = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.026), taillightMat);
    lBottom.position.set(0, -0.024, 0.048);
    tlGroup.add(lBottom);
    const lHook = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.072, 0.026), taillightMat);
    lHook.position.set(side * 0.215, 0.012, 0.048);
    tlGroup.add(lHook);

    // Dual floating OLED light-bar ribbons
    for (const ry of [0.006, 0.026]) {
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.009, 0.03), taillightCoreMat);
      ribbon.position.set(side * 0.035, ry, 0.052);
      tlGroup.add(ribbon);
    }

    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.545, 0.105, 0.012), glassMat);
    cover.position.set(0, 0, 0.058);
    tlGroup.add(cover);
  }

  // BMW Roundel Emblems (Hood Nose & Rear Trunk Deck)
  const hoodEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.012, 36), bmwLogoMat);
  hoodEmblem.position.set(0, 0.696, -2.238);
  hoodEmblem.rotation.x = -0.34;
  bodyGroup.add(hoodEmblem);

  const trunkEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 36), bmwLogoMat);
  trunkEmblem.position.set(0, 0.818, 2.388);
  trunkEmblem.rotation.x = Math.PI / 2 - 0.14;
  bodyGroup.add(trunkEmblem);

  // =========================================================================
  // 4. SEAMLESS DOUBLE-BUBBLE CARBON ROOF, PILLARS & M-HORN MIRRORS
  // =========================================================================
  const roofPanel = new THREE.Mesh(buildDoubleBubbleRoof(), carbonMat);
  roofPanel.castShadow = true;
  roofPanel.receiveShadow = true;
  bodyGroup.add(roofPanel);

  const sharkFin = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 4), glossBlackMat);
  sharkFin.scale.set(0.52, 1, 2.2);
  sharkFin.rotation.x = -0.35;
  sharkFin.position.set(0, 1.355, 0.82);
  bodyGroup.add(sharkFin);

  const windshield = new THREE.Mesh(buildCurvedGlass(1.18, 1.42, -0.52, 1.29, -0.96, 0.89, 0.095), windshieldMat);
  windshield.renderOrder = 3;
  bodyGroup.add(windshield);

  const rearGlass = new THREE.Mesh(buildCurvedGlass(1.14, 1.36, 0.99, 1.28, 1.56, 0.945, -0.075), glassMat);
  rearGlass.renderOrder = 2;
  bodyGroup.add(rearGlass);

  for (const side of [-1, 1]) {
    const aCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.72, 0.89, -0.94),
      new THREE.Vector3(side * 0.65, 1.12, -0.71),
      new THREE.Vector3(side * 0.59, 1.29, -0.50),
    ]);
    const aPillar = new THREE.Mesh(new THREE.TubeGeometry(aCurve, 16, 0.035, 8, false), glossBlackMat);
    aPillar.castShadow = true;
    bodyGroup.add(aPillar);

    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.725, 0.915, 0.44),
      new THREE.Vector3(side * 0.655, 1.12, 0.47),
      new THREE.Vector3(side * 0.595, 1.315, 0.50),
    ]);
    bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(bCurve, 10, 0.022, 6, false), glossBlackMat));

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

    const sillCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.725, 0.895, -0.92),
      new THREE.Vector3(side * 0.725, 0.905, 0.05),
      new THREE.Vector3(side * 0.74, 0.925, 0.85),
      new THREE.Vector3(side * 0.735, 0.945, 1.52),
    ]);
    bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(sillCurve, 18, 0.015, 6, false), glossBlackMat));

    const sideWin = new THREE.Mesh(buildExactSideWindow(side as 1 | -1), glassMat);
    sideWin.renderOrder = 2;
    bodyGroup.add(sideWin);

    // True Sculpted M-Horn Twin-Stalk Carbon Side Mirrors
    const mirrorArmTop = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.016, 0.022), glossBlackMat);
    mirrorArmTop.position.set(side * 0.84, 0.96, -0.60);
    mirrorArmTop.rotation.z = side * 0.14;
    bodyGroup.add(mirrorArmTop);
    const mirrorArmBot = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.018, 0.028), glossBlackMat);
    mirrorArmBot.position.set(side * 0.84, 0.918, -0.63);
    mirrorArmBot.rotation.z = side * 0.22;
    bodyGroup.add(mirrorArmBot);

    const mirrorCap = new THREE.Mesh(buildMMirrorCapGeometry(side as 1 | -1), carbonMat);
    mirrorCap.position.set(side * 0.955, 0.965, -0.59);
    mirrorCap.rotation.y = side * -0.18;
    mirrorCap.castShadow = true;
    bodyGroup.add(mirrorCap);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.175), glossBlackMat);
    handle.position.set(side * 0.896, 0.78, 0.24);
    bodyGroup.add(handle);
  }

  // =========================================================================
  // 5. STAGGERED 19"/20" LATHE TIRES & CONCAVE FORGED 826M Y-SPOKE WHEELS
  // =========================================================================
  const frontRadius = 0.342;
  const rearRadius = 0.352;
  const frontWidth = 0.265;
  const rearWidth = 0.295;
  const frontTireGeo = buildSportTireGeometry(frontRadius, frontWidth);
  const rearTireGeo = buildSportTireGeometry(rearRadius, rearWidth);
  const frontYSpokeGeo = buildStyle826MSpokePairGeometry(frontRadius);
  const rearYSpokeGeo = buildStyle826MSpokePairGeometry(rearRadius);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0d0f13,
    bumpMap: tireTreadTex,
    bumpScale: 0.028,
    metalness: 0.04,
    roughness: 0.88,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    map: brakeRotorTex,
    bumpMap: brakeRotorTex,
    bumpScale: 0.018,
    metalness: 0.82,
    roughness: 0.32,
    envMapIntensity: 0.72,
  });

  const wheelPositions: Array<{ x: number; z: number; front: boolean }> = [
    { x: -0.845, z: -1.428, front: true },
    { x: 0.845, z: -1.428, front: true },
    { x: -0.875, z: 1.428, front: false },
    { x: 0.875, z: 1.428, front: false },
  ];

  const frontWheelPivots: THREE.Group[] = [];
  const wheelsSpin: THREE.Group[] = [];
  const rearWheelAnchors: THREE.Object3D[] = [];

  for (const wp of wheelPositions) {
    const wheelRadius = wp.front ? frontRadius : rearRadius;
    const wheelWidth = wp.front ? frontWidth : rearWidth;
    const tireGeo = wp.front ? frontTireGeo : rearTireGeo;
    const spokeGeo = wp.front ? frontYSpokeGeo : rearYSpokeGeo;

    const outSign = wp.x > 0 ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelRadius, wp.z);
    root.add(pivot);
    if (wp.front) frontWheelPivots.push(pivot);

    // 6-Piston M Compound Brake Caliper (customizable color)
    const caliper = new THREE.Mesh(
      new THREE.TorusGeometry(wheelRadius * 0.56, 0.044, 10, 14, Math.PI * 0.36),
      caliperMat
    );
    caliper.rotation.y = Math.PI / 2;
    caliper.rotation.x = wp.front ? Math.PI * 0.82 : Math.PI * 1.82;
    caliper.position.x = outSign * 0.052;
    pivot.add(caliper);

    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);
    wheelsSpin.push(spinGroup);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinGroup.add(tire);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius * 0.725, 0.015, 14, 40), wheelSpokePrimaryMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = outSign * (wheelWidth * 0.45);
    spinGroup.add(lip);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.71, wheelRadius * 0.71, wheelWidth * 0.86, 36, 1, true),
      darkAlloyMat
    );
    barrel.rotation.z = Math.PI / 2;
    spinGroup.add(barrel);

    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.58, wheelRadius * 0.58, 0.032, 32),
      rotorMat
    );
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = outSign * 0.035;
    spinGroup.add(rotor);

    // Concave Sculpted ExtrudeGeometry 5-Twin-Y-Spoke Style 826M Wheels (10 Y-branches)
    for (let s = 0; s < 5; s++) {
      const yPair = new THREE.Mesh(
        spokeGeo,
        s % 2 === 0 ? wheelSpokePrimaryMat : wheelSpokeSecondaryMat
      );
      const angle = (s / 5) * Math.PI * 2;
      yPair.position.x = outSign * (wheelWidth * 0.34);
      yPair.rotation.x = angle;
      // Subtle concave dish angle inward toward center hub
      yPair.rotation.z = -outSign * 0.11;
      spinGroup.add(yPair);
    }

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.055, 24), darkAlloyMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.x = outSign * (wheelWidth * 0.28);
    spinGroup.add(hub);

    for (let b = 0; b < 5; b++) {
      const ba = (b / 5) * Math.PI * 2;
      const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 8), satinSilverMat);
      lug.rotation.z = Math.PI / 2;
      lug.position.set(outSign * (wheelWidth * 0.312), Math.cos(ba) * 0.058, Math.sin(ba) * 0.058);
      spinGroup.add(lug);
    }

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.02, 28), bmwLogoMat);
    cap.rotation.z = outSign > 0 ? -Math.PI / 2 : Math.PI / 2;
    cap.position.x = outSign * (wheelWidth * 0.316);
    spinGroup.add(cap);

    if (!wp.front) {
      const anchor = new THREE.Object3D();
      anchor.position.set(wp.x, 0.04, wp.z + 0.12);
      root.add(anchor);
      rearWheelAnchors.push(anchor);
    }
  }

  // =========================================================================
  // 6. DETAILED MODERN BMW G82 COCKPIT (Curved iDrive 8.5 + Roundel Steering)
  // =========================================================================
  const interior = new THREE.Group();
  interior.name = 'bmw_cockpit_interior';
  bodyGroup.add(interior);

  const dashMain = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.22, 0.56), leatherMat);
  dashMain.position.set(0, 0.84, -0.56);
  interior.add(dashMain);

  const dashBrow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.42, 16, 1, false, 0, Math.PI), leatherMat);
  dashBrow.rotation.z = Math.PI / 2;
  dashBrow.position.set(0, 0.86, -0.32);
  interior.add(dashBrow);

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

  // True Curved Panoramic BMW iDrive 8.5 Dual Display Screen (curved cylindrical arc section!)
  const curvedArc = Math.PI * 0.17;
  const curvedR = 2.65;
  const displayPivot = new THREE.Group();
  displayPivot.position.set(-0.08, 0.97, -0.34);
  displayPivot.rotation.y = -0.10;
  displayPivot.rotation.x = -0.05;
  interior.add(displayPivot);

  const bezelGeo = new THREE.CylinderGeometry(curvedR + 0.012, curvedR + 0.012, 0.23, 28, 1, true, -curvedArc * 0.51, curvedArc * 1.02);
  const displayBezel = new THREE.Mesh(bezelGeo, glossBlackMat);
  displayBezel.position.z = curvedR;
  displayBezel.rotation.y = Math.PI;
  displayPivot.add(displayBezel);

  const screenGeo = new THREE.CylinderGeometry(curvedR, curvedR, 0.205, 28, 1, true, -curvedArc * 0.49, curvedArc * 0.98);
  const screenMat = new THREE.MeshBasicMaterial({ map: clusterCanvas.texture, side: THREE.DoubleSide });
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.z = curvedR;
  screenMesh.rotation.y = Math.PI;
  displayPivot.add(screenMesh);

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

  const topStripe = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.0252, 12, 12, 0.16), accentBlueMat);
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
  const botSpokeInset = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.028), carbonMat);
  botSpokeInset.position.set(0, -0.11, -0.006);
  steeringWheel.add(botSpokeInset);

  for (const sx of [-0.11, 0.11]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.036, 0.03), glossBlackMat);
    pad.position.set(sx, -0.006, 0.002);
    steeringWheel.add(pad);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.032), accentBlueMat);
    accent.position.set(sx + (sx < 0 ? 0.022 : -0.022), 0.006, 0.003);
    steeringWheel.add(accent);
  }

  for (const px of [-0.12, 0.12]) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.01), carbonMat);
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
    const mBtn = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.032, 0.016), accentBlueMat);
    mBtn.position.set(mx, 0.055, -0.006);
    steeringWheel.add(mBtn);
  }

  const rvmStem = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.09, 0.024), glossBlackMat);
  rvmStem.position.set(0, 1.26, -0.36);
  interior.add(rvmStem);
  const rvmHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.062, 0.028), glossBlackMat);
  rvmHousing.position.set(0, 1.205, -0.35);
  interior.add(rvmHousing);

  // M Carbon Bucket Seats + Headliner + Door Cards + Rear Bulkhead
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
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.125), accentBlueMat);
    stripe.position.set(sx, 0.99, 0.66);
    stripe.rotation.x = -0.22;
    interior.add(stripe);
  }

  const headliner = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.025, 1.42), darkLinerMat);
  headliner.position.set(0, 1.305, 0.22);
  interior.add(headliner);
  const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.44, 0.48), leatherAccentMat);
  rearBulkhead.position.set(0, 0.66, 1.06);
  interior.add(rearBulkhead);
  for (const side of [-1, 1]) {
    const doorCard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 1.12), leatherAccentMat);
    doorCard.position.set(side * 0.68, 0.62, 0.14);
    interior.add(doorCard);
  }

  const cockpitCameraAnchor = new THREE.Object3D();
  cockpitCameraAnchor.position.set(-0.33, 1.06, 0.30);
  bodyGroup.add(cockpitCameraAnchor);

  const cockpitLookAnchor = new THREE.Object3D();
  cockpitLookAnchor.position.set(-0.20, 0.89, -2.2);
  bodyGroup.add(cockpitLookAnchor);

  // --- Dynamic Customization Controls ---
  const setPaintFinish = (finish: BmwPaintFinish) => {
    paintMaterial.color.set(finish.hex);
    paintMaterial.metalness = finish.metalness;
    paintMaterial.roughness = finish.roughness;
    paintMaterial.clearcoat = finish.clearcoat;
    paintMaterial.clearcoatRoughness = finish.clearcoatRoughness;
  };

  const applyVariant = (variant: M4VariantId) => {
    csAeroGroup.visible = variant === 'cs' || variant === 'gt_aero';
    gtWingGroup.visible = variant === 'gt_aero';
    ducktailSpoiler.visible = variant !== 'gt_aero';
  };

  const applyWheelFinish = (wf: WheelFinishId) => {
    if (wf === 'jet_black') {
      wheelSpokePrimaryMat.color.set('#14171c');
      wheelSpokeSecondaryMat.color.set('#0b0d11');
      wheelSpokePrimaryMat.roughness = 0.24;
    } else if (wf === 'frozen_silver') {
      wheelSpokePrimaryMat.color.set('#e2e6ec');
      wheelSpokeSecondaryMat.color.set('#c4c9cf');
      wheelSpokePrimaryMat.roughness = 0.32;
    } else {
      // bicolor 826M
      wheelSpokePrimaryMat.color.set('#d5dce4');
      wheelSpokeSecondaryMat.color.set('#161a22');
      wheelSpokePrimaryMat.roughness = 0.26;
    }
  };

  const applyCaliperFinish = (cf: CaliperFinishId) => {
    if (cf === 'stealth_black') {
      caliperMat.color.set('#181c24');
    } else if (cf === 'chrome_silver') {
      caliperMat.color.set('#cfd6de');
    } else {
      caliperMat.color.set('#1c69d4');
    }
  };

  let currentPlateText = 'M · M4 G82';
  const setPlateText = (text: string) => {
    const next = (text || 'M · M4 G82').toUpperCase().slice(0, 11);
    if (next === currentPlateText) return;
    currentPlateText = next;
    renderLicensePlateToCanvas(plateCanvas, next);
    plateTex.needsUpdate = true;
  };

  const setBuildConfig = (config: CarBuildConfig) => {
    const paint = BMW_PAINTS.find((p) => p.id === config.paintId);
    if (paint) setPaintFinish(paint);
    applyVariant(config.variant);
    applyWheelFinish(config.wheelFinish);
    applyCaliperFinish(config.caliperFinish);
    setPlateText(config.plateText);
  };

  const setHeadlights = (on: boolean) => {
    drlMat.emissiveIntensity = on ? 4.2 : 0.45;
    drlBlueMat.emissiveIntensity = on ? 3.2 : 0.2;
    for (const s of headlightSpots) s.intensity = on ? 28 : 0;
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
    taillightMat.emissiveIntensity = 1.6 + intensity01 * 2.6;
    taillightCoreMat.emissiveIntensity = 1.8 + intensity01 * 3.0;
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
    radiatorTex.dispose();
    deckBadgeTex.dispose();
    shadowTex.dispose();
    plateTex.dispose();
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
    setBuildConfig,
    setPlateText,
    setHeadlights,
    setStartButtonProgress,
    setExhaustFlash,
    setWheelSpinAndSteer,
    setAmbientGlow,
    setBrakeGlow,
    dispose,
  };
}
