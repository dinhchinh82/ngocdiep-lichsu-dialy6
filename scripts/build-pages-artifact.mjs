/**
 * Builds a clean static artifact in `dist-pages/` ready for GitHub Pages deployment.
 * Strictly includes ONLY 6 runtime entries and blocks dev/private directories.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'dist-pages');

const RUNTIME_ENTRIES = ['index.html', '.nojekyll', 'README.md', 'src', 'data', 'assets'];
const FORBIDDEN = ['references', 'baseline', 'tests', 'docs', 'scripts', '.git'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const entry of RUNTIME_ENTRIES) {
  const src = path.join(ROOT, entry);
  const dst = path.join(OUT, entry);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required runtime entry: ${entry}`);
  }
  fs.cpSync(src, dst, { recursive: true });
}

for (const f of FORBIDDEN) {
  if (fs.existsSync(path.join(OUT, f))) {
    throw new Error(`Forbidden entry leaked into dist-pages/: ${f}`);
  }
}

console.log('Built clean static artifact at dist-pages/ with:', RUNTIME_ENTRIES.join(', '));
