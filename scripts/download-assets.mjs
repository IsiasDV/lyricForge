// One-off: download all game map GLB models from riseoflyric.com into the
// editor repo so the GitHub Pages build can serve them same-origin (no CORS).
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'src', 'editor', 'assets');

const MODELS = [
  'map_night/map/map.glb',
  'map_ungaland/map/map.glb',
  'map_choco/map/map.glb',
  'map_endless/map/map.glb',
  'map_forterresso-de-beh/map/map.glb',
  'map_fearvelations/map/map.glb',
];

function download(url, dest) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`${url} -> ${res.statusCode}`));
        return;
      }
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve(dest)));
    }).on('error', (e) => {
      fs.rmSync(dest, { force: true });
      reject(e);
    });
  });
}

const BASE = 'https://riseoflyric.com/assets/';
for (const m of MODELS) {
  try {
    await download(`${BASE}${m}`, path.join(ASSETS_DIR, m));
    console.log('OK', m);
  } catch (e) {
    console.error('FAIL', m, e.message);
  }
}
console.log('Done');