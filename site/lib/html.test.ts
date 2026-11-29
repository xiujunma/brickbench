import { describe, expect, it } from 'bun:test';
import { escapeHtml, html, raw } from './html';

describe('html', () => {
  it('escapes text put into a template, so page text never becomes markup', () => {
    const name = '<script>alert("x")</script> & co\'s';
    expect(html`<p>${name}</p>`.value).toBe('<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; co&#39;s</p>');
    expect(escapeHtml('a < b > c')).toBe('a &lt; b &gt; c');
  });

  it('writes markup from other templates and from raw as it is', () => {
    const inner = html`<em>${'one & two'}</em>`;
    expect(html`<p>${inner} ${raw('<br>')}</p>`.value).toBe('<p><em>one &amp; two</em> <br></p>');
    expect(String(inner)).toBe('<em>one &amp; two</em>');
  });

  it('joins lists, and leaves out nothing, null and false', () => {
    const items = ['a', 'b'].map((item) => html`<li>${item}</li>`);
    expect(html`<ul>${items}</ul>${null}${undefined}${false}${0}`.value).toBe('<ul><li>a</li><li>b</li></ul>0');
    expect(html`${[[html`<i>x</i>`, 'y<']]}`.value).toBe('<i>x</i>y&lt;');
  });
});
