// Watches tabs and applies the plan from lib/plan.js.

import { BUILTINS, COLORS } from "./lib/groups.js";
import { learnDrag, ruleFor, unlearnDrag } from "./lib/learn.js";
import { compile, decide, decideAll, parseAddress, siteLabel } from "./lib/match.js";
import { plan } from "./lib/plan.js";
import { assignRule, defaults, load, look, normalize, save } from "./lib/settings.js";

const NONE = -1;

let cache = null;
async function current() {
  if (!cache) {
    const settings = await load();
    cache = { settings, rules: compile(settings) };
  }
  return cache;
}

// Work runs one job at a time, so two events can't move the same tab at once.
let queue = Promise.resolve();
function enqueue(job) {
  const run = queue.then(job);
  queue = run.catch((e) => console.error("Local Tab Groups:", e));
  return run;
}

// ------------------------------------------------------------------- memory

// Kept in storage.session: in memory only, gone when Firefox closes.
//   keys    group id -> group key, for groups this extension made
//   placed  tab id -> group id after our last look; if it differs next time,
//           the user moved the tab
//   held    tab id -> site, for tabs the user placed by hand
async function recall() {
  const { memory } = await browser.storage.session.get("memory");
  return memory ?? { keys: {}, placed: {}, held: {} };
}
const remember = (memory) => browser.storage.session.set({ memory });

/** Clears out closed tabs, but only once enough have piled up to matter. */
async function forgetClosedTabs(memory, openHere) {
  if (Object.keys(memory.placed).length < openHere * 2 + 100) return;
  const open = new Set((await browser.tabs.query({})).map((t) => String(t.id)));
  for (const map of [memory.placed, memory.held]) {
    for (const id of Object.keys(map)) if (!open.has(id)) delete map[id];
  }
}

/** Finds our groups, by id or (after a restart, when ids are new) by name. */
function identify(groups, tabs, memory, settings) {
  const byTitle = new Map();
  for (const g of BUILTINS) byTitle.set(settings.builtin[g.id].title, `b:${g.id}`);
  for (const g of settings.custom) byTitle.set(g.title, `c:${g.id}`);
  const result = new Map();
  for (const g of groups) {
    let key = memory.keys[g.id] ?? byTitle.get(g.title);
    if (!key && g.title) {
      const member = tabs.find((t) => t.groupId === g.id && siteLabel(parseAddress(t.url)?.site) === g.title);
      if (member) key = `s:${parseAddress(member.url).site}`;
    }
    if (key) {
      result.set(g.id, key);
      memory.keys[g.id] = key;
    }
  }
  return result;
}

/** Spots tabs the user has moved, holds them in place, and learns from them. */
async function noticeManualMoves(tabs, groupKeys, memory) {
  const moves = [];
  for (const t of tabs) {
    const from = memory.placed[t.id];
    const wasMoved = from !== undefined && from !== t.groupId;
    if (!wasMoved && !(t.id in memory.held)) continue;
    const site = parseAddress(t.url)?.site ?? null;
    // Going to another site ends the hold; a blank or internal page doesn't.
    if (t.id in memory.held && site && memory.held[t.id] !== site) delete memory.held[t.id];
    else if (wasMoved) {
      memory.held[t.id] = site;
      moves.push({ tab: t, from });
    }
  }
  if (moves.length) await learnFrom(moves, groupKeys);
}

