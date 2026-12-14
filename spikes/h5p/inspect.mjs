// Lists what is inside an .h5p file exported from your H5P host, so we can see
// exactly which libraries and content.json shape it uses.
// Run: npm run spike:h5p-inspect -- path\to\export.h5p
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';

const path = process.argv[2];
if (!path) {
  console.error('Usage: npm run spike:h5p-inspect -- path/to/export.h5p');
  process.exit(1);
}

const zip = await JSZip.loadAsync(readFileSync(path));
const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
console.log(`${names.length} files in ${path}\n`);

const h5p = JSON.parse(await zip.file('h5p.json').async('string'));
console.log('h5p.json:\n' + JSON.stringify(h5p, null, 2) + '\n');

const libs = new Map();
for (const n of names) {
  const top = n.split('/')[0];
  if (/^H5P[.A-Za-z0-9]+-\d+\.\d+$/.test(top) || /^[A-Za-z0-9.]+-\d+\.\d+$/.test(top)) libs.set(top, (libs.get(top) ?? 0) + 1);
}
console.log('Library folders (' + libs.size + '):');
for (const [lib, count] of [...libs].sort()) console.log(`  ${lib}  (${count} files)`);

const content = zip.file('content/content.json');
if (content) {
  const text = await content.async('string');
  console.log(`\ncontent/content.json (${text.length} chars):\n` + text.slice(0, 6000) + (text.length > 6000 ? '\n... (truncated; send the full file if needed)' : ''));
}
