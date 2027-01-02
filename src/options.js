import { BUILTINS, COLORS, LOCAL_NETWORK_NOTE } from "./lib/groups.js";
import { compile, decide, parsePattern, siteLabel } from "./lib/match.js";
import { assignRule, defaults, load, look, newId, normalize, ruleLists, save } from "./lib/settings.js";
import { chip, h, plural } from "./ui.js";

const $ = (id) => document.getElementById(id);
let settings = await load();
let helpOpen = false; // "What can I type?"
let view = "general"; // or "never", "backup", or the key of a group

/**
 * Applies one edit to the newest saved settings, then saves and redraws.
 * Edits wait for each other, so two quick ones can't overwrite one another.
 */
let edits = Promise.resolve();
function edit(change) {
  const run = edits.then(async () => {
    settings = await load();
    change(settings);
    settings = normalize(settings);
    await save(settings);
    draw();
  });
  edits = run.catch((e) => console.error("Local Tab Groups:", e));
  return run;
}

const nameOf = (key) => (key === "never" ? "sites to leave alone" : look(settings, key).title);

// ------------------------------------------------------------------- groups

function ruleEditor(key, list) {
  const error = h("p", { class: "error", role: "alert", hidden: true });
  const input = h("input", {
    type: "text", placeholder: "Add a site, then press Enter", spellcheck: "false", autocomplete: "off",
    "aria-label": `Add a site to ${nameOf(key)}`, "data-add": key, "data-focus": `add ${key}`,
    onkeydown: (e) => { if (e.key === "Enter") add(); },
    onblur: () => { if (input.value.trim()) add(); },
  });
  async function add() {
    const typed = input.value.trim();
    if (!typed) return;
    // Several addresses can be pasted at once, one per line or space.
    const words = typed.split(/[\s,]+/).filter(Boolean);
    const several = !/^title:/i.test(typed) && words.every((x) => /[.:]/.test(x));
    const parts = several ? words : [typed];
    const bad = parts.map((p) => parsePattern(p).error).find(Boolean);
    if (bad) {
      error.textContent = bad;
      error.hidden = false;
      return;
    }
    input.value = "";
    error.hidden = true;
    await edit((s) => { for (const p of parts) assignRule(s, p, key); });
    document.querySelector(`[data-add="${CSS.escape(key)}"]`)?.focus();
  }
  const help = $("address-help").content.cloneNode(true);
  const details = help.querySelector("details");
  details.open = helpOpen;
  details.addEventListener("toggle", () => { helpOpen = details.open; });
  return [
    h("div", { class: "adder" }, input, h("button", { type: "button", "data-focus": `adding ${key}`, onclick: add }, "Add")),
    error,
    h("ul", { class: "rules" }, list.map((rule) =>
      h("li", {}, h("span", {}, rule),
        settings.learned.includes(rule) && h("span", { class: "from quiet" }, "remembered"),
        h("button", { type: "button", "aria-label": `Remove ${rule}`, "data-focus": `remove ${rule}`, title: "Remove", onclick: () => edit((s) => { assignRule(s, rule, "auto"); }) }, "×")))),
    help,
  ];
}

function groupItem(key, style, count, off = false) {
  return h("button", {
    type: "button", class: off ? "item off" : "item", "data-view": key, "data-focus": `view ${key}`,
    "aria-label": `${style.title}, ${off ? "off" : plural(count, "site", "sites")}`,
  }, chip(style.title, style.color), h("span", { class: "count quiet" }, off ? "Off" : count));
}

