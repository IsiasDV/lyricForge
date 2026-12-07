// Game map preview registry for the 3D viewport editor.
// Self-contained inline map definitions (the full game map files live in the
// game repo; this editor needs them as data only). Each entry carries the
// editor tile layers plus the map definition fields, so every map exports
// to the same canonical .json preset (see /src/format/preset.js).

import { ASSET_TYPES } from '../core/assets.js';
import { exportMapToPreset } from '../format/preset.js';
import { collectMapObjects, getObjectModel } from './objects.js';

// Build a game map entry: inline mapDef + editor layers (id, name, width, height).
function makeGameMap(id, name, mapDef) {
  const layers = [
    { id: `${id}:layer:tile`, name: 'Tiles', type: 'tile', tiles: {} },
    { id: `${id}:layer:object`, name: 'Objects', type: 'object' },
  ];
  return { id, name, width: 128, height: 128, layers, gameDef: mapDef };
}

export const GAME_MAPS = [
  makeGameMap('tutorial', 'Tutorial', {
    ready: true,
    spawn: [0, 0.5, 0],
    barriers: [],
    behgernog: null,
    powerupMachine: null,
    enemyAreas: [],
  }),
  makeGameMap('night-of-the-living-void', 'Night of the Living Void', {
    model: 'assets/map_night/map/map.glb',
    scale: 0.75,
    noCollide: [],
    spawn: [0, 0.5, 0],
    powerupMachine: { at: [10.3, 0.0, 1.5] },
    perkMachine: { at: [5.8, 0.0, 1.4] },
    behgernog: { at: [-15.2, 0.09, 0.4] },
    enemyAreas: [{ min: [-20.2, -0.7, -30.6], max: [30.0, 12.1, 43.7] }],
    gunSpawns: [
      [9.4, 0.0, 16.7], [5.7, 0.0, -25.1], [-3.9, 5.1, 25.7], [-20.2, 0.7, 11.4], [22.8, 0, -5.6]
    ],
    ammoSpawns: [
      [8.3, 5.1, -16.5], [1.5, 5.1, 17.0], [22.0, 0.0, 29.4], [-9.4, 0.0, -16.4],
      [-18.7, 1.6, 42.3], [2.8, 0.2, 43.4], [-10.2, 5.1, -3.6], [-2.2, 0, 1.4]
    ],
  }),
  makeGameMap('ungaland', 'Ungaland', {
    model: 'assets/map_ungaland/map/newmap.glb',
    scale: 2,
    noCollide: [],
    spawn: [0, 5.2, 0],
    enemyAreas: [
      { min: [-18.8, 2.3, 3.8], max: [23.2, 8.2, 30.8] },
      { min: [-14.8, 5.0, -13.4], max: [10.8, 14.3, -0.3] },
    ],
    // Gun spawns — Ungaland has every type of gun; spawns cover both enemy areas.
    gunSpawns: [
      [0, 5.2, 15], [-10, 5.2, 25], [15, 5.2, 5],      // near spawn / area 1 edge
      [-5, 6, 20], [10, 6, 28], [-15, 4, 8],           // inside area 1
      [0, 7, -5], [5, 6, -10], [-8, 6, -8],            // inside area 2
      [12, 6, -12], [-12, 7, -2],                      // area 2 edges
    ],
    ammoSpawns: [
      [5, 5.2, 10], [-5, 5.2, 20], [10, 5.2, -5], [-15, 5.2, -10],   // near spawn
      [0, 6, 18], [-10, 5, 22], [15, 5, 3], [20, 5, 25],            // area 1
      [-3, 6, -8], [5, 5, -12], [-8, 6, -5], [8, 6, -2],            // area 2
      [-13, 7, -1], [10, 7, -4],                                   // area 2 edges
    ],
    teleporter: { at: [21.3, -10.0, 10.6], to: [0.0, 15.1, -2.2] },
    colorMachine: { at: [0.2, 8.0, -25.4] },
    powerupMachine: { at: [-4.1, 1.6, 19.4] },
    perkMachine: { at: [-4.1, 1.6, 23.9] },
    behgernog: { at: [-12.8, 4.8, 29.8] },
  }),
  makeGameMap('choco-rocklate-gladiator-arena', 'Choco-Rocklate Gladiator Arena', {
    model: 'assets/map_choco/map/map.glb',
    scale: 0.35,
    noCollide: [],
    spawn: [0, -1.0, 0],
    enemyAreas: [{ min: [-18.6, -1.1, -30.4], max: [57.7, 10.0, 5.5] }],
    enemyAreasOpen: [{ min: [-22.4, -1.1, -28.6], max: [37.7, 12.2, 130.8] }],
    barrier: { min: [-2.0, -1.1, 22.7], max: [4.6, 5.9, 24.4], cost: 500 },
    powerupMachine: { at: [50.5, -1.1, 4.8], cost: 350 },
    teleporters: { a: [5.8, -1.1, -25.8], b: [26.1, 7.7, 137.6], cost: 50 },
    colorMachine: { at: [38.3, 2.6, 116.2] },
    axeShop: { at: [24.8, -1.1, 60.7], cost: 150 },
    // Impact-Shawti 445 (impact shotgun) and El Rapido (rapid-fire) shops.
    // Coordinates from MAP_DATA['choco-rocklate-gladiator-arena'].
    shotgunShop: { at: [58.5, -1.06, 15] }, // Impakt-Shawti 445, 200 pts
    rapidoShop: { at: [0.6, 0.77, 91.4] }, // El Rapido, 300 pts
    // Weapon/ammo pickup spawns from the live choco map source.
    gunSpawns: [
      [23.5, -1.1, -2.2], [-15.5, -1.1, -31.0], [59.9, -1.1, -15.1], [-17.6, -1.1, 40.6],
      [-10.2, -0.3, 77.3], [40.1, 1.1, 95.5], [32.2, 8.5, 127.4], [9.4, -1.1, -30.4],
      [46.4, -1.1, 4.6], [20.6, 4.6, 100.4],
    ],
    ammoSpawns: [
      [15.8, 8.0, 120.2], [18.5, 0.1, 82.1], [2.1, -1.1, 54.1], [-18.7, 0.2, 83.7],
      [-33.7, -1.1, 31.9], [-10.2, -1.1, 4.4], [32.9, -1.1, -25.1], [4.4, -1.1, -10.4],
      [-18.6, -1.1, -12.4], [37.6, -1.1, 66.4],
    ],
    ammoModel: 'assets/general/Bullet.glb',
    lyricMachine: { at: [-10.1, 0.8, 92.0], cost: 650 },
    perkMachine: { at: [54.4, -1.06, 2.6] },
    behgernog: { at: [-15.4, -1.06, 2.4] },
  }),
  makeGameMap('endless-shot', 'Endless Shot', {
    model: 'assets/map_endless/map/map.glb',
    scale: 0.75,
    noCollide: ['Sphere'],
    spawn: [50.1, 0.4, -10.8],
    barriers: [
      { min: [23.8, 1.7, -17.4], max: [23.4, 7.6, -5.6], cost: 250 },
      { min: [8.6, -0.5, -39.7], max: [21.9, 7.5, -38.7], cost: 300 },
    ],
    enemyStages: [
      [{ min: [28, -1, -24], max: [58, 3, 3] }],
      [{ min: [-16, -1, -38], max: [58, 3, 3] }],
      [{ min: [-16, -1, -38], max: [58, 3, 3] }, { min: [-33, -2, -80], max: [63, 9, -42] }],
    ],
    brokenTeleporter: { at: [50.1, 0.36, -10.8], label: 'CHOCO-ROCKLATE' },
    powerupMachine: { at: [45, 0.62, -4], cost: 350 },
    colorMachine: { at: [0, -0.23, -12] },
    lyricMachine: { at: [20, 0.86, -48], cost: 650 },
    perkMachine: { at: [43, 0.72, -8] },
    behgernog: { at: [7, 0.08, -4] },
    teleporters: { a: [51, 0.32, -23], b: [40, -0.93, -50], cost: 50 },
    // Impact-Shawti 445 (impact shotgun) and El Rapido (rapid-fire) shops.
    // Coordinates from MAP_DATA['endless-shot'].
    shotgunShop: { at: [-9, -0.72, -15] }, // Impakt-Shawti 445, 200 pts
    rapidoShop: { at: [7, 2.29, -33] }, // El Rapido, 300 pts
    // Weapon/ammo pickup spawns from the live endless map source.
    gunSpawns: [
      [34.9, 1.1, -11.3], [5.7, 0.2, -10.3], [17.0, 4.5, -72.6], [54, 0.2, 2], [19, 1.6, -33],
    ],
    ammoSpawns: [
      [34.0, 1.2, -1.0], [-3.9, -0.1, -23.2], [-16.4, 2.6, -65.5], [48.8, 2.8, -57.4],
      [51, 0.3, -19], [-16, 2.7, -26],
    ],
    ammoModel: 'assets/map_endless/map/ClipMag.glb',
    pillars: { region: { min: [-15.2, 1.1, -75.8], max: [51.5, 6.1, -56.3] }, count: 14 },
  }),
  makeGameMap('forterresso-de-beh', 'Forterresso de Beh', {
    model: 'assets/map_forterresso-de-beh/map/newmap.glb',
    scale: 1,
    noCollide: ['Plane.004', 'Cube.008', 'Cube.009'],
    lava: { mesh: 'Plane.004' },
    navHops: true,
    spawn: [-4.9, -3.15, -104.6],
    barriers: [
      { min: [-6.6, -3.6, -80.9], max: [-1.0, 3.5, -79.9], cost: 250 },
      { min: [-6.6, -0.6, -33.5], max: [-0.5, 5.0, -32.5], cost: 300 },
    ],
    enemyStages: [
      [{ min: [-72, -9, -116], max: [45, 15, 45] }],
      [{ min: [-72, -9, -116], max: [45, 15, 45] }],
      [{ min: [-72, -9, -116], max: [45, 15, 45] }],
    ],
    // Weapon shops — Impact-Shawti 445 (shotgun) and El Rapido (rapid-fire rifle).
    shotgunShop: { at: [-8, -3.15, -95], cost: 200 },
    rapidoShop: { at: [-30, 1.5, -10], cost: 300 },
    powerupMachine: { at: [-4, -1.11, -112], cost: 350 },
    perkMachine: { at: [1, -3.15, -93], cost: 1000 },
    colorMachine: { at: [-7, -3.15, -60] },
    lyricMachine: { at: [-10, 1.38, 0], cost: 650 },
    behgernog: { at: [-52, 0.5, -5] },
    teleporters: { a: [-11, 0.31, -96], b: [-33, 1.92, -7], cost: 50 },
  }),
  makeGameMap('fearvelations', 'Fearvelations', {
    ready: false,
    model: 'assets/map_fearvelations/map/map.glb',
    scale: 1,
    noCollide: [],
    spawn: [0, 0.5, 0],
    enemyAreas: [],
  }),
  makeGameMap('dead-behs-arcade', 'Dead Behs Arcade', {
    ready: true,
  }),
];

