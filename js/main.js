/* ============================================================
   main.js — bootstraps the app, owns shared state, wires the UI
   and runs the render loop.
   ============================================================ */

import { AudioEngine } from './audio.js';
import { HandTracker } from './hands.js';
import { Visuals } from './visuals.js';
import { ThemeManager, THEMES } from './themes.js';
import { Instruments } from './instruments.js';
import { Transport, ClipRecorder, download } from './loop.js';
import { SCALES, NOTE_NAMES, KEY_MAP } from './music.js';

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];
const STORE_KEY = 'airpiano.settings.v1';

/* ------------------------------------------------------------ state */

const state = {
  root: 0,
  scale: 'pentatonic',
  octave: 4,
  range: 10,
  wave: 'sawtooth',
  gestureWave: true,
  chords: false,
  arp: false,
  quantize: false,
  palette: { a: '#120b2e', b: '#2b0f4d', accent: '#ff7a45', accent2: '#3ddad7', ink: '#ffffff' },
  keyboardInput: false
};

const engine = new AudioEngine();
const themes = new ThemeManager();
const tracker = new HandTracker();
const visuals = new Visuals($('#stage'), themes);
const instruments = new Instruments(engine, visuals, state);
const transport = new Transport(engine, instruments);
const clip = new ClipRecorder(engine);

instruments.onEvent = e => transport.capture(e);
instruments.onNote = (note, gesture) => {
  hud.note = note;
  hud.gesture = gesture;
  hud.dirty = true;
};

const hud = { note: '—', gesture: '—', dirty: true, frames: 0, fpsAt: 0, fps: 0 };
let running = false;
let lastFrame = performance.now();

/* ------------------------------------------------------------ toast */

let toastTimer = 0;
function toast(msg, ms = 2600) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), ms);
}

/* -------------------------------------------------------- persistence */

