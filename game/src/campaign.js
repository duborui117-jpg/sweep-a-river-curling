// Deterministic 12-rink, 96-end, 1,536-river-bend tour generator.

import { RULES_CONFIG } from './config.js';
import { createRng } from './rng.js';

const DEFAULT_TOUR_SEED = 20261228;

const END_CHAPTERS = [
  'Fresh Pebble Opener',
  'First Melt Channels',
  'Cross-Current Midgame',
  'First-Half Hammer',
  'Deep Meander Surge',
  'Twin River Showdown',
  'Championship Setup',
  'Final Hammer Current',
];

const CHANNEL_ARCHETYPES = [
  's-meander',
  'inside-hook',
  'bank-sweep',
  'pin-sluice',
];

function defineRink(venue, ice, palette, skip) {
  return {
    slug: venue.slug,
    name: venue.name,
    city: venue.city,
    region: venue.region,
    elevationM: venue.elevationM,
    iceTag: ice.tag,
    iceSpeed: ice.speed,
    curlStrength: ice.curl,
    meltRate: ice.melt,
    riverPullScale: ice.pull,
    difficulty: ice.difficulty,
    boardPrimary: palette.primary,
    boardAccent: palette.accent,
    iceTint: palette.tint,
    pennant: palette.pennant,
    skip,
  };
}

