/**
 * Canvas renderer for Murakeep! (368x270 logical world drawn at SCALE=2 -> 736x540).
 * Draws the Flow Geiyo Islands sea-chart, sea-route network, 10-knot currents,
 * 8 interactive islands with forts/districts/traits, stationed suigun fleets,
 * animated season resolution vessels/firebombs, threat forecast, and brass compass.
 */
import {
  CAST_IMG,
  CHART_IMG,
  CIV_IMG,
  COUNCIL_IMG,
  DISTRICTS_IMG,
  DOCTRINES_IMG,
  SHIPS_IMG,
  TOWERS_IMG,
} from './assets.js';
import {
  DISTRICTS,
  FLEET_ORDERS,
  ISLAND_TRAITS,
  ISLANDS,
  WORLD_H,
  WORLD_W,
  type LaneId,
} from './config';
import {
  getAdvisorTip,
  isIslandReachable,
  projectSeason,
  sampleLane,
  type FleetUnit,
  type GameState,
  type IslandState,
  type VisualVessel,
} from './rules';
import { img } from '../engine/draw';

const chartImg = img(CHART_IMG);
const towersImg = img(TOWERS_IMG);
const shipsImg = img(SHIPS_IMG);
const civImg = img(CIV_IMG);
const castImg = img(CAST_IMG);
const councilImg = img(COUNCIL_IMG);
const districtsImg = img(DISTRICTS_IMG);
const doctrinesImg = img(DOCTRINES_IMG);

const CELL = 64;

export interface ArtRefs {
  readonly towers: HTMLImageElement;
  readonly ships: HTMLImageElement;
  readonly civ: HTMLImageElement;
  readonly cast: HTMLImageElement;
  readonly council: HTMLImageElement;
  readonly councilSrc: string;
  readonly districts: HTMLImageElement;
  readonly doctrines: HTMLImageElement;
}

export const ART_REFS: ArtRefs = {
  towers: towersImg,
  ships: shipsImg,
  civ: civImg,
  cast: castImg,
  council: councilImg,
  councilSrc: COUNCIL_IMG,
  districts: districtsImg,
  doctrines: doctrinesImg,
};

