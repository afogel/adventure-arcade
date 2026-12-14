// narumble: more things for everybody to say, so a bubble is not the same line every round.
// Each fighter's first hello and win are in data.ts; these are the rest, and the mid-fight ones.

import { t } from './i18n';

export interface Lines {
  hello: readonly string[];
  win: readonly string[];
  /** Said now and then in the middle of a round. */
  taunt: readonly string[];
}

export const LINES: Partial<Record<string, Lines>> = {
  kojika: {
    hello: [t('crackasu? for me?'), t('i bowed. now pay.')],
    win: [t('nap time now.')],
    taunt: [t('too slow!'), t('wheee!')],
  },
  mogu: {
    hello: [t('you look... papery.'), t('got a receipt?')],
    win: [t('needs salt.')],
    taunt: [t('was that your ticket?'), t('mmm. brochure.')],
  },
  twins: {
    hello: [t('she started it.'), t('no, SHE started it.')],
    win: [t('we share the crackasu.')],
    taunt: [t('tag!'), t('which one am i?')],
  },
  boroboro: {
    hello: [t('scratch my back?'), t('i shed. deal with it.')],
    win: [t('fur everywhere. sorry.')],
    taunt: [t('bless you.'), t("ooh, that's the spot.")],
  },
  kage: {
    hello: [t('i was here first.'), t("don't turn round.")],
    win: [t('i was never here.')],
    taunt: [t('boo.'), t('look. a lantern.')],
  },
  dokanai: {
    hello: [t('go round.'), t('this is my road.')],
    win: [t('still here.')],
    taunt: [t('nope.'), t('comfy.')],
  },
  gang: {
    hello: [t('this is our corner.'), t('toll: one stack.')],
    win: [t('same time tomorrow?')],
    taunt: [t('your turn. no, mine.'), t('check the pockets!')],
  },
  oyabun: {
    hello: [t('YOU DID NOT BOW.'), t('STATE YOUR CRACKASU.')],
    win: [t('acceptable. dismissed.')],
    taunt: [t('STAND STRAIGHT.'), t('hmph.')],
  },
  karikari: {
    hello: [t('ihadsixtyalready'), t('isthatoneforme')],
    win: [t('nextnextnext')],
    taunt: [t('cantstopwontstop'), t('crunchcrunchcrunch')],
  },
  hakuroku: {
    hello: [t('You are loud. Be less.'), t('The hall is patient. I am not.')],
    win: [t('Bow, and try again.')],
    taunt: [t('Lower.'), t('Hm. Adequate.')],
  },
  oji: {
    hello: [t('Exact change only.'), t('Mind the broom.')],
    win: [t('Sold out. Come back tomorrow.')],
    taunt: [t('Shoo. Shoo!'), t('Fresh this morning!')],
  },
  bib42: {
    hello: [t('Is this a water station?'), t("No time, I'm pacing!")],
    win: [t('Thirty K to go!')],
    taunt: [t('Coming through!'), t('Keep your knees up!')],
  },
  junior: {
    hello: [t("I'm hungry."), t("That one's MINE.")],
    win: [t('Can we go home now?')],
    taunt: [t("You can't catch me!"), t("I'm telling!")],
  },
  bob: {
    hello: [t('Which way is the bus?'), t("Hold on, map's in here somewhere.")],
    win: [t('Got it on video.')],
    taunt: [t('I have a snack for that.'), t('Mind the zip!')],
  },
  isabelle: {
    hello: [t('This light is SO good.'), t('Say hi to the stream!'), t('Okay, take two.')],
    win: [t('That is going in the reel.'), t('No filter needed.')],
    taunt: [t('Wait, do that again?'), t('Chat, are you seeing this?'), t('Not the phone!')],
  },
  svetlana: {
    hello: [t('Boris, hold my coat.'), t('This is real leather.')],
    win: [t('Boris. Photo.')],
    taunt: [t('Not the fur!'), t('Boris is watching.')],
  },
  senbeimaru: {
    hello: [t('Smile for Nara!'), t('Hugs are free!')],
    win: [t('Thank you for visiting!')],
    taunt: [t('Boing boing!'), t('Do not eat the mascot!')],
  },
  monk: {
    hello: [t('No running in the hall.'), t('Let it go.')],
    win: [t('All is senbei.')],
    taunt: [t('Patience.'), t('The bell is not a toy.')],
  },
};

/** What Ariel says from ringside when a deer takes a round, and when one loses it. */
export const BARKS: readonly string[] = [
  t('WOOF!'),
  t('WOOF WOOF!'),
  t('GRRRR...'),
  t('ARF!'),
  t('BARK!'),
];
export const GLAD: readonly string[] = [
  t('Good. Stay.'),
  t('WOOF. (the happy kind)'),
  t('See? Barking works.'),
];

/** Arielle, beside him: when the player's fighter takes a round, and when a deer does. */
export const HER_GLAD: readonly string[] = [
  t('Nice one!'),
  t("That's how it's done."),
  t('Have a senbei. You earned it.'),
];
export const HER_OOPS: readonly string[] = [
  t('Barking is not helping.'),
  t('Maybe try bowing?'),
  t('He does this at home too.'),
];

/** One of `list`, a different one as `turn` goes up: no dice, so a replay says the same things. */
export function pick(list: readonly string[], turn: number): string {
  return list[((turn % list.length) + list.length) % list.length] ?? '';
}
