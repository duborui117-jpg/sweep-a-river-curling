// 12-Rink Meltwater Tour Campaign Generator:
// Produces exactly 12 rinks x 8 ends = 96 ends, and 12 x 8 x 16 = 1,536 deterministic river-bend states
// so the title law ("12 rinks · 96 ends · 1,536 river bends") is genuinely generated in code.
// Pure logic module (no DOM).

import { RULES_CONFIG } from './config.js';
import { createRng } from './rng.js';

// Original fictional curling clubs, cities, ice/meltwater properties, and rival skips.
const RINK_BLUEPRINTS = [
  {
    slug: 'harbor-pebble',
    name: 'HARBOR PEBBLE HALL',
    city: 'Halifax',
    region: 'Nova Scotia',
    elevationM: 28,
    iceTag: 'GENTLE MELT',
    iceSpeed: 0.94,
    curlStrength: 0.92,
    meltRate: 0.96,
    riverPullScale: 0.96,
    difficulty: 0.24,
    boardPrimary: '#112e45',
    boardAccent: '#e0ab43',
    iceTint: '#edf4f7',
    pennant: ['#112e45', '#cc2432', '#e8d7b2'],
    skip: {
      name: 'Callum MacLeod',
      title: 'Harbor Master',
      personality: 'architect',
      aggression: 0.36,
      accuracy: 0.58,
      sweepSkill: 0.56,
      guardBias: 0.56,
      motto: 'Carve a clean channel early and ride the meltwater all end.',
    },
  },
  {
    slug: 'pinecrest-barn',
    name: 'PINECREST TIMBER RINK',
    city: 'Thunder Bay',
    region: 'Ontario',
    elevationM: 185,
    iceTag: 'DEEP CHANNEL',
    iceSpeed: 1.04,
    curlStrength: 0.98,
    meltRate: 1.02,
    riverPullScale: 1.02,
    difficulty: 0.32,
    boardPrimary: '#163830',
    boardAccent: '#e0ab43',
    iceTint: '#eef4f1',
    pennant: ['#163830', '#e0ab43', '#f2e8d5'],
    skip: {
      name: 'Maren Solberg',
      title: 'River Tactician',
      personality: 'riverbuilder',
      aggression: 0.42,
      accuracy: 0.64,
      sweepSkill: 0.64,
      guardBias: 0.68,
      motto: 'Plant a guard and bend a deep blue S-curve straight around it.',
    },
  },
  {
    slug: 'thistle-bay',
    name: 'THISTLE BAY GRANITE',
    city: 'Inverness',
    region: 'Highlands',
    elevationM: 42,
    iceTag: 'SWINGING CURRENT',
    iceSpeed: 0.96,
    curlStrength: 1.14,
    meltRate: 1.04,
    riverPullScale: 1.08,
    difficulty: 0.40,
    boardPrimary: '#1f254a',
    boardAccent: '#e0a63a',
    iceTint: '#ebf2f7',
    pennant: ['#1f254a', '#b83b4d', '#e8d8b0'],
    skip: {
      name: 'Fiona Kerr',
      title: 'Highland Swinger',
      personality: 'surgeon',
      aggression: 0.48,
      accuracy: 0.70,
      sweepSkill: 0.70,
      guardBias: 0.54,
      motto: 'Dry ice barely turns — sweep a river bend and watch it hook home.',
    },
  },
  {
    slug: 'copper-kettle',
    name: 'COPPER KETTLE CLUB',
    city: 'Duluth',
    region: 'Minnesota',
    elevationM: 210,
    iceTag: 'FAST RAPIDS',
    iceSpeed: 0.88,
    curlStrength: 0.92,
    meltRate: 1.06,
    riverPullScale: 1.04,
    difficulty: 0.48,
    boardPrimary: '#42231e',
    boardAccent: '#e2a13b',
    iceTint: '#f0f3f5',
    pennant: ['#42231e', '#e2a13b', '#d5e0e5'],
    skip: {
      name: 'Garrett Halvorsen',
      title: 'Superior Striker',
      personality: 'brawler',
      aggression: 0.78,
      accuracy: 0.73,
      sweepSkill: 0.70,
      guardBias: 0.34,
      motto: 'Ride their own meltwater straight into a takeout and clear the house.',
    },
  },
  {
    slug: 'silver-birch',
    name: 'SILVER BIRCH PAVILION',
    city: 'Saskatoon',
    region: 'Saskatchewan',
    elevationM: 482,
    iceTag: 'CRISP THAW',
    iceSpeed: 0.92,
    curlStrength: 1.06,
    meltRate: 1.06,
    riverPullScale: 1.10,
    difficulty: 0.56,
    boardPrimary: '#133248',
    boardAccent: '#d69738',
    iceTint: '#ecf3f7',
    pennant: ['#133248', '#d69738', '#eef2f3'],
    skip: {
      name: 'Tessa Lindholm',
      title: 'Prairie Freeze Specialist',
      personality: 'surgeon',
      aggression: 0.54,
      accuracy: 0.77,
      sweepSkill: 0.76,
      guardBias: 0.58,
      motto: 'Use the last meter of river pull to freeze dead onto the button.',
    },
  },
  {
    slug: 'fjordhall-ice',
    name: 'FJORDHALL ICE ARENA',
    city: 'Tromsø',
    region: 'Norway',
    elevationM: 16,
    iceTag: 'FJORD CURRENT',
    iceSpeed: 0.95,
    curlStrength: 1.12,
    meltRate: 1.14,
    riverPullScale: 1.16,
    difficulty: 0.64,
    boardPrimary: '#0e2a40',
    boardAccent: '#58b8eb',
    iceTint: '#e7f2f8',
    pennant: ['#0e2a40', '#d6454d', '#b8deed'],
    skip: {
      name: 'Henrik Nygaard',
      title: 'Fjord Riverwright',
      personality: 'riverbuilder',
      aggression: 0.50,
      accuracy: 0.80,
      sweepSkill: 0.82,
      guardBias: 0.70,
      motto: 'Two competing rivers cross here — pick the wrong bank and drift wide.',
    },
  },
  {
    slug: 'alpine-chimney',
    name: 'ALPINE SPRING HALL',
    city: 'Gstaad',
    region: 'Switzerland',
    elevationM: 1050,
    iceTag: 'GLACIAL STREAM',
    iceSpeed: 0.86,
    curlStrength: 1.16,
    meltRate: 1.08,
    riverPullScale: 1.12,
    difficulty: 0.70,
    boardPrimary: '#301d2b',
    boardAccent: '#e2b14a',
    iceTint: '#eef4f8',
    pennant: ['#8c2332', '#f0eee8', '#1b354a'],
    skip: {
      name: 'Nadine Keller',
      title: 'Precision Hydrologist',
      personality: 'architect',
      aggression: 0.56,
      accuracy: 0.84,
      sweepSkill: 0.84,
      guardBias: 0.56,
      motto: 'Every millimeter of meltwater pull is measured before I leave the hack.',
    },
  },
  {
    slug: 'sapporo-lantern',
    name: 'LANTERN RIDGE RINK',
    city: 'Asahikawa',
    region: 'Hokkaido',
    elevationM: 112,
    iceTag: 'SILK MELT',
    iceSpeed: 0.90,
    curlStrength: 1.20,
    meltRate: 1.12,
    riverPullScale: 1.18,
    difficulty: 0.76,
    boardPrimary: '#16263c',
    boardAccent: '#df5b48',
    iceTint: '#ecf3f8',
    pennant: ['#16263c', '#df5b48', '#f2e8d4'],
    skip: {
      name: 'Kenji Morimoto',
      title: 'S-Bend Master',
      personality: 'gambler',
      aggression: 0.66,
      accuracy: 0.86,
      sweepSkill: 0.88,
      guardBias: 0.52,
      motto: 'Carve the first bend early, then let the tail current whip past the guards.',
    },
  },
  {
    slug: 'granite-foundry',
    name: 'GRANITE FOUNDRY FORUM',
    city: 'Aberdeen',
    region: 'Scotland',
    elevationM: 35,
    iceTag: 'TORRENT ICE',
    iceSpeed: 0.88,
    curlStrength: 1.10,
    meltRate: 1.10,
    riverPullScale: 1.14,
    difficulty: 0.82,
    boardPrimary: '#222d38',
    boardAccent: '#db9630',
    iceTint: '#eaf1f5',
    pennant: ['#222d38', '#c73a42', '#db9630'],
    skip: {
      name: 'Alistair Baird',
      title: 'Quarry Cannon',
      personality: 'brawler',
      aggression: 0.84,
      accuracy: 0.88,
      sweepSkill: 0.84,
      guardBias: 0.42,
      motto: 'High-speed granite riding a curved river clears doubles nobody expects.',
    },
  },
  {
    slug: 'boreal-vault',
    name: 'BOREAL CASCADE ARENA',
    city: 'Oulu',
    region: 'Finland',
    elevationM: 14,
    iceTag: 'DEEP MEANDER',
    iceSpeed: 0.94,
    curlStrength: 1.16,
    meltRate: 1.16,
    riverPullScale: 1.22,
    difficulty: 0.88,
    boardPrimary: '#0d2940',
    boardAccent: '#e2b546',
    iceTint: '#e6f2f8',
    pennant: ['#0d2940', '#f2f5f7', '#4bb3e8'],
    skip: {
      name: 'Ilona Väisänen',
      title: 'Meander Queen',
      personality: 'riverbuilder',
      aggression: 0.60,
      accuracy: 0.90,
      sweepSkill: 0.90,
      guardBias: 0.70,
      motto: 'By stone ten the ice is a river delta — read the currents or wash out.',
    },
  },
  {
    slug: 'glacier-crest',
    name: 'GLACIER CREST COLISEUM',
    city: 'Banff',
    region: 'Alberta',
    elevationM: 1383,
    iceTag: 'RAZOR STREAM',
    iceSpeed: 0.84,
    curlStrength: 1.22,
    meltRate: 1.14,
    riverPullScale: 1.20,
    difficulty: 0.93,
    boardPrimary: '#122f44',
    boardAccent: '#e0aa3a',
    iceTint: '#eaf3f8',
    pennant: ['#a82834', '#e0aa3a', '#122f44'],
    skip: {
      name: 'Declan Tremblay',
      title: 'Summit Champion',
      personality: 'icemaster',
      aggression: 0.72,
      accuracy: 0.93,
      sweepSkill: 0.93,
      guardBias: 0.58,
      motto: 'Keen altitude ice plus meltwater pull means zero room for a lazy line.',
    },
  },
  {
    slug: 'svalbard-crown',
    name: 'MELTWATER GRAND PAVILION',
    city: 'Longyearbyen',
    region: 'Svalbard',
    elevationM: 24,
    iceTag: 'GRAND CURRENT',
    iceSpeed: 0.86,
    curlStrength: 1.20,
    meltRate: 1.18,
    riverPullScale: 1.25,
    difficulty: 0.98,
    boardPrimary: '#0b2033',
    boardAccent: '#eab949',
    iceTint: '#e6f1f8',
    pennant: ['#0b2033', '#d93242', '#eab949'],
    skip: {
      name: 'Sigrid Lindkvist',
      title: 'Current Sovereign',
      personality: 'icemaster',
      aggression: 0.76,
      accuracy: 0.96,
      sweepSkill: 0.95,
      guardBias: 0.64,
      motto: 'Twelve rinks led to this sheet. Carve the winning river or yield the crown.',
    },
  },
];

