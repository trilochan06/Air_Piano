/* ============================================================
   themes.js — colour presets, custom palettes, and the animated
   background renderers that paint underneath the camera feed.
   ============================================================ */

export const THEMES = [
  { id: 'midnight', name: 'Midnight',  tone: 'dark',  a: '#120b2e', b: '#2b0f4d', accent: '#ff7a45', accent2: '#3ddad7' },
  { id: 'sunset',   name: 'Sunset',    tone: 'dark',  a: '#2a0a2e', b: '#7a1e46', accent: '#ffb03a', accent2: '#ff4d6d' },
  { id: 'aurora',   name: 'Aurora',    tone: 'dark',  a: '#04121a', b: '#0b3d3b', accent: '#5ef2a8', accent2: '#4ecdff' },
  { id: 'vapor',    name: 'Vaporwave', tone: 'dark',  a: '#1b0a3a', b: '#4a0f66', accent: '#ff5bd6', accent2: '#5bc8ff' },
  { id: 'ember',    name: 'Ember',     tone: 'dark',  a: '#170606', b: '#3d0f0a', accent: '#ff6a2b', accent2: '#ffd166' },
  { id: 'deepsea',  name: 'Deep sea',  tone: 'dark',  a: '#020a1a', b: '#062a52', accent: '#33d6ff', accent2: '#7c6bff' },
  { id: 'forest',   name: 'Forest',    tone: 'dark',  a: '#08150f', b: '#123626', accent: '#9be15d', accent2: '#00c9a7' },
  { id: 'mono',     name: 'Mono',      tone: 'dark',  a: '#0a0a0c', b: '#1c1c22', accent: '#e8e8ee', accent2: '#8f8fa6' },
  { id: 'plum',     name: 'Plum',      tone: 'dark',  a: '#1a0722', b: '#43104f', accent: '#c77dff', accent2: '#ff9ec7' },
  { id: 'daylight', name: 'Daylight',  tone: 'light', a: '#eef1fa', b: '#d7ddf5', accent: '#4361ee', accent2: '#f72585' },
  { id: 'paper',    name: 'Paper',     tone: 'light', a: '#f6f1e7', b: '#e6dcc8', accent: '#c1440e', accent2: '#2a9d8f' },
  { id: 'mint',     name: 'Mint',      tone: 'light', a: '#eafaf3', b: '#c9efe1', accent: '#0f8a6a', accent2: '#f4a261' }
];

export const BG_STYLES = ['aurora', 'gradient', 'stars', 'grid', 'solid'];

/* ------------------------------------------------------------------ */

export class ThemeManager {
  constructor() {
    this.theme = { ...THEMES[0] };
    this.style = 'aurora';
    this.reactivity = 0.7;
    this.t = 0;
    this.blobs = null;
    this.stars = null;
  }

