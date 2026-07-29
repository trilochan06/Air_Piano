/* ============================================================
   loop.js — transport, loop station and the audio clip recorder.

   The transport is a free-running bar clock. Recording stamps
   every incoming event with its position inside the loop; playback
   replays them each time round, optionally quantised to 1/8 notes.
   ============================================================ */

export class Transport {
  constructor(engine, instruments) {
    this.engine = engine;
    this.instruments = instruments;

    this.bpm = 96;
    this.bars = 4;
    this.beatsPerBar = 4;

    this.startMs = performance.now();
    this.pos = 0;              // ms into the loop
    this.lastPos = 0;
    this.lastEighth = -1;

    this.metronome = false;
    this.quantize = false;

    this.recording = false;
    this.playing = false;
    this.events = [];
    this.ghosts = [];

    this.onCycle = () => {};
    this.onChange = () => {};
  }

  get beatMs() { return 60000 / this.bpm; }
  get loopMs() { return this.beatMs * this.beatsPerBar * this.bars; }

  setBpm(bpm) {
    // keep the phase so tempo changes don't jump the playhead
    const frac = this.pos / this.loopMs;
    this.bpm = bpm;
    this.pos = frac * this.loopMs;
    this.startMs = performance.now() - this.pos;
    this.engine.setDelayTime(this.beatMs / 1000 * 0.75);
    this.onChange();
  }

  /* -------------------------------------------------------- capture */

  toggleRecord() {
    this.recording = !this.recording;
    if (this.recording) {
      this.startMs = performance.now();
      this.pos = this.lastPos = 0;
      this.playing = true;
    }
    this.onChange();
    return this.recording;
  }

  togglePlay() {
    this.playing = !this.playing;
    if (!this.playing) this.recording = false;
    this.onChange();
    return this.playing;
  }

  clear() {
    this.events = [];
    this.ghosts = [];
    this.recording = false;
    this.onChange();
  }

  /** Called by Instruments for every sound the player makes. */
  capture(evt) {
    if (!this.recording) return;
    let t = this.pos;
    if (this.quantize) {
      const grid = this.beatMs / 2;                 // eighth notes
      t = Math.round(t / grid) * grid % this.loopMs;
    }
    this.events.push({ ...evt, t });
    if (this.events.length > 400) this.events.shift();
    this.onChange();
  }

  /* ---------------------------------------------------------- clock */

  update(nowMs, dt) {
    const loop = this.loopMs;
    this.lastPos = this.pos;
    this.pos = (nowMs - this.startMs) % loop;
    const wrapped = this.pos < this.lastPos;

    // eighth-note grid: metronome + arpeggiator
    const eighth = Math.floor(this.pos / (this.beatMs / 2));
    if (eighth !== this.lastEighth) {
      this.lastEighth = eighth;
      if (eighth % 2 === 0 && this.metronome) {
        this.engine.click(eighth % (this.beatsPerBar * 2) === 0);
      }
      this.instruments.arpTick();
    }

    if (this.playing && this.events.length) {
      const fire = (from, to) => {
        for (const e of this.events) {
          if (e.t > from && e.t <= to) {
            this.instruments.playEvent(e);
            this.ghosts.push({ x: e.x, y: e.y, age: 0 });
          }
        }
      };
      if (wrapped) { fire(this.lastPos, loop); fire(-1, this.pos); this.onCycle(); }
      else fire(this.lastPos, this.pos);
    } else if (wrapped) {
      this.onCycle();
    }

    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].age += dt;
      if (this.ghosts[i].age > 1) this.ghosts.splice(i, 1);
    }
    if (this.ghosts.length > 60) this.ghosts.splice(0, this.ghosts.length - 60);
  }

  /** 0–1 playhead position, for UI. */
  get phase() { return this.pos / this.loopMs; }
}

/* ============================================================
   ClipRecorder — captures the master output to a downloadable file.
   ============================================================ */

export class ClipRecorder {
  constructor(engine) {
    this.engine = engine;
    this.recorder = null;
    this.chunks = [];
    this.recording = false;
    this.startedAt = 0;
  }

  static get supported() {
    return typeof MediaRecorder !== 'undefined';
  }

  start() {
    if (!ClipRecorder.supported) throw new Error('This browser cannot record audio clips.');
    if (this.recording) return;
    const mimes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    const mime = mimes.find(m => MediaRecorder.isTypeSupported(m)) || '';
    this.chunks = [];
    this.recorder = new MediaRecorder(this.engine.streamDest.stream, mime ? { mimeType: mime } : undefined);
    this.recorder.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data); };
    this.recorder.start();
    this.recording = true;
    this.startedAt = performance.now();
  }

  /** Resolves with a Blob. */
  stop() {
    return new Promise(resolve => {
      if (!this.recorder || !this.recording) return resolve(null);
      this.recorder.onstop = () => {
        this.recording = false;
        resolve(new Blob(this.chunks, { type: this.recorder.mimeType || 'audio/webm' }));
      };
      this.recorder.stop();
    });
  }

  get elapsed() {
    return this.recording ? (performance.now() - this.startedAt) / 1000 : 0;
  }
}

/** Trigger a browser download for a blob or data URL. */
export function download(data, filename) {
  const url = data instanceof Blob ? URL.createObjectURL(data) : data;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (data instanceof Blob) setTimeout(() => URL.revokeObjectURL(url), 4000);
}
