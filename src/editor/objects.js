// Pure game-object inventory for the 3D viewport editor.
// Turns a game map definition into the flat list of things the map contains:
// map models, spawns, barriers, enemy areas, machines, hazards, ...

export const OBJECT_KINDS = Object.freeze([
  'map-model',
  'spawn',
  'gun-spawn',
  'ammo-spawn',
  'barrier',
  'enemy-area',
  'enemy-area-open',
  'enemy-stage',
  'teleporter',
  'teleporter-a',
  'teleporter-b',
  'broken-teleporter',
  'color-machine',
  'powerup-machine',
  'perk-machine',
  'behgernog',
  'lyric-machine',
  'shop',
  'impact-shotgun-shop',
  'rapid-fire-shop',
  'lava',
  'pillar',
  'no-collide',
]);

// Real GLB models used to render certain object kinds instead of placeholder
// primitives. The editor downloads these via the asset receiver (see
// gameMapSources in game-maps.js).
export const OBJECT_MODELS = Object.freeze({
  'lyric-machine': 'assets/general/lyric.glb',
  'shop': 'assets/general/axe.glb',
  'rapid-fire-shop': 'assets/weapon_rapido/RapidfireGun.glb',
  'impact-shotgun-shop': 'assets/weapon_impakt/ImpactShotgun.glb',
  'gun-spawn': 'assets/general/Gun.glb',
});

export const PILLAR_VARIANTS = Object.freeze([
  'assets/map_endless/map/BluePilliar.glb',
  'assets/map_endless/map/GreenPilliar.glb',
  'assets/map_endless/map/RedPilliar.glb',
]);

// GLB model URL for an object, or null when no real model exists (a placeholder
// primitive is used instead).
export function getObjectModel(obj) {
  if (!obj) return null;
  switch (obj.kind) {
    case 'map-model': return obj.model ?? null;
    case 'lyric-machine': return OBJECT_MODELS['lyric-machine'];
    case 'shop': return OBJECT_MODELS['shop'];
    case 'rapid-fire-shop': return OBJECT_MODELS['rapid-fire-shop'];
    case 'impact-shotgun-shop': return OBJECT_MODELS['impact-shotgun-shop'];
    case 'gun-spawn': return null; // translucent placeholder only
    case 'ammo-spawn': return null; // translucent placeholder only
    case 'pillar': return PILLAR_VARIANTS[(obj.pillarIndex ?? 0) % PILLAR_VARIANTS.length];
    default: return null;
  }
}

export function collectMapObjects(mapDef) {
  const mapId = mapDef?.id ?? 'unknown';
  const out = [];
  const add = (kind, extra) => out.push({ mapId, kind, ...(extra ?? {}) });

  if (mapDef?.model) add('map-model', { model: mapDef.model, scale: mapDef.scale ?? 1 });
  if (mapDef?.spawn) add('spawn', { at: mapDef.spawn });

  for (const b of mapDef?.barriers ?? []) add('barrier', b);
  if (mapDef?.barrier) add('barrier', mapDef.barrier);

  for (const e of mapDef?.enemyAreas ?? []) add('enemy-area', e);
  for (const e of mapDef?.enemyAreasOpen ?? []) add('enemy-area-open', e);
  for (const st of mapDef?.enemyStages ?? []) for (const e of st) add('enemy-stage', { ...e, stage: st });

  const machine = (kind, def) => { if (def) add(kind, def); };
  machine('teleporter', mapDef?.teleporter);
  if (mapDef?.teleporters) { machine('teleporter-a', mapDef.teleporters.a); machine('teleporter-b', mapDef.teleporters.b); }
  machine('broken-teleporter', mapDef?.brokenTeleporter);
  machine('color-machine', mapDef?.colorMachine);
  machine('powerup-machine', mapDef?.powerupMachine);
  machine('perk-machine', mapDef?.perkMachine);
  machine('behgernog', mapDef?.behgernog);
  machine('lyric-machine', mapDef?.lyricMachine);
  machine('shop', mapDef?.axeShop);
  // Two more weapon shops (impact shotgun / rapid-fire rifle), matching the game's
  // MAP_DATA shotgunShop / rapidoShop fields.
  machine('impact-shotgun-shop', mapDef?.shotgunShop);
  machine('rapid-fire-shop', mapDef?.rapidoShop);

  // Weapon/ammo pickup spawns: every pistol (Gun.glb) and ammo (ClipMag/Bullet) spot.
  for (const p of mapDef?.gunSpawns ?? []) add('gun-spawn', { at: p });
  for (const p of mapDef?.ammoSpawns ?? []) add('ammo-spawn', { at: p, model: mapDef?.ammoModel ?? 'assets/general/Bullet.glb' });

  if (mapDef?.lava) add('lava', mapDef.lava);
  if (mapDef?.pillars) {
    const p = mapDef.pillars;
    const region = p?.region;
    const n = Math.max(1, p?.count ?? 1);
    if (region?.min && region?.max) {
      const [x0, y0, z0] = region.min;
      const [x1, , z1] = region.max;
      const cols = Math.ceil(Math.sqrt(n));
      const rows = Math.ceil(n / cols);
      const dx = cols > 1 ? (x1 - x0) / (cols - 1) : 0;
      const dz = rows > 1 ? (z1 - z0) / (rows - 1) : 0;
      let idx = 0;
      for (let r = 0; r < rows && idx < n; r++) {
        for (let c = 0; c < cols && idx < n; c++) {
          const at = [x0 + c * dx, y0, z0 + r * dz];
          add('pillar', { at, pillarIndex: idx, pillarCount: n, region });
          idx++;
        }
      }
    } else {
      add('pillar', p);
    }
  }
  for (const n of mapDef?.noCollide ?? []) add('no-collide', { name: n });

  return out;
}

export function objectTypes(mapDef) {
  const kinds = new Set();
  for (const o of collectMapObjects(mapDef)) kinds.add(o.kind);
  return [...kinds].sort();
}

// Placeholder mesh primitive used by the 3D viewport to preview a game object.
export function objectMeshKind(obj) {
  switch (obj?.kind) {
    case 'map-model': return 'box';
    case 'spawn': return 'sphere';
    case 'barrier': return 'box';
    case 'enemy-area': return 'box';
    case 'enemy-area-open': return 'box';
    case 'enemy-stage': return 'box';
    case 'teleporter':
    case 'teleporter-a':
    case 'teleporter-b':
    case 'broken-teleporter':
    case 'color-machine':
    case 'powerup-machine':
    case 'perk-machine':
    case 'behgernog':
    case 'lyric-machine':
    case 'shop':
    case 'rapid-fire-shop':
    case 'impact-shotgun-shop':
      return 'machine';
    case 'gun-spawn': return 'gun-spawn';
    case 'ammo-spawn': return 'ammo-spawn';
    case 'lava': return 'plane';
    case 'pillar': return 'cylinder';
    case 'no-collide': return null;
    default: return null;
  }
}