/** The panel for one group. */
function groupPanel(key) {
  const yours = key.startsWith("c:");
  const id = key.slice(2);
  const find = (s) => (yours ? s.custom.find((g) => g.id === id) : s.builtin[id]);
  const style = find(settings);
  const preset = BUILTINS.find((g) => !yours && g.id === id);
  const list = yours ? style.patterns : style.extra;

  const name = h("span", { class: "name", "data-value": style.title });
  name.append(h("input", {
    type: "text", value: style.title, maxLength: 60, size: 1, spellcheck: "false", "aria-label": "Group name",
    "data-name": key, "data-focus": `name ${key}`,
    oninput: (e) => { name.dataset.value = e.target.value; },
    onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); },
    onblur: (e) => {
      const title = e.target.value.trim();
      if (title && title !== style.title) edit((s) => { const g = find(s); if (g) g.title = title; });
      else name.dataset.value = e.target.value = style.title;
    },
  }));

  return [
    h("div", { class: "title" }, name, yours
      ? h("button", { type: "button", id: "delete", "data-focus": "delete", onclick: () => {
          if (list.length && !confirm(`Delete “${style.title}” and the ${plural(list.length, "site", "sites")} in it?`)) return;
          view = "general";
          edit((s) => { s.custom = s.custom.filter((g) => g.id !== id); });
        } }, "Delete group")
      : h("label", { class: "power" }, "Use this group", h("input", {
          type: "checkbox", role: "switch", checked: style.enabled, "data-focus": `toggle ${id}`,
          onchange: (e) => { const on = e.target.checked; edit((s) => { s.builtin[id].enabled = on; }); },
        }))),
    h("fieldset", { class: "swatches", "aria-label": "Colour" }, COLORS.map((c) => h("input", {
      type: "radio", name: "color", value: c, title: c, "aria-label": c, "data-color": c, checked: c === style.color,
      "data-focus": `color ${c} ${key}`,
      onchange: () => edit((s) => { find(s).color = c; }),
    }))),
    h("h2", {}, yours ? "Sites" : "Sites you added"),
    ruleEditor(key, list),
    preset && [
      h("h2", {}, "Included sites"),
      preset.localNetwork
        ? h("p", { class: "quiet" }, `Includes ${LOCAL_NETWORK_NOTE}.`)
        : h("ul", { class: "known" }, [...preset.sites].sort().map((site) => h("li", {}, site))),
    ],
  ].flat();
}

document.querySelector("nav").addEventListener("click", (e) => {
  const item = e.target.closest("[data-view]");
  if (!item) return;
  view = item.dataset.view;
  draw();
  document.querySelector("main").scrollTop = 0;
});

// Redrawing between a mouse press and its release would swallow the click, for
// example when leaving a name field by clicking a colour.
let pressed = false;
let waiting = false;
addEventListener("pointerdown", () => { pressed = true; }, true);
for (const type of ["pointerup", "pointercancel", "blur"]) {
  addEventListener(type, (e) => {
    if (type === "blur" && e.target !== window) return; // a field, not the window
    setTimeout(() => {
      pressed = false;
      if (waiting) draw();
    });
  }, true);
}

function draw() {
  if (pressed) {
    waiting = true;
    return;
  }
  waiting = false;
  const { focus } = document.activeElement?.dataset ?? {};
  const typed = document.activeElement?.type === "text" ? document.activeElement.value : null;
  drawAll();
  if (!focus) return;
  const el = document.querySelector(`[data-focus="${CSS.escape(focus)}"]`);
  if (el && typed !== null) { // keep what is being typed
    el.value = typed;
    if (el.dataset.name) el.parentElement.dataset.value = typed;
  }
  el?.focus({ preventScroll: true });
}

// The same tabs sorted both ways, for the welcome screen.
const EXAMPLE = {
  type: [["Shopping", "orange", "USB-C cable", "Desk lamp"], ["Video & music", "red", "How to fix a tap", "Concert film", "Album of the week"]],
  site: [["amazon.com", "green", "USB-C cable"], ["ikea.com", "blue", "Desk lamp"], ["youtube.com", "red", "How to fix a tap", "Concert film"], ["spotify.com", "purple", "Album of the week"]],
};
for (const [sort, sets] of Object.entries(EXAMPLE)) {
  $(`by-${sort}`).append(...sets.map(([title, color, ...tabs]) =>
    h("span", { class: "set", "data-color": color }, chip(title, color), h("span", { class: "tabs" }, tabs.map((t) => h("span", {}, t))))));
}

