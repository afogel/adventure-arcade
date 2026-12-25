// Omakasher's cutscenes:
//   1. Opening sequence in the style of Star Wars: a starry blue teaser ("Not a long time ago,
//      in a ryokan far, far away..."), a tilted 3D golden perspective crawl, then panning down to
//      Yoyokaku ryokan at dusk and Ariel & Arielle walking into the lantern-lit genkan entrance.
//   2. Victory cutscene ("Yatzata Tzadik!"): after beating the eight-course kaiseki, the Chabad
//      rabbi walks over to Ariel & Arielle's table with a golden kosher seal.
import type { CutscenePage } from '../engine/cutscene';
import { byId } from '../engine/dom';
import { prefersReducedMotion } from '../engine/draw';
import { engineT } from '../engine/i18n';
import { RYOKAN_ENTRANCE_IMG, RYOKAN_EXTERIOR_IMG, WIN_RABBI_IMG } from './assets.js';
import { t } from './i18n';

/** One step of the Star Wars-style opening sequence. */
export type IntroSlide =
  | {
      readonly kind: 'teaser';
      readonly line: string;
      readonly duration: number;
    }
  | {
      readonly kind: 'crawl';
      readonly episode: string;
      readonly heading: string;
      readonly paragraphs: readonly string[];
      readonly duration: number;
    }
  | {
      readonly kind: 'scene';
      readonly place: string;
      readonly name: string;
      readonly story: string;
      readonly picture: string;
      readonly pan: readonly [from: number, to: number];
      readonly duration: number;
    };

export const INTRO_SLIDES: readonly IntroSlide[] = [
  {
    kind: 'teaser',
    line: t('Not a long time ago, in a ryokan far, far away...'),
    duration: 4.2,
  },
  {
    kind: 'crawl',
    episode: t('EPISODE VIII'),
    heading: t('OMAKASHER'),
    paragraphs: [
      t(
        'It was a time of great adventure. Two weary travellers, having crossed the lands of Japan, found themselves at the mercy of mysterious customs and unfamiliar delicacies.',
      ),
      t(
        'Their mission: to explore the unknown, avoid the treif, and survive the ancient art of Japanese hospitality.',
      ),
      t('Little did they know, their greatest adventures were yet to come...'),
    ],
    duration: 18,
  },
  {
    kind: 'scene',
    place: t('KARATSU · YOYOKAKU RYOKAN'),
    name: t('THE RYOKAN AT DUSK'),
    story: t(
      'Beneath the twilight pines of Yoyokaku, Ariel and Arielle follow the stepping stones toward the glowing shoji lanterns of the old ryokan.',
    ),
    picture: RYOKAN_EXTERIOR_IMG,
    pan: [26, 60],
    duration: 11.5,
  },
  {
    kind: 'scene',
    place: t('THE RYOKAN ENTRANCE'),
    name: t('STEPPING INSIDE'),
    story: t(
      'Across the warm stone threshold they step inside. Beyond the paper screens awaits an eight-course kaiseki feast—avoid the treif and fill your belly before the night runs out.',
    ),
    picture: RYOKAN_ENTRANCE_IMG,
    pan: [16, 54],
    duration: 11.5,
  },
];

export const WIN_PAGE: CutscenePage = {
  place: t('THE KAISEKI ROOM'),
  name: t('"YATZATA TZADIK!"'),
  story: t(
    'The rabbi walks over to the table with a golden seal, beaming from ear to ear. "Yatzata tzadik! You kept it strictly kosher and passed the ryokan feast test!"',
  ),
  picture: WIN_RABBI_IMG,
  pan: [18, 78],
};

export interface StarWarsIntroOptions {
  slides: readonly IntroSlide[];
  onEnd: () => void;
  onSlide?: (index: number, slide: IntroSlide) => void;
  onTap?: (turning: boolean) => void;
  root?: HTMLElement;
}

export interface StarWarsIntro {
  start: (index?: number) => void;
  tap: () => void;
  update: (dt: number) => void;
  skip: () => void;
  close: () => void;
  readonly showing: boolean;
  readonly slide: number;
}

