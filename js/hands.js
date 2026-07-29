/* ============================================================
   hands.js — camera + MediaPipe hand landmarks + gesture reading.

   Everything downstream consumes the normalised `Hand` objects
   produced here, so screen-space maths lives in one place.
   ============================================================ */

/**
 * Where to look for the MediaPipe runtime, in order of preference.
 * A self-hosted copy (see `npm run vendor`) wins, so the app can run
 * on a locked-down network or fully offline; public CDNs are the
 * fallback so a plain `git clone` still works with no build step.
 */
/** Project root, resolved from this module so sub-directory deploys work. */
const ROOT = new URL('../', import.meta.url);

const RUNTIME_SOURCES = [
  new URL('vendor/tasks-vision', ROOT).href,
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14',
  'https://unpkg.com/@mediapipe/tasks-vision@0.10.14'
];

const MODEL_SOURCES = [
  new URL('models/hand_landmarker.task', ROOT).href,
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
];

/** Landmark indices we care about. */
const TIP = [4, 8, 12, 16, 20];
const PIP = [2, 6, 10, 14, 18];
const MCP = [1, 5, 9, 13, 17];

/** Bone pairs for skeleton drawing. */
export const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

export class HandTracker {
  constructor() {
    this.video = null;
    this.stream = null;
    this.landmarker = null;
    this.running = false;
    this.mirror = true;
    this.hands = [];
    this.lastVideoTime = -1;
    this.error = null;
    this._prev = new Map();   // handKey -> previous tip positions, for velocity

    // Detection is synchronous and can be far more expensive than a frame.
    // We measure it and back off so rendering never stalls on slow hardware.
    this.detectCost = 0;
    this.nextDetectAt = 0;
    this.detectFps = 0;
  }