async function chooseSort(sortBy) {
  await edits;
  const { moved } = await browser.runtime.sendMessage({ type: "chooseSort", sortBy });
  settings = await load();
  draw();
  $("sorted").textContent = moved ? `Sorted by ${sortBy === "site" ? "website" : "type"}. Moved ${plural(moved, "tab", "tabs")}.` : "Everything is already in place.";
}
for (const button of document.querySelectorAll("[data-sort]")) {
  button.addEventListener("click", () => chooseSort(button.dataset.sort));
}
for (const radio of document.querySelectorAll("[name=sortBy]")) {
  radio.addEventListener("change", () => chooseSort(radio.value));
}

function drawAll() {
  document.body.classList.toggle("asking", !settings.sortBy);
  $("welcome").hidden = Boolean(settings.sortBy);
  const bySite = settings.sortBy === "site";
  if (bySite && view.startsWith("b:")) view = "general";
  $("builtin").hidden = $("builtin-title").hidden = $("fallback").hidden = bySite;
  for (const r of document.querySelectorAll("[name=sortBy]")) r.checked = r.value === settings.sortBy;
  $("sort-help").textContent = bySite
    ? "Every website gets its own group. Switching sorts all your open tabs again."
    : "Similar websites share a group, such as Shopping or News. Switching sorts all your open tabs again.";
  $("learn-help").textContent = `${bySite
    ? "A website goes to the group of yours you dragged it into last time. Addresses you typed yourself never change."
    : "A site goes to the group you dragged it into last time. Sites on a built-in list take two drags, and addresses you typed yourself never change."
  } Nothing is remembered from private windows. For a group you made in Firefox, first add one here with the same name.`;
  $("min-help").textContent = bySite
    ? "Raise this to keep websites with only a tab or two out of groups."
    : "Sites you added yourself never wait. A group for a single site always needs at least two.";
  if (view[1] === ":" && !look(settings, view)) view = "general"; // deleted elsewhere
  $("custom").replaceChildren(...(settings.custom.length
    ? settings.custom.map((g) => groupItem(`c:${g.id}`, g, g.patterns.length))
    : [h("p", { class: "empty quiet" }, "None yet")]));
  $("builtin").replaceChildren(...BUILTINS.map((g) => {
    const s = settings.builtin[g.id];
    return groupItem(`b:${g.id}`, s, g.sites.length + s.extra.length, !s.enabled);
  }));
  for (const item of document.querySelectorAll("nav [data-view]")) {
    if (item.dataset.view === view) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }

  const isGroup = view[1] === ":";
  $("general").hidden = view !== "general";
  $("never").hidden = view !== "never";
  $("backup-view").hidden = view !== "backup";
  $("group").hidden = !isGroup;
  $("group").dataset.color = isGroup ? look(settings, view).color : "";
  $("group").replaceChildren(...(isGroup ? groupPanel(view).flat(2).filter(Boolean) : []));
  $("never-rules").replaceChildren(...(view === "never" ? ruleEditor("never", settings.never) : []));
  $("auto").checked = settings.auto;
  $("collapse").checked = settings.collapseOthers;
  $("learn").checked = settings.learn;
  $("forget-line").hidden = !settings.learned.length;
  $("forget").textContent = `Forget ${plural(settings.learned.length, "remembered site", "remembered sites")}`;
  $("min").value = settings.minTabs;
  for (const r of document.querySelectorAll("[name=fallback]")) r.checked = r.value === settings.fallback;
  tryAddress();
}

async function addGroup(site = "") {
  const id = newId();
  view = `c:${id}`;
  await edit((s) => {
    const used = new Set(s.custom.map((g) => g.color));
    s.custom.push({ id, title: "New group", color: COLORS.find((c) => !used.has(c)) ?? "blue", patterns: [] });
    if (site) assignRule(s, site, `c:${id}`);
  });
  const name = document.querySelector(`[data-name="c:${id}"]`);
  name?.select();
}
$("add").addEventListener("click", () => addGroup());