async function learnFrom(moves, groupKeys) {
  const { settings } = await current();
  if (!settings.learn) return;
  const next = structuredClone(settings);
  const { leaning = {} } = await browser.storage.local.get("leaning");
  const leaningBefore = JSON.stringify(leaning);
  const rules = compile(settings);
  const seen = new Set();
  let learned = false;
  for (const { tab, from } of moves) {
    const host = ruleFor(parseAddress(tab.url));
    // Nothing from private windows is ever saved.
    if (!host || tab.incognito || tab.pinned || seen.has(host)) continue;
    seen.add(host); // several tabs of one site dragged together count once
    const decision = decide({ url: tab.url, title: tab.title }, rules);
    if (tab.groupId !== NONE) {
      const key = groupKeys.get(tab.groupId);
      if (learnDrag({ settings: next, leaning, host, key, decision }) === "learned") learned = true;
    } else if (groupKeys.has(from)) { // not when the whole group was dissolved
      if (unlearnDrag({ settings: next, host, key: groupKeys.get(from), decision })) learned = true;
    }
  }
  if (JSON.stringify(leaning) !== leaningBefore) await browser.storage.local.set({ leaning });
  if (!learned) return;
  const saved = normalize(next);
  quietSave = JSON.stringify(saved);
  cache = { settings: saved, rules: compile(saved) };
  await save(saved);
}
let quietSave = null; // settings saved by learning, which move no other tabs

// ------------------------------------------------------------------ sorting

function siteColor(site, groups) {
  const uses = Object.fromEntries(COLORS.map((c) => [c, 0]));
  for (const g of groups) uses[g.color]++;
  let hash = 0;
  for (const ch of site) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  // Start from a colour tied to the site, then take the least-used one.
  const order = COLORS.map((_, i) => COLORS[(hash + i) % COLORS.length]);
  return order.reduce((best, c) => (uses[c] < uses[best] ? c : best));
}

/**
 * Sorts one window.
 * dirty: Set of changed tab ids, or null for every tab
 * fresh: also re-sort tabs that were placed by hand
 * adopt: move nothing, and treat the present layout as the user's choice
 */
async function sortWindow(windowId, { dirty = null, fresh = false, adopt = false } = {}) {
  const win = await browser.windows.get(windowId).catch(() => null);
  if (win?.type !== "normal") return { moved: 0 };

  const { settings } = await current();
  const [memory, tabs, groups] = await Promise.all([
    recall(), browser.tabs.query({ windowId }), browser.tabGroups.query({ windowId }),
  ]);
  const memoryBefore = JSON.stringify(memory);
  await forgetClosedTabs(memory, tabs.length);
  const groupKeys = identify(groups, tabs, memory, settings);

  await noticeManualMoves(tabs, groupKeys, memory);
  if (fresh) for (const t of tabs) delete memory.held[t.id];
  const { rules } = await current(); // may just have learned something

  const held = new Set(tabs.filter((t) => t.id in memory.held).map((t) => t.id));
  const { moves, ungroup, decisions } = plan({
    tabs, groupKeys, held, dirty, rules, minTabs: settings.minTabs,
    // When sorting by type, a lone stray tab shouldn't get a group of its own.
    minSiteTabs: settings.sortBy === "site" ? settings.minTabs : Math.max(2, settings.minTabs),
  });

  let moved = 0;
  if (adopt) {
    for (const id of [...ungroup, ...moves.flatMap((m) => m.tabIds)]) memory.held[id] = decisions.get(id).site;
  } else {
    if (ungroup.length) moved += await tryMove(ungroup, (ids) => browser.tabs.ungroup(ids));
    for (const { key, groupId, tabIds, site } of moves) {
      moved += await tryMove(tabIds, async (ids) => {
        if (groupId !== null) {
          await browser.tabs.group({ groupId, tabIds: ids });
          return;
        }
        const id = await browser.tabs.group({ createProperties: { windowId }, tabIds: ids });
        memory.keys[id] = key;
        const style = look(settings, key) ??
          { title: siteLabel(site), color: siteColor(site, await browser.tabGroups.query({ windowId })) };
        await browser.tabGroups.update(id, { title: style.title, color: style.color });
      });
    }
  }

  for (const t of moved ? await browser.tabs.query({ windowId }) : tabs) memory.placed[t.id] = t.groupId;
  if (JSON.stringify(memory) !== memoryBefore) await remember(memory);
  if (moved) await collapseOthers(windowId);
  return { moved };
}

