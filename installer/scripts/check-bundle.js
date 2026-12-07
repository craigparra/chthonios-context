// prepublishOnly: refuses to publish without a bundle built at this package's version (npm run bundle -- --release).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel) => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8'));
if (!existsSync(new URL('../bundle/bundle.json', import.meta.url))) {
  console.error('prepublishOnly: bundle/bundle.json is missing: run npm run bundle -- --release');
  process.exit(1);
}
const bundle = read('../bundle/bundle.json').version;
const pkg = read('../package.json').version;
if (bundle !== pkg) {
  console.error(`prepublishOnly: the bundle is version ${bundle} but package.json is ${pkg}: rebuild with npm run bundle -- --release`);
  process.exit(1);
}
