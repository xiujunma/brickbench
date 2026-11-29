/**
 * Numbers the site quotes. facts.test.ts checks them against the app's own
 * catalogue and palette, and against the built parts library where there is one.
 */
export const FACTS = {
  /** Parts generated in code (src/core/parts/catalog.ts). */
  basicParts: 87,
  /** Colours in the palette (src/core/colors.ts). */
  colours: 68,
  /** Parts in the LDraw library build, rounded down to what stays true as the library grows. */
  libraryParts: 17_000,
  /** Basic parts and the library together, rounded down the same way. */
  allParts: 17_000,
  /** Printed and stickered parts in the library, rounded down the same way. */
  printedParts: 9_000,
} as const;

/** 17000 → "17,000". */
export function thousands(value: number): string {
  return value.toLocaleString('en-GB');
}
