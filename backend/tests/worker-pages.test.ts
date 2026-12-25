import { describe, expect, it, vi } from 'vitest';
import { httpsRedirect, servePage, toApiRequest } from '../src/worker/pages.js';

const INDEX_HTML = '<!doctype html><div id="root"></div>';
/** Behaves like the Workers static-assets binding with not_found_handling "none". */
const assets = vi.fn(async (request: Request) => {
  const { pathname } = new URL(request.url);
  if (pathname === '/')
    return new Response(INDEX_HTML, { headers: { 'Content-Type': 'text/html' } });
  if (pathname === '/assets/index-abc123.js' || pathname === '/favicon.svg')
    return new Response('x');
  return new Response(null, { status: 404 });
});
const get = (path: string) => servePage(new Request(`https://qranmove.com${path}`), assets);

describe('pages served by the Worker', () => {
  it.each(['/', '/login', '/admin/users/123', '/qr/AbCdEfGhIjKlMnOpQrStUv'])(
    'answers client route %s with index.html and a strict page policy',
    async (path) => {
      const res = await get(path);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('<div id="root">');
      expect(res.headers.get('cache-control')).toBe('no-cache');
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
      expect(res.headers.get('strict-transport-security')).toContain('max-age=');
      const csp = res.headers.get('content-security-policy');
      expect(csp).toContain("script-src 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
    },
  );

  it('caches fingerprinted assets forever and other files briefly', async () => {
    expect((await get('/assets/index-abc123.js')).headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect((await get('/favicon.svg')).headers.get('cache-control')).toBe('public, max-age=3600');
  });

  it('never answers a missing file with index.html, nor caches the miss', async () => {
    const missing = await get('/assets/index-old999.js');
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe('no-store');
    expect((await get('/favicon-missing.png')).status).toBe(404);
  });

  it('refuses to write to pages', async () => {
    const res = await servePage(new Request('https://qranmove.com/', { method: 'POST' }), assets);
    expect(res.status).toBe(405);
  });

  it('redirects HTTP to HTTPS, keeping the path, but not on localhost', () => {
    const redirect = httpsRedirect(new Request('http://qranmove.com/login?from=qr'));
    expect(redirect?.status).toBe(308);
    expect(redirect?.headers.get('location')).toBe('https://qranmove.com/login?from=qr');
    expect(httpsRedirect(new Request('https://qranmove.com/'))).toBeNull();
    expect(httpsRedirect(new Request('http://localhost:4000/'))).toBeNull();
  });

  it('replaces a spoofed client address with the one Cloudflare saw', () => {
    const forwarded = toApiRequest(
      new Request('https://qranmove.com/api/health', {
        headers: { 'X-Forwarded-For': '1.2.3.4', 'CF-Connecting-IP': '203.0.113.7' },
      }),
    );
    expect(forwarded.headers.get('x-forwarded-for')).toBe('203.0.113.7');
  });
});
