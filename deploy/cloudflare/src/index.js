import { Container } from '@cloudflare/containers';
import { forwarded, limitFor, route, settings, tooLong } from './route.js';

const WAKE_MS = 90_000;
const HTTP = 8080;
const MANAGEMENT = 9091;

const answer = (status, text, headers) => new Response(text + '\n', { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** The Chthonios server. It sleeps when nobody uses it, and then forgets everything written to it. */
export class Chthonios extends Container {
  defaultPort = HTTP;
  sleepAfter = '10m';
  enableInternet = false;
  #ready = null;

  /** Passes a request on, once the server is ready for it. */
  async fetch(request) {
    if (!this.ctx.container.running) this.#ready = null;
    // Every request that arrives while the server wakes waits for the same start.
    this.#ready ??= this.#wake();
    const ready = this.#ready;
    try {
      await ready;
    } catch (error) {
      if (this.#ready === ready) this.#ready = null;
      console.error('The server did not start: ' + error.message);
      return answer(503, 'The server did not start in time. Try again shortly.', { 'Retry-After': '10' });
    }
    return super.fetch(request);
  }

  async #wake() {
    this.envVars = settings(this.env);
    const abort = AbortSignal.timeout(WAKE_MS);
    await this.startAndWaitForPorts({
      ports: [HTTP, MANAGEMENT],
      cancellationOptions: { instanceGetTimeoutMS: WAKE_MS, portReadyTimeoutMS: WAKE_MS, waitInterval: 500, abort },
    });
    // The port answers before the server is ready to. Its management port, which nobody else can reach, says when it is.
    while (true) {
      abort.throwIfAborted();
      const health = await this.containerFetch('http://container/actuator/health/readiness', MANAGEMENT);
      await health.body?.cancel();
      if (health.ok) return;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  onStop() {
    this.#ready = null;
  }

  onError(error) {
    this.#ready = null;
    throw error;
  }
}

export default {
  async fetch(request, env) {
    const target = route(request);
    if (target === 'robots') return new Response('User-agent: *\nDisallow: /\n');
    if (target === 'assets') return env.ASSETS.fetch(request);
    const { success } = await env[limitFor(request)].limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
    if (!success) return answer(429, 'Too many requests. Try again in a minute.', { 'Retry-After': '60' });
    if (tooLong(request)) return answer(413, 'The body is too long.');
    return env.CHTHONIOS.getByName('canary').fetch(forwarded(request));
  },
};
