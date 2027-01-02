import test from "node:test";
import assert from "node:assert/strict";
import { BUILTINS } from "../src/lib/groups.js";
import { learnDrag, ruleFor, unlearnDrag } from "../src/lib/learn.js";
import { compile, decide, decideAll, hostLabel, matches, parseAddress, parsePattern, siteOf } from "../src/lib/match.js";
import { assignRule, defaults, normalize } from "../src/lib/settings.js";
import { plan } from "../src/lib/plan.js";

const at = (url, title = "", settings = defaults()) => decide({ url, title }, compile(settings));
const is = (url, key, title, settings) => assert.equal(at(url, title, settings).key, key, `${url} “${title ?? ""}”`);

test("built-in addresses are valid and listed once", () => {
  const seen = new Map();
  for (const g of BUILTINS) for (const s of g.sites) {
    const p = parsePattern(s);
    assert.ok(!p.error, `${s}: ${p.error}`);
    assert.ok(!seen.has(p.text), `${s} is in ${seen.get(p.text)} and ${g.id}`);
    seen.set(p.text, g.id);
  }
});

test("known sites, most specific address first", () => {
  is("https://github.com/a/b", "b:dev");
  is("https://www.youtube.com/watch?v=1", "b:media");
  is("https://mail.google.com/mail/u/0/", "b:mail");
  is("https://docs.google.com/document/d/1", "b:docs");
  is("https://www.google.com/maps/place/Praha", "b:travel");
  is("https://www.google.com/mapsomething", "s:google.com");
  is("https://www.facebook.com/", "b:social");
  is("https://www.facebook.com/marketplace/item/1", "b:shopping");
  is("https://www.facebook.com/messages/t/1", "b:mail");
  is("https://www.amazon.co.uk/dp/1", "b:shopping");
  is("https://smile.amazon.de/", "b:shopping");
  is("https://amazon.evil.com/", "s:evil.com");
  is("https://notnpmjs.com/", "s:notnpmjs.com");
  is("https://www.bbc.co.uk/sport/football", "b:sports");
  is("https://www.bbc.co.uk/news", "b:news");
});

test("local network", () => {
  for (const u of ["http://localhost:3000/", "http://10.0.0.5:8006/", "http://192.168.1.1/", "http://172.20.0.2/",
    "http://nas/", "http://opnsense-01.lan/", "http://[::1]/", "http://[fd00::1]/", "http://grafana.home.arpa/", "http://100.100.1.1/"]) is(u, "b:lan");
  is("http://172.40.0.2/", "s:172.40.0.2");
  is("http://8.8.8.8/", "s:8.8.8.8");
});

test("guesses for sites on no list", () => {
  is("https://shop.example.com/", "b:shopping");
  is("https://www.fotoshop-brno.cz/", "b:shopping");
  is("https://grandmasrecipes.net/", "b:food");
  is("https://cs.stanford.edu/", "b:learn");
  is("https://www.energy.gov/", "b:gov");
  is("https://example.org/a", "b:food", "Pancake recipe with simple ingredients");
  is("https://example.org/a", "s:example.org", "Pancake recipe");
  is("https://photoshoptips.example/", "s:photoshoptips.example");
  is("https://publictransport.example/", "s:publictransport.example");
  is("https://martinfowler.com/", "s:martinfowler.com");
});

test("tabs of one site are guessed together", () => {
  const d = decideAll([
    { id: 1, url: "https://example.org/1", title: "Pancake recipe with ingredients" },
    { id: 2, url: "https://example.org/2", title: "About us" },
  ], compile(defaults()));
  assert.equal(d.get(1).key, "b:food");
  assert.equal(d.get(2).key, "b:food");
});

test("fallback choices", () => {
  const s = (fallback) => ({ ...defaults(), fallback });
  is("https://shop.example.com/", "s:example.com", "", s("site"));
  is("https://foo.example/", null, "", s("guess"));
  is("https://shop.example.com/", null, "", s("none"));
});

