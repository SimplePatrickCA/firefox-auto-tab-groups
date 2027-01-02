// Settings live in storage.local, which stays in this Firefox profile and is
// never synced.

import { BUILTINS, BUILTIN_BY_ID, COLORS } from "./groups.js";
import { parsePattern } from "./match.js";

const MOST_LEARNED = 300;

// "type" uses the built-in groups (Shopping, News…). "site" gives every website
// a group of its own. Until someone picks one it is null, and nothing is sorted
// automatically.
export const SORTS = ["type", "site"];
export const FALLBACKS = ["guess-site", "guess", "site", "none"];

export function defaults() {
  return {
    version: 3,
    sortBy: null,
    auto: true,
    fallback: "guess-site",
    minTabs: 1,
    collapseOthers: false,
    learn: true,
    custom: [],
    builtin: Object.fromEntries(
      BUILTINS.map((g) => [g.id, { enabled: true, title: g.title, color: g.color, extra: [] }]),
    ),
    never: [],
    learned: [], // which of the rules above came from dragging tabs, oldest first
  };
}

const text = (v, max, fallback) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : fallback;
const color = (v, fallback) => (COLORS.includes(v) ? v : fallback);
const bool = (v, fallback) => (typeof v === "boolean" ? v : fallback);
const patterns = (v) =>
  [...new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === "string")
    .map((x) => parsePattern(x.slice(0, 500))).filter((p) => !p.error).map((p) => p.text))];

/** Accepts anything (an old save, an imported file) and returns valid settings. */
export function normalize(raw) {
  const d = defaults();
  if (!raw || typeof raw !== "object") return d;
  // Version 1 saved its default of 2 even for people who never chose it.
  if (raw.version === 1 && raw.minTabs === 2) raw = { ...raw, minTabs: d.minTabs };
  const seen = new Set();
  const settings = {
    version: 3,
    // Before version 3 tabs were always sorted by type.
    sortBy: SORTS.includes(raw.sortBy) ? raw.sortBy : (raw.version ?? 0) < 3 ? "type" : null,
    auto: bool(raw.auto, d.auto),
    fallback: FALLBACKS.includes(raw.fallback) ? raw.fallback : d.fallback,
    minTabs: Number.isInteger(raw.minTabs) && raw.minTabs >= 1 && raw.minTabs <= 10 ? raw.minTabs : d.minTabs,
    collapseOthers: bool(raw.collapseOthers, d.collapseOthers),
    learn: bool(raw.learn, d.learn),
    custom: (Array.isArray(raw.custom) ? raw.custom : []).slice(0, 200).flatMap((g) => {
      if (!g || typeof g !== "object") return [];
      const id = /^[\w-]{1,64}$/.test(g.id) && !seen.has(g.id) ? g.id : newId();
      seen.add(id);
      return [{ id, title: text(g.title, 60, "Untitled"), color: color(g.color, "blue"), patterns: patterns(g.patterns) }];
    }),
    builtin: Object.fromEntries(BUILTINS.map((g) => {
      const s = raw.builtin?.[g.id] ?? {};
      return [g.id, {
        enabled: bool(s.enabled, true),
        title: text(s.title, 60, g.title),
        color: color(s.color, g.color),
        extra: patterns(s.extra),
      }];
    })),
    never: patterns(raw.never),
    learned: [],
  };
  const rules = new Set(ruleLists(settings).flatMap(([, list]) => list));
  settings.learned = patterns(raw.learned).filter((rule) => rules.has(rule));
  return settings;
}

export const newId = () => crypto.randomUUID().slice(0, 8);

export async function load() {
  return normalize((await browser.storage.local.get("settings")).settings);
}

export async function save(settings) {
  await browser.storage.local.set({ settings: normalize(settings) });
}

/** The lists that hold the user's own rules, by group key ("never" included). */
export function ruleLists(settings) {
  return [
    ...settings.custom.map((g) => [`c:${g.id}`, g.patterns]),
    ...BUILTINS.map((g) => [`b:${g.id}`, settings.builtin[g.id].extra]),
    ["never", settings.never],
  ];
}

/**
 * Moves a rule to `target` ("auto" removes it), so it is only ever in one list.
 * `learned` marks it as coming from a dragged tab rather than from a choice.
 */
export function assignRule(settings, pattern, target, { learned = false } = {}) {
  const { text: rule, error } = parsePattern(pattern);
  if (error) return error;
  for (const [key, list] of ruleLists(settings)) {
    const i = list.indexOf(rule);
    if (i >= 0) list.splice(i, 1);
    if (key === target) list.push(rule);
  }
  if (target.startsWith("b:")) settings.builtin[target.slice(2)].enabled = true;
  settings.learned = settings.learned.filter((x) => x !== rule);
  if (learned) {
    settings.learned.push(rule);
    if (settings.learned.length > MOST_LEARNED) assignRule(settings, settings.learned[0], "auto");
  }
  return null;
}

/** Name and colour of a group key, or null if that group no longer exists. */
export function look(settings, key) {
  if (!key) return null;
  const id = key.slice(2);
  if (key.startsWith("c:")) return settings.custom.find((g) => g.id === id) ?? null;
  if (key.startsWith("b:")) return BUILTIN_BY_ID.has(id) ? settings.builtin[id] : null;
  return null; // single-site groups get their look when they are created
}
