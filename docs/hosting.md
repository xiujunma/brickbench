# Hosting BrickBench

How to put BrickBench online: the app, its accounts and gallery, and the website. [Developing BrickBench](development.md) covers building and testing it.

## The app

BrickBench is a static site: `bun run build` writes it to `dist/`, about 350 MB in some 17,600 files, nearly all of them the parts library.

- Building in it needs no server of its own, and the parts are stored compressed, which the app undoes itself, so any static host serves it as it is.
- Only accounts and the gallery need the API, and without it the page leaves them out.
- Mind a host's limit on files: Cloudflare Pages takes 20,000 per site on its free plan (100,000 on paid ones), which leaves room for some 2,400 more parts, and the deploy job warns once a build passes 19,000 files.
- The build also writes `third-party-licences.txt`, the licences of the packages bundled into it, which About links to.

The workflow deploys to [Cloudflare Pages](https://pages.cloudflare.com) after both test jobs pass on `main`. To switch it on:

1. In Cloudflare, create a Pages project for direct upload (no Git connection), and an API token allowed to edit Cloudflare Pages. Note your account ID.
2. In the GitHub repository's settings, add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and the variable `CLOUDFLARE_PROJECT` set to the project's name.
3. Push to `main`, or run the workflow by hand. The **Deploy to Cloudflare Pages** job uploads the build; Cloudflare sends only files that changed.
4. Add your domain to the project under Custom domains. Cloudflare sets up HTTPS.

`public/_headers` sets the hosted site's response headers: a Content Security Policy, other security headers, and how long browsers keep files (the app's own for good, since their names change with every build; library files for a day). Its policy lets the page connect only to its own site: the agent works only in the desktop app, so the hosted page's Agent panel points there instead.

## Accounts and the gallery

The deploy also uploads the API, from `functions/` ([how it works](development.md#the-accounts-and-gallery-api)). It answers only once the site has a database; until then the page has no accounts or gallery. To switch them on, in the Cloudflare dashboard:

1. Create a D1 database (Storage & Databases › D1), and bind it to the Pages project as `DB` (the project's Settings › Bindings). The API makes its tables on its first request. D1's free plan holds 5 GB, room for tens of thousands of models.
2. Register the sign-in apps, with your domain in their addresses:
   - **GitHub:** Settings › Developer settings › OAuth Apps › New OAuth App, with the homepage `https://your-domain` and the callback URL `https://your-domain/api/auth/github/callback`. Then generate a client secret.
   - **Google:** in the Google Cloud console, set up the OAuth consent screen (with the scopes `openid` and `profile`), then create an OAuth client ID for a web application, with the redirect URI `https://your-domain/api/auth/google/callback`.
3. Add the Pages project's settings (Settings › Variables and Secrets), as secrets: `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, and `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Either pair alone is enough: the page offers the ways in that are set up. Then deploy again.
4. Name the moderators in `ADMINS`: provider and account number, comma-separated, such as `github:1234567`. A GitHub account's number is the `id` at `https://api.github.com/users/<login>`; a Google account's is the `sub` it signs in with. Never set `TEST_SIGN_IN` on a hosted site (the API ignores it there anyway).
5. Add a rate limiting rule for `/api/` (Security › WAF; the free plan has one), say 100 requests a minute from one address. The API limits what each account and visitor may change, but not how often anyone reads, and a gallery search reads every published model.

## The website

brickbench.app is a small static site of its own, apart from the app, as SolidCraft's site and app are: the website at `brickbench.app`, the app at `app.brickbench.app`.

- **Pages:** home, features, opening files, AI agents, download, privacy and a missing-page page, as TypeScript in `site/pages/`, written to HTML by `bun run site` with no framework (`site/lib/build.ts`).
- **Files:** one stylesheet, a small script that every page works without, and its fonts, pictures and video under `site/media/`, all named by a hash of their contents. The pictures and the time-lapse were made with BrickBench itself, from the sample cottage.
- **Numbers:** the ones it quotes (parts, colours) are checked against the app's catalogue, palette and parts library by its tests.
- **Downloads:** the download page lists the installers of the repository's latest GitHub release, looked up while the site is built; before the first release it says so, and how to build the desktop app from source. `BRICKBENCH_APP_URL` points the site at the app, `https://app.brickbench.app` unless set.
- **Analytics:** its script also shows a cookie banner, and on brickbench.app itself starts Google Analytics once a visitor accepts analytics cookies, with the measurement ID in `site/lib/config.ts` (`site/client/consent.ts`). Until then, and if they reject them, nothing loads from Google and no cookies are set. The answer is kept in the browser's storage for six months, and Cookie settings in the footer brings the banner back. Anywhere else, such as `bun run site:preview` and the tests, the banner still asks, but Google Analytics never starts. The privacy page says what Google Analytics collects; the app doesn't use it.

To put it online, beside the app's own deployment above:

1. In Cloudflare, create a second Pages project for direct upload, for the website.
2. In the GitHub repository's settings, add the variable `CLOUDFLARE_SITE_PROJECT` set to its name (it uses the same `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets), and `BRICKBENCH_APP_URL` if the app lives somewhere other than `https://app.brickbench.app`.
3. Run the Website workflow by hand, or push a change to `site/`.
4. Add `brickbench.app` to the website's project under Custom domains, and `app.brickbench.app` to the app's project. Where the domain's DNS is on Cloudflare, it adds the records itself; elsewhere, add the records it shows at your DNS host. It sets up HTTPS for both.

`site/static/_headers` gives the website a policy of its own: it runs only its own script and Google's tag, and apart from Google Analytics it loads nothing from other sites.
