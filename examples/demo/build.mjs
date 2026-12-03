import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('site', { recursive: true, force: true });
mkdirSync('site/dist', { recursive: true });
cpSync('index.html', 'site/index.html');
cpSync('node_modules/micro-batch-store/dist/index.mjs', 'site/dist/index.mjs');
console.log('built site/');
