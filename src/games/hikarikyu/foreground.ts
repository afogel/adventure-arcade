// The foreground: you are standing in the garden too, looking past what is nearest to you. Dark,
// wet boughs hang into the top of the picture and grass stands at your feet, between you and the
// light. They are only shapes against it. They sway a little in the rain, and slide a little
// against the scene as your finger moves, the way near things do when you lean to one side.
import { WORLD_H, WORLD_W, canvasOf, seeded } from './world';
import type { World } from './world';

/** What stands in front of each scene: a bough top left, a bough top right, and grass (0..1). */
const NEAR: readonly (readonly [boolean, boolean, number])[] = [
  [true, false, 0.55],
  [true, true, 1],
  [false, true, 0.9],
  [true, false, 0.6],
  [true, true, 0.5],
  [false, true, 0.8],
  [true, false, 0.7],
];
const INK = '#030308';
const INK_FAR = '#090a16';
const BOUGH_W = 170;
const BOUGH_H = 150;

interface Blade {
  x: number;
  tall: number;
  lean: number;
  phase: number;
  far: boolean;
}

export interface Foreground {
  update: (dt: number, lookX: number) => void;
  /** in front of scene `index`; `shown` 0..1 fades it */
  draw: (index: number) => void;
}

/** A bough reaching in from the top left corner: twigs, and leaves in small wet clusters. */
function bough(seed: number, colour: string, reach: number): HTMLCanvasElement {
  const [canvas, g] = canvasOf(BOUGH_W, BOUGH_H);
  const random = seeded(seed);
  g.fillStyle = colour;
  const leaf = (x: number, y: number, turn: number, size: number): void => {
    g.save();
    g.translate(Math.round(x), Math.round(y));
    g.rotate(turn);
    g.beginPath();
    g.ellipse(size * 0.7, 0, size, size * 0.38, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  const twig = (x0: number, y0: number, turn0: number, length: number, depth: number): void => {
    let x = x0;
    let y = y0;
    let turn = turn0;
    const thick = depth === 0 ? 4 : depth === 1 ? 2 : 1;
    for (let s = 0; s < length; s++) {
      x += Math.cos(turn);
      y += Math.sin(turn);
      // it wanders, and hangs a little lower the further out it goes
      turn += (random() - 0.5) * 0.14 + 0.006;
      const w = Math.max(1, Math.round(thick * (1 - (s / length) * 0.6)));
      g.fillRect(Math.round(x), Math.round(y), w, w);
      if (depth < 3 && s > 6 && random() < (depth === 0 ? 0.09 : 0.13)) {
        const side = random() < 0.5 ? -1 : 1;
        twig(
          x,
          y,
          turn + side * (0.45 + random() * 0.6),
          length * (0.3 + random() * 0.3),
          depth + 1,
        );
      }
      if (depth >= 1 && s % 4 === 0) {
        const side = (s / 4) % 2 === 0 ? -1 : 1;
        leaf(x, y, turn + side * (0.7 + random() * 0.5), 2.5 + random() * 2.5);
      }
    }
    // a spray of leaves at the tip
    for (let i = 0; i < 4; i++) leaf(x, y, turn + (i - 1.5) * 0.5, 3 + random() * 2.5);
  };
  twig(-4, 2 + random() * 6, 0.2, reach, 0);
  twig(-4, 30 + random() * 10, 0.5, reach * 0.5, 1);
  twig(16 + random() * 16, -4, 0.8, reach * 0.35, 1);
  return canvas;
}

export function foreground(world: World): Foreground {
  const { ctx } = world;
  const near = bough(811, INK, 84);
  const far = bough(977, INK_FAR, 70);
  const random = seeded(606);
  const blades: Blade[] = [];
  for (let i = 0; i < 74; i++) {
    // thick at the two bottom corners, thin and short across the middle, so the view stays open
    const u = random();
    const edge = Math.abs(u - 0.5) * 2;
    blades.push({
      x: u * (WORLD_W + 20) - 10,
      tall: 5 + edge * edge * 30 + random() * (6 + edge * 14),
      lean: (random() - 0.5) * 0.9,
      phase: random() * 20,
      far: random() < 0.4,
    });
  }
  /** the near things slide against the scene: eased, so it is never a jerk */
  let slide = 0;
  /** where each drop on the leaves is, and when it catches the light */
  const drops = Array.from({ length: 9 }, () => ({
    x: random(),
    y: random(),
    phase: random() * 30,
  }));

  const hang = (canvas: HTMLCanvasElement, right: boolean, depth: number, k: number): void => {
    const t = world.reduceMotion ? 0 : world.clock;
    // a slow nod in the rain, each bough out of step with the others
    const nod = Math.sin(t * 0.5 + k * 1.9) * 1.6 + Math.sin(t * 1.3 + k) * 0.6;
    const dx = Math.round(slide * depth + Math.sin(t * 0.33 + k * 2.4) * 1.2);
    const dy = Math.round(nod - 6 * (1 - depth / 9));
    ctx.save();
    if (right) {
      ctx.translate(WORLD_W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(canvas, dx, dy);
    } else ctx.drawImage(canvas, -dx, dy);
    ctx.restore();
  };

  return {
    update: (dt, lookX) => {
      const want = world.reduceMotion ? 0 : (lookX / WORLD_W - 0.5) * -1;
      slide += (want - slide) * (1 - Math.exp(-dt * 1.4));
    },
    draw: (index) => {
      const [left, right, grass] = NEAR[index % NEAR.length] ?? [false, false, 0];
      const t = world.reduceMotion ? 0 : world.clock;
      if (left) {
        hang(far, false, 5, 0);
        hang(near, false, 9, 1);
      }
      if (right) {
        hang(far, true, 5, 2);
        hang(near, true, 9, 3);
      }
      // rain caught on the leaves: a drop glints, now and then
      if (left || right) {
        for (const drop of drops) {
          const glint = Math.sin(t * 0.7 + drop.phase);
          if (glint < 0.86) continue;
          const side = drop.phase % 2 < 1 ? left : !right;
          const x = 6 + drop.x * 96;
          ctx.fillStyle = `rgba(226,232,255,${String(Math.round((glint - 0.86) * 500) / 100)})`;
          ctx.fillRect(Math.round(side ? x : WORLD_W - x), Math.round(10 + drop.y * 58), 1, 1);
        }
      }
      if (grass <= 0) return;
      for (const blade of blades) {
        const tall = blade.tall * grass;
        if (tall < 4) continue;
        const depth = blade.far ? 6 : 12;
        const x = blade.x + slide * depth;
        // every blade bends with the same slow gusts, a moment apart
        const bend =
          blade.lean * tall * 0.5 +
          Math.sin(t * 0.9 + blade.x * 0.05 + blade.phase * 0.2) * tall * 0.12 +
          Math.sin(t * 2.1 + blade.phase) * 0.8;
        ctx.strokeStyle = blade.far ? INK_FAR : INK;
        ctx.lineWidth = blade.far ? 1.5 : 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, WORLD_H + 2);
        ctx.quadraticCurveTo(x + bend * 0.2, WORLD_H - tall * 0.6, x + bend, WORLD_H - tall);
        ctx.stroke();
      }
    },
  };
}
