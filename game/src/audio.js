// Emberline GP — audio.js
// One job: every sound, synthesised live with WebAudio. No audio
// files ship with the game: engine, skid, beeps and the finish
// jingle are all oscillators and filtered noise built in code.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.skidSrc = null;
  }

  // Must be called from a user gesture (click / keypress) before any
  // sound can start; the game calls it on the first input.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.buildEngine();
    this.buildSkid();
  }

  buildEngine() {
    const ctx = this.ctx;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 35;
    const g2 = ctx.createGain();
    g2.gain.value = 0.4;
    this.engineOsc.connect(filter);
    this.engineOsc2.connect(g2);
    g2.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  buildSkid() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 1;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.skidSrc = ctx.createBufferSource();
    this.skidSrc.buffer = buf;
    this.skidSrc.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.8;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSrc.connect(filter);
    filter.connect(this.skidGain);
    this.skidGain.connect(ctx.destination);
    this.skidSrc.start();
  }

  // Called every frame while racing: engine pitch follows speed,
  // skid noise follows drifting.
  update(speed, topSpeed, throttle, drifting, racing) {
    if (!this.ctx || this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.skidGain) this.skidGain.gain.value = 0;
      return;
    }
    const ratio = Math.max(0, Math.abs(speed) / topSpeed);
    const freq = 55 + ratio * 165 + throttle * 18;
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 0.5, this.ctx.currentTime, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + ratio * 0.05 : 0, this.ctx.currentTime, 0.1);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.09 : 0, this.ctx.currentTime, 0.05);
  }

  beep(freq, when, dur = 0.14) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  countdownBeeps() {
    this.beep(440, 0);
    this.beep(440, 0.8);
    this.beep(440, 1.6);
    this.beep(880, 2.4, 0.4);
  }

  finishJingle() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, i * 0.13, 0.22));
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
