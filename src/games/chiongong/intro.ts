// chiongong: the opening cutscene, in the manner of Sakescade's: full-screen pictures with the
// words on top, a tap to turn the page. It tells the day as it went: Ariel and Arielle and Greg,
// their guide, take a short taxi to Ginkakuji and then walk his itinerary (the Philosopher's Path,
// Heian Shrine and its gardens, the Museum of Crafts & Design) as far as Chion-in and its great
// bell. The stops after Chion-in (Nene-no-michi, the Yasaka pagoda, Ninenzaka and Sannenzaka)
// wait for the ending. The pictures are painted in code here until the art sheets arrive.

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
    step: 'HIGASHIYAMA, KYOTO',
    name: 'THE TAXI',
    story:
      'Kyoto, with Greg for a guide. Ariel and Arielle take a short taxi with him to Ginkakuji to start the tour. The rest, Greg says, is entirely walkable, depending on fitness and on how the two of them want to travel. The fares are theirs.',
    sky: ['#6fb0e8', '#bfe0f4'],
    pan: [25, 75],
  },
  {
    step: 'HIGASHIYAMA, KYOTO',
    name: 'GINKAKUJI',
    story:
      'The Silver Pavilion stands over its pond, pines leaning in, moss on everything. They climb the path behind it and look back down over its roof, and over all of Kyoto.',
    sky: ['#5fa8e8', '#cfe6f2'],
    pan: [75, 25],
  },
  {
    step: 'HIGASHIYAMA, KYOTO',
    name: "PHILOSOPHER'S PATH",
    story:
      "South on foot along the canal, under the bare cherry trees of the Philosopher's Path. Entirely walkable, as promised.",
    sky: ['#8ab8e0', '#dfe8ec'],
    pan: [25, 75],
  },
  {
    step: 'OKAZAKI, KYOTO',
    name: 'HEIAN SHRINE',
    story:
      'Behind the shrine lie the gardens: a pond as still as a mirror and a covered bridge across it. Arielle crosses on the stepping stones. Two thumbs up.',
    sky: ['#9ab8d0', '#e0e6e8'],
    pan: [75, 25],
  },
  {
    step: 'OKAZAKI, KYOTO',
    name: 'CRAFTS & DESIGN',
    story:
      'A stop at the Kyoto Museum of Crafts & Design: fans, lacquer and ironwork, all of it made by hand.',
    sky: ['#a8b8c8', '#e0e4e8'],
    pan: [25, 75],
  },
  {
    step: 'CHION-IN, KYOTO',
    name: 'THE GATE',
    story:
      'Then Chion-in. Wide stone steps climb to a wooden gate so big that the people under it look like toys.',
    sky: ['#b8bcc4', '#dcdee2'],
    pan: [75, 25],
  },
  {
    step: 'CHION-IN, KYOTO',
    name: 'THE BELL',
    story:
      "Up the hill, in a house of its own, hangs the great bell: seventy tonnes of bronze, and a log on ropes to strike it. On New Year's Eve a crew of monks rings it 108 times to send the old year's bad luck away. This is how they pick the crew.",
    sky: ['#b8bcc4', '#dcdee2'],
    pan: [25, 75],
  },
];

const OUTLINE = '#1a1018';

