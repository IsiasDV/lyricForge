// Canonical map export format (the "preset") — matches the game's MAP_DATA shape.
// Every map exported from the editor must conform to this structure.
export const MAP_PRESET_SCHEMA = {
  // Required identity
  id: 'string',
  name: 'string',
  description: 'string?',
  ready: 'boolean',
  // 3D model
  model: 'string?',      // e.g. 'assets/map_night/map/map.glb'
  scale: 'number?',      // model scale factor
  noCollide: 'string[]?', // mesh names to exclude from collision
  // Spawn & navigation
  spawn: '[number, number, number]?',
  navHops: 'boolean?',
  // Barriers (purchasable walls)
  barriers: 'Array<{min:[n,n,n], max:[n,n,n], cost:n}>?',
  barrier: '{min:[n,n,n], max:[n,n,n], cost:n}?', // single barrier (some maps)
  // Enemy spawn areas
  enemyAreas: 'Array<{min:[n,n,n], max:[n,n,n]}>?',
  enemyAreasOpen: 'Array<{min:[n,n,n], max:[n,n,n]}>?', // post-barrier
  enemyStages: 'Array<Array<{min:[n,n,n], max:[n,n,n]}>>?', // per barrier stage
  // Machines & interactables
  teleporter: '{at:[n,n,n], to:[n,n,n]}?',
  teleporters: '{a:[n,n,n], b:[n,n,n], cost:n}?',
  colorMachine: '{at:[n,n,n]}?',
  powerupMachine: '{at:[n,n,n], cost:n?}?',
  perkMachine: '{at:[n,n,n]}?',
  behgernog: '{at:[n,n,n]}?',
  lyricMachine: '{at:[n,n,n], cost:n?}?',
  axeShop: '{at:[n,n,n], cost:n}?',
  // Props & hazards
  brokenTeleporter: '{at:[n,n,n], label:string}?',
  pillars: '{region:{min:[n,n,n], max:[n,n,n]}, count:n}?',
  lava: '{mesh:string}?',
  // Asset manifest for loading screen / preloads
  assets: '{images:string[], models:string[], sounds:string[], music:string[], json:string[]}?',
  // Editor-specific: 2D tile layers
  width: 'number?',
  height: 'number?',
  layers: 'Array<{id:string, name:string, type:"tile"|"object", tiles?:Record<string,string>}>?',
};

// Default values for a new map preset
export const DEFAULT_MAP_PRESET = {
  id: '',
  name: 'New Map',
  description: '',
  ready: false,
  model: null,
  scale: 1,
  noCollide: [],
  spawn: [0, 0.5, 0],
  navHops: false,
  barriers: [],
  barrier: null,
  enemyAreas: [],
  enemyAreasOpen: [],
  enemyStages: [],
  teleporter: null,
  teleporters: null,
  colorMachine: null,
  powerupMachine: null,
  perkMachine: null,
  behgernog: null,
  lyricMachine: null,
  axeShop: null,
  brokenTeleporter: null,
  pillars: null,
  lava: null,
  assets: { images: [], models: [], sounds: [], music: [], json: [] },
  width: 64,
  height: 64,
  layers: [
    { id: '', name: 'Tiles', type: 'tile', tiles: {} },
    { id: '', name: 'Objects', type: 'object' },
  ],
};

// Create a complete preset object from partial input (fills defaults)
export function createMapPreset(partial = {}) {
  const preset = { ...DEFAULT_MAP_PRESET };
  for (const [key, value] of Object.entries(partial)) {
    if (value !== undefined) {
      preset[key] = value;
    }
  }
  // Ensure layer IDs include map ID
  if (preset.id && preset.layers) {
    preset.layers = preset.layers.map((l, i) => ({
      ...l,
      id: l.id || `${preset.id}:layer:${l.type}`,
    }));
  }
  return preset;
}

// Export an editor map (internal shape) to the canonical preset JSON.
// Merges editor tile layers + game map definition fields.
export function exportMapToPreset(editorMap, gameMapDef = {}) {
  const id = editorMap.id ?? gameMapDef.id ?? 'map';
  const preset = createMapPreset({
    id,
    name: editorMap.name ?? gameMapDef.name ?? 'Unnamed Map',
    description: gameMapDef.description ?? '',
    ready: gameMapDef.ready ?? false,
    model: gameMapDef.model ?? null,
    scale: gameMapDef.scale ?? 1,
    noCollide: gameMapDef.noCollide ?? [],
    spawn: gameMapDef.spawn ?? [0, 0.5, 0],
    navHops: gameMapDef.navHops ?? false,
    barriers: gameMapDef.barriers ?? [],
    barrier: gameMapDef.barrier ?? null,
    enemyAreas: gameMapDef.enemyAreas ?? [],
    enemyAreasOpen: gameMapDef.enemyAreasOpen ?? [],
    enemyStages: gameMapDef.enemyStages ?? [],
    teleporter: gameMapDef.teleporter ?? null,
    teleporters: gameMapDef.teleporters ?? null,
    colorMachine: gameMapDef.colorMachine ?? null,
    powerupMachine: gameMapDef.powerupMachine ?? null,
    perkMachine: gameMapDef.perkMachine ?? null,
    behgernog: gameMapDef.behgernog ?? null,
    lyricMachine: gameMapDef.lyricMachine ?? null,
    axeShop: gameMapDef.axeShop ?? null,
    brokenTeleporter: gameMapDef.brokenTeleporter ?? null,
    pillars: gameMapDef.pillars ?? null,
    lava: gameMapDef.lava ?? null,
    assets: gameMapDef.assets ?? { images: [], models: [], sounds: [], music: [], json: [] },
    width: editorMap.width,
    height: editorMap.height,
    layers: editorMap.layers?.map((l) => ({
      id: l.id,
      name: l.name,
      type: l.type,
      tiles: l.tiles ?? {},
    })) ?? [],
  });
  return preset;
}

// Validate a preset object against the schema (basic check)
export function validatePreset(preset) {
  const errors = [];
  if (!preset.id || typeof preset.id !== 'string') errors.push('id: required string');
  if (!preset.name || typeof preset.name !== 'string') errors.push('name: required string');
  if (typeof preset.ready !== 'boolean') errors.push('ready: required boolean');
  if (preset.width !== undefined && typeof preset.width !== 'number') errors.push('width: number');
  if (preset.height !== undefined && typeof preset.height !== 'number') errors.push('height: number');
  if (preset.layers && !Array.isArray(preset.layers)) errors.push('layers: must be array');
  if (preset.barriers && !Array.isArray(preset.barriers)) errors.push('barriers: must be array');
  if (preset.enemyAreas && !Array.isArray(preset.enemyAreas)) errors.push('enemyAreas: must be array');
  if (preset.spawn && (!Array.isArray(preset.spawn) || preset.spawn.length !== 3)) errors.push('spawn: [x,y,z]');
  return { valid: errors.length === 0, errors };
}