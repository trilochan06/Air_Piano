# PROJECT COMPLETE DOCUMENTATION

**Project:** Air Piano (`air-piano`, v1.0.0)
**Repository:** `trilochan06/air_piano`
**Documented from commit:** `b44ae94` — *"Add Air Piano — webcam gesture synth with themeable reactive visuals"*
**Documentation generated:** 2026-09-03

---

## 1. Project Overview

### What this project does

Air Piano is a **single-page, build-free, entirely client-side web application** that turns
hand movements captured by a webcam into music. The browser reads the camera stream, runs
Google's MediaPipe `HandLandmarker` model on each frame to extract 21 3-D landmarks per hand
(up to two hands), interprets those landmarks as musical gestures, and synthesises the
resulting sound with a hand-written Web Audio graph. Everything the user sees — the camera
image, the hand skeletons, the playing surface, the particles, the waveform ribbon, the
spectrum — is composited onto **one** `<canvas>` element.

There is no server, no backend, no database, no authentication, no build step, and no
network request other than (optionally) fetching the MediaPipe runtime and model file from
a public CDN on first load.

### Why it exists

It is a creative-coding / portfolio demonstration piece with three explicit design goals,
visible throughout the code:

1. **Zero friction.** `git clone` → open the page. No `npm install`, no bundler, no
   transpiler. Every JavaScript file is a native ES module loaded directly by the browser
   (`<script type="module" src="./js/main.js">`).
2. **Zero trust required.** The camera feed is processed on-device and never uploaded.
   The README, the start overlay and the in-app Guide pane all state this explicitly, and
   the claim is verifiable: no `fetch`/`XMLHttpRequest`/`WebSocket` in the codebase sends
   any user data anywhere. The only outbound requests are `GET`/`HEAD` for the MediaPipe
   runtime bundle and the `.task` model file.
3. **Never a wrong note.** Every instrument mode is locked to a chosen key and scale, so a
   complete novice waving at a webcam produces something musical rather than noise.

### Main problem it solves

Playing an instrument requires an instrument, and it requires skill. Air Piano removes both
prerequisites: the "instrument" is the empty air in front of a laptop, and the note
selection is constrained to a scale so that any gesture produces a consonant result. It is
an *accessible expressive-music toy* rather than a serious DAW.

### Target users

- **Curious visitors / casual players** who want an immediate, novel toy.
- **Creative coders / students** studying MediaPipe hand tracking, Web Audio synthesis, or
  canvas rendering — the code is heavily commented and deliberately dependency-free.
- **Demo/exhibition use** — installations, science fairs, classroom demos, hackathon
  showpieces. The self-hosting script (`npm run vendor`) exists specifically so the app
  can run on a locked-down or offline network.
- **Accessibility fallback users** — anyone without a camera, or who denies camera
  permission, can still play the whole instrument with the computer keyboard.

### Main features

| Feature | Summary |
|---|---|
| Four instrument modes | Keys, Harp, Theremin, Drums — each with its own playing surface and its own hand→note mapping |
| Gesture timbre morphing | Finger count (0–5) selects the oscillator waveform *live, while a note sounds* |
| Pinch expression | Thumb–index pinch adds vibrato / pitch expression |
| Scale locking | 12 scales × 12 roots × 5 octaves × 5 key-count ranges; even the continuous theremin snaps to scale degrees |
| Chord mode | One fingertip triggers a diatonic triad built on that scale degree |
| Arpeggiator | Held notes become a running eighth-note pattern driven by the transport clock |
| Loop station | 4-bar event-loop recorder with optional 1/8-note quantise |
| Ghost hands | Replayed loop events bloom as dashed ripples at their original screen position |
| Metronome | Optional click on quarter notes, accented on the bar |
| Clip recorder | `MediaRecorder` tapped straight off the audio graph → downloadable audio file |
| Poster export | Current canvas frame + caption bar → downloadable PNG |
| 12 themes + custom palettes | 9 dark, 3 light; four colour pickers; a random-palette generator |
| 5 animated backgrounds | Aurora, Gradient, Starfield, Grid, Solid — all audio-reactive |
| Audio-reactive visuals | Background motion, waveform ribbon and spectrum all ride the live RMS level |
| Immersive chrome | Top bar and HUD fade after 5 s of stillness, return on any pointer event |
| Responsive layout | Desktop right-hand rail ⇄ mobile draggable bottom sheet |
| Keyboard fallback | Three keyboard rows play three octaves' worth of ladder indices |
| Persistence | All settings saved to `localStorage` under one key |

### Current state of the project

**Complete, working, and shipped as a single commit.** The entire project — 14 files,
4 011 lines — was added in one commit (`b44ae94`, dated 2026-07-29). There is:

- ✅ Full feature implementation matching the README claim-for-claim.
- ❌ **No test suite of any kind** (no framework, no test files, no test script).
- ❌ **No CI/CD** (no `.github/`, no pipeline configuration).
- ❌ **No linter or formatter configuration** (no ESLint, Prettier, EditorConfig).
- ❌ **No Docker / infrastructure files.**
- ❌ **No TypeScript, no type checking.**
- ❌ **No `package-lock.json`** — there are no runtime dependencies to lock; the two
  `npm` scripts invoke tools via `npx --yes`.

There are **zero `TODO`, `FIXME`, `XXX` or `HACK` comments** in the codebase (verified by
grep across all `.js`, `.mjs`, `.html`, `.css` files). The code is in a polished,
"finished demo" state. Section 23 lists the genuine rough edges found by reading it.

---

## 2. Project Architecture

### High-level architecture

Air Piano is a **client-only, single-process, real-time pipeline**. There is no
client/server split at all — the "backend" is the browser's own media and audio subsystems.

```
                         ┌──────────────────────────────────────────────┐
                         │             BROWSER (single tab)             │
                         │                                              │
 ┌──────────┐  MediaStream│  ┌────────────┐                              │
 │  Webcam  │────────────┼─►│ <video>#cam│ (1×1 px, opacity 0, hidden)  │
 └──────────┘            │  └─────┬──────┘                              │
                         │        │ HTMLVideoElement                     │
                         │        ▼                                      │
                         │  ┌───────────────────────────────┐            │
   CDN / vendor/         │  │ hands.js — HandTracker        │            │
 ┌──────────────────┐    │  │ MediaPipe HandLandmarker      │            │
 │ vision_bundle.mjs│───►│  │ detectForVideo() → 21 pts×2   │            │
 │ + wasm  + .task  │    │  │ + gesture reading + velocity  │            │
 └──────────────────┘    │  └────────────┬──────────────────┘            │
                         │               │ Hand[] (normalised 0–1)       │
                         │               ▼                               │
                         │  ┌───────────────────────────────┐            │
                         │  │ instruments.js — Instruments  │            │
                         │  │ mode router: keys/harp/       │            │
                         │  │ theremin/drums → note events  │            │
                         │  └───┬───────────────┬───────┬───┘            │
                         │      │ noteOn/Off    │ emit()│ flash/burst/   │
                         │      │ pluck/drum    │       │ ripple         │
                         │      ▼               ▼       ▼                │
   ┌──────────────┐      │ ┌──────────┐  ┌───────────┐ ┌─────────────┐  │
   │ Speakers/HP  │◄─────┼─│ audio.js │  │  loop.js  │ │ visuals.js  │  │
   └──────────────┘      │ │AudioEngine│ │ Transport │ │  Visuals    │  │
                         │ │ + Voice   │◄─┤ ClipRec.  │ │ (canvas 2D) │  │
   ┌──────────────┐      │ └────┬──────┘  └───────────┘ └──────┬──────┘  │
   │ Downloads    │◄─────┼──────┘ streamDest → MediaRecorder   │         │
   │ (.webm/.png) │      │                                     │         │
   └──────────────┘      │        ┌────────────────┐           ▼         │
                         │        │  themes.js     │──────►┌──────────┐  │
                         │        │ ThemeManager   │       │<canvas>  │  │
   ┌──────────────┐      │        │ palettes + bg  │       │ #stage   │  │
   │ localStorage │◄─────┼────────┴────────────────┘       └──────────┘  │
   │ airpiano.    │      │              ▲                                 │
   │ settings.v1  │      │              │ CSS custom properties           │
   └──────────────┘      │        ┌─────┴──────┐                          │
                         │        │ main.js    │ ← DOM UI (index.html)    │
                         │        │ bootstrap, │                          │
                         │        │ state, rAF │                          │
                         │        └────────────┘                          │
                         └──────────────────────────────────────────────┘
```

### Frontend

The frontend **is** the entire application. It consists of:

- `index.html` — a single static document holding the whole UI: hidden `<video>`, the
  `<canvas>` stage, a top bar, a 4-item HUD, a 4-tab control panel, a start overlay and a
  toast element.
- `css/style.css` — one 830-line stylesheet. Every colour is a CSS custom property on
  `:root`, so a theme change is four `setProperty` calls.
- `js/*.js` — eight native ES modules, no bundler.

### Backend

**There is none.** No server code, no API server, no serverless functions. `npm start`
merely runs `npx serve@14` to serve the directory over HTTP for local development; any
static file host works identically.

### Database

**There is none.** The only persistence is a single `localStorage` key,
`airpiano.settings.v1`, holding one JSON object. See Section 8.

### APIs

**No HTTP APIs are defined or consumed for application data.** The only network I/O is:

1. `HEAD` request(s) to probe model URLs (`HandTracker._firstReachable`).
2. Dynamic `import()` of `${base}/vision_bundle.mjs` from a runtime source.
3. MediaPipe's own internal fetches for its `.wasm` files and the `.task` model.

The application's "API surface" is entirely **internal JavaScript module boundaries**,
which are documented exhaustively in Sections 11 and 13.

### External services

| Service | Purpose | Optional? |
|---|---|---|
| `cdn.jsdelivr.net` | Primary CDN for `@mediapipe/tasks-vision@0.10.14` runtime + wasm | Yes — falls back to unpkg, or to `vendor/` |
| `unpkg.com` | Secondary CDN for the same package | Yes |
| `storage.googleapis.com` | Hosts `hand_landmarker.task` (float16 v1) model weights | Yes — falls back to `models/` |

All three are preconnected in `index.html` (`<link rel="preconnect">` for jsDelivr and
Google storage) and all three become unnecessary after `npm run vendor`.

### Authentication

**None. No login, no signup, no sessions, no tokens, no cookies, no user accounts, no
roles, no permissions.** See Section 9 for the full analysis of why none exists and what
the only "permission" in the system actually is (the browser camera grant).

### Storage

- **`localStorage`** — settings only, one key, ~1 KB of JSON.
- **Browser Downloads folder** — clip audio (`.webm`/`.m4a`/`.ogg`) and poster PNGs,
  written via an `<a download>` click on an object URL.
- **In-memory only** — the loop station's recorded events (capped at 400) live in a
  plain array on `Transport` and are lost on reload. They are *not* persisted.

### Background jobs

No workers, no service worker, no `setInterval` scheduler. All periodic work is driven by
a single `requestAnimationFrame` loop (`frame()` in `main.js`), plus a handful of
one-shot `setTimeout` calls for toast dismissal, chrome auto-hide, note release cleanup
and object-URL revocation. Web Audio schedules its own sample-accurate envelopes on the
audio thread.

### AI/ML components

One: **MediaPipe Tasks Vision `HandLandmarker`**, version `0.10.14`, running the
`hand_landmarker` float16 v1 model. It is loaded in `VIDEO` running mode, configured for
up to 2 hands with 0.5 confidence thresholds for detection, presence and tracking. It
attempts the **GPU delegate first and silently falls back to CPU**. It runs *synchronously*
on the main thread inside the render loop, which is why `hands.js` implements an adaptive
sampling interval (see Section 10, "Adaptive hand-tracking cadence").

No other AI/ML is present. There is no LLM, no inference API, no model training.

### Third-party integrations

Only the CDN/model hosts above. There is no analytics, telemetry, error reporting, social
integration, payment, or auth provider of any kind.

### How components communicate

Communication is **direct method calls and callback properties** — there is no event bus,
no observer framework, no state library.

- `main.js` constructs all six long-lived objects and holds the shared `state` object.
- `Instruments` is given references to `engine`, `visuals` and `state` at construction.
- `Transport` is given `engine` and `instruments`.
- `Visuals` is given the canvas and `themes`.
- Two callback seams cross module boundaries:
  - `instruments.onEvent = e => transport.capture(e)` — every sound made is offered to
    the loop recorder.
  - `instruments.onNote = (note, gesture) => {...}` — updates the HUD text.
- The frame loop pulls: `tracker.detect()` → `instruments.update()` → `transport.update()`
  → `visuals.render()`.
- `ThemeManager.apply()` pushes colours *out* to the DOM via CSS custom properties, and
  `main.js` mirrors the same values into `state.palette` so canvas drawing can read them
  without touching the DOM every frame.

---

## 3. Complete Folder & File Structure

```
air_piano/
├── .gitignore                 13 lines   git exclusions
├── README.md                 146 lines   user-facing documentation
├── package.json               22 lines   metadata + 3 npm scripts (no dependencies)
├── index.html                229 lines   the entire DOM of the application
├── css/
│   └── style.css             830 lines   the entire stylesheet
├── js/
│   ├── main.js               601 lines   bootstrap, shared state, UI wiring, frame loop
│   ├── audio.js              479 lines   Web Audio synthesiser (AudioEngine + Voice)
│   ├── hands.js              272 lines   camera, MediaPipe loading, gesture reading
│   ├── instruments.js        324 lines   hands → musical events, one handler per mode
│   ├── visuals.js            472 lines   all canvas painting
│   ├── themes.js             258 lines   palettes, colour maths, background renderers
│   ├── loop.js               189 lines   Transport, ClipRecorder, download()
│   └── music.js               92 lines   scales, chords, note maths (pure)
└── scripts/
    └── vendor.mjs             84 lines   Node script: self-host MediaPipe runtime + model

  (created only by `npm run vendor`, all git-ignored:)
├── vendor/tasks-vision/                  MediaPipe runtime bundle + wasm  (~25 MB)
└── models/hand_landmarker.task           model weights                    (~1 MB)
```

### File-by-file

---

#### `index.html` — 229 lines · **ESSENTIAL**

**Contains:** The complete DOM. Nothing is created dynamically except the theme swatches
(`buildSwatches`), the `<option>` elements of the four `<select>`s (`buildSelects`), the
poster canvas, and the transient `<a download>` element.

Structure, top to bottom:

| Element | ID / class | Purpose |
|---|---|---|
| `<html data-theme="midnight">` | — | Theme id is stamped on the root; `themes.js` also stamps `data-tone` |
| `<meta name="theme-color">` | — | Rewritten at runtime by `ThemeManager.apply` to the palette's base colour |
| `<link rel="icon">` | — | Inline SVG data-URI favicon (🎹 emoji as `<text>`) — no favicon file needed |
| `<link rel="preconnect">` ×2 | — | jsDelivr and Google storage, to shave DNS/TLS off the model load |
| `<video>` | `#cam` | The camera sink. `playsinline autoplay muted aria-hidden`. CSS hides it to 1×1 px at `opacity:0` off-screen — it is **never displayed**; the canvas draws it |
| `<canvas>` | `#stage` | The one and only visual surface |
| `<header class="topbar">` | `#topbar` | Brand, 4 mode chips (`data-mode`), 3 icon buttons (mute / fullscreen / panel) |
| `<div class="hud">` | `#hud` | Four readouts: `#hudNote`, `#hudGesture`, `#hudHands`, `#hudFps` |
| `<div class="rec-flag" hidden>` | `#recFlag` | Blinking red "REC" badge; text swapped between `REC LOOP` and `REC CLIP` |
| `<aside class="panel">` | `#panel` | The control panel: a grip, 4 tabs, 4 panes |
| — pane `look` | `[data-pane=look]` | Theme swatches container, 4 colour inputs, random button, 5 bg-style buttons, 2 sliders, 6 toggles |
| — pane `sound` | `[data-pane=sound]` | 4 selects (root/scale/octave/range), 5-button wave segment, gesture-wave toggle, 7 sliders |
| — pane `play` | `[data-pane=play]` | Loop buttons, loop info, ghost toggle, BPM slider, metronome/quantise, chords/arp/keyboard toggles, clip + poster buttons |
| — pane `help` | `[data-pane=help]` | Static instructions, gesture table, keyboard map, privacy note |
| `<section class="overlay">` | `#overlay` | Start splash: animated 5-bar hero mark, title, tagline, feature pills, two start buttons, `#startHint` |
| `<div class="toast">` | `#toast` | `role="status" aria-live="polite"` — transient messages |
| `<script type="module">` | — | The single entry point: `./js/main.js` |

**Depends on:** `./css/style.css`, `./js/main.js`.
**Depended on by:** everything — every `$('#…')` selector in `main.js` assumes these exact
IDs exist. Renaming any ID in this file silently breaks a feature (the code does not
null-check most lookups).

---

#### `css/style.css` — 830 lines · **ESSENTIAL**

**Contains:** All styling, organised in commented blocks: `:root` tokens → light-tone
overrides → base/app/canvas → top bar → HUD & rec flag → control panel (with the desktop /
mobile media-query split) → form controls → buttons → swatches → guide lists → start
overlay → toast → small-screen and reduced-motion queries.

**Key design decision:** the file defines ~20 CSS custom properties on `:root`
(`--bg-a`, `--bg-b`, `--accent`, `--accent-2`, `--fg`, `--fg-dim`, `--fg-faint`,
`--panel`, `--panel-solid`, `--stroke`, `--stroke-soft`, `--radius`, `--radius-sm`,
`--shadow`, `--blur`, `--topbar-h`, `--safe-t`, `--safe-b`, `--ease`). `ThemeManager.apply`
rewrites only the first four; the rest are derived or fixed. A second block,
`:root[data-tone="light"]`, flips the foreground/panel tokens for the three light themes.
This is why "a theme change repaints everything at once".

**Notable:** uses `color-mix(in srgb, …)` in six places (active tab, segment background,
`kbd`, feature pills, overlay gradient, switch track) — a modern-browser-only feature with
no fallback. Uses `dvh` units for the mobile sheet height. Honours
`env(safe-area-inset-*)` and `prefers-reduced-motion`.

**Depends on:** the class/ID names in `index.html`, and on `--bg-a/--bg-b/--accent/--accent-2`
being set by `themes.js`.
**Depended on by:** the visual correctness of the whole app. Not by any JS logic except
`ThemeManager.apply` (which writes the four palette properties) and `visuals.render`
(which *reads* `document.documentElement.dataset.tone` to choose the scrim colour).

---

#### `js/main.js` — 601 lines · **ESSENTIAL — the entry point**

**Contains:** module instantiation, the shared `state` object, `localStorage` persistence,
UI construction (`buildSelects`, `buildSwatches`), the entire event-wiring layer
(`wireUI`), theme application glue, keyboard shortcut handling, the clip/poster capture UX,
the boot sequence (`begin`), the `requestAnimationFrame` render loop (`frame`), and
`init()` which runs on module evaluation.

**Depends on:** all seven other JS modules, and the DOM IDs in `index.html`.
**Depended on by:** nothing — it is the leaf/root of the dependency tree (nothing imports it).

---

#### `js/audio.js` — 479 lines · **ESSENTIAL**

**Contains:** `AudioEngine` (exported class) and `Voice` (module-private class), plus a
module-private `clamp` helper and the `WAVES` whitelist.

`AudioEngine` owns the whole audio graph, all effect sends, the analyser, the noise buffer,
the synthetic reverb impulse, the `MediaStreamDestination` for clip recording, drum
synthesis, the harp pluck, the metronome click, and the level/spectrum/waveform analysis.
`Voice` is one sustained note: 2 or 4 detuned oscillators → resonant lowpass → gain
envelope → stereo panner → bus + FX sends, with an LFO wired to oscillator `detune` for
vibrato.

**Depends on:** `music.js` (for `midiToFreq` only).
**Depended on by:** `main.js`, `instruments.js`, `loop.js`.

---

#### `js/hands.js` — 272 lines · **ESSENTIAL (degradable)**

**Contains:** the `RUNTIME_SOURCES` / `MODEL_SOURCES` resolution lists, landmark index
constants (`TIP`, `PIP`, `MCP`), the exported `BONES` skeleton edge list, the `HandTracker`
class, and the exported `GESTURE_NAMES` / `GESTURE_WAVES` lookup arrays.

This is the only module that touches `navigator.mediaDevices`, the only one that performs
network I/O, and the single place where camera-space→display-space maths (mirroring)
lives. Every downstream consumer receives already-normalised `Hand` objects.

**Degradable:** if `loadModel()` throws, `main.js` catches it and switches to keyboard
input; the app still runs, `tracker.running` stays `false`, and `frame()` passes an empty
hands array everywhere.

**Depends on:** the MediaPipe runtime (dynamically imported), `import.meta.url`.
**Depended on by:** `main.js` (constructs it, reads `.running`, calls `.detect`,
`.openCamera`, `.loadModel`, sets `.mirror`) and `visuals.js` (imports `BONES`).

---

#### `js/instruments.js` — 324 lines · **ESSENTIAL**

**Contains:** the `STRIKE_LINE` constant (`0.62`), the `Instruments` class with one private
handler per mode (`_keys`, `_harp`, `_theremin`, `_drums`), zone layout generation
(`_zones`), the arpeggiator tick, the keyboard-fallback note path, loop playback
(`playEvent`), and voice bookkeeping (`_off`, `releaseAll`). A module-level counter
`loopVoiceId` generates unique ids for replayed loop voices.

This module is the **translation layer**: it is the only place that knows both what a hand
looks like and what a note is. It is also the only place that calls `visuals.flash/burst/
ripple` and the only place that emits loop events.

**Depends on:** `music.js`; and by injection: `engine`, `visuals`, `state`.
**Depended on by:** `main.js`, `loop.js` (Transport calls `arpTick` and `playEvent`).

---

#### `js/visuals.js` — 472 lines · **ESSENTIAL (visually)**

**Contains:** the `Visuals` class. Owns the canvas 2-D context, the DPR-aware `resize`,
the particle/ripple/trail/flash pools, one private method per render layer (`_camera`,
`_zones`, `_skeleton`, `_trails`, `_ribbon`, `_spectrum`, `_ghosts`, `_ripples`,
`_particles`), and `poster()` which composites a captioned PNG.

**Depends on:** `hands.js` (`BONES`) and `themes.js` (`withAlpha`, `mix`); the injected
`themes` manager; `document.documentElement.dataset.tone`.
**Depended on by:** `main.js`, `instruments.js`.

---

#### `js/themes.js` — 258 lines · **ESSENTIAL**

**Contains:** the exported `THEMES` array (12 presets), the exported `BG_STYLES` array
(currently unused — see §23), the `ThemeManager` class (palette application, random palette
generation, and the five background renderers `_solid`/`_gradient`/`_aurora`/`_stars`/
`_grid`), and four exported colour utilities (`hexToRgb`, `withAlpha`, `mix`, `isLight`)
plus a private `hsl()` → hex converter.

`ThemeManager` is the *only* module that writes to `document.documentElement.style`, and
the only place that decides light-vs-dark ink.

**Depends on:** the DOM root element and the `theme-color` meta tag.
**Depended on by:** `main.js`, `visuals.js`.

---

#### `js/loop.js` — 189 lines · **ESSENTIAL (for the loop/clip features)**

**Contains:** `Transport` (the bar clock, event recorder, event scheduler, ghost list,
metronome trigger and arp trigger), `ClipRecorder` (a `MediaRecorder` wrapper around
`engine.streamDest.stream`), and the exported `download(data, filename)` helper.

**Depends on:** injected `engine` and `instruments`; browser `MediaRecorder`, `Blob`,
`URL.createObjectURL`.
**Depended on by:** `main.js`.

---

#### `js/music.js` — 92 lines · **ESSENTIAL — and the only pure module**

**Contains:** `NOTE_NAMES` (12 sharp-spelled names), `SCALES` (12 scale definitions),
`midiToFreq`, `midiToName`, `buildLadder`, `chordFromLadder`, `snapToLadder` (unused —
see §23), `KEY_ROWS`, the derived `KEY_MAP`, and `DRUM_PADS` (unused — see §23).

**Zero side effects, zero imports.** This is the module a new developer should read first.

**Depends on:** nothing.
**Depended on by:** `main.js`, `audio.js`, `instruments.js`.

---

#### `package.json` — 22 lines · **OPTIONAL but useful**

Declares `"type": "module"` (so `scripts/vendor.mjs` and, by convention, the `js/` files are
ESM), `"private": true`, MIT licence, keywords, and **three scripts, no dependencies and no
devDependencies**. The app runs from `index.html` with this file deleted; only
`npm start` / `npm run vendor` would be lost.

---

#### `scripts/vendor.mjs` — 84 lines · **OPTIONAL**

A standalone Node ≥18 script (uses top-level `await`, global `fetch`, and
`node:stream/promises`). It `npm pack`s `@mediapipe/tasks-vision@0.10.14` into a temp
directory, untars it into `vendor/tasks-vision` with `--strip-components=1`, deletes
`*.map`, `*.cjs` and `*.d.ts` (keeping only what the browser loads), then downloads the
`.task` model to `models/hand_landmarker.task` via a `.part` file renamed on completion.
On any failure it prints a message reminding the user the app still works via CDN and
exits `1`. Requires `npm` and `tar` on `PATH` (it shells out to both).

---

#### `.gitignore` — 13 lines · **ESSENTIAL to repo hygiene**

Excludes `vendor/`, `models/`, `.vendor-tmp/` (the ~26 MB of vendored binaries, with an
explanatory comment), `node_modules/`, npm debug logs, OS junk (`.DS_Store`, `Thumbs.db`),
editor directories (`.vscode/`, `.idea/`) and `*.tgz`.

---

#### `README.md` — 146 lines · **OPTIONAL (documentation)**

The user-facing README: quick start, the four instruments table, the gesture table,
theming, novelty features, the keyboard control table, responsive notes, a `js/` file map,
a short "how it works" explanation, self-hosting instructions, browser support, licence.
It is accurate against the code, with two small overstatements noted in §23.

---

## 4. Technology Stack

### Languages

| Language | Where | Why |
|---|---|---|
| **JavaScript (ES2022+, native ES modules)** | all of `js/`, `scripts/vendor.mjs` | No build step is a stated project goal. Uses `import.meta.url`, optional chaining (`?.`), nullish coalescing (`??`), logical-assignment-free but class-fields-free style, top-level `await` (in `vendor.mjs` only), private-by-convention `_method` naming (no `#private` fields) |
| **HTML5** | `index.html` | One static document; semantic landmarks (`<header>`, `<nav>`, `<aside>`, `<section>`), ARIA (`aria-label`, `role="tablist"`, `role="status"`, `aria-live`) |
| **CSS3** | `css/style.css` | Custom properties, `color-mix()`, `dvh`, `env(safe-area-inset-*)`, `backdrop-filter`, container-free responsive design via two media-query breakpoints (861 px and 860 px, plus 520 px and a landscape-height query) |

### Frameworks