const TOUR_VENUES = [
  defineRink(
    { slug: 'harbor-pebble', name: 'HARBOR PEBBLE HALL', city: 'Halifax', region: 'Nova Scotia', elevationM: 28 },
    { tag: 'GENTLE MELT', speed: 0.94, curl: 0.92, melt: 0.96, pull: 0.96, difficulty: 0.24 },
    { primary: '#112e45', accent: '#e0ab43', tint: '#edf4f7', pennant: ['#112e45', '#cc2432', '#e8d7b2'] },
    { name: 'Callum MacLeod', title: 'Harbor Master', personality: 'architect', aggression: 0.36, accuracy: 0.58, sweepSkill: 0.56, guardBias: 0.56, motto: 'Carve a clean channel early and ride the meltwater all end.' },
  ),
  defineRink(
    { slug: 'pinecrest-barn', name: 'PINECREST TIMBER RINK', city: 'Thunder Bay', region: 'Ontario', elevationM: 185 },
    { tag: 'DEEP CHANNEL', speed: 1.04, curl: 0.98, melt: 1.02, pull: 1.02, difficulty: 0.32 },
    { primary: '#163830', accent: '#e0ab43', tint: '#eef4f1', pennant: ['#163830', '#e0ab43', '#f2e8d5'] },
    { name: 'Maren Solberg', title: 'River Tactician', personality: 'riverbuilder', aggression: 0.42, accuracy: 0.64, sweepSkill: 0.64, guardBias: 0.68, motto: 'Plant a guard and bend a deep blue S-curve straight around it.' },
  ),
  defineRink(
    { slug: 'thistle-bay', name: 'THISTLE BAY GRANITE', city: 'Inverness', region: 'Highlands', elevationM: 42 },
    { tag: 'SWINGING CURRENT', speed: 0.96, curl: 1.14, melt: 1.04, pull: 1.08, difficulty: 0.40 },
    { primary: '#1f254a', accent: '#e0a63a', tint: '#ebf2f7', pennant: ['#1f254a', '#b83b4d', '#e8d8b0'] },
    { name: 'Fiona Kerr', title: 'Highland Swinger', personality: 'surgeon', aggression: 0.48, accuracy: 0.70, sweepSkill: 0.70, guardBias: 0.54, motto: 'Dry ice barely turns — sweep a river bend and watch it hook home.' },
  ),
  defineRink(
    { slug: 'copper-kettle', name: 'COPPER KETTLE CLUB', city: 'Duluth', region: 'Minnesota', elevationM: 210 },
    { tag: 'FAST RAPIDS', speed: 0.88, curl: 0.92, melt: 1.06, pull: 1.04, difficulty: 0.48 },
    { primary: '#42231e', accent: '#e2a13b', tint: '#f0f3f5', pennant: ['#42231e', '#e2a13b', '#d5e0e5'] },
    { name: 'Garrett Halvorsen', title: 'Superior Striker', personality: 'brawler', aggression: 0.78, accuracy: 0.73, sweepSkill: 0.70, guardBias: 0.34, motto: 'Ride their own meltwater straight into a takeout and clear the house.' },
  ),
  defineRink(
    { slug: 'silver-birch', name: 'SILVER BIRCH PAVILION', city: 'Saskatoon', region: 'Saskatchewan', elevationM: 482 },
    { tag: 'CRISP THAW', speed: 0.92, curl: 1.06, melt: 1.06, pull: 1.10, difficulty: 0.56 },
    { primary: '#133248', accent: '#d69738', tint: '#ecf3f7', pennant: ['#133248', '#d69738', '#eef2f3'] },
    { name: 'Tessa Lindholm', title: 'Prairie Freeze Specialist', personality: 'surgeon', aggression: 0.54, accuracy: 0.77, sweepSkill: 0.76, guardBias: 0.58, motto: 'Use the last meter of river pull to freeze dead onto the button.' },
  ),
  defineRink(
    { slug: 'fjordhall-ice', name: 'FJORDHALL ICE ARENA', city: 'Tromsø', region: 'Norway', elevationM: 16 },
    { tag: 'FJORD CURRENT', speed: 0.95, curl: 1.12, melt: 1.14, pull: 1.16, difficulty: 0.64 },
    { primary: '#0e2a40', accent: '#58b8eb', tint: '#e7f2f8', pennant: ['#0e2a40', '#d6454d', '#b8deed'] },
    { name: 'Henrik Nygaard', title: 'Fjord Riverwright', personality: 'riverbuilder', aggression: 0.50, accuracy: 0.80, sweepSkill: 0.82, guardBias: 0.70, motto: 'Two competing rivers cross here — pick the wrong bank and drift wide.' },
  ),
  defineRink(
    { slug: 'alpine-chimney', name: 'ALPINE SPRING HALL', city: 'Gstaad', region: 'Switzerland', elevationM: 1050 },
    { tag: 'GLACIAL STREAM', speed: 0.86, curl: 1.16, melt: 1.08, pull: 1.12, difficulty: 0.70 },
    { primary: '#301d2b', accent: '#e2b14a', tint: '#eef4f8', pennant: ['#8c2332', '#f0eee8', '#1b354a'] },
    { name: 'Nadine Keller', title: 'Precision Hydrologist', personality: 'architect', aggression: 0.56, accuracy: 0.84, sweepSkill: 0.84, guardBias: 0.56, motto: 'Every millimeter of meltwater pull is measured before I leave the hack.' },
  ),
  defineRink(
    { slug: 'sapporo-lantern', name: 'LANTERN RIDGE RINK', city: 'Asahikawa', region: 'Hokkaido', elevationM: 112 },
    { tag: 'SILK MELT', speed: 0.90, curl: 1.20, melt: 1.12, pull: 1.18, difficulty: 0.76 },
    { primary: '#16263c', accent: '#df5b48', tint: '#ecf3f8', pennant: ['#16263c', '#df5b48', '#f2e8d4'] },
    { name: 'Kenji Morimoto', title: 'S-Bend Master', personality: 'gambler', aggression: 0.66, accuracy: 0.86, sweepSkill: 0.88, guardBias: 0.52, motto: 'Carve the first bend early, then let the tail current whip past the guards.' },
  ),
  defineRink(
    { slug: 'granite-foundry', name: 'GRANITE FOUNDRY FORUM', city: 'Aberdeen', region: 'Scotland', elevationM: 35 },
    { tag: 'TORRENT ICE', speed: 0.88, curl: 1.10, melt: 1.10, pull: 1.14, difficulty: 0.82 },
    { primary: '#222d38', accent: '#db9630', tint: '#eaf1f5', pennant: ['#222d38', '#c73a42', '#db9630'] },
    { name: 'Alistair Baird', title: 'Quarry Cannon', personality: 'brawler', aggression: 0.84, accuracy: 0.88, sweepSkill: 0.84, guardBias: 0.42, motto: 'High-speed granite riding a curved river clears doubles nobody expects.' },
  ),
  defineRink(
    { slug: 'boreal-vault', name: 'BOREAL CASCADE ARENA', city: 'Oulu', region: 'Finland', elevationM: 14 },
    { tag: 'DEEP MEANDER', speed: 0.94, curl: 1.16, melt: 1.16, pull: 1.22, difficulty: 0.88 },
    { primary: '#0d2940', accent: '#e2b546', tint: '#e6f2f8', pennant: ['#0d2940', '#f2f5f7', '#4bb3e8'] },
    { name: 'Ilona Väisänen', title: 'Meander Queen', personality: 'riverbuilder', aggression: 0.60, accuracy: 0.90, sweepSkill: 0.90, guardBias: 0.70, motto: 'By stone ten the ice is a river delta — read the currents or wash out.' },
  ),
  defineRink(
    { slug: 'glacier-crest', name: 'GLACIER CREST COLISEUM', city: 'Banff', region: 'Alberta', elevationM: 1383 },
    { tag: 'RAZOR STREAM', speed: 0.84, curl: 1.22, melt: 1.14, pull: 1.20, difficulty: 0.93 },
    { primary: '#122f44', accent: '#e0aa3a', tint: '#eaf3f8', pennant: ['#a82834', '#e0aa3a', '#122f44'] },
    { name: 'Declan Tremblay', title: 'Summit Champion', personality: 'icemaster', aggression: 0.72, accuracy: 0.93, sweepSkill: 0.93, guardBias: 0.58, motto: 'Keen altitude ice plus meltwater pull means zero room for a lazy line.' },
  ),
  defineRink(
    { slug: 'svalbard-crown', name: 'MELTWATER GRAND PAVILION', city: 'Longyearbyen', region: 'Svalbard', elevationM: 24 },
    { tag: 'GRAND CURRENT', speed: 0.86, curl: 1.20, melt: 1.18, pull: 1.25, difficulty: 0.98 },
    { primary: '#0b2033', accent: '#eab949', tint: '#e6f1f8', pennant: ['#0b2033', '#d93242', '#eab949'] },
    { name: 'Sigrid Lindkvist', title: 'Current Sovereign', personality: 'icemaster', aggression: 0.76, accuracy: 0.96, sweepSkill: 0.95, guardBias: 0.64, motto: 'Twelve rinks led to this sheet. Carve the winning river or yield the crown.' },
  ),
];

