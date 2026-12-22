// Packs src/ into one HTML file that opens by double-click and cannot use the network.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = (f) => readFileSync(new URL('src/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const js = ['core.js', 'docx.js', 'i18n.js', 'starters.js', 'app.js'].map(read).join('\n');
const css = read('styles.css');
const hash = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const csp = `default-src 'none'; script-src ${hash(js)}; style-src ${hash(css)}; img-src data:; base-uri 'none'; form-action 'none'`;
const html = read('index.template.html')
  .replace('{{CSP}}', () => csp).replace('{{CSS}}', () => css).replace('{{JS}}', () => js);
mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
for (const out of ['Quiz-Maker.html', 'dist/index.html']) writeFileSync(new URL(out, import.meta.url), html);
console.log('built Quiz-Maker.html');
