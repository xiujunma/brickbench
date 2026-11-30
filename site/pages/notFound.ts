import { buildButton, button, type SiteContext } from '../lib/components';
import { html, type Html } from '../lib/html';
import type { Page } from '../lib/layout';

function body(context: SiteContext): Html {
  return html`
<section class="page-hero">
  <div class="wrap">
    <h1 class="display">No page here.</h1>
    <p class="lede">The address may be mistyped, or the page has moved. These lead on:</p>
    <div class="actions">${buildButton(context)}${button('/', 'BrickBench’s home page', 'secondary')}${button('/download/', 'Download', 'ghost')}</div>
  </div>
</section>`;
}

/** The host answers any address without a page with 404.html (Cloudflare Pages by itself, nginx with `error_page 404`). */
export const notFoundPage: Page = {
  path: '/404.html',
  file: '404.html',
  title: 'No page here: BrickBench',
  description: 'There is no page at this address on brickbench.app.',
  hidden: true,
  body,
};
