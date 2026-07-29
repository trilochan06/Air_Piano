# 🎹 Air Piano

**Play music in mid‑air.** Your webcam watches your hands, your hands play the synth.
No install, no build step, no server — one static page and the browser does the rest.

The camera feed never leaves your device. There is no backend to send it to.

```bash
git clone https://github.com/trilochan06/air_piano.git
cd air_piano
npm start          # → http://localhost:5173
```

Any static file server works (`python3 -m http.server`, Vercel, Netlify, GitHub Pages).
Cameras require `https://` or `localhost` — that's a browser rule, not ours.

---

## Four instruments

| | Mode | How you play it |
|---|---|---|
| 🎹 | **Keys** | The bottom strip is a keyboard. Drop a fingertip onto a key to sound it, lift to release. Ten fingers, two hands, fully independent. |
| 🎻 | **Harp** | Vertical strings fill the screen. Sweep a hand across them to pluck — faster sweeps ring louder, and the strings visibly wobble. |
| 🌊 | **Theremin** | No keys at all. Left‑to‑right is pitch, up‑and‑down is volume, pinch adds vibrato. Each hand is its own voice. |
| 🥁 | **Drums** | Four pads. Punch downward into one to hit it; the strike velocity comes from how fast your hand actually moves. |

## Gestures

Your finger count reshapes the waveform *while a note is sounding*, so timbre becomes
something you perform rather than something you set.

| Gesture | Fingers | Sound |
|---|---|---|
| ☝️ Point | 1 | Sine — soft and round |
| ✌️ Peace | 2 | Triangle — hollow |
| 🤟 Three | 3 | Square — buzzy |
| 🖖 Four | 4 | Sawtooth — bright |
| 🖐️ Open | 5 | Supersaw — four detuned oscillators |
| 🤏 Pinch | — | Vibrato / pitch bend |
| ✊ Fist | 0 | Silences that hand |

## Making it yours

**Twelve background themes** — Midnight, Sunset, Aurora, Vaporwave, Ember, Deep sea,
Forest, Mono, Plum, plus three light ones (Daylight, Paper, Mint). Every colour in the
app, canvas included, derives from four values, so a theme change repaints everything at
once — UI chrome, hand skeletons, key glows, particles, the waveform ribbon.

**Custom palettes** — four colour pickers (base, deep, accent, accent 2) build your own.
The app works out whether your palette is light or dark and flips the on‑canvas ink so
labels stay readable either way. Or hit **🎲 Surprise me** for a generated palette.

**Five background motions** — Aurora (drifting colour blobs), Gradient, Starfield, Grid
(a retro perspective sun), and Solid. All of them breathe with the music; the *Audio
reactivity* slider sets how hard.

Everything you change is saved to `localStorage` and restored next visit.

## Novelty features

- **Loop station** — record a phrase, it loops on a 4‑bar clock. Optional 1/8‑note
  quantise means loops land in time even when your hands don't.
- **Ghost hands** — replayed notes bloom as dashed ripples exactly where you played
  them, so you can see your loop performing itself.
- **Never a wrong note** — every mode is locked to the chosen key and scale (twelve of
  them, from pentatonic to hirajoshi), including the continuous theremin, which snaps to
  the nearest scale degree as you glide.
- **Chord mode** — one fingertip plays a whole diatonic triad.
- **Arpeggiator** — held notes become a running eighth‑note pattern.
- **Clip recorder** — captures the master output straight from the audio graph and
  downloads it. Nothing is re‑recorded through a microphone.
- **Poster export** — saves the current frame as a captioned PNG.
- **Audio‑reactive everything** — backgrounds, the waveform ribbon and the spectrum all
  ride the live signal level.
- **Immersive stage** — the chrome fades back after five seconds of stillness and
  returns the moment you move. It never becomes unclickable while faded.
- **Keyboard fallback** — no camera, or permission denied? Three rows play three octaves
  of the current scale, and every other feature still works.

## Controls

| Key | |
|---|---|
| `1` `2` `3` `4` | Keys / Harp / Theremin / Drums |
| `O` | Controls panel |
| `Esc` | Close the panel |
| `Space` | Loop play / pause |
| `0` | Loop record |
| `P` | Mute |
| `L` | Fullscreen |
| `Z…,` `A…K` `Q…I` | Three octaves, when keyboard fallback is on |

## Responsive

One layout, two shapes. On desktop the controls are a right‑hand rail; on phones the
same panel becomes a bottom sheet you can drag down to dismiss. The stage canvas is
drawn at device pixel ratio and re‑laid out on resize and orientation change, safe‑area
insets included for notched phones. `prefers-reduced-motion` collapses the animations.

## How it works

```
js/
  main.js         bootstrap, shared state, UI wiring, frame loop
  audio.js        Web Audio synth — voices, ADSR, filter, reverb/delay sends, drums
  hands.js        camera + MediaPipe HandLandmarker + gesture reading
  instruments.js  hands → musical events, one handler per mode
  visuals.js      the whole canvas: camera, skeletons, zones, ribbon, particles
  themes.js       palettes and the animated background renderers
  loop.js         transport, loop station, clip recorder
  music.js        scales, chords, note maths (pure functions)
```

Hand tracking is [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe)
`HandLandmarker` — 21 landmarks per hand, up to two hands, GPU delegate with a CPU
fallback. Detection is synchronous and can cost more than a frame, so its measured cost
drives an adaptive interval: rendering stays smooth and tracking just samples less often
on slow hardware.

Sound is plain Web Audio — no libraries. Each voice is two (or four) detuned oscillators
into a resonant lowpass and an envelope, feeding shared reverb and echo sends.

Everything is ES modules loaded straight from the page. There is nothing to compile.

## Self‑hosting the model

By default the MediaPipe runtime loads from jsDelivr (falling back to unpkg) and the
model from Google's storage. To remove that dependency entirely:

```bash
npm run vendor
```

This pulls the runtime and model into `vendor/` and `models/` (~26 MB, git‑ignored).
`js/hands.js` prefers local copies when they exist, so the app then runs fully offline.

## Browser support

Chrome, Edge, Safari and Firefox, desktop and mobile. Needs `getUserMedia`, WebAssembly
and Web Audio. Where hand tracking can't load, the app says so and turns on keyboard
notes rather than stranding you on the splash screen.

## License

MIT
