// Deterministic seeded PRNG (mulberry32) for reproducible simulation and visual effects.

export function createRandom(seed = 7) {
  let state = (seed >>> 0) || 1;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + (max - min) * this.next();
    },
    sign() {
      return this.next() < 0.5 ? -1 : 1;
    },
  };
}
