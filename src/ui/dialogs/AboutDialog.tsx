import { desktopApi } from '../../desktop/protocol';
import { useAccount } from '../../state/account';
import { useEditor } from '../../state/editorStore';
import { partLibrary } from '../../state/library';
import { Dialog } from '../components/Dialog';
import { HOME_URL, REPO_URL } from '../siteLinks';

const LDRAW_LIBRARY = 'https://library.ldraw.org';
const CC_BY_4 = 'https://creativecommons.org/licenses/by/4.0/';
/** Written into every build by scripts/thirdPartyLicences.ts. */
const THIRD_PARTY = `${import.meta.env.BASE_URL}third-party-licences.txt`;
const IN_DESKTOP_APP = desktopApi() !== null;
const KEPT_WHERE = IN_DESKTOP_APP ? 'on this computer' : 'in this browser’s storage';
const KEEPING = IN_DESKTOP_APP
  ? 'Your models stay in the app until you delete them (File › Your models). Save the ones that matter to a file too (File › Save).'
  : 'Clearing this site’s data in your browser deletes what is kept here, so save the models you want to keep as files (File › Save).';
/** Who gets what you ask an agent, agent by agent, in the words of the website's AI agents and privacy pages (site/lib/otherTexts.test.ts checks). */
const AGENT_DESTINATIONS =
  'Anthropic for Claude Code; OpenAI for Codex and GPT; Google for Gemini CLI; xAI for Grok Build and Grok; Mistral for Mistral Vibe; OpenRouter, which passes them on to the model’s provider; and for OpenCode, the provider you set it up with. With Ollama or LM Studio they go only to where the model runs, usually your own computer.';

/** About BrickBench: what it keeps and where, who made the parts, and whose trademarks are whose. */
export function AboutDialog() {
  const isOpen = useEditor((s) => s.dialog === 'about');
  const close = useEditor((s) => s.closeDialog);
  const accounts = useAccount((s) => s.status === 'ready');
  return (
    <Dialog id="about" title="About BrickBench" open={isOpen} onClose={() => close('about')}>
      <div className="about">
        <p className="about-lead">
          BrickBench (
          <a href={HOME_URL} target="_blank" rel="noopener noreferrer">
            brickbench.app
          </a>
          ) is a free, open-source 3D brick builder, in your browser or as a desktop app, under the MIT licence. The{' '}
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
            source is on GitHub
          </a>
          .
        </p>
        <section aria-labelledby="about-privacy">
          <h3 id="about-privacy">Your models stay with you</h3>
          <ul>
            {accounts ? (
              <>
                <li>Your models, your favourite and recent parts, and the parts lists you add are kept {KEPT_WHERE}, not on a server, unless you sign in and save a model online.</li>
                <li>
                  Signing in is up to you. With an account, this site keeps the models you save online, private to you until you put one in the gallery, the name and
                  account number GitHub or Google gives it, and a cookie that keeps you signed in. It never sees your password or email address. Deleting your account
                  deletes them all.
                </li>
              </>
            ) : (
              <li>There are no accounts. Your models, your favourite and recent parts, and the parts lists you add are kept {KEPT_WHERE}, not on a server.</li>
            )}
            <li>BrickBench downloads only its own files, such as the LDraw parts you use, from wherever it is hosted. There is no tracking and there are no adverts.</li>
            <li>
              Share links and build-along links carry the model itself, after the “#”, which browsers never send to the site: only whoever opens the link sees it. The
              step you have reached in a build stays in your browser.
            </li>
            <li>If you connect an AI agent, what you ask it and the model it works on go to whoever runs it, under your own account or API key: {AGENT_DESTINATIONS}</li>
            <li>{KEEPING}</li>
          </ul>
        </section>
        <section aria-labelledby="about-credits">
          <h3 id="about-credits">Credits</h3>
          <p>
            Parts from the{' '}
            <a href={LDRAW_LIBRARY} target="_blank" rel="noopener noreferrer">
              LDraw™ Parts Library
            </a>{' '}
            by its contributors, under{' '}
            <a href={CC_BY_4} target="_blank" rel="noopener noreferrer">
              CC BY 4.0
            </a>{' '}
            (older parts CC BY 2.0).{' '}
            <a href={`${partLibrary.baseUrl}CREDITS.txt`} target="_blank" rel="noopener noreferrer">
              Everyone who made them
            </a>
            .
          </p>
          <p>
            Built with open-source packages, among them three.js, React and jsPDF:{' '}
            <a href={THIRD_PARTY} target="_blank" rel="noopener noreferrer">
              their licences
            </a>
            .
          </p>
        </section>
        <section aria-labelledby="about-trademarks">
          <h3 id="about-trademarks">Trademarks</h3>
          <p>LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse BrickBench.</p>
          <p>LDraw™ is a trademark of the Estate of James Jessiman.</p>
        </section>
      </div>
    </Dialog>
  );
}