/** Paints the picture for page `index` and returns it as a data URI. */
export function introPicture(index: number): string {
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
    const shirt = who === 'him' ? '#3a5a9a' : who === 'her' ? '#4a4e58' : '#8a7a3a';
    const legs = who === 'him' ? '#22222a' : who === 'her' ? '#2a3a6a' : '#4a4a3a';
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
      paint('#5a3a22', x + 1, top, 6, 2);
      paint('#5a3a22', x + 1, top + 5, 6, 2); // beard and moustache
      paint('#9a9aa2', x, top + 7, 8, 2); // the grey scarf
      paint('#15151c', x - 2, top + 8, 2, 6); // backpack
    } else if (who === 'her') {
      paint('#2a1a12', x, top, 8, 2);
      paint('#2a1a12', x, top + 2, 1, 4);
      paint('#2a1a12', x + 7, top + 2, 1, 4);
      paint('#101014', x + 1, top - 1, 6, 1); // sunglasses pushed up
      paint('#1a2444', x + 2, top + 7, 4, 1); // navy collar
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
    // 3: the gardens behind Heian Shrine: the pond, the covered bridge, the stepping stones
    () => {
      // far trees and hills
      paint('#3a6a4a', 0, GROUND - 30, W, 30);
      for (let i = 0; i < 9; i++) paint('#2a5a3a', i * 19 - 4, GROUND - 36 - (i % 3) * 3, 16, 10);
      // the covered bridge with its little tower
      paint('#3a2a20', 40, GROUND - 14, 80, 3);
      for (let i = 0; i < 9; i++) paint('#3a2a20', 42 + i * 9, GROUND - 11, 2, 9);
      roof(80, GROUND - 19, 42, '#5a5048');
      paint('#3a2a20', 74, GROUND - 26, 12, 7);
      roof(80, GROUND - 30, 10, '#5a5048');
      paint('#c8a03a', 79, GROUND - 34, 2, 4);
      // the pond, with the sky in it
      paint('#7a8a6a', 0, GROUND - 4, W, H - GROUND + 4);
      paint('#b8c8cc', 20, GROUND + 6, 120, 18);
      paint('#d8e0e0', 44, GROUND + 10, 60, 8);
      paint('#4a5a3a', 0, GROUND - 4, W, 2);
      // the hall on the right, and its reflection
      paint('#f0e8d8', 124, GROUND - 22, 36, 12);
      paint('#3a2a20', 124, GROUND - 10, 36, 6);
      roof(142, GROUND - 30, 24, '#5a5048');
      // stepping stones across the water
      for (let i = 0; i < 7; i++) {
        paint('#6a6a66', 14 + i * 20, GROUND + 30 - (i % 2) * 3, 12, 5);
        paint('#9a9a94', 14 + i * 20, GROUND + 30 - (i % 2) * 3, 12, 2);
      }
      // Arielle out on the stones, the other two on the bank
      walker('her', 76, GROUND + 30, 0);
      paint('#f2c49b', 73, GROUND + 14, 2, 2); // thumbs up
      paint('#f2c49b', 85, GROUND + 14, 2, 2);
      walker('him', 6, GROUND + 44, 0);
      walker('greg', 22, GROUND + 44, 0);
      paint('#5a6a3a', 0, GROUND + 44, 50, H - GROUND - 44);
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
    // 5: Chion-in's great gate, on a grey day
    (t, clock, still) => {
      const cx = 92;
      // bare trees either side
      for (const x of [14, 150]) {
        paint('#4a3a30', x, GROUND - 50, 3, 30);
        paint('#4a3a30', x - 8, GROUND - 54, 10, 2);
        paint('#4a3a30', x + 2, GROUND - 60, 10, 2);
      }
      // the gate: two storeys of dark timber
      paint('#2a1a14', cx - 56, GROUND - 52, 112, 30);
      for (let i = 0; i < 6; i++) paint('#5a3424', cx - 52 + i * 20, GROUND - 52, 6, 30);
      paint('#8a8e96', cx - 44, GROUND - 46, 14, 24);
      paint('#8a8e96', cx - 8, GROUND - 46, 16, 24);
      paint('#8a8e96', cx + 30, GROUND - 46, 14, 24);
      roof(cx, GROUND - 60, 70, '#2e2a36');
      paint('#2a1a14', cx - 46, GROUND - 80, 92, 20);
      for (let i = 0; i < 12; i++) paint('#d8d8d0', cx - 44 + i * 8, GROUND - 64, 2, 2);
      paint('#c8a03a', cx - 4, GROUND - 76, 8, 10);
      roof(cx, GROUND - 88, 60, '#2e2a36');
      // the wide stone steps, and people on them the size of toys
      for (let i = 0; i < 11; i++)
        paint(
          i % 2 === 0 ? '#8a8a8e' : '#6e6e74',
          cx - 60 - i,
          GROUND - 22 + i * 2,
          120 + i * 2,
          2,
        );
      for (const [x, y] of [
        [70, -18],
        [78, -14],
        [84, -16],
        [104, -10],
        [118, -6],
      ] as const) {
        paint('#1a1a22', x, GROUND + y, 2, 4);
        paint('#f2c49b', x, GROUND + y - 2, 2, 2);
      }
      ground('#9a9a9e', '#7a7a80');
      for (let i = 0; i < 8; i++) paint('#86868c', i * 22, GROUND + 14, 20, 1);
      walkers(t, clock, still, GROUND + 26);
    },
    // 6: the bell house up the hill
    (t, clock, still) => {
      // trees all round
      paint('#3a6a4a', 0, GROUND - 60, W, 60);
      for (let i = 0; i < 10; i++) paint('#2a5a3a', i * 17 - 4, GROUND - 70 - (i % 3) * 5, 16, 16);
      const cx = 96;
      // the bell, and the log hanging beside it
      paint(OUTLINE, cx - 15, GROUND - 46, 30, 34);
      paint('#4a5e4a', cx - 14, GROUND - 46, 28, 33);
      paint('#6a8266', cx - 14, GROUND - 46, 3, 33);
      paint('#33443a', cx + 10, GROUND - 46, 4, 33);
      for (const r of [10, 18, 28]) paint('#33443a', cx - 14, GROUND - 46 + r, 28, 1);
      for (let i = 0; i < 8; i++) paint('#6a8266', cx - 12 + i * 3, GROUND - 43, 2, 2);
      paint(OUTLINE, cx - 16, GROUND - 13, 32, 2);
      paint(OUTLINE, cx - 62, GROUND - 31, 46, 7);
      paint('#5a3a28', cx - 61, GROUND - 30, 44, 5);
      paint('#d8847a', cx - 61, GROUND - 30, 2, 5);
      paint('#e8e4d8', cx - 19, GROUND - 30, 3, 5);
      paint('#c8b07a', cx - 28, GROUND - 32, 5, 9); // the rope tied round it
      paint('#c8c8c8', cx - 50, GROUND - 58, 1, 27);
      paint('#c8c8c8', cx - 30, GROUND - 58, 1, 27);
      // the house: thick old posts, a beam, a heavy roof
      for (const x of [cx - 70, cx - 24, cx + 20, cx + 56]) {
        paint(OUTLINE, x - 1, GROUND - 60, 10, 62);
        paint('#7a5a44', x, GROUND - 60, 8, 62);
        paint('#9a7a5e', x, GROUND - 60, 2, 62);
      }
      paint(OUTLINE, cx - 76, GROUND - 62, 146, 8);
      paint('#7a5a44', cx - 75, GROUND - 61, 144, 6);
      roof(cx - 4, GROUND - 76, 84, '#2e2a36');
      paint('#2e2a36', cx - 78, GROUND - 72, 148, 10);
      ground('#c8a878', '#a88a60');
      paint('#b89a70', cx - 78, GROUND + 2, 150, 4);
      walkers(t, clock, still, GROUND + 28);
    },
  ];

  paint(page.sky[0], 0, 0, W, GROUND - 40);
  paint(page.sky[1], 0, GROUND - 40, W, 40);
  scenes[index]?.(9, 0, true);
  return canvas.toDataURL('image/png');
}
