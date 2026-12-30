/**
 * Multi-order Procedural Web Audio Synthesizer for the BMW M4 (G82) S58 3.0L Twin-Turbo Inline-6:
 * - True inline-6 firing harmonics (0.5x sub, 1x, 1.5x, 3.0x firing order, 4.5x metallic rasp)
 * - Dual resonant exhaust chamber formants (M Sound open vs Comfort valve acoustic profile)
 * - Cold-start compression cranking + high-flare catalytic bark
 * - ZF8/DCT upshift crackles, throttle-lift overrun burbles/pops, and turbo blow-off flutter
 * - Drift tire screech, canyon wind rush, and synchronized MediaStreamAudioDestinationNode for video export
 */
export class BmwAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mainFilter: BiquadFilterNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;

  // S58 Inline-6 harmonic oscillator bank
  private engSub: OscillatorNode | null = null;
  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engOsc3: OscillatorNode | null = null;
  private engRasp: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private raspFilter: BiquadFilterNode | null = null;
  private raspGain: GainNode | null = null;
  private engGain: GainNode | null = null;

  // Twin-turbo spool whine
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  // Tire screech & gravel spray
  private screechSource: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  // High-speed canyon wind rush
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  private muted = false;
  private engineStarted = false;
  private exhaustOpen = true;
  private prevThrottle = 0;
  private lastCrackleTs = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const mainFilter = ctx.createBiquadFilter();
      mainFilter.type = 'lowpass';
      mainFilter.frequency.value = 18000;
      mainFilter.Q.value = 0.7;

      // Subtle warm bus compressor so layered pops & rasp stay punchy without clipping
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : 0.82;

      const mediaDest = ctx.createMediaStreamDestination();
      this.mediaDest = mediaDest;

      mainFilter.connect(comp);
      comp.connect(masterGain);
      masterGain.connect(ctx.destination);
      masterGain.connect(mediaDest);

      this.mainFilter = mainFilter;
      this.masterGain = masterGain;

      // Reusable 2-second broadband noise buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuffer;

      // S58 Exhaust body lowpass + tube-saturation waveshaper
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 460;
      engFilter.Q.value = 2.4;

      const shaper = ctx.createWaveShaper();
      shaper.curve = this.makeSaturationCurve(6.2);

      // Resonant M Performance straight-six rasp chamber (bandpass ~560 Hz)
      const raspFilter = ctx.createBiquadFilter();
      raspFilter.type = 'bandpass';
      raspFilter.frequency.value = 560;
      raspFilter.Q.value = 2.8;

      const raspGain = ctx.createGain();
      raspGain.gain.value = 0.0001;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0001;

      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = 26;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 52;

      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 78; // 1.5x fifth harmonic — classic straight-six signature

      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.value = 156; // 3.0x firing order

      const oscRasp = ctx.createOscillator();
      oscRasp.type = 'sawtooth';
      oscRasp.frequency.value = 234; // 4.5x metallic header rasp

      const gs = ctx.createGain();
      gs.gain.value = 0.38;
      const g1 = ctx.createGain();
      g1.gain.value = 0.32;
      const g2 = ctx.createGain();
      g2.gain.value = 0.28;
      const g3 = ctx.createGain();
      g3.gain.value = 0.20;
      const gr = ctx.createGain();
      gr.gain.value = 0.22;

      sub.connect(gs);
      gs.connect(engFilter);

      osc1.connect(g1);
      g1.connect(shaper);
      osc2.connect(g2);
      g2.connect(shaper);
      osc3.connect(g3);
      g3.connect(shaper);

      shaper.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(mainFilter);

      oscRasp.connect(gr);
      gr.connect(raspFilter);
      raspFilter.connect(raspGain);
      raspGain.connect(mainFilter);

      sub.start();
      osc1.start();
      osc2.start();
      osc3.start();
      oscRasp.start();

      this.engSub = sub;
      this.engOsc1 = osc1;
      this.engOsc2 = osc2;
      this.engOsc3 = osc3;
      this.engRasp = oscRasp;
      this.engFilter = engFilter;
      this.raspFilter = raspFilter;
      this.raspGain = raspGain;
      this.engGain = engGain;

      // Twin-turbocharger compressor spool
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1550;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0.0001;
      turboOsc.connect(turboGain);
      turboGain.connect(mainFilter);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // Drift tire screech loop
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

      // Alpine canyon wind rush loop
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

  /** Exposed MediaStream for synchronized canvas+audio MediaRecorder video download */
  public getRecordingStream(): MediaStream | null {
    this.unlock();
    return this.mediaDest?.stream ?? null;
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
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.82, this.ctx.currentTime, 0.05);
    }
  }

  public setExhaustOpen(open: boolean): void {
    this.exhaustOpen = open;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Tactile mechanical switch click */
  public playButtonClick(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.075);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Crisp dock-in latch sound when Start switch seats into console */
  public playButtonDock(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(205, now);
    thud.frequency.exponentialRampToValueAtTime(46, now + 0.14);
    thudGain.gain.setValueAtTime(0.55, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.18);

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

  /** Cold-start starter solenoid crank + S58 twin-turbo flare bark & exhaust burble */
  public playIgnitionSequence(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.engineStarted = true;

    // 4 rapid high-torque starter compression pulses
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.115;
      const crank = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      crank.type = 'sawtooth';
      crank.frequency.setValueAtTime(132 + i * 16, t);
      crank.frequency.exponentialRampToValueAtTime(205 + i * 18, t + 0.085);
      cg.gain.setValueAtTime(0.17, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.105);
      crank.connect(cg);
      cg.connect(this.mainFilter!);
      crank.start(t);
      crank.stop(t + 0.11);
    }

    // Immediate S58 cold-start flare bark
    if (this.engGain && this.engFilter && this.raspGain) {
      this.engGain.gain.cancelScheduledValues(now);
      this.engGain.gain.setValueAtTime(0.001, now + 0.39);
      this.engGain.gain.linearRampToValueAtTime(0.42, now + 0.49);
      this.engGain.gain.exponentialRampToValueAtTime(0.18, now + 1.25);

      this.engFilter.frequency.setValueAtTime(310, now + 0.39);
      this.engFilter.frequency.linearRampToValueAtTime(1850, now + 0.52);
      this.engFilter.frequency.exponentialRampToValueAtTime(480, now + 1.35);

      this.raspGain.gain.cancelScheduledValues(now);
      this.raspGain.gain.setValueAtTime(0.001, now + 0.40);
      this.raspGain.gain.linearRampToValueAtTime(this.exhaustOpen ? 0.24 : 0.08, now + 0.52);
      this.raspGain.gain.exponentialRampToValueAtTime(0.05, now + 1.25);
    }

    if (this.noiseBuffer && this.mainFilter && !this.muted) {
      const bark = this.ctx.createBufferSource();
      bark.buffer = this.noiseBuffer;
      const bf = this.ctx.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.setValueAtTime(340, now + 0.40);
      bf.frequency.exponentialRampToValueAtTime(210, now + 0.95);
      bf.Q.value = 1.7;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.001, now + 0.40);
      bg.gain.linearRampToValueAtTime(this.exhaustOpen ? 0.38 : 0.18, now + 0.48);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
      bark.connect(bf);
      bf.connect(bg);
      bg.connect(this.mainFilter);
      bark.start(now + 0.40);
      bark.stop(now + 1.0);
    }

    if (this.exhaustOpen) {
      window.setTimeout(() => {
        if (this.engineStarted) this.playOverrunCrackles(1, 3);
      }, 920);
    }
  }

  /** Crisp ZF8/M Steptronic upshift double-pop & turbo wastegate flutter */
  public playGearShift(timeScale = 1): void {
    if (!this.ctx || !this.mainFilter || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const stretch = Math.max(0.32, timeScale);
    const valveBoost = this.exhaustOpen ? 1.05 : 0.32;

    // Torque-cut exhaust crack
    const pop = this.ctx.createBufferSource();
    pop.buffer = this.noiseBuffer;
    const pf = this.ctx.createBiquadFilter();
    pf.type = 'bandpass';
    pf.frequency.setValueAtTime((this.exhaustOpen ? 720 : 380) * stretch, now);
    pf.frequency.exponentialRampToValueAtTime(145 * stretch, now + 0.15 / stretch);
    pf.Q.value = 2.0;

    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.34 * valveBoost, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.19 / stretch);

    pop.connect(pf);
    pf.connect(pg);
    pg.connect(this.mainFilter);
    pop.start(now);
    pop.stop(now + 0.22 / stretch);

    // Punchy low-end exhaust double-thump
    const thumpCount = this.exhaustOpen ? 2 : 1;
    for (let i = 0; i < thumpCount; i++) {
      const t = now + i * (0.048 / stretch);
      const pop2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      pop2.type = 'sawtooth';
      pop2.frequency.setValueAtTime((165 - i * 28) * stretch, t);
      pop2.frequency.exponentialRampToValueAtTime(44 * stretch, t + 0.11 / stretch);
      g2.gain.setValueAtTime((0.26 - i * 0.08) * valveBoost, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.13 / stretch);
      pop2.connect(g2);
      g2.connect(this.mainFilter);
      pop2.start(t);
      pop2.stop(t + 0.14 / stretch);
    }

    // Subtle twin-turbo compressor flutter ("stu-tu-tu") on shift lift
    this.playTurboFlutter(stretch, 0.55);
  }

  /** Realistic M Performance overrun burbles, crackles & gunshot pops on throttle lift */
  public playOverrunCrackles(timeScale = 1, popCount = 4): void {
    if (!this.ctx || !this.mainFilter || !this.noiseBuffer || this.muted || !this.exhaustOpen) return;
    const now = this.ctx.currentTime;
    const stretch = Math.max(0.35, timeScale);

    let offset = 0;
    for (let i = 0; i < popCount; i++) {
      offset += (0.055 + Math.random() * 0.085) / stretch;
      const t = now + offset;
      const isHeavyPop = i === 0 || Math.random() > 0.55;

      const burst = this.ctx.createBufferSource();
      burst.buffer = this.noiseBuffer;
      const bf = this.ctx.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.setValueAtTime((isHeavyPop ? 540 : 880) * stretch, t);
      bf.frequency.exponentialRampToValueAtTime(160 * stretch, t + 0.08 / stretch);
      bf.Q.value = isHeavyPop ? 1.8 : 2.9;

      const bg = this.ctx.createGain();
      const peak = isHeavyPop ? 0.30 : 0.18;
      bg.gain.setValueAtTime(peak, t);
      bg.gain.exponentialRampToValueAtTime(0.001, t + (isHeavyPop ? 0.10 : 0.065) / stretch);

      burst.connect(bf);
      bf.connect(bg);
      bg.connect(this.mainFilter);
      burst.start(t);
      burst.stop(t + 0.12 / stretch);

      if (isHeavyPop) {
        const snap = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        snap.type = 'triangle';
        snap.frequency.setValueAtTime(190 * stretch, t);
        snap.frequency.exponentialRampToValueAtTime(52 * stretch, t + 0.07 / stretch);
        sg.gain.setValueAtTime(0.18, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.08 / stretch);
        snap.connect(sg);
        sg.connect(this.mainFilter);
        snap.start(t);
        snap.stop(t + 0.09 / stretch);
      }
    }
  }

  /** Twin-turbo wastegate/BOV compressor flutter pulses */
  public playTurboFlutter(timeScale = 1, intensity = 0.7): void {
    if (!this.ctx || !this.mainFilter || this.muted) return;
    const now = this.ctx.currentTime;
    const stretch = Math.max(0.35, timeScale);

    for (let i = 0; i < 3; i++) {
      const t = now + i * (0.048 / stretch);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const fStart = (2250 - i * 310) * (0.45 + stretch * 0.55);
      osc.frequency.setValueAtTime(fStart, t);
      osc.frequency.exponentialRampToValueAtTime(fStart * 0.68, t + 0.04 / stretch);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.045 * intensity * (1 - i * 0.25), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.044 / stretch);

      osc.connect(g);
      g.connect(this.mainFilter);
      osc.start(t);
      osc.stop(t + 0.05 / stretch);
    }
  }

  /** Manual engine rev blip with S58 rasp & overrun crackles on rev drop */
  public playRevBlip(): void {
    this.unlock();
    if (!this.ctx || !this.engOsc1 || !this.engGain || !this.engFilter) return;
    this.engineStarted = true;
    const now = this.ctx.currentTime;

    this.engGain.gain.cancelScheduledValues(now);
    this.engGain.gain.setValueAtTime(0.18, now);
    this.engGain.gain.linearRampToValueAtTime(0.42, now + 0.24);
    this.engGain.gain.exponentialRampToValueAtTime(0.15, now + 0.95);

    this.engFilter.frequency.cancelScheduledValues(now);
    this.engFilter.frequency.setValueAtTime(440, now);
    this.engFilter.frequency.linearRampToValueAtTime(2450, now + 0.26);
    this.engFilter.frequency.exponentialRampToValueAtTime(480, now + 0.95);

    window.setTimeout(() => {
      this.playGearShift(1);
      if (this.exhaustOpen) {
        window.setTimeout(() => this.playOverrunCrackles(1, 5), 110);
      }
    }, 300);
  }

  /** Per-frame multi-order S58 acoustic synthesis */
  public update(params: {
    engineOn: boolean;
    rpm: number; // 800..7500
    speedKmh: number;
    driftFactor: number; // 0..1
    timeScale: number; // 0.22..1.0
    throttle: number; // 0..1
  }): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engOsc1 ||
      !this.engOsc2 ||
      !this.engOsc3 ||
      !this.engSub ||
      !this.engRasp
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const tScale = THREE_CLAMP(params.timeScale, 0.22, 1.0);
    const pitchScale = 0.42 + tScale * 0.58;

    if (this.mainFilter) {
      const targetMainCutoff = tScale < 0.75 ? 2500 + tScale * 5600 : 18000;
      this.mainFilter.frequency.setTargetAtTime(targetMainCutoff, now, 0.08);
    }

    if (!params.engineOn || !this.engineStarted) {
      this.engGain?.gain.setTargetAtTime(0.0001, now, 0.15);
      this.raspGain?.gain.setTargetAtTime(0.0001, now, 0.15);
      this.turboGain?.gain.setTargetAtTime(0.0001, now, 0.15);
      this.screechGain?.gain.setTargetAtTime(0.0001, now, 0.12);
      this.windGain?.gain.setTargetAtTime(0.0001, now, 0.15);
      this.prevThrottle = params.throttle;
      return;
    }

    // Trigger authentic overrun crackles + BOV flutter when snapping off throttle at high RPM
    if (this.prevThrottle > 0.6 && params.throttle < 0.25 && params.rpm > 3400) {
      if (now - this.lastCrackleTs > 0.75) {
        this.lastCrackleTs = now;
        this.playTurboFlutter(tScale, 0.65);
        if (this.exhaustOpen) {
          this.playOverrunCrackles(tScale, 4);
        }
      }
    }
    this.prevThrottle = params.throttle;

    const rpmNorm = THREE_CLAMP((params.rpm - 750) / 6750, 0, 1);
    const baseFreq = (38 + rpmNorm * 148) * pitchScale;

    this.engSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.032);
    this.engOsc1.frequency.setTargetAtTime(baseFreq, now, 0.032);
    this.engOsc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.032);
    this.engOsc3.frequency.setTargetAtTime(baseFreq * 3.0, now, 0.032);
    this.engRasp.frequency.setTargetAtTime(baseFreq * 4.5, now, 0.032);

    const valveGain = this.exhaustOpen ? 1.18 : 0.64;
    const engLevel = (0.12 + rpmNorm * 0.16 + params.throttle * 0.08) * (0.72 + tScale * 0.28) * valveGain;
    const valveCutoffBonus = this.exhaustOpen ? 580 : -150;
    this.engGain?.gain.setTargetAtTime(engLevel, now, 0.048);
    this.engFilter?.frequency.setTargetAtTime(
      Math.max(180, (370 + rpmNorm * 2100 + params.throttle * 700 + valveCutoffBonus) * pitchScale),
      now,
      0.048
    );

    // Metallic S58 twin-pipe rasp peaking at 3,500–7,200 RPM under load
    const raspStrength = Math.max(0, rpmNorm - 0.18) * (this.exhaustOpen ? 0.16 : 0.04) * (0.45 + params.throttle * 0.55);
    this.raspFilter?.frequency.setTargetAtTime((480 + rpmNorm * 820) * pitchScale, now, 0.05);
    this.raspGain?.gain.setTargetAtTime(Math.max(0.0001, raspStrength * tScale), now, 0.05);

    // Twin-turbo compressor spool
    const turboLevel = rpmNorm > 0.3 ? (rpmNorm - 0.3) * (this.exhaustOpen ? 0.085 : 0.048) * tScale : 0.0001;
    this.turboOsc?.frequency.setTargetAtTime((1320 + rpmNorm * 2850) * pitchScale, now, 0.055);
    this.turboGain?.gain.setTargetAtTime(turboLevel, now, 0.055);

    // Drift tire screech
    const screechLevel = THREE_CLAMP(params.driftFactor, 0, 1) * 0.21 * (0.78 + tScale * 0.22);
    this.screechFilter?.frequency.setTargetAtTime((1020 + params.driftFactor * 520) * (0.58 + tScale * 0.42), now, 0.045);
    this.screechGain?.gain.setTargetAtTime(screechLevel > 0.005 ? screechLevel : 0.0001, now, 0.05);

    // Canyon wind rush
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
    this.raspGain?.gain.setTargetAtTime(0.0001, now, 0.08);
    this.turboGain?.gain.setTargetAtTime(0.0001, now, 0.08);
    this.screechGain?.gain.setTargetAtTime(0.0001, now, 0.08);
    this.windGain?.gain.setTargetAtTime(0.0001, now, 0.08);
  }

  public dispose(): void {
    try {
      this.engSub?.stop();
      this.engOsc1?.stop();
      this.engOsc2?.stop();
      this.engOsc3?.stop();
      this.engRasp?.stop();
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
