import * as THREE from 'three';
import { createSandDustTexture, createSmokeTexture } from './textures';

/**
 * 4-layer Ultra-Realistic Drift, Sand & Atmosphere VFX System:
 * 1. Dense multi-lobe volumetric white tire smoke plumes (140 sprites)
 * 2. Kicked-up warm alpine sand & road-shoulder dust rooster tails (85 sprites)
 * 3. Ballistic sand & gravel grit spray (650 physical particles with gravity & bounce!)
 * 4. Dual-band dark asphalt rubber skid marks
 * 5. Subtle ambient wind-blown desert/alpine dust motes drifting across the road
 */
interface CloudParticle {
  mesh: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  maxOpacity: number;
  active: boolean;
}

interface SandGrain {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  active: boolean;
}

export class DriftVfxSystem {
  public readonly root: THREE.Group;

  private smokePool: CloudParticle[] = [];
  private dustPool: CloudParticle[] = [];
  private smokeTex: THREE.CanvasTexture;
  private sandTex: THREE.CanvasTexture;
  private spawnAccum = 0;

  // Ballistic sand & gravel particles
  private readonly grainCount = 650;
  private grains: SandGrain[] = [];
  private grainGeo: THREE.BufferGeometry;
  private grainPos: Float32Array;
  private grainPoints: THREE.Points;
  private grainCursor = 0;

  // Ambient floating alpine dust motes following the car
  private readonly ambientCount = 180;
  private ambientGeo: THREE.BufferGeometry;
  private ambientPos: Float32Array;
  private ambientPoints: THREE.Points;

  // Persistent rubber skid marks
  private skidPool: THREE.Mesh[] = [];
  private skidIndex = 0;
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;
  private lastSkidPos: THREE.Vector3[] = [new THREE.Vector3(0, -100, 0), new THREE.Vector3(0, -100, 0)];

  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'drift_sand_vfx_system';

    this.smokeTex = createSmokeTexture();
    this.sandTex = createSandDustTexture();

    // 1. Dense volumetric tire smoke sprites
    for (let i = 0; i < 140; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: 0xf4f8ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.root.add(sprite);
      this.smokePool.push({
        mesh: sprite,
        vel: new THREE.Vector3(),
        age: 0,
        life: 2.0,
        startScale: 0.65,
        endScale: 4.2,
        maxOpacity: 0.62,
        active: false,
      });
    }

    // 2. Kicked-up warm sand/dust clouds swirling off rear wheel shoulder
    for (let i = 0; i < 85; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.sandTex,
        color: 0xe6d2b5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.root.add(sprite);
      this.dustPool.push({
        mesh: sprite,
        vel: new THREE.Vector3(),
        age: 0,
        life: 1.65,
        startScale: 0.55,
        endScale: 3.4,
        maxOpacity: 0.56,
        active: false,
      });
    }