// Source set the asset receiver downloads for a previewable game map: its 3D
// model(s) plus any images the map definition carries (loading screen, banner...).
export function gameMapSources(gmap) {
  const mapDef = gmap?.mapDef ?? gmap ?? null;
  const sources = {};
  for (const type of ASSET_TYPES) sources[type] = [];
  const push = (type, url) => {
    if (!url || typeof url !== 'string') return;
    if (!sources[type].some((e) => (typeof e === 'string' ? e : e?.url) === url)) sources[type].push(url);
  };
  for (const url of mapDef?.assets?.images ?? []) push('images', url);
  for (const url of mapDef?.assets?.models ?? []) push('models', url);
  if (mapDef?.model) push('models', mapDef.model);
  // Per-object GLB models the editor renders (machines, pillars, shop props).
  for (const o of collectMapObjects(mapDef)) {
    const m = getObjectModel(o);
    if (m) push('models', m);
  }
  return sources;
}

export function gameMapById(id) {
  const g = GAME_MAPS.find((m) => m.id === id);
  return g ? { ...g.gameDef, id: g.id, name: g.name, width: g.width, height: g.height, layers: g.layers } : null;
}

export function gameMaps() {
  return GAME_MAPS;
}

// Export a game map to the canonical .json preset format.
export function exportGameMapToPreset(id) {
  const gmap = gameMapById(id);
  if (!gmap) return null;
  return exportMapToPreset({ id: gmap.id, name: gmap.name, width: 128, height: 128, layers: [] }, gmap);
}

