#!/usr/bin/env node
// Copies the static assets that `output: 'standalone'` leaves out (.next/static, public/) into
// .next/standalone, so `npm start` and the Docker image serve the same files.
import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const standalone = path.join(root, '.next', 'standalone');
if (!existsSync(standalone)) {
  console.error('.next/standalone is missing: run `next build` first.');
  process.exit(1);
}
cpSync(path.join(root, '.next', 'static'), path.join(standalone, '.next', 'static'), {
  recursive: true,
});
if (existsSync(path.join(root, 'public'))) {
  cpSync(path.join(root, 'public'), path.join(standalone, 'public'), { recursive: true });
}
