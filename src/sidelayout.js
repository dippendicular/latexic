// The order of the icons in the bar at the left, and which of them share one place.
// A layout is a list of ids; a list inside it is a group: ['files', ['ext:claude', 'ext:codex'], 'history'].

const FIRST = ['files', 'search', 'details', 'history', 'run', 'extensions'];
const rank = (id) => { const i = FIRST.indexOf(id); return i < 0 ? FIRST.length : i; };

/** What was kept, without what cannot be used: every id once, and no group of one. */
export function tidy(layout) {
  const seen = new Set();
  const fresh = (id) => typeof id === 'string' && id.length < 100 && !seen.has(id) && !!seen.add(id);
  return (Array.isArray(layout) ? layout : []).slice(0, 200).flatMap((x) => {
    if (!Array.isArray(x)) return fresh(x) ? [x] : [];
    const ids = x.filter(fresh);
    return ids.length > 1 ? [ids] : ids;
  });
}
/** The layout with a place for each of `ids`. Those that were never moved keep their usual order. */
function complete(layout, ids) {
  const all = tidy(layout);
  const placed = new Set(all.flat());
  for (const id of ids.filter((x) => !placed.has(x)).sort((a, b) => rank(a) - rank(b))) {
    // One that LaTeXic has itself goes back behind the one it usually follows; extensions go to the end.
    const before = rank(id) < FIRST.length ? all.findLastIndex((x) => [x].flat().some((y) => rank(y) < rank(id))) : all.length - 1;
    all.splice(before + 1, 0, id);
  }
  return all;
}
/** What to show now: ids that are there, in order. Places of extensions that are off are kept in the layout itself. */
export function arrange(layout, ids) {
  const here = new Set(ids);
  return complete(layout, ids).map((x) => (Array.isArray(x) ? x.filter((id) => here.has(id)) : here.has(x) ? x : [])).flatMap((x) => (Array.isArray(x) ? (x.length > 1 ? [x] : x) : [x]));
}
/** Puts `what` (ids) before, after or into the place of `target`. */
export function move(layout, ids, what, target, where) {
  const all = complete(layout, ids);
  if (what.includes(target)) return all;
  const left = all.map((x) => (Array.isArray(x) ? x.filter((id) => !what.includes(id)) : what.includes(x) ? [] : x)).filter((x) => !Array.isArray(x) || x.length);
  const at = left.findIndex((x) => [x].flat().includes(target));
  if (at < 0) return all;
  if (where === 'into') left[at] = [...[left[at]].flat(), ...what];
  else left.splice(where === 'after' ? at + 1 : at, 0, what.length > 1 ? [...what] : what[0]);
  return tidy(left);
}
/** Gives each member of a group a place of its own again. */
export const ungroup = (layout, ids, member) => complete(layout, ids).flatMap((x) => (Array.isArray(x) && x.includes(member) ? x : [x]));
