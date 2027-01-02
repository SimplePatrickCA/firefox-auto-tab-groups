// Decides which group an address belongs to. Pure logic: no tabs are touched
// here and nothing is fetched.

import { BUILTINS } from "./groups.js";

// ---------------------------------------------------------------- addresses

const SECOND_LEVEL = new Set(
  "co com org net gov edu ac gob gouv govt go or ne nom mil sch nhs police ltd plc gc".split(" "),
);
const SHARED_HOSTS = new Set(
  ("github.io gitlab.io pages.dev workers.dev vercel.app netlify.app herokuapp.com blogspot.com " +
    "web.app firebaseapp.com azurewebsites.net onrender.com fly.dev ts.net gov.bc.ca").split(" "),
);

export const isIPv4 = (host) =>
  /^\d{1,3}(\.\d{1,3}){3}$/.test(host) && host.split(".").every((n) => Number(n) < 256);
const isIP = (host) => host.startsWith("[") || isIPv4(host);

// The same few hosts come up again and again, so remember their suffixes.
const suffixes = new Map();

/** The public suffix of a hostname: "co.uk" for "news.bbc.co.uk". */
function suffixOf(host) {
  let suffix = suffixes.get(host);
  if (suffix === undefined) {
    suffix = findSuffix(host);
    if (suffixes.size >= 2000) suffixes.clear();
    suffixes.set(host, suffix);
  }
  return suffix;
}

function findSuffix(host) {
  const labels = host.split(".");
  if (labels.length < 2) return "";
  const known = globalThis.browser?.publicSuffix?.getKnownSuffix?.(host);
  if (known) return known;
  // Older Firefox versions have no publicSuffix API, so use a short list.
  for (let n = Math.min(3, labels.length - 1); n >= 2; n--) {
    const tail = labels.slice(-n).join(".");
    if (SHARED_HOSTS.has(tail)) return tail;
  }
  if (labels.length > 2 && labels.at(-1).length === 2 && SECOND_LEVEL.has(labels.at(-2))) {
    return labels.slice(-2).join(".");
  }
  return labels.at(-1);
}

/** "news.bbc.co.uk" -> "bbc.co.uk". IPs and one-word hosts stay as they are. */
export function siteOf(host) {
  if (!host || isIP(host) || !host.includes(".")) return host;
  const suffix = suffixOf(host);
  if (host === suffix) return host;
  return `${host.slice(0, -suffix.length - 1).split(".").at(-1)}.${suffix}`;
}

/** How a site is shown to people (undoes punycode where Firefox can). */
export function siteLabel(site) {
  if (site === "file:") return "Local files";
  try {
    return globalThis.browser?.publicSuffix?.getDomain?.(site, { encoding: "display" }) || site;
  } catch {
    return site;
  }
}

/** The same for a full host: "en.wikipedia.org" stays as it is. */
export function hostLabel(host) {
  const site = siteOf(host);
  return host.slice(0, host.length - site.length) + siteLabel(site);
}