  /** Ask for the camera. Throws a human-readable error on failure. */
  async openCamera(video, facing = 'user') {
    this.video = video;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('This browser has no camera API. Try the keyboard mode.');
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: facing,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });
    } catch (err) {
      const map = {
        NotAllowedError: 'Camera permission was denied. Allow it in the address bar, or switch to keyboard mode.',
        NotFoundError: 'No camera found on this device. Keyboard mode still works.',
        NotReadableError: 'The camera is busy in another app. Close it and try again.',
        SecurityError: 'Cameras need a secure page (https:// or localhost).'
      };
      throw new Error(map[err.name] || ('Camera error: ' + err.message));
    }
    video.srcObject = this.stream;
    await video.play();
    await new Promise(res => {
      if (video.videoWidth) return res();
      video.onloadedmetadata = () => res();
    });
    return { width: video.videoWidth, height: video.videoHeight };
  }

  /**
   * Load the MediaPipe runtime and hand model.
   * Tries each source in turn, and each delegate (GPU then CPU) per source.
   * @param {(msg: string) => void} onProgress
   */
  async loadModel(onProgress = () => {}) {
    const model = await this._firstReachable(MODEL_SOURCES);
    const failures = [];

    for (const base of RUNTIME_SOURCES) {
      try {
        onProgress(base.startsWith('.') ? 'Loading hand tracking…' : 'Fetching hand tracking…');
        const { FilesetResolver, HandLandmarker } = await import(`${base}/vision_bundle.mjs`);
        const fileset = await FilesetResolver.forVisionTasks(`${base}/wasm`);
        const opts = delegate => ({
          baseOptions: { modelAssetPath: model, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
        try {
          this.landmarker = await HandLandmarker.createFromOptions(fileset, opts('GPU'));
        } catch {
          this.landmarker = await HandLandmarker.createFromOptions(fileset, opts('CPU'));
        }
        this.source = base;
        this.running = true;
        return this.landmarker;
      } catch (err) {
        failures.push(`${base}: ${err.message}`);
      }
    }
    this.error = failures.join(' | ');
    throw new Error('Could not load the hand-tracking model. Check your connection, or self-host it with `npm run vendor`.');
  }

  /** First URL that answers a HEAD request, falling back to the last entry. */
  async _firstReachable(urls) {
    for (const url of urls.slice(0, -1)) {
      try {
        const res = await fetch(url, { method: 'HEAD' });
        if (res.ok) return url;
      } catch { /* try the next one */ }
    }
    return urls[urls.length - 1];
  }

  stop() {
    this.running = false;
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.hands = [];
  }

  /**
   * Run detection for the current video frame.
   * Returns an array of Hand objects in *display* space (mirrored if enabled),
   * normalised to 0–1 with y pointing down.
   */
  detect(nowMs) {
    if (!this.running || !this.landmarker || !this.video || this.video.readyState < 2) return this.hands;
    if (nowMs < this.nextDetectAt) return this.hands;
    if (this.video.currentTime === this.lastVideoTime) return this.hands;
    this.lastVideoTime = this.video.currentTime;

    const t0 = performance.now();
    let res;
    try {
      res = this.landmarker.detectForVideo(this.video, nowMs);
    } catch {
      return this.hands;
    }
    // exponential average of the cost, then leave at least as much time
    // again for painting — 60 Hz when cheap, gracefully slower when not
    const cost = performance.now() - t0;
    this.detectCost = this.detectCost ? this.detectCost * 0.85 + cost * 0.15 : cost;
    const interval = Math.min(200, Math.max(16, this.detectCost * 1.1));
    this.nextDetectAt = nowMs + interval;
    this.detectFps = Math.round(1000 / interval);

    const out = [];
    const lists = res.landmarks || [];
    for (let i = 0; i < lists.length; i++) {
      const raw = lists[i];
      const handedRaw = res.handedness?.[i]?.[0]?.categoryName || (i === 0 ? 'Right' : 'Left');
      // the camera image is mirrored for the player, so left/right swap too
      const label = this.mirror ? (handedRaw === 'Left' ? 'Right' : 'Left') : handedRaw;
      out.push(this._readHand(raw, label, i, nowMs));
    }
    this.hands = out;
    return out;
  }

  _readHand(raw, label, index, nowMs) {
    const pts = raw.map(p => ({
      x: this.mirror ? 1 - p.x : p.x,
      y: p.y,
      z: p.z
    }));

    const wrist = pts[0];
    const midMcp = pts[9];
    // hand "size" in normalised units — used to make thresholds distance-invariant
    const size = Math.max(0.06, dist(wrist, midMcp));

    // Finger extension. For the four fingers, a tip further from the wrist
    // than its PIP joint means extended — robust to hand rotation.
    const fingersUp = [];
    for (let f = 0; f < 5; f++) {
      if (f === 0) {
        // thumb: compare tip-to-pinky-mcp against ip-to-pinky-mcp
        const ref = pts[17];
        fingersUp.push(dist(pts[4], ref) > dist(pts[3], ref) * 1.12);
      } else {
        fingersUp.push(dist(pts[TIP[f]], wrist) > dist(pts[PIP[f]], wrist) * 1.08);
      }
    }
    const count = fingersUp.filter(Boolean).length;

    const pinchDist = dist(pts[4], pts[8]) / size;
    const pinch = pinchDist < 0.55;
    const pinchAmount = clamp(1 - (pinchDist - 0.3) / 0.7, 0, 1);

    // tips with per-frame velocity
    const key = `${label}${index}`;
    const prev = this._prev.get(key);
    const dt = prev ? Math.max(8, nowMs - prev.t) : 16;
    const tips = TIP.map((idx, f) => {
      const p = pts[idx];
      const q = prev?.tips?.[f];
      return {
        x: p.x, y: p.y,
        up: fingersUp[f],
        vx: q ? (p.x - q.x) * 1000 / dt : 0,
        vy: q ? (p.y - q.y) * 1000 / dt : 0
      };
    });
    this._prev.set(key, { t: nowMs, tips: tips.map(t => ({ x: t.x, y: t.y })) });

    const palm = {
      x: (wrist.x + midMcp.x + pts[5].x + pts[17].x) / 4,
      y: (wrist.y + midMcp.y + pts[5].y + pts[17].y) / 4
    };

    // openness: mean tip distance from the palm, normalised by hand size
    let spread = 0;
    for (const t of tips) spread += dist(t, palm);
    spread = clamp((spread / 5 / size - 0.9) / 1.5, 0, 1);

    return {
      index,
      label,                 // 'Left' | 'Right' from the player's point of view
      points: pts,
      tips,
      palm,
      size,
      fingersUp,
      count,
      pinch,
      pinchAmount,
      spread,
      gesture: GESTURE_NAMES[count] || '—',
      /** waveform implied by the gesture */
      wave: GESTURE_WAVES[count] || 'sawtooth'
    };
  }
}

export const GESTURE_NAMES = ['Fist', 'Point', 'Peace', 'Three', 'Four', 'Open'];
export const GESTURE_WAVES = ['sine', 'sine', 'triangle', 'square', 'sawtooth', 'super'];

function dist(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
