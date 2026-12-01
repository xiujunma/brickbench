/** Media more than one page shows: the instruction booklet and the time-lapse film. */
import { picture, type SiteContext } from '../lib/components';
import { html, type Html } from '../lib/html';

/** Three pages of the sample cottage's instructions, fanned out like a booklet's. */
export function booklet(context: SiteContext): Html {
  const page = (key: string, className: string, alt: string): Html =>
    picture(context, {
      sources: [
        [600, `media/instructions-${key}-600.webp`],
        [1000, `media/instructions-${key}-1000.webp`],
      ],
      width: 1000,
      height: 707,
      alt,
      // as drawn: about 70% of a phone's width, 40% of a wider window, and 515px at most
      sizes: '(min-width: 1280px) 515px, (min-width: 960px) 40vw, 72vw',
      className: `sheet ${className}`,
    });
  return html`<figure class="booklet">
    <div class="sheets">
      ${page('cover', 'sheet-cover', 'The booklet’s cover: the garden cottage, 78 pieces, 14 steps.')}
      ${page('parts', 'sheet-parts', 'The parts list: each part with its colour, number and how many the model takes.')}
      ${page('step', 'sheet-step', 'Step 11: the dark red parts to add, shown on the model so far with the new parts outlined.')}
    </div>
    <figcaption>Pages from the sample cottage’s instructions, made with File › Building instructions.</figcaption>
  </figure>`;
}

/**
 * The sample cottage's time-lapse: AV1 where the browser plays it (it is the
 * smaller file), H.264 elsewhere. The page's script plays it while it is in
 * view, unless the visitor prefers less motion.
 */
export function timelapseFilm(context: SiteContext): Html {
  return html`<figure class="film">
    <video controls muted loop playsinline preload="none" width="1280" height="720" poster="${context.asset('media/timelapse-poster.webp')}" data-autoplay aria-label="A time-lapse of the garden cottage being built, brick by brick, while the camera circles it">
      <source src="${context.asset('media/timelapse-av1.mp4')}" type='video/mp4; codecs="av01.0.05M.08"'>
      <source src="${context.asset('media/timelapse.mp4')}" type="video/mp4">
    </video>
    <figcaption>The sample cottage, filmed with File › Time-lapse video.</figcaption>
  </figure>`;
}
