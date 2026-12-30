import * as THREE from 'three';
import type { MountainWorld } from './mountainWorld';

export type TrafficBodyStyle = 'sport_coupe' | 'exec_sedan' | 'touring_suv' | 'gt_super';

export interface TrafficCar {
  id: number;
  style: TrafficBodyStyle;
  mesh: THREE.Group;
  wheels: THREE.Group[];
  u: number;
  laneOffset: number; // +2.95m right lane (+1), -2.95m oncoming left lane (-1)
  speedMs: number;
  direction: 1 | -1;
  length: number;
  width: number;
  overtakenScored: boolean;
}

/**
 * Procedural Two-Way Alpine Pass Traffic System.
 * Features 4 sculpted car designs (Sport Coupe, Executive Sedan, Touring SUV, GT Exotic)
 * running continuously in both lanes (+2.95m forward lane and -2.95m oncoming lane),
 * with near-miss overtake scoring and bumper collision detection for Endless Drive.
 */
export class AlpineTrafficSystem {
  public readonly root: THREE.Group;
  public readonly cars: TrafficCar[] = [];

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];

  constructor(private world: MountainWorld) {
    this.root = new THREE.Group();
    this.root.name = 'alpine_pass_traffic';

    const tireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.23, 20);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.24, 14);
    rimGeo.rotateZ(Math.PI / 2);
    const capGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.25, 10);
    capGeo.rotateZ(Math.PI / 2);

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0e1014, roughness: 0.88, metalness: 0.08 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8d0da, roughness: 0.26, metalness: 0.82 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, metalness: 0.45, roughness: 0.35 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x08101c,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 0.9,
    });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe6f2ff,
      emissiveIntensity: 3.4,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xd0e2ff,
      emissive: 0x1c69d4,
      emissiveIntensity: 2.6,
    });

    this.sharedGeos.push(tireGeo, rimGeo, capGeo);
    this.sharedMats.push(tireMat, rimMat, darkTrimMat, glassMat, headLightMat, tailLightMat);

    // Strictly BMW Logo / Alpine Slate finishes so scene stays chromatically cohesive
    const finishes = [
      { hex: 0xe6ebf0, metalness: 0.18, roughness: 0.28 }, // Alpine White
      { hex: 0x8d97a4, metalness: 0.72, roughness: 0.26 }, // Skyscraper Silver
      { hex: 0x151920, metalness: 0.48, roughness: 0.24 }, // Sapphire Black
      { hex: 0x1d3b66, metalness: 0.56, roughness: 0.26 }, // Deep Bavarian Slate
      { hex: 0xc2c9d2, metalness: 0.68, roughness: 0.25 }, // Chrome Silver
      { hex: 0x2c323b, metalness: 0.42, roughness: 0.30 }, // Dark Graphite
    ];

    // Two-way highway roster: 8 forward (+2.95m) + 8 oncoming (-2.95m) across the mountain pass
    const configs: Array<{
      u: number;
      lane: number;
      speed: number;
      dir: 1 | -1;
      style: TrafficBodyStyle;
      colorIdx: number;
    }> = [
      // Right lane (same direction as hero M4)
      { u: 0.13, lane: 2.95, speed: 16, dir: 1, style: 'exec_sedan', colorIdx: 1 },
      { u: 0.22, lane: 2.95, speed: 19, dir: 1, style: 'touring_suv', colorIdx: 0 },
      { u: 0.31, lane: 2.95, speed: 18, dir: 1, style: 'sport_coupe', colorIdx: 2 },
      { u: 0.41, lane: 2.95, speed: 21, dir: 1, style: 'gt_super', colorIdx: 4 },
      { u: 0.51, lane: 2.95, speed: 15, dir: 1, style: 'touring_suv', colorIdx: 3 },
      { u: 0.61, lane: 2.95, speed: 17, dir: 1, style: 'exec_sedan', colorIdx: 0 },
      { u: 0.73, lane: 2.95, speed: 20, dir: 1, style: 'sport_coupe', colorIdx: 5 },
      { u: 0.85, lane: 2.95, speed: 17, dir: 1, style: 'gt_super', colorIdx: 2 },

      // Left lane (oncoming two-way alpine traffic!)
      { u: 0.18, lane: -2.95, speed: 17, dir: -1, style: 'sport_coupe', colorIdx: 0 },
      { u: 0.28, lane: -2.95, speed: 16, dir: -1, style: 'touring_suv', colorIdx: 5 },
      { u: 0.38, lane: -2.95, speed: 19, dir: -1, style: 'exec_sedan', colorIdx: 4 },
      { u: 0.48, lane: -2.95, speed: 18, dir: -1, style: 'gt_super', colorIdx: 3 },
      { u: 0.58, lane: -2.95, speed: 15, dir: -1, style: 'touring_suv', colorIdx: 1 },
      { u: 0.68, lane: -2.95, speed: 20, dir: -1, style: 'sport_coupe', colorIdx: 2 },
      { u: 0.79, lane: -2.95, speed: 16, dir: -1, style: 'exec_sedan', colorIdx: 0 },
      { u: 0.90, lane: -2.95, speed: 18, dir: -1, style: 'gt_super', colorIdx: 4 },
    ];

    configs.forEach((cfg, idx) => {
      const f = finishes[cfg.colorIdx % finishes.length];
      const paintMat = new THREE.MeshPhysicalMaterial({
        color: f.hex,
        metalness: f.metalness,
        roughness: f.roughness,
        clearcoat: 0.72,
        clearcoatRoughness: 0.10,
        envMapIntensity: 0.65,
      });
      this.sharedMats.push(paintMat);

      const { group, wheels, length, width } = this.buildSculptedVehicle(
        cfg.style,
        paintMat,
        tireGeo,
        rimGeo,
        capGeo,
        tireMat,
        rimMat,
        darkTrimMat,
        glassMat,
        headLightMat,
        tailLightMat
      );
      this.root.add(group);

      this.cars.push({
        id: idx,
        style: cfg.style,
        mesh: group,
        wheels,
        u: cfg.u,
        laneOffset: cfg.lane,
        speedMs: cfg.speed,
        direction: cfg.dir,
        length,
        width,
        overtakenScored: false,
      });
    });

    this.placeAll();
  }

  private buildSculptedVehicle(
    style: TrafficBodyStyle,
    paintMat: THREE.Material,
    tireGeo: THREE.BufferGeometry,
    rimGeo: THREE.BufferGeometry,
    capGeo: THREE.BufferGeometry,
    tireMat: THREE.Material,
    rimMat: THREE.Material,
    darkTrimMat: THREE.Material,
    glassMat: THREE.Material,
    headLightMat: THREE.Material,
    tailLightMat: THREE.Material
  ) {
    const group = new THREE.Group();

    const spec = {
      sport_coupe: { width: 1.84, length: 4.62, profile: 'coupe' },
      exec_sedan: { width: 1.82, length: 4.76, profile: 'sedan' },
      touring_suv: { width: 1.92, length: 4.74, profile: 'suv' },
      gt_super: { width: 1.94, length: 4.48, profile: 'gt' },
    }[style];

    // Extrude side profile along X so every traffic vehicle has sloped windshields, hood & trunk!
    const sideShape = new THREE.Shape();
    if (spec.profile === 'suv') {
      sideShape.moveTo(-2.35, 0.24);
      sideShape.lineTo(-2.35, 0.72);
      sideShape.lineTo(-2.15, 0.86);
      sideShape.lineTo(-1.12, 0.96);
      sideShape.lineTo(-0.56, 1.54);
      sideShape.lineTo(1.58, 1.52);
      sideShape.lineTo(2.15, 1.02);
      sideShape.lineTo(2.35, 0.84);
      sideShape.lineTo(2.35, 0.28);
    } else if (spec.profile === 'gt') {
      sideShape.moveTo(-2.24, 0.16);
      sideShape.lineTo(-2.24, 0.48);
      sideShape.lineTo(-1.82, 0.64);
      sideShape.lineTo(-0.78, 0.76);
      sideShape.lineTo(-0.18, 1.14);
      sideShape.lineTo(0.85, 1.14);
      sideShape.lineTo(1.95, 0.78);
      sideShape.lineTo(2.24, 0.68);
      sideShape.lineTo(2.24, 0.22);
    } else if (spec.profile === 'sedan') {
      sideShape.moveTo(-2.38, 0.19);
      sideShape.lineTo(-2.38, 0.58);
      sideShape.lineTo(-2.05, 0.74);
      sideShape.lineTo(-0.94, 0.86);
      sideShape.lineTo(-0.42, 1.34);
      sideShape.lineTo(0.96, 1.34);
      sideShape.lineTo(1.58, 0.92);
      sideShape.lineTo(2.30, 0.86);
      sideShape.lineTo(2.38, 0.30);
    } else {
      // sport_coupe fastback
      sideShape.moveTo(-2.31, 0.18);
      sideShape.lineTo(-2.31, 0.56);
      sideShape.lineTo(-1.98, 0.73);
      sideShape.lineTo(-0.88, 0.86);
      sideShape.lineTo(-0.32, 1.30);
      sideShape.lineTo(0.75, 1.31);
      sideShape.lineTo(1.88, 0.90);
      sideShape.lineTo(2.31, 0.78);
      sideShape.lineTo(2.31, 0.26);
    }
    sideShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(sideShape, {
      depth: spec.width - 0.12,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    // Rotate so length is along Z (-Z front, +Z rear) and width centered on X
    bodyGeo.translate(0, 0, -(spec.width - 0.12) / 2);
    bodyGeo.rotateY(-Math.PI / 2);
    const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);
    this.sharedGeos.push(bodyGeo);

    // Greenhouse dark glass wrap
    const winH = spec.profile === 'suv' ? 0.42 : spec.profile === 'gt' ? 0.28 : 0.34;
    const winY = spec.profile === 'suv' ? 1.24 : spec.profile === 'gt' ? 0.95 : 1.09;
    const winLen = spec.profile === 'suv' ? 2.18 : spec.profile === 'gt' ? 1.45 : 1.85;
    const winZ = spec.profile === 'suv' ? 0.42 : spec.profile === 'gt' ? 0.36 : 0.28;
    const winGeo = new THREE.BoxGeometry(spec.width * 0.86, winH, winLen);
    const winMesh = new THREE.Mesh(winGeo, glassMat);
    winMesh.position.set(0, winY, winZ);
    group.add(winMesh);
    this.sharedGeos.push(winGeo);

    // Front splitter & diffuser skirt
    const skirtGeo = new THREE.BoxGeometry(spec.width * 0.96, 0.08, spec.length * 0.98);
    const skirt = new THREE.Mesh(skirtGeo, darkTrimMat);
    skirt.position.set(0, 0.20, 0);
    group.add(skirt);
    this.sharedGeos.push(skirtGeo);

    // Front grille (-Z)
    const grGeo = new THREE.BoxGeometry(spec.width * 0.48, spec.profile === 'suv' ? 0.34 : 0.22, 0.08);
    const grille = new THREE.Mesh(grGeo, darkTrimMat);
    grille.position.set(0, spec.profile === 'suv' ? 0.56 : 0.44, -spec.length * 0.5 - 0.01);
    group.add(grille);
    this.sharedGeos.push(grGeo);

    // Aero GT wing if gt_super
    if (spec.profile === 'gt') {
      const wingGeo = new THREE.BoxGeometry(spec.width * 0.88, 0.04, 0.24);
      const wing = new THREE.Mesh(wingGeo, darkTrimMat);
      wing.position.set(0, 1.04, spec.length * 0.44);
      group.add(wing);
      this.sharedGeos.push(wingGeo);
    }

    // Crisp LED headlights (-Z) & modern lightbar taillights (+Z)
    const hlGeo = new THREE.BoxGeometry(0.32, 0.075, 0.06);
    const tlGeo = new THREE.BoxGeometry(0.38, 0.065, 0.06);
    this.sharedGeos.push(hlGeo, tlGeo);
    const lampY = spec.profile === 'suv' ? 0.72 : spec.profile === 'gt' ? 0.50 : 0.62;
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeo, headLightMat);
      hl.position.set(sx * (spec.width * 0.33), lampY, -spec.length * 0.5 - 0.01);
      group.add(hl);

      const tl = new THREE.Mesh(tlGeo, tailLightMat);
      tl.position.set(sx * (spec.width * 0.32), lampY + 0.08, spec.length * 0.5 + 0.01);
      group.add(tl);
    }

    // Exhaust tips (+Z)
    const pipeGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.14, 12);
    pipeGeo.rotateX(Math.PI / 2);
    this.sharedGeos.push(pipeGeo);
    for (const px of [-0.52, 0.52]) {
      const pipe = new THREE.Mesh(pipeGeo, rimMat);
      pipe.position.set(px, 0.23, spec.length * 0.5 + 0.01);
      group.add(pipe);
    }

    // 4 Alloy-rimmed rotating wheels
    const wheels: THREE.Group[] = [];
    const wx = spec.width * 0.48;
    const wzF = -spec.length * 0.31;
    const wzR = spec.length * 0.31;
    for (const [x, z] of [
      [-wx, wzF],
      [wx, wzF],
      [-wx, wzR],
      [wx, wzR],
    ]) {
      const wg = new THREE.Group();
      wg.position.set(x, 0.32, z);
      const t = new THREE.Mesh(tireGeo, tireMat);
      t.castShadow = true;
      const r = new THREE.Mesh(rimGeo, rimMat);
      const c = new THREE.Mesh(capGeo, darkTrimMat);
      wg.add(t, r, c);
      group.add(wg);
      wheels.push(wg);
    }

    return { group, wheels, length: spec.length, width: spec.width };
  }

  public reset(): void {
    const startUs = [
      0.13, 0.22, 0.31, 0.41, 0.51, 0.61, 0.73, 0.85,
      0.18, 0.28, 0.38, 0.48, 0.58, 0.68, 0.79, 0.90,
    ];
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].u = startUs[i] ?? 0.5;
      this.cars[i].overtakenScored = false;
    }
    this.placeAll();
  }

  public update(dt: number, heroU: number, frozen: boolean): void {
    if (!frozen) {
      const len = this.world.roadLength;
      for (const car of this.cars) {
        car.u += (car.speedMs * car.direction * dt) / len;
        if (car.u > 0.95) {
          car.u = 0.05;
          car.overtakenScored = false;
        }
        if (car.u < 0.05) {
          car.u = 0.95;
          car.overtakenScored = false;
        }
        const spin = ((car.speedMs * dt) / 0.32) * car.direction;
        for (const w of car.wheels) w.rotation.x -= spin;
      }
    }
    void heroU;
    this.placeAll();
  }

  /** Evaluates traffic collisions & high-speed overtakes during Endless Drive */
  public checkCollisionAndOvertakes(
    heroU: number,
    heroLateral: number,
    heroSpeedMs: number
  ): { hit: boolean; pushLateral: number; overtakesDelta: number } {
    const roadLen = this.world.roadLength;
    let hit = false;
    let pushLateral = 0;
    let overtakesDelta = 0;

    for (const car of this.cars) {
      const distM = (heroU - car.u) * roadLen;
      const absLon = Math.abs(distM);
      const absLat = Math.abs(heroLateral - car.laneOffset);

      // Physical bumper/fender collision box (~4.4m length, 1.85m width)
      if (absLon < car.length * 0.85 && absLat < (car.width * 0.5 + 0.78)) {
        hit = true;
        pushLateral = heroLateral >= car.laneOffset ? 1 : -1;
      }

      // Near-miss / overtake detection when sweeping past above 70 km/h
      if (!car.overtakenScored && heroSpeedMs > 19 && distM > 2.5 && distM < 9 && absLat >= 1.5 && absLat < 4.5) {
        car.overtakenScored = true;
        overtakesDelta += 1;
      } else if (distM < -25) {
        car.overtakenScored = false;
      }
    }

    return { hit, pushLateral, overtakesDelta };
  }

  /**
   * Computes a smooth target lateral lane offset so automated Launch-to-Drift weaves cleanly between cars.
   */
  public computeWeaveLateralOffset(heroU: number, isDrifting: boolean): number {
    const roadLen = this.world.roadLength;
    let laneTarget = isDrifting ? -0.45 : -0.35;
    let maxWeight = 0;

    for (const car of this.cars) {
      const du = car.u - heroU;
      const distM = du * roadLen;
      if (distM > -9 && distM < 44) {
        const prox = 1 - Math.abs(distM - 6) / 38;
        const w = Math.max(0, Math.min(1, prox));
        if (w > maxWeight) {
          maxWeight = w;
          if (car.laneOffset >= 0) {
            laneTarget = isDrifting ? -2.2 : -2.15;
          } else {
            laneTarget = isDrifting ? 2.15 : 2.25;
          }
        }
      }
    }
    return laneTarget;
  }

  private placeAll(): void {
    for (const car of this.cars) {
      const f = this.world.sampleRoadFrame(car.u);
      car.mesh.position.copy(f.position).addScaledVector(f.right, car.laneOffset);
      const yaw =
        car.direction > 0
          ? Math.atan2(-f.tangent.x, -f.tangent.z)
          : Math.atan2(f.tangent.x, f.tangent.z);
      car.mesh.rotation.set(0, yaw, 0);
    }
  }

  public dispose(): void {
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
