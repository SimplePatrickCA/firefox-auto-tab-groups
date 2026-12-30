// Works out which tabs to move, without moving anything.

import { decideAll } from "./match.js";

const NONE = -1;

/**
 * tabs       tabs of one window, in order (id, url, title, status, pinned, groupId, splitViewId)
 * groupKeys  Map of group id -> key for groups this extension manages;
 *            groups missing from it were made by hand and are left alone
 * held       Set of tab ids the user placed by hand
 * dirty      Set of tab ids that just changed, or null to sort everything
 * minTabs    how many tabs start a group. Groups for a single site always wait
 *            for two, or every stray tab would get a group of its own
 */
export function plan({ tabs, groupKeys, held, dirty, rules, minTabs }) {
  const all = dirty === null;
  const decisions = decideAll(tabs, rules);
  const current = (t) => (t.groupId === NONE ? null : groupKeys.get(t.groupId) ?? "foreign");

  const usable = tabs.filter((t) =>
    !t.pinned && !t.hidden && !held.has(t.id) && current(t) !== "foreign" &&
    decisions.get(t.id).how !== "skip");

  // Unless sorting everything, a site that already sits in one of our groups
  // stays there, even if a new page title would now suggest another category.
  if (!all) {
    const home = new Map();
    for (const t of usable) {
      const d = decisions.get(t.id);
      const cur = current(t);
      if (cur && !dirty.has(t.id) && (d.how === "guess" || d.how === "site") && !home.has(d.site)) {
        home.set(d.site, cur);
      }
    }
    for (const t of usable) {
      const d = decisions.get(t.id);
      if ((d.how === "guess" || d.how === "site") && home.has(d.site)) {
        decisions.set(t.id, { ...d, key: home.get(d.site) });
      }
    }
  }

  // Firefox moves both halves of a split view together, so only move them
  // when they agree on where to go.
  const splits = new Map();
  for (const t of tabs) {
    if (!(t.splitViewId >= 0)) continue;
    const want = usable.includes(t) ? decisions.get(t.id).key : "stay";
    splits.set(t.splitViewId, splits.has(t.splitViewId) && splits.get(t.splitViewId) !== want ? "stay" : want);
  }

  const movable = usable.filter((t) => {
    if (t.splitViewId >= 0 && splits.get(t.splitViewId) === "stay") return false;
    const { how } = decisions.get(t.id);
    // A guess needs the page title, which arrives when the page has loaded.
    if (t.status === "loading" && (how === "guess" || how === "site" || how === "none")) return false;
    return all || dirty.has(t.id) || t.groupId === NONE;
  });

  const wanted = new Map(); // key -> tabs
  for (const t of movable) {
    const { key } = decisions.get(t.id);
    if (!key) continue;
    if (!wanted.has(key)) wanted.set(key, []);
    wanted.get(key).push(t);
  }

  const existing = new Map(); // key -> group id (the first one in the window)
  for (const t of tabs) {
    const key = current(t);
    if (key && key !== "foreign" && !existing.has(key)) existing.set(key, t.groupId);
  }

  const moves = [];
  const staying = new Set();
  for (const [key, list] of wanted) {
    if (!all && !list.some((t) => dirty.has(t.id))) continue;
    const needed = key.startsWith("s:") ? Math.max(2, minTabs) : minTabs;
    const enough = list.length >= needed || list.some((t) => decisions.get(t.id).how === "yours");
    let groupId = existing.get(key) ?? null;
    if (groupId === null && !enough) continue;
    if (all && groupId !== null && !enough) {
      // Sorting everything also clears away groups that have become too small.
      const others = tabs.some((t) => t.groupId === groupId && !list.includes(t) && (held.has(t.id) || t.pinned));
      if (!others) continue;
    }
    for (const t of list) staying.add(t.id);
    const tabIds = list.filter((t) => t.groupId !== groupId || groupId === null).map((t) => t.id);
    if (tabIds.length) moves.push({ key, groupId, tabIds, site: decisions.get(list[0].id).site });
  }

  const ungroup = movable
    .filter((t) => t.groupId !== NONE && !staying.has(t.id) && (all || dirty.has(t.id)))
    .map((t) => t.id);

  return { moves, ungroup, decisions };
}
