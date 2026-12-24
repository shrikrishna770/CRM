// Resolves the "@/..." import alias (-> src/...) so Node's built-in test runner can load app modules.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const SRC = path.resolve(process.cwd(), 'src');

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) {
    const base = path.join(SRC, specifier.slice(2));
    for (const candidate of [base + '.ts', base + '.tsx', path.join(base, 'index.ts'), base]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return next(pathToFileURL(candidate).href, context);
      }
    }
  }
  return next(specifier, context);
}
