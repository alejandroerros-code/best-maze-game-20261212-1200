// Every sound is synthesized with WebAudio — no audio files, nothing to load.
// A soft two-oscillator drone hums under the maze; pickups chime on a small
// pentatonic ladder so a shard run feels musical. M mutes everything.

const LADDER = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.shardStreak = 0;
    this.lastShardAt = 0;
  }

  /** Create/resume the context; browsers require a user gesture first. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.startDrone();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  startDrone() {
    const ctx = this.ctx;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    for (const [freq, type] of [[110, 'sine'], [164.81, 'triangle'], [220, 'sine']]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    filter.connect(this.droneGain);
    this.droneGain.connect(this.master);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  tone(freq, { type = 'sine', time = 0.18, gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + time);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + time);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + time + 0.05);
  }

  noise({ time = 0.25, gain = 0.12, freq = 900, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * time), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.value = gain;
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(t0);
  }

  /** Map a world event (from world.js) to its sound. */
  play(eventType) {
    if (!this.ctx || this.muted) return;
    switch (eventType) {
      case 'shard': {
        const now = this.ctx.currentTime;
        this.shardStreak = now - this.lastShardAt < 1.6 ? Math.min(this.shardStreak + 1, LADDER.length - 1) : 0;
        this.lastShardAt = now;
        this.tone(LADDER[this.shardStreak], { type: 'triangle', time: 0.22, gain: 0.13 });
        this.tone(LADDER[this.shardStreak] * 2, { time: 0.12, gain: 0.04 });
        break;
      }
      case 'key':
        [659.25, 880, 1318.5].forEach((f, i) => this.tone(f, { type: 'triangle', time: 0.3, gain: 0.15, delay: i * 0.09 }));
        break;
      case 'flask':
        this.tone(392, { type: 'sine', time: 0.25, gain: 0.14, slideTo: 587.33 });
        this.noise({ time: 0.18, gain: 0.05, freq: 1400 });
        break;
      case 'heart':
        this.tone(523.25, { time: 0.35, gain: 0.15 });
        this.tone(783.99, { time: 0.4, gain: 0.12, delay: 0.12 });
        break;
      case 'dash':
        this.noise({ time: 0.2, gain: 0.09, freq: 700 });
        break;
      case 'flare':
        this.noise({ time: 0.5, gain: 0.16, freq: 2400 });
        this.tone(1174.7, { type: 'triangle', time: 0.5, gain: 0.1, slideTo: 587.33 });
        break;
      case 'chalk':
        this.noise({ time: 0.08, gain: 0.05, freq: 3200 });
        break;
      case 'click':
        this.tone(880, { time: 0.07, gain: 0.05 });
        break;
      case 'locked':
        this.tone(196, { type: 'square', time: 0.16, gain: 0.07 });
        this.tone(185, { type: 'square', time: 0.22, gain: 0.07, delay: 0.14 });
        break;
      case 'hurt':
        this.tone(220, { type: 'sawtooth', time: 0.3, gain: 0.16, slideTo: 110 });
        this.noise({ time: 0.25, gain: 0.12, freq: 500 });
        break;
      case 'wardenAlert':
        this.tone(1046.5, { type: 'triangle', time: 0.18, gain: 0.06, slideTo: 1568 });
        break;
      case 'warn':
        this.tone(440, { type: 'triangle', time: 0.2, gain: 0.1 });
        this.tone(440, { type: 'triangle', time: 0.2, gain: 0.1, delay: 0.25 });
        break;
      case 'depthDone':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
          this.tone(f, { type: 'triangle', time: 0.55, gain: 0.15, delay: i * 0.11 }));
        break;
      case 'gameOver':
        [392, 349.23, 311.13, 261.63].forEach((f, i) =>
          this.tone(f, { type: 'triangle', time: 0.7, gain: 0.15, delay: i * 0.22 }));
        break;
      default:
        break;
    }
  }
}
