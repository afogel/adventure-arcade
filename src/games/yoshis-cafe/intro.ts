// yoshis-cafe: the opening cutscene, in the manner of Sakescade's and Chiongong's: full-screen
// pictures with the words on top, a tap to turn the page. Just the facts: Neoki, a cafe in Kyoto, Yoshi,
// and coffee there every morning of the stay.

import { t } from './i18n';
import { STORY_IMGS } from './assets';

export interface Page {
  /** The small line above the name: where this is. */
  step: string;
  name: string;
  story: string;
  /** Where the picture drifts from and to, as percentages across it, when the screen is wider. */
  pan: readonly [number, number];
}

export const INTRO: readonly Page[] = [
  {
    step: t('KYOTO'),
    name: t('NEOKI CAFE'),
    story: t('Neoki, a small coffee bar in Kyoto, run by Yoshi. Ariel and Arielle met him here.'),
    pan: [40, 60],
  },
  {
    step: t('KYOTO'),
    name: t('EVERY MORNING'),
    story: t('Coffee at the counter with Yoshi, every morning of the stay.'),
    pan: [60, 40],
  },
  {
    step: t('THE MENU'),
    name: t('DRIP, ESPRESSO, SEASONAL'),
    story: t(
      'House blend and single origin drip. Espresso, aerocano, cortado and lattes. Okibi, with roasted mandarin. Duos and a babyccino for here. Yoshi is very particular about every one.',
    ),
    pan: [40, 60],
  },
];

/** The picture for page `index`, from the art sheets (tools/build_yoshis_cafe.py). */
export function introPicture(index: number): string {
  return STORY_IMGS[index] ?? '';
}
