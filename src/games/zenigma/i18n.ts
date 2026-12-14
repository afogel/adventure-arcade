/** Zenigma in Japanese and Korean (see engine/i18n.ts). The words are in i18n-words.ts. */
import { gameTranslator } from '../engine/i18n';
import { t as words } from './i18n-words';

export const t = gameTranslator(words);
