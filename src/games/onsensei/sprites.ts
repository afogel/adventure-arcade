/** The small sprites drawn from rows of letters: the monkey, the attendant, props, the ladies, the dumpling. */
import { need, context2d } from '../engine/dom';

/* small procedural sprites: solid fills, and the dark ink outline is added all round automatically.
   Each character of a row is a palette key; '.' is empty. `open`: no ink under the bottom row (the waterline). */
function makeSprite(
  rows: readonly string[],
  palette: Record<string, string>,
  open = false,
): HTMLCanvasElement {
  const height = rows.length;
  const width = need(rows[0], 'sprite row').length;
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = (width + 2) * 4;
  spriteCanvas.height = (height + 2) * 4;
  const spriteContext = context2d(spriteCanvas);
  function cellAt(column: number, row: number): string | undefined {
    return row >= 0 && row < height && column >= 0 && column < width
      ? rows[row]?.[column]
      : undefined;
  }
  function filled(column: number, row: number): boolean {
    const cell = cellAt(column, row);
    return cell !== undefined && cell !== '.';
  }
  for (let row = -1; row <= height; row++)
    for (let column = -1; column <= width; column++) {
      let colour: string | undefined;
      const cell = cellAt(column, row);
      if (cell !== undefined && cell !== '.') colour = palette[cell];
      else if (
        (filled(column - 1, row) ||
          filled(column + 1, row) ||
          filled(column, row - 1) ||
          filled(column, row + 1)) &&
        !(open && row >= height)
      )
        colour = '#1a1020'; // open: no ink under the waterline
      if (colour !== undefined) {
        spriteContext.fillStyle = colour;
        spriteContext.fillRect((column + 1) * 4, (row + 1) * 4, 4, 4);
      }
    }
  return spriteCanvas;
}
const MONKEY_PALETTE = {
  f: '#a8927c',
  F: '#6e5a4a',
  r: '#f0607a',
  R: '#b03048',
  k: '#1a1020',
  w: '#fff6e6',
};
const ATTENDANT_PALETTE = {
  h: '#2a1a22',
  W: '#fff6e6',
  s: '#f2c8a0',
  k: '#1a1020',
  m: '#d06070',
  b: '#3a4ea8',
  w: '#fff6e6',
  r: '#e03a3a',
  d: '#2a2440',
  t: '#a06a34',
};
const ATTENDANT_ROWS = [
  '...hhhh...',
  '..hhhhhh..',
  '.WWWWWWWW.',
  '.hssssssh.',
  '.hskssksh.',
  '.hssssssh.',
  '..ssmmss..',
  '...ssss...',
  '..wbbbbw..',
  '.bbwbbwbb.',
  'bbbbwwbbbb',
  'bbbbbbbbbb',
  'sbbrrrrbbs',
  'sbbrrrrbbs',
  '.bbbbbbbb.',
  '.bbbbbbbb.',
  '.bbbbbbbb.',
  '..dd..dd..',
  '..dd..dd..',
  '.ttt..ttt.',
];
const MONKEY_BODY = [
  '..ffffff......',
  '.ffffffff.....',
  'ffFrrrrFff....',
  'ffrkrrkrff....',
  'ffrrrrrrff....',
  '.ffrRRrff...f.',
  '..ffffff....f.',
  '.ffffffffffff.',
  'ffffffffffff..',
  'fFffffffffF...',
];
export const SPRITES = {
  monkeySit: makeSprite(
    [
      '...ffffff...',
      '..ffffffff..',
      '.ffFrrrrFff.',
      '.ffrkrrkrff.',
      'fffrrrrrrfff',
      'fffrrRRrrfff',
      '.fffrrrrfff.',
      '..ffffffff..',
      '.ffffffffff.',
    ],
    MONKEY_PALETTE,
    true,
  ),
  monkeyStepA: makeSprite(MONKEY_BODY.concat(['.ff.....ff....', '.FF.....FF....']), MONKEY_PALETTE),
  monkeyStepB: makeSprite(MONKEY_BODY.concat(['..ff...ff.....', '..FF...FF.....']), MONKEY_PALETTE),
  attendant: makeSprite(ATTENDANT_ROWS, ATTENDANT_PALETTE),
  attendantHappy: makeSprite(
    ATTENDANT_ROWS.slice(0, 4).concat(['.hkksskkh.'], ATTENDANT_ROWS.slice(5)),
    ATTENDANT_PALETTE,
  ),
  milk: makeSprite(['.bbb.', '.www.', '.www.', 'wwwww', 'wpppw', 'wpppw', 'wwwww', 'wwwww'], {
    b: '#4aa3ff',
    w: '#f4f8ff',
    p: '#ff9ab8',
  }),
  crate: makeSprite(['ooooooooooo', 'oOOOOOOOOOo', 'ooooooooooo'], { o: '#b07a44', O: '#7a4a20' }),
  towel: makeSprite(['wwwwwwwwww', 'llllllllll', 'wwwwwwwwww'], { w: '#fff6e6', l: '#7fc8ff' }),
  bucket: makeSprite(
    ['ooooooooo', 'OOOOOOOOO', 'ooooooooo', '.ooooooo.', '.OOOOOOO.', '.ooooooo.'],
    {
      o: '#b07a44',
      O: '#7a4a20',
    },
  ),
};

/* the two massage ladies as stand-in sprites: 12x22, A with a grey bun, B with a white cap and
   glasses; both in white uniforms with a pale blue apron tie */