test("pages that aren't websites are skipped", () => {
  for (const u of ["about:blank", "about:newtab", "moz-extension://x/y", "", undefined, "about:reader?url=junk"]) assert.equal(at(u).how, "skip");
  is("about:reader?url=https%3A%2F%2Fgithub.com%2Fa", "b:dev");
  is("file:///home/a/x.pdf", "s:file:");
});

test("your own rules", () => {
  const s = defaults();
  s.custom.push({ id: "work", title: "Work", color: "blue", patterns: [] });
  for (const p of ["https://www.GitHub.com/MyOrg/", "10.0.0.5:3000", "10.1.*", "title:Invoice", "nas", "rockauto.*", "škoda.cz"]) {
    assert.equal(assignRule(s, p, "c:work"), null, p);
  }
  is("https://github.com/myorg/repo", "c:work", "", s);
  is("https://github.com/other", "b:dev", "", s);
  is("http://10.0.0.5:3000/x", "c:work", "", s);
  is("http://10.0.0.5:3001/x", "b:lan", "", s);
  is("http://10.1.7.7/", "c:work", "", s);
  is("https://foo.example/", "c:work", "Your invoice #4", s);
  is("https://nas.example.com/", "c:work", "", s);
  is(new URL("https://www.škoda.cz/").href, "c:work", "", s);
  assignRule(s, "github.com/myorg/", "never");
  assert.equal(at("https://github.com/myorg/repo", "", s).how, "never");
  assert.equal(s.custom[0].patterns.includes("github.com/myorg/"), false);
});

test("bad rules are refused", () => {
  for (const p of ["", "   ", "two words", "*", "title:", "http://", "exa$mple.*"]) assert.ok(parsePattern(p).error, p);
});

test("sites", () => {
  assert.equal(siteOf("a.b.example.co.uk"), "example.co.uk");
  assert.equal(siteOf("me.github.io"), "me.github.io");
  assert.equal(siteOf("10.0.0.1"), "10.0.0.1");
});

test("normalize survives junk", () => {
  for (const x of [null, 5, "x", [], { custom: [null, 3, { id: "<x>", title: 4, color: "mauve", patterns: [1, "a b", "ok.com"] }], builtin: 7, minTabs: 99, never: "no" }]) {
    const n = normalize(x);
    assert.deepEqual(normalize(n), n);
  }
  assert.deepEqual(normalize(defaults()), defaults());
});

// ---- planning
const T = (id, url, groupId = -1, more = {}) => ({ id, url, title: "", status: "complete", pinned: false, groupId, ...more });
const P = (tabs, o = {}) => plan({ tabs, groupKeys: new Map(), held: new Set(), dirty: null, rules: compile(o.settings ?? defaults()), minTabs: 1, minSiteTabs: 2, ...o });

test("named groups start with one tab, single-site groups with two", () => {
  const keys = (tabs, o) => P(tabs, o).moves.map((m) => m.key);
  assert.deepEqual(keys([T(1, "https://github.com"), T(2, "https://shop.example.com"), T(3, "https://alone.example")]), ["b:dev", "b:shopping"]);
  assert.deepEqual(keys([T(1, "https://alone.example"), T(2, "https://alone.example/2")]), ["s:alone.example"]);
  assert.deepEqual(keys([T(1, "https://github.com")], { minTabs: 2 }), []);
});

test("the old default of two tabs is updated, a chosen number is kept", () => {
  assert.equal(normalize({ version: 1, minTabs: 2 }).minTabs, 1);
  assert.equal(normalize({ version: 1, minTabs: 3 }).minTabs, 3);
  assert.equal(normalize({ version: 2, minTabs: 2 }).minTabs, 2);
});

test("pinned, held and hand-made are left alone", () => {
  const r = P([
    T(1, "https://github.com"), T(2, "https://gitlab.com"), T(3, "https://github.com", -1, { pinned: true }),
    T(4, "https://github.com"), T(5, "https://github.com", 77), T(6, "https://alone.example"),
  ], { held: new Set([4]) });
  assert.deepEqual(r.moves.map((m) => [m.key, m.tabIds]), [["b:dev", [1, 2]]]);
  assert.deepEqual(r.ungroup, []);
});

