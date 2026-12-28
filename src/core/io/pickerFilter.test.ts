import { describe, expect, it } from 'bun:test';
import { OPEN_ACCEPT } from './openable';
import { ANY_FILE, pickerFilter } from './pickerFilter';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const CHROME_ON_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1';
/** An iPad's Safari says it is a Mac's. */
const MAC_OR_IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

describe('pickerFilter', () => {
  it.each([
    ['an iPhone', { userAgent: IPHONE, maxTouchPoints: 5 }],
    ['Chrome on an iPhone', { userAgent: CHROME_ON_IPHONE, maxTouchPoints: 5 }],
    ['an iPad', { userAgent: MAC_OR_IPAD, maxTouchPoints: 5 }],
  ])('lets any file be chosen on %s, which would grey out .io and .ldr files', (_, device) => {
    expect(pickerFilter(OPEN_ACCEPT, device)).toBe(ANY_FILE);
  });

  it.each([
    ['a Mac', { userAgent: MAC_OR_IPAD, maxTouchPoints: 0 }],
    ['an Android phone', { userAgent: ANDROID, maxTouchPoints: 5 }],
    ['a Windows computer with a touch screen', { userAgent: WINDOWS, maxTouchPoints: 10 }],
  ])('keeps the filter on %s', (_, device) => {
    expect(pickerFilter(OPEN_ACCEPT, device)).toBe(OPEN_ACCEPT);
  });
});
