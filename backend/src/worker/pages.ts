/**
 * Same policy as the <meta> tag in the built index.html, plus frame-ancestors (which only
 * works as a header) to stop the app being embedded by other sites (clickjacking).
 */
const PAGE_HEADERS: Record<string, string> = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  // Always revalidate the entry page so a new release is picked up immediately.
  'Cache-Control': 'no-cache',
};

/** For every page and asset. The whole app is personal: keep it out of search engines. */
const COMMON_HEADERS: Record<string, string> = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  // QR URLs contain a secret token; never leak it to other sites via the Referer header.
  'Referrer-Policy': 'no-referrer',
};

/** Paths that look like files (have an extension) are never answered with index.html. */
const LOOKS_LIKE_FILE = /\/[^/]+\.[a-z0-9]+$/i;

type Fetcher = (request: Request) => Promise<Response>;

function withHeaders(response: Response, headers: Record<string, string>): Response {
  const copy = new Response(response.body, response);
  for (const [name, value] of Object.entries(headers)) copy.headers.set(name, value);
  return copy;
}

/** Serves the built single-page app: real files as they are, client routes as index.html. */
export async function servePage(request: Request, assets: Fetcher): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return withHeaders(new Response('Method not allowed', { status: 405 }), COMMON_HEADERS);
  }
  if (LOOKS_LIKE_FILE.test(url.pathname) && url.pathname !== '/index.html') {
    const file = await assets(request);
    // Vite fingerprints everything under /assets, so it can be cached forever.
    const cacheable = file.ok || file.status === 304;
    const cache = !cacheable
      ? 'no-store'
      : url.pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600';
    return withHeaders(file, { ...COMMON_HEADERS, 'Cache-Control': cache });
  }
  // "/" is index.html. The QR token in the original path is not needed to load the app.
  const index = await assets(new Request(new URL('/', url), request));
  return withHeaders(index, { ...COMMON_HEADERS, ...PAGE_HEADERS });
}

/** Redirects plain HTTP to HTTPS, except on a developer's own machine. */
export function httpsRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  if (url.protocol !== 'http:' || ['localhost', '127.0.0.1'].includes(url.hostname)) return null;
  url.protocol = 'https:';
  return new Response(null, {
    status: 308,
    headers: { Location: url.toString(), 'Cache-Control': 'no-store' },
  });
}

/** The API trusts X-Forwarded-For for rate limits, so a client must never supply it itself. */
export function toApiRequest(request: Request): Request {
  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') ?? '127.0.0.1');
  headers.delete('X-Forwarded-Proto');
  headers.delete('X-Forwarded-Host');
  return new Request(request, { headers });
}