test("opening a tab only disturbs its own group", () => {
  const tabs = [T(1, "https://github.com"), T(2, "https://amazon.com"), T(3, "https://ebay.com"), T(4, "https://gitlab.com")];
  const r = P(tabs, { dirty: new Set([4]) });
  assert.deepEqual(r.moves.map((m) => [m.key, m.tabIds]), [["b:dev", [1, 4]]]);
});

test("a tab that navigates away leaves its group", () => {
  const groupKeys = new Map([[9, "b:dev"]]);
  const tabs = [T(1, "https://github.com", 9), T(2, "https://alone.example", 9)];
  assert.deepEqual(P(tabs, { groupKeys, dirty: new Set([2]) }).ungroup, [2]);
  assert.deepEqual(P([tabs[0], T(2, "about:newtab", 9)], { groupKeys, dirty: new Set([2]) }).ungroup, []);
});

test("a site keeps its group when a later title suggests another", () => {
  const groupKeys = new Map([[9, "s:example.org"]]);
  const tabs = [T(1, "https://example.org/1", 9), T(2, "https://example.org/2", 9), T(3, "https://example.org/3", -1, { title: "recipe ingredients cooking" })];
  assert.deepEqual(P(tabs, { groupKeys, dirty: new Set([3]) }).moves.map((m) => [m.groupId, m.tabIds]), [[9, [3]]]);
});

test("a split view moves only when both halves agree", () => {
  const a = T(1, "https://github.com", -1, { splitViewId: 5 });
  assert.deepEqual(P([a, T(2, "https://ebay.com", -1, { splitViewId: 5 }), T(3, "https://gitlab.com"), T(4, "https://pypi.org")]).moves[0].tabIds, [3, 4]);
  assert.deepEqual(P([a, T(2, "https://gitlab.com", -1, { splitViewId: 5 })]).moves[0].tabIds, [1, 2]);
});

test("your own sites group from the first tab", () => {
  const settings = defaults();
  assignRule(settings, "alone.example", "b:docs");
  assert.equal(P([T(1, "https://alone.example")], { settings, minTabs: 5 }).moves.length, 1);
});

// ---- learning from dragged tabs
const drag = (s, leaning, url, key, title = "") => learnDrag({
  settings: s, leaning, key, host: ruleFor(parseAddress(url)), decision: at(url, title, s),
});

test("one drag teaches a site that is on no list", () => {
  const s = defaults(), lean = {};
  assert.equal(drag(s, lean, "https://www.solo.example/a", "b:food"), "learned");
  is("https://solo.example/other", "b:food", "", s);
  assert.deepEqual(s.learned, ["solo.example"]);
  assert.equal(drag(s, lean, "https://solo.example/a", "b:food"), null);
  assert.equal(drag(s, lean, "https://solo.example/a", "b:games"), "learned");
  is("https://solo.example/", "b:games", "", s);
  assert.deepEqual(normalize(s), s);
});

test("a wrong guess is corrected by one drag", () => {
  const s = defaults();
  is("https://shop.example.com/", "b:shopping", "", s);
  assert.equal(drag(s, {}, "https://shop.example.com/", "b:games"), "learned");
  is("https://shop.example.com/x", "b:games", "", s);
});

test("a listed site takes two drags to the same group", () => {
  const s = defaults(), lean = {};
  assert.equal(drag(s, lean, "https://github.com/a", "b:docs"), "leaning");
  is("https://github.com/a", "b:dev", "", s);
  assert.equal(drag(s, lean, "https://github.com/a", "b:games"), "leaning");
  assert.equal(drag(s, lean, "https://github.com/b", "b:games"), "learned");
  is("https://github.com/a", "b:games", "", s);
  assert.deepEqual(lean, {});
});

test("typed rules, single-site groups and hand-made groups teach nothing", () => {
  const s = defaults();
  assignRule(s, "solo.example", "b:docs");
  assignRule(s, "private.example", "never");
  for (const u of ["https://solo.example/", "https://a.solo.example/", "https://private.example/"]) assert.equal(drag(s, {}, u, "b:food"), null);
  assert.equal(drag(s, {}, "https://other.example/", "s:foo.example"), null);
  assert.equal(drag(s, {}, "https://other.example/", undefined), null);
  assert.deepEqual(s.learned, []);
});

