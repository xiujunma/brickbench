import { type SiteContext } from '../lib/components';
import { ANALYTICS_ID, APP_HAS_ACCOUNTS, ISSUES_URL } from '../lib/config';
import { html, type Html } from '../lib/html';
import type { Page } from '../lib/layout';
import { longDate } from '../lib/release';
import { AGENT_DESTINATIONS } from './shared';

/**
 * When the page's words last changed, and their SHA-256 fingerprint then:
 * site/lib/build.test.ts fails when the words change, until both move together.
 */
export const PRIVACY_CHANGED = {
  date: '2026-12-23',
  fingerprint: '5f6c3167e2760948d840b4114099ad41efdb9aca7a8299e91a010fd8c91c0d86',
} as const;

/** The cookie Google Analytics keeps a visit in: `_ga_` and the measurement ID without its "G-" (Google's "_ga_<container-id>"). */
const ANALYTICS_SESSION_COOKIE = `_ga_${ANALYTICS_ID.replace(/^G-/, '')}`;

/** Where the app keeps your models: in the browser, and online too where its host runs the accounts API. */
function appStorage(context: SiteContext): Html {
  if (!APP_HAS_ACCOUNTS) {
    return html`<p>Your models, your favourite and recent parts, and your parts lists stay in your browser’s storage (in the desktop app, on your computer). The app has no accounts, so nothing you build leaves your computer unless you share it.</p>`;
  }
  return html`<p>Your models, your favourite and recent parts, and your parts lists stay in your browser’s storage (in the desktop app, on your computer), unless you sign in and save a model online. Signing in is up to you, and never needed to build.</p>
    <p>With an account, the app at <a href="${context.appUrl}">${new URL(context.appUrl).host}</a> keeps the models you save online, private to you until you put one in the gallery, the name and account number GitHub or Google gives it, and a cookie that keeps you signed in. It never sees your password or email address, and deleting your account deletes them all (except the account number of an account a moderator has stopped, which is kept so that it stays stopped). To limit sign-in attempts, it counts them for a while by a hash of your internet address, never the address itself.</p>`;
}

function body(context: SiteContext): Html {
  return html`
<section class="page-hero">
  <div class="wrap">
    <h1 class="display">Privacy.</h1>
    <p class="lede">What this website and the BrickBench app keep, and where your models go.</p>
    <p class="fine">Last changed ${longDate(PRIVACY_CHANGED.date)}.</p>
  </div>
</section>
<section class="prose">
  <div class="wrap prose-wrap">
    <h2 id="site">This website</h2>
    <p>If you accept analytics cookies, brickbench.app uses Google Analytics to count its visitors and see which pages they read and which links they follow. Each page you open then tells Google its address, the page that linked to it, your browser, system, language and screen size, and a rough location worked out from your internet address (Google Analytics doesn’t keep the address itself).</p>
    <p>Two cookies, <code>_ga</code> and <code>${ANALYTICS_SESSION_COOKIE}</code>, tell a returning visitor from a new one, and one visit from the next; they last up to two years. Google explains <a href="https://policies.google.com/technologies/partner-sites">how it uses data from sites that use its services</a>.</p>
    <p>Until you accept analytics cookies, and if you reject them, the site sets no cookies and loads nothing from Google. It keeps your answer in your browser’s storage for six months, then asks again. To change it, use <strong>Cookie settings</strong> at the foot of any page; rejecting deletes the two cookies.</p>
    <p>The site shows no adverts, and apart from Google Analytics it loads nothing from other sites: its fonts, pictures and video are its own files.</p>
    <p>Like most web servers, the one that sends these pages logs each request: the internet address it came from, the time, the address asked for, the page that linked to it, and the browser’s name. It deletes the oldest logs as newer ones build up: at today’s traffic, none is older than about five months.</p>

    <h2 id="app">The app</h2>
    ${appStorage(context)}
    <p>BrickBench downloads only its own files, such as the parts you use, with no tracking or adverts; the server logs those requests as it does the website’s. Share links and build-along links carry the model after their <code>#</code>, which browsers never send to the site. The step you have reached in a build stays in your browser’s storage.</p>
    <p>The desktop app asks GitHub for BrickBench’s latest release when it starts, and when you choose <strong>Help › Check for Updates…</strong>, so it can say when a newer version is out. Versions that support automatic updates on Windows and Linux also download the update from GitHub. GitHub sees these requests as it would a visit to the project’s page. Nothing you have built is sent.</p>

    <h2 id="agents">AI agents</h2>
    <p>If you connect an AI agent in the desktop app, what you ask it and the model it works on go to whoever runs the agent, under your own account or API key: ${AGENT_DESTINATIONS} The AI agents page says <a href="/agents/#privacy">what an agent can and can’t do in BrickBench</a>.</p>

    <h2 id="questions">Questions</h2>
    <p>Ask in the project’s <a href="${ISSUES_URL}">issues on GitHub</a>.</p>
  </div>
</section>`;
}

export const privacyPage: Page = {
  path: '/privacy/',
  file: 'privacy/index.html',
  title: 'Privacy at BrickBench: cookies, models and AI agents',
  description: 'What brickbench.app and the BrickBench app keep: Google Analytics only if you accept it, your models in your browser, and what goes to an AI agent.',
  body,
};
