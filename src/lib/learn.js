// Turns tabs dragged into a group into rules, so the site goes there by itself
// next time. Pure logic: the caller saves the result.

import { assignRule } from "./settings.js";

const MOST_LEANINGS = 200;

/** The address a rule is made for: this host (and port), not the whole site. */
export const ruleFor = (addr) =>
  addr && !addr.file ? addr.host + (addr.port && `:${addr.port}`) : null;

/**
 * A tab at `host` was dragged into the group `key`. `decision` is where the
 * rules would have put it. Changes `settings` or `leaning` and says which:
 *   "learned"  there is a new rule
 *   "leaning"  a listed site was moved once; the next time makes a rule
 *   null       nothing to remember
 */
export function learnDrag({ settings, leaning, host, key, decision }) {
  // Built-in groups aren't used when sorting by website.
  const canTeach = settings.sortBy === "site" ? /^c:/ : /^[cb]:/;
  if (!canTeach.test(key ?? "") || decision.key === key) return null;
  const typed = (decision.how === "yours" || decision.how === "never") && !settings.learned.includes(decision.rule);
  if (typed) return null;
  if (decision.how === "builtin" && leaning[host] !== key) {
    delete leaning[host];
    leaning[host] = key;
    const hosts = Object.keys(leaning);
    for (const old of hosts.slice(0, Math.max(0, hosts.length - MOST_LEANINGS))) delete leaning[old];
    return "leaning";
  }
  delete leaning[host];
  return assignRule(settings, host, key, { learned: true }) ? null : "learned";
}

/** A tab was dragged out of `key`: drop the rule if dragging is what made it. */
export function unlearnDrag({ settings, host, key, decision }) {
  if (decision.key !== key || decision.rule !== host || !settings.learned.includes(host)) return false;
  assignRule(settings, host, "auto");
  return true;
}
