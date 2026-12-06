import https from 'node:https';
import fs from 'node:fs';

const url = 'https://riseoflyric.com/assets/general/Gun.glb';
const out = 'C:\\Users\\conta\\Documents\\DayToDayProjects\\RiseOfLyricMapEditor\\src\\editor\\assets\\general\\Gun.glb';

fs.mkdirSync(out.substring(0, out.lastIndexOf('\\')), { recursive: true });
https.get(url, (res) => {
  if (res.statusCode !== 200) { console.error(`status ${res.statusCode}`); process.exit(1); }
  const file = fs.createWriteStream(out);
  res.pipe(file);
  file.on('finish', () => { console.log('Downloaded Gun.glb (' + fs.statSync(out).size + ' bytes)'); });
}).on('error', (e) => { console.error(e.message); process.exit(1); });