/** Deterministic pixel starfield for the Star Wars space backdrop. */
function buildStars(host: HTMLElement): void {
  let seed = 1977;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const stars = document.createDocumentFragment();
  for (let i = 0; i < 64; i++) {
    const dot = document.createElement('span');
    dot.className = i % 5 === 0 ? 'sw-star big' : 'sw-star';
    dot.style.left = `${(next() * 98 + 1).toFixed(1)}%`;
    dot.style.top = `${(next() * 96 + 2).toFixed(1)}%`;
    dot.style.opacity = (0.35 + next() * 0.65).toFixed(2);
    stars.appendChild(dot);
  }
  host.appendChild(stars);
}

function child(parent: HTMLElement, tag: string, id: string): HTMLElement {
  const element = document.createElement(tag);
  element.id = id;
  parent.appendChild(element);
  return element;
}

/**
 * Sets up the Star Wars-style scrolling opening sequence inside `#sw-cut`.
 * All scroll progression and beat timing runs from `update(dt)` so replays stay deterministic.
 */
export function starWarsIntro(options: StarWarsIntroOptions): StarWarsIntro {
  const { slides, onEnd, onSlide, onTap } = options;
  const root = options.root ?? byId('sw-cut');
  const reduced = prefersReducedMotion();

  if (root.childElementCount === 0) {
    const stars = child(root, 'div', 'sw-stars');
    stars.setAttribute('aria-hidden', 'true');
    buildStars(stars);

    const art = child(root, 'div', 'sw-art');
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', t('Ariel and Arielle arriving at Yoyokaku ryokan'));

    const teaserWrap = child(root, 'div', 'sw-teaser-wrap');
    child(teaserWrap, 'p', 'sw-teaser');

    const crawlStage = child(root, 'div', 'sw-crawl-stage');
    const crawlBody = child(crawlStage, 'div', 'sw-crawl-body');
    child(crawlBody, 'p', 'sw-episode');
    child(crawlBody, 'h1', 'sw-heading');
    child(crawlBody, 'div', 'sw-paragraphs');

    const sceneStage = child(root, 'div', 'sw-scene-stage');
    const sceneCrawl = child(sceneStage, 'div', 'sw-scene-crawl');
    child(sceneCrawl, 'p', 'sw-place');
    child(sceneCrawl, 'h2', 'sw-name');
    child(sceneCrawl, 'p', 'sw-story');

    const footer = child(root, 'p', 'sw-next');
    child(footer, 'span', 'sw-dots');
    const prompt = document.createElement('span');
    prompt.className = 'blink';
    prompt.textContent = engineT('TAP TO GO ON');
    footer.appendChild(prompt);

    const skip = child(root, 'button', 'sw-skip');
    skip.setAttribute('type', 'button');
    skip.textContent = `${engineT('SKIP')} »`;
  }

  const starsEl = byId('sw-stars');
  const artEl = byId('sw-art');
  const teaserWrap = byId('sw-teaser-wrap');
  const teaserEl = byId('sw-teaser');
  const crawlStage = byId('sw-crawl-stage');
  const crawlBody = byId('sw-crawl-body');
  const episodeEl = byId('sw-episode');
  const headingEl = byId('sw-heading');
  const paragraphsEl = byId('sw-paragraphs');
  const sceneStage = byId('sw-scene-stage');
  const sceneCrawl = byId('sw-scene-crawl');
  const placeEl = byId('sw-place');
  const nameEl = byId('sw-name');
  const storyEl = byId('sw-story');
  const dotsEl = byId('sw-dots');

  let index = -1;
  let age = 0;
  /** Counts down the short bare-picture beat after tapping a scene slide; < 0 otherwise. */
  let leaving = -1;

  const close = (): void => {
    index = -1;
    leaving = -1;
    root.hidden = true;
    root.classList.remove('clear', 'mode-teaser', 'mode-crawl', 'mode-scene');
  };

  const renderProgress = (slide: IntroSlide): void => {
    const progress = Math.min(1, Math.max(0, age / slide.duration));
    if (slide.kind === 'crawl') {
      if (reduced) {
        crawlBody.style.transform = 'none';
      } else {
        // Start with Episode & Title entering the lower screen and glide upward into deep space.
        const yPercent = 48 - progress * 155;
        crawlBody.style.transform = `rotateX(26deg) translate3d(0, ${yPercent.toFixed(2)}%, 0)`;
      }
    } else if (slide.kind === 'scene') {
      const [from, to] = slide.pan;
      const panAt = reduced ? from : from + (to - from) * (1 - Math.cos(progress * Math.PI)) * 0.5;
      artEl.style.backgroundPosition = `${panAt.toFixed(2)}% 50%`;
      if (reduced) {
        sceneCrawl.style.transform = 'none';
      } else {
        // Star Wars-style gentle upward perspective scroll across the upper sky/eaves band.
        const yPercent = 28 - progress * 130;
        sceneCrawl.style.transform = `rotateX(20deg) translate3d(0, ${yPercent.toFixed(2)}%, 0)`;
      }
    }
  };

  const show = (nextIndex: number): void => {
    const slide = slides[nextIndex];
    if (slide === undefined) {
      close();
      onEnd();
      return;
    }
    index = nextIndex;
    age = 0;
    leaving = -1;
    root.classList.remove('clear', 'mode-teaser', 'mode-crawl', 'mode-scene');
    root.classList.add(`mode-${slide.kind}`);

    dotsEl.replaceChildren(
      ...slides.map((_, at) => {
        const dot = document.createElement('span');
        dot.textContent = at === nextIndex ? '■ ' : '□ ';
        if (at === nextIndex) dot.className = 'on';
        return dot;
      }),
    );

    starsEl.hidden = slide.kind === 'scene';
    artEl.hidden = slide.kind !== 'scene';
    teaserWrap.hidden = slide.kind !== 'teaser';
    crawlStage.hidden = slide.kind !== 'crawl';
    sceneStage.hidden = slide.kind !== 'scene';

    if (slide.kind === 'teaser') {
      teaserEl.textContent = slide.line;
    } else if (slide.kind === 'crawl') {
      episodeEl.textContent = slide.episode;
      headingEl.textContent = slide.heading;
      paragraphsEl.replaceChildren(
        ...slide.paragraphs.map((copy) => {
          const p = document.createElement('p');
          p.textContent = copy;
          return p;
        }),
      );
    } else {
      placeEl.textContent = slide.place;
      nameEl.textContent = slide.name;
      storyEl.textContent = slide.story;
      artEl.style.backgroundImage = `url(${slide.picture})`;
    }

    renderProgress(slide);
    root.hidden = false;
    onSlide?.(nextIndex, slide);
  };

  const tap = (): void => {
    if (index < 0 || leaving >= 0) return;
    const current = slides[index];
    if (current === undefined) return;
    if (current.kind !== 'scene') {
      onTap?.(true);
      show(index + 1);
      return;
    }
    const turning = root.classList.contains('clear');
    onTap?.(turning);
    if (turning) {
      show(index + 1);
    } else {
      root.classList.add('clear');
      leaving = 0.95;
    }
  };

  const skip = (): void => {
    if (index < 0) return;
    close();
    onEnd();
  };

  root.addEventListener('click', tap);
  byId('sw-skip').addEventListener('click', (event) => {
    event.stopPropagation();
    skip();
  });

  return {
    start: (startIndex = 0) => {
      show(startIndex);
    },
    tap,
    update: (dt: number) => {
      if (index < 0) return;
      const current = slides[index];
      if (current === undefined) return;
      age += dt;
      renderProgress(current);

      if (current.kind === 'teaser' && age >= current.duration) {
        show(index + 1);
        return;
      }
      if (current.kind === 'crawl' && age >= current.duration) {
        show(index + 1);
        return;
      }
      if (current.kind === 'scene') {
        if (age >= current.duration * 0.86) root.classList.add('clear');
        if (leaving >= 0) {
          leaving -= dt;
          if (leaving < 0) show(index + 1);
        }
      }
    },
    skip,
    close,
    get showing(): boolean {
      return index >= 0;
    },
    get slide(): number {
      return index;
    },
  };
}
