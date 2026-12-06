import fs from 'fs';

const p = 'src/editor/viewport-3d.js';
let s = fs.readFileSync(p, 'utf8');

const toggleFns = `
  function setGridVisible(v) { if (!grid) return grid.visible; grid.visible = !!v; return grid.visible; }
  function getGridVisible() { return grid && grid.visible; }
  function setFloorVisible(v) { if (!ground) return ground.visible; ground.visible = !!v; return ground.visible; }
  function getFloorVisible() { return ground && ground.visible; }
`;

const oldReturn = '  return { scene, camera, renderer, resize, render, dispose, addObject, clearObjects, resetView, frameAll, zoomBy, setSpeed, getSpeed, setNearClip, getNearClip, setFarClip, getFarClip, moveCamera, placed, start, stop, grid, axes, receiver, loader };';
const newReturn = toggleFns + '  return { scene, camera, renderer, resize, render, dispose, addObject, clearObjects, resetView, frameAll, zoomBy, setSpeed, getSpeed, setNearClip, getNearClip, setFarClip, getFarClip, moveCamera, placed, start, stop, grid, axes, receiver, loader, setGridVisible, getGridVisible, setFloorVisible, getFloorVisible };';

if (!s.includes(oldReturn)) { console.error('RETURN TEXT NOT FOUND'); process.exit(1); }
s = s.replace(oldReturn, newReturn);
fs.writeFileSync(p, s);
console.log('patched viewport-3d.js with grid/floor toggles');
