/* ============================================================
   instruments.js — turns hand data into musical events.

   Each mode owns its own playing surface (`zones`) and its own
   note bookkeeping. Every sound that gets made is also announced
   through `onEvent`, which is how the loop station records.
   ============================================================ */

import { buildLadder, chordFromLadder, midiToName } from './music.js';

const STRIKE_LINE = 0.62;   // keys mode: below this line, fingers play

export class Instruments {
  constructor(engine, visuals, state) {
    this.engine = engine;
    this.visuals = visuals;
    this.state = state;
    this.onEvent = () => {};
    this.onNote = () => {};

    this.mode = 'keys';
    this.ladder = [];
    this.zones = null;

    this.active = new Map();    // voiceId -> {midi, key, started, x, y}
    this.lastX = new Map();     // tip key -> previous x (harp crossing)
    this.padCooldown = [0, 0, 0, 0];
    this.arpPool = new Set();
    this.arpStep = 0;
    this.rebuild();
  }

  /* --------------------------------------------------------- layout */

  rebuild() {
    const s = this.state;
    this.ladder = buildLadder(s.root, s.scale, s.octave, s.range);
    this.zones = this._zones();
  }

  setMode(mode) {
    this.releaseAll();
    this.mode = mode;
    this.zones = this._zones();
  }

  _zones() {
    const ladder = this.ladder;
    if (this.mode === 'keys') {
      const n = ladder.length;
      return {
        top: STRIKE_LINE,
        perOctave: Math.max(1, Math.round(n / (this.state.range / 7))),
        keys: ladder.map((midi, i) => ({
          x0: i / n, x1: (i + 1) / n,
          midi, name: midiToName(midi).replace(/[0-9-]/g, '')
        }))
      };
    }
    if (this.mode === 'harp') {
      const n = ladder.length;
      return { strings: ladder.map((midi, i) => ({ x: (i + 0.5) / n, midi })) };
    }
    return {};
  }

  /* ---------------------------------------------------------- update */

  /** Called once per rendered frame with the current hands. */
  update(hands, dt, nowMs) {
    for (let i = 0; i < 4; i++) this.padCooldown[i] = Math.max(0, this.padCooldown[i] - dt);

    switch (this.mode) {
      case 'keys': this._keys(hands, nowMs); break;
      case 'harp': this._harp(hands); break;
      case 'theremin': this._theremin(hands); break;
      case 'drums': this._drums(hands); break;
    }

    // any voice whose owning hand vanished must be released
    const live = new Set();
    for (const h of hands) for (let f = 0; f < 5; f++) live.add(`${h.label}${h.index}-${f}`);
    live.add('__kb');
    for (const id of [...this.active.keys()]) {
      if (id.startsWith('kb-') || id.startsWith('loop-')) continue;
      const owner = id.replace(/^th-/, '');
      if (!live.has(owner) && !hands.some(h => id === `th-${h.label}`)) this._off(id);
    }
  }

  /* ------------------------------------------------------------ keys */

  _keys(hands, nowMs) {
    const z = this.zones;
    const held = new Set();

    for (const hand of hands) {
      if (hand.count === 0) continue;               // fist mutes this hand
      hand.tips.forEach((tip, f) => {
        if (!tip.up) return;
        if (tip.y < z.top) return;
        const idx = Math.min(z.keys.length - 1, Math.max(0, Math.floor(tip.x * z.keys.length)));
        const id = `${hand.label}${hand.index}-${f}`;
        held.add(id);
        const key = z.keys[idx];
        const cur = this.active.get(id);
        if (cur && cur.keyIndex === idx) {
          // still on the same key — just track expression
          cur.x = tip.x; cur.y = tip.y;
          const v = this.engine.voices.get(id);
          if (v) {
            v.setVibrato(hand.pinch ? hand.pinchAmount * 0.55 : 0);
            v.setBrightness((1 - (tip.y - z.top) / (1 - z.top)) * 0.22);
          }
          return;
        }
        if (cur) this._off(id);

        const velocity = 0.55 + Math.min(0.45, Math.abs(tip.vy) * 0.5);
        const wave = this.state.gestureWave ? hand.wave : this.state.wave;
        const notes = this.state.chords ? chordFromLadder(this.ladder, idx, 3) : [key.midi];

        if (this.state.arp) {
          notes.forEach(n => this.arpPool.add(n));
        } else {
          notes.forEach((midi, k) => {
            this.engine.noteOn(k === 0 ? id : `${id}+${k}`, midi, {
              velocity: velocity * (k === 0 ? 1 : 0.6),
              wave,
              pan: (tip.x - 0.5) * 1.2
            });
          });
        }
        this.active.set(id, { keyIndex: idx, midi: key.midi, notes, started: nowMs, x: tip.x, y: tip.y, wave, velocity });

        this.visuals.flash('key' + idx, 1);
        this.visuals.burst(tip.x, tip.y, this.state.palette.accent, 16, velocity);
        this.visuals.ripple(tip.x, tip.y, this.state.palette.accent2, velocity);
        this.onNote(midiToName(key.midi), hand.gesture);
        this.emit({ kind: 'note', midi: key.midi, notes, vel: velocity, wave, x: tip.x, y: tip.y, dur: 0.5, id });
      });
    }

    for (const id of [...this.active.keys()]) {
      if (id.startsWith('kb-') || id.startsWith('loop-') || id.startsWith('th-')) continue;
      if (!held.has(id)) this._off(id);
    }
    if (!held.size) this.arpPool.clear();
  }

