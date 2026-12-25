/** Bindings declared in wrangler.jsonc. Variables and secrets are read by config/env.ts. */
interface Env {
  API: DurableObjectNamespace;
  ASSETS: Fetcher;
  IMAGES: ImagesBinding;
}