test("dragging back out forgets only what dragging taught", () => {
  const s = defaults();
  drag(s, {}, "https://solo.example/", "b:food");
  const out = (url, key) => unlearnDrag({ settings: s, key, host: ruleFor(parseAddress(url)), decision: at(url, "", s) });
  assert.equal(out("https://github.com/", "b:dev"), false);
  assert.equal(out("https://solo.example/", "b:food"), true);
  is("https://solo.example/", "s:solo.example", "", s);
});

test("ports are learned separately, and the list has a limit", () => {
  const s = defaults(), lean = {};
  for (let i = 0; i < 2; i++) drag(s, lean, "http://10.0.0.5:3000/", "b:docs");
  is("http://10.0.0.5:3000/x", "b:docs", "", s);
  is("http://10.0.0.5:8006/", "b:lan", "", s);
  for (let i = 0; i < 320; i++) drag(s, lean, `https://s${i}.example/`, "b:food");
  assert.equal(s.learned.length, 300);
  is("https://s0.example/", "s:s0.example", "", s);
  is("https://s319.example/", "b:food", "", s);
});

test("looking rules up by host gives the same answers as trying each one", () => {
  const rules = compile(defaults());
  const everything = [...rules.builtin.byHost.values()].flat().concat(rules.builtin.others);
  for (const { pat } of everything) {
    const url = `https://x.${(pat.host ?? "").replace("*", "com")}${pat.path ?? ""}`;
    const addr = parseAddress(url);
    const best = everything.filter((r) => matches(r.pat, addr, "")).sort((a, b) => b.pat.rank - a.pat.rank)[0];
    assert.equal(at(url).key, best.key, url);
  }
});

test("hosts are shown in full", () => {
  assert.equal(hostLabel("en.wikipedia.org"), "en.wikipedia.org");
  assert.equal(hostLabel("github.com"), "github.com");
  assert.equal(hostLabel("10.0.0.5"), "10.0.0.5");
});

// ---- sorting by website
const bySite = () => ({ ...defaults(), sortBy: "site" });

test("sorting by website ignores types but not your own groups", () => {
  const s = bySite();
  is("https://www.youtube.com/watch", "s:youtube.com", "", s);
  is("https://docs.google.com/x", "s:google.com", "", s);
  is("https://en.wikipedia.org/wiki/A", "s:wikipedia.org", "", s);
  is("https://shop.example.co.uk/", "s:example.co.uk", "Buy now: price and cart", s);
  is("http://10.0.0.5:8006/", "s:10.0.0.5", "", s);
  s.custom.push({ id: "w", title: "W", color: "blue", patterns: ["github.com"] });
  s.builtin.food.extra.push("solo.example");
  s.never.push("private.example");
  is("https://github.com/a", "c:w", "", s);
  is("https://solo.example/", "s:solo.example", "", s);
  assert.equal(at("https://private.example/", "", s).how, "never");
  s.sortBy = "type";
  is("https://solo.example/", "b:food", "", s);
});

test("sorting by website can group a single tab", () => {
  const moves = P([T(1, "https://youtube.com/1"), T(2, "https://github.com")], { settings: bySite(), minSiteTabs: 1 }).moves;
  assert.deepEqual(moves.map((m) => m.key), ["s:youtube.com", "s:github.com"]);
});

test("the choice is asked once: only new installs start without one", () => {
  assert.equal(normalize(undefined).sortBy, null);
  assert.equal(normalize(defaults()).sortBy, null);
  assert.equal(normalize({ version: 2, auto: true }).sortBy, "type");
  assert.equal(normalize({ version: 3, sortBy: "site" }).sortBy, "site");
  assert.equal(normalize({ version: 3, sortBy: "x" }).sortBy, null);
});

test("by website, only your own groups learn from drags", () => {
  const s = bySite();
  s.custom.push({ id: "w", title: "W", color: "blue", patterns: [] });
  assert.equal(drag(s, {}, "https://github.com/", "b:food"), null);
  assert.equal(drag(s, {}, "https://github.com/", "c:w"), "learned");
  is("https://github.com/", "c:w", "", s);
});
