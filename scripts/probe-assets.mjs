// One-off: probe riseoflyric.com for the remaining map GLB models + assets.
// Tries several likely path conventions per map and downloads whatever exists.
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'src', 'editor', 'assets');

const BASE = 'https://riseoflyric.com/';

// Candidate relative paths to probe for each map's model.
const CANDIDATES = {
  map_ungaland: [
    'assets/map_ungaland/map/map.glb',
    'assets/map_ungaland/map/model.glb',
    'assets/map_ungaland/model.glb',
    'assets/map_ungaland/map.glb',
    'assets/map_ungaland/ungaland.glb',
    'assets/map_ungaland/maps/map.glb',
    'assets/map_ungaland/scene.glb',
  ],
  'map_forterresso-de-beh': [
    'assets/map_forterresso-de-beh/map/map.glb',
    'assets/map_forterresso-de-beh/map/model.glb',
    'assets/map_forterresso-de-beh/model.glb',
    'assets/map_forterresso-de-beh/map.glb',
    'assets/map_forterresso-de-beh/forterresso.glb',
    'assets/map_forterresso-de-beh/maps/map.glb',
    'assets/map_forterresso-de-beh/scene.glb',
  ],
  map_fearvelations: [
    'assets/map_fearvelations/map/map.glb',
    'assets/map_fearvelations/map/model.glb',
    'assets/map_fearvelations/model.glb',
    'assets/map_fearvelations/map.glb',
    'assets/map_fearvelations/fearvelations.glb',
    'assets/map_fearvelations/maps/map.glb',
    'assets/map_fearvelations/scene.glb',
  ],
};

function head(url) {
  return new Promise((resolve) => {
    const req = https.request(url, { method: 'HEAD' }, (res) => {
      resolve({ status: res.statusCode, type: res.headers['content-type'] ?? '', len: Number(res.headers['content-length'] ?? 0) });
      res.resume();
    });
    req.on('error', () => resolve({ status: 0, type: '', len: 0 }));
    req.end();
  });
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        fs.rmSync(dest, { force: true });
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

async function main() {
  for (const [map, paths] of Object.entries(CANDIDATES)) {
    console.log(`\n== ${map} ==`);
    for (const p of paths) {
      const url = BASE + p;
      const h = await head(url);
      const ok = h.status === 200 && (h.type.includes('gltf') || h.type.includes('octet-stream'));
      console.log(`${ok ? 'FOUND' : '     '} [${h.status}] ${p} (${h.type}, ${h.len} bytes)`);
      if (ok) break;
    }
  }
}

main();
