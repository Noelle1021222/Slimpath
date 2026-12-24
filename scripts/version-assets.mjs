// Deploy step: add ?v=<version> to every local CSS/JS reference so a new deploy
// is never mixed with files a browser cached from the previous one. The service
// worker's __BUILD__ token gets the same version, so each deploy gets a fresh cache.
// Usage: node scripts/version-assets.mjs <dir> <version>
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [dir, version] = process.argv.slice(2);
if (!dir || !version) throw new Error('usage: version-assets.mjs <dir> <version>');
const v = encodeURIComponent(version);

const files = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]));
let changed = 0;
for (const file of files(dir)) {
  if (!/\.(js|html)$/.test(file) || file.includes('/vendor/')) continue;
  const src = readFileSync(file, 'utf8');
  const out = file.endsWith('.html')
    ? src.replace(/(src|href)="((?:js|css|vendor)\/[^"?]+\.(?:js|css))"/g, `$1="$2?v=${v}"`)
    : src
      .replace(/(\bfrom\s*|\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, `$1$2$3?v=${v}$2`)
      .replaceAll('__BUILD__', v); // service worker cache name
  if (out !== src) {
    writeFileSync(file, out);
    changed++;
  }
}
console.log(`versioned references in ${changed} files (v=${version})`);