function saveSettings() {
  const data = {
    state: {
      root: state.root, scale: state.scale, octave: state.octave, range: state.range,
      wave: state.wave, gestureWave: state.gestureWave, chords: state.chords,
      arp: state.arp, quantize: state.quantize
    },
    theme: themes.theme,
    bgStyle: themes.style,
    reactivity: themes.reactivity,
    visuals: visuals.opts,
    audio: engine.params,
    bpm: transport.bpm,
    mode: instruments.mode
  };
  try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch { /* private mode */ }
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

/* --------------------------------------------------------- UI: build */

function buildSelects() {
  const root = $('#selRoot');
  NOTE_NAMES.forEach((n, i) => root.append(new Option(n, String(i))));
  const scale = $('#selScale');
  Object.entries(SCALES).forEach(([id, s]) => scale.append(new Option(s.label, id)));
  const oct = $('#selOctave');
  [2, 3, 4, 5, 6].forEach(o => oct.append(new Option('Octave ' + o, String(o))));
  const range = $('#selRange');
  [[7, '7 keys'], [10, '10 keys'], [14, '14 keys'], [18, '18 keys'], [24, '24 keys']]
    .forEach(([v, l]) => range.append(new Option(l, String(v))));
}

function buildSwatches() {
  const wrap = $('#themeSwatches');
  wrap.innerHTML = '';
  THEMES.forEach(t => {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.dataset.theme = t.id;
    b.type = 'button';
    b.title = t.name;
    b.style.background = `linear-gradient(140deg, ${t.a}, ${t.b})`;
    b.innerHTML = `<i style="background:${t.accent}"></i><b>${t.name}</b>`;
    b.addEventListener('click', () => setTheme(t));
    wrap.append(b);
  });
}

function markActiveSwatch() {
  $$('.swatch').forEach(s => s.classList.toggle('is-active', s.dataset.theme === themes.theme.id));
}

/* --------------------------------------------------------- UI: theme */

function setTheme(theme) {
  const applied = themes.apply(theme);
  state.palette = {
    a: applied.a, b: applied.b,
    accent: applied.accent, accent2: applied.accent2,
    ink: applied.ink
  };
  $('#colA').value = toHex(applied.a);
  $('#colB').value = toHex(applied.b);
  $('#colC').value = toHex(applied.accent);
  $('#colD').value = toHex(applied.accent2);
  markActiveSwatch();
  saveSettings();
}

function customTheme() {
  setTheme({
    id: 'custom', name: 'Custom',
    a: $('#colA').value, b: $('#colB').value,
    accent: $('#colC').value, accent2: $('#colD').value,
    tone: undefined
  });
}

function toHex(c) {
  if (typeof c === 'string' && c.startsWith('#')) {
    return c.length === 4 ? '#' + c.slice(1).split('').map(x => x + x).join('') : c;
  }
  return '#000000';
}

/* ---------------------------------------------------------- UI: wire */

function wireUI() {
  /* modes */
  $$('#modes .chip').forEach(btn => btn.addEventListener('click', () => setMode(btn.dataset.mode)));

  /* panel */
  const panel = $('#panel');
  $('#btnPanel').addEventListener('click', () => togglePanel());
  $$('.ptab').forEach(tab => tab.addEventListener('click', () => {
    $$('.ptab').forEach(t => t.classList.toggle('is-active', t === tab));
    $$('.pane').forEach(p => p.classList.toggle('is-active', p.dataset.pane === tab.dataset.tab));
  }));

  // drag the sheet down to dismiss on touch devices
  const grip = $('#panelGrip');
  let dragY = null;
  grip.addEventListener('pointerdown', e => { dragY = e.clientY; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', e => {
    if (dragY == null) return;
    const dy = Math.max(0, e.clientY - dragY);
    panel.style.transform = `translateY(${dy}px)`;
  });
  grip.addEventListener('pointerup', e => {
    if (dragY == null) return;
    const dy = e.clientY - dragY;
    panel.style.transform = '';
    dragY = null;
    if (dy > 90) togglePanel(false);
  });

  /* look */
  $$('#bgStyle button').forEach(b => b.addEventListener('click', () => {
    $$('#bgStyle button').forEach(x => x.classList.toggle('is-active', x === b));
    themes.style = b.dataset.bg;
    themes.blobs = null; themes.stars = null;
    saveSettings();
  }));
  ['colA', 'colB', 'colC', 'colD'].forEach(id => $('#' + id).addEventListener('input', customTheme));
  $('#btnRandomTheme').addEventListener('click', () => {
    setTheme(themes.random());
    toast('New palette rolled 🎲');
  });
  $('#camOpacity').addEventListener('input', e => { visuals.opts.camOpacity = +e.target.value / 100; saveSettings(); });
  $('#reactivity').addEventListener('input', e => { themes.reactivity = +e.target.value / 100; saveSettings(); });

  bindSwitch('#tglSkeleton', v => visuals.opts.skeleton = v);
  bindSwitch('#tglTrails', v => visuals.opts.trails = v);
  bindSwitch('#tglWave', v => visuals.opts.wave = v);
  bindSwitch('#tglSpectrum', v => visuals.opts.spectrum = v);
  bindSwitch('#tglCam', v => visuals.opts.showCam = v);
  bindSwitch('#tglMirror', v => { visuals.opts.mirror = v; tracker.mirror = v; });

  /* sound */
  $('#selRoot').addEventListener('change', e => { state.root = +e.target.value; instruments.rebuild(); saveSettings(); });
  $('#selScale').addEventListener('change', e => { state.scale = e.target.value; instruments.rebuild(); saveSettings(); });
  $('#selOctave').addEventListener('change', e => { state.octave = +e.target.value; instruments.rebuild(); saveSettings(); });
  $('#selRange').addEventListener('change', e => { state.range = +e.target.value; instruments.rebuild(); saveSettings(); });

  $$('#waveSeg button').forEach(b => b.addEventListener('click', () => {
    $$('#waveSeg button').forEach(x => x.classList.toggle('is-active', x === b));
    state.wave = b.dataset.wave;
    engine.set('wave', b.dataset.wave);
    saveSettings();
  }));
  bindSwitch('#tglGestureWave', v => state.gestureWave = v);

  bindRange('#rngAttack', v => engine.set('attack', 0.001 + Math.pow(v, 2) * 1.2));
  bindRange('#rngRelease', v => engine.set('release', 0.03 + Math.pow(v, 1.8) * 3.2));
  bindRange('#rngCutoff', v => engine.set('cutoff', v));
  bindRange('#rngRes', v => engine.set('resonance', v));
  bindRange('#rngReverb', v => engine.set('reverb', v));
  bindRange('#rngDelay', v => engine.set('delay', v));
  bindRange('#rngVolume', v => engine.set('volume', v));

  /* play */
  $('#btnLoopRec').addEventListener('click', () => {
    const on = transport.toggleRecord();
    toast(on ? 'Recording loop — play something!' : 'Loop armed off');
  });
  $('#btnLoopPlay').addEventListener('click', () => {
    const on = transport.togglePlay();
    toast(on ? 'Loop playing' : 'Loop stopped');
  });
  $('#btnLoopClear').addEventListener('click', () => { transport.clear(); toast('Loop cleared'); });
  bindSwitch('#tglGhost', v => showGhosts = v);

  $('#rngBpm').addEventListener('input', e => {
    transport.setBpm(+e.target.value);
    $('#bpmVal').textContent = e.target.value;
    saveSettings();
  });
  bindSwitch('#tglMetro', v => transport.metronome = v);
  bindSwitch('#tglQuantize', v => { transport.quantize = v; state.quantize = v; });
  bindSwitch('#tglChords', v => state.chords = v);
  bindSwitch('#tglArp', v => { state.arp = v; if (!v) instruments.arpPool.clear(); });
  bindSwitch('#tglKeyboard', v => {
    state.keyboardInput = v;
    if (v) toast('Keyboard notes on — try the Z / A / Q rows');
  });

  $('#btnClip').addEventListener('click', onClip);
  $('#btnPoster').addEventListener('click', onPoster);

  /* top bar */
  $('#btnMute').addEventListener('click', () => {
    engine.setMuted(!engine.muted);
    $('#btnMute').textContent = engine.muted ? '🔇' : '🔊';
    $('#btnMute').classList.toggle('is-on', engine.muted);
  });
  $('#btnFullscreen').addEventListener('click', toggleFullscreen);

  /* start */
  $('#btnStart').addEventListener('click', () => begin(true));
  $('#btnStartKeys').addEventListener('click', () => begin(false));

  /* global */
  window.addEventListener('resize', () => visuals.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => visuals.resize(), 250));
  document.addEventListener('visibilitychange', () => { if (document.hidden) instruments.releaseAll(); });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  ['pointermove', 'pointerdown', 'touchstart'].forEach(ev =>
    window.addEventListener(ev, wakeChrome, { passive: true }));
}

