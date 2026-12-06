// Internal map model + creation for the map editor. The internal shape is
// editor-facing; the /src/format/ adapters translate to/from the game format.
// Maps carry both the editor tile/object layers and an optional game map
// definition (model, scale, spawn, machines, ...) so every map exports to the
// same canonical .json preset (see /src/format/preset.js).

export function createMap({
  id,
  name,
  width,
  height,
  layers,
  model,
  scale,
  spawn,
  barriers,
  enemyAreas,
  ...gameFields
} = {}) {
  const resolvedLayers =
    layers ??
    [
      { id: `${id}:layer:tile`, name: 'Tiles', type: 'tile' },
      { id: `${id}:layer:object`, name: 'Objects', type: 'object' },
    ];
  const map = { id, name, width, height, layers: resolvedLayers };
  const gameDef = {};
  if (model !== undefined) gameDef.model = model;
  if (scale !== undefined) gameDef.scale = scale;
  if (spawn !== undefined) gameDef.spawn = spawn;
  if (barriers !== undefined) gameDef.barriers = barriers;
  if (enemyAreas !== undefined) gameDef.enemyAreas = enemyAreas;
  for (const [key, value] of Object.entries(gameFields)) {
    if (value !== undefined) gameDef[key] = value;
  }
  if (Object.keys(gameDef).length > 0) map.gameDef = gameDef;
  return map;
}

// Undoable command: append a new map (with size and layers) to the project.
// Uses the core undo/redo command pattern from /src/core/undo-redo.js.
export function createMapCommand({ id, name, width, height }, store) {
  const previousMaps = store.get()?.project?.maps;
  const map = createMap({ id, name, width, height });
  return {
    redo: () =>
      store.set({
        project: { ...store.get()?.project, maps: [...(previousMaps ?? []), map] },
      }),
    undo: () =>
      store.set({
        project: { ...store.get()?.project, maps: previousMaps ?? [] },
      }),
  };
}