const END_TITLES = [
  'Fresh Pebble Opener',
  'First Melt Channels',
  'Cross-Current Midgame',
  'First-Half Hammer',
  'Deep Meander Surge',
  'Twin River Showdown',
  'Championship Setup',
  'Final Hammer Current',
];

const BEND_ARCHETYPES = ['s-meander', 'inside-hook', 'bank-sweep', 'pin-sluice'];

export function generateCampaign(masterSeed = 20261228) {
  const rng = createRng(masterSeed);
  const rinks = [];
  const allEnds = [];
  const riverBendTable = [];

  for (let r = 0; r < RINK_BLUEPRINTS.length; r++) {
    const bp = RINK_BLUEPRINTS[r];
    const rinkRng = rng.fork(`rink-${r}-${bp.slug}`);
    const rinkEnds = [];

    for (let e = 0; e < RULES_CONFIG.ENDS_PER_MATCH; e++) {
      const endRng = rinkRng.fork(`end-${e}`);
      const endIndexGlobal = r * RULES_CONFIG.ENDS_PER_MATCH + e;

      // Subtle end-to-end pebble wear & meltwater responsiveness shifts keep every end dynamic.
      const pebbleWear = Number((0.97 + e * 0.008 + endRng.range(-0.02, 0.02)).toFixed(3));
      const curlShift = Number((1.0 + endRng.range(-0.04, 0.04)).toFixed(3));
      const meltHumidity = Number((0.96 + e * 0.012 + endRng.range(-0.02, 0.03)).toFixed(3));

      const riverBends = [];
      for (let t = 0; t < RULES_CONFIG.THROWS_PER_END; t++) {
        const bendIndex = endIndexGlobal * RULES_CONFIG.THROWS_PER_END + t;
        const bendRng = endRng.fork(`bend-${t}`);
        const meltMod = Number(bendRng.range(0.95, 1.07).toFixed(3));
        const bendBias = Number(bendRng.range(-0.18, 0.18).toFixed(3));
        const entry = {
          bendIndex,
          rinkIndex: r,
          endIndex: e,
          throwIndex: t,
          meltMod,
          bendBias,
          archetype: bendRng.pick(BEND_ARCHETYPES),
          grainSeed: bendRng.int(1000, 999999),
        };
        riverBends.push(entry);
        riverBendTable.push(entry);
      }

      const endObj = {
        globalIndex: endIndexGlobal,
        rinkIndex: r,
        endNumber: e + 1,
        title: END_TITLES[e],
        pebbleWear,
        curlShift,
        meltHumidity,
        riverBends,
      };
      rinkEnds.push(endObj);
      allEnds.push(endObj);
    }

    rinks.push({
      id: r,
      number: r + 1,
      ...bp,
      seed: rinkRng.int(1, 999999),
      ends: rinkEnds,
    });
  }

  return {
    rinks,
    allEnds,
    riverBendTable,
    stats: {
      rinkCount: rinks.length,
      endCount: allEnds.length,
      riverBendCount: riverBendTable.length,
    },
  };
}

export const CAMPAIGN = generateCampaign(20261228);

export function getRink(index) {
  const i = Math.max(0, Math.min(CAMPAIGN.rinks.length - 1, Math.floor(index)));
  return CAMPAIGN.rinks[i];
}

export function getEndProfile(rinkIndex, endNumber) {
  const rink = getRink(rinkIndex);
  const idx = Math.max(0, Math.min(rink.ends.length - 1, endNumber - 1));
  return rink.ends[idx];
}
