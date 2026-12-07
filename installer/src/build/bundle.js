import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readVocabularies } from './vocabularies.js';
import { buildPlan } from './plan.js';
import { buildManifest, renderRoutes } from './manifest.js';

const CANARY = {
  apiVersion: 'iac.chthonios.org/v1',
  kind: 'CustomResourceDefinition',
  name: 'rdfs-chthonios-org-v1-Class',
};

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}

// SHA-256 over the sorted relative paths and contents of the bundle, bundle.json excluded.
export function hashBundle(outDir) {
  const h = createHash('sha256');
  const files = walk(outDir).map((f) => relative(outDir, f).split('\\').join('/'))
    .filter((f) => f !== 'bundle.json').sort();
  for (const f of files) {
    h.update(f).update('\0').update(readFileSync(join(outDir, f))).update('\0');
  }
  return h.digest('hex');
}

function write(outDir, rel, text) {
  mkdirSync(dirname(join(outDir, rel)), { recursive: true });
  writeFileSync(join(outDir, rel), text);
}

export async function buildBundle({ repoRoot, outDir, version, commit, serverImage, release = false }) {
  const root = String(repoRoot);
  const vocabs = readVocabularies(root);

  if (release) {
    const lacking = vocabs.filter((v) => existsSync(join(root, v, 'statements.yaml'))
      && /^kind: Statement/m.test(readFileSync(join(root, v, 'statements.yaml'), 'utf8'))
      && !existsSync(join(root, v, 'view.yaml')));
    if (lacking.length) throw new Error(`release build needs view.yaml for: ${lacking.join(', ')}`);
  }

  const plan = buildPlan(root, vocabs);
  const manifest = buildManifest(root, plan);

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const copy = (f) => {
    mkdirSync(dirname(join(outDir, f)), { recursive: true });
    copyFileSync(join(root, f), join(outDir, f));
  };
  for (const step of plan.steps) {
    for (const f of step.files ?? []) copy(f);
    for (const d of step.documents ?? []) copy(d.file);
    for (const [profile, path] of Object.entries(step.profiles ?? {})) {
      write(outDir, path, renderRoutes(root, profile));
    }
  }
  write(outDir, 'plan.json', `${JSON.stringify({ version, ...plan }, null, 2)}\n`);
  write(outDir, 'manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);

  const hash = hashBundle(outDir);
  write(outDir, 'bundle.json', `${JSON.stringify({
    version, commit, hash, serverImage,
    evalImage: `chthonios/context-eval:${version}`,
    canary: CANARY,
  }, null, 2)}\n`);
  return { hash };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pkgDir = fileURLToPath(new URL('../..', import.meta.url));
  const repoRoot = join(pkgDir, '..');
  const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  const { hash } = await buildBundle({
    repoRoot, outDir: join(pkgDir, 'bundle'), version: pkg.version, commit,
    serverImage: pkg.chthonios.serverImage, release: process.argv.includes('--release'),
  });
  console.log(`bundle ${pkg.version} ${hash}`);
}