function bindSwitch(sel, fn) {
  const el = $(sel);
  el.addEventListener('change', () => { fn(el.checked); saveSettings(); });
}

/** Range inputs report 0–1. */
function bindRange(sel, fn) {
  const el = $(sel);
  el.addEventListener('input', () => { fn(+el.value / 100); saveSettings(); });
}

/* ------------------------------------------------------- interactions */

let panelOpen = false;
let showGhosts = true;

function togglePanel(force) {
  panelOpen = force == null ? !panelOpen : force;
  $('#panel').classList.toggle('is-open', panelOpen);
  $('#btnPanel').classList.toggle('is-on', panelOpen);
  if (panelOpen) wakeChrome();
}

function setMode(mode) {
  instruments.setMode(mode);
  $$('#modes .chip').forEach(c => c.classList.toggle('is-active', c.dataset.mode === mode));
  const blurb = {
    keys: 'Keys — drop a fingertip onto the keyboard strip',
    harp: 'Harp — sweep across the strings',
    theremin: 'Theremin — left/right is pitch, up/down is volume',
    drums: 'Drums — punch downward into a pad'
  };
  toast(blurb[mode] || mode);
  saveSettings();
}

function toggleFullscreen() {
  const el = document.documentElement;
  if (!document.fullscreenElement) {
    (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el).catch(() => {});
  } else {
    (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
  }
}

/* auto-hiding chrome for a clean stage */
let chromeTimer = 0;
function wakeChrome() {
  $('#topbar').classList.remove('is-hidden');
  $('#hud').classList.remove('is-hidden');
  clearTimeout(chromeTimer);
  chromeTimer = setTimeout(() => {
    if (panelOpen || !running) return;
    $('#topbar').classList.add('is-hidden');
    $('#hud').classList.add('is-hidden');
  }, 5000);
}

function onKeyDown(e) {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

  const modes = { Digit1: 'keys', Digit2: 'harp', Digit3: 'theremin', Digit4: 'drums' };
  if (modes[e.code]) { setMode(modes[e.code]); return; }

  switch (e.code) {
    case 'Space': e.preventDefault(); $('#btnLoopPlay').click(); return;
    case 'Digit0': $('#btnLoopRec').click(); return;
    case 'KeyP': $('#btnMute').click(); return;
    case 'KeyL': toggleFullscreen(); return;
    case 'KeyO': togglePanel(); return;
    case 'Escape': togglePanel(false); return;
  }

  if (state.keyboardInput && KEY_MAP.has(e.code)) {
    e.preventDefault();
    instruments.keyboardNote(KEY_MAP.get(e.code), true);
  }
}

function onKeyUp(e) {
  if (state.keyboardInput && KEY_MAP.has(e.code)) instruments.keyboardNote(KEY_MAP.get(e.code), false);
}

/* -------------------------------------------------------- capture UX */

async function onClip() {
  const btn = $('#btnClip');
  if (!ClipRecorder.supported) { toast('Clip recording is not supported here'); return; }
  if (!clip.recording) {
    try { clip.start(); } catch (err) { toast(err.message); return; }
    btn.textContent = '⏹ Stop clip';
    btn.classList.add('is-armed');
    setRecFlag(true, 'REC CLIP');
    toast('Recording audio…');
  } else {
    const blob = await clip.stop();
    btn.textContent = '⏺ Record clip';
    btn.classList.remove('is-armed');
    setRecFlag(false);
    if (blob && blob.size) {
      const ext = (blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm');
      download(blob, `air-piano-${stamp()}.${ext}`);
      toast('Clip saved to your downloads');
    } else {
      toast('Nothing was captured');
    }
  }
}

function onPoster() {
  const caption = `${capitalize(instruments.mode)} · ${NOTE_NAMES[state.root]} ${SCALES[state.scale].label} · ${themes.theme.name || 'Custom'}`;
  const canvas = visuals.poster(caption);
  canvas.toBlob(blob => {
    if (!blob) { toast('Could not build the poster'); return; }
    download(blob, `air-piano-${stamp()}.png`);
    toast('Poster saved 📸');
  }, 'image/png');
}

function setRecFlag(on, text = 'REC') {
  const el = $('#recFlag');
  el.hidden = !on;
  $('#recFlagText').textContent = text;
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1);

/* -------------------------------------------------------------- boot */

async function begin(withCamera) {
  const btn = withCamera ? $('#btnStart') : $('#btnStartKeys');
  const original = btn.textContent;
  btn.disabled = true;

  try {
    btn.textContent = 'Warming up the synth…';
    await engine.start();
    engine.setDelayTime(transport.beatMs / 1000 * 0.75);

    if (withCamera) {
      btn.textContent = 'Asking for the camera…';
      await tracker.openCamera($('#cam'));
      try {
        await tracker.loadModel(msg => { btn.textContent = msg; });
      } catch (modelErr) {
        // The camera works but tracking does not — still worth playing,
        // so drop to keyboard input rather than dead-ending on the splash.
        console.warn(modelErr, tracker.error);
        state.keyboardInput = true;
        $('#tglKeyboard').checked = true;
        setTimeout(() => toast(modelErr.message + ' Keyboard notes are on instead.', 7000), 900);
      }
    } else {
      state.keyboardInput = true;
      $('#tglKeyboard').checked = true;
      visuals.opts.showCam = false;
      $('#tglCam').checked = false;
    }

    $('#overlay').classList.add('is-gone');
    running = true;
    visuals.resize();
    lastFrame = performance.now();
    transport.startMs = performance.now();
    requestAnimationFrame(frame);
    wakeChrome();
    toast(withCamera
      ? 'Raise a hand — drop a fingertip onto the keys below'
      : 'Keyboard mode — play the Z / A / Q rows');

  } catch (err) {
    console.error(err);
    btn.disabled = false;
    btn.textContent = original;
    $('#startHint').textContent = err.message || String(err);
    $('#startHint').style.color = 'var(--accent)';
    toast(err.message || 'Something went wrong', 5000);
  }
}

/* -------------------------------------------------------- frame loop */

function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);

  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  const hands = tracker.running ? tracker.detect(now) : [];
  instruments.update(hands, dt, now);
  transport.update(now, dt);

  const level = engine.level();
  visuals.render({
    dt,
    video: $('#cam'),
    hands,
    level,
    wave: engine.waveform(),
    spectrum: engine.spectrum(),
    mode: instruments.mode,
    zones: instruments.zones,
    ghosts: showGhosts ? transport.ghosts : null,
    palette: state.palette
  });

  // HUD, throttled to twice a second
  hud.frames++;
  if (now - hud.fpsAt > 500) {
    hud.fps = Math.round(hud.frames * 1000 / (now - hud.fpsAt));
    hud.frames = 0;
    hud.fpsAt = now;
    $('#hudFps').textContent = hud.fps;
    $('#hudHands').textContent = hands.length;
    $('#hudNote').textContent = hud.note;
    $('#hudGesture').textContent = hud.gesture;
    updateLoopInfo();
  }
}

