/** A random id; crypto.getRandomValues also works where randomUUID does not (plain http). */
export function randomId(): string {
  return [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
