// chiongong: the opening cutscene, in the manner of Sakescade's: full-screen pictures with the
// words on top, a tap to turn the page. The two of them and Greg, their guide, take a short taxi
// to Ginkakuji and then walk his itinerary as far as Chion-in, where a monk runs out for help.
// The stops after Chion-in (Nene-no-michi, the Yasaka pagoda, Ninenzaka and Sannenzaka) wait for
// the ending. The pictures are painted in code here until the art sheets arrive.

const W = 160,
  H = 240,
  GROUND = 168,
  PICTURE_SCALE = 4;

export interface Page {
  /** The small line above the name: where on Greg's tour this is. */
  step: string;
  name: string;
  story: string;
  sky: readonly [string, string];
  /** Where the picture drifts from and to, as percentages across it, when the screen is narrower. */
  pan: readonly [number, number];
}

export const INTRO: readonly Page[] = [
  {
    step: "KYOTO, NEW YEAR'S EVE",
    name: 'THE TAXI',
    story:
      'A short taxi together to Ginkakuji to start the tour. Greg, your guide, is very clear on one point: all the transportation fees are on you two.',
    sky: ['#6fb0e8', '#bfe0f4'],
    pan: [25, 75],
  },
  {
    step: "GREG'S TOUR, STOP 1 OF 8",
    name: 'GINKAKUJI',
    story:
      'The Silver Pavilion, which is not silver. "From here it is entirely walkable," says Greg. "Depending on your fitness level. And on how you two want to travel."',
    sky: ['#7ab6e8', '#cfe6f2'],
    pan: [75, 25],
  },
  {
    step: "GREG'S TOUR, STOP 2 OF 8",
    name: "PHILOSOPHER'S PATH",
    story:
      'A long, thoughtful walk beside the canal. He thinks about lunch. She thinks about the cat.',
    sky: ['#8ab8e0', '#f0d8a8'],
    pan: [25, 75],
  },
  {
    step: "GREG'S TOUR, STOP 3 OF 8",
    name: 'HEIAN SHRINE & GARDENS',
    story: 'A torii far too big for the picture. "Still walkable!" says Greg.',
    sky: ['#e89a6a', '#f6d09a'],
    pan: [75, 25],
  },
  {
    step: "GREG'S TOUR, STOP 4 OF 8",
    name: 'MUSEUM OF CRAFTS & DESIGN',
    story:
      'The Kyoto Museum of Crafts & Design. Everything is made by hand. Nothing may be touched by hand.',
    sky: ['#5a4a80', '#c8788a'],
    pan: [25, 75],
  },
  {
    step: "GREG'S TOUR, STOP 5 OF 8",
    name: 'CHION-IN',
    story:
      'Nearly midnight. A monk runs out of the great gate: "You two! We need a crew to ring the great bell, or the year\'s bad luck goes back into Kyoto. Pick our monks!"',
    sky: ['#090b1e', '#1e1f40'],
    pan: [25, 75],
  },
];

const OUTLINE = '#1a1018';

/**
 * Paints the picture for page `index` and returns it as a data URI. `monk` is a monk's portrait
 * for the last page.
 */
