import { Container } from '@cloudflare/containers';
import { digest, forwarded, limitFor, route, settings, tooLong, unavailable, visitor } from './route.js';

const WAKE_MS = 90_000;
// How long a server that is already running has to say that it is ready, and to take and answer a request.
const CHECK_MS = 30_000;
const ANSWER_MS = 60_000;
const HTTP = 8080;
const MANAGEMENT = 9091;

const answer = (status, text, headers) => new Response(text + '\n', { status, headers: { 'Cache-Control': 'no-store', ...headers } });

const notNow = () => answer(503, 'The server is not available. Try again shortly.', { 'Retry-After': '10' });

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
      return notNow();
    }
    // The limit on time also ends a body that is sent slowly.
    const response = await super.fetch(new Request(request, { signal: AbortSignal.timeout(ANSWER_MS) }));
    if (!await unavailable(response)) return response;
    // It is stopping, or it hangs. The next request checks which.
    if (this.#ready === ready) this.#ready = null;
    return notNow();
  }

  async #wake() {
    this.envVars = settings(this.env);
    const current = await digest(this.envVars);
    const { container, storage } = this.ctx;
    // A deploy that only replaces the secrets leaves the old server running with the old ones.
    if (container.running && await storage.get('settings') !== current) await this.destroy();
    const running = container.running;
    await storage.put('settings', current);
    try {
      await this.#untilReady(AbortSignal.timeout(running ? CHECK_MS : WAKE_MS));
    } catch (error) {
      if (running) await this.destroy();
      throw error;
    }
  }

  async #untilReady(abort) {
    await this.startAndWaitForPorts({
      ports: [HTTP, MANAGEMENT],
      cancellationOptions: { instanceGetTimeoutMS: WAKE_MS, portReadyTimeoutMS: WAKE_MS, waitInterval: 500, abort },
    });
    // The port answers before the server is ready to. Its management port, which nobody else can reach, says when it is.
    while (true) {
      abort.throwIfAborted();
      const health = await this.containerFetch(
        new Request('http://container/actuator/health/readiness', { signal: abort }), MANAGEMENT);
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
    const { success } = await env[limitFor(request)].limit({ key: visitor(request) });
    if (!success) return answer(429, 'Too many requests. Try again in a minute.', { 'Retry-After': '60' });
    if (tooLong(request)) return answer(413, 'The body is too long.');
    try {
      return await env.CHTHONIOS.getByName('canary').fetch(forwarded(request));
    } catch (error) {
      console.error('The request failed: ' + error.message);
      return notNow();
    }
  },
};
