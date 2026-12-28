/**
 * Shokkenki! Ramen Machine-Builder Upgrades.
 * After beating each Tokyo ramen shop's Yen Tab, the player drafts 1 of 3 permanent
 * machine upgrades (buttons, toppings, or cabinet mods) to engineer a high-synergy build.
 */
import type { SymbolId } from './config';

export type UpgradeId =
  | 'double_shoyu'
  | 'hokkaido_butter'
  | 'yuzu_zest'
  | 'chili_overdrive'
  | 'soft_ajitama'
  | 'gyoza_platter'
  | 'nori_wrap'
  | 'menma_rush'
  | 'golden_printer'
  | 'clutch_hold'
  | 'kaedama_refill'
  | 'tama_bell'
  | 'broth_turbo'
  | 'chef_omakase';

export type UpgradeCategory = 'BROTH' | 'TOPPING' | 'MACHINE';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** Compact 4-6 char label shown on the 5-slot Installed Upgrades shelf. */
  shortTag: string;
  category: UpgradeCategory;
  icon: SymbolId;
  accent: string;
  /** Short 1-line description shown on the 3-card Draft screen. */
  desc: string;
  /** Tiny badge text shown when this upgrade triggers on the cabinet! */
  procTag: string;
  /** Optional extra button stock added to the shokkenki's reel pool when installed. */
  poolBoost?: readonly { symbol: SymbolId; weight: number }[];
}

