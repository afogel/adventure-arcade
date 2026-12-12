// chiongong: the opening cutscene, in the manner of Sakescade's: full-screen pictures with the
// words on top, a tap to turn the page. It tells the day as it went: Ariel and Arielle walk
// Kyoto with Greg, their guide, from Ginkakuji along the Philosopher's Path to the gardens of
// Heian Shrine and on to Chion-in and its great bell. The pictures are cut from the art
// sheets by tools/build_chiongong.py.

import { t } from './i18n';
import { GINKAKUJI_IMG, PATH_IMG, HEIAN_IMG, GATE_IMG, BELL_IMG } from './assets.js';

export interface Page {
  /** The small line above the name: where in Kyoto this is. */
  step: string;
  name: string;
  story: string;
  /** The picture, as a data URI. */
  picture: string;
  /** Where the picture drifts from and to, as percentages across it, when the screen is narrower. */
  pan: readonly [number, number];
}

export const INTRO: readonly Page[] = [
  {
    step: t('HIGASHIYAMA, KYOTO'),
    name: t('GINKAKUJI'),
    story: t(
      'A walking tour of Kyoto with Greg, our guide. First stop: Ginkakuji, the Silver Pavilion. We saw the pond and the moss garden, and the view over Kyoto from the hill path.',
    ),
    picture: GINKAKUJI_IMG,
    pan: [70, 22],
  },
  {
    step: t('HIGASHIYAMA, KYOTO'),
    name: t("PHILOSOPHER'S PATH"),
    story: t(
      "From there we walked south along the canal on the Philosopher's Path, under the bare cherry trees.",
    ),
    picture: PATH_IMG,
    pan: [25, 62],
  },
  {
    step: t('OKAZAKI, KYOTO'),
    name: t('HEIAN SHRINE'),
    story: t(
      'Next, Heian Shrine and its gardens. We saw the pond and the covered bridge, and crossed on the stepping stones.',
    ),
    picture: HEIAN_IMG,
    pan: [18, 58],
  },
  {
    step: t('CHION-IN, KYOTO'),
    name: t('THE GATE'),
    story: t(
      'Then Chion-in. We climbed the stone steps to the Sanmon, the biggest wooden temple gate in Japan.',
    ),
    picture: GATE_IMG,
    pan: [35, 52],
  },
  {
    step: t('CHION-IN, KYOTO'),
    name: t('THE BELL'),
    story: t(
      "Up the hill we saw the great bell: seventy tonnes of bronze. On New Year's Eve a crew of monks rings it 108 times. Now pick the crew.",
    ),
    picture: BELL_IMG,
    pan: [62, 45],
  },
];
