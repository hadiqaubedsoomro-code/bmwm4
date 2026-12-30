/**
 * Procedural Web Audio synthesizer for BMW S58 twin-turbo inline-6 engine,
 * starter crank, button click, upshift DCT exhaust crackles, turbo spool,
 * drift tire screech, and slow-motion acoustic time-stretching.
 * Zero external audio files required.
 */
export class BmwAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mainFilter: BiquadFilterNode | null = null;

  // Engine oscillator bank (inline-6 harmonics)
  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engOsc3: OscillatorNode | null = null;
  private engSub: OscillatorNode | null = null;
  private engGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;

  // Turbo whistle
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  // Tire screech (bandpass filtered noise)
  private screechSource: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  // Wind rush (lowpass filtered noise)
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  private muted = false;
  private engineStarted = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const mainFilter = ctx.createBiquadFilter();
      mainFilter.type = 'lowpass';
      mainFilter.frequency.value = 18000;
      mainFilter.Q.value = 0.7;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : 0.75;

      mainFilter.connect(masterGain);
      masterGain.connect(ctx.destination);
      this.mainFilter = mainFilter;
      this.masterGain = masterGain;

      // Create reusable 2-second white/pink noise buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuffer;

      // Engine harmonic bank with subtle waveshaping warmth
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 420;
      engFilter.Q.value = 2.6;

      const shaper = ctx.createWaveShaper();
      shaper.curve = this.makeSaturationCurve(4.5);

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0001;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;

      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 82.5; // 1.5x fifth harmonic for inline-6 smoothness

      const osc3 = ctx.createOscillator();
      osc3.type = 'triangle';
      osc3.frequency.value = 110;

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = 27.5;

      const g1 = ctx.createGain(); g1.gain.value = 0.34;
      const g2 = ctx.createGain(); g2.gain.value = 0.24;
      const g3 = ctx.createGain(); g3.gain.value = 0.22;
      const gs = ctx.createGain(); gs.gain.value = 0.42;

      osc1.connect(g1); g1.connect(shaper);
      osc2.connect(g2); g2.connect(shaper);
      osc3.connect(g3); g3.connect(shaper);
      sub.connect(gs); gs.connect(engFilter);

      shaper.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(mainFilter);

      osc1.start();
      osc2.start();
      osc3.start();
      sub.start();

      this.engOsc1 = osc1;
      this.engOsc2 = osc2;
      this.engOsc3 = osc3;
      this.engSub = sub;
      this.engFilter = engFilter;
      this.engGain = engGain;

      // Twin-turbo spool whistle
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1400;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0.0001;
      turboOsc.connect(turboGain);
      turboGain.connect(mainFilter);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // Tire screech loop
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuffer;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1280;
      screechFilter.Q.value = 8.5;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0.0001;
      screechSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(mainFilter);
      screechSrc.start();
      this.screechSource = screechSrc;
      this.screechFilter = screechFilter;
      this.screechGain = screechGain;

      // Wind rush loop
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 340;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.0001;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(mainFilter);
      windSrc.start();
      this.windSource = windSrc;
      this.windFilter = windFilter;
      this.windGain = windGain;

      this.initialized = true;
    } catch {
      // Fail gracefully if Web Audio is blocked
    }
  }

  private makeSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 256;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Tactile mechanical click when pressing the Start button */
  public playButtonClick(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.075);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Crisp metallic dock-in lock sound when Start button seats into dashboard */
  public playButtonDock(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Mechanical latch thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(195, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    thudGain.gain.setValueAtTime(0.55, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.18);

    // Subtle BMW-style dual harmonic welcome chime
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.06 + idx * 0.11;
      const chime = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(freq, t);
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.linearRampToValueAtTime(0.16, t + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      chime.connect(cg);
      cg.connect(this.masterGain);
      chime.start(t);
      chime.stop(t + 0.6);
    });
  }

  /** Cold-start starter crank + twin-turbo inline-6 bark */
  public playIgnitionSequence(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.engineStarted = true;

    // Starter motor pulses (3 rapid cranks)
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.14;
      const crank = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      crank.type = 'sawtooth';
      crank.frequency.setValueAtTime(145 + i * 16, t);
      crank.frequency.exponentialRampToValueAtTime(195 + i * 18, t + 0.1);
      cg.gain.setValueAtTime(0.16, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      crank.connect(cg);
      cg.connect(this.mainFilter!);
      crank.start(t);
      crank.stop(t + 0.13);
    }

    // Ignition bark burst
    if (this.engGain && this.engFilter) {
      this.engGain.gain.cancelScheduledValues(now);
      this.engGain.gain.setValueAtTime(0.001, now + 0.36);
      this.engGain.gain.linearRampToValueAtTime(0.36, now + 0.48);
      this.engGain.gain.exponentialRampToValueAtTime(0.16, now + 1.15);

      this.engFilter.frequency.setValueAtTime(280, now + 0.36);
      this.engFilter.frequency.linearRampToValueAtTime(1350, now + 0.52);
      this.engFilter.frequency.exponentialRampToValueAtTime(420, now + 1.25);
    }

    if (this.noiseBuffer && this.mainFilter && !this.muted) {
      const bark = this.ctx.createBufferSource();
      bark.buffer = this.noiseBuffer;
      const bf = this.ctx.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 320;
      bf.Q.value = 1.6;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.001, now + 0.38);
      bg.gain.linearRampToValueAtTime(0.32, now + 0.46);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
      bark.connect(bf);
      bf.connect(bg);
      bg.connect(this.mainFilter);
      bark.start(now + 0.38);
      bark.stop(now + 0.95);
    }
  }

  /** Crisp ZF8/DCT gear upshift exhaust pop & snap */
  public playGearShift(timeScale = 1): void {
    if (!this.ctx || !this.mainFilter || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const stretch = Math.max(0.35, timeScale);

    // Exhaust bark cut & pop
    const pop = this.ctx.createBufferSource();
    pop.buffer = this.noiseBuffer;
    const pf = this.ctx.createBiquadFilter();
    pf.type = 'bandpass';
    pf.frequency.setValueAtTime(580 * stretch, now);
    pf.frequency.exponentialRampToValueAtTime(160 * stretch, now + 0.14 / stretch);
    pf.Q.value = 2.1;

    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.28, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.18 / stretch);

    pop.connect(pf);
    pf.connect(pg);
    pg.connect(this.mainFilter);
    pop.start(now);
    pop.stop(now + 0.22 / stretch);

    // Secondary crackle pop
    const pop2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    pop2.type = 'sawtooth';
    pop2.frequency.setValueAtTime(140 * stretch, now + 0.03);
    pop2.frequency.exponentialRampToValueAtTime(48 * stretch, now + 0.12);
    g2.gain.setValueAtTime(0.22, now + 0.03);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    pop2.connect(g2);
    g2.connect(this.mainFilter);
    pop2.start(now + 0.03);
    pop2.stop(now + 0.15);
  }

  /** Manual engine rev blip for interactive button */
  public playRevBlip(): void {
    this.unlock();
    if (!this.ctx || !this.engOsc1 || !this.engGain || !this.engFilter) return;
    this.engineStarted = true;
    const now = this.ctx.currentTime;
    this.engGain.gain.cancelScheduledValues(now);
    this.engGain.gain.setValueAtTime(0.16, now);
    this.engGain.gain.linearRampToValueAtTime(0.36, now + 0.25);
    this.engGain.gain.exponentialRampToValueAtTime(0.14, now + 0.95);

    this.engFilter.frequency.cancelScheduledValues(now);
    this.engFilter.frequency.setValueAtTime(420, now);
    this.engFilter.frequency.linearRampToValueAtTime(2200, now + 0.28);
    this.engFilter.frequency.exponentialRampToValueAtTime(460, now + 0.95);

    setTimeout(() => {
      this.playGearShift(1);
    }, 310);
  }

  /** Per-frame synthesis update mapped to RPM, speed, drift angle, and slow-mo */
  public update(params: {
    engineOn: boolean;
    rpm: number; // 800..7500
    speedKmh: number;
    driftFactor: number; // 0..1
    timeScale: number; // 0.22..1.0
    throttle: number; // 0..1
  }): void {
    if (!this.initialized || !this.ctx || !this.engOsc1 || !this.engOsc2 || !this.engOsc3 || !this.engSub) return;

    const now = this.ctx.currentTime;
    const tScale = THREE_CLAMP(params.timeScale, 0.22, 1.0);
    const pitchScale = 0.42 + tScale * 0.58; // Authentic slow-motion pitch drop

    // Global slow-motion low-pass muffle
    if (this.mainFilter) {
      const targetMainCutoff = tScale < 0.75 ? 2400 + tScale * 5500 : 18000;
      this.mainFilter.frequency.setTargetAtTime(targetMainCutoff, now, 0.08);
    }

    if (!params.engineOn || !this.engineStarted) {
      this.engGain?.gain.setTargetAtTime(0.0001, now, 0.15);
      this.turboGain?.gain.setTargetAtTime(0.0001, now, 0.15);
      this.screechGain?.gain.setTargetAtTime(0.0001, now, 0.12);
      this.windGain?.gain.setTargetAtTime(0.0001, now, 0.15);
      return;
    }

    const rpmNorm = THREE_CLAMP((params.rpm - 750) / 6750, 0, 1);
    const baseFreq = (40 + rpmNorm * 145) * pitchScale;

    this.engOsc1.frequency.setTargetAtTime(baseFreq, now, 0.035);
    this.engOsc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.035);
    this.engOsc3.frequency.setTargetAtTime(baseFreq * 2.0, now, 0.035);
    this.engSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.035);

    const engLevel = (0.11 + rpmNorm * 0.16 + params.throttle * 0.07) * (0.7 + tScale * 0.3);
    this.engGain?.gain.setTargetAtTime(engLevel, now, 0.05);
    this.engFilter?.frequency.setTargetAtTime((360 + rpmNorm * 1950 + params.throttle * 650) * pitchScale, now, 0.05);

    // Turbo spool at high RPM
    const turboLevel = rpmNorm > 0.35 ? (rpmNorm - 0.35) * 0.07 * tScale : 0.0001;
    this.turboOsc?.frequency.setTargetAtTime((1250 + rpmNorm * 2600) * pitchScale, now, 0.06);
    this.turboGain?.gain.setTargetAtTime(turboLevel, now, 0.06);

    // Drift tire screech + subtle sand/gravel spray texture
    const screechLevel = THREE_CLAMP(params.driftFactor, 0, 1) * 0.21 * (0.78 + tScale * 0.22);
    this.screechFilter?.frequency.setTargetAtTime((1020 + params.driftFactor * 520) * (0.58 + tScale * 0.42), now, 0.045);
    this.screechGain?.gain.setTargetAtTime(screechLevel > 0.005 ? screechLevel : 0.0001, now, 0.05);

    // Wind rush + high-speed canyon air / sand grit rush
    const speedNorm = THREE_CLAMP(params.speedKmh / 240, 0, 1);
    const windLevel = (speedNorm * 0.12 + params.driftFactor * 0.085) * tScale;
    this.windFilter?.frequency.setTargetAtTime((240 + speedNorm * 1350 + params.driftFactor * 950) * pitchScale, now, 0.07);
    this.windGain?.gain.setTargetAtTime(windLevel > 0.002 ? windLevel : 0.0001, now, 0.08);
  }

  public stop(): void {
    this.engineStarted = false;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.engGain?.gain.setTargetAtTime(0.0001, now, 0.08);
    this.turboGain?.gain.setTargetAtTime(0.0001, now, 0.08);
    this.screechGain?.gain.setTargetAtTime(0.0001, now, 0.08);
    this.windGain?.gain.setTargetAtTime(0.0001, now, 0.08);
  }

  public dispose(): void {
    try {
      this.engOsc1?.stop();
      this.engOsc2?.stop();
      this.engOsc3?.stop();
      this.engSub?.stop();
      this.turboOsc?.stop();
      this.screechSource?.stop();
      this.windSource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.initialized = false;
  }
}

function THREE_CLAMP(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