**None.** No React, Vue, Svelte, Angular, jQuery, Three.js, Tone.js, p5.js, or anything
else. This is deliberate and stated in the README ("Sound is plain Web Audio — no
libraries"). The only third-party *runtime* code is MediaPipe.

### Libraries

| Library | Version | Where used | Why |
|---|---|---|---|
| `@mediapipe/tasks-vision` | `0.10.14` (pinned in three places) | `js/hands.js` (dynamic `import()`), `scripts/vendor.mjs` (`npm pack`) | Provides `FilesetResolver` and `HandLandmarker`. It is the only thing standing between raw camera pixels and 21 landmark coordinates per hand |
| `serve` | `14` (via `npx --yes serve@14`) | `npm start` / `npm run dev` | A dev-time static file server on port 5173. Never installed as a dependency — `npx` fetches it on demand |

### Browser platform APIs (the real "stack")

| API | Module | Purpose |
|---|---|---|
| `navigator.mediaDevices.getUserMedia` | `hands.js` | Camera acquisition at ideal 1280×720, `facingMode: 'user'` |
| **Web Audio API** | `audio.js` | `AudioContext`, `OscillatorNode`, `BiquadFilterNode`, `GainNode`, `ConvolverNode`, `DelayNode`, `DynamicsCompressorNode`, `StereoPannerNode`, `AnalyserNode`, `AudioBufferSourceNode`, `MediaStreamAudioDestinationNode` |
| **Canvas 2D** | `visuals.js`, `themes.js` | All rendering. Uses gradients, `globalCompositeOperation: 'lighter'`, `shadowBlur`, `setLineDash`, `drawImage(video)` |
| `MediaRecorder` | `loop.js` | Clip recording off `streamDest.stream` |
| `requestAnimationFrame` | `main.js` | The single frame loop (and a separate idle attract loop before start) |
| `localStorage` | `main.js` | Settings persistence |
| `Fullscreen API` | `main.js` | `requestFullscreen` with `webkit` prefix fallback |
| `Pointer Events` | `main.js` | Bottom-sheet drag-to-dismiss (`setPointerCapture`) |
| `URL` / `Blob` / object URLs | `loop.js`, `visuals.js` | Downloads, and module-relative path resolution |
| `WebAssembly` | (via MediaPipe) | The tracker's inference backend |
| `WebGL` | (via MediaPipe GPU delegate) | Faster inference when available |

### Databases

**None.**

### APIs

**None** (no REST, GraphQL, gRPC, or WebSocket endpoints — neither served nor consumed).

### Cloud services

None required. Optional CDNs (jsDelivr, unpkg) and Google Cloud Storage host the tracker
assets. The README names Vercel, Netlify and GitHub Pages as suitable hosts, but no
configuration file for any of them exists in the repo.

### Build tools

**None.** There is no bundler, transpiler, minifier, PostCSS, or task runner. `npm start`
starts a static server; that is the entire toolchain. `scripts/vendor.mjs` is the only Node
program in the project and it is an *asset-fetching* script, not a build step.

### Testing tools

**None.** See Section 17.

### Deployment tools

**None configured.** Any static host works; see Section 21.

### AI models / services

`hand_landmarker` (float16, v1) from `storage.googleapis.com/mediapipe-models/`, executed
locally in the browser via MediaPipe Tasks Vision. No hosted inference, no API keys.

---

## 5. Application Entry Points

### Where the application starts

There is exactly **one** entry point:

```html
<script type="module" src="./js/main.js"></script>
```

placed at the very end of `<body>` in `index.html` (line 227). Because it is a module it is
deferred by default, so the DOM is fully parsed before any of it runs — this is why
`main.js` never waits for `DOMContentLoaded` and can call `document.querySelector` at
module-evaluation time.

### What happens during startup — the exact order

**Phase A — module graph evaluation (before any of `main.js`'s own code runs)**

The browser resolves and evaluates the import graph depth-first:

```
main.js
 ├─ audio.js        ─ imports music.js
 ├─ hands.js        ─ (no static imports; MediaPipe is imported later, dynamically)
 ├─ visuals.js      ─ imports hands.js (BONES), themes.js (withAlpha, mix)
 ├─ themes.js       ─ (no imports)
 ├─ instruments.js  ─ imports music.js
 ├─ loop.js         ─ (no imports)
 └─ music.js        ─ (no imports)
```

`music.js` is therefore the first module to finish evaluating. Its side effects are the
construction of the frozen-in-practice `SCALES` object and the IIFE that builds `KEY_MAP`
(24 entries: three rows × eight keys → ladder indices 0–23).

**Phase B — `main.js` top-level statements (lines 14–51)**

1. `$` / `$$` selector helpers and `STORE_KEY = 'airpiano.settings.v1'` are defined.
2. The shared `state` literal is created with its defaults:
   `root:0` (C), `scale:'pentatonic'`, `octave:4`, `range:10`, `wave:'sawtooth'`,
   `gestureWave:true`, `chords:false`, `arp:false`, `quantize:false`,
   `palette:{a,b,accent,accent2,ink}` (Midnight's colours hard-coded here as a bootstrap
   value), `keyboardInput:false`.
3. Six objects are constructed, in this order — **the order matters**:
   - `engine = new AudioEngine()` — *no `AudioContext` is created yet*; only the
     `params` defaults and empty fields. Creating a context here would be blocked by
     autoplay policy anyway.
   - `themes = new ThemeManager()` — copies `THEMES[0]` (Midnight), `style='aurora'`,
     `reactivity=0.7`.
   - `tracker = new HandTracker()` — no camera, no model; just empty state and
     `mirror = true`.
   - `visuals = new Visuals($('#stage'), themes)` — **this touches the DOM**, grabbing
     `#stage` and its `2d` context with `{ alpha: false }` (an opaque context, which is
     why the background renderers always fill the whole canvas rather than clearing it).
   - `instruments = new Instruments(engine, visuals, state)` — its constructor calls
     `rebuild()`, which builds the initial 10-note C-major-pentatonic ladder and the
     `keys` zone layout. **No audio is produced.**
   - `transport = new Transport(engine, instruments)` — sets `bpm=96`, `bars=4`,
     `beatsPerBar=4`, and `startMs = performance.now()`.
   - `clip = new ClipRecorder(engine)` — stores the engine reference only.
4. The two cross-module callbacks are attached:
   `instruments.onEvent = e => transport.capture(e)` and
   `instruments.onNote = (note, gesture) => { hud.note = …; hud.gesture = …; }`.
5. `hud`, `running = false`, `lastFrame` are initialised.

**Phase C — `init()` (the last statement in the file, line 601)**

```
init()
 ├─ buildSelects()          populate #selRoot (12), #selScale (12), #selOctave (5), #selRange (5)
 ├─ buildSwatches()         create 12 .swatch buttons, each with a click → setTheme(t)
 ├─ wireUI()                attach ~50 event listeners (detailed below)
 ├─ applySaved(loadSettings())
 ├─ syncControlsFromState()
 ├─ visuals.resize()
 ├─ transport.onChange = () => {}      (an intentional no-op; the HUD polls instead)
 ├─ secure-context check → possibly rewrite #startHint
 └─ start the idle attract loop
```

### Configuration loading

There is no config file, no `.env`, no config module. "Configuration" means **the saved
settings blob**, loaded by `loadSettings()`:

```js
localStorage.getItem('airpiano.settings.v1')  →  JSON.parse  →  object | null
```

Both read and parse are wrapped in `try/catch` returning `null`, so a private-browsing
context, a disabled-storage policy, or a corrupted value all degrade silently to defaults.

`applySaved(saved)` then restores, **in this precise order and with these guards**:

| Saved key | Applied to | Guard | Also syncs DOM |
|---|---|---|---|
| `state` | `Object.assign(state, saved.state)` | `|| {}` | later, in `syncControlsFromState` |
| `theme` | `setTheme(saved.theme)` | falls back to `THEMES[0]` | 4 colour inputs + active swatch |
| `bgStyle` | `themes.style` | truthy check | `#bgStyle button.is-active` |
| `reactivity` | `themes.reactivity` | `typeof === 'number'` | `#reactivity` slider |
| `visuals` | `Object.assign(visuals.opts, …)` + `tracker.mirror` | truthy | `#camOpacity` + 6 toggles |
| `audio` | `Object.assign(engine.params, …)` | truthy | 5 of 7 sliders (**not** attack/release — see §23) |
| `bpm` | `transport.bpm` | truthy | `#rngBpm`, `#bpmVal` |
| `mode` | `instruments.setMode(saved.mode)` | truthy | later, in `syncControlsFromState` |

`syncControlsFromState()` then pushes `state` back into the DOM (the four selects, four
toggles, the waveform segment, the mode chips), copies `state.quantize` into
`transport.quantize`, and calls `instruments.rebuild()` so the ladder and zones match the
restored key/scale/octave/range.

### Database connection

Not applicable — there is no database.

### Middleware setup

Not applicable — there is no server. The closest analogue is `wireUI()`, which installs the
application's entire input layer:

- **Mode chips** — 4 click listeners → `setMode`
- **Panel** — `#btnPanel` click → `togglePanel`; 4 tab clicks → swap `.is-active` on both
  the tab and its matching `.pane`
- **Sheet drag** — `pointerdown`/`pointermove`/`pointerup` on `#panelGrip`, using
  `setPointerCapture`; translates the panel by the drag delta and dismisses past 90 px
- **Look pane** — 5 bg-style clicks (which also null `themes.blobs` and `themes.stars` so
  the new renderer regenerates its geometry), 4 colour `input` events → `customTheme`,
  the random-palette button, 2 sliders, 6 switches
- **Sound pane** — 4 `change` listeners on the selects (each calls `instruments.rebuild()`),
  5 waveform buttons, the gesture-wave switch, 7 sliders via `bindRange`
- **Play pane** — 3 loop buttons, ghost switch, BPM slider, metronome/quantise/chords/arp/
  keyboard switches, clip and poster buttons
- **Top bar** — mute (toggles `engine.muted`, swaps the 🔊/🔇 glyph and the `.is-on` class)
  and fullscreen
- **Overlay** — `#btnStart` → `begin(true)`, `#btnStartKeys` → `begin(false)`
- **Global** — `resize` → `visuals.resize()`; `orientationchange` → resize after 250 ms;
  `visibilitychange` → `instruments.releaseAll()` when hidden (prevents stuck notes when
  tabbing away); `keydown`/`keyup`; and `pointermove`/`pointerdown`/`touchstart` (passive)
  → `wakeChrome`

Two helper binders keep this terse:

- `bindSwitch(sel, fn)` — on `change`, calls `fn(el.checked)` then `saveSettings()`.
- `bindRange(sel, fn)` — on `input`, calls `fn(+el.value / 100)` then `saveSettings()`.
  **Every range input in the app is therefore 0–100 in the DOM and 0–1 in JavaScript**,
  except `#rngBpm`, which is wired manually and passes its raw value.

### Route registration

Not applicable — there is no router and no URL state. The app is a single view; the
"routes" are the four instrument modes and the four panel tabs, both switched by CSS
classes only. The URL never changes; there is no hash routing, no History API use.

### Service initialisation

The audio and camera services are **deliberately not initialised at load**. They start only
inside `begin()`, triggered by a user click — a hard requirement of browser autoplay and
permission policies.

### Frontend initialisation & the idle attract loop

The last thing `init()` does is start a self-recursive `requestAnimationFrame` loop that
draws *only* the theme background:

```js
(function idle(now) {
  if (running) return;                       // stops the moment the real loop starts
  const dt = Math.min(0.05, (now - idleLast) / 1000);
  idleLast = now;
  themes.draw(visuals.ctx, visuals.w, visuals.h, dt, 0.05 + Math.sin(now / 900) * 0.04);
  requestAnimationFrame(idle);
})(performance.now());
```

The fake "audio level" (`0.05 + sin(now/900)*0.04`, i.e. 0.01–0.09) makes the background
breathe gently behind the start overlay. The loop self-terminates on its next tick after
`running` becomes `true`, so the two loops never overlap for more than one frame.

### Trace: the full execution flow, step by step

```
 1. Browser parses index.html, applies style.css, renders the start overlay.
 2. main.js module graph evaluates → objects constructed → init() runs.
 3. Idle attract loop paints the Aurora background behind the overlay.
 4. USER CLICKS "Enable camera & play"  →  begin(true)
      a. button disabled, label → "Warming up the synth…"
      b. await engine.start()
           - new AudioContext({latencyHint:'interactive'})
           - build master → comp → bus, analyser, convolver reverb (2.6 s synthetic
             impulse generated on the spot), feedback delay with a 2.6 kHz lowpass in
             the loop, streamDest for recording, and a 2-second white-noise buffer
           - await ctx.resume()
      c. engine.setDelayTime(transport.beatMs/1000 * 0.75)   → dotted-eighth echo at 96 BPM
      d. label → "Asking for the camera…"; await tracker.openCamera($('#cam'))
           - getUserMedia({video:{facingMode:'user', width:{ideal:1280}, height:{ideal:720}}})
           - video.srcObject = stream; await video.play(); await metadata
      e. await tracker.loadModel(msg => btn.textContent = msg)
           - _firstReachable(MODEL_SOURCES): HEAD models/hand_landmarker.task;
             if not ok/absent → the Google Storage URL
           - for each RUNTIME_SOURCE: dynamic import of `${base}/vision_bundle.mjs`,
             FilesetResolver.forVisionTasks(`${base}/wasm`),
             HandLandmarker.createFromOptions(..., delegate:'GPU')  →  catch  →  'CPU'
           - on success: tracker.running = true
           - on total failure: throws; begin() CATCHES IT, flips keyboardInput on,
             ticks #tglKeyboard, and toasts after 900 ms — the app still starts
      f. #overlay gets .is-gone (0.55 s fade), running = true
      g. visuals.resize(), lastFrame = now, transport.startMs = now
      h. requestAnimationFrame(frame) → the real loop begins
      i. wakeChrome() arms the 5-second auto-hide
      j. toast("Raise a hand — drop a fingertip onto the keys below")
    ── on any error above: button re-enabled, #startHint shows err.message in accent
       colour, toast for 5 s. The user stays on the splash and may retry.
 5. frame(now) — every animation frame, forever:
      dt = min(0.05, (now-lastFrame)/1000)          ← clamped so a background tab
                                                       cannot produce a huge dt
      hands = tracker.running ? tracker.detect(now) : []
      instruments.update(hands, dt, now)            ← makes sound, emits events
      transport.update(now, dt)                     ← clock, metronome, arp, loop playback
      level = engine.level()
      visuals.render({dt, video, hands, level, wave, spectrum, mode, zones, ghosts, palette})
      every 500 ms: recompute fps and write the four HUD fields + loop info
```

---

## 6. Frontend

The project is 100 % frontend, so this section covers the DOM/UI layer specifically;
the canvas rendering layer is covered again in more depth in Sections 10 and 11.

### Pages

**One.** `index.html`. There is no routing, no navigation, no second page. What looks like
multiple screens is one document with three overlapping layers controlled by CSS classes:

| Layer | z-index | Shown when |
|---|---|---|
| `#stage` canvas + `#cam` video | 0 (static) | always |
| `.hud` | 15 | always (fades to `opacity:0` when `.is-hidden`) |
| `.rec-flag` | 18 | while loop-recording or clip-recording (`hidden` attribute) |
| `.topbar` | 20 | always (fades to `opacity:.14` when `.is-hidden`) |
| `.panel` | 30 | when `.is-open`; otherwise translated off-screen |
| `.overlay` | 60 | until `.is-gone` is added by `begin()` |
| `.toast` | 70 | for 2.6 s (default) after `toast()` |

### Components

There is no component framework; "components" are CSS class contracts. The reusable ones:

| Class | Markup shape | Behaviour |
|---|---|---|
| `.chip` | `<button data-mode>` | Mode selector pill; `.is-active` gets the accent gradient |
| `.icon-btn` | `<button>` | 38×38 glass button; `.accent` tints it, `.is-on` fills it |
| `.hud-item` | `<div><b>value</b><small>label</small></div>` | Tabular-numeral readout |
| `.ptab` | `<button data-tab role="tab">` | Panel tab; `.is-active` uses `color-mix` tint |
| `.pane` | `<section data-pane>` | Only `.is-active` is `display:block`, with a `paneIn` slide-up animation |
| `.row` | `<label><span>Label</span><input type=range></label>` | Slider row; `.col` variant stacks for the `<select>` grid |
| `.seg` | `<div><button data-*>…</button></div>` | Segmented control; wraps rather than scrolls |
| `.switch` | `<label><input type=checkbox><i></i><span>…</span></label>` | Custom toggle: the real checkbox is visually hidden and `<i>` is the track, `::after` the knob |
| `.btn` | `<button>` | Gradient primary; `.ghost`, `.sm`, `.big`, `.is-armed` (red, pulsing) variants |
| `.swatch` | `<button data-theme>` generated in JS | Theme preview: gradient background, accent dot `<i>`, name `<b>` |
| `.color-pick` | `<label><input type=color><span>…</span></label>` | One of the four palette pickers |
| `.toast` | `<div role=status aria-live=polite>` | Singleton; `.is-on` fades and slides it in |

### Layouts

One layout with two shapes, decided by a single breakpoint pair:

- **`@media (min-width: 861px)` — desktop.** `.panel` becomes a fixed right rail
  (`width: 336px`, inset from the top bar to 12 px above the bottom, `border-radius: 16px`).
  Closed state: `translateX(calc(100% + 24px))` + `opacity:0` + `pointer-events:none`.
  The drag grip is `display:none`.
- **`@media (max-width: 860px)` — mobile.** `.panel` becomes a full-width bottom sheet
  (`max-height: min(78dvh, 620px)`, rounded only at the top, `padding-bottom: var(--safe-b)`).
  Closed state: `translateY(calc(100% + 20px))`. The grip is visible and draggable.
- **`@media (max-width: 520px)`** — shrinks the top bar to 54 px, hides the brand text,
  collapses `.toggles` to one column, hides the HUD item captions.
- **`@media (max-height: 460px) and (orientation: landscape)`** — hides the HUD and the
  overlay feature pills entirely, for phones held sideways.
- **`@media (prefers-reduced-motion: reduce)`** — collapses every animation to 0.001 ms
  and every transition to 120 ms.

### State management

State lives in **four plain mutable objects**, deliberately not unified:

| Object | Owner | Holds | Persisted? |
|---|---|---|---|
| `state` | `main.js` | Musical + gameplay settings: `root`, `scale`, `octave`, `range`, `wave`, `gestureWave`, `chords`, `arp`, `quantize`, `palette`, `keyboardInput` | All except `palette` and `keyboardInput` |
| `visuals.opts` | `Visuals` | `camOpacity`, `skeleton`, `trails`, `wave`, `spectrum`, `showCam`, `mirror` | Yes, whole object |
| `engine.params` | `AudioEngine` | `wave`, `attack`, `release`, `cutoff`, `resonance`, `reverb`, `delay`, `volume`, `glide` | Yes, whole object |
| `themes.theme` / `.style` / `.reactivity` | `ThemeManager` | The active palette and background style | Yes |

Plus ephemeral module-scoped variables in `main.js`: `running`, `lastFrame`, `panelOpen`,
`showGhosts`, `chromeTimer`, `toastTimer`, and the `hud` object.

**There is no reactivity system.** Changes are pushed imperatively: a UI event mutates the
relevant object and (usually) calls `saveSettings()`; the render loop reads those objects
fresh every frame, which is what makes the app feel live without any binding machinery.

### Hooks

Not applicable (no React). The equivalent seams are the two callback properties on
`Instruments` (`onEvent`, `onNote`) and the two on `Transport` (`onChange`, `onCycle`).

### API calls

The frontend makes **no application API calls**. The only `fetch` in browser code is
`HandTracker._firstReachable`, which issues `HEAD` requests purely to test whether a
self-hosted model file exists:

```js
for (const url of urls.slice(0, -1)) {          // note: the LAST url is never probed
  try { const res = await fetch(url, {method:'HEAD'}); if (res.ok) return url; }
  catch { /* try the next one */ }
}
return urls[urls.length - 1];                    // the CDN is the unconditional fallback
```

### Forms

There are no `<form>` elements and no submissions. All inputs are live controls that take
effect on `input`/`change` with no confirm step:

- 4 `<select>` (root, scale, octave, range)
- 4 `<input type="color">` (palette)
- 9 `<input type="range">` (camera opacity, reactivity, attack, release, brightness,
  resonance, reverb, echo, volume, BPM — 10 counting BPM)
- 13 `<input type="checkbox">` styled as switches
- 14 `<button>` acting as toggles/segments/actions

### Validation

Validation is **structural rather than logical** — the code relies on constrained inputs
instead of validating them:

- `min`/`max` on every range input; `+e.target.value / 100` cannot escape 0–1.
- `<select>` options are generated from the same data structures the code indexes
  (`NOTE_NAMES`, `SCALES`, and hard-coded octave/range lists), so a `<select>` value is
  always a valid key.
- `SCALES[scaleId] || SCALES.major` in `buildLadder` is the one explicit fallback.
- `clamp()` appears in `audio.js` (module-private) and `hands.js` (module-private) and
  guards velocity, pan, gain, cutoff and pinch amount.
- `Math.min/Math.max` clamps index lookups in `_keys` (key index) and `keyboardNote`
  (ladder index).
- `toHex()` in `main.js` normalises 3-digit hex to 6-digit and returns `#000000` for
  anything non-hex, because `<input type="color">` rejects short or malformed values.
- `hexToRgb` returns mid-grey `{128,128,128}` when `parseInt` yields `NaN`.

There is **no validation of the `localStorage` blob's shape** beyond `try/catch` around
`JSON.parse` — a hand-edited value with the wrong types would be `Object.assign`-ed
straight into `state`, `visuals.opts` and `engine.params`. See §19.

### Authentication flow

None. The only gate is the browser's own camera-permission prompt, and the app is fully
usable if it is denied.

### Routing

None. `setMode(mode)` and the panel tab handler are the only "navigation":

```js
function setMode(mode) {
  instruments.setMode(mode);                     // releases all notes, swaps zones
  $$('#modes .chip').forEach(c => c.classList.toggle('is-active', c.dataset.mode === mode));
  toast(blurb[mode] || mode);                    // a one-line how-to-play hint
  saveSettings();
}
```

### UI structure

```
#app  (position:fixed; inset:0; overflow:hidden)
├── #cam        hidden 1×1 video (the tracker's input, never shown)
├── #stage      the canvas — 100 % of #app, drawn at devicePixelRatio (capped at 2)
├── .topbar     brand · mode nav · [mute][fullscreen][settings]
├── .hud        note · gesture · hands · fps
├── .rec-flag   centred under the top bar while recording
├── .panel      grip · tabs · body(4 panes)
├── .overlay    hero mark · title · tagline · pills · 2 buttons · hint
└── .toast      bottom-centre
```

### How data moves through the frontend

There are three distinct data paths, and they never cross:

**Path 1 — Settings (DOM → state → storage)**

```
user drags #rngReverb
  → 'input' event
  → bindRange callback: engine.set('reverb', value/100)
      → engine.params.reverb = v
      → reverbSend.gain.setTargetAtTime(v, now, 0.05)     ← audible immediately
  → saveSettings()
      → JSON.stringify({state, theme, bgStyle, reactivity, visuals, audio, bpm, mode})
      → localStorage.setItem('airpiano.settings.v1', …)
```

**Path 2 — Performance (camera → sound + pixels), 60×/second**

```
camera frame
  → tracker.detect(now)              → Hand[] (normalised, mirrored, with velocities)
  → instruments.update(hands,dt,now) → engine.noteOn/pluck/drum   (SOUND)
                                     → visuals.flash/burst/ripple (QUEUED VISUALS)
                                     → onEvent → transport.capture (MAYBE RECORDED)
                                     → onNote  → hud.note/hud.gesture (TEXT)
  → transport.update(now,dt)         → metronome click, arpTick, loop playEvent, ghosts
  → engine.level()/waveform()/spectrum()   ← analyser reads back the sound just made
  → visuals.render({...})            → one full canvas repaint
  → (twice a second) HUD text nodes updated
```

Note the elegant loop closure: sound produced in step 3 is *measured* in step 5 and
*drives the visuals* in step 6 — within the same frame.

**Path 3 — Capture (audio graph / canvas → file)**

```
#btnClip  → clip.start()  → MediaRecorder(engine.streamDest.stream)
          → …user plays…  → ondataavailable pushes Blob chunks
          → clip.stop()   → Blob → download() → <a download>.click()

#btnPoster→ visuals.poster(caption) → offscreen canvas: drawImage(stage) + caption bar
          → canvas.toBlob('image/png') → download()
```

---

## 7. Backend

**This project has no backend.** There is no server process, no routes, no controllers, no
services layer in the HTTP sense, no middleware, no authentication, no authorization, no
server-side validation, no server-side logging, and no background workers.

To keep this section honest rather than empty, here is the mapping between conventional
backend concepts and their actual counterparts in Air Piano:

| Backend concept | Air Piano equivalent | File |
|---|---|---|
| HTTP server | `npx serve@14` (dev only) or any static host | `package.json` |
| Router | `Instruments.update()`'s `switch (this.mode)` | `js/instruments.js:60` |
| Controllers | `_keys`, `_harp`, `_theremin`, `_drums` | `js/instruments.js` |
| Service layer | `AudioEngine`, `Transport`, `Visuals`, `ThemeManager` | `js/audio.js`, `js/loop.js`, … |
| Domain/business logic | `js/music.js` (pure) + the mode handlers | |
| Middleware | `wireUI()` event listeners; `bindSwitch`/`bindRange` | `js/main.js` |
| Auth / authz | none (browser camera permission is the only gate) | |
| Validation | input `min`/`max` + `clamp()` helpers | |
| Error handling | `try/catch` in `begin`, `loadModel`, `openCamera`, storage, `Voice.release` | |
| Logging | `console.warn` (1 call), `console.error` (1 call), `toast()` for users | `js/main.js` |
| Background processes | the `requestAnimationFrame` loop + Web Audio's own thread | `js/main.js` |
| Persistence | `localStorage` | `js/main.js` |

**Every HTTP request the app can make is listed in Section 13.** There are no application
endpoints to document because none exist.

### The one server-ish concern: static file serving

For the app to work when deployed, the host must:

1. Serve `index.html`, `css/`, `js/` (and optionally `vendor/`, `models/`) as static files.
2. Serve `.js` and `.mjs` with a JavaScript MIME type — **native ES modules are rejected by
   the browser if the `Content-Type` is wrong.** `serve@14` does this correctly.
3. Serve over `https://` (or `localhost`), or `getUserMedia` will refuse. `main.js`
   detects this at init and rewrites `#startHint` accordingly:
   ```js
   if (!window.isSecureContext && location.hostname !== 'localhost') {
     $('#startHint').textContent = 'Cameras need https:// — …';
   }
   ```
4. If self-hosting the model, serve `.task` and `.wasm` files without mangling them
   (some hosts need an explicit MIME mapping for `.task`).

---

## 8. Database

**There is no database.** No SQL, no NoSQL, no ORM, no migrations, no seed data, no
schema files, no connection strings.

### The only persistent store: `localStorage`

- **Key:** `airpiano.settings.v1` (the constant `STORE_KEY` in `js/main.js:16`)
- **Value:** one JSON object, roughly 600–900 bytes
- **Written by:** `saveSettings()` — called from ~30 places (every `bindSwitch`, every
  `bindRange`, `setTheme`, `setMode`, the two non-bound sliders, the bg-style buttons and
  the select handlers)
- **Read by:** `loadSettings()` — called exactly once, from `init()`
- **Cleared by:** nothing in the app. There is no "reset settings" button; a user must
  clear site data manually.

### The stored "schema"

```jsonc
{
  "state": {                       // subset of the in-memory state object
    "root":       0,               // integer 0–11, index into NOTE_NAMES
    "scale":      "pentatonic",    // key of SCALES
    "octave":     4,               // integer 2–6
    "range":      10,              // 7 | 10 | 14 | 18 | 24 — how many ladder notes
    "wave":       "sawtooth",      // sine|triangle|square|sawtooth|super
    "gestureWave": true,           // do fingers override `wave`?
    "chords":     false,
    "arp":        false,
    "quantize":   false
  },
  "theme": {                       // the WHOLE ThemeManager.theme object, incl. derived ink
    "id": "midnight", "name": "Midnight", "tone": "dark",
    "a": "#120b2e", "b": "#2b0f4d",
    "accent": "#ff7a45", "accent2": "#3ddad7",
    "ink": "#ffffff"
  },
  "bgStyle":    "aurora",          // aurora|gradient|stars|grid|solid
  "reactivity": 0.7,               // 0–1
  "visuals": {                     // === visuals.opts, verbatim
    "camOpacity": 0.62, "skeleton": true, "trails": true,
    "wave": true, "spectrum": true, "showCam": true, "mirror": true
  },
  "audio": {                       // === engine.params, verbatim
    "wave": "sawtooth", "attack": 0.006, "release": 0.34,
    "cutoff": 0.62, "resonance": 0.22, "reverb": 0.34,
    "delay": 0.22, "volume": 0.8, "glide": 0.045
  },
  "bpm":  96,                      // integer 50–180
  "mode": "keys"                   // keys|harp|theremin|drums
}
```

**Explicitly NOT persisted:** `state.palette` (recomputed from `theme` by `setTheme`),
`state.keyboardInput`, `transport.metronome`, `showGhosts` (the ghost-hands toggle),
`transport.events` (the recorded loop), the mute state, and the panel open/tab state.
Several of those are toggles the user *can* flip in the panel, so they silently reset on
reload — see §23.

### Primary keys, foreign keys, relationships, indexes, constraints

Not applicable. The single stored object has no identity, no relations and no constraints
beyond what `applySaved`'s guards enforce at read time.

### Migrations

There is no migration mechanism, but the key name embeds a **version tag**: `…settings.v1`.
The intended (though never exercised) strategy is clearly to bump to `v2`, which orphans
old data rather than migrating it. Because `applySaved` guards every branch and
`loadSettings` swallows parse errors, a shape change would degrade to defaults rather than
crash — but individual mistyped fields *would* be assigned blindly.

### Seed data

None at runtime. The nearest equivalents are the constant tables that ship in code:

| Constant | File | Size | Role |
|---|---|---|---|
| `NOTE_NAMES` | `music.js` | 12 | pitch-class names, sharp spelling (`C♯`, U+266F) |
| `SCALES` | `music.js` | 12 | scale id → `{label, steps[]}` |
| `KEY_ROWS` / `KEY_MAP` | `music.js` | 3×8 → 24 | `KeyboardEvent.code` → ladder index |
| `DRUM_PADS` | `music.js` | 4 | pad names (**unused**, see §23) |
| `THEMES` | `themes.js` | 12 | colour presets |
| `BG_STYLES` | `themes.js` | 5 | background style ids (**unused**, see §23) |
| `BONES` | `hands.js` | 21 | landmark index pairs for skeleton drawing |
| `TIP`/`PIP`/`MCP` | `hands.js` | 5 each | MediaPipe landmark indices per finger |
| `GESTURE_NAMES` / `GESTURE_WAVES` | `hands.js` | 6 each | finger count → name / waveform |
| `WAVES` | `audio.js` | 4 | valid `OscillatorNode.type` values |

### Queries / ORM

Not applicable. The only "query" is `localStorage.getItem`.

### ER-style diagram (of the in-memory object graph, since there is no DB)

```
                    ┌──────────────────┐
                    │  state (plain)   │  ← the single shared settings object
                    │  root, scale,    │
                    │  octave, range,  │
                    │  wave, chords,   │
                    │  arp, quantize,  │
                    │  palette, …      │
                    └────────▲─────────┘
                             │ read every frame (by reference, never copied)
      ┌──────────────────────┼───────────────────────┐
      │                      │                       │
┌─────┴──────┐     ┌─────────┴────────┐      ┌───────┴───────┐
│AudioEngine │◄────│   Instruments    │─────►│    Visuals    │
│ params{}   │     │  mode, ladder[], │      │  opts{},      │
│ voices Map │     │  zones{},        │      │  particles[], │
│ ctx, nodes │     │  active Map,     │      │  ripples[],   │
└─────▲──────┘     │  lastX Map,      │      │  trails Map,  │
      │            │  arpPool Set,    │      │  flashes Map  │
      │            │  padCooldown[4]  │      └───────▲───────┘
      │            └───┬────────────▲─┘              │
      │                │            │                │ themes
      │        onEvent │            │ arpTick        │
      │                ▼            │ playEvent      │
      │        ┌───────────────┐    │        ┌───────┴────────┐
      └────────│   Transport   │────┘        │  ThemeManager  │
   engine ref  │ bpm,bars,pos, │             │ theme{}, style,│
               │ events[≤400], │             │ reactivity,    │
               │ ghosts[≤60]   │             │ blobs[], stars │
               └───────┬───────┘             └────────────────┘
                       │ engine.streamDest
               ┌───────▼───────┐
               │ ClipRecorder  │
               │ chunks[]      │
               └───────────────┘

  Cardinality notes:
    AudioEngine 1 ──< Voice *          (Map keyed by caller-owned id string)
    Instruments 1 ──< active entry *   (Map keyed by the same id strings)
    Transport   1 ──< event *          (array, FIFO-capped at 400)
    Transport   1 ──< ghost *          (array, capped at 60, age-expired at 1 s)
    Visuals     1 ──< particle *       (array, capped at 700)
    Visuals     1 ──< ripple *         (array, capped at 90)
    Visuals     1 ──< trail *          (Map key → ≤22 points, age-expired at 0.55 s)
```

---

## 9. Authentication & Authorization

**Air Piano has no authentication or authorization system whatsoever.** Verified by
inspection of all 4 011 lines: there is no login form, no signup, no session, no token, no
JWT, no cookie read or write, no OAuth, no role, no permission model, no protected route,
no logout, and no expiry logic.

This is a correct design outcome, not an omission: the app has no server, no user data, no
multi-user state and nothing to protect. There is no account to attach to a performance.

### The only permission in the system

The **browser camera permission**, requested implicitly by
`navigator.mediaDevices.getUserMedia` inside `HandTracker.openCamera`. Its handling is the
closest thing to an auth flow, and it is genuinely well done:

```js
try {
  this.stream = await navigator.mediaDevices.getUserMedia({
    audio: false,                                    // ← microphone is NEVER requested
    video: { facingMode: 'user', width: {ideal:1280}, height: {ideal:720} }
  });
} catch (err) {
  const map = {
    NotAllowedError:  'Camera permission was denied. Allow it in the address bar, or switch to keyboard mode.',
    NotFoundError:    'No camera found on this device. Keyboard mode still works.',
    NotReadableError: 'The camera is busy in another app. Close it and try again.',
    SecurityError:    'Cameras need a secure page (https:// or localhost).'
  };
  throw new Error(map[err.name] || ('Camera error: ' + err.message));
}
```

Four named `DOMException` types are translated into plain-English, actionable messages;
anything else falls through with the raw message appended. The thrown error is caught in
`begin()`, which puts the text into `#startHint` (tinted `var(--accent)`) and a 5-second
toast, re-enables the start button and leaves the user on the splash screen to retry or
choose keyboard mode.

**Note the absence of a permission pre-check:** the app never calls
`navigator.permissions.query({name:'camera'})`. It asks and handles the answer.

### Related, not-quite-auth mechanisms

| Mechanism | Where | What it actually does |
|---|---|---|
| Secure-context check | `main.js:586` | `if (!window.isSecureContext && location.hostname !== 'localhost')` → rewrites the start hint *before* the user tries. Purely advisory; it does not disable the button |
| Autoplay gate | `AudioEngine.start()` / `resume()` | The `AudioContext` is created only inside a user-gesture handler; `resume()` is wrapped in `try/catch` with the comment `/* user gesture still pending */` |
| Fullscreen gesture requirement | `toggleFullscreen()` | `requestFullscreen()` `.catch(() => {})` — a rejected fullscreen request is silently ignored |
| Camera track shutdown | `HandTracker.stop()` | Would stop all tracks and release the camera indicator — **but this method is never called anywhere** (see §23) |

### Sessions, tokens, cookies

None. `document.cookie` never appears in the codebase. `localStorage` holds settings only —
no identifier, no timestamp, no fingerprint, nothing that could identify a user or a device.

### Roles, permissions, protected routes

None exist. Every control is available to every visitor at all times. The only thing that
is ever disabled is the start button, and only for the duration of the `begin()` await
chain (`btn.disabled = true` … re-enabled in the `catch`).

### Logout / expiration

Not applicable. The nearest analogue is closing the tab, which stops the `MediaStream`
(browser-managed), tears down the `AudioContext`, and discards all in-memory state
including any recorded loop.

---

## 10. Complete Feature-by-Feature Explanation

---

### Feature: Keys mode (the default instrument)

**1. What it does.** The bottom 38 % of the screen becomes a horizontal keyboard of *n*
keys (*n* = `state.range`, default 10). Dropping any extended fingertip below the strike
line sounds the key under it; lifting or moving off releases it. All ten fingers of both
hands are independent simultaneous voices.

**2. Why it exists.** It is the most literal and most immediately understandable
translation of "play music in mid-air", and it is the mode the start toast points you at.

**3. User flow.** Start → raise a hand → the skeleton appears with a gesture badge → move a
fingertip below the accent line → the key glows, particles burst, a ripple expands, the HUD
shows the note name and gesture → lift to release.

**4. Frontend files.** `index.html` (mode chip `data-mode="keys"`), `css/style.css`
(`.chip.is-active`), `js/visuals.js` (`_zones` keys branch — the strip, the per-key
rectangles, the glow, the labels), `js/main.js` (`setMode`, HUD).

**5. Backend files.** None. Logic lives in `js/instruments.js` (`_keys`, `_zones`),
`js/audio.js` (`noteOn`, `Voice`), `js/music.js` (`buildLadder`, `chordFromLadder`,
`midiToName`).

**6. Database tables.** None.

**7. APIs.** None.

**8. External services.** MediaPipe (for the hand data only).

**9. Important functions.** `Instruments._keys`, `Instruments._zones`,
`AudioEngine.noteOn`, `Voice` constructor, `Voice.setVibrato`, `Voice.setBrightness`,
`Visuals._zones`, `Visuals.flash/burst/ripple`.

**10. Step-by-step execution flow.**

```
instruments.update(hands, dt, now)  →  _keys(hands, now)

for each hand:
  if hand.count === 0 → skip entirely            ← a FIST mutes that hand
  for each tip f in 0..4:
    if !tip.up            → skip                 ← curled fingers don't play
    if tip.y < 0.62       → skip                 ← above the strike line
    idx = clamp(floor(tip.x * keys.length), 0, keys.length-1)
    id  = `${hand.label}${hand.index}-${f}`      ← e.g. "Right0-1"
    held.add(id)

    IF already sounding on this same key:
        update cur.x/cur.y
        voice.setVibrato(hand.pinch ? hand.pinchAmount * 0.55 : 0)
        voice.setBrightness((1 - (tip.y-0.62)/(1-0.62)) * 0.22)   ← higher finger = brighter
        return                                   ← NO retrigger; expression only

    ELSE:
        if a voice exists on a different key → _off(id) first    ← legato slide = retrigger
        velocity = 0.55 + min(0.45, |tip.vy| * 0.5)              ← faster drop = louder
        wave     = state.gestureWave ? hand.wave : state.wave    ← finger count picks timbre
        notes    = state.chords ? chordFromLadder(ladder, idx, 3) : [key.midi]

        IF state.arp:  notes.forEach(n => arpPool.add(n))        ← arp swallows the note
        ELSE:          notes.forEach((midi,k) =>
                         engine.noteOn(k===0 ? id : `${id}+${k}`, midi, {
                           velocity: velocity * (k===0 ? 1 : 0.6),   ← chord tones quieter
                           wave,
                           pan: (tip.x - 0.5) * 1.2                  ← pan follows the finger
                         }))

        active.set(id, {keyIndex, midi, notes, started, x, y, wave, velocity})
        visuals.flash('key'+idx, 1)
        visuals.burst(tip.x, tip.y, palette.accent, 16, velocity)
        visuals.ripple(tip.x, tip.y, palette.accent2, velocity)
        onNote(midiToName(key.midi), hand.gesture)    → HUD
        emit({kind:'note', midi, notes, vel, wave, x, y, dur:0.5, id})  → transport.capture

after the hand loop:
  for every active id that is NOT kb-/loop-/th- prefixed and NOT in `held` → _off(id)
  if held is empty → arpPool.clear()             ← releasing everything stops the arp
```

**11. Error handling.** `engine.noteOn` returns early if `!this.ready`, so notes before
audio start are silently dropped. `Voice.release` wraps `osc.stop()` in `try/catch`
(`/* already stopped */`).

**12. Edge cases handled.**
- Fist (count 0) mutes a hand without releasing the other hand's notes.
- Sliding along the keys retriggers rather than gliding (`_off` then `noteOn`), which is
  what a keyboard should do.
- Hands disappearing mid-note are cleaned up by the `live` set check in `update()`.
- Tab hidden → `visibilitychange` → `releaseAll()` prevents stuck notes.
- Chord voices use suffixed ids (`id+1`, `id+2`) so `_off` can release all three.

**13. Design decisions.**
- `STRIKE_LINE = 0.62` is a module constant, not configurable — the strip is always the
  bottom 38 %.
- Velocity comes from *vertical* tip speed only, matching the "drop onto a key" metaphor.
- Expression (vibrato/brightness) is applied continuously to a sustained voice, so a held
  note stays alive rather than being a fire-and-forget sample.

---

### Feature: Harp mode

**1. What it does.** *n* vertical strings span the screen (one per ladder note). Moving a
fingertip horizontally across a string plucks it; the sweep speed sets the velocity, and
the string visibly wobbles.

**2. Why it exists.** It provides a fundamentally different gesture vocabulary — sweeping
rather than pressing — and a one-shot, decaying sound instead of a sustained one.

**3. User flow.** Press `2` (or the 🎻 chip) → strings appear → sweep a hand sideways →
each string crossed plucks, glows and wobbles.

**4/5. Files.** `js/instruments.js` (`_harp`, `_zones` harp branch), `js/audio.js`
(`pluck`), `js/visuals.js` (`_zones` harp branch — the wobble maths).

**9. Important functions.** `Instruments._harp`, `AudioEngine.pluck`.

**10. Step-by-step.**

```
for each hand (skip if count === 0):
  for each extended tip:
    key  = `${hand.label}${hand.index}-${f}`
    prev = lastX.get(key);  lastX.set(key, tip.x)
    if prev == null → return                   ← first frame just seeds the position
    speed = |tip.x - prev|
    if speed < 0.004 → return                  ← deadzone kills jitter-plucking
    [lo, hi] = [min(prev,tip.x), max(prev,tip.x)]
    for each string s at x:
      if s.x < lo or s.x > hi → skip           ← only strings CROSSED this frame
      vel = min(1, 0.35 + speed*14)
      engine.pluck(s.midi, vel, (s.x-0.5)*1.4) ← pan by string position
      visuals.flash('str'+i, 1)
      visuals.burst(s.x, tip.y, accent2, 10, vel)
      onNote(...) ; emit({kind:'pluck', midi, vel, x:s.x, y:tip.y})
```

`AudioEngine.pluck` builds a fresh, self-terminating graph per pluck:

- `triangle` oscillator at the fundamental + `sine` at `freq * 2.005` (a deliberately
  detuned octave for beating/shimmer)
- a lowpass "body" filter that starts at `cutoffHz(+0.18)` and
  `exponentialRampToValueAtTime(max(220, freq*1.6))` over 70 % of the duration — the
  classic "string darkening as it decays"
- `Q = 1 + resonance * 6`
- gain: 0.0001 → `0.34*velocity` in 6 ms → 0.0001 over `dur` (1.5–2.0 s, randomised)
- a **bandpass-filtered noise transient** at `freq*2`, `Q=1.4`, decaying in 90 ms — the
  pick attack
- all of it through a panner into the bus, plus full-level reverb and delay sends
- every node is `stop()`-ed at a fixed time, so nothing leaks

**11/12. Edge cases.** The `speed < 0.004` deadzone prevents tracking jitter from
machine-gunning the strings. `prev == null` on the first frame prevents a phantom sweep
across the whole screen when a hand is first detected. `lastX` is cleared by `releaseAll()`
(which `setMode` calls), so switching modes and back does not produce a spurious sweep.

**13. Design decisions.** Harp notes are **not** sustained voices — they are fire-and-forget
graphs, so there is no `active` bookkeeping and no note-off. This is why the harp is
unaffected by the release slider.

---

### Feature: Theremin mode

**1. What it does.** No keys at all. Each hand's palm centre becomes a continuous
controller: x → pitch, y → volume (inverted: up is loud), pinch → vibrato. Each hand is a
separate voice.

**2. Why it exists.** It is the expressive, continuous counterpart to the discrete Keys
mode, and it is where scale-snapping is most impressive — you glide, and it stays in key.

**4/5. Files.** `js/instruments.js` (`_theremin`), `js/audio.js` (`noteOn`, `noteBend`,
`Voice.glideTo/setGain/setVibrato/setBrightness`), `js/visuals.js` (`_zones` theremin
branch — the 8×5 grid and the two axis labels).

**10. Step-by-step.**

```
for each hand:
  id = `th-${hand.label}`                      ← ONE voice per hand, keyed by handedness
  if hand.count === 0 → _off(id); continue     ← fist silences this hand

  lo = ladder[0]; hi = ladder[last]
  midi = lo + hand.palm.x * (hi - lo)          ← linear map across the ladder's SPAN
  if state.quantize OR state.scale !== 'chromatic':
      midi = the ladder note minimising |n - midi|      ← snap (an inline reduce)

  gain = (1 - clamp(palm.y,0,1))^1.35 * 1.25   ← up = loud, with a curve
  wave = state.gestureWave ? hand.wave : state.wave

  if the voice is not yet on:
      engine.noteOn(id, midi, {velocity:0.9, wave, pan:(palm.x-0.5)*1.2})
      active.set(id, {midi, x, y})
      emit({kind:'note', midi, notes:[midi], vel:0.8, wave, x, y, dur:0.6, id})

  engine.noteBend(id, midi, gain)              ← glideTo + setGain on the LIVE voice
  voice.setVibrato(hand.pinch ? hand.pinchAmount : hand.spread * 0.12)
  voice.setBrightness((1 - palm.y) * 0.28)
  if the snapped note CHANGED:
      visuals.ripple(palm.x, palm.y, accent, 0.5)
      onNote(midiToName(midi), hand.gesture)   ← HUD only updates on note change

after: any `th-` id whose hand vanished → _off(id)
```

**12. Edge cases.**
- Because the voice id is `th-Left` / `th-Right` (handedness, not index), a hand that
  briefly loses tracking and is re-acquired **keeps the same voice** and glides rather than
  retriggering. This is why theremin ids deliberately omit `hand.index`.
- Only the *first* frame emits a loop event; continuous bends are **not** recorded. A
  looped theremin gesture therefore replays as a single static note of `dur: 0.6`.
- `state.quantize` is the *loop* quantise toggle being reused for pitch snapping — one
  checkbox with two effects (see §23 and §24).

**13. Design decisions.** Pitch spans `ladder[0] … ladder[last]` — so the *range* setting
changes not just how many notes exist but how wide the theremin's pitch sweep is.

---

### Feature: Drums mode

**1. What it does.** The screen is quartered into four pads — KICK (top-left), SNARE
(top-right), HAT (bottom-left), CLAP (bottom-right). A fast downward move of a hand's
leading fingertip into a quadrant fires that pad; strike velocity comes from actual hand
speed.

**4/5. Files.** `js/instruments.js` (`_drums`), `js/audio.js` (`drum`), `js/visuals.js`
(`_zones` drums branch).

**10. Step-by-step.**

```
per frame, first: padCooldown[i] -= dt  (floored at 0)

for each hand:
  tip = hand.tips[1].up ? hand.tips[1] : hand.tips[2]   ← index finger, else middle
  if tip.vy < 0.9 → skip                                ← vy>0 is DOWNWARD (y grows down)
  pad = (tip.y > 0.5 ? 2 : 0) + (tip.x > 0.5 ? 1 : 0)   ← 0 TL, 1 TR, 2 BL, 3 BR
  if padCooldown[pad] > 0 → skip                        ← 130 ms debounce per pad
  padCooldown[pad] = 0.13
  vel = min(1.35, 0.45 + vy*0.4)
  engine.drum(['kick','snare','hat','clap'][pad], vel)
  flash / burst(22 particles) / ripple / onNote / emit({kind:'drum', pad, vel, x, y})
```

**The four drum voices** (`AudioEngine.drum`), all synthesised from scratch:

| Pad | Synthesis | FX send |
|---|---|---|
| **kick** | sine, `148 Hz → 42 Hz` exponential over 130 ms; gain `0.9·v → 0` over 420 ms; panned −0.05 | 0.25× (dry-ish) |
| **snare** | bandpass noise @1900 Hz `Q 0.7` (`0.5·v`, 190 ms) + triangle @184 Hz (`0.32·v`, 110 ms); panned +0.06 | 0.75× |
| **hat** | highpass noise @7600 Hz, `0.28·v`, 70 ms; panned +0.3 | 0.5× |
| **clap** | **three** bandpass noise bursts @1150 Hz `Q 1.1`, staggered 14 ms apart, each `0.34·v` decaying in 140 ms; panned −0.28 | 0.9× |

Velocity is clamped to `[0.15, 1.4]` inside `drum()` regardless of what the caller passes.

**12. Edge cases.** The per-pad cooldown array (not a global one) means you can hit two
pads simultaneously with two hands. The `tips[1] || tips[2]` fallback means a hand with a
curled index finger still plays. `vy` is in *normalised units per second*, so the 0.9
threshold is resolution-independent but **distance-dependent** — a hand far from the camera
covers less normalised distance and must move faster to trigger.

**13. Design decisions.** Drums bypass the scale entirely (no ladder involvement), and the
reverb/delay send scale differs per pad so the kick stays tight while the clap washes out.

---

### Feature: Gesture waveform morphing

**1/2. What & why.** Finger count selects the oscillator waveform, so timbre becomes
something you *perform* rather than something you set in a menu.

**3. User flow.** Hold a note with one finger (sine) → extend more fingers → the *next*
note you play uses the new waveform.

**4/5/9. Files & functions.** `hands.js` `_readHand` (finger-extension test → `count` →
`GESTURE_WAVES[count]`), `instruments.js` (`const wave = this.state.gestureWave ? hand.wave
: this.state.wave`), `audio.js` `Voice` constructor.

**10. How finger extension is decided** (`hands.js:203-213`) — the subtle part:

```js
for (let f = 0; f < 5; f++) {
  if (f === 0) {
    // THUMB: compare tip(4)→pinky-MCP(17) against IP(3)→pinky-MCP(17)
    const ref = pts[17];
    fingersUp.push(dist(pts[4], ref) > dist(pts[3], ref) * 1.12);
  } else {
    // OTHERS: tip further from the wrist than its PIP joint → extended
    fingersUp.push(dist(pts[TIP[f]], wrist) > dist(pts[PIP[f]], wrist) * 1.08);
  }
}
```

Both tests are **ratios of distances**, which makes them invariant to hand size, camera
distance and hand rotation — far more robust than the common "tip.y < pip.y" test that
breaks the moment you rotate your hand. The thumb needs its own rule because it folds
*across* the palm rather than curling toward the wrist.

**Mapping** (`GESTURE_WAVES`, index = finger count):

| Count | Name | Wave | Voice construction |
|---|---|---|---|
| 0 | Fist | `sine` | — (fist mutes; the wave is never used) |
| 1 | Point | `sine` | 2 oscillators, ±7 cents |
| 2 | Peace | `triangle` | 2 oscillators, ±7 cents |
| 3 | Three | `square` | 2 oscillators, ±7 cents |
| 4 | Four | `sawtooth` | 2 oscillators, ±7 cents |
| 5 | Open | `super` | **4** sawtooths at ±24 and ±9.6 cents (`spread = [-1,-0.4,0.4,1]`) |

`Voice` normalises the peak by `0.3 / sqrt(oscCount)`, so a 4-oscillator supersaw is not
twice as loud as a 2-oscillator note.

**12. Edge case — the README's one overstatement.** The README says finger count reshapes
the waveform *"while a note is sounding"*. In the code, `wave` is read only in the `Voice`
**constructor**; there is no method to change an existing voice's oscillator type. Changing
finger count therefore affects the *next* note, not the currently sounding one. (What
genuinely does change live on a sounding voice: vibrato, brightness, pitch and gain.)

---

### Feature: Pinch (vibrato / expression)

**1. What it does.** Bringing thumb and index fingertip together adds vibrato, with depth
proportional to how closed the pinch is.

**9/10. How it works.**

```js
// hands.js — normalised by hand size, so it works at any camera distance
const pinchDist   = dist(pts[4], pts[8]) / size;          // size = |wrist → middle-MCP|
const pinch       = pinchDist < 0.55;                      // boolean gate
const pinchAmount = clamp(1 - (pinchDist - 0.3) / 0.7, 0, 1);   // 1.0 at ≤0.3, 0 at ≥1.0
```

```js
// audio.js — the LFO is wired to oscillator DETUNE, not frequency
this.lfo = ctx.createOscillator();  this.lfo.frequency.value = 5.4;   // Hz
this.lfoGain = ctx.createGain();    this.lfoGain.gain.value = 0;
this.lfo.connect(this.lfoGain);
for (const o of this.oscs) this.lfoGain.connect(o.detune);

setVibrato(depth) {                                   // depth 0–1
  this.lfoGain.gain.setTargetAtTime(depth * 42, this.engine.now, 0.08);   // ±42 cents max
}
```

Depth applied per mode: **keys** `pinchAmount * 0.55` (max ±23 cents); **theremin**
`pinchAmount` when pinching, otherwise `hand.spread * 0.12` — so an open hand in theremin
mode gets a subtle shimmer even without pinching.

**Visual feedback:** `Visuals._skeleton` draws a pulsing circle at the thumb/index midpoint
whenever `hand.pinch` is true, with radius `14 + sin(performance.now()/90)*3`.

**12. Note.** The README lists pinch as "Vibrato / pitch bend". Only vibrato is implemented;
there is no separate pitch-bend path.

---

### Feature: Scale locking ("never a wrong note")

**1/2. What & why.** Every pitch the app can produce comes from one array — the *ladder* —
so it is structurally impossible to play a note outside the chosen key and scale.

**9/10. The ladder** (`music.js:41`):

```js
export function buildLadder(root, scaleId, octave, count) {
  const steps = (SCALES[scaleId] || SCALES.major).steps;
  const base  = 12 * (octave + 1) + root;      // MIDI: octave 4 → base 60 (+root) = C4
  const out = [];
  for (let i = 0; i < count; i++) {
    const oct = Math.floor(i / steps.length);  // how many times we've wrapped
    out.push(base + steps[i % steps.length] + 12 * oct);
  }
  return out;
}
```

Worked example — the **defaults** (root 0 = C, `pentatonic`, octave 4, range 10):

```
steps = [0,2,4,7,9]   base = 12*5 + 0 = 60 (C4)
i=0 → 60+0+0  = 60  C4     i=5 → 60+0+12  = 72  C5
i=1 → 60+2+0  = 62  D4     i=6 → 60+2+12  = 74  D5
i=2 → 60+4+0  = 64  E4     i=7 → 60+4+12  = 76  E5
i=3 → 60+7+0  = 67  G4     i=8 → 60+7+12  = 79  G5
i=4 → 60+9+0  = 69  A4     i=9 → 60+9+12  = 81  A5
```

Everything downstream indexes this array:
- **Keys** — key *i* ⇒ `ladder[i]`
- **Harp** — string *i* ⇒ `ladder[i]`
- **Theremin** — continuous value snapped to the nearest `ladder` entry
- **Keyboard fallback** — `KEY_MAP` value ⇒ `ladder[index]`
- **Chords** — `chordFromLadder(ladder, degree, 3)` takes ladder degrees `d, d+2, d+4`
- **Arpeggiator** — replays MIDI values that came from the ladder

`rebuild()` is called from all four select handlers and from `syncControlsFromState`, so
changing key/scale/octave/range immediately regenerates both the ladder and the zones.

**13. Design decision.** The scale is enforced at the *data* layer rather than by
post-filtering notes, which is why it holds even for continuous input.

---

### Feature: Chord mode

**1. What it does.** With `#tglChords` on, one fingertip plays a three-note diatonic chord
built on that scale degree.

**9/10. `chordFromLadder`** (`music.js:53`):

```js
export function chordFromLadder(ladder, degree, size = 3) {
  const notes = [];
  for (let i = 0; i < size; i++) {
    const idx = degree + i * 2;                         // stack in thirds BY LADDER DEGREE
    notes.push(idx < ladder.length
      ? ladder[idx]
      : ladder[idx % ladder.length] + 12 * Math.floor(idx / ladder.length));  // wrap up an octave
  }
  return notes;
}
```

Because it stacks *ladder degrees* rather than semitones, the chord is automatically
diatonic to whatever scale is loaded — and in a pentatonic scale it produces the
characteristic open, quartal-ish voicings rather than triads. The wrap branch keeps the
chord playable at the very top of the ladder by transposing overflow degrees up an octave.

**Voicing/mixing detail:** the root gets full velocity, upper tones get `velocity * 0.6`,
and they are given suffixed voice ids (`id+1`, `id+2`) so `_off` releases the whole chord.

**Active in:** Keys mode and the keyboard fallback. **Not** in harp, theremin or drums.

---

### Feature: Arpeggiator

**1. What it does.** With `#tglArp` on, notes you would have played are pooled instead, and
the transport plucks one pool member per eighth note in ascending order.

**10. Flow.**

```
_keys(): if state.arp → notes.forEach(n => arpPool.add(n))   ← NO noteOn is issued
Transport.update(): every eighth-note boundary → instruments.arpTick()

arpTick() {
  if (!state.arp || !arpPool.size) return;
  const pool = [...arpPool].sort((a,b) => a-b);      // ascending, deduped by Set
  const midi = pool[this.arpStep % pool.length];
  this.arpStep++;
  engine.pluck(midi, 0.75, 0);                        // plucked, not sustained
  const x = (this.arpStep % 12) / 12;                 // a moving decorative position
  visuals.ripple(x, 0.4, palette.accent2, 0.4);
  emit({kind:'pluck', midi, vel:0.75, x, y:0.4});     // arp notes ARE recordable
}

_keys(): if (!held.size) arpPool.clear();             // release everything → arp stops
```

**12. Edge cases / limitations.**
- The arpeggiator only receives notes from **Keys mode** (`_keys` is the only place that
  writes to `arpPool`). Harp, theremin and drums ignore it entirely.
- Turning the switch off calls `instruments.arpPool.clear()` from `main.js` so a stale pool
  cannot resume later.
- `arpStep` is never reset, so the pattern's phase carries across separate held chords.
- Arp notes use `pluck` and are therefore unaffected by the attack/release sliders.
- The arp runs off the free-running transport clock, which ticks whether or not the loop is
  playing — so the arpeggiator works with the loop station completely stopped.

---

### Feature: Loop station

**1. What it does.** Records every musical event you make, stamped with its position inside
a 4-bar loop, and replays them on every pass of the clock. Optionally quantises to 1/8
notes.

**3. User flow.** Press `0` or ⏺ Record → the button turns red and pulses, a `REC LOOP`
flag appears, and the playhead resets to 0 → play a phrase → press ⏺ again to disarm →
the phrase now loops → `Space` or ▶ toggles playback → ✕ clears.

**4/5. Files.** `js/loop.js` (`Transport`), `js/instruments.js` (`playEvent`, `emit`),
`js/main.js` (three button handlers, `updateLoopInfo`), `js/visuals.js` (`_ghosts`).

**10. Step-by-step.**

*The clock* (`Transport.update`, every frame):

```js
const loop = this.loopMs;                    // 60000/bpm * 4 beats * 4 bars = 10 000 ms @96
this.lastPos = this.pos;
this.pos = (nowMs - this.startMs) % loop;    // free-running, never stops
const wrapped = this.pos < this.lastPos;     // we crossed the loop boundary this frame
```

*Eighth-note grid* (drives metronome + arp):

```js
const eighth = Math.floor(this.pos / (this.beatMs/2));
if (eighth !== this.lastEighth) {
  this.lastEighth = eighth;
  if (eighth % 2 === 0 && this.metronome)                     // every OTHER eighth = a beat
    this.engine.click(eighth % (this.beatsPerBar*2) === 0);   // accent on the downbeat
  this.instruments.arpTick();
}
```

*Recording* (`capture`, called via `instruments.onEvent` for every sound):

```js
capture(evt) {
  if (!this.recording) return;
  let t = this.pos;
  if (this.quantize) {
    const grid = this.beatMs / 2;                     // eighth notes
    t = Math.round(t / grid) * grid % this.loopMs;    // snap, then wrap the last one to 0
  }
  this.events.push({ ...evt, t });
  if (this.events.length > 400) this.events.shift();  // FIFO cap — oldest is dropped
  this.onChange();
}
```

*Playback* — the window-scan, with correct wrap handling:

```js
if (this.playing && this.events.length) {
  const fire = (from, to) => {
    for (const e of this.events)
      if (e.t > from && e.t <= to) { this.instruments.playEvent(e); this.ghosts.push({x:e.x, y:e.y, age:0}); }
  };
  if (wrapped) { fire(this.lastPos, loop); fire(-1, this.pos); this.onCycle(); }
  else           fire(this.lastPos, this.pos);
}
```

The `fire(-1, this.pos)` lower bound is `-1` rather than `0` specifically so an event
stamped exactly at `t === 0` (which quantisation frequently produces) still satisfies
`e.t > from` and fires. This is a genuine, deliberate off-by-one guard.

*Replay* (`Instruments.playEvent`):

- `drum` → `engine.drum(kind, vel*0.9)` + a 0.7-strength pad flash
- `pluck` → `engine.pluck(midi, vel*0.9, pan)`
- otherwise (`note`) → a fresh voice id `loop-<n>` from a module counter, `noteOn` for each
  note in `evt.notes`, then a `setTimeout` of `max(120, evt.dur*1000)` ms to release them
- if `ghost` (default `true`) → `visuals.ripple(evt.x, evt.y, accent2, 0.6, /*ghost*/ true)`

Everything is replayed at **0.85–0.9× the original velocity**, so a loop sits behind the
live performance in the mix rather than competing with it.

*Tempo change without a jump* (`setBpm`):

```js
const frac = this.pos / this.loopMs;      // remember the phase
this.bpm = bpm;
this.pos = frac * this.loopMs;            // same phase, new duration
this.startMs = performance.now() - this.pos;
this.engine.setDelayTime(this.beatMs/1000 * 0.75);   // keep the echo tempo-synced
```

**11. Error handling.** None is needed — every path is arithmetic on in-memory arrays. A
`setTimeout` release that fires after the engine is gone would simply `noteOff` a missing
id, which `AudioEngine.noteOff` handles with an early `return`.

**12. Edge cases.**
- Arming record **resets the playhead to 0 and forces `playing = true`**, so recording
  always starts at the top of the loop.
- Stopping playback (`togglePlay` to false) also disarms recording.
- The 400-event FIFO cap silently drops the *oldest* events during a long dense take.
- Recording is *additive* — arming again layers on top of what is already there. There is
  no undo and no per-layer control.
- Loop events are never persisted; a reload loses them.

**13. Design decisions.** This is an **event looper, not an audio looper** — it stores note
data, so replayed notes obey the *current* synth settings, theme and volume. Changing the
waveform after recording changes only new notes (each event carries its own `wave`), but
changing reverb/echo/brightness/volume affects the loop too.

---

### Feature: Ghost hands

**1. What it does.** Every replayed loop event blooms as a dashed, expanding circle at the
exact screen position where it was originally played.

**10. Flow.**

```
Transport.update → on each fired event: ghosts.push({x, y, age: 0})
                 → every frame: ghost.age += dt; splice out any age > 1
                 → hard cap: keep only the newest 60
main.js frame()  → ghosts: showGhosts ? transport.ghosts : null
Visuals._ghosts  → for each: r = 8 + age*30
                            alpha = max(0, 0.5 - age*0.5)
                            setLineDash([4,4]); stroke a circle in accent2
```

Separately, `playEvent` also fires a **dashed ripple** (`setLineDash([3,5])`, 1 px, 0.3
alpha) via the `ghost` flag on `Visuals.ripple`, so a replayed note reads visually
differently from a live one (2.5 px, solid, 0.75 alpha).

**12. Edge case.** The `#tglGhost` switch controls only whether the *dashed circles* are
drawn (`showGhosts` gates the `ghosts` payload); `playEvent`'s ghost ripple is always
drawn. Also, `showGhosts` is not persisted, so it resets to `true` on reload.

---

### Feature: Clip recorder

**1. What it does.** Records the master audio output — not a microphone — to a downloadable
file.

**10. Flow.**

```
AudioEngine.start(): this.streamDest = ctx.createMediaStreamDestination();
                     this.master.connect(this.streamDest);   ← a TAP on the master bus

#btnClip click → onClip()
  if (!ClipRecorder.supported) → toast and bail          ← `typeof MediaRecorder !== 'undefined'`
  not recording:
    clip.start()
      mimes = ['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus']
      mime  = the first MediaRecorder.isTypeSupported(...) hit, else '' (browser default)
      new MediaRecorder(engine.streamDest.stream, mime ? {mimeType:mime} : undefined)
      ondataavailable → push non-empty chunks
      recorder.start(); recording = true; startedAt = performance.now()
    button → "⏹ Stop clip" + .is-armed;  rec flag → "REC CLIP";  toast
  recording:
    blob = await clip.stop()          ← resolves inside recorder.onstop
    ext  = mp4 ? 'm4a' : ogg ? 'ogg' : 'webm'
    download(blob, `air-piano-${stamp()}.${ext}`)
    toast('Clip saved to your downloads')
```

`stamp()` is `new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)` →
`2026-09-03T14-22-05`, filename-safe on every OS.

**11/12. Edge cases.** `stop()` resolves `null` if not recording; `onClip` then checks
`blob && blob.size` and toasts "Nothing was captured". The mime list is tried in preference
order because Safari supports only `audio/mp4`. Because the tap is **after** the master
gain, muting the app (P) also silences the recording — and because it is *before*
`ctx.destination`, the recording is otherwise bit-identical to what you hear.

**13. Design decision.** Explicitly called out in the README: *"Nothing is re-recorded
through a microphone."*

---

### Feature: Poster export

**1. What it does.** Saves the current canvas frame as a captioned PNG.

**10. Flow.**

```
onPoster()
  caption = `${Capitalised mode} · ${NOTE_NAMES[root]} ${SCALES[scale].label} · ${theme.name || 'Custom'}`
          e.g.  "Keys · C Major pentatonic · Midnight"
  canvas = visuals.poster(caption)
      new offscreen canvas at src.width × src.height (DEVICE pixels, so it is DPR-sized)
      drawImage(stage, 0, 0)
      a bottom gradient scrim: transparent → rgba(0,0,0,.72) over the last 14.4 % of height
      "AIR PIANO" in mix(accent, accent2, 0.5), 700 weight, size = barH*0.4
      the caption in rgba(255,255,255,.8), 400 weight, size = barH*0.28
  canvas.toBlob(blob => download(blob, `air-piano-${stamp()}.png`), 'image/png')
```

**12. Edge cases.** `toBlob` can yield `null` (memory pressure) — handled with
"Could not build the poster". The capture is of the *last rendered frame*, so it includes
the camera image, hands, particles — everything. The canvas is same-origin
(`drawImage(video)` from a `getUserMedia` stream does **not** taint it), so `toBlob`
succeeds. The poster's caption bar uses hard-coded black/white rather than theme ink, so it
stays legible over light palettes.

---

### Feature: Themes, custom palettes and the random generator

**1. What it does.** Twelve presets plus a four-picker custom palette, applied instantly to
every colour in the app — DOM chrome *and* canvas.

**10. Flow.**

```
click a swatch  → setTheme(theme)
edit a picker   → customTheme() → setTheme({id:'custom', name:'Custom', a,b,accent,accent2, tone:undefined})
🎲 button       → setTheme(themes.random())

setTheme(theme):
  applied = themes.apply(theme)
     this.theme = {...this.theme, ...theme}                  ← MERGE, not replace
     light = (theme.tone || (isLight(theme.a) ? 'light':'dark')) === 'light'
     this.theme.ink = light ? '#141018' : '#ffffff'           ← the canvas ink flip
     root.style.setProperty('--bg-a' | '--bg-b' | '--accent' | '--accent-2', …)
     root.dataset.theme = id || 'custom'
     root.dataset.tone  = tone || (isLight(a) ? 'light' : 'dark')
     <meta name="theme-color"> ← theme.a                      ← mobile browser chrome
  state.palette = {a, b, accent, accent2, ink}                ← the canvas's copy
  the four <input type=color> values ← toHex(...)
  markActiveSwatch(); saveSettings()
```

**The ink flip is the subtle part.** CSS handles DOM colours via `:root[data-tone="light"]`,
but the canvas has no CSS. So `state.palette.ink` is threaded into every frame payload and
used by `_zones` (key labels, drum labels, theremin axis text), `_skeleton` (joint dots) and
the readability scrim in `render()`:

```js
const tone = document.documentElement.dataset.tone === 'light';
scrim.addColorStop(0, tone ? 'rgba(255,255,255,.34)' : 'rgba(0,0,0,.38)');
scrim.addColorStop(1, tone ? 'rgba(255,255,255,.3)'  : 'rgba(0,0,0,.42)');
```

**Luminance test** (`isLight`, `themes.js:433`) — the classic Rec.601 weighting:
`(0.299r + 0.587g + 0.114b) > 150`.

**The random generator** (`ThemeManager.random`) picks one hue and derives the rest by
fixed offsets, so results are always harmonious:

```js
const h = Math.random() * 360;
const light = Math.random() < 0.22;          // 22 % chance of a light palette
dark:  a=hsl(h,62,8)   b=hsl(h+34,66,19)   accent=hsl(h+165,92,62)  accent2=hsl(h+232,88,66)
light: a=hsl(h,38,95)  b=hsl(h+24,40,86)   accent=hsl(h+190,72,44)  accent2=hsl(h+320,70,52)
```

A private `hsl(h,s,l)` converts to a **hex string**, because every consumer
(`hexToRgb`, `withAlpha`, `mix`, and `<input type="color">`) requires hex.

**12. Edge case.** `apply()` merges rather than replaces, so a partial theme object (like
`customTheme`'s, which passes `tone: undefined`) inherits leftover fields from the previous
theme — notably `name`, which is why a custom palette derived from a preset may still
report the preset's name in the poster caption until `name:'Custom'` is explicitly set
(which `customTheme` and `random` both do).

---

### Feature: Five audio-reactive backgrounds

**1. What it does.** Five renderers paint underneath the camera, all modulated by the live
audio level and the "Audio reactivity" slider.

**10. Common driver** (`ThemeManager.draw`):

```js
this.t += dt * (0.35 + level * this.reactivity * 1.9);   // TIME ITSELF speeds up with volume
const react = level * this.reactivity;                    // 0–1 intensity term
```

That first line is the trick: rather than merely scaling sizes, loud passages make the
animation **clock faster**, which is why the backgrounds appear to dance rather than pulse.

| Style | Implementation | React affects |
|---|---|---|
| **solid** | Fill `theme.a`, then an accent overlay at `react*0.35` alpha | overlay alpha |
| **gradient** | Radial gradient whose focus orbits on `cos(t*0.16)`/`sin(t*0.208)`; stops: `mix(b, accent, 0.18+react*0.42)` → `b` → `a` | mix amount + radius |
| **aurora** (default) | 5 lazily-created blobs with random position/speed/radius/phase, drawn as radial gradients with `globalCompositeOperation='lighter'`; colour cycle `[b, accent, accent2, b, accent2]` | blob radius ×(0.85+react*0.5) and core alpha |
| **stars** | 150 lazily-created points with depth `z`; drift upward at `dt*z*0.02*(1+react*3)`, wrap at the top with a new random `x`; twinkle `0.55+0.45*sin(t*2+tw)`; near stars use `accent2`, far ones white | drift speed + size |
| **grid** | Retro perspective: horizon at `0.42h`, 22 receding horizontals with `pow(p,2.4)` spacing scrolling on `(t*0.28)%1`, 29 verticals converging on the vanishing point, and a radial "sun" at the horizon | line alpha, sky mix, sun radius |

**12. Edge case.** `blobs` and `stars` are cached geometry. Switching background style in
`main.js` explicitly nulls both (`themes.blobs = null; themes.stars = null;`) so the next
renderer regenerates. `_stars` additionally regenerates when `this.stars.w !== w`, i.e. on
resize.

---

### Feature: Immersive auto-hiding chrome

**1/2. What & why.** The top bar and HUD fade back after five seconds of stillness so the
stage is clean, and return the instant you move — without ever becoming unclickable.

**10. Flow.**

```js
['pointermove','pointerdown','touchstart'].forEach(ev =>
  window.addEventListener(ev, wakeChrome, { passive: true }));

function wakeChrome() {
  $('#topbar').classList.remove('is-hidden');
  $('#hud').classList.remove('is-hidden');
  clearTimeout(chromeTimer);
  chromeTimer = setTimeout(() => {
    if (panelOpen || !running) return;        // never hide while the panel is open or pre-start
    $('#topbar').classList.add('is-hidden');
    $('#hud').classList.add('is-hidden');
  }, 5000);
}
```

```css
.topbar.is-hidden { opacity: .14; }                 /* NOT display:none, NOT pointer-events:none */
.topbar.is-hidden:hover,
.topbar.is-hidden:focus-within { opacity: 1; }      /* hover or keyboard focus brings it home */
.hud.is-hidden { opacity: 0; }                      /* the HUD is non-interactive anyway */
```

**13. Design decision (documented in a code comment).** The bar fades to 14 % opacity
rather than disappearing, and keeps `pointer-events`, so *nothing ever becomes
unreachable*. `:focus-within` means keyboard users get it back by tabbing.

---

### Feature: Keyboard fallback

**1. What it does.** Three keyboard rows play ladder notes with no camera at all.

**10. Flow.**

```
music.js: KEY_ROWS = [ Z X C V B N M ,  |  A S D F G H J K  |  Q W E R T Y U I ]
          KEY_MAP  = code → r*8 + i    (24 entries, values 0–23)

main.js onKeyDown:
  early-outs on e.repeat / metaKey / ctrlKey / altKey
  early-outs if the focused element is INPUT / SELECT / TEXTAREA   ← typing in a control
  Digit1..4 → setMode                       (always active)
  Space → #btnLoopPlay.click()  (preventDefault, so the page never scrolls)
  Digit0 → #btnLoopRec.click();  KeyP → mute;  KeyL → fullscreen;  KeyO → panel;  Escape → close
  if (state.keyboardInput && KEY_MAP.has(e.code)) → preventDefault; instruments.keyboardNote(idx, true)

onKeyUp: if (state.keyboardInput && KEY_MAP.has(e.code)) → keyboardNote(idx, false)

Instruments.keyboardNote(ladderIndex, on):
  idx = min(ladder.length-1, ladderIndex)     ← CLAMPED, see the edge case below
  id  = 'kb-' + idx
  !on → _off(id); return
  already active → return                     ← key-repeat safety
  notes = state.chords ? chordFromLadder(ladder, idx, 3) : [ladder[idx]]
  wave  = state.wave                          ← always the manual wave; no gestures here
  x     = (idx + 0.5) / ladder.length         ← a synthetic screen position for visuals
  noteOn each (velocity 0.8, pan (x-0.5)); flash('key'+idx); burst; onNote(…, 'Keyboard'); emit(…)
```

**12. Edge case — the README's second overstatement.** The README and the Guide pane say
the three rows play *"three octaves of the current scale"*. That is only true when
**Range = 24 keys**. With the default Range = 10, `Math.min(this.ladder.length - 1, idx)`
clamps every key from index 9 upward to the same top note — so two of the three rows play a
single repeated note. Increasing Range to 24 makes the claim literally true.

**Also note:** `keyboardNote` uses `state.wave`, never a gesture wave, and its notes *are*
recorded to the loop (`emit`), so you can record loops with no camera at all.

---

### Feature: Adaptive hand-tracking cadence

**1/2. What & why.** MediaPipe's `detectForVideo` is **synchronous and runs on the main
thread**, and on slow hardware it can cost far more than one frame's budget. Rather than
letting rendering stall, the tracker measures its own cost and samples less often.

**10. Implementation** (`hands.js:156-176`):

```js
detect(nowMs) {
  if (!this.running || !this.landmarker || !this.video || this.video.readyState < 2) return this.hands;
  if (nowMs < this.nextDetectAt) return this.hands;                 // too soon → reuse last result
  if (this.video.currentTime === this.lastVideoTime) return this.hands;  // no new camera frame
  this.lastVideoTime = this.video.currentTime;

  const t0 = performance.now();
  let res;
  try { res = this.landmarker.detectForVideo(this.video, nowMs); }
  catch { return this.hands; }                                      // a bad frame reuses the last

  const cost = performance.now() - t0;
  this.detectCost = this.detectCost ? this.detectCost*0.85 + cost*0.15 : cost;   // EMA
  const interval = Math.min(200, Math.max(16, this.detectCost * 1.1));
  this.nextDetectAt = nowMs + interval;
  this.detectFps = Math.round(1000 / interval);
  …
}
```

Three separate guards mean detection is skipped rather than repeated: the interval gate,
the "no new video frame" gate, and the readiness gate. In every skip case the **previous**
`hands` array is returned, so instruments and visuals see continuous (if slightly stale)
data instead of hands flickering in and out of existence.

**The cost model:** an exponential moving average (α = 0.15) times 1.1, clamped to
[16 ms, 200 ms] — i.e. between 60 Hz and 5 Hz. The ×1.1 leaves roughly as much time again
for painting.

**12. Edge case.** `this.detectFps` is computed but never read by anything — the HUD's
`fps` field is the *render* frame rate measured in `main.js`, not the detection rate.

---

### Feature: Mirroring

**1. What it does.** The camera image and the landmark coordinates are both flipped, so
moving your right hand right moves the on-screen hand right.

**10. Three coordinated flips:**

1. **Landmarks** (`hands.js:191`): `x: this.mirror ? 1 - p.x : p.x` — done *once*, at the
   source, so every downstream consumer works in display space and never thinks about
   mirroring again.
2. **Handedness** (`hands.js:183`): `label = mirror ? (raw === 'Left' ? 'Right' : 'Left') : raw`
   — MediaPipe reports handedness from the *camera's* point of view; mirroring swaps it back
   to the player's point of view. This matters because `_theremin` keys its voices by label
   and `_skeleton`/`_trails` colour by label.
3. **Camera pixels** (`visuals.js:135`): `ctx.translate(w,0); ctx.scale(-1,1);` before
   `drawImage`.

The toggle wires both sides at once: `bindSwitch('#tglMirror', v => { visuals.opts.mirror = v;
tracker.mirror = v; })`.

---

### Feature: Settings persistence

Covered in Sections 5 and 8. In brief: ~30 call sites → `saveSettings()` →
`JSON.stringify` → one `localStorage` key; restored once at `init()` by `applySaved`,
guarded field-by-field, and both read and write are `try/catch`-wrapped so private-browsing
mode degrades silently.

---

## 11. Important Functions & Classes

Organised by module. Trivial one-line getters are omitted; small-but-load-bearing
functions are included.

---

### `js/music.js` — pure functions, no side effects

| Name | Signature | Purpose | Inputs | Output | Side effects | Called from |
|---|---|---|---|---|---|---|
| `midiToFreq` | `(midi:number) → number` | Equal-temperament conversion: `440 * 2^((m-69)/12)` | any real MIDI number (fractional allowed) | Hz | none | `audio.js` ×4 (`noteOn`, `noteBend`, `Voice` ctor, `pluck`) |
| `midiToName` | `(midi:number) → string` | `"C♯4"` — rounds, uses a doubly-modded index so negatives work: `((m%12)+12)%12`, octave `floor(m/12)-1` | MIDI number | display string | none | `instruments.js` ×5 (HUD + key labels), `main.js` |
| `buildLadder` | `(root, scaleId, octave, count) → number[]` | **The single source of every pitch in the app.** Repeats the scale's steps, adding an octave each wrap | root 0–11, scale id, octave 2–6, count 7–24 | ascending MIDI array | none | `Instruments.rebuild` |
| `chordFromLadder` | `(ladder, degree, size=3) → number[]` | Diatonic stack in ladder-thirds, wrapping overflow degrees up an octave | ladder, degree index | MIDI array | none | `_keys`, `keyboardNote` |
| `snapToLadder` | `(ladder, midi) → number` | Nearest-note snap | — | — | none | **NOWHERE — unused export** (see §23) |
| `KEY_MAP` | `Map<string, number>` | Built by an IIFE from `KEY_ROWS`; `KeyboardEvent.code` → ladder index `r*8+i` | — | — | built once at module load | `main.js` `onKeyDown`/`onKeyUp` |

**Why they matter:** `buildLadder` is the reason "never a wrong note" holds; every other
module treats it as an oracle.

---

### `js/hands.js`

#### `class HandTracker`

| Member | Purpose | Inputs | Output | Side effects | Called from |
|---|---|---|---|---|---|
| `openCamera(video, facing='user')` | Acquire the camera and bind it to the `<video>` | the `#cam` element | `{width, height}` | sets `video.srcObject`, starts playback, **turns on the camera indicator light** | `main.js` `begin()` |
| `loadModel(onProgress)` | Resolve the model URL, then try each runtime source × each delegate | a progress callback | the `HandLandmarker` | sets `this.landmarker`, `this.source`, `this.running`; on total failure sets `this.error` and throws | `main.js` `begin()` |
| `_firstReachable(urls)` | `HEAD`-probe all but the last URL; the last is the unconditional fallback | URL array | one URL | one `fetch` per probe | `loadModel` |
| `detect(nowMs)` | Run inference (subject to the adaptive gate) and convert results | frame timestamp | `Hand[]` | updates `hands`, `detectCost`, `nextDetectAt`, `lastVideoTime`, `_prev` | `main.js` `frame()` |
| `_readHand(raw, label, index, nowMs)` | **The gesture-reading core.** Mirrors coordinates, computes hand size, finger extension, pinch, per-tip velocity, palm centre, spread | 21 raw landmarks | one `Hand` | writes `this._prev` | `detect` |
| `stop()` | Stop all tracks, clear state | — | — | releases the camera | **NOWHERE — never called** (see §23) |

**The `Hand` object** — the contract every downstream module consumes:

```js
{
  index,        // MediaPipe's detection index (0 or 1)
  label,        // 'Left' | 'Right' — from the PLAYER's point of view (mirror-corrected)
  points,       // 21 × {x, y, z}, x/y normalised 0–1 in DISPLAY space, y down
  tips,         // 5 × {x, y, up, vx, vy} — vx/vy in normalised units per SECOND
  palm,         // {x, y} — mean of landmarks 0, 9, 5, 17
  size,         // |wrist → middle-MCP|, floored at 0.06 — the distance-invariance yardstick
  fingersUp,    // 5 × boolean
  count,        // number of extended fingers, 0–5
  pinch,        // boolean: thumb–index distance / size < 0.55
  pinchAmount,  // 0–1 continuous pinch closure
  spread,       // 0–1 openness: mean tip-to-palm distance, normalised and remapped
  gesture,      // GESTURE_NAMES[count]  — 'Fist'|'Point'|'Peace'|'Three'|'Four'|'Open'
  wave          // GESTURE_WAVES[count]  — 'sine'|'triangle'|'square'|'sawtooth'|'super'
}
```

**Velocity computation** — note the `dt` floor, which prevents a division blow-up when two
detections land in the same millisecond:

```js
const dt = prev ? Math.max(8, nowMs - prev.t) : 16;
vx: q ? (p.x - q.x) * 1000 / dt : 0,
vy: q ? (p.y - q.y) * 1000 / dt : 0
```

---

### `js/audio.js`

#### `class AudioEngine`

| Member | Purpose | Inputs | Output | Side effects | Called from |
|---|---|---|---|---|---|
| `start()` | Build the entire audio graph (idempotent — re-entry just calls `resume`) | — | Promise | creates the `AudioContext` and ~15 nodes; generates a 2.6 s impulse and a 2 s noise buffer | `main.js` `begin()` |
| `resume()` | `ctx.resume()` if not running, swallowing rejection | — | Promise | — | `start` |
| `set(key, value)` | Update a param and, if live, apply it smoothly | param name, 0–1 or string | — | `setTargetAtTime` on the relevant node; `cutoff`/`resonance` re-tune **every live voice** | `bindRange` ×7, the wave buttons |
| `setMuted(muted)` | Ramp master gain to 0 or `params.volume` over 40 ms | boolean | — | — | mute button |
| `setDelayTime(seconds)` | Retune the echo, clamped to 0.02–1.4 s | seconds | — | — | `begin()`, `Transport.setBpm` |
| `cutoffHz(extra=0)` | **Exponential** brightness mapping: `clamp(120 * 2^((cutoff+extra)*7.4), 90, 17000)` | optional offset | Hz | none | `Voice` ctor, `Voice.setBrightness/retune`, `pluck` |
| `noteOn(id, midi, opts)` | Start a sustained voice, **or glide an existing one with the same id** | id, MIDI, `{velocity, wave, pan, detune}` | the `Voice` | inserts into `voices` | `_keys`, `_theremin`, `keyboardNote`, `playEvent` |
| `noteOff(id)` | Release and forget a voice | id | — | `voices.delete` | `Instruments._off`, `allOff` |
| `noteBend(id, midi, gain)` | Continuous control on a live voice | id, MIDI, 0–1.4 gain | — | — | `_theremin` |
| `allOff()` | Release everything (iterates a **copy** of the keys) | — | — | — | `releaseAll` |
| `pluck(midi, velocity, pan)` | One-shot string: 2 oscillators + filtered noise transient, fully self-terminating | MIDI, 0–1, −1..1 | — | creates ~8 nodes that stop themselves | `_harp`, `arpTick`, `playEvent` |
| `drum(kind, velocity)` | Four synthesised percussion voices | `'kick'|'snare'|'hat'|'clap'`, velocity | — | self-terminating nodes | `_drums`, `playEvent` |
| `click(accent)` | Metronome: square at 1760 Hz (accent) or 1180 Hz, 50 ms | boolean | — | connects **directly to `bus`**, bypassing FX | `Transport.update` |
| `_pan(value)` | Create a `StereoPannerNode` (or a plain `GainNode` where unsupported) already connected to `bus` | −1..1 | the node | — | every sound-producing method |
| `_sends(node, scale=1)` | Attach a node to both FX sends at `scale` level | node, scale | — | creates 2 gain nodes | `Voice` ctor, `pluck`, `drum` |
| `_impulse(seconds, decay)` | Generate a stereo reverb IR: white noise × `(1-t)^decay × (1-t*0.25)` | 2.6 s, decay 2.4 | `AudioBuffer` | — | `start` |
| `_noiseBuffer(seconds)` | 2 s of mono white noise, reused by every noise-based voice | seconds | `AudioBuffer` | — | `start` |
| `level()` | Smoothed RMS of the master, 0–1 | — | number | mutates `_level`; **fills `waveData`** | `main.js` `frame()` |
| `waveform()` | Return the `Float32Array` last filled by `level()` | — | array or null | none | `frame()` |
| `spectrum()` | `getByteFrequencyData` into `freqData` | — | `Uint8Array` or null | fills `freqData` | `frame()` |

**`level()` deserves a close read** — it is the heartbeat of every reactive visual:

```js
level() {
  if (!this.ready) return 0;
  this.analyser.getFloatTimeDomainData(this.waveData);      // ← also refreshes waveform()
  let sum = 0;
  for (let i = 0; i < this.waveData.length; i += 4)         // every 4th sample: 4× cheaper
    sum += this.waveData[i] * this.waveData[i];
  const rms = Math.sqrt(sum / (this.waveData.length / 4));
  this._level += (rms - this._level) * 0.22;                // one-pole smoothing
  return clamp(this._level * 3.4, 0, 1);                    // 3.4× so normal playing reaches ~1
}
```

**Important ordering dependency:** `waveform()` returns whatever `level()` last wrote. In
`main.js`'s `frame()`, `level()` is called before `visuals.render()` reads `wave` — if that
order were reversed the ribbon would lag by a frame.

#### `class Voice` (module-private)

| Member | Purpose |
|---|---|
| constructor | Builds 2 (or 4 for supersaw) oscillators at ±detune, a lowpass (`Q = resonance*16`), an ADSR-ish gain, an LFO→`detune` vibrato path, and a panner; connects to bus + sends |
| `glideTo(freq, glide)` | `setTargetAtTime` on every oscillator's frequency (portamento; `glide` defaults to `params.glide` = 45 ms) |
| `setGain(v)` | Scale the envelope's sustain to `peak * clamp(v,0,1.4)` — the theremin's volume axis |
| `setVibrato(depth)` | `lfoGain.gain → depth * 42` cents |
| `setBrightness(extra)` | `filter.frequency → cutoffHz(extra)` |
| `retune(params)` | Re-apply cutoff and Q — called on **every** live voice when those sliders move |
| `release()` | Cancel scheduled values, hold the current gain, `setTargetAtTime(0.0001, t, rel/3.2)`, stop all oscillators at `t+rel+0.35`, and `setTimeout` a `disconnect()` at `(rel+0.6)*1000` ms |

**The envelope**, in full:

```js
gain.setValueAtTime(0.0001, t);                                  // silence
gain.linearRampToValueAtTime(peak, t + max(0.002, attack));      // ATTACK (linear)
gain.setTargetAtTime(peak * 0.78, t + attack, 0.6);              // DECAY to 78 % sustain
// filter opens then settles — "a little life" on every note:
filter.frequency.setValueAtTime(cutoffHz(0.3), t);
filter.frequency.setTargetAtTime(cutoffHz(), t + 0.01, 0.35);
// …release() supplies the R
```

with `peak = (0.3 / sqrt(oscCount)) * velocity` — the `sqrt` keeps 4-oscillator supersaws
level-matched to 2-oscillator waves.

**Why `release()` matters:** it is the only place that disconnects nodes. Without the
`setTimeout` disconnect, every note would leak a subgraph for the lifetime of the page.

---

### `js/instruments.js` — `class Instruments`

| Member | Purpose | Inputs | Output | Side effects | Called from |
|---|---|---|---|---|---|
| `rebuild()` | Regenerate the ladder and the zone layout | reads `state` | — | writes `ladder`, `zones` | ctor, 4 select handlers, `syncControlsFromState` |
| `setMode(mode)` | Release everything, switch mode, rebuild zones | mode string | — | `releaseAll()` first — **no stuck notes across a mode change** | `main.js` `setMode`, `applySaved` |
| `_zones()` | Build the mode's playing surface | reads `mode`, `ladder`, `state.range` | zones object or `{}` | none | `rebuild`, `setMode` |
| `update(hands, dt, now)` | Per-frame router + orphan-voice reaper | hands, dt, timestamp | — | everything | `main.js` `frame()` |
| `_keys` / `_harp` / `_theremin` / `_drums` | The four mode handlers (documented in §10) | hands | — | sound, visuals, events | `update` |
| `arpTick()` | Play one pooled note per eighth | — | — | `engine.pluck`, ripple, emit | `Transport.update` |
| `keyboardNote(idx, on)` | Computer-keyboard note on/off | ladder index, boolean | — | sound + visuals + emit | `main.js` `onKeyDown/Up` |
| `playEvent(evt, ghost=true)` | Replay a recorded event | event object | — | sound + ghost ripple | `Transport.update` |
| `emit(evt)` | `this.onEvent(evt)` — the single seam to the recorder | event | — | — | all four handlers, `arpTick`, `keyboardNote` |
| `_off(id)` | Release a voice **and its chord suffixes** | voice id | — | `engine.noteOff` ×n, `active.delete` | everywhere |
| `releaseAll()` | Full panic-stop | — | — | `_off` all, `engine.allOff`, clear `active`/`arpPool`/`lastX` | `setMode`, `visibilitychange` |

**The orphan reaper** (`update`, lines 352–360) is worth reading carefully — it is what
guarantees no stuck notes when a hand leaves the frame:

```js
const live = new Set();
for (const h of hands) for (let f = 0; f < 5; f++) live.add(`${h.label}${h.index}-${f}`);
live.add('__kb');                                     // vestigial — see §23
for (const id of [...this.active.keys()]) {
  if (id.startsWith('kb-') || id.startsWith('loop-')) continue;   // not hand-owned
  const owner = id.replace(/^th-/, '');
  if (!live.has(owner) && !hands.some(h => id === `th-${h.label}`)) this._off(id);
}
```

**The voice-id namespace** — a convention, not a type, and central to the whole design:

| Prefix / shape | Owner | Reaped by | Example |
|---|---|---|---|
| `<Label><index>-<finger>` | a fingertip in keys mode | the `live` set | `Right0-1` |
| `th-<Label>` | a hand in theremin mode | the `hands.some(...)` clause | `th-Left` |
| `kb-<ladderIndex>` | a computer key | `keyup` only | `kb-3` |
| `loop-<n>` | a replayed loop note | its own `setTimeout` | `loop-42` |
| `<anyOfTheAbove>+<k>` | chord tones 2 and 3 | released together by `_off` | `Right0-1+2` |

---

### `js/visuals.js` — `class Visuals`

| Member | Purpose | Notes |
|---|---|---|
| `resize()` | DPR-aware sizing: `dpr = min(devicePixelRatio, 2)`; sets backing-store size and `setTransform(dpr,0,0,dpr,0,0)` so all drawing code works in CSS pixels | The DPR cap at 2 is a deliberate perf/memory trade |
| `burst(x, y, color, count, power)` | Emit particles at a **normalised** position (multiplied by `w`/`h` on entry) | Random angle, speed `(40+rand*190)*power`, an upward bias of −30, hard cap 700 |
| `ripple(x, y, color, power, ghost)` | Push an expanding circle; `max` radius `70 + 130*power` | Cap 90, FIFO |
| `flash(key, amount)` | Add glow to a named zone, capped at 1.4 | Keys `'key'+i`, strings `'str'+i`, pads `'pad'+i` |
| `render(f)` | **Paint one frame** in strict layer order | See below |
| `_camera(video)` | `object-fit: cover` maths + optional mirror | `scale = max(w/vw, h/vh)` |
| `_zones(zones, mode, pal)` | Four per-mode branches drawing the playing surface | The only place canvas *text* is drawn (except the poster) |
| `_skeleton(hands, pal)` | Bones, joints, tips, pinch ring, gesture badge | Left hands use `accent`, right use `accent2` |
| `_trails(hands, pal, dt)` | Fingertip trails with a teleport guard | See below |
| `_ribbon(wave, pal, level, dt, at)` | Two-pass audio ribbon with a drifting sine offset | `at` is 0.42 in keys mode, 0.72 elsewhere, so it never fights the key labels |
| `_spectrum(spec, pal, level)` | 56 bars, pseudo-log bin selection, `'lighter'` blending | `idx = floor(pow(i/bars, 1.7) * spec.length * 0.62)` — bass doesn't hog the display, and the top 38 % of bins (mostly empty) is skipped |
| `_ghosts` / `_ripples` / `_particles` | Effect pools, each aging and self-pruning by `dt` | Particles get gravity `+220 px/s²` and drag `vx *= 1 - dt*1.1` |
| `poster(caption)` | Composite a captioned PNG on an offscreen canvas | Returns the canvas; the caller calls `toBlob` |

**`render()`'s layer order is load-bearing** and matches the file's header comment:

```
1. themes.draw(...)                       background (always fills — the ctx is opaque)
2. _camera(video)                         if showCam && readyState >= 2
3. readability scrim                      a top+bottom gradient, tone-aware
4. _zones(...)                            the playing surface
5. _spectrum(...)                         behind the hands
6. _ghosts(...)                           loop replay markers
7. _trails(...)                           fingertip trails
8. _skeleton(...)                         hands on top of their own trails
9. _ribbon(...)                           the waveform
10. _ripples(dt), _particles(dt)          effects on top of everything
11. decay every flash by dt * 2.6
```

**The trail teleport guard** — a small function with an outsized effect on how the app
*feels*:

```js
// a fingertip that "teleports" means tracking re-acquired the hand;
// start a new stroke instead of drawing a streak across the screen
const jumped = q && Math.hypot(p.x - q.x, p.y - q.y) > 0.18;
if (i === 0 || jumped) ctx.moveTo(...); else ctx.lineTo(...);
```

Without it, every tracking dropout would draw a bright line across the whole screen.

---

### `js/themes.js` — `class ThemeManager` + colour utilities

| Name | Purpose | Inputs | Output | Side effects |
|---|---|---|---|---|
| `apply(theme)` | Merge a palette, derive `ink`, push 4 CSS custom properties, set `data-theme`/`data-tone`, update the `theme-color` meta | preset or partial | the merged theme | **the only DOM writes in this module** |
| `random()` | Generate a harmonious palette from one random hue | — | theme object | none |
| `byId(id)` | Look up a preset | id | theme or undefined | none — **unused** (§23) |
| `draw(ctx,w,h,dt,level)` | Advance `t` (audio-scaled) and dispatch to one of five renderers | — | — | writes `this.t`, lazily creates `blobs`/`stars` |
| `hexToRgb(hex)` | Parse `#rgb`/`#rrggbb`, returning mid-grey on `NaN` | hex string | `{r,g,b}` | none |
| `withAlpha(hex, a)` | `"rgba(r,g,b,a)"` — **the most-called function in the render path** (~50 call sites) | hex, alpha | CSS colour | none |
| `mix(hexA, hexB, t)` | Linear RGB interpolation → `"rgb(...)"` | two hexes, 0–1 | CSS colour | none |
| `isLight(hex)` | Rec.601 luminance > 150 | hex | boolean | none |
| `hsl(h,s,l)` *(private)* | HSL → hex, so every palette value stays hex | — | hex string | none |

---

### `js/loop.js`

#### `class Transport`

| Member | Purpose | Notes |
|---|---|---|
| `beatMs` (getter) | `60000 / bpm` | 625 ms at 96 BPM |
| `loopMs` (getter) | `beatMs * beatsPerBar * bars` | 10 000 ms at 96 BPM, 4/4, 4 bars |
| `phase` (getter) | `pos / loopMs`, 0–1 | Shown as a percentage in the loop info line |
| `setBpm(bpm)` | Change tempo **preserving phase**, and retune the echo | See §10 |
| `toggleRecord()` | Arm/disarm; arming resets `pos` to 0 and forces `playing = true` | Returns the new state |
| `togglePlay()` | Play/pause; pausing also disarms recording | Returns the new state |
| `clear()` | Empty `events` and `ghosts`, disarm | No undo |
| `capture(evt)` | Stamp and store an event, optionally quantised; FIFO-capped at 400 | Called for **every** sound via `instruments.onEvent` |
| `update(nowMs, dt)` | The clock: position, wrap detection, eighth-note grid (metronome + arp), event firing, ghost aging | The single most control-flow-dense method in the project |

#### `class ClipRecorder`

| Member | Purpose |
|---|---|
| `static get supported` | `typeof MediaRecorder !== 'undefined'` |
| `start()` | Pick the best supported mime, create the recorder over `engine.streamDest.stream`, collect non-empty chunks |
| `stop()` | Returns a Promise resolving to a `Blob` inside `onstop` — or `null` if not recording |
| `elapsed` (getter) | Seconds since start — **unused** (§23) |

#### `download(data, filename)` — exported free function

Creates an object URL (or uses a data URL directly), appends a hidden `<a download>`,
clicks it, removes it, and revokes the object URL after 4 s. Used by both the clip
recorder and the poster export.

---

### `js/main.js` — top-level functions

| Name | Purpose | Notes |
|---|---|---|
| `toast(msg, ms=2600)` | Singleton transient message | Clears the previous timer, so rapid toasts do not stack |
| `saveSettings()` / `loadSettings()` | Persistence, both `try/catch`-wrapped | |
| `buildSelects()` / `buildSwatches()` | Generate the only dynamically-created DOM | `buildSwatches` attaches a click listener per swatch |
| `setTheme(theme)` | The single funnel for every theme change | Also mirrors the palette into `state.palette` and syncs the four colour inputs |
| `customTheme()` | Build a `{id:'custom'}` theme from the four pickers | Bound to `input` on all four, so dragging a picker updates live |
| `toHex(c)` | Normalise `#abc` → `#aabbcc`; `#000000` for anything else | Required by `<input type="color">` |
| `wireUI()` | Install every listener | ~50 listeners |
| `bindSwitch` / `bindRange` | The two binder helpers | `bindRange` divides by 100 |
| `togglePanel(force)` | Open/close, and `wakeChrome()` on open | |
| `setMode(mode)` | Mode switch + chip state + toast + save | |
| `toggleFullscreen()` | Cross-browser, `.catch(()=>{})` | |
| `wakeChrome()` | The 5-second immersive timer | |
| `onKeyDown` / `onKeyUp` | All keyboard input | Guards against repeat, modifiers and focused form controls |
| `onClip()` / `onPoster()` | The two capture UX flows | |
| `setRecFlag(on, text)` | Show/hide the REC badge and set its label | |
| `stamp()` | Filename-safe ISO timestamp | |
| `begin(withCamera)` | **The boot sequence** (§5) | The only `async` function in `main.js` besides `onClip` |
| `frame(now)` | **The render loop** (§5) | |
| `updateLoopInfo()` | Refresh the loop line, the armed classes and the REC flag | Called at 2 Hz from `frame` |
| `applySaved` / `syncControlsFromState` | Restore state → objects → DOM | |
| `init()` | Compose all of the above, then start the idle attract loop | |

---

## 12. Data Flow

### The performance loop (the primary flow) — one frame in full

```
┌─ USER moves a hand in front of the camera
│
├─► <video>#cam                       (browser fills it from the MediaStream)
│
├─► tracker.detect(now)                                                [js/hands.js]
│     ├ gate 1: running / landmarker / video.readyState ≥ 2 ?
│     ├ gate 2: now ≥ nextDetectAt ?          (adaptive cadence)
│     ├ gate 3: video.currentTime changed ?   (a genuinely new frame)
│     ├ landmarker.detectForVideo(video, now)  → {landmarks[][], handedness[][]}
│     ├ measure cost → EMA → nextDetectAt = now + clamp(cost*1.1, 16, 200)
│     └ _readHand() per hand: mirror x, swap handedness, size, fingersUp, count,
│                             pinch, pinchAmount, tips+velocity, palm, spread
│     ⇒ Hand[]  (normalised 0–1 display space)
│
├─► instruments.update(hands, dt, now)                          [js/instruments.js]
│     ├ decay padCooldown[]
│     ├ switch(mode) → _keys | _harp | _theremin | _drums
│     │     ├─► engine.noteOn / noteBend / pluck / drum          → SOUND  [js/audio.js]
│     │     ├─► visuals.flash / burst / ripple                   → QUEUED [js/visuals.js]
│     │     ├─► onNote(name, gesture)  → hud.note / hud.gesture  → TEXT
│     │     └─► emit(event) ──► instruments.onEvent ──► transport.capture(event)
│     └ reap orphaned voices whose hand vanished
│
├─► transport.update(now, dt)                                        [js/loop.js]
│     ├ pos = (now - startMs) % loopMs ;  wrapped = pos < lastPos
│     ├ eighth-note boundary? → engine.click(accent) if metronome
│     │                       → instruments.arpTick()
│     ├ playing && events.length? → fire() any event in (lastPos, pos]
│     │       └─► instruments.playEvent(e) ──► engine.* + visuals.ripple(ghost)
│     │       └─► ghosts.push({x, y, age: 0})
│     └ age and prune ghosts
│
├─► engine.level()          → RMS 0–1  (also refreshes waveData)     [js/audio.js]
│   engine.waveform()       → Float32Array(2048)
│   engine.spectrum()       → Uint8Array(1024)
│
├─► visuals.render({dt, video, hands, level, wave, spectrum,        [js/visuals.js]
│                   mode, zones, ghosts, palette})
│     ├ themes.draw(ctx, w, h, dt, level)  ──► one of 5 renderers    [js/themes.js]
│     ├ _camera → scrim → _zones → _spectrum → _ghosts
│     ├ _trails → _skeleton → _ribbon → _ripples → _particles
│     └ decay flashes
│
└─► every 500 ms: #hudFps #hudHands #hudNote #hudGesture #loopInfo   [js/main.js]
```

**Note the closed loop:** sound produced in `instruments.update` is measured by
`engine.level()` two steps later and drives the visuals in the *same* frame.

### The settings flow

```
DOM control ('input'/'change')
   → bindRange / bindSwitch / an inline handler
   → mutate ONE of: state | visuals.opts | engine.params (via engine.set) | themes.*
   → (audio params only) setTargetAtTime on the live node → audible in ~30–50 ms
   → saveSettings() → JSON.stringify → localStorage['airpiano.settings.v1']
                                             │
                                    (next page load)
                                             ▼
   init() → loadSettings() → applySaved() → objects mutated → syncControlsFromState()
          → instruments.rebuild() → new ladder + zones
```

### The theme flow (the "one change repaints everything" path)

```
swatch click / colour picker / 🎲
   → setTheme(theme)
        → themes.apply(theme)
             → derive ink from tone (or luminance)
             → document.documentElement.style.setProperty × 4      ── DOM repaints via CSS
             → dataset.theme, dataset.tone                          ── light-mode CSS block
             → <meta theme-color>                                   ── mobile browser chrome
        → state.palette = {a, b, accent, accent2, ink}              ── the canvas's copy
        → the four <input type=color>.value                         ── UI feedback
        → markActiveSwatch(); saveSettings()
   ⇒ next frame: visuals.render receives palette; themes.draw reads this.theme
   ⇒ EVERY colour — chrome, skeleton, key glow, particles, ribbon — is now the new palette
```

### The capture flows

```
CLIP:   master gain ─► streamDest ─► MediaStream ─► MediaRecorder ─► Blob[]
        ─► new Blob(chunks, {type}) ─► download() ─► <a download>.click()

POSTER: #stage canvas ─► drawImage onto an offscreen canvas (device pixels)
        ─► gradient scrim + "AIR PIANO" + caption
        ─► toBlob('image/png') ─► download()
```

---

## 13. API Documentation

### HTTP endpoints served by this project

**None.** The project ships no server code and defines no endpoints.

### HTTP requests made by this project

These are the **only** three network operations the application performs. All are
`GET`/`HEAD` for static assets; none carries user data, credentials, cookies or headers of
any kind (no `Authorization`, no custom headers, default `fetch` credentials mode).

---

#### R1 — Model reachability probe

| Field | Value |
|---|---|
| **Method** | `HEAD` |
| **Path** | `<project-root>/models/hand_landmarker.task` |
| **Purpose** | Detect whether a self-hosted model exists (i.e. whether `npm run vendor` was run) |
| **Authentication** | None |
| **Request format** | Bare `fetch(url, { method: 'HEAD' })` — no headers, no body |
| **Response format** | Only `res.ok` is inspected; the body is discarded |
| **Errors** | Any throw or non-OK status is caught and ignored; the loop moves to the next URL |
| **Files involved** | `js/hands.js` — `MODEL_SOURCES`, `_firstReachable`, `loadModel` |
| **Execution flow** | `loadModel()` → `_firstReachable(MODEL_SOURCES)` → iterate `urls.slice(0,-1)` → return the first OK URL, else return the last entry unconditionally |

**Important detail:** `_firstReachable` never probes the **last** URL — the CDN is the
unconditional fallback. With only two sources, exactly one `HEAD` request is ever made.

---

#### R2 — MediaPipe runtime module fetch

| Field | Value |
|---|---|
| **Method** | `GET` (via dynamic `import()`, then MediaPipe's own internal fetches) |
| **Path** | `<base>/vision_bundle.mjs`, then `<base>/wasm/*` |
| **Bases, in order** | 1. `<project-root>/vendor/tasks-vision` · 2. `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14` · 3. `https://unpkg.com/@mediapipe/tasks-vision@0.10.14` |
| **Purpose** | Load `FilesetResolver` and `HandLandmarker`, and the WebAssembly backend |
| **Authentication** | None |
| **Request** | `await import(\`${base}/vision_bundle.mjs\`)` then `FilesetResolver.forVisionTasks(\`${base}/wasm\`)` |
| **Response** | An ES module namespace; then MediaPipe fetches `.wasm`/`.js` glue itself |
| **Errors** | Any failure is pushed onto `failures[]` and the next base is tried. If all three fail, `this.error = failures.join(' | ')` and a user-facing `Error` is thrown |
| **Files** | `js/hands.js` — `RUNTIME_SOURCES`, `loadModel` |

**Per-base delegate fallback:**

```js
try   { this.landmarker = await HandLandmarker.createFromOptions(fileset, opts('GPU')); }
catch { this.landmarker = await HandLandmarker.createFromOptions(fileset, opts('CPU')); }
```

**Options sent to the model:**

```js
{ baseOptions: { modelAssetPath: <resolved model URL>, delegate: 'GPU' | 'CPU' },
  runningMode: 'VIDEO',
  numHands: 2,
  minHandDetectionConfidence: 0.5,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5 }
```

---

#### R3 — Model weights fetch

| Field | Value |
|---|---|
| **Method** | `GET` (issued by MediaPipe internally, not by app code) |
| **Path** | The URL returned by R1 — either the local `models/hand_landmarker.task` or `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` |
| **Purpose** | The trained hand-landmark weights (float16, version 1) |
| **Authentication** | None (a public bucket) |
| **Errors** | A failure surfaces as a rejection from `createFromOptions`, which is caught by the per-base loop and, ultimately, by `begin()` — which switches the user to keyboard mode |
| **Files** | `js/hands.js` |

---

### The internal "API": module exports

Since there is no HTTP API, this is the real interface surface a developer must know.

| Module | Exports | Consumers |
|---|---|---|
| `js/music.js` | `NOTE_NAMES`, `SCALES`, `midiToFreq`, `midiToName`, `buildLadder`, `chordFromLadder`, `snapToLadder`*, `KEY_ROWS`, `KEY_MAP`, `DRUM_PADS`* | `main.js`, `audio.js`, `instruments.js` |
| `js/audio.js` | `AudioEngine` | `main.js`, and by injection `instruments.js`, `loop.js` |
| `js/hands.js` | `BONES`, `HandTracker`, `GESTURE_NAMES`, `GESTURE_WAVES` | `main.js`, `visuals.js` |
| `js/instruments.js` | `Instruments` | `main.js`, `loop.js` (injected) |
| `js/visuals.js` | `Visuals` | `main.js`, `instruments.js` (injected) |
| `js/themes.js` | `THEMES`, `BG_STYLES`*, `ThemeManager`, `hexToRgb`, `withAlpha`, `mix`, `isLight` | `main.js`, `visuals.js` |
| `js/loop.js` | `Transport`, `ClipRecorder`, `download` | `main.js` |
| `js/main.js` | *(nothing — it is the entry point)* | — |

`*` = exported but never imported anywhere. See §23.

### The internal event contract (`Instruments.emit` → `Transport.capture`)

This is the one serialised message format in the project, and understanding it is the key
to understanding the loop station:

```jsonc
// kind: 'note'  — sustained; from _keys, _theremin, keyboardNote
{ "kind":"note", "midi":67, "notes":[67,72,76], "vel":0.82, "wave":"sawtooth",
  "x":0.41, "y":0.78, "dur":0.5, "id":"Right0-1", "t":3125 }   // t added by capture()

// kind: 'pluck' — one-shot; from _harp and arpTick
{ "kind":"pluck", "midi":72, "vel":0.61, "x":0.55, "y":0.44, "t":4062 }

// kind: 'drum'  — one-shot; from _drums
{ "kind":"drum", "pad":1, "vel":0.93, "x":0.71, "y":0.22, "t":1875 }
```

| Field | Meaning | Used by |
|---|---|---|
| `kind` | `'note'` \| `'pluck'` \| `'drum'` — selects the replay branch | `playEvent` |
| `midi` | The primary MIDI note number | `playEvent` (pluck), fallback for `notes` |
| `notes` | Full chord array (single-element when chords are off) | `playEvent` (note branch) |
| `vel` | 0–1.4 velocity; replayed at 0.85–0.9× | `playEvent` |
| `wave` | The waveform this note was played with — **frozen at record time** | `playEvent` |
| `x`, `y` | Normalised screen position; drives ghosts and stereo pan on replay | `playEvent`, ghosts |
| `dur` | Seconds to hold a sustained note on replay (0.5 keys / 0.6 theremin) | `playEvent`'s `setTimeout` |
| `id` | The live voice id (informational; replay generates its own `loop-<n>`) | — |
| `t` | **Added by `capture()`** — position in ms within the loop, optionally quantised | `Transport.update`'s `fire()` |

---

## 14. Environment Variables & Configuration

### Environment variables

**This project reads zero environment variables.** There is no `.env` file, no `.env.example`,
no `process.env` access in browser code, and no `dotenv` dependency.

`scripts/vendor.mjs` reads exactly one **built-in** Node value, and only to decide how to
spawn a subprocess:

| Name | Purpose | Required | Where used |
|---|---|---|---|
| `process.platform` | On `win32`, `spawn` is called with `shell: true` so `npm`/`tar` resolve through the shell | Provided by Node itself — nothing to configure | `scripts/vendor.mjs:31` |

**There are no secrets, API keys, passwords, tokens, credentials, connection strings or
signing keys anywhere in this project.** Nothing the app talks to requires authentication.
A full-text search for `key`, `token`, `secret`, `password`, `credential` and `auth` finds
only musical/keyboard uses of the word "key" and the `STORE_KEY` localStorage constant.

### Configuration constants (the real "configuration")

Because there is no config file, tuning happens by editing these in-source constants. This
is the table to consult before changing behaviour:

| Constant | File:line | Value | Controls |
|---|---|---|---|
| `STORE_KEY` | `main.js:16` | `'airpiano.settings.v1'` | The localStorage key; bump the `v` to invalidate old settings |
| `state` defaults | `main.js:20-32` | root 0, pentatonic, oct 4, range 10, sawtooth… | First-run musical defaults |
| chrome auto-hide | `main.js:340` | `5000` ms | How long before the chrome fades |
| toast duration | `main.js:56` | `2600` ms default | Message dwell time |
| HUD refresh | `main.js:497` | `500` ms | HUD/loop-info update rate |
| `dt` clamp | `main.js:474` | `0.05` s | Caps the physics step after a tab stall |
| sheet dismiss threshold | `main.js:187` | `90` px | Drag distance to close the mobile sheet |
| `VERSION` | `vendor.mjs:22` | `'0.10.14'` | MediaPipe version to vendor — **must match `RUNTIME_SOURCES`** |
| `MODEL_URL` | `vendor.mjs:25` | Google Storage URL | Where `npm run vendor` fetches weights |
| `RUNTIME_SOURCES` | `hands.js:17-21` | vendor → jsDelivr → unpkg | Runtime resolution order |
| `MODEL_SOURCES` | `hands.js:23-26` | vendor → Google Storage | Model resolution order |
| detection interval clamp | `hands.js:173` | `[16, 200]` ms | Adaptive tracking cadence bounds |
| landmarker options | `hands.js:110-115` | 2 hands, 0.5 / 0.5 / 0.5 | Tracking sensitivity |
| camera constraints | `hands.js:69-76` | `user`, ideal 1280×720 | Which camera and what resolution |
| finger-extension ratios | `hands.js:209, 211` | `1.12` (thumb), `1.08` (fingers) | Gesture-detection sensitivity |
| pinch threshold | `hands.js:217` | `0.55` (size-normalised) | When a pinch registers |
| `STRIKE_LINE` | `instruments.js:11` | `0.62` | Where the keyboard strip begins |
| harp deadzone | `instruments.js:154` | `0.004` | Minimum sweep to pluck |
| drum threshold | `instruments.js:223` | `vy < 0.9` | How fast a strike must be |
| drum cooldown | `instruments.js:226` | `0.13` s | Per-pad debounce |
| `engine.params` defaults | `audio.js:113-123` | attack .006, release .34, cutoff .62, … | Initial synth voicing |
| compressor | `audio.js:143-148` | −14 dB / knee 22 / ratio 6 / 4 ms / 220 ms | Master glue |
| reverb impulse | `audio.js:162` | `_impulse(2.6, 2.4)` | Room size and decay |
| delay | `audio.js:167-173` | max 1.5 s, 0.28 s default, fb 0.34, tone 2600 Hz | The echo |
| analyser | `audio.js:153-154` | `fftSize 2048`, smoothing 0.78 | Visualiser resolution |
| level gain | `audio.js:456` | `× 3.4` | How hot the audio-reactivity reads |
| DPR cap | `visuals.js:37` | `2` | Render resolution ceiling |
| pool caps | `visuals.js:60, 69, 311` | 700 / 90 / 22 | Particles, ripples, trail points |
| event cap | `loop.js:84` | `400` | Loop station memory |
| ghost cap / life | `loop.js:123-125` | 60 / 1 s | Ghost hands |
| default transport | `loop.js:14-16` | 96 BPM, 4 bars, 4/4 | The loop clock |
| clip mime order | `loop.js:152` | webm-opus → webm → mp4 → ogg-opus | Recording format preference |

### Deployment-time configuration

| Requirement | Why |
|---|---|
| Serve over **HTTPS** (or `localhost`) | `getUserMedia` requires a secure context |
| Correct MIME for `.js` / `.mjs` | ES modules are rejected otherwise |
| Correct MIME for `.wasm` / `.task` (self-hosting only) | MediaPipe streaming-compiles the wasm |
| No CSP that blocks the CDNs (unless self-hosting) | `script-src`/`connect-src` must allow jsDelivr/unpkg/Google Storage |
| Any base path works | URLs are built from `import.meta.url`, so sub-directory deploys (e.g. GitHub Pages project sites) work without configuration |

---

## 15. Dependencies

### `package.json` in full

```json
{
  "name": "air-piano",
  "version": "1.0.0",
  "description": "Play music in mid-air — a webcam gesture synth with themeable, audio-reactive visuals, a loop station and a clip recorder. No build step, no server, no uploads.",
  "type": "module",
  "private": true,
  "scripts": {
    "start":  "npx --yes serve@14 -l 5173 .",
    "dev":    "npx --yes serve@14 -l 5173 .",
    "vendor": "node scripts/vendor.mjs"
  },
  "keywords": ["webaudio","mediapipe","hand-tracking","gesture","synthesizer","creative-coding","canvas"],
  "license": "MIT"
}
```

**There is no `dependencies` block, no `devDependencies` block, and no lockfile.**

### Actual dependencies (not declared in `package.json`)

| Dependency | Version | How it arrives | Criticality |
|---|---|---|---|
| `@mediapipe/tasks-vision` | `0.10.14` (pinned) | Browser `import()` from a CDN, or `npm pack` into `vendor/` | **Critical to hand tracking**, but the app degrades gracefully to keyboard mode without it |
| `serve` | `14` | `npx --yes` at run time | Dev convenience only; any static server substitutes |
| Node.js | ≥ 18 implied | Host system | Only needed for `npm run vendor` (uses global `fetch` and top-level `await`) |
| `npm` CLI | any | Host system | `vendor.mjs` shells out to `npm pack` |
| `tar` | any | Host system | `vendor.mjs` shells out to `tar xzf` |

### Why each is present

- **`@mediapipe/tasks-vision`** — there is no realistic alternative for in-browser hand
  landmarking at this quality. It is the project's single irreplaceable third-party piece.
  The version is pinned in **three** places (`hands.js` ×2 URLs, `vendor.mjs` `VERSION`) —
  a bump requires editing all three.
- **`serve`** — chosen over a devDependency deliberately: `npx --yes` means `npm start`
  works on a fresh clone with no `npm install`, preserving the "no build step" promise.

### Potentially unused dependencies

**None** — there are no declared dependencies to be unused. The equivalent finding at code
level is a set of unused *exports*, listed in §23.

### Duplicated functionality

| Duplication | Where | Note |
|---|---|---|
| `clamp()` defined twice | `audio.js:571`, `hands.js:272` | Identical implementations, both module-private. A shared `utils.js` would remove it |
| `['kick','snare','hat','clap']` literal | `instruments.js:229` (`_drums`), `instruments.js:245` (`playEvent`) | And `music.js` already exports `DRUM_PADS` with exactly this content, unused |
| `'aurora'/'gradient'/'stars'/'grid'/'solid'` | `themes.js` `BG_STYLES` (unused), the `switch` in `draw()`, and the five `<button data-bg>` elements in `index.html` | Three parallel lists that must be kept in sync by hand |
| Nearest-note snapping | `music.js` `snapToLadder` (unused) vs. the inline `reduce` in `_theremin` | The helper exists; the caller reimplements it |
| `npm start` and `npm run dev` | `package.json` | Byte-identical commands |

### Outdated-looking dependencies

`@mediapipe/tasks-vision@0.10.14` is a pinned, specific version rather than a range. As of
this documentation it is a 2024-era release of the Tasks Vision line; newer versions exist.
Pinning is the right call for reproducibility (the wasm, the JS glue and the `.task` model
must agree), but it does mean upgrades are manual and must touch all three pin sites.

### Dependencies critical to the application

| Critical | Consequence if unavailable |
|---|---|
| MediaPipe runtime + model | Hand tracking dies → `begin()` catches it → keyboard mode, with a toast. **The app still runs.** |
| Web Audio API | `AudioEngine.start()` throws `'Web Audio is not supported in this browser.'` → `begin()` fails → the user stays on the splash with the message. **The app does not run.** |
| Canvas 2D | Not guarded at all — `getContext('2d')` returning `null` would throw at construction time |
| `getUserMedia` | Guarded: `'This browser has no camera API. Try the keyboard mode.'` |
| `MediaRecorder` | Guarded by `ClipRecorder.supported`; only clip recording is lost |
| `localStorage` | Guarded by `try/catch`; only persistence is lost |

**Observation only — no changes were made to the project.**

---

## 16. Scripts & Commands

### From `package.json`

| Command | Runs | Purpose |
|---|---|---|
| `npm start` | `npx --yes serve@14 -l 5173 .` | Serve the repo root as static files on `http://localhost:5173`. `--yes` suppresses the npx install prompt; `-l` is `--listen` |
| `npm run dev` | *identical to `npm start`* | An alias for muscle memory. There is no watch mode, no HMR, and none is needed — reload the page |
| `npm run vendor` | `node scripts/vendor.mjs` | Download the MediaPipe runtime and model into `vendor/` and `models/` (~26 MB, git-ignored) so the app runs with no third-party CDN |

### There is no…

| Category | Status |
|---|---|
| **Build** | None. The source *is* the artifact |
| **Test** | None. No test runner, no test files, no `npm test` |
| **Lint** | None. No ESLint/JSHint config |
| **Format** | None. No Prettier/EditorConfig — formatting is consistent by hand (2-space indent, single quotes, semicolons, banner comments) |
| **Database / migration** | Not applicable |
| **Deployment** | None. No deploy script, no CI |
| **Production startup** | Not applicable — static hosting has no start command |

### Equivalent commands without npm

Anything that serves the directory over HTTP works:

```bash
python3 -m http.server 5173          # Python
php -S localhost:5173                # PHP
npx http-server -p 5173              # alternative Node server
ruby -run -e httpd . -p 5173         # Ruby
```

Opening `index.html` via `file://` **does not work** — ES modules are blocked by CORS on
the `file:` scheme, and `getUserMedia` requires a secure context.

### `scripts/vendor.mjs` — what it actually does, step by step

```
▸ @mediapipe/tasks-vision@0.10.14
  1. rm -rf .vendor-tmp ; mkdir .vendor-tmp
  2. npm pack @mediapipe/tasks-vision@0.10.14 --silent     (cwd = .vendor-tmp)
  3. find the single *.tgz produced; throw if none
  4. rm -rf vendor/tasks-vision ; mkdir -p vendor/tasks-vision
  5. tar xzf <tgz> -C vendor/tasks-vision --strip-components=1
  6. delete every *.map, *.cjs and *.d.ts  ("keep only what the browser actually loads")
  7. rm -rf .vendor-tmp

▸ hand_landmarker.task
  8. mkdir -p models
  9. fetch(MODEL_URL); throw on !res.ok with the HTTP status
 10. stream the body to models/hand_landmarker.task.part
 11. rename .part → .task            ← atomic: a partial download never looks complete

✅ / ❌  on failure: print the error, remind the user the CDN fallback still works, exit 1
```

**Requirements:** Node ≥ 18 (global `fetch`, `node:stream/promises`, top-level `await`),
plus `npm` and `tar` on `PATH`. On Windows, `spawn` is given `shell: true` so both resolve.

---

## 17. Testing

### Testing framework

**There is none.** No Jest, Vitest, Mocha, Jasmine, AVA, Node test runner, Playwright,
Cypress, Puppeteer, Testing Library, or any other testing tool is present or referenced.

Evidence:
- No `test` script in `package.json`.
- No `devDependencies` at all.
- No `test/`, `tests/`, `__tests__/`, `spec/`, `e2e/` directory.
- No `*.test.js`, `*.spec.js`, `*.test.mjs` file anywhere in the repository.
- No test configuration (`jest.config`, `vitest.config`, `playwright.config`, …).
- No CI workflow that could run tests.

### Test structure / unit / integration / E2E

Not applicable — none exist at any level.

### What is currently tested

**Nothing automated.** All verification is manual: run `npm start`, open the page, wave at
the camera.

### What appears to be missing

The codebase is unusually well suited to unit testing in places, which makes the absence
notable. Ranked by value-for-effort:

**Tier 1 — pure functions, trivially testable, zero mocking needed (`js/music.js`)**

| Function | Cases worth covering |
|---|---|
| `buildLadder` | Correct ascent for every scale; octave wrapping at `i % steps.length`; the `SCALES[id] \|\| SCALES.major` fallback; `count` values 7/10/14/18/24; boundary octaves 2 and 6 |
| `chordFromLadder` | Diatonic stacking in every scale; the overflow branch (`idx >= ladder.length`) transposing up an octave; `size` other than 3 |
| `midiToName` | Sharp spelling; the negative-MIDI double-mod (`((m%12)+12)%12`); octave numbering (`60 → "C4"`) |
| `midiToFreq` | `69 → 440`; octave doubling; fractional MIDI input |
| `snapToLadder` | Ties, out-of-range values above and below the ladder |
| `KEY_MAP` | 24 entries; correct `r*8+i` values; no duplicates |

**Tier 2 — pure colour maths (`js/themes.js`)**

`hexToRgb` (3-digit expansion, `NaN` → mid-grey), `withAlpha`, `mix` (t=0, t=1, rounding),
`isLight` (the 150 luminance boundary), and `hsl()` round-tripping to valid 6-digit hex.

**Tier 3 — logic classes, testable with light fakes**

- `Transport` — `beatMs`/`loopMs`/`phase` arithmetic; `setBpm` phase preservation; the
  quantise formula including the `% loopMs` wrap; the 400-event FIFO cap; and especially
  the wrap-around `fire(lastPos, loop) + fire(-1, pos)` window logic, which is the most
  error-prone code in the project. `Transport` takes `engine` and `instruments` by
  injection, so both can be simple spies.
- `Instruments._zones` — key boundaries partitioning [0,1] exactly; string positions at
  `(i+0.5)/n`; and the `perOctave` calculation (which, as noted in §23, is always 7).
- `Instruments` voice-id namespacing and the orphan reaper — feed synthetic `Hand` arrays
  and assert which ids are released.

**Tier 4 — integration / E2E, harder but valuable**

- A headless-Chrome run with `--use-fake-device-for-media-capture` to exercise
  `openCamera` → `loadModel` → `frame` without a real camera.
- Assert the model-loading fallback chain by blocking the CDNs and confirming the app
  reaches keyboard mode rather than dead-ending.
- Snapshot the `localStorage` blob across a save/load round-trip.

**What is genuinely hard to test** and would likely stay manual: gesture recognition
thresholds, audio quality, and anything that depends on real hand movement or real
`AudioContext` timing.

---

## 18. Error Handling

### How errors are generated

Errors originate from four sources, and the project treats each differently:

| Source | Example | Strategy |
|---|---|---|
| **Browser capability gaps** | No `AudioContext`, no `getUserMedia`, no `MediaRecorder` | Detect and throw/return a human-readable message |
| **Permission / hardware** | Camera denied, camera busy, no camera, insecure page | Map `DOMException.name` to plain English |
| **Network** | CDN unreachable, model 404 | Try the next source; fall back to a degraded mode |
| **Expected runtime races** | Stopping an already-stopped oscillator, disconnecting a dead node, `localStorage` unavailable, a rejected fullscreen request | Swallow with a commented empty `catch` |

### The complete inventory of error handling

| # | Location | Guard | Behaviour |
|---|---|---|---|
| 1 | `AudioEngine.start` | `if (!Ctx) throw` | `'Web Audio is not supported in this browser.'` — fatal; the user cannot start |
| 2 | `AudioEngine.resume` | `try { await ctx.resume() } catch {}` | Comment: `/* user gesture still pending */` |
| 3 | `Voice.release` | `try { o.stop(stopAt) } catch {}` ×2 | Comment: `/* already stopped */`, `/* ignore */` |
| 4 | `Voice.release` | `setTimeout(() => { try { out.disconnect() } catch {} })` | Comment: `/* ignore */` |
| 5 | `HandTracker.openCamera` | `if (!navigator.mediaDevices…) throw` | `'This browser has no camera API. Try the keyboard mode.'` |
| 6 | `HandTracker.openCamera` | `catch (err)` + a 4-entry name→message map | Rethrows a friendly `Error`; unknown names get `'Camera error: ' + err.message` |
| 7 | `HandTracker.loadModel` | per-source `try/catch`, collecting `failures[]` | Falls through to the next source; on exhaustion sets `this.error` and throws a one-line remedy message |
| 8 | `HandTracker.loadModel` | GPU `try` → CPU `catch` | Silent delegate downgrade |
| 9 | `HandTracker._firstReachable` | `try { HEAD } catch {}` | Comment: `/* try the next one */` |
| 10 | `HandTracker.detect` | `try { detectForVideo } catch { return this.hands }` | A failed inference reuses the previous frame's hands — **no visible glitch** |
| 11 | `main.saveSettings` | `try { setItem } catch {}` | Comment: `/* private mode */` |
| 12 | `main.loadSettings` | `try { getItem + parse } catch { return null }` | Corrupt or unavailable storage → defaults |
| 13 | `main.begin` — inner | `catch (modelErr)` around `loadModel` only | `console.warn(modelErr, tracker.error)`, force keyboard mode, tick `#tglKeyboard`, toast after 900 ms for 7 s. **The app still starts.** |
| 14 | `main.begin` — outer | `catch (err)` around everything | `console.error`, re-enable the button, restore its label, put `err.message` into `#startHint` tinted `var(--accent)`, toast for 5 s |
| 15 | `main.toggleFullscreen` | `?.call(el).catch(() => {})` | Silent |
| 16 | `main.onClip` | `if (!ClipRecorder.supported)` → toast; `try { clip.start() } catch (err) { toast(err.message) }`; `if (blob && blob.size)` else `'Nothing was captured'` | Three separate guards on one flow |
| 17 | `main.onPoster` | `if (!blob) toast('Could not build the poster')` | `toBlob` can yield null |
| 18 | `ClipRecorder.start` | `if (!supported) throw`; `if (this.recording) return` | Re-entrancy guard |
| 19 | `ClipRecorder.stop` | `if (!recorder \|\| !recording) resolve(null)` | Never hangs |
| 20 | `AudioEngine.noteOn/noteOff/noteBend/pluck/drum/click` | `if (!this.ready) return` / `if (!v) return` | Every audio entry point is safe to call before `start()` |
| 21 | `music.buildLadder` | `SCALES[scaleId] \|\| SCALES.major` | A bad scale id degrades to major |
| 22 | `themes.hexToRgb` | `if (Number.isNaN(n)) return {128,128,128}` | A malformed colour renders grey, never throws |
| 23 | `visuals.render` | `if (this.opts.showCam && f.video && f.video.readyState >= 2)` | Never draws a video with no data |
| 24 | `scripts/vendor.mjs` | top-level `try/catch` → message + `exit(1)` | Explicitly tells the user the app still works via CDN |
| 25 | `vendor.mjs` `run()` | `p.on('error', reject)`, non-zero exit → reject | Missing `npm`/`tar` surfaces clearly |
| 26 | `vendor.mjs` | `if (!res.ok) throw new Error('model download failed: HTTP ' + status)` | |

### How errors propagate

There is exactly **one** propagation chain, and it is deliberately shallow:

```
HandTracker.openCamera / loadModel
        │ throw new Error(friendly message)
        ▼
main.begin()
        ├── inner catch: ONLY around loadModel
        │      → console.warn(modelErr, tracker.error)
        │      → state.keyboardInput = true ; #tglKeyboard.checked = true
        │      → setTimeout(toast(msg + ' Keyboard notes are on instead.', 7000), 900)
        │      → EXECUTION CONTINUES — the overlay still dismisses, the loop still starts
        │
        └── outer catch: everything else (audio failure, camera failure)
               → console.error(err)
               → btn.disabled = false ; btn.textContent = original
               → #startHint.textContent = err.message ; colour = var(--accent)
               → toast(err.message, 5000)
               → the user stays on the splash and can retry or choose keyboard mode
```

Everywhere else, errors are handled at the point of failure and never rethrown. There is no
global `window.onerror`, no `unhandledrejection` handler, and no error boundary — an
unexpected throw inside `frame()` would stop the render loop silently (the `requestAnimationFrame`
for the *next* frame is scheduled at the top of `frame()`, so one bad frame does not kill
the loop, but a throw before that line would).

### User-facing errors

Two channels, used consistently:

| Channel | Element | Used for |
|---|---|---|
| **Toast** | `#toast`, `role="status" aria-live="polite"` | Transient: failures, confirmations, mode hints, tips. Default 2.6 s; 5 s for boot failures; 7 s for the model-fallback explanation |
| **Start hint** | `#startHint` | Persistent: the pre-flight secure-context warning, and boot errors (recoloured to `var(--accent)`) |

Every user-facing message is written in **plain language with a suggested action** — there
are no error codes and no stack traces shown to users. The full list:

```
'Web Audio is not supported in this browser.'
'This browser has no camera API. Try the keyboard mode.'
'Camera permission was denied. Allow it in the address bar, or switch to keyboard mode.'
'No camera found on this device. Keyboard mode still works.'
'The camera is busy in another app. Close it and try again.'
'Cameras need a secure page (https:// or localhost).'
'Camera error: <raw message>'
'Could not load the hand-tracking model. Check your connection, or self-host it with `npm run vendor`.'
'…  Keyboard notes are on instead.'
'Cameras need https:// — open this page over a secure connection, or use keyboard mode.'
'Clip recording is not supported here'
'This browser cannot record audio clips.'
'Nothing was captured'
'Could not build the poster'
'Something went wrong'
```

### Logging

Deliberately minimal — **two** console calls in the entire application:

| Call | Location | Content |
|---|---|---|
| `console.warn(modelErr, tracker.error)` | `main.js:436` | The friendly error plus the joined per-source failure detail |
| `console.error(err)` | `main.js:459` | The raw boot error |

`HandTracker.error` accumulates the diagnostic string
`"<url>: <message> | <url>: <message> | …"` for exactly this purpose. There is **no
remote logging, no telemetry, no analytics and no error reporting service** — consistent
with the project's privacy stance.

### Retry behaviour

There is **no automatic retry of a failed operation**. What exists instead is *fallback
chaining* — try a different thing rather than the same thing again:

| Situation | Chain |
|---|---|
| Model file | `models/hand_landmarker.task` → Google Storage |
| Runtime | `vendor/tasks-vision` → jsDelivr → unpkg |
| Delegate | GPU → CPU |
| Clip mime | webm-opus → webm → mp4 → ogg-opus → browser default |
| Panner | `createStereoPanner()` → `createGain()` |
| Fullscreen | `requestFullscreen` → `webkitRequestFullscreen` |
| Handedness | `res.handedness[i][0].categoryName` → `i === 0 ? 'Right' : 'Left'` |

Manual retry is always available: the start button is re-enabled on failure.

### Fallback behaviour

The project's defining error-handling characteristic is that **almost nothing is fatal**:

| Failure | Result |
|---|---|
| Model won't load | Keyboard mode; everything else works |
| Camera denied | Stay on the splash with a clear message; "Use keyboard instead" is one click away |
| `localStorage` blocked | Defaults; no persistence |
| `MediaRecorder` missing | Clip button toasts; every other feature works |
| `StereoPannerNode` missing | Mono output via a plain gain node |
| Detection throws | The previous frame's hands are reused |
| Bad colour value | Mid-grey |
| Bad scale id | Major |
| `toBlob` fails | A toast |
| Web Audio missing | **The only genuinely fatal case** |

---

## 19. Security

### Threat model

Air Piano has an unusually small attack surface: it is a static page with no server, no
database, no user accounts, no user-generated content, no uploads and no third-party
scripts other than a pinned CDN library. The realistic concerns are (a) what happens to the
camera stream, (b) supply-chain trust in the CDN, and (c) what a hostile actor with local
access to the browser could do.

### Security mechanisms currently implemented

| Mechanism | Where | Effect |
|---|---|---|
| **Camera data never leaves the device** | Architectural | The `MediaStream` is consumed by `<video>` → `detectForVideo` → canvas. No `fetch`/`XHR`/`WebSocket`/`sendBeacon` ever carries pixel data. Verifiable by grep: the only outbound calls are the three asset requests in §13 |
| **Microphone never requested** | `hands.js:70` | `getUserMedia({ audio: false, video: {…} })` — explicit |
| **Secure-context awareness** | `main.js:586` | Warns before the user tries, when not on HTTPS/localhost |
| **Permission handled, never assumed** | `hands.js:77-85` | Four `DOMException` types mapped to actionable messages; the app functions when denied |
| **Pinned dependency version** | `hands.js:19-20`, `vendor.mjs:22` | `@mediapipe/tasks-vision@0.10.14` exactly — no floating range that could silently change |
| **Self-hosting escape hatch** | `npm run vendor` | Removes the CDN from the trust boundary entirely |
| **No `eval` / `new Function` / `innerHTML` with user data** | Everywhere | `innerHTML` is used twice, both with **developer-controlled** strings (`buildSwatches` writes `t.accent`/`t.name` from the hard-coded `THEMES` array; `wrap.innerHTML = ''` clears) |
| **No cookies, no tokens, no PII** | Everywhere | Nothing to steal, nothing to expire, no CSRF surface |
| **Storage failures are non-fatal** | `main.js:81, 87` | A hostile or restrictive storage policy cannot break the app |
| **Downloads are user-initiated and same-origin** | `loop.js:180` | Object URLs are revoked after 4 s |
| **No external analytics or telemetry** | Everywhere | No third-party beacons |
| **`rel="preconnect"` only** | `index.html:10-11` | Preconnect opens a connection; it does not execute anything |

### Potential security concerns worth reviewing

These are **observations for a reviewer**, not exploits, and nothing was exploited or
changed.

**1. No Subresource Integrity (SRI) on the CDN runtime.**
`js/hands.js` dynamically imports `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs`
with no integrity hash. A compromised CDN, or a hostile network in a non-HTTPS deployment,
could serve arbitrary JavaScript that would run with full page privileges — including
access to the camera stream the page has already been granted. Dynamic `import()` cannot
carry an `integrity` attribute today, which is a real constraint, but the mitigation
already exists and is documented: `npm run vendor` removes the CDN from the trust boundary.
For any deployment where the camera matters, self-hosting is the security-relevant choice,
not merely an offline convenience.

**2. No Content-Security-Policy.**
There is no CSP meta tag and no server to send a header. A CSP such as
`script-src 'self' https://cdn.jsdelivr.net https://unpkg.com; connect-src 'self'
https://storage.googleapis.com …` would meaningfully constrain what a compromised
dependency could do. Note that any CSP would need `'wasm-unsafe-eval'` for MediaPipe.

**3. `localStorage` contents are trusted on read.**
`applySaved` does `Object.assign(state, saved.state)`, `Object.assign(visuals.opts, …)` and
`Object.assign(engine.params, …)` with no type or range validation. Anyone who can write to
the origin's storage (a local user, a browser extension, or XSS via some *other* page on
the same origin) can inject arbitrary property values. The realistic impact is low — the
consequences are a broken UI, a silent app, or `NaN` propagating into Web Audio parameters
(which throws inside `setValueAtTime` and could stop the render loop) — but it is a genuine
"trust boundary crossed without validation". A schema check in `applySaved`, or clamping
the numeric params, would close it. This matters more if the app is ever embedded on an
origin shared with other content.

**4. `Object.assign` into a shared object and prototype pollution.**
`Object.assign(state, saved.state)` with a crafted `__proto__` key does **not** pollute
`Object.prototype` (`Object.assign` copies own enumerable properties and `__proto__` on a
`JSON.parse` result is a plain own property, not a setter) — so this specific pattern is
safe as written. Worth noting explicitly so a reviewer does not flag it as a false positive.

**5. Theme values are injected into CSS custom properties.**
`ThemeManager.apply` calls `root.style.setProperty('--accent', this.theme.accent)` with a
value that, on the custom path, comes from `<input type="color">` (browser-constrained to
`#rrggbb`) but on the *restore* path comes from `localStorage`. `setProperty` with a
malformed value is rejected by the CSSOM rather than executed, and CSS custom properties
cannot execute script, so the impact is cosmetic. Still, it is the one place a stored
string reaches a style API.

**6. No `Permissions-Policy` / no explicit camera release.**
`HandTracker.stop()` exists but is never called (§23), so the camera track stays live —
and the browser's camera indicator stays lit — for the entire session, even if the user
switches to keyboard mode after tracking fails. The stream is released only when the tab
closes. This is a privacy-perception issue rather than a data-leak (nothing is transmitted
either way), but for a project whose headline claim is about camera privacy it is the most
visible gap.

**7. `download()` writes a caller-supplied filename.**
`a.download = filename` where filename is built from `stamp()` and a fixed prefix — fully
developer-controlled, no user input. No path traversal is possible (`download` filenames
are sanitised by the browser regardless). Noted for completeness.

**8. Deployment prerequisites are security-relevant.**
Serving over plain HTTP means `getUserMedia` will refuse (so the app degrades safely), but
it also means the CDN import could be tampered with in transit. HTTPS is required for
function *and* for integrity.

### What is explicitly NOT a concern here

- No SQL/NoSQL injection (no database).
- No XSS from user content (there is no user content; the only `innerHTML` writes are from
  a hard-coded array).
- No CSRF (no state-changing requests).
- No authentication bypass (no authentication).
- No secrets in the repository (there are none, anywhere).
- No `postMessage`, no iframes, no `window.open`, no dynamic script injection.

### Secrets

**No secrets, keys, tokens, passwords or credentials exist in this project, and none are
reproduced in this document.** There is nothing to rotate and nothing to redact.

---

## 20. Performance

Every claim below is traceable to a specific line of code.

### Caching

| Cache | Location | Effect |
|---|---|---|
| Reverb impulse response | `audio.js:162` | The 2.6-second stereo IR is generated **once** in `start()` and reused by every note forever. Regenerating it per note would be catastrophic |
| White-noise buffer | `audio.js:194` | 2 seconds of noise, generated once, shared by the snare, hat, clap and the harp's pick transient |
| Aurora blobs | `themes.js:312` | 5 blob descriptors created lazily on first draw, then reused; nulled only on a style change |
| Starfield points | `themes.js:345` | 150 points created lazily; regenerated only when `this.stars.w !== w` (i.e. on resize) |
| Analyser typed arrays | `audio.js:155-156` | `Float32Array(2048)` and `Uint8Array(1024)` allocated once, refilled in place every frame — **zero per-frame allocation** for analysis |
| Previous hand result | `hands.js:157-159` | `this.hands` is returned when detection is skipped, so downstream code always sees data |
| Tip velocity history | `hands.js:234` | `_prev` Map, one entry per `label+index` |
| Zone layout | `instruments.js:38` | `zones` is rebuilt only on `rebuild()`/`setMode()`, not per frame |

### The single most important optimisation: adaptive detection cadence

Documented in full in §10. In one line:

```js
const interval = Math.min(200, Math.max(16, this.detectCost * 1.1));
```

Inference is the dominant cost in the frame (it is synchronous and on the main thread), so
the tracker measures itself and samples between 60 Hz and 5 Hz. **Rendering therefore stays
smooth on slow hardware; only tracking granularity degrades** — exactly the right trade for
a visual instrument. This is the difference between "unusable on a low-end laptop" and
"slightly laggy hands".

### Rendering optimisations

| Technique | Location | Rationale |
|---|---|---|
| Opaque canvas context | `visuals.js:15` | `getContext('2d', { alpha: false })` — the compositor can skip blending the canvas with the page |
| DPR capped at 2 | `visuals.js:37` | `Math.min(devicePixelRatio, 2)` — a 3× phone would otherwise paint 2.25× more pixels for no visible gain |
| Transform-based scaling | `visuals.js:43` | `setTransform(dpr,0,0,dpr,0,0)` once, so all drawing code works in CSS pixels with no per-call multiplication |
| Waveform decimation | `visuals.js:346` | `step = max(2, floor(wave.length / min(w, 480)))` — the 2048-sample buffer is drawn as at most 480 points |
| Spectrum decimation | `visuals.js:375-381` | 1024 bins → 56 bars, and only the lower 62 % of bins are sampled (the top is near-silent) |
| Level sub-sampling | `audio.js:453` | RMS over every 4th sample — 4× cheaper, statistically equivalent |
| Single batched skeleton path | `visuals.js:257-262` | One `beginPath`/`stroke` for all 21 bones of a hand, not 21 strokes |
| `shadowBlur` used sparingly | throughout | Canvas shadows are expensive; they are set and immediately reset around small regions |
| Hard pool caps | `visuals.js:60, 69, 311`; `loop.js:84, 125` | Particles 700, ripples 90, trail points 22/finger, loop events 400, ghosts 60 — bounded memory and bounded per-frame work under any input |
| Age-based pruning | `_particles`, `_ripples`, `_trails`, ghosts | Reverse-iterated `splice` so removal during iteration is safe |
| Two-pass ribbon, not N-pass | `visuals.js:353` | The glow effect is two strokes, not a blur filter |

### Audio optimisations

| Technique | Location | Rationale |
|---|---|---|
| Self-terminating one-shots | `pluck`, `drum`, `click` | Every node gets an explicit `stop(t)`; the browser garbage-collects the subgraph. No pooling needed |
| Delayed disconnect on release | `audio.js:567` | `setTimeout(() => out.disconnect(), (rel+0.6)*1000)` — the one place sustained voices are cleaned up |
| Shared FX buses | `audio.js:181-188` | One convolver and one delay line for the whole app, fed by per-voice send gains, rather than per-voice effects |
| `setTargetAtTime` for all parameter changes | throughout | Exponential approach on the audio thread — no zipper noise, no per-frame `AudioParam` scheduling from JS |
| Level normalisation by oscillator count | `audio.js:503` | `0.3 / sqrt(oscCount)` avoids a compressor-slamming supersaw |
| Master compressor | `audio.js:143-148` | Ten simultaneous voices plus reverb and echo would otherwise clip |
| Voice reuse on the same id | `audio.js:274` | `noteOn` with an existing id **glides** rather than allocating a new voice — this is what makes the theremin cheap |

### Database optimisation

Not applicable.

### API optimisation

| Technique | Location |
|---|---|
| `rel="preconnect"` to both asset hosts | `index.html:10-11` — saves DNS + TLS on the model load |
| `HEAD` (not `GET`) for the reachability probe | `hands.js:137` — no body transferred |
| The last source is never probed | `hands.js:139` — one fewer round trip |
| Vendoring removes the network entirely | `npm run vendor` |
| Runtime pruning during vendoring | `vendor.mjs:57-61` — `.map`, `.cjs`, `.d.ts` deleted, so the served payload is smaller |

### Lazy loading

| What | How |
|---|---|
| MediaPipe runtime | Dynamic `import()`, only inside `loadModel`, only after the user clicks Start |
| `AudioContext` and the whole audio graph | Created in `begin()`, never at page load |
| Aurora blobs / starfield | Created on first draw of that style |
| Camera stream | Requested only on the "Enable camera & play" path |

The initial page load is therefore just `index.html` + `style.css` + eight small ES modules
— roughly 60 KB uncompressed, with no images (the favicon is an inline SVG data URI) and no
web fonts (the CSS falls back through `Inter` to system fonts, but no font file is loaded).

### Pagination

Not applicable. The closest analogues are the FIFO caps listed above.

### Background processing

None. One `requestAnimationFrame` loop, plus the Web Audio rendering thread (which the
browser manages) and MediaPipe's WebAssembly execution (synchronous, on the main thread —
hence the adaptive cadence).

### Potential bottlenecks

Supported by the code, in descending order of likely impact:

1. **`landmarker.detectForVideo` on the main thread** — the dominant cost. Mitigated by the
   adaptive interval, but the *mitigation* is a lower tracking rate, not lower cost. Moving
   inference to a Web Worker with `OffscreenCanvas` would be the single biggest structural
   improvement; MediaPipe supports this pattern.
2. **`ctx.shadowBlur`** — used in `_skeleton` (per joint, 21 per hand), in the keys glow, in
   the harp glow and twice per ribbon pass. Canvas shadows are among the most expensive 2-D
   operations; on a low-end GPU this is the second-largest cost after inference.
3. **The particle pool at its cap** — 700 particles × (one `arc` + `fill` each, under
   `globalCompositeOperation = 'lighter'`). Reachable by drumming energetically (22
   particles per hit) or fast key work (16 per note).
4. **The harp's per-string wobble path** — for each glowing string, a `lineTo` every 12 px
   down 84 % of the screen height (≈60 segments at 1080p), plus a `sin` per point, plus a
   `shadowBlur`. With `range = 24` and a fast sweep, that is 24 wobbling strings at once.
5. **`_zones` text rendering in keys mode** — `fillText` per key per frame, with a `font`
   string rebuilt each time (`ctx.font = \`600 ${Math.min(13, kw*0.32)}px …\``). Setting
   `ctx.font` is a known-costly property assignment; it is done `range` times per frame.
6. **Chord + arpeggiator + loop playback simultaneously** — each fingertip can spawn three
   voices, ten fingertips is 30 voices, plus loop replay voices, each with 2–4 oscillators,
   a filter, a gain, a panner, an LFO and two send gains. The compressor prevents clipping;
   it does not prevent CPU load.
7. **`Voice.retune` on every live voice** — dragging the Brightness or Resonance slider
   calls `retune` for every voice in the map on every `input` event.

**Not a bottleneck, despite appearances:** the `saveSettings()` call attached to nearly
every control writes a ~1 KB JSON string synchronously on each `input` event. Dragging a
slider fires this dozens of times per second. `localStorage` writes are synchronous and
block the main thread — measurable, but at this payload size it stays well under a
millisecond. Worth knowing before adding more data to the blob.

---

## 21. Deployment

### How the project is deployed

**As static files.** There is no build, no compilation, no bundling and no server-side
runtime. Deployment is: copy the repository contents to any HTTPS-capable static host.

**Important: there are no deployment configuration files in the repository.** No
`vercel.json`, `netlify.toml`, `.github/workflows/`, `Dockerfile`, `docker-compose.yml`,
`nginx.conf`, `Procfile`, `app.yaml`, `firebase.json` or `_headers`. The README names
Vercel, Netlify and GitHub Pages as suitable hosts, but nothing is configured for any of
them. A deployer must set the host up manually — which, for a directory of static files
with no build command, is nearly nothing.

### Required infrastructure

| Requirement | Why | Hard requirement? |
|---|---|---|
| A static file host | To serve `index.html`, `css/`, `js/` | Yes |
| **HTTPS** (or `localhost`) | `getUserMedia` refuses on insecure origins | Yes, for camera mode |
| Correct MIME types for `.js`/`.mjs` | ES modules are rejected with a wrong `Content-Type` | Yes |
| Correct MIME for `.wasm` and `.task` | Only when self-hosting the model | Self-hosting only |
| CDN egress allowed (jsDelivr / unpkg / Google Storage) | For the tracker, unless vendored | No — vendoring removes it |
| Node ≥ 18, `npm`, `tar` | Only to run `npm run vendor` | Build-machine only |

Not required: a database, an application server, a container runtime, a queue, a cache, a
CDN of your own, environment variables, or secrets management.

### Build process

**There is none.** The files in the repository are the files that get served, byte for byte.

The single optional pre-deploy step is asset vendoring:

```bash
npm run vendor      # populates vendor/ (~25 MB) and models/ (~1 MB)
```

Both directories are in `.gitignore`, so if you want them deployed you must either run the
script on the build machine and deploy the working directory, or un-ignore them and commit
~26 MB of binaries (not recommended for a Git repository, and the `.gitignore` comment
makes the intent clear).

### Environment configuration

None. There is nothing to configure per environment — no API base URLs, no feature flags,
no environment variables. The same files work identically in development and production.
The one environment-dependent behaviour is automatic:

```js
if (!window.isSecureContext && location.hostname !== 'localhost') { /* warn */ }
```

And because every asset URL is derived from `import.meta.url`
(`const ROOT = new URL('../', import.meta.url)`), the app works unchanged at a domain root
*or* in a sub-directory — which is exactly what GitHub Pages project sites need.

### Production startup

Not applicable — static files have no start command. The "startup" is the browser loading
`index.html`.

### Hosting — concrete recipes

**GitHub Pages**
```
Settings → Pages → Source: Deploy from a branch → Branch: main / (root)
```
Served over HTTPS at `https://<user>.github.io/air_piano/`. The sub-path works because of
the `import.meta.url` resolution. Note that Pages will not serve the git-ignored `vendor/`
and `models/` directories unless they are committed.

**Netlify** — Build command: *(leave empty)*. Publish directory: `.`
**Vercel** — Framework preset: Other. Build command: *(none)*. Output directory: `.`
**Cloudflare Pages** — Build command: *(none)*. Output directory: `/`
**Any web server** — copy the directory into the document root; ensure HTTPS and correct
MIME types.

**Local**
```bash
npm start                       # http://localhost:5173  (serve@14 via npx)
python3 -m http.server 5173     # equivalent
```
`localhost` is treated as a secure context by browsers, so the camera works without TLS.

### Docker

No Dockerfile exists. If one were wanted, the whole application is a static directory, so
any static-serving base image would suffice — there is no build stage, no dependency
install and no runtime.

### CI/CD

**None.** No `.github/` directory, no workflows, no pipeline configuration of any kind.
There is nothing to run in CI today anyway: no tests, no lint, no build. The obvious first
CI job would be a lint step, followed by unit tests for `js/music.js` and `js/themes.js`
(§17, Tier 1–2).

### Database deployment / migrations

Not applicable.

### Deployment checklist (derived from the code)

1. Serve over HTTPS.
2. Verify `.js`/`.mjs` are served as JavaScript.
3. Decide CDN vs. vendored: if the deployment is offline, air-gapped, behind a strict CSP,
   or security-sensitive, run `npm run vendor` and deploy `vendor/` and `models/` too.
4. If a CSP is applied, allow the CDN hosts and `'wasm-unsafe-eval'`.
5. Open the page and confirm the start overlay does **not** show the "Cameras need https://"
   hint — that hint appearing in production means the secure-context check failed.

---

## 22. Git & Development History

### The history, in full

```
b44ae94  2026-07-29  Claude
         Add Air Piano — webcam gesture synth with themeable reactive visuals
         14 files changed, 4011 insertions(+)
```

**There is exactly one commit.** The entire project — every file, every feature — arrived
in a single squashed commit. There is therefore no incremental history to mine: no
refactors, no reverts, no bug-fix commits, no architectural pivots recorded in the log.

### Branches

| Branch | Note |
|---|---|
| `claude/dynamic-responsive-website-s55nm0` | Present locally and on `origin`; this is where the initial commit lives |
| `claude/project-technical-documentation-o8jra9` | The current branch — created for this documentation work |

There is no `main`/`master` branch in this clone. Both branches exist on `origin`.

### What the commit message tells us about intent

The commit body is unusually detailed and reads as a design document. It groups the work
into four themes, which map cleanly onto the code:

1. **Four instruments** — with a one-line statement of each mode's control metaphor
   (fingertips / sweep velocity / continuous snapped pitch / strike velocity).
2. **Look and feel** — 12 themes + custom palette + generator; 5 audio-reactive
   backgrounds; "every colour, canvas included, derives from the palette"; the light-palette
   ink flip; the desktop-rail-to-bottom-sheet transformation; DPR awareness; safe-area
   insets; `prefers-reduced-motion`; `localStorage` persistence.
3. **Novelty** — the loop station with quantise and ghost hands; scale locking; chord mode;
   arpeggiator; metronome; the clip recorder ("straight off the audio graph"); poster
   export; the keyboard fallback.
4. **Robustness** — three items, each of which is a specific, identifiable code decision:
   - *"detection cost is measured and drives an adaptive sampling interval, so rendering
     never stalls on slow hardware"* → `hands.js:169-175`
   - *"runtime and model resolve local-first (npm run vendor) then CDN, with URLs built
     from import.meta.url so sub-directory deploys work"* → `hands.js:15-26`
   - *"if tracking cannot load, the app falls back to keyboard input instead of stranding
     the player on the splash screen"* → `main.js:432-439`

It closes with the privacy claim: *"The camera feed never leaves the device; there is no
backend."*

### Important architectural decisions visible in the code (not in the history)

Because there is no incremental history, these must be inferred from the code itself. Each
is supported by a comment or a structural choice:

| Decision | Evidence |
|---|---|
| **Normalise coordinates once, at the source** | `hands.js` header: *"Everything downstream consumes the normalised `Hand` objects produced here, so screen-space maths lives in one place."* Mirroring and handedness swapping happen in `_readHand` and nowhere else |
| **One canvas, layered painting** | `visuals.js` header documents the exact layer order; the `<video>` is deliberately hidden so there is one compositing surface, not two |
| **String-prefixed voice ids as a namespace** | `Right0-1`, `th-Left`, `kb-3`, `loop-42`, `+k` suffixes — the reaper in `update()` depends on these prefixes |
| **Events, not audio, for the looper** | `playEvent` reconstructs sound from note data, so loops obey current synth settings |
| **Palette as data, not CSS, for the canvas** | `state.palette` is threaded through every frame payload because the canvas cannot read CSS custom properties |
| **Fallback chains instead of retries** | Every failure path tries a *different* thing (§18) |
| **Constants over configuration** | No config file; tuning values are named constants at the top of each module |
| **Injection over globals** | `Instruments`, `Transport` and `Visuals` all receive their collaborators in the constructor, which is what makes them unit-testable |

### Major milestones

There is one: **initial release**. Everything described in this document shipped together.

### Why parts of the project appear as they do

Where the history is silent, code comments explain intent — this project is unusually well
commented, with 8 banner headers and ~40 explanatory inline comments. The most informative:

- `hands.js:55` — *"Detection is synchronous and can be far more expensive than a frame. We
  measure it and back off so rendering never stalls on slow hardware."*
- `hands.js:9-13` — *"A self-hosted copy wins, so the app can run on a locked-down network
  or fully offline; public CDNs are the fallback so a plain `git clone` still works."*
- `main.js:433-434` — *"The camera works but tracking does not — still worth playing, so
  drop to keyboard input rather than dead-ending on the splash."*
- `css/style.css:107-108` — *"Immersive idle state: the bar fades back but stays clickable,
  so nothing ever becomes unreachable."*
- `visuals.js:324-325` — *"a fingertip that 'teleports' means tracking re-acquired the
  hand; start a new stroke instead of drawing a streak across the screen."*
- `themes.js:37-38` — *"Ink is what canvas overlays draw labels and guides with; it has to
  flip on light palettes or the key names vanish into the background."*
- `loop.js:39` — *"keep the phase so tempo changes don't jump the playhead."*
- `css/style.css:470` — *"wrap rather than hide options in a scroller."*

---

## 23. Known Issues & Technical Debt

Findings are split into **CONFIRMED** (verified directly against the code, with the exact
line, and in several cases verified by running the arithmetic) and **OBSERVATION** (a
judgement call, a risk, or a design opinion). Nothing here was changed.

### TODOs / FIXMEs

**CONFIRMED — there are none.** A grep for `TODO`, `FIXME`, `XXX` and `HACK` across all
`.js`, `.mjs`, `.html` and `.css` files returns zero matches.

---

### Dead code and unused exports

**CONFIRMED.** Verified by grepping every identifier across `js/` and `index.html`:

| Symbol | Declared | Status |
|---|---|---|
| `snapToLadder` | `music.js:65` | Exported, **never imported**. `_theremin` reimplements the same nearest-note search inline as a `reduce` (`instruments.js:193`) |
| `DRUM_PADS` | `music.js:92` | Exported, **never imported**. The literal `['kick','snare','hat','clap']` is written out twice instead (`instruments.js:229` and `:245`) |
| `BG_STYLES` | `themes.js:21` | Exported, **never imported**. The same five ids appear in `draw()`'s `switch` and in `index.html`'s `<button data-bg>` elements |
| `ThemeManager.byId(id)` | `themes.js:54` | **Never called.** Themes are passed as whole objects, never looked up by id — which also means a saved theme is restored from the stored copy, not re-resolved against `THEMES` |
| `ClipRecorder.elapsed` | `loop.js:174` | **Never read.** `startedAt` is maintained solely to feed this getter. Presumably intended to show a recording duration in the REC flag |
| `HandTracker.stop()` | `hands.js:144` | **Never called.** The camera track is therefore never explicitly released (see the security note in §19) |
| `HandTracker.detectFps` | `hands.js:59, 175` | Computed every detection, **never read**. The HUD's `fps` is the *render* rate from `main.js` |
| `HandTracker.source` | `hands.js:122` | Assigned on success, **never read**. Would be useful diagnostics ("loaded from unpkg") |
| `Transport.onCycle` | `loop.js:31, 115, 118` | Called on every loop wrap, but **never assigned** — it stays the default no-op. A hook with no consumer |
| `Transport.onChange` | `loop.js:32` | Assigned in `main.js:584` to an **empty function** with the comment *"HUD refresh happens in the frame loop"*. Called from `setBpm`, `toggleRecord`, `togglePlay`, `clear` and **`capture` — i.e. on every single note played while recording** — to do nothing |

**Explicit void-suppressed unused variables** (deliberate, but they mark leftovers):

- `themes.js:93` — `void a; void b;` after `const { a, b } = this.theme;` in `draw()`. The
  destructure is dead; the renderers read `this.theme.*` directly.
- `visuals.js:389` — `void level;` in `_spectrum(spec, pal, level)`. The parameter is
  passed by `render()` but unused.

**A dead branch:**

- `hands.js:106` — `onProgress(base.startsWith('.') ? 'Loading hand tracking…' : 'Fetching hand tracking…')`.
  `RUNTIME_SOURCES[0]` is produced by `new URL('vendor/tasks-vision', ROOT).href`, which is
  always an **absolute** URL (`http://…` / `https://…` / `file://…`), never a relative path
  starting with `.`. **Verified by execution**: all three entries return `false`. The
  "Loading" string is therefore unreachable and the button always says "Fetching hand
  tracking…", even when loading from a local copy.

**A vestigial line:**

- `instruments.js:355` — `live.add('__kb')` inside `update()`'s reaper. Keyboard voices use
  the `kb-` prefix and are already skipped two lines later by
  `if (id.startsWith('kb-') …) continue`, so `'__kb'` can never match any id and the line
  has no effect. It looks like a remnant of an earlier id scheme.

---

### Confirmed logic bugs

**1. `zones.perOctave` is always 7, regardless of scale.** *(CONFIRMED — verified by
running the arithmetic.)*

```js
// instruments.js:325
perOctave: Math.max(1, Math.round(n / (this.state.range / 7)))
```

`n` is `ladder.length`, and `buildLadder` is called with `count = state.range`, so
`n === state.range` **always**. The expression reduces to `round(range / (range/7))` = `7`
for every range. Evaluated for all five selectable ranges (7, 10, 14, 18, 24): the result
is `7` in every case.

`perOctave` is used by `visuals.js:164` to tint the octave-marker keys:

```js
withAlpha(i % zones.perOctave === 0 ? pal.accent2 : pal.accent, …)
```

So for a 5-note pentatonic or hirajoshi scale, the "octave" highlight lands on keys 0 and 7
rather than 0, 5 and 10 — it does not mark octaves. The correct expression is almost
certainly `SCALES[state.scale].steps.length`. **Impact: cosmetic only**; no sound is
affected.

**2. The Attack and Release sliders desynchronise from the engine after a reload.**
*(CONFIRMED.)*

`saveSettings` persists the whole `engine.params` object, including `attack` and `release`.
`applySaved` restores it with `Object.assign(engine.params, saved.audio)` — so the *engine*
has the saved values. But it then syncs only five sliders back to the DOM:

```js
// main.js:546-551 — cutoff, resonance, reverb, delay, volume … and nothing else
$('#rngCutoff').value = String(Math.round(engine.params.cutoff * 100));
$('#rngRes')   .value = …;  $('#rngReverb').value = …;
$('#rngDelay') .value = …;  $('#rngVolume').value = …;
```

`#rngAttack` and `#rngRelease` therefore show their HTML defaults (6 and 34) while the
engine uses the restored values. The inverse mapping is also non-trivial — the forward
mapping is `attack = 0.001 + (v/100)² × 1.2` and `release = 0.03 + (v/100)^1.8 × 3.2` —
which is very likely why they were skipped. **Impact: the two sliders lie until touched;
touching either immediately re-applies the displayed value.**

**3. Several user-visible toggles are not persisted.** *(CONFIRMED.)*

`saveSettings` omits them, so they silently reset on reload even though every other control
in the same panel is remembered:

| Control | Variable | Resets to |
|---|---|---|
| `#tglMetro` Metronome | `transport.metronome` | off |
| `#tglGhost` Ghost hands replay | `showGhosts` (module-scoped in `main.js`) | on |
| `#tglKeyboard` Keyboard fallback | `state.keyboardInput` | off (excluded from the saved `state` subset) |
| Mute | `engine.muted` | unmuted |

The `#tglGhost` case is the most confusing, because the DOM checkbox is `checked` in the
HTML and `showGhosts` initialises to `true` — so a user who turns ghosts *off* finds them
back on, with the checkbox also back on. Consistent, but not what "everything you change is
saved" (README) implies.

**4. `#tglGhost` only half-controls ghosts.** *(CONFIRMED.)*

`showGhosts` gates the `ghosts` array passed to `visuals.render` (the dashed *circles*), but
`Instruments.playEvent` always fires its ghost **ripple**:

```js
if (ghost) this.visuals.ripple(evt.x, evt.y, pal.accent2, 0.6, true);   // ghost defaults to true
```

`playEvent` is called from `Transport.update` with no second argument, so `ghost` is always
`true`. Turning the switch off removes the dashed circles but leaves the dashed ripples.

**5. `state.quantize` is one checkbox with two unrelated jobs.** *(CONFIRMED.)*

```js
bindSwitch('#tglQuantize', v => { transport.quantize = v; state.quantize = v; });
```

- In `Transport.capture` it snaps recorded event **times** to eighth notes.
- In `_theremin` it forces **pitch** snapping: `if (this.state.quantize || this.state.scale !== 'chromatic')`.

The second use is invisible from the label ("Quantize", in the Tempo section). Its only
observable effect is on the **chromatic** scale — for every other scale, pitch snapping is
already on unconditionally. So: a user who wants a genuinely continuous theremin glide must
select the Chromatic scale *and* leave Quantize off, and nothing in the UI says so.

**6. The keyboard fallback does not span three octaves at the default range.**
*(CONFIRMED.)*

`KEY_MAP` produces indices 0–23, but `keyboardNote` clamps:
`const idx = Math.min(this.ladder.length - 1, ladderIndex)`. With the default Range = 10,
every key mapping to index 9 or higher (that is, 15 of the 24 keys — most of the A row and
all of the Q row) plays the *same* top note. The README and the in-app Guide both promise
"three octaves of the current scale". The promise holds only at **Range = 24**.

**7. Recorded theremin gestures replay as static notes.** *(CONFIRMED.)*

`_theremin` emits an event only on the frame a voice is *created*
(`if (!this.engine.isOn(id)) { … this.emit(…) }`). Continuous pitch and volume changes are
never captured. A swooping theremin phrase therefore loops back as one flat note of
`dur: 0.6`. This is a reasonable simplification for an event-based looper, but it is
undocumented and surprising.

---

### Duplicated code

**CONFIRMED:**

| Duplication | Locations |
|---|---|
| `function clamp(v,a,b)` — identical bodies | `audio.js:571`, `hands.js:272` |
| `['kick','snare','hat','clap']` literal | `instruments.js:229`, `instruments.js:245` — while `music.js` exports `DRUM_PADS` with the same content, unused |
| Nearest-ladder-note search | `music.js:65` `snapToLadder` (unused) vs. the inline `reduce` at `instruments.js:193` |
| The five background style ids | `themes.js:21` (`BG_STYLES`, unused), `themes.js:275-281` (the `switch`), `index.html:81-85` (the buttons) — three lists to keep in sync manually |
| `npm start` / `npm run dev` | Byte-identical |
| The chord-voice suffix pattern `k===0 ? id : \`${id}+${k}\`` | `instruments.js:399`, `:542`, `:565`, `:570`, `:582` — five copies of the same id-derivation rule |

---

### Temporary workarounds

**CONFIRMED — none labelled as such.** The closest candidates are deliberate,
well-commented compensations rather than workarounds:

- `hands.js:223` — `const dt = prev ? Math.max(8, nowMs - prev.t) : 16;` — the 8 ms floor
  prevents a divide-by-near-zero when two detections land in the same millisecond.
- `main.js:474` — `const dt = Math.min(0.05, (now - lastFrame) / 1000);` — caps the physics
  step so returning to a backgrounded tab does not fling every particle off-screen.
- `main.js:277` — `orientationchange` → `setTimeout(resize, 250)` — waits out the browser's
  own relayout before measuring.
- `loop.js:115` — `fire(-1, this.pos)` — the `-1` lower bound so an event at exactly `t=0`
  fires (quantisation produces `t=0` often).
- `visuals.js:138` — `ctx.drawImage(video, w - dx - dw, dy, dw, dh)` in the mirrored branch.
  Since `dx = (w - dw)/2`, the expression `w - dx - dw` algebraically **equals `dx`** — the
  mirrored and unmirrored branches pass the same x after the transform. Correct, but
  needlessly indirect.

---

### Fragile areas

**OBSERVATION** — places where a small change is likely to break something non-obvious:

1. **The voice-id string namespace.** `Right0-1`, `th-Left`, `kb-3`, `loop-42` and the `+k`
   chord suffixes are parsed with `startsWith` and a regex (`id.replace(/^th-/, '')`).
   Changing any prefix, or a hand label containing a `-`, breaks the orphan reaper silently
   — as stuck notes, which is the worst failure mode for an instrument.
2. **`level()` must be called before `waveform()`.** `waveform()` returns whatever
   `level()` last wrote into `waveData`. `frame()` gets this right; any reordering, or
   calling `waveform()` from a new site, yields stale or empty data.
3. **`ThemeManager.apply` merges rather than replaces.** `this.theme = {...this.theme,
   ...theme}` means fields absent from the incoming object (notably `name` and `tone`) are
   inherited from the *previous* theme. `customTheme()` passes `tone: undefined`
   explicitly, which does overwrite — but any new caller that omits a field will inherit
   silently.
4. **DOM IDs are load-bearing and unguarded.** `main.js` uses `$('#…')` ~90 times with no
   null checks. Renaming or removing an element in `index.html` produces a
   `TypeError: Cannot read properties of null` at `init()` time and a completely blank app.
5. **The MediaPipe version is pinned in three places** — `hands.js:19`, `hands.js:20`,
   `vendor.mjs:22`. An upgrade that misses one produces a runtime/model mismatch that
   surfaces only as a load failure at the CDN fallback stage.
6. **`_zones()` returns `{}` for theremin and drums**, and `visuals._zones` relies on the
   `mode` argument (not the shape of the zones object) to decide what to draw. The two must
   agree; a new mode requires edits in both files.
7. **`applySaved` blindly `Object.assign`s stored data** into three live objects with no
   validation (see also §19). A stale or hand-edited blob can inject `NaN` into
   `engine.params`, and `NaN` reaching `AudioParam.setValueAtTime` throws.
8. **`Transport.update`'s wrap logic.** The `wrapped ? fire(lastPos, loop) + fire(-1, pos)
   : fire(lastPos, pos)` pattern is correct but subtle, and it is the only place in the
   project where an off-by-one has an audible consequence (a note that never plays, or one
   that double-fires). It has no tests.

---

### Missing tests

**CONFIRMED: there are no tests at all.** See §17 for the full analysis and a prioritised
list of what should exist. The most valuable gaps, in order: `buildLadder` /
`chordFromLadder` (pure, deterministic, and the foundation of every pitch in the app),
`Transport`'s clock and wrap arithmetic (the subtlest logic in the project), and the colour
utilities in `themes.js`.

---

### Incomplete features

**OBSERVATION:**

1. **Gesture waveform morphing does not affect a *sounding* note.** The README says finger
   count reshapes the waveform *"while a note is sounding"*, and the section is titled
   accordingly. In the code, `wave` is consumed only in the `Voice` **constructor**; there
   is no `setWave` on `Voice` and no way to change an `OscillatorNode.type` of a running
   voice without rebuilding it. What genuinely changes live is vibrato, brightness, pitch
   and gain. **The feature works — on the next note.**
2. **The arpeggiator only accepts notes from Keys mode.** `arpPool` is written to in `_keys`
   and nowhere else, so enabling Arp in harp, theremin or drums mode does nothing.
   `arpTick()` still runs every eighth note.
3. **`ClipRecorder.elapsed` and the REC flag.** The recorder tracks elapsed time and the
   flag exists, but the flag never shows a duration — the plumbing is half-built.
4. **`Transport.onCycle`** is a hook fired on every loop wrap with no consumer — an obvious
   seam for a visual "loop restarted" cue that was never wired up.
5. **No way to clear saved settings.** `STORE_KEY` is versioned (`.v1`) but there is no
   reset button and no migration path; a user with a bad blob must clear site data.
6. **The camera is never released** (`HandTracker.stop` is dead code), so the indicator
   light stays on for the session even after falling back to keyboard mode.

---

### Technical debt summary

**OBSERVATION**, ranked by what a maintainer would feel first:

| Priority | Debt | Cost of leaving it |
|---|---|---|
| **High** | No tests, no lint, no CI | Every change is verified by hand-waving at a webcam. The pure modules make this cheap to fix |
| **High** | `applySaved` trusts `localStorage` shape | A corrupt blob can produce a hard-to-diagnose broken state or a thrown `AudioParam` error |
| **Medium** | `perOctave` bug | Cosmetic today; will confuse whoever tries to use it correctly later |
| **Medium** | Attack/Release slider desync | A visible correctness bug that undermines trust in the whole settings panel |
| **Medium** | Persistence gaps (metronome, ghosts, keyboard, mute) | Contradicts the README's blanket persistence claim |
| **Medium** | Version pinned in three places | An upgrade will eventually miss one |
| **Low** | ~10 unused exports and dead members | Harmless, but misleading to a newcomer reading `music.js` and finding `snapToLadder` |
| **Low** | Duplicated `clamp`, drum names, style lists | A shared `utils.js` and importing `DRUM_PADS`/`BG_STYLES` would remove all of it |
| **Low** | `onChange` called on every recorded note to do nothing | Free to remove; currently a small per-note cost while recording |
| **Low** | No `Voice.setWave` | Would make the README's live-morphing claim literally true |

**Overall assessment:** for a single-commit, 4 000-line, zero-dependency project, the code
quality is high — consistent style, genuinely useful comments, careful degradation, and
clean module boundaries. The debt is concentrated in *verification* (no tests, no lint) and
in a handful of small correctness slips that no automated check existed to catch.

---

## 24. Things That Are Easy to Miss

A curated list of non-obvious details that will cost a new developer time if they are not
known up front.

**1. The `<video>` element is never displayed.** `#cam` is styled to 1×1 pixel at
`opacity: 0`, positioned off-screen at `top:-10px; left:-10px`. If you are debugging "the
camera isn't showing", the video element is *not* where to look — `visuals._camera()` draws
it onto the canvas, and only if `opts.showCam` is true and `readyState >= 2`.

**2. Mirroring is applied to landmark data, not just pixels.** `hands.js:191` does
`x: this.mirror ? 1 - p.x : p.x` at the source. Every downstream module works in **display
space**. If you add a feature and find yourself flipping x again, you have flipped twice.

**3. Handedness is swapped when mirrored.** MediaPipe reports handedness from the camera's
point of view; `hands.js:183` swaps it so `label` means the *player's* left and right. This
matters because theremin voice ids and skeleton colours key off `label`.

**4. `y` grows downward, and so does `vy`.** A positive `tip.vy` means the finger is moving
**down** the screen. That is why the drum strike test is `if (vy < 0.9) continue` — it is
looking for fast *downward* motion, not upward.

**5. Velocities are in normalised units per second, so they are distance-dependent.** A hand
far from the camera traverses less normalised distance for the same physical motion. The
drum threshold (0.9) and the harp deadzone (0.004) therefore feel different at different
distances. `hand.size` exists to normalise *thresholds* — but the velocity fields are not
size-normalised.

**6. `engine.level()` has a side effect.** It fills `waveData` via
`getFloatTimeDomainData`. `engine.waveform()` merely returns that array. Call order matters
— `frame()` calls `level()` first, and always must.

**7. Every range input is 0–100 in the DOM and 0–1 in JavaScript.** `bindRange` divides by
100. The one exception is `#rngBpm`, which is wired manually and passes its raw value.

**8. Attack and Release are not linear.** `main.js:226-227`:
`attack = 0.001 + v² × 1.2` and `release = 0.03 + v^1.8 × 3.2`. So the slider's lower half
is far more sensitive than its upper half — intentionally, since musically useful attacks
live in the first few tens of milliseconds.

**9. Brightness is exponential.** `cutoffHz()` is `120 × 2^((cutoff + extra) × 7.4)`,
clamped to 90 Hz–17 kHz. Small slider movements near the top change the frequency by
kilohertz.

**10. Changing the waveform does not change sounding notes.** `state.wave` and
`engine.params.wave` are read in the `Voice` constructor only. Same for gesture waves.

**11. Changing Brightness or Resonance *does* change sounding notes.** `engine.set` has a
special case: `if (key === 'cutoff' || key === 'resonance') for (const v of this.voices.values()) v.retune(this.params);`

**12. Chord voices use suffixed ids.** A chord on `Right0-1` creates `Right0-1`,
`Right0-1+1` and `Right0-1+2`. Only `_off()` knows to release all three (it iterates
`rec.notes`). Calling `engine.noteOff(id)` directly leaks the upper two voices.

**13. The transport clock never stops.** `Transport.update` runs every frame regardless of
`playing` or `recording`. This is why the **arpeggiator and metronome work with the loop
station completely stopped**, and why arming record resets `startMs` so recording begins at
loop position 0.

**14. Arming loop record forces playback on.** `toggleRecord()` sets `playing = true`. And
`togglePlay()` to false also sets `recording = false`.

**15. Recording is additive with no undo.** Pressing record again layers onto the existing
events. Only ✕ Clear empties them, and there is no per-layer control.

**16. The loop stores *events*, not audio.** Replayed notes obey the *current* reverb,
echo, brightness and volume — but each event carries its own frozen `wave`.

**17. `visuals.burst`/`ripple` take normalised coordinates.** They multiply by `this.w`/
`this.h` internally. Passing pixels puts the effect off-screen.

**18. The canvas context is opaque** (`{ alpha: false }`), so `themes.draw` must fill the
entire canvas every frame. There is no `clearRect` anywhere — the background *is* the clear.

**19. Canvas drawing works in CSS pixels, not device pixels.** `resize()` sets
`setTransform(dpr,0,0,dpr,0,0)` once. But `poster()` creates its canvas at
`src.width`/`src.height` — **device** pixels — so a poster on a 2× display is twice the CSS
size, and its font sizes are computed from `out.height` rather than being hard-coded.

**20. `state.palette` exists because the canvas cannot read CSS.** The DOM gets colours via
custom properties; the canvas gets the same colours threaded through the frame payload.
Both are written by `setTheme`. Change one without the other and the UI and the stage
disagree.

**21. `palette.ink` is the light/dark flip for canvas text.** `#141018` on light palettes,
`#ffffff` on dark. Derived in `ThemeManager.apply` from `theme.tone`, falling back to a
Rec.601 luminance test on `theme.a`.

**22. The readability scrim reads the DOM every frame.** `visuals.render` does
`document.documentElement.dataset.tone === 'light'` — the one DOM read in the render path.

**23. The auto-hiding chrome never becomes unclickable.** `.is-hidden` sets `opacity: .14`,
not `display:none` or `pointer-events:none`, and `:hover`/`:focus-within` restore it.

**24. `_zones()` returns `{}` for theremin and drums.** Those modes have no data-driven
zones; `visuals._zones` draws them from the `mode` string plus hard-coded geometry.

**25. The keys strip is fixed at the bottom 38 %.** `STRIKE_LINE = 0.62` is a module
constant with no UI control.

**26. A fist (0 fingers) skips a hand entirely** in keys, harp and theremin (`if (hand.count
=== 0) continue;` — and in theremin it also calls `_off`). It does **not** silence drums,
which never check `count`.

**27. `perOctave` is always 7** (§23). Do not trust it to mean what its name says.

**28. Quantize affects theremin *pitch*, not just loop timing** (§23).

**29. The keyboard fallback ignores gestures** and always uses `state.wave` — but its notes
*are* recordable to the loop, so you can build loops with no camera at all.

**30. Keyboard shortcuts are suppressed while a form control is focused.** `onKeyDown`
early-returns if `document.activeElement.tagName` is `INPUT`, `SELECT` or `TEXTAREA`. So
after clicking a slider, pressing `1`–`4` does nothing until you click away — this looks
like a bug and is not.

**31. `Space` calls `$('#btnLoopPlay').click()`, not the transport directly.** Several
shortcuts drive the DOM button so that the button's own handler (toasts, label updates)
runs. Do not "optimise" these into direct calls.

**32. Asset URLs are resolved from `import.meta.url`**, so the app works in a sub-directory
without configuration. `const ROOT = new URL('../', import.meta.url)` in `hands.js` resolves
relative to `js/`, hence the `../`.

**33. `_firstReachable` never probes the last URL** — the CDN is the unconditional fallback.
With two sources, exactly one `HEAD` request is made.

**34. Model loading failure is not fatal.** `begin()` catches it separately from every other
error and continues into keyboard mode. Only Web Audio failure is fatal.

**35. The clip recorder taps *after* the master gain**, so muting also mutes the recording —
and *before* `ctx.destination`, so the file matches what you hear exactly.

**36. `localStorage` writes on every slider `input` event.** Dragging a slider writes the
whole settings blob dozens of times per second. Fine at ~1 KB; keep it in mind before
adding more data.

**37. `clamp` is defined twice**, privately, in `audio.js` and `hands.js`. Neither is
exported.

**38. There is no `main` branch in this clone** — the work lives on
`claude/dynamic-responsive-website-s55nm0` and `claude/project-technical-documentation-o8jra9`.

**39. `vendor/` and `models/` are git-ignored**, so a host that deploys from Git will not
have them and will always use the CDN, even if you ran `npm run vendor` locally.

**40. Opening `index.html` directly (`file://`) does not work.** ES modules are blocked by
CORS on the `file:` scheme. You must serve over HTTP.

---

## 25. How to Modify the Project Safely

### Where to make changes — a task→file map

| I want to… | Edit | Also touch |
|---|---|---|
| Add a scale | `js/music.js` `SCALES` | Nothing — the `<select>` is generated from the object |
| Add a theme | `js/themes.js` `THEMES` | Nothing — swatches are generated from the array |
| Add a background style | `js/themes.js`: a `_myStyle()` renderer + a `case` in `draw()` | `index.html` `<button data-bg="…">`, and ideally `BG_STYLES` |
| Change how a mode plays | `js/instruments.js` — the relevant `_mode()` handler | `_zones()` if the surface changes; `visuals._zones` to draw it |
| **Add a new instrument mode** | `js/instruments.js`: a `_newmode()` handler, a `case` in `update()`, a branch in `_zones()` | `visuals._zones` (a drawing branch), `index.html` (a `.chip` with `data-mode`), `main.js` `setMode`'s `blurb` map and the `Digit1–4` shortcut map |
| Change a synth sound | `js/audio.js` — `Voice` (sustained), `pluck` (harp/arp), `drum` (percussion) | — |
| Add a synth parameter | `js/audio.js` `params` + a case in `set()` | `index.html` (a `.row` slider), `main.js` (`bindRange` + the `applySaved` sync block) |
| Change a visual layer | `js/visuals.js` — the relevant `_layer()` method | The call order in `render()` if layering matters |
| Add a UI control | `index.html` | `main.js` `wireUI` (+ `bindSwitch`/`bindRange`), and `applySaved` + `syncControlsFromState` if it should persist |
| Change loop/tempo behaviour | `js/loop.js` `Transport` | `main.js` `updateLoopInfo` if the display changes |
| Change gesture detection | `js/hands.js` `_readHand` | Everything downstream consumes `Hand` — keep the shape stable |
| Upgrade MediaPipe | `js/hands.js` `RUNTIME_SOURCES` **both URLs** | `scripts/vendor.mjs` `VERSION` — **three places total** |
| Restyle anything | `css/style.css` | Prefer adding a custom property over a literal colour |

### Important dependencies between modules

```
music.js      ← audio.js, instruments.js, main.js        (pure; safest to change)
themes.js     ← visuals.js, main.js
hands.js      ← visuals.js (BONES only), main.js
audio.js      ← main.js; injected into instruments.js, loop.js
visuals.js    ← main.js; injected into instruments.js
instruments.js← main.js; injected into loop.js
loop.js       ← main.js
main.js       ← nothing (the entry point)
```

**Rule of thumb:** `music.js` is the safest file to change (pure, no imports, three
consumers). `main.js` is the safest to change *structurally* (nothing imports it).
`hands.js`'s `Hand` object and `instruments.js`'s voice-id scheme are the two contracts
that, if broken, fail silently rather than loudly.

### What could break if certain files change

| Change | What breaks |
|---|---|
| Rename or remove a DOM id in `index.html` | `main.js` throws `Cannot read properties of null` during `init()` → **blank app**. There are ~90 unguarded `$('#…')` lookups |
| Change a field in the `Hand` object | `instruments.js` (all four handlers) and `visuals.js` (`_skeleton`, `_trails`) read it directly |
| Change a voice-id prefix | The orphan reaper in `instruments.update` stops matching → **stuck notes** |
| Change the `zones` shape | `visuals._zones` reads `zones.top`, `zones.keys[]`, `zones.perOctave`, `zones.strings[]` |
| Change the event object shape | `Transport.capture` (spreads it), `Instruments.playEvent` (branches on `kind`), the ghost list (reads `x`/`y`) |
| Change `saveSettings`'s shape without bumping `STORE_KEY` | Existing users get a mixed old/new blob `Object.assign`-ed into live objects with no validation |
| Remove `--bg-a` / `--bg-b` / `--accent` / `--accent-2` from CSS | `ThemeManager.apply` still sets them, but nothing consumes them → the chrome stops theming |
| Reorder `level()` / `waveform()` in `frame()` | The ribbon renders stale or empty data |
| Add a `case` to `_zones()` without one in `visuals._zones` | The mode plays but draws no surface |
| Bump MediaPipe in only one of the three pin sites | Runtime/model mismatch → tracking fails → the app silently falls back to keyboard mode |

### How to test changes

There is no test suite, so verification is manual. A practical checklist:

```bash
npm start          # → http://localhost:5173
```

1. **Boot both ways.** "Enable camera & play" *and* "Use keyboard instead".
2. **All four modes** (`1` `2` `3` `4`) — play each, confirm sound and the correct surface.
3. **Gestures** — 1–5 fingers change the waveform on the *next* note; a fist silences the
   hand; pinch adds vibrato and shows the ring.
4. **Scale changes** — switch root/scale/octave/range and confirm the key labels and count
   update immediately (this exercises `rebuild()`).
5. **Loop** — record 4 bars, confirm playback, ghosts, quantise on/off, clear.
6. **Persistence** — change several settings, reload, confirm they survive (and know that
   metronome/ghosts/keyboard/mute deliberately do not — §23).
7. **Themes** — cycle several presets including a **light** one, and confirm the on-canvas
   key labels stay readable (this is the `ink` flip).
8. **Responsive** — resize below 861 px and confirm the panel becomes a bottom sheet you can
   drag down to dismiss.
9. **Failure paths** — deny camera permission; block the CDN in devtools (Network →
   Request blocking on `cdn.jsdelivr.net`) and confirm the app reaches keyboard mode with a
   toast rather than dead-ending.
10. **Console** — should be clean apart from the two deliberate `console.warn`/`console.error`
    calls on failure paths.

For the pure modules you can test directly in Node, no framework required:

```bash
node --input-type=module -e "
  import('./js/music.js').then(m => {
    console.log(m.buildLadder(0,'pentatonic',4,10));           // [60,62,64,67,69,72,74,76,79,81]
    console.log(m.chordFromLadder(m.buildLadder(0,'major',4,7), 0, 3));  // [60,64,67]
    console.log(m.midiToName(61), m.midiToFreq(69));           // C♯4 440
  });
"
```

### Important conventions used by this project

| Convention | Detail |
|---|---|
| **Module banners** | Every file opens with a `/* === name — purpose === */` block; several include an ASCII diagram (`audio.js`'s signal flow, `visuals.js`'s layer order) |
| **Privacy by underscore** | `_method()` means "internal". No `#private` fields are used anywhere |
| **Injection, not imports, for collaborators** | `Instruments`, `Transport`, `Visuals` receive their dependencies in the constructor |
| **Callbacks as seams** | `onEvent`, `onNote`, `onChange`, `onCycle` default to no-ops and are assigned by the owner |
| **Normalised coordinates everywhere** | All positions crossing a module boundary are 0–1. Pixels appear only inside `visuals.js` |
| **0–1 for all parameters** | Slider values, velocities, levels, alphas, reactivity. Conversion to real units happens at the last moment (`cutoffHz`, `midiToFreq`) |
| **Commented empty catches** | Every `catch {}` carries a reason: `/* private mode */`, `/* already stopped */`, `/* try the next one */` |
| **Fallback chains, not retries** | Try a *different* source/delegate/format rather than the same one again |
| **Pool caps everywhere** | Every growing array has an explicit maximum |
| **Style** | 2-space indent, single quotes, semicolons, `const` by default, arrow functions for callbacks, template literals for ids, trailing-comma-free |
| **Naming** | `camelCase` for values, `PascalCase` for classes, `SCREAMING_SNAKE` for module constants, `$`/`$$` for the selector helpers |
| **No global leakage** | Every module is an ES module; nothing is attached to `window` |

### Things to avoid

- Do **not** add a build step — it defeats the project's central premise.
- Do **not** introduce a framework or a state library for a 4 000-line app that reads its
  state from four plain objects once per frame.
- Do **not** call `engine.noteOff(id)` directly for a chord — use `Instruments._off(id)`.
- Do **not** allocate inside `frame()` or any `_layer()` method; the analyser arrays and
  the effect pools are preallocated for a reason.
- Do **not** add `console.log` to the render path — it fires 60×/second.
- Do **not** use `innerHTML` with anything derived from `localStorage` or user input.

---

## 26. How to Run the Project From Scratch

### 1. Prerequisites

| Requirement | Version | Needed for | Required? |
|---|---|---|---|
| A modern browser | Chrome/Edge 90+, Firefox 90+, Safari 15+ | Running the app. Needs `getUserMedia`, Web Audio, WebAssembly, ES modules, `color-mix()` | **Yes** |
| A webcam | any | Hand tracking (keyboard mode works without one) | No |
| Node.js | ≥ 18 (tested with v22) | `npm start` and `npm run vendor` | Only for the npm scripts |
| npm | any (tested with 10.x) | `npx serve`, `npm pack` | Only for the npm scripts |
| `tar` | any | `npm run vendor` | Only for vendoring |
| Git | any | Cloning | No (a ZIP download works) |

Headphones are recommended — the app has no echo cancellation, and speaker output can bleed
into nothing (there is no microphone input, so feedback is not a risk; it is purely a
listening-quality suggestion, as the README says).

### 2. Installation

```bash
git clone https://github.com/trilochan06/air_piano.git
cd air_piano
```

**That is the entire installation.** There is no `npm install` — the project has no
dependencies. If you run `npm install` anyway it will succeed and create nothing but an
empty `node_modules` and a lockfile.

### 3. Environment setup

**Nothing to do.** There is no `.env` file, no environment variables, no API keys, no
configuration file, and no secrets. Skip this step entirely.

### 4. Database setup

**Not applicable** — there is no database. Settings live in the browser's `localStorage`
and are created automatically on first use.

### 5. Migrations

**Not applicable** — there are no migrations. (The `localStorage` key is versioned as
`airpiano.settings.v1`, but no migration code exists.)

### 6. Running locally

```bash
npm start
# ▶ http://localhost:5173
```

or, without Node at all:

```bash
python3 -m http.server 5173
# ▶ http://localhost:5173
```

Then, in the browser:

1. Open `http://localhost:5173`.
2. Click **"Enable camera & play"** and allow the camera prompt.
   (Or click **"Use keyboard instead"** to skip the camera entirely.)
3. Wait for "Fetching hand tracking…" to finish — the first load downloads ~26 MB from the
   CDN and can take a few seconds.
4. Raise a hand. Drop a fingertip into the bottom strip to play a key.

**Optional — remove the CDN dependency:**

```bash
npm run vendor      # downloads ~26 MB into vendor/ and models/
```

After this the app runs fully offline. Both directories are git-ignored.

**Keyboard quick reference:** `1`–`4` modes · `O` panel · `Esc` close · `Space` loop
play/pause · `0` loop record · `P` mute · `L` fullscreen · `Z…,` `A…K` `Q…I` notes (with
keyboard fallback on).

**Troubleshooting:**

| Symptom | Cause | Fix |
|---|---|---|
| "Cameras need https://" in the start hint | Not a secure context | Use `localhost`, not a LAN IP; or serve over HTTPS |
| Blank page, console `Cannot read properties of null` | A DOM id was renamed | Compare `index.html` ids against `main.js` |
| Modules fail to load | Opened via `file://`, or a wrong MIME type | Serve over HTTP with correct JS MIME types |
| "Could not load the hand-tracking model" | CDN blocked / offline | `npm run vendor`, or use keyboard mode |
| No sound | Muted (`P`), volume at 0, or the `AudioContext` never resumed | Check the 🔇 icon; click the page once |
| Hands tracked but no notes | Fist gesture, fingers not extended, or above the strike line | Extend fingers; drop below the bottom-strip line |
| Very low frame rate | CPU-bound inference | Expected on old hardware — the adaptive interval reduces tracking rate, not render rate. Turn off Spectrum/Trails to save more |

### 7. Testing

**There is no test suite.** Follow the manual checklist in §25.

### 8. Building

**There is no build step.** The source files are the deployable artifact. The only optional
preparation step is `npm run vendor`.

### 9. Deployment

```bash
# Any static host. Examples:

# GitHub Pages — Settings → Pages → Deploy from a branch → root
# Netlify      — build command: (empty)   publish directory: .
# Vercel       — framework: Other   build: (none)   output: .

# Or copy to any web server's document root:
rsync -av --exclude '.git' ./ user@host:/var/www/air-piano/
```

Requirements: HTTPS, correct `.js`/`.mjs` MIME types. See §21 for the full checklist.

---

## 27. Beginner Explanation

*Everything below is the same project, explained without jargon.*

### What the project does

Imagine sitting in front of your laptop, raising your hand, and hearing a piano note when
you lower a finger into empty air. That is Air Piano. Your webcam watches your hands; the
computer works out where your fingers are; and it makes music based on how you move them.

You never touch anything. There is no keyboard to press, no instrument to hold. You just
move, and it plays.

### How it works — the four steps

**Step 1: The camera watches.**
The webcam sends a stream of pictures to the web page — about 30 or 60 per second, like a
flipbook. You never actually *see* these pictures in a video player; the page hides the
video element completely.

**Step 2: The computer finds your hands.**
Each picture is handed to a small artificial-intelligence model made by Google, called
*MediaPipe HandLandmarker*. It has been trained on huge numbers of hand photos, and for
each picture it answers: "there is a hand here, and here are the exact positions of its 21
joints — the wrist, each knuckle, each fingertip." It can find two hands at once.

Those 21 dots per hand are all the program gets. Everything else is worked out from them:

- Is a finger straight or curled? → *Is the fingertip further from the wrist than the
  middle knuckle is?*
- Are you pinching? → *Are the thumb tip and the index tip close together?*
- How fast is your finger moving? → *Compare where it is now with where it was last frame.*
- Where is the middle of your palm? → *Average four of the dots.*

**Step 3: The program turns hand positions into music.**
This depends on which of the four instruments you have chosen:

- **Keys** — The bottom of the screen is drawn as a row of piano keys. If a fingertip drops
  into that strip, the program looks at which key is underneath it and plays that note. Lift
  the finger, and the note stops.
- **Harp** — Vertical lines fill the screen, like harp strings. If your finger sweeps
  sideways across one, it plucks. Sweep faster, play louder.
- **Theremin** — No keys at all. How far right your hand is decides how high the note is;
  how high your hand is decides how loud. It is one long, sliding sound you steer.
- **Drums** — The screen is cut into four squares. Punch downward into one and it plays a
  kick, snare, hi-hat or clap, depending on which square. Punch harder, hit harder.

**Step 4: The computer makes the sound and draws the picture.**
There is no library of recorded piano sounds. Every single sound is *built from scratch* by
mathematics, using something browsers provide called the Web Audio API. A note is made by
generating a vibrating tone (two of them, very slightly out of tune with each other, which
makes it sound rich rather than thin), passing it through a filter that decides how bright
it sounds, and shaping how it fades in and out. Drums are made from bursts of static and
quick low tones.

At the same time, the program draws everything you see onto a single drawing surface called
a canvas: the camera picture, the outlines of your hands, the keys, sparkles when you play a
note, and a wavy line that traces the actual sound you are making right now.

All four steps happen about 60 times per second, which is why it feels instant.

### What happens when a user uses it

1. **You open the page.** A welcome screen appears with two buttons. Behind it, colourful
   shapes drift slowly — that is just decoration, playing while it waits for you.
2. **You click "Enable camera & play".** The button's text changes to tell you what it is
   doing: warming up the synth, asking for the camera, fetching the hand-tracking model.
   Your browser asks permission for the camera; you say yes.
3. **The welcome screen fades.** You see yourself (faintly — you can adjust or turn that
   off), with a row of keys at the bottom.
4. **You raise a hand.** Coloured lines appear over it, connecting the joints, with a small
   word above showing what gesture you are making — "POINT", "PEACE", "OPEN".
5. **You lower a finger into the keys.** A note sounds. The key lights up. Sparks fly out.
   A ring expands. The line across the middle of the screen starts wobbling to the shape of
   the sound. The little display in the corner tells you which note you just played.
6. **You keep playing.** You can hold notes with several fingers at once, use both hands,
   change instruments, record a loop and play over the top of yourself, or save what you
   played as an audio file or a picture.
7. **You stop moving for five seconds.** The buttons and readouts quietly fade back so the
   screen is clean. Move the mouse and they come right back.

### What each major part does

Think of it as eight specialists, each with one job:

| File | Think of it as… | Its one job |
|---|---|---|
| `main.js` | **The conductor** | Sets everything up, connects the buttons, and runs the loop that ticks 60 times a second: "look at hands, make sound, draw picture" |
| `hands.js` | **The eyes** | Talks to the camera, runs the AI model, and reports "here are the hands and what they are doing" |
| `instruments.js` | **The translator** | The only part that understands *both* hands and music. Turns "your finger is at position 0.3, moving down fast" into "play note 67 loudly" |
| `audio.js` | **The instrument itself** | Builds every sound from scratch — notes, plucks, drums, echo, reverb |
| `visuals.js` | **The painter** | Draws literally everything you see, in careful order: background, then camera, then keys, then hands, then sparks |
| `themes.js` | **The decorator** | Owns all the colours, and paints the moving backgrounds |
| `loop.js` | **The tape recorder** | Keeps time, remembers what you played so it can repeat it, and can save your performance as a file |
| `music.js` | **The music teacher** | Knows what a scale is and what a chord is. It is the reason you cannot play a wrong note |

### How the parts connect

Picture an assembly line that runs 60 times a second:

```
Your hand
   ↓
The eyes (hands.js) say: "Right hand, index fingertip at (0.3, 0.8), moving down fast,
                          three fingers extended"
   ↓
The translator (instruments.js) says: "That position is key number 3. Three fingers means
                          a buzzy square-wave sound. Moving fast means play it loud."
   ↓                                         ↓                              ↓
The instrument            The painter                     The tape recorder
(audio.js) plays          (visuals.js) lights up          (loop.js) writes down
the note                  the key and throws sparks       "note 67, at 1.2 seconds in"
   ↓
The instrument's output is measured — how loud is it right now? —
and that measurement is fed back to the painter, so the background
pulses and the wavy line dances in time with what you just played.
```

The music teacher (`music.js`) sits to one side and is consulted whenever anyone needs to
know "which note is that, really?" And the decorator (`themes.js`) hands out colours to
everyone, so when you pick a new theme, every single thing on screen changes at once.

### Two things worth understanding

**"You cannot play a wrong note."** Before you play anything, the program builds a list of
allowed notes — say, ten notes of C major pentatonic. Every part of the app can only choose
from that list. Even the theremin, which slides continuously, quietly snaps to the nearest
allowed note as you glide. That is why waving at a webcam sounds musical instead of random.

**"Nothing leaves your computer."** There is no server. There is nothing on the other end of
a connection to send your camera pictures to. The AI model is downloaded *to* your browser
and runs there, on your machine. The only thing the app ever fetches from the internet is
that model file — and if you would rather not even do that, one command
(`npm run vendor`) downloads it once so the app works with no internet at all.

---

## 28. Glossary

### Project-specific terms

| Term | Meaning |
|---|---|
| **Ladder** | The array of MIDI note numbers produced by `buildLadder(root, scale, octave, range)`. **The single source of every pitch in the app.** Keys index it, harp strings index it, the theremin snaps to it, the keyboard fallback indexes it, chords are built from its degrees |
| **Zones** | The mode-specific description of the playing surface, produced by `Instruments._zones()`. Keys mode returns `{top, perOctave, keys[]}`; harp returns `{strings[]}`; theremin and drums return `{}` (their geometry is hard-coded in `visuals.js`) |
| **Voice** | One sustained note in the synth: 2 or 4 oscillators, a filter, an envelope, a vibrato LFO and a panner. Identified by a caller-owned string id |
| **Voice id** | The string namespace that identifies a note's owner. `Right0-1` (hand label + detection index + finger), `th-Left` (theremin hand), `kb-3` (computer key), `loop-42` (loop replay), with `+1`/`+2` suffixes for chord tones |
| **Event** | A recorded musical action: `{kind, midi, notes, vel, wave, x, y, dur, id, t}`. The loop station stores events, not audio |
| **Ghost / ghost hands** | The dashed expanding circles drawn where a *replayed* loop event was originally played |
| **Ink** | `palette.ink` — the colour canvas text and guides are drawn with. `#ffffff` on dark palettes, `#141018` on light ones. Derived in `ThemeManager.apply` |
| **Palette** | Four colours (`a` base, `b` deep, `accent`, `accent2`) plus the derived `ink`. Pushed to CSS as custom properties *and* copied into `state.palette` for the canvas |
| **Tone** | `'light'` or `'dark'` — a palette's overall lightness. Stamped on `<html data-tone>` and used to pick the readability scrim and the ink |
| **Strike line** | `STRIKE_LINE = 0.62` — the y position where the keyboard strip begins. Fingertips above it do not play |
| **Flash** | A named glow amount (0–1.4) on a zone: `'key3'`, `'str7'`, `'pad1'`. Decays at 2.6 per second |
| **Burst / ripple** | The two particle effects. A burst is a spray of gravity-affected dots; a ripple is an expanding circle |
| **Trail** | The fading line following an extended fingertip — at most 22 points, expiring after 0.55 s |
| **Ribbon** | The signature two-pass waveform line that sweeps across the stage, drawn from the analyser's time-domain data |
| **Scrim** | The top-and-bottom gradient drawn over the camera so UI text stays readable |
| **Chrome** | The top bar and HUD — the UI furniture that auto-hides after 5 s |
| **Attract loop** | The `requestAnimationFrame` loop that animates the background behind the start overlay before the app truly starts |
| **Adaptive cadence** | The self-measuring detection interval in `hands.js` that samples between 60 Hz and 5 Hz depending on how expensive inference proves to be |
| **Vendoring** | Running `npm run vendor` to download the MediaPipe runtime and model into the repo, removing the CDN dependency |
| **Reaper** | The block at the end of `Instruments.update` that releases voices whose owning hand has left the frame |
| **Pool** | Any of the capped effect arrays: particles (700), ripples (90), trail points (22/finger), events (400), ghosts (60) |

### Music terms

| Term | Meaning |
|---|---|
| **MIDI note number** | An integer naming a pitch: 60 = middle C, 69 = A440. Each step of 1 is a semitone; +12 is one octave |
| **Pitch class / root** | Which of the 12 notes a key is built on. `state.root` is 0–11, indexing `NOTE_NAMES` |
| **Scale** | A pattern of semitone steps from the root. `SCALES.major.steps = [0,2,4,5,7,9,11]` |
| **Pentatonic** | A 5-note scale (the default here). Famously hard to make sound wrong, which is why it is the default |
| **Hirajoshi** | A Japanese 5-note scale, `[0,2,3,7,8]` |
| **Whole tone / Chromatic** | A 6-note scale of all whole steps; and all 12 semitones respectively |
| **Diatonic triad** | A three-note chord built by stacking alternate degrees of the current scale |
| **Degree** | A position within a scale (or, here, within the ladder) |
| **Octave** | A doubling of frequency; +12 MIDI |
| **Cents** | 1/100 of a semitone. Used for detune (±7 normal, ±24 supersaw) and vibrato depth (±42 max) |
| **BPM** | Beats per minute. 96 by default → a 625 ms beat and a 10-second 4-bar loop |
| **Quantise** | Snapping to a rhythmic grid — here, eighth notes |
| **Arpeggiator** | Plays the notes of a held chord one at a time, in sequence |
| **Velocity** | How hard a note is struck; 0–1 (occasionally up to 1.4 for drums) |
| **Glide / portamento** | Sliding smoothly between pitches instead of jumping |
| **Vibrato** | A small, fast wobble in pitch |
| **Timbre** | The character of a sound independent of its pitch — what a waveform choice changes |

### Audio-engineering terms

| Term | Meaning |
|---|---|
| **Oscillator** | The tone generator. `sine` (pure), `triangle` (hollow), `square` (buzzy), `sawtooth` (bright) |
| **Supersaw** | Several detuned sawtooths stacked for a huge sound. Here: four, at ±24 and ±9.6 cents |
| **Envelope / ADSR** | How a note's volume changes over time: Attack, Decay, Sustain, Release |
| **Lowpass filter** | Removes high frequencies. Its cutoff is what the "Brightness" slider controls |
| **Resonance / Q** | Emphasis right at the filter's cutoff frequency — the "squelch" |
| **Convolver / impulse response** | Reverb by convolving the signal with a recording of a space. Here the "space" is 2.6 seconds of synthetic exponentially-decaying noise |
| **Delay / feedback** | An echo, fed back into itself so it repeats and fades. Tempo-synced to a dotted eighth |
| **Compressor** | Evens out loud and quiet — here, master glue so ten simultaneous voices do not clip |
| **Analyser** | A node that lets JavaScript read the signal: `getFloatTimeDomainData` (the wave shape) and `getByteFrequencyData` (the spectrum) |
| **RMS** | Root-mean-square — a measure of average loudness. Drives every audio-reactive visual |
| **Pan** | Stereo position, −1 (left) to +1 (right). Follows finger and string position |
| **Send** | A parallel path to an effect, so its amount can be set per voice |
| **setTargetAtTime** | The Web Audio method for smooth exponential parameter changes — used everywhere instead of instant jumps, to avoid clicks |

### Computer-vision terms

| Term | Meaning |
|---|---|
| **Landmark** | One of the 21 points MediaPipe reports per hand |
| **TIP / PIP / MCP** | Finger joint groups. TIP = fingertips `[4,8,12,16,20]`; PIP = middle joints `[2,6,10,14,18]`; MCP = knuckles `[1,5,9,13,17]` |
| **Handedness** | Whether MediaPipe thinks a hand is left or right. Swapped when mirroring, so it means the *player's* left and right |
| **Delegate** | Which processor runs inference: `GPU` (fast, tried first) or `CPU` (the fallback) |
| **`VIDEO` running mode** | MediaPipe's stream mode, which uses temporal tracking between frames |
| **Normalised coordinates** | Positions expressed 0–1 rather than in pixels, so they are resolution-independent. y grows **downward** |
| **Hand size** | `|wrist → middle-MCP|` — the yardstick used to make thresholds distance-invariant |
| **Spread** | 0–1 measure of how open a hand is: mean fingertip-to-palm distance, normalised by hand size |
| **`.task` file** | MediaPipe's packaged model-weights format |

### Web-platform terms

| Term | Meaning |
|---|---|
| **ES module** | Native browser JavaScript modules (`import`/`export`), loaded with `<script type="module">`. No bundler needed |
| **`import.meta.url`** | The current module's own URL — used here to resolve asset paths so sub-directory deploys work |
| **`getUserMedia`** | The camera/microphone API. Requires a secure context |
| **Secure context** | HTTPS, or `localhost`. Required for the camera |
| **DPR (`devicePixelRatio`)** | How many device pixels there are per CSS pixel. Capped at 2 here |
| **`requestAnimationFrame`** | Schedules a callback before the next repaint — the app's clock |
| **`localStorage`** | Browser key-value storage that survives reloads. One key is used here |
| **`MediaRecorder`** | Records a `MediaStream` to a file. Used for clip export |
| **`MediaStreamDestination`** | A Web Audio node that turns audio into a recordable stream — the clip recorder's tap point |
| **Object URL** | A temporary `blob:` URL used to trigger a download; revoked after 4 s |
| **CSS custom property** | A `--variable` in CSS. The four palette colours are set as these at runtime |
| **`color-mix()`** | A modern CSS function used in six places to tint colours; no fallback is provided |
| **Safe-area inset** | `env(safe-area-inset-*)` — padding for notched phones |
| **`prefers-reduced-motion`** | A media query honoured by collapsing animations |
| **WebAssembly** | The compiled-code format MediaPipe's inference engine runs as |

### Important variable names

| Name | Where | Meaning |
|---|---|---|
| `state` | `main.js` | The shared settings object, passed by reference to `Instruments` |
| `engine.params` | `audio.js` | The nine synth parameters |
| `visuals.opts` | `visuals.js` | The seven visual toggles |
| `hud` | `main.js` | The HUD's text and FPS-counting state |
| `running` | `main.js` | Has the app started? Gates both `frame()` and the idle loop |
| `showGhosts` | `main.js` | The ghost-hands toggle (not persisted) |
| `panelOpen` | `main.js` | Whether the control panel is open (also blocks chrome auto-hide) |
| `ladder` | `instruments.js` | The current array of allowed MIDI notes |
| `active` | `instruments.js` | `Map` of voice id → note bookkeeping |
| `arpPool` | `instruments.js` | `Set` of MIDI notes the arpeggiator is cycling |
| `lastX` | `instruments.js` | Previous fingertip x per finger, for harp crossing detection |
| `padCooldown` | `instruments.js` | Four per-pad debounce timers |
| `pos` / `lastPos` | `loop.js` | Playhead position in ms, this frame and last |
| `wrapped` | `loop.js` | Did the playhead cross the loop boundary this frame? |
| `detectCost` | `hands.js` | Exponential moving average of inference time in ms |
| `nextDetectAt` | `hands.js` | The timestamp before which detection is skipped |
| `_prev` | `hands.js` | Previous fingertip positions per hand, for velocity |
| `flashes` | `visuals.js` | `Map` of zone key → glow amount |
| `waveOffset` | `visuals.js` | The ribbon's drifting phase |
| `t` | `themes.js` | Background animation time — advances *faster* when the music is loud |
| `react` | `themes.js` | `level × reactivity` — the audio-reactivity intensity term |
| `STORE_KEY` | `main.js` | `'airpiano.settings.v1'` |
| `STRIKE_LINE` | `instruments.js` | `0.62` |

---

## 29. QUICK REFERENCE

```
╔══════════════════════════════════════════════════════════════════════════════╗
║  AIR PIANO — CHEAT SHEET                                                     ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

**PURPOSE** — Play music in mid-air. A webcam gesture synthesiser: hand tracking →
scale-locked note events → a hand-written Web Audio synth → one audio-reactive canvas.
Static, build-free, backend-free, entirely on-device.

**TECH STACK** — Vanilla JavaScript (native ES modules) · HTML5 · CSS3 (custom properties,
`color-mix`, `dvh`) · Web Audio API · Canvas 2D · `getUserMedia` · `MediaRecorder` ·
`localStorage` · MediaPipe Tasks Vision `HandLandmarker` v0.10.14 (the only third-party
runtime code). **No framework, no bundler, no dependencies, no server, no database.**

**IMPORTANT FOLDERS**
```
/            index.html · package.json · README.md · .gitignore
/css         style.css              — the entire stylesheet, all colours from :root tokens
/js          8 ES modules           — the entire application
/scripts     vendor.mjs             — optional: self-host the MediaPipe runtime + model
(/vendor, /models — created by `npm run vendor`, git-ignored, ~26 MB)
```

**ENTRY POINTS**
| | |
|---|---|
| Page | `index.html` |
| Script | `<script type="module" src="./js/main.js">` (deferred; DOM is ready) |
| Code | `main.js` → `init()` at the bottom of the file |
| Runtime start | `begin(withCamera)` — audio → camera → model → `requestAnimationFrame(frame)` |
| The loop | `frame(now)` — detect → instruments → transport → level → render |

**IMPORTANT COMMANDS**
```bash
npm start                     # serve on http://localhost:5173  (npx serve@14)
npm run dev                   # identical alias
npm run vendor                # download MediaPipe runtime + model into vendor/ and models/
python3 -m http.server 5173   # any static server works
# no build · no test · no lint · no deploy script — none exist
```

**IMPORTANT APIs** — none served, three consumed:
```
HEAD  <root>/models/hand_landmarker.task              reachability probe (self-hosted?)
GET   <base>/vision_bundle.mjs + /wasm                vendor/ → jsDelivr → unpkg
GET   hand_landmarker.task                            models/ → storage.googleapis.com
                                                      GPU delegate → CPU fallback
```

**DATABASE** — none. One `localStorage` key: `airpiano.settings.v1`, holding
`{state, theme, bgStyle, reactivity, visuals, audio, bpm, mode}`. Not persisted: metronome,
ghost toggle, keyboard toggle, mute, recorded loops.

**AUTHENTICATION** — none. No login, sessions, tokens, cookies, roles or protected routes.
The only permission is the browser's camera grant, and the app works fully without it.

**MAJOR FEATURES** — 4 instruments (Keys / Harp / Theremin / Drums) · gesture waveform
morphing (finger count 0–5) · pinch vibrato · scale locking across 12 scales × 12 roots ·
chord mode · arpeggiator · 4-bar loop station with 1/8 quantise · ghost hands · metronome ·
audio clip recorder · PNG poster export · 12 themes + custom palettes + random generator ·
5 audio-reactive backgrounds · immersive auto-hiding chrome · keyboard fallback ·
`localStorage` persistence · responsive rail↔bottom-sheet layout.

**DEPLOYMENT** — copy the files to any static host. **HTTPS required** (camera). Correct
`.js`/`.mjs` MIME types required. No build, no env vars, no config files, no CI. Sub-
directory deploys work automatically (`import.meta.url`). Run `npm run vendor` first for
offline/CDN-free hosting.

**KEYBOARD** — `1``2``3``4` modes · `O` panel · `Esc` close · `Space` loop play ·
`0` loop record · `P` mute · `L` fullscreen · `Z…,` `A…K` `Q…I` notes (fallback mode on)

**FILES TO UNDERSTAND FIRST — in this order**

| # | File | Why | Lines |
|---|---|---|---|
| 1 | `js/music.js` | Pure, no imports, 92 lines. `buildLadder` explains the entire pitch model | 92 |
| 2 | `js/main.js` | The conductor: state, wiring, boot, the frame loop. Read `init`, `begin`, `frame` | 601 |
| 3 | `js/instruments.js` | The translator between hands and music. Read `_keys` first | 324 |
| 4 | `js/hands.js` | The `Hand` object contract and `_readHand`'s gesture maths | 272 |
| 5 | `js/audio.js` | The signal-flow diagram at the top, then `Voice` | 479 |
| 6 | `js/loop.js` | `Transport.update` — the subtlest logic in the project | 189 |
| 7 | `js/visuals.js` | `render()`'s layer order, then the layer you care about | 472 |
| 8 | `js/themes.js` | Palettes and the five background renderers | 258 |

**THE FIVE FACTS THAT EXPLAIN THE MOST**

1. `buildLadder()` produces the only array of notes the app can play — that is "never a
   wrong note".
2. All positions crossing a module boundary are normalised 0–1, mirrored once at the source,
   with y growing downward.
3. Voice ids are a string namespace (`Right0-1`, `th-Left`, `kb-3`, `loop-42`, `+k`) and the
   orphan reaper depends on their prefixes.
4. The loop station stores **events, not audio**, so replays obey current settings.
5. `state.palette` exists because the canvas cannot read CSS custom properties — the DOM and
   the canvas are coloured through two parallel paths, both written by `setTheme`.

---

## 30. Documentation Confidence & Limitations

### What I verified directly from the code

Everything in this document is drawn from a complete reading of the repository. Specifically:

- **Every file was read in full** — all 14 tracked files, 4 011 lines: `index.html` (229),
  `css/style.css` (830), all eight `js/` modules (2 687 combined), `scripts/vendor.mjs`
  (84), `package.json` (22), `.gitignore` (13) and `README.md` (146). Nothing was skimmed
  or sampled.
- **Line references** were taken from numbered reads and are accurate to the committed
  state at `b44ae94`.
- **Git history** was read in full (`git log`, `--stat`, the complete commit body, and the
  branch list). The single-commit history is a verified fact, not an assumption.
- **Absence claims were verified by search, not by assumption.** I confirmed by grep/find
  that there are: no `TODO`/`FIXME`/`XXX`/`HACK` comments; no test files or test
  directories; no `.github/`, Dockerfile, or deployment config; no `.env` or environment
  variable access in browser code; no hidden files other than `.git` and `.gitignore`; and
  no `node_modules`, `vendor/` or `models/` present in this checkout.
- **Unused exports and dead members were verified individually.** Each of `snapToLadder`,
  `DRUM_PADS`, `BG_STYLES`, `ThemeManager.byId`, `ClipRecorder.elapsed`, `HandTracker.stop`,
  `detectFps`, `this.source` and `Transport.onCycle` was grepped across `js/` and
  `index.html` to confirm it has no consumer.
- **Two findings were verified by execution**, not merely by reading:
  - `zones.perOctave` evaluates to `7` for all five selectable ranges (7, 10, 14, 18, 24).
  - `base.startsWith('.')` in `hands.js:106` is `false` for every entry of
    `RUNTIME_SOURCES`, because `new URL(...).href` is always absolute — so the "Loading hand
    tracking…" string is unreachable.
- **The `buildLadder` worked example** in §10 was computed from the algorithm and matches
  the default settings.
- **Signal flow, layer order, event shapes, the voice-id namespace, the storage schema, and
  every numeric constant** were transcribed from the source rather than inferred.
- **Environment/tooling context**: Node v22.22.2 and npm 10.9.7 are present in this
  environment (relevant only to `npm run vendor`, which was not executed).

### What I inferred

Clearly-signposted inferences, distinguished from verified facts throughout:

- **Design intent.** Statements about *why* something was built a certain way come from code
  comments and the unusually detailed commit message. Where a comment states the reason, I
  quoted it; where it does not, the reasoning is my reading of the structure.
- **Performance rankings.** The bottleneck ordering in §20 is reasoned from the code (what
  is synchronous, what runs per-frame, what is known to be expensive in Canvas 2D) — **it is
  not based on profiling.** No performance measurement was run.
- **Testing recommendations** (§17) and **modification guidance** (§25) are my judgement
  about what would be valuable, not existing project policy.
- **Security observations** (§19) are a static reading. No penetration testing, dependency
  auditing or exploitation of any kind was performed.
- **Deployment recipes** (§21) follow from the app's static nature and each host's standard
  configuration; **no deployment was attempted or verified**, and the repository contains no
  host configuration to check them against.
- **Severity and priority rankings** in §23 are my assessment.

### What I could not determine

- **Runtime behaviour.** The application was never executed. There is no camera, no browser
  and no display in this environment. Every claim about how it *feels* to play — gesture
  detection accuracy, whether the thresholds are well tuned, audio quality, the actual frame
  rate on any given hardware — is derived from reading the code, not from using the app.
- **Whether the identified bugs are user-visible in practice.** The `perOctave` bug, the
  attack/release desync and the keyboard-range clamp are confirmed *in the code*; their
  practical impact is reasoned, not observed.
- **Real MediaPipe behaviour.** The runtime and model are not present in this checkout
  (both directories are git-ignored and absent). Statements about `HandLandmarker`'s API,
  GPU/CPU delegate behaviour and the shape of `detectForVideo`'s result are read from how
  the calling code uses them, plus general knowledge of the library — the library source
  itself was not inspected.
- **Browser-specific behaviour.** Claims about `MediaRecorder` mime support, `color-mix()`
  availability, `StereoPannerNode` support and autoplay policy reflect the code's defensive
  handling and general platform knowledge; they were not tested per browser.
- **The pre-squash history.** The project arrived as a single commit, so any earlier
  iteration — false starts, refactors, abandoned approaches — is unrecoverable. §22's
  "architectural decisions" are read out of the code, not out of the log.
- **Deployment status.** Whether this project is currently deployed anywhere, and to what
  host, cannot be determined from the repository.
- **Author intent on ambiguous points.** For example, whether the omission of the metronome
  and ghost toggles from persistence is deliberate or an oversight. I documented the
  behaviour and flagged the discrepancy with the README rather than guessing.

### Missing files or external systems that prevent complete understanding

| Missing | Impact on this documentation |
|---|---|
| `vendor/tasks-vision/` and `models/hand_landmarker.task` | Not present (git-ignored, and `npm run vendor` was not run). The exact contents, file list and size of the vendored runtime could not be inspected — sizes quoted (~25 MB / ~1 MB / ~26 MB total) come from the project's own `.gitignore` comment and README |
| `node_modules/` | Absent, as expected — the project has no dependencies |
| Any test suite | None exists, so §17 describes an absence rather than a system |
| Any CI/deployment configuration | None exists, so §21 describes generic static hosting rather than this project's actual pipeline |
| A running browser + camera | Prevents all runtime verification (see above) |
| `package-lock.json` | Absent; there are no dependencies to lock, so exact `serve` and MediaPipe resolution at install time cannot be pinned down from the repo |
| A `main`/`master` branch | Not present in this clone; only the two `claude/*` branches exist locally and on `origin` |

### Overall confidence

**High** for structure, control flow, data flow, module contracts, constants, algorithms,
the storage schema, the network surface, the absence of a backend/database/auth/tests/CI,
and the enumerated dead code and bugs — all of these were read directly from the source, and
several were verified by execution.

**Medium** for performance characterisation, security risk weighting, and design-intent
attribution — reasoned from code and comments, not measured or confirmed with the author.

**Low / explicitly unverified** for anything that requires running the application: playing
feel, tracking accuracy, per-browser compatibility, and real-world frame rates.

---

*End of PROJECT_COMPLETE_DOCUMENTATION.md*
