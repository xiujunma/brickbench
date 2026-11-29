/**
 * Serves dist-site/ on this computer, as Cloudflare Pages would: the headers in
 * its _headers file, /features/ from features/index.html, and 404.html for
 * addresses with no page. `bun run site:preview` builds the site and runs this.
 */
import { join, resolve, sep } from 'node:path';
import { parseHeaders } from '../scripts/siteHeaders';

const root = resolve(import.meta.dir, '..', process.env['SITE_DIR'] ?? 'dist-site');
const port = Number(process.env['PORT'] ?? 4321);
const rules = parseHeaders(await Bun.file(join(root, '_headers')).text());

/** The headers of every rule whose pattern matches: "/*" or "/assets/*" by prefix, anything else exactly. */
function headersFor(pathname: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [pattern, values] of rules) {
    const matches = pattern.endsWith('*') ? pathname.startsWith(pattern.slice(0, -1)) : pathname === pattern;
    if (matches) Object.assign(headers, values);
  }
  return headers;
}

Bun.serve({
  hostname: '127.0.0.1',
  port,
  async fetch(request) {
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    const target = resolve(root, `.${pathname}`);
    if (target !== root && !target.startsWith(root + sep)) return new Response('Not found', { status: 404 });
    const file = Bun.file(pathname.endsWith('/') ? join(target, 'index.html') : target);
    if (await file.exists()) return new Response(file, { headers: headersFor(pathname) });
    if (!pathname.endsWith('/') && (await Bun.file(join(target, 'index.html')).exists())) {
      return new Response(null, { status: 308, headers: { Location: `${pathname}/` } });
    }
    return new Response(Bun.file(join(root, '404.html')), { status: 404, headers: { ...headersFor(pathname), 'Content-Type': 'text/html; charset=utf-8' } });
  },
});

console.log(`brickbench.app is on http://127.0.0.1:${port}/`);