// -------------------------------------------------------------- other settings

$("auto").addEventListener("change", (e) => edit((s) => { s.auto = e.target.checked; }));
$("collapse").addEventListener("change", (e) => edit((s) => { s.collapseOthers = e.target.checked; }));
$("learn").addEventListener("change", (e) => edit((s) => { s.learn = e.target.checked; }));
$("forget").addEventListener("click", async () => {
  await edit((s) => { for (const rule of [...s.learned]) assignRule(s, rule, "auto"); });
  await browser.storage.local.remove("leaning");
});
$("min").addEventListener("change", (e) => edit((s) => { s.minTabs = Math.min(10, Math.max(1, Math.round(e.target.valueAsNumber) || 1)); }));
$("fallback").addEventListener("change", (e) => edit((s) => { s.fallback = e.target.value; }));

$("sort").addEventListener("click", async () => {
  const { moved } = await browser.runtime.sendMessage({ type: "sortAll" });
  $("sorted").textContent = moved ? `Moved ${plural(moved, "tab", "tabs")}.` : "Everything is already in place.";
});

function tryAddress() {
  const typed = $("try").value.trim();
  if (!typed) return $("tried").replaceChildren();
  const url = /^[a-z][a-z0-9+.-]*:/i.test(typed) && !/^[^/]+:\d/.test(typed) ? typed : `http://${typed}`;
  const d = decide({ url, title: "" }, compile(settings));
  const style = look(settings, d.key) ?? (d.how === "site" ? { title: siteLabel(d.site) } : null);
  const why = {
    yours: settings.learned.includes(d.rule) ? " because you dragged it there before" : ` because you added ${d.rule}`,
    builtin: d.rule ? ` because it includes ${d.rule}` : " because it’s a private address",
    guess: ", a guess from the address. The page title may change it.",
    site: settings.sortBy !== "site" && settings.fallback === "guess-site" && d.site !== "file:"
      ? ", its own group, unless the page title suggests a category." : ", its own group.",
  }[d.how];
  if (style) return $("tried").replaceChildren("Goes in ", chip(style.title, style.color), why);
  $("tried").replaceChildren({
    skip: "That isn’t a web address.",
    never: `Stays ungrouped because you added ${d.rule}.`,
  }[d.how] ?? "Stays ungrouped.");
}
$("try").addEventListener("input", tryAddress);

// ------------------------------------------------------------------- backup

$("export").addEventListener("click", async () => {
  const blob = new Blob([JSON.stringify(await load(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  h("a", { href: url, download: "local-tab-groups.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
$("import").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const [file] = $("file").files;
  $("file").value = "";
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch { /* handled below */ }
  if (!data?.builtin && !data?.custom) {
    $("backup").textContent = "That file doesn’t hold Local Tab Groups settings. Choose one made with “Save to a file”.";
    return;
  }
  await edit((s) => { Object.assign(s, normalize(data)); });
  const rules = ruleLists(settings).reduce((n, [, l]) => n + l.length, 0);
  $("backup").textContent = `Loaded ${plural(settings.custom.length, "group", "groups")} and ${plural(rules, "address", "addresses")}.`;
});
$("reset").addEventListener("click", async () => {
  if (!confirm("Restore the default settings? This deletes your own groups and every site you added.")) return;
  await edit((s) => { Object.assign(s, defaults(), { sortBy: s.sortBy }); });
  await browser.storage.local.remove("leaning");
  $("backup").textContent = "Defaults restored.";
});

// Changes made elsewhere (the popup, the tab menu, another settings tab).
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.settings) return;
  const next = normalize(changes.settings.newValue);
  if (JSON.stringify(next) === JSON.stringify(settings)) return;
  settings = next;
  draw();
});

draw();

const fromMenu = () => {
  const m = /^#new=(.*)$/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, "", location.pathname);
  addGroup(decodeURIComponent(m[1]));
};
addEventListener("hashchange", fromMenu);
fromMenu();
