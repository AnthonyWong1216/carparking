// Pure Web Audio API procedural sound engine (zero external audio files).
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.muted = false;
    this.ready = false;

    this._blinkTimer = 0;
    this._blinkPhase = 0;
    this._beepTimer = 0;
    this._contBeepOsc = null;
    this._contBeepGain = null;
  }

  unlock() {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.45;
      this.master.connect(this.ctx.destination);

      // Engine idle/rev synth
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.engineOsc1.frequency.value = 54;
      this.engineOsc2.frequency.value = 108;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 180;
      this.engineFilter.Q.value = 1.6;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.04;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);

      this.engineOsc1.start();
      this.engineOsc2.start();

      // Continuous close-range parking sensor tone
      this._contBeepOsc = this.ctx.createOscillator();
      this._contBeepOsc.type = 'sine';
      this._contBeepOsc.frequency.value = 1950;
      this._contBeepGain = this.ctx.createGain();
      this._contBeepGain.gain.value = 0;
      this._contBeepOsc.connect(this._contBeepGain);
      this._contBeepGain.connect(this.master);
      this._contBeepOsc.start();

      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  update(dt, state) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Engine pitch & filter modulated by RPM and throttle
    const rpmNorm = Math.max(0, Math.min(1, (state.rpm - 750) / 4000));
    const f1 = 44 + rpmNorm * 86;
    this.engineOsc1.frequency.setTargetAtTime(f1, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(f1 * 2.01, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(140 + rpmNorm * 320, now, 0.06);
    this.engineGain.gain.setTargetAtTime(state.active ? 0.035 + rpmNorm * 0.045 : 0.015, now, 0.08);

    // 2. Turn signal relay tick-tock (~1.38 Hz)
    if (state.signal === 'left' || state.signal === 'right') {
      this._blinkTimer += dt;
      if (this._blinkTimer >= 0.36) {
        this._blinkTimer = 0;
        this._blinkPhase = 1 - this._blinkPhase;
        this._playRelayTick(this._blinkPhase === 1);
      }
    } else {
      this._blinkTimer = 0.34;
      this._blinkPhase = 0;
    }

    // 3. Ultrasonic parking sensor beep cadence
    const frontMin = state.sensors ? state.sensors.frontMin : 99;
    const rearMin = state.sensors ? state.sensors.rearMin : 99;
    // Prioritize active driving direction, otherwise whichever is closer
    let dist = 99;
    let isFront = false;
    if (state.gear === 'R' && rearMin < 2.2) {
      dist = rearMin;
      isFront = false;
    } else if (state.gear === 'D' && frontMin < 2.0) {
      dist = frontMin;
      isFront = true;
    } else if (state.gear !== 'P') {
      if (rearMin < frontMin && rearMin < 1.8) {
        dist = rearMin;
        isFront = false;
      } else if (frontMin < 1.8) {
        dist = frontMin;
        isFront = true;
      }
    }

    if (!state.active || state.gear === 'P' || dist >= 2.0) {
      this._contBeepGain.gain.setTargetAtTime(0, now, 0.03);
      this._beepTimer = 0;
    } else if (dist < 0.32) {
      this._contBeepOsc.frequency.setTargetAtTime(isFront ? 2350 : 1850, now, 0.02);
      this._contBeepGain.gain.setTargetAtTime(0.11, now, 0.02);
    } else {
      this._contBeepGain.gain.setTargetAtTime(0, now, 0.03);
      const t = Math.max(0, Math.min(1, (dist - 0.32) / (2.0 - 0.32)));
      const interval = 0.11 + t * t * 0.48;
      this._beepTimer += dt;
      if (this._beepTimer >= interval) {
        this._beepTimer = 0;
        this._playSensorBeep(isFront ? 2350 : 1850, 0.055);
      }
    }
  }

  _playRelayTick(high) {
    if (this.muted || !this.ready) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 920 : 690, now);
    osc.frequency.exponentialRampToValueAtTime(high ? 260 : 210, now + 0.028);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  _playSensorBeep(freq, dur) {
    if (this.muted || !this.ready) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  playCollision(intensity = 0.5, isCurb = false) {
    if (this.muted || !this.ready) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.08, Math.min(0.45, intensity * 0.42));

    // Low thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isCurb ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isCurb ? 140 : 105, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.24);

    // Subtle crunch noise burst for solid impacts
    if (!isCurb) {
      const len = Math.floor(this.ctx.sampleRate * 0.11);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 620;
      const ng = this.ctx.createGain();
      ng.gain.value = vol * 0.35;
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(this.master);
      noise.start(now);
    }
  }

  playGearShift() {
    if (this.muted || !this.ready) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.045);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playWinChime() {
    if (this.muted || !this.ready) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.095;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    });
  }
}