  /* ------------------------------------------------------------ harp */

  _harp(hands) {
    const z = this.zones;
    for (const hand of hands) {
      if (hand.count === 0) continue;
      hand.tips.forEach((tip, f) => {
        if (!tip.up) return;
        const key = `${hand.label}${hand.index}-${f}`;
        const prev = this.lastX.get(key);
        this.lastX.set(key, tip.x);
        if (prev == null) return;
        const speed = Math.abs(tip.x - prev);
        if (speed < 0.004) return;

        const lo = Math.min(prev, tip.x), hi = Math.max(prev, tip.x);
        z.strings.forEach((s, i) => {
          if (s.x < lo || s.x > hi) return;
          const vel = Math.min(1, 0.35 + speed * 14);
          this.engine.pluck(s.midi, vel, (s.x - 0.5) * 1.4);
          this.visuals.flash('str' + i, 1);
          this.visuals.burst(s.x, tip.y, this.state.palette.accent2, 10, vel);
          this.onNote(midiToName(s.midi), hand.gesture);
          this.emit({ kind: 'pluck', midi: s.midi, vel, x: s.x, y: tip.y });
        });
      });
    }
  }

  /* -------------------------------------------------------- theremin */

  _theremin(hands) {
    const seen = new Set();
    for (const hand of hands) {
      const id = `th-${hand.label}`;
      seen.add(id);

      if (hand.count === 0) { this._off(id); continue; }

      const lo = this.ladder[0], hi = this.ladder[this.ladder.length - 1];
      let midi = lo + hand.palm.x * (hi - lo);
      if (this.state.quantize || this.state.scale !== 'chromatic') {
        const snapped = this.ladder.reduce((b, n) => Math.abs(n - midi) < Math.abs(b - midi) ? n : b, this.ladder[0]);
        midi = snapped;
      }
      const gain = Math.pow(1 - Math.min(1, Math.max(0, hand.palm.y)), 1.35) * 1.25;
      const wave = this.state.gestureWave ? hand.wave : this.state.wave;

      if (!this.engine.isOn(id)) {
        this.engine.noteOn(id, midi, { velocity: 0.9, wave, pan: (hand.palm.x - 0.5) * 1.2 });
        this.active.set(id, { midi, x: hand.palm.x, y: hand.palm.y });
        this.emit({ kind: 'note', midi, notes: [midi], vel: 0.8, wave, x: hand.palm.x, y: hand.palm.y, dur: 0.6, id });
      }
      this.engine.noteBend(id, midi, gain);
      const v = this.engine.voices.get(id);
      if (v) {
        v.setVibrato(hand.pinch ? hand.pinchAmount : hand.spread * 0.12);
        v.setBrightness((1 - hand.palm.y) * 0.28);
      }
      const cur = this.active.get(id);
      if (cur && cur.midi !== midi) {
        this.visuals.ripple(hand.palm.x, hand.palm.y, this.state.palette.accent, 0.5);
        this.onNote(midiToName(midi), hand.gesture);
        cur.midi = midi;
      }
    }
    for (const id of [...this.active.keys()]) {
      if (id.startsWith('th-') && !seen.has(id)) this._off(id);
    }
  }

  /* ----------------------------------------------------------- drums */

