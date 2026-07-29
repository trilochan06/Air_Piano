/* ============================================================
   music.js — scales, keys, chords and the keyboard fallback map.
   Pure data + pure functions, no side effects.
   ============================================================ */

export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export const SCALES = {
  major:      { label: 'Major',            steps: [0, 2, 4, 5, 7, 9, 11] },
  minor:      { label: 'Natural minor',    steps: [0, 2, 3, 5, 7, 8, 10] },
  harmonic:   { label: 'Harmonic minor',   steps: [0, 2, 3, 5, 7, 8, 11] },
  pentatonic: { label: 'Major pentatonic', steps: [0, 2, 4, 7, 9] },
  minorPent:  { label: 'Minor pentatonic', steps: [0, 3, 5, 7, 10] },
  blues:      { label: 'Blues',            steps: [0, 3, 5, 6, 7, 10] },
  dorian:     { label: 'Dorian',           steps: [0, 2, 3, 5, 7, 9, 10] },
  lydian:     { label: 'Lydian',           steps: [0, 2, 4, 6, 7, 9, 11] },
  mixolydian: { label: 'Mixolydian',       steps: [0, 2, 4, 5, 7, 9, 10] },
  hirajoshi:  { label: 'Hirajoshi',        steps: [0, 2, 3, 7, 8] },
  wholetone:  { label: 'Whole tone',       steps: [0, 2, 4, 6, 8, 10] },
  chromatic:  { label: 'Chromatic',        steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
};

/** Equal-tempered frequency of a MIDI note number. */
export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** "C♯4" for a MIDI note number. */
export function midiToName(midi) {
  const m = Math.round(midi);
  return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}

/**
 * Ascending ladder of MIDI notes for a scale.
 * @param {number} root  0–11 pitch class
 * @param {string} scaleId  key of SCALES
 * @param {number} octave  starting octave (4 = middle)
 * @param {number} count  how many notes to generate
 */
export function buildLadder(root, scaleId, octave, count) {
  const steps = (SCALES[scaleId] || SCALES.major).steps;
  const base = 12 * (octave + 1) + root;
  const out = [];
  for (let i = 0; i < count; i++) {
    const oct = Math.floor(i / steps.length);
    out.push(base + steps[i % steps.length] + 12 * oct);
  }
  return out;
}

/** Diatonic triad (or 7th) built on a ladder degree, staying inside the scale. */
export function chordFromLadder(ladder, degree, size = 3) {
  const notes = [];
  for (let i = 0; i < size; i++) {
    const idx = degree + i * 2;
    notes.push(idx < ladder.length
      ? ladder[idx]
      : ladder[idx % ladder.length] + 12 * Math.floor(idx / ladder.length));
  }
  return notes;
}

/** Snap an arbitrary (possibly fractional) MIDI value onto the nearest ladder note. */
export function snapToLadder(ladder, midi) {
  let best = ladder[0];
  let bestD = Infinity;
  for (const n of ladder) {
    const d = Math.abs(n - midi);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/**
 * Computer-keyboard fallback: three rows spanning three octaves of the ladder.
 * Value is the ladder index offset.
 */
export const KEY_ROWS = [
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'],
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI']
];

export const KEY_MAP = (() => {
  const map = new Map();
  KEY_ROWS.forEach((row, r) => row.forEach((code, i) => map.set(code, r * 8 + i)));
  return map;
})();

/** Names of the four drum voices, in pad order (top-left, top-right, bottom-left, bottom-right). */
export const DRUM_PADS = ['kick', 'snare', 'hat', 'clap'];
