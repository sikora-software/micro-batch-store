import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGETS = [
  { file: 'dist/index.mjs', limitBytes: 1200 },
  { file: 'dist/helpers.mjs', limitBytes: 400 },
  { file: 'dist/test.mjs', limitBytes: 150 },
];

const useColor = !process.env.NO_COLOR && (process.stdout.isTTY || Boolean(process.env.FORCE_COLOR));
const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const green = (text) => paint(32, text);
const red = (text) => paint(31, text);

let failed = false;

for (const { file, limitBytes } of BUDGETS) {
  const size = gzipSync(readFileSync(file), { level: 9 }).length;
  const isOk = size <= limitBytes;
  const summary = `${file}: ${size} B gzipped (limit ${limitBytes} B)`;

  console.log(isOk ? green(`✔ ${summary}`) : red(`✖ ${summary} - OVER LIMIT`));
  if (!isOk) failed = true;
}

if (failed) process.exit(1);
