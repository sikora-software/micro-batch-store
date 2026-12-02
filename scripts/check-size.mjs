import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT_BYTES = 1200;
const FILE = 'dist/index.mjs';

const useColor = !process.env.NO_COLOR && (process.stdout.isTTY || Boolean(process.env.FORCE_COLOR));
const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const green = (text) => paint(32, text);
const red = (text) => paint(31, text);

const size = gzipSync(readFileSync(FILE), { level: 9 }).length;
const isOk = size <= LIMIT_BYTES;
const summary = `${FILE}: ${size} B gzipped (limit ${LIMIT_BYTES} B)`;

console.log(isOk ? green(`✔ ${summary}`) : red(`✖ ${summary} - OVER LIMIT`));

if (!isOk) process.exit(1);
