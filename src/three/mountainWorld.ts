import * as THREE from 'three';
import type { AlpineTimeOfDay } from '../types';
import { createChevronSignTexture, createRoadTexture, createRockDetailTexture } from './textures';

/**
 * Enhanced photorealistic Alpine Mountain Pass & Deep Valley Hairpin world.
 * Features bump-mapped asphalt with sandy dusty edges, rock strata cliffs,
 * snow-capped towering peaks, hairpin chevron signs, animated shimmering
 * glacier river, multi-layer drifting valley cloud deck, 340+ spruce pines,
 * and sharp granite cliff outcrops.
 */
export interface MountainWorld {
  root: THREE.Group;
  roadCurve: THREE.CatmullRomCurve3;
  roadLength: number;
  roadHalfWidth: number;
  sampleRoadFrame: (u: number) => {
    position: THREE.Vector3;
    tangent: THREE.Vector3;
    right: THREE.Vector3;
    up: THREE.Vector3;
  };
  updateEnvironment: (elapsed: number, dt: number) => void;
  setTimeOfDay: (timeOfDay: AlpineTimeOfDay) => void;
  landmarks: {
    startU: number;
    cockpitEndU: number;
    chaseEndU: number;
    hairpinEntryU: number;
    hairpinApexU: number;
    hairpinExitU: number;
    endU: number;
  };
  dispose: () => void;
}

const _tmpV = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