function drawSeaRoutes(ctx: CanvasRenderingContext2D, state: GameState): void {
  ctx.save();
  ctx.setLineDash([3, 4]);
  ctx.lineWidth = 1;
  const drawn = new Set<string>();
  for (const a of ISLANDS) {
    const stateA = state.islands.find((i) => i.id === a.id);
    for (const bId of a.neighbors) {
      const key = a.id < bId ? `${String(a.id)}-${String(bId)}` : `${String(bId)}-${String(a.id)}`;
      if (drawn.has(key)) continue;
      drawn.add(key);
      const b = ISLANDS.find((i) => i.id === bId);
      const stateB = state.islands.find((i) => i.id === bId);
      if (!b || !stateA || !stateB) continue;
      const bothOwned = stateA.owner === 'player' && stateB.owner === 'player';
      const eitherOwned = stateA.owner === 'player' || stateB.owner === 'player';
      const isTradeCorridor =
        bothOwned &&
        ((stateA.district === 'sekisho' && stateB.district === 'entrepot') ||
          (stateA.district === 'entrepot' && stateB.district === 'sekisho'));
      const isArmedYard =
        bothOwned &&
        ((stateA.district === 'shipyard' && stateB.district === 'arsenal') ||
          (stateA.district === 'arsenal' && stateB.district === 'shipyard'));
      if (isTradeCorridor) {
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(255, 210, 87, 0.92)';
      } else if (isArmedYard) {
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = 'rgba(93, 242, 255, 0.9)';
      } else {
        ctx.lineWidth = 1;
        ctx.strokeStyle = bothOwned
          ? 'rgba(255, 210, 87, 0.5)'
          : eitherOwned
            ? 'rgba(255, 244, 222, 0.34)'
            : 'rgba(200, 232, 245, 0.16)';
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTidalCurrents(ctx: CanvasRenderingContext2D, state: GameState): void {
  const lanes: readonly LaneId[] = ['north', 'mid', 'south'];
  const dir = state.tidePhase === 'ebb' ? -1 : 1;
  const speed = state.phase === 'resolving' ? 0.24 : state.tidePhase === 'slack' ? 0.04 : 0.11;
  const threatLane = state.currentEvent.threatLane;

  ctx.save();
  ctx.lineCap = 'round';
  for (let l = 0; l < lanes.length; l++) {
    const lane = lanes[l];
    if (!lane) continue;
    const isThreat = lane === threatLane;
    ctx.strokeStyle = isThreat
      ? 'rgba(255, 118, 98, 0.65)'
      : state.tidePhase === 'ebb'
        ? 'rgba(126, 228, 255, 0.45)'
        : 'rgba(255, 243, 196, 0.38)';
    ctx.lineWidth = isThreat ? 1.5 : 1.1;

    const count = lane === 'mid' ? 5 : 7;
    for (let i = 0; i < count; i++) {
      const raw = (i / count + state.elapsed * speed * dir + l * 0.17) % 1;
      const t = raw < 0 ? raw + 1 : raw;
      const pt = sampleLane(lane, t);
      const ang = Math.atan2(pt.dy * dir, pt.dx * dir);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(ang);
      if (state.tidePhase === 'slack' && !isThreat) {
        ctx.beginPath();
        ctx.moveTo(-3.5, 0);
        ctx.quadraticCurveTo(0, -1.8, 3.5, 0);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-3.5, -2.6);
        ctx.lineTo(2, 0);
        ctx.lineTo(-3.5, 2.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawIslandStructure(
  ctx: CanvasRenderingContext2D,
  isl: IslandState,
  x: number,
  y: number,
): void {
  if (isl.owner === 'neutral') return;
  if (isl.owner === 'rival') {
    if (towersImg.complete && towersImg.naturalWidth > 0) {
      ctx.drawImage(towersImg, 0, 0, CELL, CELL, x - 14, y - 24, 28, 28);
    }
    return;
  }

  // Player-owned island: render Fort Keep + District structure!
  const hasDistrict = isl.district !== 'none';
  if (isl.fortLevel === 3 && civImg.complete && civImg.naturalWidth > 0) {
    // Grand Lv3 Sea-Castle Keep!
    const kx = hasDistrict ? x - 6 : x;
    ctx.drawImage(civImg, 0, 0, CELL, CELL, kx - 18, y - 29, 36, 36);
  } else if (!hasDistrict && towersImg.complete && towersImg.naturalWidth > 0) {
    const size = isl.fortLevel >= 2 ? 32 : 28;
    ctx.drawImage(towersImg, 0, 0, CELL, CELL, x - size / 2, y - size + 5, size, size);
  }

  if (hasDistrict) {
    const dx = isl.fortLevel === 3 ? x + 10 : x;
    const dy = isl.fortLevel === 3 ? y + 3 : y;
    const size = isl.fortLevel === 3 ? 24 : 32;
    if (isl.district === 'entrepot') {
      if (civImg.complete && civImg.naturalWidth > 0) {
        ctx.drawImage(civImg, CELL, 0, CELL, CELL, dx - size / 2, dy - size + 5, size, size);
      }
    } else if (towersImg.complete && towersImg.naturalWidth > 0) {
      const idx = isl.district === 'sekisho' ? 3 : isl.district === 'shipyard' ? 2 : 1;
      ctx.drawImage(towersImg, idx * CELL, 0, CELL, CELL, dx - size / 2, dy - size + 5, size, size);
    }
  }
}

function drawIslands(ctx: CanvasRenderingContext2D, state: GameState): void {
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 4.5);
  const tip = getAdvisorTip(state);

  for (const def of ISLANDS) {
    const isl = state.islands.find((i) => i.id === def.id);
    if (!isl) continue;
    const selected = state.selectedIslandId === def.id;
    const reachable = isl.owner !== 'player' && isIslandReachable(state, def.id);
    const advised = tip.targetIslandId === def.id;

    ctx.save();
    // Pulsing Sid Meier Advisor beacon on recommended first move
    if (advised) {
      ctx.strokeStyle = `rgba(255, 210, 87, ${String(0.45 + pulse * 0.5)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(def.x, def.y + 2, 21 + pulse * 4, 14 + pulse * 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Territory ring
    ctx.beginPath();
    ctx.ellipse(def.x, def.y + 2, selected ? 20 : 16, selected ? 13 : 10, 0, 0, Math.PI * 2);
    if (isl.owner === 'player') {
      ctx.fillStyle = selected ? 'rgba(255, 210, 87, 0.28)' : 'rgba(212, 56, 44, 0.2)';
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd257' : '#e85a4f';
      ctx.lineWidth = selected ? 2 : 1.25;
      ctx.stroke();
    } else if (isl.owner === 'rival') {
      ctx.fillStyle = 'rgba(130, 32, 68, 0.34)';
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd257' : '#ff6d62';
      ctx.lineWidth = selected ? 2 : 1.3;
      ctx.stroke();
    } else {
      ctx.fillStyle = selected
        ? 'rgba(255, 210, 87, 0.28)'
        : reachable
          ? `rgba(93, 242, 255, ${String(0.14 + pulse * 0.16)})`
          : 'rgba(16, 28, 36, 0.42)';
      ctx.fill();
      ctx.strokeStyle =
        selected || advised ? '#ffd257' : reachable ? '#5df2ff' : 'rgba(216, 177, 106, 0.55)';
      ctx.lineWidth = selected || advised ? 2 : 1.1;
      ctx.stroke();
    }

    // Draw structure or neutral claimable marker
    if (isl.owner === 'neutral') {
      ctx.fillStyle = selected || reachable ? '#ffd257' : '#d8b16a';
      ctx.fillRect(def.x - 4, def.y + 1, 8, 2);
      ctx.fillRect(def.x - 1, def.y - 2, 2, 8);
    } else {
      drawIslandStructure(ctx, isl, def.x, def.y);
    }

    // Island label pill + trait dot
    const label = def.name.split(' ')[0] ?? def.name;
    ctx.font = 'bold 6.5px system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(32, textW + 14);
    const pillX = def.x - pillW / 2;
    const pillY = def.y + 10;

    ctx.fillStyle =
      isl.owner === 'player'
        ? 'rgba(34, 18, 12, 0.9)'
        : isl.owner === 'rival'
          ? 'rgba(66, 14, 28, 0.92)'
          : 'rgba(16, 26, 36, 0.86)';
    ctx.fillRect(pillX, pillY, pillW, 9);
    ctx.strokeStyle = selected
      ? '#ffd257'
      : isl.owner === 'player'
        ? '#d4382c'
        : isl.owner === 'rival'
          ? '#ff6d62'
          : '#6b4b2a';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(pillX, pillY, pillW, 9);

    // Trait color dot on left of pill
    ctx.fillStyle = ISLAND_TRAITS[isl.trait].color;
    ctx.fillRect(pillX + 2, pillY + 2.5, 4, 4);

    // Island name
    ctx.fillStyle = '#fff4de';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + 8, pillY + 4.8);

    // Fort Lv badge or Rival power badge at top-right of island
    if (isl.owner === 'player') {
      const bx = def.x + 12;
      const by = def.y - 16;
      ctx.fillStyle = '#d4382c';
      ctx.fillRect(bx - 6, by - 4.5, 13, 8.5);
      ctx.strokeStyle = '#ffd257';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(bx - 6, by - 4.5, 13, 8.5);
      ctx.fillStyle = '#fff4de';
      ctx.textAlign = 'center';
      ctx.font = 'bold 5.5px monospace';
      ctx.fillText(`F${String(isl.fortLevel)}`, bx + 0.5, by);
      if (isl.district !== 'none') {
        const dc = DISTRICTS[isl.district].color;
        ctx.fillStyle = dc;
        ctx.fillRect(bx - 6, by + 4.5, 13, 2.5);
      }
    } else if (isl.owner === 'rival') {
      const bx = def.x + 12;
      const by = def.y - 14;
      ctx.fillStyle = '#781428';
      ctx.fillRect(bx - 8, by - 4.5, 16, 8.5);
      ctx.strokeStyle = '#ff6d62';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(bx - 8, by - 4.5, 16, 8.5);
      ctx.fillStyle = '#ffd257';
      ctx.textAlign = 'center';
      ctx.font = 'bold 5.5px monospace';
      ctx.fillText(`P${String(isl.rivalPower)}`, bx, by);
    }

    ctx.restore();
  }
}

function drawShipSprite(
  ctx: CanvasRenderingContext2D,
  kind: 'kohaya' | 'sekibune' | 'atakebune' | 'merchant' | 'carrack' | 'raider' | 'ironclad',
  x: number,
  y: number,
  size: number,
  flipX: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (flipX) ctx.scale(-1, 1);
  if (kind === 'sekibune' || kind === 'carrack') {
    if (civImg.complete && civImg.naturalWidth > 0) {
      const idx = kind === 'sekibune' ? 2 : 3;
      ctx.drawImage(civImg, idx * CELL, 0, CELL, CELL, -size / 2, -size * 0.58, size, size);
    }
  } else if (shipsImg.complete && shipsImg.naturalWidth > 0) {
    const idx = kind === 'kohaya' ? 0 : kind === 'merchant' ? 1 : kind === 'ironclad' ? 3 : 2;
    ctx.drawImage(shipsImg, idx * CELL, 0, CELL, CELL, -size / 2, -size * 0.55, size, size);
  }
  ctx.restore();
}

function drawStationedFleets(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (state.phase === 'resolving') return;
  const byIsland = new Map<number, FleetUnit[]>();
  for (const fl of state.fleets) {
    const list = byIsland.get(fl.islandId) ?? [];
    list.push(fl);
    byIsland.set(fl.islandId, list);
  }

  for (const [islId, list] of byIsland.entries()) {
    const def = ISLANDS.find((i) => i.id === islId);
    if (!def) continue;
    list.forEach((fl, idx) => {
      const angle = -Math.PI * 0.72 + idx * 0.65;
      const bob = Math.sin(state.elapsed * 3.4 + fl.id * 1.3) * 1.4;
      const fx = def.x + Math.cos(angle) * 23;
      const fy = def.y + Math.sin(angle) * 15 + bob;
      const size = fl.kind === 'atakebune' ? 26 : fl.kind === 'sekibune' ? 23 : 20;

      // Wake ripple
      ctx.save();
      ctx.fillStyle = 'rgba(20, 48, 68, 0.55)';
      ctx.beginPath();
      ctx.ellipse(fx, fy + 4, size * 0.34, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      drawShipSprite(ctx, fl.kind, fx, fy, size, fx > 190);

      // Order color badge dot
      const orderColor = FLEET_ORDERS[fl.order].color;
      ctx.fillStyle = '#180e08';
      ctx.beginPath();
      ctx.arc(fx + 7, fy - 7, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = orderColor;
      ctx.beginPath();
      ctx.arc(fx + 7, fy - 7, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // HP bar if damaged
      if (fl.hp < fl.maxHp) {
        ctx.fillStyle = '#1b0d08';
        ctx.fillRect(fx - 7, fy - 12, 14, 2.5);
        ctx.fillStyle = '#ff6d62';
        ctx.fillRect(fx - 7, fy - 12, 14 * (fl.hp / Math.max(1, fl.maxHp)), 2.5);
      }
      // Veteran star pips (vector gold diamonds, +2P each)
      if (fl.veterancy > 0) {
        const starsY = fl.hp < fl.maxHp ? fy - 16 : fy - 12;
        const gap = 5.5;
        const startX = fx - ((fl.veterancy - 1) * gap) / 2;
        for (let s = 0; s < fl.veterancy; s++) {
          const sx = startX + s * gap;
          ctx.fillStyle = '#180e08';
          ctx.beginPath();
          ctx.moveTo(sx + 0.5, starsY - 2.5);
          ctx.lineTo(sx + 3, starsY + 0.5);
          ctx.lineTo(sx + 0.5, starsY + 3.5);
          ctx.lineTo(sx - 2, starsY + 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffd257';
          ctx.beginPath();
          ctx.moveTo(sx, starsY - 3);
          ctx.lineTo(sx + 2.5, starsY);
          ctx.lineTo(sx, starsY + 3);
          ctx.lineTo(sx - 2.5, starsY);
          ctx.closePath();
          ctx.fill();
        }
      }
      // Contextual SLACK tide half-cost repair badge (pure ASCII for deterministic rendering)
      if (fl.hp < fl.maxHp && state.tidePhase === 'slack') {
        ctx.fillStyle = 'rgba(13, 36, 48, 0.9)';
        ctx.fillRect(fx - 13, fy + 5, 26, 8);
        ctx.strokeStyle = '#5df2ff';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(fx - 13, fy + 5, 26, 8);
        ctx.font = 'bold 5.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#5df2ff';
        ctx.fillText('FIX 1/2', fx, fy + 9.2);
      }
      ctx.restore();
    });
  }
}

function drawResolutionVessels(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (state.phase !== 'resolving') return;
  const alive: VisualVessel[] = state.vessels
    .filter((v) => v.alive && state.resolveTimer >= v.startAt)
    .sort((a, b) => a.y - b.y);

  for (const v of alive) {
    const bob = Math.sin(state.elapsed * 6 + v.x * 0.15) * 1.4;
    const size =
      v.sprite === 'ironclad' || v.sprite === 'atakebune' || v.sprite === 'carrack'
        ? 30
        : v.sprite === 'kohaya'
          ? 22
          : 26;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 34, 48, 0.5)';
    ctx.beginPath();
    ctx.ellipse(v.x, v.y + 5, size * 0.36, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    drawShipSprite(ctx, v.sprite, v.x, v.y + bob, size, v.vx < -0.15);
    ctx.restore();
  }

  for (const s of state.shots) {
    const x = s.startX + (s.targetX - s.startX) * s.t;
    const arc = s.kind === 'horoku' ? Math.sin(s.t * Math.PI) * 26 : 0;
    const y = s.startY + (s.targetY - s.startY) * s.t - arc;
    ctx.save();
    if (s.kind === 'horoku') {
      ctx.fillStyle = '#3c1e0e';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd257';
      ctx.beginPath();
      ctx.arc(x + 1.2, y - 1.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#fff4de';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s.startX, s.startY);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawFxAndPopups(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const fx of state.fx) {
    const p = Math.min(1, fx.age / fx.duration);
    const alpha = 1 - p;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (fx.kind === 'boom') {
      const r = fx.radius * (0.4 + p * 0.8);
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = fx.kind === 'conch' ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.radius * (0.3 + p * 0.85), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.font = 'bold 7.5px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of state.popups) {
    const alpha = Math.max(0, 1 - p.age / p.duration);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#0e0704';
    ctx.fillText(p.text, p.x + 1, p.y + 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.restore();
}

function drawThreatHudAndCompass(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  hideThreatBox: boolean,
): void {
  const proj = projectSeason(state);

  // Bottom-left Threat & Strait Forecast pill (hidden while #island-sheet is open!)
  if (!hideThreatBox) {
    ctx.save();
    const px = 7;
    const py = WORLD_H - 25;
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const threatLabel = `${proj.threatLane.toUpperCase()} ${proj.ironcladThreat ? 'IRONCLAD' : 'RAID'} ${String(proj.raidPower)} vs DEF ${String(proj.laneDefense)}`;
    const pw = Math.ceil(ctx.measureText(threatLabel).width) + 12;
    const ph = 18;
    ctx.fillStyle = 'rgba(22, 13, 8, 0.9)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = proj.raidSafe ? '#8fd14f' : '#ff6d62';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = proj.raidSafe ? '#a7ec6a' : '#ff8c82';
    ctx.fillText(threatLabel, px + 6, py + 9.5);
    ctx.restore();
  }

  // Bottom-right Brass Tidal Compass
  const cx = WORLD_W - 22;
  const cy = WORLD_H - 22;
  const r = 14;
  ctx.save();
  ctx.fillStyle = 'rgba(22, 14, 8, 0.88)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d8b16a';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const needleAngle =
    state.tidePhase === 'flood' ? 0 : state.tidePhase === 'ebb' ? Math.PI : -Math.PI / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(needleAngle);
  ctx.fillStyle = state.tidePhase === 'ebb' ? '#5df2ff' : '#ffd257';
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-4, -3);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#fff4de';
  ctx.font = 'bold 6px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(state.tidePhase.toUpperCase(), cx, cy - r - 4);
  ctx.restore();
}

function drawRivalPresenceShips(ctx: CanvasRenderingContext2D, state: GameState): void {
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 3.8);
  if (state.factions.oda.standing <= -15) {
    const ox = 112 + Math.sin(state.elapsed * 0.9) * 8;
    const oy = 68 + Math.cos(state.elapsed * 1.4) * 2.5;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 95, 87, ${String(0.45 + pulse * 0.45)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(ox, oy + 2, 16 + pulse * 3, 7 + pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawShipSprite(ctx, 'atakebune', ox, oy, 24, false);
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#180e08';
    ctx.fillText('! ODA', ox + 0.5, oy - 13.5);
    ctx.fillStyle = '#ff9c94';
    ctx.fillText('! ODA', ox, oy - 14);
    ctx.restore();
  }
  if (state.factions.otomo.standing >= 25 || state.galleonGamble) {
    const gx = 246 + Math.sin(state.elapsed * 0.8 + 1.2) * 10;
    const gy = 204 + Math.cos(state.elapsed * 1.2) * 2.2;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 210, 87, ${String(0.5 + pulse * 0.4)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(gx, gy + 2, 17 + pulse * 3, 7 + pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawShipSprite(ctx, 'sekibune', gx, gy, 24, true);
    const shipLabel = state.galleonGamble ? 'GALLEON' : 'OTOMO';
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#180e08';
    ctx.fillText(shipLabel, gx + 0.5, gy - 13.5);
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(shipLabel, gx, gy - 14);
    ctx.restore();
  }
}

function drawTimingBadges(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (state.phase === 'resolving') return;
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 4.5);
  ctx.save();
  ctx.font = 'bold 5.5px monospace';
  ctx.textAlign = 'center';
  if (state.rivalClaimTargetId !== null) {
    const rDef = ISLANDS.find((i) => i.id === state.rivalClaimTargetId);
    const rIsl = state.islands.find((i) => i.id === state.rivalClaimTargetId);
    if (rDef && rIsl?.owner === 'neutral') {
      const by = rDef.y - 26 - pulse * 1.8;
      ctx.fillStyle = 'rgba(48, 12, 12, 0.92)';
      ctx.fillRect(rDef.x - 20, by - 5, 40, 9.5);
      ctx.strokeStyle = '#ff5f57';
      ctx.lineWidth = 1;
      ctx.strokeRect(rDef.x - 20, by - 5, 40, 9.5);
      ctx.fillStyle = '#ff9c94';
      ctx.fillText('RIVAL NEXT', rDef.x, by + 2);
    }
  }
  if (state.tidePhase === 'ebb') {
    for (const def of ISLANDS) {
      const isl = state.islands.find((i) => i.id === def.id);
      if (isl?.owner !== 'rival') continue;
      const by = def.y - 25 - pulse * 1.6;
      ctx.fillStyle = 'rgba(13, 36, 48, 0.9)';
      ctx.fillRect(def.x - 17, by - 5, 34, 9.5);
      ctx.strokeStyle = '#5df2ff';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(def.x - 17, by - 5, 34, 9.5);
      ctx.fillStyle = '#5df2ff';
      ctx.fillText('EBB +25%', def.x, by + 2);
    }
  }
  ctx.restore();
}

export function drawWorld(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  hideThreatBox = false,
): void {
  if (chartImg.complete && chartImg.naturalWidth > 0) {
    ctx.drawImage(chartImg, 0, 0, WORLD_W, WORLD_H);
  } else {
    ctx.fillStyle = '#124664';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  drawSeaRoutes(ctx, state);
  drawTidalCurrents(ctx, state);
  drawIslands(ctx, state);
  drawTimingBadges(ctx, state);
  drawStationedFleets(ctx, state);
  drawRivalPresenceShips(ctx, state);
  drawResolutionVessels(ctx, state);
  drawFxAndPopups(ctx, state);
  drawThreatHudAndCompass(ctx, state, hideThreatBox);
}