    // 3. 650 Ballistic flying sand & fine gravel spray particles (stunning in slow-motion!)
    this.grainPos = new Float32Array(this.grainCount * 3);
    for (let i = 0; i < this.grainCount; i++) {
      this.grainPos[i * 3 + 1] = -999;
      this.grains.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, active: false });
    }
    this.grainGeo = new THREE.BufferGeometry();
    this.grainGeo.setAttribute('position', new THREE.BufferAttribute(this.grainPos, 3));
    const grainMat = new THREE.PointsMaterial({
      color: 0xdcc4a0,
      size: 0.14,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.grainPoints = new THREE.Points(this.grainGeo, grainMat);
    this.grainPoints.frustumCulled = false;
    this.root.add(this.grainPoints);

    // 4. Subtle ambient wind-blown sand/mist motes
    this.ambientPos = new Float32Array(this.ambientCount * 3);
    for (let i = 0; i < this.ambientCount; i++) {
      this.ambientPos[i * 3] = (Math.random() - 0.5) * 44;
      this.ambientPos[i * 3 + 1] = Math.random() * 14;
      this.ambientPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    this.ambientGeo = new THREE.BufferGeometry();
    this.ambientGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientPos, 3));
    const ambientMat = new THREE.PointsMaterial({
      color: 0xe2eaf4,
      size: 0.085,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(this.ambientGeo, ambientMat);
    this.ambientPoints.frustumCulled = false;
    this.root.add(this.ambientPoints);

    // 5. Dual-band asphalt rubber skid marks
    this.skidGeo = new THREE.PlaneGeometry(0.36, 1.25);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x050608,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (let i = 0; i < 240; i++) {
      const m = new THREE.Mesh(this.skidGeo, this.skidMat);
      m.visible = false;
      this.root.add(m);
      this.skidPool.push(m);
    }
  }

  public emit(
    rearWorldPositions: THREE.Vector3[],
    carPos: THREE.Vector3,
    carYaw: number,
    intensity01: number,
    speedMs: number,
    dt: number
  ): void {
    // Emit smoke + sand dust + ballistic grit rooster tails when drifting OR kicking shoulder dust at speed!
    const dustLaunch = Math.max(intensity01, speedMs > 32 ? 0.14 : 0);
    if (dustLaunch > 0.05) {
      this.spawnAccum += dt * (28 + intensity01 * 56);
      // Rearward ejection vector opposite car nose
      const rearDirX = Math.sin(carYaw);
      const rearDirZ = Math.cos(carYaw);

      while (this.spawnAccum >= 1) {
        this.spawnAccum -= 1;
        for (let r = 0; r < rearWorldPositions.length; r++) {
          const wp = rearWorldPositions[r];
          if (intensity01 > 0.08) {
            this.spawnCloud(this.smokePool, wp, rearDirX, rearDirZ, intensity01, true);
            this.placeSkidMark(wp, r, carYaw);
          }
          // Sand dust cloud & ballistic grains kicked up from rear tire edge!
          this.spawnCloud(this.dustPool, wp, rearDirX, rearDirZ, dustLaunch, false);
          const grainBurst = intensity01 > 0.12 ? 5 : 1;
          for (let g = 0; g < grainBurst; g++) {
            this.spawnGrain(wp, rearDirX, rearDirZ, intensity01 > 0.12 ? 1.0 : 0.45);
          }
        }
      }
    }

    // Update smoke & sand cloud plumes (smoothly decelerated & lifted in slow motion!)
    this.updateCloudPool(this.smokePool, dt, 1.0);
    this.updateCloudPool(this.dustPool, dt, 0.72);

    // Update ballistic sand & gravel particles with real gravity & road bounce
    for (let i = 0; i < this.grainCount; i++) {
      const g = this.grains[i];
      if (!g.active) continue;
      g.age += dt;
      if (g.age >= g.life) {
        g.active = false;
        this.grainPos[i * 3 + 1] = -999;
        continue;
      }
      g.vy -= 11.8 * dt; // Gravity
      g.vx *= Math.pow(0.55, dt); // Air drag
      g.vz *= Math.pow(0.55, dt);
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;

      // Ground bounce roughly near car elevation
      if (g.y < carPos.y + 0.04) {
        g.y = carPos.y + 0.04;
        g.vy = Math.abs(g.vy) * 0.28;
        g.vx *= 0.68;
        g.vz *= 0.68;
      }
      this.grainPos[i * 3] = g.x;
      this.grainPos[i * 3 + 1] = g.y;
      this.grainPos[i * 3 + 2] = g.z;
    }
    this.grainGeo.attributes.position.needsUpdate = true;

    // Update ambient drifting alpine dust motes centered around car
    this.ambientPoints.position.set(carPos.x, carPos.y, carPos.z);
    for (let i = 0; i < this.ambientCount; i++) {
      let ax = this.ambientPos[i * 3] + dt * 2.8;
      let az = this.ambientPos[i * 3 + 2] + dt * 1.4;
      if (ax > 22) ax -= 44;
      if (az > 22) az -= 44;
      this.ambientPos[i * 3] = ax;
      this.ambientPos[i * 3 + 2] = az;
    }
    this.ambientGeo.attributes.position.needsUpdate = true;
  }

  private spawnCloud(
    pool: CloudParticle[],
    pos: THREE.Vector3,
    rearDirX: number,
    rearDirZ: number,
    intensity: number,
    isSmoke: boolean
  ): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (p.active) continue;
      p.active = true;
      p.age = 0;
      p.life = isSmoke ? 1.85 + Math.random() * 1.25 : 1.2 + Math.random() * 0.85;
      p.startScale = isSmoke ? 0.58 + Math.random() * 0.35 : 0.45 + Math.random() * 0.3;
      p.endScale = isSmoke ? 3.2 + intensity * 2.3 + Math.random() * 1.1 : 2.3 + intensity * 1.8;
      p.maxOpacity = isSmoke ? 0.58 : 0.48 * intensity;

      p.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.52,
        pos.y + 0.16 + Math.random() * 0.16,
        pos.z + (Math.random() - 0.5) * 0.52
      );
      const kick = isSmoke ? 3.2 : 6.4;
      p.vel.set(
        rearDirX * kick + (Math.random() - 0.5) * 2.6,
        (isSmoke ? 1.1 : 1.85) + Math.random() * 1.3,
        rearDirZ * kick + (Math.random() - 0.5) * 2.6
      );
      p.mesh.scale.setScalar(p.startScale);
      (p.mesh.material as THREE.SpriteMaterial).opacity = 0.05;
      (p.mesh.material as THREE.SpriteMaterial).rotation = Math.random() * Math.PI * 2;
      p.mesh.visible = true;
      return;
    }
  }

  private spawnGrain(pos: THREE.Vector3, rearDirX: number, rearDirZ: number, power: number): void {
    const g = this.grains[this.grainCursor];
    this.grainCursor = (this.grainCursor + 1) % this.grainCount;
    g.active = true;
    g.age = 0;
    g.life = 0.75 + Math.random() * 0.95;
    g.x = pos.x + (Math.random() - 0.5) * 0.32;
    g.y = pos.y + 0.08 + Math.random() * 0.12;
    g.z = pos.z + (Math.random() - 0.5) * 0.32;

    const speed = (6.5 + Math.random() * 9.5) * power;
    g.vx = rearDirX * speed + (Math.random() - 0.5) * 4.8;
    g.vy = (2.2 + Math.random() * 5.2) * power;
    g.vz = rearDirZ * speed + (Math.random() - 0.5) * 4.8;
  }

  private updateCloudPool(pool: CloudParticle[], dt: number, liftFactor: number): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = Math.max(0, Math.min(1, p.age / p.life));
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.pow(0.42, dt));
      p.vel.y += 0.35 * liftFactor * dt;
      const scale = p.startScale + (p.endScale - p.startScale) * Math.pow(t, 0.7);
      p.mesh.scale.set(scale, scale * 0.84, 1);
      const fade = t < 0.12 ? t / 0.12 : Math.pow(Math.max(0, 1 - (t - 0.12) / 0.88), 1.45);
      (p.mesh.material as THREE.SpriteMaterial).opacity = fade * p.maxOpacity;
      (p.mesh.material as THREE.SpriteMaterial).rotation += dt * 0.45;
    }
  }

  private placeSkidMark(pos: THREE.Vector3, wheelIdx: number, fallbackYaw: number): void {
    const last = this.lastSkidPos[wheelIdx];
    const dist = last.distanceTo(pos);
    if (dist < 0.42) return;

    const m = this.skidPool[this.skidIndex];
    this.skidIndex = (this.skidIndex + 1) % this.skidPool.length;
    m.position.set(pos.x, pos.y + 0.04, pos.z);
    m.rotation.set(0, dist < 4.0 ? Math.atan2(pos.x - last.x, pos.z - last.z) : fallbackYaw, 0);
    m.visible = true;
    last.copy(pos);
  }

  public reset(): void {
    this.spawnAccum = 0;
    for (const p of this.smokePool) { p.active = false; p.mesh.visible = false; }
    for (const p of this.dustPool) { p.active = false; p.mesh.visible = false; }
    for (let i = 0; i < this.grainCount; i++) {
      this.grains[i].active = false;
      this.grainPos[i * 3 + 1] = -999;
    }
    this.grainGeo.attributes.position.needsUpdate = true;
    for (const m of this.skidPool) { m.visible = false; }
    this.lastSkidPos[0].set(0, -100, 0);
    this.lastSkidPos[1].set(0, -100, 0);
  }

  public dispose(): void {
    this.smokeTex.dispose();
    this.sandTex.dispose();
    this.grainGeo.dispose();
    (this.grainPoints.material as THREE.Material).dispose();
    this.ambientGeo.dispose();
    (this.ambientPoints.material as THREE.Material).dispose();
    this.skidGeo.dispose();
    this.skidMat.dispose();
    for (const p of this.smokePool) (p.mesh.material as THREE.Material).dispose();
    for (const p of this.dustPool) (p.mesh.material as THREE.Material).dispose();
  }
}
