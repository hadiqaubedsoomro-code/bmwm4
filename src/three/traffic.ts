import * as THREE from 'three';
import type { MountainWorld } from './mountainWorld';

/**
 * Procedural Alpine Pass Traffic System.
 * Spawns sleek civilian sedans & SUVs strictly in understated BMW-logo tones
 * (Obsidian Black, Slate Silver, Alpine White, Deep Steel Blue) traveling along
 * both forward and oncoming lanes of the exact mountain pass spline.
 */
export interface TrafficCar {
  id: number;
  mesh: THREE.Group;
  wheels: THREE.Mesh[];
  u: number;
  laneOffset: number; // +X right lane, -X left/oncoming lane
  speedMs: number;
  direction: 1 | -1; // +1 same direction as hero BMW, -1 oncoming
  length: number;
  width: number;
  active: boolean;
}

export class AlpineTrafficSystem {
  public readonly root: THREE.Group;
  public readonly cars: TrafficCar[] = [];

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];

  constructor(private world: MountainWorld) {
    this.root = new THREE.Group();
    this.root.name = 'alpine_pass_traffic';

    // Shared clean materials (understated so the hero BMW M4 stays visually dominant)
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.88, metalness: 0.08 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x09111d,
      roughness: 0.06,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe6f2ff,
      emissiveIntensity: 3.2,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xc2d4ed,
      emissive: 0x6ea8f0,
      emissiveIntensity: 2.1,
    });
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, metalness: 0.5, roughness: 0.3 });

    this.sharedGeos.push(wheelGeo);
    this.sharedMats.push(tireMat, glassMat, headLightMat, tailLightMat, grilleMat);

    // Subtle BMW-logo palette finishes for civilian traffic
    const finishes = [
      { hex: 0xdfe5ec, metalness: 0.22, roughness: 0.26 }, // Alpine White
      { hex: 0x8f99a6, metalness: 0.82, roughness: 0.24 }, // Mineral Silver
      { hex: 0x181c22, metalness: 0.58, roughness: 0.22 }, // Dark Obsidian
      { hex: 0x263448, metalness: 0.65, roughness: 0.25 }, // Midnight Steel
      { hex: 0xc4cad2, metalness: 0.72, roughness: 0.25 }, // Metallic Silver
    ];

    // Carefully choreographed lane placements & speeds along the sprint & hairpin pass
    // Right lane center = +2.85 m, Left/oncoming lane center = -2.85 m (roadHalfWidth = 5.8 m)
    const configs: Array<{
      u: number;
      lane: number;
      speed: number;
      dir: 1 | -1;
      isSuv: boolean;
      colorIdx: number;
    }> = [
      // Same-direction traffic for the BMW M4 to overtake & drift past!
      { u: 0.14, lane: 2.85, speed: 17, dir: 1, isSuv: false, colorIdx: 1 },
      { u: 0.24, lane: -2.85, speed: 19, dir: 1, isSuv: true, colorIdx: 0 },
      { u: 0.34, lane: 2.85, speed: 18, dir: 1, isSuv: false, colorIdx: 2 },
      { u: 0.45, lane: -2.85, speed: 20, dir: 1, isSuv: false, colorIdx: 3 },
      { u: 0.54, lane: 2.85, speed: 15, dir: 1, isSuv: true, colorIdx: 4 },
      { u: 0.63, lane: 2.95, speed: 14, dir: 1, isSuv: false, colorIdx: 0 },
      { u: 0.74, lane: -2.85, speed: 17, dir: 1, isSuv: false, colorIdx: 2 },
      // Oncoming alpine cruisers rushing past in the opposite lane!
      { u: 0.42, lane: -3.2, speed: 16, dir: -1, isSuv: false, colorIdx: 4 },
      { u: 0.59, lane: -3.3, speed: 15, dir: -1, isSuv: true, colorIdx: 3 },
      { u: 0.84, lane: -3.2, speed: 18, dir: -1, isSuv: false, colorIdx: 1 },
    ];

    configs.forEach((cfg, idx) => {
      const f = finishes[cfg.colorIdx % finishes.length];
      const paintMat = new THREE.MeshPhysicalMaterial({
        color: f.hex,
        metalness: f.metalness,
        roughness: f.roughness,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
      });
      this.sharedMats.push(paintMat);

      const { group, wheels, length, width } = this.buildTrafficVehicle(
        cfg.isSuv,
        paintMat,
        wheelGeo,
        tireMat,
        glassMat,
        headLightMat,
        tailLightMat,
        grilleMat
      );
      this.root.add(group);

      this.cars.push({
        id: idx,
        mesh: group,
        wheels,
        u: cfg.u,
        laneOffset: cfg.lane,
        speedMs: cfg.speed,
        direction: cfg.dir,
        length,
        width,
        active: true,
      });
    });

    this.placeAll();
  }

  private buildTrafficVehicle(
    isSuv: boolean,
    paintMat: THREE.Material,
    wheelGeo: THREE.BufferGeometry,
    tireMat: THREE.Material,
    glassMat: THREE.Material,
    headLightMat: THREE.Material,
    tailLightMat: THREE.Material,
    grilleMat: THREE.Material
  ) {
    const group = new THREE.Group();
    const width = isSuv ? 1.88 : 1.78;
    const length = isSuv ? 4.52 : 4.46;
    const lowerH = isSuv ? 0.66 : 0.49;
    const cabinH = isSuv ? 0.62 : 0.46;
    const cabinLen = isSuv ? 2.55 : 2.18;
    const baseY = 0.34;

    // Lower body chassis
    const bodyGeo = new THREE.BoxGeometry(width, lowerH, length);
    const body = new THREE.Mesh(bodyGeo, paintMat);
    body.position.set(0, baseY + lowerH * 0.5, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    this.sharedGeos.push(bodyGeo);

    // Sculpted upper cabin greenhouse
    const cabGeo = new THREE.BoxGeometry(width * 0.84, cabinH, cabinLen);
    const cab = new THREE.Mesh(cabGeo, paintMat);
    cab.position.set(0, baseY + lowerH + cabinH * 0.42, isSuv ? 0.25 : 0.16);
    cab.castShadow = true;
    group.add(cab);
    this.sharedGeos.push(cabGeo);

    // Tinted glass wrap band
    const winGeo = new THREE.BoxGeometry(width * 0.855, cabinH * 0.72, cabinLen * 0.92);
    const win = new THREE.Mesh(winGeo, glassMat);
    win.position.set(0, baseY + lowerH + cabinH * 0.44, isSuv ? 0.25 : 0.16);
    group.add(win);
    this.sharedGeos.push(winGeo);

    // Front grille (forward = -Z)
    const grGeo = new THREE.BoxGeometry(width * 0.48, lowerH * 0.36, 0.06);
    const gr = new THREE.Mesh(grGeo, grilleMat);
    gr.position.set(0, baseY + lowerH * 0.42, -length * 0.5 - 0.01);
    group.add(gr);
    this.sharedGeos.push(grGeo);

    // Crisp LED headlights (-Z) & glowing taillights (+Z)
    const lampGeo = new THREE.BoxGeometry(0.32, 0.1, 0.05);
    this.sharedGeos.push(lampGeo);
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(lampGeo, headLightMat);
      hl.position.set(sx * (width * 0.35), baseY + lowerH * 0.62, -length * 0.5 - 0.015);
      group.add(hl);

      const tl = new THREE.Mesh(lampGeo, tailLightMat);
      tl.position.set(sx * (width * 0.34), baseY + lowerH * 0.68, length * 0.5 + 0.015);
      group.add(tl);
    }

    // 4 wheels
    const wheels: THREE.Mesh[] = [];
    const wx = width * 0.47;
    const wzF = -length * 0.31;
    const wzR = length * 0.31;
    for (const [x, z] of [
      [-wx, wzF],
      [wx, wzF],
      [-wx, wzR],
      [wx, wzR],
    ]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(x, 0.32, z);
      w.castShadow = true;
      group.add(w);
      wheels.push(w);
    }

    return { group, wheels, length, width };
  }

  public reset(): void {
    const startUs = [0.14, 0.24, 0.34, 0.45, 0.54, 0.63, 0.74, 0.42, 0.59, 0.84];
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].u = startUs[i] ?? 0.5;
    }
    this.placeAll();
  }

  public update(dt: number, heroU: number, frozen: boolean): void {
    if (!frozen) {
      const len = this.world.roadLength;
      for (const car of this.cars) {
        car.u += (car.speedMs * car.direction * dt) / len;
        if (car.u > 0.94) car.u = 0.06;
        if (car.u < 0.06) car.u = 0.94;
        const spin = ((car.speedMs * dt) / 0.32) * car.direction;
        for (const w of car.wheels) w.rotation.x -= spin;
      }
    }
    // Keep hero car clear when stationary in orbit mode
    void heroU;
    this.placeAll();
  }

  /**
   * Computes a smooth target lateral lane offset (in meters from road centerline)
   * so the hero BMW M4 weaves skillfully BETWEEN traffic vehicles and never clips them!
   */
  public computeWeaveLateralOffset(heroU: number, isDrifting: boolean): number {
    const roadLen = this.world.roadLength;
    let laneTarget = isDrifting ? -0.45 : -0.35; // Slight left bias opens dramatic apex sightline
    let maxWeight = 0;

    for (const car of this.cars) {
      const du = car.u - heroU;
      const distM = du * roadLen;
      // Only consider vehicles within -10m behind to +44m ahead
      if (distM > -9 && distM < 44) {
        // Proximity weight peaks as the hero draws alongside
        const prox = 1 - Math.abs(distM - 6) / 38;
        const w = Math.max(0, Math.min(1, prox));
        if (w > maxWeight) {
          maxWeight = w;
          // Cut aggressively into the opposite clear side of the road!
          if (car.laneOffset >= 0) {
            laneTarget = isDrifting ? -2.35 : -2.25;
          } else {
            laneTarget = isDrifting ? 2.15 : 2.35;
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
