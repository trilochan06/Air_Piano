#!/usr/bin/env node
/**
 * Fetches the MediaPipe hand-tracking runtime and model into the repo so
 * Air Piano can run with no third-party CDN — useful for offline demos,
 * locked-down networks, or if you would simply rather self-host.
 *
 *   npm run vendor
 *
 * Both destinations are git-ignored; `js/hands.js` prefers them when
 * present and falls back to the public CDNs when they are not.
 */

import { mkdir, rm, readdir, rename } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = '0.10.14';
const RUNTIME_DIR = join(ROOT, 'vendor', 'tasks-vision');
const MODEL_DIR = join(ROOT, 'models');
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const log = (...a) => console.log('  ', ...a);

async function run(cmd, args, cwd) {
  await new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve() : reject(new Error(`${cmd} exited with ${code}`)));
  });
}

async function vendorRuntime() {
  console.log(`\n▸ @mediapipe/tasks-vision@${VERSION}`);
  const tmp = join(ROOT, '.vendor-tmp');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });

  log('downloading from npm…');
  await run('npm', ['pack', `@mediapipe/tasks-vision@${VERSION}`, '--silent'], tmp);
  const [tgz] = (await readdir(tmp)).filter(f => f.endsWith('.tgz'));
  if (!tgz) throw new Error('npm pack produced no tarball');

  log('extracting…');
  await rm(RUNTIME_DIR, { recursive: true, force: true });
  await mkdir(RUNTIME_DIR, { recursive: true });
  await run('tar', ['xzf', tgz, '-C', RUNTIME_DIR, '--strip-components=1'], tmp);

  // keep only what the browser actually loads
  for (const f of await readdir(RUNTIME_DIR)) {
    if (f.endsWith('.map') || f.endsWith('.cjs') || f.endsWith('.d.ts')) {
      await rm(join(RUNTIME_DIR, f), { force: true });
    }
  }
  await rm(tmp, { recursive: true, force: true });
  log('→ vendor/tasks-vision');
}

async function vendorModel() {
  console.log('\n▸ hand_landmarker.task');
  await mkdir(MODEL_DIR, { recursive: true });
  const dest = join(MODEL_DIR, 'hand_landmarker.task');
  const part = dest + '.part';

  log('downloading model…');
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`model download failed: HTTP ${res.status}`);
  await pipeline(res.body, createWriteStream(part));
  await rename(part, dest);
  log('→ models/hand_landmarker.task');
}

try {
  await vendorRuntime();
  await vendorModel();
  console.log('\n✅ Vendored. Air Piano will now run without any third-party CDN.\n');
} catch (err) {
  console.error('\n❌ Vendoring failed:', err.message);
  console.error('   The app still works — it falls back to the public CDNs.\n');
  process.exit(1);
}
