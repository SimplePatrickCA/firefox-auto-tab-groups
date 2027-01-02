<img src="src/icons/icon.svg" width="72" alt="">

# Local Tab Groups

A Firefox extension that sorts tabs into Firefox's own colour-coded tab groups. It works with horizontal and vertical tabs, and runs entirely on your computer.

![Horizontal tabs sorted into Development, Shopping, Travel & maps and Local network groups](docs/images/horizontal-tabs.png)

| Vertical tabs | Toolbar button |
| :---: | :---: |
| <img src="docs/images/vertical-tabs.png" width="243" alt="Vertical tabs, with a coloured label and line for each group"> | <img src="docs/images/popup.png" width="319" alt="The popup: the current site, its group, a menu to change it, the type or website switch, and buttons to sort or ungroup"> |

The settings page, with one of your own groups open:

![The settings page, with the groups listed like vertical tabs on the left and the chosen group beside them](docs/images/settings.png)

The pictures use sample pages.

Needs Firefox 142 or later on desktop. Tested on Firefox 162.0.2 and ESR 153.9.0 (Linux).

## By type or by website

When you install it, the extension asks how your tabs should be sorted. Nothing moves until you choose.

![The question asked after installing, with the same five tabs sorted by type and by website](docs/images/choose.png)

- **By type:** similar websites share a group, such as Shopping or News.
- **By website:** every website gets its own group, such as youtube.com. All of a website's subdomains go together.

Switch at any time in the toolbar popup or the settings. Every open tab in every window is sorted again straight away. Pinned tabs and groups you made in Firefox stay as they are. Groups you make in the settings work both ways.

If you had the extension before version 1.4.0, it keeps sorting by type until you change it.

## How a tab gets its group

By website, your own rules come first, and every other website gets its own group. By type, the first match wins:

1. **Your rules.** Sites you added to any group, or to "Never group". The most specific address wins.
2. **Built-in groups.** 17 groups with about 600 known sites, plus private addresses for "Local network".
3. **A guess.** Words in the address and page title are compared with a built-in word list (English, with a few Czech words).
4. **The site itself.** Several tabs of one site get their own group.

Groups 1 to 3 appear with their first tab. A group for a single site needs two, so stray tabs don't each get a group. You can raise the number of tabs needed in the settings. When sorting by website, one tab is enough unless you raise it. Sites you added yourself never wait.

## What it leaves alone

- Pinned tabs.
- Groups you made by hand. If a group has the same name as one of the extension's groups, it counts as the extension's.
- Tabs you drag into or out of a group. They stay put until they open another site, or until you sort.
- Tabs that were already open when you installed it, until you sort or open a tab that belongs with them.
- Your layout after a restart.

## Learning from you

Drag a tab into a group and the extension remembers where that site belongs.

- A site on no built-in list is remembered after one drag. That includes sites that were guessed wrong.
- A site on a built-in list, such as GitHub, takes two drags to the same group. Moving one tab once doesn't redirect the whole site.
- Addresses you typed or chose from a menu are never changed by dragging.
- Dragging a tab out of a group forgets the site, if dragging is what put it there.
- It remembers the exact host, such as `docs.google.com`, not all of `google.com`.
- Other open tabs of that site stay where they are until you sort.
- Nothing is remembered from private windows, or for groups made in Firefox itself. To use one of those, add a group with the same name in the settings.

Remembered sites are marked in the settings, where you can remove them one by one or all at once, or turn this off. At most 300 are kept, and the oldest go first.

## Sorting by hand

Click the toolbar button for **Sort this window**, **Sort all windows** or **Ungroup**, which ungroups the current window. `Alt+Shift+G` sorts the current window, and so does the tab right-click menu.

Ungrouping can't restore the order tabs had before sorting.

## Installing

First, make the zip (or use one you already have):

```sh
npm run package   # writes dist/local-tab-groups.zip, needs the zip command
```

### Try it (any Firefox, removed when Firefox closes)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and pick the zip.

### Keep it in regular Firefox

Regular Firefox only keeps extensions signed by Mozilla. Signing is free, and the extension doesn't have to be listed publicly.

1. Sign in at <https://addons.mozilla.org/developers/> and click **Submit a New Add-on**.
2. Choose **On your own**, then upload the zip. If you're asked about platforms, choose Firefox and leave Firefox for Android out: tab groups are for desktop.
3. When asked about source code, answer **No**. Nothing here is minified or generated.
4. Mozilla emails you when it's signed. Open the version's page, right-click the file link, and choose **Save Link As…**.
5. In Firefox, open `about:addons`, click the gear, choose **Install Add-on From File…**, and pick the `.xpi`.

Mozilla receives the extension's code, not your tabs or settings. Each new upload needs a higher `version` in `src/manifest.json`.

### Keep it without Mozilla signing it

This works in Firefox ESR, Developer Edition and Nightly.

1. In `about:config`, set `xpinstall.signatures.required` to `false`. This lets any unsigned extension be installed, so only install ones you trust.
2. In `about:addons`, click the gear, choose **Install Add-on From File…**, and pick the zip.

## Privacy

- No host permissions, no content scripts, no sync storage, no remote code, no dependencies.
- The content security policy in `manifest.json` sets `default-src 'none'` and `connect-src 'none'`, so Firefox itself blocks network requests from the extension's pages.
- Settings, including remembered sites, are in `storage.local`. Which tabs you moved by hand is in `storage.session`, which is memory only.

| Permission | Why |
| --- | --- |
| `tabs` | Read tab addresses and titles |
| `tabGroups` | Name, colour and collapse groups |
| `storage` | Save your settings on this computer |
| `menus` | The tab right-click menu |
| `publicSuffix` | Firefox's offline list of domain endings. Older versions ignore it and use a short built-in list |

## Resource use

The extension has no timers running in the background and never reads page contents. It wakes when a tab is opened, loads a page or changes group, and Firefox puts it to sleep when idle. Switching tabs doesn't wake it unless "Collapse the other groups" is on.

With 300 tabs open, one page load cost about 7 ms of CPU time in the extension's process on the test machine (33 ms in version 1.1.1).

## Files

- `src/lib/groups.js`: built-in groups, sites and guess words. Edit this to change the defaults.
- `src/lib/match.js`: which group an address belongs to.
- `src/lib/plan.js`: which tabs should move.
- `src/lib/learn.js`: what a dragged tab teaches.
- `src/lib/settings.js`: loading, checking and saving settings.
- `src/background.js`: watches tabs and applies the plan.
- `src/options.*`, `src/popup.*`: the interface.
- `tests/`: run with `npm test` (Node 22 or later, nothing to install).

## License

[MIT](LICENSE)
