import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  BMW_PAINTS,
  CAMERA_PRESETS,
  DEFAULT_BUILD_CONFIG,
  type AccelMode,
  type AlpineTimeOfDay,
  type BmwPaintId,
  type CameraPreset,
  type CarBuildConfig,
  type DriveMode,
  type ExperiencePhase,
  type TelemetrySnapshot,
} from '../types';
import { BmwAudioEngine } from './audio';
import { buildBmwCar, type BmwCarRig } from './bmwCar';
import { buildMountainWorld, type MountainWorld } from './mountainWorld';
import { createAlpineSkyTexture } from './textures';
import { AlpineTrafficSystem } from './traffic';
import { DriftVfxSystem } from './vfx';

/** Custom cinema HDR contrast, shadow depth & dynamic slow-motion vignette */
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
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);
      vec2 dist = vUv - 0.5;
      float vig = smoothstep(0.86, 0.34, length(dist) * (1.0 + uSlowMo * 0.24));
      col *= mix(0.76, 1.0, vig);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma) * vec3(0.96, 1.0, 1.06), uSlowMo * 0.22);
      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

export interface BmwEngineCallbacks {
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onReady: () => void;
  onContextLost: () => void;
}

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
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private areaLight: THREE.RectAreaLight | null = null;
  private wheelFill: THREE.DirectionalLight;

  private rafId = 0;
  private disposed = false;
  private lastTs = 0;
  private telemetryAccum = 0;
  private elapsedClock = 0;

  // Experience & Driving State
  private phase: ExperiencePhase = 'setup';
  private cameraPreset: CameraPreset = 'orbit';
  private phaseTimer = 0;
  private sequenceTime = 0;
  private scrollProgress = 0;
  private userForcedPreset: CameraPreset | null = null;
  private userSlowMoOverride = false;
  private headlightsOn = true;
  private buildConfig: CarBuildConfig = { ...DEFAULT_BUILD_CONFIG };
  private driveMode: DriveMode = DEFAULT_BUILD_CONFIG.driveMode;
  private accelMode: AccelMode = DEFAULT_BUILD_CONFIG.accelMode;
  private timeOfDay: AlpineTimeOfDay = DEFAULT_BUILD_CONFIG.timeOfDay;
  private exhaustOpen = DEFAULT_BUILD_CONFIG.exhaustOpen;
  private manualDrive = false;
  private keysDown = new Set<string>();
  private distanceKm = 0;
  private overtakes = 0;
  private gameScore = 0;
  private hitCooldown = 0;
  private isBraking = false;

  private engineOn = false;
  private buttonInserted = 0;
  private buttonPressed = 0;
  private bootSweep = 0;

  // Dynamic Car Physics State
  private roadU = 0.06;
  private lateralOffset = 0;
  private speedMs = 0;
  private rpm = 850;
  private gearIndex = 0;
  private lastGearShifted = 0;
  private shiftKick = 0;
  private slipRad = 0;
  private steerRad = 0;
  private timeScale = 1.0;
  private exhaustFlash = 0;
  private manualRevTimer = 0;
  private lastCamPhaseKey = '';
  private camBlendTime = 1.0;
  private prevCamPos = new THREE.Vector3();
  private prevCamLook = new THREE.Vector3();
  private camBankRad = 0;

  // Synchronized Canvas + Audio Video Recording
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordedMimeType = 'video/webm';
  private isRecordingVideo = false;
  private isAutoRecordingRun = false;
  private recordingStartTs = 0;
  private captureStreamRef: MediaStream | null = null;

  constructor(container: HTMLElement, callbacks: BmwEngineCallbacks, initialBuild?: CarBuildConfig) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = isSoftwareWebGL();
    this.audio = new BmwAudioEngine();

    if (initialBuild) {
      this.buildConfig = { ...initialBuild };
      this.driveMode = initialBuild.driveMode;
      this.accelMode = initialBuild.accelMode;
      this.timeOfDay = initialBuild.timeOfDay;
      this.exhaustOpen = initialBuild.exhaustOpen;
      this.audio.setExhaustOpen(this.exhaustOpen);
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer = renderer;

    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    this.scene = scene;
    const skyTex = createAlpineSkyTexture(this.timeOfDay);
    this.skyTex = skyTex;
    scene.background = skyTex;
    scene.fog = new THREE.FogExp2('#8ea4c2', 0.0019);

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envTarget = pmrem.fromEquirectangular(skyTex);
    const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.56;
    this.envTarget = envTarget;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.08,
      2000
    );
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !this.isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.9;
    controls.maxDistance = 16.5;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.autoRotate = !this.isSoftwareGl;
    controls.autoRotateSpeed = 0.55;
    controls.enabled = true;
    this.controls = controls;

    // Natural Alpine Lighting Rig
    const hemi = new THREE.HemisphereLight('#a8c8f0', '#242c36', 1.02);
    scene.add(hemi);
    this.hemiLight = hemi;

    const sunLight = new THREE.DirectionalLight('#f7faff', 2.1);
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

    const rimLight = new THREE.DirectionalLight('#6fa6f2', 0.85);
    rimLight.position.set(120, 65, -180);
    scene.add(rimLight);
    this.rimLight = rimLight;

    const cockpitFill = new THREE.PointLight('#b8d4ff', 1.35, 3.2, 2);
    cockpitFill.position.set(0, 1.15, -0.05);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const areaLight = new THREE.RectAreaLight('#dcebff', 0.45, 12, 4);
      areaLight.position.set(0, 6.5, 0);
      areaLight.rotation.x = -Math.PI / 2;
      scene.add(areaLight);
      this.areaLight = areaLight;
    }

    const world = buildMountainWorld();
    this.world = world;
    scene.add(world.root);

    const traffic = new AlpineTrafficSystem(world);
    this.traffic = traffic;
    scene.add(traffic.root);

    const initialPaint = BMW_PAINTS.find((p) => p.id === this.buildConfig.paintId) ?? BMW_PAINTS[0];
    const car = buildBmwCar(initialPaint);
    car.bodyGroup.add(cockpitFill);
    car.setBuildConfig(this.buildConfig);
    this.car = car;
    scene.add(car.root);

    const wheelFill = new THREE.DirectionalLight('#b9d4f5', 0.55);
    wheelFill.position.set(18, 2.5, -24);
    scene.add(wheelFill);
    this.wheelFill = wheelFill;

    const vfx = new DriftVfxSystem();
    this.vfx = vfx;
    scene.add(vfx.root);

    this.applyTimeOfDay(this.timeOfDay);

    // Frame M4 heroically for Starting Setup Screen (responsive across desktop & mobile!)
    this.roadU = world.landmarks.startU;
    this.positionCarOnRoad(this.roadU, 0, 0.24);
    this.car.setWheelSpinAndSteer(0, 0.24);
    this.positionSetupOrbitCamera();

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, container.clientWidth) / 2, Math.max(1, container.clientHeight) / 2),
        0.16,
        0.32,
        1.12
      );
      composer.addPass(bloomPass);
      const cinemaPass = new ShaderPass(CinemaGradeShader);
      composer.addPass(cinemaPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
      this.cinemaPass = cinemaPass;
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleDriveKeyDown);
    window.addEventListener('keyup', this.handleDriveKeyUp);
    renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);

    this.lastTs = performance.now();
    this.callbacks.onReady();
    this.emitTelemetry();
    this.scheduleNextFrame();
  }

  private getPortraitCompensation(): { fovAdd: number; distMult: number; isNarrow: boolean } {
    const aspect = Math.max(0.45, this.camera.aspect || 1.6);
    const isNarrow = this.container.clientWidth < 1024;
    if (aspect >= 1.15) {
      return { fovAdd: 0, distMult: 1, isNarrow };
    }
    const factor = THREE.MathUtils.clamp((1.15 - aspect) / 0.7, 0, 1);
    return {
      fovAdd: factor * 16,
      distMult: 1 + factor * 0.42,
      isNarrow,
    };
  }

  private positionSetupOrbitCamera(): void {
    this.car.root.updateMatrixWorld(true);
    const { distMult, isNarrow } = this.getPortraitCompensation();

    if (isNarrow) {
      // Mobile/Tablet bottom-drawer setup: center car cleanly in upper 55% open viewport!
      _vec3A.set(0, 0.36, -0.15);
      this.car.root.localToWorld(_vec3A);
      this.controls.target.copy(_vec3A);

      _vec3B.set(3.45 * distMult, 1.55 * distMult, -4.9 * distMult);
    } else {
      // Desktop left-rail setup: offset target slightly left so car showcases in right open area
      _vec3A.set(-0.62, 0.66, -0.12);
      this.car.root.localToWorld(_vec3A);
      this.controls.target.copy(_vec3A);

      _vec3B.set(3.2, 1.46, -4.65);
    }
    this.car.root.localToWorld(_vec3B);
    this.camera.position.copy(_vec3B);
    this.controls.update();
  }

  private handleDriveKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const k = e.key.toLowerCase();
    if (
      this.manualDrive &&
      this.phase === 'explore' &&
      (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright' || k === ' ')
    ) {
      e.preventDefault();
    }
    this.keysDown.add(k);
  };

  private handleDriveKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.key.toLowerCase());
  };

  /** Virtual touch controls for mobile Free Drive */
  public setVirtualKey(key: string, pressed: boolean): void {
    const k = key.toLowerCase();
    if (pressed) {
      this.audio.unlock();
      this.keysDown.add(k);
    } else {
      this.keysDown.delete(k);
    }
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.resolution.set(w / 2, h / 2);

    if (this.phase === 'setup') {
      this.positionSetupOrbitCamera();
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost();
  };

  // =========================================================================
  // PUBLIC CONTROLS (Wired to React UI)
  // =========================================================================

  /** Apply full build spec live in Starting Setup Screen or during runtime */
  public setBuildConfig(config: CarBuildConfig): void {
    const timeChanged = config.timeOfDay !== this.timeOfDay;
    this.buildConfig = { ...config };
    this.driveMode = config.driveMode;
    this.accelMode = config.accelMode;
    this.exhaustOpen = config.exhaustOpen;
    this.audio.setExhaustOpen(this.exhaustOpen);
    this.car.setBuildConfig(config);
    if (timeChanged) {
      this.applyTimeOfDay(config.timeOfDay);
    }
    this.emitTelemetry();
  }

  public setAccelMode(mode: AccelMode): void {
    this.accelMode = mode;
    this.buildConfig = { ...this.buildConfig, accelMode: mode };
    this.emitTelemetry();
  }

  public toggleAccelMode(): void {
    this.setAccelMode(this.accelMode === 'auto' ? 'manual' : 'auto');
  }

  public setPlateText(text: string): void {
    const clean = text.toUpperCase().slice(0, 11);
    this.buildConfig = { ...this.buildConfig, plateText: clean };
    this.car.setPlateText(clean);
    this.emitTelemetry();
  }

  /** Confirm Starting Setup & glide camera cleanly into the cockpit facing the Start button socket */
  public confirmSetupAndEnterCockpit(): void {
    this.audio.playButtonClick();
    this.phase = 'landing';
    this.cameraPreset = 'cockpit';
    this.phaseTimer = 0;
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this.steerRad = 0;
    this.car.setWheelSpinAndSteer(0, 0);
    this.positionCarOnRoad(this.roadU, 0, 0);

    this.prevCamPos.copy(this.camera.position);
    this.prevCamLook.copy(this.controls.target);
    this.lastCamPhaseKey = 'landing:cockpit';
    this.camBlendTime = 0;
    this.computeCameraGoal(0, false);
    _smoothCamPos.copy(_desiredCamPos);
    _smoothCamLook.copy(_desiredCamLook);
    this.emitTelemetry();
  }

  /** Return to Starting Setup Studio anytime */
  public openSetupScreen(): void {
    this.vfx.reset();
    this.audio.stop();
    this.manualDrive = false;
    this.keysDown.clear();
    this.phase = 'setup';
    this.cameraPreset = 'orbit';
    this.userForcedPreset = null;
    this.userSlowMoOverride = false;
    this.engineOn = false;
    this.buttonInserted = 0;
    this.buttonPressed = 0;
    this.bootSweep = 0;
    this.roadU = this.world.landmarks.startU;
    this.lateralOffset = 0;
    this.speedMs = 0;
    this.rpm = 850;
    this.gearIndex = 0;
    this.slipRad = 0;
    this.steerRad = 0.24;
    this.timeScale = 1.0;
    this.car.setStartButtonProgress(0, 0, 0);
    this.car.setWheelSpinAndSteer(0, 0.24);
    this.positionCarOnRoad(this.roadU, 0, 0.24);
    this.controls.enabled = true;
    this.controls.autoRotate = !this.isSoftwareGl;
    this.positionSetupOrbitCamera();
    this.emitTelemetry();
  }

  /** User clicked foreground Start Engine button -> docks switch into console & starts launch */
  public startIgnitionSequence(): void {
    if (this.phase !== 'landing' && this.phase !== 'setup') return;
    this.audio.playButtonClick();
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this.steerRad = 0;
    this.car.setWheelSpinAndSteer(0, 0);
    this.positionCarOnRoad(this.roadU, 0, 0);

    this.prevCamPos.copy(this.camera.position);
    this.prevCamLook.copy(this.controls.target);
    this.lastCamPhaseKey = 'inserting:cockpit';
    this.camBlendTime = 0;

    this.phase = 'inserting';
    this.cameraPreset = 'cockpit';
    this.phaseTimer = 0;
    this.sequenceTime = 0;
    this.userForcedPreset = null;
    this.emitTelemetry();
  }

  /** Start or stop synchronized Canvas + Live Audio Video Recording (.webm) */
  public toggleVideoRecording(autoLaunchAndDownload = false): void {
    if (this.isRecordingVideo) {
      this.stopVideoRecording();
      return;
    }

    this.audio.unlock();
    if (typeof MediaRecorder === 'undefined') return;

    try {
      const canvasEl = this.renderer.domElement;
      const videoStream = canvasEl.captureStream(60);
      const audioStream = this.audio.getRecordingStream();
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioStream) {
        for (const t of audioStream.getAudioTracks()) {
          tracks.push(t);
        }
      }

      const combinedStream = new MediaStream(tracks);
      this.captureStreamRef = combinedStream;

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ];
      const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      this.recordedMimeType = supportedMime || 'video/webm';
      this.recordedChunks = [];

      const recorder = supportedMime
        ? new MediaRecorder(combinedStream, { mimeType: supportedMime, videoBitsPerSecond: 6_500_000 })
        : new MediaRecorder(combinedStream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.recordedChunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        this.finalizeRecordedDownload();
      };

      this.mediaRecorder = recorder;
      this.isRecordingVideo = true;
      this.isAutoRecordingRun = autoLaunchAndDownload;
      this.recordingStartTs = performance.now();
      recorder.start(250);

      if (autoLaunchAndDownload) {
        this.vfx.reset();
        this.traffic.reset();
        this.manualDrive = false;
        this.userForcedPreset = null;
        this.userSlowMoOverride = false;
        this.roadU = this.world.landmarks.startU;
        this.lateralOffset = 0;
        this.speedMs = 0;
        this.rpm = 850;
        this.gearIndex = 0;
        this.lastGearShifted = 0;
        this.slipRad = 0;
        this.steerRad = 0;
        this.timeScale = 1.0;
        this.buttonInserted = 0;
        this.buttonPressed = 0;
        this.bootSweep = 0;
        this.engineOn = false;
        this.car.setStartButtonProgress(0, 0, 0);
        this.car.setWheelSpinAndSteer(0, 0);
        this.positionCarOnRoad(this.roadU, 0, 0);

        this.controls.enabled = false;
        this.controls.autoRotate = false;
        this.prevCamPos.copy(this.camera.position);
        this.prevCamLook.copy(this.controls.target);
        this.camBlendTime = 0;
        this.phase = 'inserting';
        this.cameraPreset = 'cockpit';
        this.phaseTimer = 0;
        this.sequenceTime = 0;
        this.lastCamPhaseKey = 'inserting:rec';
      }

      this.emitTelemetry();
    } catch {
      this.isRecordingVideo = false;
      this.isAutoRecordingRun = false;
      this.emitTelemetry();
    }
  }

  public stopVideoRecording(): void {
    if (!this.isRecordingVideo) return;
    this.isRecordingVideo = false;
    this.isAutoRecordingRun = false;
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    } catch {
      this.recordedChunks = [];
    }
    this.emitTelemetry();
  }

  private finalizeRecordedDownload(): void {
    try {
      if (this.recordedChunks.length === 0) return;
      const blob = new Blob(this.recordedChunks, { type: this.recordedMimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const ext = this.recordedMimeType.includes('mp4') ? 'mp4' : 'webm';
      const safePlate = (this.buildConfig.plateText || 'M4-G82')
        .replace(/[^A-Za-z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '');
      const a = document.createElement('a');
      a.href = url;
      a.download = `BMW-M4-${safePlate || 'ALPINE'}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      this.recordedChunks = [];
      this.captureStreamRef?.getTracks().forEach((t) => t.stop());
      this.captureStreamRef = null;
      this.mediaRecorder = null;
    }
  }

  public cycleCameraPreset(): void {
    const idx = CAMERA_PRESETS.findIndex((p) => p.id === this.cameraPreset);
    const next = CAMERA_PRESETS[(idx + 1) % CAMERA_PRESETS.length];
    this.jumpToPreset(next.id);
  }

  public jumpToPreset(preset: CameraPreset): void {
    this.audio.unlock();
    this.userForcedPreset = preset;
    this.cameraPreset = preset;
    this.controls.autoRotate = false;

    if (this.phase === 'setup' || this.phase === 'landing' || this.phase === 'inserting') {
      this.buttonInserted = 1;
      this.engineOn = true;
      this.bootSweep = 1;
      this.car.setStartButtonProgress(1, 0, 1);
      this.car.setAmbientGlow(1);
    }

    if (preset === 'orbit') {
      this.phase = 'explore';
      this.manualDrive = false;
      this.roadU = this.world.landmarks.hairpinApexU;
      this.lateralOffset = 0;
      this.slipRad = 0.42;
      this.steerRad = -0.32;
      this.speedMs = 0;
      this.rpm = 1150;
      this.gearIndex = 3;
      this.userSlowMoOverride = false;
      this.timeScale = 1.0;
      this.positionCarOnRoad(this.roadU, this.slipRad, this.steerRad);
      this.car.root.updateMatrixWorld(true);
      this.controls.enabled = true;
      const { distMult } = this.getPortraitCompensation();
      _vec3A.copy(this.car.root.position).add(new THREE.Vector3(0, 0.72, 0));
      this.controls.target.copy(_vec3A);
      const frame = this.world.sampleRoadFrame(this.roadU);
      this.camera.position
        .copy(this.car.root.position)
        .addScaledVector(frame.right, 5.4 * distMult)
        .addScaledVector(frame.tangent, -4.7 * distMult)
        .add(new THREE.Vector3(0, 2.2 * distMult, 0));
      this.controls.update();
    } else if (preset === 'cockpit') {
      if (!this.manualDrive) {
        this.phase = 'cockpit_sprint';
        this.roadU = this.world.landmarks.startU + 0.04;
        this.speedMs = 34;
        this.gearIndex = 3;
        this.rpm = 5400;
        this.slipRad = 0;
      }
      this.controls.enabled = false;
      this.userSlowMoOverride = false;
    } else if (preset === 'chase' || preset === 'hood' || preset === 'wheel' || preset === 'bumper' || preset === 'helicopter') {
      if (!this.manualDrive) {
        this.phase = 'chase_sprint';
        this.roadU = this.world.landmarks.cockpitEndU + 0.02;
        this.speedMs = 46;
        this.gearIndex = 4;
        this.rpm = 6100;
        this.slipRad = 0;
      }
      this.controls.enabled = false;
      this.userSlowMoOverride = false;
    } else if (preset === 'drift') {
      if (!this.manualDrive) {
        this.phase = 'hairpin_drift';
        this.vfx.reset();
        this.roadU = this.world.landmarks.hairpinEntryU;
        this.speedMs = 38;
        this.gearIndex = 3;
        this.rpm = 6400;
        this.slipRad = 0;
      }
      this.controls.enabled = false;
      this.userSlowMoOverride = false;
    }
    this.emitTelemetry();
  }

  public setPaintFinish(id: BmwPaintId): void {
    this.buildConfig = { ...this.buildConfig, paintId: id };
    const paint = BMW_PAINTS.find((p) => p.id === id);
    if (paint) this.car.setPaintFinish(paint);
  }

  public setTimeOfDay(timeOfDay: AlpineTimeOfDay): void {
    this.buildConfig = { ...this.buildConfig, timeOfDay };
    this.applyTimeOfDay(timeOfDay);
    this.emitTelemetry();
  }

  private applyTimeOfDay(timeOfDay: AlpineTimeOfDay): void {
    this.timeOfDay = timeOfDay;
    const nextSky = createAlpineSkyTexture(timeOfDay);
    const prevSky = this.skyTex;
    this.skyTex = nextSky;
    this.scene.background = nextSky;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const nextEnv = pmrem.fromEquirectangular(nextSky);
    this.scene.environment = nextEnv.texture;
    this.envTarget?.dispose();
    this.envTarget = nextEnv;
    pmrem.dispose();
    prevSky.dispose();

    this.world.setTimeOfDay(timeOfDay);

    if (timeOfDay === 'night') {
      this.scene.fog = new THREE.FogExp2('#0a1322', 0.0022);
      this.scene.environmentIntensity = 0.42;
      this.renderer.toneMappingExposure = 1.06;
      this.hemiLight.color.set('#3f6294');
      this.hemiLight.groundColor.set('#0a0e16');
      this.hemiLight.intensity = 0.65;
      this.sunLight.color.set('#b8d4ff');
      this.sunLight.intensity = 0.72;
      this.rimLight.intensity = 0.65;
      this.wheelFill.intensity = 0.42;
      if (this.areaLight) this.areaLight.intensity = 0.25;
      this.car.setHeadlights(true);
      this.headlightsOn = true;
    } else if (timeOfDay === 'golden_hour') {
      this.scene.fog = new THREE.FogExp2('#a69a94', 0.0019);
      this.scene.environmentIntensity = 0.56;
      this.renderer.toneMappingExposure = 0.98;
      this.hemiLight.color.set('#e5c5a8');
      this.hemiLight.groundColor.set('#222630');
      this.hemiLight.intensity = 0.95;
      this.sunLight.color.set('#ffe2c2');
      this.sunLight.intensity = 2.05;
      this.rimLight.color.set('#89b2ec');
      this.rimLight.intensity = 0.85;
      this.wheelFill.intensity = 0.52;
      if (this.areaLight) this.areaLight.intensity = 0.4;
    } else {
      this.scene.fog = new THREE.FogExp2('#8ea4c2', 0.0019);
      this.scene.environmentIntensity = 0.56;
      this.renderer.toneMappingExposure = 0.96;
      this.hemiLight.color.set('#a8c8f0');
      this.hemiLight.groundColor.set('#242c36');
      this.hemiLight.intensity = 1.02;
      this.sunLight.color.set('#f7faff');
      this.sunLight.intensity = 2.1;
      this.rimLight.color.set('#6fa6f2');
      this.rimLight.intensity = 0.85;
      this.wheelFill.intensity = 0.55;
      if (this.areaLight) this.areaLight.intensity = 0.45;
    }
  }

  public toggleSlowMo(): void {
    this.userSlowMoOverride = !this.userSlowMoOverride;
    this.emitTelemetry();
  }

  public toggleDriveMode(): void {
    this.driveMode = this.driveMode === '2wd_drift' ? '4wd_sport' : '2wd_drift';
    this.buildConfig = { ...this.buildConfig, driveMode: this.driveMode };
    this.emitTelemetry();
  }

  public toggleExhaustValves(): void {
    this.exhaustOpen = !this.exhaustOpen;
    this.buildConfig = { ...this.buildConfig, exhaustOpen: this.exhaustOpen };
    this.audio.setExhaustOpen(this.exhaustOpen);
    this.emitTelemetry();
  }

  /** Activate manual WASD / Arrow / Touch driving in free-roam along the alpine pass! */
  public toggleManualDrive(): void {
    this.audio.unlock();
    this.manualDrive = !this.manualDrive;
    this.keysDown.clear();
    if (this.manualDrive) {
      this.phase = 'explore';
      if (this.cameraPreset === 'orbit') {
        this.cameraPreset = 'chase';
      }
      this.controls.enabled = false;
      this.controls.autoRotate = false;
      this.buttonInserted = 1;
      this.engineOn = true;
      this.bootSweep = 1;
      this.car.setStartButtonProgress(1, 0, 1);
      this.car.setAmbientGlow(1);
      this.userSlowMoOverride = false;
      this.timeScale = 1.0;
      if (this.speedMs < 8) this.speedMs = 14;
      this.gearIndex = 1;
    } else {
      this.controls.enabled = this.phase === 'explore' && this.scrollProgress >= 0.82;
    }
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
    this.exhaustFlash = this.exhaustOpen ? 0.95 : 0.45;
    this.audio.playRevBlip();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setScrollProgress(progress01: number): void {
    this.scrollProgress = Math.max(0, Math.min(1, progress01));
    if (this.phase === 'explore' && !this.manualDrive) {
      this.controls.enabled = this.scrollProgress >= 0.82;
    }
  }

  /** Synchronous render + clean PNG snapshot capture */
  public captureSnapshot(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    try {
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `BMW-M4-${this.buildConfig.variant}-${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // ignore if canvas export is restricted
    }
  }

  public replay(): void {
    this.vfx.reset();
    this.traffic.reset();
    this.audio.stop();
    this.manualDrive = false;
    this.keysDown.clear();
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
    this.controls.autoRotate = false;

    this.car.setStartButtonProgress(0, 0, 0);
    this.car.setAmbientGlow(0.15);
    this.car.setExhaustFlash(0);
    this.car.setWheelSpinAndSteer(0, 0);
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

    let targetTimeScale = 1.0;
    if (this.userSlowMoOverride) {
      targetTimeScale = 0.24;
    } else if (this.phase === 'hairpin_drift') {
      const apex = this.world.landmarks.hairpinApexU;
      const distFromApex = Math.abs(this.roadU - apex);
      if (distFromApex < 0.082) {
        const bell = Math.cos((distFromApex / 0.082) * (Math.PI / 2));
        targetTimeScale = 1.0 - bell * 0.78;
      }
    }
    this.timeScale = THREE.MathUtils.damp(this.timeScale, targetTimeScale, 4.5, rawDt);
    const dt = rawDt * this.timeScale;

    this.updateSequence(dt, rawDt);

    // Sun shadow frustum follows M4 cleanly; lower elevation during Golden Hour
    const sunElev = this.timeOfDay === 'golden_hour' ? 58 : 135;
    this.sunLight.target.position.copy(this.car.root.position);
    this.sunLight.position.set(
      this.car.root.position.x - 95,
      this.car.root.position.y + sunElev,
      this.car.root.position.z + 65
    );

    if (this.phase === 'setup' || (this.controls.enabled && this.phase === 'explore' && !this.manualDrive)) {
      this.camBankRad = THREE.MathUtils.damp(this.camBankRad, 0, 5.0, rawDt);
      this.controls.update();
    } else {
      const activeCamId = this.getActiveDirectorCameraPreset();
      const phaseKey = `${this.phase}:${activeCamId}:${this.manualDrive ? 'm' : 'a'}`;
      if (phaseKey !== this.lastCamPhaseKey) {
        this.lastCamPhaseKey = phaseKey;
        this.prevCamPos.copy(this.camera.position);
        this.prevCamLook.copy(_smoothCamLook);
        this.camBlendTime = 0;
      }
      const blendDuration =
        this.phase === 'landing'
          ? 1.05
          : this.phase === 'ignition'
            ? 0.55
            : activeCamId === 'wheel' || activeCamId === 'hood' || activeCamId === 'bumper'
              ? 0.48
              : 0.72;

      this.camBlendTime = Math.min(1, this.camBlendTime + rawDt / blendDuration);
      const ease =
        this.camBlendTime < 0.5
          ? 4 * this.camBlendTime * this.camBlendTime * this.camBlendTime
          : 1 - Math.pow(-2 * this.camBlendTime + 2, 3) / 2;

      this.computeCameraGoal(rawDt, false);
      const dampLambda =
        activeCamId === 'cockpit' || activeCamId === 'hood' || activeCamId === 'wheel' || activeCamId === 'bumper'
          ? 20
          : 8.8;
      _smoothCamPos.x = THREE.MathUtils.damp(_smoothCamPos.x, _desiredCamPos.x, dampLambda, rawDt);
      _smoothCamPos.y = THREE.MathUtils.damp(_smoothCamPos.y, _desiredCamPos.y, dampLambda, rawDt);
      _smoothCamPos.z = THREE.MathUtils.damp(_smoothCamPos.z, _desiredCamPos.z, dampLambda, rawDt);

      _smoothCamLook.x = THREE.MathUtils.damp(_smoothCamLook.x, _desiredCamLook.x, dampLambda * 1.15, rawDt);
      _smoothCamLook.y = THREE.MathUtils.damp(_smoothCamLook.y, _desiredCamLook.y, dampLambda * 1.15, rawDt);
      _smoothCamLook.z = THREE.MathUtils.damp(_smoothCamLook.z, _desiredCamLook.z, dampLambda * 1.15, rawDt);

      if (this.camBlendTime < 1) {
        this.camera.position.lerpVectors(this.prevCamPos, _smoothCamPos, ease);
        _vec3C.lerpVectors(this.prevCamLook, _smoothCamLook, ease);
        this.camera.lookAt(_vec3C);
      } else {
        this.camera.position.copy(_smoothCamPos);
        this.camera.lookAt(_smoothCamLook);
      }

      const targetBank =
        activeCamId === 'drift' || this.phase === 'hairpin_drift'
          ? -this.slipRad * 0.11
          : activeCamId === 'chase' || activeCamId === 'bumper' || this.manualDrive
            ? this.steerRad * 0.065
            : activeCamId === 'cockpit'
              ? this.steerRad * 0.032
              : 0;
      this.camBankRad = THREE.MathUtils.damp(this.camBankRad, targetBank, 5.2, rawDt);
      if (Math.abs(this.camBankRad) > 0.0005) {
        this.camera.rotateZ(this.camBankRad);
      }
    }

    const { fovAdd } = this.getPortraitCompensation();
    const activeCamId = this.getActiveDirectorCameraPreset();
    const speedFovBoost = Math.min(18, (this.speedMs / 55) * 16);
    const baseFov =
      this.phase === 'setup'
        ? 42
        : this.phase === 'landing' || this.phase === 'inserting'
          ? 44
          : activeCamId === 'helicopter'
            ? 38
            : activeCamId === 'drift'
              ? 46 + (1 - this.timeScale) * 8
              : activeCamId === 'wheel' || activeCamId === 'bumper'
                ? 54 + speedFovBoost * 0.45
                : activeCamId === 'hood'
                  ? 58 + speedFovBoost * 0.85
                  : activeCamId === 'cockpit'
                    ? 54 + speedFovBoost * 0.72
                    : 50 + speedFovBoost;

    const targetFov = Math.min(78, baseFov + fovAdd);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, rawDt);
      this.camera.updateProjectionMatrix();
    }

    const gearLabels = ['P', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8'];
    this.car.clusterCanvas.render({
      powered: this.engineOn,
      bootSweep: this.bootSweep,
      rpm: this.rpm,
      speedKmh: this.speedMs * 3.6,
      gearLabel: gearLabels[this.gearIndex] ?? 'M4',
      isSlowMo: this.timeScale < 0.72,
      driftDeg: (this.slipRad * 180) / Math.PI,
      driveModeLabel: this.driveMode === '4wd_sport' ? '4WD SPORT' : '2WD DRIFT',
      exhaustOpen: this.exhaustOpen,
    });

    this.world.updateEnvironment(this.elapsedClock, dt);
    this.traffic.update(
      dt,
      this.roadU,
      this.phase === 'setup' || this.phase === 'landing' || this.phase === 'inserting' || (this.phase === 'explore' && !this.manualDrive)
    );

    this.car.root.updateMatrixWorld(true);
    this.car.rearWheelAnchors[0].getWorldPosition(_rearPosL);
    this.car.rearWheelAnchors[1].getWorldPosition(_rearPosR);
    const driftFactor = THREE.MathUtils.clamp((Math.abs(this.slipRad) - 0.08) / 0.45, 0, 1);
    const activeDrifting = this.phase === 'hairpin_drift' || (this.manualDrive && driftFactor > 0.08);
    const smokeIntensity = activeDrifting
      ? this.driveMode === '4wd_sport'
        ? driftFactor * 0.48
        : driftFactor
      : 0;
    this.vfx.emit([_rearPosL, _rearPosR], this.car.root.position, this.car.root.rotation.y, smokeIntensity, this.speedMs, dt);

    const suspensionHeave = this.speedMs > 2 ? Math.sin(this.elapsedClock * 18) * 0.012 * (this.speedMs / 50) : 0;
    this.car.bodyGroup.position.y = suspensionHeave + this.shiftKick * 0.018;

    this.exhaustFlash = Math.max(0, this.exhaustFlash - rawDt * 4.5);
    this.car.setExhaustFlash(this.exhaustFlash);
    this.car.setBrakeGlow(
      (this.isBraking ? 1.0 : 0) + driftFactor * 0.75 + (this.shiftKick > 0.2 ? 0.45 : 0)
    );

    const throttle =
      this.phase === 'cockpit_sprint' ||
      this.phase === 'chase_sprint' ||
      this.manualRevTimer > 0 ||
      (this.manualDrive &&
        !this.isBraking &&
        (this.keysDown.has('w') || this.keysDown.has('arrowup') || this.accelMode === 'auto'))
        ? 1
        : driftFactor * 0.9;
    this.audio.update({
      engineOn: this.engineOn,
      rpm: this.rpm,
      speedKmh: this.speedMs * 3.6,
      driftFactor: activeDrifting ? driftFactor : 0,
      timeScale: this.timeScale,
      throttle,
    });

    if (this.cinemaPass) {
      this.cinemaPass.uniforms.uSlowMo.value = THREE.MathUtils.clamp((1 - this.timeScale) / 0.78, 0, 1);
    }
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.telemetryAccum += rawDt;
    if (this.telemetryAccum >= 0.05) {
      this.telemetryAccum = 0;
      this.emitTelemetry();
    }

    this.scheduleNextFrame();
  }

  /** Director logic selecting multi-cut angles automatically unless user manually pinned a preset */
  private getActiveDirectorCameraPreset(): CameraPreset {
    if (this.userForcedPreset) return this.userForcedPreset;
    if (this.manualDrive) return this.cameraPreset;

    const lm = this.world.landmarks;
    if (this.phase === 'cockpit_sprint') {
      // Launch in Driver Cockpit, then quick exhilarating Hood Slam cut mid-climb!
      return this.roadU < lm.startU + 0.115 ? 'cockpit' : 'hood';
    }
    if (this.phase === 'chase_sprint') {
      // Cut smoothly: Low Chase -> 826M Wheel Rim traffic pass -> Quad Exhaust push!
      const span = Math.max(0.01, lm.hairpinEntryU - (lm.startU + 0.18));
      const p = THREE.MathUtils.clamp((this.roadU - (lm.startU + 0.18)) / span, 0, 1);
      if (p < 0.42) return 'chase';
      if (p < 0.66) return 'wheel';
      return 'bumper';
    }
    if (this.phase === 'hairpin_drift') {
      const span = Math.max(0.01, lm.hairpinExitU - lm.hairpinEntryU);
      const p = THREE.MathUtils.clamp((this.roadU - lm.hairpinEntryU) / span, 0, 1);
      return p < 0.72 ? 'drift' : 'helicopter';
    }
    return this.cameraPreset;
  }

  private updateSequence(dt: number, rawDt: number): void {
    this.phaseTimer += rawDt;
    this.shiftKick = Math.max(0, this.shiftKick - rawDt * 3.2);

    if (this.manualRevTimer > 0) {
      this.manualRevTimer = Math.max(0, this.manualRevTimer - rawDt);
      this.rpm = 1200 + Math.sin((1 - this.manualRevTimer / 0.9) * Math.PI) * 5900;
    }

    if (this.phase === 'setup') {
      this.positionCarOnRoad(this.roadU, 0, 0.24);
      return;
    }

    if (this.phase === 'landing') {
      this.car.setStartButtonProgress(0, 0, 0.4 + Math.sin(this.elapsedClock * 2.5) * 0.15);
      this.car.setAmbientGlow(0.18);
      this.positionCarOnRoad(this.roadU, 0, 0);
      return;
    }

    if (this.phase === 'inserting') {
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
      this.bootSweep = Math.min(1, this.phaseTimer / 1.1);
      if (this.phaseTimer < 0.45) {
        this.rpm = 400 + (this.phaseTimer / 0.45) * 2900;
      } else {
        this.rpm = THREE.MathUtils.damp(this.rpm, 1450, 3.0, rawDt);
      }
      if (this.phaseTimer > 0.95 && this.phaseTimer < 1.35) {
        this.exhaustFlash = Math.max(this.exhaustFlash, this.exhaustOpen ? 0.72 : 0.25);
      }
      this.car.bodyGroup.rotation.z = Math.sin(this.elapsedClock * 55) * 0.004 * Math.max(0, 1 - this.phaseTimer / 0.9);
      this.car.setAmbientGlow(1.0);

      if (this.phaseTimer >= 1.85) {
        this.phase = 'cockpit_sprint';
        this.cameraPreset = 'cockpit';
        this.phaseTimer = 0;
        this.gearIndex = 1;
        this.lastGearShifted = 1;
        this.audio.playGearShift(1);
        this.shiftKick = 0.75;
      }
      this.positionCarOnRoad(this.roadU, 0, 0);
      return;
    }

    // Endless Driving Game Physics (AUTO/MANUAL accel + Arrows steering/back + Space brake)
    if (this.manualDrive && this.phase === 'explore') {
      this.hitCooldown = Math.max(0, this.hitCooldown - rawDt);
      const forward = this.keysDown.has('w') || this.keysDown.has('arrowup');
      const back = this.keysDown.has('s') || this.keysDown.has('arrowdown');
      const left = this.keysDown.has('a') || this.keysDown.has('arrowleft');
      const right = this.keysDown.has('d') || this.keysDown.has('arrowright');
      const spaceBrake = this.keysDown.has(' ');

      this.isBraking = spaceBrake || (back && this.speedMs > 1.2);

      if (spaceBrake) {
        // Spacebar = Hard Brake & Drift Handbrake
        if (this.speedMs > 0) {
          this.speedMs = Math.max(0, this.speedMs - 34 * dt);
        } else {
          this.speedMs = Math.min(0, this.speedMs + 24 * dt);
        }
      } else if (back) {
        // Down Arrow / S = Decelerate -> Back / Reverse!
        if (this.speedMs > 0.6) {
          this.speedMs = Math.max(0, this.speedMs - 26 * dt);
        } else {
          this.speedMs = Math.max(-8.5, this.speedMs - 11 * dt);
        }
      } else if (this.accelMode === 'auto') {
        // AUTO Mode: Continuous forward drive (~160 km/h cruise, Up Arrow boosts to ~266 km/h!)
        const autoTarget = forward ? 74 : 45;
        if (this.speedMs < autoTarget) {
          this.speedMs = Math.min(autoTarget, this.speedMs + (forward ? 18.5 : 12.5) * dt);
        } else {
          this.speedMs = Math.max(autoTarget, this.speedMs - 6 * dt);
        }
      } else if (forward) {
        // MANUAL Mode: Up Arrow / W accelerates up to top speed
        this.speedMs = Math.min(74, this.speedMs + 17.5 * dt);
      } else {
        // MANUAL coasting resistance
        if (this.speedMs > 0) this.speedMs = Math.max(0, this.speedMs - 4.6 * dt);
        else if (this.speedMs < 0) this.speedMs = Math.min(0, this.speedMs + 7 * dt);
      }

      const steerInput = (left ? -1 : 0) + (right ? 1 : 0);
      const speedFactor = Math.max(0.25, Math.min(1, Math.abs(this.speedMs) / 14));
      const reverseDir = this.speedMs < -0.5 ? -1 : 1;
      this.lateralOffset = THREE.MathUtils.clamp(
        this.lateralOffset + steerInput * reverseDir * speedFactor * 4.8 * dt,
        -4.1,
        4.1
      );

      const prevU = this.roadU;
      this.roadU += (this.speedMs * dt) / this.world.roadLength;

      // Seamless Endless Two-Way Loop Wrap (snaps camera cleanly across seam with zero streak!)
      let wrapped = false;
      if (this.roadU > 0.94) {
        this.roadU = 0.055;
        wrapped = true;
      } else if (this.roadU < 0.045) {
        this.roadU = 0.935;
        wrapped = true;
      }
      if (wrapped) {
        this.positionCarOnRoad(this.roadU, this.slipRad, this.steerRad);
        this.computeCameraGoal(0, true);
        _smoothCamPos.copy(_desiredCamPos);
        _smoothCamLook.copy(_desiredCamLook);
        this.prevCamPos.copy(_desiredCamPos);
        this.prevCamLook.copy(_desiredCamLook);
        this.camBlendTime = 1;
      }

      // Distance & Overtake / Two-Way Traffic Collision Physics
      const stepKm = (Math.abs(this.speedMs) * dt) / 1000;
      this.distanceKm += stepKm;
      this.gameScore += Math.round(stepKm * 120);

      const check = this.traffic.checkCollisionAndOvertakes(
        this.roadU,
        this.lateralOffset,
        Math.abs(this.speedMs)
      );
      if (check.overtakesDelta > 0) {
        this.overtakes += check.overtakesDelta;
        this.gameScore += check.overtakesDelta * 100;
      }
      if (check.hit && this.hitCooldown <= 0) {
        this.hitCooldown = 0.55;
        this.lateralOffset = THREE.MathUtils.clamp(this.lateralOffset + check.pushLateral * 0.75, -4.0, 4.0);
        this.speedMs *= 0.58;
        this.shiftKick = 1.0;
        this.audio.playGearShift(0.7);
      }
      void prevU;

      const targetSlip =
        spaceBrake && Math.abs(this.speedMs) > 8
          ? (steerInput !== 0 ? -steerInput : 1) * (this.driveMode === '4wd_sport' ? 0.30 : 0.64)
          : -steerInput * (Math.abs(this.speedMs) > 18 ? 0.16 : 0.04);
      this.slipRad = THREE.MathUtils.damp(this.slipRad, targetSlip, 5.8, dt);
      this.steerRad = THREE.MathUtils.damp(this.steerRad, -this.slipRad * 0.65 - steerInput * 0.25, 7.5, dt);

      const kmh = Math.abs(this.speedMs * 3.6);
      const nextGear =
        this.speedMs < -0.5
          ? 0
          : kmh > 228
            ? 6
            : kmh > 176
              ? 5
              : kmh > 136
                ? 4
                : kmh > 92
                  ? 3
                  : kmh > 56
                    ? 2
                    : 1;
      if (nextGear !== this.lastGearShifted && this.manualRevTimer <= 0) {
        this.gearIndex = nextGear;
        if (nextGear > this.lastGearShifted && nextGear > 0) {
          this.audio.playGearShift(this.timeScale);
          this.shiftKick = 0.8;
          this.exhaustFlash = this.exhaustOpen ? 0.9 : 0.35;
        }
        this.lastGearShifted = nextGear;
      }
      if (this.manualRevTimer <= 0) {
        const targetRpm =
          forward || this.accelMode === 'auto' || spaceBrake
            ? Math.min(7200, 2100 + (kmh % 55) * 85)
            : 950 + kmh * 14;
        this.rpm = THREE.MathUtils.damp(this.rpm, targetRpm, 7.5, dt);
      }

      const wheelSpinDelta = ((this.speedMs * (spaceBrake ? 1.5 : 1)) / 0.345) * dt;
      this.car.setWheelSpinAndSteer(wheelSpinDelta, this.steerRad);
      this.car.bodyGroup.rotation.x = THREE.MathUtils.damp(
        this.car.bodyGroup.rotation.x,
        this.isBraking ? -0.022 : this.shiftKick * 0.025,
        9,
        rawDt
      );
      this.car.bodyGroup.rotation.z = THREE.MathUtils.damp(
        this.car.bodyGroup.rotation.z,
        -this.slipRad * 0.075,
        7,
        rawDt
      );
      this.positionCarOnRoad(this.roadU, this.slipRad, this.steerRad);
      return;
    }

    if (this.phase === 'cockpit_sprint' || this.phase === 'chase_sprint' || this.phase === 'hairpin_drift') {
      this.sequenceTime += dt;
      this.bootSweep = 1;

      const lm = this.world.landmarks;
      let targetSpeed = 48;
      if (this.phase === 'cockpit_sprint') {
        targetSpeed = 50;
      } else if (this.phase === 'chase_sprint') {
        targetSpeed = 55;
      } else {
        targetSpeed = this.driveMode === '4wd_sport' ? 43 : 35;
      }

      const accelRate = this.speedMs < targetSpeed ? 14.5 : 10.5;
      const speedDelta = targetSpeed - this.speedMs;
      const maxStep = accelRate * dt;
      this.speedMs = Math.abs(speedDelta) <= maxStep ? targetSpeed : this.speedMs + Math.sign(speedDelta) * maxStep;

      this.roadU += (this.speedMs * dt) / this.world.roadLength;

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
          this.exhaustFlash = this.exhaustOpen ? 0.95 : 0.35;
        }
        this.lastGearShifted = nextGear;
      }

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
        const targetRpm =
          this.phase === 'hairpin_drift'
            ? 5700 + Math.sin(this.elapsedClock * 7) * 580
            : 3100 + ratio * 4050;
        this.rpm = THREE.MathUtils.damp(this.rpm, targetRpm, 9, dt);
      }

      const targetLane = this.traffic.computeWeaveLateralOffset(this.roadU, this.phase === 'hairpin_drift');
      const prevLane = this.lateralOffset;
      this.lateralOffset = THREE.MathUtils.damp(this.lateralOffset, targetLane, 3.6, dt);
      const laneCutVel = (this.lateralOffset - prevLane) / Math.max(0.001, dt);

      if (this.phase === 'hairpin_drift') {
        const entry = lm.hairpinEntryU;
        const exit = lm.hairpinExitU;
        const uNorm = THREE.MathUtils.clamp((this.roadU - entry) / (exit - entry), 0, 1);
        const driftEnvelope = Math.sin(uNorm * Math.PI);
        const maxSlip = this.driveMode === '4wd_sport' ? 0.28 : 0.66;
        const targetSlip = driftEnvelope * maxSlip - THREE.MathUtils.clamp(laneCutVel * 0.045, -0.22, 0.22);
        this.slipRad = THREE.MathUtils.damp(this.slipRad, targetSlip, 5.2, dt);
        this.steerRad = THREE.MathUtils.damp(this.steerRad, -targetSlip * 0.68, 7.5, dt);
      } else {
        const weaveFactor = this.driveMode === '4wd_sport' ? 0.014 : 0.032;
        const weaveSlip = THREE.MathUtils.clamp(-laneCutVel * weaveFactor, -0.22, 0.22);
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

      if (!this.userForcedPreset) {
        this.cameraPreset = this.getActiveDirectorCameraPreset();
      }

      const cockpitSwitchU = lm.startU + 0.18;
      if (this.phase === 'cockpit_sprint' && this.roadU >= cockpitSwitchU && !this.userForcedPreset) {
        this.phase = 'chase_sprint';
        this.cameraPreset = this.getActiveDirectorCameraPreset();
      } else if (this.phase === 'chase_sprint' && this.roadU >= lm.hairpinEntryU && !this.userForcedPreset) {
        this.phase = 'hairpin_drift';
        this.cameraPreset = this.getActiveDirectorCameraPreset();
      } else if (this.phase === 'hairpin_drift' && this.roadU >= lm.hairpinExitU + 0.03) {
        if (this.userForcedPreset === 'drift') {
          this.vfx.reset();
          this.roadU = lm.hairpinEntryU;
        } else {
          // Animations seamlessly transition straight into Endless Alpine Driving Game!
          this.phase = 'explore';
          this.manualDrive = true;
          this.cameraPreset = this.userForcedPreset && this.userForcedPreset !== 'orbit' ? this.userForcedPreset : 'chase';
          this.userForcedPreset = null;
          this.speedMs = Math.max(28, this.speedMs);
          this.gearIndex = 2;
          this.lastGearShifted = 2;
          this.userSlowMoOverride = false;
          this.timeScale = 1.0;
          this.controls.enabled = false;
          this.controls.autoRotate = false;

          // Automatically finish & download video cleanly right when endless drive takes over!
          if (this.isAutoRecordingRun && this.isRecordingVideo) {
            window.setTimeout(() => {
              this.stopVideoRecording();
            }, 450);
          }
        }
      } else if (this.phase === 'cockpit_sprint' && this.roadU >= lm.cockpitEndU && this.userForcedPreset === 'cockpit') {
        this.roadU = lm.startU + 0.02;
      } else if (
        this.phase === 'chase_sprint' &&
        this.roadU >= lm.hairpinEntryU &&
        this.userForcedPreset &&
        this.userForcedPreset !== 'drift' &&
        this.userForcedPreset !== 'orbit'
      ) {
        this.roadU = lm.cockpitEndU;
      }

      const wheelRadius = 0.345;
      const wheelSpinBoost = this.phase === 'hairpin_drift' ? (this.driveMode === '4wd_sport' ? 1.25 : 1.65) : 1;
      const wheelSpinDelta = ((this.speedMs * wheelSpinBoost) / wheelRadius) * dt;
      this.car.setWheelSpinAndSteer(wheelSpinDelta, this.steerRad);

      const targetPitch = this.shiftKick * 0.028 - (this.speedMs < targetSpeed ? 0.015 : 0);
      const targetRoll = -this.slipRad * 0.075;
      this.car.bodyGroup.rotation.x = THREE.MathUtils.damp(this.car.bodyGroup.rotation.x, targetPitch, 9, rawDt);
      this.car.bodyGroup.rotation.z = THREE.MathUtils.damp(this.car.bodyGroup.rotation.z, targetRoll, 7, rawDt);

      this.positionCarOnRoad(this.roadU, this.slipRad, this.steerRad);
      return;
    }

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
    const roadYaw = Math.atan2(-f.tangent.x, -f.tangent.z);
    this.car.root.rotation.set(0, roadYaw + slipRad, 0);
  }

  private computeCameraGoal(rawDt: number, instant: boolean): void {
    this.car.root.updateMatrixWorld(true);
    const frame = this.world.sampleRoadFrame(this.roadU);
    const { distMult } = this.getPortraitCompensation();

    if (this.phase === 'landing' || this.phase === 'inserting') {
      _vec3A.set(0.14, 1.12, 0.34);
      _vec3B.set(-0.22, 0.84, -0.26);
      this.car.root.localToWorld(_vec3A);
      this.car.root.localToWorld(_vec3B);

      const sway = Math.sin(this.elapsedClock * 0.65) * 0.02;
      _desiredCamPos.copy(_vec3A).add(new THREE.Vector3(sway, Math.sin(this.elapsedClock * 0.45) * 0.01, 0));
      _desiredCamLook.copy(_vec3B);

      if (this.phase === 'inserting') {
        _vec3C.set(0.05, 0.96, 0.14);
        this.car.root.localToWorld(_vec3C);
        _desiredCamPos.lerp(_vec3C, Math.min(1, this.phaseTimer * 1.15));
      }
      return;
    }

    if (this.phase === 'ignition') {
      if (this.phaseTimer < 0.92) {
        // Interior cockpit cranking view: wheel Roundel + sweeping iDrive 8.5 gauge cluster
        _vec3A.set(-0.28, 1.05, 0.28);
        _vec3B.set(-0.18, 0.88, -2.6);
      } else {
        // Dramatic exterior rear-3/4 exhaust & LCI taillight flare cut on cold-start bark!
        _vec3A.set(1.38 * distMult, 0.56, 3.45 * distMult);
        _vec3B.set(0.02, 0.56, 1.65);
      }
      this.car.root.localToWorld(_vec3A);
      this.car.root.localToWorld(_vec3B);
      _desiredCamPos.copy(_vec3A);
      _desiredCamLook.copy(_vec3B);
      return;
    }

    if (this.phase === 'explore' && !this.controls.enabled && !this.manualDrive) {
      const s = this.scrollProgress;
      if (s < 0.34) {
        _vec3A.set(3.8 * distMult, 1.55, -5.0 * distMult);
        _vec3B.set(0, 0.72, -0.35);
      } else if (s < 0.68) {
        _vec3A.set(-1.5, 1.42, 0.68);
        _vec3B.set(-0.22, 0.88, -0.32);
      } else {
        _vec3A.set(6.4 * distMult, 2.85, 2.2 * distMult);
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
      return;
    }

    const activeCam = this.getActiveDirectorCameraPreset();

    if (activeCam === 'cockpit') {
      this.car.cockpitCameraAnchor.getWorldPosition(_desiredCamPos);
      this.car.cockpitLookAnchor.getWorldPosition(_desiredCamLook);
      const shake = this.shiftKick * 0.032 + Math.sin(this.elapsedClock * 42) * 0.0028 * (this.speedMs / 50);
      _desiredCamPos.y += shake;
      return;
    }

    if (activeCam === 'hood') {
      // Carbon Power-Dome Hood Slam POV looking forward down the alpine pass
      _vec3A.set(0.0, 1.09, -0.42);
      _vec3B.set(0.0, 0.84, -18.0);
      this.car.root.localToWorld(_vec3A);
      this.car.root.localToWorld(_vec3B);
      _desiredCamPos.copy(_vec3A);
      _desiredCamPos.y += this.shiftKick * 0.022 + Math.sin(this.elapsedClock * 38) * 0.0025;
      _desiredCamLook.copy(_vec3B);
      return;
    }

    if (activeCam === 'wheel') {
      // Valley-side low Forged 826M Y-spoke wheel & fender flare hero close-up
      _vec3A.set(1.44 * distMult, 0.48, -0.68);
      _vec3B.set(0.76, 0.44, 1.55);
      this.car.root.localToWorld(_vec3A);
      this.car.root.localToWorld(_vec3B);
      _desiredCamPos.copy(_vec3A);
      _desiredCamPos.y = Math.max(frame.position.y + 0.36, _desiredCamPos.y);
      _desiredCamLook.copy(_vec3B);
      return;
    }

    if (activeCam === 'bumper') {
      // Road-skimming Quad Exhaust & Custom License Plate action angle
      _vec3A.set(0.88 * distMult, 0.42, 3.25 * distMult);
      _vec3B.set(-0.04, 0.56, 1.45);
      this.car.root.localToWorld(_vec3A);
      this.car.root.localToWorld(_vec3B);
      _desiredCamPos.copy(_vec3A);
      _desiredCamPos.y = Math.max(frame.position.y + 0.34, _desiredCamPos.y);
      _desiredCamLook.copy(_vec3B);
      return;
    }

    if (activeCam === 'helicopter') {
      // High-altitude valley-side gyro-stabilized Cineflex Alpine Helicopter tracking rig
      const gentleDriftAngle = Math.sin(this.elapsedClock * 0.28) * 0.38;
      const heliDist = (15.5 + Math.min(4, this.speedMs * 0.08)) * distMult;
      _desiredCamPos
        .copy(this.car.root.position)
        .addScaledVector(frame.right, Math.cos(gentleDriftAngle) * heliDist)
        .addScaledVector(frame.tangent, -10.5 * distMult + Math.sin(gentleDriftAngle) * 4.2)
        .add(new THREE.Vector3(0, 12.8 * distMult, 0));

      _desiredCamLook
        .copy(this.car.root.position)
        .addScaledVector(frame.tangent, 6.2)
        .add(new THREE.Vector3(0, 0.85, 0));
      return;
    }

    if (activeCam === 'drift') {
      // Zero-occlusion Valley-Side FPV Gimbal Arc (+frame.right hemisphere ONLY so cliffs never block!)
      const uNorm =
        this.phase === 'hairpin_drift'
          ? THREE.MathUtils.clamp(
              (this.roadU - this.world.landmarks.hairpinEntryU) /
                (this.world.landmarks.hairpinExitU - this.world.landmarks.hairpinEntryU),
              0,
              1
            )
          : (Math.sin(this.elapsedClock * 0.45) * 0.5 + 0.5);

      const sweepAngle = THREE.MathUtils.lerp(-0.92, 1.02, uNorm);
      const dist = (8.4 - (1 - this.timeScale) * 1.9) * distMult;
      const droneAlt = 2.0 + Math.sin(uNorm * Math.PI) * 3.6;

      _desiredCamPos
        .copy(this.car.root.position)
        .addScaledVector(frame.right, Math.max(0.35, Math.cos(sweepAngle)) * dist)
        .addScaledVector(frame.tangent, Math.sin(sweepAngle) * dist)
        .add(new THREE.Vector3(0, droneAlt, 0));
      _desiredCamPos.y = Math.max(frame.position.y + 1.4, _desiredCamPos.y);

      _desiredCamLook
        .copy(this.car.root.position)
        .addScaledVector(frame.tangent, 1.35)
        .add(new THREE.Vector3(0, 0.72, 0));
      return;
    }

    // Default / 'chase': Low-slung Forza/GTA Widebody Pursuit (slight +valley bias for clear sightline)
    const speedPullBack = Math.min(0.95, (this.speedMs / 65) * 0.95);
    _desiredCamPos
      .copy(this.car.root.position)
      .addScaledVector(frame.tangent, -(4.95 + speedPullBack) * distMult)
      .addScaledVector(frame.right, 0.35 - this.lateralOffset * 0.22 - this.steerRad * 1.5)
      .add(new THREE.Vector3(0, 1.48 + (distMult - 1) * 0.45, 0));
    _desiredCamPos.y = Math.max(frame.position.y + 1.05, _desiredCamPos.y);

    _desiredCamLook
      .copy(this.car.root.position)
      .addScaledVector(frame.tangent, 5.8)
      .add(new THREE.Vector3(0, 0.88, 0));

    void rawDt;
  }

  private emitTelemetry(): void {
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

    const activeGearLabel =
      this.manualDrive && this.speedMs < -0.5 ? 'R' : gearLabels[this.gearIndex] ?? 'M4';

    this.callbacks.onTelemetry({
      phase: this.phase,
      cameraPreset: this.getActiveDirectorCameraPreset(),
      driveMode: this.driveMode,
      accelMode: this.accelMode,
      timeOfDay: this.timeOfDay,
      exhaustOpen: this.exhaustOpen,
      manualDrive: this.manualDrive,
      variant: this.buildConfig.variant,
      plateText: this.buildConfig.plateText,
      speedKmh: Math.abs(Math.round(this.speedMs * 3.6)),
      rpm: Math.round(this.rpm),
      gearLabel: activeGearLabel,
      driftDeg: Math.round((Math.abs(this.slipRad) * 180) / Math.PI),
      distanceKm: Number(this.distanceKm.toFixed(2)),
      overtakes: this.overtakes,
      gameScore: this.gameScore,
      timeScale: this.timeScale,
      isSlowMo: this.timeScale < 0.72,
      engineOn: this.engineOn,
      headlightsOn: this.headlightsOn,
      isRecordingVideo: this.isRecordingVideo,
      recordingDurationSec: this.isRecordingVideo ? (performance.now() - this.recordingStartTs) / 1000 : 0,
      isAutoRecordingRun: this.isAutoRecordingRun,
      sequenceProgress: progress,
      socketScreenX,
      socketScreenY,
    });
  }

  public dispose(): void {
    this.disposed = true;
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.ondataavailable = null;
        this.mediaRecorder.onstop = null;
        this.mediaRecorder.stop();
      }
      this.captureStreamRef?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore recorder teardown errors
    }
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleDriveKeyDown);
    window.removeEventListener('keyup', this.handleDriveKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.controls.dispose();
    this.composer?.dispose();
    this.envTarget?.dispose();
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
