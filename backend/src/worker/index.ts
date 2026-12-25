import { DurableObject } from 'cloudflare:workers';
import type * as ApiModule from './api.js';
import { httpsRedirect, servePage, toApiRequest } from './pages.js';

/**
 * The whole API and its SQLite database, in one Durable Object. A single instance means every
 * request sees the latest data, transactions never overlap, and in-memory rate limits count
 * all traffic.
 */
export class QrCareApi extends DurableObject<Env> {
  private api!: typeof ApiModule;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Loaded here, not at the top of the file: the front Worker below stays tiny, and a
    // missing secret fails requests with a clear log line instead of blocking the upload.
    void ctx.blockConcurrencyWhile(async () => {
      const api = await import('./api.js');
      await api.startApi(ctx.storage, env.IMAGES);
      this.api = api;
    });
  }

  override fetch(request: Request): Promise<Response> {
    return this.api.handleApiRequest(request);
  }

  runMaintenance(): Promise<void> {
    return this.api.runMaintenance();
  }
}

/** All customers are in Vietnam, so ask for the database to be created nearby. */
const api = (env: Env) =>
  (env.API as DurableObjectNamespace<QrCareApi>).getByName('main', { locationHint: 'apac' });

export default {
  async fetch(request, env) {
    const redirect = httpsRedirect(request);
    if (redirect) return redirect;
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return api(env).fetch(toApiRequest(request));
    }
    return servePage(request, (assetRequest) => env.ASSETS.fetch(assetRequest));
  },
  async scheduled(_controller, env) {
    await api(env).runMaintenance();
  },
} satisfies ExportedHandler<Env>;