/** Runs a move, retrying once without tabs that were closed in the meantime. */
async function tryMove(ids, move) {
  try {
    await move(ids);
    return ids.length;
  } catch (e) {
    const open = new Set((await browser.tabs.query({})).map((t) => t.id));
    const left = ids.filter((id) => open.has(id));
    if (!left.length || left.length === ids.length) {
      console.warn("Local Tab Groups: could not move tabs.", e);
      return 0;
    }
    return move(left).then(() => left.length, () => 0);
  }
}

async function ungroupWindow(windowId) {
  const { settings } = await current();
  const memory = await recall();
  const tabs = await browser.tabs.query({ windowId });
  const groupKeys = identify(await browser.tabGroups.query({ windowId }), tabs, memory, settings);
  const ours = tabs.filter((t) => groupKeys.has(t.groupId));
  if (ours.length) await browser.tabs.ungroup(ours.map((t) => t.id));
  for (const t of await browser.tabs.query({ windowId })) memory.placed[t.id] = t.groupId;
  // Otherwise automatic sorting would undo this straight away.
  for (const t of ours) memory.held[t.id] = parseAddress(t.url)?.site ?? null;
  await remember(memory);
  return { moved: ours.length };
}

async function collapseOthers(windowId) {
  const { settings } = await current();
  if (!settings.collapseOthers) return;
  const [active] = await browser.tabs.query({ windowId, active: true });
  if (!active || active.groupId === NONE) return;
  const { keys } = await recall();
  for (const g of await browser.tabGroups.query({ windowId })) {
    if (!(g.id in keys)) continue;
    const collapsed = g.id !== active.groupId;
    if (g.collapsed !== collapsed) await browser.tabGroups.update(g.id, { collapsed });
  }
}

// ------------------------------------------------------------- tab activity

const changed = new Map(); // window id -> Set of tab ids
let timer = null;
let quiet = false; // while Firefox restores the last session

function mark(tab) {
  if (quiet || !tab || tab.windowId === undefined) return;
  if (!changed.has(tab.windowId)) changed.set(tab.windowId, new Set());
  changed.get(tab.windowId).add(tab.id);
  timer ??= setTimeout(flush, 350);
}

function flush() {
  timer = null;
  const batch = [...changed];
  changed.clear();
  enqueue(async () => {
    const { auto, sortBy } = (await current()).settings;
    if (!auto || !sortBy) return;
    for (const [windowId, dirty] of batch) await sortWindow(windowId, { dirty });
  });
}

// Tabs that changed group, by us or by the user. Ours already match our notes,
// so the check ends there without asking Firefox for anything.
const regrouped = new Map(); // tab id -> { windowId, groupId }
let moveTimer = null;

function checkMoves() {
  moveTimer = null;
  const batch = [...regrouped];
  regrouped.clear();
  enqueue(async () => {
    const { settings } = await current();
    const memory = await recall();
    const windows = new Set(batch
      .filter(([id, t]) => id in memory.placed && memory.placed[id] !== t.groupId)
      .map(([, t]) => t.windowId));
    for (const windowId of windows) {
      const tabs = await browser.tabs.query({ windowId });
      const groups = await browser.tabGroups.query({ windowId });
      await noticeManualMoves(tabs, identify(groups, tabs, memory, settings), memory);
      for (const t of tabs) if (t.id in memory.placed) memory.placed[t.id] = t.groupId;
    }
    if (windows.size) await remember(memory);
  });
}

browser.tabs.onCreated.addListener(mark);
browser.tabs.onUpdated.addListener(
  (_id, info, tab) => {
    if (info.url || info.status === "complete") mark(tab);
    if (info.groupId !== undefined && !quiet) {
      regrouped.set(tab.id, { windowId: tab.windowId, groupId: info.groupId });
      moveTimer ??= setTimeout(checkMoves, 350);
    }
  },
  { properties: ["url", "status", "groupId"] },
);
browser.tabs.onAttached.addListener((tabId) => {
  enqueue(async () => {
    const memory = await recall();
    delete memory.placed[tabId]; // changing windows isn't a manual regrouping
    await remember(memory);
    mark(await browser.tabs.get(tabId).catch(() => null));
  });
});

