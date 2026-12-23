/**
 * Models carried in a link: the saved model, compressed and written into the
 * address's fragment (#model=1.…). Browsers never send the fragment to the
 * site, so a shared model goes from one person to the other and nowhere else.
 */
import type { Result } from './modelFile';

/** What starts a share link's fragment; the 1 is the format, for links that come later. */
export const SHARE_FRAGMENT = '#model=1.';
/** Longest link offered: past this, chat apps and mail cut links short. A file shares better. */
export const MAX_LINK_LENGTH = 16_000;
/** Most a shared model may unpack to, so a crafted link cannot exhaust the tab. */
export const MAX_SHARED_BYTES = 4 * 1024 * 1024;

const FORMAT = 'deflate-raw';
const BASE64URL = /^[A-Za-z0-9_-]*$/;
/** Bytes per call to String.fromCharCode, well within the arguments a call may take. */
const CHUNK = 0x8000;

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let at = 0; at < bytes.length; at += CHUNK) binary += String.fromCharCode(...bytes.subarray(at, at + CHUNK));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The bytes base64url text holds, or null when it is not base64url. */
export function fromBase64Url(text: string): Uint8Array | null {
  if (!BASE64URL.test(text) || text.length % 4 === 1) return null;
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** Text deflated (raw DEFLATE, as share links and models kept online carry it). */
export async function deflate(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream(FORMAT));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Unpacks deflated text, stopping once it passes `limit` bytes; null when it does. */
export async function inflate(bytes: Uint8Array, limit: number): Promise<string | null> {
  const reader = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream(FORMAT)).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    size += read.value.length;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(read.value);
  }
  return new TextDecoder().decode(await new Blob(chunks as Uint8Array<ArrayBuffer>[]).arrayBuffer());
}

/** What a link's packed text holds, or why it cannot be read. */
export type Unpacked = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly reason: 'broken' | 'too big' | 'old browser' };

/** Text as links carry it. */
export async function packText(text: string): Promise<string> {
  return toBase64Url(await deflate(text));
}

/** The text packed in a link, unless it is broken (most often cut short on the way) or unpacks to more than `limit` bytes. */
export async function unpackText(packed: string, limit: number): Promise<Unpacked> {
  if (!canInflate()) return { ok: false, reason: 'old browser' };
  const bytes = fromBase64Url(packed);
  if (bytes === null || bytes.length === 0) return { ok: false, reason: 'broken' };
  try {
    const text = await inflate(bytes, limit);
    return text === null ? { ok: false, reason: 'too big' } : { ok: true, value: text };
  } catch {
    // the compressed data ends early or is not deflate data
    return { ok: false, reason: 'broken' };
  }
}

/** Whether this browser can unpack links at all: those from before 2023 cannot, and it is not the link that is broken. */
function canInflate(): boolean {
  try {
    return new DecompressionStream(FORMAT) !== undefined;
  } catch {
    return false;
  }
}

/** The fragment that carries a saved model (its file text). */
export async function shareFragment(modelText: string): Promise<string> {
  return `${SHARE_FRAGMENT}${await packText(modelText)}`;
}

const PROBLEMS: Readonly<Record<Exclude<Unpacked, { readonly ok: true }>['reason'], string>> = {
  broken: 'This share link is broken, most likely cut short on the way. Ask for the model’s file instead.',
  'too big': 'The model in this share link is too big to open.',
  'old browser': 'This browser is too old to open share links. Update it, or open the link in another one.',
};

/**
 * The model text a fragment carries; null when the fragment is not a share
 * link at all, and an error when it is one that cannot be read.
 */
export async function readShareFragment(fragment: string, limit = MAX_SHARED_BYTES): Promise<Result<string> | null> {
  if (!fragment.startsWith(SHARE_FRAGMENT)) return null;
  const unpacked = await unpackText(fragment.slice(SHARE_FRAGMENT.length), limit);
  return unpacked.ok ? unpacked : { ok: false, error: PROBLEMS[unpacked.reason] };
}
