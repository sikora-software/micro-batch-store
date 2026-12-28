import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('node_modules/micro-batch-store/package.json', 'utf8'));
const placeholder = '<b id="version">local</b>';
const page = readFileSync('index.html', 'utf8');
if (!page.includes(placeholder)) throw new Error('version placeholder not found in index.html');

rmSync('site', { recursive: true, force: true });
mkdirSync('site/dist', { recursive: true });
writeFileSync('site/index.html', page.replace(placeholder, `<b id="version">${version}</b>`));
cpSync('node_modules/micro-batch-store/dist/index.mjs', 'site/dist/index.mjs');
console.log('built site/');
