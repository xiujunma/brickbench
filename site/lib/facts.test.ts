import { describe, expect, it } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COLORS } from '../../src/core/colors';
import { PARTS } from '../../src/core/parts/catalog';
import { FACTS, thousands } from './facts';

const LIBRARY_INDEX = join(import.meta.dir, '..', '..', 'public', 'ldraw', 'index.json');

describe('the numbers the site quotes', () => {
  it('match the app’s own catalogue and palette', () => {
    expect(PARTS.length).toBe(FACTS.basicParts);
    expect(COLORS.length).toBe(FACTS.colours);
  });

  // the library is built by `bun run ldraw`, which not every checkout has run
  it.skipIf(!existsSync(LIBRARY_INDEX))('stay true of the built parts library', () => {
    const index = JSON.parse(readFileSync(LIBRARY_INDEX, 'utf8')) as { parts: { printed?: boolean }[] };
    expect(index.parts.length).toBeGreaterThanOrEqual(FACTS.libraryParts);
    expect(index.parts.length + PARTS.length).toBeGreaterThanOrEqual(FACTS.allParts);
    expect(index.parts.filter((part) => part.printed).length).toBeGreaterThanOrEqual(FACTS.printedParts);
  });

  it('are written with thousands separators', () => {
    expect(thousands(17000)).toBe('17,000');
    expect(thousands(87)).toBe('87');
  });
});
