/** What rides the belt in Kaiten Chomp, and its pictures: small sprites painted from rows of letters. */
import { context2d } from '../engine/dom';

/** The four plain sushi she eats and craves. */
export type SushiType = 'salmon' | 'ebi' | 'tamago' | 'maki';

/** Everything that can ride the belt: plain sushi, gold sushi, wasabi, wasabi hidden in a nigiri, tea. */
export type FoodType = SushiType | 'gold' | 'sneak' | 'wasabi' | 'tea';

/** Rows of palette letters, one letter per pixel. */
type SpriteRows = readonly string[];

/** Palette letter -> colour. */
type Palette = Readonly<Record<string, string>>;

/** A canvas painted from rows of palette letters ('.' or an unknown letter is transparent). */
function sprite(rows: SpriteRows, palette: Palette): HTMLCanvasElement {
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = rows[0]?.length ?? 0;
  spriteCanvas.height = rows.length;
  const spriteContext = context2d(spriteCanvas);
  for (const [rowIndex, row] of rows.entries())
    for (let column = 0; column < row.length; column++) {
      const letter = row.charAt(column);
      const colour = palette[letter];
      if (letter === '.' || colour === undefined || colour === '') continue;
      spriteContext.fillStyle = colour;
      spriteContext.fillRect(column, rowIndex, 1, 1);
    }
  return spriteCanvas;
}

// Sushi: salmon nigiri, shrimp (ebi) nigiri with its red fan tail, tamago with a nori belt,
// cut maki roll. SNEAK is salmon with a line of wasabi under the fish.
const SALMON: SpriteRows = [
  '....OOOOOOOOO...',
  '..OOoOOOoOOOoOO.',
  '.OOoOOOoOOOoOOOO',
  'OOoOOOoOOOoOOOOd',
  '.dddddddddddddd.',
  '.WWWWWWWWWWWWWW.',
  'WWWwWWWWWwWWWWWW',
  'WWWWWWwWWWWWwWWW',
  'wWWWWWWWWWWWWWWw',
  '.wwwwwwwwwwwwww.',
];
const SNEAK: SpriteRows = [
  '....OOOOOOOOO...',
  '..OOoOOOoOOOoOO.',
  '.OOoOOOoOOOoOOOO',
  'OOoOOOoOOOoOOOOd',
  '.gGGgGGGgGGGgGg.',
  '.WWWWWWWWWWWWWW.',
  'WWWwWWWWWwWWWWWW',
  'WWWWWWwWWWWWwWWW',
  'wWWWWWWWWWWWWWWw',
  '.wwwwwwwwwwwwww.',
];
const EBI: SpriteRows = [
  '..............RR',
  '...PPPPPPPPP.RRr',
  '.PPRPPRPPRPPRRR.',
  'PPRPPRPPRPPRRRr.',
  'PpRppRppRppRr...',
  '.WWWWWWWWWWWWW..',
  'WWWwWWWWWwWWWWW.',
  'WWWWWWwWWWWWwWW.',
  'wWWWWWWWWWWWWWw.',
  '.wwwwwwwwwwwww..',
];
const TAMAGO: SpriteRows = [
  '..YYYYYNNYYYYY..',
  '.YYYYYYNNYYYYYY.',
  '.YyyyyyNNyyyyyY.',
  '.YYYYYYNNYYYYYY.',
  '.yyyyyyNNyyyyyy.',
  '.WWWWWWNNWWWWWW.',
  'WWWwWWWNNWWWwWWW',
  'WWWWWwWNNWwWWWWW',
  'wWWWWWWNNWWWWWWw',
  '.wwwwwwNNwwwwww.',
];
const MAKI: SpriteRows = [
  '....NNNNNN....',
  '..NNWWWWWWNN..',
  '.NWWWWWWWWWWN.',
  '.NWWWwWWWWWWN.',
  'NWWWWPPPGWWWWN',
  'NWWWPPPPGGWWWN',
  'NWWWPPPPGGWwWN',
  'NWWWWPPGGWWWWN',
  '.NWWWWWWWWWWN.',
  '.NWWwWWWWWWWN.',
  '..NNWWWWWWNN..',
  '....NNNNNN....',
];
const WASABI: SpriteRows = [
  '....gggg....',
  '...gGGGGg...',
  '..gGGGGGGg..',
  '.gGGEGGEGGg.',
  '.gGGEGGEGGg.',
  'gGGGGGGGGGGg',
  'gGGGddddGGGg',
  'gGGGGGGGGGGg',
  '.gggggggggg.',
];
const TEA: SpriteRows = [
  '.s..s...',
  '..s..s..',
  'cCCCCCCc',
  'CTTTTTTC',
  'CCCCCCCC',
  'CCCwwCCC',
  '.CCCCCC.',
  '..cccc..',
];
/** The rice colours every nigiri shares, plus its own. */
function withRice(colours: Palette): Palette {
  return { W: '#fff6e6', w: '#d9cdb8', ...colours };
}
export const FOOD: Readonly<Record<FoodType, HTMLCanvasElement>> = {
  salmon: sprite(SALMON, withRice({ O: '#ff7a45', o: '#ffd0b0', d: '#d9552a' })),
  ebi: sprite(EBI, withRice({ P: '#ffe6d6', p: '#f5c0a8', R: '#ff5a3c', r: '#c8321e' })),
  tamago: sprite(TAMAGO, withRice({ Y: '#ffd84a', y: '#e8a820', N: '#1e2b24' })),
  maki: sprite(MAKI, withRice({ N: '#1e2b24', G: '#6fc04a', P: '#ff6a70' })),
  gold: sprite(SALMON, withRice({ O: '#ffd84a', o: '#fff8c0', d: '#c79a20' })),
  sneak: sprite(
    SNEAK,
    withRice({ O: '#ff7a45', o: '#ffd0b0', d: '#d9552a', g: '#4c9a2a', G: '#8fd14f' }),
  ),
  wasabi: sprite(WASABI, { g: '#4c9a2a', G: '#8fd14f', E: '#1a1020', d: '#2f6a1a' }),
  tea: sprite(TEA, { s: '#ffffff', C: '#4aa3ff', c: '#2b6fb8', T: '#8fd14f', w: '#fff6e6' }),
};
export const SUSHI: readonly [SushiType, ...SushiType[]] = ['salmon', 'ebi', 'tamago', 'maki'];