export type LadyPose = 'stand' | 'bow' | 'knead' | 'laugh';
const LADY_PALETTE = {
  g: '#cfcbd6',
  G: '#a8a2b4',
  C: '#ffffff',
  s: '#f2c8a0',
  k: '#1a1020',
  r: '#f49a9a',
  m: '#b04050',
  W: '#fbf8f2',
  w: '#d6dbe6',
  c: '#a8c8e8',
  b: '#6a5a50',
  o: '#5a4a6a',
};
const LADY_BODY = [
  '..WWWWWWWW..',
  '.WWWwWWwWWW.',
  'WWWWWwwWWWWW',
  'WWWWWWWWWWWW',
  'sWWWWWWWWWWs',
  'sWWccccccWWs',
  '.WWWWWWWWWW.',
  '.WWWwWWwWWW.',
  '.WWWWWWWWWW.',
  '..ss....ss..',
  '..bb....bb..',
];
function ladyRows(capped: boolean, pose: LadyPose): string[] {
  const hairTop = capped
    ? ['............', '...CCCCCC...', '..CCCCCCCC..', '.CCCCCCCCCC.']
    : ['....gggg....', '...gGGGGg...', '..gggggggg..', '.gggggggggg.'];
  const eyes = capped ? '.gokossokog.' : '.gskksskksg.';
  if (pose === 'bow')
    return [
      '............',
      '............',
      '............',
      ...hairTop.slice(capped ? 1 : 0, 4),
      ...(capped ? ['.gggggggggg.'] : []),
      '.gggggggggg.',
      '.gggggggggg.',
      eyes,
      '.WWssmmssWW.',
      'WWWWWWWWWWWW',
      'WWWWWwwWWWWW',
      'WWWWWWWWWWWW',
      'WWWccccccWWW',
      '.WWWWssWWWW.',
      '.WWWWssWWWW.',
      '.WWWWWWWWWW.',
      '.WWWwWWwWWW.',
      '.WWWWWWWWWW.',
      '..ss....ss..',
      '..bb....bb..',
    ];
  const laughing = pose === 'laugh';
  const body = LADY_BODY.map((row, index) =>
    pose === 'knead' && (index === 4 || index === 5) ? '.' + row.slice(1, 11) + '.' : row,
  );
  return [
    ...hairTop,
    '.ggssssssgg.',
    '.gssssssssg.',
    laughing && !capped ? '.gsk.ss.ksg.' : eyes,
    '.gsrssssrsg.',
    laughing ? '..ssmmmmss..' : '..ssmssmss..',
    laughing ? '...smmmms...' : '...ssmmss...',
    '....ssss....',
    ...body,
  ];
}
export const LADY_SPRITES = {
  a: {
    stand: makeSprite(ladyRows(false, 'stand'), LADY_PALETTE),
    bow: makeSprite(ladyRows(false, 'bow'), LADY_PALETTE),
    knead: makeSprite(ladyRows(false, 'knead'), LADY_PALETTE),
    laugh: makeSprite(ladyRows(false, 'laugh'), LADY_PALETTE),
  },
  b: {
    stand: makeSprite(ladyRows(true, 'stand'), LADY_PALETTE),
    bow: makeSprite(ladyRows(true, 'bow'), LADY_PALETTE),
    knead: makeSprite(ladyRows(true, 'knead'), LADY_PALETTE),
    laugh: makeSprite(ladyRows(true, 'laugh'), LADY_PALETTE),
  },
} satisfies Record<'a' | 'b', Record<LadyPose, HTMLCanvasElement>>;
const DUMPLING_PALETTE = {
  W: '#fff6e6', // the dough
  w: '#ecdcc0', // its shaded underside
  p: '#d8c29c', // the pleats
  k: '#1a1020', // eyes and mouth
  r: '#ff9aa8', // blush
  m: '#6a3a1c', // his moustache
  g: '#2a2440', // his sunglasses
  G: '#8a8ab8', // their shine
};
const DUMPLING_TOP = [
  '..........W..........',
  '.........WpW.........',
  '.......WWpWpWW.......',
  '....WWgGgggggGgWW....',
  '...WWWgggWpWgggWWW...',
  '..WWWWpWWWpWWWpWWWW..',
  '.WWWWWWWWWWWWWWWWWWW.',
];
const DUMPLING_BOTTOM = [
  'WWWrrWWmmmWmmmWWrrWWW',
  'WWWrrWmmWWWWWmmWrrWWW',
  'wWWWWWWWWWkWWWWWWWWWw',
  'wwWWWWWWWWWWWWWWWWWww',
  '.wwwWWWWWWWWWWWWWwww.',
  '..wwwwwwwwwwwwwwwww..',
];
export const DUMPLING = {
  // eyes shut in bliss (^ ^)
  happy: makeSprite(
    DUMPLING_TOP.concat(['.WWWWWkWWWWWWWkWWWWW.', '.WWWWkWkWWWWWkWkWWWW.'], DUMPLING_BOTTOM),
    DUMPLING_PALETTE,
  ),
  // just after the poof: dazed (- -)
  dazed: makeSprite(
    DUMPLING_TOP.concat(['.WWWWWWWWWWWWWWWWWWW.', '.WWWWkkkWWWWWkkkWWWW.'], DUMPLING_BOTTOM),
    DUMPLING_PALETTE,
  ),
  // in the air: eyes wide (o o)
  hop: makeSprite(
    DUMPLING_TOP.concat(['.WWWWWkWWWWWWWkWWWWW.', '.WWWWWkWWWWWWWkWWWWW.'], DUMPLING_BOTTOM),
    DUMPLING_PALETTE,
  ),
};