  _drums(hands) {
    for (const hand of hands) {
      // a strike is a fast downward move of the hand's leading fingertip
      const tip = hand.tips[1].up ? hand.tips[1] : hand.tips[2];
      const vy = tip.vy;
      if (vy < 0.9) continue;
      const pad = (tip.y > 0.5 ? 2 : 0) + (tip.x > 0.5 ? 1 : 0);
      if (this.padCooldown[pad] > 0) continue;
      this.padCooldown[pad] = 0.13;

      const vel = Math.min(1.35, 0.45 + vy * 0.4);
      const kinds = ['kick', 'snare', 'hat', 'clap'];
      this.engine.drum(kinds[pad], vel);
      this.visuals.flash('pad' + pad, 1);
      this.visuals.burst(tip.x, tip.y, pad % 2 ? this.state.palette.accent2 : this.state.palette.accent, 22, vel);
      this.visuals.ripple(tip.x, tip.y, this.state.palette.accent, vel);
      this.onNote(kinds[pad].toUpperCase(), hand.gesture);
      this.emit({ kind: 'drum', pad, vel, x: tip.x, y: tip.y });
    }
  }

  /* ------------------------------------------------- arp + keyboard */

  /** Called by the transport on every eighth note. */
  arpTick() {
    if (!this.state.arp || !this.arpPool.size) return;
    const pool = [...this.arpPool].sort((a, b) => a - b);
    const midi = pool[this.arpStep % pool.length];
    this.arpStep++;
    this.engine.pluck(midi, 0.75, 0);
    const x = (this.arpStep % 12) / 12;
    this.visuals.ripple(x, 0.4, this.state.palette.accent2, 0.4);
    this.emit({ kind: 'pluck', midi, vel: 0.75, x, y: 0.4 });
  }

  /** Computer-keyboard note, `on=false` releases it. */
  keyboardNote(ladderIndex, on) {
    const idx = Math.min(this.ladder.length - 1, ladderIndex);
    const id = 'kb-' + idx;
    if (!on) { this._off(id); return; }
    if (this.active.has(id)) return;
    const midi = this.ladder[idx];
    const notes = this.state.chords ? chordFromLadder(this.ladder, idx, 3) : [midi];
    const wave = this.state.wave;
    const x = (idx + 0.5) / this.ladder.length;
    notes.forEach((n, k) => {
      this.engine.noteOn(k === 0 ? id : `${id}+${k}`, n, { velocity: 0.8, wave, pan: (x - 0.5) });
    });
    this.active.set(id, { keyIndex: idx, midi, notes, x, y: 0.7, wave, velocity: 0.8 });
    this.visuals.flash('key' + idx, 1);
    this.visuals.burst(x, 0.72, this.state.palette.accent, 14, 0.8);
    this.onNote(midiToName(midi), 'Keyboard');
    this.emit({ kind: 'note', midi, notes, vel: 0.8, wave, x, y: 0.72, dur: 0.5, id });
  }

  /* ------------------------------------------------------- playback */

  /** Replay a recorded event (used by the loop station). */
  playEvent(evt, ghost = true) {
    const pal = this.state.palette;
    if (evt.kind === 'drum') {
      this.engine.drum(['kick', 'snare', 'hat', 'clap'][evt.pad], evt.vel * 0.9);
      this.visuals.flash('pad' + evt.pad, 0.7);
    } else if (evt.kind === 'pluck') {
      this.engine.pluck(evt.midi, evt.vel * 0.9, (evt.x - 0.5) * 1.4);
    } else {
      const id = 'loop-' + (loopVoiceId++);
      const notes = evt.notes || [evt.midi];
      notes.forEach((n, k) => {
        this.engine.noteOn(k === 0 ? id : `${id}+${k}`, n, {
          velocity: evt.vel * 0.85, wave: evt.wave, pan: (evt.x - 0.5)
        });
      });
      setTimeout(() => {
        notes.forEach((n, k) => this.engine.noteOff(k === 0 ? id : `${id}+${k}`));
      }, Math.max(120, evt.dur * 1000));
    }
    if (ghost) this.visuals.ripple(evt.x, evt.y, pal.accent2, 0.6, true);
  }

  /* -------------------------------------------------------- helpers */

  emit(evt) { this.onEvent(evt); }

  _off(id) {
    const rec = this.active.get(id);
    if (rec && rec.notes) rec.notes.forEach((n, k) => this.engine.noteOff(k === 0 ? id : `${id}+${k}`));
    else this.engine.noteOff(id);
    this.active.delete(id);
  }

  releaseAll() {
    for (const id of [...this.active.keys()]) this._off(id);
    this.engine.allOff();
    this.active.clear();
    this.arpPool.clear();
    this.lastX.clear();
  }
}

let loopVoiceId = 0;
