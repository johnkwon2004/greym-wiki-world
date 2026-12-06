import { handleApi } from './api';

export interface Env {
  ASSETS: Fetcher;
  HYPERDRIVE?: Hyperdrive;
  IP_SALT?: string;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) return handleApi(req, env, url, ctx);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
