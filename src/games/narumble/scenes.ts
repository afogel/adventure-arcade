// narumble: the story pages. Each tells something that really happened in Nara, as it happened,
// over a picture painted for it (sheets 641 to 645, embedded by tools/build_narumble.py).
import type { CutscenePage } from '../engine/cutscene';
import { BARK_BG, CROWDED_BG, INCENSE_BG, RACES_BG, VENDOR_BG } from './assets.js';
import { t } from './i18n';

export const INTRO_PAGES: readonly CutscenePage[] = [
  {
    place: t('NARA STATION'),
    name: t('TWO RACES'),
    story: t(
      'Out of Nara Station, two races are on. On one side, the Nara Marathon. On the other, a sprint between tourists holding senbei and the deer chasing them, very, very excited.',
    ),
    picture: RACES_BG,
    pan: [0, 100],
  },
  {
    place: t('NARA PARK'),
    name: t("ARIEL'S APPROACH"),
    story: t(
      "Ariel's opinion of deer remains unchanged. He has taken the approach of Clouseau, his family's little Havanese: deer are to be barked at, not engaged with.",
    ),
    picture: BARK_BG,
    pan: [20, 70],
    leaves: 3,
  },
  {
    place: t('THE PARK ROAD'),
    name: t('NOT TEASING'),
    story: t(
      'For the record, Ariel was not teasing them. Empty hands, palms up. The deer came for him anyway. Arielle, who was holding the senbei, found this very funny.',
    ),
    picture: CROWDED_BG,
    pan: [30, 75],
    leaves: 4,
  },
  {
    place: t('THE SENBEI STALL'),
    name: t('THE VENDOR'),
    story: t(
      "The senbei vendor sweeps two bucks apart with his broom. 'They've been getting spicy lately,' he says, and sells us a stack of senbei anyway. Get rid of them fast, and get to Todaiji.",
    ),
    picture: VENDOR_BG,
    pan: [25, 70],
    leaves: 3,
  },
];

export const WIN_PAGE: CutscenePage = {
  place: t('TODAIJI'),
  name: t('PURIFIED'),
  story: t(
    'We made it to the Daibutsuden. At the great incense burner we waft the smoke over ourselves and come out purified, and the deer have nothing left to want from us.',
  ),
  picture: INCENSE_BG,
  pan: [35, 65],
};

export const LOSE_PAGE: CutscenePage = {
  place: t('THE PARK ROAD'),
  name: t('OUT OF SENBEI'),
  story: t(
    'Out of senbei. The deer bowed once, decided you were useless, and wandered off to mug someone else.',
  ),
  picture: CROWDED_BG,
  pan: [75, 40],
  leaves: 2,
};