export function parseAddress(url) {
  if (!url) return null;
  let u;
  try {
    u = new URL(url);
    if (u.protocol === "about:" && u.pathname === "reader") {
      u = new URL(new URLSearchParams(u.search).get("url"));
    }
  } catch {
    return null;
  }
  if (u.protocol === "file:") {
    return { host: "", port: "", path: u.pathname.toLowerCase(), site: "file:", file: true };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const host = u.hostname.replace(/\.$/, "").replace(/^www\./, "");
  if (!host) return null;
  return {
    host,
    port: u.port,
    path: (u.pathname + u.search).toLowerCase(),
    site: siteOf(host),
  };
}

export function isLocalNetwork(host) {
  if (host.startsWith("[")) return /^\[(::1\]|f[cd]|fe[89ab])/.test(host);
  if (isIPv4(host)) {
    const [a, b] = host.split(".").map(Number);
    return (
      a === 10 || a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT, used by Tailscale
    );
  }
  return !host.includes(".") || /\.(local|lan|home|internal|localdomain|localhost|test|home\.arpa)$/.test(host);
}

// ----------------------------------------------------------------- patterns

const escapeRe = (s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
const globRe = (s) => s.split("*").map(escapeRe).join(".*");

/**
 * Turns one line typed by the user into something that can be matched.
 * Returns { error } when the line makes no sense.
 */
export function parsePattern(line) {
  let s = String(line).trim();
  if (!s) return { error: "Type an address first." };

  const title = /^title:\s*(.*)$/i.exec(s);
  if (title) {
    const text = title[1].trim().toLowerCase();
    return text
      ? { text: `title:${text}`, type: "title", words: text, rank: 6000 + text.length }
      : { error: "Add the words to look for after “title:”." };
  }

  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/#.*$/, "");
  if (/\s/.test(s)) return { error: "An address can’t contain spaces. To match page titles, start with “title:”." };

  const cut = s.search(/[/?]/);
  let hostPort = (cut < 0 ? s : s.slice(0, cut)).toLowerCase();
  let path = cut < 0 ? "" : s.slice(cut).toLowerCase();
  if (path === "/") path = "";
  hostPort = hostPort.replace(/^[^@]*@/, "");

  let port = "";
  const p = /^(\[[^\]]*\]|[^:]*):(\d+)$/.exec(hostPort);
  if (p) [, hostPort, port] = p;

  let host = hostPort.replace(/^\*\./, "").replace(/^\.+|\.+$/g, "").replace(/^www\./, "");
  if (!host || host === "*") return { error: "Add a site name, such as example.com." };

  if (/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*\.[a-z]+$/.test(host) && !host.includes("xn--")) {
    // An ordinary name needs no further checks. This is nearly every rule.
  } else if (!host.includes("*")) {
    try {
      host = new URL(`http://${host}`).hostname; // also converts é, ř… to punycode
    } catch {
      return { error: "That isn’t a valid address." };
    }
  } else if (!/^[a-z0-9.*_-]+$/.test(host)) {
    return { error: "That isn’t a valid address." };
  }

  const out = { text: host + (port && `:${port}`) + path, host, port, path };
  if (host.includes("*")) {
    if (/^[^*]+\.\*$/.test(host) && !/^[\d.]+\.\*$/.test(host)) {
      out.type = "anySuffix"; // amazon.*
      out.name = host.slice(0, -2);
      out.rank = 200 + host.length;
    } else {
      out.type = "glob"; // 10.0.*  or  *-staging.example.com
      out.re = new RegExp(`^${globRe(host)}$`);
      out.rank = 300 + host.length;
    }
  } else if (!host.includes(".") && !isIP(host) && host !== "localhost") {
    out.type = "word"; // nas, youtube
    out.rank = 100 + host.length;
  } else {
    out.type = "domain";
    out.rank = 1000 + host.length;
  }
  if (path.includes("*")) out.pathRe = new RegExp(`^${globRe(path)}`);
  if (path) out.rank += 2000 + path.length;
  if (port) out.rank += 1500;
  return out;
}

export function matches(pat, addr, title) {
  if (pat.type === "title") return title.toLowerCase().includes(pat.words);
  if (!addr || addr.file) return false;
  const { host } = addr;

  let ok;
  if (pat.type === "domain") {
    ok = host === pat.host || host.endsWith(`.${pat.host}`);
  } else if (pat.type === "glob") {
    ok = pat.re.test(host);
  } else {
    if (isIP(host)) return false;
    const suffix = suffixOf(host);
    const name = suffix ? host.slice(0, -suffix.length - 1) : host;
    ok = pat.type === "word"
      ? name.split(".").includes(pat.host)
      : name === pat.name || name.endsWith(`.${pat.name}`);
  }
  if (!ok) return false;
  if (pat.port && pat.port !== addr.port) return false;
  if (!pat.path) return true;
  if (pat.pathRe) return pat.pathRe.test(addr.path);
  if (!addr.path.startsWith(pat.path)) return false;
  const next = addr.path[pat.path.length];
  return next === undefined || /[/?]$/.test(pat.path) || /[/?&=]/.test(next);
}

// ------------------------------------------------------------------ guesses

// Everyday words that contain a hint by accident.
const LOOKALIKES = /photoshop|workshop|bishop|transport|passport|restore|sometimes|filmora/g;

const HINTS = BUILTINS.map((g) => ({
  id: g.id,
  label: new Set(g.hints.label),
  host: g.hints.host,
  tld: g.hints.tld ?? [],
  path: new Set(g.hints.path),
  title: new Set(g.hints.title),
}));

const ENOUGH = 2;

/**
 * Guesses a category from several pages of one site, so that all of its tabs
 * end up together. Returns a built-in group id or null.
 */
export function guessCategory(pages, enabledIds) {
  const addr = pages[0].addr;
  if (!addr || addr.file || isIP(addr.host)) return null;
  const suffix = suffixOf(addr.host);
  const siteName = suffix ? addr.site.slice(0, -suffix.length - 1) : addr.site;
  const plainName = siteName.replace(LOOKALIKES, " ");

  let best = null;
  let bestScore = 0;
  for (const h of HINTS) {
    if (!enabledIds.has(h.id)) continue;
    let score = 0;
    if (h.tld.some((t) => addr.host.endsWith(`.${t}`))) score += 4;
    if (h.host.some((x) => plainName.includes(x))) score += 3;
    if (siteName.split("-").some((x) => h.label.has(x))) score += 3;

    let pageScore = 0;
    for (const { addr: a, title } of pages) {
      let s = 0;
      const sub = a.host.slice(0, Math.max(0, a.host.length - a.site.length - 1));
      if (sub && sub.split(/[.-]/).some((x) => h.label.has(x))) s += 3;
      if (a.path.split("?")[0].split("/").some((x) => h.path.has(x))) s += 2;
      const words = new Set(title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
      let hits = 0;
      for (const t of h.title) if (words.has(t)) hits++;
      s += Math.min(hits, 3);
      pageScore = Math.max(pageScore, s);
    }
    score += pageScore;
    if (score >= ENOUGH && score > bestScore) {
      best = h.id;
      bestScore = score;
    }
  }
  return best;
}

// ---------------------------------------------------------------- decisions

// Group keys: "c:<id>" yours, "b:<id>" built-in, "s:<site>" a single site.

const BUILTIN_PATTERNS = new Map(BUILTINS.map((g) => [g.id, g.sites.map(parsePattern)]));

// Rules for a named host are found by looking the host up, so the number of
// rules hardly matters. Only the few with wildcards or words are tried in turn.
const ruleSet = () => ({ byHost: new Map(), others: [] });

function addRule(set, rule) {
  if (rule.pat.type !== "domain") {
    set.others.push(rule);
    return;
  }
  const same = set.byHost.get(rule.pat.host);
  if (same) same.push(rule);
  else set.byHost.set(rule.pat.host, [rule]);
}

export function compile(settings) {
  const yours = ruleSet();
  const add = (lines, key) => {
    for (const line of lines) {
      const pat = parsePattern(line);
      if (!pat.error) addRule(yours, { pat, key });
    }
  };
  for (const g of settings.custom) add(g.patterns, `c:${g.id}`);
  const builtin = ruleSet();
  const enabled = new Set();
  const bySite = settings.sortBy === "site";
  for (const g of bySite ? [] : BUILTINS) {
    const s = settings.builtin[g.id];
    if (!s.enabled) continue;
    enabled.add(g.id);
    add(s.extra, `b:${g.id}`);
    for (const pat of BUILTIN_PATTERNS.get(g.id)) addRule(builtin, { pat, key: `b:${g.id}` });
  }
  add(settings.never, null);
  return { yours, builtin, enabled, fallback: bySite ? "site" : settings.fallback };
}

function mostSpecific(rules, addr, title) {
  let hit = null;
  const consider = (r) => {
    if ((!hit || r.pat.rank > hit.pat.rank) && matches(r.pat, addr, title)) hit = r;
  };
  // a.b.example.com, then b.example.com, example.com and com
  for (let host = addr.host; host; host = host.includes(".") ? host.slice(host.indexOf(".") + 1) : "") {
    rules.byHost.get(host)?.forEach(consider);
  }
  rules.others.forEach(consider);
  return hit;
}

/**
 * Decides for many pages at once. `pages` is [{ id, url, title }]; the result
 * maps id -> { key, how, rule? }, where `how` is one of
 *   yours | never | builtin | guess | site | none | skip
 */
export function decideAll(pages, rules) {
  const out = new Map();
  const leftovers = new Map();

  for (const { id, url, title = "" } of pages) {
    const addr = parseAddress(url);
    if (!addr) {
      out.set(id, { key: null, how: "skip", site: null });
      continue;
    }
    const { site } = addr;
    const mine = mostSpecific(rules.yours, addr, title);
    if (mine) {
      out.set(id, { key: mine.key, how: mine.key ? "yours" : "never", rule: mine.pat.text, site });
      continue;
    }
    const known = mostSpecific(rules.builtin, addr, title);
    if (known) {
      out.set(id, { key: known.key, how: "builtin", rule: known.pat.text, site });
      continue;
    }
    if (rules.enabled.has("lan") && !addr.file && isLocalNetwork(addr.host)) {
      out.set(id, { key: "b:lan", how: "builtin", site });
      continue;
    }
    if (!leftovers.has(site)) leftovers.set(site, []);
    leftovers.get(site).push({ id, addr, title });
  }

  for (const [site, group] of leftovers) {
    let d = { key: null, how: "none", site };
    const guess = rules.fallback.startsWith("guess") ? guessCategory(group, rules.enabled) : null;
    if (guess) d = { key: `b:${guess}`, how: "guess", site };
    else if (rules.fallback.endsWith("site")) d = { key: `s:${site}`, how: "site", site };
    for (const { id } of group) out.set(id, d);
  }
  return out;
}

export const decide = (page, rules) => decideAll([{ ...page, id: 0 }], rules).get(0);
