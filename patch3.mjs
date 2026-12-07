import fs from 'fs';

const p = 'index.html';
let s = fs.readFileSync(p, 'utf8');

// Replace the broken btn-view-3d handler with a simple camera-panel toggle.
const startMarker = "document.getElementById('btn-view-3d').addEventListener('click', async () => { if (!viewport3d) { initViewport3D(); } return;";
const endMarker = "      draw();\n      }";

const startIdx = s.indexOf(startMarker);
if (startIdx === -1) { console.error('START MARKER NOT FOUND'); process.exit(1); }
const endIdx = s.indexOf(endMarker, startIdx);
if (endIdx === -1) { console.error('END MARKER NOT FOUND'); process.exit(1); }
const end = endIdx + endMarker.length;

const replacement = `document.getElementById('btn-view-3d').addEventListener('click', () => {
      const panel = document.getElementById('camera-controls');
      panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
    });`;

s = s.slice(0, startIdx) + replacement + s.slice(end);
fs.writeFileSync(p, s);
console.log('patched btn-view-3d handler');