function quantize3(num) {
  return Number(num.toFixed(3));
}

function generateBendRecords(rinkIndex, endIndex, globalIndex, endRng) {
  const bends = [];
  for (let throwIndex = 0; throwIndex < RULES_CONFIG.THROWS_PER_END; throwIndex++) {
    const stream = endRng.fork(`bend-${throwIndex}`);
    bends.push({
      bendIndex: globalIndex * RULES_CONFIG.THROWS_PER_END + throwIndex,
      rinkIndex,
      endIndex,
      throwIndex,
      meltMod: quantize3(stream.range(0.95, 1.07)),
      bendBias: quantize3(stream.range(-0.18, 0.18)),
      archetype: stream.pick(CHANNEL_ARCHETYPES),
      grainSeed: stream.int(1000, 999999),
    });
  }
  return bends;
}

function generateEndProfile(rinkIndex, endIndex, endRng) {
  const globalIndex = rinkIndex * RULES_CONFIG.ENDS_PER_MATCH + endIndex;
  const pebbleWear = quantize3(0.97 + endIndex * 0.008 + endRng.range(-0.02, 0.02));
  const curlShift = quantize3(1 + endRng.range(-0.04, 0.04));
  const meltHumidity = quantize3(0.96 + endIndex * 0.012 + endRng.range(-0.02, 0.03));
  const riverBends = generateBendRecords(rinkIndex, endIndex, globalIndex, endRng);

  return {
    globalIndex,
    rinkIndex,
    endNumber: endIndex + 1,
    title: END_CHAPTERS[endIndex],
    pebbleWear,
    curlShift,
    meltHumidity,
    riverBends,
  };
}

/** Build the complete 12-rink campaign structure from a master seed. */
export function generateCampaign(masterSeed = DEFAULT_TOUR_SEED) {
  const rootRng = createRng(masterSeed);
  const allEnds = [];
  const riverBendTable = [];
  const rinks = [];

  for (let rinkIndex = 0; rinkIndex < TOUR_VENUES.length; rinkIndex++) {
    const spec = TOUR_VENUES[rinkIndex];
    const rinkRng = rootRng.fork(`rink-${rinkIndex}-${spec.slug}`);
    const ends = [];

    for (let endIndex = 0; endIndex < RULES_CONFIG.ENDS_PER_MATCH; endIndex++) {
      const endProfile = generateEndProfile(rinkIndex, endIndex, rinkRng.fork(`end-${endIndex}`));
      ends.push(endProfile);
      allEnds.push(endProfile);
      for (const bend of endProfile.riverBends) {
        riverBendTable.push(bend);
      }
    }

    rinks.push({
      id: rinkIndex,
      number: rinkIndex + 1,
      ...spec,
      seed: rinkRng.int(1, 999999),
      ends,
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

export const CAMPAIGN = generateCampaign(DEFAULT_TOUR_SEED);

function boundIndex(raw, size) {
  const floored = Math.floor(raw);
  if (floored < 0) return 0;
  return floored >= size ? size - 1 : floored;
}

/** Retrieve a campaign rink by 0-based index (clamped). */
export function getRink(index) {
  return CAMPAIGN.rinks[boundIndex(index, CAMPAIGN.rinks.length)];
}

/** Retrieve an end profile for a rink by 1-based end number (clamped). */
export function getEndProfile(rinkIndex, endNumber) {
  const rink = getRink(rinkIndex);
  return rink.ends[boundIndex(endNumber - 1, rink.ends.length)];
}
