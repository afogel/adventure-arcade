// chiongong: the opening cutscene, in the manner of Sakescade's: full-screen pictures with the
// words on top, a tap to turn the page. It tells the day as it went: Ariel and Arielle walk
// Kyoto with Greg, their guide, from Ginkakuji along the Philosopher's Path to the gardens of
// Heian Shrine and on to Chion-in and its great bell. The pictures are cut from the art
// sheets by tools/build_chiongong.py.

import type { CutscenePage } from '../engine/cutscene';
import { t } from './i18n';
import {
  GINKAKUJI_IMG,
  GINKAKUJI_WATER,
  PATH_IMG,
  PATH_WATER,
  HEIAN_IMG,
  HEIAN_WATER,
  GATE_IMG,
  BELL_IMG,
} from './assets.js';

export const INTRO: readonly CutscenePage[] = [
  {
    place: t('HIGASHIYAMA, KYOTO'),
    name: t('GINKAKUJI'),
    story: t(
      'A walking tour of Kyoto with Greg, our guide. First stop: Ginkakuji, the Silver Pavilion. We saw the pond and the moss garden, and the view over Kyoto from the hill path.',
    ),
    picture: GINKAKUJI_IMG,
    water: GINKAKUJI_WATER,
    leaves: 3,
    pan: [70, 22],
  },
  {
    place: t('HIGASHIYAMA, KYOTO'),
    name: t("PHILOSOPHER'S PATH"),
    story: t(
      "From there we walked south along the canal on the Philosopher's Path, under the bare cherry trees.",
    ),
    picture: PATH_IMG,
    water: PATH_WATER,
    leaves: 10,
    pan: [25, 62],
  },
  {
    place: t('OKAZAKI, KYOTO'),
    name: t('HEIAN SHRINE'),
    story: t(
      'Next, Heian Shrine and its gardens. We saw the pond and the covered bridge, and crossed on the stepping stones.',
    ),
    picture: HEIAN_IMG,
    water: HEIAN_WATER,
    leaves: 3,
    pan: [18, 58],
  },
  {
    place: t('CHION-IN, KYOTO'),
    name: t('THE GATE'),
    story: t(
      'Then Chion-in. We climbed the stone steps to the Sanmon, the biggest wooden temple gate in Japan.',
    ),
    picture: GATE_IMG,
    leaves: 6,
    pan: [35, 52],
  },
  {
    place: t('CHION-IN, KYOTO'),
    name: t('THE BELL'),
    story: t(
      "Up the hill we saw the great bell: seventy tonnes of bronze. On New Year's Eve a crew of monks rings it 108 times. Now pick the crew.",
    ),
    picture: BELL_IMG,
    leaves: 5,
    pan: [62, 45],
  },
];
