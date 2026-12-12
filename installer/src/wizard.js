// The interactive flow (spec, "The wizard"). offerFor is the decision logic and is pure; the rest is prompts.
import * as p from '@clack/prompts';
import { compareVersions, readState, requiredDocumentSize } from './state.js';
import { plan, install, upgrade, status } from './commands.js';

export const DEFAULT_SERVER = 'http://localhost:8080/iac';

export const EVAL_OPTIONS = [
  { value: 'none', label: 'No' },
  { value: 'standalone', label: 'Yes — standalone compose' },
  { value: 'full', label: 'Yes — full stack (the eval URL is the site property `chthonios.eval.uri`)' },
];

// What the wizard may offer for a server state: action is 'install', 'upgrade' or 'none'; code is the exit code
// when nothing is run. Uninstall is never offered.
export function offerFor(state, cliVersion) {
  switch (state.kind) {
    case 'empty':
      return { action: 'install', message: `Nothing is installed here: install ${cliVersion}.` };
    case 'resumable':
      if (state.installed?.version && compareVersions(state.installed.version, cliVersion) > 0) {
        return {
          action: 'none', code: 6,
          message: `An interrupted install of ${state.installed.version} is on this server, newer than this installer (${cliVersion}). Resume it with ${state.installed.version} or newer.`,
        };
      }
      return { action: 'install', message: `An earlier install or upgrade was interrupted: resume it with ${cliVersion}.` };
    case 'installed': {
      const cmp = compareVersions(state.installed.version, cliVersion);
      if (cmp < 0) return { action: 'upgrade', message: `Version ${state.installed.version} is installed: upgrade to ${cliVersion}.` };
      if (cmp === 0) return { action: 'none', code: 0, message: `Version ${cliVersion} is already installed: nothing to do.` };
      return {
        action: 'none', code: 6,
        message: `The server has ${state.installed.version}, newer than this installer (${cliVersion}). Downgrading isn't supported: use a newer installer.`,
      };
    }
    case 'foreign':
      return {
        action: 'none', code: 4,
        message: "The context pack was loaded another way on this server (its canary is there, the installed manifest isn't). Run `chthonios-context adopt` to record what's there, then upgrade.",
      };
    default:
      return {
        action: 'none', code: 5,
        message: 'The pack is partly removed from this server (the installed manifest is there, the canary is not). Run `chthonios-context uninstall --force`, then install again.',
      };
  }
}

const planLines = (summary) => {
  const lines = Object.entries(summary.steps ?? {}).map(([step, n]) => `${step}: ${n}`);
  for (const [step, kinds] of Object.entries(summary.removals ?? {})) {
    lines.push(`remove ${step}: ${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ')}`);
  }
  return lines.join('\n');
};

// makeCtx(serverUrl) → ctx (client, bundle, plan, manifest, bundleDir, log). Resolves to an exit code.
export async function runWizard({ server = DEFAULT_SERVER, makeCtx, banner }) {
  const cancelled = () => { p.cancel('cancelled'); return 130; };
  p.intro(banner ?? '@chthonios/context');

  const url = await p.text({ message: 'Server URL', initialValue: server, defaultValue: server });
  if (p.isCancel(url)) return cancelled();
  const lines = [];
  const ctx = makeCtx(url);
  ctx.log = (l) => lines.push(l);

  const checking = p.spinner();
  checking.start('Checking the server');
  const probe = await ctx.client.probe();
  if (!probe.ok) {
    checking.stop(probe.reason, 1);
    p.outro('Nothing was changed.');
    return 1;
  }
  let state;
  try {
    state = await readState(ctx.client, ctx.bundle.canary);
  } catch (e) {
    checking.stop(e.message, 1);
    p.outro('Nothing was changed.');
    return 1;
  }
  checking.stop('The server is reachable');

  const offer = offerFor(state, ctx.bundle.version);
  p.log.info(offer.message);
  if (offer.action === 'none') {
    if (offer.code === 0) {
      await status(ctx);
      p.log.message(lines.join('\n'));
    }
    p.outro(offer.code === 0 ? 'Done.' : 'Nothing was changed.');
    return offer.code;
  }

  const evalProfile = await p.select({
    message: 'Is the eval service running beside this server?',
    options: EVAL_OPTIONS,
    initialValue: state.installed?.eval ?? 'none',
  });
  if (p.isCancel(evalProfile)) return cancelled();
  if (evalProfile === 'full') {
    p.log.info('On the full stack, the eval service URL is the site property `chthonios.eval.uri`.');
  }

  lines.length = 0;
  const { summary } = await plan(ctx, { command: offer.action, eval: evalProfile });
  p.note(planLines(summary), `Plan: ${offer.action} ${ctx.bundle.version}`);
  const go = await p.confirm({ message: 'Go ahead?' });
  if (p.isCancel(go)) return cancelled();
  if (!go) {
    p.outro('Nothing was changed.');
    return 0;
  }

  const sizing = await ctx.client.probe({ write: true, size: requiredDocumentSize(ctx) });
  if (!sizing.ok) {
    p.log.error(sizing.reason);
    p.outro('Nothing was changed.');
    return 1;
  }
  const spin = p.spinner();
  ctx.onProgress = ({ step, phase, done, total }) => spin.message(`${step}: ${phase} ${done}/${total}`);
  lines.length = 0;
  spin.start('Starting');
  const result = await (offer.action === 'upgrade' ? upgrade : install)(ctx, { eval: evalProfile });
  spin.stop(result.ok ? 'Installed and verified' : result.summary.message, result.ok ? 0 : 1);
  p.outro(result.ok ? 'Done.' : 'Failed: rerun to resume.');
  return result.code;
}
