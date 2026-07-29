/* ============================================================
   audio.js — the Web Audio synthesiser.

   Signal flow
     voice ──┬─────────────────────────► bus ─► comp ─► master ─► out
             ├─► reverbSend ─► convolver ─┘                 └─► analyser
             └─► delaySend  ─► delay ⟲ fb ─┘                └─► streamDest
   ============================================================ */

import { midiToFreq } from './music.js';

const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.voices = new Map();      // id -> Voice
    this.muted = false;

    this.params = {
      wave: 'sawtooth',
      attack: 0.006,
      release: 0.34,
      cutoff: 0.62,      // 0–1, mapped exponentially
      resonance: 0.22,   // 0–1
      reverb: 0.34,
      delay: 0.22,
      volume: 0.8,
      glide: 0.045
    };

    this.analyser = null;
    this.waveData = null;
    this.freqData = null;
    this._level = 0;
  }

  /* ---------------------------------------------------------- setup */

  async start() {
    if (this.ready) { await this.resume(); return; }

    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error('Web Audio is not supported in this browser.');
    const ctx = this.ctx = new Ctx({ latencyHint: 'interactive' });

    this.master = ctx.createGain();
    this.master.gain.value = this.params.volume;

    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 22;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.22;

    this.bus = ctx.createGain();

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;
    this.waveData = new Float32Array(this.analyser.fftSize);
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    // reverb
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = this.params.reverb;
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this._impulse(2.6, 2.4);

    // ping-pong-ish echo
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = this.params.delay;
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.28;
    this.feedback = ctx.createGain();
    this.feedback.gain.value = 0.34;
    this.delayTone = ctx.createBiquadFilter();
    this.delayTone.type = 'lowpass';
    this.delayTone.frequency.value = 2600;

    // wiring
    this.bus.connect(this.comp);
    this.comp.connect(this.master);
    this.master.connect(ctx.destination);
    this.master.connect(this.analyser);

    this.reverbSend.connect(this.convolver);
    this.convolver.connect(this.bus);

    this.delaySend.connect(this.delay);
    this.delay.connect(this.delayTone);
    this.delayTone.connect(this.feedback);
    this.feedback.connect(this.delay);
    this.delayTone.connect(this.bus);

    // for the clip recorder
    this.streamDest = ctx.createMediaStreamDestination();
    this.master.connect(this.streamDest);

    this.noise = this._noiseBuffer(2);
    this.ready = true;
    await this.resume();
  }

  async resume() {
    if (this.ctx && this.ctx.state !== 'running') {
      try { await this.ctx.resume(); } catch { /* user gesture still pending */ }
    }
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  _noiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** Cheap synthetic room: exponentially decaying stereo noise. */
  _impulse(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - t * 0.25);
      }
    }
    return buf;
  }

  /* ------------------------------------------------------ parameters */

  set(key, value) {
    this.params[key] = value;
    if (!this.ready) return;
    const t = this.now;
    if (key === 'volume') this.master.gain.setTargetAtTime(this.muted ? 0 : value, t, 0.03);
    if (key === 'reverb') this.reverbSend.gain.setTargetAtTime(value, t, 0.05);
    if (key === 'delay') {
      this.delaySend.gain.setTargetAtTime(value, t, 0.05);
      this.feedback.gain.setTargetAtTime(0.2 + value * 0.35, t, 0.05);
    }
    if (key === 'cutoff' || key === 'resonance') {
      for (const v of this.voices.values()) v.retune(this.params);
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ready) {
      this.master.gain.setTargetAtTime(muted ? 0 : this.params.volume, this.now, 0.04);
    }
  }

  setDelayTime(seconds) {
    if (this.ready) this.delay.delayTime.setTargetAtTime(clamp(seconds, 0.02, 1.4), this.now, 0.08);
  }

  /** Map 0–1 brightness to a musical filter frequency. */
  cutoffHz(extra = 0) {
    return clamp(120 * Math.pow(2, (this.params.cutoff + extra) * 7.4), 90, 17000);
  }

  /* ----------------------------------------------------------- notes */

  /**
   * Start (or retune) a sustained voice.
   * @param {string} id  caller-owned identity, e.g. "hand0-finger1"
   * @param {number} midi
   * @param {object} opts {velocity, wave, pan, detune}
   */
  noteOn(id, midi, opts = {}) {
    if (!this.ready) return;
    const existing = this.voices.get(id);
    if (existing) { existing.glideTo(midiToFreq(midi), this.params.glide); existing.midi = midi; return existing; }
    const v = new Voice(this, midi, opts);
    this.voices.set(id, v);
    return v;
  }

  noteOff(id) {
    const v = this.voices.get(id);
    if (!v) return;
    v.release();
    this.voices.delete(id);
  }

  /** Continuous control on a live voice (theremin). */
  noteBend(id, midi, gain) {
    const v = this.voices.get(id);
    if (!v) return;
    v.midi = midi;
    v.glideTo(midiToFreq(midi), this.params.glide);
    if (gain != null) v.setGain(gain);
  }

  isOn(id) { return this.voices.has(id); }

  allOff() {
    for (const id of [...this.voices.keys()]) this.noteOff(id);
  }

  /** One-shot plucked string (harp mode). */
  pluck(midi, velocity = 0.8, pan = 0) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = this.now;
    const freq = midiToFreq(midi);
    const dur = 1.5 + Math.random() * 0.5;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2.005;

    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.setValueAtTime(this.cutoffHz(0.18), t);
    body.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.6), t + dur * 0.7);
    body.Q.value = 1 + this.params.resonance * 6;

    const g = ctx.createGain();
    const peak = 0.34 * velocity;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // attack transient
    const noise = ctx.createBufferSource();
    noise.buffer = this.noise;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = freq * 2;
    nf.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16 * velocity, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

    const panner = this._pan(pan);
    osc.connect(body); osc2.connect(body); body.connect(g);
    noise.connect(nf); nf.connect(ng); ng.connect(g);
    g.connect(panner);
    this._sends(panner);

    osc.start(t); osc2.start(t); noise.start(t);
    osc.stop(t + dur + 0.1); osc2.stop(t + dur + 0.1); noise.stop(t + 0.2);
  }

  /* ---------------------------------------------------------- drums */

  drum(kind, velocity = 1) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = this.now;
    const v = clamp(velocity, 0.15, 1.4);

    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.9 * v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      const out = this._pan(-0.05);
      osc.connect(g); g.connect(out); this._sends(out, 0.25);
      osc.start(t); osc.stop(t + 0.45);

    } else if (kind === 'snare') {
      const n = ctx.createBufferSource(); n.buffer = this.noise;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.7;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.5 * v, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = 184;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.32 * v, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      const out = this._pan(0.06);
      n.connect(bp); bp.connect(ng); ng.connect(out);
      osc.connect(og); og.connect(out);
      this._sends(out, 0.75);
      n.start(t); n.stop(t + 0.25); osc.start(t); osc.stop(t + 0.15);

    } else if (kind === 'hat') {
      const n = ctx.createBufferSource(); n.buffer = this.noise;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7600;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28 * v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      const out = this._pan(0.3);
      n.connect(hp); hp.connect(g); g.connect(out);
      this._sends(out, 0.5);
      n.start(t); n.stop(t + 0.12);

    } else { // clap
      const out = this._pan(-0.28);
      for (let i = 0; i < 3; i++) {
        const st = t + i * 0.014;
        const n = ctx.createBufferSource(); n.buffer = this.noise;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = 1.1;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.34 * v, st);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.14);
        n.connect(bp); bp.connect(g); g.connect(out);
        n.start(st); n.stop(st + 0.18);
      }
      this._sends(out, 0.9);
    }
  }

  /** Metronome tick. */
  click(accent = false) {
    if (!this.ready) return;
    const t = this.now;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = accent ? 1760 : 1180;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(accent ? 0.13 : 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(g); g.connect(this.bus);
    osc.start(t); osc.stop(t + 0.06);
  }

  /* --------------------------------------------------------- helpers */

  _pan(value) {
    const node = this.ctx.createStereoPanner
      ? this.ctx.createStereoPanner()
      : this.ctx.createGain();
    if (node.pan) node.pan.value = clamp(value, -1, 1);
    node.connect(this.bus);
    return node;
  }

  /** Route a node into the FX sends (it is already connected to the dry bus). */
  _sends(node, scale = 1) {
    const r = this.ctx.createGain(); r.gain.value = scale;
    node.connect(r); r.connect(this.reverbSend);
    const d = this.ctx.createGain(); d.gain.value = scale;
    node.connect(d); d.connect(this.delaySend);
  }

  /* -------------------------------------------------------- analysis */

  /** Peak-ish RMS of the master output, smoothed. 0–1. */
  level() {
    if (!this.ready) return 0;
    this.analyser.getFloatTimeDomainData(this.waveData);
    let sum = 0;
    for (let i = 0; i < this.waveData.length; i += 4) sum += this.waveData[i] * this.waveData[i];
    const rms = Math.sqrt(sum / (this.waveData.length / 4));
    this._level += (rms - this._level) * 0.22;
    return clamp(this._level * 3.4, 0, 1);
  }

  spectrum() {
    if (!this.ready) return null;
    this.analyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  waveform() {
    return this.ready ? this.waveData : null;
  }
}

/* ============================================================
   Voice — two detuned oscillators through an envelope + filter.
   ============================================================ */

class Voice {
  constructor(engine, midi, opts = {}) {
    const { ctx, params } = engine;
    this.engine = engine;
    this.midi = midi;
    this.velocity = clamp(opts.velocity ?? 0.85, 0.05, 1);
    const wave = opts.wave || params.wave;
    const supersaw = wave === 'super';
    const type = supersaw ? 'sawtooth' : (WAVES.includes(wave) ? wave : 'sawtooth');
    const detune = supersaw ? 24 : (opts.detune ?? 7);
    const t = ctx.currentTime;
    const freq = midiToFreq(midi);

    this.oscs = [];
    const spread = supersaw ? [-1, -0.4, 0.4, 1] : [-1, 1];
    for (const s of spread) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = s * detune;
      this.oscs.push(o);
    }

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = engine.cutoffHz();
    this.filter.Q.value = params.resonance * 16;

    this.gain = ctx.createGain();
    const peak = (0.3 / Math.sqrt(this.oscs.length)) * this.velocity;
    this.peak = peak;
    this.gain.gain.setValueAtTime(0.0001, t);
    this.gain.gain.linearRampToValueAtTime(peak, t + Math.max(0.002, params.attack));
    this.gain.gain.setTargetAtTime(peak * 0.78, t + params.attack, 0.6); // gentle decay to sustain

    // filter sweep gives every note a little life
    this.filter.frequency.setValueAtTime(engine.cutoffHz(0.3), t);
    this.filter.frequency.setTargetAtTime(engine.cutoffHz(), t + 0.01, 0.35);

    // vibrato source, driven by pinch
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 5.4;
    this.lfoGain = ctx.createGain();
    this.lfoGain.gain.value = 0;
    this.lfo.connect(this.lfoGain);

    this.out = engine._pan(opts.pan ?? 0);

    for (const o of this.oscs) {
      this.lfoGain.connect(o.detune);
      o.connect(this.filter);
      o.start(t);
    }
    this.lfo.start(t);
    this.filter.connect(this.gain);
    this.gain.connect(this.out);
    engine._sends(this.out);
  }

  glideTo(freq, glide = 0.05) {
    const t = this.engine.now;
    for (const o of this.oscs) o.frequency.setTargetAtTime(freq, t, Math.max(0.005, glide));
  }

  /** 0–1 expressive gain, used by theremin mode. */
  setGain(v) {
    this.gain.gain.setTargetAtTime(this.peak * clamp(v, 0, 1.4), this.engine.now, 0.04);
  }

  /** 0–1 vibrato depth. */
  setVibrato(depth) {
    this.lfoGain.gain.setTargetAtTime(depth * 42, this.engine.now, 0.08);
  }

  setBrightness(extra) {
    this.filter.frequency.setTargetAtTime(this.engine.cutoffHz(extra), this.engine.now, 0.06);
  }

  retune(params) {
    const t = this.engine.now;
    this.filter.frequency.setTargetAtTime(this.engine.cutoffHz(), t, 0.05);
    this.filter.Q.setTargetAtTime(params.resonance * 16, t, 0.05);
  }

  release() {
    const t = this.engine.now;
    const rel = Math.max(0.03, this.engine.params.release);
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setValueAtTime(Math.max(0.0001, this.gain.gain.value), t);
    this.gain.gain.setTargetAtTime(0.0001, t, rel / 3.2);
    const stopAt = t + rel + 0.35;
    for (const o of this.oscs) { try { o.stop(stopAt); } catch { /* already stopped */ } }
    try { this.lfo.stop(stopAt); } catch { /* ignore */ }
    setTimeout(() => { try { this.out.disconnect(); } catch { /* ignore */ } }, (rel + 0.6) * 1000);
  }
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
