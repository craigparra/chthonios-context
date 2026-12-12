// Argument parsing and dispatch for bin/chthonios-context.js. main() resolves to the exit code.
import { parseArgs as nodeParseArgs } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from './client.js';
import { requiredDocumentSize } from './state.js';
import * as commands from './commands.js';
import { composeFile } from './compose.js';
import { runWizard, DEFAULT_SERVER } from './wizard.js';

const COMMANDS = ['install', 'upgrade', 'uninstall', 'adopt', 'verify', 'status', 'plan', 'eval', 'compose'];
const EVAL_PROFILES = ['none', 'standalone', 'full'];
const PLAN_COMMANDS = ['install', 'upgrade', 'uninstall', 'adopt'];

export class UsageError extends Error {}

export const HELP = `chthonios-context: install the chthonios context pack on a chthonios server

Usage: chthonios-context [command] [flags]

Commands:
  (none)                 interactive wizard
  install                install the pack on an empty server (resumes an interrupted install)
  upgrade                upgrade an installed server to this version
  uninstall              show what would be deleted; with --force, delete it
  adopt                  record a server loaded another way, so upgrade, verify and uninstall can manage it
  verify                 check the server has every installed entry
  status                 show the CLI and server versions and what an upgrade would change
  plan <command>         show what install, upgrade, uninstall or adopt would do
  eval <none|standalone|full>
                         change the eval wiring of an installed server
  compose                print a docker compose file (chthonios, and with --eval the eval service)

Flags:
  --server <url>         the chthonios service (default ${DEFAULT_SERVER})
  --eval <profile>       none, standalone or full (install, upgrade and adopt); compose takes --eval alone to add the eval service
  --force                allow uninstall
  --yes                  non-interactive: needs a command
  --header 'Name: value' send a header with every request (repeatable)
  --json                 print only the command's summary, as JSON, on stdout
  --server-image <image> the chthonios image for compose (default: the tested one)
  --port <port>          published port for compose (default 8080)
  --version, --help

Exit codes: 0 ok; 1 failed; 2 refused without --force, or usage; 3 already installed or at this version;
4 server loaded another way; 5 broken or interrupted; 6 downgrade; 7 nothing installed; 130 cancelled.
`;

// Only `compose` takes a bare --eval (include the eval service); elsewhere --eval needs a profile, and a bare one
// is a usage error. For compose, a profile value works too: any but none includes eval.
const bareEval = (argv) => !argv.includes('compose') ? argv : argv.map((a, i) => (a === '--eval' && (argv[i + 1] === undefined || argv[i + 1].startsWith('-')) ? '--eval=standalone' : a));

export function parseArgs(argv) {
  let parsed;
  try {
    parsed = nodeParseArgs({
      args: bareEval(argv),
      allowPositionals: true,
      options: {
        server: { type: 'string', default: DEFAULT_SERVER },
        eval: { type: 'string' },
        force: { type: 'boolean', default: false },
        yes: { type: 'boolean', default: false },
        header: { type: 'string', multiple: true, default: [] },
        json: { type: 'boolean', default: false },
        'server-image': { type: 'string' },
        port: { type: 'string', default: '8080' },
        version: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (e) {
    throw new UsageError(e.message);
  }
  const { values, positionals } = parsed;
  const headers = {};
  for (const h of values.header) {
    const i = h.indexOf(':');
    if (i < 1) throw new UsageError(`--header wants 'Name: value', got "${h}"`);
    headers[h.slice(0, i).trim()] = h.slice(i + 1).trim();
  }
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new UsageError(`--port wants a port number, got "${values.port}"`);
  return {
    command: positionals[0] ?? null,
    arg: positionals[1],
    server: values.server,
    eval: values.eval,
    force: values.force,
    yes: values.yes,
    headers,
    json: values.json,
    serverImage: values['server-image'],
    port,
    version: values.version,
    help: values.help,
  };
}

const packageVersion = () =>
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

function loadBundle(dir) {
  const read = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  return { bundleDir: dir, bundle: read('bundle.json'), plan: read('plan.json'), manifest: read('manifest.json') };
}

function validate(o) {
  if (o.eval !== undefined && !EVAL_PROFILES.includes(o.eval)) throw new UsageError(`--eval wants one of ${EVAL_PROFILES.join(', ')}, got "${o.eval}"`);
  if (o.command === null) {
    if (o.yes) throw new UsageError(`--yes needs a command: ${COMMANDS.join(', ')}`);
    return;
  }
  if (!COMMANDS.includes(o.command)) throw new UsageError(`unknown command "${o.command}": ${COMMANDS.join(', ')}`);
  if (o.command === 'plan' && !PLAN_COMMANDS.includes(o.arg)) throw new UsageError(`plan wants one of ${PLAN_COMMANDS.join(', ')}`);
  if (o.command === 'eval' && !EVAL_PROFILES.includes(o.arg)) throw new UsageError(`eval wants one of ${EVAL_PROFILES.join(', ')}`);
}

export async function main(argv, { env = process.env, out = process.stdout, err = process.stderr } = {}) {
  let o;
  try {
    o = parseArgs(argv);
    if (o.help) { out.write(HELP); return 0; }
    if (o.version) { out.write(`${packageVersion()}\n`); return 0; }
    validate(o);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    err.write(`${e.message}\n\n${HELP}`);
    return 2;
  }

  const dir = env.CHTHONIOS_CONTEXT_BUNDLE
    ? resolve(env.CHTHONIOS_CONTEXT_BUNDLE)
    : fileURLToPath(new URL('../bundle/', import.meta.url));
  if (!existsSync(join(dir, 'bundle.json'))) {
    err.write('bundle not found: run npm run bundle\n');
    return 1;
  }
  const loaded = loadBundle(dir);
  const { bundle } = loaded;

  if (o.command === 'compose') {
    out.write(composeFile({
      serverImage: o.serverImage ?? bundle.serverImage,
      evalImage: bundle.evalImage ?? `chthonios/context-eval:${bundle.version}`,
      eval: o.eval !== undefined && o.eval !== 'none',
      port: o.port,
    }));
    return 0;
  }

  const banner = `@chthonios/context ${packageVersion()} (bundle ${bundle.hash.slice(0, 12)}) · server ${o.server} · tested with ${bundle.serverImage}`;
  const human = (line) => (o.json ? err : out).write(`${line}\n`);
  const makeCtx = (server) => ({ client: createClient({ base: server, headers: o.headers }), ...loaded, log: human });

  if (o.command === null) return runWizard({ server: o.server, makeCtx, banner });

  human(banner);
  const ctx = makeCtx(o.server);
  // Only commands that write run the upload probe; the others just check it's chthonios.
  const writes = ['install', 'upgrade', 'uninstall', 'adopt', 'eval'].includes(o.command);
  const probe = await ctx.client.probe(writes ? { write: true, size: requiredDocumentSize(ctx) } : {});
  if (!probe.ok) {
    human(probe.reason);
    if (o.json) out.write(`${JSON.stringify({ message: probe.reason })}\n`);
    return 1;
  }
  const opts = { eval: o.command === 'eval' ? o.arg : o.eval, force: o.force, command: o.arg };
  const result = await commands[o.command === 'eval' ? 'setEval' : o.command](ctx, opts);
  if (o.json) out.write(`${JSON.stringify(result.summary)}\n`);
  return result.code;
}
