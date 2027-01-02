import { BUILTINS } from "./lib/groups.js";
import { compile, decideAll, parseAddress, hostLabel, parsePattern, siteLabel } from "./lib/match.js";
import { load, look, ruleLists, save } from "./lib/settings.js";
import { chip, h, plural } from "./ui.js";

const $ = (id) => document.getElementById(id);
const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
const windowId = tab.windowId;
const addr = parseAddress(tab.url);
let settings = await load();
let scope = null; // the address the drop-down applies to

const WHY = {
  yours: "You chose this.",
  builtin: "It’s on this group’s built-in list.",
  guess: "A guess from the address and page title.",
  site: "A group for this site alone, which needs at least two tabs.",
};

async function draw() {
  const bySite = settings.sortBy === "site";
  document.body.classList.toggle("asking", !settings.sortBy);
  $("choose").hidden = Boolean(settings.sortBy);
  for (const r of document.querySelectorAll("[name=sortBy]")) r.checked = r.value === settings.sortBy;
  $("auto").checked = settings.auto;
  $("site").hidden = !addr || addr.file;
  if (!addr || addr.file) return;

  const tabs = await browser.tabs.query({ windowId });
  const d = decideAll(tabs, compile(settings)).get(tab.id);
  const style = look(settings, d.key) ?? (d.how === "site" && { title: siteLabel(d.site), color: "grey" });
  $("host").textContent = hostLabel(addr.host);
  $("where").replaceChildren(...(style
    ? [chip(style.title, d.how === "site" ? undefined : style.color),
        h("span", { class: "quiet" }, settings.learned.includes(d.rule) ? "You dragged this site here before."
          : bySite && d.how === "site" ? "Every website gets its own group." : WHY[d.how])]
    : [h("span", { class: "quiet" }, d.how === "never" ? "You keep this site out of groups." : "This site stays out of groups.")]));

  const host = addr.host + (addr.port && `:${addr.port}`);
  const choices = [...new Set([host, addr.site])];
  const rules = choices.map((c) => parsePattern(c).text);
  const lists = ruleLists(settings).filter(([key]) => !(bySite && key.startsWith("b:")));
  const saved = lists.flatMap(([key, list]) =>
    rules.flatMap((r, i) => (list.includes(r) ? [{ key, choice: choices[i] }] : [])));
  scope ??= saved[0]?.choice ?? host;
  const target = saved.find((s) => s.choice === scope)?.key ?? "auto";

  const option = (value, label) => h("option", { value, selected: value === target }, label);
  $("target").replaceChildren(
    option("auto", "Automatic"),
    option("never", "No group"),
    ...(settings.custom.length
      ? [h("optgroup", { label: "Your groups" }, settings.custom.map((g) => option(`c:${g.id}`, g.title)))]
      : []),
    ...(bySite ? [] : [h("optgroup", { label: "Built-in groups" }, BUILTINS.map((g) => option(`b:${g.id}`, settings.builtin[g.id].title)))]),
    h("option", { value: "new" }, "New group…"),
  );

  $("scope").hidden = choices.length < 2;
  $("scope").replaceChildren(...choices.map((c, i) =>
    h("label", {},
      h("input", { type: "radio", name: "scope", checked: c === scope, onchange: () => { scope = c; draw(); } }),
      i === 0 ? `Only ${c === addr.host ? hostLabel(c) : c}` : `All of ${siteLabel(c)}`)));
}

const send = (msg) => browser.runtime.sendMessage({ windowId, ...msg });

$("auto").addEventListener("change", async () => {
  settings = await load();
  settings.auto = $("auto").checked;
  await save(settings);
});

$("target").addEventListener("change", async () => {
  const target = $("target").value;
  if (target === "new") {
    await send({ type: "newGroup", site: scope });
    window.close();
    return;
  }
  const reply = await send({ type: "assign", pattern: scope, target });
  $("result").textContent = reply?.error ?? "";
  settings = await load();
  draw();
});

async function chooseSort(sortBy) {
  const { moved } = await send({ type: "chooseSort", sortBy });
  settings = await load();
  await draw();
  $("result").textContent = moved ? `Moved ${plural(moved, "tab", "tabs")}.` : "Everything is already in place.";
}
for (const el of document.querySelectorAll("[data-sort]")) el.addEventListener("click", () => chooseSort(el.dataset.sort));
for (const el of document.querySelectorAll("[name=sortBy]")) el.addEventListener("change", () => chooseSort(el.value));

for (const [id, type] of [["sort", "sort"], ["sort-all", "sortAll"]]) {
  $(id).addEventListener("click", async () => {
    const { moved } = await send({ type });
    $("result").textContent = moved ? `Moved ${plural(moved, "tab", "tabs")}.` : "Everything is already in place.";
  });
}
$("ungroup").addEventListener("click", async () => {
  const { moved } = await send({ type: "ungroup" });
  $("result").textContent = moved
    ? `Ungrouped ${plural(moved, "tab", "tabs")}. They stay that way until you sort again or they open another site.`
    : "There are no sorted groups in this window.";
});
$("settings").addEventListener("click", async () => {
  await browser.runtime.openOptionsPage();
  window.close();
});

draw();