export function buildMountainWorld(): MountainWorld {
  const root = new THREE.Group();
  root.name = 'alpine_mountain_world';

  const roadHalfWidth = 5.8;

  const controlPoints = [
    new THREE.Vector3(0, 42, 180),
    new THREE.Vector3(0, 42, 110),
    new THREE.Vector3(0, 42, 35),
    new THREE.Vector3(2, 41.5, -45),
    new THREE.Vector3(16, 40.5, -118),
    new THREE.Vector3(46, 39.5, -172),
    // Hairpin cliff apex — overlooking deep misty valley
    new THREE.Vector3(82, 39.0, -214),
    new THREE.Vector3(96, 38.8, -264),
    new THREE.Vector3(70, 39.5, -310),
    new THREE.Vector3(22, 41.0, -328),
    new THREE.Vector3(-42, 42.5, -320),
    new THREE.Vector3(-115, 44.0, -296),
    new THREE.Vector3(-190, 46.0, -270),
  ];

  const roadCurve = new THREE.CatmullRomCurve3(controlPoints, false, 'centripetal', 0.5);
  const roadLength = roadCurve.getLength();

  const sampleRoadFrame = (uRaw: number) => {
    const u = Math.max(0.001, Math.min(0.999, uRaw));
    const position = roadCurve.getPointAt(u);
    const tangent = roadCurve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, _worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
    return { position, tangent, right, up };
  };

  const sampleCount = 280;
  const roadSamples: Array<{ x: number; y: number; z: number; rx: number; rz: number }> = [];
  for (let i = 0; i <= sampleCount; i++) {
    const f = sampleRoadFrame(i / sampleCount);
    roadSamples.push({ x: f.position.x, y: f.position.y, z: f.position.z, rx: f.right.x, rz: f.right.z });
  }

  const nearestRoadInfo = (x: number, z: number) => {
    let bestDistSq = Infinity;
    let bestY = 40;
    let sideSign = 1;
    for (let i = 0; i < roadSamples.length; i++) {
      const s = roadSamples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestY = s.y;
        sideSign = dx * s.rx + dz * s.rz >= 0 ? 1 : -1;
      }
    }
    return { dist: Math.sqrt(bestDistSq), roadY: bestY, sideSign };
  };

  // =========================================================================
  // 1. ASPHALT HIGHWAY, SAND/GRAVEL SHOULDERS & RETAINING CLIFF WALL
  // =========================================================================
  const { map: roadMap, roughnessMap: roadRough, bumpMap: roadBump } = createRoadTexture();
  roadMap.repeat.set(1, Math.round(roadLength / 14));
  roadRough.repeat.set(1, Math.round(roadLength / 14));
  roadBump.repeat.set(1, Math.round(roadLength / 14));

  const segs = 340;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const apronPos: number[] = [];
  const apronIdx: number[] = [];

  const skirtPositions: number[] = [];
  const skirtIndices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const { position, right } = sampleRoadFrame(u);

    // Main asphalt road edges
    positions.push(
      position.x - right.x * roadHalfWidth,
      position.y,
      position.z - right.z * roadHalfWidth
    );
    uvs.push(0, u);
    positions.push(
      position.x + right.x * roadHalfWidth,
      position.y,
      position.z + right.z * roadHalfWidth
    );
    uvs.push(1, u);

    // Wider dusty sand/gravel runoff apron flanking road so drift kicks up REAL sand!
    apronPos.push(
      position.x - right.x * (roadHalfWidth + 3.2),
      position.y - 0.14,
      position.z - right.z * (roadHalfWidth + 3.2)
    );
    apronPos.push(
      position.x + right.x * (roadHalfWidth + 2.4),
      position.y - 0.1,
      position.z + right.z * (roadHalfWidth + 2.4)
    );

    // Retaining rock cliff wall plunging from outer shoulder into the valley
    const ox = position.x + right.x * (roadHalfWidth + 0.5);
    const oz = position.z + right.z * (roadHalfWidth + 0.5);
    skirtPositions.push(ox, position.y - 0.04, oz);
    skirtPositions.push(ox + right.x * 11, position.y - 38, oz + right.z * 11);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
      apronIdx.push(a, b, c, b, d, c);
      skirtIndices.push(a, b, c, b, d, c);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadMap,
    roughnessMap: roadRough,
    bumpMap: roadBump,
    bumpScale: 0.035,
    roughness: 0.78,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  // Dusty sand & gravel shoulder apron beneath asphalt
  const apronGeo = new THREE.BufferGeometry();
  apronGeo.setAttribute('position', new THREE.Float32BufferAttribute(apronPos, 3));
  apronGeo.setIndex(apronIdx);
  apronGeo.computeVertexNormals();
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0xa8967c, // Realistic dry mountain sand / gravel
    roughness: 0.96,
    metalness: 0.02,
  });
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.receiveShadow = true;
  root.add(apronMesh);

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPositions, 3));
  skirtGeo.setIndex(skirtIndices);
  skirtGeo.computeVertexNormals();
  const { map: rockMap, bumpMap: rockBump } = createRockDetailTexture();
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x3b424c,
    map: rockMap,
    bumpMap: rockBump,
    bumpScale: 0.45,
    roughness: 0.94,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.receiveShadow = true;
  root.add(skirtMesh);

  // =========================================================================
  // 2. CLIFFSIDE STEEL GUARDRAIL, CHEVRON CORNER SIGNS & REFLECTOR BOLLARDS
  // =========================================================================
  const postCount = 160;
  const postGeo = new THREE.BoxGeometry(0.14, 0.96, 0.14);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ae, metalness: 0.82, roughness: 0.34 });
  const postInstances = new THREE.InstancedMesh(postGeo, postMat, postCount);

  const railPts: THREE.Vector3[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < postCount; i++) {
    const u = i / (postCount - 1);
    const f = sampleRoadFrame(u);
    const rx = f.position.x + f.right.x * (roadHalfWidth + 0.28);
    const rz = f.position.z + f.right.z * (roadHalfWidth + 0.28);
    dummy.position.set(rx, f.position.y + 0.46, rz);
    dummy.rotation.set(0, Math.atan2(f.tangent.x, f.tangent.z), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInstances.setMatrixAt(i, dummy.matrix);
    railPts.push(new THREE.Vector3(rx, f.position.y + 0.78, rz));
  }
  postInstances.instanceMatrix.needsUpdate = true;
  postInstances.computeBoundingSphere();
  root.add(postInstances);

  const railCurve = new THREE.CatmullRomCurve3(railPts);
  const railGeo = new THREE.TubeGeometry(railCurve, 240, 0.115, 6, false);
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd0d7df, metalness: 0.85, roughness: 0.26 });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  railMesh.castShadow = true;
  root.add(railMesh);

  // Hairpin chevron corner signs along cliff edge (classic touge / alpine pass landmark!)
  const chevronTex = createChevronSignTexture();
  const chevronMat = new THREE.MeshStandardMaterial({
    map: chevronTex,
    emissiveMap: chevronTex,
    emissive: 0x264878,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.2,
  });
  const signBackMat = new THREE.MeshStandardMaterial({ color: 0x22262d, metalness: 0.7, roughness: 0.4 });
  const chevronPositions = [0.55, 0.59, 0.63, 0.67, 0.71, 0.75];
  for (const cu of chevronPositions) {
    const f = sampleRoadFrame(cu);
    const sx = f.position.x + f.right.x * (roadHalfWidth + 1.05);
    const sz = f.position.z + f.right.z * (roadHalfWidth + 1.05);
    const signGroup = new THREE.Group();
    signGroup.position.set(sx, f.position.y, sz);
    signGroup.rotation.y = Math.atan2(-f.tangent.x, -f.tangent.z);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.2, 8), signBackMat);
    pole.position.y = 1.1;
    signGroup.add(pole);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.84, 0.05), [
      signBackMat, signBackMat, signBackMat, signBackMat, chevronMat, signBackMat,
    ]);
    panel.position.y = 1.9;
    panel.castShadow = true;
    signGroup.add(panel);
    root.add(signGroup);
  }

  // Roadside reflector bollards
  const bollardCount = 92;
  const bollardGeo = new THREE.BoxGeometry(0.14, 0.9, 0.08);
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.48 });
  const bollardMesh = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardCount * 2);
  const reflectorGeo = new THREE.BoxGeometry(0.15, 0.13, 0.09);
  const reflectorMat = new THREE.MeshStandardMaterial({
    color: 0x5ca4ff,
    emissive: 0x1c69d4,
    emissiveIntensity: 1.9,
  });
  const reflectorMesh = new THREE.InstancedMesh(reflectorGeo, reflectorMat, bollardCount * 2);

  let bi = 0;
  for (let i = 0; i < bollardCount; i++) {
    const u = i / (bollardCount - 1);
    const f = sampleRoadFrame(u);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    for (const side of [-1, 1]) {
      const bx = f.position.x + f.right.x * side * (roadHalfWidth + 0.65);
      const bz = f.position.z + f.right.z * side * (roadHalfWidth + 0.65);
      dummy.position.set(bx, f.position.y + 0.44, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      bollardMesh.setMatrixAt(bi, dummy.matrix);
      dummy.position.set(bx, f.position.y + 0.72, bz);
      dummy.updateMatrix();
      reflectorMesh.setMatrixAt(bi, dummy.matrix);
      bi++;
    }
  }
  bollardMesh.instanceMatrix.needsUpdate = true;
  bollardMesh.computeBoundingSphere();
  reflectorMesh.instanceMatrix.needsUpdate = true;
  reflectorMesh.computeBoundingSphere();
  root.add(bollardMesh, reflectorMesh);

  // =========================================================================
  // 3. REALISTIC STRATA-TEXTURED ALPINE TERRAIN, DEEP VALLEY & SNOW PEAKS
  // =========================================================================
  const tSize = 1800;
  const tSegs = 160;
  const terrainGeo = new THREE.PlaneGeometry(tSize, tSize, tSegs, tSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const fbm = (x: number, z: number) => {
    const n1 = Math.sin(x * 0.0076) * Math.cos(z * 0.0068) * 68;
    const n2 = Math.sin(x * 0.018 + 1.4) * Math.sin(z * 0.02 - 0.8) * 28;
    const n3 = Math.cos(x * 0.042 - 0.7) * Math.cos(z * 0.036 + 1.2) * 11;
    const n4 = Math.sin(x * 0.088 + 2.1) * Math.cos(z * 0.092) * 4.2;
    return n1 + n2 + n3 + n4;
  };

  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const cValleyFloor = new THREE.Color('#141c27');
  const cSandBank = new THREE.Color('#8f7f67');
  const cSlateRock = new THREE.Color('#2c3542');
  const cHighShale = new THREE.Color('#637082');
  const cSnow = new THREE.Color('#f0f5fc');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i) - 120;
    tPos.setZ(i, z);

    const info = nearestRoadInfo(x, z);
    const roadDist = info.dist;

    const valleyX = x - 195;
    const valleyZ = z + 215;
    const valleyDist = Math.sqrt(valleyX * valleyX * 0.62 + valleyZ * valleyZ * 0.5);
    const valleyBasin = -50 - Math.max(0, 140 - valleyDist) * 0.36;

    const radialDist = Math.sqrt(x * x + (z + 120) * (z + 120));
    const ridgeMask = THREE.MathUtils.smoothstep(radialDist, 280, 680);
    const peakHeight = ridgeMask * (135 + Math.abs(fbm(x * 1.12, z * 1.12)) * 1.72);

    let naturalH: number;
    if (info.sideSign > 0) {
      const drop = Math.min(1, Math.max(0, (roadDist - 8.5) / 86));
      const smoothDrop = drop * drop * (3 - 2 * drop);
      naturalH = THREE.MathUtils.lerp(info.roadY - 2.5, valleyBasin + fbm(x, z) * 0.38, smoothDrop) + peakHeight * 0.92;
    } else {
      const rise = Math.min(1, Math.max(0, (roadDist - 9.5) / 145));
      naturalH = info.roadY - 0.7 + rise * (54 + Math.abs(fbm(x, z)) * 0.98) + peakHeight * 0.72;
    }

    let finalH = naturalH;
    if (roadDist < 12.8) {
      const blend = THREE.MathUtils.smoothstep(roadDist, 7.2, 12.8);
      finalH = THREE.MathUtils.lerp(info.roadY - 0.55, naturalH, blend);
    }
    tPos.setY(i, finalH);

    // Rich biome coloration blending dusty sand near road shoulder -> rock cliffs -> snow-capped peaks!
    const slopeNoise = fbm(x * 1.7, z * 1.7) * 0.14;
    if (roadDist < 16 && finalH > 35) {
      const sb = THREE.MathUtils.smoothstep(roadDist, 7.8, 16);
      tmpColor.lerpColors(cSandBank, cSlateRock, sb);
    } else if (finalH > 88 + slopeNoise * 38) {
      const s = THREE.MathUtils.smoothstep(finalH, 86, 132);
      tmpColor.lerpColors(cHighShale, cSnow, s);
    } else if (finalH > 42) {
      const s = THREE.MathUtils.smoothstep(finalH, 42, 92);
      tmpColor.lerpColors(cSlateRock, cHighShale, s);
    } else if (finalH > -18) {
      const s = THREE.MathUtils.smoothstep(finalH, -18, 42);
      tmpColor.lerpColors(cValleyFloor, cSlateRock, s);
    } else {
      tmpColor.copy(cValleyFloor);
    }

    tColors[i * 3] = tmpColor.r;
    tColors[i * 3 + 1] = tmpColor.g;
    tColors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: rockMap,
    bumpMap: rockBump,
    bumpScale: 0.65,
    roughness: 0.9,
    metalness: 0.05,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // --- ANIMATED SHIMMERING GLACIER RIVER winding across the deep valley floor ---
  const riverCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(250, -52, 90),
    new THREE.Vector3(212, -52, -70),
    new THREE.Vector3(244, -52, -215),
    new THREE.Vector3(198, -52, -355),
    new THREE.Vector3(110, -52, -490),
  ]);
  const riverGeo = new THREE.TubeGeometry(riverCurve, 90, 28, 8, false);
  riverGeo.scale(1, 0.06, 1);
  riverGeo.translate(0, -49.5, 0);

  const riverTex = rockBump.clone();
  riverTex.needsUpdate = true;
  riverTex.wrapS = riverTex.wrapT = THREE.RepeatWrapping;
  riverTex.repeat.set(4, 16);

  const riverMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c69d4,
    bumpMap: riverTex,
    bumpScale: 0.25,
    roughness: 0.12,
    metalness: 0.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.85,
  });
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  root.add(riverMesh);

  // --- MULTI-LAYER DRIFTING VOLUMETRIC VALLEY CLOUD DECK ---
  const cloudLayers: THREE.Mesh[] = [];
  for (let cl = 0; cl < 3; cl++) {
    const cloudGeo = new THREE.PlaneGeometry(1150, 1150);
    const cloudMat = new THREE.MeshBasicMaterial({
      color: cl === 0 ? 0xdde8f5 : 0xb8cae0,
      transparent: true,
      opacity: 0.12 + cl * 0.04,
      depthWrite: false,
    });
    const plane = new THREE.Mesh(cloudGeo, cloudMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(220 + cl * 35, -34 + cl * 11, -220 - cl * 25);
    root.add(plane);
    cloudLayers.push(plane);
  }

  // --- 340+ INSTANCED ALPINE EVERGREEN PINES & 115 GRANITE CLIFF BOULDERS ---
  const treeCount = 340;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.4, 3.0, 6);
  trunkGeo.translate(0, 1.5, 0);
  const crownGeo1 = new THREE.ConeGeometry(2.7, 5.4, 7);
  crownGeo1.translate(0, 4.6, 0);
  const crownGeo2 = new THREE.ConeGeometry(2.0, 4.6, 7);
  crownGeo2.translate(0, 7.5, 0);
  const crownGeo3 = new THREE.ConeGeometry(1.2, 3.4, 7);
  crownGeo3.translate(0, 9.8, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.95 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1a2c3d, roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns1 = new THREE.InstancedMesh(crownGeo1, pineMat, treeCount);
  const crowns2 = new THREE.InstancedMesh(crownGeo2, pineMat, treeCount);
  const crowns3 = new THREE.InstancedMesh(crownGeo3, pineMat, treeCount);
  trunks.castShadow = true;
  crowns1.castShadow = true;

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let ti = 0;
  const tintColor = new THREE.Color();
  for (let attempt = 0; attempt < 1200 && ti < treeCount; attempt++) {
    const u = rand();
    const f = sampleRoadFrame(u);
    const side = rand() > 0.34 ? -1 : 1;
    const dist = 11.2 + rand() * 68;
    const tx = f.position.x + f.right.x * side * dist;
    const tz = f.position.z + f.right.z * side * dist;
    const info = nearestRoadInfo(tx, tz);
    if (info.dist < 10.2) continue;

    let ty = f.position.y;
    if (side > 0) {
      const drop = Math.min(1, Math.max(0, (info.dist - 8.5) / 86));
      const smoothDrop = drop * drop * (3 - 2 * drop);
      ty = THREE.MathUtils.lerp(info.roadY - 2.6, -48, smoothDrop);
      if (ty < -18) continue;
    } else {
      const rise = Math.min(1, Math.max(0, (info.dist - 9.5) / 145));
      ty = info.roadY - 1.2 + rise * 48;
    }

    const scale = 0.7 + rand() * 0.95;
    dummy.position.set(tx, ty - 0.6, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(ti, dummy.matrix);
    crowns1.setMatrixAt(ti, dummy.matrix);
    crowns2.setMatrixAt(ti, dummy.matrix);
    crowns3.setMatrixAt(ti, dummy.matrix);

    const shade = 0.75 + rand() * 0.5;
    tintColor.setRGB(0.11 * shade, 0.18 * shade, 0.25 * shade);
    crowns1.setColorAt(ti, tintColor);
    crowns2.setColorAt(ti, tintColor);
    // Crisp frosted tips on upper tier
    tintColor.setRGB(0.32 * shade, 0.42 * shade, 0.52 * shade);
    crowns3.setColorAt(ti, tintColor);
    ti++;
  }

  trunks.count = ti;
  crowns1.count = ti;
  crowns2.count = ti;
  crowns3.count = ti;
  trunks.instanceMatrix.needsUpdate = true;
  crowns1.instanceMatrix.needsUpdate = true;
  crowns2.instanceMatrix.needsUpdate = true;
  crowns3.instanceMatrix.needsUpdate = true;
  if (crowns1.instanceColor) crowns1.instanceColor.needsUpdate = true;
  if (crowns2.instanceColor) crowns2.instanceColor.needsUpdate = true;
  if (crowns3.instanceColor) crowns3.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns1.computeBoundingSphere();
  crowns2.computeBoundingSphere();
  crowns3.computeBoundingSphere();
  root.add(trunks, crowns1, crowns2, crowns3);

  // Granite Cliff Outcrops
  const rockCount = 115;
  const rockGeo = new THREE.DodecahedronGeometry(1.7, 1);
  const rockInstMat = new THREE.MeshStandardMaterial({
    color: 0x454d58,
    map: rockMap,
    bumpMap: rockBump,
    bumpScale: 0.45,
    roughness: 0.92,
    metalness: 0.05,
  });
  const rocks = new THREE.InstancedMesh(rockGeo, rockInstMat, rockCount);
  let ri = 0;
  for (let attempt = 0; attempt < 360 && ri < rockCount; attempt++) {
    const u = rand();
    const f = sampleRoadFrame(u);
    const dist = 8.4 + rand() * 26;
    const rx = f.position.x - f.right.x * dist;
    const rz = f.position.z - f.right.z * dist;
    const info = nearestRoadInfo(rx, rz);
    if (info.dist < 7.6) continue;

    const ry = info.roadY - 0.5 + (dist - 8.4) * 0.36;
    _tmpV.set(0.85 + rand() * 2.4, 0.5 + rand() * 1.65, 0.85 + rand() * 2.2);
    dummy.position.set(rx, ry, rz);
    dummy.rotation.set(rand() * 2, rand() * 2, rand() * 2);
    dummy.scale.copy(_tmpV);
    dummy.updateMatrix();
    rocks.setMatrixAt(ri, dummy.matrix);
    ri++;
  }
  rocks.count = ri;
  rocks.instanceMatrix.needsUpdate = true;
  rocks.computeBoundingSphere();
  root.add(rocks);

  // --- 360° DISTANT TOWERING SNOW-CAPPED ALPINE HORIZON PEAK RING ---
  const ridgePeakGeo = new THREE.ConeGeometry(1, 1, 5);
  ridgePeakGeo.translate(0, 0.5, 0);
  const ridgePeakMat = new THREE.MeshStandardMaterial({
    color: 0xb8cae0,
    roughness: 0.92,
    metalness: 0.04,
  });
  const peakRingCount = 34;
  const peakRing = new THREE.InstancedMesh(ridgePeakGeo, ridgePeakMat, peakRingCount);
  for (let p = 0; p < peakRingCount; p++) {
    const ang = (p / peakRingCount) * Math.PI * 2;
    const radius = 820 + (p % 3) * 140;
    const px = Math.cos(ang) * radius;
    const pz = Math.sin(ang) * radius - 140;
    const h = 190 + ((p * 73) % 165);
    const w = 155 + ((p * 41) % 95);
    dummy.position.set(px, -30, pz);
    dummy.rotation.set(0, ang + (p % 5) * 0.4, 0);
    dummy.scale.set(w, h, w * 0.85);
    dummy.updateMatrix();
    peakRing.setMatrixAt(p, dummy.matrix);
    tintColor.setRGB(0.70 + (p % 4) * 0.06, 0.77 + (p % 3) * 0.05, 0.86 + (p % 2) * 0.05);
    peakRing.setColorAt(p, tintColor);
  }
  peakRing.instanceMatrix.needsUpdate = true;
  if (peakRing.instanceColor) peakRing.instanceColor.needsUpdate = true;
  peakRing.computeBoundingSphere();
  root.add(peakRing);

  // --- ATMOSPHERIC GLOWING ALPINE SUN DISK & HALO SPRITE ---
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = 256;
  sunCanvas.height = 256;
  const sctx = sunCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(220,238,255,0.85)');
  grad.addColorStop(0.45, 'rgba(130,180,245,0.28)');
  grad.addColorStop(1.0, 'rgba(130,180,245,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);
  const sunTex = new THREE.CanvasTexture(sunCanvas);
  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  sunSprite.position.set(-460, 420, -480);
  sunSprite.scale.set(280, 280, 1);
  root.add(sunSprite);

  const updateEnvironment = (elapsed: number, dt: number) => {
    // Animate glittering glacier river flow
    riverTex.offset.y -= dt * 0.25;
    // Gently drift valley mist cloud bank across canyon abyss
    for (let i = 0; i < cloudLayers.length; i++) {
      cloudLayers[i].position.x = 220 + i * 35 + Math.sin(elapsed * 0.06 + i * 2.1) * 42;
      cloudLayers[i].position.z = -220 - i * 25 + Math.cos(elapsed * 0.05 + i * 1.4) * 32;
    }
  };

  const dispose = () => {
    roadMap.dispose();
    roadRough.dispose();
    roadBump.dispose();
    rockMap.dispose();
    rockBump.dispose();
    chevronTex.dispose();
    riverTex.dispose();
    sunTex.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  const setTimeOfDay = (timeOfDay: AlpineTimeOfDay) => {
    if (timeOfDay === 'night') {
      sunSprite.position.set(-460, 320, -480);
      sunSprite.scale.set(140, 140, 1);
      (sunSprite.material as THREE.SpriteMaterial).color.set('#b8d4ff');
      (sunSprite.material as THREE.SpriteMaterial).opacity = 0.72;
      reflectorMat.emissiveIntensity = 3.2;
      chevronMat.emissiveIntensity = 1.15;
      ridgePeakMat.color.set('#28364a');
      cloudLayers.forEach((cl, idx) => {
        const m = cl.material as THREE.MeshBasicMaterial;
        m.color.set(idx === 0 ? '#2b3b52' : '#1b2638');
        m.opacity = 0.14 + idx * 0.03;
      });
    } else if (timeOfDay === 'golden_hour') {
      sunSprite.position.set(-480, 145, -480);
      sunSprite.scale.set(340, 340, 1);
      (sunSprite.material as THREE.SpriteMaterial).color.set('#ffd9b0');
      (sunSprite.material as THREE.SpriteMaterial).opacity = 0.96;
      reflectorMat.emissiveIntensity = 2.4;
      chevronMat.emissiveIntensity = 0.65;
      ridgePeakMat.color.set('#c4b4ad');
      cloudLayers.forEach((cl, idx) => {
        const m = cl.material as THREE.MeshBasicMaterial;
        m.color.set(idx === 0 ? '#e5cfc0' : '#a8a6ba');
        m.opacity = 0.14 + idx * 0.04;
      });
    } else {
      sunSprite.position.set(-460, 420, -480);
      sunSprite.scale.set(280, 280, 1);
      (sunSprite.material as THREE.SpriteMaterial).color.set('#ffffff');
      (sunSprite.material as THREE.SpriteMaterial).opacity = 1.0;
      reflectorMat.emissiveIntensity = 1.8;
      chevronMat.emissiveIntensity = 0.45;
      ridgePeakMat.color.set('#b8cae0');
      cloudLayers.forEach((cl, idx) => {
        const m = cl.material as THREE.MeshBasicMaterial;
        m.color.set(idx === 0 ? '#dde8f5' : '#b8cae0');
        m.opacity = 0.12 + idx * 0.04;
      });
    }
  };

  return {
    root,
    roadCurve,
    roadLength,
    roadHalfWidth,
    sampleRoadFrame,
    updateEnvironment,
    setTimeOfDay,
    landmarks: {
      startU: 0.06,
      cockpitEndU: 0.36,
      chaseEndU: 0.52,
      hairpinEntryU: 0.56,
      hairpinApexU: 0.68,
      hairpinExitU: 0.80,
      endU: 0.91,
    },
    dispose,
  };
}