  /** Apply a preset by id, or a custom palette object. */
  apply(theme) {
    this.theme = { ...this.theme, ...theme };
    // Ink is what canvas overlays draw labels and guides with; it has to
    // flip on light palettes or the key names vanish into the background.
    const light = (this.theme.tone || (isLight(this.theme.a) ? 'light' : 'dark')) === 'light';
    this.theme.ink = light ? '#141018' : '#ffffff';
    const r = document.documentElement;
    r.style.setProperty('--bg-a', this.theme.a);
    r.style.setProperty('--bg-b', this.theme.b);
    r.style.setProperty('--accent', this.theme.accent);
    r.style.setProperty('--accent-2', this.theme.accent2);
    r.dataset.theme = this.theme.id || 'custom';
    r.dataset.tone = this.theme.tone || (isLight(this.theme.a) ? 'light' : 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', this.theme.a);
    return this.theme;
  }

  byId(id) { return THEMES.find(t => t.id === id); }

  /** A pleasant random palette — analogous base, complementary accents. */
  random() {
    const h = Math.random() * 360;
    const light = Math.random() < 0.22;
    const t = light ? {
      a: hsl(h, 38, 95), b: hsl((h + 24) % 360, 40, 86),
      accent: hsl((h + 190) % 360, 72, 44), accent2: hsl((h + 320) % 360, 70, 52),
      tone: 'light'
    } : {
      a: hsl(h, 62, 8), b: hsl((h + 34) % 360, 66, 19),
      accent: hsl((h + 165) % 360, 92, 62), accent2: hsl((h + 232) % 360, 88, 66),
      tone: 'dark'
    };
    return { ...t, id: 'custom', name: 'Custom' };
  }

  /* --------------------------------------------------------- drawing */

  /**
   * Paint the background layer.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} w @param {number} h
   * @param {number} dt seconds since last frame
   * @param {number} level 0–1 audio level
   */
  draw(ctx, w, h, dt, level) {
    this.t += dt * (0.35 + level * this.reactivity * 1.9);
    const react = level * this.reactivity;
    const { a, b } = this.theme;

    switch (this.style) {
      case 'solid':    this._solid(ctx, w, h, react); break;
      case 'gradient': this._gradient(ctx, w, h, react); break;
      case 'stars':    this._stars(ctx, w, h, dt, react); break;
      case 'grid':     this._grid(ctx, w, h, react); break;
      default:         this._aurora(ctx, w, h, react); break;
    }
    void a; void b;
  }

  _solid(ctx, w, h, react) {
    ctx.fillStyle = this.theme.a;
    ctx.fillRect(0, 0, w, h);
    if (react > 0.01) {
      ctx.globalAlpha = react * 0.35;
      ctx.fillStyle = this.theme.accent;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  _gradient(ctx, w, h, react) {
    const ang = this.t * 0.16;
    const cx = w / 2 + Math.cos(ang) * w * 0.3;
    const cy = h / 2 + Math.sin(ang * 1.3) * h * 0.3;
    const g = ctx.createRadialGradient(cx, cy, 0, w / 2, h / 2, Math.hypot(w, h) * (0.62 + react * 0.16));
    g.addColorStop(0, mix(this.theme.b, this.theme.accent, 0.18 + react * 0.42));
    g.addColorStop(0.55, this.theme.b);
    g.addColorStop(1, this.theme.a);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  _aurora(ctx, w, h, react) {
    ctx.fillStyle = this.theme.a;
    ctx.fillRect(0, 0, w, h);

    if (!this.blobs) {
      this.blobs = Array.from({ length: 5 }, (_, i) => ({
        px: Math.random(), py: Math.random(),
        sx: 0.16 + Math.random() * 0.3, sy: 0.13 + Math.random() * 0.26,
        r: 0.3 + Math.random() * 0.3,
        ph: i * 1.7
      }));
    }

    ctx.globalCompositeOperation = 'lighter';
    const cols = [this.theme.b, this.theme.accent, this.theme.accent2, this.theme.b, this.theme.accent2];
    this.blobs.forEach((b, i) => {
      const x = (b.px + Math.cos(this.t * b.sx + b.ph) * 0.24) * w;
      const y = (b.py + Math.sin(this.t * b.sy + b.ph * 1.4) * 0.22) * h;
      const rad = b.r * Math.min(w, h) * (0.85 + react * 0.5);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const c = cols[i % cols.length];
      g.addColorStop(0, withAlpha(c, 0.36 + react * 0.24));
      g.addColorStop(0.5, withAlpha(c, 0.12));
      g.addColorStop(1, withAlpha(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  _stars(ctx, w, h, dt, react) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, this.theme.a);
    g.addColorStop(1, mix(this.theme.a, this.theme.b, 0.75));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (!this.stars || this.stars.w !== w) {
      this.stars = {
        w,
        pts: Array.from({ length: 150 }, () => ({
          x: Math.random(), y: Math.random(),
          z: 0.25 + Math.random() * 0.75,
          tw: Math.random() * 6.28
        }))
      };
    }

    for (const s of this.stars.pts) {
      s.y -= dt * s.z * 0.02 * (1 + react * 3);
      if (s.y < -0.02) { s.y = 1.02; s.x = Math.random(); }
      const tw = 0.55 + 0.45 * Math.sin(this.t * 2 + s.tw);
      const r = s.z * (1.4 + react * 2.2) * tw;
      ctx.globalAlpha = (0.25 + s.z * 0.6) * tw;
      ctx.fillStyle = s.z > 0.72 ? this.theme.accent2 : '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _grid(ctx, w, h, react) {
    ctx.fillStyle = this.theme.a;
    ctx.fillRect(0, 0, w, h);

    const horizon = h * 0.42;
    const g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, this.theme.a);
    g.addColorStop(1, mix(this.theme.b, this.theme.accent, 0.28 + react * 0.3));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, horizon);

    ctx.strokeStyle = withAlpha(this.theme.accent2, 0.34 + react * 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    // receding horizontals
    const scroll = (this.t * 0.28) % 1;
    for (let i = 0; i < 22; i++) {
      const p = (i + scroll) / 22;
      const y = horizon + Math.pow(p, 2.4) * (h - horizon);
      ctx.moveTo(0, y); ctx.lineTo(w, y);
    }
    // verticals converging on the vanishing point
    for (let i = -14; i <= 14; i++) {
      ctx.moveTo(w / 2 + i * (w / 14), h);
      ctx.lineTo(w / 2 + i * 6, horizon);
    }
    ctx.stroke();

    // sun
    const r = Math.min(w, h) * (0.11 + react * 0.03);
    const sg = ctx.createRadialGradient(w / 2, horizon, 0, w / 2, horizon, r * 2.4);
    sg.addColorStop(0, withAlpha(this.theme.accent, 0.85));
    sg.addColorStop(1, withAlpha(this.theme.accent, 0));
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(w / 2, horizon, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* --------------------------------------------------------- colour utils */

export function hexToRgb(hex) {
  let h = String(hex).replace('#', '').trim();
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return { r: 128, g: 128, b: 128 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function withAlpha(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function mix(hexA, hexB, t) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r},${g},${bl})`;
}

export function isLight(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
}

function hsl(h, s, l) {
  // HSL → hex, so every palette value stays a hex string
  const a = s / 100 * Math.min(l / 100, 1 - l / 100);
  const f = n => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
