// A tiny seeded random number generator (mulberry32), so a race with a fixed seed always
// plays out the same way: the same rival wobble, the same screenshot, the same lap times.

export function createRandom(seed) {
  let a = seed >>> 0;
  return {
    /** A float in [0, 1). */
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** A float in [min, max). */
    range(min, max) {
      return min + (max - min) * this.next();
    },
    /** An integer in [min, max). */
    int(min, max) {
      return Math.floor(this.range(min, max));
    },
    /** Pick one element of an array. */
    pick(list) {
      return list[this.int(0, list.length)];
    },
  };
}
