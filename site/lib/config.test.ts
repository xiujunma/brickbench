import { describe, expect, it } from 'bun:test';
import { appUrlFrom, DEFAULT_APP_URL, doc, readme, REPO_URL } from './config';

describe('appUrlFrom', () => {
  it('is app.brickbench.app unless the build says otherwise', () => {
    expect(appUrlFrom({})).toBe(DEFAULT_APP_URL);
    expect(appUrlFrom({ BRICKBENCH_APP_URL: '  ' })).toBe(DEFAULT_APP_URL);
  });

  it('takes another https address, without its trailing slash', () => {
    expect(appUrlFrom({ BRICKBENCH_APP_URL: 'https://brickbench.app/app/' })).toBe('https://brickbench.app/app');
    expect(appUrlFrom({ BRICKBENCH_APP_URL: 'http://127.0.0.1:5174' })).toBe('http://127.0.0.1:5174');
  });

  it('refuses a plain http address on the internet, and anything that is not an address', () => {
    expect(() => appUrlFrom({ BRICKBENCH_APP_URL: 'http://example.com' })).toThrow('https');
    expect(() => appUrlFrom({ BRICKBENCH_APP_URL: 'not an address' })).toThrow();
  });
});

describe('readme', () => {
  it('links to a heading of the README on GitHub', () => {
    expect(readme('getting-started')).toBe(`${REPO_URL}#getting-started`);
  });

  it('links to a page under docs/', () => {
    expect(doc('controls.md')).toBe(`${REPO_URL}/blob/main/docs/controls.md`);
  });
});
