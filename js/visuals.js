/* ============================================================
   visuals.js — everything painted on the stage canvas.

   Layer order:
     background → camera → mode overlay → skeleton/trails
     → waveform ribbon → spectrum → particles/ripples → labels
   ============================================================ */

import { BONES } from './hands.js';
import { withAlpha, mix } from './themes.js';

export class Visuals {
  constructor(canvas, themes) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.themes = themes;
    this.w = 0; this.h = 0; this.dpr = 1;

    this.opts = {
      camOpacity: 0.62,
      skeleton: true,
      trails: true,
      wave: true,
      spectrum: true,
      showCam: true,
      mirror: true
    };

    this.particles = [];
    this.ripples = [];
    this.trails = new Map();      // key -> [{x,y,age}]
    this.flashes = new Map();     // zone key -> 0–1 glow
    this.waveOffset = 0;
  }

  resize() {
    const dpr = this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.w = w; this.h = h;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* -------------------------------------------------------- effects */

  burst(x, y, color, count = 14, power = 1) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (40 + Math.random() * 190) * power;
      this.particles.push({
        x: x * this.w, y: y * this.h,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 30,
        life: 1, decay: 0.5 + Math.random() * 0.7,
        size: 1.5 + Math.random() * 3.5 * power,
        color
      });
    }
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
  }

  ripple(x, y, color, power = 1, ghost = false) {
    this.ripples.push({
      x: x * this.w, y: y * this.h,
      r: 4, max: (70 + 130 * power),
      life: 1, color, ghost
    });
    if (this.ripples.length > 90) this.ripples.shift();
  }

  flash(key, amount = 1) {
    this.flashes.set(key, Math.min(1.4, (this.flashes.get(key) || 0) + amount));
  }

  /* ---------------------------------------------------------- frame */

  /**
   * @param {object} f frame payload
   *   {dt, video, hands, level, wave, spectrum, mode, zones, ghosts, palette}
   */
  render(f) {
    const ctx = this.ctx;
    const { w, h } = this;

    this.themes.draw(ctx, w, h, f.dt, f.level);

    if (this.opts.showCam && f.video && f.video.readyState >= 2) this._camera(f.video);

    // readability scrim so UI and overlays stay legible over any camera image
    const tone = document.documentElement.dataset.tone === 'light';
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, tone ? 'rgba(255,255,255,.34)' : 'rgba(0,0,0,.38)');
    scrim.addColorStop(0.45, 'rgba(0,0,0,0)');
    scrim.addColorStop(1, tone ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.42)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);

    if (f.zones) this._zones(f.zones, f.mode, f.palette);
    if (this.opts.spectrum && f.spectrum) this._spectrum(f.spectrum, f.palette, f.level);
    if (f.ghosts) this._ghosts(f.ghosts, f.palette);
    if (this.opts.trails) this._trails(f.hands, f.palette, f.dt);
    if (this.opts.skeleton) this._skeleton(f.hands, f.palette);
    // in keys mode the ribbon sits above the keyboard strip so it never
    // fights with the key labels
    if (this.opts.wave && f.wave) {
      this._ribbon(f.wave, f.palette, f.level, f.dt, f.mode === 'keys' ? 0.42 : 0.72);
    }

    this._ripples(f.dt);
    this._particles(f.dt);

    // decay zone glows
    for (const [k, v] of this.flashes) {
      const n = v - f.dt * 2.6;
      if (n <= 0) this.flashes.delete(k); else this.flashes.set(k, n);
    }
  }

  /* -------------------------------------------------------- layers */

  _camera(video) {
    const ctx = this.ctx;
    const { w, h } = this;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return;

    // object-fit: cover
    const scale = Math.max(w / vw, h / vh);
    const dw = vw * scale, dh = vh * scale;
    const dx = (w - dw) / 2, dy = (h - dh) / 2;

    ctx.save();
    ctx.globalAlpha = this.opts.camOpacity;
    if (this.opts.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, w - dx - dw, dy, dw, dh);
    } else {
      ctx.drawImage(video, dx, dy, dw, dh);
    }
    ctx.restore();
  }

  /** Mode-specific playing surface: keys, strings or pads. */
  _zones(zones, mode, pal) {
    const ctx = this.ctx;
    const { w, h } = this;
    const ink = pal.ink || '#ffffff';

    if (mode === 'keys') {
      const top = zones.top * h;
      ctx.save();
      ctx.fillStyle = withAlpha(pal.a, 0.34);
      ctx.fillRect(0, top, w, h - top);
      ctx.strokeStyle = withAlpha(pal.accent, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(w, top); ctx.stroke();

      zones.keys.forEach((k, i) => {
        const x = k.x0 * w, kw = (k.x1 - k.x0) * w;
        const glow = this.flashes.get('key' + i) || 0;
        ctx.fillStyle = glow > 0
          ? withAlpha(i % zones.perOctave === 0 ? pal.accent2 : pal.accent, 0.22 + glow * 0.55)
          : withAlpha(ink, i % 2 ? 0.06 : 0.12);
        ctx.fillRect(x + 2, top + 4, kw - 4, h - top - 8);

        if (glow > 0) {
          ctx.save();
          ctx.shadowBlur = 26 * glow;
          ctx.shadowColor = pal.accent;
          ctx.strokeStyle = withAlpha(pal.accent2, glow);
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 2, top + 4, kw - 4, h - top - 8);
          ctx.restore();
        }
        ctx.fillStyle = withAlpha(ink, 0.62 + glow * 0.38);
        ctx.font = `600 ${Math.min(13, kw * 0.32)}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(k.name, x + kw / 2, h - 14);
      });
      ctx.restore();

    } else if (mode === 'harp') {
      ctx.save();
      zones.strings.forEach((s, i) => {
        const x = s.x * w;
        const glow = this.flashes.get('str' + i) || 0;
        ctx.strokeStyle = withAlpha(glow > 0 ? pal.accent2 : ink, 0.18 + glow * 0.8);
        ctx.lineWidth = 1 + glow * 3;
        if (glow > 0) { ctx.shadowBlur = 22 * glow; ctx.shadowColor = pal.accent; }
        ctx.beginPath();
        // a plucked string wobbles
        if (glow > 0.02) {
          const amp = glow * 16;
          ctx.moveTo(x, h * 0.08);
          for (let y = h * 0.08; y <= h * 0.92; y += 12) {
            const p = (y - h * 0.08) / (h * 0.84);
            ctx.lineTo(x + Math.sin(p * Math.PI) * amp * Math.sin(performance.now() / 26 + i), y);
          }
        } else {
          ctx.moveTo(x, h * 0.08); ctx.lineTo(x, h * 0.92);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      });
      ctx.restore();

    } else if (mode === 'drums') {
      const labels = ['KICK', 'SNARE', 'HAT', 'CLAP'];
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const cx = (i % 2) * w / 2, cy = Math.floor(i / 2) * h / 2;
        const glow = this.flashes.get('pad' + i) || 0;
        ctx.fillStyle = withAlpha(i % 2 ? pal.accent2 : pal.accent, 0.05 + glow * 0.4);
        ctx.fillRect(cx + 8, cy + 8, w / 2 - 16, h / 2 - 16);
        ctx.strokeStyle = withAlpha(ink, 0.18 + glow * 0.7);
        ctx.lineWidth = 1 + glow * 3;
        ctx.strokeRect(cx + 8, cy + 8, w / 2 - 16, h / 2 - 16);
        ctx.fillStyle = withAlpha(ink, 0.45 + glow * 0.55);
        ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(labels[i], cx + w / 4, cy + h / 4);
      }
      ctx.restore();

    } else if (mode === 'theremin') {
      ctx.save();
      ctx.strokeStyle = withAlpha(ink, 0.11);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 8; i++) { const x = w * i / 8; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let i = 1; i < 5; i++) { const y = h * i / 5; ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
      ctx.fillStyle = withAlpha(ink, 0.4);
      ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('← LOW      PITCH      HIGH →', 14, h * 0.5 - 8);
      ctx.save();
      ctx.translate(14, h * 0.5 + 6);
      ctx.fillText('↑ LOUD    VOLUME    QUIET ↓', 0, 0);
      ctx.restore();
      ctx.restore();
    }
  }

  _skeleton(hands, pal) {
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.save();
    for (const hand of hands) {
      const col = hand.label === 'Left' ? pal.accent : pal.accent2;

      ctx.strokeStyle = withAlpha(col, 0.5);
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const [a, b] of BONES) {
        ctx.moveTo(hand.points[a].x * w, hand.points[a].y * h);
        ctx.lineTo(hand.points[b].x * w, hand.points[b].y * h);
      }
      ctx.stroke();

      ctx.shadowBlur = 12;
      ctx.shadowColor = col;
      for (let i = 0; i < hand.points.length; i++) {
        const p = hand.points[i];
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.fillStyle = isTip ? col : withAlpha(pal.ink || '#ffffff', 0.85);
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, isTip ? 5 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // pinch indicator
      if (hand.pinch) {
        const a = hand.points[4], b = hand.points[8];
        const mx = (a.x + b.x) / 2 * w, my = (a.y + b.y) / 2 * h;
        ctx.strokeStyle = withAlpha(col, 0.9);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 14 + Math.sin(performance.now() / 90) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // gesture badge above the hand
      ctx.fillStyle = withAlpha(col, 0.92);
      ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      const bx = hand.palm.x * w, by = hand.palm.y * h - hand.size * h * 1.5;
      ctx.fillText(hand.gesture.toUpperCase(), bx, Math.max(16, by));
    }
    ctx.restore();
  }

  _trails(hands, pal, dt) {
    const ctx = this.ctx;
    const { w, h } = this;
    const seen = new Set();

    for (const hand of hands) {
      hand.tips.forEach((tip, f) => {
        if (!tip.up) return;
        const key = `${hand.label}${hand.index}-${f}`;
        seen.add(key);
        let arr = this.trails.get(key);
        if (!arr) { arr = []; this.trails.set(key, arr); }
        arr.push({ x: tip.x, y: tip.y, age: 0 });
        if (arr.length > 22) arr.shift();
      });
    }

    for (const [key, arr] of this.trails) {
      for (const p of arr) p.age += dt;
      while (arr.length && arr[0].age > 0.55) arr.shift();
      if (!arr.length) { this.trails.delete(key); continue; }
      if (!seen.has(key) && arr.length < 2) continue;

      const col = key.startsWith('Left') ? pal.accent : pal.accent2;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i], q = arr[i - 1];
        // a fingertip that "teleports" means tracking re-acquired the hand;
        // start a new stroke instead of drawing a streak across the screen
        const jumped = q && Math.hypot(p.x - q.x, p.y - q.y) > 0.18;
        if (i === 0 || jumped) ctx.moveTo(p.x * w, p.y * h);
        else ctx.lineTo(p.x * w, p.y * h);
      }
      ctx.strokeStyle = withAlpha(col, 0.34);
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  /** The signature audio ribbon that sweeps across the screen. */
  _ribbon(wave, pal, level, dt, at = 0.72) {
    const ctx = this.ctx;
    const { w, h } = this;
    this.waveOffset += dt * 0.6;

    const mid = h * at;
    const amp = h * (0.05 + level * 0.22);
    const step = Math.max(2, Math.floor(wave.length / Math.min(w, 480)));

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, withAlpha(pal.accent, 0.15));
    grad.addColorStop(0.5, withAlpha(pal.accent, 0.95));
    grad.addColorStop(1, withAlpha(pal.accent2, 0.2));

    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      const n = Math.floor(wave.length / step);
      for (let i = 0; i < n; i++) {
        const v = wave[i * step] || 0;
        const x = (i / (n - 1)) * w;
        const drift = Math.sin(x / w * 3.4 + this.waveOffset * (pass ? -1 : 1)) * h * 0.02;
        const y = mid + drift + v * amp * (pass ? 0.55 : 1);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = pass ? withAlpha(pal.accent2, 0.4) : grad;
      ctx.lineWidth = pass ? 1.5 : 2.5;
      ctx.shadowBlur = pass ? 6 : 20;
      ctx.shadowColor = pass ? pal.accent2 : pal.accent;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  _spectrum(spec, pal, level) {
    const ctx = this.ctx;
    const { w, h } = this;
    const bars = 56;
    const bw = w / bars;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < bars; i++) {
      // logarithmic-ish bin picking so bass doesn't hog the display
      const idx = Math.floor(Math.pow(i / bars, 1.7) * (spec.length * 0.62));
      const v = spec[idx] / 255;
      const bh = Math.pow(v, 1.5) * h * 0.3;
      if (bh < 1) continue;
      ctx.fillStyle = withAlpha(i / bars < 0.5 ? pal.accent : pal.accent2, 0.14 + v * 0.4);
      ctx.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    }
    ctx.restore();
    void level;
  }

  _ghosts(ghosts, pal) {
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.save();
    for (const g of ghosts) {
      const r = 8 + g.age * 30;
      ctx.strokeStyle = withAlpha(pal.accent2, Math.max(0, 0.5 - g.age * 0.5));
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(g.x * w, g.y * h, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _ripples(dt) {
    const ctx = this.ctx;
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.r += (r.max - r.r) * dt * 5.5;
      r.life -= dt * 1.5;
      if (r.life <= 0) { this.ripples.splice(i, 1); continue; }
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.strokeStyle = withAlpha(r.color, r.life * (r.ghost ? 0.3 : 0.75));
      ctx.lineWidth = r.ghost ? 1 : 2.5;
      if (r.ghost) ctx.setLineDash([3, 5]); else ctx.setLineDash([]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  _particles(dt) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt * p.decay;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 220 * dt;      // gravity
      p.vx *= 1 - dt * 1.1;
      ctx.fillStyle = withAlpha(p.color, p.life * 0.85);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Compose a shareable PNG of the current frame with a caption bar. */
  poster(caption) {
    const src = this.canvas;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const c = out.getContext('2d');
    c.drawImage(src, 0, 0);

    const pad = out.width * 0.035;
    const barH = out.height * 0.09;
    const g = c.createLinearGradient(0, out.height - barH * 1.6, 0, out.height);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.72)');
    c.fillStyle = g;
    c.fillRect(0, out.height - barH * 1.6, out.width, barH * 1.6);

    const pal = this.themes.theme;
    c.fillStyle = mix(pal.accent, pal.accent2, 0.5);
    c.font = `700 ${barH * 0.4}px ui-sans-serif, system-ui, sans-serif`;
    c.textAlign = 'left';
    c.fillText('AIR PIANO', pad, out.height - barH * 0.55);
    c.fillStyle = 'rgba(255,255,255,.8)';
    c.font = `400 ${barH * 0.28}px ui-sans-serif, system-ui, sans-serif`;
    c.fillText(caption, pad, out.height - barH * 0.2);
    return out;
  }
}
