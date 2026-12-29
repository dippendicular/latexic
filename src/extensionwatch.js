// Keeps one extension from harming the others and the program: how many errors, calls and unanswered signs are too many.

export const LIMITS = { errors: 20, errorTime: 60000, calls: 2000, callTime: 10000, silent: 3, every: 5000, goodbye: 1000 };

/** Counts what happens inside a stretch of time. `add()` tells whether it is too much. */
export function createMeter(most, time, now = Date.now) {
  let from = now();
  let n = 0;
  return { add() { const t = now(); if (t - from > time) { from = t; n = 0; } return ++n > most; } };
}
/** Waits for `answer`, but no longer than `ms`. Never fails. */
export const atMost = (answer, ms) => { let t; return Promise.race([Promise.resolve(answer).catch(() => {}), new Promise((r) => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); };
