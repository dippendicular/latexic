// Keeps one extension from harming the others and the program: how many errors, calls and unanswered signs are too many.

export const LIMITS = { errors: 20, errorTime: 60000, calls: 2000, callTime: 10000, silent: 6, every: 5000, goodbye: 1000 };

/** Counts what happens inside a stretch of time. `add()` tells whether it is too much. */
export function createMeter(most, time, now = Date.now) {
  let from = now();
  let n = 0;
  return { add() { const t = now(); if (t - from > time) { from = t; n = 0; } return ++n > most; } };
}
/** Waits for `answer`, but no longer than `ms`. Never fails. */
export const atMost = (answer, ms) => { let t; return Promise.race([Promise.resolve(answer).catch(() => {}), new Promise((r) => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); };

/** Tells whether a regular check came much too late. Then the whole computer is busy, and silence is nobody's fault. */
export function createPace(every, now = Date.now) {
  let last = now();
  return { late() { const t = now(); const was = t - last; last = t; return was > every * 1.25; } };
}
