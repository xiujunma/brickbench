/**
 * The site's files under /assets/, each named with a hash of its contents so
 * browsers can keep it for good (see static/_headers), and a change gets a new name.
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';

export class Assets {
  private readonly urls = new Map<string, string>();

  constructor(private readonly outDir: string) {}

  /** Writes a file and remembers its address under `key`, such as "media/editor-1600.webp". */
  async add(key: string, bytes: Uint8Array | string): Promise<string> {
    const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 10);
    const extension = extname(key);
    const name = `${basename(key, extension)}.${hash}${extension}`;
    await mkdir(join(this.outDir, 'assets'), { recursive: true });
    await writeFile(join(this.outDir, 'assets', name), data);
    const url = `/assets/${name}`;
    this.urls.set(key, url);
    return url;
  }

  /** The address of a file added before; a key that was never added is a mistake in a page. */
  url(key: string): string {
    const url = this.urls.get(key);
    if (!url) throw new Error(`The site has no asset "${key}"`);
    return url;
  }
}

/** Points a stylesheet's `url("asset:fonts/x.woff2")` references at the files' hashed addresses. */
export function linkStylesheet(css: string, assets: Pick<Assets, 'url'>): string {
  return css.replace(/url\("asset:([^"]+)"\)/g, (_match, key: string) => `url("${assets.url(key)}")`);
}
