import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BMW_PAINTS, type BmwPaintId, type CameraPreset, type ExperiencePhase, type TelemetrySnapshot } from '../types';
import { BmwAudioEngine } from './audio';
import { buildBmwCar, type BmwCarRig } from './bmwCar';
import { buildMountainWorld, type MountainWorld } from './mountainWorld';
import { createAlpineSkyTexture } from './textures';
import { AlpineTrafficSystem } from './traffic';
import { DriftVfxSystem } from './vfx';

/** Custom Arri-style cinema HDR contrast, cool shadow depth & dynamic slow-motion vignette */
const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSlowMo: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uSlowMo;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      // Subtle crisp micro-contrast & cool shadow tint for HDR mountain cinematography
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);
      vec2 dist = vUv - 0.5;
      float vig = smoothstep(0.86, 0.34, length(dist) * (1.0 + uSlowMo * 0.24));
      col *= mix(0.76, 1.0, vig);
      // Slight filmic cool desaturation during dramatic slow-motion drift apex
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma) * vec3(0.96, 1.0, 1.06), uSlowMo * 0.22);
      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

/**
 * Master Three.js engine managing the HDR-lit Alpine scene, BMW M4 coupe,
 * full Ignition -> Cockpit Sprint -> GTA Chase -> Cliffside Slow-Mo Drift sequence,
 * smooth scroll-driven exploration, and OrbitControls.
 */
export interface BmwEngineCallbacks {
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onReady: () => void;
  onContextLost: () => void;
}

// Pre-allocated math helpers for zero GC pressure in render loop
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredCamLook = new THREE.Vector3();
const _smoothCamPos = new THREE.Vector3();
const _smoothCamLook = new THREE.Vector3();
const _rearPosL = new THREE.Vector3();
const _rearPosR = new THREE.Vector3();
const _projVec = new THREE.Vector3();

