// Procedural Web Audio synthesizer: no audio files, zero loading time.
// Every gunshot is built from four layers: a sharp transient crack, a filtered
// noise body, a low "thump" sweep and a short room reverb tail.

// crack/body: filter cutoff (Hz); body/thump/tail: decay (s); gain: layer level
const GUN_SOUNDS = {
  ak47:    { crack: 4200, body: 1700, bodyDur: 0.24, thump: [150, 42], thumpDur: 0.2,  gain: 1.0,  tail: 0.32 },
  vandal:  { crack: 4800, body: 1900, bodyDur: 0.22, thump: [160, 46], thumpDur: 0.18, gain: 0.95, tail: 0.3 },
  m4a1:    { crack: 2600, body: 1100, bodyDur: 0.12, thump: [120, 50], thumpDur: 0.1,  gain: 0.55, tail: 0.1, suppressed: true },
  phantom: { crack: 3000, body: 1300, bodyDur: 0.11, thump: [130, 55], thumpDur: 0.09, gain: 0.55, tail: 0.1, suppressed: true },
  mp9:     { crack: 5200, body: 2600, bodyDur: 0.1,  thump: [210, 70], thumpDur: 0.08, gain: 0.7,  tail: 0.2 },
  glock:   { crack: 4600, body: 2200, bodyDur: 0.12, thump: [185, 60], thumpDur: 0.1,  gain: 0.7,  tail: 0.22 },
  usps:    { crack: 2400, body: 1000, bodyDur: 0.09, thump: [140, 55], thumpDur: 0.08, gain: 0.45, tail: 0.08, suppressed: true },
  deagle:  { crack: 3800, body: 1400, bodyDur: 0.32, thump: [115, 34], thumpDur: 0.3,  gain: 1.15, tail: 0.5 },
  awp:     { crack: 3200, body: 1200, bodyDur: 0.5,  thump: [95, 26],  thumpDur: 0.5,  gain: 1.3,  tail: 0.9, bolt: true }
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
    this.masterVolume = 0.7;
    this.sfxVolume = 0.8;
    this.hitSoundType = 'bell'; // bell, ding, metallic, pop
  }

  init() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.uiGain = ctx.createGain();

    // Gentle limiter so stacked full-auto shots never clip
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.ratio.value = 6;

    this.sfxGain.connect(this.masterGain);
    this.uiGain.connect(this.masterGain);
    this.masterGain.connect(this.limiter);
    this.limiter.connect(ctx.destination);

    // Shared 1s white-noise buffer (read from random offsets, never re-allocated)
    const len = ctx.sampleRate;
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Small-room reverb from a generated stereo impulse response
    this.reverb = ctx.createConvolver();
    const irLen = Math.floor(ctx.sampleRate * 1.1);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
    }
    this.reverb.buffer = ir;
    this.reverb.connect(this.sfxGain);

    this.distortion = this.makeDistortionCurve(12);
    this.updateVolumes();
  }

  ensureContext() {
    if (!this.ctx) this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  updateVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.masterVolume, t);
    this.sfxGain.gain.setValueAtTime(this.sfxVolume, t);
    this.uiGain.gain.setValueAtTime(0.5, t);
  }

  toggleMute() {
    return this.setMuted(!this.isMuted);
  }

  setMuted(muted) {
    this.ensureContext();
    this.isMuted = !!muted;
    this.updateVolumes();
    return this.isMuted;
  }

  // ---------- building blocks ----------

  // Filtered noise burst with exponential decay
  noise(t, dur, { type = 'lowpass', freq = 1000, freqEnd = null, q = 0.7, gain = 1, dest = this.sfxGain } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    if (freqEnd) filter.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  // Oscillator sweep f0 -> f1 with exponential decay
  tone(t, dur, { type = 'sine', f0 = 440, f1 = null, gain = 0.3, dest = this.sfxGain, drive = false } = {}) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    if (drive) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.distortion;
      g.connect(shaper);
      shaper.connect(dest);
    } else {
      g.connect(dest);
    }
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // ---------- weapons ----------

  playGunshot(gunType = 'ak47') {
    this.ensureContext();
    const p = GUN_SOUNDS[gunType] || GUN_SOUNDS.ak47;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const v = 1 + (Math.random() - 0.5) * 0.08; // per-shot pitch variance

    // Per-shot bus: dry to sfx, wet to reverb
    const bus = ctx.createGain();
    bus.gain.value = p.gain;
    bus.connect(this.sfxGain);
    const send = ctx.createGain();
    send.gain.value = p.tail;
    bus.connect(send);
    send.connect(this.reverb);

    // 1. Transient crack (supersonic snap / suppressor pop)
    this.noise(t, p.suppressed ? 0.025 : 0.04, { type: 'highpass', freq: p.crack * v, gain: p.suppressed ? 0.5 : 1.1, dest: bus });
    // 2. Body (muzzle blast)
    this.noise(t, p.bodyDur, { type: p.suppressed ? 'bandpass' : 'lowpass', freq: p.body * v, freqEnd: 150, q: p.suppressed ? 1.4 : 0.7, gain: 0.9, dest: bus });
    // 3. Low thump (chest punch)
    this.tone(t, p.thumpDur, { f0: p.thump[0] * v, f1: p.thump[1], gain: p.suppressed ? 0.45 : 0.85, dest: bus, drive: !p.suppressed });
    // 4. Mechanical action click
    this.tone(t + 0.012, 0.03, { type: 'square', f0: 2400 * v, f1: 1200, gain: 0.06, dest: bus });

    if (p.bolt) this.playBolt(t + 0.55);
  }

  playBolt(t = this.ctx.currentTime) {
    this.tone(t, 0.06, { type: 'square', f0: 1700, f1: 900, gain: 0.09 });
    this.noise(t, 0.08, { type: 'bandpass', freq: 3000, q: 2, gain: 0.25 });
    this.tone(t + 0.18, 0.05, { type: 'square', f0: 1300, f1: 1900, gain: 0.08 });
    this.noise(t + 0.18, 0.07, { type: 'bandpass', freq: 3500, q: 2, gain: 0.22 });
  }

  // Magazine out -> magazine in -> charging handle, scaled to the reload time
  playReload(duration = 2) {
    this.ensureContext();
    const t = this.ctx.currentTime;
    const click = (at, freq, gain) => {
      this.noise(at, 0.06, { type: 'bandpass', freq, q: 3, gain });
      this.tone(at, 0.04, { type: 'square', f0: freq * 0.6, f1: freq * 0.4, gain: gain * 0.15 });
    };
    click(t + duration * 0.12, 1800, 0.35); // mag release
    this.noise(t + duration * 0.2, 0.12, { freq: 600, gain: 0.25 }); // mag slide out
    click(t + duration * 0.62, 1400, 0.45); // mag seated
    click(t + duration * 0.82, 2600, 0.35); // charging handle back
    click(t + duration * 0.9, 2200, 0.4);   // ... and forward
  }

  playDryFire() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.03, { type: 'square', f0: 2200, f1: 1500, gain: 0.08 });
  }

  // ---------- feedback ----------

  playHitSound(isCrit = false) {
    this.ensureContext();
    const t = this.ctx.currentTime;

    if (this.hitSoundType === 'bell' || isCrit) {
      const freq = isCrit ? 1480 : 1046.5;
      this.tone(t, 0.22, { f0: freq, f1: freq * 0.9, gain: 0.45 });
      this.tone(t, 0.15, { type: 'triangle', f0: freq * 2, gain: 0.2 });
    } else if (this.hitSoundType === 'ding') {
      this.tone(t, 0.15, { f0: 880, f1: 1760, gain: 0.4 });
    } else if (this.hitSoundType === 'metallic') {
      this.noise(t, 0.12, { type: 'bandpass', freq: 2400, q: 12, gain: 0.9 });
      this.tone(t, 0.12, { type: 'triangle', f0: 2400, f1: 1800, gain: 0.15 });
    } else {
      this.tone(t, 0.09, { f0: 600, f1: 200, gain: 0.5 });
    }
  }

  playMissSound() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.12, { f0: 1400, f1: 300, gain: 0.08 });
  }

  playTrackingTick(isCrit = false) {
    this.ensureContext();
    const f = isCrit ? 1760 : 1320;
    this.tone(this.ctx.currentTime, 0.05, { type: isCrit ? 'triangle' : 'sine', f0: f, f1: f * 1.1, gain: isCrit ? 0.12 : 0.06 });
  }

  playCountdown() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.18, { f0: 523.25, gain: 0.3, dest: this.uiGain });
  }

  playCountdownStart() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.4, { f0: 1046.5, gain: 0.45, dest: this.uiGain });
  }

  playGameOver() {
    this.ensureContext();
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(t + i * 0.12, 0.3, { type: 'triangle', f0: f, gain: 0.3, dest: this.uiGain });
    });
  }

  playUIClick() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.05, { f0: 1200, gain: 0.12, dest: this.uiGain });
  }

  makeDistortionCurve(k) {
    const n = 2048;
    const curve = new Float32Array(n);
    const deg = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }
}

export const soundManager = new SoundEngine();
