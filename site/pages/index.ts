import type { Page } from '../lib/layout';
import { agentsPage } from './agents';
import { downloadPage } from './download';
import { featuresPage } from './features';
import { homePage } from './home';
import { notFoundPage } from './notFound';
import { privacyPage } from './privacy';

/** Every page of brickbench.app, in the order the sitemap lists them. */
export const PAGES: readonly Page[] = [homePage, featuresPage, agentsPage, downloadPage, privacyPage, notFoundPage];
