// The 12-rink meltwater tour.
//
// The title law promises 12 rinks, 96 ends, and 1,536 river bends, so
// this module genuinely generates all of them: every rink carries its
// 8 ends, and every end carries one bend record per throw (16), each
// with its own seeded melt modifier, bend bias, archetype, and grain
// seed. Generation is fully deterministic from the master seed — the
// same tour on every load, for every player.
//
// Rink identity (venue, ice character, rival skip) is authored data in
// the table below; per-end and per-throw variation is derived from
// forked RNG streams so adding a rink never reshuffles the others.

import { RULES_CONFIG } from './config.js';
import { createRng } from './rng.js';

// One row per rink:
// [slug, name, city, region, elevationM, iceTag,
//  iceSpeed, curlStrength, meltRate, riverPullScale, difficulty,
//  boardPrimary, boardAccent, iceTint, pennant[3],
//  skip: [name, title, personality, aggression, accuracy,
//         sweepSkill, guardBias, motto]]
const RINK_ROWS = [
  ['harbor-pebble', 'HARBOR PEBBLE HALL', 'Halifax', 'Nova Scotia', 28, 'GENTLE MELT',
    0.94, 0.92, 0.96, 0.96, 0.24, '#112e45', '#e0ab43', '#edf4f7',
    ['#112e45', '#cc2432', '#e8d7b2'],
    ['Callum MacLeod', 'Harbor Master', 'architect', 0.36, 0.58, 0.56, 0.56,
      'Carve a clean channel early and ride the meltwater all end.']],
  ['pinecrest-barn', 'PINECREST TIMBER RINK', 'Thunder Bay', 'Ontario', 185, 'DEEP CHANNEL',
    1.04, 0.98, 1.02, 1.02, 0.32, '#163830', '#e0ab43', '#eef4f1',
    ['#163830', '#e0ab43', '#f2e8d5'],
    ['Maren Solberg', 'River Tactician', 'riverbuilder', 0.42, 0.64, 0.64, 0.68,
      'Plant a guard and bend a deep blue S-curve straight around it.']],
  ['thistle-bay', 'THISTLE BAY GRANITE', 'Inverness', 'Highlands', 42, 'SWINGING CURRENT',
    0.96, 1.14, 1.04, 1.08, 0.40, '#1f254a', '#e0a63a', '#ebf2f7',
    ['#1f254a', '#b83b4d', '#e8d8b0'],
    ['Fiona Kerr', 'Highland Swinger', 'surgeon', 0.48, 0.70, 0.70, 0.54,
      'Dry ice barely turns — sweep a river bend and watch it hook home.']],
  ['copper-kettle', 'COPPER KETTLE CLUB', 'Duluth', 'Minnesota', 210, 'FAST RAPIDS',
    0.88, 0.92, 1.06, 1.04, 0.48, '#42231e', '#e2a13b', '#f0f3f5',
    ['#42231e', '#e2a13b', '#d5e0e5'],
    ['Garrett Halvorsen', 'Superior Striker', 'brawler', 0.78, 0.73, 0.70, 0.34,
      'Ride their own meltwater straight into a takeout and clear the house.']],
  ['silver-birch', 'SILVER BIRCH PAVILION', 'Saskatoon', 'Saskatchewan', 482, 'CRISP THAW',
    0.92, 1.06, 1.06, 1.10, 0.56, '#133248', '#d69738', '#ecf3f7',
    ['#133248', '#d69738', '#eef2f3'],
    ['Tessa Lindholm', 'Prairie Freeze Specialist', 'surgeon', 0.54, 0.77, 0.76, 0.58,
      'Use the last meter of river pull to freeze dead onto the button.']],
  ['fjordhall-ice', 'FJORDHALL ICE ARENA', 'Tromsø', 'Norway', 16, 'FJORD CURRENT',
    0.95, 1.12, 1.14, 1.16, 0.64, '#0e2a40', '#58b8eb', '#e7f2f8',
    ['#0e2a40', '#d6454d', '#b8deed'],
    ['Henrik Nygaard', 'Fjord Riverwright', 'riverbuilder', 0.50, 0.80, 0.82, 0.70,
      'Two competing rivers cross here — pick the wrong bank and drift wide.']],
  ['alpine-chimney', 'ALPINE SPRING HALL', 'Gstaad', 'Switzerland', 1050, 'GLACIAL STREAM',
    0.86, 1.16, 1.08, 1.12, 0.70, '#301d2b', '#e2b14a', '#eef4f8',
    ['#8c2332', '#f0eee8', '#1b354a'],
    ['Nadine Keller', 'Precision Hydrologist', 'architect', 0.56, 0.84, 0.84, 0.56,
      'Every millimeter of meltwater pull is measured before I leave the hack.']],
  ['sapporo-lantern', 'LANTERN RIDGE RINK', 'Asahikawa', 'Hokkaido', 112, 'SILK MELT',
    0.90, 1.20, 1.12, 1.18, 0.76, '#16263c', '#df5b48', '#ecf3f8',
    ['#16263c', '#df5b48', '#f2e8d4'],
    ['Kenji Morimoto', 'S-Bend Master', 'gambler', 0.66, 0.86, 0.88, 0.52,
      'Carve the first bend early, then let the tail current whip past the guards.']],
  ['granite-foundry', 'GRANITE FOUNDRY FORUM', 'Aberdeen', 'Scotland', 35, 'TORRENT ICE',
    0.88, 1.10, 1.10, 1.14, 0.82, '#222d38', '#db9630', '#eaf1f5',
    ['#222d38', '#c73a42', '#db9630'],
    ['Alistair Baird', 'Quarry Cannon', 'brawler', 0.84, 0.88, 0.84, 0.42,
      'High-speed granite riding a curved river clears doubles nobody expects.']],
  ['boreal-vault', 'BOREAL CASCADE ARENA', 'Oulu', 'Finland', 14, 'DEEP MEANDER',
    0.94, 1.16, 1.16, 1.22, 0.88, '#0d2940', '#e2b546', '#e6f2f8',
    ['#0d2940', '#f2f5f7', '#4bb3e8'],
    ['Ilona Väisänen', 'Meander Queen', 'riverbuilder', 0.60, 0.90, 0.90, 0.70,
      'By stone ten the ice is a river delta — read the currents or wash out.']],
  ['glacier-crest', 'GLACIER CREST COLISEUM', 'Banff', 'Alberta', 1383, 'RAZOR STREAM',
    0.84, 1.22, 1.14, 1.20, 0.93, '#122f44', '#e0aa3a', '#eaf3f8',
    ['#a82834', '#e0aa3a', '#122f44'],
    ['Declan Tremblay', 'Summit Champion', 'icemaster', 0.72, 0.93, 0.93, 0.58,
      'Keen altitude ice plus meltwater pull means zero room for a lazy line.']],
  ['svalbard-crown', 'MELTWATER GRAND PAVILION', 'Longyearbyen', 'Svalbard', 24, 'GRAND CURRENT',
    0.86, 1.20, 1.18, 1.25, 0.98, '#0b2033', '#eab949', '#e6f1f8',
    ['#0b2033', '#d93242', '#eab949'],
    ['Sigrid Lindkvist', 'Current Sovereign', 'icemaster', 0.76, 0.96, 0.95, 0.64,
      'Twelve rinks led to this sheet. Carve the winning river or yield the crown.']],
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

/** Expand one compact table row into the named rink blueprint. */
function blueprintFromRow(row) {
  const [
    slug, name, city, region, elevationM, iceTag,
    iceSpeed, curlStrength, meltRate, riverPullScale, difficulty,
    boardPrimary, boardAccent, iceTint, pennant, skipRow,
  ] = row;
  const [skipName, title, personality, aggression, accuracy,
    sweepSkill, guardBias, motto] = skipRow;
  return {
    slug,
    name,
    city,
    region,
    elevationM,
    iceTag,
    iceSpeed,
    curlStrength,
    meltRate,
    riverPullScale,
    difficulty,
    boardPrimary,
    boardAccent,
    iceTint,
    pennant,
    skip: {
      name: skipName,
      title,
      personality,
      aggression,
      accuracy,
      sweepSkill,
      guardBias,
      motto,
    },
  };
}

const round3 = (v) => Number(v.toFixed(3));

/**
 * Build one end: its ice-condition drift plus the 16 river-bend
 * records (one per throw). Bend records are also appended to the
 * tour-wide table the caller passes in.
 */
function buildEnd({ rinkIndex, endIndex, endRng, bendTable }) {
  const globalIndex = rinkIndex * RULES_CONFIG.ENDS_PER_MATCH + endIndex;
  // Pebble wears and humidity rises as an end sequence progresses;
  // the seeded jitter keeps neighbouring ends from feeling identical.
  const end = {
    globalIndex,
    rinkIndex,
    endNumber: endIndex + 1,
    title: END_TITLES[endIndex],
    pebbleWear: round3(0.97 + endIndex * 0.008 + endRng.range(-0.02, 0.02)),
    curlShift: round3(1 + endRng.range(-0.04, 0.04)),
    meltHumidity: round3(0.96 + endIndex * 0.012 + endRng.range(-0.02, 0.03)),
    riverBends: [],
  };

  for (let t = 0; t < RULES_CONFIG.THROWS_PER_END; t += 1) {
    const bendRng = endRng.fork(`bend-${t}`);
    const bend = {
      bendIndex: globalIndex * RULES_CONFIG.THROWS_PER_END + t,
      rinkIndex,
      endIndex,
      throwIndex: t,
      meltMod: round3(bendRng.range(0.95, 1.07)),
      bendBias: round3(bendRng.range(-0.18, 0.18)),
      archetype: bendRng.pick(BEND_ARCHETYPES),
      grainSeed: bendRng.int(1000, 999999),
    };
    end.riverBends.push(bend);
    bendTable.push(bend);
  }
  return end;
}

/** Generate the full tour from a master seed. */
export function generateCampaign(masterSeed = 20261228) {
  const master = createRng(masterSeed);
  const riverBendTable = [];
  const allEnds = [];

  const rinks = RINK_ROWS.map((row, rinkIndex) => {
    const blueprint = blueprintFromRow(row);
    const rinkRng = master.fork(`rink-${rinkIndex}-${blueprint.slug}`);
    const ends = [];
    for (let e = 0; e < RULES_CONFIG.ENDS_PER_MATCH; e += 1) {
      const end = buildEnd({
        rinkIndex,
        endIndex: e,
        endRng: rinkRng.fork(`end-${e}`),
        bendTable: riverBendTable,
      });
      ends.push(end);
      allEnds.push(end);
    }
    return {
      id: rinkIndex,
      number: rinkIndex + 1,
      ...blueprint,
      seed: rinkRng.int(1, 999999),
      ends,
    };
  });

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

/** The tour as shipped; generated once at module load. */
export const CAMPAIGN = generateCampaign(20261228);

const clampIndex = (index, length) =>
  Math.max(0, Math.min(length - 1, Math.floor(index)));

/** Rink by index, clamped into range. */
export function getRink(index) {
  return CAMPAIGN.rinks[clampIndex(index, CAMPAIGN.rinks.length)];
}

/** End profile by 1-based end number, clamped into range. */
export function getEndProfile(rinkIndex, endNumber) {
  const rink = getRink(rinkIndex);
  const idx = Math.max(0, Math.min(rink.ends.length - 1, endNumber - 1));
  return rink.ends[idx];
}