function updateLoopInfo() {
  const t = transport;
  const label = t.recording ? 'Recording' : t.events.length ? (t.playing ? 'Playing' : 'Stopped') : 'Empty';
  $('#loopInfo').textContent = `${label} · ${t.events.length} events · ${t.bars} bars · ${Math.round(t.phase * 100)}%`;
  $('#btnLoopRec').classList.toggle('is-armed', t.recording);
  $('#btnLoopPlay').textContent = t.playing ? '⏸ Pause' : '▶ Play';
  if (!clip.recording) setRecFlag(t.recording, 'REC LOOP');
}

/* ------------------------------------------------------------- init */

function applySaved(saved) {
  if (!saved) { setTheme(THEMES[0]); return; }

  Object.assign(state, saved.state || {});
  if (saved.theme) setTheme(saved.theme); else setTheme(THEMES[0]);

  if (saved.bgStyle) {
    themes.style = saved.bgStyle;
    $$('#bgStyle button').forEach(b => b.classList.toggle('is-active', b.dataset.bg === saved.bgStyle));
  }
  if (typeof saved.reactivity === 'number') {
    themes.reactivity = saved.reactivity;
    $('#reactivity').value = String(Math.round(saved.reactivity * 100));
  }
  if (saved.visuals) {
    Object.assign(visuals.opts, saved.visuals);
    tracker.mirror = visuals.opts.mirror;
    $('#camOpacity').value = String(Math.round(visuals.opts.camOpacity * 100));
    $('#tglSkeleton').checked = visuals.opts.skeleton;
    $('#tglTrails').checked = visuals.opts.trails;
    $('#tglWave').checked = visuals.opts.wave;
    $('#tglSpectrum').checked = visuals.opts.spectrum;
    $('#tglCam').checked = visuals.opts.showCam;
    $('#tglMirror').checked = visuals.opts.mirror;
  }
  if (saved.audio) {
    Object.assign(engine.params, saved.audio);
    $('#rngCutoff').value = String(Math.round(engine.params.cutoff * 100));
    $('#rngRes').value = String(Math.round(engine.params.resonance * 100));
    $('#rngReverb').value = String(Math.round(engine.params.reverb * 100));
    $('#rngDelay').value = String(Math.round(engine.params.delay * 100));
    $('#rngVolume').value = String(Math.round(engine.params.volume * 100));
  }
  if (saved.bpm) {
    transport.bpm = saved.bpm;
    $('#rngBpm').value = String(saved.bpm);
    $('#bpmVal').textContent = String(saved.bpm);
  }
  if (saved.mode) instruments.setMode(saved.mode);
}

