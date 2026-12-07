import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

// vocabularies.yaml is the single list, in load order. Every directory that
// carries kinds must be on it, and everything on it must be a directory.
export function readVocabularies(repoRoot) {
  const root = String(repoRoot);
  const listed = parse(readFileSync(join(root, 'vocabularies.yaml'), 'utf8')).vocabularies;
  const withKinds = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(root, d.name, 'CustomResourceDefinitions.yaml')))
    .map((d) => d.name);
  const unlisted = withKinds.filter((n) => !listed.includes(n));
  if (unlisted.length) {
    throw new Error(`vocabularies.yaml does not list: ${unlisted.join(', ')}`);
  }
  const missing = listed.filter((n) => !existsSync(join(root, n)));
  if (missing.length) {
    throw new Error(`vocabularies.yaml lists directories that do not exist: ${missing.join(', ')}`);
  }
  return listed;
}