export function introPicture(index: number, monk: HTMLCanvasElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = W * PICTURE_SCALE;
  canvas.height = H * PICTURE_SCALE;
  const ctx = canvas.getContext('2d');
  const page = INTRO[index];
  if (ctx === null || page === undefined) return '';
  ctx.setTransform(PICTURE_SCALE, 0, 0, PICTURE_SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const paint = (c: string, x: number, y: number, w = 1, h = 1): void => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  /** A roof with upturned eaves, `half` wide each side of `cx`. */
  const roof = (cx: number, y: number, half: number, colour: string): void => {
    paint(colour, cx - half + 4, y, half * 2 - 8, 1);
    paint(colour, cx - half + 2, y + 1, half * 2 - 4, 1);
    paint(colour, cx - half, y + 2, half * 2, 2);
    paint(colour, cx - half - 2, y + 1, 3, 2);
    paint(colour, cx + half - 1, y + 1, 3, 2);
  };
  const pine = (x: number, y: number): void => {
    paint('#4a2e1a', x + 3, y + 10, 2, 8);
    paint('#1f5a3a', x, y + 6, 8, 5);
    paint('#2a7a4a', x + 1, y + 2, 6, 5);
    paint('#2a7a4a', x + 2, y, 4, 3);
  };

  /** One of the three travellers, 8 px wide, standing on `feet`. `step` is 0 or 1 (legs). */
  const walker = (who: 'him' | 'her' | 'greg', x: number, feet: number, step: number): void => {
    const top = feet - 20;
    const shirt = who === 'him' ? '#22222a' : who === 'her' ? '#28386a' : '#8a7a3a';
    const legs = who === 'him' ? '#3a5a9a' : who === 'her' ? '#b89a6a' : '#4a4a3a';
    const skin = who === 'greg' ? '#e8b890' : '#f2c49b';
    // legs
    paint(legs, x + 1 - step, feet - 6, 3, 6);
    paint(legs, x + 4 + step, feet - 6, 3, 6);
    paint(OUTLINE, x + 1 - step, feet - 1, 3, 1);
    paint(OUTLINE, x + 4 + step, feet - 1, 3, 1);
    // body
    paint(OUTLINE, x - 1, top + 7, 10, 8);
    paint(shirt, x, top + 8, 8, 7);
    // head
    paint(OUTLINE, x, top - 1, 8, 9);
    paint(skin, x + 1, top + 1, 6, 6);
    paint(OUTLINE, x + 2, top + 3, 1, 2);
    paint(OUTLINE, x + 5, top + 3, 1, 2);
    if (who === 'him') {
      paint('#2a1a12', x + 1, top, 6, 2);
      paint('#101014', x + 1, top - 1, 6, 1); // sunglasses pushed up
      paint('#2a1a12', x + 2, top + 5, 4, 1); // the moustache
    } else if (who === 'her') {
      paint('#2a1a12', x, top, 8, 2);
      paint('#2a1a12', x, top + 2, 1, 4);
      paint('#2a1a12', x + 7, top + 2, 1, 4);
      paint('#2a1a12', x + 2, top - 3, 4, 3); // the bun
      paint('#b03a3a', x + 3, top + 6, 2, 1);
    } else {
      paint('#2a7a4a', x, top - 1, 8, 2); // guide's cap
      paint('#2a7a4a', x + 6, top + 1, 3, 1);
      paint(OUTLINE, x + 3, top + 6, 2, 1);
      paint('#5a4a2a', x - 2, top + 8, 2, 6); // backpack
      // the little tour flag
      paint('#c8b07a', x + 9, top - 6, 1, 16);
      paint('#d8343c', x + 10, top - 6, 6, 4);
      paint('#fff3dc', x + 12, top - 5, 2, 2);
    }
  };

  const walkers = (t: number, clock: number, still: boolean, feet = GROUND + 8): void => {
    // they walk in from the left, Greg in front, and stop to look
    const k = still ? 1 : Math.min(1, t / 1.6);
    const x = Math.round(-50 + k * 66);
    const step = k < 1 ? Math.floor(clock * 6) % 2 : 0;
    walker('her', x, feet, step);
    walker('him', x + 12, feet, k < 1 ? 1 - step : 0);
    walker('greg', x + 28, feet, step);
  };

  const ground = (colour: string, edge: string): void => {
    paint(colour, 0, GROUND, W, H - GROUND);
    paint(edge, 0, GROUND, W, 1);
  };

  const scenes: readonly ((t: number, clock: number, still: boolean) => void)[] = [
    // 0: the taxi
    (_t, clock, still) => {
      // a row of old townhouses going by
      const scroll = still ? 0 : Math.floor(clock * 30) % 32;
      for (let i = -1; i < 6; i++) {
        const x = i * 32 - scroll;
        paint('#6a4a34', x + 2, GROUND - 30, 28, 30);
        paint('#3a2a20', x + 5, GROUND - 16, 8, 16);
        paint('#f0d8a8', x + 17, GROUND - 22, 9, 8);
        roof(x + 16, GROUND - 34, 17, '#3a3440');
      }
      ground('#4a4a52', '#2e2e36');
      for (let i = 0; i < 6; i++)
        paint('#e8e8e8', ((i * 32 - scroll * 2 + 640) % 192) - 16, GROUND + 22, 14, 2);
      // the taxi, bobbing along
      const x = 52,
        y = GROUND - 6 + (still ? 0 : Math.floor(clock * 8) % 2);
      paint(OUTLINE, x - 1, y + 5, 58, 15);
      paint('#15151c', x, y + 6, 56, 13);
      paint(OUTLINE, x + 9, y - 5, 34, 11);
      paint('#15151c', x + 10, y - 4, 32, 10);
      paint('#bfe0f4', x + 12, y - 2, 13, 7);
      paint('#bfe0f4', x + 27, y - 2, 13, 7);
      paint('#ffd257', x + 22, y - 9, 8, 4); // the roof light
      paint('#d8343c', x + 24, y - 8, 4, 2);
      // heads in the windows: her and him in the back, Greg up front
      paint('#2a1a12', x + 14, y - 2, 4, 2);
      paint('#f2c49b', x + 14, y, 4, 4);
      paint('#2a1a12', x + 20, y - 1, 4, 1);
      paint('#f2c49b', x + 20, y, 4, 4);
      paint('#2a7a4a', x + 31, y - 1, 5, 2);
      paint('#e8b890', x + 31, y + 1, 4, 3);
      paint('#ffd257', x + 54, y + 8, 2, 3);
      paint('#d8343c', x, y + 8, 1, 3);
      for (const wx of [x + 8, x + 40]) {
        paint(OUTLINE, wx, y + 15, 9, 9);
        paint('#3a3a44', wx + 1, y + 16, 7, 7);
        paint('#9a9aa8', wx + 3, y + 18, 3, 3);
      }
      paint('#0b0a1a', 100, GROUND - 60, 50, 16);
      paint('#ffd257', 100, GROUND - 60, 50, 1);
      // the meter never sleeps: a row of green digits
      for (let i = 0; i < 4; i++) paint('#8fd14f', 105 + i * 10, GROUND - 54, 7, 7);
      for (let i = 0; i < 4; i++) paint('#0b0a1a', 107 + i * 10, GROUND - 52, 3, 3);
    },
    // 1: Ginkakuji, the Silver Pavilion
    (t, clock, still) => {
      for (let i = 0; i < 4; i++) pine(4 + i * 40 + (i % 2) * 6, GROUND - 26 - (i % 2) * 4);
      ground('#b8b08a', '#8a8468');
      const cx = 106;
      // lower storey
      paint('#3a2a20', cx - 22, GROUND - 22, 44, 22);
      paint('#f0e8d8', cx - 19, GROUND - 18, 12, 14);
      paint('#f0e8d8', cx - 4, GROUND - 18, 10, 14);
      paint('#f0e8d8', cx + 9, GROUND - 18, 10, 14);
      roof(cx, GROUND - 27, 28, '#4a4450');
      // upper storey
      paint('#3a2a20', cx - 13, GROUND - 42, 26, 15);
      paint('#f0e8d8', cx - 9, GROUND - 39, 5, 9);
      paint('#f0e8d8', cx - 2, GROUND - 39, 5, 9);
      paint('#f0e8d8', cx + 5, GROUND - 39, 5, 9);
      roof(cx, GROUND - 47, 18, '#4a4450');
      paint('#c8a03a', cx - 1, GROUND - 52, 3, 5); // the phoenix on top
      paint('#c8a03a', cx - 3, GROUND - 51, 7, 1);
      // the raked sand and its cone
      paint('#f4f0e0', 30, GROUND + 14, 100, 6);
      paint('#f4f0e0', 60, GROUND - 8, 12, 8);
      paint('#f4f0e0', 58, GROUND - 4, 16, 4);
      paint('#d8d0b8', 62, GROUND - 8, 8, 1);
      walkers(t, clock, still, GROUND + 12);
    },
    // 2: the Philosopher's Path
    (t, clock, still) => {
      paint('#5a7a5a', 0, GROUND - 14, W, 14); // the far bank
      for (let i = 0; i < 6; i++) {
        const x = 8 + i * 28;
        paint('#4a2e1a', x, GROUND - 34, 3, 34);
        paint('#4a2e1a', x - 6, GROUND - 38, 8, 2);
        paint('#4a2e1a', x + 2, GROUND - 44, 9, 2);
        paint('#4a2e1a', x - 3, GROUND - 48, 2, 10);
        paint('#4a2e1a', x + 9, GROUND - 50, 2, 8);
      }
      ground('#a89a84', '#7a6e5c');
      // the canal
      paint('#3a6a8a', 0, GROUND + 22, W, 16);
      paint('#6a5a4a', 0, GROUND + 20, W, 2);
      for (let i = 0; i < 8; i++) {
        const x = (i * 23 + (still ? 0 : Math.floor(clock * 6))) % W;
        paint('#9fd8ff', x, GROUND + 26 + (i % 3) * 3, 6, 1);
      }
      // stepping stones of the path, and the cat
      for (let i = 0; i < 9; i++) paint('#c8bca8', i * 19 + 2, GROUND + 9, 13, 3);
      paint(OUTLINE, 128, GROUND + 1, 9, 7);
      paint('#e8a04a', 129, GROUND + 2, 7, 5);
      paint('#e8a04a', 129, GROUND, 2, 2);
      paint('#e8a04a', 133, GROUND, 2, 2);
      paint('#e8a04a', 137, GROUND + 1 - (still ? 0 : Math.floor(clock * 2) % 2), 1, 5);
      walkers(t, clock, still);
    },
    // 3: Heian Shrine and its giant torii
    (t, clock, still) => {
      // the shrine hall behind
      paint('#d8482c', 66, GROUND - 22, 88, 22);
      paint('#f0e8d8', 72, GROUND - 16, 76, 12);
      for (let i = 0; i < 7; i++) paint('#d8482c', 76 + i * 11, GROUND - 16, 3, 16);
      roof(110, GROUND - 28, 48, '#2a7a5a');
      ground('#e8dcc0', '#b8ac90');
      // the torii, far too big for the picture
      paint(OUTLINE, 85, GROUND - 78, 12, 86);
      paint('#e8502c', 86, GROUND - 78, 10, 86);
      paint(OUTLINE, 127, GROUND - 78, 12, 86);
      paint('#e8502c', 128, GROUND - 78, 10, 86);
      paint(OUTLINE, 70, GROUND - 90, 84, 9);
      paint('#e8502c', 71, GROUND - 89, 82, 7);
      paint(OUTLINE, 66, GROUND - 93, 92, 4);
      paint('#2a1a18', 67, GROUND - 92, 90, 2);
      paint(OUTLINE, 80, GROUND - 70, 64, 6);
      paint('#e8502c', 81, GROUND - 69, 62, 4);
      paint('#c8a03a', 108, GROUND - 82, 8, 12);
      walkers(t, clock, still);
    },
    // 4: the Kyoto Museum of Crafts and Design
    (t, clock, still) => {
      paint('#8a8a96', 40, GROUND - 46, 116, 46);
      paint('#6a6a76', 40, GROUND - 46, 116, 3);
      for (let i = 0; i < 5; i++) {
        paint('#ffe8a8', 46 + i * 22, GROUND - 38, 16, 30);
        paint('#c8a868', 46 + i * 22, GROUND - 8, 16, 2);
      }
      // in the windows: a fan, a teapot, a lacquer bowl, a doll, a lantern
      paint('#d8343c', 50, GROUND - 26, 8, 5);
      paint('#d8343c', 52, GROUND - 21, 4, 3);
      paint('#4a7a6a', 71, GROUND - 22, 8, 6);
      paint('#4a7a6a', 79, GROUND - 21, 2, 2);
      paint('#1a1018', 93, GROUND - 20, 9, 4);
      paint('#d8343c', 94, GROUND - 19, 7, 2);
      paint('#f2c49b', 117, GROUND - 28, 4, 4);
      paint('#7d4bc8', 115, GROUND - 24, 8, 8);
      paint('#ff9a4a', 138, GROUND - 28, 6, 10);
      paint('#1a1018', 138, GROUND - 29, 6, 1);
      ground('#5a5666', '#3a3644');
      // a stern little sign
      paint('#f4f0e0', 22, GROUND - 14, 14, 10);
      paint('#d8343c', 24, GROUND - 12, 10, 2);
      paint('#d8343c', 24, GROUND - 8, 10, 2);
      paint('#4a2e1a', 28, GROUND - 4, 2, 6);
      walkers(t, clock, still);
    },
    // 5: Chion-in's great gate, at night
    (t, clock, still) => {
      for (let i = 0; i < 22; i++) paint('#fff3dc', (i * 53 + 11) % W, 66 + ((i * 31) % 40), 1, 1);
      const cx = 100;
      // stone steps
      for (let i = 0; i < 4; i++)
        paint(
          i % 2 === 0 ? '#5a5666' : '#4a4656',
          cx - 50 - i * 4,
          GROUND - 8 + i * 2,
          100 + i * 8,
          2,
        );
      // the gate: two storeys of dark timber
      paint('#2a120c', cx - 44, GROUND - 40, 88, 32);
      for (let i = 0; i < 6; i++) paint('#5a2418', cx - 42 + i * 16, GROUND - 40, 5, 32);
      paint('#0a0810', cx - 9, GROUND - 30, 18, 22);
      paint('#ffb347', cx - 24, GROUND - 28, 4, 7);
      paint('#ffb347', cx + 20, GROUND - 28, 4, 7);
      roof(cx, GROUND - 46, 54, '#3a3440');
      paint('#2a120c', cx - 34, GROUND - 62, 68, 16);
      for (let i = 0; i < 5; i++) paint('#5a2418', cx - 31 + i * 15, GROUND - 62, 4, 16);
      roof(cx, GROUND - 68, 44, '#3a3440');
      paint('#f4f4ff', cx - 30, GROUND - 68, 60, 1);
      paint('#f4f4ff', cx - 40, GROUND - 46, 80, 1);
      ground('#3d3848', '#f4f4ff');
      walkers(t, clock, still);
      // the monk, running out waving
      const k = still ? 1 : Math.min(1, Math.max(0, (t - 1.2) / 1.2));
      const mx = Math.round(cx - 5 - k * 14),
        hop = k < 1 || still ? 0 : Math.floor(clock * 4) % 2;
      paint(OUTLINE, mx, GROUND - 4 - hop, 11, 12);
      paint('#2b2b33', mx + 1, GROUND - 3 - hop, 9, 11);
      paint('#c8a03a', mx + 3, GROUND - 3 - hop, 2, 11);
      ctx.drawImage(monk, 0, 0, 14, 11, mx - 1, GROUND - 14 - hop, 14, 11);
      paint('#f2c49b', mx - 3, GROUND - 8 - hop * 3, 3, 2);
      paint('#ff7a6a', mx + 4, GROUND - 26, 2, 6);
      paint('#ff7a6a', mx + 4, GROUND - 18, 2, 2);
      // snow
      for (let i = 0; i < 30; i++) {
        const y = (i * 37 + (still ? 0 : clock * (8 + (i % 5)))) % H;
        paint('#f4f4ff', (i * 29 + 7) % W, Math.floor(y), 1, 1);
      }
    },
  ];

  paint(page.sky[0], 0, 0, W, GROUND - 40);
  paint(page.sky[1], 0, GROUND - 40, W, 40);
  scenes[index]?.(9, 0, true);
  return canvas.toDataURL('image/png');
}