function isSoftwareWebGL(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class BmwExperienceEngine {
  private container: HTMLElement;
  private callbacks: BmwEngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private cinemaPass: ShaderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private audio: BmwAudioEngine;
  private car: BmwCarRig;
  private world: MountainWorld;
  private traffic: AlpineTrafficSystem;
  private vfx: DriftVfxSystem;
  private skyTex: THREE.CanvasTexture;
  private sunLight: THREE.DirectionalLight;

  private rafId = 0;
  private disposed = false;
  private lastTs = 0;
  private telemetryAccum = 0;
  private elapsedClock = 0;

  // Experience & Driving State
  private phase: ExperiencePhase = 'landing';
  private cameraPreset: CameraPreset = 'cockpit';
  private phaseTimer = 0;
  private sequenceTime = 0; // Active cinematic playback time
  private scrollProgress = 0; // 0..1 page scroll when in explore mode
  private userForcedPreset: CameraPreset | null = null;
  private userSlowMoOverride = false;
  private headlightsOn = true;
  private engineOn = false;
  private buttonInserted = 0;
  private buttonPressed = 0;
  private bootSweep = 0;

  // Dynamic Car Physics State
  private roadU = 0.06;
  private lateralOffset = 0; // Dynamic lane weave offset in meters (+right, -left)
  private speedMs = 0; // m/s
  private rpm = 850;
  private gearIndex = 0; // 0 = P, 1..8 = M1..M8
  private lastGearShifted = 0;
  private shiftKick = 0; // momentary chassis pitch & exhaust flash
  private slipRad = 0; // Drift yaw slip angle
  private steerRad = 0;
  private timeScale = 1.0;
  private exhaustFlash = 0;
  private manualRevTimer = 0;
  private lastCamPhaseKey = '';
  private camBlendTime = 1.0;
  private prevCamPos = new THREE.Vector3();
  private prevCamLook = new THREE.Vector3();
  private camBankRad = 0;

  constructor(container: HTMLElement, callbacks: BmwEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = isSoftwareWebGL();
    this.audio = new BmwAudioEngine();

    // Renderer configured for realistic HDR-feel ACESFilmic tone mapping
    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer = renderer;

    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    // Scene & horizon-matched alpine fog
    const scene = new THREE.Scene();
    this.scene = scene;
    const skyTex = createAlpineSkyTexture();
    this.skyTex = skyTex;
    scene.background = skyTex;
    scene.fog = new THREE.FogExp2('#8ea4c2', 0.0019);

    // HDR Reflection Environment via PMREMGenerator
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envTarget = pmrem.fromEquirectangular(skyTex);
    const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04);
    // Use crisp alpine sky environment map for true outdoor mountain reflections on clearcoat paint
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Camera
    const camera = new THREE.PerspectiveCamera(
      46,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.08,
      2000
    );
    this.camera = camera;

    // OrbitControls (enabled smoothly in explore/orbit mode)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !this.isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 14.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.enabled = false;
    this.controls = controls;

    // Studio / Alpine 3-Point + Softbox Lighting Rig
    const hemi = new THREE.HemisphereLight('#a8c8f0', '#242c36', 1.15);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight('#f7faff', 2.8);
    sunLight.position.set(-90, 145, 70);
    sunLight.castShadow = !this.isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 360;
    const d = 52;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);
    scene.add(sunLight.target);
    this.sunLight = sunLight;

    // Crisp rim light separating car silhouette against mountain rock
    const rimLight = new THREE.DirectionalLight('#6fa6f2', 1.25);
    rimLight.position.set(120, 65, -180);
    scene.add(rimLight);

    // Subtle interior cockpit fill light so BMW roundel & dashboard read with HDR clarity
    const cockpitFill = new THREE.PointLight('#b8d4ff', 1.6, 3.2, 2);
    cockpitFill.position.set(0, 1.15, -0.05);

    // Hardware WebGL softbox overhead panel for elongated luxury car highlights
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const areaLight = new THREE.RectAreaLight('#dcebff', 2.8, 12, 4);
      areaLight.position.set(0, 6.5, 0);
      areaLight.rotation.x = -Math.PI / 2;
      scene.add(areaLight);
    }

    // World, Traffic, Car, VFX
    const world = buildMountainWorld();
    this.world = world;
    scene.add(world.root);

    const traffic = new AlpineTrafficSystem(world);
    this.traffic = traffic;
    scene.add(traffic.root);

    const car = buildBmwCar(BMW_PAINTS[0]);
    car.bodyGroup.add(cockpitFill);
    this.car = car;
    scene.add(car.root);

    // Subtle crisp low-side fill light so forged 826M concave rims & blue calipers gleam on alpine rock
    const wheelFill = new THREE.DirectionalLight('#b9d4f5', 0.72);
    wheelFill.position.set(18, 2.5, -24);
    scene.add(wheelFill);

    const vfx = new DriftVfxSystem();
    this.vfx = vfx;
    scene.add(vfx.root);

    // Place car flush on starting ridge road
    this.roadU = world.landmarks.startU;
    this.positionCarOnRoad(this.roadU, 0, 0);

    // Initialize landing camera right inside cockpit framing steering wheel BMW logo + console socket
    this.computeCameraGoal(0, true);
    _smoothCamPos.copy(_desiredCamPos);
    _smoothCamLook.copy(_desiredCamLook);
    camera.position.copy(_smoothCamPos);
    camera.lookAt(_smoothCamLook);

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
      // Set up cinema HDR post-processing composer on real GPUs
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, container.clientWidth) / 2, Math.max(1, container.clientHeight) / 2),
        0.32, // subtle realistic HDR bloom on headlights, chrome & sun glints
        0.42,
        0.94
      );
      composer.addPass(bloomPass);
      const cinemaPass = new ShaderPass(CinemaGradeShader);
      composer.addPass(cinemaPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
      this.cinemaPass = cinemaPass;
    }

    // Event listeners
    window.addEventListener('resize', this.handleResize);
    renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);

    // Start loop
    this.lastTs = performance.now();
    this.callbacks.onReady();
    this.emitTelemetry();
    this.scheduleNextFrame();
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w / 2, h / 2);
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost();
  };

  // =========================================================================
  // PUBLIC CONTROLS (Wired to React UI)
  // =========================================================================

  /** User clicked foreground Start Engine button -> flies into dashboard socket & starts full sequence */
  public startIgnitionSequence(): void {
    if (this.phase !== 'landing') return;
    this.audio.playButtonClick();
    this.phase = 'inserting';
    this.phaseTimer = 0;
    this.sequenceTime = 0;
    this.userForcedPreset = null;
    this.controls.enabled = false;
    this.emitTelemetry();
  }

  /** Jump directly to a specific camera/chapter view */
  public jumpToPreset(preset: CameraPreset): void {
    this.audio.unlock();
    this.userForcedPreset = preset;
    this.cameraPreset = preset;

    if (this.phase === 'landing' || this.phase === 'inserting') {
      // Auto-complete button insert & ignition if user jumps ahead
      this.buttonInserted = 1;
      this.engineOn = true;
      this.bootSweep = 1;
      this.car.setStartButtonProgress(1, 0, 1);
      this.car.setAmbientGlow(1);
    }

    if (preset === 'orbit') {
      this.phase = 'explore';
      this.roadU = this.world.landmarks.hairpinApexU;
      this.lateralOffset = 0;
      this.slipRad = 0.42; // Frozen heroic drift stance on cliff edge!
      this.steerRad = -0.32;
      this.speedMs = 0;
      this.rpm = 1150;
      this.gearIndex = 3;
      this.userSlowMoOverride = false;
      this.timeScale = 1.0;
      this.positionCarOnRoad(this.roadU, this.slipRad, this.steerRad);
      this.car.root.updateMatrixWorld(true);
      this.controls.enabled = true;
      _vec3A.copy(this.car.root.position).add(new THREE.Vector3(0, 0.72, 0));
      this.controls.target.copy(_vec3A);
      // Place orbit camera nicely overlooking valley cliff edge
      const frame = this.world.sampleRoadFrame(this.roadU);
      this.camera.position
        .copy(this.car.root.position)
        .addScaledVector(frame.right, 5.2)
        .addScaledVector(frame.tangent, -4.6)
        .add(new THREE.Vector3(0, 2.2, 0));
      this.controls.update();
    } else if (preset === 'cockpit') {
      this.phase = 'cockpit_sprint';
      this.controls.enabled = false;
      this.roadU = this.world.landmarks.startU + 0.04;
      this.speedMs = 34;
      this.gearIndex = 3;
      this.rpm = 5400;
      this.slipRad = 0;
      this.userSlowMoOverride = false;
    } else if (preset === 'chase') {
      this.phase = 'chase_sprint';
      this.controls.enabled = false;
      this.roadU = this.world.landmarks.cockpitEndU + 0.02;
      this.speedMs = 46;
      this.gearIndex = 4;
      this.rpm = 6100;
      this.slipRad = 0;
      this.userSlowMoOverride = false;
    } else if (preset === 'drift') {
      this.phase = 'hairpin_drift';
      this.controls.enabled = false;
      this.vfx.reset();
      this.roadU = this.world.landmarks.hairpinEntryU;
      this.speedMs = 38;
      this.gearIndex = 3;
      this.rpm = 6400;
      this.slipRad = 0;
      this.userSlowMoOverride = false;
    }
    this.emitTelemetry();
  }

  public setPaintFinish(id: BmwPaintId): void {
    const paint = BMW_PAINTS.find((p) => p.id === id);
    if (paint) {
      this.car.setPaintFinish(paint);
    }
  }

  public toggleSlowMo(): void {
    this.userSlowMoOverride = !this.userSlowMoOverride;
    this.emitTelemetry();
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
    this.car.setHeadlights(this.headlightsOn);
    this.emitTelemetry();
  }

  public triggerRev(): void {
    this.manualRevTimer = 0.9;
    this.engineOn = true;
    this.exhaustFlash = 0.85;
    this.audio.playRevBlip();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setScrollProgress(progress01: number): void {
    this.scrollProgress = Math.max(0, Math.min(1, progress01));
    if (this.phase === 'explore' && this.scrollProgress < 0.82) {
      this.controls.enabled = false;
    } else if (this.phase === 'explore' && this.scrollProgress >= 0.82) {
      this.controls.enabled = true;
    }
  }

  public replay(): void {
    this.vfx.reset();
    this.traffic.reset();
    this.audio.stop();
    this.phase = 'landing';
    this.cameraPreset = 'cockpit';
    this.userForcedPreset = null;
    this.userSlowMoOverride = false;
    this.phaseTimer = 0;
    this.sequenceTime = 0;
    this.engineOn = false;
    this.buttonInserted = 0;
    this.buttonPressed = 0;
    this.bootSweep = 0;
    this.roadU = this.world.landmarks.startU;
    this.lateralOffset = 0;
    this.speedMs = 0;
    this.rpm = 850;
    this.gearIndex = 0;
    this.lastGearShifted = 0;
    this.slipRad = 0;
    this.steerRad = 0;
    this.timeScale = 1.0;
    this.shiftKick = 0;
    this.exhaustFlash = 0;
    this.controls.enabled = false;

    this.car.setStartButtonProgress(0, 0, 0);
    this.car.setAmbientGlow(0.15);
    this.car.setExhaustFlash(0);
    this.positionCarOnRoad(this.roadU, 0, 0);
    this.computeCameraGoal(0, true);
    _smoothCamPos.copy(_desiredCamPos);
    _smoothCamLook.copy(_desiredCamLook);
    this.camera.position.copy(_smoothCamPos);
    this.camera.lookAt(_smoothCamLook);
    this.emitTelemetry();
  }

  // =========================================================================
  // MAIN SIMULATION LOOP (Software WebGL Paced)
  // =========================================================================

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.rafId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.rafId = window.setTimeout(() => this.tick(performance.now()), 80);
        }
      };
      this.rafId = window.setTimeout(poll, 5);
    } else {
      this.rafId = requestAnimationFrame((ts) => this.tick(ts));
    }
  }

  private tick(now: number): void {
    if (this.disposed) return;

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsedClock += rawDt;

    // Update target timeScale (automatic dramatic slow-motion at mountain hairpin cliff apex!)
    let targetTimeScale = 1.0;
    if (this.userSlowMoOverride) {
      targetTimeScale = 0.24;
    } else if (this.phase === 'hairpin_drift') {
      const apex = this.world.landmarks.hairpinApexU;
      const distFromApex = Math.abs(this.roadU - apex);
      if (distFromApex < 0.082) {
        const bell = Math.cos((distFromApex / 0.082) * (Math.PI / 2));
        targetTimeScale = 1.0 - bell * 0.78; // Smoothly slows down to 0.22x right over the cliff valley!
      }
    }
    this.timeScale = THREE.MathUtils.damp(this.timeScale, targetTimeScale, 4.5, rawDt);
    const dt = rawDt * this.timeScale;

    this.updateSequence(dt, rawDt);

    // Move sun shadow frustum smoothly with car so shadows stay ultra-sharp along whole mountain pass!
    this.sunLight.target.position.copy(this.car.root.position);
    this.sunLight.position.set(
      this.car.root.position.x - 90,
      this.car.root.position.y + 135,
      this.car.root.position.z + 65
    );

    // Update camera with smooth cubic cross-phase crane transitions & zero sign obstruction
    if (this.controls.enabled && this.phase === 'explore') {
      this.camBankRad = THREE.MathUtils.damp(this.camBankRad, 0, 5.0, rawDt);
      this.controls.update();
    } else {
      const phaseKey = `${this.phase}:${this.cameraPreset}`;
      if (phaseKey !== this.lastCamPhaseKey) {
        this.lastCamPhaseKey = phaseKey;
        this.prevCamPos.copy(this.camera.position);
        this.prevCamLook.copy(_smoothCamLook);
        this.camBlendTime = 0;
      }
      this.camBlendTime = Math.min(1, this.camBlendTime + rawDt / 0.95);
      // Smooth cubic ease-in-out for cinema crane transitions between angles
      const ease =
        this.camBlendTime < 0.5
          ? 4 * this.camBlendTime * this.camBlendTime * this.camBlendTime
          : 1 - Math.pow(-2 * this.camBlendTime + 2, 3) / 2;

      this.computeCameraGoal(rawDt, false);
      const dampLambda = this.phase === 'landing' ? 4.0 : this.phase === 'cockpit_sprint' ? 16 : 7.5;
      _smoothCamPos.x = THREE.MathUtils.damp(_smoothCamPos.x, _desiredCamPos.x, dampLambda, rawDt);
      _smoothCamPos.y = THREE.MathUtils.damp(_smoothCamPos.y, _desiredCamPos.y, dampLambda, rawDt);
      _smoothCamPos.z = THREE.MathUtils.damp(_smoothCamPos.z, _desiredCamPos.z, dampLambda, rawDt);

      _smoothCamLook.x = THREE.MathUtils.damp(_smoothCamLook.x, _desiredCamLook.x, dampLambda * 1.15, rawDt);
      _smoothCamLook.y = THREE.MathUtils.damp(_smoothCamLook.y, _desiredCamLook.y, dampLambda * 1.15, rawDt);
      _smoothCamLook.z = THREE.MathUtils.damp(_smoothCamLook.z, _desiredCamLook.z, dampLambda * 1.15, rawDt);

      if (this.camBlendTime < 1 && this.phase !== 'landing') {
        this.camera.position.lerpVectors(this.prevCamPos, _smoothCamPos, ease);
        _vec3C.lerpVectors(this.prevCamLook, _smoothCamLook, ease);
        this.camera.lookAt(_vec3C);
      } else {
        this.camera.position.copy(_smoothCamPos);
        this.camera.lookAt(_smoothCamLook);
      }

      // Subtle cinema FPV drone banking roll during slow-motion hairpin drift & traffic lane cuts
      const targetBank =
        this.phase === 'hairpin_drift'
          ? -this.slipRad * 0.085
          : this.phase === 'chase_sprint'
            ? this.steerRad * 0.045
            : 0;
      this.camBankRad = THREE.MathUtils.damp(this.camBankRad, targetBank, 4.5, rawDt);
      if (Math.abs(this.camBankRad) > 0.0005) {
        this.camera.rotateZ(this.camBankRad);
      }
    }

    // Dynamic FOV widening with speed + slow-motion dramatic compression
    const speedFovBoost = Math.min(18, (this.speedMs / 55) * 16);
    const targetFov =
      this.phase === 'landing' || this.phase === 'inserting'
        ? 44
        : this.phase === 'hairpin_drift'
          ? 42 + (1 - this.timeScale) * 5
          : this.phase === 'cockpit_sprint'
            ? 54 + speedFovBoost * 0.7
            : 48 + speedFovBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.0, rawDt);
      this.camera.updateProjectionMatrix();
    }

    // Update live curved iDrive cockpit screen texture (real 8-speed M Steptronic)
    const gearLabels = ['P', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8'];
    this.car.clusterCanvas.render({
      powered: this.engineOn,
      bootSweep: this.bootSweep,
      rpm: this.rpm,
      speedKmh: this.speedMs * 3.6,
      gearLabel: gearLabels[this.gearIndex] ?? 'M4',
      isSlowMo: this.timeScale < 0.72,
      driftDeg: (this.slipRad * 180) / Math.PI,
    });

    // Animate glittering glacier river, drifting valley mist clouds & mountain pass traffic!
    this.world.updateEnvironment(this.elapsedClock, dt);
    this.traffic.update(dt, this.roadU, this.phase === 'explore' || this.phase === 'landing' || this.phase === 'inserting');

    // Update drift tire smoke, kicked-up sand dust clouds & ballistic gravel spray
    this.car.root.updateMatrixWorld(true);
    this.car.rearWheelAnchors[0].getWorldPosition(_rearPosL);
    this.car.rearWheelAnchors[1].getWorldPosition(_rearPosR);
    const driftFactor = THREE.MathUtils.clamp((Math.abs(this.slipRad) - 0.08) / 0.45, 0, 1);
    const smokeIntensity = this.phase === 'hairpin_drift' ? driftFactor : 0;
    this.vfx.emit([_rearPosL, _rearPosR], this.car.root.position, this.car.root.rotation.y, smokeIntensity, this.speedMs, dt);

    // Subtle real suspension road bounce proportional to speed
    const suspensionHeave = this.speedMs > 2 ? Math.sin(this.elapsedClock * 18) * 0.012 * (this.speedMs / 50) : 0;
    this.car.bodyGroup.position.y = suspensionHeave + this.shiftKick * 0.018;

    // Exhaust backfire decay
    this.exhaustFlash = Math.max(0, this.exhaustFlash - rawDt * 4.5);
    this.car.setExhaustFlash(this.exhaustFlash);
    this.car.setBrakeGlow(driftFactor * 0.8 + (this.shiftKick > 0.2 ? 0.5 : 0));

    // Update Web Audio engine synthesis
    const throttle = this.phase === 'cockpit_sprint' || this.phase === 'chase_sprint' || this.manualRevTimer > 0 ? 1 : driftFactor * 0.9;
    this.audio.update({
      engineOn: this.engineOn,
      rpm: this.rpm,
      speedKmh: this.speedMs * 3.6,
      driftFactor: this.phase === 'hairpin_drift' ? driftFactor : 0,
      timeScale: this.timeScale,
      throttle,
    });

    // Update dynamic cinema slow-motion vignette & render HDR frame
    if (this.cinemaPass) {
      this.cinemaPass.uniforms.uSlowMo.value = THREE.MathUtils.clamp((1 - this.timeScale) / 0.78, 0, 1);
    }
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Push throttled telemetry snapshot (~20Hz) to React UI
    this.telemetryAccum += rawDt;
    if (this.telemetryAccum >= 0.05) {
      this.telemetryAccum = 0;
      this.emitTelemetry();
    }

    this.scheduleNextFrame();
  }

  private updateSequence(dt: number, rawDt: number): void {
    this.phaseTimer += rawDt;
    this.shiftKick = Math.max(0, this.shiftKick - rawDt * 3.2);

    if (this.manualRevTimer > 0) {
      this.manualRevTimer = Math.max(0, this.manualRevTimer - rawDt);
      this.rpm = 1200 + Math.sin((1 - this.manualRevTimer / 0.9) * Math.PI) * 5900;
    }

    if (this.phase === 'landing') {
      this.car.setStartButtonProgress(0, 0, 0.4 + Math.sin(this.elapsedClock * 2.5) * 0.15);
      this.car.setAmbientGlow(0.18);
      this.positionCarOnRoad(this.roadU, 0, 0);
      return;
    }

    if (this.phase === 'inserting') {
      // Foreground DOM Start button flies into the center console socket (~0.85s)
      if (this.phaseTimer >= 0.88 && this.buttonInserted < 1) {
        this.buttonInserted = 1;
        this.buttonPressed = 1;
        this.audio.playButtonDock();
        this.car.setStartButtonProgress(1, 1, 1);
        this.car.setAmbientGlow(1.0);
      }
      if (this.phaseTimer >= 1.15) {
        this.buttonPressed = 0;
        this.car.setStartButtonProgress(1, 0, 1);
        this.phase = 'ignition';
        this.phaseTimer = 0;
        this.engineOn = true;
        this.bootSweep = 0;
        this.audio.playIgnitionSequence();
      }
      this.positionCarOnRoad(this.roadU, 0, 0);
      return;
    }

    if (this.phase === 'ignition') {
      this.bootSweep = Math.min(1, this.phaseTimer / 1.15);
      // Dramatic cold-start RPM bark & settle
      if (this.phaseTimer < 0.45) {
        this.rpm = 400 + (this.phaseTimer / 0.45) * 2800;
      } else {
        this.rpm = THREE.MathUtils.damp(this.rpm, 1250, 3.0, rawDt);
      }
      // Subtle starter engine shake on body
      this.car.bodyGroup.rotation.z = Math.sin(this.elapsedClock * 55) * 0.004 * Math.max(0, 1 - this.phaseTimer / 0.9);
      this.car.setAmbientGlow(1.0);

      if (this.phaseTimer >= 1.75) {
        this.phase = 'cockpit_sprint';
        this.cameraPreset = 'cockpit';
        this.phaseTimer = 0;
        this.gearIndex = 1;
        this.lastGearShifted = 1;
        this.audio.playGearShift(1);
        this.shiftKick = 0.7;
      }
      this.positionCarOnRoad(this.roadU, 0, 0);
      return;
    }

    if (this.phase === 'cockpit_sprint' || this.phase === 'chase_sprint' || this.phase === 'hairpin_drift') {
      this.sequenceTime += dt;
      this.bootSweep = 1;

      const lm = this.world.landmarks;

      // Target speeds per segment for exhilarating acceleration & dramatic hairpin drift
      let targetSpeed = 48;
      if (this.phase === 'cockpit_sprint') {
        targetSpeed = 49;
      } else if (this.phase === 'chase_sprint') {
        targetSpeed = 54;
      } else {
        targetSpeed = 35; // Controlled high-angle power slide around cliff hairpin
      }

      const accelRate = this.speedMs < targetSpeed ? 13.5 : 10.5;
      const speedDelta = targetSpeed - this.speedMs;
      const maxStep = accelRate * dt;
      this.speedMs = Math.abs(speedDelta) <= maxStep ? targetSpeed : this.speedMs + Math.sign(speedDelta) * maxStep;

      // Advance along spline
      this.roadU += (this.speedMs * dt) / this.world.roadLength;

      // Real 8-speed M Steptronic (ZF 8HP76) gear shifts matched to S58 speed bands!
      const kmh = this.speedMs * 3.6;
      let nextGear = 1;
      if (kmh > 228) nextGear = 6;
      else if (kmh > 176) nextGear = 5;
      else if (kmh > 136) nextGear = 4;
      else if (kmh > 92) nextGear = 3;
      else if (kmh > 56) nextGear = 2;
      else nextGear = 1;

      if (nextGear !== this.lastGearShifted && this.manualRevTimer <= 0) {
        this.gearIndex = nextGear;
        if (nextGear > this.lastGearShifted) {
          this.audio.playGearShift(this.timeScale);
          this.shiftKick = 0.9;
          this.exhaustFlash = 0.95;
        }
        this.lastGearShifted = nextGear;
      }

      // Authentic RPM curve per ZF 8HP76 gear (redline 7,200 rpm)
      const gearRanges = [
        [0, 10],
        [0, 62],
        [56, 97],
        [92, 145],
        [136, 180],
        [176, 236],
        [228, 290],
        [260, 290],
        [275, 290],
      ];
      const [gMin, gMax] = gearRanges[Math.min(gearRanges.length - 1, Math.max(1, this.gearIndex))];
      if (this.manualRevTimer <= 0) {
        const ratio = THREE.MathUtils.clamp((kmh - gMin) / Math.max(1, gMax - gMin), 0, 1);
        const targetRpm = this.phase === 'hairpin_drift'
          ? 5700 + Math.sin(this.elapsedClock * 7) * 580 // High-RPM rear wheelspin during drift!
          : 3100 + ratio * 4050;
        this.rpm = THREE.MathUtils.damp(this.rpm, targetRpm, 9, dt);
      }

      // Dynamic traffic-weaving lateral lane cut so hero BMW slashes cleanly between cars!
      const targetLane = this.traffic.computeWeaveLateralOffset(this.roadU, this.phase === 'hairpin_drift');
      const prevLane = this.lateralOffset;
      this.lateralOffset = THREE.MathUtils.damp(this.lateralOffset, targetLane, 3.6, dt);
      const laneCutVel = (this.lateralOffset - prevLane) / Math.max(0.001, dt);

      // Drift slip angle & counter-steering along traffic weave + cliffside left hairpin
      if (this.phase === 'hairpin_drift') {
        const entry = lm.hairpinEntryU;
        const exit = lm.hairpinExitU;
        const uNorm = THREE.MathUtils.clamp((this.roadU - entry) / (exit - entry), 0, 1);
        const driftEnvelope = Math.sin(uNorm * Math.PI);
        const targetSlip = driftEnvelope * 0.66 - THREE.MathUtils.clamp(laneCutVel * 0.045, -0.22, 0.22);
        this.slipRad = THREE.MathUtils.damp(this.slipRad, targetSlip, 5.2, dt);
        this.steerRad = THREE.MathUtils.damp(this.steerRad, -targetSlip * 0.68, 7.5, dt);
      } else {
        // Subtle aggressive power-slide tail flick when slicing between traffic lanes!
        const weaveSlip = THREE.MathUtils.clamp(-laneCutVel * 0.032, -0.22, 0.22);
        this.slipRad = THREE.MathUtils.damp(this.slipRad, weaveSlip, 5.6, dt);
        const fA = this.world.sampleRoadFrame(this.roadU);
        const fB = this.world.sampleRoadFrame(Math.min(0.99, this.roadU + 0.015));
        const turnDelta = fA.tangent.clone().cross(fB.tangent).y;
        this.steerRad = THREE.MathUtils.damp(
          this.steerRad,
          THREE.MathUtils.clamp(turnDelta * 2.2 - laneCutVel * 0.04, -0.38, 0.38),
          6.4,
          dt
        );
      }

      // Phase progression triggers
      if (this.phase === 'cockpit_sprint' && this.roadU >= lm.cockpitEndU && !this.userForcedPreset) {
        this.phase = 'chase_sprint';
        this.cameraPreset = 'chase';
      } else if (this.phase === 'chase_sprint' && this.roadU >= lm.hairpinEntryU && !this.userForcedPreset) {
        this.phase = 'hairpin_drift';
        this.cameraPreset = 'drift';
      } else if (this.phase === 'hairpin_drift' && this.roadU >= lm.hairpinExitU + 0.03) {
        if (this.userForcedPreset === 'drift') {
          // Loop hairpin drift cleanly when user explicitly chose Drift camera
          this.vfx.reset();
          this.roadU = lm.hairpinEntryU;
        } else {
          // Transition seamlessly into free-explore / scroll-driven homepage mode!
          this.phase = 'explore';
          this.cameraPreset = 'orbit';
          this.roadU = lm.hairpinApexU;
          this.slipRad = 0.38;
          this.steerRad = -0.26;
          this.speedMs = 0;
          this.rpm = 1150;
          this.userSlowMoOverride = false;
          this.timeScale = 1.0;
          this.controls.enabled = this.scrollProgress >= 0.82;
          _vec3A.copy(this.car.root.position).add(new THREE.Vector3(0, 0.72, 0));
          this.controls.target.copy(_vec3A);
        }
      } else if (this.phase === 'cockpit_sprint' && this.roadU >= lm.cockpitEndU && this.userForcedPreset === 'cockpit') {
        this.roadU = lm.startU + 0.02;
      } else if (this.phase === 'chase_sprint' && this.roadU >= lm.hairpinEntryU && this.userForcedPreset === 'chase') {
        this.roadU = lm.cockpitEndU;
      }

      // Spin wheels proportional to speed + extra wheelspin during drift
      const wheelRadius = 0.345;
      const wheelSpinDelta = ((this.speedMs * (this.phase === 'hairpin_drift' ? 1.65 : 1)) / wheelRadius) * dt;
      this.car.setWheelSpinAndSteer(wheelSpinDelta, this.steerRad);

      // Chassis squat on acceleration, roll during drift, crisp pitch jolt on upshift
      const targetPitch = this.shiftKick * 0.028 - (this.speedMs < targetSpeed ? 0.015 : 0);
      const targetRoll = -this.slipRad * 0.075;
      this.car.bodyGroup.rotation.x = THREE.MathUtils.damp(this.car.bodyGroup.rotation.x, targetPitch, 9, rawDt);
      this.car.bodyGroup.rotation.z = THREE.MathUtils.damp(this.car.bodyGroup.rotation.z, targetRoll, 7, rawDt);

      this.positionCarOnRoad(this.roadU, this.slipRad, this.steerRad);
      return;
    }

    // Explore / Idle breathing mode (smooth scroll scrubbing around the heroic cliffside car!)
    if (this.phase === 'explore') {
      if (this.manualRevTimer <= 0) {
        this.rpm = THREE.MathUtils.damp(this.rpm, 920, 3.0, rawDt);
      }
      this.positionCarOnRoad(this.roadU, this.slipRad, this.steerRad);
      this.car.bodyGroup.rotation.z = Math.sin(this.elapsedClock * 35) * 0.0008;
    }
  }

  private positionCarOnRoad(u: number, slipRad: number, _steerRad: number): void {
    const f = this.world.sampleRoadFrame(u);
    this.car.root.position.copy(f.position).addScaledVector(f.right, this.lateralOffset);
    // Align car forward (-Z) with road tangent + drift slip angle
    const roadYaw = Math.atan2(-f.tangent.x, -f.tangent.z);
    this.car.root.rotation.set(0, roadYaw + slipRad, 0);
  }

  private computeCameraGoal(rawDt: number, instant: boolean): void {
    this.car.root.updateMatrixWorld(true);
    const frame = this.world.sampleRoadFrame(this.roadU);

    if (this.phase === 'landing' || this.phase === 'inserting') {
      // Intimate HDR cockpit view showing BOTH the BMW Roundel steering wheel & glowing console Start socket
      _vec3A.set(0.14, 1.12, 0.34); // Slightly right of driver head so console socket & steering logo are hero focal points
      _vec3B.set(-0.22, 0.84, -0.26);
      this.car.root.localToWorld(_vec3A);
      this.car.root.localToWorld(_vec3B);

      // Gentle breathing float when waiting for click
      const sway = Math.sin(this.elapsedClock * 0.65) * 0.025;
      _desiredCamPos.copy(_vec3A).add(new THREE.Vector3(sway, Math.sin(this.elapsedClock * 0.45) * 0.012, 0));
      _desiredCamLook.copy(_vec3B);

      if (this.phase === 'inserting') {
        // Gently lean closer as the Start button snaps into its dashboard socket
        _vec3C.set(-0.02, 0.92, 0.16);
        this.car.root.localToWorld(_vec3C);
        _desiredCamPos.lerp(_vec3C, Math.min(1, this.phaseTimer * 1.15));
      }
      return;
    }

    if (this.phase === 'ignition') {
      // Smoothly pull back into driver's seat as engine roars to life & iDrive sweeps!
      this.car.cockpitCameraAnchor.getWorldPosition(_desiredCamPos);
      this.car.cockpitLookAnchor.getWorldPosition(_desiredCamLook);
      return;
    }

    if (this.phase === 'cockpit_sprint') {
      // Authentic first-person driver POV looking past BMW steering logo & curved cluster onto mountain pass road
      this.car.cockpitCameraAnchor.getWorldPosition(_desiredCamPos);
      this.car.cockpitLookAnchor.getWorldPosition(_desiredCamLook);
      // Subtle visceral engine vibration / shift kick
      const shake = (this.shiftKick * 0.032) + Math.sin(this.elapsedClock * 42) * 0.0028 * (this.speedMs / 50);
      _desiredCamPos.y += shake;
      return;
    }

    if (this.phase === 'chase_sprint') {
      // Elevated GTA-style pursuit camera clearing traffic roofs & framing weaving lane cuts!
      _desiredCamPos
        .copy(this.car.root.position)
        .addScaledVector(frame.tangent, -7.4)
        .addScaledVector(frame.right, this.lateralOffset * -0.22 - this.steerRad * 1.6)
        .add(new THREE.Vector3(0, 2.75, 0));

      _desiredCamLook
        .copy(this.car.root.position)
        .addScaledVector(frame.tangent, 8.2)
        .add(new THREE.Vector3(0, 0.92, 0));
      return;
    }

    if (this.phase === 'hairpin_drift') {
      // Professional high-altitude cinema drone arc soaring cleanly ABOVE all guardrail/chevron signs
      // & traffic roofs, framing the drifting BMW M4, tire smoke, gravel spray & deep misty valley!
      const uNorm = THREE.MathUtils.clamp(
        (this.roadU - this.world.landmarks.hairpinEntryU) /
          (this.world.landmarks.hairpinExitU - this.world.landmarks.hairpinEntryU),
        0,
        1
      );
      // Smooth 155° crane orbit from high rear-left -> soaring valley apex overlook -> clean front 3/4 exit
      const sweepAngle = THREE.MathUtils.lerp(-1.35, 0.95, uNorm);
      const dist = 10.6 - (1 - this.timeScale) * 2.1; // Smooth push-in during 0.22x slow motion
      const droneAlt = 4.6 + Math.sin(uNorm * Math.PI) * 2.4; // Always 4.6m-7.0m high (clears 2.3m signs easily!)

      _desiredCamPos
        .copy(this.car.root.position)
        .addScaledVector(frame.right, Math.cos(sweepAngle) * dist)
        .addScaledVector(frame.tangent, Math.sin(sweepAngle) * dist)
        .add(new THREE.Vector3(0, droneAlt, 0));

      _desiredCamLook
        .copy(this.car.root.position)
        .addScaledVector(frame.tangent, 1.4)
        .add(new THREE.Vector3(0, 0.72, 0));
      return;
    }

    // Explore / Scroll-choreographed Homepage Mode (all angles positioned cleanly on open airspace/valley side)
    if (this.phase === 'explore' && !this.controls.enabled) {
      const s = this.scrollProgress;
      if (s < 0.34) {
        // Chapter 1: Hero Front 3/4 from open valley side (never clips rock cliff!)
        _vec3A.set(3.8, 1.55, -5.0);
        _vec3B.set(0, 0.72, -0.35);
      } else if (s < 0.68) {
        // Chapter 2: Elevated Cockpit Cutaway framing BMW steering roundel & curved iDrive display
        _vec3A.set(-1.5, 1.42, 0.68);
        _vec3B.set(-0.22, 0.88, -0.32);
      } else {
        // Chapter 3: High Cinema Drone Side Overlook framing concave 826M wheels, traffic & glacier valley
        _vec3A.set(6.4, 2.85, 2.2);
        _vec3B.set(0, 0.66, 0.0);
      }
      this.car.root.localToWorld(_vec3A);
      this.car.root.localToWorld(_vec3B);
      _desiredCamPos.copy(_vec3A);
      _desiredCamLook.copy(_vec3B);
      if (instant) {
        this.camera.position.copy(_desiredCamPos);
        this.camera.lookAt(_desiredCamLook);
      }
    }
    void rawDt;
  }

  private emitTelemetry(): void {
    // Project 3D center console Start/Stop socket position to screen pixel coords
    this.car.root.updateMatrixWorld(true);
    this.car.startSocketAnchor.getWorldPosition(_projVec);
    _projVec.project(this.camera);
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const socketScreenX = (_projVec.x * 0.5 + 0.5) * w;
    const socketScreenY = (-_projVec.y * 0.5 + 0.5) * h;

    const gearLabels = ['P', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8'];
    const totalSpan = Math.max(0.01, this.world.landmarks.hairpinExitU - this.world.landmarks.startU);
    const progress = THREE.MathUtils.clamp((this.roadU - this.world.landmarks.startU) / totalSpan, 0, 1);

    this.callbacks.onTelemetry({
      phase: this.phase,
      cameraPreset: this.cameraPreset,
      speedKmh: Math.round(this.speedMs * 3.6),
      rpm: Math.round(this.rpm),
      gearLabel: gearLabels[this.gearIndex] ?? 'M4',
      driftDeg: Math.round((Math.abs(this.slipRad) * 180) / Math.PI),
      timeScale: this.timeScale,
      isSlowMo: this.timeScale < 0.72,
      engineOn: this.engineOn,
      headlightsOn: this.headlightsOn,
      sequenceProgress: progress,
      socketScreenX,
      socketScreenY,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.controls.dispose();
    this.composer?.dispose();
    this.audio.dispose();
    this.car.dispose();
    this.traffic.dispose();
    this.world.dispose();
    this.vfx.dispose();
    this.skyTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