// Firefox wakes a sleeping extension for every event it listens to, so only
// listen for tab switches when "collapse the other groups" is on. Firefox notes
// what to wake for while this script first runs, before settings can be loaded.
// localStorage can be read at once, so it holds a copy of that one setting.
const FOLLOW = "collapseOthers";
const onActivated = ({ windowId }) => enqueue(() => collapseOthers(windowId));
if (localStorage.getItem(FOLLOW)) browser.tabs.onActivated.addListener(onActivated);

async function listenForSwitches() {
  const on = (await current()).settings.collapseOthers;
  if (on) localStorage.setItem(FOLLOW, "1");
  else localStorage.removeItem(FOLLOW);
  const listening = browser.tabs.onActivated.hasListener(onActivated);
  if (on && !listening) browser.tabs.onActivated.addListener(onActivated);
  if (!on && listening) browser.tabs.onActivated.removeListener(onActivated);
}
listenForSwitches();

browser.runtime.onStartup.addListener(() => {
  quiet = true;
  changed.clear();
  setTimeout(() => {
    quiet = false;
    enqueue(async () => {
      for (const w of await browser.windows.getAll()) await sortWindow(w.id, { adopt: true });
    });
  }, 6000);
});

browser.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "update") keepSortingByType();
  buildMenus();
  if (reason === "install") browser.runtime.openOptionsPage();
});

/** People who had the extension before there was a choice have made it. */
async function keepSortingByType() {
  const { settings } = await browser.storage.local.get("settings");
  if (settings) return;
  const saved = normalize({ ...defaults(), sortBy: "type" });
  sortedSave = JSON.stringify(saved); // an update moves no tabs
  await save(saved);
}

// ----------------------------------------------------------------- settings

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.settings) return;
  const before = normalize(changes.settings.oldValue);
  const after = normalize(changes.settings.newValue);
  cache = { settings: after, rules: compile(after) };
  // A remembered drag is for next time: it changes no menu and moves no tab.
  if (JSON.stringify(after) === quietSave) {
    quietSave = null;
    return;
  }
  listenForSwitches();
  buildMenus();
  if (JSON.stringify(after) === sortedSave) {
    sortedSave = null;
    return;
  }
  enqueue(() => applyChange(before, after));
});

async function applyChange(before, after) {
  // Restyle groups that are already open.
  const memory = await recall();
  for (const g of await browser.tabGroups.query({})) {
    const key = memory.keys[g.id];
    const a = look(before, key);
    const b = look(after, key);
    if (a && b && (a.title !== b.title || a.color !== b.color)) {
      await browser.tabGroups.update(g.id, { title: b.title, color: b.color });
    }
  }
  if (after.collapseOthers && !before.collapseOthers) {
    for (const w of await browser.windows.getAll()) await collapseOthers(w.id);
  }
  if (after.sortBy && before.sortBy !== after.sortBy) { // a loaded backup, say
    await sortEverything();
    return;
  }
  if (!after.auto || !after.sortBy) return;
  // Re-sort only the tabs whose group is different under the new rules.
  const [was, now] = [compile(before), compile(after)];
  for (const w of await browser.windows.getAll()) {
    const tabs = await browser.tabs.query({ windowId: w.id });
    const [a, b] = [decideAll(tabs, was), decideAll(tabs, now)];
    const dirty = new Set(tabs.filter((t) => a.get(t.id).key !== b.get(t.id).key).map((t) => t.id));
    if (dirty.size) await sortWindow(w.id, { dirty });
  }
}

async function sortEverything() {
  let moved = 0;
  for (const w of await browser.windows.getAll()) moved += (await sortWindow(w.id, { fresh: true })).moved;
  return { moved };
}

/** Changes between sorting by type and by website, and re-sorts every tab. */
async function chooseSort({ sortBy }) {
  const saved = normalize({ ...(await load()), sortBy });
  sortedSave = JSON.stringify(saved);
  cache = { settings: saved, rules: compile(saved) };
  await save(saved);
  return sortEverything();
}
let sortedSave = null; // settings whose tabs have already been sorted

