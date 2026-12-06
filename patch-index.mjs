import fs from 'node:fs';
const p = 'C:\\Users\\conta\\Documents\\DayToDayProjects\\RiseOfLyricMapEditor\\index.html';
let d = fs.readFileSync(p, 'utf8');
if (!d.includes('rel="icon"')) {
  const title = '<title>Lyric Forge';
  if (!d.includes(title)) { console.log('TITLE NOT FOUND'); process.exit(1); }
  const link = '<link rel="icon" href="data:,">';
  d = d.replace(title, link + '\n  ' + title);
  fs.writeFileSync(p, d);
  console.log('favicon link added');
} else {
  console.log('already present');
}