export const UPGRADES: readonly UpgradeDef[] = [
  // --- BROTH BUILD-AROUNDS ---
  {
    id: 'double_shoyu',
    name: 'DOUBLE SHOYU',
    shortTag: 'SHOYU+',
    category: 'BROTH',
    icon: 'shoyu',
    accent: '#e08b3e',
    desc: 'Stock extra Shoyu; each Shoyu pays +¥120 per other Shoyu on board.',
    procTag: 'SHOYU STACK',
    poolBoost: [{ symbol: 'shoyu', weight: 14 }],
  },
  {
    id: 'hokkaido_butter',
    name: 'BUTTER CORN',
    shortTag: 'MISO+',
    category: 'BROTH',
    icon: 'miso',
    accent: '#f4c042',
    desc: 'Stock extra Miso; Miso wins pay 1.6x & boost nearby bowls +¥180.',
    procTag: 'BUTTER MELT',
    poolBoost: [{ symbol: 'miso', weight: 14 }],
  },
  {
    id: 'yuzu_zest',
    name: 'YUZU ZEST',
    shortTag: 'YUZU+',
    category: 'BROTH',
    icon: 'yuzu',
    accent: '#e8e05a',
    desc: 'Stock extra Yuzu; Yuzu wins charge all 3 bowls +12% & pay +¥220/bowl.',
    procTag: 'YUZU ZEST',
    poolBoost: [{ symbol: 'yuzu', weight: 14 }],
  },
  {
    id: 'chili_overdrive',
    name: 'CHILI OIL 2X',
    shortTag: 'CHILI',
    category: 'BROTH',
    icon: 'tantan',
    accent: '#f05044',
    desc: 'Stock extra Tantan; Tantan pays 2x and blasts +¥300 per cleared block.',
    procTag: 'CHILI BLAST',
    poolBoost: [{ symbol: 'tantan', weight: 14 }],
  },

  // --- TOPPING POSITIONAL SYNERGIES ---
  {
    id: 'soft_ajitama',
    name: 'SOFT AJITAMA',
    shortTag: 'EGG 2X',
    category: 'TOPPING',
    icon: 'egg',
    accent: '#f5a33b',
    desc: 'Stock extra Eggs; every Egg DOUBLES (2X) adjacent Ramen bowls!',
    procTag: 'EGG 2X!',
    poolBoost: [{ symbol: 'egg', weight: 12 }],
  },
  {
    id: 'gyoza_platter',
    name: 'GYOZA FEAST',
    shortTag: 'GYOZA+',
    category: 'TOPPING',
    icon: 'gyoza',
    accent: '#e8a25e',
    desc: 'Stock extra Gyoza; each Gyoza pays +¥110 per unique symbol on board!',
    procTag: 'GYOZA FEAST',
    poolBoost: [{ symbol: 'gyoza', weight: 12 }],
  },
  {
    id: 'nori_wrap',
    name: 'NORI WRAP',
    shortTag: 'NORI2X',
    category: 'TOPPING',
    icon: 'nori',
    accent: '#48c882',
    desc: 'Stock extra Nori; Nori wins RETRIGGER (2X) & boost chain +¥350!',
    procTag: 'NORI 2X!',
    poolBoost: [{ symbol: 'nori', weight: 12 }],
  },
  {
    id: 'menma_rush',
    name: 'MENMA RUSH',
    shortTag: 'MENMA+',
    category: 'TOPPING',
    icon: 'menma',
    accent: '#a2dc52',
    desc: 'Stock extra Menma; every Menma pays +¥160 per locked winning tile!',
    procTag: 'MENMA RUSH',
    poolBoost: [{ symbol: 'menma', weight: 12 }],
  },

  // --- SLOT MACHINE & ECONOMY ENGINES ---
  {
    id: 'golden_printer',
    name: 'GOLD PRINTER',
    shortTag: 'WILD3X',
    category: 'MACHINE',
    icon: 'ticket',
    accent: '#ffd84d',
    desc: 'More Golden Wilds! Every Wild pays +¥250 & stamps 3X instead of 2X.',
    procTag: 'GOLD PRINT',
    poolBoost: [{ symbol: 'ticket', weight: 9 }],
  },
  {
    id: 'clutch_hold',
    name: '3-REEL HOLD',
    shortTag: '3 HOLD',
    category: 'MACHINE',
    icon: 'ticket',
    accent: '#7dd3fc',
    desc: 'Upgrade cabinet to HOLD up to 3 reels at once! (+¥250 on 3-reel hold)',
    procTag: '3-REEL LOCK',
  },
  {
    id: 'kaedama_refill',
    name: 'KAEDAMA +2',
    shortTag: '+2PULL',
    category: 'MACHINE',
    icon: 'coin',
    accent: '#ffcf48',
    desc: '+2 extra PULLS at every shop & +¥450 tip per leftover pull!',
    procTag: 'KAEDAMA TIP',
  },
  {
    id: 'tama_bell',
    name: 'TAMA BELL',
    shortTag: 'TAMA2X',
    category: 'MACHINE',
    icon: 'orb',
    accent: '#ff6678',
    desc: 'Tama-chan charges 2X faster & Tama Toss pays +¥500 bonus Yen!',
    procTag: 'TAMA BONUS',
    poolBoost: [{ symbol: 'orb', weight: 4 }],
  },
  {
    id: 'broth_turbo',
    name: 'BROTH TURBO',
    shortTag: 'LINK+',
    category: 'MACHINE',
    icon: 'gem',
    accent: '#58b4ff',
    desc: 'Top bowls start at 55% each shop & Broth Link prizes pay 1.6X Yen!',
    procTag: 'BROTH 1.6X',
    poolBoost: [
      { symbol: 'gem', weight: 3 },
      { symbol: 'coin', weight: 3 },
    ],
  },
  {
    id: 'chef_omakase',
    name: 'OMAKASE x2',
    shortTag: 'CHAIN+',
    category: 'MACHINE',
    icon: 'shoyu',
    accent: '#f472b6',
    desc: 'Sticky-Win Respins gain +0.6x EXTRA multiplier per respin step!',
    procTag: 'OMAKASE!',
  },
];

export const UPGRADE_MAP: Readonly<Record<UpgradeId, UpgradeDef>> = Object.fromEntries(
  UPGRADES.map((u) => [u.id, u]),
) as Record<UpgradeId, UpgradeDef>;