/** "Always put this site in…": saves the rule and moves the site's tabs now. */
async function assign({ pattern, target, windowId }) {
  const { settings } = await current();
  const next = structuredClone(settings);
  const error = assignRule(next, pattern, target);
  if (error) return { error };

  const tabs = await browser.tabs.query({});
  const [a, b] = [compile(settings), compile(next)];
  const memory = await recall();
  const affected = new Set();
  for (const t of tabs) {
    // Choosing a group outranks an earlier manual move of the same tabs.
    const [was] = decideAll([t], a).values();
    const [now] = decideAll([t], b).values();
    if (was.key !== now.key || was.rule !== now.rule || was.how !== now.how) {
      affected.add(t.id);
      delete memory.held[t.id];
      memory.placed[t.id] = t.groupId;
    }
  }
  await remember(memory);
  cache = { settings: next, rules: b };
  await save(next);
  if (affected.size) await sortWindow(windowId, { dirty: affected });
  return {};
}

// -------------------------------------------------------------------- menus

const siteForMenu = (tab) => ruleFor(parseAddress(tab?.url));

let building = Promise.resolve();
function buildMenus() {
  building = building.then(async () => {
    const { settings } = await current();
    await browser.menus.removeAll();
    const item = (props) => browser.menus.create({ contexts: ["tab"], ...props });
    item({ id: "assign", title: "Always put this site in" });
    const choice = (id, title) => item({ id: `to:${id}`, parentId: "assign", title: title.replaceAll("&", "&&") });
    choice("auto", "Automatic");
    item({ id: "s1", parentId: "assign", type: "separator" });
    if (settings.custom.length) {
      for (const g of settings.custom) choice(`c:${g.id}`, g.title);
      item({ id: "s2", parentId: "assign", type: "separator" });
    }
    if (settings.sortBy !== "site") {
      for (const g of BUILTINS) choice(`b:${g.id}`, settings.builtin[g.id].title);
      item({ id: "s3", parentId: "assign", type: "separator" });
    }
    choice("never", "No group");
    item({ id: "new", parentId: "assign", title: "New group…" });
    item({ id: "sort", title: "Sort the tabs in this window" });
    item({ id: "ungroup", title: "Ungroup sorted tabs in this window" });
  }).catch((e) => console.error("Local Tab Groups:", e));
}

browser.menus.onShown.addListener(async (info, tab) => {
  if (!info.menuIds.includes("assign")) return;
  const site = siteForMenu(tab);
  await browser.menus.update("assign", {
    title: site ? `Always put ${site} in` : "Always put this site in",
    enabled: Boolean(site),
  });
  browser.menus.refresh();
});

browser.menus.onClicked.addListener((info, tab) => {
  const id = String(info.menuItemId);
  if (id === "sort") enqueue(() => sortWindow(tab.windowId, { fresh: true }));
  else if (id === "ungroup") enqueue(() => ungroupWindow(tab.windowId));
  else if (id === "new") openNewGroup(siteForMenu(tab));
  else if (id.startsWith("to:")) {
    const pattern = siteForMenu(tab);
    if (pattern) enqueue(() => assign({ pattern, target: id.slice(3), windowId: tab.windowId }));
  }
});

const openNewGroup = (site) =>
  browser.tabs.create({ url: browser.runtime.getURL(`options.html#new=${encodeURIComponent(site ?? "")}`) });

// ------------------------------------------------------- popup and shortcut

browser.commands.onCommand.addListener((name, tab) => {
  if (name === "sort-window" && tab) enqueue(() => sortWindow(tab.windowId, { fresh: true }));
});

const actions = {
  sort: ({ windowId }) => sortWindow(windowId, { fresh: true }),
  sortAll: sortEverything,
  chooseSort,
  ungroup: ({ windowId }) => ungroupWindow(windowId),
  assign,
  newGroup: ({ site }) => void openNewGroup(site),
};

browser.runtime.onMessage.addListener((msg) => {
  if (Object.hasOwn(actions, msg?.type)) return enqueue(() => actions[msg.type](msg));
});
