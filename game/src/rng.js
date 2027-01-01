// Seeded pseudo-random number generation built on FNV-1a and Mulberry32.

const HASH_OFFSET_BASIS = 0x811c9dc5;
const HASH_PRIME = 0x01000193;

const MULBERRY_INCREMENT = 0x6d2b79f5;
const UINT32_SCALE = 4294967296;
const FORK_NONZERO_SEED = 0x9e3779b9;
const BOX_MULLER_EPSILON = 1e-7;
const BOX_MULLER_LIMIT = 2.6;
const TWO_PI = 2 * Math.PI;

/**
 * Compute an unsigned 32-bit FNV-1a digest for the given string.
 * @param {string} text
 * @returns {number}
 */
export function hashString(text) {
  let digest = HASH_OFFSET_BASIS;
  for (let i = 0; i < text.length; i += 1) {
    digest = Math.imul(digest ^ text.charCodeAt(i), HASH_PRIME);
  }
  return digest >>> 0;
}

function coerceInitialState(seed) {
  const numeric = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  return numeric === 0 ? 1 : numeric;
}

function clamp(value, lower, upper) {
  return Math.max(lower, Math.min(upper, value));
}

class Mulberry32Stream {
  #state;

  constructor(seed) {
    this.#state = coerceInitialState(seed);
  }

  next = () => {
    const s = (this.#state + MULBERRY_INCREMENT) >>> 0;
    this.#state = s;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_SCALE;
  };

  range = (min, max) => min + (max - min) * this.next();

  int = (min, maxInclusive) => Math.floor(this.range(min, maxInclusive + 1));

  pick = (items) => {
    if (!items || items.length === 0) {
      return undefined;
    }
    return items[Math.floor(this.next() * items.length)];
  };

  chance = (probability) => this.next() < probability;

  gaussian = (mean = 0, stdDev = 1) => {
    const u1 = Math.max(BOX_MULLER_EPSILON, this.next());
    const u2 = this.next();
    const standard = Math.sqrt(-2 * Math.log(u1)) * Math.cos(TWO_PI * u2);
    return mean + clamp(standard, -BOX_MULLER_LIMIT, BOX_MULLER_LIMIT) * stdDev;
  };

  fork = (label) => {
    const childSeed = (this.#state ^ hashString(String(label))) >>> 0;
    return createRng(childSeed || FORK_NONZERO_SEED);
  };

  getState = () => this.#state;
}

/**
 * Create a deterministic PRNG stream from a numeric or string seed.
 * @param {number|string} [seed=1]
 */
export function createRng(seed = 1) {
  return new Mulberry32Stream(seed);
}