function syncControlsFromState() {
  $('#selRoot').value = String(state.root);
  $('#selScale').value = state.scale;
  $('#selOctave').value = String(state.octave);
  $('#selRange').value = String(state.range);
  $('#tglGestureWave').checked = state.gestureWave;
  $('#tglChords').checked = state.chords;
  $('#tglArp').checked = state.arp;
  $('#tglQuantize').checked = state.quantize;
  transport.quantize = state.quantize;
  $$('#waveSeg button').forEach(b => b.classList.toggle('is-active', b.dataset.wave === state.wave));
  $$('#modes .chip').forEach(c => c.classList.toggle('is-active', c.dataset.mode === instruments.mode));
  instruments.rebuild();
}

function init() {
  buildSelects();
  buildSwatches();
  wireUI();
  applySaved(loadSettings());
  syncControlsFromState();
  visuals.resize();

  transport.onChange = () => { /* HUD refresh happens in the frame loop */ };

  if (!window.isSecureContext && location.hostname !== 'localhost') {
    $('#startHint').textContent = 'Cameras need https:// — open this page over a secure connection, or use keyboard mode.';
  }

  // idle attract loop so the background is alive before the player starts
  let idleLast = performance.now();
  (function idle(now) {
    if (running) return;
    const dt = Math.min(0.05, (now - idleLast) / 1000);
    idleLast = now;
    themes.draw(visuals.ctx, visuals.w, visuals.h, dt, 0.05 + Math.sin(now / 900) * 0.04);
    requestAnimationFrame(idle);
  })(performance.now());
}

init();
