// Seeded randomness for the whole tour.
//
// Everything that must look identical on every load — campaign generation,
// rival-skip execution error, frost detail, staged screenshots — draws from
// generators built here instead of Math.random. Two classic pieces:
//   * FNV-1a turns a text label into a 32-bit seed, so named streams
//     ("rink-3", "bend-7") stay stable when content is reordered.
//   * Mulberry32 advances that seed; it is tiny, fast, and its output
//     sequence is part of the game's saved behaviour, so the arithmetic
//     below must not drift even though the wrapping code is ours.

const FNV_OFFSET_BASIS = 2166136261;
const FNV_PRIME = 16777619;
const MULBERRY_STEP = 0x6d2b79f5;
const UINT32_RANGE = 4294967296; // 2^32, maps a uint32 onto [0, 1)
const FALLBACK_SEED = 0x9e3779b9; // golden-ratio constant, never zero

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

/** Hash a string to an unsigned 32-bit integer (FNV-1a). */
export function hashString(text) {
  let hash = FNV_OFFSET_BASIS >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    // FNV-1a: xor the code unit in first, then multiply by the prime.
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

class SeededStream {
  #state;

  constructor(seed) {
    const numeric = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
    // A zero state would still advance under Mulberry32, but callers have
    // always treated seed 0 as "unset", so keep mapping it to 1.
    this.#state = numeric || 1;
  }

  /** Next float in [0, 1). The one place the generator advances. */
  next() {
    this.#state = (this.#state + MULBERRY_STEP) >>> 0;
    let t = this.#state;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  }

  /** Float in [min, max). */
  range(min, max) {
    return min + this.next() * (max - min);
  }

  /** Integer in [min, maxInclusive] — both ends reachable. */
  int(min, maxInclusive) {
    return Math.floor(this.range(min, maxInclusive + 1));
  }

  /** Uniform element, or undefined for an empty/missing list. */
  pick(list) {
    if (!list?.length) return undefined;
    return list[Math.floor(this.next() * list.length)];
  }

  /** True with the given probability. */
  chance(probability) {
    return this.next() < probability;
  }

  /**
   * Approximately normal sample via Box–Muller. Tails are clamped at
   * ±2.6σ: a rival skip should occasionally miss, never teleport the
   * stone into the boards, and clamping keeps that promise.
   */
  gaussian(mean = 0, stdDev = 1) {
    const radius = Math.sqrt(-2 * Math.log(Math.max(1e-7, this.next())));
    const angle = 2 * Math.PI * this.next();
    const z = clamp(radius * Math.cos(angle), -2.6, 2.6);
    return mean + z * stdDev;
  }

  /**
   * Derive an independent stream from the current position plus a label.
   * Forking does not advance this stream, so sibling forks stay stable
   * regardless of how much the parent is drawn from afterwards.
   */
  fork(salt) {
    const mixed = (this.#state ^ hashString(String(salt))) >>> 0;
    return new SeededStream(mixed || FALLBACK_SEED);
  }

  getState() {
    return this.#state;
  }
}

/** Create a deterministic generator from a number or string seed. */
export function createRng(seed = 1) {
  return new SeededStream(seed);
}
